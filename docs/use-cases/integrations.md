# Extension and messaging use cases

Use services or test accounts that you control. Settings configuration alone is not proof that an agent can use an integration. See the [MCP reference](../FEATURES.md#mcp-servers) and [Apps guide](../APPS.md).

## Install and uninstall a plugin

1. In **Settings → Plugins**, choose **Install** on a plugin you do not use yet, such as Brave.
2. Open the plugin and check what it brings, then open the matching Settings page, such as **Services**.
3. Return to the plugin, choose **Uninstall**, and confirm.

**Pass:** The service appears in **Settings → Services** after the installation and is gone after the removal. Uninstalling also removes the plugin's saved settings and the sign-ins of its MCP servers, so do not use a plugin you need. A model key saved outside the plugin's page, such as during setup, stays.

## Activate a skill

1. In **Settings → Skills**, open a skill such as `meeting` and read its details.
2. In a new chat, ask for a task that clearly matches that skill, or type `/` and choose it under **Skills**.

**Pass:** Tool activity shows **Using skill 'meeting'**, or the chosen skill has a badge above the composer, and the answer follows its instructions. Record the exact skill name and any allowed-tool restriction.

## Call a generic MCP server

1. Install a plugin that brings a server, or put a local server package in `~/.kucedr/mcp/servers`. The Microsoft plugin's **Microsoft Learn** server needs no sign-in.
2. In **Settings → MCP Servers**, make sure the server is on, open it, run **Test**, and note a name under **Tools**.
3. In a new chat ask the assistant to call that tool with harmless input, and choose **Allow once** on the permission card.

**Pass:** Test reports the number of tools, and chat activity shows a step named after the server and the tool with a valid result.

## Open an app

1. In **Settings → Apps**, choose **Open** on the built-in **Calc** app.
2. Return to Settings and choose **Open** again.

**Pass:** The app opens in a separate window; opening it again focuses the same window.

## Reach the assistant from Telegram

1. Install the Telegram plugin and create a test bot with @BotFather. In **Settings → Channels**, save its **Bot token**, switch Telegram on, and wait for **Connected as …**.
2. Choose **Get a code** and send `/link <CODE>` to the bot from your phone within ten minutes.
3. Send to the bot: “Reply with `KUCEDR-<RUN>` only.”

**Pass:** The answer to `/link` starts with “Linked.”, and the marker arrives in Telegram. Kucedr must be running to answer. A linked phone can use every tool of the assistant without being asked, so choose **Unlink** and switch the channel off afterward.
