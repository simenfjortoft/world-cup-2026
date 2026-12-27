import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../scripts/push-data.sh', import.meta.url));
const env = { ...process.env, PUSH_RETRY_S: '0', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' };

/** The cron's clone and a person's clone of one repository. */
function setup(){
  const root = mkdtempSync(join(tmpdir(), 'wc-push-'));
  const git = (dir, ...a) => execFileSync('git', a, { cwd: join(root, dir), env, encoding: 'utf8', stdio: 'pipe' });
  const write = (dir, file, text) => writeFileSync(join(root, dir, file), text);
  git('.', 'init', '-q', '--bare', '-b', 'main', 'origin.git');
  git('.', 'clone', '-q', 'origin.git', 'person');
  git('person', 'checkout', '-qb', 'main');
  mkdirSync(join(root, 'person/data'));
  write('person', 'data/results.json', 'old\n'); write('person', 'index.html', 'v1\n');
  git('person', 'add', '.'); git('person', 'commit', '-qm', 'init'); git('person', 'push', '-q', 'origin', 'main');
  git('.', 'clone', '-q', 'origin.git', 'cron');
  return {
    write,
    personPushes: (file, text) => { write('person', file, text); git('person', 'commit', '-qam', 'human'); git('person', 'push', '-q', 'origin', 'main'); },
    cronPushes: () => execFileSync('bash', [script], { cwd: join(root, 'cron'), env, encoding: 'utf8', stdio: 'pipe' }),
    onMain: file => git('origin.git', 'show', `main:${file}`),
    commits: () => git('origin.git', 'rev-list', '--count', 'main').trim(),
  };
}

test('fresh data lands on top of a push that arrived meanwhile', () => {
  const r = setup();
  r.write('cron', 'data/results.json', 'new\n');
  r.personPushes('index.html', 'v2\n');
  r.cronPushes();
  assert.deepEqual([r.onMain('data/results.json'), r.onMain('index.html')], ['new\n', 'v2\n']);
});

test('...even when that push edited the same data file', () => {
  const r = setup();
  r.write('cron', 'data/results.json', 'new\n');
  r.personPushes('data/results.json', 'by hand\n');
  r.cronPushes();
  assert.equal(r.onMain('data/results.json'), 'new\n');
});

test('no change, no commit', () => {
  const r = setup();
  r.cronPushes();
  assert.equal(r.commits(), '1');
});
