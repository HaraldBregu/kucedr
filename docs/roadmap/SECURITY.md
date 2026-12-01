# 21. Security hardening

Part of the [Roadmap](README.md). Status: proposal.

The items from the [Security audit](../SECURITY_AUDIT.md) and the permission reviews that are still
open. The audit's own status table is out of date: [PERMISSIONS_PLAN.md](../PERMISSIONS_PLAN.md)
records several of its items as fixed since. The list below was read from those docs on 2026-11-19;
only #17, #22 and #24 were checked in code. Rows 21.10–21.12 are the open findings of the
[Chat agent permissions review](../PERMISSIONS_SECURITY.md), checked in code and in the built app on
2026-11-22.

## Open items

| # | Item | What it means for the user | Where it is handled | Size |
| --- | --- | --- | --- | --- |
| 21.1 | Voice runs actions without asking (audit #7) | A spoken request can change files or send data with no confirmation | [Voice](VOICE.md), 19.3 | M |
| 21.2 | Workspace skills override trusted ones (audit #11) | A file in the workspace can replace a built-in skill of the same name | Resolved 2026-11-14 (`e5b1a9cda7`), found in the 2026-11-28 code check: skills are read only from `~/.kucedr/skills` and plugin `skills` folders, hidden folders skipped (`src/main/agent/skills/skills_registry.ts`); the workspace is no longer scanned, and the agent cannot write `~/.kucedr/skills` (the data root is write-protected, `permissions/protected.ts`). Left: a user skill silently shadows a plugin skill of the same name | Built |
| 21.3 | Restore can plant code (audit #17) | Restoring a backup can bring in plugins, skills or connector servers; only settings, providers and storage are protected (`src/main/storage/storage_protected.ts`) | Built 2026-11-27 for backup restore (`src/main/backup/hold.ts`): `plugins`, `mcp` and `skills` are copied aside before a restore; any the restore changed are swapped back at once and used only if the user picks **Use restored**. Checked with the hold logic run against a stubbed dialog, not in the app with a real bucket. Left: cloud version sync (`storage/cloud/catchup.ts`) can still add new files to those folders, and `coder` harness homes are not held | M |
| 21.4 | Plugin download checks (audit #19) | Built. Desktop catalogue installs verify SHA-512. Catalogue and direct URL installs check the archive before extraction and reject packages over 256 MiB unpacked or 10,000 entries. | [Plugin installation](../PLUGINS.md#installing) | S |
| 21.5 | Browser reaches private hosts (audit #21) | Mostly fixed 2026-11-24: public pages in the browser pane cannot reach the local network. Left: a DNS-rebinding check | [Network shield](SHIELD.md), 13.5. DNS-rebinding check built 2026-11-27 (`src/main/shield/rebound.ts`) for direct and private tabs; checked in the app | S |
| 21.6 | No task frequency limit (audit #22) | Fixed 2026-11-25: a task runs at most once every 5 minutes (checked when saved and when scheduled) and at most 3 tasks run at once | [Automation](AUTOMATION.md), 16.5 | S |
| 21.7 | Broad content policy (audit #24) | Fixed 2026-11-28 (first part 2026-11-25: the unused script CDN and websocket sources are gone and remote images wait for a click). The main window no longer allows inline scripts (built pages have none; the dev server adds `'unsafe-inline'` through a serve-only Vite plugin for React Refresh, `electron.vite.config.ts`) or `https:` images. A remote image the user clicks to load is fetched in main (`src/main/remote_image.ts`, `app:remote-image`): http(s) only, no host on this machine or the local network on any redirect hop, `image/*` only, 10 MB, 15 s, no cookies or referrer, through the Privacy Mode transport when it is on, and shown as a `data:` URL. `local-resource://file/` serves only image, audio, video and PDF files, judged on the resolved path, so a `.png` symlink to a secret is refused (`src/main/protocol.ts`). Checked in the built app: a `.png` 200, a `.txt` and a `.png` symlink to it 403; a remote PNG loaded through main and shown in a workspace Markdown file (800 px wide), an HTML page and `127.0.0.1` refused, and a direct `https:` image blocked by the policy. Leaving a workspace Markdown file with a remote image triggers one blocked load of that image from the editor's HTML handling; before, it was fetched silently | [Network shield](SHIELD.md), 13.7 | S |
| 21.8 | Build hardening (audit #18, #25) | Unsigned builds, permissive entitlements, unsigned updates | [Distribution and trust](DISTRIBUTION.md), 6.1 | L |
| 21.9 | Audit kept current | The audit table matches the code, with each item marked fixed, open or decided | Done 2026-11-28: the status column of the [Security audit](../SECURITY_AUDIT.md) re-checked against the code; #11, #14, #22 and #24 now Fixed, #7, #17 and #18 Partial with what is left, #6 and #19 updated. Keeping it current is an ongoing habit: update the row with the fix | Built |
| 21.10 | Sandboxed commands reach any host (permissions #4) | A command the agent runs can send data to any internet host. Local ports were closed 2026-11-25 (`allowLocalBinding: false`): a sandboxed command can no longer listen on a port or reach a service on `localhost`, and needs `elevated`, which asks the user, to do so. The runtime applies this on macOS only. File reads of known secrets are already denied. Step 1 built 2026-11-27: the sandbox proxy no longer dials this machine, the local network or cloud metadata. The runtime's `deniedDomains` matches names only (no address ranges, no lookup), so `allowedDomains` is now empty and every host goes to a filter (`src/main/agent/sandbox/egress.ts`, passed as the runtime's host callback, no prompt): it refuses names `shield/local.ts` marks as local, names that do not resolve, and names with any private, loopback, link-local or metadata address (`private.ts`). The filter reads the host the way the proxy dials it (URL parsing), so `0177.0.0.1` counts as `127.0.0.1`: before this, a raw `CONNECT 0177.0.0.1` passed the filter and reached a `127.0.0.1` server (checked against the runtime directly, and blocked after the fix). Local development still needs `elevated`. The network config is part of the sandbox fingerprint. Checked in the built app with a mock model running `curl` through a background task: through the HTTP and SOCKS proxy, `127.0.0.1`, `localhost`, `127.1`, `10.0.0.1`, `169.254.169.254`, `metadata.google.internal` and a name mapped to `192.168.1.50` got 403 and never reached the local server; a name mapped to a public address got 200, and `https://example.com` got 200. With the old config the same proxy reached `127.0.0.1` (checked against the runtime directly). Limits: the filter's lookup and the proxy's connection resolve separately, so a name that flips between the two passes; the model sees the refusal as "user denied". Step 2 built 2026-11-28: Settings → Privacy → Command network access has an "Only allowed sites" switch (off by default, so behaviour is unchanged until it is turned on) and a site list that starts empty (`src/main/agent/sandbox/sites.ts`, `settings/sites.json`; a listed name covers its subdomains). `exec` takes `allowHosts`; with the switch on, sites not on the list are resolved like an outside folder (`resolve_permission.ts`, reason `network_access`): a chat shows a card with the sites and Deny, Allow always (adds them to the list) and Allow once; a run with no window (scheduled tasks, background) is refused. While an approved command runs, its sites are open to the filter, after the local-network checks, so an approved name that resolves to a private address is still refused. A refused site is reported to the model as "not on the allowed sites" with how to ask, in place of "user denied". Checked with the real sandbox runtime on macOS: switch off, `example.com` 200; on, a listed parent domain 200, an unlisted site refused, the same site approved for one command 200 and refused again after it, `127.0.0.1` refused even when approved. Checked in the built app with a mock model: the card showed the site, Allow always ran `curl` (HTTP 200) and saved the site; the Settings list adds, normalises, rejects invalid names and removes. Ceilings: the runtime does not say which command opened a connection, so sites approved for one running command are open to every command running at that moment; a command that reaches a site without declaring it is refused, not asked | Built | S |
| 21.11 | Assistant edits its own prompt (permissions #7) | Identity, soul and user feed every future system prompt. After setup each change asks once, but the card shows only the new values, not what they replace; during first-run setup the changes run without asking | Decide. Recommended: show a diff of old and new values in the approval card and in chat | S |
| 21.13 | MCP tools trusted as read-only (audit #14) | Fixed 2026-11-27: a server's `readOnlyHint` no longer lets a tool run without asking; only the server's "never ask" setting or the user's own choice does. Stored choices already reset when a tool's definition changes. Background tasks still run MCP tools set to ask without asking (`agent_profiles.ts`) | `src/main/mcp/mcp_tool_permission.ts` | S |
| 21.12 | Redaction hides length (permissions #8) | Fixed 2026-11-26: secret-looking values show `[redacted, N chars]` in approval cards. Bash `env` values remain visible | `redact_approval_input.ts`, called with the tool name | S |
| 21.14 | Sensitive data sealed before it reaches the model | Passwords, keys, card and account numbers, and personal details the user marks (names, emails, phone numbers, addresses) never leave the machine in readable form. One module on the way out replaces each value in messages, attachments and tool results with a placeholder; the real value is kept encrypted on the machine and put back locally in the reply and in tool arguments, so the answer and the actions still use it. Added 2026-11-28; strategy and phases written 2026-12-01 (see [Open decisions](#open-decisions)) | Phase 1 built 2026-12-01 (`src/main/mask`): secrets are always swapped for `[SECRET_n]` in `LlmModel.streamAgent` and put back in streamed text and tool arguments. Secrets are stored provider, database, search and connector keys, private key blocks, known token shapes, and values assigned to `password`, `api_key` and similar names when the value holds a digit (so `password: required` and `api_key = process.env.API_KEY` stay readable; a letters-only password is missed). Placeholders are numbered by first appearance for each request, so an append-only chat keeps them stable; a compacted chat can renumber. Provider reasoning items, images and documents pass unchanged. Checked with a script against the real modules: masking in the system prompt, messages, past tool arguments and tool results, a placeholder split across chunks, and a multi-line key restored inside JSON arguments. Not yet checked in the running app. Phase 2 built 2026-12-01: Settings → Privacy → "Hide personal details from the model" (off by default, `settings/mask.json`, `mask/personal.ts`) also swaps emails, phone numbers with an international prefix, IBANs (check digits verified), card numbers (known prefixes and a Luhn check) and codice fiscale for `[EMAIL_n]`, `[PHONE_n]`, `[IBAN_n]`, `[CARD_n]`, `[TAX_ID_n]`. Left out on purpose: IP addresses (they collide with version numbers) and phones in local format; `git@github.com` counts as an email. Checked with a script against the real modules: each kind hidden, a wrong IBAN or card number and plain numbers (years, ports, timestamps, versions) left visible, and only secrets hidden with the switch off. Phases 3 to 5 are open. One place covers most traffic: `LlmModel.streamAgent` (`models/adapters/llm/llm_model.ts`) builds every text request (main chat, subagents, scheduled tasks, compaction, memory extraction, IPC text) and turns every reply into `model_call_delta` and `model_tool_call_args_delta` events, so masking goes before `.stream()` and swapping back goes on those events. Three paths bypass it: realtime voice (`agent/realtime_voice/manager.ts`), the Codex harness (`coding/harness/app_server.ts`) and remote embeddings (`models/adapters/embedding/embedding_generate.ts`). To reuse: the secret patterns in `agent/knowledge/secrets.ts`, the stored keys of the secret guard (`shield/secrets.ts` `storedSecrets()`, [Network shield](SHIELD.md), 13.3), the vault (`vault/seal.ts`, `seal_line.ts`, [Privacy](PRIVACY.md), 1.3). Applies to every provider from one place, with no provider code in `src` | L |

## Open decisions

- **21.1, 21.2 and 21.3 are recorded as "decision" in the audit.** Recommended: ask before
  side-effect actions in voice, trusted skills win, and restored code stays disabled until the user
  confirms it.
- **21.11 is a product decision.** (21.10 was decided and built 2026-11-28: the allow-list is
  opt-in, empty by default, asks in chats and refuses in background runs.) Recommended: show a
  diff for prompt self-edits, and decide whether first-run setup should ask too.
- **21.14: placeholders, not ciphertext.** A model cannot work on text it cannot read, so values
  encrypted in the prompt would be useless to it. Recommended: swap each value for a typed
  placeholder (`[EMAIL_1]`, `[CARD_1]`) and keep the encrypted mapping per chat on the machine. Real
  end-to-end encryption exists only with providers that run the model in a confidential enclave,
  which is a separate, later choice; a local model ([Local](LOCAL.md)) needs neither. The options
  weighed on 2026-12-01:

  | | Approach | What the model sees | Trade-off |
  | --- | --- | --- | --- |
  | A | Typed placeholders, encrypted map per chat (recommended) | `[EMAIL_1]` | The model knows the type, not the value; the map is kept on the machine |
  | B | Keyed tokens (HMAC or deterministic encryption) | `[EMAIL_7f3a9c]` | No map to store, but the same token in every chat links chats together |
  | C | Realistic fake values | `mario.rossi@example.com` | Best for the model's reasoning; a fake value can be taken as real in a reply or a sent mail |
  | D | Sensitive chats on a local model | The real value, which never leaves the machine | Quality depends on the local model ([Local](LOCAL.md), 15.1) |
  | E | Confidential-compute provider | The real value, encrypted while in use | Needs an attested provider; an outside decision |
  | F | Block and ask | Nothing | Safe, but the task stops |

  A is the default. D is the per-chat "fully private" choice. F is for paths where a value cannot
  be swapped back (embeddings).
- **21.14: how A works.** The user writes "send the invoice to anna@acme.it"; the model gets
  "send the invoice to [EMAIL_1]" and calls `mail.send(to=[EMAIL_1])`; the tool runs with
  `anna@acme.it`; the chat shows the real address with a mark that it was hidden from the model.
  Steps:
  - Detect, cheapest first: stored keys (exact match), patterns (the secret patterns, plus email,
    phone, IBAN, card numbers with a Luhn check, codice fiscale, IP addresses), and a list of
    terms the user adds in Settings → Privacy. Names found by a local model come later.
  - Mask in `LlmModel.streamAgent`: the system prompt, messages, attachment text, tool results and
    past tool arguments. Encrypted reasoning items from the provider pass through unchanged.
  - Map: the same value always gets the same placeholder within a chat, so the model can follow
    it across turns. The map is sealed with the vault next to the chat.
  - Swap back on the text and tool-argument events. A placeholder can be split across two
    chunks, so a short buffer holds back a partial `[...`. Tools and the saved chat get the real
    value.
  - Paths that bypass it: voice masks the instructions, history and tool results and swaps the
    transcript back; the Codex harness masks its input; remote embeddings skip chunks that hold a
    secret, since a vector cannot be swapped back.
  - Not covered: images, audio, and PDFs the provider reads itself. The model cannot do arithmetic
    on a hidden amount or use a hidden email's domain. Free-form names are missed unless they are
    on the user's list.
- **21.14: phases.** 1, secrets always: stored keys and secret patterns, few false matches (S–M).
  2, personal details by pattern, behind a switch in Settings → Privacy (level 2 of 1.14) (M). 3,
  the user's term list and the "hidden from the model" mark in chat (S). 4, voice, the Codex
  harness and embeddings (M). 5, names found by a local model, and whole chats routed to a local
  model (option D) (L).
- **21.14: what counts as sensitive.** The levels in [Privacy](PRIVACY.md), 1.14 decide what is
  hidden from the model: levels 3 and 4 always, level 2 by a switch. Recommended: secrets always (patterns and stored keys);
  personal details by pattern, on by a switch in Settings → Privacy; free-form detection of names
  with a local model only later, since it adds a model dependency. Also to settle: what the user
  sees in chat (the real value, with a mark that it was hidden from the model), whether the model's
  reasoning suffers when it needs the value itself (arithmetic on an amount, a domain in an email),
  and whether voice and images are covered.
- **Order.** 21.3 before hosted storage ([Payments](PAYMENTS.md), 9.1), since restore becomes a
  common path once backup is a product.
