# Account and Cloud Architecture

Kucedr separates account services from folder backup. Accounts use a build-configured backend;
folder backup runs a STORAGE script (such as `backup-s3`) selected in Settings → Cloud; see [Backup](BACKUP.md). Backup users
configure the bucket, region, optional endpoint, access key, and secret key themselves.

AI model, search, database, and storage providers are user-configured services. The built-in Kucedr
provider is the exception: its models run with the account instead of an API key.
The infrastructure behind a Kucedr account is configured by the application distributor.

## Boundaries

The main process owns infrastructure SDKs and persistent credential stores. Typed IPC connects
the renderer to application services; trusted settings views can edit provider credentials.

| Capability                     | Application service    | Port              | Current adapter             |
| ------------------------------ | ---------------------- | ----------------- | --------------------------- |
| Account lifecycle              | `cloud/service.ts`     | `AccountProvider` | `cloud/supabase/auth.ts`    |
| Account usage                  | `ipc/auth.ts`          | None              | `cloud/supabase/usage.ts`   |
| Credits                        | `ipc/auth.ts`          | None              | `cloud/supabase/credits.ts` |
| Conversation records and files | `cloud/data.ts`        | `CloudRepository` | `cloud/supabase/records.ts` |
| Bot network                    | `messaging/service.ts` | `Relay`           | `messaging/relay.ts`        |
| Folder backup                  | `backup/*`             | STORAGE script    | `backup-s3`                 |

`bootstrap.ts` is the composition root. It creates the Supabase client that the account, usage,
record and bot network adapters share. Folder transfers resolve the saved storage provider and run
the selected script in a utility process through `backup/fork.ts`; the script creates its own S3
client.

No page uses the conversation records yet: the preload API `window.cloud` offers them, but chats
stay on the device.

Version history sync is designed in [Cloud file synchronization design](STORAGE_SYNC.md) and its
code exists in `src/main/storage/cloud`, but it is not wired into the app yet: nothing outside its
tests calls it. As designed, it uses the same saved S3 provider selection for public bucket settings, the account's Supabase
SDK client for metadata, and trusted Edge Functions for narrow S3 upload/download grants.

## Security and lifecycle rules

- Only `signedIn` grants a user ID or access token. Loading, signed-out, confirmation, recovery,
  and unconfigured states cannot read cloud records or the account's usage. Folder backups use
  separate storage credentials and do not require account sign-in.
- Public auth state never contains access or refresh tokens. Provider error identifiers are mapped
  to stable `AuthError` or `CloudError` messages before crossing IPC.
- The access token is also the key of the Kucedr provider's models (`cloud/token.ts`).
- Sessions are encrypted when operating-system secure storage is available and otherwise remain
  in memory. Provider API keys are encrypted in local settings and are not synchronized through
  the account service.
- The signed-in account is bound to the local Kucedr profile. A restored or refreshed session of a
  different account is rejected and signed out, to prevent accidental cross-account access. Signing
  in or signing up with a different account moves the binding to it; signing out clears it.
- Scheduled backups require a selected script, a saved provider, folders to back up, and an enabled
  schedule. Shutdown waits for a running restore, but not for a backup, before tearing down cloud
  and account services.

## Folder backup semantics

Storage backup is an incremental upload plus an explicit restore, not bidirectional file-system
synchronization. Backup overwrites matching remote objects and removes those of files that are gone
from the folder. Restore atomically replaces matching local files and retains other local files.
[Backup](BACKUP.md#a-mirror-without-history) lists when nothing is removed.

Once Version history sync is wired in (not yet, see above), the manual backup action would instead snapshot edits to
`~/.kucedr/storage/blobs/`, queue them in SQLite, publish immutable S3 content with Supabase
version ancestry, and catch up from the change feed. The fetch action would verify remote versions
and create only missing working files, without overwriting existing local work. The legacy
backup objects and settings would be retained separately.

Kucedr rejects filesystem roots and its own folders that hold keys, sign-ins or logs, and skips
symbolic links. A maximum file size and exclude patterns are optional settings. Traversal and
transfer are sequential to keep memory and open-file usage bounded. Operation revisions prevent
delayed snapshots from overwriting newer UI status.

## Credential storage

Model keys are encrypted with Electron `safeStorage` in `~/.kucedr/providers/settings.json`. Keys
that earlier versions saved there as entered are encrypted the first time they are read; without
secure device storage they keep working and stay as entered. Keys entered on a plugin's page, search
keys included, are encrypted in `~/.kucedr/plugins/settings.json`, and the key of a vector database
script in `~/.kucedr/providers/vector.json`. Saving a new key requires secure device storage; see
[Credentials](PROVIDERS.md#credentials).
Keys are not automatically synchronized by the account service. Storage secret keys use Electron
`safeStorage`, and saving them requires secure device storage. Account sessions also use
`safeStorage`; without secure encryption, sessions remain in memory.

Each backed-up folder has its own prefix in the bucket, `<name>~<8 hex digits>/`, or its bare name
when an earlier version backed it up first; see [Backup](BACKUP.md#where-each-folder-is-stored).
Prefixes are not account user-ID prefixes. Use bucket policies and credentials appropriate for the
selected backup destination.

## Replacing an adapter

1. Implement the relevant port without changing renderer or shared API types. Account usage has no
   port; change its call in `ipc/auth.ts`.
2. Construct the adapter in `bootstrap.ts` and inject it into the existing application service.
3. Map infrastructure errors to provider-neutral public errors.
4. Run the port/service contract tests and add adapter-specific tests for rollback and event
   behavior.
5. Keep infrastructure configuration in the build/runtime environment, never in user settings.

The current infrastructure-specific setup is documented in [Supabase Adapter](SUPABASE.md).

## Verification

```sh
npm run typecheck:app
npm run test:main -- --runInBand
npm run test:renderer -- --runInBand
```
