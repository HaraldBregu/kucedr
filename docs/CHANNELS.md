# Channels

A channel lets the owner write to the main agent, or to one of their bots, from a chat app, such as Telegram. It is a connection, not a bot. Each chat app is a plugin from the catalogue; the app itself holds no code for any chat app.

Kucedr must be running to answer. There is no server.

## What the app decides

The code is in `src/main/channels/`. A channel's script only moves text; everything else is the app's.

- **Who may write.** Nobody, until linked. Settings › Channels gives a six-digit code, valid for ten minutes and dropped after five wrong tries; the sender who sends `/link <code>` to the bot is linked. Anyone else gets no answer at all. Unlinking is in the same place; a run that sender started is stopped, and the results of work started before are not sent to them any more either.
- **Which agent.** A chat app's first channel, under the plugin's id, talks to the main agent; each channel added to it talks to one bot, picked in Settings › Channels or on the channel's page, and never to the main agent (`talk.ts`). A bot has at most one channel of each chat app. Until a bot is picked, or once it is deleted, an added channel answers that none is picked. Its chat is a chat of that bot in the bot's workspace, run by the bots' harness with the bot's own model, tools, skills and memory, and it does not move: the bot has no `switch`. Picking another bot stops what runs in the chat and starts a new one; what other bots still do for its earlier chats reports to nobody, and the phone hears only from the chats of the bot picked now. The bot is told that the user writes from a chat app and gets the first three lines of the main agent's note (`brief.ts`); every call runs without a question, its tools set to ask first too, and a report that woke the chat is not the user's word, so a task for a network bot is refused there. Its chats are not in the bot's own chat list. The main agent cannot send work into such a chat. The rest of this list holds for both kinds unless it names the main agent. The main agent works in the workspace the channel's chat works in: Personal at first and after `/new`. When the owner asks for another workspace, or clearly means something in it, the agent moves the chat there with action `switch` of the `workspace` tool, an action it has only in these chats; in the app's own chats that tool only lists the workspaces with their folders. It asks when it cannot tell which one is meant, and says where it works when asked; `/start` says it too. The run ends with the switch, and a new one goes on with the same request in the other workspace (`converse.ts`), at most ten times for one message. What the agent wrote before the switch is not sent: the run that goes on is told to repeat what the owner still needs from it. Calls placed after a switch in the same answer are not run, whether the switch worked or not. Into or out of a sealed case nothing goes along: the run ends where it is, with its answer, and the owner's next message goes to the other chat. Files, bots, tasks and permission rules are those of that workspace. No window of the app changes: where a channel works is saved in its record and nowhere else. When that workspace was removed or its folder is not found, or the chat was deleted in the app while it worked in another ordinary workspace, the chat is back in Personal, the message is not run, and the sender is told. In Personal and in a sealed case, a chat deleted in the app starts again, empty, with the next message.
- **How many.** A chat app's plugin gives one channel, under the plugin's id. Settings › Channels adds more of it, one per account, such as a second Telegram bot; such a channel's id is `<plugin>:<random>` (`add.ts`). Each has its own settings, sealed with the plugin's secrets under its own id, its own process of the script, linked senders, chat and workspace. Removing an added channel stops it, deletes its settings and links, and keeps its chats as phone chats that nothing is sent to any more (`remove.ts`); the plugin's own channel cannot be removed. Uninstalling the plugin deletes the settings of all of them.
- **Which chat.** Each channel has one chat, shared by everyone linked to it and kept when it changes workspace. `/new` starts another. A sealed case is the exception: the channel has a chat of its own there, so that nothing said in the case reaches another workspace; work started before a workspace was sealed reports into that chat too (`case.ts`). Messages are handled one after another. An answer goes to the conversation that wrote the message, a later report to the one that wrote last, a group too. None of these chats is in the app's chat list or its recent chats, the ones `/new` ended included; Settings › Chat history lists them with the chat app's name and the account the channel last connected as, to delete them. The channel's record in `settings/channels.json` is what tells them apart, so without that file they show as ordinary chats, and so do the ones `/new` ended in 1.3.0, which did not record them.
- **Which tools.** All of them, the main agent's or the bot's own. On the page of the channel that talks to the main agent, the owner can pick fewer tools, skills and MCP tools for it, and another model or a coding agent to answer (`picks.ts`). Nothing asks, since nobody can approve a call in a chat app. What asks in the app's own chats runs: a place outside the trusted folders, a key file, a new site, a command outside the sandbox, an MCP tool set to ask, a plugin to install. What the app refuses for everyone is still refused: protected folders, a deny rule, a tool set to "deny" for the main chat. Inside a command that runs outside the sandbox those limits do not hold, because only its working folder and the folders it lists are checked. The agent is told to ask in its reply before it deletes, overwrites, publishes or pays for something that was not clearly asked for. Pages open in the background browser, never in the browser pane, and a map is sent as an address. That browser connects directly, so in a workspace set to a VPN, a proxy or Tor the agent opens a page only once the owner has agreed to that. Still done on the computer: approving a background task, signing in to an MCP server, signing in to a site with a saved login, and opening a page over a private, VPN, proxy or Tor connection.
- **Bots.** In the main agent's channel, the owner's message can also make, change and delete the bots of the workspace the chat works in, start and stop them, and answer a permission that a bot's coding agent asks for: the request comes to the chat app, and a message written after it answers it. A bot's terminal does the same: the agent is told that its terminal waits, reads what it shows and presses what the owner's answer picks. While the channel has no connection, such a request waits in Activity instead, or in the terminal. A request the chat could not pass on, because its run failed or gave no reply, is declined. Nothing asks first, the message is the approval. After `/new`, bots still at work for the old chat report to the new one. The agent switches to a bot's workspace before it answers, stops or writes to it. A bot works with its own tools and permissions.
- **Reports.** When a bot, a task or a command finishes later, its report wakes the chat in the workspace of that work, and the agent is told which one that is. Nothing asks in that run either. No message of the owner started it, so it can neither move the chat, nor answer a bot's permission, nor make, change or delete a bot. As in the app's own chats, the report of a task or a command is dropped when the chat is busy in that workspace or had one within the last minute.
- **Commands.** `/new` starts another chat, `/stop` stops what is at work in the channel's chats, and the message it stopped gets no answer, `/help` says where the agent works, or which bot answers, and lists the commands, `/start` says where it works or which bot answers. `/new`, `/stop` and `/help` (`commands.ts`) are the chat app's "/" menu, with the descriptions in the app's language. Only linked conversations show it: it is set when a sender links and each time the channel connects, and taken away when a sender is unlinked while the channel runs (`menu.ts`). A conversation unlinked while the channel is off keeps its menu, and nothing answers there.
- **Guards.** A linked sender is answered in a direct message and in a group, such as a Discord server channel, where everyone in it reads the answer, and the agent is told so; anyone else in the group gets nothing. A message id is handled once; 20 messages a minute per sender; 8,000 characters per message; a message more than 15 minutes old is not answered, and the sender is told once.
- **Replies.** The answer of any run in such a chat that nobody started from a window is sent back: the answer to a message, and the agent's answer when a bot it handed work to finishes later. Text is split to the chat app's limit, and each piece of an answer to a message goes as a reply to it where the chat app has replies. While the agent works on a message, the chat app shows that it is typing. It is sent as plain text, with saved keys as stars. An answer sent while the channel is connected raises no desktop notification; any other does. An answer that was cut short says so, and so does a run that ended without one.
- **Sending on its own.** Every chat of the main agent, its background tasks and the bots, on a model or a coding agent, can write to a channel with the `channels` tool (`list`, `state`, `send`; bots get `channel_list`, `channel_state` and `channel_send`). It reaches people linked to a channel that is ready, and the places the channel's script names, where it can post without anyone writing there first, such as the Discord server channels its bot may write in; everyone there reads it. It goes out as plain text with saved keys as stars, split like replies. A bot has it only once it is picked in the bot's tools.
- **Privacy Mode**, switched off since 2026-12-04, would stop every channel. The app lock does not: it covers the windows, and a linked phone still reaches the agent.

The app shows such a chat read-only, like a bot chat the owner did not start: it has no prompt input, and its messages cannot be edited, answered or asked again. It is written in from the chat app only.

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
| app → script | `{ type: 'send', conversation, text, reply? }` |
| app → script | `{ type: 'typing', conversation }` |
| app → script | `{ type: 'menu', conversation, commands: [{ command, description }] }` |
| app → script | `{ type: 'stop' }` |
| script → app | `{ type: 'ready', account?, invite? }` |
| script → app | `{ type: 'status', state: 'starting' \| 'error', error? }` |
| script → app | `{ type: 'places', places: [{ id, name, group? }] }` |
| script → app | `{ type: 'message', id, conversation: { id, kind: 'direct' \| 'group' }, sender: { id, name? }, text, at? }` |

`menu` sets the commands a conversation's "/" menu shows; an empty list takes the menu away. A script whose chat app has no such menu ignores it. `reply` is the id of the message the text answers. `typing` comes again every four seconds while the agent works; a script whose chat app cannot show it ignores it. `invite` is an https page of the chat app that adds the account to a group or server; Settings › Channels shows it while the channel is connected. `places` lists, whole each time it changes, the conversations the account can post in without anyone writing there first, with a name and the group or server they belong to; the `channels` tool can send there. Ids are strings that start with a letter or digit. `at` is when the message was sent, in milliseconds. The script passes on every text message it gets; it does not know who is linked.

The Telegram plugin (`plugins/telegram` in the plugins registry) is the reference: long polling, no dependencies.

The Discord plugin (`plugins/discord`) holds Discord's gateway connection. It passes on direct messages and, in a server, only messages that mention the bot, without the mention, so it needs no privileged intent. Its slash commands are `/link` and the commands of `menu`, registered for everyone, because Discord cannot show them to linked conversations only; one is passed on as its text, such as `/link 123456`, and the app's answer fills in a reply only whoever used it sees, or "No answer." after ten seconds. Answers mention nobody but the person they reply to. Its `invite` adds the bot to a server with the rights to read, write and reply there. Its `places` are the text and announcement channels of its servers that its roles let it see and write in. Discord keeps nothing for a bot that is not connected, so what is written while the app is closed never arrives, and a message is never late.

The WhatsApp plugin (`plugins/whatsapp`) uses the owner's own account as a linked device, through the unofficial Baileys library. All its channels, and its MCP server, share one account and one connection: the first process to run holds it and the others go through it. It passes on direct messages and what the owner writes in the chat with themselves, never groups, pictures or anything it sent itself. The account is linked with the code that the channel's status shows once the owner's number is saved, or from a chat with the MCP server's `link_device`. It ignores `menu` and `reply`.

## Not built

- Opening these chats from Settings › Chat history.
- Asking for an approval in the chat app, instead of running every call.
- Voice notes, files, pictures, formatted replies.
- Signal, Slack.
