# First run and integration

With Node 20+ in a Node project, run these commands in order. Browser download
time varies. If CHROME points to an installed compatible Chromium, skip
the browser installation step.

```sh
npm install focusjourney
npx playwright install chromium --only-shell
npx --no-install focusjourney init
npx --no-install focusjourney validate focusjourney/journeys.json
npx --no-install focusjourney focusjourney/journeys.json
```

Open focusjourney-report/report.html. All three local examples should pass.
To see a failure, change the final focus in the dialog journey to #done
and rerun the last command. Follow the FAIL link and inspect the failing
key, observed tag and finding. Restore #review.

The default starter directory must be new. Use `init new-folder` to change it.
The local Draft 7 schema supports editor completion. Validation checks structure,
key combinations, budgets and URL policy without launching a browser. Zero-based
journeys[i] and steps[j] locate errors in JSON. Reports use one-based steps.
Only a run can check CSS syntax, reachability and behavior.

## Replace one example

Point url at an authorized local app, remove the other journeys, and replace
the example IDs with stable selectors owned by your tests, for instance
`[data-fj="open"]`. Avoid user text, generated classes and long DOM paths.
Specify the result you want after each key. Keep the first Tab if reaching
the widget is part of the test. The examples demonstrate assertions and
are not complete widget implementations.

## Existing Playwright Test suite

Install `focusjourney` from npm as above and copy the starter directory
to the project root. The following ESM spec works with Playwright Test. Use
your existing page setup instead of goto when your application needs it.

```js
import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { runJourney } from 'focusjourney'

const config = new URL('./focusjourney/journeys.json', import.meta.url)
const { journeys } = JSON.parse(await readFile(config, 'utf8'))
for (const journey of journeys) {
  test(journey.name, async ({page}) => {
    await page.goto(new URL(journey.url, config).href)
    const result = await runJourney(page, journey)
    expect(result.status, JSON.stringify(result.steps)).toBe('PASS')
  })
}
```

## GitHub Actions

In a consumer project commit the dependency manifest and lockfile.
Commit the reviewed test fixtures.
Add these steps after checkout and setup-node. Only retain reports with
synthetic labels and safe metadata. No upload is required.

```yaml
- run: npm ci
- run: npx playwright install --with-deps chromium --only-shell
- run: npx --no-install focusjourney validate focusjourney/journeys.json
- run: npx --no-install focusjourney focusjourney/journeys.json
```

For this source repository, see .github/workflows/ci.yml.
