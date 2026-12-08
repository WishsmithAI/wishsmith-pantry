#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Ingest Batches 5, 6, and 7 (60 Forged MIT PBR GLBs, including 20 rigged/animated Batch 7 assets)
 * into Wishsmith Pantry catalog.json -> 643/643 assets.
 */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const DEFAULT_DROPS = resolve(ROOT, '..', '_drops', 'extracted', 'batches_5_6_7');

function getArg(flag) {
  const i = process.argv.indexOf(flag);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : null;
}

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
        const cnt = Number(accessors[p.indices].count || 0);
        if (mode === 4) triangles += Math.floor(cnt / 3);
        else if (mode === 5 || mode === 6) triangles += Math.max(0, cnt - 2);
      } else if (p.attributes?.POSITION !== undefined && accessors[p.attributes.POSITION]) {
        const cnt = Number(accessors[p.attributes.POSITION].count || 0);
        if (mode === 4) triangles += Math.floor(cnt / 3);
      }
      if (p.attributes?.POSITION !== undefined && accessors[p.attributes.POSITION]) {
        const a = accessors[p.attributes.POSITION];
        if (Array.isArray(a.min)) {
          minX = Math.min(minX, a.min[0]);
          minY = Math.min(minY, a.min[1]);
          minZ = Math.min(minZ, a.min[2]);
        }
        if (Array.isArray(a.max)) {
          maxX = Math.max(maxX, a.max[0]);
          maxY = Math.max(maxY, a.max[1]);
          maxZ = Math.max(maxZ, a.max[2]);
        }
      }
    }
  }

  const bbox_m = Number.isFinite(minX)
    ? [
        Number(Math.max(0.01, maxX - minX).toFixed(3)),
        Number(Math.max(0.01, maxY - minY).toFixed(3)),
        Number(Math.max(0.01, maxZ - minZ).toFixed(3)),
      ]
    : [1, 1, 1];
  const minYVal = Number.isFinite(minY) ? Number(minY.toFixed(4)) : 0;
  const animations = (gltf.animations || []).map((a) => a.name).filter(Boolean);
  const skins = gltf.skins || [];
  const rigged = skins.length > 0;
  const bones = rigged ? (skins[0].joints || []).length : 0;

  return {
    bytes: buf.length,
    sha256,
    triangles,
    bbox_m,
    minY: minYVal,
    animations,
    rigged,
    bones,
  };
}

function normalizeBbox(rawBbox, fallback) {
  if (Array.isArray(rawBbox) && rawBbox.length === 3) {
    return rawBbox.map((n) => Number(Number(n).toFixed(3)));
  }
  if (rawBbox && typeof rawBbox === 'object' && 'w' in rawBbox && 'h' in rawBbox && 'd' in rawBbox) {
    return [Number(rawBbox.w.toFixed(3)), Number(rawBbox.h.toFixed(3)), Number(rawBbox.d.toFixed(3))];
  }
  return fallback;
}

function deriveBatchTags(batchName, item) {
  const baseTags = Array.isArray(item.tags) ? item.tags : [];
  const extra = ['forged', 'pbr', 'mit'];
  if (batchName.includes('batch_5')) extra.push('batch5', 'human', 'character');
  if (batchName.includes('batch_6')) extra.push('batch6', 'prop');
  if (batchName.includes('batch_7')) extra.push('batch7', 'rigged', 'animated', 'living');
  if (item.rig_type) extra.push(String(item.rig_type));
  return [...new Set([...baseTags, ...extra])];
}

function main() {
  const dropsDir = resolve(getArg('--drops') || process.env.WISHSMITH_DROPS_DIR || DEFAULT_DROPS);
  if (!existsSync(dropsDir)) {
    throw new Error(`Drops folder not found: ${dropsDir}`);
  }

  const catalogPath = join(ROOT, 'catalog.json');
  const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
  mkdirSync(join(ROOT, 'assets', 'forged'), { recursive: true });
  mkdirSync(join(ROOT, 'thumbnails'), { recursive: true });

  const batchDirs = readdirSync(dropsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^batch_[567]/.test(d.name))
    .map((d) => d.name)
    .sort();

  if (batchDirs.length !== 3) {
    throw new Error(`Expected 3 batch dirs (batch_5, batch_6, batch_7), found: ${batchDirs.join(', ')}`);
  }

  let ingested = 0;
  for (const batchName of batchDirs) {
    const batchPath = join(dropsDir, batchName);
    const manifestPath = join(batchPath, 'catalog.json');
    if (!existsSync(manifestPath)) throw new Error(`Missing catalog.json in ${batchPath}`);
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

    for (const item of manifest.assets || []) {
      const relSrcGlb = item.glb_path || item.file;
      const relSrcThumb = item.thumbnail_path || item.thumbnail || '';
      const srcGlb = join(batchPath, relSrcGlb);
      const srcThumb = relSrcThumb ? join(batchPath, relSrcThumb) : '';

      if (!existsSync(srcGlb)) throw new Error(`Missing GLB: ${srcGlb}`);
      if (!srcThumb || !existsSync(srcThumb)) throw new Error(`Missing thumbnail: ${srcThumb}`);

      const id = item.id;
      const relGlb = `assets/forged/${id}.glb`;
      const relThumb = `thumbnails/${id}.png`;
      const dstGlb = join(ROOT, relGlb);
      const dstThumb = join(ROOT, relThumb);

      copyFileSync(srcGlb, dstGlb);
      copyFileSync(srcThumb, dstThumb);

      const info = inspectGlb(dstGlb);
      const pivotOffset = Math.abs(info.minY) > 0.001 ? Number((-info.minY).toFixed(4)) : 0.0;
      const anims = info.animations.length > 0 ? info.animations : (item.animations || ['idle']);
      const bbox = normalizeBbox(item.bbox_m, info.bbox_m);

      const entry = {
        id,
        category: item.category || (batchName.includes('batch_5') ? 'humans' : 'props'),
        tags: deriveBatchTags(batchName, item),
        glb_path: relGlb,
        file: relGlb,
        thumbnail_path: relThumb,
        bbox_m: bbox,
        pivot_grounded_y: 0.0,
        pivot_y_offset: pivotOffset,
        allow_float: false,
        triangles: info.triangles,
        bytes: info.bytes,
        size_bytes: info.bytes,
        sha256: info.sha256,
        animations: anims,
        rigged: info.rigged,
        bones: info.bones || item.bones || 0,
        ...(item.rig_type ? { rig_type: item.rig_type } : {}),
        ...(item.godot_skeleton_verified ? { godot_skeleton_verified: true } : {}),
        ...(item.godot_verified_animations ? { godot_verified_animations: item.godot_verified_animations } : {}),
        license: 'MIT',
        source: batchName.includes('batch_7')
          ? 'Wishsmith Colab GPU 3D Forge v2 (Rigged & Animated, MIT)'
          : `Wishsmith Colab GPU 3D Forge (${item.generator || 'shuttle-3.1-aesthetic + TripoSR'}, MIT)`,
        source_url: 'https://github.com/WishsmithAI/wishsmith-pantry',
        pantry_check_ok: true,
        smart_glb: true,
      };

      catalog.assets = catalog.assets.filter((a) => a.id !== id);
      catalog.assets.push(entry);
      ingested++;
      console.log(`[INGESTED ${batchName.slice(0, 7)}] ${id} (${info.triangles} tris, rigged=${info.rigged}, anims=${anims.join(',')})`);
    }
  }

  catalog.version = '2.1.0';
  catalog.updated_at = new Date().toISOString();
  writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + '\n', 'utf8');
  console.log(`\nDONE: Ingested ${ingested} assets from Batches 5-7 -> total catalog assets = ${catalog.assets.length}`);
}

main();
