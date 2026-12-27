import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { M, dataDir, groupMatch, run } from '../helpers/run-script.mjs';

const opener = groupMatch('MEX', 'RSA'), canada = groupMatch('CAN', 'BIH');
const box = (t1, t2, g1, g2) => `{{#invoke:football box|main|team1={{#invoke:flag|fb-rt|${t1}}}|team2={{#invoke:flag|fb|${t2}}}|goals1=\n${g1}\n|goals2=\n${g2}\n}}`;
const page = wikitext => ({ parse: { wikitext } });
const A = page(box('MEX', 'RSA', "*[[Julián Quiñones|Quiñones]] 9'\n*[[Raúl Jiménez]] 67' (pen.)", ''));
const B = page(box('CAN', 'BIH', "*[[Jonathan David]] 5'", "*[[Edin Džeko]] 80', 90+2'"));
const pages = over => ({ Group_A: [A], Group_B: [B], ...over, 'page=': [page('')] });   // first match wins, so the catch-all goes last

test('match scorers: a rate-limited page is retried', async () => {
  const d = dataDir();
  await run('fetch-match-scorers', d.dir, pages({ Group_A: [{ status: 429 }, { status: 503 }, A] }));
  assert.deepEqual(d.read('match-scorers').matches[opener.i], { h: [{ n: 'Quiñones', m: 9 }, { n: 'Raúl Jiménez', pen: 1, m: 67 }], a: [] });
});

test('match scorers: a page that stays down keeps the goals it gave us earlier', async () => {
  const d = dataDir();
  await run('fetch-match-scorers', d.dir, pages({}));
  assert.deepEqual(Object.keys(d.read('match-scorers').matches), [String(opener.i), String(canada.i)]);
  await run('fetch-match-scorers', d.dir, pages({ Group_B: [{ status: 429 }] }));
  assert.deepEqual(Object.keys(d.read('match-scorers').matches), [String(opener.i), String(canada.i)]);
});

test('match scorers: an unknown pairing is reported, not a crash', async () => {
  const r = await run('fetch-match-scorers', dataDir().dir, pages({ Group_C: [page(box('MEX', 'NOR', "*[[Someone]] 1'", ''))] }));
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /MEX v NOR/);
});

test('scorers: survives a transient outage, and a lasting one fails without touching the file', async () => {
  const feed = JSON.parse(readFileSync(new URL('../fixtures/scorers-mock.json', import.meta.url), 'utf8'));
  const d = dataDir();
  const ok = await run('fetch-scorers', d.dir, { '/scorers': [{ status: 502 }, feed] });
  assert.equal(ok.code, 0, ok.out);
  assert.deepEqual(d.read('scorers').scorers.map(p => [p.name, p.code, p.pos, p.goals]),
    [['Erling Haaland', 'NOR', 'FWD', 3], ['Jude Bellingham', 'ENG', 'MID', 2], ['Kylian Mbappé', 'FRA', 'FWD', 2]]);
  const before = d.raw('scorers');
  const down = await run('fetch-scorers', d.dir, { '/scorers': [{ status: 502 }] });
  assert.notEqual(down.code, 0);
  assert.equal(d.raw('scorers'), before);
});

test('weather: venues the API fails for keep their previous weather', async () => {
  const old = { c: 21, hi: 25, lo: 15, typical: true };
  const d = dataDir({ weather: { lastUpdated: '2026-01-01T00:00:00Z', source: 'open-meteo.com', matches: Object.fromEntries(M.map(m => [m.i, old])) } });
  const r = await run('fetch-weather', d.dir, { 'open-meteo.com': [{ status: 429 }] });
  assert.equal(r.code, 0, r.out);
  assert.equal(Object.keys(d.read('weather').matches).length, 104);
});

test('squads: a confirmed position correction survives a re-fetch', async () => {
  const d = dataDir();
  const wikitext = '===Norway===\n{{nat fs g player|no=14|pos=FW|name=[[Julian Ryerson]]|club=[[Borussia Dortmund]]}}\n';
  await run('fetch-squads', d.dir, { World_Cup_squads: [page(wikitext)] });
  assert.deepEqual(d.read('squads').teams.NOR.players, [{ name: 'Julian Ryerson', position: 'DEF', club: 'Borussia Dortmund', number: 14 }]);
});
