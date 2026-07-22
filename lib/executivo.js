/**
 * Projeto executivo (a partir do anteprojeto de lib/nbr.js):
 *   - dimensionamento estrutural (concreto/aço — NBR 6118) da solução;
 *   - memória de cálculo passo a passo;
 *   - quantitativos (planilha de materiais com quantidades);
 *   - orçamento com preços de referência padrão EMOP-RJ (SCO) e BDI (TCU 2622/2013);
 *   - metodologia e referências (via lib/referencias.js).
 *
 * Consome projeto.dadosCalculo (numérico) e a geometria de lib/geometria.js.
 *
 * ATENÇÃO: valores de preço são INDICATIVOS e devem ser substituídos pela tabela
 * EMOP-RJ (SCO) vigente na data-base do orçamento. O dimensionamento é
 * preliminar e deve ser verificado por engenheiro habilitado no projeto executivo.
 */

'use strict';

const GEO = (typeof require !== 'undefined') ? require('./geometria') : window.GEO;
const REF = (typeof require !== 'undefined') ? require('./referencias') : window.REF;

function r2(x) { return Math.round(x * 100) / 100; }
function r0(x) { return Math.round(x); }
function brl(x) { return 'R$ ' + (Math.round(x * 100) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

// ---------------------------------------------------------------------------
// Preços unitários de referência (padrão EMOP-RJ / SCO) — INDICATIVOS.
// Ordem de grandeza; substituir pela tabela EMOP vigente (data-base do orçamento).
// ---------------------------------------------------------------------------
const PRECOS = {
  escavacao:        { descricao: 'Escavação mecanizada em solo de 1ª/2ª categoria, inclusive transporte até 1 km', unidade: 'm³', preco: 28.00 },
  reaterro:         { descricao: 'Reaterro compactado com controle (camadas de 20 cm, ≥ 95% PN)', unidade: 'm³', preco: 42.00 },
  lastro:           { descricao: 'Concreto magro (lastro) fck 15 MPa, e = 5 cm', unidade: 'm³', preco: 520.00 },
  concreto30:       { descricao: 'Concreto estrutural usinado bombeável fck ≥ 30 MPa, lançado e adensado', unidade: 'm³', preco: 640.00 },
  forma:            { descricao: 'Fôrma de compensado resinado 12 mm, inclusive escoramento e desforma', unidade: 'm²', preco: 98.00 },
  aco:              { descricao: 'Aço CA-50 cortado, dobrado e montado', unidade: 'kg', preco: 14.50 },
  concretoCiclopico:{ descricao: 'Concreto ciclópico fck ≥ 15 MPa com 30% de pedra-de-mão', unidade: 'm³', preco: 540.00 },
  gabiao:           { descricao: 'Gabião caixa (malha dupla torção revestida) preenchido com pedra-de-mão', unidade: 'm³', preco: 430.00 },
  geotextil:        { descricao: 'Geotêxtil não tecido ≥ 200 g/m² (filtro/separação)', unidade: 'm²', preco: 11.50 },
  geocomposto:      { descricao: 'Geocomposto drenante (núcleo + geotêxtil) no tardoz', unidade: 'm²', preco: 46.00 },
  geogrelha:        { descricao: 'Geogrelha de reforço (resistência de projeto), inclusive instalação', unidade: 'm²', preco: 29.00 },
  concretoProjetado:{ descricao: 'Concreto projetado (shotcrete) fck ≥ 25 MPa, e = 10 cm', unidade: 'm²', preco: 145.00 },
  telaQ138:         { descricao: 'Tela soldada nervurada Q-138 para face de concreto projetado', unidade: 'm²', preco: 23.00 },
  perfuracaoGrampo: { descricao: 'Perfuração Ø100 mm + grampo CA-50 Ø20/25 mm fornecido, instalado e injetado', unidade: 'm', preco: 98.00 },
  tirante:          { descricao: 'Tirante permanente (monobarra/cordoalhas) fornecido, instalado, injetado e protendido', unidade: 'm', preco: 330.00 },
  soloSelecionado:  { descricao: 'Aterro com solo selecionado importado, espalhado e compactado', unidade: 'm³', preco: 78.00 },
  pecaCrib:         { descricao: 'Peça pré-moldada de concreto para muro intertravado (crib wall)', unidade: 'm³', preco: 720.00 },
  impermeabilizacao:{ descricao: 'Impermeabilização de tardoz (pintura asfáltica/manta) — NBR 12190', unidade: 'm²', preco: 46.00 },
  barbaca:          { descricao: 'Barbacã Ø75–100 mm com bolsão drenante de brita e geotêxtil', unidade: 'un', preco: 36.00 },
  canaleta:         { descricao: 'Canaleta de concreto (crista/berma/pé) revestida, seção ~0,3×0,3 m', unidade: 'm', preco: 128.00 },
  escadaDagua:      { descricao: 'Escada/descida d\'água em concreto (dissipador de energia)', unidade: 'm', preco: 195.00 },
  dhp:              { descricao: 'Dreno sub-horizontal profundo (DHP) Ø50 mm em PVC ranhurado, L ≥ 6 m', unidade: 'm', preco: 165.00 },
  hidrossemeadura:  { descricao: 'Proteção superficial por hidrossemeadura (com biomanta em trechos críticos)', unidade: 'm²', preco: 19.00 }
};

// ---------------------------------------------------------------------------
// Quantitativos por solução (a partir da geometria × extensão)
// ---------------------------------------------------------------------------
function quantitativos(chave, dims, dc) {
  const ext = dc.extensao_m;
  const H = dc.H;
  const itens = [];
  const add = (chavePreco, quantidade, obs) => {
    const p = PRECOS[chavePreco];
    if (!p || quantidade <= 0) return;
    itens.push({ chavePreco, descricao: p.descricao, unidade: p.unidade, quantidade: r2(quantidade), obs: obs || null });
  };

  if (chave === 'muro-flexao') {
    const espHasteMedia = (dims.espHasteTopo + dims.espHasteBase) / 2;
    const Vconc = (espHasteMedia * H + dims.base * dims.espSapata) * ext;
    add('escavacao', dims.base * dims.embutimento * ext * 1.3);
    add('lastro', dims.base * 0.05 * ext);
    add('concreto30', Vconc);
    add('aco', 90 * Vconc, '≈ 90 kg/m³ de concreto (taxa de armadura usual)');
    add('forma', (2 * H + 2 * dims.espSapata) * ext);
    add('impermeabilizacao', H * ext);
    add('geocomposto', H * ext);
    add('reaterro', dims.talao * H * ext * 0.8);
    add('barbaca', Math.ceil(ext / 1.5) * Math.ceil(H / 1.0));
  } else if (chave === 'muro-gravidade-gabiao') {
    add('escavacao', dims.base * dims.embutimento * ext * 1.2);
    add('gabiao', dims.base * H * ext * 0.85);
    add('geotextil', (H + dims.base) * ext);
    add('reaterro', dims.base * H * ext * 0.25);
  } else if (chave === 'muro-gravidade-concreto') {
    add('escavacao', dims.base * dims.embutimento * ext * 1.2);
    add('lastro', dims.base * 0.05 * ext);
    add('concretoCiclopico', (dims.base + dims.topo) / 2 * H * ext);
    add('geotextil', H * ext);
    add('barbaca', Math.ceil(ext / 1.5) * Math.ceil(H / 1.0));
    add('reaterro', dims.base * H * ext * 0.2);
  } else if (chave === 'solo-grampeado') {
    const nGramposLinha = Math.ceil(ext / dims.malhaH);
    add('perfuracaoGrampo', dims.linhas * nGramposLinha * dims.Lgrampo);
    add('concretoProjetado', H * ext, 'face em concreto projetado e = 10 cm');
    add('telaQ138', H * ext);
    const nDHP = Math.ceil((H * ext) / 25);
    add('dhp', nDHP * 6);
  } else if (chave === 'cortina-atirantada') {
    const Vconc = dims.espParede * H * ext;
    const nTirantes = dims.linhas * Math.ceil(ext / dims.espH);
    add('escavacao', dims.espParede * H * ext * 2);
    add('concreto30', Vconc);
    add('aco', 110 * Vconc, '≈ 110 kg/m³ (parede de cortina)');
    add('forma', H * ext);
    add('tirante', nTirantes * (dims.comprimentoLivre + dims.bulbo), `${nTirantes} tirantes`);
  } else if (chave === 'solo-reforcado') {
    add('geogrelha', dims.camadas * dims.Lreforco * ext);
    add('soloSelecionado', dims.Lreforco * H * ext);
    add('concreto30', 0.15 * H * ext, 'face pré-moldada/segmental (equivalente)');
    add('geotextil', H * ext);
  } else if (chave === 'retaludamento') {
    const escav = 0.5 * dims.inclH * H * H * ext;
    const compTalude = H * Math.sqrt(1 + dims.inclH * dims.inclH);
    add('escavacao', escav);
    add('hidrossemeadura', compTalude * ext);
    add('canaleta', dims.numeroBancos * ext, 'canaletas de berma');
  } else if (chave === 'crib-wall-vegetado') {
    add('escavacao', dims.largura * dims.embutimento * ext * 1.2);
    add('pecaCrib', dims.largura * H * ext * 0.35);
    add('soloSelecionado', dims.largura * H * ext * 0.55);
    add('geotextil', H * ext);
  }

  // Drenagem superficial comum a todas as soluções (NBR 11682)
  add('canaleta', 2 * ext, 'canaleta de crista + canaleta de pé');
  add('escadaDagua', Math.max(1, Math.ceil(ext / 25)) * H);
  if (dc.aguaPresente && chave !== 'solo-grampeado') {
    const nDHP = Math.ceil((H * ext) / 30);
    add('dhp', nDHP * 6);
  }

  return itens;
}

// ---------------------------------------------------------------------------
// Dimensionamento estrutural (NBR 6118) + memória
// ---------------------------------------------------------------------------
const BARRAS = [
  { d: 10.0, a: 0.80 }, { d: 12.5, a: 1.23 }, { d: 16.0, a: 2.01 },
  { d: 20.0, a: 3.14 }, { d: 25.0, a: 4.91 }
];
function escolherBarra(AsReq_cm2_m) {
  // Escolhe a menor bitola cujo espaçamento construtível (≥ 10 cm) já forneça
  // a armadura necessária; limita o espaçamento máximo a 20 cm. O espaçamento
  // é arredondado PARA BAIXO para garantir As,fornecida ≥ As,necessária.
  for (const b of BARRAS) {
    const s = Math.floor(b.a / AsReq_cm2_m * 100);
    if (s >= 10) return { d: b.d, s: Math.min(s, 20), areaBarra: b.a, AsFornecida: r2(b.a / (Math.min(s, 20) / 100)) };
  }
  // As muito elevada: usa a maior bitola no menor espaçamento prático (dupla
  // camada pode ser necessária — sinalizado por AsFornecida < AsReq).
  const b = BARRAS[BARRAS.length - 1];
  const s = Math.max(10, Math.floor(b.a / AsReq_cm2_m * 100));
  return { d: b.d, s, areaBarra: b.a, AsFornecida: r2(b.a / (s / 100)), dupla: (b.a / (s / 100)) < AsReq_cm2_m };
}

function estrutural(chave, dims, dc) {
  const fck = 30, fyk = 500;                 // MPa
  const gamaf = 1.4, gamas = 1.15;
  const fyd = fyk / gamas * 1000;            // kPa (434.783 MPa → 434783 kPa)
  const Ea = dc.empuxoTotal_kN_m;            // kN/m
  const z = dc.pontoAplicacao_m;             // m
  const H = dc.H;                            // m
  const memoria = [];

  if (chave === 'muro-flexao' || chave === 'cortina-atirantada') {
    const h = chave === 'muro-flexao' ? dims.espHasteBase : dims.espParede;
    const cob = 0.045;                        // cobrimento (m)
    const d = Math.max(h - cob, 0.05);        // altura útil (m)
    const zbraco = 0.9 * d;                   // braço de alavanca aprox.
    const Mk = Ea * z;                         // momento característico na base (kN·m/m)
    const Md = gamaf * Mk;                     // momento de cálculo
    let As = Md / (fyd * zbraco) * 1e4;        // cm²/m
    const AsMin = 0.0015 * 100 * (h * 100);    // ρmin 0,15% (cm²/m)
    const AsFinal = Math.max(As, AsMin);
    const barra = escolherBarra(AsFinal);
    const Vd = gamaf * Ea;                      // cortante de cálculo (kN/m)
    const tauwd = Vd / (1.0 * d);              // kPa (bw = 1 m)
    const tauLim = 700;                         // kPa (~0,7 MPa, ref. sem estribos fck30)
    memoria.push(
      { descricao: 'Momento fletor característico na base', formula: 'Mk = Ea · z', resultado: `${r2(Mk)} kN·m/m` },
      { descricao: 'Momento de cálculo', formula: 'Md = γf · Mk (γf = 1,4)', resultado: `${r2(Md)} kN·m/m` },
      { descricao: 'Altura útil', formula: 'd = h − c', resultado: `${r2(d)} m (h=${h} m; c=4,5 cm)` },
      { descricao: 'Armadura de flexão necessária', formula: 'As = Md / (fyd · 0,9d)', resultado: `${r2(AsFinal)} cm²/m` },
      { descricao: 'Armadura mínima', formula: 'As,mín = 0,15% · b · h', resultado: `${r2(AsMin)} cm²/m` },
      { descricao: 'Detalhamento adotado', formula: 'bitola × espaçamento', resultado: `Ø${barra.d} mm c/ ${barra.s} cm (As,ef = ${barra.AsFornecida} cm²/m${barra.dupla ? ' — prever dupla camada' : ''})` },
      { descricao: 'Cortante de cálculo', formula: 'Vd = γf · Ea', resultado: `${r2(Vd)} kN/m` },
      { descricao: 'Tensão de cisalhamento', formula: 'τwd = Vd / (bw · d)', resultado: `${r2(tauwd / 1000)} MPa (limite ref. ${tauLim / 1000} MPa)` }
    );
    return {
      aplicavel: true,
      resumo: `Elemento em concreto armado fck ${fck} MPa, aço CA-${fyk/10}. Armadura principal (tardoz): Ø${barra.d} mm c/ ${barra.s} cm (As = ${r2(AsFinal)} cm²/m). Cobrimento 4,5 cm (CAA II–III, face em contato com solo).`,
      armadura: [
        `Armadura vertical principal (tração no tardoz): Ø${barra.d} mm c/ ${barra.s} cm — As = ${r2(AsFinal)} cm²/m`,
        `Armadura de distribuição/horizontal: Ø10 mm c/ 20 cm (≥ 0,10% conforme NBR 6118)`,
        `Armadura de pele e faces: conforme NBR 6118:2023, itens de armadura mínima e fissuração`,
        chave === 'muro-flexao'
          ? `Sapata: armadura inferior no talão e superior na ponta, Ø${barra.d} mm c/ ${barra.s} cm (verificar reação do solo)`
          : `Cortina executada em nichos; ancoragem dos tirantes com placa/bloco de reação dimensionado à punção`
      ],
      verificacoes: [
        { verificacao: 'Cisalhamento na base da haste/parede', ok: (Vd / (1.0 * d)) <= tauLim, detalhe: `τwd = ${r2((Vd/(1.0*d))/1000)} MPa` }
      ],
      memoria
    };
  }

  if (chave === 'solo-grampeado') {
    const Ttrab = Ea * dims.malhaH * dims.malhaV / H;   // força de tração por grampo (kN) aprox.
    const Td = gamaf * Ttrab;
    const AsBarra = 3.14;                                 // cm² (Ø20)
    const Nrd = AsBarra / 1e4 * fyd;                      // kN (resistência de cálculo da barra)
    memoria.push(
      { descricao: 'Força de tração por grampo (estimativa)', formula: 'T ≈ Ea · sh · sv / H', resultado: `${r2(Ttrab)} kN` },
      { descricao: 'Tração de cálculo', formula: 'Td = γf · T', resultado: `${r2(Td)} kN` },
      { descricao: 'Resistência da barra CA-50 Ø20', formula: 'Nrd = As · fyd', resultado: `${r2(Nrd)} kN` }
    );
    return {
      aplicavel: true,
      resumo: `Grampos em barra CA-50 Ø20–25 mm (Nrd ≈ ${r2(Nrd)} kN > Td ≈ ${r2(Td)} kN). Face em concreto projetado 10 cm com tela Q-138. A capacidade de arrancamento (interface calda-solo) é comprovada por ensaio — NBR 16920-2.`,
      armadura: [
        'Grampos: barra CA-50 Ø20 mm (Ø25 mm nas linhas mais solicitadas), calda de cimento a/c ≤ 0,5',
        'Face: 1 tela Q-138 (2 telas se h > 10 m) em concreto projetado fck ≥ 25 MPa',
        'Placas e porcas de reação nos grampos da 1ª linha'
      ],
      verificacoes: [
        { verificacao: 'Resistência da barra vs. tração de cálculo', ok: Nrd >= Td, detalhe: `Nrd ${r2(Nrd)} kN ≥ Td ${r2(Td)} kN` },
        { verificacao: 'Arrancamento (interface calda–solo)', ok: null, detalhe: 'comprovar por ensaio de arrancamento (NBR 16920-2)' }
      ],
      memoria
    };
  }

  // Soluções de gravidade / solo reforçado / retaludamento
  return {
    aplicavel: false,
    resumo: chave === 'solo-reforcado'
      ? 'Estrutura de solo reforçado: estabilidade garantida pelos reforços (geogrelhas) — dimensionamento por estabilidade interna/externa (NBR 16920-1), sem armadura estrutural de concreto. Face pré-moldada verificada localmente.'
      : chave === 'retaludamento'
        ? 'Retaludamento não possui elemento estrutural de concreto; a segurança advém da geometria (inclinação/bermas) e da proteção superficial. Verificar estabilidade global por equilíbrio limite (NBR 11682).'
        : 'Estrutura de gravidade (gabião/concreto ciclópico): estabilidade por peso próprio. Não há armadura de flexão; verificar deslizamento, tombamento e capacidade de carga (ver verificações de estabilidade).',
    armadura: [],
    verificacoes: [],
    memoria
  };
}

// ---------------------------------------------------------------------------
// Memória de cálculo geral (empuxo + estabilidade + estrutural)
// ---------------------------------------------------------------------------
function memoriaCalculo(projeto, est) {
  const dc = projeto.dadosCalculo;
  const secoes = [];

  secoes.push({
    secao: '1. Dados de entrada',
    linhas: [
      { descricao: 'Altura a conter (H)', formula: '—', resultado: `${dc.H} m` },
      { descricao: 'Solo adotado', formula: 'γ / φ / c', resultado: `${dc.gamma} kN/m³ / ${dc.phi}° / ${dc.coesao} kPa` },
      { descricao: 'Sobrecarga no topo (q)', formula: '—', resultado: `${dc.q} kPa` },
      { descricao: 'Extensão da contenção', formula: '—', resultado: `${dc.extensao_m} m` },
      { descricao: 'Água no maciço', formula: '—', resultado: dc.aguaPresente ? `sim${dc.zw != null ? ` (NA a ${dc.zw} m)` : ''}` : 'não' }
    ]
  });

  secoes.push({
    secao: '2. Empuxo de terra (Teoria de Rankine)',
    linhas: [
      { descricao: 'Coeficiente de empuxo ativo', formula: 'Ka = tan²(45° − φ/2)', resultado: `${dc.Ka}` },
      { descricao: 'Empuxo ativo total (por metro)', formula: 'Ea = ½·γ·H²·Ka + q·H·Ka (+ parcela hidrostática)', resultado: `${dc.empuxoTotal_kN_m} kN/m` },
      { descricao: 'Ponto de aplicação (a partir da base)', formula: '≈ H/3 (ponderado)', resultado: `${dc.pontoAplicacao_m} m` }
    ]
  });

  const vExt = projeto.verificacoesEstabilidade.filter(v => v.fsCalculado != null);
  if (vExt.length) {
    secoes.push({
      secao: '3. Estabilidade externa',
      linhas: vExt.map(v => ({ descricao: v.verificacao, formula: v.norma, resultado: `FS = ${v.fsCalculado} (mín. ${v.fsMinimo}) — ${v.atende ? 'OK' : 'reforçar'}` }))
    });
  }

  if (est.aplicavel && est.memoria.length) {
    secoes.push({ secao: '4. Dimensionamento estrutural (NBR 6118)', linhas: est.memoria });
  }

  secoes.push({
    secao: (est.aplicavel ? '5' : '4') + '. Fator de segurança global (NBR 11682)',
    linhas: [
      { descricao: 'FS global mínimo exigido', formula: 'Tabela NBR 11682:2009', resultado: `${dc.fsGlobalReq}` },
      { descricao: 'Estabilidade global', formula: 'Equilíbrio limite (Bishop/Spencer/Morgenstern-Price)', resultado: 'a verificar no executivo, englobando a contenção' }
    ]
  });

  return secoes;
}

// ---------------------------------------------------------------------------
// Orçamento (EMOP-RJ) + BDI (Acórdão TCU 2622/2013)
// ---------------------------------------------------------------------------

// Referenciais de BDI — Acórdão 2.622/2013-TCU-Plenário (1º quartil / médio / 3º quartil)
const BDI_TCU = {
  'edificacoes':  { rotulo: 'Construção de edifícios', q1: 20.34, medio: 22.12, q3: 25.00 },
  'rodovias':     { rotulo: 'Construção de rodovias e ferrovias', q1: 19.60, medio: 20.97, q3: 24.23 },
  'saneamento':   { rotulo: 'Redes de água/esgoto e correlatas', q1: 20.76, medio: 24.18, q3: 26.44 }
};

function bdiSugestao(dc) {
  // Contenções urbanas junto a edificações → faixa de "edificações";
  // contenções de via/estrada → faixa de "rodovias".
  const viaria = ['via-leve', 'via-pesada'].includes(dc.usoPrevisto) || dc.situacao === 'aterro';
  const grupo = viaria ? BDI_TCU.rodovias : BDI_TCU.edificacoes;
  const bdi = grupo.medio;
  // Composição de exemplo pela fórmula do Acórdão TCU 2622/2013:
  // BDI = [ (1+AC+S+R+G)·(1+DF)·(1+L) / (1−I) ] − 1
  // Fixam-se AC, S, R, G, DF e I (tributos) e DERIVA-SE o lucro (L) para que a
  // composição resulte exatamente no BDI sugerido (médio da faixa TCU).
  const comp = { AC: 4.0, S: 0.4, R: 0.5, G: 0.4, DF: 1.0, I: 8.65 };
  const A = (comp.AC + comp.S + comp.R + comp.G) / 100, DF = comp.DF / 100, I = comp.I / 100;
  const L = ((1 + bdi / 100) * (1 - I) / ((1 + A) * (1 + DF)) - 1);
  comp.L = r2(L * 100);
  const calc = (((1 + A) * (1 + DF) * (1 + L)) / (1 - I) - 1) * 100;
  return {
    tipoObra: grupo.rotulo,
    faixaTCU: `${grupo.q1}% (1º quartil) · ${grupo.medio}% (médio) · ${grupo.q3}% (3º quartil)`,
    bdiSugerido: r2(bdi),
    formula: 'BDI = [ (1+AC+S+R+G)·(1+DF)·(1+L) / (1−I) ] − 1',
    composicao: [
      { item: 'Administração central (AC)', valor: comp.AC + '%' },
      { item: 'Seguro (S)', valor: comp.S + '%' },
      { item: 'Risco (R)', valor: comp.R + '%' },
      { item: 'Garantia (G)', valor: comp.G + '%' },
      { item: 'Despesas financeiras (DF)', valor: comp.DF + '%' },
      { item: 'Lucro (L) — derivado para atingir o BDI', valor: comp.L + '%' },
      { item: 'Tributos (I: PIS+COFINS+ISS+CPRB)', valor: comp.I + '%' }
    ],
    bdiCalculadoComposicao: r2(calc),
    observacao: 'Faixas conforme Acórdão 2.622/2013-TCU-Plenário. O BDI final deve ser justificado por composição própria e compatível com o edital/EMOP. Adote BDI diferenciado (menor) para fornecimento de materiais/equipamentos relevantes.'
  };
}

function orcamento(itensQuant, dc) {
  const itens = itensQuant.map((q, i) => {
    const p = PRECOS[q.chavePreco];
    const total = q.quantidade * p.preco;
    return {
      item: i + 1,
      descricao: p.descricao,
      unidade: p.unidade,
      quantidade: q.quantidade,
      precoUnitario: p.preco,
      total: r2(total),
      obs: q.obs
    };
  });
  const subtotal = r2(itens.reduce((s, it) => s + it.total, 0));
  const bdi = bdiSugestao(dc);
  const valorBDI = r2(subtotal * bdi.bdiSugerido / 100);
  const valorTotal = r2(subtotal + valorBDI);
  return {
    itens,
    subtotal,
    bdi,
    valorBDI,
    valorTotal,
    custoPorMetro: r2(valorTotal / Math.max(dc.extensao_m, 1)),
    dataBase: 'preços indicativos — substituir pela tabela EMOP-RJ (SCO) vigente na data-base do orçamento',
    formatarBRL: true
  };
}

// ---------------------------------------------------------------------------
// Função principal
// ---------------------------------------------------------------------------
function gerarExecutivo(projeto) {
  const dc = projeto.dadosCalculo;
  if (!dc || !dc.chave) return null;
  const dims = GEO.dimensoes(dc.chave, dc.H, dc.soloChave);
  const est = estrutural(dc.chave, dims, dc);
  const quant = quantitativos(dc.chave, dims, dc);
  const orc = orcamento(quant, dc);
  const memoria = memoriaCalculo(projeto, est);

  return {
    dimensoes: dims,
    estrutural: est,
    memoriaCalculo: memoria,
    quantitativos: quant.map(q => ({ descricao: q.descricao, unidade: q.unidade, quantidade: q.quantidade, obs: q.obs })),
    orcamento: orc,
    metodologia: REF.METODOLOGIA,
    fontesParametros: REF.FONTES_PARAMETROS,
    referencias: REF.REFERENCIAS,
    brl: brl // helper de formatação para o front-end
  };
}

const __api = { gerarExecutivo, PRECOS, brl };
if (typeof module !== 'undefined' && module.exports) module.exports = __api;
if (typeof window !== 'undefined') window.EXEC = __api;
