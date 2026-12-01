/* Bring an old single-file Tool Master data folder in, and write the data back
   out as readable folders. */
'use strict';

const fs = require('fs');
const path = require('path');

function read(file, fallback) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;
}

/* Import the folder the single-file app kept (tools.json, jobs/ …). Records
   already in the database are left alone, so running it twice is harmless. */
function importFolder(store, folder) {
  folder = path.resolve(folder);
  if (!fs.existsSync(path.join(folder, 'tools.json'))) {
    throw new Error(folder + ' has no tools.json — point at the Tool Master data folder.');
  }
  const warnings = [];
  // a name read from a data file must stay inside the folder it belongs to
  const put = (dir, name, what) => {
    const file = path.join(dir, path.basename(String(name || '')));
    if (!name || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      warnings.push(`missing file: ${path.relative(folder, file)} (${what})`);
      return null;
    }
    return store.putFile(fs.readFileSync(file), file);
  };

  const existing = new Set(store.changes(0).records.map(r => r.kind + '/' + r.id));
  const ops = [];
  const add = (kind, id, data) => { if (!existing.has(kind + '/' + id)) ops.push({ kind, id, base: 0, data }); };

  for (const t of read(path.join(folder, 'tools.json'), [])) {
    if (t.image) {
      const key = put(path.join(folder, 'tools'), t.image, 'photo of ' + t.tnum);
      if (key) t.image = key; else delete t.image;
    }
    add('tool', t.id, t);
  }
  for (const h of read(path.join(folder, 'holders.json'), [])) add('holder', h.id, h);
  for (const kind of ['machines', 'settings']) {
    const value = read(path.join(folder, kind + '.json'), null);
    if (value !== null) add(kind, 'all', value);
  }

  // jobs/<id>/ in the oldest layout, jobs/<machine type>/<job>/ since
  const found = [];
  const walk = (dir, depth) => {
    if (!fs.existsSync(dir)) return;
    if (fs.existsSync(path.join(dir, 'job.json'))) return found.push(dir);
    if (depth) fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory()).forEach(e => walk(path.join(dir, e.name), depth - 1));
  };
  walk(path.join(folder, 'jobs'), 2);

  for (const dir of found) {
    let job;
    try { job = read(path.join(dir, 'job.json')); if (!job.id) throw new Error('no id'); }
    catch (e) { warnings.push('unreadable: ' + path.relative(folder, path.join(dir, 'job.json'))); continue; }
    const programs = path.join(dir, 'programs');
    for (const pr of job.programs || []) {
      delete pr._at;
      const key = put(programs, pr.name, 'program on ' + job.jobno);
      if (key) pr.blob = key;
      for (const h of pr.history || []) {
        delete h._at;
        const old = put(path.join(programs, 'archive'), h.file, 'archive on ' + job.jobno);
        if (old) h.blob = old;
      }
    }
    for (const ph of job.photos || []) {
      delete ph._at;
      const key = put(path.join(dir, 'photos'), ph.file, 'photo on ' + job.jobno);
      if (key) ph.blob = key;
    }
    add('job', job.id, job);
  }

  const result = store.save(ops);
  result.rejected.forEach(r => warnings.push(r.reason + ' (not imported)'));
  const counts = {};
  result.saved.forEach(r => { counts[r.kind] = (counts[r.kind] || 0) + 1; });
  return { counts, warnings };
}

function safe(name, fallback) {
  const s = String(name || '').replace(/[<>:"/\\|?*\x00-\x1f]+/g, '-').replace(/^[ .]+|[ .]+$/g, '');
  return s.slice(0, 100) || fallback;
}

/* Write everything as ordinary folders and files with readable names. */
function exportFolder(store, dest) {
  dest = path.resolve(dest);
  if (fs.existsSync(dest) && fs.readdirSync(dest).length) throw new Error(dest + ' is not empty — export into a new folder.');
  fs.mkdirSync(dest, { recursive: true });

  const dump = (name, value) => {
    const file = path.join(dest, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(value, null, 2));
  };
  const copy = (key, to) => {
    if (!key || !fs.existsSync(store.filePath(key))) return;
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(store.filePath(key), to);
  };

  const tools = store.all('tool');
  for (const t of tools) {
    if (!t.image) continue;
    const name = `${safe(t.tnum, 'tool')}-${safe(t.id, 'x')}.jpg`;
    copy(t.image, path.join(dest, 'tools', name));
    t.image = name;
  }
  dump('tools.json', tools);
  dump('holders.json', store.all('holder'));
  for (const kind of ['machines', 'settings']) {
    const [value] = store.all(kind);
    if (value) dump(kind + '.json', value);
  }

  const types = new Map((store.all('machines')[0] || []).map(m => [m.name, m.type]));
  const used = new Set();
  for (const job of store.all('job')) {
    const side = safe(types.get(job.machine), 'mill');
    const base = safe(job.jobno, safe(job.id, 'job'));
    let name = base;
    for (let n = 2; used.has(side + '/' + name.toLowerCase()); n++) name = `${base}-${n}`;
    used.add(side + '/' + name.toLowerCase());
    const root = path.join(dest, 'jobs', side, name);
    for (const pr of job.programs || []) {
      copy(pr.blob, path.join(root, 'programs', safe(pr.name, 'program')));
      delete pr.blob;
      for (const h of pr.history || []) {
        copy(h.blob, path.join(root, 'programs', 'archive', safe(h.file, 'program')));
        delete h.blob;
      }
    }
    for (const ph of job.photos || []) {
      copy(ph.blob, path.join(root, 'photos', safe(ph.file, 'photo.jpg')));
      delete ph.blob;
    }
    dump(path.join('jobs', side, name, 'job.json'), job);
  }
  return dest;
}

module.exports = { importFolder, exportFolder };
