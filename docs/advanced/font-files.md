---
type: recipe
title: "Inspect and convert font resources"
description: "Choose a face, inspect shaping options, rasterize a glyph and package a web font."
package_version: "1.4.0"
---

# Inspect and convert font resources

Pass a single SFNT face as an ArrayBuffer. Expect WOFF2 bytes, layout features and metrics with the same glyph ID for U+0041.

```ts
import { Font } from 'tsreport-core'

export function packageFace(buffer: ArrayBuffer) {
  const face = Font.load(buffer)
  const gid = face.getGlyphId(65)
  if (gid === 0) throw new Error('Missing capital A')
  const bytes = face.toWoff2()
  const opened = Font.load(bytes)
  if (opened.getGlyphId(65) !== gid) throw new Error('Changed glyph mapping')
  return { bytes, features: opened.getOpenTypeLayoutFeatures(), metrics: opened.metrics }
}
```

* [Font](../reference/fonts/face.md) exposes names, glyph bounds, horizontal and vertical advances. Request `{ conformance: 'opentype-1.9.1' }` at load or call `validateOpenTypeConformance()` for strict checking. Check the actual cmap and [embedding flags](../reference/fonts/metadata.md) for the selected face.
* For variable faces inspect `variationAxes` and `namedInstances`. Call `setNamedInstance(index)` or `setVariation(coords)` before measuring. Use `getGlyphAtVariation` for a temporary instance. Preserve cluster associations through [shaping](../fonts/measurement.md). Query [AAT](../reference/fonts/aat.md) features and [Graphite](../reference/fonts/graphite.md) settings before requesting them.
* Use `face.getHintedGlyph(gid, ppem)` for device geometry and `face.rasterizeTrueTypeGlyph(gid, ppem)` for [bitmap output](../reference/fonts/raster.md). Check for absent bitmap data. For color inspect `getPaintTree`, `getColorLayers`, `getSvgGlyphDocument` and `getBitmapGlyphRender`. Resolve [palette entries and transforms](../reference/fonts/color.md) for the representation actually present.
* Use `toWoff()` or `toWoff2()` for one face. Inspect `webFontContainer` for metadata. [buildFontCollection](../reference/fonts/containers.md) accepts standalone SFNT buffers. Reopen with `fontIndex` or call `getCollectionFont`. Pass one string per face to `subsetCollection`. For a compressed collection use `wrapWoff2Collection`.
* Rebuilding a collection omits signatures. Sign the final resource with `signOpenTypeResource` if required. Reopen it and inspect `verifySignatures()`. Keep font and [PDF signatures](signatures.md) separate.

Read `font.embeddingPermissions` before packaging a subset. OS/2 `fsType` may require the entire font or prohibit embedding. See [font setup](../fonts/setup.md).
