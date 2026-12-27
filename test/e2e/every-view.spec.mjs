/* Opens everything there is to open, in every phase of the tournament, on phone and
   desktop. New views and tabs are picked up from the page itself. */
import { expect, test } from '@playwright/test';
import { expectHealthy, open } from '../helpers/app.mjs';
import { before, playedThrough } from '../helpers/tournament.mjs';
import { groupMatch, knockout } from '../helpers/run-script.mjs';

const mex = groupMatch('MEX', 'RSA').i, half = knockout(79).i;
const PHASES = {
  'before the tournament': { results: playedThrough(null), now: before('GROUP') },
  'first match live': { results: { matches: { [mex]: { hs: 1, as: 0, status: 'LIVE' } } }, now: before('GROUP') + 2 * 3600e3 },
  // one side known, the other still "3CEFHI": first undecided, then even with a score
  'knockout slot half decided': { results: { matches: { [half]: { h: 'MEX' } } }, now: before('R32') },
  'half decided slot with a score': { results: { matches: { [half]: { h: 'MEX', hs: 6, as: 0, status: 'FT' } } }, now: before('R16') },
  'groups done': { results: playedThrough('GROUP'), now: before('R32') },
  'round of 32 done, one on penalties': { results: playedThrough('R32'), now: before('R16') },
  'tournament over': { results: playedThrough('FINAL'), now: Date.UTC(2026, 11, 1) },
};

for(const [size, viewport] of Object.entries({ phone: { width: 360, height: 740 }, desktop: { width: 1280, height: 900 } })){
  for(const [phase, state] of Object.entries(PHASES)){
    test(`${phase}, ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const app = await open(page, state);
      const views = await page.evaluate(() => [...window.eval('VIEW_NAMES')]);
      expect(views.length).toBeGreaterThan(4);
      for(const v of views){ await app.go(`#${v}`); await expectHealthy(app, v); }
      for(const tab of ['teams', 'players']){
        await app.go('#stats');
        await page.locator(`[data-st-focus=${tab}]`).click();
        await expectHealthy(app, `stats, ${tab}`);
      }
      // from each view into a team page: 1st, 3rd and 4th in the group take different paths
      for(const [from, team] of [['bracket', 'MEX'], ['stats', 'KOR'], ['map', 'CZE'], ['schedule', 'PAR']]){
        await app.go(`#${from}`); await app.go(`#team/${team}`); await expectHealthy(app, `${from}, then ${team}`);
      }
      await app.go('#schedule');
      for(const i of [mex, half, knockout(74).i, knockout(104).i]){ await app.match(i); await expect(page.locator('.mm-card')).toBeVisible(); await expectHealthy(app, `match ${i}`); }
    });
  }
}
