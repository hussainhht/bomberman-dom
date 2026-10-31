# Walter v4 source record

> **2026-10-30 style supersession:** This is a historical pixel-art source/review
> record. New artwork for every asset must follow the
> [smooth generated chibi style](../../../../docs/art/STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30).
> Preserve original prompts, pixels, hashes and dated results below as
> provenance; their pixel sampling, palette reduction and isometric briefs
> are not current production instructions. Matching smooth exports and
> browser/performance review remain separate work.

Prepared 2026-10-16. Owner: Bader; reviewers: Qasim/Hussain and bounded independent
re-review. Candidate only. The shared reference remains
`industrial-neopixel-candidate-v1`, without team acceptance. No other character,
portrait, style reference, font, hazard, gameplay or timing was produced/changed.

[Exact provenance](provenance.json) records five built-in `image_gen.imagegen`
calls, ordered input paths/hashes, exact prompts, output IDs/hashes and selection.
All requested true transparency. Model/version and seed were not exposed. Original
PNGs remain unmodified; no downloaded asset pack or CC0 claim. Prompt text equals
the call string excluding its terminal newline. References were inspected before
editing. [Reference preparation](../../../../scripts/art/prepare-walter-v4-references.py)
extracts v3 alpha>=128 main silhouettes without resizing; context boards add
labels/backing only. Source/edit references are not runtime PNGs.

| Logical direction, 1-based frame | Chosen source | Finding addressed / limit |
| --- | --- | --- |
| Up 4 | [Attempt 1](up-frame4-attempt1.png), [prompt](up-frame4-prompt.txt) | Lower viewer-left rear glove from shoulder toward hip; retain opposing contact. Neighbors 3/5/6 retained. Whole generated figure still needs anatomy review. |
| Right 4 | [Attempt 2](right-frame4-attempt2.png), [prompt](right-frame4-attempt2-prompt.txt) | Explicit same-direction frame-3 head reference, compact chest. Glasses/head/chest continuity is still imperfect after reduction; not a resolved anatomical pass. |
| Down 4 | [Attempt 1](down-frame4-attempt1.png), [prompt](down-frame4-prompt.txt) | Lower crossing glove and expose zipper/chest. The generated upper body still differs from neighbors; not production accepted. |

[Right attempt 1](right-frame4-attempt1.png) and its
[prompt](right-frame4-prompt.txt) remain unselected: glasses/face contour looked
inconsistent after reduction. Attempt 2 is a review choice, not a claim of perfect
identity preservation. The tool regenerated the single figure, so unchanged
features within a replacement cell are **not** claimed byte-for-byte identical.

After the initial three-cell export, native-running 0.8× corner/crowd captures
still showed down 6's folded knee immediately before the wide frame-1 contact.
This evidence justified one conditional extra source attempt:
[down 6](down-frame6-attempt1.png), [prompt](down-frame6-prompt.txt),
[5/6/1 reference board](down-frame6-context.png). It was rejected: near-contact
extension replaces late passing, and head/upper-body proportions drift. Down 6
remains byte-for-byte v3. No down-3 or up-5 edit was made; further expansion is
not justified by this attempt. Keep the wrap/support-foot finding unresolved.

[Isolated exporter](../../../../scripts/art/export-walter-v4.py) copies v3's
walk, then replaces only up/right/down frame 4. **21 of 24 cell RGBA buffers are
copied byte-for-byte:** every left cell; up/right/down 1,2,3,5,6. Static idle and
`sprite.json` are byte-for-byte v3 (idle also equals v1/v2). Earlier artifacts,
source records, URLs, scripts and v3 catalog remain unchanged, checked against
[410-file preservation baseline](preservation-baseline.json).

Generated single poses have different native resolutions. Preparation thresholds
alpha at 128, uniformly normalizes each figure to its v3 target source height,
then applies the frozen v3 common reduction factor, nearest-neighbor sampling,
v1's palette and rigid head/crown registration. This changes neither aspect ratio
nor runtime box/anchor; it does not equalize boot bounds. No manual drawing,
mirroring, fabricated in-between or whole-sheet regeneration. [Export record](export-record.json)
records each normalization, source alpha box, placement, source/output/cell hashes
and exact reused/changed cells. [Checker](../../../../scripts/art/check-walter-v4.py)
checks lineage/alpha/boxes/palette/catalog/legacy preservation, not visual quality.

The separate [v4 preview catalog](preview-metadata.json) extends the actual public
v1/v2/v3 metadata with v4. The old catalog is preserved. All four public files
must match this catalog. Metadata keeps four logical rows up/right/down/left,
48×64 cells, 24/56 anchor, 288×256 six-column walk, 48×256 static idle, 120 ms
frames / 720 ms loop. No renderer order, scaling or clock change hides source
inconsistency. See [review brief](../../../../docs/art/WALTER_V4_REVIEW.md) for
new component checks, native-motion comparisons, residual findings and handoff.
