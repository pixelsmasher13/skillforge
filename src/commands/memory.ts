import { Command } from "commander";
import chalk from "chalk";

import { MemoryStore, type Memory } from "../memory/index.js";

/** Render a timestamp as a short ISO-ish local string. */
function fmtTime(ms: number): string {
  return new Date(ms).toISOString().replace("T", " ").slice(0, 19);
}

/** Print a single memory row as a styled block. */
function printMemory(m: Memory): void {
  const tags = m.tags ? chalk.dim(`  [${m.tags}]`) : "";
  console.log(
    `${chalk.magenta(m.skill)}${chalk.dim("/")}${chalk.cyan(m.key)}${tags}`,
  );
  console.log(`  ${m.value}`);
  console.log(chalk.dim(`  updated ${fmtTime(m.updated_at)}`));
}

/** `memory set` handler. */
function setHandler(
  skill: string,
  key: string,
  value: string,
  opts: { tags?: string },
): void {
  const store = new MemoryStore();
  const memory = store.set(skill, key, value, opts.tags);
  console.log(
    chalk.green("✔ Saved ") +
      `${chalk.magenta(skill)}${chalk.dim("/")}${chalk.cyan(key)}` +
      (memory.tags ? chalk.dim(`  [${memory.tags}]`) : ""),
  );
}

/** `memory get` handler. */
function getHandler(skill: string, key: string): void {
  const store = new MemoryStore();
  const memory = store.get(skill, key);
  if (!memory) {
    console.error(
      chalk.yellow(`No memory "${key}" for skill "${skill}".`),
    );
    process.exitCode = 1;
    return;
  }
  printMemory(memory);
}

/** `memory list` handler. */
function listHandler(opts: { skill?: string }): void {
  const store = new MemoryStore();
  const memories = store.list(opts.skill);
  if (memories.length === 0) {
    console.log(
      chalk.yellow(
        opts.skill
          ? `No memories for skill "${opts.skill}".`
          : "No memories stored yet.",
      ),
    );
    return;
  }
  console.log(
    chalk.dim(
      `\n${memories.length} memor${memories.length === 1 ? "y" : "ies"}` +
        (opts.skill ? ` for ${opts.skill}` : "") +
        ":\n",
    ),
  );
  for (const m of memories) {
    printMemory(m);
    console.log();
  }
}

/** `memory search` handler. */
function searchHandler(query: string): void {
  const store = new MemoryStore();
  const results = store.search(query);
  if (results.length === 0) {
    console.log(chalk.yellow(`No memories match "${query}".`));
    return;
  }
  console.log(chalk.dim(`\n${results.length} match(es) for "${query}":\n`));
  for (const m of results) {
    printMemory(m);
    console.log();
  }
}

/** `memory share` handler. */
function shareHandler(fromSkill: string, toSkill: string, key: string): void {
  const store = new MemoryStore();
  try {
    store.share(fromSkill, toSkill, key);
    console.log(
      chalk.green("✔ Shared ") +
        `${chalk.cyan(key)} ${chalk.dim("from")} ${chalk.magenta(fromSkill)} ` +
        `${chalk.dim("to")} ${chalk.magenta(toSkill)}`,
    );
  } catch (err) {
    console.error(chalk.red(`✖ ${(err as Error).message}`));
    process.exitCode = 1;
  }
}

/** `memory delete` handler. */
function deleteHandler(skill: string, key: string): void {
  const store = new MemoryStore();
  const removed = store.delete(skill, key);
  if (removed) {
    console.log(
      chalk.green("✔ Deleted ") +
        `${chalk.magenta(skill)}${chalk.dim("/")}${chalk.cyan(key)}`,
    );
  } else {
    console.error(
      chalk.yellow(`No memory "${key}" for skill "${skill}".`),
    );
    process.exitCode = 1;
  }
}

/**
 * Build the `memory` command group with all of its subcommands.
 *
 * @returns A configured commander {@link Command} ready to attach to the CLI.
 */
export function buildMemoryCommand(): Command {
  const memory = new Command("memory").description(
    "persistent, cross-session memory shared across skills",
  );

  memory
    .command("set <skill> <key> <value>")
    .description("store or update a memory")
    .option("--tags <csv>", "comma-separated tags")
    .action((skill: string, key: string, value: string, opts: { tags?: string }) =>
      setHandler(skill, key, value, opts),
    );

  memory
    .command("get <skill> <key>")
    .description("retrieve a memory by skill and key")
    .action((skill: string, key: string) => getHandler(skill, key));

  memory
    .command("list")
    .description("list stored memories")
    .option("--skill <name>", "filter by skill")
    .action((opts: { skill?: string }) => listHandler(opts));

  memory
    .command("search <query>")
    .description("search memories by key, value, or tags")
    .action((query: string) => searchHandler(query));

  memory
    .command("share <fromSkill> <toSkill> <key>")
    .description("copy a memory from one skill to another")
    .action((fromSkill: string, toSkill: string, key: string) =>
      shareHandler(fromSkill, toSkill, key),
    );

  memory
    .command("delete <skill> <key>")
    .description("delete a memory")
    .action((skill: string, key: string) => deleteHandler(skill, key));

  return memory;
}
