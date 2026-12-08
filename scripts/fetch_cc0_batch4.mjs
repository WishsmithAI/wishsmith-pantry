#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Fetch & stage Batch 4 genuine CC0-1.0 3D models into raw/ for Blender normalization (+50 assets -> 206 total):
 *  - 18 KayKit Medieval Hexagon Yellow buildings
 *  - 18 KayKit Medieval Hexagon Nature tiles (clouds, hills, mountains, tree hills)
 *  - 14 KayKit Medieval Hexagon Neutral buildings & props
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PANTRY_ROOT = resolve(__dirname, '..');
const RAW_DIR = join(PANTRY_ROOT, 'raw');
mkdirSync(RAW_DIR, { recursive: true });

const BASE = 'https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0/main/addons/kaykit_medieval_hexagon_pack/Assets/fbx(unity)';
const BATCH4 = [];

// 18 Yellow Medieval buildings
for (const kind of [
  'archeryrange', 'barracks', 'blacksmith', 'castle', 'church', 'home_A', 'home_B',
  'lumbermill', 'market', 'mine', 'tavern', 'tower_A', 'tower_B', 'tower_base',
  'tower_catapult', 'watermill', 'well', 'windmill',
]) {
  const id = `medieval_${kind.toLowerCase()}_yellow`;
  BATCH4.push({
    id,
    category: kind === 'windmill' || kind === 'well' || kind === 'tower_catapult' ? 'props' : 'architecture',
    rawFile: `${id}.fbx`,
    url: `${BASE}/buildings/yellow/building_${kind}_yellow.fbx`,
    source_url: 'https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0',
    source: 'KayKit Medieval Hexagon Pack 1.0 (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m: 0,
    tags: ['medieval', kind.toLowerCase(), 'yellow', 'village', 'kaykit'],
  });
}

// 18 Nature decorations (clouds, hills, mountains, forests)
for (const [id, file, tags, allowFloat] of [
  ['env_hex_cloud_big', 'cloud_big.fbx', ['nature', 'cloud', 'sky'], true],
  ['env_hex_cloud_small', 'cloud_small.fbx', ['nature', 'cloud', 'sky'], true],
  ['env_hex_hill_a', 'hill_single_A.fbx', ['nature', 'hill', 'terrain'], false],
  ['env_hex_hill_b', 'hill_single_B.fbx', ['nature', 'hill', 'terrain'], false],
  ['env_hex_hill_c', 'hill_single_C.fbx', ['nature', 'hill', 'terrain'], false],
  ['env_hex_hills_a', 'hills_A.fbx', ['nature', 'hills', 'terrain'], false],
  ['env_hex_hills_a_trees', 'hills_A_trees.fbx', ['nature', 'hills', 'trees', 'forest'], false],
  ['env_hex_hills_b', 'hills_B.fbx', ['nature', 'hills', 'terrain'], false],
  ['env_hex_hills_b_trees', 'hills_B_trees.fbx', ['nature', 'hills', 'trees', 'forest'], false],
  ['env_hex_hills_c', 'hills_C.fbx', ['nature', 'hills', 'terrain'], false],
  ['env_hex_hills_c_trees', 'hills_C_trees.fbx', ['nature', 'hills', 'trees', 'forest'], false],
  ['env_hex_mountain_a', 'mountain_A.fbx', ['nature', 'mountain', 'alpine'], false],
  ['env_hex_mountain_a_grass', 'mountain_A_grass.fbx', ['nature', 'mountain', 'grass'], false],
  ['env_hex_mountain_a_trees', 'mountain_A_grass_trees.fbx', ['nature', 'mountain', 'trees'], false],
  ['env_hex_mountain_b', 'mountain_B.fbx', ['nature', 'mountain', 'alpine'], false],
  ['env_hex_mountain_b_grass', 'mountain_B_grass.fbx', ['nature', 'mountain', 'grass'], false],
  ['env_hex_mountain_b_trees', 'mountain_B_grass_trees.fbx', ['nature', 'mountain', 'trees'], false],
  ['env_hex_mountain_c', 'mountain_C.fbx', ['nature', 'mountain', 'alpine'], false],
]) {
  BATCH4.push({
    id,
    category: 'nature',
    rawFile: `${id}.fbx`,
    url: `${BASE}/decoration/nature/${file}`,
    source_url: 'https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0',
    source: 'KayKit Medieval Hexagon Pack 1.0 (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m: 0,
    allow_float: allowFloat,
    tags: [...tags, 'kaykit'],
  });
}

// 14 more Green/Red Medieval buildings to round out complete color sets
for (const [color, kind] of [
  ['green', 'archeryrange'], ['green', 'barracks'], ['green', 'church'], ['green', 'home_B'],
  ['green', 'lumbermill'], ['green', 'mine'], ['green', 'tower_B'],
  ['red', 'blacksmith'], ['red', 'church'], ['red', 'home_B'], ['red', 'lumbermill'],
  ['red', 'market'], ['red', 'tower_B'], ['red', 'watermill'],
]) {
  const id = `medieval_${kind.toLowerCase()}_${color}`;
  BATCH4.push({
    id,
    category: 'architecture',
    rawFile: `${id}.fbx`,
    url: `${BASE}/buildings/${color}/building_${kind}_${color}.fbx`,
    source_url: 'https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0',
    source: 'KayKit Medieval Hexagon Pack 1.0 (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m: 0,
    tags: ['medieval', kind.toLowerCase(), color, 'village', 'kaykit'],
  });
}

async function main() {
  const allPath = join(RAW_DIR, 'all_sources.json');
  const existing = existsSync(allPath) ? JSON.parse(readFileSync(allPath, 'utf8')) : [];
  const byId = new Map(existing.map((x) => [x.id, x]));
  let fetched = 0, failed = 0;

  for (const item of BATCH4) {
    const dest = join(RAW_DIR, item.rawFile);
    if (!existsSync(dest)) {
      try {
        const res = await fetch(item.url, { headers: { 'User-Agent': 'WishsmithPantry/0.4' } });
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
