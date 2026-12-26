#!/usr/bin/env node
/**
 * MaruWrite Optional Local Bridge (Apache-2.0, Security-Hardened)
 *
 * Security invariants:
 * 1. Binds strictly to 127.0.0.1 loopback only.
 * 2. DNS Rebinding protection via strict Host header verification.
 * 3. Strict Origin allowlist enforcement (403 Forbidden on disallowed origins).
 * 4. Constant-time (`crypto.timingSafeEqual`) 256-bit ephemeral Bearer token check.
 * 5. Request body size cap (2 MB) + subprocess timeout (120s) + output cap (2 MB).
 * 6. Spawns vendor binaries directly (`shell: false`), prompts via stdin only,
 *    in an isolated empty temp directory with billing override env vars stripped.
 * 7. Cleans up temp directory on shutdown.
 */

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const PORT = Number(process.env.MARUWRITE_BRIDGE_PORT || 43110);
const TOKEN = crypto.randomBytes(32).toString('hex');
const TOKEN_BUF = Buffer.from(`Bearer ${TOKEN}`, 'utf8');
const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_OUTPUT_BYTES = 2 * 1024 * 1024; // 2 MB
const CLI_TIMEOUT_MS = 120_000; // 120s

const ALLOWED_HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const ALLOWED_ORIGINS = new Set(
  (
    process.env.MARUWRITE_ALLOWED_ORIGINS ||
    'http://localhost:5173,http://127.0.0.1:5173,https://ohhyeongeun.github.io'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);

const STRIPPED_ENV_VARS = [
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_AUTH_TOKEN',
  'ANTHROPIC_BASE_URL',
  'OPENAI_API_KEY',
  'OPENAI_BASE_URL',
  'CLAUDE_CODE_USE_BEDROCK',
  'CLAUDE_CODE_USE_VERTEX',
  'CLAUDE_CODE_USE_FOUNDRY',
];

const EMPTY_WORKDIR = fs.mkdtempSync(path.join(os.tmpdir(), 'maruwrite-bridge-'));

function cleanupWorkdir() {
  try {
    fs.rmSync(EMPTY_WORKDIR, { recursive: true, force: true });
  } catch {
    // ignore
  }
}

process.on('exit', cleanupWorkdir);
process.on('SIGINT', () => {
  cleanupWorkdir();
  process.exit(0);
});
process.on('SIGTERM', () => {
  cleanupWorkdir();
  process.exit(0);
});

function timingSafeAuthCheck(authHeader) {
  if (typeof authHeader !== 'string') return false;
  const incoming = Buffer.from(authHeader, 'utf8');
  if (incoming.length !== TOKEN_BUF.length) return false;
  return crypto.timingSafeEqual(incoming, TOKEN_BUF);
}

function cleanEnv() {
  const env = { ...process.env };
  for (const key of STRIPPED_ENV_VARS) {
    delete env[key];
  }
  return env;
}

function runCli(command, args, stdinText) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: EMPTY_WORKDIR,
      shell: false,
      env: cleanEnv(),
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let out = '';
    let err = '';
    let outBytes = 0;
    let settled = false;

    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(val);
    };

    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      finish(reject, new Error(`${command} timed out after ${CLI_TIMEOUT_MS / 1000}s`));
    }, CLI_TIMEOUT_MS);

    child.stdout.on('data', (d) => {
      outBytes += d.length;
      if (outBytes > MAX_OUTPUT_BYTES) {
        child.kill('SIGTERM');
        finish(reject, new Error('AI output exceeded 2 MB safety limit'));
        return;
      }
      out += d.toString('utf8');
    });

    child.stderr.on('data', (d) => {
      if (err.length < 32_768) err += d.toString('utf8');
    });

    child.on('error', (e) => finish(reject, e));
    child.on('close', (code) => {
      if (code === 0) finish(resolve, out.trim());
      else finish(reject, new Error(err.trim() || `${command} exited with code ${code}`));
    });

    child.stdin.write(stdinText);
    child.stdin.end();
  });
}

function readLimitedBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Payload Too Large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  // 1. DNS Rebinding protection: strictly validate Host header
  const host = req.headers.host || '';
  if (!ALLOWED_HOSTS.has(host)) {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Forbidden host header' }));
    return;
  }

  // 2. Strict Origin validation
  const origin = req.headers.origin;
  if (origin) {
    if (!ALLOWED_ORIGINS.has(origin)) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Forbidden origin' }));
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // 3. Constant-time Bearer token check
  if (!timingSafeAuthCheck(req.headers.authorization)) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Unauthorized: invalid bridge token' }));
    return;
  }

  if (req.url === '/api/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, mode: 'loopback-only' }));
    return;
  }

  if (req.url === '/api/complete' && req.method === 'POST') {
    try {
      const raw = await readLimitedBody(req);
      const body = JSON.parse(raw);
      const sys = typeof body.systemPrompt === 'string' ? body.systemPrompt : '';
      const usr = typeof body.userPrompt === 'string' ? body.userPrompt : '';
      const combinedPrompt = `[System]\n${sys}\n\n[User]\n${usr}`;

      let text = '';
      if (body.backend === 'claude-code') {
        text = await runCli('claude', ['-p', '--tools', ''], combinedPrompt);
      } else if (body.backend === 'codex') {
        text = await runCli('codex', ['exec', '-'], combinedPrompt);
      } else {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Unsupported backend' }));
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ text }));
    } catch (e) {
      const code = e && typeof e === 'object' && 'statusCode' in e ? e.statusCode : 500;
      res.writeHead(Number(code) || 500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }));
    }
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('======================================================');
  console.log(' MaruWrite Local Bridge (Hardened 127.0.0.1 Loopback)');
  console.log(` URL   : http://127.0.0.1:${PORT}`);
  console.log(` TOKEN : ${TOKEN}`);
  console.log(' Allowed Origins:', [...ALLOWED_ORIGINS].join(', '));
  console.log('======================================================');
});
