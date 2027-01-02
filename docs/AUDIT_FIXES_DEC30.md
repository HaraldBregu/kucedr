# Audit fixes, 30 December 2026

What a second review of the whole application found on 30 December 2026, and what was changed. It
covered every current feature: chats, bots, background tasks, channels, coding agents, terminals, the
browser, files, plugins, models, voice and settings. The review of a week before is in
[Audit fixes, December 2026](AUDIT_FIXES.md).

| Severity | Fixed |
| --- | --- |
| High | 7 |
| Medium | 89 |
| Low | 149 |
| **Total** | **245** |

- **High:** ordinary use lost data, broke a main feature or did something the user had switched off.
- **Medium:** wrong behaviour people meet, or a gap that needs an uncommon condition.
- **Low:** small, but real.

## How it was done

1. One reader per area read its code, 27 areas in all, and most areas were read twice by different
   readers. Three readers followed whole features, timing and stored data across the areas.
2. Every report was first tried to be disproved, then fixed at its cause. Reports about the same fault
   were fixed once.
3. Fresh reviewers, fourteen in three rounds, checked the fixes and the merges with `dev`. They found 26 faults in the fixes, listed at the end,
   and corrected them.
4. The result was built and run on macOS in a hidden window with a separate data folder and a scripted
   model.

## What to know after updating

- A task page saves only the setting you changed. A task that proposes changes, or that does not make up
  missed runs, stays that way.
- A timed task that the assistant changes keeps its choice about missed runs; a new one still makes them
  up.
- Tasks on a coding agent have their own three places, so one that waits for your answer no longer holds
  up tasks on a model. Limits on tokens and cost do not apply to them.
- An MCP tool set to Deny or Ask keeps that choice when the server changes the tool. An Allow ends when
  the tool changes, and Kucedr asks again.
- A plugin's channels and local MCP servers stop while the plugin is updated or removed. A call that is
  running at that moment ends with an error.
- When a plugin update moves its MCP server to another host, you sign in there again.
- The prompt sends what you typed or pasted: file names and addresses are no longer turned into links.
- Pages the assistant opens in the browser are no longer in your browsing history.
- Tasks, summaries and memory ask the model for a streamed reply, as chats do.
- On Windows a command from a chat with another folder waits until the running commands of other chats have
  ended. After a minute it is refused with a message, and you can stop the other command.
- With the chosen microphone unplugged, dictation and calls use the system's microphone.

## Limits and open choices

- Editing a note in the Text view still writes some Markdown in its own way, such as table spacing and
  plain addresses as links. The meaning stays the same.
- A code block in a numbered list, or an empty first item in a nested list, keeps a note read-only in the
  Text view.
- A terminal chat that Kucedr never heard from is not deleted by age.
- After a refused message is sent with Retry, its text also stays in the prompt, so check the prompt before
  you send again.
- Groups on Telegram cannot be linked yet.
- A server that cannot stream replies no longer works for background tasks, as it did not for chats.

## What was checked, and what was not

- Types, lint and the texts of both languages are clean, and the production build runs.
- In the hidden run about 60 pages opened in English and Italian, a chat answered, a task ran and kept
  its settings after a rename, and what was typed and pasted reached the model unchanged.
- Many fixes were also proved with a small script on the real code. The test suite was not run, and some
  of its tests still expect the old behaviour.
- Not tried: a real microphone, Windows and Linux, real model providers, real chat apps, and real sign-ins.

## Fixes by area

### Running a chat

| Severity | What was wrong, and what happens now | Commit |
| --- | --- | --- |
| High | A phone chat on a coding agent kept working in the old workspace after it switched, so the request was done twice and answered twice; now its turn ends at the switch, nothing is sent from it, and the next run starts in the new workspace knowing that the chat moved. | `4432024150` |
| Medium | The warning near the end of a long run was written into the last tool result, so images, subagents and found tools broke after a reload; now the model gets the warning for that run only and the stored result stays as the tool gave it. | `7042768364` |
| Medium | Reading part of a file with one enormous line could close the whole app; now the read stops with the normal size error after about 2 MB. | `6526d80996` |
| Medium | A command that a subagent left running in the background was killed an hour after the subagent call began; now the one-hour limit ends with the subagents and the command runs on. | `d1cee86524` |
| Medium | While one chat waited on a quiet background command, commands of other chats and bots in the same folder hung for up to 9 minutes; now waiting on a command no longer blocks the folder. | `34f00bbb15` |
| Medium | Asking for a screen recording by voice could wait silently for up to ten minutes for a choice that was never shown; now the assistant is told at once to ask aloud which screen or window to record. | `a573c2ca57` |
| Medium | A reply cut off by a closed connection was saved as if it were finished; now it carries the cut-off notice with Continue, and when nothing had arrived the call is made again. | `6d6e4c5a64` |
| Medium | Compacting a chat could replace the older messages with a summary that stopped mid-sentence; a cut summary is now refused, the chat stays as it was, and the model has room to think and finish the summary. | `39613dd109` |
| Medium | One encrypted file that could not be opened stopped 'Export everything', the export of all chats and their deletion; that file is now exported as it is and everything else goes through. | `753756e8ae` |
| Medium | Chats with the assistant that waited for your approval or answer kept their place, so three of them blocked every other chat, task and voice run; now a chat that waits for you takes no place. | `10bd12e4cc` |
| Medium | When the assistant stopped a bot, work still waiting for its turn and a white board note the bot was still deciding on were missed and started anyway; now both are stopped too. | `3130fab6dc` |
| Medium | A bot chat deleted in another window or by the clean-up of old chats stayed open, and the next message went to the assistant; now the window moves to a new chat with the same bot, keeps what you had typed, and such a message is refused instead of reaching the assistant. | `c93ef97461` |
| Low | On models that declare no output limit, one long reply could go far past a scheduled task's token ceiling; now the model is told how many tokens the ceiling leaves, and a run cut there is shown as stopped at its ceiling. | `705d20278a` |
| Low | Compacting a chat wrote the images and PDFs of the kept messages into the chat file a second time; they now stay in the attachments folder and the chat file only refers to them. | `90d264b21e` |
| Low | A message that was refused before its run and given back to the message field was still saved to memory and learned from; now nothing is kept of it. | `cb7118f363` |
| Low | Saving Settings > Permissions deleted the user's own block on a folder that is also excluded from the workspace; the block now stays, and Reset still clears it. | `c63de2572b` |
| Low | On Windows the evidence of a sealed case could not be exported when the case's name had characters such as ? or *; they are now replaced by a dash in the folder name. | `642e824135` |
| Low | In Files, deleting or opening an item whose name starts or ends with a space acted on the item of the same name without the space; every action now uses exactly the item that was picked. | `372e5e2bc5` |
| Low | When a chat began to wait for you, the next one in the queue started only when another run ended or at the bots' once-a-minute check; now it starts at once. | `9c8609a948` |
| Low | The white board showed some reasons in English whatever the app's language; they now appear in the app's language. | `7e9b4f2ce2` |
| Low | If the app started while its data was locked, board notes cut off by the last close stayed on Working or Deciding until another start; now they are marked failed as soon as the data can be read. | `d7470240b8` |
| Low | When the saved record of a chat's coding session was damaged, every message in that chat and /clear failed; now the next message opens a new session, and /clear works. | `1e4e9d81a6` |

### Background tasks and channels

| Severity | What was wrong, and what happens now | Commit |
| --- | --- | --- |
| High | Changing anything on a background task's page silently turned off the review of its file changes and the catch-up of missed runs; now both stay as they were. Tasks edited on that page before this fix may still have them off, and only the user can turn them back on, in Settings. | `c9f90a7be6` |
| Medium | A task on a coding agent was held back by limits on tokens and cost that such an agent cannot report; the limits no longer apply there and the page says so. | `b99adabf8e` |
| Medium | When the user told the assistant not to make up missed runs, the task was saved with catch-up on and ran late anyway; now that choice is kept, on create and on update. | `6dfe9a08cb` |
| Medium | With three tasks running, a task set to start with the app, after other work or on a device event was dropped; now it waits for a free place and still knows what started it. | `32f2e59288` |
| Medium | Three tasks on coding agents waiting for an approval blocked every other task; now tasks on a coding agent have three places of their own, so tasks on a model go on. | `6ee2b0454c` |
| Medium | The Settings page where a task is approved said "Not scheduled" and hid most of what the task may do; now it shows what starts it, its folder, its model or coding agent, its skills and its MCP tools. The task list in Settings and the bell also name the real start. | `f86fc76f9e` |
| Medium | An open task page kept showing old settings after the assistant changed the task, and wrote them back on the next edit; now it shows the change within about two seconds and saves only what the user changed there. | `493269597f` |
| Medium | After /new in a chat app, /stop said nothing was running while the earlier chat worked on; now it stops the work of every chat of that channel, earlier ones included. | `815fc37991` |
| Medium | A task that starts after another one got only the first 1,500 characters of its reply without being told; now it gets up to 4,000, with a note saying how much was cut. | `b879bfd696` |
| Medium | A task on a model from a provider's live list, or from the user's own provider, was refused at every run as "no longer available"; it now runs, and a model that is really gone is still refused. | `ebca274779` |
| Medium | After a saved task was changed to start on a web request, its page kept asking to save it; the address and secret now appear as soon as the change is saved. | `7fe952b174` |
| Medium | A main chat, background task or channel chat on a coding agent could promise results from a command that is stopped when its turn ends; now the agent is told to wait for such a command within the turn. | `79fcd89831` |
| Medium | A background task that failed before its chat started, for example because its folder or model was gone, sent no notification; now it does, and a click opens the task's page. | `242a2ad452`, `4361bdb72e` |
| Low | Removing a channel, or unlinking the only person who could answer, left a bot's coding agent waiting forever for a permission; now the request is declined. | `32e2443aa6` |
| Low | The details of a session opened the workspace's file when the task had worked on a file of the same name in its own folder; relative names now count from the task's folder, so files outside the workspace are no longer listed. | `df5c1162df` |
| Low | Removing, in Settings, the task or channel whose page was open behind it closed Settings; Settings now stays open and the page behind goes home once Settings is closed. | `5eca66e896` |
| Low | Adding, removing, unlinking or changing a channel was shown only where it was done; every open view of the channels now follows at once. | `5b0bcf66b8` |
| Low | The Skill checkbox in a task's Settings form did nothing for a task with its own list of skills; it is now shown only for older tasks, where it works. | `96b41925eb` |
| Low | Settings > Voice > Tools listed bot, subagent, memory, skill, plugin and media permissions that a voice conversation never has; it now lists only the tools voice has. | `bc26ec0866` |
| Low | With the text of a task emptied, no other change on its page was saved and nothing said so; the other settings are now saved, and the page says that the saved text stays until a new one is typed. | `7aec5085e8` |
| Low | After /new, picking another bot for a channel left the earlier chat's run working for nobody; the runs of all the channel's earlier chats now end. | `cd0571c00f` |
| Low | A run waiting for a free place was lost when anything about its task was edited; it is now dropped only when the start changes, the task needs approval again or the task is deleted. | `d7f5ff3eaf`, `542703c006` |
| Low | The two pages where a task is approved did not show whether it works on a copy to review or makes up missed runs; both now do. | `7dd9a7e9ec` |
| Low | Changing an option of the chat model in a workspace that follows the default silently took new chats off their coding agent; now the coding agent stays when only an option changes. | `3e6411f6ed` |
| Low | When the assistant listed the background tasks it got every stored file change of the last 20 runs, so the list could be cut and lose other tasks; now it gets a short record of each task. | `4f930a930b` |
| Low | A background task whose folder is gone failed with 'The trigger folder was not found in undefined.'; now it names the folder and says to pick another one. | `3a75e550ec` |
| Low | When the saved list of coding sessions was lost, every chat on a coding agent failed on each message and /clear did not help; now the next message starts a fresh coding session and /clear works. | `5639fbc03c` |
| Low | Some coding agent errors were always in English and spoke of 'this bot' in the main chat too; now they follow the app's language and the missing-model text names no bot. | `8c45ec58b7` |
| Low | The number on the app icon did not go down when a task's run or a channel's chat was read on its own page; now it does. | `fd914ec9da`, `8ef1edfc5b` |
| Low | A task that follows another was handed yesterday's reply when the other task failed before its run had a chat; now it gets the run that just ended, or its error. | `22cf29cd20` |
| Low | Unlinking one person from a channel stopped another linked person's work in the same group and removed the group's command menu; now both stay while someone linked still uses the group. | `bc09210859` |
| Low | The error for compacting a chat that a coding agent answers in was fixed English text; it now exists in English and Italian. | `7a91aa3fd1`, `87352fe24d` |
| Low | Renaming a task could make the app forget a run it had missed; now only a change of the task's times, of its approval or of its catch-up setting starts the count again. | `00854a22b6` |

### Bots and the board

| Severity | What was wrong, and what happens now | Commit |
| --- | --- | --- |
| Medium | A bot that was switched off while a board note waited for the network, or while the bot was still deciding on it, started work anyway; now it starts nothing, a note it had not read waits until it is on again, and one it was deciding on is marked skipped with 'The bot was switched off.' | `e2f8b985d3` |
| Medium | A board note picked up later was decided with Personal's default model; now it is decided with the model of the note's own workspace, and whether a bot's work needs the network is judged by that workspace's model too. | `c45697646f` |
| Medium | In a copied bot, a task that starts after another task waited for the original bot's task; now it waits for the copy's own task. | `660430c948` |
| Medium | Copying a bot with a paused task made a copy whose task ran by itself; now the task stays paused in the copy, as the dialog says. | `d27207aae4` |
| Medium | One background task that was not filled in yet stopped every other change to the bot from being saved; now the other settings are saved and only the unfinished task waits. | `236db4a3ee` |
| Medium | After a task was removed, a task that waited for it still showed the old start and could not be saved; now it shows as started by hand and can be edited. | `52f7fdcfc1` |
| Medium | A coding agent signed in to under Settings > Coding did not show for bots, tasks and channels until the window was reloaded; now every open window reads that agent again right after the sign-in. | `6c5587e67e` |
| Medium | What a bot did on a coding agent was sent to the app's default model to be remembered; now the bot's own model is used, and the default only when the bot has none. | `7a91aa3fd1` |
| Medium | After a bot chat was deleted or archived, the bot lists still pointed at it, so a click on the bot opened the deleted chat and the main assistant answered there; now every window reads its chat lists again right after the change. | `ad8c5f64d2` |
| Medium | One refused change in the bot sidebar held back all later ones, the Enabled switch included; now every setting and every task is saved on its own when the whole change is refused, and only the refused part waits. | `6435201ac6` |
| Low | When the assistant stopped a bot while the network was down, a white board note that waited for the network was still taken by the bot afterwards; now the stop covers it. | `872133c2e3` |
| Low | A picture still being drawn when the bot dialog was closed landed on the next bot; now it is dropped, and the next dialog can draw at once. | `87aac1bfab` |
| Low | Folding the sidebar while New bot or Copy bot was open emptied the form; now what was typed stays, also when the first bot of a workspace appears meanwhile. | `9cef93ceb8` |
| Low | A bot whose own folder was gone, or had come to overlap another workspace, refused every change; now it can be switched off, renamed and changed, and it still starts nothing in that folder. | `87fb24e61c` |
| Low | A white board note stayed on working until the next app start when the bot's chat on it was stopped, deleted or its bot switched off while it waited for another bot; now it is marked failed with 'It was stopped.' at once. | `e8bbf1aa92` |
| Low | After a restart a white board note was marked failed although the bot was only waiting for work it had handed to another bot; now it stays on working and ends as done when that work comes back. | `ad149921ca` |
| Low | While offline, whether a bot's work could start was judged by the app's default model; it is now judged by the model of the bot's own workspace. An earlier commit on this branch had already done this, so I changed nothing. | `c45697646f` |
| Low | A chat a bot started from the white board said 'From another bot'; it now says 'From the white board' ('Dalla lavagna' in Italian). | `7f8a3a9e7c` |
| Low | In the bots window a bot whose background chat waited for the user looked idle; it now shows 'Needs you' there too, as in the main window. | `753fdef2b6` |
| Low | One dropped connection or rate limit marked a white board note as failed for a bot for good; the bot is now asked up to two more times when the failure is a passing one. | `78e1b5c0a9` |
| Low | Eight bots waiting for the user's approval could keep a ninth from starting with no time limit; a bot that waits for the user now holds up no other. | `eb69a820df` |
| Low | A paused task switched to By hand and back to a schedule still read as paused although it ran; the sidebar now takes the pause from the saved task. | `a65925c36c` |
| Low | A change typed just before leaving a bot's name or task page in the bots window was dropped without a word when the app refused it; the sidebar now shows the bot's name and the reason. | `1cf61475c9` |
| Low | Edit bot, chosen on the library, a task or a channel page while the bot sidebar was hidden, opened only the chat; now the settings open the first time. | `729d5626d0` |
| Low | The hint of a Files start spoke of the workspace files even for a bot with its own folder; it now says the folder is inside the one the task works in, in English and Italian. | `d93240baa7` |
| Low | Chats a bot has through a chat app such as Telegram were mixed into its own chat list and went with 'Delete all chats'; they are now left out, and deleting the open chat no longer leads to a read-only one. | `d8b957f723` |

### Coding agents and terminals

| Severity | What was wrong, and what happens now | Commit |
| --- | --- | --- |
| High | On Windows, a command from a chat, bot or task with another folder ended every running command of the other chats without a word; now it waits up to a minute for them to end, can be stopped while it waits, and is then refused with a sentence saying that a command of another chat or folder is still running and that the user can stop it. | `ee05f670dc` |
| Medium | After one failed read of a provider's model list the app showed no models for an hour, even after the user signed in or corrected the key; now a new key or sign-in makes it read the list again at once. | `f9053d6457` |
| Medium | A page or API whose server always sends compressed data reached the assistant as unreadable characters; now it is decompressed first. | `e15ac90285` |
| Low | When a command could not be started, the sites you had approved for that one command stayed open to other commands until the app was restarted; now they are closed again. | `599bdcd0e9` |
| Low | Every run of a task that works on a copy of the files left a coding project behind for good, and each coding turn read all of them from disk; now a project goes once its copy and its session are gone, and the projects are read from disk only once. | `7d0ac2d45d` |
| Low | A message sent from Activity while Pi carried out /compact, /export, /fork, /tree or /share was shown as taken and then lost; now it is refused, so the text stays in the field, or it starts the next turn when the session is not a bot's. | `d8f03d20f5` |
| Low | When an image provider with this protocol refused a prompt, the user waited about four minutes and then read about a timeout; now the refusal ends the wait at once and the message names the provider's status. | `9d565180c7` |
| Low | A click on the notification that a coding agent asks for permission could bring up the Bots window, the browser window or a pop-up without showing the request; now it always goes to the main window and opens Activity there. | `ea3cc7a08e` |
| Low | A variable with several lines, such as a key, reached coding agents and bot programs cut to its first line on macOS; now it arrives whole. | `54b404cf8e` |
| Low | Knowledge skipped valid Excel files as empty when their elements carry a prefix such as <x:row>; now their rows are indexed, and an empty shared text no longer shifts the texts after it. | `5b22d54df2` |

### Windows, menus and notifications

| Severity | What was wrong, and what happens now | Commit |
| --- | --- | --- |
| Medium | Pages already open when a workspace became a sealed case were left out of the case, and kept feeding it after the seal was removed; open tabs and running downloads now follow the workspace's present state at once. | `2f71eab2af` |
| Medium | In the browser's own window the Browser menu was greyed out and find, bookmark, save and print keys did nothing while the page had the keyboard; the menu and the keys now work there. | `2db3bfee2a` |
| Medium | Passwords, bookmarks, history or settings opened from the browser's own window showed those of whatever workspace the main window had open; they now open for the browser's own workspace. | `7788c95c48` |
| Medium | The dialog for deleting a workspace did not say that its bots go too; it now names them with their instructions, tasks and memory, mentions open terminals, and says that only the assistant's memory is kept. | `fd707ca07c` |
| Medium | Programs in the terminals of a deleted workspace ran on out of reach, even after a restart; they are now ended when the workspace is deleted, also with no window open. | `9d0a249796` |
| Medium | A link clicked in Files, or Browser > New Tab chosen there, opened in a browser that stayed hidden if it had been hidden before; the browser is now shown, and hiding it in one workspace no longer hides it in the others. | `aca5b519cf` |
| Medium | Switching workspace with a file open in Files looked for that file in the new workspace and overwrote the file remembered there; the new workspace now opens its own last file. | `248bc4453a` |
| Medium | Closing Settings ended a running voice call and put the chat in place of the open terminal, and a restart on a bot's chat closed the terminal that should have opened again; all three now stay as they were. | `cfcac65c82` |
| Low | A language chosen in one window did not reach the other open windows; now all of them follow at once. | `ff2cde8e6e` |
| Low | Under a chat from Telegram or another chat app, the folder button showed and opened the folder of the window's workspace; it now shows and opens the folder of the workspace that chat works in. | `7b72b340bd` |
| Low | When a workspace was deleted while its browser was in its own window, that window stayed open with dead tabs; it now closes with the workspace. | `d5cee8ea27` |
| Low | The mouse's back and forward buttons and the macOS swipe did nothing in the browser's own window; they now move the tab as they do beside the chat. | `3f3c230108` |
| Low | The browser's own window stayed at 100% whatever app zoom was set; it now follows the setting, and so does the Bots window, which had the same fault. | `42ec28315c` |
| Low | Closing a private or proxy tab silently threw away a download the user had agreed to; the download now goes on, stays listed until it ends, and the private data is cleared after that. | `e54cda8ca2` |
| Low | With the browser closed, the assistant said the user had been asked for the primary password though nothing appeared; the question now comes as soon as the browser shows that tab, and the assistant is told to ask the user to open it. | `c173a246dc` |
| Low | After Locate folder, an open Files page kept the error or the old folder's list; it now lists the new folder right away and watches it. | `74ac8b1cc5` |
| Low | With the browser in its own window, Browser in the "/" menu and most items of the Browser menu did nothing in the main window; they now bring the browser's window forward. | `087e7c9238` |
| Low | A browser moved out of a narrow pane at the right screen edge opened partly off the screen, its window buttons included; it is now moved back so that all of it is on the display. | `31173e4b02` |
| Low | Right after the browser moved into its own window its shortcuts did nothing until a click, and Cmd+W closed the whole window; the keys now reach the browser at once. | `603e91b6a5` |
| Low | The Browser menu left a task's or channel's page for the chat page; it now stays there and the browser opens beside it. | `4921136cff` |
| Low | With a file open beside the chat, Cmd+F or Ctrl+F pressed in the terminal opened the file's find bar; the keys now stay with the terminal. | `1a8d82203c` |
| Low | Starting Kucedr a second time, or clicking a run notification when no main window was known, could bring up the hidden Bots window, a pop-up or a hidden PDF export; only a main window or the start window is now picked. | `e5855276ff` |
| Low | The list of terminals of a deleted workspace, with folders and command names, stayed in the app window's storage for good; it is now removed with the workspace, together with unsent drafts and the other things kept there for it. | `7644990235` |
| Low | A change to a bot made less than 400 ms before quitting was refused and lost, and one to a background task was not even sent when its window closed; both are now saved. | `1452ad6445` |

### Chat page

| Severity | What was wrong, and what happens now | Commit |
| --- | --- | --- |
| High | File names such as readme.md, addresses and names such as __init__ typed or pasted in the prompt were turned into links and styles before they were sent; now the model gets them as they were written, and documents no longer link file names to web addresses either. | `58537ad8af`, `0dd9a45690` |
| High | A table copied from a spreadsheet or a web page lost its rows and columns in the prompt and became one run of words; now it keeps one line per row with tabs between the columns. | `af2db7ea84` |
| Medium | A chat started in a git worktree and not sent yet went on in the folder of the workspace after a restart, without a word; now it keeps its worktree. | `9fde975529` |
| Medium | A chat opened from Files, or from a notification or the sidebar for another workspace, could stay hidden behind a terminal left open there; now the chat shows. | `f8af7c20bd` |
| Medium | The shortcuts for a new chat, for the prompt and for dictation worked unseen behind an open terminal or app; now the chat comes to the front and its prompt gets the focus. | `be3c1c48c2` |
| Medium | Going back to a chat left during a voice call, or reloading the window, started the call and the microphone again by itself; now only the Voice button starts a call. | `dc2efa3ba6` |
| Medium | Compacting a chat that a coding agent answers in only took its earlier messages out of view, as the agent keeps its own copy; the sidebar no longer offers it there and the app refuses it. | `3a51fd5778` |
| Medium | A message with files that was too large for the model was lost, text and files, once another chat was opened; now both go back into that chat's prompt and stay there. | `d8f335a583` |
| Medium | Two windows on one workspace overwrote each other's terminal list, so a running shell could end up in no list; now each window lists the terminals the other adds and drops those it kills. | `d99d4251e4` |
| Medium | Text pasted into the prompt had its lines doubled and lost indentation and blank lines, and a draft could change again when it was put back; now pasted text, drafts and recalled messages keep every line and space inside the text. | `23b61b2f1b` |
| Medium | An already answered question card took the cursor out of the prompt each time it was drawn again; now the cursor moves to the card only right after you answer it. | `d5a317c9db` |
| Medium | Editing or regenerating a message while its reply was being stopped could mark another chat, opened meanwhile, as answering; the new reply now starts in its own chat and workspace, out of sight, and the open chat stays as it is. | `06138c27bd` |
| Medium | Archiving or moving a chat that was still answering closed whatever the user had opened by the time the reply ended; the app now leaves only that chat, and only if it is still the open one. | `5e88c7e5f2` |
| Medium | A terminal picked in the sidebar or opened with Ctrl+` stayed hidden under an open plugin page; it now takes the place of that page. | `5a09eaa0a3` |
| Medium | The shells of a deleted workspace went on running; the round before ends them, and this round also ends those that an earlier version of the app had left running. | `7833174f47` |
| Medium | Pressing Enter during live dictation sent the message but went on listening, so the last words were lost or the sent text came back into the prompt; now Enter or Send ends the dictation, waits for the last words and sends everything once. | `a70a302afb` |
| Medium | A message sent while a reply was running and then refused was dropped if something new had been typed meanwhile; now it comes back into the prompt above the new text. | `d2ef5bb192` |
| Medium | Clicking Reply, taking a quote away or using a shortcut during a dictation deleted what had been said; now it ends the dictation as Confirm does and the words stay in the prompt. | `6d3cb9d51d` |
| Medium | Words of a live dictation that arrived after another chat or page was opened were lost; now they go to the prompt or draft of the chat they were spoken in, replacing the unfinished part already written there. | `92205efb43` |
| Medium | Messages queued during a reply stayed only in the unsent bubble when their send was refused, and were gone after leaving the chat; now their text goes back into the prompt and the draft, before anything typed since. | `bb4036cfa0` |
| Low | About 27 Italian texts had lost their accents. They are written correctly again. | `5e8a8a7554` |
| Low | A relative path named in a chat with a worktree opened the copy of that file in the workspace; now only files of the folder the chat works in are linked. | `d9c264b12a` |
| Low | While a terminal covered the chat, the app thought you were reading the chat and sent no notification when its reply ended or it needed you; now it does. | `24ebe293e3` |
| Low | A text of more than 1 MiB pasted into a terminal was dropped without a word; now all of it arrives. | `2d4c11a359` |
| Low | With Background tasks folded, the collapsed sidebar's card showed no tasks or old ones, and Stop all was greyed out while a task ran; both now use the current tasks. | `1c2c4cb0d2` |
| Low | After a restart, a message typed but not sent in a bot's new chat went to the main assistant; now the chat is still the bot's, on the coding agent picked for it. | `d1a8c5ecdf` |
| Low | The picture viewer opened from a bot's reply also paged to the bot's avatar and to tool icons; now it holds only the pictures of the reply. | `d3d0044aeb` |
| Low | A message still waiting for its turn appeared in the prompt again after opening another chat or page and could be sent twice; now the prompt stays empty, the message comes back only if its run fails, and anything typed meanwhile is kept. | `34ddd300fb`, `969bbe04c6` |
| Low | Pressing the check button a second time while a dictation was being transcribed threw the text away; the second press is now ignored and the text arrives. | `ec1b2aae87` |
| Low | A dictated text was lost, or landed in another chat, when the user changed chat while it was being transcribed; it now goes to the prompt or the saved draft of the chat it was spoken in. | `d2d6e5c661` |
| Low | Pressing Enter with only a file attached while a reply was running stopped the reply; now the user is told to wait for the reply to finish, as already happened with a file and text. | `f8a8774203` |
| Low | Holding Enter a moment too long sent the message and then stopped its own reply; one press now sends once, however long it is held. | `83641221a6` |
| Low | Maximize or Restore could be clicked in the menu of a terminal with a single pane and did nothing; it is now greyed out there. | `fd9f1e1b73` |
| Low | On macOS, variables meant only for the app reached its terminals when the app was started from a shell; they are now left out there too, as on Linux. | `cd17374eff` |
| Low | A table or an underlined line put back in the prompt changed when it was edited; the prompt work of the round before already fixed this, so nothing was changed now. | `58537ad8af` |
| Low | The first line of a pasted piece of code lost its indentation when it was sent; a message with several lines now keeps it. | `c5ab66c6b8` |
| Low | A text over 50,000 characters in the prompt was cut without a word when the chat was left; it is now kept whole. | `f08f6510bb` |
| Low | A single word copied from VS Code was pasted into the prompt as a code block; a word or part of a line is now pasted as text. | `c04f3ae32b` |
| Low | Opening a second window made the app forget that the terminal was open, so it stayed closed after a restart; a second window no longer changes that. | `77e8ddb029` |
| Low | Settings closed by itself when the bot of the chat behind it changed or was deleted; it now stays open, and the chat moves to its right address once Settings is closed. | `fb687679ea` |
| Low | A refused message that quoted a reply came back without its quote after a visit to another page or chat; now the quote comes back with the text. | `1e5ba57198` |
| Low | A recording still being written down after its page was left could end a new dictation started meanwhile and throw its words away; now the new dictation goes on and both texts are kept. | `69cefad272` |

### Models, voice and dictation

| Severity | What was wrong, and what happens now | Commit |
| --- | --- | --- |
| Medium | When the user talked over the assistant, the part of the reply already spoken disappeared from the saved conversation; now it is saved the moment the user starts to speak, in the right place before their next message. | `e55b698ba8` |
| Medium | Pressing End or Continue as text in the middle of a reply lost that reply, and on GPT Live also the user's last sentence; now everything already transcribed is saved before the conversation closes. | `ba80a557ae` |
| Medium | A background task failed when one answer of the model took longer than five minutes; now it runs on as long as the model keeps sending, and a connection that goes silent still ends and is tried again. | `f37cf22674` |
| Medium | A provider's 'out of credits' refusal was taken for a chat that is too long, so the chat was compacted and then failed anyway; now the refusal is simply shown. | `9ec51884ff` |
| Medium | The thinking level picked for a Gemini model or for three Mistral models was never sent; now it is, and only as a level that the model lists. | `973deee012` |
| Medium | One failed status check threw away a video that was still being made and already charged; now the check and the download are repeated for up to five minutes while the connection or the provider fails for a moment. | `267ef51592` |
| Medium | Compacting a chat could fail for models that think, or save a summary cut in the middle; the small limit is gone, and a summary that stops halfway is refused instead of replacing the older messages. | `f5cd98772e` |
| Low | Leaving the chat at the moment dictation started could turn on the microphone for a page that was gone; now it stays off. | `cb7dcc656d` |
| Low | A voice reply cut short by the provider's safety filter or length limit ended the whole call with a raw code such as content_filter; now only that reply ends and the call goes back to listening. | `9689c51218` |
| Low | When the speech service ended live dictation by itself, the panel kept saying Listening with the microphone off; now it closes, the text written so far stays, and a message says why when the service gave a reason or the connection broke. | `2368f42868` |
| Low | When the connection to a model broke in the middle of a reply, the app showed a raw English text such as "terminated" and gave up; now it asks the model again if nothing of the reply was shown yet, and otherwise says in the user's language that the connection ended. | `77bd8d6d1c` |
| Low | A bot's reply that was cut off was passed on as "finished the task"; now whoever gave the work is told that the reply was cut off before its end. | `53c27efc8c` |
| Low | Three background tasks on coding agents that waited for an approval left the user's own coding-agent chats only one place; now those tasks take no place from the user's chats. | `d999766dab` |
| Low | A message from Activity that a bot's coding session could not take gave a fixed English error that was wrong while the agent was only busy; now it says in the user's language that the session cannot take a message now and to write in its chat. | `66e4900138` |
| Low | In a bot's new chat started on a coding agent, a model picked before the first message was forgotten after a restart; now it is kept. | `d3c9b30039` |
| Low | The character text typed for one new bot stayed in the form and was used for the next bot's picture; now it is empty each time the form opens. | `3aa4c938bf` |
| Low | When the microphone was unplugged during recorded dictation, the recording was lost and the panel stayed on Recording; now what was recorded is written into the prompt and the panel closes. | `df4d76b2b9` |
| Low | After Confirm, live dictation could wait without end and keep the dictation button disabled; now, after 30 seconds without a word from the speech service, it stops, keeps the text and says why. | `7b27896481` |
| Low | When a gateway answered 'success' with only an error inside, tasks and compaction showed 'Cannot read properties of undefined'; now the provider's own message is shown and a passing failure is tried again. | `9e978f3666` |
| Low | When the chosen video model was no longer available, another paid one was used without a word; now the request stops and says that the model is unknown. | `87352fe24d` |
| Low | On the Kucedr account, a tool call that DeepSeek wrote as text showed as raw markup and did not run; now it is read as a tool call, as with the other DeepSeek providers. | `6a36007cb3` |
| Low | When the provider refused a dictation after Confirm, its connection stayed open in the background; now it is closed at once. | `d592b36f01` |
| Low | A voice session that failed to start or ended without a word left an empty 'Untitled chat' in the history; now nothing is saved until something is said. | `b6f2eef04a` |

### Plugins, MCP servers and bundled skills

| Severity | What was wrong, and what happens now | Commit |
| --- | --- | --- |
| High | On Windows, updating or removing a plugin failed while its channel or local MCP server was running; now they are stopped first, with up to five seconds to end, and channels start again after an update. | `cbb0f320f2` |
| Medium | After signing in to an MCP server on its Settings page, the next change on that page deleted the sign-in, the tool list and the tool permissions; now all of them are kept and the page shows the server as added, with its tools. | `93d5d70cbd` |
| Medium | An MCP tool set to Deny or Ask lost that choice when the server reworded the tool or its connection changed; now Deny and Ask stay, and only Allow ends when the tool changes. | `745965c640` |
| Medium | After a server's token or command changed during a chat, its tools could run without asking; now a tool runs without asking only if the user allowed exactly the tool it is now, and otherwise the app asks. | `51536e134a` |
| Medium | A result over 1 MB from a remote MCP server always failed, although the app accepts larger pictures; now results of up to 21 MB arrive, and the message names that limit. | `c4fae0504d` |
| Medium | Turning on a plugin's local MCP server for the first time erased the environment values the plugin ships; now they are kept. | `c2ce1f0fcb` |
| Medium | When a plugin update changed the address of its remote MCP server, the saved server kept the old address and stayed behind when the plugin was removed; now it moves to the new address and is removed with the plugin. | `c2ce803f7c` |
| Medium | When a note stood between the sub-items of a planning item, the item was filed as done and its open sub-item was left under another item; now the whole item is read, stays open, and always moves in one piece. | `1c86eb0356` |
| Medium | When a plugin update failed and the old version could not be put back either, the cleanup deleted the only copy of the plugin; that copy now stays and is put back at the next start. | `952db92ebe` |
| Low | Quitting Kucedr right after typing in Notes lost the last words; now open app pages may save before they are closed, and one that does not finish within a second is closed anyway. | `ac88613d1f` |
| Low | A bundled app could not be opened after a debug app folder with the same name was deleted from disk; now the bundled app opens again. | `af83b6aa07` |
| Low | A plugin install that ended after Settings was closed opened Settings again over the user's work; now the page moves on only if it is still the one shown. | `900f34a217` |
| Low | Closing Settings with Escape after changing the command of a local MCP server with saved values dropped the change silently; now the app asks first, then saves or drops the change and closes. | `a3d180ec93` |
| Low | Moving a finished planning item replaced code at the end of its text, such as a flag or a file name, with 'done'; now the text stays and the status is added after it. | `235c06edf1` |
| Low | In a changelog whose headings have no square brackets, a new release was written below the oldest one; now it goes above the latest release. | `1a3496e628` |
| Low | The documentation check reported an existing npm script as missing when a sentence ended with its name; now it reads the name without the full stop or colon. | `1c9879f1f2` |
| Low | The saved change of a benchmark run could not be applied again when it ended with an empty line; now git writes the file itself and it applies. | `705ba2d01b` |
| Low | The four log scripts damaged some accented letters and emoji in large events; now the text is logged exactly as it was. | `af003a8a17` |
| Low | In Paint, going home or closing the window right after the last stroke lost that stroke; now the picture is saved before the page goes away. | `725f7b289a` |
| Low | In Notes, a rename that failed left a text field in the list that no longer reacted; now the field closes, the old name is back and the error stays visible. | `fda60f4688` |
| Low | When a plugin update turned an MCP server from remote to local, the old saved remote server stayed and hid the new one, and the other way round the old local copy stayed even after the plugin was removed; now the old one is deleted and the new one is used, without the old sign-in or values. | `4eec214552` |
| Low | After the address of a signed-in MCP server was changed, its page still said Authenticated although the sign-in was gone; it now shows Connect with OAuth again. | `384ef23695` |

### Settings

| Severity | What was wrong, and what happens now | Commit |
| --- | --- | --- |
| Medium | Export and Purge of conversations failed with 'Assistant session not found' once some of the listed chats had been deleted meanwhile; both now act on the chats that exist when the button is pressed. | `8802c83001` |
| Medium | After a purge of the memory the Memory page still listed every remembered fact; the list is now read again right after the purge. | `66dc4a6da9` |
| Medium | A memory setting switched on and off again during the first save stayed stored as on while the page showed off; the last position is now always the one stored. | `3d6b60437f` |
| Low | Opening the coding settings with an unsupported version of OpenCode raised an unhandled error behind the page; the page now shows an empty model list and the reason. | `133e3227f7` |
| Low | Flipping the default-model switch of a workspace emptied the custom provider's models from the three model lists; they now stay in the lists and are read again in the background. | `75c6d9f2ce` |
| Low | The Chat outline switch changed only the window it was pressed in; it now changes every open window at once, as chat width and text size do. | `9956b5973b` |
| Low | On Windows and Linux the Shortcuts page listed Settings, Back and Forward with an empty key box; shortcuts that do not exist on the system are no longer listed. | `d1a0dc4310` |
| Low | The Usage page froze the app for seconds with tens of thousands of model calls in a month; the totals now take a few hundredths of a second. | `b16b5c8a95` |
| Low | 'Next backup' kept showing the time of a run that was already over; it now shows the next planned run as soon as a backup starts and again when it ends. | `acee44813f` |
| Low | Dictation, voice calls and recordings failed or had no sound while the chosen microphone was unplugged; they now use the system's microphone until the chosen one is back. | `a8daa67cee` |

### Files and the library

| Severity | What was wrong, and what happens now | Commit |
| --- | --- | --- |
| High | A note with a table row that has more cells than its header opened as editable in the Text view, and the next edit saved the file without the extra cells; such a note is now read-only there and can be changed in Raw. | `bb58e39514` |
| Medium | A note became read-only in the Text view after an underline, a line break in a table cell, a code block in a bullet list or quote, or a bullet list with an empty first item; such notes now stay editable. | `df95358ebb` |
| Medium | A web address with an underscore before a full stop or at the end of the text was saved with backslashes, which broke the link and made the note read-only; it is now saved as a proper link to the right address. | `a945e33759` |
| Medium | A picture whose description had several lines or square brackets was lost or made the note read-only at the next open; the description is now written on one line without square brackets, and the picture stays. | `be214cf2aa` |
| Medium | On Windows the file tree named files with backslashes while renames, moves and deletes used slashes, so an open file was not followed; all paths in Files now use slashes. | `4945862cdb` |
| Medium | Files, and notes in folders, with a percent sign in the name did not show or lost their pictures and links; they now open. | `64875c9a2f` |
| Medium | Find and Replace in Raw and code files read \n, \t and similar as special signs, so a Windows path was not found or was replaced wrongly; both texts are now taken as typed. | `4f2a552198` |
| Low | A code block that contained its own ``` lines was split when the note was opened again; it is now saved with a longer fence and keeps its whole content. | `df95358ebb` |
| Low | While a word was typed in the find box of Raw and code files, each letter jumped to the next match; the search now stays on the first match until the search is repeated. | `9f84c5813f` |
| Low | In the Text view, replacing a word in a paragraph with a capital dotted İ changed the letters beside it; the found word itself is now replaced. | `3fb8289c80` |
| Low | An item dropped on a file inside an open folder went to the top of the workspace; it now goes into that folder, and that folder is highlighted. | `1c471b3163` |
| Low | Text typed in the last half second before a reload, a window close or a quit was lost; it is now saved before the page goes away, and a notice is sent if it cannot be saved. | `3a675e370e` |
| Low | When deleting several Library files stopped part way, the error message disappeared at once; now the list reloads first and the message stays on screen. | `2978fe1f09` |
| Low | When a Library upload stopped part way, the files already copied did not appear, so people added them a second time; now the list reloads after a failed upload, and also after a failed single delete. | `6608198201` |
| Low | The Library listed .DS_Store and other system files as documents; they are now left out, as in Files. | `5945d88bff` |
| Low | Editing a file in Files removed its UTF-8 byte order mark, so Windows PowerShell 5.1 read accented letters wrongly; the mark is now kept. | `41cbf1e7c5` |
| Low | On macOS every autosave in Files removed the file's Finder tags and reset its creation date; both now stay. | `5a64920a5a` |

### Embedded browser, web pages and knowledge

| Severity | What was wrong, and what happens now | Commit |
| --- | --- | --- |
| Medium | In background runs, a page that opened in a new tab never loaded; it now loads and passes the same address checks as any other page, redirects included. | `f38d5b0dbf` |
| Medium | When the assistant read a web page, a hidden element with no end tag, or one that closes itself, removed the rest of the page; now only the hidden part is left out. | `bd6bf67372` |
| Medium | Closing a second window left the browser tabs it showed tied to the closed window; now they are taken off it first and can be shown in another window. | `e1ca7d8bdd` |
| Medium | The deletion of old chats removed an OpenCode 2 terminal chat a set time after it was created, even when it was used every day; such chats are now kept. | `85bb07c357` |
| Low | Pages the assistant reached by a click or a form ended up in the user's browsing history; now only the user's own visits are recorded. | `412860a42d` |
| Low | When the assistant's drag did not find its target, the mouse button stayed pressed in the page; now it is let go without clicking anything. | `00e31ccb0b` |
| Low | Two knowledge folders with the same last name showed each other's numbers and skipped files; each now shows its own. | `c6574134b7` |
| Low | On a Mac, a copied password could stay on the clipboard when the app was quit within 30 seconds; the app now waits until it is cleared before it ends. | `799d74f577` |
| Low | The saved passwords menu did not open when a login had no user name and a long address; the text is now shortened and the menu opens. | `f89a012d90` |

### Recordings, usage, backup and small parts

| Severity | What was wrong, and what happens now | Commit |
| --- | --- | --- |
| Low | Asking to record the app or workspace window could record the Bots window, a pop-up, the separate browser window or even another program's window with "Kucedr" in its title; now only a main window of that workspace is recorded, and if none is on screen the recording is refused with a reason. | `114c04fca0` |
| Low | In the development app a recording could be handed to the Bots or browser window, which has no recorder, so it never started; now it always goes to a main window. The installed app never had this fault. | `943570c505` |
| Low | The Usage page failed to load when a month had about 130,000 or more priced model calls; now the number of calls does not matter. | `6a1a7549b5` |
| Low | An open Cloud page kept showing a past time under Next backup when a scheduled backup had no folder to save or was skipped; now the page asks for the next time within about five seconds after the shown one has passed. | `d761c7e67f` |
| Low | An MCP server that a plugin update dropped stayed saved and switched on, even after the plugin was removed; now the update deletes that saved copy, by the same rules as removing the plugin. | `6b8d587d14` |
| Low | The documentation check reported "npm run --silent lint" as a missing script although lint exists; now it reads past flags to the script name. | `72b3a272ad` |

### Documentation

| Severity | What was wrong, and what happens now | Commit |
| --- | --- | --- |
| Low | The guides still described things the app no longer does, such as a task that pauses after three failed runs, a search over all chats and pausing a whole bot; they now describe the app as it is. | `3245300315`, `85a83a7ba5` |

### Found while the fixes were reviewed

Most of these faults came in with the fixes above. All were corrected before the fixes reached `dev`.

| Severity | What was wrong, and what happens now | Commit |
| --- | --- | --- |
| High | Changing the name, approval or any other setting of a Google or Microsoft MCP server after signing in on its page still lost the sign-in and its tool list. | `6f034814dc` |
| Medium | A background task with a token ceiling is reported as failed with "The run stopped at its ceiling of N tokens" although it used only a small part of it, when one reply stops at the model's own maximum length. | `cef49e69c5` |
| Medium | In a background run, a page opened in a new tab by a middle click or a Ctrl/Cmd click (the page's own script can fake one) was loaded without any address check, so a website could make the run open an address on the user's own computer or network; the page's script and images were not checked either. | `0f5165ca18` |
| Medium | With live dictation running, opening another chat left the microphone on and the prompt saying "Listening", but every further word was dropped without a message. | `3dcd4186a3` |
| Medium | After signing in to an MCP server and then changing its address on the same page, sign-in at the new server used the old server's client ID and could not work until the Client ID field under Advanced was emptied. | `82a74b0864` |
| Medium | After closing Settings, a bot chat that had just been archived or deleted behind it opens again. | `b3d05c40e5` |
| Medium | Clicking the notification of a failed background task of another workspace lands on the home page instead of the task, when another task's page is open. | `02d5fbfe5f` |
| Medium | A note with code inside a list opened in the Text view, and an edit anywhere in it saved the tabs of that code as spaces, which breaks Makefile or Go code the user did not touch. | `8ec2565021` |
| Medium | When a message with a file fails before it was saved, and the user had opened the Files page and come back meanwhile, the text returns to the prompt but the file does not, so sending again goes without the file. | `9fdf5b9777` |
| Medium | The page of an old background task showed no MCP tools picked, while the task may use every one of them, so the user approved powers that were not on screen. | `761fd1e125` |
| Medium | After you start a chat with a bot, write in it and then delete that bot, every new message in the open chat is refused with "This chat or its bot was deleted" until you leave the chat and open it again. | `abc46142b2` |
| Medium | When a tasks, channel, library or app page, or the terminal, covers the chat, a running dictation goes on listening with nothing on screen to show it. | `0f4400822b` |
| Medium | After the speech service reports an error without ending the session, Reply or opening another chat hides the dictation panel but leaves the microphone on, and what is said in the next chat is written into the first one. | `bb04bedf56` |
| Low | A background task runs twice for one start when it is moved to a coding agent while a run of it still waits for a free place, and is then started before that waiting run. | `5e0baceecb` |
| Low | "Archive all" and "Delete all chats" on a bot's chat list still archive or delete the bot's chat from a phone when that chat waits for the user or is the open one. | `8de15a4ad3` |
| Low | On the white board page in Settings, an Italian user reads the English sentence "The bot was switched off." under a note the bot skipped for that reason. | `45fac31446` |
| Low | A chat app such as Telegram stayed disconnected until the app was restarted after the assistant updated its plugin, on a computer where the plugins folder can no longer be watched. | `e507fba37c` |
| Low | Browser menu > New Tab, used from Settings over the Files page, opens the chat with the new tab out of sight. | `baf6ca3a84` |
| Low | The spaces before the first line of a list or a heading are lost when the unsent text is read back from its draft. | `98802c59fe` |
| Low | A message already sent shows again in the prompt, together with the dictated words, and would be sent twice with the next Enter. | `dea10112b0` |
| Low | Sites approved for one single command stayed open for all later commands until the app was restarted, when that command could not start because the computer had no file handles left. | `e57fb8c8cb` |
| Low | The folder and branch name of a chat's git worktree stayed readable in ~/.kucedr/settings/worktrees.json after the chat was sent, and also after it was deleted. | `a330b89009` |
| Low | 'Export everything' carried the worktree folders of chats in sealed cases, although a sealed case is left out of that export. | `7f8a428ccc` |
| Low | On the page of an old background task that still has every MCP tool, a change of its built-in tools made in the last 400 ms before the window closed or the app quit was lost. | `00ea988c9e` |
| Low | Two links in the guides to the limits of background tasks led nowhere. | `a3277be6b4` |
| Low | The feature list no longer said that a bot can send you a notification, which release-1.4.0 had added. | `9eb80f9450` |
