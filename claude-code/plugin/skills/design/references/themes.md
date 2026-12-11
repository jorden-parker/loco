# Themes: create, change, fix

A theme belongs to one project. It is the file `theme.json` in the project's folder in the mockups folder, and only save_theme writes it. Every mockup in the project is shown in it, so you set it once, not for each mockup. A project without a theme is shown in a preset look and accent colour.

## Create

Send everything in one call. Every field is optional, but a theme without fonts and colours changes little.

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

| Field | What it sets |
| --- | --- |
| `project` | Which project. Leave it out for the current folder's project. Pass it when you design from a brief |
| `brand` | The seven brand lines the look comes from: `product`, `people`, `promise`, `personality`, `world`, `name`, `signature`. Send it in the first call. See brand.md |
| `look` | The preset underneath: `classic` (plain), `friendly` (soft shadows, roomy, pill buttons), `technical` (hard borders, dense, small capital titles), `editorial` (flat sections under a rule, airy), `bold` (thick outlines, hard shadows, a sidebar in the primary colour) |
| `colours` | Light mode colours, as hex. See colour.md |
| `dark` | Dark mode colours, as hex. Leave it out and they are worked out from `primary` |
| `mode` | `"dark"` shows the product in dark mode by default. Then put its colours in `dark` |
| `fonts` | `heading` and `body`, each a CSS font-family list. See typography.md |
| `headingWeight` | 100 to 900: 400 for elegant serifs, 600 to 700 for most typefaces, 800 for loud ones |
| `radius` | Corner radius in pixels, 0 to 32. Buttons, fields and cards all follow it |
| `logo` | A list of shapes, each a part the tool draws by name or a shape you place. See logos.md for the idea and the parts, and marks.md for the shapes |

### Colour tokens

Set three and the rest follow: `primary` (buttons, links, the active nav item), `background` (the page) and `foreground` (the text).

These are worked out for you unless you set them: `primary-foreground` (black or white, whichever reads better on primary), `card`, `popover`, `muted`, `muted-foreground`, `secondary`, `accent`, `border`, `input`, `ring` and the `sidebar` tokens. They are the tokens of shadcn/ui, where each surface has a `-foreground` partner for the text on it. Set one only to make a deliberate difference, such as `"card": "#ffffff"` for white cards on a tinted page.

## Change

Read `theme.json` first. Then send only the fields that change. Everything else keeps its saved value.

```json
{ "colours": { "primary": "#0a7f5a" }, "radius": 4 }
```

- Inside `colours`, `dark` and `fonts`, only the keys you send change.
- `null` removes a value: `{"logo": null}` removes the logo, and `{"colours": {"card": null}}` goes back to the worked-out card colour.
- `logo` is replaced whole, so send every shape again.
- Open viewers update by themselves. You don't have to show the mockups again, but show one to check the result.

## Fix

The results of save_theme and show_mockup say what to fix:

- **"Left out"**: a value could not be used, such as a colour that isn't hex or a token that doesn't exist. Send it again, corrected.
- **"has a contrast of"**: text or buttons are hard to see. Text needs 4.5:1 against its background. Darken the darker colour or lighten the lighter one, then save again.
- **"isn't installed on this computer"**: the first typeface in a font list is missing, so the next one is shown. Put an installed one first. typography.md lists them.
- **A screenshot that looks wrong**: too much colour, a logo that is a blob, headings too heavy for their cards. Change one thing and save again.

## Dark mode

Every theme is also shown in dark mode. If you leave `dark` out, the tool makes it: a near-black page tinted with `primary`, near-white text, and the same `primary`, lightened if it would be too dark to see. Set `dark` when the dark version should have a character of its own:

```json
{ "mode": "dark", "dark": { "primary": "#4ade80", "background": "#0b0f0c", "foreground": "#d7e4da" } }
```

Use `"mode": "dark"` for products that people use in the dark or look at all day: code, music, video, games, monitoring.
