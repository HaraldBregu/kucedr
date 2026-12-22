# backup-s3

Storage script run by Kucedr in a utility process; it is not an agent tool.

Kucedr posts one message on `process.parentPort`:

```json
{
	"operation": "backup",
	"provider": { "region": "...", "endpoint": "...", "forcePathStyle": false, "bucket": "...", "accessKeyId": "...", "secretAccessKey": "...", "passphrase": "..." },
	"roots": [{ "path": "/Users/me/Documents/notes", "prefix": "notes~1a2b3c4d/", "prune": true }],
	"protectedRoot": "/Users/me/.kucedr",
	"vaultKey": "...",
	"maxFileMb": 100,
	"excludePatterns": ["(^|/)node_modules/"]
}
```

- `operation`: `backup` uploads the files under each root that are new or changed to `<prefix><relative path>` (a file is unchanged when its stored object has the expected size and is not older than the file's modification and status change times), then, only for a root sent with `prune: true`, deletes the objects under the prefix that no longer exist locally (skipped for a root when any of its files failed); `restore` downloads every object under each prefix back into its root.
- `roots[].prefix`: where the folder is stored. Kucedr gives each folder its name followed by `~` and eight hex digits of its own, so two folders of one name, on this computer or another, never share a prefix; a folder backed up before that keeps its bare name. `roots[].prune` is true only when no other folder can store under the prefix: without it nothing is deleted from the bucket. On `restore`, a root whose own prefix holds nothing is restored from the one other prefix stored under its folder name (`notes/` or `notes~<id>/`); with several of them nothing is restored and the reply names them.
- `protectedRoot`: the Kucedr data folder. Its `settings`, `providers`, `storage`, `browser`, `agent-browser`, `credentials` and `agents` folders are never read or written, nor are each workspace's `browser` folder, installed apps except their `data` folders, and what `coder` holds besides Kucedr's own `sessions`, `workspaces`, `projects.json` and `settings.json`.
- `maxFileMb` (optional, backup only): files larger than this many MB are skipped; `0` means no limit.
- `excludePatterns` (optional, backup only): regular expressions matched against each file's path relative to its folder; matching files are skipped. A skipped file stored by an earlier run is deleted from the bucket when the root has `prune: true`.
- `provider.passphrase` (optional): each file is encrypted before upload as `"\0kbackup"` ‖ salt (16) ‖ IV (12) ‖ AES-256-GCM ciphertext ‖ tag (16), with the object key as additional data and the key derived by scrypt (N 2^17, r 8, p 1) from the passphrase and one random salt per run. Restore decrypts objects that start with `"\0kbackup"` and restores other objects as they are; a missing or wrong passphrase stops the whole restore. A sealed empty object `.kucedr-backup` at the bucket root marks since when the bucket uses this passphrase: when the passphrase does not open it, it is written again and every file is uploaded again.
- `vaultKey` (optional, backup with a passphrase only): base64 key that opens files sealed by Kucedr's encrypted data folder (`"\0kvault1"` ‖ IV (12) ‖ tag (16) ‖ AES-256-GCM ciphertext), so they are uploaded as plaintext inside the passphrase encryption.

The script replies with one message and exits:

- `{ "result": { "uploaded": [...], "deleted": [...], "skipped": [...], "unchanged": 0, "failed": [{ "path", "error" }] } }` for `backup`.
- `{ "result": { "downloaded": [...], "skipped": [], "failed": [...] } }` for `restore`.
- `{ "error": "..." }` when the operation could not run.
