# Test results

Measured on 25 December 2026 in the Development environment of a Catalyst project in the India data center, with a Node.js 24 function. All people were made up, with addresses at example.com.

**Zoho Forms was not part of the test.** A script sent the entries as a POST with flat JSON and a header of its own, as the Zoho Forms help describes it. How a real webhook looks can differ in details.

## Once is once

| Sent | Result |
|---|---|
| The same entry again, also with another topic | 200, still one row with the first topic |
| The same entry 20 times at once, three rounds | One row each time. One call got 201, 15 or 16 got 200, and 3 or 4 got 429 from Catalyst before the code ran |
| The same without an ID, three rounds | One row each time. One call got 201, 14 or 15 got 200, and 4 or 5 got that 429 |
| Without an ID, then with a blank ID | One row |
| Without an ID, one text changed | A second row |
| The same content without an ID and then with one | Two rows |
| `a1` and `A1` | Two rows |

An entry without an ID was stored with an `entry_key` that begins with `none-`, and the answer had `"same_entry_by":"content"`.

## Keys

| Request | Answer |
|---|---|
| POST with the key for Forms, GET with the key for reading | 201, 200 |
| POST without a key, with a wrong one, the reading key, or one character short | 401 |
| POST with the right key in the address only | 401 |
| GET without a key, with a wrong one, or with the key for Forms | 401 |

## Wrong shapes

| Sent | Answer |
|---|---|
| No JSON, or an empty body | 400 |
| A list, `null` | 422 `expected_an_object` |
| No name, an object as email, a topic of 81 characters, a list as message | 422 with the names of the four fields |
| Name as an object with a first and last name | 422 `name_must_be_text` |
| Message of 2,001 characters | 422, not cut |
| 100 KB and 900 KB | 413 |
| Form encoding, or no content type | 415 |
| Five fields that are not on the list, among them `ROWID` and `entry_key` | 201 with `"ignored":5`. None of the values was stored |
| A list of objects, as for a subform | Ignored and counted |
| `PUT` | 405 |

## Text

These were stored and read back unchanged: SQL, HTML, a formula, quotes and backslashes, `\r\n`, a tab, Czech, German, Japanese, Arabic, Tamil and emoji, a message of 2,000 characters with only quotes and backslashes, one with 1,000 emoji, and `null` in every field. A `u` with a separate accent was stored as `ü`.

## Reading the list

1,000 entries, always three with the same millisecond: 21 pages, 1,000 entries, each once, newest first. Wrong values for `before`, such as `abc`, an empty one, `1 OR 1` and `1_2_3`, got 400.

## Logs

The newest 100 log lines had only start lines and lines such as `Ignored 2 unknown fields`, with 1, 2 or 5 as the number. No key, no value and no name of a field was in them.

## Bugs that this found

1. **The list left entries out.** Pages went by time only. With several entries in the same millisecond, 980 of 1,000 arrived. Now a page also goes by ROWID.
2. **A person called `null` was refused with a 500.** Data Store counts the lower-case text `null` as empty in a mandatory text column. The two columns are no longer mandatory in the table, and the function checks the name itself.

Each has a test. The tests fail with the old list and with the old table. After the first round, saving without an ID was added.
