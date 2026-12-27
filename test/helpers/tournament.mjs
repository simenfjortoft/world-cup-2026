/* A made-up but fully consistent tournament, frozen at any point. Tests use this and
   never the live data/ files, so the data cron can't turn the suite red. */
import { GROUPS } from '../../scripts/codes.mjs';
import { M } from './run-script.mjs';

const ORDER = ['GROUP', 'R32', 'R16', 'QF', 'SF', '3RD', 'FINAL'];
const FT = (hs, as) => ({ hs, as, status: 'FT' });

/**
 * Everything up to and including `stage` is played. The better-drawn team wins, except that
 * match 74 is settled on penalties. Knockout teams appear one round ahead, as in the real feed.
 * @param {string | null} stage null = nothing played yet
 */
export function playedThrough(stage){
  /** @type {Record<string, any>} */ const matches = {};
  /** @type {Record<string, string>} */ const slots = {};
  const last = stage ? ORDER.indexOf(stage) : -1;
  if(last < 0) return { lastUpdated: '2026-06-10', matches };
  for(const m of M) if(m.stage === 'GROUP'){
    const g = GROUPS[m.group], homeBetter = g.indexOf(m.home) < g.indexOf(m.away);
    matches[m.i] = homeBetter ? FT(2, 1) : FT(1, 2);
  }
  const thirds = [];
  for(const [g, [a, b, c]] of Object.entries(GROUPS)){ slots[`1${g}`] = a; slots[`2${g}`] = b; thirds.push([g, c]); }
  for(const m of M.filter(k => k.stage !== 'GROUP').sort((x, y) => x.n - y.n)){
    const at = ORDER.indexOf(m.stage);
    if(at > last + 1) continue;
    const side = code => slots[code] ?? (slots[code] = thirds.splice(thirds.findIndex(([g]) => code.includes(g)), 1)[0]?.[1]);
    const h = side(m.home), a = side(m.away);
    matches[m.i] = { h, a };
    if(at > last) continue;
    Object.assign(matches[m.i], m.n === 74 ? { ...FT(1, 1), w: 'a' } : FT(1, 0));
    [slots[`W${m.n}`], slots[`L${m.n}`]] = m.n === 74 ? [a, h] : [h, a];
  }
  return { lastUpdated: '2026-07-01', matches };
}

/** The knockout team that goes through, straight from the results. Not for the third-place match: its slots
    are filled by losers, so nobody can predict it. */
export const winners = results => Object.fromEntries(M.filter(m => m.stage !== 'GROUP' && m.stage !== '3RD').map(m => {
  const e = results.matches[m.i];
  return [m.i, e.hs === e.as ? e[e.w] : e.hs > e.as ? e.h : e.a];
}));

/** A moment just before the first match of `stage`. */
export const before = stage => Math.min(...M.filter(m => m.stage === stage).map(m => m.utc)) - 3600e3;
