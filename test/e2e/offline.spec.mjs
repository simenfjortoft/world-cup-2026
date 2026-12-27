/* The service worker, against a server whose data really changes. */
import { expect, test } from '@playwright/test';
import { serve } from '../../tools/serve.mjs';
import { groupMatch } from '../helpers/run-script.mjs';

test.use({ serviceWorkers: 'allow' });

test('online always shows the newest scores; offline shows the last ones seen', async ({ page, context }) => {
  const { i } = groupMatch('MEX', 'RSA'), results = { lastUpdated: 'x', matches: { [i]: { hs: 1, as: 0, status: 'LIVE' } } };
  const server = await serve(0, { '/data/results.json': results });
  const score = page.locator(`.mc[data-mi="${i}"] .score`), url = `http://127.0.0.1:${server.address().port}/`;
  await page.route(u => u.hostname !== '127.0.0.1', r => r.abort());
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(score).toHaveText('1-0');
  results.matches[i] = { hs: 2, as: 0, status: 'FT' };
  await page.reload();
  await expect(score).toHaveText('2-0');
  await new Promise(done => { server.close(done); server.closeAllConnections(); });
  await context.setOffline(true);
  await page.reload();
  await expect(score).toHaveText('2-0');
});
