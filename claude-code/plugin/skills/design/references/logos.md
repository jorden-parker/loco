# Logos

`logo` is a list of 2 to 5 shapes on a 32 by 32 grid. They are drawn in order, later shapes on top. The mark is shown 20 pixels wide in the sidebar, and larger by the Logo component, with the product's name beside it in the heading typeface.

## Rules

1. **One idea.** A check for habits, a leaf for plants, a prompt for a terminal, a letter in a shape. Not two ideas joined together.
2. **Simple geometry.** Circles, rectangles, triangles, and strokes at angles of 45 or 90 degrees. Few shapes and few corners.
3. **It must work 16 pixels wide.** No stroke thinner than 2.5, no gap smaller than 3, no detail smaller than 4.
4. **It must work in one colour.** Use `primary`, and at most one second colour for a single accent.
5. **A clear outline.** Squint: the silhouette alone should be recognisable, and roughly square.
6. **Stay inside the grid.** Keep everything between 1 and 31. The centre is 16, 16.
7. **Centre by eye.** A triangle or a letter looks centred when it sits a little lower or further right than the exact middle.
8. **Not the first thing that comes to mind.** A letter in a circle is a fair start, but ask what this product has that others don't.

## Shapes

| Shape | Fields |
| --- | --- |
| `circle` | `cx`, `cy`, `r` |
| `rect` | `x`, `y`, `width`, `height`, and `radius` for round corners |
| `path` | `d`, in SVG path commands: `M x y` move, `L x y` line, `Q cx cy x y` curve, `A rx ry 0 0 1 x y` arc, `Z` close |
| `text` | `text` (1 to 3 letters), and `x`, `y`, `size`, `weight` if the default centre and size don't fit |

Every shape takes `fill`, `stroke`, `strokeWidth` and `opacity`. A colour is `primary`, `primary-foreground`, `foreground`, `background`, `none` or a hex value. With nothing set, a shape is filled with `primary`, and text on top of another shape is `primary-foreground`. For an outline, set `stroke`, `strokeWidth` and `"fill": "none"`.

## Marks to learn from

A check in a disc, for a habit tracker:

```json
{ "logo": [
  { "shape": "circle", "cx": 16, "cy": 16, "r": 15 },
  { "shape": "path", "d": "M9 16.5 L14 21.5 L23 11", "stroke": "primary-foreground", "strokeWidth": 3.5, "fill": "none" }
] }
```

A prompt, for a developer tool:

```json
{ "logo": [
  { "shape": "path", "d": "M5 8 L15 16 L5 24", "stroke": "primary", "strokeWidth": 4, "fill": "none" },
  { "shape": "rect", "x": 17, "y": 21, "width": 11, "height": 4 }
] }
```

A flower of five discs, with the one second colour in the middle:

```json
{ "logo": [
  { "shape": "circle", "cx": 16, "cy": 7, "r": 6 },
  { "shape": "circle", "cx": 25, "cy": 16, "r": 6 },
  { "shape": "circle", "cx": 16, "cy": 25, "r": 6 },
  { "shape": "circle", "cx": 7, "cy": 16, "r": 6 },
  { "shape": "circle", "cx": 16, "cy": 16, "r": 5, "fill": "#fbbf24" }
] }
```

Two peaks, for travel or the outdoors:

```json
{ "logo": [
  { "shape": "path", "d": "M2 27 L12 9 L22 27 Z" },
  { "shape": "path", "d": "M14 27 L22 14 L30 27 Z", "opacity": 0.6 }
] }
```

A leaf, drawn with two curves and a vein:

```json
{ "logo": [
  { "shape": "path", "d": "M5 27 Q5 5 27 5 Q27 27 5 27 Z" },
  { "shape": "path", "d": "M5 27 L18 14", "stroke": "primary-foreground", "strokeWidth": 2.5, "fill": "none" }
] }
```

Rising bars, for analytics or finance:

```json
{ "logo": [
  { "shape": "rect", "x": 3, "y": 18, "width": 7, "height": 11, "radius": 2 },
  { "shape": "rect", "x": 12.5, "y": 11, "width": 7, "height": 18, "radius": 2 },
  { "shape": "rect", "x": 22, "y": 3, "width": 7, "height": 26, "radius": 2 }
] }
```

A letter in an outlined square, for a formal product:

```json
{ "logo": [
  { "shape": "rect", "x": 2, "y": 2, "width": 28, "height": 28, "stroke": "primary", "strokeWidth": 2.5, "fill": "none" },
  { "shape": "text", "text": "L", "size": 20, "weight": 400, "fill": "primary" }
] }
```

Two overlapping rings, for a product that connects people:

```json
{ "logo": [
  { "shape": "circle", "cx": 12, "cy": 16, "r": 9, "stroke": "primary", "strokeWidth": 3.5, "fill": "none" },
  { "shape": "circle", "cx": 20, "cy": 16, "r": 9, "stroke": "primary", "strokeWidth": 3.5, "fill": "none", "opacity": 0.55 }
] }
```

After saving, show a page and read the screenshot. If the mark is a blob at sidebar size, remove a shape or thicken a stroke.
