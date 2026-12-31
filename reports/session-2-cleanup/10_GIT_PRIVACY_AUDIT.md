# 10 · Privacy of what gets published

**One unpublished commit held a private path. The unpublished history was rewritten without
it before the first push.**

## What was searched

Every line added by every commit after `beb2931`, every commit message, and the final tree, for:
Windows, macOS and Linux home paths, user names in paths, temporary and worktree folders, the
computer's name, private network addresses, email addresses, keys, tokens and passwords, debug
output, and large or generated files.

| Found | Where | Done |
| --- | --- | --- |
| A temporary folder below a Windows home folder | One Session 1 review, in one commit; a later commit had already removed it from the tree | Replaced by `<temporary folder>` in the history |
| A private folder below a Windows home folder | `assets/source/environments/export-new-maps.py`, published since `beb2931` | The script now reads the folder from `MAP_ORIGINALS`. The published history keeps the old line |
| A home path in a command | `docs/technical/MATCH_DISPLAY.md`, published before this work | Replaced by `<repository>` |
| Home paths in the origin records of character art, and `/private/tmp` in the font records | `assets/source/`, `docs/technical/evidence/`, published before this work | Left alone. They are origin records with checksums, and the brief protects those |
| An email address | `reports/PROJECT_RECOVERY_AUDIT.md`, published before this work | Left alone. The new commits add none |
| Keys, tokens, passwords, private network addresses, computer name, logs, debug output | Nowhere | Nothing to do |
| Files over 1 MB | None. The largest is 124 KiB of measurements | Nothing to do |

Commits carry the author name and address already used in the published history.

## How the history was rewritten

Only commits that were never published were touched: the first 14 keep their ids, the rest got
new ones. `main` and everything up to `beb2931` are unchanged.

1. The private path was replaced in the one commit that had it.
2. Reports and documents name commits. Each named id was replaced by the new id of the same
   commit, in files and in messages.
3. Authors, dates and the order of the commits stayed the same.
4. The final files before and after were compared: they differ only in those ids.
5. The new range was searched again: nothing found.

The old commits are kept in local references under `refs/recovery/`. They are never pushed.
