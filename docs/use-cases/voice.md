# Voice use cases

Select the **Transcription** and **Speech synthesis** models in **Settings → Chat** and the realtime model in **Settings → Voice**. Check microphone permission in **Settings → General → Microphone**. The three selections are independent. See [voice behavior](../ui/HOME.md#voice-input-and-playback).

## Dictate into the composer

1. Select a supported **Transcription** model and choose **Dictate** in the composer.
2. Say: “Kucedr voice test, blue river, seven stones.” Choose **Confirm dictation**, or stay silent for about 2.5 seconds.

**Pass:** The recognized words appear in the composer, ready for editing before Send. Start a second dictation, choose **Cancel dictation**, and confirm that its speech is discarded.

## Hold a realtime voice conversation

1. Select a supported realtime model from OpenAI, xAI, Google, or Deepgram and choose **Voice** in the composer.
2. Say: “What are two ways to remember a short shopping list?” Follow with “Repeat the second way.”
3. Choose **End**.

**Pass:** The assistant transcript appears in the same chat, audio plays, the follow-up uses the prior answer, and capture stops when the panel ends. Your own words appear only when the realtime model returns them: GPT Live 1, Gemini Live, and Deepgram do, while GPT Realtime 2.1 and Grok Voice do not.

## Read an answer aloud

1. Select a supported **Speech synthesis** model and ask for a one-sentence answer in chat.
2. Use **Read message aloud** on the assistant response.

**Pass:** Playback starts and reads the answer. If synthesis fails, the action turns red and its tooltip shows the error; record the selected voice model and message length.
