# Changelog — Wishsmith Pantry

## v2.3.0 (2026-12-06)
- **Embedded GLB Clip Truth Audit (`scripts/audit_glb_clips.mjs`, `clip_audit_report.json`):** Inspected every binary `.glb` JSON chunk across all `643` Pantry assets, synced exact `gltf.animations[].name` lists (`embedded_animations` + `animations`) and `rigged` (`gltf.skins`) ground truth into `catalog.json` (`37` truly animated, `36` rigged, `94` optimistic static-asset clip entries cleared -> `0` mismatches).
- **Updated Interactive Catalog (`CATALOG.html` / `index.html`):** `Animated Only (Batch 7)` filter and clip switcher now reflect 100% real binary-verified GLB animation clips.

## v2.2.0 (2026-12-06)
- **Live 3D Animation & Range-206 Studio (`CATALOG.html` + `index.html`):** Added `Animated Only (Batch 7)` catalog filter, interactive animation clip selector + Play/Pause toggle inside the 3D `<model-viewer>` inspector modal, `KHR + OMI Dual-Physics Smart GLB` + `Range-206 Pack [bytes=...]` badges, and a 1-click `Copy Range-206 Fetch` JS generator across all `643` assets (`packs/pack_manifest.json`).
- **Range-206 CLI Streamer (`bin/pantry-cli.mjs`):** Added `range <asset_id>` and `stream <asset_id> [out.glb]` commands slicing exact byte offsets from `packs/pantry_pack_01..08.bin` with `glTF` header & SHA-256 validation.
- **4-Tool MCP `range_descriptor` Enrichment (`bin/pantry-mcp.mjs`):** Preserved the lean 4-tool MCP budget while enriching `get_asset_spec` with `range_descriptor` (`pack_file`, `byte_start`, `byte_end`, `byte_length`, `range_header`, `sha256`, `raw_url`), verified via `scripts/verify_pantry_v220.mjs`.

## v2.1.1 (2026-12-06)
- **Godot 4.4.1 & 4.7.2 `OMI_physics_body` Collider Fix (`643/643`):** Added `collider: { shape: 0 }` inside `OMI_physics_body` across all 643 Smart GLBs so Godot's `GLTFDocument` automatically creates `CollisionShape3D (BoxShape3D)` children inside `StaticBody3D` (`FC-RT-COLLIDER` = 0 errors), and updated `scripts/verify_godot_glbs.mjs` to enforce `collider_errors=0`.

## v2.1.0 (2026-12-06)
- **Batches 5, 6 & 7 Integrated (`583 -> 643` Verified Dual-Physics Smart GLBs):**
  - **Batch 5 (`20` stylized humans & heroes)**, **Batch 6 (`20` mini-golf, platformer & party props)**, and **Batch 7 (`20` upright rigged & animated creatures, heroes & interactive props)** with live `Skeleton3D` + `AnimationPlayer` clips verified `20/20` in **Godot 4.4.1** and opt-in **Godot 4.7.2**.
  - Stamped all `643/643` GLBs with `KHR_physics_rigid_bodies` + `OMI_physics_body` + `asset.extras.wishsmith` (`wishsmith.smart_glb/1`) (`PANTRY_CHECK ok assets=643 total_tris=718083`, `0` findings).
- **Zero-429 Range-Readable CDN Packs (`pantry_pack_01..08.bin`):** Bundled all `643` Smart GLBs into `8` 16-byte-aligned binary packs with `packs/pack_manifest.json` (`RANGE_206_VERIFY ok: 643/643`).
- **Provenance CI & Packaging:** Added `package.json` (`MIT`), `licenses.yaml`, and `scripts/provenance_check.mjs` wired into `.github/workflows/ci.yml`.

## v2.0.0 (2026-12-06)
- Ingested Forged MIT PBR Batches 2–4 (`583/583` verified GLBs + 16 CC0 1K PBR Materials + 3 CC0 HDRIs).

## v1.3.0 (2026-12-05)
- **Colab GPU 3D Animal Forge Batch 1 Integrated: 523 / 523 Verified CC0-1.0 & MIT `.glb` Assets** (`PANTRY_CHECK ok assets=523 total_tris=501698`, 0 findings).
- Added **20 MIT-licensed PBR living animals & hero props** (`animal_koala`, `animal_rain_frog`, `animal_capybara`, `animal_axolotl`, `animal_red_panda`, `animal_owl`, `animal_penguin`, `animal_spider`, `animal_earthworm`, `animal_bee`, `animal_octopus`, `animal_fox`, `animal_deer`, `animal_chicken`, `animal_dragon_baby`, `animal_cow_pbr`, `animal_sheep_pbr`, `prop_golf_windmill`, `prop_cozy_mansion`, `vehicle_kart_racer`) with 512×512 Cycles UV WebP textures & studio PNG thumbnails.

## v1.2.0 (2026-12-05)
- **500+ Milestone Surpassed: 503 / 503 Verified CC0-1.0 `.glb` Assets** (`PANTRY_CHECK ok assets=503 total_tris=461041`, 0 findings).
- Added **126 CC0-1.0 models**: Quaternius Street Pack (24), Quaternius Stylized Nature Megakit (60 — Cherry Blossoms, Giant Pines, Mushrooms, Clovers, Ferns, Wheat, Flowers), and KayKit Dungeon Walls/Doorways/Arches/Weapons (42).

## v1.1.0 (2026-12-05)
- Expanded to **377 / 377 Verified CC0-1.0 `.glb` Assets** (`PANTRY_CHECK ok assets=377 total_tris=335548`, 0 findings).
- Added **71 Quaternius CC0-1.0 models**: Ultimate Space Kit (spaceships, rovers, geodesic dome, planets), Stylized Nature Pack (birch trees, flower bushes, grass), and Furniture Pack (sofas, bookcases, beds, lamps, tables, plants).

## v1.0.1 (2026-12-05)
- Added automated Colab GPU Forge drop ingestor (`scripts/ingest_forge_drops.mjs`) for MIT `TRELLIS.2` + `UniRig` `.glb` drops.
- Added GitHub Actions CI workflow (`.github/workflows/ci.yml`), `CONTRIBUTING.md`, and `SECURITY.md`.

## v1.0.0 (2026-12-05)
- **306 / 306 Verified CC0-1.0 `.glb` Assets** passing `wishsmith pantry-check` (0 Draco, 0 Quantization, embedded WebP, grounded `y = 0`, `<= 2,500` tris, 306 studio 256×256 PNG thumbnails).
- 4-tool zero-dependency stdio MCP server (`bin/pantry-mcp.mjs`).
- Live searchable GitHub Pages catalog (`https://wishsmithai.github.io/wishsmith-pantry/`).
