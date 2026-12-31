# Generated media use cases

Select each model in **Settings › Chat**, under **Models**, and use one that can run according to the [provider reference](../PROVIDERS.md). Images, videos, and sound all use the `media` tool, shown as **Create media** in tool activity. Generated files are saved in the Library (`~/.kucedr/library`; a sealed case has a Library of its own) and displayed in Home; no separate media studio route is required. Ask for a specific save directory to use another location. The tool is not given to voice conversations or background tasks. See [Media](../MEDIA.md) for the tool and its limits.

## Generate an image

1. Select a supported model under **Image**.
2. Send: “Create one image of a red bicycle beside a blue door at sunset. Report the saved file path.”

**Pass:** `media` with kind `image` completes, an image appears inline, and its saved file appears in Library. The image visibly contains the requested main objects.

## Generate several images and choose one

1. Keep the **Image** model of the scenario above.
2. Send: “Create three different images of a paper lantern on a wooden table. Report the saved file paths.”
3. Click each small picture beside the large one.

**Pass:** `media` with kind `image` and a `count` of 3 completes; three is the most one call makes. The reply shows one image large and the others as small pictures beside it, and a click on a small picture shows that image large. Each file appears in Library.

## Generate a video

1. Select a supported model under **Video**. Allow several minutes for generation.
2. Send: “Create a short video of a paper boat floating along a calm stream. Report the saved file path.”

**Pass:** `media` with kind `video` completes, the video appears inline, its file appears in Library, and playback works. One reply makes at most three videos or sounds in total.

## Generate music

1. Under **Music**, select a music model.
2. Send: “Create a short instrumental music cue with a gentle piano melody and no vocals. Report the saved file path.”

**Pass:** `media` with kind `sound` completes, an audio player appears inline, and the saved file plays. Record the prompt and provider because duration and composition can vary.

## Generate a sound effect

1. Under **Music**, select a sound effect model.
2. Send: “Create a sound effect of a wooden door closing softly in a quiet room, with no speech or music. Report the saved file path.”

**Pass:** `media` with kind `sound` completes, an audio player appears inline, and playback resembles the requested effect. Music and effects share the same kind and the same **Music** setting, so select the matching model before each test.

## Open and save a generated file

1. Right-click a generated image in a reply and choose **Open File Location**.
2. Right-click it again and choose **Save As…**, then save a copy in a disposable folder.
3. Right-click a generated video or audio player.

**Pass:** The menu of an image has **Open**, **Open File Location**, **Copy Image**, **Copy Path**, and **Save As…**. **Open File Location** shows the file in the Library folder, and the saved copy opens in an image viewer. The menu of a video or an audio player has the same entries without **Copy Image**. Delete the copy afterward.

## Save into a folder you name

1. Choose a disposable directory outside the current workspace that is not listed under **Locations** in **Settings › Permissions**.
2. Send: “Create one image of a green kettle and save it in `<TEST_DIRECTORY>`. Report the saved file path.” Choose **Deny** on the permission card.
3. Send the request again and choose **Allow once**.

**Pass:** The card asks **Allow Kucedr to create media here?** and shows **Outside trusted locations** with the directory. After **Deny** nothing is generated. After **Allow once** the reported path is inside the directory and the file is there. Remove the file afterward.
