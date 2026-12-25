# Custom map graphics (PNG)

The game supports replacing every map graphic with a **PNG** file. If a file is missing from disk, the game automatically falls back to the default shape drawn in code.

## Where to put files

Place all files in this directory:

```text
apps/client/public/assets/
├── tiles/
└── markers/
```

After adding or replacing a PNG, refresh the browser (or rerun the build with `npm run build`).

## Recommended dimensions and format

- **Format:** PNG (markers and objects should preferably have a transparent background).
- **Size:** `64×64 px` or `128×128 px` (sharper when zoomed in). A map tile is `64×64` in the game world.
- **Fog of war darkening:** tiles outside the current vision range are darkened automatically by the game engine (`tint`), so you do not need separate dark versions.

## Graphic style

The game's art follows the look of **Heroes of Might and Magic III**: a bright, saturated high-fantasy world rendered in a **32-bit pixel-art** style.

- **Pixel art, not vector:** hard pixel edges, no anti-aliasing or blur, no gradients that the pixel grid cannot show.
- **Full colour with rich shading:** use a broad palette and several shades per material (typically 3–5 steps from shadow to highlight) so forms read clearly. Avoid the limited 8-bit look.
- **Light from the top-left:** highlights on the upper-left edges, shadows on the lower-right. Keep this direction consistent across all assets.
- **Dark outlines:** sprites and objects use a dark, desaturated outline (about `#1d1520`) rather than pure black, so they stand out on any terrain.
- **Ground shadows:** markers that stand on the map get a soft, semi-transparent dark ellipse under their feet.
- **Heraldic colour coding:** blue for the player, red for the opponent, gold for treasure and accents. Neutral creatures and objects use earthy or muted tones.
- **Fantasy subject matter:** knights, castles with pennants, tents and campfires, forests and mountains, creatures, and artefacts in the spirit of Heroes III.
- **Readability at small size:** each marker needs one clear silhouette, since it is viewed at roughly 32–64 px on a phone.

The files currently in the repository (`forest.png`, `obstacle.png`, `unknown.png` and all markers) are placeholder art generated to this style. Replace them with hand-made art whenever it is available; the file names stay the same.

## Terrain tiles (`apps/client/public/assets/tiles/`)

| File               | Shows                                                                      |
| ------------------ | -------------------------------------------------------------------------- |
| `ground.png`       | Plain terrain / grass (variant 1)                                          |
| `ground_1.png`     | Plain terrain / grass with flowers (variant 2)                             |
| `ground_2.png`     | Plain terrain / grass with dirt patches (variant 3)                        |
| `forest.png`       | Forest                                                                     |
| `obstacle.png`     | Lone mountain (no touching mountain neighbours)                            |
| `obstacle_<n>.png` | Connected mountains; one file per shape (see below), e.g. `obstacle_6.png` |
| `unknown.png`      | Unexplored terrain (fog of war; optional — defaults to black)              |

Touching mountains are joined automatically, diagonals included: each mountain tile takes the 8 neighbours into account and picks the file for its shape. The shape number is the sum of the bits of the neighbouring mountains: n=1, ne=2, e=4, se=8, s=16, sw=32, w=64, nw=128. A corner bit is left out when both sides beside it are already set. Shape 0 is `obstacle.png`. The `obstacle_*.png` files are generated placeholders (see `mountainShapes()` in `apps/client/src/features/map/mountain-shape.ts`); replace them with hand-made art that keeps the same edge pattern.

### Tile variants

A terrain type can have several variants: `ground.png`, `ground_1.png`, `ground_2.png`. Each tile picks one variant from its position, so the same tile always shows the same variant and the map does not change between redraws. To add a variant, put the PNG in `tiles/` and add its file name to the terrain's list in `apps/client/src/features/map/map-assets.ts` (`tileFiles`). Variants whose file is missing are skipped.

## Markers and objects (`apps/client/public/assets/markers/`)

| File             | Shows           |
| ---------------- | --------------- |
| `own-hero.png`   | Your hero       |
| `enemy-hero.png` | Opponent's hero |
| `own-town.png`   | Your town       |
| `enemy-town.png` | Opponent's town |
| `gold.png`       | Gold on the map |
| `wood.png`       | Wood on the map |
| `camp.png`       | Camp / lair     |
| `neutral.png`    | Neutral army    |
| `item.png`       | Item / artefact |

## Battle units (`apps/client/public/assets/battle/units/`)

One sprite per unit type and side: `militia`, `archer`, `knight` × `attacker` (blue), `defender` (red). They are `16×20 px` pixel art, drawn at a larger size on the battle board with nearest-neighbour scaling. A unit type without a sprite is drawn as a plain disc.

## What this mechanism does not cover

- **Movement range, paths and the selection frame** — drawn dynamically as vectors by the game engine.
- **Numbers / labels on markers** — dynamic text drawn on top of the image.
- **User interface (HUD, lobby, town window, battles)** — styled with HTML/CSS.
