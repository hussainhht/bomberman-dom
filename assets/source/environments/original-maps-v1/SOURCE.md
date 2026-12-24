# Original maps v1 — 2026-12-24

Three maps drawn from scratch as vector code by Claude Opus 5.6. No image generator,
reference picture, stock art or existing map art was used. They borrow only the crime
theme of the game: the names, objects, banknote and train are invented.

| Map | Source | Idea |
| --- | --- | --- |
| Midnight Freight (`night_freight`) | [night-freight.mjs](night-freight.mjs) | A rail yard at night. The tanker train circles the yard through four tunnels |
| The Money Stash (`cash_storage`) | [cash-storage.mjs](cash-storage.mjs) | A storage unit with a floor of banded cash and numbered orange doors |
| The Laundry (`laundry`) | [laundry.mjs](laundry.mjs) | A clean wash house with yellow suits on a moving rail and steam from the pipes |

[lib.mjs](lib.mjs) holds the shared shapes. One grid cell is 100 units.

## Export

```sh
BROWSER_AUTOMATION_MODULE=<playwright module> node scripts/art/export-original-maps.mjs
```

It writes 14 PNGs per map to `public/assets/arena/<map>/`: three walls, three blocks and
the border texture at 256 × 256, the floor at 512 × 512 for two cells, four frames at 88
pixels per cell, the moving strip, and the vote card at 840 × 480. Movement lives in
`src/client/arena/original-maps.css`.
