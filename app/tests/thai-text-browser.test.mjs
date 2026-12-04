import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createDemoServer } from '../scripts/dev.mjs';

// Stacked upper and lower Thai marks: the characters this font draws far outside its declared metrics.
const sample = 'ชื่อ นี้ เรื่อง ผู้';

// Height in pixels of the text actually painted inside a region.
async function inkHeight(page, clip) {
  const png = await page.screenshot({ clip });
  return page.evaluate(async (data) => {
    // The app's CSP blocks data: images, so decode the bytes directly.
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/png' }));
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d');
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    const rows = [];
    for (let y = 0; y < image.height; y += 1) {
      for (let x = 0; x < image.width; x += 1) {
        const at = (y * image.width + x) * 4;
        if (pixels[at] + pixels[at + 1] + pixels[at + 2] < 600) { rows.push(y); break; }
      }
    }
    return rows.length ? rows.at(-1) - rows[0] + 1 : 0;
  }, png.toString('base64'));
}

for (const width of [320, 1440]) {
  test(`Thai marks are not cut off in the search box at ${width}px`, async (t) => {
    const server = await createDemoServer(':memory:');
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise((resolve) => server.close(resolve)));
    const executablePath = process.env.BAAI_CHROME_PATH || (existsSync(chromium.executablePath()) ? undefined :
      ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync));
    const browser = await chromium.launch({ executablePath });
    t.after(() => browser.close());
    // The CSP also blocks injected style sheets, so styles are changed through the DOM only.
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
    page.setDefaultTimeout(5000);
    await page.goto(`http://127.0.0.1:${server.address().port}/#knowledge`);
    const search = page.getByRole('searchbox');
    await search.waitFor();
    await page.evaluate(() => document.fonts.ready);

    const measure = async (kind) => {
      await search.evaluate((input, [text, mode]) => {
        input.value = mode === 'value' ? text : '';
        input.placeholder = text;
        input.blur();
        input.scrollIntoView({ block: 'center' });
      }, [sample, kind]);
      const box = await search.boundingBox();
      return inkHeight(page, {
        x: box.x + 44, y: box.y + 2, width: Math.min(box.width - 90, 200), height: box.height - 4,
      });
    };
    const value = await measure('value');
    const placeholder = await measure('placeholder');
    // Reference: the same text and font in a plain block, which never clips.
    // Thin anti-aliased edges drop out sooner in a lighter colour, so each kind has its own reference.
    const reference = async (pseudo) => {
      await search.evaluate((input, [text, pseudoElement]) => {
        document.getElementById('thai-reference')?.remove();
        const node = document.createElement('div');
        node.id = 'thai-reference';
        const style = getComputedStyle(input);
        node.textContent = text;
        Object.assign(node.style, {
          position: 'fixed', left: '0', top: '0', width: '200px', height: '120px', zIndex: '1000',
          paddingTop: '30px', whiteSpace: 'nowrap', overflow: 'visible', background: '#fff',
          color: getComputedStyle(input, pseudoElement).color,
          fontFamily: style.fontFamily, fontSize: style.fontSize, fontWeight: style.fontWeight,
        });
        document.body.append(node);
      }, [sample, pseudo]);
      return inkHeight(page, { x: 0, y: 0, width: 200, height: 120 });
    };
    const unclipped = await reference(null);
    const unclippedPlaceholder = await reference('::placeholder');

    assert.ok(unclipped > 0);
    assert.ok(value >= unclipped - 1, `typed text is cut off: ${value}px of ${unclipped}px visible`);
    assert.ok(placeholder >= unclippedPlaceholder - 1, `placeholder is cut off: ${placeholder}px of ${unclippedPlaceholder}px visible`);
  });
}
