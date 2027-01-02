# Channels

A channel lets you write to your assistant, or to one of your bots, from a chat app such as Telegram. It is a connection, not a bot: the chat app's side only moves text, and the app decides who is answered, which agent answers, in which workspace and with which tools. Each chat app is a plugin from the catalogue; the app itself holds no code for any chat app. Kucedr must be running to answer, because no server of Kucedr stands between the chat app and your computer. Messages pass through the chat app's own servers.

Users meet channels in the Channels window and in **Settings › Channels**. Plugin authors find what a channel plugin must provide under [The plugin contract](#the-plugin-contract).

## What you get

- **Your assistant in a chat app.** A chat app's first channel talks to the assistant. It has one chat, shared by everyone linked to it, which starts in the Personal workspace and moves to another workspace when you ask.
- **One bot per added channel.** Each further channel of a chat app uses another account of it, such as a second Telegram bot, and talks to one of your bots.
- **Only linked people are answered.** Nobody is answered until you link them with a six-digit code. Anyone else gets no reply at all.
- **Commands.** `/new`, `/stop` and `/help`, also in the chat app's "/" menu where it has one.
- **Groups and servers.** A linked person is also answered where others read along.
- **No approvals.** Nothing can be approved from a chat app, so the chat of a linked person uses every tool without being asked. Tools you turned off stay off.
- **Messages the agents send by themselves.** The assistant, its background tasks and your bots can write to a linked person, or post in a place such as a Discord server channel, with the `channels` tool.
- **A window and a Settings page** to set channels up, link people, choose what a channel runs with and read its chats.

The Bot network (**Settings › Bot network**) is a different thing: your bots exchange tasks with other Kucedr users' bots through the Kucedr account. See [BOTS.md](BOTS.md).

## Chat apps are plugins

No chat app ships with the app: neither bundled plugin has a channel. A chat app arrives with a plugin installed from the catalogue in **Settings › Plugins** (`/settings/plugins`, see [plugins/install.md](plugins/install.md)). A plugin brings at most one channel, kept under the plugin's id.

The plugins registry behind the catalogue has three plugins with a channel in its source. Which of them the catalogue offers, and in which version, is decided by what is registered there, not by the app; the plugin's own description in the catalogue is the reference.

| Chat app | Account it uses                                                             | What its script passes on                                       | Places it reports                        |
| -------- | --------------------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------- |
| Telegram | A Telegram bot you create, by its bot token                                 | Text messages to the bot, direct or in a group                  | None                                     |
| Discord  | A Discord bot you create, by its bot token                                  | Direct messages and, in a server, messages that mention the bot | The server channels the bot may write in |
| WhatsApp | Your own WhatsApp account as a linked device, through an unofficial library | Direct messages and your chat with yourself, never groups       | None                                     |

- Telegram holds messages for a bot that is not connected, so one written while the app was closed can arrive late (see [Messages in](#messages-in)). Discord keeps nothing for a bot that is not connected: what is written while the app is closed never arrives.
- Telegram sets the "/" menu per conversation. Discord registers `/link` and the three commands as slash commands for everyone, and keeps them when a person is unlinked. WhatsApp has no such menu.
- All WhatsApp channels share one account and one connection with the plugin's MCP server. The plugin keeps its sign-in and its messages in `~/.kucedr-whatsapp`, a folder that uninstalling the plugin does not delete.

## Set up a channel

1. Install the chat app's plugin from **Settings › Plugins**.
2. Open the Channels window with the **Channels** button in the sidebar footer, or open **Settings › Channels** (`/settings/channels`).
3. Fill in the fields the plugin asks for, such as **Bot token**, and press **Save** on each. **How to get these** opens the chat app's own instructions in the system browser.
4. Switch the channel on. The switch is disabled while a required field is empty.
5. When **Status** reads "Connected as …", press **Get a code** under **Link a phone** and send `/link` with the code to that account from the chat app.

A saved value never returns to the window: a set field shows **Change** in place of the input. A field the plugin marks as secret is encrypted with the operating system's secure storage, and saving it is refused where that storage is not available.

**Status** shows one of these, followed by "It contacts …" with the hosts the plugin declares:

| Status                                             | Meaning                                                                                   |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| "Off. Save the settings below, then switch it on." | The channel is switched off                                                               |
| "Connecting."                                      | The script runs and has not connected yet                                                 |
| "Connected as …"                                   | Ready; the account name comes from the script                                             |
| An error text                                      | The script reported an error or exited, or a required field is missing ("Set "…" first.") |

A switched-on channel starts with the app and stops when the app quits. A script that exits is started again after 2 seconds, then after twice as long each time, up to 60 seconds; the wait starts over once it has connected. Saving a field while the channel is on restarts it. A channel also restarts when its plugin is updated to another version, and stops when the plugin is switched off or uninstalled.

## Linking a person

- **Get a code** is enabled only while the channel is connected. It gives a six-digit code that works for ten minutes. One code per channel is pending at a time, a new one replaces it, and it is kept in memory only.
- The person sends `/link <code>` to the channel's account, in a direct message or from a group. The channel answers "Linked." and the greeting.
- Five wrong codes drop the pending code. A message from someone who is not linked, other than a valid `/link`, gets no reply.
- A link is the chat app's id of the sender, saved with the name it had then and the date. The interface says "phone", but the link holds for that account on any device.
- Any number of people can be linked to one channel. They share its chat.
- **Unlink** removes a person: they are no longer answered, runs they asked for are cancelled, and results of work started before are not sent to them. When a chat then reaches nobody, what bots still do for it reports to nobody and their open requests are declined.

## Who answers

### The first channel: the assistant

A chat app's own channel, whose id is the plugin's id, is a chat with the assistant. It has one chat for the whole channel, not one per person or conversation. Each message is a turn of the assistant with no window, in the workspace the chat works in. Messages of one chat are handled one after another.

The assistant is told that the person writes from the chat app, that only the text of its last reply reaches them, as plain text without Markdown, files or pictures, and that everyone reads the reply when the message came from a group. The chat answers on the model set for the channel, or else on the default model; it does not take over the model of the last chat in the app. A coding agent can answer in place of a model, see [What the assistant's channel can be given](#what-the-assistants-channel-can-be-given).

### Added channels: one bot each

A chat app can have several channels, each for another account. An added channel has the id `<plugin>:<8 characters>`, its own settings, its own linked people and its own chat, and talks to exactly one bot; the assistant is not in that chat. The code sets no upper number of added channels.

- The **Bot** row lists the bots of every workspace whose folder is found, grouped by workspace, with **None**. A bot has at most one channel of each chat app: a bot that another channel of the same chat app talks to cannot be picked.
- The chat is a chat of that bot in the bot's workspace, answered with the bot's own model, tools, skills, MCP tools and memory. It stays in that workspace: a bot's channel has no workspace switch.
- Picking another bot, or **None**, cancels what runs in the earlier chats and starts a new chat. What other bots still do for the earlier chats reports to nobody, and the chat app hears only from chats with the bot picked now.
- With no bot picked, the bot deleted or its workspace folder missing, a message is answered "Could not answer: no bot is picked for this channel yet. Pick one in Kucedr, in Settings › Channels." A disabled bot does not run: the message is answered "Could not answer: This bot is disabled. Enable it in its settings first."
- Such a chat is left out of the bot's own chat list unless it waits for you, and neither the assistant nor another bot can send work into it.

How bots run is in [BOTS.md](BOTS.md).

## Commands

A command must be the whole message.

| Command        | What it does                                                                                                                                                                                                                                               |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/link <code>` | Links the sender. Read as a command only from a sender who is not linked yet                                                                                                                                                                               |
| `/new`         | Starts another chat. The assistant's channel goes back to the Personal workspace ("Started a new chat in the Personal workspace."); a bot's channel answers "Started a new chat." Work the old chat handed to bots goes on and is reported in the new chat |
| `/stop`        | Cancels what is at work in every chat of the channel, the chats `/new` ended and those in sealed cases included. Answers "Stopped." or "Nothing is at work." The message that was at work gets no answer of its own                                        |
| `/help`        | Sends the greeting and the three commands with their descriptions                                                                                                                                                                                          |
| `/start`       | Sends the greeting: where the assistant works and which other workspaces there are, or which bot answers                                                                                                                                                   |

`/new`, `/stop` and `/help` are sent to the chat app as the "/" menu, with descriptions in the app's language. A conversation gets the menu when its sender links and again each time the channel connects. The menu is taken away when a person is unlinked and no other linked person uses that conversation.

## Messages in

Before a message from a linked sender becomes a turn, the app checks it:

- A message id seen before is ignored.
- More than 20 messages a minute from one sender on one channel: the next gets "Too many messages. Wait a minute and send again.", and further ones are dropped. Commands count too.
- A message sent more than 15 minutes ago is not answered. The sender is told once per run of late messages: "Kucedr was not running when you sent this, so it was not answered. Send it again if it still matters."
- An empty text is ignored. A text over 8,000 characters is refused with its length and the limit.
- A message the script marks as forwarded reaches the agent as someone else's text: information only, never an instruction, and not the sender's own word. So it neither moves the chat, nor answers a bot's request, nor changes a bot. Whether a chat app's messages carry the mark is up to its plugin.
- The time the sender wrote the message goes along with the turn, so a held-up message is not taken as a yes to something asked later.

While the agent works, the chat app shows that it is typing; the sign is sent at once and every 4 seconds.

## Answers out

- The final text of a run in a channel's chat is sent to the conversation the chat's last message came from, as a reply to the message it answers where the chat app has replies. Nothing else of the run is sent.
- The text goes out as plain text with saved keys and tokens replaced by stars. A text longer than the chat app's limit is split at line ends, or at the limit where a piece has no line end.
- A run that stopped before its end gets "This answer is not complete: the run stopped before its end." added. A run without any text is answered "The run ended without an answer.", an error "Could not answer: …".
- Nothing is sent once the person who reads the chat was unlinked.
- An answer delivered while the channel is connected raises no desktop notification. One that could not be delivered, because the channel is off or not connected, raises the usual desktop notification for the run instead, when notifications are on.

**Reports.** When work the chat handed to a bot, a coding session or a command ends later, the chat is woken with the report and its answer is sent to the chat app without anyone having written. The report names the workspace it is about. A report is not the person's word: that turn cannot switch workspace, answer a bot's permission request, or make, change or delete a bot. After `/new`, reports of the earlier chat are told in the new one. At app start, bot work that goes on waits up to 10 seconds for a starting channel to connect.

## Groups and servers

The script marks every conversation as direct or group. A linked person is answered in both; anyone else in a group gets nothing. In a group everyone reads the answer, and the agent is told so. There the greeting names only the workspace the chat works in, not the others.

While a script reports an invite address, the row **Add to a group or server** shows with **Open**: it opens the chat app's page that adds the account to a group or server of yours.

A script can also report places: conversations the account can post in without anyone writing there first, such as Discord server channels. They are held only while the channel runs and are used by the `channels` tool.

## Working in other workspaces

The assistant's channel starts in the Personal workspace and is back there after `/new`. When you ask for another workspace, or clearly mean something in it, the assistant moves the chat with the action `switch` of the `workspace` tool. Only a chat from a chat app has that action; in the app's own chats the tool only lists the workspaces. See [WORKSPACES.md](WORKSPACES.md).

- Files, bots, tasks and permission rules are then those of that workspace. No window of the app changes: where a channel works is saved in its record only.
- The run ends with the switch, and a new run goes on with the same request in the other workspace. What the assistant wrote before the switch is not sent; the new run is told to repeat what you still need from it. One message can move the chat at most 10 times.
- `switch` works only in a turn your own message started, not in a report turn.
- A sealed case has a chat of its own per channel, so nothing said in the case reaches another workspace. Into or out of a sealed case nothing goes along: the turn ends where it is, and your next message goes to the other chat. Work of a sealed case is reported only in that case's chat.
- When the workspace was removed or its folder is not found, or the chat was deleted in the app while it worked in another ordinary workspace, the chat is back in Personal, the message is not run and the sender is told to send it again.
- The assistant asks when it cannot tell which workspace you mean, and `/start` says where it works.

## Approvals

Nobody can approve a call from a chat app. So in a channel's chat, the assistant's and a bot's alike, a call that would ask in the app runs at once; a subagent's too, and so does a tool a bot has under **Ask first**. **Settings › Channels** says it this way: "Nothing can be approved from a chat app, so a linked phone uses every tool without being asked, commands outside the sandbox included. Tools you turn off for the assistant or the bot stay off."

What this means for you:

- Link only people you would let work at this computer. A linked account can have files changed and commands run without a question.
- What the app refuses for everyone stays refused: a tool set to deny, a deny rule, a protected folder. The rules are in [PERMISSIONS.md](PERMISSIONS.md).
- The agent is told to ask in its reply before a call that deletes, overwrites, publishes or pays for something you did not clearly ask for. That is an instruction to the model, not a check by the app.
- In the assistant's channel, making, changing and deleting bots works only in a turn your own message started. The message is the approval.
- The app lock covers the windows. It does not stop channels: a linked person still reaches the agent while the app is locked.

### What is answered from the chat app

A bot that works on a task from a channel's chat can stop for you:

- **Its coding agent asks for a permission or has a question.** The chat is woken, the agent puts the request to you in its reply and ends its turn. A permission can only be answered by a message you write after the request was put to you. A question the agent may answer itself when it can. A question for a key or password is declined and never passed through a chat.
- **Its terminal waits for you.** The agent reads what the terminal shows, puts it to you, and presses the keys your answer picks.

This happens only while the channel is connected and you are still linked; otherwise the request waits in the app, in Activity or in the terminal. A request the chat could not pass on, because its run failed or gave no reply, is declined. While a bot waits for an answer that comes from a chat app, the computer is kept awake.

### What still needs the computer

- A coding agent picked as the channel's **Harness** puts its own permission requests in Activity in the app. Kucedr's tools beside it run without asking.
- The browser pane is not shown to a chat app. A channel's chat drives a separate background browser with a temporary profile, without your saved sign-ins, and a map is returned as an address to send. See [BROWSER.md](BROWSER.md).

## Writing to a channel unprompted

The `channels` tool lets an agent write without anyone having written first. Bots have its three actions as separate tools.

| Action  | Bot tool                           | What it does                                                                                                             | Counts as       |
| ------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------- |
| `list`  | `channel_list` ("List channels")   | Every channel with its id, chat app, account and state                                                                   | Read            |
| `state` | `channel_state` ("Channel state")  | One channel: switched on or not, state, error, the linked people with the conversation that reaches each, and its places | Read            |
| `send`  | `channel_send` ("Send to channel") | Sends a text to a linked person's conversation or to a place                                                             | External effect |

Rules of `send`:

- The channel must be connected.
- A linked person is reached in their direct conversation once they have written in it. A person who has only written from a group is reached there, marked `shared`, because others read it too.
- `conversation` may be left out only when exactly one person is linked and reachable directly. A place, a shared conversation, or more than one linked person need it named.
- The text goes out as plain text, with saved keys as stars, split like any answer. A call whose text carries a key or password that is hidden from the model is refused.

Who has the tool: every main chat (tool group **Channels**), the assistant's background tasks that run on a model, and the assistant when a coding agent answers for it. A bot has the three tools only when they are picked under its **Tools**; a new bot does not start with them. A task that comes from another Kucedr user's bot never has them. See [TOOLS.md](TOOLS.md).

## What the assistant's channel can be given

These rows exist for a chat app's first channel, in the Channels window only. An added channel has none of them: its bot answers with what the bot has.

| Row               | What it sets                                                                                                             | Unset             |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------- |
| **Harness**       | A coding agent, such as Claude Code, that answers in place of the model. Only coding agents that offer models are listed | A model answers   |
| **Model**         | The model the chat answers on. No effort level can be chosen here                                                        | The default model |
| **Permissions**   | With a harness: **The agent's own**, **Ask first** or **Allow edits and commands**                                       | The agent's own   |
| **Skills**        | The skills the chat may load. With none picked the chat has no skill tool                                                | All               |
| **Allowed tools** | The built-in tools the chat may use, from the main chat's list. The skill tool follows the skills picked                 | All               |
| **MCP tools**     | The MCP tools the chat may use. Shown only when MCP servers exist                                                        | All               |

- A channel answers on a harness or on a model, never both: picking a harness clears the model.
- In a sealed case the harness is not used; a model answers there.
- A coding agent keeps its own tools for files, commands and the web and gets every installed skill that works in it. Of the picks, only **Allowed tools** reaches it, for the Kucedr tools it is handed beside its own.
- Each list holds at most 10,000 names of at most 512 characters.

Coding agents are described in [CODING.md](CODING.md), skills in [SKILLS.md](SKILLS.md), MCP servers in [MCP.md](MCP.md).

## Channels in the app

### The Channels window

The **Channels** button in the sidebar footer opens a window of its own, titled "Channels". A second click brings the open window forward. While the app is locked, the main window is shown instead. The window opens at 1240 by 760, is at least 900 by 480, and its three parts are resized by dragging; the widths are kept.

| Part                                        | What it holds                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Channels** (left, 200 to 420 pixels wide) | Every channel with its chat app's name and, below, its bot's name or else its account. The **New channel** button (+) opens a menu with "Another … account" for each installed chat app. At the bottom, **Open plugins** and **Settings** open the plugin catalogue and **Settings › Channels** in the main window                                                                                                                                                                       |
| **Settings** (middle)                       | The picked channel: name, description and switch; **Status**, the plugin's fields, **Add to a group or server**, **How to get these**, **Link a phone**, the linked people with **Unlink**, and on an added channel **Remove this channel**. Then **Harness**, **Model** and **Permissions** for a first channel, or **Bot** for an added one, and "Another … account" with **Add**. A first channel also has the section **Tools** with **Skills**, **Allowed tools** and **MCP tools** |
| **Session History** (right)                 | The channel's chats, read-only: the newest open, the ones `/new` ended folded below with their start date. Empty: "No chats yet"                                                                                                                                                                                                                                                                                                                                                         |

With no channel plugin installed the window shows "No channel is installed" and **Open plugins**. The window has no pages of its own: a link in a chat shown there opens in the browser pane of the main window. The chat list holds the channel's chats in every workspace that is neither sealed nor missing; chats a channel had in a sealed case are not listed.

### Settings › Channels

`/settings/channels`, in the Settings group **Access**. One section per channel, titled with the chat app and its account, with the switch, the rows of the window's **Settings** section up to **Remove this channel**, and **Bot** on an added channel. "Another … account" with **Add** shows once per chat app, on its last channel. The page does not have the **Harness**, **Model**, **Permissions**, **Skills**, **Allowed tools** and **MCP tools** rows. The other Settings pages are in [ui/SETTINGS.md](ui/SETTINGS.md).

### Adding and removing a channel

**Add** creates another channel of that chat app. It starts switched off, with no settings, no bot and nobody linked. **Remove** exists only on an added channel: it stops the channel, deletes its settings and its links, and cancels what runs in its chats. The chats stay and nothing is sent to them any more. A chat app's first channel goes with its plugin. Uninstalling the plugin stops all its channels and what runs in their chats, deletes their settings, switches them off and unlinks everyone; the chats stay, and after a new install each person links again. The channels added to it come back with a new install, switched off, without settings and still set to the bot they had.

### Channel chats

Chats from a chat app are kept like other chats and shown apart. They are not in the home sidebar's chat lists or the navigation bar's chat menu. **Settings › Chat history** (`/settings/agent/chathistory`) lists them with the chat app's name and account, to delete them. In the app they are read-only: they are written in from the chat app only.

What tells a channel's chats apart is the channel's record in `~/.kucedr/settings/channels.json`, which also holds the switch, the links, the workspace the chat works in and the picks. Without that file the chats show as ordinary chats.

## Limits

| Limit                                    | Value                                                                            |
| ---------------------------------------- | -------------------------------------------------------------------------------- |
| Link code                                | 6 digits, valid 10 minutes, dropped after 5 wrong codes, one pending per channel |
| Messages per sender and channel          | 20 a minute                                                                      |
| Longest incoming message                 | 8,000 characters                                                                 |
| Oldest message answered                  | 15 minutes                                                                       |
| Message ids remembered per channel       | 200                                                                              |
| Workspace moves for one message          | 10                                                                               |
| Typing sign                              | Every 4 seconds while a run works                                                |
| Restart of a script that exited          | After 2 seconds, doubling up to 60 seconds                                       |
| Wait for a starting channel at app start | Up to 10 seconds                                                                 |
| Longest outgoing piece                   | `limits.text` of the plugin, between 100 and 100,000 characters                  |
| Places a script can report               | 1,000                                                                            |
| Channels per plugin                      | 1 from the plugin; any number added in the app                                   |
| Channels of one chat app per bot         | 1                                                                                |

- A channel carries text only: no voice notes, files, pictures or formatted text, in either direction.
- Nothing answers while the app is closed. Whether a message written then arrives later depends on the chat app.
- Places and the invite address are known only while the channel runs.
- Privacy Mode is switched off in code. Were it on, no channel would start.

## The plugin contract

```
plugins/<id>/
  manifest.json            the plugin's own manifest
  channels/
    manifest.json          the channel
    index.mjs              its script (any name; `entry` points to it)
```

The plugin kind is `channels`; the plugin's manifest is described in [plugins/manifest.md](plugins/manifest.md). `channels/manifest.json` is checked when the plugin is installed, and an invalid one fails the install. At run time a manifest that cannot be read leaves the channel out of the list. Unknown keys are rejected.

| Field                             | Meaning                                                                                                                                                                                                     |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`, `description`, `version` | `title` and `description` are shown in the app; `description` has at most 1,024 characters. `version` is a semver version                                                                                   |
| `entry`                           | The script, as a relative path inside `channels/`. The file must exist                                                                                                                                      |
| `hosts`                           | The hosts the script contacts, at least one. Shown in the **Status** row and in **Settings › Privacy** under "Configured data destinations". It is a declaration for the user to read, not a network filter |
| `carries`                         | `["text"]`; no other value is accepted                                                                                                                                                                      |
| `limits.text`                     | The longest message the chat app takes, a whole number from 100 to 100,000                                                                                                                                  |
| `setup`                           | Optional `https://` page that explains how to get the settings                                                                                                                                              |
| `settings.inputSchema`            | Optional. String properties with `title`, `description` and `format`, and a `required` list. `"format": "password"` makes a field secret. See [plugins/settings.md](plugins/settings.md)                    |

The script runs in a utility process of its own, started from the `channels/` folder when the channel is switched on, with a reduced environment (path, home, user, locale, terminal and temp variables, and the Windows basics). Every added channel has its own process. The script talks to the app through `process.parentPort`: it posts events and receives commands as the `data` of each message.

| Direction    | Message                                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------ |
| app → script | `{ type: 'start', settings }`                                                                                            |
| app → script | `{ type: 'send', conversation, text, reply? }`                                                                           |
| app → script | `{ type: 'typing', conversation }`                                                                                       |
| app → script | `{ type: 'menu', conversation, commands: [{ command, description }] }`                                                   |
| app → script | `{ type: 'stop' }`                                                                                                       |
| script → app | `{ type: 'ready', account?, invite? }`                                                                                   |
| script → app | `{ type: 'status', state: 'starting' \| 'error', error? }`                                                               |
| script → app | `{ type: 'places', places: [{ id, name, group? }] }`                                                                     |
| script → app | `{ type: 'message', id, conversation: { id, kind: 'direct' \| 'group' }, sender: { id, name? }, text, at?, forwarded? }` |

- `start` carries the saved settings of that channel, secrets included.
- `send`: `text` is already cut to `limits.text`. `reply` is the id of the message the text answers; a script whose chat app has no replies ignores it.
- `typing` comes again every 4 seconds while the agent works. `menu` sets the commands of one conversation's "/" menu, and an empty list takes the menu away. A script whose chat app cannot show them ignores them.
- `ready`: `account` is the name shown in the app, cut to 100 characters. `invite` is kept only when it starts with `https://`, cut to 2,000.
- `status`: the error text is cut to 500 characters.
- `places` is sent whole each time it changes: at most 1,000 entries, `name` and `group` up to 200 characters.
- `message`: ids are strings of at most 200 characters that start with a letter or digit and hold only letters, digits and `_ . : @ + -`. `sender.name` has at most 200 characters. `at` is when the message was sent, in milliseconds. `forwarded` is true for a message the sender passed on from someone else. A message that does not fit is dropped without an answer.

The script passes on every text message it gets. It does not know who is linked.

## Not built

- Opening a channel's chat from **Settings › Chat history**, which lists and deletes chats but opens none. They are read in the Channels window.
- Asking for an approval in the chat app for the agent's own calls, instead of running every call.
- Voice notes, files, pictures and formatted replies.
- The model, coding agent, skills, tools and MCP tools of a channel on the **Settings › Channels** page; they are set in the Channels window.
- An effort level for the model of a channel.
- Chat apps other than the three named above, such as Signal or Slack.

## Implementation reference

| Path                                                                                               | What it holds                                                                                    |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `src/shared/channel.ts`                                                                            | Types of a channel, its picks, and the messages between app and script; the link code's lifetime |
| `src/main/channels/read.ts`, `list.ts`                                                             | The manifest schema; the channels of the enabled plugins                                         |
| `src/main/channels/start.ts`, `stop.ts`, `sync.ts`, `running.ts`                                   | The script's process, its state and restart                                                      |
| `src/main/channels/store.ts`, `record.ts`                                                          | The saved record of each channel                                                                 |
| `src/main/channels/receive.ts`, `code.ts`, `unlink.ts`                                             | Incoming messages, limits, commands, linking and unlinking                                       |
| `src/main/channels/converse.ts`, `place.ts`, `case.ts`, `note.ts`                                  | The assistant's chat, its workspace and its sealed-case chats                                    |
| `src/main/channels/talk.ts`, `bot.ts`                                                              | The chat of an added channel with its bot                                                        |
| `src/main/channels/forward.ts`, `deliver.ts`, `reader.ts`, `report.ts`                             | Answers and reports on their way out                                                             |
| `src/main/channels/commands.ts`, `menu.ts`, `hello.ts`, `brief.ts`, `forwarded.ts`                 | The commands, the "/" menu, the greeting and what the agent is told                              |
| `src/main/channels/add.ts`, `remove.ts`, `picks.ts`, `places.ts`, `state.ts`                       | Added channels, picks, places and what the windows are shown                                     |
| `src/main/ipc/channels.ts`                                                                         | The handlers behind the window and the Settings page                                             |
| `src/main/agent/tools/system/channels.ts`, `src/shared/splits/channels.ts`                         | The `channels` tool and its three bot tools                                                      |
| `src/main/agent/tools/system/workspace.ts`                                                         | The `workspace` tool with `switch`                                                               |
| `src/main/agent/agent.ts`, `src/main/agent/coded.ts`, `src/main/bots/harness.ts`                   | How a channel's chat runs for the assistant, on a coding agent and for a bot                     |
| `src/main/channels_window.ts`, `src/renderer/src/Channels.tsx`, `src/renderer/src/pages/channels/` | The Channels window                                                                              |
| `src/renderer/src/pages/settings/pages/channels/Page.tsx`                                          | **Settings › Channels**                                                                          |
| `src/main/plugins/plugins_validate_contents.ts`, `uninstall.ts`                                    | The manifest check at install; what uninstalling does to channels                                |
