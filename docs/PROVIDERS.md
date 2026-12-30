# Provider Reference

A provider is a service that runs models, web search, remote MCP servers or file storage. This page lists what Kucedr can run, how a provider is connected, and which registry plugins cover each model type.

The models a provider offers change with every plugin release, so they are not listed here. **Settings → Models** lists every model of the installed plugins, and the [plugins registry](https://github.com/Kucedr/plugins-registry) holds the manifests.

Related guides:

- [Dynamic providers](DYNAMIC_PROVIDERS.md): the manifest fields and the protocol ids.
- [Provider contributions](plugins/providers.md): how a plugin folder becomes a provider.
- [Microsoft MCP setup](MICROSOFT.md): app registration for the Microsoft MCP servers.
- [Account and cloud architecture](CLOUD.md) and [Backup](BACKUP.md): accounts and folder backup.

## Where providers come from


| Source | Contents |
| --- | --- |
| `resources/plugins/kucedr` | Built in. Chat, speech, realtime voice and image models that run with a Kucedr account and need no API key. |
| `~/.kucedr/plugins/<id>` | Provider plugins installed from **Settings → Plugins** or during setup. |
| `~/.kucedr/providers/<id>/manifest.json` | Providers you write yourself. They load last, so one with the same normalized ID replaces the plugin's provider. The folder is watched for changes. Settings has no page to add one. |
| Custom provider | One OpenAI-compatible chat endpoint with its own base URL and key. |

## Connect a provider

See [Settings UI](ui/SETTINGS.md) for the complete Settings navigation.

1. Open **Settings → Plugins** and install the provider's plugin.
2. Open the plugin and save its API key under **Configuration**. A provider with EU Login shows a sign-in instead, and the built-in Kucedr provider uses the Kucedr account. A local provider such as Ollama needs no key. xAI's plugin has no key field, so save its key on the **Providers** page.
3. Choose the models. **Settings → Chat** has the chat, compaction, speech synthesis, transcription, music, image and video models. Realtime voice is in **Settings → Voice**, scheduled work in **Settings → Background tasks**, memory in **Settings → Memory** and embeddings in **Settings → Knowledge**.
4. Save a web search key in **Settings → Services**.

The **Providers** page shows the same model and search keys on one page, together with the custom provider and the default MCP servers. Open it from the command menu. When a chat model has no key, or the provider refuses the saved one, the chat shows a card to enter it and try again.

### Credentials

| Saved from | File |
| --- | --- |
| A plugin's page, **Settings → Services**, a search key on the Providers page | `~/.kucedr/plugins/settings.json` |
| A model key on the Providers page, setup, the card in a chat, EU Login | `~/.kucedr/providers/settings.json` |

Keys are encrypted with secure device storage in both files, and a new key is refused when secure storage is unavailable. A key entered under Settings → Providers or in the chat replaces the one saved on the plugin's page, and a reset there removes it. The window receives only a hint: the last four characters of a longer key.

Requests, attachments and the key are sent to the provider when Kucedr calls it. The provider's billing, quotas, regional availability, safety rules and data retention apply. Settings → Privacy shows what a provider says it keeps when its manifest declares `retention`.

Deepgram uses the audio and text it receives to improve its models unless a request opts out. Kucedr sends `mip_opt_out` with every request. Deepgram says since 5 March 2026 that this does not change the listed rates of its Pay as you Go and Growth plans; other contracts may say otherwise.

### Custom provider

The custom provider has the reserved ID `custom` and runs chat models only. It needs a base URL and a key, speaks Chat Completions, and lists its models from `<base URL>/models`.

- `https://` is accepted for any host.
- `http://` is accepted for this computer. For a host on the local network the app first asks, because the key and the messages travel unencrypted. For any other host it is refused.

## Model types

The type is the `type` of a model manifest. A model runs when its `metadata.protocol` names an adapter of that type. A model with a missing or unknown protocol is still listed, and using it fails with "`<model>` (`<provider>`) declares no supported protocol."

| Type | Used for | Adapters in `src/main/models/adapters` |
| --- | --- | --- |
| `large-language-model` | Chat, bots, tasks, memory, compaction, the Workspace editor | `llm` |
| `speech-to-text-model` | Recorded and live transcription | `stt` |
| `text-to-speech-model` | Read aloud, voice in the Workspace editor | `tts` |
| `realtime-voice-model` | Voice sessions | `realtime_voice` |
| `text-to-image-model` | The `media` tool, kind `image`, and the Workspace editor | `tti` |
| `text-to-video-model` | The `media` tool, kind `video` | `ttv` |
| `text-to-audio-model` | The `media` tool, kind `sound` | `tta` |
| `embedding-model` | Knowledge indexing and search | `embedding` |
| `decision-model`, `code-completion-model` | Agent tools, see [Decision and code completion](#decision-and-code-completion) | None |
| `research-chat-model` | Listed in Settings → Models, not selectable | None |
| `coding-agent-model` | Nothing. The coding agents are built in: [`harnesses.ts`](../src/main/coding/harnesses.ts) | None |

The tables below name the plugins in the registry that offer each type. The registry is the current list.

### Chat and research

| Protocol | Registry plugins |
| --- | --- |
| `messages` | Anthropic |
| `responses` | OpenAI |
| `chat-completions` | Cheaper Inference, DeepSeek, EU (Genesis), FreeAI, Google, Hugging Face, Inception, IteraCompute, Kimi, MiniMax, Mistral AI, Ollama, OpenRouter, Venice, xAI |

Cheaper Inference, EU, Hugging Face, IteraCompute, Ollama, OpenRouter and Venice list their chat models from the provider's API. Kucedr saves each list in `~/.kucedr/cache/models/<provider>.json` and reads it again with **Refresh models** on the plugin's page. After a failed read it waits an hour before it tries again by itself, unless the key or the sign-in changes.

A saved chat whose model left the catalog fails with "The model "X" is no longer offered by `<provider>`. Choose another model."

### Speech to text

Recorded and live transcription have separate selections. A model declares what it supports in `apiTypes`: `batch` for recorded audio, `stream` for live audio. The adapter must support it too:

| Protocol | Recorded | Live |
| --- | --- | --- |
| `transcriptions`, `transcriptions-intent`, `listen`, `listen-v2`, `speech-to-text`, `stt`, `stt-websocket` | Yes | Yes |
| `transcriptions-form`, `speech-to-text-header`, `interactions`, `paas-transcriptions`, `multimodal-generation` | Yes | No |
| `transcription-session`, `duplex-asr` | No | Yes |

| Registry plugin | Recorded | Live |
| --- | --- | --- |
| Deepgram, ElevenLabs, OpenAI, xAI | Yes | Yes |
| Google, MiniMax, Mistral AI | Yes | No |

Mistral AI also lists live models, but they declare no protocol.

### Text to speech

Registry plugins: Deepgram, ElevenLabs, Google, MiniMax, OpenAI and xAI. Mistral AI lists speech models that declare no protocol.

### Realtime voice

| Protocol | Tools in a session | Registry plugins |
| --- | --- | --- |
| `realtime` | Yes | OpenAI |
| `realtime-flat` | Yes | xAI |
| `realtime-beta` | Yes | None |
| `live` | No | OpenAI |
| `bidi` | Yes | Google |
| `agent` | Yes | Deepgram |

### Image

Registry plugins: Google, MiniMax, OpenAI and xAI.

### Video

Registry plugins: Google, MiniMax and xAI. Adapters exist for more protocols than these plugins use, so a plugin for another video provider needs only a manifest when its API has one of the [listed shapes](DYNAMIC_PROVIDERS.md#protocol-ids).

### Audio and sound effects

Registry plugins: ElevenLabs, Google and MiniMax. Google also lists a realtime music model that declares no protocol.

### Embeddings

Registry plugins: Google, Mistral AI and OpenAI. Knowledge sends document text and search queries to the provider only while **Allow embedding access** is on, and a changed provider, model, endpoint or account needs that consent again.

### Decision and code completion

These models have no adapter. Each entry in the model's `metadata.operations` becomes an agent tool that posts to that endpoint of the provider with the saved key. The registry plugin is Inception.

## Search, MCP and storage

| Area | Registry plugins | Set up in |
| --- | --- | --- |
| Web search | Brave, Tavily | **Settings → Services** |
| Remote MCP servers | GitHub, GitLab, Google, Microsoft, Notion and others | **Settings → MCP Servers** |
| Backup storage | Cloudflare, which no page shows | **Settings → Scripts → Backup S3**, for any S3-compatible bucket; see [Backup](BACKUP.md) |

The `search_web` tool calls a service as its `metadata.search` describes. It uses the first service with a saved key unless the call names another one.

The remote copy of the Knowledge index is not a provider. It runs through a `VECTOR` script with its own key, or with the one of the Pinecone plugin when it has none, see [Knowledge vector service](KNOWLEDGE_VECTOR.md). A `vector_databases` entry in a plugin, such as Pinecone's, is listed on the plugin's page only.

## Source of truth

- Manifest schema and validation: [`src/shared/providers/validation.ts`](../src/shared/providers/validation.ts)
- Metadata fields: [`src/shared/model_types.ts`](../src/shared/model_types.ts)
- Catalog loading and local overrides: [`src/main/models.ts`](../src/main/models.ts)
- Plugin to provider: [`src/main/plugins/plugins_provider.ts`](../src/main/plugins/plugins_provider.ts)
- Runtime adapters: [`src/main/models/adapters`](../src/main/models/adapters)
- Credentials: [`src/main/providers`](../src/main/providers) and [`src/main/plugins/plugins_settings.ts`](../src/main/plugins/plugins_settings.ts)
- Web search: [`src/main/search`](../src/main/search)
