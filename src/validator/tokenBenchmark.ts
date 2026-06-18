import path from "node:path";
import fs from "fs-extra";

/** Per-file token/character accounting. */
export interface TokenFileBreakdown {
  /** File path, relative to the skill root. */
  file: string;
  /** Estimated token count for this file. */
  tokens: number;
  /** Raw character count for this file. */
  chars: number;
}

/** Result of estimating a skill's context-token footprint. */
export interface TokenReport {
  /** Estimated total tokens across all Markdown files. */
  totalTokens: number;
  /** Total characters across all Markdown files. */
  totalChars: number;
  /** Per-file breakdown, largest first. */
  fileBreakdown: TokenFileBreakdown[];
  /** Advisory message when the skill is heavier than recommended. */
  warning: string | null;
}

/** Skills heavier than this are flagged as too expensive to load. */
const TOKEN_WARN_THRESHOLD = 5000;

/** Directories never worth descending into. */
const IGNORED_DIRS = new Set(["node_modules", ".git", "dist", ".cache"]);

/** Rough GPT-style heuristic: ~4 characters per token. */
function estimateTokens(charCount: number): number {
  return Math.ceil(charCount / 4);
}

/** Recursively collect every `.md` file under a directory. */
async function collectMarkdown(dir: string): Promise<string[]> {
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
      out.push(...(await collectMarkdown(full)));
    } else if (
      entry.isFile() &&
      path.extname(entry.name).toLowerCase() === ".md"
    ) {
      out.push(full);
    }
  }
  return out;
}

/**
 * Estimate the token cost a skill imposes when its Markdown instructions are
 * loaded into an agent's context.
 *
 * Only `.md` files are counted, since those are what an agent reads. Token
 * counts use a simple `ceil(chars / 4)` heuristic. A warning is emitted when the
 * total exceeds {@link TOKEN_WARN_THRESHOLD} tokens.
 *
 * @param skillPath - Absolute path to the skill's root directory.
 * @returns A {@link TokenReport} with totals and a per-file breakdown.
 */
export async function benchmarkTokenCost(
  skillPath: string,
): Promise<TokenReport> {
  const files = await collectMarkdown(skillPath);

  const fileBreakdown: TokenFileBreakdown[] = [];
  let totalChars = 0;
  let totalTokens = 0;

  for (const file of files) {
    let content: string;
    try {
      content = await fs.readFile(file, "utf8");
    } catch {
      continue;
    }
    const chars = content.length;
    const tokens = estimateTokens(chars);
    totalChars += chars;
    totalTokens += tokens;
    fileBreakdown.push({
      file: path.relative(skillPath, file) || path.basename(file),
      tokens,
      chars,
    });
  }

  fileBreakdown.sort((a, b) => b.tokens - a.tokens);

  const warning =
    totalTokens > TOKEN_WARN_THRESHOLD
      ? `Skill is heavy: ~${totalTokens} tokens exceeds the recommended ${TOKEN_WARN_THRESHOLD}.`
      : null;

  return { totalTokens, totalChars, fileBreakdown, warning };
}
