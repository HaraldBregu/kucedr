# Testing a skill

Check that the skill makes results better, not just different. Adapted from agentskills.io/skill-creation/evaluating-skills for Kucedr: test runs use `subagent`, and the user makes the final check in a real chat.

Sections: Set up · Write test cases · Run · Grade · Compare and revise · Check in a real chat · Bots

## Set up

Keep everything for testing in the workspace folder `<name>-evals/`, never inside `~/.kucedr/skills/<name>/`: every file in the skill folder is listed to the reader.

```
<name>-evals/
  evals.json             the test cases
  files/                 input files the cases use
  before/                the skill before this change, when changing one
  iteration-1/
    <case id>/
      with/              outputs of the run that followed the skill
      without/           outputs of the run without it (or with before/)
      grading.json
    summary.md
  iteration-2/
```

## Write test cases

Start with two or three, from the user's real example requests (step 1). Vary them: one plain, one phrased casually with extra context, one edge case the skill must handle (an empty file, a second currency, a missing field).

```json
{
  "skill": "invoice-check",
  "cases": [
    {
      "id": "march-acme",
      "prompt": "check the march invoices from acme against our orders, the export is in files/orders-2026-03.csv",
      "expected": "A table of the Acme invoices with their matching orders, flagging the two with a price difference.",
      "files": ["files/acme-2026-03.pdf", "files/orders-2026-03.csv"],
      "checks": [
        "The output has one row per invoice in acme-2026-03.pdf",
        "Invoice A-1043 is flagged with a difference of 12.00",
        "No invoice is marked paid",
        "The report follows the Output template of the skill"
      ]
    }
  ]
}
```

Write the checks before the first run, so the results cannot bend them. A good check can be proven true or false from the output: "the file is valid JSON", "the table has a Total row", "at least three recommendations". A weak one cannot: "the output is good", or an exact sentence the result need not contain. Leave tone and style to the user's review.

## Run

For each case, make two `subagent` calls with one task each. Tasks that share a call get read-only tools, so they could save no file and run no command:

- **With the skill.** The prompt names the skill folder and the task:

```
Read <skills>/<name>/SKILL.md and follow it exactly. Resolve the paths it
gives against <skills>/<name>/. Task: <prompt>. Input files are in
<workspace>/<name>-evals/files/. Save every file you produce in
<workspace>/<name>-evals/iteration-1/<case id>/with/. End with the list of
steps you took and the tools you used.
```

- **Without it**, as the baseline: the same prompt without the first two sentences, saving to `without/`. When changing a skill that already worked, use `<workspace>/<name>-evals/before/` in place of `<skills>/<name>/` as the baseline, so you see whether the change helped.

Get `<workspace>` with `pwd` and `<skills>` with `echo ~/.kucedr/skills` in `bash`. Each subagent starts with an empty context, so one run cannot leak into another.

Limits of a subagent run:

- It has no `ask`, `skill`, `subagent` or `bot`. Give it the answers a step would ask for in the prompt, and test the asking part in a real chat.
- It returns at most about 12,000 characters of text, less when one call has more than three tasks: have it save results to files, and read them with `read`.
- It uses the agent's tool ids. A skill written only for bots is tested in the bot's chat instead (see Bots).

## Grade

For every check of every run, decide PASS or FAIL, with the evidence: the line, value or file that proves it. No evidence means FAIL; do not give the benefit of the doubt. Use a command for what a command can check (`jq . out.json`, `wc -l`, `grep -c`). Save the result as `grading.json` in the case folder:

```json
{
  "with": [{ "check": "Invoice A-1043 is flagged with a difference of 12.00", "pass": true, "evidence": "report.md row 3: A-1043 | 12.00" }],
  "without": [{ "check": "Invoice A-1043 is flagged with a difference of 12.00", "pass": false, "evidence": "A-1043 not in the table" }]
}
```

Also note for each run: the steps it took, steps it wasted, and anything it got wrong that no check caught.

## Compare and revise

Write `summary.md` for the iteration: the pass rate with and without the skill, and what the reports show. Then look at the pattern:

- A check that passes in both runs proves nothing about the skill: replace it with a harder one.
- A check that fails in both runs is broken, or asks for something the skill does not teach.
- Checks that pass only with the skill show what the skill adds. Keep those parts.
- Results that differ between runs of the same case point to a vague step: make it exact.
- A run that wastes steps points to instructions that are unclear, do not apply to the case, or offer options without a default.

Revise `<name>/SKILL.md`:

- **Generalize from the failure.** Fix the cause for the whole class of requests, not the one test prompt.
- **Keep it lean.** Remove what did not help; fewer, sharper instructions beat more rules.
- **Explain why** in the new instruction.
- **Bundle repeated work**: if every run wrote the same helper code, make it a script.

Run the cases again in `iteration-2/`, and repeat. Stop when the checks pass with the skill and the results hold steady, or when two iterations in a row bring no gain. Then show the user the summary, with what still fails.

## Check in a real chat

When the tests pass, ask the user to start a new chat and send `/skill <name> <one of their real requests>`, and to tell you what went wrong. This covers what subagents cannot: `ask`, the approvals the user sees, and how the skill reads to the person using it. Fold each correction into the skill, as a fix in a step or a line under Gotchas.

## Bots

A bot loads the skill only when it is picked in the bot's settings. After the user picks it, ask the user to send the bot one real request in the bot's own chat, starting with `/skill <name>`, and to report what happened. Check in particular that every step names a tool the bot has: the bot column of `tools.md`, and only the media and application tools picked for that bot.
