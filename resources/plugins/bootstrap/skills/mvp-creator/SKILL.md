---
name: mvp-creator
description: Turn the user's idea into a minimum viable product - first understand what they want through questions until the requirements are clear, write them into a brief the user approves, then build the smallest version that works with the agent's own tools (files, commands, the browser to check it), or with a team of bots when the product is recurring automated work. Use when the user wants to build, make or prototype an MVP, a first version, a proof of concept or "an app for X", or wants an idea turned into something that runs, even if they never say "MVP". Not for making or changing one bot the user has already described (bot-creator).
version: 2.0.0
harnesses: [kucedr]
license: MIT
metadata:
  author: "Harald Bregu"
---

# MVP creator

Turns the user's idea into the smallest product that proves it: one core flow that works end to end, built only after the user has agreed on what it is. You understand first, write it down, get a yes, then build with your own tools and check each piece as you go.

## Workflow

Copy this checklist into your reply and tick it off as you go:

```
- [ ] 1. Understand the idea
- [ ] 2. Clarify until the requirements are clear
- [ ] 3. Write the brief
- [ ] 4. Get the user's approval
- [ ] 5. Build slice by slice
- [ ] 6. Check the whole flow
- [ ] 7. Hand over
```

Steps 1-4 change nothing: no files outside the brief, no installs, no bots. The brief and the user's approval are the gate to building, because a product built on a guess is rebuilt.

### Step 1: Understand the idea

1. Say back what you understood in one or two sentences, in the user's words, and what you do not know yet.
2. Read what the user points to: notes, a sketch, an existing project, with `read`. Look in the workspace for an existing `mvp/` folder or project with `bash` `ls`, so you continue work instead of starting over.
3. Do not choose a stack, a tool or bots yet.

### Step 2: Clarify until the requirements are clear

Work through these areas. Skip one the user already answered; for one the user does not care about, write down the default you will use.

| Area | What you need |
|---|---|
| Problem and user | Who has the problem, and what they do today without the product. |
| Core flow | The one thing a user must be able to do end to end, step by step. |
| Must have / later | The few features the core flow needs; everything else goes to "later". |
| Form | Web app, mobile-friendly site, desktop or command-line tool, document or content, or work that runs by itself on a schedule or trigger. |
| Data and services | What it stores, where; sign-ins, payments, mail, APIs it must reach. |
| Constraints | Stack or language the user wants or knows, where it runs or is hosted, deadline, budget. |
| Done | The check that proves it works: "a visitor can book a class and gets a confirmation". |

How to ask:

- Ask with `ask`: one to three questions per round, two or three concrete options each, best guess first, and a `header` of at most 12 characters. The user can always type their own answer.
- Base the options on what the user said, not generic categories: for "an app for my yoga studio", offer "Book a class", "Buy a class pass", "See the timetable" for the core flow.
- Ask the most important open area first: problem and core flow before stack.
- Run more rounds until every area has an answer or a stated default. Stop at three rounds: write the rest as assumptions in the brief.
- When `ask` is not available, ask the same questions in your reply, numbered, and wait for the answer.

### Step 3: Write the brief

Write `mvp/<name>/BRIEF.md` with `write`, `<name>` a short lowercase slug of the product, unless the user named another folder. Fill this template:

```markdown
# <Product name>: MVP brief

**Problem:** <who, and what hurts today>
**Core flow:** <1. ... 2. ... 3. ...>
**Done when:** <the check from step 2>

## Must have
- <feature the core flow needs>

## Later
- <what is left out, and why it can wait>

## How it is built
- **Form and stack:** <choice, and the reason in one line>
- **Where it lives:** <folder>; **runs with:** <command>
- **Built by:** <the agent's own tools | a coding agent bot | a team of bots>
- **Checks:** <tests or commands to run, and pages to try in the browser pane>
- **Needs your approval for:** <installs, sites the commands reach, sign-ins, anything outside the workspace>

## Slices
1. <smallest piece that runs, and its check>
2. <next piece, and its check>

## Assumptions
- <a default chosen for the user, which they can change>
```

Choose **Built by** this way:

- **The agent's own tools**, the default: a web app, tool, script, site or document that fits in a few hundred files. You write it with `write`, `edit` and `patch`, and run it with `bash`.
- **A coding agent bot**, when the user asks for one or the project is a large codebase: hand slices to an existing bot that runs on a coding agent with `bot` action `send`, or make one with the bot-creator skill.
- **A team of bots**, only when the product itself is work that runs by itself: a daily digest, a monitor, a pipeline that answers web requests. Read `references/team.md` before planning it.

Keep slices small: each one ends in something that runs and a check that passes. The first slice is the core flow at its plainest, with no styling, no accounts and no edge cases.

### Step 4: Get the user's approval

Show the brief in the reply: the core flow, the must-haves, how it is built, the slices and what needs their approval. Ask whether to build it as written. Change the brief until the user says yes. Build nothing before that yes; an answer to a question is not approval of the brief.

### Step 5: Build slice by slice

For each slice in order:

1. Build it with the tools the brief names: `write` for new files, `edit` or `patch` for changes, `bash` to scaffold, install and run.
2. Run its check: the tests or build with `bash`; for a page, start the app with `bash` `background: true`, open it with `use_web_browser` action `open`, read it with action `snapshot` and try the flow with `act`.
3. When the check fails, fix and run it again. After two failed fixes, stop and tell the user what fails and what you tried.
4. Tell the user in two or three lines what works now, and go on to the next slice unless they want to see it first.

When the user changes a requirement, update `BRIEF.md` first, say what it changes in the slices, and go on only after they agree.

For a coding agent bot, send each slice with `bot` action `send`: the text carries the brief's path, the slice, its check and "reply with the files you changed". Check its reply against the slice's check yourself. For a team of bots, follow `references/team.md` from its step 3.

### Step 6: Check the whole flow

Run the "Done when" check from the brief end to end, the way a user would. Then stop every process the build started, with `process` action `kill`.

### Step 7: Hand over

Tell the user: where it lives, how to run it (the exact command), what works, what is in "Later", and every assumption still open. Update `BRIEF.md` with what was built. Then unload this skill, and bot-creator if it was loaded, with `skill` action `unload`.

## Rules

- No building before the user approves the brief, because the brief is what you build against and what the user checks you against.
- One core flow first: features from "Later" wait until the core flow passes its check and the user asks for them.
- Never sign up, pay, publish, deploy or push without the user asking for that step, because an MVP is tried before it goes public.
- Never put passwords, keys or tokens in the brief or in code: read them from an environment variable or a file the user fills in, and say which.

## Gotchas

- `bash` runs in a sandbox without the network. Installs (`npm install`, `pip install`) and scaffolders (`npm create`, `npx`) reach the network and write caches outside the workspace: run them with `bash` `elevated: true`, which the user approves.
- A dev server started without `background: true` holds the turn until it times out. Start it in the background, follow its output with `process` action `poll`, and kill it when the check is done.
- The browser pane tools run only on the user's explicit request. Name the pages you will check under **Checks** in the brief, so the user's approval covers them.
- A bot sees nothing of this chat: what you send it must carry the brief's path and the slice in full.

## Reference files

- `references/team.md`: read in step 3 when the product is work that runs by itself, before planning a team of bots.
- `references/patterns.md`: read with `references/team.md`, to choose the team's shape.
- `references/roles.md`: read with `references/team.md`, for ready bot roles with their tools, avatar, trigger and instructions.
- `references/examples.md`: read when you want complete team proposals and `bot` calls to model one on.
