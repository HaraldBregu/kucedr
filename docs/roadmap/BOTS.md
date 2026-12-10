# 28. Bots

Part of the [Roadmap](README.md). Status: proposal, written 2026-12-10.
Decided 2026-12-10: a bot is a personal agent with its own system prompt, personality, model,
permissions, tools, skills and access, and its **own memory and sessions**, kept apart from the
main agent and from other bots.
Decided 2026-12-10: bots work autonomously. A bot runs its job without the user present and
reports when done. What it may touch is set per bot: each bot has its own tool, MCP tool and
skill access, so one bot can use bash and files while another only searches the web.
Decided 2026-12-10: bot chats live in the shared `sessions/` folder like every other chat; each
session's `info.json` carries `type: 'bot'` and the `botId`, which tells them apart from main,
task, subagent and voice chats and from other bots' chats. Modelled on the agent definition of OpenAI's Agents SDK
(instructions, model, tools, guardrails) and xAI's Grok Bot (a persistent agent with its own
identity, memory and tools).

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
| 28.2 | Bot definition | Name, avatar, instructions, personality, model, access (chat, voice, schedule, A2A), and its own allowed tools, MCP tools and skills; any tool not granted is off for that bot | `src/shared/bot.ts`, `src/main/bots`, `bot.json` through `open_store.ts` | S |
| 28.3 | Bot profile | The agent runs a bot with the bot's model, permissions and skills, and its instructions and personality as the system prompt | A `bot:<id>` profile id in `agent_tools.ts` and `agent_profiles.ts`, `agent/system`, `run_skill_context.ts` | M |
| 28.4 | Chat with a bot | Open a bot and chat with it; its chats list on their own, and stay out of the main chat list | Shared `sessions/`, with `type: 'bot'` and `botId` in `info.json`; a `bot` category in `session_info_type.ts` and `session_types.ts`; the session list filtered by `botId` | M |
| 28.5 | Autonomous runs | A bot runs on its own: started by a schedule, file change, webhook, or a message from the user or another agent, it works to the end at low priority and reports to its chat and the inbox | `botId` on `TaskSchedule`, `tasks_fire.ts`, `tasks_inbox.ts`, `agent_scheduler.ts` | M |
| 28.6 | Bots page | List, detail and edit, with the model, permission and skill pickers; deleting a bot asks first and removes its folder | `pages/settings/pages/tasks` as the template | M |
| 28.7 | Voice bots | A bot with voice access answers in the voice mode | 28.3, the `voice` profile | M |
| 28.8 | Per-bot permissions | For each tool a bot has, choose allow or ask. Allow runs without stopping; ask pauses only that step and puts the request in the inbox, and the bot carries on with the rest of its job where it can. Tools outside the bot's grant are refused, and so are tools the app-wide permission rules forbid | `permissions/live`, `getMcpToolPermission`, `tasks_inbox.ts`, the profile from 28.3 | M |

## Open decisions

- **Code that assumes three profiles.** Every use of `AGENT_TOOL_PROFILE_IDS` and
  `PROFILE_MODEL_KEYS` has to accept a `bot:` id. Recommended: resolve bots in one place in
  `agent_profiles.ts` and leave the three built-in profiles as they are.
- **A bot that waits too long.** Recommended: a request left in the inbox for 24 hours is refused
  and the run ends with what it has, so a bot never waits forever.
- **Voice.** Recommended: ship 28.1–28.6 first and leave voice bots for later.
