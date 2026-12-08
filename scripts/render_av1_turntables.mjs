// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Renders 256x256 WebP thumbnails + crisp ~40KB 360-degree `av1_nvenc` MP4 turntables
 * for flagship Pantry Smart GLBs using RTX 5050 Vulkan WebGL2 + FFmpeg AV1 NVENC.
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { acquireGpuLease, assertHardwareRtx5050Renderer } from '../../wishsmith-arcade/foundry/gpu_lease.mjs';
import { killTrackedPid, registerChildPid } from '../../wishsmith-arcade/foundry/child_pids.mjs';

const PANTRY_ROOT = resolve(import.meta.dirname, '..');
const THREE_VENDOR = resolve(PANTRY_ROOT, '..', 'wishsmith-arcade', 'tools', 'toybox_juice', 'web', 'vendor');
const OUT_DIR = join(PANTRY_ROOT, 'packs', 'turntables');
const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const FFMPEG = process.env.FFMPEG_PATH || join(homedir(), 'AppData', 'Local', 'Microsoft', 'WinGet', 'Packages', 'Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe', 'ffmpeg-9.0.2-full_build', 'bin', 'ffmpeg.exe');

const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.glb': 'model/gltf-binary', '.png': 'image/png' };

const STUDIO_HTML = `<!doctype html><html><body style="margin:0;overflow:hidden;background:#0b1120;">
<canvas id="c" width="256" height="256"></canvas>
<script type="module">
import * as THREE from '/vendor/three.module.js';
import { GLTFLoader } from '/vendor/GLTFLoader.js';
const cv = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(256, 256, false);
renderer.setClearColor(0x0b1120, 1);
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xeef6ff, 0x334155, 1.35));
const dir = new THREE.DirectionalLight(0xfffbeb, 1.5); dir.position.set(4, 7, 5); scene.add(dir);
const cam = new THREE.PerspectiveCamera(42, 1, 0.05, 100);
const pivot = new THREE.Group(); scene.add(pivot);
const loader = new GLTFLoader();
window.loadModel = async (url) => {
  while (pivot.children.length) pivot.remove(pivot.children[0]);
  const gltf = await loader.loadAsync(url);
  const root = gltf.scene;
  root.traverse((o) => {
    if (o.isMesh || o.isSkinnedMesh) {
      o.frustumCulled = false;
      if (o.geometry) { o.geometry.computeBoundingBox(); }
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m && m.alphaTest > 0.99) m.alphaTest = 0.5;
        if (m && m.opacity === 0) m.opacity = 1;
      }
    }
  });
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  root.traverse((o) => {
    if (o.isMesh && o.geometry?.boundingBox) {
      const b = o.geometry.boundingBox.clone();
      b.applyMatrix4(o.matrixWorld);
      box.union(b);
    }
  });
  if (box.isEmpty()) box.setFromObject(root);
  const sz = box.getSize(new THREE.Vector3());
  const ctr = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(sz.x, sz.y, sz.z, 0.01);
  const scale = 2.1 / maxDim;
  root.scale.setScalar(scale);
  root.position.set(-ctr.x * scale, -ctr.y * scale, -ctr.z * scale);
  pivot.add(root);
  cam.position.set(0, 0.75, 3.1);
  cam.lookAt(0, 0, 0);
  renderer.render(scene, cam);
  return { scale: Number(scale.toFixed(4)), maxDim: Number(maxDim.toFixed(3)) };
};
window.renderAngle = (rad) => {
  pivot.rotation.y = rad;
  renderer.render(scene, cam);
};
window.checkRenderer = () => {
  const gl = renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  return dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown';
};
</script></body></html>`;

export async function renderAv1Turntables({ count = 10, all = false } = {}) {
  const outDir = all ? resolve(PANTRY_ROOT, '..', '_foundry_runtime', 'pantry_turntables_643') : OUT_DIR;
  mkdirSync(OUT_DIR, { recursive: true });
  mkdirSync(outDir, { recursive: true });
  const cat = JSON.parse(readFileSync(join(PANTRY_ROOT, 'catalog.json'), 'utf8'));
  const targets = all
    ? (cat.assets || [])
    : (cat.assets || []).filter((a) => (a.embedded_animations?.length || 0) > 0 || a.rigged).slice(0, count);

  const todo = [];
  const manifest = [];
  for (const asset of targets) {
    const outWebp = join(outDir, `${asset.id}.webp`);
    const outMp4 = join(outDir, `${asset.id}_av1.mp4`);
    const existingFlagWebp = join(OUT_DIR, `${asset.id}.webp`);
    const existingFlagMp4 = join(OUT_DIR, `${asset.id}_av1.mp4`);
    if (existsSync(outWebp) && existsSync(outMp4)) {
      manifest.push({
        id: asset.id,
        webp: all ? `${asset.id}.webp` : `packs/turntables/${asset.id}.webp`,
        webp_bytes: readFileSync(outWebp).length,
        av1_mp4: all ? `${asset.id}_av1.mp4` : `packs/turntables/${asset.id}_av1.mp4`,
        av1_bytes: readFileSync(outMp4).length,
      });
    } else if (all && existsSync(existingFlagWebp) && existsSync(existingFlagMp4)) {
      writeFileSync(outWebp, readFileSync(existingFlagWebp));
      writeFileSync(outMp4, readFileSync(existingFlagMp4));
      manifest.push({
        id: asset.id,
        webp: `${asset.id}.webp`,
        webp_bytes: readFileSync(outWebp).length,
        av1_mp4: `${asset.id}_av1.mp4`,
        av1_bytes: readFileSync(outMp4).length,
      });
    } else {
      todo.push(asset);
    }
  }
  if (todo.length === 0) {
    writeFileSync(join(OUT_DIR, 'manifest.json'), JSON.stringify({
      schema: 'wishsmith.pantry_turntables/2',
      codec: 'av1_nvenc',
      all_assets: all,
      count: manifest.length,
      items: manifest,
    }, null, 2) + '\n', 'utf8');
    return manifest;
  }

  const lease = await acquireGpuLease('ModeC_VulkanWebGL', 'av1-turntables');
  const ud = mkdtempSync(join(tmpdir(), 'ws-av1-'));
  const framesTmp = join(ud, 'frames');
  mkdirSync(framesTmp, { recursive: true });

  const srv = createServer((req, res) => {
    const u = decodeURIComponent((req.url || '/').split('?')[0]);
    if (u === '/studio.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(STUDIO_HTML); return; }
    if (u.startsWith('/vendor/')) {
      const fp = join(THREE_VENDOR, u.slice(8));
      if (existsSync(fp)) { res.writeHead(200, { 'Content-Type': MIME[extname(fp)] || 'application/javascript' }); res.end(readFileSync(fp)); return; }
    }
    const clean = u.replace(/^\/+/, '');
    const full = resolve(PANTRY_ROOT, clean);
    if (!full.startsWith(PANTRY_ROOT) || !existsSync(full)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[extname(full)] || 'application/octet-stream' });
    res.end(readFileSync(full));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const dbgPort = 9800 + Math.floor(Math.random() * 120);

  const chrome = spawn(CHROME, [
    '--headless=new', '--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan',
    '--enable-webgl', '--ignore-gpu-blocklist', '--no-first-run', '--no-default-browser-check',
    '--window-size=256,256', `--remote-debugging-port=${dbgPort}`, `--user-data-dir=${ud}`,
    `http://127.0.0.1:${port}/studio.html`,
  ], { stdio: 'ignore' });
  registerChildPid(chrome.pid, 'av1-turntables');

  try {
    let wsUrl = null;
    for (let i = 0; i < 40; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${dbgPort}/json/list`)).json();
        const p = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (p) { wsUrl = p.webSocketDebuggerUrl; break; }
      } catch {}
      await new Promise((r) => setTimeout(r, 150));
    }
    const ws = new WebSocket(wsUrl);
    await new Promise((r) => ws.addEventListener('open', r, { once: true }));
    let nid = 1;
    const send = (method, params = {}) => new Promise((res, rej) => {
      const id = nid++;
      const timer = setTimeout(() => rej(new Error(`CDP timeout ${method}`)), 15000);
      const fn = (ev) => {
        const m = JSON.parse(ev.data);
        if (m.id === id) { ws.removeEventListener('message', fn); clearTimeout(timer); if (m.error) rej(new Error(m.error.message)); else res(m.result); }
      };
      ws.addEventListener('message', fn);
      ws.send(JSON.stringify({ id, method, params }));
    });
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 256, height: 256, deviceScaleFactor: 1, mobile: false });
    let rendererStr = '';
    for (let i = 0; i < 40; i++) {
      const rdy = await send('Runtime.evaluate', { expression: `typeof window.checkRenderer === 'function' ? window.checkRenderer() : ''`, returnByValue: true });
      if (rdy?.result?.value) { rendererStr = rdy.result.value; break; }
      await new Promise((r) => setTimeout(r, 150));
    }
    assertHardwareRtx5050Renderer(rendererStr);

    for (const asset of todo) {
      await send('Runtime.evaluate', { expression: `window.loadModel('/${asset.glb_path}')`, awaitPromise: true, returnByValue: true });
      const nFrames = 24;
      for (let f = 0; f < nFrames; f++) {
        await send('Runtime.evaluate', { expression: `window.renderAngle(${((f / nFrames) * Math.PI * 2).toFixed(4)})`, returnByValue: true });
        const shot = await send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(join(framesTmp, `f_${String(f).padStart(3, '0')}.png`), Buffer.from(shot.data, 'base64'));
      }
      const webpOut = join(outDir, `${asset.id}.webp`);
      const mp4Out = join(outDir, `${asset.id}_av1.mp4`);
      // Emit 256x256 WebP thumb
      execFileSync(FFMPEG, ['-y', '-i', join(framesTmp, 'f_000.png'), '-c:v', 'libwebp', '-quality', '82', webpOut], { stdio: 'pipe' });
      // Emit hardware RTX 5050 AV1 NVENC turntable MP4 (~40KB target)
      execFileSync(FFMPEG, [
        '-y', '-framerate', '16', '-i', join(framesTmp, 'f_%03d.png'),
        '-c:v', 'av1_nvenc', '-cq', '36', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4Out,
      ], { stdio: 'pipe' });
      manifest.push({
        id: asset.id,
        webp: all ? `${asset.id}.webp` : `packs/turntables/${asset.id}.webp`,
        webp_bytes: readFileSync(webpOut).length,
        av1_mp4: all ? `${asset.id}_av1.mp4` : `packs/turntables/${asset.id}_av1.mp4`,
        av1_bytes: readFileSync(mp4Out).length,
      });
    }
    ws.close();
  } finally {
    killTrackedPid(chrome.pid);
    srv.close();
    try { rmSync(ud, { recursive: true, force: true }); } catch {}
    lease.release();
  }

  writeFileSync(join(OUT_DIR, 'manifest.json'), JSON.stringify({
    schema: 'wishsmith.pantry_turntables/2',
    codec: 'av1_nvenc',
    all_assets: all,
    count: manifest.length,
    items: manifest,
  }, null, 2) + '\n', 'utf8');
  return manifest;
}

if (process.argv[1]?.endsWith('render_av1_turntables.mjs')) {
  const all = process.argv.includes('--all');
  const nIdx = process.argv.indexOf('--count');
  const count = nIdx !== -1 ? Number(process.argv[nIdx + 1] || 10) : 10;
  const items = await renderAv1Turntables({ count, all });
  console.log('AV1_TURNTABLES_OK', JSON.stringify({ count: items.length, all, sample: items.slice(0, 3) }));
}
