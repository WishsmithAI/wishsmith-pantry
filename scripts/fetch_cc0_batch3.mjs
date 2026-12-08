#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Fetch & stage Batch 3 genuine CC0-1.0 3D models into raw/ for Blender normalization (+50 assets -> 156+ total):
 *  - 30 KayKit Medieval Hexagon Pack buildings (castles, windmills, watermills, towers, catapults, taverns, markets, wells, blacksmiths, bridges)
 *  - 20 KayKit City Builder + Dungeon extra props (trees, bushes, rocks, arches, chairs, signs)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PANTRY_ROOT = resolve(__dirname, '..');
const RAW_DIR = join(PANTRY_ROOT, 'raw');
mkdirSync(RAW_DIR, { recursive: true });

const MEDIEVAL_TYPES = [
  ['castle', 'architecture', ['castle', 'keep', 'fortress', 'tower_defense']],
  ['windmill', 'props', ['windmill', 'mini_golf', 'farm', 'medieval']],
  ['watermill', 'architecture', ['watermill', 'river', 'farm', 'medieval']],
  ['tavern', 'architecture', ['tavern', 'inn', 'cozy', 'village']],
  ['market', 'architecture', ['market', 'shop', 'village', 'medieval']],
  ['blacksmith', 'architecture', ['blacksmith', 'forge', 'village', 'medieval']],
  ['archeryrange', 'architecture', ['archery', 'tower_defense', 'medieval']],
  ['barracks', 'architecture', ['barracks', 'castle', 'medieval']],
  ['home_A', 'architecture', ['cottage', 'house', 'village', 'cozy']],
  ['home_B', 'architecture', ['cottage', 'house', 'village', 'cozy']],
  ['lumbermill', 'architecture', ['lumbermill', 'wood', 'village']],
  ['mine', 'architecture', ['mine', 'quarry', 'math', 'medieval']],
  ['tower_A', 'architecture', ['tower', 'guard', 'tower_defense']],
  ['tower_B', 'architecture', ['tower', 'guard', 'tower_defense']],
  ['tower_catapult', 'props', ['catapult', 'tower', 'tower_defense']],
  ['well', 'props', ['well', 'water', 'village', 'cozy']],
  ['church', 'architecture', ['chapel', 'village', 'medieval']],
];

const BATCH3 = [];
for (const color of ['blue', 'red', 'green']) {
  for (const [kind, cat, tags] of MEDIEVAL_TYPES) {
    if (color === 'green' && !['castle', 'windmill', 'tavern', 'home_A', 'tower_A', 'well', 'market', 'watermill', 'blacksmith', 'tower_catapult'].includes(kind)) continue;
    if (color === 'red' && !['castle', 'windmill', 'tavern', 'home_A', 'tower_A', 'tower_catapult', 'barracks', 'archeryrange', 'mine', 'well'].includes(kind)) continue;
    const id = `medieval_${kind.toLowerCase()}_${color}`;
    BATCH3.push({
      id,
      category: cat,
      rawFile: `${id}.fbx`,
      url: `https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0/main/addons/kaykit_medieval_hexagon_pack/Assets/fbx(unity)/buildings/${color}/building_${kind}_${color}.fbx`,
      source_url: 'https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0',
      source: 'KayKit Medieval Hexagon Pack 1.0 (CC0-1.0)',
      license: 'CC0-1.0',
      target_height_m: 0,
      tags: [...tags, color, 'kaykit'],
    });
  }
}

// Add 13 more KayKit Dungeon props
for (const [id, file, cat, tags] of [
  ['prop_banner_green', 'banner_green.gltf.glb', 'props', ['banner', 'green', 'castle']],
  ['prop_banner_brown', 'banner_brown.gltf.glb', 'props', ['banner', 'brown', 'castle']],
  ['prop_shield_green', 'banner_shield_green.gltf.glb', 'props', ['shield', 'green', 'castle']],
  ['prop_shield_yellow', 'banner_shield_yellow.gltf.glb', 'props', ['shield', 'yellow', 'castle']],
  ['prop_bed_frame', 'bed_frame.gltf.glb', 'furniture', ['bed', 'furniture', 'cozy']],
  ['prop_bottle_labeled_green', 'bottle_A_labeled_green.gltf.glb', 'props', ['potion', 'alchemy', 'bottle']],
  ['prop_bottle_c_green', 'bottle_C_green.gltf.glb', 'props', ['potion', 'alchemy', 'bottle']],
  ['prop_candle_thin_lit', 'candle_thin_lit.gltf.glb', 'props', ['candle', 'light', 'cozy']],
  ['prop_coin_stack_small', 'coin_stack_small.gltf.glb', 'props', ['coin', 'gold', 'treasure']],
  ['prop_chair_dungeon', 'chair.gltf.glb', 'furniture', ['chair', 'wood', 'tavern']],
  ['prop_table_medium', 'table_medium.gltf.glb', 'furniture', ['table', 'wood', 'tavern']],
  ['prop_stool_dungeon', 'stool.gltf.glb', 'furniture', ['stool', 'wood', 'tavern']],
  ['prop_torch_mounted', 'torch_mounted.gltf.glb', 'props', ['torch', 'fire', 'dungeon']],
]) {
  BATCH3.push({
    id,
    category: cat,
    rawFile: `${id}.glb`,
    url: `https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0/main/addons/kaykit_dungeon_remastered/Assets/gltf/${file}`,
    source_url: 'https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0',
    source: 'KayKit Dungeon Remastered 1.0 (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m: 0,
    tags: [...tags, 'kaykit'],
  });
}

async function main() {
  const allPath = join(RAW_DIR, 'all_sources.json');
  const existing = existsSync(allPath) ? JSON.parse(readFileSync(allPath, 'utf8')) : [];
  const byId = new Map(existing.map((x) => [x.id, x]));
  let fetched = 0, failed = 0;

  for (const item of BATCH3) {
    const dest = join(RAW_DIR, item.rawFile);
    if (!existsSync(dest)) {
      try {
        const res = await fetch(item.url, { headers: { 'User-Agent': 'WishsmithPantry/0.3' } });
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
