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

## Package readiness

Keep the source manifest private to prevent accidental registry publication.
The release maintainer removes the guard only in a verified release artifact. Run
`npm run check:pack` to compare the npm dry run with the reviewed file list.
Keep src/cli.js executable in Git. Build with `npm pack` outside any tracked
release files, then install the local tgz in an empty ESM project.
Check --version, init, validate, the generated config, the record guide,
the Playwright Test example and type declarations. Install the matching
Playwright browsers separately. Test the packed artifact on each target OS
before claiming support. The npm archive excludes repository-only tests,
validation scripts and source examples. It includes the init templates.

Before any public registry release, verify the package name, owner access,
license, package contents, supported versions and authorization again.
Never commit registry configuration or credentials.

For a release candidate run `npm run pack:release` from a trusted clean
checkout. It validates the file list, prepares a temporary package without
the private flag, converts image links in both READMEs to raw GitHub main
URLs and writes a new tgz without overwriting a prior build. It does not
publish. Ordinary npm pack retains the checkout guard and relative links.
Verify all media at the matching public main revision before registry release.
The local source docs remain usable offline. The registry docs depend on
the public GitHub paths and may show newer screenshots as main changes.
