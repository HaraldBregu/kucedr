# Setup and settings use cases

Use a fresh test profile for first-run scenarios so existing conversations and credentials are unaffected. The [Start flow](../ui/START.md) defines required and optional stages.

## Finish first run without an account

1. Open Kucedr with a fresh test profile, choose **Get started**, then **Skip** on Account.
2. On **Install plugins**, install the plugin of a model provider, then choose **Continue**.
3. On **Connect a model**, save that provider's API key, or start the local server of a provider such as Ollama, then choose **Continue**.
4. On **Set up your chat**, select the provider and model, then choose **Continue**.
5. On **Permissions**, choose **Finish** without allowing anything.

**Pass:** Home opens and a short chat request succeeds. Typing a key without saving it does not satisfy **Connect a model**, no coding agent starts without **Check**, and the system has not asked for anything. Account sign-in is optional; configured model requests still use the selected provider.

## Configure a search engine separately

1. In **Settings → Plugins**, install the Brave or Tavily plugin.
2. In **Settings → Services**, open the service, enter its **API key**, and choose **Save**. Return to the list and confirm it shows **Configured**.
3. Run the [web search scenario](web.md#search-with-a-configured-search-engine).

**Pass:** The service stays **Configured** and `search_web` executes. No setting selects the search service: Kucedr uses the first one that has a key, and the assistant can use another configured one when you name it.

## Switch a media model

1. In **Settings → Chat**, under **Models**, select an **Image**, **Video**, or **Music** model for which you have credentials.
2. Leave Settings and return to confirm the chosen provider/model remains selected.
3. Run its matching [media scenario](media.md).

**Pass:** The model selection persists and the resulting tool call uses the configured service. Record the exact model ID; a model that declares no supported protocol is not a valid execution test.

## Change language and theme

1. In **Settings → General**, switch **Theme** between **Light** and **Dark**, then choose **System**.
2. Change **Language** between **English** and **Italiano** and reopen Home and Settings.

**Pass:** The visible theme changes, system mode follows the operating-system choice, and the main navigation uses the selected language where translations exist. Restore your preferred settings afterward.
