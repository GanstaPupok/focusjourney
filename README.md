# FocusJourney 0.7.0

[Hands-on tutorial: reproduce and fix a keyboard focus regression](docs/FocusJourney-0.7.0-tutorial.md)

**Does focus return to the right button after Escape?** FocusJourney runs
keyboard journeys in Playwright and shows which key moved focus away from
its expected destination. Start with local examples, then use the same
checks in your own tests.

[npm](https://www.npmjs.com/package/focusjourney) · [По-русски](docs/README.ru.md) · [Playwright Test and CI](docs/start.md) · [Security](SECURITY.md)

## First run from npm

Use Node.js 20+ in a project with a package.json. In an empty folder start
with `npm init -y`. The commands below require FocusJourney 0.7.0 or newer.

```sh
npm install --save-dev focusjourney
npx playwright install chromium --only-shell
npx --no-install focusjourney init
npx --no-install focusjourney focusjourney/journeys.json
```

Expect **three PASS results** and exit 0. Open
`focusjourney-report/report.html` locally. The generated dialog, menu and
form are yours to edit. Try changing the last dialog expectation from
`#review` to `#done`, rerun, then restore it. Use
`npx --no-install focusjourney validate focusjourney/journeys.json` to check
configuration without launching a browser. Use `init new-folder` if the
default folder already exists.

## Watch focus return or disappear

```sh
npx --no-install focusjourney demo
```

This standalone demo needs no init. **Exit 1 is expected here.** Open
`focusjourney-demo/report.html`. Both journeys press the same three keys.
In the second, a deliberately inserted `blur()` removes focus after the
dialog closes. The control should fail at step 3 with `FOCUS_MISMATCH` and
`FOCUS_LOST`. A different outcome needs investigation.

| 1 · Tab reaches the button | 2 · Enter opens the dialog |
| --- | --- |
| ![Review schedule has a green focus outline](media/01-tab.png) | ![Done has focus in the open dialog](media/02-enter.png) |
| **3 · Escape restores focus** | **3 · Escape in the intentional control** |
| ![Focus returns to Review schedule](media/03-return.png) | ![The control removes focus and the outline disappears](media/04-control.png) |

![Actual Chromium report showing one pass and the intentional failure after Escape](media/report.png)

The screenshots use only the bundled synthetic page. Normal CLI runs save
HTML and JSON without taking screenshots. This exercise shows a known
failure in our example. It makes no claim about another application.

Use `--out DIR` for separate reports. Reusing a directory replaces its
report files. For CI use the passing starter or your reviewed configuration.
[Set up a Playwright Test spec and GitHub Actions](docs/start.md).

## Compare two CLI reports

Save each run in a different directory. These commands use the local
starter from init. Run the second command after the change under review.

```sh
npx --no-install focusjourney focusjourney/journeys.json --out before
npx --no-install focusjourney focusjourney/journeys.json --out after
npx --no-install focusjourney compare before/report.json after/report.json
```

**0 means unchanged, 1 means different (including fixes), 2 means invalid
input.** The final count of current FAIL/REVIEW journeys includes unchanged
failures. Keep the ordinary test exit status as your CI gate. The comparison
is a separate diagnostic. Compare fresh artifacts only. An interrupted run
may leave an older report in the output directory.

Use schema v1 CLI reports from the same browser engine with unique journey
names. A rename appears as a removal and an addition. The numbers refer to
one-based positions in the two reports. The comparison checks actions, step
statuses, finding codes and skipped step counts. It ignores order of journeys,
durations, labels, tab counts and DOM observations. Reports omit selectors,
so unchanged results cannot prove the test or the destination stayed the same.

The command reads two local JSON files (up to 16 MiB each) without launching
a browser. It prints no names, labels or page data. [CI example](docs/start.md).

## Cross-browser runs

Pass `--browser firefox` or `--browser webkit` after the configuration file
to run the same journey on another Playwright engine. Chromium is the default.
See [browser setup, async timing and test matrix](docs/browsers.md).

## Guided recording

After init, try `npx --no-install focusjourney record focusjourney/dialog.html --out focusjourney/draft.json`.
Follow [the recording guide](docs/record.md). Approve only `open close` for this
example. Enter Tab, Enter, Escape and review on separate lines. Check the
preview before SAVE. Add `"url": "./dialog.html",` to the journey only after
reviewing every assertion. Replay with `npx --no-install focusjourney focusjourney/draft.json`.

Commands come from a terminal menu. There is no system keyboard listener.
Recording requires a trusted, synthetic standalone page and uses an offline
Chromium context. The regular CLI controls replay.

## Quick start from source

Requires Node.js 20+ and a Playwright Chromium browser. From the project root:

```sh
npm ci
npx playwright install chromium --only-shell
npm test
npm run demo:pass
```

Open `demo-output/pass/report.html` for the passing example. Run `npm run demo` to include three intentionally broken workflows (exit 1). Open `demo-output/report.html` or read `demo-output/report.json`. The A11y Dialog and MicroModal fixtures integrate the actual open-source packages as dev dependencies, using our own inert HTML pages. No commercial app code or real customer data is included.

If using a separately installed Chromium, set `CHROME` to its executable path before running tests or use `--executable-path` with the CLI.

## Integrate with Playwright

Install `focusjourney` from npm in your ESM project. Use
`npx --no-install focusjourney --help` to inspect the CLI.
The package includes the runtime, starter templates and documentation.
Repository-only examples, tests and validation scripts require the source
checkout. To test a local build instead, run `npm pack` from source and install
the resulting tarball. The source manifest retains a private guard; the
reviewed registry artifact is deliberately published without it.

Given a Playwright Page named `page` already on the generated dialog.html, use

```js
import { runJourney } from 'focusjourney';
import assert from 'node:assert/strict';

const result = await runJourney(page, {
  name: 'Review the schedule without a mouse',
  steps: [
    { press: 'Tab', focus: '#review', checkVisible: true },
    { press: 'Enter', within: 'dialog[open]', label: 'Focus moves into the dialog' },
    { press: 'Escape', focus: '#review', outside: 'dialog' }
  ]
});
assert.equal(result.status, 'PASS', JSON.stringify(result));
```

The caller controls page navigation, network policy and setup. Use synthetic data. There is no crawler, no built-in telemetry, and no interaction beyond explicitly configured keys and bounded Tab search. Do not send Enter/Space on real checkout, delete or publish controls.

## CLI

```sh
npx --no-install focusjourney focusjourney/journeys.json --out demo-output
```

Configuration: `{"journeys":[{"name":"example","url":"./fixture.html","steps":[{"press":"Tab","focus":"#button"}]}]}`.
The built-in demo uses local files and refuses --allow-remote. Use ./demo for a configuration file named demo. URL paths resolve relative to the config. Local files and HTTP(S) on localhost, 127.0.0.1 and [::1] are permitted by default. Local mode closes WebSockets and blocks service workers; remote targets require `--allow-remote` and authorization. The standalone CLI starts a fresh browser context per journey. Non-local HTTP(S) requests are blocked by default. Use trusted fixtures only. See SECURITY.md for limitations.

| Step | Purpose |
| --- | --- |
| `press` | Tab, Shift+Tab, Escape, Enter, Space, arrows, Home/End/PageUp/PageDown |
| `focus` | Focus matches the given CSS selector (including simple selectors in open shadow roots) |
| `within` / `outside` | Focus is in/outside a container, including self and assigned slots |
| `reachable` | Tab at most `maxTabs` times to reach a control, default 30, max 100 |
| `expectNoFocusLoss` | Reject missing focus or focus on body/document root |
| `checkVisible` | Flag hidden, off-screen or zero-sized focused elements; not a focus-ring contrast test |
| `stableMs` | Require matching samples over a window. Default 100 ms for assertion budgets of at least 250 ms, otherwise 0. Incompatible with reachable. |
| `timeoutMs` | Wait for an expected state (default 500ms, bounded to 10 seconds, incompatible with reachable) |

Use 1–100 journeys of 1–250 steps. A step may include a string `label`.
A press alone sends input with no focus expectation. Assertions poll for a stable match and may miss changes between samples or after the window. Tab search includes
the current element and samples about 20 ms after each Tab. Use `maxTabs`
only with `reachable`. An outside assertion can pass for an absent container.
Combine it with an explicit destination to verify restoration.

Steps may combine checks; `reachable` cannot be combined with `press`. Checks use native CSS selectors; Playwright-specific selector extensions are not accepted. Main-frame open shadow roots are supported; iframe focus is REVIEW rather than a false pass. Native tab order may differ by browser and OS. Explicitly use `allowBody` only if focus on body is intentional. Results stop at first failure by default; API option `continueOnFailure` gives more observations, but a failed step may invalidate later preconditions. CLI exit codes: PASS=0, FAIL/REVIEW=1, config or runtime failure=2.

## Scope / limitations

- Explicit behavioral assertions; no general accessibility score, manual accessibility certification, screen-reader emulation or complete WCAG coverage.
- Visibility check is a heuristic for hidden/offscreen focus, not a measurement of outline visibility or contrast.
- Local checks cover Chromium, Firefox and WebKit on Linux. Screen readers and physical devices need separate testing.
- No form fields, DOM text, URL query, storage contents, network bodies, cookies or screenshots in the report. User-chosen scenario labels and browser-reported tag/role are recorded; review before sharing. User-controlled config is trusted. The CLI is for authorized local testing, not probing live systems.
- This is an early public release. The API may change before 1.0; see the changelog.

## Reproduce component checks

[Three small integrations](docs/COMPONENTS.md) exercise an actual Bootstrap
dropdown, accordion-js and focus-trap on synthetic pages. Each checks the
component state separately from keyboard focus. A deliberately incorrect
expectation is used as a control. No runtime dependency was added.

## Reproduce application checks

[Local TodoMVC and Markdown Editor examples](docs/APPS.md) include pinned
revisions, setup, assertions, separate state checks and timings. Use
`npm run test:apps -- "$APPS"` from source with the prepared trees. The two
intentionally wrong expectations are controls. These are maintainer runs.
No independent adoption or upstream defects are claimed.

To inspect the package from source run `npm run check:pack`, then `npm pack`.
The [package checklist](CONTRIBUTING.md) covers the local tarball.

## Choosing a tool

Use Playwright directly for application setup, custom locators, complex waits,
and assertions across frames. FocusJourney uses Playwright for input and
packages recurring focus checks as JSON steps with finding codes and offline
reports. A small Playwright test can implement the same assertions.
Rule-based scanners such as axe-core can examine a page for other issues,
including missing accessible names, without a hand-written focus journey.
Run both where appropriate. See [the four-state experiment](docs/QA.md).

Closed shadow internals, cross-root CSS combinators, occlusion, focus-ring
contrast and transient states are outside the checks. REVIEW means the
runner encountered an iframe or embedded object and stopped. CLI navigation errors return 2. Invalid CSS
detected during a step produces a finding and exit 1.

MIT licensed. See [contribution guidance](CONTRIBUTING.md).
