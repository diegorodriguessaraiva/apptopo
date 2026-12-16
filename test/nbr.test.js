/**
 * Testes do motor de cálculo com exemplos resolvidos à mão.
 * Rodar com: npm test
 *
 * Cada caso traz a conta manual no comentário, para que a revisão técnica
 * possa conferir os valores esperados sem ler o código do motor.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const NBR = require('../lib/nbr');
const GEO = require('../lib/geometria');

const perto = (real, esperado, tol, msg) =>
  assert.ok(Math.abs(real - esperado) <= tol, `${msg}: obtido ${real}, esperado ${esperado} ± ${tol}`);

test('Ka de Rankine — terrapleno horizontal e inclinado', () => {
  // φ = 30°: Ka = tan²(30°) = 0,3333
  perto(NBR.coefEmpuxoAtivo(30, 0), 0.3333, 0.0005, 'Ka(30°, β=0)');
  // φ = 30°, β = 20° (DAS, tabela de Rankine para terrapleno inclinado): Ka = 0,414
  perto(NBR.coefEmpuxoAtivo(30, 20), 0.414, 0.002, 'Ka(30°, β=20°)');
});

test('Empuxo em areia, terrapleno horizontal, com sobrecarga', () => {
  // Areia fofa: γ = 17, φ = 28°, c = 0. H = 4 m, q = 10 kPa.
  // Ka = tan²(31°) = 0,3610
  // Ea = ½·17·4²·0,361 + 10·4·0,361 = 49,10 + 14,44 = 63,54 kN/m
  // y = (49,10·4/3 + 14,44·4/2) / 63,54 = (65,47 + 28,88) / 63,54 = 1,485 m
  const e = NBR.calcularEmpuxos({ H: 4, solo: NBR.SOLOS['areia-fofa'], q: 10 });
  perto(e.empuxoHorizontal_kN_m, 63.5, 0.2, 'Eh');
  perto(e.pontoAplicacao_m, 1.485, 0.02, 'ponto de aplicação');
  assert.equal(e.empuxoVertical_kN_m, 0);
});

test('Empuxo com nível d\'água — parcela efetiva + hidrostática', () => {
  // Solo residual γ = 18 (γsub = 18 + 1 − 9,81 = 9,19), φ = 30° (Ka = 1/3), c = 15.
  // Para isolar a água, usa-se c = 0 e q = 0. H = 4 m, NA a 2 m do topo.
  // Ea' = Ka·[½·18·2² + 18·2·2 + ½·9,19·2²] = (36 + 72 + 18,38)/3 = 42,13
  // U = ½·9,81·2² = 19,62  →  Eh = 61,75 kN/m
  const solo = { ...NBR.SOLOS['solo-residual'], coesao: 0 };
  const e = NBR.calcularEmpuxos({ H: 4, solo, aguaPresente: true, zw: 2 });
  perto(e.empuxoAgua_kN_m, 19.62, 0.05, 'água');
  perto(e.empuxoHorizontal_kN_m, 61.75, 0.2, 'Eh');
});

test('Coesão com empuxo mínimo 0,2·σ\'v (argila rija)', () => {
  // Argila rija γ = 19, φ = 25° (Ka = 0,4059), c = 40. H = 4, q = 10.
  // Ka·(19z+10) − 2·40·√0,4059 = 7,71z − 46,9 < 0,2·(19z+10) para z < 12,5 m
  // → governa o mínimo: Eh = 0,2·(½·19·16 + 10·4) = 0,2·192 = 38,4 kN/m
  const e = NBR.calcularEmpuxos({ H: 4, solo: NBR.SOLOS['argila-rija'], q: 10 });
  perto(e.empuxoHorizontal_kN_m, 38.4, 0.1, 'Eh');
});

test('Terrapleno mais íngreme que φ gera aviso e não é usado silenciosamente', () => {
  const e = NBR.calcularEmpuxos({ H: 4, solo: NBR.SOLOS['areia-fofa'], betaGraus: 35 });
  assert.ok(e.avisos.some(a => a.includes('instável')));
  assert.equal(e.inclinacaoTerrapleno_graus, 27);
});

test('Inclinação atual da encosta NÃO entra no empuxo (corte com terreno plano atrás do muro)', () => {
  const base = { alturaTalude_m: 4, tipoSolo: 'solo-residual', usoPrevisto: 'residencial-unifamiliar', situacao: 'corte' };
  const a = NBR.gerarProjetoContencao({ ...base, inclinacaoTalude_graus: 0 });
  const b = NBR.gerarProjetoContencao({ ...base, inclinacaoTalude_graus: 30 });
  assert.equal(a.empuxos.Ka, b.empuxos.Ka);
  assert.equal(b.empuxos.Ka, 0.333);
});

test('Muro de gabião em argila rija — verificação completa feita à mão', () => {
  // H = 4 m, B = 2,2 m, camadas de 1 m com recuo de 0,5 m na face e largura
  // mínima 1,0 m: larguras 2,2 / 1,7 / 1,2 / 1,0 m; γgabião = 17 kN/m³.
  // W = 17·(2,2+1,7+1,2+1,0) = 103,7 kN/m
  // ΣW·x (tardoz em x = B): 17·(2,2·1,10 + 1,7·1,35 + 1,2·1,60 + 1,0·1,70) = 141,7
  // Eh = 38,4 kN/m a y = 1,472 m → Mtomb = 56,5 → FS tomb = 141,7/56,5 = 2,51
  // xR = (141,7 − 56,5)/103,7 = 0,821 → e = 1,10 − 0,821 = 0,279 ≤ B/6 = 0,367
  // B' = 2,2 − 2·0,279 = 1,642
  // FS desl = (103,7·tan(2/3·25°) + 2/3·40·1,642) / 38,4 = (31,06 + 43,79)/38,4 = 1,95
  const ctx = { H: 4, solo: NBR.SOLOS['argila-rija'], soloChave: 'argila-rija', q: 10, betaEmpuxo: 0 };
  const dims = GEO.dimensoes('muro-gravidade-gabiao', 4, 'argila-rija', { base: 2.2 });
  const an = NBR.analisarMuro('muro-gravidade-gabiao', dims, ctx);
  perto(an.W, 103.7, 0.1, 'peso');
  perto(an.Mest, 141.7, 0.2, 'momento estabilizante');
  perto(an.fsTomb, 2.51, 0.01, 'FS tombamento');
  perto(an.e, 0.28, 0.01, 'excentricidade');
  perto(an.fsDesl, 1.95, 0.01, 'FS deslizamento');
  assert.equal(an.nucleoOk, true);
});

test('Capacidade de carga — fatores de Vesic para φ = 30°', () => {
  // Nq = 18,40 ; Nc = 30,14 ; Nγ = 22,40 (tabelados). Carga vertical centrada,
  // c = 0, γ = 18, B' = 2 m, Df = 0 → q,ult = ½·18·2·22,40 = 403,2 kPa
  const r = NBR.capacidadeCarga({ solo: { gamma: 18, phi: 30, coesao: 0 }, Bef: 2, Df: 0, N: 100, T: 0, submerso: false });
  perto(r.Nq, 18.40, 0.01, 'Nq');
  perto(r.Nc, 30.14, 0.01, 'Nc');
  perto(r.Ng, 22.40, 0.01, 'Nγ');
  perto(r.qult, 403.2, 0.5, 'q,ult');
  // Carga inclinada de 10°: iq = (1 − 10/90)² = 0,790 ; iγ = (1 − 10/30)² = 0,444
  const ri = NBR.capacidadeCarga({ solo: { gamma: 18, phi: 30, coesao: 0 }, Bef: 2, Df: 0, N: 100, T: 100 * Math.tan(10 * Math.PI / 180), submerso: false });
  perto(ri.qult, 403.2 * 0.4444, 0.5, 'q,ult inclinada');
});

test('Recomendação nunca é um muro que reprova nas verificações', () => {
  const casos = [
    { alturaTalude_m: 4, tipoSolo: 'areia-fofa', inclinacaoTerrapleno_graus: 20 },
    { alturaTalude_m: 3, tipoSolo: 'argila-mole', inclinacaoTerrapleno_graus: 15 },
    { alturaTalude_m: 6, tipoSolo: 'aterro-lancado', situacao: 'aterro' },
    { alturaTalude_m: 5, tipoSolo: 'solo-residual', aguaPresente: true, profundidadeNA_m: 1 }
  ];
  for (const c of casos) {
    const p = NBR.gerarProjetoContencao({ usoPrevisto: 'residencial-unifamiliar', situacao: 'corte', ...c });
    const reprovadas = p.verificacoesEstabilidade.filter(v => v.atende === false);
    const avisou = p.notas.some(n => n.startsWith('ATENÇÃO'));
    assert.ok(reprovadas.length === 0 || avisou, `caso ${JSON.stringify(c)} recomendou solução reprovada sem aviso`);
  }
});

test('Cortina atirantada: carga por tirante considera a inclinação e não tem piso artificial', () => {
  // Eh = 100 kN/m, H = 5 m → 2 linhas, espH = 2,5 m, α = 20°:
  // T = 100·2,5 / (2·cos20°) = 133,0 → arredondado para 140 kN (antes: piso de 200 kN)
  const r = NBR.dimensionarCortina({ H: 5, soloChave: 'solo-residual' }, { empuxoHorizontal_kN_m: 100 });
  assert.equal(r.dims.linhas, 2);
  assert.equal(r.cargaTrabalho_kN, 140);
});

test('Tabela de FS da NBR 11682:2009 (linhas = vidas, colunas = danos materiais)', () => {
  assert.equal(NBR.FS_NBR11682.alto.alto, 1.5);
  assert.equal(NBR.FS_NBR11682.medio.medio, 1.4);
  assert.equal(NBR.FS_NBR11682.baixo.baixo, 1.2);
  assert.equal(NBR.FS_NBR11682.alto.baixo, 1.4);
});
