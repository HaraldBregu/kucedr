# Development, testing and deployment

This is the working guide for people who change, build and release Kucedr: what to install, how to
run the app from source, what every npm script does, which checks a change must pass, how the
installers are built, what the pipeline does and how a release is cut.

This repository builds one product, the Electron desktop app, released on GitHub Releases. Two
related projects have their own repositories on GitHub:

| Project          | Repository                | Released as                                                       |
| ---------------- | ------------------------- | ----------------------------------------------------------------- |
| Website          | `HaraldBregu/kucedr-web`  | www.kucedr.com                                                    |
| Plugin catalogue | `Kucedr/plugins-registry` | One GitHub Release per plugin version, listed in its `index.json` |

[Architecture](ARCHITECTURE.md) explains the processes and the source tree. The rules for a
contribution are in `CONTRIBUTING.md` at the root of the repository.

## Requirements

- Git.
- Node.js 22.19 or newer and npm 11.5.1 or newer (`engines` in `package.json`). `packageManager`
  names npm 11.13.0: use that version when you change dependencies or regenerate the lockfile
  (`npm install --global npm@11.13.0`). The pipeline runs on Node 24.
- On macOS, `swiftc` and `lipo` from the Xcode command line tools. `scripts/owner.mjs` builds a
  small helper with them before `npm run dev` and in every `dist:mac*` script.
- On Linux, only to build the `.rpm`: the `rpm` tool (`sudo apt-get install rpm` on Debian and
  Ubuntu).
- Python 3, only for the catalogue page of the icon package.

The lockfile pins Electron 44, electron-vite 6 with Vite 8, TypeScript 5.9, React 19, Tailwind
CSS 4, Jest 30, Playwright 1.66 and electron-builder 26. Tailwind runs through
`@tailwindcss/postcss` without a config file; the theme is in `src/renderer/src/index.css`.

## First-time setup

```sh
git clone --origin kucedr https://github.com/HaraldBregu/kucedr.git
cd kucedr
npm ci
```

The commands on this page push to and pull from a remote named `kucedr`; without `--origin` Git
names it `origin`.

`npm ci` installs from the one root `package-lock.json`, which covers the app and the five
workspaces. Two scripts run during the install:

- The root `postinstall` downloads the Electron binary if it is missing and makes the `spawn-helper`
  files of `node-pty` for macOS executable.
- The `prepare` script of `packages/icons` builds the icon package into `packages/icons/dist`, which
  is not in Git. The app does not compile without it.

Use `npm install` instead of `npm ci` only when you add, remove or update dependencies on purpose.
Commit the changed `package.json` and the root `package-lock.json` together. Do not create lockfiles
inside the workspaces.

The tools write into these folders, all ignored by Git:

| Folder                                                         | Written by                                                                              |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `out/`                                                         | `npm run dev` and every build: the compiled app                                         |
| `dist/`                                                        | The `dist:*` scripts (installers, update feed files) and the network check (its report) |
| `dist-check/`                                                  | The separate build of the clean-install network check                                   |
| `packages/icons/dist/`, `resources/plugins/bootstrap/**/dist/` | The workspace builds                                                                    |
| `resources/bin/owner`                                          | `scripts/owner.mjs` on macOS                                                            |
| `coverage/`, `playwright-report/`, `test-results/`             | The test runs                                                                           |

Vite keeps the renderer's dependency cache outside the repository, in `kucedr-vite-cache` under the
system's temporary folder.

## npm workspaces

The root package is private and manages five workspaces. They share the root lockfile.

| Workspace                                       | Package                               | What it is                                                |
| ----------------------------------------------- | ------------------------------------- | --------------------------------------------------------- |
| `resources/plugins/bootstrap/apps/notes`        | `@kucedr-plugins/bootstrap-notes`     | The Notes app                                             |
| `resources/plugins/bootstrap/scripts/chart`     | `@kucedr-plugins/bootstrap-chart`     | The script that draws charts in chats                     |
| `resources/plugins/bootstrap/scripts/backup-s3` | `@kucedr-plugins/bootstrap-backup-s3` | Folder backup to S3-compatible storage                    |
| `resources/plugins/bootstrap/scripts/vector-db` | `@kucedr-plugins/bootstrap-vector-db` | Mirror of the Knowledge index in a remote vector database |
| `packages/icons`                                | `@kucedr/icons`                       | The app's icon set                                        |

The first four are the parts of the bundled Bootstrap plugin that need a build. Each keeps its
build-time libraries (Tiptap, Recharts, the AWS S3 client, the Pinecone client) as its own
`devDependencies`, has a `build` script that writes a bundled `dist/`, and a `test` script that runs
`smoke.mjs` against that built entry. The `dist/` folders ship inside the app; the `smoke.mjs` files
do not.

How the root scripts treat the workspaces:

- `npm run dev` and every electron-vite build first run `npm run build` in each of the four plugin
  workspaces (the `plugin-scripts` step in `electron.vite.config.ts`). They do not rebuild the icon
  package.
- `npm run build:packages` runs `build` in all five.
- `npm run test:packages` runs `test` in the four plugin workspaces; the icon package has none.
  Build first.
- `npm run typecheck:packages` looks for a `typecheck` script in each workspace. None defines one,
  so it does nothing today.

### Icon package

`packages/icons` holds every icon of the app as a React component: the Lucide outline icons (2,212)
and 20 icons drawn for Kucedr, in a category named "Bots" that also lists nine Lucide icons. The
renderer imports them from `@kucedr/icons`.

| File               | Purpose                                                                          |
| ------------------ | -------------------------------------------------------------------------------- |
| `lucide.json`      | The Lucide icons with their categories, tags and aliases                         |
| `custom-icons.js`  | Kucedr's own icons and the "Bots" category                                       |
| `build.js`         | Merges both sets, checks every icon and writes `dist/`                           |
| `import-lucide.js` | Regenerates `lucide.json` and `LICENSE` from Lucide; the steps are in its header |
| `index.html`       | A searchable catalogue of the built icons                                        |
| `LICENSE`          | ISC, as for Lucide                                                               |

`node build.js` accepts only the tags `path`, `circle`, `rect`, `line`, `polyline`, `polygon` and
`ellipse`, a fixed list of attributes, and names that are unique. It writes `dist/index.js`,
`dist/index.d.ts` and `dist/icons.json`. Every icon is exported as `Name` and `NameIcon`, with
Lucide's aliases in both forms, next to `createIcon(name, nodes)`.

A component takes `size` (default 24), `color` (default `currentColor`), `strokeWidth` (default 1),
`absoluteStrokeWidth` and `className`. It carries the classes `kucedr-icon` and
`kucedr-icon-<name>`, and is hidden from assistive technology unless it gets an `aria-label` or a
`title`.

Inside the package, `npm run build` builds (so does `prepare`, on install), `npm run dev` builds and
serves the catalogue on port 4321, and `npm run import` runs `import-lucide.js`. After a change to
an icon, build the package again before you start the app.

## Run the app for development

```sh
npm run dev
```

This first runs `predev`, which builds the macOS owner helper. Then electron-vite compiles the main
process and the preload script into `out/`, serves the renderer from a development server with
React Refresh, and starts Electron with source maps and the main-process inspector on port 5858.
Stop it with `Ctrl+C`.

Visual Studio Code has one launch configuration, **Launch Main Debugger** in `.vscode/launch.json`.
It runs `npm run dev` and attaches to the processes it starts.

### Run modes

| Script                      | Vite mode     | Electron sandbox | Inspector and source maps | Builds the owner helper |
| --------------------------- | ------------- | ---------------- | ------------------------- | ----------------------- |
| `npm run dev`               | `development` | on               | yes                       | yes                     |
| `npm run dev:staging`       | `staging`     | on               | yes                       | no                      |
| `npm run dev:prod`          | `production`  | on               | yes                       | no                      |
| `npm run dev-linux`         | `development` | off              | no                        | no                      |
| `npm run dev-linux:staging` | `staging`     | off              | no                        | no                      |
| `npm run dev-linux:prod`    | `production`  | off              | no                        | no                      |

The names promise more than the code does. What really differs:

- All six start the same development server and the same unpackaged app. None creates an installer,
  and none uses the data of an installed Kucedr.
- The scripts set `NODE_ENV` to `development`, `staging` or `production`, but electron-vite sets
  `NODE_ENV` itself when it starts: `development` for every `dev` script and `production` for every
  build. The app therefore runs with `NODE_ENV=development` in all six.
- The Vite mode decides only which `.env.<mode>` files Vite would load. The repository has none, and
  no source file reads the mode or branches on "staging". The account settings are always read the
  same way (see [Environment variables](#environment-variables)).
- The `dev-linux*` scripts set `ELECTRON_DISABLE_SANDBOX=1`. They exist for Linux hosts where the
  normal script cannot start. Never use that override for a build that is distributed.
- Only `npm run dev` runs `predev`. On a fresh macOS clone the owner helper exists only after
  `npm run dev`, `node scripts/owner.mjs` or a macOS packaging script.

What changes the app's behaviour is whether it is packaged, not the mode:

| In a run from source                                                                                                        | In a packaged app                                                 |
| --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| The native menu has **Developer**, with **Language**, **Show Console** (`CmdOrCtrl+Shift+I`) and **Reload** (`CmdOrCtrl+R`) | The menu is hidden                                                |
| DevTools can open in the app's own windows                                                                                  | DevTools are off in the app's own windows                         |
| Windows load from the development server when `ELECTRON_RENDERER_URL` is set                                                | Windows load the built pages in `out/renderer`                    |
| A root `.env` file is read at start, for names not already set                                                              | `.env` is never read                                              |
| The log level is DEBUG and the log also goes to the console                                                                 | The level is INFO and the log goes to the file only               |
| No update checks                                                                                                            | Update checks run                                                 |
| A provider named **Fake VPN (development only)** is offered for browser tabs; it opens no connection                        | It is offered only with `KUCEDR_FAKE_VPN=1`                       |
| The pages of the development server allow inline scripts, which React Refresh needs                                         | The pages keep the strict script policy                           |
| The app accepts a remote debugging port                                                                                     | The app exits at once when started with one                       |
| Screen sharing picks the screen or window with the app's own dialog                                                         | On macOS 15 or newer, screen sharing uses the macOS system picker |

The built app can also be started without an installer. It is still an unpackaged app in the sense
of the table above:

```sh
npm run build
npx --no-install electron .
```

### Where a development run keeps its data

An app started from source keeps everything apart from an installed Kucedr, so a developer's runs
never touch real chats, keys or settings, and the two can be open at the same time.

| What                                                        | Run from source                                                               | Installed app                 |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------- |
| Data folder (chats, settings, plugins, logs)                | `~/.kucedr_debug`                                                             | `~/.kucedr`                   |
| Electron profile (cookies, browser partitions, crash dumps) | Electron's folder for the app with `_debug` added, for example `Kucedr_debug` | Electron's folder for the app |

The rule is in `src/main/shared/user_data_location.ts`: `KUCEDR_E2E_DATA_ROOT` wins when it is set;
otherwise the debug folder is used whenever Electron was started with a script path, which is the
case for every script in the table of run modes and for `npx electron .`. When `--user-data-dir` is
passed, Electron's profile is that folder as it is. The tests and the check scripts set both to a
temporary folder.

- The first start is a new, empty profile. To start over, delete `~/.kucedr_debug` and the
  `Kucedr_debug` folder.
- The data folder is created for the current user only (mode 0700) on macOS and Linux.
- The native menu **Settings** has **Open app data folder** (the Electron profile) and **Open data
  folder** (the data folder). **Settings › General** shows the same two as **Application Data** and
  **Data Folder**, each with **Open Folder**.
- The debug app tells its assistant where its data folder is, and keeps the installed app's data
  folder and browser partitions closed to it.
- `kucedr://` links, such as the one that ends a Google sign-in, open the app that registered last.
  The debug app registers itself at start and removes the registration when it quits. On macOS the
  links then return to the installed app; on Windows, start the installed app again. On Linux they
  always open an installed deb or rpm app.

[Architecture](ARCHITECTURE.md) lists what the data folder holds.

## Environment variables

Keep local values in a root `.env` file. Git ignores it. A run from source reads it at start, a
build takes only its `SUPABASE_*` values and writes them into the bundle, and a packaged app never
reads it. `.env.example` names one variable, `CLIENT_REDIRECT_URL`. Provider keys are not
environment variables: they are set in the app's settings.

| Variable                                                                                                           | Read                                        | Effect                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`                                                                         | At build time, inlined into the main bundle | Switch the Kucedr account on. Taken from the build environment, else from the root `.env` (also `.env.local`, `.env.production`, `.env.production.local`), whatever the Vite mode. When one is missing or not accepted, the app has no account features |
| `KUCEDR_NETWORK_CHECK=1`                                                                                           | At build time, inlined                      | Only for the build of the clean-install network check: lets that packaged app accept a debugging port. Never set it for a build that ships                                                                                                              |
| `KUCEDR_E2E_DATA_ROOT`                                                                                             | At run time, also by a packaged app         | Moves the data folder. The tests and the check scripts set it to a temporary folder                                                                                                                                                                     |
| `CLIENT_REDIRECT_URL`                                                                                              | At run time                                 | Replaces the callback address of MCP sign-ins (see below)                                                                                                                                                                                               |
| `KUCEDR_FAKE_VPN=1`                                                                                                | At run time                                 | Offers the fake VPN provider in a packaged app                                                                                                                                                                                                          |
| `ELECTRON_RENDERER_URL`                                                                                            | At run time                                 | Set by electron-vite in a dev run; the unpackaged app loads its windows from it                                                                                                                                                                         |
| `ELECTRON_DISABLE_SANDBOX=1`                                                                                       | By Electron                                 | Set by the `dev-linux*` scripts                                                                                                                                                                                                                         |
| `NODE_ENV`                                                                                                         | At run time                                 | Set by electron-vite. The app reads it in one place: an IPC error carries its stack only with `development`                                                                                                                                             |
| `APPIMAGE`                                                                                                         | At run time                                 | Set by the AppImage itself. When present, coding-agent turns do not run in the agents daemon ([Terminal](TERMINAL.md))                                                                                                                                  |
| `CI`                                                                                                               | By Playwright                               | One retry and no `test.only`                                                                                                                                                                                                                            |
| `CSC_IDENTITY_AUTO_DISCOVERY=false`                                                                                | By electron-builder                         | Set in the pipeline, so no signing identity is looked for                                                                                                                                                                                               |
| `KUCEDR_LIVE_MEMORY_KEY`, `KUCEDR_LIVE_MEMORY_PROVIDER`, `KUCEDR_LIVE_MEMORY_MODEL`, `KUCEDR_LIVE_MEMORY_BASE_URL` | By `scripts/memory-live.mjs`                | The model for the live memory check; the last one is optional                                                                                                                                                                                           |

The app accepts as `SUPABASE_PUBLISHABLE_KEY` only a key that starts with `sb_publishable_` or an
`anon` token, and as `SUPABASE_URL` only an HTTPS address without a path (HTTP on loopback).
[Cloud](CLOUD.md) describes the account and [Supabase](SUPABASE.md) the back end and its setup.

Other names that start with `KUCEDR_` in the source, such as `KUCEDR_TERMINAL_TOKEN`, are set by the
app for the shells and programs it starts. A developer does not set them.

The build also takes values from `package.json`: the version, the home page and the entry file for
the main process, and the name, version, author, home page, licence and `links` for the renderer.

### MCP OAuth callback setup

Sign-in to an HTTP MCP server runs between Kucedr and the authorization server that the MCP server
names. It does not use the account back end. Kucedr listens on a loopback address for the answer,
only while a sign-in is open and for at most five minutes.

The port depends on where the OAuth client comes from:

- A client that is given (a client ID from a plugin's settings, as for the Google and Microsoft
  plugins, or one typed in the server's advanced settings): the callback is
  `http://127.0.0.1:3001/oauth/callback`. Register exactly this address with the authorization
  server.
- A client that Kucedr registers itself (dynamic client registration): the first sign-in asks the
  operating system for a free port and registers that callback. Later sign-ins reuse the registered
  port.

`CLIENT_REDIRECT_URL` replaces the callback for all HTTP MCP sign-ins. It must be an HTTP loopback
address (`127.0.0.1`, `[::1]` or `localhost`) with an explicit port and without a query. Prefer
`127.0.0.1` or `[::1]` over `localhost`. A fixed port that is taken makes the sign-in fail; the
address is never changed silently. With port `0`, as in
`CLIENT_REDIRECT_URL=http://127.0.0.1:0/oauth/callback`, the operating system picks a free port; use
that only with a client that allows variable loopback ports.

[MCP servers](MCP.md) covers sign-in in depth, and [Microsoft MCP setup](MICROSOFT.md) the Entra
client for Microsoft 365.

## Every npm script

The tables list every script of the root `package.json`. Later sections give the detail.

### Run and build

| Script                                             | What it does                                                                                                                                           |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `postinstall`                                      | Runs after an install: fetches the Electron binary if missing, makes the macOS `spawn-helper` of `node-pty` executable                                 |
| `predev`                                           | npm runs it before `dev` only: builds the macOS owner helper; does nothing on other systems                                                            |
| `dev`, `dev:staging`, `dev:prod`                   | Development server and debug app; see [Run modes](#run-modes)                                                                                          |
| `dev-linux`, `dev-linux:staging`, `dev-linux:prod` | The same with Electron's sandbox off, without inspector and source maps                                                                                |
| `build`                                            | `typecheck`, then `electron-vite build` into `out/`                                                                                                    |
| `build:dev`, `build:staging`                       | The same with the Vite mode `development` or `staging`; electron-vite still builds for production, so the result is like that of `build`               |
| `build:packages`                                   | `build` in every workspace: the four plugin parts and the icon package                                                                                 |
| `build:all`                                        | `build`, then `build:packages`                                                                                                                         |
| `build:icons`                                      | Not the icon package: renders the app and tray icons from `resources/icons/icon.svg` and `tray.svg`                                                    |
| `build:icons:win`                                  | Renders `resources/icons/win/icon.ico` from `icon-win.svg`                                                                                             |
| `clean`                                            | Deletes `dist`, `out` and the Electron and electron-builder caches under `node_modules/.cache`                                                         |
| `shadcn`                                           | Runs the old `shadcn-ui` tool, which only prints that it is replaced by `shadcn`. The newer `shadcn` tool is installed too and reads `components.json` |

### Checks and tests

| Script                   | What it does                                                                     |
| ------------------------ | -------------------------------------------------------------------------------- |
| `typecheck:node`         | TypeScript check of the main process, the preload script and `src/shared`        |
| `typecheck:web`          | TypeScript check of the renderer and `src/shared`                                |
| `typecheck:app`          | Both of the above                                                                |
| `typecheck:packages`     | Nothing today: no workspace has a `typecheck` script                             |
| `typecheck`              | `typecheck:app`, then `typecheck:packages`                                       |
| `lint`                   | `eslint .`: prints every error and warning; no limit on warnings                 |
| `quality:lint`           | The lint gate: fails on an error or on more warnings than recorded               |
| `lint:skills`            | Not ESLint: one Jest file that checks every skill folder of the bundled plugins  |
| `quality:audit`          | The dependency audit gate, for what the app ships                                |
| `quality:audit:report`   | The audit of every dependency; never fails on what it finds                      |
| `quality:check`          | The local gate: audit, typecheck, lint gate, both Jest projects, workspace tests |
| `format`, `format:check` | Prettier over the repository: rewrite, or only report                            |
| `test`                   | Jest, both projects                                                              |
| `test:main`              | Jest, project `main`                                                             |
| `test:main:agent`        | Jest, project `main`, only `tests/unit/main/agent`                               |
| `test:renderer`          | Jest, project `renderer`                                                         |
| `test:coverage`          | Jest with coverage                                                               |
| `test:packages`          | The smoke tests of the four built plugin parts                                   |
| `test:e2e`               | Playwright against the built app                                                 |
| `test:terminal`          | Not Jest: starts a real shell through `node-pty` under Electron's Node           |
| `perf`                   | Performance check of a built app                                                 |
| `perf:startup`           | Start-up check of a built app                                                    |
| `mask`                   | Masking check of a built app                                                     |
| `notices`                | Regenerates `THIRD_PARTY_NOTICES.md`                                             |

### Packaging and back end

| Script                                                                                  | What it does                                                                                                                                                                 |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dist:win`, `dist:win:portable`                                                         | Windows installers; see [Build installers](#build-installers)                                                                                                                |
| `dist:mac`, `dist:mac:dmg`, `dist:mac:portable`                                         | macOS installers                                                                                                                                                             |
| `dist:linux`, `dist:linux:appimage`, `dist:linux:portable`                              | Linux packages                                                                                                                                                               |
| `supabase:start`, `supabase:stop`, `supabase:status`, `supabase:reset`, `supabase:test` | The Supabase command line tool for a local back end. The repository has no `supabase/config.toml`, so they need a project configured separately; see [Supabase](SUPABASE.md) |

## Checks

### The local gate

```sh
npm run build:packages
npm run quality:check
```

`quality:check` runs these in order and stops at the first that fails:

1. `quality:audit`
2. `typecheck`
3. `quality:lint`
4. `test:main`
5. `test:renderer`
6. `test:packages`, which needs the built workspaces, hence the first command

It does not run `test:e2e`, `format:check`, `test:terminal`, `perf`, `perf:startup`, `mask` or
`notices`. The `verify` job of the pipeline runs the same gate. Run it before you submit a change.

### Typecheck

There are two TypeScript projects. `tsconfig.node.json` covers `src/main`, `src/preload`,
`src/shared` and the build configuration; `tsconfig.web.json` covers `src/renderer/src`,
`src/shared` and the preload type declarations. The root `tsconfig.json` only holds shared options
and refers to the two. `build`, `build:dev` and `build:staging` run `typecheck` first; `dist:win`,
`dist:mac` and `dist:linux` run `typecheck:app`.

The renderer imports through the aliases `@` (`src/renderer/src`), `@pages`, `@components`,
`@shared` (`src/shared`) and `@resources` (`resources`). They are declared in
`electron.vite.config.ts`, `tsconfig.json`, `tsconfig.web.json` and `jest.config.cjs`; a new alias
goes into all four. The aliases `@utils`, `@store` and `@icons` are declared too, but their folders
do not exist.

### Lint and the warnings gate

`eslint.config.mjs` builds on the Electron toolkit's TypeScript rules with the React, React Hooks
and React Refresh plugins. An unused variable is an error unless its name starts with `_`. It
ignores `node_modules`, `dist`, `out`, every `*.cjs` file, `resources/plugins/**` and the scripts of
the icon package.

Two import boundaries are errors:

- A file under `src/main/agent` may not import from a `bots` folder: the bots have a harness of
  their own.
- A file under `src/main/bots` may not import `agent/agent`: the bots do not run on the main agent.

`npm run quality:lint` (`scripts/warnings.mjs`) runs ESLint and counts the warnings per rule. Any
error fails. A rule with more warnings than `scripts/warnings.json` records fails, and a rule that
is not recorded may have none. When a count falls, the script asks to lower the number in
`scripts/warnings.json`; never raise one to let a new warning in. It exits with 1 on a failure and
with 2 when ESLint gave no readable result.

### Formatting

`npm run format` rewrites and `npm run format:check` reports, with one Prettier style: tabs, width
100, single quotes, semicolons, trailing commas `es5`, LF line ends. No gate and no pipeline step
runs them, so format only the files you touch.

### Dependency audit gate

`npm run quality:audit` (`scripts/audit.mjs`) asks the npm registry for advisories on what the app
ships: the `dependencies`, plus the `devDependencies` that the renderer imports, because Vite
compiles those into the app (`scripts/bundled.mjs` finds them).

- It exits with 1 when an advisory rated high or critical is not listed in
  `scripts/advisories.json`.
- It exits with 2 when the audit could not run or its answer could not be read, so a network
  failure is never a pass.
- It names the listed advisories that are no longer reported, so the list can shrink.

When an advisory is accepted for now, add it to `scripts/advisories.json` with its id.
`npm run quality:audit:report` audits every dependency and never fails on what it finds.

### Unit tests

Jest has two projects, configured in `jest.config.cjs`:

| Project    | Environment | Tests                                                                          | Run                     |
| ---------- | ----------- | ------------------------------------------------------------------------------ | ----------------------- |
| `main`     | Node        | `tests/unit/main`, mostly one folder per area of the main process, `*.test.ts` | `npm run test:main`     |
| `renderer` | jsdom       | `tests/unit/renderer`, one flat folder, `*.test.ts` and `*.test.tsx`           | `npm run test:renderer` |

Run one file by passing its path:

```sh
npm run test:main -- tests/unit/main/<area>/<file>.test.ts
npm run test:renderer -- tests/unit/renderer/<file>.test.tsx
```

The other folders under `tests`:

| Folder             | Purpose                                                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/mocks`      | Stand-ins for `electron`, `electron-store`, `node-pty`, `chokidar`, `archiver` and others that the `main` project cannot load for real                  |
| `tests/setup`      | Start files: a temporary data folder and the build-time constants for `main`; `jest-dom`, an i18next without texts and browser polyfills for `renderer` |
| `tests/transforms` | Rewrites Vite-only syntax (`import.meta.env`, `import.meta.glob`) and compiles packages that ship ES modules only                                       |
| `tests/fixtures`   | Shared test data and helper servers                                                                                                                     |
| `tests/e2e`        | The Playwright specs and their launch helpers                                                                                                           |

In the `renderer` project no label file is loaded: a label is its default text, or its key.

`npm run test:coverage` writes reports to `coverage/`. The global thresholds are 50 % for branches,
functions, lines and statements.

### End-to-end tests

Playwright drives the built Electron app itself, so build first:

```sh
npm run build
npm run test:e2e
```

Each test starts the app from `out/` on a new temporary data folder; tests that chat use a local
stand-in for the model server. The tests run one at a time, with a limit of 30 seconds per test and
10 seconds per assertion, and one retry in the pipeline only. The HTML report goes to
`playwright-report/`, screenshots and traces to `test-results/`.

### Checks on a built app

These scripts are run by hand; no gate and no pipeline step runs them. The first three need
`npm run build` first, and use a throwaway data folder and a local stand-in model. Quit
`npm run dev` before, because the build rewrites `out/`.

| Command                 | What it measures or proves                                                                                                                                                                                                      | Fails?                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `npm run perf`          | Bundle sizes; the median time to the first window and the first render over 3 launches; the time to open a seeded chat of 100 turns; frame rate, long frames, long tasks and memory while a reply of 600 chunks streams into it | Never: it prints a table and one JSON line |
| `npm run perf:startup`  | The time from launch to a chat that can be typed in, the JavaScript compiled by then, and the first and second open of a note and of a sheet; median, minimum and maximum over 5 counted launches                               | Never                                      |
| `npm run mask`          | That secrets typed into a chat reach the model only as placeholders and come back restored in the reply                                                                                                                         | Exits with 1 when a check fails            |
| `npm run test:terminal` | That `node-pty` works under Electron's Node: a shell must print a marker within 10 seconds                                                                                                                                      | Exits with 1 on a timeout                  |

`perf` and `mask` take an app folder as an optional argument (`npm run perf -- <folder>`);
`perf:startup` takes an app folder or a built `main/index.js`, and then the number of launches. Keep
the window visible while `perf` runs: a covered window is throttled and reports a lower frame rate.
Compare the result with the baseline in [Performance](roadmap/PERFORMANCE.md).

`node scripts/memory-live.mjs` has no npm script. It runs the memory generator against a real model
on scripted conversations and needs the `KUCEDR_LIVE_MEMORY_*` variables; with `--dry` it only
lists the conversations and calls no model.

`perf:startup`, `mask` and the clean-install network check find buttons and fields by their labels.
Renaming such a label can break them.

## Label files

All texts of the interface live in JSON files, one set per language (`en` and `it`):

| File                                  | Texts for                                                                                  |
| ------------------------------------- | ------------------------------------------------------------------------------------------ |
| `resources/i18n/<language>/main.json` | The windows, and the texts the main process writes (notifications, dialogs, tool messages) |
| `resources/i18n/<language>/menu.json` | The native menus                                                                           |
| `resources/i18n/<language>/tray.json` | The tray menu                                                                              |

`main.json` has 78 top-level groups and about 5,900 texts per language.

- The renderer compiles both `main.json` files into its bundle (`src/renderer/src/i18n.ts`, with
  i18next). A key is a dotted path, used as `t('group.key', 'Default text')`. The language at start
  comes from `localStorage['app-language']`; English is the fallback.
- The main process reads the files from the resources folder at run time (`src/main/i18n.ts`).
  `phrase(key)` in `src/main/phrase.ts` reads the group `mainProcess` of `main.json`; a few other
  places read one group each.
- The whole `resources/i18n` folder is also copied into the packaged app.

One check guards the files. It is part of `npm run test:renderer`, and so of `quality:check` and of
the pipeline. For each of the three files it requires that:

- both languages hold the same keys;
- every counted key has a `_one` and an `_other` form in both;
- a translated text fills in the same `{{values}}` as the English one;
- no text is empty.

It also requires that every key the renderer source names exists, and that every built-in tool has
a name and a description in both languages.

The check works in one direction only: nothing finds a text that no code reads. `main.json` still
holds whole groups from pages that were removed, for example `windowManager`, `clipboard`,
`lifecycle`, `filesystem`, `dialogs`, `personality`, `inferenceSettings`, `configSidebar` and
`workspacePage`. The group `menu` inside `main.json` is one of them; the native menus read
`menu.json`. A text in a label file is therefore no proof that a feature exists. Because both
languages must hold the same keys, remove an unread key from both files at once.

## Build

```sh
npm run build
```

The build type-checks the code and compiles three bundles into `out/`, which is what the packaged
app and all test launches run:

| Bundle   | Output                                                                                                 | Content                                                                                                              |
| -------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Main     | `out/main/index.js`, `coder.js`, `agents.js` (ES modules)                                              | The main process; the worker that runs a coding agent's turn; the agents daemon                                      |
| Preload  | `out/preload/index.js` (CommonJS)                                                                      | One preload script, shared by all windows                                                                            |
| Renderer | `out/renderer/index.html`, `app.html`, `bots.html`, `browser.html`, `channels.html` with their scripts | The main and start windows; windows of installed apps; the bots window; the browser-only window; the channels window |

The main and preload bundles leave the `dependencies` outside, so the packaged app carries
`node_modules`. The build also runs the builds of the four plugin workspaces (see
[npm workspaces](#npm-workspaces)).

## Build installers

Build on the operating system the installer is for. The files go to `dist/`.

| System  | Script                        | Output                                                                                                                       |
| ------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| macOS   | `npm run dist:mac`            | For x64 and for arm64: `Kucedr-<version>-<arch>.dmg`, `Kucedr-installer-<version>-<arch>.pkg`, `Kucedr-<version>-<arch>.zip` |
| macOS   | `npm run dist:mac:dmg`        | The two `.dmg` files only                                                                                                    |
| macOS   | `npm run dist:mac:portable`   | The two `.zip` files only                                                                                                    |
| Windows | `npm run dist:win`            | x64: the installer `Kucedr-<version>.exe` and `Kucedr-Portable-<version>-x64.exe`                                            |
| Windows | `npm run dist:win:portable`   | The portable `.exe` only                                                                                                     |
| Linux   | `npm run dist:linux`          | x64: `Kucedr-<version>.deb`, `.rpm`, `.AppImage` and `.tar.gz`                                                               |
| Linux   | `npm run dist:linux:appimage` | The `.AppImage` only                                                                                                         |
| Linux   | `npm run dist:linux:portable` | The `.AppImage` and the `.tar.gz`                                                                                            |

There is no universal macOS build and no arm64 build for Windows or Linux.

`dist:mac`, `dist:win` and `dist:linux` run `typecheck:app` and `electron-vite build`, then
electron-builder with `--publish never`. The narrower scripts run the full `npm run build` and pass
no publish flag: `electron-builder.json` names the GitHub repository as the place to publish, and on
a build server electron-builder uploads there on its own when it finds a version tag or a draft
release. Run the narrower scripts only on your own machine.

### What every platform shares

`electron-builder.json` holds the packaging configuration.

- App id `com.kucedr.kucedr`, product name `Kucedr`, URL scheme `kucedr`.
- The package holds `out/`, the production `node_modules` and `THIRD_PARTY_NOTICES.md` in an asar
  archive, without source maps and without the per-platform packages of the Claude Agent SDK
  (`@anthropic-ai/claude-agent-sdk-*`). The sandbox runtime's binaries, the image library and
  `node-pty` are unpacked from the archive.
- The `resources` folder is copied next to the archive, without the plugins' `smoke.mjs` files and
  without `sounds`, which the renderer bundles.
- Electron fuses: cookie encryption on, the `NODE_OPTIONS` variable ignored, Node's inspect
  arguments ignored, the archive's integrity checked, and the app loaded only from the archive.
- After packing, `scripts/uuid.cjs` gives the macOS program a build ID of its own, made from the app
  id and the architecture. Electron ships the same ID in every app of one version, and macOS tells
  apps apart by it when it keeps the answer to its local network question.

### macOS

The macOS scripts build the owner helper first: a small Swift program (`scripts/owner.swift`,
compiled for arm64 and x64 and joined by `lipo` into `resources/bin/owner`) that asks macOS to
verify the computer's owner with Touch ID or the password. The app runs it before it resets the app
lock.

The app's `Info.plist` carries 15 usage descriptions (microphone, camera, local network, the
Documents, Desktop and Downloads folders and others), for the app itself and for programs that run
in its terminal and ask through it; the Italian texts are in `resources/it.lproj/InfoPlist.strings`.
[Permissions](PERMISSIONS.md) explains them. The app is built with the hardened runtime and the
entitlements in `resources/entitlements.mac.plist`. The `.pkg` upgrades an installed copy in place.

### Windows

The installer is not one-click: the user may choose the folder, it installs for the current user,
adds a desktop shortcut, offers English and Italian, does not start the app at the end and keeps
the app's data on uninstall. The portable `.exe` runs as the current user. It extracts to a
temporary folder for as long as it runs, so a company policy that forbids running programs from
temporary or user-writable places needs an exception.

### Linux

The executable is `kucedr-desktop`. The `.deb` depends on `bubblewrap`, `socat` and `ripgrep`, which
the command sandbox and the search tools use; the `.rpm` only recommends them.

When the package has installed its AppArmor profile (`/etc/apparmor.d/kucedr-desktop`), the command
sandbox starts bubblewrap through the wrapper `resources/bwrap`, which the package puts under
`/opt/Kucedr`, where commands cannot change it; the wrapper keeps that profile. The profile name in
the wrapper must stay the `executableName` of `electron-builder.json`, and the folder named in
`src/main/agent/sandbox/bwrap.ts` its `productName`. [Permissions](PERMISSIONS.md) describes the
sandbox.

The `.tar.gz` is the fallback where an AppImage cannot be mounted. All portable forms (the macOS
`.zip`, the Windows portable `.exe`, the AppImage and the `.tar.gz`) keep their data in the user's
home folder like an installed app, and are upgraded by replacing the file.

## Code signing and notarization

Release builds are not code-signed and not notarized.

- macOS: `notarize` is `false` in `electron-builder.json`, and the pipeline sets
  `CSC_IDENTITY_AUTO_DISCOVERY=false`, so a certificate in the build machine's keychain is never
  picked up.
- Windows: `forceCodeSigning` is `false` and no certificate is configured.
- No signing or notarization secret exists in the pipeline.

What follows from it:

- macOS Gatekeeper and Windows SmartScreen warn at the first launch. The release text says so and
  links the steps in the project README.
- The app cannot install its own update on macOS and Windows. The button **Update to {{version}}**
  opens the release page in the browser there; the user downloads and runs the installer. On Linux
  the same button downloads the update and restarts the app.

To ship signed installers, turn `notarize` and `forceCodeSigning` on, remove the override from the
pipeline and supply the certificate (`CSC_LINK`, `CSC_KEY_PASSWORD`) and the Apple notarization
credentials as Actions secrets. The proposal is in [Distribution](roadmap/DISTRIBUTION.md).

### Update channels, seen from the release side

A packaged app checks GitHub for a newer release when its main window opens and then every 4 hours.
It never downloads on its own. **Settings › General** has **Updates** with **Stable** (the
default), **Beta** and **Off**.

The pipeline publishes every release as a GitHub pre-release. A user on **Beta** is offered it at
once. A user on **Stable** is offered only the latest release that is not marked as a pre-release,
so a release reaches them when someone promotes it:

```sh
gh release edit v1.5.0 --prerelease=false
```

Until then, Stable users get no update. [Desktop](ui/DESKTOP.md) describes updates from the user's
side.

## The pipeline

One GitHub Actions workflow, **Pipeline** (`.github/workflows/pipeline.yml`), checks, builds and
releases.

| Event                                                   | Jobs that run                         |
| ------------------------------------------------------- | ------------------------------------- |
| Pull request to `main`                                  | `verify`, `links`                     |
| Push to `main`                                          | `verify`, `links`, `prepare`, `build` |
| Push of a tag `v*.*.*`                                  | All five, ending with `release`       |
| Manual run, on any branch                               | `verify`, `links`, `prepare`, `build` |
| Push to `dev` or another branch, without a pull request | Nothing                               |

- A newer run cancels an older one for the same branch and event, so a cancelled run is not a
  failed test: look at the newest run. A tag run always finishes.
- The workflow may only read the repository; only the `release` job may write to it. Every action
  is pinned to a commit. The jobs that install dependencies (`verify`, `links`, `build`) use
  Node 24; `prepare` reads the version with the runner's own Node.
- A manual run takes one input, `network_idle`: the idle minutes of the network check, 30 by
  default.

| Job       | Runs on               | Needs              | What it does                                                  |
| --------- | --------------------- | ------------------ | ------------------------------------------------------------- |
| `verify`  | Linux                 | —                  | The quality gate, a build and the end-to-end tests            |
| `links`   | macOS, Windows, Linux | —                  | Proves that a `kucedr://plugins/<id>` link opens the app      |
| `prepare` | Linux                 | `verify`, `links`  | Reads the version and checks the tag against it               |
| `build`   | macOS, Linux, Windows | `prepare`          | Builds the installers, checks them and runs the network check |
| `release` | Linux                 | `prepare`, `build` | Publishes the GitHub release; tags only                       |

### `verify`

```sh
npm ci
npm run build:packages
npm run quality:check
npm run build
xvfb-run -a npm run test:e2e
```

When a step fails, the job uploads `test-results` as the artifact `e2e-results`.

### `links`

On each of the three systems: `npm ci`, `npx electron-vite build` (no type check), then the one
Playwright spec for plugin links. A failure on one system does not stop the others.

### `prepare`

The job reads the version from `package.json` and passes it on. For a tag it fails when the tag is
not exactly `v` plus that version.

### `build`

On each system, in this order:

1. `npm ci`; on Linux also `apt-get install rpm`.
2. The `dist` script of the system (`dist:mac`, `dist:linux`, `dist:win`), with
   `CSC_IDENTITY_AUTO_DISCOVERY=false` and the two `SUPABASE_*` repository variables.
3. A check that every expected installer exists and is not empty: six files on macOS, two on
   Windows, four on Linux.
4. The clean-install network check on a second build of its own (see
   [Release preflight](#release-preflight)). On macOS only the arm64 app is checked.
5. The upload of `dist/` as the artifact `kucedr-<version>-<platform>`: the installers, the update
   feed files (`latest*.yml`, `*.blockmap`) and the network report.

A failure on one system does not stop the others. On a push to `main` the pipeline ends here: the
installers exist as workflow artifacts and nothing is published.

### `release`

Only for a tag. The job downloads the three artifacts and creates one GitHub release named
`Kucedr v<version> beta`, marked as a pre-release, with generated release notes and every file. Its
text links the changelog at the tag and says that the builds are not code-signed.

### Dependabot

`.github/dependabot.yml` opens update pull requests weekly, at most five for npm and five for GitHub
Actions. Minor and patch updates come as one group, without `@anthropic-ai/sandbox-runtime`; major
updates of the Vite packages and of the i18next packages come as groups of their own.

## Push a normal change

A push to a branch alone starts nothing; the pipeline reacts to a pull request to `main`.

```sh
git switch -c your-change
```

Before you commit:

```sh
git status --short
git diff --check
npm run build:packages
npm run quality:check
```

For a change to the interface or to how the parts work together, also run `npm run build` and
`npm run test:e2e`. Stage only the files you mean, commit and push:

```sh
git add path/to/file
git commit -m "describe the change"
git push --set-upstream kucedr your-change
```

Open a pull request, name the checks you ran, and wait for the newest **Pipeline** run to pass
before the merge into `main`.

The repository also carries settings for coding agents. `AGENTS.md` and `CLAUDE.md` hold their
working rules. With Claude Code, `.claude/settings.json` commits every file the agent writes or
edits and runs `git push` when a session stops; with Codex, `.codex/hooks.json` commits every
change in the clone after each tool use. Know this before you let one of them work in your clone.

## Deployment

A release is a Git tag. Pushing the tag `v<version>` makes **Pipeline** publish unsigned installers
as a GitHub pre-release. Nothing automates the version change, and there is no release script.

### One-time GitHub setup

The build reads two repository variables and inlines them into the packaged main process:

| Variable                   | Purpose                             |
| -------------------------- | ----------------------------------- |
| `SUPABASE_URL`             | Address of the account back end     |
| `SUPABASE_PUBLISHABLE_KEY` | Public client key for that back end |

They are Actions variables, not secrets, because both are public client values. Without them the
installers build, but the account features stay off.

### Release safety rules

- Always pass `--no-git-tag-version` to `npm version`. A bare `npm version` creates a `vX.Y.Z` tag
  that can start a release by accident.
- Push one explicit tag. Never use `git push --tags`.
- Never move or reuse a release tag.
- Wait for the pipeline on the version commit before you push its tag.

### Release preflight

Start from a clean, current `main`:

```sh
git switch main
git pull --ff-only kucedr main
git status --short
```

Continue only when the last command prints nothing.

**Performance.** Run `npm run build` and `npm run perf`, and compare the result with the baseline
(see [Checks on a built app](#checks-on-a-built-app)).

**Clean-install network check.** It starts a packaged app on an empty data folder and records every
host the app contacts. The check drives the app through the inspector, which a release build
refuses, so it needs a packaged build of its own in `dist-check/`, never to be shipped. Quit Ollama
first, because the check runs its own model server on port 11434. On an Apple silicon Mac:

```sh
KUCEDR_NETWORK_CHECK=1 npx electron-vite build
npx electron-builder --dir --publish never -c.electronFuses.enableNodeCliInspectArguments=true -c.directories.output=dist-check
node scripts/network.mjs dist-check/mac-arm64/Kucedr.app/Contents/MacOS/Kucedr
```

On Windows the executable is `dist-check/win-unpacked/Kucedr.exe`, on Linux
`dist-check/linux-unpacked/kucedr-desktop`. A second argument sets the idle minutes (30 by default).

The check has four parts:

| Part    | What happens                                                                                   | Hosts allowed besides loopback                                                                                                       |
| ------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Idle    | First launch, then the idle minutes at the welcome screen with no input                        | None                                                                                                                                 |
| Setup   | It goes through setup, installs the Ollama plugin from the catalogue and picks the local model | `raw.githubusercontent.com`, `github.com`, `api.github.com`, `release-assets.githubusercontent.com`, `objects.githubusercontent.com` |
| Chat    | One message to the local model, its reply, then 10 seconds                                     | The last four of those                                                                                                               |
| Control | One request to the local server, to prove that the recording works                             | —                                                                                                                                    |

It records hosts from Chromium's net log and from the Node sockets of the main process, and writes
`dist/network-<platform>.json` (`darwin`, `win32` or `linux`). It exits with 1 when a host is not
allowed, when the app is not packaged, when one of the two recordings missed the control request,
or when the machine slept during the run, so keep it awake. On Windows the name `wpad` is tolerated
too.

It does not see programs the app starts. The app's own update check is not in the report either: a
`--dir` build has no `app-update.yml` on macOS and Windows, and on Linux the updater works only from
an AppImage or an installed package. The `build` job of the pipeline makes the same build, runs the
check on all three systems and uploads the reports with the installers.

**Third-party notices.** When dependencies changed since the last release, regenerate the notices
that ship with the app, and commit the result. **Third-Party Notices** in **Settings › General**
opens the copy on the `main` branch on GitHub:

```sh
npm run notices
```

The file lists every package the app ships or compiles into a bundled plugin script, with its
licence text, and the four filter lists of the browser shield. Nothing checks that it is current.

**Filter lists.** Refresh the bundled tracker, ad, cookie-banner and malware lists and commit them;
the app never downloads them:

```sh
curl -fsSL -o resources/shield/easyprivacy.txt https://easylist.to/easylist/easyprivacy.txt
curl -fsSL -o resources/shield/easylist.txt https://easylist.to/easylist/easylist.txt
curl -fsSL -o resources/shield/easylist-cookie.txt https://secure.fanboy.co.nz/fanboy-cookiemonster.txt
curl -fsSL -o resources/shield/urlhaus.txt https://malware-filter.gitlab.io/malware-filter/urlhaus-filter-domains-online.txt
```

### Release the Electron app

The version in the root `package.json` and the tag must match exactly. The examples use 1.5.0.

1. Complete the [release preflight](#release-preflight).

2. Set the next version without npm's automatic tag, and move the entries under `[Unreleased]` in
   `CHANGELOG.md` to a section for the version:

   ```sh
   npm version 1.5.0 --no-git-tag-version
   ```

3. Review the change and run the checks:

   ```sh
   git diff -- package.json package-lock.json
   npm ci
   npm run build
   npm run quality:check
   ```

4. Commit and push the version:

   ```sh
   git add package.json package-lock.json CHANGELOG.md
   git commit -m "release app v1.5.0"
   git push kucedr main
   ```

5. Wait for the newest **Pipeline** run on that commit to succeed.

6. Create an annotated tag on that commit and push only that tag:

   ```sh
   git tag -a v1.5.0 -m "Kucedr v1.5.0"
   git push kucedr v1.5.0
   ```

The pipeline then verifies, builds on macOS, Windows and Linux, runs the network check and, after
every platform succeeded, creates one GitHub pre-release with the DMG, PKG, macOS ZIP, installer
EXE, portable EXE, DEB, RPM, AppImage and tar.gz files, the update feed files and the three network
reports.

Afterwards, verify:

1. The **Pipeline** run is green.
2. The release's version and tag are correct, and it is marked as a pre-release.
3. Every expected file is attached.
4. Each installer installs and starts on its system. Expect the Gatekeeper and SmartScreen warnings.

Promote the release when it is ready for Stable users (see
[Update channels](#update-channels-seen-from-the-release-side)).

### Portable install script

`bash scripts/install.sh` (macOS, Linux, Git Bash on Windows) downloads the newest published
portable build for the current system and puts it in a per-user place, without an installer. It
needs Node.js 22 or newer and `curl`, and supports x64 everywhere and arm64 on macOS only.

| System  | File it takes                       | Where it puts the app                       |
| ------- | ----------------------------------- | ------------------------------------------- |
| macOS   | `Kucedr-<version>-<arch>.dmg`       | `~/Applications/Kucedr.app`                 |
| Windows | `Kucedr-Portable-<version>-x64.exe` | `%LOCALAPPDATA%/Programs/Kucedr/Kucedr.exe` |
| Linux   | `Kucedr-<version>.AppImage`         | `~/.local/bin/Kucedr.AppImage`              |

## Logs and diagnostics

- The main process writes one log file per day (UTC) to `<data folder>/logs/YYYY-MM-DD.log`, so
  `~/.kucedr_debug/logs` in a run from source. Files are kept for 30 days. Every 30 seconds it logs
  its own memory use.
- An uncaught error or an unhandled promise rejection in the main process is logged, then the app
  quits.
- Crash dumps stay on the machine; the crash reporter uploads nothing. The path is printed at
  start.
- A failure during start-up shows the system dialog **Kucedr could not start** and the app exits
  with code 1.

## Recovery and troubleshooting

### A tag does not match the version

Do not move or reuse the tag. Delete a local tag that was not pushed, correct the version and
create the right tag:

```sh
git tag --delete incorrect-tag
```

If the tag was already pushed, raise the version and create a new tag.

### Signing fails in a build

Signing is off, so a signing failure means the build picked up a certificate anyway. Confirm that
`CSC_IDENTITY_AUTO_DISCOVERY=false` is still set on the `dist` step and that `notarize` and
`forceCodeSigning` are still `false` in `electron-builder.json`.

### `npm ci` reports a lockfile mismatch

`package.json` and the lockfile were changed apart. From the dependency state you want, regenerate
and review the lockfile, then commit both files together:

```sh
npm install --package-lock-only
git diff -- package-lock.json
```

### Native dependencies are stale

```sh
npm run clean
npm ci
```

### The renderer cannot find `@kucedr/icons`

`packages/icons/dist` is missing. Run `npm run build:packages`, or `npm ci` again.

### A release run fails part of the way

Files are published only after all three platform builds succeeded. When the cause is outside the
code (a runner or a download), run the failed jobs again, or start the workflow by hand on the same
tag. When the code must change, raise the version and push a new tag. Never point an existing
release tag at another commit.

## Implementation reference

| Path                                                                                                                   | Content                                                                    |
| ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `package.json`                                                                                                         | Scripts, workspaces, engine versions, `links`                              |
| `electron.vite.config.ts`                                                                                              | The three bundles, aliases, build-time values, the plugin workspace builds |
| `electron-builder.json`                                                                                                | Packaging per platform, fuses, signing switches, publish target            |
| `.github/workflows/pipeline.yml`, `.github/dependabot.yml`                                                             | The pipeline and the dependency updates                                    |
| `tsconfig.json`, `tsconfig.node.json`, `tsconfig.web.json`                                                             | TypeScript projects                                                        |
| `eslint.config.mjs`, `.prettierrc`, `.prettierignore`                                                                  | Lint and format rules                                                      |
| `jest.config.cjs`, `playwright.config.ts`, `tests/`                                                                    | Test configuration and tests                                               |
| `scripts/audit.mjs`, `scripts/advisories.json`, `scripts/bundled.mjs`                                                  | Dependency audit gate                                                      |
| `scripts/warnings.mjs`, `scripts/warnings.json`                                                                        | Lint gate                                                                  |
| `scripts/perf.mjs`, `scripts/startup.mjs`, `scripts/mask.mjs`, `scripts/terminal-smoke.cjs`, `scripts/memory-live.mjs` | Checks run by hand                                                         |
| `scripts/network.mjs`                                                                                                  | Clean-install network check                                                |
| `scripts/notices.mjs`                                                                                                  | Third-party notices                                                        |
| `scripts/owner.mjs`, `scripts/owner.swift`, `scripts/uuid.cjs`                                                         | macOS owner helper and build ID                                            |
| `scripts/icons.mjs`, `scripts/icons-win.mjs`                                                                           | App, tray and Windows icons                                                |
| `scripts/install.sh`                                                                                                   | Portable install script                                                    |
| `packages/icons`                                                                                                       | The icon package                                                           |
| `resources/i18n`                                                                                                       | Label files                                                                |
| `src/main/shared/user_data_location.ts`, `src/main/index.ts`                                                           | Data folder and profile of a debug run                                     |
| `src/main/cloud/environment.ts`, `src/main/cloud/config.ts`                                                            | `.env` reading and the account settings                                    |
| `src/main/mcp/redirect.ts`                                                                                             | The MCP callback address                                                   |
| `src/main/updater.ts`                                                                                                  | Update checks                                                              |
| `src/main/shared/logger.ts`, `src/main/shared/error_reporter.ts`                                                       | Logs and the process safety net                                            |
