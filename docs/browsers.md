# Browser and timing guide

Use Node 20 or newer (FocusJourney 0.5.x uses Playwright 1.66.1).
From a consumer project run

```sh
npm install focusjourney
npx playwright install chromium firefox webkit
npx --no-install focusjourney init
npx --no-install focusjourney focusjourney/journeys.json --browser chromium --out reports/chromium
npx --no-install focusjourney focusjourney/journeys.json --browser firefox --out reports/firefox
npx --no-install focusjourney focusjourney/journeys.json --browser webkit --out reports/webkit
```

Chromium remains the default. CHROME and --executable-path apply to Chromium.
Recording is Chromium-only. Each run creates a JSON and HTML report including
the selected engine. Local guards are best effort on every engine. Use only
trusted fixtures and isolate networking externally for strict offline runs.

## Asynchronous movement

```json
{"press":"Enter","focus":"#destination","checkVisible":true,"timeoutMs":1500,"stableMs":200}
```

The runner samples the assertions about every 25 ms until they hold across
the requested window. A mismatch resets the window. A final mismatch gives
the relevant finding. A late match without enough observation time gives
FOCUS_UNSTABLE. Allow room for both the transition and the observation period.
The timeout is a polling budget. Browser operations can take additional time.

For assertions the default window is 100 ms with budgets of at least 250 ms.
Shorter budgets retain first-match behavior. Set stableMs to 0 explicitly
to opt out. Choose an integer up to timeoutMs (default 500 ms). The CLI checks
that relationship. The JSON schema checks the individual bounds. Bounded Tab
search uses its own sampling rule and rejects stableMs. A key alone imposes no
expectation. A broad selector can match several elements during the window.
Polling can miss brief changes and events after the window. Use application
readiness signals in Playwright for long or variable transitions.

A body, root or missing focus finding explains the final observed state.
Focus in an iframe or embedded object yields REVIEW and stops the journey
even in continueOnFailure mode. No further key is sent into that context.
Closed shadow roots cannot be distinguished reliably from ordinary hosts.

## Test matrix

Chromium runs the full suite on the CI matrix of Node 20, 22 and 24.
The additional jobs run the journey API suite and three CLI starters on
Node 24 with Playwright Firefox and WebKit. These are Linux browser engines.
They do not establish Safari, iOS, physical keyboard or assistive technology
compatibility. Check keyboard preferences on your target platform.
