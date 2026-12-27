import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readMatches } from '../../scripts/codes.mjs';

export const M = readMatches();
/** The schedule entry for a group pairing or a knockout match number. */
export const groupMatch = (home, away) => M.find(m => m.home === home && m.away === away) ?? fail(`${home}-${away}`);
export const knockout = n => M.find(m => m.n === n) ?? fail(`#${n}`);
const fail = what => { throw new Error(`no such match: ${what}`); };

/** A scratch data folder. @param {Record<string, any>} files */
export function dataDir(files = {}){
  const dir = mkdtempSync(join(tmpdir(), 'wc-data-'));
  for(const [name, body] of Object.entries(files)) writeFileSync(join(dir, `${name}.json`), JSON.stringify(body, null, 1));
  return { dir, read: name => JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8')), raw: name => readFileSync(join(dir, `${name}.json`), 'utf8') };
}

/** Run a fetch script exactly as the cron does, with the network stubbed.
    @returns {Promise<{ code: number, out: string }>} */
export const run = (script, dir, stub, args = []) => new Promise(done => {
  execFile(process.execPath, ['--import', new URL('stub-fetch.mjs', import.meta.url).href, `scripts/${script}.mjs`, ...args], {
    cwd: new URL('../..', import.meta.url),
    env: { ...process.env, WC_DATA_DIR: dir, WC_STUB: JSON.stringify(stub), WC_RETRY_MS: '0', WC_PAUSE_MS: '0', FOOTBALL_DATA_TOKEN: 'test' },
  }, (err, stdout, stderr) => done({ code: err ? Number(err.code) || 1 : 0, out: stdout + stderr }));
});
