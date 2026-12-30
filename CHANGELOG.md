# Changelog

All notable changes to this project are documented in this file.

## [Unreleased]

### Added

- Credits: Kucedr tokens to buy for when the month's tokens are gone. Settings > Account shows the packs, the balance and past purchases, and the payment happens on Stripe's page in your browser. Credits do not expire. They appear once they are on sale.
- A chat whose folder is in a git repository shows its branch under the prompt, with the number of changed files and of commits to push and to pull. Click it for the last commit, the commits to push and to pull, the changed files, the pull request (with GitHub's `gh` command signed in), and the repository's worktrees and branches. Pick a branch to switch the folder to it, or New branch to create one; that is refused while a chat works in the folder, and never overwrites changes you have not committed. New worktree opens a chat with the same bot or the assistant in the branch's own folder instead, so chats can work on several branches at once.
- A bot's background task can start when another background task starts or ends, one of the same bot or of another bot in the workspace: choose Another task under Starts. Tasks can follow each other in a row this way, and a task never starts from a run it led to itself. The assistant and the bots can set it up too.
- Every screen is in Italian too when you choose Italian, with its dialogs, menus and error messages. What the operating system or an online service answers stays in its own words.
- A new backup passphrase is typed twice, and a saved one can be removed.
- The shortcuts for a new chat and for dictation work from every page.
- A workspace can exclude folders of its own folder: choose them when you create the workspace, or later in Settings > Workspaces. Files does not show them, and the assistant and bots neither read nor change them. A bot on a coding agent is told to stay out and its file tools refuse them; what its own commands reach depends on that agent.
- A bot can be paused and resumed with a button at the top of its sidebar, beside what it is working on, or from its menu. While it is paused its work stands still, none of its background tasks starts by itself, and what the assistant or another bot hands it waits. Resume lets all of that go on where it left off, also after a restart of Kucedr. What you write to a paused bot still goes ahead.
- One terminal of a bot can be paused by itself, in its header or in the bot's list of chats. It goes on when you resume it or write in it.
- The assistant can answer on a coding agent from Settings > Coding in place of a model, as bots can: choose it in the model list of the prompt, which has a Model side and a Harness side once you are signed in to a coding agent: the providers' models on one, the coding agents on the other. It works in the workspace's files with its own tools and has the assistant's bots, plugins and workspaces beside them; a call of those that needs your yes asks in the chat. The choice stays with the chat, and new chats start on it until you choose a model again. Chats from a chat app, anonymous chats, sealed cases, scheduled tasks and voice stay on a model.

### Changed

- Kucedr takes far less of your processor and memory. While it waits for a reply or a command runs it takes about a tenth of the processor time it did, while it writes a reply about a third, and a command left running in the background costs next to nothing. It needs about half the memory, and with many chats that no longer grows while it waits. For this a reply appears in 15 small steps a second and spinners move 8 times a second, and code gets its colours once the model pauses.
- A long chat opens with its last 30 messages and the sidebar with its first 60 chats, and more come as you scroll. Search and the outline still reach everything. Large sheets and the charts in chats and notes load as you come near them.
- A browser tab that nobody has looked at or used for a minute rests, as background tabs do in other browsers, until you or the assistant go back to it.
- The bots window is closed for good a minute after you close it, unless a bot still answers in it, a terminal runs in it, something plays in it or the form of a new bot is open. Opened again, it shows the same chat and what you had not sent.
- Undo of file changes is kept for the ten chats used last.
- Kucedr now asks too when you quit while the assistant works on a reply, a scheduled task or a coding session you continued in Activity; until now quitting cut these off without a word. Keep running hides Kucedr and quits it once they are done. Work that waits for your answer keeps it hidden until you give it.
- Automatic Memory learns only from what is said after you turn it on. It took in every earlier chat too.
- Choosing how long chats are kept asks before any is deleted, and covers every workspace. It asked nothing, and passed over workspaces you had not opened.
- With a backup passphrase set, a restore passes over the files in the bucket that are not encrypted and names them. To restore an older backup made without a passphrase, remove the passphrase first.
- Export everything holds the chats of every workspace in readable form, and leaves out the app lock and the terms you hide from the model. A sealed case is in it only when the window shows that case.
- An MCP tool you always allow asks again when its server changes what the tool does or takes.
- Uninstalling a plugin also removes its provider key and its sign-in and closes its app windows.
- A built-in skill or MCP server keeps its name: one of the same name from an installed plugin is not used.
- A bot on Codex no longer takes over a repository's own Codex settings. The repository's AGENTS.md files still count.
- A bot on OpenCode says that it needs OpenCode 1 when another version is installed.
- A Markdown document that the Text view cannot keep whole is read-only there and is edited in Raw. The workspace no longer opens text files over 10 MB.
- Files you paste, drop or insert into a document go to an `assets` folder beside it, made when needed. That is where Move unused assets to Trash looks. Files already beside your documents stay where they are.
- Read aloud no longer sends the voice provider the keys, passwords, terms and personal details that are hidden from the model. The voice says "email 1" or "secret 1" in their place.

### Fixed

- Coding agents answer without a five-second wait, and the Harness side of the model list is there as the list opens. On a Mac whose shell takes long to start, Kucedr waited five seconds for it before every turn of a coding agent, every list of an agent's models, every new terminal and every start of a local MCP server. It now waits once, and asks the shell again by itself in the background. The model list also keeps the coding agents it has read and reads them again behind the list, so an agent that is slow to answer no longer holds back the others.
- Messages you queued behind a reply go back into the message field when that reply is stopped in another window or by the assistant. They were sent as if the reply had ended.
- While a reply is written, the chat stays exactly at its end and no longer runs a little behind.
- After you open a search hit in the chat you are in, the next chat you open no longer marks the same words or jumps to them.
- Cmd/Ctrl+F and the Search button open the command menu in the Library too, and the menu lists the Library as a page to go to. With an image, sound, video, PDF, Word document or another file open that has no find of its own, Cmd/Ctrl+F opens it as well; it did nothing there.
- Cmd/Ctrl+F over Settings no longer also opens find in the workspace file behind it.
- Escape in the command menu closes only the menu, not the dialog under it too.
- An app picked in the command menu or opened from Settings, while Home or the Library was behind, now opens. Settings closed and nothing came.
- Settings › Assistant shows no model as chosen when none is, or when the chosen one is gone. It showed the first in the list.
- Delete all on the Voice and Task history pages says what it deletes. It warned that every saved chat would go.
- Settings › Account counts the voice chats of the included model under Voice, so the rows add up to what you used.
- A model outside the catalogue gets its real limits once its provider can be reached again. Until a restart it worked with guessed ones.
- The commands of a bot on Codex can no longer read the places where Kucedr keeps keys and the coding agents' sign-ins, also when you approve a command. On Windows this needs Codex's elevated sandbox. A card for a Codex command says when it wants the network or another folder.
- Replacing the API key of the embedding model keeps the knowledge index. It was built again from the start.
- A chat whose details file is damaged is no longer deleted by the deletion period. A pinned chat could go that way.
- Kucedr starts when a settings file holds a value of the wrong type, with the default for that value. Scheduled backup stays off while one of its settings is invalid, until you save them again.
- A file you attached stays readable while another chat or an unsent message uses it. Clear history also removes the pasted files of messages that Compact had dropped.
- Every request to Deepgram now opts out of the use of your audio and text to improve its models, for transcription, speech and voice conversations. The option for speech is gone, because it is always on.
- Kucedr starts, in English, when its settings name a language this version does not have. It stopped with an error at every start.
- A provider key entered under Settings › Providers or in the chat replaces the one saved on the plugin's page, and a reset there removes it. The old key stayed in use.
- Indexing a folder goes on after a short outage or a rate limit at the embedding provider. One refused request threw away everything it had done.
- An update that cannot be installed says so.
- The Linux .rpm brings bubblewrap, socat and ripgrep with it, so the assistant can run commands after an install on Fedora or openSUSE.
- Kucedr no longer offers to open .tsrct files, which it ignored.
- The app is about 60 MB smaller. It held its resources folder twice.
- A backup or an indexing run that came due while the computer slept starts a minute after it wakes, once the network is back, and so does a task with Run missed runs at start on. On Linux scheduled times stay right after sleep.
- Starting Kucedr again always brings back its main or setup window, also while another of its windows is open.
- The tray icon opens its menu on Linux, and the setup window and the lock screen have window buttons on Windows and Linux.
- The check marks in the menu bar follow what you change in Settings.
- Kucedr quits also when a restore waits for a storage server that no longer answers, and keeps what was recorded when you quit during a recording.
- Signing out takes at most five seconds without a connection, and always clears the saved session.
- A chat whose encrypted file is damaged opens from its backup.
- Deleting a chat also removes the files pasted into it, the full output of its commands and its unsent message.
- A message goes to the workspace and the chat it was written in, and one that waits for a reply to end stays with its chat when you leave the page.
- A chat that a provider refuses as too long is summarized and goes on, and a reply that breaks off says why.
- Edit and Regenerate work after a message that could not be sent.
- A cancelled MCP sign-in no longer ends the reply.
- Live dictation goes on after a pause, shows the words as you say them with xAI too, says why it ended and frees the microphone.
- A recording started in a voice call is saved when the call ends.
- In a voice conversation, an approval that needs a button stays open while you speak, and the assistant tells you to press it. Saying yes refused it.
- Notes keep tables, pictures and front matter, and neither Notes nor the workspace editor saves over a file that changed on disk meanwhile.
- The workspace shows changes another program makes to an open document or spreadsheet, keeps links right when a file moves, and reads CSV files with accents.
- Indexing goes on past a folder that cannot be read, and a scheduled run that finds no change uploads nothing.
- A backup goes on past a folder that cannot be read, says why a file failed, and streams large files to Google Drive. A restore keeps file permissions and brings back workspaces whose folder is gone.
- A task that finds no free place starts later, does not start itself again with the changes you accept from it, and runs again once a missing workspace folder is located.
- Editing a local MCP server keeps its saved secrets and arguments with spaces. Servers listed in `servers.json` can be turned on and edited, and after a plugin update its server starts in the new version.
- A bot that moves to another folder starts its chats over there, and model providers you install show in the Bots window without a restart.
- Window settings of a plugin's app survive a plugin update.
- With the saved passwords locked, adding or changing one asks for the primary password first. It failed, with nowhere to type it.
- The end of a chat stays above the message field when you open it after writing in another one. The last lines were hidden behind it.
- Leaving a Settings page saves the field you were typing in, whichever way you leave: Escape, Back and Forward, a swipe or the shortcut for a new chat.
- The bots window says when a chat could not be read and lets you try again. It showed an empty chat.
- With the name of a bot emptied in its panel, the other settings are saved again, under the last name it had, and the empty field says so.
- Changing the language while a new bot or a task form is open no longer drops what you typed.
- Word documents, PDFs and images open in the workspace show the new version when the file changes on disk, as text files and spreadsheets do.
- When you leave the workspace and your last edit cannot be saved, because another program changed the file or the disk refuses it, a notification says so and the file says why when you open it again.
- An edit typed just before you switch workspaces is saved in the workspace it was typed in. It was dropped, or saved over a file of the same name and content in the other one.
- A message whose run fails before it starts comes back to the message field and is no longer kept in the chat as well, so sending it again does not leave it there twice.

### Security

- A saved sign-in the assistant wants to use names the site and the account on its approval card, and is filled only on that site and only in fields you can see.
- An approval card shows the whole input of the call.
- Commands in the sandbox can no longer change a repository's own Git settings or the project settings of OpenCode and Cline, and the read tools of coding agents stay out of the files that hold sign-ins.
- More kinds of keys, and IBANs in lower case or with dashes, are hidden from the model, and nothing is sent while the details to hide cannot be read. Tasks for another user's bot always have personal details masked.
- A voice conversation started from an anonymous chat is anonymous too, and an anonymous chat's unsent message is never written to disk. Plugin hooks do not run in anonymous chats and sealed cases.
- Text removed from the knowledge index is also erased from its database file.
- Deleting a workspace that was a sealed case before also deletes what it kept as one: its memory, knowledge, Library, captures and log. What was said in a sealed case is not learned after it is unsealed.

## [1.4.0] - 2026-12-24

Changes since 1.3.0 (2026-12-21). On Windows, the Update button of 1.3.0 cannot install this version: download the installer from the [release page](https://github.com/HaraldBregu/kucedr/releases) and run it.

### Added

- A bot can open a terminal by itself, where Claude Code, Codex, Pi, Cline or OpenCode does a task as that bot, with its description, memory and notes. The result, a failure or a question comes back in the chat that opened it, and the bot can go on there, answer or stop it. Such a terminal always asks you before it changes files or runs commands, also when the bot or the program is set not to ask, and shows under Needs you while it waits. A bot reaches only the terminals it opened itself, four at work at most. Bots on a coding agent have this at once, and so do new bots on a model; for the bots you have on a model, pick Terminal in their tools. OpenCode 2 works only in terminals you open.
- Every bot can have terminals beside its chats, bots on a model too: Start terminal in its chat list opens one on the coding agent you pick. What a terminal did is in the bot's memory, so its chats know of it.
- From a chat app such as Telegram you can work in all your workspaces. A channel starts in Personal; ask the assistant for another workspace and the chat goes on there, with its files and its bots. It tells you where it works when you ask, and asks when it is not clear which workspace you mean. The app's windows stay as they are.
- Ask the assistant which workspaces you have, in any chat: it knows their names and folders, which one the chat works in, and which are sealed or have lost their folder.
- From a chat app, the assistant can make, change and delete your bots. Your message is the approval: nothing asks again. When the coding agent of a bot you started from the chat app needs a permission, in a terminal too, the request comes there and your reply answers it.
- The assistant leads your bots. In every chat it knows which bots the workspace has, what each works on and what it waits for. It can look up what a bot has done, start one of its background tasks, add or change a single task, and read and type in a bot's terminal. A change to a bot or a task asks you first, and so does a command or a choice in its terminal.
- Every bot knows the others. On a model, on a coding agent or in a terminal, it can hand the other bots of its workspace work and send them messages, and what comes of it returns to it by itself.
- A background task can start when a command ends in another bot's terminal, such as a test run, and only for the commands you name.
- Kucedr hears what goes on in a bot's terminal, with Cline too: when a turn starts, ends or is stopped, which command ended and how, and when it waits for you, which shows under Needs you.
- Bots on a coding agent keep working when Kucedr crashes or is closed by force, as terminal bots do, in the same separate background process. At the next start the chat goes on from where the agent is, with everything it wrote meanwhile, and a permission or an answer it asked for still waits for you. Not on Windows, and an AppImage runs these bots in the app.
- What a terminal bot finished while Kucedr was closed is in its chat at the next start.
- A bot that waits for your answer in its chat shows under Needs you, as one that waits for a permission does.
- Whatever a bot had open goes on at the next start, however Kucedr or the computer went down: its chats, its own tasks, tasks that waited for their turn, and tasks one bot handed to another, whose result still reaches the chat that asked. When Kucedr crashes again and again within an hour, the same work is started again at most three times, and a terminal bot's work that a restart of the computer cut off is kept as failed.
- The browser pane works like a full browser: find in page with a count of the matches, page zoom from 25% to 500%, printing, saving a page as one file, full-screen video, developer tools, and a sign-in window for sites that ask for a name and password. The menu button in its toolbar and a Browser menu in the menu bar hold them, together with bookmarks and history.
- Browser tabs can be pinned, muted, duplicated and closed together from a right-click menu. A duplicated tab keeps its back and forward pages, and so does a closed one you reopen before the app quits. Pinned tabs come first and come back after a restart. Private, Tor, proxy and VPN tabs cannot be reopened once closed.
- Right-click in a browser page opens a menu for links, images, video, selected text, text fields or the page itself: open in a new or private tab, copy, download, search the web for the selection, back, forward, reload, save, print and inspect. Right-click on Back or Forward lists the pages to go to. Mail links open your mail app.
- The usual browser shortcuts work while the browser has the keyboard, such as those for a new tab, closing and reopening tabs, moving between them, the address, find, reload, zoom, bookmark, print and save. Settings › Shortcuts lists them.
- A new browser tab shows your most visited sites and your bookmarks. A page that cannot be loaded says why and has a Try again button.
- Several browser downloads can run at once, each with its progress. One that breaks off can be tried again, and a toolbar button lists the downloads made since the app started.
- Settings › Browser has a choice of search engine for the address field, and a button that clears the cookies and site data of the workspace's browser.
- Settings › MCP servers shows how many tools each server has and why a server has none. Turning a server on lists its tools at once.
- The assistant sees PNG and JPEG images that MCP tools return, when its model takes images.
- New built-in skill `google-search`: searches Google with advanced operators for exact phrases, file types, sites, titles and dates, and checks what Google has indexed about a site you own.
- The terminal marks each command of zsh and bash: a line parts it from the next, a dot tells how it ended, a failed one shows its exit code and a longer one the time it took. While you scroll through its output the command stays at the top. Cmd+↑ and Cmd+↓ on a Mac, Ctrl+↑ and Ctrl+↓ elsewhere, go from command to command, and the copy key then takes that command with its output.
- Point at a command in the terminal to copy its output, put it at the prompt again, or ask about it in the chat, where it waits in the message field for you to send it. Its dot opens the same actions, and the right-click menu asks about any text you selected.
- Recent Commands in the terminal, Ctrl+Option+R on a Mac and Ctrl+Alt+R elsewhere, searches the commands you ran and the folders you were in, and puts the one you pick at the prompt.
- File and folder names in a terminal are links: Cmd-click, or Ctrl-click, opens a file of the workspace in Kucedr and shows any other in the file manager. The links some programs print behind a text work too.
- The terminal list shows what runs in each terminal and the folder it is in, the progress a program tells, and a mark when a command ended or called for you while you were elsewhere. A command that took half a minute or longer also sends a notification when you cannot see its terminal.
- A new terminal can start on any shell installed on your computer, terminals can be dragged into another order in the list, and one pane can be shown alone for a while.
- Files dropped on a terminal put their paths at the prompt, and the text of all terminals can be made larger or smaller with the usual zoom keys.
- A terminal bot's chat has Split, Find and more in its header, and each of several panes has a bar with the title of its session, to drag it, show it alone or close it. Shift+Enter writes a new line in the coding agents, and the panes are laid out again when you come back to the chat.
- A bot on Claude Code has an Ultracode switch, which lets it split big work over many agents of its own, also in its terminals. While Claude is not signed in under Settings › Coding, the bot's models are those your own Claude Code offers, for its terminals. Both hold for the terminals you start or reopen from then on.
- Settings › Shortcuts lists the terminal's keys, with new ones for a new terminal, closing one, and going to the next, the previous and the pane beside.
- Settings › Permissions and a new last step of the start page list what your system lets you decide, each with the reason and a button that asks: the microphone, the camera, notifications, your local network and screen recording on a Mac, and on Windows the microphone, the camera and the setup for running commands. On Linux they tell whether commands can run, and what to do when they cannot. The list asks for nothing before you click, and you can leave out all of it: macOS then asks when Kucedr first needs it. On a new Mac installation notifications stay off until you allow them there or turn them on in Settings › General; a first notice no longer brings up the question by itself.

### Changed

- The assistant and bots on a model ask before they read a file or list a folder outside the workspace and the folders you trust. In 1.3.0 only files that may hold passwords or keys asked. A background task cannot ask and is refused there, so trust the folders it needs in Settings › Permissions. On macOS and Linux their commands no longer see the rest of your home folder and of connected drives, apart from the folders of programming tools.
- A bot has two types in place of three: Model, which was called Agent, and Harness, a coding agent. Terminal is no longer a type, since a terminal is now a kind of chat that every bot can have. Your terminal bots become Harness bots and their terminals stay as they are, but work handed to them and their background tasks now run in a chat. For that their coding agent must be signed in under Settings › Coding; a sign-in in its own program counts only in a terminal.
- The assistant and the bots start with only the core tools (files, commands, web search and web pages, subagents, skills and questions) and load the others when a task needs them, as Claude Code does. A tool stays loaded for the rest of the chat.
- A bot has exactly the tools you pick for it. A tool added to Kucedr later stays off in the bots you already have until you pick it; the bots you have keep the tools they had. Picking a tool also picks the ones it cannot work without, such as reading a page for clicking on it. Bots can now make several replacements in one file in one step too.
- The assistant's command tool returns less and says what it left out. The output of a command comes as one stream in the order it was printed, cut to its last 2,000 lines or 50 KB, with a note that names the file holding all of it. Checking on a running command returns only what is new since the last check. The tool that manages running commands has five actions in place of ten: list, check, read the log, send keys or text, and stop; bots lose the five tools that repeated them. A command gets no colours, no pager and no input unless it asks for a terminal.
- Reading a file returns at most 2,000 lines or 50 KB at a time and says where to continue.
- The assistant can make several replacements in one file in one step, and is told how many places a text matched when it is not exactly one.
- Changing the model in a chat also makes it the default for new chats, and new chats always start on the default. The chats you already have keep the model they use, also when you change the default in Settings. Chats from a chat app, tasks and bots with no model of their own go on following the default. Long chats are summarized with their own model when no compaction model is set.
- A phone linked in Settings › Channels can use every tool, and nothing asks first, because nothing can be approved from a chat app. That includes files outside the workspace, new sites, plugins and commands outside the sandbox. It replaces the tool selection in Settings › Channels and holds for the phones you linked in 1.3.0 as soon as you update, so unlink any phone you do not trust that far. Protected folders, blocked places and tools you turned off stay refused, except to a command outside the sandbox.
- Each channel has one chat, shared by the phones linked to it, instead of one for each conversation. In a sealed case it has a separate one, and nothing goes from one to the other.
- Bots have a queue of their own, so they no longer hold up your chats with the assistant, and those on a coding agent no longer hold up the others while they work long or wait for a permission. Up to eight of each kind work at once.
- Kucedr types a message into a bot's terminal only when the terminal can take it, never into a question it shows or behind something you have started to write. When that holds a message up, the bot shows under Needs you; sending your text or clearing it with Ctrl+U lets the message through. A terminal you have written in stays open after the bot has taken in another bot's result there.
- A message or a task for a terminal bot reaches its coding agent as the assistant or the other bot wrote it, without a line of Kucedr's in front. One that starts with a sign, such as / or !, is a single word or only names a picture gets an invisible character in front, so that the program takes it as text and not as a command or a file.
- A plugin's local MCP servers are on as soon as the plugin is installed, as its remote ones are, so installing a plugin can start a program on your computer. Their tools still ask before each call unless you allow them, and a server you turned off stays off when the plugin updates.
- Quit anyway, in the question Kucedr asks when you quit while bots work, stops every working bot, terminal bots too. Keep running stays hidden until the chat that waits for a bot's result has taken it in.
- Browser tabs are rounded rectangles with space above and below them. A tab a page opens sits next to that page's tab, and Cmd/Ctrl-click or a middle click on a link opens it in the background.
- With the keyboard in the browser, Cmd/Ctrl+F finds in the page and Cmd/Ctrl+D bookmarks it. Elsewhere they still open Search and Chat history.
- A page keeps its hold on a window it opens: it can fill it, get messages from it and close it. Tabs in Privacy Mode and Tor, proxy and VPN tabs still open plain tabs.
- Clear history also forgets the closed browser tabs.
- The lists of trackers, ads, cookie banners and malware sites the browser goes by are from 23 December 2026.
- In a workspace that connects through Tor, a proxy or a VPN, tasks, bots, subagents and chats from a chat app open no page in a browser unless you agreed to a direct connection for it. Web search and reading a page as text still connect directly.
- Chats from a chat app no longer show in the chat list, in its search or in the recent chats. Settings › Chat history lists them with the chat app's name. An answer sent to the chat app no longer raises a desktop notification too. Chats ended with /new in 1.3.0 stay in the list, since nothing recorded where they came from.
- Allow on a single MCP tool wins over its server's Always require approval. Bots then run it without asking.
- Local MCP servers get the PATH of your terminal, so `node`, `npx` and other programs are found when Kucedr is opened from the Finder or the Dock. No other variable of your terminal reaches them.
- The assistant reads your local MCP servers in `~/.kucedr/mcp/servers` without asking, and a command can run one there to test it. It still cannot change them, and the app's own MCP settings stay closed.
- Killing a terminal in which a command still runs asks first, and so do closing a bot's pane while its agent works and pasting several lines into a shell that would run each of them at once.
- While a terminal has the keyboard, the keys it shares with the app are the terminal's: Cmd+D splits it and Cmd+K clears it on a Mac, and on Windows and Linux Ctrl with a letter goes to the program that runs. The terminal has the keyboard when it opens, and the chat gets it back when the terminal hides.
- Dictating, recording and talking to the assistant ask your system when you start them. When it blocks the microphone, the camera or the screen, you get a way to its settings, and the browser pane says so when a website you allowed cannot use them. When macOS blocks a folder, the assistant tells you where to allow it.
- The questions macOS asks in Kucedr's name for the microphone, the camera, your local network, your folders, Bluetooth and control of other apps say what for, in Italian too.
- Kucedr no longer opens the folders of other browsers, starts all your coding programs or reads the clipboard by itself, for which macOS could ask you, or block Kucedr, out of nowhere. Settings › Browser looks for your other browsers when you ask it to, and names the ones macOS blocks. The start page checks a coding program when you press Check, and a bot's settings start only the one the bot runs on until you go to pick another. Settings › Privacy starts none and leads to Settings › Coding, which checks them all when you open it.
- Websites in the browser pane cannot use Bluetooth or serial devices.
- A bot's terminal on Codex that may edit and run commands without asking has full access now, as Codex has in a bot's chat and as the other programs have. It stayed in its own sandbox before, so installs, pushes and writes outside the folder failed.
- A bot's open terminals take a change of its permissions, model, effort, instructions or folder. One that only waits is closed once no window shows it, also when the app started again meanwhile, and opening it again goes on with the same conversation on the new settings.
- Ask first also holds in a Claude Code terminal for commands and edits that rules in your own or the folder's Claude Code settings allow. Reading does not ask.
- A bot on OpenCode set to Ask first also asks for what its subagents do. When your OpenCode settings allow a tool, for all agents or for one, a subagent ran commands and changed files after a single yes.
- Plan mode holds for bots on Claude and Codex: while it is on nothing is changed and only commands that read run, also when the bot may do more without asking.
- When a bot on a coding agent asks for several permissions in work a chat handed it, that chat gets them one after the other, so your yes counts for the one you were shown. A request to open a web page, search the web or run a notebook cell says which one.
- What you write while the app takes in a bot's result goes out as a message of your own right after it, so a yes in it counts.
- Edit, Regenerate and Compact are off in a chat with a bot on a coding agent, since the agent keeps the conversation itself and did the work twice. A last reply that failed can be tried again. A bot's terminal has no Clear and Compact in its menu, as its program has commands of its own for both.
- A bot's session that has ended has no Continue in Activity. What it started there reached no chat; write in the bot's chat instead.
- Bots are left out of anonymous chats. What such a chat handed to a bot was kept, and went into that bot's memory.
- The chats of a bot on a coding agent start over in the new folder when the bot's folder changes. The agent went on in the old one, and once that was gone every message failed.
- A bot that waits for an answer, or for work it handed to another bot, cannot be moved to another workspace until that is over.
- A bot copied or moved to another workspace no longer keeps a folder, or a task that watches one, that the new workspace does not have.
- In a terminal of a bot on Codex that asks first, only you answer, whatever reviewer your Codex settings name. In one a bot opened itself, your Codex hooks are off and tools you once allowed for good ask again, and a folder that allows tools or commands itself, or lies in a repository that does, is one that Codex has you confirm at each start.
- In a bot's terminal, tools set to Ask first and a task for another person's bot are refused with the reason, since nobody can be asked there. The bot says in its reply what it wanted to do; in its own chat the same asks you.
- Changing `.opencode`, `opencode.json`, `.cline` or `.clinerules` asks you first, as `.claude` and `.codex` do. OpenCode and Cline run code that stands there.
- A bot on OpenCode that asks first or plans does not work in a folder that has OpenCode plugins of its own, and says so, because OpenCode runs them without asking. A bot cannot open an OpenCode terminal there either; you can.
- A bot on OpenCode with no model picked offers no effort, since OpenCode takes one only together with a model.
- Retry and Regenerate ask you first whenever more goes than that reply, such as the answer to a bot's result that came after it, and say what happens. They leave the chat alone, and show you what is new, when it changes while they ask, when it holds a message from another window that this one has not shown yet, or when a bot's result waits there for its turn.
- Automatic Memory is tidied once a day when at least ten entries are new: the model merges duplicates and shortens long entries. What it replaces is kept as retired, and so is a copy of the memory from before.

### Fixed

- Gemini models finish a reply that uses tools, and run every tool they ask for at once. The request after the first tool was refused.
- A Claude reply that breaks off because of an error at Anthropic says so. It could look like a finished answer.
- A chat begun on another model goes on with Claude when an earlier reply held only a line break before a tool call.
- Keys, organisations and headers set for other programs on your computer no longer go to model providers with Kucedr's requests.
- A bot's terminal on OpenCode 2 starts when the bot has a model or only plans, and keeps to the bot's permissions. Terminals of OpenCode 2 shared the settings of the first one that was open.
- When a bot's terminal cannot start, the bot is told why.
- In a workspace where you never opened a chat, your first message starts a chat of its own. It went into the newest chat there, even a bot's.
- A chat on a model its provider no longer offers says so and asks you to choose another.
- A bot on a coding agent that was working when Kucedr quit is told to go on at the next start. Its turn started with no text before.
- A bot always hears that a command it left running in the background has ended.
- Stop, and a message typed meanwhile, work on a reply Kucedr started by itself in a bot's chat, such as one that takes in another bot's result.
- Clicking the notification that a terminal bot waits for you opens its chat. It shows the chat's title, as the others do, and no longer what the bot asks, which stayed readable while Kucedr was locked.
- A tool a bot has to ask for first now asks also when the bot's chat with you goes on by itself, after a result from another bot or a restart of the app. It ran without asking there.
- When the system does not give out the encryption key at a start of the app, what your bots had open and the chats of coding agents stay as they were for the next start. They were lost for good.
- A bot no longer waits for ever for a permission asked in a chat you deleted: the request is refused, and later ones wait in Activity.
- A bot's question to the chat that gave it a task is no longer lost when another bot's result comes in at the same moment, and a result always reaches the chat that asked, however many tasks the bot has ended since.
- A task that waits for another bot's end starts when the work is done, no longer at a first reply while that bot still waits for others.
- A bot cannot be moved to another workspace while work of it waits for its turn, which was then lost.
- Stopping a bot tells the chat or the bot that gave it a task that nothing more comes of it. They waited on without a word.
- A terminal bot set to ask first asks also when your own Claude Code or Codex settings let everything run.
- When a bot's chat cannot go on after a restart, since its folder is gone, the bot says so. It stopped without a word.
- Continue in Activity no longer starts a second coding agent beside one that kept working while Kucedr was closed.
- Keep running in the background ends a voice conversation, which kept the microphone on in an app you had quit.
- On a Mac, bots keep working while Kucedr asks whether to quit, and a full-screen window no longer leaves a black screen when you close it or click the tray icon.
- Quitting, or stopping a chat, while it waits for a permission no longer counts as your No, which the assistant read when the chat went on.
- A bot's trigger you removed no longer starts the run that was waiting for the network.
- Kucedr also tells you that a terminal bot waits for a permission when its chat is open in a window you closed or do not look at, and the bot leaves Needs you as soon as you answer.
- The computer may go to sleep while bots only wait for you, unless they asked in a chat app, and a Mac no longer goes to sleep in the middle of a Codex turn after you quit Kucedr.
- After the computer slept, a terminal bot that works on no longer shows under Needs you or as done, and a bot or chat in the middle of a command is no longer ended as timed out.
- A terminal bot that works on while Kucedr restarts gets the notes that changed meanwhile, and still tells its result when you changed its type.
- Work handed to a terminal bot no longer stays open for ever when Codex fails its first turn, which ends it as failed, or when you stop the turn and leave, which ends it as stopped after five minutes (with Claude Code from version 2.1.335 on).
- A terminal bot that cannot start on its task, such as when Claude Code asks whether to trust a new folder, shows under Needs you after half a minute, with a notification.
- A terminal bot on Codex tells its result also when it used subagents, and opens its own session again, not one of theirs.
- A terminal bot's session you only opened to read ends its program when you leave it. Each one ran on for good, and at 32 no terminal bot could start any more.
- A terminal bot on Cline hands back its answer. The chat that asked was only told that the work was in a terminal, which had closed.
- On a Mac each chat of a terminal bot left a terminal open in the background process; after some 500 of them no app could open one.
- OpenCode no longer fails, or shows as signed out, when several of its sessions start at the same moment.
- What a terminal bot's chat shows again after a restart has your saved keys masked, as it had before.
- A key saved in Kucedr that turns up in an answer reaches a chat app as stars, as it does the app's own windows.
- A phone you unlink no longer gets the answers of work it started before, and what it was running stops.
- A chat on a newer Claude model goes on after its tools or the assistant's instructions changed. Claude could refuse every message after that.
- The chat app is told when an answer was cut short, or when a message got none.
- A browser tab keeps its site's icon when you follow a link within the site.
- Copy buttons on web pages work after a click; the browser pane refused them.
- A form sent to a new browser tab arrives with what was typed in it.
- A link to a file that opens in a new browser tab no longer leaves an empty tab behind.
- Choosing the workspace you are already in no longer blanks the browser page.
- With two windows on one workspace, the browser page stays in the window you use.
- What you type in the browser's address field stays when the page changes its own address, and an empty tab the assistant opens no longer takes the keyboard from the chat.
- A saved password is not filled when the page changes at that moment, or when the assistant ran a script on that site in the tab or in a window linked to it.
- What is typed in forms in an anonymous chat's direct tabs is no longer remembered.
- A page can choose only the size and place of a pop-up window it opens. The window is hidden while the app is locked, and a file it downloads is asked about in the tab that opened it.
- Closing a tab while the assistant loads it no longer lets Stop quit the app. A page that crashes under the assistant ends that step, and its tab offers saved passwords again once reloaded.
- Opening a page no longer quits the app when the system keystore refuses its key.
- A web link clicked in a bot's terminal in the Bots window opens in a tab you can see.
- A search engine imported from another browser works again for Yahoo, Baidu and Naver.
- The assistant uses the tools of your MCP servers instead of working around them with commands. A server turned on after the app started has its tools in the next message, or in the same reply after a plugin install or a message you add. A tool search says which tools are loaded already and takes the name of a server, and the assistant is told which servers cannot be used and why.
- A slow MCP server no longer uses up the time of the tool call while it starts.
- GitHub's MCP server works with your own OAuth client: enter it under Advanced and connect.
- Subagents are told which tools they can load.
- Uninstalling a plugin also removes the local MCP servers you turned on from it, and disabling one turns them off.
- A skill whose folder lies inside another workspace's folder can be used from every workspace: the assistant reads its files and commands run its scripts. The skill loaded and its files were then refused. Writing there stays refused.
- A command that was approved a folder that does not exist yet, such as the folder of a new skill, can now fill it. It failed on creating the folder after you had approved it.
- A command outside the sandbox can be started from a plugin's skill folder. It was refused there without asking you.
- After a refused command the assistant is told which folder to ask you for, and that a settings folder such as `.git/hooks` or `.vscode` is changed with the file tools, not by a command. Some saved sign-ins, such as `~/.npmrc`, history files and programs such as `ps` need a command outside the sandbox, and on macOS and Linux it now asks you for that. It could ask you to open a folder that did not help, even your whole home folder. For one file in the home folder it now asks for that file only. It is also told when you blocked the place in your permission settings.
- A folder with `*`, `?`, `[` or `]` in its path is refused as a workspace on macOS and Linux. Commands could not run in such a workspace, and it was not closed to the other workspaces. A workspace that is already on such a folder is now closed to commands from the others on macOS.
- The assistant no longer asks you to approve making or deleting a bot when the request names no bot, which then failed.
- A skills folder that lies in your workspace or in a folder you trusted can no longer be replaced by a link to open other folders: a command could do that, and the assistant then read everything behind the link without asking.
- The assistant asks before every change to a file in your skills folder. A file it had created in the same chat could be written again with another text without asking.
- A terminal's output looks as it did when you reload the window or open a chat again, also when it was printed at another width.
- After a restart of the computer the terminals under the chat start in the folder and on the shell they had, no longer all in the workspace folder.
- A text copied from a web page can no longer hide codes that end the paste into a terminal early and run what follows.
- The assistant can run commands on Ubuntu 26.04 when Kucedr is installed from the .deb. A new security setting there stopped every command.
- The assistant can run commands on Windows. The account that runs them could not open Kucedr's folder when it was installed for you alone, as the installer does unless you choose otherwise. No command ran either when it was installed for everyone who uses the PC, or once you had trusted a folder that only an administrator may change, such as one in `C:\Program Files`; one that holds a settings folder such as `.git` still stops them. In a home folder with many files the app also froze for minutes and then gave up. When a folder you blocked cannot be closed to commands, the assistant now knows which one and can tell you, unless closing it took more than a minute.
- On Windows the assistant tells you when the system blocks the microphone or the camera for a recording you asked for, and where to allow it.
- On Windows a message no longer fails when you blocked a folder that Windows does not let you open, such as one of another person who uses the PC.
- On Linux a command no longer fails because the app itself is in your home folder.
- On Linux, Settings › Permissions calls the command sandbox ready only when a command can really start in it.
- A recording on a Linux desktop with Wayland takes the screen or window you pick in the system's window, and closing that window shows no error.
- The button that asks macOS for Screen Recording works in the installed app. It asked only in development builds.
- A coding agent that waits for you no longer makes macOS ask about notifications while you look at Kucedr.
- The Linux .deb installs on Debian 13, Ubuntu 25.10 and Ubuntu 26.04. It asked for a package they no longer have.
- Kucedr has its icon in the Linux application menu.
- Terminals and terminal bots start on Ubuntu 24.04, Debian 12 and Debian 13. The Linux builds needed a newer system library than those have.
- On Windows the Update button opens the release page, as on macOS. It downloaded an installer the app then refused, without a word.
- One saved key your computer can no longer decrypt affects that provider only. Every chat failed, on a local model too.
- The macOS install script replaces the app. It copied the new version into the old one, which kept files the new version no longer has.
- A bot's image tool is no longer stopped after three images in one run.
- An effort picked for a bot on the app's default model is used, and the bot's chat shows the effort it runs with.
- A new chat of a bot follows the bot when you give it another model later. It kept the model the bot had when the chat began.
- A tool a bot must ask before asks also when it is an MCP tool with a long or unusual name, and changing the bot in its form no longer drops the mark from tools the form does not list. The approval has no Allow always there, which let the assistant use the tool without asking while the bot went on asking.
- A bot has the MCP tools picked for it also when other servers have more than 64, and one with a long or unusual name shows as picked in its form.
- A bot learns from chats of a single message too, no longer brings back what you just had it forget, and forgets a chat that was deleted or cleared.
- A bot told what your saved values and keys are replaced with uses them as they are, and so do subagents.
- A bot asks its caller several questions in one turn without losing any but the last, and goes on with a conversation it started also after a restart.
- A background task that was woken by a result works in the headless browser as before, no longer in your browser tabs, and keeps the model or coding agent picked for it, also after a restart.
- A task that handed work on is recorded with how it ended, not as done after its first turn, and its result reaches the chat that asked also when you wrote in the bot's chat meanwhile.
- A bot's result, question or failure is kept until the chat it is for has taken it in, and dropped when that chat is gone. It could be lost when that chat's run failed, or be told to nobody at every start.
- A bot you stop, or that is deleted, no longer leaves its question open in the chat it asked, nor wakes that chat with an old result after a restart. Whoever sent the task hears that it was stopped, where it was told that it had failed.
- When a bot's question is answered from another chat, the chat it was asked in hears of it, and the result still comes there.
- A reply the app starts in an open chat, such as one to a bot's result, shows while you watch also when another reply was running, shows once, and no longer leaves the chat at work until you press Stop.
- A bot's chat open in two windows shows the reply written in the other one once it ends.
- A chat with a bot takes a new name, picture or model of the bot without being opened again, and closes in the bots window when the bot is deleted.
- Always allow for a folder, picked in the chat of a bot with a folder of its own, no longer takes that folder from the assistant, or the workspace files from the bot.
- Changing a bot in its form no longer undoes what the assistant changed in the same bot meanwhile, or turns "follow the app's model" into today's model. What you change just before closing the panel is saved, and a refused name no longer stops every other change without a word.
- A new bot made in the bots window for another workspace is made there at once, so its folder and triggers are checked against the right workspace.
- The type of a bot can be changed in the bots window also when its tasks have a model or coding agent of their own.
- The settings of a bot on a coding agent show the permission it really runs with. They said Ask first for a bot that follows an agent set to allow everything.
- A reply you quote shows above the prompt in the bots window too, with the name of the bot it came from.
- Archived chats of a bot leave its lists, and a terminal that works shows as working in them and is not removed by the chat retention setting.
- The slash menu in a bot's chat lists only that bot's skills and, in the bots window, only what opens there.
- A task's schedule reads as it runs: "Every day" stands only where that is so.
- A background task's schedule follows the computer to another time zone, and after a start only catches up on times since it was set.
- A task that starts when files change watches the folder its bot works in, folders inside it on Linux too, and is no longer started by files the system writes, or again and again by what other bots write in work it led to. The bot is told where the changed files are and when there are more than it is shown.
- A task that starts with the app waits until your account is signed in and, on Windows and Linux, until saved secrets can be read, and no bot starts by itself while the system withholds the encryption key, which made the app quit.
- The address of a task's web request shows as soon as the task is saved. A bot is told when the text of a request, or another bot's reply, was too long and cut.
- When your shell answers slowly once, coding agents, terminals and MCP servers no longer go without your PATH until the app starts again.
- A coding agent installed with npm in a folder that is not on your PATH starts. On Windows the app says that it cannot start those yet, where it told you to install them.
- A terminal opens with its conversation also when its first turn was stopped, and on Claude Code when your shell sets `CLAUDE_CONFIG_DIR`.
- Terminals on Claude Code and Codex start for users whose home folder has an apostrophe in its name, and Kucedr hears a Claude Code terminal whose settings turn hooks off.
- A goal or a stop hook keeps a Claude Code terminal at work: the first end was taken for the last, so the result came too early and the program could be closed in the middle.
- A terminal's chat on Pi goes on with its conversation after the bot's folder changed.
- A bot's terminal is told when it is closed, so its other sessions no longer leave work alone for one that ended, and files with its instructions are no longer left on disk after the computer shut down.
- Moving a bot to another workspace closes its terminals, which went on in the old one.
- A bot on Cline goes on when its chat has filled the model's context, runs with the effort picked for it, stops after as many mistakes in a row as its Retries say, six unless you set them, knows its folder, can open pictures, and keeps a worktree that holds work when its chat is cleared.
- A bot on a coding agent says what to do when its model or agent is not offered any more. Cline went on with a model of another account, and Pi with its own default.
- A bot on OpenCode says in its chat when it or a subagent waits for a usage limit, and ends its turn when the waits add up to more than five minutes. What a subagent asks that it goes on with reaches you, where the turn waited for ever. With OpenCode 2 it says that its chats need version 1.
- The chat of a bot on a coding agent goes back to the agent's default model when you pick it, gets the bot's memory again when its first turn was stopped, and can be cleared or deleted when its agent is no longer installed.
- Codex says that it takes no pictures together with a goal. They were dropped without a word.
- A chat with a bot on Claude that rested for more than 30 days can go on.
- A bot asked for on a coding agent, model or setting that does not exist is refused with the reason, where it was made without it. An effort picked for another model is dropped when the model changes.
- An agent whose sign-in could not be checked once is checked again before a bot is made for it.
- The assistant sees what a bot remembers of its terminals, and searches the memory without being asked to.
- Tasks from other people's bots can use all of their 200,000 tokens, where they ended at about a third, and their end is told as it was. Images count among their three paid calls.
- A bot no longer gets your user profile for a task from another person's bot, whose answer goes to that person.
- Deleting a bot, or a workspace that was a sealed case, also deletes what was remembered before or during that time, and Export of your local data includes what bots remember.
- A bot that asks for your permission while it works for another bot goes on with all of that work when you answer in its own chat. It asks once, also when the app starts again in between or it was answered elsewhere, and a yes from your phone reaches it after a restart.
- A message from your phone counts from when you wrote it, so one that was held up is not taken as a yes to what a bot asked later.
- A bot keeps its permission and plan mode when the assistant puts it on another coding agent, and a background task keeps the permission picked for it when the model or effort of its agent changes.
- The assistant no longer sets up background work that is refused every time, such as starting a recording, and is told when an effort given without a model cannot be saved.
- The runs of a background task that started again while an earlier one waited are listed with how each ended.
- Stopping a bot also stops a start that waits for the network.
- A task that starts after another bot no longer starts by a turn that bot's terminal began by itself.
- A bot's result or question is told once after a restart: not again to a chat that went on with it, not twice in a terminal it waited for, and not twice when the work failed as Kucedr started. One that waits for a terminal goes to its next program when that one closes first.
- A bot that keeps nothing in its memory is no longer told in its terminal that the memory changed or is now empty.
- A bot's result that arrives in the open chat leaves the rest of the window alone. It ended dictation, moved the focus into the prompt, scrolled to the end, closed a message you were editing and took away a reply that had failed or that you had stopped, or a message with files that was never sent.
- A message you write while a reply is running is sent once and never lost when you open another chat, another workspace or Settings before it was taken. It comes back in the prompt of its chat when the reply ends without it.
- What a stopped reply still writes no longer ends up in the next one.
- Retry in a chat with a coding agent sends the files of the message again.
- When a conversation gets too long for OpenCode and it shortens it, the reply still comes, without its notes in it.
- A bot on Cline with a worktree works in a folder that is not committed yet, and what it reads there is checked against the worktree. In a folder that git ignores, or whose contents it ignores, it says that a worktree would not keep its work, which was deleted with the chat.
- A bot can open an OpenCode terminal also when node is on the PATH of your shell only.

### Removed

- Computer use, with its page in Settings and its entries in the tray menu: the assistant and your bots no longer see your screen or take your mouse and keyboard. Each step sent a picture of your whole screen to the model provider, and hiding keys and personal details does not work on pictures. The browser pane and screen recording stay. If you allowed Kucedr under Accessibility in macOS System Settings, you can take it off that list.

## [1.3.0] - 2026-12-21

Changes since 1.2.2 (2026-10-18). Version 1.2.3 carried only the security fixes listed under it; everything else built since 1.2.2 ships here.

### Added

- Workspaces: each workspace has its own folder, chats, browser sign-ins, bots and scheduled tasks. Switch between them from the sidebar header or open one in its own window. Settings › Workspaces names each one, gives it a picture or a colour preset, sets how its new browser tabs connect and whether it follows the Personal chat model, and lists everything that will be removed before a workspace is deleted.
- Chats can be moved to another workspace, and workspace files and folders can be moved or copied to another workspace, with a choice to keep both or replace an item that already exists there.
- A workspace can be a sealed case, with its own memory, knowledge sources and Library, a chained case log, its captures, evidence export and check, and trusted timestamps from a service you choose.
- Plugins: Settings › Plugins lists the installed plugins and the plugin catalogue together in one searchable list, filtered by category. A catalogue plugin installs in one click and is on at once. An installed plugin can be updated when the catalogue has a newer version, turned off and on, or uninstalled, which also removes its saved settings and sign-ins. Plugins bring model providers, MCP servers, skills, apps, scripts, themes and chat channels, and each plugin's page lists what it holds, its settings and a button to open its folder. Kucedr's own apps, skills, themes and scripts come in the core plugin, which is always on. Catalogue plugins that need a newer Kucedr are not offered.
- Model providers are plugins from the catalogue, such as OpenAI, Anthropic, Google, Mistral, DeepSeek or Ollama.
- The assistant can find plugins in the catalogue and install, update or remove them. It asks before each change.
- Settings › Models lists every model your plugins provide, filtered by type. Each model's page shows its provider, context window, supported inputs and attachments, prices and documentation. A provider that publishes its model list shows it live, with a Refresh models button on the plugin's page.
- Your own prices for a chat model, set on its page in Settings › Models from a chosen date, are used for calls the provider reports no cost for. Earlier calls keep the price they were computed with.
- Settings › Usage shows the workspace's model spend by month, provider and chat, and a monthly summary that says how each figure was obtained and exports to CSV. Coding agents, which are billed outside Kucedr, are listed apart and not added to the spend.
- Image, video, music, speech and transcription models are priced too, per image, second, minute, character or request, and what the media tool generates counts in Usage and Run insights.
- A Kucedr account: once signed in, the Kucedr plugin, which comes with the app, offers chat (GPT-5.4 Mini, GPT-6 Luna, DeepSeek V4.1 Flash 1214, Mistral 5 Nano), voice (TTS-1 HD), transcription (GPT-4o Mini Transcribe), realtime voice (GPT Realtime 2.1 Mini) and image (GPT Image 2.6 Flare) models without a provider key, within a monthly token allowance. Settings › Account shows what is used by kind, what is left and when it renews, and the sidebar's account button shows how many tokens are left.
- A provider plugin can sign in through the provider's own browser login, such as EU Login, in place of an API key, from Settings › Providers or the plugin's page.
- Typing `/` in the chat opens a menu of your skills, with the plugin or folder each one comes from, the task commands, your bots, apps, the browser and terminal, some settings pages, themes and file upload. A skill picked there is loaded for the chat, and picking it again unloads it. Typing `@` picks a workspace folder or mentions a bot.
- Settings › Skills › Linked folders reads skills in place from other folders: the shared `~/.agents/skills` folder, the Claude Code and Codex skill folders, or any folder you add. Each one can be switched on or off, or unlinked.
- New built-in skills: `briefing`, `calendar-planning`, `code-review`, `data`, `debug`, `deep-research`, `delegate`, `develop`, `doc-coauthoring`, `explore-code`, `frontend-design`, `inbox-triage`, `kucedr`, `media`, `meeting`, `plugin-creator`, `processes`, `redact`, `refactor`, `ship`, `tidy`, `watch`, `webapp-testing` and `weekly-review`. They come with the document skills (`docx`, `pdf`, `pptx`, `xlsx`) and `mcp-builder`.
- Computer use, in Settings › Computer use and off by default: the assistant can use apps on the computer with the real mouse and keyboard, working from screenshots. It asks once per chat before it sees the screen or takes control. The tray menu turns it on or off and stops it, and on macOS the settings page shows the system permissions it needs.
- The assistant can show a place on a map in the browser pane beside the chat.
- The assistant saves or deletes a fact about you when you ask it to. Settings › Memory lists what it remembers, with the chat each item came from, possible conflicts and retired items, and you can edit or delete each one. Use Memory chooses whether saved memory is added to chats and voice.
- The chat list has pinned chats, categories you drag chats into, multi-select with bulk delete and archive, Delete all chats, undo after a delete, and export of a chat as Markdown, HTML or PDF. Archived chats can be restored in Settings › Chat history.
- Search chats finds chats by the text of their messages, shows the matching words, and opens the chat at the match. Find in the open chat marks and steps through the matches.
- Anonymous mode, per chat, from the navigation bar: the chat and its browser tabs are erased when the app restarts, and the assistant uses no memory, profiles or personal tools in it. It can only be turned on before the first message.
- Each chat keeps the model picked in it, and the composer has a reasoning effort picker, remembered per model, for models that offer one.
- Messages you send while a reply is running wait above the composer as follow-ups, and you can remove them there. The assistant gets them between its steps, without the run stopping.
- A reply can be regenerated, which drops the messages after it. A failed reply has a Retry button, and any reply can be marked good or bad.
- A reply cut off at the model's output limit is marked as cut off, with a Continue button. While a failed model call is tried again, the reply shows which attempt is running.
- A Performance panel under each reply shows time to first token, total time, model turns, input, output and cached tokens, the cost and where it comes from, and a timeline of the model, compaction, subagent, memory, media and tool steps.
- Run budgets in Settings › Chat set how many model turns and tokens one run may use. The chat warns as a run nears a limit, and at the limit the run pauses with Stop run and Continue for one model call.
- Long chats are compacted automatically when they near the model's input limit. The summary shows in the chat as "Earlier messages automatically summarized" and can be expanded. After a failed attempt, a chat is not compacted again on its own until you compact it by hand or clear it.
- A Sources panel lists the web pages and files a chat used. You can load previews, and search and filter them when there are more than five. Images in a reply open in a viewer with zoom, pan and arrow-key navigation.
- The chat shows how many background commands, and how many tasks started from it, are still running.
- A chat outline on the left of the chat jumps between your messages. You can turn it on in Settings › General.
- Screen readers announce when a reply starts, waits for your answer, fails, stops or finishes, and pages have a Skip to content link.
- Settings › Permissions has an Agents section. It lists the tools set to Always Allow for the chat agent, voice, scheduled tasks and coding agents, with an end time for timed ones and Revoke all, and a Recent activity list of tool uses and what was decided. The page also lists the protected locations that are always blocked, and a location can apply to that path only.
- Realtime voice with Deepgram's Voice Agent.
- In a voice conversation, saying yes or no answers an approval that is waiting, and Continue as text ends the voice conversation and carries on in the chat.
- Cmd/Ctrl+Shift+D starts and stops dictation into the chat input. The text goes in at the cursor, and dictation stops by itself after a pause.
- Knowledge indexes PDF, Word, Excel, PowerPoint, OpenDocument and HTML files, where it used to read plain text only. Settings › Knowledge shows the indexing progress file by file and lists the skipped files with the reason.
- Bots: agents of your own in each workspace. Each bot has a name, a short detail such as Developer or Researcher, a description of what it does, an avatar, a model and effort, a folder to work in, and the tools, skills and MCP tools you pick for it. A bot has its own chats and its own memory, kept apart from the main chat's. Bots are listed in the sidebar, and a bot's panel shows its chats above its settings, which save as you change them.
- A bot's avatar can be picked from a library of pictures, uploaded, or drawn by your image model from the bot's name, detail and description, or from a character you name.
- A bot's Type sets what it runs on: Agent (a model), Harness (a coding agent from Settings › Coding, which brings its own tools) or Terminal (the coding agent's own program, in a terminal).
- Background tasks for bots: work a bot does by itself, each in a chat of its own that you can read but not write in. A task starts when you run it, on a schedule, when the app starts, when files change in a folder, on a web request to a local address with a secret (the task gives a ready `curl` command to copy), when another bot finishes or fails its work, or when the computer wakes, is unlocked, gets the network back or goes on battery. In the background a bot uses its ask-first tools without asking. A task that fails three runs in a row waits until you run it by hand.
- Bots work together. The main chat hands tasks to bots, which work in the background and report their result or question back to that chat, and it can create, change and delete bots, asking you first. A bot knows the workspace's other bots and can ask them for help; two bots keep one shared chat. A bot can work on several tasks at once, each in its own chat.
- A bot's menu copies it, moves or copies it to another workspace, opens it in a window of its own, or deletes it; a deleted bot's chats go back to your main chat list. A bot's chats can be renamed, cleared, archived and deleted, one at a time or several selected together.
- A Bots window, opened from the tray menu or from a bot, lists the bots of every workspace and has its own prompt with attachments, dictation and slash commands.
- A bot on a coding agent asks for permissions and answers questions in its own chat. When another bot handed it the task, those asks go to that bot, which passes permissions on to you. The chat has controls for the agent's model, effort and permissions (Ask first, or Allow edits and commands), and, where the agent has them, plan mode, goals, fast mode, Ultracode, a git worktree per chat and retries. The agent's own slash commands work in the chat, such as Codex's `/goal` and Pi's `/compact`, `/export`, `/fork`, `/tree` and `/share`, and files attached to a message are sent to the agent.
- Terminal bots: each chat is a terminal running the bot's coding agent (Claude Code, Codex, Pi, Cline or OpenCode), started with the bot's instructions, model and permissions. Start terminal opens a session on another agent; work handed to the bot opens a new session; all of a bot's sessions share one notes folder. A session's program keeps running while another chat is shown and resumes when the chat opens again. A terminal can be split into panes, which can be dragged to change places and resized, and has find and the usual terminal shortcuts.
- Terminal bots keep running when Kucedr quits or updates, in a separate background process, and are picked up again at the next start (not on Windows).
- Quitting while bots work asks whether to keep them running in the background, quit anyway or cancel. Keep running hides Kucedr until they finish, then it quits. The computer does not go to sleep on its own while a bot works, and a chat a bot was working in when the app closed continues at the next start.
- Needs you: a bot chat that waits for your answer or approval is marked on the bot's row in the sidebar and listed in the bot's panel.
- Settings › Bot network lets your bots exchange tasks with other people's bots through your Kucedr account. It is off by default. Tasks pass through the Kucedr server only while both apps are open and are not stored there, and keys and personal details are masked before a task leaves. The main chat finds bots in the online registry, hands them tasks, and sets which of your bots others may reach.
- A New bot button in the sidebar footer, and an introduction card for bots that can be closed.
- Settings › Coding lists the coding agents bots can run on: Claude, Codex, OpenCode, Cline and Pi. Each signs in with its own account or an API key, and keys saved in Settings › Providers are offered. Each agent has a default model, effort, and either full access or asking before it acts. Claude and Codex run the `claude` and `codex` programs installed on this computer.
- An Activity button in the navigation bar shows the coding agents, scripts and scheduled tasks that are running. Approvals can be answered there, and sessions can be stopped, stopped all at once, continued, deleted, or given a message from their details. Tasks show their last and next run, failures and reports.
- A terminal panel under the chat, opened from the Terminal button in the sidebar footer, the `/` menu or with Ctrl+`: shells in the workspace folder that can be added, split, renamed, killed and shown full size. They keep running across workspace switches and come back after a restart, and web links in them open in the app's browser.
- Settings › Tasks has a form to create and edit a task with its name, instructions, schedule, model and the tools it may use. Schedules are described in plain words, a running task can be stopped, and each task lists its runs with their result and a link to the chat. A task can also run missed runs once when the app starts.
- A task can run when files change in a folder of the workspace (it is told which files changed), or when a program on this computer sends a request to its webhook with its token.
- A task can work through a queue: each run takes the next item, and an item that keeps failing is set aside.
- A task can propose changes instead of making them: it works on a copy of the folder, and you accept or discard its changes in Reports, the new page where every run's report is listed.
- A task can have a token ceiling per run and a cost ceiling per month, and shows what it spent this month. It pauses after several failed runs in a row until you turn it on again.
- An app's window can be a panel or toolbar window, with or without the system frame, transparent, always on top and with a chosen title bar style, set by the app or in Settings › Apps. An app can also be opened in a window of its own from its page.
- Plugin scripts: a chart, map or other script a plugin provides shows as a card in the chat and in a Markdown file. Settings › Scripts lists them, with the settings and keys each one needs, and Settings › Services lists web search and the other services plugins provide.
- A built-in browser pane beside the chat, for you and the assistant: tabs, an address bar that suggests bookmarks and history, bookmarks, a downloads bar, camera and microphone prompts per site, tracker and ad blocking with a count per page, a warning page for known malware sites, and a button to open a page in your default browser when a site refuses built-in browsers. A pointer shows where the assistant clicks and types, which can be turned off in Settings › Browser.
- Private, Tor, proxy and VPN tabs from the mask button next to the new tab button. They keep no logins, history or cookies, and onion addresses open only in a Tor tab. Tor, the proxy and the VPN location are set in Settings › Browser › Connections.
- Settings › Browser imports bookmarks, history, the search engine and sign-ins from the browsers on this computer or from a file, and passwords from a CSV file. It has pages for saved passwords (add, edit, copy, export, undo a delete, sites never saved, an optional primary password), addresses offered on forms, bookmarks and history, and can reopen the last tabs at start. The browser offers to save a password after you sign in.
- The Library is its own page, opened from the sidebar, with file previews, folder covers, search, a type filter and a full-page viewer that steps through files with the arrow keys. Files can be dragged from it into the composer.
- Workspace Markdown editor: a formatting toolbar and a selection toolbar, links, tables, an outline of the headings, inserting files from the Library or images from a URL, embedded audio, and find in file. AI writing in the document can write text, create images and turn text into speech, with the models chosen in Settings › Editor.
- Settings › Editor sets the editor's AI, image and voice models, and the reading options: full width, text size, a white, warm, sepia, dark or true black theme, and the body and heading fonts.
- Word documents and spreadsheets open in the workspace file viewer. A Markdown file can be copied as formatted text and exported as Markdown, HTML or PDF.
- The workspace file tree has search, multi-select, Import from…, export of a folder as a ZIP, and Move unused assets to Trash for a Markdown file.
- The command menu searches workspace files, showing each file's folder, and filters by files, routes, apps, plugins and models.
- Encryption on this device: chats, memory, attachments, your profile and browser history, bookmarks and tabs are encrypted with a key kept in the system keychain. It is on for new installs. An update that finds existing chats turns it on too, says so once on Home and lets you turn it off. Exports still give readable files. The switch is in Settings › Privacy.
- App lock: Kucedr can ask for a passphrase when it opens, after it has not been used for a set time, and when the screen locks or the computer sleeps. It can unlock with Touch ID or Windows Hello, and a forgotten passphrase can be reset with the computer's own account. File › Lock Now locks it at once.
- Hidden from the model: keys and passwords Kucedr recognises are replaced with placeholders such as `[SECRET_1]` before a chat is sent, and put back on this device in the reply and in tool actions. You can also hide emails, phone numbers, IBANs, card numbers, tax codes and VAT numbers, and add your own terms, in Settings › Privacy. Badges in the chat show what was hidden and put back.
- Ask providers to keep less: where a model provider offers it, requests ask for a service that does not store your data or train on it, in Settings › Privacy.
- Settings › Privacy lists where your data goes: the model, search, knowledge and backup services you set up, update checks, the plugin catalogue, the account service, coding agents and plugins. A Privacy button in the navigation bar switches the app lock, encryption, hidden personal details, keep-less requests and allowed sites without opening Settings.
- Settings › Privacy › Command network access: with Only allowed sites on, commands the assistant runs reach only the listed sites. In a chat you are asked about other sites before the command runs, and Allow always adds them to the list. Scheduled tasks are refused.
- Settings › Privacy shows how much space app data takes, by area. It can delete chats that have had no activity for 7, 30, 90 or 365 days, with their attachments (pinned and running chats are kept), and Export everything saves chats, memory, the local knowledge index and settings in one file. The encryption key is never included.
- Backups can be encrypted with a passphrase before upload. Without one, Settings › Cloud warns that files encrypted on this device can only be restored with its keychain.
- Backups can include every workspace folder, skip files above a size limit or matching your exclude patterns, and be stopped while they run. Settings › Cloud shows the time of the next scheduled backup.
- Update checks: once setup is finished, Kucedr checks GitHub for new releases at each launch and every 4 hours, without an install ID; nothing is checked before setup. Settings › General › Updates picks Stable, Beta or Off. When an update is available, an Update button in the sidebar footer installs it on Windows and Linux, or opens its release page on macOS.
- Desktop notifications when a reply is ready or fails, a chat needs your approval or has a question, or a task finishes or fails, unless you are already looking at that chat. Clicking one opens the chat, and the Dock badge counts them. They can be turned off in Settings › General.
- Settings › General: interface size, chat text size, font (Inter, Atkinson or System), sidebar translucency on macOS, an appearance theme from an installed plugin, and links to the terms, policies and third-party notices.
- Settings › Shortcuts lists the keyboard shortcuts of the app, the chat, the workspace editor and browser tabs.
- New menu items: File › Lock Now; a Workspace menu to switch the window's workspace; Actual Size, Zoom In and Zoom Out in View; Font, Chat text size and Window size under Appearance; and Help › Keyboard shortcuts.
- A sound when the assistant starts using a tool.
- Channels: write to your assistant from a chat app on your phone. Each chat app is a plugin; Telegram is the first. Only people you link can write, and the assistant has only the tools you select for channels, in Settings › Channels.
- Settings › MCP tools has a Set all menu that gives every MCP tool the same permission: always allow, ask or deny.
- Model costs are estimated from list prices when a provider does not report one, and shown as estimates with the price date in Usage and Run insights. Chat model settings pages list the prices.
- OpenCode as a coding agent, through its SDK and the installed `opencode` program, and as a terminal bot's program.
- The coding agent's icon on each session in a bot's session list.
- A bot's scheduled task whose time passed while the app was closed runs once at the next start, and a task that comes due while the network is down waits until it is back.
- Settings › Coding shows the version of the installed `claude`, `codex` and `opencode` programs.
- The agent and bots unload a skill by themselves when the task it was loaded for is finished, so its instructions no longer go with every later message. `/skill off <name>` and the badge above the composer still unload one by hand.
- Closing the left sidebar leaves a narrow rail of icons, in place of hiding it: the workspace, new chat, voice, workspace files, the bots and the account, settings and plugins buttons, each with a tooltip. More than three bots are shown as one button that lists them on hover. Cmd/Ctrl+B, the toggle or the rail's edge opens it again.
- Icon buttons across the app show their name in a tooltip on hover and focus.
- When a provider has no API key saved or refuses the saved one, the chat asks for the key in a masked field, saves it with the other provider keys and sends the message again. A provider signed in through EU Login gets a sign-in button in its place.
- Settings › Memory lists what each bot of the workspace remembers, with a delete button per item.
- A workspace's avatar can be a circle, a rounded square, a square or a hexagon, or be hidden, in the workspace's settings.
- Settings › Skills offers the Pi and Cline skill folders (`~/.pi/agent/skills`, `~/.cline/skills`) as sources, beside Claude Code and Codex.
- The `mvp-creator` skill plans a first version of any idea, an app, a service, content, a product, an event or a market test, and sets up the bots that build it: it keeps asking, turn after turn, until you confirm what the MVP is, searching the web for competitors, prices, rules and options along the way, writes a brief with the build broken into tasks, and gives each task to a bot, reusing yours where they fit. Once you approve, it creates the bots, hands each its tasks and checks what comes back, without building anything itself. It comes with the brief template, bot roles, team shapes and worked examples.
- The bot creator skill is now called `bot-creator`, and adds a task that waits for a bot made in the same call once that bot exists, where the call used to be refused.

### Changed

- Onboarding opens in its own window: install at least one model provider plugin first, with the chat providers listed first, enter its key and pick the chat model, with coding agents optional. Signing in to a Kucedr account is optional and can be skipped.
- Settings is reorganised: Settings is now General, Storage is now Cloud, Web Search is part of Services, the Library has its own page, and a search box at the top of the settings sidebar finds any page or setting.
- Voice conversations run in a bar in the current chat, with an animated orb, a timer, a mute button and Continue as text, in place of a separate voice window. They start from the voice button in the composer.
- The model picker opens one popover with a tab per provider, a model search and the reasoning effort.
- Web search providers, such as Brave and Tavily, come from plugins and are set up in Settings › Services, which replaces the Web search page.
- Knowledge indexing skips files that have not changed and reuses their vectors, and reads and embeds several files at once. Search combines keyword and meaning matches over several phrasings of the question, the agent is told which folders and file types are indexed, and it can read the passages around a match. Each workspace has its own knowledge index.
- Chat models that support it reuse the provider's prompt cache across a chat's turns, which makes long chats cheaper.
- Requests to the OpenAI Responses API ask the provider not to store the response.
- The assistant has fewer tools, each taking actions: one each for media, tasks, profiles, skills and memory, and one for app functions such as maps, scripts and recordings. Undo and redo are now part of Edit file. Settings › Chat › Tools lists them this way.
- A permission request offers Allow once, Allow for 1 hour and Allow always, where it used to offer Trust this location, and says why when a command wants a site not on your list, a file may hold credentials, or a plugin changed its tools. Tool calls that ran without asking, under a permission given earlier, are marked under the reply.
- The locations in Settings › Permissions apply to every agent: chat, voice and tasks. The separate permission pages for voice and scheduled tasks are gone. Voice asks before it changes, runs or sends anything, and a task uses only the tools chosen when it was set up.
- Tool calls that only read run at the same time, and permission requests in a run come one at a time.
- Coding agents now run only for bots that run on them, in place of the Code page.
- Apps come only from installed plugins, and an app's page names its plugin and author.
- Scheduled tasks belong to a workspace. A task runs at most once every 5 minutes, and at most three tasks run at once.
- Backups run through a storage script. The Backup S3 script comes with the app: choose it as the storage service in Settings › Cloud, and set its bucket and keys on its page in Settings › Scripts.
- A link preview or an image in a reply loads from its site only after you click to load it.
- The main window reopens at the size it was closed with, maximized if it was, and can go full screen.
- Clicking the tray icon always shows or hides the chat. The tray menu opens the bots and turns computer use on or off.
- The Windows installer is offered in English and Italian, with English as the default.
- New sound effects for clicks, thinking and tool use.
- Updated English and Italian translations for the new and changed screens.
- Updated dependencies, including Electron 44.11.

### Fixed

- Apply patch checks every file in a patch before it writes anything, so a hunk that fails leaves all files as they were. It also keeps each file's line endings, byte order mark and final newline, and removes deleted files only after the new ones are written.
- Edit file keeps Windows line endings, and a file the assistant overwrites keeps its permissions.
- Fetching a web page reads any HTML content type as text, XHTML included.
- A cloud chat model that sends nothing back within 20 seconds, plus the time to upload the request, fails with a timeout, where the reply used to wait indefinitely.
- Knowledge indexing no longer fails as a whole when a file is too large, looks like it holds a password or key, or goes past the file limit: that file is skipped and listed.
- A settings file that is not valid JSON is set aside and defaults are used, so the app still starts. If startup fails anyway, a dialog says why.
- A window whose page crashes reloads itself.
- Signing out works when the account service cannot be reached: the session is ended on this device anyway.
- The main agent knows its identity, character and who you are again without looking them up: your identity, soul and user profiles are back in its instructions on every turn, and in each chat's saved `SYSTEM.md`.
- Deleting a workspace also deletes its browser's cache: the folder is cleared at once and removed at the next start.
- A password copied from Settings › Browser is marked so that clipboard history and cloud clipboards do not keep it.
- A download approved before it has finished gets its SHA-256, and its entry in a case's log.
- Importing sign-ins from Firefox or a Chromium browser no longer mixes container and partitioned cookies into the workspace's jar.
- A capture's record names the proxy its tab was opened with, not the one set in Settings when the capture was taken.
- The browser pane does less work in the background: tab updates are sent together, the autofill script is sent once per page, a changing page title is written to the history once a minute, and saved form values are capped.
- A cloud backup no longer deletes another folder's files: each backed-up folder has its own place in the bucket (its name and an id), so two folders with the same name, on this computer or another, are kept apart and both restore. Folders already backed up keep their old place, where nothing is deleted until you choose Allow deleting for them in Settings › Cloud.
- An edit in a workspace file is kept when saving fails: the save can be tried again without typing, and switching file, renaming or moving waits for it.
- Saving a workspace file keeps its permissions, where it used to reset them.
- Accepting a task's proposal writes only what was reviewed: a proposal that changed since is shown again and nothing is written, every changed file is listed (the list stopped at 200), each file's whole change can be opened, and files that were skipped stay available.
- A run stops at its token ceiling also for the final answer, with a note in place of one more model call.
- A task's webhook answers 202 only when a run starts, and says why with 429, 503 or 409 when it does not.
- Turning encryption on or off also converts each bot's memory and each sealed case's memory and case log, which stayed as they were.
- A file still being attached when you switch chat stays with the chat it was added to, and a late refresh after clearing or compacting a chat no longer replaces another chat's messages.
- Stopping a task that waits for a free agent slot, or while its proposal is being prepared, keeps its queued item and is shown as Stopped; it was recorded as done and the item was lost.
- A backup takes every workspace folder however many there are, and counts a selected folder once; a 33rd folder used to fail the whole run.
- Find in a workspace spreadsheet searches the cells of every sheet, marks the matches and steps through them; it used to answer "No results" for text that was in a cell.
- When the first message of a new chat fails, the error and its Retry button stay on screen; they used to vanish as soon as the chat got its id.
- A bot that was working when the app closed no longer shows as working for good after the restart: its run is kept as failed and the mark is cleared at start.
- Files attached to the prompt of a new chat while its first reply runs are kept when the chat gets its id, and attachment drafts of sent chats no longer pile up.
- Requests to model providers no longer carry the SDKs' `X-Stainless-*` headers, which named the operating system, processor and Node version.
- A chat model can list `stream_options` as unsupported, for providers that refuse the field (Mistral).
- The "Back to home" row in the workspace sidebar header no longer highlights on hover.
- A backup is no longer emptied when a backed-up folder turns up empty: nothing is deleted and the run fails, naming the folder.
- A failed backup reports the storage provider's own error.
- A bot's webhook address stays the same when the app restarts.
- The skill creator (`skill-creator`) builds a skill in the workspace and installs it with one approval, where it used to write in `~/.kucedr/skills` and be refused. It also gives the tool names bots use, and follows the Agent Skills guidance: it gathers the user's own material first, tests a new skill with and without it before installing, and comes with the format rules, writing patterns, examples, script rules and fixes for common errors.
- The bot creator skill matches what bots can do now: it sets up background tasks with their triggers, media and app tools, a bot's own folder and bots on a coding agent or in a terminal, no longer points at a `harnesses` action that does not exist, and offers to try a new bot out before the user relies on it.
- A skill loaded with `/skill` stays loaded when the first reply fails or is regenerated, and a skill the agent loads by itself shows as active in the chat at once. `/skill off <name>` also unloads a skill read from the Claude Code or Codex folder.
- The agent may list the skills to read their descriptions before it loads one; it used to see only their names.
- Skills from the Claude Code and Codex folders switched on in Settings › Skills are offered to those two coding agents as well, which run under Kucedr's own home and did not have them. A skill with the same name in two sources is offered once, the user's own first.
- A skill that another agent links into its folder can have its reference files read in background runs, and is copied, not linked, when it is downloaded or imported.
- The bot editor lists only the skills a bot can load, a bot's chat offers only the bot's own skills after `/`, and making or changing a bot with a skill name that does not exist is refused with the name.

### Removed

- Goal and plan modes, with the `/goal` and `/plan` commands.
- The Code page, with its project list, file browser and coding sessions; `/code` opens the workspace.
- Remote agents (A2A): delegating to remote agents and Settings › Remote agent.
- The periodic health check, its `HEALTH.md` file and its settings page.
- The built-in Telegram channel and its settings: voice messages, group chats, sender lists, the default channel and per-channel models. The other chat apps listed in Settings › Channels, which could not be connected, are gone too. Telegram now comes as a plugin (see Channels above).
- Model and service providers no longer ship inside the app: they are installed as plugins from the catalogue. Black Forest Labs, Cartesia, Cohere, Ideogram, Jina, Kling, Pika, Qwen, Reka and Z.ai have no plugin in the catalogue yet, so their models are not available.
- The `kucedr-app-creator` skill. Apps are now made with `plugin-creator`.
- Uploading an app, and adding an app from a local folder, in Settings › Apps.
- The voice agent appearance setting (Halo and Nebula), the Tray Icon Click setting and the Voice Agent items in the tray menu.
- The voice, compaction and media tool steps of onboarding; these are set in Settings.
- First and last name on the Account page, and the account profile behind them.

### Security

- Commands the assistant runs can never reach this computer, your local network or cloud metadata addresses. Fetching a web page refuses such addresses again at every redirect.
- Reading a file that may hold passwords or keys, such as SSH keys, asks first, and sandboxed commands cannot read those files. Writing into configuration files and dotfiles also asks first.
- Always allow is not offered for broad locations such as your home folder, the disk root or the app's data folder.
- Text from web pages, MCP servers, other bots and computer use reaches the model marked as untrusted data, and hidden text is left out of fetched pages.
- Web search and page fetches are refused when the query or address contains a saved key or token.
- When a plugin changes what its tools can do, the next call of one of them asks again.
- Commands the assistant runs have the usage reporting of common developer tools turned off.
- Provider API keys are saved encrypted with the system keychain and kept out of logs, chat histories, terminals and what coding agents can read. Settings show only a saved key's last four characters.
- Coding agents ignore a project's own settings and extensions, and cannot read the folders where Kucedr keeps keys and sign-ins.
- A catalogue plugin is installed only over https, when the download matches the checksum pinned in the catalogue and is the plugin and version the catalogue lists. A plugin that contains links is refused.
- A custom model provider's endpoint must use https unless it is on this computer or the local network, and a provider's browser sign-in must use https addresses.
- Privileged app requests are answered only from Kucedr's own pages. The local resource protocol serves only media files and refuses `..` and network paths, and embedded frames cannot navigate away from the app's pages.
- The data folder is readable only by your user on macOS and Linux. Client certificate requests are declined, and the browser user agent no longer names Kucedr or Electron.

## [1.2.3] - 2026-12-07

### Security

- Hardened how the agent's sandboxed commands, skill files and workspace files are handled.
- Hardened the packaged app against code injection by other local programs.

## [1.2.0] - 2026-10-12

Changes since [v1.0.2] (2026-07-26). Version 1.1.0 was never tagged; its changes ship here.

### Added

- Goal and plan modes with persistent goal lifecycle, execution budgets, validated response envelopes, and dedicated composer commands.
- A redesigned agent runtime with run state management, cancellation, background tools, retries, context budgeting, subagents, and user-input requests.
- File editing history with undo and redo support, atomic writes, attachment externalization, and safer session persistence and recovery.
- Fine-grained sandbox and permission controls, including path-scoped grants and mandatory one-time approval for destructive actions.
- A knowledge system with local RAG indexing and similarity search, source provenance, scheduled indexing, and evaluation fixtures.
- Embedding support for OpenAI-compatible, Cohere, Jina, Nomic, and Voyage providers, plus consented Pinecone mirroring of indexed documents before publication to the local SQLite index.
- Realtime voice conversations and dictation with OpenAI and xAI support, PCM capture/playback, and configurable realtime voice settings.
- Background microphone, camera, and screen recording tools with status and stop controls.
- App packages, isolated app windows, manifests, stores, import/delete flows, file watching, and app management settings.
- A Workspace Markdown editor and file viewer, plus bundled document, spreadsheet, presentation, and PDF skills.
- Provider manifests and catalogs for models, bots, channels, storage, search, vector databases, and transactional email.
- A Telegram bot channel with credential-backed configuration, voice handling, and sender policies.
- Task scheduling APIs and agent tools for creating, updating, pausing, resuming, deleting, listing, and immediately running tasks.
- MCP local-server import and registry support, server testing, secret handling, OAuth record isolation, and expanded MCP settings UI.
- New model adapters and catalog entries across text, speech, transcription, image, sound, video, and embedding services.
- Data archive and remote-purge controls, database APIs, workspace APIs, and cloud/storage management screens.
- A Library with folders, file import, previews, downloads, moves, and deletion; a Workspace file view and coding-service project and session APIs.
- Structured identity and user profiles with separate name and title fields, separate user pronouns, and generated `AGENTS.md` context from saved profiles.
- Code for version-history file sync with local snapshots, immutable remote versions, and conflict-aware change tracking. Nothing in the app starts it in this release.
- New settings pages for general preferences, persona, permissions, data, storage, apps, Library, Workspace, Knowledge, realtime voice, provider keys, and tasks.
- Provider manifests and catalogs for Black Forest Labs, Cartesia, Cohere, Deepgram, Ideogram, Jina, and Pika, plus expanded catalogs for Anthropic, Google, OpenAI, Qwen, Z.ai, Mistral, MiniMax, Kling, ElevenLabs, and xAI.
- Speech-to-text adapters for Cartesia, Cohere, Google, MiniMax, Qwen, and Z.ai, with streaming transcription support.
- Text-to-speech adapters for Pika, Qwen, and xAI, multi-speaker dialogue synthesis, and text-to-audio adapters for Google, Kling, MiniMax, and Pika.
- Image adapters for Kling, MiniMax, OpenAI, and Z.ai, and video adapters for Black Forest Labs and Z.ai.
- Google embeddings, ordered batch results, and embedding response validation.
- Realtime voice support for Google and Qwen, including audio resampling, transport handling, and conversation history.
- Sound feedback for messages, assistant activity, and navigation, with a menu toggle and a general settings preference.
- Context usage reporting with per-model context limits and token accounting in the conversation view.
- Health checks for scheduled tasks with status history and a dedicated health settings page.
- Knowledge indexing status, progress, cancellation, sanitization, and validation, plus split Embedding, Indexing, Search, Sources, and Storage settings sections.
- Onboarding steps for chat defaults, context compaction, media tools, voice, and per-service configuration.
- Text selection handling, a navigationbar context menu, and media previews in settings rows.
- Broader unit, integration, and end-to-end coverage for the agent runtime, permissions, sessions, providers, apps, channels, MCP, RAG, realtime voice, storage, settings, media, sounds, health, context usage, and model contracts.

### Changed

- Reorganized the main process, preload bridges, shared API types, model adapters, agent tools, and settings routes into domain-focused modules.
- Consolidated model selection and provider credentials into shared stores and a manifest-driven provider catalog loaded at runtime.
- Renamed scheduled jobs from cron/schedules to tasks and recorder tools to explicit microphone, camera, and screen actions.
- Reworked onboarding and provider settings to configure models, bots, vector databases, and storage inline.
- Redesigned Settings navigation around General, Assistant, Brain, and Extensions groups.
- Kept the default agent workspace under `~/.kucedr/workspace`, stored sessions in a sibling `sessions` directory, and standardized the persisted system prompt as `SYSTEM.md`.
- Routed model operations through the unified `window.models` preload API and channel/provider operations through the app API.
- Changed generated media to save into the agent workspace by default and kept backup/restore separate from the version history sync code.
- Simplified channel configuration around provider credentials and a single default channel.
- Improved prompt editing, attachment handling, tool activity, permission prompts, message rendering, navigationbar behavior, audio/video players, and startup layout.
- Updated English and Italian translations for the new and reorganized settings, providers, channels, storage, knowledge, and agent features.
- Restructured the channels settings into a channel list and a single channel detail view.
- Pruned the LLM catalogs to models with tool-calling support, trimming Cohere, Mistral, Reka, and retired Z.ai entries.
- Replaced the light and dark logo images with a theme-aware masked logo and added it to the empty conversation state.
- Moved generated-media saving into a shared main-process module and resolved media directories centrally.
- Updated README, CONTRIBUTING, SECURITY, provider, package, and Supabase documentation.
- Updated dependencies, including the Model Context Protocol SDK, `marked`, `node-cron`, PostCSS, and ts-jest.

### Fixed

- Preserved main-window dimensions correctly when switching compact and regular layouts.
- Prevented startup-page horizontal overflow and corrected multiple settings navigation and vector database routes.
- Hardened plan output validation and reset goal composer state after submission.
- Corrected attachment persistence, interrupted conversation history, session recovery, and cancellation behavior.
- Fixed model context/input/output limits, retry timing, tool signal lifetime, and background tool execution.
- Corrected provider capability lookups, fallback model selection, realtime transcription errors, and embedding result labels.
- Fixed MCP OAuth persistence, secret filtering, import paths, form validation, and server record handling.
- Corrected channel credential lookup, security scoping, and Telegram behavior.
- Fixed recorder data URL parsing, device capture wiring, voice recording controls, and media playback edge cases.
- Corrected Pinecone upserts, RAG indexing behavior, storage endpoints, and synchronization paths.

### Removed

- Legacy project routes and APIs, obsolete tools and prompt context, and superseded navigation and storage synchronization options.
- Legacy widgets in favor of apps.
- Per-model IPC/preload modules and per-kind model stores superseded by the unified models API and shared store.
- Legacy channels IPC/preload surfaces superseded by app-level channel and bot APIs.
- Legacy cron modules and tool names superseded by tasks.
- Obsolete policy settings and policy modules superseded by permissions and sandbox controls.
- Temporary Electron and Playwright driver scripts used during development.
- The apps submenu from the application menu, and the apps and tasks submenus from the tray menu.
- The combined setup models and setup search onboarding steps superseded by the per-service steps.

[1.2.0]: https://github.com/HaraldBregu/kucedr/compare/v1.0.2...v1.2.0
[v1.0.2]: https://github.com/HaraldBregu/kucedr/releases/tag/v1.0.2
