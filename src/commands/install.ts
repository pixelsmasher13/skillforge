import chalk from "chalk";
import ora from "ora";

import { AGENTS, type Agent, type SkillManifest } from "../manifest.js";
import { getBundle, getSkill, RegistryError } from "../registry.js";
import {
  AGENT_LABELS,
  detectAgents,
  installSkill,
} from "../installer.js";

/** Options accepted by the `install` command. */
export interface InstallOptions {
  /** Target agent, or "all" to use every detected agent. */
  agent?: Agent | "all";
}

/** Valid values for the `--agent` flag. */
const AGENT_CHOICES = [...AGENTS, "all"] as const;

/**
 * Resolve the set of agents to install into based on the `--agent` flag and the
 * agents detected on this machine.
 */
async function resolveTargetAgents(
  option: Agent | "all" | undefined,
): Promise<Agent[]> {
  if (option && option !== "all") {
    return [option];
  }
  return detectAgents();
}

/**
 * Handle `skillforge install <name>`.
 *
 * Resolves `<name>` as either a skill or a bundle, determines the target agents,
 * and installs the relevant skill files with live spinner feedback.
 *
 * @param name - The skill or bundle name to install.
 * @param options - Parsed command options.
 */
export async function installCommand(
  name: string,
  options: InstallOptions,
): Promise<void> {
  if (options.agent && !AGENT_CHOICES.includes(options.agent)) {
    console.error(
      chalk.red(
        `✖ Unknown agent "${options.agent}". Valid: ${AGENT_CHOICES.join(", ")}`,
      ),
    );
    process.exitCode = 1;
    return;
  }

  const targets = await resolveTargetAgents(options.agent);
  if (targets.length === 0) {
    console.error(
      chalk.red("✖ No supported agents detected.") +
        chalk.dim(
          `\n  Install one of: ${Object.values(AGENT_LABELS).join(", ")}` +
            `\n  Or target one explicitly with ${chalk.cyan("--agent <name>")}.`,
        ),
    );
    process.exitCode = 1;
    return;
  }

  // Resolve the requested name to a concrete list of skill manifests.
  let skills: SkillManifest[];
  let installingBundle = false;
  try {
    const bundle = await getBundle(name);
    if (bundle) {
      installingBundle = true;
      console.log(
        chalk.bold(`📦 Bundle ${chalk.cyan(bundle.name)}`) +
          chalk.dim(` — ${bundle.description}`),
      );
      skills = await Promise.all(bundle.skills.map((s) => getSkill(s)));
    } else {
      skills = [await getSkill(name)];
    }
  } catch (err) {
    if (err instanceof RegistryError) {
      console.error(chalk.red(`✖ ${err.message}`));
    } else {
      console.error(chalk.red(`✖ ${(err as Error).message}`));
    }
    process.exitCode = 1;
    return;
  }

  console.log(
    chalk.dim(
      `Target agent(s): ${targets.map((a) => AGENT_LABELS[a]).join(", ")}\n`,
    ),
  );

  let failures = 0;
  for (const skill of skills) {
    for (const agent of targets) {
      if (!skill.agents.includes(agent)) {
        console.log(
          chalk.yellow(
            `⊘ ${skill.name} → ${AGENT_LABELS[agent]} ` +
              chalk.dim("(skill does not support this agent)"),
          ),
        );
        continue;
      }

      const spinner = ora(
        `Installing ${chalk.cyan(skill.name)} → ${AGENT_LABELS[agent]}`,
      ).start();
      try {
        const result = await installSkill(skill, agent);
        spinner.succeed(
          `${chalk.cyan(skill.name)} → ${AGENT_LABELS[agent]} ` +
            chalk.dim(`(${result.installed.length} file(s))`),
        );
      } catch (err) {
        failures += 1;
        spinner.fail(
          `${chalk.cyan(skill.name)} → ${AGENT_LABELS[agent]} ` +
            chalk.red((err as Error).message),
        );
      }
    }

    if (skill.postInstall) {
      console.log(
        chalk.dim(`  ↳ postInstall: `) + chalk.yellow(skill.postInstall),
      );
    }
  }

  console.log();
  if (failures > 0) {
    console.log(chalk.red(`Completed with ${failures} failure(s).`));
    process.exitCode = 1;
  } else {
    const label = installingBundle ? "Bundle" : "Skill";
    console.log(chalk.green(`✔ ${label} "${name}" installed.`));
  }
}
