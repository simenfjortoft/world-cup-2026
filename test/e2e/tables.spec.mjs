/* The lookup tables in index.html against each other, the scripts and the files on disk. */
import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { GROUPS } from '../../scripts/codes.mjs';
import { open } from '../helpers/app.mjs';

test('every team, group and match is complete', async ({ page }) => {
  await open(page);
  const t = await page.evaluate(() => window.eval(`({ GROUPS, FLAG_ISO, teams: Object.keys(TEAMS), warnings: WC_VENUE_WARNINGS,
    noChannel: MATCHES.filter(m => m.stage === 'GROUP' && !tvOf(m)).map(m => m.home + '-' + m.away),
    perGroup: Object.keys(GROUPS).map(g => MATCHES.filter(m => m.group === g && GROUPS[g].includes(m.home) && GROUPS[g].includes(m.away)).length) })`));
  expect(t.GROUPS).toEqual(GROUPS);
  expect(Object.values(t.GROUPS).flat().sort()).toEqual(t.teams.sort());
  expect(t.teams.filter(c => !existsSync(new URL(`../../flags/${t.FLAG_ISO[c]}.svg`, import.meta.url)))).toEqual([]);
  expect(new Set(t.perGroup)).toEqual(new Set([6]));
  expect(t.noChannel).toEqual([]);
  expect(t.warnings).toEqual([]);
});

test('level third-placed teams rank by draw position, like the groups do', async ({ page }) => {
  await open(page);
  const order = await page.evaluate(() => window.eval(`(() => {
    const ranked = computeStandings();
    // drawn 3rd, 2nd and 3rd: neither the alphabet nor the group letter gives this order
    ranked.A[2] = blankRow('KOR'); ranked.B[2] = blankRow('BIH'); ranked.L[2] = blankRow('GHA');
    return thirdPlaceRanking(ranked).map(r => r.code); })()`));
  expect(order.indexOf('BIH')).toBeLessThan(order.indexOf('KOR'));
  expect(order.indexOf('BIH')).toBeLessThan(order.indexOf('GHA'));
});
