/* Made-up shop data for the tests. Nothing here comes from a real shop. */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.dirname(__dirname);

/* Clean up newest first, so servers and databases are closed before the folders
   they use are removed (Windows insists). One failure does not skip the rest. */
const cleanups = new WeakMap();
function defer(t, fn) {
  let stack = cleanups.get(t);
  if (!stack) {
    cleanups.set(t, stack = []);
    t.after(async () => {
      const failed = [];
      while (stack.length) try { await stack.pop()(); } catch (e) { failed.push(e); }
      if (failed.length) throw failed[0];
    });
  }
  stack.push(fn);
}

function tmp(t, name = 'tm') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), name + '-'));
  defer(t, () => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
  return dir;
}

const PHOTO = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');

/* A data folder laid out as the old single-file app wrote it. */
function oldFolder(dir) {
  const put = (name, value) => {
    const file = path.join(dir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.isBuffer(value) ? value : JSON.stringify(value));
  };
  put('tools.json', [
    { id: 't1', machine: 'mill', tnum: 'T1', desc: 'Sample endmill', type: 'Endmill', dia: '0.500', image: 't1.jpg' },
    { id: 't2', machine: 'mill', tnum: 'T2', desc: 'Sample drill', type: 'Drill', dia: '0.250' }
  ]);
  put('tools/t1.jpg', PHOTO);
  put('holders.json', [{ id: 'h1', kind: 'taper', name: 'Sample holder', taper: 'CAT40', segs: [{ len: 2, dTop: 2, dBot: 1 }] }]);
  put('machines.json', [{ id: 'm1', name: 'Sample mill', type: 'mill', control: 'MatrixM' }]);
  put('settings.json', { shopName: 'Sample shop' });
  put('jobs/mill/J-1/job.json', {
    id: 'j1', created: '2000-01-01T00:00:00Z', jobno: 'J-1', rev: '', machine: 'Sample mill', notes: '', tools: [{ toolId: 't1', note: '' }],
    programs: [{ name: 'PART.PBD', tools: [], history: [{ name: 'PART.PBD', file: 'PART old.PBD' }] }],
    photos: [{ file: 'setup.jpg', caption: 'setup' }]
  });
  put('jobs/mill/J-1/programs/PART.PBD', Buffer.from('not a real program'));
  put('jobs/mill/J-1/programs/archive/PART old.PBD', Buffer.from('an older one'));
  put('jobs/mill/J-1/photos/setup.jpg', PHOTO);
  return dir;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function until(fn, what, ms = 20000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await Promise.resolve().then(fn).catch(() => null);
    if (v) return v;
    if (Date.now() > end) throw new Error('timed out waiting for ' + what);
    await sleep(200);
  }
}

/* Start a real server process on a free port. */
async function startServer(t, data, { root = ROOT, command = 'serve' } = {}) {
  const child = spawn(process.execPath, [path.join(root, 'toolmaster.js'), '--data', data, '--port', '0', '--host', '127.0.0.1', command], { cwd: root });
  let log = '';
  child.stdout.on('data', d => { log += d; });
  child.stderr.on('data', d => { log += d; });
  const running = () => JSON.parse(fs.readFileSync(path.join(data, 'server.json'), 'utf8'));
  const exited = new Promise(r => child.once('exit', r));
  defer(t, async () => {
    let pid = null;
    try { pid = running().pid; } catch (e) { /* stopped */ }
    child.kill();
    await exited;
    // Windows does not pass the signal on to the supervised server
    if (pid) try { process.kill(pid); } catch (e) { /* gone */ }
    await sleep(500);
  });
  const info = await until(running, 'the server to start\n' + log);
  return { url: `http://127.0.0.1:${info.port}`, running, log: () => log };
}

module.exports = { ROOT, PHOTO, defer, tmp, oldFolder, startServer, until, sleep };
