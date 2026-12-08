#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Fetch & stage Batch 5 genuine CC0-1.0 3D models into raw/ for Blender normalization (+100 assets -> 306 total!):
 *  - 40 KayKit Medieval Hexagon Nature (rocks, trees, tree clusters) & Props (flags, barrels, buckets, crates, ladder, target, sack, resources)
 *  - 34 KayKit Dungeon Remastered Tiles, Stairs, Shelves & Tables
 *  - 26 KayKit Dungeon Walls, Arches, Doors & Pillars
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PANTRY_ROOT = resolve(__dirname, '..');
const RAW_DIR = join(PANTRY_ROOT, 'raw');
mkdirSync(RAW_DIR, { recursive: true });

const HEX_BASE = 'https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0/main/addons/kaykit_medieval_hexagon_pack/Assets/fbx(unity)';
const DNG_BASE = 'https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0/main/addons/kaykit_dungeon_remastered/Assets/gltf';

const BATCH5 = [
  // 17 Medieval Nature rocks & trees
  ...[
    'rock_single_A', 'rock_single_B', 'rock_single_C', 'rock_single_D', 'rock_single_E',
    'tree_single_A', 'tree_single_A_cut', 'tree_single_B', 'tree_single_B_cut',
    'trees_A_cut', 'trees_A_large', 'trees_A_medium', 'trees_A_small',
    'trees_B_cut', 'trees_B_large', 'trees_B_medium', 'trees_B_small',
  ].map((n) => ({
    id: `env_hex_${n.toLowerCase()}`,
    category: 'nature',
    rawFile: `env_hex_${n.toLowerCase()}.fbx`,
    url: `${HEX_BASE}/decoration/nature/${n}.fbx`,
    source_url: 'https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0',
    source: 'KayKit Medieval Hexagon Pack 1.0 (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m: 0,
    tags: ['nature', n.startsWith('rock') ? 'rock' : 'tree', 'forest', 'kaykit'],
  })),
  // 23 Medieval Props
  ...[
    'barrel', 'bucket_arrows', 'bucket_empty', 'bucket_water',
    'crate_A_big', 'crate_A_small', 'crate_B_big', 'crate_B_small',
    'crate_long_A', 'crate_long_B', 'crate_long_C', 'crate_long_empty', 'crate_open',
    'flag_blue', 'flag_green', 'flag_red', 'flag_yellow',
    'ladder', 'pallet', 'resource_lumber', 'resource_stone', 'sack', 'target',
  ].map((n) => ({
    id: `prop_hex_${n.toLowerCase()}`,
    category: 'props',
    rawFile: `prop_hex_${n.toLowerCase()}.fbx`,
    url: `${HEX_BASE}/decoration/props/${n}.fbx`,
    source_url: 'https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0',
    source: 'KayKit Medieval Hexagon Pack 1.0 (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m: 0,
    tags: ['prop', 'medieval', n.toLowerCase(), 'kaykit'],
  })),
  // 34 Dungeon Floor Tiles, Stairs, Shelves & Tables
  ...[
    ['dng_crates_stacked', 'crates_stacked.gltf.glb', 'props'],
    ['dng_floor_grate_big', 'floor_tile_big_grate.gltf.glb', 'architecture'],
    ['dng_floor_grate_big_open', 'floor_tile_big_grate_open.gltf.glb', 'architecture'],
    ['dng_floor_grate_xl', 'floor_tile_extralarge_grates.gltf.glb', 'architecture'],
    ['dng_floor_grate_xl_open', 'floor_tile_extralarge_grates_open.gltf.glb', 'architecture'],
    ['dng_floor_grate', 'floor_tile_grate.gltf.glb', 'architecture'],
    ['dng_floor_grate_open', 'floor_tile_grate_open.gltf.glb', 'architecture'],
    ['dng_floor_large', 'floor_tile_large.gltf.glb', 'architecture'],
    ['dng_floor_large_rocks', 'floor_tile_large_rocks.gltf.glb', 'architecture'],
    ['dng_floor_small', 'floor_tile_small.gltf.glb', 'architecture'],
    ['dng_floor_small_broken_a', 'floor_tile_small_broken_A.gltf.glb', 'architecture'],
    ['dng_floor_small_broken_b', 'floor_tile_small_broken_B.gltf.glb', 'architecture'],
    ['dng_floor_small_corner', 'floor_tile_small_corner.gltf.glb', 'architecture'],
    ['dng_floor_small_deco', 'floor_tile_small_decorated.gltf.glb', 'architecture'],
    ['dng_floor_weeds_a', 'floor_tile_small_weeds_A.gltf.glb', 'architecture'],
    ['dng_floor_weeds_b', 'floor_tile_small_weeds_B.gltf.glb', 'architecture'],
    ['dng_keg_decorated', 'keg_decorated.gltf.glb', 'props'],
    ['dng_shelf_large', 'shelf_large.gltf.glb', 'furniture'],
    ['dng_shelf_small', 'shelf_small.gltf.glb', 'furniture'],
    ['dng_shelf_candles', 'shelf_small_candles.gltf.glb', 'furniture'],
    ['dng_stairs', 'stairs.gltf.glb', 'architecture'],
    ['dng_stairs_narrow', 'stairs_narrow.gltf.glb', 'architecture'],
    ['dng_stairs_wall_left', 'stairs_wall_left.gltf.glb', 'architecture'],
    ['dng_stairs_wall_right', 'stairs_wall_right.gltf.glb', 'architecture'],
    ['dng_stairs_walled', 'stairs_walled.gltf.glb', 'architecture'],
    ['dng_stairs_wide', 'stairs_wide.gltf.glb', 'architecture'],
    ['dng_stairs_wood', 'stairs_wood.gltf.glb', 'architecture'],
    ['dng_stairs_wood_deco', 'stairs_wood_decorated.gltf.glb', 'architecture'],
    ['dng_table_long_broken', 'table_long_broken.gltf.glb', 'furniture'],
    ['dng_table_long_deco_a', 'table_long_decorated_A.gltf.glb', 'furniture'],
    ['dng_table_long_deco_c', 'table_long_decorated_C.gltf.glb', 'furniture'],
    ['dng_table_long_cloth', 'table_long_tablecloth.gltf.glb', 'furniture'],
    ['dng_table_med_deco_a', 'table_medium_decorated_A.gltf.glb', 'furniture'],
    ['dng_table_med_cloth', 'table_medium_tablecloth.gltf.glb', 'furniture'],
  ].map(([id, file, cat]) => ({
    id,
    category: cat,
    rawFile: `${id}.glb`,
    url: `${DNG_BASE}/${file}`,
    source_url: 'https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0',
    source: 'KayKit Dungeon Remastered 1.0 (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m: 0,
    tags: ['dungeon', cat, id.replace('dng_', ''), 'kaykit'],
  })),
  // 26 more Dungeon banners, bottles, candles & walls
  ...[
    ['dng_banner_pat_a_blue', 'banner_patternA_blue.gltf.glb', 'props'],
    ['dng_banner_pat_a_green', 'banner_patternA_green.gltf.glb', 'props'],
    ['dng_banner_pat_a_red', 'banner_patternA_red.gltf.glb', 'props'],
    ['dng_banner_pat_a_yellow', 'banner_patternA_yellow.gltf.glb', 'props'],
    ['dng_banner_pat_b_blue', 'banner_patternB_blue.gltf.glb', 'props'],
    ['dng_banner_pat_b_green', 'banner_patternB_green.gltf.glb', 'props'],
    ['dng_banner_pat_b_red', 'banner_patternB_red.gltf.glb', 'props'],
    ['dng_banner_pat_b_yellow', 'banner_patternB_yellow.gltf.glb', 'props'],
    ['dng_banner_pat_c_blue', 'banner_patternC_blue.gltf.glb', 'props'],
    ['dng_banner_pat_c_green', 'banner_patternC_green.gltf.glb', 'props'],
    ['dng_banner_pat_c_red', 'banner_patternC_red.gltf.glb', 'props'],
    ['dng_banner_pat_c_yellow', 'banner_patternC_yellow.gltf.glb', 'props'],
    ['dng_banner_shield_brown', 'banner_shield_brown.gltf.glb', 'props'],
    ['dng_banner_shield_white', 'banner_shield_white.gltf.glb', 'props'],
    ['dng_barrier_column', 'barrier_column.gltf.glb', 'architecture'],
    ['dng_bed_floor', 'bed_floor.gltf.glb', 'furniture'],
    ['dng_bottle_a_brown', 'bottle_A_brown.gltf.glb', 'props'],
    ['dng_bottle_a_lab_brown', 'bottle_A_labeled_brown.gltf.glb', 'props'],
    ['dng_bottle_b_green', 'bottle_B_green.gltf.glb', 'props'],
    ['dng_bottle_c_brown', 'bottle_C_brown.gltf.glb', 'props'],
    ['dng_candle_plain', 'candle.gltf.glb', 'props'],
    ['dng_candle_melted', 'candle_melted.gltf.glb', 'props'],
    ['dng_candle_thin', 'candle_thin.gltf.glb', 'props'],
    ['dng_barrel_large_deco', 'barrel_large_decorated.gltf.glb', 'props'],
    ['dng_table_med_broken', 'table_medium_broken.gltf.glb', 'furniture'],
    ['dng_table_cloth_deco', 'table_long_tablecloth_decorated_A.gltf.glb', 'furniture'],
  ].map(([id, file, cat]) => ({
    id,
    category: cat,
    rawFile: `${id}.glb`,
    url: `${DNG_BASE}/${file}`,
    source_url: 'https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0',
    source: 'KayKit Dungeon Remastered 1.0 (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m: 0,
    tags: ['dungeon', cat, id.replace('dng_', ''), 'kaykit'],
  })),
];

async function main() {
  const allPath = join(RAW_DIR, 'all_sources.json');
  const existing = existsSync(allPath) ? JSON.parse(readFileSync(allPath, 'utf8')) : [];
  const byId = new Map(existing.map((x) => [x.id, x]));
  let fetched = 0, failed = 0;

  for (const item of BATCH5) {
    const dest = join(RAW_DIR, item.rawFile);
    if (!existsSync(dest)) {
      try {
        const res = await fetch(item.url, { headers: { 'User-Agent': 'WishsmithPantry/1.0' } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        writeFileSync(dest, buf);
        fetched++;
        console.log(`[FETCH] ${item.id} (${buf.length} bytes)`);
      } catch (err) {
        failed++;
        console.error(`[SKIP] ${item.id}: ${err.message}`);
        continue;
      }
    }
    byId.set(item.id, item);
  }

  const merged = [...byId.values()];
  writeFileSync(allPath, JSON.stringify(merged, null, 2));
  console.log(`DONE: ${merged.length} total CC0 assets staged (${fetched} newly downloaded, ${failed} skipped).`);
}

main();
