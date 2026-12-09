---
name: tidy
description: Tidy one folder on the user's computer, such as Downloads or Desktop. Use when the user asks to clean up, sort, organise or declutter a folder, find duplicate files, or find what takes up space in it. Surveys the folder read-only, finds duplicates by checksum and large or old files, proposes a numbered plan, and only after the user confirms moves files into subfolders or to the Trash. Never deletes and never overwrites, and writes an undo script before it moves anything.
version: 1.0.0
license: MIT
---

# Tidy

Turn one cluttered folder into an organised one, with an undo script. You survey and propose; the user decides.

## Rules

- Work in the one folder the user names, at its top level. Enter its subfolders only when the user asks.
- Refuse system, app and project folders, and say why: `/`, `/System`, `/Library`, `/usr`, `/bin`, `/etc`, `C:\Windows`, `~/Library`, `~/.kucedr`, any `*.app` bundle, and any folder that contains `.git`.
- Read first, move last. Make no `mkdir`, `mv` or trash call until the user has confirmed the numbered items.
- Never use `rm`. Files leave the folder only by moving to the Trash, or to `_to-delete/` inside the folder when there is no Trash.
- Never overwrite. Move with `mv -n` and report every file it skipped.
- Leave hidden files (names that start with `.`) and files changed in the last 24 hours alone unless the user names them. They may be in use.
- File names can contain spaces and quotes. Quote every path.

## 1. Set the folder

```bash
cd "<folder>" && pwd && uname -s && ls -A | wc -l
```

Use the absolute path that `pwd` prints from here on. `uname -s` prints `Darwin` on macOS and `Linux` on Linux; anything else (for example `MINGW64` on Windows) means there is no Trash to move to, so use `_to-delete/`.

## 2. Survey (read-only)

Run these with `bash` inside the folder.

File count by extension:

```bash
for f in *; do [ -f "$f" ] || continue; case "$f" in *.*) echo "${f##*.}" ;; *) echo "(none)" ;; esac; done | tr 'A-Z' 'a-z' | sort | uniq -c | sort -rn | head -25
```

Largest entries, in KB:

```bash
du -sk -- * 2>/dev/null | sort -rn | head -20
```

Files not changed in 180 days:

```bash
find . -maxdepth 1 -type f ! -name '.*' -mtime +180 | wc -l
```

Duplicates (identical content, one group per hash). This reads every file, so warn the user first when the folder is larger than about 20 GB:

```bash
hash=$(command -v sha256sum || echo "shasum -a 256")
find . -maxdepth 1 -type f ! -name '.*' -size +0 -exec $hash {} + | sort | awk '{h=substr($0,1,64); n=substr($0,67)} h==ph{if(!s){print ph "  " pn; s=1} print h "  " n; next} {ph=h; pn=n; s=0}'
```

## 3. Propose

Build one numbered list in three parts.

**Sort**: group files into subfolders by kind. Reuse a subfolder that already serves the purpose instead of creating a second one.

| Folder | Extensions |
|---|---|
| `Images` | jpg jpeg png gif heic webp svg tiff |
| `Documents` | pdf doc docx txt md rtf pages odt |
| `Spreadsheets` | xls xlsx csv numbers ods |
| `Slides` | ppt pptx key odp |
| `Archives` | zip tar gz tgz rar 7z |
| `Installers` | dmg pkg exe msi deb rpm appimage |
| `Audio` | mp3 wav m4a flac aac ogg |
| `Video` | mp4 mov mkv avi webm |

Leave any other extension where it is. If the user prefers sorting by date, use the month the file was last changed (`2026-11`) as the folder name.

**Duplicates**: in each group, keep the copy with the shortest name (usually the original rather than `name (1).pdf`) and propose the other copies for the Trash.

**Review**: installers older than 30 days, and the ten largest files not changed in 180 days. List each one separately. These are never included in "all": the user must name them by number.

Show the count and total size for each item, then ask: "Which items should I apply? (all / numbers / none)".

## 4. Apply

1. Before any move, use `write` to create `<folder>/tidy-undo-<YYYYMMDD-HHMMSS>.sh`. It starts with `#!/bin/sh` and has one line per planned move, `mv -n "<new absolute path>" "<old absolute path>"`. For a file trashed with `gio trash`, write `# restore from the Trash: <name>` instead.
2. Create the target subfolders with `mkdir -p`.
3. Move each file with `mv -n -- "<file>" "<subfolder>/"`. If the source still exists afterwards, a file with that name was already there: record it as skipped.
4. Send the confirmed duplicates and review items to the Trash:
   - macOS: `mv -n -- "<file>" ~/.Trash/`. If a file with that name is already in the Trash, add the time before the extension in the destination name, and write that path in the undo script.
   - Linux with `gio` (`command -v gio`): `gio trash -- "<file>"`.
   - Otherwise: `mkdir -p "<folder>/_to-delete"`, then `mv -n` the file there, and tell the user to empty that folder themselves.

## 5. Verify

Run the count from step 2 again. For every planned move, check that the destination exists with `[ -e "<destination>" ]`. Report what was moved, trashed and skipped.

## Output format

Survey and plan:

```
<folder> — <n> files, <size>
By kind: <n> images, <n> documents, ...
Duplicates: <n> groups, <size> recoverable
Not changed in 180 days: <n> files, <size>

Plan
1. Sort: move <n> images to Images/ (<size>)
2. ...
6. Duplicates: trash <n> copies (<size>), keeping <names>
Review (only if named)
7. <file> — <size>, last changed <date>

Which items should I apply? (all / numbers / none)
```

After applying:

```
Moved <n>, trashed <n>, skipped <n> (name already taken: <files>)
Undo: sh "<folder>/tidy-undo-<stamp>.sh"
```
