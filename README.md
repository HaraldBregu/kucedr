<p align="center">
  <a href="https://www.kucedr.com/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="resources/readme/header-dark.svg" />
      <img src="resources/readme/header.svg" alt="Kucedr — The AI agent you own." width="1280" />
    </picture>
  </a>
</p>

<p align="center">
  An open-source AI agent for macOS, Windows, and Linux.<br />
  Run a local model or connect a hosted provider with your own API key.
</p>

<p align="center">
  <a href="https://github.com/HaraldBregu/kucedr/releases"><strong>Download Kucedr</strong></a> ·
  <a href="https://www.kucedr.com/">Website</a> ·
  <a href="docs/README.md">Documentation</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="SECURITY.md">Security</a>
</p>

## What Kucedr Can Do

Give Kucedr a project folder and ask it to turn meeting notes into a brief, compare the brief
with a PDF, or draft a follow-up email. You can type or speak, watch each tool run in the chat,
and decide which actions need your approval.

- **Organize projects.** Keep files, chats, browser sessions, and scheduled tasks separate in
  [workspaces](docs/WORKSPACES.md). Search indexed documents and bring source excerpts into chat.
- **Research and write.** Search the web, browse pages in the built-in browser, and edit Markdown
  alongside your files.
- **Work on code.** Inspect a repository, make targeted edits, and run commands or tests.
- **Lead a team of bots.** Give each bot its own prompt, tools, and chats, and run each chat on a model or on
  a coding agent such as Claude Code or Codex. Hand it work from your chat.
- **Create media.** Choose models for speech, images, music, and video independently of chat.
- **Automate routines.** Run tasks on a schedule, when files change, or from a webhook while Kucedr is
  running.
- **Extend your agent.** Install [plugins](docs/PLUGINS.md), reuse [skills](docs/SKILLS.md),
  connect MCP servers, or reach your agent through [chat channels](docs/CHANNELS.md).

Kucedr supports English and Italian, with light, dark, and system themes.
Explore the [application guide](docs/APPLICATION.md) for a walkthrough.

## Control and Privacy

- **Local data.** Kucedr stores conversations, settings, and memory on your computer. By default it
  encrypts chats and memory where secure device storage is available. You can use the app without a
  Kucedr account.
- **External services.** Hosted models, websites, and connected tools can receive prompts, files,
  and tool results. Check your embedding provider before indexing private documents. Optional
  backups upload selected folders to your configured storage.
- **Permissions.** You control file access, command execution, and MCP approvals. Trusted actions
  can run without another prompt. A phone linked to a chat channel can use every tool the
  channel has without a prompt.
- **Credentials.** Saving provider API keys requires secure device storage. When that storage is
  unavailable, Kucedr keeps account sessions and MCP secrets in memory only.

See the [security policy](SECURITY.md) for details and limitations.

## Technology

- Electron 44 and Node.js
- React 19, TypeScript, Tailwind CSS 4, and shadcn components
- Jest, Testing Library, and Playwright
- electron-vite and electron-builder

## Getting Started

### Download the desktop app

Choose a package for your operating system from [GitHub Releases](https://github.com/HaraldBregu/kucedr/releases).

1. Open Kucedr and select **Get started**. Sign in or choose **Skip**.
2. Install a model provider plugin, such as Ollama, OpenAI, or Anthropic.
3. Start a local model or save your hosted provider's API key. Hosted providers may charge for usage.
4. Choose your chat model and finish setup. Try attaching a document and asking for a summary.

The builds are not code-signed yet, so the system warns on first launch:

- **macOS:** open the app once, then choose **Open Anyway** in System Settings › Privacy & Security.
  Or run `xattr -cr /Applications/Kucedr.app` in Terminal. After an update macOS can take the new build
  for another app: it then asks again for permissions you gave, and for your Mac's password to open
  the keys Kucedr has saved.
- **Windows:** in the SmartScreen dialog, choose **More info**, then **Run anyway**.
- **Linux:** make the AppImage executable with `chmod +x Kucedr-*.AppImage`. On Ubuntu use the `.deb`:
  from Ubuntu 24.04 on, the agent can run commands only when Kucedr was installed from it.

### Run from source

Use Node.js 22.19+ and npm 11.5.1+. On macOS, the development build also needs `swiftc` and `lipo`.

```bash
npm ci
npm run dev
```

The root install includes the desktop app and bundled plugin workspaces. Follow the same setup
steps as the [desktop download](#download-the-desktop-app). You can add providers and configure
backups later in Settings.

If the normal development command cannot start on your Linux host, the following local-development
command disables Electron's sandbox. Do not use this override for production distribution:

```bash
npm run dev-linux
```

## Quality Checks

For documentation-only changes, check the touched Markdown with Prettier and verify relative links.
See [Contributing](CONTRIBUTING.md#documentation-changes) for the workflow.

For code changes, run the main local checks before submitting:

```bash
npm run quality:check
```

This runs dependency audits, TypeScript checks, ESLint, main-process tests, renderer tests, and package tests. Run the end-to-end suite separately:

```bash
npm run test:e2e
```

## Build and Package

```bash
npm run build                # Type-check and create a production build
npm run dist:win             # Windows x64 installer and portable executable
npm run dist:win:portable    # Windows x64 portable executable only
npm run dist:mac             # macOS DMG, PKG, and portable zip for x64 and arm64
npm run dist:mac:dmg         # macOS DMG for x64 and arm64
npm run dist:linux           # Linux deb, rpm, AppImage, and tar.gz archive
npm run dist:linux:appimage  # Linux AppImage
npm run dist:linux:portable  # Linux AppImage and tar.gz archive
```

### Portable releases

With Node.js 22 or newer, run `bash scripts/install.sh` on macOS or Linux, or from Git Bash on Windows.
It selects the latest published Kucedr release for the current OS and architecture, then places
the portable app in `%LOCALAPPDATA%\Programs\Kucedr`, `~/Applications`, or `~/.local/bin`,
respectively. Windows and Linux builds support x64; macOS builds support x64 and arm64.
If the latest Kucedr release has no matching portable build, the script reports it and stops.

On Windows, download `Kucedr-Portable-<version>-x64.exe` and run it directly. It temporarily
extracts its application files while Kucedr is running, but does not install file associations or
uninstall records and does not require administrator access. Its first notification adds a shortcut
to the Start menu, which Windows needs to show it.

On Linux, download the AppImage, mark it executable, and launch it. If AppImage mounting or FUSE
is unavailable, extract the `.tar.gz` release and run `kucedr-desktop` from the extracted folder.
Neither option requires a package installation.

Kucedr settings, conversations, workspace files, and generated data remain under
`%USERPROFILE%\.kucedr` on Windows or `$HOME/.kucedr` on Linux. Electron runtime data remains in
`%APPDATA%\Kucedr` on Windows or `$XDG_CONFIG_HOME/Kucedr` on Linux, normally
`$HOME/.config/Kucedr`. Portable updates are manual: close Kucedr and replace the executable or
extracted application; the profile data remains in place.

Portable packaging does not bypass AppLocker, WDAC, Linux `noexec`, endpoint security, or network
policy. Protected command execution may require administrator or IT setup, and browser automation in
background runs, such as scheduled tasks, requires an installed, permitted Google Chrome. Kucedr reports
these limitations without preventing chat and other supported features from running.

## Project Structure

- `src/main` contains the Electron main process, agent runtime, model integrations, media services, transcription, IPC, and application services.
- `src/renderer/src` contains the React user interface.
- `src/preload` exposes the narrow bridge between the renderer and main process.
- `src/shared` contains cross-process types and API contracts.
- `src/main/terminal` contains the PTY lifecycle behind the typed terminal IPC API. See [Terminal IPC Architecture](docs/TERMINAL.md).
- `resources/plugins` contains the two bundled plugins, `bootstrap` and `kucedr`, with their apps, scripts, skills, themes, and models.
- `src/main/agent` contains sessions, tools, skills, knowledge, sandboxing, and permission policy.
- `src/main/bots`, `src/main/memory`, `src/main/tasks`, and `src/main/plugins` contain the bots, memory, scheduled tasks, and plugin installation.
- `src/main/models` contains provider-specific model integrations. See
  [Provider Reference](docs/PROVIDERS.md) for where providers come from and what the runtime supports.
- `src/main/cloud` and `src/main/storage` keep account and cloud behavior behind replaceable ports.
  See [Account and Cloud Architecture](docs/CLOUD.md).

## Security

Renderer windows use sandboxing, context isolation, disabled Node integration, and web security. Preload APIs expose narrow typed IPC methods, and agent writes, edits, patches, and command execution are subject to the permission policy.

See [SECURITY.md](SECURITY.md) for the security policy and vulnerability reporting process.

## Releases

The [release pipeline](.github/workflows/pipeline.yml) builds installers on pushes to `main`.
Version tags matching the app version publish a GitHub prerelease.
See [Development, Testing, and Deployment](docs/DEVELOPMENT.md) for local checks.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, workflow, and code standards. Behavioral guidelines for AI-assisted contributions are in [AGENTS.md](AGENTS.md).

## License

[MIT](LICENSE) © 2026 Harald Bregu
