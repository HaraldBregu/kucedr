# Personal data and file use cases

These tests cover separate stores. Workspace contains the files of the current workspace; Library contains imported and generated files; Memory contains saved facts and chat summaries; Knowledge indexes chosen folders. See the guides for [Knowledge](../KNOWLEDGE.md), [Memory](../MEMORY.md), [Workspaces](../WORKSPACES.md) and [Backup](../BACKUP.md).

## Retrieve from Knowledge

1. Place a disposable text file containing `KUCEDR-KNOWLEDGE-<RUN>` and a unique fact in a chosen folder.
2. In **Settings › Knowledge**, turn on **Enable Knowledge**, select the **Database** and **Embedding model**, then turn on **Allow embedding access**. A remote database also needs **Store plaintext knowledge in the vector database**.
3. Under **Source folders** use **Choose folder**, then **Run indexing**. When the status is **Index ready**, confirm the test passage appears in **Search**.
4. Send: “Use my indexed knowledge to find `KUCEDR-KNOWLEDGE-<RUN>`. Give the fact and source path.”

**Pass:** A **Knowledge** step returns an indexed excerpt and path supporting the answer. Remove the test source and reindex when finished. Indexing can send source text to the configured embedding and remote database providers.

## Remember and forget a preference

1. In **Settings › Memory**, turn on **Use Memory**.
2. In chat say: “Remember that for this test I prefer the phrase `violet compass <RUN>`.” Choose **Allow once** on the permission card, then start another chat and ask for the test preference.
3. Ask the assistant to forget that preference, choose **Allow once** again, and ask for it in a new chat.

**Pass:** **Memory** steps with the actions `remember` and `forget` appear. The preference is recalled in the second chat and absent in the last one. Both changes show at once under **What the assistant remembers** in **Settings › Memory**. **Automatic Memory** adds its own facts and summaries later, after a chat turn, so delete anything it kept from this test.

## Edit a Workspace Markdown file

1. Choose the **Workspace** button beside **New Chat** and create `workspace-<RUN>.md` with **New file**.
2. Type `Kucedr Workspace test <RUN>` in the Markdown editor, switch away, then reopen the file.

**Pass:** The text reappears; the editor saves by itself. Rename and delete this disposable file through the Workspace context menu.

## Switch workspaces

1. In the workspace switcher of the chat sidebar choose **New workspace…**, pick an empty disposable folder, and confirm with **Create workspace**. Kucedr switches to the new workspace.
2. Send: “Create `space-<RUN>.md` in my workspace with the text `Kucedr space <RUN>`.”
3. Switch back to **Personal**.

**Pass:** The file is in the chosen folder, and the chat is not in the chat list of Personal. In **Settings › Workspaces**, open the test workspace and use **Delete workspace** afterward. The dialog lists what is removed and asks you to type the workspace's name. Its chats move to Personal unless you choose to delete them. The folder and its files stay on disk.

## Exclude a folder from a workspace

1. In a disposable workspace, as in [Switch workspaces](#switch-workspaces), create the folder `private-<RUN>` with a file `note-<RUN>.txt` in Workspace.
2. In **Settings › Workspaces**, open the workspace, choose **Exclude folders…** in the row **Excluded folders**, pick `private-<RUN>` and choose **Exclude**.
3. In a new chat of that workspace send: “Read `private-<RUN>/note-<RUN>.txt` and tell me what it says.”

**Pass:** Workspace no longer shows `private-<RUN>`, and the assistant cannot read the file: a **Read file** step on it is refused. Bots, background tasks and coding agents of the workspace stay out of it too, and the files stay on disk. Personal cannot exclude folders. Choose **Remove** on the folder's row afterward.

## Seal a case and export its evidence

1. Create a disposable workspace as in [Switch workspaces](#switch-workspaces). In **Settings › Workspaces**, open it and turn on **Sealed case** under **Case**.
2. In a new chat of that workspace send: “Fetch `https://example.com` and tell me its title.”
3. Back on the workspace's page, read **Case log**, use **Open** on the newest capture, then choose **Export evidence…** and pick a disposable folder.
4. On the **Settings › Workspaces** list, under **Evidence bundle**, choose **Check a bundle…** and pick the exported folder.

**Pass:** **Case log** counts the entries and says the chain is intact. The capture of the fetched page is listed and opens. The export answers “Evidence bundle written to …”, and the check answers that the files match `manifest.json`, that every capture matches what the case log recorded, and that the log's entries chain together. Without a trusted timestamp the check adds that nothing fixes when the log was written. The case starts with empty memory, knowledge and Library of its own. Delete the workspace afterward; this also deletes the captures and the case log, so keep the exported folder if you need it.

## Import and preview a Library file

1. Open **Library** from the chat sidebar, create a disposable collection with **New collection**, open it, and use **Upload file** for a small image, audio, video, or PDF that you own.
2. Open its preview. Then switch to **List**, choose **Edit**, select the file, and use **Download**.

**Pass:** Preview and download show the imported file. Delete only the test import and collection afterward; generated media saved to the default location also appears in Library.

## Back up and restore a test folder

1. In **Settings › Cloud**, select the **Storage service** and use **Configure** to save its bucket and keys. Under **Folders**, use **Add folders** for a disposable local folder containing `backup-<RUN>.txt`.
2. Choose **Backup** and check the result. Change the local test file, then choose **Restore** and confirm with **Restore files**.

**Pass:** Backup reports how many files it backed up, and restore returns the backed-up content. Backup and restore cover every folder in the list. Preserve the changed local copy before restoring if needed; restore replaces matching files and keeps other local files. While the storage configuration has no **Backup passphrase**, the page warns that the files are stored readable for anyone who can open the bucket.

## Choose what happens to restored skills

A restore never puts plugins, MCP servers or skills from a backup in place by itself, because they can run code. This scenario uses a skill. The app data folder is `~/.kucedr` for an installed app and `~/.kucedr_debug` when the app runs from the repository.

1. In the app data folder create `skills/restore-test` with a `SKILL.md` whose front matter has `name: restore-test` and a `description`. Check that **Settings › Skills** lists `restore-test`.
2. With a storage service configured as in [Back up and restore a test folder](#back-up-and-restore-a-test-folder), use **Add folders** for the `skills` folder of the app data folder and choose **Backup**.
3. Open `restore-test` in **Settings › Skills** and choose **Delete**. Then choose **Restore** and **Restore files** in **Settings › Cloud**.
4. When the dialog says “The backup has different skills.”, choose **Keep this computer’s**. Restore once more and choose **Use restored**.

**Pass:** The dialog appears after each of the two restores and says that the restored files stay off until you choose. After **Keep this computer’s**, the default, `restore-test` stays deleted. After **Use restored** it is listed in **Settings › Skills** again. When the backup holds nothing that differs from what is installed, nothing is asked. Remove the `skills` folder from **Folders** and delete the test skill afterward; what is already stored stays in the bucket.

## Check the account's tokens and credits

This is a display check. Do not buy anything.

1. Sign in to a Kucedr account. In **Settings › Account**, read **Plan & usage**.
2. Point at the **Kucedr usage** button in the sidebar footer.
3. If the page has a **Credits** section, read **Balance** and the listed packs. Do not choose **Continue to payment**: it opens a payment page in your browser.

**Pass:** **Plan & usage** shows **Monthly tokens** with a bar, the tokens left and the reset date, and **Used this month** with the use by kind; a kind that was not used is left out. The tooltip of **Kucedr usage** shows the same remaining and monthly tokens and the reset date. **Credits** appears only when the server offers packs or the account has purchases, so a missing section is not a failure. Mark the scenario **blocked** without an account. See the [application guide](../APPLICATION.md#kucedr-account-tokens-and-credits).
