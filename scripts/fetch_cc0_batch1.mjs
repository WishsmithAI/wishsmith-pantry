#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Fetch & stage Batch 1 genuine CC0-1.0 3D models into raw/ for Blender normalization:
 *  - 7 Quaternius Animated Farm Animals (CC0-1.0): cow, horse, llama, pig, pug, sheep, zebra
 *  - 5 KayKit Adventurers Characters (CC0-1.0): barbarian, knight, mage, rogue, rogue_hooded
 *  - 11 Kenney Starter Kit Racing (CC0-1.0): 5 vehicles + 6 track/decor pieces
 *  - 25 Kenney Starter Kit Pantry models (CC0-1.0) seeded from wishsmith-doubt-kit
 */
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PANTRY_ROOT = resolve(__dirname, '..');
const RAW_DIR = join(PANTRY_ROOT, 'raw');
const DOUBT_KIT_PANTRY = process.env.WISHSMITH_STARTER_PANTRY || '';

mkdirSync(RAW_DIR, { recursive: true });

const REMOTE_ASSETS = [
  // Quaternius Farm Animals (CC0-1.0)
  ...['Cow', 'Horse', 'Llama', 'Pig', 'Pug', 'Sheep', 'Zebra'].map((name) => ({
    id: `animal_${name.toLowerCase()}`,
    category: 'animals',
    rawFile: `animal_${name.toLowerCase()}.fbx`,
    url: `https://raw.githubusercontent.com/tilakpatell/tilakverse-assets/main/quaternius/farm-animals/FBX/${name}.fbx`,
    source_url: 'https://quaternius.com/packs/ultimateanimatedanimals.html',
    source: 'Quaternius Farm Animals Pack (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m: name === 'Horse' ? 1.65 : name === 'Cow' ? 1.45 : name === 'Llama' ? 1.55 : name === 'Zebra' ? 1.50 : name === 'Sheep' ? 0.95 : name === 'Pig' ? 0.78 : 0.48,
    tags: ['animal', 'mammal', name.toLowerCase(), 'farm', 'living', 'animated', 'quaternius'],
  })),
  // KayKit Adventurers Characters (CC0-1.0)
  ...['Barbarian', 'Knight', 'Mage', 'Rogue', 'Rogue_Hooded'].map((name) => ({
    id: `char_${name.toLowerCase()}`,
    category: 'characters',
    rawFile: `char_${name.toLowerCase()}.glb`,
    url: `https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0/main/addons/kaykit_character_pack_adventures/Characters/gltf/${name}.glb`,
    source_url: 'https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0',
    source: 'KayKit Adventurers Character Pack 1.0 (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m: 1.75,
    tags: ['character', 'humanoid', name.toLowerCase(), 'rpg', 'adventure', 'kaykit'],
  })),
  // Kenney Starter Kit Racing (CC0-1.0)
  ...[
    ['vehicle_kart_red', 'vehicle-truck-red.glb', 'vehicles', 1.15, ['vehicle', 'kart', 'truck', 'red', 'racing']],
    ['vehicle_kart_green', 'vehicle-truck-green.glb', 'vehicles', 1.15, ['vehicle', 'kart', 'truck', 'green', 'racing']],
    ['vehicle_kart_yellow', 'vehicle-truck-yellow.glb', 'vehicles', 1.15, ['vehicle', 'kart', 'truck', 'yellow', 'racing']],
    ['vehicle_kart_purple', 'vehicle-truck-purple.glb', 'vehicles', 1.15, ['vehicle', 'kart', 'truck', 'purple', 'racing']],
    ['vehicle_motorcycle', 'vehicle-motorcycle.glb', 'vehicles', 1.05, ['vehicle', 'motorcycle', 'racing']],
    ['track_finish', 'track-finish.glb', 'tracks', 0, ['track', 'finish', 'racing', 'arch']],
    ['track_straight', 'track-straight.glb', 'tracks', 0, ['track', 'straight', 'racing']],
    ['track_corner', 'track-corner.glb', 'tracks', 0, ['track', 'corner', 'racing']],
    ['track_bump', 'track-bump.glb', 'tracks', 0, ['track', 'bump', 'ramp', 'racing']],
    ['env_racing_forest', 'decoration-forest.glb', 'nature', 0, ['nature', 'forest', 'trees', 'racing']],
    ['prop_racing_tents', 'decoration-tents.glb', 'props', 0, ['prop', 'tents', 'festival', 'party']],
  ].map(([id, file, category, target_height_m, tags]) => ({
    id,
    category,
    rawFile: `${id}.glb`,
    url: `https://raw.githubusercontent.com/KenneyNL/Starter-Kit-Racing/main/models/${file}`,
    source_url: 'https://github.com/KenneyNL/Starter-Kit-Racing',
    source: 'Kenney Starter Kit Racing (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m,
    tags: [...tags, 'kenney'],
  })),
];

const STARTER_ASSETS = [
  ['arch_cottage_a', 'building_small_a.glb', 'architecture', ['architecture', 'cottage', 'house', 'village']],
  ['arch_cottage_b', 'building_small_b.glb', 'architecture', ['architecture', 'cottage', 'house', 'village']],
  ['arch_cottage_c', 'building_small_c.glb', 'architecture', ['architecture', 'cottage', 'house', 'village']],
  ['arch_cottage_d', 'building_small_d.glb', 'architecture', ['architecture', 'cottage', 'house', 'village']],
  ['arch_workshop_garage', 'building_garage.glb', 'architecture', ['architecture', 'garage', 'workshop']],
  ['env_tree_grove', 'grass_trees.glb', 'nature', ['nature', 'trees', 'grove', 'forest']],
  ['env_tree_tall_grove', 'grass_trees_tall.glb', 'nature', ['nature', 'trees', 'tall', 'forest']],
  ['env_grass_meadow', 'grass.glb', 'nature', ['nature', 'grass', 'meadow']],
  ['env_grass_tuft', 'grass_small.glb', 'nature', ['nature', 'grass', 'tuft']],
  ['env_plaza_fountain', 'pavement_fountain.glb', 'props', ['prop', 'fountain', 'plaza', 'town']],
  ['env_plaza_pavement', 'pavement.glb', 'architecture', ['architecture', 'pavement', 'plaza']],
  ['env_road_lightposts', 'road_lightposts.glb', 'props', ['prop', 'lightpost', 'road', 'street']],
  ['env_road_straight', 'road_straight.glb', 'tracks', ['road', 'straight', 'street']],
  ['env_road_corner', 'road_corner.glb', 'tracks', ['road', 'corner', 'street']],
  ['env_cloud_sky', 'cloud.glb', 'nature', ['nature', 'cloud', 'sky']],
  ['voxel_brick', 'brick.glb', 'platformer', ['platformer', 'voxel', 'brick', 'block']],
  ['voxel_coin_block', 'block_coin.glb', 'platformer', ['platformer', 'voxel', 'coin', 'block']],
  ['platform_stone', 'platform.glb', 'platformer', ['platformer', 'platform', 'stone']],
  ['platform_medium', 'platform_medium.glb', 'platformer', ['platformer', 'platform', 'medium']],
  ['platform_large', 'platform_large.glb', 'platformer', ['platformer', 'platform', 'large']],
  ['platform_grass_round', 'platform_grass_round.glb', 'platformer', ['platformer', 'platform', 'grass', 'island']],
  ['arch_wall_low', 'wall_low.glb', 'architecture', ['architecture', 'wall', 'golf', 'bumper']],
  ['prop_flag_beacon', 'flag.glb', 'props', ['prop', 'flag', 'golf', 'goal', 'checkpoint']],
  ['prop_coin_gold', 'coin.glb', 'props', ['prop', 'coin', 'collectible', 'platformer', 'party']],
  ['char_explorer', 'character.glb', 'characters', ['character', 'hero', 'explorer', 'platformer']],
].map(([id, file, category, tags]) => ({
  id,
  category,
  rawFile: `${id}.glb`,
  localSource: join(DOUBT_KIT_PANTRY, file),
  source_url: 'https://kenney.nl/assets',
  source: 'Kenney Starter Kits (CC0-1.0)',
  license: 'CC0-1.0',
  target_height_m: 0,
  allow_float: id === 'env_cloud_sky',
  tags: [...tags, 'kenney'],
}));

async function main() {
  const manifest = [];
  let fetched = 0;
  let failed = 0;

  for (const item of REMOTE_ASSETS) {
    const dest = join(RAW_DIR, item.rawFile);
    if (!existsSync(dest)) {
      try {
        const res = await fetch(item.url, { headers: { 'User-Agent': 'WishsmithPantry/0.1' } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        writeFileSync(dest, buf);
        fetched++;
        console.log(`[FETCH] ${item.id} (${buf.length} bytes)`);
      } catch (err) {
        failed++;
        console.error(`[FAIL] ${item.id}: ${err.message}`);
        continue;
      }
    } else {
      console.log(`[CACHED] ${item.id}`);
    }
    manifest.push(item);
  }

  for (const item of STARTER_ASSETS) {
    const dest = join(RAW_DIR, item.rawFile);
    if (existsSync(item.localSource)) {
      if (!existsSync(dest)) copyFileSync(item.localSource, dest);
      manifest.push(item);
    }
  }

  writeFileSync(join(RAW_DIR, 'batch1_sources.json'), JSON.stringify(manifest, null, 2));
  console.log(`DONE: ${manifest.length} total CC0 assets staged (${fetched} downloaded, ${failed} failed).`);
}

main();
