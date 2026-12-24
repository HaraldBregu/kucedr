# Device use cases

Open the pages under **Settings → General → Microphone, camera and screen**. Test with your own camera, microphone, and a window containing only disposable content. Operating-system permission may require reopening the app; see [media permissions](../FEATURES.md#media-permissions-and-tests).

## Allow what the system asks for

1. Open **Settings → Permissions** and choose **Allow** next to an entry under System permissions. On Linux, read the Command sandbox card instead.
2. Answer the question of the operating system.

**Pass:** On a Mac the questions for Microphone, Camera and Local Network give Kucedr's reason, and Microphone and Camera then show **Allowed**, also after a restart. Screen Recording does so once you allowed it in System Settings and chose **Reopen Kucedr**. After a refusal the button opens the system's settings. Notifications and Local Network have no state that Kucedr can read, so check those two in System Settings. Windows asks nothing: an entry its settings block shows **Blocked**, with a button that opens them.

## Record and play microphone audio

1. Open **Settings → General → Microphone**, grant permission if asked, and choose **Start test**.
2. Say `Kucedr microphone <RUN>`, choose **Stop**, and play the **Recorded sample**.

**Pass:** The recording plays back with the spoken marker. This device test is separate from provider-backed speech transcription.

## Preview and record the camera

1. Open **Settings → General → Camera**, grant permission if asked, and choose **Start test**. The preview starts with the test.
2. After a few seconds choose **Stop** and play the **Recorded sample**.

**Pass:** The preview shows the camera image and the recorded clip plays. Stop capture before leaving the page.

## Capture a test window

1. Open **Settings → General → Screen**, choose **Start test**, and select a window with non-sensitive test content in the picker. The installed app on macOS 15 or later shows the system picker; otherwise Kucedr lists the displays and windows in a dialog.
2. After a few seconds choose **Stop** and play the **Recorded sample**.

**Pass:** Playback shows the selected window. If macOS Screen Recording permission was newly granted, fully quit and relaunch the same installed app before retrying.

## Record the app through chat

1. In a new chat, say: “Start a screen recording of the Kucedr application and report the recording ID.” Choose **Allow once** on the permission card.
2. After a harmless on-screen action, say: “Stop recording `<RECORDING_ID>`, wait for its status, and report the WebM path.”

**Pass:** **Application** steps with the actions `record_start`, `record_stop`, and `record_status` appear in tool activity; final status is `completed` and the reported WebM file plays. A request that names no target opens a source picker first.
