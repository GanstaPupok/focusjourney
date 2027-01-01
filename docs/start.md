# From npm to an existing Playwright project

Use Node 20+ and FocusJourney 0.6.0 or newer. Run these commands from the
project root. Skip init if you already have the starter. A compatible
CHROME executable can replace the Chromium download.

```sh
npm install -D focusjourney
npx playwright install chromium --only-shell
npx --no-install focusjourney init
npx --no-install focusjourney validate focusjourney/journeys.json
npx --no-install focusjourney focusjourney/journeys.json
```

Open focusjourney-report/report.html. Expect a passing dialog, menu and form.
To compare restored and lost focus on a separate fixture run
`npx --no-install focusjourney demo`. It returns 1 for the intentional
control. Open focusjourney-demo/report.html and follow the Needs attention
link. Use the key and the observed focus to distinguish a wrong destination
from losing focus to the body. Keep this control out of ordinary pass gates.

## Adapt one journey

1. Copy journeys.json beside the original, retain one journey and change
   its url to a trusted local page. Relative paths start at the JSON file.
2. Replace example IDs with stable test-owned selectors such as
   `[data-fj="open"]`. Avoid user text, generated classes and DOM positions.
3. State the destination after each key. Keep the first Tab when keyboard
   access to the widget matters. A press alone makes no assertion.
4. Validate and run your copy. Editor hints come from the adjacent Draft 7
   schema. Validation checks structure, key combinations, budgets and URL
   policy. Only a browser can check CSS and behavior. JSON diagnostics use
   zero-based indices. Report steps start at one.

## Existing Playwright Test suite

Save this example as `tests/focusjourney.spec.mjs` with the generated
`focusjourney/` directory at the repository root. In a new project install
`npm install -D @playwright/test` first. If Playwright versions differ,
install the browser required by your own runner as well. The API uses
your Page, navigation and network settings. The CLI local guard does not
apply to an API call. Use only reviewed fixtures.

```js
import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { runJourney } from 'focusjourney'

const file = new URL('../focusjourney/journeys.json', import.meta.url)
const { journeys } = JSON.parse(await readFile(file, 'utf8'))
for (const journey of journeys) {
  test(journey.name, async ({ page }) => {
    await page.goto(new URL(journey.url, file).href)
    const result = await runJourney(page, journey)
    const findings = result.steps.flatMap(step =>
      step.findings.map(f => step.index + ' ' + step.action + ' ' + f.code))
    expect(result.status, findings.join('\n')).toBe('PASS')
  })
}
```

Run `npx --no-install playwright test tests/focusjourney.spec.mjs`.
Use your existing setup and readiness checks for an application under test.
A test runner that specifies a full Chrome channel may need a full browser
installation instead of --only-shell.

## GitHub Actions

Commit your dependency manifest, lockfile and reviewed fixtures. This job
fails on FAIL, REVIEW or a setup error. Save it as
`.github/workflows/focusjourney.yml`. To run the spec instead of the CLI
replace the final command with the Playwright Test command above.

```yaml
name: Keyboard checks
on: [push, pull_request]
permissions:
  contents: read
jobs:
  focus:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - run: npx playwright install --with-deps chromium --only-shell
      - run: npx --no-install focusjourney validate focusjourney/journeys.json
      - run: npx --no-install focusjourney focusjourney/journeys.json
```

The job does not upload reports. Review any metadata and labels before
sharing. The FocusJourney source CI separately checks the expected control
with `npm run check:demo`. Never suppress all nonzero exits.

## Inspect a change against a baseline

Use a reviewed, sanitized baseline from the same engine, such as
`baseline/report.json`. Save it outside the current output directory.
Replace the final CLI run in the example above with the following steps
in a fresh runner. The normal test retains its exit status. The diagnostic
step runs even on test failure when a new report exists.

```yaml
      - run: npx --no-install focusjourney focusjourney/journeys.json --out current
      - name: Compare local results
        if: ${{ !cancelled() && hashFiles('current/report.json') != '' }}
        shell: bash
        run: |
          rc=0
          npx --no-install focusjourney compare baseline/report.json current/report.json || rc=$?
          if [ "$rc" -gt 1 ]; then exit "$rc"; fi
```

Here exit 1 means a difference worth inspecting, including a fix. Only
the test step decides whether the current behavior passed. Exit 2 from
compare fails the diagnostic because the files cannot be compared.
Review reports before storing them. No automatic cross-run downloads,
credentials or uploads are required.
