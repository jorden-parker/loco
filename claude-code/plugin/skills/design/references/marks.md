# Marks, drawn out

Fourteen marks, grouped by where the idea came from. Read them to see how few shapes a mark needs. Don't copy one: a mark borrowed from here says nothing about your product.

## Shapes

| Shape | Fields |
| --- | --- |
| `circle` | `cx`, `cy`, `r` |
| `rect` | `x`, `y`, `width`, `height`, and `radius` for round corners |
| `path` | `d`, in SVG path commands: `M x y` move, `L x y` line, `Q cx cy x y` curve, `A rx ry 0 0 1 x y` arc, `Z` close |
| `text` | `text` (1 to 3 letters), and `x`, `y`, `size`, `weight` if the default centre and size don't fit |
| a part's name, such as `wheel` | nothing, or `size` (8 to 28) and `colour`. The tool draws it centred. `logos.md` lists the parts |

Every shape takes `fill`, `stroke`, `strokeWidth` and `opacity`. A colour is `primary`, `primary-foreground`, `foreground`, `background`, `none` or a hex value. With nothing set, a shape is filled with `primary`, and text on top of another shape is `primary-foreground`.

## Drawing on the grid

- The grid is 32 by 32 and its centre is 16, 16. Keep everything between 1 and 31, on whole or half numbers.
- Fill the grid: a mark that floats in the middle looks weak. A round mark can be 29 across and a square one 25, because a circle has to be bigger than a square to look the same size.
- One stroke width in a mark, between 2.5 and 4, never two. Stroke ends and corners are drawn round. Keep gaps at 3 or more.
- Keep angles simple: 45 and 90 degrees, or steps of 15.
- Later shapes sit on top. Cut a detail out of a shape by drawing it in `primary-foreground`.

## From the thing the product handles

A kiln's arch with its opening, for a pottery studio:

```json
{ "logo": [{ "shape": "path", "d": "M5 29 L5 15 A11 11 0 0 1 27 15 L27 29 Z" }, { "shape": "circle", "cx": 16, "cy": 19, "r": 4.5, "fill": "primary-foreground" }] }
```

A receipt with three lines, for invoicing:

```json
{ "logo": [{ "shape": "rect", "x": 6, "y": 3, "width": 20, "height": 26, "radius": 3 }, { "shape": "path", "d": "M11 11 L21 11 M11 17 L21 17 M11 23 L16 23", "stroke": "primary-foreground", "strokeWidth": 2.5 }] }
```

A leaf from two curves and a vein, for plants:

```json
{ "logo": [{ "shape": "path", "d": "M5 27 Q5 5 27 5 Q27 27 5 27 Z" }, { "shape": "path", "d": "M5 27 L18 14", "stroke": "primary-foreground", "strokeWidth": 2.5 }] }
```

A cup on its saucer, for a café:

```json
{ "logo": [{ "shape": "path", "d": "M5 8 L22 8 L22 17 A8.5 8.5 0 0 1 5 17 Z" }, { "shape": "path", "d": "M22 11 Q29 11 29 15 Q29 19 22 19", "stroke": "primary", "strokeWidth": 3 }, { "shape": "rect", "x": 4, "y": 27, "width": 19, "height": 3, "radius": 1.5 }] }
```

A prompt, for a developer tool:

```json
{ "logo": [{ "shape": "path", "d": "M5 8 L15 16 L5 24", "stroke": "primary", "strokeWidth": 4 }, { "shape": "rect", "x": 17, "y": 21, "width": 11, "height": 4 }] }
```

## From what the product does for its people

A check in a disc, for habits kept:

```json
{ "logo": [{ "shape": "circle", "cx": 16, "cy": 16, "r": 15 }, { "shape": "path", "d": "M9 16.5 L14 21.5 L23 11", "stroke": "primary-foreground", "strokeWidth": 3.5 }] }
```

Rising bars, for savings that grow:

```json
{ "logo": [{ "shape": "rect", "x": 3, "y": 18, "width": 7, "height": 11, "radius": 2 }, { "shape": "rect", "x": 12.5, "y": 11, "width": 7, "height": 18, "radius": 2 }, { "shape": "rect", "x": 22, "y": 3, "width": 7, "height": 26, "radius": 2 }] }
```

A pulse, for health or for a service being watched:

```json
{ "logo": [{ "shape": "path", "d": "M3 17 L10 17 L14 8 L19 25 L22 17 L29 17", "stroke": "primary", "strokeWidth": 3.5 }] }
```

A sun coming up, for a morning routine:

```json
{ "logo": [{ "shape": "path", "d": "M5 21 A11 11 0 0 1 27 21 Z" }, { "shape": "rect", "x": 2, "y": 24, "width": 28, "height": 4, "radius": 2 }] }
```

## From the name

A letter in a ruled square, for Ledger, a formal product:

```json
{ "logo": [{ "shape": "rect", "x": 2, "y": 2, "width": 28, "height": 28, "stroke": "primary", "strokeWidth": 2.5 }, { "shape": "text", "text": "L", "size": 20, "weight": 400, "fill": "primary" }] }
```

A crescent, for a sleep app called Moon:

```json
{ "logo": [{ "shape": "path", "d": "M21 3 A13.5 13.5 0 1 0 29 21 A11 11 0 0 1 21 3 Z" }] }
```

## From an idea

Two overlapping rings, for bringing people together:

```json
{ "logo": [{ "shape": "circle", "cx": 12, "cy": 16, "r": 9, "stroke": "primary", "strokeWidth": 3.5 }, { "shape": "circle", "cx": 20, "cy": 16, "r": 9, "stroke": "primary", "strokeWidth": 3.5, "opacity": 0.55 }] }
```

A ring around a dot, for focus:

```json
{ "logo": [{ "shape": "circle", "cx": 16, "cy": 16, "r": 13, "stroke": "primary", "strokeWidth": 3.5 }, { "shape": "circle", "cx": 16, "cy": 16, "r": 5 }] }
```

Two peaks, the far one fainter, for travel:

```json
{ "logo": [{ "shape": "path", "d": "M2 27 L12 9 L22 27 Z" }, { "shape": "path", "d": "M14 27 L22 14 L30 27 Z", "opacity": 0.6 }] }
```
