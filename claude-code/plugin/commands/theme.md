---
description: Create or change a project's brand and theme, with its logo, typefaces, colours and corners
argument-hint: <how it should look, or what to change>
disable-model-invocation: true
---
Create or change a project's theme with the save_theme tool: $ARGUMENTS

Use the design skill and follow its steps.

- If the project already has a theme (theme.json in its folder in the mockups folder), read it first and send only the fields that change.
- If it has none, build the brand first, as the skill says: write the seven brand lines from what I said here, or the Feel section of the project's brief, or else from who uses the product and what for, and show them to me without stopping to ask. Then write the look in five lines (logo, heading, body, colour, shape), each ending with the brand line it comes from. Then call save_theme with the seven lines as its `brand` and exactly those choices.
- If I named a project, a brief or a mockup, pass that project's folder name as project. Otherwise leave project out.

If the tool reports values it left out or colours that are hard to read, fix them and call it again. Then show one of the project's mockups again, or a small sample page if it has none, read the screenshot, and adjust the theme once if it doesn't match what I asked for. Finish with the link the tool returned, copied exactly.
