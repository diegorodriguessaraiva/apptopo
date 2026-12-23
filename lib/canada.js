/**
 * Canadian slope assessment modes (preliminary, for review by a P.Eng.).
 *
 *   - Ontario (CA-ON): erosion hazard limit for confined river/stream valleys
 *     per MNR "Understanding Natural Hazards" (2001) and the "Technical Guide —
 *     River & Stream Systems: Erosion Hazard Limit" (2002): toe erosion
 *     allowance + stable slope allowance (3H:1V minimum, or a valid
 *     geotechnical study) = Long-Term Stable Top of Slope (LTSTOS), plus a 6 m
 *     erosion access allowance. Factor of safety targets per the MNR land-use
 *     table (most conservation authorities ask for FS ≥ 1.5).
 *   - British Columbia (CA-BC): EGBC "Landslide Assessments in British
 *     Columbia" professional practice guideline — static and pseudo-static
 *     global stability for existing and proposed conditions and the Landslide
 *     Assessment Assurance Statement. Acceptance criteria are set by the
 *     approving authority; commonly used values are offered as defaults.
 *
 * All numbers are screening-level. A Qualified Professional must confirm
 * parameters with site investigation and sign and seal the report.
 */

'use strict';

const ESTc = (typeof require !== 'undefined') ? require('./estabilidade') : window.EST;

// MNR (2002) — minimum toe erosion allowance (m), river within 15 m of the slope toe.
// Columns without active erosion: bankfull width < 5 m, 5–30 m, > 30 m.
const TOE_EROSION_MNR = {
  'hard-rock':      { label: 'Hard rock (granite)',                                              active: [0, 2],  none: [0, 0, 1] },
  'soft-rock':      { label: 'Soft rock (shale, limestone), cobbles, boulders',                  active: [2, 5],  none: [0, 1, 2] },
  'stiff-cohesive': { label: 'Stiff/hard cohesive soil (clay, clayey silt), coarse granular, till', active: [5, 8],  none: [1, 2, 4] },
  'soft-cohesive':  { label: 'Soft/firm cohesive soil, fine granular (sand, silt), fill',         active: [8, 15], none: [2, 5, 7] }
};

// MNR (2001) — design minimum factor of safety by land use.
const FS_MNR_LAND_USE = {
  A: { label: 'A — Passive (bush, farm field, no buildings near slope)', range: [1.10, 1.10] },
  B: { label: 'B — Light (parks, pools, sheds, non-habitable structures)', range: [1.20, 1.30] },
  C: { label: 'C — Active (habitable or occupied structures: residential, commercial, industrial)', range: [1.30, 1.50] },
  D: { label: 'D — Infrastructure and public use (hospitals, schools, bridges, utilities)', range: [1.40, 1.50] }
};

const EROSION_ACCESS_ALLOWANCE_M = 6;
const STABLE_SLOPE_DEFAULT_H_PER_V = 3;

/** Map the app's soil classes to the MNR toe-erosion material groups. */
function materialMNR(soloChave) {
  return ({
    'rocha-alterada': 'soft-rock',
    'argila-rija': 'stiff-cohesive',
    'aterro-compactado': 'stiff-cohesive',
    'areia-compacta': 'stiff-cohesive',
    'solo-residual': 'stiff-cohesive',
    'argila-mole': 'soft-cohesive',
    'areia-fofa': 'soft-cohesive',
    'silte': 'soft-cohesive',
    'aterro-lancado': 'soft-cohesive'
  })[soloChave] || 'soft-cohesive';
}

function toeErosionAllowance({ material, activeErosion, bankfullWidth_m, riverDistanceToToe_m }) {
  const t = TOE_EROSION_MNR[material] || TOE_EROSION_MNR['soft-cohesive'];
  if (riverDistanceToToe_m != null && riverDistanceToToe_m > 15) {
    return { value: 0, basis: 'Watercourse more than 15 m from the slope toe: MNR toe erosion table does not apply (confirm with the conservation authority).' };
  }
  if (activeErosion) {
    return { value: t.active[1], basis: `${t.label}; evidence of active erosion: MNR range ${t.active[0]}–${t.active[1]} m (upper bound adopted).` };
  }
  const w = bankfullWidth_m == null ? 10 : bankfullWidth_m;
  const i = w < 5 ? 0 : w <= 30 ? 1 : 2;
  return { value: t.none[i], basis: `${t.label}; no active erosion; bankfull width ${w} m → ${t.none[i]} m.` };
}

function simpleSlopeModel(H, inclH, solo, camadas, aguaPresente, zw, q) {
  const ext = 3 * H + 10;
  const { perfil, L } = ESTc.perfilTalude(H, [{ inclH, altura: H }], ext, ext);
  const cota = aguaPresente ? H - (zw == null ? H * 0.5 : Math.max(Math.min(zw, H), 0)) : null;
  return {
    modelo: {
      perfil,
      camadas: camadas && camadas.length ? camadas : [{ cotaBase: -Infinity, solo }],
      freatica: aguaPresente ? [[-2 * ext, 0], [0, 0], [0.001, Math.max(cota, 0)], [4 * ext, Math.max(cota, 0)]] : null,
      sobrecargas: q ? [{ x1: L, x2: L + ext, q }] : []
    },
    L
  };
}

function analyse(H, inclH, p, kh = 0, rapido = false) {
  const { modelo, L } = simpleSlopeModel(H, inclH, p.solo, p.camadas, p.aguaPresente, p.zw, p.q);
  const r = ESTc.buscarCirculoCritico(modelo, { ...ESTc.regiaoPadrao(H, L), profundidadeMinima: Math.min(0.5, 0.1 * H), kh, ...(rapido ? { nCentros: 8, nRaios: 8 } : {}) });
  return { r, modelo };
}

/** Flattest-needed inclination (H:V) that reaches fsTarget, by bisection between 0.5 and 6. */
function stableInclination(H, p, fsTarget) {
  const fs = (x, rapido = true) => { const a = analyse(H, x, p, 0, rapido).r; return a ? a.fsMinimo : 0; };
  let lo = 0.5, hi = 6;
  if (fs(hi) < fsTarget) return { inclH: null, note: `FS ${fsTarget} not reached even at 6H:1V with the adopted parameters.` };
  if (fs(lo) >= fsTarget) return { inclH: lo };
  for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; if (fs(m) >= fsTarget) hi = m; else lo = m; }
  // Confirma com a busca completa e abate em passos de 0,1 se necessário.
  let x = Math.ceil(hi * 10) / 10;
  while (x < 6 && fs(x, false) < fsTarget) x = Math.round((x + 0.1) * 10) / 10;
  return { inclH: x };
}

function scenarioOut(nome, res, fsReq, modelo) {
  const r = res || {};
  return {
    name: nome,
    fsBishop: r.fsBishop ?? null, fsSpencer: r.fsSpencer ?? null, fsMin: r.fsMinimo ?? null,
    required: fsReq, meets: r.fsMinimo == null ? null : r.fsMinimo >= fsReq,
    circle: r.circulo || null,
    svg: res ? ESTc.desenharCenario({ nome, ...r, fsRequerido: fsReq, modelo }) : ''
  };
}

/**
 * Ontario assessment for a confined valley slope.
 * p: { H, betaExisting (°), solo, soloChave, camadas, aguaPresente, zw, q,
 *      landUse ('A'..'D'), fsTarget, activeErosion, bankfullWidth_m,
 *      riverDistanceToToe_m, toeErosionOverride_m }
 */
function assessOntario(p) {
  const H = p.H;
  const landUse = FS_MNR_LAND_USE[p.landUse] ? p.landUse : 'C';
  const fsTarget = p.fsTarget || 1.5;
  const betaEx = p.betaExisting > 0 ? p.betaExisting : null;
  const existingInclH = betaEx ? 1 / Math.tan(betaEx * Math.PI / 180) : null;

  const existing = betaEx ? analyse(H, existingInclH, p) : null;
  const tea = p.toeErosionOverride_m != null
    ? { value: p.toeErosionOverride_m, basis: 'Value entered by the user (study or conservation authority direction).' }
    : toeErosionAllowance({ material: materialMNR(p.soloChave), activeErosion: !!p.activeErosion, bankfullWidth_m: p.bankfullWidth_m, riverDistanceToToe_m: p.riverDistanceToToe_m });

  const geo = stableInclination(H, p, fsTarget);
  const crestFromToe = existingInclH != null ? existingInclH * H : null;
  const line = inclH => {
    if (inclH == null) return null;
    const ltstosFromToe = tea.value + inclH * H;
    const setback = crestFromToe != null ? Math.max(ltstosFromToe - crestFromToe, 0) : null;
    return {
      stableSlope_HperV: inclH,
      ltstosFromToe_m: +ltstosFromToe.toFixed(1),
      ltstosBehindExistingCrest_m: setback == null ? null : +setback.toFixed(1),
      erosionHazardLimitBehindExistingCrest_m: setback == null ? null : +(setback + EROSION_ACCESS_ALLOWANCE_M).toFixed(1)
    };
  };

  const r2 = x => Math.round(x * 100) / 100;
  const out = {
    jurisdiction: 'Ontario',
    framework: 'MNR Understanding Natural Hazards (2001); Technical Guide — River & Stream Systems: Erosion Hazard Limit (2002); Conservation Authorities Act s.28 regulations',
    landUse: { code: landUse, ...FS_MNR_LAND_USE[landUse] },
    fsTarget,
    toeErosionAllowance_m: tea.value,
    toeErosionBasis: tea.basis,
    erosionAccessAllowance_m: EROSION_ACCESS_ALLOWANCE_M,
    existingSlope: betaEx ? { angle_deg: betaEx, inclination_HperV: r2(existingInclH), ...scenarioOut('Existing slope', existing.r, fsTarget, existing.modelo) } : null,
    defaultLine: line(STABLE_SLOPE_DEFAULT_H_PER_V),
    geotechnicalLine: geo.inclH != null ? line(geo.inclH) : null,
    geotechnicalNote: geo.note || `Flattest inclination needed for FS ≥ ${fsTarget}: ${geo.inclH}H:1V (Bishop/Spencer search, adopted parameters).`,
    notes: [
      'The 3H:1V stable slope allowance is the MNR minimum unless a valid geotechnical study supports a different stable slope. Conservation authorities may apply stricter local policies.',
      'Toe erosion allowance per the MNR (2002) minimum table; a fluvial geomorphology study or 100× the average annual recession rate may replace it.',
      'Soil parameters are reference values. A P.Eng. must confirm stratigraphy and groundwater with boreholes and monitoring wells before the report is filed.'
    ]
  };
  out.sectionSvg = drawOntario(H, out, existingInclH);
  return out;
}

/**
 * British Columbia assessment (EGBC landslide assessment guideline).
 * p: { H, betaExisting, betaProposed, solo, camadas, aguaPresente, zw, q,
 *      pga_g (2% in 50 yr, NBC 2020), khFraction (default 0.5),
 *      fsStatic (default 1.5), fsSeismic (default 1.0) }
 */
function assessBC(p) {
  const H = p.H;
  const fsStatic = p.fsStatic || 1.5, fsSeismic = p.fsSeismic || 1.0;
  const khFraction = p.khFraction == null ? 0.5 : p.khFraction;
  const kh = p.pga_g ? +(khFraction * p.pga_g).toFixed(3) : 0;
  const scen = [];
  const run = (label, beta) => {
    if (!(beta > 0)) return;
    const inclH = 1 / Math.tan(beta * Math.PI / 180);
    const st = analyse(H, inclH, p);
    scen.push(scenarioOut(`${label} — static`, st.r, fsStatic, st.modelo));
    if (kh > 0) {
      const sz = analyse(H, inclH, p, kh);
      scen.push(scenarioOut(`${label} — pseudo-static (kh = ${kh})`, sz.r, fsSeismic, sz.modelo));
    }
  };
  run('Existing slope', p.betaExisting);
  run('Proposed slope', p.betaProposed);
  return {
    jurisdiction: 'British Columbia',
    framework: 'EGBC Professional Practice Guidelines — Landslide Assessments in British Columbia (current version); Community Charter s.56 / Local Government Act s.524; NBC 2020 seismic hazard',
    criteria: { fsStatic, fsSeismic, khFraction, pga_g: p.pga_g || null, kh },
    scenarios: scen,
    assuranceStatement: [
      'Landslide Assessment Assurance Statement (EGBC guideline appendix) to be completed, signed, sealed and dated by the Qualified Professional.',
      'State whether the land may be used safely for the use intended, and under which conditions (covenant, setbacks, drainage, monitoring).',
      'Reference the approving authority\'s landslide safety criteria (annual probability or factor of safety) and how they were met.'
    ],
    notes: [
      'FS 1.5 static and 1.0 pseudo-static (kh = 0.5·PGA, 2% in 50 years) are commonly used screening values; the approving authority sets the binding criteria.',
      kh > 0 ? 'Pseudo-static FS below 1.0 calls for a displacement analysis (e.g. Newmark) rather than rejection outright.' : 'Enter the site PGA (2% in 50 years, NBC 2020 seismic hazard tool) to run the pseudo-static check.',
      'Soil parameters are reference values; confirm with site investigation.'
    ]
  };
}

function drawOntario(H, o, existingInclH) {
  const W = 760, Hp = 300, pad = 40;
  const crest = existingInclH != null ? existingInclH * H : 3 * H;
  const lines = [o.defaultLine, o.geotechnicalLine].filter(Boolean);
  const xMaxWorld = Math.max(crest, ...lines.map(l => l.ltstosFromToe_m)) + EROSION_ACCESS_ALLOWANCE_M + 6;
  const xMinWorld = -Math.max(o.toeErosionAllowance_m, 0) - 6;
  const esc = Math.min((W - 2 * pad) / (xMaxWorld - xMinWorld), (Hp - 2 * pad - 30) / (H * 1.2));
  const X = x => pad + (x - xMinWorld) * esc, Y = y => Hp - pad - y * esc;
  const f = v => Math.round(v * 10) / 10;
  const t = (x, y, s, c = '#12232b', a = 'middle') => `<text x="${f(x)}" y="${f(y)}" font-family="Segoe UI, Arial, sans-serif" font-size="11" fill="${c}" text-anchor="${a}">${s}</text>`;
  let g = `<polygon points="${[[xMinWorld, -0.15 * H], [xMinWorld, 0], [0, 0], [crest, H], [xMaxWorld, H], [xMaxWorld, -0.15 * H]].map(p => f(X(p[0])) + ',' + f(Y(p[1]))).join(' ')}" fill="#e9e2d2" stroke="#12232b" stroke-width="1.5"/>`;
  g += `<line x1="${f(X(xMinWorld))}" y1="${f(Y(0.02))}" x2="${f(X(-0.3))}" y2="${f(Y(0.02))}" stroke="#2b7fb8" stroke-width="3"/>` + t(X(xMinWorld + 2), Y(0) + 14, 'watercourse', '#2b7fb8', 'start');
  const toeE = -0 + o.toeErosionAllowance_m;
  if (o.toeErosionAllowance_m > 0) g += `<line x1="${f(X(0))}" y1="${f(Y(-0.08 * H))}" x2="${f(X(toeE))}" y2="${f(Y(-0.08 * H))}" stroke="#c0392b" stroke-width="1.2"/>` + t(X(toeE / 2), Y(-0.08 * H) + 13, `toe erosion ${o.toeErosionAllowance_m} m`, '#c0392b');
  lines.forEach((l, i) => {
    const col = i === 0 ? '#7a5c00' : '#4a7c3f';
    g += `<line x1="${f(X(toeE))}" y1="${f(Y(0))}" x2="${f(X(l.ltstosFromToe_m))}" y2="${f(Y(H))}" stroke="${col}" stroke-width="1.6" stroke-dasharray="6,3"/>`;
    g += `<line x1="${f(X(l.ltstosFromToe_m))}" y1="${f(Y(H))}" x2="${f(X(l.ltstosFromToe_m))}" y2="${f(Y(H) - 30 - 14 * i)}" stroke="${col}" stroke-width="1.2"/>` + t(X(l.ltstosFromToe_m), Y(H) - 34 - 14 * i, `LTSTOS (${l.stableSlope_HperV}H:1V)`, col);
    const ehl = l.ltstosFromToe_m + EROSION_ACCESS_ALLOWANCE_M;
    g += `<line x1="${f(X(ehl))}" y1="${f(Y(H))}" x2="${f(X(ehl))}" y2="${f(Y(H) - 22 - 14 * i)}" stroke="${col}" stroke-width="2.2"/>`;
  });
  g += t(X(crest), Y(H) + 14, 'existing top of slope');
  g += `<text x="${pad}" y="20" font-family="Segoe UI, Arial, sans-serif" font-size="13" font-weight="600" fill="#12232b">Erosion hazard limit — LTSTOS + ${EROSION_ACCESS_ALLOWANCE_M} m erosion access allowance (thick line)</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${Hp}" width="100%" style="max-width:${W}px;background:#fff">${g}</svg>`;
}

const __api = { assessOntario, assessBC, toeErosionAllowance, materialMNR, stableInclination, TOE_EROSION_MNR, FS_MNR_LAND_USE, EROSION_ACCESS_ALLOWANCE_M };
if (typeof module !== 'undefined' && module.exports) module.exports = __api;
if (typeof window !== 'undefined') window.CAN = __api;
