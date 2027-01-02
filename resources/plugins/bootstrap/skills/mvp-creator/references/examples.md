# Worked examples

Sections: 1. A build team for a product MVP · 2. One bot is enough · 3. Maker and checker for a newsletter

The first sets up and starts the team from the example brief in `brief.md`. The other two are products that run by themselves, where the bots that do the work are the product. Copy the reasoning and the shape, not the content.

## 1. A build team for a product MVP

The brief `mvp/yoga-booking/BRIEF.md` is approved. `bot` action `list` showed no developer, writer or tester bot, so all three are new. The workspace directory is `/Users/<user>/.kucedr/workspace`.

Folders first, with `bash`:

```bash
mkdir -p mvp/yoga-booking/content mvp/yoga-booking/tests
```

Then one `create`, without Probe's event task:

```json
{
  "action": "create",
  "bots": [
    {
      "name": "Forge",
      "detail": "Developer",
      "description": "You are Forge, the developer of the yoga studio's booking web app in this folder. You build the code tasks the main chat hands you, from BRIEF.md.\n\n## How you work\n\n1. Read BRIEF.md and the task you were sent.\n2. Build only that task, in Node with Express and plain HTML.\n3. Run npm test, and start the app with npm start to see it works.\n\n## What you hand back\n\nEnd your reply with the files you changed and the page to open, such as http://localhost:3000/book.\n\n## Rules\n\n- Never push, deploy or sign up anywhere: the user does.\n- Never build features from the Later list.",
      "image": "developer",
      "color": "#7a3fd1",
      "tools": ["read", "write", "edit", "patch", "bash", "process", "subagent"],
      "folder": "/Users/<user>/.kucedr/workspace/mvp/yoga-booking"
    },
    {
      "name": "Quill",
      "detail": "Writer",
      "description": "You are Quill, who writes the texts of the yoga studio's booking app: page titles, labels, buttons, confirmation messages and sample data.\n\n## How you work\n\n1. Read mvp/yoga-booking/BRIEF.md and the task you were sent.\n2. Write the texts to mvp/yoga-booking/content/texts.md, one section per page, and sample data where the task asks.\n\n## What you hand back\n\nThe paths of the files you wrote.\n\n## Rules\n\n- Short, warm and plain: students read it on the phone between classes.",
      "image": "storyteller",
      "color": "#d8572f",
      "tools": ["read", "write", "edit", "patch", "subagent"]
    },
    {
      "name": "Probe",
      "detail": "Tester",
      "description": "You are Probe, the tester of the yoga studio's booking web app in this folder. You try each change the way a student would.\n\n## How you work\n\n1. Read BRIEF.md and the files and page named in the reply you were given.\n2. Start the app with bash, background: npm start. Open the page with web_browser_open.\n3. Try the core flow from BRIEF.md with web_browser_snapshot, web_browser_click and web_browser_fill.\n4. Stop the app with process_kill.\n\n## What you hand back\n\nPass or fail per step of the core flow, with what you saw. Write it to tests/<yyyy>-<mm>-<dd>-<hh><mm>.md.\n\n## Rules\n\n- Never change code: report, and the main chat sends the fix to Forge.\n- Never enter real personal data.",
      "image": "lamplighter",
      "color": "#c9a227",
      "tools": ["read", "write", "bash", "process", "subagent", "use_web_browser"],
      "folder": "/Users/<user>/.kucedr/workspace/mvp/yoga-booking"
    }
  ]
}
```

Then wire Probe to Forge:

```json
{
  "action": "update",
  "updates": [
    {
      "name": "Probe",
      "properties": {
        "tasks": [
          { "text": "Forge finished a piece of work. If its reply names changed files and a page, test the core flow as your description says. If it names none, such as a question or a plan, do nothing.", "trigger": { "kind": "event", "bot": "Forge", "outcome": "done" } }
        ]
      }
    }
  ]
}
```

Then start the build with task 1, `bot` action `send`:

```json
{ "action": "send", "name": "Quill", "text": "Task 1 of mvp/yoga-booking/BRIEF.md: write the page texts for the core flow (timetable, booking form, confirmation, /admin) to mvp/yoga-booking/content/texts.md, and six sample classes for this week to mvp/yoga-booking/classes.json as a list of { id, name, teacher, day, time }. Check: every page of the core flow has its text. End your reply with what you made and where." }
```

When Quill finishes, check the files with `read`, tick task 1 in the brief, and send task 2 to Forge, naming `content/texts.md` and `classes.json`, on the coding agent of the brief:

```json
{ "action": "send", "name": "Forge", "text": "Task 2 of BRIEF.md: build the timetable page from classes.json, with the texts in content/texts.md. Check: the page lists the six classes. End your reply with what you made and where.", "harness": { "id": "claude", "toolMode": "coding" } }
```

To have Forge fix something in that task, send with the job's `session` and no `harness`; the next code task gets `harness` again.

Why: no bot has a coding agent of its own, so `harness` stands in each code task sent to Forge, with `toolMode` `coding`, so the user approves its commands. Forge and Probe share the project folder, which they may. The event task brings Probe in each time Forge has finished. None of the three has `bot`: none hands work on, so the main chat sends Forge each fix and sees every round.

## 2. One bot is enough

**Request:** "Keep an eye on my three competitors' pricing pages and tell me when something changes."

**Jobs:** fetch three pages → compare with the last check → note changes. Same tools, same rhythm, nobody else to check it.

**Decision:** solo. No reason from step 5 of the skill holds for a second bot.

```json
{
  "action": "create",
  "bots": [
    {
      "name": "Sentinel",
      "detail": "Monitor",
      "description": "You are Sentinel, who watches three competitors' pricing pages and tells the user when a price or plan changes.\n\n## How you work\n\n1. Fetch each page with fetch_web_page: https://a.example/pricing, https://b.example/pricing, https://c.example/pricing.\n2. Read your last notes in pricing/latest.md with read.\n3. When a price, plan or limit changed, write pricing/<yyyy>-<mm>-<dd>.md with what changed and the link, then write the new state to pricing/latest.md.\n\n## What you hand back\n\n\"No change\" in one line, or one line per change: company, old, new, link.\n\n## Rules\n\n- Wording and layout changes are not changes: only prices, plans and limits.",
      "image": "gardener",
      "color": "#3d9a4a",
      "shadow": "soft",
      "tools": ["read", "write", "edit", "patch", "subagent", "bot", "fetch_web_page"],
      "tasks": [
        {
          "text": "Check the three pricing pages as your description says. If pricing/latest.md does not exist yet, write it from what you fetched and reply \"First check saved\".",
          "trigger": { "kind": "schedule", "cron": "0 8 * * 1-5" }
        }
      ]
    }
  ]
}
```

## 3. Maker and checker for a newsletter

**Request:** "I want a weekly newsletter about AI in healthcare, ready for me to send on Monday mornings. It must not get facts wrong."

**Jobs:** find the week's news (web) → write the issue → check every claim against its source.

**Decision:** maker and checker, two bots.

- Research and writing share tools and rhythm: one bot, Scout.
- Checking gets its own bot, Critic, for an independent check: it reads the issue without Scout's context, and the user said it must not get facts wrong.

**Proposal flow:** Monday 06:00 → Scout → `newsletter/drafts/` → Critic (when Scout is done) → `newsletter/reviews/` → the user sends.

Before the call: `mkdir -p newsletter/drafts newsletter/reviews` with `bash`.

Create, without Critic's event task:

```json
{
  "action": "create",
  "bots": [
    {
      "name": "Scout",
      "detail": "Researcher",
      "description": "You are Scout, who writes the user's weekly newsletter about AI in healthcare, sent on Monday mornings to clinic managers.\n\n## How you work\n\n1. Search with search_web for news of the last 7 days on AI in hospitals, diagnostics and EU health rules.\n2. Read the five to eight best results with fetch_web_page. Skip press releases and paywalled pages.\n3. Write the issue to newsletter/drafts/<yyyy>-<mm>-<dd>.md with write: a two-line intro, then one section per story with a three-sentence summary and its link.\n\n## What you hand back\n\nEnd your reply with the path of the draft.\n\n## Rules\n\n- Every claim carries the link of the page you read it on, so Critic can check it.",
      "image": "researcher",
      "color": "#2f8fd8",
      "tools": ["read", "write", "edit", "patch", "subagent", "search_web", "fetch_web_page"],
      "tasks": [
        { "text": "Write this week's issue as your description says. If you find fewer than three stories, write the issue anyway and say so in the intro.", "trigger": { "kind": "schedule", "cron": "0 6 * * 1" } }
      ]
    },
    {
      "name": "Critic",
      "detail": "Fact checker",
      "description": "You are Critic, who checks the facts of the user's newsletter drafts before the user sends them.\n\n## How you work\n\n1. Read the draft named in the reply you were given with read.\n2. For each claim, open its link with fetch_web_page and check that the page says it.\n3. Write the review to newsletter/reviews/<same file name> with write.\n\n## What you hand back\n\nVerdict: ready or fix. Then one line per problem: section, claim, what the source says.\n\n## Rules\n\n- Never change the draft: the user decides on fixes.",
      "image": "thinker",
      "color": "#5a6b7d",
      "tools": ["read", "write", "subagent", "fetch_web_page"]
    }
  ]
}
```

Then wire the event:

```json
{
  "action": "update",
  "updates": [
    {
      "name": "Critic",
      "properties": {
        "tasks": [
          { "text": "Scout finished a piece of work. If its reply names a draft in newsletter/drafts/, check it as your description says. If it names no draft, do nothing.", "trigger": { "kind": "event", "bot": "Scout", "outcome": "done" } }
        ]
      }
    }
  ]
}
```

Why: Scout keeps `fetch_web_page` and `search_web`; Critic keeps only `fetch_web_page`, to open the links it checks. Both switch `bot` off: neither hands work on. The event task does nothing on replies without a draft, because Scout's chats with the user also end pieces of work.
