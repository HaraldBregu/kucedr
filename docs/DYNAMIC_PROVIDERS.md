# Dynamic providers: the manifest contract

Everything Kucedr knows about a model provider comes from manifests. This page lists the rule the code follows, the manifest fields it reads, and the protocol ids a model can declare, by model kind. It is for someone who writes a provider plugin or an adapter. See [Provider contributions](plugins/providers.md) for the plugin folders and [Providers](PROVIDERS.md) for what runs today and how a user connects it.

## Rule

`src` contains no provider names, provider ids, model names or model ids for models, search or embeddings. That includes literals, lists, defaults, branches (`provider.id === 'x'`, `modelId === 'y'`, `startsWith('gemini-')`, `/deepseek/i`), record keys and error strings. Everything provider- or model-specific comes from plugin manifests:

- `<plugin>/manifest.json`: the provider level, with title, website, icon, `order`, `iconFullBleed`, `retention` and `settings.inputSchema`.
- `<plugin>/models/<model>/manifest.json`: the model level, with `type`, `url`, `default`, `location`, `authentication`, `sampleRate` and `metadata`.

Code that implements a wire protocol stays in code. It is **selected** by `metadata.protocol` from a registry keyed by protocol id. Protocol ids name the wire shape (`chat-completions`, `messages`, `responses`, `live`, `bidi`, …), never a vendor. Adapters do not branch on provider or model ids or embed model lists; the one exception is `speech-synthesizer`, whose default voice depends on the model id. A behaviour that differs per model is a manifest field. Error messages use the provider's name (`ResolvedProvider.name`, `PublicProvider.name`) and the model's `name`.

A model whose `protocol` is missing or unknown is not dropped at load. Using it fails with "`<model name>` (`<provider name>`) declares no supported protocol." The only code default is `chat-completions` for a provider without a manifest, which is the Custom provider.

Exceptions that stay as literals:

- SDK package names in imports (`openai`, `@anthropic-ai/sdk`).
- Wire field names and values a protocol defines (`prompt_tokens_details`, a header's name, the `type` a socket protocol expects).
- The format tags on `reasoning_item` and `provider_item` (`'openai' | 'anthropic' | 'deepseek' | 'google'`), which are stored in users' session files. Code emits and reads them as format tags and chooses one by protocol or flag, never by provider id.
- Features that belong to one product: the built-in coding agents (`src/main/coding`), Google Drive, which uses the OAuth client of the `google` plugin, the tenant of the Microsoft MCP servers, which is a setting of the `microsoft` plugin, the remote Knowledge index, which falls back to the key of the `pinecone` plugin, the opt-out note in **Settings › Privacy**, which shows for the `deepgram` plugin, and realtime voice with a Kucedr account, which connects to OpenAI's address.
- The search engines the browser pane offers for its address bar (`src/shared/engines.ts`). They are not providers.

## Fields

Every field is optional unless stated. The types are in `src/shared/model_types.ts` and `src/shared/provider_types.ts`, the checks in `src/shared/providers/validation.ts` and `src/shared/providers/pricing.ts`.

### Provider level of a plugin (`manifest.json`)

| Field | Meaning |
|---|---|
| `title` | Required. The provider's name in the UI and in error messages. The plugin's `id` is the provider id. |
| `website` | Plugin website, `https` only. |
| `authentication` | `api-key`, `oauth2`, `eulogin`, `account` or `none`. `eulogin` signs in through the browser with `authorizeUrl` and `tokenUrl`, `account` uses the Kucedr account and is accepted only from a plugin that comes with the app, `none` needs no key. `oauth2` is accepted, but a model provider has no OAuth sign-in. |
| `order` | Display rank in provider lists, a whole number from 0. Lower comes first, and providers without it follow. |
| `iconFullBleed` | For icon artwork that fills the avatar without inner padding; no page uses it yet. |
| `retention` | What the provider says it keeps, and for how long, as one or two sentences. Shown beside the provider in **Settings › Privacy**, **Configured data destinations**. |
| `settings.inputSchema.properties.apiKey` | The key field on the plugin's page. `format: "password"` makes the saved value encrypted. A key typed on the Providers page, in setup or in a chat is saved in this field. |
| `settings.inputSchema.properties.baseUrl` | A base URL field for the provider on the Providers page (`title`, `description`, `format: "uri"`, `pattern`, `examples`, `errorMessage`). The typed value is checked, saved, and used for the provider's calls in place of the manifest's. |

`apiKeyUrl`, `baseUrl`, `modelsUrl` and `modelUrl` may stand at the provider level or in a model manifest. They are copied from the first model with a `modelsUrl`, or else the first model, and the provider's own fields win. `authorizeUrl` and `tokenUrl` are read from a model manifest only, and both must be `https`.

The plugin manifest is strict: an older app refuses a plugin with a field it does not know. A plugin that uses a newer field sets `minAppVersion`.

### Model manifest (`models/<model>/manifest.json`)

| Field | Meaning |
|---|---|
| `id`, `name` | Required. The last part of `id`, split at `/` or `:`, equals the folder name. |
| `type` | Required. The capability, see [Model types](PROVIDERS.md#model-types). |
| `url` | Required, except for a `coding-agent-model`. API base for the model when the user has not set a provider base URL. |
| `location` | Required: `remote` or `local`. |
| `authentication` | Required, one of the values above. |
| `default` | This model's provider is the default for its capability when nothing is configured. With several, the first by name is used. |
| `apiTypes`, `realtime`, `sampleRate` | Speech to text: `batch` and `stream` support, whether the model streams live, and the audio sample rate in Hz. |
| `discoveryOnly`, `discoveryUrl` | The entry stands for models listed from the provider's API and is not itself in the model list. `discoveryUrl` lists the models of a type other than chat. |
| `metadata.protocol` | Wire protocol id; selects the adapter. A discovery-only manifest carries it for the listed models. |
| `metadata.description`, `metadata.documentationUrl` | A description for the model's page, and the provider page that documents the model. |
| `metadata.documentationStatus` | `verified` when the inputs were checked against that page. Attachments, model settings, the `media` tool's options and the choice of voice of a realtime voice model exist only for verified models. |
| `metadata.promptAttachments` | Required for the two chat types: the images, documents, audio and video the model accepts. Each entry has `kind`, `mimeTypes`, `extensions` (lower case, with the dot) and the optional limits `maxFiles`, `maxBytes` and `maxTotalBytes`. A chat uses only the image and document entries. |
| `metadata.contextWindow`, `metadata.maxInputTokens`, `metadata.contextWindowDocumentationUrl` | Limits of the model and the page that states them. |
| `metadata.defaultOutputTokens`, `metadata.outputTokensField` | The output limit when the user set none, and the request field it goes into (`max_tokens` or `max_completion_tokens`). |
| `metadata.loadedContext` | `{ runningPath, parametersPath }`: two paths on the provider's host that report the context a local model runs with. |
| `metadata.pricing`, `metadata.costUsdPath`, `metadata.gateway` | List prices with their date; the response path that reports a call's cost in USD; whether a gateway reports that cost for the provider. See [Pricing](#pricing). |
| `metadata.operations` | Endpoints offered as agent tools: `{ <name>: { endpoint, description, inputSchema } }`, all three required. The endpoint is a path that starts with `/`. |
| `metadata.socketUrl` | WebSocket endpoint for socket protocols; `{key}` is filled from request options, then input defaults. |
| `metadata.requestDefaults` | Request values merged under the user's options. Chat, realtime voice, image, video and audio models read it. |
| `metadata.unsupportedOptions` | Chat: names of request options the model refuses; they are removed before the call. |
| `metadata.keepLess` | Chat: request values deep-merged over the user's options when **Ask providers to keep less** is on in **Settings › Privacy** (e.g. `{ "provider": { "data_collection": "deny" } }`). The switch is shown only while an installed chat model or a provider's discovery entry declares it. |
| `metadata.baseUrlRule` | `{ pattern, example? }`, a case-insensitive regex tested against the provider's base URL. Speech to text uses the model's `url` unless the base URL matches, text to speech uses it when the base URL matches, and embedding refuses a base URL whose origin does not match. |
| `metadata.effort` | Chat: `{ path, map?, set?, setWhenPresent?, unset?, strict? }`, where and how a reasoning effort is written into the request. With no block, a model whose `inputs` list the levels of `reasoning_effort` gets the picked one there, as with `strict` and `clampEffort`; every other model gets none. `strict` means the app sends only an effort the model declares and never a default one. |
| `metadata.clampEffort` | Chat: replaces an effort the model does not offer with the closest one it does. |
| `metadata.cache` | Chat: `{ readTokens?, writeTokens?, sessionKey?, sessionHeader?, breakpoints?, deferTools? }`, see [Prompt cache](PROMPT_CACHE.md). |
| `metadata.dsml`, `metadata.reasoningContent` | Chat: DSML tool parsing; `reasoning_content` round-trip (`roundtrip`). |
| `metadata.documentPart` | Chat: content-part type for PDF attachments (e.g. `pdf_url`); enables documents on `chat-completions`. |
| `metadata.endpoint`, `metadata.apiModelId`, `metadata.promptField` | Submit path, wire model id and prompt field name when they differ from the protocol's own. `{model}` in `endpoint` becomes the wire model id. |
| `metadata.inputTemplates`, `metadata.concurrency` | Embedding: `{ query?, document? }` prefixes with `{text}`; how many requests the provider accepts at the same time while indexing. |
| `metadata.discoveryInputs`, `metadata.families` | Discovery-only manifests: inputs for the listed models, and `[{ match, metadata }]`, metadata merged for listed model ids containing `match`. |
| `metadata.inputs.<key>` | The request fields the model supports, as a JSON Schema subset, plus `exclusive` (setting one property clears its siblings), `conflicts` (inputs cleared when this one is set) and `maxItems` (embedding: texts per request). Defaults (`default`, first `enum`) are the source of default voices, languages and formats; some text-to-speech adapters fall back to a built-in format or voice. |

`metadata.harness`, `metadata.inputs.<key>.role` and `metadata.inputs.<key>.hidden` are in the types, but no code reads them.

### Pricing

`metadata.pricing` holds rates in USD. Token rates are per 1M tokens, the others per unit.

| Field | Meaning |
|---|---|
| `date` | Required, `YYYY-MM-DD`: the day the prices were read from the provider's page. |
| `url` | The provider's price page. |
| `input`, `cachedInput`, `cacheWrite`, `output` | Text tokens. Cached input and cache write cost the input rate when left out. |
| `audioInput`, `cachedAudioInput`, `audioOutput`, `imageInput`, `cachedImageInput`, `imageOutput` | Audio and image tokens. |
| `characters`, `minute`, `second`, `image`, `request` | Per 1M characters, per minute, per second, per image, per request. |
| `above` | A tier for long inputs: `inputTokens` (required) and the rates for the whole call when its input exceeds that number. |
| `from`, `earlier` | The day these prices came into force, and a list of earlier price rows with their own dates. |

A rate is a number from 0, and a pricing block needs at least one rate.

### Provider manifest in the providers folder

A file `<app data>/providers/<folder>/manifest.json` describes a whole provider in one file, in the shape a plugin is turned into. It is checked with the same function, loads after the plugins, and replaces a plugin's provider with the same id. [Providers](PROVIDERS.md#your-own-manifests) says what works for such a provider.

| Field | Meaning |
|---|---|
| `providerId`, `providerName` | Required. |
| `authentication`, `apiKeyUrl`, `baseUrl`, `modelsUrl`, `modelUrl`, `authorizeUrl`, `tokenUrl`, `order`, `retention` | As above. The URLs are `http(s)`, the two sign-in URLs `https`. |
| `icon_light_url`, `icon_dark_url`, `images_url` | Icon paths under `/images/` or `/assets/`; `images_url` can only be `/images`. |
| `settings` | A list of `{ key, label, type, required }` with `type` `text` or `password`. |
| `models` | A list of model manifests as in the table above. |
| `web_search`, `mcp_servers`, `vector_databases` | Lists of service entries, each with `id`, `name`, `url` and `authentication`; an MCP server also needs `scopes`. The old keys `services` and `databases` are refused. |
| `storage` | One object: `id`, `name`, `authentication: "s3-access-key"`, `metadata.protocol: "s3"` and the optional `region`, `endpointTemplate` and `forcePathStyle`. |

## Protocol ids

`metadata.protocol` picks the adapter from the registry for the model's capability. The same id can exist for several capabilities and names a different adapter in each.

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

The tables below say what each id calls. Paths are relative to the base URL unless they start with `/`. An HTTP call sends the key in an `Authorization: Bearer` header unless the row names another one.

### Chat (`llm`)

| Id | Client | Notes |
|---|---|---|
| `messages` | `@anthropic-ai/sdk`, Messages | Always sends `max_tokens`, 8,192 when no limit is known. Accepts PDF documents. |
| `responses` | `openai`, Responses | Sends `store: false` and asks for the encrypted reasoning items. Accepts PDF documents. |
| `chat-completions` | `openai`, Chat Completions | The output limit goes into the field `outputTokensField` names. PDF documents only with `documentPart`. Asks for usage in the stream unless the option is listed as unsupported. |

### Speech to text (`stt`)

| Id | File | Recorded | Live | Call |
|---|---|---|---|---|
| `transcriptions`, `transcriptions-intent` | `stt_transcriptions.ts` | Yes | Yes | The `openai` client's audio transcription. Live: a socket at `metadata.socketUrl`, or else at `realtime` with the model in the query; the second id sends `intent=transcription` there instead. |
| `transcriptions-form` | `stt_form.ts` | Yes | No | Multipart POST to `audio/transcriptions`. |
| `transcription-session` | `stt_session.ts` | No | Yes | A socket at the base URL with the model in the query. |
| `listen`, `listen-v2` | `stt_listen.ts` | Yes | Yes | POST to `listen` with the model in the query, `Token` authorization. Live: a socket at `listen`, or at `../v2/listen` for the second id. |
| `speech-to-text` | `stt_speech.ts` | Yes | Yes | POST to `speech-to-text`, key in `xi-api-key`. Live: a socket at `speech-to-text/realtime`. |
| `speech-to-text-header` | `stt_header.ts` | Yes | No | Multipart POST to `speech_to_text`, the language in a `language` header. |
| `stt` | `stt_plain.ts` | Yes | Yes | POST to `stt`. Live: a socket at `stt`. |
| `stt-websocket` | `stt_websocket.ts` | Yes | Yes | POST to `stt` with a version header. Live: a socket at `stt/websocket`, key in `X-API-Key`. |
| `interactions` | `stt_interactions.ts` | Yes | No | POST to `interactions` with the audio inline, key in `x-goog-api-key`. |
| `paas-transcriptions` | `stt_paas.ts` | Yes | No | POST to `/api/paas/v4/audio/transcriptions`. |
| `multimodal-generation` | `stt_generation.ts` | Yes | No | POST to `/api/v1/services/aigc/multimodal-generation/generation` with the audio inline. |
| `duplex-asr` | `stt_duplex.ts` | No | Yes | A socket at `/api-ws/v1/inference` on the base URL's host. |

### Text to speech (`tts`)

| Id | File | Call |
|---|---|---|
| `audio-speech` | `tts_speech.ts` | POST to `audio/speech`. |
| `text-to-speech`, `text-to-dialogue` | `tts_voice.ts` | POST to `text-to-speech/<voice id>` or to `text-to-dialogue`, key in `xi-api-key`. |
| `text-to-dialogue-stream` | `tts_voice.ts`, `dialogue.ts` | A socket at `text-to-dialogue/stream-input`. It gives up after 60 seconds without data. |
| `tts` | `tts_plain.ts` | POST to `tts`. |
| `tts-bytes`, `tts-bytes-2026-08-14` | `tts_bytes.ts` | POST to `tts/bytes` with a version header. The dated id sends the version in its name and the voice as a plain id. |
| `speak` | `tts_speak.ts` | POST to `speak`, `Token` authorization. |
| `generate-content`, `generate-content-voice` | `tts_content.ts` | POST to `models/<model>:generateContent`, key in `x-goog-api-key`. The first id names the voice in `prebuiltVoiceConfig`, the second in `voice`, and the second can add `speech_metadata`. |
| `t2a` | `tts_t2a.ts` | POST to `t2a_v2`. |
| `jobs` | `tts_jobs.ts` | A media job at `metadata.endpoint`, which is required. |
| `speech-synthesizer` | `tts_synthesizer.ts` | POST to `/api/v1/services/audio/tts/SpeechSynthesizer`, then a download of the audio. |

### Audio (`tta`)

| Id | File | Call |
|---|---|---|
| `music`, `sound-generation` | `tta_keyed.ts` | POST to `music` or to `sound-generation`, key in `xi-api-key`. |
| `interactions` | `tta_interactions.ts` | POST to `interactions`, key in `x-goog-api-key`. |
| `task` | `tta_task.ts` | A media task at `metadata.endpoint`, else `/v1/audio/text-to-audio`. |
| `jobs` | `tta_jobs.ts` | A media job at `metadata.endpoint`, which is required. |
| `music-generation` | `tta_hex.ts` | POST to `music_generation`. |
| `text-to-audio-form` | `tta_form.ts` | Multipart POST to `metadata.endpoint`, which is required. The answer is the audio. |

### Video (`ttv`)

| Id | File | Call |
|---|---|---|
| `videos` | `ttv_videos.ts` | POST to `videos/generations`, then polls `videos/<request id>`. |
| `videos-async` | `ttv_async.ts` | POST to `videos/generations`, then polls `async-result/<id>`. |
| `polling-url` | `ttv_polling.ts` | POST to `metadata.endpoint`, else the model id, key in `x-key`. Polls the address the answer gives. |
| `long-running` | `ttv_operations.ts` | POST to `models/<model>:predictLongRunning`, key in `x-goog-api-key`. Polls the operation. |
| `interactions` | `ttv_interactions.ts` | POST to `interactions`, key in `x-goog-api-key`. |
| `task` | `ttv_task.ts` | A media task at `metadata.endpoint`, else `/text-to-video/<model>`. |
| `jwt-task` | `ttv_jwt.ts` | POST to `metadata.endpoint`, else `/v1/videos/text2video`, with a signed token. Polls `<path>/<task id>`. |
| `generations` | `ttv_generations.ts` | POST to `generations`, then polls `generations/<id>`. |
| `video-generation`, `video-generation-content` | `ttv_videogen.ts` | POST to `video_generation`, polls `query/video_generation`, then fetches the file from `files/retrieve`. The second id sends the prompt as a content list, polls `query/video_generation/<id>` and downloads the address the answer gives. |
| `jobs` | `ttv_jobs.ts` | POST to `/v1/media/<metadata.endpoint or model id>`, key in `X-API-Key`. Polls `/v1/media/jobs/<id>`. |
| `sync` | `ttv_sync.ts` | One POST to `metadata.endpoint`, else the model id, `Key` authorization. No polling. |
| `video-synthesis` | `ttv_synthesis.ts` | POST to `services/aigc/video-generation/video-synthesis` with an async header, then polls `tasks/<id>`. |
| `versioned-tasks` | `ttv_versioned.ts` | POST to `text_to_video` with a version header, then polls `tasks/<id>`. |

### Image (`tti`)

| Id | File | Call |
|---|---|---|
| `images` | `tti_images.ts` | POST to `images/generations`; with a source image a multipart POST to `images/edits`. The answer holds the image as base64. |
| `images-sdk` | `tti_sdk.ts` | The `openai` client's image generation. |
| `images-url` | `tti_url.ts` | POST to `images/generations`. The answer holds an address to download. |
| `generate-content` | `tti_content.ts` | POST to `models/<model>:generateContent`, key in `x-goog-api-key`. |
| `polling-url`, `polling-url-references` | `tti_polling.ts` | POST to `metadata.endpoint`, else the model id, key in `x-key`, then polls for the result. The first id sends a source image in `input_image`, the second in the list `images`. |
| `api-key`, `image-request` | `tti_keyed.ts` | Key in `Api-Key`. The first id posts to `metadata.endpoint`, else `/<model id>`. The second posts to `/generate` with the input inside `image_request`. |
| `jwt-task`, `jwt-task-image-list` | `tti_jwt.ts` | A media task at `metadata.endpoint`, else `/v1/images/generations`. The second id sends a source image as `image_list`. |
| `image-generation` | `tti_imagegen.ts` | POST to `image_generation`. |
| `generations` | `tti_generations.ts` | POST to `generations/image`, then polls `generations/<id>`. |
| `multimodal-generation` | `tti_multimodal.ts` | POST to `services/aigc/multimodal-generation/generation`. |
| `form-image` | `tti_form.ts` | Multipart POST to `metadata.endpoint`, else the model id. |

### Embedding (`embedding`)

| Id | File | Request |
|---|---|---|
| `embeddings` | `embeddings.ts` | The texts in `input`. |
| `embeddings-task` | `embeddings_task.ts` | `input`, with `task` set to `retrieval.query` or `retrieval.passage`. |
| `embeddings-input-type` | `embeddings_input_type.ts` | `input`, with `input_type`. |
| `embed-types` | `embed_types.ts` | The texts in `texts`, with `input_type` set to `search_query` or `search_document` and `embedding_types: ["float"]`. |
| `embed-text` | `embed_text.ts` | The texts in `texts`, with `task_type` set to `search_query` or `search_document`. |
| `batch-embed-contents` | `batch_embed_contents.ts` | One entry per text in `requests`, posted to `models/<model>:batchEmbedContents`, key in `x-goog-api-key`. |

A request carries 64 texts, or the `maxItems` of the input that holds them. A request that answers 429, 500, 502, 503 or 504 is repeated up to three times.

### Realtime voice (`realtime_voice`)

| Id | File | Tools | Connection |
|---|---|---|---|
| `realtime` | `realtime.ts` | Yes | The `openai` client's realtime socket at the model's `url`. A model with `authentication: account` first gets a short-lived key from the account gateway, see [Kucedr account](CLOUD.md). |
| `realtime-flat` | `flat.ts` | Yes | The same socket with another session format. |
| `realtime-beta` | `beta.ts` | Yes | A socket at `metadata.socketUrl` with the model in the query. |
| `live` | `live.ts` | No | A socket at `metadata.socketUrl`. |
| `bidi` | `bidi.ts` | Yes | A socket at `metadata.socketUrl`, the key in the query (`key`). |
| `agent` | `agent.ts` | Yes | A socket at `metadata.socketUrl`, `Token` authorization. |

A connection that does not open within 15 seconds fails.

### Shared helpers

| File | Used by | What it does |
|---|---|---|
| `interactions/interaction.ts` | The `interactions` ids | One POST to `interactions`; returns the parts the model produced. |
| `task/generation.ts` | The `task` ids and the image `jwt-task` ids | Submits a media task and asks for its state every 5 seconds, up to 180 times. A key written as `accessKey:secretKey` is turned into a signed token (`jwt.ts`). |
| `jobs/generation.ts` | The `jobs` ids of speech and audio | Submits a job under `/v1/media/` with the key in `X-API-Key` and asks for its state every 5 seconds, up to 120 times. |
| `check.ts` | The two helpers above and the shared code of the video and image adapters | Repeats a state or download request that fails with 408, 429 or a 5xx answer, up to 60 times at 5-second intervals. The order itself is never repeated. |

Video adapters poll every 5 seconds, up to 120 times (`polling-url` and `task`: 180 times). A video downloaded from an address may be at most 256 MB, except through `task`. The image adapters that poll (`polling-url`, `polling-url-references`, `generations`) ask every 2 seconds, up to 120 times; the `jwt-task` ids use the media task helper above.

## Implementation reference

| Subject | Code |
|---|---|
| Types of manifests and metadata | `src/shared/model_types.ts`, `src/shared/provider_types.ts` |
| Checks | `src/shared/providers/validation.ts`, `src/shared/providers/pricing.ts`, `src/shared/plugin_manifest.ts` |
| Plugin folder to provider manifest | `src/main/plugins/plugins_provider.ts`, `src/main/plugins/plugins_models_read.ts` |
| Catalogue and the providers folder | `src/main/models.ts` |
| Adapters and their registries | `src/main/models/adapters` |
| Metadata of listed (discovered) models | `src/shared/metadata.ts`, `src/main/ipc/inputs.ts` |
