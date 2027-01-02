# Home UI

Home is the main view of Kucedr, on `/home`. It holds the chats and bots of the workspace, the prompt,
dictation, voice conversations, streamed replies, tool activity, permission requests, and generated
media. A chat with a bot has an address of its own, `/bots/<bot>/<session>`, and uses the same view.

See [Start Page Flow](START.md) for the setup that comes before Home.

## Layout and navigation

Home is a split layout: the sidebar on the left, the chat in the middle, and panels on the right (the
chat sidebar or the bot panel, the document sidebar, the browser).

- The chat is a centered, scrollable column with the prompt at the bottom. **Full width chat** in
  **Settings › General** lets it fill the area.
- The chat draws its last 30 messages and adds older ones, 30 at a time, on the way up. Home, or
  Cmd+Up, draws the whole chat. **Scroll to latest** appears when the view is away from the newest
  message.
- A chat with two or more turns has an outline at its left edge, one mark per user message. A mark
  shows the message and the start of its reply, and a click jumps to it. **Chat outline** in
  **Settings › General** turns the outline off; it is on by default.

The navigation bar above the chat shows **Chat** or the name of the bot, and the title of the chat. The
bar, the collapsed sidebar, the sidebar footer, the Activity bell, the command menu, and the windows of
the app are described in [Desktop](DESKTOP.md). There is no search through the text of chats.

The browser opens as a panel at the right of the chat. **Show browser**, at the top right of the chat,
shows it again when it is hidden, and brings its window to the front when it is in a window of its
own. In a window narrower than 1000 pixels the browser covers the chat. See [Browser](../BROWSER.md).

`` Ctrl+` `` shows or hides the terminal of the workspace in the place of the chat, and the navigation
bar then names the terminal shown and drops down the list of them. See [Terminal](../TERMINAL.md).

The same view shows more pages in the place of the chat: the Library on `/library`
([Media](../MEDIA.md)), the background tasks on `/tasks` ([Background tasks](../TASKS.md)), a
channel on `/channels/<id>` ([Channels](../CHANNELS.md)), and an installed app.

## Empty chat

A chat with no messages and no run shows a greeting (**Good morning** before 12:00, **Good afternoon**
before 18:00, **Good evening** after), the line **Ask anything, or set things up first.**, and the
buttons **Settings**, **New bot**, and **Plugins**. The chat of a bot shows the avatar of the bot in
place of the logo. The greeting goes with the first message and while a voice conversation is open.

### Anonymous chats

An empty chat that is not a bot's has the **Anonymous mode** toggle at its top right. The mode can be
turned on only before the first message, and the toggle stays visible in a chat that is anonymous.

An anonymous chat uses no memory and no profile, cannot use the bots, and runs on a model only, never on
a coding agent. Its draft is kept in memory and not on disk. The chat and its browser tabs are erased
when the app starts again. That erase covers the **Personal** workspace: in another workspace the chat
stays until it is deleted. See [Privacy](../PRIVACY.md).

## Prompt

The placeholder is **Ask anything** in an empty chat, **Send follow-up** while a reply runs, and
**Reply** otherwise. From top to bottom the prompt area has:

- notices: the offline notice, the number of background commands and tasks of this chat that still
  run, attachment and dictation errors, the **Active skills** of the chat, and the **Queued
  follow-ups**;
- the input, with the reply quote and the attachment tray at its top;
- the controls: **Add attachment**, the switches of a coding agent (bot chats only), the model list,
  **Voice**, **Dictate**, and **Send message** or **Stop generation**;
- a line with the folder button and the branch button on the left and the usage line on the right.

Each active skill is a badge with a button that stops using it; the button sends `/skill off <id>`. See
[Skills](../SKILLS.md). The prompt is hidden in a read-only chat, in a terminal chat, and while a chat
opens.

### Text and keys

- Enter sends. Inside a list or a code block it keeps its editing role. A held key sends once.
- Enter with Shift, Alt, Cmd, or Ctrl keeps the editor behavior and does not send.
- Pasted and dropped text arrives as plain text.
- Files that are dropped or pasted into the prompt are attached, and so are files dragged from the
  Library. A paste that also carries formatted text, as from a word processor, stays text.
- Up and Down in an empty prompt step through the earlier user messages of the chat.
- `Cmd/Ctrl+/` shows the chat and focuses the prompt. `Cmd/Ctrl+N` starts a new chat.
- Unsent text and queued files are the draft of their chat and come back with it. The draft is saved
  400 ms after the last change, on this device and per workspace, for up to 20 chats and 30 days each.

### Slash menu

A prompt that holds only `/` and a word opens a menu. Up and Down move, Enter or Tab runs an entry, and
Escape closes it. Its groups, in order:

| Group                        | Entries                                                                                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Bots**                     | The bots of the workspace. An entry puts a mention of the bot in the prompt.                                                                            |
| The name of the coding agent | Only when a coding agent answers: `/clear` (**Start over with an empty context**) and the commands of the agent.                                        |
| **Skills**                   | The skills the chat may use. An entry puts `/skill <id>` in the prompt; an active skill is checked and puts `/skill off <id>`. Not with a coding agent. |
| **Tasks**                    | `/task_list`, `/create_task`, and `/delete_task`, which become a sentence for the agent when they are sent. Not with a coding agent.                    |
| **Apps**                     | The installed apps, **Browser**, and **Terminal**.                                                                                                      |
| **Settings**                 | **Models**, **General**, **Cloud**, and **Plugins**, which open those pages of Settings; on macOS also **Sidebar translucency**.                        |
| **Theme**                    | **Default** and the themes of the enabled plugins. Moving to a theme with the arrow keys previews it.                                                   |
| **Files**                    | **Upload files**. For a model that takes no files it is disabled and reads **This model doesn't accept files.**                                         |

### Mentions

`@` at the start of a word lists the bots of the workspace and then its folders, filtered by what
follows the `@`. Of the folders the first 50 matches show. The keys are those of the slash menu. A bot
goes into the prompt as a link with its name, and a click on the link opens the chat of that bot. A
folder goes in as text, `@path/`. A mention only adds text for the agent to read.

### Model list

The button beside **Voice** names the model of the chat and its effort, or the coding agent with its
model. It opens one list (**Change model**):

- **Search models** filters by model name, model ID, and provider name.
- **Favorites** come first. The star of a row adds it to the favorites or removes it. Favorites are
  kept on this device.
- With a coding agent signed in, a **Model** / **Harness** switch at the top changes between the models
  of the providers and the coding agents. Each agent lists **Default**, the model set in
  **Settings › Coding**, and then its own models.
- **Effort**, at the bottom, is a slider from **Automatic** over the levels the model offers. The list
  stays open after a model is picked, so the effort can be set. A model without levels shows **Effort
  unavailable for this model**. The level is kept per model on this device. With **Automatic**, most
  models that take an effort run at **Medium** or at the nearest level they have.
- In a bot's chat on a model for which the bot sets an effort, that effort applies: the list has no
  **Effort** slider and closes after a pick.

A model or a coding agent picked in a main chat is also what new chats start on. Chats that already have
a pick keep it. A pick in a bot's chat stays with that chat. **Model unavailable** shows beside the
button when a pick cannot be saved.

### Folder and branch buttons

The folder button under the prompt opens the folder the chat works in: its worktree, the folder of its
bot or task, or the files of the workspace. It shows `../` and the name of that folder, and its tooltip
reads **Open folder:** and the path.

When that folder is a git repository, the branch button beside it shows the branch, the commit, or **No
branch**, with `● n` for changed files, `↑ n` for commits to push, and `↓ n` for commits to pull. Its
panel has:

- the repository, the branch and what it tracks, the last commit, and the pull request of the branch;
- the changed files, each with a checkbox that stages it, **Add all**, **Commit message**, and
  **Commit**;
- **Pull**, **Push**, and **Fetch**, when the repository has a remote;
- **Find a branch**, to switch to a branch (the first 50 show), to open a worktree in a new chat, and
  to make one with **New branch…** or **New worktree in a new chat…**.

Switching changes the folder for every chat that works in it. See [Coding](../CODING.md).

### Usage line

A chat that a model answers shows a line at the right under the prompt: the model turns and steps with
the speed in tok/s, the tokens of the chat with its **Cache hit** share, the Kucedr tokens the chat
spent, and **Context** with the share of the context window in use. The share turns red from 95%. Its
tooltip has the token counts and says when the number is an estimate.

## Attachments

**Add attachment** takes files **From Library** or **From computer**. The tray shows the name, type,
size, and removal action of each queued file, with a preview for images. Sending clears the tray.

The picker follows the model or coding agent of the chat. A file is refused with a message above the
prompt when the model does not take its type (**… can't be attached to this model.**) or when it is too
large. The size limit is 5 MB unless the model sets its own for that type. Files are checked again when
they are sent, because the model may have changed. While a reply runs, files cannot be sent: **Wait for
the reply to finish to send files.**

Sent attachments appear above the user message, also after the chat is opened again.

## Sending, stopping and follow-ups

Text, files, or both can be sent. Sending clears the prompt and the tray, adds the user message and a
reply in the thinking state, and streams the reply into it.

While a reply runs the button is **Stop generation**, and Enter in an empty prompt stops too. Stop
cancels the run, ignores late output, clears a pending approval or question, and settles unfinished
steps.

- A failed reply shows the error in red and **Retry**. When the error names a provider whose key is
  missing or refused, a card asks for the key (**Save and retry**) or for a new sign-in (**Sign in and
  retry**) and sends the message again.
- A reply that was cut off, at the output limit or because the connection ended, shows a notice and
  **Continue**.
- A run that comes close to a budget set in Settings shows a warning. At the budget it pauses with **Run
  paused at budget limit**, **Stop run**, and **Continue for one model call**.

### Follow-ups

With text in the prompt, Enter during a reply queues a follow-up.

- Each follow-up waits as a badge under **Queued follow-ups**, with **Remove follow-up**.
- The running agent takes follow-ups after the tool results of a model call or with its final answer,
  never in the middle of a call. A coding agent takes them when its turn ends. The badge then leaves,
  and the text appears in the chat as a user message labelled **Follow-up**. The label stays after the
  chat is opened again.
- Follow-ups the run did not take are sent as one new message when the run ends normally.
- After Stop or a failure the queued text goes back into the prompt, in front of what is typed there.
  The same happens to a follow-up the run refuses because it is ending.
- When another chat is opened, the badges wait with the run and come back with the chat. When the run
  ends while its chat is closed, their text goes in front of the draft of that chat.
- A follow-up written while the chat takes in the report of a bot waits until that run ends and is then
  sent as a new message.
- A follow-up is text only. A reply quote that is active goes out with it.

The rules of the run are in [Agent](../AGENT.md).

## Messages

### User messages

- A user message is a right-aligned Markdown bubble with its attachments above it. A message taller
  than 240 pixels folds, with **Show more** and **Show less**.
- **Copy message** and **Edit message** are below it, with the time. Editing happens in place, with
  **Cancel edit** and **Submit edit**. Submitting sends the message again and drops the turns after it.
- Editing is off while a reply runs, during dictation, in read-only chats, and in a chat that a coding
  agent answers.
- A remote image in a user message is not loaded until **Load image** is clicked.
- Where the app compacted the chat, **Earlier messages automatically summarized** opens the summary.

### Assistant replies

The actions below a reply, in order: **Copy message**, **Read message aloud**, **Reply**,
**Regenerate**, **Good response** and **Bad response**, **Performance**, the privacy marks, and the
time.

- **Reply** puts a quote of the message above the prompt, as **Replying to** and the name, with
  **Cancel reply**. The quote goes out with the next message.
- **Regenerate** sends the user message before the reply again and drops everything after it. It asks
  first when the reply is not the last one. Files that the dropped replies changed are not restored.
- **Performance** shows **Time to first token**, **Total time**, **Model turns**, the input, output,
  and cached tokens, **Cost (USD)** with its source, and a timeline of the run.
- The marks are **Hidden from the model**, for values that the privacy settings hide, a mark for tool
  calls that ran under a permission given earlier, and **Sent in a tool call**. See
  [Privacy](../PRIVACY.md).
- In a bot's chat a reply has a header with the avatar and the name of the bot, and its state while
  the reply runs or when it failed. When the reply has steps, the header opens them and the rest of
  the actions.

### How replies are drawn

- Replies stream as Markdown: headings, lists, tables, quotes, links, inline code, and highlighted
  code blocks with **Copy code**. Raw HTML, math, diagrams, and charts are not drawn. The reasoning
  text of a model is not shown; the status line says **Thinking…** and then **Thought for n seconds**.
- Web links open in the browser of the app, other links, such as mail addresses, outside it. When the
  text of a link names another site than the one it leads to, the real site is shown with it.
- A remote image in a reply is shown as a link.
- A generated image takes half the column. Several images show one large and the others as thumbnails
  to pick from. A click enlarges an image. Generated audio and video play inline. A right-click on a
  generated file offers **Open**, **Open File Location**, **Copy Path**, and **Save As…**, and for an
  image also **Copy Image**.
- When the assistant lists the bots, or one bot, in a main chat, they show as cards. A click opens the
  chat of the bot and a right-click its menu.
- In a sealed workspace a list below the reply shows its claims, each with its captures or
  **Unverified**.

### Website cards

A finished reply in a main chat shows the websites it links as a row of cards that scrolls sideways,
12 at most. A card has the site, the title, a description, and a picture, and a click opens the page
in the browser of the app. The cards load as they come near the view: a page that a web search or a
page fetch of this chat found loads from its own address; for any other link only the picture of the
home page of its site loads, and the card keeps the title and text of the reply. A sealed workspace
loads nothing by itself: there no site is contacted until **Load previews** is clicked, and then each
card loads from its own address. Links in code and addresses on this computer or the local network
get no card.

## Tool activity and approvals

The steps of a reply appear before its text. While it runs, a bar shows the current activity, **step n
of m**, and the time. A finished reply has one line, such as **Finished in 12s · 3 steps**, which opens
the list of steps. A step shows whether it runs, is completed, or failed, and opens to its **Input**,
**Output**, **Error**, duration, and tool-call ID. See [Tools](../TOOLS.md).

When a tool needs approval, a card asks **Allow Kucedr to …?** and names the kind of request, the
locations or sites, the reason, and the command, path, or input. A detail of more than 5 lines or 400
characters is folded, and it has to be shown in full (**Show all n lines**) before it can be allowed.
The card always has **Deny**. Depending on the request it adds **Allow for 1 hour**, **Trust this
location** or **Allow always**, and **Allow once**. A response that comes too late or fails shows an
error in the card and enables the buttons again. See [Permissions](../PERMISSIONS.md).

When the agent asks questions, a card titled **Needs your input** shows them one at a time. An option
answers the question and opens the next one, **Other** takes text, and **Back** returns to the question
before. The last answer sends all of them. Afterwards the card stays as **Your choices** or **Questions
interrupted**.

Other requests use cards of their own: **Choose a screen to record**, the authorization of an MCP server
(**Authorize**, see [MCP](../MCP.md)), and the cards of [plugin scripts](../PLUGIN_SCRIPTS.md).

## Chat sidebar and document sidebar

A main chat that names a file, a Library file, or a web address has a sidebar at its right, in a window
of 1000 pixels or more. **Toggle chat sidebar** hides and shows it, and the choice is kept. The sidebar
folds away while the browser or the terminal is shown. It is 384 pixels wide at first and resizes
between 240 and 640.

| Section     | Lists                                                                      | A click                                                                        |
| ----------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| **Items**   | The files and folders of the workspace that a message or a tool call names | Opens a file in the document sidebar; shows a folder in the file manager       |
| **Library** | The pictures attached to messages and the generated pictures and videos    | Opens a picture in the image viewer, a video in the video player of the system |
| **Links**   | The web addresses in messages and tool calls, each once                    | Opens a tab in the browser of the app                                          |

Two addresses that differ only in `www.` or in `utm_` parameters count as one. **Load previews** under
**Links** fetches the title and description of the pages for this chat. Links that only a tool call
holds, and links opened through Tor, a proxy, or a VPN, are never fetched for a preview.

The document sidebar shows the file in the editor of the [Workspace page](WORKSPACE.md), with the name
of the file and **Close** above it. A link in the file to another workspace file opens that file in the
same sidebar. It is 384 pixels wide at first and at least 240. In a window narrower than 1000 pixels
the file opens on `/workspace` instead.

In a window narrower than 1000 pixels, **Sources** in the navigation bar of a main chat shows the
number of links and lists them. With more than 5 it has **Search sources** and a filter for **Web**
and **Files**. In a bot's chat the three sections show in a panel when the pointer is within 32 pixels
of the right edge of the chat.

## Chats answered by a coding agent

A coding agent picked under **Harness** in the model list answers in the chat in place of a model. See
[Coding](../CODING.md) for the agents. In such a chat:

- the model button names the agent and its model, and the effort levels are those of the agent;
- the slash menu lists `/clear` and the commands of the agent in place of **Skills** and **Tasks**;
- there are no **Active skills** and no usage line, and attachments follow what the agent takes;
- user messages cannot be edited, and **Regenerate** shows only on a failed last reply;
- the menu of the chat has no **Compact conversation**;
- a bot's chat has switches beside the model list, where the agent and its model have them: **Auto**,
  **Plan**, **Goal**, **Fast**, **Worktree**, **Ultra**, and **Retries**. A main chat has none.

In a main chat a coding agent cannot be picked in a sealed workspace, in an anonymous chat, or in a
chat that came from a chat app.

## Sidebar

From top to bottom the sidebar has the workspace switcher ([Multiple workspaces](../WORKSPACES.md)),
**Library**, **Background tasks**, **New Chat** with the **Terminal** and **Workspace** buttons, the chats,
and **Bots**.

### Chat list and menus

The chats are in the groups **Pinned**, the categories the user made, and **Chat history**, each of
which folds. Archived chats, chats from chat apps, and the chats of tasks are not listed. A chat whose
run is queued or running has a shimmering title.

- A click opens a chat. Cmd/Ctrl+click adds it to a selection, Shift+click selects a range, and Escape
  clears the selection. Delete or Backspace deletes the selected chats.
- Dragging chats onto a category, or onto **Chat history**, moves them there.
- A row shows **Pin** or **Unpin** and **More** on hover. **More** and a right-click open the menu.

| Menu                   | Entries                                                                                                                                                                                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A chat                 | **New Chat**, **Rename**, **Clear history**, **Compact conversation**, **Open location**, **Export as Markdown**, **Export as HTML**, **Export as PDF**, **Pin** or **Unpin**, **Move to category**, **Remove from category**, **Move to new category**, **Move to workspace**, **Archive**, **Delete** |
| Several selected chats | The number of chats, then the pin, move, **Archive**, and **Delete** entries                                                                                                                                                                                                                            |
| A group title          | **New Chat**, **New category**, **Select all**, **Archive n selected** and **Delete n selected** while chats are selected, **Archive all**, **Delete all chats**; for a category also **Rename**, **Move to workspace**, and **Delete category**                                                        |

- Rename happens in place: Enter or leaving the field saves, Escape cancels. A title has up to 120
  characters. A category is renamed by double-click or F2 and has up to 60.
- An export has the title and the text of the messages under **You** and **Assistant**, without tool
  steps. It is disabled while the chat runs.
- **Delete** and **Archive** act at once and show **Undo** for six seconds. **Clear history**,
  **Compact conversation**, **Delete all chats**, and a move to another workspace ask first.
- The list shows placeholder rows while it loads, **Could not load chat history.** with **Refresh**
  when that fails, and **No stored sessions** when it is empty. A failed action shows its error in the
  list.

### Background tasks and terminal

**Background tasks**, under **Library**, opens the page on `/tasks`: the tasks of the workspace on the left,
a running one with a shimmering name, and the picked one on the right. The + there opens **New task**, and a
right-click on the sidebar item offers **Stop all running tasks**. See [Background tasks](../TASKS.md).

**Terminal**, on the **New Chat** row, shows the terminal used last in the workspace. See
[Terminal](../TERMINAL.md).

### Bots

A bot is an agent with its own prompt, model, tools, and chats. See [Bots](../BOTS.md).

- A row shows the avatar, the name, the time of the last activity, and one line: **Disabled**, **Needs
  you**, what the bot works on, **Last run failed**, or else its short description, the title of its
  latest chat, or **No chats yet**. A bot that works also shows the number of its running sessions.
- A click opens the chat that waits for the user, or else the latest chat, or else a new one.
- A right-click offers **New Chat**, **Run now:** with the name of each background task, **Edit
  bot**, **Copy bot**, **Move to workspace**, **Copy to workspace**, and **Delete bot**.
- With more than three bots the list scrolls and resizes between three and six rows. With more than
  ten it has **Search** and **Sort** (**Date created**, **Latest activity**, **Name**).
- The + is **New bot**. A right-click on the title adds **Open in window** and **Collapse**.
- Without a bot, a card with **New bot** sits above the footer until it is closed.

## Bot chats

A bot's chat is on `/bots/<bot>/<session>`, so back and forward go from chat to chat. The address of a
chat whose bot is gone leads to `/home`. The chat works like a main chat, with these differences: no
**Anonymous mode**, no website cards and no bot cards, links in a hover panel in place of the chat
sidebar, and the reply header described above.

In a window of 1000 pixels or more a panel at the right, shown and hidden with **Toggle bot sidebar**,
has:

- **Needs you**, the chats in which the bot waits for the user;
- **Chats**, with a + that starts a chat on the bot's **Model** or on a signed-in coding agent, and
  **Start terminal**, which starts a chat that is a **Terminal** or the program of an installed coding
  agent. A disabled bot has neither button;
- the settings of the bot, with **Enabled**, its **Background tasks**, and **Delete bot**.

The menu of a chat there has **New Chat**, **Rename**, **Clear history**, **Compact conversation**,
**Open location**, the three exports, **Archive**, and **Delete**; a terminal chat has fewer entries. A
chat the bot runs as background work, and a chat that came from a chat app, are read-only and have no
prompt.

## Voice

Models, protocols, and limits are in [Media](../MEDIA.md).

### Dictation

**Dictate** follows the speech-to-text model: a streaming model writes the words at the cursor as they
are heard, and a batch-only model records and transcribes after Confirm. Without a model the button is
disabled and says **Choose a speech-to-text provider and model in Settings.** It is also disabled while
a reply runs. A bot with a transcription model of its own uses that one in its chat.

The dictation panel shows the state (**Connecting…**, **Listening**, **Finishing…**, or **Recording**
and **Transcribing…**), the waveform, the elapsed time, **Cancel dictation**, and **Confirm
dictation**. Cancel, or Escape, discards what was said. Confirm keeps it. `Cmd/Ctrl+Shift+D` starts
dictation and confirms it. Dictation confirms itself after 2.5 seconds of silence, and cancels when
nothing is heard for 10 seconds. Sending, a shortcut, and opening another chat or page end it as Confirm
does, and the words stay in the prompt of the chat they were said in. Errors show above the prompt, and
a microphone error offers **Open microphone settings**.

### Voice conversations

**Voice** opens a bar in place of the prompt and starts a realtime session with the chat. The bar shows
an orb that follows the audio, the state (**Starting…**, **Checking microphone…**, **Connecting…**,
**Listening**, **Thinking…**, **Speaking**, **Ending…**, **Voice stopped**), the elapsed time, a button
that turns the microphone off and on, **Continue as text**, and **End**. Permission cards and errors
appear above the bar, with **Open voice settings** when no realtime model is set up. **Continue as
text** ends the session and keeps the conversation as a chat. Opening another chat or page ends the
session. Replies and tool steps use the same components as a text chat.

### Read aloud

**Read message aloud** turns the Markdown of a reply into plain text, replaces the values hidden from
the model with their kind and number ("email 1"), and plays it with the text-to-speech model once the
whole audio is ready. Only the first 4,096 characters are read. The action is disabled while audio is
prepared or played, and an error shows on the action.

## Loading and error states

- The greeting is hidden while the chat loads. A chat that cannot be read shows **Could not load this
  chat** with **Try again**.
- A notice above the prompt says when the computer is offline: local models still work.
- Attachment and dictation errors show above the prompt, voice errors above the voice bar, and tool,
  permission, and question errors in their cards.
- A failed request shows **Agent request failed.** or the message of the provider in the reply, with
  **Retry**. A failed edit of a user message shows **Could not save changes.**
- After an update that turned encryption on, Home shows once **Your data is now encrypted on this
  device**, with **Keep encryption on** and **Turn off**. See [Privacy](../PRIVACY.md).

## Implementation reference

- `src/renderer/src/pages/home/Page.tsx`: the view, its panels, and the prompt area
- `src/renderer/src/pages/home/hooks/useHomeAgent.ts`: sending, stopping, follow-ups, drafts
- `src/renderer/src/pages/home/hooks/useAttachments.ts`, `src/renderer/src/pages/home/attachments/`
- `src/renderer/src/components/prompt-editor.tsx`, `src/renderer/src/components/text-editor.tsx`
- `src/renderer/src/components/prompt-slash.tsx`, `src/renderer/src/components/prompt-folders.tsx`
- `src/renderer/src/pages/home/Model.tsx`, `src/renderer/src/components/model-provider-select.tsx`,
  `src/renderer/src/components/model-effort.tsx`
- `src/renderer/src/pages/home/components/`: messages, cards, `Folder.tsx`, `Branch.tsx`, `Sites.tsx`,
  `links.ts`
- `src/renderer/src/pages/home/panel/`: chat sidebar, document sidebar, hover panel
- `src/renderer/src/pages/home/Sidebar.tsx`, `src/renderer/src/pages/home/bots/`
- `src/renderer/src/pages/home/Voice.tsx`, `src/renderer/src/pages/home/hooks/useVoiceInput.ts`,
  `src/renderer/src/pages/home/hooks/useReadMessageAloud.ts`
- `src/main/agent/runner/run_follow_ups.ts`, `src/main/agent/session/`, `src/main/folder.ts`,
  `src/main/git/`
- `resources/i18n/en/main.json`: the labels
