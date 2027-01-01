// Build a local artifact. Nothing here invokes npm publish or changes the checkout.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  constants,
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expected } from "./check-pack.mjs";

const manifest = JSON.parse(await readFile("package.json", "utf8"));
assert.equal(manifest.private, true);
const stage = await mkdtemp(join(tmpdir(), "focusjourney-pack-"));
const raw =
  "https://raw.githubusercontent.com/GanstaPupok/focusjourney/main/media/";
try {
  for (const file of expected) {
    const dest = join(stage, file);
    await mkdir(dirname(dest), { recursive: true });
    if (file === "package.json") {
      delete manifest.private;
      await writeFile(dest, JSON.stringify(manifest, null, 2) + "\n");
    } else if (file === "README.md" || file === "docs/README.ru.md") {
      const source = await readFile(file, "utf8");
      const images = [
        ...source.matchAll(/!\[[^\]]*\]\((?:\.\.\/)?media\/([\w.-]+\.png)\)/g),
      ];
      assert.equal(images.length, file === "README.md" ? 5 : 1);
      let result = source;
      for (const [match, name] of images) {
        const content = await readFile(join("media", name));
        assert.equal(content.subarray(1, 4).toString(), "PNG");
        result = result.replace(
          match,
          match.replace(/\((?:\.\.\/)?media\//, "(" + raw),
        );
      }
      await writeFile(dest, result);
    } else await copyFile(file, dest);
  }
  const [pkg] = JSON.parse(
    execFileSync(
      process.execPath,
      [process.env.npm_execpath, "pack", "--ignore-scripts", "--json"],
      { cwd: stage, encoding: "utf8" },
    ),
  );
  assert.deepEqual(pkg.files.map((f) => f.path).sort(), expected.toSorted());
  assert.equal(pkg.filename, "focusjourney-" + manifest.version + ".tgz");
  await copyFile(
    join(stage, pkg.filename),
    pkg.filename,
    constants.COPYFILE_EXCL,
  );
  console.log("Local release candidate", pkg.filename);
} finally {
  await rm(stage, { recursive: true, force: true });
}
