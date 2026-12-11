# Colour

You set three colours and the tool works out the rest: `primary` (the brand colour: buttons, links, the active nav item), `background` (the page) and `foreground` (the text). Write them as hex.

## Method

1. **Choose the brand hue from the product, not from habit.** Blue is what every default app uses, so pick it only when the product is about trust or calm and nothing else fits. Warm hues (red, orange, yellow) feel energetic. Cool hues (green, blue, violet) feel calm. Near-black feels elegant.
2. **Tint the page.** Take the brand hue, or a warm or cool neighbour, almost to white: `#fff8f3` for a warm red, `#f6f8fc` for navy, `#f7f4ec` for forest green. A tinted page is the cheapest way to look unlike a default app. Use pure white only for a clinical or strictly neutral product.
3. **Tint the text.** Never `#000000`. Use a near-black with the same tint as the page: `#2b1d16` on cream, `#0f172a` on cool white.
4. **Keep the proportions.** About 60% of a screen is the page, 30% is cards and other neutral surfaces, and 10% is the brand colour. The brand colour is for the one main action and the active item. The `bold` look, which fills the sidebar with it, is the exception.
5. **Check contrast.** Text needs a contrast of at least 4.5:1 with its background, and large headings 3:1. `primary` needs 4.5:1 with `background` too, because links are written in it: on a light page, a bright orange, yellow, lime or pink fails, and a deep shade of the same hue passes. save_theme and show_mockup work these out and tell you when one fails.
6. **Leave the text on the brand colour to the tool.** It picks black or white, whichever is easier to read. Light hues such as yellow, amber, lime, mint and sky take dark text. The rest take white.
7. **Keep red, green and amber for meaning.** Overdue, paid and pending badges already use them. A pure red or green `primary` makes every button look like an error or a success, so shift it: coral instead of red, teal or forest instead of plain green.

## Seeds to learn from

Each row is `primary`, `background`, `foreground`. Make your own with the method above, and don't reuse a row.

| Feel | primary | background | foreground |
| --- | --- | --- | --- |
| Warm, encouraging | `#c43d22` | `#fff8f3` | `#2b1d16` |
| Established, premium | `#1f3a2e` | `#f7f4ec` | `#1c1b18` |
| Dependable, exact | `#1d3a8a` | `#f6f8fc` | `#0f172a` |
| Playful, loud | `#7c3aed` | `#fdf4ff` | `#1e1033` |
| Earthy, handmade | `#a8481f` | `#f6efe6` | `#2a1f17` |
| Fresh, healthy | `#0f766e` | `#f3faf8` | `#10201e` |
| Romantic, bright | `#be185d` | `#fff5f7` | `#2a0f1a` |
| Strict, monochrome | `#18181b` | `#fafafa` | `#18181b` |

## Dark mode

Leave `dark` out and the tool makes a dark version: a near-black page tinted with `primary`, and near-white text. For a product that is dark by nature, set `"mode": "dark"` and choose the `dark` colours yourself:

| Feel | primary | background | foreground |
| --- | --- | --- | --- |
| Terminal, alive | `#4ade80` | `#0b0f0c` | `#d7e4da` |
| Night, focused | `#fbbf24` | `#0b1020` | `#e6e9f2` |
| Studio, electric | `#f472b6` | `#120d14` | `#f1e7ee` |

- The page is never pure black and the text never pure white. Both are tinted, like the rows above.
- A brand colour on a dark page should be lighter and a little less vivid than on a light page.

## More control

Set any other token to make a deliberate difference. The tokens are those of shadcn/ui, where each surface has a `-foreground` for the text on it:

- `"card": "#ffffff"`: white cards on a tinted page. Otherwise a card is slightly lighter than the page.
- `"border": "#1c1b18"`: strong, dark outlines.
- `"muted-foreground"`: the colour of secondary text. Keep 4.5:1 against the page.
- `"sidebar"` and `"sidebar-foreground"`: a sidebar with a colour of its own.
- `"destructive"`: the colour of delete buttons, if red clashes with the brand.
