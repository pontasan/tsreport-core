---
type: recipe
title: "Load and register fonts"
description: "Build the FontMap and renderer font record from the same binary data and check coverage."
package_version: "1.4.0"
---

# Load and register fonts

Use the returned `fontMap` in `createReport(template, data, { fontMap })` and `fonts` in `renderToPdf(doc, { fonts })`. `Font.load(buffer, options?)` takes an `ArrayBuffer`. Use `Uint8Array.from(bytes).buffer` for a Node Buffer or a view into a larger allocation. Use `await response.arrayBuffer()` after checking HTTP success in browsers. Supported containers include TTF, OTF, TTC, OTC, WOFF, WOFF2 and EOT. `fontIndex` selects a collection face starting at zero.

```ts
import { Font, TextMeasurer, type FontMap } from 'tsreport-core'

export function registerFonts(bodyBytes: ArrayBuffer, boldBytes: ArrayBuffer) {
  const body = Font.load(bodyBytes)
  const bold = Font.load(boldBytes)
  const fonts = { default: body, heading: bold }
  const fontMap: FontMap = new Map()
  for (const [id, font] of Object.entries(fonts)) fontMap.set(id, new TextMeasurer(font))
  return { fontMap, fonts }
}
```

* Layout needs `Map<string, TextMeasurer>`. PDF, SVG and Canvas accept `Record<string, Font>`. Register `default` and every `fontFamily`, table `fontId`, math font and TOC font. For the bold face above set `fontFamily: "heading"` on the style.
* Editable documents can use `builtin:NotoSansJP` and `builtin:STIXTwoMath`. These IDs do not supply font files. Register each referenced face in both maps, including the math face for formulas. Crosstab labels and barcode captions use `default`. Table cells use it when no cell or column font ID resolves.
* Inspect `checkGlyphCoverage(doc, fonts)` before [rendering](../output/pdf.md). Each issue has `page` (one-based), `fontId`, `text`, `missingChars` and `missingCodePoints`. This check visits text nodes and skips unregistered fonts. Check IDs separately using [tree inspection](../verify/checks.md).
* PDF text defaults to `pdfFontMode: "embedded"`. Check `font.embeddingPermissions` and the font's license. `pdfFontMode: "reference"` depends on the viewing environment. `outlineText: true` produces paths and loses ordinary searchable text. These are element properties.
* Load once per face. For variable fonts inspect `font.variationAxes` and use `variation: { wght: 700 }` on a style with that axis. `font.setVariation(...)` changes instance state. Omitted axes return to their defaults. Plain text fields and static text can select an in-range `wght` of 400 or 700 automatically. For tables, crosstabs, markup and flowing paragraphs choose the intended face explicitly. Canvas and SVG can reset variation coordinates after drawing. Keep per-run settings in the style and avoid mutating shared faces.
* Check `font.embeddingPermissions` before subsetting or embedding. Restricted embedding, bitmap-only data and a no-subsetting flag can prevent PDF creation or subset generation. See [PDF font selection](../reference/render/pdf.md).

See [shaping and measurement](measurement.md) for line fitting and vertical text.

## API reference

* [Font methods and properties](../reference/fonts/face.md)
* [Metrics, glyphs, shaping and measurement](../reference/fonts/metrics.md)
