# Render tree and drawing backends

* [Document, page and drawable nodes](tree.md) - Traverse groups in child order.
* [Structure tags and accessibility attributes](tags.md) - Set tagging and language on the document.
* [Resolved device state](device.md) - Keep device settings on their originating group and validate before rasterizing.
* [Backend contract and render lifecycle](backend.md) - Implement the required RenderBackend methods and keep save and restore balanced.
* [Backend paint values](paints.md) - Consume resolved paint geometry through drawing callbacks.
* [Canvas surfaces, cache and viewport](canvas.md) - Use CanvasBackend.renderPage for a laid-out page or PdfCanvasViewer for PDF bytes.
* [SVG page backend](svg.md) - Create one instance, render the complete document, then call getPages.
* [PDF backend and output settings](pdf.md) - Construct with a fonts record, render once and collect toUint8Array after the document ends.
* [Raster operations and transparency](raster.md) - Keep pixel offsets and channel layouts distinct.
* [ICC conversion and overprint](color.md) - Inspect the profile before creating the process transform.
* [Drawable geometry, resources and interactive nodes](shapes.md) - Keep geometry in parent coordinates.
* [Positioned text and shaped runs](text.md) - Read fontId and fontSize from the node.
