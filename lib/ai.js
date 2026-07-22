/**
 * Análise assistida por IA (Google Gemini) dos documentos enviados:
 *   - planta/levantamento topográfico do terreno (PDF, JPEG ou PNG);
 *   - projeto final desejado para o local (PDF, JPEG ou PNG).
 *
 * Usa a API do Gemini (Google AI Studio), que possui NÍVEL GRATUITO: basta uma
 * chave criada em https://aistudio.google.com/apikey (sem cartão de crédito).
 *
 * Duas etapas:
 *   1. extrairParametros()  — visão + saída estruturada (responseSchema): o
 *      Gemini lê os documentos e estima altura do desnível, inclinação, indícios
 *      de solo, água, uso previsto, restrições de espaço etc.
 *   2. gerarMemorial()      — recebe o resultado do motor NBR (determinístico) e
 *      redige o memorial descritivo técnico do anteprojeto, citando as NBRs.
 *
 * Sem GEMINI_API_KEY o app funciona em modo offline: usa apenas os parâmetros
 * do formulário e um memorial gerado por template.
 */

'use strict';

// Modelo padrão: gemini-2.5-flash — excelente em visão/documentos e disponível
// no nível gratuito. Alternativas: 'gemini-2.5-pro' (mais forte, cota gratuita
// menor) ou 'gemini-2.0-flash' (limites gratuitos maiores).
const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

// Modelo: vazio = detecção automática. Se GEMINI_MODEL for definido, é fixo.
const MODELO_CONFIGURADO = process.env.GEMINI_MODEL || '';
let modeloResolvido = null; // cache do modelo que funcionou nesta execução

// Candidatos de fallback (aliases estáveis, mantidos pelo Google, primeiro).
// Usados se a listagem de modelos falhar ou não retornar nada.
const CANDIDATOS = [
  'gemini-flash-latest',
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-flash-lite-latest',
  'gemini-2.0-flash-001',
  'gemini-pro-latest'
];

function apiKey() {
  return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
}

function clienteDisponivel() {
  return !!apiKey();
}

function modeloAtual() {
  return modeloResolvido || MODELO_CONFIGURADO || 'detecção automática';
}

/** Converte um arquivo enviado (buffer + mimetype) em "part" da API do Gemini. */
function blocoArquivo(arquivo) {
  const mime = arquivo.mimetype === 'image/jpg' ? 'image/jpeg' : arquivo.mimetype;
  return { inlineData: { mimeType: mime, data: arquivo.buffer.toString('base64') } };
}

// Pontua modelos para escolher o melhor "flash" disponível (grátis + rápido + bom).
function pontuarModelo(nome) {
  let s = 0;
  if (/gemini/.test(nome)) s += 4; else s -= 6;      // prefere Gemini a Gemma
  if (/flash/.test(nome)) s += 10;                    // flash: grátis e rápido
  if (/latest/.test(nome)) s += 6;                    // aliases estáveis
  if (/lite/.test(nome)) s -= 2;
  if (/(exp|preview)/.test(nome)) s -= 4;             // evita experimentais
  const m = nome.match(/gemini-(\d+)(?:\.(\d+))?/);
  if (m) s += (parseInt(m[1], 10) || 0) * 2 + (parseInt(m[2] || '0', 10) || 0) * 0.3;
  return s;
}

/** Lista os modelos que a chave pode usar com generateContent (melhor primeiro). */
async function listarModelos(key) {
  const resp = await fetch(`${API_BASE}?key=${encodeURIComponent(key)}&pageSize=200`);
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error((data.error && data.error.message) || `HTTP ${resp.status}`);
  return (data.models || [])
    .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map(m => String(m.name || '').replace(/^models\//, ''))
    .filter(n => n && !/(embedding|aqa|tts|image-generation|imagen|live|gemma)/i.test(n))
    .sort((a, b) => pontuarModelo(b) - pontuarModelo(a));
}

/** Ordem de modelos a tentar: cache → configurado → detectados → candidatos. */
async function ordemDeModelos(key) {
  const lista = [];
  if (modeloResolvido) lista.push(modeloResolvido);
  if (MODELO_CONFIGURADO) lista.push(MODELO_CONFIGURADO);
  if (!MODELO_CONFIGURADO) {
    try { lista.push(...await listarModelos(key)); } catch (e) { /* usa candidatos */ }
  }
  lista.push(...CANDIDATOS);
  return [...new Set(lista)];
}

/** Uma tentativa em um modelo específico. Marca erros de "modelo indisponível". */
async function chamarGeminiModelo(key, model, body) {
  const url = `${API_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
  let resp;
  try {
    resp = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  } catch (e) {
    throw new Error('Falha de rede ao chamar a API do Gemini: ' + e.message);
  }
  const dados = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const msg = dados && dados.error && dados.error.message ? dados.error.message : `HTTP ${resp.status}`;
    if (resp.status === 400 && /API key not valid/i.test(msg)) throw new Error('Chave da API do Gemini inválida.');
    if (resp.status === 429) throw new Error('Limite gratuito do Gemini atingido no momento (429). Tente novamente em instantes.');
    // modelo inexistente/indisponível para esta chave → sinaliza para tentar o próximo
    if (resp.status === 404 || /no longer available|not found|not supported|does not exist|is not available/i.test(msg)) {
      const err = new Error(msg); err.modeloIndisponivel = true; throw err;
    }
    throw new Error('Erro da API do Gemini: ' + msg);
  }
  if (dados.promptFeedback && dados.promptFeedback.blockReason) {
    throw new Error('Conteúdo bloqueado pelo Gemini (' + dados.promptFeedback.blockReason + ').');
  }
  const cand = dados.candidates && dados.candidates[0];
  if (!cand) throw new Error('O Gemini retornou uma resposta vazia.');
  if (cand.finishReason && !['STOP', 'MAX_TOKENS'].includes(cand.finishReason)) {
    throw new Error('Geração interrompida pelo Gemini (' + cand.finishReason + ').');
  }
  return ((cand.content && cand.content.parts) || []).map(p => p.text || '').join('');
}

/** Chamada com seleção/fallback automático de modelo; retorna o texto. */
async function chamarGemini(body) {
  const key = apiKey();
  const tentativas = await ordemDeModelos(key);
  let ultimoErro;
  for (const model of tentativas) {
    try {
      const texto = await chamarGeminiModelo(key, model, body);
      modeloResolvido = model; // memoriza o que funcionou
      return texto;
    } catch (e) {
      ultimoErro = e;
      if (e.modeloIndisponivel) continue; // tenta o próximo modelo
      throw e; // erro real (chave, cota, bloqueio) — trocar de modelo não ajuda
    }
  }
  throw ultimoErro || new Error('Nenhum modelo do Gemini disponível para esta chave.');
}

// ---------------------------------------------------------------------------
// Etapa 1 — extração estruturada de parâmetros a partir dos documentos
// (responseSchema do Gemini usa tipos em MAIÚSCULO: STRING, NUMBER, BOOLEAN…)
// ---------------------------------------------------------------------------

const SOLOS_ENUM = ['areia-fofa', 'areia-compacta', 'silte', 'argila-mole', 'argila-rija', 'solo-residual', 'aterro-compactado', 'aterro-lancado', 'rocha-alterada'];
const USOS_ENUM = ['nenhum', 'residencial-unifamiliar', 'residencial-multifamiliar', 'comercial', 'industrial', 'via-leve', 'via-pesada', 'estacionamento', 'area-verde'];
const RISCO_ENUM = ['alto', 'medio', 'baixo'];

const SCHEMA_EXTRACAO = {
  type: 'OBJECT',
  properties: {
    alturaTalude_m: { type: 'NUMBER', description: 'Altura estimada do desnível/talude a conter, em metros.' },
    inclinacaoTalude_graus: { type: 'NUMBER', description: 'Inclinação média atual do talude em graus (0 se não estimável).' },
    extensao_m: { type: 'NUMBER', description: 'Extensão aproximada da contenção em metros.' },
    situacao: { type: 'STRING', enum: ['corte', 'aterro', 'natural'] },
    tipoSoloProvavel: { type: 'STRING', enum: SOLOS_ENUM, description: 'Classe de solo mais provável (use solo-residual sem indícios).' },
    usoPrevisto: { type: 'STRING', enum: USOS_ENUM },
    aguaPresente: { type: 'BOOLEAN', description: 'Indícios de água: nascentes, drenagens, NA em sondagens, vegetação higrófila.' },
    espacoDisponivel: { type: 'BOOLEAN' },
    acessoRestrito: { type: 'BOOLEAN' },
    riscoVidas: { type: 'STRING', enum: RISCO_ENUM },
    riscoMateriais: { type: 'STRING', enum: RISCO_ENUM },
    confiancaLeitura: { type: 'STRING', enum: ['alta', 'media', 'baixa'] },
    observacoesTopografia: { type: 'STRING' },
    observacoesProjeto: { type: 'STRING' },
    alertas: { type: 'ARRAY', items: { type: 'STRING' } }
  },
  required: [
    'alturaTalude_m', 'inclinacaoTalude_graus', 'extensao_m', 'situacao', 'tipoSoloProvavel',
    'usoPrevisto', 'aguaPresente', 'espacoDisponivel', 'acessoRestrito', 'riscoVidas',
    'riscoMateriais', 'confiancaLeitura', 'observacoesTopografia', 'observacoesProjeto', 'alertas'
  ],
  propertyOrdering: [
    'alturaTalude_m', 'inclinacaoTalude_graus', 'extensao_m', 'situacao', 'tipoSoloProvavel',
    'usoPrevisto', 'aguaPresente', 'espacoDisponivel', 'acessoRestrito', 'riscoVidas',
    'riscoMateriais', 'confiancaLeitura', 'observacoesTopografia', 'observacoesProjeto', 'alertas'
  ]
};

const SYSTEM_GEOTECNIA =
  'Você é um engenheiro geotécnico brasileiro especialista em estabilidade de encostas e nas normas ABNT NBR ' +
  '(11682, 6122, 5629, 16920-1/2, 6484, 9061, 6118). Você interpreta plantas topográficas, curvas de nível, ' +
  'cotas, escalas e projetos arquitetônicos com rigor técnico.';

async function extrairParametros({ arquivoTopografia, arquivoProjeto, descricaoUsuario }) {
  if (!clienteDisponivel()) return { ok: false, motivo: 'sem-api-key' };

  const parts = [];
  if (arquivoTopografia) { parts.push({ text: 'DOCUMENTO 1 — Levantamento topográfico / imagem do terreno:' }); parts.push(blocoArquivo(arquivoTopografia)); }
  if (arquivoProjeto) { parts.push({ text: 'DOCUMENTO 2 — Projeto final desejado para o local:' }); parts.push(blocoArquivo(arquivoProjeto)); }
  parts.push({
    text:
      'Analise os documentos acima e extraia os parâmetros para conceber uma contenção de encosta conforme a NBR 11682. ' +
      'Leia curvas de nível, cotas, escalas e legendas para estimar o desnível; identifique onde o projeto desejado se ' +
      'implanta em relação ao talude. Se algo não puder ser lido com segurança, adote a estimativa mais provável e ' +
      'rebaixe confiancaLeitura. Responda apenas com o JSON solicitado.' +
      (descricaoUsuario ? `\n\nInformações adicionais do usuário: ${descricaoUsuario}` : '')
  });

  const body = {
    systemInstruction: { parts: [{ text: SYSTEM_GEOTECNIA + ' Responda somente com o JSON pedido.' }] },
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: 0.3,
      responseMimeType: 'application/json',
      responseSchema: SCHEMA_EXTRACAO
    }
  };

  try {
    const texto = await chamarGemini(body);
    return { ok: true, dados: JSON.parse(texto), modelo: modeloAtual() };
  } catch (e) {
    return { ok: false, motivo: e.message };
  }
}

// ---------------------------------------------------------------------------
// Etapa 2 — memorial descritivo redigido pela IA a partir do resultado NBR
// ---------------------------------------------------------------------------

async function gerarMemorial({ projeto, extracao, descricaoUsuario }) {
  if (!clienteDisponivel()) return { ok: false, motivo: 'sem-api-key' };

  const body = {
    systemInstruction: {
      parts: [{
        text: SYSTEM_GEOTECNIA +
          ' Redija memoriais descritivos técnicos claros, em português do Brasil, citando as normas ABNT NBR pertinentes. ' +
          'Não invente números: use exclusivamente os dados fornecidos. Escreva em Markdown com títulos (##). ' +
          'Não repita tabelas de dados que já existem no relatório; concentre-se em explicar, justificar e alertar.'
      }]
    },
    contents: [{
      role: 'user',
      parts: [{
        text:
          'Com base no anteprojeto de contenção calculado abaixo (JSON) e na leitura dos documentos, redija o MEMORIAL ' +
          'DESCRITIVO com as seções: 1) Objeto e contexto; 2) Interpretação da topografia e do projeto desejado; ' +
          '3) Concepção e justificativa da solução recomendada; 4) Premissas de cálculo e atendimento à NBR 11682; ' +
          '5) Riscos, alertas e condicionantes; 6) Próximos passos até o projeto executivo. Seja objetivo (máx. ~700 palavras).\n\n' +
          `ANTEPROJETO (motor NBR):\n${JSON.stringify(projeto)}\n\n` +
          (extracao ? `LEITURA DOS DOCUMENTOS PELA IA:\n${JSON.stringify(extracao)}\n\n` : '') +
          (descricaoUsuario ? `DESCRIÇÃO DO USUÁRIO:\n${descricaoUsuario}\n` : '')
      }]
    }],
    generationConfig: { temperature: 0.5 }
  };

  try {
    const memorial = await chamarGemini(body);
    return { ok: true, memorial, modelo: modeloAtual() };
  } catch (e) {
    return { ok: false, motivo: e.message };
  }
}

// ---------------------------------------------------------------------------
// Memorial de fallback (modo offline)
// ---------------------------------------------------------------------------

function memorialOffline(projeto) {
  const s = projeto.solucaoRecomendada;
  return [
    '## Memorial descritivo (modo offline — gerado por template)',
    '',
    'Este anteprojeto de contenção foi elaborado a partir dos parâmetros declarados no formulário, sem análise de IA dos documentos (chave do Gemini não configurada).',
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

module.exports = { extrairParametros, gerarMemorial, memorialOffline, clienteDisponivel, modeloAtual };
