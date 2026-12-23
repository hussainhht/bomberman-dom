# Reference candidate v1 and Walter sample — team review

> **2026-10-30 style supersession:** This is a historical pixel-art source/review
> record. New artwork for every asset must follow the
> [smooth generated chibi style](STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30).
> Preserve original prompts, pixels, hashes and dated results below as
> provenance; their pixel sampling, palette reduction and isometric briefs
> are not current production instructions. Matching smooth exports and
> browser/performance review remain separate work.

> Historical review: Walter's served sheets were retired on 2026-10-27 at Bader's
> request. The old preview URLs below are disabled. Recoverable exports are in
> `assets/source/players/walter-retired-2026-10-27/`; see the
> [new static sample record](../../assets/source/players/walter-turnaround-v1/SOURCE.md).


Prepared **2026-10-15**. Owner: **Bader**. Reviewers: **Qasim and Hussain**.
**Status: candidate, not accepted shared reference or final production art.**

**Historical contract note, 2026-10-15:** This record and its two-frame assets
describe candidate v1 under the earlier contract. Bader has since approved
[six walking frames per direction](ASSETS.md#approved-six-frame-walk-revision).
Preserve the original files, hashes and dated evidence for comparison. Six-frame
production and review remain pending; the approval does not relabel v1 as compliant
with the revised walk count or accept the shared reference.
No other character set or portrait was produced. Keep full-roster production
paused at this review gate; this is independent of transport/movement integration.

The reviewed four-player fixture and clarified input labels were committed as
`2e92372`. The separate reference/sample work described here remains a review
candidate. Existing Firefox, hazard visibility, production label packing and
performance qualification stay open.

## Reference and source files

Candidate **industrial-neopixel-candidate-v1** uses readable stepped pixel shapes,
yellow cook coveralls, dark industrial neutrals, top-left lighting, and Walter's
bald head/glasses/goatee. It follows the approved palette direction; generated
swatches are not new design tokens. Yellow coveralls are a candidate interpretation
of the approved cook appearance, not a generic outfit for the other characters.

- [Reference board](../../assets/source/reference/industrial-neopixel-candidate-v1/reference.png)
  and [exact reference prompt](../../assets/source/reference/industrial-neopixel-candidate-v1/prompt.txt).
- [Initial atlas](../../assets/source/players/walter-sample-v1/atlas-original.png),
  [revised atlas](../../assets/source/players/walter-sample-v1/atlas-gait-revision.png),
  [sample prompt](../../assets/source/players/walter-sample-v1/prompt.txt), and
  [targeted revision prompt](../../assets/source/players/walter-sample-v1/gait-revision.txt).
- [Tool/source provenance and hashes](../../assets/source/players/walter-sample-v1/provenance.json).
  Built-in image-generation tool; model/version and seed were not exposed. No
  external downloaded artwork or asset pack was used; no CC0 claim is made.
- [Idle PNG](../../assets/source/players/walter-retired-2026-10-27/review/walter-sample-v1/idle.png),
  [walk PNG](../../assets/source/players/walter-retired-2026-10-27/review/walter-sample-v1/walk.png), and
  [approved-format metadata](../../assets/source/players/walter-retired-2026-10-27/review/walter-sample-v1/sprite.json).

Original generated outputs and exact prompts are preserved under `assets/source/`.
Prepared runtime candidates live under `public/assets/review/`, clearly separate
from final character catalog delivery. [ASSETS.md](ASSETS.md#6-file-and-source-records)
tracks the current selection; shared reference acceptance remains Open.

## View it in the actual arena

Follow the [existing run instructions](../technical/DEVELOPMENT.md#run-the-frontend-shell).
No backend is required. The preview is opt-in; the ordinary URL keeps all CSS
placeholders and starts no sample animation clock. **Show four players** and
**Apply sample update** still exercise corner/crowd scenes.

| Logical direction | Idle | Two-frame walk in place |
| --- | --- | --- |
| up → screen upper-right | [View idle](http://127.0.0.1:5173/?art=walter-v1&pose=idle&facing=up) | [View walk](http://127.0.0.1:5173/?art=walter-v1&pose=walk&facing=up) |
| right → screen lower-right | [View idle](http://127.0.0.1:5173/?art=walter-v1&pose=idle&facing=right) | [View walk](http://127.0.0.1:5173/?art=walter-v1&pose=walk&facing=right) |
| down → screen lower-left | [View idle](http://127.0.0.1:5173/?art=walter-v1&pose=idle&facing=down) | [View walk](http://127.0.0.1:5173/?art=walter-v1&pose=walk&facing=down) |
| left → screen upper-left | [View idle](http://127.0.0.1:5173/?art=walter-v1&pose=idle&facing=left) | [View walk](http://127.0.0.1:5173/?art=walter-v1&pose=walk&facing=left) |

These are camera-facing sample poses, not key-driven gameplay. WASD/arrows/Space
continue to show mock intentions without moving Walter or placing bombs. The
candidate label stays visible below the arena. Other characters remain placeholders.

The preview reuses the actual Rel3c arena, entity keys, name overlays, HUD and
stage scaling. Sprite URLs use static CSS asset classes because the pinned public
style API rejects URL-valued style bindings. Only numeric background offsets are
Rel3c-bound. No framework internals/manual DOM listeners were added.

One view-owned requestAnimationFrame clock selects a frame from elapsed display
time in walk preview only. Its 120-ms selection skips directly after a delayed
frame, without missed-frame bursts. Only changed frame values reach synchronous
local fixture actions; positions/input remain unchanged. Disposal cancels the
clock and rejects stale callbacks. Idle and ordinary fixtures have no sample clock.
There is no simulation, gameplay prediction, socket or replay implementation.

## Export preparation and checks

Contract used for this historical candidate: RGBA/sRGB PNG; **48 × 64** frames with foot anchor **24/56**;
row order **up, right, down, left**; idle **48 × 256**, walk **96 × 256**;
one idle and two walk cells per direction, **120 ms** per walk frame.

The generator did not deliver exact grid registration, so preparation extracted
its twelve separated opaque silhouettes offline, reordered the front-facing rows,
applied one shared scale with nearest-neighbor reduction, registered bottom-center
at 24/56, and used a common bounded 32-color palette. Soft edge noise was removed
with a recorded alpha threshold; original outputs are unchanged. Runtime uses
normal frame selection, not corrective cropping of inconsistent source cells.
No manual drawing or invented pose pixels were used.

Run the existing offline tools with Python **3.13.5** / Pillow **11.3.0** (used in
this environment; Pillow is not an application dependency):

```sh
python3 scripts/art/export-walter-sample.py
python3 scripts/art/check-walter-sample.py
```

[Export record](../../assets/source/players/walter-sample-v1/export-record.json)
and [pixel-check output](../../assets/source/players/walter-sample-v1/export-checks.json)
record source boxes, output bounds, row mapping, alpha, hashes and tool settings.
Checks passed for RGBA dimensions, sRGB, transparent margins, binary alpha,
31/32 colors per sheet, no clipped silhouettes, bottom contact at y=56, and distinct
walk cells (518–632 changed pixels per direction).

The generated stride columns still looked too similar after the targeted revision.
For this candidate the two-frame cycle uses its generated contact/idle pose and
passing pose. The original third-column poses are retained for review. This is a
**gait limitation to resolve before production approval**, not proof of a finished
walk animation. The up-facing pair also has a one-design-pixel silhouette-height/
width variation; review for visible bob/foot sliding at minimum scale.

## Review questions and open acceptance

Qasim: compare silhouette/outline and bright yellow against your actual bomb,
flame, three pickups and heart samples. Verify that the sprite never masks hazards
when those samples arrive. Hussain: compare scale, lighting and shadows against
floor/wall/block samples from both settings, and later the Los Pollos/RV scene.
Bader: decide whether the cooked-suit silhouette, coarse face details at minimum
size, common palette reduction and contact/passing gait meet the intended look.

Record accept/revise feedback against **candidate v1** and exact file hashes.
Only after the mixed-asset review should Bader mark a shared reference accepted
and produce the other four character sets. Mike's outfit remains unresolved.

Pending: three-owner reference acceptance, real mixed-asset hazard/occlusion
review, gait refinement, portraits, final font/zoom/DPR checks, fresh Firefox,
production label packing, replay integration and performance qualification.
The section 9 combined checklist items and full five-character delivery remain
unchecked. Pixel/anchor checks do not replace team art approval.

## Verification record — 2026-10-15

Environment: macOS **27.0.1** build **26A434**, Darwin **27.0.0** arm64;
explicit Node **24.21.0** / npm **11.16.0**. Built-in image generation for art;
Python **3.13.5** / Pillow **11.3.0** for mechanical exports/checks only. Runtime
and npm pins are unchanged. System headless Chrome **155.0.8059.79**, temporary
Playwright **1.64.0**, DPR 1 / default zoom. The available in-app browser discovery
was empty, so actual arena checks used system Chrome.

| Check | Actual result |
| --- | --- |
| `npm run check` | Passed |
| Focused art/arena/input/common tests | **71 passed**, including four new art checks |
| `npm test` | **94 passed**, including existing local HTTP/WebSocket/proxy checks |
| `npm run build` | Passed; same-origin PNGs copied into the build |
| Offline pixel/source check | Passed dimensions, RGBA/sRGB, transparent margins, bounded common palette, output/source hashes and distinct walk cells |
| Chrome art matrix | Both idle/walk in all four facings at 1920 × 1080, 1280 × 720, 1024 × 576 in dev and built preview: **48 pose/mode/viewport combinations** |
| Frame/anchor/readability | Approved 48 × 64 box and 24/56 ground marker, pixelated sampling, correct row offsets, transparent backing, no CSS hat overlay, readable names/HUD/chat and no panel/page overflow; FHD/minimum/crowd screenshots inspected |
| Node reuse/input | Sprite/entity/card/label/floor nodes retained through frame changes, resize and sample update/reset; mock movement/text-focus stop passed with positions unchanged |
| Clock/lifecycle | Exactly one sample clock in walk mode, none in idle; frames visibly alternate. Dev disposal leaves zero sample callbacks, ResizeObservers and public Rel3c diagnostic resources; a captured stale callback is inert |
| Ordinary fixture regression | Both two/four-player placeholder modes passed the existing eight-size development/build matrix and keyboard/focus exercises after the opt-in integration |
| Firefox | Attempted; the Firefox executable is absent. Fresh sprite/input verification remains **unverified** |
| Documentation/whitespace | Local links/anchors and `git diff --check` checked at handoff |

The pixel-frame tests use supplied elapsed values around 120/240 ms and a delayed
time to verify direct selection rather than burst replay. Browser checks verify
the default live presentation clock, not performance timing or a deterministic
match simulation. RequestAnimationFrame callback accounting distinguishes the
sample clock from Rel3c's own batched renderer; no second simulation was added.

Saved visual review captures:

- [FHD walking candidate](../../assets/source/players/walter-sample-v1/review/fhd-walk-down.png)
- [Reference-size right-facing walk](../../assets/source/players/walter-sample-v1/review/reference-walk-right.png)
- [Minimum-size walking candidate](../../assets/source/players/walter-sample-v1/review/minimum-walk-down.png)
- [FHD rear idle view](../../assets/source/players/walter-sample-v1/review/fhd-idle-up.png)
- [Minimum-size crowd](../../assets/source/players/walter-sample-v1/review/minimum-crowd.png)

Final review: usable as a technical/style candidate for discussion, with the gait
and small-pose variation findings above. No finished-art, mixed-asset hazard,
Firefox, production label-packing or performance acceptance is claimed.

## Subsequent gait revision

The separate [Walter v2 candidate](WALTER_V2_REVIEW.md) replaces the walking
poses with generated opposing phases and retains this version's static idle.
V1 files, hashes, preview and review history above remain unchanged. V2's visual
findings and browser evidence do not retroactively close v1's P2 gait finding or
establish team art acceptance.
