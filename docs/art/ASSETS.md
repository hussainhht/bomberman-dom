# Breaking Bad theme and asset checklist

**Decision status:** Mixed — Approved theme/designs/sprite owners and Bader's
supplied UI/art direction, export/animation contract, character selection,
Los Pollos Hermanos lobby, RV departure, desert RV scenery role, FHD/viewport/scaling,
typography, and shared art-sourcing/sample workflow;
Approved smooth look for every asset using the generated chibi style basis;
Proposed exact wall layouts; Open mixed-asset acceptance and remaining display details.
**Implementation status:** Bader requested a Walter rebuild on 2026-10-27:
remove the current sheets and review static samples from each side before
animation generation. The referenced four-facing candidate image and original source record are
[missing from this checkout](../../assets/source/players/walter-turnaround-v1/SOURCE.md);
historical source recovery/review remain pending. Walter's old served
runtime/portrait and v1–v4 review exports are retired into
`assets/source/players/walter-retired-2026-10-27/`; earlier source/prompt/evidence
records remain. Old review URLs are disabled. Walter now uses the
[neck-mask idle v6](WALTER_IDLE_ANIMATION.md) in the arena; mixed-asset
acceptance, walking and browser/performance checks remain pending.
The 2026-10-29 smooth/cartoon Walter samples are available as style/proportion
references. A new four-cardinal idle sample set
is prepared for camera/style/proportion review before new animation production.
The v1 left/right proportions were rejected; the
v2 corrected profiles
now join the unchanged v1 up/down samples for review.
See [top-down export migration](#top-down-export-migration) for the camera change.
The generated chibi look is the selected style basis for all assets;
mixed-asset review, production delivery and full verification remain pending.
On 2026-10-30 Bader requested a chibi top-down Walter with a 1:2 width:height
target; the new down-facing candidate
now has matching left/right/back idle candidates prepared for review; source
proportions still vary between facings. Bader subsequently requested runtime
assembly from v1 up/down and v2 smaller-head profiles. The
[idle export record](WALTER_CHIBI_IDLE.md) documents the 48 × 64 preparation,
(24, 56) anchor, source/output hashes, alpha bounds, Rel3c integration and
available checks. Bader subsequently requested recreation after the global
smooth direction; the active v3 atlas
is newly generated from those references, while the initial composed export
is archived in the v2 source record. Bader then explicitly requested actual
breathing/blinking: [animated v4](WALTER_IDLE_ANIMATION.md) supersedes Walter's
static idle. Other character scope and mixed-asset acceptance remain unchanged. Exact 1:2 proportions and rendered
Chrome/Firefox/performance checks remain pending.
Use the [decision status guide](../planning/OPEN_DECISIONS.md#decision-status-guide) for labels.

**Current idle scope update — recorded 2026-10-31:** Bader selected
[unique character idles](#approved-character-specific-idle-animations), with
Gus's napkin/glasses sequence first. Earlier static-only descriptions below
record the initial contract; the linked revision governs current production.

**Confirmed:** A 2D Breaking Bad-themed game. Find free assets online or generate
them with AI; manual drawing is not planned. All three teammates prepare artwork.
Character designs, map settings, lobby setting/departure, and power-up appearances
below are confirmed.
Candidate reference imagery, earlier Walter samples and a Jesse sample are
retained; the referenced Walter turnaround is missing from this checkout; final asset delivery remains pending. Bonus designs
will be decided later.

Use [STYLE_GUIDE.md](STYLE_GUIDE.md#smooth-2d-sprite-direction--2026-10-29) as the visual reference for **Bombing Bad**:
smooth illustrated art for every asset and top-down DOM presentation, shared palette, a 16:9
composition with top HUD, three hearts, and the three confirmed pickups. This
checklist tracks production and source records. Section 7 defines the approved
export dimensions and animation set, and section 8 defines character selection.
Use the [2026-10-30 all-asset direction and generated chibi reference](STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30).
Matching character-specific and mixed-asset samples still need review. Follow the
[Approved FHD target and viewport/scaling](STYLE_GUIDE.md#approved-viewport-and-scaling);
[typography is Approved](STYLE_GUIDE.md#approved-typography-and-font-delivery).
Other HUD icon sizes and the RV export still need agreement.

**Merged art, 2026-11-06:** Bader chose to merge only the final characters and
maps. `main` keeps the runtime files in `public/assets/` and the source packages
that produced them. Superseded generations, `public/assets/review/` bundles for
them, the desert spline/contour sample and their exporters were left out; they
remain on branch `feat/arena-display` at commit `4a8cde2`. Older records below may
name those packages in plain text.

## 1. Who prepares what

| Owner | Asset groups | Proposed runtime folders |
| --- | --- | --- |
| Bader (Player 1) | All five confirmed characters and agreed animation states; players must remain distinguishable | public/assets/players/ |
| Qasim (Player 2) | Icons and equipment: bombs, explosions, three power-ups, life markers, and interface icons | public/assets/bombs/, explosions/, powerups/, ui/ |
| Hussain (Player 3) | Both combat map sets, Los Pollos Hermanos lobby environment, and cooking RV/boarding scenery | public/assets/arena/, public/assets/lobby/ |

Bader coordinates visual consistency and integrates artwork into the game view.
Each person prepares their own files and updates their checklist/source records.
Screen layouts remain with their coding owners. Qasim still owns map-generation
and collision rules; Hussain's map work here is artwork for the playable arena.

## 2. Confirmed characters, maps, and power-ups

### Characters — Bader

| Character | Confirmed appearance |
| --- | --- |
| Walter White | The cook: yellow suit, glasses and grey respirator with pink filters hanging around the neck (Bader, 2026-10-30) |
| Jesse | Season 1 edition |
| Mike | Familiar yellow button-front shirt; selected by Bader on 2026-10-17 |
| Hank | Short-sleeve shirt |
| Gus Fring | Yellow suit, no jacket |

Prepare all five characters. Matches still support 2–4 players; five character
options do not add a fifth player slot. Character selection/assignment and
the no-duplicates policy were approved on 2026-10-10 in
[section 8](#8-approved-character-selection). Use unique nicknames and distinct
characters for visible identity, with a separate Host label; P1–P4 badges are removed.

Use Bader's confirmed appearances above when preparing character samples and
prompts. Do not substitute new clothing/color defaults or reopen these choices
as a separate outfit proposal. Source images still need to be recorded; obtain
any missing description from Bader's existing notes before generating that asset.

**Mike outfit clarified by Bader on 2026-10-17:** Use his familiar yellow shirt
with buttons. **Reason:** Bader selected the recognizable appearance directly.
**Impact:** Future generated Mike sources use a yellow button-front shirt;
the navy jacket in the existing procedural placeholder is not an approved
outfit decision. Artwork production and visual review remain pending.

The earlier [Jesse replacement sample](CHARACTER_REBUILD_REVIEW.md) has versioned
originals, exports and an opt-in preview. Its pixel-art treatment/diagonal facings
are historical and repeated walk phases remain unresolved. Prepare a new smooth
cardinal sample using the generated chibi reference; do not treat that older
candidate or the procedural roster as matching production artwork.

**South-facing roster samples — 2026-10-30:** At Bader's request,
Jesse, Mike, Hank and Gus now have smooth south-facing idle design samples,
generated from the selected Walter chibi style reference. Originals, exact
prompts, provenance and a common-size comparison are preserved. These are
single-facing static candidates; outfit/proportion/mixed-asset review, other
facings, walk cycles and runtime/browser/performance acceptance remain pending.

**South-facing walk follow-up — 2026-10-30:** At Bader's request, all four now
have six-frame smooth south-facing walk loops
with individual PNG sheets, animated comparisons and head-size/registration
checks against their idle samples. Other facings, final gait/mixed-asset review
and runtime/browser/performance acceptance remain pending. This does not replace
the current four-direction procedural runtime sheets.

**Other walk directions — 2026-10-30:** Bader requested left/right/up walking
for the four new characters. The four-direction walk package
now combines 72 new generated cells with the preserved 24 south-facing cells.
Each character has a four-row walk PNG, metadata and animated comparisons;
within-facing head-size/registration and export checks are recorded. Directional
static idle views, final gait/cross-facing/mixed-asset acceptance and game/
browser/performance integration remain pending. Current runtime art is unchanged.

**Gus elevated walk follow-up — 2026-10-31:** After accepting the higher
left/right idle camera, Bader requested new Gus walks in all four directions,
explicitly top-down. The [current Gus walk package](../../assets/source/players/gus-topdown-walk-v3/SOURCE.md)
contains four directional walks, six frames per direction, generated originals,
head-registration checks, animated previews, exact prompts and provenance.
The earlier roster/Gus walk package is retained. Gait, idle-transition,
cross-facing proportion and browser/performance acceptance and game integration
remain pending; this delivery does not replace current runtime sprites.
After Bader clarified that the far arm must visibly swing forward/back in
opposition to the near arm, v3 corrects both side cycles and checks those
opposite swing extremes. Separate normal/slow side previews and all twelve
frames are provided. Up/down exports and timing are preserved; v1/v2 remain history.
Bader then accepted the right-facing walk and explicitly requested an exact
horizontal mirror for walk left. That selected mirror is made from the final
registered right frames without changing frame order, scale or timing; it is
an authorized exception to independent directional generation for Gus's left walk.

### Approved right-to-left walk mirrors — 2026-10-31

**Approved by Bader in the current conversation:** after accepting Gus's
mirrored left walk, apply the same exact per-frame reflection to Walter, Jesse,
Mike and Hank. Their mirrored walk package
uses each existing final right walk as its source, preserves frame order,
head/pose scale, six-frame timing, centered anchor and up/right/down pixels,
and replaces the left row without regeneration. Earlier independent-left
sources remain history; this instruction supersedes that restriction for all
five characters' left walks. Artwork owner: Bader; reviewers: Qasim and Hussain.
The operation preserves each source's camera, shading and anatomy; it does not
establish new right-walk visual or game/browser/performance acceptance.

**Runtime/art rebuild follow-up — 2026-10-31:** Bader requested promotion of
finished Gus and a new matching top-down walk set for the other characters.
Gus idle/walk are now installed
in `public/assets/players/gus`, with combined 4× metadata, eight-pose idle timing
in the existing fixture/live/replay clocks, and six-frame walks. Previous
placeholder files are archived; portrait pixels remain unchanged. Focused
presentation tests/type checking/build pass; native browser/performance checks
remain pending. The [rebuilt Walter/Jesse/Mike/Hank walks](../../assets/source/players/roster-topdown-walk-v2/SOURCE.md)
use approved Gus pose/camera templates with each character's confirmed identity,
two opposing arm swings and mirrored left. These are new complete walk-review
sets and are installed in the players folders. Matching static neutral poses
replace Jesse/Mike/Hank's procedural idles; Walter's breathing idle and all
portraits are preserved. Walter now uses his walk during live movement and replay.
Previous runtime files are archived. Final native/visual qualification remains
pending; no new unique idle behavior is selected for the other three characters.

### Maps — Hussain

| Map setting | Confirmed direction |
| --- | --- |
| Super meth lab | Lab-themed arena tiles and environment |
| Desert with the cooking RV | Desert arena with the cooking RV |

Both map designs are planned. Bader retained host-selectable 15×15, 13×13, and
11×11 grids on 2026-11-07, superseding the fixed 15×13 revision. The initial block-density target, corner escape reservations and
distinct wall-layout directions retain their 2026-10-10 approval in
[GAME_RULES.md](../product/GAME_RULES.md#7-approved-map-rules-and-layout-direction).
The lab uses regular pillars/narrower corridors as its direction; the desert uses
staggered obstacle groups/more open routes. Host map choice and initial
defaults/countdown-start lock and the outside-grid non-interactive RV role are Approved in
[GAME_RULES.md section 9](../product/GAME_RULES.md#9-map-selection-and-rv-decisions);
[Exact wall grids](../product/GAME_RULES.md#11-exact-wall-layout-recommendation)
are now proposed for review; approval and gameplay checks remain pending.
RV display placement/export remain open.
Qasim implements the agreed layouts/collision rules; Hussain prepares matching artwork. Each map
shows the whole arena, fixes its own walls across matches, randomizes blocks,
and preserves all four starting escape areas, including in smaller matches.

### Los Pollos Hermanos lobby and RV departure — Hussain

**Lobby role Approved — Bader, 2026-10-10; visual direction revised 2026-10-29:**
Prepare a shared Los Pollos Hermanos waiting
environment in the game's smooth 2D top-down style. Characters gather there,
walk into the cooking RV before play, the RV drives away, then players appear
at their assigned corners in the host-selected combat map. This is the common
lobby for both destinations, not another combat arena.

Follow [LOBBIES.md](../product/LOBBIES.md#approved-los-pollos-hermanos-lobby-and-rv-departure)
for the approved experience, free walking, automatic boarding, and departure
during the final 3,000 ms of countdown. Hussain sources/generates
the environment and RV; Bader reuses the five approved character idle/walk sets;
Qasim supplies map-choice/lobby interface icons. Keep code, destination, names,
chat, player count, and countdown as DOM text/UI rather than baked artwork.

Review restaurant/gathering-space layout, boarding routes, RV door occlusion,
departure direction, frame box/anchors, and viewport fit with a small sample.
Those exact dimensions/layout details are Open. Start with static PNG environment/
RV art plus character walks and DOM vehicle translation; extra wheel or boarding
frames are optional polish. The RV departure is required for both maps; a static
desert-arena RV is separately Approved as non-interactive outside-grid scenery.

### Power-ups — Qasim

| Gameplay upgrade | Confirmed appearance | Effect |
| --- | --- | --- |
| Bomb capacity | Bomb with a small piece of meth | Increase the number of bombs that can be placed at once by 1 |
| Speed | Blue meth | Increase movement speed by the agreed amount |
| Flame range | Chili powder meth | Increase explosion range in four directions by 1 cell |

These appearances apply to the three pickup items. The placed bomb and explosion
sprites remain separate deliverables. Keep the three pickups visually distinct
at their actual display size. Bonus power-ups and modes will be decided later;
no bonus artwork is assigned now.

## 3. Shared visual decisions before production

Agree these once, so everyone can work independently using the same settings.
Theme, roster, map settings, and power-up appearances are confirmed; the remaining
choices are identified below. Bader supplied the style/palette/UI direction on 2026-10-10 in
[STYLE_GUIDE.md](STYLE_GUIDE.md); agree a matching reference/sample before production.

| Decision | Status |
| --- | --- |
| Theme | Confirmed: Breaking Bad |
| Art style and UI direction | Bader's [2026-10-30 confirmation](STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30) applies the generated smooth cartoon look to every asset; retained top-down presentation, industrial palette, top HUD and 16:9 composition; renderer/art migration pending |
| Shared style reference/image pack | Generated chibi v1 up/down and v2 profiles are the selected style basis; matching samples from all owners and acceptance of the assembled pack remain pending under the [shared review workflow](#approved-shared-art-sourcing-and-sample-review). Current prompts and per-asset treatment are in STYLE_GUIDE.md |
| Palette | Supplied exact token colors in STYLE_GUIDE.md; generated/exported colors and hazard readability still need visual checks |
| Character selection/assignment, duplicate policy, and player identity markers | Section 8 approved on 2026-10-10: automatic free-character assignment plus optional lobby/countdown selection and no room duplicates; roster and nickname/character identity with a separate Host label Approved; P1–P4 badges removed in GAME_RULES.md section 8 |
| Character appearances and source references | Use [Bader's confirmed appearances](#characters--bader); record actual source references and obtain any missing description from his existing notes before generating that asset |
| Shared map rules and distinct layout direction | Approved on 2026-10-10 in GAME_RULES.md section 7; grid size is separate from tile pixel/source size |
| Exact wall layouts, map use, decoration, and RV display/export | GAME_RULES.md section 9 records Approved host map choice/defaults/countdown-start lock and outside-grid non-interactive RV scenery. Exact walls are Proposed; RV display placement/export and other decoration remain Open; preserve approved starting areas |
| Tile display size, source resolution, scale, and character size within a tile | Initial sizes/anchors approved on 2026-10-10; [top-down footprint/export revisions](#top-down-export-migration) remain Open after Bader’s 2026-10-29 camera decision; [FHD target and viewport/scaling are Approved on 2026-10-11](STYLE_GUIDE.md#approved-viewport-and-scaling); other HUD icon sizes and RV dimensions remain Open |
| Transparency, file formats, naming, sprite-sheet layout, and animation timing | [Section 7's export/animation contract](#7-approved-export-and-animation-contract) approved on 2026-10-10; preparation and browser checks pending |
| Required character directions/states and bomb/explosion frames | Approved in section 7: four logical directions, selected character-specific idles, six-frame walk, static bombs/pickups and two-frame flame cells; see the later unique-idle decision and individual review records |

Follow the Approved shared AI reference/sample workflow below, with matching
licensed downloads as fallback. Test samples together in the actual arena before
preparing all frames. Transparent
sprites must align with their cells; floor tiles may have opaque backgrounds.
Map decoration must preserve clear walls, blocks, escape paths, and hazards.

<a id="shared-art-sourcing-and-sample-review-recommendation"></a>

### Approved shared art sourcing and sample review

**Prepared:** 2026-10-11. **Approved by Bader:** 2026-10-11. **Decision status:** Approved.
**Implementation status:** Historical candidate v1/Walter samples and the missing
turnaround record remain archived; Walter's chibi idle is now exported.
Bader selected the generated chibi look as the style basis for every asset on
2026-10-30; Qasim/Hussain matching smooth samples and three-owner mixed-asset
acceptance remain pending. The [historical review package](WALTER_SAMPLE_REVIEW.md)
preserves older pixel-art evidence.

**Approved decision:** Use AI generation as the primary sprite-source workflow,
guided by one shared reference image and STYLE_GUIDE.md. Review a small sample set
from all three owners before producing full character sheets and map/item sets.
Free downloaded assets remain a fallback only when their licensed samples pass
the same visual/export checks; do not mix independent styles without review.
No manual drawing is added. This selects a sourcing/review process; it does not
approve a particular image, tool version, or finished asset. Character samples
must follow Bader's confirmed appearances in section 2.

1. Use the [selected chibi source set](STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30)
   with the smooth per-asset brief, UI palette roles, top-down environment and
   top-left light. Store matching character/equipment/environment samples
   together with source outputs and prompts. The generated look is selected;
   Bader records acceptance of the assembled pack after mixed review. Written
   export/rule contracts still govern dimensions, anchors, animations and effects.
2. Keep the existing split: Bader supplies one Walter idle/walk sample; Qasim
   supplies a bomb, flame, all three required pickup appearances, portrait-frame/
   heart samples; Hussain supplies floor/wall/block samples from both map settings.
   A Los Pollos/RV style sample can join review, with placeholders for still-Open
   layout/export bounds. Sample review does not adopt the postponed wall grids.
3. Use the same generation tool/model and shared reference where available,
   with one recorded base prompt and asset-specific additions. Record actual
   tool/version/settings/seed when exposed; mark unavailable metadata honestly.
   Prepare exports to the Approved boxes/anchors, preserve antialiased alpha and
   smooth shading, and verify framing and palette roles. Avoid the old
   nearest-neighbor/palette-reduction pipeline for new smooth work. A matching
   prompt alone does not guarantee valid or matching sprites.
4. Compare samples together in a small Rel3c DOM scene at FHD first, then the
   reference/minimum scales. Check outline weight, lighting, relative player/tile
   size, hazard visibility, palette, and sprite alignment. All three review their
   groups; Bader accepts the matching sample pack after that review and records its
   exact file/version in this document. Keep coding on placeholders while art
   samples are prepared or revised.
5. Use the selected smooth basis and accepted pack for full production. Recheck a new tool/model,
   reference revision, or downloaded pack against the sample scene before adopting
   it. Keep prior source records and update the shared record so owners know which
   reference applies; do not silently change the visual target midway through work.

**Reason/impact:** One shared reference and early mixed-asset review reduce the
chance that individually attractive sprites disagree when combined. AI is the
Approved primary path for the custom roster/theme, not a guarantee of quality,
cost, or schedule. The full matching reference pack, HUD/RV bounds and production
results remain unresolved until their separate selections/checks.

**Owner:** Bader coordinates reference selection and the sample scene; each
Approved sprite owner prepares their existing group. **Reviewers:** All three.
**Dependencies:** Approved style/palette, exports/anchors, font/viewport policies,
source recording, available generation tools, and the public Rel3c lifecycle.
**Milestone target:** Existing Days 2–3 candidates and Day 4 sample gate; actual
dates/capacity remain Open. No fourth artist or new bonus artwork is assigned.
**Acceptance when implemented; checks pending:** One versioned smooth sample pack
matching the selected chibi style basis,
source/prompt/license records for every sample, all three owners' samples passing
the existing section 7 checks together at the required scales, and an explicit
review result before full-set production. Record mismatches and revisions; a
style reference by itself is not delivered assets or measured game performance.

## 4. Deliverables and dates

Days refer to [PROJECT_PLAN.md](../planning/PROJECT_PLAN.md). Target dates remain relative
until the team records kickoff and available hours. Use placeholders for coding.

Every deliverable below follows the
[smooth all-asset treatment](STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30),
including portraits, shadows, decoration, pedestals and control frames. A prior
pixel-art sample or procedural sheet is a placeholder/history entry, not a
completed smooth deliverable. Each owner replaces their own group and records
matching-source, alpha/anchor, small-size and browser checks before marking it ready.

- Days 2–3: each owner sources candidates or generates samples using the shared brief.
- Day 4: review a character, floor/wall/block, bomb, explosion, icons, and a Los
  Pollos/RV departure sample together; use placeholders if scene assets are pending.
- Day 7: each owner delivers required files and source records.
- Days 8–10: replace placeholders and verify artwork in the game and replay.
- Days 11–12: check readability, animation alignment, and browser performance.

| Required group | Owner | Completion check | Status |
| --- | --- | --- | --- |
| Walter White (the cook), Jesse (Season 1), Mike (yellow button-front shirt), Hank (short-sleeve shirt), Gus Fring (yellow suit, no jacket) | Bader | All five match the brief; active players are distinguishable; agreed directions/states align at a consistent scale | Walter v1–v4 exports retired; new [animated smooth idle v4](WALTER_IDLE_ANIMATION.md) generated with six poses per direction and integrated, with mixed-asset, walking and browser/performance checks pending. Procedural runtime placeholders exist for the other four. [Jesse generated replacement sample](CHARACTER_REBUILD_REVIEW.md) is retained as a historical comparison; new matching smooth roster and genuine walk phases remain pending |
| Five character portraits | Bader | Smooth head/shoulder likeness matches each corresponding world sprite; static 32 × 32 RGBA, distinct faces and stable framing | Earlier procedural portraits are placeholders; matching smooth portraits pending |
| Super meth lab tiles | Hussain | Smooth floor, walls and blocks align without gaps, match the chibi reference and remain distinguishable | Earlier pixel/isometric contact sheet preserved; smooth top-down exports pending |
| Desert tiles and cooking RV | Hussain | Smooth floor, walls, blocks, decoration and RV match the shared look and agreed roles/layout | Earlier pixel/isometric samples preserved; smooth top-down exports pending |
| Los Pollos Hermanos lobby environment | Hussain | Smooth matching restaurant/gathering scenery; exact dimensions/format record and layout agreed before export; all four avatars, controls and boarding routes readable | Earlier labelled pixel/isometric scene remains a development sample; smooth replacement pending |
| Lobby RV/boarding scene | Hussain; Bader reviews integration | Smooth static alpha PNG body/door layering and recorded anchors fit the scene; character walk sheets enter the RV, vehicle departs via DOM translation, then arena spawn follows server start; final-3,000-ms departure timing Approved | Earlier labelled RV sample preserved; matching smooth body/door art, dimensions and checks pending |
| Placed bomb | Qasim | Easy to see against floor tiles; agreed optional frames align | Original vector art exported to PNG and used in the arena ([record](#board-effects-entry-background-and-favicon--2026-12-23)); team art review pending |
| Explosion cells | Qasim | Two-frame top-down square-cell flame covers each server-designated hazardous cell; revised export box/anchor pending; no separate ray/end sheets initially | Two-frame top-down flame exported to PNG and used in the arena ([record](#board-effects-entry-background-and-favicon--2026-12-23)); team art review pending |
| Bomb with small meth piece, blue meth, chili powder meth | Qasim | Bomb-capacity, speed, and flame-range pickups match their confirmed appearances and are distinguishable at game display size | Placeholder 32×40 PNGs are wired in the arena; production review pending |
| Life markers and interface icons | Qasim | Exactly three heart slots, Bombing Bad HUD/button/logo/portrait frames, and icons match STYLE_GUIDE.md and remain clear in required screens | Not started |
| Approved UI fonts | Bader; Hussain/Qasim review | Prepare the selected fonts and source/license records under STYLE_GUIDE.md's typography contract; Latin/Arabic/mixed text, timer, same-origin loading/fallback, and layout reviewed at Approved scales | Reviewed assets and combined arena integration; see [FONT_ASSETS.md](FONT_ASSETS.md) and [FONT_INTEGRATION.md](../technical/FONT_INTEGRATION.md#combined-arena-validation--2026-10-16). Live/replay/team/performance acceptance pending |

Decoration and extra animation are optional polish after required images work.
The roster now contains five characters and artwork covers two combat settings
plus the Los Pollos lobby/RV departure. Re-estimate this added environment and
sequence against the Day 7 target. Keep
animation scope small and review production estimates against the Day 7 asset
target; raise any schedule impact with Bader rather than using up testing days.
Bonus designs remain undecided.

## 5. Future ideas — not scheduled

| Idea | Reference/direction | Status |
| --- | --- | --- |
| Lily of the Valley | Poison-themed item inspired by the “poisons the child” story reference | Finalized pickup name and effect; current `poison.png` remains provisional artwork |
| Fulminated Mercury | Replacement appearance/theme for bomb capacity | Finalized primary pickup name and image; `fulminated_mercury.png` remains provisional artwork and `bomb_capacity.png` remains the approved fallback |
| Ricin | Possible poison power-up; a cigarette-themed icon is a tentative visual idea | Named theme still undecided. It is not a separate item from the provisional poison pickup |
| Methylamine barrel | Honey-labelled barrel as a possible map obstacle | Future idea; appearance, destructibility/collision behavior, owner, and timing undecided |

The 2026-11-08 user request finalizes four pickup identities while preserving all
existing PNGs as placeholders. CSS custom properties `--pickup-bomb-image`,
`--pickup-bomb-fallback-image`, `--pickup-range-image`, `--pickup-speed-image`, and
`--pickup-poison-image` allow artwork replacement without game-rule edits.
Fulminated Mercury is the existing `bomb_capacity` kind, not another pickup.
The earlier provisional poison and Fulminated Mercury playtest paths are now part
of the finalized four-pickup balance. Death drops were removed. Bomb rain still
marks three open cells for 1.5 seconds before stationary bombs explode there;
that separate bonus remains provisional. Overlapping flames still remove one life.
The production pickup art is not accepted. Fulminated Mercury grants only +1
simultaneous bomb capacity; no extra damage or explosion behavior was added.
Other bonus designs will be decided later.

## 6. File and source records

### Desert connected stone preview — 2026-11-02

**Earlier request by Bader:** each stone cell selects its own picture according to
which of its four sides connect. The sixteen individual RuleTile PNGs (`assets/source/maps/desert-rule-tiles-v1`, not in this repository)
cover isolated, four ends, six two-side variants, four T-junctions and a four-way
join, keeping the original chunky sandstone style. Fifteen new pictures were
generated independently; the isolated picture retains the original rock.
Fixture/live/replay share cardinal neighbor selection. Each tile has its own
recorded crop and a fixed 44 × 44 display cell. The earlier generated atlas,
flat surface and group-stretched image approaches are superseded.

The desert fixture's **Next stone state** control cycles all sixteen patterns;
**Add adjacent stone / Remove adjacent stone** remains a simple two-cell sample.
Collision, map layout and server rules are unchanged. Artwork ownership remains
Hussain's; Bader reviews. Type checking, build, focused mask/fixture checks and
all sixteen file/checksum/crop checks pass. Actual edge color/profile continuity
and Chrome/Firefox visual/performance acceptance remain pending.

**Subsequent visual approval — Bader, 2026-11-02:** Bader accepted the
assembled 3×3 sandstone patch (`assets/source/maps/desert-stone-poc-v2`, not in this repository)
after its in-game review and requested the remaining assets. Its nine equal
regions currently supply the broad wall shapes in the desert preview. Preserve
its warm sandstone, elevated 3/4 top-down view, flat tops and continuous lower
base. This supersedes the earlier visual rejection for this selected sample;
independent repeatability, alpha and browser/performance evidence remain separate.
The 47-state expansion (`assets/source/maps/desert-stone-expanded-v1`, not in this repository)
retains those nine regions and adds 38 generated variants for narrow strips,
ends, isolated stones, junctions and inner-corner combinations. Its manifest
describes artwork selection; diagonal selection is not yet wired into the game.

**Latest North Edge proof — Bader, 2026-11-02:** after requesting a fresh
modularity sample, Bader explicitly approved the horizontal North Edge strip (`assets/source/maps/desert-north-edge-repeat-v1`, not in this repository)
as seamlessly tiling. Use its exact North Edge image as the fixed reference for
the requested 2×2 North Edge / NE corner / center / east edge connection proof.
This approval selects that tile for the new proof; it does not authorize a full
set or replace installed runtime art. Connecting-tile approval, full-set
production, and runtime/browser qualification remain pending. Hussain owns art;
Bader reviews. Collision and map rules are unchanged.

The subsequent v3 pixel/export correction (`assets/source/maps/desert-north-connections-v3`, not in this repository)
provides four common-texture variants and exact-copy 2×2/1×3 repeat tests.
Saved-PNG edge equality, dimensions, placement and contour checks pass; visual
approval and runtime/browser qualification remain pending. This correction
rebuilds North's stone placement as well; it does not replace installed art.

The latest v4 organic-perimeter review (`assets/source/maps/desert-north-connections-v4`, not in this repository)
replaces v3's straight exterior cuts with generated individual stone contours.
North/East repeat and corner connection checks pass; Center is retained.
The organic silhouette was subsequently approved by Bader on 2026-11-02. The new organic-profile requirement supersedes
the preceding straight-East-silhouette request for this sample.

Bader then requested inner-border texture cleanup followed directly by the
complete set. The crisp 47-state set (`assets/source/maps/desert-stone-47-v2`, not in this repository)
contains the cleaned core aliases, all 47 PNGs, a labeled gallery, connection
rules/selector and repeat/context tests. Saved boundary and unchanged-interior
checks pass. New-variant visual approval and runtime/browser qualification
remain pending; installed art and collision rules are unchanged.

Keep runtime files in the agreed public/assets category and originals under the
matching assets/source category. Each owner fills the record for every selected
file or sprite sheet; do not mark it ready until checks and source records pass.

The chibi sources below provide the current smooth style basis. Preserve older
prompts, PNGs, hashes and dated results exactly as provenance; historical pixel
sources must not be reused as current production briefs. New source records
identify the smooth reference image/version, preparation/filtering and matching
review result. Current reusable prompts are in STYLE_GUIDE.md section 8.

| File/path | Owner | Dimensions, format, frames/states | Source URL + license/credits, or AI tool + prompt/reference + original path | Status |
| --- | --- | --- | --- | --- |
| Desert first batch v1 (`assets/source/maps/desert-first-batch-v1`, not in this repository) | Hussain; Bader reviews | Sand, rock and crate: 1254 × 1254; RV: 1774 × 887; static originals, opaque sand/transparent objects | Built-in image generation, actual Walter chibi reference and exact prompts (`assets/source/maps/desert-first-batch-v1`, not in this repository); originals and checksums preserved | User-requested review candidates generated 2026-11-02; opt-in `?mapArt=desert` fixture/live/replay review installed; tile seams, padding, visual acceptance and final RV bounds pending |
| [Walter neck-mask idle v6](../../assets/source/players/walter-neckmask-idle-v6/SOURCE.md) | Bader | Six poses per facing; 1152 × 1024 RGBA8 PNG, 4× density | Built-in image generation; user reference, [prompts/provenance](../../assets/source/players/walter-neckmask-idle-v6/SOURCE.md), [bounds/timing/hashes](../../assets/source/players/walter-neckmask-idle-v6/export-record.json) | Active grey mask/pink filters around neck; export and automated checks recorded in WALTER_IDLE_ANIMATION.md; final visual/browser acceptance pending |
| Walter gas-mask idle v5 | Bader | Six poses per facing; 1152 × 1024 RGBA8 PNG, 4× density | Built-in image generation; prompts/provenance, bounds/timing/hashes | Superseded face-worn mask; originals, prompts and runtime-export-face-mask retained |
| Walter animated idle v4 | Bader | Six poses per facing, four 3×2 source atlases; 1152 × 1024 RGBA8 idle PNG, 4× density | Built-in image generation; prompts/provenance, bounds/timing/hashes | Superseded unmasked loop; preserved originals and runtime archive; historical automated checks pass; browser loop/jitter/performance acceptance pending |
| Walter recreated smooth idle v3 | Bader | New 1086 × 1448 RGBA source atlas; 192 × 1024 idle PNG at 4× raster density, 48 × 64 CSS cells with four static cardinal poses | Built-in image generation, exact prompts/provenance, export bounds/hashes | Superseded static recreation; preserved in v3 runtime-export-4x-static; its dated source/export/type/build checks remain historical; rendered browser/mixed-asset/performance acceptance pending |
| Walter chibi side-head refinement v2 | Bader | Left/right idle, 887 × 1774 RGBA PNG each; slightly smaller heads | Exact prompts and originals, built-in image generation; checks | Selected smooth profile references used with v1 up/down for the v3 recreation; initial composed runtime export archived. Matching mixed-asset and browser/performance acceptance pending |
| Walter chibi top-down idle set | Bader | Four 887 × 1774 RGBA PNG originals; left/right/back/front idle; visible height:width 1.964–2.184:1 | Tool, exact prompts and originals; all-view alpha/bounds/hashes | Selected smooth up/down references used for the v3 recreation; initial composed export archived, v1 side views superseded by v2. Exact proportions and browser/performance review pending |
| Walter corrected side profiles v2 | Bader | Left/right idle, 887 × 1774 RGBA PNG each; natural profile depth, matching front-view vertical proportions | Exact prompts/source record, built-in image generation; alpha/bounds/hashes | Correction candidates after Bader rejected bulky v1 sides; review with unchanged v1 up/down; no new ratio/runtime contract approved |
| Walter four-cardinal cartoon idle samples | Bader | Four separate RGBA PNG originals; left/right/up/down idle; visible height:width approximately 1.90–2.09:1 | Prompts, original filenames and review limits, built-in image generation; dimensions/alpha/hashes | Prepared for review; common camera/style, runtime boxes/anchors and animation remain pending |
| Walter cartoon southeast idle v3 | Bader | 887 × 1774 RGBA PNG; static idle, character height:width approximately 2.04:1 | Source, prompt and checks, built-in image generation | Cartoon style/proportion reference; southeast facing is not an accepted top-down cardinal export; replacement review pending |
| Walter smooth southeast idle v2 | Bader | 887 × 1774 RGBA PNG; one static idle, character height:width approximately 2.01:1 | Source, edit prompts and ratio checks, built-in image generation | Bader-requested 2:1 proportion candidate; review/runtime export pending; v1 preserved |
| Walter smooth southeast idle | Bader | 1254 × 1254 alpha PNG; one static southeast-facing idle pose | Source/tool/prompt record, built-in image generation | New smooth-style review candidate; appearance acceptance, runtime export and arena checks pending |
| [Historical pixel reference v1](../../assets/source/reference/industrial-neopixel-candidate-v1/reference.png) | Bader | 1536 × 1024 PNG reference board | [Prompt/source](../../assets/source/reference/industrial-neopixel-candidate-v1/SOURCE.md), built-in image generation, metadata/seed unavailable | Superseded by the generated smooth chibi style basis; retain for provenance only |
| Walter source atlas, original + gait revision | Bader | 941 × 1672 RGBA source images; originals retained | [Provenance, exact prompts, hashes](../../assets/source/players/walter-sample-v1/provenance.json) | Source defects and export preparation recorded; not runtime sheets |
| Walter four-facing replacement | Bader | Image absent; dimensions/format unverified; no animation exports | [Missing source handoff](../../assets/source/players/walter-turnaround-v1/SOURCE.md); original image/prompt/tool record unavailable | Source recovery and review pending; old active sheets remain retired |
| [Walter idle/walk/metadata](../../assets/source/players/walter-retired-2026-10-27/review/walter-sample-v1/sprite.json) | Bader | 48 × 256 idle, 96 × 256 walk, 48 × 64 frames, 24/56 anchor, four rows, 120 ms walk | [Export record](../../assets/source/players/walter-sample-v1/export-record.json), [pixel checks](../../assets/source/players/walter-sample-v1/export-checks.json), [review](WALTER_SAMPLE_REVIEW.md) | Retired export; historical evidence only, no production approval |
| [Walter v2 idle/walk/metadata](../../assets/source/players/walter-retired-2026-10-27/review/walter-sample-v2/sprite.json) | Bader | Historical two-frame walk: 96 × 256 sheet, original boxes/anchors/120-ms timing; static idle preserved, opposing walk poses | [Originals/prompts/provenance](../../assets/source/players/walter-sample-v2/SOURCE.md), [export record](../../assets/source/players/walter-sample-v2/export-record.json), [review/comparisons](WALTER_V2_REVIEW.md) | Retired historical pixel-art comparison; preserve original two-frame contract evidence, not new smooth production guidance |
| [Walter v3 idle/walk/metadata](../../assets/source/players/walter-retired-2026-10-27/review/walter-sample-v3/sprite.json) | Bader | 288 × 256 six-frame walk, 48 × 256 static idle, 48 × 64 frames, 24/56 anchor, four rows, 120 ms / 720-ms loop | [Sources/prompts](../../assets/source/players/walter-sample-v3/SOURCE.md), [export checks](../../assets/source/players/walter-sample-v3/export-checks.json), [review/comparisons](WALTER_V3_REVIEW.md) | Retired historical pixel-art candidate; dated six-frame technical checks do not qualify the new smooth/cardinal look |
| [Walter v4 idle/walk/metadata](../../assets/source/players/walter-retired-2026-10-27/review/walter-sample-v4/sprite.json) | Bader | Same six-frame contract; up/right/down frame 4 changed, 21 walk cells and static idle retained byte-for-byte | [Sources/prompts/rejected attempts](../../assets/source/players/walter-sample-v4/SOURCE.md), [export checks](../../assets/source/players/walter-sample-v4/export-checks.json), [native comparisons and component checks](WALTER_V4_REVIEW.md) | Retired historical pixel-art candidate; dated contact-pose and contour findings retained as provenance |
| `assets/source/hussain/map_samples.png` | Hussain | 1536 × 1024 RGB8 PNG; six lab/desert tile candidates | Built-in image generation; original/prompts/hashes in [source record](../../assets/source/hussain/SOURCE_RECORD.md) | Historical pixel/isometric contact sheet |
| `assets/source/hussain/los_pollos_sample.png` | Hussain | 1672 × 940 RGB8 PNG; static restaurant/forecourt | Byte-identical original and prompt in [source record](../../assets/source/hussain/SOURCE_RECORD.md) | Historical restaurant illustration. The alternate client's public copy was removed on 2026-11-30 |
| `assets/source/hussain/cooking_rv_sample.png` | Hussain | 1774 × 887 RGBA8 PNG; static open-door RV | Built-in image generation; decoded alpha 0–255; [source record](../../assets/source/hussain/SOURCE_RECORD.md) | Historical RV illustration. The alternate client's public copy was removed on 2026-11-30 |
| `public/assets/arena/{super_meth_lab,desert_rv}/sprite.json` | Hussain | Floor 64 × 32, anchor 32/16; wall/block 64 × 64, anchor 32/48 | Approved boxes; own DOM/CSS fallback classes, no final PNG file claimed | Historical isometric placeholder manifests with `file: null`; top-down boxes/anchors and integration pending |
| `public/assets/powerups/bomb_capacity.png`, `speed.png`, `flame_range.png` | Qasim | 32 × 40 RGBA PNG, one static frame each | Drawn by `assets/source/powerups/write-sprites.mjs`; no reviewed AI sample | Placeholder sprites in the arena; production review pending |
| `public/assets/powerups/poison.png`, `fulminated_mercury.png` | Qasim | 32 × 40 RGBA PNG, one static frame each | Same sprite script | Provisional playtest art; no approved replacement |

**2026-10-27:** The user authorized clearly labelled samples and configurable
provisional lobby layout. This does not accept the shared visual reference or
complete C10. No other owner's art was modified. Source inspection/header/alpha
checks are recorded; actual character/hazard alignment and browser/performance
review are still required before final exports.

Font originals, notices, exact upstream revisions and runtime hashes are recorded in [FONT_ASSETS.md](FONT_ASSETS.md) and its manifests. [Combined fixture validation](../technical/FONT_INTEGRATION.md#combined-arena-validation--2026-10-16) preserves the existing Walter candidate status.

Record downloaded assets' original source, usage terms, and required attribution.
For AI assets, keep the tool, prompt/reference, and original outputs. Before
delivery, check shared style, scale, backgrounds, frame alignment, and readability
with the other groups. Display images through Rel3c with DOM images/CSS.

### Board effects, entry background and favicon — 2026-12-23

Original art made for this project with AI assistance (Claude) in December 2026.
No third-party material, show logos or characters. It is project art with no
outside license to carry. No separate image-generation prompt: the files are
hand-editable SVG. Team art review is pending.

| Asset | Source | Runtime file and size | Tool |
| --- | --- | --- | --- |
| Bomb | `assets/source/effects/bomb.svg` | `public/assets/effects/bomb.png`, 192 × 192 (48 px at 4×) | `scripts/art/export-effects.mjs` |
| Flame, two frames | `assets/source/effects/flame-a.svg`, `flame-b.svg` | `public/assets/effects/flame-a.png`, `flame-b.png`, 176 × 176 (44 px at 4×) | `scripts/art/export-effects.mjs` |
| Warning target | `assets/source/effects/target.svg` | `public/assets/effects/target.png`, 192 × 192 (48 px at 4×) | `scripts/art/export-effects.mjs` |
| Entry sky and desert | `public/assets/ui/entry-dusk.svg`, `entry-mesas.svg`, `entry-hills.svg`, `entry-scrub.svg` | Original 1600 × 900 scene split into sky and three repeating strips | Handwritten SVG and CSS. The road and existing lobby RV stop moving when reduced motion is enabled. |
| Favicon | `public/favicon.svg` | Same file, viewBox 64 × 64 | Written as SVG |

Regeneration steps are in the [development guide](../technical/DEVELOPMENT.md#effect-images).

### Victory, medals, modes and abilities — 2026-12-24

Original art made for this project with AI assistance in December 2026. It uses
no third-party material, logos or scenes from television. The characters are the
existing supplied sprites. Team art review is pending.

| Asset | Files | Made with |
| --- | --- | --- |
| Ability effects | `assets/source/effects/{activate,smoke,defuse,frost,delivery,evidence,searched,remote-light}.svg`, exported to `public/assets/effects/*.png` | Claude, `scripts/art/export-effects.mjs` |
| Victory props | `public/assets/victory/*.svg` | Claude, handwritten SVG |
| Medals, trophy and result icons | `public/assets/medals/*.svg` | Claude, handwritten SVG |
| Mode cards and ability icons | `public/assets/modes/*.svg`, `public/assets/abilities/*.svg` | Gemini, handwritten SVG |

The SVG files are their own sources. No image-generation prompts were used.

## 7. Approved export and animation contract

**Approved by Bader:** 2026-10-10; character walk frame count revised on
2026-10-15; top-down presentation supersedes footprint-specific choices on
2026-10-29. **Decision status:** Mixed — retained format/animation choices Approved;
replacement top-down environment/hazard/pedestal dimensions and anchors Open.
**Implementation status:** [Walter v1](WALTER_SAMPLE_REVIEW.md) and
[Walter v2](WALTER_V2_REVIEW.md) retain two-frame sheets/previews. A separate
[Walter v3](WALTER_V3_REVIEW.md) six-frame candidate has prepared exports and
metadata-based DOM preview checks; source gait polish and independent review
remain pending. Other character sets/portraits,
equipment, map exports and combined browser/visual acceptance remain pending.
This decision supplies the initial export contract for the approved visual
direction; it does not approve viewport support, wire schemas, or the RV's role.

**Task:** Give all three artwork owners matching frame sizes, anchors, naming,
and a small animation set that can be integrated through Rel3c DOM bindings.
**Owners:** Bader exports characters/portraits, Qasim exports equipment/icons,
Hussain exports map tiles. **Reviewers:** All three; Bader coordinates the arena
sample. **Dependencies:** One matching style reference, prepared sample images,
Rel3c setup/public bindings for real integration, and the RV decision for its export.

### Approved six-frame walk revision

**Approved by Bader:** 2026-10-15, explicitly in the project conversation.
**Decision status:** Approved. **Implementation status:** A separate
[six-frame Walter v3 candidate](WALTER_V3_REVIEW.md) is prepared with source,
export, preview and Chrome evidence. Natural-walk/source polish, independent
re-review and mixed-asset acceptance remain open. Preserved v1/v2 evidence covers
their historical two-frame candidates only.

**Decision and reason:** Replace two walking frames with **six walking frames per
logical direction** for all five characters. Bader found the two-frame animation
visually insufficient and approved six frames to provide opposing contact,
passing, and transition poses. Static idle remains one frame per direction.

**Impact:** Keep the 48 × 64 frame box, 24/56 ground anchor, direction row order,
and existing **120 ms per walk frame**. A six-frame loop therefore initially lasts
720 ms; perceived cadence at actual movement speed is unverified. This approval
changes the frame count, not the frame duration or gameplay speed. Record any
proposed timing adjustment for Bader's decision after viewing the sample. Flame
frames/timing and the other asset groups retain their existing contracts.

The character walk sheet becomes **288 × 256**, with six columns and four rows.
The idle sheet stays **48 × 256**. Across five characters this requires 120 walk
cells plus 20 idle cells: **140 character frame cells**, up from 60, plus five
portraits. Re-estimate A7/A8 preparation and review against actual capacity; no
new milestone date or automatic completion is established by this approval.

**Owners/reviewers:** Bader produces the Walter sample and owns client animation;
Qasim reviews readability with hazards/equipment and Hussain reviews lobby/map
integration. All three review the shared sample gate. Character sheets are also
used for automatic lobby boarding, so check that presentation after integration.

**Pending checks:** Refine and independently review the separate six-frame Walter
candidate before the other four characters; its [component evidence](WALTER_V3_REVIEW.md)
does not replace complete visual acceptance. Inspect the loop in all four directions at
FHD/reference/minimum scales, including the last-to-first transition, foot/torso
stability, silhouette and cadence. Verify exports/metadata, frame selection,
node reuse, disposal, Chrome/Firefox, live/replay consistency when implemented,
and measured four-player animation/recording/playback cost. Keep mixed-asset and
shared-reference acceptance pending. Preserve two-frame v1/v2 source records,
exports, preview URLs, hashes and dated evidence as comparison material.

### Top-down export migration

**Working renderer sample — 2026-11-01:** Live, fixture and replay views now use
square placeholder floor/obstacle/flame frames, with retained character boxes and
anchors. See the [implementation/check record](../technical/TOP_DOWN_ARENA.md).
These sample settings do not settle the Open production exports or accept final
artwork. Existing isometric manifests remain historical; no production PNG or
manifest is re-exported by this change.

**Walter walk artwork delivery — 2026-10-30:** Bader requested generation of the
current smooth neck-mask Walter's walk animations. A [new four-facing candidate](WALTER_WALK_ANIMATION.md)
has six generated cells per facing at the retained timing/density, transparent
PNG/metadata, animated WebP reviews and preserved prompts/originals. This artwork
delivery is separate from the historical pixel-art samples above. Native gait,
idle-to-walk alignment, integration and browser/performance acceptance remain
pending; it does not close the shared sample gate.

**Approved by Bader:** 2026-10-29; see the
[view decision](STYLE_GUIDE.md#approved-top-down-presentation--2026-10-29).
Use square top-down floor and flame footprints. The earlier diamond floor/flame
boxes, wall footprint geometry and pickup pedestal projection below are historical
isometric values, not approved top-down defaults. Hussain proposes floor/wall/block
boxes and anchors, Qasim proposes flame/pedestal revisions, and Bader reviews
them together with characters in the retained whole-map stage before production.
Exact replacement values remain Open; do not assume 64 × 64 floor cells or reuse
the old floor fit arithmetic. Record reviewed values and update sprite metadata
and live/replay placement together when accepted.

Retain PNG/alpha, stable anchors per animation, four cardinal character directions,
selected character-specific idles, six walk frames at 120 ms, static bombs/pickups and two flame
frames at 80 ms. Existing character/bomb/HUD boxes remain the last selected
values pending sample review; the camera change does not resize the 0.7-tile
collision body. The smooth chibi style basis is selected; a complete matching top-down set is not yet delivered or accepted.
The three southeast Walter samples remain style/proportion references. New
up/right/down/left idle candidates
are prepared; review their camera angle, consistency and proportions in the
top-down scene before animation work.

### Format, scale, and ground anchor

Use lossless PNG with real alpha transparency for runtime raster sprites:
8-bit-per-channel RGBA exports in sRGB for a consistent initial format.
Preserve smooth contour alpha and broad shading; do not quantize new artwork to
the old small pixel-art palettes. Use quality antialiased downscaling and
`image-rendering: auto` in the runtime asset styles. The chibi idle exporter is
a mechanical preparation example; its alpha cutoff is recorded for those sources,
not a universal threshold for every asset. Earlier nearest-neighbor/palette
scripts remain historical and need adaptation before use with new smooth sources.
Keep editable/downloaded/AI originals separately under `assets/source/`; recorded
sources, licenses, prompts, and actual image preparation remain required.
No background checkerboards, JPEG sprites, animated GIFs/APNGs, or baked labels.
Frames have fixed boxes; do not trim each pose independently or rotate/mirror
asymmetric characters to fabricate directions.

### Smooth raster density correction — 2026-10-30

**Authorized by Bader's pixelation correction request, 2026-10-30.** The original
1× Walter export discarded too much generated detail. Frame boxes and anchors
remain **design/CSS pixels**; they do not cap the PNG's physical resolution.
Walter idle now uses `sourcePixelRatio: 4`: 192 × 256 raster pixels per
48 × 64 CSS cell, with a 96/224 raster anchor corresponding to CSS 24/56.
The earlier static PNG was 192 × 1024; current six-column idle is 1152 × 1024. Export directly from the high-resolution source; enlarging
an existing 1× sheet cannot restore its lost detail. Preserve resampled alpha.

The optional `sourcePixelRatio` defaults to 1 for older metadata. For ratio R,
PNG width = frameWidthPx × columns × R and height = frameHeightPx × rows × R.
CSS background size/offsets and placement anchors use the design dimensions,
without multiplying by R. The additive field retains asset format version 1.
Choose future smooth exports' density against actual stage scale/DPR and source
resolution; this does not mandate 4× for every asset or resize gameplay geometry.
Walter's 4× covers a 2× stage at DPR 2 before extra zoom; actual browser quality
and resource/performance checks remain pending. Stage, character, portrait and
lobby styles now use `image-rendering: auto`; old pixel sources remain placeholders.

At nominal scale, one design pixel maps to one CSS pixel; top-down
floor side length awaits review. Apply the same display scale to the whole stage with smooth image
rendering. The [Approved viewport/fit policy](STYLE_GUIDE.md#approved-viewport-and-scaling)
permits fractional fit, including 0.8× at the minimum and 1.5× at FHD content size;
it supersedes the earlier integer-upscale preference. Actual readability/alignment
and device-pixel-ratio/browser checks remain pending; do not claim untested
fractional-scale readability or crop the arena.

An **anchor** is a pixel offset from a frame's upper-left to the point that lands
on the entity's screen ground position. Player anchors are between the feet;
cell entities use the converted cell center. Use the same anchor in every frame.
Anchor/box dimensions control artwork placement, not authoritative collision.

| Asset | Last selected frame box / migration status | Anchor x / y | Initial frames |
| --- | --- | --- | --- |
| Floor tile | Open for top-down; old isometric 64 × 32 px superseded | Open; old 32 / 16 superseded | One static square-cell tile per selected floor variant |
| Wall / destructible block | Top-down revision Open; old isometric 64 × 64 px | Open; old 32 / 48 needs review | One static frame per selected tile; square ground footprint |
| Character | 48 × 64 design/CSS px; raster dimensions multiply by sourcePixelRatio (current smooth idles: 192 × 256 at 4×) | 24 / 56 in design/CSS px | Four directions; character-specific idle counts/timing follow their records; six walk frames per direction |
| Placed bomb | 48 × 48 px | 24 / 40 | One static frame; optional restrained CSS fuse accent |
| Flame cell | Open for top-down; old isometric 64 × 32 px superseded | Open; old 32 / 16 superseded | Two frames covering one square hazardous cell; no extra ray/end sheets initially |
| Pickup + pedestal | Top-down pedestal revision Open; old 32 × 40 px | Old 16 / 32 needs review with pedestal | One static sprite for each of the three confirmed pickup types |
| HUD portrait | 32 × 32 px | Not a ground sprite | One static portrait for each confirmed character |
| Heart / empty heart | 16 × 16 px | Not a ground sprite | One full and one empty-heart image; three HUD slots |
| Other HUD icons | 16 × 16 or 32 × 32 px | Not a ground sprite | Select size in the asset record before production; static initially |
| Cooking RV / lobby environment | Separate images | Record after scene/size review | Static PNG sources initially; lobby vehicle movement uses DOM translation and approved character sheets. Arena RV is Approved outside-grid scenery; export boxes/anchors remain Open pending lobby layout, viewport, and overhang checks |

Retained values are prepared runtime sizes, not a requirement that an AI tool
generate perfectly sized frames directly. Find/generate matching source images,
then prepare and verify exports. Do not rely on runtime cropping to correct
inconsistent framing. A 0.7-tile player body stays unchanged even if transparent
artwork extends beyond it. If the sample clips or hides hazards, revise this
contract before producing all five characters.

### Walter gas-mask appearance — 2026-10-30

**Approved by Bader, 2026-10-30:** Add the gas mask to Walter. Bader then
supplied a photo and explicitly corrected the design: a grey respirator with
pink/magenta cartridges and muted beige-grey rims, hanging around the neck below
the beard on the collar/upper chest. Face, full goatee and glasses remain visible;
scalp is bare. This supersedes the face-worn charcoal mask and head harness.
Reason: match Bader's supplied colour/placement reference. Owner: Bader;
reviewers: Qasim and Hussain.

The [v6 sources, user reference and exact prompts](../../assets/source/players/walter-neckmask-idle-v6/SOURCE.md)
replace the face-mask runtime. Side views show the hanging respirator; back view
shows a neck strap and small pink cartridge edges beside the collar. Smooth
style, export box/anchor, six-pose timing and grounded motion remain unchanged.
Unmasked v4 and face-mask v5 originals and prior runtime exports remain archived.
This adds no pickup, shield or immunity. The excluded respirator-immunity bonus
remains excluded. Checks are in [WALTER_IDLE_ANIMATION.md](WALTER_IDLE_ANIMATION.md);
final visual acceptance and rendered Chrome/Firefox/performance remain pending.

### Walter breathing/blinking idle revision — 2026-10-30

**Approved behavior by Bader, 2026-10-30:** Walter's idle must visibly breathe,
blink and move slightly. This supersedes his static-idle restriction; the other
four characters retain their existing scope. Owner: Bader. Reviewers: Qasim and
Hussain. No new collision, action or match timing follows from this visual change.

The delivered [neck-mask idle v6](WALTER_IDLE_ANIMATION.md) has six generated poses
per direction at 4× source density: 1152 × 1024 PNG, displayed as a 288 × 256 CSS
sheet with 48 × 64 cells and anchor 24/56. Pose order: relaxed, inhale, peak,
half-blink, closed blink, exhale/open. Rear facing breathes without visible eyes.
Initial implementation durations are [900, 600, 900, 70, 100, 600] ms, 3,170 ms
per loop, subject to visual timing review. `frameDurationsMs` is optional
format-1 metadata, one positive finite number per column, overriding uniform
`frameDurationMs`; older static/uniform sheets retain their behavior.

Use the existing presentation driver, keep feet on the common anchor, and select
frames from the current match/playback clock. Pause/restart/final-time freezes
must apply to replay. Moving/eliminated Walter holds neutral while other artwork
remains pending. Export/type/build and focused timing checks are recorded;
rendered Chrome/Firefox, jitter, mixed-asset and performance checks remain pending.

**Earlier motion request by Bader, 2026-10-30:** Continuous slight up/down motion is
also required. The initial hover implementation below was subsequently rejected;
current behavior is the grounded upper-body rig in WALTER_IDLE_ANIMATION.md. Apply the [documented bob](WALTER_IDLE_ANIMATION.md) to the body
sprite, in addition to the held breathing/blink poses. Manifest `idleMotion`
records initial `bobHeightPx: 1.5` and `bobPeriodMs: 1585`. This leaves source
frame registration, logical ground point, shadow and collision fixed. The
fixture uses its existing rAF; live/replay use match time, freezing on pause/end
and resetting on restart. Do not add per-sprite timers or record cosmetic offsets
in authoritative replay data. Browser/native-motion and performance review remain pending.

**Grounded implementation revision after feedback — 2026-10-30:** Replace that
whole-body hover with a neutral soles layer and a continuously breathing upper
layer. Current manifest `idleMotion` records `breathPeriodMs`, `breathTravelPx`,
`upperPivotYPx`, `feetStartYPx`, `referenceTopYPx`, `widthExpansion` and `leanDeg`.
The two DOM layers share the same PNG. A fixed upper wrapper clips at y = 46; its artwork rotates/scales about
(24, 47), and neutral soles cover y = 46 onward without transformed alpha beneath them. Current
implementation values and enlarged preview are in [the review record](WALTER_IDLE_ANIMATION.md).
The sprite PNG/collision/anchors remain unchanged. These are reviewable
implementation choices in response to rejected animation quality, not a claim
that Bader accepted the revised look.


### Approved character-specific idle animations

**Approved by Bader in the current conversation; recorded 2026-10-31.** Each
character should have a unique idle animation. This supersedes the earlier
static-only idle scope for Jesse, Mike, Hank and Gus. Walter retains his selected
breathing/blinking behavior plus the purity-check fidget below. **Original Gus selection (superseded by the parade-rest set below):** take out a small white
napkin, wipe fingertips, fold it neatly, tuck it away, then adjust his glasses
and return to rest. Jesse's selected behavior is recorded below; Mike/Hank's
specific behaviors remain Open.

**Reason/impact:** Bader wants recognizable character personality while idle.
Owner: Bader; reviewers: Qasim and Hussain. Keep feet planted, head proportions
stable, current outfits/anchors, smooth rendering and supplied display/replay
clocks. The napkin is cosmetic; no gameplay or network behavior is added.
The Gus eight-pose/four-facing candidate
is generated/exported with per-frame review timing. Its frame count/tuning is
an implementation candidate under this request, not a new full-roster default.
On 2026-10-31 Bader requested a higher top-down camera for its left/right
sprites; revised profile candidates and retained originals are recorded in
that source record. Bader accepted the higher camera and requested matching
Gus walks; final cross-facing proportions and in-game acceptance remain pending.
The six-frame walk contract is unchanged. Other idle designs, final visual
acceptance, game/replay integration and Chrome/Firefox/performance checks remain
pending; re-estimate idle production after the remaining behaviors are selected.

### Approved Jesse restless idle and secondary fidgets — 2026-10-31

**Approved by Bader in the current conversation:** a loose weight shift with
slightly bent knees, hands deep in the oversized hoodie pockets, shoulder bounce
and small foot taps/shuffles. This replaces Jesse's earlier planted-foot/static
restriction. Preserve head size, outfit, top-down camera and logical anchors.
Random secondary gestures: tug the beanie lower then settle/tug the collar;
remove one hand for a loose “Yo” finger flick/point and visual mutter then pocket
it; or check an early-2000s silver flip phone, glare, snap it shut, pocket it and
sigh. Mutter/sigh use expression and shoulders. Phone/gestures are cosmetic.
Mike/Hank behavior selection remains Open. Owner Bader; reviewers Qasim/Hussain.

The [Jesse source/exports](../../assets/source/players/jesse-idle-fidgets-v1/SOURCE.md)
retain generated originals, prompts and prior runtime assets. Export base/Yo as
six columns, beanie/phone as eight, all four logical directions; left mirrors
right. Keep 48×64 CSS cells, 4× smooth raster exports and anchor (24,56).
`idle.png`, `idle-beanie.png`, `idle-yo.png`, `idle-phone.png` and `sprite.json`
install under `public/assets/players/jesse/`; the selected walk/portrait stay.
Initial per-frame timings and trigger interval live in that metadata and are
review tuning, not global gameplay policy. One fidget plays per seeded cosmetic
time window, then returns to the base loop. Walking, turning or elimination
interrupts it. View/session-owned bounded bookkeeping uses the existing supplied
clock; it does not alter authoritative positions, inputs, capture or wire data.
Visual acceptance and native Chrome/Firefox/performance qualification remain
pending; generated/exported evidence does not establish those checks.

### Approved Walter purity-check idle — 2026-10-31

**Approved by Bader in the current conversation:** produce a small Erlenmeyer
flask with softly glowing pale-blue liquid; use the other hand to add clear
reagent from an eye dropper; a compact pale-blue/white vapor puff rises from the
neck; swirl with three practiced wrist circles; hold the glass at eye level,
inspect the meniscus with a slight head tilt, give a tiny satisfied nod and
stow the props. Retain his selected outfit, hanging respirator, head size,
top-down camera and logical anchors. This is cosmetic, with no chemistry
mechanic, pickup, damage, audio or authoritative/wire change. Owner Bader;
reviewers Qasim/Hussain. Final visual acceptance is pending.

The [purity-check source record](../../assets/source/players/walter-purity-idle-v1/SOURCE.md)
retains original generations, prompts, selections and previous runtime assets.
`idle-purity.png` adds a separate sheet under `public/assets/players/walter_white/`
with four direction rows and the retained 48×64 CSS cells/4× raster density/
anchor (24,56). Sixteen generated story keyframes produce a 24-column timeline:
the four wrist-circle phases repeat three times. Left exactly mirrors right.
The side inspection steadies the flask with the free hand while the original
holding hand supports its base. Original breathing idle and walk remain selected
between fidgets/during movement. The upper-body breathing/feet rig is disabled
for the complete purity pose, preserving glass/vapor and head proportions.
Initial timings/idle trigger tuning live in the new manifest as review values.
Existing fixture/live/replay clocks drive one-shot checks, interrupted by movement,
turning or elimination. Bounded view/session presentation bookkeeping stays
outside captured match data. Native Chrome/Firefox motion and performance
qualification remain pending.

### Approved Gus parade rest and service fidgets — 2026-10-31

**Approved by Bader in the current conversation:** replace the previous
napkin/glasses idle with military parade rest: feet shoulder-width apart, hands
clasped behind the small of his back, straight spine, barely perceptible chest
breathing and a neutral customer-service half-smile. Secondary gestures are
(1) both hands align the blue tie, tap the Los Pollos nametag flat, then return
behind his back; (2) retrieve a folded white cloth from a pocket, wipe an
imaginary invisible smudge in a precise circle, inspect it, fold the cloth into
quarters and stow it; (3) a small side glance, polite corporate nod and warm
smile that disappears immediately on facing forward. The cold forward beat
holds briefly before the base half-smile returns. Rear-facing expressions are
naturally hidden; use the small head glance/nod, never a face on the rear scalp.
Keep the yellow shirt/rolled sleeves, dark trousers/shoes and glasses. This
brief selects the dark blue tie and small staff nametag for the new idle set.
Use a pocket; no apron or physical counter is added. All gestures/props remain
cosmetic. Owner Bader; reviewers Qasim/Hussain. Final visual acceptance pending.

The [new Gus source record](../../assets/source/players/gus-parade-idle-v2/SOURCE.md)
retains generated originals, prompts, selections and the previous runtime set.
Four-pose base, eight-pose tie, twelve-pose wipe and six-pose smile use four
logical facing rows, 48×64 CSS cells at 4× raster density and anchor (24,56).
Left exactly mirrors right. `idle.png`, `idle-tie.png`, `idle-wipe.png`,
`idle-smile.png` and merged `sprite.json` install in `public/assets/players/gus/`;
the selected walk/portrait stay byte-identical. Initial frame/trigger tuning
lives in the manifest. Fidgets play once between parade-rest sections, stop on
movement/turning/elimination and use existing fixture/live/replay clocks.
Bounded view/session bookkeeping stays outside authoritative/captured match data.
Older Gus promotions preserve these selected runtime files. Native Chrome/
Firefox transition, motion and performance qualification remain pending.

**Camera correction approved by Bader, 2026-10-31:** up/down must use the same
top-down camera angle as the existing left/right sprites. Bader explicitly
clarified this means the overhead tilt, with the current side projection as
template. Redraw up/down across base/tie/wipe/smile with matching crown,
shoulder/shoe top planes and foreshortening; use the side crown-scale reference
instead of retaining the earlier front/rear scale. Preserve left/right row
pixels, timing/anchors, selected walk and logical facing axes. The [camera
revision record](../../assets/source/players/gus-parade-idle-v2/camera-match-v3/SOURCE.md)
retains pre-correction runtime/source records and exact new prompts/tool originals.
The comparison
shows before above after, columns up/right/down/left. Native visual acceptance
remains pending; scale checks alone do not establish camera equivalence.

### Character sheets and timing

Use `idle.png` and `walk.png`, plus the selected Jesse/Walter/Gus fidget sheets above. Rows are logical
`up`, `right`, `down`, `left`, in that order. In the approved top-down view
these face screen up, right, down and left respectively. The previous diagonal
isometric facing mapping is superseded. Columns are animation frames, left to right:

```text
Other characters' default design/CSS sizes (multiply by sourcePixelRatio for PNG pixels):
idle: 48 × 256             walk: 288 × 256
up:       [pose]           up:       [1][2][3][4][5][6]
right:    [pose]           right:    [1][2][3][4][5][6]
down:     [pose]           down:     [1][2][3][4][5][6]
left:     [pose]           left:     [1][2][3][4][5][6]
```

Use **120 ms per walk frame**, looping only while displayed movement is
occurring. Idle follows the character-specific decision above: Walter breathes/
blinks between purity checks, Gus uses parade rest and the service fidgets, and Jesse uses the restless/fidget
set below. Mike/Hank retain static neutral assets until their behaviors are selected. The earlier
160-cell full-roster estimate predates Gus's animation and the remaining unique
idles; re-estimate after their behaviors/frame counts are selected. It is not a
delivered full-roster count. Defer attack/death and extra walk states. Show elimination in UI and approved damage
protection with a clear outline/restrained blink. No new gameplay action follows
from a visual state.

The six columns form one complete looping walk cycle with opposite leg/arm
phases and transitions. Do not duplicate or relabel two source poses into six
cells. Test the last-to-first transition as well as adjacent frames. The initial
720-ms cycle and increased production work follow the
[2026-10-15 revision](#approved-six-frame-walk-revision).

Flame art retains two horizontal frames at **80 ms per frame**. The old
128 × 32 isometric sheet (two 64 × 32 diamonds) needs a reviewed square-cell
top-down replacement box/anchor and sheet size before production.
Repeat only during the server's published flame lifetime, including overlaps.
Bomb fuse, damage/protection, destruction, pickups, and results still use approved
authoritative timings; finishing a visual frame never triggers a rule event.
Static pickups and borders need no continuous animation in the initial set.
Walking/flame frame rates are art choices, not the game's 60 FPS display target.

### Paths, metadata, and DOM use

Keep lowercase `snake_case` file/folder names with no spaces. Initial runtime layout:

```text
public/assets/players/walter_white/{idle.png,walk.png,portrait.png,sprite.json}
public/assets/arena/super_meth_lab/{floor.png,wall.png,block.png}
public/assets/arena/desert_rv/{floor.png,wall.png,block.png}
public/assets/bombs/placed_bomb.png
public/assets/explosions/flame.png
public/assets/powerups/{bomb_capacity.png,speed.png,flame_range.png}
public/assets/ui/{heart_full.png,heart_empty.png}
```

Use the same player layout for the other four roster members. The five character,
two map, and three power-up IDs are [Approved shared catalog values](../technical/CONVENTIONS.md#approved-shared-character-map-and-power-up-ids).
Use those IDs for asset lookup; message field names remain Proposed/Open. Keep
source/prompt/license records in section 6; put dimensions/anchor/direction order
and timing in a small asset metadata record, with one agreed asset-format version.
The character metadata record uses this shape and initial values:

```json
{
  "assetFormatVersion": 1,
  "frameWidthPx": 48,
  "frameHeightPx": 64,
  "sourcePixelRatio": 1,
  "anchorPx": { "x": 24, "y": 56 },
  "directionRows": ["up", "right", "down", "left"],
  "sheets": {
    "idle": { "file": "idle.png", "columns": 1, "rows": 4, "frameDurationMs": null },
    "walk": { "file": "walk.png", "columns": 6, "rows": 4, "frameDurationMs": 120 }
  }
}
```

For Walter's six-column idle use `frameDurationMs: null` and
`frameDurationsMs: [900, 600, 900, 70, 100, 600]`; the loop is selected from elapsed
match/playback time. This optional array has one positive finite duration per
column and takes precedence over uniform duration.

The metadata schema/asset-format version remains 1; the existing `columns` field
expresses the revised count. `sourcePixelRatio` is optional, defaults to 1,
and is 4 in the current Walter idle manifest; it never scales CSS offsets.
Select frames and sheet widths from each asset's
metadata rather than assuming two columns globally. Preserved v1/v2 review assets
retain their original two-column metadata and timing; loading them for comparison
must not reinterpret their pixels as six-frame art.

Use the frame offset through Rel3c-bound CSS `background-position`, with no
repeat and a frame-sized box; scaled sheets/offsets/anchors use the same factor.
Keep keyed entity nodes and reuse the image, rather than creating a new DOM
element per frame. One view animation clock selects frames; integrate with the
supported existing display driver, avoiding a timer per sprite or another
simulation driver. Replay uses its playback clock and freezes frames when paused.
Inspect the chosen framework public API before implementing any binding.

PNG's lossless/alpha capabilities are documented in the
[W3C PNG specification](https://www.w3.org/TR/png-3/); CSS background positioning
and image scaling are documented in
[MDN background-position](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/background-position)
and [MDN image-rendering](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/image-rendering).
Our frame dimensions, anchors, and animation timing are approved project choices,
not guarantees of measured browser performance or industry-required values.

### Sample review and acceptance

**Reason:** A small fixed-box contract reduces mismatched exports across three
owners and keeps the initial animation workload bounded. It supports the supplied
top-down square-cell direction and retained portrait contract without adding a renderer or mechanics.
**Impact:** Every owner prepares exports to these boxes; Bader's
display/replay reads the same anchors. Keep the Day 4 sample gate and testing
buffer; revise estimates if source preparation/directional generation takes longer.

Before full production, review one Walter sample, a floor/wall/block from each
setting, a bomb, flame, all three pickups, portrait, and hearts together. Check:

- PNG alpha, exact boxes/sheet dimensions, row order, frame counts, and metadata
  agree. Every frame lands on one ground point without visible sliding/jitter.
- Palette, outlines, lighting, and silhouette match STYLE_GUIDE.md. Walking reads
  in four screen-cardinal directions and still recognizes the character's approved outfit.
- Every asset group matches the selected smooth chibi visual family: antialiased
  contours, coherent line weight, broad shading and simple materials. No inherited
  pixelated CSS, reduced-color jaggies or pixel-art environment/UI remain in an
  accepted final sample. Low-contrast scenery must preserve distinct hazards.
- Walls/characters do not hide flames, bombs, pickups, or escape routes. Body
  collision does not change with frame, portrait, padding, or sprite height.
- Atlas frames do not bleed into neighbors. Review native scale and the Approved
  uniform-fit scales, including fractional FHD/minimum targets, in Chrome/Firefox
  at the selected viewport/device conditions; do not assume perfect pixel alignment.
- Live and replay share anchors and visual timing; pause/restart/exit do not
  leave animation drivers or old images/subscriptions active.
- Then profile four-player DOM play with explosions/chat and replay. Measure
  frame intervals/dropped frames and relevant median/p95 costs; a six-frame sheet
  alone does not establish the 60 FPS/no-frame-drop requirement.

The Walter-only candidate has the subset checks recorded in its
[review](WALTER_SAMPLE_REVIEW.md). The combined sample checks above remain open.
Approval establishes the production contract, not full delivered artwork or
measured performance. FHD/viewport/scaling are separately Approved
in STYLE_GUIDE.md; typography is Approved, other HUD icon sizes and RV export remain Open. Character selection is Approved
in section 8; map choice/defaults/lock and the RV scenery role are Approved in
GAME_RULES.md section 9; exact wall layouts remain Proposed in section 11.

## 8. Approved character selection

**Approved by Bader:** 2026-10-10. **Decision status:** Approved.
**Implementation status:** Not started; server/UI/browser checks pending.

**Decision:** Automatically give each joining player a free character,
allow optional changes in the waiting lobby/countdown, and prohibit duplicate
characters among members of the same room. All five confirmed appearances are
cosmetic: movement, lives, bomb settings, and upgrades follow the same rules.

**Reason:** Automatic assignment keeps Quick play fast and gives every admitted
player a valid appearance. Optional selection lets players choose their favorite.
Distinct silhouettes complement unique nicknames. Five
characters for at most four players leave a free alternative even in a full room;
there is no need for a separate readiness step or forced character swap.

**Implementation owners:** Hussain handles room assignment/validation;
Bader handles the lobby chooser, portraits, live view, and replay mapping.
**Reviewers:** Qasim and both implementation owners. **Dependencies:** The
approved roster/export contract, room admission and transition rules, and agreed
shared catalog IDs, request/response schemas, and Rel3c public bindings. Coding
ownership is Approved; wire details remain Proposed/Open.

### Joining and choosing

- During validated room admission, the server assigns the first available
  character in roster order: Walter White, Jesse, Mike, Hank, Gus Fring. A
  selection belongs to that room membership, independently of player UUID
  or nickname. Different rooms may use the same character.
- In the lobby, show five named portraits, the player's selected character, and
  a visible "Taken" label on characters held by another member. Use disabled
  choice buttons through Rel3c's supported bindings; keep labels readable.
  Native disabled buttons prevent ordinary UI activation as described in
  [MDN's disabled-control reference](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/disabled).
  The server still validates every request against current membership, phase,
  roster, and availability; a stale UI cannot reserve a taken character.
- Apply a successful switch in one server operation: claim the new character and
  release the previous one together, then publish the updated roster. If two
  players request the same free character, the first valid request in server
  processing order succeeds; the other keeps their previous choice and receives
  a clear rejection. Selecting one's existing character is an unchanged success.
- Allow choices while waiting and during countdown. Process due lobby transitions
  before a request; once play starts, reject changes. A choice never restarts
  the wait/countdown or requires a new ready vote. Four arrivals still trigger
  the existing provisional countdown policy.
- When a player leaves a pre-match room, release their character alongside their
  membership. Rejected joins or switches never release another member's choice.
  Repeated join requests preserve the existing assignment.

### Match, replay, and the next room

Lock the final server-approved appearance into the initial match data. Do not
change it after elimination, while surviving players compete, or on results.
The completed match and its replay always display that match's appearances.
Visible identity uses unique nicknames and distinct characters with a separate
Host label; P1–P4 badges are removed. Internal UUIDs and nickname uniqueness
follow their approved policies independently of artwork.

On an approved healthy-session transfer to a rematch or new lobby, try the
outgoing character as a preference if it is free; otherwise assign the first
free character and show the actual assignment. Resolve this as part of the
validated destination admission, before publishing the new roster. Do not
rewrite the completed match or drop the existing room membership on failure.
A fresh manual join uses the default roster order; automatic reconnect/session
restoration is deferred under LOBBIES.md's Approved manual recovery policy.

The rematch policy reserves **player places**, not characters for undecided
players. A returning player receives a character when they actually join; their
previous favorite may already be taken. Keep the approved reservation window,
room capacity, inherited visibility, and start timers unchanged.

**Impact:** Add a small five-choice lobby component and server-owned appearance
assignment; no character abilities, extra slots, extra selection screen, readiness
system, or character changes during play. Appearance IDs are
[Approved](../technical/CONVENTIONS.md#approved-shared-character-map-and-power-up-ids);
message names, acknowledgements, and errors must still be agreed in
MESSAGES.md before integration.

### Acceptance checks to run when implemented

- Join with two, three, and four clients: every admitted player has a distinct
  roster character; separate rooms can reuse the roster. Four clients can switch
  to the fifth character without changing identity or gameplay stats.
- Race two choices for one character: exactly one succeeds, the other retains
  their prior character, and every client converges to the same roster.
- Exercise switch/repeat/reject/leave and joining during countdown: reservations
  remain consistent, and character requests do not change the start deadline.
  A request processed after a due match start is rejected.
- Test rematch/new-room preference success and conflict, pending reserved players,
  and failed admission; verify the old result/replay, session identity, and approved
  transfer rules remain intact.
- In Chrome and Firefox, check labels, keyboard selection, disabled/pending states,
  authoritative portrait updates, and disposal of the lobby chooser on transition.
- Replay offline: each participant keeps the appearance recorded at match start,
  even if their selection changes in a later lobby.

No checks above have run. Character selection and section 7's export/animation
contract are Approved; server/UI/replay integration and verification remain pending.

## Desert spline artwork experiment — 2026-11-03

**Sample scope authorized by Bader, 2026-11-03:** Try a repeating fill and one
edge strip wrapped around freeform curves, beginning with desert/RV artwork in
the game before further production. The local
desert spline sample
uses new generated texture bands and a smooth RV candidate. Open
`/?fixture=desert-spline` with the normal Vite startup; no backend is needed.
The preview includes rounded/teardrop/winding contours, static character scale
references and outline/grid toggles. This experiment does not select a production
wall layout, change grid collision or approve full asset production. Bader reviews
visuals; Hussain retains map/RV art ownership and Qasim retains map rules.
Browser review, hazard readability, production dimensions and performance remain
pending; checks and exact prompts are in the source record.

**Sample accepted and integration authorized by Bader, 2026-11-03:** Bader said
the sample looks good and requested adding it to the map. The default live arena
now selects the same fill/strip artwork for authoritative `desert_rv` matches;
fixture `?fixture=arena&mapArt=desert` and offline replay share the renderer.
Current fixed-wall unions are traced/baked, clipped to solid cells, and selected
only on exact wall-signature matches. The cooking RV stays above the grid.
Unknown layouts retain individual solid placeholders. The local fixture remains
13×11; live combat now uses the selected square size. Connected stone artwork
for every size and final wall layouts remain separate review work.
The linked source record owns export commands and actual integration checks.
Native browser, hazard and performance qualification remain pending.

**Mountain sample requested by Bader, 2026-11-03:** A separate
sandstone mountain study
is available at `/?fixture=mountain`. Four spline elevations reuse the selected
desert fill and cliff strip, retaining visible top/front surfaces. Existing RV
and character images provide scale. This is a scenery sample; no gameplay
height, collider or active-map placement is selected. Bader reviews the result;
Hussain retains artwork ownership. Native browser/performance review is pending.

**Blocky mountain and outside-map placement — Authorized by Bader, 2026-11-03:**
The mountain record
now documents the angular stepped version, integrated as left-side scenery in
fixture/live/replay desert views. This supersedes the initial curved, preview-only
mountain scope above. Keep smooth sampling, visible top/front faces and separation
from grid cells, fixture controls, HUD/chat and the RV. No gameplay role or new
wall layout is introduced. Static placement inspection and build/type checks
passed; native browser and performance qualification remain pending.

**Mountain removed — Bader, 2026-11-03:** Bader rejected the outside-map
mountain result and requested removal. The shared fixture/live/replay arena
no longer renders the mountain or its sand apron. The isolated study/source
records are retained as history; there is no accepted mountain placement.

## Map pieces — 2026-11-03

**Requested by Bader, 2026-11-03:** Bader does not want the current desert map's
look, mainly because of readability and visible seams/repetition. Bader will make
map art with AI as **four standalone one-cell pieces per map**: floor, wall, block
and border. These replace connected tilesets and contour art. The workflow,
prompt and checks are in [MAP_PIECES.md](MAP_PIECES.md).

Placeholder pieces are installed for both maps
(source record).
They show only through `?fixture=arena&mapArt=desert_rv` or `mapArt=super_meth_lab`.
Live matches keep the existing art until a map's `live` flag is set after
checker and visual approval. Collision, map rules and the server are unchanged.
Hussain keeps artwork ownership; Bader reviews; Qasim reviews collision alignment.
Firefox, live/replay with real pieces and performance checks are pending.

**First generated sets — Bader, 2026-11-03:** Bader generated all eight pieces
with a web AI agent and replaced the placeholders. Records:
[desert v1](../../assets/source/environments/map-pieces-desert_rv-v1/SOURCE.md),
[lab v1](../../assets/source/environments/map-pieces-super_meth_lab-v1/SOURCE.md).
The checker passes with no warnings. Both maps were preview-only (`live: false`)
until Bader selected them as the final maps on 2026-11-06.

**Final maps — Bader, 2026-11-06:** Desert and super meth lab use these pieces in
matches and replays (`live: true`), replacing the desert contour renderer. The arena
RV was part of that renderer and is no longer shown. Firefox, live/replay with real
pieces and performance checks remain pending.

**Border band — Bader, 2026-11-03:** Bader found the per-cell border pieces did
not read as one wall, even when stretched to overlap. The outer ring is now one
continuous band drawn from a seamless, opaque `border.png` texture, with a CSS
outline, front face and cast shadow. Inner walls and crates stay standalone
pieces. Bader generated both real textures and a new one-tile lab floor on
2026-11-04, recorded in the same v1 source records. The lab border needed its top
plate row rebuilt to repeat cleanly.

**Desert rock border — Bader, 2026-11-04:** Bader wanted the desert border
rock-shaped. A seeded script bakes `desert_rv/border-frame.png`, an overlapping
rock wall from Bader's v1 border art; see the
[desert record](../../assets/source/environments/map-pieces-desert_rv-v1/SOURCE.md).
The lab keeps its flat band.
