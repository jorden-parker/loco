---
description: Show UI mockups in your browser, from an idea, a spec or a brief
argument-hint: <idea, change, or path to a spec or brief>
disable-model-invocation: true
---
Use the show_mockup tool to show me this as a UI mockup: $ARGUMENTS

Do these six steps in order, yourself, in this conversation. Only save_theme and show_mockup save anything here: don't call save_brief, don't make folders or write files, and don't hand a step to another agent.

1. **Work out which kind of request this is.**
   - It names a file, such as a spec, product doc or brief: read it first, and list every page and every key component it needs. If it is a brief.md in a project folder of the mockups folder, that folder's name is the project. Design from what the file says the product must do, not from any existing app.
   - It asks to change an existing mockup: read <project>/<name>.json in the mockups folder first.
   - Otherwise it's a new idea. If I haven't said how it should feel, and haven't told you not to ask, ask me in one short message: who will use it and on what device, the one thing it must do better than what they use now, three words for how it should feel, and its name if it has one. Then stop and wait for my answer. If I told you not to ask, don't decide them yet, not even the name: go straight to step 2, which tells you how.
2. **Load the design skill once**, before you call any other tool: in Claude Code, call the Skill tool with `loco:design`. In Pi, read the design skill's SKILL.md. The skill does no work. It is a page of instructions that then appears in this conversation: how to write the product's brand, and the logo marks, typefaces and hues to choose from. Once you have the page, don't load it again: step 3 is yours to do. Skip steps 2 and 3 only if the project's folder in the mockups folder already has a theme.json, which you keep.
3. **Build the product's brand yourself, then save its theme with one save_theme call**, following the skill's page. First write the six brand lines (product, people, promise, personality, name, signature) from what I said, or from the file's Feel section, or else from who uses the product and what for, and show them to me. Then choose the logo, typefaces, colours and corners that follow from those lines. Two different products should never come out looking the same, so not the system font and not the default blue.
4. **Show each page with show_mockup**, in the project that save_theme named. Follow the design rules in the tool's description. Start from the page recipe there that fits, then make it this product's page: what the brand's people come to do goes first, the AppShell navigation (sidebar, top or tabs) fits where they use it, the nav items are the product's own things, and the labels are in its voice. Use only the components the tool lists: there is no List, so show a list as a Table or a Grid of Cards. Keep a page to 4 to 6 sections, because a long spec is where brackets go wrong.
   - A new idea is one mockup with a short kebab-case name. Don't add pages I didn't ask for.
   - From a file, show each page and each key component as its own mockup: pages named page-<name>, and components named component-<name> showing their main states side by side. Name each page after the nav item or button that opens it, such as page-invoices for Invoices and page-new-invoice for New invoice, so the prototype links them.
   - For a change, use the same name and send the whole updated spec.
5. **Check each result.** If the mockup was not shown, fix the problems the tool reports and call it again. If it was shown with layout, design or accessibility problems, fix them once: colours with save_theme, everything else with an improved spec. If it gives a screenshot path, read the screenshot, and if the mockup looks wrong or unfinished, show an improved spec once, then move on.
6. **Finish with the links the tool returned**, copied exactly: the prototype link of the main page first, then each mockup's link. The tool runs its own viewer, so start no dev server, and never make up a link or rewrite one to match this project's own dev URLs.
