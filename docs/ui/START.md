# Start Page Flow

The start page is the first-run setup of Kucedr. It has a window of its own, which stays open until
Kucedr has a stored chat provider and model. Then the main window opens on `/home`.

## Flow at a glance

```text
Open Kucedr
  -> Restore authentication and read the stored configuration
       -> signed in or local-only, with a chat provider and model: main window on Home
       -> password recovery: start window on Account
       -> anything else: start window
            -> Welcome
            -> Account (left out when already signed in or local-only)
            -> Plugins
            -> Model
            -> Chat
            -> verify configuration
            -> main window on Home
```

After Welcome, the header shows one dot for each of the four stages: **Account**, **Plugins**,
**Model** and **Chat**. A screen reader reads the name and number of the stage, such as
"Account · 1 of 4". The panel on the left shows the logo and the version of the app.

## Entry and routing

- `/`, `/auth`, `/setup`, and `/config` redirect to `/home`. Only the start window loads `/start`.
- At launch Kucedr creates the start window hidden and shows it only when setup is needed. It has a
  fixed size of 880 by 680 pixels.
- A window shows a blank loading surface while readiness is checked. When setup is complete, the main
  window opens and the start window closes. When it is incomplete, the start window opens in place of
  the main window.
- Settings → Privacy opens without this check when device encryption is on or needs a restart.
- Changing a stage does not change the route and adds no browser history.

## Stage requirements

| Stage   | Expected action                                                 | Required to continue        |
| ------- | --------------------------------------------------------------- | --------------------------- |
| Welcome | Start the setup                                                 | For incomplete setup        |
| Account | Sign in, create an account, or skip                             | No account required         |
| Plugins | Install more model providers                                    | One plugin with chat models |
| Model   | Use the Kucedr account, save an API key, or start a local model | One of them                 |
| Chat    | Choose the chat model; coding agents are optional               | Chat model only             |

### 1. Welcome

Welcome introduces Kucedr and has one action, **Get started**. While the session is being restored,
the button is disabled and reads **Checking your session…**.

**Get started** opens Account, or Plugins for a user who is already signed in or local-only. A user
whose configuration is complete does not see Welcome.

### 2. Account

The Account stage opens on sign-in, with email and password or with Google. From there the user can
create an account or ask for a password-reset email. A new account has to be confirmed by email, and
**Resend confirmation** sends that email again.

An account is optional. **Skip** in the footer goes on in local-only mode. This stage has no Back.

If Kucedr account services are unavailable, the page says so and Skip still works. Password recovery
comes before the normal flow: the page asks for a new password and hides Skip.

After a sign-in or Skip, Kucedr reads the stored configuration. With a stored chat provider and model
ID the main window opens. Without them setup goes on with Plugins.

### 3. Plugins

Model providers come from plugins. The Plugins stage lists the installed plugins and the catalog, with
a search field. Plugins with chat models carry a **Chat** badge and come first in the catalog. The
user can install, update, enable, or uninstall a plugin. A running install shows its progress and can
be cancelled. Built-in plugins cannot be uninstalled.

**Continue** needs one enabled plugin with chat models, and waits for a running install. The built-in
Kucedr plugin is such a plugin, so a user can go on without installing anything.

If the catalog cannot be loaded, the page says so and offers **Try again**.

### 4. Model

The Model stage lists the providers with chat models from the enabled plugins. A card can open the
provider's API key page, save a key, replace it, or reset it. A saved key is masked. The Kucedr
provider uses the Kucedr account in place of a key: it is ready for a signed-in user and offers
**Sign in to Kucedr** to others. A local provider such as Ollama needs no key.

**Continue** needs a saved API key or a sign-in for one of these providers, or a local provider that
lists a chat model. A key that is typed but not saved does not count. If the check fails, the user
stays on this stage and sees an inline error.

### 5. Chat

The Chat stage has one **Chat model** row. When no model is stored, Kucedr selects the first available
one. Below it, **Coding agents for bots** lists the built-in coding agents, such as Claude and Codex,
with their sign-in. This part is optional.

**Finish** is disabled while models load, while the selection is saved, and until a chat model is
selected.

The models for voice, transcription, images, video, music, and tasks, and the web-search services, are
chosen later in [Settings](SETTINGS.md).

## Back, completion, and errors

- Back from Chat opens Model, and Back from Model opens Plugins.
- Back from Plugins returns a local-only user to Account so they can sign in. A signed-in user returns
  to Welcome.
- Back and Continue are disabled while models load or the selection is saved.
- An error keeps the user on the current stage. It shows above the footer until the user moves the
  focus into the page.
- Finish saves the selected model and reads the stored provider and model again. The main window then
  opens on `/home`. If the check fails, the user stays on Chat.

Setup completeness checks for the presence of a stored chat provider and model ID. It does not test
provider credentials or make a model request. Provider and service configuration remains editable
later in Settings.

## Session behavior

The onboarding-started flag uses session storage. It survives a reload of the start window, not a
restart. The local-only choice uses local storage and survives a restart. Signing in clears it, and
signing out sets it. Provider keys, model selections, and other completed configuration use their
existing application stores.

If secure authentication persistence is unavailable and authentication falls back to memory, the
Account stage tells the user that the session will not persist after restart.

## Implementation reference

- [Route gate](../../src/renderer/src/auth/Gate.tsx)
- [Start and main windows](../../src/main/create_window.ts)
- [Onboarding state](../../src/renderer/src/contexts/OnboardingProvider.tsx)
- [Start page](../../src/renderer/src/pages/start/StartPage.tsx)
- [Step definitions](../../src/renderer/src/pages/start/setupConstants.ts)
- [Authentication behavior](../../src/renderer/src/pages/start/components/AuthStep.tsx)
- [Start-flow tests](../../tests/unit/renderer/auth-gate.test.tsx)
- [Account-step tests](../../tests/unit/renderer/auth-step.test.tsx)
- [Model-step tests](../../tests/unit/renderer/setup-models-step.test.tsx)

After configuration succeeds, continue with [Home UI](HOME.md).
