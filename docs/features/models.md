# Providers and models

A provider is a service that runs models. The app has no built-in list of providers or models: every provider comes from a manifest, apart from the Custom provider, and each job in the app (chat, dictation, voice, images and so on) has its own model choice. The models a provider offers change with its plugin's releases, so this section lists kinds and rules, not models.

## Where providers come from

Guide: [Providers](../PROVIDERS.md), [Dynamic providers](../DYNAMIC_PROVIDERS.md), [Kucedr account](../CLOUD.md)

- **Plugins.** Every model provider is a plugin. Two plugins ship with the app, `kucedr` and `bootstrap`, and `bootstrap` has no models; every other provider, such as OpenAI, Anthropic or Ollama, is installed from **Settings › Plugins** or during setup. A provider is listed while its plugin is enabled, and only when it has at least one model or an address to list models from (`modelsUrl`).
- **Plugin layout.** The plugin id is the provider id and the plugin title its name. Each model is one folder `models/<id>/manifest.json`, and each web search service one folder `services/<id>/manifest.json`. See [Provider contributions](../plugins/providers.md).
- **Manifest check.** A manifest that fails the check is not loaded. It needs a provider id and name and `http` or `https` addresses (`https` for sign-in addresses). Each model needs an id, a name, a type, a location (`remote` or `local`), one of the five sign-in kinds and an address. A chat model must also declare which attachments it accepts, and a price list needs dates as YYYY-MM-DD and rates that are not negative.
- **Kucedr provider.** Bundled, and without an API key: eight models that run on a signed-in Kucedr account, four for chat and one each for transcription of recorded audio, images, realtime voice and speech. Its card has **Sign in to Kucedr**; the account's token is read at each call and never saved as a key. An installed plugin that declares the `account` sign-in is refused. See [The Kucedr provider](../CLOUD.md#the-kucedr-provider).
- **Custom provider.** One endpoint of the user's own that speaks Chat Completions, for chat models only, connected without a plugin: the card **Custom provider** on the Providers page, with **Connect** and the fields **URL** (the example is `http://localhost:8080/v1`) and **API key**. Its models are read from `<URL>/models` with a 10-second limit, and a model id over 256 characters is left out. The models show in the model lists, not in **Settings › Models**. The card is on the Providers page only, not in setup.
- **Your own manifests.** A file `~/.kucedr/providers/<folder>/manifest.json` is a complete provider manifest. The folder is read after the plugins and watched for changes, and a provider there replaces a plugin's provider of the same id. No page of the app adds or edits such a file, and such a provider is not listed in **Settings › Models**.
- **Providers page.** `/settings/providers`, titled **Providers**, has one card per installed provider with its state (**Configured**, **Not configured** or **No API key needed**), the field **Paste API key** or the sign-in button, a base URL field when the plugin declares one, and a menu with **Edit API key** or **Sign in again**, and **Reset**. It also holds the **Custom provider** card, **Search** with the web search keys, and **Default MCP**. The page is not in the Settings sidebar: the command menu opens it, and setup shows its provider cards as one step. A plugin's own page under **Settings › Plugins** takes the same key or sign-in under **Configuration**.
- **Sign-in kinds.** A provider and each of its models declare one:

| Kind      | What the user does                                                                          | Notes                                                                                                                                                                                                                                                  |
| --------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `api-key` | Pastes a key. **Get an API key** opens the provider's key page when the manifest names one. | A key has at most 16,384 characters.                                                                                                                                                                                                                   |
| `eulogin` | **Sign in with EU Login** opens the provider's sign-in page in the system browser.          | The sign-in in the browser must end within 5 minutes. The browser returns to an address on this computer, and the app trades the code for a token, with 30 seconds for that request. The token is kept like a key; **Sign in again** renews it.        |
| `account` | **Sign in to Kucedr**.                                                                      | The Kucedr provider.                                                                                                                                                                                                                                   |
| `none`    | Nothing. The card says **No API key needed**.                                               | For a local server. The model list is read without a key, and a chat call is not held to the time limit for a first answer. Image, video, sound, speech, transcription and voice calls always need a key, so a provider without one cannot serve them. |
| `oauth2`  | Pastes a key.                                                                               | See "Not connected" below.                                                                                                                                                                                                                             |

- **Endpoint addresses.** A base URL has at most 2,048 characters. `https://` is accepted for any host and `http://` for this computer. For a host on the local network the app asks first ("Connect to `<host>` without encryption?", **Use anyway**); any other `http://` address is refused.
- **Credentials.** A key is encrypted with the operating system's secure storage before it is written: to `~/.kucedr/plugins/settings.json` for a plugin that has a key field, and to `~/.kucedr/providers/settings.json` otherwise (an EU Login token, a typed base URL, the Custom provider, a provider from an own manifest). Without secure storage a new key is refused with "Secure storage is unavailable." On macOS and Linux the folder `~/.kucedr/providers` and its file are also limited to the user's own account. The window never receives a saved key, only whether one is saved and the last four characters of a key of 12 characters or more. The encryption protects the file; a call still sends the request and the key to the provider.
- **Live model lists.** A provider with a `modelsUrl` lists its chat models from its own API, beside any the manifest names. The list is read with a 10-second limit, and only for a provider that needs no key or has one saved; a model that produces no text, or that has a price for image output, is left out. Lists are kept in `~/.kucedr/cache/models/<provider>.json`, **Refresh models** on the plugin's page reads one again, and after a failed read the app waits one hour before it tries again by itself, unless the key changes.
- **Search services.** **Settings › Services** (`/settings/services`) lists the web search services that installed plugins provide, each with its own API key. The `search_web` tool exists only while one of them is configured. See [Tools](../TOOLS.md).

### Not connected

- `oauth2` is accepted as a sign-in kind in a manifest, but a model provider has no OAuth sign-in: its card takes a pasted key. OAuth sign-ins exist for remote MCP servers ([MCP](../MCP.md)) and for the coding agents' own accounts ([Coding agents](../CODING.md)).
- The menu of the **Custom provider** card reads **Edit Ollama**. It edits the endpoint whatever server it is.
- Some messages name "Settings, Providers". They mean the Providers page above, which the Settings sidebar does not list.

## Model kinds and roles

Guide: [Providers](../PROVIDERS.md), [Dynamic providers](../DYNAMIC_PROVIDERS.md)

Each model has one kind, the `type` of its manifest. Twelve kinds exist and eight have adapters that call them. The adapter is chosen by `metadata.protocol`; a model whose protocol is missing or unknown is still listed and fails when it is used. The protocol ids are listed in [Dynamic providers](../DYNAMIC_PROVIDERS.md#protocol-ids).

| Manifest type           | Shown in **Settings › Models** as | Used for                                                                           | Protocols |
| ----------------------- | --------------------------------- | ---------------------------------------------------------------------------------- | --------- |
| `large-language-model`  | Large language model              | Chats, bots, background tasks, subagents, compaction, memory, the Workspace editor | 3         |
| `speech-to-text-model`  | Speech to text                    | Dictation, live and recorded                                                       | 14        |
| `text-to-speech-model`  | Text to speech                    | Read aloud, spoken files in the Workspace editor                                   | 13        |
| `realtime-voice-model`  | Realtime voice                    | Voice conversations                                                                | 6         |
| `text-to-image-model`   | Text to image                     | The `media` tool, the Workspace editor, a bot's picture                            | 14        |
| `text-to-video-model`   | Text to video                     | The `media` tool                                                                   | 14        |
| `text-to-audio-model`   | Text to audio                     | The `media` tool (music and sound effects)                                         | 7         |
| `embedding-model`       | Embedding                         | Knowledge indexing and search ([Knowledge](../KNOWLEDGE.md))                       | 6         |
| `research-chat-model`   | Research model                    | Listed only                                                                        | None      |
| `decision-model`        | Decision                          | Listed only, apart from model tools                                                | None      |
| `code-completion-model` | Code completion                   | Listed only, apart from model tools                                                | None      |
| `coding-agent-model`    | Not shown                         | Nothing                                                                            | None      |

- **Chat protocols.** A chat model's manifest names `messages` (the Anthropic Messages API), `responses` (the OpenAI Responses API) or `chat-completions` (OpenAI-compatible servers). A model from a plugin has no default: without a protocol the call fails with "`<model>` (`<provider>`) declares no supported protocol." Only the Custom provider falls back to `chat-completions`. A chat whose saved model left the catalogue fails with "The model "X" is no longer offered by `<provider>`. Choose another model."
- **Attachments.** Each chat model declares which files a prompt may carry (images, documents, audio or video, with limits on count and size); its page shows them under **Attachments**. Requests send images as JPEG, PNG, WebP or GIF and documents as PDF. `messages` and `responses` models take PDFs; a `chat-completions` model only when its manifest declares `documentPart`. Of the images that tools return, only the 3 most recent stay in a request.
- **Embeddings.** Texts are embedded in batches of 64, or the model's own maximum, with up to 3 retries after a 429, 500, 502, 503 or 504 answer. An answer is refused when it comes from another model, has more than 65,536 dimensions or holds a vector of zeros.
- **Model tools.** Each entry in a model's `metadata.operations` becomes one tool of the assistant, for a model of any kind that has an address and a saved key. The tool's id starts with `mdl__`, and a call counts as one that leaves the computer and costs money. See [Tools](../TOOLS.md).
- **Where a model is picked.** Each job keeps its own provider, model and options:

| Job                               | Where                                                                                                                 | Route                                                                     |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| The default chat model            | **Settings › Chat**, **LLM Model**                                                                                    | `/settings/agent/llm`                                                     |
| One chat                          | The model list in the prompt, see [Model, effort, folder, and branch](conversation.md#model-effort-folder-and-branch) |                                                                           |
| Compaction                        | **Settings › Chat**, **Compaction model**                                                                             | `/settings/agent/compaction`                                              |
| Subagents                         | **Settings › Chat**, **Subagent model**                                                                               | `/settings/agent`                                                         |
| Read aloud                        | **Settings › Chat**, **Speech synthesis**                                                                             | `/settings/agent/voice`                                                   |
| Dictation                         | **Settings › Chat**, **Transcription**                                                                                | `/settings/agent`                                                         |
| The `media` tool                  | **Settings › Chat**, section **Models**: **Music**, **Image**, **Video**                                              | `/settings/agent/music`, `/settings/agent/image`, `/settings/agent/video` |
| Voice conversations               | **Settings › Voice**, **Voice**                                                                                       | `/settings/voice/model`                                                   |
| Background tasks of the assistant | **Settings › Background tasks**, **LLM Model**                                                                        | `/settings/tasks/llm`                                                     |
| Memory                            | **Settings › Memory**, **Memory Model**                                                                               | `/settings/memory/model`                                                  |
| Embeddings                        | **Settings › Knowledge**, **Embedding model**                                                                         | `/settings/knowledge`                                                     |
| The Workspace editor              | **Settings › Editor**: **AI model**, **Image model**, **Voice model**                                                 | `/settings/editor`                                                        |
| A bot, a background task          | The bot's model row and the task editor, see [Bots](../BOTS.md) and [Background tasks](../TASKS.md)                   |                                                                           |

- **Defaults.** In a workspace other than the default one, the chat model row has the switch **Use default model**; turned off, the workspace keeps a chat model of its own. **Compaction model** and **Subagent model** are optional: **Disabled** means the chat's own model. When no speech, voice, image, video or audio model is chosen, the app takes the provider of the first model of that kind marked `default` in its manifest, or else the first one.
- **Model list.** Every place that picks a chat model uses the list of the prompt: the bot editor, the model rows in Settings and setup. **Search models** matches the model's name, its id and the provider's name, and models from a live list stand under the heading their provider's manifest gives them. Favourites and the effort remembered per model are kept in the window's local storage, not in a settings file.
- **Model options.** A model row in Settings shows the options of the chosen model (voice, quality, size and so on), built from its manifest, each with the choice **Provider default**; some sit under **Advanced**. They show only for a model whose manifest marks its documentation as verified, and choosing another model clears them. The fields `max_tokens`, `maxOutputTokens`, `metadata`, `mip_opt_out`, `stream`, `stream_options`, `tool_choice` and `tools` never show: the app sets them itself.
- **Settings › Models.** `/settings/models` is a read-only list of every model of the enabled plugins, live lists included, grouped by kind, with a filter that matches the model's name and id, the provider and the plugin. A model's page (`/settings/models/:type/:providerId/:modelId`) has **Details** (id, type, provider, plugin, endpoint, context window, token limits, list prices and their date), **Operations**, **Attachments**, **Supported inputs** and, for a chat model, **Your prices**.
- **Text without a chat.** The **AI writing** bar of the Workspace editor asks the editor's **AI model** for one piece of text, streamed, outside any chat. Plugin apps can make the same call, see [Apps](../APPS.md).

### Not connected

- **Research model**, **Decision** and **Code completion** are groups of **Settings › Models** only. No model list offers these models and no adapter calls them; such a model is used only through the model tools above, when its manifest lists operations.
- The type `coding-agent-model` is accepted in a manifest and used by nothing. The coding agents are built in, see [Coding agents](../CODING.md).

## Effort, limits, and pricing

Guide: [Providers](../PROVIDERS.md), [Kucedr account](../CLOUD.md)

- **Effort.** The levels are `none`, `instant`, `minimal`, `low`, `medium`, `high`, `xhigh` and `max`; a model offers those its manifest lists, and the manifest says how a level is written into the request. With **Automatic**, a model whose manifest maps effort strictly is sent no effort, and any other model with a mapping runs at `medium`. Where the manifest allows it, a level the model does not offer is replaced by the nearest one it offers. The slider names six levels (**None**, **Minimal**, **Low**, **Medium**, **High**, **Extra high**); `instant` and `max` show as these words.
- **Context window.** It decides when a chat is compacted. The app takes the manifest's value; failing that, the provider's live model list (read once per app run with a 10-second limit, tried again after 60 seconds when it fails); failing that, for a local server whose manifest allows it, the context the server runs the model with (a 2-second limit per request).
- **Output limit.** The app sends an output limit only when there is one: an option the user set for the model, else the manifest's default, else the model's declared maximum but at most a quarter of the context window. Otherwise it sends none and the provider's own applies. The `messages` protocol requires one, so there the app sends 8,192.
- **Streaming and waiting.** Chat answers stream. A streamed call must start to answer within 20 seconds plus 1 millisecond per 100 characters of the request's messages; the limit does not apply to a provider that needs no key. Three calls are taken whole instead: a run of a background task, the memory call and the relevance check of the bots' board. The app does not let the provider's client retry on its own; a stream that breaks off is reported so that the run can retry, see [Agent runtime](../AGENT.md).
- **Errors.** An answer of 401 or 403 becomes a request for the key, a context overflow becomes its own error, and an answer of 400 or 404 that names the model becomes the advice to choose another model.
- **Prompt caching.** For a model whose manifest describes caching, the app marks cache points and counts cached and cache-write tokens, which are priced apart. The provider gets a cache key derived from a secret kept on this computer, different per provider and never the chat's id. See [Prompt cache](../PROMPT_CACHE.md).
- **Keep less.** **Settings › Privacy**, section **Kept by providers**, has the switch **Ask providers to keep less**, off by default. When on, each chat request carries the values a model's manifest declares for a service that does not store the data or train on it; a model that declares none is called as before. The provider decides what it does with the request; the switch's own text warns "Models with no such service stop answering." The section shows only while an installed chat model or provider declares such values. See [Privacy](../PRIVACY.md).
- **List prices.** A model manifest can carry prices in USD: per 1M tokens for input, cached input, cache write and output (text, audio and image tokens apart), and per 1M characters, minute, second, image or request for other models. A price list has a date, may have a tier for long inputs and may list earlier prices with the day each came into force. Cached input and cache write cost the input rate when the manifest gives none.
- **Cost of a call.** Every chat call is written to the chat's run log with its tokens and, when one can be worked out, its cost and how it was obtained. A cost is stored with the prices it was computed from, so a later price change does not alter past calls.

| Shown as         | Meaning                                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------ |
| reported         | The provider's answer states the cost.                                                                                   |
| gateway-reported | The same, from a model marked as a gateway.                                                                              |
| your price       | The user's own prices times the reported tokens.                                                                         |
| computed         | The list prices in force on that day times the reported tokens. A `media` call is computed per image, second or request. |
| estimated        | The list prices times an estimate, because the provider reported no usage.                                               |
| local model      | A model on this computer. No cost.                                                                                       |
| unknown          | No cost reported and no price to compute one.                                                                            |

- **Your prices.** A chat model's page in **Settings › Models** has **Your prices**: **Input price**, **Cached input price**, **Cache write price**, **Output price** and **In force from**, with **Save** and **Remove**. Prices are in USD per 1M tokens, from 0 to 10,000, and input and output are required. They replace the list prices for calls the provider reports no cost for; past calls keep the price they were computed with.
- **Settings › Usage.** `/settings/usage` is read-only and covers the current workspace, in USD. **Model spend** is the total, with the number of runs whose cost was reported and the number estimated from list prices; **By month**, **By provider** and **By chat** list cost and tokens. Calls for compaction, subagents, memory, media and voice add their cost and tokens but are not counted as runs. The page reads again after a chat changes, at most every 10 seconds.
- **Monthly summary.** On the same page, with a **Month** selector and **Export CSV**. Each figure carries one of the words of the table above, and coding agents are listed apart as "`<agent>` (coding agent)", **billed externally**, never added to the spend. The CSV has the columns `month`, `scope`, `name`, `calls`, `unknown_calls`, `input_tokens`, `output_tokens`, `cached_tokens`, `cache_write_tokens`, `reasoning_tokens`, `cost_usd` and `precision`; an unknown cost stays blank, and a cell that starts with `=`, `+`, `-` or `@` gets an apostrophe in front.
- **Kucedr tokens.** The tokens of a Kucedr account are a separate count, kept by the account's server. **Settings › Account** shows them under **Plan & usage**: **Monthly tokens** with the reset date, a bar and "`<remaining>` of `<total>` tokens left", then **Used this month** with the tokens used for **Chat**, **Voice**, **Transcription** and **Images** (each kind only once it has use). The sidebar footer shows **Kucedr usage** with the tokens left, the credits and the reset date. Credits are tokens the user buys; they are used after the monthly tokens. See [Kucedr account](../CLOUD.md).

### Not connected

- **Model spend** is not every model call. Read aloud, dictation, the text of the editor's **AI writing** bar, and images or spoken files made in the Workspace editor or for a bot's picture are not written to a run log, so they do not appear in **Settings › Usage**; the provider still bills them.
- An image model billed by tokens gets no cost from the `media` tool, a media model without a price list gets none either, and neither does a video or sound priced per second when its length is not in the options.

## Speech services

Guide: [Voice, media and the Library](../MEDIA.md), [Providers](../PROVIDERS.md)

Dictation, voice conversations and read aloud are described in [Voice input and playback](conversation.md#voice-input-and-playback). This part covers the models behind them.

### Speech to text

- **One model, two modes.** **Settings › Chat**, row **Transcription**, holds the one model for dictation. A model declares `batch` (recorded audio), `stream` (live audio) or both, and that decides whether dictation is live or recorded. The row shows no model options. A bot can have a transcription model of its own.
- **Requests.** A recorded request takes an optional language, prompt and temperature; a live one an optional language, prompt and sample rate. Live audio is 16-bit PCM sent over a WebSocket, and closing the window ends its session.

| Limit                                      | Value             |
| ------------------------------------------ | ----------------- |
| Recorded audio in one request              | 64 MiB as base64  |
| One chunk of live audio                    | 256 KiB as base64 |
| Language                                   | 35 characters     |
| Prompt                                     | 2,000 characters  |
| Live sample rate when the model names none | 24,000 Hz         |

### Text to speech

- **Model.** **Settings › Chat**, row **Speech synthesis** (`/settings/agent/voice`), holds the model for read aloud, with its options such as the voice. The Workspace editor has a **Voice model** and a **Default voice** of its own under **Settings › Editor**.
- **Whole sound.** Every adapter returns the complete sound at once; none streams it to the player. Text for read aloud is cut at 4,096 characters.
- **Two labels.** **Settings › Voice** is the page for voice conversations. The model that reads messages aloud is **Speech synthesis** on **Settings › Chat**, although its route ends in `/voice`.

### Realtime voice

- **Model and voice.** **Settings › Voice**, row **Voice** (`/settings/voice/model`). The voice selector shows for a model whose documentation is marked verified and that lists voices; a saved voice the model no longer lists falls back to the model's default. The provider needs a key or the Kucedr account.
- **Protocols.** `realtime`, `realtime-flat`, `realtime-beta`, `bidi` and `agent` let the assistant use tools in a conversation; `live` does not. Sound is 16-bit PCM at 24,000 Hz, mono, with at most 256 KiB waiting to be sent, and the connection has 15 seconds to open.
- **Cost.** For any model with a price list the app computes a cost from the text, audio and image tokens of each answer. How a voice model of the Kucedr account connects is under [Voice input and playback](conversation.md#voice-input-and-playback).
