/**
 * Referências bibliográficas (padrão ABNT NBR 6023), fontes de cada parâmetro
 * geotécnico adotado e a descrição da metodologia de cálculo de estabilidade
 * de taludes empregada no projeto.
 */

'use strict';

// Referências no padrão ABNT NBR 6023:2018 (ordenação alfabética por autor).
const REFERENCIAS = [
  'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR 5629: Tirantes ancorados no terreno — Projeto e execução. Rio de Janeiro: ABNT, 2018.',
  'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR 6118: Projeto de estruturas de concreto — Procedimento. Rio de Janeiro: ABNT, 2023.',
  'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR 6122: Projeto e execução de fundações. Rio de Janeiro: ABNT, 2022.',
  'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR 6484: Solo — Sondagem de simples reconhecimento com SPT — Método de ensaio. Rio de Janeiro: ABNT, 2020.',
  'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR 8036: Programação de sondagens de simples reconhecimento dos solos para fundações de edifícios. Rio de Janeiro: ABNT, 1983.',
  'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR 8044: Projeto geotécnico — Procedimento. Rio de Janeiro: ABNT, 2018.',
  'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR 9061: Segurança de escavação a céu aberto. Rio de Janeiro: ABNT, 1985.',
  'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR 10844: Instalações prediais de águas pluviais — Procedimento. Rio de Janeiro: ABNT, 1989.',
  'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR 11682: Estabilidade de encostas. Rio de Janeiro: ABNT, 2009.',
  'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR 16920-1: Muros e taludes em solos reforçados — Parte 1: Solos reforçados em aterros. Rio de Janeiro: ABNT, 2021.',
  'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR 16920-2: Muros e taludes em solos reforçados — Parte 2: Solo grampeado. Rio de Janeiro: ABNT, 2021.',
  'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR 6023: Informação e documentação — Referências — Elaboração. Rio de Janeiro: ABNT, 2018.',
  'BISHOP, A. W. The use of the slip circle in the stability analysis of slopes. Géotechnique, v. 5, n. 1, p. 7–17, 1955.',
  'BOWLES, J. E. Foundation Analysis and Design. 5th ed. New York: McGraw-Hill, 1996.',
  'DUNCAN, J. M.; WRIGHT, S. G.; BRANDON, T. L. Soil strength and slope stability. 2nd ed. Hoboken: John Wiley & Sons, 2014.',
  'CAPUTO, H. P. Mecânica dos solos e suas aplicações. 6. ed. Rio de Janeiro: LTC, 2015. v. 1 e 2.',
  'DAS, B. M. Fundamentos de engenharia geotécnica. Tradução da 8. ed. norte-americana. São Paulo: Cengage Learning, 2014.',
  'FUNDAÇÃO INSTITUTO DE GEOTÉCNICA DO MUNICÍPIO DO RIO DE JANEIRO (GEO-RIO). Manual técnico de encostas. 2. ed. Rio de Janeiro: GEO-RIO, 2014. v. 1–4.',
  'GERSCOVICH, D. M. S. Estabilidade de taludes. 2. ed. São Paulo: Oficina de Textos, 2016.',
  'GUIDICINI, G.; NIEBLE, C. M. Estabilidade de taludes naturais e de escavação. 2. ed. São Paulo: Blucher, 1984.',
  'ORTIGÃO, J. A. R.; SAYÃO, A. S. F. J. (Ed.). Handbook of slope stabilisation. Berlin: Springer, 2004.',
  'SPENCER, E. A method of analysis of the stability of embankments assuming parallel inter-slice forces. Géotechnique, v. 17, n. 1, p. 11–26, 1967.',
  'TERZAGHI, K.; PECK, R. B.; MESRI, G. Soil mechanics in engineering practice. 3rd ed. New York: John Wiley & Sons, 1996.',
  'U.S. DEPARTMENT OF TRANSPORTATION. FEDERAL HIGHWAY ADMINISTRATION (FHWA). Geotechnical Engineering Circular No. 7: Soil Nail Walls — Reference Manual (FHWA-NHI-14-007). Washington, D.C.: FHWA, 2015.',
  'BRASIL. Tribunal de Contas da União. Acórdão nº 2.622/2013 — Plenário: taxas referenciais de BDI para obras públicas. Relator: Min. Marcos Bemquerer. Brasília: TCU, 2013.',
  'RIO DE JANEIRO (Estado). Empresa de Obras Públicas do Estado do Rio de Janeiro (EMOP). Sistema de Custos de Obras (SCO-RJ): tabela de preços unitários de referência. Rio de Janeiro: EMOP, [tabela vigente].'
];

// Fonte bibliográfica de cada parâmetro/critério adotado no projeto.
const FONTES_PARAMETROS = [
  { parametro: 'Peso específico (γ) por classe de solo', valorTipico: '16–21 kN/m³', fonte: 'Valores típicos de referência: CAPUTO (2015); TERZAGHI, PECK & MESRI (1996); correlações com N-SPT (NBR 6484:2020).' },
  { parametro: 'Ângulo de atrito interno (φ) por classe de solo', valorTipico: '20–38°', fonte: 'Faixas usuais e correlações com SPT: BOWLES (1996); DAS (2014); GERSCOVICH (2016).' },
  { parametro: 'Coesão (c) por classe de solo', valorTipico: '0–40 kPa', fonte: 'Valores de referência para anteprojeto: CAPUTO (2015); TERZAGHI, PECK & MESRI (1996). Confirmar por ensaio de cisalhamento (NBR 6484 / laboratório).' },
  { parametro: 'Coeficiente de empuxo ativo (Ka)', valorTipico: 'tan²(45°−φ/2); Rankine com β para terrapleno inclinado', fonte: 'Teoria de RANKINE — GERSCOVICH (2016); BOWLES (1996); DAS (2014).' },
  { parametro: 'Coeficiente de empuxo passivo (Kp)', valorTipico: 'tan²(45°+φ/2)', fonte: 'Teoria de RANKINE — GERSCOVICH (2016); DAS (2014).' },
  { parametro: 'Ângulo de atrito solo-estrutura (δ)', valorTipico: 'δ ≈ (2/3)·φ', fonte: 'Prática usual de projeto de muros: BOWLES (1996); recomendação NBR 6122:2022.' },
  { parametro: 'Fator de segurança global mínimo (FS)', valorTipico: '1,2–1,5', fonte: 'ABNT NBR 11682:2009 — tabela de níveis de segurança contra perda de vidas e danos materiais/ambientais.' },
  { parametro: 'FS ao deslizamento / tombamento de muros', valorTipico: 'FSdesl ≥ 1,5; FStomb ≥ 2,0', fonte: 'ABNT NBR 11682:2009; ABNT NBR 6122:2022; BOWLES (1996).' },
  { parametro: 'Peso específico submerso', valorTipico: 'γsub = γsat − γw (γw=9,81 kN/m³)', fonte: 'Princípio das tensões efetivas — TERZAGHI, PECK & MESRI (1996); DAS (2014).' },
  { parametro: 'Sobrecargas de utilização no topo', valorTipico: '5–30 kPa', fonte: 'Valores usuais por uso; conferir cargas reais do projeto (NBR 6120 quando aplicável).' }
];

const METODOLOGIA = {
  titulo: 'Metodologia de cálculo de estabilidade e dimensionamento',
  itens: [
    {
      etapa: '1. Caracterização geotécnica',
      texto: 'Os parâmetros de resistência (γ, φ, c) são adotados como valores típicos de referência por classe de solo, calibrados por correlações com o índice de resistência à penetração N-SPT (ABNT NBR 6484:2020). No projeto executivo devem ser confirmados por sondagens e ensaios de cisalhamento (CAPUTO, 2015; TERZAGHI, PECK & MESRI, 1996).'
    },
    {
      etapa: '2. Empuxos de terra (Teoria de Rankine)',
      texto: 'O empuxo ativo é obtido pela teoria de Rankine, Ka = tan²(45°−φ/2) para terrapleno horizontal ou a expressão de Rankine para terrapleno inclinado de β (empuxo paralelo à superfície; componentes Eh = Ea·cosβ e Ev = Ea·senβ). O diagrama de tensões efetivas σ\'a = Ka·(σ\'v + q) − 2c√Ka é integrado numericamente ao longo do plano de cálculo (paramento, ou plano vertical pelo fim do talão/reforços), com tensões efetivas abaixo do nível d\'água e parcela hidrostática somada. Na zona de tração adota-se o empuxo mínimo σ\'a ≥ 0,2·σ\'v; com terrapleno inclinado a coesão é desprezada. O ponto de aplicação é o centroide do diagrama integrado. A inclinação do terrapleno é a do terreno atrás da contenção após a obra, e não a inclinação atual da encosta. Referências: GERSCOVICH (2016); BOWLES (1996); DAS (2014).'
    },
    {
      etapa: '3. Estabilidade externa dos muros',
      texto: 'Para muros (gravidade, flexão, solo reforçado, crib wall) calculam-se os pesos de cada bloco com seus braços reais em relação ao pé, a componente vertical do empuxo e a subpressão (diagrama triangular, pé drenado). Verificam-se: deslizamento (N·tanδ + ca·B\') / Eh com δ = 2/3·φ e ca = 2/3·c, sem empuxo passivo; tombamento em torno do pé; excentricidade da resultante no núcleo central (|e| ≤ B/6); tensões na base; e capacidade de carga por Vesic/Meyerhof com base efetiva B\' = B − 2e e fatores de inclinação da carga. Fatores de segurança mínimos: deslizamento ≥ 1,5, tombamento ≥ 2,0 e capacidade de carga ≥ 3,0 (ABNT NBR 11682:2009; ABNT NBR 6122:2022; BOWLES, 1996). Se a regra prática de pré-dimensionamento não atende, a base é ampliada automaticamente até o limite prático do tipo de muro; soluções que não atendem nem assim deixam de ser recomendadas.'
    },
    {
      etapa: '4. Estabilidade global (equilíbrio limite)',
      texto: 'A estabilidade global é calculada pelo método de Bishop Simplificado (equilíbrio de momentos, forças entre fatias horizontais) com busca do círculo crítico em malha de centros e raios e dois refinamentos; nos círculos críticos aplica-se também o método de Spencer (equilíbrio de forças e de momentos, forças entre fatias com inclinação constante). As poropressões vêm de uma linha freática horizontal na cota do NA, limitada à superfície do terreno. São analisados a situação atual (quando a inclinação existente é informada) e a situação após a obra; no retaludamento, a inclinação é abatida até atingir o FS da NBR 11682; o muro entra como zona rígida; no solo grampeado e na cortina, analisa-se o corte sem reforços e estima-se a força estabilizante necessária. Superfícies não circulares e parâmetros de ensaio ficam para o projeto executivo. Referências: BISHOP (1955); SPENCER (1967); DUNCAN, WRIGHT e BRANDON (2014); GERSCOVICH (2016).'
    },
    {
      etapa: '5. Dimensionamento estrutural',
      texto: 'Os elementos de concreto (muros de flexão, cortinas, faces) são dimensionados à flexão e ao cisalhamento pela ABNT NBR 6118:2023, no estado-limite último, com as solicitações majoradas (γf) provenientes dos empuxos. A haste do muro de flexão é calculada como balanço engastado na sapata; a parede da cortina atirantada, como laje contínua apoiada nos tirantes (momento ≈ p·s²/10), com verificação à punção junto às placas. O cisalhamento é verificado sem armadura transversal pela expressão VRd1 da ABNT NBR 6118:2023 (item 19.4.1). Grampos e tirantes têm sua capacidade comprovada por ensaios de arrancamento/recebimento (ABNT NBR 16920-2:2021 e ABNT NBR 5629:2018).'
    },
    {
      etapa: '6. Drenagem',
      texto: 'O controle das águas superficiais e internas é condição de projeto (ABNT NBR 11682:2009). Prevê-se drenagem superficial (canaletas de crista, berma e pé, escadas d\'água), drenagem de tardoz e barbacãs, e drenos sub-horizontais profundos (DHP) quando há nível d\'água.'
    }
  ]
};

const __api = { REFERENCIAS, FONTES_PARAMETROS, METODOLOGIA };
if (typeof module !== 'undefined' && module.exports) module.exports = __api;
if (typeof window !== 'undefined') window.REF = __api;
