import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GROUPS } from '../../scripts/codes.mjs';
import { M, dataDir, groupMatch, knockout, run } from '../helpers/run-script.mjs';

const none = { home: null, away: null };
const s = (home, away) => ({ home, away });
const team = tla => tla ? { name: null, shortName: null, tla } : { name: null, tla: null };
/** One football-data.org fixture for one of our matches. */
const fx = (m, status, score = {}, [home, away] = [m.home, m.away]) => ({
  stage: { GROUP: 'GROUP_STAGE', R32: 'LAST_32', R16: 'LAST_16', QF: 'QUARTER_FINALS', SF: 'SEMI_FINALS', '3RD': 'THIRD_PLACE', FINAL: 'FINAL' }[m.stage],
  utcDate: new Date(m.utc).toISOString(), status, homeTeam: team(home), awayTeam: team(away),
  score: { winner: null, duration: 'REGULAR', fullTime: none, halfTime: none, ...score },
});
const fetchResults = async (dir, ...fixtures) => {
  const r = await run('fetch-results', dir.dir, { '/matches': [{ matches: fixtures }] });
  assert.equal(r.code, 0, r.out);
  return { ...r, matches: dir.read('results').matches };
};
const opener = groupMatch('MEX', 'RSA');

test('a match in play shows its running score, wherever the feed puts it', async () => {
  const d = dataDir();
  const second = groupMatch('KOR', 'CZE');
  const { matches } = await fetchResults(d,
    fx(opener, 'IN_PLAY', { regularTime: s(2, 1) }),
    fx(second, 'PAUSED', { halfTime: s(0, 0) }));
  assert.deepEqual(matches[opener.i], { hs: 2, as: 1, status: 'LIVE' });
  assert.deepEqual(matches[second.i], { hs: 0, as: 0, status: 'HT' });
});

test('goals follow our home and away, not the feed\'s', async () => {
  const { matches } = await fetchResults(dataDir(), fx(opener, 'FINISHED', { fullTime: s(0, 2) }, ['RSA', 'MEX']));
  assert.deepEqual(matches[opener.i], { hs: 2, as: 0, status: 'FT' });
});

test('a score is never lost when the feed flaps back to "not played", and corrections still win', async () => {
  const d = dataDir(), ko = knockout(73);
  await fetchResults(d, fx(opener, 'IN_PLAY', { regularTime: s(1, 0) }), fx(ko, 'FINISHED', { fullTime: s(0, 1) }, ['RSA', 'CAN']));
  const flap = await fetchResults(d, fx(opener, 'FINISHED'), fx(ko, 'TIMED', {}, ['RSA', 'CAN']));
  assert.deepEqual(flap.matches[opener.i], { hs: 1, as: 0, status: 'LIVE' });
  assert.deepEqual(flap.matches[ko.i], { h: 'RSA', a: 'CAN', hs: 0, as: 1, status: 'FT' });
  assert.match(flap.out, /MEX v RSA \(FINISHED but score withheld/);
  const fixed = await fetchResults(d, fx(opener, 'FINISHED', { fullTime: s(2, 0) }));
  assert.deepEqual(fixed.matches[opener.i], { hs: 2, as: 0, status: 'FT' });
  assert.equal(fixed.matches[ko.i].hs, 0);
});

for(const w of ['h', 'a']) test(`a shootout is a draw with a winner (${w}), not a win on goals`, async () => {
  const ko = knockout(74), kicks = w === 'h' ? [4, 3] : [3, 4];
  const { matches } = await fetchResults(dataDir(), fx(ko, 'FINISHED', {
    winner: w === 'h' ? 'HOME_TEAM' : 'AWAY_TEAM', duration: 'PENALTY_SHOOTOUT', fullTime: s(1 + kicks[0], 1 + kicks[1]), regularTime: s(1, 1), extraTime: s(0, 0), penalties: s(...kicks),
  }, ['GER', 'PAR']));
  assert.deepEqual(matches[ko.i], { h: 'GER', a: 'PAR', hs: 1, as: 1, status: 'FT', w });
});

test('a knockout fixture only lands in its own round, even when rescheduled next to another', async () => {
  const lastR32 = M.filter(m => m.stage === 'R32').at(-1), firstR16 = M.find(m => m.stage === 'R16');
  assert.ok(lastR32 && firstR16);
  const moved = { ...fx(firstR16, 'TIMED', {}, ['CAN', 'MAR']), utcDate: new Date(lastR32.utc).toISOString() };
  const { matches } = await fetchResults(dataDir(), moved);
  assert.deepEqual(matches, { [firstR16.i]: { h: 'CAN', a: 'MAR' } });
});

/** All six results of group A from "home-away" -> score. */
const groupA = scores => M.filter(m => m.group === 'A').map(m => {
  const flip = !(`${m.home}-${m.away}` in scores), [x, y] = scores[flip ? `${m.away}-${m.home}` : `${m.home}-${m.away}`];
  return fx(m, 'FINISHED', { fullTime: flip ? s(y, x) : s(x, y) });
});
const slot = (matches, code) => { const m = M.find(k => k.stage === 'R32' && (k.home === code || k.away === code)); return m && matches[m.i]?.[m.home === code ? 'h' : 'a']; };
const CLEAR = { 'MEX-RSA': [2, 0], 'MEX-KOR': [1, 0], 'MEX-CZE': [1, 0], 'RSA-KOR': [1, 0], 'RSA-CZE': [1, 0], 'KOR-CZE': [1, 0] };

test('a finished group fills its Round of 32 slots, and a corrected score moves them', async () => {
  const d = dataDir();
  const first = await fetchResults(d, ...groupA(CLEAR));
  assert.deepEqual([slot(first.matches, '1A'), slot(first.matches, '2A')], ['MEX', 'RSA']);
  const fixed = await fetchResults(d, ...groupA({ ...CLEAR, 'MEX-RSA': [0, 2] }));
  assert.deepEqual([slot(fixed.matches, '1A'), slot(fixed.matches, '2A')], ['RSA', 'MEX']);
});

test('teams level on points, difference and goals are not guessed into a slot', async () => {
  assert.deepEqual(GROUPS.A, ['MEX', 'RSA', 'KOR', 'CZE']);
  const { matches } = await fetchResults(dataDir(), ...groupA({ ...CLEAR, 'MEX-RSA': [0, 0] }));   // MEX and RSA identical on top
  assert.deepEqual([slot(matches, '1A'), slot(matches, '2A')], [undefined, undefined]);
});

test('a run that finds nothing new leaves the file byte for byte, so it triggers no deploy', async () => {
  const d = dataDir({ results: { lastUpdated: '2026-06-01', source: 'football-data.org , competition WC', matches: { [opener.i]: { hs: 2, as: 0, status: 'FT' } } } });
  const before = d.raw('results');
  await fetchResults(d, fx(opener, 'FINISHED', { fullTime: s(2, 0) }));
  assert.equal(d.raw('results'), before);
});
