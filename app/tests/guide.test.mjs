// The help must keep up with the screens: a control that is added or renamed needs its article in the same change.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { sources } from '../scripts/sources.mjs';

const read = (file) => readFileSync(file, 'utf8');
const guideFiles = sources('uat').ui.filter((file) => /ui\/guide\/(topics-|lessons)/.test(file));
const { topics, lessons, pageNames } = vm.runInNewContext(
  guideFiles.map(read).join('\n') + '\n({ topics: guideTopics, lessons, pageNames: guidePageNames })', {});
const react = readdirSync('web', { recursive: true }).filter((file) => file.endsWith('.tsx')).map((file) => 'web/' + file);
const code = [...sources('uat').ui.filter((file) => !file.startsWith('ui/guide/topics-')), ...react].map(read).join('\n');
const matches = (source, pattern) => [...source.matchAll(pattern)].map((match) => match[1]);

// Controls that are never shown in the deployed app are described in docs/developer-guide.md instead.
const developerOnly = ['action:demo-admin'];

const declaredHooks = () => {
  const events = read('ui/core/events.js');
  const dialogs = read('ui/core/dialogs.js');
  const forms = dialogs.slice(dialogs.indexOf('const forms = {'), dialogs.indexOf('function applySearch'));
  const hooks = [
    ...matches(code, /data-action="([a-z-]+)"/g), ...matches(code, /<ActionButton action="([a-z-]+)"/g), ...matches(code, /\baction\('([a-z-]+)'/g), ...matches(code, /\bbutton\('([a-z-]+)', '/g),
    ...matches(events, /(?<![.\w])name === '([a-z-]+)'/g), ...matches(forms, /^ {2}'?([a-z][a-z-]*)'?(?::|,)/gm),
  ].map((name) => 'action:' + name);
  for (const [kind, pattern] of [['view', /viewButton\('([a-z-]+)'/g], ['pf', /data-pf-act="([a-z-]+)"/g], ['ev', /data-ev="([a-z-]+)"/g],
    ['log', /data-log="([a-z-]+)"/g], ['tour', /data-tour="([a-z-]+)"/g]]) {
    hooks.push(...matches(code, pattern).map((name) => `${kind}:${name}`));
  }
  const rowActions = code.slice(code.indexOf('const admRowActions = {'), code.indexOf('const admNeedsOwner'));
  hooks.push(...matches(rowActions, /'([a-z]+\.[a-z]+)':/g).map((name) => 'row:' + name));
  return [...new Set(hooks)];
};
const covered = new Set(topics.flatMap((topic) => (topic.hooks ?? '').split(' ').filter(Boolean)));

test('every control declared in the screens has a help article', () => {
  const missing = declaredHooks().filter((hook) => !covered.has(hook) && !developerOnly.includes(hook));
  assert.deepEqual(missing, []);
});

test('no article points at a control that no longer exists', () => {
  const names = new Set(declaredHooks().map((hook) => hook.slice(hook.indexOf(':') + 1)));
  // Some names reach the page through a variable, so look for the quoted name anywhere in the screens.
  const stale = [...covered].filter((hook) => {
    const name = hook.slice(hook.indexOf(':') + 1);
    return !names.has(name) && !code.includes(`'${name}'`) && !code.includes(`"${name}"`);
  });
  assert.deepEqual(stale, []);
});

const shown = topics.flatMap((topic) => topic.buttons.split('|'))
  .map((name) => new RegExp('^' + name.split('*').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$'));
const named = (label) => shown.some((pattern) => pattern.test(label));

test('button names written in the screens are the names the help uses', () => {
  const labels = [
    ...matches(code, /\baction\('[a-z-]+', '([^'$]+)'/g), ...matches(code, /viewButton\('[a-z-]+', '([^'$]+)'/g),
    ...matches(code, /<(?:ActionButton|ButtonLink|TextLink)\b[^<]*>([^<{>]+)<\//g),
    ...matches(code.slice(code.indexOf('const admRowActions = {'), code.indexOf('const admNeedsOwner')), /: '([^']+)'/g),
  ];
  assert.deepEqual([...new Set(labels)].filter((label) => !named(label)), []);
});

test('every article is complete and every link between help parts resolves', () => {
  // Copied out of the vm, whose arrays do not compare equal to ours.
  const ids = Array.from(topics, (topic) => topic.id);
  assert.deepEqual(ids.filter((id, index) => ids.indexOf(id) !== index), [], 'duplicate article id');
  for (const topic of topics) {
    for (const key of ['title', 'when', 'buttons', 'after', 'missing']) assert.ok(topic[key], `${topic.id} lacks ${key}`);
    assert.ok(topic.steps.length > 0, topic.id + ' has no steps');
    assert.ok(pageNames[topic.page], topic.id + ' has an unknown page');
  }
  for (const lesson of lessons) {
    for (const id of lesson.topics) assert.ok(ids.includes(id), `lesson ${lesson.id} points at unknown article ${id}`);
    assert.ok(lesson.steps[0].go, lesson.id + ' cannot be restarted: its first step names no page');
  }
  const centre = read('ui/guide/help-centre.js');
  const common = centre.slice(centre.indexOf('const commonTasks'), centre.indexOf('const pagesWithSpace'));
  for (const id of matches(common, /'([a-z-]+)'/g)) assert.ok(ids.includes(id), 'unknown common task ' + id);
});
