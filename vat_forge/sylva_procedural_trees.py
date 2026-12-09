# SPDX-FileCopyrightText: Copyright (c) 2026 Wishsmith AI
# SPDX-License-Identifier: MIT OR Apache-2.0
"""Clean-Room Pure-Python Procedural Tree glTF 2.0 Generator (0 bpy, +0 MiB VRAM).

Generates seeded procedural trunk, branch, and canopy glTF 2.0 meshes across 3 LOD tiers:
  - Desktop: detailed radial segments, secondary branches, multi-cluster canopy
  - Tablet:  balanced radial segments, primary branches, dual-cluster canopy
  - TV-2GB:  ultra-lean low-poly trunk + single canopy crown for <=2 GB TV-stick GPUs
"""

from __future__ import annotations

import argparse
import base64
import json
import math
import random
import struct
import sys
from pathlib import Path
from typing import Dict, List, Tuple

LOD_PRESETS: Dict[str, Dict[str, int]] = {
    "Desktop": {"radial_segs": 10, "trunk_rings": 5, "branches": 4, "canopy_clusters": 4, "canopy_rings": 4, "canopy_segs": 8},
    "Tablet":  {"radial_segs": 7,  "trunk_rings": 4, "branches": 2, "canopy_clusters": 2, "canopy_rings": 3, "canopy_segs": 6},
    "TV-2GB":  {"radial_segs": 5,  "trunk_rings": 2, "branches": 0, "canopy_clusters": 1, "canopy_rings": 2, "canopy_segs": 5},
}


class MeshBuilder:
    def __init__(self) -> None:
        self.positions: List[Tuple[float, float, float]] = []
        self.normals: List[Tuple[float, float, float]] = []
        self.colors: List[Tuple[float, float, float]] = []
        self.indices: List[int] = []

    def add_tapered_cylinder(
        self,
        p0: Tuple[float, float, float],
        p1: Tuple[float, float, float],
        r0: float,
        r1: float,
        radial_segs: int,
        rings: int,
        color: Tuple[float, float, float],
    ) -> None:
        dx, dy, dz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
        length = math.sqrt(dx * dx + dy * dy + dz * dz) or 1e-5
        ax, ay, az = dx / length, dy / length, dz / length
        # Build orthonormal frame (u, v) perpendicular to axis
        ref = (1.0, 0.0, 0.0) if abs(ax) < 0.85 else (0.0, 0.0, 1.0)
        ux = ay * ref[2] - az * ref[1]
        uy = az * ref[0] - ax * ref[2]
        uz = ax * ref[1] - ay * ref[0]
        ulen = math.sqrt(ux * ux + uy * uy + uz * uz) or 1e-5
        ux, uy, uz = ux / ulen, uy / ulen, uz / ulen
        vx = ay * uz - az * uy
        vy = az * ux - ax * uz
        vz = ax * uy - ay * ux

        base_idx = len(self.positions)
        for ring in range(rings + 1):
            t = ring / rings
            cx = p0[0] + dx * t
            cy = p0[1] + dy * t
            cz = p0[2] + dz * t
            rad = r0 + (r1 - r0) * t
            for s in range(radial_segs):
                ang = (s / radial_segs) * math.tau
                ca, sa = math.cos(ang), math.sin(ang)
                nx = ux * ca + vx * sa
                ny = uy * ca + vy * sa
                nz = uz * ca + vz * sa
                self.positions.append((cx + nx * rad, cy + ny * rad, cz + nz * rad))
                self.normals.append((nx, ny, nz))
                self.colors.append(color)

        for ring in range(rings):
            row0 = base_idx + ring * radial_segs
            row1 = base_idx + (ring + 1) * radial_segs
            for s in range(radial_segs):
                sn = (s + 1) % radial_segs
                self.indices.extend([row0 + s, row1 + s, row1 + sn])
                self.indices.extend([row0 + s, row1 + sn, row0 + sn])

    def add_canopy_dome(
        self,
        center: Tuple[float, float, float],
        radius: float,
        rings: int,
        segs: int,
        color: Tuple[float, float, float],
        rng: random.Random,
    ) -> None:
        base_idx = len(self.positions)
        cx, cy, cz = center
        for r in range(rings + 1):
            phi = (r / rings) * math.pi
            sp, cp = math.sin(phi), math.cos(phi)
            for s in range(segs):
                theta = (s / segs) * math.tau
                nx = sp * math.cos(theta)
                ny = cp
                nz = sp * math.sin(theta)
                jitter = 1.0 + (rng.random() - 0.5) * 0.14
                self.positions.append((cx + nx * radius * jitter, cy + ny * radius * 0.85 * jitter, cz + nz * radius * jitter))
                self.normals.append((nx, ny, nz))
                self.colors.append(color)

        for r in range(rings):
            row0 = base_idx + r * segs
            row1 = base_idx + (r + 1) * segs
            for s in range(segs):
                sn = (s + 1) % segs
                self.indices.extend([row0 + s, row1 + s, row1 + sn])
                self.indices.extend([row0 + s, row1 + sn, row0 + sn])


def generate_tree_gltf(seed: int = 2026, lod: str = "Desktop") -> Dict:
    if lod not in LOD_PRESETS:
        raise ValueError(f"Unknown LOD tier '{lod}'. Expected one of {list(LOD_PRESETS.keys())}")
    cfg = LOD_PRESETS[lod]
    rng = random.Random(seed)
    mb = MeshBuilder()

    bark_color = (0.42, 0.28, 0.18)
    leaf_colors = [(0.22, 0.58, 0.30), (0.28, 0.66, 0.34), (0.18, 0.50, 0.26)]

    trunk_h = 3.2 + rng.random() * 0.6
    trunk_top = ((rng.random() - 0.5) * 0.25, trunk_h, (rng.random() - 0.5) * 0.25)
    mb.add_tapered_cylinder((0.0, 0.0, 0.0), trunk_top, 0.32, 0.12, cfg["radial_segs"], cfg["trunk_rings"], bark_color)

    branch_tips: List[Tuple[float, float, float]] = [trunk_top]
    for b in range(cfg["branches"]):
        ang = (b / max(1, cfg["branches"])) * math.tau + rng.random() * 0.4
        start_y = trunk_h * (0.55 + 0.25 * (b % 2))
        p0 = (trunk_top[0] * 0.6, start_y, trunk_top[2] * 0.6)
        blen = 1.1 + rng.random() * 0.5
        p1 = (p0[0] + math.cos(ang) * blen, start_y + 0.75 + rng.random() * 0.35, p0[2] + math.sin(ang) * blen)
        mb.add_tapered_cylinder(p0, p1, 0.11, 0.04, max(4, cfg["radial_segs"] - 2), 2, bark_color)
        branch_tips.append(p1)

    for c in range(cfg["canopy_clusters"]):
        tip = branch_tips[c % len(branch_tips)]
        rad = (1.35 if c == 0 else 0.92) + rng.random() * 0.18
        col = leaf_colors[c % len(leaf_colors)]
        mb.add_canopy_dome((tip[0], tip[1] + 0.35, tip[2]), rad, cfg["canopy_rings"], cfg["canopy_segs"], col, rng)

    # Pack binary glTF 2.0 buffer: positions (vec3 f32), normals (vec3 f32), colors (vec3 f32), indices (u16)
    pos_bytes = bytearray()
    nrm_bytes = bytearray()
    col_bytes = bytearray()
    pmin = [float("inf"), float("inf"), float("inf")]
    pmax = [float("-inf"), float("-inf"), float("-inf")]

    for p, n, c in zip(mb.positions, mb.normals, mb.colors):
        pos_bytes.extend(struct.pack("<3f", *p))
        nrm_bytes.extend(struct.pack("<3f", *n))
        col_bytes.extend(struct.pack("<3f", *c))
        for k in range(3):
            if p[k] < pmin[k]:
                pmin[k] = p[k]
            if p[k] > pmax[k]:
                pmax[k] = p[k]

    idx_bytes = bytearray()
    for idx in mb.indices:
        idx_bytes.extend(struct.pack("<H", idx))
    while len(idx_bytes) % 4 != 0:
        idx_bytes.append(0)

    off_pos = 0
    off_nrm = off_pos + len(pos_bytes)
    off_col = off_nrm + len(nrm_bytes)
    off_idx = off_col + len(col_bytes)
    blob = bytes(pos_bytes + nrm_bytes + col_bytes + idx_bytes)
    data_uri = "data:application/octet-stream;base64," + base64.b64encode(blob).decode("ascii")

    vcount = len(mb.positions)
    icount = len(mb.indices)

    return {
        "asset": {
            "version": "2.0",
            "generator": "Wishsmith Sylva Procedural Trees (Clean-Room Pure-Python)",
            "extras": {"seed": seed, "lod": lod, "vertexCount": vcount, "triangleCount": icount // 3},
        },
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"name": f"sylva_tree_{lod.lower()}_s{seed}", "mesh": 0}],
        "materials": [{"name": "sylva_vertex_color", "pbrMetallicRoughness": {"metallicFactor": 0.0, "roughnessFactor": 0.86}}],
        "meshes": [{
            "name": f"sylva_tree_mesh_{lod.lower()}",
            "primitives": [{
                "attributes": {"POSITION": 0, "NORMAL": 1, "COLOR_0": 2},
                "indices": 3,
                "material": 0,
            }],
        }],
        "buffers": [{"byteLength": len(blob), "uri": data_uri}],
        "bufferViews": [
            {"buffer": 0, "byteOffset": off_pos, "byteLength": len(pos_bytes), "target": 34962},
            {"buffer": 0, "byteOffset": off_nrm, "byteLength": len(nrm_bytes), "target": 34962},
            {"buffer": 0, "byteOffset": off_col, "byteLength": len(col_bytes), "target": 34962},
            {"buffer": 0, "byteOffset": off_idx, "byteLength": icount * 2, "target": 34963},
        ],
        "accessors": [
            {"bufferView": 0, "componentType": 5126, "count": vcount, "type": "VEC3", "min": [round(x, 5) for x in pmin], "max": [round(x, 5) for x in pmax]},
            {"bufferView": 1, "componentType": 5126, "count": vcount, "type": "VEC3"},
            {"bufferView": 2, "componentType": 5126, "count": vcount, "type": "VEC3"},
            {"bufferView": 3, "componentType": 5123, "count": icount, "type": "SCALAR"},
        ],
    }


def run_self_test() -> None:
    if "bpy" in sys.modules:
        raise RuntimeError("bpy must never be imported in sylva_procedural_trees.py")
    summary: Dict[str, Dict[str, int]] = {}
    for tier in ("Desktop", "Tablet", "TV-2GB"):
        gltf = generate_tree_gltf(seed=2026, lod=tier)
        assert gltf["asset"]["version"] == "2.0"
        extras = gltf["asset"]["extras"]
        vcount = extras["vertexCount"]
        tcount = extras["triangleCount"]
        assert vcount > 0 and tcount > 0
        summary[tier] = {"vertices": vcount, "triangles": tcount, "bufferBytes": gltf["buffers"][0]["byteLength"]}
    assert summary["Desktop"]["triangles"] > summary["Tablet"]["triangles"] > summary["TV-2GB"]["triangles"] > 0
    print(json.dumps({
        "tool": "sylva_procedural_trees.py",
        "status": "PASS",
        "bpyImported": False,
        "vramDeltaMiB": 0,
        "lods": summary,
    }))


def main() -> None:
    parser = argparse.ArgumentParser(description="Wishsmith Sylva Pure-Python Procedural Tree glTF 2.0 Generator")
    parser.add_argument("--self-test", action="store_true", help="Run built-in verification across all 3 LOD tiers")
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument("--lod", choices=list(LOD_PRESETS.keys()), default="Desktop")
    parser.add_argument("--out", type=Path, default=None)
    args = parser.parse_args()

    if args.self_test:
        run_self_test()
        return
    gltf = generate_tree_gltf(seed=args.seed, lod=args.lod)
    text = json.dumps(gltf, indent=2) + "\n"
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(text, encoding="utf-8")
    else:
        print(text)


if __name__ == "__main__":
    main()
