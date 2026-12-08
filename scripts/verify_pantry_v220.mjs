#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 Nathan Chandler (Wishsmith Multimedia Commons)
// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Verification suite for Wishsmith Pantry v2.2.0 Range-206 CLI & MCP server.
 * Zero external dependencies. Uses os.tmpdir() and cleans up temporary files.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const CLI_PATH = join(ROOT, 'bin', 'pantry-cli.mjs');
const MCP_PATH = join(ROOT, 'bin', 'pantry-mcp.mjs');
const TEST_ASSET_ID = 'anim_koala_cute';

function runNode(args, cwd = ROOT) {
  return execFileSync(process.execPath, args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function runMcpStdioTest() {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(process.execPath, [MCP_PATH], {
      cwd: ROOT,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const responses = new Map();
    let stdoutBuf = '';
    let stderrBuf = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      rejectPromise(new Error(`MCP stdio test timed out. stderr=${stderrBuf}`));
    }, 10000);

    function finish(err, value) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        child.stdin.end();
      } catch {
        // ignore
      }
      child.kill();
      if (err) rejectPromise(err);
      else resolvePromise(value);
    }

    child.stderr.on('data', (chunk) => {
      stderrBuf += chunk.toString('utf8');
    });

    child.on('error', (err) => finish(err));

    child.stdout.on('data', (chunk) => {
      stdoutBuf += chunk.toString('utf8');
      const lines = stdoutBuf.split('\n');
      stdoutBuf = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        let msg;
        try {
          msg = JSON.parse(trimmed);
        } catch (e) {
          finish(new Error(`Invalid JSON-RPC output line: ${trimmed}`));
          return;
        }
        if (msg.id !== undefined) {
          responses.set(msg.id, msg);
        }
        if (responses.has(1) && responses.has(2) && responses.has(3)) {
          finish(null, {
            init: responses.get(1),
            list: responses.get(2),
            call: responses.get(3),
          });
          return;
        }
      }
    });

    const requests = [
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'verify_pantry_v220', version: '2.2.0' },
        },
      },
      {
        jsonrpc: '2.0',
        method: 'notifications/initialized',
      },
      {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/list',
        params: {},
      },
      {
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'get_asset_spec',
          arguments: { id: TEST_ASSET_ID },
        },
      },
    ];

    for (const req of requests) {
      child.stdin.write(JSON.stringify(req) + '\n');
    }
  });
}

async function main() {
  // 1. Syntax checks
  runNode(['--check', CLI_PATH]);
  runNode(['--check', MCP_PATH]);

  // 2. CLI search + info + range + stream
  const searchOut = runNode([CLI_PATH, 'search', 'koala']);
  assert.ok(searchOut.includes(TEST_ASSET_ID), 'CLI search should include anim_koala_cute');

  const infoOut = runNode([CLI_PATH, 'info', TEST_ASSET_ID]);
  const infoJson = JSON.parse(infoOut);
  assert.equal(infoJson.id, TEST_ASSET_ID, 'CLI info should return anim_koala_cute');

  const rangeOut = runNode([CLI_PATH, 'range', TEST_ASSET_ID]);
  const rangeJson = JSON.parse(rangeOut);
  assert.equal(rangeJson.id, TEST_ASSET_ID);
  assert.ok(typeof rangeJson.pack_file === 'string' && rangeJson.pack_file.length > 0, 'range pack_file present');
  assert.ok(typeof rangeJson.byte_start === 'number' && rangeJson.byte_start >= 0, 'range byte_start >= 0');
  assert.ok(typeof rangeJson.byte_length === 'number' && rangeJson.byte_length > 0, 'range byte_length > 0');
  assert.equal(rangeJson.byte_end, rangeJson.byte_start + rangeJson.byte_length - 1, 'range byte_end inclusive');
  assert.ok(rangeJson.range_header.startsWith('bytes='), 'range_header starts with bytes=');
  assert.match(rangeJson.sha256, /^[0-9a-f]{64}$/i, 'range sha256 is 64 hex chars');
  assert.equal(rangeJson.size, rangeJson.byte_length, 'range size matches byte_length');
  assert.ok(rangeJson.license, 'range license present');

  const packFilePath = join(ROOT, 'packs', rangeJson.pack_file);
  if (existsSync(packFilePath)) {
    const tmpDir = mkdtempSync(join(tmpdir(), 'pantry-v220-'));
    try {
      const outGlb = join(tmpDir, 'koala.glb');
      const streamOut = runNode([CLI_PATH, 'stream', TEST_ASSET_ID, outGlb]);
      assert.ok(streamOut.includes('STREAMED'), 'CLI stream printed confirmation');
      assert.ok(existsSync(outGlb), 'streamed koala.glb exists');

      const glbBuf = readFileSync(outGlb);
      assert.equal(glbBuf.length, rangeJson.byte_length, 'streamed GLB length matches byte_length');
      assert.equal(glbBuf.subarray(0, 4).toString('ascii'), 'glTF', 'streamed GLB has glTF magic header');
      const actualSha = createHash('sha256').update(glbBuf).digest('hex');
      assert.equal(actualSha, rangeJson.sha256, 'streamed GLB SHA-256 matches manifest');
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  } else {
    const srcGlbPath = join(ROOT, infoJson.glb_path);
    assert.ok(existsSync(srcGlbPath), `source GLB missing: ${infoJson.glb_path}`);
    const glbBuf = readFileSync(srcGlbPath);
    assert.equal(glbBuf.length, rangeJson.byte_length, 'source GLB length matches range byte_length');
    assert.equal(glbBuf.subarray(0, 4).toString('ascii'), 'glTF', 'source GLB has glTF magic header');
    const actualSha = createHash('sha256').update(glbBuf).digest('hex');
    assert.equal(actualSha, rangeJson.sha256, 'source GLB SHA-256 matches manifest');
    console.log('[INFO] Local .bin pack not present in CI checkout; verified source GLB SHA-256 + manifest parity.');
  }

  // 3. MCP stdio JSON-RPC test
  const mcp = await runMcpStdioTest();
  assert.ok(mcp.init.result?.protocolVersion, 'MCP initialize returned protocolVersion');
  assert.ok(Array.isArray(mcp.list.result?.tools), 'MCP tools/list returned tools array');
  assert.equal(mcp.list.result.tools.length, 4, 'MCP tool budget strictly === 4');

  const textPayload = mcp.call.result?.content?.[0]?.text;
  assert.ok(typeof textPayload === 'string', 'MCP tools/call returned text payload');
  const spec = JSON.parse(textPayload);
  assert.equal(spec.ok, true, 'get_asset_spec returned ok=true');
  assert.equal(spec.asset?.id, TEST_ASSET_ID, 'get_asset_spec returned requested asset');
  assert.ok(spec.range_descriptor, 'get_asset_spec includes range_descriptor');
  assert.ok(
    typeof spec.range_descriptor.pack_file === 'string' && spec.range_descriptor.pack_file.length > 0,
    'range_descriptor.pack_file present',
  );
  assert.ok(
    typeof spec.range_descriptor.byte_start === 'number' && spec.range_descriptor.byte_start >= 0,
    'range_descriptor.byte_start >= 0',
  );
  assert.ok(
    typeof spec.range_descriptor.range_header === 'string' && spec.range_descriptor.range_header.startsWith('bytes='),
    'range_descriptor.range_header starts with bytes=',
  );
  assert.match(spec.range_descriptor.sha256, /^[0-9a-f]{64}$/i, 'range_descriptor.sha256 is 64 hex chars');
  assert.equal(
    spec.range_descriptor.raw_url,
    `https://raw.githubusercontent.com/WishsmithAI/wishsmith-pantry/main/packs/${spec.range_descriptor.pack_file}`,
    'range_descriptor.raw_url matches expected GitHub raw URL',
  );

  console.log('PANTRY_V220_OK');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
