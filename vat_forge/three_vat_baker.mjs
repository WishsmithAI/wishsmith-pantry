// SPDX-FileCopyrightText: Copyright (c) 2026 Wishsmith AI
// SPDX-License-Identifier: MIT OR Apache-2.0
// Clean-Room Offline Procedural Vertex Animation Texture (VAT) Baker.
// Zero external dependencies · Zero bpy · Bakes RGBA float32 / float16 VAT buffers for 1-draw-call InstancedMesh hordes.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export function float32ToFloat16(val) {
  const f32 = new Float32Array(1);
  const u32 = new Uint32Array(f32.buffer);
  f32[0] = val;
  const x = u32[0];
  const sign = (x >>> 16) & 0x8000;
  let exp = ((x >>> 23) & 0xff) - 112;
  let mant = x & 0x007fffff;
  if (exp <= 0) {
    if (exp < -10) return sign;
    mant = (mant | 0x00800000) >>> (1 - exp);
    return sign | ((mant + 0x00001000) >>> 13);
  }
  if (exp >= 31) return sign | 0x7c00;
  return sign | (exp << 10) | ((mant + 0x00001000) >>> 13);
}

export function float16ToFloat32(h) {
  const s = (h & 0x8000) >>> 15;
  const e = (h & 0x7c00) >>> 10;
  const f = h & 0x03ff;
  if (e === 0) return (s ? -1 : 1) * Math.pow(2, -14) * (f / 1024);
  if (e === 31) return f ? NaN : ((s ? -1 : 1) * Infinity);
  return (s ? -1 : 1) * Math.pow(2, e - 15) * (1 + f / 1024);
}

export function bakeProceduralVat({
  vertexCount = 64,
  frameCount = 16,
  instanceCount = 256,
  mode = 'walk_bounce',
  halfFloat = true
} = {}) {
  const verts = Math.max(4, Math.min(2048, vertexCount | 0));
  const frames = Math.max(4, Math.min(256, frameCount | 0));
  const texels = verts * frames;
  const floatData = new Float32Array(texels * 4);
  const halfData = halfFloat ? new Uint16Array(texels * 4) : null;

  let minOffset = Infinity;
  let maxOffset = -Infinity;

  for (let f = 0; f < frames; f++) {
    const t = (f / frames) * Math.PI * 2;
    for (let v = 0; v < verts; v++) {
      const h = (v / Math.max(1, verts - 1));
      const idx = (f * verts + v) * 4;
      let dx = 0;
      let dy = 0;
      let dz = 0;
      if (mode === 'idle_sway') {
        dx = Math.sin(t + h * 1.4) * 0.14 * h;
        dy = Math.cos(t * 2.0) * 0.05 * h;
        dz = Math.cos(t + h * 1.1) * 0.10 * h;
      } else {
        // Default: walk_bounce
        dx = Math.sin(t + h * 2.2) * 0.18 * h;
        dy = Math.abs(Math.sin(t)) * 0.28 * (0.3 + 0.7 * h);
        dz = Math.cos(t + h * 1.7) * 0.14 * h;
      }
      const w = f / frames;
      floatData[idx] = dx;
      floatData[idx + 1] = dy;
      floatData[idx + 2] = dz;
      floatData[idx + 3] = w;
      if (dx < minOffset) minOffset = dx;
      if (dy < minOffset) minOffset = dy;
      if (dz < minOffset) minOffset = dz;
      if (dx > maxOffset) maxOffset = dx;
      if (dy > maxOffset) maxOffset = dy;
      if (dz > maxOffset) maxOffset = dz;
      if (halfData) {
        halfData[idx] = float32ToFloat16(dx);
        halfData[idx + 1] = float32ToFloat16(dy);
        halfData[idx + 2] = float32ToFloat16(dz);
        halfData[idx + 3] = float32ToFloat16(w);
      }
    }
  }

  const buffer = halfData
    ? Buffer.from(halfData.buffer, halfData.byteOffset, halfData.byteLength)
    : Buffer.from(floatData.buffer, floatData.byteOffset, floatData.byteLength);

  const descriptor = {
    schema: 'wishsmith.vat/1',
    mode,
    width: verts,
    height: frames,
    channels: 4,
    format: halfFloat ? 'RGBA16F' : 'RGBA32F',
    byteLength: buffer.byteLength,
    bounds: { min: Number(minOffset.toFixed(5)), max: Number(maxOffset.toFixed(5)) },
    instancing: {
      instanceCount,
      drawCalls: 1
    }
  };

  return { descriptor, floatData, halfData, buffer };
}

export function writeVatBundle(outDir, baseName, opts = {}) {
  fs.mkdirSync(outDir, { recursive: true });
  const baked = bakeProceduralVat(opts);
  const binPath = path.join(outDir, `${baseName}.vat.bin`);
  const jsonPath = path.join(outDir, `${baseName}.vat.json`);
  fs.writeFileSync(binPath, baked.buffer);
  fs.writeFileSync(jsonPath, JSON.stringify({ ...baked.descriptor, binaryFile: `${baseName}.vat.bin` }, null, 2) + '\n');
  return { binPath, jsonPath, descriptor: baked.descriptor };
}

function runSelfTest() {
  const baked = bakeProceduralVat({ vertexCount: 64, frameCount: 16, instanceCount: 256, halfFloat: true });
  const expectedBytes = 64 * 16 * 4 * 2;
  if (baked.buffer.byteLength !== expectedBytes) {
    throw new Error(`Unexpected VAT byteLength: ${baked.buffer.byteLength} !== ${expectedBytes}`);
  }
  if (baked.descriptor.instancing.drawCalls !== 1 || baked.descriptor.instancing.instanceCount !== 256) {
    throw new Error('Expected 1 draw call for 256 instanced units');
  }
  let maxErr = 0;
  for (let i = 0; i < baked.floatData.length; i++) {
    const f32 = baked.floatData[i];
    const rt = float16ToFloat32(baked.halfData[i]);
    const err = Math.abs(f32 - rt);
    if (!Number.isFinite(rt) || err > 0.002) {
      throw new Error(`Half-float precision failure at ${i}: f32=${f32}, rt=${rt}`);
    }
    if (err > maxErr) maxErr = err;
  }
  console.log(JSON.stringify({
    tool: 'three_vat_baker.mjs',
    status: 'PASS',
    format: baked.descriptor.format,
    width: baked.descriptor.width,
    height: baked.descriptor.height,
    byteLength: baked.buffer.byteLength,
    instanceCount: baked.descriptor.instancing.instanceCount,
    drawCalls: baked.descriptor.instancing.drawCalls,
    maxHalfFloatError: Number(maxErr.toFixed(6))
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--self-test')) {
    runSelfTest();
  } else {
    console.log('Usage: node three_vat_baker.mjs --self-test');
  }
}
