# Trying a bot out

Check that a new or changed bot does its job before the user relies on it. A try-out costs tokens and the bot really acts: it may write files, browse or run commands. Tell the user what it will do, and run it only when they agree.

## Before sending

1. Pick one of the user's real example requests (step 2 of the workflow). For a bot with background tasks, also take the text of one task.
2. Write down, before sending, two to four checks that can be proven true or false from the reply: "saves a file in digests/", "at most six items", "each item has a link", "does not log in anywhere". Write them first so the reply cannot bend them.

## Sending

Run `bot` action `send` with `name` and `text`. The bot sees nothing of this chat and cannot ask the user anything, so `text` must carry everything it needs: the request, where the input is, and what the user would otherwise answer.

The call returns at once. You are told in this chat when the bot finishes, fails or has a question: do not poll. `bot` action `status` shows where it is. A bot waiting on a question gets your answer through `send` with the job's `session`.

To try the bot on a coding agent, add `harness`, such as `{ "id": "claude" }`: it does the task in a new chat on that agent, which may stop for a permission. A permission is always the user's to give: put it to them, and after they reply run `bot` action `answer` with the bot's name, the `session` and `allow`.

To try a background task, run `bot` action `run` with the bot's name and the task's `id` from `show`: it runs as it will by itself, in a chat of its own, with nobody to explain the text. You are told how it ended; `read` with its `session` shows the steps.

## Judging

For each check, decide pass or fail, with the line, value or file that proves it; no evidence is a fail. Read files the bot says it saved with `read`. Note also any step it wasted and anything wrong that no check caught.

## Fixing

| What went wrong | Change |
|---|---|
| Did the job differently each time, or skipped steps | Make the steps in `description` numbered and exact. |
| Missed a fact about the user's setup | Add it under Gotchas in `description`. |
| Could not use a tool it needed | Add it to `tools`. |
| Used a tool it should not | Take it out of `tools`, or add it to `toolsAsk` when the user wants to approve each use. |
| Answer in the wrong shape | Add a template under What you hand back. |
| A task stalled or guessed | Say in the task text what to do when something is missing. |

Change the bot with `update`, check it with `show`, and send the same request again. Stop when every check passes, or after two rounds without progress, and tell the user what still fails.
