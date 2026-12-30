# Backup

Folder backup to S3-compatible storage. A backup **service** is a plugin script of type
`STORAGE`. The built-in one is `resources/plugins/bootstrap/scripts/backup-s3`.

- **Settings → Scripts → <script>**: the script's detail page holds the storage connection
  (name, bucket, region, endpoint, access key, secret key, optional passphrase, path-style
  addressing). It saves an S3 provider with `window.storage.saveProvider` (`storage/providers/*`)
  in `~/.kucedr/providers/settings.json`, with the secret key encrypted by `safeStorage`, and
  stores its ID as `providerId` in the backup settings.
- **Settings → Cloud**: select the STORAGE script (`serviceId`), choose folders, and set the
  schedule: an interval from 15 minutes to 7 days, or a cron expression. **Configure** opens the
  selected script's detail page. **Include workspaces** adds the folder of every workspace other
  than Personal. **Maximum file size** and **Exclude patterns** leave files out. A running backup
  has a Stop button; a stopped backup continues from where it was at the next run.

Scheduled backups run while Kucedr is open.

## Main process: `src/main/backup/`

| File | Responsibility |
|---|---|
| `store.ts` | Settings in `~/.kucedr/storage/settings.json`: `serviceId`, `providerId`, `paths`, `includeWorkspaces`, `maxFileMb`, `excludePatterns`, `syncEnabled`, `syncCronExpression`. Saving rejects an unknown script or provider. |
| `normalize.ts` | Settings validation; rejects an invalid cron expression, an invalid pattern, and more than 100 patterns. |
| `usable.ts` | What is left of a settings file that fails that check: each value that is valid by itself, the default for the others. `store.ts` reads it so, without a schedule, until the settings are saved again; the file stays as it is. |
| `paths.ts` | The folders of a run: the selected ones, plus the workspace folders that exist when **Include workspaces** is on. |
| `schedule.ts` | `node-cron` task (`noOverlap`); rescheduled after every save; `nextStorageSync()` for the UI. A time that passes while the computer sleeps or the app is busy starts one backup a minute later, once the network is back. A time with no folder to back up is skipped. |
| `run.ts` | One scheduled backup and its logging (`Auto sync started`, then the uploaded and unchanged counts, or an error line with the reason when the run or any file failed). A schedule runs only with a script, a provider, folders or **Include workspaces**, and `syncEnabled`. |
| `operations.ts` | `StorageOperations`: one running operation, status revisions, stop, wait/settle (quit waits for a running restore, not a backup). |
| `failure.ts` | Keeps the status of the last failed or partial backup in `storage/backup-status.json`, so the Cloud page still shows it after a restart. The next complete backup clears it. |
| `fork.ts` | Runs the selected STORAGE script in a utility process with the saved provider, folders, limits and protected root (the script's `inputSchema`), with the command environment. |
| `assign.ts`, `owners.ts` | Give each folder its place in the bucket and keep it in `storage/roots.json`. |
| `legacy.ts`, `shared.ts`, `adopt.ts` | The folders that keep a bare name, and the user's choice to let one delete; see [Where each folder is stored](#where-each-folder-is-stored). |
| `hold.ts` | Keeps restored `plugins`, `mcp` and `skills` out of the live folders, because they can run code: the script writes them to `storage/restore-hold/held`, and a dialog asks whether to use them. For a script that writes into the live folders, the old ones are swapped back after the restore. A `ready` marker lists the folders that existed. |
| `settle.ts`, `recover.ts` | Finish that swap. At startup, before plugins load, a restore that stopped halfway gets the old folders back, or the restored ones when the user had already chosen them. |
| `sweep.ts` | At startup of the installed app, removes upload files a crash left in the temp folder. |

`same.ts`, `flush.ts`, `sync.ts`, `valid.ts` and `restore_hold.ts` are small helpers of these.
Version-history sync (`storage/cloud/*`) would use the same `providerId`, but nothing starts it; see
[Storage sync](STORAGE_SYNC.md).

## IPC (`window.storage`, trusted renderers only)

`listProviders` / `saveProvider` / `removeProvider`, `getSettings` / `saveSettings`,
`getNextRun`, `pickFolders`, `syncFolders`, `sharedRoots` / `adoptRoot`, `backup`, `stop`,
`restore`, `getOperationStatus`, and `onOperationStatusChanged`. The Cloud page lists services with
`window.scripts.list()`, filtered to `type === 'STORAGE'`. Settings and the selected provider cannot
change while an operation runs. Removing the selected provider also turns the schedule off.

## Data flow

```
Scripts → backup-s3 ──saveProvider──▶ storage/providers (encrypted)   settings.providerId
Settings → Cloud ──saveSettings──▶ backup/store (serviceId, paths, cron) ──▶ backup/schedule
Backup / Restore / schedule ──▶ backup/operations ──▶ backup/fork ──▶ selected STORAGE script ──▶ S3
```

## Encryption

The storage form has an optional **Backup passphrase**. It is saved next to the S3 provider and
sealed with `safeStorage` like the secret key (`encryptedPassphrase`); the renderer only sees
`hasPassphrase`, and saving with the field empty keeps the saved passphrase. It must be at least
8 characters and is typed twice. **Remove the saved passphrase** clears it. A lost passphrase makes the
encrypted backups unrecoverable. While no passphrase is saved, both pages warn that the files are readable
in the bucket and that files encrypted by Kucedr can only be restored on this device. When the system keystore no longer opens the saved
keys of a connection, it is still listed and asks for its secret key again; other connections are not
affected.

With a passphrase, `backup-s3` encrypts every file into its staging file before upload, so no
plaintext copy is written to the temp folder. Each object is:

```
"\0kbackup" (8) ‖ salt (16) ‖ IV (12) ‖ AES-256-GCM ciphertext ‖ tag (16)
```

The object key is the additional authenticated data, so an object cannot be moved to another
key. The key is `scrypt(passphrase, salt, 32, N 2^17, r 8, p 1)`, with one random salt per run. Files sealed by the encrypted data folder (`"\0kvault1"`) are opened with the
vault key (sent by `fork.ts` only for a backup with a passphrase, and only to the bundled script) and their plaintext is
encrypted, so the backup restores on another device; without the vault key they are encrypted as
they are. Append-only files sealed line by line (`run.jsonl`, Coder transcripts: lines starting
`v1:`; any `.jsonl` file is checked) have each sealed line opened the same way, and plain lines are
kept (`unvault.mjs`, since 2026-11-28). A line that does not open, such as a user's own text that
starts with `v1:`, is kept byte for byte. Without a passphrase, files upload unchanged, as before.

Restore decrypts objects that start with `"\0kbackup"` into a second temp file next to the target
and renames it only after the tag verifies. A wrong passphrase stops the whole restore, and so does a
missing one when the oldest and the newest object of every folder are encrypted (`unencrypted.mjs`).
When one of them is not, the bucket mixes both: the encrypted objects are reported as failed and the
others are restored.
When the passphrase opened another object or one of the markers below, an object it does not open was
left from an earlier passphrase or was changed: it is reported as failed and the restore goes on.
With a passphrase set, an object that is not encrypted is reported as failed too and not restored,
since anyone who can write to the bucket could have put it there. To restore an older unencrypted
backup, remove the passphrase first. After a restore, `fork.ts` seals restored plaintext again
(`sealRestored()`) when the encrypted data folder is on, tries again at the next start if that fails,
and rewrites the prompts of the scheduled tasks to match.

On macOS and Linux each object keeps the file's permissions (`mode` metadata), and a restore sets
them again, but never lets the group or others write, since anyone who can write to the bucket can
change them. An object without them takes those of the file it replaces, or is readable only by its
owner.

Not hidden: object keys still show folder and file names, and object sizes show file sizes
(plus 52 bytes).

## A mirror, without history

A file removed from a folder is removed from its backup at the next complete run, and so is a file
that has grown past **Maximum file size** or that matches one of the **Exclude patterns**. Nothing is
deleted for a folder:

- when one of its files or subfolders could not be read or uploaded in that run. The other files are
  still backed up, and a subfolder that an exclude pattern matches with `/` at its end is passed over;
- when it turns up empty while its backup still holds files. The run then reports a failure,
  since an unmounted or emptied folder would otherwise wipe the only copy;
- when it was taken off the list, or its workspace was deleted. Its files stay in the bucket until you
  delete them there;
- when it keeps a bare name that another folder may share, see
  [Where each folder is stored](#where-each-folder-is-stored).

A restore writes the stored files into the selected folders, replaces files of the same name and
keeps the others.

## What is left out

The script (`protected.mjs`, `walk.mjs`) never reads or writes these inside Kucedr's data folder:

- `settings`, `providers`, `storage`, `credentials`, `agents`, `logs`, `terminal`, `browser` and
  `agent-browser`; a restore skips older objects under `logs` and `terminal`;
- the `browser` folder of each workspace;
- `mcp/settings.json`, `mcp/tools.json` and `plugins/settings.json`, which hold connectors, keys and
  sign-ins sealed for this computer; on a new computer restored plugins are off until they are switched
  on, and connectors are added again;
- everything in `coder` except Kucedr's own `sessions`, `workspaces` and `projects.json`, since the
  homes of the coding agents hold sign-ins and `coder/settings.json` says what they may do without asking;
- the files of each app except its `data` folder.

Symbolic links and `.kucedr-recovery` folders are skipped everywhere.

## How many folders

A user may select up to 32 folders (`STORAGE_MAX_FOLDERS`); the Cloud page says so when a selection
would pass it and saves nothing. A folder counts once however it is spelled: paths are made real
first, then duplicates are dropped, then the limit is checked (`storage/storage_paths.ts`). The
workspace folders added by **Include workspaces** do not count towards the limit, and every one of
them is backed up. Every folder is still checked before anything is transferred: a filesystem root,
or a folder of Kucedr's own that holds keys, sign-ins or logs, stops the run.

## Where each folder is stored

Each backed-up folder has a place of its own in the bucket: its name, `~` and eight random hex
digits, such as `Documents~1a2b3c4d/` (`backup/assign.ts`, kept by absolute path in
`storage/roots.json`; since 2026-12-17). Two folders with the same name, on this computer or on
another one that uses the same bucket, therefore never upload over each other, and a run deletes
only inside the folder's own place. Before that the place was the bare folder name, so a second
folder called `Documents` deleted the first one's files from the backup.

Folders that were already backed up keep their bare name, so nothing is uploaded again
(`backup/legacy.ts`, once at the first start). Another folder or computer may store under that name
too, so nothing is deleted there: files removed from such a folder stay in the backup until the
user chooses **Allow deleting** for it in Settings › Cloud, after a warning (`backup/adopt.ts`).
The script deletes only for a folder sent with `prune: true`.

A restore reads the folder's own place. When that holds nothing, as on a new computer or after a
reinstall, it restores from the one other place stored under the folder's name (`Documents/` or
`Documents~<id>/`). With several such places nothing is restored and the error names them; there
is no way yet to choose one in the app. When the folder's own place holds files and the bucket also
has another one under its name, the Cloud page says so after the restore. A restore also covers the
workspaces of **Include workspaces** whose folder is gone, and creates that folder again.

## Unchanged files

A backup lists each folder's prefix first and uploads only the files that are new or changed: a
file is unchanged when its stored object has the expected size (the file size, plus 52 bytes when
encrypted) and is not older than the file's modification and status change times. A run that is
stopped, for example by quitting the app, continues from there on the next run. A file that changes
while it uploads is uploaded again, at most three times. With a passphrase and the vault key, files
sealed whole by the encrypted data folder are opened before upload, so their object is expected to be
36 bytes smaller. Files sealed line by line do not match in size and are uploaded every time.

With a passphrase, `since.mjs` keeps a sealed empty object for each folder at the bucket root, named
`.kucedr-backup~` and the folder's place, such as `.kucedr-backup~Documents~1a2b3c4d`. When the
passphrase does not open it, the object is written again and every object of the folder stored before
it is uploaded again. Computers with different passphrases can so share one bucket. A folder without
such an object uses the older `.kucedr-backup` of the whole bucket while the passphrase opens it.

## Verification

```sh
npm run typecheck:app
npx jest --selectProjects main tests/unit/main/storage tests/unit/main/backup \
  tests/unit/main/ipc/storage.test.ts tests/unit/main/preload/storage.test.ts \
  tests/unit/main/cloud/storage-sync-schedule.test.ts
```

`tests/unit/main/storage/roundtrip.test.ts` and `owners.test.ts` run the script's backup and restore
against a local S3 endpoint (`tests/mocks/s3.ts`) and compare the restored files with the originals.

Checked 2026-11-28 by running the script's `push` and `pull` against a minimal local S3 server:
every stored object starts with `"\0kbackup"`, holds no plaintext and is 52 bytes longer than its
file; a restore with the passphrase gives identical files; without it, with a wrong one, or after
one byte of an object is changed, the restore stops with a clear message and leaves no file; a
whole-sealed and a line-sealed vault file restore as plaintext when the vault key is sent.

Manually: save a bucket on the Backup S3 script page, select **Backup S3** under
Settings → Cloud, add a folder, and press **Backup**. Set the custom cron `*/1 * * * *` and check that
"Next backup" appears; an invalid expression shows an inline error and keeps the previous
schedule.
