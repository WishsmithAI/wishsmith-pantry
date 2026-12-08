#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Wishsmith Pantry — Interactive 360° 3D <model-viewer> Studio Catalog Generator
 * Rebuilds CATALOG.html from catalog.json with:
 *  - Instant search, category pills, license filter (All / CC0-1.0 / MIT Forged PBR)
 *  - Click any of the 523+ cards to open an interactive 360° rotatable 3D <model-viewer> modal (+ AR support)
 *  - 1-click Copy Godot 4 GDScript / Three.js / MCP JSON snippet + direct .glb download
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const catalog = JSON.parse(readFileSync(join(ROOT, 'catalog.json'), 'utf8'));
const matPath = join(ROOT, 'materials.json');
const matData = existsSync(matPath) ? JSON.parse(readFileSync(matPath, 'utf8')) : { materials: [], hdris: [] };
const packManifestPath = join(ROOT, 'packs', 'pack_manifest.json');
const packManifest = existsSync(packManifestPath) ? JSON.parse(readFileSync(packManifestPath, 'utf8')) : { assets: {} };
const rangeMap = {};
for (const [id, info] of Object.entries(packManifest.assets || {})) {
  rangeMap[id] = {
    pack: info.pack,
    offset: info.byte_offset ?? info.offset,
    bytes: info.byte_length ?? info.bytes,
    sha256: info.sha256
  };
}

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Wishsmith Pantry v${catalog.version} — ${catalog.assets.length} Interactive 3D CC0/MIT Assets</title>
  <script type="module" src="https://ajax.googleapis.com/ajax/libs/model-viewer/4.0.0/model-viewer.min.js"></script>
  <style>
    :root { --bg:#070b14; --card:#111827; --panel:#0f172a; --border:#1f2937; --text:#f8fafc; --muted:#94a3b8; --accent:#38bdf8; --gold:#facc15; --ok:#22c55e; --mit:#c084fc; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { background:var(--bg); color:var(--text); font-family:system-ui,-apple-system,Segoe UI,sans-serif; padding:24px; }
    header { max-width:1360px; margin:0 auto 20px; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:14px; border-bottom:1px solid var(--border); padding-bottom:16px; }
    h1 { font-size:30px; color:var(--gold); letter-spacing:-0.02em; }
    .sub { color:var(--muted); font-size:14px; margin-top:4px; }
    .badges { display:flex; gap:8px; flex-wrap:wrap; }
    .pill { font-size:12px; font-weight:700; padding:6px 12px; border-radius:999px; background:rgba(34,197,94,0.16); color:var(--ok); border:1px solid rgba(34,197,94,0.35); }
    .pill.mit { background:rgba(192,132,252,0.16); color:var(--mit); border-color:rgba(192,132,252,0.35); }
    .controls { max-width:1360px; margin:0 auto 14px; display:flex; gap:10px; flex-wrap:wrap; align-items:center; }
    input[type="search"], select { background:var(--card); color:var(--text); border:1px solid var(--border); border-radius:10px; padding:10px 14px; font-size:14px; }
    input[type="search"] { flex:1; min-width:260px; }
    .anim-toggle { display:inline-flex; align-items:center; gap:8px; background:var(--card); color:var(--text); border:1px solid var(--border); border-radius:10px; padding:10px 14px; font-size:14px; cursor:pointer; user-select:none; white-space:nowrap; }
    .anim-toggle:has(input:checked) { border-color:var(--accent); color:var(--accent); background:rgba(56,189,248,0.12); }
    .anim-toggle input { width:16px; height:16px; accent-color:var(--accent); cursor:pointer; }
    .tabs { max-width:1360px; margin:0 auto 20px; display:flex; flex-wrap:wrap; gap:8px; }
    .tab { background:var(--card); color:var(--muted); border:1px solid var(--border); border-radius:999px; padding:6px 13px; font-size:12px; font-weight:700; cursor:pointer; }
    .tab.active, .tab:hover { background:rgba(56,189,248,0.18); color:var(--accent); border-color:var(--accent); }
    .grid { max-width:1360px; margin:0 auto; display:grid; grid-template-columns:repeat(auto-fill, minmax(220px, 1fr)); gap:14px; }
    .card { background:var(--card); border:1px solid var(--border); border-radius:12px; overflow:hidden; display:flex; flex-direction:column; cursor:pointer; transition:transform .15s, border-color .15s; }
    .card:hover { transform:translateY(-3px); border-color:var(--accent); }
    .thumb { width:100%; aspect-ratio:1/1; background:radial-gradient(circle at 50% 42%, #1e293b, #0b1120); display:flex; align-items:center; justify-content:center; position:relative; }
    .thumb img { width:100%; height:100%; object-fit:contain; }
    .lic { position:absolute; top:8px; right:8px; font-size:10px; font-weight:800; padding:2px 7px; border-radius:999px; background:rgba(15,23,42,0.85); color:var(--ok); border:1px solid rgba(34,197,94,0.4); }
    .lic.mit { color:var(--mit); border-color:rgba(192,132,252,0.5); }
    .body { padding:12px; flex:1; display:flex; flex-direction:column; gap:5px; }
    .id { font-weight:700; font-size:14px; color:var(--accent); word-break:break-all; }
    .meta { font-size:12px; color:var(--muted); }
    .tags { display:flex; flex-wrap:wrap; gap:4px; margin-top:4px; }
    .tag { font-size:10px; background:#1e293b; color:#cbd5e1; padding:2px 6px; border-radius:6px; }
    /* 3D Inspector Modal */
    .modal-bg { position:fixed; inset:0; background:rgba(2,6,23,0.86); display:none; align-items:center; justify-content:center; z-index:999; padding:20px; }
    .modal-bg.open { display:flex; }
    .modal { background:var(--panel); border:1px solid #334155; border-radius:16px; max-width:960px; width:100%; overflow:hidden; display:grid; grid-template-columns:1.15fr 1fr; }
    @media (max-width:780px) { .modal { grid-template-columns:1fr; } }
    .viewer-wrap { background:radial-gradient(circle at 50% 45%, #1e293b, #020617); min-height:380px; position:relative; }
    model-viewer { width:100%; height:100%; min-height:380px; --poster-color:transparent; }
    .info-pane { padding:20px; display:flex; flex-direction:column; gap:12px; }
    .info-pane h2 { font-size:20px; color:var(--gold); word-break:break-all; }
    .m-badges { display:flex; flex-wrap:wrap; gap:6px; }
    .m-badge { font-size:11px; font-weight:700; padding:4px 9px; border-radius:999px; background:rgba(56,189,248,0.14); color:var(--accent); border:1px solid rgba(56,189,248,0.35); }
    .m-badge.range { background:rgba(250,204,21,0.12); color:var(--gold); border-color:rgba(250,204,21,0.35); font-family:ui-monospace,SFMono-Regular,Consolas,monospace; }
    .anim-bar { display:none; align-items:center; gap:8px; flex-wrap:wrap; background:#0b1220; border:1px solid #1e293b; border-radius:10px; padding:8px 10px; }
    .anim-bar select { flex:1; min-width:150px; padding:7px 10px; font-size:12px; }
    .kv { font-size:13px; color:#cbd5e1; line-height:1.55; }
    .btn-row { display:flex; flex-wrap:wrap; gap:8px; margin-top:4px; }
    .btn { background:#1e293b; color:var(--text); border:1px solid #334155; border-radius:8px; padding:8px 12px; font-size:12px; font-weight:700; cursor:pointer; text-decoration:none; }
    .btn:hover { border-color:var(--accent); color:var(--accent); }
    .btn.primary { background:rgba(56,189,248,0.18); border-color:var(--accent); color:var(--accent); }
    pre { background:#020617; border:1px solid #1e293b; border-radius:8px; padding:10px; font-size:11px; color:#93c5fd; overflow:auto; max-height:140px; }
    .close-btn { position:absolute; top:12px; right:12px; background:rgba(15,23,42,0.85); color:#f8fafc; border:1px solid #475569; border-radius:8px; padding:5px 10px; cursor:pointer; font-weight:700; z-index:10; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>Wishsmith Pantry v${catalog.version} — 3D Studio</h1>
      <div class="sub">Click any asset to inspect in interactive 360° 3D + AR · Zero Draco · Zero Quantization · Grounded y=0 · Godot 4.4 &amp; WebGL2 Ready</div>
    </div>
    <div class="badges">
      <div class="pill" id="count-badge">${catalog.assets.length} Verified Assets</div>
      <div class="pill mit">${catalog.assets.filter(a => a.license === 'MIT').length} Forged MIT PBR Assets</div>
      <div class="pill">${matData.materials.length} CC0 PBR Materials + ${matData.hdris.length} HDRIs</div>
      <div class="pill">4-Tool MCP Ready</div>
    </div>
  </header>
  <div class="controls">
    <input id="q" type="search" placeholder="Search koala, rain_frog, cow, castle, windmill, kart, sofa, spaceship..." />
    <select id="lic">
      <option value="">All Licenses (CC0-1.0 + MIT)</option>
      <option value="MIT">MIT Forged PBR Only (${catalog.assets.filter(a => a.license === 'MIT').length})</option>
      <option value="CC0-1.0">CC0-1.0 Curated Only</option>
    </select>
    <label class="anim-toggle"><input id="anim-only" type="checkbox" /> Animated Only (Batch 7)</label>
  </div>
  <div id="tabs" class="tabs"></div>
  <div id="grid" class="grid"></div>
  <section id="pbr-section" style="max-width:1360px;margin:36px auto 0;border-top:1px solid var(--border);padding-top:24px;">
    <h2 style="font-size:22px;color:var(--gold);margin-bottom:6px;">CC0-1.0 1K PBR Materials &amp; Studio HDRIs (Poly Haven)</h2>
    <p class="sub" style="margin-bottom:16px;">Albedo + OpenGL Normal + Roughness + ready-to-load Godot 4.4 <code>.tres</code> StandardMaterial3D presets.</p>
    <div id="mat-grid" class="grid"></div>
  </section>

  <div id="modal-bg" class="modal-bg">
    <div class="modal">
      <div class="viewer-wrap">
        <button id="close-btn" class="close-btn">✕ Close</button>
        <model-viewer id="mv" camera-controls auto-rotate shadow-intensity="1" ar ar-modes="webxr scene-viewer quick-look"></model-viewer>
      </div>
      <div class="info-pane">
        <h2 id="m-id"></h2>
        <div id="m-badges" class="m-badges"></div>
        <div id="m-meta" class="kv"></div>
        <div id="m-anim-wrap" class="anim-bar">
          <select id="m-anim-sel" aria-label="Animation clip"></select>
          <button id="m-anim-toggle" class="btn primary" type="button">Pause</button>
        </div>
        <div class="btn-row">
          <a id="m-dl" class="btn primary" download>Download .GLB</a>
          <button id="m-copy-gd" class="btn">Copy Godot 4 Snippet</button>
          <button id="m-copy-mcp" class="btn">Copy MCP Spec</button>
          <button id="m-copy-range" class="btn">Copy Range-206 Fetch</button>
        </div>
        <pre id="m-code"></pre>
      </div>
    </div>
  </div>

  <script>
    const ASSETS = ${JSON.stringify(catalog.assets)};
    const MATERIALS = ${JSON.stringify(matData.materials || [])};
    const HDRIS = ${JSON.stringify(matData.hdris || [])};
    const RANGE_MAP = ${JSON.stringify(rangeMap)};
    const qEl = document.getElementById('q');
    const licEl = document.getElementById('lic');
    const animEl = document.getElementById('anim-only');
    const tabsEl = document.getElementById('tabs');
    const grid = document.getElementById('grid');
    const countBadge = document.getElementById('count-badge');
    const modalBg = document.getElementById('modal-bg');
    const mv = document.getElementById('mv');
    const mId = document.getElementById('m-id');
    const mBadges = document.getElementById('m-badges');
    const mMeta = document.getElementById('m-meta');
    const mAnimWrap = document.getElementById('m-anim-wrap');
    const mAnimSel = document.getElementById('m-anim-sel');
    const mAnimToggle = document.getElementById('m-anim-toggle');
    const mDl = document.getElementById('m-dl');
    const mCopyRange = document.getElementById('m-copy-range');
    const mCode = document.getElementById('m-code');
    let isAnimPlaying = false;

    let activeCat = '';
    const cats = [...new Set(ASSETS.map(a => a.category))].sort();
    function renderTabs() {
      tabsEl.innerHTML = [''].concat(cats).map(c =>
        \`<button class="tab \${activeCat===c?'active':''}" data-c="\${c}">\${c || 'All ('+ASSETS.length+')'}</button>\`
      ).join('');
      tabsEl.querySelectorAll('.tab').forEach(b => b.onclick = () => { activeCat = b.dataset.c; renderTabs(); render(); });
    }

    function openModal(a) {
      mv.src = a.glb_path;
      mv.poster = a.thumbnail_path;
      mId.textContent = a.id;
      const r = RANGE_MAP[a.id];
      const badges = [];
      if (a.smart_glb) {
        badges.push('<span class="m-badge">KHR + OMI Dual-Physics Smart GLB</span>');
      }
      if (r) {
        const endByte = r.offset + r.bytes - 1;
        badges.push(\`<span class="m-badge range">Range-206 Pack · packs/\${r.pack} [bytes=\${r.offset}-\${endByte}]</span>\`);
      }
      mBadges.innerHTML = badges.join('');
      mMeta.innerHTML = \`<b>Category:</b> \${a.category} · <b>License:</b> \${a.license}<br>
        <b>Triangles:</b> \${a.triangles} · <b>Size:</b> \${(a.bytes/1024).toFixed(1)} KB<br>
        <b>BBox (m):</b> [\${a.bbox_m.join(', ')}] · <b>Grounded y:</b> \${a.pivot_grounded_y}<br>
        <b>Source:</b> \${a.source || 'Wishsmith Pantry'}\`;
      const anims = Array.isArray(a.animations) ? a.animations : [];
      if (anims.length > 0) {
        mAnimSel.innerHTML = '';
        for (const clip of anims) {
          const opt = document.createElement('option');
          opt.value = clip;
          opt.textContent = clip;
          mAnimSel.appendChild(opt);
        }
        mv.setAttribute('autoplay', '');
        mv.animationName = anims[0];
        isAnimPlaying = true;
        mAnimToggle.textContent = 'Pause';
        mAnimWrap.style.display = 'flex';
        mv.play();
      } else {
        mAnimWrap.style.display = 'none';
        mAnimSel.innerHTML = '';
        mv.removeAttribute('autoplay');
        mv.removeAttribute('animation-name');
        mv.animationName = undefined;
        isAnimPlaying = false;
        mv.pause();
      }
      mDl.href = a.glb_path;
      const gdSnippet = \`# Godot 4.4 — Spawn grounded \${a.id} (\${a.license})\\nvar scene = load("res://assets/\${a.id}.glb")\\nvar node = scene.instantiate()\\nnode.position = Vector3(0.0, \${a.pivot_y_offset || 0.0}, 0.0)\\nadd_child(node)\`;
      const mcpSnippet = JSON.stringify({ tool: 'get_asset_spec', arguments: { id: a.id } }, null, 2);
      mCode.textContent = gdSnippet;
      document.getElementById('m-copy-gd').onclick = () => { mCode.textContent = gdSnippet; navigator.clipboard?.writeText(gdSnippet); };
      document.getElementById('m-copy-mcp').onclick = () => { mCode.textContent = mcpSnippet; navigator.clipboard?.writeText(mcpSnippet); };
      if (r) {
        const endByte = r.offset + r.bytes - 1;
        const rangeSnippet = [
          \`// Range-206 Pack Fetch: \${a.id} (\${r.bytes} bytes)\`,
          \`const res = await fetch('https://raw.githubusercontent.com/WishsmithAI/wishsmith-pantry/main/packs/\${r.pack}', {\`,
          \`  headers: { Range: 'bytes=\${r.offset}-\${endByte}' }\`,
          \`});\`,
          \`const glbBuffer = await res.arrayBuffer();\`
        ].join('\\n');
        mCopyRange.style.display = '';
        mCopyRange.onclick = () => { mCode.textContent = rangeSnippet; navigator.clipboard?.writeText(rangeSnippet); };
      } else {
        mCopyRange.style.display = 'none';
      }
      modalBg.classList.add('open');
    }
    mAnimSel.addEventListener('change', () => {
      mv.animationName = mAnimSel.value;
      if (isAnimPlaying) mv.play();
    });
    mAnimToggle.addEventListener('click', () => {
      if (isAnimPlaying) {
        mv.pause();
        isAnimPlaying = false;
        mAnimToggle.textContent = 'Play';
      } else {
        mv.play();
        isAnimPlaying = true;
        mAnimToggle.textContent = 'Pause';
      }
    });
    function closeModal() {
      mv.pause();
      isAnimPlaying = false;
      modalBg.classList.remove('open');
    }
    document.getElementById('close-btn').onclick = closeModal;
    modalBg.onclick = (e) => { if (e.target === modalBg) closeModal(); };

    function render() {
      const q = qEl.value.trim().toLowerCase();
      const lic = licEl.value;
      const animOnly = animEl.checked;
      const list = ASSETS.filter(a =>
        (!activeCat || a.category === activeCat) &&
        (!lic || a.license === lic) &&
        (!animOnly || (a.animations && a.animations.length > 0)) &&
        (!q || a.id.toLowerCase().includes(q) || a.category.includes(q) || (a.tags||[]).some(t => t.toLowerCase().includes(q)))
      );
      countBadge.textContent = list.length + ' / ' + ASSETS.length + ' Verified Assets';
      grid.innerHTML = list.map((a, idx) => \`
        <div class="card" data-idx="\${idx}">
          <div class="thumb">
            <img src="\${a.thumbnail_path}" alt="\${a.id}" loading="lazy" />
            <span class="lic \${a.license==='MIT'?'mit':''}">\${a.license}</span>
          </div>
          <div class="body">
            <div class="id">\${a.id}</div>
            <div class="meta">\${a.category} · \${a.triangles} tris · [\${a.bbox_m.join('×')}]m</div>
            <div class="tags">\${(a.tags||[]).slice(0,4).map(t => \`<span class="tag">\${t}</span>\`).join('')}</div>
          </div>
        </div>\`).join('');
      grid.querySelectorAll('.card').forEach(el => el.onclick = () => openModal(list[Number(el.dataset.idx)]));
    }

    qEl.addEventListener('input', render);
    licEl.addEventListener('change', render);
    animEl.addEventListener('change', render);
    renderTabs();
    render();
    const matGrid = document.getElementById('mat-grid');
    if (matGrid && MATERIALS.length) {
      matGrid.innerHTML = MATERIALS.map(m => \`
        <div class="card" onclick="navigator.clipboard?.writeText('var mat = load(&quot;res://\${m.godot_tres_path}&quot;)');this.querySelector('.meta').textContent='Copied Godot 4 .tres snippet!'">
          <div class="thumb"><img src="\${m.albedo_path}" alt="\${m.name}" loading="lazy" style="object-fit:cover;" /><span class="lic">CC0-1.0</span></div>
          <div class="body">
            <div class="id">\${m.id}</div>
            <div class="meta">\${m.name} · 1K PBR · Click to copy .tres</div>
            <div class="tags">\${(m.tags||[]).slice(0,4).map(t => \`<span class="tag">\${t}</span>\`).join('')}</div>
          </div>
        </div>\`).join('') + HDRIS.map(h => \`
        <div class="card" onclick="navigator.clipboard?.writeText('\${h.hdr_path}');this.querySelector('.meta').textContent='Copied HDRI path!'">
          <div class="thumb" style="background:linear-gradient(135deg,#0ea5e9,#f59e0b);"><div style="font-size:28px;font-weight:900;color:#0f172a;">HDRI 1K</div><span class="lic">CC0-1.0</span></div>
          <div class="body">
            <div class="id">\${h.id}</div>
            <div class="meta">\${h.name} · 1K .HDR · Click to copy path</div>
            <div class="tags">\${(h.tags||[]).slice(0,4).map(t => \`<span class="tag">\${t}</span>\`).join('')}</div>
          </div>
        </div>\`).join('');
    }
  </script>
</body>
</html>`;

writeFileSync(join(ROOT, 'CATALOG.html'), html);
writeFileSync(join(ROOT, 'index.html'), html);
console.log(`Built interactive 360° 3D <model-viewer> CATALOG.html + index.html (${catalog.assets.length} assets + ${matData.materials.length} PBR materials + ${matData.hdris.length} HDRIs).`);
