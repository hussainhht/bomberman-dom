# Walter v3 source record

> **2026-10-30 style supersession:** This is a historical pixel-art source/review
> record. New artwork for every asset must follow the
> [smooth generated chibi style](../../../../docs/art/STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30).
> Preserve original prompts, pixels, hashes and dated results below as
> provenance; their pixel sampling, palette reduction and isometric briefs
> are not current production instructions. Matching smooth exports and
> browser/performance review remain separate work.

Prepared 2026-10-15–16. Owner: Bader. Approved frame-count revision: 2026-10-15.
Candidate only; reference/style and team acceptance remain pending. No other
character, portrait, outfit or gameplay was generated/implemented.

The built-in `image_gen.imagegen` tool produced ten original PNGs. Transparent
background was requested for every call; model/version and seed were not exposed.
No downloaded art pack was used and no CC0 claim is made. Keep the original
outputs and exact prompts with the candidate. [Provenance](provenance.json)
records output IDs, hashes, every input image and prompt, selection history and
preserved v1/v2 hashes. Prompt files equal the actual strings with only their
terminal newline removed. The unchanged common reference remains
`industrial-neopixel-candidate-v1`; the existing Walter v2 figures supplied
character identity and direction references.

Four initial six-pose sheets had insufficient opposite-half motion. Four targeted
edits corrected the second half. Two additional rear-view arm-phase edits were
retained. Runtime selection uses all six figures from each of these outputs:

- [Up](up-cycle-arms.png), [right](right-cycle-corrected.png),
  [down](down-cycle-corrected.png), [left](left-cycle-arms.png).
- Each source is three columns by two rows, read row-major. Every figure is used
  once, with no duplicated old frames, interpolated artwork, manually drawn pose,
  whole-character mirror or hand-painted corrective pixels.
- Initial and intermediate PNGs/prompts remain beside these selected originals.

[Exporter](../../../../scripts/art/export-walter-v3.py) writes only isolated v3
paths. It extracts six separated alpha>=128 connected silhouettes per direction,
uses one shared uniform reduction across all 24 figures, nearest-neighbor
sampling, v1's bounded opaque palette, and rigid crown/horizontal head alignment.
Soft generated edge/glow pixels below the threshold are excluded; no painted
background enters the runtime PNGs. Frame boxes stay fixed at runtime. Changing
limb outlines are not stretched to equal bounds. Static idle is byte-for-byte v1.

[Export record](export-record.json) records every selected source box, common
scale, rigid placement, frame bounds/pixel hashes and output hashes. The
[checker](../../../../scripts/art/check-walter-v3.py) verifies metadata, alpha,
no clipping/bleed margins, distinct cells and source lineage; those checks do
not establish anatomical or cadence acceptance.

[Preview metadata catalog](preview-metadata.json) is generated from the actual
public v1/v2/v3 metadata files. It allows a synchronous supported source import
without importing directly from Vite's public directory. Tests and offline
checks reject any catalog/public-file mismatch. It is local review data, not
an authoritative match schema or a replacement production asset registry.

See the [tracked v3 review](../../../../docs/art/WALTER_V3_REVIEW.md) for preview
links, native-loop/browser evidence, comparisons, gait limits and pending review.
