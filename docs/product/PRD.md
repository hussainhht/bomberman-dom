# Bombing Bad — Product Requirements

**Decision status:** Mixed — Assignment requirements, Approved team choices,
Provisional lobby timing, and Proposed/Open remaining details. The overall PRD
remains a draft for team review; that does not revoke individual approvals.
**Implementation status:** Classic Entry, Classic Lobby, combat, results and
offline replay are implemented in the sole supported client at `/`. Full
R01–R14 qualification remains pending.
Use the [decision status guide](../planning/OPEN_DECISIONS.md#decision-status-guide) for labels.

**Team:** Bader (project lead), Qasim, and Hussain.

**Framework:** [Rel3c](https://github.com/l3acler/Rel3c).

**Planning deadline:** Day 14 from kickoff; feature complete by Day 10 and submission ready by Day 12.

**Confirmed theme:** Breaking Bad.

**Availability and calendar dates:** To be agreed.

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

AI/solo/co-op (bots were added on request on 2026-12-24 and await approval; see
[GAME_MODES.md](GAME_MODES.md#playing-with-bots)), additional power-ups, dropped power-ups on death, 2v2 teams, and
ghost revival. Bonus designs will be decided later. Lily of the Valley is a future
poison-themed item idea inspired by the “poisons the child” story reference;
its gameplay effect, owner, and timing are undecided. It is not a committed feature.
Fulminated Mercury is another future idea: a possible replacement theme/appearance
for the bomb-capacity pickup instead of the bomb with a small piece of meth.
The replacement is undecided and unscheduled; the required +1 bomb-capacity effect
remains unchanged.
Other future ideas are Ricin as a possible poison power-up, with a tentative
cigarette-themed icon, and a honey-labelled methylamine barrel as a map obstacle.
Their visual details and gameplay behavior are undecided and unscheduled.
Theme, artwork, and sound may be developed alongside the core game,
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
[PROJECT_PLAN.md](../planning/PROJECT_PLAN.md) for tasks A2–A4 and the Day 10/12 checks.

### 2D visual design and sprite deliverables

**Confirmed direction:** The game is 2D with a Breaking Bad theme. Visual asset
preparation is split between Bader (Player 1), Qasim (Player 2), and Hussain
(Player 3). Sprites will be found free online or generated with AI; manual drawing
is not planned. The roster, map settings, and power-up appearances are confirmed
below. Bader selected smooth 2D sprites on 2026-10-29, superseding the earlier
pixel-art direction, and subsequently selected top-down in place of isometric
presentation on the same date. Keep industrial styling, a shared palette,
16:9 composition and a top HUD; see the
[Approved view decision](../art/STYLE_GUIDE.md#approved-top-down-presentation--2026-10-29).
On 2026-10-30 Bader confirmed that **every asset** uses the generated smooth
illustrated chibi look: all characters/portraits, both arena settings and
decoration, Los Pollos/RV, bombs/flames, pickups/pedestals, hearts and interface
art. The [all-asset style decision](../art/STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30)
names the current chibi reference set and per-group treatment. Preserve smooth
alpha/shading in export and display; old pixel-art samples and procedural sheets
remain development/history assets while matching replacements are prepared.
The logical grid, cardinal controls and gameplay rules remain selected. Renderer
migration, top-down art/facings and replacement footprint exports remain pending.

Select matching references for the confirmed characters/maps before producing
final sprites, using free assets or consistent AI generation. Bader approved the
[export/animation contract](../art/ASSETS.md#7-approved-export-and-animation-contract)
on 2026-10-10: alpha PNGs, frame dimensions/anchors, sheet order, and initial
frame timing. On 2026-10-15, Bader approved
[six walking frames per direction](../art/ASSETS.md#approved-six-frame-walk-revision),
replacing the original two-frame set; sample production/review remain pending.
[FHD target and viewport/scaling](../art/STYLE_GUIDE.md#approved-viewport-and-scaling)
are Approved on 2026-10-11; [typography is Approved](../art/STYLE_GUIDE.md#approved-typography-and-font-delivery),
other HUD icon sizes and RV dimensions remain Open. Artwork
preparation and browser checks are pending.

Use [docs/art/ASSETS.md](../art/ASSETS.md) for the shared checklist, visual decisions,
dimensions, format, states, source records, and status. Confirmed owners and
designs using the approved initial animation set:

| Asset group | Owner | Initial deliverables |
| --- | --- | --- |
| Players | Bader (Player 1) | Walter White (the cook), Jesse (Season 1 edition), Mike, Hank (short-sleeve shirt), Gus Fring (yellow suit, no jacket); four logical directions with six-frame walk; Walter breathing/blinking and [character-specific idles](../art/ASSETS.md#approved-character-specific-idle-animations) selected by Bader, Gus napkin/glasses first, other unique behaviors Open |
| Arena | Hussain (Player 3) | Super meth lab and desert with the cooking RV; floor, indestructible walls, destructible blocks, and agreed decoration for each |
| Bombs | Qasim (Player 2) | Static placed-bomb sprite; optional restrained CSS fuse accent |
| Explosions | Qasim (Player 2) | Two-frame top-down square-cell flame for each hazardous cell; replacement export box/anchor pending; no separate ray/end sheets initially |
| Power-ups | Qasim (Player 2) | Bomb capacity: bomb with a small piece of meth; speed: blue meth; flame range: chili powder meth |
| Portraits | Bader (Player 1) | One smooth static 32 × 32 portrait matching each of the five world character designs |
| Lobby and vehicle | Hussain (Player 3) | Smooth Los Pollos environment and cooking RV/body-door layers matching both maps and character scale; exact layout/export dimensions remain Open |
| Interface images | Qasim (Player 2) | One smooth full-heart and one empty-heart image reused in three slots, portrait frames, buttons/logo artwork and other agreed icons; live labels remain DOM text |

Screen layout and styling remain with each screen's coding owner. Hussain's map
artwork does not change Qasim's ownership of map generation and collision rules.
The five-character roster keeps the match limit at 2–4 players. Character
selection/assignment and duplicate handling were approved on 2026-10-10 in
[ASSETS.md section 8](../art/ASSETS.md#8-approved-character-selection).
Both map designs are
planned; shared map rules and distinct layout directions are approved in
GAME_RULES.md section 7. Agree exact wall layouts, selection/rotation, and RV
placement/collision before implementation. Each map preserves its own fixed walls,
random blocks, and safe corner
starts. Power-up appearances retain the assignment's required effects.

Follow ASSETS.md section 7 for export sizes/anchors, transparency, file naming,
frame layout, and animation timing. Follow Approved viewport/scaling and review samples
before full production. Use DOM images or CSS
backgrounds/sprite sheets through Rel3c; canvas and WebGL remain excluded.
Visual animation does not determine collision or authoritative damage timing.

Start gameplay with colored tiles and placeholder character sprites while final
art is prepared. Validate one player, wall, block, bomb, and explosion together in
the actual arena before producing the complete set. Players, obstacles, dangerous
cells, and power-ups must remain distinguishable at the intended display size.
Track source links, licenses, and required attribution for downloaded assets.
For AI-generated assets, retain the tool/prompt and original generated files.
Follow the [Approved shared AI reference/sample workflow](../art/ASSETS.md#approved-shared-art-sourcing-and-sample-review),
with matching licensed downloads as fallback. Check transparent
backgrounds, resolution, framing, and consistent animation states before integration.

Sprite work includes the shared style agreement, finding/downloading or AI generation, file
preparation, a sample set, integration, and in-game visual/performance review.
Each owner prepares and records their assigned group. Bader coordinates consistency
and game-view integration; all three review samples together. Follow one shared
style reference and palette, and continue coding with placeholders while images
are being prepared. Five characters and two map designs are now planned; review
asset estimates while keeping the Day 7 target and the testing buffer. Bonus
features remain undecided.

## 3. Player journey

1. Open Classic Entry at `/` and enter a nickname.
2. Join the shared Los Pollos Hermanos lobby and see the connected player count,
   up to four, with code, player identities, character choices, and chat.
3. The creator/current host picks lab or desert; everyone sees the accepted choice.
   Freely walk around and chat with other players while waiting.
4. See a shared ten-second preparation countdown when the start condition is met.
5. Characters automatically walk into the RV and it drives off before the arena appears;
   boarding/departure uses the final three seconds of the existing countdown.
6. Start in an assigned corner of the selected map; move, place bombs, avoid
   explosions, and collect power-ups.
7. See remaining lives and elimination status throughout the match.
8. See the same final outcome as every other connected participant.

**Proposed supporting behavior:** Show understandable connection/error states,
keep chat input from triggering gameplay controls, and offer a path to another match.

## 4. Required behavior and acceptance

| ID | Requirement | Acceptance condition |
| --- | --- | --- |
| R01 | Framework and rendering | Screens, state-driven DOM updates, and normal UI events use public Rel3c APIs. The game uses no canvas, WebGL, or substitute frontend framework. |
| R02 | Nickname entry | A player supplies a unique nickname before entering the lobby; blank and duplicate names are rejected; unique nicknames and distinct characters identify participants, with a separate Host label. Approved room-local uniqueness ignores case/extra spaces; conflicts preserve the draft and existing membership/timers without rerouting. Rematch reservations protect returning names. Approved format allows 1–16 visible characters/96 UTF-8 bytes with Unicode letters/marks/numbers and spaces/underscore/hyphen/period, requiring a letter/number; reject invalid characters and keep names fixed until Leave/new entry. P1–P4 badges and their number-allocation rules are removed. |
| R03 | Player count | Supported matches contain 2–4 players. Joining/leaving updates the same lobby count on every client. A full room does not admit a fifth active player. |
| R04 | Lobby timing | Four players arriving before the stated 20-second limit triggers a shared ten-second countdown. The assignment's delayed-start case and exactly-two-player case are resolved under section 5 and tested before sign-off. |
| R05 | Chat | Messages travel over WebSockets and appear to the intended room participants with sender identification. Typing in chat does not move a player or place bombs. |
| R06 | Shared map | Every player sees the whole playable map and the same wall/block layout. Wall locations remain fixed; block placement is randomized for new matches. |
| R07 | Safe corner spawns | Players start in distinct corners. Each starting area contains a reachable escape route that allows survival after placing an initial bomb. Verify all four corners. |
| R08 | Movement and collision | Players can move through valid space and cannot move through walls or intact blocks. Bomb collision and movement rules are agreed in section 5 and applied consistently. |
| R09 | Bombs and explosions | Bombs follow the approved GAME_RULES.md fuse, cardinal range, placement, blocking, and immediate chain-reaction rules; simultaneous blasts produce the same outcome on every client. |
| R10 | Lives and elimination | Every player starts with three lives. A qualifying hit removes one life with the approved in-place recovery/protection; losing the third life eliminates the player from active gameplay. |
| R11 | Power-up spawning | Destroying a block may randomly produce a power-up or no power-up. All clients see the same result and pickup outcome. |
| R12 | Power-up effects | Bombs increases simultaneous bomb capacity by one; Flames increases range by one cell in each cardinal direction; Speed increases movement speed. Pickup updates the player's behavior consistently. |
| R13 | Match outcome | One remaining active player is announced as the winner on all clients. Simultaneous final elimination and disconnect outcomes follow recorded decisions. The Approved five-minute team policy ends at 300,000 ms of logical arena time: resolve the final step first, then announce a winner for one survivor, the existing draw for zero, or a time-expired draw for multiple survivors. Clients display remaining time and the same frozen final state/reason. |
| R14 | Performance | The integrated game is profiled against the 60 FPS/no-frame-drop target during four-player movement, overlapping explosions, chat, and repeated matches. Record frame intervals, dropped frames, browser/device, workload, and any failures. |

## 5. Decisions required before dependent implementation

### Assignment ambiguity: start conditions

The assignment permits **2–4 players** but describes delayed starts for **more than
2 players**. It also opens with a four-player scenario. Treat 2–4 as the intended
match range pending evaluator clarification; do not silently make two-player
matches wait forever or change the delayed-start threshold.

**Selected provisional policy — approved by Bader on 2026-10-09:** Start the
20-second wait when the second player joins. Start the shared ten-second
countdown when four players arrive during the wait, or when the wait expires
with two or three players. Allow countdown joins up to four without changing
the deadline. Departures preserve an active deadline while at least two remain;
below two, cancel it and begin a fresh wait on the next second-player arrival.
The server starts the match at countdown completion and closes its admission.

The complete transition table, reason, evaluator question, owners, and planned
checks live in [docs/product/GAME_RULES.md](GAME_RULES.md). This is the chosen policy
for provisional development, not evaluator clarification or implemented behavior.
The owner obtains the evaluator's answer before final approval and R04 sign-off.
The server owns phase/deadlines; clients display them. Payload/clock details
remain open in INTERFACES.md.

**2026-12-24, Proposed:** On Hussain's request the live server waits **60 s** instead of
20 s, and a Ready button starts the countdown sooner. This departs from the
assignment's 20 s in R04 and needs an answer before sign-off. Details:
[GAME_RULES.md section 13](GAME_RULES.md#13-proposed-update-2026-12-24). The same
section replaces R13's draws with one winner per match.

### Team-owned gameplay and product decisions

**Gameplay approved by Bader on 2026-10-10:** The initial bomb/damage/upgrade
settings, collision/blast/chain rules, in-place recovery, deterministic pickup
resolution, whole-step winner/draw evaluation, and active-match forfeiture with
no reconnect/grace period are recorded in
[docs/product/GAME_RULES.md](GAME_RULES.md#5-approved-bombs-lives-upgrades-and-outcomes).
That document holds the values, processing order, reason/impact, and planned
acceptance checks. This supersedes the safe-respawn suggestion; implementation,
escape safety, balance, and performance remain unverified. Movement/controls are
approved separately in GAME_RULES.md section 4; shared map rules and distinct
layout directions are approved in section 7; host map choice is approved in
section 9, including defaults and the countdown-start lock. Exact wall layouts, RV behavior, and
protocol/scheduling details remain pending decisions.

| Decision | Selected behavior or remaining proposal | Status |
| --- | --- | --- |
| Shared map rules/layout direction | Square grid including the outer border, chosen before the countdown from 15×15, 13×13, or 11×11 (default 15×15); about 70% eligible-cell block density; four corner starts with two-cell inward clear lanes; each map has its own fixed wall pattern and agreed layout direction; see GAME_RULES.md section 7 | Density, lanes, and distinct layouts approved by Bader on 2026-10-10. Bader retained all three sizes on 2026-11-07, superseding the 2026-11-02 fixed 15×13 revision. Selected size reaches live combat; exact per-map walls, safety/balance, browser/display and performance checks pending |
| Exact per-map wall layouts | Regular lab pillars and staggered desert wall groups; concrete grids preserve clear corners and connected fixed geometry; see [GAME_RULES.md section 11](GAME_RULES.md#11-exact-wall-layout-recommendation) | Proposed; awaiting approval and gameplay checks |
| Starting-corner assignment | Server-seeded assignment independent of labels/characters/host; opposite corners for two players, shuffled distinct corners for three/four; see [GAME_RULES.md section 10](GAME_RULES.md#10-approved-starting-corner-assignment) | Approved by Bader on 2026-10-10; implementation/checks pending |
| Coordinate units and anchors | Tile units, collision-body center positions, integer map/entity cells, server center-to-cell bomb placement, and presentation-only top-down conversion/scaling with approved artwork anchors; see [CONVENTIONS.md](../technical/CONVENTIONS.md#approved-coordinate-units-and-anchors) | Approved by Bader on 2026-10-10; browser conversion revised to top-down on 2026-10-29; migration/checks pending |
| Movement and controls | Continuous cardinal movement, WASD/arrows and Space, last-pressed held key priority, 3 tiles/second base speed, solid 0.7-tile square contact between active combat players, and up to 0.2 tile of corner assistance within the travel budget. See GAME_RULES.md for the live terrain footprint | Baseline approved by Bader on 2026-10-10, with solid combat contact directed by the user on 2026-11-30. Native play feel awaits review |
| Bomb fuse and initial range/capacity | Use the initial settings in GAME_RULES.md; verify initial escape paths and tune through recorded changes | Approved initial settings; untested |
| Bomb collision | Players overlapping a newly placed bomb may leave; once fully clear, they cannot re-enter | Approved |
| Blast blocking | Walls stop rays; the first block is destroyed and stops the ray; bomb cells trigger chains and stop the incoming ray using the same pre-explosion layout per step | Approved |
| Chain reactions | Flames trigger bombs immediately, with one detonation per bomb | Approved |
| Life loss | One qualifying hit removes one life; recover in place with visible timed protection; third loss eliminates | Approved; replaces safe-respawn suggestion |
| Power-up balance | Seeded drops, delayed appearance after flames, one collector, and retention after non-final hits; the user finalized four-pickup balance and caps on 2026-11-08 in GAME_RULES.md | Focused rule and client integration checks pass; browser/cross-machine qualification pending |
| Final simultaneous deaths | Resolve all same-step damage/departures before announcing one survivor as winner or zero survivors as a draw | Approved |
| Match time limit | Five minutes (300,000 ms) from arena time 0; server resolves the final step before a time-expired draw with multiple survivors. [Consensual multiplayer pause](GAME_RULES.md#consensual-multiplayer-pause) freezes logical time after unanimous approval | Limit approved by Bader on 2026-10-10. Pause extension authorized in the 2026-12-03 menu request |
| Disconnects | Waiting/countdown follow the provisional lobby policy; detected active-match departure immediately forfeits with no reconnect/grace period; connection recovery uses explicit manual rejoining | Active-match, manual recovery, and [heartbeat/detection policy](../technical/TIMING.md#approved-heartbeat-and-disconnect-detection) Approved; notification schemas Open; implementation/checks pending |
| Unique nicknames and visible identity | Require room-local normalized unique names, preserve drafts on conflicts without rerouting, protect eligible rematch names, and use distinct characters with a separate Host label; see [GAME_RULES.md section 8](GAME_RULES.md#8-nickname-and-chat-decisions) | Approved by Bader on 2026-10-10; P1–P4 display approval superseded by badge removal |
| Nickname format/editing | 1–16 visible characters/96 UTF-8 bytes; Unicode letters/marks/numbers plus spaces/underscore/hyphen/period, requiring a letter/number; reject invalid characters with readable feedback and keep names fixed until Leave/new entry | Approved by Bader on 2026-10-10; implementation/checks pending |
| Internal player identity | Server-generated player UUID identifies the connection sender independently of nickname/character; retain it through healthy-connection rematches with fresh gameplay and separate room/match identities; fresh manual joins use new UUIDs; see [CONVENTIONS.md](../technical/CONVENTIONS.md#approved-internal-player-identity-lifecycle) | Approved by Bader on 2026-10-10; UUID v4 format also Approved; remaining schemas/implementation/checks pending |
| Movement delivery | Send direction changes/stops immediately; refresh held direction every 100 ms; stop after 500 ms without valid movement without removing the player; clear held input/refreshes on focus/phase changes and keep bombs one per fresh press; see [TIMING.md](../technical/TIMING.md#approved-movement-delivery) | Approved by Bader on 2026-10-10; sequence fields/congestion limits Open; implementation/timing checks pending |
| Server simulation interval | Approved 60 fixed gameplay steps per second (1,000/60 ms), tick-derived match time, and due deadlines at the first eligible step; see [TIMING.md](../technical/TIMING.md#approved-server-simulation-interval) | Approved by Bader on 2026-10-10; implementation/performance checks pending; catch-up/overload also Approved; network/display policies remain pending |
| Server catch-up and overload | Approved five-step batches/shared 5 ms work budget, retained pending work and fair scheduling, separate 1,000 ms emergency backlog cap, receipt-time input handling, and independent session deadlines; see [TIMING.md](../technical/TIMING.md#approved-server-catch-up-and-overload) | Approved by Bader on 2026-10-10; implementation/scheduler/replay/load checks pending; room limits/overload feedback Open |
| Network publication | Routine complete snapshots every three steps (20/s), extra publications after important gameplay changes, and ordered transition data alongside snapshots for effects their final state cannot show; see [MATCH_SYNC.md](../technical/MATCH_SYNC.md#network-publication-recommendation) | Approved by Bader on 2026-10-10; implementation/network/replay checks pending; browser smoothing is separately Approved; exact schemas, backpressure, and budgets remain Open |
| Movement display | Predict local movement with server correction; interpolate other players using an initial 50 ms buffered arena timeline; keep hazards authoritative and display history outside replay capture; see [MATCH_SYNC.md](../technical/MATCH_SYNC.md#movement-display-recommendation) | Approved by Bader on 2026-10-10; implementation/browser/latency checks pending; input ordering and clock alignment are separately Approved, with exact time/path schemas, helper signatures, and resource budgets Open |
| Movement input ordering and confirmation | Movement-only counters per player/control context; preserve server receipt/processing order; snapshots identify settled movement and effective held direction; bombs keep independent request-ID handling; see [TIMING.md](../technical/TIMING.md#input-ordering-and-confirmation-recommendation) | Approved by Bader on 2026-10-10; implementation/rule/transport/reconciliation checks pending; exact schemas/history/queue budgets Open; clock alignment separately Approved |
| Snapshot recovery budget | Wait 2,000 ms for a complete baseline on the existing connection, retry once within a 4,000-ms total episode, then use manual recovery; valid newer full snapshots after gaps still recover immediately; see [MATCH_SYNC.md](../technical/MATCH_SYNC.md#snapshot-recovery-budget-recommendation) | Proposed; approval/sync schemas/browser/transport checks pending; no automatic socket reconnection or exact callback-timing guarantee |
| Replay capture format and limits | Lossless local authoritative changes, session capture without a duration cutoff, existing 64 MiB accounted wire/100,000-slot settings, and separately Proposed labelled resource-limited prefix access; preserve live play/results and previous complete replay; see [REPLAY.md](../technical/REPLAY.md#approved-local-lossless-capture--2026-11-27) | Local lossless representation Approved by Bader on 2026-11-27 conditional on exact-state and old-recording checks; resource tuning and partial-access exception retain Proposed status. Full-duration/browser/memory evidence is recorded separately; configuration alone establishes neither supported duration nor total-memory limits |
| Browser clock alignment | Four-timestamp exchange over the existing socket; bounded recent low-delay samples, startup calibration/periodic refresh, estimated server-clock deadline display, and separate logical match/replay time; see [TIMING.md](../technical/TIMING.md#browser-clock-alignment-recommendation) | Approved by Bader on 2026-10-10; implementation/countdown/input/latency checks pending; timing/snapshot schemas and measured error remain pending |
| Timer clock origins | Server-process monotonic ms for session deadlines; elapsed logical match ms starting at 0 for bombs/flames/protection; separate replay clock; fractions allowed; see [TIMING.md](../technical/TIMING.md#approved-timer-clock-origins) | Approved by Bader on 2026-10-10; synchronization/scheduling/implementation/checks pending |
| Player, room, match, and entity ID formats | UUID v4 players/rooms/matches with room_/match_ prefixes; per-match numbered bomb/flame/pickup IDs, stable and never reused within a match; preserve captured IDs; request/chat IDs use the separately [Approved scoped-counter contract](../technical/CONVENTIONS.md#approved-request-and-chat-identifiers); see [CONVENTIONS.md](../technical/CONVENTIONS.md#approved-player-room-match-and-entity-id-formats) | Approved by Bader on 2026-10-10; event/entity schemas, numeric request-cache budgets, implementation/checks pending |
| Visible player identification | Replace P1–P4 with unique nicknames/distinct characters and a separate Host label; retain internal UUIDs; see [GAME_RULES.md](GAME_RULES.md#approved-visible-player-identification) | Approved by Bader on 2026-10-10; supersedes earlier P1–P4 display approval; implementation/checks pending |
| Room chat rules | One shared channel including eliminated/results members; 200 visible characters/800 bytes, burst of three then one per 2,000 ms, latest 100 messages, new-room rematch history, safe input focus, and text-only rendering; see [approved rules](GAME_RULES.md#approved-room-chat-rules) | Approved by Bader on 2026-10-10; C3 [user-authorized implementation/checks](../technical/CHAT_CHECKS.md) cover the current room boundary; formal schema review, gameplay/rematch UI and input integration remain pending |
| Room assignment and full rooms | Quick play assigns the oldest eligible public waiting/countdown room or creates another; enforce deadline/capacity and duplicate-join rules in [GAME_RULES.md section 6](GAME_RULES.md#6-approved-room-assignment-and-full-room-behavior) | Approved by Bader on 2026-10-10; implementation/verification pending |
| Lobby discovery and codes | Every lobby shows a six-letter code; Quick play/Create lobby/Join by code/Copy code support public/private rooms; host controls visibility/map choice and transfers on departure; new code per rematch; invite links and searchable/browsable public room lists deferred; see [LOBBIES.md](LOBBIES.md) | Codes-only scope, code policy, host controls, and public-list deferral Approved on 2026-10-10; map defaults/lock and [16-candidate allocation limit/clean failure](LOBBIES.md#approved-code-allocation-tuning) Approved; protocol, implementation, and checks pending |
| Post-match flow | Shared rematch lobby retains the group; transition/reset preserves session identity and replay; Leave returns to prefilled nickname entry; delete finished server rooms after 60 seconds/when empty while retaining local results/replay; see [POST_MATCH.md](POST_MATCH.md) | Shared rematch, transition/reset, replay, Leave, and finished-room cleanup/integration Approved; protocol details Open; lobby timing remains Provisional |
| Rejoining and connection recovery | Use explicit manual rejoining with nickname/code drafts retained, normal admission/new UUIDs, and deferred automatic reconnection/session restoration; see [LOBBIES.md](LOBBIES.md#approved-connection-recovery). Completed results/replay remain local; no active-match reconnect | Manual recovery, results fallback, fresh-manual-join identity, and active-match restriction Approved by Bader on 2026-10-10; heartbeat/detection also Approved; remaining schemas Open; implementation/checks pending |
| Theme and design | Breaking Bad, Bombing Bad working title, shared industrial palette, smooth 2D sprites and top-down DOM presentation. The [viewport policy](../art/STYLE_GUIDE.md#approved-viewport-and-scaling) uses fullscreen live and replay stages with floating HUD and contextual chat | Initial visual/export contract Approved on 2026-10-10. Smooth 2D/top-down revisions Approved by Bader on 2026-10-29 and smooth chibi look confirmed for all assets on 2026-10-30. FHD target, typography, and shared art-sourcing workflow Approved on 2026-10-11. Fullscreen arena layout Approved by Bader on 2026-11-30. Mixed-asset acceptance and full visual/performance qualification remain pending |
| Character roster and assignment | Five confirmed characters; automatic free-character assignment, optional lobby/countdown selection, no room duplicates, match-start lock, and next-room preference fallback; see [ASSETS.md section 8](../art/ASSETS.md#8-approved-character-selection); keep 2–4 players per match | Approved by Bader on 2026-10-10; [shared catalog IDs](../technical/CONVENTIONS.md#approved-shared-character-map-and-power-up-ids) also Approved; implementation/checks and selection schemas pending |
| Map settings and use | Host chooses super meth lab or desert with cooking RV; different fixed wall layouts follow GAME_RULES.md section 7; section 9 records approved choice authority/defaults/lock and RV scenery | Settings, layout directions, host choice, defaults/lock, and non-interactive outside-grid RV role Approved by Bader; RV role approval recorded on 2026-10-10 in [section 9](GAME_RULES.md#cooking-rv-as-scenery); exact layouts Proposed and RV display placement/export Open; implementation/checks pending |
| Lobby environment and RV departure | Among Us-style Los Pollos Hermanos waiting scene; creator/current host picks the map; characters board the RV during the final three countdown seconds, it drives away, then players spawn in the selected arena; see [LOBBIES.md](LOBBIES.md#recommended-movement-and-departure-timing) | Direction, free walking/automatic boarding, and final-3,000-ms departure timing Approved by Bader on 2026-10-10; movement tuning/schemas, scene layout, asset sizes, implementation, and checks pending |
| Power-up appearances | Fulminated Mercury is the primary bomb-capacity pickup; Chili P, Blue Crystal, and visible Lily of the Valley complete the four-type set. Existing PNGs remain placeholders and `bomb_capacity.png` remains available as fallback | Finalized by user on 2026-11-08; production art pending |
| Future Lily of the Valley item | Poison-themed idea; discuss mechanics later | Consideration only; no owner, estimate, or implementation task assigned |
| Future Fulminated Mercury bomb pickup | Possible replacement for the current bomb-capacity pickup appearance | Consideration only; replacement undecided, no task scheduled; required +1 capacity effect retained |
| Future Ricin power-up | Possible poison effect and cigarette-themed icon | Consideration only; visual reference and mechanics undecided, no task scheduled |
| Future methylamine barrel obstacle | Honey-labelled barrel on the map | Consideration only; appearance, collision/destructibility undecided, no task scheduled |

## 6. Technical direction: confirmed decisions and proposals

**Confirmed team decisions:** The server is authoritative. Player/room IDs are
server-generated UUIDs, positions use `x`/`y` from the top-left (`x` right,
`y` down), all timers use ms, and messages use `namespace:event`. The contract,
examples, reasons, and remaining details are recorded in
[docs/technical/INTERFACES.md](../technical/INTERFACES.md). Coordinate units/anchors
were separately Approved by Bader on 2026-10-10. Payload schemas and remaining
gameplay policies are not approved by the core conventions.

**Technology/setup approved by Bader on 2026-10-09:** JavaScript ES modules,
Node.js 24 LTS, `ws` on the server/native browser `WebSocket`, Vite, npm with a
committed lockfile, Rel3c pinned to a Git commit, and Node's built-in rule/server
test runner. The assignment permits these dependencies/tools. The initial server
uses one authoritative Node process with in-memory rooms/matches. Vite proxies
`/ws` during development; Node serves the built frontend and WebSockets from one
origin for deployment. Details/reasons are recorded in
[docs/technical/ARCHITECTURE.md](../technical/ARCHITECTURE.md#confirmed-technology-and-setup).
**Language superseded on 2026-10-11:** Bader approved
[TypeScript with strict checking](../technical/ARCHITECTURE.md#approved-typescript-adoption)
for first-party client/server/shared code, tests, and executable configuration.
The other stack choices remain Approved. Minimal JavaScript startup/transport is
implemented with recorded checks; TypeScript migration/tooling and complete
game qualification remain pending. Language approval does not replace runtime
message validation or the assignment's acceptance conditions.

The supporting implementation approaches below remain proposals where not covered
by those decisions:

- **Authoritative server (confirmed):** Own lobby timing, map generation, movement validation,
  bombs, damage, power-up outcomes, and match results. Clients send intentions.
- **WebSocket transport (selected):** Use `ws` on Node and native browser WebSocket
  with room-scoped messages for chat, inputs, and authoritative
  game updates. Follow the [Approved JSON/version envelope](../technical/CONVENTIONS.md#approved-message-encoding-and-protocol-version)
  and compatibility feedback; agree remaining event schemas/ID details before integration.
- **Shared gameplay rules:** Keep rules independent of DOM and networking so they
  can be tested and reused by the server and any client prediction work.
- **Rel3c client:** Render stable keyed entities, update affected bindings, and use
  the framework's lifecycle and scheduling. Introduce no competing elapsed driver
  for a simulation already driven by Rel3c.
- **Separate schedules:** Server simulation, network delivery, and client rendering
  have separate rates. Follow Approved simulation/publication/movement-display
  policies; prototype and measure control feel before validating their initial tuning.
- **Stable framework dependency (selected):** Install Rel3c through npm from its Git
  repository at an exact commit; choose the SHA and verify its public entry during
  setup. Review and deliberately adopt framework fixes. Existing capabilities are
  starting points, not proof of
  game performance or network synchronization.
- **Browser qualification:** Test Chrome and Firefox early. Record exact supported
  environments. Background rendering follows browser behavior; authoritative
  matches continue on the server.

Exact version pins, startup/configuration details, and the hosting provider
remain setup follow-ups. Module signatures, protocol details, maps, and remaining
session policies still need agreement. Qualify the selected stack from a clean checkout and in
Chrome/Firefox; dependency permission needs no additional evaluator approval.

## 7. Ownership and milestone gates

Coding assignments below are Approved by Bader on 2026-10-11; see
[ARCHITECTURE.md](../technical/ARCHITECTURE.md#coding-ownership-recommendation) for
shared-file maintainers and reviewers. The three-person sprite split is confirmed.

| Owner | Primary responsibility |
| --- | --- |
| Bader (Player 1) — project lead | Priorities, reviews/integration, game display/controls, replay, character sprites, performance |
| Qasim (Player 2) | Map-generation rules, movement/collision, bombs, damage/lives, power-ups, match outcome; icons and equipment sprites |
| Hussain (Player 3) | Name-entry/waiting/chat screens using Rel3c; server sessions, rooms, WebSockets, countdown, disconnects; map artwork |

All three prepare assets in parallel using the same visual brief. Each owner
maintains their group's checklist and source records in docs/art/ASSETS.md; Bader
coordinates consistency. Review samples from all groups together by Day 4;
each group's required files are due Day 7. Include asset work in every owner's
time estimates.

| Milestone | Exit gate |
| --- | --- |
| M0 — Team agreement | Review this draft; record deadline/capacity, ownership, start-rule clarification, initial rules, framework version, protocol responsibilities, and the visual brief/asset task owners. |
| M1 — Multiplayer foundation | Two separate sessions join, chat, move, and see synchronized positions through Rel3c using placeholders; a sample sprite set is checked in-game and an initial performance trace is captured. |
| M2 — Playable match | Shared safe map, movement/collision, bombs, life loss, elimination, and winner work together. |
| M3 — Planned features complete | Required power-ups, resolved lobby behavior, 2–4-player scenarios, agreed disconnect/outcome behavior, and basic post-match replay pass. |
| M4 — Submission ready | Repeated matches, four-player stress testing, browser/replay checks, agreed visual assets integrated, source attribution recorded, clean setup, performance evidence with recording enabled, and requirement walkthrough pass. |

Use [PROJECT_PLAN.md](../planning/PROJECT_PLAN.md) for parallel task ownership and target gates:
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
3. Complete the shared Breaking Bad visual brief and sprite checklist for the confirmed three owners.
4. Estimate capacity including asset work and assign milestone dates.
5. Write a small architecture/message contract with input and state examples.
6. Create and assign M1 tasks; schedule its demonstration before expanding the backlog.

Record future changes with the decision, reason, owner, and impact on scope/date.
