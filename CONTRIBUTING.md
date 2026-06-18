# Contributing to skillforge

Thanks for helping build the **npm for AI agent skills**. This guide explains how to submit a skill, what the quality gates check, and how to get your PR merged fast.

## TL;DR

1. Fork & clone
2. `npm install && npm run build`
3. Create your skill under `skills/<your-skill-name>/`
4. Run `npx skillforge validate <your-skill-name>` — must PASS
5. Add your skill to `registry/index.json`
6. Open a PR using the **Skill Request** template

## Repository layout

```
src/             # CLI source (TypeScript, strict, NodeNext)
skills/          # All seeded skills live here
  <name>/
    skill.json   # Manifest (validated against SkillManifestSchema)
    SKILL.md     # The actual skill content shown to the agent
registry/
  index.json     # Lists every skill + bundle
tests/           # vitest suite
```

## Submitting a new skill

### 1. Scaffold

```bash
mkdir -p skills/my-skill
```

Create `skills/my-skill/skill.json`:

```json
{
  "name": "my-skill",
  "version": "0.1.0",
  "description": "One sentence, under 120 chars, no marketing fluff.",
  "author": "your-github-handle",
  "category": "web-dev",
  "tags": ["react", "tailwind"],
  "agents": {
    "claude-code": { "supported": true },
    "cursor":      { "supported": true },
    "codex":       { "supported": true },
    "gemini":      { "supported": true },
    "aider":       { "supported": true }
  },
  "files": [
    { "source": "SKILL.md", "target": "my-skill/SKILL.md" }
  ]
}
```

Then write `skills/my-skill/SKILL.md`. Keep it **under 5000 tokens** (~20KB) — the token benchmark will warn if you go over.

### 2. Run the quality gates locally

```bash
npm run build
node dist/cli.js validate my-skill
```

You must see `PASS`. The validator runs three checks:

| Check | What it does | Fail condition |
|---|---|---|
| 🔒 Security scan | Regex sweep for `rm -rf /`, `curl \| bash`, env-var secret reads, `eval`, raw-IP URLs, obfuscation | Any **high** or **critical** finding |
| 🧪 Sandbox tests | Runs `tests/run.sh` (if present) in a temp dir with a hardened env, 30s timeout | Non-zero exit code |
| 💰 Token benchmark | Estimates token cost of all `.md` files | Warns over 5000 tokens (does not fail) |

### 3. Register it

Add an entry to `registry/index.json` under `"skills"`. Keep the file alphabetised.

### 4. Open a PR

Use the **Skill Request** template. CI will re-run `npm run build` + `npm test` + `validate` on every skill in the registry. Green checks = ready for review.

## Quality bar

A skill gets merged when it:

- ✅ Passes `validate` with **zero** high/critical security issues
- ✅ Has a `SKILL.md` that's task-focused (not a generic prompt dump)
- ✅ Declares accurate `agents` support — only mark `supported: true` if you've actually tested it
- ✅ Uses semver in `version`
- ✅ Has a `description` under 120 characters
- ✅ Is reasonably token-efficient (prefer <2000 tokens for the SKILL.md)

## Working on the CLI itself

```bash
npm install
npm run build      # tsc
npm test           # vitest
npm run dev        # tsx watch
```

Code style: strict TypeScript, NodeNext modules, `.js` extensions in imports, no `any`, no new runtime deps without discussion.

## Commit messages

We use Conventional Commits:

- `feat:` new feature or new skill
- `fix:` bug fix
- `docs:` README / docs only
- `test:` test changes
- `ci:` GitHub Actions changes
- `refactor:` no behaviour change
- `chore:` tooling, deps

## Code of Conduct

See [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md). Be kind, ship skills, leave the registry better than you found it.