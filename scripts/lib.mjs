/* =====================================================================
   lib.mjs , the only way the fetch scripts touch the network and data/.
   ESLint bans direct fetch()/writeFileSync in scripts/fetch-*.mjs, so a
   new fetcher gets both guarantees below without having to remember them:

   - getText/getJSON retry rate limits and transient errors, then throw.
     They never hand back "nothing", which is how a rate-limited page used
     to turn into deleted goalscorers.
   - writeData never loses a match we already had, and leaves the file
     untouched when only the date would change (no commit, no deploy).
   ===================================================================== */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Tests point this at a scratch folder. */
export const DATA_DIR = process.env.WC_DATA_DIR || fileURLToPath(new URL('../data', import.meta.url));
const RETRY_MS = Number(process.env.WC_RETRY_MS ?? 2000);
const TRIES = 4;

/** @param {string} name @returns {any} the parsed data/<name>.json, or null when there is none yet */
export function readData(name){
  let text;
  try{ text = readFileSync(join(DATA_DIR, `${name}.json`), 'utf8'); }
  catch(e){ if(/** @type {NodeJS.ErrnoException} */ (e).code === 'ENOENT') return null; throw e; }
  return JSON.parse(text);
}

/**
 * @param {string} name
 * @param {Record<string, any>} payload
 * @param {{ merge?: 'entries' | 'fields' }} [opts] How a match already on file combines with the
 *   fresh one: 'entries' replaces it, 'fields' also keeps fields the fresh one lacks (a feed that
 *   momentarily withholds a score). Matches missing from the payload are kept either way.
 * @returns {{ written: boolean, kept: number }}
 */
export function writeData(name, payload, { merge = 'entries' } = {}){
  const prev = readData(name);
  const next = { ...payload };
  let kept = 0;
  if(prev?.matches && next.matches){
    /** @type {Record<string, any>} */
    const matches = { ...next.matches };
    for(const [i, old] of Object.entries(prev.matches)){
      if(!(i in matches)){ matches[i] = old; kept++; }
      else if(merge === 'fields') matches[i] = { ...old, ...matches[i] };
    }
    next.matches = matches;                          // integer keys: always serialised in match order
  }
  const undated = (/** @type {any} */ o) => JSON.stringify({ ...o, lastUpdated: undefined });
  const written = !prev || undated(prev) !== undated(next);
  if(written) writeFileSync(join(DATA_DIR, `${name}.json`), JSON.stringify(next, null, 1));
  return { written, kept };
}

const sleep = (/** @type {number} */ ms) => new Promise(r => setTimeout(r, ms));

/** @param {string} url @param {RequestInit} [init] @returns {Promise<string>} */
export async function getText(url, init){
  for(let t = 1; ; t++){
    let problem, wait = RETRY_MS * 2 ** (t - 1);
    try{
      const res = await fetch(url, init);
      if(res.ok) return await res.text();
      problem = `HTTP ${res.status} ${(await res.text().catch(() => '')).slice(0, 200)}`;
      if(res.status !== 429 && res.status < 500) t = TRIES;       // our mistake (bad token, bad URL): retrying won't help
      const after = Number(res.headers.get('retry-after'));
      if(after > 0 && RETRY_MS) wait = Math.min(after, 60) * 1000;
    }catch(e){ problem = String(e); }
    if(t >= TRIES) throw new Error(`${problem} , ${new URL(url).host}${new URL(url).pathname}`);
    await sleep(wait);
  }
}

/** @param {string} url @param {RequestInit} [init] @returns {Promise<any>} */
export const getJSON = async (url, init) => JSON.parse(await getText(url, init));
