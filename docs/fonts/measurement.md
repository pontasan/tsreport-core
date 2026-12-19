---
type: reference
title: "Measure, shape and subset text"
description: "Choose TextMeasurer, layoutText or Font methods for independent typography work."
package_version: "1.0.3"
---

# Measure, shape and subset text

Use a [loaded Font](setup.md) for the face and variation used in output.

```ts
import { TextMeasurer, layoutText, graphemeClusters, type Font } from 'tsreport-core'

export function inspectText(font: Font, text: string) {
  const measurer = new TextMeasurer(font)
  const width = measurer.measure(text, 12).width
  const layout = layoutText(text, measurer, 12, {
    maxWidth: 160, maxHeight: 60, direction: 'auto', textTruncate: 'ellipsisChar',
  })
  return { width, lines: layout.lines, height: layout.totalHeight, truncated: layout.truncated,
    clusters: graphemeClusters(text), glyphs: font.shapeText(text) }
}
```

* `measure` returns a width in pt at the requested size. `layoutText` takes a required `maxWidth`. Match line spacing, indents, writing mode, direction and OpenType settings to the element. Its default Unicode normalization is NFC. Use `unicodeNormalization: "none"` to retain the input sequence.
* In a [style](../elements/text.md), use `writingMode: "vertical-rl"` or `"vertical-lr"` for vertical columns. `direction: "rtl"`, `"ltr"` or `"auto"` controls bidirectional text. Preserve logical character order. Set `openTypeScript`, `openTypeLanguage` and `openTypeFeatures` when needed, e.g. `{ liga: 0 }` to disable a feature.
* For individual glyphs use `font.getGlyphId(codePoint)` then `font.getGlyph(id).outline`. For shaped runs use `font.shapeText(text, { direction: 'vertical' })` or horizontal shaping. Inspect `glyphId`, `cluster` (source code-point index), advances and offsets. Graphemes, UTF-16 units and shaped glyphs need not have equal counts.
* `font.subset(text)` returns an `ArrayBuffer`. `font.subsetWithMapping(text, extraGlyphIds)` also returns `oldToNewGlyphId` alongside `buffer`. Supply additional glyph IDs for variants. Use `subsetPreservingTables` to retain glyph IDs and variation tables. Reopen and shape the required strings to validate the subset.

## API reference

* [Metrics, glyphs, shaping and measurement](../reference/fonts/metrics.md)
* [Fit text in a box](../reference/reports/text.md)
