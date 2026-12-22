# Conversation use cases

These tests use Home. The [Home reference](../ui/HOME.md) describes the controls and current limits.

## Stream and continue a conversation

1. Start a new chat with a chat model selected.
2. Send: “Give me three practical ways to organize a small home office. Number them.”
3. After it finishes, send: “Expand the second idea into a five-step checklist.”

**Pass:** Text streams into the first response; the follow-up uses the earlier list, and both turns reappear after switching away and back to the session.

## Rename and restore a session

1. Rename that session from its sidebar context menu to `Kucedr chat test <RUN>`.
2. Create another chat, then return to the renamed one.

**Pass:** The custom title and both conversation turns persist. **Clear history** and **Compact conversation** ask for confirmation. **Delete** does not ask and offers **Undo** for six seconds. Test these three only on a disposable session.

## Attach an image or PDF

1. Use **Add attachment → From computer** to add a non-sensitive image or PDF containing a distinctive detail.
2. Send: “Describe the detail in this attachment and say what you used as evidence.”

**Pass:** The submitted attachment appears with the user message and the answer reflects its content. Reopen the session and confirm the attachment is still shown. A file type the chat model does not take is refused before sending, and the button is off for a model that accepts no files.

## Inspect a permission decision

1. Choose a disposable directory outside the current workspace that is not listed under **Locations** in **Settings → Permissions**.
2. Ask: “Create a small text file in `<TEST_DIRECTORY>` containing `Kucedr permission test <RUN>`.”

**Pass:** An interactive permission card shows **Outside trusted locations** and the requested target; **Deny** prevents the write, while **Allow once** permits only that request. **Trust this location** also adds the directory to **Locations** as **Trusted**, so remove it there after the test. Check the file system and tool activity for the selected outcome. Remove any file created during the test.
