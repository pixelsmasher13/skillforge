/** Result of compressing a block of text. */
export interface CompressionResult {
  /** The compressed text. */
  compressed: string;
  /** Estimated token count of the original input. */
  originalTokens: number;
  /** Estimated token count after compression. */
  compressedTokens: number;
  /** Fraction of tokens saved, in `[0, 1]`. */
  ratio: number;
  /** Comma-separated list of strategies that actually changed the text. */
  strategy: string;
}

/** Options controlling compression. */
export interface CompressOptions {
  /**
   * Hard ceiling on output tokens. If the compressed text still exceeds this,
   * it is truncated to fit and a `maxTokens` marker is appended.
   */
  maxTokens?: number;
}

/** Rough GPT-style heuristic: ~4 characters per token. */
function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/** Matches ANSI/VT100 escape sequences. */
// eslint-disable-next-line no-control-regex
const ANSI_REGEX = /\[[0-9;]*[A-Za-z]|\][^]*/g;

/** Strip ANSI color/escape codes. */
function stripAnsi(text: string): string {
  return text.replace(ANSI_REGEX, "");
}

/** Collapse runs of >2 blank lines down to a single blank line. */
function collapseBlankLines(text: string): string {
  return text.replace(/(?:[ \t]*\n){3,}/g, "\n\n");
}

/**
 * Deduplicate consecutive identical lines, annotating repeats as `<line> (xN)`.
 */
function dedupeLines(text: string): string {
  const lines = text.split("\n");
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const current = lines[i]!;
    let count = 1;
    while (i + count < lines.length && lines[i + count] === current) {
      count++;
    }
    out.push(count > 1 ? `${current} (x${count})` : current);
    i += count;
  }
  return out.join("\n");
}

/** Number of leading/trailing lines kept when truncating large dumps. */
const HEAD_LINES = 80;
const TAIL_LINES = 40;
const TRUNCATE_THRESHOLD = 200;

/** Truncate very long line-based dumps, keeping head + tail. */
function truncateLong(text: string): string {
  const lines = text.split("\n");
  if (lines.length <= TRUNCATE_THRESHOLD) return text;
  const head = lines.slice(0, HEAD_LINES);
  const tail = lines.slice(lines.length - TAIL_LINES);
  const elided = lines.length - HEAD_LINES - TAIL_LINES;
  return [...head, `... [${elided} lines elided] ...`, ...tail].join("\n");
}

/** Heuristic: does the input look like HTML markup? */
function looksLikeHtml(text: string): boolean {
  const head = text.slice(0, 500);
  let angle = 0;
  for (const ch of head) if (ch === "<") angle++;
  return angle > 5;
}

/** Strip HTML tags and collapse the resulting whitespace. */
function stripHtml(text: string): string {
  return text
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n");
}

/** Minify JSON if the text parses as JSON; otherwise return it unchanged. */
function minifyJson(text: string): { text: string; changed: boolean } {
  const trimmed = text.trim();
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
    return { text, changed: false };
  }
  try {
    const minified = JSON.stringify(JSON.parse(trimmed));
    return { text: minified, changed: minified !== text };
  } catch {
    return { text, changed: false };
  }
}

/**
 * Compress a block of text using a pipeline of lossless-ish strategies, in order:
 * ANSI stripping, blank-line collapsing, consecutive-line dedupe, long-dump
 * truncation, HTML stripping, and JSON minification. An optional `maxTokens`
 * applies a final hard truncation.
 *
 * @param text - The raw text to compress.
 * @param opts - Optional compression options.
 * @returns A {@link CompressionResult} with the compressed text and metrics.
 */
export function compressOutput(
  text: string,
  opts: CompressOptions = {},
): CompressionResult {
  const originalTokens = estimateTokens(text);
  const fired: string[] = [];
  let current = text;

  const apply = (name: string, fn: (s: string) => string): void => {
    const next = fn(current);
    if (next !== current) {
      fired.push(name);
      current = next;
    }
  };

  apply("strip-ansi", stripAnsi);
  apply("collapse-blank-lines", collapseBlankLines);
  apply("dedupe-lines", dedupeLines);
  apply("truncate", truncateLong);

  if (looksLikeHtml(current)) {
    apply("strip-html", stripHtml);
  }

  const json = minifyJson(current);
  if (json.changed) {
    fired.push("minify-json");
    current = json.text;
  }

  // Final hard cap on output size, if requested.
  if (opts.maxTokens !== undefined && estimateTokens(current) > opts.maxTokens) {
    const maxChars = Math.max(0, opts.maxTokens * 4);
    const marker = "\n... [output truncated to fit token budget] ...";
    current = current.slice(0, Math.max(0, maxChars - marker.length)) + marker;
    fired.push("max-tokens");
  }

  const compressedTokens = estimateTokens(current);
  const ratio =
    originalTokens > 0
      ? Math.max(0, (originalTokens - compressedTokens) / originalTokens)
      : 0;

  return {
    compressed: current,
    originalTokens,
    compressedTokens,
    ratio,
    strategy: fired.join(",") || "none",
  };
}
