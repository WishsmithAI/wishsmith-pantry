#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Fetch & stage Batch 2 genuine CC0-1.0 3D models into raw/ for Blender normalization (+60 assets -> 108+ total):
 *  - 4 KayKit Skeletons Characters (CC0-1.0)
 *  - 24 KayKit Dungeon Remastered props (chests, torches, barrels, pillars, crates, keys, coins, banners, tables, beds, candles)
 *  - 16 KayKit Restaurant Bits cozy/farm food props (crates of carrots, tomatoes, potatoes, cheese, buns, chairs, bowls, tables)
 *  - 16 KayKit City Builder Bits buildings, benches, cars & props
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PANTRY_ROOT = resolve(__dirname, '..');
const RAW_DIR = join(PANTRY_ROOT, 'raw');
mkdirSync(RAW_DIR, { recursive: true });

const BATCH2 = [
  // KayKit Skeletons Characters (4)
  ...['Skeleton_Mage', 'Skeleton_Minion', 'Skeleton_Rogue', 'Skeleton_Warrior'].map((n) => ({
    id: `char_${n.toLowerCase()}`,
    category: 'characters',
    rawFile: `char_${n.toLowerCase()}.glb`,
    url: `https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0/main/addons/kaykit_character_pack_skeletons/Characters/gltf/${n}.glb`,
    source_url: 'https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0',
    source: 'KayKit Skeletons Character Pack 1.0 (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m: 1.75,
    tags: ['character', 'skeleton', 'dungeon', 'rpg', n.toLowerCase(), 'kaykit'],
  })),
  // KayKit Dungeon Remastered Props (24)
  ...[
    ['prop_dungeon_banner_red', 'banner_red.gltf.glb', 'props', ['dungeon', 'banner', 'red', 'castle']],
    ['prop_dungeon_banner_blue', 'banner_blue.gltf.glb', 'props', ['dungeon', 'banner', 'blue', 'castle']],
    ['prop_dungeon_shield_red', 'banner_shield_red.gltf.glb', 'props', ['dungeon', 'shield', 'banner', 'castle']],
    ['prop_dungeon_shield_blue', 'banner_shield_blue.gltf.glb', 'props', ['dungeon', 'shield', 'banner', 'castle']],
    ['prop_barrel_large', 'barrel_large.gltf.glb', 'props', ['prop', 'barrel', 'wood', 'dungeon']],
    ['prop_barrel_small', 'barrel_small.gltf.glb', 'props', ['prop', 'barrel', 'wood', 'dungeon']],
    ['prop_barrel_stack', 'barrel_small_stack.gltf.glb', 'props', ['prop', 'barrel', 'stack', 'dungeon']],
    ['prop_bed_cozy', 'bed_decorated.gltf.glb', 'furniture', ['furniture', 'bed', 'cozy', 'room']],
    ['prop_bottle_green', 'bottle_A_green.gltf.glb', 'props', ['prop', 'potion', 'bottle', 'alchemy']],
    ['prop_bottle_brown', 'bottle_B_brown.gltf.glb', 'props', ['prop', 'potion', 'bottle', 'alchemy']],
    ['prop_candle_lit', 'candle_lit.gltf.glb', 'props', ['prop', 'candle', 'light', 'dungeon']],
    ['prop_candle_triple', 'candle_triple.gltf.glb', 'props', ['prop', 'candle', 'light', 'dungeon']],
    ['prop_chest_closed', 'chest.gltf.glb', 'props', ['prop', 'chest', 'treasure', 'dungeon']],
    ['prop_chest_gold', 'chest_gold.gltf.glb', 'props', ['prop', 'chest', 'gold', 'treasure']],
    ['prop_coin_stack_large', 'coin_stack_large.gltf.glb', 'props', ['prop', 'coin', 'gold', 'treasure']],
    ['prop_crate_wood', 'box_large.gltf.glb', 'props', ['prop', 'crate', 'box', 'sokoban']],
    ['prop_crate_small', 'box_small.gltf.glb', 'props', ['prop', 'crate', 'box', 'sokoban']],
    ['prop_crate_stack', 'box_stacked.gltf.glb', 'props', ['prop', 'crate', 'stack', 'sokoban']],
    ['prop_key_gold', 'key.gltf.glb', 'props', ['prop', 'key', 'maze', 'dungeon']],
    ['arch_dungeon_pillar', 'pillar.gltf.glb', 'architecture', ['architecture', 'pillar', 'stone', 'dungeon']],
    ['arch_dungeon_column', 'column.gltf.glb', 'architecture', ['architecture', 'column', 'stone', 'dungeon']],
    ['prop_table_long', 'table_long.gltf.glb', 'furniture', ['furniture', 'table', 'wood', 'tavern']],
    ['prop_torch_lit', 'torch_lit.gltf.glb', 'props', ['prop', 'torch', 'fire', 'maze']],
    ['prop_keg_wood', 'keg.gltf.glb', 'props', ['prop', 'keg', 'barrel', 'tavern']],
  ].map(([id, file, category, tags]) => ({
    id,
    category,
    rawFile: `${id}.glb`,
    url: `https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0/main/addons/kaykit_dungeon_remastered/Assets/gltf/${file}`,
    source_url: 'https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0',
    source: 'KayKit Dungeon Remastered 1.0 (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m: 0,
    tags: [...tags, 'kaykit'],
  })),
  // KayKit Restaurant / Farm Food & Cozy Furniture (16)
  ...[
    ['food_crate_carrots', 'crate_carrots.fbx', 'food', ['food', 'carrots', 'farm', 'harvest']],
    ['food_crate_tomatoes', 'crate_tomatoes.fbx', 'food', ['food', 'tomatoes', 'farm', 'harvest']],
    ['food_crate_potatoes', 'crate_potatoes.fbx', 'food', ['food', 'potatoes', 'farm', 'harvest']],
    ['food_crate_cheese', 'crate_cheese.fbx', 'food', ['food', 'cheese', 'farm', 'dairy']],
    ['food_crate_lettuce', 'crate_lettuce.fbx', 'food', ['food', 'lettuce', 'farm', 'garden']],
    ['food_crate_onions', 'crate_onions.fbx', 'food', ['food', 'onions', 'farm', 'garden']],
    ['food_crate_buns', 'crate_buns.fbx', 'food', ['food', 'bread', 'bakery', 'cozy']],
    ['food_crate_empty', 'crate.fbx', 'props', ['prop', 'crate', 'farm', 'sokoban']],
    ['furn_chair_a', 'chair_A.fbx', 'furniture', ['furniture', 'chair', 'cozy', 'cafe']],
    ['furn_chair_b', 'chair_B.fbx', 'furniture', ['furniture', 'chair', 'cozy', 'cafe']],
    ['furn_stool', 'chair_stool.fbx', 'furniture', ['furniture', 'stool', 'cozy', 'cafe']],
    ['prop_bowl_ceramic', 'bowl.fbx', 'food', ['food', 'bowl', 'kitchen', 'cozy']],
    ['prop_cuttingboard', 'cuttingboard.fbx', 'food', ['food', 'kitchen', 'cozy']],
    ['prop_dishrack', 'dishrack_plates.fbx', 'food', ['food', 'plates', 'kitchen', 'cozy']],
    ['furn_table_round', 'table_round_A.fbx', 'furniture', ['furniture', 'table', 'round', 'cafe']],
    ['prop_stove_kitchen', 'stove_multi.fbx', 'furniture', ['furniture', 'stove', 'kitchen', 'cozy']],
  ].map(([id, file, category, tags]) => ({
    id,
    category,
    rawFile: `${id}.fbx`,
    url: `https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Restaurant-Bits-1.0/main/addons/kaykit_restaurant_bits/Assets/fbx(unity)/${file}`,
    source_url: 'https://github.com/KayKit-Game-Assets/KayKit-Restaurant-Bits-1.0',
    source: 'KayKit Restaurant Bits 1.0 (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m: 0,
    tags: [...tags, 'kaykit'],
  })),
  // KayKit City Builder Bits (16)
  ...[
    ['arch_city_building_a', 'building_A.fbx', 'architecture', ['architecture', 'city', 'building']],
    ['arch_city_building_b', 'building_B.fbx', 'architecture', ['architecture', 'city', 'building']],
    ['arch_city_building_c', 'building_C.fbx', 'architecture', ['architecture', 'city', 'building']],
    ['arch_city_building_d', 'building_D.fbx', 'architecture', ['architecture', 'city', 'building']],
    ['arch_city_building_e', 'building_E.fbx', 'architecture', ['architecture', 'city', 'building']],
    ['arch_city_building_f', 'building_F.fbx', 'architecture', ['architecture', 'city', 'building']],
    ['arch_city_building_g', 'building_G.fbx', 'architecture', ['architecture', 'city', 'building']],
    ['arch_city_building_h', 'building_H.fbx', 'architecture', ['architecture', 'city', 'building']],
    ['prop_park_bench', 'bench.fbx', 'props', ['prop', 'bench', 'park', 'town']],
    ['prop_city_box_a', 'box_A.fbx', 'props', ['prop', 'box', 'crate', 'city']],
    ['prop_city_box_b', 'box_B.fbx', 'props', ['prop', 'box', 'crate', 'city']],
    ['prop_firehydrant', 'firehydrant.fbx', 'props', ['prop', 'hydrant', 'street', 'city']],
    ['prop_streetlight', 'streetlight.fbx', 'props', ['prop', 'streetlight', 'lamp', 'city']],
    ['prop_trafficlight', 'trafficlight_A.fbx', 'props', ['prop', 'traffic', 'racing', 'city']],
    ['prop_trash_dumpster', 'dumpster.fbx', 'props', ['prop', 'dumpster', 'street', 'city']],
    ['prop_watertower', 'watertower.fbx', 'architecture', ['architecture', 'watertower', 'farm', 'city']],
  ].map(([id, file, category, tags]) => ({
    id,
    category,
    rawFile: `${id}.fbx`,
    url: `https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-City-Builder-Bits-1.0/main/addons/kaykit_city_builder_bits/Assets/fbx(unity)/${file}`,
    source_url: 'https://github.com/KayKit-Game-Assets/KayKit-City-Builder-Bits-1.0',
    source: 'KayKit City Builder Bits 1.0 (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m: 0,
    tags: [...tags, 'kaykit'],
  })),
];

async function main() {
  const b1Path = join(RAW_DIR, 'batch1_sources.json');
  const existing = existsSync(b1Path) ? JSON.parse(readFileSync(b1Path, 'utf8')) : [];
  const byId = new Map(existing.map((x) => [x.id, x]));
  let fetched = 0, failed = 0;

  for (const item of BATCH2) {
    const dest = join(RAW_DIR, item.rawFile);
    if (!existsSync(dest)) {
      try {
        const res = await fetch(item.url, { headers: { 'User-Agent': 'WishsmithPantry/0.2' } });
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
  writeFileSync(join(RAW_DIR, 'all_sources.json'), JSON.stringify(merged, null, 2));
  console.log(`DONE: ${merged.length} total CC0 assets staged (${fetched} newly downloaded, ${failed} skipped).`);
}

main();
