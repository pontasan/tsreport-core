# PDF objects and interactive features

* [Parse objects, resolve page trees and merge files](objects.md) - Use parsePdf for a complete file and parsePdfObject for one serialized value.
* [Rewrite, append revisions, linearize and redact](edit.md) - Use an incremental update to preserve the original byte prefix.
* [Importer, pages and font resources](import.md) - Use PdfImporter.open for reusable parsing and importPage for a zero-based page.
* [Imported catalog and document metadata](import-catalog.md) - Read catalog entries with PdfImporter.
* [Imported annotations, fields and widgets](import-forms.md) - Inspect field values separately from their widget appearances.
* [Imported logical structure](import-tags.md) - Traverse semantic children in structure order.
* [Catalog, navigation, pages and output profiles](catalog.md) - Set document-wide preferences on PdfBackendOptions.
* [Files, portfolios and web capture](attachments.md) - Supply embedded files before referencing them in a collection.
* [Annotation variants and appearance geometry](annotations.md) - Select a subtype, target a page and provide its rectangle and subtype-specific data.
* [FDF and XFA data exchange](forms.md) - Use parseFdf for standalone form data.
* [XMP, language, extensions and output intent](metadata.md) - Build and parse XMP from synchronized metadata.
* [PDF fragment identifiers](fragments.md) - Parse and serialize a fragment to preserve parameters.
* [Measurement viewports, units and point data](measurement.md) - Validate the viewport, select by page point and convert coordinates before measuring.
* [Media references, timing and placement](media.md) - Validate the media definition, resolve URLs with the supplied bases, then resolve the temporal selection against the playback context.
* [U3D and PRC scenes and poster generation](scene.md) - Choose the decoder by stream subtype.
* [Page options, labels, separations and conformance](pages.md) - Use final page indices.
* [Media and 3D annotations](annotation-media.md) - Keep the scene, media source and poster with the annotation.
