// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const BIN_PATH = resolve(import.meta.dirname, '..', 'catalog_index.bin');

export function loadBinaryIndex(binPath = BIN_PATH) {
  const buf = readFileSync(binPath);
  if (buf.toString('ascii', 0, 4) !== 'WSP3') throw new Error('Invalid WSP3 binary index header');
  const count = buf.readUInt32LE(6);
  const strBase = buf.readUInt32LE(10);
  const recSize = buf.readUInt16LE(14);
  const map = new Map();

  for (let i = 0; i < count; i++) {
    const base = 16 + i * recSize;
    const idOff = buf.readUInt32LE(base + 0);
    const idLen = buf.readUInt16LE(base + 4);
    const id = buf.subarray(strBase + idOff, strBase + idOff + idLen).toString('utf8');
    const flags = buf.readUInt8(base + 7);
    map.set(id, {
      id,
      pack_num: buf.readUInt8(base + 6),
      rigged: Boolean(flags & 1),
      animated: Boolean(flags & 2),
      has_web_fast: Boolean(flags & 4),
      byte_offset: buf.readUInt32LE(base + 8),
      byte_length: buf.readUInt32LE(base + 12),
      triangles: buf.readUInt16LE(base + 16),
      anim_count: buf.readUInt8(base + 18),
      bones: buf.readUInt8(base + 19),
      bbox_m: [
        Number(buf.readFloatLE(base + 20).toFixed(3)),
        Number(buf.readFloatLE(base + 24).toFixed(3)),
        Number(buf.readFloatLE(base + 28).toFixed(3)),
      ],
      web_fast_bytes: buf.readUInt32LE(base + 32),
      raw_bytes: buf.readUInt32LE(base + 36),
    });
  }
  return map;
}

if (process.argv[1]?.endsWith('read_binary_index.mjs')) {
  const t0 = performance.now();
  const idx = loadBinaryIndex();
  const cow = idx.get('animal_cow');
  const elapsedMs = Number((performance.now() - t0).toFixed(3));
  console.log('BINARY_INDEX_BENCH_OK', JSON.stringify({ count: idx.size, elapsed_ms: elapsedMs, sample_cow: cow }));
  if (idx.size < 643 || !cow || elapsedMs >= 5.0) process.exit(1);
}
