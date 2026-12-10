---
description: Write a clean-room design brief for an existing app or a new idea
argument-hint: <path to an existing app, or a description of a new idea>
disable-model-invocation: true
---
Write a clean-room design brief for this, and save it with the save_brief tool: $ARGUMENTS

The brief says what the product is for and what it must do, and nothing about how it looks, so it can be designed from scratch.

- If that is an existing app (a folder, repository or files): read its code, routes, data models, fixtures and copy. Describe the jobs people do with it and the data it holds, using real sample values from its fixtures or schema. Don't carry over any screen, navigation or layout: list those under left_out instead, so the designer knows they exist without copying them.
- If it asks to change an existing brief: read that brief.md first, then call save_brief with the same name and every section, changed as asked. Keep everything else as it was.
- If it is a new idea: ask me up to 5 short questions about whatever the brief can't do without (who it's for, the main jobs, the key data, and how it should feel: three words and a product it should feel like), wait for my answers, then write it. Leave left_out empty.

Save how the product should feel under feel, in my own words, and only what I said: never take it from an existing app's design.

Copy every link I give you, and every link to a spec, doc, ticket or design the app points to, into references exactly as written: never shorten or rewrite a link.

If the tool reports problems, fix them and call it again. Then tell me the next step it gives you.
