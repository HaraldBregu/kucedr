# Development, Testing, and Deployment

This is the canonical workflow for developing, testing, pushing, and deploying Kucedr.

This repository builds one product, the Electron app, released on GitHub Releases. Two related projects
have their own repositories:

| Project | Repository | Released as |
| --- | --- | --- |
| Website | [kucedr-web](https://github.com/HaraldBregu/kucedr-web) | www.kucedr.com |
| Plugin catalogue | [plugins-registry](https://github.com/Kucedr/plugins-registry) | One GitHub Release per plugin version, listed in its `index.json` |

The private root package also manages four npm workspaces, the parts of the bundled Bootstrap plugin
that need a build. They share the root `package-lock.json` and ship inside the app:

| Workspace in `resources/plugins/bootstrap` | Purpose |
| --- | --- |
| `apps/notes` | The Notes app |
| `scripts/chart` | Charts in chats and Markdown files |
| `scripts/backup-s3` | Cloud backup to S3-compatible storage |
| `scripts/vector-db` | Remote vector databases for Knowledge |

## Prerequisites

Install:

- Git
- Node.js 22.19 or newer
- npm 11.5.1 or newer
- On macOS, `swiftc` and `lipo` from the Xcode command line tools: `scripts/owner.mjs` builds a small
  helper with them before `npm run dev` and the `dist:mac*` commands

Confirm the active versions from the repository root:

```sh
node --version
npm --version
git --version
```

The repository declares npm `11.13.0` in `packageManager`. Use that version when changing
dependencies or regenerating the lockfile:

```sh
npm install --global npm@11.13.0
```

## First-time setup

Clone the repository and install all root and workspace dependencies:

```sh
git clone --origin kucedr https://github.com/HaraldBregu/kucedr.git
cd kucedr
npm ci
```

The commands below push to and pull from a remote named `kucedr`; without `--origin` Git names it `origin`.

`npm ci` uses the committed lockfile and links the four workspaces. The root `postinstall` script
installs the Electron binary and makes the `node-pty` helper executable on macOS.

Use `npm install` instead of `npm ci` only when intentionally adding, removing, or updating
dependencies. Commit both the affected `package.json` and the root `package-lock.json`.
Do not create lockfiles inside the workspaces.

## MCP OAuth callback setup

HTTP MCP authorization runs directly between Kucedr and the authorization server discovered
from the MCP server. It does not use Supabase.

The callback port depends on where the OAuth client comes from:

- Preset client (a client ID from plugin settings, such as the Google and Microsoft plugins, or
  typed in the connector's advanced settings): the callback is
  `http://127.0.0.1:3001/oauth/callback`. Register this exact URL with its authorization server.
- Self-registered client (dynamic client registration): the first sign-in asks the OS for a free
  port and registers that callback through the MCP SDK. Later sign-ins reuse the port from the
  server's stored `redirect_uris`, so the registration and silent token refresh survive. If that
  port is taken, the sign-in fails like an occupied fixed port.

Either way the listener opens only during a sign-in.

`CLIENT_REDIRECT_URL` optionally overrides the callback for all HTTP MCP connections.
Use an HTTP loopback address with an explicit port. Prefer `127.0.0.1` or `[::1]` over
`localhost` to avoid hostname resolution differences. The listener is bound before OAuth
registration or browser launch; its actual URL is used unchanged for registration,
authorization, and code exchange. An occupied fixed port fails rather than silently changing
a registered URL. The listener closes on callback, cancellation, error, or timeout.

For native OAuth clients that permit variable loopback ports, set
`CLIENT_REDIRECT_URL=http://127.0.0.1:0/oauth/callback`. Port `0` asks the OS to allocate an
available port; it is never sent to the authorization server. Do not use this option for a
pre-registered client requiring an exact fixed port. A dynamically registered client whose
registered callback differs is registered again before starting a new interactive flow.

Google Workspace uses the same callback and PKCE/state flow. A plugin's MCP server declares its static
scopes and OAuth parameters in `mcp/<server>/manifest.json`, as `scopes` and `oauth`. An empty
`scopes` array leaves scope selection to the server's OAuth discovery or tool challenges.
The MCP servers of the Google plugin always read their OAuth client from the plugin's settings
(**Client ID** and **Client Secret**, stored in `~/.kucedr/plugins/settings.json`, the secret
encrypted); their MCP settings pages do not accept or display credentials. For a Google Desktop app
OAuth client, variable loopback ports are supported. A Google Web application OAuth client requires
the exact registered callback. Never reuse an account sign-in callback for an MCP connection.

For Microsoft 365, follow [Microsoft MCP setup](MICROSOFT.md) to register an Entra desktop
client, grant server permissions, and set **Tenant ID** and **Client ID** in the Microsoft plugin settings.
Microsoft Learn requires no credentials.

The generic client supports pre-registered clients and dynamic client registration, with
SDK authorization-server discovery, PKCE S256, per-attempt state validation, and token
refresh. It does not currently publish a hosted OAuth client metadata document. Provider
policies and supported registration methods still determine whether a particular MCP server
can authorize Kucedr.

References: [MCP authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization),
[OAuth for native apps](https://www.rfc-editor.org/rfc/rfc8252), and
[Google desktop OAuth](https://developers.google.com/identity/protocols/oauth2/native-app).

## Run the Electron app for development

Start the normal development environment:

```sh
npm run dev
```

This starts electron-vite with hot reload, sourcemaps, and the main-process inspector.
Stop it with `Ctrl+C`.

Every command in the table below keeps its data in `~/.kucedr_debug`, never in the `~/.kucedr` of an
installed Kucedr, and the two apps can run side by side. The first start is a new, empty profile. To
start over, delete `~/.kucedr_debug` and Electron's `Kucedr_debug` folder.

`kucedr://` links, such as the one that ends a Google sign-in, open the app that was started last. On
macOS they return to the installed app when the debug app quits; on Windows, start the installed app
again. On Linux they always open an installed deb or rpm app.

Available application modes:

| Command                     | Mode        | Use case                                            |
| --------------------------- | ----------- | --------------------------------------------------- |
| `npm run dev`               | development | Normal local development                            |
| `npm run dev:staging`       | staging     | Verify staging configuration                        |
| `npm run dev:prod`          | production  | Exercise production configuration without packaging |
| `npm run dev-linux`         | development | Linux host that requires the sandbox override       |
| `npm run dev-linux:staging` | staging     | Staging with the Linux sandbox override             |
| `npm run dev-linux:prod`    | production  | Production with the Linux sandbox override          |

The `dev:*` commands always run a live development server; they do not create installers.
The `dev-linux*` commands disable Electron's sandbox and are only for local hosts where the
normal command cannot start. Do not use that override for production distribution.

When it runs from the repository, Kucedr reads an optional root `.env` file as the Electron main process
starts; a packaged app never does. Keep local credentials in `.env`; the file is ignored by Git.
Provider credentials are configured in the application settings.

See [Account and Cloud Architecture](CLOUD.md) for the provider-neutral boundaries and
[Supabase Adapter](SUPABASE.md) for the current infrastructure-specific development setup.

### Bundled packages

`npm run dev` and `npm run build` also build the four workspaces. To build or test only those:

```sh
npm run build:packages
npm run test:packages
```

Each test is a smoke test of the built entry, so build first.

## Test the repository

### Fast checks while coding

Run the checks closest to the code being changed:

```sh
npm run typecheck:app       # Electron main, preload, and renderer TypeScript
npm run test:main           # Main-process Jest project
npm run test:main:agent     # The agent's tests only
npm run test:renderer       # Renderer Jest project
npm run test:terminal       # Starts a real shell through node-pty
npm run lint:skills         # The bundled skills
```

Run one Jest test file by passing its path:

```sh
npm run test:main -- tests/unit/main/agent/session/session-persistence.test.ts
npm run test:renderer -- tests/unit/renderer/knowledge-settings.test.tsx
```

### Full local quality gate

The intended comprehensive local gate is:

```sh
npm run quality:check
```

It runs, in order, and stops at the first step that fails:

1. `quality:audit`: `npm audit` of the production dependencies and of the packages Vite bundles into
   the renderer (`scripts/audit.mjs`). It fails with 1 when an advisory rated high or critical is
   not listed as known in `scripts/advisories.json`, and with 2 when the audit could not run at all
   (no network, a registry error), so an audit that did not happen is never a pass. Known advisories
   that are no longer reported are named, so the list can shrink.
2. App typechecks, and the typecheck of any bundled package that has one.
3. `quality:lint`: ESLint as a gate (`scripts/warnings.mjs`). Any error fails. Warnings are counted
   per rule against `scripts/warnings.json`, grouped by what they can break, and a rule with more
   warnings than recorded fails; a rule that is not recorded may have none.
4. Main-process Jest tests.
5. Renderer Jest tests.
6. `test:packages`: the `test` script of each of the four bundled packages, a smoke test of the
   built entry (`smoke.mjs`). A package without a `test` script fails the step. Build the packages
   first (`npm run build:packages`); the log names each package that ran.

Two commands only report and never fail on what they find: `npm run quality:audit:report` (every
dependency, development ones included) and `npm run lint` (every warning with its place).

When a dependency advisory is accepted for now, add it to `scripts/advisories.json` with its id.
When warnings are fixed, lower the number in `scripts/warnings.json`; do not raise one to let a
new warning in.

Also verify formatting without rewriting files:

```sh
npm run format:check
```

The `verify` job of the pipeline runs `quality:check`. Run it locally before submitting changes.

### Production build

Build the Electron application:

```sh
npm run build
```

Successful output is written to `out/`. The build also writes the `dist/` directory of each bundled
package.

Run the compiled Electron app without creating an installer:

```sh
npm run build
npx --no-install electron .
```

### Build installers locally

Build installers on the native target operating system:

| Operating system | Command                       | Output                                           |
| ---------------- | ----------------------------- | ------------------------------------------------ |
| Windows          | `npm run dist:win`            | x64 NSIS and portable `.exe`                     |
| Windows          | `npm run dist:win:portable`   | x64 portable `.exe` only                         |
| macOS            | `npm run dist:mac`            | x64/arm64 `.dmg`, `.pkg`, and portable `.zip`    |
| macOS            | `npm run dist:mac:dmg`        | x64/arm64 `.dmg` only                            |
| macOS            | `npm run dist:mac:portable`   | x64/arm64 portable `.zip` only                   |
| Linux            | `npm run dist:linux`          | x64 `.deb`, `.rpm`, `.AppImage`, and `.tar.gz`   |
| Linux            | `npm run dist:linux:appimage` | x64 `.AppImage`                                  |
| Linux            | `npm run dist:linux:portable` | x64 `.AppImage` and `.tar.gz`                    |

Artifacts are written to the root `dist/` directory. `dist:win`, `dist:mac`, and `dist:linux` pass
`--publish never`. The other commands do not: `electron-builder.json` names the GitHub repository as
publisher for the app's update check, and in CI electron-builder uploads there on its own when it finds
a version tag or a draft release.
Run those commands only on your own machine.

Code signing is currently off: `electron-builder.json` sets macOS `notarize` to `false` and
Windows `forceCodeSigning` to `false`, so beta installers are unsigned. Signing a build requires
re-enabling those options and supplying `CSC_LINK` and `CSC_KEY_PASSWORD` (plus Apple
notarization credentials for macOS). There are no development/staging distribution scripts in the
current root manifest.

`scripts/uuid.cjs` gives the macOS program a build ID of its own while electron-builder packs it.
Electron ships the same ID in every app of one version, and macOS tells apps apart by it when it
keeps the answer to its Local Network question.

On Linux the command sandbox starts bubblewrap through the `resources/bwrap` that the package puts in
`/opt/Kucedr`, where commands can't change it. It keeps the AppArmor profile that the `.deb` installs
for `kucedr-desktop`, because Ubuntu 26.04 has one for bubblewrap that stops the sandbox. The name in
that file must stay the `executableName` in `electron-builder.json`, and the folder the
`productName`.

Building `.rpm` locally requires the `rpm` tool on the build machine (`sudo apt-get install rpm`
on Debian and Ubuntu).

The Windows portable target runs as the current user. It extracts to a temporary
directory for the lifetime of the process, so enterprise policies that prohibit execution from
temporary or user-writable locations still require an IT exception. The macOS `.zip` is the
portable form of the `.app` bundle. The Linux archive is the
fallback when AppImage mounting or FUSE is unavailable. All portable formats keep application data
in the user profile and require manual replacement for upgrades.

### End-to-end tests

The Playwright suite launches the compiled Electron application, so build first:

```sh
npm run build
npm run test:e2e
```

The tests run serially because they share an Electron window. HTML reports are written to
`playwright-report/`; screenshots and other artifacts are written to `test-results/`.

### Coverage

Run Jest with coverage:

```sh
npm run test:coverage
```

The configured global thresholds are 50% for branches, functions, lines, and statements.
Reports are written to `coverage/`.

### Match the automated CI gate

`.github/workflows/pipeline.yml` runs on pull requests targeting `main`, pushes to `main`,
version tags, and manual dispatch. Its `verify` job runs these commands:

```sh
npm ci
npm run build:packages
npm run quality:check
npm run build
xvfb-run -a npm run test:e2e
```

Its `links` job opens a `kucedr://plugins/<id>` link in the built app on macOS, Windows, and Linux
(`tests/e2e/plugin-links.spec.ts`).

Newer pushes cancel an older in-progress CI run for the same branch. A cancelled run
therefore does not necessarily mean a test failed; inspect the newest run.

## Push a normal change

Pull requests targeting `main` and pushes to `main` run the `verify` and `links` jobs, which validate
the change without publishing anything. A push to a feature branch alone triggers nothing until
a pull request exists.

Create a branch:

```sh
git switch -c your-change
```

Before committing:

```sh
git status --short
git diff --check
npm run typecheck
npm run build:packages
npm run test:packages
npm run build
```

Stage only the intended files, commit, and push:

```sh
git add path/to/file
git commit -m "describe the change"
git push --set-upstream kucedr your-change
```

Open a pull request and record the local checks run. Wait for the latest `Pipeline` run to pass
before merging into `main`.

## Deployment

| Tag | Workflow | Result |
| --- | --- | --- |
| `v1.2.3` | `Pipeline` | Unsigned installers in a GitHub Release |

`Pipeline` runs its `prepare` and `build` jobs on every push to `main` and on manual dispatch
after `verify` and `links` pass: they build and upload installers as workflow artifacts, but only a
`v*.*.*` tag publishes a GitHub Release.
Superseded branch runs are cancelled; a tag run always finishes.

### One-time GitHub setup

The release build is unsigned. It sets `CSC_IDENTITY_AUTO_DISCOVERY=false` so a certificate in
the runner keychain is never picked up, and no signing or notarization secrets are required.
To ship signed installers, re-enable `notarize` and `forceCodeSigning` in
`electron-builder.json` and add the certificate and Apple credentials as Actions secrets.

The build reads two repository variables and inlines them into the packaged main process:

| Variable                    | Purpose                                   |
| --------------------------- | ----------------------------------------- |
| `SUPABASE_URL`              | Account and cloud-record backend URL      |
| `SUPABASE_PUBLISHABLE_KEY`  | Public client key for that backend        |

They are Actions **variables**, not secrets, because both values are public client values.
Without them the installers build but cloud sign-in stays disabled. A local build falls back to the
same names in the root `.env`. See [Supabase Adapter](SUPABASE.md).

### Release safety rules

- Always pass `--no-git-tag-version` to `npm version`. A bare `npm version` creates a
  generic `vX.Y.Z` tag that can trigger the Electron workflow accidentally.
- Push one explicit tag. Never use `git push --tags`.
- Never move or reuse a release tag.
- Wait for CI on the version commit before pushing its deployment tag.

### Release preflight

Run this preflight before a release:

```sh
git switch main
git pull --ff-only kucedr main
git status --short
```

Continue only when `git status --short` has no output. This ensures the version commit and
release tag are created from the current `main` branch rather than an unmerged feature
branch.

Also run the performance check and compare it with the baseline in
[Performance](roadmap/PERFORMANCE.md#performance-check-27). Quit `npm run dev` first, because the
build rewrites `out/`:

```sh
npm run build
npm run perf
```

Also run the clean-install network check (roadmap 22.5). It drives the app through the inspector, which
a release build refuses, so it needs a packaged build of its own in `dist-check/`, never to be shipped.
Quit Ollama first, because the check runs its own local model server on port 11434. On Windows the
executable is `dist-check/win-unpacked/Kucedr.exe`, on Linux `dist-check/linux-unpacked/kucedr-desktop`:

```sh
KUCEDR_NETWORK_CHECK=1 npx electron-vite build
npx electron-builder --dir --publish never -c.electronFuses.enableNodeCliInspectArguments=true -c.directories.output=dist-check
node scripts/network.mjs dist-check/mac-arm64/Kucedr.app/Contents/MacOS/Kucedr
```

When dependencies changed since the last release, also regenerate the third-party notices that
ship with the app and are linked from Settings → General, and commit the result:

```sh
npm run notices
```

Refresh the bundled tracker, ad, cookie-banner, and malware lists (roadmap 13.1, 13.12, and 13.15)
before each release and commit them; the app never downloads them:

```sh
curl -fsSL -o resources/shield/easyprivacy.txt https://easylist.to/easylist/easyprivacy.txt
curl -fsSL -o resources/shield/easylist.txt https://easylist.to/easylist/easylist.txt
curl -fsSL -o resources/shield/easylist-cookie.txt https://secure.fanboy.co.nz/fanboy-cookiemonster.txt
curl -fsSL -o resources/shield/urlhaus.txt https://malware-filter.gitlab.io/malware-filter/urlhaus-filter-domains-online.txt
curl -fsSL -o resources/shield/easylist.txt https://easylist.to/easylist/easylist.txt
curl -fsSL -o resources/shield/easylist-cookie.txt https://secure.fanboy.co.nz/fanboy-cookiemonster.txt
```

The performance check launches the built app with a throwaway profile three times, opens a seeded
100-turn chat, and streams a 600-chunk reply into it from a local mock model. It prints bundle sizes,
the median time to the first window and the first render, the time to open the chat, memory use, and
the frame rate, long frames and long tasks during the stream. Keep the window visible while it runs; a
covered window is throttled and reports a lower frame rate. `npm run perf:startup` measures the start
in more detail, up to a chat that can be typed in, and `npm run mask` checks that secrets typed in a
chat do not reach the model. Both need a build.

The network check starts that build on a new data folder, leaves it at the welcome screen for 30 minutes
(a second argument sets the minutes), goes through setup, where it installs the Ollama plugin from the
catalogue and picks the local model server's model, and sends one chat. It records every host from
Chromium's net log and from the main process's Node sockets, writes `dist/network-<platform>.json`
and exits with 1 when a host is neither loopback nor in `ALLOWED` in `scripts/network.mjs`,
when one of the two recordings saw nothing, or when the machine slept during the run, so keep it
awake. It does not see programs the app starts. The app's own update check is not in the report
either: a `--dir` build has no `app-update.yml` on macOS and Windows, and on Linux the updater works
only from an AppImage or an installed package. The `build` job of the pipeline makes the same build
and runs the check on macOS, Windows and Linux, and uploads the three reports with the installers.

### Release the Electron app

The root manifest version and tag must match exactly.

1. Complete the [release preflight](#release-preflight).

2. Set the next version without creating npm's automatic tag:

   ```sh
   npm version 1.1.0 --no-git-tag-version
   ```

3. Review the version changes and run the release checks:

   ```sh
   git diff -- package.json package-lock.json
   npm ci
   npm run build
   npm run quality:check
   ```

4. Commit and push the release version:

   ```sh
   git add package.json package-lock.json
   git commit -m "release app v1.1.0"
   git push kucedr main
   ```

5. Wait for the latest `Pipeline` run on that commit to succeed.

6. Create an annotated tag on the verified commit and push only that tag:

   ```sh
   git tag -a v1.1.0 -m "Kucedr v1.1.0"
   git push kucedr v1.1.0
   ```

The release workflow rejects a tag that does not equal `v` plus the root manifest
version. It builds on native macOS, Windows, and Linux runners. After every platform
succeeds, it creates one GitHub Release containing DMG, PKG, macOS ZIP, NSIS EXE, portable
EXE, DEB, RPM, AppImage, and tar.gz artifacts.

Every release is published as a GitHub pre-release, which is the beta channel. The manifest
version and tag stay plain semantic versions; only the GitHub Release carries the beta marker.
The app's Settings → General → Updates offers Stable (the default), Beta or Off. Stable checks
only releases that are not marked pre-release, so a release reaches Stable users once it is
promoted after testing:

```sh
gh release edit v1.1.0 --prerelease=false
```

Until a release is promoted, Stable users get no update.

Verify:

1. The `Pipeline` workflow is green.
2. The GitHub Release version and tag are correct.
3. The GitHub Release is marked as a pre-release.
4. Every expected platform artifact is attached.
5. Install and launch each artifact on its target operating system. Because the beta artifacts
   are unsigned, macOS Gatekeeper and Windows SmartScreen warn on first launch.

## Recovery and troubleshooting

### A tag does not match the manifest

Do not move or reuse the tag. Delete an unpushed local tag, correct the version, and create
the right tag:

```sh
git tag --delete incorrect-tag
```

If the tag was already pushed, increment the version and create a new release tag.

### Electron signing fails

Signing is disabled, so a signing failure means the build picked up a certificate anyway.
Confirm `CSC_IDENTITY_AUTO_DISCOVERY=false` is still set on the `dist:*` step and that
`notarize` and `forceCodeSigning` remain `false` in `electron-builder.json`. If signing was
deliberately re-enabled, check that every required secret exists, certificate passwords are
correct, certificates have not expired, and Apple notarization credentials belong to the
signing team. Rerun the failed workflow only after fixing the secret or repository setting.

### `npm ci` reports a lockfile mismatch

The root manifest and lockfile were changed separately. From the intended dependency
state, regenerate and review the lockfile:

```sh
npm install --package-lock-only
git diff -- package-lock.json
```

Commit the manifest and lockfile together.

### Electron native dependencies are stale

Reinstall from the committed lockfile:

```sh
npm run clean
npm ci
```

### A release workflow partially fails

- Assets are published only after all platform builds succeed. Fix the failure and rerun the
  workflow for the same tag.
- Never overwrite an existing release tag with a different commit.
