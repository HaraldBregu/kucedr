# Personal data and file use cases

These tests cover separate stores. Workspace contains the files of the current workspace; Library contains imported and generated files; Memory contains saved facts and chat summaries; Knowledge indexes chosen folders. See the [application guide](../APPLICATION.md#personalization-and-memory).

## Retrieve from Knowledge

1. Place a disposable text file containing `KUCEDR-KNOWLEDGE-<RUN>` and a unique fact in a chosen folder.
2. In **Settings → Knowledge**, turn on **Enable Knowledge**, select the **Database** and **Embedding model**, then turn on **Allow embedding access**. A remote database also needs **Store plaintext knowledge in the vector database**.
3. Under **Source folders** use **Choose folder**, then **Run indexing**. When the status is **Index ready**, confirm the test passage appears in **Search**.
4. Send: “Use my indexed knowledge to find `KUCEDR-KNOWLEDGE-<RUN>`. Give the fact and source path.”

**Pass:** A **Knowledge** step returns an indexed excerpt and path supporting the answer. Remove the test source and reindex when finished. Indexing can send source text to the configured embedding and remote database providers.

## Remember and forget a preference

1. In **Settings → Memory**, turn on **Use Memory**.
2. In chat say: “Remember that for this test I prefer the phrase `violet compass <RUN>`.” Choose **Allow once** on the permission card, then start another chat and ask for the test preference.
3. Ask the assistant to forget that preference, choose **Allow once** again, and ask for it in a new chat.

**Pass:** **Memory** steps with the actions `remember` and `forget` appear. The preference is recalled in the second chat and absent in the last one. Both changes show at once under **What the assistant remembers** in **Settings → Memory**. **Automatic Memory** adds its own facts and summaries later, after a chat turn, so delete anything it kept from this test.

## Edit a Workspace Markdown file

1. Choose the **Workspace** button beside **New Chat** and create `workspace-<RUN>.md` with **New file**.
2. Type `Kucedr Workspace test <RUN>` in the Markdown editor, switch away, then reopen the file.

**Pass:** The text reappears; the editor saves by itself. Rename and delete this disposable file through the Workspace context menu.

## Switch workspaces

1. In the workspace switcher of the chat sidebar choose **New workspace…** and pick an empty disposable folder. Kucedr switches to the new workspace.
2. Send: “Create `space-<RUN>.md` in my workspace with the text `Kucedr space <RUN>`.”
3. Switch back to **Personal**.

**Pass:** The file is in the chosen folder, and the chat is not in the chat list of Personal. In **Settings → Workspaces**, open the test workspace and use **Delete workspace** afterward, which asks you to type its name. The folder and its files stay on disk.

## Import and preview a Library file

1. Open **Library** from the chat sidebar, create a disposable collection with **New collection**, open it, and use **Upload file** for a small image, audio, video, or PDF that you own.
2. Open its preview. Then switch to **List**, choose **Edit**, select the file, and use **Download**.

**Pass:** Preview and download show the imported file. Delete only the test import and collection afterward; generated media saved to the default location also appears in Library.

## Back up and restore a test folder

1. In **Settings → Cloud**, select the **Storage service** and use **Configure** to save its bucket and keys. Under **Folders**, add a disposable local folder containing `backup-<RUN>.txt`.
2. Choose **Backup** and check the result. Change the local test file, then choose **Restore** and confirm with **Restore files**.

**Pass:** Backup reports how many files it backed up, and restore returns the backed-up content. Backup and restore cover every folder in the list. Preserve the changed local copy before restoring if needed; restore replaces matching files and keeps other local files.
