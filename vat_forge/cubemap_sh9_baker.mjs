// SPDX-FileCopyrightText: Copyright (c) 2026 Wishsmith AI
// SPDX-License-Identifier: MIT OR Apache-2.0
// Clean-Room Offline 6-Face Cubemap -> L2 9-Band Spherical Harmonics (SH9) Baker.
// Outputs 27 floats (9 RGB Vector3 bands) ready for Three.js LightProbe (0 runtime draw calls).

import { pathToFileURL } from 'node:url';

// Standard real L2 SH basis constants matching Three.js SphericalHarmonics3
const C0 = 0.282095;
const C1 = 0.488603;
const C2_XY = 1.092548;
const C2_Z2 = 0.315392;
const C2_XX = 0.546274;

function faceTexelToDir(face, u, v) {
  // u, v in [-1, 1]
  let x = 0, y = 0, z = 0;
  switch (face) {
    case 0: x = 1; y = -v; z = -u; break;  // +X
    case 1: x = -1; y = -v; z = u; break;  // -X
    case 2: x = u; y = 1; z = v; break;    // +Y
    case 3: x = u; y = -1; z = -v; break;  // -Y
    case 4: x = u; y = -v; z = 1; break;   // +Z
    default: x = -u; y = -v; z = -1; break; // -Z
  }
  const invLen = 1 / Math.hypot(x, y, z);
  return [x * invLen, y * invLen, z * invLen];
}

function evalProceduralSky(dx, dy, dz, opts) {
  const zenith = opts.zenithRgb;
  const horizon = opts.horizonRgb;
  const ground = opts.groundRgb;
  const sunDir = opts.sunDir;
  const sunRgb = opts.sunRgb;

  let r, g, b;
  if (dy >= 0) {
    const t = Math.pow(dy, 0.65);
    r = horizon[0] + (zenith[0] - horizon[0]) * t;
    g = horizon[1] + (zenith[1] - horizon[1]) * t;
    b = horizon[2] + (zenith[2] - horizon[2]) * t;
  } else {
    const t = Math.min(1, -dy * 1.4);
    r = horizon[0] + (ground[0] - horizon[0]) * t;
    g = horizon[1] + (ground[1] - horizon[1]) * t;
    b = horizon[2] + (ground[2] - horizon[2]) * t;
  }

  const sunDot = Math.max(0, dx * sunDir[0] + dy * sunDir[1] + dz * sunDir[2]);
  const sunLobe = Math.pow(sunDot, 16) * 0.85;
  r += sunRgb[0] * sunLobe;
  g += sunRgb[1] * sunLobe;
  b += sunRgb[2] * sunLobe;
  return [r, g, b];
}

export function bakeCubemapSh9({
  faceSize = 16,
  zenithRgb = [0.42, 0.68, 0.98],
  horizonRgb = [0.82, 0.88, 0.94],
  groundRgb = [0.34, 0.28, 0.22],
  sunDir = [0.45, 0.72, 0.53],
  sunRgb = [1.0, 0.92, 0.75]
} = {}) {
  const n = Math.max(4, Math.min(64, faceSize | 0));
  const sLen = Math.hypot(sunDir[0], sunDir[1], sunDir[2]) || 1;
  const normSun = [sunDir[0] / sLen, sunDir[1] / sLen, sunDir[2] / sLen];
  const skyOpts = { zenithRgb, horizonRgb, groundRgb, sunDir: normSun, sunRgb };

  const sh = new Float64Array(27);
  let weightSum = 0;

  for (let face = 0; face < 6; face++) {
    for (let iy = 0; iy < n; iy++) {
      const v = ((iy + 0.5) / n) * 2 - 1;
      for (let ix = 0; ix < n; ix++) {
        const u = ((ix + 0.5) / n) * 2 - 1;
        const [x, y, z] = faceTexelToDir(face, u, v);
        // Differential solid angle on unit cube face: dOmega ~ (1 + u^2 + v^2)^(-3/2)
        const tmp = 1 + u * u + v * v;
        const dOmega = 4 / (Math.sqrt(tmp) * tmp);
        weightSum += dOmega;

        const [r, g, b] = evalProceduralSky(x, y, z, skyOpts);
        const basis = [
          C0,
          C1 * y,
          C1 * z,
          C1 * x,
          C2_XY * x * y,
          C2_XY * y * z,
          C2_Z2 * (3 * z * z - 1),
          C2_XY * x * z,
          C2_XX * (x * x - y * y)
        ];

        for (let k = 0; k < 9; k++) {
          const w = basis[k] * dOmega;
          sh[k * 3] += r * w;
          sh[k * 3 + 1] += g * w;
          sh[k * 3 + 2] += b * w;
        }
      }
    }
  }

  const norm = (4 * Math.PI) / weightSum;
  const coefficients = Array.from(sh, (v) => Number((v * norm).toFixed(6)));
  return {
    schema: 'wishsmith.sh9/1',
    faceSize: n,
    bandCount: 9,
    floatCount: 27,
    drawCalls: 0,
    coefficients
  };
}

function runSelfTest() {
  const res = bakeCubemapSh9({ faceSize: 16 });
  if (res.coefficients.length !== 27) {
    throw new Error(`Expected 27 SH9 floats, got ${res.coefficients.length}`);
  }
  for (let i = 0; i < 27; i++) {
    if (!Number.isFinite(res.coefficients[i])) {
      throw new Error(`Non-finite SH9 coefficient at index ${i}`);
    }
  }
  // Band 0 (DC ambient) must be strictly positive; Band 1 Y-dipole (sky brighter than ground) must be > 0
  if (!(res.coefficients[0] > 0 && res.coefficients[1] > 0 && res.coefficients[2] > 0)) {
    throw new Error('Expected positive L00 DC ambient radiance');
  }
  if (!(res.coefficients[4] > 0 && res.coefficients[5] > 0)) {
    throw new Error('Expected positive sky-over-ground L1_1 dipole');
  }
  console.log(JSON.stringify({
    tool: 'cubemap_sh9_baker.mjs',
    status: 'PASS',
    faceSize: res.faceSize,
    floatCount: res.floatCount,
    drawCalls: res.drawCalls,
    l00Rgb: res.coefficients.slice(0, 3),
    l1yRgb: res.coefficients.slice(3, 6)
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--self-test')) {
    runSelfTest();
  } else {
    console.log('Usage: node cubemap_sh9_baker.mjs --self-test');
  }
}
