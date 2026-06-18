import chalk from "chalk";

import { RegistryError, searchSkills } from "../registry.js";

/**
 * Handle `skillforge search <query>`.
 *
 * Performs a fuzzy search across skill names, tags, and descriptions and prints
 * ranked results.
 *
 * @param query - The user's search string.
 */
export async function searchCommand(query: string): Promise<void> {
  let results;
  try {
    results = await searchSkills(query);
  } catch (err) {
    if (err instanceof RegistryError) {
      console.error(chalk.red(`✖ ${err.message}`));
    } else {
      console.error(chalk.red(`✖ ${(err as Error).message}`));
    }
    process.exitCode = 1;
    return;
  }

  if (results.length === 0) {
    console.log(
      chalk.yellow(`No skills match "${query}".`) +
        chalk.dim(`\nTry ${chalk.cyan("skillforge list")} to browse everything.`),
    );
    return;
  }

  console.log(
    chalk.dim(`\nFound ${results.length} result(s) for "${query}":\n`),
  );
  for (const { skill } of results) {
    const tags =
      skill.tags.length > 0 ? chalk.dim(`  [${skill.tags.join(", ")}]`) : "";
    console.log(
      `${chalk.cyan(skill.name)} ${chalk.dim(`v${skill.version}`)} ` +
        chalk.dim(`· ${skill.category}`),
    );
    console.log(`  ${skill.description}${tags}\n`);
  }
}
