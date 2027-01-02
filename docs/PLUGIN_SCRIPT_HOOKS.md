# Plugin script hooks

A hook is a plugin script that Kucedr runs around the assistant's work: before and after each tool call, and before and after each model turn of a run. It gets one JSON event and can do with it what a program can do, such as write a log, send a notification or copy the event to another system. It cannot change, block or fail what the assistant does. A user meets hooks on **Settings › Scripts** (`/settings/scripts`), where the four bundled log hooks wait to be turned on. A plugin author meets them as script types.

Hooks are one kind of [plugin script](PLUGIN_SCRIPTS.md); how scripts run in general is described there, and every manifest field is in [Script contributions](plugins/scripts.md).

## What you get

- Four hook points: `PRE_TOOL_USE`, `POST_TOOL_USE`, `PRE_MODEL_TURN` and `POST_MODEL_TURN`.
- One event per call, as JSON, with the script's own saved settings.
- A fixed rule that hooks only observe: a hook that crashes, hangs or misbehaves is noted in the log and ignored.
- No events from sealed cases and anonymous chats.
- Four bundled log hooks that write the events to daily files. They are off until the user turns them on.

## The hook points

| Type              | When it runs                                                                   | Does the run wait? | Sent for                                                                                 |
| ----------------- | ------------------------------------------------------------------------------ | ------------------ | ---------------------------------------------------------------------------------------- |
| `PRE_TOOL_USE`    | Right before a tool starts, after the call was allowed                         | Yes                | Every tool call that is about to run                                                     |
| `POST_TOOL_USE`   | Right after the call has its result                                            | No                 | Every call that had a `PRE_TOOL_USE` event, whether it finished, failed or was cancelled |
| `PRE_MODEL_TURN`  | Once per model turn, after the context was fitted and before the first attempt | Yes                | Every model turn of an agent run                                                         |
| `POST_MODEL_TURN` | After the turn's answer arrived                                                | No                 | Every turn that succeeded. A turn that fails after its retries sends none                |

No event is sent for a call that never starts a tool: a call that is refused, whose input is not valid, whose tool the run does not have, or that the run's budget stops. The assistant's question to the user, the screen source picker and the sign-in request of an MCP server are handled apart from ordinary tools and send no events either.

Every enabled hook of a type runs for every event of that type. There is no filter by tool or by model: a hook that cares about one tool checks `toolName` itself. A script that wants several event types ships one script folder per type.

## What a hook receives

Kucedr starts the hook's entry file and writes one JSON document to its standard input. Every event has these fields:

| Field       | Meaning                                                                                                                    |
| ----------- | -------------------------------------------------------------------------------------------------------------------------- |
| `event`     | The hook type, for example `PRE_TOOL_USE`                                                                                  |
| `agent`     | The tool profile of the run: `tasks` for a run of the tasks agent, `voice` for a voice conversation, `chat` for all others |
| `runId`     | The run the call belongs to                                                                                                |
| `sessionId` | The chat the call belongs to. For a subagent it is the chat that started it                                                |
| `settings`  | The values saved for this script in Settings, as text (see [Setting up a hook](#setting-up-a-hook))                        |

### Tool events

```json
{
	"event": "PRE_TOOL_USE",
	"agent": "chat",
	"runId": "…",
	"sessionId": "…",
	"toolCallId": "…",
	"toolName": "bash",
	"tool": {
		"name": "Execute command",
		"description": "…",
		"category": "core",
		"source": { "kind": "builtin", "id": "bash" }
	},
	"input": { "command": "ls" },
	"settings": { "enabled": "true", "directory": "~/.kucedr/logs/tools" }
}
```

| Field        | In              | Meaning                                                                                                                                                                                                              |
| ------------ | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `toolCallId` | both            | The ID of the call. It pairs the two events of one call                                                                                                                                                              |
| `toolName`   | both            | The name the model called                                                                                                                                                                                            |
| `tool`       | both            | The tool's display `name` (such as `Execute command` for `bash`), `description`, `category` and `source`: `{ "kind": "builtin", "id" }` or, for a tool of an MCP server, `{ "kind": "mcp", "serverId", "toolName" }` |
| `input`      | both            | The input the tool runs with, after it was checked                                                                                                                                                                   |
| `output`     | `POST_TOOL_USE` | The result as the model is given it: text, or a list of text and image parts when the tool returned pictures                                                                                                         |
| `isError`    | `POST_TOOL_USE` | Whether the call failed                                                                                                                                                                                              |
| `durationMs` | `POST_TOOL_USE` | Milliseconds from the moment Kucedr took up the call to its result. A wait for the user's approval and the `PRE_TOOL_USE` hooks are part of it                                                                       |

A tool event holds real values. Where Kucedr showed the model a placeholder in place of a hidden value, `input` holds the value the tool really gets (see [Privacy](PRIVACY.md)).

### Model turn events

| Field                               | In                | Meaning                                                                                                                                                                                               |
| ----------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agentId`                           | both              | The agent of the run, such as `main`, `tasks` or `subagent`                                                                                                                                           |
| `model`                             | both              | `id`, `provider`, `effort`, `contextWindow`, `maxTokens` and `options`. `maxTokens` is left out when Kucedr sends no output limit. In `POST_MODEL_TURN`, `id` is the model the provider answered with |
| `estimatedInputTokens`              | `PRE_MODEL_TURN`  | Estimated size of what is sent, in tokens                                                                                                                                                             |
| `messageCount`, `toolCount`         | `PRE_MODEL_TURN`  | How many messages and how many tools are sent                                                                                                                                                         |
| `stopReason`, `usage`               | `POST_MODEL_TURN` | Why the model stopped, and the token counts of the turn                                                                                                                                               |
| `retryCount`                        | `POST_MODEL_TURN` | How many attempts failed before this one                                                                                                                                                              |
| `durationMs`, `firstTokenLatencyMs` | `POST_MODEL_TURN` | How long the answer took, and how long until its first part                                                                                                                                           |
| `content`                           | `POST_MODEL_TURN` | The text of the reply                                                                                                                                                                                 |
| `toolCalls`                         | `POST_MODEL_TURN` | `id` and `name` of each tool call the model asked for, without the inputs                                                                                                                             |

A model turn event does not hold the messages sent to the model, only their number and estimated size.

## Hooks only observe

- Nothing a hook prints or returns reaches the run. Its standard output is ignored. It cannot change a tool's input, replace an output, stop a call or make it fail.
- A hook that exits with an error, runs past its time or prints too much is noted as one warning line in the app's console log, `[plugins] hook <plugin>/<script>: <message>`. The run goes on as if the hook were not there.
- The one effect a hook can have on a run is time: a `PRE` hook delays the call it precedes (see [Timing](#timing)).
- What a hook does on its own is up to its code. Like every plugin script it is a program with the rights of your user account, and it sees the full input and output of each tool call and the text of each reply. Enable hooks only from plugins you trust.

## Timing

- A hook run has 10 seconds. After that Kucedr kills it. Output above 2 MB also ends it.
- The two `PRE` types are waited for: the tool or the model call starts when every hook of that type has ended or was killed. The hooks of one type run at the same time, so a call is held up by the slowest hook, at most about 10 seconds, not by their sum.
- The two `POST` types are not waited for. The run goes on at once, so the `POST` event of one call can still be at work when the next call starts.
- Hooks of one type have no order among themselves.
- Each event starts one process per enabled hook. A turn with several tool calls sends its events per call. A hook should therefore start fast and do little.

## Where hooks run and where they do not

| Run                                                                                                                                               | Tool events                                                                                                             | Model turn events                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| A chat with the assistant on a model                                                                                                              | Yes                                                                                                                     | Yes                                                         |
| A background task on a model                                                                                                                      | Yes                                                                                                                     | Yes                                                         |
| A bot's chat on a model                                                                                                                           | Yes                                                                                                                     | Yes                                                         |
| A subagent                                                                                                                                        | Yes                                                                                                                     | Yes                                                         |
| Compaction (the call that sums up an older part of a chat)                                                                                        | none to send                                                                                                            | Yes                                                         |
| A voice conversation                                                                                                                              | Yes, with `agent` `voice`                                                                                               | No: voice runs on a live session, not on single model turns |
| A chat answered by a coding agent (Claude Code, Codex, OpenCode, Pi, Cline)                                                                       | Only for Kucedr's own tools that the coding agent calls from the main chat. The coding agent's own tool calls send none | No                                                          |
| A background task on a coding agent                                                                                                               | No: it gets none of Kucedr's tools                                                                                      | No                                                          |
| A bot on a coding agent, or a program in a bot's terminal                                                                                         | No, also not for the Kucedr tools the bot is given                                                                      | No                                                          |
| Any run in a sealed case, and any anonymous chat with its subagents and summaries                                                                 | No                                                                                                                      | No                                                          |
| Model calls outside an agent run: generated pictures, sound, video and speech, embeddings, the Workspace editor's AI actions, model calls of apps | none to send                                                                                                            | No                                                          |

Sealed cases are described in [Workspaces](WORKSPACES.md), anonymous chats in [Privacy](PRIVACY.md), coding agents in [Coding agents](CODING.md) and bots in [Bots](BOTS.md).

## Setting up a hook

A hook script is listed on **Settings › Scripts** as soon as its plugin is enabled, and its card opens a page for the script.

- A hook that declares no required setting runs from the moment its plugin is enabled, for every event.
- A hook can declare settings in its manifest, under `settings.inputSchema`, with text and yes/no properties. The script's page shows one row per setting: a switch, or a text field with **Save**, and **Choose folder** for a folder (`"format": "directory"`).
- Kucedr skips a hook while one of its `required` settings is empty or `false`. A yes/no setting that was never touched counts with its `default`. So a required switch with `"default": false` makes a hook opt-in. While a required setting without a default is empty, the page says "Fill in the required settings below. The script doesn't run until they are saved."
- The saved values reach the script as `settings` in every event. All values are text; a switch is `"true"` or `"false"`. Kucedr gives no setting name a meaning of its own.
- To stop a hook, turn off its own switch if it has one, or disable its plugin. Neither needs a restart: the hooks are looked up again for every event.

```json
{
	"title": "Pre-tool log",
	"description": "Append every tool call, before it runs, to a daily JSONL log in the configured directory.",
	"type": "PRE_TOOL_USE",
	"metadata": { "version": "1.0.0", "category": "logs", "entry": "index.mjs" },
	"settings": {
		"inputSchema": {
			"type": "object",
			"required": ["enabled", "directory"],
			"properties": {
				"enabled": {
					"type": "boolean",
					"title": "Enabled",
					"description": "Log every tool call before it runs.",
					"default": false
				},
				"directory": {
					"type": "string",
					"format": "directory",
					"title": "Directory",
					"description": "Absolute folder for the log files, for example ~/.kucedr/logs/tools."
				}
			}
		}
	}
}
```

Unlike the other script types, a hook needs no `metadata.instructions`: the assistant never loads a hook. Hooks are not offered by `script_list` and do not appear in the Workspace editor's **Insert script** menu.

## The bundled log hooks

The Bootstrap plugin ships one log hook per hook point, in `resources/plugins/bootstrap/scripts/`. Each has the settings **Enabled** (off by default) and **Directory**, both required, so nothing runs and nothing is written until the user turns a hook on and names a folder.

| Script                            | Type              | File                               | A line holds                                                              |
| --------------------------------- | ----------------- | ---------------------------------- | ------------------------------------------------------------------------- |
| Pre-tool log (`pre-tool-log`)     | `PRE_TOOL_USE`    | `pre-tool-use-YYYY-MM-DD.jsonl`    | The call, the tool and its input                                          |
| Post-tool log (`post-tool-log`)   | `POST_TOOL_USE`   | `post-tool-use-YYYY-MM-DD.jsonl`   | The same, plus output, `isError` and `durationMs`                         |
| Pre-model log (`pre-model-log`)   | `PRE_MODEL_TURN`  | `pre-model-turn-YYYY-MM-DD.jsonl`  | The model and the size of what is sent                                    |
| Post-model log (`post-model-log`) | `POST_MODEL_TURN` | `post-model-turn-YYYY-MM-DD.jsonl` | The model, usage, timings, the reply text and the names of the tool calls |

- Each event is appended as one JSON line to the day's file in the chosen folder: the event without its `settings`, with a `time` field in front. The day in the file name is the UTC date.
- A leading `~` in **Directory** stands for the home folder. Give an absolute folder: a relative one is read from the script's own folder. The folder is created when it is missing.
- The files are never rotated, shortened or deleted by Kucedr, and they are plain text. The tool logs hold full inputs and outputs and the post-model log holds full reply texts, so keep the folder as private as the chats themselves.
- The folders the settings suggest, `~/.kucedr/logs/tools` and `~/.kucedr/logs/models`, lie inside Kucedr's data folder. A [backup](BACKUP.md) never includes the `logs` folder.

## Limits

| Limit                                  | Value                          |
| -------------------------------------- | ------------------------------ |
| Time for one hook run                  | 10 seconds                     |
| Output of one hook run                 | 2 MB, and it is ignored anyway |
| Longest delay of a call by `PRE` hooks | About 10 seconds               |
| Filter by tool, model or chat          | None                           |
| Order between hooks                    | None                           |
| Way to change, block or fail a call    | None                           |

## Implementation reference

| Path                                                                                                   | Role                                                                                    |
| ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `src/main/plugins/scripts/plugin_script_hooks.ts`                                                      | Runs every set-up hook of a type; skips sealed cases and anonymous chats; logs failures |
| `src/main/plugins/scripts/plugin_script_spawn.ts`                                                      | Starts the script: input on standard input, time and output limits                      |
| `src/main/plugins/scripts/plugin_script_read.ts`                                                       | The manifest check; `metadata.instructions` optional for hook types                     |
| `src/main/plugins/scripts/plugin_script_settings.ts`, `plugin_script_save_settings.ts`                 | Script settings                                                                         |
| `src/main/agent/runner/run_tool_call.ts`                                                               | Sends `PRE_TOOL_USE` and `POST_TOOL_USE`                                                |
| `src/main/agent/runner/run_model_turn.ts`                                                              | Sends `PRE_MODEL_TURN` and `POST_MODEL_TURN`                                            |
| `src/main/agent/realtime_voice/tool_runtime.ts`, `src/main/agent/coded.ts`                             | Tool calls of voice conversations and of a coding agent in the main chat                |
| `src/renderer/src/pages/settings/pages/scripts/details/Setup.tsx`                                      | The settings form of a script                                                           |
| `src/shared/plugin_types.ts`                                                                           | The script types                                                                        |
| `resources/plugins/bootstrap/scripts/pre-tool-log`, `post-tool-log`, `pre-model-log`, `post-model-log` | The bundled log hooks, each with a `README.md`                                          |
