import type { Page } from "playwright";
export interface Step {
  label?: string;
  press?: string;
  focus?: string;
  within?: string;
  outside?: string;
  reachable?: string;
  maxTabs?: number;
  allowBody?: boolean;
  timeoutMs?: number;
  stableMs?: number;
  checkVisible?: boolean;
  expectNoFocusLoss?: boolean;
}
export interface Journey {
  name: string;
  steps: Step[];
}
export type Status = "PASS" | "FAIL" | "REVIEW";
export interface Finding {
  code: string;
  message: string;
  severity: "error" | "warning";
}
export interface StepResult {
  index: number;
  label: string;
  action: string;
  status: Status;
  findings: Finding[];
  actual: {
    tag: string | null;
    role: string | null;
    lost: boolean;
    hidden: boolean;
    offscreen: boolean;
  } | null;
  tabs?: number;
  ms: number;
}
export interface JourneyResult {
  schemaVersion: 1;
  browser?: "chromium" | "firefox" | "webkit";
  name: string;
  status: Status;
  steps: StepResult[];
  notRun: number;
  ms: number;
  coverage: string;
}
export function validateJourney(journey: Journey): Journey;
export function runJourney(
  page: Page,
  journey: Journey,
  options?: { continueOnFailure?: boolean },
): Promise<JourneyResult>;
export function renderReport(results: JourneyResult[]): string;
