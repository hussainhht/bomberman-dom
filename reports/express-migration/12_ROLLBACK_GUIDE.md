# 12 · Rollback guide

The starting point is `beb2931b02f8725788c304f4e3fcab5e4c7ea137`.
The branch is local. No deployment, production data change or schema migration
is part of this work. Leave existing checkouts and edits intact.

## Verify the old build separately

Choose an unused sibling directory. With Node 24.21.0 and npm 11.16.0 on PATH,
run these commands.

```sh
git status --short --branch
git worktree add --detach ../bb-rollback beb2931b02f8725788c304f4e3fcab5e4c7ea137
cd ../bb-rollback
npm ci
npm run check:dependencies
npm run check
npm test
npm run build
npm start
```

If port 3000 is occupied, set SERVER_PORT to another unused port first.
Check GET /health, the built entry, two private-room clients and chat on
loopback. The previous revision restores [two known dependency advisories](02_DEPENDENCY_AUDIT.md).
Keep it isolated. For service restoration, first test compatible patched
pins in a separate branch and review the resulting lock together with code.

## Switch back safely

Before stopping a live process, allow matches to finish. Rooms and seat
tokens are in memory. Restarting loses live sessions, and new sockets cannot
resume those matches. Stop with Ctrl+C and check the port has been released.
Start the verified build using its own dependencies and output directory.
Confirm health and invite origin, /ws, admission and a complete match.
Never serve a mix of index.html and assets from different builds.

For a shared branch, prepare a revert branch from its current tip and undo
the relevant commits newest first with `git revert` after checking
`git log --oneline beb2931b..HEAD`. Preserve unrelated changes and resolve
conflicts with the maintainers. Repeat the checks above and request review.
No hard reset, force-push or automatic main change is needed.
