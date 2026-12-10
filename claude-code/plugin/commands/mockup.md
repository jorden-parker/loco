---
description: Show UI mockups in your browser, from an idea, a spec or a brief
argument-hint: <idea, change, or path to a spec or brief>
disable-model-invocation: true
---
Use the show_mockup tool to show me this as a UI mockup: $ARGUMENTS

- If that names a brief.md in a project folder of the mockups folder, pass that folder's name as project on every call, so the mockups sit beside the brief.
- If that names a file, such as a spec, product doc or brief, read it first. List every page and every key component it needs, then show each as its own mockup: pages named page-<name>, and components named component-<name> showing their main states side by side. Design from what the file says the product must do, not from any existing app.
- If it asks to change an existing mockup, read <project>/<name>.json in the mockups folder first, then call show_mockup with the same name, update: true and only the elements that change.
- Otherwise it's a new idea: show it as one mockup with a short kebab-case name.

Keep each call to about 20 elements: for a bigger screen, show its outline first, then add each section with update: true. Use realistic sample data. If the tool reports problems, fix them as it says.

Finish with a list of the links the tool returned, copied exactly. The tool runs its own viewer, so start no dev server, and never make up a link or rewrite one to match this project's own dev URLs.
