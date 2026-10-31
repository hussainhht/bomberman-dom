# Walter smooth chibi idle recreation v3 — 2026-10-30

> **Superseded static export:** Bader subsequently requested breathing and
> blinking. The [current animated v4 idle](../../../../docs/art/WALTER_IDLE_ANIMATION.md) replaces
> this static runtime sheet; the prior 4× sheet, metadata and record are archived
> in `assets/source/players/walter-chibi-idle-v3/runtime-export-4x-static/`.
> The generation/preparation evidence below remains historical.

Owner: Bader. Reviewers: Qasim and Hussain. Bader requested recreation after
confirming the smooth look for every asset. This is a new four-direction source
set, generated from the selected chibi v1 up/down and v2 profile references.
It retains the approved **one static idle pose per facing**; no breathing/bobbing
sequence or new animation timing was selected.

## Generation and selection

Tool: built-in `image_gen.imagegen`, `transparent_background: true` for both
calls. Model/version/seed were not exposed. No downloaded art was used.
The original tool PNG bytes are copied unchanged into this directory.

- [Initial prompt](prompt.txt): generate a coherent smooth 2 × 2 cardinal atlas
  using the four existing chibi references. [First result](atlas-attempt-1.png)
  has front/back silhouettes about 1.79 height:width, broader than the target.
- [Refinement prompt](refinement-prompt.txt): edit that atlas to narrow the
  front/back torso/arm spread naturally while preserving the existing smooth
  style, standing height and profile proportions. [Selected atlas](atlas.png)
  is the refined output. This is a generative correction, not a measured exact
  10% edit or pixel-identical preservation of the other figures.

Both atlases are **1086 × 1448 RGBA PNGs**, with alpha 0–255. The four whole-body
figures occupy equal 543 × 724 regions, ordered up/right across the top and
down/left across the bottom. Selected visible H:W ratios at alpha > 8 are
2.091:1 up, 2.203:1 right, 2.100:1 down and 2.107:1 left. They approximate the
1:2 width:height target; no exact ratio is claimed or forced by raster stretching.

Read-only inspection confirms bald chibi heads, dark glasses/goatees on the
front/profiles, yellow hood-down suits, dark gloves/boots, visible crowns/boot
tops, four cardinal views, smooth antialiased dark contours and broad cel shading.
The back has a rear scalp/hood without a face or front zipper. Exact camera,
small-size consistency and mixed-asset acceptance still require browser review.

Original tool outputs remain in
`/Users/baderal3foo/.codex/generated_images/01a18c32-0d08-74e0-b0b6-782d031223c7/`:

| Result | Original filename | Workspace copy |
| --- | --- | --- |
| Initial, broader front/back | `exec-d29e3457-3323-40a2-8df8-74f23f3c75a2.png` | atlas-attempt-1.png |
| Selected refinement | `exec-f9f095e7-4c9c-4c31-98c4-f0f65ea185b9.png` | atlas.png |

[provenance.json](provenance.json) records tool/settings, reference hashes,
prompt hashes and generated-source hashes. [export-record.json](export-record.json)
records source quadrant coordinates, alpha bounds, uniform scale, boot registration,
output SHA-256 and frame pixel hashes. [preview-metadata.json](preview-metadata.json)
mirrors the served metadata for the synchronous Rel3c preview.

## Runtime preparation and review

[Exporter](../../../../scripts/art/export-walter-chibi-idle.py) mechanically
crops the four source quadrants and prepares 192 × 256 raster cells for the
retained 48 × 64 CSS frames (`sourcePixelRatio: 4`). It uses one shared scale
directly from the original atlas, source-only alpha ≤ 8 cleanup and Lanczos
filtering with full resampled alpha preserved. Boot baselines end at raster
y = 224 (CSS y = 56), with boot centers at raster x = 96 within half-raster-pixel
rounding. It preserves remaining smooth alpha and colors without palette
quantization, mirroring or fabricated pose pixels. Output is one-column,
four-row 192 × 1024 RGBA/sRGB PNG at `public/assets/players/walter_white/idle.png`.
The original 1× v3 export lost detail and was reported pixelated by Bader. That
export, metadata and record are preserved in [runtime-export-1x](runtime-export-1x/idle.png).
Stage/sprite/portrait/lobby CSS now uses smooth sampling; CSS dimensions and
anchors are retained, with no enlargement of the old low-resolution PNG.

The earlier composed idle export is preserved in
[v2 runtime-export](../walter-chibi-topdown-v2/runtime-export/idle.png), along
with its [metadata](../walter-chibi-topdown-v2/runtime-export/sprite.json) and
unchanged [original export record](../walter-chibi-topdown-v2/export-record.json).
Its recorded public output hashes describe that superseded version.

See [current integration/check evidence](../../../../docs/art/WALTER_CHIBI_IDLE.md).
The v3 URL selects this recreation; the earlier `walter-chibi-v2` URL remains a
compatibility alias for current v3 artwork. Source/output, type/build and focused
test checks pass. No connected browser was available; rendered jitter, Chrome/
Firefox, frame-drop and mixed-asset qualification remain pending. Walking and
portrait production remain separate work.
