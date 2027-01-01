import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
const cli = fileURLToPath(new URL("../src/cli.js", import.meta.url));
function invoke(...args) {
  return new Promise((resolve) =>
    execFile(
      process.execPath,
      [cli, ...args],
      { timeout: 25000 },
      (error, stdout, stderr) =>
        resolve({ code: error ? error.code : 0, stdout, stderr }),
    ),
  );
}
async function config(t) {
  const dir = await mkdtemp(join(tmpdir(), "focusjourney-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return async (url, steps = [{ press: "Tab" }], ...args) => {
    const file = join(dir, "config.json");
    await writeFile(
      file,
      JSON.stringify({ journeys: [{ name: "cli", url, steps }] }),
    );
    return { ...(await invoke(file, "--out", dir, ...args)), dir };
  };
}
test("CLI version and help", async () => {
  assert.equal((await invoke("--version")).stdout.trim(), "0.7.0");
  assert.match((await invoke("--help")).stdout, /Usage/);
  assert.equal((await invoke()).code, 2);
});
test("CLI rejects non-local, hosted files, credentials, missing option values and unsupported schemes", async (t) => {
  const run = await config(t);
  for (const url of [
    "https://example.invalid",
    "file://example.invalid/fixture",
    "file:////example.invalid/a",
    "http://user@localhost",
    "data:text/plain,x",
    "javascript:void(0)",
    "http://localhost.example.invalid",
    " ",
  ]) {
    const r = await run(url);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /Refusing URL|needs url/);
  }
  assert.match(
    (await run("fixture.html", undefined, "--out", "--allow-remote")).stderr,
    /Invalid argument/,
  );
});
async function serve(t, handler) {
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  return "http://127.0.0.1:" + server.address().port;
}
test("loopback allowed, blocked asset and socket observed, reports written", async (t) => {
  const run = await config(t);
  const url = await serve(t, (_, res) => {
    res.setHeader("content-type", "text/html");
    res.end(`<button id="ready">Start</button><script>
 const button=document.querySelector('button')
 const ws=new WebSocket('ws://127.0.0.1:'+location.port+'/ws')
 ws.onclose=()=>button.classList.add('closed')
 fetch('https://example.invalid/demo').catch(()=>button.classList.add('blocked'))
 button.focus()
 </script>`);
  });
  const r = await run(url, [
    { focus: "#ready.closed.blocked", timeoutMs: 3000 },
  ]);
  assert.equal(r.code, 0, r.stderr + r.stdout);
  assert.equal(
    JSON.parse(await readFile(join(r.dir, "report.json")))[0].status,
    "PASS",
  );
  assert.match(
    await readFile(join(r.dir, "report.html"), "utf8"),
    /Keyboard journey report/,
  );
  assert.equal((await run(url, [{ focus: "#missing", timeoutMs: 0 }])).code, 1);
});
test("HTTP error page cannot pass a key-only journey", async (t) => {
  const run = await config(t);
  const url = await serve(t, (_, res) => {
    res.writeHead(404);
    res.end("missing");
  });
  const r = await run(url);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /HTTP 404/);
});
test("remote redirect does not produce a successful report", async (t) => {
  const run = await config(t);
  const url = await serve(t, (_, res) => {
    res.writeHead(302, { Location: "https://example.invalid/" });
    res.end();
  });
  assert.equal((await run(url)).code, 2);
});
test("init is non-destructive, validate diagnoses the step, all three examples run", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "fj-starter-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const target = join(dir, "kit"),
    file = join(target, "journeys.json");
  assert.equal((await invoke("init", target)).code, 0);
  const config = JSON.parse(await readFile(file));
  assert.equal((await invoke("validate", file)).code, 0);
  const run = await invoke(file, "--out", dir);
  assert.equal(run.code, 0, run.stdout + run.stderr);
  assert.equal(JSON.parse(await readFile(join(dir, "report.json"))).length, 3);
  config.journeys[1].steps[2].pres = "Tab";
  await writeFile(file, JSON.stringify(config));
  assert.equal((await invoke("init", target)).code, 2);
  const bad = await invoke("validate", file);
  assert.equal(bad.code, 2);
  assert.match(bad.stderr, /journeys\[1\].*steps\[2\]/);
  await writeFile(file, '{"secret":"REDACTED_FIXTURE"');
  const broken = await invoke("validate", file);
  assert.equal(broken.code, 2);
  assert.doesNotMatch(broken.stderr, /REDACTED_FIXTURE/);
});
test("browser option rejects unsupported engines and non-Chromium executable overrides", async (t) => {
  const run = await config(t);
  assert.match(
    (await run("fixture.html", undefined, "--browser", "other")).stderr,
    /Invalid argument/,
  );
  assert.match(
    (
      await run(
        "fixture.html",
        undefined,
        "--browser",
        "webkit",
        "--executable-path",
        "ignored",
      )
    ).stderr,
    /Chromium only/,
  );
});
test("built-in demo has exactly one intentional focus restoration failure", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "fj-demo-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const run = await invoke("demo", "--out", dir);
  assert.equal(run.code, 1, run.stderr);
  assert.match(run.stdout, /Step 3 \(Escape\) FOCUS_LOST/);
  const results = JSON.parse(await readFile(join(dir, "report.json")));
  assert.deepEqual(
    results.map((r) => r.status),
    ["PASS", "FAIL"],
  );
  assert.deepEqual(
    results[1].steps.map((s) => s.status),
    ["PASS", "PASS", "FAIL"],
  );
  assert.deepEqual(
    results[1].steps[2].findings.map((f) => f.code),
    ["FOCUS_MISMATCH", "FOCUS_LOST"],
  );
  const html = await readFile(join(dir, "report.html"), "utf8");
  assert.match(html, /intentional control/);
  assert.match(html, /<kbd>Escape<\/kbd>/);
  assert.doesNotMatch(html, /<script|https?:\/\//i);
});
test("demo is local only and does not consume an arbitrary fixture", async () => {
  for (const arg of [
    "--allow-remote",
    "fixture.html",
    "https://example.invalid",
  ]) {
    const run = await invoke("demo", arg);
    assert.equal(run.code, 2);
  }
});
test("missing config and existing starter give recovery instructions", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "fj-missing-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const missing = await invoke("validate", join(dir, "absent.json"));
  assert.equal(missing.code, 2);
  assert.match(missing.stderr, /focusjourney init/);
  assert.doesNotMatch(missing.stderr, /ENOENT/);
  const exists = await invoke("init", dir);
  assert.equal(exists.code, 2);
  assert.match(exists.stderr, /Nothing overwritten/);
});
test("missing browser points to the specific install command", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "fj-no-browser-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const env = { ...process.env, PLAYWRIGHT_BROWSERS_PATH: dir };
  delete env.CHROME;
  const result = await new Promise((resolve) =>
    execFile(
      process.execPath,
      [cli, "demo", "--out", dir],
      { env, timeout: 10000 },
      (e, _, stderr) => resolve({ code: e?.code, stderr }),
    ),
  );
  assert.equal(result.code, 2);
  assert.match(result.stderr, /npx playwright install chromium --only-shell/);
  assert.ok(!result.stderr.includes(dir));
});
async function comparePair(t) {
  const dir = await mkdtemp(join(tmpdir(), "fj-compare-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "report.json"),
    next = join(dir, "next.json");
  assert.equal((await invoke("demo", "--out", dir)).code, 1);
  const rows = JSON.parse(await readFile(path));
  for (const [i, row] of rows.entries()) row.name = "PRIVATE" + i;
  await writeFile(path, JSON.stringify(rows));
  return async (edit) => {
    const copy = structuredClone(rows);
    const value = edit(copy) ?? copy;
    await writeFile(
      next,
      typeof value === "string" ? value : JSON.stringify(value),
    );
    const result = await invoke("compare", path, next);
    assert.doesNotMatch(result.stdout + result.stderr, /PRIVATE/);
    return result;
  };
}
test("compare ignores timings, labels and order while retaining known failures", async (t) => {
  const compare = await comparePair(t);
  const r = await compare((rows) => {
    rows[0].steps[0].label = "PRIVATE";
    rows[0].ms = 999;
    rows.reverse();
  });
  assert.equal(r.code, 0);
  assert.match(r.stdout, /changed journeys: 0 .*current FAIL\/REVIEW: 1/);
});
test("compare shows changed codes, fixes, additions and removals", async (t) => {
  const compare = await comparePair(t);
  const diff = await compare((rows) => {
    rows[1].steps[2].findings.pop();
  });
  assert.equal(diff.code, 1);
  assert.match(
    diff.stdout,
    /Step 3: Escape FAIL FOCUS_LOST FOCUS_MISMATCH -> Escape FAIL FOCUS_MISMATCH/,
  );
  const fixed = await compare((rows) => {
    rows[1] = { ...rows[0], name: rows[1].name };
  });
  assert.equal(fixed.code, 1);
  assert.match(fixed.stdout, /FAIL -> after #2 PASS/);
  const renamed = await compare((rows) => {
    rows[0].name = "PRIVATE NEW";
  });
  assert.equal(renamed.code, 1);
  assert.match(renamed.stdout, /Removed before #1/);
  assert.match(renamed.stdout, /Added after #1/);
});
test("compare rejects ambiguous, inconsistent, malformed and mismatched inputs", async (t) => {
  const compare = await comparePair(t);
  for (const edit of [
    (rows) => {
      rows[1].name = rows[0].name;
    },
    (rows) => {
      rows[1].status = "PASS";
    },
    (rows) => {
      rows[0].schemaVersion = 2;
    },
    (rows) => {
      rows[0].steps[0].action = "PRIVATE";
    },
    (rows) => {
      rows.forEach((r) => (r.browser = "webkit"));
    },
    () => "{PRIVATE",
    () => [],
    () => [null],
  ])
    assert.equal((await compare(edit)).code, 2);
  assert.equal(
    (await invoke("compare", "https://example.invalid", "x")).code,
    2,
  );
  assert.equal((await invoke("compare", "a")).code, 2);
});
