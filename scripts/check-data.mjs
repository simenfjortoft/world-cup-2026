#!/usr/bin/env node
/* =====================================================================
   check-data.mjs , is data/*.json fit to publish? No dependencies, so the
   data cron can run it between fetching and committing (its commits skip CI).

   node scripts/check-data.mjs                    validate data/
   node scripts/check-data.mjs --against HEAD     also fail if anything was lost since HEAD
   node scripts/check-data.mjs --against HEAD --restore
                                                  ...and put the HEAD copy of a bad file back,
                                                  so one bad feed can't block the others
   Errors fail the run. Warnings are things two independent feeds may
   legitimately disagree on for a while.
   ===================================================================== */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GROUPS, readMatches } from './codes.mjs';
import { DATA_DIR } from './lib.mjs';

/** @typedef {{ errors: string[], warnings: string[] }} Report */
const M = readMatches();
const TEAMS = new Set(Object.values(GROUPS).flat());
const byN = new Map(M.filter(m => m.n).map(m => [m.n, m]));
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const label = i => `match ${i} (${M[i].home}-${M[i].away})`;

/** Every file must keep the matches it had, and every key must be a real match index. */
function checkMatches(d, prev, errors, checkOne){
  if(!d.matches || typeof d.matches !== 'object') return void errors.push('no "matches" object');
  for(const [i, e] of Object.entries(d.matches)){
    if(!M[i]) errors.push(`"${i}" is not a match index`); else checkOne(e, M[i], label(i));
  }
  const lost = Object.keys(prev?.matches || {}).filter(i => !(i in d.matches));
  if(lost.length) errors.push(`lost ${lost.length} matches that were already published: ${lost.slice(0, 8).join(', ')}`);
}

/** @type {Record<string, (d: any, prev: any, all: Record<string, any>, r: Report, now: number) => void>} */
export const CHECKS = {
  results(d, prev, all, { errors, warnings }, now){
    checkMatches(d, prev, errors, (e, m, at) => {
      const knockout = m.stage !== 'GROUP', scored = e.hs != null || e.as != null;
      for(const side of ['h', 'a']) if(e[side] != null){
        if(!knockout) errors.push(`${at}: group matches have fixed teams`);
        else if(!TEAMS.has(e[side])) errors.push(`${at}: unknown team "${e[side]}"`);
        // the winner/loser slot of match N can only hold one of match N's own teams
        const src = byN.get(Number(/^[WL](\d+)$/.exec(side === 'h' ? m.home : m.away)?.[1])), fed = src && d.matches[src.i];
        if(fed?.h && fed.a && e[side] !== fed.h && e[side] !== fed.a) errors.push(`${at}: ${e[side]} did not play in match ${src.n}`);
      }
      if(e.h && e.h === e.a) errors.push(`${at}: ${e.h} plays itself`);
      if(scored){
        if(!isInt(e.hs, 0, 30) || !isInt(e.as, 0, 30)) errors.push(`${at}: bad score ${e.hs}-${e.as}`);
        if(!['FT', 'HT', 'LIVE'].includes(e.status)) errors.push(`${at}: scored but status is "${e.status}"`);
        if(m.utc > now) errors.push(`${at}: has a score before kickoff`);
        if(knockout && !(e.h && e.a)) warnings.push(`${at}: has a score but no teams`);
        if(knockout && e.status === 'FT' && e.hs === e.as && !e.w) warnings.push(`${at}: level at full time with no shootout winner, so the bracket stops there`);
        if(e.status !== 'FT' && now - m.utc > 5 * 3600e3) warnings.push(`${at}: still ${e.status} hours after kickoff`);
      }
      const old = prev?.matches?.[m.i];
      if(old?.hs != null && !scored) errors.push(`${at}: lost its score (was ${old.hs}-${old.as})`);
    });
  },
  'match-scorers'(d, prev, all, { errors, warnings }){
    checkMatches(d, prev, errors, (e, m, at) => {
      const r = all.results?.matches?.[m.i];
      for(const [side, score] of [['h', r?.hs], ['a', r?.as]]){
        if(!Array.isArray(e[side])){ errors.push(`${at}: "${side}" is not a list`); continue; }
        for(const g of e[side]) if(!g.n || (g.m != null && !isInt(g.m, 0, 130))) errors.push(`${at}: bad goal ${JSON.stringify(g)}`);
        if(score != null && e[side].length > score) warnings.push(`${at}: lists ${e[side].length} goals for a score of ${score}`);
      }
    });
  },
  scorers(d, prev, all, { errors }){
    if(!Array.isArray(d.scorers)) return void errors.push('no "scorers" list');
    for(const s of d.scorers) if(!s.name || !TEAMS.has(s.code) || !isInt(s.goals, 0, 40)) errors.push(`bad scorer ${JSON.stringify(s)}`);
    // the feed's top-100 shifts by a few names when goals are corrected; a collapse is an outage
    if(d.scorers.length < (prev?.scorers?.length || 0) * 0.8) errors.push(`only ${d.scorers.length} scorers left of ${prev.scorers.length}`);
  },
  weather(d, prev, all, { errors }){
    checkMatches(d, prev, errors, (w, m, at) => {
      for(const k of ['c', 'hi', 'lo']) if(!isInt(w[k], -30, 60)) errors.push(`${at}: ${k} is ${w[k]}`);
      if(!w.typical && !isInt(w.code, 0, 99)) errors.push(`${at}: weather code is ${w.code}`);
    });
  },
  squads(d, prev, all, { errors }){
    for(const code of TEAMS){
      const players = d.teams?.[code]?.players || [];
      if(!isInt(players.length, 23, 26)) errors.push(`${code}: ${players.length} players`);
      for(const p of players){
        if(!p.name || !['GK', 'DEF', 'MID', 'FWD'].includes(p.position)) errors.push(`${code}: bad player ${JSON.stringify(p)}`);
        if(p.status && !['injured', 'suspended', 'doubtful'].includes(p.status)) errors.push(`${code}: ${p.name} has unknown status "${p.status}"`);
      }
      const numbers = players.map(p => p.number).filter(n => n != null);
      if(new Set(numbers).size !== numbers.length) errors.push(`${code}: duplicate shirt numbers`);
    }
    const extra = Object.keys(d.teams || {}).filter(c => !TEAMS.has(c));
    if(extra.length) errors.push(`unknown teams: ${extra}`);
  },
};

function main(){
  const at = process.argv.indexOf('--against'), ref = at > 0 ? process.argv[at + 1] : null;
  const git = (...args) => execFileSync('git', ['-C', DATA_DIR, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1e8 });
  /** @type {Record<string, any>} */ const all = {}, /** @type {Record<string, string>} */ broken = {};
  for(const name of Object.keys(CHECKS)){
    try{ all[name] = JSON.parse(readFileSync(join(DATA_DIR, `${name}.json`), 'utf8')); }catch(e){ broken[name] = String(e); }
  }
  let failed = false;
  for(const [name, check] of Object.entries(CHECKS)){
    /** @type {Report} */ const r = { errors: [], warnings: [] };
    let prev = null;
    if(ref) try{ prev = JSON.parse(git('show', `${ref}:./${name}.json`)); }catch{ /* new file, nothing to lose */ }
    if(broken[name]) r.errors.push(broken[name]); else check(all[name], prev, all, r, Date.now());
    const say = (level, list) => { for(const t of list.slice(0, 10)) console.log(`::${level} file=data/${name}.json::${t}`); if(list.length > 10) console.log(`  ...and ${list.length - 10} more`); };
    say('warning', r.warnings); say('error', r.errors);
    console.log(`${r.errors.length ? '✗' : '✓'} ${name}: ${r.errors.length} errors, ${r.warnings.length} warnings`);
    if(r.errors.length){
      failed = true;
      if(ref && prev && process.argv.includes('--restore')){ git('checkout', ref, '--', `${name}.json`); console.log(`  restored ${name}.json from ${ref}`); }
    }
  }
  process.exit(failed ? 1 : 0);
}
if(import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
