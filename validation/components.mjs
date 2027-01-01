import { chromium, firefox, webkit } from "playwright";
import { fileURLToPath } from "node:url";
import { runJourney } from "../src/index.js";

const fixtures = [
  {
    name: "Bootstrap dropdown",
    html: `<div class="dropdown">
      <button id="open" data-bs-toggle="dropdown" aria-expanded="false">Actions</button>
      <div class="dropdown-menu">
        <button class="dropdown-item" id="one">First</button>
        <button class="dropdown-item" id="two">Second</button>
      </div>
    </div>`,
    assets: [
      "bootstrap/dist/css/bootstrap.min.css",
      "bootstrap/dist/js/bootstrap.bundle.min.js",
    ],
    start: "#open",
    steps: [
      { press: "ArrowDown", focus: "#one", within: ".dropdown-menu.show" },
      { press: "ArrowDown", focus: "#two" },
      { press: "Escape", focus: "#open" },
    ],
    verify: () =>
      document.querySelector("#open").getAttribute("aria-expanded") ===
        "false" &&
      !document.querySelector(".dropdown-menu").classList.contains("show"),
    wrong: "#one",
  },
  {
    name: "accordion-js",
    html: `<div id="faq">${["First", "Second"]
      .map(
        (label) => `
      <div class="ac">
        <h2 class="ac-header"><button class="ac-trigger" data-panel="${label}">${label}</button></h2>
        <div class="ac-panel"><p>Panel ${label}</p></div>
      </div>`,
      )
      .join("")}</div>`,
    assets: [
      "accordion-js/dist/accordion.min.css",
      "accordion-js/dist/accordion.min.js",
    ],
    init: () => {
      new window.Accordion("#faq", { duration: 0 });
    },
    start: '[data-panel="First"]',
    steps: [
      { press: "ArrowDown", focus: '[data-panel="Second"]' },
      { press: "Enter", focus: '[data-panel="Second"][aria-expanded="true"]' },
      { press: "Home", focus: '[data-panel="First"]' },
    ],
    verify: () =>
      document.querySelectorAll("#faq .ac.is-active").length === 1 &&
      Boolean(
        document.querySelector('#faq .ac.is-active [data-panel="Second"]'),
      ),
    wrong: '[data-panel="Second"]',
  },
  {
    name: "focus-trap",
    html: `<button id="open">Start</button>
      <section id="panel"><input aria-label="First" id="one"><input aria-label="Second" id="two"></section>
      <button id="outside">After</button>`,
    assets: [
      "tabbable/dist/index.umd.min.js",
      "focus-trap/dist/focus-trap.umd.min.js",
    ],
    init: () => {
      const trap = window.focusTrap.createFocusTrap("#panel");
      window.testTrap = trap;
      document
        .querySelector("#open")
        .addEventListener("click", () => trap.activate());
    },
    start: "#open",
    steps: [
      { press: "Enter", focus: "#one", within: "#panel" },
      { press: "Shift+Tab", focus: "#two", within: "#panel" },
      { press: "Tab", focus: "#one", within: "#panel" },
      { press: "Escape", focus: "#open", outside: "#panel" },
    ],
    verify: () => window.testTrap.active === false && !window.testTrap.paused,
    wrong: "#outside",
  },
];

async function check(browser, fixture) {
  const context = await browser.newContext({
    serviceWorkers: "block",
    acceptDownloads: false,
  });
  let errors = 0,
    blocked = 0;
  try {
    await context.route("**/*", (route) => {
      blocked++;
      return route.abort();
    });
    await context.routeWebSocket("**/*", (socket) => {
      blocked++;
      return socket.close();
    });
    const page = await context.newPage();
    page.on("pageerror", () => errors++);
    page.setDefaultTimeout(5000);
    await page.setContent(fixture.html);
    for (const asset of fixture.assets) {
      const path = fileURLToPath(
        new URL("./components/node_modules/" + asset, import.meta.url),
      );
      if (asset.endsWith(".css")) await page.addStyleTag({ path });
      else await page.addScriptTag({ path });
    }
    if (fixture.init) await page.evaluate(fixture.init);
    await page.locator(fixture.start).focus();
    const result = await runJourney(page, {
      name: fixture.name,
      steps: fixture.steps.map((step) => ({
        ...step,
        stableMs: 50,
        timeoutMs: 1000,
      })),
    });
    const stateOK =
      result.status === "PASS" && (await page.evaluate(fixture.verify));
    const control = stateOK
      ? await runJourney(page, {
          name: "Wrong focus expectation",
          steps: [{ focus: fixture.wrong, timeoutMs: 0 }],
        })
      : null;
    const codes = (report) =>
      report?.steps.flatMap((step) => step.findings.map((f) => f.code)) ?? [];
    const controlCodes = codes(control);
    console.log(
      JSON.stringify({
        component: fixture.name,
        status: result.status,
        steps: result.steps.length,
        ms: result.ms,
        findings: codes(result),
        stateOK,
        controlCodes,
        errors,
        blocked,
      }),
    );
    if (
      !stateOK ||
      control?.status !== "FAIL" ||
      controlCodes.length !== 1 ||
      controlCodes[0] !== "FOCUS_MISMATCH" ||
      errors ||
      blocked
    )
      process.exitCode = 1;
  } finally {
    await context.close();
  }
}

const name = process.env.FJ_BROWSER ?? "chromium";
const engines = { chromium, firefox, webkit };
if (!Object.hasOwn(engines, name))
  throw Error("Choose chromium, firefox or webkit");
const browser = await engines[name].launch({
  executablePath: name === "chromium" ? process.env.CHROME : undefined,
});
try {
  console.log(name, browser.version());
  for (const fixture of fixtures) {
    try {
      await check(browser, fixture);
    } catch (error) {
      console.error(fixture.name, error.message);
      process.exitCode = 1;
    }
  }
} finally {
  await browser.close();
}
