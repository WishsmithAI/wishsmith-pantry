#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * patch_godot_webp.mjs
 * Scans all .glb files in wishsmith-pantry/assets/ and patches Blender 5.2+
 * EXT_texture_webp quirks that cause Godot 4.4.1 GLTFDocument ERR_PARSE_ERROR:
 *   1. Orphan textures[] with missing images[] -> strip textures & texture refs.
 *   2. textures[i].extensions.EXT_texture_webp.source without textures[i].source -> copy source.
 * Also refreshes sha256 & size_bytes in catalog.json for any patched files.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const assetsDir = path.join(root, 'assets');
const catalogPath = path.join(root, 'catalog.json');

function walkGlb(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkGlb(p, out);
    else if (ent.isFile() && ent.name.toLowerCase().endsWith('.glb')) out.push(p);
  }
  return out;
}

function patchGlbBuffer(buf) {
  if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67) return null;
  const jsonLen = buf.readUInt32LE(12);
  const jsonType = buf.readUInt32LE(16);
  if (jsonType !== 0x4e4f534a) return null;

  const jsonStart = 20;
  const jsonEnd = jsonStart + jsonLen;
  const gltf = JSON.parse(buf.subarray(jsonStart, jsonEnd).toString('utf8'));
  const rest = buf.subarray(jsonEnd);

  let changed = false;
  const hasImages = Array.isArray(gltf.images) && gltf.images.length > 0;

  if (Array.isArray(gltf.textures)) {
    if (!hasImages) {
      delete gltf.textures;
      if (Array.isArray(gltf.materials)) {
        for (const m of gltf.materials) {
          if (m.pbrMetallicRoughness) {
            delete m.pbrMetallicRoughness.baseColorTexture;
            delete m.pbrMetallicRoughness.metallicRoughnessTexture;
          }
          delete m.normalTexture;
          delete m.occlusionTexture;
          delete m.emissiveTexture;
        }
      }
      if (Array.isArray(gltf.extensionsUsed)) {
        gltf.extensionsUsed = gltf.extensionsUsed.filter((e) => e !== 'EXT_texture_webp');
        if (!gltf.extensionsUsed.length) delete gltf.extensionsUsed;
      }
      if (Array.isArray(gltf.extensionsRequired)) {
        gltf.extensionsRequired = gltf.extensionsRequired.filter((e) => e !== 'EXT_texture_webp');
        if (!gltf.extensionsRequired.length) delete gltf.extensionsRequired;
      }
      changed = true;
    } else {
      for (const tex of gltf.textures) {
        if (tex.source === undefined && tex.extensions?.EXT_texture_webp?.source !== undefined) {
          tex.source = tex.extensions.EXT_texture_webp.source;
          changed = true;
        }
      }
    }
  }

  if (!changed) return null;

  let jsonBytes = Buffer.from(JSON.stringify(gltf), 'utf8');
  const pad = (4 - (jsonBytes.length % 4)) % 4;
  if (pad) jsonBytes = Buffer.concat([jsonBytes, Buffer.alloc(pad, 0x20)]);

  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0); // glTF
  header.writeUInt32LE(2, 4); // version 2
  header.writeUInt32LE(20 + jsonBytes.length + rest.length, 8);
  header.writeUInt32LE(jsonBytes.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16); // JSON
  return Buffer.concat([header, jsonBytes, rest]);
}

const files = walkGlb(assetsDir);
let patched = 0;
let checked = 0;

for (const f of files) {
  checked++;
  const buf = fs.readFileSync(f);
  const out = patchGlbBuffer(buf);
  if (out) {
    fs.writeFileSync(f, out);
    patched++;
  }
}

console.log(`Checked ${checked} GLBs, patched ${patched} for Godot 4.4.1 EXT_texture_webp compatibility.`);

if (patched > 0 && fs.existsSync(catalogPath)) {
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  let updated = 0;
  for (const item of catalog.assets || []) {
    const rel = item.glb_path || item.file;
    if (!rel) continue;
    const full = path.join(root, rel);
    if (!fs.existsSync(full)) continue;
    const buf = fs.readFileSync(full);
    const sha = crypto.createHash('sha256').update(buf).digest('hex');
    if (item.sha256 !== sha || item.size_bytes !== buf.length) {
      item.sha256 = sha;
      item.size_bytes = buf.length;
      updated++;
    }
  }
  fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + '\n', 'utf8');
  console.log(`Updated ${updated} sha256/size entries in catalog.json.`);
}
