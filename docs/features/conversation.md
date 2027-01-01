# Conversation

This part covers the chat: first-run setup, the prompt and what can be sent with it, the model picker, voice, how replies are drawn, the chat list, and chats that a coding agent answers. One page, Home, holds the chat, its sidebars, the browser pane, the terminal, the Library and opened apps. The chat column sits in the middle and panels open to its right.

| Route                        | What Home shows                             |
| ---------------------------- | ------------------------------------------- |
| `/home`                      | A chat with the main assistant              |
| `/bots/:botId/:sessionId`    | A chat with a bot                           |
| `/tasks/:taskId?/:sessionId?` | A background task and the chats of its runs |
| `/channels/:channelId`       | The chats of one channel of a chat app      |
| `/library`                   | The Library, in place of the chat column    |

- The chat column is at most 56 rem wide unless **Full width chat** is on. Beside the browser pane the chat keeps at least 600 px; the browser pane starts at 45% of the width and is at least 320 px wide.
- In a window narrower than 1000 px the browser covers the chat, the right sidebars are not shown, and a **Sources** button appears in the navigation bar.
- For developers: the chat's calls to the main process are registered in `src/main/ipc/agent.ts` and reach app windows as `window.agent`.

## First-run setup

Guide: [First-run setup](../ui/START.md)

The first launch opens a setup window: a welcome screen, then **Account**, **Plugins**, **Model**, **Chat** and **Permissions**. Account sign-in is optional and can be skipped. When a chat provider and model are already set up, Kucedr opens Home instead.

- **Start window.** A fixed window of 880 × 680 px that cannot be resized, maximized or made full screen. Setup counts as complete when a chat provider and a chat model are saved; nothing else is checked.
- **Welcome screen.** One button, **Get started**. The press is remembered only until the app closes, so an unfinished setup starts at the welcome screen again.
- **Navigation.** Five dots at the top show the steps; a screen reader also hears the step's name and "n of 5". The account step has **Skip** at the bottom; the other steps have **Back** and **Continue**, **Back** on **Plugins** goes back to the account step or the welcome screen, the last step ends with **Finish**, and errors show in a banner above the buttons. Links on the page open in the system browser.

| Step            | Title on the page     | What it needs before **Continue**                                                                                |
| --------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Account**     | **Sign in to Kucedr** | Nothing. Sign in, create an account, or press **Skip**.                                                          |
| **Plugins**     | **Install plugins**   | At least one enabled plugin that provides chat models.                                                           |
| **Model**       | **Connect a model**   | A saved API key or sign-in for a chat model provider, or a local provider without a key that lists a chat model. |
| **Chat**        | **Set up your chat**  | A chosen chat model.                                                                                             |
| **Permissions** | **Check permissions** | Nothing. Every row is optional.                                                                                  |

- **Account.** Sign in or sign up with email and password or with Google; a new or reset password needs at least 8 characters. **Skip** keeps the app fully usable on the device and is remembered; the account can be added later under **Settings › Account**. When the account services are not available the step says "Kucedr account services are unavailable" and the app stays usable on the device. Signing out later does not bring the start page back.
- **Plugins.** Model providers exist only as plugins, so this step lists the plugin catalogue with chat model plugins first (badge **Chat**) and installs, updates, enables or removes them. Without a connection the list shows "Could not load plugins. Check your connection and try again."
- **Model.** The same provider cards as in Settings: a key field (**Paste API key**), **Sign in with EU Login** or **Sign in to Kucedr** where a provider uses a sign-in, and the state **Configured**, **No API key needed** or **Not configured**. The custom provider card is not shown here. How keys are kept is described in [Providers](../PROVIDERS.md) and [Privacy](../PRIVACY.md).
- **Chat.** Only the chat model is chosen here; voice, transcription, image, music and video models are chosen later in Settings. The section **Coding agents for bots** appears only when a plugin provides a coding agent, and an agent is started to check its sign-in only when **Check** is pressed.
- **Permissions.** macOS lists Microphone, Camera, Notifications, Local Network (only when the app asks for it) and Screen Recording; Windows lists Microphone and Camera; Linux has no rows. A row shows **Allowed** or **Blocked** and offers **Allow…** or **Open System Settings** / **Open Windows Settings**; on macOS, **Reopen Kucedr** restarts the app after a permission was allowed in System Settings. Windows and Linux also show the **Command sandbox** panel. **Finish** checks the provider and model once more and opens the main window.
- The flow has no step that restores a backup. Restore is under **Settings › Cloud**.

## Chat input

Guide: [Home](../ui/HOME.md)

- **Empty chat.** A chat without messages shows the logo or the bot's avatar, a greeting by time of day (**Good morning** before 12:00, **Good afternoon** before 18:00, then **Good evening**) and three buttons: **Settings**, **New bot** and **Plugins**.
- **Prompt editor.** A multiline TipTap editor that sends Markdown and grows to 360 px. Its placeholder is **Ask anything** in an empty chat, **Reply** in an existing one and **Send follow-up** while a reply runs. Pasted text goes in as plain text, and a message is sent as it was typed, without the escape characters the editor adds for Markdown.
- **Enter and Shift+Enter.** Enter sends, once per key press; inside a list item or a code block it keeps its editing role. Shift+Enter makes a new line.
- **Send and stop.** **Send message** is disabled while the prompt is empty and no file is attached. While a reply runs, **Stop generation** is shown, and the send button appears beside it only when the prompt has text. A stopped reply reads "Cancelled."
- **Which model answers.** The pick made in this chat, else the chat's saved model, else the default provider and model.
- **Follow-up queue.** Text sent while a reply runs is queued for the running reply and shows as a removable badge over the prompt (**Queued follow-ups**). Follow-ups still queued when the run ends are sent as one message; when the run is stopped or fails they are put back into the prompt. See [Agent runtime](../AGENT.md) for how a run takes them.
- **Prompt history.** In an empty prompt, ArrowUp and ArrowDown step through the messages already sent in this chat.
- **Drafts.** Unsent text is kept per chat and comes back when the chat is opened again, with its attached files. It is saved 400 ms after typing stops; each workspace keeps at most 20 drafts and 1,000,000 characters in total, for 30 days. The draft of an anonymous chat is held in memory only.
- **Reply to a message.** **Reply** under a reply quotes it above the prompt (**Replying to …**), and the next message is sent as an answer to it. **Cancel reply** removes the quote.
- **Lines over the prompt.** An offline notice ("You're offline. Local models still work; cloud models, web search and connected services need a connection."), which does not block sending, and a count of background commands and tasks started from this chat that still run.
- **Where the prompt is hidden.** Read-only chats, terminal chats, task and channel pages, and a chat that is still opening have no prompt. A voice conversation replaces it with the voice bar.
- **Sounds.** With **Sound feedback** on (**Settings › General**, off by default), sending, the start of a reply, each tool call and the end of a reply play short sounds.

| Shortcut                                  | macOS | Windows and Linux |
| ----------------------------------------- | ----- | ----------------- |
| **Start a new chat**                      | ⌘N    | Ctrl+N            |
| **Focus chat composer**                   | ⌘/    | Ctrl+/            |
| **Start or stop dictation**               | ⌘⇧D   | Ctrl+Shift+D      |
| **Open chat history** (the Settings page) | ⌘D    | Ctrl+D            |
| **Open command menu**                     | ⌘F    | Ctrl+F            |
| Show or hide the terminal on Home         | ⌃\`   | Ctrl+\`           |

- From another page, the new chat, focus and dictation shortcuts first go to `/home`. While the keyboard is in a browser page, ⌘F / Ctrl+F and ⌘D / Ctrl+D are left to the browser.

## Attachments

Guide: [Home](../ui/HOME.md)

- **Adding files.** With the paperclip menu **Add attachment** (**From Library**, **From computer**), by dropping files or Library items on the prompt, by pasting, or with **Upload files** in the slash menu. A paste that also carries formatted text stays text.
- **Tray.** Attached files show above the prompt with name, type, size and a remove button; images show as previews.
- **What a model accepts.** Files need a chat model whose checked manifest declares the images or documents (PDFs) it takes. Such a model takes those and text files; with any other model the button is disabled with "This model doesn't accept files." Audio and video files are not taken by the prompt.
- **Limits.** Files are checked against the model's rules when added and before sending: a type the model cannot read, or a file over the manifest's count, size or total size limit, is refused with a message. A file whose type has no size limit in the manifest, including every text file, is limited to 5 MB. The app has no count limit of its own.
- **Coding agents.** A chat answered by a coding agent takes text files and images up to 5 MB each, and PDFs up to 32 MB where the agent reads PDFs.
- **While a reply runs.** Files cannot be sent: "Wait for the reply to finish to send files."
- **Sending.** Sending moves the files into the request and clears the tray. If the run fails before it starts, for example because no model is chosen, they come back to the prompt. Sent images show with the user message as a grid and other files as cards with type and size, also after the chat is opened again.
- **Storage.** Picked, dropped and pasted files are copied into the app's data folder under `attachments/<chat>/`, readable by the user's account only and encrypted when encryption is on. Library files are attached by their path and not copied. A chat's files are removed with the chat unless a draft or another chat still uses them.
- **Reading back.** The prompt can read a file back only from the Library, the workspace folder, the attachments folder, or the list of files the user picked, which holds the last 1000 paths.

## Slash commands and mentions

Guide: [Home](../ui/HOME.md)

Typing `/` as the first and only word of the prompt opens a menu; typing more filters it. Arrow keys move, Enter or Tab runs the entry, Escape closes the menu.

| Group                    | Entries                                                                            | What choosing does                                                                    |
| ------------------------ | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| **Bots**                 | Every bot of the workspace                                                         | Inserts a mention of the bot                                                          |
| Name of the coding agent | `/clear` and the agent's own commands                                              | Only in a chat a coding agent answers; inserts the command                            |
| **Skills**               | Every loadable skill, with its source                                              | Writes `/skill <id>`, or `/skill off <id>` for a skill that is loaded (shown checked) |
| **Tasks**                | `/task_list`, `/create_task`, `/delete_task`                                       | Inserts the command                                                                   |
| **Apps**                 | Installed apps, **Browser**, **Terminal**                                          | Opens the app, shows the browser pane or the terminal                                 |
| **Settings**             | **Models**, **General**, **Cloud**, **Plugins**; on macOS **Sidebar translucency** | Opens the Settings page, or toggles the option                                        |
| **Theme**                | **Default** and every theme of an enabled plugin                                   | Applies the theme; moving over one previews it                                        |
| **Files**                | **Upload files**                                                                   | Opens the file picker; disabled when the model takes no files                         |

- **Task commands.** `/task_list`, `/create_task <details>` and `/delete_task <details>` are turned into plain requests to the assistant before sending, for example "Show the list of scheduled tasks". The assistant then acts with its task tool; the command does nothing else. See [Background tasks](../TASKS.md).
- **Coding agent chats.** The **Skills** and **Tasks** groups are replaced by the agent's commands. `/clear` starts over with an empty context.
- **Active skills.** Skills loaded in the chat are listed above the prompt (**Active skills**); the button on each sends `/skill off <id>`. Not shown in a chat a coding agent answers. See [Skills](../SKILLS.md).
- **Mentions.** Typing `@` at the start of a line or after a space lists the bots of the workspace, then its folders of every depth; typing narrows the list, which stops at 50 folders. A picked bot goes into the text as a link "@Name" that opens that bot when clicked; a picked folder goes in as plain text "@path/".
- **What a mention does.** The message reaches the assistant as written. The app attaches nothing for a mention: a mentioned folder is not read or listed by the app, and a mentioned bot is not started by it.

## Model, effort, folder, and branch

Guide: [Home](../ui/HOME.md) and [Coding agents](../CODING.md)

- **Model list.** The button **Change model** in the prompt opens one list of all models of all providers, with the field **Search models**. The choice applies to the open chat; in a chat that has not started yet it is kept and applied with the first message. **Model unavailable** shows when the list could not be loaded or the choice could not be saved.
- **Model or Harness.** Where coding agents are signed in, a switch between **Model** and **Harness** lists them beside the models; the first entry of each agent is **Default**. See [Chats answered by a coding agent](#chats-answered-by-a-coding-agent).
- **Favorites.** The star beside a model puts it in a **Favorites** section at the top of the list. Favorites are one list for the app, not per workspace.
- **Effort.** A slider at the bottom of the list, labelled **Effort**, sets how hard the model thinks. Its first position is **Automatic**; the others are the levels the model declares out of none, instant, minimal, low, medium, high, xhigh and max. The choice is kept per model, and a model without levels shows "Effort unavailable for this model".
- **Default model.** A model picked in a chat of the main assistant also becomes the default for new chats. Older chats keep their own model, and a pick in a bot's chat changes only that chat.
- **Folder button.** Under the prompt, a button shows the folder the chat works in (the workspace's, the bot's, the task's or a worktree) and opens it in the system's file manager. It is hidden when the chat has no folder.
- **Branch button.** When the chat's folder is in a git repository, a button shows the branch (**No branch** on a detached commit), the number of changed files and the commits to push and pull. Its panel lists the changed files, each with a box that stages it, and offers **Add all**, a **Commit message** field with **Commit**, **Fetch**, **Pull** and **Push**, shows the branch's pull request with its checks when the `gh` command is installed, and has a finder (**Find a branch**) that lists at most 50 branches.
- **Switching and worktrees.** **Switch to a branch** and **New branch…** change the folder for every chat that works in it, and changes that are not committed come along. **Open a worktree in a new chat** and **New worktree in a new chat…** open a new chat in a folder of the branch's own.
- **Usage line.** Under the prompt, a line shows the chat's turns and tool steps with the last reply's speed in tokens per second, the tokens used with **Cache hit** (the share of input read from the provider's cache), the Kucedr tokens spent in the chat, and **Context** with the share of the context window in use, which turns red from 95%. Until the provider reports usage the figure is an estimate. The line is shown only when a model answers.

## Voice input and playback

Guide: [Media](../MEDIA.md)

### Dictation

- **Dictate.** The microphone button **Dictate** in the prompt of Home and of the bots window writes what is said into the prompt at the cursor. While it runs the prompt shows a status, the elapsed time, a waveform and the buttons **Cancel dictation** and **Confirm dictation**; Escape cancels.
- **Live or recorded.** With a speech-to-text model that streams, the words appear while the user speaks. With a model that cannot stream, Kucedr records first (**Recording**), sends the recording once when the user confirms, and writes the returned text; the recording is not kept and may be at most 64 MiB when encoded.
- **Stops by itself.** After speech, 2.5 seconds of silence confirm the dictation. With nothing said for 10 seconds it is cancelled.
- **Shortcut.** ⌘⇧D / Ctrl+Shift+D starts dictation and confirms it when pressed again. It does not start while the assistant answers. While a terminal has the focus the terminal's own keys win; on macOS ⌘⇧D splits the terminal there.
- **Changing chat.** Changing the chat or the page confirms the dictation, and words that arrive later go to the draft of the chat they were spoken in. If the speech service does not answer within 30 seconds after finishing, the text written so far is kept.
- **Model.** One setting serves both modes: **Settings › Chat**, row **Transcription**. A bot's chat uses the bot's own transcription model when it has one. Without a model the button is disabled with "Choose a speech-to-text provider and model in Settings."
- **Language and microphone.** **Settings › General › Microphone, camera and screen › Microphone** has **Dictation language** (**Automatic**, English, Italian) and the microphone used for dictation and voice conversations.
- **Into a terminal.** ⌘⇧M / Ctrl+Shift+M, or the **Dictate** button over the bottom right corner of a terminal pane, dictates into the terminal. The text is put where one types once the dictation ends, and Enter is never pressed. See [Terminal](../TERMINAL.md).

### Voice conversations

- **Voice.** The **Voice** button at the right of the Home prompt starts a spoken conversation in the open chat. The prompt is replaced by a bar with a status (**Listening**, **Thinking…**, **Speaking**), a timer and the buttons **Disable microphone**, **Continue as text** and **End**. What is said and answered appears in the chat as messages. The bots window has dictation only.
- **Model and voice.** The row **Voice** on **Settings › Voice** (`/settings/voice`) picks the provider and model, and the voice for a model that lists its voices. Without a choice the default provider for realtime voice and its default model are used; without any, the conversation does not start and the bar shows "Configure a supported realtime voice provider and model in Settings." with **Open voice settings**.
- **Interrupting.** Speaking while the assistant talks or thinks interrupts it, and the part it already said is kept.
- **When a conversation ends.** With **End**, when the chat or the page changes, when its window closes, at quit, and when the app goes on in the background without windows.
- **Tools.** A voice conversation uses the built-in tools allowed under **Settings › Voice › Tools**, one at a time. It never gets `media`, `knowledge`, `memory`, `skill`, `subagent`, `plugin_tool`, `ask`, the bot tools, model tools or MCP tools, and a voice model on the `live` protocol gets no tools at all. See [Tools](../TOOLS.md).
- **Approvals.** When a tool needs approval, the assistant asks aloud and the approval card shows in the voice bar. A spoken yes or no settles only a write outside a trusted location; every other approval needs the button, and an action on a web page always needs a click. Open approvals are refused when the conversation ends.
- **Saved conversations.** Each conversation is saved as a chat of its own with the transcript of both sides, its usage and a cost computed from the model's list prices. **Continue as text** ends it and opens it as an ordinary chat. **Settings › Voice › Voice history** (`/settings/voice/history`) lists past conversations; they can be deleted there but not opened.
- **Anonymous chats.** A conversation started from an anonymous chat is anonymous too.
- **Kucedr account models.** With a voice model of the Kucedr account, the account server issues a short-lived key, the audio goes directly to OpenAI, and usage is reported back to the account. See [Cloud](../CLOUD.md).

| Limit of a voice conversation  | Value                             |
| ------------------------------ | --------------------------------- |
| Conversations per window       | 1                                 |
| Audio                          | 24,000 Hz, mono                   |
| Earlier chat given as context  | 64 messages and 48,000 characters |
| Time to connect                | 15 seconds                        |
| Web tool calls per spoken turn | 8                                 |
| Tool calls per conversation    | 100                               |
| Tool output per conversation   | 2,000,000 bytes                   |

### Read aloud

- **Read message aloud.** The speaker button under a reply reads it with the text-to-speech model set at **Settings › Chat**, row **Speech synthesis**. On a bot's reply the button shows once the reply's header is opened.
- **What is spoken.** The reply as plain text, up to 4,096 characters. Values hidden from the model are left out; the voice says "email 1" or "secret 1" there.
- **Playback.** The whole audio is fetched and then played. There is no pause and no stop, and an error shows as the button's tooltip.

## Response rendering

Guide: [Home](../ui/HOME.md) and [Agent runtime](../AGENT.md)

### Messages

- **Streaming.** Assistant output streams into the current reply, and the view stays at the bottom while it does. **Scroll to latest** jumps to the newest message.
- **Long chats.** A chat draws its last 30 messages and 30 more each time the top comes within 1000 px of the view. Home, ⌘↑ and Select all draw the whole chat first.
- **Drawing rate.** Streamed text is added about 15 times a second (every 66 ms), spinners move about 8 times a second, and a code block gets its colours 150 ms after its text last changed.
- **Conversation outline.** With two or more turns, small marks at the left edge jump to each user message; hovering one shows the message and the first 400 characters of the reply. **Chat outline** in **Settings › General** turns it off; it is on by default.
- **User messages.** They sit on the right, take at most 78% of the width and fold with **Show more** when taller than 240 px. Each can be copied and edited; editing sends the message again and discards everything after it. Editing is not offered while a reply runs, during a voice conversation, in read-only chats and in chats a coding agent answers.
- **Assistant messages.** Under each reply: **Copy message**, **Read message aloud**, **Reply**, **Regenerate**, **Good response** and **Bad response**, **Performance** and the time. A bot's reply shows only the text, copy, reply and the time until its header is opened.
- **Status of a running reply.** **Thinking…**, the activity of the running tool, **Selecting tools…** and the first three selected names, then **Answering with tool results**. Afterwards the reply says how long it thought or took.
- **Regenerate and retry.** **Regenerate** sends the user message before the reply again; for a reply that is not the last one a dialog warns that everything after that message is discarded and that changed files are not restored. A failed reply has **Retry**, and failed and cancelled replies stay visible.
- **Performance.** The button on a finished reply opens the run's figures: model, **Time to first token**, **Total time**, **Model turns**, input, output and cached tokens, **Cost (USD)** with its source (reported by the provider or gateway, computed from list prices or from the user's own prices, or estimated), and a timeline of steps.
- **Layout settings.** **Settings › General** has **Full width chat** (off by default), **Chat outline** (on) and **Chat text size** (Extra Small to Extra Large, Medium by default).
- **Screen readers.** The state of a reply is announced: responding, waiting for an answer, failed, stopped, complete.

### Text, code and media

- **Markdown.** GitHub-flavored Markdown is rendered: headings, lists, task lists, tables, blockquotes, links, inline code and line breaks. Tables scroll sideways in a bordered box. Raw HTML in a reply is not rendered.
- **Code blocks.** Syntax-highlighted in a light or dark theme that follows the app, with **Copy code**.
- **Links.** A link whose text names another site than its address shows the real host in brackets. A web link opens in the app's browser pane, on the workspace's connection, or in the system browser where the window shows no browser. Mail links open outside the application. Files, folders, pictures and videos named in a chat open from the chat sidebar and **Sources**; see [Chat sidebars](#chat-sidebars).
- **Generated images.** Pictures made by the reply's own tool calls (the `media` tool, or a browser screenshot) show above its text. One picture shows alone; two or more show as one large picture with a column of small ones to choose from. A click on the large picture opens the image viewer with every picture of the reply.
- **Image viewer.** Zooms with the wheel up to 5 times, toggles 2 times on double-click, pans by dragging and steps with the arrow keys.
- **Sound and video.** Generated sound and video get players in the reply; **Open video** opens the file with the system's default program.
- **Right-click on media.** On a generated picture: **Open**, **Open File Location**, **Copy Image**, **Copy Path**, **Save As…**. On a sound or video player the same without **Copy Image**. The menu is not offered in the viewer, on the user's own attachments or on pictures from the web.
- **Images from the web.** Outside the assistant's replies (the user's messages, summary blocks, coding transcripts) a web image shows as a **Load image** button; the main process then fetches it, up to 10 MB and within 15 seconds. It is refused in a workspace that connects through Tor, a proxy or a VPN.
- **Website cards.** Sites linked in a reply of the main assistant show under it as a sideways row of at most 12 cards with picture, site, title and description; a click opens the site in the app's browser. A page that a web search found or the assistant read is previewed itself; any other link shows the picture of its site's home page. In a sealed case nothing loads before **Load previews**, and previews are off in a workspace that connects through Tor, a proxy or a VPN. A bot's replies have no cards.
- **PDFs.** A right-click in a PDF shown by the app offers copy, select all and **Copy Path**.

### Tool steps, cards and notices

- **Tool steps.** The tools a reply used are listed in one activity section. While the reply runs its header shows the live status and the steps; afterwards it is closed, and opening it shows each call's input, output and result summary (lines read, lines added and removed, results found, exit code). MCP tools are named "Server · tool", subagent tasks show live progress rows, and calls of `tool_search` are not listed. See [Tools](../TOOLS.md).
- **Summary and compaction marks.** After a chat was compacted, the summary stands in the chat as a block titled **Conversation summary**, and the mark **Earlier messages automatically summarized** shows where it happened by itself.
- **Cut off.** A reply that hit the model's output limit says so and offers **Continue**.
- **Retrying and budget.** A retried model call shows "Retrying (n of m)…", and a run near its budget shows "Approaching the turn limit" or the token limit.
- **Errors.** A failed reply shows the error with **Retry**. An error that names a provider shows the key card instead. When a model of the Kucedr account has no tokens left and credits can be bought, the failed reply also has **Buy credits**, which opens **Settings › Account**; see [Cloud](../CLOUD.md).
- **Privacy marks.** Small marks on a reply tell what was hidden from the model (**Hidden from the model**), which tool calls ran under an earlier permission (**Allowed under a timed permission**, **Allowed under a standing permission**) and which hidden values were put back into outgoing tool calls (**Sent in a tool call**). In a sealed case each statement of a reply (a sentence of 25 characters or more that is not a question) is listed under it with the captures it cites, or marked **Unverified**. See [Privacy](../PRIVACY.md).

| Card in a reply    | Labels                                                                                                                      | Notes                                                                                                       |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Permission         | **Allow Kucedr to …?** with **Deny**, **Allow once**, **Allow for 1 hour**, and **Allow always** or **Trust this location** | See [Permissions](../PERMISSIONS.md)                                                                        |
| Questions          | **Needs your input**, **Next**                                                                                              | One answer has at most 1,000 characters                                                                     |
| Budget pause       | **Run paused at budget limit**, **Stop run**, **Continue for one model call**                                               |                                                                                                             |
| API key or sign-in | **Save and retry**, **Sign in and retry**                                                                                   | The key is saved with the provider keys and is not added to the chat                                        |
| MCP sign-in        | **Authorize**                                                                                                               | The tool call is retried after authorization                                                                |
| Screen             | **Choose a screen to record**                                                                                               |                                                                                                             |
| Plugin view        |                                                                                                                             | A plugin script draws in a sandboxed frame, 80 to 2,000 px high; see [Plugin scripts](../PLUGIN_SCRIPTS.md) |
| Bot cards          |                                                                                                                             | See [Bots](../BOTS.md)                                                                                      |

Not connected:

- Math, charts and diagrams are not rendered. LaTeX stays as typed and chart or diagram code stays a code block; a chart can appear only through a plugin's script card.
- The model's reasoning text is not shown. The chat shows only the status **Thinking…** and afterwards how long the reply thought.
- An image from the web in a reply of the assistant is shown as a link, not as a picture.

## Sessions and conversation history

Guide: [Home](../ui/HOME.md) and [Agent runtime](../AGENT.md)

### Chat list

- **Sidebar.** The left sidebar of Home holds, top to bottom: the workspace switcher, **Library**, **New Chat** with a button to the Workspace page, the chat groups **Pinned**, the user's categories and **Chat history**, then **Background tasks**, **Terminal sessions** and the bots.
- **What the groups list.** The chats of the current workspace, newest first by creation time, not by last message. Archived chats, chats from a chat app and chats of background tasks are left out. Rows are drawn 60 at a time.
- **Titles.** A chat is titled from its first user message, shortened to 60 characters, until it is renamed. A title the user gives has at most 120 characters, and a chat without one is **Untitled chat**.
- **New chat.** **New Chat** in the sidebar, **New** in the navigation bar's chat list, ⌘N / Ctrl+N, and the row and group menus. A chat is written to disk with its first message, and the last open chat is remembered per workspace.
- **Pinning and categories.** **Pin** moves a chat to **Pinned**. Chats can be sorted into named categories that fold: **New category**, **Move to category**, **Move to new category**, **Remove from category**, **Delete category**, or by dragging. A category name has at most 60 characters and is renamed with a double-click or F2. Categories are kept per workspace.
- **Navigation bar.** The top bar shows **Chat** and the chat's title, or the bot's name. With the sidebar closed, **Chat** opens a list of the chats with **New**. The window's back and forward go from chat to chat.

### Actions on a chat

A right-click, the **More** button, Shift+F10 or the menu key opens a chat's menu.

| Action                                                        | What it does                                                                                           |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **Rename**                                                    | Sets a title of 1 to 120 characters                                                                    |
| **Clear history**                                             | After a confirmation, deletes every message of the chat                                                |
| **Compact conversation**                                      | After a confirmation, replaces older messages with a summary; not offered for a chat on a coding agent |
| **Open location**                                             | Opens the chat's own folder                                                                            |
| **Export as Markdown**, **Export as HTML**, **Export as PDF** | Saves the chat through a save dialog; disabled while the chat runs                                     |
| **Pin** / **Unpin** and the category entries                  | Sort the chat                                                                                          |
| **Move to workspace**                                         | After a confirmation, moves the chat to another workspace                                              |
| **Archive**                                                   | Takes the chat out of the sidebar at once                                                              |
| **Delete**                                                    | Deletes the chat, with a few seconds to undo                                                           |

- **Undo.** Deleting hides the chat at once and shows a bar with **Undo** for 6 seconds; the chat is deleted when the bar goes away or the window closes. Archiving happens at once and **Undo** brings the chat back. A deleted chat's transcript, reports, events, draft and the attachments no other chat uses go with it.
- **Several chats.** ⌘-click or Ctrl-click toggles one chat, Shift-click selects a range, Escape clears the selection, Delete or Backspace deletes it. A group's menu has **Select all**, **Archive all** and **Delete all chats**; deleting several asks first.
- **Export.** The file holds the title and the text of the user's and the assistant's messages under **You** and **Assistant**, without tool steps. HTML and PDF exports load nothing from the network, and raw HTML and images in the text are written out as text.

### History pages and storage

- **Chat history page.** **Settings › Chat › Chat history** (`/settings/agent/chathistory`, ⌘D / Ctrl+D) lists every stored chat with title and creation date, including an **Archived** section. A chat can be unarchived there with **Unarchive**, or deleted after a confirmation and without undo; the page menu has **Open chat history folder** and **Delete all chat history**. Voice and Background tasks have history pages of their own.
- **Storage.** Session storage is separated into `main`, `task`, `subagent` and `voice` categories. Each stored session is a folder that can contain `info.json`, `messages.json`, an append-only `run.jsonl`, and the latest system prompt in `SYSTEM.md`.
- **Transcripts.** Stored transcripts remain complete. What a model call receives is fitted to the model's context window; see [Agent runtime](../AGENT.md).
- **A chat that cannot be loaded.** The chat area says **Could not load this chat** and offers **Try again**.

### Special kinds of chat

- **Anonymous chat.** The navigation bar button **Anonymous mode** is offered for a chat of the main assistant while it is empty. An anonymous chat uses no memory, cannot use bots or a coding agent, keeps its draft in memory only, shows only the app's name in notifications, and is erased with its browser tabs when the app starts next. It cannot be turned on after the first message.
- **Read-only chats.** A bot's chat that the user did not start, such as work the bot did for another chat or in the background, can be read but not written in, unless the bot is asking the user something there. Chats from a chat app are written in from the chat app. Such chats have no prompt, and edit, reply, regenerate and continue are not offered.
- **Encryption notice.** After an update that turned on encryption of the data on this device, Home shows a dialog once with **Keep encryption on** and **Turn off**. See [Privacy](../PRIVACY.md).

Not connected:

- Nothing searches the text of chats, and the open chat has no find box. ⌘F / Ctrl+F opens the command menu, which lists routes, settings, workspace files, plugins, apps and models, not chats.

## Chat sidebars

Guide: [Home](../ui/HOME.md)

- **Chat sidebar.** A sidebar at the right of a main assistant chat lists what the chat names: **Items** (workspace files and folders), **Library** (pictures attached to or made in the chat, and videos it made) and **Links** (web pages), and **Coding** when coding sessions belong to the chat. It is shown only for a chat that names at least one file, folder, picture, video or web page, in a window of 1000 px or wider, and not while the Library or a task or channel page is open.
- **Opening an entry.** A workspace file opens in the document sidebar, a folder in the system's file manager, a picture in the image viewer, a video with the system's default program, and a web page in the app's browser pane.
- **Size and state.** 384 px wide by default, between 240 and 640 px. **Toggle chat sidebar** hides and shows it, the choice is remembered, and the sidebar folds while the terminal or the browser is open beside it.
- **Links.** Links are collected from the text of the messages and from tool calls; `utm_*` parameters and `www.` are ignored when two addresses are compared. Previews of web links load only after **Load previews**.
- **Document sidebar.** A file chosen under **Items** opens in a second right sidebar with the Files editor, beside the chat. It is 384 px wide by default and at least 240 px, and is kept per chat. In a window narrower than 1000 px the file opens on the Workspace page instead. See [Workspace page](../ui/WORKSPACE.md).
- **Sources.** In a window narrower than 1000 px, a navigation bar button with the number of links opens the same list in a popover titled **Sources**. With more than 5 links it adds **Search sources** and a filter for **Web** and **Files**.
- **Bot chats.** A bot's chat has no chat sidebar: its items and links show in a panel that appears while the pointer is at the right edge of the chat. See [Bots](../BOTS.md).
- **Task pages.** On a task page the document and the browser take each other's place. See [Background tasks](../TASKS.md).

## Chats answered by a coding agent

Guide: [Coding agents](../CODING.md)

A chat can run on a coding agent (Claude Code, Codex, OpenCode, Pi or Cline, each from a plugin) in place of a model. The agent answers with its own tools in the workspace's files, and the chat's turns are the turns of one coding session.

- **Picking an agent.** Under **Harness** in the prompt's model list, for every agent that is signed in. The entry **Default** uses the model set under **Settings › Coding**; the **Effort** slider shows the levels of the agent's model.
- **Default for new chats.** An agent picked in a chat of the main assistant also answers in the chats started from then on, until a model is picked again. In a bot's chat the pick changes only that chat.
- **Where it is not offered.** Anonymous chats and chats in a sealed case stay on a model. A chat from a chat app runs on what is set for its channel; see [Channels](../CHANNELS.md).
- **What reaches the chat.** Of the agent's own work only its words reach the chat. Its tool calls and commands are in the session's log, opened from the Activity button in the top bar.
- **The assistant's tools.** In a main assistant chat the agent is also offered the assistant's own plugin, bot, board, workspace and channel tools beside its own. Their calls show in the chat as steps and ask for approval there, under the settings of **Settings › Chat › Tools**. A background task on a coding agent gets none of them.
- **Approvals and questions.** With the user in the chat, the agent's approvals and questions are put to them there. In a background run they wait in Activity.
- **Starting over.** `/clear` or `/new` drops the agent's session; the next message opens a new one with the same instructions.
- **Memory and files.** When memory is used in chats, what is remembered is given to the agent ahead of the chat's first message. Attached text files go into the message; images and PDFs are passed as they are.
- **Coding sessions of a chat.** The chat's coding sessions are listed under **Coding**, in the chat sidebar of a main chat and in a navigation bar popover of a bot's chat, with their state (running, done, failed, allowed, denied, cancelled), **Pause** and **Continue**, the transcript and the tokens used, marked "billed externally".
- **Bot chats.** A bot's chat on a coding agent has more switches under the prompt, such as the agent's plan and fast modes; see [Bots](../BOTS.md).

| In a chat a coding agent answers | Difference from a chat on a model                                              |
| -------------------------------- | ------------------------------------------------------------------------------ |
| Slash menu                       | Lists the agent's commands and `/clear` in place of **Skills** and **Tasks**   |
| **Active skills** strip          | Not shown                                                                      |
| Usage line under the prompt      | Not shown; the agent bills on its own account                                  |
| **Compact conversation**         | Not offered                                                                    |
| **Edit message**                 | Not offered                                                                    |
| **Regenerate**                   | Only as **Retry** on a failed last reply                                       |
| Attachments                      | Text files, images up to 5 MB, and PDFs up to 32 MB where the agent reads PDFs |
