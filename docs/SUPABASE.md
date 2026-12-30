# Supabase Adapter

This is the current infrastructure adapter for Kucedr accounts, the models that run with an account,
and the bot network. Read [Account and Cloud Architecture](CLOUD.md) first. The client runs only in
Electron's main process; shared contracts and renderer code remain provider-neutral.

| Feature                                        | Client code                                         | Backend                                                                                                                         | In this repository                                                               |
| ---------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Accounts                                       | `src/main/cloud/supabase/auth.ts`                   | Supabase Auth                                                                                                                   | Project settings, described below                                                |
| Account usage                                  | `src/main/cloud/supabase/usage.ts`                  | Tables `accounts` and `usage`, database function `account()`                                                                    | Migrations `20261220120000` to `20261221120000`                                  |
| Kucedr models                                  | `resources/plugins/kucedr`                          | Edge Function `kucedr-ai`                                                                                                       | `supabase/functions/kucedr-ai`                                                   |
| Credits                                        | `src/main/cloud/supabase/credits.ts`, `checkout.ts` | Table `purchases`, Edge Functions `credits` and `stripe-webhook`                                                                | Migration `20261230120000`, `supabase/functions/credits`, `stripe-webhook`       |
| Bot network                                    | `src/main/messaging/relay.ts`                       | Private Realtime channels `agent:<account ID>`                                                                                  | Migration `20261211180000`                                                       |
| Conversation records, not used by any page yet | `src/main/cloud/supabase/records.ts`                | Tables `chat_sessions`, `chat_messages` and `files`, private bucket `user-files`, private Realtime channels `chat:<session ID>` | Not included                                                                     |
| Version history sync, not wired in yet         | `src/main/storage/cloud`                            | `storage_*` tables, four `storage-*` Edge Functions                                                                             | Migrations `20260923000000` and `20260924140017`, `supabase/functions/storage-*` |

## Configure development

Create an ignored root `.env` file with the hosted project's public client values:

```dotenv
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_your-key
```

Do not put `SUPABASE_SECRET_KEY`, service-role keys, JWT signing keys, or database passwords
in the application environment. Kucedr accepts only an `sb_publishable_` key or a legacy `anon` JWT,
and a project URL with HTTPS (HTTP on loopback only). The JWKS endpoint is derived by Supabase and
does not need a separate application variable.

`electron.vite.config.ts` inlines both values into the packaged main process at build time,
preferring the build environment and falling back to the root `.env` file, because packaged
builds never read `.env` at runtime. CI supplies them as the repository variables `SUPABASE_URL`
and `SUPABASE_PUBLISHABLE_KEY`. Account services stay off when either value is missing or not
accepted.

Kucedr uses `@supabase/supabase-js`. Do not add `@supabase/server`; that package targets
stateless HTTP servers and Edge Functions, not Electron's persistent main process.

## Configure Google sign-in

Follow Supabase's [Google Auth guide](https://supabase.com/docs/guides/auth/social-login/auth-google)
to create a **Web application** OAuth client in the Google Auth Platform console. Configure the
`openid`, email, and profile scopes, then add the Supabase callback URL shown on the project's
Google provider page as an authorized redirect URI. Hosted projects normally use:

```text
https://your-project-ref.supabase.co/auth/v1/callback
```

Enable Google in **Supabase Dashboard → Authentication → Providers**, and save the OAuth client ID
and secret there. Keep `kucedr://auth/callback` in Supabase's redirect allow list; Kucedr opens the
Supabase authorization URL in the system browser and exchanges the returned PKCE code in the main
process.

For local Supabase development, Google must instead authorize
`http://127.0.0.1:54321/auth/v1/callback`. Keep the client secret in
`SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_SECRET`, never in this repository, and add this configuration
to your own `supabase/config.toml` (see [Local infrastructure](#local-infrastructure)) while testing
Google locally:

```toml
[auth.external.google]
enabled = true
client_id = "your-google-web-client-id"
secret = "env(SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_SECRET)"
skip_nonce_check = false
```

## Local infrastructure

This repository versions the migrations and Edge Functions for account usage, Kucedr models, the bot
network and file sync under `supabase/`. It does not include a `supabase/config.toml` or the schema
for conversation records. The `supabase:*` npm scripts require a separately supplied local project
configuration. See [Supabase backend](../supabase/README.md) for the deployment and recovery
contract. Do not treat client-side owner IDs or object prefixes as authorization controls; deployed
row-level security and private storage policies are mandatory.

With an authorized local project configuration and Docker running, the available helpers are:

```sh
npm run supabase:start
npm run supabase:status
```

Reset that local project or stop the stack when finished:

```sh
npm run supabase:reset
npm run supabase:stop
```

`npm run supabase:test` runs the CLI's database tests, but the repository has none yet.

The local email inbox is available at `http://127.0.0.1:54324`. Authentication redirects
back to the desktop app through `kucedr://auth/callback`.

## Kucedr models and usage

The built-in Kucedr provider uses the signed-in account's access token as its key and calls the
`kucedr-ai` Edge Function. The function checks the token, refuses an account whose email is not
confirmed, serves only the models on its own list, and forwards the call to OpenRouter or OpenAI with
keys that stay on the server. It adds the cost of each call, counted in Kucedr tokens, to `usage` and
refuses further calls once the monthly allowance in `accounts` and the credits the user bought are
used up. Months start on the first day, UTC. For realtime voice it returns a short-lived OpenAI key:
the app connects to OpenAI itself and reports the usage of each response.

Credits are bought in Settings → Account and paid on Stripe's own page in the system browser. The app
never sees card details and cannot grant credits: only the signed message Stripe sends to
`stripe-webhook` does. Stripe receives the account's email address and ID. See
[Credits](../supabase/README.md#credits) for the setup.

Settings → Account and the usage button in the sidebar show the allowance and the credits. The
address of the function is written in the manifests of `resources/plugins/kucedr`, so a build for
another Supabase project has to change it there as well.

## Required backend invariants

The migrations provide row-level security and ownership constraints for the tables they create.
Conversation records need a separately managed schema with application tables, row-level security,
ownership constraints, a private file bucket, and private Realtime policies. Verify these
hosted-project settings before releasing a build:

1. Add `kucedr://auth/callback` to the Auth redirect allow list.
2. Enable the Google provider with its Web OAuth client ID and secret.
3. Keep email/password sign-up enabled and require email confirmation for production.
4. Disable Realtime public-channel access so private-channel policies apply.
5. Verify that two distinct test accounts cannot read, write, list, subscribe to, or delete each
   other's records or objects.
6. Verify email/password and Google sign-in, callback handling, recovery isolation, and sign-out in
   the application.

## Local data boundary

Existing local chats and provider configuration stay on the device. The signed-in account is bound to
the local Kucedr profile, and a restored or refreshed session of another account is rejected to
prevent accidental cross-account data exposure. Signing in with another account moves the binding to
it, and signing out clears it. Folder backups use the separately configured S3-compatible storage
provider of the script selected in Settings → Cloud; they do not use this account adapter or require
sign-in. Model, database, and search credentials stay encrypted in local settings. Vector databases
serve RAG and are separate from file backup.

Version history sync is not wired into the app yet (see [Cloud architecture](CLOUD.md)). As
designed, it is opt-in and requires account sign-in. It uses the Supabase SDK client from
the Electron main process and the storage Edge Functions. When version sync is enabled for a
saved S3 provider, its credentials are registered through an authenticated Edge Function and
encrypted on the server. The desktop's local secret remains in secure device storage. Configure
the server encryption key and any legacy S3 settings as described in
[Supabase backend](../supabase/README.md).

Supabase session and PKCE values are encrypted with Electron `safeStorage`. On systems where
secure encryption is unavailable, Kucedr keeps the session in memory and requires sign-in
again after restart.
