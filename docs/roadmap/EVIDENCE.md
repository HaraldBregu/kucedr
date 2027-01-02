# 25. Cases and evidence

Part of the [Roadmap](README.md). Status: built, written 2026-11-27 for the
investigation desk. 25.1 and 25.2 built 2026-11-27
([Browser: capture records](../BROWSER.md#capture-records-and-page-archives)); 25.3–25.12 built 2026-12-02
(see [Built 2026-12-02](#built-2026-12-02)), and 25.10–25.12 removed 2026-12-10.

What a page looked like, where it came from, when, and over which route, kept so someone else can
check it. The buyers are investigation firms, due-diligence boutiques and AML consultants
(Paying markets worldwide).

## What exists today

- **Screenshots, PDFs and archives.** `use_web_browser` saves an element or full-page PNG, a PDF
  or an MHTML archive of the tab into the Library, with `<file>.json` beside it: final address,
  title, UTC time, route and proxy host, Privacy Mode, workspace, chat, app version and SHA-256
  (`src/main/agent/tools/web/browser/record.ts`). The requested address before redirects is not
  recorded yet.
- **Routes.** Each pane tab knows its route (direct, private, proxy, Tor) and never falls back
  (`src/main/agent/tools/web/browser/prepare.ts`).
- **Cases.** A workspace is a picked folder with its own chats, browser sign-ins, tasks and
  permission rules ([Workspaces](WORKSPACES.md)). Memory, knowledge and the Library are shared,
  except in a sealed case, which has its own.
- **Record.** Each chat's `run.jsonl` has one timestamped line per run event
  (`src/main/agent/session/session_append_run.ts`). With the vault on, each line is sealed on its
  own; it is not tamper-evident or per case. A case keeps a
  chained log of its own beside it (25.4).
- **Verification and writing.** The `deep-research` skill, the `docx`, `pdf` and
  `doc-coauthoring` skills, and workspace export to Markdown, HTML and PDF. Fact-check mode was removed
  2026-12-10.

## Features

| #     | Feature                      | What the user gets                                                                                                                                                                                                                                                            | Builds on                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Size |
| ----- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| 25.1  | Capture record               | Every screenshot, PDF and archive writes a record beside the file: case, requested and final address, title, UTC time, route (and proxy host), tab, who asked (user or agent, chat), SHA-256 of the bytes                                                                     | The `screenshot` and `pdf` actions in `run.ts`; the tab's route from `prepare.ts`; Node's `crypto`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | S–M  |
| 25.2  | Page archive                 | A full copy of the page (MHTML) beside the screenshot, recorded the same way                                                                                                                                                                                                  | Electron's `webContents.savePage(path, 'MHTML')`; no new dependency                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | S    |
| 25.3  | Captures in the case         | Captures go into the case's folder, are listed in a Captures view for the case, open in place, and leave with the case on export or delete                                                                                                                                    | 25.1; the workspace folder (10.1); delete (10.5)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | M    |
| 25.4  | Case log                     | An append-only log per case: captures, page visits, the agent's tool calls and approvals, each entry carrying the hash of the one before, so a removed or edited entry shows. Encrypted at rest; exported as JSON and readable text                                           | `run.jsonl`; the vault ([Privacy](PRIVACY.md), 1.3). Found 2026-12-02: lines written before the vault is turned on stayed plain, since conversion did not visit the case folder (it does since 2026-12-17, not run in the app; an install that already had the vault on keeps its plain lines until a conversion runs, see [Privacy](PRIVACY.md#installs-that-had-encryption-on-before-2026-12-17)); tool inputs were logged after hidden values are put back (fixed the same day: the log keeps the placeholders); the chain shows an edited or removed entry but not a cut at the end, and anyone who can write the file can rebuild it unless a timestamp (25.9) fixes its head in time ([Fixes from the code audit](FIXES.md))                     | M    |
| 25.5  | Capture what the agent reads | A case setting: every page the agent snapshots or fetches also gets a capture record                                                                                                                                                                                          | 25.1; `snapshot` and `fetch_web_page`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | S    |
| 25.6  | Claims linked to captures    | Fact-check is the case default. A claims table lists each claim of a case answer with the captures behind it; a claim with none is marked unverified                                                                                                                          | Fact-check mode; 25.1 ids                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | M    |
| 25.7  | Evidence bundle              | One export: the memo (PDF and Markdown), the evidence list (id, address, time, route, hash), the captured files, the case log and an integrity note that describes the method. Links resolve inside the bundle                                                                | Workspace export (`src/main/export.ts`); 25.1–25.4                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | M    |
| 25.8  | Bundle check                 | Recompute every hash and the log chain, in the app or from the CLI; a colleague opens the bundle in a fresh profile                                                                                                                                                           | `packages/cli`; 25.7. Found 2026-12-02: both checks take the file list from the bundle's own manifest, never compare a capture with the SHA-256 the chained log recorded for it, miss files left out of the manifest and a cut at the end of the log, and ignore the timestamp tokens, yet report the bundle as intact; the CLI that the bundle points its reader to is not published (6.5) ([Fixes from the code audit](FIXES.md)). Fixed the same day, not run in the app: the check compares each capture, the log's end and each timestamp token with the log and names files the manifest leaves out (`src/main/case/check.ts`). The CLI was deleted 2026-12-04, and the bundle now points to Check a bundle in the app                           | S    |
| 25.9  | Trusted timestamps           | An RFC 3161 token per capture or per log head from a timestamp service the user chooses, for example a qualified eIDAS one where Italian practice expects it                                                                                                                  | 25.1, 25.4; DER encoding of the request (dependency decision). Found 2026-12-02: the token the service returns is stored without checking its signature, its message imprint or the nonce; `http://` services are accepted although the form asks for `https://`; about 1 request in 512 carries a nonce that strict DER readers refuse; and the digest is taken over the head hash's 64 hex characters, which the integrity note does not say ([Fixes from the code audit](FIXES.md)). 2026-12-31, read in code: an answer must now carry the digest and the request's nonce, and the nonce is always encoded as strict DER readers expect (`src/main/case/timestamp.ts`); the token's signature is checked only by the OpenSSL command in the bundle | M    |
| 25.10 | Chronology and memo skill    | A bundled skill that drafts a chronology or memo from the case's captures, every sentence linked to one                                                                                                                                                                       | Built 2026-12-02, removed 2026-12-10                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | S    |
| 25.11 | Screening connector          | Connect the firm's own screening account (for example ComplyAdvantage or OpenSanctions) so hits arrive in the case as sources                                                                                                                                                 | Built 2026-12-02 as a tool, removed 2026-12-10                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | M    |
| 25.12 | Hostile-link mode            | Send a link or file hash to the scanning service the user picked for the case (urlscan, VirusTotal): a private scan on urlscan.io; on VirusTotal a submitted link or queried hash joins its shared dataset, so the app must say so before it sends; held downloads are hashed | Built 2026-12-02 as a tool, removed 2026-12-10; held downloads still show their SHA-256                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | S–M  |

## Built 2026-12-02

A case is a sealed workspace (10.10). Its Library, where captures are saved by default, lives in
its own folder, so its captures already stay in the case.

- **25.3 Captures in the case.** Settings → Workspaces → the case lists its captures from their
  records (time, kind, route, address, the start of the SHA-256) and opens each in place; only a
  file the case lists can be opened (`src/main/case/captures.ts`). They leave with the case: on
  delete with its sealed folder, also when the case was turned off before (since 2026-12-22, and the
  delete dialog says so), on export in the bundle.
- **25.4 Case log.** `log.jsonl` in the case's folder, append-only, one JSON line per entry, each
  with a sequence number, the previous entry's SHA-256 (`prev`) and its own (`hash`, over the
  entry's JSON without it), sealed line by line when the vault is on (`src/main/case/log.ts`). It
  records every capture and every tool call in the case with its input (cut at 2,000 characters),
  its approval and whether it failed. What a bot does on a coding agent or in a terminal is not in it. Settings shows whether the chain is intact. An entry that
  cannot be written stops the chat's run with a message, after the tool's result; for a download the
  app says that the log does not record it.
- **25.5 Capture what the agent reads.** In a case, every page the agent snapshots in the pane is
  saved as a text capture, and every page fetch_web_page reads is saved as received, each with its
  record and log entry. Always on in cases, with no switch yet; off elsewhere. The checks of a task
  that starts when a web page changes are not kept: they only compare its text with the last copy.
- **25.7 Evidence bundle.** Export evidence… writes a folder: `captures/` (files and records),
  `evidence.csv`, `case-log.jsonl` and `case-log.txt`, `integrity.md` (the method, in the words of
  the rules below) and `manifest.json` with the SHA-256 of every file (`bundle.ts`). In
  `evidence.csv` a value that a spreadsheet would run as a formula gets an apostrophe in front. The
  memo is not part of it yet: chats still export one by one (3.10).
- **25.8 Bundle check.** Check a bundle… in Settings → Workspaces, with no case needed (since
  2026-12-22), recomputes every file against the manifest, each capture and its record against what
  the log recorded, and the log's chain and end. A bundle with links or special files is refused
  before anything in it is read (`check.ts`). A capture the log names but the bundle lacks is not
  reported, since one saved to a folder of the user's choice is logged and not exported.

- **25.6 Claims linked to captures.** In a case, the system prompt asks for fact-check work: every
  sentence that states a fact ends with `[capture:ID]`, and a fact with no capture is said to be
  unverified (`src/main/agent/system/case.ts`).
  Under each answer in a case, a
  collapsible table lists the answer's claims with the captures behind them (a click opens the
  capture) and marks a claim with none "Unverified" (`Claims.tsx`, `claim.ts`). Fact-check mode
  itself is not switched on; the rules do its job in a case. The mode was removed 2026-12-10.
- **25.9 Trusted timestamps.** Each case can name an RFC 3161 service (Settings → Workspaces → the
  case). "Timestamp the log" sends it the SHA-256 of the latest log entry's hash, which fixes the
  whole chain up to that entry in time; the request is encoded by hand in DER, with no new
  dependency (`src/main/case/timestamp.ts`). The token is kept in the case's `timestamps/`, the log
  records the service, the entry and the digest, and the bundle carries the tokens with the
  OpenSSL command to check them. Only the digest leaves the computer, and only to the chosen
  service. An answer that does not carry the digest and the request's own number is refused. The
  token's signature is not verified in the app, and the bundle check says so; `openssl ts -verify`
  with the service's CA does that. Taken despite the recommendation to wait for paying firms, since
  it was asked for.
- **25.10, 25.11 and 25.12 removed 2026-12-10.** The `case-memo` skill, the `case_captures`, `screen_entity` and `scan_link` tools, the case services store and their Settings rows were deleted. The log and bundle keep any captures they already produced.

Checked in the built app with a mock model in a sealed case: the agent opened a local page, took
a snapshot and a screenshot, and fetched a public page; the case listed a text, a screenshot and a
source capture and a 7-entry log with an intact chain; the exported bundle passed the app's check
and `kucedr verify`; after one byte was added to a capture both reported it, against the manifest
and against the capture's own record. In a second check, the case rules were in the request to the
model, case_captures listed the capture, an answer citing it next to an uncited sentence showed "2
claims, 1 unverified" with the capture linked, and case-memo was listed among the skills. For
25.9, a request built by the code was accepted by FreeTSA (status Granted), and in the app a local
stand-in service received a request OpenSSL reads as SHA-256 with a certificate request, carrying
the SHA-256 of the previous log entry's hash; the token went into the case and the bundle, and the
bundle passed `kucedr verify`. For 25.11 and 25.12, with the two services answered by a stand-in
inside the app: the keys were not readable on disk and only the service names reached the window;
each call raised the approval card; OpenSanctions received the name with `ApiKey` authorization
and urlscan.io a private scan with its `API-Key`; both answers became captures and the log stayed
intact. A held download showed the SHA-256 of its bytes. The real services were not called.

## Rules the design keeps

- **Method, not admissibility.** The app and the integrity note say what was recorded and how. They
  never say "court-ready", "forensically sound" or "anonymous".
- **Evidence is not generated.** Generated images, video or sound never enter a case's evidence.
- **The record never leaves by itself.** Captures and the case log stay in the case. A scan,
  timestamp or screening request goes only to a service the user chose for that case, and the
  case log records it.
- **What the model saw.** The bundle's integrity note says that, with a hosted model, page text the
  assistant read went to that provider; the log does not yet name the provider or model.

## Depends on

- Sealed case (10.10) and delete (10.5), so a case's captures, memory and knowledge stay in the case.
- Proxy profiles with login (12.5) and the per-case route (12.4).
- The vault covering `run.jsonl` (1.3), untrusted content marking (13.10) and signed builds (6.1).

## Open decisions

- **Hash.** Recommended: SHA-256, the standard the competitors use.
- **Capture what the agent reads (25.5).** Recommended: on by default in case workspaces, off
  elsewhere.
- **Timestamps (25.9).** Recommended: after the first paying firms, and only if calls ask for them.
- **Log format.** Recommended: one JSON line per entry with the previous entry's hash, so the
  existing run-trace tools can still read it.
