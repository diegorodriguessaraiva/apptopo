/**
 * Testes dos modos Canadá (Ontário e Colúmbia Britânica).
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const CAN = require('../lib/canada');
const NBR = require('../lib/nbr');

test('MNR (2002): tabela de erosão do pé', () => {
  // Solo coesivo mole/fino com erosão ativa: faixa 8–15 m → 15 m (limite superior)
  assert.equal(CAN.toeErosionAllowance({ material: 'soft-cohesive', activeErosion: true, riverDistanceToToe_m: 5 }).value, 15);
  // Coesivo rijo, sem erosão ativa, leito 5–30 m → 2 m
  assert.equal(CAN.toeErosionAllowance({ material: 'stiff-cohesive', activeErosion: false, bankfullWidth_m: 12, riverDistanceToToe_m: 5 }).value, 2);
  // Rio a mais de 15 m do pé: tabela não se aplica
  assert.equal(CAN.toeErosionAllowance({ material: 'soft-cohesive', activeErosion: true, riverDistanceToToe_m: 30 }).value, 0);
});

test('Ontário: LTSTOS padrão 3H:1V e limite de risco de erosão (+6 m)', () => {
  // H = 10 m, talude existente 30° (crista a 17,32 m do pé), erosão do pé 15 m:
  // LTSTOS = 15 + 3·10 = 45 m do pé → 27,7 m atrás da crista; + 6 m = 33,7 m
  const p = NBR.gerarProjetoContencao({ jurisdicao: 'CA-ON', alturaTalude_m: 10, inclinacaoTalude_graus: 30, tipoSolo: 'silte', erosaoAtiva: true, distanciaRioPe_m: 5 });
  const a = p.avaliacaoCanada;
  assert.equal(a.defaultLine.ltstosFromToe_m, 45);
  assert.equal(a.defaultLine.ltstosBehindExistingCrest_m, 27.7);
  assert.equal(a.defaultLine.erosionHazardLimitBehindExistingCrest_m, 33.7);
  assert.ok(a.geotechnicalLine && a.geotechnicalLine.stableSlope_HperV > 0);
});

test('BC: análise pseudoestática reduz o FS', () => {
  const a = NBR.gerarProjetoContencao({ jurisdicao: 'CA-BC', alturaTalude_m: 8, inclinacaoTalude_graus: 35, tipoSolo: 'solo-residual', pga_g: 0.45 }).avaliacaoCanada;
  const st = a.scenarios.find(s => s.name.includes('static') && !s.name.includes('pseudo'));
  const ps = a.scenarios.find(s => s.name.includes('pseudo'));
  assert.equal(a.criteria.kh, 0.225);
  assert.ok(ps.fsBishop < st.fsBishop);
});

test('Sondagem: camadas entram na estabilidade e a 1ª governa o empuxo', () => {
  const p = NBR.gerarProjetoContencao({ alturaTalude_m: 4, camadas: [{ profundidadeBase_m: 2, tipoSolo: 'areia-fofa' }, { gamma: 20, phi: 32, coesao: 20 }] });
  assert.equal(p.dadosCalculo.phi, 28);  // areia fofa
  assert.ok(p.estabilidadeGlobal.cenarios.length > 0);
});
