import { chromium } from "playwright";
import { realpath, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { runJourney } from "../src/index.js";

if (process.argv.length !== 3)
  throw Error("Pass the external app trees directory");
const root = await realpath(process.argv[2]);
const origin = "http://127.0.0.1:8765";
const types = {
  ".html": "text/html",
  ".json": "application/json",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".ico": "image/x-icon",
};
const apps = [
  {
    name: "TodoMVC ES5",
    directory: "todomvc",
    entry: "/examples/javascript-es5/dist/index.html",
    async prepare(page) {
      // Synthetic setup only. fill also focuses the input.
      await page.locator(".new-todo").fill("Sample task");
    },
    steps: [
      { press: "Enter", focus: ".new-todo" },
      { press: "Tab", focus: ".toggle-all" },
      { press: "Tab", focus: ".todo-list .toggle" },
      { press: "Tab", focus: '.filters a[href="#/"]' },
      { press: "Tab", focus: '.filters a[href="#/active"]' },
      { press: "Enter", focus: '.filters a.selected[href="#/active"]' },
      { press: "Shift+Tab", focus: '.filters a[href="#/"]' },
    ],
    verify: (page) =>
      page.evaluate(
        () =>
          document.querySelectorAll(".todo-list li").length === 1 &&
          location.hash === "#/active",
      ),
    wrong: ".new-todo",
  },
  {
    name: "Markdown Editor",
    directory: "markdown-editor",
    async prepare(page) {
      await page.waitForFunction(
        () =>
          window.editor?.lineCount() === 1 &&
          document.activeElement.closest(".CodeMirror"),
      );
    },
    steps: ["End", "Enter", "Home", "ArrowUp"].map((press) => ({
      press,
      focus: "textarea",
      within: ".CodeMirror",
    })),
    verify: (page) =>
      page.evaluate(
        () =>
          window.editor.lineCount() === 2 &&
          window.editor.getCursor().line === 0,
      ),
    wrong: "#logo",
  },
];

async function runApp(browser, app) {
  const directory = await realpath(path.join(root, app.directory));
  if (!directory.startsWith(root + path.sep))
    throw Error("Directory outside fixture root");
  const context = await browser.newContext({
    serviceWorkers: "block",
    acceptDownloads: false,
  });
  const start = performance.now();
  let errors = 0,
    missing = 0,
    blocked = 0;
  try {
    await context.routeWebSocket("**/*", (socket) => socket.close());
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || route.request().method() !== "GET") {
        blocked++;
        return route.abort();
      }
      let body, contentType;
      try {
        const file = await realpath(
          path.resolve(directory, "." + decodeURIComponent(url.pathname)),
        );
        contentType = types[path.extname(file)];
        if (
          !file.startsWith(directory + path.sep) ||
          !contentType ||
          !(await stat(file)).isFile()
        )
          throw Error("Not a fixture asset");
        body = await readFile(file);
      } catch {
        missing++;
        return route.fulfill({ status: 404, body: "Not found" });
      }
      return route.fulfill({ status: 200, body, contentType });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on("pageerror", () => errors++);
    await page.goto(origin + (app.entry ?? "/index.html"));
    await app.prepare(page);
    const setupMs = Math.round(performance.now() - start);
    const result = await runJourney(page, { name: app.name, steps: app.steps });
    const stateOK = result.status === "PASS" && (await app.verify(page));
    // Separate, deliberately wrong assertion. Never alter the application.
    const control = stateOK
      ? await runJourney(page, {
          name: "Deliberately wrong focus expectation",
          steps: [{ focus: app.wrong, timeoutMs: 0 }],
        })
      : null;
    const findings = (report) =>
      report?.steps.flatMap((s) => s.findings.map((f) => f.code)) ?? [];
    const controlCodes = findings(control);
    const detected =
      control?.status === "FAIL" &&
      controlCodes.length === 1 &&
      controlCodes[0] === "FOCUS_MISMATCH";
    console.log(
      JSON.stringify({
        app: app.name,
        setupMs,
        journeyMs: result.ms,
        steps: result.steps.length,
        status: result.status,
        findings: findings(result),
        stateOK,
        controlCodes,
        pageErrors: errors,
        missingLocal: missing,
        blockedRequests: blocked,
      }),
    );
    if (!stateOK || !detected || errors || missing) process.exitCode = 1;
  } finally {
    await context.close();
  }
}
const browser = await chromium.launch({ executablePath: process.env.CHROME });
try {
  console.log("Chromium", browser.version());
  for (const app of apps) {
    try {
      await runApp(browser, app);
    } catch {
      console.error(app.name, "setup or execution failed");
      process.exitCode = 1;
    }
  }
} finally {
  await browser.close();
}
