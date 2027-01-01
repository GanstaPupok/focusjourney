# Two local application checks

These are maintainer-run integration examples on pinned public source trees.
Neither app has adopted this package as a result of these checks. Do not
interpret the negative controls as reports about either project.

## Prepare reviewed fixtures

From the FocusJourney source root, after npm ci and Chromium setup, create
an empty directory outside the repository. In a POSIX shell with curl and tar,
download the two source archives without installing or running project scripts.

```sh
set -eu
APPS="$(mktemp -d)"
mkdir "$APPS/todomvc" "$APPS/markdown-editor"
curl -fLsS https://codeload.github.com/tastejs/todomvc/tar.gz/ff43b02e59dfa604386bb382034b2cd07c2bcd8a -o "$APPS/todomvc.tgz"
curl -fLsS https://codeload.github.com/jbt/markdown-editor/tar.gz/58aa8bfe18c5a30af2c6fb08221b00b841688dd9 -o "$APPS/markdown-editor.tgz"
for app in todomvc markdown-editor; do
  tar -xzf "$APPS/$app.tgz" --strip-components=1 -C "$APPS/$app"
done
```

Inspect the trees before running. Use only trusted local copies with no
extra files or secrets. In the same shell, run

```sh
node validation/apps.mjs "$APPS"
```

CHROME may point to a compatible local Chromium. The runner uses fresh
browser contexts, intercepts GET requests to a virtual loopback origin and
serves files from the selected tree. Other routed requests are aborted,
service workers are blocked and WebSockets are closed. No server or login
is needed. Use OS-level network isolation if required.

## What to look for

| Application | Setup | Expected keyboard behavior | Separate app check |
| --- | --- | --- | --- |
| [TodoMVC](https://github.com/tastejs/todomvc/tree/ff43b02e59dfa604386bb382034b2cd07c2bcd8a/examples/javascript-es5/dist) | Fill one synthetic task, focusing the input | Enter adds it, four Tabs reach Active via both toggles and All, Enter selects Active, Shift+Tab returns to All | Exactly one task and the Active route |
| [Markdown Editor](https://github.com/jbt/markdown-editor/tree/58aa8bfe18c5a30af2c6fb08221b00b841688dd9) | Wait for CodeMirror autofocus on its one-line default document | End, Enter, Home and ArrowUp retain focus in the editor | Two lines and cursor on the first line |

The editor uses an internal textarea for keyboard input. Its focus alone
cannot establish whether an edit succeeded. The separate state check uses
the pinned CodeMirror API. Two external XHRs to jsDelivr were blocked in
local editor runs. Remote features and spell checking are out of scope.
The TodoMVC setup skips keyboard access to the initial field.

After each successful workflow and app check, the runner asserts a deliberately
incorrect focus destination on the unchanged page. Each control must yield
only FOCUS_MISMATCH. These controls check sensitivity to an incorrect expectation,
without simulating real application defects. No defect rate can be inferred.

The command prints one JSON object per app. Expect PASS, stateOK true, 7 and 4
steps respectively, zero page errors and zero missing local files. Nonzero exit
means the setup, journey, state check, control or local asset check needs review.
setupMs measures routing, page creation, navigation and fixture preparation
after creating the context. journeyMs measures runJourney alone. Neither
measures human onboarding, fetching dependencies or browser launch. Record
browser versions and repeat locally before comparing timings.

## 0.5.0 local observations

On Linux with Node 24.24.0, Playwright 1.66.1 and Chromium 158.0.8127.0
three runs of each app completed all steps and state checks. No page errors
or missing local assets were observed. The deliberately wrong expectation
was caught in each run. The sample is too small for a reliability estimate.

| App | Setup range (ms) | Journey range (ms) | Blocked requests per run |
| --- | ---: | ---: | ---: |
| TodoMVC ES5 | 144–262 | 846–932 | 0 |
| Markdown Editor | 206–255 | 487–517 | 2 |

These are observations from one machine with default sampling intervals,
not performance targets. The original downloaded archive SHA-256 values were

- TodoMVC `22fd7c5251b636773561cc0ab606896f48c8dbcad80e79b427989bfc0e134718`
- Markdown Editor `7ff1df81ee7a1009dffcc3d451f03a5e91d75e28ca02c71b4f9674961118313b`

Use the commit IDs above to identify source revisions. Archive compression
and metadata may change independently of source content.
