# Reproduction and comparison

Run from the source root after the README setup. The candidate was checked on
Linux with Node 24.24.0, Playwright 1.66.1 and separately installed Chromium
158.0.8127.0 selected via CHROME. Browser and OS differences may affect focus.

## Local controls

`npm test` exercises the API and spawns the CLI. `npm run demo` should return
1 with three failures and three passes including integrations with a11y-dialog
8.1.5 and micromodal 0.4.10 on our own HTML. No transaction occurs.

Run `node validation/compare-axe.mjs`. For each of the first four journeys in
examples/journeys.json, the script opens a fresh Chromium page on shop.html,
runs the steps through the first failure or completion, injects axe-core 4.14.1
and calls axe.run(document) once with runOnly type tag and values wcag2a,
wcag2aa, wcag21a, wcag21aa. Each row represents a different final DOM state.

| Mode | Journey outcome | axe violations | axe incomplete |
| --- | --- | ---: | ---: |
| good | PASS after Escape | 0 | 0 |
| escape | FOCUS_ESCAPED on second Tab inside dialog | 0 | 0 |
| hidden | FOCUS_NOT_VISIBLE after Enter (opacity zero) | 0 | 0 |
| lost | FOCUS_MISMATCH and FOCUS_LOST after Escape | 0 | 0 |

All three defects are synthetic. FocusJourney knows the intended sequence
because the author specified it. The axe invocation receives the current
document without those expectations. Other rules, states, tools or versions
may differ. No general accuracy ranking follows from four examples.

## Six external examples

Use a new empty directory outside this repository. For each row download
the source archive from https://codeload.github.com/OWNER/REPO/tar.gz/COMMIT
and extract with one leading directory removed under the indicated name.
Review sources before execution. Use only these clean trees.

| Directory | GitHub repository | Commit |
| --- | --- | --- |
| apg | w3c/aria-practices | cd214bd34a458293874367971d546c7c08c0e5d7 |
| a11y | KittyGiraudel/a11y-dialog | b0c4f9e3d969cd440a8a11c94c06b0bb79b10b17 |
| micro | ghosh/micromodal | 0a46e81fca52a332a70d1b7d399d8fce47504a04 |

With FIXTURES set to the parent of the three directories, run

```sh
cp node_modules/a11y-dialog/dist/a11y-dialog.js "$FIXTURES/a11y/cypress/fixtures/"
mkdir -p "$FIXTURES/micro/dist"
cp "$FIXTURES/micro/src/index.js" "$FIXTURES/micro/dist/micromodal.es.js"
node validation/upstream-check.mjs "$FIXTURES"
```

The runner intercepts requests at a virtual loopback origin, serves local
files, aborts other routed origins and blocks service workers. Each case
uses a fresh 1200 × 850 context. It initializes A11yDialog for its fixture
and focuses each entry control programmatically. The path to that control
is outside the test. Exact paths, selectors and timing are in the runner.

| Example | Keys | Observed assertions |
| --- | --- | --- |
| APG dialog | Enter, Tab, Shift+Tab, Escape | Enter field, stay inside, return to trigger |
| APG manual tabs | Right, Space, End, Home | Move, select, last, first |
| APG accordion | Enter, Tab, Shift+Tab, Space | Expand, reach field, return, collapse |
| APG action menu | Down, Down, End, Escape | First, second, last, return |
| A11y Dialog instance | Enter, Tab, Escape | Enter, stay inside, return |
| MicroModal basic | Enter, Tab, Escape | Enter, stay inside, return |

All six passed with no observed page errors. These runs cover local examples
only. They establish neither adoption nor real application bugs or WCAG compliance.

## Installed restoration demo (0.6.0)

Run `npx --no-install focusjourney demo` in an installed project. The
bundled src/demo/journeys.json points at the same standalone local dialog
with and without the control flag. Both use Tab, Enter and Escape. Native
restoration returns to #review. The control blurs #review on close. Expect
one PASS and a FAIL on Escape with FOCUS_MISMATCH and FOCUS_LOST on body.
Exit 1 indicates that the CLI preserved the failure. Durations vary.

From a source checkout run `npm run check:demo` to verify the full result,
including exit status, keys and finding codes. Run `npm run capture:demo`
only in a trusted clean source checkout to regenerate the four PNG frames
and report in media/. That maintainer script accepts no page URL, launches
the bundled example and reads a fresh temporary report. Normal tests and
CLI usage never create screenshots. The report comes from the CLI run.
The individual frames use a second pass with the same keys and assertions
on the focused element in a compact viewport.
