import { z } from "zod";

/**
 * Supported AI coding agents. A skill declares which agents it targets, and the
 * installer maps each one to a concrete on-disk location.
 */
export const AGENTS = ["claude-code", "cursor", "codex", "gemini", "aider"] as const;

/** A single supported agent identifier. */
export type Agent = (typeof AGENTS)[number];

/** Zod schema for an {@link Agent} identifier. */
export const AgentSchema = z.enum(AGENTS);

/**
 * A file mapping describing where a skill's source file lives in the package and
 * where it should be written, relative to the target agent's skills directory.
 */
export const FileMappingSchema = z.object({
  /** Path to the source file within the skill package (relative to the manifest). */
  source: z.string().min(1),
  /** Destination path relative to the resolved agent install directory. */
  target: z.string().min(1),
});

/** A single {@link FileMappingSchema} entry. */
export type FileMapping = z.infer<typeof FileMappingSchema>;

/**
 * Full manifest for an individual skill. Stored as
 * `registry/skills/<name>.json` and validated on load.
 */
export const SkillManifestSchema = z.object({
  /** Unique, lowercase, kebab-case skill identifier. */
  name: z.string().min(1),
  /** Semantic version string. */
  version: z.string().min(1),
  /** One-line, human-readable summary. */
  description: z.string().min(1),
  /** Skill author or maintainer. */
  author: z.string().min(1),
  /** Free-form tags used for search and discovery. */
  tags: z.array(z.string()).default([]),
  /** Agents this skill supports. */
  agents: z.array(AgentSchema).min(1),
  /** Files copied into the agent directory on install. */
  files: z.array(FileMappingSchema).min(1),
  /** Optional shell command run after files are copied. */
  postInstall: z.string().optional(),
  /** Optional path to a test script, relative to the skill root. */
  tests: z.string().optional(),
  /** Category used to group skills in listings. */
  category: z.string().min(1),
});

/** A validated skill manifest. */
export type SkillManifest = z.infer<typeof SkillManifestSchema>;

/**
 * A curated collection of skills installed together under one name.
 */
export const BundleManifestSchema = z.object({
  /** Unique bundle identifier. */
  name: z.string().min(1),
  /** One-line summary of what the bundle provides. */
  description: z.string().min(1),
  /** Names of the skills included in this bundle. */
  skills: z.array(z.string().min(1)).min(1),
});

/** A validated bundle manifest. */
export type BundleManifest = z.infer<typeof BundleManifestSchema>;

/**
 * Top-level registry index (`registry/index.json`). Lists the skills and
 * bundles known to this registry; full skill manifests are loaded on demand.
 */
export const RegistryIndexSchema = z.object({
  /** Skill names available in the registry. */
  skills: z.array(z.string()).default([]),
  /** Bundles available in the registry. */
  bundles: z.array(BundleManifestSchema).default([]),
});

/** A validated registry index. */
export type RegistryIndex = z.infer<typeof RegistryIndexSchema>;
