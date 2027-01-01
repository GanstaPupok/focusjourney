import { chromium } from "playwright";
import { createInterface } from "node:readline";
import { lstat, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

// Keep both input and output vocabularies closed. Never derive selectors from a page.
const markers =
  "open close save cancel menu first last next back item option toggle confirm submit help panel dialog start end field note name email address search choice one two three".split(
    " ",
  );
const keys =
  "Tab Shift+Tab Escape Enter Space ArrowUp ArrowDown ArrowLeft ArrowRight Home End PageUp PageDown".split(
    " ",
  );
const policy =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'; frame-src 'none'; object-src 'none'";

async function focused(page, allowed) {
  // Return an index only. Never serialize page strings, DOM attributes or values.
  return page.evaluate((tokens) => {
    const el = document.activeElement;
    if (
      !el ||
      el === document.body ||
      el === document.documentElement ||
      el.matches(
        "iframe,object,embed,input[type=password],input[type=hidden],input[type=file],[autocomplete*=password i],[autocomplete*=one-time-code i]",
      ) ||
      el.shadowRoot ||
      el.isContentEditable
    )
      return -1;
    for (let node = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (
        node.hidden ||
        node.inert ||
        node.matches("[aria-hidden=true i]") ||
        style.display === "none" ||
        style.visibility !== "visible" ||
        Number(style.opacity) === 0
      )
        return -1;
    }
    const rect = el.getBoundingClientRect();
    if (
      !rect.width ||
      !rect.height ||
      rect.bottom <= 0 ||
      rect.right <= 0 ||
      rect.top >= innerHeight ||
      rect.left >= innerWidth
    )
      return -1;
    return tokens.findIndex((token) => {
      const matches = document.querySelectorAll('[data-fj="' + token + '"]');
      return matches.length === 1 && matches[0] === el;
    });
  }, allowed);
}

async function capture(html, allowed, next) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME,
    headless: true,
    proxy: { server: "http://127.0.0.1:1" },
    args: [
      "--disable-background-networking",
      "--dns-prefetch-disable",
      "--host-resolver-rules=MAP * ~NOTFOUND",
    ],
  });
  try {
    const context = await browser.newContext({
      offline: true,
      serviceWorkers: "block",
      acceptDownloads: false,
      viewport: { width: 1000, height: 720 },
    });
    await context.route("**/*", (r) => r.abort());
    await context.routeWebSocket("**/*", (ws) => ws.close());
    const page = await context.newPage();
    let interrupted = false;
    const interrupt = () => {
      interrupted = true;
    };
    context.on("page", interrupt);
    page.on("framenavigated", interrupt);
    page.on("dialog", async (d) => {
      interrupt();
      await d.dismiss().catch(() => {});
    });
    await page.setContent(
      '<!doctype html><meta http-equiv="Content-Security-Policy" content="' +
        policy +
        '">' +
        html,
      { timeout: 5000 },
    );
    const steps = [];
    console.log(
      "Enter one command per line. Commands: " +
        keys.join(" ") +
        ". Type review to finish.",
    );
    for (;;) {
      const press = await next("Command?");
      if (interrupted) throw Error();
      if (press === "review" && steps.length) return steps;
      if (!keys.includes(press) || steps.length >= 250 || interrupted)
        throw Error();
      await page.keyboard.press(press);
      // Observe after a paint. For long transitions review assertions manually.
      await page.evaluate(
        () =>
          new Promise((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          ),
      );
      const index = await focused(page, allowed);
      if (
        interrupted ||
        !Number.isInteger(index) ||
        index < 0 ||
        index >= allowed.length
      )
        throw Error();
      const focus = '[data-fj="' + allowed[index] + '"]';
      steps.push({ press, focus, checkVisible: true });
      console.log(steps.length, press, "→", focus);
    }
  } finally {
    await browser.close();
  }
}

export async function record(args) {
  const [fixture, flag, out] = args;
  if (
    args.length !== 3 ||
    flag !== "--out" ||
    !/\.html?$/i.test(fixture) ||
    !/\.json$/i.test(out) ||
    [fixture, out].some((p) => /^[a-z]+:|^[\\/]{2}/i.test(p))
  )
    throw Error(
      "Usage: focusjourney record fixture.html --out draft.json (local files only)",
    );
  const terminal = createInterface({
    input: process.stdin,
    terminal: false,
    crlfDelay: Infinity,
  });
  const lines = terminal[Symbol.asyncIterator]();
  async function next(prompt) {
    console.log(prompt);
    const line = await lines.next();
    if (line.done) throw Error();
    return line.value;
  }
  try {
    if (
      (await next(
        "Only trusted standalone synthetic fixtures without secrets. Type TRUST to run locally.",
      )) !== "TRUST"
    )
      throw Error();
    const selected = (
      await next(
        "List approved data-fj markers separated by spaces from: " +
          markers.join(" "),
      )
    ).split(" ");
    if (
      selected.some((m) => !markers.includes(m)) ||
      new Set(selected).size !== selected.length
    )
      throw Error();
    const path = resolve(fixture);
    const info = await lstat(path);
    if (!info.isFile() || info.size > 1024 * 1024) throw Error();
    const steps = await capture(await readFile(path, "utf8"), selected, next);
    const draft =
      JSON.stringify(
        { journeys: [{ name: "Reviewed keyboard draft", steps }] },
        null,
        2,
      ) + "\n";
    console.log(draft);
    if (
      (await next(
        "Review every assertion above. Type SAVE to create an incomplete draft.",
      )) !== "SAVE"
    )
      throw Error();
    await writeFile(out, draft, { flag: "wx", mode: 0o600 });
    console.log(
      "Draft created. Verify it, then add a local url to the journey before running.",
    );
  } catch {
    // Browser errors, filesystem errors and malformed input may contain private data.
    throw Error(
      "Recording stopped. Check consent, commands, Chromium, fresh output path and unique visible approved focus markers. See docs/record.md.",
    );
  } finally {
    terminal.close();
  }
}
