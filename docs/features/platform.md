# Platform, packaging, and source map

## Platform and packaging

Guide: [Development](../DEVELOPMENT.md) · [Releasing](../RELEASING.md)

Kucedr is built with electron-builder for macOS, Windows and Linux, with app id `com.kucedr.kucedr` and product name **Kucedr**. The commands that build each file are in [Development](../DEVELOPMENT.md).

| System  | Architectures                     | Files                                                                                                  |
| ------- | --------------------------------- | ------------------------------------------------------------------------------------------------------ |
| macOS   | x64 and arm64, no universal build | `Kucedr-<version>-<arch>.dmg`, `Kucedr-installer-<version>-<arch>.pkg`, `Kucedr-<version>-<arch>.zip`  |
| Windows | x64                               | Installer `Kucedr-<version>.exe`, portable `Kucedr-Portable-<version>-x64.exe`                         |
| Linux   | x64                               | `Kucedr-<version>.deb`, `Kucedr-<version>.rpm`, `Kucedr-<version>.AppImage`, `Kucedr-<version>.tar.gz` |

There is no arm64 build for Windows or Linux.

#### Installers

- **macOS.** Dark mode support, and a hardened runtime with entitlements for the microphone, the camera and the automation of other apps, which applies once the builds are signed. `Info.plist` carries 15 usage descriptions (microphone, camera, sound capture, Apple events, local network, Bluetooth, the Documents, Desktop and Downloads folders, removable and network disks, cloud folders, other apps' data, photos, music), most of them worded for programs the user runs in Kucedr; Italian versions ship too. The `.pkg` upgrades an installed copy in place.
- **Windows.** The installer is not one-click: the user may choose the folder; it installs for the current user, adds the desktop shortcut **Kucedr**, offers English and Italian with a language picker, does not start the app at the end and keeps the app's data on uninstall. The portable `.exe` runs as the current user.
- **Linux.** The executable is `kucedr-desktop`, with a desktop entry **Kucedr**. The `.deb` depends on the usual Electron libraries plus `bubblewrap`, `socat` and `ripgrep`, which the command sandbox and the search tools use; the `.rpm` only recommends those three. The `.deb` and `.rpm` install the app under `/opt/Kucedr` with an AppArmor profile for `kucedr-desktop` where AppArmor is on, and the command sandbox starts through a wrapper that uses that profile, as Ubuntu 24.04 and later require. Where the sandbox cannot start, commands that need it fail with "Ask IT to provide bubblewrap, socat, and ripgrep and permit unprivileged user namespaces. Chat and non-command tools remain available." ([Permissions](../PERMISSIONS.md)).
- **Portable forms.** The macOS `.zip`, the Windows portable `.exe`, the AppImage and the `.tar.gz` keep their data in the home folder like an installed app. `scripts/install.sh` downloads the newest published build for the current system (the portable `.exe` on Windows, the `.dmg` on macOS, the AppImage on Linux; x64, and arm64 on macOS) and puts the app in a per-user place; it needs Node.js 22 or newer and `curl`.

#### Signing

- Release builds are not code-signed and not notarized. macOS Gatekeeper and Windows SmartScreen warn at the first launch, and the release text says so.
- Because of this the app cannot install its own update on macOS and Windows (see below).

#### Updates

- Only the packaged app checks for updates: on GitHub, when the main window opens and then every 4 hours, without an install ID. It never downloads on its own.
- **Settings › General**, **Updates** ("Stable releases only, beta releases too, or no update checks"): **Stable** (default), **Beta**, **Off**. A newer version shows the button **Update to {{version}}** in the sidebar footer. On Linux it downloads the update and restarts the app; on macOS and Windows it opens the release page in the browser, where the user downloads the installer.
- Releases are published on GitHub by the pipeline as pre-releases named "Kucedr v<version> beta", with the installers, the update feed files and the reports of a clean-install network check. The check runs a build of the same code on each system and fails the release when the app contacts any host outside a short list of GitHub hosts ([Development](../DEVELOPMENT.md)).

#### Requirements

- **Users on Linux** need a system keyring other than the plain-text backend for encryption and saved keys, and `bubblewrap`, `socat`, `ripgrep` and unprivileged user namespaces for sandboxed commands.
- **Developers** need Node.js 22.19 or later and npm 11.5.1 or later (`engines` in `package.json`). On macOS, `npm run dev` and every macOS packaging script compile the owner helper of the app lock, which needs `swiftc` and `lipo`. A build made without `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` has no account features ([Cloud](../CLOUD.md)). Setup, commands and checks are in [Development](../DEVELOPMENT.md).

#### Platform differences

| Feature                                                         | macOS                                                                                   | Windows                     | Linux                                                     |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------- | --------------------------- | --------------------------------------------------------- |
| Unlock without the passphrase                                   | Touch ID, where the Mac has it                                                          | Windows Hello, where set up | None                                                      |
| **Forgot passphrase?**                                          | Helper program: Touch ID or the account password                                        | Windows Hello               | `pkexec`                                                  |
| Keystore for encryption and keys                                | Keychain                                                                                | Data Protection             | A keyring; the plain-text backend is refused              |
| Data folder closed to other users                               | Mode 0700                                                                               | No rights set by the app    | Mode 0700                                                 |
| Agents daemon (bots' programs keep running when the app closes) | Yes                                                                                     | No, they end with the app   | Yes; from an AppImage, coding-agent turns stay in the app |
| **Local Network** question                                      | A button in the system permissions list makes macOS ask; the answer cannot be read back | Not asked                   | Not asked                                                 |
| Screen capture picker                                           | The system picker on macOS 15 or later (packaged app); else the app's dialog            | The app's dialog            | The app's dialog                                          |
| Self-installing updates                                         | No                                                                                      | No                          | Yes                                                       |

#### Languages

- English and Italian, chosen under **Settings › General**, **Language**. Pages, dialogs, menus, the tray, notifications and the messages the main process writes for the user take their texts from the label files in `resources/i18n`. What the operating system or a service answers, and what is written for the model, stay as they are.

#### Development and packaged runs

- A run from source uses the debug data folder and profile, shows developer tools and the **Developer** menu, logs at debug level to the console, reads `.env`, offers a fake VPN provider for testing, registers itself for `kucedr://` links only while it runs, and never checks for updates. A packaged app does none of these ([Development](../DEVELOPMENT.md)).

#### Not connected

- The **Stable** update channel is offered only releases that are not marked as pre-releases. The pipeline marks every release as a pre-release, so a Stable user gets an update only after someone removes that mark on GitHub by hand; **Beta** users are offered every release.

## Source map

Top-level folders of the source tree. Start-up and windows are files at the top of `src/main` (`index.ts`, `runtime.ts`, `bootstrap.ts`, `window_factory.ts`, `protocol.ts`, `menu.ts`, `updater.ts`); [Architecture](../ARCHITECTURE.md) describes how the parts connect.

| Folder                                                | Holds                                                                                                                                                                     |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main/agent`                                      | The main assistant: run loop (`runner`), tools, permissions, command sandbox, sessions, system prompt, context, compaction, skills, knowledge, realtime voice, recordings |
| `src/main/apps`                                       | Plugin apps: manifests, registry, windows, per-app storage                                                                                                                |
| `src/main/attachments`                                | Files staged for a chat and the list of picked files                                                                                                                      |
| `src/main/backup`                                     | Folder backup to S3-compatible storage: settings, schedule, script process, restore                                                                                       |
| `src/main/bots`                                       | The bots' own harness, engines, listeners that start their tasks, the board, their tools                                                                                  |
| `src/main/browser`                                    | Data of the browser pane: bookmarks, history, saved passwords, cookies, imports, connections, saved tabs                                                                  |
| `src/main/case`                                       | Sealed cases: captures, chained log, timestamps, export and check                                                                                                         |
| `src/main/channels`                                   | Chat-app channels, each run as a plugin script in its own process                                                                                                         |
| `src/main/cloud`                                      | The Kucedr account: Supabase client, sign-in, session, deep links, usage and credits                                                                                      |
| `src/main/coding`                                     | Coding agents: adapters, the worker host, sessions, projects, credentials, skills                                                                                         |
| `src/main/daemon`                                     | The agents daemon and its client (not on Windows)                                                                                                                         |
| `src/main/data`                                       | Export, purge and storage use                                                                                                                                             |
| `src/main/database`                                   | Vector database settings, keys and the script process                                                                                                                     |
| `src/main/drive`                                      | A Google Drive client; the app reads only its sign-in status, for the Privacy page                                                                                        |
| `src/main/editor`                                     | The workspace editor's model choices                                                                                                                                      |
| `src/main/events`                                     | The work event log, the board feed and reports to chats                                                                                                                   |
| `src/main/frames`                                     | Documents drawn by plugin scripts, served at `kucedr-script://frame/<id>`                                                                                                 |
| `src/main/git`                                        | The app's git calls, all through `run.ts`                                                                                                                                 |
| `src/main/ipc`                                        | IPC handlers, one module per domain, and `core` (registration, error envelope, caller check)                                                                              |
| `src/main/library`                                    | The Library: add, folders, move, download, delete, list                                                                                                                   |
| `src/main/lock`                                       | The app lock: passphrase, idle watch, Touch ID, Windows Hello, owner check                                                                                                |
| `src/main/mask`                                       | Values hidden from the model: detection, placeholders, restoring, badges                                                                                                  |
| `src/main/mcp`                                        | MCP client, server records, sign-ins, local servers, known tools                                                                                                          |
| `src/main/memory`                                     | The memory service: learn, recall, tidy, settings                                                                                                                         |
| `src/main/messaging`                                  | The bot network between accounts, over the relay                                                                                                                          |
| `src/main/models`                                     | Model adapters by kind and protocol, pricing                                                                                                                              |
| `src/main/notifications`                              | Desktop notifications                                                                                                                                                     |
| `src/main/plugins`                                    | Plugin install, catalogue, scan, settings, scripts and hooks                                                                                                              |
| `src/main/privacy`                                    | Privacy Mode (switched off), the `.onion` rule, the voice socket factory, restart                                                                                         |
| `src/main/profile`                                    | The profile files `IDENTITY.md`, `SOUL.md`, `USER.md`                                                                                                                     |
| `src/main/providers`                                  | The store of provider settings and sealed keys                                                                                                                            |
| `src/main/quit`                                       | The held quit and the work that runs at a real quit                                                                                                                       |
| `src/main/recorder`                                   | Microphone, camera and screen recorders                                                                                                                                   |
| `src/main/retention`                                  | The hourly deletion of old chats                                                                                                                                          |
| `src/main/runs`                                       | Records, logs and stopping of the commands the `bash` tool starts                                                                                                         |
| `src/main/search`                                     | Web search engines and their settings                                                                                                                                     |
| `src/main/shared`                                     | Helpers: logger, data and settings locations, atomic writes, secure storage, secret stores                                                                                |
| `src/main/shield`                                     | Address checks, tracker and malware lists, leak checks for the browser and outgoing requests                                                                              |
| `src/main/storage`                                    | Storage connections, paths and protected places for the backup; `cloud` and `local` hold a version sync that is not connected ([Storage sync](../STORAGE_SYNC.md))        |
| `src/main/tasks`                                      | Background tasks: schedules, triggers, runs, approvals, proposals                                                                                                         |
| `src/main/terminal`                                   | The PTY manager, shells, terminal programs, shell integration                                                                                                             |
| `src/main/vault`                                      | Encryption of stored data                                                                                                                                                 |
| `src/main/vpn`                                        | The VPN provider registry and the fake provider of development runs; no real provider ships                                                                               |
| `src/main/workspaces`                                 | Workspaces: records, resolution, switching, sealing, excluded folders                                                                                                     |
| `src/renderer/src/auth`                               | The start-up gate and the setup check                                                                                                                                     |
| `src/renderer/src/board`                              | The board of bots                                                                                                                                                         |
| `src/renderer/src/bots`                               | The Bots window                                                                                                                                                           |
| `src/renderer/src/chat`                               | Chat routes and how a chat opens                                                                                                                                          |
| `src/renderer/src/components`                         | Shared interface parts (`ui`, `app`, `kibo-ui`, `prompt-kit`, …)                                                                                                          |
| `src/renderer/src/contexts`                           | React contexts: app, account, onboarding, chat session, command menu                                                                                                      |
| `src/renderer/src/experience`                         | The command menu and page transitions                                                                                                                                     |
| `src/renderer/src/hooks`                              | Shared hooks, among them the lock state, runs, tasks and the board                                                                                                        |
| `src/renderer/src/lib`                                | Helpers: audio, microphone, sounds, links, providers, text                                                                                                                |
| `src/renderer/src/lock`                               | The lock gate and the lock screen                                                                                                                                         |
| `src/renderer/src/pages`                              | `start`, `home`, `workspace`, `library`, `tasks`, `channels`, `settings`                                                                                                  |
| `src/renderer/src/spaces`                             | Workspaces in the interface: create, excluded folders, pictures                                                                                                           |
| `src/shared/providers`                                | Custom providers, pricing, validation                                                                                                                                     |
| `src/shared/splits`                                   | The one-function tools of bots, split from the main tools                                                                                                                 |
| `src/shared/triggers`                                 | Helpers for the triggers of background tasks                                                                                                                              |
| `src/preload`                                         | No folders: one file per `window.*` API, `index.ts` that exposes them, types in `index.d.ts`                                                                              |
| `resources/bin`                                       | The macOS owner helper of the app lock, built by `scripts/owner.mjs` and not kept in git                                                                                  |
| `resources/bots`                                      | Bot pictures                                                                                                                                                              |
| `resources/i18n`                                      | Interface texts, `en` and `it`: `main.json`, `menu.json`, `tray.json`                                                                                                     |
| `resources/icons`                                     | App, tray, installer and coding-agent icons                                                                                                                               |
| `resources/it.lproj`                                  | Italian macOS usage descriptions                                                                                                                                          |
| `resources/plugins`                                   | The bundled plugins `bootstrap` and `kucedr`                                                                                                                              |
| `resources/readme`                                    | README header images                                                                                                                                                      |
| `resources/shield`                                    | The browser shield's filter lists (EasyList, EasyList Cookie, EasyPrivacy, URLhaus)                                                                                       |
| `resources/sounds`                                    | Feedback sounds, bundled by the renderer                                                                                                                                  |
| `resources/templates`                                 | `BOOTSTRAP.md`, `IDENTITY.md`, `SOUL.md`, `USER.md`                                                                                                                       |
| `resources/terminal`                                  | Shell integration for `bash` and `zsh`                                                                                                                                    |
| `resources/bwrap`, `resources/entitlements.mac.plist` | Files, not folders: the Linux sandbox launcher and the macOS entitlements                                                                                                 |
| `supabase/functions`                                  | Edge functions `kucedr-ai`, `credits`, `stripe-webhook`, the four unused `storage-*` functions, and `_shared`                                                             |
| `supabase/migrations`                                 | The account back end's SQL migrations                                                                                                                                     |
| `supabase/scripts`                                    | `drop_all.sql`, which drops everything                                                                                                                                    |
| `packages/icons`                                      | The icon set `@kucedr/icons`                                                                                                                                              |
