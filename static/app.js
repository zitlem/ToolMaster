'use strict';

/* ══════════════════════════════════════════════════════════════════════
   Constants and seed data — carried over from Tool Master.dc.html
   ══════════════════════════════════════════════════════════════════ */


var MILL_TYPES = ['Endmill', 'Ball endmill', 'Bull endmill', 'Face mill', 'Drill', 'Spot drill', 'Tap', 'Reamer',
  'Chamfer mill', 'Dovetail mill', 'Undercut (lollipop)', 'T-slot mill', 'Keyseat cutter', 'Boring head', 'Probe',
  'Back spotface', 'Countersink', 'Corner radius'];
/* The tool names a Mazatrol mill program prints on its tool lines, and the
   one each registry type stands for when a tool does not name its own. A
   program's tool is "on the job" when a job tool has the same name, the same
   nominal diameter and the same suffix (a blank suffix matches any). */
var MZ_NAMES = ['E-MILL', 'BE-MILL', 'F-MILL', 'DRILL', 'CTR-DR', 'REAMER', 'CHMF-M', 'TAP-MT', 'TAP-UN',
  'TAP-PIPE-PT', 'TAP OTHR', 'B-BAR', 'BB-BAR', 'BSP-FC', 'PROBE', 'OTHER'];
var MZ_BY_TYPE = { 'Endmill': 'E-MILL', 'Ball endmill': 'BE-MILL', 'Bull endmill': 'E-MILL', 'Face mill': 'F-MILL',
  'Drill': 'DRILL', 'Spot drill': 'CTR-DR', 'Tap': 'TAP-UN', 'Reamer': 'REAMER', 'Chamfer mill': 'CHMF-M',
  'Boring head': 'B-BAR', 'Probe': 'PROBE', 'Back spotface': 'BSP-FC', 'Countersink': 'CHMF-M', 'Corner radius': 'OTHER' };

var LATHE_TYPES = ['Turning (OD)', 'Boring bar', 'Grooving', 'Threading', 'Parting', 'Drill', 'Tap', 'Reamer', 'Center drill'];

var MILL_FIELDS = [
  { k: 'tnum', label: 'T-number', ph: 'T101' },
  { k: 'desc', label: 'Description', ph: '1/2" 4FL carbide endmill' },
  { k: 'type', label: 'Type', options: MILL_TYPES },
  { k: 'dia', label: 'Diameter', ph: '0.500' },
  { k: 'mz', label: 'Mazatrol tool', options: [{ value: '', label: '(from type)' }].concat(MZ_NAMES) },
  { k: 'mzSfx', label: 'Mazatrol suffix', ph: 'A' },
  { k: 'flutes', label: 'Flutes', ph: '4' },
  { k: 'foc', label: 'Flute length', ph: '1.250' },
  { k: 'material', label: 'Material / coating', ph: 'Carbide, AlTiN' },
  { k: 'holder', label: 'Holder', ph: 'CAT50 ER32' },
  { k: 'gauge', label: 'Gauge length', ph: '4.250' },
  { k: 'vendor', label: 'Vendor', ph: 'Kennametal' },
  { k: 'partno', label: 'Vendor part #', ph: '5065432' },
  { k: 'notes', label: 'Tool notes', ph: 'Speeds, feeds, regrind history, anything worth knowing before it goes in the spindle.', long: true }
];

var LATHE_FIELDS = [
  { k: 'tnum', label: 'T-number', ph: 'T5' },
  { k: 'desc', label: 'Description', ph: '80° OD roughing, CNMG' },
  { k: 'type', label: 'Type', options: LATHE_TYPES },
  { k: 'turret', label: 'Turret station', ph: '5' },
  { k: 'nose', label: 'Nose radius', ph: '0.031' },
  { k: 'hand', label: 'Hand', options: ['Right', 'Left', 'Neutral'] },
  { k: 'material', label: 'Insert grade / coating', ph: 'CNMG432 / TN60' },
  { k: 'shank', label: 'Shank size', ph: '1" square' },
  { k: 'gauge', label: 'Gauge length', ph: '2.750' },
  { k: 'vendor', label: 'Vendor', ph: 'Sandvik' },
  { k: 'partno', label: 'Vendor part #', ph: 'DCLNR-164D' },
  { k: 'notes', label: 'Tool notes', ph: 'Speeds, feeds, insert changes, anything worth knowing before it goes in the turret.', long: true }
];

/* The kinds of machine on the floor. Editable in Settings: hide one you do
   not run, or add your own (EDM, grinder, saw…). `tooling` says which tool
   registry that kind's jobs pick from — a mill-turn uses both.
   `value` doubles as the job folder name under jobs/. */
var DEFAULT_MACHINE_TYPES = [
  { value: 'mill', label: 'Mill', tooling: 'mill', builtin: true },
  { value: 'lathe', label: 'Lathe', tooling: 'lathe', builtin: true },
  { value: 'millturn', label: 'Mill-turn', tooling: 'both', builtin: true, hidden: true }
];

function machineTypes() {
  var list = state.settings && state.settings.machineTypes;
  return (list && list.length) ? list : DEFAULT_MACHINE_TYPES;
}
function visibleTypes() {
  return machineTypes().filter(function (t) { return !t.hidden; });
}
function typeByValue(v) {
  return machineTypes().filter(function (t) { return t.value === v; })[0] || null;
}
function typeLabel(v) {
  var t = typeByValue(v);
  return t ? t.label : (v ? v.charAt(0).toUpperCase() + v.slice(1) : 'Mill');
}
function toolingFor(v) {
  var t = typeByValue(v);
  return t ? (t.tooling || 'mill') : 'mill';
}
function defaultType() {
  var v = visibleTypes()[0] || machineTypes()[0];
  return v ? v.value : 'mill';
}
function jobsPageTitle(t) { return typeLabel(t) + ' jobs'; }

/* A registry is keyed by tooling, not by machine type — several types can
   share one, and a mill-turn needs both. Untick every type that uses a
   registry and the registry goes with them, out of the nav and off the
   dashboard, instead of hanging around because it was hardcoded. */
function visibleRegistries() {
  var has = {};
  visibleTypes().forEach(function (t) {
    var g = t.tooling || 'mill';
    if (g === 'both') { has.mill = true; has.lathe = true; } else { has[g] = true; }
  });
  var out = [];
  if (has.mill) out.push('mill');
  if (has.lathe) out.push('lathe');
  return out;
}

function registryLabel(g) {
  var t = visibleTypes().filter(function (x) { return (x.tooling || 'mill') === g; })[0];
  return t ? t.label : (g === 'lathe' ? 'Lathe' : 'Mill');
}

/* Whatever is on screen has to be something still switched on. */
function currentRegistry() {
  var vis = visibleRegistries();
  if (!vis.length) return null;
  return vis.indexOf(state.machineType) >= 0 ? state.machineType : vis[0];
}

/* ══════════════════════════════════════════════════════════════════════
   Tool assemblies — the holder library
   ══════════════════════════════════════════════════════════════════ */

/* A holder is a stack of frusta ("segs"), listed spindle-end first. A seg with
   the same diameter top and bottom is a cylinder; different ones make a cone.
   That is enough shape to recognise a holder on the rack, and little enough
   to type in by hand. Every length is the projection PAST the face the part
   mounts to, so the numbers add up down the stack. */

var HOLDER_KINDS = [
  { value: 'taper',  label: 'Holder (with taper)' },
  { value: 'ext',    label: 'Extension / reducer' },
  { value: 'collet', label: 'Collet / sleeve' },
  { value: 'arbor',  label: 'Adapter / arbor' }
];

/* Everything above the gauge line — the cone and the retention knob — is the
   same for every holder of a given taper, so it is drawn from this table
   instead of being typed into each part. Nominal, and only ever drawn. */
var TAPER_PRESETS = {
  'CAT40':  { gage: 1.750, cone: 2.6875, small: 0.966, knob: 0.60, knobDia: 0.640 },
  'CAT50':  { gage: 2.750, cone: 4.0000, small: 1.583, knob: 0.80, knobDia: 1.000 },
  'BT30':   { gage: 1.250, cone: 1.8125, small: 0.721, knob: 0.50, knobDia: 0.470 },
  'BT40':   { gage: 1.750, cone: 2.5625, small: 1.003, knob: 0.60, knobDia: 0.590 },
  'HSK63A': { gage: 2.480, cone: 2.0080, small: 2.283, knob: 0,    knobDia: 0 }
};

var TAPER_LIST = ['CAT50', 'CAT40', 'BT30', 'BT40', 'HSK63A'];

/* Shipped so the feature is usable the moment it is opened. Nominal catalogue
   sizes — every one of them is editable, and a shop should correct them
   against what is actually in the crib. */
var DEFAULT_HOLDERS = [
  { id: 'h_c50er32', kind: 'taper', name: 'CAT50 ER32 x 4.00', taper: 'CAT50', nose: 'ER32', gripMin: 0.75,
    segs: [{ len: 0.75, dTop: 3.875, dBot: 3.875 }, { len: 2.50, dTop: 2.500, dBot: 1.650 }, { len: 0.75, dTop: 1.650, dBot: 1.180 }] },
  { id: 'h_c50er32l', kind: 'taper', name: 'CAT50 ER32 x 6.00', taper: 'CAT50', nose: 'ER32', gripMin: 0.75,
    segs: [{ len: 0.75, dTop: 3.875, dBot: 3.875 }, { len: 4.50, dTop: 2.500, dBot: 1.650 }, { len: 0.75, dTop: 1.650, dBot: 1.180 }] },
  { id: 'h_c50er16', kind: 'taper', name: 'CAT50 ER16 x 3.00', taper: 'CAT50', nose: 'ER16', gripMin: 0.50,
    segs: [{ len: 0.75, dTop: 3.875, dBot: 3.875 }, { len: 1.65, dTop: 2.000, dBot: 1.000 }, { len: 0.60, dTop: 1.000, dBot: 0.700 }] },
  { id: 'h_c50er40', kind: 'taper', name: 'CAT50 ER40 x 4.00', taper: 'CAT50', nose: 'ER40', gripMin: 1.00,
    segs: [{ len: 0.75, dTop: 3.875, dBot: 3.875 }, { len: 2.35, dTop: 2.900, dBot: 2.150 }, { len: 0.90, dTop: 2.150, dBot: 1.570 }] },
  { id: 'h_c50sf50', kind: 'taper', name: 'CAT50 shrink fit 0.500 x 4.50', taper: 'CAT50', nose: '0.500 shrink', gripMin: 1.00,
    segs: [{ len: 0.75, dTop: 3.875, dBot: 3.875 }, { len: 2.75, dTop: 2.000, dBot: 1.100 }, { len: 1.00, dTop: 1.100, dBot: 0.790 }] },
  { id: 'h_c50sl75', kind: 'taper', name: 'CAT50 side lock 0.750 x 3.00', taper: 'CAT50', nose: '0.750 Weldon', gripMin: 1.00,
    segs: [{ len: 0.75, dTop: 3.875, dBot: 3.875 }, { len: 2.25, dTop: 1.750, dBot: 1.750 }] },
  { id: 'h_c50shl', kind: 'taper', name: 'CAT50 shell mill arbor 1.00 x 2.50', taper: 'CAT50', nose: '1.000 shell',
    segs: [{ len: 0.75, dTop: 3.875, dBot: 3.875 }, { len: 1.40, dTop: 2.500, dBot: 2.500 }, { len: 0.35, dTop: 1.000, dBot: 1.000 }] },
  { id: 'h_ext32', kind: 'ext', name: 'ER32 extension x 3.00', nose: 'ER32', gripMin: 0.75,
    segs: [{ len: 2.25, dTop: 1.500, dBot: 1.650 }, { len: 0.75, dTop: 1.650, dBot: 1.180 }] },
  { id: 'h_ext16', kind: 'ext', name: 'ER16 extension x 2.50', nose: 'ER16', gripMin: 0.50,
    segs: [{ len: 1.90, dTop: 1.000, dBot: 1.000 }, { len: 0.60, dTop: 1.000, dBot: 0.700 }] }
];

var DEFAULT_SETTINGS = {
  shopName: 'Machine shop',
  machineTypes: null,      // null = the built-in three; Settings replaces it
  subtitle: '',          // optional line next to the shop name; empty = just the name
  showVendor: true,
  signoffLines: false,
  setupDiagrams: false   // off: the setup sheet is rewritten on every job flush
};




/* ══════════════════════════════════════════════════════════════════════
   Small helpers
   ══════════════════════════════════════════════════════════════════ */

function uid() { return 'x' + Math.random().toString(36).slice(2, 9); }

/* Today in the YYYY-MM-DD an <input type="date"> expects, in local time —
   toISOString() would hand back yesterday for anyone west of UTC. */
function today() {
  var d = new Date();
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c];
  });
}

function slug(s) {
  return String(s == null ? '' : s).trim()
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^[-.]+|-+$/g, '')
    .slice(0, 64);
}

/* el('div', {class:'x', style:'…', text:'…', onclick:fn}, child, child…) */
function el(tag, attrs) {
  var node = document.createElement(tag);
  attrs = attrs || {};
  Object.keys(attrs).forEach(function (k) {
    var v = attrs[k];
    if (v === null || v === undefined || v === false) return;
    if (k === 'text') { node.textContent = v; return; }
    if (k === 'class') { node.className = v; return; }
    if (k === 'style') { node.setAttribute('style', v); return; }
    if (k === 'value') { node.value = v; return; }
    if (k === 'checked' || k === 'disabled') { node[k] = !!v; return; }
    if (k.slice(0, 2) === 'on') { node.addEventListener(k.slice(2), v); return; }
    node.setAttribute(k, v);
  });
  for (var i = 2; i < arguments.length; i++) {
    var kid = arguments[i];
    if (kid === null || kid === undefined || kid === false) continue;
    if (Array.isArray(kid)) {
      kid.forEach(function (c) { if (c) node.appendChild(c); });
    } else if (typeof kid === 'string' || typeof kid === 'number') {
      node.appendChild(document.createTextNode(String(kid)));
    } else {
      node.appendChild(kid);
    }
  }
  return node;
}

/* Make a row or card open something on click. Clicks that land on a control
   inside it — Delete, a note field, the photo link — are left alone. */
function clickable(node, fn) {
  node.classList.add('clickable');
  node.addEventListener('click', function (e) {
    if (e.target.closest('button, a, input, select, textarea, label')) return;
    fn();
  });
  return node;
}

/* the four blueprint registration marks */
function corners() {
  return ['tl', 'tr', 'bl', 'br'].map(function (c) { return el('i', { class: 'corner ' + c }); });
}

function frame(styleStr) {
  var box = el('div', { class: 'blueprint', style: styleStr || '' });
  corners().forEach(function (c) { box.appendChild(c); });
  return box;
}

function select(attrs, options, value) {
  var s = el('select', attrs);
  options.forEach(function (o) {
    var opt = typeof o === 'string' ? { value: o, label: o } : o;
    s.appendChild(el('option', { value: opt.value, text: opt.label }));
  });
  s.value = value == null ? '' : value;
  return s;
}

/* ══════════════════════════════════════════════════════════════════════
   IndexedDB — holds the directory handle across launches
   ══════════════════════════════════════════════════════════════════ */

var IMG_MAX_PX = 1400;
var imgCache = {};    // file name -> object URL

/* Shop phones take 4000px photos; a tool crib does not need them. Scaling to
   1400px keeps the folder small enough to sit on a share and to survive in
   localStorage when no folder is connected. */
function fileToJpegDataUrl(file) {
  return new Promise(function (resolve, reject) {
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var scale = Math.min(1, IMG_MAX_PX / Math.max(img.width, img.height));
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('That file is not an image the browser can read.')); };
    img.src = url;
  });
}

function dataUrlToBlob(dataUrl) {
  var bin = atob(dataUrl.split(',')[1]);
  var bytes = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: 'image/jpeg' });
}

var state = {
  view: 'dash',
  machineType: 'mill',   // which tool registry is showing
  jobType: 'mill',       // which jobs list is showing (a machine type value)
  tools: [],
  jobs: [],
  machines: [],
  holders: [],
  settings: Object.assign({}, DEFAULT_SETTINGS),
  search: '',
  pickSearch: '',
  jobId: null,
  dialog: null,
  draft: null,
  draftError: '',
  newMachineName: '',
  newMachineType: 'mill',
  newTypeName: '',
  newTypeTooling: 'mill',
  holderSearch: '',
  hDraft: null,          // the holder being edited — kept apart from `draft`
  hDraftError: '',       // so the tool dialog survives a trip to the library
  pickSearchH: '',
  programError: '',
  newMachineControl: '',
  jobMachine: '',        // the jobs list's machine filter; '' = all
  jobSearch: '',
  toolType: '',          // the tool list's type filter
  jobTab: 'tools',
  limits: {}             // how many rows each long list is showing
};

function set(patch) { Object.assign(state, patch); render(); }

function fieldsFor(mt) { return mt === 'lathe' ? LATHE_FIELDS : MILL_FIELDS; }

/* Object.assign is shallow, so the draft would share its `assembly` object
   with the saved tool — every stack edit would land on the registry whether
   or not you pressed Save. Only that key needs the deep copy; `imageData` is
   a multi-megabyte data URI and there is no reason to duplicate it. */
function cloneTool(t) {
  var c = Object.assign({}, t);
  c._base = toJson(t);
  if (t.assembly) c.assembly = JSON.parse(JSON.stringify(t.assembly));
  return c;
}

function spec(t) {
  var gl = t.gauge ? 'GL ' + t.gauge : '';
  if (t.machine === 'lathe') {
    return [t.type, t.nose ? 'R' + t.nose : '', t.hand, t.material, gl].filter(Boolean).join(' · ');
  }
  var fl = [t.flutes ? t.flutes + 'FL' : '', t.foc ? t.foc + ' LOC' : ''].filter(Boolean).join(' × ');
  var mz = mzOf(t);
  return [t.type, t.dia ? '⌀' + t.dia : '', mz.name ? mzText(mz) : '', fl, t.material, gl].filter(Boolean).join(' · ');
}

/* ══════════════════════════════════════════════════════════════════════
   Mazatrol programs on a job — read with the MACH1 library inlined above
   ══════════════════════════════════════════════════════════════════ */

var MZ_OK = !!(window.MACH1 && window.Maz);
var PROGRAM_EXT = /\.(PBD|PBM)$/i;

/* {name, nom, sfx} the way a program's tool line would say it. */
function mzOf(t) {
  return { name: t.mz || MZ_BY_TYPE[t.type] || '', nom: String(t.dia || '').trim(), sfx: String(t.mzSfx || '').trim() };
}
function mzText(x) { return [x.name, x.nom, x.sfx].filter(Boolean).join(' '); }

/* 0.75 and 0.750 are the same cutter; M16. and M16 the same tap. */
function nomSame(a, b) {
  var x = parseFloat(a), y = parseFloat(b);
  if (isFinite(x) && isFinite(y) && /^[\d.]+$/.test(String(a).trim()) && /^[\d.]+$/.test(String(b).trim())) {
    return Math.abs(x - y) <= 0.0005;
  }
  var n = function (s) { return String(s || '').toUpperCase().replace(/\s+/g, '').replace(/\.$/, ''); };
  return n(a) === n(b);
}

/* pt: a program tool {name, nom, sfx}; t: a registry tool. */
function mzMatch(pt, t) {
  if (t.machine === 'lathe') return false;
  var m = mzOf(t);
  return !!m.name && m.name === pt.name && nomSame(m.nom, pt.nom) && (!m.sfx || m.sfx === pt.sfx);
}

function b64(bytes) {
  var s = '';
  for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function unb64(s) {
  var bin = atob(s), out = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/* What the job keeps about a program: its name, comment and the tools it
   calls for. The tool list is cached so the check needs no parsing. */
function readProgram(name, bytes) {
  if (!MZ_OK) throw new Error('The Mazatrol reader did not load.');
  if (!PROGRAM_EXT.test(name)) throw new Error(name + ' is not a Mazatrol mill program (.PBD or .PBM).');
  var prog = MACH1.open(bytes, name, 'inch');
  var tools = Maz.programTools(prog.p, 'inch').map(function (t) {
    return { name: t.name, nom: t.nomText, sfx: t.sfx || '', units: t.units };
  });
  return { name: name, ctl: prog.p.ctl, comment: prog.comment || '', tools: tools, data: b64(bytes) };
}




var CONTROL_OPTIONS = [{ value: '', label: 'Control: none' }, { value: 'MatrixM', label: 'Mazatrol Matrix' }, { value: 'SmoothM', label: 'Mazatrol Smooth' }];

/* ── setup photos on a job: the fixture, the part, how it is loaded ──── */

function photoKey(job, ph) { return 'job:' + job.id + '/' + ph.file; }



function addJobPhotos(job, files) {
  var list = Array.prototype.slice.call(files || []).filter(function (f) { return /^image\//.test(f.type) || /\.(jpe?g|png|heic|webp)$/i.test(f.name); });
  if (!list.length) return;
  Promise.all(list.map(function (f) {
    return fileToJpegDataUrl(f).then(function (data) {
      var base = f.name.replace(/\.[^.]*$/, '');
      return { file: (slug(base) || 'photo') + '-' + uid().slice(1, 6) + '.jpg', caption: base, data: data };
    }, function () { return null; });
  })).then(function (added) {
    patchJob(job.id, { photos: (job.photos || []).concat(added.filter(Boolean)) });
  });
}


function removeJobPhoto(job, ph) {
  set({ dialog: { kind: 'confirm', title: 'Remove this photo?', body: (ph.caption || ph.file) + ' will be taken off this job.', okLabel: 'Delete photo',
    action: function () {
      patchJob(job.id, { photos: (jobById(job.id).photos || []).filter(function (p) { return p.file !== ph.file; }) });
      set({ dialog: null });
    } } });
}

function photosPanel(job) {
  var photos = job.photos || [];
  var file = el('input', { type: 'file', multiple: 'multiple', accept: 'image/*', style: 'display:none',
    onchange: function (e) { addJobPhotos(job, e.target.files); e.target.value = ''; } });
  var box = frame('padding:var(--space-4)');
  box.addEventListener('dragover', function (e) { e.preventDefault(); box.classList.add('drop-on'); });
  box.addEventListener('dragleave', function () { box.classList.remove('drop-on'); });
  box.addEventListener('drop', function (e) {
    e.preventDefault(); box.classList.remove('drop-on');
    addJobPhotos(job, e.dataTransfer && e.dataTransfer.files);
  });
  if (photos.length) {
    var grid = el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:var(--space-4)' });
    photos.forEach(function (ph, i) {
      var thumb = el('div', { 'data-photo': ph.file, style: 'height:142px;border:1px solid var(--color-divider);background:var(--color-surface);' +
          'display:grid;place-items:center;overflow:hidden;cursor:zoom-in;font-size:11px;color:var(--color-neutral-600)',
        text: ph.data || ph.blob ? '' : 'Photo not available',
        onclick: function () { set({ dialog: { kind: 'jobPhoto', jobId: job.id, index: i } }); } });
      jobPhotoUrl(job, ph).then(function (u) {
        if (!u) return;
        thumb.textContent = '';
        thumb.appendChild(el('img', { src: u, alt: ph.caption || '', style: 'width:100%;height:100%;object-fit:cover' }));
      });
      grid.appendChild(el('div', { style: 'display:grid;gap:4px' }, thumb,
        el('div', { style: 'display:flex;gap:4px;align-items:center' },
          el('input', { class: 'input', 'data-k': 'photo-cap-' + ph.file, value: ph.caption || '', placeholder: 'Caption',
            style: 'min-height:28px;font-size:12px;flex:1;min-width:0',
            oninput: function (e) { ph.caption = e.target.value; markJob(job.id); } }),
          el('button', { class: 'btn btn-ghost', style: 'font-size:12px;padding:0 4px', title: 'Remove photo', text: '×',
            onclick: function () { removeJobPhoto(job, ph); } }))));
    });
    box.appendChild(grid);
  } else {
    box.appendChild(el('p', { class: 'text-muted', style: 'font-size:13px;margin:0;padding:var(--space-3) 0;text-align:center',
      text: 'Drop photos of the setup and the part here: the fixture, the part loaded, pins and clamps, the finished part.' }));
  }
  return el('section', { style: 'margin-bottom:var(--space-8)' },
    el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:var(--space-3);margin-bottom:var(--space-4)' },
      el('h4', { style: 'margin:0', text: 'Setup photos' }),
      el('div', { style: 'display:flex;align-items:center;gap:var(--space-3)' },
        photos.length ? el('span', { class: 'text-muted', style: 'font-size:12px', text: photos.length + ' photo' + (photos.length === 1 ? '' : 's') }) : null,
        el('button', { class: 'btn btn-secondary', text: '+ Add photos', onclick: function () { file.click(); } }), file)),
    box);
}

/* One setup photo full size, with its neighbours a click (or an arrow key) away. */
function jobPhotoDialog() {
  var d = state.dialog;
  var job = jobById(d.jobId);
  var photos = job ? job.photos || [] : [];
  if (!photos.length) return null;
  var i = Math.max(0, Math.min(d.index, photos.length - 1));
  var ph = photos[i];
  var go = function (k) { set({ dialog: { kind: 'jobPhoto', jobId: d.jobId, index: (k + photos.length) % photos.length } }); };
  var img = el('img', { alt: ph.caption || '', style: 'max-width:100%;max-height:68vh;display:block;margin:0 auto;border:1px solid var(--color-divider)' });
  jobPhotoUrl(job, ph).then(function (u) {
    if (u) img.src = u;
    else img.replaceWith(el('p', { class: 'text-muted', style: 'font-size:13px;margin:0', text: 'The photo could not be loaded from the server.' }));
  });
  var dlg = dialogShell('width:min(1100px,100%)', (job.jobno || 'Job') + ' — ' + (ph.caption || ph.file) + '  (' + (i + 1) + ' of ' + photos.length + ')',
    el('div', { class: 'dialog-body' }, img), [
      photos.length > 1 ? el('button', { class: 'btn btn-secondary', text: '← Previous', onclick: function () { go(i - 1); } }) : null,
      photos.length > 1 ? el('button', { class: 'btn btn-secondary', text: 'Next →', onclick: function () { go(i + 1); } }) : null,
      el('button', { class: 'btn btn-secondary', text: 'Close', onclick: closeDialog })
    ]);
  dlg.tabIndex = -1;
  dlg.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') go(i + 1);
    else if (e.key === 'ArrowLeft') go(i - 1);
    else if (e.key === 'Escape') closeDialog();
  });
  setTimeout(function () { if (dlg.isConnected && !document.activeElement.closest('.dialog')) dlg.focus(); }, 0);
  return dlg;
}

function ctlOfName(name) { return /\.PBM$/i.test(name) ? 'SmoothM' : 'MatrixM'; }
function ctlLabel(ctl) { return ctl === 'SmoothM' ? 'Smooth (.PBM)' : ctl === 'MatrixM' ? 'Matrix (.PBD)' : '—'; }
function controlOf(machineName) {
  var m = state.machines.filter(function (x) { return x.name === machineName; })[0];
  return m && m.control || '';
}

function stamp(d) {
  var p = function (n) { return (n < 10 ? '0' : '') + n; };
  d = d || new Date();
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}
function whenText(iso) {
  var d = new Date(iso);
  return isNaN(d) ? '' : d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function downloadBytes(name, bytes) {
  var url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  var a = el('a', { href: url, download: name, style: 'display:none' });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
}

/* The bytes a machine with control `to` reads: the program as it is, or
   converted between Matrix and Smooth. {bytes, name, converted, warnings} */
function programFor(name, bytes, to) {
  var from = ctlOfName(name);
  if (!to || to === from) return { bytes: bytes, name: name, converted: false, warnings: [] };
  var out = Maz.convert(Maz.parse(bytes, name), to);
  return { bytes: Maz.serialize(out), name: out.name, converted: true, warnings: out.warnings || [] };
}

/* The comment in the program's header, as the control's program list shows
   it. Typed into the job page; written into the bytes once typing stops. */
var commentTimers = {};
function setProgramComment(job, pr, text) {
  pr.comment = String(text || '').toUpperCase();
  markJob(job.id);
  render();
  var key = job.id + '/' + pr.name;
  clearTimeout(commentTimers[key]);
  commentTimers[key] = setTimeout(function () {
    programBytes(job, pr).then(function (b) {
      if (!b) return;
      var p = Maz.parse(b, pr.name);
      Maz.setComment(p, pr.comment);
      pr.data = b64(Maz.serialize(p));
      pr.comment = Maz.comment(p);
      markJob(job.id);
      render();
    });
  }, 600);
}

/* Replace a job's program with new bytes, archiving the version it had.
   Used by Receive (the program edited at the control) and by Restore. */
async function replaceProgram(job, target, newName, bytes, reason, extra) {
  var entry = {
    file: target.name.replace(PROGRAM_EXT, '') + ' ' + stamp() + '.' + target.name.split('.').pop().toUpperCase(),
    name: target.name, comment: target.comment || '', tools: target.tools || [],
    archivedAt: new Date().toISOString(), jobRev: job.rev || '', reason: reason
  };
  if (target.data) entry.data = target.data;
  else if (target.blob) entry.blob = target.blob;
  var fresh = readProgram(newName, bytes);
  Object.assign(fresh, extra || {});
  fresh.history = (target.history || []).concat([entry]);
  patchJob(job.id, { programs: (job.programs || []).map(function (p) { return p === target ? fresh : p; }) });
  return fresh;
}

/* ── the dummy machine link ──────────────────────────────────────────────
   Stands in for DNC until there is a real one: each machine's "memory" is a
   list kept in this browser only, never in the shop data. Send puts a
   program there; Receive reads it back (or a file you pick, as if it came
   off the control). */
var DUMMY_KEY = 'machineshop.dummyMachines';
function dummyRead() {
  try { return JSON.parse(localStorage.getItem(DUMMY_KEY) || '{}') || {}; } catch (e) { return {}; }
}
function dummyMemory(machine) { return dummyRead()[machine] || []; }
function dummyPut(machine, item) {
  var all = dummyRead();
  all[machine] = (all[machine] || []).filter(function (x) { return x.name.toUpperCase() !== item.name.toUpperCase(); }).concat([item]);
  try { localStorage.setItem(DUMMY_KEY, JSON.stringify(all)); } catch (e) { /* quota */ }
}

function addProgramFiles(job, files) {
  var list = Array.prototype.slice.call(files || []);
  if (!list.length) return;
  Promise.all(list.map(function (f) {
    return f.arrayBuffer().then(function (buf) {
      try { return readProgram(f.name, new Uint8Array(buf)); }
      catch (e) { return { error: f.name + ': ' + e.message }; }
    });
  })).then(function (read) {
    var progs = (job.programs || []).slice();
    var errors = [];
    read.forEach(function (r) {
      if (r.error) { errors.push(r.error); return; }
      progs = progs.filter(function (p) { return p.name.toUpperCase() !== r.name.toUpperCase(); }).concat([r]);
    });
    state.programError = errors.join(' ');
    patchJob(job.id, { programs: progs });
  });
}

/* Every tool the job's programs call for, against the job's tool list.
   missing: program tools no job tool matches, each with the programs that
   need it and the registry tool that would fill it, if there is one.
   used: job tool ids that some program calls for. */
function programCheck(job) {
  var progs = job.programs || [];
  var jobTools = (job.tools || []).map(function (x) { return toolById(x.toolId); }).filter(Boolean);
  var byKey = {}, order = [];
  progs.forEach(function (pr) {
    (pr.tools || []).forEach(function (pt) {
      var k = pt.name + '|' + pt.nom + '|' + pt.sfx;
      if (!byKey[k]) { byKey[k] = { pt: pt, progs: [] }; order.push(k); }
      byKey[k].progs.push(pr.name.replace(PROGRAM_EXT, '') + ' UNo ' + (pt.units || []).join(','));
    });
  });
  var used = {}, missing = [];
  order.forEach(function (k) {
    var e = byKey[k];
    var hit = jobTools.filter(function (t) { return mzMatch(e.pt, t); });
    hit.forEach(function (t) { used[t.id] = true; });
    if (!hit.length) {
      e.inReg = sortTools(state.tools.filter(function (t) { return mzMatch(e.pt, t); }))[0] || null;
      missing.push(e);
    }
  });
  return { count: order.length, missing: missing, used: used, any: progs.length > 0 };
}


function sortTools(list) {
  var n = function (s) { var m = String(s || '').match(/\d+/); return m ? parseInt(m[0], 10) : 9999; };
  return list.slice().sort(function (a, b) {
    return n(a.tnum) - n(b.tnum) || String(a.tnum).localeCompare(String(b.tnum));
  });
}

/* ══════════════════════════════════════════════════════════════════════
   Tool assemblies — geometry and drawing

   One datum for everything: Z = 0 at the gauge line (the taper flange face),
   positive DOWN toward the tool tip. That is the number a setter transcribes,
   so it is the number the drawing is built on.
   ══════════════════════════════════════════════════════════════════ */

function num(v, dflt) {
  var n = parseFloat(v);
  return isFinite(n) ? n : (dflt === undefined ? 0 : dflt);
}

function fmt3(n) { return (Math.round(n * 1000) / 1000).toFixed(3); }

function holderById(id) {
  // The one being edited wins, so its dialog preview — and the tool dialog
  // underneath it — follow the numbers as they are typed. Cancel reverts.
  if (state.hDraft && state.hDraft.id === id) return state.hDraft;
  return state.holders.filter(function (h) { return h.id === id; })[0] || null;
}

function holderKindLabel(k) {
  var r = HOLDER_KINDS.filter(function (x) { return x.value === k; })[0];
  return r ? r.label : (k || '');
}

/* What the part projects past the face it mounts to. The cone and knob above
   the gauge line are drawn but never counted — they live in the spindle. */
function compLength(c) {
  if (!c) return 0;
  return (c.segs || []).reduce(function (a, g) { return a + num(g.len); }, 0);
}

/* The full drawn profile of one part, top to bottom, in part-local Z where
   0 is its mounting face. A holder's taper comes back with negative Z. */
function compProfile(c) {
  if (!c) return { segs: [], zTop: 0 };
  var out = [], z = 0, zTop = 0;
  var pre = c.kind === 'taper' ? TAPER_PRESETS[c.taper] : null;
  if (pre) {
    zTop = z = -(pre.cone + pre.knob);
    if (pre.knob > 0) {
      out.push({ z0: z, z1: z + pre.knob, dTop: pre.knobDia, dBot: pre.knobDia });
      z += pre.knob;
    }
    out.push({ z0: z, z1: z + pre.cone, dTop: pre.small, dBot: pre.gage });
    z += pre.cone;
  }
  (c.segs || []).forEach(function (g) {
    var len = num(g.len);
    out.push({ z0: z, z1: z + len, dTop: num(g.dTop, num(g.dBot)), dBot: num(g.dBot, num(g.dTop)) });
    z += len;
  });
  return { segs: out, zTop: zTop };
}

function assemblyUsage(holderId) {
  return state.tools.filter(function (t) {
    return ((t.assembly && t.assembly.stack) || []).some(function (e) { return e.ref === holderId; });
  });
}

/* Cutters that are not a plain cylinder: a chamfer cone, a dovetail that
   widens toward the tip, a lollipop ball or a T-slot disc — all of them a
   head at the tip sitting on a neck thinner than the head. One description
   covers the lot; a plain endmill just has no head. */
function cutterKind(tool) {
  var t = String((tool && tool.type) || '').toLowerCase();
  if (t.indexOf('dovetail') >= 0) return 'dovetail';
  if (t.indexOf('lollipop') >= 0 || t.indexOf('undercut') >= 0) return 'lolli';
  if (t.indexOf('t-slot') >= 0 || t.indexOf('keyseat') >= 0 || t.indexOf('woodruff') >= 0) return 'disc';
  if (t.indexOf('chamfer') >= 0 || t.indexOf('countersink') >= 0) return 'chamfer';
  if (t.indexOf('face') >= 0 || t.indexOf('shell') >= 0) return 'face';
  if (t.indexOf('probe') >= 0) return 'probe';
  if (t.indexOf('bull') === 0 || t.indexOf('bull') > 0) return 'bull';
  if (t.indexOf('ball') >= 0) return 'ball';
  if (t.indexOf('drill') >= 0 || t.indexOf('spot') >= 0 || t.indexOf('center') >= 0) return 'drill';
  if (t.indexOf('reamer') >= 0) return 'reamer';
  return 'plain';
}

function cutterSpec(tool, asm, D, S, foc) {
  var kind = cutterKind(tool);
  var c = { kind: kind, D: D, N: D, S: S, headH: 0, neckLen: -1, angle: 0, tipDia: 0 };

  if (kind === 'chamfer') {
    // the cone that does the cutting, from the tip flat out to full ⌀
    c.angle = num(asm.angle, 0) || 90;
    c.tipDia = Math.min(num(asm.tipDia, 0), D);
    var half = Math.tan(Math.max(c.angle, 5) / 2 * Math.PI / 180);
    c.headH = half > 0 ? (D - c.tipDia) / 2 / half : 0;
    c.N = num(asm.neckDia, 0) || D;
    c.neckLen = num(asm.neckLen, -1);
    if (c.neckLen < 0) c.neckLen = Math.max(foc - c.headH, 0);
  } else if (kind === 'dovetail') {
    c.angle = num(asm.angle, 0) || 60;
    c.headH = num(asm.headLen, 0) || D * 0.40;
    c.N = num(asm.neckDia, 0) || D * 0.60;
  } else if (kind === 'disc') {
    c.headH = num(asm.headLen, 0) || D * 0.25;
    c.N = num(asm.neckDia, 0) || D * 0.50;
  } else if (kind === 'lolli') {
    c.headH = D;                        // a full ball on the end of the neck
    c.N = num(asm.neckDia, 0) || D * 0.50;
  } else if (kind === 'face') {
    /* A face mill is a body on an arbor, not a shank: the cutting happens at
       the bottom corner, laid over at the lead angle of the inserts. */
    c.bodyH = num(asm.bodyH, 0) || D * 0.35;
    c.lead = num(asm.lead, 0) || 45;              // 90 = square shoulder
    c.insH = Math.min(num(asm.insH, 0) || D * 0.10, c.bodyH);
    var lead = Math.max(Math.min(c.lead, 90), 5) * Math.PI / 180;
    c.tipDia = Math.max(D - 2 * c.insH / Math.tan(lead), 0);
    c.headH = c.bodyH;
    c.N = num(asm.arborDia, 0) || D * 0.40;       // what it hangs on
  } else if (kind === 'probe') {
    c.styDia = num(asm.styDia, 0) || D * 0.25;
    c.styLen = num(asm.styLen, 0) || D * 1.20;
    c.headH = c.styLen;
    c.N = num(asm.neckDia, 0) || c.styDia * 0.55;
  } else if (kind === 'bull') {
    c.cornerRad = Math.min(num(asm.cornerRad, 0) || D * 0.15, D / 2);
    c.N = num(asm.neckDia, 0) || D;
  } else if (kind === 'drill') {
    var t = String(tool.type || '').toLowerCase();
    c.angle = num(asm.angle, 0) || (t.indexOf('spot') >= 0 ? 90 : 118);
    c.N = num(asm.neckDia, 0) || D;
  } else if (kind === 'reamer') {
    c.angle = num(asm.angle, 0) || 45;            // the lead-in at the nose
    c.N = num(asm.neckDia, 0) || D;
  } else {
    c.N = num(asm.neckDia, 0) || D;
  }

  if (c.neckLen < 0) c.neckLen = num(asm.neckLen, -1);
  return c;
}

/* The one derived object. The dialog, the drawing and both print builders all
   read this, so the geometry is defined in exactly one place. Never throws —
   everything goes through num(). */
function assemblyGeom(tool) {
  var asm = (tool && tool.assembly) || {};
  var entries = asm.stack || [];
  var stickout = num(asm.stickout, 0);
  var toolDia = num(tool && tool.dia, 0);
  var shankDia = num(asm.shankDia, 0) || toolDia;
  var foc = num(tool && tool.foc, 0);
  var warn = [], missing = 0, maxDia = 0, zMin = 0, z = 0;

  var stages = entries.map(function (e, i) {
    var comp = holderById(e.ref);
    var prof = compProfile(comp);
    var len = comp ? compLength(comp) : num(e.len, 1.0);
    if (i === 0) zMin = prof.zTop;
    prof.segs.forEach(function (g) { maxDia = Math.max(maxDia, g.dTop, g.dBot); });
    var st = { u: e.u, ref: e.ref, comp: comp, missing: !comp,
      name: comp ? comp.name : 'Missing holder',
      len: len, z0: z, z1: z + len, prof: prof };
    if (!comp) missing++;
    z += len;
    return st;
  });

  var holderFront = z;
  var last = stages.length ? stages[stages.length - 1] : null;
  maxDia = Math.max(maxDia, toolDia, shankDia);

  var cut = cutterSpec(tool, asm, toolDia, shankDia, foc);
  maxDia = Math.max(maxDia, cut.N);

  var ok = stages.length > 0 && !missing && stickout > 0;
  var gauge = ok ? holderFront + stickout : null;

  if (missing) {
    warn.push(missing + (missing > 1 ? ' components are' : ' component is') +
      ' missing from the holder library — pick a replacement before the numbers mean anything.');
  }
  if (stages.length && stickout <= 0) {
    warn.push('Set the stickout — how far the cutter hangs out of the holder is what makes the gauge length.');
  }
  if (foc > 0 && stickout > 0 && foc > stickout + 0.0005) {
    warn.push('Flute length ' + fmt3(foc) + ' is longer than the ' + fmt3(stickout) +
      ' stickout — the flutes would run back inside the holder.');
  }
  if (cut.headH > 0 && stickout > 0 && cut.headH > stickout + 0.0005) {
    warn.push('The cutting head is ' + fmt3(cut.headH) + ' long but only ' + fmt3(stickout) +
      ' hangs out of the holder.');
  }
  if (cut.kind !== 'plain' && cut.kind !== 'chamfer' && cut.N >= toolDia - 0.0005 && toolDia > 0) {
    warn.push('The neck is not thinner than the head — an undercut tool needs clearance behind the cut.');
  }
  if (toolDia > 0 && stickout > toolDia * 4) {
    warn.push('Stickout is more than 4x the ' + fmt3(toolDia) + ' diameter — check deflection before you trust a heavy cut.');
  }
  if (last && last.comp && num(last.comp.gripMin) > 0 && shankDia > 0 && num(tool && tool.oal) > 0) {
    var grip = num(tool.oal) - stickout;
    if (grip < num(last.comp.gripMin)) {
      warn.push('Only ' + fmt3(Math.max(grip, 0)) + ' of shank in the ' +
        (last.comp.nose || 'holder') + ' — it wants at least ' + fmt3(num(last.comp.gripMin)) + '.');
    }
  }

  return {
    ok: ok, stages: stages, missing: missing, warn: warn,
    stickout: stickout, holderFront: holderFront, gauge: gauge,
    foc: foc, toolDia: toolDia, shankDia: shankDia, cut: cut,
    maxDia: maxDia || 1, zMin: zMin, zMax: holderFront + Math.max(stickout, 0)
  };
}

/* ── the drawing ─────────────────────────────────────────────────────────

   Built as an SVG *string*, not DOM nodes. The print sheets splice raw HTML
   (sheetShell) and buildSetupSheetHtml is synchronous, so a string is the
   only shape that serves both the screen and the printer from one code path
   — the screen just drops it into a div with innerHTML. */

var ASM_PAL = {
  screen: { holder: '#d4d4d7', taper: '#b7b7ba', cutter: '#94bce3', flute: '#597ea3',
            line: '#2b2b2d', dim: '#41607f', faint: '#7a7a7d', warn: '#a8681f' },
  print:  { holder: '#dedee0', taper: '#c9c9cc', cutter: '#c8dcf0', flute: '#41607f',
            line: '#1d1f20', dim: '#41607f', faint: '#5d5d60', warn: '#8a5416' }
};

function segPath(g, Y, X) {
  return 'M' + X(g.dTop, -1) + ' ' + Y(g.z0) +
         'L' + X(g.dTop, 1) + ' ' + Y(g.z0) +
         'L' + X(g.dBot, 1) + ' ' + Y(g.z1) +
         'L' + X(g.dBot, -1) + ' ' + Y(g.z1) + 'Z';
}

/* The cutting end, drawn from the flute start down to the tip. The tip shape
   is what tells a machinist at a glance which tool this is. */
function cutterPath(kind, zTop, zTip, dia, Y, X, c) {
  var r = dia / 2, t = kind;
  var d = 'M' + X(dia, -1) + ' ' + Y(zTop) + 'L' + X(dia, 1) + ' ' + Y(zTop);
  if (t === 'ball') {
    d += 'L' + X(dia, 1) + ' ' + Y(zTip - r) +
         'A' + (r * (X(dia, 1) - X(dia, -1)) / dia) + ' ' + (Y(zTip) - Y(zTip - r)) + ' 0 0 1 ' + X(dia, -1) + ' ' + Y(zTip - r);
  } else if (t === 'drill') {
    var pt = r / Math.tan(Math.max(c && c.angle || 118, 20) / 2 * Math.PI / 180);
    d += 'L' + X(dia, 1) + ' ' + Y(zTip - pt) + 'L' + X(0, 1) + ' ' + Y(zTip) + 'L' + X(dia, -1) + ' ' + Y(zTip - pt);
  } else if (t === 'reamer') {
    var ld = r * 0.35;
    d += 'L' + X(dia, 1) + ' ' + Y(zTip - ld) + 'L' + X(dia * 0.82, 1) + ' ' + Y(zTip) +
         'L' + X(dia * 0.82, -1) + ' ' + Y(zTip) + 'L' + X(dia, -1) + ' ' + Y(zTip - ld);
  } else if (t === 'bull') {
    var cr = Math.min((c && c.cornerRad) || r * 0.3, r);
    d += 'L' + X(dia, 1) + ' ' + Y(zTip - cr) + 'L' + X(dia - cr * 2, 1) + ' ' + Y(zTip) +
         'L' + X(dia - cr * 2, -1) + ' ' + Y(zTip) + 'L' + X(dia, -1) + ' ' + Y(zTip - cr);
  } else {
    d += 'L' + X(dia, 1) + ' ' + Y(zTip) + 'L' + X(dia, -1) + ' ' + Y(zTip);
  }
  return d + 'Z';
}

function assemblySvg(tool, opts) {
  opts = opts || {};
  var w = opts.w || 340, h = opts.h || 430;
  var labels = opts.labels !== false;
  var dias = opts.dias === undefined ? labels : !!opts.dias;
  var p = ASM_PAL[opts.theme === 'print' ? 'print' : 'screen'];
  var g = assemblyGeom(tool);
  if (!g.stages.length) return '';

  var padT = labels ? 16 : 6, padB = labels ? 16 : 6;
  var padL = labels ? Math.max(38, Math.round(w * 0.15)) : 4;
  var padR = labels ? Math.max(56, Math.round(w * 0.24)) : 4;
  var zMin = Math.min(g.zMin, 0), zMax = g.zMax;
  var totalL = Math.max(zMax - zMin, 0.1);
  var s = Math.min((h - padT - padB) / totalL, (w - padL - padR) / Math.max(g.maxDia, 0.4));
  var cx = padL + (w - padL - padR) / 2;

  /* The left margin is a single column of callouts, so they are collected and
     placed at the end: the gauge line wins, then the interface Z's, then the
     diameters, and anything that would sit on top of one already placed is
     dropped rather than overprinted. */
  var leftLabels = [];
  function leftTxt(prio, y, str) { leftLabels.push({ p: prio, y: y, s: str }); }
  function flushLeft() {
    var used = [];
    leftLabels.sort(function (a, b) { return a.p - b.p || a.y - b.y; }).forEach(function (l) {
      for (var i = 0; i < used.length; i++) { if (Math.abs(used[i] - l.y) < 9) return; }
      used.push(l.y);
      txt(4, l.y, l.s, 'start', l.p === 0 ? 8 : 8.5, l.p === 0 ? p.dim : p.faint);
    });
  }

  /* Diameters sit on the part they measure, centred on the axis and on a light
     plate so they stay readable over the steel and over the centreline. */
  var midLabels = [];
  function midTxt(y, str) { midLabels.push({ y: y, s: str }); }
  function flushMid() {
    var used = [];
    midLabels.sort(function (a, b) { return a.y - b.y; }).forEach(function (l) {
      for (var i = 0; i < used.length; i++) { if (Math.abs(used[i] - l.y) < 11) return; }
      used.push(l.y);
      var wpx = l.s.length * 4.7 + 7;
      push('<rect x="' + (cx - wpx / 2) + '" y="' + (l.y - 8) + '" width="' + wpx +
        '" height="10.5" fill="#ffffff" opacity="0.82"/>');
      txt(cx, l.y, l.s, 'middle', 8.5, p.line);
    });
  }
  function Y(z) { return Math.round((padT + (z - zMin) * s) * 10) / 10; }
  function X(dia, side) { return Math.round((cx + side * dia / 2 * s) * 10) / 10; }

  var o = [];
  function push(str) { o.push(str); }
  function txt(x, y, str, anchor, size, fill) {
    push('<text x="' + x + '" y="' + y + '" text-anchor="' + (anchor || 'start') +
      '" font-family="ui-sans-serif,system-ui,sans-serif" font-size="' + (size || 9) +
      '" fill="' + (fill || p.faint) + '">' + esc(str) + '</text>');
  }
  function arrow(x, y, dir) {   // dir 1 = pointing down
    return '<path d="M' + x + ' ' + y + 'L' + (x - 3) + ' ' + (y - 5 * dir) +
      'L' + (x + 3) + ' ' + (y - 5 * dir) + 'Z" fill="' + p.dim + '"/>';
  }

  /* centreline — the dash pattern is the standard C-L, and it is the single
     cheapest thing that makes this read as a tool print rather than a shape */
  push('<line x1="' + cx + '" y1="' + (padT - 4) + '" x2="' + cx + '" y2="' + (h - padB + 4) +
    '" stroke="' + p.line + '" stroke-width="0.7" opacity="0.4" stroke-dasharray="9 3 2 3"/>');

  /* the holder stack */
  g.stages.forEach(function (st) {
    var fill = st.comp && st.comp.kind === 'taper' ? p.taper : p.holder;
    if (st.missing) {
      var hw = Math.max(g.maxDia, 0.4) / 3 * s;
      push('<rect x="' + (cx - hw) + '" y="' + Y(st.z0) + '" width="' + (hw * 2) +
        '" height="' + (Y(st.z1) - Y(st.z0)) + '" fill="none" stroke="' + p.warn +
        '" stroke-width="1" stroke-dasharray="4 3"/>');
      return;
    }
    st.prof.segs.forEach(function (seg) {
      push('<path d="' + segPath({ z0: seg.z0 + st.z0, z1: seg.z1 + st.z0, dTop: seg.dTop, dBot: seg.dBot }, Y, X) +
        '" fill="' + fill + '" stroke="' + p.line + '" stroke-width="0.9" stroke-linejoin="round"/>');
    });
    /* the face this stage hands off at, and its Z from the gauge line */
    if (labels) {
      push('<line x1="' + Math.max(padL - 46, 1) + '" y1="' + Y(st.z1) + '" x2="' + X(g.maxDia, -1) +
        '" y2="' + Y(st.z1) + '" stroke="' + p.faint + '" stroke-width="0.5" opacity="0.55"/>');
      leftTxt(1, Y(st.z1) - 2, 'Z ' + fmt3(st.z1));
    }
    /* one label per section — the taper above the gauge line is standard for
       its designation, so it is drawn but not dimensioned */
    if (dias) {
      st.prof.segs.forEach(function (seg) {
        var z0 = seg.z0 + st.z0, z1 = seg.z1 + st.z0;
        if (z1 <= 0.0005 || Y(z1) - Y(z0) <= 12) return;
        var tapered = Math.abs(seg.dTop - seg.dBot) > 0.0005;
        var lbl = tapered ? '⌀' + fmt3(seg.dTop) + '→' + fmt3(seg.dBot) : '⌀' + fmt3(seg.dTop);
        if (Math.max(seg.dTop, seg.dBot) > 0) midTxt((Y(z0) + Y(z1)) / 2 + 3, lbl);
      });
    }
  });

  /* the cutter: shank, flutes, tip — plus the hidden length up inside the
     holder in the usual dashed hidden-line convention */
  if (g.stickout > 0 && g.toolDia > 0) {
    var c = g.cut;
    var tip = g.holderFront + g.stickout;
    var buried = g.foc > g.stickout + 0.0005;
    var edge = buried ? p.warn : p.line;
    var hid0 = g.holderFront - Math.min(0.9, g.holderFront);
    push('<path d="' + segPath({ z0: hid0, z1: g.holderFront, dTop: g.shankDia, dBot: g.shankDia }, Y, X) +
      '" fill="none" stroke="' + p.line + '" stroke-width="0.7" stroke-dasharray="3 2" opacity="0.55"/>');

    var solid = function (z0, z1, dTop, dBot, dia) {
      if (z1 - z0 <= 0.0005) return;
      push('<path d="' + segPath({ z0: z0, z1: z1, dTop: dTop, dBot: dBot }, Y, X) +
        '" fill="' + p.cutter + '" stroke="' + edge + '" stroke-width="0.9"/>');
      if (dias && dia > 0 && Y(z1) - Y(z0) > 12) midTxt((Y(z0) + Y(z1)) / 2 + 3, '⌀' + fmt3(dia));
    };
    /* the hatch is cosmetic, but it is what says "this end cuts" */
    var hatch = function (z0, z1, dia) {
      var n = Math.max(2, Math.min(9, Math.round((Y(z1) - Y(z0)) / 9)));
      for (var i = 1; i <= n; i++) {
        var ya = Y(z0) + (Y(z1) - Y(z0)) * (i / (n + 1));
        push('<line x1="' + X(dia, -1) + '" y1="' + ya + '" x2="' + X(dia, 1) + '" y2="' + (ya - 4) +
          '" stroke="' + (buried ? p.warn : p.flute) + '" stroke-width="0.6" opacity="0.7"/>');
      }
    };

    if (c.headH > 0) {
      /* a head at the tip on a neck thinner than it — dovetail, lollipop and
         T-slot, and the chamfer cone, which is the same idea the other way up */
      var headTop = Math.max(tip - c.headH, g.holderFront);
      var neckTop = c.neckLen >= 0 ? Math.max(headTop - c.neckLen, g.holderFront) : g.holderFront;
      solid(g.holderFront, neckTop, g.shankDia, g.shankDia, g.shankDia);
      solid(neckTop, headTop, c.N, c.N, c.N);
      if (c.kind === 'lolli') {
        var cyz = tip - c.D / 2;
        push('<ellipse cx="' + cx + '" cy="' + Y(cyz) + '" rx="' + (X(c.D, 1) - cx) + '" ry="' +
          (Y(tip) - Y(cyz)) + '" fill="' + p.cutter + '" stroke="' + edge + '" stroke-width="0.9"/>');
        if (dias) midTxt(Y(cyz) + 3, '⌀' + fmt3(c.D));
      } else if (c.kind === 'chamfer') {
        solid(headTop, tip, c.D, Math.min(c.tipDia, c.D), 0);
        if (dias && Y(tip) - Y(headTop) > 12) midTxt((Y(headTop) + Y(tip)) / 2 + 3, '⌀' + fmt3(c.D) + '  ' + fmt3(c.angle) + '°');
        hatch(headTop, tip, c.D * 0.7);
      } else if (c.kind === 'dovetail') {
        solid(headTop, tip, c.N, c.D, 0);
        if (dias && Y(tip) - Y(headTop) > 12) midTxt((Y(headTop) + Y(tip)) / 2 + 3, '⌀' + fmt3(c.D) + '  ' + fmt3(c.angle) + '°');
        hatch(headTop, tip, c.D * 0.8);
      } else if (c.kind === 'face') {
        /* body, then the corner laid over at the insert's lead angle */
        var cornerTop = tip - c.insH;
        solid(headTop, cornerTop, c.D, c.D, c.D);
        solid(cornerTop, tip, c.D, c.tipDia, 0);
        if (dias && Y(tip) - Y(cornerTop) > 12) midTxt((Y(cornerTop) + Y(tip)) / 2 + 3, fmt3(c.lead) + '°');
        hatch(cornerTop, tip, c.D * 0.9);
      } else if (c.kind === 'probe') {
        var ballZ = tip - c.styDia / 2;
        solid(headTop, ballZ, c.styDia, c.styDia, c.styDia);
        push('<ellipse cx="' + cx + '" cy="' + Y(ballZ) + '" rx="' + (X(c.styDia, 1) - cx) + '" ry="' +
          (Y(tip) - Y(ballZ)) + '" fill="' + p.cutter + '" stroke="' + edge + '" stroke-width="0.9"/>');
      } else {
        solid(headTop, tip, c.D, c.D, c.D);
        hatch(headTop, tip, c.D);
      }
    } else {
      var fl0 = g.foc > 0 ? Math.max(tip - g.foc, g.holderFront - 0.001) : tip;
      solid(g.holderFront, fl0, g.shankDia, g.shankDia,
        Math.abs(g.shankDia - g.toolDia) > 0.0005 ? g.shankDia : 0);
      push('<path d="' + cutterPath(c.kind, fl0, tip, g.toolDia, Y, X, c) +
        '" fill="' + p.cutter + '" stroke="' + edge + '" stroke-width="' + (buried ? 1.3 : 0.9) + '"/>');
      if (dias && Y(tip) - Y(fl0) > 12) midTxt((Y(fl0) + Y(tip)) / 2 + 3, '⌀' + fmt3(g.toolDia));
      hatch(fl0, tip, g.toolDia);
    }
  }

  /* the gauge line itself — the datum every number here is measured from.
     A thumbnail is a silhouette, so it does without. */
  if (labels) {
    push('<line x1="' + Math.max(padL - 50, 1) + '" y1="' + Y(0) + '" x2="' + Math.min(w - padR + 10, w - 1) + '" y2="' + Y(0) +
      '" stroke="' + p.dim + '" stroke-width="1" stroke-dasharray="6 3"/>');
    leftTxt(0, Y(0) - 3, 'GAUGE LINE');
  }
  flushLeft();
  flushMid();

  /* dimensions, right margin — three at most, or a 340px column turns to mud */
  if (labels && g.ok) {
    var xg = w - padR + 44, xs = w - padR + 10;
    push('<line x1="' + xs + '" y1="' + Y(g.holderFront) + '" x2="' + xs + '" y2="' + Y(g.gauge) +
      '" stroke="' + p.dim + '" stroke-width="0.9"/>');
    push(arrow(xs, Y(g.holderFront), -1) + arrow(xs, Y(g.gauge), 1));
    txt(xs + 4, (Y(g.holderFront) + Y(g.gauge)) / 2 + 3, fmt3(g.stickout), 'start', 8.5, p.dim);
    push('<line x1="' + xg + '" y1="' + Y(0) + '" x2="' + xg + '" y2="' + Y(g.gauge) +
      '" stroke="' + p.dim + '" stroke-width="0.9"/>');
    push(arrow(xg, Y(0), -1) + arrow(xg, Y(g.gauge), 1));
    txt(w - 2, Y(0) - 5, 'GL ' + fmt3(g.gauge), 'end', 9, p.dim);
  }
  if (labels && g.toolDia > 0) {
    txt(cx, Y(g.zMax) + 12, '⌀' + fmt3(g.toolDia) + (g.foc > 0 ? '  LOC ' + fmt3(g.foc) : ''), 'middle', 8.5, p.faint);
  }

  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h +
    '" viewBox="0 0 ' + w + ' ' + h + '" style="max-width:100%;height:auto" role="img">' + o.join('') + '</svg>';
}

/* The screen path parses the same string. innerHTML in an HTML document gives
   <svg> children the SVG namespace on its own, so there is no second
   createElementNS code path to drift out of step with the printed one. */
function assemblyDrawing(tool, opts) {
  var host = el('div', { style: 'line-height:0' });
  var markup = assemblySvg(tool, opts);
  if (!markup) return el('div', { class: 'text-muted', style: 'font-size:12px;padding:var(--space-6) 0;text-align:center',
    text: 'Nothing stacked yet — start with the taper.' });
  host.innerHTML = markup;
  return host;
}

function jobById(id) { return state.jobs.filter(function (j) { return j.id === id; })[0] || null; }

/* A job belongs to the mill or lathe side according to the machine it runs
   on. Jobs with no machine yet sit with the mills, same as a new job's
   default tool picker. */
function machineTypeOf(job) {
  var m = state.machines.filter(function (x) { return x.name === job.machine; })[0];
  if (m && m.type && typeByValue(m.type)) return m.type;
  return m && m.type ? m.type : defaultType();   // unknown type keeps its own list
}

function jobsOfType(mt) {
  return state.jobs.filter(function (j) { return machineTypeOf(j) === mt; });
}

function patchJob(id, patch) {
  var j = jobById(id);
  if (!j) return;
  Object.assign(j, patch);
  markJob(id);
  render();
}

function openJob(id) {
  state.limits = {};
  set({ view: 'job', jobId: id, jobTab: 'tools', dialog: null, pickSearch: '' });
  window.scrollTo(0, 0);
}

function closeDialog() {
  state.hDraft = null;
  state.hDraftError = '';
  set({ dialog: conflict ? { kind: 'conflict' } : null, draft: null, draftError: '' });
}

/* ══════════════════════════════════════════════════════════════════════
   Setup sheet — the same HTML is printed and written to the job folder
   ══════════════════════════════════════════════════════════════════ */

/* One compact stylesheet behind all three printouts: the job setup sheet,
   a single tool card, and the whole registry. Tight enough that a typical
   setup lands on one page. */
function printCss() {
  return '@page{margin:10mm}' +
    'body{font-family:Barlow,system-ui,sans-serif;color:#1d1f20;font-size:9.5pt;line-height:1.3;margin:0}' +
    'h1{font-family:"Barlow Condensed","Arial Narrow",sans-serif;font-size:17pt;margin:0;line-height:1.05}' +
    '.kick{font-size:7.5pt;letter-spacing:.1em;text-transform:uppercase;color:#5d5d60}' +
    '.hd{display:flex;justify-content:space-between;align-items:baseline;gap:12px;' +
      'border-bottom:1.2px solid #1d1f20;padding-bottom:4px;margin-bottom:7px}' +
    '.meta{display:flex;flex-wrap:wrap;gap:4px 18px;margin-bottom:8px;font-size:9pt}' +
    '.meta span{color:#5d5d60;text-transform:uppercase;font-size:7.5pt;letter-spacing:.08em;margin-right:4px}' +
    '.meta b{font-weight:600}' +
    'table{width:100%;border-collapse:collapse;font-size:9pt}' +
    'th{text-align:left;font-size:7.5pt;letter-spacing:.06em;text-transform:uppercase;color:#5d5d60;' +
      'border-bottom:1px solid #1d1f20;padding:2px 4px}' +
    'td{padding:3px 4px;border-bottom:1px solid #d4d4d7;vertical-align:top}' +
    'tr{break-inside:avoid}' +
    '.n{font-family:"Barlow Condensed","Arial Narrow",sans-serif;font-size:11pt;white-space:nowrap}' +
    '.sub{color:#5d5d60;font-size:8pt}' +
    '.notes{margin-top:8px;border:1px solid #b7b7ba;padding:5px 7px}' +
    '.notes h3{font-family:"Barlow Condensed","Arial Narrow",sans-serif;margin:0 0 2px;font-size:9pt;' +
      'letter-spacing:.06em;text-transform:uppercase}' +
    '.notes p{margin:0;white-space:pre-wrap}' +
    '.sign{margin-top:12px;display:grid;gap:10px;font-size:9pt}' +
    'thead{display:table-header-group}' +
    'svg{display:block}' +
    '.asm{float:right;margin:0 0 6px 10px;border:1px solid #d4d4d7;padding:4px;break-inside:avoid}' +
    '.asm text{font-family:"Barlow Condensed","Arial Narrow",sans-serif}' +
    'td.asmcell{width:70px;padding:2px}' +
    '.photos{margin-top:8px}' +
    '.photos h3{font-family:"Barlow Condensed","Arial Narrow",sans-serif;margin:0 0 4px;font-size:9pt;letter-spacing:.06em;text-transform:uppercase}' +
    '.pgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}' +
    '.pgrid figure{margin:0;break-inside:avoid}' +
    '.pgrid img{width:100%;height:150px;object-fit:cover;border:1px solid #d4d4d7;display:block}' +
    '.pgrid figcaption{font-size:8pt;color:#5d5d60}';
}

function sheetShell(title, kicker, heading, body) {
  return '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(title) + '</title>' +
    '<style>' + printCss() + '</style></head><body>' +
    '<div class="hd"><div><div class="kick">' + esc(kicker) + '</div><h1>' + esc(heading) + '</h1></div>' +
    '<div class="kick">Printed ' + new Date().toLocaleDateString() + '</div></div>' +
    body + '</body></html>';
}

function shopName() { return state.settings.shopName || 'Machine shop'; }

/* ── the job setup sheet ─────────────────────────────────────────────── */

/* photoSrc: file → what an <img> in the sheet loads. The copy written into
   the job folder points at photos/ beside it; a printout gets data URIs. */
function buildSetupSheetHtml(job, photoSrc) {
  var diagrams = !!state.settings.setupDiagrams;
  var shots = (job.photos || []).map(function (ph) {
    var src = photoSrc ? photoSrc[ph.file] : 'photos/' + encodeURIComponent(ph.file);
    return src ? '<figure><img src="' + esc(src) + '" alt=""><figcaption>' + esc(ph.caption || '') + '</figcaption></figure>' : '';
  }).join('');
  var rows = (job.tools || []).map(function (x) {
    var t = state.tools.filter(function (y) { return y.id === x.toolId; })[0];
    if (!t) return '';
    var pic = diagrams ? '<td class="asmcell">' + (t.machine !== 'lathe'
      ? assemblySvg(t, { w: 64, h: 104, labels: false, theme: 'print' }) : '') + '</td>' : '';
    return '<tr>' + pic + '<td class="n">' + esc(t.tnum) + '</td><td>' + esc(t.desc) +
      (t.notes ? '<div class="sub">' + esc(t.notes) + '</div>' : '') +
      '</td><td>' + esc(spec(t)) +
      '</td><td>' + esc(t.machine === 'lathe' ? t.shank : t.holder) + '</td><td>' + esc(x.note) + '</td></tr>';
  }).join('');
  var hasProgs = (job.programs || []).length > 0;
  var signoff = state.settings.signoffLines
    ? '<div class="sign"><div>Set up by ______________________  Date __________</div>' +
      '<div>First article OK ______________________  Date __________</div></div>'
    : '';
  var body =
    '<div class="meta"><div><span>Rev</span><b>' + esc(job.rev || '—') + '</b></div>' +
    '<div><span>Machine</span><b>' + esc(job.machine || '—') + '</b></div>' +
    '<div><span>Last run</span><b>' + esc(job.lastRun || '—') + '</b></div>' +
    '<div><span>Tools</span><b>' + (job.tools || []).length + '</b></div>' +
    (hasProgs ? '<div><span>Programs</span><b>' + esc((job.programs || []).map(function (p) {
      return p.name + (p.comment ? ' — ' + p.comment : '');
    }).join(', ')) + '</b></div>' : '') +
    '</div>' +
    '<table><thead><tr>' + (diagrams ? '<th></th>' : '') +
    '<th>Stn</th><th>Description</th><th>Spec</th><th>Holder</th><th>Setup note</th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="' + (diagrams ? 6 : 5) + '">No tools assigned.</td></tr>') + '</tbody></table>' +
    (job.notes ? '<div class="notes"><h3>Setup notes</h3><p>' + esc(job.notes) + '</p></div>' : '') +
    (shots ? '<div class="photos"><h3>Setup photos</h3><div class="pgrid">' + shots + '</div></div>' : '') +
    signoff;
  return sheetShell('Setup sheet ' + job.jobno, shopName() + ' — setup sheet', job.jobno || 'Untitled job', body);
}

/* ── one tool, with its photo ────────────────────────────────────────── */


async function buildToolSheetHtml(tool) {
  var fields = fieldsFor(tool.machine).filter(function (f) { return f.k !== 'notes' && f.k !== 'desc' && f.k !== 'tnum'; });
  var meta = fields.map(function (f) {
    return tool[f.k] ? '<div><span>' + esc(f.label) + '</span><b>' + esc(tool[f.k]) + '</b></div>' : '';
  }).join('');
  var jobs = usage(tool.id);
  var used = jobs.length
    ? '<div class="notes"><h3>Used in</h3><p>' + esc(jobs.map(function (j) { return j.jobno || '(untitled)'; }).join(', ')) + '</p></div>'
    : '';
  var photo = await imageDataUrlFor(tool);
  var img = photo
    ? '<img src="' + photo + '" style="max-width:88mm;max-height:80mm;border:1px solid #b7b7ba;margin-top:8px">'
    : '';
  var asmSvg = tool.machine !== 'lathe' ? assemblySvg(tool, { w: 190, h: 270, theme: 'print' }) : '';
  var asmGeom = asmSvg ? assemblyGeom(tool) : null;
  var asmTable = asmGeom && asmGeom.stages.length
    ? '<table style="margin-top:8px"><thead><tr><th>Assembly</th><th>Projection</th><th>Z from gauge line</th></tr></thead><tbody>' +
      asmGeom.stages.map(function (st) {
        return '<tr><td>' + esc(st.name) + '</td><td>' + fmt3(st.len) + '</td><td>' + fmt3(st.z1) + '</td></tr>';
      }).join('') +
      (asmGeom.ok ? '<tr><td>Cutter (stickout)</td><td>' + fmt3(asmGeom.stickout) + '</td><td>' + fmt3(asmGeom.gauge) + '</td></tr>' : '') +
      '</tbody></table>'
    : '';
  var body =
    (asmSvg ? '<div class="asm">' + asmSvg + '</div>' : '') +
    '<div class="meta">' + (meta || '<div><span>No details recorded</span></div>') + '</div>' + asmTable +
    (tool.notes ? '<div class="notes"><h3>Tool notes</h3><p>' + esc(tool.notes) + '</p></div>' : '') +
    used + img;
  return sheetShell('Tool ' + tool.tnum, shopName() + ' — ' + tool.machine + ' tool', tool.tnum + '  ' + (tool.desc || ''), body);
}

/* ── the whole registry ──────────────────────────────────────────────── */

function buildLibrarySheetHtml(mt, list) {
  var lathe = mt === 'lathe';
  var rows = list.map(function (t) {
    return '<tr><td class="n">' + esc(t.tnum) + '</td>' +
      '<td>' + esc(t.desc || '') + (t.notes ? '<div class="sub">' + esc(t.notes) + '</div>' : '') + '</td>' +
      '<td>' + esc(t.type || '') + '</td>' +
      '<td>' + esc(lathe ? [t.nose ? 'R' + t.nose : '', t.hand].filter(Boolean).join(' ') : [t.dia ? '⌀' + t.dia : '', [t.flutes ? t.flutes + 'FL' : '', t.foc ? t.foc + ' LOC' : ''].filter(Boolean).join(' × ')].filter(Boolean).join(' ')) + '</td>' +
      '<td>' + esc(t.material || '') + '</td>' +
      '<td>' + esc((lathe ? t.shank : t.holder) || '') + '</td>' +
      '<td>' + esc(t.gauge || '') + '</td>' +
      '<td>' + esc([t.vendor, t.partno].filter(Boolean).join(' · ')) + '</td></tr>';
  }).join('');
  var body =
    '<div class="meta"><div><span>Tools</span><b>' + list.length + '</b></div></div>' +
    '<table><thead><tr><th>T#</th><th>Description</th><th>Type</th><th>' + (lathe ? 'Nose / hand' : 'Dia / flutes') +
    '</th><th>' + (lathe ? 'Insert grade' : 'Material') + '</th><th>' + (lathe ? 'Shank' : 'Holder') +
    '</th><th>Gauge</th><th>Vendor · part #</th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="8">No tools in this registry.</td></tr>') + '</tbody></table>';
  return sheetShell(typeLabel(mt) + ' tool registry', shopName() + ' — tool registry', typeLabel(mt) + ' tools', body);
}

/* ── printing ────────────────────────────────────────────────────────── */

/* Opened on the click itself so the popup blocker lets it through; the
   contents can then be filled in asynchronously. */
function openPrintWindow() {
  var w = window.open('', '_blank', 'width=900,height=1100');
  if (w) {
    w.document.write('<!doctype html><meta charset="utf-8"><title>Printing…</title>' +
      '<p style="font:14px system-ui;padding:24px;color:#5d5d60">Preparing…</p>');
  }
  return w;
}

function finishPrint(w, html) {
  if (!w) return;
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(function () { w.print(); }, 300);
}

function printSheetFor(job) {
  var w = openPrintWindow();
  var photos = job.photos || [];
  Promise.all(photos.map(function (ph) { return jobPhotoDataUrl(job, ph); })).then(function (srcs) {
    var map = {};
    photos.forEach(function (ph, i) { map[ph.file] = srcs[i]; });
    finishPrint(w, buildSetupSheetHtml(job, map));
  });
}

function printToolCard(tool) {
  var w = openPrintWindow();
  buildToolSheetHtml(tool).then(function (html) { finishPrint(w, html); });
}

function printLibrary(mt, list) { finishPrint(openPrintWindow(), buildLibrarySheetHtml(mt, list)); }

function buildHolderSheetHtml(list) {
  var rows = list.map(function (h) {
    return '<tr><td>' + esc(h.name) + (h.notes ? '<div class="sub">' + esc(h.notes) + '</div>' : '') +
      '</td><td>' + esc(holderKindLabel(h.kind)) + '</td><td>' + esc(h.taper || '') +
      '</td><td>' + esc(h.nose || '') + '</td><td>' + fmt3(compLength(h)) +
      '</td><td>' + esc([h.vendor, h.partno].filter(Boolean).join(' · ')) +
      '</td><td>' + assemblyUsage(h.id).length + '</td></tr>';
  }).join('');
  var body =
    '<div class="meta"><div><span>Holders</span><b>' + list.length + '</b></div></div>' +
    '<table><thead><tr><th>Name</th><th>Kind</th><th>Taper</th><th>Accepts</th><th>Projection</th>' +
    '<th>Vendor · part #</th><th>Tools</th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="7">Nothing in the library.</td></tr>') + '</tbody></table>';
  return sheetShell('Holder library', shopName() + ' — holder library', 'Holders', body);
}

function printHolders(list) { finishPrint(openPrintWindow(), buildHolderSheetHtml(list)); }

/* ══════════════════════════════════════════════════════════════════════
   Views
   ══════════════════════════════════════════════════════════════════ */






/* ── dashboard ───────────────────────────────────────────────────────── */



function confirmDeleteJob(j) {
  set({ dialog: {
    kind: 'confirm',
    title: 'Delete ' + (j.jobno || 'this job') + '?',
    body: 'The setup, its tool list, programs and photos are removed for everyone. Tools stay in the registry.',
    okLabel: 'Delete job',
    action: function () {
      state.jobs = state.jobs.filter(function (x) { return x.id !== j.id; });
      scheduleFlush();
      set({ dialog: null, jobId: state.jobId === j.id ? null : state.jobId, view: state.jobId === j.id ? 'jobs' : state.view });
    }
  } });
}

/* A job belongs to one machine for good — the same part on another machine
   is another job. So the machine is picked here, before the job exists, and
   the job page never offers to change it. Started from a jobs list, the
   choice is that list's kind of machine (and its machine filter, if set). */
function newJob(mt) {
  var want = mt || state.jobType || defaultType();
  var list = state.machines.filter(function (m) { return m.type === want; });
  if (!list.length) list = state.machines.slice();
  var pre = state.view === 'jobs' && state.jobMachine && list.some(function (m) { return m.name === state.jobMachine; })
    ? state.jobMachine : (list[0] || {}).name || '';
  set({ dialog: { kind: 'newJob', type: want, machine: pre, jobno: '', err: '' } });
}

function newJobDialog() {
  var d = state.dialog;
  var list = state.machines.filter(function (m) { return m.type === d.type; });
  if (!list.length) list = state.machines.slice();
  var create = function () {
    if (!d.machine) return set({ dialog: Object.assign({}, d, { err: 'Pick the machine this job runs on.' }) });
    var id = uid();
    state.jobs.push({ id: id, created: new Date().toISOString(), jobno: String(d.jobno || '').trim(), rev: '', machine: d.machine,
      lastRun: '', notes: '', tools: [] });
    markJob(id);
    var m = state.machines.filter(function (x) { return x.name === d.machine; })[0];
    set({ dialog: null, view: 'job', jobId: id, jobTab: 'tools', jobType: (m && m.type) || d.type, pickSearch: '' });
  };
  var body = el('div', { class: 'dialog-body', style: 'display:grid;gap:var(--space-4)' },
    el('div', { class: 'field' },
      el('label', { text: 'Machine' }),
      select({ class: 'input', 'data-k': 'newjob-machine', onchange: function (e) { d.machine = e.target.value; d.err = ''; render(); } },
        [{ value: '', label: '— pick a machine —' }].concat(list.map(function (m) {
          return { value: m.name, label: m.name + (m.control ? ' — ' + ctlLabel(m.control) : '') };
        })), d.machine)),
    el('div', { class: 'field' },
      el('label', { text: 'Job / work order #' }),
      el('input', { class: 'input', 'data-k': 'newjob-jobno', placeholder: 'WO-1042', value: d.jobno,
        oninput: function (e) { d.jobno = e.target.value; },
        onkeydown: function (e) { if (e.key === 'Enter') create(); } })),
    el('p', { class: 'text-muted', style: 'margin:0;font-size:12px',
      text: 'A job belongs to one machine and stays on it. The same part on another machine is a separate job.' }),
    d.err ? el('p', { style: 'margin:0;color:#b3261e;font-size:13px', text: d.err }) : null);
  return dialogShell('width:min(460px,100%)', 'New ' + typeLabel(d.type).toLowerCase() + ' job', body, [
    el('button', { class: 'btn btn-secondary', text: 'Cancel', onclick: closeDialog }),
    el('button', { class: 'btn btn-primary', text: 'Create job', onclick: create })
  ]);
}


/* Jobs point at a machine by name, so a rename has to travel to every setup
   using it — otherwise the job would lose its machine and fall back to the
   mill list. */
function renameMachine(m, newName) {
  var old = m.name;
  m.name = newName;
  markMachines();
  var touched = [];
  state.jobs.forEach(function (j) {
    if (j.machine === old) { j.machine = newName; touched.push(j.id); }
  });
  if (touched.length) markJobs(touched);
  render();
}

function confirmRemoveMachine(m) {
  var used = state.jobs.filter(function (j) { return j.machine === m.name; });
  var drop = function () {
    state.machines = state.machines.filter(function (x) { return x.id !== m.id; });
    markMachines();
    set({ dialog: null });
  };
  if (!used.length) return drop();
  set({ dialog: {
    kind: 'confirm',
    title: 'This machine is in use',
    body: m.name + ' is on ' + used.length + ' job' + (used.length > 1 ? 's' : '') +
      ' (' + used.map(function (j) { return j.jobno || '(untitled)'; }).join(', ') +
      '). Removing it leaves those setups without a machine, and they move to the mill list.',
    okLabel: 'Remove anyway',
    action: drop
  } });
}

/* Machine types live in settings.json so they travel with the shop data.
   Editing them writes the list back, replacing the built-in default. */
function setTypes(list) {
  state.settings.machineTypes = list;
  markSettings();
  render();
}

function typesPanel() {
  var box = frame('padding:var(--space-4);display:grid;gap:var(--space-3)');
  var types = machineTypes();

  types.forEach(function (t, i) {
    var machines = state.machines.filter(function (m) { return m.type === t.value; }).length;
    var jobs = jobsOfType(t.value).length;
    var note = [machines ? machines + (machines === 1 ? ' machine' : ' machines') : '',
                jobs ? jobs + (jobs === 1 ? ' job' : ' jobs') : ''].filter(Boolean).join(' · ');

    var name = t.builtin
      ? el('div', { style: 'flex:1;font-family:var(--font-heading);font-size:16px', text: t.label })
      : el('input', { class: 'input', style: 'flex:1', 'data-k': 'type-' + t.value, value: t.label,
          oninput: function (e) {
            var next = types.slice();
            next[i] = Object.assign({}, t, { label: e.target.value });
            setTypes(next);
          } });

    box.appendChild(el('div', { style: 'display:flex;align-items:center;gap:var(--space-3);border-bottom:1px solid color-mix(in srgb, var(--color-text) 8%, transparent);padding-bottom:var(--space-3)' },
      name,
      el('span', { class: 'text-muted', style: 'font-size:11px;flex:none;min-width:96px;text-align:right', text: note }),
      el('span', { class: 'text-muted', style: 'width:96px;flex:none;font-size:11px;letter-spacing:.06em;text-transform:uppercase',
        text: t.tooling === 'both' ? 'both tools' : t.tooling + ' tools' }),
      el('label', { style: 'display:flex;align-items:center;gap:6px;font-size:12px;flex:none;cursor:pointer' },
        el('input', { type: 'checkbox', 'data-k': 'show-' + t.value, checked: !t.hidden,
          onchange: function (e) {
            var next = types.slice();
            next[i] = Object.assign({}, t, { hidden: !e.target.checked });
            if (!e.target.checked && state.jobType === t.value) state.jobType = defaultType();
            setTypes(next);
          } }),
        'Show'),
      t.builtin ? null : el('button', { class: 'btn btn-ghost', text: 'Remove', onclick: function () {
        if (machines || jobs) {
          return set({ dialog: { kind: 'confirm', title: 'This type is in use',
            body: t.label + ' has ' + note + '. Remove the type and those machines keep it, but it disappears from the menus until you add it back.',
            okLabel: 'Remove anyway',
            action: function () { setTypes(types.filter(function (x) { return x.value !== t.value; })); set({ dialog: null }); } } });
        }
        setTypes(types.filter(function (x) { return x.value !== t.value; }));
      } })
    ));
  });

  box.appendChild(el('div', { style: 'display:flex;gap:var(--space-2);align-items:flex-end;padding-top:var(--space-1)' },
    el('div', { class: 'field', style: 'flex:1' },
      el('label', { text: 'Add a machine type' }),
      el('input', { class: 'input', 'data-k': 'newTypeName', placeholder: 'e.g. EDM, Grinder, Saw', value: state.newTypeName || '',
        oninput: function (e) { state.newTypeName = e.target.value; } })
    ),
    el('div', { class: 'field', style: 'width:130px' },
      el('label', { text: 'Uses' }),
      select({ class: 'input', 'data-k': 'newTypeTooling', onchange: function (e) { set({ newTypeTooling: e.target.value }); } },
        [{ value: 'mill', label: 'Mill tools' }, { value: 'lathe', label: 'Lathe tools' }, { value: 'both', label: 'Both' }],
        state.newTypeTooling || 'mill')
    ),
    el('button', { class: 'btn btn-secondary', text: 'Add', onclick: function () {
      var label = (state.newTypeName || '').trim();
      if (!label) return;
      var value = slug(label).toLowerCase() || 'type' + uid();
      if (typeByValue(value)) return set({ newTypeName: '' });   // already there
      state.newTypeName = '';
      setTypes(machineTypes().concat([{ value: value, label: label, tooling: state.newTypeTooling || 'mill' }]));
    } })
  ));
  return box;
}

/* ── settings: machines and shop preferences ─────────────────────────── */

function viewSettings() {
  /* machines */
  var mBox = frame('padding:var(--space-4);display:grid;gap:var(--space-3)');
  state.machines.forEach(function (m) {
    mBox.appendChild(el('div', { style: 'display:flex;align-items:center;gap:var(--space-2);border-bottom:1px solid color-mix(in srgb, var(--color-text) 8%, transparent);padding-bottom:var(--space-3)' },
      el('input', { class: 'input', style: 'flex:1', 'data-k': 'machine-' + m.id, value: m.name,
        oninput: function (e) { renameMachine(m, e.target.value); } }),
      // The type is fixed at creation — it decides which registry and which
      // jobs list the machine belongs to.
      el('span', { class: 'text-muted', style: 'width:64px;flex:none;font-size:11px;letter-spacing:.08em;text-transform:uppercase', text: typeLabel(m.type) }),
      // which Mazatrol control — Send converts programs to suit it
      toolingFor(m.type) !== 'lathe'
        ? select({ class: 'input', style: 'width:150px;flex:none', 'data-k': 'machine-ctl-' + m.id,
            onchange: function (e) { m.control = e.target.value || undefined; markMachines(); render(); } },
            CONTROL_OPTIONS, m.control || '')
        : el('span', { style: 'width:150px;flex:none' }),
      el('button', { class: 'btn btn-ghost', text: 'Remove', onclick: function () { confirmRemoveMachine(m); } })
    ));
  });
  mBox.appendChild(el('div', { style: 'display:flex;gap:var(--space-2);align-items:flex-end;padding-top:var(--space-1)' },
    el('div', { class: 'field', style: 'flex:1' },
      el('label', { text: 'Add a machine' }),
      el('input', { class: 'input', 'data-k': 'newMachineName', placeholder: 'e.g. Mazak QTU 250', value: state.newMachineName,
        oninput: function (e) { state.newMachineName = e.target.value; } })
    ),
    select({ class: 'input', style: 'width:110px', 'data-k': 'newMachineType', onchange: function (e) { set({ newMachineType: e.target.value }); } },
      visibleTypes().map(function (t) { return { value: t.value, label: t.label }; }),
      typeByValue(state.newMachineType) ? state.newMachineType : defaultType()),
    select({ class: 'input', style: 'width:150px', 'data-k': 'newMachineControl', onchange: function (e) { set({ newMachineControl: e.target.value }); } },
      CONTROL_OPTIONS, state.newMachineControl || ''),
    el('button', { class: 'btn btn-secondary', text: 'Add', onclick: function () {
      var name = state.newMachineName.trim();
      if (!name) return;
      var nm = { id: uid(), name: name, type: state.newMachineType };
      if (state.newMachineControl && toolingFor(nm.type) !== 'lathe') nm.control = state.newMachineControl;
      state.machines.push(nm);
      state.newMachineName = '';
      markMachines();
      render();
    } })
  ));

  /* shop preferences (were editor props in the original) */
  var pBox = frame('padding:var(--space-4);display:grid;gap:var(--space-3)');
  pBox.appendChild(el('div', { class: 'field' },
    el('label', { text: 'Shop name' }),
    el('input', { class: 'input', 'data-k': 'shopName', value: state.settings.shopName, placeholder: 'Machine shop',
      oninput: function (e) { state.settings.shopName = e.target.value; markSettings(); render(); } }),
    el('div', { class: 'text-muted', style: 'font-size:11px;margin-top:3px', text: 'Shown in the header and at the top of every setup sheet.' })
  ));
  pBox.appendChild(el('div', { class: 'field' },
    el('label', { text: 'Header subtitle' }),
    el('input', { class: 'input', 'data-k': 'subtitle', value: state.settings.subtitle || '',
      placeholder: 'Optional — leave empty for just the shop name',
      oninput: function (e) { state.settings.subtitle = e.target.value; markSettings(); render(); } })
  ));
  function toggle(label, key) {
    var id = 'pref-' + key;
    return el('label', { for: id, style: 'display:flex;align-items:center;gap:var(--space-2);font-size:13px;cursor:pointer' },
      el('input', { type: 'checkbox', id: id, 'data-k': key, checked: !!state.settings[key],
        onchange: function (e) { state.settings[key] = e.target.checked; markSettings(); render(); } }),
      label
    );
  }
  pBox.appendChild(toggle('Show vendor column in the registry', 'showVendor'));
  pBox.appendChild(toggle('Sign-off lines on setup sheets', 'signoffLines'));
  pBox.appendChild(toggle('Assembly diagrams on setup sheets', 'setupDiagrams'));

  return el('div', {},
    el('div', { style: 'margin-bottom:var(--space-8)' },
      el('h1', { text: 'Settings' })
    ),
    el('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:var(--space-8);align-items:start;max-width:1000px' },
      el('section', {}, el('h4', { style: 'margin:0 0 var(--space-4)', text: 'Machines' }), mBox),
      el('section', {}, el('h4', { style: 'margin:0 0 var(--space-4)', text: 'Shop preferences' }), pBox)
    ),
    el('section', { style: 'margin-top:var(--space-8);max-width:1000px' },
      el('h4', { style: 'margin:0 0 var(--space-4)', text: 'Machine types' }),
      el('p', { class: 'text-muted', style: 'font-size:13px;margin:0 0 var(--space-3);max-width:70ch',
        text: 'Each type gets its own jobs list. Untick Show to keep one out of the way — its jobs are kept.' }),
      typesPanel()
    )
  );
}

/* ── tool registry ───────────────────────────────────────────────────── */


/* A thumbnail silhouette is enough to grab the right holder off the rack;
   the numbers live in the tool dialog. */
function assemblyCell(t) {
  var g = assemblyGeom(t);
  if (!g.stages.length) {
    return el('span', { class: 'text-muted', style: 'font-size:12px', text: '—' });
  }
  var wrap = el('div', { style: 'display:flex;align-items:center;gap:var(--space-2)' },
    assemblyDrawing(t, { w: 26, h: 54, labels: false }),
    el('span', { class: 'text-muted', style: 'font-size:11px;font-variant-numeric:tabular-nums',
      text: g.ok ? 'GL ' + fmt3(g.gauge) : (g.missing ? '⚠' : 'no stickout') }));
  return wrap;
}

/* Nothing is shown inline — the photo (and the tool's notes) open on click. */
function toolPhotoButton(t) {
  var has = !!(t.image || t.imageData);
  if (!has && !t.notes) return el('span', { class: 'text-muted', style: 'font-size:12px', text: '—' });
  return el('button', { class: 'btn btn-ghost', style: 'font-size:13px',
    text: has ? (t.notes ? 'Photo + notes' : 'Photo') : 'Notes',
    onclick: function () { set({ dialog: { kind: 'image', tool: t } }); } });
}

function confirmDeleteTool(t) {
  var used = usage(t.id);
  set({ dialog: {
    kind: 'confirm',
    title: used.length ? 'This tool is in use' : 'Delete ' + t.tnum + '?',
    body: used.length
      ? t.tnum + ' — ' + t.desc + ' is on ' + used.length + ' job' + (used.length > 1 ? 's' : '') +
        ' (' + used.map(function (j) { return j.jobno; }).join(', ') + '). Deleting it removes the tool from those setups.'
      : t.tnum + ' — ' + t.desc + ' will be removed from the registry.',
    okLabel: used.length ? 'Delete anyway' : 'Delete',
    action: function () {
      state.tools = state.tools.filter(function (x) { return x.id !== t.id; });
      var touched = [];
      state.jobs.forEach(function (j) {
        var before = (j.tools || []).length;
        j.tools = (j.tools || []).filter(function (x) { return x.toolId !== t.id; });
        if (j.tools.length !== before) touched.push(j.id);
      });
      markTools();
      if (touched.length) markJobs(touched);
      set({ dialog: null });
    }
  } });
}

/* ── holder library ──────────────────────────────────────────────────── */

function blankHolder() {
  return { id: uid(), kind: 'taper', name: '', taper: 'CAT50', nose: '', gripMin: '',
    segs: [{ _u: uid(), len: '0.750', dTop: '3.875', dBot: '3.875' }], vendor: '', partno: '', notes: '' };
}

function cloneHolder(h) {
  var c = JSON.parse(JSON.stringify(h));
  c._base = toJson(h);
  c.segs = (c.segs || []).map(function (g) { return Object.assign({ _u: uid() }, g); });
  return c;
}


function confirmDeleteHolder(h) {
  var used = assemblyUsage(h.id);
  set({ dialog: {
    kind: 'confirm',
    title: used.length ? 'This holder is in use' : 'Delete ' + (h.name || 'holder') + '?',
    body: used.length
      ? h.name + ' is stacked on ' + used.length + ' tool' + (used.length > 1 ? 's' : '') + ' (' +
        used.map(function (t) { return t.tnum; }).join(', ') + '). Those assemblies keep the stage but lose its dimensions until you pick a replacement.'
      : h.name + ' will be removed from the library.',
    okLabel: used.length ? 'Delete anyway' : 'Delete',
    action: function () {
      state.holders = state.holders.filter(function (x) { return x.id !== h.id; });
      markHolders();
      set({ dialog: null });
    }
  } });
}

var HOLDER_FIELDS = [
  { k: 'name', label: 'Name', ph: 'CAT50 ER32 x 4.00' },
  { k: 'kind', label: 'Kind', options: HOLDER_KINDS },
  { k: 'taper', label: 'Taper', options: [{ value: '', label: '—' }].concat(TAPER_LIST.map(function (t) { return { value: t, label: t }; })) },
  { k: 'nose', label: 'Accepts', ph: 'ER32' },
  { k: 'gripMin', label: 'Min. grip', ph: '0.750' },
  { k: 'vendor', label: 'Vendor', ph: 'Lyndex' },
  { k: 'partno', label: 'Vendor part #', ph: 'C5011-0750' },
  { k: 'notes', label: 'Notes', ph: 'Regrind history, which rack it lives on, anything worth knowing.', long: true }
];

function holderDialog() {
  var h = state.hDraft;
  if (!h) return null;
  var back = state.dialog.back;

  var grid = el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:var(--space-3)' });
  HOLDER_FIELDS.forEach(function (f) {
    var control;
    if (f.options) {
      control = select({ class: 'input', 'data-k': 'hd-' + f.k, onchange: function (e) { h[f.k] = e.target.value; render(); } },
        f.options, h[f.k] == null ? '' : h[f.k]);
    } else if (f.long) {
      control = el('textarea', { class: 'input', style: 'min-height:60px', 'data-k': 'hd-' + f.k,
        placeholder: f.ph || '', value: h[f.k] || '', oninput: function (e) { h[f.k] = e.target.value; } });
    } else {
      control = el('input', { class: 'input', 'data-k': 'hd-' + f.k, placeholder: f.ph || '', value: h[f.k] == null ? '' : h[f.k],
        oninput: function (e) { h[f.k] = e.target.value; render(); } });
    }
    grid.appendChild(el('div', { class: 'field', style: f.long ? 'grid-column:1/-1' : '' },
      el('label', { text: f.label }), control));
  });

  /* the profile: one row per frustum, spindle end first */
  var segs = el('div', { style: 'display:grid;gap:var(--space-2)' });
  segs.appendChild(el('div', { style: 'display:grid;grid-template-columns:1fr 1fr 1fr 28px;gap:var(--space-2)' },
    el('label', { class: 'text-muted', style: 'font-size:11px;letter-spacing:.08em;text-transform:uppercase', text: 'Length' }),
    el('label', { class: 'text-muted', style: 'font-size:11px;letter-spacing:.08em;text-transform:uppercase', text: '⌀ back' }),
    el('label', { class: 'text-muted', style: 'font-size:11px;letter-spacing:.08em;text-transform:uppercase', text: '⌀ front' }),
    el('span', {})));
  (h.segs || []).forEach(function (g, i) {
    if (!g._u) g._u = uid();
    function inp(key, ph) {
      return el('input', { class: 'input', style: 'min-height:30px', 'data-k': 'hseg-' + g._u + '-' + key,
        placeholder: ph, value: g[key] == null ? '' : g[key],
        oninput: function (e) { g[key] = e.target.value; render(); } });
    }
    segs.appendChild(el('div', { style: 'display:grid;grid-template-columns:1fr 1fr 1fr 28px;gap:var(--space-2);align-items:center' },
      inp('len', '2.500'), inp('dTop', '2.500'), inp('dBot', '1.650'),
      el('button', { class: 'btn btn-ghost', style: 'font-size:14px', text: '×',
        onclick: function () { h.segs = h.segs.filter(function (x) { return x._u !== g._u; }); render(); } })));
  });
  segs.appendChild(el('button', { class: 'btn btn-secondary', style: 'font-size:12px;justify-self:start', text: '+ Add section',
    onclick: function () {
      h.segs = (h.segs || []).concat([{ _u: uid(), len: '', dTop: '', dBot: '' }]);
      render();
    } }));

  // Preview it exactly as it will be stacked — same renderer, one holder deep.
  var preview = frame('padding:var(--space-3);background:var(--color-neutral-100);display:flex;justify-content:center');
  preview.appendChild(assemblyDrawing({ machine: 'mill', dia: '', assembly: { stack: [{ u: 'p', ref: h.id }], stickout: 0 } },
    { w: 300, h: 340, labels: false, dias: true }));

  var left = el('div', { style: 'display:grid;gap:var(--space-4);align-content:start' },
    grid,
    el('div', {},
      el('div', { class: 'text-muted', style: 'font-size:11px;letter-spacing:.12em;text-transform:uppercase;margin-bottom:var(--space-2)', text: 'Profile' }),
      el('p', { class: 'text-muted', style: 'font-size:11px;margin:0 0 var(--space-2);max-width:60ch',
        text: 'Sections run from the spindle end down. Same ⌀ back and front makes a cylinder, different ones a cone. The lengths add up to the projection past the face this part mounts to — the taper above the gauge line is drawn for you.' }),
      segs));

  var right = el('div', { style: 'display:grid;gap:var(--space-2);align-content:start' },
    preview,
    el('div', { style: 'text-align:center' },
      el('span', { class: 'text-muted', style: 'font-size:11px;letter-spacing:.08em;text-transform:uppercase', text: 'Projection ' }),
      el('b', { style: 'font-variant-numeric:tabular-nums', text: fmt3(compLength(h)) })));

  var body = el('div', { class: 'dialog-body' },
    el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:var(--space-6);align-items:start' }, left, right));
  if (state.hDraftError) {
    body.appendChild(el('p', { style: 'font-size:13px;color:var(--color-accent-800);margin:var(--space-3) 0 0', text: state.hDraftError }));
  }

  var known = state.holders.some(function (x) { return x.id === h.id; });

  return dialogShell('width:min(880px,100%)', known ? 'Edit ' + h.name : 'New holder', body, [
    // The fastest way to a 6.00 ER32 is to copy the 4.00 and change one number.
    known ? el('button', { class: 'btn btn-ghost', text: 'Duplicate', onclick: function () {
      h.id = uid();
      h.name = String(h.name || 'Holder').replace(/ \(copy( \d+)?\)$/, '') + ' (copy)';
      h.segs = (h.segs || []).map(function (gg) { return Object.assign({}, gg, { _u: uid() }); });
      set({ hDraftError: '' });
    } }) : null,
    el('button', { class: 'btn btn-secondary', text: 'Cancel', onclick: function () { leaveHolderDialog(back); } }),
    el('button', { class: 'btn btn-primary', text: known ? 'Save holder' : 'Add holder', onclick: function () { saveHolder(back); } })
  ]);
}

/* back is the dialog that sent us here — the tool being edited is still in
   state.draft either way, so returning lands exactly where you left off. */
function leaveHolderDialog(back) {
  if (back === 'compPick') set({ dialog: { kind: 'compPick', back: 'tool', replaceU: null }, hDraft: null, hDraftError: '' });
  else if (back === 'tool') set({ dialog: { kind: 'tool' }, hDraft: null, hDraftError: '' });
  else set({ dialog: null, hDraft: null, hDraftError: '' });
}

function saveHolder(back) {
  var h = state.hDraft;
  if (!h) return;
  if (!String(h.name || '').trim()) {
    return set({ hDraftError: 'Give the holder a name — it is what you pick it by.' });
  }
  if (!(h.segs || []).some(function (g) { return num(g.len) > 0; })) {
    return set({ hDraftError: 'Give it at least one section with a length, or it has nothing to add to the gauge length.' });
  }
  var now = state.holders.filter(function (x) { return x.id === h.id; })[0];
  if (h._base !== undefined && toJson(now) !== h._base) {
    h._base = toJson(now);
    return set({ hDraftError: 'Someone else changed this holder while you had it open. Save again to replace their version, or Cancel to keep it.' });
  }
  var saved = JSON.parse(JSON.stringify(h, stripPrivate));
  saved.segs = (saved.segs || []).filter(function (g) { return num(g.len) > 0; });
  var exists = state.holders.some(function (x) { return x.id === saved.id; });
  state.holders = exists
    ? state.holders.map(function (x) { return x.id === saved.id ? saved : x; })
    : state.holders.concat([saved]);
  markHolders();
  leaveHolderDialog(back);
}

/* ── jobs list ───────────────────────────────────────────────────────── */


/* ── job detail ──────────────────────────────────────────────────────── */


/* The job's machine, fixed. Only a job left without one (never set, or its
   machine removed from Settings) can be given one, once. */
function jobMachineField(job) {
  var known = state.machines.some(function (m) { return m.name === job.machine; });
  if (job.machine && known) {
    var ctl = controlOf(job.machine);
    return el('div', { class: 'field' },
      el('label', { text: 'Machine' }),
      el('div', { 'data-k': 'job-machine', style: 'min-height:38px;display:flex;align-items:center;gap:var(--space-2);font-size:15px;font-weight:600' },
        job.machine, ctl ? el('span', { class: 'text-muted', style: 'font-weight:400;font-size:12px', text: ctlLabel(ctl) }) : null),
      el('div', { class: 'text-muted', style: 'font-size:11px;margin-top:3px', text: 'Fixed — this job belongs to this machine.' }));
  }
  return el('div', { class: 'field' },
    el('label', { text: 'Machine' }),
    select({ class: 'input', 'data-k': 'job-machine', onchange: function (e) {
      if (e.target.value) patchJob(job.id, { machine: e.target.value });
    } }, [{ value: '', label: job.machine ? job.machine + ' (removed) — pick its machine' : '— pick its machine —' }]
      .concat(state.machines.map(function (m) { return { value: m.name, label: m.name }; })), ''),
    el('div', { style: 'font-size:11px;margin-top:3px;color:#b3261e', text: 'Once picked, it cannot be changed.' }));
}

function typeForMz(name) {
  var hit = Object.keys(MZ_BY_TYPE).filter(function (k) { return MZ_BY_TYPE[k] === name; })[0];
  return hit || (/^TAP/.test(name) ? 'Tap' : 'Endmill');
}

/* The job's Mazatrol programs: add by button or by dropping files on the
   panel, open one in the viewer, take one off. */
var histOpen = {};

function programsPanel(job, chk) {
  var progs = job.programs || [];
  var file = el('input', { type: 'file', multiple: 'multiple', accept: '.pbd,.pbm,.PBD,.PBM', style: 'display:none',
    onchange: function (e) { addProgramFiles(job, e.target.files); e.target.value = ''; } });

  var box = frame('padding:var(--space-4)');
  box.addEventListener('dragover', function (e) { e.preventDefault(); box.classList.add('drop-on'); });
  box.addEventListener('dragleave', function () { box.classList.remove('drop-on'); });
  box.addEventListener('drop', function (e) {
    e.preventDefault(); box.classList.remove('drop-on');
    addProgramFiles(job, e.dataTransfer && e.dataTransfer.files);
  });

  if (progs.length) {
    var table = el('table', { class: 'table' },
      el('thead', {}, el('tr', {}, ['Program', 'Comment', 'Control', 'Tools', ''].map(function (h) { return el('th', { text: h }); }))));
    var tbody = el('tbody');
    progs.forEach(function (pr, i) {
      var miss = chk.missing.filter(function (e) {
        return (pr.tools || []).some(function (pt) { return pt.name === e.pt.name && pt.nom === e.pt.nom && pt.sfx === e.pt.sfx; });
      }).length;
      var hist = pr.history || [];
      var hkey = job.id + '/' + pr.name;
      var lastSent = (pr.sent || [])[(pr.sent || []).length - 1];
      var info = [
        pr.received ? 'Received from ' + pr.received.machine + ' · ' + whenText(pr.received.at) : '',
        lastSent ? 'Sent to ' + lastSent.machine + (lastSent.as !== pr.name ? ' as ' + lastSent.as : '') + ' · ' + whenText(lastSent.at) : ''
      ].filter(Boolean).join(' — ');
      tbody.appendChild(clickable(el('tr', {},
        el('td', {},
          el('div', { style: 'font-family:var(--font-heading);font-size:15px', text: pr.name }),
          info ? el('div', { class: 'text-muted', style: 'font-size:11px', text: info }) : null,
          hist.length ? el('button', { class: 'btn btn-ghost', style: 'font-size:11px;padding:0;min-height:0',
            text: (histOpen[hkey] ? '▾ ' : '▸ ') + hist.length + ' archived', onclick: function () {
              histOpen[hkey] = !histOpen[hkey]; render();
            } }) : null),
        el('td', {}, el('input', { class: 'input', 'data-k': 'pcomment-' + pr.name, value: pr.comment || '', placeholder: 'Program comment',
          style: 'min-height:30px;font-size:13px;text-transform:uppercase;min-width:160px',
          oninput: function (e) { setProgramComment(job, pr, e.target.value); } })),
        el('td', { class: 'text-muted', style: 'font-size:12px;white-space:nowrap', text: ctlLabel(pr.ctl || ctlOfName(pr.name)) }),
        el('td', { style: 'font-variant-numeric:tabular-nums' }, String((pr.tools || []).length),
          miss ? el('span', { class: 'tag tag-missing', style: 'margin-left:8px;padding:1px 6px', text: miss + ' missing' }) : null),
        el('td', { style: 'text-align:right;white-space:nowrap' },
          el('button', { class: 'btn btn-secondary', style: 'font-size:12px', text: 'View', onclick: function () { openProgram(job, pr.name); } }),
          el('button', { class: 'btn btn-secondary', style: 'font-size:12px', text: 'Send…', onclick: function () { openSend(job, pr); } }),
          el('button', { class: 'btn btn-ghost', style: 'font-size:12px', text: 'Remove', onclick: function () {
            patchJob(job.id, { programs: progs.filter(function (p) { return p !== pr; }) });
          } }))
      ), function () { openProgram(job, pr.name); }));

      // the archive: every version this one replaced, newest first
      if (hist.length && histOpen[hkey]) {
        hist.slice().reverse().forEach(function (h) {
          tbody.appendChild(el('tr', { style: 'background:var(--color-surface)' },
            el('td', { style: 'padding-left:24px' },
              el('div', { style: 'font-size:13px', text: h.name }),
              el('div', { class: 'text-muted', style: 'font-size:11px', text: 'Archived ' + whenText(h.archivedAt) + (h.jobRev ? ' · job rev ' + h.jobRev : '') })),
            el('td', { class: 'text-muted', style: 'font-size:12px' }, h.comment || '—',
              h.reason ? el('div', { style: 'font-size:11px', text: h.reason }) : null),
            el('td', { class: 'text-muted', style: 'font-size:12px', text: ctlLabel(ctlOfName(h.name)) }),
            el('td', { style: 'font-variant-numeric:tabular-nums', text: String((h.tools || []).length) }),
            el('td', { style: 'text-align:right;white-space:nowrap' },
              el('button', { class: 'btn btn-ghost', style: 'font-size:12px', text: 'View', onclick: function () { openProgram(job, pr.name, h); } }),
              el('button', { class: 'btn btn-ghost', style: 'font-size:12px', text: 'Download', onclick: function () {
                programBytes(job, h, true).then(function (b) { if (b) downloadBytes(h.name, b); });
              } }),
              el('button', { class: 'btn btn-ghost', style: 'font-size:12px', text: 'Restore', onclick: function () { restoreVersion(job, pr, h); } }))
          ));
        });
      }
    });
    table.appendChild(tbody);
    box.appendChild(table);
  } else {
    box.appendChild(el('p', { class: 'text-muted', style: 'font-size:13px;margin:0;padding:var(--space-3) 0;text-align:center',
      text: 'Drop Mazatrol mill programs (.PBD Matrix, .PBM Smooth) here. Their tools are checked against this job.' }));
  }
  if (state.programError) {
    box.appendChild(el('p', { style: 'font-size:13px;color:#b3261e;margin:var(--space-3) 0 0', text: state.programError }));
  }
  if (!MZ_OK) {
    box.appendChild(el('p', { style: 'font-size:13px;color:#b3261e;margin:var(--space-3) 0 0', text: 'The Mazatrol reader did not load, so programs cannot be read.' }));
  }

  return el('section', { style: 'margin-bottom:var(--space-8)' },
    el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:var(--space-3);margin-bottom:var(--space-4)' },
      el('h4', { style: 'margin:0', text: 'Programs' }),
      el('div', { style: 'display:flex;align-items:center;gap:var(--space-3)' },
        chk.any ? el('span', { class: 'text-muted', style: 'font-size:12px',
          text: chk.count + ' tools called for · ' + (chk.count - chk.missing.length) + ' on the job' }) : null,
        el('button', { class: 'btn btn-secondary', text: 'Receive from machine…', onclick: function () { openReceive(job.id); } }),
        el('button', { class: 'btn btn-secondary', text: '+ Add program', onclick: function () { file.click(); } }),
        file)),
    box);
}


/* Put an archived version back. What is current now is archived first, so
   nothing is ever lost by restoring. */
function restoreVersion(job, pr, h) {
  programBytes(job, h, true).then(function (b) {
    if (!b) { state.programError = 'Could not read the archived ' + h.name + '.'; return render(); }
    replaceProgram(job, pr, h.name, b, 'Replaced by restoring the version archived ' + whenText(h.archivedAt)).then(function (fresh) {
      // the restored version leaves the archive (its file too)
      fresh.history = fresh.history.filter(function (x) { return x !== h; });
      fresh.restored = { from: h.archivedAt, at: new Date().toISOString() };
      markJob(job.id);
      render();
    });
  });
}

/* ── Send to machine (dummy) ─────────────────────────────────────────── */

var sending = null;

function openSend(job, pr) {
  var first = controlOf(job.machine) ? job.machine
    : ((state.machines.filter(function (m) { return m.control; })[0]) || {}).name || '';
  sending = { jobId: job.id, name: pr.name, machine: first, bytes: null, err: '', done: null };
  set({ dialog: { kind: 'send' } });
  programBytes(job, pr).then(function (b) {
    if (!sending || sending.name !== pr.name) return;
    if (!b) sending.err = 'The program file could not be loaded from the server.';
    sending.bytes = b;
    render();
  });
}

function sendDialog() {
  var s = sending;
  var job = s && jobById(s.jobId);
  var pr = job && (job.programs || []).filter(function (p) { return p.name === s.name; })[0];
  if (!s || !job || !pr) return null;
  var close = function () { sending = null; closeDialog(); };
  var targets = state.machines.filter(function (m) { return m.control; });
  var to = controlOf(s.machine);
  var out = null, convErr = '';
  if (s.bytes && to) {
    try { out = programFor(pr.name, s.bytes, to); } catch (e) { convErr = e.message; }
  }
  var from = pr.ctl || ctlOfName(pr.name);

  var body = el('div', { class: 'dialog-body', style: 'display:grid;gap:var(--space-4)' },
    el('div', { class: 'field' },
      el('label', { text: 'Machine' }),
      select({ class: 'input', 'data-k': 'send-machine', onchange: function (e) { s.machine = e.target.value; s.done = null; render(); } },
        targets.map(function (m) { return { value: m.name, label: m.name + ' — ' + ctlLabel(m.control) }; }), s.machine)),
    !targets.length ? el('p', { style: 'margin:0;color:#b3261e', text: 'No machine has a control set. Set one in Settings › Machines.' }) : null,
    s.err ? el('p', { style: 'margin:0;color:#b3261e', text: s.err }) : null,
    convErr ? el('p', { style: 'margin:0;color:#b3261e', text: convErr }) : null,
    out ? el('div', { class: out.converted ? 'banner' : '', style: 'font-size:13px;padding:var(--space-3);border:1px solid var(--color-divider)' },
      out.converted
        ? el('div', {}, el('b', { text: 'Converts ' + ctlLabel(from) + ' → ' + ctlLabel(to) }),
            el('div', { text: pr.name + ' → ' + out.name }))
        : el('div', { text: s.machine + ' runs ' + ctlLabel(to) + ' — sent as it is: ' + out.name }),
      out.warnings.length ? el('div', { style: 'color:#b3261e;margin-top:4px' }, out.warnings.map(function (w) { return el('div', { text: '• ' + w }); })) : null
    ) : null,
    s.done ? el('p', { style: 'margin:0;color:#2e7d4f;font-weight:600', text: s.done }) : null,
    el('p', { class: 'text-muted', style: 'margin:0;font-size:12px',
      text: 'Simulated: there is no link to the machines yet. Send puts the program in that machine\'s pretend memory, where Receive finds it. Download gives you the file to carry over on a stick.' })
  );

  return dialogShell('width:min(560px,100%)', 'Send ' + pr.name, body, [
    el('button', { class: 'btn btn-secondary', text: 'Close', onclick: close }),
    el('button', { class: 'btn btn-secondary', text: 'Download', disabled: !out, onclick: function () { downloadBytes(out.name, out.bytes); } }),
    el('button', { class: 'btn btn-primary', text: 'Send to ' + (s.machine || 'machine'), disabled: !out, onclick: function () {
      var at = new Date().toISOString();
      dummyPut(s.machine, { name: out.name, data: b64(out.bytes), at: at, fromJob: job.jobno || '' });
      pr.sent = (pr.sent || []).concat([{ machine: s.machine, at: at, as: out.name }]);
      markJob(job.id);
      s.done = 'Sent ' + out.name + ' to ' + s.machine + ' (simulated).';
      render();
    } })
  ]);
}

/* ── Receive from machine (dummy) ────────────────────────────────────── */

var receiving = null;

/* From a job, the machine is that job's — a job only takes programs from
   its own machine. From the jobs list, the list's machine filter if set. */
function openReceive(jobId, machine) {
  var job = jobById(jobId);
  var want = (job && job.machine) || machine || '';
  var first = controlOf(want) ? want : ((state.machines.filter(function (m) { return m.control; })[0]) || {}).name || '';
  receiving = { machine: first, picked: null, jobId: job && job.machine === first ? job.id : '', target: null, keepName: true, err: '', done: '' };
  set({ dialog: { kind: 'receive' } });
}

function pickReceived(name, bytes, from) {
  var r = receiving;
  try {
    var prog = MACH1.open(bytes, name, 'inch');
    r.picked = { name: name, bytes: bytes, prog: prog, from: from };
    r.err = '';
  } catch (e) { r.picked = null; r.err = name + ': ' + e.message; }
  r.target = null;
  r.done = '';
  // in the job already picked, a program of the same name is the obvious one
  var job = jobById(r.jobId);
  if (job && r.picked) {
    var base = name.replace(PROGRAM_EXT, '').toUpperCase();
    var same = (job.programs || []).filter(function (p) { return p.name.replace(PROGRAM_EXT, '').toUpperCase() === base; })[0];
    if (same) r.target = same.name;
  }
  render();
}

function receiveDialog() {
  var r = receiving;
  if (!r) return null;
  var close = function () { receiving = null; closeDialog(); };
  var machines = state.machines.filter(function (m) { return m.control; });
  var mem = r.machine ? dummyMemory(r.machine).slice().reverse() : [];

  var file = el('input', { type: 'file', accept: '.pbd,.pbm,.PBD,.PBM', style: 'display:none', onchange: function (e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    f.arrayBuffer().then(function (buf) { pickReceived(f.name, new Uint8Array(buf), 'file'); });
  } });

  /* 1. the machine and what is in it */
  var memList = el('div', { style: 'display:grid;gap:2px;max-height:180px;overflow:auto;border:1px solid var(--color-divider);padding:var(--space-2)' });
  mem.forEach(function (x) {
    var comment = '';
    try { comment = Maz.comment(Maz.parse(unb64(x.data), x.name)); } catch (e) { /* unreadable */ }
    var on = r.picked && r.picked.from === 'memory' && r.picked.name === x.name;
    memList.appendChild(clickable(el('div', { 'data-mem': x.name, style: 'display:flex;gap:var(--space-3);align-items:center;font-size:13px;padding:4px 6px;' +
        (on ? 'background:var(--color-accent-100)' : '') },
      el('span', { style: 'font-family:var(--font-heading);font-size:14px;min-width:140px', text: x.name }),
      el('span', { class: 'text-muted', style: 'flex:1', text: comment || '' }),
      el('span', { class: 'text-muted', style: 'font-size:11px', text: (x.fromJob ? 'sent from ' + x.fromJob + ' · ' : '') + whenText(x.at) })
    ), function () { pickReceived(x.name, unb64(x.data), 'memory'); }));
  });
  if (!mem.length) memList.appendChild(el('p', { class: 'text-muted', style: 'font-size:12px;margin:0', text: 'Nothing in this machine\'s memory yet. Send a program to it first, or load a file.' }));

  var step1 = el('div', { style: 'display:grid;gap:var(--space-2)' },
    el('div', { class: 'card-kicker', text: '1 · From the machine' }),
    el('div', { style: 'display:flex;gap:var(--space-2);align-items:flex-end' },
      el('div', { class: 'field', style: 'flex:1' },
        el('label', { text: 'Machine' }),
        select({ class: 'input', 'data-k': 'recv-machine', onchange: function (e) {
          r.machine = e.target.value; r.picked = null; r.target = null;
          var j = jobById(r.jobId);
          if (j && j.machine !== r.machine) r.jobId = '';
          render();
        } },
          machines.map(function (m) { return { value: m.name, label: m.name + ' — ' + ctlLabel(m.control) }; }), r.machine)),
      el('button', { class: 'btn btn-secondary', text: 'Load file from machine…', onclick: function () { file.click(); } }), file),
    memList,
    r.picked && r.picked.from === 'file' ? el('div', { style: 'font-size:13px', text: 'Loaded ' + r.picked.name + ' (as if from ' + r.machine + ')' }) : null,
    r.err ? el('p', { style: 'margin:0;color:#b3261e;font-size:13px', text: r.err }) : null);

  var body = el('div', { class: 'dialog-body', style: 'display:grid;gap:var(--space-6)' }, step1);
  var canSave = false, job = null, target = null, finalName = '', identical = false;

  if (r.picked) {
    /* 2. which job, which program — always picked by hand */
    // only the jobs on the machine it came from
    var millJobs = state.jobs.filter(function (j) { return j.machine === r.machine; });
    job = jobById(r.jobId);
    if (job && job.machine !== r.machine) { job = null; r.jobId = ''; }
    target = job && (job.programs || []).filter(function (p) { return p.name === r.target; })[0];
    var newProg = r.target === '__new';
    body.appendChild(el('div', { style: 'display:grid;gap:var(--space-2)' },
      el('div', { class: 'card-kicker', text: '2 · Into which job' }),
      el('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:var(--space-3)' },
        el('div', { class: 'field' },
          el('label', { text: 'Job' }),
          select({ class: 'input', 'data-k': 'recv-job', onchange: function (e) { r.jobId = e.target.value; r.target = null; render(); } },
            [{ value: '', label: millJobs.length ? '— pick a job on ' + r.machine + ' —' : 'No jobs on ' + r.machine }].concat(millJobs.map(function (j) {
              return { value: j.id, label: (j.jobno || '(untitled)') + (j.rev ? ' rev ' + j.rev : '') };
            })), r.jobId)),
        el('div', { class: 'field' },
          el('label', { text: 'Replaces' }),
          select({ class: 'input', 'data-k': 'recv-target', disabled: !job, onchange: function (e) { r.target = e.target.value || null; render(); } },
            [{ value: '', label: '— pick a program —' }].concat((job ? job.programs || [] : []).map(function (p) {
              return { value: p.name, label: p.name + (p.comment ? ' — ' + p.comment : '') };
            })).concat([{ value: '__new', label: 'Add as a new program' }]), r.target || ''))),
      target ? el('label', { style: 'display:flex;gap:var(--space-2);align-items:center;font-size:13px' },
        el('input', { type: 'checkbox', checked: r.keepName, onchange: function (e) { r.keepName = e.target.checked; render(); } }),
        'Keep the job\'s program name (' + target.name.replace(PROGRAM_EXT, '') + ')') : null));

    /* 3. what changes */
    if (job && (target || newProg)) {
      var ext = r.picked.name.split('.').pop().toUpperCase();
      finalName = target && r.keepName ? target.name.replace(PROGRAM_EXT, '') + '.' + ext : r.picked.name;
      var clash = (job.programs || []).some(function (p) { return p !== target && p.name.toUpperCase() === finalName.toUpperCase(); });
      var review = el('div', { style: 'display:grid;gap:var(--space-2);font-size:13px' },
        el('div', { class: 'card-kicker', text: '3 · Review' }),
        el('div', {}, el('b', { text: finalName }), ' · ' + ctlLabel(r.picked.prog.p.ctl) +
          ' · ' + Maz.programTools(r.picked.prog.p, 'inch').length + ' tools' +
          (r.picked.prog.comment ? ' · comment "' + r.picked.prog.comment + '"' : ' · no comment')));
      if (clash) review.appendChild(el('p', { style: 'margin:0;color:#b3261e', text: job.jobno + ' already has another program called ' + finalName + '.' }));
      if (target) {
        if (r.diffFor !== target.name + '|' + r.picked.name + '|' + r.jobId) {
          r.diffFor = target.name + '|' + r.picked.name + '|' + r.jobId;
          r.diff = null;
          programBytes(job, target).then(function (b) {
            if (!receiving || receiving.diffFor !== r.diffFor) return;
            try { r.diff = b ? Maz.diffPrograms(Maz.parse(b, target.name), r.picked.prog.p, 'inch') : { err: 'The job\'s copy of ' + target.name + ' could not be read.' }; }
            catch (e) { r.diff = { err: e.message }; }
            render();
          });
        }
        review.appendChild(diffSummary(r.diff, target));
        identical = !!(r.diff && r.diff.items && !r.diff.items.some(function (x) { return x.kind !== 'hidden'; }));
        if (identical) {
          review.appendChild(el('p', { style: 'margin:0;color:#2e7d4f;font-weight:600',
            text: 'No changes — the machine has the same program as the job' +
              (ctlOfName(r.picked.name) !== ctlOfName(target.name) ? ' (converted for its control)' : '') + '. Nothing to save.' }));
        }
      }
      if (target) review.appendChild(el('div', { class: 'text-muted', style: 'font-size:12px',
        text: 'Saving archives the job\'s current ' + target.name + ' (kept under the program, with the job rev ' + (job.rev || '—') + ') and replaces it with this one.' }));
      body.appendChild(review);
      canSave = !clash && !identical && (!target || !!(r.diff && r.diff.items));
    }
  }
  if (r.done) body.appendChild(el('p', { style: 'margin:0;color:#2e7d4f;font-weight:600', text: r.done }));

  return dialogShell('width:min(820px,100%)', 'Receive from machine', body, [
    el('p', { class: 'text-muted', style: 'margin:0 auto 0 0;font-size:12px', text: 'Simulated: no link to the machines yet.' }),
    el('button', { class: 'btn btn-secondary', text: 'Close', onclick: close }),
    el('button', { class: 'btn btn-primary', text: target ? 'Archive old, save new' : 'Add to job', disabled: !canSave, onclick: function () {
      var extra = { received: { machine: r.machine, at: new Date().toISOString(), from: r.picked.name } };
      var picked = r.picked;
      if (target) {
        replaceProgram(job, target, finalName, picked.bytes, 'Replaced by ' + picked.name + ' received from ' + r.machine, extra).then(function () {
          r.done = finalName + ' saved to ' + (job.jobno || 'the job') + '; the old version is archived.';
          r.picked = null; r.target = null;
          render();
        });
      } else {
        var fresh = Object.assign(readProgram(finalName, picked.bytes), extra);
        patchJob(job.id, { programs: (job.programs || []).concat([fresh]) });
        r.done = finalName + ' added to ' + (job.jobno || 'the job') + '.';
        r.picked = null; r.target = null;
        render();
      }
    } })
  ]);
}

/* What changed between the job's program and the one off the machine. */
function diffSummary(d, target) {
  if (!d) return el('div', { class: 'text-muted', text: 'Comparing with ' + target.name + '…' });
  if (d.err) return el('div', { style: 'color:#b3261e', text: d.err });
  var items = d.items.filter(function (x) { return x.kind !== 'hidden'; });
  var n = { changed: 0, added: 0, removed: 0 };
  items.forEach(function (x) { n[x.kind]++; });
  var la = Maz.lines(d.a), lb = Maz.lines(d.b);
  var text = function (L) { try { return Maz.lineText(L, { units: 'inch' }).replace(/\s+/g, ' ').trim(); } catch (e) { return ''; } };
  var box = el('div', { style: 'display:grid;gap:2px' },
    el('div', {}, el('b', { text: 'Against the job\'s ' + target.name + ': ' }),
      items.length ? [n.changed + ' changed', n.added + ' added', n.removed + ' removed'].join(', ') + ' line(s)' : 'the same program'));
  var list = el('div', { class: 'prog-listing', style: 'max-height:160px;white-space:pre-wrap' });
  items.slice(0, 12).forEach(function (x) {
    var line = x.kind === 'removed' ? '− ' + text(la[x.ia])
      : x.kind === 'added' ? '+ ' + text(lb[x.ib])
      : '~ ' + text(lb[x.ib]) + '\n    ' + x.fields.map(function (f) { return f[0] + ': ' + f[1] + ' → ' + f[2]; }).join(', ');
    list.appendChild(el('div', { style: 'color:' + (x.kind === 'removed' ? '#b3261e' : x.kind === 'added' ? '#2e7d4f' : 'inherit'), text: line }));
  });
  if (items.length > 12) list.appendChild(el('div', { class: 'text-muted', text: '… ' + (items.length - 12) + ' more' }));
  if (items.length) box.appendChild(list);
  return box;
}

/* ── the program viewer ──────────────────────────────────────────────────

   render() rebuilds the page on every change, so the viewer keeps its parsed
   program and its canvas here and re-attaches the same canvas each time —
   the plot is not redrawn from scratch when you type in the job behind it. */

var viewer = null;

var PLOT_COLORS = ['#2f6db5', '#c2410c', '#15803d', '#a21caf', '#0e7490', '#b45309', '#be123c', '#4d7c0f',
  '#7c3aed', '#0369a1', '#9a3412', '#047857', '#86198f', '#1d4ed8', '#a16207', '#be185d'];

/* ver: an archived version (a history entry) to show instead of the current one. */
function openProgram(job, name, ver) {
  viewer = { jobId: job.id, name: ver ? ver.name : name, ver: ver || null, loading: true, err: '', view: 'xy', hi: null, fit: true,
    canvas: el('canvas', { style: 'width:100%;height:100%;display:block;cursor:grab' }) };
  set({ dialog: { kind: 'program' } });

  var v = viewer;
  // Every program on the job, so a main program's SUB PRO units plot the ops it calls.
  Promise.all((job.programs || []).map(function (pr) {
    return programBytes(job, pr).then(function (b) { return { name: pr.name, bytes: b }; });
  }).concat(ver ? [programBytes(job, ver, true).then(function (b) { return { name: ver.name, bytes: b, ver: true }; })] : []))
  .then(function (all) {
    if (viewer !== v) return;
    var parsed = {}, mine = null;
    all.forEach(function (x) {
      if (!x.bytes) return;
      try {
        var hit = { name: x.name, prog: MACH1.open(x.bytes, x.name, 'inch') };
        if (x.ver) mine = hit; else parsed[x.name.replace(PROGRAM_EXT, '').toUpperCase()] = hit;
      } catch (e) { /* shown below if it is the one asked for */ }
    });
    var me = ver ? mine : parsed[name.replace(PROGRAM_EXT, '').toUpperCase()];
    if (!me) {
      v.err = 'Could not read ' + (ver ? 'the archived ' + ver.name : name) + '.';
    } else {
      v.prog = me.prog;
      v.listing = me.prog.listing();
      v.tools = Maz.programTools(me.prog.p, 'inch');
      try {
        v.res = Paths.program(me.prog.p, 'inch', null, null, { resolve: function (n) {
          var hit = parsed[String(n).toUpperCase()];
          return hit ? { p: hit.prog.p } : null;
        } });
      } catch (e) { v.res = { moves: [], notes: ['Could not work out the cutter paths: ' + e.message] }; }
      v.subs = Object.keys(parsed).length;
      colorTools(v);
    }
    v.loading = false;
    render();
  });
}

/* One colour per tool — the E-MILL 0.75 A in OP1 and in OP3 is one cutter in
   the magazine. Moves carry the tool line they are cut with (a sub-program's
   moves, the line in the program they came from). The legend lists tools in
   the order they first cut, each with the programs that use it, then any
   tool that cuts nothing the plot shows, such as a probe. */
function colorTools(v) {
  v.colorOf = {};
  v.legend = [];
  var byKey = {};
  var own = v.name.replace(PROGRAM_EXT, '');
  function entry(k, tool) {
    var e = byKey[k];
    if (!e) {
      e = byKey[k] = { key: k, tool: tool, progs: [], units: [], color: 'var(--color-neutral-400)' };
      v.legend.push(e);
    }
    return e;
  }
  (v.res.moves || []).forEach(function (m) {
    if (m.kind !== 'feed') return;
    var tool = m.sub ? toolAt(m.sub.p, m.sub.toolRec) : toolAt(v.prog.p, m.toolRec);
    var k = m._k = tool ? mzText(tool) : 'no tool';
    var e = entry(k, tool);
    if (!v.colorOf[k]) v.colorOf[k] = e.color = PLOT_COLORS[Object.keys(v.colorOf).length % PLOT_COLORS.length];
    var from = m.sub ? m.sub.name.split(' › ')[0] : own;
    if (e.progs.indexOf(from) < 0) e.progs.push(from);
  });
  (v.tools || []).forEach(function (t) {
    var tool = { name: t.name, nom: t.nomText, sfx: t.sfx || '' };
    var e = entry(mzText(tool), tool);
    e.units = t.units || [];
    if (e.progs.indexOf(own) < 0) e.progs.push(own);
  });
}

/* The program tool a tool line belongs to. */
var toolAtCache = new WeakMap();
function toolAt(p, rec) {
  var c = toolAtCache.get(p);
  if (!c) {
    c = {};
    Maz.programTools(p, 'inch').forEach(function (t) {
      (t.lines || []).forEach(function (r) { c[r] = { name: t.name, nom: t.nomText, sfx: t.sfx || '' }; });
    });
    toolAtCache.set(p, c);
  }
  return c[rec] || null;
}

function programDialog() {
  var v = viewer;
  var job = v && jobById(v.jobId);
  if (!v || !job) return null;
  var close = function () { viewer = null; closeDialog(); };

  var body = el('div', { class: 'dialog-body' });
  if (v.loading) {
    body.appendChild(el('p', { class: 'text-muted', text: 'Reading ' + v.name + '…' }));
  } else if (v.err) {
    body.appendChild(el('p', { style: 'color:#b3261e', text: v.err }));
  } else {
    var jobTools = (job.tools || []).map(function (x) { return state.tools.filter(function (t) { return t.id === x.toolId; })[0]; }).filter(Boolean);

    var views = el('div', { style: 'display:flex;gap:var(--space-2);align-items:center;flex-wrap:wrap' },
      [['xy', 'Top (XY)'], ['xz', 'Front (XZ)'], ['yz', 'Side (YZ)']].map(function (o) {
        return el('button', { class: 'btn ' + (v.view === o[0] ? 'btn-primary' : 'btn-secondary'), style: 'font-size:12px', text: o[1],
          onclick: function () { v.view = o[0]; v.fit = true; render(); } });
      }),
      el('button', { class: 'btn btn-ghost', style: 'font-size:12px', text: 'Fit', onclick: function () { v.fit = true; drawViewer(); } }),
      v.hi ? el('button', { class: 'btn btn-ghost', style: 'font-size:12px', text: 'Show all tools', onclick: function () { v.hi = null; render(); } }) : null,
      el('span', { class: 'text-muted', style: 'font-size:11px;margin-left:auto',
        text: (v.res.moves || []).length + ' moves · wheel zooms, drag pans · dashed = rapid' }));

    var plotBox = el('div', { style: 'position:relative;height:min(62vh,640px);border:1px solid var(--color-divider);background:#fff' }, v.canvas);
    attachPlotEvents(v);

    // every tool the plot shows or the program calls for, against the job
    var own = v.name.replace(PROGRAM_EXT, '');
    var tlist = el('div', { style: 'display:grid;gap:2px;max-height:30vh;overflow:auto' });
    v.legend.forEach(function (l) {
      var on = l.tool && jobTools.filter(function (jt) { return mzMatch(l.tool, jt); })[0];
      var where = l.progs.length === 1 && l.progs[0] === own
        ? (l.units.length ? 'UNo ' + l.units.join(',') : '') : l.progs.join(', ');
      tlist.appendChild(clickable(el('div', { 'data-tool': l.key, style: 'display:flex;align-items:center;gap:var(--space-2);padding:3px 4px;font-size:12px;' +
          (v.hi && v.hi[l.key] ? 'background:var(--color-accent-100)' : '') },
        el('span', { style: 'width:10px;height:10px;flex:none;background:' + l.color }),
        el('span', { style: 'flex:1;min-width:0;font-variant-numeric:tabular-nums' },
          l.tool ? l.key : 'Measuring (MMS) and other moves with no tool line',
          where ? el('span', { class: 'text-muted', text: '  · ' + where }) : null),
        on ? el('span', { class: 'tag tag-ok', style: 'padding:0 6px;font-size:10px', text: on.tnum }) : null
      ), function () {
        if (v.hi && v.hi[l.key]) v.hi = null;
        else { v.hi = {}; v.hi[l.key] = true; }
        render();
      }));
    });
    if (!v.legend.length) tlist.appendChild(el('p', { class: 'text-muted', style: 'font-size:12px;margin:0', text: 'This program calls no tools.' }));
    var subLegend = null;

    var notes = (v.res.notes || []).filter(function (n) { return !/^Cutter paths are worked out|^Tool lines run in the order/.test(n); });

    var side = el('div', { style: 'display:grid;gap:var(--space-3);align-content:start;min-width:0' },
      el('div', { class: 'text-muted', style: 'font-size:11px;letter-spacing:.08em;text-transform:uppercase',
        text: (v.subs > 1 && v.legend.some(function (l) { return l.progs.some(function (p) { return p !== own; }); })
          ? 'Tools, with the programs it calls' : 'Tools in this program') + ' · click one to show only its cuts' }),
      tlist, subLegend,
      notes.length ? el('div', { class: 'text-muted', style: 'font-size:11px;max-height:90px;overflow:auto' },
        notes.map(function (n) { return el('div', { text: '• ' + n }); })) : null,
      el('div', { class: 'text-muted', style: 'font-size:11px;letter-spacing:.08em;text-transform:uppercase', text: 'Program' }),
      el('pre', { class: 'prog-listing', style: 'max-height:32vh', text: v.listing }));

    body.appendChild(el('div', { style: 'display:grid;gap:var(--space-3)' }, views,
      el('div', { style: 'display:grid;grid-template-columns:minmax(0,1.6fr) minmax(300px,1fr);gap:var(--space-4);align-items:start' }, plotBox, side),
      el('div', { class: 'text-muted', style: 'font-size:11px', text: 'Cutter paths are worked out here from the program and are approximate; the machine works out its own.' })));
    requestAnimationFrame(drawViewer);
  }

  var title = v.name + (v.prog && v.prog.comment ? ' — ' + v.prog.comment : '') + ' · ' + (job.jobno || 'job') +
    (v.ver ? ' · archived ' + whenText(v.ver.archivedAt) : '');
  return dialogShell('width:min(1320px,100%)', title, body, [
    el('button', { class: 'btn btn-secondary', text: 'Close', onclick: close })
  ]);
}

function viewAxes(view) { return view === 'xz' ? [0, 2] : view === 'yz' ? [1, 2] : [0, 1]; }

function attachPlotEvents(v) {
  if (v.events) return;
  v.events = true;
  var c = v.canvas, drag = null;
  c.addEventListener('wheel', function (e) {
    e.preventDefault();
    var r = c.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    var f = Math.exp(-e.deltaY * 0.0015);
    v.ox = mx - (mx - v.ox) * f; v.oy = my - (my - v.oy) * f; v.s *= f;
    drawViewer();
  }, { passive: false });
  c.addEventListener('mousedown', function (e) { drag = { x: e.clientX, y: e.clientY }; c.style.cursor = 'grabbing'; });
  window.addEventListener('mousemove', function (e) {
    if (!drag || viewer !== v) return;
    v.ox += e.clientX - drag.x; v.oy += e.clientY - drag.y;
    drag = { x: e.clientX, y: e.clientY };
    drawViewer();
  });
  window.addEventListener('mouseup', function () { drag = null; c.style.cursor = 'grab'; });
}

function drawViewer() {
  var v = viewer;
  if (!v || !v.res || !v.canvas.isConnected) return;
  var c = v.canvas, dpr = window.devicePixelRatio || 1;
  var W = c.clientWidth, H = c.clientHeight;
  if (!W || !H) return;
  if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  var g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  var ax = viewAxes(v.view), a = ax[0], b = ax[1];
  var moves = v.res.moves || [];

  if (v.fit) {
    // Fit to the cuts; the long rapids to and from the tool change would
    // otherwise shrink the part to a speck.
    var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    moves.forEach(function (m) {
      if (m.kind !== 'feed') return;
      m.pts.forEach(function (p) { x0 = Math.min(x0, p[a]); x1 = Math.max(x1, p[a]); y0 = Math.min(y0, p[b]); y1 = Math.max(y1, p[b]); });
    });
    if (!isFinite(x0)) { x0 = -1; x1 = 1; y0 = -1; y1 = 1; }
    var pad = 30, sw = Math.max(x1 - x0, 1e-3), sh = Math.max(y1 - y0, 1e-3);
    v.s = Math.min((W - 2 * pad) / sw, (H - 2 * pad) / sh);
    v.ox = W / 2 - (x0 + x1) / 2 * v.s;
    v.oy = H / 2 + (y0 + y1) / 2 * v.s;
    v.fit = false;
  }
  var X = function (p) { return p[a] * v.s + v.ox; }, Y = function (p) { return -p[b] * v.s + v.oy; };

  // axes through program zero
  g.strokeStyle = '#d4d4d7'; g.lineWidth = 1; g.setLineDash([]);
  g.beginPath(); g.moveTo(0, v.oy); g.lineTo(W, v.oy); g.moveTo(v.ox, 0); g.lineTo(v.ox, H); g.stroke();
  g.fillStyle = '#7a7a7d'; g.font = '11px system-ui, sans-serif';
  var names = v.view === 'xz' ? ['X', 'Z'] : v.view === 'yz' ? ['Y', 'Z'] : ['X', 'Y'];
  g.fillText('+' + names[0], W - 22, v.oy - 4); g.fillText('+' + names[1], v.ox + 4, 12);

  function path(m) {
    g.beginPath();
    var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    m.pts.forEach(function (p, i) {
      var x = X(p), y = Y(p);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    });
    // A drill, ream or tap plunges straight down — a point seen from above.
    if (m.kind === 'feed' && x1 - x0 < 1.5 && y1 - y0 < 1.5) {
      g.moveTo(x0 + 3.5, y0);
      g.arc(x0, y0, 3.5, 0, Math.PI * 2);
    }
    g.stroke();
  }
  g.lineWidth = 0.7; g.strokeStyle = 'rgba(90,90,95,.35)'; g.setLineDash([4, 4]);
  moves.forEach(function (m) { if (m.kind === 'rapid') path(m); });
  g.setLineDash([]);
  // greyed-out tools first, so the one picked is drawn on top of them
  [true, false].forEach(function (dimPass) {
    moves.forEach(function (m) {
      if (m.kind !== 'feed') return;
      var k = m._k;
      var dim = !!(v.hi && !v.hi[k]);
      if (dim !== dimPass) return;
      g.lineWidth = dim ? 0.6 : (v.hi ? 2 : 1.3);
      g.strokeStyle = dim ? 'rgba(160,160,165,.35)' : (v.colorOf[k] || '#2f6db5');
      path(m);
    });
  });
}

/* ── dialogs ─────────────────────────────────────────────────────────── */

function dialogShell(widthStyle, titleText, bodyNode, actionNodes) {
  var box = frame((widthStyle || '') + ';background:var(--color-bg)');
  box.className = 'dialog blueprint';
  box.setAttribute('style', (widthStyle || 'width:min(440px,100%)') + ';background:var(--color-bg)');
  box.appendChild(el('div', { class: 'dialog-title', text: titleText }));
  box.appendChild(bodyNode);
  box.appendChild(el('div', { class: 'dialog-actions' }, actionNodes));
  return el('div', { class: 'dialog-backdrop' }, box);
}

/* The photo row inside the tool dialog: a thumbnail that opens full size,
   a file picker, and a remove. */
function photoPicker(d) {
  var has = !!(d.image || d.imageData);

  var thumb = el('div', {
    style: 'width:96px;height:72px;flex:none;border:1px solid var(--color-divider);display:grid;place-items:center;' +
           'overflow:hidden;background:var(--color-surface);font-size:11px;color:color-mix(in srgb, var(--color-text) 45%, transparent)' +
           (has ? ';cursor:zoom-in' : ''),
    text: has ? '' : 'No photo',
    onclick: function () { if (has) set({ dialog: { kind: 'image', tool: d, back: 'tool' } }); }
  });
  if (has) {
    var img = el('img', { style: 'width:100%;height:100%;object-fit:cover' });
    thumb.appendChild(img);
    imageUrl(d).then(function (u) { if (u) img.src = u; });
  }

  var file = el('input', { type: 'file', accept: 'image/*', style: 'display:none',
    onchange: function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      fileToJpegDataUrl(f).then(function (dataUrl) {
        d.imageData = dataUrl;
        render();
      }, function (err) { set({ draftError: err.message }); });
    } });

  return el('div', { style: 'display:flex;align-items:center;gap:var(--space-4);margin-top:var(--space-4);padding-top:var(--space-4);border-top:1px solid var(--color-divider)' },
    thumb,
    el('div', { style: 'display:flex;flex-direction:column;gap:var(--space-2);align-items:flex-start' },
      el('div', { class: 'text-muted', style: 'font-size:12px', text: has ? 'Click the photo to see it full size.' : 'A photo of the tool or its assembly, shown on demand.' }),
      el('div', { style: 'display:flex;gap:var(--space-2)' },
        el('button', { class: 'btn btn-secondary', text: has ? 'Replace photo' : 'Add photo', onclick: function () { file.click(); } }),
        has ? el('button', { class: 'btn btn-ghost', text: 'Remove photo', onclick: function () {
          d.removeImage = d.image || null;
          delete d.imageData;
          d.image = null;
          render();
        } }) : null
      ),
      file
    )
  );
}

/* Full-size photo, plus whatever notes the tool carries. */
function imageDialog() {
  var t = state.dialog.tool;
  var back = state.dialog.back;
  var img = el('img', { style: 'max-width:100%;max-height:60vh;display:block;margin:0 auto;border:1px solid var(--color-divider)' });
  imageUrl(t).then(function (u) {
    if (u) img.src = u;
    else img.replaceWith(el('p', { class: 'text-muted', style: 'font-size:13px;margin:0',
      text: 'The photo could not be loaded from the server.' }));
  });

  var body = el('div', { class: 'dialog-body' }, img);
  if (t.notes) {
    body.appendChild(el('p', { style: 'white-space:pre-wrap;margin:var(--space-4) 0 0;font-size:13px', text: t.notes }));
  }

  return dialogShell('width:min(860px,100%)', [t.tnum, t.desc].filter(Boolean).join(' — '), body, [
    el('button', { class: 'btn btn-secondary', text: 'Print this tool', onclick: function () { printToolCard(t); } }),
    el('button', { class: 'btn btn-secondary', text: 'Close', onclick: function () {
      if (back === 'tool') set({ dialog: { kind: 'tool' } });      // draft is still in state
      else closeDialog();
    } })
  ]);
}

function toolDialog() {
  var d = state.draft;
  if (!d) return null;
  var mill = d.machine !== 'lathe';
  var fields = fieldsFor(d.machine);
  var cols = mill ? 'repeat(auto-fit,minmax(140px,1fr))' : '1fr 1fr 1fr';
  var grid = el('div', { style: 'display:grid;grid-template-columns:' + cols + ';gap:var(--space-3)' });
  var g = mill ? assemblyGeom(d) : null;
  // The assembly owns the gauge length, so the field tracks it keystroke by
  // keystroke instead of waiting for Save — nothing here needs applying.
  var derivedGauge = !!(g && g.ok);
  if (derivedGauge) d.gauge = fmt3(g.gauge);

  fields.forEach(function (f) {
    var control;
    if (f.options) {
      control = select({ class: 'input', 'data-k': 'draft-' + f.k, onchange: function (e) { d[f.k] = e.target.value; render(); } },
        f.options, d[f.k] || (typeof f.options[0] === 'string' ? f.options[0] : f.options[0].value));
    } else if (f.long) {
      control = el('textarea', { class: 'input', style: 'min-height:70px', 'data-k': 'draft-' + f.k,
        placeholder: f.ph || '', value: d[f.k] || '', oninput: function (e) { d[f.k] = e.target.value; } });
    } else if (derivedGauge && f.k === 'gauge') {
      control = el('input', { class: 'input', 'data-k': 'draft-gauge', value: d.gauge, readonly: 'readonly',
        style: 'color:var(--color-neutral-700);cursor:default' });
    } else {
      control = el('input', { class: 'input', 'data-k': 'draft-' + f.k, placeholder: f.ph || '', value: d[f.k] || '',
        oninput: function (e) { d[f.k] = e.target.value; render(); } });
    }
    grid.appendChild(el('div', { class: 'field', style: f.long ? 'grid-column:1/-1' : '' },
      el('label', { text: f.label }), control,
      derivedGauge && f.k === 'gauge'
        ? el('div', { class: 'text-muted', style: 'font-size:11px;margin-top:3px', text: 'From the assembly.' })
        : null));
  });

  var left = el('div', { style: 'display:grid;gap:var(--space-3);align-content:start' }, grid, photoPicker(d));
  var body = el('div', { class: 'dialog-body' });

  if (mill) {
    // auto-fit collapses to one column in a narrow window without needing a
    // media query — this file has no stylesheet hooks beyond the one <style>.
    body.appendChild(el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(330px,1fr));gap:var(--space-6);align-items:start' },
      left, assemblyPanel(d, g)));
  } else {
    body.appendChild(left);
  }

  if (state.draftError) {
    body.appendChild(el('p', { style: 'font-size:13px;color:var(--color-accent-800);margin:var(--space-3) 0 0', text: state.draftError }));
  }

  return dialogShell('width:min(' + (mill ? 1080 : 720) + 'px,100%)',
    d.id ? 'Edit ' + (d.tnum || 'tool') : 'New ' + (d.machine === 'lathe' ? 'lathe' : 'mill') + ' tool', body, [
    el('button', { class: 'btn btn-secondary', text: 'Cancel', onclick: closeDialog }),
    el('button', { class: 'btn btn-primary', text: 'Save tool', onclick: saveTool })
  ]);
}

/* ── the assembly column ─────────────────────────────────────────────────

   Everything in here re-renders on every keystroke, unlike the tool fields on
   the left, because the drawing has to follow the number as it is typed. That
   is safe only because render() restores focus and caret by `data-k` — which
   is also why every input below is keyed on the stage's own uid and never on
   its index: the rows reorder. */

function assemblyOf(d) {
  if (!d.assembly) d.assembly = { stack: [], stickout: '' };
  if (!d.assembly.stack) d.assembly.stack = [];
  return d.assembly;
}

function assemblyPanel(d, g) {
  var asm = d.assembly || { stack: [], stickout: '' };
  g = g || assemblyGeom(d);

  var draw = frame('padding:var(--space-3);background:var(--color-neutral-100);display:flex;justify-content:center');
  draw.appendChild(assemblyDrawing(d, { w: 470, h: 430 }));

  var rows = el('div', { style: 'display:grid;gap:var(--space-2)' });
  (asm.stack || []).forEach(function (e, i) {
    var st = g.stages[i] || {};
    var comp = st.comp;
    var sub = comp
      ? holderKindLabel(comp.kind) + (comp.nose ? ' · ' + comp.nose : '') + ' · ' + fmt3(st.len) + ' proj'
      : 'not in the holder library any more';
    rows.appendChild(el('div', { style: 'display:flex;align-items:center;gap:var(--space-2);border-bottom:1px solid color-mix(in srgb, var(--color-text) 8%, transparent);padding-bottom:var(--space-2)' },
      el('div', { style: 'display:flex;flex-direction:column' },
        el('button', { class: 'btn btn-ghost', style: 'font-size:10px;line-height:1;padding:1px 3px', text: '▲',
          disabled: i === 0, onclick: function () { moveStage(d, i, -1); } }),
        el('button', { class: 'btn btn-ghost', style: 'font-size:10px;line-height:1;padding:1px 3px', text: '▼',
          disabled: i === asm.stack.length - 1, onclick: function () { moveStage(d, i, 1); } })
      ),
      el('div', { style: 'flex:1;min-width:0' },
        el('div', { style: 'font-size:13px;font-weight:600;color:' + (comp ? 'inherit' : 'var(--color-accent-800)'),
          text: (comp ? '' : '⚠ ') + (comp ? comp.name : 'Missing component') }),
        el('div', { class: 'text-muted', style: 'font-size:11px', text: sub })
      ),
      comp ? el('button', { class: 'btn btn-ghost', style: 'font-size:12px', text: 'Edit',
        onclick: function () { set({ dialog: { kind: 'holder', back: 'tool' }, hDraft: cloneHolder(comp), hDraftError: '' }); } }) : null,
      el('button', { class: 'btn btn-ghost', style: 'font-size:12px', text: comp ? 'Swap' : 'Pick',
        onclick: function () { set({ dialog: { kind: 'compPick', back: 'tool', replaceU: e.u } }); } }),
      el('button', { class: 'btn btn-ghost', style: 'font-size:14px', text: '×',
        onclick: function () { asm.stack = asm.stack.filter(function (x) { return x.u !== e.u; }); render(); } })
    ));
  });
  if (!asm.stack.length) {
    /* Telling someone to start with the taper without handing them one is a
       dead end — the tapers in the library go right here, with whatever the
       Holder field already says sorted to the front. */
    var picks = suggestTapers(d);
    rows.appendChild(el('p', { class: 'text-muted', style: 'font-size:12px;margin:0',
      text: picks.length
        ? 'Start with the taper — the holder that goes in the spindle. Then stack anything between it and the cutter.'
        : 'Add a taper to the holder library first — that is the holder that goes in the spindle.' }));
    if (picks.length) {
      var quick = el('div', { style: 'display:flex;flex-wrap:wrap;gap:var(--space-2)' });
      picks.slice(0, 4).forEach(function (x, i) {
        quick.appendChild(el('button', {
          class: i === 0 && x.score > 0 ? 'btn btn-primary' : 'btn btn-secondary',
          style: 'font-size:12px',
          text: x.h.name,
          onclick: function () { assemblyOf(d).stack = [{ u: uid(), ref: x.h.id }]; render(); }
        }));
      });
      rows.appendChild(quick);
      if (picks[0].score > 0) {
        rows.appendChild(el('div', { class: 'text-muted', style: 'font-size:11px',
          text: 'First one matches the Holder field.' }));
      }
    }
  }

  function numField(label, key, ph, hint) {
    return el('div', { class: 'field' },
      el('label', { text: label }),
      el('input', { class: 'input', 'data-k': 'asm-' + key, placeholder: ph, value: asm[key] == null ? '' : asm[key],
        oninput: function (e) { assemblyOf(d)[key] = e.target.value; render(); } }),
      hint ? el('div', { class: 'text-muted', style: 'font-size:11px;margin-top:3px', text: hint }) : null);
  }

  var readout = el('div', { style: 'display:grid;gap:var(--space-1);font-size:13px' });
  if (g.ok) {
    readout.appendChild(el('div', {},
      el('span', { class: 'text-muted', style: 'font-size:11px;letter-spacing:.08em;text-transform:uppercase', text: 'Gauge length ' }),
      el('b', { style: 'font-variant-numeric:tabular-nums', text: fmt3(g.gauge) }),
      el('span', { class: 'text-muted', style: 'font-size:11px', text: '  = ' + fmt3(g.holderFront) + ' holder + ' + fmt3(g.stickout) + ' stickout' })
    ));
  }
  g.warn.forEach(function (m) {
    readout.appendChild(el('div', { style: 'font-size:12px;color:var(--color-accent-800)', text: '⚠ ' + m }));
  });

  return el('div', { style: 'display:grid;gap:var(--space-3);align-content:start' },
    el('div', { class: 'text-muted', style: 'font-size:11px;letter-spacing:.12em;text-transform:uppercase', text: 'Assembly' }),
    draw,
    readout,
    rows,
    el('div', { style: 'display:flex;gap:var(--space-2);flex-wrap:wrap' },
      el('button', { class: 'btn btn-secondary', style: 'font-size:12px', text: '+ Add component',
        onclick: function () { set({ dialog: { kind: 'compPick', back: 'tool', replaceU: null } }); } }),
      asm.stack.length ? el('button', { class: 'btn btn-ghost', style: 'font-size:12px', text: 'Clear stack',
        onclick: function () { d.assembly = { stack: [], stickout: asm.stickout }; render(); } }) : null
    ),
    el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:var(--space-3)' },
      [numField('Stickout', 'stickout', '1.500', 'Tip to the holder face.'),
       numField('Shank ⌀', 'shankDia', String(d.dia || '0.500'), 'Blank = the tool ⌀.')]
        .concat(cutterFields(d, g, numField)))
  );
}

/* A chamfer, dovetail, lollipop or T-slot cutter needs a couple of numbers a
   plain endmill does not — asking for them only when the Type calls for them
   keeps the panel from turning into a form. */
function cutterFields(d, g, numField) {
  var k = g.cut ? g.cut.kind : 'plain';
  var D = num(d.dia);
  function dflt(x) { return D > 0 ? fmt3(D * x) : ''; }
  var out = [];

  if (k === 'chamfer') {
    out.push(numField('Included angle', 'angle', '90', 'Degrees.'));
    out.push(numField('Tip flat ⌀', 'tipDia', '0.060', 'The flat on the point.'));
  } else if (k === 'dovetail') {
    out.push(numField('Included angle', 'angle', '60', 'Degrees.'));
    out.push(numField('Head height', 'headLen', dflt(0.40), 'Depth of the cutting head.'));
    out.push(numField('Neck ⌀', 'neckDia', dflt(0.60), 'Above the head.'));
  } else if (k === 'disc') {
    out.push(numField('Head height', 'headLen', dflt(0.25), 'Thickness of the disc.'));
    out.push(numField('Neck ⌀', 'neckDia', dflt(0.50), 'Behind the disc.'));
  } else if (k === 'lolli') {
    out.push(numField('Neck ⌀', 'neckDia', dflt(0.50), 'Behind the ball.'));
  } else if (k === 'face') {
    out.push(numField('Lead angle', 'lead', '45', 'Degrees. 90 = square shoulder.'));
    out.push(numField('Insert height', 'insH', dflt(0.10), 'How far up the corner the edge runs.'));
    out.push(numField('Body height', 'bodyH', dflt(0.35), 'Cutter body, tip to arbor face.'));
    out.push(numField('Arbor ⌀', 'arborDia', dflt(0.40), 'The pilot it mounts on.'));
  } else if (k === 'bull') {
    out.push(numField('Corner radius', 'cornerRad', dflt(0.15), 'On each corner.'));
    out.push(numField('Neck ⌀', 'neckDia', '', 'Only if it is necked down.'));
  } else if (k === 'drill') {
    out.push(numField('Point angle', 'angle', '118', 'Degrees included.'));
    out.push(numField('Neck ⌀', 'neckDia', '', 'Only if it is necked down.'));
  } else if (k === 'probe') {
    out.push(numField('Stylus ball ⌀', 'styDia', dflt(0.25), 'The ruby.'));
    out.push(numField('Stylus length', 'styLen', dflt(1.20), 'Body face to ball centre.'));
  } else if (k === 'reamer') {
    out.push(numField('Lead angle', 'angle', '45', 'The chamfer at the nose.'));
    out.push(numField('Neck ⌀', 'neckDia', '', 'Only if it is necked down.'));
  } else {
    out.push(numField('Neck ⌀', 'neckDia', '', 'Only if the tool is necked down.'));
  }

  if (k === 'dovetail' || k === 'disc' || k === 'lolli' || k === 'chamfer') {
    out.push(numField('Neck length', 'neckLen', '', 'Blank = up to the holder.'));
  }
  return out;
}

/* Tapers, best guess first: whatever the tool's free-text Holder field
   already names is almost always the one wanted. */
function suggestTapers(d) {
  var words = String(d.holder || '').toLowerCase().split(/[^a-z0-9.]+/).filter(function (w) { return w.length > 1; });
  return state.holders
    .filter(function (h) { return h.kind === 'taper'; })
    .map(function (h) {
      var hay = [h.name, h.taper, h.nose].join(' ').toLowerCase();
      var score = 0;
      words.forEach(function (w) { if (hay.indexOf(w) >= 0) score++; });
      return { h: h, score: score };
    })
    .sort(function (a, b) { return b.score - a.score || String(a.h.name).localeCompare(String(b.h.name)); });
}

function moveStage(d, i, dir) {
  var st = assemblyOf(d).stack;
  var j = i + dir;
  if (j < 0 || j >= st.length) return;
  var tmp = st[i]; st[i] = st[j]; st[j] = tmp;
  render();
}

/* The component picker — a second dialog over the tool dialog. state.draft is
   left alone, so coming back lands exactly where you were. */
function compPickDialog() {
  var replaceU = state.dialog.replaceU;
  var d = state.draft;
  var q = state.pickSearchH.trim().toLowerCase();
  var list = state.holders.filter(function (h) {
    return !q || [h.name, h.kind, h.taper, h.nose, h.vendor, h.partno].some(function (v) {
      return String(v || '').toLowerCase().indexOf(q) >= 0;
    });
  });
  // What the stage above hands off decides what fits — sorted to the top,
  // never hidden. Shops adapt things the library has never heard of.
  var stack = (d && d.assembly && d.assembly.stack) || [];
  var idx = replaceU ? stack.map(function (x) { return x.u; }).indexOf(replaceU) : stack.length;
  var above = idx > 0 ? holderById(stack[idx - 1].ref) : null;
  var wantMount = above ? String(above.nose || '') : '';
  list = list.slice().sort(function (a, b) {
    var fa = wantMount && String(a.nose || '') === wantMount ? 0 : 1;
    var fb = wantMount && String(b.nose || '') === wantMount ? 0 : 1;
    if (idx === 0) { fa = a.kind === 'taper' ? 0 : 1; fb = b.kind === 'taper' ? 0 : 1; }
    return fa - fb || String(a.name).localeCompare(String(b.name));
  });

  var rows = el('div', { style: 'display:grid;gap:var(--space-2);max-height:46vh;overflow:auto' });
  list.forEach(function (h) {
    rows.appendChild(el('div', { style: 'display:flex;align-items:center;gap:var(--space-3);border-bottom:1px solid color-mix(in srgb, var(--color-text) 8%, transparent);padding-bottom:var(--space-2)' },
      el('div', { style: 'flex:1;min-width:0' },
        el('div', { style: 'font-size:13px;font-weight:600', text: h.name }),
        el('div', { class: 'text-muted', style: 'font-size:11px',
          text: holderKindLabel(h.kind) + (h.taper ? ' · ' + h.taper : '') + (h.nose ? ' → ' + h.nose : '') +
            ' · ' + fmt3(compLength(h)) + ' proj' })
      ),
      el('button', { class: 'btn btn-secondary', style: 'font-size:12px', text: replaceU ? 'Use' : 'Add',
        onclick: function () {
          var asm = assemblyOf(d);
          if (replaceU) {
            asm.stack = asm.stack.map(function (x) { return x.u === replaceU ? { u: x.u, ref: h.id } : x; });
          } else {
            asm.stack = asm.stack.concat([{ u: uid(), ref: h.id }]);
          }
          set({ dialog: { kind: 'tool' }, pickSearchH: '' });
        } })
    ));
  });
  if (!list.length) {
    rows.appendChild(el('p', { class: 'text-muted', style: 'font-size:13px;margin:0', text: 'Nothing matches. Add it to the holder library first.' }));
  }

  var body = el('div', { class: 'dialog-body', style: 'display:grid;gap:var(--space-3)' },
    el('input', { class: 'input', 'data-k': 'pickSearchH', placeholder: 'Search the holder library',
      value: state.pickSearchH, oninput: function (e) { set({ pickSearchH: e.target.value }); } }),
    rows);

  return dialogShell('width:min(560px,100%)', replaceU ? 'Swap component' : 'Add a component', body, [
    el('button', { class: 'btn btn-ghost', text: 'New holder…', onclick: function () {
      set({ dialog: { kind: 'holder', back: 'compPick' }, hDraft: blankHolder(), hDraftError: '' });
    } }),
    el('button', { class: 'btn btn-secondary', text: 'Cancel', onclick: function () { set({ dialog: { kind: 'tool' }, pickSearchH: '' }); } })
  ]);
}

function saveTool() {
  var d = state.draft;
  if (!d) return;
  if (!String(d.tnum || '').trim()) {
    return set({ draftError: 'Give the tool a T-number — it is how every job refers to it.' });
  }
  var clash = state.tools.some(function (t) {
    return t.machine === d.machine && t.id !== d.id &&
      String(t.tnum).trim().toLowerCase() === String(d.tnum).trim().toLowerCase();
  });
  if (clash) return set({ draftError: d.tnum + ' is already taken in the ' + d.machine + ' sequence.' });
  var now = d.id && toolById(d.id);
  if (d.id && toJson(now) !== d._base) {
    d._base = toJson(now);
    return set({ draftError: now ? 'Someone else changed this tool while you had it open. Save again to replace their version, or Cancel to keep it.'
      : 'Someone else deleted this tool. Save again to bring it back.' });
  }

  var saved = cloneTool(d);
  delete saved.removeImage;
  if (saved.machine !== 'lathe') {
    var ag = assemblyGeom(saved);
    if (ag.ok) saved.gauge = fmt3(ag.gauge);
  }
  if (!saved.image) delete saved.image;

  if (d.id && now) {
    state.tools = state.tools.map(function (t) { return t.id === d.id ? saved : t; });
  } else {
    saved.id = d.id || uid();
    state.tools = state.tools.concat([saved]);
  }
  markTools();
  // Started from a MISSING row: the new tool goes straight onto that job.
  var into = state.dialog && state.dialog.addToJob && jobById(state.dialog.addToJob);
  if (into && !d.id) {
    into.tools = (into.tools || []).concat([{ toolId: saved.id, note: '' }]);
    markJob(into.id);
  }
  set({ dialog: null, draft: null, draftError: '' });
}

function usageDialog() {
  var tool = state.tools.filter(function (t) { return t.id === state.dialog.toolId; })[0];
  var jobs = tool ? usage(tool.id) : [];
  var table = el('table', { class: 'table' },
    el('thead', {}, el('tr', {}, ['Job / WO', 'Machine', 'Last run', ''].map(function (h) { return el('th', { text: h }); })))
  );
  var tbody = el('tbody');
  jobs.forEach(function (j) {
    tbody.appendChild(clickable(el('tr', {},
      el('td', { style: 'font-variant-numeric:tabular-nums', text: j.jobno || '(untitled)' }),
      el('td', { class: 'text-muted', text: j.machine || '—' }),
      el('td', { class: 'text-muted', style: 'font-variant-numeric:tabular-nums', text: j.lastRun || '—' }),
      el('td', { style: 'text-align:right' }, el('button', { class: 'btn btn-ghost', text: 'Open setup', onclick: function () { openJob(j.id); } }))
    ), function () { openJob(j.id); }));
  });
  table.appendChild(tbody);
  var body = el('div', { class: 'dialog-body' }, table);
  if (!jobs.length) {
    body.appendChild(el('p', { class: 'text-muted', style: 'font-size:13px;margin:var(--space-4) 0 0', text: 'This tool is not on any job yet.' }));
  }
  var title = tool ? tool.tnum + ' — used in ' + jobs.length + ' job' + (jobs.length === 1 ? '' : 's') : '';
  return dialogShell('width:min(680px,100%)', title, body, [
    el('button', { class: 'btn btn-secondary', text: 'Close', onclick: closeDialog })
  ]);
}

function conflictDialog() {
  var c = conflict || { label: 'this record' };
  var body = el('div', { class: 'dialog-body' },
    el('p', { text: c.label.charAt(0).toUpperCase() + c.label.slice(1) + ' was changed on another machine while you were editing it.' }),
    el('p', { style: 'margin:0', text: 'Keep mine overwrites their version with yours. Take theirs discards your unsaved edits and loads their copy.' })
  );
  return dialogShell('width:min(520px,100%)', 'Changed by someone else', body, [
    el('button', { class: 'btn btn-secondary', text: 'Take theirs', onclick: resolveTakeTheirs }),
    el('button', { class: 'btn btn-primary', text: 'Keep mine', onclick: resolveKeepMine })
  ]);
}

function confirmDialog() {
  var d = state.dialog;
  return dialogShell('width:min(440px,100%)', d.title, el('div', { class: 'dialog-body', text: d.body }), [
    el('button', { class: 'btn btn-secondary', text: 'Cancel', onclick: closeDialog }),
    el('button', { class: 'btn ' + (/^(Delete|Remove)/.test(d.okLabel || '') ? 'btn-destroy' : 'btn-primary'), text: d.okLabel || 'OK', onclick: function () { if (d.action) d.action(); } })
  ]);
}

/* ══════════════════════════════════════════════════════════════════════
   Render — full rebuild, with focus and caret preserved across renders
   ══════════════════════════════════════════════════════════════════ */



/* ══════════════════════════════════════════════════════════════════════
   Boot
   ══════════════════════════════════════════════════════════════════ */
