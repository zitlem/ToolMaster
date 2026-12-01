#!/usr/bin/env node
/* node toolmaster.js [start | serve | import FOLDER | export FOLDER | backup [FOLDER]] */
'use strict';

const [major] = process.versions.node.split('.').map(Number);
if (major < 24) {
  console.error(`Tool Master needs Node.js 24 or newer; this is ${process.versions.node}. See https://nodejs.org`);
  process.exit(1);
}
// node:sqlite still announces itself as experimental on some releases
const emit = process.emitWarning;
process.emitWarning = (w, ...rest) => { if (!/SQLite/i.test(String(w))) emit.call(process, w, ...rest); };

const path = require('path');
const { spawn } = require('child_process');

const USAGE = `Usage: node toolmaster.js [--data DIR] [--port N] [--host ADDR] [command]
  start            run the server, and restart it after updates (default)
  serve            run the server once
  import FOLDER    import an old Tool Master data folder
  export FOLDER    write everything out as readable folders
  backup [FOLDER]  write a backup now`;

function parse(argv) {
  const opts = { data: process.env.TOOLMASTER_DATA || path.join(__dirname, 'data') };
  const words = [];
  for (let i = 0; i < argv.length; i++) {
    const m = argv[i].match(/^--(data|port|host)(?:=(.*))?$/);
    if (m) {
      const value = m[2] !== undefined ? m[2] : argv[++i];
      if (value === undefined) throw new Error('--' + m[1] + ' needs a value');
      opts[m[1]] = m[1] === 'port' ? Number(value) : value;
    } else if (argv[i].startsWith('-')) throw new Error(USAGE);
    else words.push(argv[i]);
  }
  if (opts.port !== undefined && !(Number.isInteger(opts.port) && opts.port >= 0 && opts.port < 65536)) throw new Error('bad port');
  return { opts, command: words[0] || 'start', arg: words[1] };
}

/* Keep a server running: start it again after an update (or a crash). It is a
   separate process each time, so the new code is what gets loaded. */
function supervise(argv) {
  const { RESTART_CODE } = require('./server/http');
  let child, stopping = false, quickFailures = 0, everRan = false;
  const run = () => {
    const began = Date.now();
    child = spawn(process.execPath, [__filename, ...argv.filter(a => a !== 'start'), 'serve'], { stdio: 'inherit' });
    child.on('exit', code => {
      if (stopping || code === 0) process.exit(code || 0);
      if (code === RESTART_CODE) { everRan = true; quickFailures = 0; return run(); }
      if (Date.now() - began > 30000) { everRan = true; quickFailures = 0; } else quickFailures++;
      // never got going (port taken, bad option): say so and stop
      if (!everRan && quickFailures >= 1) process.exit(code || 1);
      setTimeout(run, Math.min(30000, 3000 * quickFailures));
    });
  };
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, () => { stopping = true; if (child) child.kill(sig); setTimeout(() => process.exit(0), 3000); });
  }
  run();
}

function main(argv) {
  const { opts, command, arg } = parse(argv);
  if (command === 'start') return supervise(argv);
  if (!['serve', 'import', 'export', 'backup'].includes(command) || (['import', 'export'].includes(command) && !arg)) {
    throw new Error(USAGE);
  }
  const { Store } = require('./server/db');
  const store = new Store(opts.data);
  if (command === 'serve') return require('./server/http').serve(store, { host: opts.host, port: opts.port });
  const transfer = require('./server/transfer');
  if (command === 'import') {
    const { counts, warnings } = transfer.importFolder(store, arg);
    const list = Object.keys(counts).sort().map(k => `${counts[k]} ${k}`).join(', ');
    console.log('Imported: ' + (list || 'nothing new'));
    warnings.forEach(w => console.log('  warning: ' + w));
  } else if (command === 'export') console.log('Exported to ' + transfer.exportFolder(store, arg));
  else console.log('Backup written: ' + store.backup(arg || path.join(store.dir, 'backups')));
  store.close();
}

try { main(process.argv.slice(2)); }
catch (e) { console.error(e.message); process.exit(1); }
