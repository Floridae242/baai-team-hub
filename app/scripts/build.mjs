import { build, transformSync } from 'esbuild';
import { build as buildWeb } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, rmSync, readdirSync } from 'node:fs';
import { sources } from './sources.mjs';

// The deployable build: Microsoft Entra sign-in only.
const out = 'dist-uat';
const modes = 'uat';
rmSync(out, { recursive: true, force: true });
mkdirSync(out + '/server', { recursive: true });

const text = (filename) => readFileSync(filename, 'utf8');
// TypeScript files only lose their types here; `npm run typecheck` is what checks them.
const code = (filename) => filename.endsWith('.ts') ? transformSync(text(filename), { loader: 'ts', target: 'es2022' }).code : text(filename);
// The React pages (web/), as one module.
const [{ output: web }] = [await buildWeb({ configFile: 'vite.config.mjs' })].flat();
if (web.length !== 1) throw new Error('The React build must be one file, got ' + web.map((file) => file.fileName).join(', '));
const order = sources(modes);
const assets = {
  HTML: text('ui/index.html'),
  CSS: order.css.map(text).join('\n'),
  JS: order.ui
    .map(code).join('\n'),
  REACT_JS: web[0].code,
};
const media = {};
for (const group of ['brand', 'icons', 'mascot', 'artwork', 'illustrations', 'animations', 'backgrounds']) {
  for (const name of readdirSync('ui/assets/' + group).sort()) {
    if (!/^[a-z-]+\.(png|webp|apng)$/.test(name)) continue;
    media[`/assets/baai/pixel/${group}/${name}`] = readFileSync(`ui/assets/${group}/${name}`).toString('base64');
  }
}
assets.MEDIA = media;
assets.MIGRATIONS = readdirSync('db/migrations').filter((name) => name.endsWith('.sql')).sort();
const { worker } = order;
// The same sources always give the same id, so a running app can be matched to a release.
assets.BUILD_ID = createHash('sha256').update(modes + JSON.stringify(assets) + worker.map(code).join('')).digest('hex').slice(0, 12);
// Styles, scripts and pictures are asked for by build, so a browser may keep them until the next release.
const versioned = (source) => source.replace(/\/assets\/(?:baai\/pixel\/[^'"`()\s?]+\.(?:png|webp|apng)|team-hub(?:-react)?\.(?:css|js))/g,
  (path) => path + '?v=' + assets.BUILD_ID);
for (const key of ['HTML', 'CSS', 'JS', 'REACT_JS']) if (assets[key]) assets[key] = versioned(assets[key]);
// Worker sources carry no `import` line, so TypeScript reads them all as one scope; the libraries they use come in here.
const imports = "import { EncryptJWT, base64url, createRemoteJWKSet, jwtDecrypt, jwtVerify } from 'jose';\n";
const embedded = imports + Object.entries(assets).map(([key, value]) =>
  `const ${key} = ${JSON.stringify(value)};\n`).join('');
await build({
  stdin: { contents: embedded + worker.map(code).join('\n'), sourcefile: 'team-hub-worker.js', resolveDir: process.cwd() },
  outfile: out + '/server/index.js', bundle: true, format: 'esm', platform: 'browser', target: 'es2022',
});
console.log(`Built Team Hub worker (${modes}) in ${out}/, build ${assets.BUILD_ID}`);
