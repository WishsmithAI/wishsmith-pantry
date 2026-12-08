#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Wishsmith Pantry — Lean 4-Tool Stdio JSON-RPC 2.0 MCP Server (Zero Dependencies).
 * Tools (<= 4 budget):
 *   1. search_cc0_assets
 *   2. get_asset_spec
 *   3. list_categories
 *   4. request_forge_asset
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const CATALOG_PATH = join(ROOT, 'catalog.json');
const PACK_MANIFEST_PATH = join(ROOT, 'packs', 'pack_manifest.json');
const FORGE_QUEUE_PATH = join(ROOT, 'forge_queue.json');
const RAW_PACKS_BASE_URL = 'https://raw.githubusercontent.com/WishsmithAI/wishsmith-pantry/main/packs/';

function loadCatalog() {
  if (!existsSync(CATALOG_PATH)) return { schema: 'wishsmith.pantry_catalog/1', version: '0.1.0', assets: [] };
  return JSON.parse(readFileSync(CATALOG_PATH, 'utf8'));
}

function loadPackManifest() {
  if (!existsSync(PACK_MANIFEST_PATH)) return { assets: {} };
  return JSON.parse(readFileSync(PACK_MANIFEST_PATH, 'utf8'));
}

function buildRangeDescriptor(id, manifest) {
  const entry = manifest?.assets?.[id];
  if (!entry || typeof entry.pack !== 'string') return null;
  const byteStart = Number(entry.byte_offset);
  const byteLength = Number(entry.byte_length);
  if (!Number.isFinite(byteStart) || !Number.isFinite(byteLength) || byteLength <= 0) return null;
  const byteEnd = byteStart + byteLength - 1;
  return {
    pack_file: entry.pack,
    byte_start: byteStart,
    byte_end: byteEnd,
    byte_length: byteLength,
    range_header: `bytes=${byteStart}-${byteEnd}`,
    sha256: entry.sha256,
    raw_url: `${RAW_PACKS_BASE_URL}${entry.pack}`,
  };
}

const TOOLS = [
  {
    name: 'search_cc0_assets',
    description: 'Search verified CC0-1.0 / MIT grounded 3D .glb assets in Wishsmith Pantry by keyword, category, tags, or max triangle budget.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keyword to match against asset id, category, or tags (e.g. "cow", "koala", "kart", "flag")' },
        category: { type: 'string', description: 'Optional category filter (animals, characters, vehicles, tracks, platformer, architecture, nature, props)' },
        max_tris: { type: 'number', description: 'Optional maximum triangle count (default 2500)' },
        animated_only: { type: 'boolean', description: 'If true, only return rigged/animated assets' },
        limit: { type: 'number', description: 'Max results to return (default 12)' },
      },
    },
  },
  {
    name: 'get_asset_spec',
    description: 'Get full wishsmith.pantry_catalog/1 metadata for a specific asset ID, including bbox_m, pivot_grounded_y, animations, glb_path, sha256, and HTTP Range-206 range_descriptor when packed.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: 'string', description: 'Exact asset ID (e.g. "animal_cow", "char_knight", "prop_flag_beacon")' },
      },
    },
  },
  {
    name: 'list_categories',
    description: 'List all available asset categories in Wishsmith Pantry with counts and sample asset IDs.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'request_forge_asset',
    description: 'Queue a new custom living animal or prop for the Colab GPU FLUX->TRELLIS.2->UniRig 3D Forge (MIT license, grounded y=0, <=2500 tris).',
    inputSchema: {
      type: 'object',
      required: ['id', 'category', 'prompt'],
      properties: {
        id: { type: 'string', description: 'Snake-case asset ID (e.g. "animal_wombat")' },
        category: { type: 'string', description: 'Category (animals, creatures, props, architecture, vehicles)' },
        prompt: { type: 'string', description: 'Visual description for FLUX->TRELLIS.2 generation' },
        target_height_m: { type: 'number', description: 'Target real-world height in meters (default 0.8)' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Searchable tags' },
      },
    },
  },
];

function handleToolCall(name, args = {}) {
  const catalog = loadCatalog();
  const assets = catalog.assets || [];

  if (name === 'search_cc0_assets') {
    const q = String(args.query || '').trim().toLowerCase();
    const cat = String(args.category || '').trim().toLowerCase();
    const maxTris = Number(args.max_tris || 2500);
    const animOnly = Boolean(args.animated_only);
    const limit = Math.min(50, Math.max(1, Number(args.limit || 12)));
    const matches = assets.filter((a) => {
      if (cat && a.category.toLowerCase() !== cat) return false;
      if (a.triangles > maxTris) return false;
      if (animOnly && (!a.animations || a.animations.length === 0)) return false;
      if (!q) return true;
      return (
        a.id.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        (a.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    }).slice(0, limit);
    return { total_matches: matches.length, assets: matches };
  }

  if (name === 'get_asset_spec') {
    const found = assets.find((a) => a.id === args.id);
    if (!found) return { ok: false, error: `Asset '${args.id}' not found in catalog.json` };
    const rangeDescriptor = buildRangeDescriptor(args.id, loadPackManifest());
    const out = { ok: true, asset: found };
    if (rangeDescriptor) out.range_descriptor = rangeDescriptor;
    return out;
  }

  if (name === 'list_categories') {
    const map = new Map();
    for (const a of assets) {
      if (!map.has(a.category)) map.set(a.category, []);
      map.get(a.category).push(a.id);
    }
    const categories = [...map.entries()].map(([category, ids]) => ({
      category,
      count: ids.length,
      samples: ids.slice(0, 5),
    }));
    return { version: catalog.version, total_assets: assets.length, categories };
  }

  if (name === 'request_forge_asset') {
    const queue = existsSync(FORGE_QUEUE_PATH)
      ? JSON.parse(readFileSync(FORGE_QUEUE_PATH, 'utf8'))
      : { schema: 'wishsmith.forge_queue/1', items: [] };
    const exists = (queue.items || []).some((x) => x.id === args.id);
    if (!exists) {
      queue.items.push({
        id: args.id,
        category: args.category,
        priority: 2,
        prompt: args.prompt,
        target_height_m: Number(args.target_height_m || 0.8),
        animations: ['idle'],
        tags: Array.isArray(args.tags) ? args.tags : [args.category, args.id],
      });
      writeFileSync(FORGE_QUEUE_PATH, JSON.stringify(queue, null, 2));
    }
    return { ok: true, queued: !exists, id: args.id, queue_length: queue.items.length };
  }

  throw new Error(`Unknown tool: ${name}`);
}

if (process.argv.includes('--self-test')) {
  const cats = handleToolCall('list_categories');
  const cows = handleToolCall('search_cc0_assets', { query: 'cow' });
  const spec = cows.assets[0] ? handleToolCall('get_asset_spec', { id: cows.assets[0].id }) : { ok: false };
  console.log(JSON.stringify({
    ok: TOOLS.length === 4 && cats.total_assets > 0,
    tool_count: TOOLS.length,
    tools: TOOLS.map((t) => t.name),
    total_assets: cats.total_assets,
    categories: cats.categories.length,
    sample_cow_found: Boolean(spec.ok),
  }, null, 2));
  process.exit(0);
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  const lines = buffer.split('\n');
  buffer = lines.pop() || '';
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let req;
    try { req = JSON.parse(trimmed); } catch { continue; }
    const respond = (result) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: req.id, result }) + '\n');
    const respondErr = (code, message) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: req.id, error: { code, message } }) + '\n');
    try {
      if (req.method === 'initialize') {
        respond({ protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'wishsmith-pantry', version: '0.1.0' } });
      } else if (req.method === 'notifications/initialized') {
        // no-op
      } else if (req.method === 'tools/list') {
        respond({ tools: TOOLS });
      } else if (req.method === 'tools/call') {
        const out = handleToolCall(req.params?.name, req.params?.arguments || {});
        respond({ content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] });
      } else {
        respondErr(-32601, `Method not found: ${req.method}`);
      }
    } catch (err) {
      respondErr(-32000, err.message);
    }
  }
});
