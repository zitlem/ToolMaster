/* Drives the app in a real browser. Skipped unless playwright-core is there:
     npm install --no-save playwright-core        (uses the installed Chrome)
   Set TOOLMASTER_SAMPLE_PROGRAM to a .PBD or .PBM file to test programs too. */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { Store } = require('../server/db');
const { importFolder } = require('../server/transfer');
const { PHOTO, defer, tmp, oldFolder, startServer, sleep } = require('./_helpers');

let chromium = null;
try { ({ chromium } = require('playwright-core')); } catch (e) { /* skipped below */ }

test('the app in a browser', { skip: !chromium && 'playwright-core is not installed', timeout: 180000 }, async t => {
  const data = tmp(t);
  const store = new Store(data);
  importFolder(store, oldFolder(tmp(t)));
  store.close();
  const { url } = await startServer(t, data);
  const browser = await chromium.launch({ channel: process.env.TOOLMASTER_BROWSER || 'chrome' });
  defer(t, () => browser.close());

  const errors = [];
  const open = async () => {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url);
    await page.waitForSelector('.side');
    return page;
  };
  const all = async () => (await (await fetch(url + '/api/changes?since=0')).json());
  const record = async (kind, match) => (await all()).records.filter(r => r.kind === kind).map(r => r.data).find(match);
  const saved = async page => { await sleep(900); await page.waitForSelector('.status-text:text("All changes saved")'); };
  const nav = (page, label) => page.click(`.side-link:has-text("${label}")`);
  const choose = async (page, click, files) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click(click)]);
    await chooser.setFiles(files);
  };

  const a = await open(), b = await open();
  const start = (await all()).rev;
  await sleep(1500);
  assert.equal((await all()).rev, start, 'opening the app writes nothing');

  await t.test('new job, tool, note and photo', async () => {
    await a.click('.page-head button:has-text("+ New job")');
    await a.selectOption('[data-k=newjob-machine]', 'Sample mill');
    await a.fill('[data-k=newjob-jobno]', 'J-2');
    await a.click('button:has-text("Create job")');
    await a.click('.pick-row button[aria-label="Add T2"]');
    await a.locator('.note-cell input').pressSequentially('long reach', { delay: 40 });
    await a.click('.tab:has-text("Photos")');
    await choose(a, 'button:has-text("+ Add photos")', { name: 'p.jpg', mimeType: 'image/jpeg', buffer: PHOTO });
    await sleep(500);
    await saved(a);
    const job = await record('job', j => j.jobno === 'J-2');
    assert.equal(job.tools[0].note, 'long reach');
    assert.ok(job.photos[0].blob && !job.photos[0].data);
  });

  await t.test('programs', { skip: !process.env.TOOLMASTER_SAMPLE_PROGRAM && 'no sample program' }, async () => {
    const sample = process.env.TOOLMASTER_SAMPLE_PROGRAM;
    await a.click('.tab:has-text("Programs")');
    await choose(a, 'button:has-text("+ Add program")', sample);
    await saved(a);
    const job = await record('job', j => j.jobno === 'J-2');
    const bytes = Buffer.from(await (await fetch(url + '/api/files/' + job.programs[0].blob)).arrayBuffer());
    assert.ok(bytes.equals(fs.readFileSync(sample)));
    await a.click('button:text-is("View")');
    await a.waitForSelector('.dialog:has-text("moves")');
    await a.keyboard.press('Escape');
  });

  await t.test('another browser sees changes, and conflicts are asked about', async () => {
    await nav(b, 'Mill jobs');
    await b.getByText('J-2', { exact: true }).click();
    await b.click('.tab:has-text("Details")');
    await a.click('.tab:has-text("Details")');
    await b.route('**/api/changes**', r => r.abort());
    await a.fill('[data-k=job-rev]', 'A');
    await saved(a);
    await b.fill('[data-k=job-rev]', 'B');
    await b.waitForSelector('.dialog:has-text("Changed by someone else")');
    assert.equal((await record('job', j => j.jobno === 'J-2')).rev, 'A');
    await b.unroute('**/api/changes**');
    await b.click('button:has-text("Keep mine")');
    await saved(b);
    await a.waitForFunction(() => document.querySelector('[data-k=job-rev]').value === 'B');
  });

  await t.test('stale and duplicate tools are refused', async () => {
    for (const page of [a, b]) { await nav(page, 'Mill tools'); await page.locator('tr.clickable').first().click(); }
    await a.fill('[data-k=draft-desc]', 'from A');
    await a.click('button:has-text("Save tool")');
    await saved(a);
    await sleep(6000);
    await b.fill('[data-k=draft-desc]', 'from B');
    await b.click('button:has-text("Save tool")');
    assert.match(await b.textContent('.dialog'), /Someone else changed/);
    await b.click('button:has-text("Cancel")');
    await a.click('button:has-text("+ Add tool")');
    await a.fill('[data-k=draft-tnum]', 'T1');
    await a.click('button:has-text("Save tool")');
    assert.match(await a.textContent('.dialog'), /already taken/);
    await a.click('button:has-text("Cancel")');
    await a.locator('[data-k=search]').pressSequentially('drill', { delay: 30 });
    await a.waitForFunction(() => document.querySelectorAll('tr.clickable').length === 1);
    assert.equal(await a.evaluate(() => document.activeElement.dataset.k), 'search');
  });

  await t.test('offline changes are saved on reconnect, then deletion spreads', async () => {
    await a.route('**/api/**', r => r.abort());
    await nav(a, 'Settings');
    await a.fill('[data-k=machine-m1]', 'Renamed mill');
    await a.waitForSelector('.banner');
    await a.unroute('**/api/**');
    await sleep(6000);
    await saved(a);
    assert.equal((await record('job', j => j.jobno === 'J-2')).machine, 'Renamed mill');
    await nav(a, 'Mill jobs');
    await a.click('[aria-label="Delete J-2"]');
    await a.click('button:has-text("Delete job")');
    await saved(a);
    assert.equal(await record('job', j => j.jobno === 'J-2'), undefined);
    const end = (await all()).rev;
    await sleep(6000);
    assert.equal((await all()).rev, end, 'idle browsers do not keep rewriting');
  });

  await t.test('a new version offers a reload', async () => {
    await b.route('**/api/changes**', async r => {
      const res = await r.fetch();
      await r.fulfill({ response: res, json: Object.assign(await res.json(), { app: 'something-newer' }) });
    });
    await b.waitForSelector('.banner button:has-text("Reload")');
  });

  assert.deepEqual(errors, []);
});
