---
description: Show UI mockups in your browser, from an idea, a spec or a brief
argument-hint: <idea, change, or path to a spec or brief>
disable-model-invocation: true
---
Use the show_mockup tool to show me this as a UI mockup: $ARGUMENTS

- If that names a brief.md in a project folder of the mockups folder, pass that folder's name as project on every call, so the mockups sit beside the brief.
- If that names a file, such as a spec, product doc or brief, read it first. List every page and every key component it needs, then show each as its own mockup: pages named page-<name>, and components named component-<name> showing their main states side by side. Name each page after the nav item or button that opens it, such as page-invoices for Invoices and page-new-invoice for New invoice, so the prototype links them. Design from what the file says the product must do, not from any existing app.
- If it asks to change an existing mockup, read <project>/<name>.json in the mockups folder first, then call show_mockup with the same name and the whole updated spec.
- Otherwise it's a new idea. If I haven't said how it should feel, and haven't told you not to ask, first ask me in one short message: who will use it and on what device, three words for how it should feel, and a product it should feel like. Then stop and wait for my answer. After that, show it as one mockup with a short kebab-case name.

Follow the design rules in the tool's description, and build each page from its recipe there. Before the first mockup of a project that has no theme.json in its folder, use the design skill to give the project its own theme with save_theme: typefaces, colours, corners and a logo, chosen from what I said about how it should feel, or from the file's Feel section, or else from who uses the product and what for. Two different products should never come out looking the same. If the project already has a theme, keep it. If the mockup was not shown, fix the problems the tool reports and call it again. If it was shown with layout or design problems, show an improved spec once. If it gives a screenshot path, read the screenshot, and if the mockup looks wrong or unfinished, show an improved spec once, then move on.

Finish with the links the tool returned, copied exactly: the prototype link of the main page first, then each mockup's link. The tool runs its own viewer, so start no dev server, and never make up a link or rewrite one to match this project's own dev URLs.
