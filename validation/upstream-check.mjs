import { chromium } from "playwright";
import fs from "node:fs/promises";
import path from "node:path";
import { runJourney } from "../src/index.js";
if (!process.argv[2])
  throw Error("Provide the directory of clean upstream fixtures");
const root = await fs.realpath(process.argv[2]);
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const origin = "http://127.0.0.1:8765";
const apg = "/apg/content/patterns/";
const cases = [
  {
    name: "W3C APG dialog",
    url: apg + "dialog-modal/examples/dialog.html",
    start: "#ex1 > button",
    steps: [
      {
        press: "Enter",
        within: "#dialog1",
        focus: "#dialog1 input:first-of-type",
        label: "Initial focus enters dialog",
      },
      { press: "Tab", within: "#dialog1", label: "Tab stays in dialog" },
      {
        press: "Shift+Tab",
        within: "#dialog1",
        label: "Reverse Tab stays in dialog",
      },
      {
        press: "Escape",
        focus: "#ex1 > button",
        outside: "#dialog1",
        label: "Escape returns to origin",
      },
    ],
  },
  {
    name: "W3C APG manual tabs",
    url: apg + "tabs/examples/tabs-manual.html",
    start: "#tab-1",
    steps: [
      {
        press: "ArrowRight",
        focus: "#tab-2",
        label: "Arrow moves focus to next tab",
      },
      {
        press: "Space",
        focus: '#tab-2[aria-selected="true"]',
        label: "Space activates the tab",
      },
      { press: "End", focus: "#tab-4", label: "End moves to last tab" },
      { press: "Home", focus: "#tab-1", label: "Home moves to first tab" },
    ],
  },
  {
    name: "W3C APG accordion",
    url: apg + "accordion/examples/accordion.html",
    start: "#accordion2id",
    steps: [
      {
        press: "Enter",
        focus: '#accordion2id[aria-expanded="true"]',
        label: "Keyboard expands section",
      },
      {
        press: "Tab",
        focus: "#b-add1",
        within: "#sect2",
        label: "Reach the newly exposed field",
      },
      { press: "Shift+Tab", focus: "#accordion2id", label: "Return to header" },
      {
        press: "Space",
        focus: '#accordion2id[aria-expanded="false"]',
        label: "Space closes section",
      },
    ],
  },
  {
    name: "W3C APG action menu",
    url: apg + "menu-button/examples/menu-button-actions.html",
    start: "#menubutton1",
    steps: [
      {
        press: "ArrowDown",
        focus: "#menu1 li:first-child",
        within: "#menu1",
        label: "Open and focus first item",
      },
      {
        press: "ArrowDown",
        focus: "#menu1 li:nth-child(2)",
        label: "Next item",
      },
      { press: "End", focus: "#menu1 li:last-child", label: "Last item" },
      {
        press: "Escape",
        focus: "#menubutton1",
        outside: "#menu1",
        label: "Escape returns to button",
      },
    ],
  },
  {
    name: "A11y Dialog upstream instance fixture",
    url: "/a11y/cypress/fixtures/instance.html",
    start: "[data-a11y-dialog-show]",
    setup: "a11y",
    steps: [
      { press: "Enter", within: "#my-dialog", label: "Focus enters dialog" },
      { press: "Tab", within: "#my-dialog", label: "Focus stays inside" },
      {
        press: "Escape",
        focus: "[data-a11y-dialog-show]",
        outside: "#my-dialog",
        label: "Return to trigger",
      },
    ],
  },
  {
    name: "MicroModal upstream basic example",
    url: "/micro/tests/examples/basic.html",
    start: "#trigger",
    steps: [
      { press: "Enter", within: "#modal-1", label: "Focus enters dialog" },
      { press: "Tab", within: "#modal-1", label: "Focus remains in modal" },
      {
        press: "Escape",
        focus: "#trigger",
        outside: "#modal-1",
        timeoutMs: 1500,
        label: "Restore trigger after animation",
      },
    ],
  },
];
let results = [];
try {
  for (const c of cases) {
    const ctx = await browser.newContext({
      viewport: { width: 1200, height: 850 },
      serviceWorkers: "block",
    });
    await ctx.route("**/*", async (r) => {
      const u = new URL(r.request().url());
      if (u.origin !== origin) return r.abort();
      try {
        const f = await fs.realpath(
          path.resolve(root, "." + decodeURIComponent(u.pathname)),
        );
        if (!f.startsWith(root + path.sep)) return r.abort();
        const body = await fs.readFile(f);
        const contentType =
          {
            ".html": "text/html",
            ".js": "text/javascript",
            ".mjs": "text/javascript",
            ".css": "text/css",
            ".png": "image/png",
            ".svg": "image/svg+xml",
            ".json": "application/json",
          }[path.extname(f)] || "application/octet-stream";
        await r.fulfill({ status: 200, body, contentType });
      } catch {
        await r.fulfill({ status: 404, body: "Not found" });
      }
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    try {
      await page.goto(origin + c.url, { waitUntil: "domcontentloaded" });
      if (c.setup === "a11y")
        await page.evaluate(
          () => new window.A11yDialog(document.getElementById("my-dialog")),
        );
      await page.locator(c.start).focus({ timeout: 5000 });
      const result = await runJourney(page, c);
      results.push({ ...result, source: c.url, errors });
      console.log(
        result.status,
        c.name,
        JSON.stringify(result.steps.flatMap((s) => s.findings)),
        errors,
      );
    } catch (e) {
      console.log("SETUP ERROR", c.name, e.message);
      results.push({
        name: c.name,
        status: "REVIEW",
        steps: [],
        notRun: c.steps.length,
        ms: 0,
        setupError: e.message,
      });
    } finally {
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}
if (results.some((r) => r.status !== "PASS" || r.errors.length))
  process.exitCode = 1;
