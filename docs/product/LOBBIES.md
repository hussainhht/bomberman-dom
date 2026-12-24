# Lobby discovery and codes

**2026-12-23 restaurant update** — The browser-only and multiplayer rooms
share the [redesigned dining room and forecourt](../technical/RESTAURANT_LOBBY.md).
Players can walk between the four booths and along the service counter.
The striped crossing is reserved for the departure sequence.

**2026-11-30 client consolidation:** Classic Lobby at `/` is the supported
waiting room. It uses the tiled Los Pollos world, Host map size, destination
and visibility controls, and shared room chat. The authoritative `game:start`
publication transitions to the fullscreen arena in the same session. See
[the client decision](../technical/ARCHITECTURE.md#approved-single-classic-client).

**2026-11-09 implementation update:** The user's restaurant redesign request
authorizes a shared 20 × 10 lobby with indoor booths, a right-hand service
counter, matching collision and a compact RV forecourt. It retains the fullscreen
HUD, acknowledged keyboard chat and real Host destination/visibility controls.
The existing countdown/boarding policy and combat dimensions were retained
in that update. Host map-size selection subsequently reached live combat.
See [implementation, verification and limits](../technical/RESTAURANT_LOBBY.md).

**2026-11-06 implementation update:** The default `/` application now integrates
the interactive tile scene, existing animated characters, server-owned walking
and collision, and the final-three-second boarding/departure into the existing
real arena over `/ws`. Geometry and the simple DOM/CSS RV remain provisional.
The current default ten-second countdown at two players was preserved in
that update. See the [implementation and evidence](../technical/INTERACTIVE_LOBBY.md)
for scope and performance limits. Since 2026-12-23 the live server also applies the
provisional 20-second wait before that countdown. Older status paragraphs below retain their
decision-history context.

**Updated:** 2026-10-16.

**Visual revision — 2026-10-29:** Bader selected the shared
[top-down presentation](../art/STYLE_GUIDE.md#approved-top-down-presentation--2026-10-29)
for the Los Pollos/RV scene as well as combat maps. Existing scene/art samples
need migration/review; entry, walking authority, automatic boarding and countdown
rules below retain their current status. No new-view verification is claimed.

**2026-10-27 implementation update:** Server-owned provisional walking,
Rel3c DOM Los Pollos/RV presentation, manual-loss handling, room revisions and
deadline wakeups are now implemented with automated/real-socket checks.
The user authorized configurable provisional geometry/layout, not new team
approvals. See [the current handoff](../technical/HUSSAIN_NETWORKING.md).
Final character/art integration and real-browser qualification remain pending;
older “Not started” labels below describe the original decision records.
**Decision status:** Mixed — Approved entry/visibility direction by Bader on
2026-10-10, including codes-only joining, six-letter format, and new rematch codes;
Approved host/visibility controls, host map-choice authority, Los Pollos Hermanos
lobby, free walking/automatic RV boarding, RV departure, and map defaults/lock
timing, deferral of public lobby lists, and manual connection recovery;
Approved departure timing and code allocation tuning; Open lobby geometry,
movement tuning, asset dimensions, and protocol details.
**Implementation status:** The three admission paths, live codes, basic waiting
view (roster, count out of four, code with Copy code, and the numeric countdown),
initial/transfer Host, and supplied-time admission deadlines are implemented;
[check record](../technical/LOBBY_ADMISSION_CHECKS.md). Host-only map/visibility
controls are also implemented and checked; the full lobby scene, chat, and
gameplay integration remain pending.
Use the [decision status guide](../planning/OPEN_DECISIONS.md#decision-status-guide) for labels.

**2026-12-24, Proposed:** The host also picks the [game mode](GAME_MODES.md#modes)
in a new room and can add [bots](GAME_MODES.md#playing-with-bots). The arena comes
from a [map vote](GAME_MODES.md#map-vote) instead of a host control. The room list,
join requests, Ready and [returning to a seat](#room-list-ready-and-returning) below
are also Proposed. Where they differ from an Approved section here, the
server follows the Proposed text until Bader decides.

## Room list, Ready and returning

**Decision status:** Proposed. Requested by Hussain on 2026-12-24, awaiting Bader.
**Implementation status:** Implemented on the live `/ws` server and in the client.
Checked by [seats](../../tests/server/seats.test.ts), [room list](../../tests/server/room-list.test.ts),
[client seat](../../tests/client/seat.test.ts) and [room browser](../../tests/client/room-browser.test.ts)
tests, and in Chrome 159 with two real pages.

This would replace the Approved [deferral of a public list](#approved-public-lobby-list-scope)
and the manual-only [connection recovery](#approved-connection-recovery).

### Room list and join requests

The start screen lists the rooms that are waiting, counting down or playing, with
the host's name, the people and bots, the mode and a Public or Private badge.
People can search by host or mode.

| Room | What a person can do |
| --- | --- |
| Public, with space | **Join** at once |
| Private, with space | **Ask to join**. The host sees the name and character, and lets them in or not |
| Full or playing | See it in the list only |

- The list never contains a room code, and the server never sends one to a person
  who is not in the room.
- The server checks space, phase and nickname again when the host says yes.
- One open request per person, eight per room. After a refusal, a person
  waits 15 s before asking again. They can cancel at any time.
- Someone with the code still enters a private room directly.
- The host changes who can join with two labelled buttons, a globe for Public and
  a lock for Private.

### Ready and the wait

The second person starts a wait of **60 s**, then the ten-second countdown follows.
The countdown starts sooner when everyone connected presses **Ready**, or when all
four seats are taken. One person with bots can press Ready to start alone. The rest of the
[provisional policy](GAME_RULES.md#1-selected-provisional-lobby-policy) is unchanged.

The assignment states 20 s, so this value needs the evaluator's or Bader's
agreement before R04 sign-off. It is one server option, `lobbyWaitMs`.

### Returning to a seat

A refresh or a lost connection does not remove anyone.

| Where | What happens |
| --- | --- |
| Lobby | The seat is held for 30 s and marked as away. An away person does not hold up Ready |
| Match | The character stays on the board. After 30 s a bot plays it. The person can still return until the match ends |
| Results | The final board comes back. The replay is not kept, because it lives in the closed page |
| Solo game | It is saved in the tab when the page closes, and continues where it stopped |

- The page connects again by itself for about a minute, then offers to leave.
- The seat belongs to a secret from the join result, kept in the tab's
  session storage. A name or a room code never gives access to a seat.
- Opening the same seat in a second tab moves it there.
- **Leave** gives the seat up for good. In a match a bot takes the character over, and
  the others play on. The server never closes a room while a person is in it.
- If the server restarts, its rooms are gone and the page returns to the start screen.

The address follows the screen: `/lobby/CODE`, `/match/CODE`, `/results/CODE` and
`/solo`. Someone without a seat who opens one of these gets the start screen with
the code filled in.

## Approved player experience

Every lobby has a shareable code, including a lobby entered through Quick play.
Show the code prominently alongside the players, count out of four, visibility,
and waiting/countdown status. Provide Copy code so someone
already in a public lobby can bring friends into that exact room.

| Entry option | Behavior |
| --- | --- |
| Quick play | Automatically join an eligible public lobby, or create a public one when none is available |
| Create lobby | Create a private friends lobby and show its code |
| Join by code | After nickname entry, request that specific lobby, whether public or private |

Public lobbies accept automatic matchmaking and code joins. Private
lobbies accept code joins and stay out of automatic matchmaking. Anyone
with the code may request admission; this is not an account-based friends
list. All admission remains server-controlled and limited to four players.

An explicit code request never silently assigns the player elsewhere.
If the room is full, missing, or already playing/finished, explain the failure
and offer a deliberate return to Quick play or another code. Apply nickname
validation before admission. Apply the Approved room-local normalized comparison,
conflict feedback, and rematch name protections in
[GAME_RULES.md](GAME_RULES.md#approved-nickname-uniqueness). Nickname format/editing
is also Approved in section 8; exact response schemas remain pending.

**Reason:** Automatic assignment alone can split friends. Visible codes let
someone find a public match first and invite friends without creating a separate
friends-only room. Public/private changes how a room is discovered, not whether
it has a code. The reference is the Among Us lobby experience; Innersloth's
[hosting guide](https://innersloth.zendesk.com/hc/en-us/articles/7094139368980-How-do-I-host-a-lobby)
describes public/private visibility and sharing codes. We are adopting the
interaction direction, not its game size, host-start rules, or backend.

## Approved Los Pollos Hermanos lobby and RV departure

**Approved direction — Bader, 2026-10-10:** The shared waiting lobby is Los
Pollos Hermanos, with an Among Us-style character gathering area. The lobby
creator can select either the super meth lab or desert arena. As the match is
about to start, the characters walk into the cooking RV, the RV drives away,
then the players spawn at their distinct starting corners in the selected map.
Use this lobby for Quick play, friends/code joins, and the shared rematch.
Los Pollos Hermanos is a pre-match environment, not a third combat map.

**Implementation status:** Not started; artwork, networking, animation, and
browser checks pending. The existing automatic countdown is still Provisional;
this direction does not introduce a manual host Start button.

Show the room code/Copy code, player count out of four, nicknames and distinct characters,
character chooser, chat, countdown, selected destination, and Host label around
the lobby scene. Keep all participants and the RV readable. The host's map
control offers the two confirmed maps; everyone sees the server-accepted choice.
Validate host membership/authority and the requested map on the server.
Choosing a destination changes no room membership, code, life, upgrade, or timer.
The server starts the match and supplies its initial map and corner assignments;
boarding animation completion never decides when gameplay starts.

Host identity/transfer and visibility follow the approved host policy below.
Map defaults/lock timing are Approved in GAME_RULES.md section 9. The RV
departure applies to both destinations; the static desert RV is separately
Approved as non-interactive outside-grid scenery. Exact lobby geometry, scenery
dimensions, and movement tuning/schemas still need agreement.

<a id="recommended-movement-and-departure-timing"></a>

### Lobby movement and approved departure timing

**Decision status:** Mixed — Free walking, automatic boarding, and departure timing
Approved by Bader on 2026-10-10; geometry, movement tuning, and schemas remain Open.
**Implementation status:** Not started; scene/server/browser checks pending.

**Approved behavior:** Players freely walk around Los Pollos Hermanos while
waiting. When departure begins, movement input stops and held keys are cleared;
avatars automatically walk into the RV, it drives off, and players spawn at
their server-assigned corners. Players do not need to reach the door, press a
boarding button, or signal readiness. The server owns lobby positions and the
departure/start transition; client animations remain presentation.

Bader approved departure during the final 3,000 ms of the existing countdown,
with no added delay after its deadline. Keep remaining lobby geometry, movement
tuning, and protocol-field decisions separate from this timing approval.

- Use the approved server-authoritative walking around a small Los Pollos gathering
  area while waiting. Reuse character idle/walk sheets and movement input, with
  lobby-specific boundaries; no bombs, damage, pickups, or combat upgrades there.
  Lobby movement geometry, speed, messages, and input limits still need agreement.
- **Approved departure timing:** Run departure during the final **3,000 ms of the existing
  10,000 ms countdown**: approximately 2,000 ms for walking/boarding, then
  1,000 ms for the RV to drive off. Add no delay after the countdown.
- At the server-controlled departure cue, stop free movement and clear held keys; guide each avatar
  along a cosmetic route to the RV door and hide it after boarding. Derive
  progress from the shared server deadline, never independent local timers.
  Keep this separate from authoritative lobby positions and combat simulation.
- Joins still remain valid up to the existing deadline. A late join catches up
  to the current boarding/vehicle stage and appears in the server's starting
  roster. Departures remove that avatar. Character changes accepted during
  countdown update the appearance; departure does not silently lock approved
  character selection earlier than match start. Map editing follows its separate
  Approved countdown-start lock policy in GAME_RULES.md section 9.
- If membership drops below two, apply the existing cancellation rule: stop the
  sequence, restore the waiting scene and authoritative lobby positions, and
  require fresh movement input. A later countdown uses its new server deadline.
- At the deadline, the server starts gameplay and initializes the selected map
  with fresh entities and corner spawns. A delayed/backgrounded client catches
  up to the current state without making others wait for its animation.
- Reuse static RV art with Rel3c-bound DOM translation and the approved character
  walk sheets; extra boarding poses/wheel frames are optional later polish.
  Clear movement state at the scene change; fresh input is required in the arena.
  Reduced-motion presentation may shorten the visuals while preserving the
  shared deadline and required scene transition.

Browser animation callbacks may pause in hidden tabs
([MDN requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame));
use the agreed server clock/deadline for progress and catch-up through Rel3c's
existing display driver. Avoid per-character timers or a competing simulation
loop, and dispose the scene's view-owned animation/input resources on exit.

**Owners:** Hussain handles room/map controls, lobby scene and movement
delivery; Qasim supplies lobby boundary/movement validation alongside game rules;
Bader coordinates shared character/vehicle presentation and the game-view handoff.
Hussain prepares Los Pollos/RV environment art, Bader supplies characters, and
Qasim supplies interface icons under the confirmed sprite split.
**Reviewers:** All three. **Dependencies:** Scene layout and assets, map defaults/
lock policy, lobby movement/clock/state schemas, Rel3c bindings, and implemented setup.

**Reason/impact:** This adds a recognizable social waiting space and departure
sequence while preserving server start timing. Free movement requires additional
room state and rule/input checks; re-estimate the lobby work and artwork before
committing dates. Basic replay remains the combat match beginning at arena
spawn; lobby wandering and the departure cutscene are outside that recording.

Planned acceptance checks; none have run:

- All clients share the Los Pollos scene, participants, current destination,
  character identities, code, countdown, and authorized map updates.
- Reject non-host/unauthorized map changes, invalid maps, and changes after
  the agreed lock; map selection never resets timers or changes membership.
- Clients agree on bounded lobby positions; chat
  focus prevents movement, and combat actions have no effect there.
- Under the Approved timing, verify late joins, departures, character changes,
  countdown cancellation, delayed delivery, and backgrounded clients.
  No client animation acknowledgement gates the server match start.
- In Chrome/Firefox, avatars enter the RV, it drives off, and all players appear
  at their authoritative corners in either map; cleanup leaves no held keys,
  old listeners, subscriptions, or animation drivers. Profile with four clients.

## Existing rules that still apply

- Quick play keeps the approved oldest-eligible-room ordering, now restricted to
  public rooms; private and reserved rematch rooms are excluded while ineligible.
- Code joins obey the same phase, capacity, deadline, atomic admission,
  and one-connection/one-membership checks. Codes cannot bypass a rematch
  reservation for an existing participant.
- Keep the provisional lobby timing: second arrival starts the 20-second wait;
  four during the wait starts the ten-second countdown sooner. A join during
  countdown preserves its deadline; countdown expiry closes admission.
- A code does not reserve a seat in a public lobby. Random arrivals may fill it,
  so the UI must show capacity and the time remaining. Codes never reopen an
  active match or extend its countdown.
- Empty waiting/countdown rooms are removed. No spectator admission, manual
  start, ready voting, or active-match reconnect is approved by this decision.

## Approved code policy

**Decision status:** Approved by Bader on 2026-10-10: codes-only initial release,
six-letter code format, and a new code for each rematch room.
Invite links, URL-based prefill, and Copy invite link are outside initial scope.
This supersedes the earlier code/link entry direction and invite-link proposal.

**2026-12-23:** Invite links with code prefill are now implemented but only
**Proposed**; Bader's decision is pending in the
[checklist](../planning/OPEN_DECISIONS.md#3-rooms-player-names-chat-and-results).

**Implementation status:** Implemented and checked for live admission and the
server rematch API; [evidence](../technical/LOBBY_ADMISSION_CHECKS.md). Full rematch
UI/protocol and remaining resource budgets are pending.
**Owner:** Hussain. **Reviewers:** Bader and Qasim.
**Dependencies:** Server-issued room identity, nickname rules, atomic admission,
and lookup/join responses. The user-authorized admission schema is now
[implemented](../technical/MESSAGES.md#implemented-lobby-entry-paths); remaining
resource limits are Open.

| Choice | Policy |
| --- | --- |
| Display code | Six uppercase ASCII letters from `ABCDEFGHJKLMNPQRSTUVWXYZ`, excluding I/O; example `KQMPTR`. Use the same format for public and private rooms |
| Code entry | Trim surrounding whitespace and uppercase ASCII a–z; require exactly six allowed letters. Accept ` kqmptr `; reject digits, internal spaces, missing letters, and other characters with visible feedback |
| Generation | Server generates random candidates and checks its live code registry. [Approved allocation tuning](#approved-code-allocation-tuning) allows at most 16 candidates total; failure must not create an empty room or membership |
| Identity | A code maps to one server-issued UUID room identity. Nicknames, characters, and codes are not room IDs |
| Stability | Assign once at room creation. Joins/leaves, visibility/map changes, countdown, gameplay, and results do not change that room's code |
| Admission lifetime | Code joins work only while the room is waiting/counting down, before the deadline, with an unreserved slot available. Playing/results rooms keep their identity but are closed to admission |
| Deletion and reuse | Delete the code mapping with the room. Always generate a fresh random candidate for a new room, rather than deliberately recycling deleted codes. Uniqueness is checked against live rooms; a short code may coincidentally be reused later, including after a server restart |
| Rematch | The approved rematch creates a new room, so issue a code distinct from the previous room's code even if its mapping has already been removed. Show the new code when admission is confirmed. Old codes never redirect to the rematch |
| Joining | Enter nickname and code, then press Join. Typing or copying a code creates no membership or timer |
| Already joined | Do not transfer automatically. If the code targets the current room, keep its membership. Otherwise explain that the player must leave the current room first; approved leave/forfeiture behavior applies |
| Failures | Explain invalid/expired, full, reserved, or already-started targets without routing elsewhere; keep the nickname available for another attempt. Exact error fields/messages remain Open |
| Copy controls | Copy code copies the six letters. If clipboard access fails, leave selectable text available for manual copying and do not claim success |

**Reason and impact:** Six letters are easy to read aloud/type and fit the lobby.
Codes-only joining supports friends without invite URL parsing or an additional
copy control. A code identifies the current room using it, so it is not a
permanent invitation. New rematch codes follow the approved new-room policy.
The tradeoff is that a deleted code may coincidentally identify another future
room; codes are intended to be shared for a current lobby. Invite links may be
considered later and have no scheduled task in the initial release.

Use server-side randomness for code creation, outside deterministic gameplay
actions/recordings. Node's built-in [crypto.randomInt](https://nodejs.org/docs/latest-v24.x/api/crypto.html#cryptorandomintmin-max-callback)
provides bounded integer selection without modulo bias; generate letters from
the alphabet and still check collisions. Supply generated values to room-state
operations rather than reading randomness inside recorded actions. Normalize code
entry into serializable inputs and use supported Rel3c UI/lifecycle APIs for
presentation and Join/Copy events. This policy adds no dependency or runtime pin.

Keep only the live room/code registry, which follows the eventual room budget;
do not retain an unbounded archive of issued codes. Server restart clears these
in-memory rooms and their mappings. Lookup/request rate limits and payload size bounds remain separate
resource/protocol decisions to agree before integration.

Policy acceptance cases; implemented admission checks and remaining limits
are recorded in [the check record](../technical/LOBBY_ADMISSION_CHECKS.md):

- Public/private creation produces the same format, and every room's participants
  see the same copyable code. Lowercase/outer whitespace normalize alike.
- Invalid inputs create no room/member/timer. Force repeated generation collisions:
  existing mappings stay intact, and bounded retry failure leaves no partial room.
- Code joins race the last slot and countdown expiry; neither admits a fifth
  player, starts late, bypasses reservations, or silently assigns elsewhere.
- Visibility changes, joins/leaves, and match phases keep the code stable. Room
  deletion removes its mapping; the next rematch gets a new code.
- Typing/copying only changes local UI; repeated joins preserve one
  membership. An existing member is not moved to another room without leaving.
- In Chrome/Firefox, Copy success/failure feedback matches the clipboard result,
  manual selection remains possible, and copying/typing does not affect gameplay.
- Repeated rooms/restarts leave bounded lookup state. Replay contains no code-entry
  or network side effects, and approved room cleanup removes its code mapping.

<a id="proposed-allocation-tuning"></a>

## Approved code allocation tuning

**Prepared:** 2026-10-10. **Approved by Bader:** 2026-10-10.
**Decision status:** Approved.
**Implementation status:** Implemented and checked for admission and the server
rematch API; see the [check record](../technical/LOBBY_ADMISSION_CHECKS.md#c2-acceptance-audit).
Full post-match protocol/UI integration remains pending.

**Approved decision:** Try at most 16 random code candidates per room creation:
one initial candidate and up to 15 additional candidates. Use the Approved
six-letter alphabet and live-code uniqueness policy; reject the previous room's
code when creating its rematch, even if that old mapping was removed.

Check eligibility and claim the candidate in the serialized room-creation
operation. Two concurrent creations cannot both acquire the same code. Create
the room, registry entry, Host/member claims, and timers as one successful
operation; collision/exhaustion leaves existing rooms and memberships unchanged.
Do not overwrite an occupied mapping or leave a partial empty room behind.

If all 16 candidates are unavailable, return a temporary creation failure and
let the player explicitly try again. A failed rematch creation/transfer preserves
the old results membership, local result, and replay. Apply Approved request-ID
deduplication so a repeated request does not start another allocation or room.
Wire error names/fields and exact UI wording remain schema/presentation decisions.

**Reason and impact:** The registry guarantees uniqueness; random generation
alone cannot do so. A finite attempt cap bounds each creation operation and gives
it a defined failure path. Sixteen is an initial tuning choice, not a measured
capacity limit. Room creation rates, maximum live rooms, request/cache budgets,
and general resource/abuse limits remain Open; this decision settles only
allocation attempts and clean failure.

**Owner:** Hussain for allocation/room creation. **Reviewers:** Bader and
Qasim; coding assignments are Approved. **Dependencies:** Approved code format,
rematch/transfer policy, request duplicate handling, agreed failure schemas, and
server setup. **Acceptance cases (server admission/allocation checks passed; full post-match integration pending):** Force 15 rejected
candidates followed by a valid 16th and verify success; force 16 rejections and
verify failure with no 17th attempt or leaked room/member/timer. Race identical
candidates, reject an excluded rematch code, repeat the same request, and verify
the registry and old membership/results remain correct.

## Approved host controls

**Decision status:** Approved by Bader on 2026-10-10, including host map-choice authority.
**Implementation status:** Initial/transfer Host and host-only visibility/map
controls are implemented and checked in the waiting view. Full lobby/gameplay
integration remains pending. See [control evidence](../technical/LOBBY_ADMISSION_CHECKS.md#host-label-and-host-only-lobby-controls).
**Owner:** Hussain. **Reviewers:** Bader and Qasim.
**Dependencies:** Identified room membership, serialized join/leave/deadline
operations, agreed room-update/control responses, and map-selection details in
GAME_RULES.md section 9. The role controls visibility and the map setting;
the authoritative Node server continues to run every match.

| Choice | Approved policy |
| --- | --- |
| Initial host | The first admitted member becomes host: the creator in a friends lobby, or the first player in a newly created Quick play room |
| Display | Show a Host label alongside the player's nickname; role changes do not change their name, character, or gameplay abilities |
| Visibility control | Only the current host can switch Public/Private while waiting/counting down. The server validates membership, role, requested visibility, and current phase |
| Map control | Only the current host can choose super meth lab or desert with cooking RV. The server validates the request and publishes the selected setting to all members; the map-change deadline/default details are recorded in GAME_RULES.md section 9 |
| Switch behavior | Public allows Quick play to fill unreserved slots; Private excludes automatic assignment. Both accept code joins. Preserve the room code, existing members, reservations, and countdown/wait deadline |
| Join/switch races | Serialize the change with admission/departure and due deadlines. A Quick play admission committed before a switch to Private stays admitted; later automatic joins choose another public room |
| Host departure | On Leave or detected disconnect, immediately transfer host to the remaining member with the earliest admission order in this room. Do not use nickname, UUID text, or a browser timestamp for ordering |
| Elimination | An eliminated player who remains connected/member keeps the host role; elimination alone does not count as leaving |
| Active/results phases | Keep role identity and transfer on departures, but disable visibility changes outside waiting/countdown. Host departure never cancels or restarts a continuing match |
| Empty room | Apply approved cleanup: delete an empty waiting/countdown/results room and its controls/timers. Continuing active matches use the approved forfeiture/outcome rules |
| Rematch host | The first returning participant admitted to the shared new room becomes its host; do not wait for the previous host. Inherit the old room's visibility as approved |
| Scope | Host controls visibility and map setting; automatic countdown remains in force. No host Start button, kicks, bans, other rule editing, or manual host nomination is added by this decision |

**Reason and impact:** One visible host gives the group a clear person to control
whether strangers can fill the room and which map the group plays. Automatic transfer keeps the lobby usable
when that person leaves. Bader displays role changes and Hussain validates them;
Qasim reviews phase/outcome boundaries so host changes never affect simulation.
Map/visibility control requests, setting fields, and responses were Approved by
Bader on 2026-10-12 in [MESSAGES.md](../technical/MESSAGES.md#host-setting-request-recommendation).
The scoped preview implementation records role/control fields and responses in
[MESSAGES.md](../technical/MESSAGES.md#implemented-lobby-host-controls).
Host identity/full-room schema review and integrated checks remain pending.

Host acceptance cases; initial/transfer Host and waiting-page controls are checked
in the admission slice; gameplay checks remain pending:

- Creator/first automatic arrival becomes host; all clients agree on the role.
  Non-host, departed, and malformed requests cannot change visibility, map, or timers.
- Public/Private changes keep the code/members/deadlines intact. Code joining
  works in both; Quick play selects only eligible public rooms.
- Race the final slot, host departure, visibility changes, and countdown expiry;
  each committed operation uses the current role/phase, with no late admission.
- Departure transfers to the earliest remaining admission, including simultaneous
  first joins/departures. Empty-room cleanup leaves no host/control resources.
- Elimination alone preserves the role. Active host forfeiture does not restart
  play or change the approved winner/draw calculation.
- The first rematch arrival gets the role even when the former host stays on
  results/replay; the new room inherits visibility and its own approved code.
- Host map choices are synchronized and use the current host/phase/deadline;
  rejected choices preserve the setting and the countdown.

## Remaining discovery and protocol choices

Public lobby-list deferral is Approved below. Scoped user-authorized admission/host
messages are recorded in MESSAGES.md; remaining schemas, acknowledgements and
request limits remain Open in INTERFACES.md. The initial
release uses Quick play, Create lobby, Join by code, and Copy code; invite links
are deferred. The [approved rematch policy](POST_MATCH.md#approved-shared-rematch-lobby-policy)
creates a new room, inherits visibility, and uses the approved new-code rule.

### Approved public lobby-list scope

**Decision status:** Approved by Bader on 2026-10-10.
**Implementation status:** Not started; verification pending.

Keep the initial release to Quick play, Create lobby, Join by code, and Copy code.
Defer a searchable or browsable public room list. Quick play already finds an
eligible public room; a visible code lets friends join that exact room, including
one found through Quick play. Public/private visibility retains its approved
meaning even without a room-list screen.

**Reason/impact:** The existing entry options cover automatic matching and
playing with friends. A room list adds another screen, live list updates, filters,
and stale/full-room handling without being required for those flows. Deferring it
keeps the first implementation focused on admission, countdowns, and shared play.
Revisit it if player feedback shows a need to browse by map or room occupancy.

**Owner:** Hussain. **Reviewers:** Bader and Qasim.
**Dependencies:** Approved entry/code/visibility rules and agreed entry/join
schemas before entry-screen and discovery-protocol implementation.
**Acceptance when implemented:** The four entry actions cover public matching,
private creation, exact public/private code admission, and sharing the visible
code. Private rooms remain excluded from Quick play. Document and check these
flows with separate clients; a room-list screen or list-publication protocol is
outside the initial release under this approved scope.

## Approved connection recovery

**Approved:** Bader, 2026-10-10. **Decision status:** Approved.
**Implementation status:** Not started; connection/server/browser checks pending.

**Approved policy:** Use explicit manual rejoining for the initial release.
Defer automatic reconnection, resume tokens, and restoration of an old membership.
This extends the Approved fresh-manual-join identity and manual results fallback;
active-match forfeiture/no reconnect stays Approved. Heartbeat/disconnect-detection
follows the separate [Approved timing policy](../technical/TIMING.md#approved-heartbeat-and-disconnect-detection);
message/error schemas remain Open.

| Situation | Approved player flow |
| --- | --- |
| Connection fails before joining | Keep the nickname/code draft and show connection feedback with an explicit retry; no player or room is claimed without successful admission |
| Connection closes in waiting/countdown | Stop input and disable sends; show Connection lost and offer Back to join. Preserve nickname and the last room code as editable entry drafts, then use a fresh connection only when the player explicitly joins |
| Joining the previous lobby again | Use explicit code admission with a new UUID, subject to current capacity, phase, nickname conflicts, and reservations. Restore no old seat, host role, or character ownership; select an available character under the approved policy |
| Previous room full, expired, or started | Explain the normal code-join failure; keep drafts and offer deliberate Quick play or another code. Never silently send the player elsewhere |
| Connection closes during play | Stop gameplay input/updates and show connection loss; offer Back to join. Do not locally invent an outcome or let a fresh join restore the active participant. Server forfeiture occurs only after detected departure under the approved rule |
| Connection closes on results/replay | Keep the completed result/recording and offline replay controls. Show unavailable online actions and offer the already Approved return to nickname entry for a fresh manual join |
| Uncertain pending join/chat/transfer | Do not automatically resend. Keep existing local results/drafts as applicable; a later explicit fresh join is a new admission, not proof that the earlier request succeeded |

Clear held keys on loss/navigation and dispose the failed connection's subscriptions
and view-owned effects. Ignore subsequent delivery from a disposed connection or
previous room/match; exact generation/context fields need agreement in INTERFACES.md.
Healthy connections still follow Approved rematch identity retention and are not
closed merely because a screen changes or a finished server room expires.

Apply due server transitions and detected departures normally. Detection releases
membership, host authority, and return eligibility under existing policies. A new
connection cannot claim an old UUID, reserved seat/name, or host role by knowing
the nickname/code. If the old connection has not yet been declared departed,
its name/seat may still be held; apply existing conflict/capacity feedback rather
than evicting it or bypassing reservations. Initial detection timeout tuning is Approved
in INTERFACES.md; implementation and real-network verification remain pending.

**Reason/impact:** An explicit rejoin keeps failure handling understandable while
avoiding a second identity-restoration system in the first release. It trades
automatic convenience for clear admission and ownership rules. Players can still
rejoin a friends lobby by its code whenever that lobby remains eligible.

**Owner:** Hussain. **Reviewers:** Bader for UI/results/replay and Qasim
for departure/input effects. **Dependencies:** Approved identity/admission/Leave/
rematch rules, Approved transport detection, agreed error schemas, and implemented lifecycle cleanup.
Re-estimate connection/UI work once those details are agreed.

**Acceptance when implemented; checks pending:**

- Exercise initial-connect failure and losses in waiting/countdown/playing/results
  with separate clients; drafts persist, sends stop, and no automatic retry occurs.
- Manual code rejoin gets a new UUID only on successful admission; full/started/
  missing/conflicting targets never silently route elsewhere or regain old ownership.
- Detection removes the old member and transfers host normally; before detection,
  a fresh connection cannot take a held name or reserved seat by claiming its identity.
- Active loss follows server forfeiture with no resumed active membership or
  locally fabricated winner. Local completed replay works without a connection.
- Failed/old sockets do not deliver into new views; repeated failures/rejoins leave
  no held keys, stale subscriptions, extra sockets, or growing histories. Verify
  actual input and feedback in Chrome/Firefox before calling recovery complete.

## Ownership and planned checks

**Owner:** Hussain for server lookup/admission and entry/lobby screens.
**Reviewers:** Bader and Qasim. **Dependencies:** Setup, nickname validation,
agreed request/room data, code lifecycle, and rematch reservation rules.
Keep placeholders for presentation. Admission checks, including separate-client
coverage, are recorded in the [C2 audit](../technical/LOBBY_ADMISSION_CHECKS.md#c2-acceptance-audit);
full gameplay and cross-machine checks remain pending.

Completion requires separate-client checks showing that a Quick play participant
can share the visible code and a friend reaches that exact room. Verify
public automatic admission, private exclusion, and code entry for both. Race a
code join against Quick play for the last slot and against countdown expiry;
never admit a fifth player or a late active participant. Check invalid/full/
expired codes, repeated joins, reservation enforcement, room deletion,
and text/input/lifecycle behavior in Chrome and Firefox.
