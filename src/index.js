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
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FocusJourney report</title><style>
*{box-sizing:border-box}body{overflow-wrap:anywhere;font-family:system-ui,sans-serif;background:#f4f6fb;color:#17233c;margin:0;padding:24px}main{max-width:1020px;margin:auto}h1{font-size:clamp(24px,5vw,36px);margin:0}p{line-height:1.55}.stats{display:flex;gap:12px;flex-wrap:wrap;margin:20px 0}.card,section{background:white;border:1px solid #dfe5ef;border-radius:12px;padding:18px}.card{flex:1;min-width:110px}.count{font-size:34px;font-weight:800}.PASS{color:#176846}.FAIL{color:#a2263b}.REVIEW{color:#855200}section{margin:12px 0}h2{font-size:18px;margin:0 0 8px}li{margin:8px 0;padding:8px 0;border-bottom:1px solid #dfe5ef}small{color:#4d5e75}ol{padding-left:22px}.badge{display:inline-block;font-size:12px;font-weight:800;border:1px solid currentColor;border-radius:6px;padding:3px 6px;margin-right:8px}</style>
<main><p><strong>FOCUSJOURNEY / 0.4.0</strong></p><h1>Keyboard journey report</h1><p>Tests run against explicit keyboard contracts. PASS means only the assertions in that scenario succeeded. This is not a full accessibility audit.</p><div class="stats">${Object.entries(
    counts,
  )
    .map(
      ([k, v]) =>
        `<div class="card"><strong class="${k}">${k}</strong><div class="count">${v}</div></div>`,
    )
    .join("")}</div>
<nav aria-label="Needs attention">${results.map((r, i) => (r.status === "PASS" ? "" : `<p><a href="#journey-${i}">${escape(r.status)} · ${escape(r.name)}</a></p>`)).join("")}</nav>
${results.map((r, i) => `<section id="journey-${i}"><h2><span class="badge ${escape(r.status)}">${escape(r.status)}</span>${escape(r.name)}</h2><small>${r.browser ? escape(r.browser) + " · " : ""}${r.steps.length} steps · ${escape(r.notRun)} not run · ${escape(r.ms)} ms</small><ol>${r.steps.map((s) => `<li><strong class="${escape(s.status)}">${escape(s.status)}</strong> · ${escape(s.label)} <small>(${escape(s.action)})</small>${s.actual ? `<small> · ${s.actual.lost ? "focus lost" : escape(s.actual.tag)}${s.actual.hidden ? " · hidden" : ""}${s.actual.offscreen ? " · outside viewport" : ""}</small>` : ""}${s.findings.map((f) => `<p><b>${escape(f.code)}</b>: ${escape(f.message)}</p>`).join("")}</li>`).join("")}</ol></section>`).join("")}<p><small>By design, no form values, URLs, page text, network bodies, cookies or screenshots are recorded. Scenario labels are user-supplied; review before sharing.</small></p></main></html>`;
}
