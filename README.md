# Zoho Forms webhook on Catalyst by Zoho

A function on Catalyst by Zoho that receives the webhook of Zoho Forms and saves each form entry once in a Data Store table. A small protected route reads the entries back.

I work on Catalyst at Zoho. This is my own example, not an official Zoho product.

**About Catalyst by Zoho:** it is an [agent-ready, full-stack cloud](https://catalyst.zoho.com/). One project brings front-end hosting, functions, app hosting, databases, file storage, sign-in, jobs, events and AI services. Coding agents can work with it through [agent skills](https://catalyst.zoho.com/catalyst-agent-skills.html), an [MCP server](https://docs.catalyst.zoho.com/en/ai-toolkit/catalyst-mcp-server/overview/) and a [CLI mode without prompts](https://docs.catalyst.zoho.com/en/ai-toolkit/ni-cli/motivation/).

What it does:

- Checks a key in a header before it looks at the entry.
- Saves an entry once, also when Zoho Forms sends it again.
- Takes only the fields on a list. Others are counted, and their names and values are neither stored nor logged.
- Answers a wrong entry with the name of the wrong field, and a busy Data Store with 503.
- Has a second key for reading, so the key in Zoho Forms cannot read anything.

**Not tested with Zoho Forms.** Zoho Forms was not part of any test, and no Forms account was used. See [Status](#status).

## Check first if you need this

Zoho Forms keeps all entries itself and has many [integrations](https://www.zoho.com/forms/integrations.html). If the entries should go to a CRM, a help desk or a spreadsheet, use one of those. They need no code and no key.

This example is for entries that your own Catalyst app works with: to join them with other tables, start your own logic, or show them on your own page. If the form is only for your app, you can also leave Zoho Forms out and post an HTML form to a function.

## Status

**Zoho Forms was not part of the test.** A script sent the entries, in the flat JSON that the Zoho Forms help describes.

- **Run live on Catalyst** on 25 December 2026, in the Development environment, with made-up entries. The details are in [RESULTS.md](RESULTS.md):
  - The same entry 20 times at once made one row, with and without an ID.
  - Quotes, line breaks, other scripts and 2,000 characters were stored unchanged.
  - The list gave 1,000 entries, each once, also when they shared a millisecond.
- **Tested locally** with 16 automated tests on Node 24, with the real SDK packages against a small fake of the Data Store.
- **Not tested:** a webhook sent by Zoho Forms. These points are open, and the help pages do not settle them:
  - whether the Unique ID field can be sent in the webhook
  - the exact `Content-Type` header
  - how a field with several parts, such as Name, arrives. This example takes text only. An object gets 422
  - which answers count as a failure, and how long Zoho Forms waits
- The Production environment was not tested either.

## What the Zoho Forms help says about webhooks

| Question | Answer | Source |
|---|---|---|
| Method and format | POST as `application/json`, `application/x-www-form-urlencoded` or `multipart/form-data`. This example takes JSON | [Configuration](https://help.zoho.com/portal/en/kb/forms/integrations/webhooks/articles/webhook-configuration) |
| Own headers | Yes. Letters, digits, `_`, `.` and `-` in the name | [Configuration](https://help.zoho.com/portal/en/kb/forms/integrations/webhooks/articles/webhook-configuration) |
| Names of the fields | You choose a parameter name for each form field | [Configuration](https://help.zoho.com/portal/en/kb/forms/integrations/webhooks/articles/webhook-configuration) |
| Shape of the JSON | One object, with lists for subforms. No file attachments | [Response format](https://help.zoho.com/portal/en/kb/forms/integrations/webhooks/articles/response-format-for-content-type) |
| When a call fails | The entry is listed under **Webhooks - Failed Entries**. You can push it again by hand, twice at most. No automatic retry is mentioned | [Configuration](https://help.zoho.com/portal/en/kb/forms/integrations/webhooks/articles/webhook-configuration) |
| Email when a call fails | In paid plans, for the first failure in 24 hours | [Configuration](https://help.zoho.com/portal/en/kb/forms/integrations/webhooks/articles/webhook-configuration) |

The pages do not say how long Zoho Forms waits for an answer, or which answers count as a failure.

## How it fits together

```
Zoho Forms --POST, header x-forms-key--> Advanced I/O function forms_webhook --> Data Store: FormEntries
Your script --GET, header x-read-key---> the same function -------------------------^
```

## Quickest way

Clone this repo, open it in Claude Code, Codex or Cursor, and paste the prompt from [PROMPT.md](PROMPT.md).

## Doing it yourself

You need a Catalyst project, a Zoho Forms account with webhooks, Node 24 and the Catalyst CLI (`npm install -g zcatalyst-cli`, then `catalyst login`).

1. In the Catalyst console, open Data Store and create the table `FormEntries`. The names have to match exactly.

   | Column | Type | Settings |
   |---|---|---|
   | `entry_key` | Var Char, 64 | Is Mandatory, **Is Unique** |
   | `entry_id` | Var Char, 60 | |
   | `person_name` | Var Char, 120 | Not mandatory here, because Data Store then refuses a person called `null`. The function checks that there is a name |
   | `email` | Var Char, 150 | |
   | `topic` | Var Char, 80 | |
   | `message_text` | Text | |
   | `received_at` | BigInt | Is Mandatory. Milliseconds since 1970 |

   Remove all permissions of the App User role on the table, because only the function needs it.

2. Link the folder to your project. Check afterwards that the content of `catalyst.json` is unchanged. The project ID is in the [General settings](https://docs.catalyst.zoho.com/en/getting-started/set-up-a-catalyst-project/general-settings/) of your project, and the org ID is part of the [console URL](https://docs.catalyst.zoho.com/en/getting-started/catalyst-organizations/).

   ```sh
   catalyst init --org YOUR_ORG_ID -p YOUR_PROJECT_ID -ni
   ```

3. Copy the config. The copy is in `.gitignore`. Run `openssl rand -hex 32` twice, for `FORMS_KEY` and `READ_KEY`. They have to be different.

   ```sh
   cp functions/forms_webhook/catalyst-config.example.json functions/forms_webhook/catalyst-config.json
   ```

4. Install, test and deploy. The deploy prints the address of the function.

   ```sh
   npm run setup
   npm test
   catalyst deploy --only functions:forms_webhook
   ```

5. Send a made-up entry, twice.

   ```sh
   curl -X POST YOUR_FUNCTION_URL -H 'Content-Type: application/json' -H "x-forms-key: $FORMS_KEY" \
     -d '{"entry_id":"TEST-1","name":"Ada Example","email":"ada@example.com","topic":"Delivery","message":"Hello"}'
   ```

   The first answer is 201 with `{"saved":true,"ignored":0,"same_entry_by":"entry_id"}`, the second is 200 with `"saved":false`.

6. In Zoho Forms, add a **Unique ID** field to the form. It gives each entry its own number. Then open **Integrations > Webhooks** and configure the webhook:

   | Setting | Value |
   |---|---|
   | Webhook URL | Your function URL |
   | Authorization Type | General |
   | Custom Headers | `x-forms-key` with your `FORMS_KEY` |
   | Content Type | `application/json`, flat JSON |
   | Payload mapping | `entry_id` to the Unique ID field, `name`, `email`, `topic` and `message` to yours |

   If the Unique ID field cannot be chosen there, leave `entry_id` out and read [the next section](#the-same-entry-twice).

7. Submit the form with made-up data and read it back.

   ```sh
   curl YOUR_FUNCTION_URL -H "x-read-key: $READ_KEY"
   ```

   ```json
   {"entries":[{"entry_id":"TEST-1","person_name":"Ada Example","email":"ada@example.com","topic":"Delivery","message_text":"Hello","received_at":"1798182000000"}],"next_before":null}
   ```

For your own form, change the list in [fields.js](functions/forms_webhook/fields.js) and the table.

## The same entry twice

Somebody can push a failed entry again although the first call did save it, for example when only the answer got lost. So the ID of the entry goes into the unique column `entry_key`, as a hash. The second insert fails, the function looks for the row, finds it and answers 200.

- **The first version stays.** A later call with the same ID changes nothing. So if you map payment fields, the first status, which can be "pending", stays too. The Zoho Forms help recommends its workflow option for the real payment status.
- **Several forms, one address:** give each form its own prefix in the Unique ID field, or use one function for each form. Otherwise entry 1 of the second form looks like entry 1 of the first.
- **No `entry_id` in the payload:** the function compares the content instead, and answers with `"same_entry_by":"content"`. The same entry pushed again still makes one row. **But two people who send exactly the same content also make one row,** and so does one person who sends the same twice on purpose. The second one gets 200 with `"saved":false`, and nothing else shows it. So an ID is better. If you have none, map a field that differs each time, such as a time, and add it to `fields.js`: only fields on that list count.
- **Send the ID always or never.** An entry that comes once with an ID and once without makes two rows.

## The key

Zoho Forms can send your own headers, so the key is in `x-forms-key`. It could also add URL parameters. A key in an address ends up in logs, screenshots and shared settings, so this function ignores one there.

- `Authorization: Bearer` does not work here: Catalyst answers it with 401 before the function runs.
- The key proves that the sender knows the key, not that the entry is unchanged or comes from a person. Check the content as carefully as that of any public form.
- To replace a key, change it in the config and deploy, then change it in Zoho Forms. Push the entries that failed in between again.

## Answers

| Answer | Meaning |
|---|---|
| 201 | Saved |
| 200 | Was there already |
| 400 `invalid_json`, 415 `send_application_json` | Wrong content type in the webhook settings |
| 401 `wrong_key` | Header missing or wrong |
| 413 `body_too_large` | More than 100 KB, a setting of this example |
| 422 `wrong_fields` | For example `{"problems":["name_is_missing"]}`. Compare the payload mapping with `fields.js` |
| 503 `busy` | Data Store took no more requests. Push the entry again |
| 429 | From Catalyst, before the function runs, when many calls come at once. Push the entry again |
| 500 `internal_error` | Look at the logs |

A too long text gets 422. It is not cut, because half a message would look complete.

The list has the newest 50 entries. For more, add `?before=` with the value of `next_before`.

## Things that can catch you out

- **A renamed parameter in Zoho Forms** stops being saved. If it is a required one, you get 422. If not, the only sign is `Ignored 1 unknown fields` in the log.
- **Failed entries wait for you.** Turn on the alert for integration failures in Zoho Forms, or look at the failed entries now and then.
- **Entries hold personal data.** Map only what you need, and decide when you delete rows. Deleting an entry in Zoho Forms does not delete it here.
- **Text can be hostile.** Everything in the table was typed by strangers. Escape it before you show it on a page.
- **Node 20 breaks this without an error.** The `@zcatalyst/*` 1.x packages need Node 22 or later. On Node 20, npm installs 0.0.x versions instead and says nothing. Use Node 24 and `npm run setup`, which uses the lockfile.
- **A deploy replaces the environment variables** with those in `catalyst-config.json`. Keep the file complete.

## When not to use this

- An integration of Zoho Forms already brings the entries where you need them.
- You need the attached files or subforms. This example leaves both out.
- Entries that are changed later must be updated here too.

## Limits

Limits of Catalyst itself that this repo mentions are defaults or what one test project showed, not fixed ceilings. Catalyst support can raise soft limits on request: write to support@zohocatalyst.com with your project, the limit and the number you need. See [Catalyst limits and how to raise them](https://github.com/srinathpasupathi/catalyst-examples/blob/main/limits.md).

## Related examples

- [catalyst-zoho-analytics-feed](https://github.com/srinathpasupathi/catalyst-zoho-analytics-feed): feed your own data into Zoho Analytics as CSV
- [catalyst-zoho-books-payment-reminders](https://github.com/srinathpasupathi/catalyst-zoho-books-payment-reminders): remind customers of open Zoho Books invoices, once for each step
- [catalyst-zoho-cliq-command](https://github.com/srinathpasupathi/catalyst-zoho-cliq-command): answer a Zoho Cliq slash command from your own database
- [catalyst-zoho-creator-pdf](https://github.com/srinathpasupathi/catalyst-zoho-creator-pdf): turn a Zoho Creator record into a PDF with your own template

All examples, sorted by what you want to build: [catalyst-examples](https://github.com/srinathpasupathi/catalyst-examples).

## License

[MIT](LICENSE)
