'use strict';

/* Gera o site público (somente leitura) em dist/:
     dist/index.html, css, js ...  (cópia de web/)
     dist/data/league.json         (snapshot do banco)
     dist/config.js                (modo "static": sem painel de admin)
   Uso: npm run build */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const WEB = path.join(ROOT, 'web');

process.env.F1_READONLY = '1';
const { buildLeague } = require('../src/league');

fs.rmSync(DIST, { recursive: true, force: true });
fs.cpSync(WEB, DIST, { recursive: true });
fs.mkdirSync(path.join(DIST, 'data'), { recursive: true });

const TEL = path.join(ROOT, 'data', 'telemetria');
if (fs.existsSync(TEL)) fs.cpSync(TEL, path.join(DIST, 'data', 'telemetria'), { recursive: true });

const league = buildLeague();
fs.writeFileSync(path.join(DIST, 'data', 'league.json'), JSON.stringify(league));
fs.writeFileSync(path.join(DIST, 'config.js'), `window.BARBEIROS = { mode: "static", builtAt: ${JSON.stringify(league.generatedAt)} };\n`);
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');

/* Cache: cada publicação ganha uma versão (?v=...) em todos os CSS/JS e imports,
   para o navegador não misturar arquivos novos com antigos guardados no cache. */
const V = encodeURIComponent(league.generatedAt.replace(/\D/g, '').slice(0, 14));
const stamp = (file, fn) => { const f = path.join(DIST, file); fs.writeFileSync(f, fn(fs.readFileSync(f, 'utf8'))); };
stamp('index.html', (h) => h
  .replace(/(src|href)="((?:js|css)\/[^"?]+\.(?:js|css))"/g, `$1="$2?v=${V}"`)
  .replace('<script src="config.js">', `<script src="config.js?v=${V}">`));
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
for (const f of walk(path.join(DIST, 'js')).filter(f => f.endsWith('.js'))) {
  stamp(path.relative(DIST, f), (js) => js
    .replace(/(\bfrom\s*['"])(\.{1,2}\/[^'"?]+\.js)(['"])/g, `$1$2?v=${V}$3`)
    .replace(/(\bimport\(\s*['"])(\.{1,2}\/[^'"?]+\.js)(['"]\s*\))/g, `$1$2?v=${V}$3`));
}

fs.copyFileSync(path.join(DIST, 'index.html'), path.join(DIST, '404.html'));

const races = league.championships.reduce((n, c) => n + c.doneCount, 0);
console.log(`✔ Site gerado em dist/ — ${league.championships.length} temporadas, ${races} corridas com resultado.`);
