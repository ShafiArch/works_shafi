# Logos for the timeline circles

Each file here is the small logo inside one circle on the timeline, named after the item or the work it belongs to:

| File | Shows on |
| --- | --- |
| `target2plan.svg`, `kybele.svg`, `lego-city.svg` ... | that work, on the front page and in All projects |
| `graduate-studies.svg`, `undergraduate-studies.svg`, `flipbook.svg` | those front page items |

The files here now were made by the site from its animated line drawings, as a start. **To use your own design, replace a file with yours under the same name** (on GitHub: open this folder, *Add file*, *Upload files*, drop the file in, *Commit changes*). The site shows it a minute or two later.

- **Format:** SVG is best (sharp at every size). PNG or WebP work too, about 400 px square. If you change the format, delete the old file: an SVG wins over a PNG of the same name.
- **Drawing:** a square artboard, the drawing centred with a little margin, on a transparent background. Line weight about 1 to 2 % of the width reads well at the small size of the circles.
- **Colour:** draw it in any one colour. With *Logo colours: Match the circle* (the layout editor, Timeline, Circles) the site uses only its shapes and paints them: white in a filled circle, the circle's colour in an outline, right in every theme. Choose *As designed* to keep your own colours.
- **New items:** a logo for a new timeline item or work is a new file named after its id (shown in the layout editor under the item's *Logo*). The site lists the files in `content/logos.json`; the upkeep workflow updates that list after every commit, so nothing else needs editing.
- **Size and position** in the circle: the Cover animation tool, Timeline.
- **Back to the animated drawings:** the layout editor, Timeline, Circles, *Inside the circles: Animated drawings*. An item without a logo file always shows its drawing.
