---
type: recipe
title: "Check print colors, compositing and output profiles"
description: "Preserve native paint values and test separations independently of RGB previews."
package_version: "1.0.1"
---

# Check print colors, compositing and output profiles

* `parseTemplateColor('cmyk(0,100,100,0)')` accepts process percentages and returns normalized components. `spot(Brand,0,100,100,0)` names a spot color and its alternate. Use `isPrintColor` to identify print values and `toDisplayColor` for preview. Retain the original color string for print.
* For [gradient and tile fills](../reference/template/paint.md), keep stops ordered, use matching coordinate bounds and preserve tile resources. For [PDF color spaces](../reference/template/colors.md), maintain component order, alternate spaces and function domains. Separate element opacity from group isolation and knockout.
* For [ICC workflows](../reference/render/color.md) inspect profile bytes with `inspectIccProfile`. Use `createPdfPrintColorTransform` with the intended profile and rendering intent. `resolvePdfPrintColor` resolves the paint. Check individual plates with `compositePdfPrintPlates` using the matching colorant list and overprint mode. An RGB preview cannot confirm plate values.
* `analyzePdfPageTransparency(bytes, index)` returns findings for one page. On a parsed file use `analyzeParsedPdfPageTransparency`. Inspect soft masks and transparency groups. [Raster helpers](../reference/render/raster.md) take explicit buffers. Validate device parameters before transfer and halftone operations. Keep a copy before in-place operations.
* Use [page options](../reference/pdf/pages.md) for boxes, labels and output intent data. Match page settings to target print conditions. For [PDF profiles](../output/pdf.md) verify metadata, font embedding and conformance on the actual bytes.
