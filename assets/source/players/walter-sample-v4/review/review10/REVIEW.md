# Read-only Walter v3 review — 2026-10-16

Verdict: no blocking/actionable code or export defect found in the inspected preview. V3 is useful for team sample review, but another bounded source-pose refinement is necessary before full-roster production. This is not shared-reference or team art acceptance.

## Material art feedback (1-based frames)

1. **P2 — up, frame 4 → 5 (also inspect 3 → 4 and 5 → 6).** At 1920×1080 / 1.5 and 1280×720 / 1 the rear glove rises to the shoulder and then drops while the other glove rises, producing an arm flick. It remains discernible, less strongly, at 1024×576 / 0.8. The selected `up-cycle-arms.png` already contains this arrangement in its bottom-left figure. Uniform reduction/crown registration preserve it; row mapping and column sequence are correct. Correct frame 4's arm phase/height first, preserving its opposing leg contact and the suitable head/torso and other poses. Recheck its two neighboring transitions before changing frame 5.

2. **P2 — right, 3 → 4 → 5; down, opposite contact frame 4.** At 1.5 and 1, right frame 4 changes the apparent face angle/head contour and opens the chest abruptly; down frame 4 changes the chest/hood/arm silhouette. This reads as a brief body pop beyond ordinary arm movement, especially in repeated loops. The variation is present in the selected source figures; a common scale and nearly fixed crown/head position do not remove changing anatomy. Refine those contact figures against their same-direction head/chest references. Preserve their leg phase rather than replacing the whole direction. At 0.8 the face difference is harder to resolve; the silhouette change remains visible.

3. **P3 — down/right passing phases 2–3 and 5–6, and 6 → 1 / 3 → 4.** At 0.8, particularly crowd placement, successive narrow poses have weakly distinguished support legs, followed by a sudden wide contact. At 1 and 1.5 the differing knee/boot shapes are clearer, but the narrow-to-open transition still feels stepped. V3 improves continuity over v1's standing/pass pair and v2's extreme-to-extreme switch, without yet establishing a convincing planted walk. No missing/reordered browser frame was found. Start with the two P2 corrections, then reassess this issue; if it remains material, revise only the weakest outgoing passing pose, initially down frame 6 (and frame 3 if its opposite transition still needs it), to clarify leg overlap/extension. Do not replace every passing pose merely because minimum-scale details merge.

Evidence: `motion/live-poses-{1920,1280,1024}.png` contains actual-size crops from fresh, native-running Chrome captures, with no frame actions or paused display clock. `motion/native-{width}-{direction}.gif` uses a complete captured cycle and measured capture intervals; these are temporal review artifacts, not new runtime artwork. `motion/sequences-reviewed.json` contains the accepted native capture sequences. `comparison-1280.png` compares all three candidates from fresh browser captures; the matrix captured all versions/directions/scales/scenes. Existing repository review contact sheets provide the same pose references.

Boot silhouette bounds vary by 1–3 design pixels while the approved 24/56 frame ground point stays fixed. Swinging feet and an anchor between feet need not have identical silhouette bottoms. I do not classify those bounds alone as an export failure. Crown locking is a registration tradeoff: evaluate actual support-foot motion with movement integration before prescribing a new offset policy. The 120-ms duration / 720-ms loop is unchanged. No timing adjustment is proposed by this review.

## Technical inspection and newly run checks

Source inspected: current uncommitted `feat/arena-display` workspace served by the existing Vite process on 127.0.0.1:5173, not the old isolated 2e92372 worktree. Earlier v1/v2 preview plumbing and art/source records remain separate from v3's new sources/exporter/catalog/six-column behavior. Existing .gitignore and CONVENTIONS edits and other prior work were preserved.

- PNGs/metadata: 288×256 walk, 48×256 static idle, 48×64 cells, anchor 24/56, up/right/down/left rows, RGBA/sRGB, genuine binary alpha, margins/no clipping, bounded palette, distinct cells, recorded provenance and sources. Disposable exporter/checker round trip reproduced all six output/record/catalog/check artifacts byte-for-byte. The check validates 111 legacy hashes; the earlier 129-file preservation baseline also matches. All 294 review-manifest hashes match.
- Metadata/catalog equality has focused-test and offline-check coverage against actual public metadata. Legacy two-column selection, all six boundaries, wrap, finite/invalid elapsed handling, delayed direct selection, and atomic invalid action rejection passed. No metadata drift exists in this candidate.
- Public Rel3c entry, declarations and guide checked. Keyed/bound DOM, synchronous actions and scope cleanup conform. Walk clock remains presentation-only and view-owned. Supplied-clock tests passed in Chrome and Firefox: one pending callback, no redundant/catch-up commits, inert stale callback, disposed resources empty, no art clock for idle/ordinary fixtures.
- Native browser matrix: **72 cases per browser** = three versions × four facings × three sizes × corners/crowd. All columns and wrap observed. Firefox additionally checked exact content sizes, whole-stage fit, 143 tiles, four cards, sheet size, retained sprite/entity/label nodes, no page overflow and no canvas. Chrome reused the audit harness with outputs redirected to /private/tmp; its 240 reproducible frame captures follow native-loop checks and do not alone establish gait quality.
- Actual Rel3c input wiring: Chrome's full candidate input/sample/disposal harness passed, including five remounts; Firefox trusted direction priority/release fallback, arena-to-text reset, fresh press after refocus, Space repeat/no periodic bomb, and text-focus Space suppression passed. OS focus/hidden-tab/IME are not newly qualified by these Firefox headless checks.

New commands/results, pinned Node 24.21.0 / npm 11.16.0:

```
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH npm run check
# PASS
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH node --import tsx --test tests/client/art-review.test.ts tests/client/arena.test.ts tests/client/input.test.ts tests/contracts/common.test.ts
# 78/78 PASS
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH npm test
# 101/101 PASS
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH npm run build -- --outDir /private/tmp/walter-review10/build
# PASS; no repository build output written
python3 /private/tmp/walter-review10/export-copy/scripts/art/export-walter-v3.py
python3 /private/tmp/walter-review10/export-copy/scripts/art/check-walter-v3.py
# PASS in disposable copy only
python3 /private/tmp/check-bombing-bad-docs.py "$PWD"
# 826 local links/anchors PASS
git diff --check
# PASS
```

Browser commands/harnesses and logs are retained in this temporary evidence directory: art-v3-captures.mjs, art-v3-clock.mjs, art-v3-input.mjs, native-motion.mjs/native-motion-min.mjs and firefox-review.py/firefox-extra.py. The initial premature Firefox focus probe and minimum crop taken before crowd layout settled were discarded and corrected reruns passed. Harness errors are not reported as application defects. A copied Chrome helper still prints its missing Playwright Firefox path; that is superseded for the reviewed checks by the independently launched system Firefox.

Environment: macOS 27.0.1 build 26A434, Darwin 27.0.0 arm64; Chrome 155.0.8059.79 via temporary Playwright 1.64.0; system Firefox 158.0 build 20261007201254 via geckodriver 0.37.1. Both fresh browser sessions were headless, DPR 1/default zoom. Firefox is available and this candidate now has fresh component checks; the older placeholder pass is not used as v3 evidence. These are not performance or headed-browser qualification. Firefox emitted environment/browser diagnostics; the review makes no claim of a clean Firefox OS/browser diagnostic log.

## Smallest next step and limits

Refine up frame 4 and the right/down contact frame 4 only; preserve suitable poses, all v1/v2 data, anchors, palette and 120-ms timing. Re-export to a separately versioned candidate. Repeat affected transitions in motion at 1.5/1/0.8, including crowd and wrap. Only then decide whether one or two passing poses need work. Obtain Bader/team sample review before other characters.

Still open: shared reference, mixed map/hazard/equipment review, portraits, other characters, production label packing, zoom/DPR, headed OS focus/IME, real movement/boarding/live/replay integration, and R14 performance. No fresh built-output browser matrix was run in this review; the fresh build passed and browser checks used current development source. No checklist or reviewed file changed. Verified 477 file hashes and complete Git status unchanged; task-owned browsers/driver closed, existing server on 5173 preserved.
