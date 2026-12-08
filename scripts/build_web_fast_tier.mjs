// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Emits Meshopt-compressed Web sidecar `.web.glb` assets under `packs/web_fast/`
 * while leaving all canonical 643 `assets/*.glb` files 100% untouched & Godot 4.4.1 safe.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const PANTRY_ROOT = resolve(import.meta.dirname, '..');
const TOOLS_NM = resolve(PANTRY_ROOT, '..', '_foundry_runtime', 'tools', 'node_modules');
const OUT_DIR = join(PANTRY_ROOT, 'packs', 'web_fast');
const RUNTIME_FAST_DIR = resolve(PANTRY_ROOT, '..', '_foundry_runtime', 'pantry_web_fast');

const PRESERVED_TOP_EXTS = ['KHR_implicit_shapes', 'OMI_physics_shape', 'KHR_xmp_json_ld'];
const PRESERVED_NODE_EXTS = ['KHR_physics_rigid_bodies', 'OMI_physics_body', 'OMI_physics_shape'];

function parseGlbJson(buf) {
  if (buf.toString('ascii', 0, 4) !== 'glTF') throw new Error('Invalid GLB magic');
  const jsonLen = buf.readUInt32LE(12);
  return JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
}

function packGlbWithJson(gltf, binChunk) {
  const jsonRaw = Buffer.from(JSON.stringify(gltf), 'utf8');
  const padLen = (4 - (jsonRaw.length % 4)) % 4;
  const jsonPadded = padLen ? Buffer.concat([jsonRaw, Buffer.alloc(padLen, 0x20)]) : jsonRaw;
  const hdr = Buffer.alloc(20);
  hdr.write('glTF', 0, 'ascii');
  hdr.writeUInt32LE(2, 4);
  hdr.writeUInt32LE(20 + jsonPadded.length + binChunk.length, 8);
  hdr.writeUInt32LE(jsonPadded.length, 12);
  hdr.writeUInt32LE(0x4e4f534a, 16);
  return Buffer.concat([hdr, jsonPadded, binChunk]);
}

function sanitizeGlbBuf(origBuf) {
  const jsonLen = origBuf.readUInt32LE(12);
  const binChunk = origBuf.subarray(20 + jsonLen);
  const gltf = JSON.parse(origBuf.toString('utf8', 20, 20 + jsonLen));
  const texs = gltf.textures || [];
  let dirty = false;
  const validTex = (idx) => {
    const t = texs[idx];
    return Boolean(t && (t.source !== undefined || t.extensions?.EXT_texture_webp?.source !== undefined));
  };
  for (const m of gltf.materials || []) {
    if (m.normalTexture && !validTex(m.normalTexture.index)) { delete m.normalTexture; dirty = true; }
    if (m.occlusionTexture && !validTex(m.occlusionTexture.index)) { delete m.occlusionTexture; dirty = true; }
    if (m.emissiveTexture && !validTex(m.emissiveTexture.index)) { delete m.emissiveTexture; dirty = true; }
    if (m.pbrMetallicRoughness?.baseColorTexture && !validTex(m.pbrMetallicRoughness.baseColorTexture.index)) {
      delete m.pbrMetallicRoughness.baseColorTexture; dirty = true;
    }
    if (m.pbrMetallicRoughness?.metallicRoughnessTexture && !validTex(m.pbrMetallicRoughness.metallicRoughnessTexture.index)) {
      delete m.pbrMetallicRoughness.metallicRoughnessTexture; dirty = true;
    }
  }
  return dirty ? packGlbWithJson(gltf, binChunk) : origBuf;
}

function reinjectPreservedExtensions(outGlbUint8, srcGltf) {
  const buf = Buffer.from(outGlbUint8);
  const oldJsonLen = buf.readUInt32LE(12);
  const binChunk = buf.subarray(20 + oldJsonLen);
  const gltf = JSON.parse(buf.toString('utf8', 20, 20 + oldJsonLen));

  const used = new Set(gltf.extensionsUsed || []);
  for (const key of PRESERVED_TOP_EXTS) {
    if (srcGltf.extensions?.[key]) {
      gltf.extensions = gltf.extensions || {};
      gltf.extensions[key] = srcGltf.extensions[key];
      used.add(key);
    }
  }
  const srcExtNodes = (srcGltf.nodes || []).map((n, idx) => ({ n, idx })).filter(({ n }) => n.extensions);
  if (srcExtNodes.length > 0 && Array.isArray(gltf.nodes) && gltf.nodes.length > 0) {
    for (const { n, idx } of srcExtNodes) {
      const target = gltf.nodes.find((x) => n.name && x.name === n.name) || gltf.nodes[idx] || gltf.nodes[0];
      for (const key of PRESERVED_NODE_EXTS) {
        if (n.extensions[key]) {
          target.extensions = target.extensions || {};
          target.extensions[key] = n.extensions[key];
          used.add(key);
        }
      }
    }
  }
  if (used.size > 0) gltf.extensionsUsed = [...used];

  return packGlbWithJson(gltf, binChunk);
}

async function loadGltfTransform() {
  const core = await import(pathToFileURL(join(TOOLS_NM, '@gltf-transform/core/dist/index.js')).href);
  const exts = await import(pathToFileURL(join(TOOLS_NM, '@gltf-transform/extensions/dist/index.js')).href);
  const funcs = await import(pathToFileURL(join(TOOLS_NM, '@gltf-transform/functions/dist/index.js')).href);
  const reqTools = createRequire(resolve(TOOLS_NM, '..', 'package.json'));
  const sharp = reqTools('sharp');
  const meshoptMod = await import(pathToFileURL(join(TOOLS_NM, 'meshoptimizer/meshopt_encoder.js')).href);
  const MeshoptEncoder = meshoptMod.MeshoptEncoder || meshoptMod.default;
  await MeshoptEncoder.ready;
  return { ...core, ...exts, ...funcs, MeshoptEncoder, sharp };
}

export async function buildWebFastTier({ limit = 64, outDir = null } = {}) {
  const destDir = outDir || (limit === 0 ? RUNTIME_FAST_DIR : OUT_DIR);
  mkdirSync(OUT_DIR, { recursive: true });
  mkdirSync(destDir, { recursive: true });
  const cat = JSON.parse(readFileSync(join(PANTRY_ROOT, 'catalog.json'), 'utf8'));
  const { NodeIO, ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP, meshopt, dedup, prune, MeshoptEncoder, sharp } = await loadGltfTransform();
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

  // Prioritize all rigged/animated GLBs + top representative assets across categories
  const sorted = [...(cat.assets || [])].sort((a, b) => {
    const scoreA = (a.rigged ? 2 : 0) + ((a.embedded_animations?.length || 0) > 0 ? 4 : 0);
    const scoreB = (b.rigged ? 2 : 0) + ((b.embedded_animations?.length || 0) > 0 ? 4 : 0);
    if (scoreB !== scoreA) return scoreB - scoreA;
    return (b.bytes || 0) - (a.bytes || 0);
  });
  const targetAssets = limit > 0 ? sorted.slice(0, limit) : sorted;

  const entries = {};
  let totalOrig = 0;
  let totalFast = 0;
  let built = 0;
  let skipped = 0;
  let physicsPreserved = 0;
  let texturesCompressed = 0;

  for (const asset of targetAssets) {
    const srcGlb = join(PANTRY_ROOT, asset.glb_path);
    if (!existsSync(srcGlb)) { skipped++; continue; }
    const origBuf = readFileSync(srcGlb);
    const origBytes = origBuf.length;
    try {
      const srcGltf = parseGlbJson(origBuf);
      const cleanBuf = sanitizeGlbBuf(origBuf);
      const doc = await io.readBinary(new Uint8Array(cleanBuf));
      for (const tex of doc.getRoot().listTextures()) {
        const img = tex.getImage();
        if (!img) continue;
        try {
          const meta = await sharp(Buffer.from(img)).metadata();
          if ((meta.width || 0) > 512 || (meta.height || 0) > 512 || tex.getMimeType() !== 'image/webp') {
            const webpBuf = await sharp(Buffer.from(img))
              .resize({ width: 512, height: 512, fit: 'inside', withoutEnlargement: true })
              .webp({ quality: 82 })
              .toBuffer();
            if (webpBuf.length < img.byteLength) {
              tex.setImage(new Uint8Array(webpBuf)).setMimeType('image/webp');
              texturesCompressed++;
            }
          }
        } catch {}
      }
      if (texturesCompressed > 0 && !doc.getRoot().listExtensionsUsed().some((e) => e.extensionName === 'EXT_texture_webp')) {
        doc.createExtension(EXTTextureWebP).setRequired(false);
      }
      await doc.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
      const rawOut = await io.writeBinary(doc);
      const buf = reinjectPreservedExtensions(rawOut, srcGltf);
      const outGltf = parseGlbJson(buf);
      const hasPhys = (outGltf.extensionsUsed || []).some((e) => e.startsWith('OMI_physics_'));
      if (hasPhys) physicsPreserved++;

      const outFile = `${asset.id}.web.glb`;
      writeFileSync(join(destDir, outFile), buf);
      totalOrig += origBytes;
      totalFast += buf.byteLength;
      built++;
      entries[asset.id] = {
        file: limit === 0 ? outFile : `packs/web_fast/${outFile}`,
        original_bytes: origBytes,
        web_fast_bytes: buf.byteLength,
        ratio: Number((buf.byteLength / Math.max(1, origBytes)).toFixed(3)),
        meshopt: true,
        omi_physics_preserved: hasPhys,
      };
    } catch {
      skipped++;
    }
  }

  const manifest = {
    schema: 'wishsmith.pantry_web_fast/2',
    updated_ts: new Date().toISOString(),
    output_location: limit === 0 ? 'release_v2.4.0/pantry_web_fast_643.tar.zst' : 'packs/web_fast',
    built_count: built,
    skipped_count: skipped,
    physics_preserved_count: physicsPreserved,
    textures_compressed_count: texturesCompressed,
    total_original_bytes: totalOrig,
    total_web_fast_bytes: totalFast,
    overall_ratio: Number((totalFast / Math.max(1, totalOrig)).toFixed(3)),
    assets: entries,
  };
  writeFileSync(join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return manifest;
}

if (process.argv[1]?.endsWith('build_web_fast_tier.mjs')) {
  const limIdx = process.argv.indexOf('--limit');
  const limit = limIdx !== -1 ? Number(process.argv[limIdx + 1] ?? 64) : 64;
  const res = await buildWebFastTier({ limit });
  console.log('WEB_FAST_TIER_OK', JSON.stringify({
    built: res.built_count,
    skipped: res.skipped_count,
    physics_preserved: res.physics_preserved_count,
    textures_compressed: res.textures_compressed_count,
    total_original_mb: (res.total_original_bytes / 1048576).toFixed(2),
    total_fast_mb: (res.total_web_fast_bytes / 1048576).toFixed(2),
    ratio: res.overall_ratio,
  }));
}
