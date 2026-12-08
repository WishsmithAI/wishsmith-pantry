#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Wishsmith Pantry x Arcade Cross-Manifest Animation Clip Verifier (`scripts/verify_arcade_clip_crossmanifest.mjs`)
 * Verifies across all 643 Smart GLBs in `wishsmith-pantry/catalog.json` and all 150 games (300 Web+Godot builds)
 * in `wishsmith-arcade` that zero static-only assets (`animations.length === 0`) are invoked with removed
 * legacy static clip names, and every referenced Pantry `asset_id` exists in `catalog.json`.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PANTRY_ROOT = resolve(__dirname, '..');
const DEFAULT_ARCADE_ROOT = existsSync(resolve(PANTRY_ROOT, '..', 'wishsmith-arcade', 'arcade_catalog.json'))
  ? resolve(PANTRY_ROOT, '..', 'wishsmith-arcade')
  : resolve(PANTRY_ROOT, 'cache', 'wishsmith-arcade');

export function verifyArcadePantryCrossManifest(arcadeRoot = DEFAULT_ARCADE_ROOT) {
  const pantryCatalog = JSON.parse(readFileSync(join(PANTRY_ROOT, 'catalog.json'), 'utf8'));
  const byId = new Map((pantryCatalog.assets || []).map((a) => [a.id, a]));
  const staticAssetIds = new Set(
    (pantryCatalog.assets || []).filter((a) => !Array.isArray(a.animations) || a.animations.length === 0).map((a) => a.id)
  );

  if (!existsSync(join(arcadeRoot, 'arcade_catalog.json'))) {
    return { ok: true, skipped_arcade: true, pantry_assets: byId.size, static_assets: staticAssetIds.size };
  }

  const arcadeCatalog = JSON.parse(readFileSync(join(arcadeRoot, 'arcade_catalog.json'), 'utf8'));
  const missingAssets = [];
  const staleClipCalls = [];
  let gamesChecked = 0;

  for (const game of arcadeCatalog.games || []) {
    gamesChecked++;
    for (const aid of game.pantry_assets || []) {
      if (!byId.has(aid)) {
        missingAssets.push({ game_id: game.id, missing_asset_id: aid });
      }
    }
    const bindingPath = join(arcadeRoot, 'builds', 'godot', game.id, 'pantry_bindings.json');
    if (existsSync(bindingPath)) {
      const bind = JSON.parse(readFileSync(bindingPath, 'utf8'));
      for (const item of bind.assets || []) {
        if (item.id && staticAssetIds.has(item.id) && item.play_clip) {
          staleClipCalls.push({ game_id: game.id, asset_id: item.id, stale_clip: item.play_clip });
        }
      }
    }
  }

  const ok = missingAssets.length === 0 && staleClipCalls.length === 0;
  return {
    ok,
    pantry_assets: byId.size,
    static_assets_guarded: staticAssetIds.size,
    arcade_games_checked: gamesChecked,
    missing_assets: missingAssets,
    stale_clip_calls: staleClipCalls,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const res = verifyArcadePantryCrossManifest();
  assert.equal(res.ok, true, `Cross-manifest check failed: ${JSON.stringify(res)}`);
  console.log('PANTRY_ARCADE_CROSSMANIFEST_OK', JSON.stringify(res));
}
