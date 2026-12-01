'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { Store } = require('../server/db');
const { importFolder, exportFolder } = require('../server/transfer');
const { PHOTO, tmp, oldFolder, startServer } = require('./_helpers');

function store(t) {
  const s = new Store(tmp(t));
  t.after(() => { try { s.close(); } catch (e) { /* closed */ } });
  return s;
}
const tool = (id, tnum, base = 0) => ({ kind: 'tool', id, base, data: { id, machine: 'mill', tnum } });

test('saving, conflicts and deletion', t => {
  const s = store(t);
  const first = s.save([tool('a', 'T1')]);
  assert.equal(first.saved[0].rev, 1);
  const stale = s.save([tool('a', 'T9', 0)]);
  assert.equal(stale.conflicts[0].data.tnum, 'T1');
  assert.equal(s.all('tool')[0].tnum, 'T1');
  s.save([{ kind: 'tool', id: 'a', base: 1, data: null }]);
  assert.deepEqual(s.changes(0).records, []);
  assert.equal(s.changes(1).records[0].data, null, 'a browser that saw it hears it was deleted');
});

test('a T-number is unique within its machine kind', t => {
  const s = store(t);
  s.save([tool('a', 'T1')]);
  assert.equal(s.save([tool('b', ' t1 ')]).rejected.length, 1);
  assert.equal(s.save([{ kind: 'tool', id: 'c', base: 0, data: { id: 'c', machine: 'lathe', tnum: 'T1' } }]).saved.length, 1);
  const swap = s.save([tool('d', 'T1'), { kind: 'tool', id: 'a', base: 1, data: null }]);
  assert.equal(swap.rejected.length, 0, 'a number freed in the same save can be reused');
});

test('bad requests change nothing', t => {
  const s = store(t);
  assert.throws(() => s.save([tool('a', 'T1'), { kind: 'nope', id: 'x', base: 0, data: {} }]), /unknown record kind/);
  assert.equal(s.changes(0).rev, 0);
  assert.throws(() => s.filePath('../../toolmaster.db'), /bad file key/);
});

test('a database from a newer version is refused', t => {
  const dir = tmp(t);
  const s = new Store(dir);
  s.db.prepare("UPDATE meta SET value = '999' WHERE key = 'schema'").run();
  s.close();
  assert.throws(() => new Store(dir), /newer Tool Master/);
});

test('import, export and backup', t => {
  const s = store(t);
  const old = oldFolder(tmp(t));
  const done = importFolder(s, old);
  assert.deepEqual(done.warnings, []);
  assert.deepEqual(done.counts, { holder: 1, job: 1, machines: 1, settings: 1, tool: 2 });
  assert.deepEqual(importFolder(s, old).counts, {}, 'a second import adds nothing');

  const out = path.join(tmp(t), 'out');
  exportFolder(s, out);
  for (const f of ['programs/PART.PBD', 'programs/archive/PART old.PBD', 'photos/setup.jpg']) {
    assert.deepEqual(fs.readFileSync(path.join(out, 'jobs/mill/J-1', f)), fs.readFileSync(path.join(old, 'jobs/mill/J-1', f)), f);
  }
  const backups = tmp(t);
  const first = s.backup(backups, 2), second = s.backup(backups, 2);
  s.backup(backups, 2);
  assert.ok(!fs.existsSync(first) && fs.existsSync(second), 'old backups are pruned');
  const copy = tmp(t);
  fs.copyFileSync(second, path.join(copy, 'toolmaster.db'));
  fs.cpSync(path.join(backups, 'files'), path.join(copy, 'files'), { recursive: true });
  const restored = new Store(copy);
  assert.deepEqual(restored.changes(0).records, s.changes(0).records);
  assert.ok(fs.existsSync(restored.filePath(restored.all('tool')[0].image)));
  restored.close();
});

test('the web server', async t => {
  const { url } = await startServer(t, tmp(t));
  const post = (p, body, headers = { 'X-Tool-Master': '1' }) => fetch(url + p, { method: 'POST', body, headers });

  assert.equal((await (await fetch(url + '/api/health')).json()).ok, true);
  for (const page of ['/', '/app.js', '/store.js', '/ui.js', '/mach1.js', '/style.css']) {
    assert.equal((await fetch(url + page)).status, 200, page);
  }
  assert.equal((await post('/api/save', '{"ops":[]}', {})).status, 403, 'writes need the app header');
  assert.equal((await post('/api/save', 'junk')).status, 400);
  assert.equal((await post('/api/save', JSON.stringify({ ops: [tool('a', 'T1')] }))).status, 200);
  assert.equal((await (await fetch(url + '/api/changes?since=0')).json()).records.length, 1);

  const { key } = await (await post('/api/files?name=x.jpg', PHOTO)).json();
  const got = await fetch(url + '/api/files/' + key);
  assert.equal(got.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(Buffer.from(await got.arrayBuffer()), PHOTO);

  for (const sneaky of ['/api/files/..%2f..%2ftoolmaster.db', '/%2e%2e/package.json', '/..%2fserver%2fdb.js', '/package.json']) {
    assert.ok([400, 404].includes((await fetch(url + sneaky)).status), sneaky);
  }
});
