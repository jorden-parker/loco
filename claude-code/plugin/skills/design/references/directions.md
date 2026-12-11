# Four finished brands

Four products, four brands, four looks, all from the same components. Read them to see how the brand lines become a mark, typefaces, colours and corners. Don't reuse them: a theme copied from here makes the product look like an example.

## Tally, a habit tracker for people starting out

- People: someone trying again after giving up, on a phone, a little unsure.
- Promise: one tap a day, and you see the days add up.
- Personality: warm, encouraging, light. Not strict.
- World: a wall calendar, a terracotta mug, a felt-tip tick.
- Signature: a red-clay check in a soft round world.

So: the mark is the check itself (what it does for them). A geometric sans in one family is light and friendly. A warm red, deep enough to read as a link, is encouraging where a pure red would warn. A cream page and very round corners keep it soft.

```json
{
  "look": "friendly",
  "colours": { "primary": "#c43d22", "background": "#fff8f3", "foreground": "#2b1d16" },
  "fonts": { "heading": "Avenir Next, Avenir, Montserrat, Corbel, sans-serif", "body": "Avenir Next, Avenir, Montserrat, Corbel, sans-serif" },
  "headingWeight": 700,
  "radius": 18,
  "logo": [
    { "shape": "circle", "cx": 16, "cy": 16, "r": 15 },
    { "shape": "path", "d": "M9 16.5 L14 21.5 L23 11", "stroke": "primary-foreground", "strokeWidth": 3.5, "fill": "none" }
  ]
}
```

## Ledger, invoicing for an established studio

- People: a studio's partner, at a desk, once a week, careful with money.
- Promise: every invoice looks like it came from a firm twice the size.
- Personality: established, exact, quiet. Not chatty.
- World: engraved letterhead, a green banker's lamp, ruled ledger paper.
- Signature: a didone heading over hairline rules.

So: the mark is the name's letter in a ruled box (a monogram suits a formal brand). A didone at weight 400 is established, and a calm classical sans keeps figures exact. Forest green on paper is quiet money. Corners are almost square.

```json
{
  "look": "editorial",
  "colours": { "primary": "#1f3a2e", "background": "#f7f4ec", "foreground": "#1c1b18" },
  "fonts": { "heading": "Didot, 'Bodoni MT', 'Noto Serif Display', serif", "body": "Optima, Candara, 'Noto Sans', sans-serif" },
  "headingWeight": 400,
  "radius": 2,
  "logo": [
    { "shape": "rect", "x": 2, "y": 2, "width": 28, "height": 28, "stroke": "primary", "strokeWidth": 2.5, "fill": "none" },
    { "shape": "text", "text": "L", "size": 20, "weight": 400, "fill": "primary" }
  ]
}
```

## Relay, a deploy tool for developers

- People: developers, all day, beside a terminal, impatient.
- Promise: you see a deploy go out as it happens.
- Personality: fast, exact, alive. Not decorated.
- World: a terminal window, a server rack's green lights, a keyboard.
- Signature: terminal green on near-black, everything monospaced.

So: the mark is a prompt (the thing they work in). One code typeface for everything is exact. Dark by default suits people who look at it all day, and a green that reads as "running" is alive. Corners are square.

```json
{
  "look": "technical",
  "mode": "dark",
  "dark": { "primary": "#4ade80", "background": "#0b0f0c", "foreground": "#d7e4da" },
  "fonts": { "heading": "ui-monospace, 'Cascadia Code', Menlo, Consolas, monospace", "body": "ui-monospace, 'Cascadia Code', Menlo, Consolas, monospace" },
  "headingWeight": 600,
  "radius": 0,
  "logo": [
    { "shape": "path", "d": "M5 8 L15 16 L5 24", "stroke": "primary", "strokeWidth": 4, "fill": "none" },
    { "shape": "rect", "x": 17, "y": 21, "width": 11, "height": 4 }
  ]
}
```

## Bloom, a reading app for children

- People: children of five to eight with a parent, on a tablet, on the sofa.
- Promise: a story finished earns a petal.
- Personality: loud, joyful, sturdy. Not babyish.
- World: wooden letter blocks, a picture book, a violet crayon flower.
- Signature: a violet flower and chunky slab headings.

So: the mark is the flower the child grows (the name, and what it does for them), with one yellow centre. A heavy slab looks like a picture-book title, with a rounded body for early readers. Violet on lilac is joyful, and the bold look's thick outlines are sturdy.

```json
{
  "look": "bold",
  "colours": { "primary": "#7c3aed", "background": "#fdf4ff", "foreground": "#1e1033" },
  "fonts": { "heading": "Rockwell, 'Rockwell Nova', 'Roboto Slab', serif", "body": "ui-rounded, 'Hiragino Maru Gothic ProN', Quicksand, 'Arial Rounded MT Bold', sans-serif" },
  "headingWeight": 800,
  "radius": 14,
  "logo": [
    { "shape": "circle", "cx": 16, "cy": 7, "r": 6 },
    { "shape": "circle", "cx": 25, "cy": 16, "r": 6 },
    { "shape": "circle", "cx": 16, "cy": 25, "r": 6 },
    { "shape": "circle", "cx": 7, "cy": 16, "r": 6 },
    { "shape": "circle", "cx": 16, "cy": 16, "r": 5, "fill": "#fbbf24" }
  ]
}
```

## What changed between them

| | Tally | Ledger | Relay | Bloom |
| --- | --- | --- | --- | --- |
| Heading | geometric sans, 700 | didone, 400 | code, 600 | slab, 800 |
| Page | cream | paper | near-black | lilac |
| Corners | 18 | 2 | 0 | 14 |
| Look | friendly | editorial | technical | bold |
| Mark from | what it does | the name | the thing handled | the name |

No two share a typeface, a page colour or a corner radius, because no two share a brand. That is the test for a new theme too: put it beside these four, and if it could be mistaken for one of them, sharpen its brand lines and choose again.
