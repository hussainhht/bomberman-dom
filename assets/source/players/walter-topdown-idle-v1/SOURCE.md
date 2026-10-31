# Walter cartoon — four cardinal idle samples

Generated 2026-10-29 at Bader's request, after committing the smooth/top-down
documentation and earlier Walter references as `1186a54`.
Owner: Bader. Reviewers: Qasim and Hussain.

**Review update — 2026-10-29:** Bader rejected the left/right proportions as weird.
Those side silhouettes had been over-broadened to force approximately 2:1 bounds.
Use the [v2 corrected profile pair](../walter-topdown-idle-v2/SOURCE.md) for the
next review; up/down remain unchanged. The original table and measurements below
record this historical v1 set, not current side-profile selection.

Status: generated review candidates, not accepted runtime assets or an approved
shared camera/reference. These are new samples, not recovery of the older missing
`walter-turnaround-v1/turnaround.png`.

| Direction | Selected original PNG | Image dimensions | Visible silhouette W × H | Height:width | Exact initial prompt |
| --- | --- | --- | --- | --- | --- |
| Left / west | [left.png](left.png) | 891 × 1765 | 787 × 1644 | 2.089:1 | [Left prompt](left-prompt.txt) |
| Right / east | [right.png](right.png) | 1024 × 1536 | 708 × 1442 | 2.037:1 | [Right prompt](right-prompt.txt) |
| Up / north | [up.png](up.png) | 887 × 1774 | 823 × 1563 | 1.899:1 | [Up prompt](up-prompt.txt) |
| Down / south | [down.png](down.png) | 887 × 1774 | 820 × 1567 | 1.911:1 | [Down prompt](down-prompt.txt) |

## Generation and provenance

Tool: built-in `image_gen.imagegen`, `transparent_background: true` for every
call. Model/version/seed are not exposed. No external image service, downloaded
asset or manually drawn replacement was used. Each selected output was copied
unchanged; no raster resizing, mirroring, cropping or alpha processing performed.

The down-facing sample used the
[cartoon southeast v3](../walter-cartoon-se-idle-v3/walter-se-idle.png) as the
identity/outfit/style reference. The first left/right/up samples referenced
`down.png` for the same character design. Left/right needed two further proportion
edits because their first visible side silhouettes were about 3.1:1:

- Left: [proportion pass 1](left-proportion-pass-1-prompt.txt), then
  [selected proportion pass 2](left-proportion-pass-2-prompt.txt).
- Right: [proportion pass 1](right-proportion-pass-1-prompt.txt), then
  [selected proportion pass 2](right-proportion-pass-2-prompt.txt).

Each proportion pass used the preceding generated image for that direction as
its edit target. Original outputs remain under
`/Users/baderal3foo/.codex/generated_images/01a1893d-75d8-7801-a809-636134b9aaf1/`:

| Direction | Generation order of original output filenames; last is selected |
| --- | --- |
| Down | `exec-9ad9f49f-3b7c-4e5e-9e2a-29069ae982ba.png` |
| Left | `exec-6d4b00f3-3e8a-4296-8a5c-b41a1acef445.png` → `exec-caccbbb9-05b3-43e1-a6f1-a2fceae91e06.png` → `exec-32ca30e6-f491-4534-b0ce-eaff9708254b.png` |
| Right | `exec-918f0500-a70b-4308-8d4f-4dda72de8260.png` → `exec-db979f21-de12-4494-bfe6-f67d8e3a217b.png` → `exec-58faf142-9826-41a6-9b8e-a5931028378f.png` |
| Up | `exec-37a94d0d-d3da-41c3-9438-880970833689.png` |

## Checks and remaining review

Visual inspection: down shows the face/front zipper, up shows the bald rear head
and lowered hood/back, and left/right show opposing side profiles with noses and
boots oriented to their named screen edges. All retain the yellow cooking suit,
dark gloves/boots and smooth cartoon styling. Side views were generated separately;
neither is a programmatic mirror of the other.

[checks.json](checks.json) records dimensions, RGBA mode, alpha ranges, visible
bounds and SHA-256 hashes from read-only Pillow inspection. All four have alpha
transparency and visible margin. Bounds use alpha > 8 to exclude faint edge
pixels. Ratios are approximately 2:1, not mathematically exact. Right's maximum
alpha is 254; it also has nonzero RGB under fully transparent pixels and faint
edge pixels. Inspect compositing on light/dark arena surfaces before export.

These full-body samples propose a slightly elevated, axis-aligned top-down-game
character presentation. Bader still needs to review the viewing angle against an
actual top-down arena; the generation request does not settle the Open shared
reference. Cross-facing head/body volume, left/right proportions, consistent
upper-left lighting (especially the left scalp highlight), rear boot/heel
readability and small-size readability also need sample review. Source image
sizes/baselines differ; common runtime boxes/anchors and metadata have not been
prepared. No animation, browser integration or performance qualification is
claimed. Existing character frame/timing contracts and game collision rules stay
selected pending the separate reviewed export migration.
