import path from "node:path";
import fs from "fs-extra";
import chalk from "chalk";
import ora from "ora";

import { getSkill, getSkillDir, RegistryError } from "../registry.js";
import {
  aggregateReports,
  benchmarkTokenCost,
  runSandboxTests,
  scanSecurity,
  type SandboxReport,
  type SecurityIssue,
  type SecurityReport,
  type Severity,
  type TokenReport,
  type ValidationOutcome,
  type ValidationReport,
} from "../validator/index.js";

/** Decide whether the argument is a filesystem path rather than a skill name. */
function looksLikePath(arg: string): boolean {
  return (
    arg.startsWith("./") ||
    arg.startsWith("../") ||
    arg.startsWith("/") ||
    arg.startsWith("~") ||
    arg.includes(path.sep)
  );
}

/**
 * Resolve the validate argument to an absolute skill directory.
 *
 * @returns The skill directory and a display label, or `null` if unresolved.
 */
async function resolveSkillPath(
  arg: string,
): Promise<{ dir: string; label: string } | null> {
  if (looksLikePath(arg)) {
    const dir = path.resolve(
      arg.startsWith("~")
        ? path.join(process.env["HOME"] ?? "", arg.slice(1))
        : arg,
    );
    if (!(await fs.pathExists(dir))) {
      console.error(chalk.red(`✖ Path not found: ${dir}`));
      return null;
    }
    return { dir, label: dir };
  }

  // Otherwise treat the argument as a registry skill name.
  try {
    const skill = await getSkill(arg);
    return { dir: getSkillDir(skill), label: skill.name };
  } catch (err) {
    const msg = err instanceof RegistryError ? err.message : (err as Error).message;
    console.error(chalk.red(`✖ ${msg}`));
    return null;
  }
}

/** Color a label according to a validation outcome. */
function colorOutcome(outcome: ValidationOutcome, text: string): string {
  if (outcome === "pass") return chalk.green(text);
  if (outcome === "warn") return chalk.yellow(text);
  return chalk.red(text);
}

/** Color text by issue severity. */
function colorSeverity(severity: Severity, text: string): string {
  switch (severity) {
    case "critical":
      return chalk.bgRed.white(` ${text} `);
    case "high":
      return chalk.red(text);
    case "medium":
      return chalk.yellow(text);
    case "low":
      return chalk.dim(text);
  }
}

/** Render the security section of the report. */
function printSecurity(report: SecurityReport): void {
  const header = report.passed
    ? chalk.green("✔ Security scan")
    : chalk.red("✖ Security scan");
  console.log(`\n${header} ${chalk.dim(`(${report.issues.length} issue(s))`)}`);

  if (report.issues.length === 0) {
    console.log(chalk.dim("  No suspicious patterns detected."));
    return;
  }

  const order: Record<Severity, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  };
  const sorted = [...report.issues].sort(
    (a, b) =>
      order[a.severity] - order[b.severity] ||
      a.file.localeCompare(b.file) ||
      a.line - b.line,
  );

  for (const issue of sorted) {
    printIssue(issue);
  }
}

/** Render a single security issue as a bullet. */
function printIssue(issue: SecurityIssue): void {
  console.log(
    `  • ${colorSeverity(issue.severity, issue.severity.toUpperCase())} ` +
      `${issue.pattern}`,
  );
  console.log(
    chalk.dim(`      ${issue.file}:${issue.line}  `) +
      chalk.dim(issue.snippet),
  );
}

/** Render the sandbox section of the report. */
function printSandbox(report: SandboxReport): void {
  if (!report.hasTests) {
    console.log(
      `\n${chalk.yellow("⚠ Sandbox tests")} ${chalk.dim("(skipped)")}`,
    );
    if (report.warning) console.log(chalk.dim(`  ${report.warning}`));
    return;
  }

  const header = report.passed
    ? chalk.green("✔ Sandbox tests")
    : chalk.red("✖ Sandbox tests");
  console.log(
    `\n${header} ${chalk.dim(
      `(exit ${report.exitCode}, ${report.durationMs}ms)`,
    )}`,
  );
  if (report.warning) console.log(chalk.yellow(`  ${report.warning}`));
  if (report.stdout.trim()) {
    console.log(chalk.dim("  stdout:"));
    for (const line of report.stdout.trimEnd().split(/\r?\n/)) {
      console.log(chalk.dim(`    ${line}`));
    }
  }
  if (!report.passed && report.stderr.trim()) {
    console.log(chalk.red("  stderr:"));
    for (const line of report.stderr.trimEnd().split(/\r?\n/)) {
      console.log(chalk.red(`    ${line}`));
    }
  }
}

/** Render the token-cost section of the report. */
function printTokens(report: TokenReport): void {
  const header =
    report.warning === null
      ? chalk.green("✔ Token cost")
      : chalk.yellow("⚠ Token cost");
  console.log(
    `\n${header} ${chalk.dim(
      `(~${report.totalTokens} tokens, ${report.totalChars} chars)`,
    )}`,
  );
  if (report.warning) console.log(chalk.yellow(`  ${report.warning}`));
  for (const f of report.fileBreakdown.slice(0, 10)) {
    console.log(
      chalk.dim(`  • ${f.file}  `) + chalk.dim(`~${f.tokens} tokens`),
    );
  }
}

/** Print the final banner for the overall outcome. */
function printBanner(report: ValidationReport): void {
  const label = ` ${report.overall.toUpperCase()} `;
  let banner: string;
  if (report.overall === "pass") banner = chalk.bgGreen.black(label);
  else if (report.overall === "warn") banner = chalk.bgYellow.black(label);
  else banner = chalk.bgRed.white(label);

  console.log(`\n${banner} ${colorOutcome(report.overall, report.summary)}\n`);
}

/**
 * Handle `skillforge validate <skill>`.
 *
 * Resolves the argument to a skill directory (registry name or filesystem path),
 * runs the three quality gates with live spinners, prints a colored report, and
 * sets the process exit code (0 for pass/warn, 1 for fail).
 *
 * @param arg - A registry skill name or a filesystem path to a skill directory.
 */
export async function validateCommand(arg: string): Promise<void> {
  const resolved = await resolveSkillPath(arg);
  if (!resolved) {
    process.exitCode = 1;
    return;
  }

  console.log(chalk.bold(`\n🔍 Validating ${chalk.cyan(resolved.label)}`));

  // Stage 1: security
  const secSpinner = ora("Running security scan...").start();
  const security = await scanSecurity(resolved.dir);
  if (security.passed) secSpinner.succeed("Security scan complete");
  else secSpinner.fail("Security scan found blocking issues");

  // Stage 2: sandbox
  const sbxSpinner = ora("Running sandbox tests...").start();
  const sandbox = await runSandboxTests(resolved.dir);
  if (!sandbox.hasTests) sbxSpinner.warn("No sandbox tests found");
  else if (sandbox.passed) sbxSpinner.succeed("Sandbox tests passed");
  else sbxSpinner.fail("Sandbox tests failed");

  // Stage 3: token cost
  const tokSpinner = ora("Benchmarking token cost...").start();
  const tokens = await benchmarkTokenCost(resolved.dir);
  if (tokens.warning === null) tokSpinner.succeed("Token cost within budget");
  else tokSpinner.warn("Token cost above recommended budget");

  // Combine into a final verdict using the shared aggregator (no re-running).
  const report: ValidationReport = aggregateReports(security, sandbox, tokens);

  printSecurity(security);
  printSandbox(sandbox);
  printTokens(tokens);
  printBanner(report);

  process.exitCode = report.overall === "fail" ? 1 : 0;
}
