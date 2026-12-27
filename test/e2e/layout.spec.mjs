/* Geometry that broke before. Measured, not screenshotted: no baselines to maintain. */
import { expect, test } from '@playwright/test';
import { open } from '../helpers/app.mjs';
import { before, playedThrough } from '../helpers/tournament.mjs';
import { knockout } from '../helpers/run-script.mjs';

const box = async locator => { const b = await locator.boundingBox(); if(!b) throw new Error(`not on screen: ${locator}`); return { ...b, right: b.x + b.width, midY: b.y + b.height / 2 }; };

for(const width of [900, 1280, 1900]) test(`bracket fits and the final sits on its midline at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await open(page, { hash: '#bracket', results: playedThrough('R16'), now: before('QF') });
  const rail = await box(page.locator('.bk-scaler'));
  for(const node of await page.locator('.bk-full .bk-m').all()){
    const b = await box(node);
    expect(b.x).toBeGreaterThanOrEqual(rail.x - 1);
    expect(b.right).toBeLessThanOrEqual(rail.right + 1);
  }
  const node = n => box(page.locator(`.bk-full .bk-m[data-mi="${knockout(n).i}"]`));
  const [final, left, right] = [await node(104), await node(101), await node(102)];
  expect(Math.abs(final.midY - left.midY)).toBeLessThan(3);
  expect(Math.abs(final.midY - right.midY)).toBeLessThan(3);
});

test('on a phone the title stays on one line and the tabs stay on screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page);
  expect(await page.locator('.kc-title').evaluate(el => { const r = document.createRange(); r.selectNodeContents(el); return new Set([...r.getClientRects()].map(c => c.top)).size; })).toBe(1);
  const tabs = await box(page.locator('.segmented'));
  expect(tabs.x).toBeGreaterThanOrEqual(0);
  expect(tabs.right).toBeLessThanOrEqual(360);
});

test('on match cards the TV badge and weather form one tidy cluster on the right', async ({ page }) => {
  await open(page);
  const cards = await page.locator('.mc:has(.tv-badge)').evaluateAll(els => els.filter(e => e.checkVisibility()).slice(0, 40).map(card => {
    const r = sel => card.querySelector(sel).getBoundingClientRect(), mid = q => q.top + q.height / 2;
    const tv = r('.tv-badge'), wx = r('.wx-chip'), city = r('.vc');
    return { fromVenue: tv.top >= city.bottom ? 0 : Math.abs(mid(tv) - mid(r('.vn'))),        // long venue names push the cluster to a line of its own
      fromWeather: Math.abs(mid(tv) - mid(wx)), gap: wx.left - tv.right, edge: card.getBoundingClientRect().right - wx.right };
  }));
  expect(cards.length).toBeGreaterThan(20);
  const spread = k => Math.max(...cards.map(c => c[k])) - Math.min(...cards.map(c => c[k]));
  for(const c of cards) expect(Math.max(c.fromVenue, c.fromWeather)).toBeLessThan(2);
  expect(spread('gap')).toBeLessThan(1);
  expect(spread('edge')).toBeLessThan(1);
});

test('map: France stops at Europe', async ({ page }) => {
  await open(page, { hash: '#map' });
  const country = c => page.locator(`.map-fill[data-mteams="${c}"]`);
  await expect(country('FRA')).toBeVisible();
  expect((await box(country('FRA'))).x).toBeGreaterThan((await box(country('BRA'))).right);   // the source map ships French Guiana as part of France
});
