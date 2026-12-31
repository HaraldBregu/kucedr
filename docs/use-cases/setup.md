# Setup and settings use cases

Use a fresh test profile for first-run scenarios so existing conversations and credentials are unaffected. The [Start flow](../ui/START.md) defines required and optional stages, and the [Settings reference](../ui/SETTINGS.md) lists every page and route.

## Finish first run without an account

1. Open Kucedr with a fresh test profile, choose **Get started**, then **Skip** on Account.
2. On **Install plugins**, install the plugin of a model provider, then choose **Continue**.
3. On **Connect a model**, save that provider's API key, or start the local server of a provider such as Ollama, then choose **Continue**.
4. On **Set up your chat**, select the model in the **Chat model** row, then choose **Continue**.
5. On **Check permissions**, choose **Finish** without allowing anything.

**Pass:** Home opens and a short chat request succeeds. Typing a key without saving it does not satisfy **Connect a model**, no coding agent starts without **Check**, and the system has not asked for anything. Account sign-in is optional; configured model requests still use the selected provider.

## Configure a search engine separately

1. In **Settings › Plugins**, install a search plugin such as Brave or Tavily.
2. In **Settings › Services** (`/settings/services`), open the service, enter its **API key**, and choose **Save**. Return to the list and confirm it shows **Configured**.
3. Run the [web search scenario](web.md#search-with-a-configured-search-engine).

**Pass:** The service stays **Configured** and `search_web` executes. No setting selects the search service: Kucedr uses the first one that has a key, and the assistant can use another configured one when you name it.

## Switch a media model

1. In **Settings › Chat** (`/settings/agent`), under **Models**, open **Image**, **Video**, or **Music** and select a model for which you have credentials.
2. Leave Settings and return to confirm the chosen provider/model remains selected.
3. Run its matching [media scenario](media.md).

**Pass:** The model selection persists and the resulting tool call uses the configured service. Record the exact model ID; a model that declares no supported protocol is not a valid execution test.

## Change language and theme

1. In **Settings › General** (`/settings/general`), switch **Theme** between **Light** and **Dark**, then choose **System**.
2. Change **Language** between **English** and **Italiano** and reopen Home and Settings.

**Pass:** The visible theme changes, system mode follows the operating-system choice, and the main navigation uses the selected language where translations exist. Both controls save at once. Restore your preferred settings afterward.

## Change the chat layout

1. In **Settings › General**, set **Chat text size** to **Large**, turn **Full width chat** on, and turn **Chat outline** off.
2. Open a chat that holds several messages.

**Pass:** The chat text is larger, the chat uses the full width of its area, and the outline of your messages at the left of the chat is gone. Restore **Medium**, **Full width chat** off, and **Chat outline** on afterward; these are the defaults.

## Find a setting from the command menu

1. On Home, with the keyboard outside a browser page, press `Cmd+F` on macOS or `Ctrl+F` elsewhere.
2. Type `theme` in **Search routes and settings...** and choose **Theme**.

**Pass:** The search starts with the second character, and the results list the single setting **Theme** beside the pages that match. Choosing it opens **Settings › General** at the **Theme** row. With the keyboard in a browser page the same shortcut finds in that page instead.
