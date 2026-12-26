#!/usr/bin/env node
/**
 * MaruWrite Optional Local Bridge (Apache-2.0)
 *
 * Allows the pure-browser MaruWrite web app (running on GitHub Pages or localhost)
 * to securely invoke locally installed Claude Code / Codex CLI subscriptions
 * WITHOUT copying API keys or touching vendor credential files.
 *
 * Security invariants (inspired by IeumOffice):
 * 1. Binds strictly to 127.0.0.1 loopback only.
 * 2. Generates a fresh 256-bit random Bearer token on every start.
 * 3. Validates Origin header against an explicit allowlist.
 * 4. Spawns vendor binaries directly with `shell: false` and passes prompts via stdin only.
 * 5. Runs in an empty temporary working directory with vendor tools disabled.
 */

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const PORT = Number(process.env.MARUWRITE_BRIDGE_PORT || 43110);
const TOKEN = crypto.randomBytes(32).toString('hex');
const ALLOWED_ORIGINS = new Set(
  (process.env.MARUWRITE_ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173,https://ohhyeongeun.github.io')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);

const EMPTY_WORKDIR = fs.mkdtempSync(path.join(os.tmpdir(), 'maruwrite-bridge-'));

function cleanEnv() {
  const env = { ...process.env };
  // Prevent silent billing switches to API keys when using subscriptions
  delete env.ANTHROPIC_API_KEY;
  delete env.OPENAI_API_KEY;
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
    child.stdout.on('data', (d) => (out += d.toString('utf8')));
    child.stderr.on('data', (d) => (err += d.toString('utf8')));
    child.on('error', (e) => reject(e));
    child.on('close', (code) => {
      if (code === 0) resolve(out.trim());
      else reject(new Error(err.trim() || `${command} exited with code ${code}`));
    });
    child.stdin.write(stdinText);
    child.stdin.end();
  });
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin || '';
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.headers.authorization !== `Bearer ${TOKEN}`) {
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
    let raw = '';
    for await (const chunk of req) raw += chunk;
    try {
      const body = JSON.parse(raw);
      const combinedPrompt = `[System]\n${body.systemPrompt || ''}\n\n[User]\n${body.userPrompt || ''}`;
      let text = '';
      if (body.backend === 'claude-code') {
        text = await runCli('claude', ['-p', '--tools', ''], combinedPrompt);
      } else if (body.backend === 'codex') {
        text = await runCli('codex', ['exec', '-'], combinedPrompt);
      } else {
        throw new Error(`Unsupported backend: ${body.backend}`);
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ text }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }));
    }
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('======================================================');
  console.log(' MaruWrite Local Bridge (127.0.0.1 Loopback Only)');
  console.log(` URL   : http://127.0.0.1:${PORT}`);
  console.log(` TOKEN : ${TOKEN}`);
  console.log(' Allowed Origins:', [...ALLOWED_ORIGINS].join(', '));
  console.log('======================================================');
});
