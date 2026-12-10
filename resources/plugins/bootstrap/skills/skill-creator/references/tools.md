# Kucedr tools

The tools the Kucedr agent has. A skill may only instruct these, by the id in the first column. Tools marked "when enabled" exist only when the user turned the feature on in Settings; a skill that needs one must say so in `compatibility` and tell the reader what to do when the tool is absent.

| Id | Does | Actions or key inputs |
|---|---|---|
| `read` | Read one text file, or a slice with `offset` and `limit`. | `path` |
| `write` | Create or overwrite one text file. | `path`, `content` |
| `edit` | Replace one exact text match in a file; undo or redo a change. | `replace` (default), `undo`, `redo` |
| `patch` | Apply one patch across several files. | `*** Begin Patch` format |
| `bash` | Run a shell command in the sandbox: search, list, move, build, test. Not for reading or writing file contents. | `command`, `background`, `timeout`, `elevated`, `additionalRoots`, `allowHosts` |
| `process` | Follow or drive a command `bash` already started. | `list`, `poll`, `log`, `write`, `send-keys`, `submit`, `paste`, `kill`, `clear`, `remove` |
| `ask` | Pause so the user picks from options. Only for decisions the reader cannot settle itself. | one to three questions, two or three options each |
| `subagent` | Delegate independent, long work to one to three subagents. They never see the chat or the skill. | objective and every needed detail in the prompt |
| `search_web` | Search the web; when a search engine is configured. | `query`, `count` |
| `fetch_web_page` | Fetch a URL as readable text. | `url` |
| `use_web_browser` | Drive the browser pane: open, click, forms, screenshots, PDFs, sign-ins. | `status`, `start`, `stop`, `tabs`, `open`, `focus`, `close`, `navigate`, `snapshot`, `screenshot`, `pdf`, `archive`, `console`, `act`, `sign_in` |
| `use_computer` | Real mouse and keyboard on the user's screen; when enabled. | `screenshot`, `left_click`, `double_click`, `right_click`, `mouse_move`, `left_click_drag`, `scroll`, `type`, `key`, `open_app`, `list_apps`, `wait` |
| `media` | Generate images, video or sound with the configured provider. | `kind` image, video or sound; `prompt` |
| `application` | App settings, a map, plugin scripts and recordings. | `settings`, `map`, `script_load`, `script_run`, `record_start`, `record_status`, `record_stop`, `record_select_source` |
| `knowledge` | Search the user's indexed documents; read around a result by `chunkId`. | `queries` |
| `memory` | Save or delete a durable fact about the user, only on explicit request. | `remember`, `forget` |
| `profile` | Read or replace the identity, soul or user profile. | `read`, `write`, `complete` |
| `task` | Scheduled or on-demand background tasks. New tasks start disabled. | `list`, `create`, `update`, `delete`, `run` |
| `messages` | Send and read messages between agents; when enabled. | `send`, `read` |
| `agent` | Hand work to an installed coding agent in a project folder; when one is installed. | `agents`, `models`, `start`, `status`, `send`, `stop`, `sessions`, `log`, `delete` |
| `skill` | Load another skill by name, or list skills. | `load`, `list` |

Plugin scripts (charts, backups, the Knowledge mirror and whatever other plugins add) are not tools. A skill runs one through `application`: `script_load` with the script `name` first, then `script_run` with the input the loaded instructions describe.
