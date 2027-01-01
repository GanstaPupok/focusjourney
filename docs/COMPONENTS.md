# Local component checks

These three integrations exercise real npm distributions on small inert
HTML fixtures supplied by FocusJourney. They do not test production sites
or establish adoption by any project.

## Setup from the source tree

Use Node 20+ and a POSIX shell. Run these commands from the repository root.
The component manifest is private and separate from the runtime package.

```sh
npm ci --ignore-scripts
npm ci --prefix validation/components --ignore-scripts --no-audit --no-fund
npx playwright install chromium firefox webkit
```

The fixture lockfile pins the following packages. The package metadata and
LICENSE files of these versions identify MIT as the license.

| Package | Version | Use |
| --- | --- | --- |
| [bootstrap](https://www.npmjs.com/package/bootstrap/v/5.3.3) | 5.3.3 | Dropdown CSS and bundled JS |
| @popperjs/core | 2.11.8 | Bootstrap peer dependency installed by npm. The script uses the Bootstrap bundle. |
| [accordion-js](https://www.npmjs.com/package/accordion-js/v/3.3.4) | 3.3.4 | Accordion JS and CSS |
| [focus-trap](https://www.npmjs.com/package/focus-trap/v/7.6.5) | 7.6.5 | Trap activation, cycling and restoration |
| tabbable | 6.2.0 | UMD dependency of focus-trap |

## Run after setup

```sh
set -e
for browser in chromium firefox webkit; do
  FJ_BROWSER="$browser" node validation/components.mjs
done
```

Omit FJ_BROWSER for Chromium. CHROME can override the Chromium executable.
Each case uses a new browser context. Playwright injects local assets into
an in-memory document. The script blocks service workers, closes WebSockets
and aborts routed requests. No network access is needed after setup.

## Expectations

The script focuses each entry control directly. It checks each subsequent
focus state for 50 ms within a 1 s timeout. It does not test tabbing to the
initial control, visual layout or accessibility conformance.

| Fixture | Focus journey | Separate state check |
| --- | --- | --- |
| Bootstrap dropdown | Down opens the menu and lands on the first item. Down moves to the second. Escape restores the trigger. | Trigger reports collapsed and menu lacks the open class. |
| accordion-js | Down moves to the second header. Enter expands it. Home returns to the first. | Only the second section is active. Animation duration is set to zero. |
| focus-trap | Enter activates the trap. Shift+Tab wraps from first input to second. Tab wraps back. Escape restores the trigger. | The trap is inactive and unpaused. |

Each JSON line should show PASS, stateOK true, zero errors and zero blocked
requests. The ms field covers the journey only. After a successful state check,
a separate control deliberately expects focus on the wrong element. It must
produce exactly FOCUS_MISMATCH. No upstream source is changed. These controls
check the runner's response to a wrong expectation and do not identify
upstream defects. A setup error, unexpected result, page error or intercepted
network attempt makes the command exit with a nonzero status.
