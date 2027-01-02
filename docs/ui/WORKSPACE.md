# Workspace page

The Workspace page, on `/workspace`, shows the files of the window's workspace. A tree of the folder is on the left, the open file is in the middle, and the app's browser can stand on the right. Markdown files open in an editor with formatting, tables, pictures and AI actions. Code and text files open in a code editor. Word documents, spreadsheets, PDFs, pictures, audio and video open in readers. Everyone who keeps files in a workspace meets this page. The interface calls it **Workspace**; some other texts of the app call it Files.

What a workspace is, how one is created, what is kept apart per workspace, excluded folders and sealed cases are in [Workspaces](../WORKSPACES.md).

## What you get

- The whole workspace folder as a tree, with create, rename, move, delete, import, export and a filter by name.
- Files found by name from the command menu.
- A Markdown editor with two views, **Text** (formatted) and **Raw** (the source), a slash menu, a toolbar, tables, links, pictures and plugin script blocks.
- AI actions in the Markdown editor that write text, generate a picture or turn text into speech, each with a model of its own.
- A code editor for every other text file, and readers for Word documents, spreadsheets, PDFs, pictures, audio and video.
- Saving without a save step, which never writes over a file that another program changed in the meantime.
- Find in the open file, with replace in Markdown files.
- The app's browser beside the files, so a link in a document opens next to it.

## Opening the page

| Way in                                                                      | What opens                                                   |
| --------------------------------------------------------------------------- | ------------------------------------------------------------ |
| The briefcase button **Workspace** beside **New Chat** in the Home sidebar  | The page, with the file that was open last in this workspace |
| The command menu: the entry **Workspace**, or a file on the **Files** tab   | The page, or that file                                       |
| A link to a workspace file in a chat, in a terminal or in the Activity bell | That file                                                    |
| The address `/workspace?file=<path>`                                        | The file at that path, relative to the workspace folder      |

The header of the page's sidebar has the workspace switcher (**Switch workspace**) and **Back to home**. Under it are the field **Search files** and the **Create** menu. With no file open the page says "Choose a file to view it here." In an empty folder the tree says "Workspace is empty."

The page remembers the last opened file per workspace in the window's local storage. The older addresses `/code/*` and `/settings/workspace` lead here. A file named in a chat can also open beside the chat, in the same viewer and with the same reading options; see [Home](HOME.md).

## File tree

The tree lists the whole workspace folder, folders first and then by name. A click on a folder opens or closes it. A click on a file opens it.

The tree leaves out:

- System files: `.DS_Store`, `.LSOverride`, `.VolumeIcon.icns`, the macOS custom-icon file `Icon`, `Thumbs.db`, `ehthumbs.db`, `ehthumbs_vista.db`, `desktop.ini`, and every name that starts with `._`.
- The folders `.git`, `node_modules`, `.AppleDouble`, `.DocumentRevisions-V100`, `.Spotlight-V100`, `.TemporaryItems`, `.Trashes`, `.fseventsd`, `$RECYCLE.BIN`, `System Volume Information` and `lost+found`.
- The excluded folders of the workspace (see [Workspaces](../WORKSPACES.md)).
- Symbolic links. The file actions refuse them as well.

Other files and folders whose name starts with a dot are shown.

### File actions

| Action                                                                  | Where                                                                                                            | What it does                                                                                                                                                                                |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **New file**, **New folder**                                            | **Create** menu; context menu of a folder, a file or the empty area                                              | An input row appears in the tree. The typed name is used as it is, extension included. A new file is empty and opens at once. From a file's menu the new item goes into that file's folder. |
| **Rename**                                                              | Context menu, double-click, or `F2`                                                                              | Renames in place.                                                                                                                                                                           |
| Move                                                                    | Press and hold an entry for 400 ms, then drag it onto a folder or onto the empty area (the top of the workspace) | Moves the entry. A dragged file that is part of a selection takes the selection with it.                                                                                                    |
| **Delete**                                                              | Context menu, or `Delete` / `Backspace`                                                                          | Deletes for good, after a confirmation.                                                                                                                                                     |
| **Reveal in Finder** (macOS), **Show in file manager** (Windows, Linux) | Context menu                                                                                                     | Shows the entry in the system's file manager.                                                                                                                                               |
| **Import from…**                                                        | **Create** menu, or drop files from the system's file manager onto the tree or a folder                          | Copies files and folders from the computer into the workspace.                                                                                                                              |
| **Move to**, **Copy to**                                                | Context menu                                                                                                     | Sends the entry or the selection to another workspace.                                                                                                                                      |
| **Export ZIP to Downloads**, **Export ZIP to…**                         | Context menu of a folder                                                                                         | Packs the folder into a ZIP file in the Downloads folder or in a folder you pick.                                                                                                           |
| **Move unused assets to Trash**                                         | Context menu of a Markdown file                                                                                  | Clears the pictures and other files beside the document that nothing uses. See [Unused assets](#unused-assets).                                                                             |

A name cannot be empty, cannot be `.` or `..`, and cannot contain `/`, `\` or a NUL character ("Enter a valid name without path separators."). When the name is taken, the action stops with "An item named "…" already exists." This holds for a new item, a rename and a move inside the workspace. A folder cannot be moved into itself.

Before a rename, a move or a transfer to another workspace, an unsaved edit of the open file is saved. When that save fails, the action does not start.

When a Markdown file moves to another folder, the relative links in it (`](...)`) are rewritten so they still point at the same files. Code blocks, inline code, absolute paths, links with a scheme and `#` links are left alone. Links in other files that point at the moved file are not rewritten, and moving a folder rewrites none of the links in the files inside it. Renaming or moving a folder keeps the excluded folders inside it excluded ([Workspaces](../WORKSPACES.md#excluded-folders)).

### What delete means

**Delete** removes the file, or the folder with everything in it, from the disk. Nothing goes to the system's Trash, and the app has no way to bring it back. The confirmation says "Delete {{name}}?" or "Delete {{count}} items", with "This permanently deletes the item and its contents." The workspace folder itself cannot be deleted. A folder that holds an excluded folder is not deleted either; the message says to change the excluded folders in Settings first. The only action on this page that uses the Trash is **Move unused assets to Trash**.

### Several files and the keyboard

`Cmd/Ctrl`-click adds a file to the selection or takes it out. `Shift`-click selects a range of files. Folders are not part of a selection. With several files selected, the context menu offers **Delete {{count}} items**, **Move to** and **Copy to** for all of them.

| Key                   | Effect                                                   |
| --------------------- | -------------------------------------------------------- |
| `↑` `↓` `Home` `End`  | Move through the visible entries                         |
| `→` `←`               | Open or close a folder; `←` on a file goes to its folder |
| `Cmd/Ctrl+A`          | Select all visible files                                 |
| `Esc`                 | Clear the selection                                      |
| `F2`                  | Rename                                                   |
| `Delete`, `Backspace` | Delete the entry or the selection                        |

### Import, and other workspaces

An import is always a copy. When the name is taken, the copy is named with " copy", then " copy 2" and so on. The imported entries are selected afterwards. On Windows and Linux the **Import from…** dialog picks folders only, because the system dialog there cannot pick files and folders at once; files can be dropped onto the tree instead.

**Move to** and **Copy to** are submenus of workspaces when there are several others, otherwise single entries (**Move to {{workspace}}**, **Copy to {{workspace}}**). A workspace whose folder is missing is not offered. The app asks first ("Move {{name}} to {{workspace}}?" or "Copy {{name}} to {{workspace}}?"). The item lands at the top of the other workspace's folder, not at the same sub-path. When the name exists there, a dialog offers **Cancel**, **Replace** and **Keep both**; a replaced item cannot be recovered. A note in the sidebar says "Moving … to …" and then "Moved … to …." for 5 seconds; when the page was left in the meantime, the result comes as a notification. Relative Markdown links are not rewritten by a move to another workspace. A folder that holds an excluded folder is not moved or copied, and an item of the other workspace that holds one of that workspace's excluded folders is not replaced; the message says to change the excluded folders first.

### Export a folder as ZIP

**Export ZIP to Downloads** writes `<folder>.zip` into the Downloads folder. **Export ZIP to…** asks for the folder first. A second export of the same name becomes `<folder> 2.zip`. The app then shows the ZIP in the system's file manager. When the ZIP would land inside the folder of a workspace, a folder that holds an excluded folder is not packed. Single files have no export entry.

### Search and the command menu

**Search files** over the tree narrows it to the files and folders whose name contains the typed text, without regard to case, and opens the folders that hold a match. It does not search inside files. With no match the tree says "No matching files."

The command menu has a **Files** tab. It lists workspace files by name, with the folder beside each. Search starts at 2 characters and shows the 50 best matches; with the tab picked and nothing typed, it shows the first 50 files. A file opens on this page. The menu itself is described in [Desktop](DESKTOP.md).

### Live refresh

One watcher per workspace follows the folder, so changes made by another program, by the assistant or in a terminal show up without a reload. The tree reloads 100 ms after a file or folder appears, disappears or gets a new name. An open text file reloads when it changed on disk and holds no unsaved edit. Spreadsheets, Word documents, PDFs and pictures reload 300 ms after a change. Changes inside `.git`, `node_modules` and the excluded folders are not followed.

## How a file opens

The extension decides.

| Kind           | Extensions                                                                            | Opens as                             | Can be edited |
| -------------- | ------------------------------------------------------------------------------------- | ------------------------------------ | ------------- |
| Markdown       | `.md`, `.markdown`                                                                    | Markdown editor, **Text** or **Raw** | Yes           |
| Text and code  | Every extension not named in this table, and files without one                        | Code editor                          | Yes           |
| Diagram source | `.mermaid`, `.mmd`, `.excalidraw`, `.excalidraw.json`, `.tldr`, `.tldraw`             | Code editor, as text                 | Yes, as text  |
| Word document  | `.docx`                                                                               | Pages                                | No            |
| Spreadsheet    | `.csv`, `.tsv`, `.xls`, `.xlsx`                                                       | Table, one tab per sheet             | No            |
| PDF            | `.pdf`                                                                                | Built-in PDF viewer                  | No            |
| Picture        | `.avif`, `.bmp`, `.gif`, `.ico`, `.jpeg`, `.jpg`, `.png`, `.svg`, `.webp`             | The picture, fitted to the page      | No            |
| Audio          | `.aac`, `.flac`, `.m4a`, `.mp3`, `.oga`, `.ogg`, `.opus`, `.wav`                      | The app's audio player               | No            |
| Video          | `.m4v`, `.mov`, `.mp4`, `.ogv`, `.webm`                                               | Video with the standard controls     | No            |
| Not shown      | `.7z`, `.bin`, `.dmg`, `.doc`, `.exe`, `.gz`, `.jar`, `.rar`, `.tar`, `.wasm`, `.zip` | "This file cannot be previewed."     | No            |

Markdown, text and diagram files open up to 10 MB ("This file is too large to open here. The limit is 10 MB."). A file with NUL bytes or with text that is not valid UTF-8 is refused ("This binary file cannot be displayed as code."). Since every unknown extension counts as text, a binary file with an unusual extension ends in that message. Diagram files are recognised, but nothing draws them: they are edited as text.

## Around the open file

- **Path bar.** The path of the open file stands over the document. Each part opens a small tree of that folder (**Browse workspace root**, **Browse {{name}}**), and a file picked there opens.
- **Header buttons.** **Toolbar** (Markdown in the Text view), **Find in file**, **Full width** (Markdown) and **More actions**. They show for Markdown, text and code files and for spreadsheets.
- **Footer.** The file's size, the word count of a Markdown file, the date and time of the last change, the **Aa** button with the reading options and, for Markdown, the **Raw** / **Text** switch.

The reading options are **Theme** (**System**, **White**, **Warm light**, **Sepia**, **Dark**, **True black**), **Font** (**App font**, Literata, Source Serif, Inter, Atkinson), **Heading font** (**Same as body**, Inter, Literata) and **Text size** (12 to 22 px). They apply to every file and every workspace, and the same options are in [Settings › Editor](#settings--editor). The text size also scales the code editor, Word documents and spreadsheets.

## Markdown editor

### Text and Raw

The **Text** view shows the document formatted and is edited directly; the result is saved back as Markdown. The **Raw** view is the Markdown source in a plain editor. The switch is in the footer.

The Text view knows headings, bold, italic, underline, strikethrough, inline code, bulleted, numbered and task lists (nested too), quotes, code blocks, dividers, tables, links, pictures and audio players. The commands offer heading levels 1 to 3; deeper headings of a file are kept. Underline is written as `<u>` tags.

In Raw, `Cmd/Ctrl+B`, `I`, `E`, `Shift+S` and `K` wrap the selection as bold, italic, inline code, strikethrough and link.

### When Text is read-only

The Text view writes a document back in its own form of Markdown. When that would change or remove something, the document is shown formatted but cannot be edited in Text, with the note "The Text view would change or remove some formatting in this file, such as front matter, HTML or comments. Edit it in Raw." The toolbar button is hidden, and **Find in file** shows the Raw view while it is open.

A document is read-only in Text when it has one of these:

- front matter at the top (`---` or `+++`);
- HTML tags, comments or processing instructions, other than `<u>` and `<em>` pairs and `<br>` inside a table row;
- footnotes (`[^`), wiki links (`[[`), callouts (`> [!`), linked pictures (`[![`), or a link target in angle brackets (`](<`);
- a code fence written with `~~~`, or a backtick fence the Text view could not write back as it is, such as an unclosed one;
- a reference-style link definition that nothing uses, or one that points at a `#` anchor;
- math between `$` signs that contains `\`, `_` or `*`;
- a picture inside a line of text, not on a line of its own;
- anything else that would come out different when the Text view reads the file and writes it back. The editor tries this when the file opens.

### Slash menu, toolbar and selection toolbar

An empty document says "Start writing, or type / for options…"; an empty line says "Type / for options…". Typing `/` at the start of a line or after a space opens a list of every command, filtered by what is typed after it. `↑` `↓` move, `Enter` picks, `Esc` closes. Besides the toolbar's commands the list holds **Edit with AI**, **Link**, **Insert from computer**, **Insert from library**, **Insert from URL**, **Find in file**, **Full width**, the table actions while the cursor is in a table, and one entry per plugin script.

The header button **Toolbar** shows a toolbar over the document. It is off at first, and the choice is kept in the window's local storage for all workspaces.

| Section            | Commands                                                                                                                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| History            | **Undo**, **Redo**                                                                                                                                                                                               |
| **Editor actions** | **Heading** (**Text**, **Heading 1**, **Heading 2**, **Heading 3**), **Bold**, **Italic**, **Underline**, **Strikethrough**, **Inline code**, **Clear formatting**                                               |
| **Blocks**         | **Bulleted list**, **Numbered list**, **Task list**, **Quote**, **Code block**                                                                                                                                   |
| **Insert & tools** | **Link**, **Divider**, **Table**, **Insert from computer**, **Insert from library**, **Insert from URL**, **Insert script** (when a plugin provides scripts), **Table actions** (while the cursor is in a table) |
| **AI writing**     | **Edit with AI**, **Improve writing**, **Fix spelling and grammar**, **Make shorter**, **Make longer**                                                                                                           |

Selecting text shows a small floating toolbar. Its **Text style** button opens **Turn into** (**Default text**, the three headings, the three lists). Below are the marks, **Link**, the lists and the AI actions.

### Tables

**Table** inserts a table of 3 rows and 3 columns with a header row. **Table actions** are **Add row**, **Add column**, **Delete row**, **Delete column** and **Delete table**. Columns can be resized. The widths are not written to the file: they are kept per file in the window's local storage, by the number of the table and the column, so they do not travel with the file.

### Links

**Link** (`Cmd/Ctrl+K`) opens a small form with the field **Link URL** and the buttons **Apply** and **Remove**. A click on a link opens it:

- a web link opens in the app's browser beside the files (see [Browser beside files](#browser-beside-files));
- another kind of link, such as mail, goes to the system;
- a relative link to a workspace file opens that file on this page.

### Pictures and other files in a document

**Insert from computer** (`Cmd/Ctrl+Shift+I`), a paste or a drop puts files into the document. Only pictures, audio, video and PDFs are taken. Each file is copied into a folder named `assets` beside the document and linked from there. In the copy's name, spaces and the characters `( ) < > [ ] # % ?` become `-`, and a taken name gets `-1`, `-2` and so on. A picture shows in the document, and a click on it opens a larger preview. An audio, video or PDF file is added as a link with the file's name. Audio written in picture form (`![description](file.mp3)`) shows as a player. Paste and drop work in Raw too, where the Markdown for the file is inserted.

**Insert from library** opens the dialog **Insert from Library**: "Choose a file. Images are linked from the Library; other files are copied next to this document." It lists the pictures, audio, video and PDFs of the Library, with the field **Search library**. A Library picture is not copied: the link holds the file's place in the Library on this computer, so the document shows the picture only while that file is there. Other Library files are copied into `assets`. The Library is described in [Media](../MEDIA.md).

**Insert from URL** opens the dialog **Insert image from URL**: "The image stays online and is linked, not downloaded." The address must start with `https://` ("Enter a valid https:// URL."), and a description is optional. A picture on the web is not fetched when the document opens. It shows as a **Load image** button and loads on a click, up to 10 MB; an address on this computer or on the local network is not loaded. In a workspace whose new tabs connect through Tor, a proxy or a VPN the picture is not loaded, and the button then says "Remote images are off in this workspace".

### Unused assets

**Move unused assets to Trash**, in the context menu of a Markdown file, looks at the `assets` folder beside that document. It reads the Markdown, text and diagram files of the workspace (not `.git`, not `node_modules`, not text files over 10 MB) and moves every file of that `assets` folder whose name none of them mentions to the system's Trash. From there it can be put back.

### AI actions

**AI writing** in the toolbar, **Edit with AI** in the slash menu and the AI entries of the selection toolbar start a model. **Improve writing**, **Fix spelling and grammar**, **Make shorter** and **Make longer** need a selection and rewrite it at once. **Edit with AI** opens a prompt inside the document (**AI instruction**) with a **Generation type**:

| Type      | Model           | What the model gets                                                                                                                                   | Where the result goes                                                                   |
| --------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **Text**  | **AI model**    | The instruction and the selected text as Markdown. With no selection: the instruction and up to 10,000 characters before and 10,000 after the cursor. | It streams into the document, in place of the selection or at the cursor.               |
| **Image** | **Image model** | The description, the selected text when there is one, and the aspect ratio when the model offers a choice.                                            | The picture is saved in the Library and linked after the selection.                     |
| **Voice** | **Voice model** | The selected text, or with no selection all text before the prompt, and the voice when the model offers a choice. At most 4,096 characters.           | The audio is saved in the Library and inserted as a player described "Generated voice". |

The three models are set in [Settings › Editor](#settings--editor) and can be changed in the prompt (the model list for text, **Change image model**, **Change voice model**); both places change the same setting. A running request can be stopped; a stopped rewrite puts the old text back. Generated pictures and audio are linked from the Library in the same way as a picture picked there.

What the prompt can say:

- "Select a workspace model first.", "Select a workspace image model first.", "Select a workspace voice model first." when no model is set.
- "The document changed. Please start again." when the document was edited while the model worked. Nothing is inserted.
- "The reply reached the model output limit and was cut off." and "No text was generated. Please try again."
- "There is no text before the prompt. Select the text to convert to voice." and "This text is too long to convert to voice ({{length}} of {{max}} characters). Select a shorter part of the document."

### Plugin script blocks and their properties

A script that a plugin provides, such as a chart, can stand in a Markdown document as a live block when its manifest names a code fence. **Insert script** in the toolbar, or the script's title in the slash menu, inserts it. In the file the block is a fenced code block whose language is that code fence and whose body is JSON. The document shows the script's output; the JSON shows as well while the cursor is inside the block. When the body is not valid JSON, the block says "Invalid {{name}} JSON".

**Edit** on the block opens a form named "{{name}} properties", built from what the script says about its input: lists of choices, switches, text and number fields, rows for lists with **Add** and remove, free objects with **New field**, and a JSON box where nothing else fits ("Invalid JSON"). Changes are applied 400 ms after the last one. **Done** closes the form. The scripts themselves are in [Plugin scripts](../PLUGIN_SCRIPTS.md).

### Outline

In the editable Text view, a document with at least 4 headings has an outline at its right edge, **On this page**. It shows as short bars and opens into a list of the headings under the pointer or with keyboard focus. A click jumps to the heading.

### Copy and export

**More actions** holds **Copy** (the Markdown source) and, for Markdown, **Copy as formatted text**, **Export as Markdown**, **Export as formatted text (HTML)** and **Export as PDF**. An export asks where to save. For HTML and PDF, the pictures kept in the workspace are put into the file itself, each up to 2 MB and 10 MB in all; larger ones and pictures on the web stay links. Pictures linked from the Library, generated ones too, are not put into an HTML file, so it does not show them. The PDF is made without running scripts and without fetching anything from the web. A failure says "Unable to export the file. {{reason}}". For other text files **More actions** holds **Copy** only.

## Find and replace

`Cmd/Ctrl+F`, the header button **Find in file** or the slash menu opens a search field for the open file. It works in the Markdown editor, the code editor and the spreadsheet reader, there across all sheets. The search ignores case and takes the text as typed. `Enter` goes to the next match, `Shift+Enter` to the one before, and a counter shows the number of matches. Markdown files also have **Toggle replace**, **Replace with**, **Replace** and **Replace all**; in the replace field `Enter` replaces one match and `Cmd/Ctrl+Enter` all of them.

`Cmd/Ctrl+F` is also the shortcut of the command menu. On this page it is offered to the open file first: with a file that can be searched it opens the find field, otherwise the command menu.

## Saving

There is no save step. An edit is written:

- 500 ms after the last change;
- when the Text view loses focus;
- with `Cmd/Ctrl+S` (**Save file**), at once;
- when another file is opened or the page is left;
- when the window reloads or closes.

Before each write the app reads the file again. When it no longer holds what the editor loaded, the edit is not written: the editor shows the version on disk and says "Another program changed this file while you were typing. You now see its version, and your last edit was not saved." On a reload or close the same check runs, and a file that changed on disk is left as it is.

A save replaces the file in one step and keeps its permissions, a byte order mark and Windows line ends (CRLF). When a save fails, the edit stays in the editor ("Unable to save file."), and opening another file, a rename or a move waits for it. When the page was already left, a notification says "Your last edit to a workspace file was not saved. Open the file to see why."

Only Markdown, text, code and diagram files can be written. Everything else is read-only on this page.

## Readers and the code editor

- **Code editor.** The language is picked from the file name. It has line numbers, and a fold gutter for JSON, JSONC, JSON5, TOML, XML and YAML files. With a dark reading theme it uses dark colours. The context menu has the usual edit commands and **Save**.
- **Word documents.** A `.docx` file is drawn as pages and cannot be edited or searched here. The older `.doc` format is not shown.
- **Spreadsheets.** CSV, TSV, XLS and XLSX files show as a table, with a tab per sheet when there are several. The first 200 rows are drawn, and more follow while scrolling. Cells cannot be edited.
- **PDFs.** The built-in PDF viewer shows the file. Its context menu has **Copy**, **Select All** and **Copy Path**.
- **Pictures, audio, video.** A picture is fitted to the page. Audio plays in the app's player, video with the standard controls.

## Browser beside files

The app's browser can stand at the right of the page. It is hidden at first and opens when a web link in a file is clicked or a browser shortcut such as new tab (`Cmd/Ctrl+T`) is pressed. Its close button hides it again, and it hides when its last tab closes.

- The browser takes 45 % of the width at first and at least 320 pixels; the files keep at least 600 pixels. The divider can be dragged.
- In a window narrower than 1000 pixels the browser covers the page instead.
- While the browser is in a window of its own, it is not shown here.
- The tabs are the same as beside the chat. Whether the browser is hidden is kept apart for the two pages, per workspace, until the window closes.

The browser itself is described in [Browser](../BROWSER.md).

## Settings › Editor

**Settings › Editor** (`/settings/editor`) holds the reading options and the models of the AI actions. All of it is one set for every workspace.

| Row                      | What it sets                                                                            | Default                                       |
| ------------------------ | --------------------------------------------------------------------------------------- | --------------------------------------------- |
| **Full width**           | "Expand the document to the available width." Also the header button on Markdown files. | Off                                           |
| **Theme**                | Colours of the document background and text                                             | **System**                                    |
| **Font**                 | Body font                                                                               | **App font**                                  |
| **Heading font**         | Font of the headings                                                                    | **Same as body**                              |
| **Text size**            | 12 to 22 px                                                                             | 13 px                                         |
| **AI model**             | "Model used to edit text in the workspace."                                             | The chat's model at the time it is first read |
| **Image model**          | A model that makes pictures from text                                                   | None                                          |
| **Default aspect ratio** | The aspect ratio for new pictures                                                       | The model's default, or its first choice      |
| **Voice model**          | A model that turns text into speech                                                     | None                                          |
| **Default voice**        | The voice for new audio                                                                 | The model's default, or its first choice      |

The **Default aspect ratio** and **Default voice** rows offer a choice only for a model whose plugin declares such choices and marks its description as verified; the choice is kept per model. Model types are in [Providers](../PROVIDERS.md), and the other Settings pages in [Settings](SETTINGS.md).

## Shortcuts

The editor's shortcuts are fixed. **Settings › Shortcuts** lists them under **Workspace editor**. `Mod` is `Cmd` on macOS and `Ctrl` elsewhere.

| Command                     | Shortcut              | Command              | Shortcut      |
| --------------------------- | --------------------- | -------------------- | ------------- |
| **Undo**                    | `Mod+Z`               | **Clear formatting** | `Mod+\`       |
| **Redo**                    | `Mod+Shift+Z`         | **Bulleted list**    | `Mod+Shift+8` |
| **Heading 1**, **2**, **3** | `Mod+Alt+1`, `2`, `3` | **Numbered list**    | `Mod+Shift+7` |
| **Bold**                    | `Mod+B`               | **Task list**        | `Mod+Shift+9` |
| **Italic**                  | `Mod+I`               | **Block quote**      | `Mod+Shift+B` |
| **Underline**               | `Mod+U`               | **Code block**       | `Mod+Alt+C`   |
| **Strikethrough**           | `Mod+Shift+S`         | **Save file**        | `Mod+S`       |
| **Inline code**             | `Mod+E`               | **Insert link**      | `Mod+K`       |
| **Insert file**             | `Mod+Shift+I`         | Find in file         | `Mod+F`       |

## Limits

| What                                             | Limit                                  |
| ------------------------------------------------ | -------------------------------------- |
| Markdown, text and diagram files that open       | 10 MB                                  |
| Files listed on the command menu's **Files** tab | 50, search from 2 characters           |
| Hold before a drag starts                        | 400 ms                                 |
| Save after the last change                       | 500 ms                                 |
| Tree reload after a change on disk               | 100 ms (readers: 300 ms)               |
| Note after a move or copy to another workspace   | 5 seconds                              |
| Text given to the AI model around the cursor     | 10,000 characters before, 10,000 after |
| Text turned into speech                          | 4,096 characters                       |
| Pictures put into an HTML or PDF export          | 2 MB each, 10 MB in all                |
| Picture loaded from the web                      | 10 MB                                  |
| Spreadsheet rows drawn at first                  | 200                                    |

Not built: a drawing view for diagram files, editing of Word documents and spreadsheets, a search inside all files, a Trash for deleted files, and export of a single file as ZIP.

## Implementation reference

| Path                                                                                                                                        | Holds                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `src/renderer/src/pages/workspace/Page.tsx`                                                                                                 | The page: selected file, reading options, browser beside files                                                    |
| `src/renderer/src/pages/workspace/Sidebar.tsx`, `Tree.tsx`, `RenameInput.tsx`, `Collision.tsx`, `drag.ts`                                   | Tree, file actions, selection, keyboard, drag and drop, the dialog for a taken name                               |
| `src/renderer/src/pages/workspace/Breadcrumb.tsx`, `BreadcrumbTree.tsx`                                                                     | Path bar                                                                                                          |
| `src/renderer/src/pages/workspace/Viewer.tsx`                                                                                               | Choice of reader, saving, reload on change, find and replace, footer                                              |
| `src/renderer/src/pages/workspace/MarkdownEditor.tsx`, `Toolbar.tsx`, `Outline.tsx`, `Search.ts`, `Widths.ts`                               | Text view, slash menu, toolbars, AI actions, outline, search, table widths                                        |
| `src/renderer/src/pages/workspace/Raw.ts`, `Shape.ts`, `Fences.ts`, `Images.ts`                                                             | When Text is read-only                                                                                            |
| `src/renderer/src/pages/workspace/Assets.ts`, `LibraryPicker.tsx`, `UrlDialog.tsx`, `Preview.tsx`, `Audio.tsx`, `Remote.tsx`, `Resource.ts` | Files in a document                                                                                               |
| `src/renderer/src/pages/workspace/CodeBlock.tsx`, `Properties.tsx`, `Infer.ts`                                                              | Script blocks and their form                                                                                      |
| `src/renderer/src/pages/workspace/MediaModel.tsx`, `Option.tsx`, `Choice.ts`                                                                | Image and voice model pickers and their options                                                                   |
| `src/renderer/src/pages/workspace/Editor.tsx`, `Language.ts`                                                                                | Code editor and the Raw view                                                                                      |
| `src/renderer/src/pages/workspace/Docx.tsx`, `Sheet.tsx`                                                                                    | Word and spreadsheet readers                                                                                      |
| `src/renderer/src/pages/workspace/Actions.tsx`, `Inline.ts`, `Reader.tsx`                                                                   | Header buttons, copy and export, reading options                                                                  |
| `src/renderer/src/experience/CommandMenu.tsx`                                                                                               | The **Files** tab and the hand-over of `Cmd/Ctrl+F`                                                               |
| `src/renderer/src/pages/settings/pages/editor/Page.tsx`                                                                                     | Settings › Editor                                                                                                 |
| `src/shared/workspace.ts`                                                                                                                   | File kinds by extension                                                                                           |
| `src/shared/app_types.ts`                                                                                                                   | Reading themes and fonts, shortcuts                                                                               |
| `src/main/ipc/agent.ts`                                                                                                                     | The file handlers of the page and the folder watcher                                                              |
| `src/main/ipc/tree.ts`, `src/main/shared/litter.ts`                                                                                         | Reading the tree, names left out                                                                                  |
| `src/main/ipc/workspace.ts`, `workspace_name.ts`, `text.ts`, `write.ts`                                                                     | Paths kept inside the workspace folder, name rules, reading and writing text                                      |
| `src/main/ipc/create.ts`, `rename.ts`, `move.ts`, `delete.ts`, `directory.ts`, `copy.ts`, `transfer.ts`, `archive.ts`, `reveal.ts`          | The file actions                                                                                                  |
| `src/main/ipc/import.ts`, `clean.ts`, `asset.ts`                                                                                            | The `assets` folder of a document, unused assets, bytes for the readers                                           |
| `src/main/export.ts`, `src/renderer/src/lib/html.ts`                                                                                        | Export as Markdown, HTML and PDF                                                                                  |
| `src/main/remote_image.ts`                                                                                                                  | Loading a picture from the web                                                                                    |
| `src/main/editor/store.ts`, `src/main/settings_store.ts`                                                                                    | The editor's models and options (`settings/editor.json` in the app's data folder); reading options and full width |
| `src/main/protocol.ts`, `src/main/pdf.ts`                                                                                                   | The address the window loads workspace media through; the PDF context menu                                        |
