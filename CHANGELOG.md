# Changelog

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
