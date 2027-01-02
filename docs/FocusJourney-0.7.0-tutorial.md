# The dialog closed. Where did keyboard focus go?

Press Escape in a dialog. The overlay disappears. A test that checks only
whether the dialog is closed can pass even if the next keystroke goes to
the wrong place.

Here's a small experiment with one changed event handler, three keys and
two local reports. It uses a synthetic page. The failure is deliberate.

**Disclosure.** This tutorial was drafted with AI assistance for the
FocusJourney project. The deliberately broken fixture and the public npm
release were tested in a fresh local project, on Linux with Node 24 and
Chrome for Testing 151. FocusJourney is MIT-licensed.

## Get a baseline

Use a new directory with Node 20 or later. Install the published [FocusJourney 0.7.0](https://www.npmjs.com/package/focusjourney/v/0.7.0).
If Playwright's browser download is unavailable in your environment, you can
run `export CHROME=/path/to/chrome-headless-shell` to use an existing compatible
Chromium executable instead (the example was retested that way).

```sh
npm init -y
npm install -D focusjourney@0.7.0
npx playwright install chromium --only-shell
npx --no-install focusjourney init
npx --no-install focusjourney focusjourney/journeys.json --out before
```

You should get three passing journeys. We'll change just the dialog.
Open `focusjourney/dialog.html`. It has a button that calls
`showModal()` and a native dialog containing an autofocus button.

The first journey in `focusjourney/journeys.json` does the following.

| Key | What the test checks |
| --- | --- |
| Tab | The Review button has focus. |
| Enter | Done has focus inside the open dialog and passes a visibility check. |
| Escape | Focus is outside the dialog and back on Review. |

That last row makes two assertions. Checking only that focus is outside a
dialog leaves many other destinations available, including an unrelated
button. Checking for the trigger specifies where the user can continue.

## Change the page, keep the test

In the generated dialog.html, add these lines just before `</script>`.
The variable `modal` already exists.

```js
modal.addEventListener('close', () => {
  document.querySelector('#review').blur()
})
```

This handler deliberately removes focus after native restoration. Keep
the same selectors, journey names and keys. Run the next commands one at
a time. Each should exit with code 1 for a different reason.

```sh
npx --no-install focusjourney focusjourney/journeys.json --out after
npx --no-install focusjourney compare before/report.json after/report.json
```

The first command reports a failed assertion. The second reports a
difference. On Chromium the comparison printed

```text
Before #1 PASS -> after #1 FAIL
  Step 3: Escape PASS -> Escape FAIL FOCUS_LOST FOCUS_MISMATCH
chromium · changed journeys: 1 · current FAIL/REVIEW: 1
```

Open `after/report.html`. The dialog closed in both runs. In the second,
the active element was the page body. FOCUS_MISMATCH says the intended
button wasn't focused at the check. FOCUS_LOST describes where
focus ended up. The other two journeys still passed.

## Try a comparison that returns zero while the bug remains

Leave the handler in place and run the same broken page again. Use separate
commands because the first one still fails.

```sh
npx --no-install focusjourney focusjourney/journeys.json --out repeat
npx --no-install focusjourney compare after/report.json repeat/report.json
```

The comparison should now exit 0 with one current failure. A plain JSON
diff may still show different durations. The comparison joins journeys
by exact name and checks actions, step statuses, finding codes and the
number of skipped steps. It ignores timings and page metadata. It can't
tell whether a selector changed. Keep the input JSON under version control.

In CI, keep the ordinary test as the gate. Use the comparison to explain
what changed. A fix also produces a difference. If a run stopped before
writing a fresh report, don't compare stale output.

## Undo the control

Remove the added handler and run:

```sh
npx --no-install focusjourney focusjourney/journeys.json --out restored
npx --no-install focusjourney compare before/report.json restored/report.json
```

Expect three passes and zero differences.

The default assertion samples focus over a short window. It can miss a
brief transition or a later timer. In an application with a long closing
animation, check a reliable completion signal in your Playwright test.
Also test with a physical keyboard. A matching selector cannot tell you
whether a person can see the focus indicator.

The [source and test guide](https://github.com/GanstaPupok/focusjourney)
include the runnable starter. Use only reviewed local test pages with
synthetic data. Enter and Space can activate real controls.
