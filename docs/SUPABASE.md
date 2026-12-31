# Supabase back end

The Kucedr account runs on a Supabase project: Supabase Auth for the sign-in, a few Postgres tables
and functions for the token allowance and the credits, Edge Functions for the model gateway and
the payments, and Realtime for the bot network. Everything the project needs besides its dashboard
settings is checked in under `supabase/`. This page is for developers and for whoever operates the
project. Read [Kucedr account](CLOUD.md) first for what the user sees.

The files in the repository do not show what is deployed. Nothing on this page says that a
project has these migrations or functions; it says what the code expects.

## What is in `supabase/`

| Part                              | Migrations                                       | Edge Functions                                                              | Called by the app                                                                             |
| --------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Token allowance and Kucedr models | `20261220120000` to `20261221120000` (six files) | `kucedr-ai`                                                                 | Yes                                                                                           |
| Credits                           | `20261230120000`                                 | `credits`, `stripe-webhook`                                                 | Yes; `stripe-webhook` by Stripe and by the browser on its way back                            |
| Bot network                       | `20261211180000`                                 | None                                                                        | Yes, when **Settings › Bot network** is on                                                    |
| File version sync                 | `20260923000000`, `20260924140017`               | `storage-provider`, `storage-upload`, `storage-publish`, `storage-download` | No. The sync code is not connected to the interface; see [File version sync](STORAGE_SYNC.md) |

Also there: `supabase/functions/_shared/` (helpers of the functions), `supabase/scripts/drop_all.sql`
and `supabase/README.md`, the operator's notes with the exact deployment steps. There is no
`supabase/config.toml`.

Folder backup (**Settings › Cloud**) uses none of this. It goes from the device to the user's own
bucket; see [Backup](BACKUP.md).

## Migrations

| File                                              | What it does                                                                                                                  |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `20260923000000_storage_versions.sql`             | Tables and functions of file version sync (`storage_*`). Not used by the app                                                  |
| `20260924140017_storage_provider_connections.sql` | `storage_provider_connections` and a new `storage_reserve_upload`. Not used by the app                                        |
| `20261211180000_agent_relay.sql`                  | Two policies on `realtime.messages` for the bot network                                                                       |
| `20261220120000_kucedr_accounts.sql`              | Accounts and usage tables under their first names, the trigger that creates an account for each new user, the usage functions |
| `20261220150000_kucedr_account_invoker.sql`       | Makes the usage functions run with the caller's rights                                                                        |
| `20261220160000_accounts_usage_names.sql`         | Renames the tables to `accounts` and `usage` and the functions to `account`, `account_of`, `create_account`                   |
| `20261220170000_accounts_usage_constraints.sql`   | Renames the constraints to match                                                                                              |
| `20261221090000_accounts_monthly_tokens_10m.sql`  | Sets the default monthly allowance to 10,000,000 tokens and raises lower ones                                                 |
| `20261221120000_usage_realtime_kind.sql`          | Allows the usage kind `realtime`                                                                                              |
| `20261230120000_credits.sql`                      | `purchases`, the columns `usage.paid` and `usage.held`, `purchased_of`, a new `account_of`, `record_usage`                    |

## Tables and database functions

These are the ones the account uses, as they stand after all migrations.

| Table       | Rows                 | Columns                                                                                                                                                                                                                                |
| ----------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `accounts`  | One per user         | `owner_id`, `monthly_tokens` (default 10,000,000), `created_at`                                                                                                                                                                        |
| `usage`     | One per metered call | `id`, `owner_id`, `kind` (`llm`, `tts`, `stt`, `image` or `realtime`), `model`, `credits` (tokens charged), `cost_micros`, `paid` (the part taken from bought credits), `held` (a reservation of a call that still runs), `created_at` |
| `purchases` | One per paid pack    | `id` (Stripe's Checkout Session), `owner_id`, `payment_intent`, `credits`, `reversed` (tokens taken back), `amount`, `currency`, `checked_at`, `created_at`                                                                            |

All three have row-level security. A signed-in user can read only their own rows, and only the
service role writes.

| Function              | Who may call it                      | What it does                                                                                                                                            |
| --------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `account()`           | Signed-in users; the app calls it    | The caller's `account_of`                                                                                                                               |
| `account_of(owner)`   | Signed-in users and the service role | `monthlyTokens`, `used`, `remaining`, `purchased`, `periodStart`, `periodEnd` and `byKind` (`llm`, `tts`, `stt`, `image`) for the calendar month in UTC |
| `purchased_of(owner)` | Signed-in users and the service role | Bought tokens left: purchases minus what was taken back, minus what was spent                                                                           |
| `record_usage(...)`   | The service role only                | Reserves tokens before a call and writes the real cost after it; spends the monthly tokens first, then the bought ones                                  |
| `create_account()`    | Trigger on `auth.users`              | Adds the `accounts` row of a new user                                                                                                                   |

`remaining` is what is left of the monthly allowance alone: `monthly_tokens` minus the month's use
that was not paid from credits. `byKind` has no figure for `realtime`, which is why
**Settings › Account** works out its **Voice** row by subtraction.

The bot network has no table. `20261211180000_agent_relay.sql` lets an account listen only on its
own private Realtime channel `agent:<account id>` and lets any signed-in account send to one.
Tasks and replies pass through as broadcasts and are not stored; see [Bots](BOTS.md).

## Edge Functions

| Function         | Method          | What it does                                                                                                   |
| ---------------- | --------------- | -------------------------------------------------------------------------------------------------------------- |
| `kucedr-ai`      | `POST <route>`  | Model gateway and meter; see below                                                                             |
| `credits`        | `GET`           | The packs on sale and the caller's last 100 purchases. Packs are returned only when `STRIPE_SECRET_KEY` is set |
| `credits`        | `POST { pack }` | Creates a Stripe Checkout Session for one pack and returns its address. Needs a confirmed email                |
| `stripe-webhook` | `POST`          | Stripe's signed event. Writes the purchase and what was taken back                                             |
| `stripe-webhook` | `GET`           | Answers `303` with `kucedr://credits`, the way back from Stripe's page into the app                            |
| `storage-*`      | `POST`          | File version sync. No app code path reaches them                                                               |

`kucedr-ai` and `credits` read the caller from the `Authorization: Bearer` header and check the
token with Supabase Auth (`_shared/auth.ts`). They then work with the service key, taken from
`SUPABASE_SECRET_KEYS` (entry `default`) or else `SUPABASE_SERVICE_ROLE_KEY`.

### Routes of `kucedr-ai`

| Route                                       | Kind       | Forwarded to | Models                                                                                                      |
| ------------------------------------------- | ---------- | ------------ | ----------------------------------------------------------------------------------------------------------- |
| `chat/completions`                          | `llm`      | OpenRouter   | `openai/gpt-5.4-mini`, `openai/gpt-6-luna`, `deepseek/deepseek-v4.1-flash-1214`, `mistralai/mistral-5-nano` |
| `audio/speech`                              | `tts`      | OpenAI       | `tts-1-hd`                                                                                                  |
| `audio/transcriptions`                      | `stt`      | OpenAI       | `gpt-4o-mini-transcribe`                                                                                    |
| `images/generations`, `images/edits`        | `image`    | OpenAI       | `gpt-image-2.6-flare`                                                                                       |
| `realtime/client_secrets`, `realtime/usage` | `realtime` | OpenAI       | `gpt-realtime-2.1-mini`                                                                                     |

The function accepts only `POST`, only these routes and only these models, and only from a user
whose email is confirmed. It removes the request fields that would send a call to another model or
ask for several results (`models`, `route`, `provider`, `plugins`, `n`), asks OpenRouter to report
the cost, and asks for JSON transcriptions so that the reply carries its usage. The model list has
to match the models of the plugin `resources/plugins/kucedr`.

### How a call is metered

One Kucedr token is one millionth of a US dollar (`CREDITS_PER_USD = 1_000_000`), and each call is
rounded up to a whole token.

1. The function reads the account's period with `account_of`.
2. It reserves 0.20 USD, which is 200,000 tokens, or what is left if that is less, through
   `record_usage` with a hold. With nothing left it answers `402` and "Not enough Kucedr tokens
   left." A realtime key reserves nothing but is refused the same way.
3. It forwards the call. If the provider cannot be reached or refuses, the reservation is deleted.
   A refusal that concerns the server's own key (`401`, `402`, `403`, `429`) reaches the app as
   `503` "Kucedr models are not available right now".
4. The reply streams to the app while the function reads its usage. When the reply ends,
   `record_usage` replaces the reservation with the real cost and splits it between the monthly
   tokens and the credits. Both steps lock the account's row, so calls that run at the same time
   are counted one after the other.
5. A reservation that is still open after 10 minutes, because the function was stopped before the
   reply ended, is closed by the account's next call at 30,000 tokens at most.

For realtime voice, `realtime/client_secrets` returns an OpenAI key valid for 60 seconds. The app
connects to OpenAI itself and posts the usage of each response to `realtime/usage`, which charges
it.

| Kind           | Cost of a call                                                                                                                                  |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Chat           | The cost OpenRouter reports in the reply                                                                                                        |
| Speech         | 30 USD per million characters of text                                                                                                           |
| Transcription  | 1.25 USD per million input tokens and 5 USD per million output tokens, or 0.003 USD per minute when the reply reports a duration                |
| Images         | Per million tokens: 5 USD text input, 8 USD image input, 30 USD output                                                                          |
| Realtime voice | Per million tokens: text 0.60 USD in and 2.40 USD out, audio 10 USD in and 20 USD out, images 0.80 USD in; cached input 0.06, 0.30 and 0.08 USD |

The prices are constants in `supabase/functions/kucedr-ai/cost.ts`, taken from OpenAI's price page
on 2026-12-10. They do not update themselves.

### Credits and Stripe

The packs are in `supabase/functions/credits/packs.ts`: 3,000,000 tokens for 5.00 EUR, 6,500,000
for 10.00 EUR and 14,000,000 for 20.00 EUR. The Checkout Session is a one-time payment with the
price marked as tax included, the account's ID as `client_reference_id`, the number of tokens in
its metadata and the account's email as the customer's. Success and cancel both lead back to
`stripe-webhook`.

Only `POST stripe-webhook` grants credits. It checks Stripe's signature with
`STRIPE_WEBHOOK_SECRET`, then reads the session, the refunds and the disputes of the payment from
Stripe again, so repeated, late and unordered events give the same result. A refund takes back its
share of the tokens, and an open or lost dispute takes back all of them. `supabase/README.md` lists
the Stripe permissions, the webhook events and the order of the set-up steps.

## Secrets the functions read

Set these as Edge Function secrets. None of them belongs in the app's build or in the repository.

| Variable                                                                                                                                    | Read by                                  | Purpose                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SUPABASE_URL`                                                                                                                              | All                                      | The project's address                                                                                                                              |
| `SUPABASE_SECRET_KEYS`                                                                                                                      | All                                      | Server keys as JSON; the entry `default` is used                                                                                                   |
| `SUPABASE_SERVICE_ROLE_KEY`                                                                                                                 | All                                      | The older server key, used when the first is not set                                                                                               |
| `OPENROUTER_API_KEY`                                                                                                                        | `kucedr-ai`                              | Chat calls                                                                                                                                         |
| `OPENAI_API_KEY`                                                                                                                            | `kucedr-ai`                              | Speech, transcription, images, realtime voice                                                                                                      |
| `STRIPE_SECRET_KEY`                                                                                                                         | `credits`, `stripe-webhook`, `kucedr-ai` | Payment pages, reading payments. Without it no packs are offered, and `kucedr-ai` leaves the advice to buy credits out of its out-of-tokens answer |
| `STRIPE_WEBHOOK_SECRET`                                                                                                                     | `stripe-webhook`                         | Signing secret of the webhook endpoint                                                                                                             |
| `STORAGE_PROVIDER_ENCRYPTION_KEY`                                                                                                           | `storage-*`                              | File version sync only                                                                                                                             |
| `S3_BUCKET`, `S3_REGION`, `S3_PREFIX`, `S3_ENDPOINT`, `S3_FORCE_PATH_STYLE`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `S3_PROVIDER_ID` | `storage-*`                              | File version sync only, for versions stored without a provider ID                                                                                  |

## How the app is configured

The app needs two public values of the project. In development they go in a `.env` file at the
repository root, which git ignores:

```dotenv
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_your-key
```

- `src/main/cloud/config.ts` accepts a key that starts with `sb_publishable_`, or an older JWT
  whose role is `anon`. The address must be `https` (`http` only on a loopback host) with no user
  name, path, query or fragment. With a missing or refused value the app has no account service:
  the account state is `unconfigured`, and the Kucedr models, credits and the bot network cannot be
  used. The rest of the app works as usual.
- A development run reads `.env` at start (`src/main/cloud/environment.ts`); a variable already
  set in the environment wins. A packaged app never reads `.env`: `electron.vite.config.ts` writes
  both values into the main process at build time, from the build environment or else from `.env`.
  CI passes them as the repository variables `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`.
- Never put a secret key, a service-role key, a JWT signing key or a database password in the
  app's environment. The two values above are the only ones the app reads.
- The address of `kucedr-ai` is not taken from `SUPABASE_URL`. It is written in
  `resources/plugins/kucedr/manifest.json` and in the manifest of each of its eight models, so a
  build for another project has to change it there as well.

The client is `@supabase/supabase-js` and lives only in the main process
(`src/main/cloud/supabase/client.ts`): PKCE flow, tokens renewed automatically, and the session
kept in the app's own encrypted store instead of a browser store. Window code reaches it through
the IPC behind `window.auth`.

| The app does                                           | Through                                                                                    |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Sign-in, sign-up, confirmation, password reset, Google | Supabase Auth                                                                              |
| Usage for **Settings › Account** and the sidebar       | `rpc('account')`                                                                           |
| Packs, purchases and a payment page                    | `functions.invoke('credits')`                                                              |
| Calls to Kucedr models                                 | `POST` to the address in the plugin's manifests, with the account's access token as bearer |
| Bot network                                            | A private Realtime channel `agent:<account id>`                                            |

The client code for conversation records (`src/main/cloud/supabase/records.ts`) has no caller in
the interface and no tables under `supabase/`; chats stay on the device.

## Project settings the code relies on

1. `kucedr://auth/callback` is in the Auth redirect allow list. Confirmation, recovery and Google
   sign-in all return through it.
2. Email and password sign-up is on and requires email confirmation. The gateway and the credits
   function refuse an unconfirmed account.
3. The Google provider is on, with the client ID and secret of a Google OAuth client of type
   **Web application**. That client lists the project's callback,
   `https://<project-ref>.supabase.co/auth/v1/callback`, as an authorised redirect address.
4. For the bot network, public access to Realtime channels is off, so that only the private
   channels and their two policies apply.

Before a build goes out against a project, check with two test accounts that neither can read the
other's rows, and try email sign-in, Google sign-in, password recovery and sign-out in the app.

## Local setup

The repository has no `supabase/config.toml`, so the local scripts need a project configuration
you create yourself with the Supabase CLI, which is a development dependency. With that and Docker
running:

```sh
npm run supabase:start    # start the local stack
npm run supabase:status   # print its addresses and keys
npm run supabase:reset    # recreate the database and apply supabase/migrations
npm run supabase:stop
```

`npm run supabase:test` runs the CLI's database tests; the repository has none.

- Point the app at the local stack with `SUPABASE_URL=http://127.0.0.1:54321` and the publishable
  key that `supabase:status` prints. An `http` address is accepted because it is a loopback one.
- The local stack's mail inbox, where confirmation and recovery emails arrive, is at
  `http://127.0.0.1:54324` by default.
- Kucedr models still call the hosted address written in the plugin manifests. To try
  `kucedr-ai` locally, change the address there and give the local functions their secrets.
- For Google sign-in against the local stack, the Google client must list
  `http://127.0.0.1:54321/auth/v1/callback`, and your `config.toml` needs the provider. Keep the
  client secret in the environment, never in the repository:

```toml
[auth.external.google]
enabled = true
client_id = "your-google-web-client-id"
secret = "env(SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_SECRET)"
skip_nonce_check = false
```

## Deployment

`supabase/README.md` is the reference for these steps and gives the cautions in full. In short:

1. Link the project and compare its migration history with `supabase/migrations/` before pushing:

   ```sh
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase migration list --remote
   npx supabase db push --remote --dry-run
   npx supabase db push --remote
   ```

   `db push` applies the migrations newer than the last one in the project's history. Read the dry
   run first, and do not answer a refusal with `--include-all`, which applies every older file
   too.

2. For the account, apply the seven migrations from `20261220120000` to `20261230120000` before
   deploying the functions. `20261211180000` is separate and only needed for the bot network. The
   two `storage_*` migrations are only needed for file version sync.
3. Set the secrets listed above.
4. Deploy the functions. `stripe-webhook` runs without JWT verification, because Stripe and the
   browser send no account token; its signature check protects it.

   ```sh
   npx supabase functions deploy stripe-webhook --no-verify-jwt
   npx supabase functions deploy credits
   npx supabase functions deploy kucedr-ai
   ```

5. Deploy `credits` again after a change to the packs, and `kucedr-ai` again after a change to
   its model list or prices.

`supabase/scripts/drop_all.sql` is the way back. It drops `accounts`, `usage`, `purchases`, every
`storage_*` table, their functions, the account trigger and the two bot network policies, with all
their data, together with `public.profiles` and `agent_*` tables left by earlier versions of the
schema. Nothing runs it automatically.

## Implementation reference

| Path                                                                                 | Role                                                                                                            |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `supabase/migrations/`                                                               | The ten migrations                                                                                              |
| `supabase/functions/kucedr-ai/`                                                      | `index.ts` (routes, models, reservation, forwarding), `cost.ts` (prices), `usage.ts` (reads usage from a reply) |
| `supabase/functions/credits/`                                                        | `index.ts` (packs, purchases, Checkout Session), `packs.ts`                                                     |
| `supabase/functions/stripe-webhook/`                                                 | `index.ts` (signature, redirect), `settle.ts` (purchase, refunds, disputes)                                     |
| `supabase/functions/_shared/`                                                        | `auth.ts`, `database.ts`, `json.ts`; the others serve `storage-*`                                               |
| `supabase/functions/storage-*`, `src/main/storage/cloud/`, `src/main/storage/local/` | File version sync, not connected                                                                                |
| `supabase/scripts/drop_all.sql`                                                      | Drops everything the migrations create                                                                          |
| `src/main/cloud/config.ts`, `environment.ts`                                         | The two build values and their checks                                                                           |
| `src/main/cloud/supabase/`                                                           | `client.ts`, `auth.ts`, `usage.ts`, `credits.ts`, `checkout.ts`                                                 |
| `src/main/bootstrap.ts`                                                              | Creates the one Supabase client that account, usage, credits and bot network share                              |
| `src/main/messaging/relay.ts`                                                        | Bot network channel                                                                                             |
| `resources/plugins/kucedr/`                                                          | The provider plugin with the gateway's address                                                                  |
| `electron.vite.config.ts`, `.github/workflows/pipeline.yml`                          | Build-time values locally and in CI                                                                             |
