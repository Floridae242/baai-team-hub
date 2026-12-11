// The pure layout operations of the Portfolio Studio, run from the compiled worker-free bundle of web code.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({ entryPoints: ['web/portfolio/studioOps.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const ops = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));

const layout = (extra = {}) => ({ order: ['a', 'b', 'c'], hidden: [], featured: '', sections: [{ key: 'featured', shown: true }, { key: 'timeline', shown: true }],
  stickers: [], cover_mode: 'scene', cover_art: null, card_frame: null, divider: null, avatar_ring: null, focus_x: null, focus_y: null, ...extra });

test('moving a card changes only the order, and stays inside the list', () => {
  assert.deepEqual(ops.moveCard(layout(), 'c', 0).order, ['c', 'a', 'b']);
  assert.deepEqual(ops.moveCard(layout(), 'a', 99).order, ['b', 'c', 'a']);
  const same = layout();
  assert.equal(ops.moveCard(same, 'a', 0), same, 'no change returns the same layout');
  assert.deepEqual(same.order, ['a', 'b', 'c'], 'the old layout is untouched');
});

test('pinning shows a hidden card, and hiding the pinned card unpins it', () => {
  const pinned = ops.pinCard(layout({ hidden: ['b'] }), 'b');
  assert.equal(pinned.featured, 'b');
  assert.deepEqual(pinned.hidden, []);
  assert.equal(ops.setHidden(pinned, 'b', true).featured, '');
  assert.equal(ops.setHidden(pinned, 'a', true).featured, 'b');
});

test('a theme sets cover, frame, divider and ring together and keeps the stickers', () => {
  const placed = ops.addSticker(layout(), 'sticker-honey-1', 30, 40, 's1');
  const themed = ops.applyTheme(placed, 'midnight');
  assert.deepEqual([themed.cover_mode, themed.cover_art, themed.card_frame, themed.divider, themed.avatar_ring], ['art', 'midnight', 'midnight', 'midnight', 'midnight']);
  assert.equal(themed.stickers.length, 1);
});

test('stickers stop at eight, stay on the cover, and keep their size in range', () => {
  let current = layout();
  for (let n = 0; n < 8; n++) current = ops.addSticker(current, 'sticker-honey-1', 50, 50, 's' + n);
  assert.equal(ops.addSticker(current, 'sticker-honey-1', 50, 50), null);
  const moved = ops.nudgeSticker(current, 's0', 500, -500).stickers[0];
  assert.deepEqual([moved.x, moved.y], [100, 0]);
  assert.equal(ops.resizeSticker(current, 's0', -100).stickers[0].size, 6);
  assert.equal(ops.resizeSticker(current, 's0', 100).stickers[0].size, 60);
  assert.equal(ops.raiseSticker(current, 's0').stickers[0].z, 9);
  assert.equal(ops.removeSticker(current, 's0').stickers.length, 7);
});

test('position is counted among the cards that are shown', () => {
  assert.deepEqual(ops.positionOf(layout({ hidden: ['a'] }), 'c'), { at: 2, of: 2 });
});
