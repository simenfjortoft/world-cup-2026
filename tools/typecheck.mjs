/* Type-checks the inline app script and the Node scripts. index.html is extracted
   position-for-position, so errors are reported as index.html(line,col). */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { appScriptOnly } from './inline-scripts.mjs';

process.chdir(new URL('..', import.meta.url).pathname);
mkdirSync('.check', { recursive: true });
writeFileSync('.check/index.html.js', appScriptOnly(readFileSync('index.html', 'utf8')));

let failed = false;
for(const project of ['app', 'scripts', 'tests']){
  const { status, stdout, stderr, error } = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', '-p', `types/tsconfig.${project}.json`], { encoding: 'utf8' });
  if(error) throw error;
  process.stdout.write((stdout + stderr).replaceAll('.check/index.html.js', 'index.html'));
  failed ||= status !== 0;
}
process.exit(failed ? 1 : 0);
