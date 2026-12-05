import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, rmSync, readdirSync } from 'node:fs';

// `--uat` builds the deployable artifact without demo accounts, development sign-in or the sample page.
const uat = process.argv.includes('--uat');
const out = uat ? 'dist-uat' : 'dist';
const modes = uat ? 'uat' : 'dev';
rmSync(out, { recursive: true, force: true });
mkdirSync(out + '/server', { recursive: true });

const text = (filename) => readFileSync(filename, 'utf8');
const assets = {
  HTML: text('ui/index.html'),
  ...(uat ? {} : { DEMO_AAR: text('ui/demo-aar.html') }),
  CSS: ['ui/assets/tokens.css', 'ui/style.css', 'ui/knowledge-editor.css', 'ui/views.css', 'ui/flex.css', 'ui/help.css', 'ui/collab.css', 'ui/guide.css', 'ui/admin.css', 'ui/trash.css', 'ui/logs.css', 'ui/interaction.css', ...(uat ? [] : ['ui/modes-dev.css']), 'ui/spacing.css'].map(text).join('\n'),
  JS: ['shared/workspace-return.js', 'ui/common.js', 'ui/interaction.js', 'ui/views.js', 'ui/forms.js', 'ui/community.js', 'ui/knowledge.js', 'ui/knowledge-editor.js', 'ui/learning.js', 'ui/social.js', 'ui/calendar.js', 'ui/ctc-views.js', 'ui/insights.js', 'ui/boards.js', 'ui/login.js', 'ui/app.js', `ui/modes-${modes}.js`, 'ui/evidence.js', 'ui/portfolio.js', 'ui/flex.js', 'ui/help.js', 'ui/leaderboard.js', 'ui/topic.js', 'ui/notices.js', 'ui/profile.js', 'ui/guide.js', 'ui/admin.js', 'ui/trash.js', 'ui/logs.js']
    .map(text).join('\n'),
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
const worker = ['shared/workspace-return.js', 'worker/input.js', 'worker/queries.js', 'worker/actions.js', 'worker/community.js', 'worker/knowledge.js', 'worker/social.js', 'worker/learning.js', 'worker/insights.js', 'worker/files.js', 'worker/evidence.js', 'worker/portfolio.js', 'worker/preferences.js', 'worker/requests.js', 'worker/finder.js', 'worker/leaderboard.js', 'worker/notifications.js', 'worker/topics.js', 'worker/hub.js', `worker/modes-${modes}.js`, 'worker/admin-lists.js', 'worker/admin-actions.js', 'worker/admin-system.js', 'worker/trash.js', 'worker/logs.js', ...(uat ? [] : ['worker/google.js']), 'worker/auth.js', 'worker/index.js'];
// The same sources always give the same id, so a running app can be matched to a release.
assets.BUILD_ID = createHash('sha256').update(modes + JSON.stringify(assets) + worker.map(text).join('')).digest('hex').slice(0, 12);
// Styles, scripts and pictures are asked for by build, so a browser may keep them until the next release.
const versioned = (source) => source.replace(/\/assets\/(?:baai\/pixel\/[^'"`()\s?]+\.(?:png|webp|apng)|team-hub\.(?:css|js))/g,
  (path) => path + '?v=' + assets.BUILD_ID);
for (const key of ['HTML', 'DEMO_AAR', 'CSS', 'JS']) if (assets[key]) assets[key] = versioned(assets[key]);
const embedded = Object.entries(assets).map(([key, value]) =>
  `const ${key} = ${JSON.stringify(value)};\n`).join('');
await build({
  stdin: { contents: embedded + worker.map(text).join('\n'), sourcefile: 'team-hub-worker.js', resolveDir: process.cwd() },
  outfile: out + '/server/index.js', bundle: true, format: 'esm', platform: 'browser', target: 'es2022',
});
console.log(`Built Team Hub worker (${modes}) in ${out}/, build ${assets.BUILD_ID}`);
