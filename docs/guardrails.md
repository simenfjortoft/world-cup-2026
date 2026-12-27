# Guardrails

What stops each kind of past bug from coming back. Everything runs in `.github/workflows/ci.yml`.

    npm ci
    npm run check          # all of it, about a minute
    npm run typecheck      # or one at a time: lint, typecheck, check:data, test, e2e

| Check | Lives in | Stops |
| --- | --- | --- |
| Types | `types/`, JSDoc in `index.html` | undeclared variables, wrong arguments, `TEAMS[m.home]` on a slot that is still "1A", typos in `MATCHES` |
| Lint | `eslint.config.mjs` | dates read in the viewer's timezone, raw `localStorage`, fetchers that skip retry or overwrite data |
| Data check | `scripts/check-data.mjs` | published matches or scores disappearing, impossible scores, teams in the wrong knockout slot |
| Script tests | `test/unit/` | in-play, withheld and flapping scores, shootouts, slot filling, rate limits, push races, dead links |
| Browser tests | `test/e2e/` | see below |
| Dependabot | `.github/dependabot.yml` | deprecated GitHub Actions |

`every-view.spec.mjs` opens every view, tab, team page and match card in every phase of the
tournament, on phone and desktop. It fails on any error, 404, leaked `undefined`, clipped team code,
sideways scroll or two views at once. It reads the list of views from the app, so a new view is
covered without touching the test. The other specs hold one test per promise that was broken before.

The browser tests use a made-up tournament and a fixed clock, never `data/`, so neither the data bot
nor the calendar can turn them red.

## The data bot

Its commits skip CI, so `update-data.yml` runs the data check itself. A file that is invalid or has
lost matches is put back to its last good version, the healthy files are still published, and the
run goes red.

## When something breaks anyway

Prefer the first of these that would have caught it:

1. a narrower type in `types/app.d.ts`
2. a lint rule, with a message that names the right helper
3. a rule in `expectHealthy` (`test/helpers/app.mjs`), which then covers every view
4. one test for that one behaviour

Then undo the fix and check that the guard fails. A guard that has never failed proves nothing.

## Known gaps

* A tournament the results API does not cover. No check here can see that in advance.
* The focus box some browsers draw around a clicked country on the map.
* `goTab()` calling `route()` itself. It used to break scrolling. Today it has no visible effect, so no test notices.
