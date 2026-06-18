#!/usr/bin/env node
import { Command } from "commander";
import chalk from "chalk";

import { AGENTS } from "./manifest.js";
import { installCommand, type InstallOptions } from "./commands/install.js";
import { listCommand } from "./commands/list.js";
import { searchCommand } from "./commands/search.js";
import { infoCommand } from "./commands/info.js";
import { validateCommand } from "./commands/validate.js";
import { compressCommand, type CompressOptions } from "./commands/compress.js";
import { buildMemoryCommand } from "./commands/memory.js";

const program = new Command();

program
  .name("skillforge")
  .description(
    "npm/homebrew for AI agent skills — install and manage skills across\n" +
      "Claude Code, Cursor, Codex, Gemini CLI, and Aider.",
  )
  .version("1.0.0", "-v, --version", "output the current version");

program
  .command("install")
  .alias("i")
  .description("install a skill or bundle into your AI agents")
  .argument("<skill-or-bundle>", "name of the skill or bundle to install")
  .option(
    "-a, --agent <agent>",
    `target agent (${[...AGENTS, "all"].join("|")}); defaults to all detected`,
  )
  .action((name: string, options: InstallOptions) =>
    installCommand(name, options),
  );

program
  .command("list")
  .alias("ls")
  .description("list all available skills, grouped by category")
  .action(() => listCommand());

program
  .command("search")
  .description("fuzzy-search skills by name, description, or tags")
  .argument("<query>", "search term")
  .action((query: string) => searchCommand(query));

program
  .command("info")
  .description("show full details for a skill")
  .argument("<skill>", "skill name")
  .action((name: string) => infoCommand(name));

program
  .command("validate")
  .description("run quality gates (security, sandbox, token cost) on a skill")
  .argument("<skill>", "skill name or path to a skill directory")
  .action((skill: string) => validateCommand(skill));

program
  .command("compress")
  .description("token-compress a file (or stdin) before it hits the LLM")
  .argument("[file]", "file to compress; reads stdin when omitted")
  .option("--json", "output the full structured record as JSON")
  .option("--max-tokens <n>", "hard ceiling on output tokens")
  .action((file: string | undefined, options: CompressOptions) =>
    compressCommand(file, options),
  );

program.addCommand(buildMemoryCommand());

program.showHelpAfterError(
  chalk.dim("(run `skillforge --help` for a list of commands)"),
);

async function main(): Promise<void> {
  try {
    await program.parseAsync(process.argv);
  } catch (err) {
    console.error(chalk.red(`✖ ${(err as Error).message}`));
    process.exitCode = 1;
  }
}

void main();
