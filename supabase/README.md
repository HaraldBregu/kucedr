# Kucedr Supabase backend

This directory contains the migrations and Edge Functions of the Kucedr account backend.

| Part                            | Migrations                           | Edge Functions                                                              | Called by the app                                                                   |
| ------------------------------- | ------------------------------------ | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Account usage and Kucedr models | `20261220120000` to `20261221120000` | `kucedr-ai`                                                                 | Yes                                                                                 |
| Credits                         | `20261230120000`                     | `credits`, `stripe-webhook`                                                 | Yes, `stripe-webhook` by Stripe and by the browser on its way back                  |
| Bot network                     | `20261211180000`                     | None                                                                        | Yes, when Settings → Bot network is on                                              |
| File sync                       | `20260923000000`, `20260924140017`   | `storage-provider`, `storage-upload`, `storage-publish`, `storage-download` | Not yet: the sync code is not wired in, and Settings → Cloud runs the folder backup |

File sync is the authenticated version history sync between Kucedr devices. It is separate from the
desktop's local profile and the older folder-backup mode. See the
[Supabase adapter guide](../docs/SUPABASE.md) for the client side and the project settings, and
[Cloud file synchronization](../docs/STORAGE_SYNC.md) for the full data flow of file sync.

## Deployment Prerequisites

The repository does not include `supabase/config.toml`. Local Supabase scripts require a separately
configured project; see the [official local setup guide](https://supabase.com/docs/guides/local-development/cli/getting-started).
The checked-in files do not establish that a target project is deployed or validated.

Apply both `migrations/20260923000000_storage_versions.sql` and
`migrations/20260924140017_storage_provider_connections.sql`, in order, to the Supabase project
before deploying the storage Edge Functions. These migrations add only `storage_*` objects, and the
`pgcrypto` extension if it is missing; they do not change existing chat or backup tables. Deploy
`storage-provider`, `storage-upload`, `storage-publish`, and `storage-download` with Supabase JWT
verification enabled.

Apply all seven migrations from `migrations/20261220120000_kucedr_accounts.sql` to
`migrations/20261230120000_credits.sql` before deploying `kucedr-ai`. They create
`accounts` with the monthly allowance, `usage` with one row for each metered call, a trigger on
`auth.users` that adds an account for every new user, and the `account()` function the app reads the
allowance with. Existing users get an account when the migration runs. A user can read only their own
rows, and only the service role writes. `kucedr-ai` checks the caller's token itself. The models it
serves are listed in its `index.ts`, and the prices of those that OpenAI serves in `cost.ts`;
OpenRouter reports the cost of each chat call.

The last of them adds `purchases`, with one row for each paid pack, and `usage.paid`, the part of a
call taken from credits. See [Credits](#credits).

`migrations/20261211180000_agent_relay.sql` is separate and optional: it adds two policies on
`realtime.messages` for the bot network (Settings > Bot network). An account may listen only on its own private
channel `agent:<account id>`, and any signed-in account may send to one. Bot tasks pass through as broadcasts and
no table stores them. It has not been applied or tested against a database; apply it to a non-production project
first, and turn off "Allow public access" under Realtime settings so only private channels are served.

### Applying the migrations

Run from the repository root; the CLI is a dev dependency. `db push` applies the migrations that are newer
than the last one in the project's history, in order, so read the dry run before the real one. It stops
when an older file was never applied, or when the history has a version this folder does not. Do not answer
that with `--include-all`, which applies all the older files too. To apply one migration alone, push with
`--workdir` from a separate folder whose `supabase/migrations` holds the applied files, named as in the
project's history, and the new one.

```sh
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase migration list --remote
npx supabase db push --remote --dry-run
npx supabase db push --remote
```

If the dry run lists a migration whose tables already exist (applied by hand in the SQL editor), mark it as
applied instead of running it again, then repeat the dry run:

```sh
npx supabase migration repair --remote --status applied <version>
```

To check: `select policyname from pg_policies where schemaname = 'realtime' and policyname like 'agent_relay_%';`
returns two rows.

`scripts/drop_all.sql` is the way back: it drops every `storage_*` and `agent_*` table, `accounts`, `usage`, `purchases` and
`profiles` in the `public` schema, with their functions and all their data. It leaves the two `agent_relay_*`
policies in place. Nothing runs it automatically.

## Backend Secrets

The functions read these variables from the Edge Function environment:

| Variable                                     | Purpose                                                                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `SUPABASE_URL`                               | Project API URL                                                                                                           |
| `SUPABASE_SECRET_KEYS`                       | Server-only keys; the one named `default` checks the caller's user JWT and reads and writes the tables                    |
| `SUPABASE_SERVICE_ROLE_KEY`                  | The older server-only key, used when the project has no `SUPABASE_SECRET_KEYS`                                            |
| `OPENROUTER_API_KEY`, `OPENAI_API_KEY`       | Server-only keys `kucedr-ai` forwards calls with: chat to OpenRouter, everything else to OpenAI                           |
| `STRIPE_SECRET_KEY`                          | Server-only key `credits` creates the payment page with and `stripe-webhook` reads payments with                          |
| `STRIPE_WEBHOOK_SECRET`                      | Signing secret of the Stripe webhook endpoint                                                                             |
| `STORAGE_PROVIDER_ENCRYPTION_KEY`            | Base64-encoded 32-byte AES-GCM key used to encrypt saved provider credentials on the server                               |
| `S3_BUCKET`, `S3_REGION`, `S3_PREFIX`        | Legacy environment-backed versions with no provider ID; keep their original values while those versions remain accessible |
| `S3_ENDPOINT`, `S3_FORCE_PATH_STYLE`         | Legacy endpoint and path-style settings, if used                                                                          |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Legacy server-only S3 credentials, if legacy versions exist                                                               |
| `S3_PROVIDER_ID`                             | ID of the saved provider that may finish a legacy upload reserved without a provider ID                                   |

Generate a fresh backend encryption key with `openssl rand -base64 32` and set it through the
Supabase Dashboard's Edge Function Secrets or `supabase secrets set --env-file <ignored-file>`.
Keep the key outside Git, desktop builds, and `~/.kucedr/storage/config.json`. Back up the key
securely: losing it makes registered provider credentials unreadable. Rotate it only with a
coordinated re-encryption or provider re-registration procedure.

## Credits

Credits are Kucedr tokens a user buys. They are spent only after the monthly allowance and do not
expire. The packs and their prices, VAT included, are in `functions/credits/packs.ts`; deploy
`credits` again after a change.

1. The app asks `credits` for the packs and the account's purchases, then for a payment page for one
   pack. The function creates a Stripe Checkout Session with the account and the number of credits on
   it, and the app opens the page in the system browser.
2. Stripe sends the payment to `stripe-webhook`. The function checks the signature and writes the
   purchase. Nothing else grants credits: not the app, and not the page the browser returns to.
3. The browser returns through `stripe-webhook`, which answers a `GET` with a redirect to
   `kucedr://credits`. The app then opens Settings → Account and reads the balance.

For every event the function reads the refunds and disputes of the payment from Stripe again, so
repeated, late and unordered events give the same result. A refund takes back its share of the
credits, an open or lost dispute takes back all of them, and a failed refund or a won dispute returns
them. Credits taken back after they were spent are deducted from the next purchase.

Each call first reserves up to 200,000 tokens and is refused when nothing is left to reserve. When its
reply ends, `record_usage` replaces the reservation with the real cost and splits it between the monthly
allowance and the credits. Both steps hold the account's row, so parallel calls cannot spend the same
credits twice. A call can cost more than it reserved, at most $0.78 with the chat models of
2026-12-30, and what goes past the balance is not charged. If the function is stopped before a reply
ends, for example at the time limit of the Supabase plan, the reservation ends with the account's first
call after 10 minutes, and at most 30,000 tokens of it stay as the charge. Only this version of
`kucedr-ai` ends them, so after going back to an older one, run this once in the SQL editor:

```sql
select public.record_usage(owner_id, kind, model, least(credits, 30000), cost_micros, id)
from public.usage where held;
```

### Set up Stripe

1. In Stripe, create a secret key with only these permissions: Checkout Sessions write; PaymentIntents,
   Charges and Refunds, and Disputes read. Start in a sandbox.
2. Add a webhook endpoint for `https://<project-ref>.supabase.co/functions/v1/stripe-webhook` with the
   **Snapshot** payload format, API version `2026-12-16.endive`, and these events:
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `refund.created`,
   `refund.updated`, `refund.failed`, `charge.dispute.created`, `charge.dispute.funds_withdrawn`,
   `charge.dispute.funds_reinstated` and `charge.dispute.closed`.
3. Apply the migration as in [Applying the migrations](#applying-the-migrations), save `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` as Edge Function secrets,
   and deploy the functions in this order. `stripe-webhook` runs without JWT verification because Stripe
   and the browser send no account token; the signature protects it.

   ```sh
   npx supabase functions deploy stripe-webhook --no-verify-jwt
   npx supabase functions deploy credits
   npx supabase functions deploy kucedr-ai
   ```

4. Check the way back to the app: this prints `303` and `kucedr://credits`.

   ```sh
   curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' https://<project-ref>.supabase.co/functions/v1/stripe-webhook
   ```

5. Buy a pack with the test card `4242 4242 4242 4242`, then refund it in the Stripe Dashboard.

Until `STRIPE_SECRET_KEY` is set, `credits` offers no packs and the app shows nothing to buy. While a
sandbox key is set on the hosted project, any account can get real tokens with a test card, so replace
it soon with the live key and the signing secret of a live endpoint, and delete the rows that tests left
in `purchases`.

Stripe Tax is off. The prices are marked as VAT included and the packs carry a tax code, so
`automatic_tax: { enabled: true }` in `functions/credits/index.ts` turns it on once the Stripe account
has its tax registrations.

## Provider Registration

Before it transfers anything, each sync run sends the saved S3-compatible provider to the
authenticated `storage-provider` function, which registers its bucket, region, endpoint, path-style
setting, prefix, and credentials, or updates the credentials. The backend encrypts the access-key
fields with `STORAGE_PROVIDER_ENCRYPTION_KEY`
and stores them in `storage_provider_connections`; authenticated clients cannot read or write
that table directly. The same provider ID may rotate credentials, while its bucket, region,
endpoint, path style, and prefix remain fixed. The prefix defaults to empty for providers that
do not use one; a nonempty prefix may contain safe nested path segments. A different target
needs a new provider ID.
Each upload reservation records its provider ID, and published versions retain it so later
provider changes do not redirect historical downloads. Existing versions whose provider ID is
null continue to use their original global S3 environment settings.
To switch to another saved provider, publish all pending local versions first. Existing
published versions keep their original provider references and remain available while that
provider's credentials and bucket remain accessible.

## Object Access and Publication

Each provider's IAM principal needs `s3:PutObject` and `s3:GetObject` only for its bucket/prefix. Deny public access and normal overwrites. Upload URLs sign `If-None-Match: *`; clients must send the returned headers exactly. Publication verifies the full SHA-256 and size by reading the object back, without relying on optional S3 checksum-header support. Configure S3 CORS for the application's upload origin if a browser-based caller is used. Enable S3 Versioning as an additional recovery layer.

The `storage-upload` function reserves `{providerId, workspaceId, operationId, versionId, sha256, sizeBytes}` for one account/workspace and returns a ten-minute conditional PUT URL. Each object must be at most 50 MiB (52,428,800 bytes). `storage-publish` reads the entire object back, verifies its size and SHA-256, and then calls the transactional `storage_publish_version` RPC. A rename reuses a parent's verified content reference; a tombstone has no object. `storage-download` grants a ten-minute GET URL only for a published version owned by the caller. All functions derive owner identity from the Supabase user JWT. Clients receive short-lived object URLs, never server-side keys.

## Change Tracking

`storage_changes.sequence` is allocated while locking the workspace row inside the publication transaction. Query changes by `workspace_id` and `sequence > last_seen`, ordered by sequence, and persist the cursor only after locally applying each result. Realtime can prompt this query but cannot replace it. `storage_heads` exposes concurrent versions; `storage_list_path_conflicts(workspace_id)` exposes current path collisions across file identities.

## Recovery and Verification

For coordinated disaster recovery, restore S3 content and Supabase metadata to mutually consistent points. Check every restored version's object key, size, and SHA-256 before resuming publication. Keep orphaned uploaded objects until their operation status and any recovered metadata have been reconciled. Never restore metadata that points to missing content without marking those versions unavailable for repair.

Run tenant-isolation, duplicate-operation, conflict, and object-integrity integration tests against the target project before release.

## Enable Desktop Sync

The app has no **Version history sync** switch yet, so these steps cannot be followed in the
current build. As designed: in Settings, select an existing saved S3 provider and folders, sign in,
then enable **Version history sync**. Kucedr stores only the provider ID and nonsecret target settings in
`~/.kucedr/storage/config.json`. Its saved desktop S3 credentials are sent to the authenticated
registration function for encrypted server storage. Keep the older backup mode available until
the new backend is deployed and tested. Newly selected folders get workspace IDs in `config.json`;
copy the corresponding ID when pairing the same workspace on another device.
