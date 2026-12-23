/**
 * Desenhos técnicos (SVG) do projeto de contenção, gerados a partir da
 * geometria numérica (lib/geometria.js) e dos dados de cálculo:
 *   - corte cotado da solução;
 *   - planta de situação com a drenagem desenhada;
 *   - detalhes construtivos;
 *   - detalhe de armação (soluções em concreto armado);
 *   - detalhes das estruturas de drenagem.
 *
 * As pranchas usam fundo branco e traços escuros (como papel), legíveis em
 * tema claro/escuro e adequados à impressão. Notas de materiais e orientações
 * ao construtor são inseridas na própria prancha.
 */

'use strict';

// ------------------------ utilidades de desenho ----------------------------
const TINTA = '#12232b', CONCRETO = '#c9d3d6', SOLO = '#e9e2d2', AGUA = '#2b7fb8', ACO = '#c0392b', VEG = '#4a7c3f';
const FONTE = 'font-family="Segoe UI, Arial, sans-serif"';

function n(v) { return Math.round(v * 100) / 100; }
function line(x1, y1, x2, y2, cor, w, tracejado) {
  return `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${cor || TINTA}" stroke-width="${w || 1.2}"${tracejado ? ` stroke-dasharray="${tracejado}"` : ''}/>`;
}
function rect(x, y, w, h, fill, stroke, sw) {
  return `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill || 'none'}" stroke="${stroke || TINTA}" stroke-width="${sw || 1.2}"/>`;
}
function poly(pts, fill, stroke, sw) {
  return `<polygon points="${pts.map(p => n(p[0]) + ',' + n(p[1])).join(' ')}" fill="${fill || 'none'}" stroke="${stroke || TINTA}" stroke-width="${sw || 1.2}"/>`;
}
function polyline(pts, cor, w, tracejado) {
  return `<polyline points="${pts.map(p => n(p[0]) + ',' + n(p[1])).join(' ')}" fill="none" stroke="${cor || TINTA}" stroke-width="${w || 1.2}"${tracejado ? ` stroke-dasharray="${tracejado}"` : ''}/>`;
}
function txt(x, y, s, size, cor, anchor, italic) {
  return `<text x="${n(x)}" y="${n(y)}" ${FONTE} font-size="${size || 12}" fill="${cor || TINTA}" text-anchor="${anchor || 'start'}"${italic ? ' font-style="italic"' : ''}>${esc(s)}</text>`;
}
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

// Cota horizontal (linha de dimensão com setas) e rótulo
function cotaH(x1, x2, y, label) {
  const t = 4;
  return line(x1, y, x2, y, TINTA, 0.8) +
    line(x1, y - t, x1, y + t, TINTA, 0.8) + line(x2, y - t, x2, y + t, TINTA, 0.8) +
    txt((x1 + x2) / 2, y - 4, label, 11, TINTA, 'middle');
}
function cotaV(y1, y2, x, label) {
  const t = 4;
  return line(x, y1, x, y2, TINTA, 0.8) +
    line(x - t, y1, x + t, y1, TINTA, 0.8) + line(x - t, y2, x + t, y2, TINTA, 0.8) +
    `<text x="${n(x - 6)}" y="${n((y1 + y2) / 2)}" ${FONTE} font-size="11" fill="${TINTA}" text-anchor="middle" transform="rotate(-90 ${n(x - 6)} ${n((y1 + y2) / 2)})">${esc(label)}</text>`;
}

function defs() {
  return `<defs>
    <pattern id="hSolo" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="10" stroke="#b9ad8e" stroke-width="0.7"/></pattern>
    <pattern id="hConc" width="7" height="7" patternUnits="userSpaceOnUse">
      <circle cx="1.5" cy="1.5" r="0.7" fill="#8a9aa0"/></pattern>
    <marker id="seta" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
      <path d="M0,0 L6,3 L0,6" fill="none" stroke="${ACO}" stroke-width="1"/></marker>
  </defs>`;
}

// Bloco/carimbo e moldura da prancha
function wrap(w, h, inner, titulo, subtitulo) {
  return `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" width="100%" style="max-width:${w}px;height:auto;background:#fff;border:1px solid #cfd8d8;border-radius:6px">
    ${defs()}
    <rect x="6" y="6" width="${w - 12}" height="${h - 12}" fill="none" stroke="${TINTA}" stroke-width="1.4"/>
    <text x="18" y="26" ${FONTE} font-size="14" font-weight="700" fill="${TINTA}">${esc(titulo)}</text>
    ${subtitulo ? txt(18, 42, subtitulo, 11, '#5a6a70') : ''}
    ${inner}
    <text x="${w - 14}" y="${h - 14}" ${FONTE} font-size="9" fill="#8a9aa0" text-anchor="end">Contenção de Encostas NBR — desenho esquemático (sem escala)</text>
  </svg>`;
}

// Bloco de notas dentro da prancha
function notas(x, y, titulo, linhas, largura) {
  let s = txt(x, y, titulo, 12, TINTA);
  let yy = y + 16;
  const maxc = Math.floor((largura || 220) / 6);
  linhas.forEach((l, i) => {
    const wrapped = quebrar('• ' + l, maxc);
    wrapped.forEach(w => { s += txt(x, yy, w, 10.5, '#33434a'); yy += 13; });
    yy += 2;
  });
  return s;
}
function quebrar(s, maxc) {
  const palavras = s.split(' '); const linhas = []; let atual = '';
  for (const p of palavras) {
    if ((atual + ' ' + p).trim().length > maxc) { if (atual) linhas.push(atual); atual = p; }
    else atual = (atual + ' ' + p).trim();
  }
  if (atual) linhas.push(atual);
  return linhas;
}

// ------------------------ CORTE por solução --------------------------------
function corte(chave, dims, dc) {
  const W = 900, Hpx = 520;
  const areaX = 60, areaW = 500, areaY = 70, areaH = 380;
  const H = dc.H;
  const notasX = 600;

  // define largura "mundo" da seção conforme a solução
  let larguraMundo = 3, alturaMundo = H * 1.35 + 1;
  if (dims.base) larguraMundo = Math.max(dims.base * 1.8, 3);
  if (chave === 'solo-grampeado' || chave === 'cortina-atirantada') larguraMundo = Math.max((dims.Lgrampo || dims.bulbo || 6) * 1.2, H);
  if (chave === 'retaludamento') larguraMundo = (dims.inclH * H) + 4;
  const escala = Math.min(areaW / larguraMundo, areaH / alturaMundo);
  const x0 = areaX + 30, yBase = areaY + areaH - 30; // origem: pé da contenção
  const MX = v => x0 + v * escala;
  const MY = v => yBase - v * escala;

  let g = '';
  const linhaTerreno = () => line(areaX, yBase, areaX + areaW, yBase, TINTA, 1.5);
  let notaMat = [], notaOri = [];

  if (chave === 'muro-flexao') {
    const B = dims.base, et = dims.espHasteTopo, eb = dims.espHasteBase, es = dims.espSapata, ponta = dims.ponta, emb = dims.embutimento;
    // solo retido (tardoz) hachurado
    g += poly([[MX(ponta + eb), MY(0)], [MX(B + 1.2), MY(0)], [MX(B + 1.2), MY(H)], [MX(ponta + eb), MY(H)]], 'url(#hSolo)', 'none');
    // sapata
    g += rect(MX(0), MY(0), B * escala, es * escala, 'url(#hConc)', TINTA, 1.4);
    // haste (trapézio)
    g += poly([[MX(ponta), MY(es)], [MX(ponta + eb), MY(es)], [MX(ponta + et), MY(H)], [MX(ponta), MY(H)]], 'url(#hConc)', TINTA, 1.4);
    // dente de cisalhamento
    g += rect(MX(ponta), MY(0) , (eb) * escala, dims.dente * escala, 'url(#hConc)', TINTA, 1.2);
    // embutimento (linha do terreno na frente)
    g += line(areaX, MY(0), MX(0), MY(0), TINTA, 1.5) + line(MX(B), MY(0), areaX + areaW, MY(-emb), TINTA, 1.5, '3,2');
    g += line(MX(-0.2), MY(-emb), MX(B + 0.2), MY(-emb), TINTA, 1, '3,2');
    // dreno de tardoz + barbacãs
    g += line(MX(ponta + eb), MY(0.1), MX(ponta + et), MY(H - 0.1), '#3a8f5a', 2, '4,3');
    for (let hb = 0.6; hb < H; hb += 1.0) g += `<circle cx="${n(MX(ponta + (et + eb) / 2))}" cy="${n(MY(hb))}" r="3" fill="none" stroke="${AGUA}" stroke-width="1.2"/>`;
    // nível d'água
    if (dc.aguaPresente && dc.zw != null) g += line(MX(ponta + eb), MY(H - dc.zw), MX(B + 1.2), MY(H - dc.zw), AGUA, 1.2, '6,3') + txt(MX(B + 1.2) + 2, MY(H - dc.zw), 'N.A.', 10, AGUA);
    // cotas
    g += cotaV(MY(H), MY(0), MX(-0.5), 'H = ' + H + ' m');
    g += cotaH(MX(0), MX(B), MY(0) + 40, 'B = ' + B + ' m');
    g += cotaH(MX(0), MX(ponta), MY(0) + 22, 'ponta ' + ponta + ' m');
    g += cotaV(MY(es), MY(0), MX(B) + 18, 'sapata ' + es + ' m');
    notaMat = ['Concreto fck ≥ 30 MPa (CAA II); cobrimento 4,5 cm face solo.', 'Aço CA-50. Ver prancha de armação.', 'Dreno de tardoz em geocomposto; barbacãs Ø75–100 mm a cada 1,5×1,0 m.', 'Impermeabilização do tardoz (NBR 12190).'];
    notaOri = ['Executar sapata sobre lastro de concreto magro 5 cm.', 'Reaterro compactado em camadas de 20 cm (compactador leve junto ao muro).', 'Concretar haste após cura da sapata.'];
  } else if (chave === 'muro-gravidade-gabiao') {
    const B = dims.base, rec = dims.recuo, nc = dims.camadas, hc = dims.alturaCamada;
    g += poly([[MX(B), MY(0)], [MX(B + 1.2), MY(0)], [MX(B + 1.2), MY(H)], [MX(B - Math.max(B - rec * (nc - 1), Math.min(dims.larguraMinCamada || 1.0, B))), MY(H)]], 'url(#hSolo)', 'none');
    for (let i = 0; i < nc; i++) {
      const larg = Math.max(B - rec * i, Math.min(dims.larguraMinCamada || 1.0, B)), yb = i * hc, off = B - larg;
      g += rect(MX(off), MY(yb + hc), larg * escala, hc * escala, '#dfe6e6', TINTA, 1.2);
      // malha
      for (let k = 0.25; k < larg; k += 0.35) g += line(MX(off + k), MY(yb), MX(off + k), MY(yb + hc), '#9aa7ab', 0.5);
    }
    g += line(areaX, MY(0), areaX + areaW, MY(0), TINTA, 1.5);
    g += cotaV(MY(H), MY(0), MX(-0.5), 'H = ' + H + ' m (' + nc + ' camadas)');
    g += cotaH(MX(0), MX(B), MY(0) + 30, 'base B = ' + B + ' m');
    notaMat = ['Gabião caixa malha dupla torção, arame revestido Zn/Al (PVC se agressivo).', 'Pedra-de-mão sã D50 15–25 cm.', 'Geotêxtil não tecido ≥ 200 g/m² no tardoz (filtro).'];
    notaOri = ['Face com pedra arrumada; amarração entre caixas.', 'Recuo de ' + rec + ' m por camada.', 'Reaterro compactado simultâneo à subida.'];
  } else if (chave === 'muro-gravidade-concreto') {
    const B = dims.base, topo = dims.topo;
    g += poly([[MX(B), MY(0)], [MX(B + 1.2), MY(0)], [MX(B + 1.2), MY(H)], [MX((B + topo) / 2), MY(H)]], 'url(#hSolo)', 'none');
    g += poly([[MX(0), MY(0)], [MX(B), MY(0)], [MX((B + topo) / 2), MY(H)], [MX((B - topo) / 2), MY(H)]], 'url(#hConc)', TINTA, 1.4);
    g += line(areaX, MY(0), areaX + areaW, MY(0), TINTA, 1.5);
    for (let hb = 0.6; hb < H; hb += 1.0) g += `<circle cx="${n(MX((B) / 2 + 0.15))}" cy="${n(MY(hb))}" r="3" fill="none" stroke="${AGUA}" stroke-width="1.2"/>`;
    g += cotaV(MY(H), MY(0), MX(-0.5), 'H = ' + H + ' m');
    g += cotaH(MX(0), MX(B), MY(0) + 30, 'base ' + B + ' m');
    g += cotaH(MX((B - topo) / 2), MX((B + topo) / 2), MY(H) - 10, 'topo ' + topo + ' m');
    notaMat = ['Concreto ciclópico fck ≥ 15 MPa (30% pedra-de-mão).', 'Barbacãs Ø100 mm a cada 1,5×1,0 m com bolsão drenante.', 'Junta de dilatação a cada 10 m.'];
    notaOri = ['Fundação sobre lastro magro; conferir capacidade de carga.', 'Reaterro drenante junto ao tardoz.'];
  } else if (chave === 'solo-grampeado') {
    const L = dims.Lgrampo, nl = dims.linhas, ang = dims.inclinacaoGrausGrampo * Math.PI / 180;
    // talude escavado (face inclinada leve)
    g += poly([[MX(0), MY(0)], [MX(0.6), MY(0)], [MX(0.6 + H * 0.1), MY(H)], [MX(0), MY(H)]], 'url(#hConc)', TINTA, 1.2);
    g += poly([[MX(0.6), MY(0)], [MX(L + 1), MY(0)], [MX(L + 1), MY(H)], [MX(0.6 + H * 0.1), MY(H)]], 'url(#hSolo)', 'none');
    // grampos
    for (let i = 0; i < nl; i++) {
      const hy = H - (i + 0.5) * (H / nl);
      const xf = 0.3 + (H - hy) * 0.1;
      g += line(MX(xf), MY(hy), MX(xf + L * Math.cos(ang)), MY(hy - L * Math.sin(ang)), ACO, 2);
      g += `<circle cx="${n(MX(xf))}" cy="${n(MY(hy))}" r="3.5" fill="${ACO}"/>`;
    }
    g += line(areaX, MY(0), areaX + areaW, MY(0), TINTA, 1.5);
    g += line(areaX, MY(H), MX(0), MY(H), TINTA, 1.5) + txt(areaX, MY(H) - 4, 'crista', 10, '#5a6a70');
    g += cotaV(MY(H), MY(0), MX(-0.5), 'H = ' + H + ' m');
    g += cotaH(MX(0.5), MX(0.5 + L * Math.cos(ang)), MY(H) - 14, 'L grampo = ' + L + ' m');
    notaMat = ['Grampos CA-50 Ø20–25 mm, perfuração Ø100 mm, calda a/c ≤ 0,5.', 'Face: concreto projetado 10 cm + tela Q-138.', 'DHP Ø50 mm L ≥ 6 m; canaletas de crista e pé.'];
    notaOri = ['Execução DESCENDENTE em nichos de 1,5–2,0 m (nunca a face inteira).', 'Ensaio de arrancamento antes da produção (NBR 16920-2).', 'Malha ' + dims.malhaH + '×' + dims.malhaV + ' m, grampos a 10–15°.'];
  } else if (chave === 'cortina-atirantada') {
    const L = dims.comprimentoLivre + dims.bulbo, nl = dims.linhas, ang = dims.inclinacaoGrausTirante * Math.PI / 180, ep = dims.espParede;
    g += poly([[MX(ep), MY(0)], [MX(L + 1), MY(0)], [MX(L + 1), MY(H)], [MX(ep), MY(H)]], 'url(#hSolo)', 'none');
    g += rect(MX(0), MY(H), ep * escala, H * escala, 'url(#hConc)', TINTA, 1.4);
    for (let i = 0; i < nl; i++) {
      const hy = H - (i + 0.5) * (H / nl);
      g += line(MX(ep), MY(hy), MX(ep + dims.comprimentoLivre * Math.cos(ang)), MY(hy - dims.comprimentoLivre * Math.sin(ang)), ACO, 1.8);
      g += line(MX(ep + dims.comprimentoLivre * Math.cos(ang)), MY(hy - dims.comprimentoLivre * Math.sin(ang)), MX(ep + L * Math.cos(ang)), MY(hy - L * Math.sin(ang)), ACO, 4);
      g += `<rect x="${n(MX(0) - 4)}" y="${n(MY(hy) - 5)}" width="8" height="10" fill="${ACO}"/>`;
    }
    g += line(areaX, MY(0), areaX + areaW, MY(0), TINTA, 1.5);
    g += cotaV(MY(H), MY(0), MX(-0.5), 'H = ' + H + ' m');
    g += txt(MX(ep + dims.comprimentoLivre * Math.cos(ang)), MY(H * 0.5) - 4, 'livre', 9, ACO);
    g += txt(MX(ep + (dims.comprimentoLivre + dims.bulbo / 2) * Math.cos(ang)), MY(H * 0.5) + 12, 'bulbo', 9, ACO);
    notaMat = ['Parede de C.A. e = ' + ep + ' m, fck ≥ 30 MPa.', 'Tirantes protendidos (cordoalhas CP-190 RB) — ' + nl + ' linhas a ' + dims.espV + '×' + dims.espH + ' m.', 'Proteção anticorrosiva conforme vida útil (NBR 5629).'];
    notaOri = ['Execução DESCENDENTE em nichos alternados.', 'Ensaio de recebimento em 100% dos tirantes (NBR 5629).', 'Só descer de linha após protensão da linha superior.'];
  } else if (chave === 'solo-reforcado') {
    const L = dims.Lreforco, nc = dims.camadas, ev = dims.espV;
    g += poly([[MX(0), MY(0)], [MX(L), MY(0)], [MX(L), MY(H)], [MX(0), MY(H)]], 'url(#hSolo)', TINTA, 1);
    for (let i = 0; i <= nc; i++) g += line(MX(0), MY(i * ev), MX(L), MY(i * ev), VEG, 1.4);
    g += rect(MX(-0.2), MY(H), 0.2 * escala, H * escala, '#d7dede', TINTA, 1.2); // face
    g += line(areaX, MY(0), areaX + areaW, MY(0), TINTA, 1.5);
    g += cotaV(MY(H), MY(0), MX(-0.6), 'H = ' + H + ' m');
    g += cotaH(MX(0), MX(L), MY(0) + 26, 'reforços L = ' + L + ' m');
    notaMat = ['Geogrelhas de reforço (resistência de projeto com fatores de redução).', 'Aterro selecionado (preferência granular, IP < 20), ≥ 95% PN.', 'Dreno de base e de tardoz.'];
    notaOri = ['Espaçamento vertical dos reforços ' + ev + ' m.', 'Camadas ≤ 30 cm; controle de compactação por camada (NBR 16920-1).'];
  } else if (chave === 'retaludamento') {
    const iH = dims.inclH, nb = dims.numeroBancos, hb = H / nb, berma = dims.larguraBerma;
    let xx = 0, yy = 0; const pts = [[MX(0), MY(0)]];
    for (let i = 0; i < nb; i++) { xx += iH * hb; yy += hb; pts.push([MX(xx), MY(yy)]); xx += berma; pts.push([MX(xx), MY(yy)]); }
    pts.push([MX(xx), MY(0)]);
    g += poly(pts.concat([[MX(0), MY(0)]]), 'url(#hSolo)', TINTA, 1.4);
    g += polyline(pts, VEG, 2.5);
    // canaletas nas bermas
    let cx = 0, cy = 0;
    for (let i = 0; i < nb; i++) { cx += iH * hb; cy += hb; g += `<circle cx="${n(MX(cx + 0.2))}" cy="${n(MY(cy))}" r="3" fill="none" stroke="${AGUA}" stroke-width="1.4"/>`; cx += berma; }
    g += cotaV(MY(H), MY(0), MX(-0.5), 'H = ' + H + ' m');
    g += txt(MX(iH * hb / 2), MY(hb / 2), '1V:' + iH + 'H', 11, TINTA, 'middle');
    notaMat = ['Proteção superficial: hidrossemeadura / biomanta.', 'Canaletas de crista, berma e pé + escadas d\'água.'];
    notaOri = ['Inclinação 1V:' + iH + 'H; bermas de ' + berma + ' m a cada ' + n(hb) + ' m.', 'Executar canaletas logo após cada banqueta.', 'Vegetar em até 15 dias após exposição.'];
  } else if (chave === 'crib-wall-vegetado') {
    const B = dims.largura;
    g += poly([[MX(B), MY(0)], [MX(B + 1), MY(0)], [MX(B + 1), MY(H)], [MX(B * 0.6), MY(H)]], 'url(#hSolo)', 'none');
    const nc = Math.max(2, Math.round(H));
    for (let i = 0; i < nc; i++) { const yb = i * (H / nc), off = (i * (H / nc)) * dims.inclinacaoFace; g += rect(MX(off), MY(yb + H / nc), (B) * escala, (H / nc) * escala, '#dfe6e6', TINTA, 1); }
    g += line(areaX, MY(0), areaX + areaW, MY(0), TINTA, 1.5);
    g += cotaV(MY(H), MY(0), MX(-0.5), 'H = ' + H + ' m');
    notaMat = ['Peças pré-moldadas de concreto fck ≥ 25 MPa, intertravadas.', 'Enchimento granular; solo vegetal na face.', 'Geotêxtil de transição no tardoz.'];
    notaOri = ['Fundação nivelada em brita/concreto magro.', 'Face vegetada; irrigação inicial.'];
  } else {
    g += linhaTerreno() + txt(MX(0), MY(H) - 10, 'Solução: ' + (dc.chave || ''), 12);
  }

  const inner = g +
    notas(notasX, 90, 'NOTAS — MATERIAIS', notaMat.length ? notaMat : ['—'], 280) +
    notas(notasX, 90 + 18 + notaMatAltura(notaMat), 'ORIENTAÇÕES AO CONSTRUTOR', notaOri.length ? notaOri : ['—'], 280);
  return wrap(W, Hpx, inner, 'CORTE TRANSVERSAL — ' + tituloSolucao(chave), 'Dimensões em metros — desenho esquemático (não substitui projeto executivo)');
}
function notaMatAltura(arr) { let h = 0; arr.forEach(l => { h += Math.ceil(('• ' + l).length / 46) * 13 + 2; }); return h + 6; }

// ------------------------ PLANTA DE SITUAÇÃO + DRENAGEM ---------------------
function plantaSituacao(chave, dims, dc) {
  const W = 900, Hpx = 520;
  const ext = dc.extensao_m;
  const x0 = 70, x1 = 640, yMuro = 300;
  const esc = (x1 - x0) / Math.max(ext, 1);
  const espMuro = Math.max((dims.base || 1) * esc * 0.5, 8);
  let g = '';
  // projeto/edificação no topo (montante)
  g += rect(x0 + 40, 90, x1 - x0 - 80, 60, '#eef3f0', '#8aa', 1);
  g += txt((x0 + x1) / 2, 124, 'ÁREA DO PROJETO / EDIFICAÇÃO (montante)', 12, '#5a6a70', 'middle');
  // canaleta de crista (a montante do muro)
  g += line(x0, yMuro - 46, x1, yMuro - 46, AGUA, 2, '7,4') + txt(x1 + 6, yMuro - 46, 'canaleta de crista', 10, AGUA);
  // muro (linha dupla) ao longo da extensão
  g += rect(x0, yMuro, x1 - x0, espMuro, 'url(#hConc)', TINTA, 1.6);
  g += txt((x0 + x1) / 2, yMuro - 6, 'EIXO DA CONTENÇÃO — ' + tituloSolucao(chave), 12, TINTA, 'middle');
  // talude/terreno a jusante
  g += txt((x0 + x1) / 2, yMuro + espMuro + 60, 'TALUDE / TERRENO A JUSANTE', 12, '#5a6a70', 'middle');
  // canaleta de pé (a jusante)
  g += line(x0, yMuro + espMuro + 30, x1, yMuro + espMuro + 30, AGUA, 2, '7,4') + txt(x1 + 6, yMuro + espMuro + 30, 'canaleta de pé', 10, AGUA);
  // escadas d'água (descidas) ligando crista→pé
  const nEsc = Math.max(2, Math.ceil(ext / 25));
  for (let i = 1; i < nEsc; i++) {
    const xe = x0 + (x1 - x0) * i / nEsc;
    g += line(xe, yMuro - 46, xe, yMuro + espMuro + 30, AGUA, 1.6);
    if (i === 1) g += txt(xe + 5, yMuro - 52, "escadas d'água", 9, AGUA);
  }
  // barbacãs / DHP ao longo da face
  const nB = Math.max(3, Math.ceil(ext / 3));
  for (let i = 0; i <= nB; i++) { const xb = x0 + (x1 - x0) * i / nB; g += `<circle cx="${n(xb)}" cy="${n(yMuro + espMuro)}" r="2.4" fill="${AGUA}"/>`; }
  g += txt(x0, yMuro + espMuro + 14, 'barbacãs / drenos de face', 9, AGUA);
  if (dc.aguaPresente) { for (let i = 1; i < nB; i += 2) { const xb = x0 + (x1 - x0) * i / nB; g += line(xb, yMuro + espMuro, xb, yMuro + espMuro + 18, AGUA, 1.4, '3,2'); } g += txt(x1 + 6, yMuro + espMuro + 46, '+ DHP (água)', 9, AGUA); }
  // cota de extensão + norte
  g += cotaH(x0, x1, yMuro + espMuro + 90, 'Extensão da contenção = ' + ext + ' m');
  g += `<g transform="translate(${W - 60},110)"><line x1="0" y1="20" x2="0" y2="-14" stroke="${TINTA}" stroke-width="1.4"/><path d="M0,-18 l5,10 l-10,0 z" fill="${TINTA}"/><text x="0" y="34" ${FONTE} font-size="11" fill="${TINTA}" text-anchor="middle">N</text></g>`;
  // legenda drenagem
  g += notas(70, yMuro + espMuro + 110, 'DRENAGEM (NBR 11682) — em azul', [
    'Canaleta de crista a ≥ 1,5 m da borda; canaleta de pé com lançamento seguro.',
    'Escadas d\'água (dissipadores) a cada ~' + Math.round(ext / nEsc) + ' m.',
    'Barbacãs Ø75–100 mm em malha 1,5×1,0 m; dreno de tardoz contínuo.' + (dc.aguaPresente ? ' DHP Ø50 mm L≥6 m.' : '')
  ], 760);
  return wrap(W, Hpx, g, 'PLANTA DE SITUAÇÃO COM DRENAGEM', 'Vista superior — sistema de drenagem superficial e profunda');
}

// ------------------------ ARMAÇÃO (concreto armado) ------------------------
function armacao(chave, dims, dc, est) {
  if (!(chave === 'muro-flexao' || chave === 'cortina-atirantada')) return null;
  const W = 900, Hpx = 520, areaX = 70, areaY = 80, areaH = 360;
  const H = dc.H, B = dims.base || (dims.espParede + 1);
  const escala = Math.min(360 / Math.max(B, 2), areaH / (H * 1.2));
  const x0 = areaX + 60, yBase = areaY + areaH - 20;
  const MX = v => x0 + v * escala, MY = v => yBase - v * escala;
  const det = (est && est.memoria || []).find(m => m.descricao.includes('Detalhamento'));
  const detTxt = det ? det.resultado : 'Ø16 c/ 15 cm';
  let g = '';
  if (chave === 'muro-flexao') {
    const et = dims.espHasteTopo, eb = dims.espHasteBase, es = dims.espSapata, ponta = dims.ponta, cob = 0.045;
    g += poly([[MX(ponta), MY(es)], [MX(ponta + eb), MY(es)], [MX(ponta + et), MY(H)], [MX(ponta), MY(H)]], 'none', TINTA, 1.4);
    g += rect(MX(0), MY(0), B * escala, es * escala, 'none', TINTA, 1.4);
    // armadura principal (tardoz) vermelha
    g += line(MX(ponta + eb - cob), MY(es), MX(ponta + et - cob), MY(H), ACO, 2.2);
    // gancho no topo e ancoragem na sapata
    g += line(MX(ponta + et - cob), MY(H), MX(ponta + et - cob - 0.15), MY(H), ACO, 2.2);
    g += line(MX(ponta + eb - cob), MY(es), MX(ponta + eb - cob), MY(cob), ACO, 2.2) + line(MX(ponta + eb - cob), MY(cob), MX(B - cob), MY(cob), ACO, 2.2);
    // armadura de distribuição (pontos)
    for (let hy = 0.3; hy < H; hy += 0.6) g += `<circle cx="${n(MX(ponta + eb - cob) - 3)}" cy="${n(MY(hy))}" r="2" fill="${ACO}"/>`;
    // armadura da sapata (inferior)
    g += line(MX(cob), MY(cob), MX(B - cob), MY(cob), ACO, 2.2);
    // chamadas
    g += line(MX(ponta + et), MY(H * 0.7), MX(B + 0.8), MY(H * 0.7), ACO, 0.8) + txt(MX(B + 0.8) + 3, MY(H * 0.7), 'Armadura principal: ' + detTxt, 11, ACO);
    g += line(MX(B / 2), MY(0), MX(B / 2), MY(-0.6), ACO, 0.8) + txt(MX(B / 2), MY(-0.6) + 12, 'Armadura da sapata: ' + detTxt, 10, ACO, 'middle');
    g += cotaV(MY(H), MY(0), MX(-0.5), 'H = ' + H + ' m');
  } else {
    const ep = dims.espParede, cob = 0.045;
    g += rect(MX(0), MY(H), ep * escala + 40, H * escala, 'none', TINTA, 1.4);
    g += line(MX(0.02), MY(H) + 6, MX(0.02), MY(0), ACO, 2.2);
    for (let i = 0; i < dims.linhas; i++) { const hy = H - (i + 0.5) * (H / dims.linhas); g += `<rect x="${n(MX(0) - 6)}" y="${n(MY(hy) - 6)}" width="12" height="12" fill="none" stroke="${ACO}" stroke-width="1.6"/>` + txt(MX(0) + 20, MY(hy) + 4, 'placa/bloco de ancoragem do tirante', 9, ACO); }
    g += txt(MX(0), MY(H) - 8, 'Malha dupla face — ' + detTxt, 11, ACO);
    g += cotaV(MY(H), MY(0), MX(-0.5), 'H = ' + H + ' m');
  }
  g += notas(640, 100, 'ARMAÇÃO — NOTAS', [
    'Aço CA-50; concreto fck ≥ 30 MPa.',
    'Cobrimento nominal 4,5 cm (face em contato com o solo).',
    'Bitolas/espaçamentos conforme memória de cálculo (NBR 6118:2023).',
    'Traspasses e ancoragens conforme NBR 6118. Armadura de pele e distribuição Ø10 c/20.'
  ], 250);
  return wrap(W, Hpx, g, 'DETALHE DE ARMAÇÃO — ' + tituloSolucao(chave), 'Forma e armação prevista para execução (esquemático)');
}

// ------------------------ DETALHES DE DRENAGEM -----------------------------
function detalheDrenagem(dc) {
  const W = 900, Hpx = 470;
  let g = '';
  // Detalhe 1: canaleta trapezoidal
  const cx = 150, cy = 180;
  g += txt(cx, 90, 'DETALHE 1 — CANALETA', 11, TINTA, 'middle');
  g += poly([[cx - 60, cy], [cx - 30, cy + 55], [cx + 30, cy + 55], [cx + 60, cy]], 'url(#hConc)', TINTA, 1.6);
  g += poly([[cx - 45, cy + 12], [cx - 22, cy + 44], [cx + 22, cy + 44], [cx + 45, cy + 12]], '#eaf3f8', AGUA, 1.2);
  g += cotaH(cx - 60, cx + 60, cy + 78, '≈ 0,60 m'); g += cotaV(cy, cy + 55, cx + 80, '0,30 m');
  g += txt(cx, cy + 105, 'Concreto fck ≥ 20 MPa, e = 8 cm.', 10, '#33434a', 'middle');
  g += txt(cx, cy + 120, 'Declividade ≥ 0,5%.', 10, '#33434a', 'middle');

  // Detalhe 2: barbacã + dreno de tardoz
  const bx = 430, by = 150;
  g += txt(bx + 30, 90, 'DETALHE 2 — BARBACÃ + DRENO DE TARDOZ', 11, TINTA, 'middle');
  g += rect(bx, by, 30, 150, 'url(#hConc)', TINTA, 1.4);            // parede
  g += rect(bx + 30, by, 18, 150, 'none', '#3a8f5a', 1.4);          // geocomposto
  g += line(bx + 39, by, bx + 39, by + 150, '#3a8f5a', 1.4, '4,3');
  g += poly([[bx + 48, by], [bx + 120, by], [bx + 120, by + 150], [bx + 48, by + 150]], 'url(#hSolo)', 'none'); // solo
  for (let i = 20; i < 150; i += 40) { g += `<circle cx="${bx + 15}" cy="${by + i}" r="4" fill="none" stroke="${AGUA}" stroke-width="1.4"/>`; g += line(bx, by + i, bx - 14, by + i + 6, AGUA, 1.4); }
  g += txt(bx - 20, by + 170, 'Barbacã Ø75–100 mm', 10, AGUA);
  g += txt(bx + 6, by - 8, 'geocomposto', 8.5, '#3a8f5a');
  g += txt(bx + 95, by - 8, 'reaterro', 8.5, '#8a7a55');

  // Detalhe 3: DHP
  const dx = 700, dy = 150;
  g += txt(dx + 75, 90, 'DETALHE 3 — DHP', 11, TINTA, 'middle');
  g += poly([[dx, dy], [dx + 150, dy], [dx + 150, dy + 150], [dx, dy + 150]], 'url(#hSolo)', TINTA, 1);
  g += line(dx, dy + 120, dx + 140, dy + 96, AGUA, 3) + `<circle cx="${dx}" cy="${dy + 120}" r="4" fill="${AGUA}"/>`;
  g += txt(dx + 6, dy + 140, 'PVC ranhurado Ø50 mm', 9.5, AGUA);
  g += txt(dx, dy + 175, 'L ≥ 6 m; envelope em geotêxtil.', 10, '#33434a');

  g += notas(80, 345, 'NOTAS DE DRENAGEM', [
    'Toda água superficial deve ser captada e conduzida a deságue seguro (NBR 11682).',
    'Manutenção: limpeza de canaletas e barbacãs a cada 6 meses e após chuvas intensas.',
    'DHP obrigatório quando há nível d\'água no maciço.'
  ], 760);
  return wrap(W, Hpx, g, 'DETALHES DAS ESTRUTURAS DE DRENAGEM', 'Seções construtivas — sem escala');
}

// ------------------------ orquestração -------------------------------------
function tituloSolucao(chave) {
  return ({
    'muro-flexao': 'Muro de flexão (C.A.)',
    'muro-gravidade-gabiao': 'Muro de gabiões',
    'muro-gravidade-concreto': 'Muro de gravidade (concreto ciclópico)',
    'solo-grampeado': 'Solo grampeado',
    'cortina-atirantada': 'Cortina atirantada',
    'solo-reforcado': 'Solo reforçado',
    'retaludamento': 'Retaludamento',
    'crib-wall-vegetado': 'Crib wall vegetado'
  })[chave] || 'Contenção';
}

function gerarDesenhos(projeto, executivo) {
  const dc = projeto.dadosCalculo;
  if (!dc || !dc.chave) return null;
  const dims = (executivo && executivo.dimensoes) || (typeof require !== 'undefined' ? require('./geometria') : window.GEO).dimensoes(dc.chave, dc.H, dc.soloChave);
  const est = executivo && executivo.estrutural;
  const pranchas = [
    { id: 'corte', titulo: 'Corte transversal cotado', svg: corte(dc.chave, dims, dc) },
    { id: 'planta', titulo: 'Planta de situação com drenagem', svg: plantaSituacao(dc.chave, dims, dc) },
    { id: 'drenagem', titulo: 'Detalhes de drenagem', svg: detalheDrenagem(dc) }
  ];
  for (const c of (projeto.estabilidadeGlobal && projeto.estabilidadeGlobal.cenarios) || []) {
    if (c.svg) pranchas.push({ id: 'estabilidade-' + pranchas.length, titulo: 'Estabilidade global — ' + c.nome, svg: c.svg });
  }
  const arm = armacao(dc.chave, dims, dc, est);
  if (arm) pranchas.splice(1, 0, { id: 'armacao', titulo: 'Detalhe de armação', svg: arm });
  return pranchas;
}

const __api = { gerarDesenhos, corte, plantaSituacao, armacao, detalheDrenagem, tituloSolucao };
if (typeof module !== 'undefined' && module.exports) module.exports = __api;
if (typeof window !== 'undefined') window.DES = __api;
