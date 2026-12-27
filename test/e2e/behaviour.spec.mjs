/* One test per promise the app has broken before. */
import { expect, test } from '@playwright/test';
import { expectHealthy, open } from '../helpers/app.mjs';
import { before, playedThrough, winners } from '../helpers/tournament.mjs';
import { M, groupMatch, knockout } from '../helpers/run-script.mjs';

const scrollY = page => page.evaluate(() => window.scrollY);
const tab = (page, v) => page.locator(`#tab-${v}`).click();
const opener = groupMatch('MEX', 'RSA');
const live = (hs, as, status = 'LIVE') => ({ matches: { [opener.i]: { hs, as, status } } });

test.describe('scroll position', () => {
  test('each view keeps its place, by tab and by back button', async ({ page }) => {
    const app = await open(page);
    await page.evaluate(() => window.scrollTo(0, 2500));
    await tab(page, 'groups'); await app.settled();
    expect(await scrollY(page)).toBe(0);
    await page.evaluate(() => window.scrollTo(0, 700));
    await tab(page, 'schedule'); await app.settled();
    expect(Math.abs(await scrollY(page) - 2500)).toBeLessThan(5);
    await app.back();
    expect(Math.abs(await scrollY(page) - 700)).toBeLessThan(5);
    await app.go('#team/NOR');
    expect(await scrollY(page)).toBe(0);
    await app.back();
    expect(Math.abs(await scrollY(page) - 700)).toBeLessThan(5);
  });

  test('new scores arriving do not move the page', async ({ page }) => {
    const app = await open(page, { hash: '#groups' });
    await page.evaluate(() => window.scrollTo(0, 900));
    await app.refresh({ results: live(1, 0) });
    await expect(page.locator('#hero-played')).toContainText('1 of 104');
    expect(await scrollY(page)).toBe(900);
    await app.go('#team/NOR');
    await page.evaluate(() => window.scrollTo(0, 150));
    await app.refresh({ results: live(2, 0) });
    await expect(page.locator('#view-team')).toBeVisible();
    expect(await scrollY(page)).toBe(150);
  });

  test('the calendar opens on the next match day', async ({ page }) => {
    const app = await open(page, { results: playedThrough('GROUP'), now: before('R16') });
    await tab(page, 'calendar'); await app.settled();
    await expect(page.locator('.cal-cell[data-date="2026-07-04"]')).toBeInViewport();
  });
});

test.describe('live updates', () => {
  test('goalscorers show for this match only, once it is finished', async ({ page }) => {
    const goals = { [opener.i]: { h: [{ n: 'Quiñones', m: 9 }, { n: 'Jiménez', m: 67, pen: 1 }], a: [] } };
    const app = await open(page, { results: live(2, 0), goals, now: opener.utc + 3600e3 });
    await app.match(opener.i);
    await expect(page.locator('.mm-ftpill')).toHaveText('LIVE');
    await expect(page.locator('.mm-gs')).toHaveCount(0);
    await app.refresh({ results: live(2, 0, 'FT') });
    await app.match(opener.i);
    await expect(page.locator('.mm-gs')).toHaveText([/Quiñones 9'/, /Jiménez 67' \(P\)/]);
    await app.match(groupMatch('KOR', 'CZE').i);
    await expect(page.locator('.mm-gs')).toHaveCount(0);
  });

  test('re-rendering keeps the chosen bracket round and the "+N since last visit" marks', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    const app = await open(page, { hash: '#bracket', results: live(1, 0), now: opener.utc + 3600e3, storage: { 'wc2026.scorersSnap': '{"Erling Haaland|NOR":3}' } });
    await page.locator('.bk-rtab[data-r=QF]').click();
    await app.go('#stats');
    await expect(page.locator('.sc-race-d')).toContainText(['+2']);
    await app.refresh({ results: live(2, 0) });
    await expect(page.locator('.sc-race-d')).toContainText(['+2']);
    await app.go('#bracket');
    await expect(page.locator('.bk-rtab.on')).toHaveText('QF');
  });

  for(const [when, state] of Object.entries({
    // still the 19th in Oslo, so only the "all final" check can stop it
    'every match is final': { results: playedThrough('FINAL'), now: before('FINAL') + 3 * 3600e3 },
    'the tournament is over, even with a gap in the feed': { results: playedThrough('SF'), now: Date.UTC(2026, 6, 25) },
  })) test(`polling stops once ${when}`, async ({ page }) => {
    const app = await open(page, state);
    await page.clock.runFor(61_000); await app.settled();
    const n = app.requests.results;
    await page.clock.runFor(300_000); await app.settled();
    expect(app.requests.results).toBe(n);
  });
});

test.describe('knockout', () => {
  test('a shootout winner goes through in the bracket, the match card and the final', async ({ page }) => {
    const results = playedThrough('FINAL'), final = results.matches[knockout(104).i];
    Object.assign(final, { hs: 1, as: 1, w: 'a' });
    const app = await open(page, { hash: '#bracket', results, now: Date.UTC(2026, 6, 25) });
    const { a } = results.matches[knockout(74).i];
    await expect(page.locator(`.bk-full .bk-m[data-mi="${knockout(74).i}"]`)).toHaveAttribute('data-winner', a);
    await expect(page.locator('#cd-sub [data-team]')).toHaveAttribute('data-team', final.a);
    await app.match(knockout(74).i);
    await expect(page.locator('.mm-won')).toHaveAttribute('data-team', a);
  });

  test('a perfect prediction earns every point there is', async ({ page }) => {
    const results = playedThrough('FINAL');
    await open(page, { hash: '#bracket', results, now: Date.UTC(2026, 6, 25), storage: { 'wc2026.predictions': JSON.stringify(winners(results)) } });
    await expect(page.locator('.bk-pred-score')).toHaveText(/^(\d+) \/ \1 pts · of \1 possible$/);
  });
});

test.describe('time', () => {
  // 01:30 in Oslo on the 15th; still the 14th in America
  for(const timezoneId of ['America/Los_Angeles', 'Asia/Tokyo']) test.describe(timezoneId, () => {
    test.use({ timezoneId });
    test('"today" is the Norwegian day', async ({ page }) => {
      await open(page, { hash: '#calendar', now: Date.UTC(2026, 5, 14, 23, 30) });
      await expect(page.locator('#today')).toHaveText('TodayMon 15 Jun');
      await expect(page.locator('.cal-cell.today')).toHaveAttribute('data-date', '2026-06-15');
    });
  });

  test('the countdown shows both matches when two kick off together', async ({ page }) => {
    const pair = M.filter(m => m.stage === 'GROUP' && m.md === 3 && m.group === 'B');
    await open(page, { now: pair[0].utc - 3600e3 });
    await expect(page.locator('.cd-line')).toHaveCount(2);
  });
});

test.describe('hostile input', () => {
  const evil = '<img src=x onerror="window.pwned=1">';
  test('names from the feeds are shown as text', async ({ page }) => {
    const player = { name: evil, position: 'FWD', club: evil, number: 9, status: evil };
    const app = await open(page, { results: live(1, 0, 'FT'), scorers: { scorers: [{ name: evil, code: 'MEX', goals: 3, penalties: 1 }] },
      goals: { [opener.i]: { h: [{ n: evil, m: 1 }], a: [] } }, squads: { lastUpdated: 'x', teams: { MEX: { group: 'A', players: [player] } } }, now: opener.utc + 9e6 });
    for(const h of ['#stats', '#team/MEX']){ await app.go(h); await expect(page.getByText(evil).filter({ visible: true }).first()).toBeVisible(); }
    await app.match(opener.i);
    await expect(page.locator('.mm-gs')).toContainText(evil);
    expect(await page.evaluate(() => [window['pwned'], document.querySelectorAll('img[src=x]').length])).toEqual([undefined, 0]);
  });

  for(const junk of ['{', 'null', '5', '{}', '["XXX"]', '{"0":"MEX","72":"XXX"}', '{"ts":1,"finished":5,"leaders":7}']) test(`saved settings that read ${junk}`, async ({ page }) => {
    const keys = ['lastSeen', 'predictions', 'scorersSnap', 'statsFocus', 'sel', 'folds', 'gfolds', 'round', 'view'];
    const app = await open(page, { results: playedThrough('GROUP'), now: before('R32'), storage: Object.fromEntries(keys.map(k => [`wc2026.${k}`, junk])) });
    for(const v of ['schedule', 'bracket', 'stats']){ await app.go(`#${v}`); await expectHealthy(app, v); }
    await app.go('#schedule');
    await expect(page.locator('.day:visible')).not.toHaveCount(0);
    await app.go('#bracket');
    await expect(page.locator('.bk-pred-btn')).toHaveText('Predict the bracket');   // no junk picks counted
  });

  test('storage blocked by the browser', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get(){ throw new DOMException('denied', 'SecurityError'); } }));
    const app = await open(page);
    await page.locator('.rb[data-round=R16]').click();
    await tab(page, 'groups'); await app.settled();
    await expectHealthy(app, 'groups');
  });
});

test.describe('filters', () => {
  test('filtering on a team keeps its matches and the knockout path', async ({ page }) => {
    await open(page, { storage: { 'wc2026.sel': '["NOR"]' } });
    const shown = await page.locator('.mc').evaluateAll(els => els.filter(e => e.checkVisibility()).map(e => /** @type {HTMLElement} */ (e).dataset.teams));
    expect(shown.filter(Boolean)).toHaveLength(3);
    expect(shown.filter(Boolean).every(t => t?.includes('NOR'))).toBe(true);
    expect(shown.filter(t => !t)).toHaveLength(32);
    await expect(page.locator('.day-head .cnt:visible')).toHaveCount(0);        // it counts the hidden matches too
  });

  test('on a phone the calendar has no empty days while filtering on a round', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await open(page, { hash: '#calendar', storage: { 'wc2026.round': 'QF' } });
    const empty = await page.locator('.cal-cell').evaluateAll(els => els.filter(e => e.checkVisibility() && ![...e.querySelectorAll('.cal-entry')].some(x => x.checkVisibility())).length);
    expect(empty).toBe(0);
  });
});
