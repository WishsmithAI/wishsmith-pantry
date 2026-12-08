#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Wishsmith Pantry — Automated Colab GPU Forge Drop Ingestor
 * Scans WISHSMITH_FORGE_DROPS (default: .wishsmith-cache/bus/drops/pantry/) for newly minted
 * MIT-licensed TRELLIS.2 + UniRig .glb animals/props, normalizes them through Blender Headless
 * (ZERO Draco, ZERO quantization, embedded WebP, grounded y=0, <=2500 tris, 256x256 thumbnail),
 * merges them into catalog.json + CATALOG.html, and audits with wishsmith pantry-check.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const RAW_DIR = join(ROOT, 'raw');
const DROP_DIR = process.env.WISHSMITH_FORGE_DROPS || '';

function main() {
  if (!DROP_DIR || !existsSync(DROP_DIR)) {
    console.log('INGEST_FORGE: No drop directory configured or found; nothing to ingest.');
    return;
  }
  const files = readdirSync(DROP_DIR).filter((f) => /\.(glb|gltf|fbx)$/i.test(f));
  if (files.length === 0) {
    console.log('INGEST_FORGE: Drop directory empty; waiting for Session 2 Colab GPU Forge drops.');
    return;
  }

  mkdirSync(RAW_DIR, { recursive: true });
  const queuePath = join(ROOT, 'forge_queue.json');
  const queue = existsSync(queuePath) ? JSON.parse(readFileSync(queuePath, 'utf8')).items || [] : [];
  const qMap = new Map(queue.map((x) => [x.id, x]));

  const allPath = join(RAW_DIR, 'all_sources.json');
  const existing = existsSync(allPath) ? JSON.parse(readFileSync(allPath, 'utf8')) : [];
  const byId = new Map(existing.map((x) => [x.id, x]));

  let added = 0;
  for (const f of files) {
    const id = basename(f, extname(f)).toLowerCase().replace(/[^a-z0-9_]+/g, '_');
    const dest = join(RAW_DIR, f);
    copyFileSync(join(DROP_DIR, f), dest);
    const spec = qMap.get(id) || {};
    byId.set(id, {
      id,
      category: spec.category || 'animals',
      rawFile: f,
      source_url: 'https://github.com/WishsmithAI/wishsmith-pantry',
      source: 'Wishsmith Colab GPU 3D Forge (FLUX.1-schnell -> TRELLIS.2-4B -> UniRig, MIT)',
      license: 'MIT',
      target_height_m: spec.target_height_m || 0.85,
      tags: [...new Set([...(spec.tags || ['animal', 'living']), 'trellis2', 'pbr', 'forged'])],
    });
    added++;
    console.log(`[FORGE INGEST] Staged ${id} from ${f}`);
  }

  writeFileSync(allPath, JSON.stringify([...byId.values()], null, 2));
  console.log(`Staged ${added} forged asset(s). Running build_pantry.mjs...`);
  const res = spawnSync('node', [join(ROOT, 'scripts', 'build_pantry.mjs')], { stdio: 'inherit' });
  process.exit(res.status ?? 0);
}

main();
