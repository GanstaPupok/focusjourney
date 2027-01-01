# Contributing

Follow the source setup in README.md. Reproduce the issue on a small inert
fixture. Add a regression test that fails before your fix and passes afterwards.
Keep external network calls and user data out of tests. Use plain CSS selectors.

Run `npm test`, `npm run demo:pass`, `npm run demo` (expected exit 1) and
`npm pack --dry-run`. Check the three intentional failures against docs/QA.md.
Update the declarations, lockfile, examples and documentation when relevant.

Describe the behavior change and tested environment in your pull request.
Include only material you can contribute under MIT. Exclude generated reports,
downloaded source trees and dependencies. See SECURITY.md for sensitive issues.
