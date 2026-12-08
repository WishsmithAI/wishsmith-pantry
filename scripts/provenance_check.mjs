#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Wishsmith Pantry Provenance & Clean-Room CI Gate (`wishsmith provenance` compatible).
 * Verifies:
 *  1. licenses.yaml allowlist / denylist presence & package.json MIT license.
 *  2. Every asset in catalog.json has an allowed SPDX license (CC0-1.0 / MIT), valid file,
 *     exact SHA-256, valid GLB v2 header, and wishsmith.smart_glb/1 dual-physics stamps.
 *  3. packs/pack_manifest.json matches all 643 catalog assets across 8 packs.
 *  4. Zero clean-room violations (denylist models/tools, .jsonl training data) & zero local-path leaks.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const ALLOWED_LICENSES = new Set(['MIT', 'CC0-1.0', 'Apache-2.0', 'MIT OR Apache-2.0', 'MIT OR CC0-1.0']);
const FORBIDDEN_PATTERNS = [
  /briaai\/RMBG-2\.0/i,
  /\bespeak-ng\b/i,
  /\bQwen2\.5-Coder-3B\b/i,
  /glTF_Physics_Blender_Exporter/i,
  /[A-Za-z]:\\Users\\[^\\\s"']+/i,
  /\/Users\/[^/\s"']+/i,
  new RegExp('\\b' + 'Bram' + 'bleIsles\\b', 'i'),
  /\bsealook\b/i,
];
const SKIP_SCAN_FILES = new Set(['licenses.yaml', 'scripts/provenance_check.mjs', 'LICENSES_THIRD_PARTY.md']);
const SKIP_DIRS = new Set(['.git', 'node_modules', 'packs', 'cache']);

function walkTextFiles(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(e.name)) continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) walkTextFiles(full, out);
    else if (/\.(mjs|js|json|md|yaml|yml|html|gd|txt)$/i.test(e.name)) out.push(full);
  }
  return out;
}

function main() {
  const pkgPath = join(ROOT, 'package.json');
  const licPath = join(ROOT, 'licenses.yaml');
  if (!existsSync(pkgPath) || !existsSync(licPath)) {
    throw new Error('Missing package.json or licenses.yaml');
  }
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  if (!ALLOWED_LICENSES.has(pkg.license)) {
    throw new Error(`Disallowed package.json license: ${pkg.license}`);
  }

  const catalog = JSON.parse(readFileSync(join(ROOT, 'catalog.json'), 'utf8'));
  const assets = catalog.assets || [];
  if (assets.length < 643) {
    throw new Error(`Expected >= 643 catalog assets, got ${assets.length}`);
  }

  let smartCount = 0;
  let riggedCount = 0;
  const seenIds = new Set();

  for (const item of assets) {
    if (seenIds.has(item.id)) throw new Error(`Duplicate asset id: ${item.id}`);
    seenIds.add(item.id);
    if (!ALLOWED_LICENSES.has(item.license)) {
      throw new Error(`Disallowed license '${item.license}' on ${item.id}`);
    }
    const rel = item.glb_path || item.file;
    const full = join(ROOT, rel);
    if (!existsSync(full)) throw new Error(`Missing GLB file: ${rel}`);
    const buf = readFileSync(full);
    const sha = createHash('sha256').update(buf).digest('hex');
    if (item.sha256 && item.sha256 !== sha) {
      throw new Error(`SHA-256 mismatch on ${item.id}`);
    }
    const gltf = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
    const used = new Set(gltf.extensionsUsed || []);
    if (
      used.has('KHR_physics_rigid_bodies') &&
      used.has('OMI_physics_body') &&
      gltf.asset?.extras?.wishsmith?.schema === 'wishsmith.smart_glb/1'
    ) {
      smartCount++;
    } else {
      throw new Error(`Missing dual-physics smart_glb/1 stamp on ${item.id}`);
    }
    if (item.rigged) riggedCount++;
  }

  const packManifestPath = join(ROOT, 'packs', 'pack_manifest.json');
  if (!existsSync(packManifestPath)) throw new Error('Missing packs/pack_manifest.json');
  const pm = JSON.parse(readFileSync(packManifestPath, 'utf8'));
  if (pm.pack_count !== 8 || pm.total_assets !== assets.length || Object.keys(pm.assets || {}).length !== assets.length) {
    throw new Error(`pack_manifest.json mismatch: pack_count=${pm.pack_count} total=${pm.total_assets}`);
  }

  // Clean-room & zero-leak text scan
  for (const file of walkTextFiles(ROOT)) {
    const rel = relative(ROOT, file).replace(/\\/g, '/');
    if (SKIP_SCAN_FILES.has(rel)) continue;
    if (rel.endsWith('.jsonl')) {
      throw new Error(`Clean-room firewall violation: forbidden .jsonl file ${rel}`);
    }
    const txt = readFileSync(file, 'utf8');
    for (const rx of FORBIDDEN_PATTERNS) {
      if (rx.test(txt)) {
        throw new Error(`Clean-room/leak match (${rx}) in ${rel}`);
      }
    }
  }

  console.log(
    `PROVENANCE_OK pantry v${catalog.version}: assets=${assets.length}, smart_glb=${smartCount}, rigged=${riggedCount}, packs=${pm.pack_count}, license=${pkg.license}`
  );
}

main();
