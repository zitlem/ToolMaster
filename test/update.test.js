/* The update script, against a throwaway copy of this program in git. */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { ROOT, tmp, startServer, until } = require('./_helpers');

test('update: new version, broken version, edited files', { timeout: 180000 }, async t => {
  const base = tmp(t, 'tm-update');
  const origin = path.join(base, 'origin'), shop = path.join(base, 'shop'), data = path.join(base, 'data');
  const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', '-c', 'core.autocrlf=false', ...a], { cwd, stdio: 'pipe' }).toString().trim();

  fs.mkdirSync(origin);
  for (const item of ['server', 'static', 'scripts', 'toolmaster.js', 'package.json']) {
    fs.cpSync(path.join(ROOT, item), path.join(origin, item), { recursive: true });
  }
  git(origin, 'init', '-q', '-b', 'main');
  git(origin, 'add', '-A');
  git(origin, 'commit', '-qm', 'first');
  git(base, 'clone', '-q', origin, shop);

  const server = await startServer(t, data, { root: shop, command: 'start' });
  const health = async () => (await fetch(`http://127.0.0.1:${server.running().port}/api/health`)).json();
  await fetch(server.url + '/api/save', { method: 'POST', headers: { 'X-Tool-Master': '1' },
    body: JSON.stringify({ ops: [{ kind: 'tool', id: 'a', base: 0, data: { id: 'a', machine: 'mill', tnum: 'T1' } }] }) });
  const update = () => spawnSync(process.execPath, [path.join(shop, 'scripts', 'update.js'), '--data', data], { cwd: shop, encoding: 'utf8', timeout: 120000 });
  const publish = (file, change, message) => {
    const f = path.join(origin, file);
    fs.writeFileSync(f, change(fs.readFileSync(f, 'utf8')));
    git(origin, 'commit', '-qam', message);
  };

  assert.match(update().stdout, /Already up to date/);

  const v1 = (await health()).app, pid = server.running().pid;
  publish('static/style.css', s => s + '\n/* newer */\n', 'newer style');
  let run = update();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /Updated and running/);
  const v2 = (await health()).app;
  assert.notEqual(v2, v1);
  assert.notEqual(server.running().pid, pid, 'the server was restarted');
  assert.ok(fs.readdirSync(path.join(data, 'backups')).some(n => n.endsWith('.db')));

  const good = git(shop, 'rev-parse', 'HEAD');
  publish('server/db.js', s => s.replace('(rev);`', "(rev);`,\n  'THIS IS NOT SQL'"), 'broken migration');
  run = update();
  assert.equal(run.status, 1);
  assert.match(run.stderr, /previous version has been put back/);
  assert.equal(git(shop, 'rev-parse', 'HEAD'), good);
  await until(async () => (await health()).app === v2, 'the old version');
  const records = (await (await fetch(`http://127.0.0.1:${server.running().port}/api/changes?since=0`)).json()).records;
  assert.equal(records[0].data.tnum, 'T1', 'data untouched');

  fs.appendFileSync(path.join(shop, 'static', 'style.css'), '/* local edit */');
  run = update();
  assert.equal(run.status, 1);
  assert.match(run.stderr, /have been edited/);
});
