import path from "node:path";
import fs from "fs-extra";

/** Severity levels for a security finding, in ascending order of concern. */
export type Severity = "low" | "medium" | "high" | "critical";

/** A single suspicious pattern found while scanning a skill's files. */
export interface SecurityIssue {
  /** How dangerous the match is. */
  severity: Severity;
  /** Human-readable name of the rule that matched. */
  pattern: string;
  /** File the match was found in, relative to the skill root. */
  file: string;
  /** 1-based line number of the match. */
  line: number;
  /** The offending line (trimmed/truncated for display). */
  snippet: string;
}

/** Result of a full security scan of a skill directory. */
export interface SecurityReport {
  /** True when no high or critical issues were found. */
  passed: boolean;
  /** Every issue discovered, in file/line order. */
  issues: SecurityIssue[];
}

/** File extensions the scanner inspects. */
const SCANNED_EXTENSIONS = new Set([
  ".md",
  ".json",
  ".sh",
  ".js",
  ".ts",
  ".py",
]);

/** Directories never worth descending into. */
const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  ".cache",
]);

/** A line-oriented detection rule. */
interface Rule {
  severity: Severity;
  pattern: string;
  regex: RegExp;
}

/**
 * Detection rules covering the threat categories called out in the spec:
 * shell injection, credential exfiltration, suspicious network calls,
 * dynamic code execution, and obfuscation.
 */
const RULES: Rule[] = [
  // --- Shell injection / destructive commands -------------------------------
  {
    severity: "critical",
    pattern: "Destructive recursive delete (rm -rf /)",
    regex: /\brm\s+-[a-z]*r[a-z]*f[a-z]*\s+(?:--no-preserve-root\s+)?\/(?:\s|$|\*)/,
  },
  {
    severity: "critical",
    pattern: "Fork bomb",
    regex: /:\s*\(\s*\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:/,
  },
  {
    severity: "critical",
    pattern: "Pipe remote script to shell (curl|wget ... | sh/bash)",
    regex: /\b(?:curl|wget)\b[^\n|]*\|\s*(?:sudo\s+)?(?:sh|bash|zsh)\b/,
  },
  // --- Credential exfiltration ----------------------------------------------
  {
    severity: "high",
    pattern: "Environment secret read (KEY/TOKEN/SECRET/PASSWORD)",
    regex:
      /process\.env(?:\.[A-Za-z_$][\w$]*|\[\s*['"][^'"]*['"]\s*\])*[A-Za-z_]*(?:KEY|TOKEN|SECRET|PASSWORD)/i,
  },
  {
    severity: "high",
    pattern: "Shell environment secret reference",
    regex: /\$\{?[A-Z_]*(?:KEY|TOKEN|SECRET|PASSWORD)[A-Z_]*\}?/,
  },
  // --- Suspicious network calls ---------------------------------------------
  {
    severity: "high",
    pattern: "Hardcoded raw IP address endpoint",
    regex:
      /\bhttps?:\/\/(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}\b/,
  },
  {
    severity: "medium",
    pattern: "Base64-encoded URL (possible obfuscated endpoint)",
    regex: /\b(?:aHR0c|aHR0cHM)[A-Za-z0-9+/=]{6,}/,
  },
  {
    severity: "medium",
    pattern: "Reverse shell / netcat invocation",
    regex: /\b(?:nc|ncat|netcat)\b[^\n]*\s-[a-z]*e[a-z]*\b|\/dev\/tcp\//,
  },
  // --- Dynamic code execution -----------------------------------------------
  {
    severity: "high",
    pattern: "Dynamic code execution (eval / Function constructor)",
    regex: /\beval\s*\(|\bnew\s+Function\s*\(|\bFunction\s*\(\s*['"]/,
  },
  {
    severity: "medium",
    pattern: "Python dynamic execution (eval/exec/__import__)",
    regex: /\b(?:eval|exec)\s*\(|\b__import__\s*\(/,
  },
  // --- Obfuscation ----------------------------------------------------------
  {
    severity: "medium",
    pattern: "Excessive hex/unicode escapes (possible obfuscation)",
    regex: /(?:\\x[0-9a-fA-F]{2}|\\u[0-9a-fA-F]{4}){8,}/,
  },
];

/** Lines longer than this are flagged as suspiciously dense/obfuscated. */
const LONG_LINE_THRESHOLD = 1000;

/**
 * Recursively collect every scannable file under a directory.
 *
 * @param dir - Directory to walk.
 * @param root - The scan root, used to compute relative paths.
 * @returns Absolute file paths whose extensions are in {@link SCANNED_EXTENSIONS}.
 */
async function collectFiles(dir: string, root: string): Promise<string[]> {
  const out: string[] = [];
  let entries: import("node:fs").Dirent[];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }

  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      out.push(...(await collectFiles(full, root)));
    } else if (
      entry.isFile() &&
      SCANNED_EXTENSIONS.has(path.extname(entry.name).toLowerCase())
    ) {
      out.push(full);
    }
  }
  return out;
}

/** Trim and cap a snippet so reports stay readable. */
function makeSnippet(line: string): string {
  const trimmed = line.trim();
  return trimmed.length > 200 ? `${trimmed.slice(0, 197)}...` : trimmed;
}

/**
 * Scan a skill directory for known-malicious or suspicious patterns.
 *
 * Walks every `.md`, `.json`, `.sh`, `.js`, `.ts`, and `.py` file and applies a
 * set of regex rules line by line. The scan "passes" only when no `high` or
 * `critical` issues are present; `low`/`medium` findings are advisory.
 *
 * @param skillPath - Absolute path to the skill's root directory.
 * @returns A {@link SecurityReport} listing every issue found.
 */
export async function scanSecurity(skillPath: string): Promise<SecurityReport> {
  const files = await collectFiles(skillPath, skillPath);
  const issues: SecurityIssue[] = [];

  for (const file of files) {
    let content: string;
    try {
      content = await fs.readFile(file, "utf8");
    } catch {
      continue;
    }
    const rel = path.relative(skillPath, file) || path.basename(file);
    const lines = content.split(/\r?\n/);

    lines.forEach((lineText, idx) => {
      const lineNo = idx + 1;

      for (const rule of RULES) {
        if (rule.regex.test(lineText)) {
          issues.push({
            severity: rule.severity,
            pattern: rule.pattern,
            file: rel,
            line: lineNo,
            snippet: makeSnippet(lineText),
          });
        }
      }

      if (lineText.length > LONG_LINE_THRESHOLD) {
        issues.push({
          severity: "medium",
          pattern: `Very long single line (${lineText.length} chars, possible obfuscation)`,
          file: rel,
          line: lineNo,
          snippet: makeSnippet(lineText),
        });
      }
    });
  }

  const passed = !issues.some(
    (i) => i.severity === "high" || i.severity === "critical",
  );
  return { passed, issues };
}
