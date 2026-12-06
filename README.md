# Wishsmith Pantry (`WishsmithAI/wishsmith-pantry` `v2.0.0`)

**Open-Source 3D Game Asset & Material Library for AI Game Agents, Godot 4.4+, and WebGL2** — **583 Verified `.glb` Models** (`503 CC0-1.0` + `80 MIT Forged PBR Living Animals, Dinosaurs, Fantasy Companions, Vehicles & Landmarks`), **16 CC0-1.0 1K PBR Materials** (with Godot 4.4 `.tres` presets), **3 CC0-1.0 1K Sky/Studio HDRIs**, an **Interactive 360° 3D `<model-viewer>` + AR Studio**, and a **Lean 4-Tool Stdio MCP Server**.

**Browse & Inspect All 583 Models in 360° 3D + AR:** https://wishsmithai.github.io/wishsmith-pantry/

## Hard Engineering Guarantees (`v2.0.0` — `PANTRY_CHECK ok assets=583`)
- **Zero Draco / Zero Quantization:** 100% natively compatible with **Godot 4.4.1 `GLTFDocument`** (including automatic `EXT_texture_webp` `tex.source` compatibility patching across all 583 `.glb`s).
- **Grounded & Normalized:** Every asset is oriented `+Z` forward, scaled to realistic meters (`bbox_m`), grounded at `y = 0.0`, and decimated to `<= 2,500` triangles (`610,676` total triangles across 583 models).
- **100% Clean Open Licenses:** `503 CC0-1.0` (Quaternius, KayKit, Kenney) + `80 MIT` (Colab GPU 3D Forge Batches 1–4: living animals, dinosaurs, reef creatures, fantasy companions, vehicles & cozy landmarks) + `16 CC0-1.0` Poly Haven 1K PBR Materials + `3 CC0-1.0` HDRIs.
- **Lean 4-Tool MCP Server (`bin/pantry-mcp.mjs`):** `search_cc0_assets`, `get_asset_spec`, `list_categories`, `request_forge_asset` (zero MCP tool bloat).

## Quickstart
```bash
# Run the 4-tool stdio MCP server
node bin/pantry-mcp.mjs

# Self-test the MCP server & 583-asset catalog
node bin/pantry-mcp.mjs --self-test

# Search & copy assets into your Godot/Web project via CLI
node bin/pantry-cli.mjs search koala
node bin/pantry-cli.mjs info animal_otter
```

## License
- Code, scripts, and catalog metadata: **MIT License** ([`LICENSE`](./LICENSE)).
- Assets: **CC0-1.0** or **MIT** per-asset as recorded in [`catalog.json`](./catalog.json) and [`materials.json`](./materials.json).
