# Worked examples

Sections: 1. One bot is enough · 2. Maker and checker for a newsletter · 3. A product MVP on a coding agent

Each shows the request, the jobs, the decision with its reasons, and the calls. Copy the reasoning and the shape, not the content.

## 1. One bot is enough

**Request:** "Keep an eye on my three competitors' pricing pages and tell me when something changes."

**Jobs:** fetch three pages → compare with the last check → note changes. Same tools, same rhythm, nobody else to check it.

**Decision:** solo. No reason from step 3 holds for a second bot.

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
      "toolsOff": ["search_web", "use_web_browser", "use_computer", "knowledge", "bash", "process"],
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

## 2. Maker and checker for a newsletter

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
      "toolsOff": ["use_web_browser", "use_computer", "knowledge", "bash", "process", "bot"],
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
      "toolsOff": ["search_web", "use_web_browser", "use_computer", "knowledge", "bash", "process", "edit", "patch", "bot"]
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

## 3. A product MVP on a coding agent

**Request:** "Build me an MVP of a booking web app for my yoga studio, in ~/Projects/yoga-booking. I use Claude Code."

**Jobs:** build the features → try each change in the browser as a customer would → the user decides what to fix.

**Decision:** maker and checker, two bots.

- Forge builds on Claude Code: **engine**.
- Probe tries the app in Kucedr's browser pane, a tool a coding agent does not have here, and checks Forge's work without its context: **engine** and **independent check**.
- No lead: the user is there, and the main chat hands work to either bot.

**Proposal flow:** the user asks Forge → Forge changes the code → Probe (when Forge is done) → `tests/` report → the user asks Forge for fixes.

```json
{
  "action": "create",
  "bots": [
    {
      "name": "Forge",
      "detail": "Developer",
      "description": "You are Forge, the developer of the yoga studio's booking web app in this folder. You build the features and fix the bugs the user describes.\n\n## Rules\n\n- Run npm test before saying a change is done.\n- End your reply with the files you changed and the page to open to try the change, such as http://localhost:5173/book.\n- Never push or deploy: the user does.",
      "image": "developer",
      "color": "#7a3fd1",
      "harness": { "id": "claude", "toolMode": "coding" },
      "folder": "/Users/<user>/Projects/yoga-booking"
    },
    {
      "name": "Probe",
      "detail": "Tester",
      "description": "You are Probe, the tester of the yoga studio's booking web app. You try each change the way a customer would.\n\n## How you work\n\n1. Read the files and page named in the reply you were given.\n2. Start the app with bash: npm run dev. Open the page with web_browser_open.\n3. Try booking a class, cancelling it and the changed page, with web_browser_snapshot, web_browser_click and web_browser_fill.\n4. Run npm test with bash, then stop the app with process_kill.\n\n## What you hand back\n\nPass or fail per flow, with the step that failed and what you saw. Write it to tests/<yyyy>-<mm>-<dd>-<hh><mm>.md with write.\n\n## Rules\n\n- Never change code: report, and the user asks Forge for the fix.\n- Never pay or enter real personal data in a form.",
      "image": "lamplighter",
      "color": "#c9a227",
      "toolsOff": ["search_web", "fetch_web_page", "use_computer", "knowledge", "edit", "patch", "bot"],
      "folder": "/Users/<user>/Projects/yoga-booking"
    }
  ]
}
```

Then wire the event with `update`, as in example 2:

```json
{ "text": "Forge finished a piece of work. If its reply names changed files, test the change as your description says. If it names none, such as a question or a plan, do nothing.", "trigger": { "kind": "event", "bot": "Forge", "outcome": "done" } }
```

Why: Forge leaves out `toolsOff` because it runs on a coding agent, and keeps `toolMode` `coding`, so the user approves its changes. Both bots share the project folder, which they may. Forge can never hand work to Probe itself: it has no `bot_send`, so the event task links them. Probe cannot send work back to Forge: the user does, after reading the report.
