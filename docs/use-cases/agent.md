# Agent work and automation use cases

Use disposable data. File writes and commands can request permission outside the current workspace; see [Permissions](../PERMISSIONS.md). The guides for [Background tasks](../TASKS.md), [Bots](../BOTS.md) and [Coding agents](../CODING.md) describe the features these scenarios exercise.

## Write and read a workspace file

1. Send: “Create `test-<RUN>.md` in my workspace with the text `Kucedr file test <RUN>`, then read it back and report its path.”

**Pass:** **Write file** and **Read file** steps appear in activity, the content matches, and the file is visible in Workspace. Delete the file afterward.

## Run a harmless command

1. Send: “Run a command that prints the current working directory and the word `KUCEDR-<RUN>`. Do not install packages or modify files.”

**Pass:** An **Execute command** step contains the expected output. A failed command shows its exit status. If the sandbox or permission policy denies it, record that as a permission result rather than a model response pass.

## Approve and run a task the assistant set

1. Send: “Create a scheduled task named `Kucedr task <RUN>` that asks for a one-line greeting every day at 09:00 in my local time zone. Show the cron expression and prompt before saving.”
2. Open the task under **Background tasks** in the chat sidebar. Its page says **Needs your approval**. Check its settings and choose **Approve**.
3. Choose the round **Run now** button, wait for the run to end, then open **Reports** in **Settings › Background tasks**.

**Pass:** The task appears with its prompt and schedule. Until you approve it, it does not start and **Run now** is disabled. After the approval its run appears in **Reports** as **Run by hand** with the greeting. Tasks use the chat model until you choose another under **LLM Model** in **Settings › Background tasks** or in the task itself. Delete the disposable task with **Delete** on its page, which asks you to type its name. Background runs cannot pause for interactive tool approval.

## Start a task when files change

1. Choose the **Workspace** button beside **New Chat** and create the folder `inbox-<RUN>` with **New folder**.
2. Choose **New task**, the plus button of **Background tasks** in the chat sidebar. Type `Kucedr files <RUN>` under **Name** and “Reply with the names of the changed files.” under **What to do**. Under **Starts** choose **Files**, type `inbox-<RUN>` under **Folder**, and choose **Save**.
3. Put a file into `inbox-<RUN>`, with **New file** in Workspace or with the system's file manager, then leave the folder alone.

**Pass:** The task starts by itself once the folder has been quiet for 30 seconds, and **Reports** lists the run as **Files changed** with the name of the new file. The task is told the names only, never the content. A task you save yourself needs no approval. It starts at most every 5 minutes, and only while Kucedr is open. The **New task** dialog fills in **Ceilings** of 200000 tokens per run and 5 USD per month; with a model that reports no cost, the task waits after its first run and shows **Cost unknown** until you clear **Cost ceiling per month (USD)**. Delete the task and the folder afterward.

## Start a task when a web page changes

1. Have a public page, feed or JSON address whose text you can change, such as a file on a site you own. A page behind a sign-in or built by JavaScript is not seen.
2. Choose **New task**. Type `Kucedr page <RUN>` under **Name** and “Report the added lines in one sentence.” under **What to do**. Under **Starts** choose **Web page**, enter the address under **Address**, set **Check every** to **5 minutes**, and choose **Save**.
3. Wait a minute, add a line with `KUCEDR-<RUN>` to the text behind the address, and wait for the next check.

**Pass:** Nothing runs after the first check, which only keeps a copy. The first check after the change starts the task, and **Reports** lists the run as **Web page changed** with the added line. The address is checked only while Kucedr is open, and not at all in a workspace that connects through Tor, a proxy or a VPN. Delete the task afterward.

## Review proposed changes

1. Create a disposable folder outside your workspaces with a file `note.txt` that contains `before <RUN>`.
2. Choose **New task**. Under **What to do** write “Replace the text of `note.txt` with `after <RUN>` and create `new-<RUN>.txt` with the same text.” In the **Folder** row choose the button that reads **Workspace** and pick the disposable folder. Turn on **Propose changes**. Under **Allowed tools** pick **Read file**, **Write file** and **Edit file**, and choose **Save**.
3. Open the task and choose **Run now**. When the run ends, check that the folder is unchanged.
4. Open **Reports** in **Settings › Background tasks**. Under **Proposed changes** use **Show changes** on each file, then choose **Accept**.

**Pass:** The report lists `note.txt` as **Changed** and `new-<RUN>.txt` as **New**. The folder stays as it was until you choose **Accept**; afterward both files are in it, and the report says how many files were copied back. **Discard** leaves the folder untouched instead. Deleted files are never proposed. A tool set to **Ask** or **Deny** under **Tools** in **Settings › Background tasks** stays off in a task, so record that setting when the run changes nothing. Delete the task and the folder afterward.

## Create a bot

1. In the chat sidebar choose **New bot**. Type `Kucedr bot <RUN>` under **Name**, write “End every reply with `KUCEDR-<RUN>`.” under **What it does**, and choose **Create**.
2. In the chat that opens, send: “Say hello in one sentence.”

**Pass:** The bot has its own row in the sidebar, and its reply ends with the marker. Right-click the row and choose **Delete bot** afterward; the dialog asks you to type the bot's name, and its chats move to the main chat list.

## Hand work to a bot from the main chat

1. Have a bot in the current workspace, such as the one from [Create a bot](#create-a-bot).
2. In a main chat send: “Ask <BOT NAME> to say hello in one sentence, then tell me its answer.”

**Pass:** A **Bot** step appears, and the assistant does not wait for the bot to finish. When the bot has finished, the assistant is told in the same chat and reports the answer, which ends with the bot's marker. The work runs in a chat of its own under the bot's **Chats**. The bot sees only the text it was sent, nothing else of the main chat.

## Chat with a bot on a coding agent

1. In **Settings › Coding**, sign in to one coding agent, such as Codex, and wait for **Signed in**.
2. Open a bot. In the bot sidebar choose **New Chat**, the plus button above its chats, and pick that agent under **Harness**.
3. Send: “Reply with `KUCEDR-<RUN>` and the path of the folder you work in. Change nothing.”

**Pass:** The coding agent answers with the marker and a path: the bot's folder, or the workspace files when the bot has none. Under the prompt the agent's switches appear, **Auto** among them. **Auto** starts as the agent's **Full access** setting in **Settings › Coding**; while it is off, the agent asks before it changes files or runs commands. With no coding agent signed in, the plus button offers no choice and starts a chat on the bot's model. Mark the scenario **blocked** when you have no account for any coding agent.

## Answer a main chat with a coding agent

1. Sign in to a coding agent in **Settings › Coding**, as in the scenario before.
2. In a new main chat, open the model list under the prompt and pick **Default** of that agent under **Harness**.
3. Send: “Reply with `KUCEDR-<RUN>` and the path of the folder you work in. Change nothing.”

**Pass:** The model button shows the agent's name with **Default**, and the agent answers with the marker and the path of the workspace files. New main chats start on the same agent until you pick a model again. A main chat shows no switches under the prompt: the agent asks or acts as **Full access** in **Settings › Coding** says. In a sealed case, an anonymous chat and a chat from a chat app the list offers no coding agent. Pick a model again afterward.

## Open a terminal as a bot

1. Open a bot. In the bot sidebar choose **Start terminal** above its chats and pick **Terminal**.
2. In the terminal that opens, run `echo KUCEDR-<RUN>` and `pwd`.

**Pass:** A new chat with a terminal opens, and its row under **Chats** is marked **Terminal**. The commands print the marker and the bot's folder, or the workspace files when the bot has none. The same menu lists the installed coding agent programs under **Harness**, or **No coding agent is installed**. A terminal chat is not written in from the prompt. Delete the chat through its row menu afterward.

## Leave a note on the white board

1. Have a bot in the current workspace, such as the one from [Create a bot](#create-a-bot).
2. In a main chat send: “Write this note on the white board: `@<BOT NAME> answer with the single word KUCEDR-<RUN>`.”
3. Open **Settings › Agent white board** and watch the note for about a minute.

**Pass:** A **Write on board** step appears in the chat. The board lists the note as written by **Main assistant**, with a row `@<BOT NAME>` whose state moves from **Waiting** to **Deciding**, and then to **Working** and **Done** with the start of the bot's report, or to **Skipped** with the reason when the bot decides the note is not for it. Nothing comes back to the chat that wrote the note. The row **Agent white board** in the bots window shows the same list. Remove the note with **Delete note** afterward.

## Create a branch from the chat

1. Make a disposable git repository with at least one commit, and create a workspace on its folder as in [Switch workspaces](data.md#switch-workspaces).
2. In a chat of that workspace, choose the button with the branch name under the prompt, beside the folder button.
3. Choose **New branch…**, type `kucedr-<RUN>`, and choose **Create branch "kucedr-<RUN>" and switch**.

**Pass:** The popover shows the repository's name, the branch, the last commit and **No changes** for a clean checkout. After step 3 the button shows `kucedr-<RUN>`, and `git branch` in the folder confirms it. A chat whose folder lies in no git repository has no such button. Switch back under **Switch to a branch**. The popover has no control that deletes a branch, so delete the test branch with git.
