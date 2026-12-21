# Channels

A channel lets the owner write to the main agent from a chat app, such as Telegram. It is a connection, not a bot. Each chat app is a plugin from the catalogue; the app itself holds no code for any chat app.

Kucedr must be running to answer. There is no server.

## What the app decides

The code is in `src/main/channels/`. A channel's script only moves text; everything else is the app's.

- **Who may write.** Nobody, until linked. Settings › Channels gives a six-digit code, valid for ten minutes and dropped after five wrong tries; the sender who sends `/link <code>` to the bot is linked. Anyone else gets no answer at all. Unlinking is in the same place.
- **Which agent.** Always the main agent of the Personal workspace. Created workspaces and their bots are not reachable.
- **Which chat.** Each conversation of a chat app has its own chat of the agent. `/new` starts another. Chats of different chat apps are separate. None of them is in the app's chat list, its search or its recent chats, the ones `/new` ended included; Settings › Chat history lists them with the chat app's name, to delete them. The channel's record in `settings/channels.json` is what tells them apart, so without that file they show as ordinary chats.
- **Which tools.** One selection, in Settings › Channels, for all channels. A chat that came from a channel has only those tools and they run without asking; with none selected the agent can only talk. Only the core tools (files, commands, processes, subagents), web search, media, skills, scheduled tasks and bots are offered; a tool saved earlier that is not one of them is not given. What the app refuses for everyone is still refused: protected folders, a deny rule, a tool set to "deny" for the main chat.
- **Bots.** With the bot tool selected, the owner's message can also make, change and delete bots, start and stop them, and answer a permission that a bot's coding agent asks for: the request comes to the chat app, and the next message answers it. Nothing asks first, the message is the approval. A bot works with its own tools, not with the channel's selection.
- **Reports.** When a bot, a task or a command finishes later, its report wakes the chat, and no message of the owner started that run. What needs an approval in the app is refused there: making, changing or deleting a bot, sending work to another person's bot, running or deleting a scheduled task.
- **Guards.** Direct messages only; a message id is handled once; 20 messages a minute per sender; 8,000 characters per message; a message more than 15 minutes old is not answered, and the sender is told once.
- **Replies.** The answer of any run in such a chat that nobody started from a window is sent back: the answer to a message, and the agent's answer when a bot it handed work to finishes later. Text is split to the chat app's limit. It is sent as plain text. An answer that was sent raises no desktop notification; one that could not be sent does. An answer cut short by a timeout or an error says so.
- **Privacy Mode** stops every channel.

When the owner continues such a chat in the app, it is an ordinary chat with the main chat's permissions, and its answers are not sent to the phone.

## The plugin

```
plugins/<id>/
  manifest.json            the plugin's own manifest
  channels/
    manifest.json          the channel
    index.mjs              its script (any name; `entry` points to it)
```

`channels/manifest.json` (checked by `src/main/channels/read.ts`):

| Field | Meaning |
| --- | --- |
| `title`, `description`, `version` | shown in Settings |
| `entry` | the script, relative to `channels/` |
| `hosts` | the hosts the script contacts; shown in Settings and in the Privacy destinations list. Declared, not enforced. |
| `carries` | `["text"]` |
| `limits.text` | the longest message the chat app takes |
| `setup` | an https page that explains how to get the settings |
| `settings.inputSchema` | string properties the owner fills in; `"format": "password"` keeps the value sealed with the plugin's secrets |

The script runs in a utility process of its own, started when the channel is switched on and started again, later each time, if it exits. It talks to the app through `process.parentPort`:

| Direction | Message |
| --- | --- |
| app → script | `{ type: 'start', settings }` |
| app → script | `{ type: 'send', conversation, text }` |
| app → script | `{ type: 'stop' }` |
| script → app | `{ type: 'ready', account? }` |
| script → app | `{ type: 'status', state: 'starting' \| 'error', error? }` |
| script → app | `{ type: 'message', id, conversation: { id, kind: 'direct' \| 'group' }, sender: { id, name? }, text, at? }` |

Ids are strings that start with a letter or digit. `at` is when the message was sent, in milliseconds. The script passes on every text message it gets; it does not know who is linked.

The Telegram plugin (`plugins/telegram` in the plugins registry) is the reference: long polling, no dependencies.

## Not built

- Opening these chats from Settings › Chat history.
- Approving a folder, a key file, a command outside the sandbox or a new site from the chat app: such a call is refused.
- Voice notes, files, pictures, groups, formatted replies, a typing indicator.
- Discord, WhatsApp, Signal, Slack.
