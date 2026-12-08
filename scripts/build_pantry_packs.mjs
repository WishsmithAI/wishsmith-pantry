#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Bundle all 643 verified Smart GLBs into 8 immutable 16-byte-aligned range-readable binary packs
 * (`packs/pantry_pack_01.bin` .. `packs/pantry_pack_08.bin`) + `packs/pack_manifest.json`.
 * Run with `--verify` to test live HTTP `Range: bytes=start-end` (`206 Partial Content`)
 * retrieval + SHA-256 verification across all 643 assets.
 */
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const PACKS_DIR = join(ROOT, 'packs');
const PACK_COUNT = 8;
const ALIGN = 16;

function sha256Buf(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function buildPacks() {
  const catalog = JSON.parse(readFileSync(join(ROOT, 'catalog.json'), 'utf8'));
  const sorted = [...catalog.assets].sort((a, b) => a.id.localeCompare(b.id));
  mkdirSync(PACKS_DIR, { recursive: true });

  const perPack = Math.ceil(sorted.length / PACK_COUNT);
  const packsMeta = [];
  const assetsMap = {};

  for (let p = 0; p < PACK_COUNT; p++) {
    const slice = sorted.slice(p * perPack, (p + 1) * perPack);
    const packName = `pantry_pack_${String(p + 1).padStart(2, '0')}.bin`;
    const packPath = join(PACKS_DIR, packName);
    const chunks = [];
    let offset = 0;

    for (const item of slice) {
      const glbPath = join(ROOT, item.glb_path || item.file);
      const buf = readFileSync(glbPath);
      const glbSha = sha256Buf(buf);
      const padLen = (ALIGN - (buf.length % ALIGN)) % ALIGN;

      assetsMap[item.id] = {
        pack: packName,
        byte_offset: offset,
        byte_length: buf.length,
        sha256: glbSha,
        category: item.category,
        license: item.license,
        triangles: item.triangles,
        rigged: Boolean(item.rigged),
        animations: item.animations || [],
      };

      chunks.push(buf);
      if (padLen > 0) chunks.push(Buffer.alloc(padLen, 0));
      offset += buf.length + padLen;
    }

    const packBuf = Buffer.concat(chunks);
    writeFileSync(packPath, packBuf);
    packsMeta.push({
      name: packName,
      sha256: sha256Buf(packBuf),
      bytes: packBuf.length,
      asset_count: slice.length,
    });
    console.log(`[PACK ${p + 1}/${PACK_COUNT}] ${packName}: ${slice.length} assets, ${(packBuf.length / (1024 * 1024)).toFixed(2)} MB`);
  }

  const manifest = {
    schema: 'wishsmith.pantry_packs/1',
    version: catalog.version || '2.1.0',
    total_assets: sorted.length,
    pack_count: PACK_COUNT,
    alignment_bytes: ALIGN,
    packs: packsMeta,
    assets: assetsMap,
  };
  writeFileSync(join(PACKS_DIR, 'pack_manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`PACK_BUILD ok: ${sorted.length} assets bundled across ${PACK_COUNT} packs.`);
  return manifest;
}

async function verifyRangeServer() {
  const manifestPath = join(PACKS_DIR, 'pack_manifest.json');
  if (!existsSync(manifestPath)) throw new Error('Run without --verify first to build packs');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

  const srv = createServer((req, res) => {
    const fileName = (req.url || '').replace(/^\/+/, '').split('?')[0];
    const full = join(PACKS_DIR, fileName);
    if (!existsSync(full) || !fileName.startsWith('pantry_pack_')) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const size = statSync(full).size;
    const range = req.headers.range;
    if (range && range.startsWith('bytes=')) {
      const [sStr, eStr] = range.slice(6).split('-');
      const start = Number(sStr);
      const end = eStr ? Number(eStr) : size - 1;
      res.writeHead(206, {
        'Content-Type': 'application/octet-stream',
        'Accept-Ranges': 'bytes',
        'Content-Range': `bytes ${start}-${end}/${size}`,
        'Content-Length': String(end - start + 1),
      });
      createReadStream(full, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': String(size) });
      createReadStream(full).pipe(res);
    }
  });

  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  let verified = 0;

  try {
    const entries = Object.entries(manifest.assets);
    for (const [id, spec] of entries) {
      const end = spec.byte_offset + spec.byte_length - 1;
      const resp = await fetch(`http://127.0.0.1:${port}/${spec.pack}`, {
        headers: { Range: `bytes=${spec.byte_offset}-${end}` },
      });
      if (resp.status !== 206) {
        throw new Error(`Expected 206 Partial Content for ${id}, got ${resp.status}`);
      }
      const ab = await resp.arrayBuffer();
      const buf = Buffer.from(ab);
      if (buf.length !== spec.byte_length || buf.subarray(0, 4).toString('ascii') !== 'glTF') {
        throw new Error(`Invalid GLB range slice for ${id}`);
      }
      const gotSha = sha256Buf(buf);
      if (gotSha !== spec.sha256) {
        throw new Error(`SHA mismatch for ${id}: ${gotSha} !== ${spec.sha256}`);
      }
      verified++;
    }
    console.log(`RANGE_206_VERIFY ok: ${verified}/${entries.length} GLBs verified via HTTP 206 Partial Content across ${manifest.pack_count} packs.`);
  } finally {
    srv.close();
  }
}

async function main() {
  buildPacks();
  if (process.argv.includes('--verify')) {
    await verifyRangeServer();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
