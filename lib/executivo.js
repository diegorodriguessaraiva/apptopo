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
const NBR = (typeof require !== 'undefined') ? require('./nbr') : window.NBR;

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
  const gamaf = 1.4, gamas = 1.15, gamac = 1.4;
  const fyd = fyk / gamas * 1000;            // kPa (434.783 MPa → 434783 kPa)
  const H = dc.H;                            // m
  const memoria = [];

  // NBR 6118:2023, 19.4.1 — lajes sem armadura transversal:
  // VRd1 = τRd·k·(1,2 + 40ρ1)·bw·d, τRd = 0,25·fctd, fctd = 0,7·0,3·fck^(2/3)/γc
  const tauRd = 0.25 * (0.7 * 0.3 * Math.pow(fck, 2 / 3) / gamac) * 1000;   // kPa
  const VRd1 = (d, As_cm2_m) => {
    const rho1 = Math.min(As_cm2_m / 1e4 / (1.0 * d), 0.02);
    const k = Math.max(1.6 - d, 1.0);
    return tauRd * k * (1.2 + 40 * rho1) * 1.0 * d;                          // kN/m
  };

  if (chave === 'muro-flexao' || chave === 'cortina-atirantada') {
    const cob = 0.045;                        // cobrimento (m)
    let h, Mk, Vk, descM, formM, descV;
    if (chave === 'muro-flexao') {
      // Haste em balanço engastada na sapata: empuxo sobre o tardoz da haste,
      // altura hs = H − e_sapata (não a altura total nem o plano do talão).
      h = dims.espHasteBase;
      const hs = H - dims.espSapata;
      const eH = NBR.calcularEmpuxos({ H: hs, solo: { gamma: dc.gamma, phi: dc.phi, coesao: dc.coesao }, q: dc.q, betaGraus: dc.betaTerrapleno || 0, aguaPresente: dc.aguaPresente, zw: dc.zw });
      Vk = eH.empuxoHorizontal_kN_m;
      Mk = Vk * eH.pontoAplicacao_m;
      descM = 'Momento fletor característico no engaste da haste';
      formM = `Mk = Eh,haste · z (haste com ${r2(hs)} m; Eh = ${r2(Vk)} kN/m; z = ${r2(eH.pontoAplicacao_m)} m)`;
      descV = 'Cortante de cálculo no engaste da haste';
    } else {
      // Cortina: laje contínua apoiada nos tirantes (não é balanço). Pressão
      // média p = Eh/H; vão s = maior espaçamento entre tirantes.
      // Momento de vão/apoio ≈ p·s²/10; balanço do topo (s_v/2): p·a²/2.
      h = dims.espParede;
      const p = dc.empuxoTotal_kN_m / H;
      const s = Math.max(dims.espV, dims.espH);
      const a = dims.espV / 2;
      Mk = Math.max(p * s * s / 10, p * a * a / 2);
      Vk = Math.max(0.6 * p * s, p * a);
      descM = 'Momento fletor característico (laje contínua sobre os tirantes)';
      formM = `Mk = máx(p·s²/10 ; p·a²/2), p = Eh/H = ${r2(p)} kPa, s = ${r2(s)} m, a = ${r2(a)} m`;
      descV = 'Cortante de cálculo junto ao apoio (tirante)';
    }
    const d = Math.max(h - cob, 0.05);        // altura útil (m)
    const zbraco = 0.9 * d;                   // braço de alavanca aprox.
    const Md = gamaf * Mk;                     // momento de cálculo
    const As = Md / (fyd * zbraco) * 1e4;      // cm²/m
    const AsMin = 0.0015 * 100 * (h * 100);    // ρmin 0,15% (cm²/m)
    const AsFinal = Math.max(As, AsMin);
    const barra = escolherBarra(AsFinal);
    const Vd = gamaf * Vk;                      // cortante de cálculo (kN/m)
    const vrd1 = VRd1(d, barra.AsFornecida);
    memoria.push(
      { descricao: descM, formula: formM, resultado: `${r2(Mk)} kN·m/m` },
      { descricao: 'Momento de cálculo', formula: 'Md = γf · Mk (γf = 1,4)', resultado: `${r2(Md)} kN·m/m` },
      { descricao: 'Altura útil', formula: 'd = h − c', resultado: `${r2(d)} m (h=${h} m; c=4,5 cm)` },
      { descricao: 'Armadura de flexão necessária', formula: 'As = Md / (fyd · 0,9d)', resultado: `${r2(AsFinal)} cm²/m` },
      { descricao: 'Armadura mínima', formula: 'As,mín = 0,15% · b · h', resultado: `${r2(AsMin)} cm²/m` },
      { descricao: 'Detalhamento adotado', formula: 'bitola × espaçamento', resultado: `Ø${barra.d} mm c/ ${barra.s} cm (As,ef = ${barra.AsFornecida} cm²/m${barra.dupla ? ' — prever dupla camada' : ''})` },
      { descricao: descV, formula: 'Vd = γf · Vk', resultado: `${r2(Vd)} kN/m` },
      { descricao: 'Resistência ao cisalhamento sem estribos', formula: 'VRd1 = τRd·k·(1,2 + 40ρ1)·bw·d (NBR 6118, 19.4.1)', resultado: `${r2(vrd1)} kN/m` }
    );
    const verificacoes = [
      { verificacao: 'Cisalhamento sem armadura transversal (NBR 6118, 19.4.1)', ok: Vd <= vrd1, detalhe: `Vd = ${r2(Vd)} kN/m ≤ VRd1 = ${r2(vrd1)} kN/m` }
    ];

    if (chave === 'cortina-atirantada' && dc.cargaTirante_kN) {
      // Punção na placa de ancoragem (NBR 6118, 19.5.3.2 — contorno C' a 2d).
      const placa = 0.30;                                  // lado da placa (m)
      const Fsd = gamaf * dc.cargaTirante_kN * Math.cos((dims.inclinacaoGrausTirante || 20) * Math.PI / 180);
      const u = 4 * placa + 2 * Math.PI * 2 * d;           // perímetro crítico (m)
      const rho = Math.min(barra.AsFornecida / 1e4 / d, 0.02);
      const kp = Math.min(1 + Math.sqrt(0.2 / d), 2);      // 1 + √(20/d[cm])
      const tauRd1 = 0.13 * kp * Math.pow(100 * rho * fck, 1 / 3) * 1000;  // kPa
      const tauSd = Fsd / (u * d);
      memoria.push(
        { descricao: 'Punção na placa do tirante', formula: 'τSd = FSd/(u·d) ≤ τRd1 = 0,13·(1+√(20/d))·(100ρ·fck)^(1/3)', resultado: `τSd = ${r2(tauSd / 1000)} MPa; τRd1 = ${r2(tauRd1 / 1000)} MPa (placa ${placa} m)` }
      );
      verificacoes.push({ verificacao: 'Punção junto à placa de ancoragem (NBR 6118, 19.5.3.2)', ok: tauSd <= tauRd1, detalhe: `τSd ${r2(tauSd / 1000)} MPa ≤ τRd1 ${r2(tauRd1 / 1000)} MPa${tauSd > tauRd1 ? ' — prever armadura de punção ou placa maior' : ''}` });
    }

    return {
      aplicavel: true,
      resumo: `Elemento em concreto armado fck ${fck} MPa, aço CA-${fyk/10}. Armadura principal (tardoz): Ø${barra.d} mm c/ ${barra.s} cm (As = ${r2(AsFinal)} cm²/m). Cobrimento 4,5 cm (CAA II–III, face em contato com solo).`,
      armadura: [
        chave === 'muro-flexao'
          ? `Armadura vertical principal (tração no tardoz): Ø${barra.d} mm c/ ${barra.s} cm — As = ${r2(AsFinal)} cm²/m`
          : `Armadura principal nas duas direções, nas faces junto aos tirantes (momento negativo) e entre eles (positivo): Ø${barra.d} mm c/ ${barra.s} cm — As = ${r2(AsFinal)} cm²/m`,
        `Armadura de distribuição/horizontal: Ø10 mm c/ 20 cm (≥ 0,10% conforme NBR 6118)`,
        `Armadura de pele e faces: conforme NBR 6118:2023, itens de armadura mínima e fissuração`,
        chave === 'muro-flexao'
          ? `Sapata: armadura inferior no talão e superior na ponta, Ø${barra.d} mm c/ ${barra.s} cm (verificar reação do solo)`
          : `Cortina executada em nichos; ancoragem dos tirantes com placa/bloco de reação verificado à punção`
      ],
      verificacoes,
      memoria
    };
  }

  if (chave === 'solo-grampeado') {
    const Ea = dc.empuxoTotal_kN_m;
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
      { descricao: 'Coeficiente de empuxo ativo', formula: dc.betaTerrapleno > 0 ? `Rankine com terrapleno inclinado β = ${dc.betaTerrapleno}°` : 'Ka = tan²(45° − φ/2)', resultado: `${dc.Ka}` },
      { descricao: 'Altura do plano de cálculo do empuxo', formula: 'paramento ou plano vertical pelo fim do talão/reforços', resultado: `${dc.alturaPlanoEmpuxo_m} m` },
      { descricao: 'Empuxo horizontal total (por metro)', formula: "∫ [máx(Ka·(σ'v+q) − 2c√Ka ; 0,2·σ'v)·cosβ + u] dz", resultado: `${dc.empuxoTotal_kN_m} kN/m` },
      { descricao: 'Componente vertical do empuxo', formula: 'Ev = Ea·sen β', resultado: `${dc.empuxoVertical_kN_m || 0} kN/m` },
      { descricao: 'Ponto de aplicação (a partir da base)', formula: 'centroide do diagrama integrado', resultado: `${dc.pontoAplicacao_m} m` }
    ]
  });

  const an = dc.analiseMuro;
  if (an) {
    secoes.push({
      secao: '3. Estabilidade externa',
      linhas: [
        ...an.blocos.map(b => ({ descricao: `Peso — ${b.nome}`, formula: 'W · braço (a partir do pé)', resultado: `${b.W} kN/m × ${b.x} m` })),
        { descricao: 'Subpressão na base', formula: 'U = ½·γw·hw·B (triangular, pé drenado)', resultado: `${an.U} kN/m` },
        { descricao: 'Força normal na base', formula: 'N = ΣW + Ev − U', resultado: `${an.N} kN/m` },
        { descricao: 'Momentos em torno do pé', formula: 'ΣMest = ΣW·x + Ev·B ; ΣMtomb = Eh·y + U·2B/3', resultado: `${an.Mest} / ${an.Mtomb} kN·m/m` },
        { descricao: 'Excentricidade', formula: 'e = B/2 − (ΣMest − ΣMtomb)/N ≤ B/6', resultado: `${an.e} m (B/6 = ${r2(an.B / 6)} m)` },
        { descricao: 'Tensões na base', formula: 'σ = N/B·(1 ± 6e/B)', resultado: `σmáx = ${an.sigmaMax_kPa ?? '—'} kPa; σmín = ${an.sigmaMin_kPa} kPa` },
        ...projeto.verificacoesEstabilidade.filter(v => v.fsCalculado != null)
          .map(v => ({ descricao: v.verificacao, formula: v.norma, resultado: `FS = ${v.fsCalculado} (mín. ${v.fsMinimo}) — ${v.atende ? 'OK' : 'NÃO ATENDE'}` }))
      ]
    });
  }

  if (est.aplicavel && est.memoria.length) {
    secoes.push({ secao: '4. Dimensionamento estrutural (NBR 6118)', linhas: est.memoria });
  }

  secoes.push({
    secao: (est.aplicavel ? '5' : '4') + '. Fator de segurança global (NBR 11682)',
    linhas: [
      { descricao: 'FS global mínimo exigido', formula: 'Tabela NBR 11682:2009', resultado: `${dc.fsGlobalReq}` },
      ...(((projeto.estabilidadeGlobal && projeto.estabilidadeGlobal.cenarios) || []).map(c => ({
        descricao: `Estabilidade global — ${c.nome}`,
        formula: 'Bishop Simplificado (malha de círculos) e Spencer',
        resultado: c.fsMinimo == null ? 'sem superfície válida' : `FS Bishop = ${c.fsBishop}; Spencer = ${c.fsSpencer ?? 'não convergiu'}${c.forcaReforcoNecessaria_kN_m != null ? `; força dos reforços ≈ ${c.forcaReforcoNecessaria_kN_m} kN/m` : ''}`
      }))),
      { descricao: 'Superfícies não circulares', formula: 'Morgenstern-Price / Spencer não circular', resultado: 'a verificar no projeto executivo, com parâmetros de ensaio' }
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
  // Geometria efetivamente verificada no motor (base ampliada, nº de linhas
  // de tirantes); na falta dela, a regra prática de lib/geometria.js.
  const dims = dc.dimensoes || GEO.dimensoes(dc.chave, dc.H, dc.soloChave);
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
