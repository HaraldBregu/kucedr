# 15. Local models and offline use

Part of the [Roadmap](README.md). Status: 15.1 and 15.4 built 2026-11-25; the first part of 15.6 built 2026-12-03 (not run in the app); 15.7 added 2026-12-02; the rest proposal. States read in code 2026-12-31: 15.2, 15.3, 15.5, 15.7 and the second part of 15.6 are not built.

Using Kucedr with models that run on the user's own machine, with nothing sent to a cloud provider.

## What exists today

- The keyless Ollama plugin installs from the plugin catalogue; it has not been bundled since
  2026-12-05.
- Setup can finish with a local model and no key once that plugin is installed, which needs the
  catalogue's network access (15.1).
- Found the afternoon of 2026-12-02: the uncommitted working tree stops bundling every provider
  plugin, Ollama included, and setup's model step no longer shows or accepts a custom endpoint. A
  build from it cannot finish setup with a local model without first downloading the Ollama plugin
  from the catalogue on GitHub, and the manifest work of 15.6 and 15.7 then lands in the plugins
  repo ([Fixes from the code audit](FIXES.md#reliability-and-correctness)). On 2026-12-03 the
  Ollama plugin was in `resources/plugins` again, and the manifest field of 15.6 was added there;
  since 2026-12-05 it comes from the catalogue only, whose copy has the field too.
- Downloading models from inside the app is designed in the plugin system plan (15.2) and not
  built.
- Knowledge search needs an embedding model. The pipeline accepts a local, keyless one, but none is
  offered: the catalogue's embedding models are Google's, Mistral's and OpenAI's, and models discovered from a local
  server are listed as text models only (checked 2026-11-28; still so 2026-12-31, read in code:
  the Ollama plugin declares chat models only).
- Home says when the machine is offline (15.4).
- A real Ollama run (2026-11-27, `qwen3:latest`, a browser and capture task) failed: every model
  call used 4,098 input tokens, Ollama's default context, so the prompt was cut and the model never
  saw the URL. The `/v1` endpoint cannot set the context size, and at that time the app did not
  warn. Since 2026-12-03 the app reads the loaded context and stops with a message that gives the
  numbers (15.6, first part; not run against a real Ollama). Parked; re-run with a 32K context
  before claiming a local run works (gate 5 of Target).

## Features

| # | Feature | What the user gets | Builds on | Size |
| --- | --- | --- | --- | --- |
| 15.1 | Setup with a local model | Finish first-run setup by choosing a model already on the machine, with no key | Built 2026-11-25. The model step also continues when a keyless provider (`authentication: "none"` with a `modelsUrl`, read from its manifest) lists at least one model; otherwise it says "Add a model provider API key or run a local model to continue." The chat step lists those providers' live models (`src/renderer/src/pages/start/StartPage.tsx`, `setupConstants.ts`). Checked in the app against a mock server on Ollama's port: setup finished with the local model and a chat got its reply. Not checked against a real Ollama. Setup does not yet warn that local models are weaker at tool use. 2026-12-31, read in code: the message reads "Save an API key for a chat model provider, or start a local model, to continue.", the chat step also lists the models of a custom endpoint, and setup still gives no such warning | S |
| 15.2 | Model downloads | Browse, download and remove local models from Settings, with size and progress | The download design of the plugin system plan: a local model names an Ollama model, or the address of a GGUF file with its `sha256`; **Download** pulls it through Ollama, or downloads the file to the app data with resume and progress, checks it and registers it with Ollama; without a running Ollama the model shows "Requires Ollama"; removing the plugin offers to delete the downloaded files. 2026-12-31, read in code: not built | M |
| 15.3 | Local knowledge | Knowledge indexing and search with a local embedding model | The local knowledge store | M |
| 15.4 | Offline behaviour | The app says it is offline, keeps local models working, and marks which features need a connection | Built 2026-11-25 with 3.6: the offline notice above the composer says local models still work and names what needs a connection. Nothing is blocked while offline, so a local model keeps answering, and a cloud request fails with the existing error and Retry. Features are named in the notice, not disabled one by one. A chat with a real local model while offline is not checked | S |
| 15.5 | Built-in runtime | Local models run without installing Ollama | Later phase 1 of the plugin system plan: the app runs ONNX or GGUF models itself, so local embeddings and speech need no Ollama. 2026-12-31, read in code: not built; the app ships no such runtime | L |
| 15.6 | Local models with a usable context | The app reads the context a local model was loaded with and says when the prompt does not fit; later it sets the context size and keep-alive through Ollama's own API, from the manifest | Added 2026-12-02. Ollama is reached through `/v1` with no context size or keep-alive (`plugins/ollama/models/auto/manifest.json` in the plugins repo), and `/v1/models` reports no context; until 2026-12-03 the window was therefore unknown, the input budget assumed 128K and automatic compaction never ran (`src/main/agent/runner/run_model_input_limit.ts:3,24-30`). v1.2.0 read the loaded window from `/api/ps` and `/api/show`. Below 24 GiB of video memory Ollama's default context is 4K, under the app's fixed prompt of 12.5–14.5K tokens ([Performance](PERFORMANCE.md), 2.20). The recorded local run of Target gate 5 needs it. **First part built 2026-12-03, not run in the app.** The Ollama manifest names the two paths (`metadata.loadedContext`), and for a provider that declares them the app asks the host of its base URL, and no other host, before each model call and again when it ends: the running model's `context_length`, else `num_ctx` from the model's parameters (`src/main/models/loaded.ts`, `context.ts`; 2 s limit, nothing kept between calls). With the window known, output and input are sized from it, the composer meter shows it and automatic compaction runs. When the fixed part of the prompt does not fit, the run stops before any model call or compaction with a message that gives the tokens needed, the model's context and what it leaves for input, and says to load the model with a larger context or choose another (`run_model_context_budget.ts`, `run_model_turn.ts`). The reading before a call can differ from the context the call runs with. A model that is not loaded yet reports nothing, so its first call still goes out in full. A model that another client loaded with its own context (`ollama run`, then `/set parameter num_ctx`) is reloaded by Ollama for the app's request, which carries no context size, at the default or the model's own `num_ctx` ("runner options changed" in Ollama's `server/sched.go`, read 2026-12-03, not run here). So when a call ends the app reads the context again and, if that reading is not the one the prompt was sized with and the prompt was larger than it, stops the run with a message instead of using the reply; the usage event records the context read after the call. Checked by script against a mock server (a loaded model, the `:latest` name, `num_ctx`, no value, a path on another host, a closed port) and by typecheck. Left for the first part: a run against a real Ollama, loaded at 4K and at 32K, not loaded, and loaded at 32K by another client so that Ollama reloads it (gate 5); the check after the call and the reload are not run, by script or in the app; a context set from another client does not hold for the app's calls, so until the second part a larger context has to be Ollama's default or in the model's parameters, which the message does not say; the comparison after the call uses the app's estimate, about a quarter to a third above the real count, so a prompt just under the context can be stopped there; Ollama before `/api/ps` reported `context_length` gives a value only when the model's parameters set `num_ctx`; the custom endpoint of Settings has no manifest and is not asked. The copy of the plugin in the plugins repo has the field since 2026-12-04. Left: the second part, context size and keep-alive through Ollama's own API, which also removes the first call on a model that is not loaded | S, then M |
| 15.7 | Ollama cloud models marked as remote | Models that Ollama runs in its cloud show as remote, and Local only refuses them | Added 2026-12-02. Today the plugin is declared `location: local` and lists whatever the local server returns (`plugins/ollama/models/auto/manifest.json` in the plugins repo, `src/main/ipc/provider.ts`). Ollama serves its cloud models at the same local address, and Privacy Mode (switched off since 2026-12-04) sends loopback direct, so such a model's prompt leaves from the user's own address, around the proxy. After the local-only switch ([Network shield](SHIELD.md), 13.9) | S |

## Open decisions

- **Order.** Recommended: 15.1 first. It is small, and a local model is also the most private way
  to use the app.
- **Quality expectations.** Local models are weaker at tool use than the large cloud models; setup
  should say so, not hide it.
- **Provider rule.** Local model behaviour stays in plugin manifests, like every other provider.
- **Pairs with** the local-only switch ([Network shield](SHIELD.md), 13.9).
