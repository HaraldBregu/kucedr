# Start page: first-run setup

The start page is the first-run setup of Kucedr. Every user meets it on the first launch, and again
whenever Kucedr has no stored chat provider and model, or the user is neither signed in nor
local-only, for example when a saved account session could not be restored. It has a window of its
own and leads through a welcome and five stages: an optional Kucedr account, plugins, a model
provider, the chat model and the permissions of the system. After **Finish**, and at each later
start with a chat provider and model stored, the main window opens on `/home`.

## Flow at a glance

```text
Open Kucedr
  -> Restore the account session and read the stored configuration
       -> signed in or local-only, with a chat provider and model: main window on Home
       -> password recovery: start window on Account
       -> anything else: start window
            -> Welcome
            -> Account (left out when already signed in or local-only)
            -> Plugins
            -> Model
            -> Chat
            -> Permissions
            -> verify configuration
            -> main window on Home
```

Local-only means that the user works without a Kucedr account: **Skip** on the Account stage
chooses it, and signing out sets it.

## The start window

The start window has a fixed size of 880 by 680 pixels and opens in the middle of the screen. It
cannot be resized, maximized or made full screen.

- The panel on the left shows the logo, the name, the line "The AI agent you own." and the version
  of the app. The right side shows the current stage between a header and a footer.
- After Welcome, the header shows one dot for each of the five stages: **Account**, **Plugins**,
  **Model**, **Chat** and **Permissions**. The names are not shown; a screen reader reads the name
  and number of the stage, such as "Account · 1 of 5".
- The footer holds the buttons of the stage: **Get started** on Welcome, **Skip** on Account, and
  **Back** and **Continue** on the other stages. On the last stage **Continue** reads **Finish**.
- On Windows and Linux the page draws its own **Minimize** and **Close** buttons.
- Links on the page, such as the Terms of Service, the Privacy Policy and **Get an API key**, open
  in the system browser.
- Closing the window does not finish setup. Kucedr keeps running, and opening it again shows the
  start window again.

## Entry and routing

- At launch Kucedr creates the start window hidden. It shows it once it knows that setup is needed,
  and at once when the app lock asks for its passphrase (see [Privacy](../PRIVACY.md)).
- While the account session is restored and the stored configuration is read, a window shows a
  blank loading surface.
- When setup is complete, the main window opens and the start window closes. The main window opens
  on `/home`, or on the page a link asked for while no main window was open, such as a plugin's
  page.
- When setup is incomplete, the start window opens in place of the main window. A password recovery
  link does the same while a main window is open: the main windows close.
- `/`, `/auth`, `/setup`, `/config` and `/activity` redirect to `/home`. Only the start window loads
  `/start`.
- Changing a stage does not change the route and adds no browser history.

Kucedr decides what to show in this order:

1. A password recovery link was opened: Account, asking for a new password.
2. The session of a user who is not local-only is still being restored, or the stored configuration
   is still being read: the blank loading surface.
3. A signed-in or local-only user has a stored chat provider and model: the main window.
4. **Get started** was not pressed since the start window opened: Welcome.
5. The user is neither signed in nor local-only: Account.
6. Otherwise: the setup stages, from Plugins on.

## Stages at a glance

| Stage       | What the user does                                  | Needed to go on                                                               | What is saved                                      |
| ----------- | --------------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------- |
| Welcome     | Presses **Get started**                             | A finished session check                                                      | A mark kept while the start window stays open      |
| Account     | Signs in, creates an account, or presses **Skip**   | Nothing: an account is optional                                               | The account session, or the local-only choice      |
| Plugins     | Installs plugins that bring model providers         | One enabled plugin with chat models, and no install running                   | The installed plugins and which of them are on     |
| Model       | Saves an API key, signs in, or starts a local model | A chat provider with a saved key or sign-in, or a local one with a chat model | Each key or sign-in, as soon as it is saved        |
| Chat        | Picks the chat model; coding agents are optional    | A chosen chat model                                                           | The chat provider and model; coding agent sign-ins |
| Permissions | Allows what Kucedr may use on the computer          | Nothing                                                                       | What was allowed, in the system and in Kucedr      |

### Welcome

Welcome introduces Kucedr and has one action, **Get started**. In local-only mode, the button is
disabled and reads **Checking your session…** while the session is being restored.

**Get started** opens Account, or Plugins for a user who is already signed in or local-only. Such a
user does not see Welcome once the configuration is complete.

### Account

The Account stage opens on **Sign in to Kucedr**, with email and password or with **Sign in with
Google**. Google sign-in continues in the system browser and returns to Kucedr. From the form the
user can create an account (**Create an account**) or ask for a password-reset email (**Forgot
password?**, then **Send recovery link**). The password of a new account, like a new password after
a recovery, needs at least 8 characters and is typed twice. When a new account has to be confirmed
by email, the page shows "Check your email", and **Resend confirmation** sends that email again.

An account is optional. **Skip** in the footer goes on in local-only mode. This stage has no Back.

If Kucedr account services are unavailable, the page says so and Skip still works. Password recovery
comes before the normal flow: the page asks for a new password (**Choose a new password**) and hides
Skip.

After a sign-in or Skip, Kucedr reads the stored configuration. With a stored chat provider and
model ID the main window opens. Without them setup goes on with Plugins.

The same form opens later from **Settings › Account**. [Account and cloud](../CLOUD.md) describes the
account itself.

### Plugins

Model providers come from plugins. The Plugins stage, titled **Install plugins**, lists the installed
plugins first and then the catalog: plugins that are not installed yet and newer versions of
installed ones. A search field (**Search plugin**) filters both. Plugins with chat models carry a
**Chat** badge and come first in the catalog.

- **Install** downloads a plugin, checks it against the checksum the catalog lists, and turns it
  on. One install runs at a time. It shows how much was received and can be stopped with
  **Cancel**. A download is refused above 200 MB.
- **Update** installs the newer version, and **Enable** turns on a plugin that is off.
- **Uninstall** removes a plugin with its saved settings and key at once; this stage does not ask
  first. Built-in plugins carry the badge **Built in** and cannot be uninstalled.

**Continue** needs one enabled plugin with chat models that loaded without an error, and waits for a
running install. The built-in Kucedr plugin is such a plugin, so a user can go on without installing
anything.

The catalog is read from the plugin registry, so it needs a connection. If it cannot be loaded, the
page says so and offers **Try Again**; the installed plugins stay listed. A failed install shows
"Could not install: …" on its row, and its button reads **Try Again**. See
[Installing plugins](../plugins/install.md) for the catalog and the checks of an install.

### Model

The Model stage, titled **Connect a model**, lists the providers with chat models from the enabled
plugins, the connected ones first. Each provider is a card with its state: **Configured**, **No API
key needed**, or, while nothing is saved, **Not configured** or the link **Get an API key**.

- A provider with an API key shows a key field (**Paste API key**) with **Save**. **Get an API
  key** opens the provider's key page. Some providers also ask for an address of their own. A saved
  key is masked: at most its last four characters show. The card's menu has **Edit API key** and
  **Reset**, which removes the key.
- A provider with EU Login offers **Sign in with EU Login**, and later **Sign in again**.
- The Kucedr provider uses the Kucedr account in place of a key. It is ready for a signed-in user
  and offers **Sign in to Kucedr** to others, which opens the form of the Account stage. After a
  sign-in from there, Kucedr reads the configuration again and setup goes on from Plugins; keys
  saved before stay saved.
- A local provider such as Ollama needs no key.

**Continue** needs a saved API key or a sign-in for one of these providers, or a local provider that
lists a chat model when it is asked. A key that is typed but not saved does not count. If the check
fails, the user stays on this stage and sees a message above the footer. A user without an account therefore
needs a key of another provider or a running local model: the built-in Kucedr plugin alone is not
enough.

The **Custom provider** card of the Providers page in Settings (`/settings/providers`) is left out
of this stage. See [Providers](../PROVIDERS.md) for the providers and their model types.

### Chat

The Chat stage, titled **Set up your chat**, has one **Chat model** row. Its list holds the chat
models of the providers that need no key or have a saved key or sign-in. When no stored model is in
the list, Kucedr selects the first available one.

Below it, **Coding agents for bots** lists the coding agents: Cline, Pi, Claude, Codex and OpenCode.
Cline and Pi are built in; Claude, Codex and OpenCode run their own programs, which must be
installed on the computer. This part is optional. An agent starts only when its **Check** is
pressed, to see whether the user is signed in; the row then shows the state and, where they apply,
**Sign in**, **Add account** or **Sign out**. [Coding agents](../CODING.md) describes them, and **Settings › Coding**
shows the same rows later.

**Continue** is disabled while models load, while the selection is saved, and until a chat model is
selected. It saves the selection, and setup counts as complete from then on, so a restart opens the
main window.

The models for voice, transcription, images, video, music, and tasks, and the web-search services,
are chosen later in [Settings](SETTINGS.md).

### Permissions

The last stage, titled **Check permissions**, lists what the operating system lets the user decide,
each entry with its reason, its state and its own button. It asks for nothing before a click, and
**Finish** is always available. **Settings › Permissions** shows the same list later, and
[Permissions](../PERMISSIONS.md) describes each entry.

| System  | Entries                                                                                |
| ------- | -------------------------------------------------------------------------------------- |
| macOS   | **Microphone**, **Camera**, **Notifications**, **Local Network**, **Screen Recording** |
| Windows | **Command sandbox**, then **Microphone** and **Camera**                                |
| Linux   | **Command sandbox**: whether it can start, and what to do when not                     |

- **Allow…** asks the system. A granted entry shows **Allowed**. A refused microphone or camera
  shows **Blocked** with **Open System Settings**, or **Open Windows Settings** on Windows.
- macOS does not tell Kucedr whether Notifications, Local Network or Screen Recording were refused.
  After **Allow…** on one of them, its button reads **Open System Settings**.
- Skipped notifications stay off, so that a first notice does not make macOS ask. On a Mac Kucedr's
  own notifications are off until **Allow…** is pressed here or **Notifications** is turned on in
  **Settings › General**. Another skipped entry is asked for by macOS when Kucedr first needs it.
- Local Network is left out before macOS 15, which does not ask for it. Screen Recording comes last,
  since it takes effect only once Kucedr was reopened.
- On macOS a row **Allowed it in System Settings?** with **Reopen Kucedr** appears when an entry
  that was asked for, or opened in System Settings, still reads as refused. The chat model is saved
  by then, so Kucedr comes back in the main window.
- The states of these entries are read when the stage opens and each time the window gets the focus
  again.
- The **Command sandbox** card shows **Ready**, **Setup required** or **Unavailable**, with **Check
  again**. On Windows **Set up sandbox** starts the setup, which Windows asks an administrator to
  allow. On Linux the card names the programs to install, or says that the system does not let
  Kucedr start the sandbox. The card says so when the assistant cannot run commands yet; chat and
  the other tools work without the sandbox.

## Back, completion, and errors

- Back from Permissions opens Chat, Back from Chat opens Model, and Back from Model opens Plugins.
- Back from Plugins clears the local-only choice and returns the user to Account so they can sign
  in. A signed-in user returns to Welcome.
- Back and Continue are disabled while models load or the selection is saved.
- An error keeps the user on the current stage. It shows above the footer until the user moves the
  focus into the page or changes the stage. The account form, the plugin rows, the provider cards and
  the permission list show their own errors in place.
- Finish reads the stored provider and model again. The main window then opens. If the check fails,
  the user stays on `/start`.

| Stage       | Message                                                                           | When                                                     |
| ----------- | --------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Plugins     | "Could not load plugins. Check your connection and try again."                    | The catalog cannot be read                               |
| Plugins     | "Could not install: …"                                                            | A download or its checks fail                            |
| Model       | "Save an API key for a chat model provider, or start a local model, to continue." | Continue finds no saved key, sign-in or local chat model |
| Model       | "Could not check saved provider access."                                          | The check itself fails                                   |
| Chat        | "Could not load models."                                                          | The model lists cannot be read                           |
| Chat        | "Could not save your model selections."                                           | The selection cannot be saved                            |
| Permissions | "Your assistant configuration could not be verified."                             | Finish finds no stored chat provider or model            |

For the second Model message and the two Chat messages, an error that carries a text of its own
shows that text instead.

Setup completeness checks for the presence of a stored chat provider and model ID. It does not test
provider credentials or make a model request. Provider and service configuration remains editable
later in Settings.

Setup has no stage that restores a backup. Restore is on **Settings › Cloud**; see
[Backup](../BACKUP.md).

## Session behavior

| What                                  | Where it is kept                                                    | How long it lasts                                                      |
| ------------------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| **Get started** was pressed           | Session storage, key `kucedr-onboarding-started`                    | A reload of the start window, not a restart; Back to Welcome clears it |
| The local-only choice                 | Local storage, key `kucedr-auth-local-only`                         | A restart; signing in clears it, and signing out sets it               |
| The current stage and unsaved input   | Memory of the page                                                  | Until a reload; setup then starts again at Plugins                     |
| The account session                   | The main process, encrypted with the system's secure storage        | A restart, where the system offers secure storage                      |
| Plugins, keys, the chat model, agents | Their existing application stores                                   | As when they are changed in Settings                                   |

Because signing out sets the local-only choice, it never sends a configured user back to the start
page.

If secure authentication persistence is unavailable and authentication falls back to memory, the
Account stage tells the user that the session will not persist after restart.

## Implementation reference

| Path                                                               | Role                                                          |
| ------------------------------------------------------------------ | ------------------------------------------------------------- |
| `src/renderer/src/auth/Gate.tsx`                                   | Route gate: start window or main window                       |
| `src/renderer/src/auth/setup.ts`                                   | The completeness check                                        |
| `src/renderer/src/contexts/OnboardingProvider.tsx`                 | Onboarding state and the order of decisions                   |
| `src/renderer/src/contexts/AuthContext.tsx`                        | Account state and the local-only choice                       |
| `src/main/create_window.ts`                                        | Start and main windows                                        |
| `src/renderer/src/pages/start/StartPage.tsx`                       | Layout, footer, Back, Continue and Finish                     |
| `src/renderer/src/pages/start/setupConstants.ts`                   | Step definitions and the model lists                          |
| `src/renderer/src/pages/start/state/setupReducer.ts`               | Current stage, loading, saving and the error                  |
| `src/renderer/src/pages/start/hooks/useSetupModelServices.ts`      | Loads and saves the chat model                                |
| `src/renderer/src/pages/start/components/LandingStep.tsx`          | Welcome                                                       |
| `src/renderer/src/pages/start/components/AuthStep.tsx`             | Authentication behavior                                       |
| `src/renderer/src/pages/start/components/SetupPluginsStep.tsx`     | Plugins stage                                                 |
| `src/renderer/src/pages/start/components/SetupProviderStep.tsx`    | Model stage, around `pages/settings/pages/providers/Page.tsx` |
| `src/renderer/src/pages/start/components/SetupChatStep.tsx`        | Chat stage, with `SetupCoding.tsx` for the coding agents      |
| `src/renderer/src/pages/start/components/SetupPermissionsStep.tsx` | Permissions stage                                             |
| `src/renderer/src/pages/settings/components/access.tsx`            | The list of system permissions, with `grants.ts`              |
| `src/renderer/src/pages/settings/pages/permissions/Sandbox.tsx`    | The command sandbox card                                      |

After configuration succeeds, continue with [Home UI](HOME.md).
