# Account and Cloud Architecture

Kucedr separates account services from folder backup. Accounts use a build-configured backend;
folder backup runs a STORAGE script (such as `backup-s3`) selected in Settings → Cloud; see [Backup](BACKUP.md). Backup users
configure the bucket, region, optional endpoint, access key, and secret key themselves.

AI model, search, database, and storage providers are user-configured services.
The infrastructure behind a Kucedr account is configured by the application distributor.

## Boundaries

The main process owns infrastructure SDKs and persistent credential stores. Typed IPC connects
the renderer to application services; trusted settings views can edit provider credentials.

| Capability                     | Application service | Port                 | Current adapter             |
| ------------------------------ | ------------------- | -------------------- | --------------------------- |
| Account lifecycle and profile  | `cloud/service.ts`  | `AccountProvider`    | `cloud/supabase/auth.ts`    |
| Conversation records and files | `cloud/data.ts`     | `CloudRepository`    | `cloud/supabase/records.ts` |
| Folder backup                  | `backup/*`          | STORAGE script       | `backup-s3`             |

`bootstrap.ts` is the composition root. It creates the Supabase client for account and cloud
record services. Folder transfers resolve the selected storage provider and create an S3 client
for each transfer through `backup/fork.ts`.

Version history sync is designed in [Cloud file synchronization design](STORAGE_SYNC.md) and its
code exists in `src/main/storage/cloud`, but it is not wired into the app yet: nothing outside its
tests calls it (checked 2026-11-28). As designed, it uses the same saved S3 provider selection for public bucket settings, the account's Supabase
SDK client for metadata, and trusted Edge Functions for narrow S3 upload/download grants.

## Security and lifecycle rules

- Only `signedIn` grants a user ID or access token. Loading, signed-out, confirmation, recovery,
  and unconfigured states cannot read account profiles or cloud records. Folder backups use
  separate storage credentials and do not require account sign-in.
- Public auth state never contains access or refresh tokens. Provider error identifiers are mapped
  to stable `AuthError` or `CloudError` messages before crossing IPC.
- Sessions are encrypted when operating-system secure storage is available and otherwise remain
  in memory. Provider API keys are stored as
  entered in local provider settings and are not synchronized through the account service.
- The first fully signed-in account is bound to the local Kucedr profile. A different account is
  rejected to prevent accidental cross-account access.
- Scheduled backups require a selected provider, selected folders or **Include workspaces**, and an
  enabled schedule.
  Shutdown waits for active storage work before tearing down cloud and account services.

## Folder backup semantics

Storage backup is an incremental upload plus an explicit restore, not bidirectional file-system
synchronization. Backup overwrites matching remote objects and retains other remote objects.
Restore atomically replaces matching local files and retains other local files.

Once Version history sync is wired in (not yet, see above), the manual backup action would instead snapshot edits to
`~/.kucedr/storage/blobs/`, queues them in SQLite, publishes immutable S3 content with Supabase
version ancestry, and catches up from the change feed. The fetch action verifies remote versions
and creates only missing working files; it does not overwrite existing local work. The legacy
backup objects and settings are retained separately.

Kucedr rejects filesystem roots, symbolic-link crossings, sensitive settings/provider folders,
and files larger than 50 MiB. Traversal and transfer are sequential to keep memory and open-file
usage bounded. Operation revisions prevent delayed snapshots from overwriting newer UI status.

## Credential storage

Model, database, and search keys are encrypted with Electron `safeStorage` in
`~/.kucedr/providers/settings.json`, and saving a new key requires secure device storage. Keys
saved as entered by earlier versions are encrypted the first time they are read; without secure
device storage they keep working and stay as entered.
They are not automatically synchronized by the account service. Storage secret keys use Electron
`safeStorage`, and saving them requires secure device storage. Account sessions also use
`safeStorage`; without secure encryption, sessions remain in memory. The current implementation
does not provide the previously described passphrase-based key-sync workflow.

Backup object prefixes are `kucedr/v1/<built-in-folder>/` or a hash-based custom-folder prefix.
They are not account user-ID prefixes. Use bucket policies and credentials appropriate for the
selected backup destination.

## Replacing an adapter

1. Implement the relevant port without changing renderer or shared API types.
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
