# Supplied-time match timer helpers

**Component status:** Pure calculation/formatting implemented and Node-checked on
2026-10-16 in a detached worktree based on `2e92372`. This is one A6 component;
HUD integration, live delivery, replay integration, outcomes, and browser/performance
qualification remain pending. **Maintainer:** Bader. **Reviewers/handoff:** Hussain
for validated time/config delivery; Qasim for rule-to-display consistency and
timeout/final-state authority.

Sources: [five-minute match limit](../product/GAME_RULES.md#approved-five-minute-match-limit),
[logical clock origins](TIMING.md#approved-timer-clock-origins),
[cook-time display](../art/STYLE_GUIDE.md#cook-time--upper-center),
[A6](../planning/PROJECT_PLAN.md#4-baders-tasks-game-display-controls-replay-and-characters),
and [authority boundary](ARCHITECTURE.md#4-rules-that-keep-the-structure-manageable).
These sources govern behavior; the helper names are local exports, not wire fields
or Rel3c APIs.

## Module contract

[match-timer.ts](../../src/client/hud/match-timer.ts) exports three synchronous pure
functions with TypeScript `number` parameters and runtime validation:

| Export | Inputs | Return |
| --- | --- | --- |
| `remainingMatchTimeMs(matchTimeMs, matchLimitMs)` | Finite nonnegative logical elapsed match milliseconds; finite positive supplied limit milliseconds | `max(0, limit - time)` as a number, preserving fractional milliseconds without intentional rounding |
| `formatMatchTimeSeconds(wholeSeconds)` | Explicit nonnegative safe integer seconds | ASCII minutes/seconds with at least two minute digits and exactly two second digits |
| `formatRemainingMatchTime(matchTimeMs, matchLimitMs)` | Same supplied logical time/limit as the exact calculation | Remaining-time text using the Approved round-up policy |

The calculation uses JavaScript number precision. Neither function changes caller
inputs or stores state. There is no default limit: the caller supplies validated
configuration. The Approved initial limit is 300,000 ms; a positive fractional
limit is also accepted. A value beyond the limit returns zero.

Missing/nonnumeric arguments throw `TypeError` without coercion. Nonfinite numbers,
negative elapsed time, and nonpositive limits throw `RangeError`. The formatter
also throws `RangeError` for fractional, negative, or unsafe integer seconds;
safe integers avoid promising accurate digits for imprecise numeric inputs.
Zero and negative zero format as `00:00`. Minutes do not wrap or truncate:
6,000 seconds formats as `100:00`. The Approved five-minute range always has
five characters; broader layout support is outside this component.

```ts
import {
  remainingMatchTimeMs,
  formatMatchTimeSeconds,
  formatRemainingMatchTime,
} from "../../src/client/hud/match-timer.js";

remainingMatchTimeMs(0, 300_000);            // 300000
remainingMatchTimeMs(123_456.75, 300_000);   // 176543.25
remainingMatchTimeMs(299_999.75, 300_000);   // 0.25
remainingMatchTimeMs(300_000.25, 300_000);   // 0
formatMatchTimeSeconds(300);               // "05:00"
formatMatchTimeSeconds(60);                // "01:00"
formatMatchTimeSeconds(0);                 // "00:00"
formatRemainingMatchTime(299_999.75, 300_000); // "00:01"
formatRemainingMatchTime(300_000, 300_000);    // "00:00"
```

## Exact milliseconds and human time

**Approved by Bader on 2026-10-16:** Round positive remaining milliseconds up to
whole seconds. Reason: show `00:01` while any time remains, reaching `00:00` only
at/after the supplied limit. Impact: `formatRemainingMatchTime` composes the exact
calculation, ceiling conversion and formatter for live/final/replay callers.
Exact milliseconds and the generic whole-second formatter remain independent.
The table compares the old alternative with the Approved ceiling policy.

| Supplied match ms, limit 300,000 | Exact remaining ms | Floor of remaining seconds | Ceil of remaining seconds |
| --- | --- | --- | --- |
| 0 | 300,000 | `05:00` | `05:00` |
| 0.25 | 299,999.75 | `04:59` | `05:00` |
| 239,999.75 | 60,000.25 | `01:00` | `01:01` |
| 240,000 | 60,000 | `01:00` | `01:00` |
| 240,000.25 | 59,999.75 | `00:59` | `01:00` |
| 299,999.75 | 0.25 | `00:00` | `00:01` |
| 300,000 | 0 | `00:00` | `00:00` |

Floor can display zero with positive time left. The adapter preserves `00:01`
even for a positive subnormal value whose division by 1,000 underflows. As with
the generic formatter, a seconds value outside the safe-integer range throws
`RangeError`. Displayed zero only waits
for authoritative data: the helpers return numbers/text and never signal timeout,
choose a winner/draw, dispatch an outcome, pause, or extend gameplay.

## Integration handoff

- Bader connects `formatRemainingMatchTime` to supplied HUD data using the now
  Approved round-up choice. Keep the existing static typography sample and stable
  font geometry separate from this logic.
- Hussain supplies validated logical match time and limit from the agreed delivery
  contract. There is no new wire/config schema here, shared constant, clock read,
  local projection, socket, timer, interval, rAF, DOM, or framework state.
- Bader feeds the same supplied time/limit into these helpers for live and replay
  display. A final match supplies its frozen time (for example, 123,456.75 ms
  leaves 176,543.25 ms); replay supplies its current captured time. Pause, restart,
  rematch, and context ownership stay with their callers. Calls retain no history,
  so replay restart/rematch time 0 restores the full supplied limit independently.
- Qasim owns the authoritative timeout, final-step precedence, outcome, and frozen
  final state. Hussain delivers it. This module approves no outcome fields,
  numeric tuning, or gameplay behavior.

## Actual verification

Environment: macOS arm64, pinned Node **24.21.0**, npm **11.16.0**, TypeScript
**5.9.3**, tsx **4.23.15**, Vite **8.3.4**. Dependencies were copied into this
isolated worktree from the existing installed checkout; no dependency/config
files changed and a clean installation was not requalified.

Commands below ran with the pinned Node binary first on `PATH`:

- `npm run check` — passed both strict client/server checks, including the new
  module and tests.
- `node --import tsx --test tests/client/match-timer.test.ts` — **14 passed**.
  Coverage includes start/fractional values, adjacent/exact/post-limit boundaries,
  conservation/monotonicity, runtime rejection, padding/minute boundaries,
  five-minute whole-second round trips, Approved ceiling/alternative floor boundaries,
  subnormal positive time, frozen early end, and independent rematch/replay/configuration calls.
- `npm run build` — passed, **52 modules transformed**. The isolated helper is
  not imported by the existing arena; this checks the unchanged build baseline.
- Whitespace and local Markdown file/fragment links in this document — passed.

No browser checks were needed for these pure helpers. These results do not
qualify HUD behavior, live/replay integration, multiplayer, A6 completion, R13,
or R14. Main arena, combat, font/art code and services remain untouched. The
rounding decision and import evidence are recorded below; changes are uncommitted.

## Main-workspace import and rounding approval — 2026-10-16

Bader approved the round-up recommendation and import after prompt 20's recorded
combined arena checks. The three timer files were imported without changing the
arena, static typography sample, combat, font/art code, configuration, dependencies
or running services. The helpers are available for later HUD use; no existing
screen imports them yet.

The decision is recorded in [GAME_RULES.md](../product/GAME_RULES.md#approved-five-minute-match-limit),
with narrow summaries in STYLE_GUIDE.md and OPEN_DECISIONS.md. The documentation
index now links this record. These four existing documentation files are the only
pre-existing files changed by this import; all other **1,030 of 1,034** files in
the pre-import Git-visible inventory remain byte-identical, with none removed.
The baseline hashes are in
`/private/tmp/bombing-bad-match-timer-main-before.json`.

Actual checks in the current main workspace, with the pinned Node 24.21.0 binary
first on `PATH`:

- `npm run check` — passed both strict checker configurations.
- `node --import tsx --test tests/client/match-timer.test.ts` — **14 passed**.
- `npm run build -- --outDir /private/tmp/bombing-bad-match-timer-main-build` —
  passed, **56 modules transformed**. Build output stayed outside the repository;
  existing preview builds/services were preserved.
- Local documentation links/anchors, new-file whitespace and `git diff --check`
  — passed. No unrelated regression expansion or browser qualification is claimed.

No source currently delivers validated match time/limit to the client. Hussain's
delivery contract and Bader's actual HUD/replay integration therefore remain
pending. Qasim still owns timeout/outcome/final-state rules. No new clock, fixture
demo, network schema, final-result UI or replay engine was added.
