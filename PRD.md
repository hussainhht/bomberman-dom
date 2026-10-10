# Bomberman DOM — Product Requirements

**Status:** Draft for team review; proposed decisions are not yet approved.

**Team:** Bader (project lead), qalnasha (gameplay), and hussainali7 (networking).

**Framework:** [Rel3c](https://github.com/l3acler/Rel3c).

**Planning deadline:** Day 14 from kickoff; feature complete by Day 10 and submission ready by Day 12.

**Availability, calendar dates, and theme:** To be agreed.

## 1. Purpose and success

Build a 2D browser-based Bomberman-style game where 2–4 players join a shared match,
communicate through chat, and battle until one player remains. Each player begins
with three lives. The experience should be easy to join, readable, synchronized,
and smooth during demanding gameplay.

The first release succeeds when every mandatory acceptance condition below passes
in integrated multiplayer testing, the performance target is measured, and a
teammate can run the project from a clean checkout using documented instructions.

This document translates the supplied assignment. It does not replace it. Items
marked **proposed** are team recommendations; **open** items need a recorded
decision, and assignment ambiguities should be checked with the evaluator.

## 2. Scope and constraints

### Mandatory

- Use Rel3c for the frontend framework.
- Render with DOM elements; do not use canvas, WebGL, or another frontend framework.
- Support 2–4 players, with different corner starting positions and three lives each.
- Provide nickname entry, a waiting lobby, a player counter, and the required countdown.
- Provide player chat using WebSockets.
- Provide a fixed whole-map view, fixed indestructible walls, randomly generated
  destructible blocks, and safe starting areas.
- Provide bombs and explosions plus bomb-capacity, flame-range, and speed power-ups.
- Eliminate players after their third life is lost and determine the match outcome.
- Target at least 60 FPS without frame drops, use requestAnimationFrame properly,
  and measure performance.

### Deferred until mandatory requirements pass

AI/solo/co-op, additional power-ups, dropped power-ups on death, 2v2 teams, and
ghost revival. Theme, artwork, and sound may be developed alongside the core game,
provided they do not delay required behavior or compromise performance.

**Confirmed additional feature:** Bader owns a basic post-match replay
using Rel3c's recording/playback. The player can watch the latest completed match
in the current browser session, play/pause, restart, and return to results.
This is a user-selected feature beyond the assignment's mandatory requirements.
Downloads/uploads, a saved-match library, seeking, speed controls, and chat replay
are outside the initial scope. Separate replay spike/evaluation files remain excluded.

Replay should reproduce the initial map, all players, bombs, explosions, pickups,
lives, and outcome from captured authoritative updates in their recorded timing/order.
It must work without a live server connection and leave the live match untouched.
Check recording completeness and clearly identify unavailable/incomplete captures.
Measure recording/playback overhead against the performance target. See
[PROJECT_PLAN.md](PROJECT_PLAN.md) for tasks A2–A4 and the Day 10/12 checks.

### 2D visual design and sprite deliverables

**Confirmed direction:** The game is 2D. Theme/design agreement and preparing the
visual assets are explicit project tasks. Sprites will be found free online or
generated with AI; manual drawing is not planned. Two display views will be tested
with the initial assets: isometric and a classic-style 3/4 view; the team chooses
one after initial production. Game rules use a view-neutral square grid (see
[docs/GAME_RULES.md](docs/GAME_RULES.md)). Remaining asset details below are
proposed for team review.

Agree a short visual brief before producing final sprites: theme, art style
(pixel art or illustrated), palette, character concept, arena appearance, and UI
direction. Bring two or three references and choose a direction with suitable
free assets or a consistent AI generation approach within the available time.

Create an asset checklist with an owner, due milestone, dimensions, format, states,
and status for each item. Proposed initial checklist:

| Asset group | Initial deliverables |
| --- | --- |
| Players | One character design with four distinguishable variants; agree facing directions and required animation states before production |
| Arena | Floor, indestructible wall, and destructible block tiles |
| Bombs | Placed-bomb sprite; optional fuse/pulse frames |
| Explosions | Center, horizontal/vertical segments, and directional ends where the chosen style needs them |
| Power-ups | Distinct bomb-capacity, flame-range, and speed sprites/icons |
| Interface | Life indicator, player identity markers, buttons, and nickname/lobby/match/result screen styling |

Decide cell display size, source sprite resolution, scaling, transparency, file
naming, frame layout, and animation timing before export. Use DOM images or CSS
backgrounds/sprite sheets through Rel3c; canvas and WebGL remain excluded.
Visual animation does not determine collision or authoritative damage timing.

Start gameplay with colored tiles and placeholder character sprites while final
art is prepared. Validate one player, wall, block, bomb, and explosion together in
the actual arena before producing the complete set. Players, obstacles, dangerous
cells, and power-ups must remain distinguishable at the intended display size.
Track source links, licenses, and required attribution for downloaded assets.
For AI-generated assets, retain the tool/prompt and original generated files.
Prefer a matching asset pack or shared AI style reference. Check transparent
backgrounds, resolution, framing, and consistent animation states before integration.

Sprite work includes theme selection, finding/downloading or AI generation, file
preparation, a sample set, integration, and in-game visual/performance review.
Bader is in charge of assets: he sets the visual brief, reviews every group, and
has allocated work by asset group (for now): hussainali7 owns the character
(player) assets; qalnasha owns power-up and interface/HUD assets; Bader owns arena,
bomb, and explosion assets. Everyone follows Bader's brief and pack or AI style
reference so the set stays consistent.
Development continues with placeholders until final assets are ready. Do not split sprite
groups into separately chosen styles, assume manual drawing, or add a fourth artist.

## 3. Player journey

1. Open the game and enter a nickname.
2. Join a lobby and see the connected player count, up to four.
3. Chat with other players while waiting.
4. See a shared ten-second preparation countdown when the start condition is met.
5. Start in an assigned corner; move, place bombs, avoid explosions, and collect power-ups.
6. See remaining lives and elimination status throughout the match.
7. See the same final outcome as every other connected participant.

**Proposed supporting behavior:** Show understandable connection/error states,
keep chat input from triggering gameplay controls, and offer a path to another match.

## 4. Required behavior and acceptance

| ID | Requirement | Acceptance condition |
| --- | --- | --- |
| R01 | Framework and rendering | Screens, state-driven DOM updates, and normal UI events use public Rel3c APIs. The game uses no canvas, WebGL, or substitute frontend framework. |
| R02 | Nickname entry | A player supplies a nickname before entering the lobby; other participants can distinguish that player. Blank names are rejected. Length and duplicate-name policy are open. |
| R03 | Player count | Supported matches contain 2–4 players. Joining/leaving updates the same lobby count on every client. A full room does not admit a fifth active player. |
| R04 | Lobby timing | Four players arriving before the stated 20-second limit triggers a shared ten-second countdown. The assignment's delayed-start case and exactly-two-player case are resolved under section 5 and tested before sign-off. |
| R05 | Chat | Messages travel over WebSockets and appear to the intended room participants with sender identification. Typing in chat does not move a player or place bombs. |
| R06 | Shared map | Every player sees the whole playable map and the same wall/block layout. Wall locations remain fixed; block placement is randomized for new matches. |
| R07 | Safe corner spawns | Players start in distinct corners. Each starting area contains a reachable escape route that allows survival after placing an initial bomb. Verify all four corners. |
| R08 | Movement and collision | Players can move through valid space and cannot move through walls or intact blocks. Bomb collision and movement rules are agreed in section 5 and applied consistently. |
| R09 | Bombs and explosions | Bombs explode after the agreed fuse, with flames extending in four cardinal directions according to range. Bomb placement, obstacle blocking, and damage rules are agreed and produce the same outcome on every client. |
| R10 | Lives and elimination | Every player starts with three lives. A qualifying hit removes a life under the agreed damage/protection rules. Losing the third life eliminates the player from active gameplay. |
| R11 | Power-up spawning | Destroying a block may randomly produce a power-up or no power-up. All clients see the same result and pickup outcome. |
| R12 | Power-up effects | Bombs increases simultaneous bomb capacity by one; Flames increases range by one cell in each cardinal direction; Speed increases movement speed. Pickup updates the player's behavior consistently. |
| R13 | Match outcome | One remaining active player is announced as the winner on all clients. Simultaneous final elimination and disconnect outcomes follow recorded decisions. |
| R14 | Performance | The integrated game is profiled against the 60 FPS/no-frame-drop target during four-player movement, overlapping explosions, chat, and repeated matches. Record frame intervals, dropped frames, browser/device, workload, and any failures. |

## 5. Decisions required before dependent implementation

### Assignment ambiguity: start conditions

The assignment permits **2–4 players** but describes delayed starts for **more than
2 players**. It also opens with a four-player scenario. Treat 2–4 as the intended
match range pending evaluator clarification; do not silently make two-player
matches wait forever or change the delayed-start threshold.

Confirm and record:

- How an exactly-two-player match starts.
- What starts the 20-second waiting period.
- Whether the delayed countdown starts at the 20-second deadline or another point.
- What happens when four players arrive after that deadline.
- Whether countdown joins are allowed and what happens when the count falls below two.

The server should publish lobby phase and countdown timing so all clients display
the same phase. This is a proposed implementation approach, not a clarification
of the assignment.

### Team-owned gameplay and product decisions

| Decision | Starting proposal | Status |
| --- | --- | --- |
| Map size | 15 wide x 13 tall including border walls (13x11 walkable); fixed size, no size setting | Decided; layout rules in [docs/GAME_RULES.md](docs/GAME_RULES.md) |
| Controls | Whole map fits the agreed desktop viewport; keyboard controls with visible instructions | Open |
| Bomb fuse and initial range/capacity | Choose values together and verify escape paths before tuning | Open |
| Bomb collision | Placer can leave their newly placed bomb; bombs then obstruct entry | Proposed |
| Blast blocking | Walls stop flames; the first destructible block is destroyed and stops that ray | Proposed |
| Chain reactions | Decide whether one explosion immediately triggers another bomb | Open |
| Life loss | Respawn at a safe position with brief visible damage protection; avoid repeated damage from one explosion | Proposed; duration and safety policy open |
| Power-up balance | Agree drop probabilities, speed increments, caps, and whether upgrades survive life loss | Open |
| Final simultaneous deaths | Declare a draw when no active players remain | Proposed |
| Disconnects | Remove lobby participants; define countdown reset, active-match elimination/grace period, and remaining-player outcome | Open |
| Nicknames and chat | Agree nickname/chat length, duplicate handling, and bounded message history | Open |
| Rooms and rejoining | Start with automatic room assignment; decide late joins, reconnects, and post-match flow | Proposed; details open |
| Theme and design | Agree a 2D visual brief, references, and matching free assets or shared AI style before obtaining the full sprite set | Theme/style open; 2D and free-online/AI asset approach confirmed |

## 6. Proposed technical direction

- **Authoritative server:** Own lobby timing, map generation, movement validation,
  bombs, damage, power-up outcomes, and match results. Clients send intentions.
- **WebSocket transport:** Use room-scoped messages for chat, inputs, and authoritative
  game updates. Agree message schemas and IDs before parallel implementation.
- **Shared gameplay rules:** Keep rules independent of DOM and networking so they
  can be tested and reused by the server and any client prediction work.
- **Rel3c client:** Render stable keyed entities, update affected bindings, and use
  the framework's lifecycle and scheduling. Introduce no competing elapsed driver
  for a simulation already driven by Rel3c.
- **Separate schedules:** Server simulation, network delivery, and client rendering
  have separate rates. Prototype smooth display between updates before choosing
  prediction complexity or final rates.
- **Stable framework dependency:** Pin a Rel3c commit; agree how fixes are reviewed
  and adopted. Existing framework capabilities are starting points, not proof of
  game performance or network synchronization.
- **Browser qualification:** Test Chrome and Firefox early. Record exact supported
  environments. Background rendering follows browser behavior; authoritative
  matches continue on the server.

The shared ID, position, time-unit, and message-name contract is recorded in
[docs/INTERFACES.md](docs/INTERFACES.md).

Backend language, allowed transport libraries, deployment, and dependency policy
remain open. Confirm any evaluator restrictions before choosing dependencies.

## 7. Ownership and milestone gates

Assignments below are proposed and should be adjusted to teammate strengths.

| Owner | Primary responsibility |
| --- | --- |
| Bader — project lead | Priorities, reviews/integration, game display/controls, replay, asset lead (visual brief, review), arena/bomb/explosion sprites, performance |
| qalnasha — gameplay | Map, movement/collision, bombs, damage/lives, power-ups, match outcome; power-up and interface/HUD sprites |
| hussainali7 — networking | Name-entry/waiting/chat screens using Rel3c; server sessions, rooms, WebSockets, countdown, disconnects; character sprites |

Bader leads asset work: he sets the visual brief, reviews every group, and
sources/prepares the arena, bomb, and explosion assets. hussainali7 prepares the
character assets and qalnasha the power-up and interface/HUD assets, in the same
style. Each owner records sources. The team
reviews representative samples by Day 4; the complete set is due Day 7. Include
this work in each owner's time estimates.

| Milestone | Exit gate |
| --- | --- |
| M0 — Team agreement | Review this draft; record deadline/capacity, ownership, start-rule clarification, initial rules, framework version, protocol responsibilities, and the visual brief/asset task owners. |
| M1 — Multiplayer foundation | Two separate sessions join, chat, move, and see synchronized positions through Rel3c using placeholders; a sample sprite set is checked in-game and an initial performance trace is captured. |
| M2 — Playable match | Shared safe map, movement/collision, bombs, life loss, elimination, and winner work together. |
| M3 — Planned features complete | Required power-ups, resolved lobby behavior, 2–4-player scenarios, agreed disconnect/outcome behavior, and basic post-match replay pass. |
| M4 — Submission ready | Repeated matches, four-player stress testing, browser/replay checks, agreed visual assets integrated, source attribution recorded, clean setup, performance evidence with recording enabled, and requirement walkthrough pass. |

Use [PROJECT_PLAN.md](PROJECT_PLAN.md) for parallel task ownership and target gates:
M0 Day 1, M1 Day 4, M2 Day 8, M3 Day 10, and M4 Day 12, with Days 13–14 as contingency.
Set calendar dates and working sessions against actual availability at kickoff.
Reserve the final 25–30% of capacity for integration, performance, defects, and submission preparation.
Bonuses begin only after M3 passes and M4 has sufficient remaining capacity.

## 8. Delivery and verification

Use one board: **Backlog → Ready → In progress → Review → Done**. Each task has an
owner, reviewer, dependency, rough estimate, and acceptance condition. Aim for
half-day to two-day tasks and one main task in progress per developer.

Hold a short daily blocker check and demonstrate the integrated game twice weekly.
Keep changes small and main runnable. A task is done when reviewed, integrated,
verified against its acceptance condition, and documented where needed.

Verification includes:

- Focused rule tests for collision, blast propagation, life loss, power-up effects,
  safe generation, and final outcomes.
- Lobby timing tests for agreed 2/3/4-player transitions, joins, leaves, and countdowns.
- Separate-client checks for identical maps, explosions, pickups, lives, and results;
  test four players and test across machines before submission.
- Keyboard/focus checks, including chat and lost focus, plus Chrome/Firefox checks.
- Visual checks for consistent scale, clear player identities, transparent sprite
  edges, animation alignment, hazard readability, and whole-map visibility.
- Real rendering traces under demanding gameplay; bounded chat/effects and cleanup
  across repeated matches. Rel3c diagnostics alone do not measure browser paint.
- Replay of a completed match without the server, correct recorded order/time,
  play/pause/restart, completeness handling, and recording/playback performance.
- Clean-checkout setup and a final walkthrough linking R01–R14 to observed evidence.

## 9. Immediate next actions

1. Review this PRD together and record decisions without treating proposals as requirements.
2. Resolve evaluator-dependent start rules; begin independent rendering and chat work meanwhile.
3. Agree the visual brief and sprite checklist; confirm one sourcing/AI-generation owner and the reviewers.
4. Estimate capacity including asset work and assign milestone dates.
5. Write a small architecture/message contract with input and state examples.
6. Create and assign M1 tasks; schedule its demonstration before expanding the backlog.

Record future changes with the decision, reason, owner, and impact on scope/date.
