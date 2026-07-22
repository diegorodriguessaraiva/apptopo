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
  'BOWLES, J. E. Foundation Analysis and Design. 5th ed. New York: McGraw-Hill, 1996.',
  'CAPUTO, H. P. Mecânica dos solos e suas aplicações. 6. ed. Rio de Janeiro: LTC, 2015. v. 1 e 2.',
  'DAS, B. M. Fundamentos de engenharia geotécnica. Tradução da 8. ed. norte-americana. São Paulo: Cengage Learning, 2014.',
  'FUNDAÇÃO INSTITUTO DE GEOTÉCNICA DO MUNICÍPIO DO RIO DE JANEIRO (GEO-RIO). Manual técnico de encostas. 2. ed. Rio de Janeiro: GEO-RIO, 2014. v. 1–4.',
  'GERSCOVICH, D. M. S. Estabilidade de taludes. 2. ed. São Paulo: Oficina de Textos, 2016.',
  'GUIDICINI, G.; NIEBLE, C. M. Estabilidade de taludes naturais e de escavação. 2. ed. São Paulo: Blucher, 1984.',
  'ORTIGÃO, J. A. R.; SAYÃO, A. S. F. J. (Ed.). Handbook of slope stabilisation. Berlin: Springer, 2004.',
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
  { parametro: 'Coeficiente de empuxo ativo (Ka)', valorTipico: 'tan²(45°−φ/2)', fonte: 'Teoria de RANKINE — GERSCOVICH (2016); BOWLES (1996); DAS (2014).' },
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
      texto: 'O empuxo ativo é obtido pela teoria de Rankine, Ka = tan²(45°−φ/2), integrando as tensões horizontais efetivas ao longo da altura H, com acréscimo da parcela de sobrecarga (q·Ka·H) e, quando há nível d\'água, da parcela hidrostática (½·γw·hw²) sobre as tensões efetivas. A redução por coesão (2c√Ka) é considerada de forma conservadora. Referências: GERSCOVICH (2016); BOWLES (1996); DAS (2014).'
    },
    {
      etapa: '3. Estabilidade externa dos muros',
      texto: 'Verificam-se deslizamento na base (atrito δ ≈ 2/3·φ), tombamento em relação ao pé e capacidade de carga da fundação, conforme ABNT NBR 6122:2022 e BOWLES (1996). Fatores de segurança mínimos: deslizamento ≥ 1,5 e tombamento ≥ 2,0.'
    },
    {
      etapa: '4. Estabilidade global (equilíbrio limite)',
      texto: 'A estabilidade global da encosta com a contenção deve ser verificada por métodos de equilíbrio limite — Bishop Simplificado, Spencer ou Morgenstern-Price — pesquisando superfícies de ruptura circulares e não circulares, atendendo ao FS mínimo da ABNT NBR 11682:2009 (função dos níveis de segurança). Referências: GERSCOVICH (2016); GUIDICINI & NIEBLE (1984); GEO-RIO (2014).'
    },
    {
      etapa: '5. Dimensionamento estrutural',
      texto: 'Os elementos de concreto (muros de flexão, cortinas, faces) são dimensionados à flexão e ao cisalhamento pela ABNT NBR 6118:2023, no estado-limite último, com as solicitações majoradas (γf) provenientes dos empuxos. Grampos e tirantes têm sua capacidade comprovada por ensaios de arrancamento/recebimento (ABNT NBR 16920-2:2021 e ABNT NBR 5629:2018).'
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
