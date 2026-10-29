# Breaking Bad theme and asset checklist

**Decision status:** Mixed — Approved theme/designs/sprite owners and Bader's
supplied UI/art direction, export/animation contract, character selection,
Los Pollos Hermanos lobby, RV departure, desert RV scenery role, FHD/viewport/scaling,
typography, and shared art-sourcing/sample workflow;
Proposed exact wall layouts; Open source-art reference and remaining display details.
**Implementation status:** Bader requested a Walter rebuild on 2026-10-27:
remove the current sheets and review static samples from each side before
animation generation. The referenced four-facing candidate image and original source record are
[missing from this checkout](../../assets/source/players/walter-turnaround-v1/SOURCE.md);
source recovery, review and runtime export remain pending. Walter's old served
runtime/portrait and v1–v4 review exports are retired into
`assets/source/players/walter-retired-2026-10-27/`; earlier source/prompt/evidence
records remain. Old review URLs are disabled and Walter uses the existing colored
placeholder. The 2026-10-29 smooth/cartoon Walter samples are available as style/proportion
references; top-down facings still need review before new animation production.
See [top-down export migration](#top-down-export-migration) for the camera change.
The shared reference remains unaccepted; mixed-asset review, production delivery
and full verification remain pending.
Use the [decision status guide](../planning/OPEN_DECISIONS.md#decision-status-guide) for labels.

**Confirmed:** A 2D Breaking Bad-themed game. Find free assets online or generate
them with AI; manual drawing is not planned. All three teammates prepare artwork.
Character designs, map settings, lobby setting/departure, and power-up appearances
below are confirmed.
Candidate reference imagery, earlier Walter samples and a Jesse sample are
retained; the referenced Walter turnaround is missing from this checkout; final asset delivery remains pending. Bonus designs
will be decided later.

Use [STYLE_GUIDE.md](STYLE_GUIDE.md#smooth-2d-sprite-direction--2026-10-29) as the visual reference for **Bombing Bad**:
smooth 2D sprites and top-down DOM presentation (Bader's 2026-10-29 pivots), shared palette, a 16:9
composition with top HUD, three hearts, and the three confirmed pickups. This
checklist tracks production and source records. Section 7 defines the approved
export dimensions and animation set, and section 8 defines character selection.
Character references remain Open. Follow the
[Approved FHD target and viewport/scaling](STYLE_GUIDE.md#approved-viewport-and-scaling);
[typography is Approved](STYLE_GUIDE.md#approved-typography-and-font-delivery).
Other HUD icon sizes and the RV export still need agreement.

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
| Walter White | The cook |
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

A [generated Jesse replacement sample](CHARACTER_REBUILD_REVIEW.md) now has
versioned originals, prompts, prepared exports and an opt-in arena preview.
The sample look is awaiting Bader's feedback, and repeated anatomical walk
phases remain unresolved. It is not accepted production artwork.

### Maps — Hussain

| Map setting | Confirmed direction |
| --- | --- |
| Super meth lab | Lab-themed arena tiles and environment |
| Desert with the cooking RV | Desert arena with the cooking RV |

Both map designs are planned. Bader approved their shared 13 × 11 grid, initial
block-density target, corner escape reservations, and distinct wall-layout
directions on 2026-10-10 in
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
lobby for both destinations, not another 13 × 11 combat arena.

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
| Art style and UI direction | Bader's 2026-10-29 smooth 2D/top-down direction, cartoon Walter refinement, shared industrial palette, top HUD and 16:9 composition in STYLE_GUIDE.md; renderer/art migration pending |
| Shared style reference/image pack | Actual reference remains Open; follow the [Approved shared AI reference/sample workflow](#approved-shared-art-sourcing-and-sample-review). Corrected prompts are in STYLE_GUIDE.md |
| Palette | Supplied exact token colors in STYLE_GUIDE.md; generated/exported colors and hazard readability still need visual checks |
| Character selection/assignment, duplicate policy, and player identity markers | Section 8 approved on 2026-10-10: automatic free-character assignment plus optional lobby/countdown selection and no room duplicates; roster and nickname/character identity with a separate Host label Approved; P1–P4 badges removed in GAME_RULES.md section 8 |
| Character appearances and source references | Use [Bader's confirmed appearances](#characters--bader); record actual source references and obtain any missing description from his existing notes before generating that asset |
| Shared map rules and distinct layout direction | Approved on 2026-10-10 in GAME_RULES.md section 7; grid size is separate from tile pixel/source size |
| Exact wall layouts, map use, decoration, and RV display/export | GAME_RULES.md section 9 records Approved host map choice/defaults/countdown-start lock and outside-grid non-interactive RV scenery. Exact walls are Proposed; RV display placement/export and other decoration remain Open; preserve approved starting areas |
| Tile display size, source resolution, scale, and character size within a tile | Initial sizes/anchors approved on 2026-10-10; [top-down footprint/export revisions](#top-down-export-migration) remain Open after Bader’s 2026-10-29 camera decision; [FHD target and viewport/scaling are Approved on 2026-10-11](STYLE_GUIDE.md#approved-viewport-and-scaling); other HUD icon sizes and RV dimensions remain Open |
| Transparency, file formats, naming, sprite-sheet layout, and animation timing | [Section 7's export/animation contract](#7-approved-export-and-animation-contract) approved on 2026-10-10; preparation and browser checks pending |
| Required character directions/states and bomb/explosion frames | Approved in section 7, revised by Bader on 2026-10-15: four logical directions, static idle, six-frame walk, static bombs/pickups, and two-frame flame cells; six-frame sample production/review pending |

Follow the Approved shared AI reference/sample workflow below, with matching
licensed downloads as fallback. Test samples together in the actual arena before
preparing all frames. Transparent
sprites must align with their cells; floor tiles may have opaque backgrounds.
Map decoration must preserve clear walls, blocks, escape paths, and hazards.

<a id="shared-art-sourcing-and-sample-review-recommendation"></a>

### Approved shared art sourcing and sample review

**Prepared:** 2026-10-11. **Approved by Bader:** 2026-10-11. **Decision status:** Approved.
**Implementation status:** Historical candidate v1/Walter samples and the missing
turnaround record remain archived; newer smooth/cartoon samples exist, with
new top-down cardinal facings and a mixed-sample review still required. See the
[historical review package](WALTER_SAMPLE_REVIEW.md). No shared reference has been accepted;
Qasim/Hussain samples and three-owner review remain pending.

**Approved decision:** Use AI generation as the primary sprite-source workflow,
guided by one shared reference image and STYLE_GUIDE.md. Review a small sample set
from all three owners before producing full character sheets and map/item sets.
Free downloaded assets remain a fallback only when their licensed samples pass
the same visual/export checks; do not mix independent styles without review.
No manual drawing is added. This selects a sourcing/review process; it does not
approve a particular image, tool version, or finished asset. Character samples
must follow Bader's confirmed appearances in section 2.

1. Bader coordinates candidate reference imagery using the Approved smooth 2D
   brief, exact palette, top-down environment, and top-left light.
   Store one accepted reference image/contact sheet with its source outputs and
   prompts. The reference guides appearance; written export/rule contracts still
   govern dimensions, anchors, animations, and gameplay effects.
2. Keep the existing split: Bader supplies one Walter idle/walk sample; Qasim
   supplies a bomb, flame, all three required pickup appearances, portrait-frame/
   heart samples; Hussain supplies floor/wall/block samples from both map settings.
   A Los Pollos/RV style sample can join review, with placeholders for still-Open
   layout/export bounds. Sample review does not adopt the postponed wall grids.
3. Use the same generation tool/model and shared reference where available,
   with one recorded base prompt and asset-specific additions. Record actual
   tool/version/settings/seed when exposed; mark unavailable metadata honestly.
   Prepare exports to the Approved boxes/anchors and verify alpha, framing, and
   palette. A matching prompt alone does not guarantee valid or matching sprites.
4. Compare samples together in a small Rel3c DOM scene at FHD first, then the
   reference/minimum scales. Check outline weight, lighting, relative player/tile
   size, hazard visibility, palette, and sprite alignment. All three review their
   groups; Bader accepts the shared reference after that review and records its
   exact file/version in this document. Keep coding on placeholders while art
   samples are prepared or revised.
5. Use that accepted reference for full production. Recheck a new tool/model,
   reference revision, or downloaded pack against the sample scene before adopting
   it. Keep prior source records and update the shared record so owners know which
   reference applies; do not silently change the visual target midway through work.

**Reason/impact:** One shared reference and early mixed-asset review reduce the
chance that individually attractive sprites disagree when combined. AI is the
Approved primary path for the custom roster/theme, not a guarantee of quality,
cost, or schedule. Exact reference imagery, HUD/RV bounds, and
production results remain unresolved until their separate selections/checks.

**Owner:** Bader coordinates reference selection and the sample scene; each
Approved sprite owner prepares their existing group. **Reviewers:** All three.
**Dependencies:** Approved style/palette, exports/anchors, font/viewport policies,
source recording, available generation tools, and the public Rel3c lifecycle.
**Milestone target:** Existing Days 2–3 candidates and Day 4 sample gate; actual
dates/capacity remain Open. No fourth artist or new bonus artwork is assigned.
**Acceptance when implemented; checks pending:** One versioned shared reference,
source/prompt/license records for every sample, all three owners' samples passing
the existing section 7 checks together at the required scales, and an explicit
review result before full-set production. Record mismatches and revisions; a
style reference by itself is not delivered assets or measured game performance.

## 4. Deliverables and dates

Days refer to [PROJECT_PLAN.md](../planning/PROJECT_PLAN.md). Target dates remain relative
until the team records kickoff and available hours. Use placeholders for coding.

- Days 2–3: each owner sources candidates or generates samples using the shared brief.
- Day 4: review a character, floor/wall/block, bomb, explosion, icons, and a Los
  Pollos/RV departure sample together; use placeholders if scene assets are pending.
- Day 7: each owner delivers required files and source records.
- Days 8–10: replace placeholders and verify artwork in the game and replay.
- Days 11–12: check readability, animation alignment, and browser performance.

| Required group | Owner | Completion check | Status |
| --- | --- | --- | --- |
| Walter White (the cook), Jesse (Season 1), Mike (yellow button-front shirt), Hank (short-sleeve shirt), Gus Fring (yellow suit, no jacket) | Bader | All five match the brief; active players are distinguishable; agreed directions/states align at a consistent scale | Walter v1–v4 exports retired; four-facing rebuild source missing; recovery/review pending; procedural runtime placeholders exist for the other four. [Jesse generated replacement sample](CHARACTER_REBUILD_REVIEW.md) has exports/preview, with style acceptance and gait correction pending; no replacement roster is accepted |
| Super meth lab tiles | Hussain | Floor, walls, and blocks align without gaps and remain distinguishable | Not started |
| Desert tiles and cooking RV | Hussain | Floor, walls, blocks, and RV fit the agreed layout; decoration and collision behavior are consistent | Not started |
| Los Pollos Hermanos lobby environment | Hussain | Matching sourced/AI-generated restaurant/gathering scenery; exact dimensions/format record and layout agreed before export; all four avatars, controls, and boarding routes readable | Not started |
| Lobby RV/boarding scene | Hussain; Bader reviews integration | Static alpha PNG body/door layering and recorded anchors fit the scene; approved character walk sheets enter the RV, vehicle departs via DOM translation, then arena spawn follows server start; final-3,000-ms departure timing Approved; artwork and integration checks pending | Not started |
| Placed bomb | Qasim | Easy to see against floor tiles; agreed optional frames align | Not started |
| Explosion cells | Qasim | Two-frame top-down square-cell flame covers each server-designated hazardous cell; revised export box/anchor pending; no separate ray/end sheets initially | Top-down artwork/export pending |
| Bomb with small meth piece, blue meth, chili powder meth | Qasim | Bomb-capacity, speed, and flame-range pickups match their confirmed appearances and are distinguishable at game display size | Not started |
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
| Lily of the Valley | Poison-themed item inspired by the “poisons the child” story reference | Might consider later; gameplay effect, owner, and timing undecided |
| Fulminated Mercury | Possible replacement appearance/theme for the bomb-capacity power-up, instead of the bomb with a small piece of meth | Future idea; replacement not adopted or scheduled |
| Ricin | Possible poison power-up; a cigarette-themed icon is a tentative visual idea | Future idea; visual reference, gameplay effect, owner, and timing undecided |
| Methylamine barrel | Honey-labelled barrel as a possible map obstacle | Future idea; appearance, destructibility/collision behavior, owner, and timing undecided |

Keep these ideas separate from the three confirmed pickups and current map assets.
No artwork or code for these future ideas is required for the current milestones.
The current bomb-capacity appearance remains a bomb with a small piece of meth
until the team adopts the replacement. Its required effect remains +1 simultaneous
bomb capacity; no extra damage or new explosion behavior has been agreed.
Other bonus designs will be decided later.

## 6. File and source records

Keep runtime files in the agreed public/assets category and originals under the
matching assets/source category. Each owner fills the record for every selected
file or sprite sheet; do not mark it ready until checks and source records pass.

| File/path | Owner | Dimensions, format, frames/states | Source URL + license/credits, or AI tool + prompt/reference + original path | Status |
| --- | --- | --- | --- | --- |
| [Walter cartoon southeast idle v3](../../assets/source/players/walter-cartoon-se-idle-v3/walter-se-idle.png) | Bader | 887 × 1774 RGBA PNG; static idle, character height:width approximately 2.04:1 | [Source, prompt and checks](../../assets/source/players/walter-cartoon-se-idle-v3/SOURCE.md), built-in image generation | Cartoon style/proportion reference; southeast facing is not an accepted top-down cardinal export; replacement review pending |
| [Walter smooth southeast idle v2](../../assets/source/players/walter-smooth-se-idle-v2/walter-se-idle.png) | Bader | 887 × 1774 RGBA PNG; one static idle, character height:width approximately 2.01:1 | [Source, edit prompts and ratio checks](../../assets/source/players/walter-smooth-se-idle-v2/SOURCE.md), built-in image generation | Bader-requested 2:1 proportion candidate; review/runtime export pending; v1 preserved |
| [Walter smooth southeast idle](../../assets/source/players/walter-smooth-se-idle-v1/walter-se-idle.png) | Bader | 1254 × 1254 alpha PNG; one static southeast-facing idle pose | [Source/tool/prompt record](../../assets/source/players/walter-smooth-se-idle-v1/SOURCE.md), built-in image generation | New smooth-style review candidate; appearance acceptance, runtime export and arena checks pending |
| [Reference candidate v1](../../assets/source/reference/industrial-neopixel-candidate-v1/reference.png) | Bader | 1536 × 1024 PNG reference board | [Prompt/source](../../assets/source/reference/industrial-neopixel-candidate-v1/SOURCE.md), built-in image generation, metadata/seed unavailable | Candidate only; shared acceptance pending |
| Walter source atlas, original + gait revision | Bader | 941 × 1672 RGBA source images; originals retained | [Provenance, exact prompts, hashes](../../assets/source/players/walter-sample-v1/provenance.json) | Source defects and export preparation recorded; not runtime sheets |
| Walter four-facing replacement | Bader | Image absent; dimensions/format unverified; no animation exports | [Missing source handoff](../../assets/source/players/walter-turnaround-v1/SOURCE.md); original image/prompt/tool record unavailable | Source recovery and review pending; old active sheets remain retired |
| [Walter idle/walk/metadata](../../assets/source/players/walter-retired-2026-10-27/review/walter-sample-v1/sprite.json) | Bader | 48 × 256 idle, 96 × 256 walk, 48 × 64 frames, 24/56 anchor, four rows, 120 ms walk | [Export record](../../assets/source/players/walter-sample-v1/export-record.json), [pixel checks](../../assets/source/players/walter-sample-v1/export-checks.json), [review](WALTER_SAMPLE_REVIEW.md) | Retired export; historical evidence only, no production approval |
| [Walter v2 idle/walk/metadata](../../assets/source/players/walter-retired-2026-10-27/review/walter-sample-v2/sprite.json) | Bader | Historical two-frame walk: 96 × 256 sheet, original boxes/anchors/120-ms timing; static idle preserved, opposing walk poses | [Originals/prompts/provenance](../../assets/source/players/walter-sample-v2/SOURCE.md), [export record](../../assets/source/players/walter-sample-v2/export-record.json), [review/comparisons](WALTER_V2_REVIEW.md) | Retired comparison candidate; superseded by the six-frame production contract; mixed-asset and team acceptance pending |
| [Walter v3 idle/walk/metadata](../../assets/source/players/walter-retired-2026-10-27/review/walter-sample-v3/sprite.json) | Bader | 288 × 256 six-frame walk, 48 × 256 static idle, 48 × 64 frames, 24/56 anchor, four rows, 120 ms / 720-ms loop | [Sources/prompts](../../assets/source/players/walter-sample-v3/SOURCE.md), [export checks](../../assets/source/players/walter-sample-v3/export-checks.json), [review/comparisons](WALTER_V3_REVIEW.md) | Technical subset checked; natural-walk polish, independent/team/mixed-asset acceptance pending |
| [Walter v4 idle/walk/metadata](../../assets/source/players/walter-retired-2026-10-27/review/walter-sample-v4/sprite.json) | Bader | Same six-frame contract; up/right/down frame 4 changed, 21 walk cells and static idle retained byte-for-byte | [Sources/prompts/rejected attempts](../../assets/source/players/walter-sample-v4/SOURCE.md), [export checks](../../assets/source/players/walter-sample-v4/export-checks.json), [native comparisons and component checks](WALTER_V4_REVIEW.md) | Prepared for bounded independent re-review; anatomy/contour/wrap findings and team/mixed-asset acceptance remain open |
| `assets/source/hussain/map_samples.png` | Hussain | 1536 × 1024 RGB8 PNG; six lab/desert tile candidates | Built-in image generation; original/prompts/hashes in [source record](../../assets/source/hussain/SOURCE_RECORD.md) | Review sample only; six approved-box RGBA exports remain missing |
| `public/assets/lobby/los_pollos_sample.png` | Hussain | 1672 × 940 RGB8 PNG; static restaurant/forecourt | Byte-identical original and prompt in [source record](../../assets/source/hussain/SOURCE_RECORD.md) | Labelled lobby sample; browser fit and team acceptance pending |
| `public/assets/lobby/cooking_rv_sample.png` | Hussain | 1774 × 887 RGBA8 PNG; static open-door RV | Built-in image generation; decoded alpha 0–255; [source record](../../assets/source/hussain/SOURCE_RECORD.md) | Labelled sample; final box/anchors/body-door layers pending |
| `public/assets/arena/{super_meth_lab,desert_rv}/sprite.json` | Hussain | Floor 64 × 32, anchor 32/16; wall/block 64 × 64, anchor 32/48 | Approved boxes; own DOM/CSS fallback classes, no final PNG file claimed | Historical isometric placeholder manifests with `file: null`; top-down boxes/anchors and integration pending |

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
one static idle and six walk frames at 120 ms, static bombs/pickups and two flame
frames at 80 ms. Existing character/bomb/HUD boxes remain the last selected
values pending sample review; the camera change does not resize the 0.7-tile
collision body. No final top-down sprite set or reference is accepted yet.
The three southeast Walter samples remain style/proportion references; prepare
and review actual up/right/down/left facings for top-down before animation work.

### Format, scale, and ground anchor

Use lossless PNG with real alpha transparency for runtime raster sprites:
8-bit-per-channel RGBA exports in sRGB for a consistent initial format.
Keep editable/downloaded/AI originals separately under `assets/source/`; recorded
sources, licenses, prompts, and actual image preparation remain required.
No background checkerboards, JPEG sprites, animated GIFs/APNGs, or baked labels.
Frames have fixed boxes; do not trim each pose independently or rotate/mirror
asymmetric characters to fabricate directions.

At nominal scale, one prepared runtime pixel maps to one CSS pixel; top-down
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
| Character | 48 × 64 px | 24 / 56 | Four directions; one idle and six walking frames per direction |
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

### Character sheets and timing

Use two PNG sheets per character: `idle.png` and `walk.png`. Rows are logical
`up`, `right`, `down`, `left`, in that order. In the approved top-down view
these face screen up, right, down and left respectively. The previous diagonal
isometric facing mapping is superseded. Columns are animation frames, left to right:

```text
idle.png: 48 × 256 px       walk.png: 288 × 256 px
up:       [pose]           up:       [1][2][3][4][5][6]
right:    [pose]           right:    [1][2][3][4][5][6]
down:     [pose]           down:     [1][2][3][4][5][6]
left:     [pose]           left:     [1][2][3][4][5][6]
```

Use **120 ms per walk frame**, looping only while displayed movement is
occurring. Idle is static and uses the retained facing direction. All five
characters therefore require 140 character frame cells total, plus five portraits;
this is a production estimate, not a delivered asset count. Defer attack, death,
idle-bob, and movement frames beyond the approved six; show elimination in UI and approved damage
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
  "anchorPx": { "x": 24, "y": 56 },
  "directionRows": ["up", "right", "down", "left"],
  "sheets": {
    "idle": { "file": "idle.png", "columns": 1, "rows": 4, "frameDurationMs": null },
    "walk": { "file": "walk.png", "columns": 6, "rows": 4, "frameDurationMs": 120 }
  }
}
```

The metadata schema/asset-format version remains 1; the existing `columns` field
expresses the revised count. Select frames and sheet widths from each asset's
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
