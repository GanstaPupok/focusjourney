// Run with npm run check:pack. Inspect the npm file list without publishing.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
const manifest = JSON.parse(
  await readFile(new URL("../package.json", import.meta.url)),
);
assert.equal(
  manifest.private,
  true,
  "The source checkout must retain the private publication guard",
);
assert.equal(manifest.license, "MIT");
const [pkg] = JSON.parse(
  execFileSync(
    process.execPath,
    [
      process.env.npm_execpath,
      "pack",
      "--dry-run",
      "--ignore-scripts",
      "--json",
    ],
    { encoding: "utf8" },
  ),
);
assert.equal(pkg.version, manifest.version);
assert.equal(pkg.name, manifest.name);
export const expected = [
  "CHANGELOG.md",
  "CONTRIBUTING.md",
  "LICENSE",
  "README.md",
  "SECURITY.md",
  "package.json",
  "docs/APPS.md",
  "docs/COMPONENTS.md",
  "docs/FocusJourney-0.7.0-tutorial.md",
  "docs/browsers.md",
  "docs/QA.md",
  "docs/README.ru.md",
  "docs/record.md",
  "docs/start.md",
  "src/cli.js",
  "src/compare.js",
  "src/demo/dialog.html",
  "src/demo/journeys.json",
  "src/index.js",
  "src/index.d.ts",
  "src/config.js",
  "src/record.js",
  ...[
    "dialog.html",
    "form.html",
    "journeys.json",
    "menu.html",
    "schema.json",
  ].map((name) => "src/starter/" + name),
];
assert.deepEqual(pkg.files.map((f) => f.path).sort(), expected.sort());
assert.ok(
  pkg.files.find((f) => f.path === "src/cli.js").mode & 0o111,
  "CLI should be executable",
);
console.log(pkg.name, pkg.version, expected.length, "reviewed package files");
