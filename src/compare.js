// A local outcome diff. Never echo report names, labels, messages or page data.
import { readFile, stat } from "node:fs/promises";

const browsers = new Set(["chromium", "firefox", "webkit"]);
const actions = new Set([
  "assert",
  "Tab search",
  "Tab",
  "Shift+Tab",
  "Enter",
  "Escape",
  "Space",
  "Home",
  "End",
  "PageUp",
  "PageDown",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
]);
const codes = new Set([
  "FRAME_UNSUPPORTED",
  "INVALID_SELECTOR",
  "FOCUS_MISMATCH",
  "FOCUS_ESCAPED",
  "FOCUS_NOT_RESTORED",
  "TARGET_UNREACHABLE",
  "FOCUS_LOST",
  "FOCUS_NOT_VISIBLE",
  "FOCUS_UNSTABLE",
  "STEP_ERROR",
]);

async function readReport(file, side) {
  if (/^(?:[a-z][a-z0-9+.-]*:\/\/|[\\/]{2})/i.test(file))
    throw Error(side + " must be a local report file.");
  let rows;
  try {
    const info = await stat(file);
    if (!info.isFile() || info.size > 16 * 1024 * 1024) throw Error();
    rows = JSON.parse(await readFile(file, "utf8"));
  } catch {
    throw Error(side + " needs a readable local JSON file up to 16 MiB.");
  }
  if (!Array.isArray(rows) || !rows.length || rows.length > 100)
    throw Error(side + " needs 1–100 CLI results.");
  const byName = new Map();
  const browser = rows[0]?.browser;
  for (const [i, row] of rows.entries()) {
    const fail = (why) => {
      throw Error(side + " journey " + (i + 1) + ": " + why);
    };
    if (
      row?.schemaVersion !== 1 ||
      !browsers.has(browser) ||
      row.browser !== browser
    )
      fail("Expected schemaVersion 1 and a single CLI browser.");
    if (
      typeof row.name !== "string" ||
      !row.name.trim() ||
      byName.has(row.name)
    )
      fail("Journey names must be unique and nonempty.");
    if (
      !Array.isArray(row.steps) ||
      !row.steps.length ||
      !Number.isInteger(row.notRun) ||
      row.notRun < 0 ||
      row.notRun + row.steps.length > 250
    )
      fail("Invalid step counts.");
    const steps = row.steps.map((step, j) => {
      if (
        step?.index !== j + 1 ||
        !actions.has(step.action) ||
        !Array.isArray(step.findings)
      )
        fail("Invalid step " + (j + 1) + ".");
      const flags = step.findings
        .map((f) => {
          if (
            !codes.has(f?.code) ||
            f.severity !==
              (f.code === "FRAME_UNSUPPORTED" ? "warning" : "error")
          )
            fail("Invalid finding at step " + (j + 1) + ".");
          return f.code;
        })
        .sort();
      const expected = flags.length
        ? flags.some((c) => c !== "FRAME_UNSUPPORTED")
          ? "FAIL"
          : "REVIEW"
        : "PASS";
      if (step.status !== expected)
        fail("Inconsistent status at step " + (j + 1) + ".");
      return [step.action, expected, ...flags].join(" ");
    });
    const status = row.steps.some((s) => s.status === "FAIL")
      ? "FAIL"
      : row.steps.some((s) => s.status === "REVIEW")
        ? "REVIEW"
        : "PASS";
    if (row.status !== status || (status === "PASS" && row.notRun))
      fail("Inconsistent journey status.");
    byName.set(row.name, { index: i + 1, status, steps, notRun: row.notRun });
  }
  return { browser, byName };
}

export async function compare(args) {
  if (args.length !== 2 || args.some((x) => x.startsWith("--")))
    throw Error("Usage: focusjourney compare BEFORE.json AFTER.json");
  const before = await readReport(args[0], "Before");
  const after = await readReport(args[1], "After");
  if (before.browser !== after.browser)
    throw Error("Compare reports from the same browser.");
  let changed = 0;
  for (const name of new Set([
    ...before.byName.keys(),
    ...after.byName.keys(),
  ])) {
    const a = before.byName.get(name),
      b = after.byName.get(name);
    if (!a || !b) {
      console.log(
        a
          ? "Removed before #" + a.index + " " + a.status
          : "Added after #" + b.index + " " + b.status,
      );
      changed++;
      continue;
    }
    const lines = [];
    for (let k = 0; k < Math.max(a.steps.length, b.steps.length); k++) {
      if (a.steps[k] !== b.steps[k])
        lines.push(
          "  Step " +
            (k + 1) +
            ": " +
            (a.steps[k] ?? "—") +
            " -> " +
            (b.steps[k] ?? "—"),
        );
    }
    if (a.notRun !== b.notRun)
      lines.push("  Not run: " + a.notRun + " -> " + b.notRun);
    if (lines.length) {
      console.log(
        "Before #" +
          a.index +
          " " +
          a.status +
          " -> after #" +
          b.index +
          " " +
          b.status,
      );
      console.log(lines.join("\n"));
      changed++;
    }
  }
  const attention = [...after.byName.values()].filter(
    (r) => r.status !== "PASS",
  ).length;
  console.log(
    before.browser +
      " · changed journeys: " +
      changed +
      " · current FAIL/REVIEW: " +
      attention,
  );
  return changed ? 1 : 0;
}
