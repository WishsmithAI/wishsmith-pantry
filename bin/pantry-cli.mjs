#!/usr/bin/env node
/**
 * Wishsmith Pantry CLI (`node bin/pantry-cli.mjs <search|info|add> ...`)
 * Lets developers or AI agents search 523+ verified zero-Draco CC0/MIT .glb assets
 * and copy any asset + thumbnail + license spec straight into their project in 1 command.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const catalog = JSON.parse(readFileSync(join(ROOT, 'catalog.json'), 'utf8'));

const [cmd, arg1, arg2] = process.argv.slice(2);

if (!cmd || cmd === '--help' || cmd === '-h') {
  console.log(`Wishsmith Pantry CLI v${catalog.version} (${catalog.assets.length} verified CC0/MIT .glb assets)
Usage:
  node bin/pantry-cli.mjs search <query>
  node bin/pantry-cli.mjs info <asset_id>
  node bin/pantry-cli.mjs add <asset_id> [target_dir=./assets]`);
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

console.error(`Unknown command: ${cmd}`);
process.exit(1);
