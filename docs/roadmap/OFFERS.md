# Order of work for the offers

Part of the [Roadmap](README.md). Status: proposal, written 2026-12-03. Nothing here is decided.
Since then the CLI was dropped (6.5, 2026-12-04), the `case-memo` skill and the case and screening tools
were removed (25.10 and 25.11, 2026-12-10), hosted models were built (9.5, 2026-12-20) and 1.3.0 was
released from `dev` without signing (2026-12-21). Credits to pay for hosted models were built
(9.2 and 9.5, 2026-12-30). States checked 2026-12-31, read in code.

Offers (a product document of 2026-12-03, kept outside this repo) lists what Kucedr can sell and
proposes two buyer tests. This page turns it into an order of work for the app: what each offer
needs from the code, which roadmap items already cover it, and what is new. It adds no area and
changes no area file. Statements about the code come from a read of `dev` at `4d3daa3f3e` and from
two code inventories made the same morning. Nothing was built or run.

Offers sells one thing: a memo a second person can check, where every claim points to a page or a
document saved when it was read. Two kinds of buyer are tested side by side:

- **The desk test:** due-diligence and investigation firms.
- **The studio test:** professional studios with anti-money-laundering duties, in Italian.

## Summary

- **No new feature until a signed release from `dev` exists.** The way there is the roadmap's
  steps 1 and 2, unchanged ([section 1](#1-to-the-release)).
- **The two tests need no code.** Both demos run on `dev` as it is
  ([section 2](#2-for-the-two-tests)).
- **What is built next depends on the tests:**
  - either passes: [the memo that travels](#3-if-either-test-passes-the-memo-that-travels);
  - the desk test passes: [routes for the desk](#4-if-the-desk-test-passes-routes-for-the-desk);
  - the studio test passes: [the studio's machine](#5-if-the-studio-test-passes-the-studios-machine);
  - neither passes: none of sections 3 to 7, and the roadmap's steps 3 and 4 stand as they are.
- **Selling waits for the signed release and one passed test** ([section 6](#6-selling)).
- **Seven new items are proposed:** 25.13 to 25.18 in [Cases and evidence](EVIDENCE.md), and 22.6
  in [Quality](QUALITY.md). Everything else is already in the roadmap.
- **Three items wait for a customer who asks:** the network view (13.8), a verified confidential
  provider (21.18) and an outside audit (6.7).

## 1. To the release

Steps 1 and 2 of the roadmap stand ([Open items](OPEN.md#the-three-pillars-added-2026-12-02)).
These are the rows the offers depend on most, in the order to take them.

| #                            | Item                                                                | Why the offers need it                                                                                                                                                                                                                                                                                                                                                                                                                   | Left                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Size   |
| ---------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 26.88                        | [The pipeline runs on `dev`](FIXES.md)                              | Nothing checks `dev` before a release. The last five runs, all on 2026-11-25, failed                                                                                                                                                                                                                                                                                                                                                     | `dev` in the pipeline's branches; the deleted folders left the audit and Dependabot 2026-12-08. 2026-12-31, read in code: `dev` is still not among the pipeline's branches; it runs on pushes and pull requests to `main`, on version tags and when started by hand                                                                                                                                                                                                                      | S      |
| 26.150                       | [Tests that read provider folders the tree no longer has](FIXES.md) | The green baseline (22.1) is gone                                                                                                                                                                                                                                                                                                                                                                                                        | Nothing: its tests were fixed 2026-12-08 and 2026-12-09, its docs by 2026-12-23                                                                                                                                                                                                                                                                                                                                                                                                          | S      |
| 26.117, 26.52                | [Setup that ends with a local model](FIXES.md)                      | A demo on a clean machine, and a studio that runs its own model                                                                                                                                                                                                                                                                                                                                                                          | The Ollama plugin was bundled again until 2026-12-05; it now comes from the catalogue. Both rows are partly fixed since 2026-12-15: offline, or with only a local server, setup still cannot end                                                                                                                                                                                                                                                                                         | S each |
| The rows fixed on 2026-12-02 | [Fixes from the code audit](FIXES.md)                               | Among them the failures at launch on Windows, Linux and Apple silicon. Each is marked "not run in the app"                                                                                                                                                                                                                                                                                                                               | The check in each row, in a built app on the three systems                                                                                                                                                                                                                                                                                                                                                                                                                               | S each |
| Step 1                       | [Open items](OPEN.md#the-three-pillars-added-2026-12-02)            | A release must not be less private than v1.2.0                                                                                                                                                                                                                                                                                                                                                                                           | As listed there                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | S each |
| 6.1, 21.8                    | [Signed, notarised and fused builds](DISTRIBUTION.md)               | Every offer: a firm does not install an unsigned build                                                                                                                                                                                                                                                                                                                                                                                   | All but part of 21.8: the `NODE_OPTIONS`, inspector and asar fuses were set and the DYLD entitlement dropped 2026-12-07. Offers records two Windows routes that may not need a company: an open-source code-signing certificate issued to an individual, and a signing service for open-source projects. Neither was checked. 2026-12-31, read in code: builds are still unsigned and not notarised (`"notarize": false` in `electron-builder.json`, and the pipeline turns signing off) | L      |
| Gate 4                       | A run against a real Tor and a real proxy, with a capture           | The desk's route claim                                                                                                                                                                                                                                                                                                                                                                                                                   | All                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | S      |
| Gate 5                       | A recorded local-model run with a context of at least 32K           | The studio's local claim. Needs the first part of 15.6                                                                                                                                                                                                                                                                                                                                                                                   | All                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | S      |
| 22.5                         | [Clean-install network check](QUALITY.md)                           | Published with the release                                                                                                                                                                                                                                                                                                                                                                                                               | The app's own update check: it is in none of the reports from the three systems that v1.3.0 (2026-12-21) carries                                                                                                                                                                                                                                                                                                                                                                         | S–M    |
| 22.4                         | [Docs match the app](QUALITY.md)                                    | The README, FEATURES.md and the application guide do not mention the browser pane, the shield, Privacy Mode, masking or cases, and the changelog stops at 1.2.0 (since 2026-12-21 it covers 1.3.0, and FEATURES.md the pane, masking and cases; Privacy Mode is switched off since 2026-12-04). 2026-12-31, read in code: the changelog covers 1.4.0, dated 2026-12-30, and Privacy Mode is still off (`PRIVACY_MODE_AVAILABLE = false`) | Those pages, with the release                                                                                                                                                                                                                                                                                                                                                                                                                                                            | S      |

## 2. For the two tests

No item is built for the tests. Each demo uses what `dev` already has.

| Demo   | What it uses                                                                                                                                                                                                                                                                       |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desk   | A sealed case (10.10); a routed tab (11.1, 12.2); captures with their records (25.1 to 25.3); capture of what the agent reads (25.5); the claims table under each answer (25.6); the `case-memo` skill (25.10, removed 2026-12-10); the evidence bundle and its check (25.7, 25.8) |
| Studio | The same, on a client's own documents; personal details hidden from the model (1.18, 21.14); the Italian interface                                                                                                                                                                 |

Three rules hold until section 3 is done:

- **The bundle check is shown as a check, never as proof.** The roadmap's open decision of
  2026-12-02 says the same.
- **Each demo is run once from start to end in a built app, and recorded, before it is shown.**
  What fails becomes a row in [area 26](FIXES.md), not a new feature.
- **The studio demo reads the client's documents as plain files.** They have no record and cannot
  be cited like a capture until 25.14.

## 3. If either test passes: the memo that travels

Both buyers buy the same memo, so this work serves both. Fixes come first, then what lets the memo
leave the machine, then the review.

| #     | Item                                                 | What the user gets                                                                                                                                                                                                                                                 | Builds on                                                                                                                                                                                                                                                                                                                                                                                                                  | Size      |
| ----- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| 26.83 | [Bundle check](FIXES.md)                             | A changed bundle is never reported as intact                                                                                                                                                                                                                       | Fixed 2026-12-02, not run in the app. Left: the tests its row asks for and a run                                                                                                                                                                                                                                                                                                                                           | S         |
| 26.77 | [Timestamps checked before they are saved](FIXES.md) | A token that does not cover the digest sent is refused                                                                                                                                                                                                             | `src/main/case/timestamp.ts`; the fix in its row                                                                                                                                                                                                                                                                                                                                                                           | S         |
| 26.54 | [The log names the provider and model](FIXES.md)     | The reader of a bundle sees which model received the case's text, and whether it ran on the machine                                                                                                                                                                | The fix in its row                                                                                                                                                                                                                                                                                                                                                                                                         | S         |
| 26.x  | [The other open rows that touch cases](FIXES.md)     | Cases that keep their contents to themselves, also after unsealing, deletion and a failed write                                                                                                                                                                    | 26.7, 26.42, 26.43, 26.51, 26.57, 26.68, 26.69, 26.97, 26.98 and 26.109, by a keyword search; the area file is the source                                                                                                                                                                                                                                                                                                  | S each    |
| 22.6  | Tests for what is sold (new)                         | A change that breaks a capture record, the case log, the bundle, the vault or masking fails a test                                                                                                                                                                 | `tests/unit/main`. No test exercises the vault, masking, shield or case code today (since 2026-12-17 one covers turning encryption on, `tests/unit/main/vault/convert.test.ts`). The checks are already written in the rows of area 26. 2026-12-31, read in code: since 2026-12-30 unit tests cover parts of the case code (log, bundle and its check), masking, the shield and the vault; they were not run for this page | M         |
| 6.5   | [Published CLI](DISTRIBUTION.md)                     | The reader of a bundle can run `kucedr verify`, as the bundle tells them to                                                                                                                                                                                        | Dropped 2026-12-04: the CLI and its publish workflow are deleted, and the bundle now tells its reader to use Check a bundle in the app                                                                                                                                                                                                                                                                                     | S         |
| 25.1  | [Capture record](EVIDENCE.md), the part left         | The address the user asked for, before redirects                                                                                                                                                                                                                   | A `did-redirect-navigation` listener per tab ([Browser](../BROWSER.md#capture-records-and-page-archives)); still none in the code (2026-12-31, read in code)                                                                                                                                                                                                                                                               | S         |
| 25.7  | [Evidence bundle](EVIDENCE.md), the part left        | The bundle carries the memo as PDF and Markdown, and each citation opens a file inside the bundle                                                                                                                                                                  | `src/main/case/bundle.ts`; `src/main/export.ts`; `src/renderer/src/pages/home/transcript.ts`                                                                                                                                                                                                                                                                                                                               | S–M       |
| 25.13 | Capture by the user (new)                            | A button in the pane's toolbar saves the page in front of the user as a screenshot and an archive, recorded as asked by the user                                                                                                                                   | `saveCapture` in `src/main/agent/tools/web/browser/record.ts` writes `by: 'agent'` for every capture; the pane has no capture control                                                                                                                                                                                                                                                                                      | S         |
| 25.14 | A case's own documents as sources (new)              | A file the firm adds to a case, such as a registry extract or a contract, gets a record like a capture's: name, SHA-256, time added. The agent cites it with the same mark, and it leaves with the bundle                                                          | `src/main/case/captures.ts` and the `case_captures` tool (removed 2026-12-10) list only what the browser saved; text from PDF and Office files is already read for knowledge (`src/main/agent/knowledge/extract/`)                                                                                                                                                                                                         | S–M       |
| 25.15 | The exact place (new)                                | A citation says where in the source the claim rests: the quoted words in a page, the page of a PDF, the sheet and cell of a spreadsheet. A click opens the source there                                                                                            | The `[capture:ID]` marks read by `src/renderer/src/pages/home/components/claim.ts`; the case rules in `src/main/agent/system/case.ts`; 25.14                                                                                                                                                                                                                                                                               | M         |
| 25.16 | Review of a memo (new)                               | A second person goes through the memo sentence by sentence, each beside the source it cites, and approves, narrows or rejects it. First a read-only page inside the bundle that opens in any browser; then decisions recorded in the app and carried in the bundle | The claims table (`Claims.tsx`); the bundle folder; 25.7 and 25.15                                                                                                                                                                                                                                                                                                                                                         | M, then M |
| 25.17 | The memo as a Word file (new)                        | The memo exported as `.docx` with its citations kept as links into the bundle; later written into a template the firm supplies                                                                                                                                     | `exportDocument` writes Markdown, HTML and PDF. The bundled `docx` skill needs python-docx or pandoc on the machine. A writer inside the app is a dependency decision                                                                                                                                                                                                                                                      | M         |

**Done when:** one person runs a case from the first search to the exported bundle, and a second
person, in a fresh profile with no model and no network, checks the bundle and reviews the memo
after the original page has changed. This is Target's exit for the desk, with the review added.

## 4. If the desk test passes: routes for the desk

All of these are in the roadmap already. The test moves them up.

| #     | Item                                            | Why the desk needs it                                                                   | Size |
| ----- | ----------------------------------------------- | --------------------------------------------------------------------------------------- | ---- |
| 12.5  | [Proxy profiles with login](VPN.md)             | Investigators bring their own regional proxies. Today there is one address and no login | S–M  |
| 12.4  | [A case's default route](VPN.md), the follow-up | A case opens every tab on its route without being told                                  | S    |
| 13.19 | [The agent follows the tab's route](SHIELD.md)  | Page fetch and search go direct today, even in a Tor or proxy case                      | M    |
| 11.5  | [Separate Tor circuits](TOR.md)                 | Tor tabs share one circuit. After gate 4                                                | M    |
| 12.6  | [HTTPS-only routed tabs](VPN.md)                | Routed tabs load plain `http://` pages without a word                                   | S–M  |

## 5. If the studio test passes: the studio's machine

| #     | Item                                                       | Why the studio needs it                                                                                                                                                                                                                                                                                                               | Size      |
| ----- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| 21.14 | [Masking checked in the running app](SECURITY.md)          | Tax codes and IBANs are in every client file. The check is in step 1 already                                                                                                                                                                                                                                                          | S         |
| 7.1   | [Complete Italian](LANGUAGES.md)                           | The screens and the dialogs, menus and errors of the main process are done; not looked at in the running app                                                                                                                                                                                                                          | M         |
| 15.6  | [Local models with a usable context](LOCAL.md)             | The one recorded local run was cut to 4,098 tokens                                                                                                                                                                                                                                                                                    | S, then M |
| 15.3  | [Local knowledge](LOCAL.md)                                | Search over the client's folders sends text to a hosted embedding model today                                                                                                                                                                                                                                                         | M         |
| 13.9  | [Local-only switch](SHIELD.md)                             | "Nothing leaves this computer" needs a switch and its capture                                                                                                                                                                                                                                                                         | M         |
| 25.18 | Due-diligence memo for an anti-money-laundering file (new) | A skill, in Italian, that drafts the memo for a client file from the case's documents and captures, every sentence cited, with what could not be verified listed. Its sections come from the first studios, not from this page. Builds on the `case-memo` skill and the screening tool (25.11), both removed 2026-12-10, and on 25.14 | S         |

Left to the setup visit, not to the app: installing a local model, and the programs the Word and
PDF skills need.

## 6. Selling

After the signed release and one passed test. All in [Payments](PAYMENTS.md) already.

| #   | Item                | Note                                                                                                                                                    | Size |
| --- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 9.2 | Plans and checkout  | The provider's hosted checkout, opened from Settings. 2026-12-31, read in code: built for one-time credit packs (2026-12-30, Stripe Checkout); no plans | M    |
| 9.3 | Entitlements        | One server table, written only by the provider's webhook. 2026-12-31, read in code: built for credits only (`purchases`, written by `stripe-webhook`)   | M    |
| 9.4 | Manage subscription | The provider's portal                                                                                                                                   | S    |
| 9.6 | Desk licence        | The same entitlement carries a studio's support plan. No feature is locked                                                                              | M    |

Until then sign-in stays hidden, as the roadmap's open decision recommends (1.15). 2026-12-31, read
in code: sign-in is not hidden: the start window offers **Sign in** with **Skip**, and Settings ›
Account has **Login**.

## 7. Add-ons

After the first licences sell.

| #   | Item                                       | Note                                                                                                                                                                                      | Size |
| --- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 1.5 | [A backup passphrase required](PRIVACY.md) | Before any backup is sold                                                                                                                                                                 | S    |
| 9.1 | [Kucedr Storage](PAYMENTS.md)              | Sold as encrypted case backup inside a licence, not as a general product                                                                                                                  | L    |
| 9.5 | [Hosted model access](PAYMENTS.md)         | An allowance per seat, metered on a server. It is what lets setup end without an API key. A monthly token allowance per account was built 2026-12-20, and credits to extend it 2026-12-30 | L    |

Managed routes through a partner's network are not proposed as an item. They need 12.5 first, and
no buyer has asked.

## What moves in the roadmap

- **Steps 1 and 2:** nothing moves. Section 1 only names the rows the offers lean on.
- **Step 3:** its items stay. The ones a passed test needs go first: 13.19, 11.5 and 12.6 for the
  desk; 15.3, 13.9, 15.6 and 15.7 for the studio; 1.5 for backup. Asynchronous keystore calls
  (21.16) keep their date, before Electron 46.
- **Three items wait for a customer who asks:** the network view (13.8), a verified confidential
  provider (21.18) and an outside audit (6.7).
- **Cases and evidence (25)** leave "Waits, by the mission" when a test passes. The roadmap's open
  decision already says the desk returns as a fourth point if firms prepay.
- **Everything else in "Waits, by the mission" still waits:** the coding page, the
  terminal panel, integrations, more browser import, the plugin catalogue, voice approvals and
  more languages. 2026-12-31, read in code: a terminal panel (14.1 to 14.4), the plugin
  catalogue (8.1, in part) and of the integrations the chat-app channels (17.5) are in the app; the
  coding page was dropped on 2026-12-04 (20.1), and chats run on coding agents in its place
  ([Coding agents](CODING.md)).

## Depends on

- The bundle check's tests and run (26.83) come before the check is offered as proof.
- The published CLI (6.5) comes before a bundle leaves the machine it was made on. Dropped 2026-12-04:
  a bundle is checked in the app.
- A case's own documents (25.14) come before the exact place (25.15) and the due-diligence memo
  (25.18).
- The memo in the bundle (25.7) and the exact place (25.15) come before the review (25.16).
- Signed builds (6.1) come before checkout (9.2), and checkout and entitlements before the desk
  licence (9.6), as the roadmap already says.
- The local-only switch (13.9) comes before Ollama cloud models are refused (15.7).

## Open decisions

- **Adopt this order.** Recommended: sections 1 and 2 now, since they change nothing; sections 3
  to 7 by the tests.
- **Where the review lives (25.16).** Recommended: a read-only page inside the bundle first, so
  the second person needs no install; decisions recorded in the app after that.
- **Word export (25.17).** A writer inside the app is a new dependency. Recommended: decide after
  the first pilots say which format they deliver in.
- **Tests (22.6).** The roadmap calls tests out as a decision. Recommended: yes for the case,
  bundle, vault and masking code, before a licence is sold.
- **Which documents get a record (25.14).** Recommended: the files the user adds to the case,
  hashed when added, not every file in the folder.
- **Where the due-diligence memo skill ships (25.18).** Recommended: as a catalogue plugin, since
  it is specific to one country.
- **Numbers.** 25.13 to 25.18 and 22.6 are proposed here. The area files assign the final ones
  when the items are taken in.

## Not verified

- Nothing was built or run. Rows described as fixed are taken from [Open items](OPEN.md), where
  each is marked "not run in the app".
- `dev` moved while this was written. The inventories read it at `33b70459bf` and `8171c80457`,
  about three hours before `4d3daa3f3e`.
- Offers is a proposal, and neither test has run.
- The list of open rows that touch cases comes from a keyword search of the area file.
- The two Windows signing routes come from search results.
- Sizes are the roadmap's rough guide.
