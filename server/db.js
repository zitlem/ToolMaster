/* Records live in SQLite; photos and programs are files named by their hash.

   Every record carries the revision that last wrote it. A browser asks for what
   changed since the last revision it saw, and a save names the revision it was
   based on, so two people can never silently overwrite each other. */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const KINDS = ['tool', 'job', 'holder', 'machines', 'settings'];
const KEY_RE = /^[0-9a-f]{64}(\.[a-z0-9]{1,8})?$/;
const BACKUP_RE = /^toolmaster-\d{8}-\d{6}(-\d+)?\.db$/;

/* One entry per change to the database layout. Never edit a released entry —
   add another; each runs once, in order, when a newer version first starts. */
const MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS records (
     kind TEXT NOT NULL,
     id   TEXT NOT NULL,
     rev  INTEGER NOT NULL,
     data TEXT,              -- NULL marks a deleted record
     PRIMARY KEY (kind, id)
   );
   CREATE INDEX IF NOT EXISTS records_rev ON records (rev);`
];

class BadRequest extends Error {}

function stamp(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

class Store {
  constructor(dataDir) {
    this.dir = path.resolve(dataDir);
    this.files = path.join(this.dir, 'files');
    this.path = path.join(this.dir, 'toolmaster.db');
    fs.mkdirSync(this.files, { recursive: true });
    this.db = new DatabaseSync(this.path);
    try {
      this.db.exec('PRAGMA busy_timeout = 30000');
      this.db.exec('PRAGMA journal_mode = WAL');
      this.migrate();
    } catch (e) {
      this.db.close();     // do not hold a database we are not going to use
      throw e;
    }
  }

  close() { this.db.close(); }

  transaction(mode, fn) {
    this.db.exec('BEGIN ' + mode);
    try {
      const out = fn();
      this.db.exec('COMMIT');
      return out;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  migrate() {
    this.transaction('IMMEDIATE', () => {
      this.db.exec('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
      const have = Number(this.meta('schema') || 0);
      if (have > MIGRATIONS.length) {
        throw new Error('This database was written by a newer Tool Master. Update the app before opening it.');
      }
      MIGRATIONS.slice(have).forEach(sql => this.db.exec(sql));
      this.db.prepare("INSERT INTO meta VALUES ('schema', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value")
        .run(String(MIGRATIONS.length));
      this.db.prepare("INSERT OR IGNORE INTO meta VALUES ('rev', '0')").run();
      this.db.prepare("INSERT OR IGNORE INTO meta VALUES ('db', ?)").run(crypto.randomUUID());
    });
  }

  meta(key) {
    const row = this.db.prepare('SELECT value FROM meta WHERE key = ?').get(key);
    return row ? row.value : null;
  }

  /* ── records ─────────────────────────────────────────────────────────── */

  changes(since = 0) {
    return this.transaction('DEFERRED', () => {
      let sql = 'SELECT kind, id, rev, data FROM records WHERE rev > ?';
      if (since <= 0) sql += ' AND data IS NOT NULL';
      return {
        db: this.meta('db'),
        rev: Number(this.meta('rev')),
        records: this.db.prepare(sql + ' ORDER BY rev').all(since)
          .map(r => ({ kind: r.kind, id: r.id, rev: r.rev, data: r.data === null ? null : JSON.parse(r.data) }))
      };
    });
  }

  all(kind) {
    return this.db.prepare('SELECT data FROM records WHERE kind = ? AND data IS NOT NULL ORDER BY rev').all(kind)
      .map(r => JSON.parse(r.data));
  }

  /* Apply [{kind, id, base, data}] in one transaction. base is the revision the
     change was made against (0 for a new record). An op whose base is out of
     date comes back as a conflict, with the current copy, and is not applied.
     data null deletes the record. */
  save(ops) {
    if (!Array.isArray(ops)) throw new BadRequest('ops must be a list');
    for (const op of ops) {
      if (!op || !KINDS.includes(op.kind)) throw new BadRequest('unknown record kind');
      if (typeof op.id !== 'string' || !op.id || op.id.length > 200) throw new BadRequest('bad record id');
      if (!Number.isInteger(op.base)) throw new BadRequest('missing base revision');
      if (op.data !== null && (typeof op.data !== 'object')) throw new BadRequest('bad record data');
    }
    const saved = [], conflicts = [], rejected = [];
    this.transaction('IMMEDIATE', () => {
      let rev = Number(this.meta('rev'));
      const find = this.db.prepare('SELECT rev, data FROM records WHERE kind = ? AND id = ?');
      const write = this.db.prepare('INSERT INTO records VALUES (?, ?, ?, ?) ON CONFLICT (kind, id) ' +
        'DO UPDATE SET rev = excluded.rev, data = excluded.data');
      // T-numbers in use, read once however many tools are being saved
      let taken = null;
      const slot = t => {
        const n = String(t.tnum || '').trim().toLowerCase();
        return n ? t.machine + '\n' + n : null;
      };
      const numbers = () => {
        if (taken) return taken;
        taken = new Map();
        for (const r of this.db.prepare("SELECT id, data FROM records WHERE kind = 'tool' AND data IS NOT NULL").all()) {
          const s = slot(JSON.parse(r.data));
          if (s) taken.set(s, r.id);
        }
        return taken;
      };
      // deletions first, so a T-number freed in this save can be reused
      const ordered = ops.slice().sort((a, b) => (a.data !== null) - (b.data !== null));
      for (const { kind, id, base, data } of ordered) {
        const row = find.get(kind, id);
        const current = row && row.data !== null ? row.rev : 0;
        if (data === null && current === 0) { saved.push({ kind, id, rev: row ? row.rev : 0 }); continue; }
        if (current !== base) {
          conflicts.push({ kind, id, rev: current, data: current ? JSON.parse(row.data) : null });
          continue;
        }
        if (kind === 'tool') {
          const map = numbers();
          const s = data && slot(data);
          if (s && map.has(s) && map.get(s) !== id) {
            rejected.push({ kind, id, reason: `${data.tnum} is already taken in the ${data.machine} sequence.` });
            continue;
          }
          for (const [key, owner] of map) if (owner === id) map.delete(key);
          if (s) map.set(s, id);
        }
        rev += 1;
        write.run(kind, id, rev, data === null ? null : JSON.stringify(data));
        saved.push({ kind, id, rev });
      }
      this.db.prepare("UPDATE meta SET value = ? WHERE key = 'rev'").run(String(rev));
    });
    return { saved, conflicts, rejected };
  }

  /* ── files ───────────────────────────────────────────────────────────── */

  filePath(key) {
    if (!KEY_RE.test(key)) throw new BadRequest('bad file key');
    return path.join(this.files, key.slice(0, 2), key);
  }

  /* Store bytes under their hash. A stored file never changes. */
  putFile(content, name = '') {
    let ext = path.extname(name).toLowerCase();
    if (!/^\.[a-z0-9]{1,8}$/.test(ext)) ext = '';
    const key = crypto.createHash('sha256').update(content).digest('hex') + ext;
    const to = this.filePath(key);
    if (!fs.existsSync(to)) {
      fs.mkdirSync(path.dirname(to), { recursive: true });
      const tmp = to + '.' + crypto.randomUUID() + '.tmp';
      const fd = fs.openSync(tmp, 'w');
      try { fs.writeFileSync(fd, content); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      fs.renameSync(tmp, to);
    }
    return key;
  }

  /* ── backup ──────────────────────────────────────────────────────────── */

  /* A dated copy of the database, plus any files not yet copied. */
  backup(dest, keep = 30) {
    dest = path.resolve(dest);
    fs.mkdirSync(dest, { recursive: true });
    const base = 'toolmaster-' + stamp();
    let target = path.join(dest, base + '.db');
    for (let n = 2; fs.existsSync(target); n++) target = path.join(dest, `${base}-${n}.db`);
    fs.rmSync(target + '.tmp', { force: true });
    this.db.prepare('VACUUM INTO ?').run(target + '.tmp');
    fs.renameSync(target + '.tmp', target);
    for (const sub of fs.readdirSync(this.files)) {
      const from = path.join(this.files, sub);
      for (const name of fs.readdirSync(from)) {
        const to = path.join(dest, 'files', sub, name);
        if (!KEY_RE.test(name) || fs.existsSync(to)) continue;
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.copyFileSync(path.join(from, name), to + '.tmp');
        fs.renameSync(to + '.tmp', to);
      }
    }
    const old = fs.readdirSync(dest).filter(n => BACKUP_RE.test(n))
      .map(n => ({ n, t: fs.statSync(path.join(dest, n)).mtimeMs })).sort((a, b) => a.t - b.t);
    old.slice(0, Math.max(0, old.length - keep)).forEach(o => fs.rmSync(path.join(dest, o.n)));
    return target;
  }
}

module.exports = { Store, BadRequest, MIGRATIONS, BACKUP_RE };
