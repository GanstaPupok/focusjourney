import { chromium } from "playwright";
import fs from "node:fs/promises";
import { runJourney } from "../src/index.js";
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const cfg = JSON.parse(
  await fs.readFile(new URL("../examples/journeys.json", import.meta.url)),
);
const axe = await fs.readFile(
  new URL("../node_modules/axe-core/axe.min.js", import.meta.url),
  "utf8",
);
const x = [];
try {
  for (const j of cfg.journeys.slice(0, 4)) {
    const p = await browser.newPage();
    try {
      await p.goto(
        new URL(j.url, new URL("../examples/journeys.json", import.meta.url))
          .href,
      );
      const report = await runJourney(p, j);
      await p.addScriptTag({ content: axe });
      const scan = await p.evaluate(async () => {
        const result = await axe.run(document, {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
          },
        });
        return {
          violations: result.violations.map((v) => v.id),
          incomplete: result.incomplete.map((v) => v.id),
        };
      });
      x.push({
        name: j.name,
        journey: report.status,
        issues: report.steps.flatMap((s) => s.findings.map((f) => f.code)),
        ...scan,
      });
    } finally {
      await p.close();
    }
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(x, null, 2));
