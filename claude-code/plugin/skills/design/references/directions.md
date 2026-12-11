# Four finished themes

Four products, four looks, all from the same components. Read them to see how a direction in words becomes typefaces, colours, corners and a mark. Don't reuse them: a theme copied from here makes the product look like an example.

## Tally, a habit tracker for people starting out

Direction: "Warm, encouraging, light. Signature: a coral check in a soft round world."
A consumer app that should feel like a friend, so: a geometric sans in one family, coral instead of an alarming red, a cream page, very round corners, and the check as the mark.

```json
{
  "look": "friendly",
  "colours": { "primary": "#ff6b4a", "background": "#fff8f3", "foreground": "#2b1d16" },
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

Direction: "Established, exact, quiet. Signature: a didone heading over hairline rules."
Money and reputation, so: a fashion serif for headings at a light weight, a calm classical sans for the figures, forest green on paper, almost square corners, and a letter in a ruled square.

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

Direction: "Fast, exact, alive. Signature: terminal green on near-black, everything monospaced."
People look at it all day beside a terminal, so: dark by default, one code typeface for everything, a green that reads as "running", square corners, and a prompt as the mark.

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

Direction: "Loud, joyful, sturdy. Signature: a violet flower and chunky slab headings."
For children and their parents, so: a heavy slab that looks like a picture-book title, a rounded body, violet on lilac, thick outlines from the bold look, and a flower with one yellow centre.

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
| Mark | a check | a letter | a prompt | a flower |

No two share a typeface, a page colour or a corner radius. That is the test for a new theme too: put it beside these four, and if it could be mistaken for one of them, change it.
