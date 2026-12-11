---
name: design
description: Build a product's brand, then give it its own look, so it doesn't look like every other app. The brand comes from the product, and it decides the logo, typefaces, colours and corners, which are saved as a theme with the save_theme tool. Use before the first mockup of a project, and whenever asked to create, change or fix a project's brand, theme, colours, fonts or logo.
---

# Build a product's brand, then its look

Start from the product: work out its brand in words, then let it decide the logo, typefaces, colours and corners. Save them with the save_theme tool. That tool is the only way to save a theme: don't write files, make folders or save a brief.

This page is your instructions, and you do every step yourself. Now that you have it, don't load the skill again. Do the steps in order, and for each choice in steps 2 to 5, say which brand line it comes from.

## 1. Brand

Write these seven lines and show them to the user, before any visual choice. They are save_theme's `brand`, sent first in the same call as the look. Take them from what the user said. Decide the rest yourself from what the product does: don't stop to ask. The examples are Kiln's, a pottery studio.

- **Product**: what it does, in one plain sentence. "Books a wheel at a pottery studio."
- **People**: who uses it, on what device, in what state of mind. "A hobby potter, on a phone, with clay on their hands."
- **Promise**: the one thing it gives them that the alternatives don't. "A free wheel in two taps."
- **Personality**: three adjectives a competitor couldn't also claim, and one it is not. "Earthy, unhurried, hand-made. Not corporate." Never "simple, modern, professional": those fit every product.
- **World**: three real things found where the product is used, with their colour or material. "Wet clay, a brick kiln's arch, a maker's stamp." The typeface and colour are taken from these.
- **Name**: the user's name for it. If it has none, one short word that hints at the promise, as "Kiln" does. Not a description with App, Flow, Hub, Pro or -ify on the end.
- **Signature**: the one thing people will remember seeing, which follows from the lines above. "A slab heading on clay-coloured paper."

## 2. Logo

The logo is the brand's one idea, drawn small. `logo` is 1 to 4 shapes on a 32 by 32 grid, drawn in order.

1. Write three ideas: the thing the product handles (a receipt, a pot), what it does for its people (a check, a rising line), and the name (its first letter, or what the word means).
2. Keep the idea only this product could have. Drop the one every product in its field uses: a lightbulb, a globe, a rocket, a gear, a plain letter in a circle.
3. Say in one line what the mark shows, then build it from the parts below, as written: each is centred already. You can't see what you draw, so don't invent a long path, and move a part only by the numbers the tool gives.

- Shapes: `circle` (cx, cy, r), `rect` (x, y, width, height, radius), `path` (d) and `text` (1 to 3 letters, in the heading typeface).
- A shape is filled with `primary` unless you set `fill`. A line takes `stroke`, a `strokeWidth` of 3 to 4 and `"fill": "none"`. A detail on top of a filled shape takes `primary-foreground`, or it can't be seen.
- Centre the mark on 16, 16 and let it reach from 3 to 29.

| Part | `d` of a path | Paint |
| --- | --- | --- |
| check | `M6 17 L13 24 L26 9` | line |
| arrow | `M5 16 L27 16 M18 7 L27 16 L18 25` | line |
| rising line | `M4 24 L12 15 L18 20 L28 8` | line |
| arch | `M5 29 L5 15 A11 11 0 0 1 27 15 L27 29 Z` | fill |
| half disc | `M5 21 A11 11 0 0 1 27 21 Z` | fill |
| peak | `M4 27 L16 6 L28 27 Z` | fill |
| leaf | `M5 27 Q5 5 27 5 Q27 27 5 27 Z` | fill |
| drop | `M16 3 L24 17 A8.5 8.5 0 1 1 8 17 Z` | fill |

Also `circle` for a disc or ring, `rect` for a tile or bar, and `text` for a letter on either.

A check in a disc: `[{"shape":"circle","cx":16,"cy":16,"r":15},{"shape":"path","d":"M9 16.5 L14 21.5 L23 11","stroke":"primary-foreground","strokeWidth":3.5,"fill":"none"}]`

## 3. Typefaces

Pick `fonts.heading` from the row whose lettering is on the World line's things, in the tone of the Personality line. Never the system font. Pick `fonts.body` for easy reading, from a different row marked "body". Copy a list whole.

| Character, and where it is seen | font-family list | Use |
| --- | --- | --- |
| Geometric, clean: modern signs, tech | `'Avenir Next', Avenir, Montserrat, Corbel, sans-serif` | heading, body |
| Geometric, retro: cinemas, 1930s posters | `Futura, 'Century Gothic', 'URW Gothic', sans-serif` | heading |
| Humanist, warm: shop fronts, letters | `Seravek, 'Gill Sans', Calibri, 'DejaVu Sans', sans-serif` | heading, body |
| Classical, calm: spas, museums | `Optima, Candara, 'Noto Sans', sans-serif` | heading, body |
| Neutral, quiet | `'Helvetica Neue', Inter, Roboto, Arial, sans-serif` | body |
| Rounded, playful: toys, stickers | `ui-rounded, 'Arial Rounded MT Bold', Quicksand, sans-serif` | heading, body |
| Industrial, urgent: tickets, road signs | `'DIN Alternate', Bahnschrift, 'Franklin Gothic Medium', sans-serif` | heading |
| Book serif, trustworthy: books, newspapers | `Charter, 'Bitstream Charter', 'Sitka Text', Cambria, serif` | heading, body |
| Old-style serif, literary: novels, menus | `'Iowan Old Style', Palatino, 'Palatino Linotype', serif` | heading, body |
| Classic serif, formal: banks, law | `Baskerville, 'Baskerville Old Face', Georgia, serif` | heading, body |
| Didone, fashion and luxury: magazines, perfume | `Didot, 'Bodoni 72', 'Bodoni MT', serif` | heading |
| Slab, sturdy: stamps, crates | `Rockwell, 'Rockwell Nova', 'Roboto Slab', serif` | heading |
| Antique, vintage: old shop signs | `Superclarendon, 'Bookman Old Style', Georgia, serif` | heading |
| Typewriter, analogue: forms, receipts | `'American Typewriter', 'Courier New', monospace` | heading |
| Code and data: terminals | `ui-monospace, Menlo, Consolas, monospace` | heading, body |
| Handwritten, personal: notes, chalkboards | `'Bradley Hand', 'Segoe Print', cursive` | heading |

`headingWeight`: 400 for a didone or old-style serif, 600 to 700 for most typefaces, 800 for a slab or a loud brand.

## 4. Colours

Choose three colours as hex. The tool works out every other colour from them, so set no other token.

- `primary`, the brand colour of buttons, links and the active item. Take the hue from a thing on the World line and name it ("stamp-pad red", "kiln clay"), not from habit. Only if no World thing has a colour, one that suits its field:
  - money, law, health: navy, plum, oxblood, deep green
  - food, family, craft: terracotta, mustard, tomato, olive
  - nature, wellbeing: teal, clay, moss, forest
  - children, play, social: violet, magenta, coral, sky
  - developer and data tools: terminal green, amber or cyan
  - Plain blue is what every default app uses. Pure red and pure green already mean error and success.
- `primary` needs a contrast of 4.5:1 with `background`, because links are written in it. On a light page that is a deep shade such as `#a8481f`, not a bright one such as `#ff6b4a`.
- `background`, the page: the same hue, or a warm or cool neighbour, taken almost to white, such as `#fff8f3` or `#f3faf8`. Not pure white.
- `foreground`, the text: almost black with the same tint, such as `#2b1d16` or `#10201e`. Never `#000000`, and never a mid grey: secondary text is mixed from it.

For a product used in the dark or looked at all day (code, music, games, monitoring), send `"mode": "dark"` and put the three colours in `dark` instead: a tinted near-black page such as `#0b0f0c`, tinted near-white text such as `#d7e4da`, and a light, bright primary such as `#4ade80`.

## 5. Corners and look

- `radius`, in pixels, by the Personality line: 0 is strict, 4 precise, 10 neutral, 20 soft.
- `look`, by the Personality line: `classic` is plain, for careful and official. `friendly` has soft shadows, room and pill buttons, for warm and personal. `technical` has hard borders, dense rows and small capital titles, for exact and efficient. `editorial` has flat sections under a rule and lots of air, for calm and thoughtful. `bold` has thick outlines, hard shadows and a sidebar in the primary colour, for loud and young.

## Save it

Call save_theme once with the brand and all the choices. This example is Kiln: the heading is a slab like the maker's stamp, the colour is clay, and the mark is the kiln's arch. Yours must differ from it in every brand line, typeface, colour and logo. The tool reports a copy of it:

```json
{
  "brand": {
    "product": "Books a wheel at a pottery studio.",
    "people": "A hobby potter, on a phone, with clay on their hands.",
    "promise": "A free wheel in two taps.",
    "personality": "Earthy, unhurried, hand-made. Not corporate.",
    "world": "Wet clay, a brick kiln's arch, a maker's stamp.",
    "name": "Kiln",
    "signature": "A slab heading on clay-coloured paper."
  },
  "look": "classic",
  "colours": { "primary": "#a8481f", "background": "#f6efe6", "foreground": "#2a1f17" },
  "fonts": { "heading": "Rockwell, 'Rockwell Nova', 'Roboto Slab', serif", "body": "Seravek, 'Gill Sans', Calibri, 'DejaVu Sans', sans-serif" },
  "headingWeight": 800,
  "radius": 6,
  "logo": [
    { "shape": "path", "d": "M5 29 L5 15 A11 11 0 0 1 27 15 L27 29 Z" },
    { "shape": "circle", "cx": 16, "cy": 19, "r": 4.5, "fill": "primary-foreground" }
  ]
}
```

Then read the result, and do what it says:

- "Brand first" or "Brand to fix": call save_theme again with those brand lines, written for this product.
- "Colours to fix", "Typefaces to fix", "Logo to fix" or "Left out": call save_theme again with only those values, corrected.
- "Same as another product": change those, unless it is the same brand.
- "Still missing": call save_theme again with only the missing part.
- Then show a page: call show_mockup with the project the result names.
- If show_mockup lists "Accessibility problems to fix" with two colours, those two are too close. If one is your `primary`, call save_theme with a darker `primary`. If not, it is text mixed from `foreground`: send a darker `foreground` (lighter in dark mode). Then show the page again.

## Change a theme

Read `theme.json` in the project's folder in the mockups folder, then send only the fields that change. The rest keep their saved values:

```json
{ "colours": { "primary": "#0a7f5a" }, "radius": 4 }
```

## Going deeper

Read only the one you need, in the `references` folder beside this file: `references/brand.md` (personality and the look), `references/logos.md` (kinds of logo, testing a mark), `references/marks.md` (14 marks drawn out), `references/typography.md` (more typefaces, pairing), `references/colour.md` (palettes, dark mode), `references/themes.md` (every field of save_theme), `references/directions.md` (four finished brands).
