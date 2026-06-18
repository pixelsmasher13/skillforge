import { scanSecurity, type SecurityReport } from "./security.js";
import { runSandboxTests, type SandboxReport } from "./sandbox.js";
import { benchmarkTokenCost, type TokenReport } from "./tokenBenchmark.js";

export type { SecurityReport, SecurityIssue, Severity } from "./security.js";
export type { SandboxReport } from "./sandbox.js";
export type { TokenReport, TokenFileBreakdown } from "./tokenBenchmark.js";
export { scanSecurity, runSandboxTests, benchmarkTokenCost };

/** Final disposition of a validation run. */
export type ValidationOutcome = "pass" | "fail" | "warn";

/** Aggregated result of all quality gates for a skill. */
export interface ValidationReport {
  /** Overall verdict derived from the individual gates. */
  overall: ValidationOutcome;
  /** Result of the security scan. */
  security: SecurityReport;
  /** Result of the sandbox test run. */
  sandbox: SandboxReport;
  /** Result of the token-cost benchmark. */
  tokens: TokenReport;
  /** One-line human-readable summary of the outcome. */
  summary: string;
}

/**
 * Run every quality gate against a skill and compute an overall verdict.
 *
 * The verdict is:
 * - **fail** — any `high`/`critical` security issue, or a failed sandbox run.
 * - **warn** — any `medium` security issue, or a token-cost warning.
 * - **pass** — everything else.
 *
 * @param skillPath - Absolute path to the skill's root directory.
 * @returns The aggregated {@link ValidationReport}.
 */
export async function validateSkill(
  skillPath: string,
): Promise<ValidationReport> {
  const [security, sandbox, tokens] = await Promise.all([
    scanSecurity(skillPath),
    runSandboxTests(skillPath),
    benchmarkTokenCost(skillPath),
  ]);
  return aggregateReports(security, sandbox, tokens);
}

/**
 * Combine the three gate reports into a final {@link ValidationReport}.
 *
 * Exposed separately so callers that run the gates individually (e.g. to drive
 * per-stage UI) can reuse the exact verdict logic without re-running checks.
 *
 * @param security - The security scan result.
 * @param sandbox - The sandbox test result.
 * @param tokens - The token-cost benchmark result.
 * @returns The aggregated report with overall verdict and summary.
 */
export function aggregateReports(
  security: SecurityReport,
  sandbox: SandboxReport,
  tokens: TokenReport,
): ValidationReport {
  const hasBlockingSecurity = security.issues.some(
    (i) => i.severity === "high" || i.severity === "critical",
  );
  const hasMediumSecurity = security.issues.some(
    (i) => i.severity === "medium",
  );
  const sandboxFailed = sandbox.hasTests && !sandbox.passed;

  let overall: ValidationOutcome;
  if (hasBlockingSecurity || sandboxFailed) {
    overall = "fail";
  } else if (hasMediumSecurity || tokens.warning !== null) {
    overall = "warn";
  } else {
    overall = "pass";
  }

  const summary = buildSummary(overall, security, sandbox, tokens);
  return { overall, security, sandbox, tokens, summary };
}

/** Compose a concise one-line summary of the run. */
function buildSummary(
  overall: ValidationOutcome,
  security: SecurityReport,
  sandbox: SandboxReport,
  tokens: TokenReport,
): string {
  const parts: string[] = [];

  const critical = security.issues.filter(
    (i) => i.severity === "critical",
  ).length;
  const high = security.issues.filter((i) => i.severity === "high").length;
  const medium = security.issues.filter((i) => i.severity === "medium").length;
  const low = security.issues.filter((i) => i.severity === "low").length;
  parts.push(
    `security: ${security.issues.length} issue(s) ` +
      `(${critical} critical, ${high} high, ${medium} medium, ${low} low)`,
  );

  if (!sandbox.hasTests) {
    parts.push("sandbox: no tests");
  } else {
    parts.push(
      `sandbox: ${sandbox.passed ? "passed" : "failed"} (exit ${sandbox.exitCode})`,
    );
  }

  parts.push(`tokens: ~${tokens.totalTokens}`);

  return `${overall.toUpperCase()} — ${parts.join("; ")}`;
}
