import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
const engine = { chromium, firefox, webkit }[
  process.env.FJ_BROWSER ?? "chromium"
];
import { readFile } from "node:fs/promises";
import { validateJourney, runJourney, renderReport } from "../src/index.js";
let browser;
before(async () => {
  browser = await engine.launch({
    executablePath: engine === chromium ? process.env.CHROME : undefined,
    headless: true,
  });
});
after(async () => {
  await browser?.close();
});
const cfg = JSON.parse(
  await readFile(new URL("../examples/journeys.json", import.meta.url)),
);
for (const j of cfg.journeys)
  test(j.name, async () => {
    const p = await browser.newPage();
    try {
      await p.goto(
        new URL(j.url, new URL("../examples/journeys.json", import.meta.url))
          .href,
      );
      const r = await runJourney(p, j);
      assert.equal(
        r.status,
        j.name.includes("FAIL") ? "FAIL" : "PASS",
        JSON.stringify(r),
      );
      if (j.name.includes("escape"))
        assert.ok(
          r.steps.at(-1).findings.some((x) => x.code === "FOCUS_ESCAPED"),
        );
      if (j.name.includes("hidden"))
        assert.ok(
          r.steps.at(-1).findings.some((x) => x.code === "FOCUS_NOT_VISIBLE"),
        );
      if (j.name.includes("lost"))
        assert.ok(r.steps.at(-1).findings.some((x) => x.code === "FOCUS_LOST"));
    } finally {
      await p.close();
    }
  });
test("unreachable target respects Tab budget", async () => {
  const p = await browser.newPage();
  try {
    await p.goto(
      new URL("./fixtures/shop.html?mode=unreachable", import.meta.url).href,
    );
    const r = await runJourney(p, {
      name: "reach",
      steps: [{ reachable: "#outside", maxTabs: 4 }],
    });
    assert.equal(r.status, "FAIL");
    assert.equal(r.steps[0].tabs, 4);
    assert.ok(r.steps[0].findings.some((x) => x.code === "TARGET_UNREACHABLE"));
  } finally {
    await p.close();
  }
});
test("reachable target succeeds", async () => {
  const p = await browser.newPage();
  try {
    await p.goto(new URL("./fixtures/shop.html", import.meta.url).href);
    const r = await runJourney(p, {
      name: "reach",
      steps: [{ reachable: "#outside", maxTabs: 4 }],
    });
    assert.equal(r.status, "PASS");
    assert.equal(r.steps[0].tabs, 2);
  } finally {
    await p.close();
  }
});
test("open shadow root", async () => {
  const p = await browser.newPage();
  try {
    await p.goto(new URL("./fixtures/shadow.html", import.meta.url).href);
    const r = await runJourney(p, {
      name: "shadow",
      steps: [
        { press: "Tab", focus: "#first" },
        { press: "Tab", focus: "#inside", within: "#host" },
      ],
    });
    assert.equal(r.status, "PASS", JSON.stringify(r));
  } finally {
    await p.close();
  }
});
test("invalid selectors fail; no silent green", async () => {
  const p = await browser.newPage();
  try {
    await p.goto(new URL("./fixtures/shop.html", import.meta.url).href);
    const r = await runJourney(p, {
      name: "invalid",
      steps: [{ press: "Tab", focus: "[" }],
    });
    assert.equal(r.status, "FAIL");
    assert.ok(r.steps[0].findings.some((x) => x.code === "INVALID_SELECTOR"));
  } finally {
    await p.close();
  }
});
test("iframe is auditable as REVIEW, not PASS", async () => {
  const p = await browser.newPage();
  try {
    await p.setContent('<iframe srcdoc="<button>Inner</button>"></iframe>');
    await p.locator("iframe").contentFrame().locator("button").focus();
    const r = await runJourney(p, {
      name: "frame",
      steps: [{ expectNoFocusLoss: true }],
    });
    assert.equal(r.status, "REVIEW");
  } finally {
    await p.close();
  }
});
test("rejects invalid key and empty steps", () => {
  assert.throws(() =>
    validateJourney({ name: "invalid", steps: [{ press: "Control+X" }] }),
  );
  assert.throws(() => validateJourney({ name: "invalid", steps: [] }));
});
test("report HTML escapes untrusted labels", () => {
  const html = renderReport([
    {
      name: "<script>evil</script>",
      status: "PASS",
      steps: [],
      notRun: 0,
      ms: 1,
    },
  ]);
  assert.ok(!html.includes("<script>evil</script>"));
  assert.ok(html.includes("&lt;script&gt;evil&lt;/script&gt;"));
});
test("does not capture input values or page text", async () => {
  const p = await browser.newPage();
  try {
    await p.setContent(
      '<button id="a">PRIVATE_TEXT_DEMO</button><input id="b" value="PRIVATE_VALUE_DEMO">',
    );
    const r = await runJourney(p, {
      name: "privacy",
      steps: [
        { press: "Tab", focus: "#a" },
        { press: "Tab", focus: "#b" },
      ],
    });
    assert.equal(r.status, "PASS");
    const raw = JSON.stringify(r);
    assert.ok(!raw.includes("PRIVATE_TEXT_DEMO"));
    assert.ok(!raw.includes("PRIVATE_VALUE_DEMO"));
  } finally {
    await p.close();
  }
});
test("outside and visibility require actual focus unless explicitly allowed", async () => {
  const p = await browser.newPage();
  try {
    await p.setContent('<button>Start</button><div id="modal"></div>');
    for (const check of [{ outside: "#modal" }, { checkVisible: true }]) {
      const run = (allowBody) =>
        runJourney(p, {
          name: "body",
          steps: [{ ...check, allowBody, timeoutMs: 0 }],
        });
      assert.equal((await run(false)).status, "FAIL");
      assert.equal((await run(true)).status, "PASS");
    }
  } finally {
    await p.close();
  }
});
test("invalid companion selector stops Tab search before input", async () => {
  const p = await browser.newPage();
  try {
    await p.setContent("<button>Start</button>");
    const r = await runJourney(p, {
      name: "invalid",
      steps: [{ reachable: "button", within: "[" }],
    });
    assert.equal(r.steps[0].tabs, 0);
    assert.equal(r.steps[0].findings[0].code, "INVALID_SELECTOR");
  } finally {
    await p.close();
  }
});
test("slotted control belongs to composed container", async () => {
  const p = await browser.newPage();
  try {
    await p.setContent('<div id="host"><button>Start</button></div>');
    await p.evaluate(
      () =>
        (document
          .querySelector("#host")
          .attachShadow({ mode: "open" }).innerHTML =
          '<section id="panel"><slot></slot></section>'),
    );
    const r = await runJourney(p, {
      name: "slot",
      steps: [{ press: "Tab", within: "#panel", timeoutMs: 0 }],
    });
    assert.equal(r.status, "PASS");
  } finally {
    await p.close();
  }
});
test("reject ignored budget and ambiguous reachable timeout", () => {
  for (const step of [
    { press: "Tab", maxTabs: 1 },
    { reachable: "button", timeoutMs: 10 },
  ]) {
    assert.throws(() => validateJourney({ name: "invalid", steps: [step] }));
  }
});
test("a delayed blur cannot pass the default stability window", async (t) => {
  const p = await browser.newPage();
  t.after(() => p.close());
  await p.setContent(
    '<button id="a" onclick="setTimeout(()=>this.blur(),70)">one</button>',
  );
  await p.focus("#a");
  const r = await runJourney(p, {
    name: "blur",
    steps: [{ press: "Enter", focus: "#a" }],
  });
  assert.equal(r.status, "FAIL");
  assert.ok(
    r.steps[0].findings.some(
      (f) => f.code === "FOCUS_LOST" && f.message.includes("body"),
    ),
  );
});
test("wait for an animated target and delayed focus", async (t) => {
  const p = await browser.newPage();
  t.after(() => p.close());
  await p.setContent(`<button onclick="setTimeout(()=>{field.focus();field.style.opacity=1},80)">go</button>
 <input id="field" style="opacity:0;transition:opacity 80ms">`);
  await p.focus("button");
  const r = await runJourney(p, {
    name: "transition",
    steps: [
      {
        press: "Enter",
        focus: "#field",
        checkVisible: true,
        stableMs: 120,
        timeoutMs: 1500,
      },
    ],
  });
  assert.equal(r.status, "PASS");
  assert.ok(r.steps[0].ms >= 120);
});
test("REVIEW stops before another action enters an unsupported frame", async (t) => {
  const p = await browser.newPage();
  t.after(() => p.close());
  await p.setContent('<iframe srcdoc="<button>go</button>"></iframe>');
  await p.locator("iframe").contentFrame().locator("button").focus();
  const r = await runJourney(
    p,
    { name: "frame", steps: [{ expectNoFocusLoss: true }, { press: "Enter" }] },
    { continueOnFailure: true },
  );
  assert.equal(r.status, "REVIEW");
  assert.equal(r.notRun, 1);
});
test("reject invalid stability windows", () => {
  for (const s of [
    { focus: "body", stableMs: -1 },
    { focus: "body", stableMs: 501 },
    { reachable: "input", stableMs: 1 },
  ]) {
    assert.throws(
      () => validateJourney({ name: "bad", steps: [s] }),
      /stableMs/,
    );
  }
});
