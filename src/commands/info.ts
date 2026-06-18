import chalk from "chalk";

import { getBundle, getSkill, RegistryError } from "../registry.js";
import type { BundleManifest, SkillManifest } from "../manifest.js";
import { AGENT_LABELS } from "../installer.js";

/**
 * Handle `skillforge info <name>`.
 *
 * Prints the full manifest details for a single skill, or — when the name
 * matches a bundle — the bundle's contents.
 *
 * @param name - The skill or bundle name to inspect.
 */
export async function infoCommand(name: string): Promise<void> {
  // A bundle takes precedence when the name matches one.
  let bundle: BundleManifest | null = null;
  try {
    bundle = await getBundle(name);
  } catch (err) {
    console.error(chalk.red(`✖ ${(err as Error).message}`));
    process.exitCode = 1;
    return;
  }
  if (bundle) {
    await printBundle(bundle);
    return;
  }

  let skill: SkillManifest;
  try {
    skill = await getSkill(name);
  } catch (err) {
    if (err instanceof RegistryError) {
      console.error(chalk.red(`✖ ${err.message}`));
    } else {
      console.error(chalk.red(`✖ ${(err as Error).message}`));
    }
    process.exitCode = 1;
    return;
  }

  const field = (label: string, value: string) =>
    `${chalk.dim(label.padEnd(12))} ${value}`;

  console.log();
  console.log(
    chalk.bold.cyan(skill.name) + chalk.dim(`  v${skill.version}`),
  );
  console.log(chalk.dim("─".repeat(40)));
  console.log(field("Description", skill.description));
  console.log(field("Author", skill.author));
  console.log(field("Category", chalk.magenta(skill.category)));
  console.log(
    field(
      "Agents",
      skill.agents.map((a) => AGENT_LABELS[a]).join(", "),
    ),
  );
  console.log(
    field(
      "Tags",
      skill.tags.length > 0 ? skill.tags.join(", ") : chalk.dim("(none)"),
    ),
  );

  console.log(`\n${chalk.dim("Files")}`);
  for (const file of skill.files) {
    console.log(`  ${chalk.green(file.source)} ${chalk.dim("→")} ${file.target}`);
  }

  if (skill.postInstall) {
    console.log(`\n${chalk.dim("Post-install")}`);
    console.log(`  ${chalk.yellow(skill.postInstall)}`);
  }

  console.log(
    chalk.dim(`\nInstall with: `) +
      chalk.cyan(`skillforge install ${skill.name}`),
  );
  console.log();
}

/** Render a bundle's details, resolving each member skill for a one-line summary. */
async function printBundle(bundle: BundleManifest): Promise<void> {
  console.log();
  console.log(
    chalk.bold.green(bundle.name) + chalk.dim("  (bundle)"),
  );
  console.log(chalk.dim("─".repeat(40)));
  console.log(`${chalk.dim("Description".padEnd(12))} ${bundle.description}`);
  console.log(`${chalk.dim("Skills".padEnd(12))} ${bundle.skills.length}`);

  console.log(`\n${chalk.dim("Includes")}`);
  for (const skillName of bundle.skills) {
    try {
      const skill = await getSkill(skillName);
      console.log(
        `  ${chalk.cyan(skill.name)} ${chalk.dim(`v${skill.version}`)}` +
          `\n    ${skill.description}`,
      );
    } catch {
      console.log(
        `  ${chalk.cyan(skillName)} ${chalk.red("(unresolved)")}`,
      );
    }
  }

  console.log(
    chalk.dim(`\nInstall with: `) +
      chalk.cyan(`skillforge install ${bundle.name}`),
  );
  console.log();
}
