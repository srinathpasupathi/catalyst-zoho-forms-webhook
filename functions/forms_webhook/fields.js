'use strict';

// The allow-list: parameter name in the payload mapping of Zoho Forms -> column and its length.
// Everything else that arrives is ignored and counted.
const FIELDS = {
  entry_id: { column: 'entry_id', max: 60 }, // the Unique ID field of the form. Without it, equal content counts as the same entry
  name: { column: 'person_name', max: 120, required: true },
  email: { column: 'email', max: 150 },
  topic: { column: 'topic', max: 80 },
  message: { column: 'message_text', max: 2000 }
};

const isPlain = (value) => value === null || ['string', 'number', 'boolean'].includes(typeof value);

// Returns { row, ignored } or { problems }. Problems name our own fields only, never a value or an unknown name.
function toRow(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { problems: ['expected_an_object'] };
  const row = {}, problems = [];
  for (const [name, { column, max, required }] of Object.entries(FIELDS)) {
    const value = Object.hasOwn(input, name) ? input[name] : null;
    if (!isPlain(value)) { problems.push(`${name}_must_be_text`); continue; }
    const text = String(value ?? '').normalize('NFC').replace(/\u0000/g, '').trim();
    if (!text && required) problems.push(`${name}_is_missing`);
    // Not cut: half a message would look complete.
    else if (text.length > max) problems.push(`${name}_is_too_long`);
    else if (text) row[column] = text;
  }
  if (problems.length) return { problems };
  return { row, ignored: Object.keys(input).filter((name) => !Object.hasOwn(FIELDS, name)).length };
}

module.exports = { FIELDS, toRow };
