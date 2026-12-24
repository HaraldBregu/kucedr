# Generated media use cases

Select each model in **Settings → Chat**, under **Models**, and use one that can run according to the [provider reference](../PROVIDERS.md#image). Images, videos, and sound all use the `media` tool, shown as **Create media** in tool activity. Generated files are saved in `~/.kucedr/library` by default and displayed in Home; no separate media studio route is required. Ask for a specific save directory to use another location.

## Generate an image

1. Select a supported model under **Image**.
2. Send: “Create one image of a red bicycle beside a blue door at sunset. Report the saved file path.”

**Pass:** `media` with kind `image` completes, an image appears inline, and its saved file appears in Library. The image visibly contains the requested main objects.

## Generate a video

1. Select a supported model under **Video**. Allow several minutes for generation.
2. Send: “Create a short video of a paper boat floating along a calm stream. Report the saved file path.”

**Pass:** `media` with kind `video` completes, the video appears inline, its file appears in Library, and playback works.

## Generate music

1. Under **Music**, select a music model such as **Eleven Music** from ElevenLabs. Google's **Lyria Realtime** is listed but cannot run.
2. Send: “Create a short instrumental music cue with a gentle piano melody and no vocals. Report the saved file path.”

**Pass:** `media` with kind `sound` completes, an audio player appears inline, and the saved file plays. Record the prompt and provider because duration and composition can vary.

## Generate a sound effect

1. Under **Music**, select a sound effect model such as **ElevenLabs Sound Effects**.
2. Send: “Create a sound effect of a wooden door closing softly in a quiet room, with no speech or music. Report the saved file path.”

**Pass:** `media` with kind `sound` completes, an audio player appears inline, and playback resembles the requested effect. Music and effects share the same kind and the same **Music** setting, so select the matching model before each test.
