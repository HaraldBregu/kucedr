---
name: explore-code
description: Map an unfamiliar codebase fast with Kucedr's tools - bash for structure, history and search, read for key files, and up to three read-only subagents in parallel for large repositories. Produces a short brief of what the project is, how to build, run and test it, where the main parts live, the conventions to follow, and the risky areas. Use before working in a repository you have not seen, when the user asks how a project works, where something is implemented, or for an onboarding summary.
version: 1.0.0
harnesses: [kucedr]
license: MIT
---

# Explore code

Learn a repository well enough to work in it, without reading all of it.

## Rules

- Read-only: change no file and run no install, build or migration unless the user asks.
- Prefer `rg` and `git` over reading whole trees. `read` with `offset` and `limit` for large files.
- Every claim in the brief points to a file or a command output.

## 1. Survey

One `bash` call:

```bash
git log --oneline -15; git shortlog -sn --since=6.months | head; ls -la; \
find . -maxdepth 2 -not -path '*/node_modules*' -not -path '*/.git*' -type d | head -60; \
git ls-files | sed 's/.*\.//' | sort | uniq -c | sort -rn | head -10
```

Then `read` the README, the main manifest (`package.json`, `pyproject.toml`, `Cargo.toml`, `go.mod`) and any `CLAUDE.md`, `AGENTS.md` or `CONTRIBUTING.md`.

## 2. Find the seams

- Entry points: `main`, `bin`, `scripts` in the manifest, server start files, CLI commands.
- How it builds, runs and tests: the exact commands, and where tests live.
- The main modules and what each owns; how data flows between them for one typical request or command.
- Conventions: naming, file layout, error handling, test style, lint and format config.

For a large repository, send up to three `subagent` tasks in one call, each on one area (for example "the server in src/main", "the UI in src/renderer", "tests and CI"), asking for: purpose, key files with one line each, entry points, and anything surprising. Give each the repository path and the output format.

## 3. Trace one path

Pick one real feature the user cares about and follow it end to end with `rg` and `read`: where it starts, what it calls, where state is stored. This proves the map.

## Output

```
What it is: <one paragraph>
Build / run / test: <commands>
Layout: <area - path - what it owns>
One path traced: <feature: file -> file -> file>
Conventions: <bullets>
Watch out for: <risky or surprising parts, with paths>
```

Offer to save the build and test commands in the project's `AGENTS.md` if it has none; write it only if the user agrees.
