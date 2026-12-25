# Setup prompt

Open this folder in Claude Code, Codex or Cursor on a machine with Node 24 and the Catalyst CLI, and paste this:

```text
Set up this Zoho Forms webhook in my own Catalyst by Zoho project. Read README.md and AGENTS.md first.

1. Show me the section "Check first if you need this" and ask where the entries should end up. If an integration of Zoho Forms is enough, tell me so and stop.
2. Check that Node is version 22 or later, that the Catalyst CLI is installed and that I am logged in. If not, tell me what to run.
3. Show me my Catalyst projects and ask which one to use. Do not pick one yourself. Run catalyst init for it and check afterwards that the content of catalyst.json is unchanged.
4. Ask which fields my form has and which ones I need. Change fields.js, the table in README.md and the tests to match. Do not add fields that I do not need.
5. Create the table. If you cannot create tables, give me the steps for the console and wait. Check with me that entry_key is a unique column.
6. Copy functions/forms_webhook/catalyst-config.example.json to catalyst-config.json in the same folder. Tell me how to make the two keys. I will put them into the file myself. Do not ask me to paste them into this chat, and do not commit the file.
7. Run npm run setup and npm test. Stop if a test fails.
8. Tell me what will be deployed and where, and ask me before you run: catalyst deploy --only functions:forms_webhook
9. Guide me through the Unique ID field and the webhook settings in Zoho Forms: custom header, JSON, payload mapping.
10. Help me submit one made-up entry, read it back, and push it a second time if Zoho Forms lets me. There must be one row. Look at same_entry_by in the answer or for "none-" in entry_key: if the ID does not arrive, explain to me what that means.
11. Remind me of the alert for integration failures and of the failed entries that I have to push again by hand.
```
