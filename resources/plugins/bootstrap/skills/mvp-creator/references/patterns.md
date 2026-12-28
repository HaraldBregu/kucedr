# Team shapes

Sections: Solo · Pipeline · Maker and checker · Lead with helpers · Parallel watchers · Picking between them

Each shape says when it fits, how to wire it with Kucedr's triggers and tools, and how it fails. Start from the smallest that fits.

## Solo

One bot does every job, with a skill picked for it when the procedure is long.

- **Fits:** most goals. The jobs share tools and rhythm, and nobody needs to check the bot's work but the user.
- **Wiring:** none. Background tasks start it; the user talks to it in its chat.
- **Fails when:** its description outgrows 300 words and it starts skipping steps. Move the procedure into a skill before splitting the bot.

## Pipeline

Bots in a line, each stage reading the previous stage's output.

```
trigger → A → folder-a/ → B (event: A done) → folder-b/ → user
```

- **Fits:** stages with different tools, privileges or engines, where each output is worth keeping, such as research with web access, then writing without it.
- **Wiring:** A's task has the real trigger (schedule, files, webhook). B has a task with `{ "kind": "event", "bot": "A", "outcome": "done" }`. A writes to `<team>/<stage-a>/` and ends its reply with the file path; B's task text says to read the path from A's reply.
- **Alternative wiring:** B's task has a `files` trigger on A's output folder. Use it when files also arrive from somewhere else than A, such as the user dropping them in.
- **Fails when:** a stage fails quietly. Give the last stage, or a reviewer, a task on `"outcome": "failed"` of the earlier stage only when the user wants to hear about failures; otherwise the failed run shows in the bot's chats.

## Maker and checker

One bot makes, another checks it with fresh eyes and a narrower set of tools.

```
user → Maker → output → Checker (event: Maker done) → review next to the output → user
```

- **Fits:** code, contracts, published text, numbers: anything where a second read catches what the maker cannot see.
- **Wiring:** the checker has an `event` task on the maker, `"outcome": "done"`. It writes its review to a reviews folder, never into the maker's output. Its tools are read-only where it can be: switch off `edit`, `patch`, and `bash` unless it runs tests.
- **Limit:** the event chain cannot come back to the maker by itself. The checker's verdict ends with the user, who asks the maker to revise; or, when the user wants it to go on alone, the checker's description tells it to send the maker the failed check with `bot_send`, and after how many rounds to stop.
- **Fails when:** the checker has no criteria. Write its checks into its description: what passes, what fails, what it hands back.

## Lead with helpers

A lead bot breaks a job down, hands parts to helpers with `bot_send`, and puts their answers together.

```
trigger → Lead → bot_send → Helper 1, Helper 2 → replies → Lead → result
```

- **Fits:** only when the coordination must run with nobody there, such as a webhook or schedule that needs several specialists, and the parts vary from run to run. When the user is there, the main chat is the lead: it hands work to bots with `bot` action `send`.
- **Wiring:** the lead works on its model, where its description and tools can keep it from doing the work itself, and keeps `bot_send` on. Its description says which helper gets what kind of part, and what to put in the text, since a helper sees nothing else. Helpers need no triggers: they work when handed something. A helper leaves `bot` out of its `tools`, so it cannot start more bots. For code the lead passes `harness` in `bot_send`: say in its description for which parts, and which agent.
- **Limits:** a helper cannot hand work back to the lead; it answers in its reply or asks with `caller`.
- **Fails when:** the lead does the work itself or sends vague text. Say in its description that it does not do the helpers' jobs, and give a template for each hand-off.

## Parallel watchers

Several bots, each on its own trigger, writing into one shared folder the user reads.

```
schedule → Watcher 1 ─┐
files    → Watcher 2 ─┼→ <team>/inbox/ → user (or a digest bot on a schedule)
webhook  → Watcher 3 ─┘
```

- **Fits:** independent sources with different rhythms or privileges: prices on a site every hour, a folder of invoices, form submissions by webhook.
- **Wiring:** no links between them. Each writes one file per finding into the shared folder. A digest bot, when wanted, runs on a schedule and reads the folder; it is not an `event` listener, so it does not run once per finding.
- **Fails when:** they overlap. Give each one source and say in its description which sources belong to the others.

## Picking between them

| The goal has | Shape |
|---|---|
| Jobs with the same tools and rhythm | Solo |
| Stages with different tools or engines, each output kept | Pipeline |
| Work that must be checked before the user relies on it | Maker and checker |
| Unattended work whose parts vary and need specialists | Lead with helpers |
| Independent sources on different rhythms | Parallel watchers |

A real team mixes at most two shapes, such as a pipeline whose last stage is a checker.
