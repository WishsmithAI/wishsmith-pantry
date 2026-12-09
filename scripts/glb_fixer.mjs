#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Wishsmith AI
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Wishsmith Pantry — Binary GLB v2 Hardening & Audit Tool (`scripts/glb_fixer.mjs`)
 *
 * Defends against:
 *   1. godotengine/godot#126124 (Blender 5.3.0 / libjpeg-turbo 3.1.3):
 *      Embedded JPEG (`image/jpeg`) carrying `0xFFE2` (`APP2` `ICC_PROFILE` seq=0)
 *      which triggers `ERR_PARSE_ERROR` crash in Godot 4.7.2. Strips `0xFFE2`
 *      segments cleanly while recalculating `bufferViews` and 4-byte GLB alignment.
 *   2. Positive node scale invariant (`scale.x > 0 && scale.y > 0 && scale.z > 0`)
 *      and positive 3x3 matrix determinant (`godot#126151`).
 *   3. Clean-room glTF copyright (`asset.copyright === "Copyright (c) 2026 Wishsmith AI"`,
 *      zero personal founder names).
 *
 * Usage:
 *   node scripts/glb_fixer.mjs --self-test
 *   node scripts/glb_fixer.mjs --scan <dir> [--apply] [--json]
 */

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const GLB_MAGIC = 0x46546c67; // 'glTF'
export const GLB_CHUNK_JSON = 0x4e4f534a; // 'JSON'
export const GLB_CHUNK_BIN = 0x004e4942; // 'BIN\0'
export const CLEAN_ROOM_COPYRIGHT = 'Copyright (c) 2026 Wishsmith AI';

const SKIP_DIRS = new Set(['.git', 'node_modules', '.godot', '.wishsmith-cache']);
const PERSONAL_NAME_RX = /\bnathan\s+chandler\b/i;
const ICC_HEADER = Buffer.from('ICC_PROFILE\0', 'ascii');

function pad4(n) {
  return (4 - (n % 4)) % 4;
}

/**
 * Parse binary GLB v2 container into JSON document and BIN chunk buffer.
 */
export function parseGlbChunks(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 20) {
    return { ok: false, error: 'Buffer too small to be a valid GLB v2 file' };
  }
  const magic = buf.readUInt32LE(0);
  const version = buf.readUInt32LE(4);
  const totalLength = buf.readUInt32LE(8);
  if (magic !== GLB_MAGIC) {
    return { ok: false, error: `Invalid GLB magic 0x${magic.toString(16)}` };
  }
  if (version !== 2) {
    return { ok: false, error: `Unsupported GLB version ${version}` };
  }
  if (totalLength > buf.length) {
    return { ok: false, error: `Truncated GLB: header length=${totalLength} > actual=${buf.length}` };
  }

  let offset = 12;
  let gltf = null;
  let jsonChunkLength = 0;
  let binChunk = null;
  const extraChunks = [];

  while (offset + 8 <= totalLength) {
    const chunkLen = buf.readUInt32LE(offset);
    const chunkType = buf.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + chunkLen;
    if (dataEnd > totalLength) {
      return { ok: false, error: `Chunk at offset ${offset} overflows GLB length` };
    }
    const chunkData = buf.subarray(dataStart, dataEnd);
    if (chunkType === GLB_CHUNK_JSON && gltf === null) {
      jsonChunkLength = chunkLen;
      try {
        gltf = JSON.parse(chunkData.toString('utf8'));
      } catch (err) {
        return { ok: false, error: `Invalid JSON chunk: ${err.message}` };
      }
    } else if (chunkType === GLB_CHUNK_BIN && binChunk === null) {
      binChunk = Buffer.from(chunkData);
    } else {
      extraChunks.push({ type: chunkType, data: Buffer.from(chunkData) });
    }
    offset = dataEnd;
  }

  if (!gltf || typeof gltf !== 'object') {
    return { ok: false, error: 'Missing JSON chunk in GLB' };
  }

  return {
    ok: true,
    version,
    totalLength,
    gltf,
    jsonChunkLength,
    binChunk,
    extraChunks,
  };
}

/**
 * Rebuild a strictly 4-byte-aligned GLB v2 buffer from glTF JSON + optional BIN buffer.
 */
export function buildGlbBuffer(gltf, binChunk = null, extraChunks = []) {
  const cloned = structuredClone(gltf);
  let paddedBin = null;
  if (binChunk && binChunk.length > 0) {
    const bPad = pad4(binChunk.length);
    paddedBin = bPad ? Buffer.concat([binChunk, Buffer.alloc(bPad, 0x00)]) : Buffer.from(binChunk);
    if (!Array.isArray(cloned.buffers) || cloned.buffers.length === 0) {
      cloned.buffers = [{ byteLength: paddedBin.length }];
    } else {
      cloned.buffers[0] = { ...cloned.buffers[0], byteLength: paddedBin.length };
    }
  }

  let jsonBytes = Buffer.from(JSON.stringify(cloned), 'utf8');
  const jPad = pad4(jsonBytes.length);
  if (jPad) {
    jsonBytes = Buffer.concat([jsonBytes, Buffer.alloc(jPad, 0x20)]);
  }

  const parts = [];
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonBytes.length, 0);
  jsonHeader.writeUInt32LE(GLB_CHUNK_JSON, 4);
  parts.push(jsonHeader, jsonBytes);

  if (paddedBin) {
    const binHeader = Buffer.alloc(8);
    binHeader.writeUInt32LE(paddedBin.length, 0);
    binHeader.writeUInt32LE(GLB_CHUNK_BIN, 4);
    parts.push(binHeader, paddedBin);
  }

  for (const ch of extraChunks) {
    const cPad = pad4(ch.data.length);
    const cData = cPad ? Buffer.concat([ch.data, Buffer.alloc(cPad, 0x00)]) : ch.data;
    const cHdr = Buffer.alloc(8);
    cHdr.writeUInt32LE(cData.length, 0);
    cHdr.writeUInt32LE(ch.type, 4);
    parts.push(cHdr, cData);
  }

  const bodyLen = parts.reduce((acc, p) => acc + p.length, 0);
  const totalLen = 12 + bodyLen;
  const glbHeader = Buffer.alloc(12);
  glbHeader.writeUInt32LE(GLB_MAGIC, 0);
  glbHeader.writeUInt32LE(2, 4);
  glbHeader.writeUInt32LE(totalLen, 8);

  return Buffer.concat([glbHeader, ...parts]);
}

/**
 * Inspect a JPEG byte buffer for `0xFFE2` (`APP2` / `ICC_PROFILE`) markers
 * (including `ICC_PROFILE\0` seq=0 from Blender 5.3.0 / libjpeg-turbo 3.1.3)
 * and return a cleaned JPEG buffer with all `0xFFE2` segments stripped.
 */
export function inspectAndStripJpegApp2(jpegBuf) {
  if (!Buffer.isBuffer(jpegBuf) || jpegBuf.length < 4 || jpegBuf[0] !== 0xff || jpegBuf[1] !== 0xd8) {
    return {
      isJpeg: false,
      foundApp2: false,
      foundIccProfile: false,
      foundIccSeqZero: false,
      strippedSegments: 0,
      bytesRemoved: 0,
      cleanedBuffer: jpegBuf,
    };
  }

  const kept = [jpegBuf.subarray(0, 2)]; // SOI 0xFFD8
  let pos = 2;
  let foundApp2 = false;
  let foundIccProfile = false;
  let foundIccSeqZero = false;
  let strippedSegments = 0;
  let bytesRemoved = 0;

  while (pos < jpegBuf.length) {
    if (jpegBuf[pos] !== 0xff) {
      // Unexpected non-marker byte before SOS; preserve remainder verbatim
      kept.push(jpegBuf.subarray(pos));
      break;
    }

    const markerStart = pos;
    while (pos < jpegBuf.length && jpegBuf[pos] === 0xff) {
      pos++;
    }
    if (pos >= jpegBuf.length) {
      kept.push(jpegBuf.subarray(markerStart));
      break;
    }

    const marker = jpegBuf[pos++];

    // Standalone markers with no length field (RST0..RST7, SOI, EOI, TEM, stuffed 0x00)
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      kept.push(jpegBuf.subarray(markerStart, pos));
      if (marker === 0xd9) {
        // EOI
        if (pos < jpegBuf.length) kept.push(jpegBuf.subarray(pos));
        break;
      }
      continue;
    }

    // SOS (0xFFDA): everything from here through EOI is entropy-coded scan data
    if (marker === 0xda) {
      kept.push(jpegBuf.subarray(markerStart));
      break;
    }

    if (pos + 2 > jpegBuf.length) {
      kept.push(jpegBuf.subarray(markerStart));
      break;
    }

    const segLen = jpegBuf.readUInt16BE(pos);
    const segEnd = pos + segLen;
    if (segLen < 2 || segEnd > jpegBuf.length) {
      kept.push(jpegBuf.subarray(markerStart));
      break;
    }

    if (marker === 0xe2) {
      // 0xFFE2 APP2 marker (ICC_PROFILE)
      foundApp2 = true;
      const payload = jpegBuf.subarray(pos + 2, segEnd);
      if (payload.length >= ICC_HEADER.length && payload.subarray(0, ICC_HEADER.length).equals(ICC_HEADER)) {
        foundIccProfile = true;
        if (payload.length >= ICC_HEADER.length + 1 && payload[ICC_HEADER.length] === 0) {
          foundIccSeqZero = true;
        }
      }
      strippedSegments++;
      bytesRemoved += segEnd - markerStart;
      pos = segEnd;
      continue;
    }

    kept.push(jpegBuf.subarray(markerStart, segEnd));
    pos = segEnd;
  }

  return {
    isJpeg: true,
    foundApp2,
    foundIccProfile,
    foundIccSeqZero,
    strippedSegments,
    bytesRemoved,
    cleanedBuffer: strippedSegments > 0 ? Buffer.concat(kept) : jpegBuf,
  };
}

function checkNodeScale(node, idx) {
  const issues = [];
  const label = node?.name || `node[${idx}]`;
  if (Array.isArray(node?.scale) && node.scale.length >= 3) {
    const [sx, sy, sz] = node.scale;
    if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(sz) || sx <= 0 || sy <= 0 || sz <= 0) {
      issues.push({
        code: 'GLB-NEG-SCALE',
        severity: 'error',
        nodeIndex: idx,
        nodeName: label,
        scale: [sx, sy, sz],
        detail: `Node '${label}' has non-positive scale [${sx}, ${sy}, ${sz}] (must satisfy scale.x > 0 && scale.y > 0 && scale.z > 0)`,
      });
    }
  }
  if (Array.isArray(node?.matrix) && node.matrix.length === 16) {
    // glTF matrix is column-major 4x4: upper-left 3x3 columns are [m0,m1,m2], [m4,m5,m6], [m8,m9,m10]
    const m = node.matrix;
    const det =
      m[0] * (m[5] * m[10] - m[6] * m[9]) -
      m[4] * (m[1] * m[10] - m[2] * m[9]) +
      m[8] * (m[1] * m[6] - m[2] * m[5]);
    const c0 = Math.hypot(m[0], m[1], m[2]);
    const c1 = Math.hypot(m[4], m[5], m[6]);
    const c2 = Math.hypot(m[8], m[9], m[10]);
    if (!Number.isFinite(det) || det <= 1e-9 || c0 <= 1e-9 || c1 <= 1e-9 || c2 <= 1e-9) {
      issues.push({
        code: 'GLB-NEG-SCALE',
        severity: 'error',
        nodeIndex: idx,
        nodeName: label,
        det: Number.isFinite(det) ? Number(det.toFixed(6)) : null,
        detail: `Node '${label}' has non-positive matrix scale/determinant (det=${Number.isFinite(det) ? det.toFixed(4) : det})`,
      });
    }
  }
  return issues;
}

/**
 * Audit a GLB v2 buffer (read-only) for:
 *   - Embedded JPEG 0xFFE2 (APP2 ICC_PROFILE seq=0) markers
 *   - Non-positive node scales
 *   - Clean-room asset.copyright compliance
 */
export function auditGlbBuffer(buf) {
  const parsed = parseGlbChunks(buf);
  if (!parsed.ok) {
    return {
      ok: false,
      findings: [{ code: 'GLB-PARSE-ERR', severity: 'error', detail: parsed.error }],
      stats: {
        images: 0,
        jpegImages: 0,
        app2Images: 0,
        iccSeqZeroImages: 0,
        nodes: 0,
        negScaleNodes: 0,
        copyright: null,
      },
    };
  }

  const { gltf, binChunk } = parsed;
  const findings = [];
  const images = Array.isArray(gltf.images) ? gltf.images : [];
  const bufferViews = Array.isArray(gltf.bufferViews) ? gltf.bufferViews : [];
  const nodes = Array.isArray(gltf.nodes) ? gltf.nodes : [];

  let jpegImages = 0;
  let app2Images = 0;
  let iccSeqZeroImages = 0;

  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    if (!img || typeof img !== 'object') continue;
    let imgBuf = null;
    if (typeof img.bufferView === 'number' && binChunk) {
      const bv = bufferViews[img.bufferView];
      if (bv && (bv.buffer === undefined || bv.buffer === 0)) {
        const start = bv.byteOffset || 0;
        const end = start + (bv.byteLength || 0);
        if (start >= 0 && end <= binChunk.length) {
          imgBuf = binChunk.subarray(start, end);
        }
      }
    } else if (typeof img.uri === 'string' && /^data:image\/jpe?g;base64,/i.test(img.uri)) {
      imgBuf = Buffer.from(img.uri.split(',', 2)[1] || '', 'base64');
    }

    if (!imgBuf) continue;
    const isDeclaredJpeg = String(img.mimeType || '').toLowerCase() === 'image/jpeg';
    const isJpegSig = imgBuf.length >= 2 && imgBuf[0] === 0xff && imgBuf[1] === 0xd8;
    if (!isDeclaredJpeg && !isJpegSig) continue;

    jpegImages++;
    const check = inspectAndStripJpegApp2(imgBuf);
    if (check.foundApp2) {
      app2Images++;
      if (check.foundIccSeqZero) iccSeqZeroImages++;
      findings.push({
        code: 'GLB-JPEG-APP2-ICC',
        severity: 'error',
        imageIndex: i,
        bufferView: img.bufferView ?? null,
        iccProfile: check.foundIccProfile,
        iccSeqZero: check.foundIccSeqZero,
        strippedSegments: check.strippedSegments,
        bytesRemoved: check.bytesRemoved,
        detail: `Embedded JPEG image[${i}] contains 0xFFE2 APP2 marker (${check.foundIccSeqZero ? 'ICC_PROFILE seq=0 — godot#126124 crash' : check.foundIccProfile ? 'ICC_PROFILE' : 'APP2'}, ${check.bytesRemoved} bytes)`,
      });
    }
  }

  let negScaleNodes = 0;
  for (let i = 0; i < nodes.length; i++) {
    const scaleIssues = checkNodeScale(nodes[i], i);
    if (scaleIssues.length > 0) {
      negScaleNodes++;
      findings.push(...scaleIssues);
    }
  }

  const copyright = typeof gltf.asset?.copyright === 'string' ? gltf.asset.copyright : null;
  if (copyright !== CLEAN_ROOM_COPYRIGHT) {
    const hasPersonalName = Boolean(copyright && PERSONAL_NAME_RX.test(copyright));
    findings.push({
      code: 'GLB-COPYRIGHT-CLEANROOM',
      severity: hasPersonalName ? 'error' : 'warn',
      copyright,
      hasPersonalName,
      detail: hasPersonalName
        ? `asset.copyright contains personal founder name ('${copyright}'); must be '${CLEAN_ROOM_COPYRIGHT}'`
        : `asset.copyright is '${copyright ?? '<unset>'}'; expected '${CLEAN_ROOM_COPYRIGHT}'`,
    });
  }

  return {
    ok: findings.every((f) => f.severity !== 'error'),
    findings,
    stats: {
      images: images.length,
      jpegImages,
      app2Images,
      iccSeqZeroImages,
      nodes: nodes.length,
      negScaleNodes,
      copyright,
    },
  };
}

/**
 * Rebuild BIN chunk with replaced bufferView payloads while keeping every bufferView
 * 4-byte aligned and preserving non-replaced bufferView bytes verbatim.
 */
function rebuildBinWithReplacedViews(gltf, binChunk, replacementsByBvIndex) {
  const bufferViews = Array.isArray(gltf.bufferViews) ? gltf.bufferViews : [];
  const replacedIndices = [...replacementsByBvIndex.keys()].sort((a, b) => {
    const offA = bufferViews[a]?.byteOffset || 0;
    const offB = bufferViews[b]?.byteOffset || 0;
    return offA - offB;
  });

  // Check if any replaced bufferView overlaps any other bufferView
  let hasOverlap = false;
  for (const bvIdx of replacedIndices) {
    const bv = bufferViews[bvIdx];
    const start = bv.byteOffset || 0;
    const end = start + (bv.byteLength || 0);
    for (let j = 0; j < bufferViews.length; j++) {
      if (j === bvIdx) continue;
      const other = bufferViews[j];
      if (!other || (other.buffer !== undefined && other.buffer !== 0)) continue;
      const oStart = other.byteOffset || 0;
      const oEnd = oStart + (other.byteLength || 0);
      if (oStart < end && start < oEnd) {
        hasOverlap = true;
        break;
      }
    }
    if (hasOverlap) break;
  }

  if (hasOverlap) {
    // Safe fallback: append cleaned images at 4-byte aligned offsets at end of BIN chunk
    const chunks = [binChunk];
    let cursor = binChunk.length;
    const initPad = pad4(cursor);
    if (initPad) {
      chunks.push(Buffer.alloc(initPad, 0x00));
      cursor += initPad;
    }
    for (const bvIdx of replacedIndices) {
      const replacement = replacementsByBvIndex.get(bvIdx);
      const newBvIdx = bufferViews.length;
      bufferViews.push({
        buffer: 0,
        byteOffset: cursor,
        byteLength: replacement.length,
      });
      for (const img of gltf.images || []) {
        if (img && img.bufferView === bvIdx) {
          img.bufferView = newBvIdx;
        }
      }
      chunks.push(replacement);
      cursor += replacement.length;
      const p = pad4(cursor);
      if (p) {
        chunks.push(Buffer.alloc(p, 0x00));
        cursor += p;
      }
    }
    return Buffer.concat(chunks);
  }

  // Standard clean splice-and-compact preserving 4-byte alignment for all subsequent bufferViews
  const outParts = [];
  let srcCursor = 0;
  let dstCursor = 0;
  const shiftLog = []; // [{ oldEnd, delta }]

  for (const bvIdx of replacedIndices) {
    const bv = bufferViews[bvIdx];
    const oldStart = bv.byteOffset || 0;
    const oldLen = bv.byteLength || 0;
    const oldEnd = oldStart + oldLen;
    const oldPaddedEnd = Math.min(binChunk.length, oldEnd + pad4(oldEnd));

    // Copy untouched region before this bufferView
    if (oldStart > srcCursor) {
      const prefix = binChunk.subarray(srcCursor, oldStart);
      outParts.push(prefix);
      dstCursor += prefix.length;
    }

    // Ensure replacement starts at 4-byte aligned offset
    const prePad = pad4(dstCursor);
    if (prePad) {
      outParts.push(Buffer.alloc(prePad, 0x00));
      dstCursor += prePad;
    }

    const newOffset = dstCursor;
    const replacement = replacementsByBvIndex.get(bvIdx);
    outParts.push(replacement);
    dstCursor += replacement.length;

    // Pad after replacement to 4-byte boundary so all subsequent views stay 4-byte aligned
    const postPad = pad4(dstCursor);
    if (postPad) {
      outParts.push(Buffer.alloc(postPad, 0x00));
      dstCursor += postPad;
    }

    bv.byteOffset = newOffset;
    bv.byteLength = replacement.length;

    const delta = dstCursor - oldPaddedEnd;
    shiftLog.push({ oldBoundary: oldPaddedEnd, delta });
    srcCursor = oldPaddedEnd;
  }

  if (srcCursor < binChunk.length) {
    const tail = binChunk.subarray(srcCursor);
    outParts.push(tail);
    dstCursor += tail.length;
  }

  // Update byteOffset of every non-replaced bufferView in buffer 0 according to cumulative shifts
  for (let j = 0; j < bufferViews.length; j++) {
    if (replacementsByBvIndex.has(j)) continue;
    const bv = bufferViews[j];
    if (!bv || (bv.buffer !== undefined && bv.buffer !== 0)) continue;
    const origOff = bv.byteOffset || 0;
    let totalDelta = 0;
    for (const s of shiftLog) {
      if (origOff >= s.oldBoundary) {
        totalDelta += s.delta;
      }
    }
    if (totalDelta !== 0) {
      bv.byteOffset = origOff + totalDelta;
    }
  }

  return Buffer.concat(outParts);
}

/**
 * Fix a GLB v2 buffer:
 *   - Strips 0xFFE2 APP2 ICC_PROFILE segments from embedded JPEGs and recalculates bufferViews + 4-byte alignment
 *   - Enforces `asset.copyright = "Copyright (c) 2026 Wishsmith AI"`
 *   - Validates positive node scales (optionally normalizing if `opts.fixNegativeScale === true`)
 */
export function fixGlbBuffer(buf, opts = {}) {
  const parsed = parseGlbChunks(buf);
  if (!parsed.ok) {
    return {
      ok: false,
      changed: false,
      buffer: buf,
      actions: [],
      findings: [{ code: 'GLB-PARSE-ERR', severity: 'error', detail: parsed.error }],
    };
  }

  const gltf = structuredClone(parsed.gltf);
  let binChunk = parsed.binChunk ? Buffer.from(parsed.binChunk) : null;
  const actions = [];

  const images = Array.isArray(gltf.images) ? gltf.images : [];
  const bufferViews = Array.isArray(gltf.bufferViews) ? gltf.bufferViews : [];
  const replacementsByBvIndex = new Map();

  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    if (!img || typeof img !== 'object') continue;

    if (typeof img.bufferView === 'number' && binChunk) {
      if (replacementsByBvIndex.has(img.bufferView)) continue;
      const bv = bufferViews[img.bufferView];
      if (!bv || (bv.buffer !== undefined && bv.buffer !== 0)) continue;
      const start = bv.byteOffset || 0;
      const end = start + (bv.byteLength || 0);
      if (start < 0 || end > binChunk.length) continue;
      const imgBuf = binChunk.subarray(start, end);
      const isDeclaredJpeg = String(img.mimeType || '').toLowerCase() === 'image/jpeg';
      const isJpegSig = imgBuf.length >= 2 && imgBuf[0] === 0xff && imgBuf[1] === 0xd8;
      if (!isDeclaredJpeg && !isJpegSig) continue;

      const stripped = inspectAndStripJpegApp2(imgBuf);
      if (stripped.foundApp2 && stripped.bytesRemoved > 0) {
        replacementsByBvIndex.set(img.bufferView, stripped.cleanedBuffer);
        actions.push({
          code: 'FIX-GLB-JPEG-APP2',
          imageIndex: i,
          bufferView: img.bufferView,
          iccSeqZero: stripped.foundIccSeqZero,
          bytesRemoved: stripped.bytesRemoved,
          detail: `Stripped ${stripped.strippedSegments} 0xFFE2 APP2 segment(s) (${stripped.bytesRemoved} bytes) from JPEG image[${i}]`,
        });
      }
    } else if (typeof img.uri === 'string' && /^data:image\/jpe?g;base64,/i.test(img.uri)) {
      const [prefix, b64] = img.uri.split(',', 2);
      const imgBuf = Buffer.from(b64 || '', 'base64');
      const stripped = inspectAndStripJpegApp2(imgBuf);
      if (stripped.foundApp2 && stripped.bytesRemoved > 0) {
        img.uri = `${prefix},${stripped.cleanedBuffer.toString('base64')}`;
        actions.push({
          code: 'FIX-GLB-JPEG-APP2',
          imageIndex: i,
          bufferView: null,
          iccSeqZero: stripped.foundIccSeqZero,
          bytesRemoved: stripped.bytesRemoved,
          detail: `Stripped ${stripped.strippedSegments} 0xFFE2 APP2 segment(s) (${stripped.bytesRemoved} bytes) from data-URI JPEG image[${i}]`,
        });
      }
    }
  }

  if (replacementsByBvIndex.size > 0 && binChunk) {
    binChunk = rebuildBinWithReplacedViews(gltf, binChunk, replacementsByBvIndex);
  }

  // Enforce clean-room copyright
  gltf.asset = gltf.asset && typeof gltf.asset === 'object' ? gltf.asset : { version: '2.0' };
  if (gltf.asset.copyright !== CLEAN_ROOM_COPYRIGHT) {
    const prev = gltf.asset.copyright ?? '<unset>';
    gltf.asset.copyright = CLEAN_ROOM_COPYRIGHT;
    actions.push({
      code: 'FIX-GLB-COPYRIGHT',
      detail: `Normalized asset.copyright '${prev}' -> '${CLEAN_ROOM_COPYRIGHT}'`,
    });
  }

  // Optional positive-scale normalization
  if (opts.fixNegativeScale && Array.isArray(gltf.nodes)) {
    for (let i = 0; i < gltf.nodes.length; i++) {
      const node = gltf.nodes[i];
      if (Array.isArray(node?.scale) && node.scale.length >= 3) {
        const fixed = node.scale.map((v) => (!Number.isFinite(v) || v === 0 ? 1 : Math.abs(v)));
        if (fixed.some((v, idx) => v !== node.scale[idx])) {
          const prev = [...node.scale];
          node.scale = fixed;
          actions.push({
            code: 'FIX-GLB-POS-SCALE',
            nodeIndex: i,
            detail: `Normalized node[${i}] scale [${prev.join(', ')}] -> [${fixed.join(', ')}]`,
          });
        }
      }
    }
  }

  const changed = actions.length > 0;
  const outBuffer = changed ? buildGlbBuffer(gltf, binChunk, parsed.extraChunks) : buf;
  const postAudit = auditGlbBuffer(outBuffer);

  return {
    ok: postAudit.ok,
    changed,
    buffer: outBuffer,
    actions,
    findings: postAudit.findings,
    stats: postAudit.stats,
  };
}

function walkGlbs(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(e.name)) continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) walkGlbs(full, out);
    else if (e.isFile() && e.name.toLowerCase().endsWith('.glb')) out.push(full);
  }
  return out;
}

export function scanGlbDirectory(targetDir, opts = {}) {
  const absDir = resolve(targetDir);
  const apply = Boolean(opts.apply);
  const files = walkGlbs(absDir);

  let cleanGlbs = 0;
  let errorGlbs = 0;
  let warnOnlyGlbs = 0;
  let jpegGlbCount = 0;
  let app2JpegCount = 0;
  let iccSeqZeroCount = 0;
  let negScaleCount = 0;
  let copyrightPersonalCount = 0;
  let copyrightMissingOrOtherCount = 0;
  let parseErrors = 0;
  let appliedCount = 0;
  const errorSamples = [];
  const warnSamples = [];

  for (const full of files) {
    const rel = relative(absDir, full).replace(/\\/g, '/');
    const raw = readFileSync(full);
    const audit = auditGlbBuffer(raw);

    if (audit.stats.jpegImages > 0) jpegGlbCount++;
    if (audit.stats.app2Images > 0) app2JpegCount++;
    if (audit.stats.iccSeqZeroImages > 0) iccSeqZeroCount++;
    if (audit.stats.negScaleNodes > 0) negScaleCount++;

    for (const f of audit.findings) {
      if (f.code === 'GLB-PARSE-ERR') parseErrors++;
      if (f.code === 'GLB-COPYRIGHT-CLEANROOM') {
        if (f.hasPersonalName) copyrightPersonalCount++;
        else copyrightMissingOrOtherCount++;
      }
    }

    const hasError = audit.findings.some((f) => f.severity === 'error');
    const hasWarn = audit.findings.some((f) => f.severity === 'warn');
    if (hasError) {
      errorGlbs++;
      if (errorSamples.length < 25) {
        errorSamples.push({ file: rel, findings: audit.findings.filter((f) => f.severity === 'error').map((f) => `${f.code}: ${f.detail}`) });
      }
    } else if (hasWarn) {
      warnOnlyGlbs++;
      if (warnSamples.length < 10) {
        warnSamples.push({ file: rel, findings: audit.findings.map((f) => `${f.code}: ${f.detail}`) });
      }
    } else {
      cleanGlbs++;
    }

    if (apply && (hasError || hasWarn)) {
      const fixed = fixGlbBuffer(raw, { fixNegativeScale: Boolean(opts.fixNegativeScale) });
      if (fixed.changed) {
        writeFileSync(full, fixed.buffer);
        appliedCount++;
      }
    }
  }

  return {
    ok: errorGlbs === 0,
    targetDir: absDir,
    mode: apply ? 'apply' : 'read-only-audit',
    totalGlbs: files.length,
    cleanGlbs,
    warnOnlyGlbs,
    errorGlbs,
    jpegGlbCount,
    app2JpegCount,
    iccSeqZeroCount,
    negScaleCount,
    copyrightPersonalCount,
    copyrightMissingOrOtherCount,
    parseErrors,
    appliedCount,
    errorSamples,
    warnSamples,
  };
}

/**
 * Build a minimal valid synthetic JPEG containing a Blender 5.3.0 / libjpeg-turbo 3.1.3
 * `0xFFE2` APP2 `ICC_PROFILE\0` seq=0 marker segment so `--self-test` verifies stripping cleanly.
 */
function buildSyntheticJpegWithIccSeq0() {
  const soi = Buffer.from([0xff, 0xd8]);
  // APP0 JFIF (len=16)
  const app0 = Buffer.from([
    0xff, 0xe0, 0x00, 0x10,
    0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
  ]);
  // APP2 ICC_PROFILE\0 with seq=0, total=1 + 10 dummy profile bytes (len = 2 + 12 + 2 + 10 = 26)
  const iccPayload = Buffer.concat([
    Buffer.from('ICC_PROFILE\0', 'ascii'),
    Buffer.from([0x00, 0x01]), // seq=0 (the godot#126124 crash trigger!), total=1
    Buffer.from('DUMMYICC00', 'ascii'),
  ]);
  const app2Hdr = Buffer.alloc(4);
  app2Hdr[0] = 0xff;
  app2Hdr[1] = 0xe2;
  app2Hdr.writeUInt16BE(iccPayload.length + 2, 2);
  const app2 = Buffer.concat([app2Hdr, iccPayload]);

  // Minimal SOF0 marker (1x1 grayscale) + SOS + scan data + EOI
  const sof0 = Buffer.from([0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00]);
  const sos = Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x7f, 0x00]);
  const eoi = Buffer.from([0xff, 0xd9]);

  return {
    withApp2: Buffer.concat([soi, app0, app2, sof0, sos, eoi]),
    expectedClean: Buffer.concat([soi, app0, sof0, sos, eoi]),
    app2Size: app2.length,
  };
}

export function runSelfTest() {
  // Test 1: Synthetic GLB with 0xFFE2 APP2 ICC_PROFILE seq=0 JPEG + trailing bufferView + personal founder copyright
  const posArr = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const posBuf = Buffer.from(posArr.buffer, posArr.byteOffset, posArr.byteLength); // 36 bytes
  const normArr = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]);
  const normBuf = Buffer.from(normArr.buffer, normArr.byteOffset, normArr.byteLength); // 36 bytes
  const jpeg = buildSyntheticJpegWithIccSeq0();
  const jpegPad = pad4(jpeg.withApp2.length);
  const bv1Offset = posBuf.length; // 36
  const bv2Offset = bv1Offset + jpeg.withApp2.length + jpegPad;
  const binChunk = Buffer.concat([posBuf, jpeg.withApp2, Buffer.alloc(jpegPad, 0x00), normBuf]);

  const gltfInput = {
    asset: {
      version: '2.0',
      generator: 'Blender 5.3.0',
      copyright: 'Copyright (c) 2026 Nathan Chandler',
    },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: 'Crate', mesh: 0, scale: [1, 1, 1] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 } }] }],
    images: [{ mimeType: 'image/jpeg', bufferView: 1 }],
    textures: [{ source: 0 }],
    buffers: [{ byteLength: binChunk.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posBuf.length },
      { buffer: 0, byteOffset: bv1Offset, byteLength: jpeg.withApp2.length },
      { buffer: 0, byteOffset: bv2Offset, byteLength: normBuf.length },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
      { bufferView: 2, componentType: 5126, count: 3, type: 'VEC3' },
    ],
  };

  const dirtyGlb = buildGlbBuffer(gltfInput, binChunk);
  const preAudit = auditGlbBuffer(dirtyGlb);
  assert.equal(preAudit.ok, false, 'Expected dirty GLB audit to fail');
  assert.ok(preAudit.findings.some((f) => f.code === 'GLB-JPEG-APP2-ICC' && f.iccSeqZero === true), 'Expected 0xFFE2 ICC seq=0 detection');
  assert.ok(preAudit.findings.some((f) => f.code === 'GLB-COPYRIGHT-CLEANROOM' && f.hasPersonalName === true), 'Expected personal copyright detection');

  const fixed = fixGlbBuffer(dirtyGlb);
  assert.equal(fixed.ok, true, `Expected fixed GLB to pass audit: ${JSON.stringify(fixed.findings)}`);
  assert.equal(fixed.changed, true);
  assert.equal(fixed.buffer.length % 4, 0, 'GLB total byteLength must be 4-byte aligned');
  assert.equal(fixed.buffer.readUInt32LE(8), fixed.buffer.length, 'GLB header length must match buffer length');

  const reparsed = parseGlbChunks(fixed.buffer);
  assert.equal(reparsed.ok, true);
  assert.equal(reparsed.jsonChunkLength % 4, 0, 'JSON chunk must be 4-byte aligned');
  assert.equal(reparsed.binChunk.length % 4, 0, 'BIN chunk must be 4-byte aligned');
  assert.equal(reparsed.gltf.asset.copyright, CLEAN_ROOM_COPYRIGHT);

  // Verify stripped JPEG exact bytes and zero 0xFFE2 markers
  const newImgBv = reparsed.gltf.bufferViews[1];
  assert.equal(newImgBv.byteOffset % 4, 0, 'Image bufferView must be 4-byte aligned');
  assert.equal(newImgBv.byteLength, jpeg.expectedClean.length);
  const outJpeg = reparsed.binChunk.subarray(newImgBv.byteOffset, newImgBv.byteOffset + newImgBv.byteLength);
  assert.equal(Buffer.compare(outJpeg, jpeg.expectedClean), 0, 'Stripped JPEG bytes must match clean JPEG exactly');
  assert.equal(inspectAndStripJpegApp2(outJpeg).foundApp2, false, 'No 0xFFE2 marker may remain');

  // Verify trailing bufferView (normals) recalculated offset, 4-byte alignment, and byte-exact integrity
  const newNormBv = reparsed.gltf.bufferViews[2];
  assert.equal(newNormBv.byteOffset % 4, 0, 'Trailing bufferView must remain 4-byte aligned');
  assert.ok(newNormBv.byteOffset < bv2Offset, 'Trailing bufferView offset should compact after stripping APP2');
  const outNorm = reparsed.binChunk.subarray(newNormBv.byteOffset, newNormBv.byteOffset + newNormBv.byteLength);
  assert.equal(Buffer.compare(outNorm, normBuf), 0, 'Trailing normal bufferView bytes must be preserved byte-for-byte');

  // Verify post-fix audit is 100% clean
  const postAudit = auditGlbBuffer(fixed.buffer);
  assert.equal(postAudit.ok, true);
  assert.equal(postAudit.findings.length, 0);

  // Test 2: Negative / zero node scale & negative-determinant matrix detection
  const negScaleGlb = buildGlbBuffer({
    asset: { version: '2.0', copyright: CLEAN_ROOM_COPYRIGHT },
    nodes: [
      { name: 'MirroredHero', scale: [-1, 1, 1] },
      { name: 'FlatCollider', scale: [1, 0, 1] },
      {
        name: 'MirroredMatrixNode',
        matrix: [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
      },
      { name: 'ValidProp', scale: [1.5, 1.5, 1.5] },
    ],
  });
  const negAudit = auditGlbBuffer(negScaleGlb);
  assert.equal(negAudit.ok, false, 'Expected negative-scale GLB audit to fail');
  assert.equal(negAudit.stats.negScaleNodes, 3, 'Expected 3 non-positive scale nodes detected');
  assert.equal(negAudit.findings.filter((f) => f.code === 'GLB-NEG-SCALE').length, 3);

  console.log(
    JSON.stringify({
      ok: true,
      test: 'pantry_glb_fixer_selftest',
      app2_bytes_stripped: jpeg.app2Size,
      old_trailing_bv_offset: bv2Offset,
      new_trailing_bv_offset: newNormBv.byteOffset,
      clean_room_copyright: reparsed.gltf.asset.copyright,
      neg_scale_nodes_detected: negAudit.stats.negScaleNodes,
    }),
  );
  return true;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  if (args.includes('--self-test')) {
    runSelfTest();
    process.exit(0);
  }
  const scanIdx = args.indexOf('--scan');
  if (scanIdx !== -1) {
    const dir = args[scanIdx + 1] || '.';
    const apply = args.includes('--apply');
    const fixNegativeScale = args.includes('--fix-negative-scale');
    const report = scanGlbDirectory(dir, { apply, fixNegativeScale });
    console.log(JSON.stringify(report, null, 2));
    process.exit(report.parseErrors > 0 ? 1 : 0);
  }
  console.error('Usage: node scripts/glb_fixer.mjs --self-test | --scan <dir> [--apply] [--fix-negative-scale]');
  process.exit(2);
}
