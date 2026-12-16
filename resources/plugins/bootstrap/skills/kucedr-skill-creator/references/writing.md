# Writing a skill body

How to write instructions another agent follows well. Adapted from the Agent Skills best practices (agentskills.io/skill-creation/best-practices) for Kucedr.

Sections: Spend context wisely · Calibrate control · Patterns · Naming tools · Style · Before and after

## Spend context wisely

A loaded skill is sent with every request until the user unloads it, and every token competes for the reader's attention with the chat itself.

**Add what the reader lacks; cut what it knows.** The reader already knows what a PDF is, how HTTP works and how to write Python. It does not know this user's folder layout, which supplier sends invoices in which format, or that their staging server needs a VPN. Test every line: would the reader get this wrong without it?

Before:

```markdown
## Extract the text

PDF (Portable Document Format) is a common format for documents. To get
the text out of one you need a library. There are several to choose from.
```

After:

```markdown
## Extract the text

Run `pdftotext -layout <file> -` with `bash`. Scanned invoices from
Acme have no text layer: when the output is empty, ask the user for the
original file instead of trying OCR.
```

**Aim for moderate detail.** Short steps with one worked example beat exhaustive coverage. When you find yourself writing a rule for every edge case, most of them are better left to the reader's judgment.

**Move what only some runs need into a reference file**, and say when to read it: "Read `references/vat.md` when the supplier is in another EU country."

## Calibrate control

**Match strictness to fragility.** Where several approaches work, give the goal and the reason, and let the reader choose:

```markdown
Review the draft for claims a customer could hold us to: prices, dates,
guarantees. Those are the ones legal asks about.
```

Where one wrong flag breaks something, give the exact command and forbid changes:

```markdown
Run exactly `rsync -a --dry-run src/ backup/` with `bash` and show the
user the list. Do not drop `--dry-run` until the user approves the list.
```

Most skills mix both; calibrate each step on its own.

**Give a default, not a menu.** Before: "You can use pdftotext, pdfplumber, PyMuPDF or OCR." After: "Use `pdftotext -layout`. For a scan with no text layer, ask for the original." A list of equal options makes the reader spend a turn choosing, and it chooses differently each time.

**Teach the method, not one answer.** A skill covers a class of requests. Before: "The March report is in `reports/2026-03.md`." After: "Reports are in `reports/<yyyy>-<mm>.md`; read the newest with `read`."

**Explain why.** "Keep the subject under 50 characters, because the mail client cuts it there" is followed better, and in more cases, than "ALWAYS keep subjects short". Capital-letter commands make the reader rigid in cases the rule did not foresee.

## Patterns

### Gotchas

Often the most valuable part of a skill: facts about this environment that defy reasonable assumptions. Keep them in `SKILL.md`, where the reader sees them before it meets the problem.

```markdown
## Gotchas

- Invoice numbers from Acme restart every year: match on number and date,
  never on the number alone.
- The `total` column in the export already includes VAT; `net` does not.
- The supplier portal shows "Paid" for invoices that are only scheduled.
  Check the bank export before telling the user an invoice is paid.
```

Every time the user corrects the reader, add the correction here.

### Output templates

The reader copies a concrete shape more reliably than it follows a description of one. Put a short template inline; put a long one, or one only some runs need, in `assets/` and name it in the step that uses it.

```markdown
## Output

# Invoice check: <supplier>, <month>

| Invoice | Order | Difference | Action |
|---|---|---|---|

**Total to dispute:** <amount>
```

### Checklists

For several steps with dependencies or gates, give a checklist the reader copies into its reply and ticks off. It stops steps from being skipped.

```markdown
Copy this checklist and tick it off:

- [ ] 1. Read the order export
- [ ] 2. Match each invoice to an order
- [ ] 3. Flag differences above 1 %
- [ ] 4. Show the table and wait for the user's approval
- [ ] 5. Write the dispute mails
```

### Validation loops

Do the work, check it, fix, and check again until it passes. The check can be a script, a command or a list in a reference file.

```markdown
4. Run `python3 <skill folder>/scripts/check.py out/report.json` with `bash`.
5. If it prints errors, fix them in the report and run it again. Go on only
   when it prints `ok`.
```

### Plan, validate, execute

For batch or destructive work, have the reader write a plan in a structured file, check the plan against the source of truth, show it to the user, and only then act.

```markdown
1. Write `rename-plan.csv` with the columns `from,to`, one line per file.
2. Check that every `from` exists and no two lines share a `to`.
3. Show the plan to the user and wait for approval.
4. Rename with `bash`, one `mv -n` per line.
```

### Bundled scripts

If you see the reader write the same parsing or conversion code on every run, write it once as a tested script in `scripts/`. See `scripts.md`.

### Delegation

Subagents receive nothing from the skill. When a step delegates with `subagent`, the skill must say what to put in the prompt:

```markdown
Give each subagent one supplier, the path of its invoices, and the
Matching rules and Gotchas sections of this skill, copied in full.
```

Subagents cannot use `ask`, `skill`, `subagent` or `bot`: keep those steps in the main run.

### Asking the user

Use `ask` only for decisions the reader cannot settle itself, and say what to do without it: `ask` exists only in a chat with the user, never for a bot working alone or in a subagent.

```markdown
3. If two orders match one invoice, ask the user which one with `ask`.
   When `ask` is not available, list both in the report and leave the
   invoice unmatched.
```

## Naming tools

- Name the tool of every step by its id in `tools.md`, with the action when it has them.
- For a skill the main agent runs: `edit` action `replace`, `use_web_browser` action `open`.
- For a skill bots run: `edit_replace`, `web_browser_open`.
- For both: `use_web_browser` action `open` (bot: `web_browser_open`).
- Prefer the specific tool to `bash`: `read`, `edit` and `write` for file contents, `knowledge` for the user's documents, `fetch_web_page` for one page, `application` action `script_run` for a plugin script.
- Never name a tool that is not in `tools.md`: not Grep, Glob, Task or WebFetch, and no slash commands.
- For a tool that may be missing (optional, or not picked for a bot), say what to do without it.

## Style

- Write to the reader in the imperative: "Read the export", "Ask the user".
- One action per numbered step, with its tool or exact command.
- Replace vague words with the check: not "make sure the file is valid" but "run `jq . out.json`; it must print the JSON without an error".
- Use the user's own terms for their things: their folder names, their supplier names, their report titles.
- Write paths in backticks, relative to the workspace for the user's files and relative to the skill folder for the skill's own files.
- State what must never happen as a rule of its own, with the reason.
- Leave out history, motivation and credits. The reader needs the procedure.

## Before and after

A weak body:

```markdown
# Reports

This skill helps with reports. Reports are important for the business.
Gather the data, analyse it carefully, and produce a high-quality
report. Handle errors appropriately and follow best practices.
```

The same skill, written to be followed:

```markdown
# Monthly sales report

Builds the sales report the user sends to their partners on the first
working day of each month.

## Workflow

1. Find the newest export with `bash`: `ls -t exports/sales-*.csv | head -1`.
2. Run `python3 <skill folder>/scripts/summarize.py <export>` with `bash`.
   It prints JSON with totals per region and the top ten products.
3. Fill `assets/report.md` with the numbers and write it to
   `reports/<yyyy>-<mm>.md` with `write`.
4. Show the user the three biggest changes from last month's report.

## Gotchas

- Exports before 2026 use `;` as the separator; the script detects it.
- "EMEA-2" is the Middle East region, not a second EMEA.
```
