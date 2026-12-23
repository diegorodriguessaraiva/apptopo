/**
 * Motor de engenharia geotécnica baseado nas Normas Brasileiras (NBR).
 *
 * Este módulo é determinístico: recebe os parâmetros do terreno (obtidos da
 * análise de IA da topografia e/ou informados pelo usuário) e do projeto
 * desejado, e produz um anteprojeto de contenção de encostas com:
 *   - seleção e ranqueamento de soluções de contenção;
 *   - cálculo de empuxos (Rankine) e verificações preliminares;
 *   - fatores de segurança exigidos pela NBR 11682;
 *   - dimensionamento preliminar (pré-dimensionamento) da solução;
 *   - plano de drenagem, investigações e etapas executivas;
 *   - referências normativas aplicáveis.
 *
 * IMPORTANTE: trata-se de ESTUDO PRELIMINAR / ANTEPROJETO. O projeto executivo
 * exige investigação geotécnica (NBR 6484 / NBR 8036), análise de estabilidade
 * global e responsável técnico habilitado (ART/TRT — Lei 5.194/66).
 */

'use strict';

const GRAU = Math.PI / 180;
const GEO = (typeof require !== 'undefined') ? require('./geometria') : window.GEO;
const EST = (typeof require !== 'undefined') ? require('./estabilidade') : window.EST;
const CAN = (typeof require !== 'undefined') ? require('./canada') : window.CAN;

// ---------------------------------------------------------------------------
// Base normativa
// ---------------------------------------------------------------------------

const NORMAS = {
  'NBR 11682:2009': 'Estabilidade de encostas — define níveis de segurança e fatores de segurança mínimos para estabilidade global de taludes e encostas.',
  'NBR 6122:2022': 'Projeto e execução de fundações — verificação de capacidade de carga da fundação do muro, deslizamento e tombamento.',
  'NBR 8044:2018': 'Projeto geotécnico — procedimentos gerais para elaboração de projetos geotécnicos.',
  'NBR 6484:2020': 'Sondagens de simples reconhecimento com SPT — investigação do subsolo obrigatória para o projeto executivo.',
  'NBR 8036:1983': 'Programação de sondagens de simples reconhecimento dos solos para fundações de edifícios.',
  'NBR 9061:1985': 'Segurança de escavação a céu aberto — escavações provisórias e taludes de obra.',
  'NBR 5629:2018': 'Tirantes ancorados no terreno — projeto, execução e ensaios (básicos, qualificação e recebimento) de tirantes.',
  'NBR 16920-1:2021': 'Muros e taludes em solos reforçados — Parte 1: solos reforçados em aterros (terra armada / geossintéticos).',
  'NBR 16920-2:2021': 'Muros e taludes em solos reforçados — Parte 2: solo grampeado.',
  'NBR 6118:2023': 'Projeto de estruturas de concreto — dimensionamento estrutural de muros de flexão, cortinas e faces de concreto (cobrimentos, fck mínimo por classe de agressividade).',
  'NBR 12190:1992': 'Seleção da impermeabilização — proteção de estruturas enterradas.',
  'NBR 10844:1989': 'Instalações prediais de águas pluviais — condução das águas captadas pelas drenagens superficiais.',
  'NBR 6497:1983': 'Levantamento geotécnico.',
  'NBR 13029:2017': 'Mineração — disposição de estéril em pilhas (referência para aterros de grande porte).'
};

/**
 * NBR 11682:2009 — Tabela de fatores de segurança mínimos para estabilidade
 * global, em função do nível de segurança contra perda de vidas humanas e
 * contra danos materiais e ambientais.
 */
const FS_NBR11682 = {
  alto:  { alto: 1.5, medio: 1.5, baixo: 1.4 },
  medio: { alto: 1.5, medio: 1.4, baixo: 1.3 },
  baixo: { alto: 1.4, medio: 1.3, baixo: 1.2 }
};

/**
 * Parâmetros geotécnicos típicos por classe de solo (valores de referência
 * para anteprojeto; o projeto executivo deve usar ensaios — NBR 6484/6497).
 * gamma em kN/m³, phi em graus, coesao em kPa.
 */
const SOLOS = {
  'areia-fofa':          { nomeEn: 'Loose sand', nome: 'Areia fofa',                     gamma: 17, phi: 28, coesao: 0,  sptTipico: '2–8' },
  'areia-compacta':      { nomeEn: 'Medium dense to dense sand', nome: 'Areia medianamente compacta a compacta', gamma: 19, phi: 34, coesao: 0,  sptTipico: '9–40' },
  'silte':               { nomeEn: 'Silt / silty soil', nome: 'Silte / solo siltoso',           gamma: 18, phi: 28, coesao: 10, sptTipico: '4–15' },
  'argila-mole':         { nomeEn: 'Soft to firm clay', nome: 'Argila mole a média',            gamma: 16, phi: 20, coesao: 15, sptTipico: '2–8' },
  'argila-rija':         { nomeEn: 'Stiff to hard clay', nome: 'Argila rija a dura',             gamma: 19, phi: 25, coesao: 40, sptTipico: '9–30' },
  'solo-residual':       { nomeEn: 'Residual soil / saprolite', nome: 'Solo residual / saprolito',      gamma: 18, phi: 30, coesao: 15, sptTipico: '8–30' },
  'aterro-compactado':   { nomeEn: 'Engineered (compacted) fill', nome: 'Aterro compactado controlado',   gamma: 19, phi: 32, coesao: 5,  sptTipico: '—' },
  'aterro-lancado':      { nomeEn: 'Uncontrolled fill / poor soil', nome: 'Aterro lançado / solo de baixa qualidade', gamma: 16, phi: 22, coesao: 2, sptTipico: '1–5' },
  'rocha-alterada':      { nomeEn: 'Weathered rock', nome: 'Rocha alterada / saprolito rochoso', gamma: 21, phi: 38, coesao: 30, sptTipico: '>40' }
};

// Sobrecarga típica no topo do talude conforme o uso previsto (kPa)
const SOBRECARGA_USO = {
  'nenhum': 0,
  'residencial-unifamiliar': 10,
  'residencial-multifamiliar': 20,
  'comercial': 20,
  'industrial': 30,
  'via-leve': 15,
  'via-pesada': 30,
  'estacionamento': 15,
  'area-verde': 5
};

// ---------------------------------------------------------------------------
// Cálculos geotécnicos (Rankine)
// ---------------------------------------------------------------------------

const GAMMA_W = 9.81;          // peso específico da água (kN/m³)
const K_MINIMO = 0.2;          // empuxo mínimo: σ'a ≥ 0,2·σ'v (solos coesivos — prática usual)

/**
 * Coeficiente de empuxo ativo de Rankine.
 * Para terrapleno inclinado (β > 0) o empuxo atua PARALELO à superfície do
 * terrapleno (inclinado de β): componente horizontal = Ka·cosβ.
 * Rankine só é definido para β < φ: quem chama deve limitar β e avisar.
 */
function coefEmpuxoAtivo(phiGraus, betaGraus = 0) {
  const phi = phiGraus * GRAU;
  if (betaGraus <= 0.5) {
    return Math.pow(Math.tan(Math.PI / 4 - phi / 2), 2);
  }
  const beta = Math.min(betaGraus, phiGraus - 0.1) * GRAU;
  const cb = Math.cos(beta);
  const raiz = Math.sqrt(cb * cb - Math.pow(Math.cos(phi), 2));
  return cb * (cb - raiz) / (cb + raiz);
}

function coefEmpuxoPassivo(phiGraus) {
  const phi = phiGraus * GRAU;
  return Math.pow(Math.tan(Math.PI / 4 + phi / 2), 2);
}

/** Peso específico submerso aproximado (γsat ≈ γ + 1 kN/m³). */
function gammaSubmerso(gamma) {
  return Math.max(gamma + 1 - GAMMA_W, 6);
}

/**
 * Empuxo ativo sobre um plano vertical de altura H (paramento ou plano virtual
 * pelo fim do talão), por integração numérica do diagrama de tensões:
 *
 *   σ'v(z) = γ·z (acima do NA) ; γ·zw + γsub·(z − zw) (abaixo do NA)
 *   σ'a(z) = max( Ka·(σ'v + q) − 2c·√Ka ; K_MINIMO·(σ'v + q) )
 *   u(z)   = γw·(z − zw) abaixo do NA
 *
 * - A coesão só é considerada com terrapleno horizontal; com β > 0 é
 *   desprezada (a favor da segurança). A zona de tração (z < z0) não é
 *   descontada: adota-se o empuxo mínimo, que cobre a trinca de tração.
 * - Com β > 0 o empuxo de terra é inclinado de β: Eh = Ea·cosβ ; Ev = Ea·sinβ.
 * - O ponto de aplicação é o centroide do diagrama efetivamente integrado,
 *   coerente com a resultante (inclui coesão, sobrecarga e água).
 */
function calcularEmpuxos({ H, solo, q = 0, betaGraus = 0, aguaPresente = false, zw = null }) {
  const { gamma, phi } = solo;
  const avisos = [];
  let beta = Math.max(Number(betaGraus) || 0, 0);
  if (beta > phi - 1) {
    avisos.push(`Inclinação do terrapleno (${beta}°) ≥ φ (${phi}°): o talude acima da contenção é instável por si só e a teoria de Rankine não se aplica. Adotado β = ${phi - 1}° apenas para estimativa — exige retaludamento acima do muro ou análise de estabilidade global.`);
    beta = phi - 1;
  }
  const coesao = beta <= 0.5 ? solo.coesao : 0;
  if (beta > 0.5 && solo.coesao > 0) avisos.push('Terrapleno inclinado: coesão desprezada no empuxo (a favor da segurança).');

  const Ka = coefEmpuxoAtivo(phi, beta);
  const Kp = coefEmpuxoPassivo(phi);
  const gSub = gammaSubmerso(gamma);
  const cosb = Math.cos(beta * GRAU), sinb = Math.sin(beta * GRAU);
  const zwEf = aguaPresente ? (zw == null ? H * 0.5 : Math.min(Math.max(zw, 0), H)) : null;

  const n = 400, dz = H / n;
  let Fsolo = 0, Fq = 0, Fterra = 0, Mterra = 0, Fagua = 0, Magua = 0, z0 = 0;
  for (let i = 0; i < n; i++) {
    const z = (i + 0.5) * dz;
    const sv = zwEf == null || z <= zwEf ? gamma * z : gamma * zwEf + gSub * (z - zwEf);
    const sa = Math.max(Ka * (sv + q) - 2 * coesao * Math.sqrt(Ka), K_MINIMO * (sv + q));
    if (Ka * (sv + q) - 2 * coesao * Math.sqrt(Ka) <= 0) z0 = z + dz / 2;
    const u = zwEf != null && z > zwEf ? GAMMA_W * (z - zwEf) : 0;
    Fsolo += Ka * sv * dz;
    Fq += Ka * q * dz;
    Fterra += sa * dz;
    Mterra += sa * dz * (H - z);       // braço medido a partir da base
    Fagua += u * dz;
    Magua += u * dz * (H - z);
  }
  const Eh = Fterra * cosb + Fagua;
  const Ev = Fterra * sinb;
  const zAplic = (Mterra * cosb + Magua) / Math.max(Eh, 1e-9);

  return {
    Ka: +Ka.toFixed(3),
    Kp: +Kp.toFixed(3),
    inclinacaoTerrapleno_graus: +beta.toFixed(1),
    empuxoSolo_kN_m: +Fsolo.toFixed(1),
    empuxoSobrecarga_kN_m: +Fq.toFixed(1),
    empuxoAgua_kN_m: +Fagua.toFixed(1),
    reducaoCoesao_kN_m: +Math.max(Fsolo + Fq - Fterra, 0).toFixed(1),
    profundidadeTrincaTracao_m: +z0.toFixed(2),
    empuxoHorizontal_kN_m: +Eh.toFixed(1),
    empuxoVertical_kN_m: +Ev.toFixed(1),
    empuxoTotal_kN_m: +Eh.toFixed(1),      // = componente horizontal total (terra + água)
    pontoAplicacao_m: +zAplic.toFixed(2),  // altura da resultante horizontal acima da base
    profundidadeNA_m: zwEf,
    avisos,
    observacao: (aguaPresente
      ? 'Empuxo calculado com nível d\'água no maciço. A drenagem eficiente (obrigatória — NBR 11682) elimina a parcela hidrostática e deve ser considerada no projeto executivo.'
      : 'Empuxo calculado sem nível d\'água (maciço drenado).') +
      (coesao > 0 ? ` Coesão considerada com empuxo mínimo σ'a ≥ ${K_MINIMO}·σ'v (cobre a trinca de tração).` : '')
  };
}

// ---------------------------------------------------------------------------
// Seleção de soluções de contenção
// ---------------------------------------------------------------------------

const CATALOGO_SOLUCOES = {
  retaludamento: {
    nome: 'Retaludamento com proteção superficial e drenagem',
    normas: ['NBR 11682:2009', 'NBR 9061:1985'],
    faixaAltura: [0, 15],
    situacao: ['corte', 'natural'],
    requerEspaco: true,
    custoRelativo: 1
  },
  'muro-gravidade-gabiao': {
    nome: 'Muro de gravidade em gabiões',
    normas: ['NBR 11682:2009', 'NBR 6122:2022'],
    faixaAltura: [0, 6],
    situacao: ['corte', 'aterro', 'natural'],
    requerEspaco: false,
    custoRelativo: 2
  },
  'muro-gravidade-concreto': {
    nome: 'Muro de gravidade (concreto ciclópico / pedra argamassada)',
    normas: ['NBR 11682:2009', 'NBR 6122:2022', 'NBR 6118:2023'],
    faixaAltura: [0, 4],
    situacao: ['corte', 'aterro', 'natural'],
    requerEspaco: false,
    custoRelativo: 2
  },
  'muro-flexao': {
    nome: 'Muro de flexão em concreto armado (perfil "L" ou "T" invertido)',
    normas: ['NBR 6118:2023', 'NBR 6122:2022', 'NBR 11682:2009', 'NBR 12190:1992'],
    faixaAltura: [2, 8],
    situacao: ['corte', 'aterro', 'natural'],
    requerEspaco: false,
    custoRelativo: 3
  },
  'solo-grampeado': {
    nome: 'Solo grampeado com face em concreto projetado',
    normas: ['NBR 16920-2:2021', 'NBR 11682:2009', 'NBR 6118:2023'],
    faixaAltura: [3, 20],
    situacao: ['corte', 'natural'],
    requerEspaco: false,
    custoRelativo: 3
  },
  'cortina-atirantada': {
    nome: 'Cortina atirantada (parede de concreto armado com tirantes protendidos)',
    normas: ['NBR 5629:2018', 'NBR 6118:2023', 'NBR 11682:2009', 'NBR 6122:2022'],
    faixaAltura: [4, 30],
    situacao: ['corte', 'natural'],
    requerEspaco: false,
    custoRelativo: 5
  },
  'solo-reforcado': {
    nome: 'Muro de solo reforçado (geossintéticos / terra armada)',
    normas: ['NBR 16920-1:2021', 'NBR 11682:2009'],
    faixaAltura: [2, 20],
    situacao: ['aterro'],
    requerEspaco: true,
    custoRelativo: 3
  },
  'crib-wall-vegetado': {
    nome: 'Muro de peças pré-moldadas intertravadas (crib wall) vegetado',
    normas: ['NBR 11682:2009', 'NBR 6122:2022'],
    faixaAltura: [1, 6],
    situacao: ['corte', 'aterro'],
    requerEspaco: true,
    custoRelativo: 2
  }
};

function selecionarSolucoes(ctx) {
  const { H, situacao, espacoDisponivel, aguaPresente, soloChave, acessoRestrito } = ctx;
  const notas = [];
  const candidatas = [];

  for (const [chave, sol] of Object.entries(CATALOGO_SOLUCOES)) {
    let score = 0;
    const motivos = [];
    if (H < sol.faixaAltura[0] || H > sol.faixaAltura[1]) continue;
    if (!sol.situacao.includes(situacao)) continue;
    if (sol.requerEspaco && !espacoDisponivel) continue;

    // Pontuação por adequação à altura (meio da faixa = melhor)
    const meio = (sol.faixaAltura[0] + sol.faixaAltura[1]) / 2;
    score += 3 - Math.min(3, Math.abs(H - meio) / Math.max(meio, 1) * 3);

    // Regras específicas
    if (chave === 'muro-gravidade-gabiao') {
      score += aguaPresente ? 2.5 : 1;         // gabião é autodrenante
      if (aguaPresente) motivos.push('estrutura drenante, ideal com presença de água');
      if (H <= 4) { score += 1; motivos.push('altura favorável a muro de gravidade'); }
    }
    if (chave === 'muro-flexao') {
      if (H >= 2 && H <= 6) { score += 1.5; motivos.push('faixa de altura ótima para muro de flexão'); }
      if (soloChave === 'argila-mole' || soloChave === 'aterro-lancado') {
        score -= 1; motivos.push('fundação direta exige verificação criteriosa em solo de baixa capacidade (NBR 6122)');
      }
    }
    if (chave === 'solo-grampeado') {
      if (situacao !== 'aterro' && H >= 4) { score += 2; motivos.push('excelente para cortes/encostas naturais acima de 4 m (NBR 16920-2)'); }
      if (soloChave === 'argila-mole' || soloChave === 'areia-fofa' || aguaPresente) {
        score -= 1.5; motivos.push('grampeamento perde eficiência em solos moles/fofos ou com água');
      }
      if (soloChave === 'solo-residual' || soloChave === 'rocha-alterada') { score += 1; motivos.push('solo residual/saprolito é o meio ideal para grampos'); }
    }
    if (chave === 'cortina-atirantada') {
      if (H >= 6) { score += 2; motivos.push('altura elevada favorece cortina atirantada (NBR 5629)'); }
      if (acessoRestrito) { score += 1; motivos.push('executável de cima para baixo, sem grandes escavações'); }
      if (H < 5) score -= 1.5; // cara para alturas baixas
    }
    if (chave === 'solo-reforcado' && situacao === 'aterro') {
      score += 2.5; motivos.push('solução de referência para aterros (NBR 16920-1)');
    }
    if (chave === 'retaludamento') {
      if (espacoDisponivel && H <= 8) { score += 1.5; motivos.push('menor custo quando há espaço para abatimento do talude'); }
      else score -= 1;
    }
    if (chave === 'crib-wall-vegetado' && H <= 4) { score += 0.5; motivos.push('boa integração paisagística'); }

    candidatas.push({ chave, nome: sol.nome, score: +score.toFixed(2), normas: sol.normas, motivos, custoRelativo: sol.custoRelativo });
  }

  candidatas.sort((a, b) => b.score - a.score);
  if (candidatas.length === 0) {
    notas.push('Nenhuma solução do catálogo cobre integralmente os parâmetros informados — caso de obra especial; recomenda-se consultoria geotécnica dedicada.');
  }
  return { candidatas, notas };
}

// ---------------------------------------------------------------------------
// Estabilidade externa de muros (gravidade, flexão, solo reforçado, crib wall)
// ---------------------------------------------------------------------------

// Fatores de segurança mínimos para muros (NBR 11682:2009 / NBR 6122:2022).
const FS_MURO = { deslizamento: 1.5, tombamento: 2.0, capacidadeCarga: 3.0 };
const GAMMA_CONCRETO = 25;     // concreto armado (kN/m³)
const GAMMA_CICLOPICO = 22;    // concreto ciclópico (kN/m³)
const GAMMA_GABIAO = 17;       // pedra com ~30% de vazios (kN/m³)
const GAMMA_CRIB = 18;         // peças de concreto + enchimento granular (média)

const MUROS_VERIFICAVEIS = ['muro-gravidade-gabiao', 'muro-gravidade-concreto', 'muro-flexao', 'solo-reforcado', 'crib-wall-vegetado'];

/** Largura (base / comprimento de reforço) que governa cada tipo de muro. */
function larguraGovernante(chave, dims) {
  if (chave === 'solo-reforcado') return dims.Lreforco;
  if (chave === 'crib-wall-vegetado') return dims.largura;
  return dims.base;
}

/**
 * Pesos estabilizantes (kN/m) e braços (m) medidos a partir do PÉ (frente)
 * da base, e o plano vertical onde atua o empuxo (x = B, altura Hp).
 * O solo sobre o talão/reforços entra como peso; a sobrecarga sobre ele NÃO
 * é contada como estabilizante (a favor da segurança).
 */
function blocosDoMuro(chave, dims, ctx) {
  const { H, solo } = ctx;
  const tb = Math.tan((ctx.betaEmpuxo || 0) * GRAU);
  const blocos = [];
  let B, Hp = H;
  switch (chave) {
    case 'muro-gravidade-gabiao': {
      B = dims.base;
      const n = dims.camadas, hc = dims.alturaCamada, rec = dims.recuo, wmin = Math.min(dims.larguraMinCamada || 1, B);
      for (let i = 0; i < n; i++) {
        const h = Math.min(hc, H - i * hc);
        if (h <= 0) break;
        const w = Math.max(B - rec * i, wmin);          // face em degraus, tardoz vertical em x = B
        blocos.push({ nome: `Gabião camada ${i + 1}`, W: w * h * GAMMA_GABIAO, x: B - w / 2 });
      }
      break;
    }
    case 'muro-gravidade-concreto': {
      B = dims.base; const t = dims.topo;
      // Seção trapezoidal simétrica (como no desenho): centroide em B/2.
      blocos.push({ nome: 'Concreto ciclópico', W: (B + t) / 2 * H * GAMMA_CICLOPICO, x: B / 2 });
      // Cunha de solo sobre o tardoz inclinado (entre a face e o plano x = B).
      const a = (B - t) / 2;
      blocos.push({ nome: 'Solo sobre o tardoz', W: 0.5 * a * H * solo.gamma, x: B - a / 3 });
      break;
    }
    case 'muro-flexao': {
      B = dims.base;
      const p = dims.ponta, eb = dims.espHasteBase, et = dims.espHasteTopo, es = dims.espSapata;
      const hs = H - es, L = B - p - eb;                 // altura da haste; comprimento do talão
      blocos.push({ nome: 'Sapata', W: B * es * GAMMA_CONCRETO, x: B / 2 });
      blocos.push({ nome: 'Haste (parte retangular)', W: et * hs * GAMMA_CONCRETO, x: p + et / 2 });
      blocos.push({ nome: 'Haste (mísula do tardoz)', W: 0.5 * (eb - et) * hs * GAMMA_CONCRETO, x: p + et + (eb - et) / 3 });
      blocos.push({ nome: 'Solo sobre o talão', W: L * hs * solo.gamma, x: p + eb + L / 2 });
      blocos.push({ nome: 'Solo junto à mísula', W: 0.5 * (eb - et) * hs * solo.gamma, x: p + et + 2 * (eb - et) / 3 });
      if (tb > 0) blocos.push({ nome: 'Cunha do terrapleno sobre o talão', W: 0.5 * L * L * tb * solo.gamma, x: p + eb + 2 * L / 3 });
      Hp = H + L * tb;
      break;
    }
    case 'solo-reforcado': {
      B = dims.Lreforco;
      blocos.push({ nome: 'Maciço reforçado', W: B * H * solo.gamma, x: B / 2 });
      if (tb > 0) blocos.push({ nome: 'Cunha do terrapleno', W: 0.5 * B * B * tb * solo.gamma, x: 2 * B / 3 });
      Hp = H + B * tb;
      break;
    }
    case 'crib-wall-vegetado': {
      B = dims.largura;
      // Inclinação da face para trás desprezada (a favor da segurança).
      blocos.push({ nome: 'Crib wall (peças + enchimento)', W: B * H * GAMMA_CRIB, x: B / 2 });
      break;
    }
    default:
      return null;
  }
  return { B, Hp, blocos };
}

/** Capacidade de carga (Vesic / Meyerhof, sapata corrida, área efetiva B' = B − 2e). */
function capacidadeCarga({ solo, Bef, Df, N, T, submerso }) {
  const phi = solo.phi * GRAU, c = solo.coesao;
  const Nq = Math.exp(Math.PI * Math.tan(phi)) * Math.pow(Math.tan(Math.PI / 4 + phi / 2), 2);
  const Nc = (Nq - 1) / Math.tan(phi);
  const Ng = 2 * (Nq + 1) * Math.tan(phi);
  const alfa = Math.atan2(T, N) / GRAU;                       // inclinação da resultante (°)
  const iq = Math.pow(1 - alfa / 90, 2), ic = iq;
  const ig = alfa < solo.phi ? Math.pow(1 - alfa / solo.phi, 2) : 0;
  const g = submerso ? gammaSubmerso(solo.gamma) : solo.gamma;
  const q0 = solo.gamma * Df;
  const qult = c * Nc * ic + q0 * Nq * iq + 0.5 * g * Bef * Ng * ig;
  return { qult, Nc, Nq, Ng, alfa, ic, iq, ig };
}

/**
 * Verificações de estabilidade externa de um muro com geometria `dims`:
 * deslizamento, tombamento, excentricidade (resultante no núcleo central,
 * |e| ≤ B/6), tensões na base e capacidade de carga (FS ≥ 3, NBR 6122).
 * Empuxo passivo à frente desprezado (a favor da segurança).
 */
function analisarMuro(chave, dims, ctx) {
  const geo = blocosDoMuro(chave, dims, ctx);
  if (!geo) return null;
  const { B, Hp, blocos } = geo;
  const { solo } = ctx;
  const emp = calcularEmpuxos({ H: Hp, solo, q: ctx.q, betaGraus: ctx.betaEmpuxo, aguaPresente: ctx.aguaPresente, zw: ctx.zw });

  const W = blocos.reduce((s, b) => s + b.W, 0);
  const MW = blocos.reduce((s, b) => s + b.W * b.x, 0);
  const Eh = emp.empuxoHorizontal_kN_m, Ev = emp.empuxoVertical_kN_m, yE = emp.pontoAplicacao_m;

  // Subpressão: diagrama triangular sob a base, γw·hw no tardoz e zero no pé
  // (pé drenado). hw = altura do NA acima da base no plano do tardoz.
  const hw = ctx.aguaPresente ? Math.max(Hp - (emp.profundidadeNA_m ?? Hp), 0) : 0;
  const U = 0.5 * GAMMA_W * hw * B, xU = 2 * B / 3;

  const N = W + Ev - U;                               // força normal na base
  const Mest = MW + Ev * B;                           // momentos estabilizantes em torno do pé
  const Mtomb = Eh * yE + U * xU;                     // momentos tombadores
  const fsTomb = Mest / Math.max(Mtomb, 1e-9);

  const xR = (Mest - Mtomb) / Math.max(N, 1e-9);      // posição da resultante a partir do pé
  const e = B / 2 - xR;
  const Bef = Math.max(B - 2 * Math.abs(e), 0);
  const nucleoOk = N > 0 && Math.abs(e) <= B / 6;

  let sMax, sMin;
  if (N <= 0 || xR <= 0 || xR >= B) { sMax = Infinity; sMin = 0; }
  else if (nucleoOk) { sMax = N / B * (1 + 6 * Math.abs(e) / B); sMin = N / B * (1 - 6 * Math.abs(e) / B); }
  else { sMax = 2 * N / (3 * Math.min(xR, B - xR)); sMin = 0; }

  const delta = (2 / 3) * solo.phi * GRAU;            // atrito base–solo δ = 2/3·φ
  const adesao = (2 / 3) * solo.coesao;               // adesão ca = 2/3·c na área comprimida
  const fsDesl = (Math.max(N, 0) * Math.tan(delta) + adesao * Bef) / Math.max(Eh, 1e-9);

  const Df = dims.embutimento || 0;
  const cap = capacidadeCarga({ solo, Bef, Df, N: Math.max(N, 1e-9), T: Eh, submerso: hw > 0 });
  const fsCap = Bef > 0 && N > 0 ? cap.qult * Bef / N : 0;

  const r = x => +x.toFixed(2);
  return {
    B: r(B), Hp: r(Hp), empuxo: emp, blocos: blocos.map(b => ({ ...b, W: r(b.W), x: r(b.x) })),
    W: r(W), Ev: r(Ev), Eh: r(Eh), yE: r(yE), U: r(U), N: r(N),
    Mest: r(Mest), Mtomb: r(Mtomb), xR: r(xR), e: r(e), Bef: r(Bef),
    sigmaMax_kPa: Number.isFinite(sMax) ? r(sMax) : null, sigmaMin_kPa: r(sMin),
    qult_kPa: r(cap.qult), inclinacaoCarga_graus: r(cap.alfa),
    fsDesl: r(fsDesl), fsTomb: r(fsTomb), fsCap: r(fsCap), nucleoOk,
    atende: fsDesl >= FS_MURO.deslizamento && fsTomb >= FS_MURO.tombamento && nucleoOk && fsCap >= FS_MURO.capacidadeCarga
  };
}

/**
 * Dimensionamento automático: amplia a base (passos de 5% de H) até que todas
 * as verificações externas sejam atendidas, até o limite prático de cada tipo.
 */
const LARGURA_MAX_REL = {
  'muro-gravidade-gabiao': 1.0, 'muro-gravidade-concreto': 1.0, 'muro-flexao': 1.2,
  'solo-reforcado': 1.2, 'crib-wall-vegetado': 1.0
};
function dimensionarMuro(chave, ctx) {
  const { H } = ctx;
  let dims = GEO.dimensoes(chave, H, ctx.soloChave);
  let an = analisarMuro(chave, dims, ctx);
  const B0 = larguraGovernante(chave, dims);
  const Bmax = Math.max(LARGURA_MAX_REL[chave] * H, B0);
  const passo = Math.max(0.05 * H, 0.1);
  let B = B0;
  while (!an.atende && B + 1e-9 < Bmax) {
    B = Math.min(B + passo, Bmax);
    dims = GEO.dimensoes(chave, H, ctx.soloChave, { base: B });
    an = analisarMuro(chave, dims, ctx);
  }
  return { dims, analise: an, ampliado: B > B0 + 1e-9, larguraInicial: B0 };
}

// ---------------------------------------------------------------------------
// Pré-dimensionamento da solução escolhida
// ---------------------------------------------------------------------------

const CARGA_MAX_TIRANTE_kN = 450;   // carga de trabalho máxima usual por tirante

/**
 * Cortina atirantada: tirantes distribuídos em `linhas` (espV = H/linhas,
 * espH = 2,5 m). Carga de trabalho por tirante, admitindo que todo o empuxo
 * horizontal é absorvido pelos tirantes (sem apoio no pé — a favor da
 * segurança): T = Eh·espH / (linhas·cos α). Se T excede a carga máxima
 * usual, acrescentam-se linhas (espaçamento vertical mínimo 1,5 m).
 */
function dimensionarCortina(ctx, empuxos) {
  const { H } = ctx;
  let dims = GEO.dimensoes('cortina-atirantada', H, ctx.soloChave);
  const cosA = Math.cos(dims.inclinacaoGrausTirante * GRAU);
  const carga = d => empuxos.empuxoHorizontal_kN_m * d.espH / (d.linhas * cosA);
  while (carga(dims) > CARGA_MAX_TIRANTE_kN && H / (dims.linhas + 1) >= 1.5) {
    dims = GEO.dimensoes('cortina-atirantada', H, ctx.soloChave, { linhas: dims.linhas + 1 });
  }
  const T = carga(dims);
  return { dims, cargaTrabalho_kN: Math.ceil(T / 10) * 10, excedeMaximo: T > CARGA_MAX_TIRANTE_kN };
}

function preDimensionar(chave, ctx, empuxos, calc) {
  const { H } = ctx;
  const dm = calc && calc.dims ? calc.dims : GEO.dimensoes(chave, H, ctx.soloChave);
  const d = {};

  switch (chave) {
    case 'muro-gravidade-gabiao': {
      d.tipo = 'Muro de gabiões em degraus';
      d.geometria = {
        'Altura total (m)': dm.H,
        'Largura da base (m)': dm.base,
        'Número de camadas (caixas h=1,0 m)': dm.camadas,
        'Recuo por camada (m)': dm.recuo,
        'Largura mínima de camada (m)': dm.larguraMinCamada,
        'Embutimento da base (m)': dm.embutimento,
        'Inclinação da face (°) — recomendada': dm.inclinacaoFaceGraus
      };
      d.materiais = [
        'Caixas de gabião em malha hexagonal de dupla torção, arame revestido (Zn/Al ou PVC quando agressivo)',
        'Pedra-de-mão sã, D50 ≥ 1,5× abertura da malha (tip. 15–25 cm)',
        'Geotêxtil não tecido (≥ 200 g/m²) no tardoz como filtro'
      ];
      break;
    }
    case 'muro-gravidade-concreto': {
      d.tipo = 'Muro de gravidade em concreto ciclópico';
      d.geometria = {
        'Altura total (m)': dm.H,
        'Largura da base (m)': dm.base,
        'Largura do topo (m)': dm.topo,
        'Embutimento da base (m)': dm.embutimento
      };
      d.materiais = [
        'Concreto ciclópico fck ≥ 15 MPa com 30% de pedra-de-mão',
        'Barbacãs Ø100 mm a cada 1,5 m (horizontal) e 1,0 m (vertical), com bolsão drenante',
        'Junta de dilatação a cada 10 m'
      ];
      break;
    }
    case 'muro-flexao': {
      d.tipo = 'Muro de flexão em concreto armado';
      d.geometria = {
        'Altura total (m)': dm.H,
        'Largura da sapata (m)': dm.base,
        'Ponta (frente) da sapata (m)': dm.ponta,
        'Talão (trás) da sapata (m)': dm.talao,
        'Espessura da haste no topo (m)': dm.espHasteTopo,
        'Espessura da haste na base (m)': dm.espHasteBase,
        'Espessura da sapata (m)': dm.espSapata,
        'Embutimento da sapata (m)': dm.embutimento,
        'Dente de cisalhamento (m)': dm.dente,
        'Contrafortes': dm.contrafortes ? 'Sim — a cada ~2,5 m (muro com contrafortes)' : 'Não necessários'
      };
      d.materiais = [
        `Concreto fck ≥ 30 MPa (CAA II — NBR 6118), cobrimento 4,0 cm (face em contato com solo: 4,5 cm)`,
        'Aço CA-50; armadura principal vertical no tardoz da haste',
        'Impermeabilização do tardoz (NBR 12190) + dreno de geocomposto',
        'Barbacãs Ø75–100 mm a cada 1,5 m × 1,0 m'
      ];
      break;
    }
    case 'solo-grampeado': {
      d.tipo = 'Solo grampeado (NBR 16920-2)';
      d.geometria = {
        'Altura grampeada (m)': dm.H,
        'Malha de grampos (m × m)': `${dm.malhaH} × ${dm.malhaV} (máx. 2,0 × 2,0)`,
        'Número de linhas de grampos': dm.linhas,
        'Comprimento dos grampos (m)': dm.Lgrampo,
        'Inclinação dos grampos (°)': '10–15 abaixo da horizontal',
        'Diâmetro da perfuração (mm)': dm.perfuracaoMM,
        'Barra de aço': 'CA-50 Ø20–25 mm, injeção de calda de cimento (bainha + 1ª fase; reinjeção se necessário)',
        'Face': 'Concreto projetado 8–10 cm com 1 tela Q-138 (2 telas se h > 10 m)'
      };
      d.materiais = [
        'Calda de cimento fck ≥ 25 MPa, fator a/c ≤ 0,5',
        'Placas e porcas de reação nos grampos da 1ª linha',
        'Drenos sub-horizontais profundos (DHP) Ø50 mm, L ≥ 6 m, 1 a cada 20–35 m² de face',
        'Canaletas de crista e pé + escada d\'água'
      ];
      d.ensaios = 'Ensaios de arrancamento em no mínimo 1% dos grampos (mín. 2 por obra) — NBR 16920-2.';
      break;
    }
    case 'cortina-atirantada': {
      d.tipo = 'Cortina atirantada (NBR 5629)';
      d.geometria = {
        'Altura da cortina (m)': dm.H,
        'Espessura da parede de C.A. (m)': dm.espParede,
        'Linhas de tirantes': dm.linhas,
        'Espaçamento vertical (m)': dm.espV,
        'Espaçamento horizontal (m)': dm.espH,
        'Inclinação dos tirantes (°)': dm.inclinacaoGrausTirante,
        'Carga de trabalho por tirante (kN) — estimativa': calc ? calc.cargaTrabalho_kN : null,
        'Comprimento livre mínimo (m)': dm.comprimentoLivre,
        'Comprimento do bulbo (m)': '6–10 (definir por ensaio)'
      };
      d.materiais = [
        'Tirantes de cordoalhas CP-190 RB ou monobarra, protegidos contra corrosão (classe conforme vida útil — NBR 5629)',
        'Concreto fck ≥ 30 MPa (NBR 6118), execução em nichos alternados (cima para baixo)',
        'Drenos de paramento (barbacãs) + DHP quando houver água'
      ];
      d.ensaios = 'Todos os tirantes recebem ensaio de recebimento; ensaios de qualificação em ≥ 1% dos tirantes — cargas de ensaio conforme NBR 5629 (tirantes permanentes).';
      break;
    }
    case 'solo-reforcado': {
      d.tipo = 'Muro de solo reforçado com geossintéticos (NBR 16920-1)';
      d.geometria = {
        'Altura (m)': dm.H,
        'Comprimento dos reforços (m)': dm.Lreforco,
        'Espaçamento vertical dos reforços (m)': dm.espV,
        'Face': 'Blocos segmentais, painéis pré-moldados ou face envelopada vegetada',
        'Embutimento (m)': dm.embutimento
      };
      d.materiais = [
        'Geogrelhas com resistência de projeto definida com fatores de redução (fluência, dano de instalação, degradação) — NBR 16920-1',
        'Solo de aterro selecionado (preferência granular, IP < 20), compactado a ≥ 95% PN',
        'Dreno de base e dreno de tardoz em brita envelopada com geotêxtil'
      ];
      break;
    }
    case 'retaludamento': {
      d.tipo = 'Retaludamento com banquetas e proteção superficial';
      d.geometria = {
        'Inclinação recomendada dos taludes': `${dm.inclV}V:${String(dm.inclH).replace('.', ',')}H (a confirmar por análise de estabilidade global)`,
        'Altura máxima por banco (m)': dm.alturaBanco,
        'Largura das banquetas/bermas (m)': '≥ 2,0 (com canaleta)',
        'Proteção superficial': 'Hidrossemeadura / biomanta; tela argamassada apenas em trechos críticos'
      };
      d.materiais = [
        'Canaletas de crista, banqueta e pé em concreto, com descidas d\'água (escadas hidráulicas)',
        'Vegetação de raízes profundas (evitar espécies de grande porte na crista)'
      ];
      break;
    }
    case 'crib-wall-vegetado': {
      d.tipo = 'Muro pré-moldado intertravado (crib wall) vegetado';
      d.geometria = {
        'Altura (m)': dm.H,
        'Largura da célula (m)': dm.largura,
        'Inclinação da face': '1V:0,25H a 1V:0,5H',
        'Embutimento (m)': dm.embutimento
      };
      d.materiais = [
        'Peças pré-moldadas de concreto fck ≥ 25 MPa',
        'Enchimento das células com material granular e solo vegetal na face',
        'Geotêxtil de transição no tardoz'
      ];
      break;
    }
    default:
      d.tipo = 'Solução especial';
      d.geometria = {};
      d.materiais = [];
  }

  if (calc && calc.ampliado) {
    d.observacaoDimensionamento = `Largura ampliada de ${calc.larguraInicial} m (regra prática) para ${larguraGovernante(chave, dm)} m para atender às verificações de estabilidade externa.`;
  }
  if (ctx.aguaPresente) {
    d.drenagemReforcada = 'Presença de água detectada: incluir drenos sub-horizontais profundos (DHP), dreno de tardoz contínuo e monitoramento de piezômetros.';
  }
  return d;
}

// ---------------------------------------------------------------------------
// Verificações de estabilidade externa — formato do relatório
// ---------------------------------------------------------------------------

function verificarEstabilidadeExterna(chave, ctx, calc, fsGlobalReq, eg) {
  const verif = [];
  const an = calc && calc.analise;

  if (an) {
    verif.push({
      verificacao: 'Deslizamento da base',
      norma: 'NBR 11682 / NBR 6122',
      fsCalculado: an.fsDesl,
      fsMinimo: FS_MURO.deslizamento,
      atende: an.fsDesl >= FS_MURO.deslizamento,
      nota: `FS = (N·tan δ + ca·B') / Eh, δ = 2/3·φ, ca = 2/3·c; N = ${an.N} kN/m, Eh = ${an.Eh} kN/m. Empuxo passivo desprezado.`
    });
    verif.push({
      verificacao: 'Tombamento (em torno do pé)',
      norma: 'NBR 11682 / NBR 6122',
      fsCalculado: an.fsTomb,
      fsMinimo: FS_MURO.tombamento,
      atende: an.fsTomb >= FS_MURO.tombamento,
      nota: `FS = ΣM estabilizantes / ΣM tombadores = ${an.Mest} / ${an.Mtomb} kN·m/m (braços reais de cada bloco${an.U > 0 ? '; inclui subpressão' : ''}).`
    });
    verif.push({
      verificacao: 'Excentricidade da resultante (núcleo central)',
      norma: 'NBR 6122:2022',
      fsCalculado: null,
      fsMinimo: null,
      atende: an.nucleoOk,
      nota: `e = ${an.e} m; limite B/6 = ${(an.B / 6).toFixed(2)} m (base inteiramente comprimida).`
    });
    verif.push({
      verificacao: 'Capacidade de carga da fundação',
      norma: 'NBR 6122:2022',
      fsCalculado: an.fsCap,
      fsMinimo: FS_MURO.capacidadeCarga,
      atende: an.fsCap >= FS_MURO.capacidadeCarga,
      nota: `Vesic/Meyerhof com base efetiva B' = ${an.Bef} m e inclinação da carga ${an.inclinacaoCarga_graus}°: q,ult = ${an.qult_kPa} kPa; σmáx = ${an.sigmaMax_kPa ?? '—'} kPa, σmín = ${an.sigmaMin_kPa} kPa. Solo de fundação admitido igual ao do maciço — confirmar por sondagens SPT (NBR 6484).`
    });
  } else if (chave === 'cortina-atirantada' || chave === 'solo-grampeado') {
    verif.push({
      verificacao: chave === 'cortina-atirantada' ? 'Capacidade de ancoragem dos tirantes' : 'Arrancamento dos grampos',
      norma: chave === 'cortina-atirantada' ? 'NBR 5629:2018' : 'NBR 16920-2:2021',
      fsCalculado: null,
      fsMinimo: chave === 'cortina-atirantada' ? 1.75 : 2.0,
      atende: null,
      nota: 'Comprovada obrigatoriamente por ensaios de campo (arrancamento/recebimento).'
    });
    verif.push({
      verificacao: 'Estabilidade interna (superfícies passando pelos reforços)',
      norma: chave === 'solo-grampeado' ? 'NBR 16920-2:2021' : 'NBR 5629:2018',
      fsCalculado: null,
      fsMinimo: fsGlobalReq,
      atende: null,
      nota: 'Analisar por equilíbrio limite (Bishop/Spencer/Morgenstern-Price) no projeto executivo.'
    });
  }

  const cens = eg && eg.cenarios ? eg.cenarios : [];
  if (!cens.length) {
    verif.push({
      verificacao: 'Estabilidade global da encosta (ruptura profunda)',
      norma: 'NBR 11682:2009',
      fsCalculado: null,
      fsMinimo: fsGlobalReq,
      atende: null,
      nota: 'Obrigatória — análise por equilíbrio limite com superfícies circulares e não circulares englobando a contenção.'
    });
  }
  for (const c of cens) {
    const metodo = c.fsSpencer != null ? `Bishop ${c.fsBishop} · Spencer ${c.fsSpencer}` : `Bishop ${c.fsBishop} (Spencer não convergiu)`;
    verif.push({
      verificacao: `Estabilidade global — ${c.nome}`,
      norma: 'NBR 11682:2009',
      fsCalculado: c.fsMinimo,
      fsMinimo: fsGlobalReq,
      atende: c.nome.startsWith('Situação atual') ? (c.fsMinimo == null ? null : c.fsMinimo >= fsGlobalReq) : c.atende,
      nota: (c.fsMinimo == null ? 'Não foi encontrada superfície crítica válida.' : `Equilíbrio limite, superfícies circulares: ${metodo}. Círculo crítico: centro (${c.circulo.xc}; ${c.circulo.yc}) m, R = ${c.circulo.R} m, profundidade máx. ${c.circulo.profundidadeMax} m.`) +
        (c.forcaReforcoNecessaria_kN_m != null ? ` Força estabilizante a ser fornecida pelos reforços ≈ ${c.forcaReforcoNecessaria_kN_m} kN/m.` : '') +
        (c.nota ? ' ' + c.nota : '') +
        ' Superfícies não circulares e parâmetros de ensaio no projeto executivo.'
    });
  }

  return verif;
}

// ---------------------------------------------------------------------------
// Plano de drenagem, investigações e execução
// ---------------------------------------------------------------------------

function planoDrenagem(ctx) {
  const itens = [
    'Canaleta de crista em concreto, revestida, a ≥ 1,5 m da borda do talude, conduzindo a escada d\'água (NBR 11682 exige controle das águas superficiais).',
    'Canaleta de pé de talude com lançamento em rede pluvial ou dissipador (NBR 10844 para interligação predial).',
    'Dreno de tardoz: geocomposto drenante ou camada de areia/brita envelopada em geotêxtil, em toda a altura da contenção.',
    'Barbacãs Ø75–100 mm em malha máxima 1,5 m (horizontal) × 1,0 m (vertical), com bolsão de brita.'
  ];
  if (ctx.aguaPresente) {
    itens.push('Drenos sub-horizontais profundos (DHP) Ø50 mm, comprimento ≥ 6 m, para rebaixar o nível freático do maciço.');
    itens.push('Instalar piezômetros/medidores de NA e monitorar antes, durante e após a obra.');
  }
  if (ctx.situacao === 'aterro') {
    itens.push('Dreno de base (colchão drenante) sob o aterro, com saída livre garantida.');
  }
  return itens;
}

function investigacoesMinimas(ctx) {
  const ext = ctx.extensao_m || 30;
  const numSondagens = Math.max(3, Math.ceil(ext / 25));
  return [
    `Sondagens SPT (NBR 6484): mínimo ${numSondagens} furos ao longo da contenção (1 a cada ~25 m, mínimo 3), atingindo profundidade ≥ 1,5× a altura da contenção abaixo da cota de apoio.`,
    'Levantamento planialtimétrico cadastral com seções transversais a cada 20 m (confirmar a topografia analisada).',
    'Caracterização de laboratório (granulometria, limites de Atterberg, umidade) das camadas representativas.',
    ctx.aguaPresente
      ? 'Instalação de ≥ 2 piezômetros para definição do regime de água subterrânea.'
      : 'Verificação de NA nas sondagens em duas épocas (seca/chuvosa) quando possível.',
    'Ensaios de cisalhamento direto ou triaxial se a análise de estabilidade global indicar sensibilidade aos parâmetros de resistência.'
  ];
}

function etapasExecutivas(chave, ctx) {
  const comuns = [
    'Serviços preliminares: limpeza, locação topográfica, proteção contra águas de chuva (lonas/canaletas provisórias — NBR 9061).',
    'Implantação da drenagem superficial provisória antes de qualquer escavação.'
  ];
  const porSolucao = {
    'muro-gravidade-gabiao': [
      'Escavação e regularização da fundação; embutimento mínimo previsto.',
      'Lançamento do geotêxtil de tardoz e montagem das caixas por camadas, com amarração e pedra arrumada nas faces.',
      'Reaterro compactado em camadas de 20 cm simultâneo à subida do muro.'
    ],
    'muro-gravidade-concreto': [
      'Escavação da fundação, apiloamento e lastro de concreto magro (5 cm).',
      'Concretagem por etapas com juntas; instalação de barbacãs durante a concretagem.',
      'Reaterro compactado com material drenante junto ao tardoz.'
    ],
    'muro-flexao': [
      'Escavação, lastro de concreto magro e execução da sapata (armação/concretagem).',
      'Execução da haste em painéis, impermeabilização do tardoz (NBR 12190).',
      'Dreno de tardoz + barbacãs; reaterro compactado em camadas de 20 cm (compactador leve junto ao muro).'
    ],
    'solo-grampeado': [
      'Execução em nichos/painéis descendentes, altura máxima de 1,5–2,0 m por etapa (nunca escavar a face inteira).',
      'Por painel: escavação → perfuração e injeção dos grampos → tela + concreto projetado → drenos de paramento.',
      'Ensaios de arrancamento nos grampos-teste antes da produção (NBR 16920-2).'
    ],
    'cortina-atirantada': [
      'Execução descendente em nichos alternados: escavação parcial → parede de C.A. do painel → perfuração, instalação, injeção e protensão dos tirantes.',
      'Ensaios de recebimento em 100% dos tirantes (NBR 5629) antes da incorporação.',
      'Prosseguir para a linha inferior somente após protensão da linha superior.'
    ],
    'solo-reforcado': [
      'Preparo da fundação e dreno de base; montagem da 1ª fiada da face.',
      'Ciclos de: lançamento do reforço → aterro compactado (camadas ≤ 30 cm, ≥ 95% PN) → nova fiada.',
      'Controle tecnológico de compactação a cada camada (NBR 16920-1).'
    ],
    retaludamento: [
      'Corte descendente conforme seções de projeto, com conferência topográfica por banco.',
      'Execução imediata das canaletas de cada banqueta concluída.',
      'Proteção superficial (hidrossemeadura/biomanta) em até 15 dias após exposição do talude.'
    ],
    'crib-wall-vegetado': [
      'Fundação nivelada em brita/concreto magro; montagem das peças com intertravamento.',
      'Enchimento das células com material granular compactado; solo vegetal na face.',
      'Plantio da vegetação e irrigação inicial.'
    ]
  };
  const finais = [
    'Recomposição superficial, plantio e limpeza final.',
    'Monitoramento pós-obra: inspeções após chuvas intensas no 1º ano; marcos superficiais se houver estruturas sensíveis a jusante/montante.',
    'Emissão de as-built e manual de manutenção (limpeza de canaletas e barbacãs a cada 6 meses).'
  ];
  return [...comuns, ...(porSolucao[chave] || []), ...finais];
}

// ---------------------------------------------------------------------------
// Função principal
// ---------------------------------------------------------------------------

/**
 * Gera o anteprojeto de contenção.
 * @param {object} p Parâmetros consolidados (usuário + IA):
 *   alturaTalude_m, inclinacaoTalude_graus, extensao_m, situacao ('corte'|'aterro'|'natural'),
 *   tipoSolo (chave de SOLOS), usoPrevisto (chave de SOBRECARGA_USO), sobrecargaAdicional_kPa,
 *   aguaPresente (bool), profundidadeNA_m, espacoDisponivel (bool), acessoRestrito (bool),
 *   riscoVidas ('alto'|'medio'|'baixo'), riscoMateriais ('alto'|'medio'|'baixo')
 */
/**
 * Camadas da sondagem: [{ profundidadeBase_m, tipoSolo } ou { profundidadeBase_m,
 * nome, gamma, phi, coesao }], de cima para baixo, profundidades a partir do
 * topo do talude. A última camada se estende para baixo indefinidamente.
 */
function normalizarCamadas(lista, H) {
  if (!Array.isArray(lista)) return [];
  const out = [];
  for (const c of lista) {
    if (!c) continue;
    let solo, chave;
    if (c.gamma != null && c.phi != null) {
      solo = { nome: c.nome || 'Camada de sondagem', gamma: Number(c.gamma), phi: Number(c.phi), coesao: Number(c.coesao) || 0, sptTipico: c.spt || '—' };
      chave = c.tipoSolo && SOLOS[c.tipoSolo] ? c.tipoSolo : 'personalizado';
      if (!(solo.gamma > 0) || !(solo.phi >= 0)) continue;
    } else if (SOLOS[c.tipoSolo]) {
      solo = SOLOS[c.tipoSolo]; chave = c.tipoSolo;
    } else continue;
    const prof = c.profundidadeBase_m === '' || c.profundidadeBase_m == null ? null : Number(c.profundidadeBase_m);
    out.push({ chave, solo, profundidadeBase_m: prof });
  }
  out.forEach((c, i) => { c.cotaBase = (i === out.length - 1 || c.profundidadeBase_m == null) ? -Infinity : H - c.profundidadeBase_m; });
  return out;
}

function gerarProjetoContencao(p) {
  const H = Math.min(Math.max(Number(p.alturaTalude_m) || 3, 0.5), 40);
  // Sondagem / perfil de camadas (opcional): profundidades medidas a partir
  // do topo do talude. A 1ª camada governa o empuxo e as verificações do muro;
  // todas entram na estabilidade global.
  const camadas = normalizarCamadas(p.camadas, H);
  const soloChave = camadas.length ? camadas[0].chave : (SOLOS[p.tipoSolo] ? p.tipoSolo : 'solo-residual');
  const solo = camadas.length ? camadas[0].solo : SOLOS[soloChave];
  const camadasEst = camadas.map(c => ({ cotaBase: c.cotaBase, solo: c.solo }));
  const beta = Math.min(Math.max(Number(p.inclinacaoTalude_graus) || 0, 0), 60);
  // Inclinação do terreno ATRÁS da contenção depois da obra (terrapleno).
  // Não confundir com a inclinação atual da encosta: num corte contido, o
  // terreno acima do muro normalmente fica plano (β = 0).
  const betaTerrapleno = Math.min(Math.max(Number(p.inclinacaoTerrapleno_graus) || 0, 0), 60);
  const riscoVidas = FS_NBR11682[p.riscoVidas] ? p.riscoVidas : 'alto';
  const riscoMateriais = FS_NBR11682.alto[p.riscoMateriais] ? p.riscoMateriais : 'medio';
  const fsGlobalReq = FS_NBR11682[riscoVidas][riscoMateriais];

  const q = (SOBRECARGA_USO[p.usoPrevisto] ?? 10) + (Number(p.sobrecargaAdicional_kPa) || 0);

  const ctx = {
    H,
    beta,
    betaEmpuxo: betaTerrapleno,
    solo,
    soloChave,
    q,
    situacao: ['corte', 'aterro', 'natural'].includes(p.situacao) ? p.situacao : 'corte',
    aguaPresente: !!p.aguaPresente,
    zw: p.profundidadeNA_m != null ? Number(p.profundidadeNA_m) : null,
    espacoDisponivel: !!p.espacoDisponivel,
    acessoRestrito: !!p.acessoRestrito,
    extensao_m: Number(p.extensao_m) || 30
  };

  // Empuxo no paramento (plano vertical de altura H).
  let empuxos = calcularEmpuxos({
    H, solo, q, betaGraus: betaTerrapleno, aguaPresente: ctx.aguaPresente, zw: ctx.zw
  });

  const { candidatas, notas } = selecionarSolucoes(ctx);

  // Muros: dimensiona e verifica cada candidata; quem não atende mesmo com a
  // base ampliada até o limite prático vai para o fim da lista.
  const calculos = {};
  for (const c of candidatas) {
    if (!MUROS_VERIFICAVEIS.includes(c.chave)) continue;
    const calc = dimensionarMuro(c.chave, ctx);
    calculos[c.chave] = calc;
    c.atendeVerificacoes = calc.analise.atende;
    if (!calc.analise.atende) {
      c.motivos.push('não atende às verificações de estabilidade externa mesmo com a base ampliada ao limite prático');
    }
  }
  candidatas.sort((a, b) => (a.atendeVerificacoes === false) - (b.atendeVerificacoes === false) || b.score - a.score);

  const principal = candidatas[0] || null;
  const alternativas = candidatas.slice(1, 3);

  let calcPrincipal = principal ? calculos[principal.chave] || null : null;
  if (principal && principal.chave === 'cortina-atirantada') {
    calcPrincipal = dimensionarCortina(ctx, empuxos);
    if (calcPrincipal.excedeMaximo) {
      notas.push(`Carga estimada por tirante (${calcPrincipal.cargaTrabalho_kN} kN) acima do usual mesmo com espaçamento vertical mínimo de 1,5 m: reduzir o espaçamento horizontal ou adotar tirantes de maior capacidade no projeto executivo.`);
    }
  }
  if (calcPrincipal && calcPrincipal.analise) empuxos = calcPrincipal.analise.empuxo;
  empuxos.alturaPlanoEmpuxo_m = calcPrincipal && calcPrincipal.analise ? calcPrincipal.analise.Hp : H;
  (empuxos.avisos || []).forEach(a => notas.push(a));
  delete empuxos.avisos;

  // Estabilidade global (Bishop / Spencer). No retaludamento, abate-se a
  // inclinação até atender ao FS exigido pela NBR 11682.
  let estabilidadeGlobal = null;
  if (principal) {
    const rodarEG = dims => EST.cenariosAnteprojeto({
      H, solo, q, inclinacaoAtual: beta, chave: principal.chave, dims,
      aguaPresente: ctx.aguaPresente, zw: ctx.zw, fsReq: fsGlobalReq, camadas: camadasEst
    });
    if (principal.chave === 'retaludamento') {
      let dimsR = GEO.dimensoes('retaludamento', H, soloChave), eg = rodarEG(dimsR);
      const inicial = dimsR.inclH;
      const aposObra = r => r.cenarios[r.cenarios.length - 1];
      const atual = eg.cenarios.filter(c => c.nome.startsWith('Situação atual'));
      while (aposObra(eg).atende === false && dimsR.inclH < 4) {
        dimsR = GEO.dimensoes('retaludamento', H, soloChave, { inclH: dimsR.inclH + 0.5 });
        eg = EST.cenariosAnteprojeto({ H, solo, q, inclinacaoAtual: 0, chave: 'retaludamento', dims: dimsR, aguaPresente: ctx.aguaPresente, zw: ctx.zw, fsReq: fsGlobalReq, camadas: camadasEst });
        eg.cenarios = atual.concat(eg.cenarios);
      }
      calcPrincipal = { dims: dimsR, inclinacaoInicialH: inicial };
      if (dimsR.inclH > inicial) notas.push(`Retaludamento: inclinação abatida de 1V:${String(inicial).replace('.', ',')}H para 1V:${String(dimsR.inclH).replace('.', ',')}H para atingir o FS global exigido (${fsGlobalReq}).`);
      if (aposObra(eg).atende === false) notas.push('ATENÇÃO: mesmo com inclinação 1V:4H o retaludamento não atinge o FS global exigido — avaliar drenagem profunda, bermas de equilíbrio ou solução de contenção.');
      estabilidadeGlobal = eg;
    } else {
      estabilidadeGlobal = rodarEG(calcPrincipal && calcPrincipal.dims ? calcPrincipal.dims : GEO.dimensoes(principal.chave, H, soloChave));
    }
    const atualEG = estabilidadeGlobal.cenarios.find(c => c.nome.startsWith('Situação atual'));
    if (atualEG && atualEG.fsMinimo != null && atualEG.fsMinimo >= fsGlobalReq) {
      notas.push(`A encosta na situação atual já atinge o FS global exigido (FS = ${atualEG.fsMinimo} ≥ ${fsGlobalReq}). A contenção só se justifica se o projeto alterar a geometria (corte, aterro, sobrecarga) ou se houver sinais de instabilidade não representados nos parâmetros adotados.`);
    }
    const ap = estabilidadeGlobal.cenarios[estabilidadeGlobal.cenarios.length - 1];
    if (ap && ap.atende === false && principal.chave !== 'retaludamento') {
      notas.push(`ATENÇÃO: a estabilidade global após a obra (FS = ${ap.fsMinimo}) fica abaixo do mínimo exigido (${fsGlobalReq}): a ruptura passa por baixo/por trás da contenção. Aprofundar a fundação, drenar o maciço ou adotar solução ancorada.`);
    }
  }

  const dimensionamento = principal ? preDimensionar(principal.chave, ctx, empuxos, calcPrincipal) : null;
  const verificacoes = principal ? verificarEstabilidadeExterna(principal.chave, ctx, calcPrincipal, fsGlobalReq, estabilidadeGlobal) : [];

  const normasAplicaveis = new Set(['NBR 11682:2009', 'NBR 8044:2018', 'NBR 6484:2020', 'NBR 6122:2022', 'NBR 9061:1985']);
  if (principal) principal.normas.forEach(n => normasAplicaveis.add(n));

  if (verificacoes.some(v => v.atende === false)) {
    notas.push(
      'ATENÇÃO: nenhuma solução de muro do catálogo atendeu a todas as verificações de estabilidade externa, mesmo com a base ampliada ao limite prático. ' +
      (ctx.aguaPresente
        ? 'Grande parte do empuxo provém da água no maciço: a drenagem profunda (DHP + dreno de tardoz) pode eliminar a parcela hidrostática; alternativamente, '
        : 'Avalie ') +
      'chave de cisalhamento, melhoria da fundação ou solução ancorada (cortina atirantada / solo grampeado). Caso de consultoria geotécnica dedicada.'
    );
  }

  // Modo Canadá (relatório preliminar em inglês para revisão de P.Eng.)
  const jurisdicao = ['CA-ON', 'CA-BC'].includes(p.jurisdicao) ? p.jurisdicao : 'BR';
  let avaliacaoCanada = null;
  if (jurisdicao === 'CA-ON') {
    avaliacaoCanada = CAN.assessOntario({
      H, betaExisting: beta, solo, soloChave, camadas: camadasEst, aguaPresente: ctx.aguaPresente, zw: ctx.zw, q,
      landUse: p.usoSoloOntario, fsTarget: Number(p.fsAlvo) || 1.5, activeErosion: !!p.erosaoAtiva,
      bankfullWidth_m: p.larguraLeito_m != null && p.larguraLeito_m !== '' ? Number(p.larguraLeito_m) : null,
      riverDistanceToToe_m: p.distanciaRioPe_m != null && p.distanciaRioPe_m !== '' ? Number(p.distanciaRioPe_m) : null,
      toeErosionOverride_m: p.erosaoPeManual_m != null && p.erosaoPeManual_m !== '' ? Number(p.erosaoPeManual_m) : null
    });
  } else if (jurisdicao === 'CA-BC') {
    avaliacaoCanada = CAN.assessBC({
      H, betaExisting: beta, betaProposed: Number(p.inclinacaoProposta_graus) || 0, solo, camadas: camadasEst,
      aguaPresente: ctx.aguaPresente, zw: ctx.zw, q,
      pga_g: Number(p.pga_g) || 0, fsStatic: Number(p.fsAlvo) || 1.5
    });
  }
  if (avaliacaoCanada) {
    avaliacaoCanada.soilProfile = (camadas.length ? camadas : [{ profundidadeBase_m: null, solo }]).map(c => ({
      bottomDepth_m: c.profundidadeBase_m, soil: c.solo.nomeEn || (c.chave === 'personalizado' || c.solo.nome === 'Camada de sondagem' ? 'Borehole layer (measured parameters)' : c.solo.nome), gamma_kNm3: c.solo.gamma, phi_deg: c.solo.phi, c_kPa: c.solo.coesao
    }));
    avaliacaoCanada.inputs = { slopeHeight_m: H, existingSlope_deg: beta, surcharge_kPa: q, groundwater: ctx.aguaPresente ? `yes${ctx.zw != null ? `, ${ctx.zw} m below crest` : ''}` : 'not identified' };
  }

  return {
    jurisdicao,
    avaliacaoCanada,
    tituloRelatorio: 'Anteprojeto de Contenção de Encosta — conforme Normas Brasileiras (NBR)',
    dataGeracao: new Date().toISOString(),
    parametrosAdotados: {
      'Altura do desnível a conter (m)': H,
      'Inclinação atual do talude (°)': beta,
      'Inclinação do terrapleno atrás da contenção (°)': empuxos.inclinacaoTerrapleno_graus,
      'Extensão aproximada (m)': ctx.extensao_m,
      'Situação': ctx.situacao === 'corte' ? 'Talude de corte' : ctx.situacao === 'aterro' ? 'Talude de aterro' : 'Encosta natural',
      'Solo predominante (adotado)': `${solo.nome} — γ=${solo.gamma} kN/m³, φ=${solo.phi}°, c=${solo.coesao} kPa (valores de referência; confirmar por ensaios)`,
      'SPT típico esperado': solo.sptTipico,
      'Sobrecarga no topo (kPa)': q,
      'Água no maciço': ctx.aguaPresente ? `Sim${ctx.zw != null ? ` — NA a ${ctx.zw} m do topo` : ''}` : 'Não identificada',
      'Espaço para retaludamento': ctx.espacoDisponivel ? 'Sim' : 'Não',
      'Acesso de equipamentos': ctx.acessoRestrito ? 'Restrito' : 'Normal'
    },
    classificacaoNBR11682: {
      'Nível de segurança contra perda de vidas humanas': riscoVidas,
      'Nível de segurança contra danos materiais e ambientais': riscoMateriais,
      'Fator de segurança global mínimo exigido (FS)': fsGlobalReq,
      referencia: 'NBR 11682:2009 — Tabela de fatores de segurança mínimos'
    },
    empuxos,
    // Bloco numérico para os módulos de projeto executivo (desenhos, estrutural,
    // quantitativos, orçamento). Não é exibido diretamente ao usuário.
    dadosCalculo: {
      chave: principal ? principal.chave : null,
      H, beta,
      soloChave,
      gamma: solo.gamma, phi: solo.phi, coesao: solo.coesao,
      q,
      usoPrevisto: p.usoPrevisto || 'nenhum',
      extensao_m: ctx.extensao_m,
      situacao: ctx.situacao,
      aguaPresente: ctx.aguaPresente,
      zw: ctx.zw,
      betaTerrapleno: empuxos.inclinacaoTerrapleno_graus,
      Ka: empuxos.Ka,
      empuxoTotal_kN_m: empuxos.empuxoTotal_kN_m,
      empuxoVertical_kN_m: empuxos.empuxoVertical_kN_m,
      pontoAplicacao_m: empuxos.pontoAplicacao_m,
      alturaPlanoEmpuxo_m: empuxos.alturaPlanoEmpuxo_m,
      // Geometria efetivamente verificada (fonte única para desenhos,
      // estrutural e quantitativos) e resultados da análise do muro.
      dimensoes: calcPrincipal ? calcPrincipal.dims : null,
      analiseMuro: calcPrincipal && calcPrincipal.analise ? calcPrincipal.analise : null,
      cargaTirante_kN: calcPrincipal && calcPrincipal.cargaTrabalho_kN != null ? calcPrincipal.cargaTrabalho_kN : null,
      fsGlobalReq
    },
    solucaoRecomendada: principal ? {
      nome: principal.nome,
      chave: principal.chave,
      justificativa: principal.motivos,
      normasEspecificas: principal.normas,
      dimensionamentoPreliminar: dimensionamento
    } : null,
    solucoesAlternativas: alternativas.map(a => ({
      nome: a.nome,
      pontosFavoraveis: a.motivos,
      normas: a.normas,
      custoRelativo: `${a.custoRelativo}/5`
    })),
    verificacoesEstabilidade: verificacoes,
    estabilidadeGlobal: estabilidadeGlobal ? {
      metodo: 'Equilíbrio limite — Bishop Simplificado (busca em malha de centros e raios) e Spencer nos círculos críticos',
      fsRequerido: fsGlobalReq,
      cenarios: estabilidadeGlobal.cenarios.map(({ modelo, ...c }) => ({ ...c, svg: EST.desenharCenario({ modelo, ...c }) }))
    } : null,
    drenagem: planoDrenagem(ctx),
    investigacoesGeotecnicas: investigacoesMinimas(ctx),
    etapasExecutivas: principal ? etapasExecutivas(principal.chave, ctx) : [],
    normasAplicaveis: [...normasAplicaveis].sort().map(n => ({ norma: n, escopo: NORMAS[n] || '' })),
    notas,
    avisoLegal:
      'Este documento é um ESTUDO PRELIMINAR (anteprojeto) gerado automaticamente a partir de dados declarados e de interpretação assistida por IA de plantas/imagens. ' +
      'Não substitui projeto executivo elaborado por engenheiro civil/geotécnico habilitado, com investigação geotécnica (NBR 6484), análise de estabilidade global (NBR 11682) ' +
      'e emissão de ART/TRT. Os parâmetros de solo adotados são valores típicos de referência e DEVEM ser confirmados por ensaios.'
  };
}

// Exportação universal: CommonJS (servidor Node) e navegador (window.NBR),
// permitindo que este mesmo arquivo seja embutido na versão web estática.
const __api = {
  gerarProjetoContencao,
  calcularEmpuxos,
  coefEmpuxoAtivo,
  coefEmpuxoPassivo,
  analisarMuro,
  capacidadeCarga,
  dimensionarMuro,
  dimensionarCortina,
  FS_MURO,
  SOLOS,
  SOBRECARGA_USO,
  FS_NBR11682,
  NORMAS,
  CATALOGO_SOLUCOES
};
if (typeof module !== 'undefined' && module.exports) module.exports = __api;
if (typeof window !== 'undefined') window.NBR = __api;
