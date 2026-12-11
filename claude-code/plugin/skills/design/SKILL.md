---
name: design
description: Give a product its own look, so it doesn't look like every other app. The look is a theme of typefaces, colours, corners and a logo, saved with the save_theme tool. Use before the first mockup of a project, and whenever asked to create, change or fix a project's theme, colours, fonts or logo.
---

# Design a product's own look

Two products should never look the same. You decide how this one looks: its typefaces, colours, corners and logo are your choice. The references keep the result readable. Inside those limits, make real decisions, and don't fall back on blue, white and the system font.

## Steps

1. **Know the product.** Use what the user said about how it should feel, the Feel section of its brief, or else who uses it and what for. If the project's folder in the mockups folder has a `theme.json`, read it first: you are changing a theme, not starting one.
2. **Write the direction in one line, before any JSON:** three adjectives, then one detail that will be this product's signature. For example: "Calm, bookish, unhurried. Signature: hairline rules and a didone heading." Tell the user this line.
3. **Choose each part.** Read the reference for a part before you choose it. They are in the `references` folder beside this file:
   - `references/typography.md`: typefaces that are installed on a computer, and how to pair them
   - `references/colour.md`: a palette from one brand colour, for light and dark mode
   - `references/logos.md`: a mark drawn from a few shapes
   - `references/themes.md`: every field of save_theme, and how to create, change and fix a theme
   - `references/directions.md`: four finished themes, to learn the method from and never to copy
4. **Save the theme** with one save_theme call.
5. **Look at it.** Show a mockup, read its screenshot and compare it with your line from step 2. If something doesn't fit, call save_theme again with only the fields that change. Once is enough.

## What makes products look different, strongest first

1. **Typefaces.** A serif, a slab, a rounded or a monospaced heading changes a product more than any colour. Always set both fonts.
2. **Colour temperature.** A tinted page (cream, lilac, mint, near-black) with text tinted to match. Pure white with grey text is the look of every default app.
3. **Corners.** Radius 0 is strict, 4 is precise, 10 is neutral, 20 is soft.
4. **The preset look underneath.** Borders or shadows, dense or roomy.
5. **The logo.** Small in the sidebar, large on the sign-in page.

## Before you save, check

- Could this theme belong to a different product? Then it is too generic: change the typeface or the background.
- Both typefaces are set, and there are at most two families.
- Text is dark on a light page or light on a dark one. save_theme tells you when contrast is too low, and then you fix it.
- The logo has 2 to 5 shapes and one idea.
