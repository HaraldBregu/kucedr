# Agent work and automation use cases

Use disposable data. File writes and commands can request permission outside the current workspace. See [permissions and runtime](../FEATURES.md#permissions-and-execution-control).

## Write and read a workspace file

1. Send: “Create `test-<RUN>.md` in my workspace with the text `Kucedr file test <RUN>`, then read it back and report its path.”

**Pass:** **Write file** and **Read file** steps appear in activity, the content matches, and the file is visible in Workspace. Delete the file afterward.

## Run a harmless command

1. Send: “Run a command that prints the current working directory and the word `KUCEDR-<RUN>`. Do not install packages or modify files.”

**Pass:** An **Execute command** step contains the expected output. A failed command shows its exit status. If the sandbox or permission policy denies it, record that as a permission result rather than a model response pass.

## Create and run a scheduled task

1. Send: “Create a scheduled task named `Kucedr task <RUN>` that asks for a one-line greeting every day at 09:00 in my local time zone. Show the cron expression and prompt before saving.”
2. Open the task under **Background tasks** in the sidebar, check its settings and choose **Approve**. Run it with the play button. Then open **Reports**.

**Pass:** The task appears with its prompt and schedule, and its run appears in **Reports** as **Run by hand** with the greeting. A task the assistant saves shows **Needs your approval** and does not run until you approve it. Tasks use the chat model until you choose another under **LLM Model** on the Background tasks page or in the task itself. Delete the disposable task after testing. Background runs cannot pause for interactive tool approval.

## Create a bot

1. In the chat sidebar choose **New bot**. Type `Kucedr bot <RUN>` in the name field at the top, write “End every reply with `KUCEDR-<RUN>`.” in the large text box, and choose **Create**.
2. In the chat that opens, send: “Say hello in one sentence.”

**Pass:** The bot has its own row in the sidebar, and its reply ends with the marker. Right-click the row and choose **Delete bot** afterward; its chats move to the main chat list.
