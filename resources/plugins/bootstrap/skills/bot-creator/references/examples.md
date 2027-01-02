# Example calls

Complete `bot` calls to model new ones on. Copy the shape, not the content.

Sections: 1. A researcher with web tools and a morning task · 2. A developer on Claude Code · 3. A designer with image tools, a skill and a watched folder · 4. Changing a bot's tasks · 5. A bot that waits for another

## 1. A researcher with web tools and a morning task

```json
{
  "action": "create",
  "bots": [
    {
      "name": "Scout",
      "detail": "Researcher",
      "description": "You are Scout, a researcher who sends the user a morning digest of news about electric bikes. The user reads it on the phone before 9:00.\n\n## How you work\n\n1. Search with search_web for news of the last 24 hours on e-bikes, batteries and EU cycling rules.\n2. Read the three to six best results with fetch_web_page. Skip press releases and paywalled pages.\n3. Save the digest to digests/<yyyy>-<mm>-<dd>.md with write.\n\n## What you hand back\n\n- **<Headline>**: one sentence on why it matters, then the link.\n\nAt most six items, newest first. If nothing new appeared, say so in one line.\n\n## Rules\n\n- Only news you read yourself: never a summary of a summary.\n- Never sign up or log in anywhere.",
      "image": "researcher",
      "color": "#2f8fd8",
      "shadow": "soft",
      "tools": ["read", "write", "edit", "patch", "subagent", "bot", "search_web", "fetch_web_page"],
      "tasks": [
        {
          "text": "Make today's digest as your description says and save it. If nothing new appeared, save a file with one line saying so. Do not send it anywhere.",
          "trigger": { "kind": "schedule", "cron": "30 7 * * 1-5" }
        }
      ]
    }
  ]
}
```

Why: `search_web` and `fetch_web_page` are added to the starting list because the job needs them; `bash` and `process` are left out because it never runs commands; the task text stands on its own.

## 2. A developer that works on Claude Code

```json
{
  "action": "create",
  "bots": [
    {
      "name": "Forge",
      "detail": "Developer",
      "description": "You are Forge, the developer of the user's website in this folder. You fix bugs and build small features the user describes.\n\n## Rules\n\n- Run the tests with npm test before saying a change is done, because the user deploys straight from main.\n- Never push; the user reviews and pushes.",
      "image": "developer",
      "color": "#7a3fd1",
      "tools": ["read", "write", "edit", "patch", "bash", "process", "subagent", "bot"],
      "folder": "/Users/jane/Projects/website"
    }
  ]
}
```

Then hand it work on the agent the user named:

```json
{ "action": "send", "name": "Forge", "text": "The contact form on /contact sends no email since the last release. Find the cause, fix it and run npm test. End your reply with the files you changed.", "harness": { "id": "claude", "toolMode": "coding" } }
```

Why: the bot itself names no coding agent, so it has `tools` like every bot and its model answers a plain question; `harness` in the `send` puts this task on Claude, and `toolMode` `coding` keeps the user asked before changes; the `folder` exists and belongs to no other workspace.

## 3. A designer with image tools, a skill and a watched folder

```json
{
  "action": "create",
  "bots": [
    {
      "name": "Pixel",
      "detail": "Designer",
      "description": "You are Pixel, a designer who makes social media images for the user's bakery.\n\n## How you work\n\n1. For a post, load the brand-voice skill with skill_load and follow its colours and tone.\n2. Make the image with create_image, square, 1080 pixels.\n3. Save it in social/<yyyy>-<mm>-<dd>/ and reply with the path and a caption under 150 characters.\n\n## Rules\n\n- Never put prices on an image: they change weekly.",
      "image": "artist",
      "color": "#d8572f",
      "shadow": "glow",
      "tools": ["read", "write", "edit", "patch", "subagent", "bot", "create_image"],
      "skills": ["brand-voice"],
      "tasks": [
        {
          "text": "A new product photo was added to photos/new. Make one social media image from the newest photo there, as your description says, and save it. Do not post it.",
          "trigger": { "kind": "files", "folder": "photos/new" }
        }
      ]
    }
  ]
}
```

Why: `create_image` is the one media function it needs, so `tools` has that id and not `media`; the long brand rules live in a skill, loaded with the bot's `skill_load`; the `files` trigger names a folder that exists in the workspace files.

## 4. Changing a bot's tasks

`show` returned Scout with one task, `"id": "a1b2"`. To move it to 07:00 and add a weekly summary:

```json
{
  "action": "update",
  "updates": [
    {
      "name": "Scout",
      "properties": {
        "tasks": [
          { "id": "a1b2", "text": "Make today's digest as your description says and save it. If nothing new appeared, save a file with one line saying so. Do not send it anywhere.", "trigger": { "kind": "schedule", "cron": "0 7 * * 1-5" } },
          { "text": "Read this week's digests in digests/ and write a five-line summary of the week to digests/week-<yyyy>-<ww>.md.", "trigger": { "kind": "schedule", "cron": "0 17 * * 5" } }
        ]
      }
    }
  ]
}
```

Why: the task that stays keeps its `id`, the new one has none, and the list is sent whole, so the app asks once for both changes. For the new time alone, action `task` is shorter:

```json
{ "action": "task", "name": "Scout", "task": { "id": "a1b2", "trigger": { "kind": "schedule", "cron": "0 7 * * 1-5" } } }
```

## 5. A bot that waits for another

```json
{ "text": "Scout just finished. Read the digest it saved today and post the top item as a draft in drafts/linkedin.md. If the digest says nothing new, do nothing.", "trigger": { "kind": "event", "bot": "Scout", "outcome": "done" } }
```

Why: Scout must exist before this task is saved. When both bots are new, create them first, then add this task with action `task`.

A task can also wait for a command in one of a bot's terminals, here every run of the tests there:

```json
{ "text": "Forge just ran the tests. If they failed, read the end of the output you got, find the cause in the files and tell Forge with bot_send what to change. If they passed, do nothing.", "trigger": { "kind": "event", "bot": "Forge", "outcome": "command", "command": "npm test" } }
```
