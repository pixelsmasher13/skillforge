import os from "node:os";
import path from "node:path";
import fs from "fs-extra";

import { AGENTS, type Agent, type SkillManifest } from "./manifest.js";
import { getSkillDir } from "./registry.js";

/** Human-friendly display names for each supported agent. */
export const AGENT_LABELS: Record<Agent, string> = {
  "claude-code": "Claude Code",
  cursor: "Cursor",
  codex: "Codex",
  gemini: "Gemini CLI",
  aider: "Aider",
};

/**
 * Resolve the on-disk install directory for an agent on the current platform.
 *
 * Locations follow each tool's documented config conventions and are anchored at
 * the user's home directory, so they work uniformly on macOS, Linux, and Windows.
 *
 * @param agent - The target agent.
 * @returns Absolute path to the directory skills are installed into.
 */
export function getAgentDir(agent: Agent): string {
  const home = os.homedir();
  switch (agent) {
    case "claude-code":
      return path.join(home, ".claude", "skills");
    case "cursor":
      return path.join(home, ".cursor", "rules");
    case "codex":
      return path.join(home, ".codex");
    case "gemini":
      return path.join(home, ".gemini");
    case "aider":
      return path.join(home, ".aider");
  }
}

/**
 * The root marker directory whose existence indicates an agent is installed.
 * Distinct from {@link getAgentDir}, which may be a not-yet-created subfolder.
 */
function getAgentRoot(agent: Agent): string {
  const home = os.homedir();
  switch (agent) {
    case "claude-code":
      return path.join(home, ".claude");
    case "cursor":
      return path.join(home, ".cursor");
    case "codex":
      return path.join(home, ".codex");
    case "gemini":
      return path.join(home, ".gemini");
    case "aider":
      return path.join(home, ".aider");
  }
}

/**
 * Detect which supported agents are installed for the current user by probing
 * their config directories.
 *
 * @returns The list of detected agents (possibly empty).
 */
export async function detectAgents(): Promise<Agent[]> {
  const detected = await Promise.all(
    AGENTS.map(async (agent) =>
      (await fs.pathExists(getAgentRoot(agent))) ? agent : null,
    ),
  );
  return detected.filter((a): a is Agent => a !== null);
}

/** Outcome of installing a single skill into a single agent. */
export interface InstallResult {
  agent: Agent;
  /** Absolute paths of the files written. */
  installed: string[];
}

/**
 * Install a skill's files into a specific agent's directory.
 *
 * Each manifest `files[]` entry copies `source` (resolved against the skill's
 * own directory) to `target` (resolved against the agent directory). Existing
 * files are overwritten. Any `postInstall` command is *not* executed here — that
 * is the caller's responsibility once file copying succeeds.
 *
 * @param skill - The validated skill manifest to install.
 * @param agent - The agent to install into.
 * @returns The {@link InstallResult} describing what was written.
 * @throws If a declared source file is missing or a copy fails.
 */
export async function installSkill(
  skill: SkillManifest,
  agent: Agent,
): Promise<InstallResult> {
  if (!skill.agents.includes(agent)) {
    throw new Error(
      `Skill "${skill.name}" does not support agent "${AGENT_LABELS[agent]}"`,
    );
  }

  const agentDir = getAgentDir(agent);
  await fs.ensureDir(agentDir);

  const skillDir = getSkillDir(skill);
  const installed: string[] = [];
  for (const file of skill.files) {
    const sourcePath = path.resolve(skillDir, file.source);
    if (!(await fs.pathExists(sourcePath))) {
      throw new Error(
        `Source file "${file.source}" for skill "${skill.name}" not found`,
      );
    }
    const targetPath = path.resolve(agentDir, file.target);
    await fs.ensureDir(path.dirname(targetPath));
    await fs.copy(sourcePath, targetPath, { overwrite: true });
    installed.push(targetPath);
  }

  return { agent, installed };
}
