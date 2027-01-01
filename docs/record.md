# Record a local keyboard journey

Use this guided recorder to turn a sequence of navigation commands into
editable focus checks. It runs headless Chromium. You choose each command in
the terminal and see which approved marker has focus. It does not install a
listener for keyboard input or record your browser session.

## Try it

Save this standalone fixture as `sample.html` in a new local directory.

```html
<!doctype html>
<html lang="en">
<title>Sample</title>
<button data-fj="open" onclick="document.querySelector('dialog').showModal()">Open</button>
<dialog aria-label="Sample"><button data-fj="close" autofocus>Done</button></dialog>
</html>
```

From a Node project root, with the fixture there, run

```sh
npm install focusjourney
npx playwright install chromium --only-shell
npx --no-install focusjourney record sample.html --out draft.json
```

From the source checkout, use `node src/cli.js record sample.html --out draft.json` instead.

1. Review the fixture. Type `TRUST` only for a local, standalone test file
   with synthetic data and no secrets. The recorder never needs credentials.
2. Type `open close` to approve those two markers. The prompt lists the
   complete vocabulary. Use unique `data-fj` attributes on visible controls.
3. Enter `Tab`, `Enter`, then `Escape` on separate lines. Expect open, close,
   then open. The commands are case sensitive. Never paste personal data.
4. Type `review`. Check every command and destination. A recording may have
   captured a bug in your fixture. Type `SAVE` to write a new draft, or
   any other response to discard. The recorder refuses to replace a file.
5. Edit the JSON. Verify all assertions, change the journey name and add
   `"url": "./sample.html",` immediately before the journey's `"steps"`
   property. Until you add a URL the CLI rejects the draft.
6. Run `npx --no-install focusjourney draft.json` from the project root. Replay uses the
   normal CLI policy. Review the file again before running any replay.

## Scope

- Use only local paths and trusted files up to 1 MiB. No remote mode.
  The page is loaded into an empty, offline browser context with a restrictive
  content policy, request interception and blocked service workers. Scripts
  and styles must be inline. Browser controls are not a security sandbox.
  Enforce network isolation at the OS level when required.
- The recorder emits fixed key names, approved marker selectors and visibility
  checks. It never reads form values or page text to build a selector. There
  is no telemetry, screenshot, trace or network payload recording. Do not
  enter secrets at the terminal. Terminal echo and shell logging are external.
- Recording ends without creating a draft if a step has no unique approved
  visible marker, reaches a password input, triggers a dialog prompt, or uses
  a command outside the list. Restart after fixing the fixture. Up to 250
  steps. Use simple main-document controls only. No typing, frames, popups,
  multi-page flows or shadow-root support. Focus is sampled after two animation
  frames. Slow transitions may need hand-written steps and explicit waits.
