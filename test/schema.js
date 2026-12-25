'use strict';

// The table from the README.
module.exports = {
  FormEntries: {
    entry_key: { max: 64, unique: true, mandatory: true }, entry_id: { max: 60 }, person_name: { max: 120 },
    email: { max: 150 }, topic: { max: 80 }, message_text: { max: 10000 }, received_at: { type: 'int', mandatory: true }
  }
};
