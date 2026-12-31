# Agent instructions — Bombing Bad

2D multiplayer Bomberman-style browser game, built by Bader, Qasim and Hussain.
Since 2026-12-31 one owner, the user, continues it alone and makes every decision;
[no approval from Bader and no teammate review is needed](docs/planning/OPEN_DECISIONS.md#one-owner--2026-12-31).
Inspect the current tree for what exists; never claim a runnable game or Verified
behavior without evidence.

## Authority

- Start from [README.md](README.md), [PRD](docs/product/PRD.md), and the
  [docs index](docs/README.md) task reading map. Decision status lives in
  [OPEN_DECISIONS.md](docs/planning/OPEN_DECISIONS.md).
- User instructions > Approved source sections > summaries/fixtures. Distinguish
  assignment requirements, Approved, Provisional, Proposed, and Open; a Mixed
  document does not approve every section. Never silently adopt a Proposed choice;
  ask the user concisely while continuing independent work.
- If a summary conflicts with an Approved source, fix the summary. Keep detailed
  decisions in their subject doc; on status change update the checklist with
  approver/date, reason, impact, pending checks.
- [ARCHITECTURE.md](docs/technical/ARCHITECTURE.md) owns stack, boundaries, and
  Approved coding/shared-file ownership (its detailed tree is Proposed).
- Name tasks plainly: what to build, what the player sees, owner, reviewer,
  dependencies, observable completion checks.

## Hard constraints

- Preserve PRD R01–R14. Rules: [GAME_RULES.md](docs/product/GAME_RULES.md);
  lobby (start policy Provisional): [LOBBIES.md](docs/product/LOBBIES.md);
  results/rematch: [POST_MATCH.md](docs/product/POST_MATCH.md). Animations never
  start or delay the authoritative match. Exact wall layouts are postponed.
- Frontend: Rel3c only (Git-pinned exact commit, public entry and declarations
  only; no internals, manual DOM patching, or listeners bypassing its lifecycle;
  no Promises from actions). Details: [CLIENT_FOUNDATION.md](docs/technical/CLIENT_FOUNDATION.md).
  Framework changes follow that repo's AGENTS.md.
- Render with DOM/CSS images only — no canvas/WebGL, even hidden or via a library.
  Top-down presentation per [STYLE_GUIDE.md](docs/art/STYLE_GUIDE.md).
- Authoritative server: clients send intentions; identity comes from the
  connection. Follow [CONVENTIONS.md](docs/technical/CONVENTIONS.md),
  [TIMING.md](docs/technical/TIMING.md), [MATCH_SYNC.md](docs/technical/MATCH_SYNC.md);
  [MESSAGES.md](docs/technical/MESSAGES.md) is Proposed. Never auto-resend bombs.
- Rules stay deterministic and testable without browser/socket: seeded randomness,
  supplied identities/inputs/logical time, no ambient clock or network effects.
- TypeScript strict, ES modules, runtime validation kept. Node 24, ws, Vite/npm,
  Node test runner.
- Replay per [REPLAY.md](docs/technical/REPLAY.md); basic replay only.
- Assets per [ASSETS.md](docs/art/ASSETS.md) and the smooth art direction in
  STYLE_GUIDE.md (no pixel-art reduction or pixelated sampling). Keep sources,
  prompts, licenses. No bonus items (Lily of the Valley, Ricin, Mercury
  replacement, methylamine) without an inclusion decision.

## Working and verification

- Check git status first; preserve teammate work; keep changes focused.
- Run `npm run check` plus focused tests/builds for changed behavior;
  docs edits need link/content checks; always `git diff --check`.
  Contract checks: [CONTRACT_CHECKS.md](docs/technical/CONTRACT_CHECKS.md).
- Document only commands that exist. Done = integrated acceptance conditions
  verified and affected docs current; report real results and limits.
- Submission gates (four players, cross-machine, Chrome/Firefox, 60 FPS
  profiling, replay, cleanup) are listed in the PRD and PROJECT_PLAN.
