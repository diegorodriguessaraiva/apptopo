/**
 * Estabilidade global de taludes por equilíbrio limite (superfícies circulares).
 *
 * Métodos:
 *   - Bishop Simplificado (equilíbrio de momentos; forças entre fatias horizontais);
 *   - Spencer (equilíbrio de forças e de momentos; forças entre fatias paralelas,
 *     inclinação θ constante) — aplicado aos círculos críticos de Bishop.
 *
 * Busca do círculo crítico: malha de centros × raios (por cota de tangência),
 * seguida de dois refinamentos em torno do melhor centro.
 *
 * Convenção de coordenadas (m): x horizontal, y vertical para cima. O talude
 * sobe para a DIREITA (pé à esquerda, crista à direita); a massa instável
 * escorrega para a esquerda.
 *
 * Modelo:
 *   perfil:   polilinha da superfície do terreno [[x, y], ...] em x crescente;
 *   camadas:  [{ cotaBase, solo: { nome, gamma, phi, coesao } }, ...] de cima
 *             para baixo (a última se estende para baixo indefinidamente);
 *   zonas:    [{ nome, poligono: [[x, y], ...], solo }] (ex.: o próprio muro),
 *             que têm prioridade sobre as camadas;
 *   freatica: polilinha da linha freática (opcional); u = γw·(y_freática − y);
 *   sobrecargas: [{ x1, x2, q }] em kPa sobre a superfície.
 *
 * Referências: BISHOP (1955); SPENCER (1967); GERSCOVICH (2016); DUNCAN,
 * WRIGHT & BRANDON, Soil Strength and Slope Stability, 2. ed. (2014).
 *
 * IMPORTANTE: análise de anteprojeto, com parâmetros de referência. O projeto
 * executivo exige parâmetros de ensaio e revisão por engenheiro habilitado.
 */

'use strict';

const GAMMA_AGUA = 9.81;
const MALFA_MIN = 0.2;          // limite de mα (Whitman & Bailey, 1967)

// ---------------------------------------------------------------------------
// Geometria
// ---------------------------------------------------------------------------

function interpolar(polilinha, x) {
  const p = polilinha;
  if (x <= p[0][0]) return p[0][1];
  if (x >= p[p.length - 1][0]) return p[p.length - 1][1];
  for (let i = 1; i < p.length; i++) {
    if (x <= p[i][0]) {
      const [x1, y1] = p[i - 1], [x2, y2] = p[i];
      if (x2 - x1 < 1e-9) return Math.max(y1, y2);
      return y1 + (y2 - y1) * (x - x1) / (x2 - x1);
    }
  }
  return p[p.length - 1][1];
}

function dentroPoligono(x, y, pol) {
  let dentro = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const [xi, yi] = pol[i], [xj, yj] = pol[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}

function materialEm(modelo, x, y) {
  for (const z of modelo.zonas || []) if (dentroPoligono(x, y, z.poligono)) return z.solo;
  for (const c of modelo.camadas) if (y >= c.cotaBase) return c.solo;
  return modelo.camadas[modelo.camadas.length - 1].solo;
}

function cotaFreatica(modelo, x) {
  return modelo.freatica && modelo.freatica.length ? interpolar(modelo.freatica, x) : -Infinity;
}

function sobrecargaEm(modelo, x) {
  let q = 0;
  for (const s of modelo.sobrecargas || []) if (x >= s.x1 && x <= s.x2) q += s.q;
  return q;
}

// ---------------------------------------------------------------------------
// Fatias de um círculo
// ---------------------------------------------------------------------------

/**
 * Divide em fatias a massa delimitada pelo círculo (xc, yc, R) e pela
 * superfície do terreno. Retorna null se o círculo não corta o terreno de
 * forma utilizável (sem trecho contínuo, ou massa desprezível).
 */
function fatiar(modelo, circ, nFatias = 30) {
  const { xc, yc, R } = circ;
  const xmin = modelo.perfil[0][0], xmax = modelo.perfil[modelo.perfil.length - 1][0];
  const a = Math.max(xc - R, xmin), b = Math.min(xc + R, xmax);
  if (b - a < 0.5) return null;

  // Localiza o trecho contínuo mais largo em que o arco fica abaixo do terreno.
  const amostras = 240, passo = (b - a) / amostras;
  let melhor = null, ini = null;
  const abaixo = x => {
    const d = R * R - (x - xc) * (x - xc);
    if (d <= 0) return false;
    return yc - Math.sqrt(d) < interpolar(modelo.perfil, x) - 1e-6;
  };
  for (let i = 0; i <= amostras; i++) {
    const x = a + i * passo;
    if (abaixo(x)) { if (ini == null) ini = x; }
    else if (ini != null) { if (!melhor || x - ini > melhor[1] - melhor[0]) melhor = [ini, x]; ini = null; }
  }
  if (ini != null && (!melhor || b - ini > melhor[1] - melhor[0])) melhor = [ini, b];
  if (!melhor) return null;

  // Refina os pontos de entrada/saída por bisseção.
  const refinar = (xIn, xOut) => {
    for (let k = 0; k < 30; k++) { const m = (xIn + xOut) / 2; if (abaixo(m)) xIn = m; else xOut = m; }
    return (xIn + xOut) / 2;
  };
  let [x1, x2] = melhor;
  if (x1 > a + 1e-9) x1 = refinar(x1, x1 - passo);          // cruzamento entre x1 − passo e x1
  if (abaixo(x2)) return null;                              // arco sai pela borda do modelo
  x2 = refinar(x2 - passo, x2);
  if (x2 - x1 < 0.5) return null;
  // Arcos que alcançam a borda do modelo não são válidos (massa truncada).
  if (x1 <= xmin + 1e-6 || x2 >= xmax - 1e-6) return null;

  const largura = (x2 - x1) / nFatias;
  const fatias = [];
  let profMax = 0;
  for (let i = 0; i < nFatias; i++) {
    const xm = x1 + (i + 0.5) * largura;
    const yt = interpolar(modelo.perfil, xm);
    const yb = yc - Math.sqrt(Math.max(R * R - (xm - xc) * (xm - xc), 0));
    const h = yt - yb;
    if (h <= 0) continue;
    profMax = Math.max(profMax, h);
    // Peso: integração vertical da coluna (γsat ≈ γ + 1 abaixo da freática).
    // Freática limitada à superfície do terreno (sem lâmina d'água acima dele).
    const yw = Math.min(cotaFreatica(modelo, xm), yt);
    const nSub = Math.max(4, Math.ceil(h / 0.25)), dy = h / nSub;
    let W = 0;
    for (let k = 0; k < nSub; k++) {
      const y = yb + (k + 0.5) * dy;
      const s = materialEm(modelo, xm, y);
      W += (y < yw ? s.gamma + 1 : s.gamma) * dy;
    }
    W = W * largura + sobrecargaEm(modelo, xm) * largura;
    const sinA = (xm - xc) / R;
    const alfa = Math.asin(Math.max(-1, Math.min(1, sinA)));
    const base = materialEm(modelo, xm, yb + 1e-3);
    const u = Math.max(yw - yb, 0) * GAMMA_AGUA;
    fatias.push({ xm, b: largura, yb, yt, yg: (yb + yt) / 2, W, alfa, c: base.coesao, tanPhi: Math.tan(base.phi * Math.PI / 180), u });
  }
  if (fatias.length < 5 || profMax < 0.3) return null;
  return { fatias, x1, x2, profMax, circ };
}

// ---------------------------------------------------------------------------
// Métodos de equilíbrio limite
// ---------------------------------------------------------------------------

/**
 * Bishop Simplificado. Retorna { fs, resistente, atuante } ou null.
 * kh: coeficiente sísmico horizontal (análise pseudoestática): força kh·W
 * aplicada no centroide de cada fatia, no sentido da ruptura (braço
 * (yc − yg)/R em relação ao centro do círculo).
 */
function bishop(fatias, kh = 0, circ = null) {
  let atuante = 0;
  for (const f of fatias) atuante += f.W * Math.sin(f.alfa) + (kh && circ ? kh * f.W * (circ.yc - f.yg) / circ.R : 0);
  if (atuante <= 1e-6) return null;
  let fs = 1.5;
  for (let it = 0; it < 100; it++) {
    let res = 0;
    for (const f of fatias) {
      const ma = Math.cos(f.alfa) * (1 + Math.tan(f.alfa) * f.tanPhi / fs);
      if (ma < MALFA_MIN) return null;
      res += (f.c * f.b + Math.max(f.W - f.u * f.b, 0) * f.tanPhi) / ma;
    }
    const novo = res / atuante;
    if (Math.abs(novo - fs) < 1e-5) return { fs: novo, resistente: res, atuante };
    fs = novo;
  }
  return { fs, resistente: null, atuante };
}

/**
 * Spencer (1967). Resultante das forças entre fatias Q, inclinada de θ:
 *   Q = [c'·l/F + (W·cosα − u·l)·tanφ'/F − W·sinα] / [cos(α−θ)·(1 + tan(α−θ)·tanφ'/F)]
 * Equilíbrio de forças: ΣQ = 0 → Ff(θ). Momentos (círculo): ΣQ·cos(α−θ) = 0 → Fm(θ).
 * A solução é o θ em que Ff = Fm.
 */
function spencer(fatias, fsInicial = 1.5, kh = 0) {
  // Com kh > 0, a força sísmica kh·W é tomada na base da fatia (aproximação).
  const Q = (F, th) => {
    let sQ = 0, sM = 0;
    for (const f of fatias) {
      const l = f.b / Math.cos(f.alfa);
      const N0 = f.W * Math.cos(f.alfa) - kh * f.W * Math.sin(f.alfa);
      const T0 = f.W * Math.sin(f.alfa) + kh * f.W * Math.cos(f.alfa);
      const num = f.c * l / F + (N0 - f.u * l) * f.tanPhi / F - T0;
      const den = Math.cos(f.alfa - th) * (1 + Math.tan(f.alfa - th) * f.tanPhi / F);
      if (den < 0.02) return null;
      const q = num / den;
      sQ += q; sM += q * Math.cos(f.alfa - th);
    }
    return { sQ, sM };
  };
  // Raiz em F de uma função g(F) decrescente, por bisseção num intervalo em
  // torno do FS de Bishop (evita a região de F muito baixo, onde o
  // denominador muda de sinal e a função deixa de ser monótona).
  const raiz = g => {
    let lo = Math.max(0.3, 0.5 * fsInicial), hi = Math.max(20, 4 * fsInicial);
    let glo = g(lo), ghi = g(hi);
    for (let k = 0; k < 6 && (glo == null || glo <= 0); k++) { lo = (lo + fsInicial) / 2; glo = g(lo); }
    if (glo == null || ghi == null || glo * ghi > 0) return null;
    for (let k = 0; k < 60; k++) {
      const m = (lo + hi) / 2, gm = g(m);
      if (gm == null) return null;
      if (gm * glo > 0) { lo = m; glo = gm; } else hi = m;
    }
    return (lo + hi) / 2;
  };
  const Ff = th => raiz(F => { const r = Q(F, th); return r && r.sQ; });
  const Fm = th => raiz(F => { const r = Q(F, th); return r && r.sM; });
  const dif = th => { const a = Ff(th), b = Fm(th); return a == null || b == null ? null : { d: a - b, F: (a + b) / 2 }; };

  // Varre θ em [−10°, 70°] e refina a troca de sinal de Ff − Fm.
  let ant = null, thAnt = null;
  for (let g = -10; g <= 70; g += 2.5) {
    const th = g * Math.PI / 180, r = dif(th);
    if (r && ant && r.d * ant.d <= 0) {
      let lo = thAnt, hi = th, dlo = ant.d;
      for (let k = 0; k < 40; k++) {
        const m = (lo + hi) / 2, rm = dif(m);
        if (!rm) break;
        if (rm.d * dlo > 0) { lo = m; dlo = rm.d; } else hi = m;
      }
      const rf = dif((lo + hi) / 2);
      if (rf) return { fs: rf.F, theta_graus: (lo + hi) / 2 * 180 / Math.PI };
    }
    if (r) { ant = r; thAnt = th; }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Busca do círculo crítico
// ---------------------------------------------------------------------------

function avaliar(modelo, circ, opcoes) {
  const s = fatiar(modelo, circ, opcoes.nFatias);
  if (!s) return null;
  if (opcoes.profundidadeMinima && s.profMax < opcoes.profundidadeMinima) return null;
  const r = bishop(s.fatias, opcoes.kh || 0, circ);
  if (!r || !Number.isFinite(r.fs) || r.fs <= 0) return null;
  return { ...circ, fs: r.fs, atuante: r.atuante, x1: s.x1, x2: s.x2, profMax: s.profMax, fatias: s.fatias };
}

/**
 * Procura o círculo de menor FS (Bishop) e calcula Spencer nos melhores.
 * opcoes: { regiaoCentros: {x1, x2, y1, y2}, cotaTangenciaMin, cotaTangenciaMax,
 *           nCentros, nRaios, nFatias, profundidadeMinima }
 */
function buscarCirculoCritico(modelo, opcoes = {}) {
  const o = { nCentros: 12, nRaios: 10, nFatias: 30, ...opcoes };
  const reg = o.regiaoCentros;
  const top = [];
  const guardar = r => {
    if (!r) return;
    top.push(r);
    top.sort((a, b) => a.fs - b.fs);
    if (top.length > 12) top.pop();
  };
  const varrer = (x1, x2, y1, y2, n) => {
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const xc = x1 + (x2 - x1) * i / n, yc = y1 + (y2 - y1) * j / n;
      for (let k = 0; k <= o.nRaios; k++) {
        const yt = o.cotaTangenciaMin + (o.cotaTangenciaMax - o.cotaTangenciaMin) * k / o.nRaios;
        const R = yc - yt;
        if (R <= 0.5) continue;
        guardar(avaliar(modelo, { xc, yc, R }, o));
      }
    }
  };
  varrer(reg.x1, reg.x2, reg.y1, reg.y2, o.nCentros);
  // Dois refinamentos em torno do melhor centro.
  let dx = (reg.x2 - reg.x1) / o.nCentros, dy = (reg.y2 - reg.y1) / o.nCentros;
  for (let ref = 0; ref < 2 && top.length; ref++) {
    const m = top[0];
    varrer(m.xc - dx, m.xc + dx, Math.max(m.yc - dy, reg.y1 * 0.5), m.yc + dy, 8);
    dx /= 4; dy /= 4;
  }
  if (!top.length) return null;

  const critico = top[0];
  let spMin = null;
  for (const c of top.slice(0, 6)) {
    const sp = spencer(c.fatias, c.fs, o.kh || 0);
    if (sp && (!spMin || sp.fs < spMin.fs)) spMin = { ...sp, xc: c.xc, yc: c.yc, R: c.R };
  }
  const r2 = x => Math.round(x * 100) / 100;
  return {
    fsBishop: r2(critico.fs),
    fsSpencer: spMin ? r2(spMin.fs) : null,
    thetaSpencer_graus: spMin ? r2(spMin.theta_graus) : null,
    fsMinimo: spMin ? r2(Math.min(critico.fs, spMin.fs)) : r2(critico.fs),
    circulo: { xc: r2(critico.xc), yc: r2(critico.yc), R: r2(critico.R), xEntrada: r2(critico.x2), xSaida: r2(critico.x1), profundidadeMax: r2(critico.profMax) },
    forcaAtuante_kN_m: r2(critico.atuante),
    nFatias: critico.fatias.length
  };
}

// ---------------------------------------------------------------------------
// Montagem de modelos a partir dos dados do app
// ---------------------------------------------------------------------------

/** Região de busca padrão para um talude de altura H entre x = 0 (pé) e x = L (crista). */
function regiaoPadrao(H, L) {
  return {
    regiaoCentros: { x1: -0.5 * H, x2: L + 0.5 * H, y1: H * 1.05, y2: H * 3 + L * 0.5 },
    cotaTangenciaMin: -1.0 * H,
    cotaTangenciaMax: H * 0.85
  };
}

/**
 * Perfil de talude simples: plano à frente, talude (ou bancadas) e plano atrás.
 * bancadas: [{ inclH, altura, berma }] de baixo para cima (inclH = H:V).
 */
function perfilTalude(H, bancadas, extensaoFrente, extensaoTras) {
  const pts = [[-extensaoFrente, 0], [0, 0]];
  let x = 0, y = 0;
  bancadas.forEach((bk, i) => {
    x += bk.inclH * bk.altura; y += bk.altura;
    pts.push([x, y]);
    if (bk.berma && i < bancadas.length - 1) { x += bk.berma; pts.push([x, y]); }
  });
  const L = x;
  pts.push([L + extensaoTras, H]);
  return { perfil: pts, L };
}

/**
 * Cenários de estabilidade global para a solução do anteprojeto.
 * Retorna { cenarios: [...] } com o FS de cada cenário e o modelo usado.
 *
 * - Situação atual (se a inclinação atual for informada): talude natural/corte
 *   existente, sem a obra.
 * - Após a obra: retaludamento (com as bancadas projetadas) ou muro (o muro
 *   entra como zona rígida; os círculos que o atravessam são penalizados).
 * - Solo grampeado / cortina atirantada: corte vertical SEM os reforços, para
 *   indicar a força estabilizante que os grampos/tirantes devem fornecer.
 */
function cenariosAnteprojeto({ H, solo, q, inclinacaoAtual, chave, dims, aguaPresente, zw, fsReq, camadas }) {
  const cam = camadas && camadas.length ? camadas : [{ cotaBase: -Infinity, solo }];
  const ext = 3 * H + 10;
  // Freática horizontal na cota do NA atrás da face, limitada à superfície do
  // terreno (aflora na face do talude) e no nível do pé à frente.
  const freaticaPlana = (cota) => aguaPresente ? [[-ext * 2, 0], [0, 0], [0.001, Math.max(cota, 0)], [ext * 4, Math.max(cota, 0)]] : null;
  const cotaNA = aguaPresente ? H - (zw == null ? H * 0.5 : Math.max(Math.min(zw, H), 0)) : null;
  const cenarios = [];

  const rodar = (nome, modelo, H_, L_, extra = {}) => {
    const reg = regiaoPadrao(H_, L_);
    const r = buscarCirculoCritico(modelo, { ...reg, profundidadeMinima: Math.min(0.5, 0.1 * H_), ...extra });
    cenarios.push({ nome, ...(r || { fsBishop: null, fsSpencer: null, fsMinimo: null }), fsRequerido: fsReq, atende: r ? r.fsMinimo >= fsReq : null, modelo });
    return r;
  };

  // 1) Situação atual
  if (inclinacaoAtual > 0) {
    const inclH = 1 / Math.tan(Math.min(inclinacaoAtual, 80) * Math.PI / 180);
    const { perfil, L } = perfilTalude(H, [{ inclH, altura: H }], ext, ext);
    rodar('Situação atual (sem obra)', { perfil, camadas: cam, freatica: freaticaPlana(cotaNA), sobrecargas: q ? [{ x1: L, x2: L + ext, q }] : [] }, H, L);
  }

  // 2) Após a obra
  if (chave === 'retaludamento' && dims) {
    const nb = dims.numeroBancos, hb = H / nb;
    const bancadas = Array.from({ length: nb }, () => ({ inclH: dims.inclH, altura: hb, berma: dims.larguraBerma }));
    const { perfil, L } = perfilTalude(H, bancadas, ext, ext);
    rodar('Após o retaludamento', { perfil, camadas: cam, freatica: freaticaPlana(cotaNA), sobrecargas: q ? [{ x1: L, x2: L + ext, q }] : [] }, H, L);
  } else if (['muro-gravidade-gabiao', 'muro-gravidade-concreto', 'muro-flexao', 'solo-reforcado', 'crib-wall-vegetado'].includes(chave) && dims) {
    const B = dims.base || dims.Lreforco || dims.largura || 0.5 * H;
    const perfil = [[-ext, 0], [0, 0], [0.001, H], [ext * 1.5, H]];
    const rigido = { nome: 'Estrutura de contenção', gamma: chave === 'solo-reforcado' ? solo.gamma : 22, phi: 40, coesao: chave === 'solo-reforcado' ? 100 : 500 };
    const zonas = [{ nome: 'Muro', poligono: [[0, 0], [B, 0], [B, H + 0.01], [0, H + 0.01]], solo: rigido }];
    rodar('Após a obra (contenção + maciço)', { perfil, camadas: cam, zonas, freatica: freaticaPlana(cotaNA), sobrecargas: q ? [{ x1: B, x2: ext * 1.5, q }] : [] }, H, B,
      { regiaoCentros: { x1: -1.0 * H, x2: B + 1.0 * H, y1: H * 1.05, y2: H * 3 + B } });
  } else if (chave === 'solo-grampeado' || chave === 'cortina-atirantada') {
    const perfil = [[-ext, 0], [0, 0], [0.001, H], [ext * 1.5, H]];
    const r = rodar('Corte vertical sem reforço (referência)', { perfil, camadas: cam, freatica: freaticaPlana(cotaNA), sobrecargas: q ? [{ x1: 0, x2: ext * 1.5, q }] : [] }, H, 0.001,
      { regiaoCentros: { x1: -1.0 * H, x2: 1.5 * H, y1: H * 1.05, y2: H * 3 } });
    const c = cenarios[cenarios.length - 1];
    if (r) {
      // Força adicional ao longo da superfície crítica para atingir o FS exigido
      // (indicativa: os reforços devem fornecê-la além do comprimento ancorado).
      const faltante = Math.max(fsReq * r.forcaAtuante_kN_m - r.fsBishop * r.forcaAtuante_kN_m, 0);
      c.forcaReforcoNecessaria_kN_m = Math.round(faltante);
    }
    c.atende = null;
    c.nota = 'Cenário sem reforços: os grampos/tirantes devem elevar o FS ao mínimo exigido. Verificar no projeto executivo com os reforços modelados (superfícies passando por dentro e por trás da zona reforçada).';
  }

  return { cenarios };
}

// ---------------------------------------------------------------------------
// Desenho (SVG) da seção com o círculo crítico
// ---------------------------------------------------------------------------

function desenharCenario(c) {
  if (!c || !c.modelo || !c.circulo) return '';
  const m = c.modelo, ci = c.circulo;
  const W = 760, Hp = 300, pad = 40;
  // Enquadra o terreno e a superfície crítica (o centro do círculo, em geral
  // muito acima, não entra no enquadramento).
  const xs = [ci.xSaida - 4, ci.xEntrada + 4];
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const ys = m.perfil.filter(p => p[0] >= x0 && p[0] <= x1).map(p => p[1]).concat([ci.yc - ci.R - 1, interpolar(m.perfil, x0), interpolar(m.perfil, x1)]);
  const y0 = Math.min(...ys), y1 = Math.max(...ys);
  const esc = Math.min((W - 2 * pad) / (x1 - x0), (Hp - 2 * pad) / (y1 - y0));
  const X = x => pad + (x - x0) * esc, Y = y => Hp - pad - (y - y0) * esc;
  const f = v => Math.round(v * 10) / 10;
  const solo = [[x0, y0]].concat(m.perfil.filter(p => p[0] > x0 && p[0] < x1), [[x1, interpolar(m.perfil, x1)], [x1, y0]]);
  let g = `<polygon points="${[[x0, interpolar(m.perfil, x0)]].concat(solo.slice(1)).concat([[x0, y0]]).map(p => f(X(p[0])) + ',' + f(Y(p[1]))).join(' ')}" fill="#e9e2d2" stroke="#12232b" stroke-width="1.5"/>`;
  for (const z of m.zonas || []) g += `<polygon points="${z.poligono.map(p => f(X(p[0])) + ',' + f(Y(p[1]))).join(' ')}" fill="#c9d3d6" stroke="#12232b" stroke-width="1.2"/>`;
  if (m.freatica) g += `<polyline points="${m.freatica.filter(p => p[0] >= x0 - 1 && p[0] <= x1 + 1).map(p => f(X(Math.max(Math.min(p[0], x1), x0))) + ',' + f(Y(p[1]))).join(' ')}" fill="none" stroke="#2b7fb8" stroke-width="1.4" stroke-dasharray="6,3"/>`;
  // arco crítico
  const pts = [];
  for (let i = 0; i <= 60; i++) {
    const x = ci.xSaida + (ci.xEntrada - ci.xSaida) * i / 60;
    pts.push([x, ci.yc - Math.sqrt(Math.max(ci.R * ci.R - (x - ci.xc) ** 2, 0))]);
  }
  g += `<polyline points="${pts.map(p => f(X(p[0])) + ',' + f(Y(p[1]))).join(' ')}" fill="none" stroke="#c0392b" stroke-width="2.2"/>`;
  if (Y(ci.yc) > 30) {
    g += `<circle cx="${f(X(ci.xc))}" cy="${f(Y(ci.yc))}" r="3" fill="#c0392b"/>`;
    g += `<line x1="${f(X(ci.xc))}" y1="${f(Y(ci.yc))}" x2="${f(X(pts[0][0]))}" y2="${f(Y(pts[0][1]))}" stroke="#c0392b" stroke-width="0.8" stroke-dasharray="3,3"/>`;
  }
  g += `<text x="${pad}" y="${Hp - 10}" font-family="Segoe UI, Arial, sans-serif" font-size="11" fill="#555">Critical circle / círculo crítico: centre (${ci.xc}; ${ci.yc}) m, R = ${ci.R} m</text>`;
  const fsTxt = `FS Bishop = ${c.fsBishop}${c.fsSpencer != null ? ` · Spencer = ${c.fsSpencer}` : ''} (mín. ${c.fsRequerido})`;
  g += `<text x="${pad}" y="22" font-family="Segoe UI, Arial, sans-serif" font-size="13" fill="#12232b" font-weight="600">${c.nome} — ${fsTxt}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${Hp}" width="100%" style="max-width:${W}px;background:#fff">${g}</svg>`;
}

const __api = { interpolar, fatiar, bishop, spencer, buscarCirculoCritico, regiaoPadrao, perfilTalude, cenariosAnteprojeto, desenharCenario };
if (typeof module !== 'undefined' && module.exports) module.exports = __api;
if (typeof window !== 'undefined') window.EST = __api;
