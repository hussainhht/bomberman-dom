# 12 · Rollback guide

> **Historical.** Written for Session 1. The first server was removed afterwards; the current
> state is in [Session 2](../session-2-cleanup/11_FINAL_REPORT.md).

The branch `refactor/express-backend-migration` is local. Nothing was pushed or deployed,
and there is no stored data to convert, so going back means running older code.

## Pick a version

| Go back to | You get | You lose |
| --- | --- | --- |
| **`adb6a90`, recommended** | The original hand-written HTTP routing, with `ws` 8.23.4, Vite 8.3.7 and the crash and shutdown fixes | Express, the split into smaller modules, and the later [room fixes](11_ISSUES_AND_FIXES.md#bugs-that-were-there-before). Two tabs can share one player again |
| `beb2931` | Exactly what `main` was before the migration | Those fixes too. One client can crash the server again, and [two advisories](02_DEPENDENCY_AUDIT.md) return. Use it only on a trusted network |

All 914 tests passed on `adb6a90` when it was committed. I also tried the revert below from
`ebf52e8`: no conflicts, exactly the files of `adb6a90`, a clean `npm ci` with no advisories, all type checks,
the build, and a server that answers `/health` and the page. Of four full test runs there, two passed and
two had one failure each, in [tests that depend on timing](10_TEST_RESULTS.md#two-original-tests-can-fail-by-chance).

## Try it next to the current version

Use Node 24.21.0 and npm 11.16.0, and a folder name that is still free.

```sh
git worktree add --detach ../bb-rollback adb6a90
cd ../bb-rollback
npm ci
npm run check
npm test
npm run build
npm start
```

If port 3000 is taken, set `SERVER_PORT` first. Then check:

1. `http://127.0.0.1:3000/health` answers `{"status":"ok"}`.
2. Two browser windows can join one private lobby, chat and play a match to the end.

## Switch a running server

1. Let matches finish. Rooms and seats are in memory, so a restart ends them.
2. Press Ctrl+C and wait until the process has ended.
3. Start the version you checked, from its own folder with its own `node_modules` and `dist`.
   Never mix `index.html` and assets from two builds.

## Undo it on a shared branch

Make a new branch from the current tip, so nobody's later work is lost:

```sh
git switch -c rollback/express
git revert --no-commit adb6a90..refactor/express-backend-migration
npm ci
npm run check && npm test && npm run build
git commit
```

This also removes the reports and tests added after `adb6a90`. If later commits touch the
same files, solve the conflicts with their authors. Then ask for a review as usual.
You never need a hard reset, a force-push or a direct change to `main`.
