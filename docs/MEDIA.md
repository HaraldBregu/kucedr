# Voice, media and the Library

Kucedr can listen, speak and make media. You dictate into the prompt or into a terminal, hold a spoken conversation with the assistant, have an answer read aloud, and ask the assistant for images, a video, music or a sound effect, or for a recording of the microphone, the camera or the screen. What is made lands in the Library, one folder of files that the app also shows as a page. Anyone who uses the microphone or asks for media meets this part of the app. Dictation, voice conversations, read aloud and generated media each need a model of the right kind from an installed provider plugin; recordings, the Library and sound feedback need none.

## What you get

- Dictation into the chat prompt, into the prompt of the Bots window and into any terminal pane, live or recorded, with one model setting.
- Voice conversations inside a chat, with tools, approvals and a saved transcript.
- Read aloud for the assistant's messages.
- The `media` tool: one to three images, one video, or music or a sound effect from a text prompt.
- Images and spoken files made in the workspace editor.
- Recordings of the microphone, the camera or the screen, started by the assistant and saved in the background.
- The Library page: collections, a list, search, a type filter, preview, import, drag, download.
- Optional sound feedback for navigation and assistant activity.
- A microphone choice, and recording tests for the microphone, the camera and the screen.

## Models and where they are chosen

| Used for                              | Setting                                                         | Route                   | Model type                        |
| ------------------------------------- | --------------------------------------------------------------- | ----------------------- | --------------------------------- |
| Dictation, live and recorded          | **Settings › Chat**, row **Transcription**                      | `/settings/agent`       | `speech-to-text`                  |
| Voice conversations                   | **Settings › Voice**, row **Voice**                             | `/settings/voice/model` | `realtime-voice`                  |
| Read aloud                            | **Settings › Chat**, row **Speech synthesis**                   | `/settings/agent/voice` | `text-to-speech`                  |
| Images from the `media` tool          | **Settings › Chat**, section **Models**, row **Image**          | `/settings/agent/image` | `text-to-image`                   |
| Videos                                | **Settings › Chat**, section **Models**, row **Video**          | `/settings/agent/video` | `text-to-video`                   |
| Music and sound effects               | **Settings › Chat**, section **Models**, row **Music**          | `/settings/agent/music` | `text-to-audio`                   |
| Images and spoken files in the editor | **Settings › Editor**, rows **Image model** and **Voice model** | `/settings/editor`      | `text-to-image`, `text-to-speech` |

The models come from provider plugins; [PROVIDERS.md](PROVIDERS.md) lists the model types and [DYNAMIC_PROVIDERS.md](DYNAMIC_PROVIDERS.md) the protocol ids a plugin can declare for each. A model's own options (voice, size, length and so on) are shown only when the plugin marks the model's documentation as verified. Choosing another model clears the options of the one before. Inputs that carry content, such as the prompt, a reference image or lyrics, are not offered as options.

Two labels are easy to confuse. **Settings › Voice** is the page for voice conversations. The text-to-speech model that reads messages aloud is the row **Speech synthesis** on **Settings › Chat**, although its route ends in `/voice`.

## Dictation

### One setting, two modes

The button **Dictate** (microphone) sits in the prompt of the home chat and of the Bots window. One model serves it: the **Transcription** row on **Settings › Chat** ("Speech-to-text transcription"). What the chosen model can do decides the mode.

| The model declares   | Mode                                                                  | What you see                                              |
| -------------------- | --------------------------------------------------------------------- | --------------------------------------------------------- |
| `stream`             | Live: the words are written at the cursor while you speak             | "Connecting…", then "Listening", at the end "Finishing…"  |
| `batch` only         | Recorded: the app records first and writes the text after you confirm | "Recording", then "Transcribing…"                         |
| neither, or no model | None: the button is disabled                                          | "Choose a speech-to-text provider and model in Settings." |

While dictating the prompt shows a red dot, the status, a moving waveform, the elapsed time and two round buttons, **Cancel dictation** (X) and **Confirm dictation** (check). In a bot's chat the bot's own **Transcription model** (set in the bot editor) is used when the bot has one, otherwise the model from Settings. A recorded dictation is held in memory as one sound file, sent once to the model and not kept. Dictation cannot start while the assistant is answering ("Wait for the current response to finish.").

### How it ends

- **Confirm dictation** keeps the text. **Cancel dictation** or Escape throws it away.
- After you have spoken, 2.5 seconds of silence confirm by themselves. When nothing is said for 10 seconds, the dictation is cancelled.
- Sending the message while a live dictation runs waits for the last words, then sends.
- Opening another chat or another page ends the dictation as **Confirm dictation** does. Words that arrive afterwards go to the draft of the chat they were spoken in.
- When the speech service does not answer within 30 seconds after the end of a live dictation, the prompt says "The speech service did not answer. The text it wrote so far is kept."

### Shortcuts

| Label in **Settings › Shortcuts** | macOS | Windows and Linux |
| --------------------------------- | ----- | ----------------- |
| **Start or stop dictation**       | ⌘⇧D   | Ctrl+Shift+D      |
| **Dictate into the terminal**     | ⌘⇧M   | Ctrl+Shift+M      |

**Start or stop dictation** first brings the prompt back: it closes an open app page and the terminal, and from a page that is not a chat it opens the chat. Pressed again, it confirms. While a terminal has the focus the terminal's own keys win: on macOS ⌘⇧D splits the terminal down, and on Windows and Linux every app shortcut goes to the program in the terminal.

### Microphone and language

**Settings › General › Microphone, camera and screen › Microphone** (`/settings/general/media/microphone`) holds both choices.

- **Microphone** ("Used for voice chat and dictation"): **System default**, shown with the name of the current device, or one of the inputs the system lists. Dictation, voice conversations and recordings open exactly the chosen device. When it is unplugged the row shows **Microphone unavailable** and the system default is used. The same choice is in the **Microphone** submenu of the tray menu and of the application menu.
- **Dictation language**: **Automatic**, **English** or **Italiano**. With **Automatic**, live dictation sends the first two letters of the system language, and recorded dictation sends no language and leaves it to the model. The choice is kept with the window's local data, not in the settings file.

The app has no switch that turns the microphone off. Whether it may be used is decided by the operating system's permission; see [PERMISSIONS.md](PERMISSIONS.md).

### Dictation into a terminal

Each terminal pane carries a small box over its bottom right corner with the button **Dictate**. While it listens the button reads **Stop**, an X (**Cancel dictation**) appears beside it, and the box shows "Listening 0:05" or "Recording 0:05", then "Transcribing…". With several panes open the box shows only on the pane under the pointer, or while it works or reports an error.

What was said is pasted where one types once the dictation ends, followed by a space. It is never followed by Enter, so nothing runs by itself. The mode, the automatic end after silence and the language are the same as in the prompt. A terminal always uses the model from Settings, also when it belongs to a bot. See [TERMINAL.md](TERMINAL.md) for the terminal itself.

## Voice conversations

### Starting one

The button **Voice** (wave icon) at the right of the prompt on the home chat page starts a spoken conversation in the open chat. The Bots window has no such button. The prompt is replaced by a bar with an animated orb, a status and a timer.

| Part of the bar   | Labels                                                                                                               |
| ----------------- | -------------------------------------------------------------------------------------------------------------------- |
| Status            | "Starting…", "Checking microphone…", "Connecting…", "Listening", "Thinking…", "Speaking", "Ending…", "Voice stopped" |
| Microphone button | **Disable microphone** and **Enable microphone**; the status then reads "Microphone off"                             |
| Other buttons     | **Continue as text**, **End**; after an error **Close**                                                              |
| After an error    | The message, and the links **Open voice settings** or **Open microphone settings**                                   |

What you say and what the assistant answers appear in the chat as messages while the conversation runs. Speak while the assistant talks or thinks and it stops; the part it had already said is kept. One conversation runs per window. It ends with **End**, and also when the chat or the page changes, when its window closes, when the app quits, and when the app goes on in the background without windows.

Without a usable model the bar says "Configure a supported realtime voice provider and model in Settings." Without audio capture it says "Realtime voice is not supported in this environment."

### What the assistant knows, and where a conversation is saved

The conversation starts with the open chat as context: its last 64 messages, cut to 48,000 characters, plus what memory finds for the last 10 of them. A conversation started from an anonymous chat is anonymous too: it uses no memory and has no `profile` tool.

Each conversation is saved as a session of its own, of the type `voice`, in the same sessions folder as the chats ([AGENT.md](AGENT.md) describes the files). Nothing is written until something is said. The chat it was started from is only read; the conversation is not written into that chat's file.

- **Continue as text** ends the conversation, turns its saved session into an ordinary chat and opens it, so you go on in writing with the spoken transcript. The messages of the chat it was started from are not copied into it.
- **Settings › Voice › Voice history** (`/settings/voice/history`, "Previous Voice sessions.") lists the saved conversations with title and date. A row can be deleted, not opened. The page menu has **Open chat history folder** and **Clear history**, which asks before it deletes them all.

The text the app sends into a conversation (instructions, history, remembered context, tool results) has the values that **Settings › Privacy** keeps from models replaced by placeholders. Your voice is audio and reaches the provider as spoken. See [PRIVACY.md](PRIVACY.md).

### Tools in a conversation

The assistant can use tools while you talk, one at a time. It gets fewer than in a written chat.

|                                                                                                         | Tools                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Given (each can be set to **Deny** except `profile`; `search_web` only when a search service is set up) | `read`, `write`, `edit`, `patch`, `bash`, `process`, `search_web`, `fetch_web_page`, `use_web_browser`, `application`, `channels`, `profile`, `task` |
| Added by the app                                                                                        | `confirm_action`, which carries a spoken yes or no to a waiting approval                                                                             |
| Never given                                                                                             | `media`, `knowledge`, `memory`, `skill`, `subagent`, `bot` and every bot function, `plugin_tool`, `ask`, model tools (`mdl__…`), MCP tools           |

**Settings › Voice › Tools** (`/settings/voice/tools`) is the same page as the chat's tools page, filtered for voice, with **Allow**, **Ask** or **Deny** per tool. Until you change them, a tool that only reads is allowed and a tool that writes, runs a command or reaches an outside service asks first. A voice model on the `live` protocol gets no tools at all. `use_web_browser` makes the browser pane show. [TOOLS.md](TOOLS.md) describes each tool.

### Approvals by voice

When a tool needs approval, the assistant asks aloud and the approval card appears in the voice bar.

- A spoken yes or no settles one kind of approval only: a write outside a trusted location. A yes counts only when you were heard speaking after the question.
- Every other approval needs a button on the card. The assistant is told to say so, and the card stays open.
- An action on a web page (`use_web_browser` with `act`, other than hover, wait and scroll) always waits for a click, because a microphone hears everyone in the room.
- Approvals that are still open when the conversation ends are refused.

[PERMISSIONS.md](PERMISSIONS.md) explains approvals and trusted locations.

### Model, voice and cost

Without a saved choice a conversation uses the default provider for voice models, then the model the plugin marks as default, else the first one. The provider needs a key. A voice selector appears on `/settings/voice/model` only for a model whose documentation is verified and that lists its voices; a saved voice that the model no longer lists falls back to the model's default, else to the first one.

The app speaks six voice protocols: `realtime`, `realtime-flat`, `realtime-beta`, `live`, `bidi` and `agent`. It captures and plays 16-bit PCM sound at 24,000 Hz, mono. The provider's side decides when your turn is over; where the app sets the pause it is 1.2 seconds (`realtime`, `realtime-flat`, `live`) or 0.8 seconds (`realtime-beta`).

With a voice model of the Kucedr account, the account's server issues a short-lived key, the sound then goes straight to the model provider (OpenAI), and the usage of each answer is counted against the account; see [CLOUD.md](CLOUD.md). For a model with a price list the app computes a cost in US dollars from the text, audio and image tokens the provider reports for each answer, cached ones priced apart, and stores it with the conversation.

## Read aloud

The speaker button under an assistant message, **Read message aloud**, plays the message with the **Speech synthesis** model. On a bot's reply the button shows after the reply's header was opened.

- The message is turned from Markdown into plain text. Values hidden from models are spoken by kind and number, such as "email 1" or "secret 1".
- Only the first 4,096 characters are read.
- The whole sound is fetched and then played. There is no streaming, no pause and no stop; the button is disabled while it plays ("Reading message aloud").
- An error colours the button red and becomes its tooltip.

## Generated media

### The media tool

The assistant makes media with the tool `media`, shown as **Create media** ("Images, videos, music and sound effects generated from prompts.") on **Settings › Chat › Tools**, with its own **Allow**, **Ask** or **Deny**. Until you change it, it is allowed.

| Input                     | Meaning                                                                           |
| ------------------------- | --------------------------------------------------------------------------------- |
| `kind`                    | `image`, `video` or `sound` (music or a sound effect)                             |
| `prompt`                  | What to make                                                                      |
| `count`                   | Images only: 1 to 3, default 1                                                    |
| `directory`               | Optional folder: relative to the workspace folder, absolute, or starting with `~` |
| `image`, `video`, `sound` | The options of the chosen model for that kind, when its documentation is verified |

- Files go to the Library unless a `directory` is given. Writing to another folder asks for write access like any other write.
- Names are `image-<time>-<id>.<ext>`, `video-…` and `sound-…`; several images are `image-1-…`, `image-2-…`. A file type the app does not know is saved as `.bin`.
- Images are shown in the reply. When some of several images fail, the others are returned with a line that says how many were made.
- An option that takes a file address may name a local file instead of a web address. The file is read, subject to the usual read permission, and sent with the request: at most 20 MiB, and one of jpg, jpeg, png, webp, gif, mp3, wav, ogg, m4a.
- A call is stopped after 10 minutes. Protocols that poll for the result ask every 2 seconds for an image, for up to 4 minutes, and every 5 seconds for a video. A video larger than 256 MiB is refused.
- A chat run makes at most 3 paid tool calls. A video or a sound counts as one each; images do not count.
- Speech is not a kind of this tool. Spoken files are made in the editor, and messages are read with **Read message aloud**.

The tool is not given to voice conversations or to background tasks ([TASKS.md](TASKS.md)). A bot can be given its three functions as separate tools, `create_image`, `create_video` and `create_sound` ([BOTS.md](BOTS.md)).

### In the editor and for a bot's picture

The **AI writing** bar of the workspace document editor has a **Generation type** of **Text**, **Image** or **Voice** ([ui/WORKSPACE.md](ui/WORKSPACE.md)).

- **Image** draws from the instruction, and from the selected text when there is one, with the **Image model** and the **Default aspect ratio** of **Settings › Editor**. Without a model: "Select a workspace image model first."
- **Voice** turns the selected text, or the text before the prompt, into a sound file with the **Voice model** and the **Default voice** of **Settings › Editor**. Text over 4,096 characters is refused: "This text is too long to convert to voice…".

Both results are saved in the Library (`image-…`, `voice-…`) and inserted into the document. **Generate** in the bot editor draws a bot's picture the same way, with the editor's image model or, without one, the app's image model. Prompts sent this way pass the same hiding of values as a chat message. Plugin app windows can ask for images, sounds, videos and spoken files the same way, and those files are saved in the Library too ([APPS.md](APPS.md)).

### Cost

After each call the `media` tool records the model and a cost computed from the model's price list: per request when the plugin gives a request price, otherwise per image or per second of the requested length. A model without a price list, and an image model billed by tokens, get no cost. The cost counts in the chat's usage. Read aloud, dictation and media made in the editor or for a bot's picture are not added to the usage figures the app keeps for a chat; the provider still bills them.

## Recordings

There is no record button. A recording starts when you ask the assistant, through the `application` tool.

| Action                 | What it does                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `record_start`         | Starts a recording of `source` `microphone`, `camera` or `screen` and returns at once with an id and the file path |
| `record_status`        | Reports the state; with `wait` it waits for the end, up to 9 minutes                                               |
| `record_stop`          | Stops and saves                                                                                                    |
| `record_select_source` | Shows a card ("Choose a screen to record") with up to 64 screens and windows to pick from                          |

- Every start asks for approval. An app window must be open, because the capture happens there.
- `duration` is in seconds, at most 600. Without it the recording runs until it is stopped.
- For the screen, the targets `full_screen`, `workspace` and `application` start at once. Without a target the assistant gets the list of sources and asks you to pick one.
- The file is `<source>-<timestamp>.webm`, or a name the assistant gives that ends in `.webm`, in the Library or in a `directory` that then needs write access. An existing file is never overwritten.
- A recording belongs to the chat that started it. Another chat cannot read or stop it.
- A recording without a duration that was started in a voice conversation is stopped and saved when the conversation ends.

| Rule             | Value                                                                                                                                        |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Format           | WebM only: Opus sound, VP9 or VP8 video                                                                                                      |
| Microphone       | Sound only                                                                                                                                   |
| Camera           | Video, with microphone sound when the microphone can be opened                                                                               |
| Screen           | Video of the chosen screen or window, aimed at 1920×1080 and 30 frames per second, with microphone sound when the app may use the microphone |
| At the same time | One recording per kind                                                                                                                       |
| Largest file     | 256 MiB; the recording then stops with "Stopped at the 256 MB limit. Everything recorded before it is saved."                                |
| At quit          | The app waits up to 1.5 seconds to save what was recorded                                                                                    |
| States           | selecting, recording, stopping, saving, completed, cancelled, error                                                                          |

macOS asks for the microphone and the camera, and the screen needs the Screen Recording permission. On Windows a blocked microphone or camera gives a message that says where to allow it. On Linux with Wayland the system's own picker chooses the screen. See [PERMISSIONS.md](PERMISSIONS.md).

## The Library

### Where it is and what is shared

| Workspace                                 | Library folder                  |
| ----------------------------------------- | ------------------------------- |
| Every workspace that is not a sealed case | `~/.kucedr/library`             |
| A sealed case                             | `~/.kucedr/sealed/<id>/library` |

The Library is not per workspace: all workspaces that are not sealed cases show the same folder. A sealed case starts with an empty Library of its own, and deleting the case deletes it; see [WORKSPACES.md](WORKSPACES.md). The development build keeps its data under `~/.kucedr_debug`. The page lists the folder with all its sub-folders and leaves out system litter such as `.DS_Store` and names that start with `._`. Files put into the folder with the file manager show up too, the next time the page is opened.

### The page

**Library** in the left sidebar, or the command menu, opens `/library` ("Browse every file stored in Kucedr's local library."). The page is drawn in the place of the chat ([ui/HOME.md](ui/HOME.md)).

| Control                      | What it does                                                                                                                                                               |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Collections** and **List** | The two views. **Collections** shows cards, folders under **Collections** and files under **Items**. **List** is a table that sorts by **Name**, **Size** and **Modified** |
| A collection card            | Up to 4 pictures or videos from inside it as a cover, and "N items"                                                                                                        |
| **Search files**             | Narrows the open collection by file name                                                                                                                                   |
| **Filter**                   | "Type is" **Images**, **Documents** or **Media**, judged by the file extension; **Remove filter** clears it                                                                |
| **New collection**           | Creates a folder in the open collection                                                                                                                                    |
| **Upload file**              | Opens a file dialog; several files can be chosen                                                                                                                           |
| **Open Folder**              | Opens the Library folder in the file manager                                                                                                                               |
| **Edit** and **Done**        | In **List** only: show and hide the checkboxes                                                                                                                             |
| **Load more files**          | Files are shown 48 at a time; more load as you scroll down, or with this button                                                                                            |

A collection is a folder, and collections can lie inside collections. A breadcrumb shows the path of the open one. A collection name may not be empty, `.` or `..`, and may not contain `/`, `\` or `:`.

### Adding, previewing, moving, deleting

- **Add.** **Upload file**, or drop files on the page ("Drop files to upload"). Files are copied into the open collection, never moved. A name that exists gets " (2)", " (3)" and so on. Only files are taken, not folders. A file that already lies inside the open collection is not copied again.
- **Preview.** A click on a file, or **Preview** in its context menu, opens a viewer. Pictures are shown, videos (mp4, mov, webm, m4v) and sound files play, a PDF is shown in a frame; any other file shows its icon. **Previous file**, **Next file** and the left and right arrow keys step through the files of the open collection; the arrow keys do not step while a player or the PDF has the focus.
- **Drag.** Drag a file or a collection onto a collection, or onto a parent in the breadcrumb, to move it. Dragging one of several selected files moves them all. A move never overwrites, and a collection cannot be moved into itself.
- **Select.** In **List**, **Edit** shows checkboxes for files. The bar "N selected" offers **Start chat** (a new chat with the files attached), **Download**, **Delete** and, under **More actions**, **Move to parent folder** and **Open Folder**.
- **Download.** One file is copied through a save dialog. Several are copied into a folder you pick, with their sub-folders, and the copy is refused when a name is already there.
- **Delete.** The context menu (**Delete …**), the row menu of the list (**Copy path**, **Delete**) or the selection bar. The app asks first ("Delete "…" from the library? This cannot be undone."); deleting a collection deletes everything inside it.

### Library files in chats and documents

- The prompt's attach menu has **From Library**, which opens **Add from Library** with a flat list of all files. An attachment points at the file in the Library; it is not copied.
- **Insert from library** in the document editor links a picture from the Library and copies any other file next to the document.
- The bot editor's **Library** list offers the Library's pictures for a bot's picture.

### What the Library lacks

- No rename, for files or collections.
- No bin and no undo: a deleted file is gone.
- Search and filter look at the open collection only, not at the collections inside it.
- Selection exists in **List** only and covers files, not collections.
- No tags and no notes: the Library is a folder, and the page shows what is in it.
- The preview does not show text or office documents.

## Sound feedback

**Settings › General**, row **Sound feedback** ("Play subtle sounds for messages, assistant activity and navigation."), also a checkbox **Sound feedback** in the application menu. It is off until you turn it on.

| Sound    | When                                                                |
| -------- | ------------------------------------------------------------------- |
| Click    | Navigation, sending a message, the end of an answer, a theme change |
| Thinking | The assistant starts to work                                        |
| Tool     | Each tool call                                                      |

The three sounds are short files bundled with the app in `resources/sounds`. The same sound is not played twice within 80 milliseconds.

## Settings and tests

| Where                                    | What                                                                                                                              |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Settings › Chat** (`/settings/agent`)  | **Speech synthesis**, **Transcription**; section **Models** with **Music**, **Image**, **Video**; **Tools** with **Create media** |
| **Settings › Voice** (`/settings/voice`) | **Voice** (model and voice), **Tools**, **Voice history**                                                                         |
| **Settings › Editor**                    | **Image model**, **Default aspect ratio**, **Voice model**, **Default voice**                                                     |
| **Settings › General**                   | **Sound feedback**; section **Microphone, camera and screen** with **Microphone**, **Camera**, **Screen**                         |
| **Settings › Shortcuts**                 | **Start or stop dictation**, **Dictate into the terminal**                                                                        |

Each of the three pages `/settings/general/media/microphone`, `/camera` and `/screen` has a **Recording test** ("Record a short sample and play it back to confirm it works."): **Start test**, **Stop**, **Record again**, then **Recorded sample** with a player. On macOS each page also shows the **System permissions** block for its permission; on Windows only the microphone and camera pages show it, and on Linux none does. Camera and screen show a live preview. The screen test adds microphone sound when the app may use the microphone, and otherwise says "Screen recording will continue without microphone audio. Allow microphone access to include it." A test sample stays in memory; it is not saved and does not reach the Library.

The tests cover the devices, not the models. Settings has no test button for the transcription, speech synthesis or voice model; try them in a chat. [ui/SETTINGS.md](ui/SETTINGS.md) describes the Settings pages as a whole.

## Limits

| Limit                                              | Value                                                                                           |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Silence that confirms a dictation                  | 2.5 seconds after speech                                                                        |
| Dictation with nothing said                        | Cancelled after 10 seconds                                                                      |
| Wait for the speech service after a live dictation | 30 seconds                                                                                      |
| Sound of one recorded dictation                    | 64 MiB as base64, about 48 MiB of sound                                                         |
| Dictation languages that can be fixed              | English, Italian                                                                                |
| Voice conversations                                | One per window; on the home chat page only                                                      |
| Connecting a voice conversation                    | 15 seconds                                                                                      |
| Chat context given to a voice conversation         | 64 messages, 48,000 characters                                                                  |
| Tools in a voice conversation                      | 8 web calls per spoken turn, 100 tool calls and 2,000,000 bytes of tool output per conversation |
| Read aloud                                         | 4,096 characters, no stop                                                                       |
| Images per `media` call                            | 3                                                                                               |
| A `media` call                                     | 10 minutes                                                                                      |
| Paid tool calls in a chat run                      | 3, images not counted                                                                           |
| Generated video                                    | 256 MiB                                                                                         |
| Local file sent with a media request               | 20 MiB                                                                                          |
| Timed recording                                    | 600 seconds                                                                                     |
| Recording file                                     | 256 MiB, WebM only                                                                              |
| Library files shown at once                        | 48, then 48 more on scrolling or with **Load more files**                                       |

Not there: a voice conversation in the Bots window, the `media` tool in voice conversations and background tasks, a speech kind in the `media` tool, a record button, and renaming in the Library. Proposals for this area are kept in [roadmap/VOICE.md](roadmap/VOICE.md).

## Implementation reference

| Subject                                 | Files                                                                                                                                                                                                                                                                                |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Dictation in the prompt                 | `src/renderer/src/pages/home/hooks/` (`useVoiceInput.ts`, `useRealtimeDictation.ts`, `useAudioRecorder.ts`, `useSilence.ts`, `mode.ts`, `language.ts`), `src/renderer/src/pages/home/components/VoiceButton.tsx`, `src/shared/stt_transcription.ts`, `src/main/models/adapters/stt/` |
| Dictation in a terminal                 | `src/renderer/src/pages/home/terminal/Dictate.tsx`, `useDictate.ts`                                                                                                                                                                                                                  |
| Shortcuts                               | `src/shared/app_types.ts`, `src/main/shortcuts.ts`                                                                                                                                                                                                                                   |
| Voice conversations                     | `src/renderer/src/pages/home/Voice.tsx`, `src/renderer/src/pages/home/hooks/useRealtimeVoice.ts`, `src/main/agent/realtime_voice/`, `src/main/models/adapters/realtime_voice/`, `src/main/ipc/realtime_voice.ts`, `src/shared/realtime_voice.ts`, `src/main/mask/voice.ts`           |
| Tool profile and approvals in voice     | `src/shared/agent_tools.ts`, `src/main/agent/permissions/decide.ts`, `src/main/agent/runner/run_tool_call.ts`                                                                                                                                                                        |
| Read aloud                              | `src/renderer/src/pages/home/hooks/useReadMessageAloud.ts`, `src/main/mask/spoken.ts`, `src/shared/speech_types.ts`, `src/main/models/adapters/tts/`                                                                                                                                 |
| Media tool                              | `src/main/agent/tools/media/`, `src/main/shared/media.ts`, `src/main/shared/media_directory.ts`, `src/main/agent/permissions/media_access.ts`, `src/main/agent/execution/budget.ts`                                                                                                  |
| Media models                            | `src/main/models/selection.ts`, `src/main/models/adapters/tti/`, `ttv/`, `tta/`, `src/renderer/src/pages/settings/pages/assistant/`                                                                                                                                                  |
| Media from the editor and other windows | `src/main/ipc/models.ts`, `src/renderer/src/pages/workspace/Toolbar.tsx`, `src/renderer/src/pages/home/bots/Edit.tsx`                                                                                                                                                                |
| Recordings                              | `src/main/agent/tools/application/`, `src/main/recorder/`, `src/main/agent/recordings/`, `src/renderer/src/lib/recorder.ts`, `src/shared/recorder_types.ts`                                                                                                                          |
| Library                                 | `src/main/library/`, `src/main/ipc/library.ts`, `src/main/workspaces/build.ts`, `src/renderer/src/pages/library/`                                                                                                                                                                    |
| Sound feedback                          | `src/renderer/src/lib/sounds/`, `resources/sounds/`                                                                                                                                                                                                                                  |
| Settings pages                          | `src/renderer/src/pages/settings/pages/voice/`, `src/renderer/src/pages/settings/pages/general/media/`, `src/renderer/src/lib/microphone/`                                                                                                                                           |
