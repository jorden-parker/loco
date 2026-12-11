# Typography

The typefaces are the strongest part of a product's look. You set two font-family lists, `fonts.heading` and `fonts.body`, and `headingWeight`. Sizes, line height and spacing are set by the components.

Mockups are drawn with the fonts installed on the user's computer, and nothing is downloaded. So every list names a first choice, then the same kind of typeface on other systems, then a generic family. If the first choice is missing, show_mockup says so.

## Rules

1. Use at most two families: one for headings and one for body. One family for both is fine; then make the headings heavier.
2. Pair by contrast, not by similarity: a serif heading with a sans body, or a heading with character and a neutral body. Two similar sans typefaces look like a mistake.
3. Body text must be plain to read: a sans or a book serif. Never set body in a display, handwritten, condensed or didone typeface.
4. Monospace says "code" or "data". Use it for developer and data tools, not to look modern.
5. Serif reads as traditional and trustworthy, sans as modern and clean, slab as sturdy, rounded as friendly, condensed as urgent, handwritten as personal. Neither serif nor sans is easier to read on a modern screen, so choose by character.
6. Avoid thin weights. Headings: 400 for a didone or old-style serif, 600 to 700 for most sans typefaces, 700 to 800 for slabs and loud brands.
7. The product's name in the logo is set in the heading typeface, so the heading choice is also the wordmark.

## Font lists by character

Copy a list whole, or put another installed typeface in front of it.

| Character | font-family list |
| --- | --- |
| Neutral, modern | `Inter, Roboto, 'Helvetica Neue', 'Arial Nova', 'Nimbus Sans', Arial, sans-serif` |
| Geometric, clean, friendly | `Avenir, Montserrat, Corbel, 'URW Gothic', source-sans-pro, sans-serif` |
| Humanist, warm | `Seravek, 'Gill Sans Nova', Ubuntu, Calibri, 'DejaVu Sans', source-sans-pro, sans-serif` |
| Classical, calm | `Optima, Candara, 'Noto Sans', source-sans-pro, sans-serif` |
| Rounded, playful | `ui-rounded, 'Hiragino Maru Gothic ProN', Quicksand, Comfortaa, Manjari, 'Arial Rounded MT', 'Arial Rounded MT Bold', Calibri, source-sans-pro, sans-serif` |
| Industrial, condensed | `Bahnschrift, 'DIN Alternate', 'Franklin Gothic Medium', 'Nimbus Sans Narrow', sans-serif-condensed, sans-serif` |
| Book serif, trustworthy | `Charter, 'Bitstream Charter', 'Sitka Text', Cambria, serif` |
| Old-style serif, literary | `'Iowan Old Style', 'Palatino Linotype', 'URW Palladio L', P052, serif` |
| Didone, fashion and luxury | `Didot, 'Bodoni MT', 'Noto Serif Display', 'URW Palladio L', P052, Sylfaen, serif` |
| Slab, sturdy and confident | `Rockwell, 'Rockwell Nova', 'Roboto Slab', 'DejaVu Serif', 'Sitka Small', serif` |
| Antique, vintage and friendly | `Superclarendon, 'Bookman Old Style', 'URW Bookman', 'URW Bookman L', 'Georgia Pro', Georgia, serif` |
| Code | `ui-monospace, 'Cascadia Code', 'Source Code Pro', Menlo, Consolas, 'DejaVu Sans Mono', monospace` |
| Typewriter | `'Nimbus Mono PS', 'Courier New', monospace` |
| Handwritten, headings only | `'Segoe Print', 'Bradley Hand', Chilanka, TSCu_Comic, casual, cursive` |

## More typefaces that come with the system

For a look of its own, put one of these first, followed by the list above with the same character.

- **macOS, sans:** Avenir Next, Futura, Gill Sans, Helvetica Neue, Optima, Trebuchet MS, Verdana, Avenir Next Condensed, DIN Condensed
- **macOS, serif:** Baskerville, Big Caslon, Bodoni 72, Cochin, Hoefler Text, Palatino, Georgia, American Typewriter
- **macOS, display and handwritten, for headings only:** Copperplate, Phosphate, Marker Felt, Noteworthy, Chalkboard, Snell Roundhand, SignPainter
- **macOS, monospace:** Menlo, Monaco, Courier New
- **Windows, sans:** Segoe UI, Bahnschrift, Calibri, Candara, Corbel, Franklin Gothic Medium, Trebuchet MS, Verdana
- **Windows, serif:** Cambria, Constantia, Georgia, Palatino Linotype, Sitka
- **Windows, monospace and handwritten:** Cascadia Code, Consolas, Courier New, Ink Free, Segoe Print

Example: `"heading": "Futura, Avenir, Montserrat, Corbel, sans-serif"`.

## Pairings that work

| Feel | Heading | Body | Heading weight |
| --- | --- | --- | --- |
| Premium, editorial | Didone | Classical or humanist sans | 400 |
| Trustworthy, established | Book serif | Neutral sans | 600 |
| Literary, calm | Old-style serif | Old-style serif | 500 |
| Clean, friendly | Geometric sans | Geometric sans | 700 |
| Playful | Rounded | Rounded | 700 |
| Bold, confident | Slab | Neutral or rounded sans | 800 |
| Technical | Code | Code, or neutral sans | 600 |
| Sporty, urgent | Industrial | Neutral sans | 700 |
| Warm, vintage | Antique | Humanist sans | 700 |
| Handmade | Handwritten | Humanist sans | 400 |

These are starting points. A product can break a pairing on purpose, such as a bank in a rounded typeface to feel approachable, as long as rule 3 holds.
