---
type: reference
title: "Compose paragraphs and special inline text"
description: "Control line breaks, Japanese spacing, vertical text, figures and footnotes."
package_version: "1.4.0"
---

# Compose paragraphs and special inline text

Use after [root opt-in](enable.md). Set `paragraph: {}` on a band or on `staticText` or immediate `textField`. Element settings replace the band settings. Keep `evaluationTime` omitted or `now` and rotation zero. Supply every font via `fontMap`. Use positive inner width. A horizontal paragraph can use zero minimum height.

Use `paragraph: { orphans: 2, widows: 2 }` as a starting point. See [ParagraphDef](../reference/template/structure.md) for the float and footnote shapes.

* Ordinary horizontal paragraphs balance legal line breaks by minimizing squared unused widths including the final line. Explicit newlines separate paragraphs. Justification skips the last line of each. Special inline runs, tabs, vertical text, Japanese adjustment or a float use available space line by line.
* `orphans` is the minimum number of lines before a split. `widows` is the minimum remaining after it. Both default to 2 and require positive integers. A move before the first line reevaluates page-dependent values. Impossible splits on a fresh area throw. Test exact-fit and one-line-over cases.
* `japanese` adjusts spacing between Japanese and Western text and selected punctuation pairs. `hangingPunctuation` allows U+3001 and U+3002 beyond the end. Leave space outside the box.
* Set style `writingMode` to `vertical-rl` or `vertical-lr`. Give the text box positive height for the line length and enough width for columns. Enable `markup: "html"` or `"styled"` for `<ruby><rb>AB</rb><rt>ab</rt></ruby>`, `<tcy>12</tcy>`, `<warichu>AB CD</warichu>`, `<sup>` and `<sub>`. Each ruby base stays with its reading. Use successive `<rb>` and `<rt>` pairs inside one `<ruby>` element to permit breaks between pairs. Combined horizontal digits require vertical writing. A two-line note needs a legal split. Test the actual script and font.
* A horizontal `float` must fit with the paragraph. By default it reserves its rectangular width plus `gap` at the chosen side. For an irregular shape set `float.contour` to at least three vertices in figure-local points, all within the figure rectangle. Each line clears the outermost edge across its full height.
* A `footnote` without paragraph settings reserves a fixed band above the footer on the page receiving the first line. For a note that can continue onto another page, set `footnote.paragraph` on the note band and supply one measured text element. Configure the note's own `orphans` and `widows` there. Nested notes and floats are unsupported. Test intersecting columns and bottom reservations with [preflight](preflight.md).

## API reference

[Text layout](../reference/reports/text.md)
