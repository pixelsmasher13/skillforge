import { compressOutput, type CompressOptions } from "./compressor.js";

/** A structured record of a compressed tool output. */
export interface CompressedToolOutput {
  /** Name of the tool whose output was compressed. */
  tool: string;
  /** The original, uncompressed output. */
  original: string;
  /** The compressed output. */
  compressed: string;
  /** Estimated tokens before compression. */
  originalTokens: number;
  /** Estimated tokens after compression. */
  compressedTokens: number;
  /** Tokens saved (`originalTokens - compressedTokens`). */
  savedTokens: number;
  /** Percentage of tokens saved, rounded to an integer. */
  savedPct: number;
  /** Comma-separated list of strategies that fired. */
  strategy: string;
  /** Unix epoch milliseconds when the record was produced. */
  timestamp: number;
}

/**
 * Compress a tool's output and wrap it in a structured, auditable record.
 *
 * This is the proxy middleware entry point: call it with raw tool output before
 * the text is handed back to an agent, and inject {@link formatForLLM} of the
 * result into the agent's context instead of the original.
 *
 * @param toolName - Identifier of the tool that produced the output.
 * @param output - The raw tool output.
 * @param opts - Optional compression options (e.g. `maxTokens`).
 * @returns A {@link CompressedToolOutput} record.
 */
export function wrapToolOutput(
  toolName: string,
  output: string,
  opts: CompressOptions = {},
): CompressedToolOutput {
  const result = compressOutput(output, opts);
  const savedTokens = result.originalTokens - result.compressedTokens;
  const savedPct = Math.round(result.ratio * 100);

  return {
    tool: toolName,
    original: output,
    compressed: result.compressed,
    originalTokens: result.originalTokens,
    compressedTokens: result.compressedTokens,
    savedTokens,
    savedPct,
    strategy: result.strategy,
    timestamp: Date.now(),
  };
}

/**
 * Render a compressed record as a compact string suitable for re-injection into
 * an agent's context: the compressed text followed by a one-line provenance
 * footer noting the savings.
 *
 * @param record - The record produced by {@link wrapToolOutput}.
 * @returns The compressed text plus a `[skillforge: …]` footer.
 */
export function formatForLLM(record: CompressedToolOutput): string {
  const footer =
    `[skillforge: compressed ${record.originalTokens}→${record.compressedTokens} ` +
    `tokens, ${record.savedPct}% saved via ${record.strategy}]`;
  return `${record.compressed}\n${footer}`;
}
