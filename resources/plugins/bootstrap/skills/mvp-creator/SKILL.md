---
name: mvp-creator
description: Work out the smallest set of Kucedr bots that reaches a goal of the user's - one bot when one can do the job, a team only when the work splits into jobs that need different tools, timing, a coding agent or an independent check - then propose it, create the bots, wire them together and try the whole flow. Use when the user describes a purpose, project, business or routine and asks which bots they need, wants a team, crew or squad of bots or agents, or asks to set up bots for something, even if they never say "team". Not for making or changing one bot the user has already described (bot-creator).
version: 1.0.0
harnesses: [kucedr]
license: MIT
metadata:
  author: "Harald Bregu"
---

# MVP creator

Turns the user's goal into the minimum viable team: the fewest bots, each with one job, wired so the work flows without the user carrying it from bot to bot. Most often that is one bot. You design the team here; the `bot` tool creates it, following the bot-creator skill.

## How bots work together

- **Shared files.** Bots of a workspace work in the workspace files, or in a `folder` of their own, which several bots may share. One bot writes a file; the next reads it, or is started by it with a `files` trigger.
- **Events.** A background task with an `event` trigger on bot A starts each time A ends a piece of work, and gets A's last reply.
- **Hand-off.** A bot on a model hands another bot a task with `bot_send` and is told when it ends. Every such bot sees the other bots of the workspace in its prompt: name, detail and the first 300 characters of the description.
- **The main chat already coordinates.** The main agent hands any bot work with `bot` action `send`. A lead bot is worth making only when the coordination must run with nobody there, in background tasks.
- **Every bot costs.** Its description goes with each of its turns, and a hand-off loses context: the receiver sees only the text, files and reply passed to it.

## Workflow

Copy this checklist into your reply and tick it off as you go:

```
- [ ] 1. Understand the goal
- [ ] 2. Split it into jobs
- [ ] 3. Decide: one bot or a team
- [ ] 4. Choose the shape
- [ ] 5. Design each bot
- [ ] 6. Propose and confirm
- [ ] 7. Create the bots
- [ ] 8. Wire the events
- [ ] 9. Check what was saved
- [ ] 10. Try the whole flow
- [ ] 11. Hand over
```

### Step 1: Understand the goal

Run `bot` action `list`: a bot that already does a job is reused, or changed, not made again. Then ask, with `ask` when it is available, only what the chat does not already say:

1. **Outcome**: what exists or happens when it works, with one real example, such as "every Monday a newsletter draft in `drafts/`".
2. **Start**: what sets the work off: the user asking, a time, a new file, a web request, another bot.
3. **Reach**: the web, the browser with sign-ins, the user's documents, a code folder, images, the screen, MCP services.
4. **Approval**: what must wait for the user: publishing, sending, paying, pushing, deleting.
5. **Engine**: the default model, a model the user names, or a coding agent such as Claude or Codex for code.

When the goal is a one-off, say that the main chat can do it now and no bot is needed, and stop unless the user still wants one.

### Step 2: Split it into jobs

Write the goal as a short list of jobs, each a verb and what it produces: "find this week's news → `research/<date>.md`", "write the post → `drafts/<date>.md`". Note for each the tools it needs, what starts it and who checks it.

### Step 3: Decide: one bot or a team

Start from one bot doing every job. Give a job a bot of its own only for one of these reasons, and write the reason down for the proposal:

1. **Engine**: it needs a coding agent while the rest needs Kucedr's tools, or the other way round. A bot runs on one or the other.
2. **Privilege**: it needs a risky tool the other jobs must not have: browser sign-ins, `bash`, `use_computer`, media, an MCP service that sends or pays.
3. **Rhythm**: it runs on another trigger or schedule, and its result is useful on its own.
4. **Independent check**: it reviews another job's output and must not share the writer's context.
5. **Size**: both jobs do not fit one description under 300 words, and a skill picked for the bot would not fix that.

"It is another step", "it looks organised" or "a company would hire two people" are not reasons. With no reason, propose one bot and say why it is enough. A team of more than four bots needs a second look: merge until every bot carries a reason.

### Step 4: Choose the shape

Read `references/patterns.md` and pick one shape: solo, pipeline, maker and checker, lead with helpers, or parallel watchers. Combine two only when the jobs demand it.

### Step 5: Design each bot

Read `references/roles.md` and start each bot from the closest role: its detail, avatar, colour, tools or coding agent, trigger and description outline. Then fit it to the user:

- Fill the description with the user's own facts: their folders, sources, names, formats.
- Each description says where its input comes from, where its output goes (a path the next bot reads), whom it hands to, and what to do when the input is missing.
- Give the team one workspace folder, such as `newsletter/`, with a subfolder per stage, and give each stage its own output folder.
- Name bots short and distinct: the user tells them apart in the sidebar.

### Step 6: Propose and confirm

Show the proposal in this shape and change it until the user agrees:

```markdown
## Proposal: <goal>

**Shape:** <solo | pipeline | maker and checker | lead with helpers | parallel watchers>: <why, in one line>

| Bot | Detail | Job | Runs on | Starts when | Output | Hands to |
|---|---|---|---|---|---|---|

**Flow:** <start> → <Bot> → `<folder>/` → <Bot> (when <Bot> is done) → `<folder>/` → you approve

**Why not fewer:** <for each bot after the first, its reason from step 3>
**Per bot:** tools turned on beyond the default, tools switched off, skills, background tasks with triggers.
**Still yours:** <what waits for the user's approval>
**Left out:** <what was asked or considered and not built, and why>
```

Create nothing before the user agrees.

### Step 7: Create the bots

Load the bot-creator skill with `skill` action `load`: it has the field rules, tool ids, avatar list and checks. Follow its steps 8 and 9 for every bot of the proposal, in one `bot` action `create` call. Before the call, make the team's folders with `bash` `mkdir -p <folder>/<stage> ...`, because a `files` trigger on a missing folder is refused. Leave out every `event` task that waits for a bot made in the same call.

### Step 8: Wire the events

Add the `event` tasks left out in step 7 with one `bot` action `update`, each bot's whole `tasks` list in its entry.

### Step 9: Check what was saved

Run `bot` action `show` for each bot and compare it with the proposal: description, tools, coding agent, folder, tasks and triggers. Fix a difference with `update`.

### Step 10: Try the whole flow

Offer to run the user's example from step 1 through the team, and run it only when they agree: the bots really act. Follow bot-creator's testing reference, the one its step 10 names, with these changes:

1. Write the checks for the final output and for each hand-off: "Scout's reply names the file it wrote", "Critic's review is in `newsletter/reviews/`".
2. Start the flow where it really starts: `bot` action `send` to the first bot, with everything the user would give it.
3. Event tasks then start by themselves: you are told when each bot ends. Read each output file with `read`.
4. Fix the first link that fails with `update`, and run the flow again. Stop after two rounds without progress and tell the user what still fails.

### Step 11: Hand over

Tell the user, in a few lines: the flow as in the proposal; which bot to talk to, or to start from the main chat; where each output lands; what waits for them; that background tasks run only while the app is open; and, for a `webhook` task, to copy its command from the task in the bot's settings. Then unload bot-creator and this skill with `skill` action `unload`.

## Rules

- The fewest bots that work: every bot after the first carries a reason from step 3 in the proposal, because each costs tokens on every turn and each hand-off loses context.
- A step that publishes, sends, pays, pushes or deletes ends in a draft for the user unless they asked otherwise, because nobody watches a background chain.
- Each bot gets only the tools its job needs; the team does not get the union.
- Never put passwords, keys or other secrets in a description or task text: every bot reads it on every turn.
- Never turn on `use_computer`, `online` or `harness.toolMode` `auto` unless the user asked.

## Gotchas

- An `event` task that waits for a bot made in the same `create` call is refused: that bot does not exist yet. Add it in step 8.
- A bot never hands work back up the line that reached it: `bot_send` does not offer a bot already working on this conversation. A helper answers its lead in its reply, or asks with `caller`.
- A bot on a coding agent has no `bot_send`: it can be a pipeline stage, a maker or a helper, never a lead.
- An event task gets only the other bot's last reply. Make the upstream bot end its reply with the path of the file it wrote.
- Event chains never come back around: if A's work starts B, B's work cannot start A in the same chain. A writer and a reviewer cannot ping-pong by events; the review ends with the user, or the writer revises when the user asks.
- A `files` trigger passes only the names of changed files, and drops changes that land while the bot is busy with other work. Have the stage's task handle every file in its folder that has no output yet, not only the names it got.
- Two bots in one call cannot share a name, ignoring case, and neither can match an existing bot.

## Reference files

- `references/patterns.md`: read in step 4, for each team shape, when it fits, how to wire it and how it fails.
- `references/roles.md`: read in step 5, for ready bot roles with their tools, avatar, trigger and description outline.
- `references/examples.md`: read when you want complete proposals and calls to model one on: a solo bot, a pipeline and a maker and checker on a coding agent.
