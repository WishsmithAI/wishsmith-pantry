# Wishsmith Pantry (`WishsmithAI/wishsmith-pantry` `v1.0.0`)

**306 Verified, Grounded, Zero-Draco CC0-1.0 3D `.glb` Assets + 4-Tool Stdio MCP Server** for Godot 4.4+, Three.js, WebGL2, and AI Game-Making Agents.

**Browse All 306 Assets Online (GitHub Pages):** https://wishsmithai.github.io/wishsmith-pantry/

## Highlights (`v1.0.0`)
- **306 / 306 Verified CC0-1.0 `.glb` Models** (`PANTRY_CHECK ok assets=306`, 0 findings):
  - **Quaternius Farm Animals (7 rigged/animated):** Cow, Horse, Llama, Pig, Pug, Sheep, Zebra
  - **KayKit Stylized Characters (9 rigged):** Adventurers (Barbarian, Knight, Mage, Rogue, Rogue Hooded) + Skeletons (Mage, Minion, Rogue, Warrior)
  - **KayKit Medieval Hexagon Pack (105):** Complete 4-color Castles, Windmills, Watermills, Taverns, Markets, Towers, Catapults, Blacksmiths, Wells, Mountains, Hills, Trees, Rocks & Props
  - **KayKit Dungeon Remastered (84):** Floor Tiles, Stairs, Banners, Shields, Barrels, Crates, Tables, Shelves, Keys, Torches, Candles, Potions, Coins & Columns
  - **KayKit Restaurant & City Builder Bits (32):** Food Harvest Crates (Carrots, Tomatoes, Potatoes, Cheese, Lettuce, Buns), Cafe Furniture, City Buildings, Streetlights & Watertower
  - **Kenney Starter Kits (36):** Racing Karts, Motorcycle, Track Pieces, Cottages, Trees, Platforms, Coins & Flags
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
