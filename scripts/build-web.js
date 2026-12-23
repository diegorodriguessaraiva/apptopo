/**
 * Gera a versão web estática do aplicativo (100% client-side):
 *   docs/index.html  — página completa, pronta para GitHub Pages.
 *
 * Fonte única: web/app.html (interface) + lib/nbr.js (motor de engenharia,
 * injetado no marcador NBR_ENGINE). Rode `npm run build:web` após
 * alterar qualquer um dos dois.
 *
 * Uso opcional: node scripts/build-web.js --fragment <caminho>
 *   grava também o fragmento sem o invólucro <html> (usado para publicação
 *   como Artifact, que fornece o próprio esqueleto de página).
 */

'use strict';

const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..');
// Ordem importa: geometria e referências antes de executivo (que os usa).
// No navegador cada módulo se registra em window.* (NBR, GEO, REF, EXEC, DES).
const MODULOS = ['geometria.js', 'referencias.js', 'estabilidade.js', 'canada.js', 'nbr.js', 'executivo.js', 'desenhos.js'];
// Cada módulo é isolado num IIFE para não haver colisão de identificadores de
// topo (ex.: __api, r2) entre os arquivos ao concatená-los num único <script>.
// No navegador cada módulo se registra em window.* (NBR, GEO, REF, EXEC, DES).
const engine = MODULOS.map(m =>
  `// ===== lib/${m} =====\n;(function(){\n${fs.readFileSync(path.join(raiz, 'lib', m), 'utf8')}\n})();`
).join('\n');
const fragmentoBruto = fs.readFileSync(path.join(raiz, 'web', 'app.html'), 'utf8');

const MARCADOR = '/*__NBR_ENGINE__*/';
if (!fragmentoBruto.includes(MARCADOR)) {
  console.error('Marcador do motor NBR não encontrado em web/app.html');
  process.exit(1);
}
// replace com função para evitar interpretação de "$" no conteúdo do motor
const fragmento = fragmentoBruto.replace(MARCADOR, () => engine);

// --- docs/index.html (GitHub Pages) ---------------------------------------
const tituloMatch = fragmento.match(/<title>(.*?)<\/title>/);
const titulo = tituloMatch ? tituloMatch[1] : 'Contenção de Encostas NBR';
const corpoSemTitle = fragmento.replace(/<title>.*?<\/title>\s*/, '');

const pagina = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${titulo}</title>
</head>
<body>
${corpoSemTitle}
</body>
</html>
`;

fs.mkdirSync(path.join(raiz, 'docs'), { recursive: true });
fs.writeFileSync(path.join(raiz, 'docs', 'index.html'), pagina);
console.log('✓ docs/index.html gerado (%d KB)', Math.round(pagina.length / 1024));

// index.html na RAIZ: faz o GitHub Pages configurado na raiz do repositório
// servir o aplicativo em vez de renderizar o README.
fs.writeFileSync(path.join(raiz, 'index.html'), pagina);
console.log('✓ index.html (raiz) gerado — GitHub Pages na raiz abre o app');

// .nojekyll: entrega os arquivos como estão, sem processamento Jekyll
fs.writeFileSync(path.join(raiz, '.nojekyll'), '');

// --- fragmento para Artifact (opcional) ------------------------------------
const idx = process.argv.indexOf('--fragment');
if (idx !== -1 && process.argv[idx + 1]) {
  fs.writeFileSync(process.argv[idx + 1], fragmento);
  console.log('✓ fragmento gravado em %s', process.argv[idx + 1]);
}
