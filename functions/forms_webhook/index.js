'use strict';

const { createHash, timingSafeEqual } = require('crypto');
const { describe, OwnError } = require('./errors');
const { FIELDS, toRow } = require('./fields');
const { openStore, isBusy } = require('./store');

const MAX_BODY_BYTES = 100_000; // limits of this example
const LIST_ROWS = 50;

const sha256 = (text) => createHash('sha256').update(text);

// Zoho Forms may only write and you may only read, so there are two keys.
function keyIsRight(sent, name) {
  const { FORMS_KEY, READ_KEY } = process.env;
  if (!(FORMS_KEY?.length >= 32 && READ_KEY?.length >= 32 && FORMS_KEY !== READ_KEY)) throw new OwnError('FORMS_KEY and READ_KEY have to be two different keys of at least 32 characters');
  return typeof sent === 'string' && timingSafeEqual(sha256(sent).digest(), sha256(process.env[name]).digest());
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= MAX_BODY_BYTES) chunks.push(chunk);
  }
  return size > MAX_BODY_BYTES ? null : Buffer.concat(chunks).toString('utf8');
}

// What makes an entry the same one. A hash, because a unique column tells upper from lower case and ZCQL does not.
// Without an ID it is the content of all our fields, so two people who send exactly the same become one row.
// The hash of an ID never starts with "none-", because it has only the characters 0-9 and a-f.
function keyOf(row) {
  if (row.entry_id) return sha256(row.entry_id).digest('hex');
  const content = Object.values(FIELDS).map(({ column }) => row[column] ?? null);
  return `none-${sha256(JSON.stringify(content)).digest('hex').slice(0, 59)}`;
}

function reply(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function receive(req, res, body) {
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return reply(res, 415, { error: 'send_application_json' });
  if (body === null) return reply(res, 413, { error: 'body_too_large' });
  let input;
  try { input = JSON.parse(body); } catch { return reply(res, 400, { error: 'invalid_json' }); }
  const { row, ignored, problems } = toRow(input);
  if (problems) return reply(res, 422, { error: 'wrong_fields', problems });

  row.entry_key = keyOf(row);
  row.received_at = Date.now();
  const saved = await (await openStore(req)).save(row);
  if (ignored) console.log(`Ignored ${ignored} unknown fields`);
  return reply(res, saved ? 201 : 200, { saved, ignored, same_entry_by: row.entry_id ? 'entry_id' : 'content' });
}

async function list(req, res) {
  const { searchParams } = new URL(req.url, 'http://local');
  // A time, or the next_before of the page before: a time and a ROWID, because entries can share a millisecond.
  const before = searchParams.get('before') ?? String(Date.now() + 60_000);
  if (!/^\d{1,16}(_\d{1,19})?$/.test(before)) return reply(res, 400, { error: 'wrong_before' });
  const [time, rowid] = before.split('_');
  const rows = await (await openStore(req)).list({ time, rowid, limit: LIST_ROWS });
  const last = rows.length === LIST_ROWS ? rows.at(-1) : null;
  return reply(res, 200, { entries: rows.map(({ ROWID, ...entry }) => entry), next_before: last && `${last.received_at}_${last.ROWID}` });
}

module.exports = async (req, res) => {
  try {
    const body = await readBody(req);
    if (req.method === 'POST') return keyIsRight(req.headers['x-forms-key'], 'FORMS_KEY') ? await receive(req, res, body) : reply(res, 401, { error: 'wrong_key' });
    if (req.method === 'GET') return keyIsRight(req.headers['x-read-key'], 'READ_KEY') ? await list(req, res) : reply(res, 401, { error: 'wrong_key' });
    return reply(res, 405, { error: 'use_post_or_get' });
  } catch (err) {
    console.error('Request failed', describe(err));
    return reply(res, isBusy(err) ? 503 : 500, { error: isBusy(err) ? 'busy' : 'internal_error' });
  }
};
