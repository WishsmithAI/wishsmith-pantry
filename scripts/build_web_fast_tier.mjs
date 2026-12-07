// SPDX-License-Identifier: Apache-2.0
/**
 * Emits Meshopt-compressed Web sidecar `.web.glb` assets under `packs/web_fast/`
 * while leaving all canonical 643 `assets/*.glb` files 100% untouched & Godot 4.4.1 safe.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const PANTRY_ROOT = resolve(import.meta.dirname, '..');
const TOOLS_NM = resolve(PANTRY_ROOT, '..', '_foundry_runtime', 'tools', 'node_modules');
const OUT_DIR = join(PANTRY_ROOT, 'packs', 'web_fast');

async function loadGltfTransform() {
  const core = await import(pathToFileURL(join(TOOLS_NM, '@gltf-transform/core/dist/index.js')).href);
  const exts = await import(pathToFileURL(join(TOOLS_NM, '@gltf-transform/extensions/dist/index.js')).href);
  const funcs = await import(pathToFileURL(join(TOOLS_NM, '@gltf-transform/functions/dist/index.js')).href);
  const meshoptMod = await import(pathToFileURL(join(TOOLS_NM, 'meshoptimizer/meshopt_encoder.js')).href);
  const MeshoptEncoder = meshoptMod.MeshoptEncoder || meshoptMod.default;
  await MeshoptEncoder.ready;
  return { ...core, ...exts, ...funcs, MeshoptEncoder };
}

export async function buildWebFastTier({ limit = 64 } = {}) {
  mkdirSync(OUT_DIR, { recursive: true });
  const cat = JSON.parse(readFileSync(join(PANTRY_ROOT, 'catalog.json'), 'utf8'));
  const { NodeIO, ALL_EXTENSIONS, EXTMeshoptCompression, meshopt, dedup, prune, MeshoptEncoder } = await loadGltfTransform();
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

  for (const asset of targetAssets) {
    const srcGlb = join(PANTRY_ROOT, asset.glb_path);
    if (!existsSync(srcGlb)) { skipped++; continue; }
    const origBytes = readFileSync(srcGlb).length;
    try {
      const doc = await io.read(srcGlb);
      await doc.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
      const buf = await io.writeBinary(doc);
      // Verify glTF binary magic header
      if (Buffer.from(buf).toString('ascii', 0, 4) !== 'glTF') throw new Error('Invalid GLB header');
      const outFile = `${asset.id}.web.glb`;
      writeFileSync(join(OUT_DIR, outFile), buf);
      totalOrig += origBytes;
      totalFast += buf.byteLength;
      built++;
      entries[asset.id] = {
        file: `packs/web_fast/${outFile}`,
        original_bytes: origBytes,
        web_fast_bytes: buf.byteLength,
        ratio: Number((buf.byteLength / Math.max(1, origBytes)).toFixed(3)),
        meshopt: true,
      };
    } catch {
      skipped++;
    }
  }

  const manifest = {
    schema: 'wishsmith.pantry_web_fast/1',
    updated_ts: new Date().toISOString(),
    built_count: built,
    skipped_count: skipped,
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
  const limit = limIdx !== -1 ? Number(process.argv[limIdx + 1] || 64) : 64;
  const res = await buildWebFastTier({ limit });
  console.log('WEB_FAST_TIER_OK', JSON.stringify({
    built: res.built_count,
    skipped: res.skipped_count,
    total_original_mb: (res.total_original_bytes / 1048576).toFixed(2),
    total_fast_mb: (res.total_web_fast_bytes / 1048576).toFixed(2),
    ratio: res.overall_ratio,
  }));
}
