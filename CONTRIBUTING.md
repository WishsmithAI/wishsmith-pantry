<!-- SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith AI) -->
<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# Contributing & Security (`wishsmith-pantry`)

Thank you for contributing to **Wishsmith Pantry**!

## Asset & Security Standards
- **Asset Quality Policy:** Every submitted 3D asset in `wishsmith-pantry` MUST be `CC0-1.0` or `MIT`, pass `wishsmith pantry-check` (zero Draco compression, zero mesh quantization, embedded textures, grounded `y = 0.0`, `<= 2,500` triangles), and include source attribution in `LICENSES_THIRD_PARTY.md`.
- **Commit Style:** Keep PRs focused, zero-dependency, and free of local machine paths.
- **Security & Privacy:** This repository is 100% static/offline with zero tracking, zero analytics, and zero external runtime network calls. Report security issues via GitHub Security Advisories.

---

## 1. Developer Certificate of Origin (DCO v1.1) — Required

Every pull request commit MUST include a `Signed-off-by:` trailer certifying the **Developer Certificate of Origin v1.1** (`developercertificate.org`). Sign off automatically with:

```bash
git commit -s -m "assets: describe your contribution"
```

This adds:

```text
Signed-off-by: Your Full Name <your.email@example.com>
```

> **Developer Certificate of Origin — Version 1.1**
>
> By making a contribution to this project, I certify that:
>
> (a) The contribution was created in whole or in part by me and I have the right to submit it under the open source license indicated in the file; or
>
> (b) The contribution is based upon previous work that, to the best of my knowledge, is covered under an appropriate open source license and I have the right under that license to submit that work with modifications, whether created in whole or in part by me, under the same open source license (unless I am permitted to submit under a different license), as indicated in the file; or
>
> (c) The contribution was provided directly to me by some other person who certified (a), (b) or (c) and I have not modified it.
>
> (d) I understand and agree that this project and the contribution are public and that a record of the contribution (including all personal information I submit with it, including my sign-off) is maintained indefinitely and may be redistributed consistent with this project or the open source license(s) involved.

---

## 2. Inbound = Outbound Permissive Licensing

All accepted contributions follow our inbound = outbound permissive license charter:
- **Scripts, MCP Server & Tooling:** `MIT OR Apache-2.0`
- **3D Assets, Templates & Manifests:** `MIT OR CC0-1.0`

---

## 3. Clean-Room Zero-Copyleft & Zero-Proprietary-Scrape Attestation

By opening a pull request, you attest that your contribution:
1. Contains **zero copyleft or non-commercial licenses/headers** and zero third-party attribution-stacking or NC assets.
2. Contains **zero scraped proprietary 3D models, zero trademarked franchise trade dress, and zero unauthorized derivative works**.
3. Contains **zero local machine user paths, secrets, or committed model weights / training shards** (`.gguf`, `.safetensors`, `.jsonl`).

Run the local contributor gate before pushing:

```bash
node ./scripts/verify_dco_and_cleanroom.mjs --self-test
```
