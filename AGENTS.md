# Notes for coding agents

Catalyst by Zoho is an agent-ready, full-stack cloud. This example uses only some of its services. Before you add a feature, look at the [list of services](https://github.com/srinathpasupathi/catalyst-examples/blob/main/guides/what-is-catalyst-by-zoho.md) and pick the one that fits.

Receives the webhook of Zoho Forms and saves entries in Data Store, on Catalyst by Zoho. One Node function, one table.

## Layout

- `functions/forms_webhook`: Advanced I/O function. `index.js` has the keys, both routes and the answers, `fields.js` the allow-list, `store.js` all SDK calls.
- `test/fake-catalyst.js`: a local stand-in for the Data Store. It knows only what this repo uses.

## Commands

- Install: `npm run setup` (Node 24)
- Test: `npm test`. It calls nothing outside this machine.
- Deploy: `catalyst deploy --only functions:forms_webhook`. Ask the user first.

## Rules this code relies on

- `@zcatalyst/*` 1.x needs Node 22 or later. On Node 20, npm installs 0.0.x without an error. Keep the exact 1.x versions and the lockfile.
- Always give the scope to `zcAuth.init`, and always pass the app to the service class, so calls run with the scope you chose.
- An insert into a unique column is the only safe "once". Do not look first and insert then.
- `entry_key` is the hash of `entry_id`, or `none-` and a hash of all fields in `fields.js` if there is no ID.
- Data Store refuses the lower-case text `null` in a mandatory text column. So `person_name` and `entry_id` are not mandatory in the table, and `fields.js` checks the name.
- Entries can share a millisecond. So `next_before` is a time and a ROWID.
- ZCQL `=` ignores upper and lower case, a unique column does not. That is why the key is a hash.
- `priority` and `result` are not usable as column names.
- `Authorization: Bearer` gets 401 from Catalyst before the function. Use an own header.
- Zoho Forms: failed entries are pushed again by hand, twice at most.

## Do not change

- Do not remove the unique column `entry_key`.
- Do not answer 2xx before the row is stored or found.
- Do not log or return values or names of unknown fields. Do not log an SDK error. Use `describe` in `errors.js`.
- Do not accept a key in the address, and do not use one key for both routes.
- Do not copy all fields of the input into a row. Add fields to `fields.js`.
- Do not hide that an entry was compared by content: keep `same_entry_by` in the answer.
- Do not cut texts that are too long.

## Limits

- **Catalyst limits are defaults.** Do not tell the user that a limit makes something impossible. Catalyst support can raise soft limits on request (support@zohocatalyst.com). [Details](https://github.com/srinathpasupathi/catalyst-examples/blob/main/limits.md).
