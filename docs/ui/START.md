# Start Page Flow

The start page is Kucedr's single entry point for first-run onboarding and incomplete assistant
configuration. It has a window of its own, which should stay on `/start` until Kucedr has a stored
assistant provider and model and setup is finished, then give way to the main window on `/home`. A
restored signed-in user with incomplete configuration should see Welcome before setup, without
repeating Account.

## Flow at a glance

```text
Open Kucedr
  -> Restore authentication
       -> signed in: check assistant configuration, then Welcome if incomplete
       -> signed out: Welcome -> Account or local-only mode -> check assistant configuration
       -> password recovery: Account -> check assistant configuration
  -> configuration complete: Home
  -> configuration incomplete: Plugins
       -> Model
       -> Chat
       -> Permissions
       -> verify configuration
       -> Home
```

After **Welcome**, the header shows a dot for each of the five stages: **Account**, **Plugins**,
**Model**, **Chat**, and **Permissions**. Configuration checks happen between stages and do not add
another dot.

## Entry and routing

- `/`, `/auth`, `/setup`, and `/config` should resolve to `/home`.
- The main window should show a neutral loading surface while readiness is checked, then remain when
  setup is complete or give way to the start window when it is not.
- Every onboarding stage should remain on `/start`; changing a stage must not add browser history.
- A start window should open the main window and close once setup is complete.

## Stage requirements

| Stage       | Expected action                                                    | Required to continue        |
| ----------- | ------------------------------------------------------------------ | --------------------------- |
| Welcome     | Start the onboarding flow                                          | For incomplete setup        |
| Account     | Sign in, create an account, or continue local-only                 | No account required         |
| Plugins     | Install plugins                                                    | One plugin with chat models |
| Model       | Save an API key for a chat provider, or have a local model running | Yes                         |
| Chat        | Select the chat model; check coding agents                         | Chat model only             |
| Permissions | Allow what the operating system asks for                           | No                          |

### 1. Welcome

For a user with incomplete setup, the first stage should introduce Kucedr and provide one primary
**Get started** action. While the authentication or configuration state is unresolved, that action
should be disabled and labeled **Checking your session…**.

Selecting **Get started** records that onboarding has started for the current renderer session. A
restored signed-in user should skip Account, check the assistant configuration automatically, and
go directly to Home when configured or see Welcome before the Plugins stage when incomplete.

### 2. Account

The Account stage should default to sign-in and also support Google sign-in, account creation,
email confirmation, confirmation-email resend, password-reset requests, and password recovery.

An account is optional. Outside password recovery, the footer should provide **Skip**, which uses
Kucedr in local-only mode.

If Kucedr account services are unavailable, the page should explain that sign-in is
unavailable while leaving Skip available. It must not expose
infrastructure configuration or provider names. Password recovery should take priority over the
normal flow and hide the footer Skip action until recovery is complete.

After a successful sign-in or local-only continuation, Kucedr should check the stored assistant
configuration. A stored assistant provider and model ID count as complete and lead directly to
Home. An incomplete configuration begins the Plugins stage.

### 3. Plugins

The Plugins stage should list the installed plugins and the catalog, plugins with chat models first,
with a search field. Each entry should support installing, cancelling, retrying, and uninstalling,
and show the progress of its download. When the catalog cannot be loaded, the stage should say so
and offer **Try again**.

**Continue** should only be available while no installation runs and an enabled plugin without an
error brings chat models.

### 4. Model

The Model stage should list the model providers of the installed plugins. Each provider card should
support opening the provider's API setup page, connecting, saving, cancelling, and replacing a key.
Saved keys should be masked.

**Continue** should only advance when a chat provider has a saved API key, or when a provider that
needs none, such as Ollama, lists a chat model. A value typed into a card but not saved does not
satisfy the requirement. If validation or provider loading fails, the user should remain on this
stage and see an inline error.

### 5. Chat

This stage should load the stored selection and the available models, and preselect a chat model when
none is stored. **Continue** should stay disabled while model data is loading, while configuration is
saving, or until a chat model is selected, and should save the selection. Setup counts as complete
from then on, so a restart opens the main window.

Coding agents are optional. The stage should start one only when its **Check** is pressed, to see
whether the user is signed in.

Speech, realtime conversation, search, generated media, and the model of tasks are configured later
in Settings and should not appear here.

### 6. Permissions

The last stage should list what the operating system lets the user decide, each entry with its
reason, its state and its own button. It should ask for nothing before a click, and **Finish** should
always be available. [Settings › Permissions](SETTINGS.md#permissions-and-sandbox) shows the same list
later.

| System  | Entries                                                            |
| ------- | ------------------------------------------------------------------ |
| macOS   | Microphone, Camera, Notifications, Local Network, Screen Recording |
| Windows | Command sandbox setup, Microphone, Camera                          |
| Linux   | Command sandbox: whether it can start, and what to do when not     |

Skipped notifications should stay off, so that a first notice does not make macOS ask.

Local Network should be left out before macOS 15, which does not ask for it. Screen Recording should
come last, since it takes effect only once Kucedr was reopened.

## Back, completion, and errors

- Back from a setup stage should move to the preceding setup stage.
- Back from Plugins should return a local-only user to Account so they can sign in, and a signed-in
  user to Welcome.
- Controls that can repeat a save should be disabled while that save is running.
- Provider-key validation and final save or verification failures should keep the user on the
  current stage and show an accessible inline error.
- Continue on the Chat stage should save the selected model before it opens Permissions.
- Finish should recheck the required assistant provider and model.
  A successful check should open the main window; a failed check should keep the user on `/start`.

Setup completeness checks for the presence of a stored assistant provider and model ID. It does
not test provider credentials or make a model request. Provider and service configuration should
remain editable later in Settings.

## Session behavior

The onboarding-started flag should use session storage, so that it survives a renderer refresh but
not a restart. The local-only choice should use local storage and last until the user signs in or goes
back to Account. Provider keys, model selections, and other completed configuration use their existing
application stores.

If secure authentication persistence is unavailable and authentication falls back to memory, the
Account stage should tell the user that the signed-in session will not persist after restart.

## Implementation reference

- [Route gate](../../src/renderer/src/auth/Gate.tsx)
- [Onboarding state](../../src/renderer/src/contexts/OnboardingProvider.tsx)
- [Start page](../../src/renderer/src/pages/start/StartPage.tsx)
- [Step definitions](../../src/renderer/src/pages/start/setupConstants.ts)
- [Authentication behavior](../../src/renderer/src/pages/start/components/AuthStep.tsx)
- [Permission list](../../src/renderer/src/pages/settings/components/access.tsx)
- [Start-flow tests](../../tests/unit/renderer/auth-gate.test.tsx)
- [Model-step tests](../../tests/unit/renderer/setup-models-step.test.tsx)

After configuration succeeds, continue with [Home UI](HOME.md).
