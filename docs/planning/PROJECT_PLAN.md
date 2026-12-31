# Two-week task plan

Progress entries dated before 2026-12-31 that name a server describe the code of
that day. The first server was removed on 2026-12-31 (commit 3dbed29); see the
[current server modules](../technical/ARCHITECTURE.md#current-server-modules).

**2026-10-27 Hussain implementation update:** C1–C11 have a current per-task
implementation/verification record in the completion report (removed; see HUSSAIN_NETWORKING.md).
Independent heartbeat, room timing/order, recovery, rematch networking and
provisional lobby walking/scene work are implemented; full-rule adapters use
labelled fixtures and art remains samples/placeholders. Production gameplay,
team review, evaluator clarification and browser/cross-machine/performance gates
remain open. This records no new delivery date, approval or Done milestone.

**Decision status:** Mixed — Approved product/asset choices and coding ownership,
Provisional lobby timing, and Proposed/Open dates and remaining details.
**Implementation status:** Common helpers, minimal frontend, Node startup, built
serving, and Vite proxy exist; gameplay/protocol and full integration verification pending.
Use the [decision status guide](OPEN_DECISIONS.md#decision-status-guide) for labels.

**Deadline:** Day 14. Have all required features working by Day 10. Finish testing
and preparation by Day 12. Keep Days 13–14 for unexpected problems.

Day 1 means the first meeting and work session. Put actual dates beside the days
during the meeting. Check that everyone has enough time: the estimate assumes
about 4–6 focused hours per person on ten working days, including art and testing.

**Decision context:** Breaking Bad theme and three-person sprite ownership are confirmed.
Core multiplayer conventions and server authority are also confirmed in
[docs/technical/INTERFACES.md](../technical/INTERFACES.md); payloads and other protocol details remain drafts.
Coding assignments were approved by Bader on 2026-10-11; follow the
[Approved coding/shared-file ownership contract](../technical/ARCHITECTURE.md#coding-ownership-recommendation)
for primary maintainers, reviewers, shared protocol/configuration ownership,
and integration responsibility. Bader approved bomb, life, upgrade, outcome,
and active-match departure rules on 2026-10-10 in
[docs/product/GAME_RULES.md](../product/GAME_RULES.md#5-approved-bombs-lives-upgrades-and-outcomes).
Movement/controls are approved in GAME_RULES.md section 4; shared map rules and
distinct layout directions are approved in section 7. Host map choice is approved
with defaults/countdown-start lock in section 9; exact wall layouts, RV behavior, and
remaining session/protocol choices need agreement.
Automatic room assignment and full-room behavior were approved on 2026-10-10 in
[GAME_RULES.md section 6](../product/GAME_RULES.md#6-approved-room-assignment-and-full-room-behavior);
implementation and real multiplayer verification remain pending.
Bader approved the JavaScript/Node.js 24/`ws`/Vite/npm setup and Git-pinned Rel3c
dependency on 2026-10-09; see
[docs/technical/ARCHITECTURE.md](../technical/ARCHITECTURE.md#confirmed-technology-and-setup).
On 2026-10-11, Bader replaced the language choice with
[strict TypeScript for first-party code and tests](../technical/ARCHITECTURE.md#approved-typescript-adoption).
Existing source/tests/configuration are migrated; exact tooling pins and checked
startup/build/test integration are recorded in ARCHITECTURE.md. Game integration
and qualification remain work.
Exact runtime/dependency pins and local configuration were approved by Bader on
2026-10-11 in ARCHITECTURE.md; full game qualification remains pending.
Bader selected the provisional lobby policy in
[docs/product/GAME_RULES.md](../product/GAME_RULES.md) on 2026-10-09; evaluator confirmation is
pending. Bader (Player 1), the project lead, owns the
requested replay feature. Separate replay spike/evaluation files remain excluded.
Use [PRD.md](../product/PRD.md) for the full requirements.

Movement and controls were approved by Bader on 2026-10-10 in
[docs/product/GAME_RULES.md](../product/GAME_RULES.md#4-approved-movement-and-controls).
Use its input, speed, solid combat player collision, and corner-assistance rules
for tasks A5/B2/C5; exact map layouts and protocol decisions/playtesting remain pending.

## 1. What the player should experience

1. Open the game and see a text box asking, “What is your nickname?”
2. Enter a display name, such as “Bader,” and press “Join.”
3. See a waiting screen showing the joined players and a count such as “2 / 4.”
4. Type messages to the other players while waiting.
5. When the agreed start condition is reached, see “Game starts in 10,” then 9,
   8, and so on. All players see the same countdown.
6. Enter the game, move around, place bombs, collect upgrades, and see remaining lives.
7. See who won when the match finishes.
8. Press **Watch replay** to watch the completed match again, with Play/Pause,
   Restart, and Back to results controls.

If the connection fails, show understandable feedback and follow the
[Approved manual recovery policy](../product/LOBBIES.md#approved-connection-recovery).
Exact error wording/wire fields remain Open; recovery behavior is already selected.

## 2. Who builds what

| Person | Main responsibility | Example |
| --- | --- | --- |
| Bader (Player 1) | Build the game display, controls, performance, and replay using Rel3c; prepare character sprites; lead the project | Display moving characters and explosions, and let the player watch the match again |
| Qasim (Player 2) | Build the rules that decide what happens in the game; prepare icons and equipment sprites | Decide whether a player can move into a cell; provide bomb, explosion, and power-up images |
| Hussain (Player 3) | Connect players; build name-entry, waiting, and chat screens and their server behavior; prepare map artwork | Players join and chat; floor, wall, and block images share the theme |

Hussain builds both the chat panel and message delivery. For movement, Bader's code displays the character; Qasim
calculates its valid position; Hussain sends that position to every player.

## 3. How everyone works without waiting

Agree on the information exchanged during the first meeting. Each person can then
build and check their part using small temporary examples.

- **Bader:** Use sample game information with a map, player positions, bombs, and
  update times. Build the game display and replay using these examples while
  Hussain builds the server connection.
- **Qasim:** Use a small test program that creates a map, asks a player to move,
  places a bomb, and advances game time. Check the results without a browser or
  connected players.
- **Hussain:** Use temporary game functions that return simple player positions.
  Build the name-entry/waiting/chat screens and test connections, messages, and
  timers while Qasim builds the real rules. Use sample player lists/messages
  when testing a screen independently of the server.
- **Everyone:** Use colored squares or simple images until final sprites are ready.

**Confirmed theme:** Breaking Bad. Find free assets online or generate them with AI;
manual drawing is not planned. Split asset preparation between all three people:

| Owner | Artwork to prepare |
| --- | --- |
| Bader (Player 1) | Five characters: Walter White (the cook), Jesse (Season 1), Mike, Hank (short-sleeve shirt), Gus Fring (yellow suit, no jacket); agreed directions and animation states |
| Qasim (Player 2) | Icons/equipment, placed bombs, explosions, life markers; bomb-capacity pickup as a bomb with a small meth piece, speed as blue meth, flames as chili powder meth |
| Hussain (Player 3) | Super meth lab and desert with the cooking RV: floor, wall, block tiles, and agreed decoration for both |

Use Bader's supplied [STYLE_GUIDE.md](../art/STYLE_GUIDE.md) for the Bombing Bad
palette, smooth 2D sprites, top-down DOM presentation, and top HUD. Follow the
2026-10-30 [all-asset smooth direction](../art/STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30):
the generated chibi source set is the style basis for characters/portraits,
maps/decoration, lobby/RV, bombs/flames, pickups/pedestals, hearts and interface
art. Each owner prepares matching smooth samples; earlier pixel-art assets and
procedural exports remain placeholders/history, not completed production art.
Follow the
[approved export/animation contract](../art/ASSETS.md#7-approved-export-and-animation-contract)
for frame sizes, anchors, sheets, and timing. Follow the
[Approved FHD target/viewport/scaling](../art/STYLE_GUIDE.md#approved-viewport-and-scaling).
Follow the [Approved typography](../art/STYLE_GUIDE.md#approved-typography-and-font-delivery).
Follow the [Approved art-sourcing/sample workflow](../art/ASSETS.md#approved-shared-art-sourcing-and-sample-review).
Use [Bader's confirmed character appearances](../art/ASSETS.md#characters--bader),
use the selected smooth chibi style basis, agree remaining HUD/RV sizes, and check
samples before full production.
Each person checks and records their files in
[docs/art/ASSETS.md](../art/ASSETS.md); Bader coordinates consistency and game-view
integration. Record sources/licenses/credits or AI tools/prompts and original outputs.
Check transparency, scale, and animation alignment together. Review the added
top-down migration, artwork overlap and HUD/font work against capacity; keep the testing buffer.

Prepare matching smooth samples on Days 2–3, review all three groups by Day 4,
and finish each group's required files by Day 7. Everyone continues coding with
placeholders. Hussain's map task concerns artwork; Qasim still builds map
generation, safe starting positions, and collisions. Both map designs follow the
approved shared rules and distinct layout directions in GAME_RULES.md section 7;
agree exact wall layouts and RV display/export; follow the approved host choice
in [map selection/RV decisions](../product/GAME_RULES.md#9-map-selection-and-rv-decisions)
with approved defaults/countdown-start lock and outside-grid non-interactive RV scenery. The roster has
five characters, while matches still have 2–4 players. Follow the approved
[character selection rules](../art/ASSETS.md#8-approved-character-selection):
automatic free-character assignment, optional lobby changes, no room duplicates,
and match-start lock. Check the added asset work against available
hours and keep animation scope small so the testing buffer remains available.

A “mock” means a temporary replacement used during development. “Integration”
means connecting the real parts and checking them together. Development can
continue independently; the finished multiplayer game still requires integration.

Replace temporary parts with real ones on Days 4 and 8. A feature is finished only
when the real game works, not just its temporary example.

### Top-down presentation migration

**Direction Approved by Bader:** 2026-10-29. **Implementation status:** Partial —
shared live/fixture/replay top-down placeholders implemented on 2026-11-01.
[Current evidence](../technical/TOP_DOWN_ARENA.md) covers geometry and four-client
combat/offline replay; final art, browser and performance gates remain pending.
Follow the [view decision](../art/STYLE_GUIDE.md#approved-top-down-presentation--2026-10-29)
and [export migration](../art/ASSETS.md#top-down-export-migration). Existing
isometric source samples and browser evidence remain historical.

| Work and player-visible result | Owner / reviewers | Dependencies | Observable completion |
| --- | --- | --- | --- |
| Build the top-down arena for live play, fixtures and replay; movement and facing agree with screen directions | Bader; Qasim and Hussain review | Coordinate conversion contract; reviewed tile/export sizes; Rel3c public APIs | All four directions align; centers/anchors agree; each selected map size, hazards, HUD/chat and RV fit retained viewport targets; stable nodes and cleanup; replay matches authority |
| Review top-down character and equipment samples before full exports | Bader characters, Qasim equipment; all three review | Shared smooth reference; approved outfits; reviewed footprint boxes/anchors | Four cardinal facings, selected character-specific idles/six-frame walk, two-frame square-cell flames and three pickups remain readable together; metadata/alpha and Chrome/Firefox checks recorded |
| Update both map sets and Los Pollos/RV presentation to the shared top-down view | Hussain; Bader and Qasim review | Mixed-sample reference; reviewed layout/export bounds; existing lobby timing and outside-grid RV policy | Both maps and lobby/boarding routes remain readable; no scenery hides hazards; authoritative countdown/start remains independent of animation; browser cleanup and four-player performance checked |

### Smooth asset migration — 2026-10-30

Bader approved the generated smooth look for every group. The style is selected;
matching artwork delivery and mixed-sample acceptance remain work. Keep the
existing export/animation scope and still-Open dimensions; no gameplay or new
animation state follows from this art migration.

| Task / what the player sees | Owner / reviewers | Dependencies | Observable completion |
| --- | --- | --- | --- |
| Prepare all five smooth characters and matching portraits | Bader / Qasim, Hussain | Generated chibi style basis, confirmed outfits, retained character exports | Recognizable coherent roster, selected character-specific cardinal idles and genuine six-pose walks, 32 × 32 matching portraits, stable anchors and loop wrap; Walter idle integrated, Gus napkin/glasses artwork prepared, remaining idle behaviors Open |
| Replace equipment, hazards, pickups/pedestals, hearts and interface art with smooth illustrations | Qasim / Bader, Hussain | Shared smooth brief, required appearances/effects, reviewed top-down flame/pedestal boxes and other icon dimensions | Placed bomb distinct from capacity pickup; two-frame flames cover authority cells; exactly three pickups, matching pedestal, two heart images and required controls readable at all target scales |
| Prepare smooth lab/desert floors, walls, blocks, decoration and Los Pollos/RV layers | Hussain / Bader, Qasim | Shared smooth brief, reviewed footprint/layout/vehicle bounds, approved scenery roles | Coherent illustrated materials/camera, clear wall/block distinction and escape routes, matching RV design and working boarding occlusion; earlier pixel samples retained as history |
| Integrate and review all groups together in live, fixture and replay views | Bader coordinates; each owner integrates their area / all three | Matching samples, public Rel3c bindings, approved viewport policy | Smooth alpha and CSS sampling, coherent line weight/shading, no frame bleed/jitter, readable hazards/UI, Chrome/Firefox and measured frame/layout/paint/resource checks; dated evidence records any remaining placeholders |

Keep exact wall-layout proposals and unrelated gameplay choices separate. Do not
mark this work complete until actual browser/input/replay and performance checks
cover the migrated view; earlier isometric checks are not substitute evidence.

### First setup task

**S1 — Days 1–2: Make the selected stack runnable from a clean checkout.**
Owner: Bader coordinates shared setup; Hussain supplies the minimal
server/WebSocket connection. Reviewers: Qasim and Hussain. Follow the Approved
coding/shared-file ownership contract. Dependencies: access to the Rel3c repository and
coordinated ownership of root setup files. Final game rules/artwork are not needed.

- Select the exact Node 24 patch, npm version, Rel3c Git commit, `ws`, and Vite
  versions; record them in the real setup files/lockfile. Inspect the framework
  commit's public guide/exports and verify its package entry.
- Add the root Vite HTML entry/configuration, browser Rel3c startup, Node server,
  `/ws` development proxy, and actual install/start/build/test commands.
- Keep rooms/matches in memory and separate transport/session handling from game
  rules. Configure production Node startup to serve the built frontend and `/ws`.
- Document real commands, chosen ports, configuration, and exact supported runtime
  in README after verification. Keep generated output out of version control.
- Complete the [Approved TypeScript migration task](../technical/ARCHITECTURE.md#approved-typescript-adoption):
  Bader owns root tooling/client, Qasim gameplay/shared rule code, and Hussain
  server/network/protocol/screens. Start with shared contract types, then migrate
  consumers/tests/configuration. Lock the checker/declaration dependencies, enable
  strict checking, and add a verified type-check command alongside startup/tests/build.
  Each area's existing reviewers check its conversion; use the source decision's
  clean-checkout, Node 24, and Chrome/Firefox acceptance conditions. Existing
  source/tests/configuration are migrated as recorded in ARCHITECTURE.md; new
  game modules and remaining Proposed message fields retain their separate work.

**Planned acceptance:** A teammate can install from a clean checkout, open a
Rel3c page, connect two separate browser sessions and exchange a WebSocket
message, run a small server test with Node's built-in runner, and open the built
frontend with a working WebSocket connection. Check the selected Node 24 runtime
and basic Chrome/Firefox behavior. Full-stack acceptance has not run; the local
framework guide's Node 26 verification does not establish Node 24 qualification.
This setup check does not replace Day 4 joining/chat/movement integration.

**Progress on 2026-10-10:** The authorized Rel3c initialization implements the
frontend portion: exact runtime/npm/Vite/framework pins, lockfile, root HTML,
Rel3c shell, Vite configuration, hot-reload disposal, and frontend scripts.
See [the setup record](../technical/ARCHITECTURE.md#frontend-framework-initialization)
for actual check evidence. The Approved compression/client-size settings now
have a `ws`-pinned transport factory and receiver/handshake checks; see
[transport evidence](../technical/ARCHITECTURE.md#compression-and-byte-limit-checks).
**Progress on 2026-10-17:** PR #4 conflict resolution integrates main's Node
startup/shutdown, built-frontend serving, `SERVER_HOST`/`SERVER_PORT` configuration
and Vite development/preview `/ws` proxies with the existing lobby/session
handlers. Strict checking, 364 tests and the build pass; see the
[runtime configuration/checks](../technical/ARCHITECTURE.md#local-runtime-configuration).
Bader approved both the exact runtime/dependency pin set and local configuration
on 2026-10-11. Hosting remains a separate Open decision.
The Node server also attaches the transport factory to connection tracking and one
browser connection is logged in development; see the
[connection setup check](../technical/ARCHITECTURE.md#connection-setup-check).
Two-client game message exchange, team review, hosting, and full S1 qualification
remain pending; this task is not Done.

## 4. Bader's tasks: game display, controls, replay, and characters

| ID | When | What Bader builds | How to check it |
| --- | --- | --- | --- |
| A1 | Day 1 | Start a browser page using Rel3c and prepare sample game information | The page opens and shows example players without needing a running server |
| A2 | Days 2–4 | Use Rel3c to record the initial map/players and incoming game updates with their match times | A short sequence can be recorded independently using example updates; actual match updates enter through the same path by Day 4 |
| A3 | Days 5–7 | Display a captured match in a separate replay view, reusing the game display | Recorded positions, bombs, explosions, lives, and pickups appear in their original order without a live server connection |
| A4 | Days 8–10 | Add Watch replay, Play/Pause, Restart, and Back to results; play updates at the recorded pace under [POST_MATCH.md](../product/POST_MATCH.md) | A completed match can be watched, paused, resumed, and restarted, including after the server room expires or the connection ends; local results/replay survive cleanup and playback sends no game requests |
| A5 | Days 3–4 | Draw the whole map and players; handle approved WASD/arrows, key priority, Space, and focus resets through Rel3c; send intentions through Hussain's connection code | Two real browsers show each other's movement on Day 4; chat/focus do not leave held input active; one bomb request per fresh Space press |
| A6 | Days 5–7 | Draw bombs, explosions, power-ups, life counters, the Approved five-minute remaining-time HUD, and winner/draw results | Given authoritative game information displays correctly: bomb/flame/life changes, a 5:00 timer derived from match time, and early winner or time-expired draw with actual final lives; local zero never finalizes gameplay |
| A7 | Days 2–7 target; re-estimate after frame-count and unique-idle revisions | Find or AI-generate all five confirmed Breaking Bad characters from docs/art/ASSETS.md with selected character-specific idles and six walk frames per direction; Gus napkin/glasses first, remaining unique idle behaviors Open | Review motion and mixed-asset samples, then check all character sets, sizes/anchors, source records and actual delivery dates against updated capacity |
| A8 | Days 8–10 | Replace temporary images with final sprites and improve movement/display speed | Four players can play with readable artwork; performance measurements check the 60 FPS/no-frame-drop requirement |
| A9 | Days 11–12 | Check the game/replay in Chrome/Firefox; measure recording cost and document client setup | Game controls, results, and replay work; recording preserves the performance target; setup instructions work from a clean checkout |
| A10 | Day 4 placeholder review; Days 8–10 artwork integration, subject to re-estimation | Coordinate the Los Pollos character-boarding/RV departure and transition to the selected arena with Hussain | After movement tuning/schema agreement and implementation of Approved final-3,000-ms departure timing, avatars automatically enter the RV, it drives off, and server start displays the correct map/corners. Late joins, countdown cancellation, and focus/held-key cleanup pass in Chrome/Firefox; artwork/animation never gate server start |

**Component progress, 2026-10-15:** The [keyboard mock fixture](../technical/KEYBOARD_INPUT.md)
implements independent priority, fresh-press, focus/reset, refresh and disposal
behavior on the existing arena. Chrome checks passed; fresh Firefox and real
session/command/server integration remain open. This does not complete A5 or M1.

**Art scope revision, approved by Bader on 2026-10-15:** The
[six-frame walk contract](../art/ASSETS.md#approved-six-frame-walk-revision)
supersedes two-frame character walking. Produce and review Walter first; retain
v1/v2 for comparison. Re-estimate A7 production and A8 animation integration,
including Hussain's lobby/boarding use, before committing calendar dates. The
increased frame count is Approved, while source artwork, shared-reference
acceptance, visual cadence, browser checks and performance remain pending.

### Six-frame production capacity estimate

**Prepared 2026-10-16; working estimate by Bader's implementation task, not an
Approved team capacity/date commitment.** [Walter v3](../art/WALTER_V3_REVIEW.md)
has 24 generated walk cells plus four retained idle cells, with visible source
gait issues still requiring review. Ten generation outputs/iterations for that
sample demonstrate that counting distinct cells alone understates preparation.

The then-approved total was 140 character cells plus five portraits. Walter's
2026-10-30 animated-idle revision adds 20 cells (new total 160 plus portraits);
this earlier preparation estimate is historical. After this
unaccepted Walter candidate, four characters still require **112 cells**, and
all **five portraits** remain. Walk-cell work is three times the old two-frame
scope (120 versus 40); overall character-cell count rises from 60 to 140.
Keep the shared sample gate before producing those other characters.

| Remaining work | Planning allowance and dependencies |
| --- | --- |
| A7 character art | **20–40 focused Bader hours**: roughly 4–8 per remaining character for generation/export/revisions, plus 4–8 for Walter polish and five portraits. Assumes the reference gate closes without a style redesign; repeated failed directional poses require re-estimation |
| A8 client integration | **4–8 focused Bader hours** for production asset lookup, metadata/facing/idle-to-walk application and lifecycle review after authoritative movement/context boundaries arrive; the local preview alone does not finish this |
| Lobby/boarding character handoff | **4–8 joint Bader/Hussain hours** for anchors, movement-to-idle, departure/cancellation and screen cleanup once Hussain's scene/session flow exists. Server deadlines remain authoritative; a 720-ms cycle never gates start |
| Integrated qualification | Reserve **4–8 focused hours** for browser/mixed-asset/profile investigation after real four-player movement, hazards/chat and replay exist. Firefox availability, integration defects and optimization rework are outside this allowance |

These are effort ranges, not calendar dates, measured performance, or authorization
to skip approval/review. They exclude implementing transport, collision/combat,
maps or replay. Revisit after Walter re-review and teammate capacity/dependency
updates; existing Day 7/8–10 targets are not evidence of completion.

Bader also runs the short daily progress check, records decisions, and asks the evaluator
about the unclear start rule. Allow time for these duties; each teammate fixes
problems in their own work.

## 5. Qasim's tasks: game rules, icons, and equipment

| ID | When | What they build | How to check it |
| --- | --- | --- | --- |
| B1 | Days 1–2 | Build each selected 15×15, 13×13, and 11×11 map with its own fixed walls, about 70% eligible-cell random blocks, and all four reserved two-cell corner escape lanes from GAME_RULES.md section 7 | Walls match the selected layout; blocks never occupy reserved cells; all four corners pass initial-bomb escape checks per map; live clients/replay share the map |
| B2 | Days 2–4 | Implement continuous cardinal movement, base speed, solid combat player contact, and bounded corner assistance from GAME_RULES.md | Rule checks cover travel distance, obstacles, player blocking and separation, and corner alignment within the distance budget |
| B3 | Days 5–6 | Place bombs using the approved GAME_RULES.md capacity, fuse, captured range, and per-player exit rules | Excess/duplicate bombs are rejected; timers and overlap-exit behavior pass; capacity frees on detonation |
| B4 | Days 5–6 | Apply approved cardinal blasts, blocking, and immediate chains with one pre-explosion layout per step | Each bomb/block is processed once; changing internal bomb iteration order preserves the blast/damage result |
| B5 | Days 7–8 | Apply approved in-place recovery/protection and third-hit elimination; decide winner/draw after all same-step damage/departures and enforce the Approved five-minute match limit | Hits remove one life; protection and final elimination pass; early one/zero-survivor outcomes freeze; step 18,000 resolves damage before a multiple-survivor time-expired draw; no further gameplay occurs |
| B6 | Days 7–9 | Apply approved seeded drops, delayed pickup appearance, collection ties, effects/caps, and upgrade retention | Equal seeds/inputs give equal drops; flames and competing collectors follow the rules; caps and retained upgrades pass |
| B7 | Days 7–9 | Run section 5's rule checks for corners, chains, protection, pickups, forfeiture, and final outcomes | The approved GAME_RULES.md acceptance checks pass independently before real multiplayer/replay verification |
| B8 | Days 10–12 | Check difficult rule cases and fix problems found during real matches | Repeated matches start cleanly; bomb collisions, damage, pickups, and outcomes follow the recorded rules |
| B9 | Days 2–7 | Find or AI-generate bombs, explosions, life/interface icons, and confirmed pickups: bomb with small meth piece, blue meth, chili powder meth | Shared style and pickup appearances followed; samples reviewed by Day 4; required files/source records ready by Day 7; hazards and upgrades are easy to distinguish |

Free lobby walking and automatic boarding are Approved. Qasim supplies bounded lobby movement
validation for Hussain's room delivery and Bader's boarding presentation; reuse
movement primitives with separate lobby geometry and no combat actions. Reviewers
are Hussain and Bader; agree the layout, input schema, and timing before implementation,
then verify synchronized positions, chat focus, boarding input suppression, and
fresh input at arena spawn. Include this approved movement work in the revised estimate.

Follow the [Approved starting-corner assignment](../product/GAME_RULES.md#10-approved-starting-corner-assignment):
opposite pairs for two players and shuffled distinct corners for three/four.
Qasim reviews spawn selection with Hussain's final roster and Bader's initial-state/
replay display; agree seed/position inputs before wiring it into match creation.
Host status and characters do not authorize a fixed spawn mapping.

The [exact wall-layout proposal](../product/GAME_RULES.md#11-exact-wall-layout-recommendation)
provides both fixed grids for review. Qasim builds collision and random-block
eligibility from the agreed grids, Hussain matches artwork to walls, and Bader
checks live/replay display. Approval, actual bomb escape, multiplayer balance,
and viewport checks remain dependencies; static connectivity review alone does
not complete task B1.

The rule tests use supplied player actions and game time. They do not require the
other two people's finished work.
Use the approved values and step order in GAME_RULES.md as the rule source.
Qasim supplies rule results, Hussain integrates their authoritative delivery, and
Bader verifies display/replay; all three review. The
[Approved game-rule function contract](../technical/INTERFACES.md#game-rule-function-contract-recommendation)
provides create/step/snapshot signatures and one shared movement helper for
server validation and browser prediction. Exact schemas/seeds and real scheduler
integration remain dependencies. Tasks and checks above are planned,
not completed.

## 6. Hussain's tasks: joining, waiting, chat, connections, and map artwork

| ID | When | What they build | How to check it |
| --- | --- | --- | --- |
| C1 | Days 1–2 | Start the server, connect players with WebSockets, and build the nickname text box/Join button using Rel3c | Empty names and Approved room-local normalized duplicates are rejected; preserve the draft on conflict without rerouting. Name claims follow membership and protect eligible rematch returnees. Follow Approved nickname format/editing and agree remaining join schemas; the [2026-10-12 user request](../technical/CONVENTIONS.md#approved-internal-player-identity-lifecycle) assigns the UUID at accepted connection, later admission uses it, repeated joins retain it, and fresh connections get new IDs. Verify connection-derived identity under INTERFACES.md; sample data lets the page be checked independently |
| C2 | Days 2–3 — Proposed; [re-estimate blocked](#c2-acceptance-verification-and-estimate-status) | Implement public Quick play assignment, private lobby creation, code admission, and the waiting page under [LOBBIES.md](../product/LOBBIES.md); show names, count out of four, approved six-letter code/Copy code, countdown, Host label, and host-only visibility/map controls. Invite links and searchable/browsable public room lists are outside the approved initial scope | Agree remaining code/join/control protocol first; use approved map defaults/countdown-start lock. Friends using a Quick play room's code reach that room; private rooms stay out of automatic assignment. Checks cover code lifecycle, fresh rematch codes, capacity/deadline races, explicit-target failures, duplicate joins, host transfer/authorization, and empty-room cleanup; each room's clients agree on membership and the selected map. Host controls are Approved; re-estimate proposed dates after remaining details are settled |
| C3 | Days 2–3 | Build the chat list, text box, Send button, validation, and room delivery under [approved chat rules](../product/GAME_RULES.md#approved-room-chat-rules); agree history/acknowledgement/error schemas first | Waiting/playing/eliminated/results members share their room channel. Enforce 200 visible characters/800 bytes, burst/refill limits, and latest 100 messages; preserve drafts on failure, isolate rooms and historical sender identity, handle rematch history, and prevent typing from triggering gameplay. Verify limits with supplied time and UI in separate Chrome/Firefox sessions |
| C4 | Days 2–3 | Build the shared countdown and display “Game starts in 10,” then 9, 8, etc., using the selected provisional GAME_RULES.md policy; apply evaluator clarification when received | Every browser uses the same server deadline; planned checks cover two/three/four players and joins/leaves; final R04 sign-off waits for evaluator confirmation |
| C5 | Days 3–4 | Write the browser connection code and connect Qasim's movement rules to it | Bader's client sends movement requests; the server calculates positions and sends them to both real browsers by Day 4 |
| C6 | Days 5–8 | Send updated bombs, flames, blocks, lives, power-ups, match-limit configuration, and final results/reasons to everyone | Connected players share match time/limit and the same frozen early or time-expired outcome; publish one final state and reset timing for rematches |
| C7 | Days 5–10 | Deliver active-match departures to the forfeiture rules and implement approved rematch/transfer/reset/finished-room cleanup in [POST_MATCH.md](../product/POST_MATCH.md), coordinating results/replay with Bader; follow [Approved manual recovery](../product/LOBBIES.md#approved-connection-recovery) and [Approved heartbeat/detection](../technical/TIMING.md#approved-heartbeat-and-disconnect-detection); agree remaining message fields before integration | Active departures clear input/forfeit with no reconnect while owned bombs persist during play. Clients agree on outcome and shared rematch admission; finished rooms expire at 60 seconds/when empty without losing local results/replay. References, memberships, timers, and subscriptions clean up; old state cannot affect a new match. Re-estimate the added lifecycle work before committing these proposed dates |
| C8 | Days 5–6 | Test joining/waiting/chat with five separate browser sessions, including countdown departures, deadline joins, and full rooms | Four clients share one room and the fifth enters another lobby; membership/countdown/chat/match updates stay within their room; agreed join/leave policies work and capacity failures have clear messages |
| C9 | Days 11–12 | Test four players, test across computers, and document server startup | Four players see the same match; another teammate can start the server from the instructions |
| C10 | Days 2–7 target; re-estimate added lobby art | Find or AI-generate both map sets plus Los Pollos lobby/RV environment under ASSETS.md; floor, wall, block tiles, restaurant/gathering scenery, and RV/door layering | Shared style followed; samples from maps and lobby reviewed by Day 4; files/source records target Day 7. Exact lobby/RV boxes and layout agreed before full export; boarding paths and hazards stay readable |
| C11 | Placeholder scene by Day 4; full integration Days 8–10, subject to re-estimation | Build the Los Pollos lobby scene, authorized host map controls, and RV countdown presentation with Bader under LOBBIES.md | Owner Hussain, reviewers Bader/Qasim. Depends on implementing approved map defaults/lock and departure timing, agreeing lobby geometry/movement tuning, scene assets, room schemas, and Rel3c setup. Four clients agree on characters/destination/countdown; departure hands off to correct corner spawns; cancellation, late joins, input reset, and view cleanup pass. Free movement/automatic boarding and departure timing are Approved; geometry/tuning/schemas remain Open and implementation/checks pending |

### C2 lobby admission implementation checklist

**User-authorized task:** Public Quick play assignment, Private lobby creation,
and Admission by room code, 2026-10-12. **Owner:** Hussain's lobby/server track.
**Reviewers:** Bader and Qasim; team review pending. **Dependencies:** Existing
connection identity/Join flow, Approved code/host/nickname/rematch policies,
provisional admission deadlines, and the scoped schemas recorded in MESSAGES.md.

- [x] Public Quick play assignment
- [x] Private lobby creation
- [x] Admission by room code
- [x] Waiting page Host label and authoritative transfer
- [x] Host-only map and visibility controls (user-authorized 2026-10-15;
  [checks and limits](../technical/LOBBY_ADMISSION_CHECKS.md#host-label-and-host-only-lobby-controls))

**Observable completion:** Each path runs through the real `/ws` server and
Rel3c client with authoritative code/visibility/Host/roster. Focused room/contract/
client and real-socket tests pass, including capacity/deadline races, reservation
and nickname checks, collision exhaustion/rollback, duplicates and cleanup.
Chrome/Firefox input and waiting-view scenarios, type checking, full suite and
build are recorded in [the evidence](../technical/LOBBY_ADMISSION_CHECKS.md).
The numeric countdown is also checked in the evidence. Final C2 protocol agreement
and integration remain pending; chat and the full scene belong to C3/C11. This
checklist does not sign off Provisional timing or R04.

### C6 match-state broadcast (partial)

**Checked:** 2026-10-17 under the user's scoped C6 task. **Owner:** Hussain; **reviewers:**
Bader and Qasim, team review pending. **Overall: PARTIAL.** The Approved 300,000 ms match
limit is published in `game:start`, clients derive remaining time from authoritative match
time without finalizing locally, clients cannot supply it, and four Chrome contexts plus a
Chrome and Firefox pair received identical start and update frames. Bombs, flames, lives,
power-ups, block changes, final results/reasons, the single final state and the
frozen early/time-expired outcomes are **blocked** on Qasim's B3–B6 rules, which do not exist
on any branch; none was simulated in the network layer. The limit is published but not
enforced. Evidence, item status and the hand-off are in
[MOVEMENT_CHECKS.md](../technical/MOVEMENT_CHECKS.md#c6-match-state-broadcast-partial-record).

### C5 browser connection and movement hookup

**Implemented and checked:** 2026-10-17 under the user's scoped C5 task. **Owner:**
Hussain; **reviewers:** Bader and Qasim, team review pending. Bader's input controller
now sends direction-only intentions over the session socket, the server applies them on
fixed steps through Qasim's movement rules, and every member of the room receives the
same authoritative positions; two real Chrome contexts and a Chrome plus Firefox pair
agreed on coordinates, collisions and stop behavior. Evidence, the schemas as
implemented, and open items (join-order spawns,
no bombs/lives/outcomes in the movement preview, no four-player or latency runs) are in
[MOVEMENT_CHECKS.md](../technical/MOVEMENT_CHECKS.md). This does not complete C6, C7 or the
Day 4 integration gate for bombs, display or replay.

### C4 shared countdown verification

**Verified:** 2026-10-16 against the selected Provisional policy, at the user's
request. **Owner:** Hussain; **reviewers:** Bader and Qasim, team review pending. The
server already owned one `phase`/`deadlineMs` pair and clients already derived "Game
starts in N" from it, so only tests and records were added: the supplied-time
transition matrix, forged-message, stale-maintenance, late-joiner and frozen-client
checks, plus separate Chrome and Firefox sessions. Evidence and limits are in the
[C4 record](../technical/LOBBY_ADMISSION_CHECKS.md#c4-shared-countdown-audit).
**Evaluator clarification has not been received**, so that task and R04 sign-off stay
open. C4 is not marked fully Done and no new dates are assigned.

### C3 scoped chat implementation

**Implemented:** 2026-10-16 under the user's six lobby/chat tasks. **Owner:**
Hussain; **reviewers:** Bader and Qasim, team review pending. The
[contract](../technical/MESSAGES.md#c3-room-chat-contract) was finalized before UI
implementation; [CHAT_CHECKS.md](../technical/CHAT_CHECKS.md) records code,
verification, Todo guidance and limits. This covers the existing room UI/server
boundary. Gameplay controls, eliminated-player gameplay, actual rematch screens,
replay and performance qualification remain separate integration work. C3 is not
marked fully Done or assigned new dates by these scoped checks.

### C2 acceptance verification and estimate status

**Reviewed:** 2026-10-16, user-requested C2 acceptance audit. **Owner:** Hussain.
**Reviewers:** Bader and Qasim; team review pending. Existing admission/control
behavior was retained and regression coverage extended; the scoped results and
limits are in the [C2 check record](../technical/LOBBY_ADMISSION_CHECKS.md#c2-acceptance-audit).
Rematch code checks use the existing server API, not a completed rematch UI or
gameplay implementation.

**Estimate remains Proposed.** Keep the original relative Days 2–3 placeholder;
do not turn it into a new commitment or assign calendar dates. Remaining details
have not all been settled:

- [Admission fields/final outcomes and room snapshots](../technical/MESSAGES.md#lobby-admission-request-recommendation)
  still need team agreement; entry is answered by the Approved `request:result`.
  Host-control messages are scoped user-authorized shapes pending schema review.
- [Rematch/transfer messages and client confirmation](../product/POST_MATCH.md#approved-room-transition-and-reset)
  remain C7 integration dependencies for end-to-end fresh-code verification.
- [Resource limits](OPEN_DECISIONS.md#4-shared-data-and-update-timing) still include room,
  rate, queue and outbound budgets; existing allocation/result-count limits do
  not settle these policies.
- The owner must record [evaluator clarification](../product/GAME_RULES.md#2-evaluator-clarification)
  of provisional timing before R04 sign-off. Actual team availability/kickoff
  dates also remain necessary for calendar estimates.

**Reason/impact:** Passing these admission checks removes verification uncertainty
for the current slice, but does not settle protocol or integration scope. Bader,
Hussain and the reviewers should re-estimate remaining implementation and checks
after those dependencies are resolved. No decision approval or completion of all
C2 is recorded by this audit.

While evaluator clarification is pending, build room transitions against the
selected provisional policy in [docs/product/GAME_RULES.md](../product/GAME_RULES.md), keeping
timer rules independently testable and easy to change. Connection/chat work can
continue. R04 cannot be called finished until the evaluator's answer is recorded
and the resulting policy is verified.

## 7. What to agree before splitting up

Spend part of Day 1 writing a small shared reference with examples:

| Agreement | Why it matters |
| --- | --- |
| Player/room identity: server-generated UUIDs, confirmed | Follow INTERFACES.md; nicknames are display text; agree remaining ID/reconnect details |
| Position axes: x/y from the top-left, confirmed | x increases right, y down; agree units and position anchors so characters appear in the right place |
| What information describes a map, player, bomb, and power-up | Bader's game display needs to understand Qasim's results and Hussain's messages |
| Message naming: namespace:event, confirmed | Agree payloads for player:move, player:bomb, chat:send, and the other events in INTERFACES.md |
| Time unit and authority: ms and authoritative server, confirmed | Agree clock origins, rates, and lobby policies; the server decides positions and results |
| Match-update times and order, initial map/players, and final result | Bader's replay can record a complete match without asking the others to build a second game system |
| Shared Breaking Bad style reference, palette, image sizes, and animation scope | Three owners can prepare compatible character, equipment/icon, and map images in parallel |
| Character selection/assignment, duplicates, map layouts/selection, and RV role | Character assignment/no duplicates, map choice/defaults/lock, and outside-grid non-interactive RV scenery are Approved; exact wall layouts and selection schemas remain pending while matches stay limited to 2–4 players |
| How to start each person's work | Each track needs a small way to run and check it independently |

**Confirmed authority:** The server decides the true game state. **Approved coding
split:** Qasim provides the game-rule functions; Hussain calls them and sends their
results; Bader displays those results through Rel3c. Use the Approved TypeScript
ES-module backend on Node.js 24 with `ws`; existing source is migrated.
Game integration remains pending. Follow the Approved game-rule
signatures in INTERFACES.md and agree browser interfaces and remaining protocol
details. Follow the [Approved JSON/version envelope](../technical/CONVENTIONS.md#approved-message-encoding-and-protocol-version),
including validation before dispatch and readable version/invalid-message feedback;
follow the [Approved ID formats](../technical/CONVENTIONS.md#approved-player-room-match-and-entity-id-formats)
for allocation, entity lifetime, and replay identity. Hussain reviews UUID
allocation, Qasim reviews deterministic entity counters, and Bader reviews keyed
display/capture; actual schemas, signatures, and runtime checks remain pending.
Follow [Approved timer clock origins](../technical/TIMING.md#approved-timer-clock-origins)
for session deadlines, logical match timing, and replay pacing; synchronization
and scheduler rates remain dependencies. Use remaining draft payloads in
INTERFACES.md as examples to agree.

Bader maintains the shared reference. Hussain supplies example messages; Qasim
supplies example game information. Each person can make small local examples while
those documents are being refined.

Agree where files live to avoid editing the same files unnecessarily: Bader owns
game/replay display code and shared client startup; Qasim owns rule code;
Hussain owns name-entry/waiting/chat screens and connection/server code. Hussain
uses public Rel3c APIs and supplies screen modules that Bader's client startup can load.
Use [docs/technical/ARCHITECTURE.md](../technical/ARCHITECTURE.md) as the proposed folder/file layout;
follow the approved stack and complete S1's version pins and setup verification
when scaffolding begins.

## 8. Replay scope and checks

Bader owns recording, replay display, timing, controls, and verification. The initial
version watches the latest completed match in the current browser session.
It does not include replay downloads/uploads, a saved-match library, timeline
seeking, speed adjustment, or chat playback.

- Record the initial match information and authoritative server updates, including
  their match times/order, through Rel3c actions. Record all players represented
  in those updates, rather than just one player's keys. This replays what the browser
  received; it does not require the backend to run Rel3c.
- Keep chat, UI buttons, and network side effects outside the recorded match state.
- Use a separate replay view so playback cannot change the active game's state.
  Reuse the map/player/bomb display rather than building a second renderer.
- Play captured updates according to match time. Rel3c's “run everything” operation
  alone jumps to the end; it does not provide watchable timing automatically.
- Put playback buttons in a live control area separate from the replay app, whose
  normal input handlers are disabled. Prevent network requests during playback.
- Configure recording limits explicitly and check whether capture reached the end
  of the match. Rel3c's default rolling recording removes older history. Show a
  clear unavailable/incomplete message if full-match capture fails under the
  Approved policy. The revised
  [capture recommendation](../technical/REPLAY.md#replay-capture-limits-recommendation)
  separates the [lossless local representation approved by Bader on 2026-11-27](../technical/REPLAY.md#approved-local-lossless-capture--2026-11-27)
  from Proposed resource tuning and partial-access exceptions. Preserve every
  publication/time, old-recording compatibility and the previous complete replay.
  Existing 64 MiB/100,000-slot settings alone establish neither supported duration
  nor heap use; require the performance report's exact-state and browser evidence.
- Qualify full captures through the [Approved five-minute gameplay limit](../product/GAME_RULES.md#approved-five-minute-match-limit),
  including a time-expired draw and final-step winner. This bounds logical match
  duration without approving the Proposed capture budgets/partial-playback policy.
- On Days 11–12, watch a real four-player match without a server connection; compare
  its map, bombs, pickups, lives, and result. Check pause/resume/restart and measure
  recording/playback performance throughout the intended match duration.

Qasim supplies the same complete game information already needed for live play.
Hussain includes agreed order/time information in updates. Bader can develop against
examples first; these are shared data agreements, not additional replay systems
assigned to the others. Do not add the previously deferred spike/evaluation files.

## 9. Two-week checkpoints

| Due | What the team demonstrates |
| --- | --- |
| Day 1 | Record the confirmed theme and sprite split; agree remaining visual details, coding responsibilities, message/data examples, and independent ways to test |
| Day 4 | Two real players enter names, wait together, exchange chat messages, move, and see one another; character, equipment/icon, and map samples reviewed together; game-update recording connected |
| Day 7 | All three owners deliver their required artwork and source records in the shared style |
| Day 8 | A real match includes bombs, destroyed blocks, lost lives, elimination, and a winner |
| Day 10 | Required gameplay, final images, and basic post-match replay work, including power-ups, clarified countdown rules, and four-player behavior |
| Day 12 | Four-player tests, separate-computer tests, Chrome/Firefox checks, replay checks, performance checks with recording enabled, and setup instructions pass |
| Days 13–14 | Fix unexpected remaining problems and submit |

The Day 7 artwork target covers all five characters, both map settings, and the
three confirmed pickup appearances. Verify both agreed map layouts/settings in
live play and replay by Day 10; run safety and collision checks on each. Keep
relative dates until kickoff and actual capacity are recorded.

The [Proposed daily coordination/review workflow](#daily-coordination-and-review-recommendation)
below recommends a short written update each workday, small reviewed changes,
and continuous integration against the checkpoint demonstrations. A fixed daily
meeting time has not been selected.

If a checkpoint fails, write down the exact problem and assign its owner. Others
continue their own tasks using temporary examples. Cut decorative polish first;
keep required features and the testing days. Replay is part of Bader's planned work;
seek/speed/library additions and bonus game modes remain outside the two-week plan.
If the added workload misses a checkpoint, raise the scope/time issue with the
project lead, Bader, instead of silently dropping replay or using up the testing buffer.

**Future idea, outside the current schedule:** Lily of the Valley as a poison-themed
item, inspired by the “poisons the child” story reference. Discuss its gameplay
effect and whether to add it later. No sprite, coding task, or owner is assigned
until the team chooses to include it. Other bonus designs will also be decided later.

**Future replacement idea, outside the current schedule:** Fulminated Mercury
for the bomb-capacity power-up instead of the bomb with a small piece of meth.
The replacement is not adopted yet and adds no task or deadline. If chosen, keep
the required +1 simultaneous bomb-capacity effect unless a separate bonus mechanic
is explicitly agreed.

**Other future ideas, outside the current schedule:** Ricin as a possible poison
power-up, with a tentative cigarette-themed icon; a honey-labelled methylamine
barrel as a possible map obstacle. Decide poison behavior and barrel collision/
destructibility later. Neither has a production task, assigned owner, or deadline.

<a id="daily-coordination-and-review-recommendation"></a>

## 10. Proposed daily coordination and review

**Prepared:** 2026-10-11. **Decision status:** Proposed for a team of three; not needed
while [one owner](OPEN_DECISIONS.md#one-owner--2026-12-31) works alone.
**Review note:** Bader postponed this decision on 2026-10-11 and asked to work
on another open decision. Keep it unapproved; no board or review workflow adopted.
**Implementation status:** Workflow recommendation only; no task board, issues,
review requests, branch protection, or automation created/configured here.

**Recommendation:** Track implementation in GitHub Issues and one GitHub Project
board attached to this repository. Use four columns: **To do → In progress →
Review → Done**. Keep the detailed approved decisions in these documents; tasks
link to their source rather than copying competing specifications into issues.

| Workflow part | Proposed practice |
| --- | --- |
| Task card | One observable result, its primary owner and reviewer from the Approved ownership map, dependencies, milestone, and acceptance check. Link the source requirement/decision and relevant change. Name the player-visible behavior where applicable |
| Work in progress | Prefer one main implementation task per person; review and small fixes can happen alongside it. Mark blockers with a label and an exact reason/needed dependency; keep the task in its current column rather than hiding it in a separate board |
| Code changes | Use short-lived task branches and small pull requests into `main`. Describe what the player sees, what changed, how it was checked, and what remains pending. Keep shared-file edits coordinated with their maintainer |
| Review | A teammate reviews each change before merge; authors do not supply their own review approval. Follow the Approved reviewer map. For shared rule/protocol/state changes, both affected consumer owners review the contract meaning and corresponding examples before integration |
| Checks | Run focused checks appropriate to the change and `git diff --check`; documentation changes need content/link checks. Reuse actual setup commands. Check real browser/socket integration when that behavior changes; passing isolated tests is not evidence of complete multiplayer behavior |
| Merge and completion | Address review feedback, merge the checked change, and verify the task's acceptance condition in its intended integration. Move to Done only with evidence and current documentation. If only a component is verified, close a clearly scoped component task and keep its separate integration task open |
| Daily update | Each person posts three short lines on their active issue before finishing their workday: completed with evidence/link; next step; blocker/help needed. Use an explicit "No work today" when unavailable. Bader reviews updates at the next work session and keeps priorities/dependencies current |
| Discussion and gates | Resolve a blocking interface question promptly rather than waiting for the next status update. Use a short call when text cannot resolve it. Demonstrate the real M1–M4 behaviors at the existing milestone gates; actual dates/times remain in the Open calendar/capacity decision |

Example task card: **"Movement stops when chat has focus."** Owner Bader;
reviewer Hussain; dependencies are the approved input/focus rules and integrated
chat screen. Acceptance: focus chat while holding a movement key, see movement
stop, type without gameplay shortcuts, and require a fresh movement press after
returning to the arena. Record Node checks where relevant plus actual Chrome/
Firefox input behavior; a checkbox saying "chat done" alone is insufficient.

The written update is asynchronous: no fixed daily meeting time or new availability
assumption. A blocker stays visible until resolved; elapsed time never counts as
review approval. Keep feature branches small so the three tracks integrate during
development, while mock inputs/sample snapshots still let independent work proceed.
Bader can reprioritize tasks; unapproved behavior remains a separate decision.

**Reason and impact:** Tasks, code changes, and reviews stay together, and a small
board gives a three-person team a clear next action without adding a second task
system. The official [GitHub Projects guide](https://docs.github.com/en/issues/planning-and-tracking-with-projects/learning-about-projects/about-projects)
describes boards linked to issues/pull requests; the
[review documentation](https://docs.github.com/en/pull-requests/reference/pull-request-reviews)
describes approval and change-request reviews before merge. The four columns,
review rules, and daily cadence above are project recommendations, not GitHub
requirements or evidence that a board/review gate is already active.

**Coordinator:** Bader. **Reviewers:** Qasim and Hussain.
**Dependencies:** Team repository/project access, and actual
capacity/calendar review. **Acceptance after adoption; pending:** Record the
real board URL in README/this plan, create owner/reviewer/dependency/acceptance
cards for the first milestone, demonstrate one reviewed change reaching Done
with integration evidence, and verify all three can use the board and post updates.
Board setup remains a follow-up task; this recommendation does not send messages
or create external resources.
