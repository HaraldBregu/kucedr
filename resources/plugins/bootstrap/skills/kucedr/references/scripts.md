# The scripts

Each script runs with `node <script> [folder] [flags]`, uses only Node.js built-ins, and prints the same text with `--help`. A flag it does not know ends it with exit code 2 and the usage. Unless a "Writes" line says otherwise, a script only reads.

## inventory.mjs

What is in a folder, how big it is and how stale.

- **Inputs:** `folder` (default: the current folder); `--stale <days>` after which an untouched file counts as stale (default 180); `--top <n>` rows per list (default 10); `--json`.
- **Output:** the totals (files, size, last change, stale files), then the top-level areas with files, size, last change and stale share, the commonest file types and the largest files. `.git`, `node_modules`, `dist`, `out`, `build`, `coverage` and cache folders are not counted.
- **Example:** `node inventory.mjs ~/projects/shop --stale 90`

```text
/Users/me/projects/shop: 3127 files, 19.6 MB, last change 2026-12-09, 8 untouched for 90+ days

Areas (files, size, last change, stale)
  src/                            1984     4.8 MB  2026-12-09  0%
```

## health.mjs

Lint, types and tests of a Node project, and a verdict.

- **Inputs:** `folder` with a `package.json` (default: the current folder); `--run` to run the checks; `--timeout <seconds>` per check (default 900); `--json`.
- **Output:** the git branch and the number of uncommitted files; one line per check with the npm script it maps to (`lint`; `typecheck`, `types`, `check-types` or `tsc`; `test`) and its state; the verdict: `not run`, `healthy`, `failing: <checks>` or `no checks to run`. A failed check shows the last 15 lines of its output. Exit code 1 when a check fails.
- **Runs:** nothing without `--run`. With it, the project's own scripts through `npm run`, one after the other.
- **Example:** `node health.mjs . --run --timeout 300`

```text
git: main, 2 uncommitted files
lint   npm run lint           passed in 14s
types  npm run typecheck      passed in 41s
tests  npm run test           failed in 63s
       | Tests: 1 failed, 212 passed
verdict: failing: tests
```

## consistency.mjs

Claims in a project's Markdown that no longer match the tree.

- **Inputs:** `folder` (default: the current folder); `--docs <subfolder>` to check only the Markdown under it; `--json`.
- **Checks:** a path in backticks (`src/main/index.ts`, `docs/SETUP.md:12`) must exist, when it starts with one of the project's top-level folders; an `npm run <script>` must be a script of the root `package.json`. Placeholders (`<name>`, `*`) and `CHANGELOG.md` are skipped.
- **Output:** one line per stale claim as `file:line  claim  (problem)`, then `N stale claims in M of K documents`.
- **Limits:** it matches patterns. A document about a plan or about history names paths that are right to be missing, and a path meant relative to another package can be flagged. Treat the list as candidates.
- **Example:** `node consistency.mjs . --docs docs`

```text
docs/SETUP.md:40  src/main/health/run.ts:35-44  (no such path)
docs/QUALITY.md:59  npm run network  (no such script in package.json)
2 stale claims in 2 of 119 documents
```

## changelog.mjs

A changelog section drafted from git commits, in the Keep a Changelog shape.

- **Inputs:** `folder`, a git repository (default: the current folder); `--from <ref>` (default: the latest tag, or the first commit when there is no tag); `--to <ref>` (default `HEAD`); `--version <x.y.z>` to head the section `[x.y.z] - <today>` instead of `[Unreleased]`; `--write`.
- **Output:** the section on standard output: commit subjects under Added, Changed, Fixed, Removed and Security, each with its short hash. A subject is sorted by its first word (Add, Fix, Remove, Harden) or its conventional prefix (`feat:`, `fix:`); everything else is Changed. Merge commits are left out.
- **Writes:** only with `--write`, which needs `--version`: the section goes into `CHANGELOG.md` above the latest release and below `[Unreleased]`. The file is created when there is none.
- **Example:** `node changelog.mjs . --from v1.2.3 --version 1.3.0`

```text
## [1.3.0] - 2026-12-09

### Added

- Add copy mode and collision handling to workspace entry transfer (744c3cdf9c)
```

## notes.mjs

A release-notes draft from the same commits, for a person to edit.

- **Inputs:** `folder`, a git repository (default: the current folder); `--from <ref>` and `--to <ref>` as for `changelog.mjs`; `--version <x.y.z>` for the title (default: the version in `package.json`); `--out <file>`.
- **Output:** Markdown on standard output: a title, a line of facts (date, commits, contributors, files changed), then New, Changed, Fixed, Removed and Security with at most 20 entries each, and the contributors.
- **Writes:** only with `--out <file>`. It fails when the file exists.
- **Example:** `node notes.mjs . --from v1.2.3 --out release-notes.md`

## benchmark.mjs

One benchmark run for a `benchmarks/` folder: one task, one contender, one fresh clone.

- **Inputs:** `--task <id>`, `--contender <id>` and `--fixture <repo>` (a path or URL to clone; never changed) are required, with the contender's command after `--` as one quoted string. Optional: `--commit <ref>` to pin the fixture, `--rep <n>` (default 1), `--cap <seconds>` wall clock (default 1800), `--accept <command>` run in the clone afterwards, `--dir <folder>` for the benchmarks folder (default `./benchmarks`, else the current folder), `--run`.
- **Output without `--run`:** the plan, step by step, and nothing else happens.
- **Writes, with `--run`:** `runs/<run>/repo` (the clone) and `runs/<run>/home` (an empty config folder, passed to the command as `RUN_HOME`), and in `results/raw`: `<run>.json`, `<run>.log` (the transcript), `<run>.diff` (untracked files included) and `<run>.acceptance.log`. The run id is `<task>__<contender>__r<n>`; a run that exists is refused, not overwritten.
- **Result file:** `run_id`, `task`, `contender`, `fixture` (name, commit), `started_at`, `ended_at`, `exit_reason` (`completed`, `timeout` or `error`), `exit_code`, `metrics.wall_clock_s`, `quality` (`pass` from the acceptance command or `null`, `files_touched`, `lines_added`, `lines_removed`), `artifacts` and the command. Tokens and cost are not measured: add them from the contender's own usage report.
- **Cap:** at the cap the command and every process it started are stopped, and the exit reason is `timeout`.
- **Example:**

```bash
node benchmark.mjs --task P0 --contender CX --fixture ./fixtures/cart --cap 600 \
  --accept "npm test" --run -- 'CODEX_HOME=$RUN_HOME codex exec "Fix the rounding bug" --json'
```

## planning.mjs

Upkeep of a planning folder built around a `todo.md`.

- **Inputs:** `folder` with a `todo.md` (default: `./planning`, else the current folder); `--stale <days>` (default 30); `--write`.
- **Format it reads:** a top-level line with a checkbox, an id in bold and a status in backticks (`open`, `in progress`, `blocked`, `done`), with optional indented checkbox sub-items, as below. The detail entry of an item is a heading that starts with its id (`### F-002 ...`) in another Markdown file of the folder.

  ```markdown
  - [ ] **F-002** Ship the starter scripts. `in progress`
    - [x] Workspace inventory.
    - [ ] Benchmark runner.
  ```
- **Output:** the counts by status and the age of `todo.md`, then three lists: finished items not yet under "Done" (checked, status `done`, or every sub-item checked), stale items (in progress or blocked while `todo.md` has not changed for the given days), and items without a detail entry.
- **Writes:** only with `--write`: the finished items move, with their sub-items and notes, under `## Done` at the end of `todo.md`, checked and with the status `done`. The heading is added when missing. Nothing else in the file changes.
- **Example:** `node planning.mjs ~/work/planning --stale 14`
