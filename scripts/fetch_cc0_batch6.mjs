#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Fetch & stage Batch 6 genuine CC0-1.0 Quaternius Space, Stylized Nature & Cozy Furniture models (+71 assets -> 377 total!):
 *  - 7 Quaternius Ultimate Space Kit Vehicles (Spaceships + Rovers)
 *  - 16 Quaternius Ultimate Space Kit Environment (Planets, Geodesic Dome, Bases)
 *  - 25 Quaternius Stylized Nature Pack (Birch Trees, Flower Bushes, Clumps, Grass)
 *  - 23 Quaternius Cozy Furniture Pack (Sofas, Bookcases, Beds, Lamps, Tables, Plants, Vases)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PANTRY_ROOT = resolve(__dirname, '..');
const RAW_DIR = join(PANTRY_ROOT, 'raw');
mkdirSync(RAW_DIR, { recursive: true });

const QBASE = 'https://raw.githubusercontent.com/tilakpatell/tilakverse-assets/main/quaternius';

const BATCH6 = [
  // 7 Space Vehicles
  ...[
    'Rover_1', 'Rover_2', 'Rover_Round',
    'Spaceship_BarbaraTheBee', 'Spaceship_FernandoTheFlamingo',
    'Spaceship_FinnTheFrog', 'Spaceship_RaeTheRedPanda',
  ].map((n) => ({
    id: `space_${n.toLowerCase()}`,
    category: 'vehicles',
    rawFile: `space_${n.toLowerCase()}.fbx`,
    url: `${QBASE}/ultimate-space-kit/Vehicles/FBX/${n}.fbx`,
    source_url: 'https://quaternius.com/packs/ultimatespacekit.html',
    source: 'Quaternius Ultimate Space Kit (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m: 1.6,
    tags: ['space', 'vehicle', n.toLowerCase().includes('rover') ? 'rover' : 'spaceship', 'scifi', 'quaternius'],
  })),
  // 16 Space Environment
  ...[
    'Base_Large', 'Building_L', 'Bush_1', 'Bush_2', 'Connector', 'GeodesicDome',
    'Grass_1', 'Grass_2', 'House_Cylinder', 'House_Door', 'House_Long', 'House_Open',
    'House_Single', 'MetalSupport', 'Planet_1', 'Planet_10',
  ].map((n) => ({
    id: `space_env_${n.toLowerCase()}`,
    category: n.startsWith('Planet') ? 'nature' : 'architecture',
    rawFile: `space_env_${n.toLowerCase()}.fbx`,
    url: `${QBASE}/ultimate-space-kit/Environment/FBX/${n}.fbx`,
    source_url: 'https://quaternius.com/packs/ultimatespacekit.html',
    source: 'Quaternius Ultimate Space Kit (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m: 0,
    allow_float: n.startsWith('Planet'),
    tags: ['space', 'scifi', n.toLowerCase(), 'quaternius'],
  })),
  // 25 Stylized Nature
  ...[
    'BirchTree_1', 'BirchTree_2', 'BirchTree_3', 'BirchTree_4', 'BirchTree_5',
    'Bush', 'Bush_Flowers', 'Bush_Large', 'Bush_Large_Flowers', 'Bush_Small', 'Bush_Small_Flowers',
    'DeadTree_1', 'DeadTree_2', 'DeadTree_3', 'DeadTree_4', 'DeadTree_5',
    'Flower_1', 'Flower_1_Clump', 'Flower_2', 'Flower_2_Clump',
    'Flower_3_Clump', 'Flower_4_Clump', 'Flower_5_Clump', 'Grass_Large', 'Grass_Large_Extruded',
  ].map((n) => ({
    id: `nat_${n.toLowerCase()}`,
    category: 'nature',
    rawFile: `nat_${n.toLowerCase()}.fbx`,
    url: `${QBASE}/stylized-nature-pack/FBX/${n}.fbx`,
    source_url: 'https://quaternius.com/packs/stylizednaturepack.html',
    source: 'Quaternius Stylized Nature Pack (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m: 0,
    tags: ['nature', 'forest', 'garden', n.toLowerCase(), 'quaternius'],
  })),
  // 23 Cozy Indoor Furniture
  ...[
    'Bed', 'BedKing', 'BookCase', 'BookCaseBooks', 'BookCaseLarge', 'BookCaseLargeBooks',
    'Chair', 'ChairCushioned', 'ChairHandle', 'Closet', 'Closet2', 'CoffeeTable', 'CoffeeTable2',
    'Lamp', 'Lamp2', 'Plant', 'Sofa', 'SofaDouble', 'SofaLong', 'Stool', 'Table', 'Vase', 'Vase2',
  ].map((n) => ({
    id: `furn_q_${n.toLowerCase()}`,
    category: 'furniture',
    rawFile: `furn_q_${n.toLowerCase()}.fbx`,
    url: `${QBASE}/furniture-pack/FBX/${n}.fbx`,
    source_url: 'https://quaternius.com/',
    source: 'Quaternius Furniture Pack (CC0-1.0)',
    license: 'CC0-1.0',
    target_height_m: 0,
    tags: ['furniture', 'cozy', 'indoor', 'room', n.toLowerCase(), 'quaternius'],
  })),
];

async function main() {
  const allPath = join(RAW_DIR, 'all_sources.json');
  const existing = existsSync(allPath) ? JSON.parse(readFileSync(allPath, 'utf8')) : [];
  const byId = new Map(existing.map((x) => [x.id, x]));
  let fetched = 0, failed = 0;

  for (const item of BATCH6) {
    const dest = join(RAW_DIR, item.rawFile);
    if (!existsSync(dest)) {
      try {
        const res = await fetch(item.url, { headers: { 'User-Agent': 'WishsmithPantry/1.1' } });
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
