# Los Pollos lobby paintings

Generated 2026-12-23 with the built-in OpenAI ImageGen tool for the user's
restaurant redesign. The brief and screenshot of the previous lobby informed
the layout. Both paintings were generated from text. No TV still, existing
logo file, character sprite or vehicle was composited into either painting.
Use of these generated files is subject to the applicable OpenAI terms.
The existing fictional restaurant name and third-party marks remain subject
to their respective rights. This record grants no separate brand license.

| ImageGen original | Export for the browser | Coverage |
| --- | --- | --- |
| [Dining room](dining-room.png) | [1536 × 1024 WebP](../../../../public/assets/lobby/pollos/dining-room.webp) | 15 × 10 tiles |
| [Forecourt](forecourt.png) | [887 × 1774 WebP](../../../../public/assets/lobby/pollos/forecourt.webp) | 5 × 10 tiles |

The WebP export keeps the original image dimensions. For each file, substitute
the base name for NAME and run from the project root.

```sh
ffmpeg -v error -n -i assets/source/environments/pollos-restaurant/NAME.png -c:v libwebp -quality 92 -compression_level 6 public/assets/lobby/pollos/NAME.webp
```

The separate animated RV layers still come from the [existing lobby pack](../../../../public/assets/Bombing_Bad_Lobby_Asset_Pack/public/assets/lobby/manifest.json).
See the [layout and collision record](../../../../docs/technical/RESTAURANT_LOBBY.md).

## Dining room prompt

```text
Create a premium finished 2D game environment background, landscape 3:2 aspect ratio, meticulously painted and inked. A cheerful Albuquerque fried chicken restaurant named "LOS POLLOS HERMANOS" in a sunlit New Mexico strip mall. Strict high overhead top-down RPG floor plan, straight on grid aligned orthographic, north at top, no tilted diagonals, NO isometric, no vanishing point. Entire canvas is ONE rectangular indoor room, from edge to edge, no border or outdoors, no roof. It will be a playable walkable game board. NO humans, NO characters, no interface. Smooth high definition illustrated chibi adventure game art, clean precise dark outlines, warmly lit with lovely dimension like a hand painted animation background, appealing chunky detailed objects, vibrant saturated colors, no pixels.
EXACT floor plan: back wall runs horizontally across the very top edge; left half of this wall has big golden sunlit blue glass windows with vivid red and yellow horizontal stripes, glimpses of southwestern mesas and sky, a couple of teal pendant lamps. Upper RIGHT corner has a single beautiful long horizontal fast food ordering counter filling the rightmost 43 percent of the width and TOP 30 percent of canvas only, ending in a straight line at 30% down. Glossy cherry red counter fascia with golden yellow horizontal bands and turquoise blue diamond tile trim, two little registers, stacked drink cups, warming case full of golden chicken, stainless kitchen, soda fountain, illuminated picture menus with tiny food illustrations. A prominent, readable vintage "LOS POLLOS HERMANOS" marquee in bold red letters on golden yellow behind counter with a simple original rooster head emblem. No other readable text.
On LEFT side only, exactly FOUR separate cozy booth dining sets arranged in a neat 2 by 2 grid. Their centers are at 14% and 36% across the image, and 30% and 72% down. Each booth set has two facing rich red padded vinyl benches on left and right of a pale butter-yellow table, seen from above. Each set fits within 17% width by 21% height. Tiny tabletop details, different on each: white napkin dispensers, ketchup and mustard, tray with fried chicken and soda. A few lush leafy potted yuccas tucked against walls. A wide clear horizontal walking aisle separates the two rows of booths.
THE ENTIRE CENTER AND LOWER RIGHT MUST STAY EMPTY warm light cream tiled floor for player movement, over half the image. Subdued terracotta grout, tiny occasional turquoise diamond inlays, a subtle terracotta and teal decorative tile border at the perimeter. Gentle diagonal window light across the left side floor. The right wall has a wide OPEN exit midway down (50-70% height) flush with right edge with a red doormat. No door at bottom. No foreground wall obscuring the floor. Keep furniture aligned and consistent size, perfectly horizontal and vertical. No labels, no grid overlay, no watermark, no people. Fill frame completely.
```

## Forecourt prompt

```text
Create a 1:2 very tall portrait aspect ratio 2D game environment asset, an empty narrow strip of the parking lot immediately to the right of a colorful Albuquerque fried-chicken restaurant, sunlit New Mexico. A seamless edge-to-edge playable surface viewed from directly overhead looking straight DOWN, top-down RPG grid map with absolutely no perspective or tilt. Full bleed. No horizon, no sky, no architecture, no buildings, NO vehicles, NO people, no text, no letters, no UI. Meticulous smooth premium hand-painted animation cel style with rich vivid colors, clean precise dark outlines and warm sunlit highlights. Crisp and detailed but not noisy, NOT pixel art.
Exact plan from top to bottom: entire top 18 percent is a beautifully landscaped narrow strip of terracotta desert gravel with small warm sandstone rocks, sage-green prickly pear cactus with tiny red flowers, teal spiky agave, tufts of golden grass, and a horizontal cream concrete curb painted with a red stripe along its lower edge. The middle 62 percent is a FLAT WIDE empty horizontal expanse of muted deep warm charcoal asphalt, subtle painted texture, one or two small cracks, open all the way to BOTH side edges. One weathered thin horizontal pale yellow parking stripe across the upper part and one across the lower part; absolutely NO vertical parking stripes. Keep all the pavement between 23% and 55% height EMPTY for a large vehicle sprite that will be placed there later. Below this, at about 65% height, a neat short row of six faded ivory zebra crossing stripes side by side, like a pedestrian crossing going left-to-right (each stripe vertical, all in a horizontal row) across the road from the left edge to the middle. The bottom 20 percent has another horizontal curb and sunny desert garden strip of orange sand, small red rocks, clusters of green cacti, flowering prickly pears, agaves, a small classic red fire hydrant at lower right, charming little details, warm afternoon shadows towards bottom right. Perfectly level horizontal edges, parallel, directly overhead game map, no cutaway. Asphalt stretches edge to edge left and right. No vignetting.
```
