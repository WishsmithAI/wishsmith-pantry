#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Dual-Physics Smart GLB Stamper for Wishsmith Pantry (zero-dep, idempotent).
 * Stamps KHR_physics_rigid_bodies + KHR_implicit_shapes + OMI_physics_body + OMI_physics_shape
 * into extensionsUsed (NEVER extensionsRequired) and attaches asset.extras.wishsmith
 * (`wishsmith.smart_glb/1`) across all Pantry GLBs while preserving Batch 7's existing stamps.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

function computeBounds(gltf) {
  const accessors = gltf.accessors || [];
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const m of gltf.meshes || []) {
    for (const p of m.primitives || []) {
      const idx = p.attributes?.POSITION;
      if (idx !== undefined && accessors[idx]) {
        const a = accessors[idx];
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
  if (!Number.isFinite(minX)) {
    return {
      minX: -0.5, minY: 0, minZ: -0.5,
      maxX: 0.5, maxY: 1, maxZ: 0.5,
      aabb: [1, 1, 1],
    };
  }
  const r = (n) => Number(n.toFixed(4));
  return {
    minX: r(minX), minY: r(minY), minZ: r(minZ),
    maxX: r(maxX), maxY: r(maxY), maxZ: r(maxZ),
    aabb: [
      r(Math.max(0.05, maxX - minX)),
      r(Math.max(0.05, maxY - minY)),
      r(Math.max(0.05, maxZ - minZ)),
    ],
  };
}

function sfxProfileFor(item) {
  const cat = String(item.category || '').toLowerCase();
  if (cat.includes('animal')) return 'cute_chirp';
  if (cat.includes('human') || cat.includes('char')) return 'hero_step';
  if (cat.includes('vehicle')) return 'engine_hum';
  return 'wood_thump';
}

function stampGlb(filePath, item) {
  const raw = readFileSync(filePath);
  if (raw.length < 20 || raw.readUInt32LE(0) !== 0x46546c67) {
    throw new Error(`Invalid GLB header: ${filePath}`);
  }
  const jsonLen = raw.readUInt32LE(12);
  const gltf = JSON.parse(raw.subarray(20, 20 + jsonLen).toString('utf8'));
  const rest = raw.subarray(20 + jsonLen);

  const bounds = computeBounds(gltf);
  const cx = Number(((bounds.minX + bounds.maxX) / 2).toFixed(4));
  const cy = Number(((bounds.minY + bounds.maxY) / 2).toFixed(4));
  const cz = Number(((bounds.minZ + bounds.maxZ) / 2).toFixed(4));

  const animations = (gltf.animations || []).map((a) => a.name).filter(Boolean);
  const skins = gltf.skins || [];
  const rigged = skins.length > 0;
  const bones = rigged ? (skins[0].joints || []).length : 0;

  // 1. extensionsUsed (NEVER extensionsRequired!)
  const used = new Set(Array.isArray(gltf.extensionsUsed) ? gltf.extensionsUsed : []);
  used.add('KHR_implicit_shapes');
  used.add('KHR_physics_rigid_bodies');
  used.add('OMI_physics_shape');
  used.add('OMI_physics_body');
  gltf.extensionsUsed = [...used];
  if (Array.isArray(gltf.extensionsRequired)) {
    const req = gltf.extensionsRequired.filter(
      (e) =>
        e !== 'KHR_implicit_shapes' &&
        e !== 'KHR_physics_rigid_bodies' &&
        e !== 'OMI_physics_shape' &&
        e !== 'OMI_physics_body'
    );
    if (req.length) gltf.extensionsRequired = req;
    else delete gltf.extensionsRequired;
  }

  // 2. Top-level shape extensions
  gltf.extensions = gltf.extensions || {};
  if (!gltf.extensions.KHR_implicit_shapes) {
    gltf.extensions.KHR_implicit_shapes = {
      shapes: [{ type: 'box', box: { size: bounds.aabb } }],
    };
  }
  if (!gltf.extensions.OMI_physics_shape) {
    gltf.extensions.OMI_physics_shape = {
      shapes: [{ type: 'box', box: { size: bounds.aabb } }],
    };
  }

  // 3. Root node dual-physics extensions
  if (Array.isArray(gltf.nodes) && gltf.nodes.length > 0) {
    const sceneIdx = typeof gltf.scene === 'number' ? gltf.scene : 0;
    const rootNodeIdx = gltf.scenes?.[sceneIdx]?.nodes?.[0] ?? 0;
    const targetNode = gltf.nodes[rootNodeIdx] || gltf.nodes[0];
    targetNode.extensions = targetNode.extensions || {};
    if (!targetNode.extensions.KHR_physics_rigid_bodies) {
      targetNode.extensions.KHR_physics_rigid_bodies = {
        collider: { geometry: { shape: 0 } },
      };
    }
    targetNode.extensions.OMI_physics_body = {
      type: targetNode.extensions.OMI_physics_body?.type || 'static',
      collider: { shape: 0 },
    };
    if (!targetNode.extensions.OMI_physics_shape) {
      targetNode.extensions.OMI_physics_shape = {
        shape: 0,
      };
    }
    // Ensure ALL nodes with OMI_physics_body carry collider: { shape: 0 } for Godot 4.4.1 GLTFDocument
    for (const n of gltf.nodes) {
      if (n?.extensions?.OMI_physics_body && !n.extensions.OMI_physics_body.collider) {
        n.extensions.OMI_physics_body = {
          type: n.extensions.OMI_physics_body.type || 'static',
          collider: { shape: 0 },
        };
      }
    }
  }

  // 4. asset.extras.wishsmith (preserve existing Batch 7 stamps if already present)
  gltf.asset = gltf.asset || { version: '2.0' };
  gltf.asset.extras = gltf.asset.extras || {};
  const existingWs = gltf.asset.extras.wishsmith;
  if (!existingWs || existingWs.schema !== 'wishsmith.smart_glb/1') {
    gltf.asset.extras.wishsmith = {
      schema: 'wishsmith.smart_glb/1',
      id: item.id,
      aabb_m: bounds.aabb,
      category: item.category || 'props',
      rigged,
      ...(bones > 0 ? { bones } : {}),
      animations: animations.length > 0 ? animations : (item.animations || []),
      sockets: {
        floor: [cx, bounds.minY, cz],
        top: [cx, bounds.maxY, cz],
        front: [cx, cy, bounds.minZ],
        back: [cx, cy, bounds.maxZ],
      },
      sfx_profile: sfxProfileFor(item),
      juice: {
        hop_height: item.category === 'animals' ? 0.25 : 0.14,
        squash: item.category === 'animals' ? 0.14 : 0.08,
        wobble_freq: 6.0,
      },
      provenance: {
        spdx: item.license || 'CC0-1.0',
        generator: gltf.asset.generator || 'Wishsmith Pantry',
        verified_by: 'wishsmith-pantry/stamp_smart_glb.mjs',
        dual_physics: ['KHR_physics_rigid_bodies', 'OMI_physics_body'],
        clean_room: true,
      },
    };
  } else {
    if (!existingWs.id) existingWs.id = item.id;
    if (bones > 0 && !existingWs.bones) existingWs.bones = bones;
    if (existingWs.provenance && existingWs.provenance.clean_room === undefined) {
      existingWs.provenance.clean_room = true;
    }
  }

  let jsonBytes = Buffer.from(JSON.stringify(gltf), 'utf8');
  const pad = (4 - (jsonBytes.length % 4)) % 4;
  if (pad) jsonBytes = Buffer.concat([jsonBytes, Buffer.alloc(pad, 0x20)]);

  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + jsonBytes.length + rest.length, 8);
  header.writeUInt32LE(jsonBytes.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);

  const outBuf = Buffer.concat([header, jsonBytes, rest]);
  writeFileSync(filePath, outBuf);

  return {
    bytes: outBuf.length,
    sha256: createHash('sha256').update(outBuf).digest('hex'),
    rigged,
    bones,
    animations: animations.length > 0 ? animations : (item.animations || []),
  };
}

function main() {
  const catalogPath = join(ROOT, 'catalog.json');
  const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
  let stamped = 0;

  for (const item of catalog.assets || []) {
    const rel = item.glb_path || item.file;
    const full = join(ROOT, rel);
    if (!existsSync(full)) throw new Error(`Missing GLB for ${item.id}: ${rel}`);
    const res = stampGlb(full, item);
    item.bytes = res.bytes;
    item.size_bytes = res.bytes;
    item.sha256 = res.sha256;
    item.smart_glb = true;
    item.rigged = res.rigged;
    if (res.bones > 0) item.bones = res.bones;
    if (res.animations.length > 0) item.animations = res.animations;
    stamped++;
  }

  catalog.version = '2.1.1';
  catalog.updated_at = new Date().toISOString();
  writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + '\n', 'utf8');
  console.log(`STAMP_SMART_GLB ok: stamped ${stamped} / ${catalog.assets.length} GLBs with KHR_physics_rigid_bodies + OMI_physics_body + wishsmith.smart_glb/1.`);
}

main();
