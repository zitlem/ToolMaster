/* The HTTP server: the app's static files, the record API and file storage. */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const { BadRequest, BACKUP_RE } = require('./db');
const { ROOT, appVersion } = require('./version');

const STATIC = path.join(ROOT, 'static');
const MAX_BODY = 64 * 1024 * 1024;
const TYPES = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' };
const RESTART_CODE = 75;

function createServer(store) {
  const app = appVersion();

  function send(req, res, status, body, type = 'application/json; charset=utf-8', cache = 'no-store') {
    const headers = { 'Content-Type': type, 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' };
    if (body.length > 1400 && /gzip/.test(req.headers['accept-encoding'] || '') && !/^(image\/|application\/octet)/.test(type)) {
      body = zlib.gzipSync(body, { level: 5 });
      headers['Content-Encoding'] = 'gzip';
    }
    headers['Content-Length'] = body.length;
    res.writeHead(status, headers);
    res.end(req.method === 'HEAD' ? undefined : body);
  }
  const json = (req, res, status, value) => send(req, res, status, Buffer.from(JSON.stringify(value)));

  function readBody(req) {
    return new Promise((resolve, reject) => {
      const parts = [];
      let size = 0;
      if (Number(req.headers['content-length']) > MAX_BODY) return reject(new BadRequest('request too large'));
      req.on('data', chunk => {
        size += chunk.length;
        if (size > MAX_BODY) { reject(new BadRequest('request too large')); req.destroy(); return; }
        parts.push(chunk);
      });
      req.on('end', () => resolve(Buffer.concat(parts)));
      req.on('aborted', () => reject(new BadRequest('request cut short')));
      req.on('error', reject);
    });
  }

  function sendFile(req, res, file, type, cache) {
    fs.readFile(file, (err, data) => {
      if (err) return json(req, res, 404, { error: 'not found' });
      send(req, res, 200, data, type, cache);
    });
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const p = url.pathname;
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (p === '/api/health') return json(req, res, 200, { ok: true, app });
      if (p === '/api/changes') {
        const since = Number(url.searchParams.get('since') || 0);
        if (!Number.isInteger(since)) throw new BadRequest('bad revision');
        return json(req, res, 200, Object.assign({ app }, store.changes(since)));
      }
      if (p.startsWith('/api/files/')) {
        const file = store.filePath(p.slice('/api/files/'.length));
        // only pictures are ever shown inline; anything else downloads as bytes
        const ext = path.extname(file);
        const type = ['.jpg', '.jpeg', '.png'].includes(ext) ? TYPES[ext] : 'application/octet-stream';
        return sendFile(req, res, file, type, 'private, max-age=31536000, immutable');
      }
      const name = p === '/' ? 'index.html' : p.slice(1);
      if (!/^[A-Za-z0-9_-]+\.[a-z]+$/.test(name)) return json(req, res, 404, { error: 'not found' });
      return sendFile(req, res, path.join(STATIC, name), TYPES[path.extname(name)] || 'application/octet-stream', 'no-cache');
    }
    if (req.method !== 'POST') return json(req, res, 405, { error: 'method not allowed' });
    const body = await readBody(req);
    // Another web page in the same browser cannot send this header without a
    // preflight, which is never granted.
    if (req.headers['x-tool-master'] !== '1') return json(req, res, 403, { error: 'missing X-Tool-Master header' });
    if (p === '/api/save') {
      let ops;
      try { ops = JSON.parse(body.toString('utf8')).ops; } catch (e) { throw new BadRequest('not valid JSON'); }
      return json(req, res, 200, store.save(ops));
    }
    if (p === '/api/files') return json(req, res, 200, { key: store.putFile(body, url.searchParams.get('name') || '') });
    json(req, res, 404, { error: 'not found' });
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch(e => {
      const status = e instanceof BadRequest ? 400 : 500;
      if (status === 500) console.error(e);
      if (!res.headersSent && !res.destroyed) json(req, res, status, { error: e.message });
    });
  });
  server.requestTimeout = 120000;
  return server;
}

function backupIfDue(store, dest) {
  try {
    const newest = fs.existsSync(dest)
      ? Math.max(0, ...fs.readdirSync(dest).filter(n => BACKUP_RE.test(n)).map(n => fs.statSync(path.join(dest, n)).mtimeMs))
      : 0;
    if (Date.now() - newest > 23 * 3600 * 1000) console.log('Backup written: ' + store.backup(dest));
  } catch (e) { console.error('Backup failed: ' + e.message); }
}

function lanAddresses() {
  return Object.values(os.networkInterfaces()).flat()
    .filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address);
}

/* Run until stopped. The update script asks for a restart by creating
   data/restart-request; the process that started us then starts the new code. */
function serve(store, { host = '0.0.0.0', port = 8420 } = {}) {
  const server = createServer(store);
  const running = path.join(store.dir, 'server.json');
  const restart = path.join(store.dir, 'restart-request');
  const backups = path.join(store.dir, 'backups');
  fs.rmSync(restart, { force: true });

  const stop = code => {
    fs.rmSync(running, { force: true });
    server.close();
    server.closeAllConnections();
    store.close();
    process.exit(code);
  };

  server.on('error', e => {
    console.error('Could not start the server: ' + (e.code === 'EADDRINUSE' ? `port ${port} is already in use` : e.message));
    process.exit(1);
  });
  server.listen(port, host, () => {
    const actual = server.address().port;
    fs.writeFileSync(running, JSON.stringify({ pid: process.pid, port: actual, host }));
    console.log('Tool Master is running.');
    console.log(`  On this computer:  http://localhost:${actual}`);
    if (host === '0.0.0.0') lanAddresses().forEach(ip => console.log(`  Other computers:   http://${ip}:${actual}`));
    console.log('  Data:              ' + store.dir);
    console.log('Press Ctrl+C to stop.');
    backupIfDue(store, backups);
    setInterval(() => backupIfDue(store, backups), 3600 * 1000);
    setInterval(() => {
      if (!fs.existsSync(restart)) return;
      fs.rmSync(restart, { force: true });
      console.log('Restarting for an update…');
      stop(RESTART_CODE);
    }, 1000);
  });
  process.on('SIGINT', () => stop(0));
  process.on('SIGTERM', () => stop(0));
}

module.exports = { createServer, serve, RESTART_CODE };
