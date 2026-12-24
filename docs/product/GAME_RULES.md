# Game rules and lobby policy

**Decision status:** Mixed — Approved gameplay/map/session choices;
Provisional lobby timing; Proposed/Open remaining rules.
**Implementation status:** Not started; verification pending.
Use the [decision status guide](../planning/OPEN_DECISIONS.md#decision-status-guide) for labels.
The lobby policy below was approved by Bader on 2026-10-09 for provisional
development. Evaluator clarification is still required before R04 sign-off.
Bombs, lives, upgrades, outcomes, and active-match departures in section 5 were
approved by Bader on 2026-10-10, including the five-minute match limit below.
They are agreed rules, not implemented or
playtested behavior. Movement and controls in section 4 were approved by Bader
on 2026-10-10. Shared map rules and distinct layout directions in section 7 were
also approved on 2026-10-10. Room assignment and full-room behavior in section 6
were approved on the same date. Section 9 records Approved host map choice,
defaults, lock timing, and the Approved non-interactive outside-grid RV role. Section 10 records
Approved starting-corner assignment; section 11 proposes exact wall layouts.
Other remaining decisions are listed in
[OPEN_DECISIONS.md](../planning/OPEN_DECISIONS.md).

**Maintainers under the Approved coding split:** Qasim maintains gameplay rules;
Hussain contributes lobby/session rules. Bader owns decisions and evaluator follow-up.
See [INTERFACES.md](../technical/INTERFACES.md) for multiplayer conventions and draft payloads.

**2026-12-24, Proposed:** [GAME_MODES.md](GAME_MODES.md) adds the Bad Blood mode.
Classic follows this document, except that a match also ends once
[only bots are left](GAME_MODES.md#playing-with-bots). [Section 13](#13-proposed-update-2026-12-24)
changes the wait, movement, damage, outcomes and departures. The game already plays
by it; sections 1, 4 and 5 keep the Approved text until Bader decides.

## 1. Selected provisional lobby policy

**Decision status:** Provisional — selected by Bader on 2026-10-09; evaluator
clarification required before R04 sign-off. The live server currently waits 60 s
instead of 20 s and has a Ready button ([Proposed](#13-proposed-update-2026-12-24)).
**Implementation status:** Supplied-time wait/countdown phase/deadline transitions
are implemented for admission and checked independently and through sockets;
[evidence](../technical/LOBBY_ADMISSION_CHECKS.md). Countdown expiry closes admission
and marks the room playing. The waiting page displays the numeric countdown from the
server deadline and the Approved clock estimate, checked with separate Chrome and
Firefox sessions ([record](../technical/LOBBY_ADMISSION_CHECKS.md#waiting-page-player-count-room-code-and-countdown)). The C4 audit on 2026-10-16
added the full supplied-time transition matrix, forged-client-message, stale-maintenance
and late-joiner checks, and re-ran separate Chrome and Firefox sessions against the real
server ([record](../technical/LOBBY_ADMISSION_CHECKS.md#c4-shared-countdown-audit)).
**2026-12-23:** the live orchestrator, which had started the countdown as soon as a
second player joined, now follows the table below. `room:update` carries
`waitEndsAtMs` so every client shows the same wait
([tests](../../tests/server/live-play.test.ts)). **The evaluator's
answer has not been received**, so R04 is not signed off and the policy stays Provisional.

The server owns room membership, phase, timer deadlines, and match start.
Browser timers only display remaining time; they cannot start a match.

| Situation | Selected behavior |
| --- | --- |
| No players or one player waiting | No waiting/countdown timer runs. With one player, show “Waiting for another player.” |
| Second player joins | Start a 20,000 ms waiting period so more players can join. |
| Third player joins during the wait | Keep the existing waiting deadline. |
| Fourth player joins during the wait | End the wait and immediately start a 10,000 ms shared countdown. |
| Waiting deadline arrives with two or three players | Start the 10,000 ms shared countdown. |
| A player joins during countdown | Admit them if fewer than four players are present; preserve the existing countdown deadline. A fourth arrival after the waiting deadline does not restart or shorten the countdown. |
| A player leaves during waiting/countdown, with at least two remaining | Preserve the active timer and its deadline. |
| Membership drops below two during waiting/countdown | Cancel the active timer and clear its deadline. Return to waiting without a timer. Start a fresh 20,000 ms waiting period when a second player joins again. |
| Countdown deadline arrives | The server starts the match with the current two to four players and closes admission to that match. |
| A fifth player tries to join | Assign another eligible room or create a lobby under approved section 6; never admit a fifth participant. Resource limits and error fields remain open. |

Joins and departures do not extend an active deadline unless membership drops
below two and a later second-player arrival begins a fresh wait. A waiting-room
disconnect counts as a departure. Active-match disconnects/leaves follow the
approved forfeiture/no-reconnect policy in section 5.

**Reason:** Starting the wait when the second player joins gives every eligible
group the same opportunity to fill the room. Keeping timers when at least two
players remain avoids repeated delays from departures while a match is playable.

**Impact:** Hussain can develop the room transitions against this explicit policy;
all clients display the server's phase/deadline. Keep the transition logic
independently testable so evaluator feedback can change it without rewriting
screens, transport, or game rules. Browser clock alignment is
[Approved in TIMING.md](../technical/TIMING.md#browser-clock-alignment-recommendation);
exact timing/payload schemas and integration checks remain pending.

## 2. Evaluator clarification

**Owner:** Bader. **Due:** Before final lobby-policy approval and R04 sign-off.
The assignment allows two to four players but describes delayed starts for more
than two; neither that wording nor this decision establishes evaluator approval.

Suggested question; it has not been sent or answered:

> The assignment allows 2–4 players but describes delayed starts for more than
> two. May we start the 20-second waiting period when the second player joins,
> then start a 10-second countdown with two or three players when that wait
> expires? If four players join sooner, may we begin the countdown immediately?

Also confirm that a fourth arrival after the waiting deadline can join the
existing countdown without resetting it. Record the evaluator's answer here,
including date, required changes, and affected checks. Keep the selected policy
labelled provisional until that answer is received.

## 3. Lobby implementation acceptance checks

**Proposed implementation owner:** Hussain. **Reviewers:** Bader and Qasim.
**Dependencies:** Implemented setup on the selected stack in ARCHITECTURE.md,
agreed room message fields and clock
synchronization. Tests can use supplied logical time and membership changes;
they do not require finished game rules or artwork.

These were planned checks. The C4 results for all but the last bullet are in the
[C4 audit record](../technical/LOBBY_ADMISSION_CHECKS.md#c4-shared-countdown-audit); the
comparison with the evaluator's clarification cannot happen until it is received:

- Zero/one player produces no active deadline; the second arrival starts one
  20,000 ms waiting period.
- A third arrival does not reset the wait. A fourth arrival during the wait
  replaces it with one 10,000 ms countdown.
- Two and three players start countdown when the waiting deadline arrives.
- Countdown joins, including a fourth arrival after the wait expires, preserve
  the countdown deadline; a fifth player is not admitted.
- Departures leaving at least two preserve the deadline. Departures leaving
  fewer than two cancel it; a later second arrival starts a fresh wait.
- Cancelled/replaced timer callbacks cannot start a match. Countdown completion
  starts exactly one match and stops further admission to it.
- Separate clients display the same phase/deadline and enter the same match;
  verify two-, three-, and four-player cases and joins/leaves during countdown.
- Compare the final implementation with the evaluator's clarification before
  marking R04 complete.

## 4. Approved movement and controls

**Decision status:** Approved by Bader on 2026-10-10.
**Implementation status:** Live authoritative movement and player collision are
implemented. The 3 tiles/second base speed and up to 0.2 tile of corner assistance
remain the approved starting values for playtesting. The 2026-11-30 user decision
adds solid contact between active combat participants.

**Owners:** Bader handles input/display, Qasim handles authoritative
movement/collision, and Hussain delivers intentions/results. All three review.
Dependencies: Approved position units/anchors and an agreed input contract in INTERFACES.md,
plus implemented setup. Placeholder maps/art are enough for the initial check.

| Choice | Approved behavior | Reason |
| --- | --- | --- |
| Movement style | Continuous movement through a tile-based map, with immediate start/stop and no acceleration or sliding | Smooth control while preserving predictable obstacle/bomb cells |
| Controls | WASD or arrow keys to move; Space places one bomb per fresh press | Both movement layouts are available; holding Space never repeats bomb requests |
| Direction priority | Four cardinal directions only. The most recently pressed held movement key wins; when released, fall back to the most recent remaining held key | Predictable turns/opposing-key behavior without diagonal speed changes |
| Initial speed | 3 tiles per second, equivalent to one tile in about 333 ms | Approved tuning baseline; verify escape paths with the agreed bomb timing/range |
| Combat player collision | Active, living, connected participants block one another using centered 0.7 × 0.7 tile axis-aligned squares | Contact at the edge is allowed. Players stop at contact, move away freely, and cannot push each other |
| Terrain and bomb movement footprint | The live terrain, boundary and bomb sweep uses the centered 0.5 × 0.5 tile square described below | Preserves the live clearance and bomb exit allowance. All footprints are independent of sprite dimensions |
| Corner assistance | At a blocked corridor entrance, allow alignment toward the adjacent clear corridor's centerline when the perpendicular offset is at most 0.2 tile | Reduces frustrating turns that require exact positioning; threshold needs playtesting |

**Implementation note, 2026-11-07:** User-requested terrain tuning introduced
the 0.5-tile footprint for wall, block, boundary and bomb movement, including
bomb exit allowances. The centered 0.7-tile flame hurtbox was retained.
Assistance spends up to 0.2 tile of sideways travel to reach the clear corridor
edge, then uses the remaining distance in the requested direction. The sweep
checks both legs. Bader's review of terrain tuning and native play feel is pending.

**Implementation follow-up, 2026-11-09:** A further user request adds soft
recentering within 0.16 tile in lanes enclosed on both sides and a 140 ms
buffer for an early perpendicular turn. Alignment spends at most 20% of each
step's movement distance. While the requested opening is closed, the buffer
permits up to 0.42 tile of swept travel along the previous heading, checking
the requested passage as it goes. Releasing movement clears the buffer.
Movement remains continuous and collision checked against walls, blocks and
bombs; the damage hurtbox remains 0.7 tile. These are implementation tuning
values requested by the user, with Bader's native play feel review pending.

**Combat contact, 2026-11-30:** Temporary damage protection leaves the player
body solid. Eliminated and forfeited players cease to block. Combat contact
applies to ordinary travel, alignment and buffered turns. Same-direction
movement can maintain separation, and players moving toward one another stop
at contact. The lobby retains its existing movement rules. The server owns all
movement and applies the [combat contact resolution](../technical/MOVEMENT_CHECKS.md#solid-combat-player-collision-2026-11-30)
to each fixed step.

**Impact:** Input, rule tests, live display, and replay must follow this agreement.
Network coordinate units/anchors are separately Approved in INTERFACES.md:
tile units, fractional collision-body centers, and browser-only top-down
conversion per [Bader’s 2026-10-29 visual revision](../art/STYLE_GUIDE.md#approved-top-down-presentation--2026-10-29).
Exact map wall layouts and display smoothing remain separate
decisions. Movement delivery timing/expiry is separately Approved
in INTERFACES.md. Record playtest-driven changes to the
approved starting values here with their reason and affected checks.

Corner assistance must be calculated by the server. Check the alignment path and
destination corridor for collisions; spend the normal movement-distance budget
on alignment first, then on travel in the requested direction. Do not teleport,
increase total speed, cross obstacles, or continue alignment after input stops.
Use collision sweeps or bounded movement steps so faster upgrades cannot skip
through obstacles. The fixed 60-step server interval is separately Approved in
INTERFACES.md; catch-up/overload is also Approved there. Network timing has a
separate [Approved policy](../technical/MATCH_SYNC.md#network-publication-recommendation).

Use the server's logical elapsed time to calculate travel distance. Clients send
direction intentions, never authoritative positions or elapsed time. Display
authoritative movement through stable Rel3c DOM nodes; any visual smoothing must
not advance gameplay or change collision timing. Smoothing/prediction policy is
[Approved in MATCH_SYNC.md](../technical/MATCH_SYNC.md#movement-display-recommendation),
with implementation/latency checks pending.

Use a focusable arena input scope through public Rel3c handlers. Clear held keys
and send a stop intention on arena focus loss, chat focus, window blur, or hidden
document; returning to play requires a new key press. Ignore gameplay shortcuts
in text fields/composition and preserve browser shortcuts. Prevent arrow/Space
scrolling only while handling gameplay keys in the focused arena. Delivery timing,
stale-input expiry, and keyboard fallback are Approved in
[TIMING.md](../technical/TIMING.md#approved-movement-delivery);
implementation and network/browser checks remain pending.

Rel3c's inspected public guide provides `onKey` snapshots with ordered held keys,
physical `code`, `repeat`, and reset notifications. Re-check the chosen framework
commit before integration. Prefer physical key codes for WASD, with an agreed
fallback when code is unavailable. Browser semantics:
[physical key codes](https://developer.mozilla.org/en-US/docs/Web/API/KeyboardEvent/code)
and [automatic key repeat](https://developer.mozilla.org/en-US/docs/Web/API/KeyboardEvent/repeat).

**Planned acceptance checks:**

- Equivalent authoritative movement at different browser frame rates; normal
  movement covers 3 tiles in 1,000 ms of unobstructed server time.
- Every key combination follows last-pressed priority; release restores the
  remaining direction, and releasing all movement keys produces a stop.
- One bomb request per fresh Space press, including when held/repeated; repeat
  events do not change direction priority.
- No penetration into walls, blocks, bombs or other active players, including
  at maximum upgraded speed. Verify blocking, separation and contested paths.
- Turns work near corridor centers within the assist threshold; assistance never
  crosses obstacles or exceeds the distance budget. Outside the threshold,
  blocked movement stays blocked.
- Chat/focus/blur/hidden transitions clear input and prevent stuck movement;
  check actual keyboard behavior in Chrome and Firefox.
- Two real clients receive the same positions; verify the initial-bomb escape
  routes after map/bomb decisions are approved.

## 5. Approved bombs, lives, upgrades, and outcomes

**Decision status:** Approved by Bader on 2026-10-10.
**Implementation status:** Experimental authoritative rules exist; full integration
and gameplay qualification remain pending.
This adopts the recommendation prepared on
2026-10-09 for the section 2 gameplay decisions in OPEN_DECISIONS.md.
The numbers below are approved initial
settings; balance and escape safety still require testing. This approval covers
the rules and processing order below; movement is approved separately in section
4. Exact map wall layouts, message schemas, and network rates remain pending;
the fixed server interval and catch-up/overload policy are separately Approved.

**Reason:** Predictable bomb blocking, one-hit protection, reproducible random
drops, and whole-step outcome resolution give every client one consistent result.
In-place recovery and forfeiture on departure keep the initial rules manageable.
**Impact:** Replace the earlier safe-respawn suggestion with in-place recovery;
use these settings/rules in gameplay, live updates, and replay. Update any tuning
deliberately with its reason and affected checks; approval does not establish
measured balance, performance, or completion of R07–R13.

**Proposed implementation owner:** Qasim for rules; Hussain for delivering
departures and authoritative results; Bader for input/display and replay.
**Reviewers:** All three. **Dependencies:** Agreed movement, map escape routes,
position units, simulation scheduling, and message/data boundaries. Rule checks
can use supplied time, seeded randomness, and placeholder maps independently.

### Starting values

| Setting | Approved initial value | Reason / check |
| --- | --- | --- |
| Bomb fuse | 3,000 ms | Gives new players time to leave an initial blast; check all corner routes with the actual movement/collision rules |
| Flame lifetime | 500 ms per explosion | Visible hazards with short occupancy; damage timing belongs to server state |
| Initial bomb capacity | 1 placed, unexploded bomb | Simple opening; explosion flames do not consume bomb capacity |
| Initial flame range | 1 cell beyond the bomb in each cardinal direction | Predictable initial escape area; the bomb's own cell also burns |
| Starting lives | 3, as required | Losing the third life eliminates the player |
| Match limit | 300,000 ms (five minutes) of logical match time | Starts at arena gameplay time 0; resolve the final step before applying timeout outcome |
| Damage protection | 1,500 ms after a qualifying hit | Longer than one flame lifetime; overlapping flames cannot instantly consume all lives |

The approved movement baseline is 3 tiles/second. These bomb timings are intended
to work with that baseline, but only map/escape tests can establish survival.
Keep settings in one authoritative rules configuration, with a rules version
captured for each match. Match deadlines use logical ms; visuals never trigger
an explosion or damage.

### Placement, collision, and explosion propagation

- Place at the player's current authoritative cell using the agreed coordinate
  mapping. Reject placement for eliminated/disconnected players, insufficient
  capacity, an existing bomb, or a non-walkable cell. A fresh press sends one
  intention; duplicate delivery never places a second bomb.
- Save owner, placement/explosion times, and the player's current range on the
  bomb. Later range upgrades do not enlarge already placed bombs. Capacity is
  freed when the bomb detonates. Placed bombs remain after their owner loses a
  life, is eliminated, or departs.
- Bombs block movement. Each player whose collision body overlaps a bomb when
  it is placed may leave it; that individual exemption ends once their body
  fully clears the bomb cell. Other players cannot enter, and cleared players
  cannot re-enter. This test is between each player's terrain movement
  footprint and the bomb cell.
- Flames spread in four cardinal directions with no diagonals. Map edges and
  fixed walls stop a ray without burning the wall. The first intact block burns,
  is destroyed, and stops that ray. A bomb cell burns, immediately triggers that
  bomb, and stops the incoming ray; the triggered bomb produces its own rays.
- A bomb placed in existing flames detonates during the same simulation step.
  Each bomb detonates at most once, including when reached by several rays.
  Compute chain reactions with a work queue, not recursive calls.
- All bombs detonating in the same step use the same block/wall layout and bomb
  positions captured before that step's explosions. A bomb in that snapshot
  still stops an incoming ray even if it has already detonated in the work queue;
  do not detonate it twice. Remove destroyed blocks after all rays/chains
  have been calculated. A block destroyed in an earlier step no longer blocks
  a later explosion. This explicit rule prevents bomb-processing order from
  deciding whether a simultaneous blast passes through a block.
- Give every explosion its own flame lifetime. Overlapping flame cells remain
  dangerous until the last covering explosion ends. No extra damage is caused
  by the number of rays or explosions covering a player.

### Damage, recovery, and elimination

**Selected behavior:** Lose one life and recover in place with visible protection;
do not teleport on a non-final hit. This replaces the earlier unapproved
safe-respawn suggestion. It avoids selecting an occupied/dangerous respawn cell
and keeps movement continuous.

- A living, unprotected player touching flames takes one hit, loses exactly one
  life, and receives protection until `hitTimeMs + 1500`. Damage includes crossing
  already-active flames during movement, not only ending the step inside them.
- Flames damage every exposed player, including the player who dropped the bomb.
  Bomb ownership and the placement exit allowance grant no damage immunity;
  normal timed protection still applies.
- Protection prevents flame damage. Walls, blocks, bombs and active players
  still block movement. Show blinking/a clear marker; protected players can move, place bombs,
  and collect available upgrades under the normal rules.
- While `matchTimeMs < protectedUntilMs`, overlapping/new flames cause no further
  life loss. When protection expires, touching active flames can cause a new hit.
  This is a timed protection policy, not permanent immunity to an explosion ID.
- Losing the third life sets zero lives and eliminates the player immediately.
  Elimination disables movement, bomb placement, and pickups. Retain identity
  and final stats for results/replay. Do not drop upgrades on death; that is
  deferred bonus scope.

**Clarification approved by Bader on 2026-10-17:** Bombs can damage their dropper
as well as other players. **Reason:** Every exposed player faces the same blast
hazard. **Impact:** The existing owner-independent server damage loop follows
this rule. Focused regression coverage is in
[match.test.ts](../../tests/game/match.test.ts): a placed bomb hits four exposed
players including its dropper, respects post-hit protection, and draws when all
four lose their final life. Browser/multiplayer and replay checks remain pending.

### Upgrade spawning and effects

| Setting | Finalized powerup value (user request, 2026-11-08; supersedes initial balance) |
| --- | --- |
| Drop chance | 20% for two players, 25% for three, 30% for four, using match-start count throughout the match |
| Type distribution | Conditional on a drop: Fulminated Mercury 30%, Chili P 30%, Blue Crystal 20%, Lily of the Valley 20%; exclude a positive upgrade only when all living players are capped and renormalize weights |
| Bomb capacity | Fulminated Mercury: +1 simultaneous bomb; maximum 4 |
| Flame range | Chili P: +1 cell in each cardinal direction; maximum 5 |
| Speed | Blue Crystal: +15% of original base speed per pickup, added rather than compounded; maximum two upgrades (+30%) |
| Poison | Lily of the Valley: 4 seconds, 20% slower movement and −1 range on bombs placed during the effect (minimum 1); another pickup refreshes duration without stacking |
| Life-loss behavior | Retain upgrades until match end |

For the approved 3 tiles/second baseline, speed pickups give 3.45 and 3.9
tiles/second. Recalculate from the chosen base speed if section 4 changes;
collision checks must remain correct at the maximum speed.

The server makes one seeded drop/type decision per destroyed block, including
blocks hit by several explosions. Process destroyed blocks in stable ID order
so random-generator calls are reproducible. Keep a pending drop hidden until no
flames cover its cell, then publish the pickup; extending the flames delays its
appearance. Existing visible pickups touched by new flames are destroyed before
pickup resolution. New drops cannot be collected during their destroying blast.

Each pickup has one authoritative collector. If multiple eligible players touch
it in the same step, choose the one nearest its cell center; break an exact tie
by stable player-ID order. Multiple players can touch the same pickup while
their collision squares remain separated. At the upgrade cap, consume the pickup without an
extra effect. Positive upgrades last until elimination or match end. Bomb range is
captured on placement. All four visible pickup types, effects, and poison expiry
are resolved by the server and included in authoritative snapshots. New matches
start with base stats and no active pickups. Death drops remain excluded.

### Simultaneous outcomes and departures

Apply all damage/eliminations and departures for a step before deciding its
outcome. Exactly one remaining living, connected participant wins; zero means a
draw. Players with one/two remaining lives and active protection still count.
With two or more eligible survivors, play continues until the five-minute limit
below. Never announce a winner while processing the first of several simultaneous hits.
Once final, freeze the match result and stop gameplay; leftover bombs cannot
change it. Replay retains the authoritative final state and result.

**Approved initial-release policy:** A detected active-match disconnect or explicit
leave forfeits the player immediately: eliminate them, clear held input, and
retain their placed bombs until the match ends. No active-match reconnect/grace
period is allowed initially; a retry joins a future match under the eventual
room policy. Tell the remaining players that the participant left. Transport detection
follows the [Approved heartbeat policy](../technical/TIMING.md#approved-heartbeat-and-disconnect-detection);
a quiet connection alone must not instantly count as a detected departure.

### Approved five-minute match limit

**Approved by Bader:** 2026-10-10. **Decision status:** Approved.
**Implementation status:** Pure supplied-time display helpers implemented and
Node-checked; rule/server/HUD/replay integration and browser checks pending. See
[the timer component record](../technical/MATCH_TIMER_DISPLAY.md).

Each combat match lasts at most **300,000 ms (five minutes) of authoritative
logical match time**. Start the limit at initial arena state/time 0, after the
lobby countdown and RV departure. The same fixed limit applies to both maps and
two/three/four-player matches; a fresh rematch resets its clock and limit.
This selection adds a timer only; random bomb rain, falling blocks, and sudden-death
hazards are outside the selected initial-release rule.

- End earlier when one eligible participant remains, or none remain, under the
  existing winner/simultaneous-elimination rules.
- Resolve the step that first reaches the limit in the usual order: departures,
  intentions/movement, bombs/chains, damage, and pickups. Then evaluate the result:
  one eligible survivor wins; zero is a simultaneous-elimination/departure draw;
  two or more means **Draw — time expired**. At 60 fixed steps/second, timeout is
  the end of step 18,000, at match time 300,000 ms.
- A last-step explosion/departure that leaves one survivor takes precedence over
  the timeout draw. Do not choose a winner by remaining lives, pickups, or host
  status. Timeout preserves survivors' actual lives/positions/elimination flags.
- Freeze the result, final state, and match clock; run no further combat steps or
  bomb detonations. Publish one authoritative final result with its actual end
  time and reason. Late commands cannot reopen gameplay.
- Show a **5:00** remaining-time display in the HUD, reaching zero from the
  authoritative logical match time. Clamp the display at zero and round positive
  remaining milliseconds up to whole seconds for `MM:SS`. At displayed zero, the
  browser waits for the server's final result. Individual clients cannot pause
  the match or extend its logical time limit. Wire fields and remaining visual
  details still need agreement; the rule selects no additional warning mechanic.
- Include the limit in initial match configuration and capture the actual final
  time, state, and outcome/reason for replay. Early wins have shorter recordings;
  playback does not wait until five minutes or use a live deadline. A gameplay
  duration bound does not prove that a recording fits its data/action budget.

**Display rounding approved by Bader on 2026-10-16:** Calculate exact remaining
milliseconds first, then round up to whole seconds only for display. Reason:
retain `00:01` while any time remains; show `00:00` at/after the supplied limit.
This applies to supplied live, frozen-final and captured replay times without
changing authoritative timing or outcome rules. Impact: the client adapter is
Node-checked; validated time/config delivery, HUD/replay integration and browser
checks remain pending. See [examples and checks](../technical/MATCH_TIMER_DISPLAY.md).

**Reason/impact:** Prevent stalled matches from continuing indefinitely while
keeping the selected bomb, movement, fixed-map, and three-life rules. Five minutes
is the approved initial value; balance and recording/performance capacity still
need playtests. Use the Approved logical clock and catch-up policy, so overloaded
server wall elapsed can exceed five minutes without advancing unexecuted gameplay.

**Owners under the Approved coding split:** Qasim implements timeout/outcome rules;
Hussain schedules/delivers the final authoritative state; Bader displays the timer,
time-expired result, and replay. **Reviewers:** All three. **Dependencies:** Agreed
initial-config/outcome schemas, fixed-step scheduling/publication, HUD integration,
and capture completeness. The [final outcome record recommendation](../technical/MESSAGES.md#final-match-outcome-recommendation)
is Proposed; its exact fields/reasons/end-time encoding still await approval.
**Acceptance when implemented:** Check the step before,
exactly at, and after the deadline; last-step winner/draw precedence; two/three/four
survivors drawing with lives intact; early finishes; frozen leftover bombs and
late inputs; fresh rematches; four clients including hidden tabs; and offline
replay of the final time/reason/state. The
[in-game menu verification record](../technical/IN_GAME_MENU.md#verification)
tracks the match and replay cases exercised for consensual pause.

### Consensual multiplayer pause

**Authorized in the in-game menu request:** 2026-12-03. The original timer policy
prohibited individual clients from pausing or extending a live match. The team
policy now lets the server suspend logical combat once every eligible participant
accepts. The five-minute logical limit and outcome precedence still apply.

Any connected, living player can request a pause once per 30 seconds, with an
automatic yes vote. Each other connected, living participant gets one vote.
One request can be active per match. A decline, a change in eligible participants,
the end of the match, or expiry after 15 seconds closes it. Combat runs while
players vote. Host status carries the same voting rights as other participants.

After unanimous approval the server freezes combat at the simulation boundary.
Movement, bombs, flames, damage and protection, pickups, and the match timer
share the frozen logical clock. Chat, connections, and departure rules continue.
The existing forfeiture outcome can end the match during the freeze. Any eligible
participant can start the three-second resume countdown. The server also starts
it after 60 seconds of pause. Fresh gameplay input is required on return.
These initial durations are configurable. See the [implementation and checks](../technical/IN_GAME_MENU.md).

### Simulation order and planned checks

Within each authoritative step: expire ended protection/flames; apply ordered
departures/intentions and movement; calculate due bombs and complete chains;
resolve one damage result per eligible player; remove burned pickups and reveal
eligible pending drops; resolve pickups; then decide the outcome and publish.
Use the pre-explosion terrain/bomb positions for all blasts in that step. Reject
commands for participants already eliminated by a departure, and do not apply pickups to
players eliminated by that step's damage. A 60-step-per-second fixed interval and
step-boundary deadline handling are Approved in
[TIMING.md](../technical/TIMING.md#approved-server-simulation-interval);
implementation/profiling remain pending. Retained bounded catch-up work with an
emergency backlog cap is separately Approved in
[TIMING.md](../technical/TIMING.md#approved-server-catch-up-and-overload). Browser frames never drive these rules.
Separating fixed simulation steps from rendering supports repeatable behavior:
[Fix Your Timestep!](https://gafferongames.com/post/fix_your_timestep/).

Remaining acceptance checks for the approved rules, beyond the focused damage
coverage above:

- Every agreed map/corner permits escaping an initial bomb using the base speed
  and real collision body; check other players and placer-exit behavior.
- Capacity counts unexploded bombs, rejects excess/duplicate requests, and frees
  on detonation. Bomb range is captured at placement.
- Walls, blocks, bombs, overlapping flames, and chained/simultaneous explosions
  obey the propagation rules; each bomb/block is processed once. Reverse the
  internal bomb iteration order and obtain the same blast/damage results.
- One protected/unprotected player under several rays loses the agreed number
  of lives; test exactly at protection expiry and while crossing active flames.
- Upgrades survive non-final hits, respect caps and maximum-speed collision,
  spawn once per block, wait for flames to clear, and have one collector.
- Equal seeds plus equal timed/ordered inputs produce the same drops, damage,
  entities, and results. Draws/winners are decided after all same-step deaths.
- Explicit leave/detected disconnect removes input and forfeits the player;
  existing bombs persist during continuing play. One/zero survivors produce the
  agreed outcome; results never change after finalization.
- At 300,000 ms, the completed final step yields one survivor as winner, zero as
  the existing draw, or two/three/four as a time-expired draw. Test final-step
  bombs/departures, unchanged survivor lives, no later simulation, rematch reset,
  and synchronized HUD/results/offline replay under the match-limit policy.
- Two and four real clients agree on these results. Replay without a live server
  matches bombs, flames, pickups, lives, and outcome. Check visual protection
  and demanding overlapping explosions in Chrome/Firefox, then tune numbers
  using playtests and the required performance measurements.

## 6. Approved room assignment and full-room behavior

**Decision status:** Approved by Bader on 2026-10-10.
**Implementation status:** Waiting-room selection, synchronous admission,
four-player capacity, repeated-join safety, and empty-waiting-room cleanup
implemented/checked in the user-authorized 2026-10-12 slice; see
[the check record](../technical/ARCHITECTURE.md#server-join-and-room-updates-check).
The later user-authorized lobby slice implements/checks public/private selection,
codes, reserved capacity/names and due wait/countdown admission deadlines;
[evidence](../technical/LOBBY_ADMISSION_CHECKS.md). Full lobby/gameplay integration
remains pending. The provisional lobby policy
in section 1 and approved active-match departure policy in section 5 remain the
sources for timing and forfeiture; this decision does not change either.

**Task:** Implement where a new player goes after pressing Join, including a fifth
arrival and arrivals near countdown expiry.
**Proposed implementation owner:** Hussain. **Reviewers:** Bader and Qasim.
**Dependencies:** Selected setup, nickname validation, identified connections,
and an agreed join/response schema. Selection tests can use example rooms and
supplied server time without finished gameplay, artwork, or a live socket.

### Approved player experience

Use automatic assignment: the player enters a nickname and presses Join, then
sees the assigned waiting room, its members/count, and any shared countdown.
The 2026-10-10 [lobby discovery decision](LOBBIES.md) scopes this automatic path
to Quick play/public rooms. All lobbies show shareable codes; explicit code
joins target that room and return an error rather than assign elsewhere.
The server chooses the oldest eligible room with a free slot. If none exists,
create a room and admit the player there. In Quick play, a full candidate directs
the new player to another eligible public room or a new public lobby; an explicit
code join instead reports that the target is full. Never admit a fifth participant.

**Reason:** This policy keeps Quick play's one-button journey and gives waiting
groups an opportunity to fill. Multiple rooms operate independently on the
selected in-memory Node server. A room is eligible only when:

- Its current phase is `waiting` or `countdown`.
- It is public and has no reservation preventing automatic admission, following
  [lobby discovery rules](LOBBIES.md); private rooms use explicit code joins.
- It has fewer than four members after applying due lobby transitions.
- Its countdown deadline, if active, is strictly later than the supplied server
  time. A deadline equal to the current time has expired.

Order eligible rooms by a server-owned increasing creation order, oldest first.
Do not infer age from nickname, UUID text, or client timestamps. Remove empty
waiting/countdown rooms and their timers, so they do not remain candidates.
Playing/results rooms are closed to new assignment, even if participants leave.
Approved rematches, same-connection identity retention, and results-room cleanup
are recorded separately in [POST_MATCH.md](POST_MATCH.md). Identity after reconnecting
remains Open; this policy does not restore a departed player to an active match.

**Impact:** The server owns assignment and admission as one committed operation.
The client displays its assigned room or a capacity failure. Payload fields,
resource limits remain Open; manual connection recovery is Approved in LOBBIES.md.

The join-existing-or-create pattern is documented in
[Colyseus matchmaking](https://docs.colyseus.io/matchmaker), which also allows
application-specific eligibility and ordering. Here it is a design reference;
implement this small policy using the already selected Node/`ws` stack.

### Admission and deadlines

Process each new join in this order:

1. Validate the request and nickname, and check existing connection membership.
   Reject invalid input before creating a player/room or changing a timer.
2. Apply due lobby transitions at the supplied server time. This closes admission
   to a room whose countdown just ended, even if a timer callback was delayed.
3. Select the oldest eligible room, or create one if allowed by the server's
   configured resource budget. The exact room/connection limit remains open.
4. Recheck eligibility and add the identified player as one synchronous operation.
   The connection has at most one room membership. Generate player/room UUIDs on
   the server using the [Approved UUID v4 formats](../technical/CONVENTIONS.md#approved-player-room-match-and-entity-id-formats);
   request/response schemas and resource limits remain separate decisions.
5. Apply section 1's membership transition: the second arrival starts the wait,
   the fourth arrival during the wait starts countdown, and a countdown arrival
   preserves its existing deadline. Publish the committed join acknowledgement
   and room state using the eventual agreed response schema.

Selection, membership insertion, and timer/phase updates must not be separated
by `await`. In the selected single-process server, serialize joins/departures /
deadline transitions through the same synchronous room operation; perform socket
sends after committing its state. If future code must await external work, do it
before this operation and revalidate membership/capacity afterward. Do not
introduce a database or distributed room service for the initial server.

Repeated delivery of the same join from an already joined connection returns
its current assignment without creating another UUID/member or restarting a
timer. Do not let a second Join silently transfer that connection to another
room. Exact request-ID caching, acknowledgement/error fields, and retry behavior
remain protocol decisions; their implementation must preserve this invariant.

Quick play handles normal fullness by assignment to another public room.
Code admission instead reports fullness without changing destination.
If the configured
server resource budget prevents creating/admitting another room, leave the
player unjoined and show a clear retryable capacity message. Numeric limits and
the candidate error code/message belong to the resource-limit/protocol decision;
avoid a silent queue or an extra seat in a full room.

### Planned acceptance cases

These are expected results for review, not tests already run. Room A is older
than room B where both are listed. Countdown cases use supplied server time.

| Situation | Expected result |
| --- | --- |
| No eligible room exists | Create one room; admit the player as its only member; no lobby timer starts |
| A has one waiting player | Join A; start its 20,000 ms wait under the selected provisional policy |
| A has two waiting players | Join A; preserve its waiting deadline |
| A has three waiting players | Join A as the fourth member; replace the wait with the 10,000 ms countdown |
| A is full, B has space and is eligible | Join B; A's members/deadline remain unchanged |
| All rooms are full/playing/results | Create a new waiting room if budget allows; never admit a fifth player or a late active participant |
| A and B both have eligible space | Select A by creation order; do not spread arrivals into new rooms unnecessarily |
| A's countdown is still active and has space | Admit the player; preserve the existing countdown deadline |
| Join arrives exactly at/after A's countdown deadline | Apply match start first; assign elsewhere; do not extend or reopen A |
| Two joins arrive while A has three members | First commit fills A; the second goes elsewhere; A never has five members |
| Join is repeated from the same joined connection | Keep one player ID and one membership; timers/counts do not change |
| Nickname/request is invalid | No member, empty room, or timer is created |
| Last waiting/countdown member leaves | Cancel its timers and delete the empty room; stale callbacks cannot start it |
| A running match loses a participant | Apply section 5 forfeiture/outcome rules; the vacated slot is not reopened |
| No eligible space and server budget is reached | Return a visible capacity failure without joining, creating a room, or adding a timer |

For runtime completion, also connect five real browser sessions: four share one
room, the fifth enters another lobby, and chat/countdown/match updates remain
isolated between rooms. Verify deadline-boundary joins, separate machines,
repeated joins, and cleanup with the real server. Unit checks alone do not
establish multiplayer synchronization or performance.

## 7. Approved map rules and layout direction

**Decision status:** Approved shared rules/direction by Bader on 2026-10-10;
Approved selection/defaults/lock and RV scenery role in section 9; Proposed exact
layouts in section 11; Open RV display/export.
**Map-size decision updated 2026-11-07:** Bader confirmed the pre-match host
choice of 15×15, 13×13, or 11×11, with 15×15 as the default. This supersedes
the fixed 15×13 revision of 2026-11-02. **Reason:** Bader chose to retain all
three sizes from the gameplay-powerups branch during its rebase. Block density,
reserved corner lanes, and distinct per-map wall patterns remain selected.
Section 11's concrete grids remain Proposed and are not the layouts in use.
**Implementation status:** The connected `/ws` lobby sends the selected square
size into the authoritative combat match and asset-backed live/replay views.
The local arena fixture remains 13×11. Exact per-map wall layouts,
cross-browser fit, multiplayer/replay and performance qualification remain pending.
Bader clarified that different maps
can have different fixed wall layouts. No maps have been implemented or
playtested. Block density is an approved initial tuning target; exact wall-cell
lists are proposed in section 11; section 9 proposes the RV's role.

### Map-size revision — 2026-11-02

**Approved by Bader:** Use **15 columns × 13 rows**, including the solid outer
wall border, for both combat maps. This supersedes the 13 × 11 size approved on
2026-10-10. **Reason:** Bader requested the larger map size.
**Impact:** Update map generation, bounds, corner reservations, live/fixture/replay
geometry and artwork composition to this size. The 70% eligible-cell block target,
20 reserved cells and other gameplay rules remain unchanged. Exact wall layouts
remain Proposed; section 11 retains the earlier diagrams as historical proposals.
**Owners:** Qasim rules, Bader display/replay, Hussain artwork/transport;
**reviewers:** all three. This historical decision was superseded on 2026-11-07.

**Impact of the 2026-11-07 choice:** Preserve the size selector, validated room
setting, seeded movement-map generation, and rematch size. Adapt the separate
combat match, local fixture, live/replay display, and artwork to the selected
size. Safe-corner escape, whole-map/RV/HUD fit, multiplayer/replay agreement,
and Chrome/Firefox performance checks are still pending.

| Choice | Approved decision |
| --- | --- |
| Grid size | Square, including a solid outer wall border. Before the countdown the host chooses 15×15, 13×13, or 11×11. New lobbies start at 15×15. The choice locks when the ten-second countdown begins, and a cancelled countdown keeps the selected size and restores editing |
| Fixed walls | Each map has its own predetermined wall pattern, fixed for that map across matches; the lab and desert can have different collision layouts |
| Lab direction | Regular interior pillars and narrower corridors; settle the exact wall cells before implementation |
| Desert direction | Staggered obstacle groups and more open routes; settle exact wall cells and the RV's role before implementation |
| Destructible blocks | Target about 70% of eligible cells initially, then tune per map through recorded playtest changes |
| Block eligibility | Interior floor cells after excluding fixed walls and all reserved corner escape cells |
| Random generation | The authoritative server chooses blocks with controlled seeded randomness for each match; every client receives the same resulting map |
| Corner starts | Four distinct inner corner cells; keep all four corner clear areas reserved even with fewer players |
| Clear starting area | Each spawn cell plus two cells along each inward cardinal direction stays free of walls, blocks, and obstructing decoration |

For a chosen side length `N` (15, 13, or 11), zero-based cell labels run from
`x = 0..N-1` and `y = 0..N-1`. The four spawn cells sit on the inner corners.
Each protected lane is the spawn plus two cells along each inward cardinal
direction. On the default 15×15 grid those cells are:

| Corner | Spawn cell | Two-cell inward lanes |
| --- | --- | --- |
| Top-left | `(1, 1)` | Right: `(2, 1)`, `(3, 1)`; down: `(1, 2)`, `(1, 3)` |
| Top-right | `(N-2, 1)` | Left: `(N-3, 1)`, `(N-4, 1)`; down: `(N-2, 2)`, `(N-2, 3)` |
| Bottom-left | `(1, N-2)` | Right: `(2, N-2)`, `(3, N-2)`; up: `(1, N-3)`, `(1, N-4)` |
| Bottom-right | `(N-2, N-2)` | Left: `(N-3, N-2)`, `(N-4, N-2)`; up: `(N-2, N-3)`, `(N-2, N-4)` |

For 15×15, `N-2` is 13. For 13×13 it is 11. For 11×11 it is 9. The same twenty
cells stay clear on every size.

These are map-cell labels, not approval of the network representation/anchor for
continuous player positions. [Section 10](#10-approved-starting-corner-assignment)
records the approved server-owned assignment of participants to those corners.

The earlier regular-pillar diagram is a lab layout proposal only; it does not
approve an exact wall list or dictate the desert layout. Its roughly 41-block
estimate depends on that particular wall pattern. Different patterns leave
different eligible-cell counts, so apply 70% to each map's eligible cells rather
than imposing one block count on both maps. Decoration must match its chosen
collision role and preserve the reserved clear cells.

**Reason:** A shared grid size keeps rendering and asset integration consistent,
while distinct wall patterns give the environments different routes and tactics.
Two-cell clear lanes provide space beyond the approved initial one-cell blast
range. At the approved base speed, two tiles take about 667 ms compared with the
3,000 ms fuse; this is a distance calculation, not an integrated escape test.

**Impact:** Qasim's map generation/collision and Hussain's artwork must use the
selected per-map wall layout. Bader's live display/replay must retain the chosen
layout and generated blocks. ASSETS.md section 7 now defines approved tile/source
sizes and anchors; viewport support and RV display/export remain open. Section 9
records approved host selection/defaults/lock and proposes the RV role; the earlier 48-pixel display example
is not an approved asset size.

**Proposed implementation owner:** Qasim for rules; Hussain for map artwork;
Bader for display/replay integration. **Reviewers:** All three.
**Dependencies:** Exact wall layouts, initial-match data, implemented setup,
and the RV role before incorporating it into the desert layout.

**Planned acceptance checks; not run:**

- Each chosen layout is 15×15, 13×13, or 11×11 with a solid border and all 20
  reserved corner cells clear. Check obstacle groups/decoration against those reservations.
- Each map preserves its fixed wall list across matches. Random blocks only
  occupy eligible cells and follow the initial density target for that map.
- Equal layout/configuration/seed reproduces the same block map. Separate clients
  and replay display the authoritative chosen layout and generated blocks.
- Test all four initial-bomb escape routes in each layout using actual movement,
  collision, bomb-exit exemptions, fuse, and flame range; success must not depend
  on losing a life or using damage protection.
- With destructible blocks removed, fixed geometry does not permanently isolate
  player starts from one another; verify the final RV role too.
- Show the entire arena with readable hazards in Chrome/Firefox, and profile
  four-player live play/replay before claiming performance.

## 8. Nickname and chat decisions

**Decision status:** Mixed — Approved unique names, room-local comparison/conflict
handling/name claims, nickname format/editing, room chat rules, and visible
identity without P1–P4 badges on 2026-10-10; Open remaining protocol details.
**Implementation status:** Nickname entry and the local blank check implemented;
full nickname normalization/format/room-local uniqueness and waiting-room admission
are now implemented in the user-authorized membership slice. Membership/rematch
name ownership is implemented and checked at the server/API boundary; see
[the claim check record](../technical/ARCHITECTURE.md#membership-and-rematch-nickname-claims-check).
C3 room chat is implemented under the [user-authorized contract](../technical/MESSAGES.md#c3-room-chat-contract);
full lobby/game/rematch protocol/UI integration remains pending.
Bader requires unique nicknames and has approved removing visible P1–P4 badges.
This replaces the earlier badge-display decision. Room-local uniqueness, normalized comparison,
conflict feedback, name-claim/rematch protection, and nickname format/editing are
Approved. Room chat rules and visible player identification are Approved below;
protocol details await decisions.
The user-authorized 2026-10-12 Nickname / Join slice checks only
`nickname.trim().length > 0` locally and sends the unchanged draft. This does not
complete or replace the Approved format/uniqueness rules below; authoritative
validation is now implemented by Server Join Handling. Chat checks are recorded
in [CHAT_CHECKS.md](../technical/CHAT_CHECKS.md).
See the [entry/send check record](../technical/ARCHITECTURE.md#nickname-entry-and-outbound-join-check).
This proposal keeps the approved UUID identity and automatic room assignment;
it does not settle reconnect identity, transport limits, or results-room lifetime.

**Task:** Define what players can enter as a unique nickname, how nicknames and
characters identify participants, and how room chat behaves before/during/after a match.
**Proposed implementation owner:** Hussain. **Reviewers:** Bader for the UI and
Qasim for gameplay/input separation.
**Dependencies:** Agreed join/chat/room payloads and Rel3c setup/public bindings.
Validation, rate, and retention checks can use plain strings, example membership,
and supplied server time before the live server or artwork exists.

### Confirmed nickname choices

| Choice | Approved by Bader on 2026-10-10 |
| --- | --- |
| Unique names | Prohibit room-local duplicates ignoring case/extra spaces; reject conflicts without rerouting, preserve the draft, and protect eligible rematch names under the approved policy below |
| Player labels | Use unique nicknames and distinct characters, with a separate Host label; no P1–P4 badges |

### Approved nickname format and editing

| Choice | Status | Behavior or recommendation |
| --- | --- | --- |
| Length | Approved | 1–16 visible characters (Unicode grapheme clusters), and at most 96 UTF-8 bytes after normalization; both limits apply |
| Normalization | Approved | Normalize to NFC, trim surrounding whitespace, and collapse runs of allowed whitespace into one ASCII space |
| Allowed characters | Approved | Unicode letters, combining marks, and numbers, plus spaces, `_`, `-`, and `.`; require at least one letter or number |
| Invalid characters | Approved | Reject control characters, explicit text-direction controls, other formatting characters, line breaks, and unpaired surrogates before normalization; reject characters outside the allowed set rather than removing them |
| Name changes | Approved | Keep the accepted nickname fixed for that membership; renaming is outside the initial scope |
| Validation feedback | Approved | Show a readable reason and keep the entered draft for correction. Invalid joins create no player, room, or timer under section 6; duplicate-name feedback is also Approved below |

**Approved nickname format and editing — Bader, 2026-10-10:** Adopt the
length, allowed/invalid-character, and fixed-name choices above. Support Arabic,
English, and other Unicode letters rather than restricting names to English.
For example, `Bader2`, `بدر`, and `Bader A` pass the proposed format; emoji,
HTML-like markup, and punctuation-only names do not. Show feedback without
silently deleting invalid characters or truncating an overlong name.

After admission, keep the name through the lobby, match, results, and Play again.
To choose another name, use the approved Leave flow and edit the prefilled name
on nickname entry before joining again. Server validation remains authoritative.
Room chat rules and visible player identification are Approved below.

**Reason/impact:** A short name fits lobby/chat/HUD labels, supports the team's
languages, and keeps participant identity consistent during shared play.
Hussain implements validation; Bader reviews the entry UI and Qasim checks
identity consistency. Dependencies remain agreed join data and Rel3c setup.
Acceptance includes exact length/byte boundaries, Arabic/Latin examples, readable
rejections with the draft retained, and fixed names across a rematch. The format
validator, ordinary waiting-room checks, and accepted-name retention through the
server rematch operation now exist; full rematch protocol/UI integration remains
pending and no rename controls exist.

For example, `  Bader   A  ` becomes `Bader A`; Arabic names such as `بدر`
are supported. Distinct players appear by their accepted names, such as `Bader`
and `Qasim`, alongside their assigned character where appropriate. Names and
artwork do not replace the internal player UUID. Store sender UUID and nickname
as they were when a message was accepted, so later name reuse cannot relabel
older messages.

**Reason:** Short readable names fit the small lobby/HUD, while Unicode letters
support the team's language. Bader selected unique nicknames to avoid duplicate
player names; distinct characters complement names without extra numeric labels.

### Approved nickname uniqueness

**Approved:** Bader, 2026-10-10. **Decision status:** Approved.
This settles the scope, comparison, conflict response, and reservation lifetime
for the approved unique-name requirement. Nickname format/editing is also
Approved above; room chat rules are Approved below. C3 chat uses the
[user-authorized contract](../technical/MESSAGES.md#c3-room-chat-contract); formal team schema review remains pending;
automatic recovery/session restoration is deferred under Approved manual recovery.

Enforce uniqueness within each room,
comparing the NFC-normalized, trimmed/collapsed nickname after locale-independent
lowercasing, so `Bader`, `bader`, and ` Bader ` collide. Preserve the accepted
spelling for display. Select the oldest eligible room first under section 6;
if its name is taken, reject the join with “That nickname is already in use.
Choose another.” Keep the draft and leave membership/timers unchanged; do not
silently rename the player or route them around the conflict. Check and reserve
the name in the same synchronous admission operation, so simultaneous joins
cannot both claim it. Repeating an accepted join from the same connection still
returns its assignment rather than colliding with itself.

Independent rooms may each have a player named `Bader`. A server-wide claim
would make unrelated groups compete for names and would need broader reservation
management. Room-local claims cover the lobby, gameplay labels, and room chat
where players actually encounter one another. Similar-looking characters from
different alphabets are not automatically treated as the same name by this
normalization/comparison policy.

| Situation | Approved claim lifetime/response |
| --- | --- |
| Waiting/countdown/playing/results | Hold the accepted normalized name while the player remains a member, including after elimination and while viewing replay |
| Leave, detected disconnect, or room deletion | Release that room's claim; preserve historical result/chat/replay labels as recorded text, not live claims |
| Shared rematch reservation | Protect each eligible returning player's name in the destination alongside their approved reserved seat; key the protection to their player UUID, not just the spelling |
| Returning player joins | Convert their own name/seat reservation to membership atomically. Their old-room claim is released on successful transfer; a failed transfer preserves existing membership and claims |
| Reservation released/expired | Release unused name protection when that player's eligibility ends or the approved reservation window ends; joined members still hold their names. Apply due deadlines before checking new admissions |
| Ordinary/code arrival using a protected name | Reject the conflict, even if an unreserved seat exists; only the eligible identity may use its own protected name |
| Deleted rematch destination | Delete its name protections with the room; keep no permanent name registry |

This adds name protection to the approved seat policy; it does not extend the
60-second reservation window, reset countdowns, admit after match start, or
create a second room membership. Exact acknowledgement/error schemas remain
Open in INTERFACES.md. Manual recovery with new identity is Approved in LOBBIES.md;
automatic reconnect/session restoration is deferred. Hussain implements
room-local claim checks; Bader and Qasim review admission and rematch behavior
under the section's Approved ownership.

**Server/API acceptance verified on 2026-10-12:** The cases below are covered by
[logical-time and real-socket checks](../technical/ARCHITECTURE.md#membership-and-rematch-nickname-claims-check).
Code-join and browser Play again integration remain C2/C7 work.

- `Bader`, `bader`, and ` Bader ` conflict in one room; `Bader` may join another
  independent room. Extra spaces in a multiword name compare consistently.
- Simultaneous conflicting joins admit at most one player; rejected joins and
  duplicate accepted requests do not change membership, timers, or existing claims.
- Results/replay membership retains the name; leaving or deleting the room releases
  the live claim without rewriting historical labels.
- A rematch member and an ordinary code arrival cannot take an eligible returnee's
  protected name. That returnee can claim their own reservation; release/expiry
  frees an unused claim without changing joined members' names.
- Successful transfers move claims with membership; failed transfers keep the
  old claim. Room deletion removes its bounded claim/reservation records.

### Approved visible player identification

**Approved:** Bader, 2026-10-10. **Decision status:** Approved.
**Implementation status:** Not started; verification pending.
**Approved revision:** Remove visible P1–P4 badges from the initial release.
Use unique nicknames in lobby/chat/results and the distinct selected characters
in the arena. Keep a separate Host label in the lobby. This supersedes the
earlier approval of P1–P4 display labels.

The confirmed no-duplicate-character policy and Approved room-local unique
nicknames already distinguish participants. Internal server UUIDs continue to
identify players in state, requests, ownership, rematch reservations, and replay;
see [CONVENTIONS.md](../technical/CONVENTIONS.md#approved-internal-player-identity-lifecycle).
Host transfer and starting-corner assignment follow their separate policies.

**Reason/impact:** Numeric badges add little information beside a name and a
distinct character, but introduce allocation, reuse, and rematch-number rules.
Remove player-badge fields/display/number reservations from the planned initial
schema and tasks; retain UUID-based identity and approved seat/name protection.
The previous badge-allocation proposal is retired; no numeric player-label system
is part of the initial release.
No visible UUID replaces a badge. Exact name-label placement/styling remains a
presentation task under STYLE_GUIDE.md.

**Owners:** Bader coordinates display/replay; Hussain updates room/chat
data; Qasim checks participant references. **Reviewers:** All three.
**Dependencies:** Approved nickname/character rules, internal identity lifecycle,
agreed room/chat/match schemas, and implemented setup.
**Acceptance when implemented:** Four participants remain distinguishable in
lobby, live arena, chat, results, and offline replay without P1–P4 labels; host
transfer, character choice, and reordered rematch returns preserve correct
participant references. Check actual screens in Chrome/Firefox. Checks are Pending.

### Approved room chat rules

**Decision status:** Approved by Bader on 2026-10-10.
**Implementation status:** C3 server/Rel3c chat implemented and checked; see
[CHAT_CHECKS.md](../technical/CHAT_CHECKS.md). Gameplay/rematch UI and actual
movement-input integration remain pending.

**Approved decision:** Keep one shared room channel available from the waiting
lobby through results, including eliminated players. Limit each message to 200
visible characters and 800 UTF-8 bytes, retain the latest 100 messages, and allow
three quick sends followed by one additional send every 2,000 ms. Keep text input
and chat history separate from gameplay controls and replay.

**Owner:** Hussain for validation, delivery, and chat UI. Bader reviews
input focus and the replay boundary; Qasim reviews room/match isolation and the
absence of gameplay side effects. **Reviewers:** All three.
**Dependencies:** The [Approved chat acknowledgement/history/error contract](../technical/MESSAGES.md#chat-delivery-and-history-recommendation)
and Approved message identifiers, the public Rel3c text/input API, and implemented room membership.
Numeric limits are approved initial settings; performance remains unmeasured.

| Choice | Approved decision |
| --- | --- |
| Availability | Connected room members can send/read in waiting, countdown, playing, and results; eliminated members retain access. Unjoined/departed connections cannot send or receive room messages |
| Audience | One shared channel for that room, including eliminated players; no separate spectator, global, or private channel in the initial release |
| Text size | 1–200 grapheme clusters and at most 800 UTF-8 bytes after normalization; reject empty/over-limit text without silent truncation |
| Text normalization | Require a well-formed Unicode string; NFC-normalize, replace tabs and line breaks with spaces, trim, and collapse whitespace runs to one space; accept ordinary Unicode text/punctuation/emoji |
| Invalid text | Reject remaining control/format characters, including explicit direction controls; permit U+200C/U+200D for language/emoji joining. Require at least one letter, number, punctuation, or symbol so invisible/mark-only messages are rejected |
| Rate | Per connected session, allow a burst of three valid messages, then refill one allowance every 2,000 ms, up to three; each accepted message costs one allowance |
| Rate feedback | If no allowance remains, do not broadcast/store the message; show a short wait message and preserve the draft. A normal chat limit does not remove the player from the match |
| History | Server and each client retain the latest 100 accepted player messages per room, in server acceptance order; discard the oldest before exceeding the bound |
| Joining history | On a successful new admission, send the retained room history before subsequent live chat; do not replay it to existing members or render duplicate rows |
| Rematches | A rematch is a new room with a new, initially empty history. Transfer clears the old chat only after successful admission; failed transfer preserves current room/chat. Same-connection transfers preserve the chat rate allowance |
| Leaving/cleanup | Client clears the old room's chat on leaving. Destroy history with the room; keep it across countdown/playing/results while the room exists. Results membership/room expiry follows the approved 60-second/empty-room cleanup in POST_MATCH.md |
| Display | Render as text through supported Rel3c bindings; no HTML, Markdown, or clickable-link interpretation. Isolate nickname/message direction for Arabic/Latin text without letting user content affect adjacent UI |
| Input | Chat focus clears held gameplay input and prevents movement/bomb shortcuts; Enter sends, Shift+Enter adds no newline, and Escape returns focus without resuming old held keys |
| Replay | Chat/history/input remain outside recorded match state and the basic replay view |

Compute refill from supplied monotonic server time with fractional allowance:
`min(3, previousAllowance + elapsedMs / 2000)`. Start at three on a new
connection; do not refill/reset merely because a screen or room changes. Validate
membership and text before spending an allowance. Global message-size/abuse
limits, reconnect behavior, and request deduplication remain separate protocol
decisions; this chat allowance is not a substitute for those limits.

Server acceptance supplies sender UUID, canonical nickname, message ID,
and ordering. Do not trust client-supplied sender details or timestamps. Store
and display only accepted messages; clear the draft after acceptance, retain it
on failure, and do not automatically resend after an uncertain delivery.
History delivery, acknowledgements, and error fields were Approved by Bader on
2026-10-12 in [MESSAGES.md](../technical/MESSAGES.md#chat-delivery-and-history-recommendation),
including `chat:history`; identifiers are Approved in CONVENTIONS.md. The C3 preview implements a different joining-history shape described in
[its scoped contract](../technical/MESSAGES.md#c3-room-chat-contract); alignment
with the Approved contract and integrated checks remain pending.

**Reason and impact:** A shared channel is simple for a 2–4-player game and lets
eliminated friends keep participating. The approved sizes/rate/history are
initial product limits, not external standards or measured performance results.
They bound retained text and UI work. Hussain implements authoritative validation
and delivery; Bader uses the same canonical text and identity in every screen.
Check names and distinct characters together before presentation integration.

JavaScript provides [NFC normalization](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/normalize)
and [grapheme segmentation](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/Segmenter).
Use grapheme counts instead of JavaScript string length for the visible-character
limit; byte limits also bound unusually large combining sequences. Verify the
selected Node 24 and Chrome/Firefox builds agree on representative inputs.
[MDN's text-content documentation](https://developer.mozilla.org/en-US/docs/Web/API/Node/textContent)
explains text versus HTML rendering; integrate that distinction through Rel3c's
public text bindings rather than manually patching DOM nodes.

### Planned acceptance checks

These are expected results, not tests already run:

- Blank, whitespace-only, mark-only, invalid-character, and over-limit nicknames
  produce feedback without membership changes; normalized Arabic/Latin names work.
- Exact 16-grapheme/96-byte nickname boundaries pass when both bounds hold;
  exceeding either fails. Canonically equivalent Unicode spellings normalize alike.
- Duplicate nicknames are rejected under the approved room-local scope/comparison;
  simultaneous competing joins admit at most one owner of a name. Repeat joins
  from its existing connection do not collide with that player's own name.
- Distinct nicknames/characters identify participants without numeric badges;
  host is labelled separately, and old chat keeps its original sender labels.
- Chat's exact 200-grapheme/800-byte boundaries and emoji/combining sequences
  follow both limits; blank/invalid/oversized messages are not broadcast or stored.
- With no time elapsed, three valid sends succeed and a fourth is rejected.
  At 1,999 ms from exhausting allowance it still fails; at 2,000 ms one succeeds.
  Long idle time restores at most three; invalid text and room changes do not reset it.
- Message 101 evicts message 1 on server/clients. A late lobby arrival gets at
  most 100 messages in order, without duplicates or another room's history.
- Players with unique names send identified messages; malicious
  sender fields cannot impersonate someone else. HTML-like chat renders literally.
- Alive/eliminated/results members share chat; departed/unjoined senders fail.
  Two rooms stay isolated, including when an empty lobby is deleted.
- Successful rematch transfer starts with the new room's history and retains the
  same connection's remaining rate allowance. A failed transfer leaves existing
  membership/history intact; late old-room messages cannot populate the new chat.
- In Chrome/Firefox, Arabic/Latin text and identity labels remain readable;
  focusing/typing/sending chat never moves a player or places a bomb. Focus return
  requires fresh gameplay input. Replay contains no chat or chat side effects.
- Check bounded DOM/history and cleanup during repeated rooms/matches, then
  profile four-player play with chat against the project's performance target.

## 9. Map selection and RV decisions

**2026-12-24, Proposed:** Players choose the arena in a [map vote](GAME_MODES.md#map-vote)
during the countdown. The host's arena list was removed from the lobby on request.
The Approved host choice below stays on record until Bader decides.

**Updated:** 2026-10-10. **Decision status:** Mixed — Approved host map-choice
authority, map defaults/lock timing, and RV scenery role; Open export/schema details.
**Implementation status:** Lobby selection, defaults (including the existing rematch
API) and countdown-start lock implemented and checked on 2026-10-15; see
[control evidence](../technical/LOBBY_ADMISSION_CHECKS.md#host-label-and-host-only-lobby-controls).
Map generation, gameplay, RV scenery and replay integration remain pending.

**Approved — Bader, 2026-10-10:** The host chooses super meth lab or desert with
the cooking RV. This replaces the earlier random-only new-room choice,
automatic rematch alternation, and no-host-override proposal.

The shared pre-match scene is the approved Los Pollos Hermanos lobby. Before
arena spawn, characters enter the RV and it drives away for either destination;
see [LOBBIES.md](LOBBIES.md#approved-los-pollos-hermanos-lobby-and-rv-departure).
Free lobby movement, automatic boarding, and departure during the final 3,000 ms
of the countdown are Approved there. This lobby RV sequence is separate from the
Approved static desert-arena scenery role below.

**Approved defaults and lock — Bader, 2026-10-10:** Default new lobbies to the lab, retain the completed
match's setting as the initial rematch choice, and let the current host change
it before the ten-second countdown begins. Lock map changes when that countdown
starts. The cooking RV is separately Approved as non-interactive desert scenery
outside the playable grid.

**Reason:** The group can deliberately play the map its host selects. Approved
defaults allow the automatic start policy to work even when the host makes no
selection; showing the choice in the lobby keeps all players informed.
The RV identifies the desert setting while keeping player routes, collision,
blast blocking, and corner escape areas governed by the approved wall layout.
The lab and desert still require their own distinct fixed wall patterns under
section 7; a decorative RV does not turn them into one reskinned layout.

**Implementation owners:** Hussain coordinates the room's setting and
prepares map/RV artwork; Qasim handles map generation and collision; Bader
handles lobby/game presentation and replay. **Reviewers:** All three.
**Dependencies:** Both exact wall layouts, agreed setting/layout identifiers and
initial-match schemas, shared asset samples, and viewport/scenery placement.
Coding assignments are Approved; the existing sprite split is approved.

### Host map choice and defaults

| Situation | Decision status | Behavior |
| --- | --- | --- |
| Host selection | Approved | Current host chooses either confirmed setting; server validates authority/setting and publishes the choice |
| New public/private room | Approved | Start with the lab selected; host can choose the desert before the lock |
| Joining an existing room by Quick play/code | Approved | Joining/departure/character changes do not override the host's current choice |
| First Play again request creating the shared rematch | Approved | Initialize with the completed match's setting; the new host can choose either map before the lock |
| Further returning players | Approved shared destination | Join that same rematch lobby and see its selected setting |
| Find a new game | Approved | Existing rooms keep their choice; new rooms start with the lab |
| Lock deadline | Approved | Allow changes during waiting, then lock at the beginning of the ten-second countdown, without resetting timers |

Publish the setting alongside the lobby code/player count. The host role and
transfer rules are Approved in [LOBBIES.md](LOBBIES.md#approved-host-controls).
At match start, freeze the selected setting/layout for that match and results;
an active match cannot change maps. If the countdown is cancelled under the
existing fewer-than-two rule, returning to waiting restores host map editing
and retains the selected setting. Timers, visibility, capacity, and rematch
reservations follow their existing agreed policies; a map choice does not create
a readiness screen or host Start button.

The server owns the accepted setting; clients submit host intentions, not map
geometry or random block outcomes. Keep selection separate from fresh seeded
block generation so rejected/duplicate setting requests cannot shift block
placement. Setting IDs are [Approved shared catalog values](../technical/CONVENTIONS.md#approved-shared-character-map-and-power-up-ids);
The map-setting request/response fields were Approved by Bader on 2026-10-12 in
[MESSAGES.md](../technical/MESSAGES.md#host-setting-request-recommendation).
Generator/seed data formats and remaining state schemas are separate decisions;
rule function signatures are Approved in INTERFACES.md. Implementation/checks remain pending.

At match creation, generate new blocks for the selected fixed layout using the
approved eligibility/density/escape rules. Include the chosen setting/layout,
actual fixed walls, starting cells, and generated blocks in authoritative initial
match data and replay capture. Clients and replay display this data without
selecting a setting or regenerating the map. Changing the setting for a new match does not
copy the previous match's destroyed blocks, upgrades, or entities.

### Cooking RV as scenery

**Decision status:** Approved by Bader on 2026-10-10.
**Implementation status:** Not started; artwork, composition, and browser checks pending.

Place the RV beyond the desert arena's upper/rear outer border, in reserved
scenery space below the top HUD. Keep its whole artwork footprint outside
playable cells and clear of the HUD/chat, so it cannot hide players, bombs,
flames, pickups, or an escape route. The entire arena and RV must fit the chosen
viewport composition while retaining the empty bottom edge.

The RV has no grid collider, health, destructibility, bomb blocking, pickup
spawn, or player interaction. The desert's ordinary fixed walls still define
its border and interior obstacles. Use a separate static DOM image through
Rel3c, matching the shared smooth 2D top-down style and lighting. Keep the RV in the
desert's required artwork, including a placeholder during integration.

Exact screen offset, export box/anchor, and scenery margin remain **Open** until
the viewport/sample composition is reviewed in ASSETS.md/STYLE_GUIDE.md. Those
display choices must respect the Approved outside-grid role; do not silently
move the RV onto playable cells to fit a smaller window.

**Impact:** Add server-validated host setting selection/publication with the approved defaults
and lock boundary, and keep desert scenery placement separate. This does not settle exact wall
lists, viewport support, protocol fields, or RV export dimensions.

### Acceptance checks to run when implemented

- In public/private rooms, only the current host can choose either setting.
  Invalid/non-host/departed requests preserve state and timers; host transfer
  updates authority immediately and all clients display the accepted choice.
- Verify approved defaults/lock timing at their boundary with supplied
  server time, including a simultaneous countdown start/choice request. Rejected
  or repeated choices do not consume block-generation randomness.
  Countdown cancellation retains the setting and restores editing while waiting.
- Shared rematches use their current host's chosen map without forced alternation.
  All returning/late members see the same setting; failed transfers leave the
  completed match/replay intact.
- Lobby display, match-start map data, actual collision walls/blocks, and offline
  replay agree on the selected setting/layout. Fresh block generation preserves
  all four corner escape areas for each setting.
- Verify the RV is outside the playable grid, does not change collisions/blasts,
  and never masks playable cells or controls. Check the full composition in
  Chrome/Firefox at the eventual supported viewport/device conditions.

Lobby authority/default/lock/cancellation checks and synchronized browser selection
have run as recorded above; the shared rematch API retains the completed map.
Gameplay maps, generated blocks, replay and RV checks remain pending. Their
Approved decisions are unchanged.

## 10. Approved starting-corner assignment

**Decision status:** Approved by Bader on 2026-10-10.
**Implementation status:** Not started; rule/network/browser/replay checks pending.

**Approved decision:** Let the authoritative server assign distinct safe corners at
match creation using controlled seeded randomness. With two players, choose
opposite corners; with three or four, shuffle the four corners and assign one per
participant. Host status, character choice, and lobby walking or
boarding positions never fix a player's starting corner.

**Reason:** Players cannot obtain a particular spawn by joining first or hosting.
Opposite two-player starts give both players room to move before meeting; larger
groups use the approved four-corner layout. Random assignment spreads positions
across matches, but does not establish map balance: exact wall layouts, block
generation, and escape routes still require playtesting.

**Owners:** Qasim implements deterministic spawn selection and safe-cell
initialization; Hussain supplies the final server-owned roster/admission order;
Bader displays and captures the resulting initial state. **Reviewers:** All three.
**Dependencies:** Approved corner cells/escape reservations from section 7,
agreed match creation/seed inputs and position schemas, both exact wall layouts,
and implemented setup. Coding ownership is Approved.

### Selection and lifetime

Use the logical grid corners defined in section 7, in canonical order top-left,
top-right, bottom-left, bottom-right. These names refer to the logical map and
align with screen corners under the selected top-down view. Start from the final
eligible two-to-four-player
roster in server-recorded room admission order, after due lobby transitions and
accepted joins/departures. Never order by nickname, UUID text, character,
client timestamp, or cosmetic boarding completion.

| Players at match start | Approved assignment |
| --- | --- |
| Two | Randomly select one of the two diagonal pairs: top-left/bottom-right or top-right/bottom-left, each with equal weighting. Randomly assign the two participants to that pair |
| Three | Shuffle all four corners and assign the first three to the ordered roster; the fourth remains unoccupied, with its escape area still reserved |
| Four | Shuffle all four corners and assign one to each ordered roster member |
| Fewer than two | Follow the existing cancellation/wait policy; create no combat match or corner assignment |

Use Fisher–Yates for each required shuffle, with controlled uniform bounded
integer draws. Its exchange-based permutation procedure is described in
[NIST's Fisher–Yates reference](https://xlinux.nist.gov/dads/HTML/fisherYatesShuffle.html).
The spawn-seed interface and bounded-integer draw implementation must be agreed
before coding; this decision adds no dependency or production seed format.

Use fresh match-scoped spawn randomness for each new match/rematch, independent
of block/drop randomness. Supplied randomness belongs to deterministic match
creation; invalid/repeated lobby requests cannot reroll a committed assignment
or change future block/pickup outcomes. A rematch may legitimately repeat a
player's previous corner; this policy does not force rotation.

Commit the player-to-corner mapping once with the authoritative initial match
data and include it in capture. Every client receives the same mapping; replay
uses the captured map and positions rather than making another random choice.
Use the eventually agreed player-position anchor inside each selected cell;
section 7's cell labels do not approve the pending center-coordinate wire proposal.

Keep the assigned start fixed as match metadata. Non-final hits use approved
in-place recovery, not a trip back to the start. Elimination/disconnection never
reassigns surviving players, fills a vacated corner, or reopens match admission.
The RV departure is presentation; lobby proximity to its door cannot affect
which corner a player receives.

**Impact:** Add a small deterministic assignment step before initial match
publication. Initial facing, seed format, schema field names, and exact wall
layouts remain separate open choices; visible identity follows section 8.

### Acceptance checks to run when implemented

- Two players always occupy distinct diagonal corners; exercise both pairs and
  both player orders. Three/four-player assignments use distinct approved corners.
- Equal supplied spawn randomness and ordered roster produce the same mapping;
  changing player labels/characters/host status does not influence the draw.
- Verify all four starting areas remain clear even when only two/three are used.
  Test initial-bomb escape with actual movement/collision on both maps.
- Late joins and departures before the deadline affect the final roster only
  through approved admission rules. Repeat start delivery preserves the committed
  mapping; lobby walking, boarding, and client animation timing cannot reroll it.
- Rematches create fresh assignments without moving the previous match's players
  or changing retained results/replay. Life loss and departures never swap corners.
- Four real clients and offline replay agree on initial positions, map, identity,
  and fresh movement input after the RV transition.

The assignment policy is Approved. Policy-case review covered distinct corners
and all two-player diagonal assignments; gameplay, randomness implementation,
network, browser, and replay acceptance checks above have not run.

## 11. Exact wall-layout recommendation

**Prepared:** 2026-10-10. **Decision status:** Proposed; awaiting Bader's decision.
**Review:** Bader postponed this choice on 2026-10-10; keep the proposal for later review.
**Implementation status:** Not started; gameplay/browser/network/replay checks pending.

**Size decision — 2026-11-07:** [Section 7](#7-approved-map-rules-and-layout-direction)
now selects 15×15, 13×13, or 11×11. The diagrams, coordinates, counts and
static evidence below are historical 13×11 proposals. They do not cover all
selected sizes and must be revised and reviewed before production use.
No replacement wall layout is approved by the size change.

**Historical recommendation:** Use the two fixed 13 × 11 wall grids below as the first
playable layouts. The lab has regular single-tile pillars and narrow lanes; the
desert has fewer permanent walls, arranged in staggered two-tile groups, with a
wider central area. Keep the approved random-block target and all four reserved
starting areas on both maps. These are collision diagrams, not produced artwork.

**Reason:** A familiar lab layout gives the team a straightforward baseline.
The desert changes permanent routes while preserving the same map size, rules,
assets' tile dimensions, and spawn policy. Both fixed layouts mirror left/right
and top/bottom, so no corner receives a unique fixed-geometry advantage. This
does not establish balance after blocks are randomized or in actual play.

**Owner:** Qasim for fixed map definitions, collision, and block
eligibility; Hussain for matching floor/wall/block artwork; Bader for live display
and replay integration. **Reviewers:** All three.
**Dependencies:** Approval of these grids, agreed layout identifiers and initial
match schema, seeded map generation, implemented movement/bomb rules, and the
RV role before any RV collider is considered. Coding ownership is Approved.

### Grid convention

Rows run top to bottom (`y = 0..10`); characters run left to right
(`x = 0..12`). `#` means a permanent wall. `.` means a non-wall cell before
random destructible blocks are placed; it does not mean the cell stays empty.
The wall definition consists of every `#`, including the border.

The 20 reserved cells in section 7 are all `.` and must be excluded from block
placement, even when only two or three players join. Their spawn cells remain
`(1, 1)`, `(11, 1)`, `(1, 9)`, and `(11, 9)`; section 10 governs player assignment.
These integer cell labels do not approve the pending continuous-position schema.

### Super meth lab

```text
#############
#...........#
#.#.#.#.#.#.#
#...........#
#.#.#.#.#.#.#
#...........#
#.#.#.#.#.#.#
#...........#
#.#.#.#.#.#.#
#...........#
#############
```

Interior walls are exactly the 20 cells where `x` is one of `2, 4, 6, 8, 10`
and `y` is one of `2, 4, 6, 8`. Render lab equipment/pillars on these colliders;
other decoration must preserve the chosen collision layout and visible hazards.

### Desert with cooking RV

```text
#############
#...........#
#...##.##...#
#...........#
#...........#
#.##.....##.#
#...........#
#...........#
#...##.##...#
#...........#
#############
```

Interior walls are exactly `(4, 2)`, `(5, 2)`, `(7, 2)`, `(8, 2)`,
`(2, 5)`, `(3, 5)`, `(9, 5)`, `(10, 5)`, `(4, 8)`, `(5, 8)`, `(7, 8)`,
and `(8, 8)`. These form six two-tile wall groups on three staggered rows.
The central five-column area on rows 3 through 7 has no permanent walls;
random blocks can still occupy eligible cells there.

This grid specifies ordinary terrain walls only. The outside-grid,
non-interactive arena RV is separately Approved in section 9. Do not infer
an RV collider from its artwork or reuse the lobby's boarding area as playable
terrain. Its artwork never changes this collision grid or starting escape areas.

### Block generation and retained map data

| Quantity | Lab | Desert |
| --- | --- | --- |
| Outer-border wall cells | 44 | 44 |
| Interior permanent wall cells | 20 | 12 |
| Interior non-wall cells | 79 | 87 |
| Reserved clear corner cells | 20 | 20 |
| Cells eligible for random blocks | 59 | 67 |
| Approximate block count at the approved 70% target | 41 | 47 |

The approximate counts are estimates, not newly approved fixed counts, rounding
rules, or a choice between per-cell draws and selecting an exact-size subset.
Apply the agreed generation policy to each map's eligible cells; no blocks may
occupy a wall or reserved cell. The desert's wider permanent routes become more
apparent as blocks are destroyed; random blocks still affect initial openness.

Keep each selected map's walls fixed across seeds and matches. The server
publishes the chosen layout and generated block state in authoritative initial
match data. Clients and replay use that state; artwork, host choice, and random
spawn assignment cannot silently alter collision. Record reviewed layout changes
so captured older matches retain their original map.

### Review evidence and acceptance checks

**Static review run on 2026-10-10:** A temporary grid check verified both diagrams
have 11 rows of 13 cells, a complete border, no walls on the 20 reservations,
left/right and top/bottom symmetry, and the counts above. Four-neighbor traversal
reached every non-wall cell from the top-left start with destructible blocks
absent. This checks fixed cell geometry; it does not verify continuous collision,
actual bomb escape, random-map fairness, art visibility, or performance.

**Checks to run when implemented:**

- Generate representative seeded maps for both settings. Walls always match the
  selected grid; blocks only occupy eligible cells and respect the approved target.
- Test an initial bomb at every corner on both maps with base speed, normal body
  collision, bomb-exit behavior, and no upgrades or damage protection. All starts
  must allow escaping the initial blast without losing a life.
- Exercise narrow lab lanes and desert wall ends using actual movement and corner
  assistance. Walls stop blasts and remain indestructible; blocks and bomb chains
  use the approved whole-step rules.
- Review two-, three-, and four-player matches across seeds for practical routes,
  corner fairness, and stalemates. Record any tuning changes for team approval.
- Match floor/wall/block artwork to collision and keep the entire arena and hazards
  readable in Chrome/Firefox. Compare four clients and offline replay against the
  server's initial map and later block destruction.

Approval selects the first playable wall definitions. It does not complete map
implementation, approve the arena RV role, or waive later escape/balance checks.

## 12. Remaining rules

Exact per-map wall layouts, RV display placement/export, coordinate units,
connection detection/retry details, resource
limits, and remaining session/protocol details need decisions. Section 9 records
Approved host map-choice authority and defaults/lock timing; the non-interactive
outside-grid RV is also Approved; exact RV display placement/export remain Open.
Section 10 records Approved randomized starting-corner assignment, with opposite
corners for two-player matches. Exact wall layouts are proposed in section 11.
Section 8 requires
unique nicknames and uses distinct characters without P1–P4 badges; room-local scope/comparison, conflict
handling, name claims/rematch protection, and format/editing are Approved.
Room chat rules are also Approved. Chat schemas await decisions.
The [post-match flow](POST_MATCH.md) records the Approved shared rematch lobby policy
and existing replay scope, plus Approved Leave behavior (release membership,
close the connection, prefill nickname entry, preserve local replay).
Room-transfer/admission failure handling and same-connection identity/reset are
also Approved, as are finished-room cleanup/replay integration and the manual
results connection-loss fallback. Manual connection recovery is Approved in
[LOBBIES.md](LOBBIES.md#approved-connection-recovery); automatic reconnect/session
restoration is deferred. Heartbeat/disconnect detection is Approved in
[TIMING.md](../technical/TIMING.md#approved-heartbeat-and-disconnect-detection);
remaining protocol schemas are Open.
Protocol/scheduling choices remain in INTERFACES.md. Section 5 settles gameplay
and active-match forfeiture; section 6 settles automatic room assignment and
admission. The separate lobby policy remains provisional until
evaluator clarification. Keep remaining choices in OPEN_DECISIONS.md and record
their decisions in the relevant source document when approved.

## 13. Proposed update, 2026-12-24

**Decision status:** Proposed. Requested by Hussain on 2026-12-24, awaiting Bader.
**Implementation status:** Implemented in [src/game](../../src/game) and covered by its
tests; two- and four-player matches were played in Chrome 159.

| Topic | Approved or provisional rule | Rule in the game now |
| --- | --- | --- |
| Lobby wait | 20 s | 60 s, or as soon as everyone is ready; see [LOBBIES.md](LOBBIES.md#ready-and-the-wait) |
| Directions | Four | Eight. Two held keys move diagonally at the same total speed. Against a wall the player slides along the free side |
| Movement body | 0.5 tile for terrain, 0.7 for players | One 0.7 tile body for walls, crates, bombs and players |
| Corner assistance | Up to 0.2 tile | Up to 0.35 tile, half the body, so a turn into a corridor does not catch |
| Damage | A 0.7 tile hurtbox and its path | A player is in exactly one tile, the one under their centre. Only a flame in that tile hurts |
| Pickups | Contact with the collision square | Standing in the pickup's tile |
| Bomb placement | The tile under the centre | The same |
| Winner | A draw is possible | Always one winner, and one person per place |
| Leaving a match | Immediate forfeit | A bot takes over the character and the match goes on |
| Refresh or lost connection | Forfeit | The seat waits; see [LOBBIES.md](LOBBIES.md#returning-to-a-seat) |

**Order for places:** who survived longer, then lives left, eliminations, crates broken
and power-ups collected. If all of that is equal, the earlier seat is first, and
people are seated before bots. The [ranking](GAME_MODES.md#ranking) lists the same order.

**When a match ends:** one player is left, nobody is left, five minutes pass, or only
bots are left. The first in the order above wins in every case.

**Reason:** A player should see from the board alone whether a flame reaches them, a
match should name one winner, and one person's page must not end the game for others.

**Pending:** Bader's approval, a balance check of diagonal escapes with people, and the
R04 answer about the wait.
