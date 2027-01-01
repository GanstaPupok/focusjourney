// Only the two bundled synthetic journeys are eligible for capture.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtemp, readFile, rm, mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const dir = await mkdtemp(join(tmpdir(), "fj-demo-"));
const engine = process.env.FJ_BROWSER ?? "chromium";
const cli = fileURLToPath(new URL("../src/cli.js", import.meta.url));
const media = fileURLToPath(new URL("../media/", import.meta.url));
try {
  const child = spawnSync(
    process.execPath,
    [cli, "demo", "--browser", engine, "--out", dir],
    { encoding: "utf8", timeout: 30000 },
  );
  assert.equal(child.status, 1, child.stderr + child.stdout);
  const results = JSON.parse(await readFile(join(dir, "report.json")));
  assert.deepEqual(
    results.map((r) => r.status),
    ["PASS", "FAIL"],
  );
  for (const r of results) {
    assert.equal(r.browser, engine);
    assert.equal(r.notRun, 0);
    assert.deepEqual(
      r.steps.map((s) => s.action),
      ["Tab", "Enter", "Escape"],
    );
    assert.deepEqual(
      r.steps.slice(0, 2).map((s) => s.status),
      ["PASS", "PASS"],
    );
  }
  assert.deepEqual(
    results[1].steps[2].findings.map((f) => f.code),
    ["FOCUS_MISMATCH", "FOCUS_LOST"],
  );
  assert.equal(results[1].steps[2].actual.tag, "body");
  assert.equal(results[0].steps[2].actual.tag, "button");
  console.log(
    engine,
    "demo verified · restored focus and intentional loss on Escape",
  );
  if (process.argv.includes("--capture")) {
    assert.equal(engine, "chromium");
    await mkdir(media, { recursive: true });
    const browser = await chromium.launch({
      executablePath: process.env.CHROME,
    });
    try {
      const context = await browser.newContext({
        serviceWorkers: "block",
        viewport: { width: 1040, height: 720 },
      });
      const report = pathToFileURL(join(dir, "report.html")).href;
      const fixture = new URL("../src/demo/dialog.html", import.meta.url).href;
      const permitted = new Set([report, fixture, fixture + "?control"]);
      await context.route("**/*", (r) =>
        permitted.has(r.request().url()) ? r.continue() : r.abort(),
      );
      await context.routeWebSocket("**/*", (ws) => ws.close());
      const p = await context.newPage();
      await p.goto(report);
      assert.equal(await p.locator("section").count(), 2);
      await p.screenshot({ path: join(media, "report.png"), fullPage: true });
      await p.setViewportSize({ width: 360, height: 720 });
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await p.setViewportSize({ width: 620, height: 336 });
      for (const control of [false, true]) {
        await p.goto(fixture + (control ? "?control" : ""));
        for (const [key, name] of [
          ["Tab", "01-tab"],
          ["Enter", "02-enter"],
          ["Escape", control ? "04-control" : "03-return"],
        ]) {
          await p.keyboard.press(key);
          if (key === "Escape")
            await p.waitForFunction(() =>
              document.querySelector("output").textContent.includes("Escape"),
            );
          assert.equal(
            await p.evaluate(() => document.activeElement.id),
            key === "Enter"
              ? "done"
              : control && key === "Escape"
                ? ""
                : "review",
          );
          if (!control || key === "Escape")
            await p.screenshot({ path: join(media, name + ".png") });
        }
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}
