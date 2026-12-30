# Home UI

Home is the main view of Kucedr, on `/home`. It holds the chats and bots of the workspace, the
composer, dictation, realtime voice, streamed replies, tool activity, permission requests, and
generated media. The browser pane opens next to the chat, and the terminal in its place.

See [Start Page Flow](START.md) for the setup that comes before Home.

## Flow at a glance

```text
Open /home
  -> restore the selected session ID
  -> load its transcript and active-run snapshot
  -> empty chat: show the greeting and the composer
  -> existing chat: show messages, tools, approvals, and media
  -> compose
       -> text or files: Send
       -> Dictate: speech becomes text in the composer
       -> Voice: talk to a realtime model
  -> stream the reply and tool activity
       -> permission or input required: respond inline
       -> Enter while a reply runs: queue a follow-up
       -> Stop: cancel the active run
       -> complete or error: settle the reply and refresh history
```

## Layout and navigation

Home is a split layout with a sidebar and the chat. Each side has a header of its own.

- The sidebar header has **Toggle Sidebar**, **Search**, **Go back**, and **Go forward**. Search opens
  the [command menu](SETTINGS.md#command-menu). [Settings](SETTINGS.md) is in the sidebar footer.
- The title bar of the chat shows **Chat**, or the name of the bot, and the title of the chat. While
  the sidebar is closed, **Chat** opens a list of the chats. On the right are **Privacy**, with the main
  privacy switches, and **Activity**, with the coding agents, scripts, and background tasks that run,
  what waits for an answer, and what tasks and bots finished. Outside macOS the title bar also has the
  application menu and the window controls.
- In a window of 1000 pixels or more, the sidebar collapses to a rail of icons and can be resized by
  pointer or with the arrow keys. `Cmd/Ctrl+B` toggles it. Its width and state are kept in local
  storage. In a narrower window the sidebar opens as a sheet from the left.
- The chat is a centered, scrollable column with the composer at the bottom. **Scroll to latest**
  appears when the user is away from the newest message. A chat with two or more turns has an outline
  at its left edge, which **Chat outline** in Settings → General turns off.
- The browser pane opens on the right with its first tab. It can be hidden and brought back with
  **Show browser**, or moved into a window of its own from its toolbar. In a window narrower than 1000
  pixels it covers the chat. See
  [Browser control](../BROWSER_CONTROL.md) and [Browser restore](../BROWSER_RESTORE.md).
- `` Ctrl+` `` opens and closes the terminal of the workspace in the place of the chat. Its shells run on
  while it is closed. See [Terminal](../TERMINAL.md).
- A chat that names files or links has a sidebar at its right, which a button in the title bar shows and
  hides. It lists the coding-agent sessions the chat started under **Coding**, and the workspace files,
  the Library files, and the links it names. A file opens in an editor beside the chat, a link in the
  browser. While the browser covers the chat, **Sources** in the title bar lists the same files and links.
- In a chat with a bot, the files and links show when the pointer is at the right side of the chat, and
  **Coding** is a button at the top right.

## Empty chat

A chat with no messages and no active run shows:

- **Good morning**, **Good afternoon**, or **Good evening**;
- **Ask anything, or set things up first.**;
- the buttons **Settings**, **New bot**, and **Plugins**.

The chat of a bot shows its avatar. The greeting disappears with the first message and while Voice is
open. The internal welcome message never appears in the transcript.

An empty chat that is not a bot's also has the **Anonymous mode** toggle. An anonymous chat uses no
memory and no profile, and it is erased with its browser tabs when the app restarts. In a workspace
other than Personal the chat itself stays until it is deleted.

## Prompt composer

The placeholder is **Ask anything** in an empty chat, **Send follow-up** while a reply runs, and
**Reply** otherwise. Attachments appear in a tray above the input. Below the input are:

- **Add attachment** and the microphone menu, with the input device and the dictation language;
- the model of the chat with its effort levels, or the coding agent that answers. One list has the models
  of every provider with a search, and those marked as favorites first; a Model / Harness switch in it
  changes to the coding agents;
- the folder the chat works in, and its git branch, which can be switched there or opened in a worktree;
- the share of the context window in use, for a chat on a model.

**Voice** and **Dictate** are at the end of the input. **Send** joins them when there is text or a file.

### Text and keyboard behavior

- Unmodified Enter submits except inside lists and code blocks, where it keeps its editing behavior.
- Shift, Alt, Meta, or Control with Enter keeps the editor behavior and does not submit.
- Files that are dropped or pasted into the composer are attached. So are files dragged from the
  Library.
- The Up and Down keys in an empty composer go through the earlier messages of the chat.
- `Cmd/Ctrl+/` returns to the chat and focuses the composer.
- `Cmd/Ctrl+N` creates a UUID-backed chat and focuses the composer.
- Unsent text is a draft of its chat and comes back with it.

### Commands and mentions

- `/` opens a menu with bots, skills, task commands, apps, the browser, the terminal, settings, themes,
  and files. In the chat of a coding agent it lists the commands of that agent in place of skills and
  task commands.
- `/task_list`, `/create_task`, and `/delete_task` expand into agent instructions before sending.
- `@` lists the bots and the folders of the workspace.
- The skills a chat uses appear above the composer, where each can be removed.

## Attachments

**Add attachment** takes files **From Library** or **From computer**. The tray shows the name, type,
size, and removal action of each queued file, with previews for images. Queued files are saved with
the draft of the session and restored when the user returns to it. Sending clears the tray.

The picker follows the model or coding agent of the chat. It is disabled for a model that takes no
files, and a file of another type or over the size or count limit is refused with a message above the
composer. Files are checked again before they are sent, because the model may have changed. Files
cannot be added to a follow-up.

Submitted attachments appear with the user message and are restored from stored conversation content.

## Sending, streaming, and stopping

Text, attachments, or both can be submitted.

When submission begins, Home clears the input and the attachment tray, adds the user turn and a
thinking assistant turn, and applies streamed response events to that assistant turn. The initial
`home` session alias migrates to the persistent session ID returned when the run starts.

While a reply runs, the primary action is **Stop generation**. Stop cancels the exact active run,
ignores late output, clears pending approvals or questions, and settles unfinished tool activity.
Agent failures leave the assistant turn in an Error state.

A message sent while a reply runs becomes a follow-up. It waits as a badge above the composer until the
running agent takes it up or the reply ends. Stop and a failure put the queued text back in the
composer. See [Agent follow-up messages](../AGENT_FOLLOW_UP.md).

A failed reply offers **Retry**. When the provider key is missing or refused, a card asks for the key
or for a new sign-in and then sends the message again. A reply that was cut off, at the output limit or
because the connection ended, offers **Continue**. A run that reaches a budget from Settings → Chat pauses, and the user stops it or
lets it go on for one model call.

## Messages and generated media

### User messages

- Render non-empty user content in a right-aligned Markdown bubble.
- Provide Copy and inline Edit actions.
- Saving an edit sends the message again and drops the turns after it.
- Editing is disabled while a reply runs, while the user dictates, and in read-only chats.
- Show submitted attachments alongside the user message, including after transcript restoration.

### Assistant messages

- Stream Markdown, headings, lists, tables, blockquotes, links, inline code, and highlighted code.
- Open web links in the app's browser, and other links, such as mail addresses, outside the
  application. A remote image is shown as a link.
- Show **Copy message**, **Read message aloud**, and **Reply** when message text exists. Reply quotes
  the message in the composer.
- **Regenerate** asks first when it would discard later messages. Files that the discarded replies
  changed are not restored.
- **Good response** and **Bad response** rate a reply. **Performance** shows its model, times, tokens,
  and cost.
- Badges mark values that the current settings hide from the model and tool calls that ran under an
  earlier permission.
- Render generated images, audio, and video inline. Local media context menus expose their supported
  open, reveal, copy, or save actions.
- A bot's reply shows the bot, the text, Copy, Reply, and the time. When it has steps, its header opens
  them and the other actions.
- In a sealed case, a list below the reply shows its claims, each with its captures or **Unverified**.

## Tool activity and inline decisions

The steps of a reply appear before its text. While it runs, a bar shows the current activity, the
number of steps, and the time. A finished reply has one line, such as **Finished in 12s · 3 steps**,
which opens the list of steps.

Each step shows whether it runs, is completed, or failed, and how long it took. It opens to its input,
output, error, and tool-call identity.

When a tool needs approval, the permission card names the action, the reason, the target paths or
sites, and the command. A long command has to be shown in full before it can be allowed. The card
always has **Deny**. Depending on the request it adds **Allow for 1 hour**, **Trust this location** or
**Allow always**, and **Allow once**. A stale or failed response shows an inline error and re-enables
the actions.

When the agent asks questions, Home shows them one at a time. An option answers the question and opens
the next one, and **Other** takes text. **Back** returns to the question before. The last answer
submits all of them. Answered and interrupted questions stay in the transcript as a summary.

## Sidebar and sessions

From top to bottom the sidebar has the workspace switcher, **Library**, **New Chat** with the
**Workspace** button, the chats, **Background tasks**, **Terminal sessions**, and the bots. The footer has
the account menu, Settings, **Channels**, and the usage of the Kucedr account.

- Switch, create, and edit workspaces, or open one in its own window. See
  [Multiple workspaces](../WORKSPACES.md).
- Persist the selected session ID in local storage.
- Refresh the list when a session, message, or run changes.
- Show loading skeletons, empty-history copy, or a load error with **Refresh**.
- While the legacy `home` alias is selected, treat the newest stored session as active.
- Distinguish queued, running, or cancelling sessions with a shimmering title.
- Create and select a UUID immediately when the user starts a new chat.
- Restore the selected session's stored transcript and active-run snapshot.
- Offer Rename, Clear, Compact, Open location, and export as Markdown, HTML, or PDF from a session's
  context menu. A chat that a coding agent answers has no Compact.
- Pin chats to the top, archive them, and sort them into user-made categories (drag and drop or
  the menu); several chats can be selected at once. "Move to workspace" moves chats to another
  workspace.
- Rename inline, save on blur or Enter, and cancel on Escape. A failed rename shows an error.
- After deleting the selected session, create a fresh UUID-backed chat.

Delete and Archive act at once and can be undone for six seconds. Clear, Compact, and
**Delete all chats** ask first. Failures appear inline in the sidebar.

### Background tasks

The section lists the tasks of the workspace, and its + makes a new one. A task opens on a page of its
own: its state, **Run now** or **Stop**, the chats of its runs, and its settings, which save as they
change. A task that the assistant made or changed waits there for **Approve**. See
[Background tasks](../FEATURES.md#background-tasks).

### Bots

A bot is an agent with its own prompt, model, tools, and chats. The **Bots** section lists the bots of
the workspace and shows which one works, needs the user, or failed its last run. Selecting a bot opens
its chat.

In a window of 1000 pixels or more, a panel to the right of that chat shows what waits for the user, the
chats of the bot, its background tasks, and its settings. **Enabled** there switches the bot off, and a
background task that starts by itself can be paused from its menu.

The + of the chats starts a new one on the bot's model or on a coding agent that is signed in. The model
list of a bot's chat has a Model / Harness switch: a coding agent picked there answers in that chat in
place of the bot's model, and its switches (Auto, Plan, Goal and the like) show beside the list. A chat can
also be a terminal, and then the program of a coding agent takes the place of the chat. Chats for background
work are read-only and have no composer.

## Voice input and playback

### Dictation

**Dictate** follows the selected speech-to-text model:

- a streaming model uses live dictation and inserts partial and final transcript text at the cursor;
- a batch-only model records locally and transcribes after confirmation;
- without a model the action is disabled and says **Choose a speech-to-text provider and model in
  Settings.**

A bot with a transcription model of its own uses that one in its chat.

The dictation panel shows its state (Connecting…, Listening, Finishing…, or Recording and Transcribing…
for batch models), a recording indicator, the waveform, the elapsed time, **Cancel**, and **Confirm**.
Cancel (or Escape) discards the dictation. Confirm keeps the transcript at the cursor and returns to
the chat. `Cmd/Ctrl+Shift+D` starts dictation and confirms it; it also confirms itself after about 2.5
seconds of silence, and cancels if nothing is heard for 10 seconds. **Reply**, a shortcut, and opening
another chat or page end it as Confirm does, and what was said goes to the prompt of the chat it was
said in. Capture respects both Kucedr's microphone setting and system permission.

### Realtime Voice

**Voice** checks the microphone permission, then opens a panel in place of the composer and starts
capture, playback, and a realtime session with the context of the selected chat. Speech captured while
the session is still connecting is kept, up to about two seconds, and sent as soon as the session is
ready.

The panel shows an orb that follows the audio, the state in words, the elapsed time, a microphone
button that mutes and unmutes, **Continue as text**, and **End**. Permission cards and errors appear
above it. Continue as text ends the session and keeps the conversation as a chat.

Voice runs on realtime models only and never configures a separate transcription model. User speech
becomes a user message only when the model returns its transcript itself, which the `live`, `bidi`, and
`agent` [protocols](../PROVIDERS.md#realtime-voice) do. Sessions on the `realtime` protocols keep the
assistant side only, and the provider starts each reply when the user stops speaking. Voice has no
tools backed by another model, so no image, video, or sound generation and no knowledge search, and it
does not control the computer. A model on the `live` protocol has no tools at all.

Assistant transcripts, tool calls, and permission requests use the same conversation components as text
chat. New user speech stops the current playback, so the user can interrupt. Ending the panel, switching
sessions, or leaving Home stops the session and releases audio resources.

### Read aloud

**Read message aloud** converts assistant Markdown to plain text, replaces the values hidden
from the model with their kind and number ("email 1"), synthesizes it with the selected
text-to-speech model, and plays it. While playback is being prepared or played, the action is disabled;
synthesis errors show on the action.

## Loading and error states

- Hide the greeting while the selected session snapshot is loading.
- Show **Could not load this chat** with **Try again** when the snapshot cannot be read.
- Show skeleton rows in the sidebar while history is loading and a retry action when the session list
  fails.
- Show submitted attachments with user turns and restore queued session drafts when revisiting them.
- Show tool, permission, and question errors in their related inline components.
- Show a notice above the composer while the computer is offline.
- Show voice errors above the voice panel and dictation errors above the composer. Configuration
  failures of Voice link to its settings, and microphone failures of dictation link to Microphone
  settings.
- Let the route error boundary handle a Home rendering failure.

## Implementation reference

- [Home page](../../src/renderer/src/pages/home/Page.tsx)
- [Session sidebar](../../src/renderer/src/pages/home/Sidebar.tsx)
- [Prompt editor](../../src/renderer/src/components/prompt-editor.tsx)
- [Slash menu](../../src/renderer/src/components/prompt-slash.tsx)
- [Agent interaction hook](../../src/renderer/src/pages/home/hooks/useHomeAgent.ts)
- [Attachment handling](../../src/renderer/src/pages/home/attachments/)
- [Assistant messages](../../src/renderer/src/pages/home/components/AssistantMessage.tsx)
- [User messages](../../src/renderer/src/pages/home/components/UserMessage.tsx)
- [Tool permission cards](../../src/renderer/src/pages/home/components/ToolPermissionCard.tsx)
- [Question cards](../../src/renderer/src/pages/home/components/UserInputCard.tsx)
- [Bots](../../src/renderer/src/pages/home/bots/)
- [Voice panel](../../src/renderer/src/pages/home/Voice.tsx)
- [Realtime voice](../../src/renderer/src/pages/home/hooks/useRealtimeVoice.ts)
- [Home sidebar tests](../../tests/unit/renderer/home-sidebar.test.tsx)
- [Attachment tests](../../tests/unit/renderer/home-attachments.test.tsx)
- [Cancellation tests](../../tests/unit/renderer/home-agent-cancel.test.tsx)
- [Realtime voice tests](../../tests/unit/renderer/realtime-voice.test.tsx)
