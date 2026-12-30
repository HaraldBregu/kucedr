# Security Policy

Kucedr is a desktop AI assistant that can work with local files, execute commands, and connect to
external services. This policy describes supported releases, private vulnerability reporting,
and the security boundaries in the current application.

## Supported Versions

Only the latest published desktop release receives security fixes. Older releases are unsupported;
update before checking whether an issue is already fixed.

For a report about a plugin, include its id and version alongside the desktop version. Find desktop
builds on [GitHub Releases](https://github.com/HaraldBregu/kucedr/releases).

## Reporting a Vulnerability

Email [harald.bregu@gmail.com](mailto:harald.bregu@gmail.com). Do not disclose vulnerabilities,
credentials, or exploit details in public issues or pull requests.

Include:

- A description of the issue, impact, and affected security boundary.
- Desktop or plugin version, operating system, and relevant configuration.
- Minimal reproduction steps or a proof of concept using disposable data.
- Redacted logs or screenshots, if needed to demonstrate the result.
- Whether the issue is reproducible on the latest release.

Do not send live API keys, tokens, or private documents. The maintainer will review the report,
request additional details if needed, and coordinate a fix and disclosure. Please allow time for
that process before publishing exploit details.

## Scope

Reports about these repository components are in scope:

- Electron sandbox, context isolation, navigation, preload, or IPC bypasses.
- Unauthorized file access, path traversal, command execution, or permission bypasses.
- Exposure or unauthorized use of provider credentials, MCP OAuth tokens, or account sessions.
- An app reaching another app's data or the APIs reserved for Kucedr's own pages, such as terminals.
- Exposure of conversations, memory, Library files, workspace files, or backups, also between
  workspaces and out of a sealed case.
- Vulnerabilities in plugin installation, the bundled plugins, or the checked-in backend functions.

For issues in an external provider or MCP service, report to that service as well. Include how
Kucedr contributes to the issue when reporting it here.

## Credential Handling

Credentials do not all use the same storage mechanism:

| Data | Current behavior |
| --- | --- |
| Model, database, and search API keys | Encrypted with `safeStorage` in `~/.kucedr/providers/settings.json`, in `~/.kucedr/providers/vector.json` for a vector database, or in `~/.kucedr/plugins/settings.json` for a provider whose plugin has a key setting; saving a new key requires secure storage. Keys saved as plaintext by earlier versions are encrypted the first time they are read with secure storage available |
| Plugin secrets, vector script keys, and the Anthropic API key of the Claude coding agent | Encrypted with `safeStorage`; saving one requires secure storage. A coding agent keeps any other key or sign-in itself, in its folder under `~/.kucedr/coder`, with two exceptions: on macOS Claude keeps an account sign-in in the Keychain, and OpenCode uses the `auth.json` it shares with the `opencode` command |
| Storage provider secret keys and backup passphrases | Encrypted with `safeStorage`; saving or opening them requires secure storage |
| Saved browser passwords | Encrypted with a key that `safeStorage` protects, or with the optional primary password |
| MCP secrets and local-server environment values | Encrypted with `safeStorage` when available; otherwise retained in memory |
| Account sessions | Encrypted when secure storage is available; fall back to memory when it is unavailable or persistence fails |

The secure-storage availability check rejects Linux's `basic_text` backend. Memory-only secrets
are not retained across app restarts. These protections depend on the operating system and do not
protect against a compromised desktop account.

Do not include secrets in app data, prompts, shared logs, or committed plugin manifests.

## Data on This Device

Kucedr encrypts chats, memory, attachments, profiles, the assistant's scheduled tasks, run records, browser history,
bookmarks, tabs, form data, addresses and saved passwords, coding session records, and a sealed case's
log with AES-256-GCM. Packaged builds also encrypt the browser's cookies with a key from the system. The key is protected by `safeStorage`; if
the system loses it, this data cannot be recovered. Encryption is on by default where secure storage
is available, and **Settings › Privacy** turns it on or off.

It does not cover workspace files, the Library, the knowledge index, unsent drafts, long command
output, the rest of a site's data, app data, most settings, bots with their descriptions, background tasks
and run errors, or the files a coding agent keeps for itself. Exports are readable, and a backup is encrypted for upload only
with a backup passphrase. Protect the Kucedr profile, exported files, and backups accordingly.

The app lock hides Kucedr's windows behind a passphrase, Touch ID, or Windows Hello. It does not add
encryption: whoever can read the files of your computer account is not stopped by it.

## Execution and Integration Boundaries

- Renderer windows created by `WindowFactory` use sandboxing, context isolation, disabled Node
  integration, and web security. Preload exposes typed IPC methods; privileged handlers validate callers.
- Agent reads, writes, edits, patches, and commands follow configured tool and directory permissions.
  Trusted locations, prior authorization, or explicit allow rules can permit actions without another prompt.
- Actions that resolve to `ask` are denied when a run has no interactive window. This does not prevent
  background tasks from using actions already allowed by their configuration.
- Chats from a linked channel are the exception: nobody can approve anything there, so actions that
  resolve to `ask` run, commands outside the sandbox included, in every workspace. Link only a phone
  you trust with the computer, and unlink a lost one in Settings › Channels.
- MCP approval follows the setting of each tool, then of its server. Local stdio servers run as local
  processes, and remote servers receive data supplied to their tools. Review servers and their
  approval settings before enabling them.
- Coding agents and native terminal processes can execute with the desktop user's authority. A working
  folder is not a security sandbox. See [Terminal](docs/TERMINAL.md). In a sealed case
  the assistant uses no coding agent, but bots can: what a bot does on one or in a terminal is not in
  the case log.
- Bots on a coding agent and bots' terminals run in a background process that outlives the app
  (`kucedr-agents`; not on Windows, and an AppImage runs coding agents in the app). It is reached
  over a Unix socket and a token only the user can read; what it takes on a loopback port needs the
  token of the program that posts. A permission asked while the app is closed waits for the user,
  unless the bot is set to edit and run commands without asking.
- A bot on Codex runs its commands in Codex's own sandbox, not Kucedr's. That sandbox reads the disk without
  asking, except where Kucedr keeps keys and sign-ins: those stay closed also to a command the user approves.
  The network and writes outside the bot's folder need the user's approval. A bot with full access has no
  sandbox. On Windows this holds where Codex's own `elevated` sandbox is set up; with its older sandbox, or
  none, commands can read those places too.
- A coding agent in a terminal that a bot opened by itself changes files and runs commands without asking,
  whatever the bot's setting is; opened from a chat that only plans, it only reads. It runs with the desktop
  user's authority, its own sign-in and its own tools: what you turned off for the bot does not bind it, and
  it sends the bot's description, memory and notes to its own provider. The program keeps every bot terminal
  chat among its own sessions too; deleting the chat in Kucedr does not delete that copy. The first
  message of every program, and with Codex and Cline also the bot's description, memory and notes, are part
  of the command that starts it, so another user of the same computer who lists its running programs can
  read them.

The renderer sandbox does not isolate every agent tool, installed app API, or local connector from
the rest of the machine. Install trusted extensions and review permissions before enabling automation.

## Data Sent to Services

Local use does not require a Kucedr account. External model requests, embeddings, MCP calls,
and web browsing can send task inputs or results to the configured services.
Their retention and processing policies apply to that data. **Settings › Privacy** lists the services
in use and what each one receives. Keys and passwords Kucedr recognizes are replaced with placeholders
before a chat is sent; coding agents get prompts and files as they are.

Folder backup uploads selected content to configured storage, encrypted with the backup passphrase
when one is set ([Backup](docs/BACKUP.md#encryption)). Version history sync is designed
([Cloud file synchronization](docs/STORAGE_SYNC.md)) but not wired into the app yet; once it is, it
also sends saved S3 credentials to the authenticated backend registration function for encrypted
server storage.

Kucedr does not claim formal certification for regulated data. See the
[application guide](docs/APPLICATION.md) and [contribution requirements](CONTRIBUTING.md#security-requirements)
for related workflows.
