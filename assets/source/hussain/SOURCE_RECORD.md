# Hussain environment samples — 2026-10-27

> **2026-10-30 style supersession:** This is a historical pixel-art source/review
> record. New artwork for every asset must follow the
> [smooth generated chibi style](../../../docs/art/STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30).
> Preserve original prompts, pixels, hashes and dated results below as
> provenance; their pixel sampling, palette reduction and isometric briefs
> are not current production instructions. Matching smooth exports and
> browser/performance review remain separate work.

Status: **AI-generated review samples, not accepted production artwork.**
The user authorized provisional scene settings and labelled sample assets on
2026-10-27. Bader has not accepted a shared reference. No character, bomb,
flame, pickup or interface-icon artwork was produced or changed.

Tool: built-in `image_gen.imagegen`. Model version, seed and sampling settings
were not exposed. There is no downloaded third-party asset or stock-art license
claim. These are generated outputs, subject to the team's normal source/art review.
Original PNG bytes are retained here. The former runtime lobby copies were
byte-identical and were removed with the alternate client on 2026-11-30.
No resizing, cropping, alpha repair or recolouring was performed.

| File | Purpose | Actual dimensions/format | Integration and verification |
| --- | --- | --- | --- |
| `map_samples.png` | Six lab/desert floor, fixed-wall and block candidates | 1536 × 1024, RGB8 PNG, opaque | Source contact sheet only; visually inspected generated output; no 64-pixel RGBA exports or arena review |
| `los_pollos_sample.png` | Restaurant/forecourt background | 1672 × 940, RGB8 PNG, opaque | Referenced in lobby as a labelled sample; visual source inspection and PNG header checks; real-browser fit unverified |
| `cooking_rv_sample.png` | Static RV with open door | 1774 × 887, RGBA8 PNG | Referenced in lobby as a labelled sample; decoded alpha spans 0–255; source visually inspected; separate body/door production layers remain missing |

SHA-256 (verified with Python standard-library reading, not image editing):

```text
map_samples.png        d85b10eb297fc1661ff6d21e378bc775cc452a837e8f28298a8dc1d80cea8360
los_pollos_sample.png  f1ec1c083f2fb2503fa6b524049a3a7c800119fb05db191a3afa76fabbbd57b4
cooking_rv_sample.png  0114860d28b225deadff314dfe55c28dc46ba52b9e720fe3a4172e51cefa01d4
```

The attempted Pillow inspection could not run because Pillow is not installed.
PNG headers, hashes and the RV's decoded alpha were instead checked using only
`struct`, `zlib` and `hashlib`. The original generated outputs were also displayed
for visual inspection. Neither operation establishes in-game readability or FPS.

## Map sample prompt (transparent_background: false)

Create a single art-direction SAMPLE contact sheet for a DOM Bomberman game called Bombing Bad. This is a review sheet, not a playable map or final sprite atlas. Six separated environment tile samples in a clean two-row, three-column grid on solid charcoal #1A1D20 background. Top row: super meth lab steel floor 2:1 isometric diamond, lab fixed wall/pillar with footprint in lower half, destructible wooden equipment crate. Bottom row: desert sand floor 2:1 diamond, desert rock wall/pillar, destructible weathered supply crate. No characters, bombs, flames, pickups, icons, UI, letters, numbers or labels. Industrial neo-pixel pixel art, crisp deliberate pixel clusters, restrained 16/32-bit style, 2:1 isometric projection, outlines and top-left lighting, steel #2D3238/#485058, warm desert tan, sparse hazard yellow #F5C400 and subtle cyan #00F0FF details. Clear cell footprint, high hazard visibility. Uniform scale and coherent style across all six samples. Generous spacing; no overlap. Source sample for later team review and pixel-perfect export preparation.

## Lobby sample prompt (transparent_background: false)

Create one SAMPLE environment background for Bombing Bad, an industrial neo-pixel DOM multiplayer game, for team art review. Wide 16:9 landscape composition, 2:1 isometric Los Pollos Hermanos inspired roadside chicken restaurant and large open gathering forecourt. Crisp deliberate pixel clusters, 16/32-bit era game environment, dark outlined forms, top-left light. Restaurant in upper-left background: cream stucco, warm yellow and muted red striped awning, simple entrance, desert shrubs, asphalt parking lot, distant desert mesas. Main lower center and right forecourt remains empty and unobstructed for two to four separately rendered player sprites and a separately rendered RV to the right. No people, no vehicles, no UI, no text, no logos, no signs with lettering, no room codes, no countdown, no baked shadows for characters. Steel #1A1D20 #2D3238 #485058 with warm yellow #F5C400 accents, restrained red, sparse muted cyan lights. Attractive coherent isometric pixel art, no photorealism, no gradients or blur. This is a candidate source image with dimensions still subject to scene review, not an approved final production asset.

## RV sample prompt (transparent_background: true)

One isolated cooking RV vehicle art SAMPLE for a 2:1 isometric neo-pixel DOM game, Bombing Bad, matching warm desert roadside restaurant pixel art. A vintage cream and muted olive motorhome with brown side stripe, two black wheels, small side windows, a clearly visible open side door with dark interior, a few subtle worn panels, restrained cyan highlight, top-left light, crisp pixel clusters, strong dark outlines, 16/32-bit game style. Vehicle faces toward the right, viewed from above at isometric angle, full vehicle including roof and wheels inside frame with generous transparent margins. REAL transparent alpha background, no floor, no ground shadow outside the vehicle, no people, no baked labels, no logos, no text, no UI, no smoke, no photorealism, no blur. This is a static candidate source sample with open side door for later DOM boarding; final runtime box and door/body layering still require team review.

## Remaining production work

Review the shared reference with Bader/Qasim, then prepare six independent
RGBA8 sRGB exports to the boxes/anchors in ASSETS.md. The `sprite.json` files
under each runtime arena folder deliberately use `file: null`, with future
`expectedFile` paths and usable DOM/CSS placeholder classes. No nonexistent
PNG is presented as a shipped asset. Final lobby/RV/door boxes, occlusion,
foreground layering and scene composition still need review. Compare actual
character/hazard samples at FHD/reference/minimum scales in Chrome/Firefox.
