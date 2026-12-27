import { expect } from '@playwright/test';
import { before, playedThrough } from './tournament.mjs';

const SCORERS = { lastUpdated: '2026-07-01', scorers: [
  { name: 'Erling Haaland', code: 'NOR', nat: 'Norway', pos: 'FWD', goals: 5, penalties: 1 },
  { name: 'Kylian Mbappé', code: 'FRA', nat: 'France', pos: 'FWD', goals: 4, penalties: null }] };
const weather = Object.fromEntries(Array.from({ length: 104 }, (_, i) => [i, i % 2 ? { c: 24, hi: 28, lo: 17, typical: true } : { c: 31, feels: 35, code: 61, hi: 33, lo: 22 }]));

/**
 * Open the app with controlled data, clock and storage.
 * @param {import('@playwright/test').Page} page
 * @param {{ hash?: string, results?: any, scorers?: any, goals?: any, squads?: any, now?: number, storage?: Record<string, string> }} [o]
 */
export async function open(page, { hash = '', results = playedThrough(null), scorers = SCORERS, goals = {}, squads, now = before('GROUP'), storage = {} } = {}){
  /** @type {string[]} */ const problems = [];
  const data = { results, scorers, weather: { lastUpdated: '2026-07-01', matches: weather }, 'match-scorers': { lastUpdated: '2026-07-01', matches: goals }, ...(squads && { squads }) };
  page.on('pageerror', e => problems.push(`uncaught: ${e.message}`));
  page.on('console', m => { if(m.type() === 'error') problems.push(`console: ${m.text()}`); });
  page.on('response', r => { if(r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
  await page.route(u => u.hostname !== '127.0.0.1', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));   // web fonts
  /** @type {Record<string, number>} */ const requests = {};
  await page.route(/\/data\/([\w-]+)\.json/, async r => {
    const name = /\/data\/([\w-]+)\.json/.exec(r.request().url())?.[1] ?? '';
    requests[name] = (requests[name] ?? 0) + 1;
    return name in data ? r.fulfill({ json: data[name] }) : r.continue();
  });
  await page.addInitScript(s => { if(!sessionStorage.seeded){ sessionStorage.seeded = 1; for(const [k, v] of Object.entries(s)) localStorage.setItem(k, v); } }, storage);
  await page.clock.install({ time: now });
  await page.goto(`/index.html${hash}`);
  await expect(page.locator('#today')).toContainText('Today');       // boot reached its last lines
  const app = {
    page, problems, requests,
    /** Swap what the server returns, then let the page poll for it. */
    async refresh(changes){ Object.assign(data, changes); await page.clock.runFor(61_000); await app.settled(); },
    /** All data applied and the double-rAF scroll handling done. */
    async settled(){ await page.waitForLoadState('networkidle'); await page.clock.runFor(1500); },
    async go(hash){ await page.evaluate(h => { location.hash = h; }, hash); await app.settled(); },
    /** The browser's back button. goBack() can resolve before hashchange fires, so wait for the event itself. */
    async back(){
      await page.evaluate(() => { /** @type {any} */ (window).navigated = new Promise(done => addEventListener('hashchange', done, { once: true })); });
      await page.goBack();
      await page.evaluate(() => /** @type {any} */ (window).navigated);
      await app.settled();
    },
    async match(i){ await page.evaluate(n => window.eval('openMatch')(n), i); },
  };
  await app.settled();
  return app;
}

/** What must hold on any screen, in any state. */
export async function expectHealthy({ page, problems }, where){
  const found = await page.evaluate(() => {
    /** @type {string[]} */ const bad = [];
    const visible = el => el.checkVisibility() && el.getBoundingClientRect().width > 0;
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for(let n = walk.nextNode(); n; n = walk.nextNode()){
      const el = n.parentElement, t = n.textContent?.trim();
      if(!t || !el || ['SCRIPT', 'STYLE'].includes(el.tagName) || !visible(el)) continue;
      if(/\b(undefined|NaN|null)\b|\[object/.test(t)) bad.push(`leaked value: "${t.slice(0, 60)}"`);
      if(t === ',' && el.textContent?.trim() === ',') bad.push(`a lone "," as content in .${el.className}`);
    }
    if(document.documentElement.scrollWidth > innerWidth + 1) bad.push(`page scrolls sideways (${document.documentElement.scrollWidth} > ${innerWidth})`);
    for(const el of document.querySelectorAll('.tn, .bk-cd, .ce-tm')) if(visible(el) && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible') bad.push(`team code cut off: "${el.textContent}" (${el.className})`);
    const shown = [...document.querySelectorAll('main [id^="view-"]')].filter(visible).map(el => el.id);
    if(shown.length !== 1) bad.push(`views on screen: ${shown.join(' + ') || 'none'}`);
    for(const el of document.querySelectorAll('main [id^="view-"]')) if(visible(el) === /** @type {HTMLElement} */ (el).hidden || (!visible(el) && !(/** @type {HTMLElement} */ (el).hidden))) bad.push(`${el.id}: hidden attribute disagrees with the screen`);
    return bad;
  });
  expect([...problems, ...new Set(found)], where).toEqual([]);
}
