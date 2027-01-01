import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const cli = fileURLToPath(new URL("../src/cli.js", import.meta.url));

async function fixture(t, html) {
  const cwd = await mkdtemp(join(tmpdir(), "record-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await writeFile(join(cwd, "PRIVATE.html"), html);
  const path = join(cwd, "draft.json");
  async function invoke(
    lines,
    args = ["record", "PRIVATE.html", "--out", "draft.json"],
  ) {
    const child = spawn(process.execPath, [cli, ...args], {
      cwd,
      timeout: 20000,
    });
    let log = "";
    for (const stream of [child.stdout, child.stderr])
      stream.on("data", (d) => {
        log += d;
      });
    child.stdin.on("error", () => {});
    child.stdin.end(lines + "\n");
    const code = await new Promise((resolve, reject) => {
      child.on("error", reject);
      child.on("close", resolve);
    });
    assert.doesNotMatch(log, /PRIVATE/);
    return { code, log };
  }
  return { invoke, path };
}

const ok = "TRUST\nopen close\nTab\nreview\nSAVE";
const button = '<button data-fj="open">PRIVATE</button>';
test("record exports only approved commands, requires a URL edit and supports replay", async (t) => {
  const { invoke, path } = await fixture(
    t,
    button +
      '<input id="PRIVATE" data-fj="close" value="PRIVATE"><div hidden>PRIVATE</div>',
  );
  const result = await invoke(
    "TRUST\nopen close\nTab\nTab\nShift+Tab\nreview\nSAVE",
  );
  assert.equal(result.code, 0, result.log);
  const raw = await readFile(path, "utf8");
  assert.doesNotMatch(raw, /PRIVATE/);
  const draft = JSON.parse(raw);
  assert.deepEqual(draft, {
    journeys: [
      {
        name: "Reviewed keyboard draft",
        steps: ["open", "close", "open"].map((m, i) => ({
          press: i === 2 ? "Shift+Tab" : "Tab",
          focus: '[data-fj="' + m + '"]',
          checkVisible: true,
        })),
      },
    ],
  });
  assert.equal((await invoke("", ["draft.json"])).code, 2);
  draft.journeys[0].url = "./PRIVATE.html";
  await writeFile(path, JSON.stringify(draft));
  assert.equal((await invoke("", ["draft.json"])).code, 0);
});
test("record requires consent, approved markers, allowed keys and final confirmation", async (t) => {
  const { invoke, path } = await fixture(t, button);
  for (const lines of [
    "NO",
    "TRUST\nPRIVATE",
    "TRUST\nopen\nPRIVATE",
    "TRUST\nopen\nTab\nreview\nNO",
  ]) {
    assert.equal((await invoke(lines)).code, 2);
  }
  await assert.rejects(readFile(path), { code: "ENOENT" });
  await writeFile(path, "existing");
  assert.equal((await invoke(ok)).code, 2);
  assert.equal(await readFile(path, "utf8"), "existing");
});
test("record stops on protected, unmarked, hidden and ambiguous focus", async (t) => {
  for (const html of [
    '<input type=password data-fj="open" value="PRIVATE">',
    '<button data-fj="PRIVATE">PRIVATE</button>',
    '<button style="opacity:0" data-fj="open">PRIVATE</button>',
    button + button,
  ]) {
    const { invoke, path } = await fixture(t, html);
    assert.equal((await invoke(ok)).code, 2);
    await assert.rejects(readFile(path), { code: "ENOENT" });
  }
});
test("record rejects URLs and local fixture requests never reach a loopback listener", async (t) => {
  let hits = 0;
  const server = createServer((_, res) => {
    hits++;
    res.end();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port + "/sample.html";
  const { invoke } = await fixture(
    t,
    button +
      '<img src="' +
      url +
      '"><script>fetch("' +
      url +
      '").catch(()=>{})</script>',
  );
  assert.equal(
    (await invoke(ok, ["record", url, "--out", "draft.json"])).code,
    2,
  );
  assert.equal((await invoke(ok)).code, 0);
  assert.equal(hits, 0);
});
