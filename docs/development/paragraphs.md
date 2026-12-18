---
type: reference
title: "Compose paragraphs and special inline text"
description: "Control line breaks, Japanese spacing, vertical text, figures and footnotes."
package_version: "1.0.2"
channel: development
snapshot: "2026-12-18"
---

# 1.0.2 development — Compose paragraphs and special inline text

Use after [root opt-in](enable.md). Set `paragraph: {}` on a band or on `staticText` or immediate `textField`. Element settings replace the band settings. Keep `evaluationTime` omitted or `now` and rotation zero. Supply every font via `fontMap`. Use positive inner width. A horizontal paragraph can use zero minimum height.

```text
interface ParagraphDef {
  orphans?: number
  widows?: number
  japanese?: boolean
  hangingPunctuation?: boolean
  float?: { side: 'left' | 'right', gap?: number, element: ImageDef | SvgElementDef | RectangleDef }
  footnote?: BandDef
}
```

* Ordinary horizontal paragraphs balance legal line breaks by minimizing squared unused widths including the final line. Explicit newlines separate paragraphs. Justification skips the last line of each. Special inline runs, tabs, vertical text, Japanese adjustment or a float use available space line by line.
* `orphans` is the minimum number of lines before a split. `widows` is the minimum remaining after it. Both default to 2 and require positive integers. A move before the first line reevaluates page-dependent values. Impossible splits on a fresh area throw. Test exact-fit and one-line-over cases.
* `japanese` adjusts spacing between Japanese and Western text and selected punctuation pairs. `hangingPunctuation` allows U+3001 and U+3002 beyond the end. Leave space outside the box.
* Set style `writingMode` to `vertical-rl` or `vertical-lr`. Give the text box positive height for the line length and enough width for columns. Enable `markup: "html"` or `"styled"` for `<ruby><rb>AB</rb><rt>ab</rt></ruby>`, `<tcy>12</tcy>`, `<warichu>AB CD</warichu>`, `<sup>` and `<sub>`. Ruby units stay together. Combined horizontal digits require vertical writing. A two-line note needs a legal split. Test the actual script and font.
* A horizontal `float` reserves its rectangular width plus `gap` at the specified side until its height is cleared. It must fit with the paragraph. `footnote` reserves a fixed band above the footer on the page receiving the first line. Test intersecting columns and bottom reservations with [preflight](preflight.md).
