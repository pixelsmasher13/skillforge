import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import fs from "fs-extra";

/** Result of running a skill's test suite in the sandbox. */
export interface SandboxReport {
  /** True when tests passed, or when there are no tests to run. */
  passed: boolean;
  /** Process exit code (0 when no tests were executed). */
  exitCode: number;
  /** Captured standard output. */
  stdout: string;
  /** Captured standard error. */
  stderr: string;
  /** Wall-clock duration of the test run, in milliseconds. */
  durationMs: number;
  /** Whether the skill actually shipped a runnable test entry point. */
  hasTests: boolean;
  /** Advisory message (e.g. when no tests were found or a timeout occurred). */
  warning: string | null;
}

/** Hard ceiling on test execution time. */
const TIMEOUT_MS = 30_000;

/**
 * Candidate test entry points, in priority order, relative to the skill root.
 * The first one that exists is executed.
 */
const TEST_ENTRIES = [
  "skill.test.sh",
  "tests/run.sh",
  "tests/test.sh",
] as const;

/**
 * Build a minimal, hardened environment for the test process.
 *
 * Inherited secrets are dropped — only `PATH` and a sandboxed `HOME`/`TMPDIR`
 * pointing at the temp working directory survive, so a test cannot trivially
 * read the developer's credentials from the environment.
 */
function buildSandboxEnv(workDir: string): NodeJS.ProcessEnv {
  return {
    PATH: process.env["PATH"] ?? "/usr/bin:/bin:/usr/local/bin",
    HOME: workDir,
    TMPDIR: workDir,
    SKILLFORGE_SANDBOX: "1",
  };
}

/**
 * Locate the test entry point inside a skill directory.
 *
 * @returns The relative path of the entry to run, or `null` if none exists.
 */
async function findTestEntry(skillPath: string): Promise<string | null> {
  for (const entry of TEST_ENTRIES) {
    if (await fs.pathExists(path.join(skillPath, entry))) {
      return entry;
    }
  }

  // A tests/ directory with any executable shell script also counts.
  const testsDir = path.join(skillPath, "tests");
  if (await fs.pathExists(testsDir)) {
    const entries = await fs.readdir(testsDir).catch(() => [] as string[]);
    const sh = entries.filter((f) => f.endsWith(".sh")).sort();
    if (sh[0]) return path.join("tests", sh[0]);
  }
  return null;
}

/**
 * Run a skill's tests inside a restricted sandbox.
 *
 * The skill is copied into a fresh directory under {@link os.tmpdir} and its test
 * entry point is executed via `bash` with a hardened environment, a 30-second
 * timeout, and the temp copy as its working directory. Skills without tests pass
 * with a warning rather than failing.
 *
 * @param skillPath - Absolute path to the skill's root directory.
 * @returns A {@link SandboxReport} describing the run.
 */
export async function runSandboxTests(
  skillPath: string,
): Promise<SandboxReport> {
  const entry = await findTestEntry(skillPath);
  if (!entry) {
    return {
      passed: true,
      exitCode: 0,
      stdout: "",
      stderr: "",
      durationMs: 0,
      hasTests: false,
      warning: "No tests found (expected tests/ directory or skill.test.sh).",
    };
  }

  // Copy the skill into an isolated temp working directory.
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "skillforge-sbx-"));
  try {
    await fs.copy(skillPath, workDir, { overwrite: true, errorOnExist: false });

    const start = Date.now();
    const result = await new Promise<{
      exitCode: number;
      stdout: string;
      stderr: string;
      timedOut: boolean;
    }>((resolve) => {
      const child = spawn("bash", [entry], {
        cwd: workDir,
        env: buildSandboxEnv(workDir),
        stdio: ["ignore", "pipe", "pipe"],
      });

      let stdout = "";
      let stderr = "";
      let timedOut = false;

      const timer = setTimeout(() => {
        timedOut = true;
        child.kill("SIGKILL");
      }, TIMEOUT_MS);

      child.stdout.on("data", (chunk: Buffer) => {
        stdout += chunk.toString();
      });
      child.stderr.on("data", (chunk: Buffer) => {
        stderr += chunk.toString();
      });

      child.on("error", (err) => {
        clearTimeout(timer);
        resolve({
          exitCode: 127,
          stdout,
          stderr: stderr + `\n${err.message}`,
          timedOut: false,
        });
      });

      child.on("close", (code) => {
        clearTimeout(timer);
        resolve({
          exitCode: code ?? (timedOut ? 124 : 1),
          stdout,
          stderr,
          timedOut,
        });
      });
    });

    const durationMs = Date.now() - start;
    const passed = !result.timedOut && result.exitCode === 0;
    const warning = result.timedOut
      ? `Tests exceeded the ${TIMEOUT_MS / 1000}s timeout and were killed.`
      : null;

    return {
      passed,
      exitCode: result.exitCode,
      stdout: result.stdout,
      stderr: result.stderr,
      durationMs,
      hasTests: true,
      warning,
    };
  } finally {
    await fs.remove(workDir).catch(() => undefined);
  }
}
