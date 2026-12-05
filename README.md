# Wishsmith Pantry (`WishsmithAI/wishsmith-pantry` `v1.3.0`)

**523 Verified, Grounded, Zero-Draco CC0-1.0 & MIT PBR 3D `.glb` Assets + 4-Tool Stdio MCP Server** for Godot 4.4+, Three.js, WebGL2, and AI Game-Making Agents.

**Browse All 523 Assets Online (GitHub Pages):** https://wishsmithai.github.io/wishsmith-pantry/

## Highlights (`v1.3.0`)
- **523 / 523 Verified CC0-1.0 & MIT `.glb` Models** (`PANTRY_CHECK ok assets=523 total_tris=501698`, `0` findings):
  - **Wishsmith Colab GPU 3D Forge — MIT PBR Living Animals & Hero Props (20):** `animal_koala`, `animal_rain_frog`, `animal_capybara`, `animal_axolotl`, `animal_red_panda`, `animal_owl`, `animal_penguin`, `animal_spider`, `animal_earthworm`, `animal_bee`, `animal_octopus`, `animal_fox`, `animal_deer`, `animal_chicken`, `animal_dragon_baby`, `animal_cow_pbr`, `animal_sheep_pbr`, `prop_golf_windmill`, `prop_cozy_mansion`, `vehicle_kart_racer` (512×512 Cycles UV WebP PBR bake!)
  - **Quaternius (162 CC0-1.0):** Farm Animals (7 animated), Ultimate Space Kit (23), Stylized Nature & Megakit (85), Street Pack (24), Cozy Indoor Furniture (23)
  - **KayKit (305 CC0-1.0):** Characters (9 rigged Adventurers + Skeletons), Medieval Hexagon Pack (105), Dungeon Remastered (126), Restaurant & City Builder Bits (32)
  - **Kenney (36 CC0-1.0):** Racing Karts, Motorcycle, Track Pieces, Cottages, Trees, Platforms, Coins & Flags
- **100% Godot 4.4 Safe:** Normalized via headless Blender 5.2 with **zero Draco compression**, **zero mesh quantization**, embedded WebP textures, feet grounded strictly at `y = 0.0`, `<= 2,500` triangles per model, and 306 rendered 256×256 studio PNG thumbnails.
- **Machine-Readable Contract (`wishsmith.pantry_catalog/1`):** [`catalog.json`](./catalog.json) exports `bbox_m`, `pivot_grounded_y`, `triangles`, `animations`, `sha256`, and `license` for every asset.
- **Lean 4-Tool Stdio MCP (`bin/pantry-mcp.mjs`):** Zero npm dependencies (`search_cc0_assets`, `get_asset_spec`, `list_categories`, `request_forge_asset`).

## Quickstart
```bash
# Self-test the 4-tool stdio MCP server
node ./bin/pantry-mcp.mjs --self-test
```

## License
- Repository scripts & MCP server: **MIT License** ([`LICENSE`](./LICENSE)).
- Curated 3D assets: **CC0-1.0 Universal** ([`LICENSES_THIRD_PARTY.md`](./LICENSES_THIRD_PARTY.md)).
