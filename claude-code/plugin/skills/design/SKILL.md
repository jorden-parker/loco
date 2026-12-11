---
name: design
description: Build a product's brand, then give it its own look, so it doesn't look like every other app. The brand comes from the product, and it decides the logo, typefaces, colours and corners, which are saved as a theme with the save_theme tool. Use before the first mockup of a project, and whenever asked to create, change or fix a project's brand, theme, colours, fonts or logo.
---

# Build a product's brand, then its look

A look with no brand behind it comes out the same for every product. So start from the product: work out its brand in words, then let it decide the logo, typefaces, colours and corners. Save them with the save_theme tool. That tool is the only way to save a theme: don't write files, make folders or save a brief.

This page is your instructions, and you do every step yourself. Now that you have it, don't load the skill again. Do the steps in order, and for each choice in steps 2 to 5, say which brand line it comes from.

## 1. Brand

Write these six lines and show them to the user, before any visual choice. Take them from what the user said and what the product does.

- **Product**: what it does, in one plain sentence.
- **People**: who uses it, on what device, in what state of mind. "A café owner, on a phone, between customers."
- **Promise**: the one thing it gives them that the alternatives don't. "The day's takings at a glance."
- **Personality**: three adjectives a competitor couldn't also claim, and one it is not. "Brisk, warm, plain-spoken. Not corporate." Never "simple, modern, professional": those fit every product.
- **Name**: the user's name for it. If it has none, one short word that hints at the promise, such as Tally or Kiln. Not a description with App, Flow, Hub, Pro or -ify on the end.
- **Signature**: the one thing people will remember seeing, which follows from the lines above. "A slab heading on clay-coloured paper."

## 2. Logo

The logo is the brand's one idea, drawn small. `logo` is 2 to 5 shapes on a 32 by 32 grid, drawn in order.

1. Write three ideas: the thing the product handles (a receipt, a pot), what it does for its people (a check, a rising line), and the name (its first letter, or what the word means).
2. Keep the idea only this product could have. Drop the one every product in its field uses: a lightbulb, a globe, a rocket, a gear, a plain letter in a circle.
3. Draw it from simple geometry. It has to read as a silhouette in one colour and at 16 pixels wide: no stroke thinner than 2.5, no gap smaller than 3, nothing outside 1 to 31.

- Shapes: `circle` (cx, cy, r), `rect` (x, y, width, height, radius), `path` (d, in SVG commands M, L, Q, A, Z) and `text` (1 to 3 letters).
- A shape is filled with `primary` unless you set `fill`. For an outline, set `stroke`, a `strokeWidth` of at least 2.5 and `"fill": "none"`. A shape on top of another takes `"fill": "primary-foreground"` to show.

Two marks to learn from:

- A check in a disc: `[{"shape":"circle","cx":16,"cy":16,"r":15},{"shape":"path","d":"M9 16.5 L14 21.5 L23 11","stroke":"primary-foreground","strokeWidth":3.5,"fill":"none"}]`
- Two peaks: `[{"shape":"path","d":"M2 27 L12 9 L22 27 Z"},{"shape":"path","d":"M14 27 L22 14 L30 27 Z","opacity":0.6}]`

## 3. Typefaces

The typeface is the brand's voice. Pick `fonts.heading` from the row that matches the Personality line, never the system font. Pick `fonts.body` for easy reading, from a different row marked "body". Copy a list whole.

| Character | font-family list | Use |
| --- | --- | --- |
| Geometric, clean | `'Avenir Next', Avenir, Montserrat, Corbel, sans-serif` | heading, body |
| Geometric, retro | `Futura, 'Century Gothic', 'URW Gothic', sans-serif` | heading |
| Humanist, warm | `Seravek, 'Gill Sans', Calibri, 'DejaVu Sans', sans-serif` | heading, body |
| Classical, calm | `Optima, Candara, 'Noto Sans', sans-serif` | heading, body |
| Neutral, quiet | `'Helvetica Neue', Inter, Roboto, Arial, sans-serif` | body |
| Rounded, playful | `ui-rounded, 'Arial Rounded MT Bold', Quicksand, sans-serif` | heading, body |
| Industrial, urgent | `'DIN Alternate', Bahnschrift, 'Franklin Gothic Medium', sans-serif` | heading |
| Book serif, trustworthy | `Charter, 'Bitstream Charter', 'Sitka Text', Cambria, serif` | heading, body |
| Old-style serif, literary | `'Iowan Old Style', Palatino, 'Palatino Linotype', serif` | heading, body |
| Classic serif, formal | `Baskerville, 'Baskerville Old Face', Georgia, serif` | heading, body |
| Didone, fashion and luxury | `Didot, 'Bodoni 72', 'Bodoni MT', serif` | heading |
| Slab, sturdy | `Rockwell, 'Rockwell Nova', 'Roboto Slab', serif` | heading |
| Antique, vintage | `Superclarendon, 'Bookman Old Style', Georgia, serif` | heading |
| Typewriter, analogue | `'American Typewriter', 'Courier New', monospace` | heading |
| Code and data | `ui-monospace, Menlo, Consolas, monospace` | heading, body |
| Handwritten, personal | `'Bradley Hand', 'Segoe Print', cursive` | heading |

`headingWeight`: 400 for a didone or old-style serif, 600 to 700 for most typefaces, 800 for a slab or a loud brand.

## 4. Colours

Colour is the brand's mood. Choose three colours as hex. The tool works out every other colour from them, so set no other token.

- `primary`, the brand colour of buttons, links and the active item. Take the hue from the product's world, not from habit:
  - money, law, health: deep green, navy, plum, oxblood
  - food, family, craft: terracotta, mustard, tomato, olive
  - nature, wellbeing: forest, teal, clay, moss
  - children, play, social: violet, magenta, coral, sky
  - developer and data tools: terminal green, amber or cyan
  - Plain blue is what every default app uses. Pure red and pure green already mean error and success.
- `primary` needs a contrast of 4.5:1 with `background`, because links are written in it. On a light page that is a deep shade such as `#a8481f`, not a bright one such as `#ff6b4a`.
- `background`, the page: the same hue, or a warm or cool neighbour, taken almost to white, such as `#fff8f3` or `#f3faf8`. Not pure white.
- `foreground`, the text: almost black with the same tint, such as `#2b1d16` or `#10201e`. Never `#000000`, and never a mid grey: secondary text is mixed from it.

For a product used in the dark or looked at all day (code, music, games, monitoring), send `"mode": "dark"` and put the three colours in `dark` instead: a tinted near-black page such as `#0b0f0c`, tinted near-white text such as `#d7e4da`, and a light, bright primary such as `#4ade80`.

## 5. Corners and look

- `radius`, in pixels: 0 is strict, 4 precise, 10 neutral, 20 soft.
- `look`, the preset underneath: `classic` is plain. `friendly` has soft shadows, room and pill buttons. `technical` has hard borders, dense rows and small capital titles. `editorial` has flat sections under a rule and lots of air. `bold` has thick outlines, hard shadows and a sidebar in the primary colour.

## Save it

Call save_theme once with all the choices. This example is Kiln, a booking app for a pottery studio: earthy, sturdy, unhurried, not slick. Signature: a slab heading on clay-coloured paper, and a kiln's arch as the mark. Yours has to differ from it in typeface, colour and logo:

```json
{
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

- "Colours to fix" or "Left out": call save_theme again with only those values, corrected.
- "Still missing": call save_theme again with only the missing part.
- Then show a page: call show_mockup with the project the result names.
- If show_mockup lists "Accessibility problems to fix" with two colours, those two are too close. Call save_theme with a darker `primary` or `foreground` (lighter in dark mode), and show the page again.

## Change a theme

Read `theme.json` in the project's folder in the mockups folder, then send only the fields that change. The rest keep their saved values:

```json
{ "colours": { "primary": "#0a7f5a" }, "radius": 4 }
```

## Going deeper

Read only the one you need, from the `references` folder beside this file:

- `references/brand.md`: the six brand lines, and what each personality means for the look
- `references/logos.md`: the kinds of logo, from the brand's idea to a mark, and how to test it
- `references/marks.md`: 14 marks drawn out
- `references/typography.md`: more typefaces, and how to pair them
- `references/colour.md`: a palette from one brand colour, contrast and dark mode
- `references/themes.md`: every field of save_theme
- `references/directions.md`: four finished brands
