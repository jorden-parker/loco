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
   - Otherwise it's a new idea. First check whether my message tells you not to ask, such as "don't ask me anything" or "choose it yourself".
     - It does: ask nothing at any step, choose no name yet, and go straight to step 2.
     - It doesn't, and it doesn't say how the product should feel: ask me in one short message: who will use it and on what device, the one thing it must do better than what they use now, three words for how it should feel, and its name if it has one. Then stop and wait for my answer.
2. **Load the design skill once**, before you call any other tool: in Claude Code, call the Skill tool with `loco:design`. In Pi, read the design skill's SKILL.md. The skill does no work. It is a page of instructions that then appears in this conversation: how to write the product's brand, and the logo marks, typefaces and hues to choose from. Once you have the page, don't load it again: step 3 is yours to do. Skip steps 2 and 3 only if the project's folder in the mockups folder already has a theme.json, which you keep.
3. **Build the product's brand yourself, then save its theme with one save_theme call**, following the skill's page. First write the seven brand lines (product, people, promise, personality, world, name, signature) from what I said, or from the file's Feel section, and show them to me. If I told you not to ask, or left something out, decide every line yourself from who would use such a product and what for, and carry on without waiting. Then write the look in five lines, each ending with the brand line it comes from:
   - **Logo**: what the mark shows, and which of the skill's logo parts build it.
   - **Heading**: the typeface row whose lettering is on a World thing.
   - **Body**: a different row, marked body.
   - **Colour**: the primary hue, named after a World thing, not the first hue that comes to mind.
   - **Shape**: the corners and the look the Personality line calls for.

   Then call save_theme with the seven lines as its `brand` and exactly those choices, and fix what its answer lists. Two different products should never come out looking the same, so not the system font and not the default blue.
4. **Plan each page in three lines, then show it with show_mockup**, in the project that save_theme named. Write the plan to me before the spec:
   - **For**: the brand's People line, and so the AppShell `navigation`: `sidebar` for a desk tool with many sections, `top` for a product people browse, `tabs` for a phone app. Set it in the AppShell's props, such as `"navigation": "tabs"`.
   - **First**: the one thing the Promise line says they come for, and the component that shows it. It goes straight under the PageHeader.
   - **Then**: 2 to 4 more sections, each with its component.

   Then write the spec from the plan, by the design rules in the tool's description. Choose each section's component by what it holds, as the description lists, so the product decides the structure. Nav items are the product's own things, and labels are in its voice. Use only the components the tool lists. They are general parts (Grid, Card, Table, Stat), never named after the product: there is no InvoiceList, FilterBar or List, so show a list as a Table, a Stack of Checkbox or a Grid of Cards. Keep a page to 4 to 6 sections and the tree shallow, because long, deep specs are where brackets go wrong: under the AppShell a section, then its parts, then at most one more level, and never a Card inside a Card. Write an element as `{"type":…,"props":{…}}`, or as `{"type":…,"props":{…},"children":[…]}` when it holds others. Nothing else comes after props, and a children list closes with `]}`.
   - A new idea is one mockup with a short kebab-case name. When it is shown and checked, go to step 6: don't add pages I didn't ask for, even if the nav names them.
   - From a file, show each page and each key component as its own mockup: pages named page-<name>, and components named component-<name> showing their main states side by side. Name each page after the nav item or button that opens it, such as page-invoices for Invoices and page-new-invoice for New invoice, so the prototype links them.
   - For a change, use the same name and send the whole updated spec.
5. **Check each result.** If the mockup was not shown, fix the problems the tool reports and call it again. If it was shown with layout, design or accessibility problems, fix them once: colours with save_theme, everything else with an improved spec. If it gives a screenshot path, read the screenshot, and if the mockup looks wrong or unfinished, show an improved spec once, then move on.
6. **Finish with the links the tool returned**, copied exactly: the prototype link of the main page first, then each mockup's link. The tool runs its own viewer, so start no dev server, and never make up a link or rewrite one to match this project's own dev URLs.
