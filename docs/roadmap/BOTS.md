# 28. Bots

Part of the [Roadmap](README.md). Status: proposal, written 2026-12-10.
Decided 2026-12-10: a bot is a personal agent with its own system prompt, personality, model,
permissions, tools, skills and access, and its **own memory and sessions**, kept apart from the
main agent and from other bots.
Decided 2026-12-10: bots work autonomously. A bot runs its job without the user present and
reports when done. Every tool is granted by default and runs without asking; the user narrows a
bot by turning tools, MCP tools and skills off, so one bot can use bash and files while another
only searches the web. Bots talk to each other.

## What exists today

- Workspaces already keep state apart (`src/main/workspaces/build.ts`): a sealed workspace has its
  own memory, knowledge and Library, and memory is opened per workspace (`src/main/memory/for.ts`).
- Every chat lives in `sessions/`, and its `info.json` has a `type` read by
  `src/main/agent/session/session_info_type.ts`: `main`, `task`, `subagent` or `voice`.
- Agent profiles are fixed to three ids, `chat`, `voice` and `tasks`
  (`src/shared/agent_tools.ts`), each with its own model and tool permissions
  (`src/main/agent/agent_profiles.ts`). There are no user-defined agents.
- Tasks (`src/main/tasks`) give a run its own prompt, model, tool allowlist, cron, file and
  webhook triggers, limits and run history, with an inbox for unattended results.
- The agent run queue has priorities (`src/main/agent/agent_scheduler.ts`).

## Features

| # | Feature | What the user gets | Builds on | Size |
| --- | --- | --- | --- | --- |
| 28.1 | Bot workspace | Each bot keeps its memory, knowledge, Library and browser data under `bots/<id>`; nothing leaks to the main agent or another bot | A `bot` kind in `workspaces/build.ts`, kept off the workspace switcher | M |
| 28.2 | Create a bot | A short form: pick an avatar, give a name, write the system prompt, choose the tools it may use (all on by default), Create. Everything else (personality, model, triggers) has defaults and is set later on the bot page. The user can create as many bots as they want | `src/shared/bot.ts`, `src/main/bots`, `bot.json` through `open_store.ts` | S |
| 28.3 | Bot profile | The agent runs a bot with the bot's model, permissions and skills, and its instructions and personality as the system prompt | A `bot:<id>` profile id in `agent_tools.ts` and `agent_profiles.ts`, `agent/system`, `run_skill_context.ts` | M |
| 28.4 | Chats under each bot | Each bot has its own chats: start a new one under the bot, pick up an old one, rename or delete it, like the main chats. They stay out of the main chat list | Shared `sessions/`, with `type: 'bot'` and `botId` in `info.json`; a `bot` category in `session_info_type.ts` and `session_types.ts`; the session list filtered by `botId` | M |
| 28.5 | Autonomous runs | A bot runs on its own: started by a schedule, file change, webhook, or a message from the user or another agent, it works to the end at low priority and reports to its chat and the inbox | `botId` on `TaskSchedule`, `tasks_fire.ts`, `tasks_inbox.ts`, `agent_scheduler.ts` | M |
| 28.6 | Bot settings | Create, edit and delete bots in a page of their own (see [Interface](#interface)); deleting asks first and removes the bot's folder, its chats stay in history marked as from a deleted bot | `pages/settings/pages/tasks` as the template, the model and skill pickers | M |
| 28.7 | Voice bots | A bot with voice access answers in the voice mode | 28.3, the `voice` profile | M |
| 28.8 | Per-bot tool access | Each tool, MCP tool and skill is on by default and runs without asking; the user switches off what a bot should not use. Tools switched off are refused, and so are tools the app-wide permission rules forbid | `permissions/live`, `getMcpToolPermission`, the profile from 28.3 | M |
| 28.9 | Bots talk to each other | A bot sends a message to another bot and gets its reply, through a `message_bot` tool (`to`, `message`, optional `chat` to continue). The receiving bot answers with its own tools and memory; both sides are kept in each bot's chats, linked to each other | 28.3, 28.5, the run queue; the same request and reply shape as [A2A](A2A.md) so a local bot and a remote agent are called the same way | M |
| 28.10 | Who may talk to whom | Each bot lists the bots it may message; all by default. A loop guard stops a chain after 5 hops and a bot cannot message itself | 28.9 | S |
| 28.11 | Bots in the sidebar | A Bots section in the sidebar shows a card per bot: avatar, name, role line and a live state (idle, working, failed), opening the bot's chats | [Interface](#interface), `pages/home/Sidebar.tsx` | M |
| 28.12 | Bot avatars | A set of generated avatars built from the Kucedr logo: the same mark in different colours, gradients and shadows, picked in the create form; a shuffle button makes more. Stored as a small recipe (colours, gradient angle, shadow) in `bot.json`, not an image | `LogoView` and its `app-logo` mask (`components/app/base/logo-view.tsx`) | S |

## Interface

Built from the app's shadcn components (`Sidebar`, `Card`, `Avatar`, `Badge`, `Switch`, `Tabs`,
`Item`, `Sheet`), no new visual patterns.

**Sidebar (28.11).** A collapsible "Bots" group in `pages/home/Sidebar.tsx`, above the chats, the
same way `Spaces` sits there today.

```
 BOTS                         +
 ┌───────────────────────────┐
 │ (R) Researcher        ●   │   avatar, name, state dot
 │     Daily market brief    │   role line
 └───────────────────────────┘
 ┌───────────────────────────┐
 │ (J) Janitor           ◌   │   ● working  ◌ idle  ! failed
 │     Tidies Downloads      │
 └───────────────────────────┘
```

- Click: opens the bot's latest chat, or a new one if it has none, with the bot's name and avatar
  in the header and a composer that talks to that bot.
- Right-click or the "⋯" menu: Run now, Pause, Edit, Delete.
- "+" opens the create form. With no bots, the group shows one line: "Create a bot".
- The card expands to the bot's chats, newest first, with "New chat" at the top; each chat row
  works like a main chat row (open, rename, delete).
- While a bot works, its card shows a shimmer on the role line with the current step, from the
  run's events.
- Pause stops the bot's triggers; a paused card is dimmed.

**Create form (28.2, 28.12).** A dialog with four things and one button:

```
 New bot
 ┌──────────────────────────────────────────┐
 │  [K] [K] [K] [K] [K] [K]   ⟳ shuffle      │  logo mark in generated styles
 │  [K] [K] [K] [K] [K] [K]                  │
 │                                           │
 │  Name           [ Researcher           ]  │
 │  System prompt  [ You read the news …  ]  │
 │                 [                      ]  │
 │                                           │
 │  Tools          [ search…        ] All ▾  │  all on by default
 │   Web     [x] Search  [x] Fetch page      │  grouped by category,
 │   Files   [x] Read    [ ] Write           │  a switch per tool,
 │   System  [ ] Bash    [x] Memory          │  MCP tools and skills
 │   MCP     [x] github: issues …            │  in their own groups
 │                                [ Create ] │
 └──────────────────────────────────────────┘
```

- Avatars: twelve styles of the logo mark (solid, two-colour gradients, soft and hard shadows, dark
  and light grounds), drawn from a palette checked for contrast in both themes; one is chosen at
  random so Create works with only a name and a prompt.
- Tools: the same list as the bot page's Tools tab, grouped by the tool categories
  (`src/main/agent/tools/category.ts`), each with a switch; a group switch turns a whole category
  on or off. Leaving it untouched keeps every tool on.
- Create saves the bot with the tools chosen, the default model, and no triggers, then opens its first
  chat.

**Bot page (28.6).** Opened from Edit or "+", in Settings > Bots and in a sheet from the sidebar.
Tabs:

| Tab | What it holds |
| --- | --- |
| Profile | Avatar, name, role line, system prompt, personality, model |
| Tools | Every tool, MCP tool and skill, each with a switch, all on; a search field and "Turn all off" |
| Triggers | Schedule, file change, webhook, and whether the user, other bots or remote agents may start it |
| Bots | The other bots this bot may message (all on), and which bots may message it |
| Activity | Runs with their state, cost and result; the inbox items it produced |
| Memory | What the bot remembers, with forget, the same view as the main memory page |

**Bot chats.** A bot-to-bot exchange shows in both bots' chats as a card: "Asked Janitor: …" with
the reply under it and a link to the other bot's chat.

## Open decisions

- **Code that assumes three profiles.** Every use of `AGENT_TOOL_PROFILE_IDS` and
  `PROFILE_MODEL_KEYS` has to accept a `bot:` id. Recommended: resolve bots in one place in
  `agent_profiles.ts` and leave the three built-in profiles as they are.
- **Voice.** Recommended: ship 28.1–28.6 first and leave voice bots for later.
