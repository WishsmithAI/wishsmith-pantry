#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Wishsmith Pantry Embedded GLB Clip Truth Auditor (`[--fix-catalog]`).
 *
 * Parses every GLB binary referenced in catalog.json, extracts the real
 * embedded animation clips (`gltf.animations`) and skin presence (`gltf.skins`),
 * compares them against catalog claims (`animations`, `rigged`), optionally
 * updates `catalog.json` (`--fix-catalog`), and writes `clip_audit_report.json`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

function parseGlbClipTruth(glbPath) {
  const buf = readFileSync(glbPath);
  if (buf.length < 20 || buf.subarray(0, 4).toString('ascii') !== 'glTF') {
    throw new Error(`Invalid GLB header: ${glbPath}`);
  }
  const chunkLen = buf.readUInt32LE(12);
  const chunkType = buf.subarray(16, 20).toString('ascii');
  if (chunkType !== 'JSON' || 20 + chunkLen > buf.length) {
    throw new Error(`Invalid or truncated GLB JSON chunk: ${glbPath}`);
  }
  const gltf = JSON.parse(buf.subarray(20, 20 + chunkLen).toString('utf8'));
  const embedded_animations = (gltf.animations || []).map((a, i) => a.name || `clip_${i}`);
  const has_skin = Array.isArray(gltf.skins) && gltf.skins.length > 0;
  const binStart = 20 + chunkLen + 8;
  const hasBin = binStart <= buf.length && buf.subarray(20 + chunkLen + 4, 20 + chunkLen + 8).toString('ascii') === 'BIN\0';
  const bvs = Array.isArray(gltf.bufferViews) ? gltf.bufferViews : [];
  let has_jpeg = false;
  for (const img of gltf.images || []) {
    const mime = String(img?.mimeType || '').toLowerCase();
    const uri = String(img?.uri || '').toLowerCase();
    if (mime === 'image/jpeg' || mime === 'image/jpg' || /\.jpe?g(?:\?|$)/.test(uri)) {
      has_jpeg = true;
      break;
    }
    if (hasBin && Number.isInteger(img?.bufferView) && bvs[img.bufferView]) {
      const off = binStart + Number(bvs[img.bufferView].byteOffset || 0);
      if (off + 3 <= buf.length && buf[off] === 0xff && buf[off + 1] === 0xd8 && buf[off + 2] === 0xff) {
        has_jpeg = true;
        break;
      }
    }
  }
  return { embedded_animations, has_skin, has_jpeg };
}

function arraysEqual(a, b) {
  return a.length === b.length && a.every((v, idx) => v === b[idx]);
}

function auditCatalog({ fixCatalog }) {
  const catalogPath = join(ROOT, 'catalog.json');
  const reportPath = join(ROOT, 'clip_audit_report.json');
  const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
  const assets = catalog.assets || [];

  let animatedAssets = 0;
  let riggedAssets = 0;
  let jpegViolations = 0;
  let mismatchCountBefore = 0;
  let fixedCount = 0;
  let catalogMutated = false;

  const discrepancies = [];
  const assetsWithClips = [];

  for (const item of assets) {
    const relPath = String(item.glb_path || item.file || '').replace(/\\/g, '/');
    const absPath = join(ROOT, relPath);
    if (!relPath || !existsSync(absPath)) {
      throw new Error(`Missing GLB file for ${item.id}: ${relPath}`);
    }

    const { embedded_animations, has_skin, has_jpeg } = parseGlbClipTruth(absPath);
    if (has_jpeg) {
      jpegViolations++;
      throw new Error(`GLB_JPEG_FORBIDDEN (godot#126124): ${relPath} embeds image/jpeg texture`);
    }
    if (embedded_animations.length > 0) animatedAssets++;
    if (has_skin) riggedAssets++;

    const claimed = Array.isArray(item.animations) ? item.animations : [];
    const claimedSet = new Set(claimed);
    const embeddedSet = new Set(embedded_animations);

    const claimed_missing_clips = claimed.filter((name) => !embeddedSet.has(name));
    const unlisted_embedded_clips = embedded_animations.filter((name) => !claimedSet.has(name));
    const animationsMismatch =
      claimed_missing_clips.length > 0 ||
      unlisted_embedded_clips.length > 0 ||
      !arraysEqual(claimed, embedded_animations);
    const riggedMismatch = Boolean(item.rigged) !== has_skin;
    const hasDiscrepancy = animationsMismatch || riggedMismatch;

    if (hasDiscrepancy) {
      mismatchCountBefore++;
      discrepancies.push({
        id: item.id,
        glb_path: relPath,
        claimed_animations: claimed,
        embedded_animations,
        claimed_missing_clips,
        unlisted_embedded_clips,
        rigged_catalog: Boolean(item.rigged),
        rigged_glb: has_skin,
      });
    }

    if (embedded_animations.length > 0) {
      assetsWithClips.push({
        id: item.id,
        glb_path: relPath,
        rigged: has_skin,
        clip_count: embedded_animations.length,
        embedded_animations,
      });
    }

    if (fixCatalog) {
      const existingEmbedded = Array.isArray(item.embedded_animations) ? item.embedded_animations : null;
      const needsEmbeddedFieldUpdate =
        existingEmbedded === null || !arraysEqual(existingEmbedded, embedded_animations);
      if (hasDiscrepancy || needsEmbeddedFieldUpdate) {
        item.embedded_animations = [...embedded_animations];
        item.animations = [...embedded_animations];
        item.rigged = has_skin;
        catalogMutated = true;
      }
      if (hasDiscrepancy) {
        fixedCount++;
      }
    }
  }

  if (fixCatalog && catalogMutated) {
    writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + '\n', 'utf8');
  }

  const report = {
    schema: 'wishsmith.pantry_clip_audit/1',
    generated_at: new Date().toISOString(),
    fix_applied: fixCatalog,
    total_assets: assets.length,
    animated_assets: animatedAssets,
    rigged_assets: riggedAssets,
    jpeg_texture_violations: jpegViolations,
    mismatch_count_before: mismatchCountBefore,
    mismatch_count_after: fixCatalog ? 0 : mismatchCountBefore,
    fixed_count: fixedCount,
    discrepancies,
    assets_with_clips: assetsWithClips,
  };

  writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');

  console.log(
    `CLIP_AUDIT_OK total=${assets.length} animated=${animatedAssets} fixed=${fixedCount} rigged=${riggedAssets} mismatch_count=${report.mismatch_count_after}`
  );
}

const fixCatalog = process.argv.slice(2).includes('--fix-catalog');
auditCatalog({ fixCatalog });
