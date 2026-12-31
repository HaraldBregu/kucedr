# Extension and messaging use cases

Use services or test accounts that you control. Settings configuration alone is not proof that an agent can use an integration. See the guides for [Plugins](../PLUGINS.md), [Skills](../SKILLS.md), [MCP servers](../MCP.md), [Apps](../APPS.md) and [Channels](../CHANNELS.md).

## Install and uninstall a plugin

1. In **Settings › Plugins**, choose **Install** on a plugin you do not use yet, such as Brave.
2. Open the plugin and check what it brings, then open the matching Settings page, such as **Services**.
3. Return to the plugin, choose **Uninstall**, and confirm in the dialog **Uninstall plugin?**.

**Pass:** The service appears in **Settings › Services** after the installation and is gone after the removal. Uninstalling also removes the settings and sign-ins Kucedr saved for the plugin, the keys of its model providers and its MCP servers, so do not use a plugin you need.

## Activate a skill

1. In **Settings › Skills**, open a skill such as `meeting` and read its details.
2. In a new chat, ask for a task that clearly matches that skill, or type `/` and choose it under **Skills**.

**Pass:** Tool activity shows **Using skill 'meeting'**, or the chosen skill has a badge above the composer, and the answer follows its instructions. Record the exact skill name and any allowed-tool restriction.

## Call a generic MCP server

1. Install a plugin that brings a server, or put a local server package in `mcp/servers` of the app data folder (`~/.kucedr`, or `~/.kucedr_debug` when the app runs from the repository). The Microsoft plugin's **Microsoft Learn** server needs no sign-in.
2. In **Settings › MCP**, make sure the server is on, open it, run **Test**, and note a name under **Tools**.
3. In a new chat ask the assistant to call that tool with harmless input, and choose **Allow once** on the permission card.

**Pass:** Test reports the number of tools, and chat activity shows a step named after the server and the tool with a valid result. A local server package you add yourself stays off until you turn it on, and it runs a program with the rights of your desktop account, so use only one you trust.

## Open an app

1. In **Settings › Apps**, choose **Open** on the bundled **Calc** app.
2. Return to Settings and choose **Open** again.

**Pass:** The app opens in a separate window; opening it again focuses the same window.

## Reach the assistant from Telegram

1. Install the Telegram plugin and create a test bot with @BotFather. In **Settings › Channels**, save its **Bot token**, switch Telegram on, and wait for **Connected as …**.
2. Choose **Get a code** and send `/link <CODE>` to the bot from your phone within ten minutes.
3. Send to the bot: “Reply with `KUCEDR-<RUN>` only.”

**Pass:** The answer to `/link` starts with “Linked.”, and the marker arrives in Telegram. Kucedr must be running to answer. A linked phone can use every tool of the assistant without being asked, so choose **Unlink** and switch the channel off afterward.

## Answer a channel with a bot

1. Keep the Telegram channel from the scenario before, have a bot in Kucedr, and create a second test bot with @BotFather.
2. In **Settings › Channels**, choose **Add** in the row **Another Telegram account**. In the new section pick your bot under **Bot**, save the second **Bot token**, switch the channel on, and wait for **Connected as …**.
3. Choose **Get a code** in the new section and send `/link <CODE>` to the second Telegram bot. Then send it: “Reply with `KUCEDR-<RUN>` only.”
4. Choose the **Channels** button in the sidebar footer and select the new channel.

**Pass:** The answer to `/link` starts with “Linked.”, and the marker arrives in Telegram from the bot you picked; the assistant is not in that chat. The **Channels** window lists the channel with the bot's name and shows the chat under **Session History**. While **Bot** is **None**, a message is answered with “Could not answer: no bot is picked for this channel yet. Pick one in Kucedr, in Settings › Channels.” A bot can have one channel of each chat app. A linked phone uses every tool of that bot without being asked, so choose **Remove** in the row **Remove this channel** afterward; its chats stay in **Settings › Chat history**.
