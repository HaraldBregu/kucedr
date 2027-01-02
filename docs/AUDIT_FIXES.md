# Audit fixes, December 2026

> **2026-12-23:** computer use has been removed from Kucedr since ([why](roadmap/COMPUTER.md)). What this page says about computer use and its desktop driver is history.
>
> **2026-12-31:** the rows are as written on 22 and 23 December 2026, and the data-security section as written on 30 December. Two more rows have been overtaken since. A background task is no longer paused after three queue items set aside in a row (`fd67ed168c`): failures are only counted, and only a bot's task stops starting by itself after three failed runs. Bots have had no type since 2026-12-28, so the "terminal bot" row (`03fddbc2aa`) now applies to the open terminals of any bot.

What a review of the whole application found on 22 and 23 December 2026, and what was changed. It
covered every module: security, privacy, stored data, errors, races and the interface. The starting
point was `dev` at `0924e4af7a`; version 1.3.0 has most of these faults.

| Severity  | Fixed   |
| --------- | ------- |
| Critical  | 1       |
| High      | 10      |
| Medium    | 192     |
| Low       | 217     |
| **Total** | **420** |

- **Critical:** content from outside could run code, reach secrets or destroy data with the default settings.
- **High:** the same under a common condition, or ordinary use lost data or broke a main feature.
- **Medium:** wrong behaviour people meet, or a gap that needs an uncommon condition.
- **Low:** small, but real.

## Data security, 30 December 2026

A second review followed the user's data only: where it is stored, who can read it, where it is sent, and
what stays behind after it is deleted. Nine reviewers read the code of `dev` at `9527c5c3bc`, others tried to disprove
each finding, and the fixes were reviewed twice.

**Deleting really deletes**

- Deleting or clearing a chat also removes its text from the event log, the bell, the white board, both memories'
  transcripts and the saved output of its commands. Deleting a workspace also removes its notes, unsent
  messages, browsing history and its name in the backup copy of the workspace list.
- Deleting a memory also deletes the older records of its section that it replaced. Deleting a saved login also deletes the copy that still held it.
- When a knowledge index gets another name or has no files left, its old text goes, in Pinecone too when no files are left.
- Uninstalling a plugin stops its servers and channels, unlinks everyone, and deletes the keys saved for it.
- Kept copies of watched pages are encrypted and go with their task.

**What leaves the device**

- A call of an MCP tool that names a full path in a place Kucedr protects or the user blocked is refused.
- A message to a chat app, a note on the board or a bot's new task that would carry a hidden key or password is refused.
- Prompts for images, sounds and videos made in the Files editor go out with placeholders, like chats.
- A chat on a local model is not summarised by an online model.
- Page triggers do not run in workspaces that connect through Tor, a proxy or a VPN: the check would go around it.
- The backup leaves out the settings files that can hold keys, and says plainly when no passphrase is set.
- A plugin that does not come with Kucedr cannot ask for the Kucedr account.

**Who may do what**

- In chat apps, a forwarded message is information, not an instruction. The reply to a group says so to the agent,
  and a message the agent sends by itself goes to the private conversation.
- A task from another Kucedr user runs no commands and changes no files.
- A background task the assistant changes in its model, limits or proposals waits for approval too, and
  approving covers only the version on screen. A task that waits cannot be run.
- Excluded folders stay excluded when a folder above them is renamed or moved, and cannot be deleted, copied or
  packed by accident with it. Coding agents keep out of them in more cases.
- Approval cards of coding agents show what the call really touches.
- The browser's suggestions for addresses and logins count a click only while the list is in plain sight, and ask first inside a frame.
- Commands in the sandbox reach a name only at the address that was checked.
- The dialog that deletes a workspace names its bots too.

**What to know after updating**

- After uninstalling and reinstalling a chat app's plugin, every phone links again.
- A background task of a sealed case that is set to a coding agent stops with a message. Bots of a sealed case may still use one, and what they do there is not in the case log.
- After a restore on a new computer, connectors have to be added again and plugins switched on.

**Limits**

- Bots with their descriptions, background tasks and run errors are not encrypted (`bots.json` stays editable by hand).
- On Linux, and probably on Windows, a command can rename a folder two or more levels above an excluded one and so reach it.
- Asking the assistant to forget a fact may leave it under Retired. Deleting it in Settings › Memory removes it.
- If Kucedr was started with `HTTP_PROXY` or `HTTPS_PROXY`, that proxy looks up the names for sandboxed commands.
- Excluded folders are part of a workspace's backup.
- What git has committed from an excluded folder stays readable in the repository's `.git` folder.
- The text of a deleted unsent message can stay for a while in the browser engine's own storage file, which it cleans at a time of its own.
- The MCP check reads full paths only: not a relative path, a path inside a longer text, or a search that starts in a folder above.

**What was checked, and what was not**

- The result was built and run on macOS with hidden windows, a separate data folder and a scripted model: deleting and
  clearing chats, deleting a workspace, approving a changed task, renaming above an excluded folder, sandboxed commands
  through the new proxy, and the browser's suggestions, frames included. The rest was run as scripts on the real modules, or read.
- Not run: the test suite, Windows, Linux, a signed build, real chat apps, real model accounts, real buckets and the coding agents.

## How it was done

1. One reviewer per module read all its files. Three more followed personal data, concurrency, and the
   contracts between the parts across the whole code. Older open findings were checked again.
2. A second reviewer tried to disprove each finding. This left 511 reports, many of them about the same
   fault.
3. Each fault was fixed at its cause. Another reviewer then checked every fix, five more read the
   whole change together, and two checked the late corrections. They corrected 79 faults in the fixes,
   those of the last round included.
4. A last round took the findings first set aside because they change how the product works, the small
   defects the reviews had left, and the texts that were in English only.
5. The result was built and run on macOS with a separate data folder and a scripted model.

## What to know after updating

- Workspaces that connect through Tor, a proxy or a VPN load no remote images, and background tasks
  there open web pages only when their instructions allow a direct connection.
- Turning on a deletion period for chats asks first and covers every workspace.
- Deleting a workspace also deletes what it kept while it was a sealed case. The dialog says so.
- Export everything covers every workspace that is not sealed, and leaves out hidden terms and app lock data.
- With a backup passphrase set, a restore refuses files that are not encrypted. To restore an older
  plain backup, remove the saved passphrase first; Settings now has a switch for it.
- Markdown files the Text view cannot write back unchanged open read-only there. Edit them in Raw.
- Commands that a scheduled task leaves running stop when its run ends.
- A bot on Codex no longer loads the settings a repository keeps in its own `.codex` folder.
- Computer use cannot click or type in Kucedr's own windows. Locking Kucedr stops a chat that is using
  the computer.
- Read aloud no longer sends hidden values to the voice provider. The voice says "email 1" in their place.
- Files pasted, dropped or inserted into a document go to an `assets` folder beside it.
- In a voice conversation, an approval that needs a button stays open while you speak. A spoken "yes"
  still does not approve it.
- An older version of Kucedr cannot open saved logins once a primary password is set with this one.

## Limits and open choices

- On Windows the places where Kucedr keeps keys are closed to the commands of a bot on Codex only where
  Codex's own `elevated` sandbox is set up. Kucedr checks this at each turn. Codex's older Windows sandbox
  cannot do it, and there the commands can still read those places.
- The same fix rests on a Codex switch still marked as under development. If Codex drops it, the places stay
  closed, but a command you approve has no network.
- Every request to Deepgram opts out of model improvement. Deepgram says this does not change the listed rates
  of its Pay as you Go and Growth plans; another contract may say otherwise.
- In a voice conversation, an action approved with the button runs to its end, also when you speak.
  The End button stops it. With Gemini voice models the service can still close an approval.
- Messages of the operating system, online services and model providers appear in their own words.

The account function `kucedr-ai` now sets tokens aside before a call. This takes effect once the
function is deployed.

## What was checked, and what was not

- Type checks and lint pass, and the production build works.
- In the running app on macOS: setup, a chat, a command, an approval that was refused, a reload, editing
  a file that changes on disk, 56 pages in English and in Italian, and quitting. A profile made with
  1.3.0 opens with its chat and settings, and the chat goes on.
- Many fixes were also shown with small scripts outside the app; the others were traced in the code.
- The app was checked again after the last round. Its menus and error messages follow the chosen language.
  Its file pickers and dialogs, the lock during computer use and the voice approvals were not tried in the
  running app.
- The Codex change was run against the installed Codex 0.179 with a scripted model, on macOS and in a Linux
  container. Its Windows part was run with a stand-in for Codex's answer, not on Windows.
- Nothing else was run on Linux and nothing on Windows, and no DEB or RPM package was built.
- No real model provider, voice service, chat app, storage bucket or signed-in coding agent was used.
- The test suite was not run and no test was changed. These files probably expect the old behaviour or
  need a fuller stand-in, and renderer tests that replace the translation function may need new texts.
  The list was made by reading and may not be complete:

  - `tests/e2e/plugin-links.spec.ts`
  - `tests/unit/main/agent/attachments.test.ts`
  - `tests/unit/main/agent/knowledge/boundary.test.ts`
  - `tests/unit/main/agent/model-tools.test.ts`
  - `tests/unit/main/app/tray.test.ts`
  - `tests/unit/main/cloud/auth.test.ts`
  - `tests/unit/main/cloud/storage-sync-schedule.test.ts`
  - `tests/unit/main/ipc/mcp.test.ts`
  - `tests/unit/main/ipc/window.test.ts`
  - `tests/unit/main/library/download.test.ts`
  - `tests/unit/main/mcp/server-test.test.ts`
  - `tests/unit/main/models/context.test.ts`
  - `tests/unit/main/models/effort-contract.test.ts`
  - `tests/unit/main/models/llm-attachments-stream.test.ts`
  - `tests/unit/main/rag/rag-schedule.test.ts`
  - `tests/unit/main/realtime-voice/manager.test.ts`
  - `tests/unit/main/recorder/recorder.test.ts`
  - `tests/unit/main/storage/providers.test.ts`
  - `tests/unit/renderer/apps-window.test.tsx`
  - `tests/unit/renderer/mcp-details.test.tsx`
  - `tests/unit/renderer/workspace-find.test.tsx`
  - `tests/unit/renderer/workspace-save.test.tsx`

## Fixes by area

### Permissions, sandbox and core tools

| Severity | What was wrong, and what happens now                                                                                                                                                                                 | Commit       |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Critical | A command could change where the app writes its full output, other files of yours included. The app now writes that output only to a file it creates itself.                                                         | `d2f22330d8` |
| High     | Sandboxed commands could change which git settings a workspace uses. On macOS the workspace's own git settings, and the .git entry itself, are now closed to them; a .git that is a file is closed on every system.  | `9f90536567` |
| Medium   | OpenCode's and Cline's project settings were not treated as settings. Commands can no longer change them, and the write and edit tools ask first, as for the other coding programs.                                  | `9f90536567` |
| Medium   | The full output of commands stayed on disk unencrypted for good, even after its chat was deleted. It is now removed with its chat and at the next start.                                                             | `02c2f2970a` |
| Medium   | A terminal command started in the background could not take keys, and a blocked background command's error reached the agent cut short. Keys now arrive, and the error and its hint are shown in full.               | `61eb924982` |
| Medium   | Permission checks slowed down as saved chats grew. Protected folders are now looked up once per check and a chat's workspace is read again only when its info file changed: about ten times faster with 1,000 chats. | `947e120141` |
| Medium   | One skill folder that could not be read stopped every chat and the Skills list. That folder is now skipped and reported as a problem, and the other skills still load.                                               | `879e2ddca6` |
| Medium   | After a plugin update, chats could keep using the old version of its local server. New runs now start the updated server; a run already using the old one keeps it until it ends.                                    | `9bd75d14a7` |
| Low      | Downloading a skill into a place that already held a folder of that name overwrote its files. The download now stops and asks for another folder.                                                                    | `879e2ddca6` |
| Low      | A screen recording could still start after its run was stopped while the source was being chosen. A stopped run now starts no recording.                                                                             | `ea2b44eafd` |
| Low      | A patch that renamed a file only by letter case reported success but left the old name on disks that ignore case. The file now gets the new name.                                                                    | `7b46dd21af` |
| Low      | Several images asked for in one call were made one after another. They are now requested together, and the images that worked are still kept when another one fails.                                                 | `443a5b041b` |
| Low      | The list of allowed sites accepted a whole name ending such as com or co.uk, which allowed every site under it. Such entries are now refused, and saved ones are ignored.                                            | `d7181d56ec` |

### Approval cards and computer use

| Severity | What was wrong, and what happens now                                                                                                                                                                                                | Commit       |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Medium   | The approval card left out most of what some calls would do. It now shows a command with the environment variables it sets, the path for file reads, writes and edits, and every field of any other tool, plugins and MCP included. | `caa98dcfab` |
| Medium   | The computer use card spoke of one action but allowed the whole screen for the rest of the chat. It now says so in English and Italian, and its button reads "Allow for this chat".                                                 | `caa98dcfab` |
| Medium   | The card for a saved sign-in now names the site and the account. The login is filled only when the tab is on that site, and a wrong username no longer returns the saved usernames to the model.                                    | `415e18b21b` |
| Medium   | Computer use could operate Kucedr's own windows. Clicks, scrolls and drags that would land in one are now refused, and so are keys while Kucedr is in front. Points covered by another app's window still work.                     | `c22a15d8d1` |
| Low      | A screen action that never got an answer held the computer for ten minutes. It now ends after one minute, which stops the driver and frees the computer for other chats.                                                            | `c22a15d8d1` |
| Low      | Settings for the desktop driver left in the user's shell changed how Kucedr started it. Variables that start with CUA_ no longer reach the driver; only Kucedr's own switches do.                                                   | `c22a15d8d1` |
| Low      | Turning computer use off and on again kept the approvals of earlier chats. Turning it off, in Settings or in the tray, now forgets them, so each chat asks again.                                                                   | `97c3b23c0a` |

### Embedded browser and saved passwords

| Severity | What was wrong, and what happens now                                                                                                                                                                        | Commit       |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Medium   | Setting a primary password left an old key and a backup file that did not need it. Now the store moves to a new key, every login is encrypted again, and the backup is removed.                             | `81886d0de4` |
| Medium   | During a password fill, another part of the page could take the focus. The field is now focused and filled in one step, and a message says when the page did not take the login.                            | `c5963a3fc6` |
| Medium   | Picking a saved address also filled fields the user could not see. Transparent, tiny and off-page fields now stay empty. Fields covered by something else on the page still count as visible.               | `c5963a3fc6` |
| Medium   | Certain form field names on a web page could make the whole app quit. Such names are now treated like any other, and an error while looking for suggestions no longer stops the app.                        | `a781f97f2a` |
| Medium   | A page's icon was loaded outside the page's own network checks. It is now loaded as a request of that page, so the same blocking applies and other sites get no cookies.                                    | `541e0450ec` |
| Medium   | The guard that keeps public pages away from the local network could be switched off by the page itself. A name whose address moves between public and private is now blocked until the user types it again. | `541e0450ec` |
| Medium   | A download opened by the agent was cancelled after 15 seconds while the user was still being asked. The agent is now told at once that the download waits for the user, and to keep the tab open.           | `a609575b69` |
| Medium   | Adding or editing a password while locked asked for the primary password but gave nowhere to type it. The app now asks for it first, then opens the form.                                                   | `f6a977f054` |
| Medium   | Background runs opened pages from the user's own address even where the workspace uses Tor, a proxy or a VPN. They now refuse, unless a direct connection is chosen explicitly.                             | `fcbf87958e` |
| Low      | The primary password was protected with less work than recommended. New and changed primary passwords use the recommended cost, and those set in earlier versions still open.                               | `81886d0de4` |
| Low      | Signing in without naming an account could pick the login of another subdomain. The login saved for the exact site now comes first.                                                                         | `81886d0de4` |
| Low      | A manual sign-in could quit the app when the system keystore refused to open the password key. Now the app keeps running and simply does not offer to save the password.                                    | `a781f97f2a` |
| Low      | A page could trigger an offer to save a password the user never typed. The offer now appears only for a password the user entered.                                                                          | `a781f97f2a` |
| Low      | Downloads waiting for approval sat in one shared temporary folder. Each now gets its own folder that only the user's account can open, removed when the download is cancelled.                              | `a609575b69` |
| Low      | Typing a local network address opened it over https, which most home devices do not offer. Private addresses and local names now open over http unless https is typed.                                      | `a609575b69` |
| Low      | The page could influence where and how long the agent moved its pointer. Only real numbers are accepted as a position now, and stopping the run also stops the move.                                        | `66c1350854` |
| Low      | A login whose unlock prompt had been closed could be filled later, when another tab was unlocked. Unlocking now fills only the tab that asked, and unlocking from Settings fills nothing.                   | `89cf2a146e` |
| Low      | A copied password stayed on the clipboard if the app quit within 30 seconds. Quitting now clears it.                                                                                                        | `89cf2a146e` |
| Low      | Saving the browser's Tor or proxy address closed all MCP connections and restarted every chat channel. It now changes only the browser's own connection.                                                    | `89cf2a146e` |
| Low      | Deleting all bookmarks left them in a backup file. That file is now removed too.                                                                                                                            | `89cf2a146e` |
| Low      | Importing sign-ins on macOS found the system's Keychain program through the search path and asked once per profile. It now uses the system's own copy and asks once per browser.                            | `89cf2a146e` |
| Low      | Shown passwords stayed readable after locking, and showed the old value after an edit. They are now hidden on Lock now, after an edit, and 60 seconds after the last one was shown.                         | `f6a977f054` |
| Low      | Text typed in the primary password dialog was wiped when the page refreshed. It now stays.                                                                                                                  | `f6a977f054` |
| Low      | The confirmation dialog told people with a primary password to enter the app lock passphrase. That text is now left out when the primary password is asked for.                                             | `f6a977f054` |
| Low      | Importing passwords from a file while the store was locked failed without a message. The reason is now shown on the page.                                                                                   | `f6a977f054` |
| Low      | Dropping a bookmark on the top level did nothing. It now moves out of its folder.                                                                                                                           | `f6a977f054` |

### Sealed cases, evidence, export and deletion

| Severity | What was wrong, and what happens now                                                                                                                                                                          | Commit       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Medium   | Export everything saved only the chats and memory of the workspace in the window. It now saves those of every workspace that is not a sealed case, and a sealed case's own only when exported from that case. | `48cc51c81d` |
| Medium   | With encryption on, exports held run records and scheduled tasks nobody could read. Both are now written as readable text.                                                                                    | `48cc51c81d` |
| Medium   | A large Knowledge index could be neither exported nor deleted, because it was built in memory as one text. The file is now written piece by piece, without the computed vectors.                              | `48cc51c81d` |
| Medium   | Exporting and deleting chats failed once a workspace had more than 500 of them. The limit is gone, and the delete dialog shows how many chats are meant.                                                      | `48cc51c81d` |
| Medium   | Deleting a workspace whose sealed case had been turned off left the case's captures, log, memory and Library on disk. They are now deleted too, and the confirmation says so.                                 | `df54fa1564` |
| Medium   | After a sealed case was deleted, its memory and search kept running and could write its folder again. They now end first, and a workspace whose documents are being indexed is not deleted until that ends.   | `df54fa1564` |
| Medium   | A case log entry that could not be written lost the tool's result or closed the app. The result is now kept and the run stops with a message; for a download, the app says the log does not record it.        | `c6cc1a0c90` |
| Medium   | Check a bundle spoke of a trusted timestamp without checking who signed it. It now says that the signature was not checked and which command checks it.                                                       | `5a070f25d0` |
| Low      | Export everything included the user's hidden terms, app lock data and the paths of picked files without saying so. They are now left out, and the text says what the file holds.                              | `48cc51c81d` |
| Low      | Export files could be read by other accounts on the same computer. They are now written so that only the user's own account can open them.                                                                    | `48cc51c81d` |
| Low      | Deleting a sealed case left its document text in a remote vector database. The app now asks the database to delete that text; if this fails, the case is still deleted and the app names what remains.        | `df54fa1564` |
| Low      | Check a bundle could be reached only inside a sealed case, so someone who received a bundle could not check it. It is now in Settings, Workspaces, with no case needed.                                       | `df54fa1564` |
| Low      | The timestamp service address of a sealed case was overwritten while the user typed whenever a chat or task started or ended. It is now loaded only when the page opens or the case is sealed.                | `df54fa1564` |
| Low      | After a sealed case's log was restored from a backup, the next entry continued the old log and the integrity check failed. The app now notices that the file changed and continues from its last entry.       | `c6cc1a0c90` |
| Low      | Check a bundle did not notice a capture's record that no longer matched the case log. It now compares the address, route and hash in each record with the log, and reports a missing record.                  | `5a070f25d0` |
| Low      | Check a bundle could freeze the app on a folder with links or special files. Such a folder is now refused before anything in it is read.                                                                      | `5a070f25d0` |
| Low      | A timestamp was saved without checking that it answered the request sent. An answer that does not match the request is now refused and nothing is saved.                                                      | `5a070f25d0` |
| Low      | Text from a captured page could act as a spreadsheet formula in evidence.csv. Such values now get an apostrophe in front, so spreadsheets show them as text.                                                  | `5a070f25d0` |
| Low      | Every answer in a sealed case read and checked the whole case log. Now only answers that contain claims do.                                                                                                   | `9c3fd8fa4f` |

### Chats, runs, retention and hidden details

| Severity | What was wrong, and what happens now                                                                                                                                                              | Commit       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Medium   | With encryption on, one damaged chat file could block its chat and empty the chat list. The chat now opens from its backup, the good backup is kept, and the list always shows the other chats.   | `dec4c42437` |
| Medium   | On Linux, running out of file watches closed the whole app. The app now keeps running; chats or models changed from outside may show later, and the model list is read fresh each time.           | `39fa48e70b` |
| Medium   | Activity could show a command as running for ever after its chat was deleted, or lose a long one after 100 newer ones. Deleting the chat now ends it there, and running commands are always kept. | `d2d79524ea` |
| Medium   | The background commands of an anonymous chat, with their output, stayed on disk after the restart that erases the chat. They are now erased with it.                                              | `b59bf4690d` |
| Medium   | Automatic deletion of old chats skipped workspaces not opened since the app started. It now goes through every workspace at start and each hour.                                                  | `54b17d8674` |
| Medium   | The Ask, Allow or Deny choice of the Bot tool was never saved. It is now saved and applied like that of the other tools.                                                                          | `49f4fd4844` |
| Medium   | A hidden term was also replaced inside longer words, and chats with thousands of found values blocked the app for seconds. Terms are now replaced only as whole words, and all values in one go.  | `12d4dde8fb` |
| Medium   | Picking a period under Delete old chats deleted chats at once. Turning it on or choosing a shorter period now asks first, in English and Italian, and a failed save shows an error.               | `6f26cfc6a0` |
| Medium   | Always allow for an MCP tool outlived a later Ask or Deny on the server's page. That choice now ends it, as does removing the server, changing its connection, or the server changing the tool.   | `6ad1e33c7f` |
| Low      | Clearing a chat left the files pasted into its messages on disk. They are now removed. Files waiting in an unsent draft and the chat's background commands stay, as they are not messages.        | `bd135d0bbc` |
| Low      | Deleting a chat and switching workspace right after could leave that chat's memory behind. The deletion now runs in the workspace the chat belongs to.                                            | `b909194642` |
| Low      | One failed read of the hidden terms turned them off until a restart. Now nothing is sent to a model while they cannot be read, the error names the file, and the next request tries again.        | `7950593934` |

### Backup, restore, encryption and account

| Severity | What was wrong, and what happens now                                                                                                                                                                                                 | Commit       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ |
| High     | Kucedr did not start when a saved backup folder had since become protected, such as the logs folder. Such folders are now left out of the saved list when it is read, and the app starts.                                            | `dc8b3ba929` |
| Medium   | Restored plugins, connector servers and skills were live during a restore. They are now kept in a separate folder and copied over only when the user chooses the restored ones.                                                      | `688fb6a3db` |
| Medium   | One stored file from an earlier passphrase stopped the whole restore. When the passphrase opens another file or the folder's marker, such a file is reported as failed and the rest is restored. A wrong passphrase still stops it.  | `cbed2e306d` |
| Medium   | With a backup passphrase set, a restore accepted unencrypted files from the bucket. They are now reported as failed and not restored; the message says to remove the passphrase first to restore an older unencrypted backup.        | `cbed2e306d` |
| Medium   | Files with names ending in a dot or space, with a backslash, or very long were backed up but could not be restored on macOS and Linux. They are now restored under the same names.                                                   | `cbed2e306d` |
| Medium   | A user's text beginning with v1: made every encrypted backup fail, and text files in other encodings were stored damaged. Lines Kucedr did not encrypt are now stored byte for byte, and large files are read as a stream.           | `cbed2e306d` |
| Medium   | One unreadable subfolder kept a whole folder from being backed up. The other files are now backed up and the subfolder is reported, or passed over when an exclude pattern matches it.                                               | `cbed2e306d` |
| Medium   | A restore silently left out workspaces whose folder was gone. It now restores them and creates the folder again, and the Restore button is available when only such workspaces are selected.                                         | `688fb6a3db` |
| Medium   | One damaged encrypted line, or a very long file name, stopped the change of encryption and left later data unconverted. Damaged data is now kept as it is and the rest is converted; other errors are tried again at the next start. | `688fb6a3db` |
| Medium   | Backups and knowledge indexing due while the computer slept were dropped, so nightly ones might never run. One run now starts a minute after the missed time is noticed.                                                             | `dc8b3ba929` |
| Medium   | A typing mistake in a new backup passphrase went unnoticed. The form now asks for it twice and saves only when both match. A saved passphrase can also be removed there.                                                             | `211f7f65dd` |
| Medium   | After a restore nothing said that the bucket also held another backup of a folder with the same name. The Cloud page now says so and names the folder.                                                                               | `211f7f65dd` |
| Medium   | Choosing Custom schedule while automatic backups were off showed a schedule but saved nothing. It now turns automatic backups on with the schedule shown.                                                                            | `211f7f65dd` |
| Medium   | One storage connection whose saved keys could not be opened blocked all of them. Each is now opened on its own; the unreadable one stays listed and asks for its keys and passphrase again.                                          | `211f7f65dd` |
| Medium   | Signing out while offline with an expired session left the account saved, so the next start signed in again. The saved session is now always cleared on sign-out.                                                                    | `3dc7bc8343` |
| Low      | Restored scripts lost their executable permission and shared files became private. On macOS and Linux a backup now stores each file's permissions and a restore sets them again.                                                     | `cbed2e306d` |
| Low      | Two computers with different passphrases on one bucket uploaded every file on every run. Each folder now has its own passphrase marker, and buckets made by earlier versions are not uploaded again.                                 | `cbed2e306d` |
| Low      | A file changed while it was uploading could stay outdated in the backup. It is now checked after the upload and uploaded again, at most three times.                                                                                 | `cbed2e306d` |
| Low      | Backing up Kucedr's data folder also uploaded its logs and terminal files. They are now left out, and a restore skips older copies of them without counting them as failed.                                                          | `cbed2e306d` |
| Low      | With a passphrase, files encrypted by Kucedr as a whole were uploaded again on every run. Unchanged ones are now recognised. Files encrypted line by line, such as run logs, are still uploaded each time.                           | `cbed2e306d` |
| Low      | Attached files whose names start with a dot stayed readable when encryption was turned on. They are now encrypted like every other attachment.                                                                                       | `688fb6a3db` |
| Low      | Turning encryption on left the list of coding sessions, with their tasks and replies, readable on disk. It is now encrypted with the rest.                                                                                           | `688fb6a3db` |
| Low      | Every restore encrypted and rewrote log files that were already encrypted, so the next backup uploaded them again. Lines that are already encrypted are now left alone.                                                              | `688fb6a3db` |
| Low      | Automatic backup with only Include workspaces on was never scheduled if no workspace folder existed at that moment. It is now scheduled, and a run with nothing to back up is skipped.                                               | `dc8b3ba929` |
| Low      | After one invalid schedule every later change on the Cloud page failed, so backups could not be turned off. A refused change is now dropped and the next one is saved on its own.                                                    | `211f7f65dd` |
| Low      | One failed decryption deleted the saved account session for good. It is now kept, so it opens again once the right keystore is back.                                                                                                 | `3dc7bc8343` |
| Low      | A false sign-in link opened by another page made the real sign-in fail. The sign-in in progress now survives a link that is refused.                                                                                                 | `3dc7bc8343` |
| Low      | A Google Drive backup loaded each file whole into memory and hid why a file failed. Files above 5 MB are now sent as a stream, each folder is listed once, and the first reason is returned.                                         | `f274db7068` |

### Coding agents and terminals

| Severity | What was wrong, and what happens now                                                                                                                                                                                                        | Commit       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| High     | A bot on Codex loaded settings that a repository brings along, including programs to start. Kucedr now marks the repository as untrusted for every turn, so those settings stay off, and passes the repository's AGENTS.md to Codex itself. | `1ff136766a` |
| Medium   | Stopping a Codex goal did not always clear it, so the next message started the goal again. A stopped goal is now cleared once Codex has ended, however Codex was installed.                                                                 | `1ff136766a` |
| Medium   | The guard that keeps coding agents' read tools out of keys and sign-in files missed some ways of writing a path. It now resolves the path as the tool does, follows links, and covers searches from a parent folder.                        | `a2749170e4` |
| Medium   | Claude's approval cards showed only the tool's name for web pages, searches and subagents. They now show the address, the query or the prompt, and the whole request when there is none of these.                                           | `376a6495a1` |
| Medium   | The system notification for a coding agent's approval showed the full command. It now says only that approval is needed; the command is shown in the app.                                                                                   | `27dbb0e2c1` |
| Medium   | A coding session could not be cleared or replaced when its agent was uninstalled or had lost its copy. Kucedr now logs the agent's failure and deletes its own record anyway.                                                               | `27bf388558` |
| Medium   | After a bot's folder was changed, its chats on a coding agent went on in the old folder. Such a chat now starts over in the new folder with its next message.                                                                               | `c2c343092e` |
| Medium   | OpenCode 2 failed with unclear errors. A turn and the model list now say that Kucedr needs OpenCode 1, which version is installed and what to install instead. A bot's terminal also runs version 2.                                        | `d54eea24e7` |
| Medium   | The Permissions page said its locations apply to every agent. It now says, in English and Italian, that bots on a coding agent follow that agent's own rules.                                                                               | `066f470e8b` |
| Low      | Every coding turn ended by rebuilding the whole session log for an unused count, and rebuilding copied every block for each event. The count is no longer rebuilt, and long logs load in a fraction of a second.                            | `27bf388558` |
| Low      | One failed read of the login shell left terminals, coding agents and MCP servers with a short PATH until the app restarted. The shell is now read again the next time it is needed.                                                         | `962b9ee9ce` |
| Low      | Reloading the window while a terminal was starting left a shell running that nobody could reach. Kucedr now notices the reload and does not start that shell.                                                                               | `53897b6bf8` |
| Low      | Text typed into a coding agent's sign-in stayed after Cancel and filled the next question. The field is now emptied at every new step and on Cancel.                                                                                        | `615a5c2cdc` |

### Plugins, MCP servers and bundled skills

| Severity | What was wrong, and what happens now                                                                                                                                                                                            | Commit       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| High     | Notes dropped tables and turned images into text in files it edited. It now keeps tables, images and front matter, and opens a note it cannot keep whole as read-only, saying so.                                               | `23696e3f55` |
| Medium   | Notes saved over outside changes and lost typed text when saving failed. It now reads the file before saving, puts your text in a new "(edited)" note when the file changed or is gone, and keeps the text when a save fails.   | `23696e3f55` |
| Medium   | Several calls to a server with an expired sign-in each renewed it, which could sign the user out. They now share one renewal.                                                                                                   | `8269da4583` |
| Medium   | Setting a local MCP server's tool approval back to Default kept the earlier choice. Default is now saved, so tools ask again.                                                                                                   | `bd606403fb` |
| Medium   | Editing any field of a local MCP server split arguments that contain spaces and erased its saved environment values. Arguments left alone now stay as they are, and so do the saved values.                                     | `c0c47f32d8` |
| Medium   | Uninstalling a provider plugin left its API key or sign-in stored. Both are now removed with it, also when the agent uninstalls it.                                                                                             | `a284553c3b` |
| Medium   | Log scripts also recorded anonymous chats and sealed cases. No script hook runs there now, and that covers their subagents and summaries.                                                                                       | `dad0081884` |
| Medium   | Page watches used a folder the app refuses, and watch and briefing tasks were handed over without tools. Watches now live in the workspace, and both skills name the tools to tick. Scheduled briefings cover watches and news. | `1cf3f78275` |
| Medium   | The MCP server and plugin builder skills wrote into folders the app refuses. They now build in the workspace, install with one command the user approves, and say a copied plugin starts off.                                   | `4b6f4aa7cf` |
| Medium   | Bundled skills named tools that do not exist and described old behaviour of the browser, commands and knowledge search. They now match the app.                                                                                 | `53a1c3fa3e` |
| Low      | Signing in to an MCP server from Settings used plain web requests. It now uses the app's own, with their size limit and no redirects.                                                                                           | `8269da4583` |
| Low      | Re-authenticate on an MCP server quietly renewed the old sign-in. It now opens the browser, so another account can be chosen.                                                                                                   | `86d89b2d96` |
| Low      | Testing an MCP server had no overall limit. Listing its tools now stops after one minute or 100 pages, with an error.                                                                                                           | `c6b4fabb64` |
| Low      | Checking tool permissions read the server list and tool catalogue from disk for every tool. They are now read once per pass over the tools.                                                                                     | `c6b4fabb64` |
| Low      | Servers declared in servers.json could not be turned on or edited, and the switch hid the error. Both now work, and an error is shown.                                                                                          | `bd606403fb` |
| Low      | Environment variables that a plugin update added never reached the saved copy of its MCP server. They are now added, and values the user saved are kept.                                                                        | `bd606403fb` |
| Low      | The last characters of MCP secrets were stored in readable form and stayed on screen after the secret was gone. They are no longer stored, and disappear with the secret.                                                       | `c0c47f32d8` |
| Low      | A saved MCP access token or client secret could not be removed. Each field now has a button that removes it and keeps the rest.                                                                                                 | `c0c47f32d8` |
| Low      | Pausing while typing a remote MCP server's address saved it half-typed and dropped the token. The address is now saved when you leave the field.                                                                                | `c0c47f32d8` |
| Low      | App windows of a disabled or removed plugin stayed open and working. They are now closed.                                                                                                                                       | `a284553c3b` |
| Low      | An installed plugin could replace a built-in skill or server of the same name. The built-in one now always wins.                                                                                                                | `95ab051999` |
| Low      | Plugin theme values could contain markup. A theme with such a value is now refused.                                                                                                                                             | `185980e452` |
| Low      | A chat with many plugin cards started one process per card and kept every result. At most three now run at once, and the last 32 results are kept.                                                                              | `1f93191bb8` |
| Low      | The marketplace page left themes and scripts unnamed in a plugin's contents, and the Kucedr plugin promised a server it does not contain. Both now say what is there.                                                           | `b4001fdc93` |
| Low      | The folder inventory script failed on folders with more than about 120,000 files. It now handles them; 130,000 were tried.                                                                                                      | `b675dae869` |
| Low      | The Skills page told users to upload or import skills, which it cannot do. Its texts and the docs now describe inspecting, downloading, removing and linking folders.                                                           | `714e2692cf` |

### Workspace editor and files

| Severity | What was wrong, and what happens now                                                                                                                                                                           | Commit       |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| High     | Typing in the Text view could drop front matter, HTML, footnotes or images beside text. Documents the Text view cannot keep are now read-only there and edited in Raw; images on their own line stay.          | `ba890a118e` |
| High     | An open workspace file never showed changes made by an agent or another program, and the next keystroke overwrote them. It now reloads, and a save that finds a newer version keeps that version and says so.  | `ba890a118e` |
| Medium   | PDF export failed silently for documents over about 2 MB and fetched remote images, styles and frames. Documents of any size now export, and only the page, its embedded images and local files are loaded.    | `5110fdc1c9` |
| Medium   | Extracting a ZIP could write through a linked folder. It now extracts only into real folders inside the workspace and refuses otherwise, before writing anything.                                              | `d821ff36c7` |
| Medium   | Moving unused assets to the Trash also took files still in use when the link was encoded, quoted, a reference, or in an HTML file or drawing. An asset now stays while any workspace document names it.        | `de2cc6f1db` |
| Medium   | Opening a very large text file read all of it into memory. A text file over 10 MB is now refused before it is read, with a clear message.                                                                      | `de2cc6f1db` |
| Medium   | Moving a Markdown file rewrote links inside code, broke valid links, and could report failure after the move. Only real relative links are rewritten now, and the file keeps its permissions.                  | `1a3f2f6a1c` |
| Medium   | Importing, copying or moving a folder turned its relative links into absolute links to the original. The links are now copied as they are.                                                                     | `1a3f2f6a1c` |
| Medium   | One unreadable folder, or a file removed during the listing, replaced the whole file list with an error. That folder now shows as empty and the missing file is left out.                                      | `649d6f658d` |
| Medium   | The slash menu opened on any slash, so Enter after text such as km/h changed the line. It now opens only for a slash at the start of a word, and never inside code.                                            | `ba890a118e` |
| Medium   | AI edits of a selection lost links, bold, lists and images. The model now gets the selection as Markdown and its reply takes the same place; a selection across table cells covers the whole table.            | `ba890a118e` |
| Medium   | Cutting or copying an image inside a note and pasting it wrote an address only Kucedr understands. The image now keeps the address written in the file.                                                        | `ba890a118e` |
| Medium   | The Markdown editor converted the whole document on every key press, cursor move and AI chunk. It now does so once typing pauses, and a completion sends at most 10,000 characters on each side of the cursor. | `ba890a118e` |
| Medium   | One malformed image address in a Markdown file crashed the Workspace page each time it was opened. The address is now left as written and the page opens.                                                      | `2fff204e2d` |
| Medium   | UTF-8 CSV and TSV files showed garbled accents, and large sheets froze the window. UTF-8 is now recognised, and only the rows near the visible part are drawn, also while searching.                           | `95935926d2` |
| Medium   | Clicking a link to a section inside a document replaced the app with a Not Found page. It now scrolls to that section when it exists, and web links in Word files open in the browser.                         | `7fd612eb5c` |
| Low      | An image dropped into a note kept characters such as # or % in its name, so its link did not work. Those characters are now replaced with a dash.                                                              | `1a3f2f6a1c` |
| Low      | A compress or ZIP export that failed left a broken ZIP behind. The unfinished file is now removed and the error is reported.                                                                                   | `d821ff36c7` |
| Low      | A failed Markdown, HTML or PDF export from a note's menu showed nothing. The viewer now says that the export failed and why.                                                                                   | `ba890a118e` |
| Low      | Stopping an AI edit, or an error halfway, left half a reply in place of the selected text. The original text now comes back, and an unfinished reply over a selection is not saved.                            | `ba890a118e` |
| Low      | Editing a file with Windows line endings rewrote all of them. The file now keeps its Windows line endings.                                                                                                     | `ba890a118e` |
| Low      | The preview in the dialog that inserts an image from a web address was always broken. It now offers Load image and shows the picture, as documents do.                                                         | `4510b65978` |

### Running a chat

| Severity | What was wrong, and what happens now                                                                                                                                                                                                         | Commit       |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Medium   | A chat that left a sealed case was learned whole into the shared memory at its next message. Now everything said before it left, by move, deletion of the case or unsealing, is marked as seen, and only later messages are learned.         | `1965b8bd57` |
| Medium   | Chats with large PDFs or many images failed on every message once the model's context was full. Now, when the provider says the context is too long, the chat is compacted and the call is made again.                                       | `7042601cab` |
| Medium   | Always allow for an MCP tool stayed valid after the server changed that tool. It now holds only for the description and inputs the user allowed. Permissions saved by earlier versions stay valid until they are given again.                | `d57d555ee0` |
| Medium   | On Linux, a command could set variables that tell the C library where to load character sets and locales from, before the sandbox starts. Commands that set them are now refused.                                                            | `2ec238be38` |
| Medium   | Three running tasks held up the user's own chat and actions such as rename or pin. Now a chat gets one more run while a scheduled task holds one, and those actions wait only for their own chat.                                            | `1965b8bd57` |
| Medium   | Commands that a scheduled task left running were never stopped and piled up with each run. They now stop when the task's run ends, including a server the task started on purpose.                                                           | `1965b8bd57` |
| Medium   | Cancelling the sign-in card of an MCP server named in a message ended the run without an answer. The run now goes on without that server, and the card says so.                                                                              | `ee04ffc9df` |
| Medium   | Attached files whose content did not match their name, or that were not plain UTF-8 text, were dropped silently. Mislabelled images and coloured logs are now sent, and any other unreadable file stops the message with an error naming it. | `48493b7e55` |
| Medium   | A message with files disappeared from the chat when its run was stopped before the first model call. It is now saved with its files. If the run fails, nothing is saved and the message returns to the composer.                             | `1965b8bd57` |
| Medium   | Stop while a reply streamed could still save a queued follow-up as an unanswered message. A stopped run now delivers nothing that was queued.                                                                                                | `ee04ffc9df` |
| Medium   | An approved command kept counting as waiting for the user until it ended, and its card came back with live buttons. The answer now ends the waiting state and clears the card at once.                                                       | `1965b8bd57` |
| Medium   | A bot's run ended after three images, although images have no limit in the main agent. A bot's images are now treated the same way. Tasks from another machine keep their limit of three.                                                    | `3fbc09c01b` |
| Low      | Stop while the assistant waited on a question saved a queued follow-up in the chat and also returned it to the composer. Stop now empties the queue, so it only returns to the composer.                                                     | `1965b8bd57` |
| Low      | A message that failed because its provider had no key was saved in the chat and also returned to the composer, so sending it again doubled it. The run now fails before anything is saved.                                                   | `1965b8bd57` |
| Low      | A model call the provider refused was counted against the user's run limits as a full answer. Refused calls now count neither as a turn nor as tokens.                                                                                       | `7042601cab` |
| Low      | Compaction cut long chats at a fixed size, which could split a key so that it was not masked. Parts now end between paragraphs, lines or words, and only text without any gap is cut at the limit.                                           | `5703514e1a` |
| Low      | A queued manual compaction could run with the settings of another workspace, including its model. It now always runs in the workspace of its own chat.                                                                                       | `1965b8bd57` |
| Low      | The run and a tool call had the same ten-minute limit, so a slow tool ended the whole run. The run now allows eleven minutes, so the tool's own limit comes first and the model can answer.                                                  | `1965b8bd57` |
| Low      | File undo history of every chat used since the app started stayed in memory. It is now kept for the ten chats used last.                                                                                                                     | `1965b8bd57` |
| Low      | Every file name in the workspace root went into the system prompt. At most 200 entries are now listed, followed by a line with the number left out.                                                                                          | `b273faaef7` |
| Low      | Screenshots from tools were sent to models that take no images, so the chat failed. They are now left out when the model's verified description says it takes no such images.                                                                | `ee04ffc9df` |
| Low      | After a skill was unloaded, its instructions moved to the end of the conversation at every later step. They now stay where they were.                                                                                                        | `9124186605` |

### Chat page

| Severity | What was wrong, and what happens now                                                                                                                                                              | Commit       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| High     | Chat messages and document prompts reached the model with escape characters added by the editor, so key masking could miss them and code arrived altered. They are now sent exactly as typed.     | `c626f3190a` |
| Medium   | Late events of a stopped reply could turn it into an error or land in the next reply. A stopped reply now stays cancelled, and the next one shows only its own text.                              | `c626f3190a` |
| Medium   | Saving an edited message kept the edit form open until the whole reply ended, and cleared the draft in the composer. The form now closes at once and the draft stays.                             | `c626f3190a` |
| Medium   | Text a reply wrote before using a tool disappeared until the chat was reopened. It now stays in the live reply, the same as after reopening.                                                      | `548ce92e74` |
| Medium   | A rating or an open edit form from one chat could appear on a message of the next chat. Each message now has its own identity, and the old chat is hidden while the new one loads.                | `548ce92e74` |
| Medium   | Two windows on one workspace overwrote each other's chat categories. A change in one window now shows in the other, and a window saves only its own changes.                                      | `2afac48f8c` |
| Medium   | Opening an extension app from Settings or the Library went to the chat without opening the app. The app now opens.                                                                                | `5efd3ae169` |
| Medium   | Finding the links of a chat could take many seconds on some long texts. The time now grows only with the length of the text.                                                                      | `354e9a7d10` |
| Medium   | Reference links and footnotes in replies showed as raw text and lost their addresses or notes. They now show as links and as notes under the reply.                                               | `354e9a7d10` |
| Low      | A message stopped before its reply had started was lost. It now comes back to the composer.                                                                                                       | `c626f3190a` |
| Low      | A waiting follow-up was lost when another chat was opened and the reply then failed. It now shows again on return, or is kept as that chat's draft.                                               | `c626f3190a` |
| Low      | When a chat could not be read, the messages of the previous chat stayed on screen. The page now empties and shows the error.                                                                      | `c626f3190a` |
| Low      | The composer's placeholder never changed after it was first shown. It now follows the chat: Ask anything, Reply, or Send follow-up while a reply runs.                                            | `55031c22f6` |
| Low      | Unsent text and attachment paths stayed on disk after a chat was deleted, and for anonymous chats. A deleted chat's draft now goes with it, and an anonymous chat's draft is held in memory only. | `2afac48f8c` |
| Low      | Moving an empty chat category to another workspace did nothing. The category now moves, without a question about chats.                                                                           | `2afac48f8c` |
| Low      | A search result opened in the current chat carried its highlight and scroll position into the next chat. A result now belongs only to the chat it was found in.                                   | `5efd3ae169` |
| Low      | The Sources list cut addresses that contain brackets and merged local servers on different ports. Addresses are now complete, and each server has its own entry.                                  | `354e9a7d10` |
| Low      | Clicking a PDF, document, sound or attached video in Sources did nothing. The list now holds only files that a click opens: images and generated videos.                                          | `354e9a7d10` |
| Low      | A link in chat could show one address and lead to another. Hovering now shows the real address, and a link whose text names another site shows the real site after it.                            | `354e9a7d10` |
| Low      | Lists in sent messages lost their numbers and bullets. They now show them, and a list that starts at another number keeps it.                                                                     | `354e9a7d10` |
| Low      | Moving through the slash menu changed the app theme for good. The preview stays, but the earlier theme returns unless a theme is chosen.                                                          | `3b9aaac2eb` |
| Low      | The menus opened with / and @ did not tell screen readers which option was selected. The composer now points to the open list and its selected option.                                            | `3b9aaac2eb` |

### Voice, dictation and recordings

| Severity | What was wrong, and what happens now                                                                                                                                                                               | Commit       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ |
| High     | A recording started by voice was deleted the next time the user spoke or when the call ended. It now goes on while the user talks, and one without a duration is stopped and saved when the call ends.             | `5d958b5b62` |
| High     | A recording that reached 256 MB was deleted. It now stops at the limit, keeps everything recorded before it, and its result says the limit ended it.                                                               | `267f6a7821` |
| Medium   | A recording whose window was closed or reloaded, or that was stopped too early, never ended and blocked new ones until restart. It now ends by itself and keeps what was already recorded.                         | `0e6b90110c` |
| Medium   | A voice conversation started from an anonymous chat was kept after a restart and fed long-term memory. It is now marked anonymous, erased at the next start, never remembered, and gets nothing from saved memory. | `aca0bd1ce4` |
| Medium   | Starting voice from a chat read and decoded every attachment and then threw them away. It now reads only the text it uses.                                                                                         | `aca0bd1ce4` |
| Medium   | Voice approvals were never read out, so a spoken yes did nothing. On OpenAI-compatible voice models the question is now asked aloud and can be answered by voice.                                                  | `c1a42765bc` |
| Medium   | The approval card disappeared when the user spoke, although a spoken approval was still waiting. The card now stays until the approval is settled.                                                                 | `e222cb0ee7` |
| Medium   | The microphone stayed on when dictation failed to connect, or was cancelled or left while starting. It is now released in all these cases, and a session that opens late is cancelled.                             | `c4c6a44b05` |
| Medium   | Mistral transcriptions went to a wrong address and always failed. A transcription now uses the model's own address unless the user set another one for the provider.                                               | `eb9acdcbc4` |
| Medium   | ElevenLabs live dictation closed after about 36 seconds, when the service finalises text by itself, and lost what followed. It now goes on, joins the segments, and closes only when the user finishes.            | `a2465bc24a` |
| Medium   | xAI live dictation did not state its sample rate and showed no text while speaking. It now sends rate, format and language, shows text as it is spoken, and passes on the service's error messages.                | `0c9f5787fc` |
| Low      | Voice allowed eight web or browser actions for a whole call. The eight now apply to each spoken request.                                                                                                           | `f92cce34a1` |
| Low      | A running recording was reported as still waiting for a source. It is now reported as recording once the first data arrives.                                                                                       | `267f6a7821` |
| Low      | With long instructions, the note telling a voice model not to read placeholders aloud could be cut off. The note now comes first.                                                                                  | `c1a42765bc` |
| Low      | Ending a voice call while the assistant was thinking or speaking left its last reply marked as still working. The reply is now completed when the call ends.                                                       | `e222cb0ee7` |
| Low      | Continuing a voice chat as text moved every open window to that chat, even windows on other workspaces. Now only the window that asked opens it.                                                                   | `b91c89010f` |
| Low      | ElevenLabs quota, key and limit errors ended live dictation without a message. The service's own message is now shown.                                                                                             | `a2465bc24a` |
| Low      | Live dictation with Deepgram and ElevenLabs repeated text while speaking whenever the service revised it. Revised text now replaces the earlier version.                                                           | `a2465bc24a` |
| Low      | Gemini Live received the same remembered context once for every fragment of a sentence. The same context is now sent once.                                                                                         | `26ee58c1e5` |
| Low      | Dictation and dialogue speech could wait forever for a silent service. Connecting now fails after 15 seconds, and a dialogue after 60 seconds without an answer, each with an error.                               | `675a60e35f` |

### Models and provider keys

| Severity | What was wrong, and what happens now                                                                                                                                                                                                                | Commit       |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| High     | Gemini refused the request after its first tool call, so a reply with tools never finished. The signature Gemini sends with a tool call is now kept and returned to the same model only.                                                            | `3d07ba91a3` |
| Medium   | When a provider sent several tool calls at once without numbering them, only the first ran. Each call is now told apart by its id and runs with its own arguments.                                                                                  | `3d07ba91a3` |
| Medium   | Keys, organisations, projects and extra headers set in the environment for other programs went to model providers with Kucedr's requests. All OpenAI and Anthropic clients now send only what Kucedr sets; terminals still inherit the environment. | `405ec9c4a4` |
| Medium   | A Claude reply cut off by an error at Anthropic could be saved as a finished answer. The error now ends the reply and is shown.                                                                                                                     | `3d07ba91a3` |
| Medium   | An earlier reply holding only a line break before a tool call was sent to Claude as an empty-looking text block, which its API is reported to refuse. Such text is now left out of the request.                                                     | `3d07ba91a3` |
| Medium   | One rate limit or short outage at the embedding provider ended an indexing run and lost all its work. A refused request is now repeated up to three times, waiting as the provider asks; stopping the run ends the wait.                            | `4e57e2700d` |
| Medium   | A provider key replaced or reset under Settings, Providers or in the chat was ignored when the plugin's page held one. Both places now change the same key, and a reset removes it everywhere.                                                      | `3b2c4217b2` |
| Medium   | One plugin key that could no longer be decrypted made every chat and the provider list fail. Only that key now counts as missing, and its stored value is left untouched.                                                                           | `3b2c4217b2` |
| Low      | Requests that are not streamed, such as scheduled tasks, gave some providers the app's own chat id. They now send the same hashed value, different for each provider, as streamed ones.                                                             | `3d07ba91a3` |
| Low      | A base URL typed for a provider plugin that offers that setting was thrown away. It is now checked and kept, also when a new key is entered in the chat; an emptied field returns to the catalogue's address.                                       | `3b2c4217b2` |
| Low      | The app stopped with an error at every start when its settings named a language this version does not have. It now starts in English.                                                                                                               | `90f20de205` |
| Low      | After one failed lookup of a provider's model list, models outside the catalogue kept guessed limits until a restart. An error answer now counts as a failure, and the provider is asked again after a minute.                                      | `c1010b643e` |
| Low      | Choosing a model of the custom provider as default kept sending the previous model's options. The options are now cleared whenever the provider or the model changes, and stay when the same one is saved again.                                    | `5b688fe2cd` |
| Low      | With Settings, Usage open, every chat change re-read all run logs, with loads overlapping. The page now reloads one second after changes settle and never while a load is still running.                                                            | `02a86a6802` |
| Low      | Settings, Assistant showed the first catalogue model as chosen when none was, or when the chosen one was gone. It now shows what is stored and asks for a choice when nothing matches.                                                              | `3236a99218` |
| Low      | Delete all on the Voice and Task history pages warned that every saved chat would go. It now carries that page's title and the number of sessions it deletes, in English and Italian.                                                               | `3236a99218` |
| Low      | The account page left voice chats with the included model out of its breakdown. They now count under Voice, so the rows add up to the tokens used this month.                                                                                       | `3236a99218` |

### Knowledge and memory

| Severity | What was wrong, and what happens now                                                                                                                                                                                                                    | Commit       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Medium   | Turning Automatic Memory on used to send the chats held while it was off to the memory model. Now what was said while it was off is marked as seen and never sent; only later messages are learned.                                                     | `0bdc017c93` |
| Medium   | One old chat whose model was gone or failing stopped memory from learning every other waiting chat at each start. Now the others are still learned, with at most 20 calls per model, and the error is still shown.                                      | `f52381dcb0` |
| Medium   | A fact that became true again after being replaced or expired was dropped or got its old date back. Now it returns as a current fact with today's date, also when the user edits a record back to it.                                                   | `7bdc55b4d4` |
| Medium   | An indexing schedule set in a sealed case never ran, and its page showed Personal's next run. A case now runs its own schedule and shows its own time; the schedule ends when the case is unsealed or deleted.                                          | `b5e84b00b5` |
| Medium   | Text of purged or removed documents stayed in the knowledge database file. It is now overwritten, and a purge compacts the file, which also clears what earlier versions left.                                                                          | `20d98c2ff1` |
| Medium   | Uploads to Pinecone always held 64 records, over its 2 MB limit for large vectors, so indexing failed. Batches now shrink as vectors grow and stay under the limit.                                                                                     | `af2eab869b` |
| Medium   | One subfolder that could not be read, or lay too deep, stopped the whole indexing run. It is now skipped and listed with the skipped files, and the rest is indexed.                                                                                    | `d5f55dd66d` |
| Medium   | Some long or damaged HTML and text files froze the app for seconds to minutes while being prepared for the index. The same HTML and text samples now take milliseconds, with the same extracted text.                                                   | `2701024cde` |
| Medium   | Database scripts from plugins received the app's whole environment, and any chosen storage plugin received the data encryption key. Database scripts now get the short list of variables commands get, and only the bundled backup script gets the key. | `86943c5690` |
| Medium   | Several common tokens, labelled secrets and IBANs in lower case or with dashes reached the model unhidden. They are now hidden, and Settings says which phone, tax code and VAT formats are covered.                                                    | `12d4dde8fb` |
| Low      | Facts the user asked to remember disappeared after 30 days when they held words such as 'pending'. Remembered facts no longer expire.                                                                                                                   | `7bdc55b4d4` |
| Low      | The daily memory tidy-up ignored a merge that kept the text of one of the merged records, so outdated facts stayed. Now that record is kept and the others are retired.                                                                                 | `7bdc55b4d4` |
| Low      | Reading on around a knowledge result still returned text of a folder the user had removed. It now refuses until the index is rebuilt, as search does.                                                                                                   | `a6b733cb65` |
| Low      | HTML pages that write accents and punctuation as named codes were indexed with the codes, so word search missed them. They are now indexed as normal letters; a file already indexed changes when it is next edited.                                    | `dda3714508` |
| Low      | A change to memory or MCP server settings was lost when the page was left within half a second. It is now saved on leaving.                                                                                                                             | `b1b509d831` |
| Low      | A scheduled indexing run with no changed files uploaded the whole index to the remote database again. It now publishes and uploads nothing and only renews the date; a run started by hand still does both.                                             | `40081c5e36` |

### Bots and channels

| Severity | What was wrong, and what happens now                                                                                                                                                                       | Commit       |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Medium   | A bot's own memory note, or any other change to memory, could cancel the learning of the chat that had just ended. The app now learns from that chat again after the change.                               | `90cfb19e0c` |
| Medium   | Moving a terminal bot left its open, idle program running in the old workspace. The bot's programs are now closed before the move, and start in the new workspace when its chat is opened again.           | `03fddbc2aa` |
| Medium   | A bot working on a task from another user's bot had the owner's personal profile in its instructions. Such a task now gets the soul profile only.                                                          | `a6243fcd63` |
| Medium   | Any change in the bot sidebar dropped MCP, memory and setup tools from the bot's ask-first list. Tools the form does not show there now stay in the list.                                                  | `dbe0743b10` |
| Medium   | A bot with its own folder checked the folder a task watches there, while the app watches the workspace files, so the task never started. The folder is now checked against the workspace files when saved. | `53658765c3` |
| Medium   | After a channel plugin was updated, the old version kept handling messages until a restart. The channel now stops and starts again with the new version as soon as the plugin changes.                     | `c52914cd95` |
| Medium   | A bot task switched to Web request kept asking to save the bot and never showed its address. The address and secret now appear by themselves once the change is saved.                                     | `dbe0743b10` |
| Low      | A bot whose folder lies inside its workspace could be moved or copied to another one, where every run then failed. The move or copy is now refused with the reason, before anything is stopped.            | `03fddbc2aa` |
| Low      | Changing any setting of a bot that follows the app's default model fixed it to the current default. The sidebar now shows the default without saving it, until the user picks a model or an effort.        | `dbe0743b10` |
| Low      | A bot setting changed just before its sidebar closed was lost. The waiting change is now saved when the sidebar closes.                                                                                    | `dbe0743b10` |
| Low      | The bot's name and description page did not say when a save was refused, for example for a name already taken. It now shows the reason there.                                                              | `dbe0743b10` |
| Low      | The Bots window did not offer a model provider installed after it was first opened until the app restarted. It now reloads its list of providers when plugins change.                                      | `1bf7a42d77` |
| Low      | Deleting a bot's chat left a line with its last question and the end of the reply in the bot's memory. That line is now deleted with the chat.                                                             | `b68caec172` |
| Low      | The Bots window stayed blank after its page crashed, also when closed and opened again. It now reloads by itself, as the main window does.                                                                 | `8a59e44332` |
| Low      | With Hide personal details switched off, bot network tasks left with those details readable, although the text beside the switch says they are masked. They are now always masked there.                   | `43ef5994ec` |

### Scheduled tasks and apps

| Severity | What was wrong, and what happens now                                                                                                                                                                                             | Commit       |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Medium   | A scheduled time that came due during sleep or a stall was lost. Now a slot up to a minute late still runs, and with catch-up on a later one runs once when the computer wakes.                                                  | `fd67ed168c` |
| Medium   | With three tasks running, a further scheduled, caught-up or file-triggered run was dropped. It now waits, keeps the names of the changed files, and starts when a place is free; pausing, editing or deleting the task drops it. | `fd67ed168c` |
| Medium   | One failing queue item paused the whole task. An item now counts as one failure only when it is set aside, so the rest of the queue goes on; three items set aside in a row still pause the task.                                | `fd67ed168c` |
| Medium   | Deleting a task or its workspace left copies of the workspace files on disk. The copies now go with the task, and copies older than 14 days are also removed when Kucedr starts.                                                 | `03db64d429` |
| Medium   | A run that failed before any model call was counted as unknown cost and held the task until the next month. It now counts as no cost, so the task runs again once the cause is fixed.                                            | `b59ff21c27` |
| Medium   | Raising the monthly cost ceiling did not release a task stopped by it. Changing the ceiling now releases the task at once, also when it is changed while the run is still going (that part is in fd67ed168c).                    | `b59ff21c27` |
| Medium   | After Locate folder, the workspace's file-triggered tasks stayed dead until a restart. They now watch the new folder at once.                                                                                                    | `ffcec853f0` |
| Medium   | Saving the task form put finished queue items back or removed a finished queue. An untouched queue now stays as it is, finished lines are left out, and a finished queue goes only when the user empties the field.              | `b2db275a3a` |
| Medium   | Schedules with ranges, lists, steps or hourly minutes were described wrongly, such as Every day for an hourly run. Only a plain time is now put into words; any other schedule is shown as it was typed.                         | `b2db275a3a` |
| Medium   | Window settings of plugin apps were written into the plugin or the installed app, so they failed on Linux and were lost at updates. They are now kept in the user's own app folder.                                              | `f2c037a44f` |
| Low      | A failed settings write while a task ran or a channel message arrived quit the whole app. Both are now logged, and the app and its other work go on. The channel half is in commit 7f9ad33c06 and was traced, not run.           | `fd67ed168c` |
| Low      | Catch-up at start also ran a task for times when it was paused or had another schedule. Times are now counted only from the last run or the last change to the task, whichever is later.                                         | `03db64d429` |
| Low      | Accepting a proposal set off the same task's file trigger. The files copied back by Accept no longer start the task again.                                                                                                       | `8dd2e7cde0` |
| Low      | The Finder's .DS_Store file counted as a changed file and started tasks and bots. It is now ignored.                                                                                                                             | `8dd2e7cde0` |
| Low      | The list said an older task answers in text only although it runs with every tool, and saving its form removed them all. The note is gone, and the tools stay as they were until the user changes them.                          | `b2db275a3a` |
| Low      | The task model page showed the first model of the catalogue as chosen when none was saved or the saved one was gone. It now shows the empty selection.                                                                           | `b2db275a3a` |
| Low      | Reports from file and webhook runs showed a raw text key, and a run stopped by its monthly cost named the token ceiling. Each now has its own label in English and Italian.                                                      | `b2db275a3a` |
| Low      | The app window size fields switched themselves off while saving and lost digits being typed. They now stay open, and what is typed during a save is kept and saved next.                                                         | `914c23a408` |
| Low      | Installed app pages received the names of files changed in the Personal workspace. Only Kucedr's own pages and the bundled Workspace and Notes apps receive them now. The shared rule is in commit 7b1271c67e.                   | `025962c964` |

### Windows, start-up and system

| Severity | What was wrong, and what happens now                                                                                                                                                                                   | Commit       |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Medium   | A clicked remote image now follows the rules of link previews: no address with a stored key or hidden value, nothing on this computer or network, nothing in Tor, proxy or VPN workspaces, and reading stops at 10 MB. | `4408ae4c3a` |
| Medium   | Certificate errors and pages that failed to load wrote the full page address to the log file, private and Tor tabs included. The log now keeps only the error.                                                         | `bb3e3ecc09` |
| Medium   | A Save As that failed for a chat image, audio or video quit the whole app without a word. It now shows the error and the app stays open.                                                                               | `835c9a1c06` |
| Medium   | On Windows the Update button downloaded an installer the app then refused, without a message. It now opens the release page (this part is in commit 835c9a1c06), and an update that cannot be installed says so.       | `eec26168d9` |
| Medium   | A coding agent's question card with four or more questions could never be answered. Any number of answers that matches the questions is now accepted.                                                                  | `b5186632c0` |
| Medium   | The tray menu could not be opened on Linux. It now opens there, with a current microphone list and Stop computer use always available. The refresh when a window loses focus is in commit 02c2f2970a.                  | `b6764de0ab` |
| Low      | Settings, Activity counted the app's own memory samples, so an idle day looked busy. They are no longer counted.                                                                                                       | `bb3e3ecc09` |
| Low      | Link previews showed raw HTML entities in titles and descriptions, and a broken image or icon address lost the whole preview. Entities are decoded and a broken address is left out.                                   | `866fb25aac` |
| Low      | Copy Image copied an empty picture for formats the system cannot read, such as WebP, GIF and SVG. The menu item is now off for those images.                                                                           | `835c9a1c06` |
| Low      | The workspace a message was written in was dropped on its way to the main process. It now arrives, so the message runs in that workspace even when the window switches at once.                                        | `399411cf7d` |
| Low      | After Locate, or after a folder was missing once, the file list no longer updated by itself and the old folder stayed watched. The list now follows the new folder and watches a folder again once it is back.         | `a4f7465e79` |
| Low      | A restore from a storage server that stopped answering never ended and kept Kucedr from quitting. It now stops with an error after about a minute of silence per try, three tries at most.                             | `7332082413` |
| Low      | A window opened during setup stayed blank and was the one shown at the end. New Window now brings the setup window forward, and a page asked for meanwhile opens once setup is done.                                   | `59d5dbbbc4` |
| Low      | When a plugin link started Kucedr, that session never checked for updates. Such a start now goes through the usual start window, then opens the plugin's page, so the checks run once setup is done.                   | `59d5dbbbc4` |
| Low      | The menu's check marks for theme, keep awake, menu bar icon and window size kept the old value after a change in Settings. They now change at once.                                                                    | `69e8aa8720` |
| Low      | Each window focus looked up every workspace folder on disk, which could freeze the app when a network share was gone. The menu now uses only the saved names.                                                          | `02c2f2970a` |
| Low      | App windows hidden by the app lock stayed gone after unlocking. They come back when Kucedr is unlocked.                                                                                                                | `02c2f2970a` |
| Low      | Every window focus rewrote the settings file and read two translation files again. The settings are written only when the workspace changed, and the translations are read once.                                       | `10d6aa67a6` |
| Low      | Closing one window could cancel a coding agent's sign-in in another. A sign-in now ends only with its own window. The method left unused was removed in commit 27bf388558.                                             | `274b7ed7f7` |

### Library, setup and command menu

| Severity | What was wrong, and what happens now                                                                                                                                                                              | Commit       |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Medium   | On Windows and Linux, closing the setup window left Kucedr running with no window, and starting it again showed nothing. Starting it again now opens the setup window.                                            | `02c2f2970a` |
| Medium   | On Windows and Linux the setup window had no buttons to minimise or close it. It now has both in its top right corner; macOS keeps its own.                                                                       | `ccc6eef752` |
| Medium   | New chat, dictation and the message field shortcut did nothing from the Workspace page except open Home on the old chat. They now start a new chat, start dictation or focus the field from every page.           | `ab2fe0cd79` |
| Medium   | A keyboard shortcut pressed during setup left the setup page and turned the window blank. Shortcuts of the main app are now ignored until setup is done.                                                          | `ab2fe0cd79` |
| Low      | A Library download failed after the user confirmed replacing a file; it now replaces it. A download of several files copies nothing when one name is already taken, and the error message says to check for that. | `aa810efa45` |
| Low      | The Search button did nothing on the Library page, and the command menu then opened by itself on the next page. The menu now opens on the Library page, with the button and with the shortcut.                    | `ab2fe0cd79` |
| Low      | The command menu lost its search and its tab after every change of page. It now keeps both, with the text selected so that typing replaces it.                                                                    | `ab2fe0cd79` |
| Low      | Go Home on the Workspace crash screen changed the address but left the crash screen in place. It now shows Home.                                                                                                  | `ab2fe0cd79` |
| Low      | A Library search or filter with no match said the library was empty and asked for uploads. It now says that no results were found.                                                                                | `aa810efa45` |
| Low      | The Library's right-click menu did not open for files and folders with very long names. The name in the menu is now cut to 80 characters; the delete confirmation still shows it in full.                         | `aa810efa45` |

### Shared interface parts

| Severity | What was wrong, and what happens now                                                                                                                                                                                                       | Commit       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ |
| Medium   | Clicking a link to a section inside a message or a workspace document replaced the whole app with the Page not found screen. The app now stays where it is, also for links that look like an app address.                                  | `a26633f62c` |
| Medium   | A model option with a default put the default back as soon as it was emptied, so typing 0.5 over 1 saved 10.5. The field can now be emptied and retyped; the default shows again when the field is left empty.                             | `4630456b80` |
| Medium   | Pictures in messages whose address named another computer could be opened at once on Windows. Kucedr now shows only pictures it serves itself, web pictures still wait for Load image, and any other address shows its description.        | `fcc783489d` |
| Medium   | File addresses of pictures and audio in a workspace document were opened directly. They now go through Kucedr's own media check, which reads only from this computer.                                                                      | `2fff204e2d` |
| Low      | A theme chosen in the menu bar left the in-app switch on the old mode, and choosing that mode did nothing. Every window now follows the menu. The page language also follows the app's, so screen readers can pronounce Italian correctly. | `5ec29d249c` |
| Low      | Read message aloud skipped every table and did nothing for a reply that was only a table. It now reads the table's cells, row by row.                                                                                                      | `98c058bb73` |
| Low      | Three command menu results, for search providers, the task runtime and schedules, opened the Cloud storage page. They now open Services, the task model page and Tasks.                                                                    | `f42622a3f7` |
| Low      | The account button in the sidebar footer had lost its highlight while its menu is open, and its right padding, because of a missing space in its styles. Both are back.                                                                    | `887d29e616` |

### Packaging, account function and docs

| Severity | What was wrong, and what happens now                                                                                                                                                                                            | Commit       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Medium   | Automatic commits could include secret files and variants of .env. They are now taken out before each commit, nothing is committed if that fails, and Git ignores .env variants except the example file.                        | `949abe50a2` |
| Medium   | Installers now carry the Intel Mac desktop driver, the .deb no longer needs a dropped package, the .rpm recommends the sandbox tools, the Linux menu icon works, resources ship once, and the unused .tsrct file type is gone.  | `1ca5cf2495` |
| Medium   | Calls sent at the same time could spend more than an account's monthly tokens. Each text, speech, transcription or image call now sets tokens aside first, is refused when too few are left, and then settles to its real cost. | `4904501f85` |
| Medium   | README, the feature list and the workspaces page promised separate memory, knowledge and Library. They now say all workspaces share these three except a sealed case, and give the right folders.                               | `0f6ffe6ab1` |
| Low      | The macOS install script copied a new version over the old one and left old files inside. It now copies the new app beside the old one, then replaces it.                                                                       | `093e6573bb` |
| Low      | The script that removes everything from the database left two access rules of the message relay behind. It now removes them too.                                                                                                | `f3ae7520cb` |
| Low      | Most entries of the dependency lock had no download address or checksum. They now have both, so an install refuses a changed package.                                                                                           | `666988a022` |
| Low      | The dependency audit skipped packages bundled into the interface, and React Router had known advisories. The audit now covers those packages, and React Router is updated (in 666988a022).                                      | `a6635988ef` |
| Low      | The plugin documents described old rules for built-in plugins, scripts and providers. They now say what the app does: which plugin wins, which can be turned off, how scripts run and where settings are kept.                  | `d07868bc88` |
| Low      | The feature list said tasks made by the assistant have every tool. It now says they are saved turned off and without tools until the user picks them.                                                                           | `0f6ffe6ab1` |
| Low      | The guides said Settings can add and remove MCP servers. They now say where servers come from, that Settings has no form for it, and that turning one off keeps its entry.                                                      | `0f6ffe6ab1` |
| Low      | The security page denied the encryption that exists. It now lists what is encrypted, what is not and how plugin settings are kept, and the feature list says Settings shows only a short hint of a saved key.                   | `0f6ffe6ab1` |

### Interface texts

| Severity | What was wrong, and what happens now                                                                                                                                                                                           | Commit       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ |
| Low      | About 200 interface texts, most on the bot screens, had no entry in the language files, so Italian users saw English and a few places showed a raw key name. Every key the code uses now exists in both languages.             | `95b4c44505` |
| Low      | The approval card put the English words "use" and the tool name inside an Italian question for tools without their own text. That wording now comes from the language files.                                                   | `95b4c44505` |
| Low      | The label of the Settings search box was written twice in both files, and the older, shorter text won. The box now says "Search settings" and "Cerca impostazioni".                                                            | `95b4c44505` |
| Low      | The browser import text said sign-ins are not imported, although the same page can import them. It now says passwords are not imported, and sign-ins only when ticked below.                                                   | `95b4c44505` |
| Low      | Settings promised network limits for every command. The text now limits that promise to commands in the sandbox, and the approval card says a command outside it can also reach this computer, the local network and any site. | `95b4c44505` |
| Low      | The feature list now names the screens that still hold fixed English texts, and the quality notes mark the sandbox text as corrected.                                                                                          | `302ebe39d2` |

### Found while the fixes were reviewed

| Severity | What was wrong, and what happens now                                                                                                                                                                                                           | Commit       |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Medium   | Turning computer use off during a wait still ended the action with a screenshot, which started the desktop driver again and sent the screen to the model. The driver now starts only while the setting is on, for every action.                | `11da89c7c6` |
| Medium   | Export everything still carried a sealed case's task prompts, bots, name, picture, file rules and own model in the settings part. They are now left out unless the window shows that case, and the description says so in English and Italian. | `62784b0a47` |
| Medium   | Quitting during a recording deleted its file. The app now stops the recording, waits up to one and a half seconds for the last piece, and keeps what was recorded.                                                                             | `1d48d05459` |
| Medium   | With the app lock on, the lock screen showed no minimise or close button on Windows and Linux. It now shows both, with the same component as the start page.                                                                                   | `b53c8c7ac9` |
| Medium   | In the Bots window, an effort picked for a bot without its own model was saved but not used by runs. The app's current model is now saved with it, as in the main window's bot sidebar.                                                        | `ddf6da4cf7` |
| Medium   | Every Markdown editor and chat composer added its parsers to one shared parser again, so opening files slowed down over a session. They are now registered once, and documents are read exactly as before.                                     | `0efedf9a3e` |
| Medium   | An open spreadsheet kept showing old content after the file changed on disk. It now reloads and stays on the same tab. If the new version cannot be read, the last one stays visible.                                                          | `04f80ef450` |
| Medium   | Shared controls, the sign-in and lock screens, the player, the sidebars and the bot chat window showed fixed English texts and screen reader labels. They now follow the chosen language.                                                      | `4c47705f37` |
| Medium   | On the chat page, messages, tool activity, attachments, the composer, voice, the outline and the browser pane showed fixed English texts and error messages. They now follow the chosen language.                                              | `c5db62dcd2` |
| Medium   | The MCP server list, form and detail page, the Account page, tool permissions and parts of the plugin, provider and storage settings showed fixed English texts. They now follow the chosen language.                                          | `df6b4434b9` |
| Medium   | The workspace editor's toolbar, slash menu, find and replace bar, dialogs, AI writing messages and file footer were in English only. They now follow the chosen language; instructions sent to the model are unchanged.                        | `3e8a7280d7` |
| Medium   | Moving a Markdown note that is not saved in UTF-8 to another folder permanently replaced its accented letters when the note had relative links. The note's text is now left exactly as it was; its relative links are then not adjusted.       | `59a745fdbf` |
| Medium   | A run stopped while the answer was being written could be recorded as finished. A bot stopped this way reported its half answer to the main agent as the finished result. It now counts as stopped, on every provider.                         | `ffe5e8aff1` |
| Medium   | On Claude models, the part of a reply already shown was lost when Stop was pressed: it was gone when the chat was opened again. It is now kept, as with other providers. A summary cut off by its time limit is refused.                       | `ffe5e8aff1` |
| Medium   | When the model went silent in the middle of a reply until the run timed out, some providers showed the half reply as complete. The chat now says that the run timed out and keeps the part that arrived.                                       | `3f342c28a4` |
| Medium   | A message whose file was too large for the model was not saved, yet the chat treated it as saved, so Edit did nothing. It is now marked as not sent, and Edit sends it again.                                                                  | `bc1b8dc095` |
| Medium   | A chat opened just after its answer ended, while the app was still writing its memory, kept showing the run as active. It now opens as finished, and a background command ending in that moment is reported instead of dropped.                | `e4600fa337` |
| Medium   | After writing in one chat, opening another hid its last lines behind the message field, and the button to jump to the end lay over that field. The end of every opened chat now stays above the field.                                         | `32fb2daf45` |
| Low      | On Linux, scheduled times of tasks, backup, indexing and bots came late by the hours the computer slept. After a wake they are set again, and a time slept through counts as missed, as on other systems.                                      | `a62c872c6a` |
| Low      | Signing out offline could take about 25 seconds with the account still shown as signed in. The server now gets five seconds, then the saved session is cleared. A late answer does not end a new sign-in.                                      | `cf70259652` |
| Low      | The Knowledge page and four docs sent the user to Providers pages for databases and storage that are never shown. They now name Scripts, where the database key and backup connection are saved.                                               | `08e28718e6` |
| Low      | Texts such as "1 bookmarks" had no singular form. 23 counted texts now have one in English and Italian, also in the two browser delete dialogs. Four texts with two numbers are worded to fit any number.                                      | `8e24afe1fb` |
| Low      | The result of checking a case bundle read wrongly when the case log had one entry. It is now worded to fit any number.                                                                                                                         | `f1339205b3` |
| Low      | Tool names and descriptions in the tool, permission and task settings were always in English. They are now shown in the chosen language.                                                                                                       | `c5db62dcd2` |
| Low      | The feature list, settings guide, roadmap and translation plan still said the screens are partly in English only. They now say what is translated and what is not.                                                                             | `ea61b7fa10` |
| Low      | Settings fields that save when you leave them, such as the backup's file size limit and patterns to skip, lost what was typed when Settings was closed with Escape. That text is now saved.                                                    | `725c866e81` |
| Low      | In the bots window, a chat that could not be read looked like an empty chat. It now says that it could not be loaded and offers to try again, as the main window does, in both languages.                                                      | `e92472d6fe` |
| Low      | The security policy left out one file that can hold a vector database key, did not say that a Kucedr account's models pass through Kucedr's backend, and named packages that no longer exist. It now matches the code.                         | `bd31338b70` |
| Low      | The guides described the deleted SDK and CLI packages, npm scripts that do not exist, removed health checks, an old task form and an old pipeline order. They now describe what the repository contains.                                       | `ca6665196e` |
| Low      | The feature list left out the RPM package, and two guides linked to the backup settings page at its old place. Both are corrected.                                                                                                             | `75569e95e7` |
| Low      | The feature list gave a limit of 20 turns, 8,192 output tokens for every model and one retry. It now gives 32 model calls, each model's own output limit and up to two retries, and the finished backlog entry is gone.                        | `60b59a6330` |
| Low      | Some guides still described the removed health checks, SDK and CLI, tested packages before building them, gave a wrong reason why local builds never upload, and one link was newly broken. They now match the repository.                     | `4ea3204a22` |
| Low      | Editing a Markdown file in the Text view removed the line break at its end. It is kept.                                                                                                                                                        | `9cad2b48d2` |

### The last round

| Severity | What was wrong, and what happens now                                                                                                                                                                                                                          | Commit                     |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Medium   | The commands of a bot on Codex could read the places where Kucedr keeps keys and other agents' sign-ins without asking. These are now closed, also to a command you approve, which can still use the network. On Windows this needs Codex's elevated sandbox. | `35198a711f`, `0c5608ed89` |
| Medium   | Locking Kucedr did not stop a chat that was using the computer. Locking now stops computer use and the chat that holds it, and every screen action is refused until Kucedr is unlocked. The lock texts say so.                                                | `ea88c23d48`               |
| Medium   | A chat whose details file was damaged counted as unpinned, so the deletion period could delete a pinned chat. Such a chat is now kept until the user unpins or deletes it.                                                                                    | `69bfd6c673`               |
| Medium   | A settings file with a value of the wrong type could stop the start. Kucedr now uses the default for that value and leaves the file's own until it is saved again. A file without settings is set aside.                                                      | `2b6f3bc1a8`               |
| Medium   | An invalid schedule, size limit, pattern or folder in the backup settings, such as a Windows folder on a Mac, stopped the start. Valid values are now used, defaults replace the others, and scheduled backup stays off until the settings are saved.         | `53e9a01f27`               |
| Medium   | In a voice conversation, answering an approval that needs a click by speaking refused it. It now stays open, and the assistant says that the button must be pressed. A spoken yes still approves no such action.                                              | `7510235631`               |
| Medium   | Requests to Deepgram did not opt out of the use of audio and text to improve its models, and nothing said so. Every request for transcription, speech and voice conversations now opts out, and Privacy says it.                                              | `0a6aed01ea`               |
| Medium   | A message whose run failed before it started was kept in the chat and also returned to the message field, so sending it again stored it twice. It is now kept only once its run has started.                                                                  | `6987c99df3`               |
| Medium   | Emptying a bot's name in its panel silently stopped all its other settings from being saved. They are now saved under the last name it had, and the empty field shows an error in English and Italian.                                                        | `e727022cde`               |
| Medium   | Leaving the workspace just as another program changed the file dropped your last edit without a word. A notification now says so, and the file says why when opened again. A save that fails on leaving is reported too.                                      | `51b09b2d74`               |
| Medium   | An edit typed just before switching workspaces was dropped, or written over a file with the same path and content in the other workspace. The open file is now always read and saved in the workspace it was opened in.                                       | `e4ebeebee6`               |
| Medium   | Dialogs, file pickers, menus and errors written by the app's main process appeared in English with Italian chosen. About 850 such texts now follow the chosen language and change with it at once; the English wording is unchanged.                          | `3bdc9dc5ef`               |
| Low      | Replacing the API key of the knowledge embedding model forced a full rebuild of the index. The index now belongs to the service and model, not the key, and one made by an earlier version is accepted as it is.                                              | `f4beea60b0`               |
| Low      | The bundled Pinecone script failed without a key of its own, although a key was saved for the Pinecone plugin. It now uses the plugin's key while that plugin is on; its own key still comes first.                                                           | `a1f1223d67`               |
| Low      | Deleting or clearing a chat made an attached file unreadable for other chats that had sent it and for unsent messages holding it. The file now stays readable until no chat and no draft uses it.                                                             | `f7f876b70a`               |
| Low      | A password change still under way when the user signed out could save the session again and sign them back in. An account answer that arrives after signing out is now dropped and cleared; only a new sign-in counts.                                        | `3640869447`               |
| Low      | After Compact, clearing a chat left the pasted files of the removed messages on disk. Clear history now removes every copy in the chat's folder that no unsent message holds.                                                                                 | `f7f876b70a`               |
| Low      | One wrong entry in the saved MCP servers, backup folders or open bot work could stop the start. That entry is now skipped and the others are used.                                                                                                            | `4ff5b03879`               |
| Low      | An entry that is not a bot in the saved list of bots stopped the start. It is now left out when the file is read, and the other bots stay.                                                                                                                    | `53e9a01f27`               |
| Low      | Files pasted, dropped or inserted into a document landed beside it, where Move unused assets to Trash never looks. They now go to an assets folder beside the document, made when needed. Files already there stay where they are.                            | `80aaa0fd46`               |
| Low      | Read aloud sent the voice provider the keys, terms and personal details that are hidden from the model. They are now left out, and the voice says "email 1" or "secret 1" in their place.                                                                     | `5fb5b12269`               |
| Low      | Changing the app language while a new bot or a task form was open reloaded the form and dropped what was typed. The text now stays and only the labels change.                                                                                                | `e727022cde`               |
| Low      | Settings fields that save when you leave them lost typed text on Back, Forward, a swipe or the New chat shortcut. The router now leaves the field before any page change, so every way out saves it.                                                          | `18229ac45a`               |
| Low      | Word documents, PDFs and images open in the workspace kept showing the old version when the file changed on disk. They now reload, as text files and spreadsheets do.                                                                                         | `51b09b2d74`               |
| Low      | Read aloud removed the Markdown before it looked for hidden values, so a password with stars or similar signs in it was split and still sent in pieces. Values are now hidden first, then the Markdown is removed.                                            | `7e9887edb0`               |
| Low      | An image that changed on disk was right while open, but opening another file and coming back showed the old picture from the cache. Each opening now loads the file as it is.                                                                                 | `e4ebeebee6`               |
| Low      | Changing the language in another window reloaded the file open in the workspace, which dropped the undo history and could show the text from before the last edit. The editor now stays as it is.                                                             | `e4ebeebee6`               |
| Low      | Sign-in questions, command replies and errors of the coding agents, which run in a separate process, were in English only. The app now hands that process the texts of the chosen language with its work.                                                     | `e4f367940e`               |
| Low      | The right-click menu for copy, paste and undo in the pages and the file editor, and the coding agents' descriptions in Settings, had no Italian text. They now follow the chosen language.                                                                    | `6bc9b736bf`               |
| Low      | Errors from starting, compacting and stopping a chat, renaming it, attaching files, copying to another workspace and choosing folders were in English only. They now follow the chosen language.                                                              | `4730f443bb`               |
| Low      | The message asking to connect an MCP server in Settings stayed in English because the code recognised it by its English words. It now follows the chosen language and still brings up the sign-in request in both languages.                                  | `8eab75e28d`               |
| Low      | Three errors from searching and indexing Knowledge, about an unusable search text or invalid embeddings, were in English only. They now follow the chosen language.                                                                                           | `8eab75e28d`               |
| Low      | The browser's menu for choosing a saved login said "saved for" in English with Italian chosen. It now uses the same translated words as the sign-in approval.                                                                                                 | `8eab75e28d`               |
| Low      | When Codex gave no reason, its approval cards showed an English stand-in, and questions from coding agents carried an English heading for screen readers. Both now follow the chosen language.                                                                | `8eab75e28d`               |
| Low      | Two Italian texts on the Coding settings page sent people to a page called "Fornitori", which is named "Provider" in the app. They now give the right name.                                                                                                   | `8eab75e28d`               |
