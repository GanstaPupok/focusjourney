/** FocusJourney: explicit keyboard contracts, never an accessibility certification. */
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const MAX_STEPS = 250;
const KEYS =
  /^(?:Tab|Shift\+Tab|Escape|Enter|Space|Arrow(?:Up|Down|Left|Right)|Home|End|PageUp|PageDown)$/;
const permitted = new Set([
  "label",
  "press",
  "focus",
  "within",
  "outside",
  "reachable",
  "maxTabs",
  "allowBody",
  "timeoutMs",
  "stableMs",
  "checkVisible",
  "expectNoFocusLoss",
]);
const checks = ["focus", "within", "outside", "reachable"];
export function validateJourney(journey) {
  if (
    !journey ||
    typeof journey.name !== "string" ||
    !journey.name.trim() ||
    !Array.isArray(journey.steps) ||
    !journey.steps.length ||
    journey.steps.length > MAX_STEPS
  )
    throw Error("A journey needs a name and 1–250 steps.");
  for (const [i, s] of journey.steps.entries()) {
    try {
      if (
        !s ||
        typeof s !== "object" ||
        Object.keys(s).some((k) => !permitted.has(k))
      )
        throw Error(
          "Unknown step property. Check schema.json at step " + (i + 1),
        );
      if (
        s.press !== undefined &&
        (typeof s.press !== "string" || !KEYS.test(s.press))
      )
        throw Error("Unsupported key at step " + (i + 1));
      for (const k of checks)
        if (s[k] !== undefined && (typeof s[k] !== "string" || !s[k].trim()))
          throw Error("Selector must be a non-empty string at step " + (i + 1));
      if (s.reachable && s.press)
        throw Error("reachable and press are exclusive");
      if (
        !s.press &&
        !checks.some((k) => s[k]) &&
        !s.expectNoFocusLoss &&
        !s.checkVisible
      )
        throw Error("Empty operation at step " + (i + 1));
      if (s.maxTabs !== undefined && !s.reachable)
        throw Error("maxTabs requires reachable");
      if (s.reachable && s.timeoutMs !== undefined)
        throw Error("Use maxTabs instead of timeoutMs for reachable");
      if (
        s.maxTabs !== undefined &&
        (!Number.isInteger(s.maxTabs) || s.maxTabs < 1 || s.maxTabs > 100)
      )
        throw Error("maxTabs must be 1–100");
      if (
        s.timeoutMs !== undefined &&
        (!Number.isInteger(s.timeoutMs) ||
          s.timeoutMs < 0 ||
          s.timeoutMs > 10000)
      )
        throw Error("timeoutMs must be 0–10000");
      if (
        s.stableMs !== undefined &&
        (s.reachable ||
          !Number.isInteger(s.stableMs) ||
          s.stableMs < 0 ||
          s.stableMs > (s.timeoutMs ?? 500))
      )
        throw Error(
          "stableMs needs 0–timeoutMs and cannot be used with reachable",
        );
      if (s.label !== undefined && typeof s.label !== "string")
        throw Error("label must be text");
      for (const k of ["allowBody", "checkVisible", "expectNoFocusLoss"])
        if (s[k] !== undefined && typeof s[k] !== "boolean")
          throw Error(k + " must be boolean");
    } catch (e) {
      throw Error("steps[" + i + "]: " + e.message);
    }
  }
  return journey;
}
async function inspect(page, step) {
  return page.evaluate(
    ({ focus, within, outside, reachable, allowBody }) => {
      let a = document.activeElement;
      while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
      if (["IFRAME", "FRAME", "OBJECT", "EMBED"].includes(a?.tagName))
        return {
          frame: true,
          tag: a.tagName.toLowerCase(),
          role: null,
          lost: false,
          hidden: false,
          offscreen: false,
          matches: {},
        };
      const parents = [];
      for (
        let el = a;
        el;
        el =
          el.assignedSlot || el.parentElement || el.getRootNode()?.host || null
      )
        parents.push(el);
      const matches = {};
      for (const [k, v] of Object.entries({
        focus,
        within,
        outside,
        reachable,
      })) {
        if (!v) continue;
        // CSS selectors only. Test composed ancestors separately; simple selectors pierce open shadows.
        try {
          document.createElement("span").matches(v);
          matches[k] =
            k === "within" || k === "outside"
              ? parents.some((el) => el.matches(v))
              : Boolean(a?.matches(v));
        } catch {
          matches[k] = null;
        }
      }
      const rect = a?.getBoundingClientRect();
      const hidden =
        parents.some((el) => {
          const s = getComputedStyle(el);
          return (
            el.hidden ||
            el.inert ||
            el.getAttribute("aria-hidden") === "true" ||
            s.display === "none" ||
            s.visibility === "hidden" ||
            s.visibility === "collapse" ||
            Number(s.opacity) === 0
          );
        }) ||
        !rect ||
        rect.width === 0 ||
        rect.height === 0;
      const clipped = Boolean(
        rect &&
        (rect.bottom <= 0 ||
          rect.right <= 0 ||
          rect.top >= innerHeight ||
          rect.left >= innerWidth),
      );
      const lost =
        !a ||
        (!allowBody && (a === document.body || a === document.documentElement));
      return {
        frame: false,
        tag: a?.tagName.toLowerCase() || null,
        role: a?.getAttribute("role") || null,
        lost,
        hidden,
        offscreen: clipped,
        matches,
      };
    },
    {
      focus: step.focus,
      within: step.within,
      outside: step.outside,
      reachable: step.reachable,
      allowBody: step.allowBody,
    },
  );
}
function findingsFor(meta, step) {
  if (meta.frame)
    return [
      {
        code: "FRAME_UNSUPPORTED",
        message:
          "Focus entered an embedded document or object; this version only evaluates the main frame and open shadow roots.",
        severity: "warning",
      },
    ];
  const issues = [];
  const fail = (code, message) =>
    issues.push({ code, message, severity: "error" });
  for (const [k, v] of Object.entries(meta.matches))
    if (v === null) fail("INVALID_SELECTOR", "Invalid CSS selector in " + k);
  if (step.focus && meta.matches.focus === false)
    fail("FOCUS_MISMATCH", "Focus did not reach the expected control.");
  if (step.within && meta.matches.within === false)
    fail("FOCUS_ESCAPED", "Focus left the expected container.");
  if (step.outside && meta.matches.outside === true)
    fail("FOCUS_NOT_RESTORED", "Focus remains inside an excluded container.");
  if (
    step.reachable &&
    !issues.some((i) => i.code === "INVALID_SELECTOR") &&
    meta.matches.reachable === false
  )
    fail(
      "TARGET_UNREACHABLE",
      "Expected control not reached within the Tab budget.",
    );
  if (
    (step.focus ||
      step.within ||
      step.reachable ||
      step.outside ||
      step.checkVisible ||
      step.expectNoFocusLoss) &&
    meta.lost
  )
    fail(
      "FOCUS_LOST",
      meta.tag === "body"
        ? "Focus is on the page body."
        : meta.tag === "html"
          ? "Focus is on the document root."
          : "No active element was found.",
    );
  if (step.checkVisible && (meta.hidden || meta.offscreen))
    fail(
      "FOCUS_NOT_VISIBLE",
      "Focused element is hidden, zero-sized, or fully outside viewport. Focus-ring contrast is not measured.",
    );
  return issues;
}
async function settled(page, step) {
  const budget = step.timeoutMs ?? 500;
  const end = performance.now() + budget;
  const asserted =
    step.focus ||
    step.within ||
    step.outside ||
    step.expectNoFocusLoss ||
    step.checkVisible;
  const windowMs = step.stableMs ?? (asserted && budget >= 250 ? 100 : 0);
  let since;
  for (;;) {
    const meta = await inspect(page, step);
    const findings = findingsFor(meta, step);
    if (meta.frame || findings.some((f) => f.code === "INVALID_SELECTOR"))
      return { meta, findings };
    const now = performance.now();
    if (findings.length) since = undefined;
    else {
      since ??= now;
      if (now - since >= windowMs) return { meta, findings };
    }
    if (now >= end) {
      if (!findings.length)
        findings.push({
          severity: "error",
          code: "FOCUS_UNSTABLE",
          message:
            "The expectation matched too late to confirm its stability. Check transition timing or increase timeoutMs.",
        });
      return { meta, findings };
    }
    await wait(Math.min(25, end - now));
  }
}
export async function runJourney(
  page,
  journey,
  { continueOnFailure = false } = {},
) {
  validateJourney(journey);
  const started = Date.now(),
    steps = [];
  for (const [index, step] of journey.steps.entries()) {
    const t = Date.now();
    let meta,
      findings = [],
      tabs;
    try {
      if (step.press) await page.keyboard.press(step.press);
      if (step.reachable) {
        tabs = 0;
        meta = await inspect(page, step);
        while (
          !meta.matches.reachable &&
          !meta.frame &&
          !Object.values(meta.matches).includes(null) &&
          tabs < (step.maxTabs ?? 30)
        ) {
          await page.keyboard.press("Tab");
          tabs++;
          // Give browser/framework a stable turn. No arbitrary clicks or text entry.
          await wait(20);
          meta = await inspect(page, step);
        }
        findings = findingsFor(meta, step);
      } else ({ meta, findings } = await settled(page, step));
    } catch {
      findings = [
        {
          code: "STEP_ERROR",
          message:
            "Browser operation failed; run in your own test runner for detailed browser errors.",
          severity: "error",
        },
      ];
    }
    const status = findings.some((x) => x.severity === "error")
      ? "FAIL"
      : findings.length
        ? "REVIEW"
        : "PASS";
    steps.push({
      index: index + 1,
      label: step.label || "Step " + (index + 1),
      action: step.press || (step.reachable ? "Tab search" : "assert"),
      status,
      findings,
      actual: meta
        ? {
            tag: meta.tag,
            role: meta.role,
            lost: meta.lost,
            hidden: meta.hidden,
            offscreen: meta.offscreen,
          }
        : null,
      ...(tabs === undefined ? {} : { tabs }),
      ms: Date.now() - t,
    });
    if (status === "REVIEW" || (status === "FAIL" && !continueOnFailure)) break;
  }
  return {
    schemaVersion: 1,
    name: journey.name,
    status: steps.some((s) => s.status === "FAIL")
      ? "FAIL"
      : steps.some((s) => s.status === "REVIEW")
        ? "REVIEW"
        : "PASS",
    steps,
    notRun: journey.steps.length - steps.length,
    ms: Date.now() - started,
    coverage:
      "Explicit keyboard contract only; no WCAG certification, screen-reader simulation, iframe recursion, or focus-ring contrast check.",
  };
}
const escape = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export function renderReport(results) {
  const counts = Object.fromEntries(
    ["PASS", "FAIL", "REVIEW"].map((k) => [
      k,
      results.filter((r) => r.status === k).length,
    ]),
  );
  const attention = results
    .map((r, i) =>
      r.status === "PASS"
        ? ""
        : `<a href="#journey-${i}">${escape(r.name)}</a>`,
    )
    .join("");
  const stepRow = (s, i) => {
    const actual = s.actual;
    const observed = actual
      ? [
          actual.lost ? "Focus lost" : actual.tag,
          actual.hidden ? "hidden" : "",
          actual.offscreen ? "offscreen" : "",
        ]
          .filter(Boolean)
          .join(" · ")
      : "";
    return `<li class="${escape(s.status)}"><div class="row">
    <span class="number">${i + 1}</span><kbd>${escape(s.action)}</kbd>
    <span class="label">${escape(s.label)}</span><small>${escape(observed)}</small>
    <strong>${escape(s.status)}</strong></div>
    ${s.findings.map((f) => `<p><code>${escape(f.code)}</code> ${escape(f.message)}</p>`).join("")}</li>`;
  };
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FocusJourney report</title><style>
*{box-sizing:border-box}
body{margin:0;padding:28px 4%;background:#f0f3fa;color:#172444;font:16px/1.45 system-ui,sans-serif;overflow-wrap:anywhere}
main{max-width:980px;margin:auto}
header,section{border-radius:16px;overflow:hidden}
header{background:#172444;color:white;padding:22px 26px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px}
.brand{letter-spacing:.14em;font-size:13px;color:#a9e8dc;font-weight:750}
h1{margin:4px 0 0;font-size:clamp(22px,4vw,30px);line-height:1.2}
.stats{display:flex;gap:22px;text-align:center;font-size:12px;font-weight:700}
.stats span{display:block;font-size:26px;line-height:1.2}
.PASS{color:#086456;--tint:#e1f6ef}
.FAIL{color:#a92343;--tint:#ffebef}
.REVIEW{color:#825100;--tint:#fff2d2}
.stats .PASS{color:#8ce4ce}.stats .FAIL{color:#ffadbf}.stats .REVIEW{color:#ffdb97}
nav{margin:18px 4px;font-size:15px}a{color:#263f99;margin-left:12px;text-underline-offset:3px}
section{background:white;border:1px solid #d5ddeb;margin:14px 0;scroll-margin-top:16px}
section:target{outline:3px solid #455bb3}
.title{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;padding:16px 22px}
h2{margin:0;font-size:19px;flex:auto}
small,footer,.number{color:#465672;font-size:14px}
.badge{font-size:12px;font-weight:800;letter-spacing:.05em;border-radius:6px;padding:5px 10px;background:var(--tint)}
ol{margin:0;padding:0;list-style:none}
li{border-top:1px solid #e0e6f0;padding:10px 22px}
li.FAIL,li.REVIEW{background:var(--tint)}
.row{display:grid;grid-template-columns:22px 106px 1fr minmax(100px,auto) 66px;align-items:center;gap:10px}
kbd{justify-self:start;border:1px solid #bcc7da;box-shadow:0 2px #d2dbea;border-radius:6px;padding:2px 9px;font:600 14px/1.45 monospace;color:#253659;background:white}
.label{color:#172444;font-weight:550}.row strong{text-align:right;font-size:13px}
li p{margin:8px 0 2px 32px;font-size:15px}
code{font-weight:700}footer{margin:18px 4px}
@media(max-width:690px){body{padding:12px}header,.title,li{padding:14px}.row{grid-template-columns:18px 1fr auto;gap:6px}.label{grid-column:2/-1}.row strong{grid-row:1;grid-column:3}.row small{grid-column:2/-1}li p{margin-left:0}.stats{gap:16px}}
</style><main><header><div><div class="brand">FOCUSJOURNEY · 0.7.0</div><h1>Keyboard journey report</h1></div>
<div class="stats">${Object.entries(counts)
    .map(([k, v]) => `<div class="${k}"><span>${v}</span>${k}</div>`)
    .join("")}</div></header>
${attention ? `<nav aria-label="Needs attention"><strong>Needs attention</strong>${attention}</nav>` : ""}
${results.map((r, i) => `<section id="journey-${i}"><div class="title"><span class="badge ${escape(r.status)}">${escape(r.status)}</span><h2>${escape(r.name)}</h2><small>${r.browser ? escape(r.browser) + " · " : ""}${r.steps.length} steps · ${escape(r.notRun)} not run · ${escape(r.ms)} ms</small></div><ol>${r.steps.map(stepRow).join("")}</ol></section>`).join("")}
<footer>PASS covers only the configured checks. Review labels and element metadata before sharing.</footer></main></html>`;
}
