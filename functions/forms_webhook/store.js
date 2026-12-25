'use strict';

const { setTimeout: sleep } = require('timers/promises');
const { zcAuth } = require('@zcatalyst/auth');
const { Datastore } = require('@zcatalyst/datastore');
const { FIELDS } = require('./fields');
const { OwnError } = require('./errors');

const TABLE = 'FormEntries';
const isBusy = (err) => Boolean(err) && (Number(err.statusCode) === 429 || /TOO_MANY_REQUESTS/.test(String(err.code)));

async function openStore(req) {
  // Admin scope, because Zoho Forms is not a signed-in Catalyst user. The key was checked before this.
  // Always pass the app to the service class, so calls run with the scope you chose.
  const app = await zcAuth.init(req, { scope: 'admin' });
  const db = new Datastore(app);

  async function patiently(call) {
    for (let n = 1; ; n++) {
      try { return await call(); } catch (err) {
        if (!isBusy(err) || n === 3) throw err;
        await sleep(150 * n * (0.5 + Math.random()));
      }
    }
  }

  return {
    // Returns true for a new row, false if the entry is there already. entry_key is unique.
    async save(row) {
      if (!/^([0-9a-f]{64}|none-[0-9a-f]{59})$/.test(row.entry_key)) throw new OwnError('Unexpected entry key');
      try {
        await patiently(() => db.table(TABLE).insertRow(row));
        return true;
      } catch (err) {
        // Is it there already, or did the insert fail? Look, and trust only the row.
        const found = await patiently(() => db.executeZCQLQuery(`SELECT ROWID FROM ${TABLE} WHERE entry_key = '${row.entry_key}'`));
        if (!found.length) throw err;
        return false;
      }
    },
    // Newest first. With a rowid, first the rest of the entries with the same time, then the older ones.
    async list({ time, rowid, limit }) {
      const columns = ['ROWID', ...Object.values(FIELDS).map(({ column }) => column), 'received_at'].join(', ');
      const select = async (where, count) => (await patiently(() => db.executeZCQLQuery(
        `SELECT ${columns} FROM ${TABLE} WHERE ${where} ORDER BY received_at DESC, ROWID DESC LIMIT 1, ${count}`))).map((row) => row[TABLE]);
      const rows = rowid ? await select(`received_at = ${BigInt(time)} AND ROWID < ${BigInt(rowid)}`, limit) : [];
      if (rows.length < limit) rows.push(...await select(`received_at < ${BigInt(time)}`, limit - rows.length));
      return rows;
    }
  };
}

module.exports = { openStore, isBusy };
