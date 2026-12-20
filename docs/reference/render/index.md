# Render tree and drawing backends

* [Document, page and drawable nodes](tree.md) - RenderDocument, RenderPage, RenderNode and RenderGroup traversal.
* [Structure tags and accessibility attributes](tags.md) - StructureTag, roles, namespaces and accessibility attributes.
* [Resolved device state](device.md) - RenderDeviceParams, transfer functions and render halftones.
* [Backend contract and render lifecycle](backend.md) - render, renderPage, renderToPdf and the RenderBackend lifecycle.
* [Backend paint values](paints.md) - PaintValue, gradient stops, mesh, shading and tiling paint variants.
* [Canvas surfaces, cache and viewport](canvas.md) - CanvasBackend.renderPage, PdfCanvasViewer, renderPageToPng and CanvasRenderCache.
* [SVG page backend](svg.md) - SvgBackend, SvgBackendOptions and getPages.
* [PDF backend and output settings](pdf.md) - PdfBackendOptions, PDF resources, catalog and toUint8Array.
* [DXF CAD backend](../assets/dxf.md) - DxfBackend, renderToDxf, renderToDxfBytes and renderDxf.
* [Raster operations and transparency](raster.md) - In-place raster operations, device transfer, stroke adjustment and transparency.
* [ICC conversion and overprint](color.md) - parseTemplateColor, ICC transforms, overprint plates and transparency analysis.
* [Drawable geometry, resources and interactive nodes](shapes.md) - RenderLine, RenderRect, RenderPath, RenderImage, SVG and form nodes.
* [Positioned text and shaped runs](text.md) - RenderText, RenderGlyphRun, advances, offsets and clusters.
