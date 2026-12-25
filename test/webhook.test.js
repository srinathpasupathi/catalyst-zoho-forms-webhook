'use strict';

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const { inspect } = require('util');
const { startFake } = require('./fake-catalyst');
const schema = require('./schema');
const webhook = require('../functions/forms_webhook');

const FORMS = 'made-up-forms-key-for-this-test-01234', READ = 'made-up-read-key-for-this-test-567890';
const ENTRY = { entry_id: 'REQ-0001', name: 'Ada Example', email: 'ada@example.com', topic: 'Delivery', message: 'Where is my "blue mug"?\nThanks' };
let fake, server, url, rows;
const logs = [];

before(async () => {
  fake = await startFake(schema);
  rows = fake.tables.FormEntries;
  for (const name of ['log', 'error']) console[name] = (...parts) => logs.push(parts.map((p) => (typeof p === 'string' ? p : inspect(p))).join(' '));
  server = http.createServer((req, res) => { Object.assign(req.headers, fake.catalystHeaders); return webhook(req, res); });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${server.address().port}`;
});
after(() => { fake.stop(); server.closeAllConnections(); server.close(); });
beforeEach(() => {
  Object.assign(process.env, { FORMS_KEY: FORMS, READ_KEY: READ });
  rows.length = fake.calls.length = logs.length = 0;
  fake.before = fake.after = null;
});

async function post(entry, { key = FORMS, raw, type = 'application/json', path = '' } = {}) {
  const res = await fetch(url + path, { method: 'POST', headers: { 'content-type': type, ...(key && { 'x-forms-key': key }) }, body: raw ?? JSON.stringify(entry) });
  return { status: res.status, body: await res.json() };
}
async function list(path = '', key = READ) {
  const res = await fetch(url + path, { headers: key ? { 'x-read-key': key } : {} });
  return { status: res.status, body: await res.json() };
}

test('an entry becomes one row', async () => {
  assert.deepEqual(await post(ENTRY), { status: 201, body: { saved: true, ignored: 0, same_entry_by: 'entry_id' } });
  const { ROWID, entry_key, received_at, ...row } = rows[0];
  assert.deepEqual(row, { entry_id: 'REQ-0001', person_name: 'Ada Example', email: 'ada@example.com', topic: 'Delivery', message_text: ENTRY.message });
  assert.match(entry_key, /^[0-9a-f]{64}$/);
  assert.ok(Math.abs(Date.now() - received_at) < 5_000);
});

test('the same entry sent again gives 200 and no second row', async () => {
  await post(ENTRY);
  assert.deepEqual(await post({ ...ENTRY, topic: 'Changed' }), { status: 200, body: { saved: false, ignored: 0, same_entry_by: 'entry_id' } });
  assert.deepEqual(rows.map((row) => row.topic), ['Delivery']);
});

test('twenty at the same moment: one is saved, all get a 2xx', async () => {
  const all = await Promise.all(Array.from({ length: 20 }, () => post(ENTRY)));
  assert.equal(all.filter(({ status }) => status === 201).length, 1);
  assert.equal(all.filter(({ status }) => status === 200).length, 19);
  assert.equal(rows.length, 1);
});

test('without an ID, equal content is one entry, also twenty at once', async () => {
  const { entry_id, ...content } = ENTRY;
  const all = await Promise.all(Array.from({ length: 20 }, () => post(content)));
  assert.equal(all.filter(({ status }) => status === 201).length, 1);
  assert.deepEqual(await post({ ...content, entry_id: ' ' }), { status: 200, body: { saved: false, ignored: 0, same_entry_by: 'content' } });
  assert.match(rows[0].entry_key, /^none-[0-9a-f]{59}$/);
  assert.equal((await post({ ...content, message: 'Another' })).status, 201);
  // The same text in another field is another entry, and so is the same content with an ID.
  assert.equal((await post({ name: 'Bo', topic: 'x' })).status, 201);
  assert.equal((await post({ name: 'Bo', email: 'x' })).status, 201);
  assert.equal((await post(ENTRY)).status, 201);
  assert.equal(rows.length, 5);
});

test('a person called null is saved', async () => {
  assert.equal((await post({ entry_id: 'null', name: 'null' })).status, 201);
  assert.equal(rows[0].person_name, 'null');
});

test('entries of the same millisecond are all in the list, once each', async () => {
  for (let i = 1; i <= 130; i++) rows.push({ ROWID: String(i), entry_key: String(i), entry_id: `E-${i}`, person_name: 'P', received_at: i <= 5 ? '900' : '1000' });
  const seen = [];
  let path = '';
  do {
    const { body } = await list(path);
    seen.push(...body.entries.map((entry) => entry.entry_id));
    path = body.next_before && `?before=${body.next_before}`;
  } while (path);
  assert.deepEqual(seen, Array.from({ length: 130 }, (_, i) => `E-${130 - i}`));
});

test('IDs that differ only in upper and lower case are two entries', async () => {
  await post({ ...ENTRY, entry_id: 'a1' });
  assert.equal((await post({ ...ENTRY, entry_id: 'A1' })).status, 201);
  assert.equal(rows.length, 2);
});

test('unknown fields are counted, and neither stored, returned nor logged', async () => {
  const { status, body } = await post({ ...ENTRY, card_number: '4111-secret', nested: { a: 'hidden' }, entry_key: 'x', ROWID: '1' });
  assert.deepEqual([status, body], [201, { saved: true, ignored: 4, same_entry_by: 'entry_id' }]);
  assert.deepEqual(logs, ['Ignored 4 unknown fields']);
  assert.ok(!/secret|hidden/.test(JSON.stringify(rows)));
});

test('no key, a wrong key, the read key or a key in the address gets 401', async () => {
  for (const key of [null, 'wrong', READ, FORMS.toUpperCase()]) assert.equal((await post(ENTRY, { key })).status, 401);
  assert.equal((await post(ENTRY, { key: null, path: `?x-forms-key=${FORMS}` })).status, 401);
  assert.equal(fake.calls.length, 0);
});

test('missing, short or equal keys in the settings close both routes', async () => {
  for (const keys of [{ FORMS_KEY: '' }, { FORMS_KEY: 'short' }, { READ_KEY: '' }, { READ_KEY: FORMS }]) {
    Object.assign(process.env, { FORMS_KEY: FORMS, READ_KEY: READ }, keys);
    assert.deepEqual([(await post(ENTRY)).status, (await list()).status], [500, 500]);
  }
  assert.equal(fake.calls.length, 0);
});

test('a wrong shape gets a clear 4xx that names the field, not the value', async () => {
  for (const raw of ['no json', '']) assert.equal((await post(null, { raw })).status, 400);
  for (const raw of ['[]', 'null', '"text"']) assert.deepEqual((await post(null, { raw })).body.problems, ['expected_an_object']);
  const { status, body } = await post({ entry_id: ' ', email: { a: 1 }, topic: 'x'.repeat(81), message: ['secret'] });
  assert.equal(status, 422);
  assert.deepEqual(body.problems, ['name_is_missing', 'email_must_be_text', 'topic_is_too_long', 'message_must_be_text']);
  assert.equal((await post(null, { raw: 'entry_id=1&name=a', type: 'application/x-www-form-urlencoded' })).status, 415);
  assert.equal((await post({ ...ENTRY, message: 'x'.repeat(100_001) })).status, 413);
  assert.equal(rows.length, 0);
});

test('empty optional fields are left out, and numbers become text', async () => {
  assert.equal((await post({ entry_id: 17, name: 'Bo', email: '', topic: null })).status, 201);
  assert.deepEqual([rows[0].entry_id, 'email' in rows[0], 'topic' in rows[0]], ['17', false, false]);
});

test('a busy Data Store is tried again, then gets 503, and a later push works', async () => {
  let n = 0;
  fake.before = () => (n++ < 1 ? 'busy' : undefined);
  assert.equal((await post(ENTRY)).status, 201);
  fake.before = () => 'busy';
  assert.deepEqual(await post({ ...ENTRY, entry_id: 'REQ-0002' }), { status: 503, body: { error: 'busy' } });
  fake.before = null;
  assert.equal((await post({ ...ENTRY, entry_id: 'REQ-0002' })).status, 201);
});

test('a failed insert is an error, not a silent yes, and the log has no values', async () => {
  fake.before = (call) => (call.path.endsWith('/row') ? 'busy' : undefined);
  assert.equal((await post(ENTRY)).status, 503);
  fake.before = (call) => (call.path.endsWith('/row') ? 'broken' : undefined);
  assert.equal((await post(ENTRY)).status, 500);
  const all = logs.join('\n');
  assert.ok(logs.length > 0 && !/Ada|ada@|mug|fake-admin-token/.test(all) && !all.includes(FORMS), all);
});

test('the list needs its own key and gives the newest first, in pages', async () => {
  for (const key of [null, 'wrong', FORMS]) assert.equal((await list('', key)).status, 401);
  for (let i = 1; i <= 70; i++) rows.push({ ROWID: String(i), entry_key: String(i), entry_id: `E-${i}`, person_name: 'P', received_at: String(1000 + i) });
  const first = await list();
  assert.equal(first.body.entries.length, 50);
  assert.equal(first.body.entries[0].entry_id, 'E-70');
  assert.ok(!('entry_key' in first.body.entries[0]) && !('ROWID' in first.body.entries[0]));
  const second = await list(`?before=${first.body.next_before}`);
  assert.equal(second.body.entries.length, 20);
  assert.equal(second.body.next_before, null);
  assert.equal((await list('?before=1%20OR%201')).status, 400);
});

test('other methods get 405', async () => {
  assert.equal((await fetch(url, { method: 'PUT', body: 'x' })).status, 405);
});
