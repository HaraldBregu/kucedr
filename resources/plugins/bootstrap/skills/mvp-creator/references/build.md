# Creating the team and running the build

Sections: Step 7: Create the bots · Step 8: Run the build · Step 9: Hand over · Gotchas

Steps 7-9 of the skill, after the user approved the brief.

## Step 7: Create the bots

1. Make the project folder and the folders the bots write to with `bash`: `mkdir -p mvp/<name>/research mvp/<name>/tests ...`. A bot's `folder` and a `files` trigger must exist before the bot is made.
2. Load the bot-creator skill with `skill` action `load`, and follow its steps 8 and 9: every new bot in one `bot` action `create` call, changes to existing bots in one `update`. Leave out an `event` task that waits for a bot made in the same call, and add it right after with `bot` action `task`, or with one `update` when there are several.
3. Check each bot with `bot` action `show` against the brief.

## Step 8: Run the build

Hand out the tasks in the brief's order, one at a time unless two do not depend on each other:

1. Send the task with `bot` action `send`. The text carries the brief's path, the task, its output, its check, and "End your reply with what you made and where". The bot sees nothing of this chat. For a task that writes code, add `harness` with the coding agent of the brief and `toolMode` `coding`, or `auto` only when the user asked for that; leave it out for every other task.
2. Do not poll: you are told in this chat when the bot finishes, fails or asks something. A question you can answer from the brief, answer with `send` and the job's `session`; anything else goes to the user.
3. A coding agent may stop for a permission. That is always the user's to give: put it to them, and after they reply run `bot` action `answer` with `allow`.
4. Check the result against the task's check: read its files with `read`, or the checking bot's report. When it fails, send the bot the failure and the check with the job's `session` and no `harness`: the chat stays on what it started on. After two failed rounds, stop and tell the user what fails.
5. Tick the task off in `BRIEF.md` with `edit`, and tell the user in two lines what is done and who works next.

When the user changes a requirement, update `BRIEF.md` first, say which tasks change, and go on only after they agree.

## Step 9: Hand over

When every task is done, have the checking bot run the brief's "Done when" check end to end. Then tell the user: where the MVP lives and how to use or run it, the tasks still theirs, what works, what is in "Later", the team and what each bot can do for them next (in the Bots sidebar), and the assumptions still open. Unload bot-creator and the mvp-creator skill with `skill` action `unload`.

## Gotchas

- Every bot knows the others from their descriptions, and one with `bot` in its `tools` can send them work with `bot_send`. You still hand out the brief's tasks, so the user can follow the build; say in a description when a bot may go to another by itself, such as the tester to the developer with a failed check, and when it must not.
- To see how a bot got to its result, or why it failed, read its chat with `bot` action `read` and the job's `session`.
- An `event` task fires on every piece of work its bot ends, chats included. The tester's task says what to do when the developer's reply names no changed files: nothing.
- Event chains never come back around: the tester's report cannot start the developer again. You send the fix, or the tester does with `bot_send` when its description says so.
- A bot never hands work back up the line that reached it: a helper answers in its reply or asks with `caller`.
- Installs and scaffolders need the network and write outside the project: a coding agent asks for them as a permission, which goes to the user.
