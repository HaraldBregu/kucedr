# Dynamic Providers — Manifest Contract

Everything Kucedr knows about a model provider comes from manifests. This page lists the rule the code follows, the manifest fields it reads, and the protocol ids a model can declare. See [Provider contributions](plugins/providers.md) for the plugin folders and [Provider Reference](PROVIDERS.md) for what runs today.

## Rule

`src` contains no provider names, provider ids, model names or model ids for models, search or embeddings. That includes literals, lists, defaults, branches (`provider.id === 'x'`, `modelId === 'y'`, `startsWith('gemini-')`, `/deepseek/i`), record keys, file names and error strings. Everything provider- or model-specific comes from plugin manifests:

- `<plugin>/manifest.json`: the provider level, with title, website, icon, `order`, `iconFullBleed`, `retention` and `settings.inputSchema`.
- `<plugin>/models/<model>/manifest.json`: the model level, with `type`, `url`, `default`, `location`, `authentication`, `sampleRate` and `metadata`.

Code that implements a wire protocol stays in code. It is **selected** by `metadata.protocol` from a registry keyed by protocol id. Protocol ids, file names and identifiers name the wire shape (`chat-completions`, `messages`, `responses`, `live`, `bidi`, …), never a vendor. Adapters do not branch on provider or model ids or embed model lists; the one exception is `speech-synthesizer`, whose default voice depends on the model id. A behaviour that differs per model is a manifest field. Error messages use the provider's name (`ResolvedProvider.name`, `PublicProvider.name`) and the model's `name`.

A model whose `protocol` is missing or unknown is not dropped at load. Using it fails with "`<model name>` (`<provider name>`) declares no supported protocol." The only code default is `chat-completions` for a provider without a manifest, which is the custom OpenAI-compatible endpoint.

Exceptions that stay as literals:
- SDK package names in imports (`openai`, `@anthropic-ai/sdk`).
- Wire field names and values a protocol defines (`prompt_tokens_details`, a header's name, the `type` a socket protocol expects).
- The format tags on `reasoning_item` and `provider_item` (`'openai' | 'anthropic' | 'deepseek'`), which are stored in users' session files. Code emits and reads them as format tags and chooses one by protocol or flag, never by provider id.
- Features that belong to one product: the built-in coding agents (`src/main/coding`), Google Drive, which uses the OAuth client of the `google` plugin, the tenant of the Microsoft MCP servers, and realtime voice with a Kucedr account, which connects to OpenAI's address.

## Fields

Every field is optional unless stated. The types are in `src/shared/model_types.ts` and `src/shared/provider_types.ts`, the checks in `src/shared/providers/validation.ts`.

### Provider manifest (`manifest.json`)
| Field | Meaning |
|---|---|
| `title` | Required. The provider's name in the UI and in error messages. |
| `website` | Plugin website, `https` only. |
| `authentication` | `api-key`, `oauth2`, `eulogin`, `account` or `none`. `eulogin` signs in through the browser with `authorizeUrl` and `tokenUrl`, `account` uses the Kucedr account and is accepted only from a plugin that comes with the app, `none` needs no key. |
| `order` | Display rank in provider lists. Lower comes first, and providers without it follow. |
| `iconFullBleed` | For icon artwork that fills the avatar without inner padding; no page uses it yet. |
| `retention` | What the provider says it keeps, and for how long, as one or two sentences. Shown beside the provider in Settings → Privacy → Configured data destinations. |
| `settings.inputSchema.properties.apiKey` | The key field on the plugin's page. `format: "password"` makes the saved value encrypted. |
| `settings.inputSchema.properties.baseUrl` | A base URL field for the provider on the Providers page (`title`, `description`, `format: "uri"`, `pattern`, `examples`, `errorMessage`). The value is checked but not saved: only the custom provider keeps a base URL of its own. |

`apiKeyUrl`, `baseUrl`, `modelsUrl`, `modelUrl`, `authorizeUrl` and `tokenUrl` may also stand in a model manifest. They are copied from the first model with a `modelsUrl`, or else the first model, and the provider's own fields win.

The plugin manifest is strict: an older app refuses a plugin with a field it does not know. A plugin that uses a newer field sets `minAppVersion`.

### Model manifest (`models/<model>/manifest.json`)
| Field | Meaning |
|---|---|
| `id`, `name` | Required. The last part of `id` equals the folder name. |
| `type` | Required. The capability, see [Model types](PROVIDERS.md#model-types). |
| `url` | Required, except for a `coding-agent-model`. API base for the model when the user has not set a provider base URL. |
| `location` | Required: `remote` or `local`. |
| `authentication` | Required, one of the values above. |
| `default` | This model's provider is the default for its capability when nothing is configured. With several, the first by name is used. |
| `apiTypes`, `realtime`, `sampleRate` | Speech to text: `batch` and `stream` support, whether the model streams live, and the audio sample rate in Hz. |
| `discoveryOnly`, `discoveryUrl` | The entry stands for models listed from the provider's API. `discoveryUrl` lists the models of a type other than chat. |
| `metadata.protocol` | Wire protocol id; selects the adapter. A discovery-only manifest carries it for the listed models. |
| `metadata.documentationUrl` | The provider page that documents the model. |
| `metadata.documentationStatus` | `verified` when the inputs were checked against that page. Attachments, model settings and the `media` tool's options are offered only for verified models. |
| `metadata.promptAttachments` | Required for the two chat types: the images and documents the model accepts, with MIME types, extensions and limits. |
| `metadata.contextWindow`, `metadata.maxInputTokens`, `metadata.contextWindowDocumentationUrl` | Limits of the model and the page that states them. |
| `metadata.defaultOutputTokens`, `metadata.outputTokensField` | The output limit when the user set none, and the request field it goes into (`max_tokens` or `max_completion_tokens`). |
| `metadata.loadedContext` | `{ runningPath, parametersPath }`: two paths on the provider's host that report the context a local model runs with. |
| `metadata.pricing`, `metadata.costUsdPath`, `metadata.gateway` | List prices with their date; the response path that reports a call's cost in USD; whether a gateway reports that cost for the provider. |
| `metadata.operations` | Endpoints offered as agent tools: `{ <name>: { endpoint, description, inputSchema } }`. |
| `metadata.socketUrl` | WebSocket endpoint for socket protocols; `{key}` is filled from request options, then input defaults. |
| `metadata.requestDefaults` | Request values merged under the user's options. Chat, realtime voice, image, video and audio models read it. |
| `metadata.unsupportedOptions` | Chat: names of request options the model refuses; they are removed before the call. |
| `metadata.keepLess` | Chat: request values deep-merged over the user's options when "Ask providers to keep less" is on in Settings → Privacy (e.g. `{ "provider": { "data_collection": "deny" } }`). The switch is shown only while an installed chat model or a provider's discovery entry declares it. |
| `metadata.baseUrlRule` | `{ pattern, example? }`, a case-insensitive regex tested against the provider's base URL. Speech to text uses the model's `url` unless the base URL matches, text to speech uses it when the base URL matches, and embedding refuses a base URL whose origin does not match. |
| `metadata.effort` | Chat: `{ path, map?, set?, setWhenPresent?, unset?, strict? }`, where and how a reasoning effort is written into the request. With no block, a model whose `inputs` list the levels of `reasoning_effort` gets the picked one there, as with `strict` and `clampEffort`; every other model gets none. `strict` means the app sends only an effort the model declares and never a default one. |
| `metadata.clampEffort` | Chat: replaces an effort the model does not offer with the closest one it does. |
| `metadata.cache` | Chat: `{ readTokens?, writeTokens?, sessionKey?, sessionHeader?, breakpoints?, deferTools? }` (see `PROMPT_CACHE.md`). |
| `metadata.dsml`, `metadata.reasoningContent` | Chat: DSML tool parsing; `reasoning_content` round-trip. |
| `metadata.documentPart` | Chat: content-part type for PDF attachments (e.g. `pdf_url`); enables documents. |
| `metadata.endpoint`, `metadata.apiModelId`, `metadata.promptField` | Submit path, wire model id and prompt field name when they differ from the protocol's own. `{model}` in `endpoint` becomes the wire model id. |
| `metadata.inputTemplates`, `metadata.concurrency` | Embedding: `{ query?, document? }` prefixes with `{text}`; how many requests the provider accepts at the same time while indexing. |
| `metadata.discoveryInputs`, `metadata.families` | Discovery-only manifests: inputs for the listed models, and `[{ match, metadata }]`, metadata merged for listed model ids containing `match`. |
| `metadata.inputs.<key>` | The request fields the model supports, as a JSON Schema subset, plus `exclusive` (setting one property clears its siblings), `conflicts` (inputs cleared when this one is set) and `maxItems` (embedding: texts per request). Defaults (`default`, first `enum`) are the source of default voices, languages and formats; some text-to-speech adapters fall back to a built-in format or voice. |

`metadata.harness`, `metadata.inputs.<key>.role` and `metadata.inputs.<key>.hidden` are in the types, but no code reads them.

## Protocol ids

`metadata.protocol` picks the adapter from the registry for the model's capability.

| Capability | Registry in `src/main/models/adapters` | Ids |
|---|---|---|
| Chat | `llm/llm_model.ts` | `messages`, `responses`, `chat-completions` |
| Speech to text | `stt/stt_factory.ts` | `transcriptions`, `transcriptions-intent`, `transcriptions-form`, `transcription-session`, `listen`, `listen-v2`, `speech-to-text`, `speech-to-text-header`, `stt`, `stt-websocket`, `interactions`, `paas-transcriptions`, `multimodal-generation`, `duplex-asr` |
| Text to speech | `tts/tts_factory.ts` | `audio-speech`, `text-to-speech`, `text-to-dialogue`, `text-to-dialogue-stream`, `tts`, `tts-bytes`, `tts-bytes-2026-08-14`, `speak`, `generate-content`, `generate-content-voice`, `t2a`, `jobs`, `speech-synthesizer` |
| Audio | `tta/tta_factory.ts` | `music`, `sound-generation`, `interactions`, `task`, `jobs`, `music-generation`, `text-to-audio-form` |
| Video | `ttv/ttv_protocols.ts` | `videos`, `videos-async`, `polling-url`, `long-running`, `interactions`, `task`, `jwt-task`, `generations`, `video-generation`, `video-generation-content`, `jobs`, `sync`, `video-synthesis`, `versioned-tasks` |
| Image | `tti/tti_protocols.ts` | `images`, `images-sdk`, `images-url`, `generate-content`, `polling-url`, `polling-url-references`, `api-key`, `image-request`, `jwt-task`, `jwt-task-image-list`, `image-generation`, `generations`, `multimodal-generation`, `form-image` |
| Embedding | `embedding/embedding_factory.ts` | `embeddings`, `embeddings-task`, `embeddings-input-type`, `embed-types`, `embed-text`, `batch-embed-contents` |
| Realtime voice | `realtime_voice/realtime_voice_factory.ts` | `realtime`, `realtime-flat`, `realtime-beta`, `live`, `bidi`, `agent` |

An API that matches one of these shapes needs only a plugin. A new shape needs an adapter and an entry in the registry.
