#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * fetch_polyhaven_pbr.mjs
 * Downloads a curated, lightweight CC0-1.0 1K PBR Material & Sky HDRI pack from Poly Haven's
 * public API (https://api.polyhaven.com), generates Godot 4.4 StandardMaterial3D .tres presets,
 * and writes materials.json (wishsmith.pantry_materials/1).
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const matDir = path.join(root, 'materials');
const hdriDir = path.join(root, 'hdris');
fs.mkdirSync(matDir, { recursive: true });
fs.mkdirSync(hdriDir, { recursive: true });

const CURATED_TEXTURES = [
  { query: /grass/i, id: 'pbr_meadow_grass', label: 'Meadow Grass', tags: ['grass', 'nature', 'ground', 'golf', 'farm'] },
  { query: /aerial_sand|^sand/i, id: 'pbr_beach_sand', label: 'Beach Sand', tags: ['sand', 'beach', 'desert', 'bunker'] },
  { query: /snow/i, id: 'pbr_alpine_snow', label: 'Alpine Snow', tags: ['snow', 'ice', 'winter', 'tundra'] },
  { query: /cobblestone/i, id: 'pbr_village_cobble', label: 'Village Cobblestone', tags: ['stone', 'cobble', 'town', 'path'] },
  { query: /wood_plank|plank/i, id: 'pbr_cozy_wood_planks', label: 'Cozy Wood Planks', tags: ['wood', 'planks', 'cabin', 'floor'] },
  { query: /brick/i, id: 'pbr_red_brick', label: 'Red Brick Wall', tags: ['brick', 'wall', 'architecture', 'castle'] },
  { query: /asphalt_track|asphalt_02|asphalt_01/i, id: 'pbr_racetrack_asphalt', label: 'Racetrack Asphalt', tags: ['asphalt', 'road', 'kart', 'track'] },
  { query: /mud|dirt|soil/i, id: 'pbr_farm_soil', label: 'Farm Soil', tags: ['soil', 'dirt', 'farm', 'crop'] },
  { query: /rock|cliff|stone_wall/i, id: 'pbr_mountain_rock', label: 'Mountain Rock', tags: ['rock', 'stone', 'cliff', 'dungeon'] },
  { query: /marble|tile/i, id: 'pbr_palace_marble', label: 'Palace Marble', tags: ['marble', 'tile', 'interior', 'palace'] },
  { query: /bark/i, id: 'pbr_forest_bark', label: 'Forest Tree Bark', tags: ['bark', 'wood', 'tree', 'forest'] },
  { query: /roof/i, id: 'pbr_cottage_roof', label: 'Cottage Roof Shingles', tags: ['roof', 'shingles', 'cottage', 'architecture'] },
  { query: /fabric|denim|linen/i, id: 'pbr_cozy_fabric', label: 'Cozy Woven Fabric', tags: ['fabric', 'cloth', 'interior', 'furniture'] },
  { query: /metal|rust|iron/i, id: 'pbr_brushed_metal', label: 'Brushed Metal', tags: ['metal', 'sci-fi', 'space', 'industrial'] },
  { query: /gravel/i, id: 'pbr_garden_gravel', label: 'Garden Gravel', tags: ['gravel', 'path', 'garden', 'ground'] },
  { query: /concrete/i, id: 'pbr_smooth_concrete', label: 'Smooth Concrete', tags: ['concrete', 'urban', 'city', 'court'] },
];

const CURATED_HDRIS = [
  { query: /kloppenheim|meadow|sunflowers|park/i, id: 'hdri_sunny_meadow', label: 'Sunny Meadow Sky', tags: ['sky', 'day', 'outdoor', 'sunny'] },
  { query: /sunset|dusk|golden/i, id: 'hdri_golden_sunset', label: 'Golden Sunset Sky', tags: ['sky', 'sunset', 'warm', 'outdoor'] },
  { query: /studio|photo_studio/i, id: 'hdri_clean_studio', label: 'Clean Studio Softbox', tags: ['studio', 'neutral', 'showcase', 'indoor'] },
];

async function downloadFile(url, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 1024) return fs.statSync(dest).size;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  return buf.length;
}

function makeGodotTres(relDiff, relNorm, relRough) {
  const exts = [];
  let idCounter = 1;
  const diffId = relDiff ? idCounter++ : null;
  const normId = relNorm ? idCounter++ : null;
  const roughId = relRough ? idCounter++ : null;
  if (diffId) exts.push(`[ext_resource type="Texture2D" path="res://${relDiff}" id="${diffId}"]`);
  if (normId) exts.push(`[ext_resource type="Texture2D" path="res://${relNorm}" id="${normId}"]`);
  if (roughId) exts.push(`[ext_resource type="Texture2D" path="res://${relRough}" id="${roughId}"]`);

  const lines = [
    `[gd_resource type="StandardMaterial3D" load_steps=${exts.length + 1} format=3]`,
    '',
    ...exts,
    '',
    '[resource]',
  ];
  if (diffId) lines.push(`albedo_texture = ExtResource("${diffId}")`);
  if (roughId) lines.push(`roughness_texture = ExtResource("${roughId}")`);
  if (normId) {
    lines.push('normal_enabled = true');
    lines.push(`normal_texture = ExtResource("${normId}")`);
  }
  lines.push('uv1_triplanar = true');
  lines.push('');
  return lines.join('\n');
}

async function main() {
  console.log('Fetching Poly Haven CC0 texture & HDRI indexes...');
  const allTextures = await (await fetch('https://api.polyhaven.com/assets?t=textures')).json();
  const allHdris = await (await fetch('https://api.polyhaven.com/assets?t=hdris')).json();
  const texKeys = Object.keys(allTextures);
  const hdriKeys = Object.keys(allHdris);

  const usedSlugs = new Set();
  const materials = [];

  for (const spec of CURATED_TEXTURES) {
    const slug = texKeys.find((k) => spec.query.test(k) && !usedSlugs.has(k));
    if (!slug) {
      console.warn(`No match for ${spec.id}`);
      continue;
    }
    usedSlugs.add(slug);
    const files = await (await fetch(`https://api.polyhaven.com/files/${slug}`)).json();
    const diffUrl = files?.Diffuse?.['1k']?.jpg?.url;
    const normUrl = files?.nor_gl?.['1k']?.jpg?.url;
    const roughUrl = files?.Rough?.['1k']?.jpg?.url;
    if (!diffUrl) {
      console.warn(`Skipping ${slug} (no 1k Diffuse jpg)`);
      continue;
    }
    const sub = path.join(matDir, spec.id);
    fs.mkdirSync(sub, { recursive: true });
    let bytes = 0;
    const relDiff = `materials/${spec.id}/albedo.jpg`;
    bytes += await downloadFile(diffUrl, path.join(root, relDiff));

    let relNorm = null;
    if (normUrl) {
      relNorm = `materials/${spec.id}/normal_gl.jpg`;
      bytes += await downloadFile(normUrl, path.join(root, relNorm));
    }
    let relRough = null;
    if (roughUrl) {
      relRough = `materials/${spec.id}/roughness.jpg`;
      bytes += await downloadFile(roughUrl, path.join(root, relRough));
    }

    const relTres = `materials/${spec.id}/${spec.id}.tres`;
    fs.writeFileSync(path.join(root, relTres), makeGodotTres(relDiff, relNorm, relRough), 'utf8');

    materials.push({
      id: spec.id,
      name: spec.label,
      source_slug: slug,
      source: 'Poly Haven',
      license: 'CC0-1.0',
      resolution: '1k',
      tags: spec.tags,
      albedo_path: relDiff,
      normal_gl_path: relNorm,
      roughness_path: relRough,
      godot_tres_path: relTres,
      size_bytes: bytes,
    });
    console.log(`[MAT] ${spec.id} (${slug}) -> ${(bytes / 1024).toFixed(0)} KB`);
  }

  const hdris = [];
  const usedHdri = new Set();
  for (const spec of CURATED_HDRIS) {
    const slug = hdriKeys.find((k) => spec.query.test(k) && !usedHdri.has(k));
    if (!slug) continue;
    usedHdri.add(slug);
    const files = await (await fetch(`https://api.polyhaven.com/files/${slug}`)).json();
    const hdrUrl = files?.hdri?.['1k']?.hdr?.url;
    if (!hdrUrl) continue;
    const relHdr = `hdris/${spec.id}.hdr`;
    const bytes = await downloadFile(hdrUrl, path.join(root, relHdr));
    hdris.push({
      id: spec.id,
      name: spec.label,
      source_slug: slug,
      source: 'Poly Haven',
      license: 'CC0-1.0',
      resolution: '1k',
      tags: spec.tags,
      hdr_path: relHdr,
      size_bytes: bytes,
    });
    console.log(`[HDRI] ${spec.id} (${slug}) -> ${(bytes / 1024).toFixed(0)} KB`);
  }

  const manifest = {
    schema: 'wishsmith.pantry_materials/1',
    generated_at: new Date().toISOString(),
    license: 'CC0-1.0',
    attribution: 'Poly Haven (CC0-1.0 Public Domain)',
    total_materials: materials.length,
    total_hdris: hdris.length,
    materials,
    hdris,
  };
  fs.writeFileSync(path.join(root, 'materials.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`\nDONE: ${materials.length} CC0 1K PBR materials + ${hdris.length} CC0 1K HDRIs written to materials.json!`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
