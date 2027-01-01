# Changelog

## 0.7.0

- Compare two local CLI reports by journey name and step outcome. The bare
  command compare is reserved. Use ./compare for a file with that name.
- Add pinned, source-only keyboard checks for Bootstrap Dropdown, accordion-js
  and focus-trap with separate state checks and negative controls.
- Keep relative screenshots in the checkout and use public GitHub image URLs
  in the staged npm release. No screenshot binaries in the npm package.

## 0.6.0

- Run the bundled focus restoration exercise with focusjourney demo.
  The second run intentionally loses focus. The CLI returns 1 as usual.
- Show the triggering key with each CLI finding and align keys, targets and
  observations in the offline report. Add actionable setup errors.
- Check both demo outcomes and the exact failure in CI. Add real synthetic
  screenshots, npm quickstarts and a runnable Playwright Test example.
- The bare CLI argument demo is now reserved. Use ./demo for a config named demo.

## 0.5.1

- Document installation from the public npm registry in English and Russian.
- Clarify quick start, browser setup, recorder and CI commands for installed users.
- Keep the source publication guard; update only docs and version identifiers.

## 0.5.0

- Add two reproducible application journeys with independent app state checks
  and deliberately incorrect expectations as controls.
- Check the npm package file list in CI and include repository metadata,
  security guidance and release notes. The source guard prevents accidental publication; 0.5.0 was subsequently published to npm.

## 0.4.0

- Add Firefox and WebKit execution, report engine metadata and CI jobs.
- Check for a stable match over 100 ms on ordinary assertions with at least
  250 ms available. Set stableMs to 0 for the previous first-match behavior.
- Explain body, root and missing focus. Stop on unsupported embedded focus
  even when continueOnFailure is enabled.

## 0.3.0

- Add guided Chromium recording for standalone synthetic HTML using approved
  data-fj markers, explicit consent and review before writing an editable draft.
- Require a manual URL edit for replay. No raw typing or page values in drafts.

## 0.2.0

- Generate three runnable starter journeys and a local JSON schema with init.
- Validate config before launch and identify the failing journey and step.
- Add report navigation, observed focus metadata and CLI finding codes.

## 0.1.1

- Require real focus for outside and visibility assertions unless allowBody is set.
- Follow slots in open shadow trees. Stop Tab search on invalid companion CSS.
- Reject ignored maxTabs and timeoutMs combinations and unknown CLI config keys.
- Reject hosted files, embedded URL credentials, blank URLs and HTTP error pages.
  Add socket blocking, redirect guard, CLI tests and --version.
- Add a passing demo, pinned comparison harness, CI and contribution guidance.
  Rename the local package from focusjourney-poc to focusjourney. Keep npm publishing disabled.

## 0.1.0 (prototype)

- Initial keyboard contracts, Chromium CLI, offline reports and integration fixtures.
