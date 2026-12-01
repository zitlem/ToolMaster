/* Update to the newest version from git, safely:
     1. back up the data
     2. download the new code
     3. try it on a copy of the database
     4. restart the running server and check it answers
   If 3 or 4 fails, the old code (and database) are put back. */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawn } = require('child_process');

const ROOT = path.dirname(__dirname);
const sleep = ms => new Promise(r => setTimeout(r, ms));

function git(...args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function tool(dataDir, ...args) {
  return execFileSync(process.execPath, [path.join(ROOT, 'toolmaster.js'), '--data', dataDir, ...args],
    { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function fingerprint() {
  return execFileSync(process.execPath, ['-p', "require('./server/version').appVersion()"], { cwd: ROOT, encoding: 'utf8' }).trim();
}

function readRunning(dataDir) {
  try {
    const info = JSON.parse(fs.readFileSync(path.join(dataDir, 'server.json'), 'utf8'));
    process.kill(info.pid, 0);             // throws if that process is gone
    return info;
  } catch (e) { return null; }
}

async function health(port, host) {
  const at = !host || host === '0.0.0.0' ? '127.0.0.1' : host;
  try {
    const res = await fetch(`http://${at}:${port}/api/health`, { signal: AbortSignal.timeout(2000) });
    return res.ok ? await res.json() : null;
  } catch (e) { return null; }
}

/* Start the new code on a scratch copy of the database and ask it for the data.
   Migrations run on the copy, so a broken one never touches the real thing. */
async function tryOut(backup) {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'toolmaster-check-'));
  let child, output = '';
  try {
    if (backup) fs.copyFileSync(backup, path.join(scratch, 'toolmaster.db'));
    child = spawn(process.execPath, [path.join(ROOT, 'toolmaster.js'), '--data', scratch, '--port', '0', '--host', '127.0.0.1', 'serve'], { cwd: ROOT });
    child.stdout.on('data', d => { output += d; });
    child.stderr.on('data', d => { output += d; });
    for (let i = 0; i < 60 && child.exitCode === null; i++) {
      await sleep(500);
      const info = readRunning(scratch);
      if (!info) continue;
      const base = `http://127.0.0.1:${info.port}`;
      for (const url of ['/api/changes?since=0', '/', '/app.js', '/store.js', '/ui.js']) {
        const res = await fetch(base + url, { signal: AbortSignal.timeout(20000) });
        if (!res.ok) throw new Error(`${url} answered ${res.status}`);
        await res.arrayBuffer();
      }
      return;
    }
    throw new Error('it did not start.\n' + output);
  } finally {
    if (child && child.exitCode === null) {
      const gone = new Promise(r => child.once('exit', r));
      child.kill('SIGKILL');
      await gone;
    }
    fs.rmSync(scratch, { recursive: true, force: true, maxRetries: 5 });
  }
}

async function restart(dataDir, running, expect) {
  fs.writeFileSync(path.join(dataDir, 'restart-request'), '');
  for (let i = 0; i < 40; i++) {
    await sleep(750);
    const info = readRunning(dataDir);
    if (!info || info.pid === running.pid) continue;
    const h = await health(info.port, info.host);
    if (h && h.app === expect) return true;
  }
  return false;
}

async function main() {
  const args = process.argv.slice(2);
  const i = args.indexOf('--data');
  const dataDir = path.resolve(i >= 0 ? args[i + 1] : process.env.TOOLMASTER_DATA || path.join(ROOT, 'data'));

  try { git('rev-parse', '--git-dir'); }
  catch (e) { throw new Error('This folder is not a git copy of Tool Master. See "Install" in README.md.'); }
  if (git('status', '--porcelain', '--untracked-files=no')) {
    throw new Error('Program files here have been edited, so nothing was changed.\nSee them with: git status\nDiscard them with: git checkout -- .');
  }

  console.log('Checking for a new version…');
  git('fetch', '--quiet');
  const before = git('rev-parse', 'HEAD');
  const latest = git('rev-parse', '@{upstream}');
  if (before === latest || git('merge-base', 'HEAD', latest) === latest) return console.log('Already up to date.');

  const hasData = fs.existsSync(path.join(dataDir, 'toolmaster.db'));
  const backupDir = path.join(dataDir, 'backups');
  let backup = null;
  if (hasData) {
    backup = tool(dataDir, 'backup', backupDir).replace(/^Backup written: /m, '').split('\n').pop();
    console.log('Data backed up to ' + backup);
  }
  const running = readRunning(dataDir);

  console.log('Downloading the update…');
  git('merge', '--ff-only', '--quiet', latest);
  console.log(git('log', '--format=  - %s', `${before}..${latest}`));

  const rollBack = why => {
    git('reset', '--hard', '--quiet', before);
    throw new Error(`The new version failed: ${why}\nThe previous version has been put back.`);
  };

  console.log('Testing it on a copy of the data…');
  try { await tryOut(backup); } catch (e) { rollBack(e.message); }

  if (!running) return console.log('Updated. Start Tool Master to use the new version.');

  console.log('Restarting the server…');
  if (await restart(dataDir, running, fingerprint())) return console.log('Updated and running.');

  // The new code passed on a copy but did not come up for real. Put the old
  // code back, and the database too if the new code had begun changing it.
  git('reset', '--hard', '--quiet', before);
  if (backup) {
    const schema = file => {
      const { DatabaseSync } = require('node:sqlite');
      const db = new DatabaseSync(file, { readOnly: true });
      try { return db.prepare("SELECT value FROM meta WHERE key = 'schema'").get().value; } finally { db.close(); }
    };
    const live = path.join(dataDir, 'toolmaster.db');
    if (schema(live) !== schema(backup)) {
      const up = readRunning(dataDir);
      if (up) { process.kill(up.pid); await sleep(1000); }   // not while it is open
      for (const extra of ['-wal', '-shm']) fs.rmSync(live + extra, { force: true });
      fs.copyFileSync(backup, live);
      console.log('Database restored from the backup.');
    }
  }
  const now = readRunning(dataDir);
  const back = await restart(dataDir, now || { pid: -1 }, fingerprint());
  throw new Error('The new version did not come up. The previous version has been put back' +
    (back ? ' and is running.' : ' — start Tool Master again.'));
}

main().catch(e => {
  console.error(e.stderr ? String(e.stderr).trim() || e.message : e.message);
  process.exit(1);
});
