---
name: kucedr
description: Look after a project folder with ready-made scripts instead of ad hoc commands - a workspace inventory (what is here, how big, how stale), a repo health check (lint, types, tests and a verdict), a check of the docs against the source, a changelog section and release notes drafted from git commits, a small benchmark runner, and planning-folder upkeep. Use when the user asks what a folder holds, whether a repository is healthy, whether the docs still match the code, for a changelog or release notes, to run a benchmark task, or to tidy a planning folder. Not for fixing what the checks find, and not for writing code.
version: 1.0.0
harnesses: [all]
license: MIT
---

# Kucedr

Seven scripts for the upkeep of a project folder. Each one prints a report that is the same every time for the same folder, so run the script and report what it printed: do not rebuild its numbers by hand.

## Running a script

The scripts are in this skill's `scripts/` folder and need only Node.js 20 or later, no install:

```bash
node <this skill's folder>/scripts/inventory.mjs <folder>
```

Use the absolute path of the script. Every script takes the folder to work on as its first argument (the current folder when left out) and prints its inputs, its output and an example with `--help`. The same detail is in [references/scripts.md](references/scripts.md): read it before the first use of a script, not up front.

| Script | Use it for | Writes |
|---|---|---|
| [scripts/inventory.mjs](scripts/inventory.mjs) | What a folder holds, its size, and what has not been touched | never |
| [scripts/health.mjs](scripts/health.mjs) | Lint, types, tests and a verdict for a Node project | never; `--run` runs the project's own checks |
| [scripts/consistency.mjs](scripts/consistency.mjs) | Paths and npm scripts named in Markdown that no longer exist | never |
| [scripts/changelog.mjs](scripts/changelog.mjs) | A changelog section from the commits since the last tag | `--write` inserts it into `CHANGELOG.md` |
| [scripts/notes.mjs](scripts/notes.mjs) | A release-notes draft from the same commits | `--out <file>` saves it; never over a file |
| [scripts/benchmark.mjs](scripts/benchmark.mjs) | One benchmark run: clone, command under a cap, diff, result file | `--run` does the run; without it, only the plan |
| [scripts/planning.mjs](scripts/planning.mjs) | Finished, stale and undocumented items of a planning folder | `--write` moves finished items under "Done" |

## Rules

- **Read first.** Without a flag from the last column a script changes nothing. Run it that way, show the user the result, and add the flag only when the user asked for the effect or agrees to it.
- **`--run` costs something.** `health.mjs --run` executes the project's lint, typecheck and test scripts, which can take minutes. `benchmark.mjs --run` starts another program that may spend the user's model quota. Say so before either.
- **The reports are evidence, not verdicts on people's work.** `consistency.mjs` flags a claim by pattern: a path in a document that describes a plan or the past may be right to stay. Give the list and let the user decide what is stale.
- **A draft is a draft.** `changelog.mjs` and `notes.mjs` sort commit subjects by their first word. Rewrite the result for readers before it is published, and drop the entries users do not care about.

## When something is missing

- **No shell tool in this session, or no `node`:** say which script would answer the question and that it cannot run here. Then do the part that reading files allows (list a folder, read `package.json`, compare a document with the tree) and say that the result is partial.
- **Not a git repository:** `changelog.mjs`, `notes.mjs` and `benchmark.mjs` need one and say so. `inventory.mjs`, `consistency.mjs` and `planning.mjs` do not.
- **A script fails:** report its message as it is. Do not replace the script with a hand-written command that guesses the same answer.

## Reporting

Lead with the answer the user asked for (the verdict, the number of stale claims, the draft), then the lines of the report that support it. Name the script and the flags used, so the user can run it again.
