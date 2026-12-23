/**
 * Testes da estabilidade global (Bishop / Spencer) contra soluções de referência.
 * Rodar com: npm test
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const EST = require('../lib/estabilidade');
const NBR = require('../lib/nbr');

const perto = (real, esperado, tol, msg) =>
  assert.ok(Math.abs(real - esperado) <= tol, `${msg}: obtido ${real}, esperado ${esperado} ± ${tol}`);

function taludeSimples(H, betaGraus, solo, extra = {}) {
  const inclH = 1 / Math.tan(betaGraus * Math.PI / 180);
  const { perfil, L } = EST.perfilTalude(H, [{ inclH, altura: H }], 3 * H + 10, 3 * H + 10);
  return EST.buscarCirculoCritico({ perfil, camadas: [{ cotaBase: -Infinity, solo }] }, { ...EST.regiaoPadrao(H, L), ...extra });
}

test('Ábaco de Taylor, φ = 0, talude de 60°: N = c/(γ·H·F) = 0,191', () => {
  // H = 10 m, γ = 20 kN/m³, c = 0,191·20·10 = 38,2 kPa → F = 1,00
  const r = taludeSimples(10, 60, { gamma: 20, phi: 0, coesao: 38.2 });
  perto(r.fsBishop, 1.00, 0.03, 'FS Bishop');
});

test('Talude infinito, c = 0: FS → tanφ/tanβ (superfícies rasas)', () => {
  // φ = 30°, talude 2H:1V (β = 26,57°): FS = 0,5774/0,5 = 1,155
  const r = taludeSimples(10, 26.565, { gamma: 20, phi: 30, coesao: 0 }, { profundidadeMinima: 0.3 });
  perto(r.fsBishop, 1.155, 0.03, 'FS Bishop');
});

test('Spencer e Bishop concordam em superfícies circulares (c–φ)', () => {
  // Talude 2H:1V, H = 12,2 m, γ = 18,84, c = 28,73 kPa, φ = 20°
  // (geometria e solo do exemplo de Fredlund & Krahn, 1977).
  const r = taludeSimples(12.2, 26.565, { gamma: 18.84, phi: 20, coesao: 28.73 });
  assert.ok(r.fsSpencer != null, 'Spencer deve convergir');
  perto(r.fsSpencer, r.fsBishop, 0.03 * r.fsBishop, 'Spencer x Bishop');
  // FS do círculo crítico na faixa esperada para este exemplo (≈ 2,0)
  perto(r.fsBishop, 2.0, 0.1, 'FS crítico');
});

test('Água reduz o FS', () => {
  const H = 8, inclH = 2;
  const { perfil, L } = EST.perfilTalude(H, [{ inclH, altura: H }], 40, 40);
  const solo = { gamma: 18, phi: 28, coesao: 10 };
  const reg = EST.regiaoPadrao(H, L);
  const seco = EST.buscarCirculoCritico({ perfil, camadas: [{ cotaBase: -Infinity, solo }] }, reg);
  const umido = EST.buscarCirculoCritico({ perfil, camadas: [{ cotaBase: -Infinity, solo }], freatica: [[-40, 0], [0, 0], [0.001, 6], [100, 6]] }, reg);
  assert.ok(umido.fsBishop < seco.fsBishop - 0.1, `seco ${seco.fsBishop} x úmido ${umido.fsBishop}`);
});

test('Retaludamento é abatido até atingir o FS da NBR 11682', () => {
  const p = NBR.gerarProjetoContencao({
    alturaTalude_m: 8, inclinacaoTalude_graus: 30, tipoSolo: 'silte', espacoDisponivel: true,
    aguaPresente: true, profundidadeNA_m: 2, usoPrevisto: 'residencial-unifamiliar', situacao: 'corte'
  });
  assert.equal(p.dadosCalculo.chave, 'retaludamento');
  const apos = p.estabilidadeGlobal.cenarios.find(c => c.nome.startsWith('Após'));
  assert.ok(apos.fsMinimo >= p.estabilidadeGlobal.fsRequerido, `FS após obra ${apos.fsMinimo}`);
  assert.ok(p.dadosCalculo.dimensoes.inclH > 1.5, 'inclinação deve ter sido abatida');
});

test('Muro: estabilidade global após a obra é calculada e entra nas verificações', () => {
  const p = NBR.gerarProjetoContencao({ alturaTalude_m: 4, tipoSolo: 'argila-rija', usoPrevisto: 'residencial-unifamiliar', situacao: 'corte' });
  const v = p.verificacoesEstabilidade.find(x => x.verificacao.startsWith('Estabilidade global — Após'));
  assert.ok(v && v.fsCalculado > 0 && typeof v.atende === 'boolean');
});
