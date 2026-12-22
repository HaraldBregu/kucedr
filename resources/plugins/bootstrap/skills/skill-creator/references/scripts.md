# Scripts in a skill

When to bundle a script, how Kucedr runs it, and how to write one an agent can use. Adapted from agentskills.io/skill-creation/using-scripts for Kucedr's sandbox.

## When to add one

- The reader would otherwise write the same parsing, conversion or calculation code on every run.
- The work must come out exactly the same every time: a format, a checksum, a validation.
- A one-line command of an installed program does the job: then write the command in `SKILL.md` and add no script.

## How Kucedr runs it

The reader runs scripts with `bash`, which runs in a sandbox:

- **Writes stay in the workspace.** A write anywhere else needs the folder named in `additionalRoots` and the user's approval; writes inside `~/.kucedr`, the skill's own folder included, are always refused. A script takes its output path as an argument, and the skill passes a workspace path.
- **No network by default.** A command that reaches a site needs the host in `allowHosts`, and the user approves hosts not yet allowed. Name every host the script contacts in `SKILL.md`.
- **Saved sign-ins are hidden** (`~/.npmrc`, `~/.pypirc`, `~/.git-credentials`, gcloud, az). A command that needs one must run with `elevated: true`, which the user approves each time.
- **Output is cut** to the last 2,000 lines or 50 KB of stdout and stderr together, and a notice names the file with the full output. Write large results to a file and print a short summary.
- **Long runs**: `timeout` in seconds stops a slow command; `background: true` starts it and returns at once, and `process` action `poll` or `log` (bot: `process_poll`, `process_log`) follows it.
- **No terminal input.** Nothing can answer a prompt. Use `pty: true` only for a program that refuses to run without a terminal.

Run a script from the workspace, by its absolute path: the skill folder the reader was given when the skill loaded, plus the relative path. Start it with its interpreter (`python3`, `node`, `sh`): a file made with `write` is not executable, so `./script.sh` ends with `Permission denied`.

```markdown
2. Run `python3 <skill folder>/scripts/summarize.py --input <export> --output out/summary.json`
   with `bash`.
```

## Dependencies

- Prefer the standard library of an interpreter the user surely has: `python3`, `node`, POSIX shell tools.
- Check before use, and stop with a clear message when a program is missing; never install it yourself:

```markdown
1. Run `command -v pdftotext` with `bash`. If it prints nothing, tell the user to
   install poppler (`brew install poppler` on macOS) and stop.
```

- Put hard requirements in `compatibility`: `Needs python3 3.10 or later and pdftotext on PATH.`
- Avoid runners that download packages on first use (`uv run` with inline dependencies, `npx`, `bunx`, `pipx run`): they need network hosts and write caches outside the workspace, which the sandbox refuses. If a package is really needed, have the user install it and check for it as above.
- For a one-off command of an installed program, pin the version when the program's output changes between versions.

## Designing the script

1. **Never prompt.** Take everything as flags, arguments or stdin. When a value is missing, fail at once and say what is valid:

```
Error: --region is required. Valid: eu, us, apac.
```

2. **Document `--help`**: one line on what it does, every flag, one example, and the exit codes.
3. **Errors say what went wrong and what to do**: `Error: column "net" not found in sales.csv. Columns: date, region, total.`
4. **Structured output**: JSON (or CSV) on stdout; progress, warnings and errors on stderr.
5. **Exit codes**: `0` success, `1` bad input, `2` a missing file or program. List them in `--help`.
6. **Safe to run twice**: create only when missing, overwrite only the output path given.
7. **Destructive work** has `--dry-run`, which prints what would change, and the skill runs it first.
8. **Predictable size**: cap the printed output, or write everything to `--output` and print a summary.

Example, standard library only:

```python
#!/usr/bin/env python3
"""Summarize a sales CSV: totals per region and the top products.

Usage: summarize.py --input sales.csv [--output summary.json] [--top 10]
Exit codes: 0 ok, 1 bad input, 2 file not found.
"""
import argparse, csv, json, sys
from collections import Counter

def fail(message, code):
    print(f"Error: {message}", file=sys.stderr)
    sys.exit(code)

parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
parser.add_argument("--input", required=True, help="CSV with region, product, total columns")
parser.add_argument("--output", help="write the JSON here instead of stdout")
parser.add_argument("--top", type=int, default=10, help="how many products to list")
args = parser.parse_args()

try:
    with open(args.input, newline="", encoding="utf-8") as handle:
        sample = handle.read(4096)
        handle.seek(0)
        rows = list(csv.DictReader(handle, dialect=csv.Sniffer().sniff(sample, ";,")))
except FileNotFoundError:
    fail(f"{args.input} not found.", 2)

missing = {"region", "product", "total"} - set(rows[0] if rows else {})
if missing:
    fail(f"missing columns {sorted(missing)} in {args.input}.", 1)

regions, products = Counter(), Counter()
for row in rows:
    amount = float(row["total"].replace(",", "."))
    regions[row["region"]] += amount
    products[row["product"]] += amount

result = {"rows": len(rows), "regions": dict(regions), "top": products.most_common(args.top)}
text = json.dumps(result, indent=2)
if args.output:
    with open(args.output, "w", encoding="utf-8") as handle:
        handle.write(text)
    print(f"Wrote {args.output}", file=sys.stderr)
else:
    print(text)
```

## Referring to scripts in SKILL.md

List them once, then use them in the steps:

```markdown
## Scripts

- `scripts/summarize.py`: totals per region and top products of a sales CSV, as JSON.
  Run with `--help` for the flags.
```

## Checking a script

Before handing the skill over, with `bash` from the workspace:

1. `--help` prints the usage and exits `0`.
2. A small real input gives the expected output; read it, do not just check the exit code.
3. A bad input (a missing file, a wrong column) prints a clear error and a non-zero exit code.
4. Run it from another folder than its own: paths must not depend on the current folder.
5. If the interpreter is missing on this machine, say so instead of claiming the script works.
