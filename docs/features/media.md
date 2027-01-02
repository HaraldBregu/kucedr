# Media generation and Library

The assistant makes images, videos, music and sound effects with models from provider plugins, and records the microphone, the camera or the screen on request. What is made lands in the Library, a folder of files that the app also shows as a page. Recordings, the Library and sound feedback need no model.

## Generated media

Guide: [Voice, media and the Library](../MEDIA.md)

- **Create media.** The assistant's tool `media`, shown as **Create media** on **Settings › Chat › Tools** with its own **Allow**, **Ask** or **Deny**, makes one to three images, one video, or music or a sound effect from a text prompt. It is meant for an explicit request of the user.

| Input                     | Meaning                                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------- |
| `kind`                    | `image`, `video` or `sound` (music or a sound effect)                                    |
| `prompt`                  | What to make                                                                             |
| `count`                   | Images only: 1 to 3, default 1                                                           |
| `directory`               | Optional folder: relative to the workspace folder, absolute, or starting with `~`        |
| `image`, `video`, `sound` | The options of the chosen model for that kind, when its documentation is marked verified |

- **Models.** **Settings › Chat**, section **Models**, keeps one model each under **Music**, **Image** and **Video**, with the model's own options (size, length and so on); inputs that carry the content itself, such as the prompt, reference images or frames, are not offered there. An adapter is chosen by the protocol in the model's manifest, and the provider always needs an API key.
- **Files.** Files go to the Library unless a `directory` is given; another folder asks for write access like any other write. Names are `image-<time>-<id>.<ext>`, `video-…` and `sound-…`, several images are `image-1-…`, `image-2-…`, and a file type the app does not know is saved as `.bin`. Images are shown in the reply, and the tool returns the path of every file. When some of several images fail, the others are returned with a line that says so.
- **Local files in options.** An option that takes a file address may name a local file instead of a web address. The file is read under the usual read permission and sent with the request; it must be a jpg, jpeg, png, webp, gif, mp3, wav, ogg or m4a file.
- **Who gets the tool.** Chats of the assistant. Voice conversations and background tasks do not get it. A bot can be given its three functions as separate tools, `create_image`, `create_video` and `create_sound`, see [Bots](../BOTS.md).
- **Cost.** After each call the tool records the model and a cost computed from the model's price list: per request when the manifest gives a request price, otherwise per image or per second of the requested length. The cost counts in the chat's usage.
- **In the editor and for a bot's picture.** The **AI writing** bar of the Workspace editor has a **Generation type** of **Text**, **Image** or **Voice**: **Image** draws from the instruction with the editor's **Image model**, and **Voice** turns the selected text, or the text before the prompt, into a sound file with its **Voice model** and refuses text over 4,096 characters. **Generate** in the bot editor draws a bot's picture with the same **Image model**, or with the **Image** model of **Settings › Chat** when the editor has none. The results are saved in the Library (`image-…`, `voice-…`). See [Workspace page](../ui/WORKSPACE.md).
- **From plugin apps.** A plugin app can ask for an image, a spoken file, a sound or a video directly, and the result is saved in the Library too. See [Apps](../APPS.md).

| Limit                                               | Value                                                                               |
| --------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Images per call                                     | 3                                                                                   |
| One call                                            | 10 minutes                                                                          |
| Paid tool calls in one run                          | 3; a video, a sound or a call of a model tool counts as one, images are not counted |
| Waiting for an image from a provider that is polled | 120 checks, 2 seconds apart (4 minutes)                                             |
| Waiting for a video from a provider that is polled  | 120 checks, 5 seconds apart (10 minutes)                                            |
| Generated video                                     | 256 MiB; a larger one is refused                                                    |
| Local file sent with a request                      | 20 MiB                                                                              |
| Source image passed by a plugin app                 | 18 MiB; JPEG, PNG or WebP; only for a model that declares an image attachment       |

### Not connected

- Speech is not a kind of the `media` tool. Spoken files are made in the Workspace editor, and messages are read with **Read message aloud**.
- No page of the app makes a video or a sound outside the `media` tool. There are no dedicated image, video or audio studio pages.
- The **Image** row says "Model used to generate or edit images." No page of the app sends an image to edit; the `media` tool passes pictures only through the options a model documents.

## Recordings

Guide: [Voice, media and the Library](../MEDIA.md)

- **Started by the assistant.** There is no record button. A recording starts when the user asks the assistant, through the `application` tool, and runs in the background while the chat goes on.

| Action                 | What it does                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `record_start`         | Starts a recording of `source` `microphone`, `camera` or `screen` and returns at once with an id and the file path |
| `record_status`        | Reports the state; with `wait` it waits for the end, up to 9 minutes                                               |
| `record_stop`          | Stops and saves                                                                                                    |
| `record_select_source` | Lets the user pick one of up to 64 screens and windows                                                             |

- **Approval and window.** Every start asks for approval. An app window must be open, because the capture happens there.
- **Duration.** `duration` is in seconds, at most 600. Without it the recording runs until it is stopped. A recording without a duration that was started in a voice conversation is stopped and saved when the conversation ends.
- **Screen.** The targets `full_screen`, `workspace` and `application` start at once. Without a target the assistant gets the list of sources and the user picks one.
- **File.** `<source>-<timestamp>.webm`, or a name the assistant gives with the `.webm` extension, in the Library, or in a `directory` that then needs write access. An existing file is never overwritten.
- **Owner.** A recording belongs to the chat that started it. Another chat cannot read or stop it.
- **System permissions.** macOS asks for the microphone and the camera, and the screen needs the Screen Recording permission. On Windows a blocked microphone or camera gives a message that says where to allow it. On Linux with Wayland the system's own picker chooses the screen. See [Permissions](../PERMISSIONS.md).

| Rule                        | Value                                                                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Format                      | WebM only: Opus sound, VP9 or VP8 video                                                                                               |
| Microphone                  | Sound only, from the microphone chosen in Settings                                                                                    |
| Camera                      | Video, with microphone sound when the microphone can be opened                                                                        |
| Screen                      | Video of the chosen screen or window, with microphone sound when the app may use the microphone. Sound of the system is not recorded. |
| At the same time            | One recording per kind                                                                                                                |
| Largest file                | 256 MiB; the recording then stops with "Stopped at the 256 MB limit. Everything recorded before it is saved."                         |
| Data on its way to the file | Written every second, in chunks of at most 8 MiB, at most 8 waiting                                                                   |
| At quit                     | The app waits up to 1.5 seconds to save what was recorded                                                                             |
| States                      | selecting, recording, stopping, saving, completed, cancelled, error                                                                   |

### Media settings

- **Microphone.** **Settings › General › Microphone, camera and screen › Microphone**, row **Microphone** ("Used for voice chat and dictation"), lists **System default** and each input; the tray menu and the application menu have a **Microphone** submenu too. The choice serves voice conversations, dictation and recordings. A chosen device that is unplugged shows as **Microphone unavailable** and the system default is used. The app has no switch that turns the microphone off; the system permission decides. The same page has **Dictation language**, see [Voice input and playback](conversation.md#voice-input-and-playback).
- **Recording test.** Each of the pages `/settings/general/media/microphone`, `/settings/general/media/camera` and `/settings/general/media/screen` has a **Recording test** ("Record a short sample and play it back to confirm it works."): **Start test**, **Stop**, **Record again**, then **Recorded sample** with a player. Camera and screen show a live preview, and the screen test adds microphone sound when the app may use the microphone. A sample stays in memory: it is not saved and does not reach the Library.
- **Tests cover devices.** Settings has no test button for the transcription, speech synthesis or voice model.
- **Sound feedback.** **Settings › General**, row **Sound feedback** ("Play subtle sounds for messages, assistant activity and navigation."), also a checkbox **Sound feedback** in the application menu; off until the user turns it on. Three short files that ship with the app play: a click for navigation, sending a message, the end of an answer and a theme change, a second sound when the assistant starts to work, and a third at each tool call. The sounds of sending, working, tool calls and the end of an answer play for chats on Home only, not in the bots window. The same sound is not played twice within 80 milliseconds.

## Library

Guide: [Voice, media and the Library](../MEDIA.md)

- **Folder.** The Library is one folder on disk. It is not per workspace: every workspace that is not a sealed case shows the same folder, and a sealed case has an empty one of its own, see [Workspaces](../WORKSPACES.md). An app started from source keeps its data under `~/.kucedr_debug`. Files put into the folder with the file manager show up too.

| Workspace                                 | Library folder                  |
| ----------------------------------------- | ------------------------------- |
| Every workspace that is not a sealed case | `~/.kucedr/library`             |
| A sealed case                             | `~/.kucedr/sealed/<id>/library` |

- **What lands there.** Generated images, videos and sounds (`image-…`, `video-…`, `sound-…`), spoken files from the editor (`voice-…`), recordings (`<source>-<timestamp>.webm`), captures of the browser tool (`browser-…`, see [Browser](../BROWSER.md)) and the files the user adds.
- **Page.** **Library** in the Home sidebar, or the command menu, opens `/library` in the place of the chat. The views are **Collections**, with cards, and **List**, a table that sorts by **Name**, **Size** and **Modified**. A collection is a folder, collections can lie inside collections, and a breadcrumb shows the open one. A collection's card shows up to 4 pictures or videos from inside it and the number of items. Files are shown 48 at a time, then **Load more files**. **Open Folder** opens the Library in the file manager.
- **Search and filter.** **Search files** narrows the open collection by file name. **Filter** offers "Type is" **Images**, **Documents** or **Media**, judged by the file extension; **Remove filter** clears it.
- **Adding.** **Upload file**, or dropping files on the page ("Drop files to upload"), copies files into the open collection; they are never moved. A name that exists gets " (2)", " (3)" and so on, only files are taken, not folders, and a file that already lies in the Library is not copied again. **New collection** creates a folder; its name may not be empty, `.` or `..`, and may not contain `/`, `\` or `:`.
- **Preview.** A click on a file, or **Preview** in its context menu, opens a viewer. Pictures are shown, videos (mp4, mov, webm, m4v) and sound files play, and a PDF is shown in a frame. **Previous file**, **Next file** and the left and right arrow keys step through the files, except while a player, the PDF or a text field has the focus.
- **Move and select.** Dragging a file or a collection onto a collection, or onto a parent in the breadcrumb, moves it. A move never overwrites, and a collection cannot be moved into itself. In **List**, **Edit** shows checkboxes for files; the bar "N selected" offers **Start chat** (a new chat with the files attached), **Download**, **Delete** and, under **More actions**, **Move to parent folder** and **Open Folder**.
- **Download and delete.** **Download** copies one file through a save dialog, or several into a folder the user picks, and refuses when a name is already there. Deleting asks first ("Delete "…" from the library? This cannot be undone."), and deleting a collection deletes everything inside it. A row of the list also has **Copy path**.
- **In chats and documents.** The prompt's attach menu has **From Library**, which opens **Add from Library** with a flat list of all files; a file can also be dragged from the Library page onto the prompt. An attachment points at the file in the Library and is not copied. **Insert from library** in the Workspace editor and **Choose from the library** in the bot editor take files from it as well.

### Not connected

- No rename, for files or collections.
- No bin and no undo: a deleted file is gone.
- Selection exists in **List** only and covers files, not collections.
- The preview does not show text or office documents.
