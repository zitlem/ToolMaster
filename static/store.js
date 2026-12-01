/* Talking to the server.

   The browser holds the shop's records in `state`. `synced` remembers each one
   as the server last had it, with the revision. Saving sends only what differs;
   polling fetches only what changed. Photos and programs are uploaded once and
   stored under the hash of their contents, so a file never changes in place. */
'use strict';

var POLL_MS = 5000;

var net = {
  loaded: false,
  online: true,
  saving: false,
  error: '',       // why the last save or load failed
  rev: 0,
  db: null,
  app: null,       // the server's code version when this page loaded
  outdated: false
};

var synced = {};      // 'kind/id' -> { rev, json }
var conflicts = [];   // records someone else changed while we had unsaved edits
var refused = {};     // 'kind/id' -> the json the server would not accept
var conflict = null;  // the conflict being asked about

var LISTS = { tool: 'tools', job: 'jobs', holder: 'holders' };
var KIND_LABEL = { tool: 'Tool', job: 'Job', holder: 'Holder', machines: 'The machine list', settings: 'The shop settings' };

function stripPrivate(key, value) { return key.charAt(0) === '_' ? undefined : value; }
function toJson(v) { return v === undefined ? undefined : JSON.stringify(v, stripPrivate); }
function keyOf(kind, id) { return kind + '/' + id; }

/* Every record held here, as key -> {kind, id, obj}. */
function localRecords() {
  var out = new Map();
  Object.keys(LISTS).forEach(function (kind) {
    state[LISTS[kind]].forEach(function (o) { out.set(keyOf(kind, o.id), { kind: kind, id: o.id, obj: o }); });
  });
  out.set('machines/all', { kind: 'machines', id: 'all', obj: state.machines });
  out.set('settings/all', { kind: 'settings', id: 'all', obj: state.settings });
  return out;
}

function localObject(kind, id) {
  if (LISTS[kind]) return state[LISTS[kind]].filter(function (o) { return o.id === id; })[0];
  return state[kind];
}

/* Put the server's copy of one record into state. */
function applyRecord(rec) {
  var k = keyOf(rec.kind, rec.id);
  var list = LISTS[rec.kind];
  if (list) {
    var rest = state[list].filter(function (o) { return o.id !== rec.id; });
    if (rec.data) {
      var at = -1;
      state[list].forEach(function (o, i) { if (o.id === rec.id) at = i; });
      if (at < 0) rest.push(rec.data); else rest.splice(at, 0, rec.data);
    }
    state[list] = rest;
    if (!rec.data && rec.kind === 'job' && state.jobId === rec.id) {
      state.jobId = null;
      if (state.view === 'job') state.view = 'jobs';
    }
  } else if (rec.data) {
    state[rec.kind] = rec.kind === 'settings' ? Object.assign({}, DEFAULT_SETTINGS, rec.data) : rec.data;
  }
  if (rec.data) synced[k] = { rev: rec.rev, json: toJson(localObject(rec.kind, rec.id)) };
  else delete synced[k];
}

async function api(path, options) {
  var res;
  try {
    res = await fetch(path, options);
  } catch (e) {
    var down = new Error('Cannot reach the Tool Master server.');
    down.offline = true;
    throw down;
  }
  var body = null;
  try { body = await res.json(); } catch (e) { /* not JSON */ }
  if (!res.ok) throw new Error((body && body.error) || 'The server answered ' + res.status + '.');
  return body;
}

function post(path, body, type) {
  return api(path, { method: 'POST', headers: { 'X-Tool-Master': '1', 'Content-Type': type }, body: body });
}

async function upload(bytes, name) {
  return (await post('/api/files?name=' + encodeURIComponent(name), bytes, 'application/octet-stream')).key;
}

function addConflict(rec) {
  var k = keyOf(rec.kind, rec.id);
  var mine = toJson(localObject(rec.kind, rec.id));
  var theirs = rec.data ? toJson(rec.kind === 'settings' ? Object.assign({}, DEFAULT_SETTINGS, rec.data) : rec.data) : undefined;
  // the same change made twice is no conflict
  if (mine === theirs) {
    if (rec.data) synced[k] = { rev: rec.rev, json: mine }; else delete synced[k];
    return;
  }
  var named = rec.data || localObject(rec.kind, rec.id) || {};
  rec.label = LISTS[rec.kind] ? KIND_LABEL[rec.kind] + ' ' + (named.jobno || named.tnum || named.name || '') : KIND_LABEL[rec.kind];
  conflicts = conflicts.filter(function (c) { return keyOf(c.kind, c.id) !== k; }).concat([rec]);
  conflict = conflicts[0];
}

function inConflict(k) { return conflicts.some(function (c) { return keyOf(c.kind, c.id) === k; }); }

function settleConflict(keepMine) {
  var c = conflicts.shift();
  conflict = conflicts[0] || null;
  state.dialog = null;
  if (!c) return render();
  if (!keepMine) applyRecord(c);
  else if (c.data) synced[keyOf(c.kind, c.id)] = { rev: c.rev, json: toJson(c.data) };
  else delete synced[keyOf(c.kind, c.id)];
  render();
  scheduleFlush();
}
function resolveKeepMine() { settleConflict(true); }
function resolveTakeTheirs() { settleConflict(false); }

/* ── saving ──────────────────────────────────────────────────────────── */

var chain = Promise.resolve();
var flushTimer = null;

/* One request at a time, so a poll never lands in the middle of a save. */
function queued(fn) {
  chain = chain.then(fn).catch(function (e) {
    net.saving = false;
    net.online = !e.offline;
    net.error = e.message || String(e);
    if (window.console) console.warn('Tool Master:', e);
    render();
  });
  return chain;
}

function scheduleFlush() {
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(flushNow, 350);
}
function markTools() { scheduleFlush(); }
function markMachines() { scheduleFlush(); }
function markSettings() { scheduleFlush(); }
function markHolders() { scheduleFlush(); }
function markJob() { scheduleFlush(); }
function markJobs() { scheduleFlush(); }

/* Files picked in the browser are uploaded first; the record then keeps only
   the file's key. The picked data is dropped only if it has not changed since. */
async function uploadPending() {
  for (var t of state.tools.slice()) {
    var picked = t.imageData;
    if (!picked) continue;
    var key = await upload(dataUrlToBlob(picked), 'photo.jpg');
    if (t.imageData === picked) { t.image = key; delete t.imageData; }
  }
  for (var job of state.jobs.slice()) {
    var files = [];
    (job.programs || []).forEach(function (pr) {
      files.push(pr);
      (pr.history || []).forEach(function (h) { files.push(h); });
    });
    for (var f of files) {
      var data = f.data;
      if (!data) continue;
      var fkey = await upload(unb64(data), f.file || f.name);
      if (f.data === data) { f.blob = fkey; delete f.data; }
    }
    for (var ph of (job.photos || [])) {
      var shot = ph.data;
      if (!shot) continue;
      var pkey = await upload(dataUrlToBlob(shot), 'photo.jpg');
      if (ph.data === shot) { ph.blob = pkey; delete ph.data; }
    }
  }
}

function hasUpload(kind, obj) {
  if (kind === 'tool') return !!obj.imageData;
  if (kind !== 'job') return false;
  return (obj.photos || []).some(function (p) { return p.data; }) ||
    (obj.programs || []).some(function (p) { return p.data || (p.history || []).some(function (h) { return h.data; }); });
}

function pendingOps() {
  var ops = [], mine = localRecords();
  mine.forEach(function (r, k) {
    var s = synced[k];
    var json = toJson(r.obj);
    if (inConflict(k) || refused[k] === json || (s && s.json === json)) return;
    ops.push({ kind: r.kind, id: r.id, base: s ? s.rev : 0, json: json, waiting: hasUpload(r.kind, r.obj) });
  });
  Object.keys(synced).forEach(function (k) {
    if (mine.has(k) || inConflict(k)) return;
    var cut = k.indexOf('/');
    ops.push({ kind: k.slice(0, cut), id: k.slice(cut + 1), base: synced[k].rev, json: null });
  });
  return ops;
}

function flushNow() {
  if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; }
  return queued(async function () {
    if (!net.loaded || !pendingOps().length) return;
    net.saving = true;
    paintStatus();
    await uploadPending();
    var ops = pendingOps().filter(function (o) { return !o.waiting; });
    if (ops.length) {
      var body = '{"ops":[' + ops.map(function (o) {
        return '{"kind":' + JSON.stringify(o.kind) + ',"id":' + JSON.stringify(o.id) + ',"base":' + o.base +
          ',"data":' + (o.json === null ? 'null' : o.json) + '}';
      }).join(',') + ']}';
      var res = await post('/api/save', body, 'application/json');
      var sent = {};
      ops.forEach(function (o) { sent[keyOf(o.kind, o.id)] = o.json; });
      res.saved.forEach(function (r) {
        var k = keyOf(r.kind, r.id);
        if (sent[k] === null) delete synced[k]; else synced[k] = { rev: r.rev, json: sent[k] };
        delete refused[k];
      });
      res.conflicts.forEach(addConflict);
      var why = res.rejected.map(function (r) { refused[keyOf(r.kind, r.id)] = sent[keyOf(r.kind, r.id)]; return r.reason; });
      net.rejected = why.length ? why.join(' ') + ' Not saved — change it and save again.' : '';
    }
    net.saving = false;
    net.online = true;
    net.error = '';
    if (ops.length && (conflicts.length || net.rejected)) render(); else paintStatus();
    if (pendingOps().length) scheduleFlush();
  });
}

/* ── loading and watching ────────────────────────────────────────────── */

function pull() {
  return queued(async function () {
    var res = await api('/api/changes?since=' + net.rev);
    var wasDown = !net.online || !!net.error;
    net.online = true;
    var updated = !!(net.app && res.app !== net.app) && !net.outdated;
    net.app = net.app || res.app;
    if (updated) net.outdated = true;
    // a different database (restored from backup, or replaced): start over
    if (net.db && (res.db !== net.db || res.rev < net.rev)) {
      if (!pendingOps().length) return location.reload();
      throw new Error('The data on the server was replaced. Reload the page; your unsaved changes will be lost.');
    }
    var first = !net.loaded, changed = false;
    if (first) {
      state.holders = []; state.tools = []; state.jobs = []; state.machines = [];
      state.settings = Object.assign({}, DEFAULT_SETTINGS);
    }
    var mine = first ? new Map() : localRecords();
    var incoming = {};
    res.records.forEach(function (rec) {
      var k = keyOf(rec.kind, rec.id), s = synced[k];
      if (s && rec.rev <= s.rev) return;
      if (!first) {
        var here = mine.get(k), json = here ? toJson(here.obj) : undefined;
        var edited = s ? json !== s.json : json !== undefined && LISTS[rec.kind];
        if (edited) { addConflict(rec); changed = true; return; }
        applyRecord(rec);
        changed = true;
      } else {
        (incoming[rec.kind] = incoming[rec.kind] || []).push(rec);
      }
    });
    if (first) {
      // all at once, so thousands of records do not rebuild a list each
      Object.keys(incoming).forEach(function (kind) {
        if (!LISTS[kind]) return incoming[kind].forEach(applyRecord);
        state[LISTS[kind]] = incoming[kind].filter(function (r) { return r.data; }).map(function (r) {
          synced[keyOf(kind, r.id)] = { rev: r.rev, json: toJson(r.data) };
          return r.data;
        });
      });
      // a brand new database starts with the nominal holder library
      if (res.rev === 0) state.holders = JSON.parse(JSON.stringify(DEFAULT_HOLDERS));
    }
    if (first || changed) sortJobs();
    net.rev = res.rev;
    net.db = res.db;
    net.loaded = true;
    net.error = '';
    if (first || changed || wasDown || updated) render();
    if (pendingOps().length && !flushTimer) scheduleFlush();
  });
}

function sortJobs() {
  state.jobs.sort(function (a, b) { return String(a.created || '').localeCompare(String(b.created || '')); });
}

function startSync() {
  pull();
  setInterval(function () { if (!document.hidden) pull(); }, POLL_MS);
  window.addEventListener('focus', pull);
  window.addEventListener('beforeunload', function (e) {
    if (!net.loaded || (!pendingOps().length && !net.saving)) return;
    flushNow();
    e.preventDefault();
    e.returnValue = '';
  });
}

/* ── files ───────────────────────────────────────────────────────────── */

function fileUrl(key) { return '/api/files/' + key; }

async function imageUrl(tool) { return tool.imageData || (tool.image ? fileUrl(tool.image) : null); }

async function jobPhotoUrl(job, ph) { return ph.data || (ph.blob ? fileUrl(ph.blob) : null); }

/* For a printout: the picture as a data URI, which travels to another window. */
async function asDataUrl(url) {
  if (!url || url.slice(0, 5) === 'data:') return url;
  try {
    var blob = await (await fetch(url)).blob();
    return await new Promise(function (resolve) {
      var r = new FileReader();
      r.onload = function () { resolve('data:image/jpeg;base64,' + String(r.result).split(',')[1]); };
      r.onerror = function () { resolve(null); };
      r.readAsDataURL(blob);
    });
  } catch (e) { return null; }
}
async function imageDataUrlFor(tool) { return asDataUrl(await imageUrl(tool)); }
async function jobPhotoDataUrl(job, ph) { return asDataUrl(await jobPhotoUrl(job, ph)); }

/* A program's bytes — a current one or an archived version. */
async function programBytes(job, pr) {
  if (pr.data) return unb64(pr.data);
  if (!pr.blob) return null;
  try {
    var res = await fetch(fileUrl(pr.blob));
    return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
  } catch (e) { return null; }
}
