# Conversation use cases

These tests use Home (`/home`). The [Home reference](../ui/HOME.md) describes the controls and current limits, [Agent](../AGENT.md) describes runs and follow-ups, and [Permissions](../PERMISSIONS.md) describes the approval card.

## Stream and continue a conversation

1. Start a new chat with a chat model selected.
2. Send: “Give me three practical ways to organize a small home office. Number them.”
3. After it finishes, send: “Expand the second idea into a five-step checklist.”

**Pass:** Text streams into the first response; the second answer uses the earlier list, and both turns reappear after switching away and back to the session.

## Queue a follow-up while a reply runs

1. Send a request that takes a while, such as: “Write a 600-word story about a lighthouse keeper.”
2. While the reply runs, type “Also give the story a title.” and press Enter. The prompt's placeholder reads **Send follow-up**.
3. Queue a second text, then remove it with **Remove follow-up**.
4. In another chat, queue a follow-up and choose **Stop generation** before the reply ends.

**Pass:** Each queued text waits as a badge under **Queued follow-ups**, and the removed one is never sent. The kept one enters the chat as a user message and is answered: with the label **Follow-up** when the running reply took it between two steps, or as a new message once the reply ended. After **Stop generation** the queued text is back in the prompt. A follow-up is text only: adding a file while a reply runs shows **Wait for the reply to finish to send files.**

## Stop, regenerate, and edit

1. Ask for a long answer and choose **Stop generation** while it streams.
2. Send two short questions, one after the other, and wait for both answers.
3. Choose **Regenerate** on the last reply, then on the reply before it.
4. Choose **Edit message** on your first short question, change the text, and choose **Submit edit**.

**Pass:** The stopped reply shows **Cancelled.** and receives no further text. **Regenerate** on the last reply answers the same message again at once. On the earlier reply it first asks **Regenerate response?**, and after you agree everything after that message is gone. **Submit edit** sends the changed message and drops the turns after it; **Cancel edit** changes nothing. **Edit message** is off while a reply runs.

## Reply to an answer and read its figures

1. When an answer has finished, choose **Reply** under it and send: “Say that again in one sentence.”
2. Choose **Performance** under the new answer.

**Pass:** Before you send, a box over the prompt reads **Replying to Kucedr** and quotes the answer; **Cancel reply** removes it. The sent message starts with a quote of the first line of that answer, cut at 80 characters, and the new answer refers to it. **Performance** shows once the answer has ended and lists the model, **Time to first token**, **Total time**, **Model turns**, the token counts and **Cost (USD)** with its **Cost source** (**Local model** or **Unknown** when no price applies), then a **Timeline** of the steps.

## Rename and restore a session

1. Rename that session from its sidebar context menu to `Kucedr chat test <RUN>`. A title takes at most 120 characters.
2. Create another chat, then return to the renamed one.

**Pass:** The custom title and the conversation turns persist. **Clear history** and **Compact conversation** ask for confirmation. **Delete** and **Archive** do not ask and offer **Undo** for six seconds. An archived chat leaves the sidebar and is listed under **Archived** in **Settings › Chat › Chat history** (`/settings/agent/chathistory`), where **Unarchive** brings it back. Test these four only on a disposable session.

## Pin, group, and export a chat

1. Open the context menu of a disposable chat in the sidebar and choose **Pin**.
2. Choose **Move to new category**, type a name over **New category**, and press Enter.
3. Choose **Export as Markdown** and save the file.

**Pass:** The pinned chat moves under **Pinned**, and **Unpin** puts it back. The chat then appears under the new category, and **Remove from category** returns it to **Chat history**. The exported file holds the turns under **You** and **Assistant**. The export entries are off while the chat runs.

## Attach an image or PDF

1. Use **Add attachment › From computer** to add a non-sensitive image or PDF of less than 5 MB containing a distinctive detail.
2. Send: “Describe the detail in this attachment and say what you used as evidence.”

**Pass:** The submitted attachment appears with the user message and the answer reflects its content. Reopen the session and confirm the attachment is still shown. A file type the chat model does not take is refused before sending, and the button is off for a model that accepts no files (**This model doesn't accept files.**).

## Pick a model, mark a favorite, and set the effort

1. In a main chat, choose **Change model** in the prompt and type part of a model's name in **Search models**.
2. Choose **Add to favorites** on one model, clear the search, and pick that model.
3. Move the **Effort** slider when the model has one.
4. Start a new chat, then reopen an older chat that used another model.

**Pass:** The search narrows the list by model name, model ID, or provider name. The starred model is listed under **Favorites** at the top, also after the app restarts, and **Remove from favorites** takes it out again. Favorites are kept on this device. A model without effort levels shows **Effort unavailable for this model**. The new chat starts on the picked model, and the older chat keeps its own.

## Open the chat sidebar and a document

1. In a main chat, in a window at least 1000 pixels wide, send: “Create a small Markdown file named `sidebar-test-<RUN>.md` in the workspace folder with two lines of text, and give me the address `https://example.com` as a link.”
2. Click the file under **Items**, then choose **Close** above it.
3. Click the address under **Links**.
4. Choose **Toggle chat sidebar** twice.

**Pass:** A sidebar appears at the right of the chat, with the file under **Items** and the address under **Links**. The file opens in a second sidebar that shows it in the editor. The address opens in a tab of the app's browser, and the chat sidebar folds away while the browser shows. **Toggle chat sidebar** hides and shows the sidebar, and the choice is kept. In a window narrower than 1000 pixels a **Sources** button with the number of links stands in for the sidebar. Remove the test file afterward.

## Open a website card

1. In a main chat, send: “Name the official websites of three well-known open-source projects and link each one.”
2. Wait for the reply to finish, then click one card under it.

**Pass:** A row of cards under the finished reply shows the linked sites, at most 12, and scrolls sideways. A click opens the site in the app's browser beside the chat. No cards show while the reply streams, and none show in a bot's chat. In a sealed case the previews load only after **Load previews**. In a workspace that connects through Tor, a proxy or a VPN the cards load no preview and show a globe in place of a picture.

## Start an anonymous chat

1. In the **Personal** workspace, start a new chat and turn on **Anonymous mode** at its top right before the first message.
2. Send a short message and wait for the answer.
3. Quit Kucedr and open it again.

**Pass:** The toggle is offered only in an empty chat, and it stays visible in the anonymous one. After the restart the chat is no longer in the chat list.

## Inspect a permission decision

1. Choose a disposable directory outside the current workspace that is not listed under **Locations** in **Settings › Permissions** (`/settings/agent/permissions`).
2. Ask: “Create a small text file in `<TEST_DIRECTORY>` containing `Kucedr permission test <RUN>`.”

**Pass:** An interactive permission card shows **Outside trusted locations** and the requested target under **Location**; **Deny** prevents the write, while **Allow once** permits only that request. A card left unanswered for two minutes expires, and the write does not happen. **Trust this location** also adds the directory to **Locations** as **Trusted**, so remove it there after the test and choose **Save**. **Recent activity** on the same page lists the decision. Check the file system and tool activity for the selected outcome. Remove any file created during the test.
