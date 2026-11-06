# Character asset rebuild — first review candidate

> Historical pixel-art candidate — superseded for new production by Bader's
> [2026-10-30 smooth all-asset direction](STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30).
> Keep these original sources, exports, prompts and dated checks as provenance.
> New Jesse and other roster art must match the generated chibi style basis,
> with smooth contour alpha and cardinal top-down facings.

Prepared 2026-10-17. Owner: Bader. Reviewers: Bader, Qasim and Hussain.
**Status: candidate only; roster rebuild incomplete.**

The current Jesse/Hank/Gus/Mike runtime sprites were made by
`scripts/art/build-roster-sprites.py` with procedural rectangles, not AI-generated
character artwork. That script's claim of an agreed Mike jacket is unsupported:
Bader explicitly selected Mike's familiar yellow button-front shirt on
2026-10-17. The existing runtime sheets are preserved for comparison.

Jesse is the first replacement sample, with source/prompt/provenance in
[the source record](../../assets/source/players/jesse-generated-v1/SOURCE.md).
Generated using built-in `image_gen.imagegen`, with the existing industrial
Walter reference as a style reference. The source has red hoodie, charcoal
beanie and blue jeans, four diagonal facings, four static idle figures and
24 walk figures. Mechanical exports conform to the approved boxes/metadata.

**Known rejection:** The generated six walk cells repeatedly use similar leading
leg positions. Two correction attempts did not resolve the opposing phases.
They remain archived, unselected. This sample must not be called a finished
six-phase walk or approved roster style.

With `npm run dev`, open
**http://127.0.0.1:5173/?art=jesse-v1&pose=walk&facing=down**.
Use `facing=up|right|down|left` or `pose=idle` to inspect the other cases. It
reuses the existing Rel3c arena fixture and animation lifecycle. Only Jesse
uses the candidate in this opt-in preview; normal live/replay roster paths
remain unchanged. Compare the
[native-size animated sample](../../public/assets/review/jesse-generated-v1/comparison.gif)
and [still comparison](../../public/assets/review/jesse-generated-v1/comparison.png).

Checks run on Node 26.3.0, not qualification of the selected Node 24 runtime:

- Export: 28 complete source components, shared source scale, no clipped source
  pixels, 48 × 64 frame boxes, 24/56 metadata anchor, RGBA/sRGB, four rows,
  six walk columns, 120-ms timing. Source/output hashes are retained.
- `npm run check`, 20 focused art-review/roster tests, and `npm run build` pass.
- Browser discovery returned no available browsers. Actual arena screenshot,
  native motion, hazard readability, Chrome/Firefox and performance checks were
  not performed. A passing build/test does not establish visual acceptance.

The [approved sample gate](ASSETS.md#approved-shared-art-sourcing-and-sample-review)
requires review before full production. The former pixel-cluster style question
is superseded by the smooth all-asset decision. Prepare a new matching smooth
Jesse source with reliable opposite walking phases and review it with the other
asset groups; this older candidate is not the production reference. Mike uses the
yellow button-front shirt; Walter, Hank and Gus keep their existing confirmed
appearance descriptions. No outfit/character ability changes follow from art.
