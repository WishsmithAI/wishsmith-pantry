#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Fetch & stage Batch 7 genuine CC0-1.0 3D models (+126 assets -> 503 total!):
 *  - 24 Quaternius Street Pack (bridges, roads, curves, streetlights, traffic lights, signs)
 *  - 60 Quaternius Stylized Nature Megakit (Cherry Blossoms, Giant Pines, Common Trees, Mushrooms, Clovers, Ferns, Wheat, Flowers, Pebbles)
 *  - 42 KayKit Dungeon Remastered Walls, Arches, Doorways, Windows & Shields/Swords
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PANTRY_ROOT = resolve(__dirname, '..');
const RAW_DIR = join(PANTRY_ROOT, 'raw');
mkdirSync(RAW_DIR, { recursive: true });

const QBASE = 'https://raw.githubusercontent.com/tilakpatell/tilakverse-assets/main/quaternius';
const DNG_BASE = 'https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0/main/addons/kaykit_dungeon_remastered/Assets/gltf';

const BATCH7 = [
  // 24 Quaternius Street Pack
  ...[
    'Sign_NoParking', 'Sign_Stop', 'Sign_Triangle',
    'Street_3Way', 'Street_3Way_2', 'Street_4Way', 'Street_4Way_2',
    'Street_Bridge', 'Street_Bridge_Ramp', 'Street_Bridge_Underpass', 'Street_Bridge_Water', 'Street_Bridge_WaterRamp',
    'Street_Curve', 'Street_Deadend', 'Street_Elevated', 'Street_Elevated_Ramp',
    'Street_Empty', 'Street_Empty_Water', 'Street_Straight',
    'Streetlight_Double', 'Streetlight_Single', 'Streetlight_Triple', 'TrafficLight', 'TrafficLight_2',
  ].map((n) => ({
    id: `street_${n.toLowerCase()}`,
    category: n.startsWith('Street_') ? 'tracks' : 'props',
    rawFile: `street_${n.toLowerCase()}.fbx`,
    url: `${QBASE}/street-pack/FBX/${n}.fbx`,
    source_url: 'https://quaternius.com/',
    source: 'Quaternius Street Pack (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m: 0,
    tags: ['street', 'road', 'racing', 'city', n.toLowerCase(), 'quaternius'],
  })),
  // 60 Quaternius Stylized Nature Megakit
  ...[
    'Birch_1', 'Birch_2', 'Birch_3', 'Birch_4', 'Birch_5',
    'Bush_Common', 'Bush_Common_Flowers', 'Bush_Large', 'Bush_Large_Flowers', 'Bush_Long_1', 'Bush_Long_2',
    'CherryBlossom_1', 'CherryBlossom_2', 'CherryBlossom_3', 'CherryBlossom_4', 'CherryBlossom_5',
    'Clover_1', 'Clover_2',
    'CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_4', 'CommonTree_5',
    'DeadTree_1', 'DeadTree_2', 'DeadTree_3', 'DeadTree_4', 'DeadTree_5',
    'Fern_1', 'Fern_2',
    'Flower_1_Group', 'Flower_1_Single', 'Flower_2_Group', 'Flower_2_Single',
    'Flower_3_Group', 'Flower_3_Single', 'Flower_4_Group', 'Flower_4_Single',
    'Flower_6', 'Flower_6_2', 'Flower_7_Group', 'Flower_7_Single',
    'GiantPine_1', 'GiantPine_2', 'GiantPine_3', 'GiantPine_4', 'GiantPine_5',
    'Grass_Common_Short', 'Grass_Common_Tall', 'Grass_Wheat', 'Grass_Wide_Short', 'Grass_Wide_Tall',
    'Grass_Wispy_Short', 'Grass_Wispy_Tall',
    'Mushroom_Common', 'Mushroom_Laetiporus', 'Mushroom_Oyster', 'Mushroom_RedCap',
    'Pebble_Round_1', 'Pebble_Round_2',
  ].map((n) => ({
    id: `mega_${n.toLowerCase()}`,
    category: 'nature',
    rawFile: `mega_${n.toLowerCase()}.fbx`,
    url: `${QBASE}/stylized-nature-megakit/FBX/${n}.fbx`,
    source_url: 'https://quaternius.com/',
    source: 'Quaternius Stylized Nature Megakit (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m: 0,
    tags: ['nature', 'forest', 'biome', n.toLowerCase(), 'quaternius'],
  })),
  // 42 KayKit Dungeon Walls, Arches, Doorways, Windows & Weapons
  ...[
    ['dng_pillar_deco', 'pillar_decorated.gltf.glb', 'architecture'],
    ['dng_sword_shield', 'sword_shield.gltf.glb', 'props'],
    ['dng_sword_shield_broken', 'sword_shield_broken.gltf.glb', 'props'],
    ['dng_sword_shield_gold', 'sword_shield_gold.gltf.glb', 'props'],
    ['dng_torch_unlit', 'torch.gltf.glb', 'props'],
    ['dng_wall_tsplit', 'wall_Tsplit.gltf.glb', 'architecture'],
    ['dng_wall_tsplit_sloped', 'wall_Tsplit_sloped.gltf.glb', 'architecture'],
    ['dng_wall_arched', 'wall_arched.gltf.glb', 'architecture'],
    ['dng_wall_arched_gated', 'wall_archedwindow_gated.gltf.glb', 'architecture'],
    ['dng_wall_arched_gated_scaf', 'wall_archedwindow_gated_scaffold.gltf.glb', 'architecture'],
    ['dng_wall_arched_open', 'wall_archedwindow_open.gltf.glb', 'architecture'],
    ['dng_wall_broken', 'wall_broken.gltf.glb', 'architecture'],
    ['dng_wall_corner', 'wall_corner.gltf.glb', 'architecture'],
    ['dng_wall_corner_gated', 'wall_corner_gated.gltf.glb', 'architecture'],
    ['dng_wall_corner_scaf', 'wall_corner_scaffold.gltf.glb', 'architecture'],
    ['dng_wall_corner_small', 'wall_corner_small.gltf.glb', 'architecture'],
    ['dng_wall_cracked', 'wall_cracked.gltf.glb', 'architecture'],
    ['dng_wall_crossing', 'wall_crossing.gltf.glb', 'architecture'],
    ['dng_wall_doorway', 'wall_doorway.glb', 'architecture'],
    ['dng_wall_doorway_tsplit', 'wall_doorway_Tsplit.gltf.glb', 'architecture'],
    ['dng_wall_doorway_scaf', 'wall_doorway_scaffold.glb', 'architecture'],
    ['dng_wall_doorway_sides', 'wall_doorway_sides.gltf.glb', 'architecture'],
    ['dng_wall_endcap', 'wall_endcap.gltf.glb', 'architecture'],
    ['dng_wall_gated', 'wall_gated.gltf.glb', 'architecture'],
    ['dng_wall_half', 'wall_half.gltf.glb', 'architecture'],
    ['dng_wall_half_endcap', 'wall_half_endcap.gltf.glb', 'architecture'],
    ['dng_wall_half_sloped', 'wall_half_endcap_sloped.gltf.glb', 'architecture'],
    ['dng_wall_open_scaf', 'wall_open_scaffold.gltf.glb', 'architecture'],
    ['dng_wall_pillar', 'wall_pillar.gltf.glb', 'architecture'],
    ['dng_wall_scaf', 'wall_scaffold.gltf.glb', 'architecture'],
    ['dng_wall_shelves', 'wall_shelves.gltf.glb', 'architecture'],
    ['dng_wall_sloped', 'wall_sloped.gltf.glb', 'architecture'],
    ['dng_wall_win_closed', 'wall_window_closed.gltf.glb', 'architecture'],
    ['dng_wall_win_closed_scaf', 'wall_window_closed_scaffold.gltf.glb', 'architecture'],
    ['dng_wall_win_open', 'wall_window_open.gltf.glb', 'architecture'],
    ['dng_wall_win_open_scaf', 'wall_window_open_scaffold.gltf.glb', 'architecture'],
    ['dng_floor_spikes', 'floor_tile_big_spikes.glb', 'architecture'],
    ['dng_banner_pat_a_brown', 'banner_patternA_brown.gltf.glb', 'props'],
    ['dng_banner_pat_a_white', 'banner_patternA_white.gltf.glb', 'props'],
    ['dng_banner_pat_b_brown', 'banner_patternB_brown.gltf.glb', 'props'],
    ['dng_banner_pat_b_white', 'banner_patternB_white.gltf.glb', 'props'],
    ['dng_banner_pat_c_white', 'banner_patternC_white.gltf.glb', 'props'],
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

  for (const item of BATCH7) {
    const dest = join(RAW_DIR, item.rawFile);
    if (!existsSync(dest)) {
      try {
        const res = await fetch(item.url, { headers: { 'User-Agent': 'WishsmithPantry/1.2' } });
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
