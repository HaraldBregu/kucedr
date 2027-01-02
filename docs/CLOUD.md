# Kucedr account

The Kucedr account is an optional sign-in. It gives the app a provider whose models need no API
key and are paid from a monthly allowance of Kucedr tokens, lets the user buy more tokens as
credits, and gives the bot network its address. Everything else works without it: chats, files,
memory and settings stay on the device, and other model providers are used with the user's own
keys.

The account is not the **Cloud** page. **Settings › Cloud** backs folders up to the user's own
S3-compatible bucket and needs no account; see [Backup](BACKUP.md). The server side of the account
is described in [Supabase back end](SUPABASE.md).

## What you get

- Sign-in with email and password or with Google, with email confirmation and password reset.
- A session that survives a restart when the operating system offers secure storage.
- The **Kucedr** provider: eight models for chat, speech, transcription, images and realtime voice
  that run with the account instead of an API key.
- A monthly allowance of Kucedr tokens, and credits bought through Stripe for when it is used up.
- Token figures in **Settings › Account**, in the sidebar, under each chat and on background tasks.
- The address other people's bots reach this account by, when **Settings › Bot network** is on; see
  [Bots](BOTS.md).

## Sign in

The same form appears in four places.

| Place                                                 | How it opens                                                                                                 |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Start window                                          | The account step of first-run setup. **Skip** goes on without an account; see [First-run setup](ui/START.md) |
| **Settings › Account** (`/settings/account`)          | **Login** opens the form in a dialog                                                                         |
| **Settings › Providers** and the Kucedr plugin's page | The Kucedr card shows **Sign in to Kucedr** while signed out                                                 |
| A chat on a Kucedr model                              | A card **Sign in to Kucedr** with **Sign in and retry**, when the sign-in is missing or has expired          |

The form has four states, titled **Sign in to Kucedr**, **Create your Kucedr account**, **Reset
your password** and **Choose a new password**.

- **Email and password.** A new account gets a confirmation email (**Check your email**, with
  **Resend confirmation**). The link in it returns to the app. An email address has at most 254
  characters; a new password has 8 to 1024.
- **Google.** **Sign in with Google** or **Sign up with Google** opens the account service's
  sign-in address in the system browser, after the app has checked that the address belongs to the
  account service. The browser returns to the app, which finishes the sign-in and shows the main
  window.
- **Password reset.** **Forgot password?** then **Send recovery link** sends an email. Its link
  returns to the app, which then offers only **Choose a new password** and **Update password**.

The browser returns through the link `kucedr://auth/callback`. The app registers itself as the
handler of the `kucedr` scheme. A link that arrives before the app has finished starting waits
until the account service is ready.

### Going on without an account

**Skip** on the Start window leaves the app in use on this device only, as the form says:
"Optional. You can skip this and sign in later from Settings › Account." The choice is remembered,
so the Start window does not ask again. Closing the sign-in dialog in Settings only closes it; the
app stays signed out.

### Account states

| State                  | Meaning                                                                                      |
| ---------------------- | -------------------------------------------------------------------------------------------- |
| `loading`              | The app is restoring the session. The Start window's button shows **Checking your session…** |
| `unconfigured`         | The build has no account service. The form shows **Kucedr account services are unavailable** |
| `signedOut`            | No session                                                                                   |
| `confirmationRequired` | An account was created and waits for the confirmation link                                   |
| `signedIn`             | A session exists. Only this state gives a user ID and an access token                        |
| `recovery`             | A recovery link was opened; only a new password can be set                                   |

### One account per app profile

The app data on a device belongs to the first account that signed in. A session of another account
that turns up by itself, for example a saved or renewed one, is refused and the device is signed
out. Signing in or signing up on purpose with another account moves the profile to it, and signing
out frees it.

### Sign out

**Sign out** is in **Settings › Account** under **Session** and in the account menu of the
sidebar footer. A dialog asks **Sign out?** first. The app tells the account service and waits at
most 5 seconds for it; the session on the device is removed in every case, also when the server
cannot be reached. The app goes on working on this device without showing the Start window again.

## How the session is kept and restored at start

The session is saved in `settings/account.json` in the app data folder (`~/.kucedr`). Every session
value is encrypted with Electron `safeStorage`, which uses the keychain of the operating system; the
same file keeps, unencrypted, the ID of the account the profile belongs to. On macOS and Linux the
file is readable only by the user. When the system offers no secure storage (on Linux this
includes the `basic_text` backend), the session is kept in memory only, the form warns "Your
session will not persist after restart.", and the user signs in again after each start.

At start the app reads the saved session and, when its token has run out, renews it with the
account service. It waits at most 3 seconds for that. When it takes longer, for example over a
slow network, the app goes on with the session saved on the device, so a signed-in user is shown
as signed in at once, and the token is renewed in the background. A chat on a Kucedr model waits
for this restore before its first request, so a message sent right after the start does not fail
for want of a sign-in.

## The Kucedr provider

The provider comes with the app as the plugin `kucedr` (`resources/plugins/kucedr`). It appears
with the other providers and needs no key: the key of every call is the access token of the
signed-in account. Only a plugin that comes with the app may use this kind of authentication; any
other plugin that declares it is refused. The plugin also ships the skill `google-search`.

| Model                                                          | Kind                                    |
| -------------------------------------------------------------- | --------------------------------------- |
| GPT-5.4 Mini (`openai/gpt-5.4-mini`)                           | Chat; the provider's default chat model |
| GPT-6 Luna (`openai/gpt-6-luna`)                               | Chat                                    |
| DeepSeek V4.1 Flash 1214 (`deepseek/deepseek-v4.1-flash-1214`) | Chat                                    |
| Mistral 5 Nano (`mistralai/mistral-5-nano`)                    | Chat                                    |
| TTS-1 HD (`tts-1-hd`)                                          | Speech                                  |
| GPT-4o Mini Transcribe (`gpt-4o-mini-transcribe`)              | Transcription                           |
| GPT Image 2.6 Flare (`gpt-image-2.6-flare`)                    | Images                                  |
| GPT Realtime 2.1 Mini (`gpt-realtime-2.1-mini`)                | Realtime voice                          |

Calls go to a gateway on Kucedr's servers, the function `kucedr-ai`. It checks the account, serves
only the models in this table, forwards chat calls to OpenRouter and all other calls to OpenAI with
keys that stay on the server, and counts the cost of each call in Kucedr tokens.

Realtime voice works differently. The gateway hands the app an OpenAI key that is valid for 60
seconds, the app connects to OpenAI itself, and after each response the app reports the usage to
the gateway, which charges it.

The gateway refuses a call with one of these answers.

| Answer                                                                                        | When                                                                                                                                                                                                                                       |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| "Sign in to Kucedr to use this model"                                                         | No valid sign-in                                                                                                                                                                                                                           |
| "Confirm your email to use Kucedr models"                                                     | The account's email is not confirmed                                                                                                                                                                                                       |
| "This model is not available on Kucedr"                                                       | The model is not in the gateway's list                                                                                                                                                                                                     |
| "Not enough Kucedr tokens left. Buy credits in Settings > Account, or wait until 2027-01-01." | Nothing is left of the month's tokens and the credits. The date is the first day of the next month. Where credits are not on sale the sentence only says to wait. In a chat a **Buy credits** button under it opens **Settings › Account** |
| "Kucedr models are not available right now"                                                   | The server has no key for the model provider, or the provider refuses or rate-limits the server's key                                                                                                                                      |

## Kucedr tokens

A Kucedr token is one millionth of a US dollar of model cost: a call that costs 0.01 USD uses
10,000 tokens. The cost of each call is rounded up to a whole token. For chat models it is the cost
OpenRouter reports for the call; for speech it is 30 tokens per character of text; for
transcription, images and realtime voice it is worked out from the usage OpenAI reports.
[Supabase back end](SUPABASE.md#how-a-call-is-metered) has the prices. A Kucedr token is not a
model token: the "tok" figures under a chat count model tokens.

Each account has a monthly allowance. The number comes from the server; the default in the
checked-in database setup is 10,000,000 tokens, which is 10 USD of model cost. The month is the
calendar month in UTC, so the allowance is whole again on the first day of the next month. Unused
tokens do not carry over.

Before a call the gateway reserves up to 200,000 tokens and refuses the call when nothing is left
to reserve. When the reply ends, the reservation is replaced by the real cost. Realtime voice
reserves nothing: a key is refused only when no tokens are left at all, and each response is
charged when the app reports it. The month's tokens are spent first, credits after them.

## Credits

Credits are Kucedr tokens the user buys. They are used only after the monthly tokens and do not
expire. The **Credits** section of **Settings › Account** appears when the server offers packs or
the account has purchases; the server offers packs only when payments are set up on it.

| Pack     | Tokens     | Price, tax included |
| -------- | ---------- | ------------------- |
| `small`  | 3,000,000  | 5.00 EUR            |
| `medium` | 6,500,000  | 10.00 EUR           |
| `large`  | 14,000,000 | 20.00 EUR           |

1. Choose a pack; the smallest is chosen at first, and **Best value** marks the lowest price per
   token. **Continue to payment** asks the server for a payment page. The account needs a confirmed
   email.
2. The app opens the page in the system browser, and only when its address is on
   `https://checkout.stripe.com`. The payment is made on Stripe's page; the app never sees card
   details. The section shows **Waiting for your payment** in place of the packs; **Back to packs**
   returns to them and does not close the page in the browser.
3. Stripe tells the server about the payment. Only that signed message grants credits: not the
   app, and not the page the browser returns to.
4. The browser returns to the app through the link `kucedr://credits`, and the app opens
   **Settings › Account**. The page reads the balance again every 3 seconds, at most 10 times
   while the window has focus, and again whenever the window gets focus.
5. When the purchase arrives the section says how many tokens were added. When it has not arrived
   after those 10 times it says **Payment not confirmed yet** and offers **Check again**.

**Balance** shows the bought tokens that are left. **Past purchases** opens the last 100
purchases with their date and price. A refund takes back its share of the tokens and the purchase
is marked **Partly refunded** or **Refunded**; an open or lost payment dispute takes back all of
them.

## Settings › Account

Route `/settings/account`. Signed out, the page shows the **Login** button and the **Activity**
section only.

| Section          | Rows                                                                                                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Plan & usage** | **Monthly tokens**, a bar with what is left and the reset date, then **Used this month** with the use by kind: **Chat**, **Voice**, **Transcription**, **Images**; a kind that was not used is left out |
| **Credits**      | **Balance**, the packs to choose from, the total with **Continue to payment**, then **Past purchases**                                                                                                  |
| **Activity**     | A calendar heatmap of events per day, with the ranges **Until today**, **Current year ({{year}})** and **Last year ({{year}})**                                                                         |
| **Identity**     | **Status** (**Signed in**), **Email**, **Account ID**                                                                                                                                                   |
| **Session**      | **Sign out**                                                                                                                                                                                            |

- **Activity** is counted on the device from the app's own log files, one figure per day. It needs
  no account and sends nothing. Because log files older than 30 days are removed at start, the
  heatmap covers about the last 30 days whatever range is chosen.
- **Used this month** counts every token used, also those taken from credits. The bar shows
  what is left of the monthly allowance alone.
- The reset date is the end of the period, shown as a date in local time.
- **Voice** is what is left of the month's use after chat, transcription and images, so it covers
  speech and realtime voice together.

## Where else the figures show

| Place                                        | What it shows                                                                                                                                                                                       |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sidebar footer, button **Kucedr usage**      | Signed in only. The tooltip shows the percentage left, "{{remaining}} of {{total}} tokens left", the tokens in credits when there are any, and the reset date. A click opens **Settings › Account** |
| Under the prompt of a chat and of a bot chat | "{{amount}} Kucedr tokens", when the chat used a Kucedr model                                                                                                                                       |
| Background tasks                             | The same figure at the end of a task's spend text, in the task lists, the task details and the Activity bell                                                                                        |
| **Settings › Usage** (`/settings/usage`)     | Model cost in US dollars for every provider, not only Kucedr; see [Settings](ui/SETTINGS.md)                                                                                                        |

The figure of a chat or a task is worked out on the device from the cost of its calls, not asked
from the server, so it can differ slightly from what the server charged. The figures in
**Settings › Account** and in the sidebar come from the server.

## What goes to Kucedr's servers and what does not

Kucedr's account service runs on Supabase. **Settings › Privacy** lists it under **Configured data
destinations** as **Account**; see [Privacy](PRIVACY.md).

| What                                                                                                                                            | Where it goes                                                                       | What the server keeps                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Email address and password                                                                                                                      | The account service. Signing in with Google also contacts Google                    | The account                                                                                    |
| A request to a Kucedr model: the prompt, the conversation context and attached files, text to speak, a recording to transcribe, an image prompt | Through the gateway to OpenRouter (chat) or OpenAI (everything else)                | One usage row per call: kind, model, tokens charged, cost and time. No request and no reply    |
| A realtime voice conversation on the Kucedr model                                                                                               | Straight from the app to OpenAI. The gateway gets the token counts of each response | One usage row per response                                                                     |
| A credit purchase                                                                                                                               | Stripe, which receives the account's email address and ID and takes the payment     | The purchase: Stripe's ids of the payment, the tokens, amount, currency and the refunded share |
| Bot network tasks and replies, when the bot network is on                                                                                       | Through the account service while both apps are open                                | Nothing; the server could read them on the way                                                 |

Nothing else leaves the device because of the account:

- Chats, their files, memory, the knowledge index, the Library and settings are not uploaded to
  Kucedr. The app has no chat or settings sync.
- API keys of other providers stay encrypted on the device, and calls to those providers go from
  the device straight to them, not through Kucedr.
- Folder backups go to the user's own bucket and never to Kucedr; see [Backup](BACKUP.md).
- The activity heatmap is read from local log files.

## Limits

| Limit                                             | Value                                          |
| ------------------------------------------------- | ---------------------------------------------- |
| Email address                                     | At most 254 characters                         |
| New password                                      | 8 to 1024 characters                           |
| Wait for the session at start                     | 3 seconds, then the saved session is used      |
| Wait for the server at sign-out                   | 5 seconds                                      |
| Sign-in link                                      | At most 4096 characters; its code at most 2048 |
| Monthly allowance (default in the database setup) | 10,000,000 tokens                              |
| Reserved before a call                            | Up to 200,000 tokens                           |
| Realtime voice key from the gateway               | Valid 60 seconds                               |
| Purchases listed                                  | The last 100                                   |
| Balance checks after **Continue to payment**      | Every 3 seconds, at most 10                    |

- A build made without the address and key of an account service has no account features: the
  form shows **Kucedr account services are unavailable** and the Kucedr models cannot be used.
- Without secure storage of the operating system the session ends when the app closes.
- One app profile holds one account at a time.
- A password can be changed only through a recovery link. The app has no page to change the email
  address or to delete the account.
- Kucedr models need a connection and a confirmed email address.
- This page describes the code in the repository. It does not show what is deployed on Kucedr's
  servers, or whether credits are on sale there.

## Implementation reference

| Path                                                                                                 | Role                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main/cloud/service.ts`                                                                          | `AuthService`: account states, sign-in, sign-up, deep link, sign-out, profile binding                                                    |
| `src/main/cloud/supabase/auth.ts`, `client.ts`                                                       | Supabase Auth adapter: PKCE, restore with its 3-second wait, sign-out with its 5-second wait                                             |
| `src/main/cloud/session.ts`, `binding.ts`                                                            | Encrypted session store and the account of the profile, both in `settings/account.json`                                                  |
| `src/main/cloud/token.ts`                                                                            | The access token as the key of `account` providers; `accountRestored()`                                                                  |
| `src/main/cloud/config.ts`, `environment.ts`                                                         | Build configuration of the account service                                                                                               |
| `src/main/cloud/links.ts`, `callback.ts`                                                             | Queues for `kucedr://auth/callback` and `kucedr://credits`                                                                               |
| `src/main/cloud/supabase/usage.ts`, `credits.ts`, `checkout.ts`                                      | Usage, packs and purchases, payment page                                                                                                 |
| `src/main/ipc/auth.ts`, `src/shared/auth_types.ts`                                                   | IPC `auth:*` behind `window.auth`, input rules, shared types                                                                             |
| `src/main/models/adapters/realtime_voice/account.ts`                                                 | Realtime voice on the account model                                                                                                      |
| `src/main/agent/session/credits.ts`, `spent.ts`                                                      | Kucedr tokens of a chat and of a task                                                                                                    |
| `src/renderer/src/contexts/AuthContext.tsx`                                                          | Account state in the window, the remembered **Skip**                                                                                     |
| `src/renderer/src/pages/start/components/AuthStep.tsx`, `src/renderer/src/components/app/SignIn.tsx` | The form and its dialog                                                                                                                  |
| `src/renderer/src/pages/settings/pages/account/`                                                     | **Settings › Account**: `Page.tsx`, `Plan.tsx`, `Credits.tsx`, `Packs.tsx`, `Payment.tsx`, `Purchases.tsx`, `Activity.tsx`, `Header.tsx` |
| `src/renderer/src/components/app/SidebarFooter.tsx`, `src/renderer/src/pages/home/Usage.tsx`         | Sidebar gauge, token figure under a chat                                                                                                 |
| `resources/plugins/kucedr/`                                                                          | The Kucedr provider plugin and its models                                                                                                |
| `supabase/functions/kucedr-ai`, `credits`, `stripe-webhook`; `supabase/migrations/`                  | Server side; see [Supabase back end](SUPABASE.md)                                                                                        |
