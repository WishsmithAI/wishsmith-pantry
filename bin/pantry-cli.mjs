#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Wishsmith Pantry CLI (`node bin/pantry-cli.mjs <search|info|add|range|stream> ...`)
 * Lets developers or AI agents search verified zero-Draco CC0/MIT .glb assets,
 * inspect HTTP Range-206 pack descriptors, and stream or copy assets straight into a project.
 */
import { createHash } from 'node:crypto';
import { closeSync, copyFileSync, existsSync, mkdirSync, openSync, readFileSync, readSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const PACK_MANIFEST_PATH = join(ROOT, 'packs', 'pack_manifest.json');
const RAW_PACKS_BASE_URL = 'https://raw.githubusercontent.com/WishsmithAI/wishsmith-pantry/main/packs/';
const catalog = JSON.parse(readFileSync(join(ROOT, 'catalog.json'), 'utf8'));

function loadPackManifest() {
  if (!existsSync(PACK_MANIFEST_PATH)) {
    throw new Error(`Pack manifest not found: ${PACK_MANIFEST_PATH}`);
  }
  return JSON.parse(readFileSync(PACK_MANIFEST_PATH, 'utf8'));
}

function buildRangeDescriptor(id, catalogAsset, manifest) {
  const entry = manifest?.assets?.[id];
  if (!entry || typeof entry.pack !== 'string') return null;
  const byteStart = Number(entry.byte_offset);
  const byteLength = Number(entry.byte_length);
  if (!Number.isFinite(byteStart) || !Number.isFinite(byteLength) || byteLength <= 0) return null;
  const byteEnd = byteStart + byteLength - 1;
  return {
    id,
    license: entry.license || catalogAsset?.license || null,
    size: byteLength,
    pack_file: entry.pack,
    byte_start: byteStart,
    byte_end: byteEnd,
    byte_length: byteLength,
    range_header: `bytes=${byteStart}-${byteEnd}`,
    sha256: entry.sha256,
    raw_url: `${RAW_PACKS_BASE_URL}${entry.pack}`,
  };
}

const [cmd, arg1, arg2] = process.argv.slice(2);

if (!cmd || cmd === '--help' || cmd === '-h') {
  console.log(`Wishsmith Pantry CLI v${catalog.version} (${catalog.assets.length} verified CC0/MIT .glb assets)
Usage:
  node bin/pantry-cli.mjs search <query>
  node bin/pantry-cli.mjs info <asset_id>
  node bin/pantry-cli.mjs add <asset_id> [target_dir=./assets]
  node bin/pantry-cli.mjs range <asset_id>
  node bin/pantry-cli.mjs stream <asset_id> [out.glb]`);
  process.exit(0);
}

if (cmd === 'search') {
  const q = String(arg1 || '').toLowerCase();
  const hits = catalog.assets.filter((a) => !q || a.id.includes(q) || a.category.includes(q) || (a.tags || []).some((t) => t.includes(q)));
  for (const a of hits.slice(0, 25)) {
    console.log(`${a.id.padEnd(32)} | ${a.category.padEnd(13)} | ${a.license.padEnd(7)} | ${String(a.triangles).padStart(4)} tris | [${a.bbox_m.join(', ')}]m`);
  }
  console.log(`\n${hits.length} match(es) out of ${catalog.assets.length} assets.`);
  process.exit(0);
}

if (cmd === 'info') {
  const a = catalog.assets.find((x) => x.id === arg1);
  if (!a) { console.error(`Asset not found: ${arg1}`); process.exit(1); }
  console.log(JSON.stringify(a, null, 2));
  process.exit(0);
}

if (cmd === 'add') {
  const a = catalog.assets.find((x) => x.id === arg1);
  if (!a) { console.error(`Asset not found: ${arg1}`); process.exit(1); }
  const outDir = resolve(arg2 || './assets');
  mkdirSync(outDir, { recursive: true });
  const srcGlb = join(ROOT, a.glb_path);
  const dstGlb = join(outDir, `${a.id}.glb`);
  copyFileSync(srcGlb, dstGlb);
  const srcThumb = join(ROOT, a.thumbnail_path || '');
  if (existsSync(srcThumb)) copyFileSync(srcThumb, join(outDir, `${a.id}.png`));
  writeFileSync(join(outDir, `${a.id}.pantry.json`), JSON.stringify(a, null, 2));
  console.log(`ADDED ${a.id} -> ${dstGlb} (${a.license}, ${a.triangles} tris, zero-Draco, grounded y=0)`);
  process.exit(0);
}

if (cmd === 'range') {
  if (!arg1) {
    console.error('Usage: node bin/pantry-cli.mjs range <asset_id>');
    process.exit(1);
  }
  const catalogAsset = catalog.assets.find((x) => x.id === arg1);
  const manifest = loadPackManifest();
  const desc = buildRangeDescriptor(arg1, catalogAsset, manifest);
  if (!desc) {
    console.error(`Asset not found in pack_manifest.json: ${arg1}`);
    process.exit(1);
  }
  console.log(JSON.stringify(desc, null, 2));
  process.exit(0);
}

if (cmd === 'stream') {
  if (!arg1) {
    console.error('Usage: node bin/pantry-cli.mjs stream <asset_id> [out.glb]');
    process.exit(1);
  }
  const catalogAsset = catalog.assets.find((x) => x.id === arg1);
  const manifest = loadPackManifest();
  const desc = buildRangeDescriptor(arg1, catalogAsset, manifest);
  if (!desc) {
    console.error(`Asset not found in pack_manifest.json: ${arg1}`);
    process.exit(1);
  }
  const packPath = join(ROOT, 'packs', desc.pack_file);
  if (!existsSync(packPath)) {
    console.error(`Pack file not found: ${packPath}`);
    process.exit(1);
  }

  const buf = Buffer.allocUnsafe(desc.byte_length);
  const fd = openSync(packPath, 'r');
  try {
    let totalRead = 0;
    while (totalRead < desc.byte_length) {
      const n = readSync(fd, buf, totalRead, desc.byte_length - totalRead, desc.byte_start + totalRead);
      if (n <= 0) break;
      totalRead += n;
    }
    if (totalRead !== desc.byte_length) {
      console.error(`Short read for ${arg1}: expected ${desc.byte_length} bytes, got ${totalRead}`);
      process.exit(1);
    }
  } finally {
    closeSync(fd);
  }

  if (buf.length < 4 || buf.subarray(0, 4).toString('ascii') !== 'glTF') {
    console.error(`Invalid GLB magic header for ${arg1} (expected 'glTF')`);
    process.exit(1);
  }

  const actualSha256 = createHash('sha256').update(buf).digest('hex');
  if (desc.sha256 && actualSha256 !== desc.sha256) {
    console.error(`SHA-256 mismatch vs pack_manifest for ${arg1}: expected ${desc.sha256}, got ${actualSha256}`);
    process.exit(1);
  }
  if (catalogAsset?.sha256 && actualSha256 !== catalogAsset.sha256) {
    console.error(`SHA-256 mismatch vs catalog.json for ${arg1}: expected ${catalogAsset.sha256}, got ${actualSha256}`);
    process.exit(1);
  }

  const outPath = resolve(arg2 || `./${arg1}.glb`);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, buf);
  console.log(`STREAMED ${arg1} -> ${outPath} (${desc.byte_length} bytes, ${desc.pack_file} ${desc.range_header}, sha256=${actualSha256}, glTF OK)`);
  process.exit(0);
}

console.error(`Unknown command: ${cmd}`);
process.exit(1);
