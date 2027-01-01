#!/usr/bin/env node
import { compare } from "./compare.js";
import { record } from "./record.js";
import { chromium, firefox, webkit } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { init, prepare, local } from "./config.js";
import { runJourney, renderReport } from "./index.js";
const args = process.argv.slice(2);
const help = () =>
  console.log(
    "Usage: focusjourney demo [--out DIR] [--browser ENGINE] (intentional control, exit 1)\n       focusjourney init [NEW_DIR] | validate CONFIG | --version | --help\n       focusjourney compare BEFORE.json AFTER.json (0 same, 1 changed, 2 invalid)\n       focusjourney record fixture.html --out draft.json\n       focusjourney <config.json> [--browser chromium|firefox|webkit] [--out DIR] [--executable-path FILE] [--allow-remote]\nUse --version for version. Only run against authorized test pages. Default permits local files and loopback HTTP(S) only. Exit 0 PASS, 1 FAIL/REVIEW, 2 configuration/runtime error.",
  );
if (args.length === 1 && args[0] === "--version") console.log("0.7.0");
else if (!args.length || args[0] === "--help") {
  help();
  process.exitCode = args.length ? 0 : 2;
} else
  try {
    if (args[0] === "compare") process.exitCode = await compare(args.slice(1));
    else if (args[0] === "record") await record(args.slice(1));
    else if (args[0] === "init") {
      if (args.length > 2 || args[1]?.startsWith("-"))
        throw Error("Usage: focusjourney init [NEW_DIR]");
      await init(args[1]);
    } else {
      const validate = args[0] === "validate";
      if (validate) args.shift();
      if (!args.length || args[0].startsWith("--"))
        throw Error("Expected config path");
      const demo = !validate && args[0] === "demo";
      const input = args.shift();
      const path = demo
        ? fileURLToPath(new URL("./demo/journeys.json", import.meta.url))
        : resolve(input);
      let out = demo ? "focusjourney-demo" : "focusjourney-report",
        engine = "chromium",
        executablePath,
        allowRemote = false;
      while (args.length) {
        const arg = args.shift();
        if (
          arg === "--out" &&
          args.length &&
          !args[0].startsWith("--") &&
          args[0].trim()
        )
          out = args.shift();
        else if (
          arg === "--executable-path" &&
          args.length &&
          !args[0].startsWith("--") &&
          args[0].trim()
        )
          executablePath = args.shift();
        else if (
          arg === "--browser" &&
          ["chromium", "firefox", "webkit"].includes(args[0])
        )
          engine = args.shift();
        else if (arg === "--allow-remote") allowRemote = true;
        else throw Error("Invalid argument: " + arg);
      }
      if (demo && allowRemote)
        throw Error("The built-in demo is local only. Remove --allow-remote.");
      const prepared = await prepare(path, allowRemote);
      if (validate)
        console.log(
          "Valid configuration (" +
            prepared.length +
            " journeys). CSS and page behavior require a browser run.",
        );
      else {
        if (engine !== "chromium" && executablePath)
          throw Error("--executable-path supports Chromium only");
        if (engine === "chromium") executablePath ??= process.env.CHROME;
        if (demo)
          console.log(
            "Local demo · expect one PASS and one intentional FAIL after Escape (exit 1).",
          );
        const browser = await { chromium, firefox, webkit }[engine]
          .launch({
            executablePath,
            headless: true,
            // Browsers may follow redirects without another Playwright route callback.
            // Send non-loopback traffic to a closed proxy as a second guard.
            ...(!allowRemote && {
              proxy: {
                server: "http://127.0.0.1:1",
                bypass: "localhost,127.0.0.1,[::1]",
              },
            }),
          })
          .catch((error) => {
            if (executablePath && error.message.includes("doesn't exist"))
              throw Error(
                "Browser executable not found. Check CHROME or --executable-path.",
              );
            if (error.message.includes("Executable doesn't exist"))
              throw Error(
                "Browser missing. Run npx playwright install " +
                  engine +
                  (engine === "chromium" ? " --only-shell" : "") +
                  " and retry.",
              );
            throw error;
          });
        const results = [];
        try {
          for (const { j, url } of prepared) {
            const ctx = await browser.newContext({
              serviceWorkers: "block",
              viewport: { width: 1000, height: 720 },
            });
            if (!allowRemote)
              await ctx.routeWebSocket("**/*", (ws) => ws.close());
            if (!allowRemote)
              await ctx.route("**/*", (route) => {
                const u = new URL(route.request().url());
                return local(u) ? route.continue() : route.abort();
              });
            try {
              const page = await ctx.newPage();
              const response = await page.goto(url.href, {
                waitUntil: "domcontentloaded",
                timeout: 15000,
              });
              if (response && !response.ok())
                throw Error("Page returned HTTP " + response.status());
              if (!allowRemote && !local(new URL(page.url())))
                throw Error("Unexpected non-local navigation");
              const result = await runJourney(page, j);
              if (!allowRemote && !local(new URL(page.url())))
                throw Error("Unexpected non-local navigation");
              result.browser = engine;
              results.push(result);
              console.log(result.status + " " + JSON.stringify(result.name));
              for (const step of result.steps)
                for (const finding of step.findings)
                  console.log(
                    "  Step " +
                      step.index +
                      " (" +
                      step.action +
                      ") " +
                      finding.code +
                      " — " +
                      finding.message,
                  );
            } finally {
              await ctx.close();
            }
          }
        } finally {
          await browser.close();
        }
        await mkdir(resolve(out), { recursive: true });
        await writeFile(
          resolve(out, "report.json"),
          JSON.stringify(results, null, 2) + "\n",
        );
        await writeFile(resolve(out, "report.html"), renderReport(results));
        process.exitCode = results.some((r) => r.status !== "PASS") ? 1 : 0;
        console.log("Report", resolve(out, "report.html"));
      }
    }
  } catch (e) {
    console.error("FocusJourney: " + e.message);
    process.exitCode = 2;
  }
