/* Every local file the page, the manifest and the service worker point at exists. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url), read = f => readFileSync(new URL(f, root), 'utf8');
const missing = paths => paths.filter(p => !/^(\w+:|\/\/|#)/.test(p) && !existsSync(new URL(p, root)));

test('no 404s among the files the site is made of', () => {
  const html = read('index.html').replace(/<script>[\s\S]*?<\/script>/g, '');
  const linked = [...html.matchAll(/\b(?:href|src)="([^"]+)"/g)].map(m => m[1]);
  const icons = JSON.parse(read('manifest.webmanifest')).icons.map(i => i.src);
  const shell = [...(/APP_SHELL = \[([\s\S]*?)\]/.exec(read('sw.js'))?.[1] ?? '').matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert.ok(linked.length > 4 && icons.length && shell.length, 'found nothing to check');
  assert.deepEqual(missing([...linked, ...icons, ...shell]), []);
  assert.match(html, /<link rel="icon"/, 'without it browsers ask for /favicon.ico, which is a 404');
});
