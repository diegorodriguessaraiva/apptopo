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
  'areia-fofa':          { nome: 'Areia fofa',                     gamma: 17, phi: 28, coesao: 0,  sptTipico: '2–8' },
  'areia-compacta':      { nome: 'Areia medianamente compacta a compacta', gamma: 19, phi: 34, coesao: 0,  sptTipico: '9–40' },
  'silte':               { nome: 'Silte / solo siltoso',           gamma: 18, phi: 28, coesao: 10, sptTipico: '4–15' },
  'argila-mole':         { nome: 'Argila mole a média',            gamma: 16, phi: 20, coesao: 15, sptTipico: '2–8' },
  'argila-rija':         { nome: 'Argila rija a dura',             gamma: 19, phi: 25, coesao: 40, sptTipico: '9–30' },
  'solo-residual':       { nome: 'Solo residual / saprolito',      gamma: 18, phi: 30, coesao: 15, sptTipico: '8–30' },
  'aterro-compactado':   { nome: 'Aterro compactado controlado',   gamma: 19, phi: 32, coesao: 5,  sptTipico: '—' },
  'aterro-lancado':      { nome: 'Aterro lançado / solo de baixa qualidade', gamma: 16, phi: 22, coesao: 2, sptTipico: '1–5' },
  'rocha-alterada':      { nome: 'Rocha alterada / saprolito rochoso', gamma: 21, phi: 38, coesao: 30, sptTipico: '>40' }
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

function coefEmpuxoAtivo(phiGraus, betaGraus = 0) {
  const phi = phiGraus * GRAU;
  const beta = Math.min(betaGraus, phiGraus - 0.1) * GRAU; // Rankine exige beta < phi
  if (betaGraus <= 0.5) {
    return Math.pow(Math.tan(Math.PI / 4 - phi / 2), 2);
  }
  // Rankine com terrapleno inclinado
  const cb = Math.cos(beta);
  const raiz = Math.sqrt(cb * cb - Math.pow(Math.cos(phi), 2));
  return cb * (cb - raiz) / (cb + raiz);
}

function coefEmpuxoPassivo(phiGraus) {
  const phi = phiGraus * GRAU;
  return Math.pow(Math.tan(Math.PI / 4 + phi / 2), 2);
}

/**
 * Empuxos sobre uma estrutura de contenção de altura H.
 * Considera solo homogêneo, sobrecarga uniforme q e, se houver nível d'água,
 * empuxo hidrostático a partir de zw (profundidade do NA abaixo do topo).
 */
function calcularEmpuxos({ H, solo, q = 0, betaGraus = 0, aguaPresente = false, zw = null }) {
  const { gamma, phi, coesao } = solo;
  const Ka = coefEmpuxoAtivo(phi, betaGraus);
  const Kp = coefEmpuxoPassivo(phi);
  const gammaSub = Math.max(gamma - 9.81, 6); // peso específico submerso aproximado

  let EaSolo, EaSobrecarga, Ehidro = 0, zwEfetivo = null;

  if (aguaPresente) {
    zwEfetivo = zw == null ? H * 0.5 : Math.min(Math.max(zw, 0), H);
    const h1 = zwEfetivo;          // trecho acima do NA
    const h2 = H - zwEfetivo;      // trecho submerso
    EaSolo =
      0.5 * gamma * h1 * h1 * Ka +          // cunha acima do NA
      gamma * h1 * h2 * Ka +                // sobrecarga do trecho superior sobre o inferior
      0.5 * gammaSub * h2 * h2 * Ka;        // cunha submersa (tensões efetivas)
    Ehidro = 0.5 * 9.81 * h2 * h2;          // empuxo hidrostático
  } else {
    EaSolo = 0.5 * gamma * H * H * Ka;
  }
  EaSobrecarga = q * H * Ka;

  // Redução por coesão (2c√Ka·H), limitada para não zerar o empuxo em anteprojeto
  const reducaoCoesao = Math.min(2 * coesao * Math.sqrt(Ka) * H, 0.5 * EaSolo);
  const EaTotal = Math.max(EaSolo - reducaoCoesao + EaSobrecarga + Ehidro, 0.1 * EaSolo + EaSobrecarga);

  // Ponto de aplicação aproximado (H/3 para triangular; ponderado com sobrecarga)
  const zAplic = (EaSolo * H / 3 + EaSobrecarga * H / 2 + Ehidro * (H - (aguaPresente ? zwEfetivo : H)) / 3) /
                 Math.max(EaSolo + EaSobrecarga + Ehidro, 1e-6);

  return {
    Ka: +Ka.toFixed(3),
    Kp: +Kp.toFixed(3),
    empuxoSolo_kN_m: +EaSolo.toFixed(1),
    empuxoSobrecarga_kN_m: +EaSobrecarga.toFixed(1),
    empuxoAgua_kN_m: +Ehidro.toFixed(1),
    reducaoCoesao_kN_m: +reducaoCoesao.toFixed(1),
    empuxoTotal_kN_m: +EaTotal.toFixed(1),
    pontoAplicacao_m: +zAplic.toFixed(2),
    profundidadeNA_m: zwEfetivo,
    observacao: aguaPresente
      ? 'Empuxo calculado com nível d\'água no maciço. A drenagem eficiente (obrigatória — NBR 11682) elimina a parcela hidrostática e deve ser considerada no projeto executivo.'
      : 'Empuxo calculado sem nível d\'água (maciço drenado).'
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
// Pré-dimensionamento da solução escolhida
// ---------------------------------------------------------------------------

function preDimensionar(chave, ctx, empuxos) {
  const { H, solo, aguaPresente } = ctx;
  const d = {};

  switch (chave) {
    case 'muro-gravidade-gabiao': {
      const base = Math.max(0.5 * H, 1.0);
      const camadas = Math.ceil(H / 1.0);
      d.tipo = 'Muro de gabiões em degraus';
      d.geometria = {
        'Altura total (m)': +H.toFixed(2),
        'Largura da base (m)': +base.toFixed(2),
        'Número de camadas (caixas h=1,0 m)': camadas,
        'Recuo por camada (m)': 0.5,
        'Embutimento da base (m)': +Math.max(0.3, H * 0.1).toFixed(2),
        'Inclinação da face (°) — recomendada': 6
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
        'Altura total (m)': +H.toFixed(2),
        'Largura da base (m)': +Math.max(0.45 * H, 0.8).toFixed(2),
        'Largura do topo (m)': +Math.max(0.3, 0.14 * H).toFixed(2),
        'Embutimento da base (m)': +Math.max(0.4, H * 0.12).toFixed(2)
      };
      d.materiais = [
        'Concreto ciclópico fck ≥ 15 MPa com 30% de pedra-de-mão',
        'Barbacãs Ø100 mm a cada 1,5 m (horizontal) e 1,0 m (vertical), com bolsão drenante',
        'Junta de dilatação a cada 10 m'
      ];
      break;
    }
    case 'muro-flexao': {
      const base = Math.max(0.55 * H, 1.2);
      const eHaste = Math.max(0.25, H / 10);
      d.tipo = 'Muro de flexão em concreto armado';
      d.geometria = {
        'Altura total (m)': +H.toFixed(2),
        'Largura da sapata (m)': +base.toFixed(2),
        'Ponta (frente) da sapata (m)': +(base / 3).toFixed(2),
        'Talão (trás) da sapata (m)': +(2 * base / 3).toFixed(2),
        'Espessura da haste no topo (m)': 0.20,
        'Espessura da haste na base (m)': +eHaste.toFixed(2),
        'Espessura da sapata (m)': +Math.max(0.3, H / 10).toFixed(2),
        'Embutimento da sapata (m)': +Math.max(0.6, H * 0.12).toFixed(2),
        'Dente de cisalhamento (m)': H > 4 ? 0.5 : 0.3,
        'Contrafortes': H > 6 ? 'Sim — a cada ~2,5 m (muro com contrafortes)' : 'Não necessários'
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
      const Lg = Math.max(0.7 * H, 3);
      const linhas = Math.ceil(H / 1.5);
      d.tipo = 'Solo grampeado (NBR 16920-2)';
      d.geometria = {
        'Altura grampeada (m)': +H.toFixed(2),
        'Malha de grampos (m × m)': '1,5 × 1,5 (máx. 2,0 × 2,0)',
        'Número de linhas de grampos': linhas,
        'Comprimento dos grampos (m)': +Lg.toFixed(1),
        'Inclinação dos grampos (°)': '10–15 abaixo da horizontal',
        'Diâmetro da perfuração (mm)': 100,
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
      const linhas = Math.max(1, Math.round(H / 2.5) - 0);
      const cargaTrabalho = Math.min(Math.max(Math.round(empuxos.empuxoTotal_kN_m * 2.5 / (linhas * 2.5) / 50) * 50, 200), 600);
      d.tipo = 'Cortina atirantada (NBR 5629)';
      d.geometria = {
        'Altura da cortina (m)': +H.toFixed(2),
        'Espessura da parede de C.A. (m)': +Math.max(0.25, H / 25).toFixed(2),
        'Linhas de tirantes': linhas,
        'Espaçamento vertical (m)': 2.5,
        'Espaçamento horizontal (m)': 2.5,
        'Carga de trabalho por tirante (kN) — estimativa': cargaTrabalho,
        'Comprimento livre mínimo (m)': 3,
        'Comprimento do bulbo (m)': '6–10 (definir por ensaio)',
        'Inclinação dos tirantes (°)': '15–30 abaixo da horizontal'
      };
      d.materiais = [
        'Tirantes de cordoalhas CP-190 RB ou monobarra, protegidos contra corrosão (classe conforme vida útil — NBR 5629)',
        'Concreto fck ≥ 30 MPa (NBR 6118), execução em nichos alternados (cima para baixo)',
        'Drenos de paramento (barbacãs) + DHP quando houver água'
      ];
      d.ensaios = 'Todos os tirantes recebem ensaio de recebimento; ensaios de qualificação em ≥ 1% — carga de ensaio ≥ 1,4× carga de trabalho (tirantes definitivos) — NBR 5629.';
      break;
    }
    case 'solo-reforcado': {
      const Lr = Math.max(0.7 * H, 2.5);
      d.tipo = 'Muro de solo reforçado com geossintéticos (NBR 16920-1)';
      d.geometria = {
        'Altura (m)': +H.toFixed(2),
        'Comprimento dos reforços (m)': +Lr.toFixed(1),
        'Espaçamento vertical dos reforços (m)': '0,4–0,6',
        'Face': 'Blocos segmentais, painéis pré-moldados ou face envelopada vegetada',
        'Embutimento (m)': +Math.max(0.45, H * 0.1).toFixed(2)
      };
      d.materiais = [
        'Geogrelhas com resistência de projeto definida com fatores de redução (fluência, dano de instalação, degradação) — NBR 16920-1',
        'Solo de aterro selecionado (preferência granular, IP < 20), compactado a ≥ 95% PN',
        'Dreno de base e dreno de tardoz em brita envelopada com geotêxtil'
      ];
      break;
    }
    case 'retaludamento': {
      const inclinacao = ctx.soloChave.startsWith('argila') ? '1V:2H' : '1V:1,5H';
      d.tipo = 'Retaludamento com banquetas e proteção superficial';
      d.geometria = {
        'Inclinação recomendada dos taludes': inclinacao,
        'Altura máxima por banco (m)': 5,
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
        'Altura (m)': +H.toFixed(2),
        'Largura da célula (m)': +Math.max(1.0, 0.5 * H).toFixed(2),
        'Inclinação da face': '1V:0,25H a 1V:0,5H',
        'Embutimento (m)': +Math.max(0.3, H * 0.1).toFixed(2)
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

  if (aguaPresente) {
    d.drenagemReforcada = 'Presença de água detectada: incluir drenos sub-horizontais profundos (DHP), dreno de tardoz contínuo e monitoramento de piezômetros.';
  }
  return d;
}

// ---------------------------------------------------------------------------
// Verificações de estabilidade externa (muros) — Rankine simplificado
// ---------------------------------------------------------------------------

function verificarEstabilidadeExterna(chave, ctx, empuxos, fsGlobalReq) {
  const { H, solo } = ctx;
  const verif = [];

  const pesoAproximado = (() => {
    switch (chave) {
      case 'muro-gravidade-gabiao': {
        const base = Math.max(0.5 * H, 1.0);
        return 0.7 * base * H * 17; // ~70% da seção retangular, γ gabião ≈ 17 kN/m³ (pedra c/ vazios)
      }
      case 'muro-gravidade-concreto': {
        const base = Math.max(0.45 * H, 0.8);
        const topo = Math.max(0.3, 0.14 * H);
        return (base + topo) / 2 * H * 23;
      }
      case 'muro-flexao': {
        const base = Math.max(0.55 * H, 1.2);
        const eH = Math.max(0.25, H / 10);
        const eS = Math.max(0.3, H / 10);
        const pesoConcreto = (eH * H + base * eS) * 25;
        const pesoSoloSobreTalao = (2 * base / 3 - eH) * (H - eS) * solo.gamma; // solo sobre o talão
        return pesoConcreto + Math.max(pesoSoloSobreTalao, 0);
      }
      case 'solo-reforcado': {
        const Lr = Math.max(0.7 * H, 2.5);
        return Lr * H * solo.gamma; // bloco reforçado atua como gravidade
      }
      default:
        return null; // soluções ancoradas/grampeadas: estabilidade por outros mecanismos
    }
  })();

  if (pesoAproximado != null) {
    const Ea = empuxos.empuxoTotal_kN_m;
    const zE = empuxos.pontoAplicacao_m;
    const atritoBase = Math.tan((2 / 3) * solo.phi * GRAU); // δ = 2/3 φ (NBR 6122 prática usual)
    const base = chave === 'muro-flexao' ? Math.max(0.55 * H, 1.2)
               : chave === 'solo-reforcado' ? Math.max(0.7 * H, 2.5)
               : Math.max(0.5 * H, 1.0);

    const fsDesl = (pesoAproximado * atritoBase) / Ea;
    const fsTomb = (pesoAproximado * base / 2) / (Ea * zE);

    verif.push({
      verificacao: 'Deslizamento da base',
      norma: 'NBR 11682 / NBR 6122',
      fsCalculado: +fsDesl.toFixed(2),
      fsMinimo: 1.5,
      atende: fsDesl >= 1.5
    });
    verif.push({
      verificacao: 'Tombamento',
      norma: 'NBR 11682 / NBR 6122',
      fsCalculado: +fsTomb.toFixed(2),
      fsMinimo: 2.0,
      atende: fsTomb >= 2.0
    });
    verif.push({
      verificacao: 'Capacidade de carga da fundação',
      norma: 'NBR 6122:2022',
      fsCalculado: null,
      fsMinimo: 3.0,
      atende: null,
      nota: 'Verificar com tensão admissível obtida de sondagens SPT (NBR 6484) — pendente de investigação geotécnica.'
    });
  } else {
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

  verif.push({
    verificacao: 'Estabilidade global da encosta (ruptura profunda)',
    norma: 'NBR 11682:2009',
    fsCalculado: null,
    fsMinimo: fsGlobalReq,
    atende: null,
    nota: 'Obrigatória — análise por equilíbrio limite com superfícies circulares e não circulares englobando a contenção.'
  });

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
function gerarProjetoContencao(p) {
  const soloChave = SOLOS[p.tipoSolo] ? p.tipoSolo : 'solo-residual';
  const solo = SOLOS[soloChave];
  const H = Math.min(Math.max(Number(p.alturaTalude_m) || 3, 0.5), 40);
  const beta = Math.min(Math.max(Number(p.inclinacaoTalude_graus) || 0, 0), 60);
  const riscoVidas = FS_NBR11682[p.riscoVidas] ? p.riscoVidas : 'alto';
  const riscoMateriais = FS_NBR11682.alto[p.riscoMateriais] ? p.riscoMateriais : 'medio';
  const fsGlobalReq = FS_NBR11682[riscoVidas][riscoMateriais];

  const q = (SOBRECARGA_USO[p.usoPrevisto] ?? 10) + (Number(p.sobrecargaAdicional_kPa) || 0);

  const ctx = {
    H,
    beta,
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

  const empuxos = calcularEmpuxos({
    H, solo, q, betaGraus: Math.min(beta, 30), aguaPresente: ctx.aguaPresente, zw: ctx.zw
  });

  const { candidatas, notas } = selecionarSolucoes(ctx);
  const principal = candidatas[0] || null;
  const alternativas = candidatas.slice(1, 3);

  const dimensionamento = principal ? preDimensionar(principal.chave, ctx, empuxos) : null;
  const verificacoes = principal ? verificarEstabilidadeExterna(principal.chave, ctx, empuxos, fsGlobalReq) : [];

  const normasAplicaveis = new Set(['NBR 11682:2009', 'NBR 8044:2018', 'NBR 6484:2020', 'NBR 6122:2022', 'NBR 9061:1985']);
  if (principal) principal.normas.forEach(n => normasAplicaveis.add(n));

  if (verificacoes.some(v => v.atende === false)) {
    notas.push(
      'Uma ou mais verificações preliminares resultaram abaixo do fator de segurança mínimo com a geometria de pré-dimensionamento. ' +
      (ctx.aguaPresente
        ? 'Grande parte do empuxo provém da água no maciço: no projeto executivo, a drenagem profunda (DHP + dreno de tardoz) pode eliminar a parcela hidrostática e viabilizar a solução; alternativamente, '
        : 'No projeto executivo, ') +
      'amplie a geometria (base/embutimento), adote chave de cisalhamento' +
      (alternativas.length ? ` ou considere a solução alternativa "${alternativas[0].nome}".` : ' ou adote solução ancorada.')
    );
  }

  return {
    tituloRelatorio: 'Anteprojeto de Contenção de Encosta — conforme Normas Brasileiras (NBR)',
    dataGeracao: new Date().toISOString(),
    parametrosAdotados: {
      'Altura do desnível a conter (m)': H,
      'Inclinação atual do talude (°)': beta,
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
      Ka: empuxos.Ka,
      empuxoTotal_kN_m: empuxos.empuxoTotal_kN_m,
      pontoAplicacao_m: empuxos.pontoAplicacao_m,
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
  SOLOS,
  SOBRECARGA_USO,
  FS_NBR11682,
  NORMAS,
  CATALOGO_SOLUCOES
};
if (typeof module !== 'undefined' && module.exports) module.exports = __api;
if (typeof window !== 'undefined') window.NBR = __api;
