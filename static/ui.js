/* The screens: sidebar, dashboard, lists, the job page, and render(). */
'use strict';

var PAGE = 100;

var ICONS = {
  dash: '<path d="M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10"/>',
  jobs: '<path d="M9 4h6v3H9zM7 5H5v16h14V5h-2M8 12h8M8 16h5"/>',
  tools: '<path d="M10 3h4v7l-2 2-2-2zM10 12v6l2 3 2-3v-6"/>',
  holders: '<path d="M6 3h12l-2 8H8zM7 11h10v3H7zM10 14h4v7h-4z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/>',
  print: '<path d="M7 9V3h10v6M7 18H4V9h16v9h-3M7 14h10v7H7z"/>',
  copy: '<path d="M9 9h11v11H9zM5 15H4V4h11v1"/>',
  back: '<path d="M15 5l-7 7 7 7"/>'
};

function icon(name) {
  var s = el('span', { class: 'icon', 'aria-hidden': 'true' });
  s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICONS[name] + '</svg>';
  return s;
}

function iconButton(name, label, onClick, extra) {
  return el('button', { class: 'btn btn-icon ' + (extra || ''), title: label, 'aria-label': label, onclick: onClick }, icon(name));
}

function button(label, kind, onClick, attrs) {
  return el('button', Object.assign({ class: 'btn btn-' + kind, text: label, onclick: onClick }, attrs || {}));
}

function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

/* Look-ups rebuilt once per render, so long lists stay quick. */
var memo = {};
function toolById(id) {
  if (memo.from !== state.tools) { memo.from = state.tools; memo.tools = new Map(); state.tools.forEach(function (t) { memo.tools.set(t.id, t); }); }
  return memo.tools.get(id);
}
function usage(toolId) {
  if (!memo.usage) {
    memo.usage = new Map();
    state.jobs.forEach(function (j) {
      (j.tools || []).forEach(function (x) {
        var list = memo.usage.get(x.toolId);
        if (!list) memo.usage.set(x.toolId, list = []);
        if (list[list.length - 1] !== j) list.push(j);
      });
    });
  }
  return memo.usage.get(toolId) || [];
}

/* Every word typed must appear somewhere in the values. */
function matches(query, values) {
  var hay = values.map(function (v) { return String(v || ''); }).join(' ').toLowerCase();
  return String(query || '').toLowerCase().split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
}

/* ── shared pieces ───────────────────────────────────────────────────── */

function pageHead(title, sub, actions) {
  return el('div', { class: 'page-head' },
    el('div', {}, el('h1', { text: title }), sub ? el('p', { class: 'sub', text: sub }) : null),
    el('div', { class: 'actions' }, actions || []));
}

function card(attrs) {
  var a = Object.assign({}, attrs || {});
  a.class = 'card-box ' + (a.class || '');
  var node = el('div', a);
  for (var i = 1; i < arguments.length; i++) {
    [].concat(arguments[i]).forEach(function (k) { if (k) node.appendChild(k); });
  }
  return node;
}

function empty(title, hint, action) {
  return el('div', { class: 'empty' }, el('strong', { text: title }), hint ? el('span', { text: hint }) : null, action || null);
}

var searchTimer = null;
function searchBox(key, placeholder) {
  return el('input', { class: 'input search', type: 'search', 'data-k': key, placeholder: placeholder, 'aria-label': placeholder,
    value: state[key] || '', oninput: function (e) {
      state[key] = e.target.value;
      state.limits = {};
      clearTimeout(searchTimer);
      searchTimer = setTimeout(render, 150);   // redraw once the typing pauses
    } });
}

/* The first PAGE rows, then "Show more". */
function paged(list, key) {
  var limit = (state.limits && state.limits[key]) || PAGE;
  return {
    rows: list.slice(0, limit),
    more: list.length > limit ? el('div', { class: 'more' },
      el('span', { class: 'text-muted', text: 'Showing ' + limit + ' of ' + list.length }),
      button('Show ' + Math.min(PAGE, list.length - limit) + ' more', 'secondary', function () {
        state.limits = Object.assign({}, state.limits);
        state.limits[key] = limit + PAGE;
        render();
      })) : null
  };
}

function table(headings, rows) {
  return el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
    el('thead', {}, el('tr', {}, headings.map(function (h) { return el('th', { text: h }); }))),
    el('tbody', {}, rows)));
}

/* A row that opens on click or Enter. */
function openRow(cells, fn) {
  var tr = clickable(el('tr', { tabindex: '0' }, cells), fn);
  tr.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target === tr) fn(); });
  return tr;
}

function jobStatus(chk) {
  if (chk.missing.length) return el('span', { class: 'tag tag-missing', text: plural(chk.missing.length, 'tool') + ' missing' });
  if (chk.any) return el('span', { class: 'tag tag-ok', text: 'Tools complete' });
  return el('span', { class: 'text-muted', text: 'No programs' });
}

function jobTable(jobs, withDelete) {
  var headings = ['Job / WO', 'Rev', 'Machine', 'Tools', 'Status', 'Last run'];
  if (withDelete) headings.push('');
  return table(headings, jobs.map(function (j) {
    return openRow([
      el('td', {}, el('strong', { text: j.jobno || '(untitled)' })),
      el('td', { text: j.rev || '—' }),
      el('td', { text: j.machine || '—' }),
      el('td', { class: 'num', text: String((j.tools || []).length) }),
      el('td', {}, jobStatus(programCheck(j))),
      el('td', { class: 'num', text: j.lastRun || '—' }),
      withDelete ? el('td', { class: 'row-actions' },
        iconButton('trash', 'Delete ' + (j.jobno || 'job'), function () { confirmDeleteJob(j); }, 'btn-danger')) : null
    ], function () { openJob(j.id); });
  }));
}

/* ── sidebar ─────────────────────────────────────────────────────────── */

function goTo(view, extra) {
  state.limits = {};
  set(Object.assign({ view: view }, extra || {}));
  window.scrollTo(0, 0);
}

function statusInfo() {
  if (!net.online) return { cls: 'err', text: 'Offline — not saved' };
  if (net.error) return { cls: 'err', text: 'Not saved' };
  if (conflicts.length || net.rejected) return { cls: 'warn', text: 'Needs attention' };
  if (!net.loaded) return { cls: '', text: 'Loading…' };
  if (net.saving || pendingOps().length) return { cls: 'warn', text: 'Saving…' };
  return { cls: 'ok', text: 'All changes saved' };
}

function paintStatus() {
  var box = document.querySelector('.status');
  if (!box) return;
  var s = statusInfo();
  box.querySelector('.dot').className = 'dot ' + s.cls;
  box.querySelector('.status-text').textContent = s.text;
}

function header() {
  function link(label, ico, current, go) {
    var a = el('a', { href: '#', class: 'side-link', onclick: function (e) { e.preventDefault(); go(); } }, icon(ico), el('span', { text: label }));
    if (current) a.setAttribute('aria-current', 'page');
    return a;
  }
  var openType = state.view === 'job' && jobById(state.jobId) ? machineTypeOf(jobById(state.jobId)) : null;
  var links = [link('Dashboard', 'dash', state.view === 'dash', function () { goTo('dash'); })];
  visibleTypes().forEach(function (t) {
    links.push(link(t.label + ' jobs', 'jobs', (state.view === 'jobs' && state.jobType === t.value) || openType === t.value,
      function () { goTo('jobs', { jobType: t.value, jobSearch: '', jobMachine: '' }); }));
  });
  visibleRegistries().forEach(function (g) {
    links.push(link(registryLabel(g) + ' tools', 'tools', state.view === 'tools' && state.machineType === g,
      function () { goTo('tools', { machineType: g, search: '', toolType: '' }); }));
  });
  if (visibleRegistries().indexOf('mill') >= 0) {
    links.push(link('Holders', 'holders', state.view === 'holders', function () { goTo('holders', { holderSearch: '' }); }));
  }
  links.push(link('Settings', 'settings', state.view === 'settings', function () { goTo('settings'); }));

  var s = statusInfo();
  return el('aside', { class: 'side' },
    el('div', { class: 'brand' },
      el('span', { class: 'brand-name', text: state.settings.shopName || 'Machine shop' }),
      el('span', { class: 'brand-sub', text: state.settings.subtitle || 'Tool Master' })),
    el('nav', { class: 'side-nav' }, links),
    el('div', { class: 'status', role: 'status' }, el('span', { class: 'dot ' + s.cls }), el('span', { class: 'status-text', text: s.text })));
}

function banner() {
  if (net.outdated && !net.error && !net.rejected) {
    return el('div', { class: 'banner info', role: 'status' }, el('span', { text: 'A new version of Tool Master is installed.' }),
      button('Reload', 'primary', function () { flushNow().then(function () { location.reload(); }); }));
  }
  var msg = net.error || net.rejected;
  return msg ? el('div', { class: 'banner', role: 'alert', text: msg + (net.online ? '' : ' Keep this page open; it will retry.') }) : null;
}

/* ── dashboard ───────────────────────────────────────────────────────── */

var CHECK_RECENT = 200;

function viewDash() {
  var stats = visibleTypes().map(function (t) {
    return { label: t.label + ' jobs', n: jobsOfType(t.value).length, go: function () { goTo('jobs', { jobType: t.value, jobSearch: '', jobMachine: '' }); } };
  }).concat(visibleRegistries().map(function (g) {
    return { label: registryLabel(g) + ' tools', n: state.tools.filter(function (t) { return t.machine === g; }).length,
      go: function () { goTo('tools', { machineType: g, search: '', toolType: '' }); } };
  }));
  var newest = state.jobs.slice().reverse();
  var attention = newest.slice(0, CHECK_RECENT).filter(function (j) { return programCheck(j).missing.length; });

  return el('div', {},
    pageHead('Dashboard', '', [button('+ New job', 'primary', function () { newJob(defaultType()); })]),
    el('div', { class: 'stats' }, stats.map(function (s) {
      return el('button', { class: 'stat', onclick: s.go }, el('span', { class: 'stat-n', text: String(s.n) }), el('span', { class: 'stat-label', text: s.label }));
    })),
    attention.length ? el('section', {},
      el('h2', { text: 'Needs attention' }),
      el('p', { class: 'sub', text: 'Jobs whose programs call for a tool that is not on the setup' +
        (state.jobs.length > CHECK_RECENT ? ' (newest ' + CHECK_RECENT + ' jobs checked).' : '.') }),
      card({}, jobTable(attention.slice(0, 10), false))) : null,
    el('section', {},
      el('h2', { text: 'Recent jobs' }),
      card({}, newest.length ? jobTable(newest.slice(0, 8), false)
        : empty('No jobs yet', 'Add your machines in Settings, then create a job.'))));
}

/* ── jobs list ───────────────────────────────────────────────────────── */

function chip(label, on, fn, attrs) {
  return el('button', Object.assign({ class: 'chip', text: label, 'aria-pressed': on ? 'true' : 'false', onclick: fn }, attrs || {}));
}

function viewJobs() {
  var mt = state.jobType;
  var machines = state.machines.filter(function (m) { return m.type === mt; });
  if (state.jobMachine && !machines.some(function (m) { return m.name === state.jobMachine; })) state.jobMachine = '';
  var all = jobsOfType(mt).reverse();
  var list = all.filter(function (j) {
    return (!state.jobMachine || j.machine === state.jobMachine) &&
      matches(state.jobSearch, [j.jobno, j.rev, j.machine, j.notes].concat((j.programs || []).map(function (p) { return p.name + ' ' + (p.comment || ''); })));
  });
  var p = paged(list, 'jobs');
  var label = typeLabel(mt).toLowerCase();

  return el('div', {},
    pageHead(jobsPageTitle(mt), plural(all.length, 'job'), [
      toolingFor(mt) !== 'lathe' ? button('Receive from machine…', 'secondary', function () { openReceive('', state.jobMachine); }) : null,
      button('+ New ' + label + ' job', 'primary', function () { newJob(mt); })
    ].filter(Boolean)),
    el('div', { class: 'filters' },
      searchBox('jobSearch', 'Search job number, program, notes'),
      machines.length > 1 ? [{ name: '', label: 'All machines' }].concat(machines.map(function (m) { return { name: m.name, label: m.name }; })).map(function (m) {
        return chip(m.label, state.jobMachine === m.name, function () { state.limits = {}; set({ jobMachine: m.name }); }, { 'data-machine-filter': m.name });
      }) : null),
    card({}, list.length ? jobTable(p.rows, true)
      : all.length ? empty('No jobs match', 'Try fewer words, or show all machines.')
      : empty('No ' + label + ' jobs yet', 'Create the first one, then pick its tools.')),
    p.more);
}

/* ── tools ───────────────────────────────────────────────────────────── */

function newTool(mt) {
  set({ dialog: { kind: 'tool' }, draftError: '',
    draft: { id: null, machine: mt, tnum: '', desc: '', type: mt === 'lathe' ? LATHE_TYPES[0] : MILL_TYPES[0], hand: 'Right' } });
}

function editTool(t) { set({ dialog: { kind: 'tool' }, draft: cloneTool(t), draftError: '' }); }

function viewTools() {
  var mt = state.machineType, lathe = mt === 'lathe';
  var showVendor = state.settings.showVendor !== false;
  var all = state.tools.filter(function (t) { return t.machine === mt; });
  var types = Array.from(new Set(all.map(function (t) { return t.type; }).filter(Boolean))).sort();
  if (state.toolType && types.indexOf(state.toolType) < 0) state.toolType = '';
  var list = sortTools(all).filter(function (t) {
    return (!state.toolType || t.type === state.toolType) &&
      matches(state.search, [t.tnum, t.desc, t.type, t.dia, t.vendor, t.partno, t.material, t.holder, t.mz]);
  });
  var p = paged(list, 'tools');
  var other = fieldsFor(mt).filter(function (f) {
    return ['tnum', 'desc', 'type', 'partno', 'notes', 'vendor'].indexOf(f.k) < 0;
  });

  var headings = lathe ? ['Tool', 'Type', 'Details', 'Photo', 'Used in', '']
    : ['Tool', 'Type', 'Size', 'Mazatrol', 'Holder', 'Used in', ''];

  var rows = p.rows.map(function (t) {
    var used = usage(t.id);
    var maker = showVendor ? [t.vendor, t.partno].filter(Boolean).join(' · ') : '';
    var cells = [
      el('td', {}, el('div', { class: 'tool-cell' },
        el('span', { class: 'tnum', text: t.tnum }),
        el('div', {}, el('strong', { text: t.desc || '—' }), maker ? el('div', { class: 'minor', text: maker }) : null))),
      el('td', { text: t.type || '—' })
    ];
    if (lathe) {
      cells.push(el('td', { class: 'minor', text: other.map(function (f) { return t[f.k] ? f.label + ' ' + t[f.k] : ''; }).filter(Boolean).join(' · ') || '—' }),
        el('td', {}, toolPhotoButton(t)));
    } else {
      var mz = mzOf(t);
      cells.push(
        el('td', { class: 'num' },
          el('div', { text: t.dia ? '⌀' + t.dia : '—' }),
          el('div', { class: 'minor', text: [t.flutes ? t.flutes + ' fl' : '', t.foc ? t.foc + ' LOC' : '', t.material].filter(Boolean).join(' · ') })),
        el('td', { class: 'num', text: mz && mz.name ? mzText(mz) : '—' }),
        el('td', {}, el('div', { class: 'holder-cell' },
          assemblyGeom(t).stages.length ? assemblyCell(t) : null,
          el('span', { class: 'minor', text: t.holder || (assemblyGeom(t).stages.length ? '' : '—') }))));
    }
    cells.push(
      el('td', {}, used.length ? button(plural(used.length, 'job'), 'ghost', function () { set({ dialog: { kind: 'usage', toolId: t.id } }); })
        : el('span', { class: 'text-muted', text: '—' })),
      el('td', { class: 'row-actions' },
        iconButton('print', 'Print ' + t.tnum, function () { printToolCard(t); }),
        iconButton('trash', 'Delete ' + t.tnum, function () { confirmDeleteTool(t); }, 'btn-danger')));
    return openRow(cells, function () { editTool(t); });
  });

  return el('div', {},
    pageHead(registryLabel(mt) + ' tools', plural(all.length, 'tool') + '. A T-number means the same tool on every ' + (lathe ? 'lathe' : 'mill') + '.', [
      button('Print list', 'secondary', function () { printLibrary(mt, list); }),
      button('+ Add tool', 'primary', function () { newTool(mt); })
    ]),
    el('div', { class: 'filters' },
      searchBox('search', 'Search T-number, description, size, vendor'),
      types.length > 1 ? select({ class: 'input type-filter', 'data-k': 'toolType', 'aria-label': 'Tool type', onchange: function (e) { state.limits = {}; set({ toolType: e.target.value }); } },
        [{ value: '', label: 'All types' }].concat(types), state.toolType || '') : null),
    card({}, list.length ? table(headings, rows)
      : all.length ? empty('No tools match', 'Try fewer words, or show all types.')
      : empty('No tools yet', 'Add the first tool and give it its T-number.')),
    p.more);
}

/* ── holders ─────────────────────────────────────────────────────────── */

function editHolder(h) { set({ dialog: { kind: 'holder' }, hDraft: h, hDraftError: '' }); }

function viewHolders() {
  var list = state.holders.filter(function (h) {
    return matches(state.holderSearch, [h.name, holderKindLabel(h.kind), h.taper, h.nose, h.vendor, h.partno]);
  }).sort(function (a, b) {
    return String(a.kind).localeCompare(String(b.kind)) || String(a.name).localeCompare(String(b.name));
  });
  var p = paged(list, 'holders');
  var rows = p.rows.map(function (h) {
    var used = assemblyUsage(h.id);
    return openRow([
      el('td', {}, el('strong', { text: h.name }), el('div', { class: 'minor', text: [h.vendor, h.partno].filter(Boolean).join(' · ') })),
      el('td', { text: holderKindLabel(h.kind) }),
      el('td', { text: h.taper || '—' }),
      el('td', { text: h.nose || '—' }),
      el('td', { class: 'num', text: fmt3(compLength(h)) }),
      el('td', { class: 'num', text: used.length ? plural(used.length, 'tool') : '—' }),
      el('td', { class: 'row-actions' },
        iconButton('copy', 'Duplicate ' + h.name, function () {
          var c = cloneHolder(h); c.id = uid(); c.name = h.name + ' (copy)'; delete c._base;
          editHolder(c);
        }),
        iconButton('trash', 'Delete ' + h.name, function () { confirmDeleteHolder(h); }, 'btn-danger'))
    ], function () { editHolder(cloneHolder(h)); });
  });
  return el('div', {},
    pageHead('Holders', 'Tapers, extensions and collets, measured once and stacked onto any tool. Shipped sizes are nominal; check them against the crib.', [
      button('Print list', 'secondary', function () { printHolders(list); }),
      button('+ Add holder', 'primary', function () { editHolder(blankHolder()); })
    ]),
    el('div', { class: 'filters' }, searchBox('holderSearch', 'Search name, taper, vendor')),
    card({}, list.length ? table(['Name', 'Kind', 'Taper', 'Accepts', 'Projection', 'Used on', ''], rows)
      : empty(state.holders.length ? 'No holders match' : 'No holders yet', 'Add the taper that goes in the spindle first.')),
    p.more);
}

/* ── job page ────────────────────────────────────────────────────────── */

function addJobTool(job, toolId) {
  patchJob(job.id, { tools: (job.tools || []).concat([{ toolId: toolId, note: '' }]) });
}

function missingAlert(job, chk) {
  if (!chk.missing.length) return null;
  return el('div', { class: 'alert' },
    el('h3', { text: plural(chk.missing.length, 'tool') + ' the programs need ' + (chk.missing.length === 1 ? 'is' : 'are') + ' not on this setup' }),
    chk.missing.map(function (e) {
      var t = e.inReg;
      return el('div', { class: 'alert-row' },
        el('div', {}, el('strong', { text: mzText(e.pt) }), el('div', { class: 'minor', text: e.progs.join(' · ') })),
        el('div', { class: 'minor', text: t ? 'In the registry: ' + t.tnum + ' — ' + t.desc : 'Not in the tool registry yet' }),
        t ? button('+ Add ' + t.tnum, 'primary', function () { addJobTool(job, t.id); })
          : button('Create tool…', 'secondary', function () {
            set({ dialog: { kind: 'tool', addToJob: job.id }, draftError: '', draft: {
              machine: 'mill', tnum: '', desc: mzText(e.pt), type: typeForMz(e.pt.name), dia: e.pt.nom, mz: e.pt.name, mzSfx: e.pt.sfx } });
          }));
    }));
}

function jobToolsTab(job, chk, jobType) {
  var tooling = toolingFor(jobType);
  var picked = new Set((job.tools || []).map(function (x) { return x.toolId; }));

  var rows = (job.tools || []).map(function (x, i) {
    var t = toolById(x.toolId);
    return el('tr', {},
      el('td', {}, el('div', { class: 'tool-cell' },
        el('span', { class: 'tnum', text: t ? t.tnum : '—' }),
        el('div', {},
          t ? el('button', { class: 'linklike', text: t.desc || t.tnum, title: 'Open tool', onclick: function () { editTool(t); } }) : el('strong', { text: 'Removed tool' }),
          el('div', { class: 'minor', text: t ? spec(t) : '' }),
          chk.any && t && !chk.used[t.id] && t.machine !== 'lathe' ? el('span', { class: 'tag tag-muted', text: 'not in program' }) : null))),
      el('td', {}, t ? toolPhotoButton(t) : null),
      el('td', { class: 'note-cell' }, el('input', { class: 'input', 'data-k': 'note-' + x.toolId, 'aria-label': 'Setup note', placeholder: 'e.g. 1.25 stickout', value: x.note || '',
        oninput: function (e) {
          var v = e.target.value;
          patchJob(job.id, { tools: jobById(job.id).tools.map(function (y, k) { return k === i ? Object.assign({}, y, { note: v }) : y; }) });
        } })),
      el('td', { class: 'row-actions' }, iconButton('trash', 'Remove from this setup', function () {
        patchJob(job.id, { tools: job.tools.filter(function (y, k) { return k !== i; }) });
      }, 'btn-danger')));
  });

  var found = sortTools(state.tools.filter(function (t) { return tooling === 'both' || t.machine === tooling; }))
    .filter(function (t) { return !picked.has(t.id) && matches(state.pickSearch, [t.tnum, t.desc, t.type, t.dia, t.vendor, t.mz]); });
  var p = paged(found, 'pick');

  return el('div', { class: 'job-cols' },
    el('section', {},
      el('h2', { text: 'On this setup' }),
      card({}, rows.length ? table(['Tool', 'Photo', 'Setup note', ''], rows) : empty('No tools yet', 'Add them from the list of available tools.'))),
    el('section', {},
      el('h2', { text: 'Add tools' }),
      card({ class: 'picker' },
        searchBox('pickSearch', 'Search available tools'),
        el('div', { class: 'pick-list', 'data-scroll': 'pick' },
          p.rows.map(function (t) {
            return el('div', { class: 'pick-row' },
              el('span', { class: 'tnum', text: t.tnum }),
              el('div', { class: 'grow' }, el('div', { text: t.desc }), el('div', { class: 'minor', text: spec(t) })),
              button('+ Add', 'secondary', function () { addJobTool(job, t.id); }, { 'aria-label': 'Add ' + t.tnum }));
          }),
          found.length ? null : empty(state.pickSearch ? 'No tools match' : 'Nothing left to add'),
          p.more))));
}

function jobDetailsTab(job) {
  function field(label, key, ph) {
    return el('div', { class: 'field' }, el('label', { text: label }),
      el('input', { class: 'input', 'data-k': 'job-' + key, value: job[key] || '', placeholder: ph || '',
        oninput: function (e) { var o = {}; o[key] = e.target.value; patchJob(job.id, o); } }));
  }
  return card({ class: 'pad' },
    el('div', { class: 'form-grid' },
      field('Job / work order #', 'jobno', 'WO-1042'),
      field('Rev', 'rev', 'C'),
      jobMachineField(job),
      el('div', { class: 'field' }, el('label', { text: 'Last run' }),
        el('div', { class: 'inline' },
          el('input', { class: 'input', 'data-k': 'job-lastRun', type: 'date', value: job.lastRun || '', onchange: function (e) { patchJob(job.id, { lastRun: e.target.value }); } }),
          button('Today', 'secondary', function () { patchJob(job.id, { lastRun: today() }); })))),
    el('div', { class: 'field' }, el('label', { text: 'Setup notes' }),
      el('textarea', { class: 'input', 'data-k': 'job-notes', rows: '6', placeholder: 'Workholding, datum, stickouts, anything the next operator needs.',
        value: job.notes || '', oninput: function (e) { patchJob(job.id, { notes: e.target.value }); } })),
    el('div', {}, button('Delete this job', 'danger', function () { confirmDeleteJob(job); })));
}

function viewJob() {
  var job = jobById(state.jobId);
  if (!job) return viewJobs();
  var jobType = machineTypeOf(job);
  var chk = programCheck(job);
  var tab = state.jobTab || 'tools';
  var tabs = [
    ['tools', 'Tools', (job.tools || []).length],
    ['programs', 'Programs', (job.programs || []).length],
    ['photos', 'Photos', (job.photos || []).length],
    ['details', 'Details']
  ];
  var body = tab === 'programs' ? programsPanel(job, chk)
    : tab === 'photos' ? photosPanel(job)
    : tab === 'details' ? jobDetailsTab(job)
    : jobToolsTab(job, chk, jobType);

  return el('div', {},
    button('‹ ' + typeLabel(jobType) + ' jobs', 'ghost', function () { goTo('jobs', { jobType: jobType }); }, { class: 'btn btn-ghost back' }),
    el('div', { class: 'page-head' },
      el('div', {},
        el('div', { class: 'title-row' }, el('h1', { text: [job.jobno || 'New job', job.rev ? 'Rev ' + job.rev : ''].filter(Boolean).join(' ') }), jobStatus(chk)),
        el('p', { class: 'sub', text: [job.machine || 'No machine', job.lastRun ? 'last run ' + job.lastRun : '', job.notes || ''].filter(Boolean).join(' · ') })),
      el('div', { class: 'actions' }, button('Print setup sheet', 'primary', function () { printSheetFor(job); }))),
    missingAlert(job, chk),
    el('div', { class: 'tabs', role: 'tablist' }, tabs.map(function (t) {
      return el('button', { class: 'tab', role: 'tab', 'aria-selected': tab === t[0] ? 'true' : 'false', onclick: function () { set({ jobTab: t[0] }); } },
        t[1], t.length > 2 ? el('span', { class: 'count', text: String(t[2]) }) : null);
    })),
    body);
}

/* ── render ──────────────────────────────────────────────────────────── */

var root = document.getElementById('app');
var lastDialog = null;

/* The whole page is rebuilt each time; focus, caret and scroll positions in
   the lists and dialogs are carried across. */
function render() {
  if (!net.loaded) {
    root.textContent = '';
    root.appendChild(el('div', { class: 'loading' }, el('p', { text: net.error || 'Loading…' })));
    return;
  }
  memo = {};
  var active = document.activeElement;
  var key = active && active.dataset ? active.dataset.k : null;
  var selStart = null, selEnd = null;
  if (key && typeof active.selectionStart === 'number') { selStart = active.selectionStart; selEnd = active.selectionEnd; }
  var scrolls = {};
  root.querySelectorAll('[data-scroll]').forEach(function (n) { scrolls[n.dataset.scroll] = n.scrollTop; });

  var reg = currentRegistry();
  if (state.view === 'tools') { if (!reg) state.view = 'dash'; else state.machineType = reg; }
  if (state.view === 'holders' && visibleRegistries().indexOf('mill') < 0) state.view = 'dash';
  if (state.view === 'jobs' && !typeByValue(state.jobType)) state.jobType = defaultType();
  if (conflict && !state.dialog) state.dialog = { kind: 'conflict' };

  var views = { tools: viewTools, holders: viewHolders, jobs: viewJobs, job: viewJob, settings: viewSettings, dash: viewDash };
  var main = el('main', { class: 'main' }, banner(), (views[state.view] || viewDash)());
  var shell = el('div', { class: 'shell' }, header(), main);

  if (state.dialog) {
    var dialogs = { tool: toolDialog, holder: holderDialog, compPick: compPickDialog, usage: usageDialog, image: imageDialog,
      conflict: conflictDialog, program: programDialog, send: sendDialog, receive: receiveDialog, newJob: newJobDialog, jobPhoto: jobPhotoDialog };
    var dlg = (dialogs[state.dialog.kind] || confirmDialog)();
    if (dlg) {
      var box = dlg.querySelector('.dialog');
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      box.dataset.scroll = 'dialog-' + state.dialog.kind;
      shell.appendChild(dlg);
    }
  }
  document.body.classList.toggle('has-dialog', !!state.dialog);

  root.textContent = '';
  root.appendChild(shell);

  root.querySelectorAll('[data-scroll]').forEach(function (n) { if (scrolls[n.dataset.scroll]) n.scrollTop = scrolls[n.dataset.scroll]; });
  if (key) {
    var next = root.querySelector('[data-k="' + key + '"]');
    if (next) {
      next.focus({ preventScroll: true });
      if (selStart !== null && typeof next.setSelectionRange === 'function') {
        try { next.setSelectionRange(selStart, selEnd); } catch (e) { /* date inputs */ }
      }
    }
  }
}

/* Escape closes a dialog, except where it would throw away typing. */
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape' || !state.dialog) return;
  if (['confirm', 'usage', 'program', 'send', 'jobPhoto'].indexOf(state.dialog.kind) >= 0) closeDialog();
});

render();
startSync();
