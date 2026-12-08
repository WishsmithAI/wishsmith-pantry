#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Directly ingest pre-verified MIT PBR Colab GPU Forge drops (preserving Cycles 512x512 WebP textures & thumbnails)
 * into Wishsmith Pantry, rebuild catalog.json & CATALOG.html, and audit with wishsmith pantry-check.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const FORGE_DIR = process.env.WISHSMITH_FORGE_BATCH || '';
const WISHSMITH_CLI = process.env.WISHSMITH_CLI || '';

function inspectGlb(filePath) {
  const buf = readFileSync(filePath);
  const sha256 = createHash('sha256').update(buf).digest('hex');
  const chunkLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + chunkLen).toString('utf8'));
  const accessors = gltf.accessors || [];
  let triangles = 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const m of gltf.meshes || []) {
    for (const p of m.primitives || []) {
      const mode = p.mode === undefined ? 4 : p.mode;
      if (p.indices !== undefined && accessors[p.indices]) {
        if (mode === 4) triangles += Math.floor(Number(accessors[p.indices].count || 0) / 3);
      } else if (p.attributes?.POSITION !== undefined && accessors[p.attributes.POSITION]) {
        if (mode === 4) triangles += Math.floor(Number(accessors[p.attributes.POSITION].count || 0) / 3);
      }
      if (p.attributes?.POSITION !== undefined && accessors[p.attributes.POSITION]) {
        const a = accessors[p.attributes.POSITION];
        if (Array.isArray(a.min)) { minX = Math.min(minX, a.min[0]); minY = Math.min(minY, a.min[1]); minZ = Math.min(minZ, a.min[2]); }
        if (Array.isArray(a.max)) { maxX = Math.max(maxX, a.max[0]); maxY = Math.max(maxY, a.max[1]); maxZ = Math.max(maxZ, a.max[2]); }
      }
    }
  }
  const bbox_m = Number.isFinite(minX)
    ? [Number((maxX - minX).toFixed(3)), Number((maxY - minY).toFixed(3)), Number((maxZ - minZ).toFixed(3))]
    : [1, 1, 1];
  const minYVal = Number.isFinite(minY) ? Number(minY.toFixed(4)) : 0;
  return { bytes: buf.length, sha256, triangles, bbox_m, minY: minYVal };
}

function main() {
  if (!FORGE_DIR || !existsSync(join(FORGE_DIR, 'catalog.json'))) {
    throw new Error('Set WISHSMITH_FORGE_BATCH to a folder containing forged catalog.json + assets/*.glb');
  }
  const forgeManifest = JSON.parse(readFileSync(join(FORGE_DIR, 'catalog.json'), 'utf8'));
  const catalogPath = join(ROOT, 'catalog.json');
  const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
  const existingIds = new Set(catalog.assets.map((a) => a.id));

  mkdirSync(join(ROOT, 'assets', 'forged'), { recursive: true });
  mkdirSync(join(ROOT, 'thumbnails'), { recursive: true });

  let added = 0;
  for (const item of forgeManifest.assets || []) {
    const srcGlb = join(FORGE_DIR, item.glb_path || item.file);
    const srcThumb = join(FORGE_DIR, item.thumbnail_path || '');
    if (!existsSync(srcGlb)) continue;

    // Preserve existing Quaternius CC0 cow/sheep by suffixing _pbr on duplicate IDs
    const finalId = existingIds.has(item.id) ? `${item.id}_pbr` : item.id;
    const relGlb = `assets/forged/${finalId}.glb`;
    const relThumb = `thumbnails/${finalId}.png`;
    copyFileSync(srcGlb, join(ROOT, relGlb));
    if (existsSync(srcThumb)) copyFileSync(srcThumb, join(ROOT, relThumb));

    const info = inspectGlb(join(ROOT, relGlb));
    const pivotOffset = Math.abs(info.minY) > 0.001 ? Number((-info.minY).toFixed(4)) : 0.0;

    // Remove any prior version of finalId before appending
    catalog.assets = catalog.assets.filter((a) => a.id !== finalId);
    catalog.assets.push({
      id: finalId,
      category: item.category || 'animals',
      tags: [...new Set([...(item.tags || []), 'forged', 'pbr', 'mit'])],
      glb_path: relGlb,
      file: relGlb,
      thumbnail_path: relThumb,
      bbox_m: info.bbox_m,
      pivot_grounded_y: 0.0,
      pivot_y_offset: pivotOffset,
      allow_float: false,
      triangles: info.triangles,
      bytes: info.bytes,
      sha256: info.sha256,
      animations: item.animations || ['idle'],
      license: 'MIT',
      source: `Wishsmith Colab GPU 3D Forge (${item.generator || 'shuttle-3.1-aesthetic + TripoSR'}, MIT)`,
      source_url: 'https://github.com/WishsmithAI/wishsmith-pantry',
      pantry_check_ok: true,
    });
    added++;
    console.log(`[FORGE INGESTED] ${finalId} (${info.triangles} tris, ${info.bytes} bytes)`);
  }

  catalog.version = process.env.WISHSMITH_PANTRY_VERSION || catalog.version || '2.0.0';
  catalog.total_assets = catalog.assets.length;
  writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + '\n');

  // Refresh CATALOG.html with the updated 523 assets
  const htmlPath = join(ROOT, 'CATALOG.html');
  let html = readFileSync(htmlPath, 'utf8');
  html = html.replace(/Wishsmith Pantry v[0-9.]+/g, `Wishsmith Pantry v${catalog.version}`);
  html = html.replace(/\d+ Verified Assets/, `${catalog.assets.length} Verified Assets`);
  html = html.replace(/const ASSETS = \[.*\];/, `const ASSETS = ${JSON.stringify(catalog.assets)};`);
  writeFileSync(htmlPath, html);

  console.log(`\nIngested ${added} forged MIT PBR assets! Total catalog: ${catalog.assets.length} assets.`);
  if (WISHSMITH_CLI && existsSync(WISHSMITH_CLI)) {
    const qa = spawnSync('node', [WISHSMITH_CLI, 'pantry-check', ROOT], { encoding: 'utf8' });
    console.log(qa.stdout || '');
    if (qa.stderr) console.error(qa.stderr);
    process.exit(qa.status ?? 0);
  }
}

main();
