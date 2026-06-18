import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "fs-extra";

import {
  BundleManifestSchema,
  RegistryIndexSchema,
  SkillManifestSchema,
  type BundleManifest,
  type RegistryIndex,
  type SkillManifest,
} from "./manifest.js";

/** Package root, resolved relative to this module (works from `dist/` or `src/`). */
const PKG_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

/**
 * Absolute path to the registry directory shipped with the package
 * (`<pkgRoot>/registry`). Holds the registry index of skills and bundles.
 */
export const REGISTRY_DIR = path.join(PKG_ROOT, "registry");

/**
 * Absolute path to the skills tree (`<pkgRoot>/skills`). Each skill lives in its
 * own folder `skills/<name>/` containing a `skill.json` manifest plus its source
 * files (e.g. `SKILL.md`).
 */
export const SKILLS_DIR = path.join(PKG_ROOT, "skills");

const INDEX_PATH = path.join(REGISTRY_DIR, "index.json");

/**
 * Resolve the on-disk directory that contains a skill's manifest and source
 * files: `<pkgRoot>/skills/<name>`. Manifest `files[].source` paths are relative
 * to this directory.
 *
 * @param skill - The skill manifest to locate.
 * @returns Absolute path to the skill's directory.
 */
export function getSkillDir(skill: SkillManifest): string {
  return path.join(SKILLS_DIR, skill.name);
}

/** Raised when registry data is missing or fails schema validation. */
export class RegistryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RegistryError";
  }
}

/**
 * Load and validate the registry index (`registry/index.json`).
 *
 * @returns The parsed {@link RegistryIndex}.
 * @throws {RegistryError} If the index is absent or malformed.
 */
export async function loadIndex(): Promise<RegistryIndex> {
  if (!(await fs.pathExists(INDEX_PATH))) {
    throw new RegistryError(`Registry index not found at ${INDEX_PATH}`);
  }

  let raw: unknown;
  try {
    raw = await fs.readJSON(INDEX_PATH);
  } catch (err) {
    throw new RegistryError(
      `Failed to parse registry index: ${(err as Error).message}`,
    );
  }

  const parsed = RegistryIndexSchema.safeParse(raw);
  if (!parsed.success) {
    throw new RegistryError(
      `Invalid registry index: ${parsed.error.issues
        .map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`)
        .join("; ")}`,
    );
  }
  return parsed.data;
}

/**
 * Load and validate a single skill manifest by name.
 *
 * @param name - The skill identifier (matches `skills/<name>/skill.json`).
 * @returns The validated {@link SkillManifest}.
 * @throws {RegistryError} If the manifest is missing or invalid.
 */
export async function getSkill(name: string): Promise<SkillManifest> {
  const manifestPath = path.join(SKILLS_DIR, name, "skill.json");
  if (!(await fs.pathExists(manifestPath))) {
    throw new RegistryError(`Skill "${name}" not found in registry`);
  }

  let raw: unknown;
  try {
    raw = await fs.readJSON(manifestPath);
  } catch (err) {
    throw new RegistryError(
      `Failed to parse manifest for "${name}": ${(err as Error).message}`,
    );
  }

  const parsed = SkillManifestSchema.safeParse(raw);
  if (!parsed.success) {
    throw new RegistryError(
      `Invalid manifest for "${name}": ${parsed.error.issues
        .map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`)
        .join("; ")}`,
    );
  }
  return parsed.data;
}

/**
 * Resolve a bundle by name from the registry index.
 *
 * @param name - The bundle identifier.
 * @returns The matching {@link BundleManifest}, or `null` if none exists.
 */
export async function getBundle(name: string): Promise<BundleManifest | null> {
  const index = await loadIndex();
  const bundle = index.bundles.find((b) => b.name === name);
  if (!bundle) return null;

  // Re-validate to surface any drift in the embedded bundle entry.
  const parsed = BundleManifestSchema.safeParse(bundle);
  if (!parsed.success) {
    throw new RegistryError(
      `Invalid bundle "${name}": ${parsed.error.issues
        .map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`)
        .join("; ")}`,
    );
  }
  return parsed.data;
}

/**
 * Load every skill manifest referenced by the registry index.
 *
 * Skills that fail to load are skipped; their names are returned alongside the
 * successfully loaded manifests so callers can surface warnings.
 *
 * @returns The loaded skills and the names that could not be loaded.
 */
export async function listSkills(): Promise<{
  skills: SkillManifest[];
  failed: string[];
}> {
  const index = await loadIndex();
  const skills: SkillManifest[] = [];
  const failed: string[] = [];

  await Promise.all(
    index.skills.map(async (name) => {
      try {
        skills.push(await getSkill(name));
      } catch {
        failed.push(name);
      }
    }),
  );

  skills.sort((a, b) => a.name.localeCompare(b.name));
  failed.sort();
  return { skills, failed };
}

/**
 * List all bundles declared in the registry index.
 *
 * @returns The available {@link BundleManifest}s.
 */
export async function listBundles(): Promise<BundleManifest[]> {
  const index = await loadIndex();
  return [...index.bundles].sort((a, b) => a.name.localeCompare(b.name));
}

/** A skill paired with a relevance score from {@link searchSkills}. */
export interface SkillSearchResult {
  skill: SkillManifest;
  /** Higher is a better match. */
  score: number;
}

/**
 * Fuzzy-search skills by name, description, and tags.
 *
 * Scoring is weighted: name matches rank highest, then tags, then description.
 * An empty query returns all skills (score 0), preserving alphabetical order.
 *
 * @param query - The search string (case-insensitive).
 * @returns Matching skills ordered by descending relevance.
 */
export async function searchSkills(query: string): Promise<SkillSearchResult[]> {
  const { skills } = await listSkills();
  const q = query.trim().toLowerCase();

  if (!q) {
    return skills.map((skill) => ({ skill, score: 0 }));
  }

  const results: SkillSearchResult[] = [];
  for (const skill of skills) {
    const name = skill.name.toLowerCase();
    const description = skill.description.toLowerCase();
    const tags = skill.tags.map((t) => t.toLowerCase());
    const category = skill.category.toLowerCase();

    let score = 0;
    if (name === q) score += 100;
    else if (name.startsWith(q)) score += 60;
    else if (name.includes(q)) score += 40;

    if (tags.some((t) => t === q)) score += 30;
    else if (tags.some((t) => t.includes(q))) score += 15;

    if (category.includes(q)) score += 10;
    if (description.includes(q)) score += 8;

    if (score > 0) results.push({ skill, score });
  }

  results.sort(
    (a, b) => b.score - a.score || a.skill.name.localeCompare(b.skill.name),
  );
  return results;
}
