import chalk from "chalk";

import type { SkillManifest } from "../manifest.js";
import { listBundles, listSkills, RegistryError } from "../registry.js";

/**
 * Handle `skillforge list`.
 *
 * Prints every registered skill grouped by category, followed by any available
 * bundles. Empty registries get a friendly hint instead of a blank screen.
 */
export async function listCommand(): Promise<void> {
  let skills: SkillManifest[];
  let failed: string[];
  try {
    ({ skills, failed } = await listSkills());
  } catch (err) {
    if (err instanceof RegistryError) {
      console.error(chalk.red(`✖ ${err.message}`));
    } else {
      console.error(chalk.red(`✖ ${(err as Error).message}`));
    }
    process.exitCode = 1;
    return;
  }

  const bundles = await listBundles();

  if (skills.length === 0 && bundles.length === 0) {
    console.log(
      chalk.yellow("The registry is empty.") +
        chalk.dim("\nSkills will appear here once the registry is seeded."),
    );
    return;
  }

  if (skills.length > 0) {
    const byCategory = new Map<string, SkillManifest[]>();
    for (const skill of skills) {
      const list = byCategory.get(skill.category) ?? [];
      list.push(skill);
      byCategory.set(skill.category, list);
    }

    const categories = [...byCategory.keys()].sort((a, b) =>
      a.localeCompare(b),
    );

    console.log(chalk.bold.underline("\nSkills"));
    for (const category of categories) {
      console.log(`\n${chalk.magenta.bold(category)}`);
      for (const skill of byCategory.get(category)!) {
        const tags =
          skill.tags.length > 0
            ? chalk.dim(`  [${skill.tags.join(", ")}]`)
            : "";
        console.log(
          `  ${chalk.cyan(skill.name)} ${chalk.dim(`v${skill.version}`)}` +
            `\n    ${skill.description}${tags}`,
        );
      }
    }
  }

  if (bundles.length > 0) {
    console.log(chalk.bold.underline("\n\nBundles"));
    for (const bundle of bundles) {
      console.log(
        `\n  ${chalk.green(bundle.name)}` +
          `\n    ${bundle.description}` +
          chalk.dim(`\n    includes: ${bundle.skills.join(", ")}`),
      );
    }
  }

  if (failed.length > 0) {
    console.log(
      chalk.yellow(
        `\n⚠ ${failed.length} skill(s) failed to load: ${failed.join(", ")}`,
      ),
    );
  }

  console.log();
}
