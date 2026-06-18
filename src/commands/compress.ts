import fs from "fs-extra";
import chalk from "chalk";

import { wrapToolOutput, formatForLLM } from "../proxy/index.js";

/** Options accepted by the `compress` command. */
export interface CompressOptions {
  /** Emit the full structured record as JSON instead of a human report. */
  json?: boolean;
  /** Optional hard token ceiling for the compressed output. */
  maxTokens?: string;
}

/** Read all of stdin as a UTF-8 string. */
async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/**
 * Handle `skillforge compress [file]`.
 *
 * Reads from a file (or stdin when no path is given), compresses the text via
 * the proxy middleware, and prints either a human-readable savings report or,
 * with `--json`, the full structured record.
 *
 * @param file - Optional path to a file to compress.
 * @param options - Parsed command options.
 */
export async function compressCommand(
  file: string | undefined,
  options: CompressOptions,
): Promise<void> {
  let input: string;
  try {
    if (file) {
      if (!(await fs.pathExists(file))) {
        console.error(chalk.red(`✖ File not found: ${file}`));
        process.exitCode = 1;
        return;
      }
      input = await fs.readFile(file, "utf8");
    } else {
      input = await readStdin();
    }
  } catch (err) {
    console.error(chalk.red(`✖ ${(err as Error).message}`));
    process.exitCode = 1;
    return;
  }

  if (input.length === 0) {
    console.error(
      chalk.yellow("No input received.") +
        chalk.dim(" Provide a file path or pipe text via stdin."),
    );
    process.exitCode = 1;
    return;
  }

  const maxTokens = options.maxTokens
    ? Number.parseInt(options.maxTokens, 10)
    : undefined;
  const record = wrapToolOutput(file ?? "stdin", input, {
    ...(maxTokens !== undefined && !Number.isNaN(maxTokens)
      ? { maxTokens }
      : {}),
  });

  if (options.json) {
    console.log(JSON.stringify(record, null, 2));
    return;
  }

  console.log(formatForLLM(record));
  console.log(
    chalk.dim("\n── savings ──────────────────────────────"),
  );
  console.log(
    `${chalk.dim("source:")}    ${record.tool}` +
      `\n${chalk.dim("strategy:")}  ${chalk.cyan(record.strategy)}` +
      `\n${chalk.dim("tokens:")}    ${record.originalTokens} → ${record.compressedTokens}` +
      `\n${chalk.dim("saved:")}     ${chalk.green(
        `${record.savedTokens} tokens (${record.savedPct}%)`,
      )}`,
  );
}
