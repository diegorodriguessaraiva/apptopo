/**
 * Análise assistida por IA (Claude) dos documentos enviados:
 *   - planta/levantamento topográfico do terreno (PDF, JPEG ou PNG);
 *   - projeto final desejado para o local (PDF, JPEG ou PNG).
 *
 * Duas etapas:
 *   1. extrairParametros()  — visão + saída estruturada (JSON Schema): a IA lê
 *      os documentos e estima altura do desnível, inclinação, indícios de solo,
 *      água, uso previsto, restrições de espaço etc.
 *   2. gerarMemorial()      — recebe o resultado do motor NBR (determinístico) e
 *      redige o memorial descritivo técnico do anteprojeto, citando as NBRs.
 *
 * Sem ANTHROPIC_API_KEY o app funciona em modo offline: usa apenas os
 * parâmetros do formulário e um memorial gerado por template.
 */

'use strict';

const Anthropic = require('@anthropic-ai/sdk');

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-4-8';

function clienteDisponivel() {
  return !!process.env.ANTHROPIC_API_KEY;
}

function criarCliente() {
  return new Anthropic();
}

/** Converte um arquivo enviado (buffer + mimetype) em bloco de conteúdo da API. */
function blocoArquivo(arquivo) {
  const b64 = arquivo.buffer.toString('base64');
  if (arquivo.mimetype === 'application/pdf') {
    return {
      type: 'document',
      source: { type: 'base64', media_type: 'application/pdf', data: b64 }
    };
  }
  const mediaType = arquivo.mimetype === 'image/jpg' ? 'image/jpeg' : arquivo.mimetype;
  return {
    type: 'image',
    source: { type: 'base64', media_type: mediaType, data: b64 }
  };
}

// ---------------------------------------------------------------------------
// Etapa 1 — extração estruturada de parâmetros a partir dos documentos
// ---------------------------------------------------------------------------

const SCHEMA_EXTRACAO = {
  type: 'object',
  additionalProperties: false,
  required: [
    'alturaTalude_m', 'inclinacaoTalude_graus', 'extensao_m', 'situacao',
    'tipoSoloProvavel', 'usoPrevisto', 'aguaPresente', 'espacoDisponivel',
    'acessoRestrito', 'riscoVidas', 'riscoMateriais', 'confiancaLeitura',
    'observacoesTopografia', 'observacoesProjeto', 'alertas'
  ],
  properties: {
    alturaTalude_m: { type: 'number', description: 'Altura estimada do desnível/talude a conter, em metros (curvas de nível, cotas ou escala gráfica).' },
    inclinacaoTalude_graus: { type: 'number', description: 'Inclinação média atual do talude em graus (0 se não for possível estimar).' },
    extensao_m: { type: 'number', description: 'Extensão aproximada da contenção em metros ao longo da encosta.' },
    situacao: { type: 'string', enum: ['corte', 'aterro', 'natural'], description: 'O desnível resultará de corte, de aterro, ou é encosta natural existente.' },
    tipoSoloProvavel: {
      type: 'string',
      enum: ['areia-fofa', 'areia-compacta', 'silte', 'argila-mole', 'argila-rija', 'solo-residual', 'aterro-compactado', 'aterro-lancado', 'rocha-alterada'],
      description: 'Classe de solo mais provável a partir de legendas, hachuras, notas de sondagem ou contexto regional. Use solo-residual na ausência de indícios.'
    },
    usoPrevisto: {
      type: 'string',
      enum: ['nenhum', 'residencial-unifamiliar', 'residencial-multifamiliar', 'comercial', 'industrial', 'via-leve', 'via-pesada', 'estacionamento', 'area-verde'],
      description: 'Uso previsto no topo/adjacência do talude segundo o projeto desejado.'
    },
    aguaPresente: { type: 'boolean', description: 'Indícios de água: nascentes, drenagens naturais, córregos, NA em sondagens, áreas alagadas ou vegetação higrófila.' },
    espacoDisponivel: { type: 'boolean', description: 'Há espaço livre no terreno para soluções que consomem área (retaludamento, solo reforçado)?' },
    acessoRestrito: { type: 'boolean', description: 'O acesso de equipamentos pesados parece restrito (encosta íngreme, lote urbano apertado, vizinhos colados)?' },
    riscoVidas: { type: 'string', enum: ['alto', 'medio', 'baixo'], description: 'Nível de segurança necessário contra perda de vidas (NBR 11682): alto se houver moradias/ocupação junto ao talude.' },
    riscoMateriais: { type: 'string', enum: ['alto', 'medio', 'baixo'], description: 'Nível de segurança contra danos materiais e ambientais (NBR 11682).' },
    confiancaLeitura: { type: 'string', enum: ['alta', 'media', 'baixa'], description: 'Confiança geral nas estimativas extraídas dos documentos.' },
    observacoesTopografia: { type: 'string', description: 'Resumo do que foi lido na topografia: cotas, curvas de nível, escala, feições relevantes.' },
    observacoesProjeto: { type: 'string', description: 'Resumo do projeto desejado: o que será construído, posição relativa ao talude, interferências.' },
    alertas: { type: 'array', items: { type: 'string' }, description: 'Alertas técnicos relevantes (ex.: construção próxima à crista, drenagem natural interceptada, indícios de instabilidade).' }
  }
};

async function extrairParametros({ arquivoTopografia, arquivoProjeto, descricaoUsuario }) {
  if (!clienteDisponivel()) return { ok: false, motivo: 'sem-api-key' };

  const client = criarCliente();
  const conteudo = [];

  if (arquivoTopografia) {
    conteudo.push({ type: 'text', text: 'DOCUMENTO 1 — Levantamento topográfico / imagem do terreno:' });
    conteudo.push(blocoArquivo(arquivoTopografia));
  }
  if (arquivoProjeto) {
    conteudo.push({ type: 'text', text: 'DOCUMENTO 2 — Projeto final desejado para o local:' });
    conteudo.push(blocoArquivo(arquivoProjeto));
  }
  conteudo.push({
    type: 'text',
    text:
      'Analise os documentos acima como engenheiro geotécnico sênior brasileiro. ' +
      'Extraia os parâmetros necessários para conceber uma contenção de encosta conforme a NBR 11682. ' +
      'Leia curvas de nível, cotas, escalas e legendas para estimar o desnível; identifique onde o projeto desejado se implanta em relação ao talude. ' +
      'Se algo não puder ser lido com segurança, adote a estimativa mais provável e rebaixe o campo confiancaLeitura.' +
      (descricaoUsuario ? `\n\nInformações adicionais fornecidas pelo usuário: ${descricaoUsuario}` : '')
  });

  const stream = client.messages.stream({
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: 'adaptive' },
    output_config: {
      effort: 'high',
      format: { type: 'json_schema', schema: SCHEMA_EXTRACAO }
    },
    system:
      'Você é um engenheiro geotécnico brasileiro especialista em estabilidade de encostas e nas normas ABNT NBR ' +
      '(11682, 6122, 5629, 16920-1/2, 6484, 9061, 6118). Você interpreta plantas topográficas, curvas de nível e projetos arquitetônicos. ' +
      'Responda somente com o JSON pedido.',
    messages: [{ role: 'user', content: conteudo }]
  });

  const resposta = await stream.finalMessage();

  if (resposta.stop_reason === 'refusal') {
    return { ok: false, motivo: 'recusa', detalhe: resposta.stop_details?.explanation || null };
  }

  const texto = resposta.content.find(b => b.type === 'text')?.text || '';
  try {
    const dados = JSON.parse(texto);
    return { ok: true, dados, modelo: resposta.model };
  } catch (e) {
    return { ok: false, motivo: 'json-invalido', bruto: texto.slice(0, 2000) };
  }
}

// ---------------------------------------------------------------------------
// Etapa 2 — memorial descritivo redigido pela IA a partir do resultado NBR
// ---------------------------------------------------------------------------

async function gerarMemorial({ projeto, extracao, descricaoUsuario }) {
  if (!clienteDisponivel()) return { ok: false, motivo: 'sem-api-key' };

  const client = criarCliente();

  const stream = client.messages.stream({
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: 'adaptive' },
    output_config: { effort: 'high' },
    system:
      'Você é um engenheiro geotécnico brasileiro. Redija memoriais descritivos técnicos claros, em português do Brasil, ' +
      'citando as normas ABNT NBR pertinentes. Não invente números: use exclusivamente os dados fornecidos. ' +
      'Escreva em Markdown com títulos (##). Não repita tabelas de dados que já existem no relatório; concentre-se em explicar, justificar e alertar.',
    messages: [{
      role: 'user',
      content:
        'Com base no anteprojeto de contenção calculado abaixo (JSON) e na leitura dos documentos, redija o MEMORIAL DESCRITIVO do anteprojeto, com estas seções: ' +
        '1) Objeto e contexto; 2) Interpretação da topografia e do projeto desejado; 3) Concepção e justificativa da solução recomendada; ' +
        '4) Premissas de cálculo e atendimento à NBR 11682; 5) Riscos, alertas e condicionantes; 6) Próximos passos até o projeto executivo. ' +
        'Seja objetivo (máx. ~700 palavras).\n\n' +
        `ANTEPROJETO (motor NBR):\n${JSON.stringify(projeto, null, 2)}\n\n` +
        (extracao ? `LEITURA DOS DOCUMENTOS PELA IA:\n${JSON.stringify(extracao, null, 2)}\n\n` : '') +
        (descricaoUsuario ? `DESCRIÇÃO DO USUÁRIO:\n${descricaoUsuario}\n` : '')
    }]
  });

  const resposta = await stream.finalMessage();
  if (resposta.stop_reason === 'refusal') return { ok: false, motivo: 'recusa' };

  const texto = resposta.content.filter(b => b.type === 'text').map(b => b.text).join('\n');
  return { ok: true, memorial: texto, modelo: resposta.model };
}

// ---------------------------------------------------------------------------
// Memorial de fallback (modo offline)
// ---------------------------------------------------------------------------

function memorialOffline(projeto) {
  const s = projeto.solucaoRecomendada;
  return [
    '## Memorial descritivo (modo offline — gerado por template)',
    '',
    `Este anteprojeto de contenção foi elaborado a partir dos parâmetros declarados no formulário, sem análise de IA dos documentos (chave da API não configurada).`,
    '',
    `**Solução recomendada:** ${s ? s.nome : 'não definida'}.`,
    s ? `**Justificativa:** ${s.justificativa.join('; ') || 'melhor adequação à altura, situação e condicionantes informados.'}` : '',
    '',
    `O fator de segurança global mínimo exigido pela NBR 11682:2009 para os níveis de segurança informados é FS ≥ ${projeto.classificacaoNBR11682['Fator de segurança global mínimo exigido (FS)']}.`,
    `O empuxo ativo total estimado (Rankine) é de ${projeto.empuxos.empuxoTotal_kN_m} kN/m. ${projeto.empuxos.observacao}`,
    '',
    'As verificações de estabilidade global, capacidade de carga e ancoragens indicadas no relatório devem ser concluídas no projeto executivo, após as investigações geotécnicas listadas.',
    '',
    `> ${projeto.avisoLegal}`
  ].filter(Boolean).join('\n');
}

module.exports = { extrairParametros, gerarMemorial, memorialOffline, clienteDisponivel, MODEL };
