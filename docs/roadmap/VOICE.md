# 19. Voice

Part of the [Roadmap](README.md). Status: 19.1 and 19.2 built (checked 2026-11-25); 19.5 built
2026-11-28 and 19.3 and 19.4 built 2026-12-09, none of them run live. States read in code
2026-12-31: 19.1 holds for the voice panel only.

## What exists today

- Realtime voice (`src/main/models/adapters/realtime_voice`) in a panel on the home page
  (`src/renderer/src/pages/home/Voice.tsx`; a window of its own until 2026-12-14), dictation and read-aloud.
- Dictation and the voice panel show mute and elapsed time (19.1); the statement in this list on
  2026-11-19 that they were not shown came from out-of-date docs. 2026-12-31, read in code: dictation
  has no mute button any more.
- Some realtime models return no transcript of what the user said; those that do show it (19.2).
- Voice asks before any tool that changes, runs or sends something ([Security audit](../SECURITY_AUDIT.md)
  #7, built 2026-12-09, see 19.3).

## Standing rule

Voice uses realtime models only: no transcription model inside a voice session, no voice tools that
call another model (image, video, sound, knowledge search), and no other model slots in the voice
profile (`src/shared/agent_tools.ts`). Every feature below keeps that rule.

## Features

| # | Feature | What the user gets | Builds on | Size |
| --- | --- | --- | --- | --- |
| 19.1 | Mute and status | A mute button, connection status and elapsed time in dictation and realtime voice | Built; found already in place on 2026-11-25 except one gap. Dictation (`components/ui/prompt-input.tsx`) already had a mute button, waveform, elapsed time and a status word; it said "Listening" while still connecting, and now says "Connecting…" and "Finishing…" (`pages/home/Page.tsx`). The Voice window (`components/voice-window.tsx`) already had a mute button, End and elapsed time, with the persona animation showing the state; it has no text status by an earlier decision. The dictation label change is checked by typecheck and tests only, not in the running app. The Voice window was replaced on 2026-12-14 by a panel on the home page (`pages/home/Voice.tsx`) with the same controls, which also shows a text status since 2026-12-20. 2026-12-31, read in code: dictation shows its status, a waveform, the elapsed time, **Cancel dictation** and **Confirm dictation**, with no mute button; the voice panel has **Disable microphone**, says **Microphone off** while muted, and shows the elapsed time, **Continue as text** and **End** | S |
| 19.2 | Transcript where available | What the user said appears in the chat for models that return it themselves | Built; found in place on 2026-11-25. Adapters that receive input transcripts (`live.ts`, `bidi.ts`, `agent.ts` in `src/main/models/adapters/realtime_voice`) emit `user_transcript_update` and `user_transcript_final`; the voice manager saves the user turn and sends `user_turn` with the text, which `useRealtimeVoice` adds to the chat as a user message. Not checked live, which needs a provider key | S |
| 19.3 | Approvals by voice | Actions with side effects ask first, by voice or on screen | The approval cards used in chat. On-screen approval already works for every voice tool (2026-11-28 code check: the normal permission check with the Voice window, which shows the card), and since 2026-12-09 the voice profile asks first: a tool call that only reads runs, any other shows the card, unless the user set that tool to Always Allow for voice in Voice → Tools (`permissions/decide.ts`, `permissions/scope.ts`). Built 2026-12-09, not run live (needs a realtime key): the card is also read out, and a spoken yes or no resolves it only through `confirm_action` (`realtime_voice/confirm.ts`, `tool_runtime.ts`), which settles one pending request of the same session for the local reversible `write` scope (`settleSpokenPermission`), once, and a yes only after the user spoke since the card appeared; external, spend, destructive and hard-approval calls, and writes inside the workspace, still need a click: their card stays open while the user speaks, and the assistant says that a button on it must be pressed. The card wins if clicked. The read-out needs the connection to support `say` (OpenAI-compatible Realtime adapters only; Gemini, Nova and agent adapters show the card only, and `confirm_action` tells the model there to point to it). The tool is always listed to the model and refuses when nothing is pending. Unit-tested guard only. The card is on the home page's voice panel since 2026-12-14 | M |
| 19.4 | Hand off to chat | Continue a voice conversation as a text chat, and the reverse | Half there (2026-11-28 code check): chat to voice works, since the sidebar voice button opens voice with the current chat and the model gets its last 64 messages (`realtime_voice/conversation.ts`). Voice to chat does not: a voice conversation is saved in a hidden voice session, left out of the chat list and search. Voice to chat built 2026-12-09, not run in the app: the Voice window has a "Continue as text" action that ends the call, turns the saved voice session into a normal chat (`continueAsText`) and opens it in the window that asked. The chat holds the voice turns only, not the earlier messages of the chat voice was opened from. No sidebar entry yet. The action is on the home page's voice panel since 2026-12-14, and the button that opens voice moved from the sidebar to the prompt input on 2026-12-20. 2026-12-31, read in code: past calls are listed in Settings › Voice › **Voice history**, where they can be deleted but not opened | M |
| 19.5 | Voice controls the browser | Ask by voice to open a site, click, type or read a page, and watch it happen. Added 2026-11-27 | Built 2026-11-28. The voice profile already offered `use_web_browser` to the realtime model, and it ran every action without asking (audit #7). Now in voice a page action (`act` click, type, press, drag, select, fill, evaluate) always waits for a click on the voice window's approval card, the one chat uses (`spokenPageAction` in `runner/run_tool_call.ts`); reading and snapshots do not ask. Since 2026-12-09 opening a page, hover, wait and scroll ask as well (19.3), until Use web browser is set to Always Allow for voice; page actions keep waiting for a click even then. Every voice browser call shows the main window if it is hidden and the app is unlocked (`realtime_voice/browsing.ts`, `runtime.ts`), and its browser pane shows the newest tab, so the page is watched there while the Voice window stays on top. Since 2026-12-14 voice and its approval card are a panel on the home page, in the same window as the browser pane. The rest of 19.3 (other side-effect tools, approval by voice) was built 2026-12-09. Checked by typecheck and the existing tool-call and voice tests only; not run live, which needs a realtime key | M–L |

## Open decisions

- **Memory in voice.** The app adds what memory holds on the chat when a call starts and, with some models, at each turn
  (`realtime_voice/manager.ts`). Recalling more during a voice session would need a tool the realtime model
  calls itself. It is not planned until asked for.
- **19.3** resolves audit #7; recommended on by default. Built so 2026-12-09.
- **Where the browser shows during voice (19.5).** Resolved 2026-11-28: the browser pane in the main
  window, shown when voice uses the browser.
