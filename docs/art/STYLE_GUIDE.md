# Bombing Bad — UI and art style specification

**Updated:** 2026-10-29. **Maintainer:** Bader. **Reviewers:** Qasim and Hussain.

## Approved top-down presentation — 2026-10-29

**Approved by Bader:** 2026-10-29 in the project conversation: switch from
isometric to **top-down**. **Reason:** Bader selected the new viewing direction
after reviewing smooth/cartoon Walter samples. This supersedes the earlier
isometric camera, diamond ground footprints, diagonal screen-facing mapping,
and isometric generation briefs for new arena, lobby and RV artwork.

Use an orthogonal overhead grid: logical right is screen right and logical down
is screen down. Floor and flame footprints are square cells. Preserve the smooth
2D direction and Walter's requested cartoon treatment and 2:1 character
height:width target; that character ratio is unrelated to tile projection.
The exact character viewing angle/reference and replacement tile/export
dimensions need sample review, not an assumed camera tilt or new numeric default.

**Impact/status:** Documentation decision only; the existing arena renderer,
lobby presentation, exports and browser evidence have not been migrated or
qualified for top-down. Existing southeast Walter samples are style/proportion
references, not accepted top-down directional sprites. Server tile coordinates,
cardinal movement/blasts, collision, map rules and replay data stay unchanged.
Keep the palette, DOM/Rel3c stack, whole-map view, 16:9 stage, top HUD, chat
reservation and viewport fit policy.

**Owners:** Bader updates live/replay presentation, controls legend and character
facings; Qasim reviews floor-aligned hazards/pickups and keeps rule ownership;
Hussain updates map/lobby/RV art and lobby presentation. All three review a mixed
top-down sample before production. Reconfirm floor/wall/flame/pedestal export
boxes and anchors in [ASSETS.md](ASSETS.md#top-down-export-migration), then check
all four cardinal facings, square-cell alignment, full 13 × 11 map/RV fit,
hazard visibility, input/replay consistency, Chrome/Firefox and four-player
performance. No implementation or acceptance check is claimed by this decision.

## Smooth 2D sprite direction — 2026-10-29

**Approved by Bader:** 2026-10-29 in the project conversation: pivot away from
pixel art to smooth 2D sprites. This supersedes the pixel/neo-pixel sprite
instructions and generation prompts below for new artwork. Use smooth contours,
antialiased edges, and soft shading. The industrial theme, palette, DOM rendering,
and existing gameplay remain selected; the subsequent top-down decision above
supersedes the isometric presentation retained at the time of this style pivot.

The first [Walter southeast idle sample](../../assets/source/players/walter-smooth-se-idle-v1/SOURCE.md)
is a generated review candidate, not an accepted shared reference or runtime
export. Review its appearance and small-size readability before full production.
Source resolution does not revise the existing runtime boxes, anchors, direction
count, or animation timing; any needed export revision remains a separate decision.
Chrome/Firefox integration and performance checks remain pending.

**Walter proportion decision — Bader, 2026-10-29:** After reviewing the smooth
sample, Bader requested character height:width **2:1**. The
[v2 southeast idle candidate](../../assets/source/players/walter-smooth-se-idle-v2/SOURCE.md)
measures approximately 2.01:1 across its visible silhouette. This sets Walter's
requested proportions; it does not change the runtime export box or establish
an approved proportion for every character. Final sample acceptance remains pending.

**Walter cartoon refinement — Bader, 2026-10-29:** Make Walter more cartoonish.
Use bold outlines, simpler rounded forms, expressive features and broad cel
shading. The [v3 cartoon southeast idle sample](../../assets/source/players/walter-cartoon-se-idle-v3/SOURCE.md)
preserves the outfit and pose, with an approximately 2.04:1 silhouette. It remains
a review candidate; this request does not accept a shared reference for all assets.

**Decision status:** Mixed — Approved visual direction supplied by Bader:
smooth 2D sprites, cartoon Walter, shared industrial palette, top-down
presentation, top HUD, and 16:9 target; existing Approved
gameplay/asset choices, export/animation contract, character selection,
Los Pollos lobby, creator map choice, and RV departure;
Approved host map-choice authority/defaults/countdown-start lock and RV scenery role;
Approved FHD target/viewport/scaling, typography, and shared art-sourcing workflow;
Open source-art references, top-down tile/export revisions,
and remaining HUD/RV sizes.
**Implementation status:** A local [placeholder arena](../technical/ARENA_DISPLAY.md)
implements the earlier isometric projection, anchors, stage fit, and HUD/chat
reservations. Top-down migration remains pending.
Final artwork, complete screens, and full browser/performance qualification remain pending.

This is the visual reference for asset-generation prompts and UI implementation.
[ASSETS.md](ASSETS.md) tracks owners, deliverables, files, and source records.
[GAME_RULES.md](../product/GAME_RULES.md) remains the gameplay authority;
[INTERFACES.md](../technical/INTERFACES.md) defines data conventions and proposals.
Artwork never changes a pickup's effect, collision geometry, or match outcome.

## 1. Vision and identity

| Subject | Aligned specification |
| --- | --- |
| Working title | **Bombing Bad**; Fulminate remains an alternate name, not a second mode |
| Genre | 2D multiplayer Bomberman-style arcade elimination, with top-down visual presentation |
| Frontend | Rel3c lifecycle, state, DOM abstraction, and normal UI events; images/CSS and DOM text only |
| Rendering | DOM-only. The supplied WebGL/texture-pipeline language is replaced by Rel3c-driven DOM/CSS; no canvas, hidden canvas, WebGL, or invented framework renderer APIs |
| Players | 2–4 participants with distinct corner starts, Approved room-local normalized unique nicknames and distinct characters, with a separate Host label; nickname format/editing and P1–P4 badge removal are Approved |
| Survival | Exactly three lives; last eligible player standing wins, same-step zero survivors is a draw; no XP, levels, currency, or extra-life progression |
| Settings | Both the super meth lab and desert with the cooking RV; one shared UI and sprite style across both |
| Tone | Industrial caution, dark cast iron/brushed steel, smooth readable 2D sprites, hazard yellow, and neon cyan accents; Walter uses the requested cartoon treatment |
| Stage | 16:9 composition, whole playable map visible, top-mounted HUD, and an empty bottom edge; fit/letterbox within available browser space |

The 2026-10-29 top-down decision replaces the earlier isometric visual view.
It is a presentation change: movement and blasts remain cardinal in the logical
grid, walls remain fixed per map, and the authoritative server runs unchanged
gameplay rules. ASSETS.md section 7 separates retained export/animation choices
from the top-down footprint/anchor revisions still needing review; the FHD target and viewport/scaling policy are
[Approved below](#approved-viewport-and-scaling),
and sample integration checks precede full production.

WASD/arrows send the approved logical grid directions. Grid up/right/down/left
appear screen up/right/down/left respectively. Match the control legend and
four character facings to those routes; do not add diagonal movement inputs.

## 2. Palette and design tokens

Use these base colors for UI components and gameplay accents. Share the same
tokens across Rel3c-bound styles, CSS states, and generation prompts. Glow,
opacity, and brightness treatments derive from these tokens. Keep hazards,
players, and pickups distinguishable by shape/label as well as color.

| Token | Hex | Use |
| --- | --- | --- |
| COLOR_METH_CYAN | #00F0FF | Blue meth/speed pickup, digital time, upgrade highlights |
| COLOR_CYAN_GLOW | #00B4D8 | Hover/selected outlines and glow accents |
| COLOR_HAZARD_YELLOW | #F5C400 | Primary buttons, caution borders, warning stripes |
| COLOR_HAZARD_DARK | #1A1A1A | Dark stripe bands and outline contrast |
| COLOR_ELEMENT_GREEN | #1FB255 | Ba logo badge and decorative lab reagents |
| COLOR_HEALTH_RED | #E63946 | Hearts, damage cues, hazardous/critical UI states |
| COLOR_HEALTH_EMPTY | #2B2B2B | Depleted hearts; named token for the supplied empty-heart color |
| COLOR_LAB_STEEL_DARK | #1A1D20 | Panel insets, dial face, and frame backings |
| COLOR_LAB_STEEL_MID | #2D3238 | Chassis, panel bodies, and button backing plates |
| COLOR_LAB_STEEL_LIGHT | #485058 | Metallic borders, bevel edges, and rivets |
| COLOR_TEXT_LIGHT | #ECEFF1 | Names, primary labels, and counters |
| COLOR_TEXT_MUTED | #90A4AE | Secondary labels and inactive text |

The original palette values are retained. The empty-heart color is named here
to keep it out of one-off CSS literals. Arena shading must support the same
accents and preserve hazard contrast; agree a matching source reference/sample
before finalizing floor and character colors.

## 3. Stage, HUD, and screen flow

```text
+--------------------------------------------------------------------------+
| [nickname | ♥ ♥ ♥ | BOMBS 0/1] [COOK TIME 05:00] [RIVALS: 03]       |
| [Other players: names/characters/lives]                 [CHAT control]       |
|                                                                          |
|             ENTIRE TOP-DOWN ARENA        [chat area beside arena]         |
|             All four corners and hazards remain visible                  |
|                                                                          |
|                         Empty bottom edge                                |
+--------------------------------------------------------------------------+
```

The sketch shows a four-player opening, not fixed counts or a measured viewport.
Header/chat space is reserved outside the arena footprint. Use layout space for
chat, never an opaque chat overlay hiding a route, player, bomb, or pickup. The
viewport/scaling policy below is Approved and awaits browser review; final HUD
icon/RV details remain Open. The 16:9 target must not crop a map or force unreadable
tiles/text.

<a id="viewport-and-scaling-recommendation"></a>

### Approved viewport and scaling

**Prepared:** 2026-10-10. **Approved by Bader:** 2026-10-11. **Decision status:** Approved.
**Approval note:** Bader selected FHD as the primary display/testing target while
retaining the reference composition and smaller-window support target. Browser
readability, fractional scaling, and final HUD/RV fit remain unverified.
**Implementation status:** The local [placeholder arena](../technical/ARENA_DISPLAY.md)
implements this fit policy; see its verification record for the tested fixture
and remaining artwork/font/browser qualification.

**Approved decision:** Aim first for **1920 × 1080 (FHD)** display and testing.
Use one **1280 × 720 CSS-pixel design stage**, fit it uniformly inside the available
browser content area, and target **1024 × 576 CSS pixels** as the minimum supported
space. At 1920 × 1080 available CSS content space the stage displays at **1.5×**;
the reference size does not cap output at 720p. Keep the entire arena visible with HUD above and
chat beside it. Preserve 16:9 proportions with unused space around the stage on
other window shapes. Apply this display-only fit to live play and replay, without
changing the authoritative grid, collision body, movement, or sprite source boxes.

| Approved choice | Meaning |
| --- | --- |
| Primary display/testing target | FHD, 1920 × 1080. Test both that available CSS content size (scale 1.5) and ordinary browser windows on an FHD monitor. Browser chrome, OS scaling, zoom, and device pixel ratio can change available CSS space; measure the actual game container rather than assuming monitor resolution equals content size |
| Reference composition | 1280 × 720 at scale 1; top-down square tile size and revised footprint anchors await sample review |
| Minimum support target | Available game container of 1024 × 576 CSS pixels, giving scale 0.8. This means content space after browser chrome/page padding, not monitor resolution; support is a target pending validation |
| Uniform fit | Let W/H be measured available space; use `s = min(W / 1280, H / 720, 2)`, center a 1280s × 720s stage, and scale arena positions/artwork, HUD, chat, and hit areas by that same factor. Never stretch axes independently or crop a map to fill the window |
| Larger/wider windows | Fit within the available dimensions, with an initial maximum 2× scale. Leave unused margins where necessary; do not add camera panning or change logical map dimensions |
| Space reservation | Initially reserve a 96-pixel top HUD band and a 288-pixel chat column beside the arena, leaving 992 × 624 for the arena at scale 1. Keep chat reservation even when closed to avoid resizing the world as chat opens; actual card/icon/font/RV fit must pass review |
| Map overhang | Reserve at least 32 pixels around the arena content; verify each actual anchor/frame and scenery box stays within the reserved region. Both maps, all four corners, flames, player heads, and outside-grid RV scenery must fit without route/hazard occlusion |
| Text/control readability | Start essential nickname/chat/button text at 18 design pixels, giving 14.4 at the minimum target and 27 at FHD content size. Font selection is [Approved below](#approved-typography-and-font-delivery); actual Arabic/Latin shaping/readability checks remain pending. Use DOM text and verify focus outlines, inputs, and pointer targets at fractional scales |
| Smaller space | Continue best-effort whole-stage fit and show a readable resize/fullscreen suggestion outside the playable footprint. Readability below the minimum is unqualified. Do not automatically disconnect, pause the server, alter simulation, or hide the arena behind a blocking message; an active player's existing controls remain available |
| Resize/zoom | Refit presentation only; keep entity nodes/IDs and recorded match state stable. Observe actual available CSS space using supported lifecycle integration, dispose the observer on exit, and avoid arena reconstruction or layout measurements per entity per frame |

For top-down square cells of side T design pixels, the 13 × 11 floor occupies
13T × 11T before artwork overhang and RV scenery. Choose T with actual sample
boxes so that the whole map and scenery fit the reserved arena space. The earlier
768 × 384 isometric footprint and 832 × 448 envelope do not qualify this view.
Font metrics, sprite overhang and the Open RV size/placement must pass fresh
composition checks before claiming supported top-down viewport qualification.

CSS [aspect-ratio](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/aspect-ratio)
can express the preferred stage ratio; content size still needs proper containment.
Use smooth antialiased image rendering for the selected 2D sprite direction. The
[image-rendering documentation](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/image-rendering)
explains scaling algorithms; fractional fit is not proof of visual quality
or identical Chrome/Firefox results. The Approved uniform-fit policy permits
fractional scaling, including 0.8× at the minimum and 1.5× at FHD content size;
it supersedes an integer-only display-scale preference. Verify actual smooth
samples at these scales instead of assuming sharpness from source dimensions.
Keep source PNG sizes unchanged and do not round authoritative coordinates.

**Reason/impact:** One composition gives all three owners clear space for the
whole map, player cards, timer, and chat. Uniform fit handles common laptop window
shapes while avoiding map cropping. FHD is the primary qualification target;
the design stage remains shared reference coordinates, not a maximum resolution.
Font selection is separately Approved below. Final font metrics, HUD icon
exports, RV dimensions, mobile/touch controls, and browser/version qualification remain separate work.

**Owner:** Bader for composition, fit, and live/replay presentation.
**Reviewers:** Hussain for chat/lobby/RV fit and Qasim for hazard/pickup readability.
**Dependencies:** Approved source boxes/anchors and map size, reviewed character/
map samples, actual fonts/HUD metrics, RV bounds, and public Rel3c lifecycle.
**Acceptance when implemented:** Qualify 1920 × 1080 available CSS content first,
then an ordinary browser window on an FHD monitor. Check 1024 × 576, 1280 × 720,
1366 × 650 content, wider/taller windows, and smaller-window fallback with both maps and
four clients. Verify all corners, hazards, chat, 16-character Arabic/Latin names,
HUD/life/upgrade/timer labels, replay controls, pointer focus, and absence of stage
scrollbars. Check Chrome/Firefox at browser zoom 100%/125%/150% and device pixel
ratios 1/1.25/2, including resize during play, replay, and RV departure. Profile
frame intervals/layout/paint and repeated-view cleanup; all checks remain pending.

### Player status — upper left

- Slim steel chassis: dark inset, 2 px light-steel border, readable text.
- Use a 32 × 32 px PNG portrait, as approved in ASSETS.md section 7. Show the
  participant's actual assigned character.
- Show the unique nickname and assigned character; keep a separate Host label
  in the lobby. P1–P4 badges are removed under GAME_RULES.md section 8; identity
  and character-selection policies remain in the appropriate decision documents.
- Exactly three discrete red hearts; depleted hearts use COLOR_HEALTH_EMPTY.
  Five is the approved maximum bomb capacity, not a health limit.
- Show placed/unexploded bombs versus capacity, such as `BOMBS 0/1` or `2/3`.
  Add readable flame-range and speed-level indicators. All three upgrades can
  accumulate; do not imply one exclusive active power-up or a temporary synergy.
- Retain a clear eliminated/departed state for other participants; display their
  authoritative lives/status without computing victory from the cards.

### Cook time — upper center

Use the circular riveted pressure-gauge chassis with dark face and cyan digital
`MM:SS` text. Under the [Approved five-minute match limit](../product/GAME_RULES.md#approved-five-minute-match-limit),
during play it shows **remaining authoritative match time**, starting at `05:00`.
Derive it from 300,000 ms minus confirmed match time; clamp at zero and round only
the human-facing display. Bader approved rounding positive remaining time up to
whole seconds on 2026-10-16: retain `00:01` while any time remains. See the
[supplied-time helper contract](../technical/MATCH_TIMER_DISPLAY.md). A displayed
zero waits for the server's final result.
Freeze the display at the actual end: an early winner can finish with time left;
a timeout draw shows `00:00`. Replay derives remaining time from its captured match
time/limit at the current playback position. This corrects the earlier elapsed-only
art-guide text to match the already Approved timer decision.

During waiting/countdown, explicitly label the server's existing lobby deadline:
the provisional 20-second wait and ten-second start countdown. Visual warning
thresholds remain a tuning choice; the five-minute approval did not select an
additional warning mechanic. Pause in local
replay does not pause a live server or change its countdown.

### Rivals — upper right

Use a compact steel plate, a simple rival silhouette, and a yellow number with
the label `RIVALS`. Count alive, eligible opponents excluding the local player:
two-player opening = 1, four-player opening = 3. Do not show four enemies in a
four-player match. Lives, elimination, departures, and final outcome come from
the server. Use names and assigned characters in the roster so a silhouette does not imply
additional NPC enemies or cartel game mechanics.

### Joining, results, and replay

Carry the same palette/chassis through nickname entry, Quick play, friends lobby,
code entry, waiting/countdown, chat, results, and replay. Show the lobby's
code/copy controls, count out of four, and public/private visibility as recorded
in [LOBBIES.md](../product/LOBBIES.md). Nickname-conflict feedback preserves the
user's draft; enforcement details remain open.

The waiting scene is **Los Pollos Hermanos**, with an Among Us-style character
gathering area and the cooking RV positioned for boarding. The creator/current
host chooses the lab or desert using a visible destination control; all clients
show the server-accepted choice. Keep code, count, Host label/names, character
chooser, chat, and countdown readable around the scene, with an empty bottom
edge and shared palette. Match both restaurant art and RV to the arena's
top-down style, outline weight, top-left lighting, and character scale.

Before play, characters walk into the RV, disappear behind its door/body, and
the vehicle drives away. Then show the selected map with players at their
server-assigned corners. Reuse the approved walk sheets and static RV PNG with
Rel3c-driven DOM translation. This departure happens for both map choices.
The exact Los Pollos layout/interior-versus-exterior composition and RV export
dimensions are Open. Free lobby walking followed by automatic boarding is
Approved; departure in the final 3,000 ms of countdown is also Approved in
[LOBBIES.md](../product/LOBBIES.md#recommended-movement-and-departure-timing).
The server deadline controls match start; local animation is presentation.

Results display the server's winner/draw and final lives, with Play again, Watch
replay, and Leave under [POST_MATCH.md](../product/POST_MATCH.md). Replay offers
Play/Pause, Restart, and Back to results in a top/side control area outside the
replay app's suppressed event handlers. Basic replay excludes chat, seeking,
speed controls, storage/sharing, and network side effects. Chat availability and
limits remain proposals in GAME_RULES.md; styling does not approve those policies.

## 4. Required power-up badges and hazard sprites

Exactly **three pickup types** belong to the initial scope. Give each a centered,
readable sprite and a matching top-down pedestal; its exact shape/export awaits
sample review. The pedestal is visual,
not an obstacle or a change to the pickup cell. Appearance/effect mapping is:

| Pickup | Confirmed appearance | Approved effect | HUD treatment |
| --- | --- | --- | --- |
| Bomb capacity | Bomb with a small piece of meth | +1 simultaneous bomb capacity, maximum 5 | Increase capacity denominator; keep distinct from a placed bomb |
| Speed | Blue meth | +15% of original base speed per pickup, additive; four upgrades maximum (+60%) | Cyan crystal badge plus speed level; base speed is 3 tiles/second |
| Flame range | Chili powder meth | +1 cell beyond center in each cardinal direction, maximum range 6 | Distinct chili-powder silhouette/label plus range value |

These upgrades persist after a non-final hit until match end. Drop chance,
seeded random type, delayed appearance until flames clear, burning pickups,
collection ties, and capped-pickup behavior remain defined in GAME_RULES.md.
Do not depict all drops as guaranteed or let a glow start pickup eligibility.

Placed bombs are a separate asset group: approved 3,000 ms fuse, initial capacity
one and initial range one. Show clear fuse/danger feedback, but animation never
triggers detonation. Explosions cover only the server's cells, including blocking
and chains, and last according to the 500 ms flame policy.

After losing a life, show the approved 1,500 ms protection with a clear outline
or restrained blink. It is recovery feedback, not a respirator pickup; do not hide
the player or suggest protection allows walking through obstacles.

Hazard boots, acid-flask bomb kicking, and a respirator immunity pickup are not
current gameplay/art deliverables. Fulminated Mercury remains a future possible
replacement for the capacity pickup, not the current bomb design. Lily of the
Valley, Ricin, and the honey-labelled methylamine barrel remain undecided future
ideas in ASSETS.md. This style guide does not add or schedule their mechanics.

## 5. Characters and both arena settings

Prepare all five confirmed characters: **Walter White (the cook), Jesse (Season
1), Mike, Hank (short-sleeve shirt), and Gus Fring (yellow suit, no jacket)**.
Do not turn the whole roster into generic hazmat-suit portraits. Use
[Bader's confirmed appearances](ASSETS.md#characters--bader) for character
samples and prompts; obtain any missing description from his existing notes.
Walter's active sheets and v1–v4 previews were retired at Bader's request on
2026-10-27. The [missing four-facing record](../../assets/source/players/walter-turnaround-v1/SOURCE.md)
is an archival handoff. Use the newer smooth/cartoon samples above as style
references and review new top-down cardinal facings before animation production;
the records below are historical.

A [candidate reference and Walter sample](WALTER_SAMPLE_REVIEW.md) are prepared;
the separate [Walter v2 gait candidate](WALTER_V2_REVIEW.md) keeps that reference
identity and remains subject to the same review gate.
Shared reference acceptance remains Open. Follow the
[Approved shared art-sourcing/sample workflow](ASSETS.md#approved-shared-art-sourcing-and-sample-review). The
approved export contract uses four logical directions, one idle frame and six
walking frames per direction following
[Bader's 2026-10-15 revision](ASSETS.md#approved-six-frame-walk-revision).
Existing v1/v2 samples are historical two-frame comparisons. The separate
[Walter v3 six-frame candidate](WALTER_V3_REVIEW.md) has prepared exports/preview
evidence; natural-walk polish and shared review remain required before full production.
The separate [Walter v4](WALTER_V4_REVIEW.md) changes only three contact cells;
new component checks preserve the contract, while contour/support-foot findings
and independent/team acceptance remain open. No new style reference is selected.
[ASSETS.md section 8](ASSETS.md#8-approved-character-selection) records the
approved automatic free-character assignment, optional lobby/countdown selection,
no room duplicates, and lock at match start. Implementation/checks remain pending.

Use one smooth 2D style, top-left lighting, consistent outline weight, and scale.
Keep active players recognizable through silhouette and nickname;
neon color alone is insufficient. Source free assets or generate with AI as
planned; retain editable/original outputs, prompts, and source/license records.

| Setting | Artwork direction | Gameplay constraints |
| --- | --- | --- |
| Super meth lab | Industrial steel, red-concrete accents, restrained tanks/equipment, crates/boxes as block appearance candidates | Approved regular-pillar/narrow-corridor direction; exact fixed wall cells still open |
| Desert with cooking RV | Top-down desert floor/walls/blocks and RV artwork in the same smooth 2D style; shared UI tokens | Approved staggered-obstacle/open-route direction and non-interactive outside-grid RV; exact walls Proposed and RV display placement/export Open |

Both use the approved **13 × 11** grid including border, about **70%** eligible
random blocks, and all four reserved corner starts with two clear inward cells
on each axis. Different maps can have different fixed wall patterns. Environment
props must match their agreed wall/block/decoration role; an illustrated tank,
barrel, crate, or RV does not create a new collider. Host map choice is Approved;
defaults/countdown-start lock and the RV scenery role below are also Approved.
Tall artwork must not hide paths, bombs, flames, pickups, or corner escape lanes.
[Starting-corner assignment](../product/GAME_RULES.md#10-approved-starting-corner-assignment)
is Approved: random opposite corners for two players and shuffled distinct corners
for three/four. Keep character appearance independent of spawn;
display the server's initial positions after RV departure.
[GAME_RULES.md section 9](../product/GAME_RULES.md#9-map-selection-and-rv-decisions)
records Approved host map choice, initial/rematch defaults and countdown-start lock,
and the Approved non-interactive RV beyond the desert's upper/rear border.
[Exact wall layouts](../product/GAME_RULES.md#11-exact-wall-layout-recommendation)
are proposed as concrete lab/desert grids; approval and gameplay checks remain
pending. RV display placement/export remain open.

## 6. Buttons, panels, and logo

- Primary buttons use hazard yellow, dark 45-degree caution stripes on top/bottom
  bevels, and a heavy 2 px outline. Borders/rivets use shared steel tokens.
- Hover and keyboard focus use a cyan outline/glow; hover can brighten the face
  by 15%. Pressed state shifts the face down 2 px and compresses the shadow.
  Disabled/pending/error states remain readable and distinct.
- Bind normal events/state through Rel3c; use CSS for visual pseudo-states without
  adding out-of-framework listeners. Keep chat focus separate from gameplay input.
- Logo reads **Bombing Bad**, using chemistry-inspired `[B]`/`[Ba]` tiles with
  yellow/green fills and heavy industrial lettering. Remove the draft's arbitrary
  atomic-number/mass strings; exact logo typography and any accurate scientific
  annotations remain artwork choices. Fulminate is an alternate title only.
- Use DOM text for names, codes, timers, labels, and counters. Preserve Arabic/
  Latin readability; do not bake user text into AI images or parse it as HTML.
  A stencil heading font and digital timer face are the direction; the
  [font roles and delivery below](#approved-typography-and-font-delivery) are Approved.

<a id="typography-recommendation"></a>

### Approved typography and font delivery

**Prepared:** 2026-10-11. **Approved by Bader:** 2026-10-11. **Decision status:** Approved.
**Implementation status:** Reviewed source/runtime fonts and combined Walter/arena integration are recorded in [FONT_ASSETS.md](FONT_ASSETS.md) and [FONT_INTEGRATION.md](../technical/FONT_INTEGRATION.md#combined-arena-validation--2026-10-16). Live/replay typography, final HUD packing, team review and performance acceptance remain pending.

**Approved decision:** Use readable body fonts for essential information, a stencil
face for large fixed headings, and one segmented face for the timer. Keep all
names, chat, labels, and timer values as Rel3c-managed DOM text.

| Role | Approved font and use |
| --- | --- |
| Names, chat, controls, codes, and ordinary HUD labels | Noto Sans for Latin text with Noto Sans Arabic for Arabic glyph coverage and a system sans-serif fallback. Use regular 400 and emphasis 600; retain the Approved 18-design-pixel starting size and review actual line height/card fit |
| Large fixed Latin headings and logo lettering | Black Ops One, regular 400, at an initial 32 design pixels or larger. Use its existing heavy stencil shapes; keep user-generated text and small controls in the body fonts. Arabic text uses the body stack rather than forcing it through the stencil face |
| Cook-timer digits only | DSEG7 Classic Regular (`DSEG7-Classic`), initially 32 design pixels, for the five-character ASCII `MM:SS` value. Keep the timer label in the body font; reserve a stable display box and use a monospace fallback if the font is unavailable |

**Delivery/loading:** Serve prepared WOFF2 files from this application's origin,
under the proposed `public/assets/fonts/` folder, with no runtime Google Fonts
request or font npm package. Include only required faces/weights; keep full shaping
data for supported Arabic text and test mixed-script names/chat. Display usable
fallback text while fonts load or fail; font completion never delays admission,
input, countdown, or the server match. Reserve HUD/timer geometry so font changes
cannot cover the arena or shift controls onto hazards. Do not measure every label
per frame or record font-loading objects/events as replay state.

Use browser text shaping and isolated automatic text direction for user-provided
names/chat; keep room codes and timer values in their own left-to-right runs.
Never reverse characters manually. This selects text rendering support, not a new
translated-interface or touch-control requirement.

**Source evidence checked on 2026-10-11:** Google Fonts distributes
[Black Ops One](https://github.com/google/fonts/tree/main/ofl/blackopsone),
[Noto Sans](https://github.com/google/fonts/tree/main/ofl/notosans), and
[Noto Sans Arabic](https://github.com/google/fonts/tree/main/ofl/notosansarabic)
with their SIL Open Font License 1.1 files. Its Black Ops description recommends
medium/large use; Noto Sans Arabic's description identifies Arabic-script support.
The [DSEG author repository](https://github.com/keshikan/DSEG#license) documents
OFL 1.1 and its [CSS](https://github.com/keshikan/DSEG/blob/master/css/dseg.css)
identifies the selected Classic Regular face and WOFF2 format. During preparation,
record exact revisions/releases, original files, exported-file hashes, and each
bundled copyright/license in ASSETS.md. Do not use DSEG's older differently
licensed releases. That describes the 2026-10-11 source-evidence check; later prepared files and exact pins are recorded in [FONT_ASSETS.md](FONT_ASSETS.md), with component integration evidence above.

**Reason/impact:** The logo/headings and gauge retain the industrial/digital
direction while ordinary text has one readable shared stack for Latin/Arabic.
Four families cover these distinct roles, so font byte size and loading work
must be measured; this is an Approved visual choice, not proven readability/performance.
Font choice does not select the source-art reference, final HUD/RV dimensions,
or exact logo composition/chemistry annotations.

**Owner:** Bader for font preparation, source records, and UI integration.
**Reviewers:** Hussain for nickname/chat shaping and Qasim for HUD/logo consistency.
**Dependencies:** Approved palette/viewport, actual HUD metrics, existing text-input
policies, source/license records, and public Rel3c lifecycle.
**Acceptance when implemented; checks pending:** Review FHD first, then reference
and minimum sizes in Chrome/Firefox with maximum-length Latin/Arabic/mixed names,
Arabic chat/diacritics, numbers/codes, and timer values from `05:00` to `00:00`.
Verify joined Arabic glyphs, correct text direction, no clipping or hidden hazards,
stable timer/card geometry, slow/failed font fallback, usable input throughout,
same-origin font delivery, licenses, and live/replay consistency. Record loaded
bytes and layout/paint/frame work. The initial decision had no font/browser checks; dated component results and remaining gaps are in [FONT_INTEGRATION.md](../technical/FONT_INTEGRATION.md#combined-arena-validation--2026-10-16).

## 7. Rel3c and DOM presentation contract

Use an axis-aligned top-down grid with square cells. Tile side T in design
pixels and revised environment/hazard anchors remain Open in ASSETS.md section 7.
Viewport/scaling follow the [Approved fit policy](#approved-viewport-and-scaling).
Convert logical player-body centers and cell centers using:

```text
screenX = offsetX + gridX * T
screenY = offsetY + gridY * T
```

Offsets fit the full map and artwork overhang inside its reserved play area.
Apply the uniform stage scale to coordinates, frame sizes and anchors once.
The 13 × 11 floor footprint is 13T × 11T before artwork overhang. Test composition
against the Approved viewport/scaling targets before selecting T and revised
footprint/HUD/RV dimensions. Network
units/anchors are separately Approved in
[CONVENTIONS.md](../technical/CONVENTIONS.md#approved-coordinate-units-and-anchors):
project player-body centers and cell centers, then apply the Approved sprite anchors.

Use positioned DOM images/CSS backgrounds, keyed entities, and Rel3c property
bindings. Keep deterministic visual layer/tie ordering and verify overlaps in
the top-down sample; the old isometric x+y depth order is not a new-view contract.
CSS stacking is presentation only. Decorative sprite height adds no simulation
Z axis. Final stacking and revised anchors need mixed-sample validation.

Use smooth image rendering and consistent sprite origins. Do not round server
state or change collision to follow display alignment. Scaling must keep the
whole map readable. The
[approved export/animation contract](ASSETS.md#7-approved-export-and-animation-contract)
sets source sizes/anchors, PNG sheets, row order, and frame timing. Minimum
viewport and uniform scaling/fallback are Approved above;
browser/device checks remain pending;
the contract does not establish verified runtime performance.

Inspect the chosen Rel3c commit's public guide/exports before writing bindings.
Do not invent tile/texture/shader APIs. Keep native sockets/events/DOM nodes out
of recorded state, apply asynchronous results through synchronous serializable
actions, and dispose view-owned input/effects/animations on exit. Simulation,
network updates, and requestAnimationFrame display have separate schedules.
Record authoritative map/entities/timing for replay; reuse the DOM renderer.

## 8. Corrected generation prompts

These reusable text briefs guide artwork generation. Prepare final files to the
retained ASSETS.md section 7 contract and review revised top-down footprint
boxes/anchors before full exports. Every owner uses one agreed style
reference and records the actual
tool, prompt, output, and later preparation in ASSETS.md. Generate artwork only;
use DOM text for runtime labels and review generated counts/colors carefully.
Include section 2's exact palette and the selected reference with every actual
generation request; a generator cannot infer either from a filename alone.

### Prompt 1 — UI components

> Clean component sheet for Bombing Bad, a Breaking Bad-inspired 2D multiplayer
> arcade game. Smooth readable 2D art, dark brushed-steel/cast-iron top headers,
> hazard-yellow buttons with dark diagonal caution bevels, cyan focus accents,
> circular riveted pressure gauge with an empty digital text slot. Three separate
> red heart icons and one depleted-heart icon; empty portrait/name slots,
> bomb-capacity, flame-range, and speed indicators, rival silhouette, lobby code/
> copy buttons, chat and results/replay controls. No baked-in player names or
> numbers. Use the palette in STYLE_GUIDE.md. Transparent component backgrounds,
> aligned framing, strong contrast. No bottom HUD, XP/level/progression bars,
> cash/coins/currency, extra lives, shield pickup, bomb-kicking item, photographic
> texture, or blurred edges.

### Prompt 2 — Superlab arena components

> Matching smooth 2D top-down floor, fixed-wall, and destructible-block components
> for the Bombing Bad super meth lab. Square ground footprints, top-left lighting,
> industrial steel and muted red-concrete direction, clear seams and silhouettes.
> Lab equipment is restrained decoration or a separately approved obstacle role;
> produce tiles/components for a 13-column by 11-row server-defined arena, not a
> baked whole-map illustration. Keep player routes and corner floor boundaries
> unobstructed; avoid tall props hiding hazards. Use the shared style reference
> and palette. No UI, players, random obstacle placement baked into the floor,
> new obstacle mechanics, photorealism, currency, blur, or cinematic camera tilt.

### Prompt 3 — Three required pickup badges

> Exactly three separate Bombing Bad smooth 2D pickup sprites, each centered on
> the same reviewed top-down steel pedestal with a real transparent
> background: (1) bomb with a small piece of meth for bomb capacity, (2) blue meth
> crystals for speed, (3) chili powder meth for flame range. Clear distinct
> silhouettes, cyan/yellow/steel palette accents, top-left lighting, consistent
> scale and framing. No text/numbers, boots, kicking flask, gas-mask shield,
> Fulminated Mercury replacement, coins, additional icons, photographic texture,
> blurry edges, or opaque/checkerboard background.

### Prompt 4 — Desert/RV components

> Bombing Bad desert floor, fixed-wall, destructible-block, and separate cooking
> RV artwork matching the superlab's smooth 2D top-down style, square-cell grid,
> top-left lighting, and shared palette accents. Clear tile seams and readable
> hazards; components will be assembled into a 13-column by 11-row logical grid.
> RV artwork does not decide collision/placement. No baked map layout, blocked
> corner routes, tall decoration hiding bombs/players, UI, currency, realistic
> camera perspective, blur, or extra gameplay items.

### Prompt 5 — Character sample, one at a time

> Bombing Bad character sample for [one confirmed character and approved outfit],
> matching the shared smooth 2D top-down reference, screen-cardinal facings, top-left
> lighting, consistent sprite scale/origin, and transparent background. Preserve
> the character's agreed clothing and readable silhouette. Generate only the
> requested sample pose/state. For the full set, prepare four logical directions
> with one idle and six walking frames per direction in the approved 48 × 64 px
> fixed boxes and ASSETS.md sheet order, with a shared foot anchor at 24 / 56 px.
> The six walk poses form one continuous loop with opposing contact, passing,
> and transition phases; preserve consistent head/torso proportions and ground
> registration through the last-to-first transition. Do not repeat two poses
> across six columns. Follow ASSETS.md for the current sheet sizes and timing.
> No generic replacement hazmat outfit, baked nickname/player number, photo texture,
> blurry edges, random frame arrangement, or extra characters.

### Prompt 6 — Los Pollos lobby and departure components

> Matching smooth 2D top-down environment components for a Bombing Bad waiting
> lobby set at Los Pollos Hermanos, plus a separate cooking RV and suitable door/
> body layering for characters to walk inside. Among Us-style social gathering
> space for two to four characters, shared top-down view, top-left lighting,
> consistent outlined sprites, warm restaurant identity using the approved
> yellow/red/steel palette. Reserve clear gathering/boarding paths and readable
> top/side UI space. Generate the agreed sample composition, not a combat map;
> dimensions/anchors are prepared after layout review. Separate source components
> with real alpha transparency where needed. No baked player names, room code,
> chat, countdown, currency, extra character frames, generic spaceship setting,
> photorealism, blur, blocked boarding route, or bottom HUD.

## 9. Owners and visual acceptance

| Owner | Work | Completion evidence |
| --- | --- | --- |
| Bader | Five characters, shared visual reference, live/replay view integration | Character identity/alignment and nickname readability in real DOM views |
| Qasim | Bombs, explosions, three pickup sprites, hearts, HUD/button icons | Correct appearance/effect distinction and hazards covering server cells |
| Hussain | Both map art sets, Los Pollos/RV environment; joining/waiting/chat screens under the Approved coding split | Whole-map visibility, readable lobby/boarding paths and codes/chat, coherent vehicle departure |
| All three | Day 4 sample review and later integration/performance checks | One coherent sample set before full asset production; no artwork marked ready without evidence |

Keep the existing Days 2–3 sourcing, Day 4 sample review, Day 7 delivery, Days
8–10 integration, and Days 11–12 checks. Re-estimate top-down migration/overlap,
portrait/HUD/font, two-map, and added Los Pollos/RV scene work before committing dates; preserve the testing
buffer. Placeholders keep implementation independent of unfinished assets.

Planned checks, not yet run: every screen uses the shared tokens; exactly three
hearts and three pickup types; all five characters and both maps stay in scope;
RIVALS starts at 1–3; match time is elapsed; full 13 × 11 arena/corner escapes
remain visible; chat/replay controls do not hide hazards or fire gameplay inputs.
Check DOM-only rendering, alignment/depth/overhang, mixed-language text, and
cleanup in Chrome/Firefox. Profile demanding four-player movement/explosions/chat
and live/replay work with frame intervals, dropped frames, and median/p95 costs
before claiming the 60 FPS/no-frame-drop target is met.
