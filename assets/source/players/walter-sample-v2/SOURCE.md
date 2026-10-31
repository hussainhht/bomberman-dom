# Walter candidate v2 source record

> **2026-10-30 style supersession:** This is a historical pixel-art source/review
> record. New artwork for every asset must follow the
> [smooth generated chibi style](../../../../docs/art/STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30).
> Preserve original prompts, pixels, hashes and dated results below as
> provenance; their pixel sampling, palette reduction and isometric briefs
> are not current production instructions. Matching smooth exports and
> browser/performance review remain separate work.

Prepared 2026-10-15 by Bader for focused gait review. Shared reference remains
`industrial-neopixel-candidate-v1`; neither reference nor character is team-accepted.
No other character, portrait or gameplay was produced.

Artwork: built-in `image_gen.imagegen`, transparent output requested on every
call. Model/version and seed were not exposed. There is no downloaded art pack,
external attribution requirement identified, or CC0 claim. Preserve this record,
the exact prompts and original generated PNGs with the candidate.

[Provenance](provenance.json) records all eleven calls, prompt/reference hashes,
original output IDs/hashes, selection history and v1 preservation hashes. Prompt
files equal the actual tool strings with only their terminal newline removed.
Rejected full-sheet/pair attempts and rear-view intermediates are retained.
Some rejected attempts have painted backgrounds despite transparency requests;
none of those backgrounds is exported into the runtime sheets.

Selected phase A: the four open-stride figures in
[attempt 4](attempt-4-reverse.png), source order up/down/right/left. This sheet
was insufficient as a complete reverse cycle, but provides suitable generated
opposite-side poses when paired with the isolated edits. Selected phase B:
[up](up-reverse.png), [right](right-reverse.png), [down](down-reverse.png),
[left](left-reverse.png). These are generated poses, not reflected or manually
drawn limbs. The isolated edit targets are mechanical crops of attempt 1; crop
boxes and input lineage are recorded in provenance.

The [isolated v2 exporter](../../../../scripts/art/export-walter-v2.py) never writes
v1. It extracts alpha>=128 connected silhouettes, uniformly reduces source pixels
with nearest-neighbor sampling, uses v1's opaque palette, and applies rigid
registration. All A figures share one scale; independent B outputs have different
source resolutions. Crown and horizontal head registration reduce whole-body bob;
changing boot outlines remain free to extend below the between-feet 24/56 anchor.
There is no anisotropic stretching, pixel painting, mirroring or fabricated pose.
Static idle and metadata are byte-for-byte v1.

[Export record](export-record.json), [format/source checks](export-checks.json),
and [tracked review evidence](../../../../docs/art/WALTER_V2_REVIEW.md) distinguish
pixel/technical checks from the visual gait judgment and team acceptance.
