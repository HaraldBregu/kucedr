# Knowledge vector service

The Knowledge remote vector database is a plugin script of type `VECTOR`, run the same way
backup runs `backup-s3` (see `BACKUP.md`). The built-in one is
`resources/plugins/bootstrap/scripts/vector-db` (Pinecone). It is only a **mirror**: the local
SQLite store (`src/main/agent/knowledge/rag/sqlite.ts`) still indexes and serves every search.
Knowledge itself, with its settings, consents and limits, is described in
[KNOWLEDGE.md](KNOWLEDGE.md).

- **Settings › Scripts**, page **Vector DB**: the script's detail page holds the API key (at
  most 4,096 characters). It is saved
  with `window.database.saveKey` in `providers/vector.json`, keyed by script name and encrypted
  with `safeStorage`. The renderer can only ask `hasKey`, which answers with the key's last
  four characters at most; the key itself is never sent back.
  Without a key of its own, the built-in script uses the one saved for the Pinecone plugin while
  that plugin is on.
- **Settings › Knowledge**, section **Storage**: select the script (`databaseProviderId: 'script'`,
  `databaseId: <script name>`) and give mirror consent. **Configure databases** opens the
  selected script's page.

## Script protocol

Kucedr posts one message on `process.parentPort`:

```json
{
	"operation": "upload",
	"provider": { "apiKey": "..." },
	"indexName": "kucedr",
	"generation": "kucedr-<uuid>",
	"dimensions": 1536,
	"records": [{ "id": "...", "path": "...", "text": "...", "vector": [0.1] }]
}
```

- `operation`: one of the following.
  - `upload`: create the serverless index (AWS us-east-1, cosine) if it is missing, check it,
    then upsert into the `generation` namespace in batches of at most 64, fewer for large vectors
    so that a request stays under Pinecone's 2 MB.
  - `discard`: delete the `generation` namespace.
  - `purge`: delete that `generation`, or, when none is given, every `kucedr-*` namespace.
- Only `id`, `path`, `text` and `vector` of each record leave the app.

The script replies with one message and exits:

- `{ "result": null }` for `upload` and `discard`.
- `{ "result": { "deleted": n } }` for `purge`.
- `{ "error": "..." }` when the operation fails.

## Main process: `src/main/database/`

| File                   | Responsibility                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fork.ts`              | `forkVectorScript`: runs a VECTOR script in a `utilityProcess` with the short environment that commands get, not the app's. An aborted signal kills the child.                                                                                                                                                                                                                                 |
| `vector_script.ts`     | `vectorScriptAdapter`: wraps a script as a `VectorDatabaseAdapter` with its API key, consent recipient `['script', name, indexName, apiKey]`, and upload/discard/purge.                                                                                                                                                                                                                        |
| `vector_keys.ts`       | Encrypted API keys per VECTOR script (`vectorScriptKey`, `saveVectorScriptKey`). `deleteVectorScriptKeys` removes the saved keys of a removed plugin's scripts, unless another plugin brings a script of the same name; `src/main/plugins/plugins_remove.ts` calls it.                                                                                                                         |
| `vector_adapters.ts`   | Lists `pluginScripts('VECTOR')` as vector databases.                                                                                                                                                                                                                                                                                                                                           |
| `vector_connection.ts` | Resolves the selected script and its API key.                                                                                                                                                                                                                                                                                                                                                  |
| `vector_types.ts`      | The types of this folder: `VectorDatabaseAdapter` (service, API key, consent recipient, upload, discard, purge), `VectorDatabaseRecord` and `VectorDatabaseUpload`.                                                                                                                                                                                                                            |
| `database_store.ts`    | `getDatabaseConfiguration` and `saveDatabaseConfiguration`: the selected database as read from and written to the Knowledge configuration. A selection whose script is gone reads as none; saving another database clears the mirror consent. Behind `window.database.getConfiguration` and `window.database.saveConfiguration`; **Settings › Privacy** reads the selection through the first. |

`agent/knowledge/rag/mirror.ts`, `agent/knowledge/rag/recipient.ts` and
`data/data_purge_remote.ts` call these through the adapter interface. `assertCurrent()` runs
before and after the upload rather than between batches; cancelling kills the child process.

## Data flow

```
Scripts → Vector DB ──database.saveKey──▶ providers/vector.json (encrypted)
Knowledge → Storage ──agent.ragSaveConfiguration──▶ rag_store (databaseId = script name)
rag_index ──▶ mirror ──▶ database/fork ──utilityProcess──▶ vector-db ──▶ Pinecone
search ──▶ local SQLite
```

## Verification

```sh
npm run typecheck:app
```

By hand:

1. Save the Pinecone key on **Settings › Scripts**, page **Vector DB**, or on the Pinecone
   plugin's page.
2. In **Settings › Knowledge**, section **Storage**, select **Bootstrap / Vector DB**, turn on
   **Store plaintext knowledge in the vector database**, and press **Run indexing**.
3. Check that the `kucedr-<uuid>` namespace appears in Pinecone and that local search still
   returns matches.
