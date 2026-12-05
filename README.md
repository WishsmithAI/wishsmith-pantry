# Wishsmith Pantry (`WishsmithAI/wishsmith-pantry`)

**Verified, Grounded, Zero-Draco CC0-1.0 & MIT 3D Asset Pantry + 4-Tool Stdio MCP Server** for Godot 4.4+, Three.js, WebGL2, and AI Game-Making Agents.

## Why Wishsmith Pantry?
- **100% Clean Open Licenses:** Strictly `CC0-1.0` (Quaternius, KayKit, Kenney) and `MIT` (`TRELLIS.2` + `UniRig` Colab Forge).
- **Godot 4.4 Safe (Zero Draco / Zero Quantization):** Godot 4.4 natively rejects `KHR_draco_mesh_compression` and `KHR_mesh_quantization`. Every `.glb` is normalized via headless Blender with uncompressed meshes, embedded WebP textures, feet grounded strictly at `y = 0.0`, and `<= 2,500` triangles.
- **Machine-Readable Contract (`wishsmith.pantry_catalog/1`):** Exports exact `bbox_m`, `pivot_grounded_y`, `triangles`, `animations`, and `sha256` in [`catalog.json`](./catalog.json) plus an offline searchable [`CATALOG.html`](./CATALOG.html).
- **Lean 4-Tool MCP Server (`bin/pantry-mcp.mjs`):** Zero npm dependencies; exposes only `search_cc0_assets`, `get_asset_spec`, `list_categories`, and `request_forge_asset` so AI agents never suffer MCP tool bloat.

## Quickstart
```bash
# Self-test the 4-tool stdio MCP server
node ./bin/pantry-mcp.mjs --self-test

# Re-normalize staged raw assets in headless Blender + audit with wishsmith pantry-check
node ./scripts/build_pantry.mjs
```

## MCP Configuration (`.mcp.json`)
```json
{
  "mcpServers": {
    "wishsmith-pantry": {
      "command": "node",
      "args": ["./bin/pantry-mcp.mjs"]
    }
  }
}
```

## Licenses
- Repository code, scripts, and MCP server: **MIT License** ([`LICENSE`](./LICENSE)).
- Curated 3D assets: **CC0-1.0 Universal** or **MIT** — see [`LICENSES_THIRD_PARTY.md`](./LICENSES_THIRD_PARTY.md) and per-asset `license` + `source_url` fields in [`catalog.json`](./catalog.json).
