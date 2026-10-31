# Jesse generated candidate v1

> **2026-10-30 style supersession:** This is a historical pixel-art source/review
> record. New artwork for every asset must follow the
> [smooth generated chibi style](../../../../docs/art/STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30).
> Preserve original prompts, pixels, hashes and dated results below as
> provenance; their pixel sampling, palette reduction and isometric briefs
> are not current production instructions. Matching smooth exports and
> browser/performance review remain separate work.

Created 2026-10-17 with the built-in `image_gen.imagegen` tool, requested real
transparent alpha. Model/version and seed were not exposed. These are generated
character sources, not downloaded/licensed third-party sprite files. No external
asset license or final production acceptance is asserted.

The existing industrial reference was supplied for rendering style, not as an
instruction to put Jesse in Walter's yellow suit. Source reference:
`assets/source/reference/industrial-neopixel-candidate-v1/reference.png`.

| Original | Exact prompt | Reference | Disposition |
| --- | --- | --- | --- |
| atlas-attempt-1.png | prompt.txt | Existing industrial reference | Selected for review/export only: 28 isolated figures; repeated anatomical walk phases remain |
| atlas-attempt-2.png | walk-correction-prompt.txt | atlas-attempt-1.png | Rejected: whole-atlas correction did not reliably reverse the leading leg |
| down-cycle-attempt-1.png | down-cycle-prompt.txt | atlas-attempt-1.png | Rejected: opposing leg phases still insufficient, plus unwanted background haze |

All three originals are retained unchanged. The selected original was generated
at 1660 × 948 despite the requested 1792 × 1024; export locates the actual 28
alpha components rather than assuming the requested grid dimensions were met.

`scripts/art/export-jesse-candidate.py` performs mechanical alpha extraction,
one common nearest-neighbor scale, a shared 40-color palette, registration and
packing. It draws no character artwork, fabricates no poses and mirrors no
directions. `export-record.json` records selected-source/output hashes and every
source box. `provenance.json` records original/prompt/reference hashes.

Review exports are under `public/assets/review/jesse-generated-v1/`: idle
48 × 256, walk 288 × 256, portrait 32 × 32, metadata, and a native-scale
comparison PNG/GIF. The GIF is an offline comparison artifact using 120-ms
frames, not application/replay timing evidence.

**Not accepted production artwork.** Appearance/style review is pending, and
the six source cells per direction do not yet supply a reliable opposing
six-phase walk. Do not mistake different pixels for a correct gait. Current
runtime roster files and all previous Walter artifacts remain unchanged.
