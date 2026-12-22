---
name: refactor
description: Restructure code without changing what it does, using Kucedr's patch tool for multi-file edits, bash for finding every use and running the tests before and after, and undo to back out. Covers renames, moves, extracting or inlining functions and modules, removing duplication and dead code, and splitting large files. Use when the user asks to refactor, rename, move, extract, clean up, deduplicate or split code, and behaviour must stay the same.
version: 1.0.0
harnesses: [kucedr]
license: MIT
---

# Refactor

Change the shape of the code, never its behaviour, and prove it.

## Rules

- No behaviour change. If you find a bug on the way, note it and leave it; fix it in a separate step only if the user agrees.
- Green before you start: run the tests first. If they fail, stop and report; a refactor on a red suite proves nothing.
- One kind of change per step (a rename, then a move, then an extraction), each followed by the checks.
- Use `patch` for edits across several files in one atomic call; `edit` for a single exact replacement. Never `sed -i` across the tree.
- Keep public names, exports, file paths others import, CLI flags and config keys unless the user asked to change them; when they do change, update every use.

## 1. Baseline

1. `bash`: the project's test command, then its type check and linter. Record the results.
2. Find every use of what you will touch: `rg -n -w "<name>"`, including tests, docs, configs and string references (`rg -n "<name>"` without `-w` for dynamic uses such as routes, registries and i18n keys).

## 2. Change in steps

For each step:

1. Write the step in one line ("rename `getUser` to `loadUser` in 6 files").
2. Apply it with one `patch` covering every file.
3. Run the type check and the nearest tests. If they fail and the cause is not obvious, undo it with `edit` (action `undo`) and take a smaller step.
4. For moves and renames of files, use `bash` `git mv` so history follows, then `patch` the imports.

## 3. Prove it

1. Run the full baseline again: same tests, same type check, same linter. Compare with the baseline; any difference must be explained.
2. `bash` `git diff --stat` and read the diff for accidental behaviour changes: changed conditions, defaults, ordering, error messages.
3. `rg` the old names once more; nothing should remain except intended mentions.

## Output

```
Refactor: <what changed shape>
Steps: <one line each>
Checks: <before -> after for tests, types, lint>
Left alone: <bugs or smells noticed, with paths>
```
