---
name: kucedr-skill-creator
description: Create, test, fix, improve or remove a Kucedr skill - a folder with a SKILL.md and optional references, scripts and assets, installed in ~/.kucedr/skills, whose steps use only the tools of the Kucedr agent and its bots. Use when the user asks to make a new skill, turn a repeated workflow, a task just done or a set of instructions into a skill, give a bot a skill, test or improve an existing skill, delete one, or find out why a skill is missing from Settings or fails to load. Not for skills meant for Claude Code, Codex or another coding agent.
version: 3.1.0
harnesses: [kucedr]
license: MIT
---

# Kucedr skill creator

A skill is a folder of instructions that Kucedr adds to a chat when it is loaded. You gather what the skill must know, build the folder in the workspace, validate and test it there, then install it in `~/.kucedr/skills`, where the app finds, validates and lists it. The format follows the open Agent Skills specification (agentskills.io), with the Kucedr rules in `references/specification.md`.

Every skill you make here is for Kucedr only: the main agent, its bots, or both. Its steps name Kucedr tools and it is marked `harnesses: [kucedr]`. If the user wants a skill for Claude Code, Codex, Cline or another coding agent, say that this creator does not make those, and stop.

## How skills work in Kucedr

- **Where skills live.** The app reads skills from the user's folder `~/.kucedr/skills/<name>/`, from plugins (read-only), and from other agents' skill folders the user switched on under Other sources in Settings → Skills. Every skill you make goes in `~/.kucedr/skills`. A skill there shadows a plugin skill with the same name.
- **Why you build in the workspace.** The agent's file tools and its sandboxed `bash` are refused inside `~/.kucedr`. Build the folder in the workspace, then install it with one `bash` call with `elevated: true`, which the user approves. Reading `~/.kucedr/skills` needs no approval.
- **What the agent sees, and when.** In every chat the agent sees only skill names, as the choices of its `skill` tool. It sees descriptions only when it runs `skill` action `list`; the user sees them in Settings → Skills. The body arrives when the skill loads: the user sends `/skill <name> <request>` or asks for it in words, or the agent runs `skill` action `load`. Reference files arrive only when the reader opens them.
- **A loaded skill is pinned.** It stays in the chat until the user sends `/skill off <name>`, and its whole body is sent with every later request. Every line of `SKILL.md` costs tokens for the rest of the chat; detail that only some runs need belongs in reference files.
- **Bots.** A bot loads only the skills picked for it in its settings, with its `skill_load` tool. Bots have the agent's tools under other ids, one tool per action (`web_browser_snapshot` for `use_web_browser` action `snapshot`), and some tools they never have. A bot that runs on a coding agent uses that agent's skills, not Kucedr's.
- **Subagents** never see skill text. A workflow that delegates with `subagent` must tell the reader to put the needed instructions in the subagent prompt.
- `allowed-tools` is display-only in Kucedr: it grants, restricts and pre-approves nothing. Leave it out.

## Workflow

Copy this checklist into your reply and tick it off as you go:

```
- [ ] 1. Gather the expertise
- [ ] 2. Scope it and decide who runs it
- [ ] 3. Name it
- [ ] 4. Plan the package
- [ ] 5. Write the description
- [ ] 6. Write the body
- [ ] 7. Add scripts, references and assets
- [ ] 8. Validate until clean
- [ ] 9. Test with real requests
- [ ] 10. Install
- [ ] 11. Hand over
```

### Step 1: Gather the expertise

A skill is worth only what it knows that the reader does not. One written from general knowledge comes out as "handle errors appropriately" and "follow best practices", which changes nothing. Collect the specifics first:

- **From this chat.** If the user just did the task with you, extract it: the steps that worked, every correction the user made ("use X, not Y", "check Z first"), the input and output formats, and the facts about their files, accounts and conventions you had to learn.
- **From the user's material.** Ask for and read their runbooks, style guides, templates, schemas, config files, past reports and examples of good output, with `read`, or `knowledge` for indexed documents.
- **From the user.** Ask, with `ask` when it is available, only for what the first two did not answer:
  1. The task, with two or three real example requests.
  2. What a good result looks like, and the mistakes it must prevent.
  3. What it needs on the machine: programs, files, accounts, sites.
  4. Who runs it: the main agent, one or more bots (by name), or both.

Then read `references/tools.md` and map each step of the task to one tool, in the column for whoever runs it. A step no tool can do is a step the skill cannot have: tell the user, and drop it or ask what to do instead.

Do not write a skill for something the reader already does correctly without one; say so instead.

### Step 2: Scope it and decide who runs it

- Make it one coherent job that loads as one: "check supplier invoices against orders", not "invoices" (too broad: it is pinned and paid for on every request) and not "parse invoice dates" (too narrow: every real task would need several skills).
- Several unrelated jobs are several skills.
- For bots, note which bots, and that each must have the skill picked. A bot that runs on a coding agent cannot use it.

### Step 3: Name it

- 1-64 characters: lowercase letters, digits and single hyphens, with no leading, trailing or doubled hyphen. The folder name must equal it exactly.
- The agent picks skills by name, so name the job: `invoice-check`, `release-notes`, `price-watch`. Not `helper`, `my-skill` or `tools`.

Check for a clash with `skill` action `list` (it covers plugin skills) and with:

```bash
ls ~/.kucedr/skills 2>/dev/null
```

If `~/.kucedr/skills/<name>` exists, follow "Changing an installed skill" instead. If only a plugin skill has the name, tell the user the new skill will replace it for them, or pick another name.

### Step 4: Plan the package

Build it as the folder `<name>/` at the workspace root:

```
<name>/
  SKILL.md        required: frontmatter and the workflow
  references/     optional: detail the reader opens only when a step says so
  scripts/        optional: programs the steps run
  assets/         optional: templates and files copied into results
```

Decide what goes where by when it is needed:

| Content | Place |
|---|---|
| The steps of every run, the rules, the gotchas | `SKILL.md` |
| Long tables, schemas, API details, variants only some runs need | `references/<topic>.md`, one topic per file |
| Logic the reader would otherwise rewrite on every run, or that must run exactly the same way each time | `scripts/` |
| Output templates longer than a few lines, sample files, lookup data | `assets/` |

Every file in the folder is listed to the reader when the skill loads and is installed with it: keep test cases, drafts and notes out of it. Read `references/specification.md` for the exact format rules and limits.

### Step 5: Write the description

The description is what the user and the agent read before loading: in Settings → Skills, in `skill` action `list`, and when choosing a skill for a bot.

- Say what the skill does, then when to use it, in the imperative: "Use when the user asks to...".
- Name the user's intent and the words they would really use, including cases where they do not name the domain: "even if they don't say 'changelog'".
- Add what it is not for when a near-miss is likely: "Not for purchase orders".
- A few sentences, at most 1024 characters.

Good: `Check supplier invoices against the matching purchase orders and flag price, quantity and VAT differences. Use when the user has invoices to check, asks whether a bill is right, or wants an invoice compared with an order.` Poor: `Helps with invoices.`

### Step 6: Write the body

Read `references/writing.md` before writing it; it has the patterns, with examples. Read `references/examples.md` when you want a complete skill to model this one on. Start from this template, and leave out a section you have nothing for:

```markdown
---
name: <name>
description: <what it does>. Use when <the situations that call for it>.
version: 1.0.0
harnesses: [kucedr]
license: MIT
---

# <Title>

<One or two sentences: what this produces and for whom.>

## Workflow

1. <First action, with the exact tool or command.>
2. <Next action.>

## Output

<A template of the result, when its shape matters.>

## Rules

- <A constraint, and the reason for it.>

## Gotchas

- <A fact about this environment that defies a reasonable assumption.>

## Reference files

- `references/<file>.md`: read when <condition>.
```

The rules that matter most:

- **Add what the reader lacks, cut what it knows.** For each line ask: would the reader get this wrong without it? If not, delete it.
- **Name the tool of every step** from `references/tools.md`, never one that is not there: the agent id and action for the main agent (`edit` action `replace`), the bot id for bots (`edit_replace`), both for both (`use_web_browser` action `snapshot` (bot: `web_browser_snapshot`)).
- **Give a default, not a menu.** One way to do each step; mention an alternative only for the case that needs it.
- **Match strictness to fragility.** Exact commands where a wrong flag breaks something; the goal and the reason where several ways work.
- **Explain why.** "Quote the value, because a colon breaks the YAML" works better than "ALWAYS quote".
- **Gotchas go in `SKILL.md`**, where the reader sees them before it meets the problem.
- **For an optional tool**, or one a bot has only when picked, put the requirement in `compatibility` and say what to do when the tool is missing.
- **State what must never happen** (deleting source files, sending data to a service) as explicit rules.
- Aim for under 200 lines; the app warns above 500 lines or about 5,000 tokens.

### Step 7: Add scripts, references and assets

- **Scripts.** Add one only for work the reader would otherwise reinvent on every run, or that is fragile. Read `references/scripts.md` before writing one: scripts run in Kucedr's sandbox, which blocks the network and refuses writes outside the workspace.
- **References.** One topic per file, linked straight from `SKILL.md` (never from another reference file), each with the condition for opening it: "Read `references/vat.md` when an invoice is from another EU country", not "see references/ for details".
- **Assets.** Refer to them by path relative to the skill folder: `assets/report.md`. The reader is given the folder's absolute path when the skill loads.

### Step 8: Validate until clean

Run the checks, fix what fails, and run them again until every one passes.

1. Read `<name>/SKILL.md` back with `read`. The file starts with `---` on the first line, the frontmatter closes with `---`, `name` equals the folder name character for character, and `harnesses: [kucedr]` is there.
2. Run the measurable checks with `bash`; each `find` must print nothing:

```bash
cd <name> && wc -l -c SKILL.md && find . -type l && find . -mindepth 1 -maxdepth 1 -type d ! -name scripts ! -name references ! -name assets
```

3. List the files with `find <name> -type f`. Every file the body names exists, every file in the folder is named by the body, and every Markdown link points at a file in the folder.
4. Check the frontmatter against `references/specification.md`: description length, quoting, `version` as `major.minor.patch`.
5. Check every tool id in the body against `references/tools.md`, in the column for whoever runs it.
6. Run each script once on a small real input, as `references/scripts.md` says. If its interpreter is missing, report that rather than claiming the script works.
7. Read the body as a reader that knows nothing else. Every step names its tool or command, and nothing is left to "as appropriate".

### Step 9: Test with real requests

For a skill of more than a few steps, test it before installing: read `references/testing.md` and follow it. In short, run two or three of the user's example requests through subagents, once following the skill and once without it, grade both against checks written in advance, revise the skill, and repeat until the results hold. Tell the user first that each test case runs twice.

For a short skill, say that you skipped this step, and ask the user to send one real request after installing (step 11).

### Step 10: Install

Installing changes the user's app, so ask first (use `ask` when it is available). Then run this from the workspace with `bash` and `elevated: true`; the app asks the user to approve it:

```bash
test -e ~/.kucedr/skills/<name> && echo exists || { mkdir -p ~/.kucedr/skills && cp -R <name> ~/.kucedr/skills/; }
```

If it prints `exists`, stop and follow "Changing an installed skill". If the call is refused, tell the user to add the workspace folder `<name>` with **Upload Skill** in Settings → Skills instead.

Confirm with `ls ~/.kucedr/skills/<name>`. Keep the workspace copy: later changes are made there.

### Step 11: Hand over

Tell the user:

- the installed path, `~/.kucedr/skills/<name>`;
- that it appears in Settings → Skills, where a folder with an invalid `SKILL.md` is listed with its error;
- how to run it: `/skill <name> <their request>`, best in a new chat;
- for each bot that should use it: open the bot in the Bots sidebar and pick the skill in its settings (or change its `skills` with the kucedr-bot-creator skill);
- what it needs installed, if anything;
- that when the skill gets something wrong, they can tell you, and you will add the correction to its Gotchas section.

Changes take effect the next time the skill loads. A chat that already has it loaded keeps the old text until the user sends `/skill off <name>` and loads it again.

## Changing an installed skill

1. Bring the installed folder into the workspace. If the workspace has no `<name>/`, run `cp -R ~/.kucedr/skills/<name> .`. If it has one, run `diff -r <name> ~/.kucedr/skills/<name>` first; when it prints anything, ask the user which copy to keep.
2. Before changing a skill that works, copy it aside as the baseline for testing: `mkdir -p <name>-evals && cp -R <name> <name>-evals/before`.
3. Make the change with `edit` or `write`, raise `version` (patch for a fix, minor for a new step, major when old requests stop working), then redo steps 8 and 9.
4. Ask the user, then replace the installed folder with `bash` and `elevated: true`:

```bash
rm -r ~/.kucedr/skills/<name> && cp -R <name> ~/.kucedr/skills/
```

To customise a plugin skill, copy its folder into the workspace under the same name, change it, and install it with step 10: the user copy shadows the plugin's.

## Removing a skill

Only a skill in `~/.kucedr/skills` can be removed. Removing a user copy that shadows a plugin skill brings the plugin's version back.

1. Check that the folder exists and show the user what is in it:

```bash
ls -la ~/.kucedr/skills/<name>
```

If there is no such folder, say so and stop. `<name>` is one folder name as in step 3, never a path.

2. Ask the user to confirm (use `ask` when it is available), naming the folder and saying that its files cannot be brought back unless a workspace copy exists. The request to remove the skill is not the confirmation.
3. Delete that one folder with `bash` and `elevated: true`:

```bash
rm -r ~/.kucedr/skills/<name>
```

If the command is refused, tell the user to delete the skill in Settings → Skills instead.

4. Run `ls ~/.kucedr/skills` and confirm the folder is gone. Tell the user to send `/skill off <name>` in any chat that still has it loaded, and to unpick it from any bot that had it.

## Reference files

- `references/tools.md`: read in step 1, and whenever you name a tool.
- `references/specification.md`: read in steps 4 and 8, and when a skill fails to parse.
- `references/writing.md`: read before writing or rewriting a body (step 6).
- `references/examples.md`: read when you want a complete skill to model a new one on.
- `references/scripts.md`: read before adding or changing a script (step 7).
- `references/testing.md`: read before testing a skill (step 9).
- `references/troubleshooting.md`: read when a skill is missing, fails to load, or the reader gets it wrong.
