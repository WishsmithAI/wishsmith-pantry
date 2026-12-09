#!/usr/bin/env python3
# SPDX-FileCopyrightText: Copyright (c) 2026 Wishsmith AI
# SPDX-License-Identifier: Apache-2.0
"""
Wishsmith Pantry — Clean-Room 6-Morphology Procedural Joint & Skinning Rigger
Zero bpy / zero Blender GPL dependency · Zero GPU VRAM (+0 MiB) · Pure Python + optional NumPy.

Supported morphologies (v3.1 Wave 4 R&D):
  1. biped      — Humanoid / hero adventurer (16 joints)
  2. quadruped  — Animal / companion creature (18 joints)
  3. avian      — Winged bird / sky glider creature (14 joints)
  4. serpentine — Multi-segment ribbon / serpent / vine rig (12 joints)
  5. arachnid   — 8-legged articulated walker / crab / beetle (20 joints)
  6. mech       — Articulated industrial / arena walker mech (15 joints)

Computes deterministic rest-pose skeletons, inverse bind matrices (4x4 column-major glTF 2.0),
distance-weighted 4-influence skinning weights (JOINTS_0 / WEIGHTS_0 normalized to sum == 1.0),
and procedural idle/walk keyframe clips ready for glTF 2.0 / Three.js SkinnedMesh export.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from typing import Dict, List, Sequence, Tuple

Vec3 = Tuple[float, float, float]


def _dist(a: Vec3, b: Vec3) -> float:
    return math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)


def _point_segment_dist(p: Vec3, a: Vec3, b: Vec3) -> float:
    ab = (b[0] - a[0], b[1] - a[1], b[2] - a[2])
    ap = (p[0] - a[0], p[1] - a[1], p[2] - a[2])
    ab_len2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2]
    if ab_len2 <= 1e-9:
        return _dist(p, a)
    t = max(0.0, min(1.0, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / ab_len2))
    proj = (a[0] + t * ab[0], a[1] + t * ab[1], a[2] + t * ab[2])
    return _dist(p, proj)


def _inv_translation_mat4_col_major(pos: Vec3) -> List[float]:
    return [
        1.0, 0.0, 0.0, 0.0,
        0.0, 1.0, 0.0, 0.0,
        0.0, 0.0, 1.0, 0.0,
        -pos[0], -pos[1], -pos[2], 1.0,
    ]


# Normalized rest-pose joint templates in canonical [x in -0.5..0.5, y in 0..1, z in -0.5..0.5] box
MORPHOLOGY_TEMPLATES: Dict[str, List[Tuple[str, int, Vec3]]] = {
    "biped": [
        ("root", -1, (0.0, 0.48, 0.0)),
        ("spine", 0, (0.0, 0.62, 0.0)),
        ("chest", 1, (0.0, 0.76, 0.0)),
        ("neck", 2, (0.0, 0.85, 0.0)),
        ("head", 3, (0.0, 0.94, 0.02)),
        ("shoulder_l", 2, (-0.18, 0.78, 0.0)),
        ("elbow_l", 5, (-0.32, 0.62, 0.02)),
        ("hand_l", 6, (-0.42, 0.46, 0.04)),
        ("shoulder_r", 2, (0.18, 0.78, 0.0)),
        ("elbow_r", 8, (0.32, 0.62, 0.02)),
        ("hand_r", 9, (0.42, 0.46, 0.04)),
        ("hip_l", 0, (-0.12, 0.44, 0.0)),
        ("knee_l", 11, (-0.13, 0.24, 0.03)),
        ("foot_l", 12, (-0.13, 0.04, 0.06)),
        ("hip_r", 0, (0.12, 0.44, 0.0)),
        ("knee_r", 14, (0.13, 0.24, 0.03)),
        ("foot_r", 15, (0.13, 0.04, 0.06)),
    ],
    "quadruped": [
        ("pelvis", -1, (0.0, 0.50, -0.22)),
        ("spine_mid", 0, (0.0, 0.54, 0.0)),
        ("chest", 1, (0.0, 0.56, 0.24)),
        ("neck", 2, (0.0, 0.68, 0.36)),
        ("head", 3, (0.0, 0.78, 0.46)),
        ("tail_0", 0, (0.0, 0.52, -0.36)),
        ("tail_1", 5, (0.0, 0.56, -0.48)),
        ("front_hip_l", 2, (-0.16, 0.48, 0.24)),
        ("front_knee_l", 7, (-0.17, 0.26, 0.25)),
        ("front_paw_l", 8, (-0.17, 0.04, 0.27)),
        ("front_hip_r", 2, (0.16, 0.48, 0.24)),
        ("front_knee_r", 10, (0.17, 0.26, 0.25)),
        ("front_paw_r", 11, (0.17, 0.04, 0.27)),
        ("back_hip_l", 0, (-0.16, 0.46, -0.22)),
        ("back_knee_l", 13, (-0.17, 0.25, -0.26)),
        ("back_paw_l", 14, (-0.17, 0.04, -0.22)),
        ("back_hip_r", 0, (0.16, 0.46, -0.22)),
        ("back_knee_r", 16, (0.17, 0.25, -0.26)),
        ("back_paw_r", 17, (0.17, 0.04, -0.22)),
    ],
    "avian": [
        ("root", -1, (0.0, 0.52, 0.0)),
        ("chest", 0, (0.0, 0.60, 0.14)),
        ("neck", 1, (0.0, 0.72, 0.24)),
        ("head", 2, (0.0, 0.82, 0.32)),
        ("tail_fan", 0, (0.0, 0.50, -0.32)),
        ("wing_root_l", 1, (-0.12, 0.62, 0.10)),
        ("wing_mid_l", 5, (-0.34, 0.66, 0.04)),
        ("wing_tip_l", 6, (-0.50, 0.64, -0.04)),
        ("wing_root_r", 1, (0.12, 0.62, 0.10)),
        ("wing_mid_r", 8, (0.34, 0.66, 0.04)),
        ("wing_tip_r", 9, (0.50, 0.64, -0.04)),
        ("leg_l", 0, (-0.09, 0.30, -0.02)),
        ("talon_l", 11, (-0.09, 0.05, 0.04)),
        ("leg_r", 0, (0.09, 0.30, -0.02)),
        ("talon_r", 13, (0.09, 0.05, 0.04)),
    ],
    "serpentine": [
        (f"seg_{i:02d}", i - 1, (0.0, 0.14 + (0.06 if i == 0 else 0.0), 0.45 - i * 0.082))
        for i in range(12)
    ],
    "arachnid": [
        ("thorax", -1, (0.0, 0.36, 0.06)),
        ("abdomen", 0, (0.0, 0.40, -0.26)),
        ("head", 0, (0.0, 0.34, 0.28)),
        ("leg_fl1_mid", 0, (-0.28, 0.44, 0.22)),
        ("leg_fl1_tip", 3, (-0.46, 0.04, 0.30)),
        ("leg_fl2_mid", 0, (-0.32, 0.44, 0.08)),
        ("leg_fl2_tip", 5, (-0.50, 0.04, 0.10)),
        ("leg_bl1_mid", 0, (-0.32, 0.44, -0.08)),
        ("leg_bl1_tip", 7, (-0.48, 0.04, -0.14)),
        ("leg_bl2_mid", 0, (-0.26, 0.44, -0.22)),
        ("leg_bl2_tip", 9, (-0.42, 0.04, -0.34)),
        ("leg_fr1_mid", 0, (0.28, 0.44, 0.22)),
        ("leg_fr1_tip", 11, (0.46, 0.04, 0.30)),
        ("leg_fr2_mid", 0, (0.32, 0.44, 0.08)),
        ("leg_fr2_tip", 13, (0.50, 0.04, 0.10)),
        ("leg_br1_mid", 0, (0.32, 0.44, -0.08)),
        ("leg_br1_tip", 15, (0.48, 0.04, -0.14)),
        ("leg_br2_mid", 0, (0.26, 0.44, -0.22)),
        ("leg_br2_tip", 17, (0.42, 0.04, -0.34)),
    ],
    "mech": [
        ("pelvis", -1, (0.0, 0.46, 0.0)),
        ("cockpit_torso", 0, (0.0, 0.70, 0.04)),
        ("sensor_head", 1, (0.0, 0.90, 0.08)),
        ("pod_l", 1, (-0.24, 0.80, 0.0)),
        ("arm_l", 3, (-0.36, 0.60, 0.12)),
        ("claw_l", 4, (-0.38, 0.44, 0.26)),
        ("pod_r", 1, (0.24, 0.80, 0.0)),
        ("arm_r", 6, (0.36, 0.60, 0.12)),
        ("claw_r", 7, (0.38, 0.44, 0.26)),
        ("thigh_l", 0, (-0.18, 0.40, 0.0)),
        ("reverse_knee_l", 9, (-0.20, 0.24, -0.10)),
        ("stomp_foot_l", 10, (-0.20, 0.04, 0.06)),
        ("thigh_r", 0, (0.18, 0.40, 0.0)),
        ("reverse_knee_r", 12, (0.20, 0.24, -0.10)),
        ("stomp_foot_r", 13, (0.20, 0.04, 0.06)),
    ],
}


def build_skeleton(morphology: str, bounds_min: Vec3 = (-0.5, 0.0, -0.5), bounds_max: Vec3 = (0.5, 1.0, 0.5)) -> Dict:
    if morphology not in MORPHOLOGY_TEMPLATES:
        raise ValueError(f"Unsupported morphology '{morphology}'. Valid: {sorted(MORPHOLOGY_TEMPLATES.keys())}")
    sx = max(1e-4, bounds_max[0] - bounds_min[0])
    sy = max(1e-4, bounds_max[1] - bounds_min[1])
    sz = max(1e-4, bounds_max[2] - bounds_min[2])
    cx = 0.5 * (bounds_min[0] + bounds_max[0])
    cz = 0.5 * (bounds_min[2] + bounds_max[2])

    joints = []
    ibms = []
    for idx, (name, parent, norm_pos) in enumerate(MORPHOLOGY_TEMPLATES[morphology]):
        world_pos = (
            round(cx + norm_pos[0] * sx, 6),
            round(bounds_min[1] + norm_pos[1] * sy, 6),
            round(cz + norm_pos[2] * sz, 6),
        )
        joints.append({"index": idx, "name": name, "parent": parent, "position": list(world_pos)})
        ibms.append(_inv_translation_mat4_col_major(world_pos))

    return {
        "schema": "wishsmith.vibe_motion_rig/1",
        "morphology": morphology,
        "joint_count": len(joints),
        "joints": joints,
        "inverse_bind_matrices": ibms,
    }


def compute_skin_weights(vertices: Sequence[Vec3], skeleton: Dict, sharpness: float = 4.0) -> Tuple[List[List[int]], List[List[float]]]:
    joints = skeleton["joints"]
    positions = [tuple(j["position"]) for j in joints]
    segments = []
    for j in joints:
        p_idx = j["parent"]
        if p_idx >= 0:
            segments.append((j["index"], positions[p_idx], positions[j["index"]]))
        else:
            segments.append((j["index"], positions[j["index"]], positions[j["index"]]))

    joints_0: List[List[int]] = []
    weights_0: List[List[float]] = []

    for v in vertices:
        scored = []
        for j_idx, a, b in segments:
            d = _point_segment_dist(v, a, b)
            w = 1.0 / ((d + 0.035) ** sharpness)
            scored.append((w, j_idx))
        scored.sort(key=lambda x: x[0], reverse=True)
        top4 = scored[:4]
        while len(top4) < 4:
            top4.append((0.0, 0))
        total = sum(w for w, _ in top4)
        if total <= 0.0:
            joints_0.append([0, 0, 0, 0])
            weights_0.append([1.0, 0.0, 0.0, 0.0])
        else:
            norm_w = [w / total for w, _ in top4]
            # Guarantee exact sum == 1.0 within float precision
            norm_w[0] += 1.0 - sum(norm_w)
            joints_0.append([j for _, j in top4])
            weights_0.append([round(x, 6) for x in norm_w])
    return joints_0, weights_0


def generate_procedural_cycle(morphology: str, frames: int = 16) -> Dict:
    skel = build_skeleton(morphology)
    tracks = []
    for j in skel["joints"]:
        name = j["name"]
        amp = 0.0
        phase = 0.0
        axis = "x"
        if any(k in name for k in ("hip", "thigh", "front_hip", "back_hip", "leg_")):
            amp = 0.42
            phase = math.pi if ("_r" in name or "fr" in name or "br" in name) else 0.0
        elif "wing" in name:
            amp = 0.55
            axis = "z"
            phase = math.pi if "_r" in name else 0.0
        elif "seg_" in name:
            seg_i = int(name.split("_")[1])
            amp = 0.28
            axis = "y"
            phase = seg_i * 0.55
        elif any(k in name for k in ("shoulder", "arm_", "pod_")):
            amp = 0.25
            phase = 0.0 if "_r" in name else math.pi
        elif "tail" in name:
            amp = 0.30
            axis = "y"
        if amp > 0.0:
            angles = [round(amp * math.sin((2.0 * math.pi * f / frames) + phase), 5) for f in range(frames)]
            tracks.append({"joint": j["index"], "name": name, "axis": axis, "radians": angles})
    return {
        "schema": "wishsmith.vibe_motion_clip/1",
        "morphology": morphology,
        "frames": frames,
        "fps": 30,
        "tracks": tracks,
    }


def run_self_test() -> Dict:
    sample_verts: List[Vec3] = [
        (0.0, 0.5, 0.0),
        (-0.35, 0.65, 0.05),
        (0.35, 0.65, 0.05),
        (-0.15, 0.1, 0.1),
        (0.15, 0.1, -0.1),
        (0.0, 0.9, 0.2),
    ]
    summary = {}
    for morph in sorted(MORPHOLOGY_TEMPLATES.keys()):
        skel = build_skeleton(morph, (-0.8, 0.0, -0.8), (0.8, 1.8, 0.8))
        assert skel["joint_count"] >= 12, f"{morph} joint_count too low"
        assert len(skel["inverse_bind_matrices"]) == skel["joint_count"]
        j0, w0 = compute_skin_weights(sample_verts, skel)
        assert len(j0) == len(sample_verts) and len(w0) == len(sample_verts)
        for weights in w0:
            s = sum(weights)
            assert abs(s - 1.0) < 1e-4, f"{morph} skin weight sum {s} != 1.0"
        clip = generate_procedural_cycle(morph, frames=16)
        assert len(clip["tracks"]) >= 4, f"{morph} cycle tracks too sparse"
        summary[morph] = {
            "joints": skel["joint_count"],
            "animated_tracks": len(clip["tracks"]),
            "weight_sum_ok": True,
        }
    return {
        "ok": True,
        "morphologies_verified": len(summary),
        "bpy_imported": "bpy" in sys.modules,
        "gpu_vram_mib": 0,
        "details": summary,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Wishsmith 6-Morphology Clean-Room Procedural Rigger")
    parser.add_argument("--self-test", action="store_true", help="Run deterministic 6-morphology self-test")
    parser.add_argument("--morphology", choices=sorted(MORPHOLOGY_TEMPLATES.keys()), default="biped")
    args = parser.parse_args()
    if args.self_test:
        res = run_self_test()
        print("VIBE_MOTION_6MORPH_RIG_SELFTEST_OK", json.dumps(res))
        return 0
    out = {
        "skeleton": build_skeleton(args.morphology),
        "clip": generate_procedural_cycle(args.morphology),
    }
    print(json.dumps(out, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
