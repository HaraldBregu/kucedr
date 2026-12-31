# Device use cases

Open the pages under **Settings › General › Microphone, camera and screen**. Test with your own camera, microphone, and a window containing only disposable content. Operating-system permission may require reopening the app; see [Permissions](../PERMISSIONS.md) for what each system asks and [Media](../MEDIA.md) for recordings.

## Allow what the system asks for

1. Open **Settings › Permissions** (`/settings/agent/permissions`) and choose **Allow…** next to an entry under **System permissions**. On Linux the list is absent; read the **Command sandbox** card instead.
2. Answer the question of the operating system.

**Pass:** On a Mac the questions for Microphone, Camera and Local Network give Kucedr's reason (Local Network is listed on macOS 15 and later only), and Microphone and Camera then show **Allowed**, also after a restart. Screen Recording does so once you allowed it in System Settings and chose **Reopen Kucedr**. After a refusal the button reads **Open System Settings** and opens them. Notifications and Local Network have no state that Kucedr can read, so check those two in System Settings. **Files and folders** only opens System Settings. Windows lists Microphone and Camera and asks nothing: an entry its settings block shows **Blocked**, with **Open Windows Settings**.

## Choose the microphone

1. Open **Settings › General › Microphone** (`/settings/general/media/microphone`) and pick a device in the **Microphone** row in place of **System default**.
2. Set **Dictation language** to the language you will speak. It offers **Automatic**, **English** and **Italiano**.
3. Leave Settings, return to the page, and then dictate a sentence in a chat.

**Pass:** The device and the language are still selected after you return, and dictation takes its sound from that device. Restore **System default** and **Automatic** afterward.

## Record and play microphone audio

1. Open **Settings › General › Microphone**, grant permission if asked, and choose **Start test**.
2. Say `Kucedr microphone <RUN>`, choose **Stop**, and play the **Recorded sample**.

**Pass:** The recording plays back with the spoken marker, and **Record again** starts a new sample. This device test is separate from provider-backed speech transcription.

## Preview and record the camera

1. Open **Settings › General › Camera**, grant permission if asked, and choose **Start test**. The preview starts with the test.
2. After a few seconds choose **Stop** and play the **Recorded sample**.

**Pass:** The preview shows the camera image and the recorded clip plays. Stop capture before leaving the page.

## Capture a test window

1. Open **Settings › General › Screen**, choose **Start test**, and select a window with non-sensitive test content in the picker. The installed app on macOS 15 or later shows the system picker, and so does Linux with Wayland; otherwise Kucedr lists the displays and windows in a dialog.
2. After a few seconds choose **Stop** and play the **Recorded sample**.

**Pass:** Playback shows the selected window. If macOS Screen Recording permission was newly granted, fully quit and relaunch the same installed app before retrying.

## Record the microphone for a set time

1. In a new chat, say: “Record the microphone for ten seconds and report the file path when it is done.” Choose **Allow once** on the permission card.
2. Speak a short marker sentence while it records.

**Pass:** An **Application** step with the action `record_start`, the source `microphone`, and a duration of 10 appears in tool activity. The recording stops by itself, its status becomes `completed`, and the reported WebM file plays with the marker. The file is in the Library unless the request names another folder. A duration is at most 600 seconds.

## Record the app through chat

1. In a new chat, say: “Start a screen recording of the Kucedr application and report the recording ID.” Choose **Allow once** on the permission card.
2. After a harmless on-screen action, say: “Stop recording `<RECORDING_ID>`, wait for its status, and report the WebM path.”

**Pass:** **Application** steps with the actions `record_start`, `record_stop`, and `record_status` appear in tool activity; final status is `completed` and the reported WebM file plays. Every start asks first, and **Deny** starts nothing. A request that names no target shows the card **Choose a screen to record** first.
