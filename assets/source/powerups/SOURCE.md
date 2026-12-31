# Power-up artwork v2 — 2026-12-25

Original smooth vector-coded pickup icons replacing the earlier pixel-art sprites,
authored to match the game's Breaking Bad theme and smooth cel-shaded outline direction
in [STYLE_GUIDE.md](../../../docs/art/STYLE_GUIDE.md) while signaling each item's gameplay
effect before pickup.

| File | Theme & Visual Cue | Effect |
| --- | --- | --- |
| `fulminated_mercury.png` | Bombing Bad bomb + sparkling Fulminated Mercury crystal + gold `+1` badge | `+1` bomb capacity (default skin) |
| `bomb_capacity.png` | Bombing Bad bomb + Blue Sky crystal + gold `+1` badge | `+1` bomb capacity (`skin-meth`) |
| `flame_range.png` | 4-way expanding blast rays + Chili P pepper in flames + orange `+1` badge | `+1` flame range |
| `speed.png` | Blue Sky meth crystal cluster + cyan speed streaks + golden `>>` chevrons | `+15%` movement speed |
| `poison.png` | Bubbling toxic green round-bottom chemistry flask + skull + red downward arrow | Poison trap (`-20%` speed, `-1` range for 4 s) |

No image generator, third-party sprite, or copyrighted frame was used.

## Export

```sh
BROWSER_AUTOMATION_MODULE=<playwright module> node scripts/art/export-powerups.mjs
```

Exports five `192 × 240` RGBA PNGs (6× density over the `32 × 40` CSS pickup box) to
`public/assets/powerups/`.
