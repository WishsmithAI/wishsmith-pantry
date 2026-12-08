// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Builds `< 5 ms` zero-dep binary Pantry catalog index (`catalog_index.bin`)
 * across all 643 Smart GLB assets + packs + web_fast offsets.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const PANTRY_ROOT = resolve(import.meta.dirname, '..');
const OUT_BIN = join(PANTRY_ROOT, 'catalog_index.bin');

export function buildBinaryIndex() {
  const cat = JSON.parse(readFileSync(join(PANTRY_ROOT, 'catalog.json'), 'utf8'));
  const packManifest = JSON.parse(readFileSync(join(PANTRY_ROOT, 'packs', 'pack_manifest.json'), 'utf8'));
  const webFastPath = join(PANTRY_ROOT, 'packs', 'web_fast', 'manifest.json');
  const webFast = existsSync(webFastPath) ? JSON.parse(readFileSync(webFastPath, 'utf8')).assets || {} : {};

  const assets = cat.assets || [];
  const headerSize = 16; // Magic 'WSP3' (4), version u16, count u32, strTableOffset u32, reserved u16
  const recSize = 40; // idOff u32, idLen u16, packIdx u8, flags u8, byteOff u32, byteLen u32, tris u16, animCount u8, boneCount u8, bbox f32[3] (12), webFastLen u32, pad u32 -> 40 bytes

  const strChunks = [];
  let strCursor = 0;
  const recBuf = Buffer.alloc(assets.length * recSize);

  for (let i = 0; i < assets.length; i++) {
    const a = assets[i];
    const pEntry = packManifest.assets?.[a.id] || {};
    const packNum = Number((pEntry.pack || 'pack_01').match(/(\d+)/)?.[1] || 1);
    const idBuf = Buffer.from(String(a.id), 'utf8');
    const idOff = strCursor;
    strChunks.push(idBuf);
    strCursor += idBuf.length;

    const flags = (a.rigged ? 1 : 0) | ((a.embedded_animations?.length || 0) > 0 ? 2 : 0) | (webFast[a.id] ? 4 : 0);
    const base = i * recSize;
    recBuf.writeUInt32LE(idOff, base + 0);
    recBuf.writeUInt16LE(idBuf.length, base + 4);
    recBuf.writeUInt8(packNum, base + 6);
    recBuf.writeUInt8(flags, base + 7);
    recBuf.writeUInt32LE(Number(pEntry.byte_offset || 0), base + 8);
    recBuf.writeUInt32LE(Number(pEntry.byte_length || a.bytes || 0), base + 12);
    recBuf.writeUInt16LE(Math.min(65535, Number(a.triangles || 0)), base + 16);
    recBuf.writeUInt8(Math.min(255, a.embedded_animations?.length || 0), base + 18);
    recBuf.writeUInt8(Math.min(255, Number(a.bones || 0)), base + 19);
    const bb = a.bbox_m || [1, 1, 1];
    recBuf.writeFloatLE(Number(bb[0] || 1), base + 20);
    recBuf.writeFloatLE(Number(bb[1] || 1), base + 24);
    recBuf.writeFloatLE(Number(bb[2] || 1), base + 28);
    recBuf.writeUInt32LE(Number(webFast[a.id]?.web_fast_bytes || 0), base + 32);
    recBuf.writeUInt32LE(Number(a.bytes || 0), base + 36);
  }

  const hdr = Buffer.alloc(headerSize);
  hdr.write('WSP3', 0, 'ascii');
  hdr.writeUInt16LE(1, 4);
  hdr.writeUInt32LE(assets.length, 6);
  hdr.writeUInt32LE(headerSize + recBuf.length, 10);
  hdr.writeUInt16LE(recSize, 14);

  const full = Buffer.concat([hdr, recBuf, ...strChunks]);
  writeFileSync(OUT_BIN, full);
  return { path: OUT_BIN, assets: assets.length, bytes: full.length };
}

if (process.argv[1]?.endsWith('build_binary_index.mjs')) {
  const res = buildBinaryIndex();
  console.log('BINARY_INDEX_BUILT_OK', JSON.stringify(res));
}
