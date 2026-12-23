# Walter candidate v2 — opposing walk review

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


Prepared **2026-10-15**. Owner: **Bader**. Independent reviewers: **Qasim and
Hussain**; re-review pending. **Candidate only, no team art acceptance.**

**Historical contract note, 2026-10-15:** V2 is a two-frame comparison candidate.
Bader subsequently approved [six walking frames per direction](ASSETS.md#approved-six-frame-walk-revision).
Preserve these sources, exports, preview links, hashes and evidence; a separate
six-frame candidate is still to be produced/reviewed. Existing v2 checks do not
verify the revised contract or establish shared-reference acceptance.

V1's P2 finding was a standing/contact pose alternating with one crossed-leg
passing pose, repeating the same step. Its [original record](WALTER_SAMPLE_REVIEW.md),
assets, hashes, evidence and preview remain intact. V2 replaces both walking
columns with generated open strides and opposite leg/arm phases. Static idle
and metadata remain byte-for-byte v1. No other character or portrait was made.

## View and compare

Use the [existing frontend run instructions](../technical/DEVELOPMENT.md#run-the-frontend-shell).
The ordinary URL retains the two/four-player placeholder fixtures. Each link
below animates in place; keyboard input still produces mock intentions only.
Change `pose=walk` to `pose=idle` for the preserved static idle in each facing.

| Logical facing | V1 history | V2 candidate |
| --- | --- | --- |
| up / upper-right | [V1 walk](http://127.0.0.1:5173/?art=walter-v1&pose=walk&facing=up) | [V2 walk](http://127.0.0.1:5173/?art=walter-v2&pose=walk&facing=up) |
| right / lower-right | [V1 walk](http://127.0.0.1:5173/?art=walter-v1&pose=walk&facing=right) | [V2 walk](http://127.0.0.1:5173/?art=walter-v2&pose=walk&facing=right) |
| down / lower-left | [V1 walk](http://127.0.0.1:5173/?art=walter-v1&pose=walk&facing=down) | [V2 walk](http://127.0.0.1:5173/?art=walter-v2&pose=walk&facing=down) |
| left / upper-left | [V1 walk](http://127.0.0.1:5173/?art=walter-v1&pose=walk&facing=left) | [V2 walk](http://127.0.0.1:5173/?art=walter-v2&pose=walk&facing=left) |

Actual Chrome arena captures, without resampling:

| Available CSS space / stage scale | Two-frame comparison, 120 ms | Both frames side by side |
| --- | --- | --- |
| 1920 × 1080 / 1.5 | [FHD animation](../../assets/source/players/walter-sample-v2/review/comparison-1920.gif) | [FHD frames](../../assets/source/players/walter-sample-v2/review/comparison-1920.png) |
| 1280 × 720 / 1 | [Reference animation](../../assets/source/players/walter-sample-v2/review/comparison-1280.gif) | [Reference frames](../../assets/source/players/walter-sample-v2/review/comparison-1280.png) |
| 1024 × 576 / 0.8 | [Minimum animation](../../assets/source/players/walter-sample-v2/review/comparison-1024.gif) | [Minimum frames](../../assets/source/players/walter-sample-v2/review/comparison-1024.png) |

The captures use the actual arena CSS and bound frames. Native animation was
checked first; its clock was then held while selecting each frame through the
public app action/flush for reproducible screenshots. Offline GIF composition
adds labels only, preserves capture scale and never changes runtime sprite pixels.
The cropped nickname is a crop boundary, not a clipping defect in the arena.
Full [FHD arena](../../assets/source/players/walter-sample-v2/review/1920-v2-arena.png),
[minimum arena](../../assets/source/players/walter-sample-v2/review/1024-v2-arena.png)
and [minimum crowd](../../assets/source/players/walter-sample-v2/review/1024-v2-crowd.png)
captures show the actual layout.

## Visual findings and scope of the fix

All four V2 loops were compared at the three sizes above. Up/left exchange the
low near boot and high far boot, with reversed glove heights. Right/down exchange
the leading leg overlap and near-arm swing across the torso. The wider generated
A phase replaces the earlier narrower moving-pose experiment; neither column
uses the v1 standing pose. The loop now shows alternating strides rather than
standing and repeating one cross-step. This is a visual observation, not a
conclusion from different frame bytes.

Head crowns are registered at the same vertical position within each pair;
horizontal skin/head centers agree within half a design pixel after integer
placement. Frame origins and ground markers do not move during animation. A's
four directions share one uniform reduction. B uses uniform reductions for its
independently generated source resolutions, followed by rigid translation, with
no axis stretching. Boot bounds may differ by one or two pixels around the
between-feet ground anchor and remain inside the frame with transparent margins.

The generated poses still vary in torso contour, glove size and facial shading,
particularly the front facings. The gait is more exaggerated than v1. These are
visible candidate polish findings for independent re-review; this is not a claim
of production-perfect anatomy or finished art. Keep the P2 review handoff open
until a reviewer checks the moving comparisons. If the alternating leg overlap
does not read convincingly to that reviewer, revise the source poses again;
format tests alone must never close the finding.

No new reference, character redesign, movement rules or simulation were adopted.
The original reference's cook outfit, palette direction and top-left lighting
remain the basis. Exact generated outlines remain subject to the shared art gate.

## Sources and export contract

[Source record](../../assets/source/players/walter-sample-v2/SOURCE.md) and
[provenance](../../assets/source/players/walter-sample-v2/provenance.json) retain
eleven built-in image-generation outputs, exact prompts, selected/intermediate/
rejected status, input crop lineage and hashes. Five broad/pair attempts failed
to supply a complete opposing gait; isolated figure edits and two rear-view
corrections supplied the selected phases. Model/version and seed were not
exposed. No manual drawing or mirrored asymmetric poses were used.

Runtime exports: [idle](../../assets/source/players/walter-retired-2026-10-27/review/walter-sample-v2/idle.png),
[walk](../../assets/source/players/walter-retired-2026-10-27/review/walter-sample-v2/walk.png),
[metadata](../../assets/source/players/walter-retired-2026-10-27/review/walter-sample-v2/sprite.json).
Under the contract used for this historical candidate: **48 × 64**, **24/56** anchor, **up/right/down/left**, idle **48 × 256**,
walk **96 × 256**, **120 ms** per walk frame, RGBA/sRGB with genuine transparency.
The common opaque palette comes from v1. [Export settings/bounds/hashes](../../assets/source/players/walter-sample-v2/export-record.json)
and [source/pixel checks](../../assets/source/players/walter-sample-v2/export-checks.json)
record preparation separately from visual acceptance.

The v2 exporter/checker have isolated paths and cannot overwrite v1. The preview
adds only a whitelisted local version value and static CSS asset classes. Rel3c
continues to own keyed entity/label/HUD nodes and numeric frame bindings. The
existing view-owned display clock, its disposal/stale-work guard, mock input
boundary and separate input scheduler are unchanged. No gameplay/network/replay
state, extra display clock or runtime dependency was added.

## Checks and environment

Actual environment: macOS **27.0.1**, build **26A434**, Darwin **27.0.0** arm64;
explicit Node **24.21.0** / npm **11.16.0**. The shell default remains Node 26.
Chrome **155.0.8059.79**, temporary Playwright **1.64.0**, DPR 1/default zoom.
In-app browser discovery returned no available browser; system Chrome was used.
Python **3.13.5** / Pillow **11.3.0** perform offline mechanical exports only.

Commands ran from the repository root with the pinned runtime selected explicitly:

```sh
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH npm run check
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH node --import tsx --test tests/client/art-review.test.ts tests/client/arena.test.ts tests/client/input.test.ts tests/contracts/common.test.ts
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH npm test
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH npm run build
python3 scripts/art/export-walter-v2.py
python3 scripts/art/check-walter-v2.py
python3 scripts/art/prepare-walter-v2-review.py
python3 /private/tmp/check-bombing-bad-docs.py "$PWD"
git diff --check
```

The temporary runtime/browser paths record this machine's actual commands,
not portable setup requirements. Use the root README for normal installation.
Loopback server tests and browser launches required sandbox permission.

| Check | Result |
| --- | --- |
| Type checking / focused tests / full tests / build | Passed; **73 focused**, **96 full** tests |
| Pixel/source checks | RGBA/sRGB, binary alpha, 31 colors, exact sheets/metadata, no clipping, crown registration, original/prompt/output hashes and v1 hash preservation passed |
| Chrome v1/v2 matrix | Dev 5174 + built 4173; both versions, idle/walk, four facings, three required sizes: **96 combinations** |
| Native animation and captures | Both versions/four facings/three sizes: **24 native loops** observed alternating frames; 24 captured pairs, visual comparisons at runtime scales |
| Anchors / reuse / layout | Fixed 48 × 64 body box and 24/56 ground point, correct rows, transparent backing, pixelated sampling, stable sprite/entity/label/card/floor nodes, whole-map/HUD/chat fit, no page/panel overflow |
| Lifecycle | One walk clock, no idle/ordinary clock; disposal clears callbacks/ResizeObservers/public diagnostic resources; captured stale callback is inert |
| V2 keyboard/focus | Trusted priority/aliases/held Space, text-focus fresh-press rules, combat gate, context replacement, five remounts; synthetic fallback/composition/shortcut/blur/hidden events passed actual Rel3c wiring |
| Ordinary regression | Original two/four-player corner/crowd fixtures passed eight-size dev/build matrix and keyboard/focus exercises |
| Firefox | Attempted; executable absent at the Playwright Firefox path. Fresh Firefox remains **unverified** |
| Documentation / whitespace | Local documentation/source links and `git diff --check` checked at handoff |

Temporary browser commands: `node /private/tmp/bombing-bad-heart-browser/art-v2-check.mjs`,
`art-v2-captures.mjs`, `art-v2-input.mjs`, and existing `four-check.mjs` in that
same directory. Browser reports are retained beside the captures. Blur/hidden/IME
simulation is not fresh native OS switching/real IME qualification.

[Saved browser results](../../assets/source/players/walter-sample-v2/review/browser-results.json)
include the matrix and input/regression reports. Copies of the temporary
harnesses are retained in that source review directory for audit; they use the
external temporary Playwright installation and are not application dependencies.

## Remaining handoffs

Qasim/Hussain: independently re-review the four moving gait comparisons and
compare the candidate with actual equipment/hazards and both map settings when
available. Bader still coordinates shared-reference acceptance before producing
the full five-character set. No team message, commit or push was made by this task.

Shared-reference acceptance, other-character production/portraits, mixed-asset
hazard visibility, production label packing, zoom/DPR, fresh Firefox, real session/
rule integration and performance qualification remain open. Section 9's combined
items, section 2's eight integration follow-ups and full A5/M1 are unchanged.
