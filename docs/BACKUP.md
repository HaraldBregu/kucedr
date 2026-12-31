# Backup

Backup copies folders of the computer to the user's own Amazon S3 or S3-compatible bucket, by
hand or on a schedule, and restores them from there. It needs no Kucedr account and sends nothing
to Kucedr's servers. The user meets it on two pages: **Settings › Cloud** (`/settings/cloud`),
where folders, filters and the schedule are chosen, and the page of the backup script under
**Settings › Scripts**, where the bucket and its keys are saved.

The work is done by a plugin script of type `STORAGE`. The one that comes with the app is
**Backup S3** (`resources/plugins/bootstrap/scripts/backup-s3`); another plugin can bring its own.

## What you get

- Up to 32 chosen folders, plus the folder of every workspace with one switch.
- A backup that uploads only new and changed files, and removes from the bucket what was removed
  from the folder.
- A maximum file size and exclude patterns to keep files out.
- An optional passphrase that encrypts every file on the computer before it is uploaded.
- A schedule from every 15 minutes to every 7 days, or a cron expression.
- A restore that writes the stored files back and keeps local files it does not know.
- Fixed rules that keep keys, sign-ins, logs and browser data out of every backup.

## Set it up

1. Open **Settings › Cloud**. Under **Storage service** choose **Backup S3** and press
   **Configure**. This opens the script's page, `/settings/scripts/backup-s3`.
2. Fill in the form under **Configuration** and save it. Saving also selects the connection for
   the backup.
3. Back on **Settings › Cloud**, press the plus button of **Folders** (**Add folders**) and pick
   the folders. The dialog opens in the app data folder and takes several folders at once.
4. Press **Backup**. The page shows "Backup is running in the background…" and then the result.

Each change on **Settings › Cloud** is saved at once. **Backup**, **Restore** and the schedule stay
disabled until a service and a connection are chosen.

## The storage connection

The form on the script's page is titled **Add provider**, or **Edit storage** once a connection is
saved: "Connect an Amazon S3 or S3-compatible bucket."

| Field                           | Rule                                                                                                                                                                                                                           |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Name**                        | Required, at most 200 characters                                                                                                                                                                                               |
| **Bucket**                      | Required, at most 255 characters, a bare bucket name without a path                                                                                                                                                            |
| **Region**                      | Required, at most 128 characters; the form starts with `us-east-1`                                                                                                                                                             |
| **Endpoint URL**                | Optional for Amazon S3. For other services, the service endpoint without the bucket name: `http` or `https`, at most 2048 characters, no user name, query or fragment. A last path segment equal to the bucket name is cut off |
| **Access key ID**               | Required, at most 1024 characters                                                                                                                                                                                              |
| **Secret access key**           | Required the first time, at most 16,384 characters. Left blank later, the saved key is kept                                                                                                                                    |
| **Backup passphrase**           | Optional, 8 to 1024 characters, typed twice; see [Encryption](#encryption)                                                                                                                                                     |
| **Remove the saved passphrase** | Shown when a passphrase is saved                                                                                                                                                                                               |
| **Use path-style addressing**   | For services that need the bucket in the path                                                                                                                                                                                  |

The connection is kept in `providers/settings.json` in the app data folder. The secret access key
and the passphrase are encrypted with Electron `safeStorage`, which uses the keychain of the
operating system; the page only ever receives a short hint of the key and whether a passphrase is
saved. Without secure storage a connection cannot be saved or opened: "Secure operating-system
storage is unavailable. Storage credentials cannot be saved or opened." When the keychain no longer
opens the saved keys of a connection, the connection is still listed and asks for its secret key
again.

The script that is chosen as **Storage service** receives the connection with its keys and the
passphrase for each run. Choose a script from another plugin only if you trust that plugin.

## Settings › Cloud

| Control                           | What it does                                                                                                                                                      |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Folders**                       | The chosen folders, each a row **Selected folder** with **Remove folder**. Removing a folder here never deletes its backup                                        |
| **Backups under a shared name**   | Shown only for folders backed up by older versions; see [Where each folder is stored](#where-each-folder-is-stored)                                               |
| **Include workspaces**            | Also backs up the folder of every workspace other than Personal, its excluded folders too, and of workspaces added later. The folders are listed under the switch |
| **Maximum file size (MB)**        | Larger files are skipped. Empty or 0 means no limit                                                                                                               |
| **Exclude patterns**              | One regular expression per line, matched against each file's path inside its folder, for example `(^                                                              | /)node_modules/`or`\.mp4$` |
| **Backup**, **Stop**, **Restore** | Start a backup, stop the running backup, open the restore dialog                                                                                                  |
| **Automatic backups**             | **Backup interval**, **Cron expression** for a custom schedule, and **Next backup**                                                                               |
| **Storage service**               | The `STORAGE` script that runs backups, with **Configure**. Once a connection is chosen the row shows its name and bucket                                         |

While the chosen connection has no passphrase the page warns: "Without a backup passphrase, files
are stored readable for anyone who can open the bucket, and files encrypted by Kucedr can only be
restored with this device’s keychain. Save a backup passphrase in the storage configuration
before uploading."

The folder of a workspace holds its files only. Personal's files are in the app data folder
(`~/.kucedr/workspace`), and the chats, memory and Library of every workspace are in the app data
folder too. To back them up, add the whole app data folder, or `~/.kucedr/workspace` for Personal's
files alone.

## What is backed up and what never is

### Which folders can be chosen

- At most 32 folders. A folder counts once however its path is spelled. The folders added by
  **Include workspaces** do not count: "Select at most 32 folders. Workspace folders added by the
  switch below do not count."
- A folder must be an absolute path and must not be the root of a disk.
- Two chosen folders may not end up at the same place in the bucket.
- A folder of Kucedr's own that holds keys, sign-ins or logs is refused: "Sensitive application
  data cannot be included in cloud backup." These are, in the app data folder, `providers`, `mcp`,
  `credentials`, `settings`, `logs`, `terminal`, `agents`, `browser`, `agent-browser`, `storage`,
  the file `plugins/settings.json`, and everything in `coder` except `sessions`, `workspaces`,
  `projects.json` and `settings.json`.

Every folder is checked again before each run; one that fails stops the run.

### What is left out inside a chosen folder

The whole app data folder can be chosen. The script then never reads or writes these parts of it,
in a backup and in a restore alike:

- `settings`, `providers`, `storage`, `credentials`, `agents`, `logs`, `terminal`, `browser` and
  `agent-browser`;
- `workspaces/<id>/browser`;
- `mcp/settings.json`, `mcp/tools.json` and `plugins/settings.json`, with the copies the app keeps
  beside them;
- everything in `coder` except `sessions`, `workspaces` and `projects.json`, because the home
  folders of the coding agents hold their sign-ins;
- everything under `apps/<id>` except its `data` folder, and `apps/debug.json`.

Symbolic links and anything named `.kucedr-recovery` are skipped everywhere, in any folder. The
other rules cover the app data folder only: a chosen folder that holds the sign-ins of other
programs is backed up with them.

So a backup of the app data folder carries the chats, memory, the Library, the knowledge index,
skills, plugins, the files of added MCP servers (not their settings) and the data of apps. It does not carry provider keys, the
account session, the storage connection, the settings or the browser data. After a restore on
another computer these are entered again.

### Files left out by the filters

A file larger than **Maximum file size (MB)**, or whose path matches one of the **Exclude
patterns**, is skipped, and a copy of it that is already in the bucket is removed there by the
rules of the next section. There can be at most 100 patterns of at most 500 characters each, and
each must be a valid JavaScript regular expression. An invalid one is not saved: "Invalid regular
expression: {{pattern}}. The previous patterns are still active." After a run the page says how
many files were skipped by the size limit or the patterns.

## How a backup runs

One operation runs at a time. A second **Backup** returns the running one; a restore during a
backup, or the reverse, fails with "A cloud operation is already running for this storage."
Settings and the connection cannot change while an operation runs. The script runs in a process of
its own, and the app keeps the computer from sleeping until the operation ends.

For each folder the script lists what is stored and uploads only files that are new or changed. A
file counts as unchanged when its stored object has the expected size and is not older than the
file's modification and status-change times. A file that changes while it is uploaded is uploaded
again; one run uploads a file at most three times.

**Stop** ends a running backup. The files already uploaded stay in the bucket, and the next run
uploads what is still missing.

### A mirror, without history

The bucket holds one copy of each file, the latest. A file removed from a folder is removed from
its backup at the next complete run, and so is a file the filters now leave out. Nothing is
deleted for a folder:

- when one of its files or subfolders could not be read or uploaded in that run. The other files
  are still backed up;
- when it turns up empty while its backup still holds files. The run then reports "The folder is
  empty; nothing was deleted from the backup.", since an unmounted or emptied folder would
  otherwise wipe the only copy;
- when it was taken off the list, or its workspace was deleted. Its files stay in the bucket until
  they are deleted there;
- when it is stored under a shared name; see the next section.

The app keeps no older versions of a file. If they are needed, use the versioning of the storage
service, where it offers one.

### Results

| State            | Text                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------- |
| Running          | "Backup is running in the background…", or "Scheduled backup is running in the background…" |
| All files stored | "Backed up {{count}} files."                                                                |
| Some failed      | "Backed up {{count}} files; {{failed}} failed.", followed by the first reason               |
| Failed           | "Backup failed. {{error}}"                                                                  |
| Stopped          | "Backup stopped."                                                                           |

The result of the last backup that failed or was only partly done is kept in
`storage/backup-status.json` and shown again after a restart, until a backup succeeds.

## Where each folder is stored

Each folder has a place of its own in the bucket: its name, `~` and eight random hex digits, such
as `Documents~1a2b3c4d/`. The app keeps the place of each folder, by its absolute path, in
`storage/roots.json`. Two folders with the same name, on this computer or on another one that uses
the same bucket, therefore never upload over each other, and a run deletes only inside the
folder's own place.

Folders that an older version backed up under their bare name, such as `Documents/`, keep that
place, so nothing is uploaded again. Another folder or computer may store under the same name, so
nothing is deleted there. **Settings › Cloud** lists these folders under **Backups under a shared
name**. **Allow deleting** on a folder asks "Let this folder delete from {{name}}?" and, once
confirmed, lets later runs delete from that place too. Do this only if no other folder or computer
backs up under that name.

## Encryption

The **Backup passphrase** is optional. With one, the script encrypts every file on the computer
before it is uploaded, so whoever can open the bucket cannot read the files. No readable copy is
written to the temporary folder on the way. Without the passphrase such a backup cannot be
restored, and nobody can recover a lost one.

- The passphrase has 8 to 1024 characters and is typed twice. It is saved with the connection,
  encrypted like the secret key. Saving the form with the field empty keeps it.
- **Remove the saved passphrase** clears it. Later backups are then uploaded without encryption.
  Backups made with the passphrase need it again to be restored.
- After a passphrase is added, changed or removed, the next backup uploads every file again.
- Computers with different passphrases can share one bucket.

Each stored object is:

```
"\0kbackup" (8 bytes) ‖ salt (16) ‖ IV (12) ‖ AES-256-GCM ciphertext ‖ tag (16)
```

It is 52 bytes longer than the file. The key comes from the passphrase through scrypt (N 2^17,
r 8, p 1) with one random salt for each run. The name of the object is bound into the encryption,
so an object cannot be moved to another name and still open.

Files that **Encrypt data on this device** has encrypted on disk are opened first and then
encrypted with the passphrase, so the backup can be restored on another computer. The key for
that is given only to the script that comes with the app, only for a backup and only when a
passphrase is saved. Without a passphrase such files are uploaded as they are on disk and can be
opened again only with this device's keychain. Append-only files encrypted line by line, such as
run logs, are opened line by line; they are uploaded again at every run because their size never
matches.

With a passphrase the script also keeps a small encrypted marker for each folder at the top of the
bucket, named `.kucedr-backup~` and the folder's place, for example
`.kucedr-backup~Documents~1a2b3c4d`. It tells a later run whether the stored objects were made
with the current passphrase.

What encryption does not hide: object names still show folder and file names, object sizes show
file sizes, and on macOS and Linux each object carries the file's permissions in readable metadata.

On record: on 2026-11-28 the script's backup and restore were run against a minimal local S3
server. Every stored object started with `"\0kbackup"`, held no readable content and was 52 bytes
longer than its file; a restore with the passphrase gave identical files; without it, with a wrong
one, or after one byte of an object was changed, the restore stopped with a clear message and left
no file.

## Schedule

**Automatic backups** run only while Kucedr is open. **Backup interval** offers:

| Option               | Cron expression                                        |
| -------------------- | ------------------------------------------------------ |
| **Off**              | No schedule                                            |
| **Every 15 minutes** | `*/15 * * * *`                                         |
| **Every 30 minutes** | `*/30 * * * *`                                         |
| **Every hour**       | `0 * * * *`                                            |
| **Every 3 hours**    | `0 */3 * * *`                                          |
| **Every 6 hours**    | `0 */6 * * *`                                          |
| **Every 12 hours**   | `0 */12 * * *`                                         |
| **Every day**        | `0 3 * * *` (03:00), the default expression            |
| **Every 2 days**     | `0 3 */2 * *`                                          |
| **Every 7 days**     | `0 3 * * 1` (Mondays)                                  |
| **Custom schedule**  | Your own five-field **Cron expression**, in local time |

- The schedule is off by default. It is active only when a service, a connection, at least one
  folder or **Include workspaces**, and an interval are all set.
- **Next backup** shows the next time.
- An invalid expression is not saved: "Invalid cron expression. The previous schedule is still
  active."
- Runs do not overlap. A time that passes while the computer sleeps or the app is busy starts one
  backup a minute later. A time with no folder to back up is skipped.
- Each scheduled run writes its start and its result to the app log.

## Restore

**Restore** on **Settings › Cloud** opens the dialog **Restore from backup?**: "Restore files into
the selected local folders. Matching local files will be replaced. Other local files are kept."
**Restore files** starts it. A restore cannot be stopped, and quitting the app waits for it.
Restore is reached only from this page; first-run setup has no restore step. While it runs the
page shows "Restore is running in the background…", then "Restored {{count}} files.", "Restored
{{count}} files; {{failed}} failed." or "Restore failed. {{error}}".

What a restore does:

- It downloads every object stored for each chosen folder and replaces the local file of the same
  name. A file is replaced only after its download is complete and, with a passphrase, has been
  opened and checked.
- With **Include workspaces** on, the folders of all workspaces are restored, also one whose
  folder is gone; the folder is created again.
- It never writes into the protected parts of the app data folder listed above, through a symbolic
  link, or to anything named `.kucedr-recovery`.
- On macOS and Linux each stored object carries the file's permissions, and the restore sets them
  again, never with write access for the group or for others.
- When **Encrypt data on this device** is on, the restored files are encrypted on disk again
  afterwards.

### Which stored copy is used

A restore reads the folder's own place in the bucket. When that holds nothing, as on a new
computer or after a reinstall, it restores from the one other place stored under the folder's
name (`Documents/` or `Documents~<id>/`). With several such places nothing is restored for that
folder and the error names them; the app has no way yet to choose one. When the folder's own place
holds files and the bucket also has another one under its name, the page says so after the
restore: "The bucket also holds another backup named {{names}}, stored by another computer,
another folder or an earlier installation. It was not restored."

To restore on another computer: save the same connection and passphrase on the script's page, add
folders with the same names (or turn on **Include workspaces** after creating the workspaces), and
press **Restore**.

### Passphrase rules

| Bucket and connection                                                                            | Result                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Encrypted objects, no passphrase saved                                                           | The restore stops: "This backup is encrypted. Add the backup passphrase in the storage settings to restore it."                                                                |
| Encrypted and unencrypted objects mixed, no passphrase saved                                     | The unencrypted ones are restored, the encrypted ones are reported as failed                                                                                                   |
| Wrong passphrase                                                                                 | The restore stops: "The backup passphrase is wrong, or the backup was changed."                                                                                                |
| Right passphrase, but an object from an earlier passphrase or one that was changed in the bucket | That object is reported as failed and the restore goes on                                                                                                                      |
| Passphrase saved, object not encrypted                                                           | Not restored and reported as failed, since it was not made by a backup with this passphrase. To restore an older backup made without a passphrase, remove the passphrase first |

### Restored plugins, MCP servers and skills

A backup of the app data folder can hold plugins, MCP servers and skills, which can run code. A
restore does not put them in place. It keeps them aside in `storage/restore-hold/`, and when they
differ from what is installed a dialog asks: "The backup has different plugins." (or "connector
servers", or "skills") "They can run code on this computer, so they stay off until you choose. Use
the restored ones only if you made this backup yourself."

- **Keep this computer’s** is the default and leaves the installed ones as they are.
- **Use restored** puts the restored files in place and keeps installed files the backup does not
  hold.

When nothing differs, nothing is asked. A choice cut short by a crash or by quitting is finished at
the next start, before plugins load. On a new computer restored plugins stay switched off until
they are switched on, and MCP servers are added again, because their settings files are not part
of a backup.

## Limits

| Limit                                                                     | Value                                              |
| ------------------------------------------------------------------------- | -------------------------------------------------- |
| Chosen folders                                                            | 32; workspace folders from the switch do not count |
| Exclude patterns                                                          | 100, each at most 500 characters                   |
| Passphrase                                                                | 8 to 1024 characters                               |
| Operations at a time                                                      | One                                                |
| Upload attempts for a file that keeps changing                            | 3                                                  |
| Upload parts                                                              | At least 8 MiB each, two at a time                 |
| Deletions in the bucket                                                   | In batches of 1000 objects                         |
| Time to connect to the storage service, and to wait on an open connection | 10 seconds, 60 seconds                             |
| Delay of a missed scheduled run                                           | 60 seconds                                         |

- No history: the bucket holds the latest copy of each file only.
- Nothing runs while the app is closed.
- A restore cannot be stopped and cannot choose between several stored copies of a folder.
- Encryption does not hide file names or sizes.
- The interface edits one connection, the selected one, and has no control to remove a saved
  connection.
- Restore is only in **Settings › Cloud**.
- This is not file sync between devices. The code for that exists and is not connected to the
  interface; see [File version sync](STORAGE_SYNC.md).

## The `STORAGE` script contract

A plugin can provide its own backup script; see [Plugin scripts](plugins/scripts.md). The app
starts the selected script in a utility process and posts it one message, described by the
`inputSchema` of `backup-s3/manifest.json`:

| Field                          | Content                                                                                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `operation`                    | `backup` or `restore`                                                                                                                                   |
| `provider`                     | `endpoint`, `region`, `bucket`, `forcePathStyle`, `accessKeyId`, `secretAccessKey`, `passphrase`                                                        |
| `roots`                        | The folders: `path`, `prefix` (the place in the bucket) and `prune` (true only when the folder alone owns its place; without it nothing may be deleted) |
| `protectedRoot`                | The app data folder, whose protected parts must not be read or written                                                                                  |
| `vaultKey`                     | Only for the script that comes with the app; see [Encryption](#encryption)                                                                              |
| `held`                         | Restore only: `path` and `folders`. Files that belong in one of these folders of the app data folder are written under `path` instead                   |
| `maxFileMb`, `excludePatterns` | The filters                                                                                                                                             |

The script answers with one message: `{ result }` with the lists `uploaded`, `deleted`, `skipped`
and `failed` and the count `unchanged` for a backup, or `downloaded`, `skipped`, `failed` and
`others` for a restore; or `{ error }`. For a script that does not use `held`, the app sets the
three code folders aside before the restore and puts them back when the restore changed them.

`backup-s3` is an npm workspace of the repository. Its bundle `dist/index.mjs` is built from
`src/` when the app is built.

## Implementation reference

| Path                                                                           | Role                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main/backup/store.ts`, `normalize.ts`, `usable.ts`                        | Settings in `storage/settings.json`: `serviceId`, `providerId`, `paths`, `includeWorkspaces`, `maxFileMb`, `excludePatterns`, `syncEnabled`, `syncCronExpression`; validation; what is kept of a file that fails it |
| `src/main/backup/paths.ts`                                                     | The folders of a run, with the workspace folders                                                                                                                                                                    |
| `src/main/backup/schedule.ts`, `run.ts`                                        | The schedule, one scheduled run and its log lines                                                                                                                                                                   |
| `src/main/backup/operations.ts`, `failure.ts`                                  | One running operation, its status, stop; the kept status of the last failed backup                                                                                                                                  |
| `src/main/backup/fork.ts`                                                      | Starts the script in a utility process with the connection, folders, filters and protected root                                                                                                                     |
| `src/main/backup/assign.ts`, `owners.ts`, `legacy.ts`, `shared.ts`, `adopt.ts` | The place of each folder in the bucket, shared names, **Allow deleting**                                                                                                                                            |
| `src/main/backup/hold.ts`, `settle.ts`, `recover.ts`                           | Restored plugins, MCP servers and skills held until the user chooses                                                                                                                                                |
| `src/main/backup/sweep.ts`                                                     | Removes upload leftovers from the temporary folder at start of the installed app                                                                                                                                    |
| `src/main/storage/providers/`                                                  | Saved connections and their encryption                                                                                                                                                                              |
| `src/main/storage/storage_paths.ts`, `storage_protected.ts`                    | Folder rules and protected folders                                                                                                                                                                                  |
| `src/main/ipc/storage.ts`, `src/preload/storage.ts`                            | IPC behind `window.storage`, for the app's own windows only                                                                                                                                                         |
| `src/shared/storage_types.ts`, `src/shared/schedule.ts`                        | Types, `STORAGE_MAX_FOLDERS`, the default cron expression                                                                                                                                                           |
| `src/renderer/src/pages/settings/pages/cloud/`                                 | **Settings › Cloud**: `Page.tsx`, `Service.tsx`, `Shared.tsx`, `Restore.tsx`, `constants.ts`                                                                                                                        |
| `src/renderer/src/pages/settings/pages/scripts/details/`                       | The script's page: `Configuration.tsx`, `StorageForm.tsx`                                                                                                                                                           |
| `resources/plugins/bootstrap/scripts/backup-s3/src/`                           | The script: `push.mjs`, `pull.mjs`, `walk.mjs`, `protected.mjs`, `encrypt.mjs`, `decrypt.mjs`, `derive.mjs`, `unvault.mjs`, `since.mjs`, `marker.mjs`, `siblings.mjs`, `upload.mjs`, `remove.mjs`                   |
