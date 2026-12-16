# Example skills

Three complete Kucedr skills to model a new one on: a short one for the main agent, one for both the agent and bots, and one with a script. Copy the shape, not the content.

## 1. Short, for the main agent

```
changelog-entry/
  SKILL.md
```

```markdown
---
name: changelog-entry
description: Add the user-visible changes since the last release to CHANGELOG.md, in the project's Keep a Changelog style. Use when the user asks to update the changelog, write release notes or note a change for users, even if they don't say "changelog". Not for commit messages.
version: 1.0.0
harnesses: [kucedr]
license: MIT
---

# Changelog entry

Adds lines under `## [Unreleased]` in `CHANGELOG.md` for every change a user of the app would notice.

## Workflow

1. Find the last release with `bash`: `git describe --tags --abbrev=0`, then list the changes since it with `git log <tag>..HEAD --oneline`.
2. Read `CHANGELOG.md` with `read` and find `## [Unreleased]`.
3. Sort each user-visible change under `### Added`, `### Changed`, `### Fixed` or `### Security`. Skip refactors, tests, docs and build changes.
4. Add the lines with `edit` action `replace`, under the matching heading, creating the heading when it is missing.
5. Show the user the new lines.

## Rules

- One line per change, written for users: what they can do now, or what no longer goes wrong. Never file or function names: users do not know them.
- Change only `## [Unreleased]`. Released sections are history.

## Gotchas

- Commits titled "wip" or "fixup" belong to the change before them; do not list them.
- A revert cancels the change it reverts: list neither.
```

Why it works: five steps, each with its tool; two rules with their reasons; gotchas from real mistakes. No reference files because nothing is needed only sometimes.

## 2. For the agent and bots, with references and an asset

```
price-watch/
  SKILL.md
  references/
    shops.md
  assets/
    watchlist.md
```

```markdown
---
name: price-watch
description: Check the prices of the products the user follows on shop pages, and report what changed since the last check. Use when the user or a bot asks to check prices, watch a product, or see whether something got cheaper.
version: 1.0.0
harnesses: [kucedr]
license: MIT
compatibility: Shops that build their pages with scripts need the browser pane; plain pages need only fetch_web_page.
---

# Price watch

Keeps `prices/watchlist.md` and `prices/history.csv` in the workspace and reports price changes.

## Workflow

1. Read `prices/watchlist.md` with `read`. If it is missing, ask the user for the product pages with `ask` (when `ask` is not available, stop and say the watch list is empty), then create it from `assets/watchlist.md` with `write`.
2. For each product, fetch the page with `fetch_web_page`.
3. Find the price as `references/shops.md` says for that shop. When the page text has no price, open the page with `use_web_browser` action `open` (bot: `web_browser_open`) and read it with action `snapshot` (bot: `web_browser_snapshot`).
4. Read `prices/history.csv` with `read`, add one line per product (`date,product,price,currency`), and save it with `write`.
5. Report with the Output template, newest change first.

## Output

| Product | Before | Now | Change |
|---|---|---|---|

Products whose price did not change are listed after the table, on one line.

## Rules

- Only read pages; never click buy, add-to-cart or sign-in buttons. A wrong click can place an order.
- Report a price you could not find as "not found", never an estimate.

## Gotchas

- A "from" price on a listing page is not the product's price: open the product page.
- European shops write `1.299,00 €`: the comma is the decimal point.

## Reference files

- `references/shops.md`: read in step 3, for where each shop puts its price.
```

Why it works: each browser step names the agent tool and the bot tool; the optional browser is declared in `compatibility` with a fallback; shop details that only some runs need live in a reference file; the never-rule carries its reason.

## 3. With a script

```
sales-report/
  SKILL.md
  scripts/
    summarize.py
  assets/
    report.md
```

```markdown
---
name: sales-report
description: Build the monthly sales report from the newest sales export, with totals per region and the top products. Use when the user asks for the sales report, the monthly numbers or how a month went, even if they don't say "report".
version: 1.0.0
harnesses: [kucedr]
license: MIT
compatibility: Needs python3 on PATH.
---

# Monthly sales report

Builds `reports/<yyyy>-<mm>.md` from the newest file in `exports/`.

## Workflow

1. Run `command -v python3` with `bash`. If it prints nothing, tell the user to install Python 3 and stop.
2. Find the newest export with `bash`: `ls -t exports/sales-*.csv | head -1`.
3. Run `python3 <skill folder>/scripts/summarize.py --input <export> --output out/summary.json` with `bash`. If it exits with an error, show the user the error and stop.
4. Read `out/summary.json` with `read` and fill `assets/report.md` with its numbers.
5. Write the report to `reports/<yyyy>-<mm>.md` with `write`, then show the user the three biggest changes from last month's report.

## Scripts

- `scripts/summarize.py`: totals per region and top products of a sales CSV, as JSON. `--help` lists the flags.

## Gotchas

- Exports before 2026 use `;` as the separator; the script detects it.
- "EMEA-2" is the Middle East region, not a second EMEA.
```

Why it works: the program is checked before use; the script writes to the workspace, never to the skill folder; its errors stop the run instead of being guessed around; the report shape lives in an asset. The script itself is the example in `scripts.md`.
