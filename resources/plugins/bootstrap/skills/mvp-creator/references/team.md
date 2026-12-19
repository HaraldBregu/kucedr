# Building the MVP as a team of bots

Sections: How bots work together · 1. One bot or a team · 2. Choose the shape and design the bots · 3. Create the bots · 4. Wire the events · 5. Check and try the flow · Gotchas

For a product that is work running by itself: a digest, a monitor, a pipeline. The brief's core flow is the flow the bots carry out; plan the team in the brief before step 4 of the skill, and build it in step 5. The smallest team is usually one bot.

## How bots work together

- **Shared files.** Bots of a workspace work in the workspace files, or in a `folder` of their own, which several bots may share. One bot writes a file; the next reads it, or is started by it with a `files` trigger.
- **Events.** A background task with an `event` trigger on bot A starts each time A ends a piece of work, and gets A's last reply.
- **Hand-off.** A bot on a model hands another a task with `bot_send` and is told when it ends. It sees the other bots in its prompt: name, detail and the first 300 characters of the description.
- **The main chat already coordinates.** You hand any bot work with `bot` action `send`. A lead bot is worth making only when coordination must run with nobody there.
- **Every bot costs.** Its description goes with each of its turns, and a hand-off loses context: the receiver sees only the text, files and reply passed to it.

## 1. One bot or a team

Run `bot` action `list` first: a bot that already does a job is reused or changed, not made again.

Start from one bot doing every job of the core flow. Give a job a bot of its own only for one of these reasons, written into the brief:

1. **Engine**: it needs a coding agent while the rest needs Kucedr's tools, or the other way round.
2. **Privilege**: it needs a risky tool the other jobs must not have: browser sign-ins, `bash`, `use_computer`, media, an MCP service that sends or pays.
3. **Rhythm**: it runs on another trigger or schedule, and its result is useful on its own.
4. **Independent check**: it reviews another job's output and must not share the writer's context.
5. **Size**: both jobs do not fit one description under 300 words, and a skill picked for the bot would not fix that.

"It is another step" or "a company would hire two people" are not reasons. More than four bots needs a second look.

## 2. Choose the shape and design the bots

1. Pick the shape from `patterns.md`: solo, pipeline, maker and checker, lead with helpers, or parallel watchers.
2. Start each bot from the closest role in `roles.md`, then fill its description with the user's facts: their folders, sources, names and formats. Each description says where its input comes from, where its output goes, whom it hands to, and what to do when the input is missing.
3. Give the team one workspace folder, such as `mvp/<name>/`, with a subfolder per stage.
4. Put the team in the brief under **How it is built**, as a table and a flow line:

```markdown
| Bot | Detail | Job | Runs on | Starts when | Output | Hands to |
|---|---|---|---|---|---|---|

**Flow:** <start> → <Bot> → `<folder>/` → <Bot> (when <Bot> is done) → `<folder>/` → you approve
**Why not fewer:** <for each bot after the first, its reason from step 1>
```

The slices are then: 1. the first bot and its output, 2. each next bot wired to it, 3. the whole flow once.

## 3. Create the bots

1. Load the bot-creator skill with `skill` action `load`: it has the field rules, tool ids, avatar list and checks. Follow its steps 8 and 9.
2. Make the team's folders with `bash` `mkdir -p`, because a `files` trigger on a missing folder is refused.
3. Create every bot in one `bot` action `create` call, leaving out each `event` task that waits for a bot made in the same call.

## 4. Wire the events

Add the left-out `event` tasks with one `bot` action `update`, each bot's whole `tasks` list in its entry.

## 5. Check and try the flow

1. Run `bot` action `show` for each bot and compare it with the brief. Fix a difference with `update`.
2. With the user's agreement, since the bots really act, send the first bot the brief's example with `bot` action `send`, carrying everything the user would give it.
3. Event tasks start by themselves; you are told when each bot ends. Read each output file with `read` and judge it against the slice's check.
4. Fix the first link that fails with `update` and run the flow again. Stop after two rounds without progress and tell the user what still fails.

## Gotchas

- An `event` task that waits for a bot made in the same `create` call is refused: add it in step 4.
- A bot never hands work back up the line that reached it: `bot_send` does not offer a bot already working on this conversation. A helper answers its lead in its reply, or asks with `caller`.
- A bot on a coding agent has no `bot_send`: it can be a stage, a maker or a helper, never a lead.
- Event chains never come back around: if A's work starts B, B's work cannot start A in the same chain, so a writer and a reviewer cannot ping-pong by events.
- An event task gets only the other bot's last reply: make the upstream bot end its reply with the path of the file it wrote.
- A `files` trigger passes only the names of changed files, and drops changes that land while the bot is busy. Have the stage's task handle every file in its folder that has no output yet.
- Background tasks run only while the app is open. A `webhook` task's command is copied by the user from the task in the bot's settings.
