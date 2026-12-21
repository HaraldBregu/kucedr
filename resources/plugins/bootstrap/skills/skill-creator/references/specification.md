# Kucedr skill format

Kucedr follows the open Agent Skills specification (agentskills.io/specification). Where Kucedr differs, this file says so; follow the Kucedr rule.

## Folder

```
<name>/
  SKILL.md
  references/
  scripts/
  assets/
```

- `SKILL.md` is required, spelled exactly so, directly in the folder. It must not be a link to a file outside the folder (`skill-path-escape`).
- Use only the three subfolders above. The app reads others, but Kucedr's own skills are held to these three, and the reader expects them.
- No symbolic links: a link that leaves the folder or points at a directory is skipped.
- The app looks one level down: `~/.kucedr/skills/<name>/SKILL.md`. A folder nested deeper, or one whose name starts with `.`, is not a skill.

## SKILL.md

YAML frontmatter between two `---` lines, starting on the very first line of the file, then the Markdown body:

```markdown
---
name: invoice-check
description: Check supplier invoices against the matching purchase orders and flag price, quantity and VAT differences. Use when the user has invoices to check, asks whether a bill is right, or wants an invoice compared with an order.
version: 1.0.0
harnesses: [kucedr]
license: MIT
compatibility: Needs python3 on PATH.
metadata:
  author: "Jane Doe"
---

# Invoice check
...
```

## Frontmatter fields

A missing or invalid required field hides the skill; Settings → Skills lists the folder with the error code shown here.

| Field | Required | Kucedr rule | Error |
|---|---|---|---|
| `name` | Yes | 1-64 characters matching `^[a-z0-9]+(-[a-z0-9]+)*$`: lowercase ASCII letters and digits, single hyphens between them. Equal to the folder name. | `missing-name`, `invalid-name`, `name-folder-mismatch` |
| `description` | Yes | Non-empty, at most 1024 characters. What the skill does and when to use it. | `missing-description`, `invalid-description` |
| `version` | No | Kucedr's own field, not in the open spec. A string or number; write `major.minor.patch`, such as `1.0.0`. Kucedr's bundled skills must have it. | `invalid-version` |
| `harnesses` | No | Kucedr's own field. A non-empty list of `all`, `kucedr`, `claude`, `codex`, `cline`, `pi`, `droid`, `opencode`. Without it the skill is offered to every agent. Always `[kucedr]` for skills made here. | `invalid-harnesses` |
| `license` | No | A string: a licence name, or the name of a licence file in the folder. | `invalid-license` |
| `compatibility` | No | 1-500 characters. Hard requirements only: programs, optional tools, network access. Most skills need none. | `invalid-compatibility` |
| `metadata` | No | A map of keys to values. Kucedr accepts string, number and boolean values; the open spec allows strings only, so quote them. Use specific key names. | `invalid-metadata` |
| `allowed-tools` | No | A non-empty space-separated string. Experimental in the open spec, and display-only in Kucedr: it grants and restricts nothing. Leave it out. | `invalid-allowed-tools` |

Any other field is ignored, with the warning `unknown-field`.

## YAML pitfalls

The frontmatter is YAML, and one mistake hides the whole skill with `invalid-skill-md`.

- A value that contains `: ` (colon and space), or `#` after a space, must be quoted or folded. Broken: `description: Use when: the user asks`. Fixed:

```yaml
description: "Use when: the user asks"
```

or

```yaml
description: >
  Check supplier invoices against the matching purchase orders.
  Use when the user has invoices to check.
```

- Quote a value that starts with `[`, `{`, `"`, `'`, `*`, `&`, `!`, `|`, `>`, `%`, `@` or a backtick.
- Inside double quotes, write `\"` for a quote and `\\` for a backslash. Single quotes need `''` for a quote.
- Indent with spaces, never tabs.
- `version: 1.0` is the number 1. Write `1.0.0`, or quote it.
- `harnesses: [kucedr]` and the block form `harnesses:` followed by `  - kucedr` are the same.

## Body

- Markdown, with no required sections. Recommended: the workflow as numbered steps, examples of inputs and outputs, rules, and gotchas.
- The whole body is sent when the skill loads, and again with every request until the agent unloads the skill at the end of its task or the user sends `/skill off <name>`.
- Aim for under 200 lines. Over 500 lines or 5,000 tokens gives the warning `large-instructions`; the app counts a token per 3 bytes of body, so keep the body under 15,000 bytes (`wc -c`). A body above a quarter of the model's context window is refused at load time.

## File references

- Refer to files by path relative to the skill folder: `references/vat.md`, `scripts/summarize.py`, `assets/report.md`.
- Link every reference file from `SKILL.md` itself, one level deep, with the condition for reading it. A reference file that sends the reader to another one is read late or not at all.
- A Markdown link must point at a file in the folder. Plain paths in backticks work as well and cannot break.
- A reference file over about 100 lines starts with a short list of its sections, so the reader can read only the part it needs with `read` `offset` and `limit`.

## What the reader receives on load

When the skill loads, the reader gets:

- the skill's `name`, an `id`, and `canonicalRoot`: the absolute path of the installed folder, against which it resolves every relative path;
- a list of every file in the folder except `SKILL.md`, up to the first 100;
- any load warnings, such as `large-instructions` or `skipped-resources`;
- the body without its frontmatter.

Since every file is listed, keep test cases, drafts and notes out of the folder.

## Limits

| Item | Limit |
|---|---|
| `SKILL.md` size | 256 KB, refused above it (`skill-too-large`) |
| `SKILL.md` body | warning above 500 lines or 15,000 bytes |
| Body share of the context window | refused above a quarter |
| Resource files listed to the reader | the first 100 |
| One resource file | 10 MB |
| Whole folder | 1,000 files, 50 MB, 12 folder levels |
| `description` | 1024 characters |
| `compatibility` | 500 characters |

The one-file and whole-folder limits are checked when a folder is uploaded through Settings → Skills; keep to them anyway.

## Differences from the open specification

| Topic | Open spec | Kucedr |
|---|---|---|
| Where skills live | Not fixed; clients scan folders such as `.agents/skills` | `~/.kucedr/skills/<name>`, plugins, and folders the user switched on under Other sources |
| `version` | Not a field; put it in `metadata` | A top-level field |
| `harnesses` | Not a field | Chooses which agents see the skill |
| `metadata` values | Strings | Strings, numbers or booleans |
| `allowed-tools` | Pre-approves tools (experimental) | Display only |
| Activation | Client decides | `/skill <name>`, a request in words, or the agent's `skill` tool; then pinned until the agent unloads it when its task is done, or `/skill off <name>` |
| Validation | `skills-ref validate <folder>` | The app validates on every read and shows errors in Settings → Skills |
