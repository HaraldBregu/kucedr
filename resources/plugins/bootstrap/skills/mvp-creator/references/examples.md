# Worked examples

Sections: 1. A product MVP, from the idea to the brief · 2. One bot is enough · 3. Maker and checker for a newsletter

The first shows the main path: the questions, the brief and the slices. The other two show a product that runs by itself, built as bots. Copy the reasoning and the shape, not the content.

## 1. A product MVP, from the idea to the brief

**Request:** "I want to build an MVP for my yoga studio."

**Step 1, said back:** "A first version of something for your yoga studio. I don't know yet who uses it or what it must let them do."

**Step 2, round 1** with `ask`. The options come from the request, not generic categories:

```json
{
  "questions": [
    { "id": "user", "header": "Who uses it", "question": "Who is it for first?", "options": [
      { "label": "Students", "description": "People who come to classes" },
      { "label": "Teachers and staff", "description": "The people who run the studio" } ] },
    { "id": "flow", "header": "Core flow", "question": "What is the one thing they must be able to do?", "options": [
      { "label": "Book a class", "description": "Pick a class from the timetable and get a confirmation" },
      { "label": "Buy a class pass", "description": "Pay for a pass of several classes" },
      { "label": "See the timetable", "description": "Only browse what is on and when" } ] }
  ]
}
```

Answers: students, book a class.

**Round 2:**

```json
{
  "questions": [
    { "id": "form", "header": "Form", "question": "Where do students book?", "options": [
      { "label": "A website on the phone", "description": "A small web app, no app store" },
      { "label": "A page on the existing site", "description": "Added to a site you already have" } ] },
    { "id": "data", "header": "Bookings", "question": "Where should bookings go?", "options": [
      { "label": "Kept by the app", "description": "A small database file in the project" },
      { "label": "Sent to me by mail", "description": "Each booking mailed to the studio" } ] },
    { "id": "done", "header": "Done", "question": "When is the first version good enough?", "options": [
      { "label": "A student books and sees it", "description": "Booking works and shows a confirmation" },
      { "label": "Also a full class says so", "description": "Plus a limit of places per class" } ] }
  ]
}
```

Answers: a website on the phone, kept by the app, a student books and sees it. Stack, hosting and payments were not asked about: the user does not care yet, so they go into the brief as assumptions and "Later".

**Step 3, the brief** in `mvp/yoga-booking/BRIEF.md`:

```markdown
# Yoga booking: MVP brief

**Problem:** students book classes by message today, and the studio loses track of who comes.
**Core flow:** 1. Open the timetable on the phone. 2. Pick a class. 3. Enter name and mail. 4. See "You're booked".
**Done when:** a student books a class on a phone-sized page and sees the confirmation, and the booking is in the list.

## Must have
- Timetable of this week's classes, from a file the studio edits.
- Booking form: name, mail.
- Confirmation page, and a bookings list at /admin.

## Later
- Payments and passes: the core flow works without them.
- Place limits, cancelling, reminder mails, accounts.

## How it is built
- **Form and stack:** a Node web app with Express and plain HTML, because it runs anywhere with one command.
- **Where it lives:** `mvp/yoga-booking/`; **runs with:** `npm start`, on http://localhost:3000.
- **Built by:** the agent's own tools.
- **Checks:** `npm test`; in the browser pane, book a class at http://localhost:3000 and see it at /admin.
- **Needs your approval for:** `npm install` (reaches registry.npmjs.org, runs outside the sandbox).

## Slices
1. Timetable page from `classes.json` - check: the page lists the classes.
2. Booking form and confirmation, bookings saved to `bookings.json` - check: a test booking appears in the file.
3. /admin list - check: the booking shows there.
4. Phone layout - check: the flow works at 390 pixels wide in the browser pane.

## Assumptions
- No sign-in for /admin yet: it runs only on this computer.
- Classes are entered by hand in `classes.json`.
```

**Step 4:** the brief is shown and the user says "go". Only then does step 5 start, with slice 1.

## 2. One bot is enough

**Request:** "Keep an eye on my three competitors' pricing pages and tell me when something changes."

**Jobs:** fetch three pages → compare with the last check → note changes. Same tools, same rhythm, nobody else to check it.

**Decision:** solo. No reason from step 1 of `team.md` holds for a second bot.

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
