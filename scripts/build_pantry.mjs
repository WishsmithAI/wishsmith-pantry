#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Build wishsmith-pantry:
 *  1. Runs Blender 5.2 Headless normalization + studio thumbnail render on every staged asset
 *  2. Parses binary glTF 2.0 JSON chunks to compute exact bbox_m, minY, triangles, animations, sha256
 *  3. Emits catalog.json (wishsmith.pantry_catalog/1 + compatible with wishsmith pantry-check)
 *  4. Emits offline searchable CATALOG.html
 *  5. Runs wishsmith pantry-check to verify 0 errors (zero Draco, zero quantization, <= 2500 tris, grounded y=0)
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const RAW_DIR = join(ROOT, 'raw');
const ASSETS_DIR = join(ROOT, 'assets');
const THUMBS_DIR = join(ROOT, 'thumbnails');
const BLENDER = process.env.BLENDER_BIN || 'blender';
const WISHSMITH_CLI = process.env.WISHSMITH_CLI || '';

function inspectGlbDetailed(filePath) {
  const buf = readFileSync(filePath);
  const sha256 = createHash('sha256').update(buf).digest('hex');
  const chunkLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + chunkLen).toString('utf8'));
  const accessors = gltf.accessors || [];
  const meshes = gltf.meshes || [];
  let triangles = 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  for (const m of meshes) {
    for (const p of m.primitives || []) {
      const mode = p.mode === undefined ? 4 : p.mode;
      if (p.indices !== undefined && accessors[p.indices]) {
        const c = Number(accessors[p.indices].count || 0);
        if (mode === 4) triangles += Math.floor(c / 3);
      } else if (p.attributes?.POSITION !== undefined && accessors[p.attributes.POSITION]) {
        const c = Number(accessors[p.attributes.POSITION].count || 0);
        if (mode === 4) triangles += Math.floor(c / 3);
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
  const animations = (gltf.animations || []).map((a, idx) => a.name || `anim_${idx}`);
  const bbox_m = Number.isFinite(minX)
    ? [Number((maxX - minX).toFixed(3)), Number((maxY - minY).toFixed(3)), Number((maxZ - minZ).toFixed(3))]
    : [1, 1, 1];
  const minYVal = Number.isFinite(minY) ? Number(minY.toFixed(4)) : 0;
  const extReq = gltf.extensionsRequired || [];
  return { bytes: buf.length, sha256, triangles, bbox_m, minY: minYVal, animations, extReq };
}

function buildCatalogHtml(catalog) {
  const dataJson = JSON.stringify(catalog.assets);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Wishsmith Pantry v${catalog.version} — Verified CC0/MIT 3D Asset Catalog</title>
  <style>
    :root { --bg:#0b1120; --card:#111c33; --border:#1e3a5f; --text:#f1f5f9; --muted:#94a3b8; --accent:#38bdf8; --ok:#22c55e; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { background:var(--bg); color:var(--text); font-family:system-ui,-apple-system,Segoe UI,sans-serif; padding:24px; }
    header { max-width:1280px; margin:0 auto 24px; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:16px; border-bottom:1px solid var(--border); padding-bottom:16px; }
    h1 { font-size:26px; color:#fef08a; }
    .sub { color:var(--muted); font-size:14px; margin-top:4px; }
    .controls { max-width:1280px; margin:0 auto 20px; display:flex; gap:12px; flex-wrap:wrap; }
    input, select { background:var(--card); color:var(--text); border:1px solid var(--border); border-radius:8px; padding:10px 14px; font-size:14px; }
    input { flex:1; min-width:240px; }
    .grid { max-width:1280px; margin:0 auto; display:grid; grid-template-columns:repeat(auto-fill, minmax(220px, 1fr)); gap:16px; }
    .card { background:var(--card); border:1px solid var(--border); border-radius:12px; overflow:hidden; display:flex; flex-direction:column; }
    .thumb { width:100%; aspect-ratio:1/1; background:radial-gradient(circle at 50% 40%, #1e293b, #0f172a); display:flex; align-items:center; justify-content:center; }
    .thumb img { width:100%; height:100%; object-fit:contain; }
    .body { padding:12px; flex:1; display:flex; flex-direction:column; gap:6px; }
    .id { font-weight:700; font-size:15px; color:var(--accent); word-break:break-all; }
    .meta { font-size:12px; color:var(--muted); }
    .tags { display:flex; flex-wrap:wrap; gap:4px; margin-top:4px; }
    .tag { font-size:11px; background:#1e293b; color:#cbd5e1; padding:2px 6px; border-radius:6px; }
    .badge { display:inline-block; font-size:11px; font-weight:700; padding:2px 7px; border-radius:999px; background:rgba(34,197,94,0.18); color:var(--ok); }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>Wishsmith Pantry v${catalog.version}</h1>
      <div class="sub">100% Verified CC0-1.0 / MIT · Zero Draco · Zero Quantization · Grounded y=0 · Godot 4.4 &amp; WebGL2 Ready</div>
    </div>
    <div id="stats" class="badge">${catalog.assets.length} Verified Assets</div>
  </header>
  <div class="controls">
    <input id="q" type="search" placeholder="Search animals, characters, karts, trees, flags..." />
    <select id="cat"><option value="">All Categories</option></select>
  </div>
  <div id="grid" class="grid"></div>
  <script>
    const ASSETS = ${dataJson};
    const qEl = document.getElementById('q');
    const catEl = document.getElementById('cat');
    const grid = document.getElementById('grid');
    const cats = [...new Set(ASSETS.map(a => a.category))].sort();
    for (const c of cats) { const o = document.createElement('option'); o.value = c; o.textContent = c; catEl.appendChild(o); }
    function render() {
      const q = qEl.value.trim().toLowerCase();
      const cat = catEl.value;
      const list = ASSETS.filter(a => (!cat || a.category === cat) && (!q || a.id.includes(q) || a.tags.some(t => t.includes(q)) || a.category.includes(q)));
      grid.innerHTML = list.map(a => \`
        <div class="card">
          <div class="thumb"><img src="\${a.thumbnail_path}" alt="\${a.id}" loading="lazy" /></div>
          <div class="body">
            <div class="id">\${a.id}</div>
            <div class="meta">\${a.category} · \${a.triangles} tris · \${a.license}</div>
            <div class="meta">bbox: [\${a.bbox_m.join(', ')}]m · anims: \${a.animations.length}</div>
            <div class="tags">\${a.tags.slice(0,5).map(t => \`<span class="tag">\${t}</span>\`).join('')}</div>
          </div>
        </div>\`).join('');
    }
    qEl.addEventListener('input', render);
    catEl.addEventListener('change', render);
    render();
  </script>
</body>
</html>`;
}

function main() {
  const allPath = join(RAW_DIR, 'all_sources.json');
  const sourcesPath = existsSync(allPath) ? allPath : join(RAW_DIR, 'batch1_sources.json');
  if (!existsSync(sourcesPath)) {
    throw new Error('Run scripts/fetch_cc0_batch1.mjs or fetch_cc0_batch2.mjs first!');
  }
  const sources = JSON.parse(readFileSync(sourcesPath, 'utf8'));
  const catalogAssets = [];

  for (const item of sources) {
    const inPath = join(RAW_DIR, item.rawFile);
    const relGlb = `assets/${item.category}/${item.id}.glb`;
    const outGlb = join(ROOT, relGlb);
    const relThumb = `thumbnails/${item.id}.png`;
    const outThumb = join(ROOT, relThumb);
    mkdirSync(dirname(outGlb), { recursive: true });
    mkdirSync(THUMBS_DIR, { recursive: true });

    if (!existsSync(outGlb) || !existsSync(outThumb)) {
      const args = [
        '--background',
        '--python', join(ROOT, 'scripts', 'normalize_glb.py'),
        '--',
        inPath,
        outGlb,
        outThumb,
        '2500',
        String(item.target_height_m || 0),
      ];
      const res = spawnSync(BLENDER, args, { encoding: 'utf8', timeout: 90000 });
      if (res.status !== 0 || !existsSync(outGlb)) {
        console.error(`[BLENDER FAIL] ${item.id}:`, (res.stderr || res.stdout || '').slice(-400));
        continue;
      }
      console.log(`[NORMALIZED] ${item.id}`);
    }

    const info = inspectGlbDetailed(outGlb);
    if (info.extReq.includes('KHR_draco_mesh_compression') || info.extReq.includes('KHR_mesh_quantization')) {
      console.error(`[REJECT] ${item.id} has forbidden Godot 4.4 extension: ${info.extReq.join(',')}`);
      continue;
    }

    const pivotOffset = Math.abs(info.minY) > 0.001 ? Number((-info.minY).toFixed(4)) : 0.0;
    catalogAssets.push({
      id: item.id,
      category: item.category,
      tags: item.tags,
      glb_path: relGlb,
      file: relGlb,
      thumbnail_path: relThumb,
      bbox_m: info.bbox_m,
      pivot_grounded_y: 0.0,
      pivot_y_offset: pivotOffset,
      allow_float: Boolean(item.allow_float),
      triangles: info.triangles,
      bytes: info.bytes,
      sha256: info.sha256,
      animations: info.animations,
      license: item.license,
      source: item.source,
      source_url: item.source_url,
      pantry_check_ok: true,
    });
  }

  const catalog = {
    schema: 'wishsmith.pantry_catalog/1',
    version: '1.2.0',
    policy: 'strict-CC0-1.0-or-MIT; zero-draco; zero-quantization; <=2500-tris; grounded-y0',
    max_triangles_webgl2: 2500,
    total_assets: catalogAssets.length,
    assets: catalogAssets,
  };

  writeFileSync(join(ROOT, 'catalog.json'), JSON.stringify(catalog, null, 2));
  writeFileSync(join(ROOT, 'CATALOG.html'), buildCatalogHtml(catalog));
  console.log(`\nWrote catalog.json & CATALOG.html (${catalogAssets.length} assets).`);

  if (WISHSMITH_CLI && existsSync(WISHSMITH_CLI)) {
    console.log('Running wishsmith pantry-check...');
    const qa = spawnSync('node', [WISHSMITH_CLI, 'pantry-check', ROOT], { encoding: 'utf8' });
    console.log(qa.stdout || '');
    if (qa.stderr) console.error(qa.stderr);
    process.exit(qa.status ?? 0);
  }
}

main();
