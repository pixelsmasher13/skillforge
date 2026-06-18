# 🔨 skillforge

> **npm for AI agent skills — vetted, cross-agent, token-optimized.**

One command. Five agents. Zero broken weekend MCPs.

```bash
npx skillforge install web-dev
```

[![CI](https://github.com/skillforge/skillforge/actions/workflows/ci.yml/badge.svg)](https://github.com/skillforge/skillforge/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)
[![Skills](https://img.shields.io/badge/skills-5%20curated-blue.svg)](./registry/index.json)

---

## 😩 The problem

If you've built with Claude Code, Cursor, Codex, Gemini CLI, or Aider in the last six months, you've felt this:

> *"There are 10,000+ MCP servers listed but most are weekend projects that break the first time you use them."* — r/ClaudeAI

> *"The biggest problem I have hit is context compaction. My agent stuffs 500 tool outputs into the window and then dies."* — r/LocalLLaMA

> *"I want skills installable with ONE COMMAND across Claude Code, Cursor, Copilot, Codex, Gemini CLI — not 5 different setup READMEs."* — r/programming

The "skills" wave is real (`obra/superpowers`, `addyosmani/agent-skills`, `phuryn/pm-skills` are all trending), but the ecosystem is fragmented, unvetted, and bloats your context to oblivion.

**skillforge fixes all three.**

---

## ⚡ Quickstart

```bash
# Install a curated bundle for your stack — auto-detects your agent
npx skillforge install web-dev

# Or grab a single skill
npx skillforge install react-component-builder

# Browse what's available
npx skillforge list
npx skillforge search react
npx skillforge info web-dev

# Validate any skill before you ship it
npx skillforge validate ./my-skill

# Squeeze a noisy tool output through the compressor
cat build.log | npx skillforge compress
# → 4,213 → 612 tokens (85% saved via strip-ansi,dedupe-lines,truncate-long-output)

# Persistent cross-skill memory — solves Reddit's #1 wishlist
npx skillforge memory set my-skill last-pr "feat: add login"
npx skillforge memory share my-skill code-reviewer last-pr
```

That's it. No JSON config. No per-agent setup. No "first edit `~/.config/<thing>/<other-thing>.toml`".

---

## ✨ Features

|   | Feature | Why it matters |
|---|---|---|
| 📦 | **Curated registry** | Hand-reviewed skills, semver-pinned, no weekend-project landmines |
| 🔒 | **Quality gates** | Every skill runs through security scan + sandbox + token benchmark before merge |
| 🤖 | **5 agents, 1 command** | Claude Code, Cursor, Codex, Gemini CLI, Aider — auto-detected and configured |
| 🗜️ | **Token compression** | 6 strategies, 50–95% reduction on tool outputs, drop-in middleware |
| 🧠 | **Persistent memory** | SQLite-backed cross-session, cross-skill key/value store with tag search |
| 🎁 | **Starter bundles** | `web-dev`, `data-science`, `pm` — one install, batteries included |
| 🧪 | **Validator built-in** | `skillforge validate` runs the same gates the registry runs — ship with confidence |
| 🪶 | **Zero runtime bloat** | Strict TypeScript, ~5 deps, no telemetry, no daemon |

---

## 🆚 vs. raw MCP / skill installs

| | Raw MCP install | Manual skill copy-paste | **skillforge** |
|---|---|---|---|
| Install steps | 5–12 (clone, build, edit JSON, restart) | 3–6 (copy file, edit per-agent path) | **1** (`install <name>`) |
| Cross-agent | ❌ per-agent setup | ❌ per-agent paths | ✅ auto-detected |
| Security review | ❌ YOLO | ❌ YOLO | ✅ regex sweep + sandbox |
| Token cost known? | ❌ find out at runtime | ❌ find out at runtime | ✅ benchmarked in CI |
| Versioning | ❌ HEAD or bust | ❌ "whatever you copied" | ✅ semver in manifest |
| Output compression | ❌ | ❌ | ✅ built-in |
| Persistent memory | ❌ | ❌ | ✅ built-in |
| Uninstall | 😬 | 😬 | `skillforge uninstall <name>` |

---

## 🤖 Agent support matrix

| Agent | Install path | Status |
|---|---|---|
| **Claude Code** | `~/.claude/skills/<name>/` | ✅ Fully supported |
| **Cursor** | `~/.cursor/rules/<name>.mdc` | ✅ Fully supported |
| **Codex CLI** | `~/.codex/skills/<name>/` | ✅ Fully supported |
| **Gemini CLI** | `~/.gemini/extensions/<name>/` | ✅ Fully supported |
| **Aider** | `~/.aider/skills/<name>/` | ✅ Fully supported |

Each skill manifest declares per-agent support. The installer detects which agents you have installed and configures only those — no clutter in `$HOME`.

---

## 🏗️ Architecture

```mermaid
flowchart LR
    user([👤 You]) -->|skillforge install x| cli[skillforge CLI]

    subgraph Registry["📚 Curated Registry"]
      index[registry/index.json]
      skills[(skills/&lt;name&gt;/<br/>skill.json + SKILL.md)]
    end

    subgraph Gates["🔒 Quality gates (CI + local)"]
      sec[Security scan]
      sandbox[Sandbox tests]
      tokens[Token benchmark]
    end

    subgraph Runtime["🧠 Runtime modules"]
      compressor[Token compressor<br/>6 strategies]
      memory[(SQLite memory<br/>~/.skillforge/memory.db)]
    end

    subgraph Agents["🤖 Detected agents"]
      claude[Claude Code]
      cursor[Cursor]
      codex[Codex]
      gemini[Gemini]
      aider[Aider]
    end

    cli --> index
    cli --> Gates
    Gates --> skills
    cli -->|install| Agents
    skills -->|SKILL.md| Agents
    Agents -.tool output.-> compressor
    Agents <-->|set/get/share| memory
```

---

## 📚 What's in the box

**5 curated skills**, **3 bundles**, all validated:

- 🌐 **web-dev** bundle — `react-component-builder`, `api-route-generator`
- 📊 **data-science** bundle — `pandas-eda`, `jupyter-notebook-cleaner`
- 📝 **pm** bundle — `prd-writer`

Run `skillforge list` to see them all. New skills shipping weekly — see the [roadmap](#-roadmap).

---

## 🗺️ Roadmap

- [x] Core CLI (`install`, `list`, `search`, `info`, `validate`)
- [x] 5-agent install matrix
- [x] Token-compression middleware (6 strategies)
- [x] Persistent cross-skill memory (SQLite)
- [x] Quality gates (security scan + sandbox + token benchmark)
- [x] 5 seed skills + 3 bundles
- [ ] **v0.2** — community ratings & download counts
- [ ] **v0.2** — `skillforge update` with semver-aware upgrades
- [ ] **v0.3** — VS Code extension ("install from sidebar")
- [ ] **v0.3** — `skillforge doctor` (diagnose agent configs)
- [ ] **v0.4** — Private registries for teams (`skillforge registry add <url>`)
- [ ] **v0.4** — Skill telemetry opt-in (real token-cost-in-production stats)
- [ ] **v1.0** — Web registry browser at `skillforge.dev`

---

## 🤝 Contributing

We want your skills. The bar is **quality, not quantity** — every PR runs the same gates `skillforge validate` runs locally.

Read [CONTRIBUTING.md](./CONTRIBUTING.md) for:
- How to scaffold a new skill
- What the quality gates check (security regexes, sandbox env, token budgets)
- How to register it in `registry/index.json`
- Conventional commit format

Bug? Idea? [Open an issue](./.github/ISSUE_TEMPLATE/) — there's a template for skill requests too.

---

## 📜 License

MIT © skillforge contributors. See [LICENSE](./LICENSE).

> Built because we got tired of `git clone`-ing broken MCPs at 2am.