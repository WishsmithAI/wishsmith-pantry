#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Verifies stamped Pantry Smart GLBs natively inside Godot 4.4.1 (and opt-in Godot 4.7.2)
 * using GLTFDocument.append_from_file() + generate_scene() on all 20 Batch 7 rigged/animated GLBs
 * plus sampled Batch 5, Batch 6, and CC0 GLBs.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

function getArg(flag, fallback = null) {
  const i = process.argv.indexOf(flag);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const GODOT_441 = getArg('--godot', 'C:\\tools\\godot\\Godot_v4.4.1-stable_win64_console.exe');
const GODOT_472 = getArg('--godot47', 'C:\\tools\\godot\\Godot_v4.7.2-stable_win64_console.exe');

function runGodotCheck(godotBin, label, items) {
  if (!existsSync(godotBin)) {
    console.log(`[SKIP ${label}] Binary not found: ${godotBin}`);
    return { skipped: true, ok: true };
  }
  const tmp = mkdtempSync(join(tmpdir(), 'ws-pantry-gd-'));
  try {
    mkdirSync(join(tmp, 'scripts'), { recursive: true });
    writeFileSync(join(tmp, 'project.godot'), `config_version=5\n\n[application]\nconfig/name="PantryGLBVerify"\nconfig/features=PackedStringArray("4.4", "Forward Plus")\n`);
    writeFileSync(join(tmp, 'list.json'), JSON.stringify(items, null, 2));

    const gd = `extends SceneTree

func _walk_counts(n: Node, counts: Dictionary) -> void:
\tif n is Skeleton3D:
\t\tcounts["skeletons"] += 1
\tif n is AnimationPlayer:
\t\tcounts["anim_players"] += 1
\t\tcounts["clips"] += n.get_animation_list().size()
\tif n is MeshInstance3D and n.mesh != null:
\t\tcounts["meshes"] += 1
\tif n is CollisionObject3D:
\t\tvar has_shape := false
\t\tfor ch in n.get_children():
\t\t\tif ch is CollisionShape3D and ch.shape != null:
\t\t\t\thas_shape = true
\t\t\t\tbreak
\t\tif not has_shape:
\t\t\tcounts["collider_errors"] += 1
\tfor c in n.get_children():
\t\t_walk_counts(c, counts)

func _initialize() -> void:
\tvar raw := FileAccess.get_file_as_string("res://list.json")
\tvar items: Array = JSON.parse_string(raw)
\tvar failures := 0
\tvar collider_errors := 0
\tvar batch7_ok := 0
\tfor item in items:
\t\tvar doc := GLTFDocument.new()
\t\tvar state := GLTFState.new()
\t\tvar err := doc.append_from_file(String(item["abs"]), state)
\t\tif err != OK:
\t\t\tpush_error("FAIL parse " + String(item["id"]) + " err=" + str(err))
\t\t\tfailures += 1
\t\t\tcontinue
\t\tvar scene := doc.generate_scene(state)
\t\tif scene == null:
\t\t\tpush_error("FAIL generate_scene " + String(item["id"]))
\t\t\tfailures += 1
\t\t\tcontinue
\t\tvar counts := {"skeletons": 0, "anim_players": 0, "clips": 0, "meshes": 0, "collider_errors": 0}
\t\t_walk_counts(scene, counts)
\t\tif counts["collider_errors"] > 0:
\t\t\tpush_error("FAIL collider " + String(item["id"]) + " CollisionObject3D missing CollisionShape3D")
\t\t\tcollider_errors += counts["collider_errors"]
\t\t\tfailures += 1
\t\tif item.get("expect_rigged", false):
\t\t\tif counts["skeletons"] < 1 or counts["clips"] < 2:
\t\t\t\tpush_error("FAIL rig/anim " + String(item["id"]) + " skel=" + str(counts["skeletons"]) + " clips=" + str(counts["clips"]))
\t\t\t\tfailures += 1
\t\t\telse:
\t\t\t\tbatch7_ok += 1
\t\tscene.free()
\tprint("GODOT_GLB_VERIFY label=${label} total=" + str(items.size()) + " batch7_ok=" + str(batch7_ok) + " collider_errors=" + str(collider_errors) + " failures=" + str(failures))
\tquit(1 if failures > 0 else 0)
`;
    writeFileSync(join(tmp, 'scripts', 'verify.gd'), gd);
    const res = spawnSync(godotBin, ['--headless', '--path', tmp, '--script', 'res://scripts/verify.gd'], {
      encoding: 'utf8',
      timeout: 120000,
    });
    console.log(res.stdout.trim());
    if (res.stderr && res.stderr.trim()) console.error(res.stderr.trim());
    return { skipped: false, ok: res.status === 0 };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function main() {
  const catalog = JSON.parse(readFileSync(join(ROOT, 'catalog.json'), 'utf8'));
  const batch7 = catalog.assets.filter((a) => (a.tags || []).includes('batch7'));
  const batch5 = catalog.assets.filter((a) => (a.tags || []).includes('batch5')).slice(0, 4);
  const batch6 = catalog.assets.filter((a) => (a.tags || []).includes('batch6')).slice(0, 4);
  const cc0 = catalog.assets.filter((a) => a.license === 'CC0-1.0').slice(0, 4);

  const items = [
    ...batch7.map((a) => ({ id: a.id, abs: join(ROOT, a.glb_path || a.file), expect_rigged: true })),
    ...[...batch5, ...batch6, ...cc0].map((a) => ({ id: a.id, abs: join(ROOT, a.glb_path || a.file), expect_rigged: false })),
  ];

  const r441 = runGodotCheck(GODOT_441, 'Godot_4.4.1', items);
  if (!r441.ok) process.exit(1);

  const r472 = runGodotCheck(GODOT_472, 'Godot_4.7.2_opt_in', items);
  if (!r472.skipped && !r472.ok) {
    console.warn('[WARN] Godot 4.7.2 opt-in pass reported issues');
  }
}

main();
