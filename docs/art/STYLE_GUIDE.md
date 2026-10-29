# Bombing Bad — UI and art style specification

**Updated:** 2026-11-03. **Maintainer:** Bader. **Reviewers:** Qasim and Hussain.

## Approved overhead map with front-facing object depth — 2026-11-03

**Approved by Bader, 2026-11-03:** The map stays top-down, while objects have a
"frontish" view. Read this as an elevated orthogonal presentation: visible top
surfaces and front faces give rocks, crates, vehicles and other props height.
The existing elevated character/RV direction supplies the corresponding cue.
Do not render terrain as flat rings viewed straight down.

Keep the ground grid square, logical right/down aligned with screen right/down,
and cardinal movement/blasts unchanged. Use front faces on camera-facing edges;
rear and side outlines are slimmer than the visible front. Preserve the smooth
illustrated materials, top-left lighting and whole-map readability. This refines
the 2026-10-29 top-down direction; it does not introduce an isometric ground grid.

**Implementation:** Desert map exports now use a narrow top lip and a taller
screen-down cliff face, reusing the selected texture strip. Crate placeholders
show a top panel and front panel. Cliff artwork is clipped to solid footprints
so it cannot obscure lanes or hazards. The 12px face at the current 44px scale
is a working sample, not a final prop-height contract. Bader owns display,
Hussain artwork, Qasim collision review; native browser/hazard/performance review
and matching production artwork remain pending. See the
source record.

## Approved smooth art direction for every asset — 2026-10-30

**Approved by Bader:** 2026-10-30. **Decision status:** Approved.
Bader confirmed that the whole game is switching to the smooth themed look of
the generated artwork. This applies to **every asset group**, including all five
characters and portraits, both map sets and decoration, bombs, flames, the three
pickups and pedestals, hearts, interface artwork, Los Pollos and the cooking RV.

**Current style basis:** the generated Walter chibi set:
v1 up/down and
v2 right/left,
with the [neck-mask idle v6](WALTER_IDLE_ANIMATION.md) for small-size comparison.
Supply the actual source images with new generation requests. Earlier southeast
samples are style history; the old industrial neo-pixel board and pixel-art
exports are historical references, not templates for new work.

Walter’s current appearance includes a grey respirator with pink/magenta filter
cartridges hanging around the neck below his beard, matching Bader’s supplied
reference on 2026-10-30. Face, goatee and scalp remain uncovered; no head harness.
See [the appearance/source decision](ASSETS.md#walter-gas-mask-appearance--2026-10-30).
This is clothing and adds no pickup or gameplay effect.

Use smooth antialiased contours, rounded illustrated forms, readable dark
outlines, broad cel shading and restrained soft highlights under top-left light.
Match the generated character's line weight and level of detail at runtime size.
Environment and equipment should belong to the same illustrated world: simplified
materials and readable silhouettes rather than photographic surface noise.
The shared UI tokens below remain exact; artwork can use additional skin,
clothing, sand and material shades without forcing a small indexed palette.

Use the approved orthogonal top-down presentation. Keep cardinal facings, square
ground footprints and logical axes. Walter retains his chibi anatomy and 1:2
width:height target; match the other characters to that cartoon family while
preserving their own outfits, identities and distinguishing silhouettes. This
does not impose Walter's numeric silhouette ratio on every character or prop.

| Asset group | Smooth visual treatment | Readability and scope |
| --- | --- | --- |
| Five characters: Walter, Jesse, Mike, Hank, Gus | Rounded cartoon forms, smooth bald/hair/clothing contours, expressive recognizable faces, coherent head/body scale, broad clothing folds | Keep confirmed outfits and distinct silhouettes; Walter breathes/blinks, Gus has the selected napkin/glasses idle, and Jesse/Mike/Hank's unique idle behaviors remain Open; all use six genuine walk poses per direction |
| Five portraits | Same character design and outfit as the corresponding world sprite, simplified head/shoulder crop and smooth alpha edges | Fit the retained 32 × 32 box; no tiny baked nickname, player number or extra portrait animation |
| Lab floor | Illustrated steel/concrete surfaces, restrained panel seams and red-concrete accents, low-contrast shading | Square top-down footprint; floor detail remains quieter than bombs/flames/pickups |
| Desert floor | Smooth warm sand forms with sparse stylized stone detail and broad shading | Same camera and visual density as the lab; no diamond footprint or baked obstacle layout |
| Fixed walls and destructible blocks, both maps | Simplified steel/equipment or rock silhouettes for walls; distinct illustrated crate/block silhouettes for destructibles | Players can distinguish permanent walls, breakable blocks and passable floor; overhang never hides hazards or escape routes |
| Map decoration and outside-grid RV | Same outlined material treatment and palette accents as playable scenery | Respect the agreed non-interactive role; decoration does not invent colliders or obscure playable cells |
| Placed bomb | Smooth rounded dark body, simple cap/fuse and controlled highlights, readable dark outline | Static base sprite; optional restrained CSS fuse accent; clearly different from the capacity pickup |
| Flame cell | Bold rounded tongues of flame with broad warm color bands, smooth outer alpha edge, consistent two-frame shapes | Fill only server-designated square hazardous cells; no soft glow that disguises the boundary or extra ray/end sheets |
| Capacity pickup | Smooth bomb with a clearly separate small piece of meth | Keep the confirmed +1 capacity appearance; no Mercury replacement |
| Speed pickup | Illustrated blue meth crystals, clean facets and cyan highlights | Distinct crystal silhouette; no boots or new effect |
| Range pickup | Illustrated chili powder meth with warm accents and a distinct silhouette | Keep the confirmed range appearance; no poison or increased-damage implication |
| Shared pickup pedestal | Simplified top-down steel base, consistent outline and shading beneath all three pickups | Decorative only; revised dimensions/anchor still need sample review |
| Full and empty heart | One smooth red full-heart image and one matching dark empty-heart image | Three UI slots reuse these two images; no new life count or animated heartbeat requirement |
| HUD, logo, buttons and other interface icons | Clean illustrated steel/cast-iron chassis, smooth bevels/rivets, hazard-yellow and cyan accents; simplified bomb/range/speed/rival/code/copy/chat symbols | Keep existing fonts and DOM text; labels, timer, names, counts and chat are never baked into art |
| Los Pollos environment | Rounded illustrated restaurant/forecourt forms with warm yellow/red identity, muted steel accents and clear gathering space | Same camera, lighting and outline family as both maps; no baked players or live lobby text |
| Cooking RV and boarding layers | Smooth cream/olive body, simplified panels/windows/roof, coherent dark outlines and separate door/body occlusion where needed | Match character scale; reuse the same vehicle design in lobby and desert; exact boxes/layout remain Open; departure cannot control server start |

**Preparation and display:** Retain smooth alpha edges through cropping, shared
scaling and packing. Use quality antialiased resampling such as Lanczos when
downscaling; inspect the result at the actual export size. Do not impose a
one-source-pixel-per-CSS-pixel limit: use sufficient raster density for the stage
scale and device pixel ratio. Walter's corrected idle uses 4× source density
(192 × 256 raster cells displayed at 48 × 64 CSS pixels), recorded as
`sourcePixelRatio: 4`; see the [density contract](ASSETS.md#smooth-raster-density-correction--2026-10-30).
Prepare from the original generated source rather than enlarging a 1× export.
Do not impose a
16/32/40-color palette, dithering, stepped pixel clusters or nearest-neighbor
reduction on new smooth art. In DOM/CSS use `image-rendering: auto`; new asset
styles must not inherit `pixelated` or `crisp-edges`. Filtering alone cannot turn
an old pixel-art source into a matching smooth asset. Any alpha-noise cleanup
must be conservative, documented and checked without erasing the soft contour.

**Reason/impact:** One smooth visual family across the game replaces the earlier
pixel-art production direction. Keep owners, confirmed appearances, PNG/RGBA,
frame boxes/anchors, animation counts/timing, typography and gameplay decisions.
Review still-Open top-down environment/hazard/pedestal and HUD/RV dimensions
separately; this style approval does not select them.

**Implementation/checks:** Walter's idle subset is exported and integrated.
Other procedural sprites, earlier Jesse and environment samples, old CSS
sampling and dated screenshots do not establish a migrated smooth asset set.
Each owner must prepare matching samples, compare them together in the Rel3c
view at reference/minimum/FHD scales, then verify alpha/anchors, hazard contrast,
live/replay consistency and Chrome/Firefox performance. The visual style basis
is selected; mixed-asset acceptance, full delivery and qualification remain work.

## Walter animated idle — 2026-10-30

**Approved behavior by Bader:** make Walter actually breathe, blink and move
slightly while idle. This replaces his earlier static-idle requirement; the
other roster members retain their selected scope. Preserve the smooth chibi
look, 4× raster density, 48 × 64 CSS frame and planted 24/56 foot anchor.
[Animation/export details](ASSETS.md#walter-breathingblinking-idle-revision--2026-10-30)
and the [v4 integration record](WALTER_IDLE_ANIMATION.md) govern the current
six-pose loop. The source contains open, lowering and closed eyelids for visible
facings and restrained shoulder/hood movement; rear-facing blinking is invisible.
Do not replace these poses with whole-sprite CSS squashing or stepping feet.
Use the existing presentation clock and freeze with replay pause/final time.
Source/export/timing checks do not replace native-scale loop and performance review.

Bader subsequently requested continuous slight up/down motion too. The body
sprite now has a gentle 0 to −1.5 CSS-pixel bob every 1,585 ms, separate from the
held breathing/blink frames. It moves throughout long pose holds while the
logical ground point and shadow remain stationary; it also freezes with replay.
That initial whole-body bob was rejected as underwhelming. The current
[grounded implementation](WALTER_IDLE_ANIMATION.md) pins neutral soles and drives
continuous upper-body breathing/lean while preserving the actual blink poses.
Its initial motion tuning is recorded in manifest `idleMotion` and still needs
visual acceptance; do not revive the previous translateY hover as current guidance.

## Chibi Walter direction — 2026-10-30

**Approved direction — Bader, 2026-10-30:** Walter should read as a **chibi
top-down game character**. Use an oversized head, small torso, short limbs and
simple smooth cartoon shading while preserving his bald head, glasses, goatee
and yellow cooking suit. Bader reiterated a **1:2 width:height** character
target before this request. Earlier adult-bodied samples remain historical
style experiments; they are not the selected proportions for new Walter art.

The new chibi idle set
uses an elevated viewpoint and visible crown. Bader requested left, right and
back views after the down sample; those three candidates are now prepared using
that sample as their reference. Visible height:width ranges from 1.964:1 to
2.184:1, with cross-view proportions/registration still needing review.
The [recreated smooth idle v3](WALTER_CHIBI_IDLE.md) now uses a fresh coherent
four-facing atlas generated from the v1/v2 references, packed into registered
runtime cells and the Rel3c arena. Mixed-asset
acceptance, exact ratio and top-down arena/browser/performance checks remain pending.
This selects a character direction, not a new runtime frame box or gameplay rule.

**Side-head feedback — 2026-10-30:** Bader requested only a slight head-size
reduction in left/right views. The v2 refinement pair
is prepared and used by the requested idle export, retaining the chibi design;
front and back are unchanged. Review the visual reduction and four-view
consistency in the arena. No numeric
head-reduction setting or new frame/anchor contract is approved by this sample.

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

**Impact/status:** Arena/lobby renderer migration and top-down qualification
remain pending; Walter's chibi idle subset is now exported. Existing southeast Walter samples are style/proportion
references, not accepted top-down directional sprites. Server tile coordinates,
cardinal movement/blasts, collision, map rules and replay data stay unchanged.
Keep the palette, DOM/Rel3c stack, whole-map view, 16:9 stage, top HUD, chat
reservation and viewport fit policy.

**Owners:** Bader updates live/replay presentation, controls legend and character
facings; Qasim reviews floor-aligned hazards/pickups and keeps rule ownership;
Hussain updates map/lobby/RV art and lobby presentation. All three review a mixed
top-down sample before production. Reconfirm floor/wall/flame/pedestal export
boxes and anchors in [ASSETS.md](ASSETS.md#top-down-export-migration), then check
all four cardinal facings, square-cell alignment, all selected map sizes/RV fit,
hazard visibility, input/replay consistency, Chrome/Firefox and four-player
performance. No implementation or acceptance check is claimed by this decision.

## Smooth 2D sprite direction — 2026-10-29

**Approved by Bader:** 2026-10-29 in the project conversation: pivot away from
pixel art to smooth 2D sprites. The
[2026-10-30 all-asset confirmation](#approved-smooth-art-direction-for-every-asset--2026-10-30)
sets the current generated chibi reference and production guidance. Earlier
pixel/neo-pixel instructions and archived prompts are superseded. Use smooth contours,
antialiased edges, and soft shading. The industrial theme, palette, DOM rendering,
and existing gameplay remain selected; the subsequent top-down decision above
supersedes the isometric presentation retained at the time of this style pivot.

The first Walter southeast idle sample
is a generated review candidate, not an accepted shared reference or runtime
export. Review its appearance and small-size readability before full production.
Source resolution does not revise the existing runtime boxes, anchors, direction
count, or animation timing; any needed export revision remains a separate decision.
Chrome/Firefox integration and performance checks remain pending.

**Four-facing samples prepared — 2026-10-29:** Bader requested left/right/up/down
idle samples after the view pivot. The
new cartoon set
uses the v3 style reference with direct cardinal facings and visible height:width
approximately 1.90–2.09:1. These are separate source images with differing bounds,
not accepted sheets or a selected shared camera reference. Review the proposed
slightly elevated character view, proportions, lighting and rear boots alongside
the top-down arena before common export preparation or animation production.

**Side-profile feedback and correction — 2026-10-29:** Bader found the first
left/right proportions weird. Forcing the 2:1 silhouette onto side views had
inflated the torso, hands and boots. The
v2 correction pair
instead matches the front view's head/body/leg lengths with naturally narrower
profile depth. Up/down are preserved. This revision approach awaits visual
review; it does not approve a new numeric ratio or change runtime boxes/anchors.

**Walter proportion decision — Bader, 2026-10-29:** After reviewing the smooth
sample, Bader requested character height:width **2:1**. The
v2 southeast idle candidate
measures approximately 2.01:1 across its visible silhouette. This sets Walter's
requested proportions; it does not change the runtime export box or establish
an approved proportion for every character. Final sample acceptance remains pending.

**Walter cartoon refinement — Bader, 2026-10-29:** Make Walter more cartoonish.
Use bold outlines, simpler rounded forms, expressive features and broad cel
shading. The v3 cartoon southeast idle sample
preserves the outfit and pose, with an approximately 2.04:1 silhouette. It remains
a review candidate; this request does not accept a shared reference for all assets.

**Decision status:** Mixed — Approved visual direction supplied by Bader:
smooth 2D sprites, cartoon Walter, shared industrial palette, top-down
presentation, top HUD, and 16:9 target; existing Approved
gameplay/asset choices, export/animation contract, character selection,
Los Pollos lobby, creator map choice, and RV departure;
Approved host map-choice authority/defaults/countdown-start lock and RV scenery role;
Approved FHD target/viewport/scaling, typography, and shared art-sourcing workflow;
Approved generated chibi style basis for every asset; Open matching mixed-asset
reference pack acceptance, top-down tile/export revisions,
and remaining HUD/RV sizes.
**Implementation status:** The shared live/fixture/replay renderer now implements
a [top-down placeholder sample](../technical/TOP_DOWN_ARENA.md). Its dimensions
are working sample settings; final export/mixed-art acceptance remains pending.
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
| Tone | Smooth illustrated cartoon world matching the generated chibi reference, industrial caution, simplified cast iron/steel, hazard yellow and neon cyan accents |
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

For top-down square cells of side T design pixels, the largest 15×15 floor occupies
15T × 15T before artwork overhang and RV scenery. Choose T with actual sample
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
is an archival handoff. Walter's current [chibi idle export](WALTER_CHIBI_IDLE.md)
uses a fresh v3 atlas generated from v1 up/down and the v2 side refinements.
The selected v1/v2 originals remain the style basis; the recreation is a matching
asset revision, not a new all-asset style decision. Use those source references as the
style basis for new characters, portraits, equipment and environments. The older
[v1](WALTER_SAMPLE_REVIEW.md), [v2](WALTER_V2_REVIEW.md),
[v3](WALTER_V3_REVIEW.md) and [v4](WALTER_V4_REVIEW.md) pixel-art samples and
the [earlier Jesse candidate](CHARACTER_REBUILD_REVIEW.md) are historical;
their palette reduction, diagonal facings and sampling are not new export guidance.
Follow the
[Approved shared art-sourcing/sample workflow](ASSETS.md#approved-shared-art-sourcing-and-sample-review). The
approved export contract uses four logical directions, six breathing/blinking
idle poses for Walter, the [selected unique-idle scope](ASSETS.md#approved-character-specific-idle-animations)
for the other characters (Gus napkin/glasses first; remaining behaviors Open), and six walking
frames per direction following
[Bader's 2026-10-15 revision](ASSETS.md#approved-six-frame-walk-revision).
Mixed-asset review and complete smooth animation delivery remain pending.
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

Both use the approved host-selectable **15×15, 13×13, or 11×11** grid including border, about **70%** eligible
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
The largest floor footprint is 15T × 15T before artwork overhang. Test each selected size's composition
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

### Shared brief for every generation request

Attach the actual Walter chibi v1 up/down and v2 profile reference images;
identify them as **style references**, not additional subjects to copy into
equipment or scenery. Prepend this brief to the relevant asset prompt:

> Match the attached Bombing Bad smooth illustrated chibi style: rounded forms,
> clean antialiased dark contours, broad cel shading, restrained soft highlights,
> top-left lighting and simple readable materials. Use the orthogonal top-down
> view for world assets and consistent illustration for UI. Preserve the supplied
> palette roles, subject identity, outfit and approved asset purpose. Keep fine
> detail subordinate to readability at the prepared runtime size. No pixel-art
> clusters, stepped outlines, dithering, limited-color retro treatment, isometric
> diamonds, photographic textures or 3D-rendered finish. Smooth contour alpha is
> required; soft antialiasing does not mean blurred silhouettes. Export dimensions
> and anchors are prepared mechanically after source review. No baked live text,
> checkerboard transparency, unrequested gameplay items or extra animation states.

### Prompt 1 — UI components

> Clean component sheet for Bombing Bad, a Breaking Bad-inspired 2D multiplayer
> arcade game. Smooth readable 2D art, dark brushed-steel/cast-iron top headers,
> hazard-yellow buttons with dark diagonal caution bevels, cyan focus accents,
> circular riveted pressure gauge with an empty digital text slot. Three separate
> heart slots using one red full-heart image and one matching depleted-heart
> image; empty portrait/name slots,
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
> with the selected character-specific idle scope in ASSETS.md (Walter breathing/
> blinking, Gus napkin/glasses, remaining unique behaviors Open) and six walking frames per direction in 48 × 64 CSS-pixel
> fixed boxes and ASSETS.md sheet order, with a shared foot anchor at 24 / 56 px.
> The six walk poses form one continuous loop with opposing contact, passing,
> and transition phases; preserve consistent head/torso proportions and ground
> registration through the last-to-first transition. Do not repeat two poses
> across six columns. Follow ASSETS.md for the current sheet sizes and timing.
> No generic replacement hazmat outfit, baked nickname/player number, photo texture,
> blurry edges, random frame arrangement, or extra characters. Match the chibi
> reference's rounded head/body forms, bold smooth contours and broad clothing
> shading while preserving this character's recognizable silhouette. Walter's
> 1:2 width:height target is not a stretching rule for every character or facing.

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

### Prompt 7 — Placed bomb

> One Bombing Bad placed-bomb source sprite in the shared smooth cartoon style.
> Rounded dark body, clear fuse/cap, broad top-left highlight, readable dark
> antialiased outline, orthogonal top-down presentation and real alpha background.
> Keep it distinct from the bomb-capacity pickup: no attached meth piece or
> pedestal. Static pose only; no explosion, baked fuse countdown, text, glow hiding
> neighboring cells or extra item. Prepare into the retained 48 × 48 frame and
> 24 / 40 ground anchor after review. The authoritative fuse timing is not artwork.

### Prompt 8 — Flame-cell sample

> Two genuinely distinct compatible flame-cell poses for Bombing Bad, matching
> the smooth cartoon reference. Rounded flame tongues, broad yellow/orange warm
> bands, smooth alpha contour and readable hazardous footprint. Both represent
> the same square top-down server-designated cell, with consistent coverage and
> registration. No isometric diamond, standalone long blast ray, separate end-cap
> set, excessive smoke or glow that obscures the cell boundary. Keep source cells
> separate for packing after the top-down frame box/anchor is reviewed; do not
> guess its dimensions. The two poses use the existing 80-ms art timing only
> during authoritative flame lifetime, with no new effect or damage mechanic.

### Prompt 9 — Character portrait sample

> One Bombing Bad portrait of [confirmed character and approved outfit], using
> that character's current smooth world-sprite reference. Recognizable rounded
> head/shoulders, expressive simplified face, matching colors, dark antialiased
> outline and top-left highlights. Real alpha background, generous source margin,
> no frame or text baked over the character. Prepare one static 32 × 32 portrait
> after small-size review; no extra character, animation, identity badge or changed
> outfit. Keep the same smooth visual family as the chibi Walter reference.

### Prompt 10 — Hearts and interface symbols

> Matching Bombing Bad smooth illustrated interface source components: one red
> full-heart icon and one dark empty-heart icon with the same contour, plus only
> the requested symbol from the agreed bomb-capacity/range/speed, rival, chat,
> code/copy, map-choice, results or replay controls. Rounded simple shapes,
> antialiased outlines, broad restrained shading, transparent backgrounds and
> shared yellow/cyan/steel accents. Hearts prepare to 16 × 16; review other icon
> sizes separately. Three UI lives reuse the heart assets, not three different
> heart designs. No baked numbers, timer digits, labels, usernames, new pickups,
> currency/progression or additional replay controls.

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

Planned checks, not yet run: every asset group matches the generated smooth
reference and every screen uses the shared tokens; exactly three
hearts and three pickup types; all five characters and both maps stay in scope;
RIVALS starts at 1–3; match time is elapsed; every selected arena/corner escape
remain visible; chat/replay controls do not hide hazards or fire gameplay inputs.
Check DOM-only rendering, alignment/depth/overhang, mixed-language text, and
cleanup in Chrome/Firefox. Profile demanding four-player movement/explosions/chat
and live/replay work with frame intervals, dropped frames, and median/p95 costs
before claiming the 60 FPS/no-frame-drop target is met.
