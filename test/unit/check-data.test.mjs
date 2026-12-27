import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CHECKS } from '../../scripts/check-data.mjs';
import { M, knockout } from '../helpers/run-script.mjs';

const LATER = Date.UTC(2027, 0, 1);
const check = (name, d, { prev = null, all = {}, now = LATER } = {}) => {
  const r = { errors: /** @type {string[]} */ ([]), warnings: /** @type {string[]} */ ([]) };
  CHECKS[name]?.(d, prev, all, r, now);
  return r;
};
const ft = (hs, as, more = {}) => ({ hs, as, status: 'FT', ...more });

test('results: catches each way the file has gone wrong before', () => {
  const r16 = knockout(90), r32 = knockout(73);
  const bad = (matches, re, opts) => assert.match(check('results', { matches }, opts).errors.join('\n'), re);
  assert.deepEqual(check('results', { matches: { 0: ft(2, 0) } }).errors, []);
  bad({}, /lost 1 matches/, { prev: { matches: { 0: ft(2, 0) } } });
  bad({ [r32.i]: { h: 'RSA', a: 'CAN' } }, /lost its score/, { prev: { matches: { [r32.i]: ft(0, 1, { h: 'RSA', a: 'CAN' }) } } });
  bad({ 0: { ...ft(1, 0), status: 'LIVE' } }, /before kickoff/, { now: (M[0]?.utc ?? 0) - 1 });
  bad({ 0: { hs: 1, status: 'FT' } }, /bad score/);
  bad({ 104: ft(1, 0) }, /not a match index/);
  bad({ [r32.i]: { h: 'XXX' } }, /unknown team/);
  bad({ [r32.i]: ft(0, 1, { h: 'RSA', a: 'CAN' }), [r16.i]: { h: 'BRA' } }, /BRA did not play in match 73/);
});

test('results: an undecided shootout is flagged', () => {
  assert.match(check('results', { matches: { [knockout(74).i]: ft(1, 1, { h: 'GER', a: 'PAR' }) } }).warnings.join(), /no shootout winner/);
});

test('match scorers: more goals than the score (tournament totals) is flagged', () => {
  const four = { h: Array.from({ length: 4 }, () => ({ n: 'X', m: 1 })), a: [] };
  assert.match(check('match-scorers', { matches: { 0: four } }, { all: { results: { matches: { 0: ft(2, 0) } } } }).warnings.join(), /4 goals for a score of 2/);
});

test('the cron puts a damaged file back and still publishes the healthy ones', () => {
  const repo = mkdtempSync(join(tmpdir(), 'wc-restore-')), data = join(repo, 'data');
  cpSync(new URL('../../data', import.meta.url), data, { recursive: true });
  const git = (...a) => execFileSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { encoding: 'utf8' });
  git('init', '-q'); git('add', '.'); git('commit', '-qm', 'x');
  const edit = (name, fn) => { const p = join(data, `${name}.json`), j = JSON.parse(readFileSync(p, 'utf8')); fn(j); writeFileSync(p, JSON.stringify(j, null, 1)); };
  edit('match-scorers', j => { for(const k of Object.keys(j.matches).slice(0, 24)) delete j.matches[k]; });
  edit('scorers', j => { j.scorers[0].goals++; });
  const r = spawnSync(process.execPath, ['scripts/check-data.mjs', '--against', 'HEAD', '--restore'], { cwd: new URL('../..', import.meta.url), env: { ...process.env, WC_DATA_DIR: data }, encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /match-scorers.json::lost 24 matches/);
  assert.equal(git('diff', '--name-only', 'HEAD').trim(), 'data/scorers.json');
});
