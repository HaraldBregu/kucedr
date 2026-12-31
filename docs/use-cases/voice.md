# Voice use cases

Select the **Transcription** and **Speech synthesis** models in **Settings › Chat** and the realtime model in **Settings › Voice**. Check microphone permission in **Settings › Permissions**. The three selections are independent. See [voice in Home](../ui/HOME.md) for the controls and [Media](../MEDIA.md) for the models and limits.

## Dictate into the prompt

1. Select a supported **Transcription** model and choose **Dictate** in the prompt, or press `Cmd+Shift+D` on macOS or `Ctrl+Shift+D` elsewhere.
2. Say: “Kucedr voice test, blue river, seven stones.” Choose **Confirm dictation**.

**Pass:** The recognized words appear in the prompt, ready for editing before Send. A streaming model writes them while you speak; a model that only takes recordings shows **Recording** and writes them after you confirm. Start a second dictation, choose **Cancel dictation** or press Escape, and confirm that its speech is discarded. Without a transcription model the button is off and says **Choose a speech-to-text provider and model in Settings.** It is also off while a reply runs.

## Let dictation end by itself

1. Start a dictation, say a short sentence, and then stay silent.
2. Start another dictation and say nothing.

**Pass:** After about 2.5 seconds of silence the first dictation confirms itself, and its words stay in the prompt. The second one cancels itself after 10 seconds without speech, and the prompt is unchanged.

## Dictate into a terminal

1. Type `/` in the prompt and choose **Terminal** under **Apps**.
2. Choose **Dictate** at the bottom right corner of the terminal pane, or press `Cmd+Shift+M` on macOS or `Ctrl+Shift+M` elsewhere. With several panes the button shows on the pane under the pointer.
3. Say “echo Kucedr terminal test” and choose **Stop**.

**Pass:** While it listens the button reads **Stop** and the box beside it shows the elapsed time. The words are put where you type in the terminal, followed by a space. No Enter is sent, so nothing runs until you press it. **Cancel dictation** drops what was said, and a pause ends the dictation as it does in the prompt.

## Hold a realtime voice conversation

1. Select a supported realtime model in **Settings › Voice** and choose **Voice** in the prompt.
2. Say: “What are two ways to remember a short shopping list?” Follow with “Repeat the second way.”
3. Choose **Disable microphone**, say something, and choose **Enable microphone**.
4. Choose **End**.

**Pass:** A bar takes the place of the prompt and shows the state, such as **Listening**, **Thinking…**, and **Speaking**, with the elapsed time. The assistant's words appear as text in the chat while the audio plays, and the second answer uses the first. Your own words appear when the realtime model returns a transcript of them. With the microphone disabled the bar reads **Microphone off**. Capture stops when the bar closes. The conversation is saved as a session of its own, listed under **Settings › Voice › Voice history** (`/settings/voice/history`). Without a realtime model the bar offers **Open voice settings**.

## Continue a voice call as text

1. Start a voice conversation as above and exchange at least one question and answer.
2. Choose **Continue as text**.
3. Type a question that refers to the spoken answer and send it.

**Pass:** The conversation ends, the prompt returns, and a chat opens that holds the words of the call. The typed question is answered with the spoken turns as context. That chat is listed in the sidebar like any other chat and no longer counts as voice history. It holds the call only, not the earlier messages of the chat in which the call was started. **Continue as text** shows only while the conversation is active.

## Read an answer aloud

1. Select a supported **Speech synthesis** model and ask for a one-sentence answer in chat.
2. Use **Read message aloud** on the assistant response.

**Pass:** Playback starts and reads the answer. The action is off while the audio is prepared and played, and there is no stop control. Of a long answer only the first 4,096 characters are read. If synthesis fails, the action turns red and its tooltip shows the error; record the selected voice model and message length.
