---
name: ship
description: Commit, branch, push and open a pull request from Kucedr's agent - checking the work first, writing a commit message in the repository's own style, committing only the intended files, and running push and gh with elevated access because saved Git credentials are hidden from the sandbox. Never force-pushes or rewrites shared history. Use when the user asks to commit, push, open or update a pull request, create a branch, or tag a release.
version: 1.0.0
harnesses: [kucedr]
license: MIT
---

# Ship

Get finished work into Git and in front of reviewers, safely.

## Rules

- Never `git push --force`, `git reset --hard`, `git rebase` of pushed commits, `git clean` or branch deletion unless the user explicitly asks for that exact command.
- Commit only files that belong to the change. Never add `.env`, keys, tokens, large build output or editor files.
- Do not commit on the default branch when the project uses pull requests; create a branch first.
- Commit or push only when the user asked. A commit is not a push.

## 1. Check

1. `bash`: `git status --short`, `git diff --stat`, `git branch --show-current`, `git remote -v`.
2. Run the project's tests, type check and linter when they exist and are quick. Ship red only if the user says so, and say it in the pull request.
3. Look for secrets in the diff: `git diff | rg -n -i "api[_-]?key|secret|token|password|BEGIN .*PRIVATE KEY"`. Stop and tell the user about any hit.

## 2. Commit

1. Read `git log --oneline -15` and copy the style: tense, prefixes (`feat:`, `fix(scope):`), length, trailers.
2. Stage by path: `git add <file> <file>`, never `git add -A` in a tree with unrelated changes.
3. Write a subject under about 70 characters that says what changes for the user, and a body only when the why is not obvious. Pass it with a heredoc so quotes survive:

   ```bash
   git commit -F - <<'MSG'
   <subject>

   <body>
   MSG
   ```

4. If a hook fails, read its output, fix the cause, and make a new commit; do not skip hooks with `--no-verify` unless the user asks.

## 3. Push and open a pull request

The sandbox hides saved credentials, so these need `elevated: true` (the user approves) and the host in `allowHosts`:

1. New branch: `git switch -c <type>/<short-name>` before committing, or `git branch -m` if you already committed on a new local branch.
2. Push: `git push -u origin <branch>` with `elevated: true`, `allowHosts: ["github.com"]` (or the remote's host).
3. Pull request with GitHub's CLI: `gh pr create --title "<title>" --body-file -` with the body from a heredoc: what changed, why, how it was tested, and anything left out. Same `elevated` and `allowHosts`, plus `api.github.com`.
4. Do not write `@name` mentions unless you mean to notify that person.

## Output

Report the branch, the commit hashes and subjects, whether it was pushed, and the pull request URL.
