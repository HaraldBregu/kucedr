# Providers

A provider is a service that runs models: chat, speech, voice, images, video, sound and embeddings. Some providers also offer web search, remote MCP servers or file storage. This page says where providers come from, how one is connected, which kinds of model Kucedr really calls, where a model is picked for each job, and how limits, prices and usage are worked out. A user meets it when adding a key or choosing a model. A plugin author meets it when a model does not behave as its manifest says.

The models a provider offers change with every plugin release, so they are not listed here. **Settings › Models** lists every model of the enabled plugins. The manifests are in the plugins registry, the repository `Kucedr/plugins-registry` on GitHub.

Related guides:

- [Dynamic providers](DYNAMIC_PROVIDERS.md): the manifest fields and the protocol ids.
- [Provider contributions](plugins/providers.md): how a plugin folder becomes a provider.
- [Installing plugins](plugins/install.md) and [Bundled plugins](plugins/bundled.md).
- [Kucedr account](CLOUD.md): the provider that runs on an account, its tokens and credits.
- [Settings](ui/SETTINGS.md): every Settings page.

## Where providers come from

Every provider is described by a manifest. The code names no provider and no model; [Dynamic providers](DYNAMIC_PROVIDERS.md) states that rule.

| Source                                       | Contents                                                                                                                                                                                              |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resources/plugins/kucedr`                   | Bundled. The Kucedr provider: chat, transcription, speech, image and realtime voice models that run on a Kucedr account and need no API key. See [The Kucedr provider](CLOUD.md#the-kucedr-provider). |
| `resources/plugins/bootstrap`                | Bundled. The core plugin with the app's own apps, scripts, themes and skills. It has no models.                                                                                                       |
| `~/.kucedr/plugins/<id>`                     | Provider plugins installed from **Settings › Plugins** or during setup.                                                                                                                               |
| `~/.kucedr/providers/<folder>/manifest.json` | Providers you write yourself, see [Your own manifests](#your-own-manifests).                                                                                                                          |
| Custom provider                              | One OpenAI-compatible chat endpoint with its own address and key, see [Custom provider](#custom-provider).                                                                                            |

`~/.kucedr` is the app data folder. An app started from source with `npm run dev` uses `~/.kucedr_debug`.

A plugin's provider is in the list while the plugin is enabled, and only when it has at least one model or an address to list models from (`modelsUrl`). Providers and models are sorted by name.

### Your own manifests

A file `~/.kucedr/providers/<folder>/manifest.json` is a complete provider manifest with its models written inline. [Dynamic providers](DYNAMIC_PROVIDERS.md#provider-manifest-in-the-providers-folder) shows the shape.

- The folder is read after the plugins. A manifest whose provider id equals a plugin's (compared trimmed and in lower case) replaces that provider.
- A model that states no context window takes the one of the replaced model with the same id and type.
- The folder is watched, so a change is picked up without a restart.
- A manifest that fails the check is left out without a message.

Limits: no page of the app adds or edits such a manifest. A provider from this folder is not listed in **Settings › Models**, and its key is saved on the **Providers** page. This also holds for a plugin's provider that such a manifest replaces: its models leave **Settings › Models**, and the key saved for the plugin no longer reaches it.

## Connect a provider

1. Open **Settings › Plugins** and install the provider's plugin. First-run setup has the same step, see [Start](ui/START.md).
2. Open the plugin and save its API key under **Configuration**, or sign in there. xAI's plugin has no key field, so save its key on the **Providers** page.
3. Choose the models, see [Where a model is picked](#where-a-model-is-picked).
4. For web search, save a key in **Settings › Services**.

When a chat model has no key, or the provider refuses the saved one, the chat shows a card "`<provider>` needs an API key" with **Save and retry**. For a provider with a sign-in the card offers **Sign in and retry**.

### Sign-in kinds

A provider and each of its models declare an `authentication` kind.

| Kind      | What you do                                                                                     | Notes                                                                                                                                                                                               |
| --------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `api-key` | Paste a key. **Get an API key** opens the provider's key page (`apiKeyUrl`), else its base URL. | A key has at most 16,384 characters.                                                                                                                                                                |
| `eulogin` | **Sign in with EU Login** opens the provider's sign-in page in the system browser.              | The browser has five minutes to return to an address on this computer; the app then trades the code for a token, with a 30-second limit. The token is kept like a key. **Sign in again** renews it. |
| `account` | **Sign in to Kucedr**.                                                                          | Only a plugin that comes with the app may declare it. The account's token is read at each call and never saved as a key. See [Kucedr account](CLOUD.md).                                            |
| `none`    | Nothing. The card says **No API key needed**.                                                   | For a local server such as Ollama. Chat works without a key; speech, transcription, realtime voice, image, video and sound calls still need one.                                                    |
| `oauth2`  | Paste a key.                                                                                    | A manifest may declare it, but a model provider has no OAuth sign-in. OAuth is used by remote MCP servers ([MCP](MCP.md)) and by the coding agents' own sign-ins ([Coding agents](CODING.md)).      |

### The Providers page

`/settings/providers`, titled **Providers**, is not in the Settings sidebar. The command menu opens it, and setup shows its provider cards as one step. It has:

- One card per model provider with its state: **Configured**, **Not configured** or **No API key needed**. A card takes the key (**Paste API key**) or the sign-in. Its menu has **Edit API key** or **Sign in again**, and **Reset**.
- A base URL field on the card of a provider whose plugin declares one.
- The **Custom provider** card.
- **Search**, with the key of each web search service, and **Default MCP**, with the MCP servers that plugins offer.

Some hints in the app say "Settings › Providers"; this is the page they mean.

### Credentials

| What is saved                                                                                                                                                                          | File                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| The model key of a plugin that has a key field, wherever you type it: the plugin's page, the Providers page, setup or the card in a chat                                               | `~/.kucedr/plugins/settings.json`   |
| A web search key, from **Settings › Services** or the Providers page                                                                                                                   | `~/.kucedr/plugins/settings.json`   |
| The model key of a plugin without a key field, an EU Login token, a base URL typed for a provider, the Custom provider's address and key, the key of a provider from your own manifest | `~/.kucedr/providers/settings.json` |

Keys are encrypted with the operating system's secure storage: always in `~/.kucedr/providers/settings.json`, and in `~/.kucedr/plugins/settings.json` when the plugin marks its key field as a password (`format: "password"`). When secure storage is unavailable a new key is refused with "Secure storage is unavailable." **Reset** removes the provider's key from both files. The window never receives a saved key, only a hint: the last four characters of a key of 12 characters or more.

The encryption protects the key in the file. It does not change what a call sends: the request, its attachments and the key go to the provider, and the provider's billing, quotas, regional availability, safety rules and data retention apply. **Settings › Privacy** lists what each configured provider says it keeps under **Configured data destinations**, when its manifest declares `retention`. Under **Kept by providers**, the switch **Ask providers to keep less** adds the request values a model's manifest declares for that purpose; the switch shows only while an installed model declares some. The `listen`, `listen-v2`, `speak` and `agent` adapters always send `mip_opt_out`, which asks the provider not to use the audio and text to improve its models. See [Privacy](PRIVACY.md).

### Endpoint addresses

A base URL has at most 2,048 characters and must start with `http://` or `https://`.

- `https://` is accepted for any host.
- `http://` is accepted for this computer. For a host on the local network the app first asks "Connect to `<host>` without encryption?", because the key and the messages travel unencrypted; **Use anyway** accepts it. For any other host it is refused.
- An address is changed together with the key: type the key again when you change it.

A base URL typed for a plugin's provider is saved and used for that provider's calls.

### Custom provider

The Custom provider has the reserved id `custom` and runs chat models only. On the **Custom provider** card, **Connect** opens the fields **URL** (the example is `http://localhost:8080/v1`) and **API key**; both are needed. The card's menu has **Edit Ollama**, which edits this endpoint whatever server it is, and **Reset**. Setup does not show the card.

The endpoint must speak Chat Completions. Its models are read from `<URL>/models` with the key, with a 10-second limit, and a model id longer than 256 characters is left out. The models appear in the model list, not in **Settings › Models**.

### Live model lists

A provider with a `modelsUrl` lists chat models from its own API, next to the models its manifest names. In the registry these are Cheaper Inference, EU, Hugging Face, IteraCompute, Ollama, OpenRouter and Venice. A discovery entry with a `discoveryUrl` lists models of another type the same way.

- The model pickers read the list only for a provider that needs no key or has one saved, with a 10-second limit.
- A model that does not produce text, or that has a price for image output, is left out.
- Each list is saved in `~/.kucedr/cache/models/<provider>.json` and used from there. **Refresh models** on the plugin's page, under **Models**, reads it again.
- After a failed read the app waits an hour before it tries again by itself, unless the key or the sign-in changes or the app restarts.

## Model types

The type is the `type` of a model manifest. A model runs when its `metadata.protocol` names an adapter of that type. A model with a missing or unknown protocol is still listed, and using it fails with "`<model>` (`<provider>`) declares no supported protocol."

| Type                                      | Used for                                                                           | Adapters in `src/main/models/adapters` |
| ----------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------- |
| `large-language-model`                    | Chats, bots, background tasks, subagents, compaction, memory, the Workspace editor | `llm`                                  |
| `speech-to-text-model`                    | Dictation and transcription of recordings                                          | `stt`                                  |
| `text-to-speech-model`                    | Read aloud, voice in the Workspace editor                                          | `tts`                                  |
| `realtime-voice-model`                    | Voice sessions                                                                     | `realtime_voice`                       |
| `text-to-image-model`                     | The `media` tool, kind `image`, and the Workspace editor                           | `tti`                                  |
| `text-to-video-model`                     | The `media` tool, kind `video`                                                     | `ttv`                                  |
| `text-to-audio-model`                     | The `media` tool, kind `sound`                                                     | `tta`                                  |
| `embedding-model`                         | Knowledge indexing and search                                                      | `embedding`                            |
| `decision-model`, `code-completion-model` | Agent tools, see [Decision and code completion](#decision-and-code-completion)     | None                                   |
| `research-chat-model`                     | Listed in **Settings › Models** only. No picker offers it and nothing calls it.    | None                                   |
| `coding-agent-model`                      | Nothing. The coding agents are built in, see [Coding agents](CODING.md).           | None                                   |

The tables below name the registry plugins that offer each type. The registry is the current list. The bundled Kucedr provider adds chat (`chat-completions`), recorded transcription (`transcriptions`), speech (`audio-speech`), image (`images`) and realtime voice (`realtime`) models. [Voice and media](MEDIA.md) describes what the speech, voice and media models do in the app.

### Chat

| Protocol           | Documents (PDF)                   | Registry plugins                                                                                                                                             |
| ------------------ | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `messages`         | Yes                               | Anthropic                                                                                                                                                    |
| `responses`        | Yes                               | OpenAI                                                                                                                                                       |
| `chat-completions` | Only with `metadata.documentPart` | Cheaper Inference, DeepSeek, EU (Genesis), FreeAI, Google, Hugging Face, Inception, IteraCompute, Kimi, MiniMax, Mistral AI, Ollama, OpenRouter, Venice, xAI |

A chat sends images (JPEG, PNG, WebP, GIF) and PDF documents only; audio and video entries of a model's `promptAttachments` are not used.

A chat whose saved model left the catalogue fails with "The model "X" is no longer offered by `<provider>`. Choose another model." A provider answer of 400 or 404 that names the model gets the same advice. An answer of 401 or 403 brings the key card.

### Speech to text

One model is picked for transcription. A model declares what it supports in `apiTypes`: `batch` for recorded audio, `stream` for live audio. When the picked model lacks the kind a job needs, the first model of the same provider that has it is used. The adapter must support the kind too:

| Protocol                                                                                                       | Recorded | Live |
| -------------------------------------------------------------------------------------------------------------- | -------- | ---- |
| `transcriptions`, `transcriptions-intent`, `listen`, `listen-v2`, `speech-to-text`, `stt`, `stt-websocket`     | Yes      | Yes  |
| `transcriptions-form`, `speech-to-text-header`, `interactions`, `paas-transcriptions`, `multimodal-generation` | Yes      | No   |
| `transcription-session`, `duplex-asr`                                                                          | No       | Yes  |

| Registry plugin                   | Recorded | Live |
| --------------------------------- | -------- | ---- |
| Deepgram, ElevenLabs, OpenAI, xAI | Yes      | Yes  |
| Google, MiniMax, Mistral AI       | Yes      | No   |

Mistral AI also lists live models, but they declare no protocol.

### Text to speech

Registry plugins: Deepgram, ElevenLabs, Google, MiniMax, OpenAI and xAI. Mistral AI lists speech models that declare no protocol.

### Realtime voice

| Protocol        | Tools in a session | Registry plugins                        |
| --------------- | ------------------ | --------------------------------------- |
| `realtime`      | Yes                | OpenAI, and the bundled Kucedr provider |
| `realtime-flat` | Yes                | xAI                                     |
| `realtime-beta` | Yes                | None                                    |
| `live`          | No                 | OpenAI                                  |
| `bidi`          | Yes                | Google                                  |
| `agent`         | Yes                | Deepgram                                |

A voice session waits 15 seconds for the connection. Every realtime voice model is offered for voice sessions, but a voice can be chosen only for a model with `documentationStatus: verified`; for any other the app sends none.

### Image

Registry plugins: Google, MiniMax, OpenAI and xAI.

### Video

Registry plugins: Google, MiniMax and xAI. Adapters exist for more protocols than these plugins use, so a plugin for another video provider needs only a manifest when its API has one of the [listed shapes](DYNAMIC_PROVIDERS.md#protocol-ids).

### Audio and sound effects

Registry plugins: ElevenLabs, Google and MiniMax. Google also lists a realtime music model that declares no protocol.

### Embeddings

Registry plugins: Google, Mistral AI and OpenAI. Knowledge sends document text and search queries to the provider only while **Allow embedding access** is on, and a changed provider, model, endpoint or key needs that consent again. See [Knowledge](KNOWLEDGE.md).

### Decision and code completion

These models have no adapter. Each entry in a model's `metadata.operations` becomes an agent tool, for a model of any type that has a `url` and a saved key. The tool is named "`<model name>`: `<operation>`", its id starts with `mdl__`, and it posts the input and the model id to that endpoint of the provider with the saved key. The agent treats it as a call that leaves the computer and costs money. The registry plugin is Inception. See [Tools](TOOLS.md).

## Where a model is picked

| Job                               | Where                                                                                                               | Route                                                                     |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| The default chat model            | **Settings › Chat**, **LLM Model**; also a pick in the prompt before a chat exists                                  | `/settings/agent/llm`                                                     |
| One chat                          | The model list in the chat's prompt. The chat keeps its pick.                                                       |                                                                           |
| Compaction                        | **Settings › Chat**, **Compaction model**. **Disabled** means the chat's own model.                                 | `/settings/agent/compaction`                                              |
| Subagents                         | **Settings › Chat**, **Subagent model**. **Disabled**, or **Use the chat's own model**, means the chat's own model. | `/settings/agent`                                                         |
| Read aloud                        | **Settings › Chat**, **Speech synthesis**                                                                           | `/settings/agent/voice`                                                   |
| Dictation and recordings          | **Settings › Chat**, **Transcription**                                                                              | `/settings/agent`                                                         |
| The `media` tool                  | **Settings › Chat**, section **Models**: **Music**, **Image**, **Video**                                            | `/settings/agent/music`, `/settings/agent/image`, `/settings/agent/video` |
| Voice sessions                    | **Settings › Voice**                                                                                                | `/settings/voice/model`                                                   |
| Background tasks of the assistant | **Settings › Background tasks**, **LLM Model**                                                                      | `/settings/tasks/llm`                                                     |
| Memory                            | **Settings › Memory**, **Memory Model**                                                                             | `/settings/memory/model`                                                  |
| Embeddings                        | **Settings › Knowledge**, **Embedding model**                                                                       | `/settings/knowledge`                                                     |
| The Workspace editor              | **Settings › Editor**: **AI model**, **Image model**, **Voice model**                                               | `/settings/editor`                                                        |
| A bot                             | The bot's model row, see [Bots](BOTS.md)                                                                            |                                                                           |
| A background task                 | The task editor, see [Background tasks](TASKS.md)                                                                   |                                                                           |

In a workspace other than the default one, the chat model row has the switch **Use default model**. Turned off, the workspace keeps a chat model of its own.

When no speech, voice, image, video, audio or embedding model is chosen, the app takes the provider of the first model of that type marked `default` in its manifest, or else of the first model by name.

A chat, a bot or a task can also run on a coding agent instead of a model. Coding agents are not providers: they bring their own sign-in and are billed outside Kucedr. See [Coding agents](CODING.md).

### Model options

A model row in Settings shows the options of the chosen model, built from `metadata.inputs` of its manifest. They show only for a model with `documentationStatus: verified`; the same holds for the attachments a chat accepts and for the options of the `media` tool. Each option can stay at **Provider default**, and some sit under **Advanced**. The fields `max_tokens`, `maxOutputTokens`, `metadata`, `mip_opt_out`, `stream`, `stream_options`, `tool_choice` and `tools` never show: the app sets them itself.

## Effort

Effort is how much reasoning a chat model is asked to do. The levels are `none`, `instant`, `minimal`, `low`, `medium`, `high`, `xhigh` and `max`. A model offers the ones its manifest lists, as the choices of `reasoning.effort`, else `output_config.effort`, else `reasoning_effort` under `metadata.inputs`.

The slider sits at the bottom of the model list under **Effort**, in the prompt and on a bot's model row. Its first stop is **Automatic**: no level is picked. A model without levels shows **Effort unavailable for this model**. The level is remembered per model in the app's local storage, not in a settings file.

What is sent follows the manifest:

- With **Automatic**, a model marked `strict` gets no effort at all, and any other model with an effort mapping runs at `medium`.
- A model that lists `reasoning_effort` values and has no `effort` block is treated as strict and clamped.
- With `clampEffort`, a level the model does not offer is replaced by the nearest one it offers.

## Context and output limits

The context window decides when a chat is compacted and how long an answer may be. The app takes the first value it finds:

1. `metadata.contextWindow`.
2. The maximum, else the default, of an input named `context_window`, `context_length` or `max_context_tokens`.
3. `metadata.maxInputTokens`.
4. The same for an input named `max_input_tokens`, `input_token_limit` or `maximum_input_tokens`.
5. The provider's own model list, when it has a `modelsUrl`: the fields `context_length`, else `context_window`. It is read once per app run, without a key, with a 10-second limit, and tried again after 60 seconds when it fails.
6. For a local server whose manifest has `metadata.loadedContext`: the context the server runs the model with (`num_ctx`), asked from that server with a 2-second limit per request.

The output limit of a chat call is the first of:

1. An output option you set for the model (`max_output_tokens`, `max_completion_tokens`, `max_tokens`).
2. `metadata.defaultOutputTokens`, or the default of that input.
3. The model's declared maximum, but at most a quarter of the context window.
4. Nothing. The app sends no output limit and the provider's own applies. The `messages` protocol requires one, so there the app sends 8,192.

[Agent runtime](AGENT.md) describes compaction and the limits of a run.

## Streaming and waiting

Chat answers stream: text shows while the model writes. Three calls are taken whole instead, because nobody watches them: a run of one of the assistant's background tasks, the memory call and the relevance check of the bots' board.

A streamed call must start to answer within 20 seconds plus 1 millisecond per 100 characters of the request; otherwise the call fails. The limit does not apply to a provider that needs no key. A stream that breaks off before any text has shown is tried again, like other passing network errors (see [Agent runtime](AGENT.md)). If it keeps failing, or the connection breaks after text has shown, the chat shows "The connection to the model ended before the reply was complete. Try again." A stream that ends early without an error keeps its text, marked "This reply was cut off: the model reached its output limit or the connection ended."

What each provider is sent for prompt caching is in [Prompt cache](PROMPT_CACHE.md).

## Prices and cost

A model manifest can carry list prices in `metadata.pricing`, in USD: per 1M tokens for input, cached input, cache write and output, and per image, second, minute, 1M characters or request for other models. A price row has a date, may have a tier for long inputs (`above.inputTokens`) and may list earlier prices with the date each came into force. Cached input and cache write cost the input rate when the manifest gives no rate of their own.

Every model call is written to the chat's run log with its tokens and, when one can be worked out, its cost and how the cost was obtained:

| Shown as         | Meaning                                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------ |
| reported         | The provider's answer states the cost (`metadata.costUsdPath`).                                                          |
| gateway-reported | The same, from a model marked `gateway`.                                                                                 |
| your price       | Your own prices times the reported tokens.                                                                               |
| computed         | The list prices in force on that day times the reported tokens. A `media` call is computed per image, second or request. |
| estimated        | The list prices times an estimate, because the provider reported no usage.                                               |
| local model      | A model on this computer. No cost.                                                                                       |
| unknown          | No cost reported and no price to compute one.                                                                            |

A cost is stored with the prices it was computed from, so a later price change does not alter past calls.

### Your prices

A chat model's page in **Settings › Models** has **Your prices**: **Input price**, **Cached input price**, **Cache write price**, **Output price** and **In force from**, with **Save** and **Remove**. The prices are in USD per 1M tokens, from 0 to 10,000; input and output are required. They replace the list prices for calls the provider reports no cost for. Past calls keep the price they were computed with.

### Settings › Usage

`/settings/usage` is read-only and covers the current workspace, in USD. It reads the run log of every chat of the workspace.

- **Model spend** is the total, with the number of runs whose cost was reported and the number estimated from list prices. Computed, your-price and estimated costs all count as estimated there.
- **By month**, **By provider** and **By chat** list cost and tokens.
- **Monthly summary** has a **Month** selector and **Export CSV**. Each figure carries one of the words of the table above.
- Calls for compaction, subagents, memory, media and voice add their cost and tokens but are not counted as runs.
- Coding agents are listed apart as "`<agent>` (coding agent)", "billed externally", and never added to the spend.

The page reads again after a chat changes, at most every 10 seconds. The CSV has the columns `month`, `scope`, `name`, `calls`, `unknown_calls`, `input_tokens`, `output_tokens`, `cached_tokens`, `cache_write_tokens`, `reasoning_tokens`, `cost_usd` and `precision`. A cell that starts with `=`, `+`, `-` or `@` gets an apostrophe in front, so a spreadsheet does not run it as a formula.

The tokens and credits of a Kucedr account are a separate count, see [Kucedr account](CLOUD.md).

## The model list and favourites

Every place that picks a chat model uses one list. **Search models** matches the model's name, its id and the provider's name. The star on a row (**Add to favorites**, **Remove from favorites**) puts the model in the **Favorites** group at the top. Favourites are kept in the app's local storage, not in a settings file. Models from a live list stand under the heading the provider's manifest gives them. Where coding agents can answer too, a switch separates models from coding agents. With no match the list says **No matching models.**

## Search services

A web search service is a `services/<id>/manifest.json` of a plugin. The registry plugins are Brave and Tavily. The key is saved in **Settings › Services** (`/settings/services`) or under **Search** on the Providers page.

- The `search_web` tool exists only while at least one service is configured.
- It uses the first service by name that has a key. With more than one configured, the call can name another one in `engine`.
- `count` is 1 to 20 results, 5 by default.
- A search waits 20 seconds and reads at most 2,000,000 bytes of the answer.

The service's `metadata.search` tells the tool how to call it: `method`, `query`, `count`, `apiKeyHeader`, `apiKeyPrefix`, `resultsPath` and `descriptionField`. See [Provider contributions](plugins/providers.md) and [Tools](TOOLS.md).

## MCP servers, storage and vector databases

A provider plugin can also carry entries that are not models:

| Entry              | Registry plugins                                     | Where it shows                                                                                                            |
| ------------------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Remote MCP servers | GitHub, GitLab, Google, Microsoft, Notion and others | **Settings › MCP**, and **Default MCP** on the Providers page. See [MCP](MCP.md) and [Microsoft MCP setup](MICROSOFT.md). |
| Storage            | Cloudflare                                           | A preset in the storage form of the backup script, which works with any S3-compatible bucket. See [Backup](BACKUP.md).    |
| Vector databases   | Pinecone                                             | The plugin's page only.                                                                                                   |

The remote copy of the Knowledge index is not a provider. It runs through a `VECTOR` script with its own key; the bundled `vector-db` script falls back to the key of the Pinecone plugin when it has none. See [Knowledge vector service](KNOWLEDGE_VECTOR.md).

## Where Settings shows this

| Page                                                                                        | Route                 | What is there                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Settings › Plugins**                                                                      | `/settings/plugins`   | Install and enable provider plugins. A plugin's page has **Configuration** (key or sign-in) and **Models** with **Refresh models**.                                                       |
| **Providers**                                                                               | `/settings/providers` | Not in the sidebar. Keys and sign-ins of all model providers, the Custom provider, **Search**, **Default MCP**.                                                                           |
| **Settings › Models**                                                                       | `/settings/models`    | A read-only list of the models of enabled plugins, by type. A model's page has **Details**, **Operations**, **Attachments**, **Supported inputs** and, for a chat model, **Your prices**. |
| **Settings › Chat**, **Voice**, **Background tasks**, **Memory**, **Knowledge**, **Editor** | See the table above   | The model for each job.                                                                                                                                                                   |
| **Settings › Services**                                                                     | `/settings/services`  | Web search services and their keys.                                                                                                                                                       |
| **Settings › Usage**                                                                        | `/settings/usage`     | Cost and tokens.                                                                                                                                                                          |
| **Settings › Privacy**                                                                      | `/settings/privacy`   | **Configured data destinations** and **Kept by providers**.                                                                                                                               |

## Implementation reference

| Subject                                                       | Code                                                                                                                                                                   |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Catalogue, plugin providers, your own manifests               | `src/main/models.ts`                                                                                                                                                   |
| Plugin folder to provider                                     | `src/main/plugins/plugins_provider.ts`, `src/main/plugins/plugins_models_read.ts`, `src/main/plugins/plugins_services_read.ts`                                         |
| Manifest checks and types                                     | `src/shared/providers/validation.ts`, `src/shared/providers/pricing.ts`, `src/shared/model_types.ts`, `src/shared/provider_types.ts`                                   |
| Adapters per model type                                       | `src/main/models/adapters`                                                                                                                                             |
| Saving keys, base URLs, live model lists, the Custom provider | `src/main/ipc/provider.ts`, `src/main/settings_store.ts`, `src/main/plugins/plugins_settings.ts`, `src/main/providers`                                                 |
| Which model does which job                                    | `src/main/agent/agent_profiles.ts`, `src/main/agent/agent_store.ts`, `src/main/models/selection.ts`                                                                    |
| Effort                                                        | `src/shared/effort.ts`, `src/shared/resolve_effort.ts`, `src/renderer/src/components/model-effort.tsx`                                                                 |
| Context and output limits                                     | `src/shared/model_context.ts`, `src/main/models/context.ts`, `src/main/models/live.ts`, `src/main/models/loaded.ts`, `src/main/agent/runner/run_model_output_limit.ts` |
| Chat calls, streaming, first-piece limit                      | `src/main/models/adapters/llm/llm_model.ts`, `src/main/models/adapters/llm/whole.ts`                                                                                   |
| Prices and cost                                               | `src/main/models/adapters/llm/price.ts`, `src/main/models/adapters/llm/rates.ts`, `src/main/models/pricing/unit.ts`, `src/main/agent/tools/media/cost.ts`              |
| Usage report and CSV                                          | `src/main/agent/session/spend_report.ts`, `src/shared/spend_csv.ts`, `src/renderer/src/pages/settings/pages/usage`                                                     |
| Model tools from `metadata.operations`                        | `src/main/agent/tools/model/tools.ts`                                                                                                                                  |
| Model list, favourites                                        | `src/renderer/src/components/model-provider-select.tsx`, `src/renderer/src/hooks/favorites.ts`                                                                         |
| Providers page, Models pages                                  | `src/renderer/src/pages/settings/pages/providers`, `src/renderer/src/pages/settings/pages/models`                                                                      |
| Web search                                                    | `src/main/search`, `src/main/agent/tools/web/search_web.ts`                                                                                                            |
