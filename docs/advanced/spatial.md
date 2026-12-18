---
type: recipe
title: "Measure PDF pages and inspect media or 3D scenes"
description: "Select coordinate systems, media fitting and scene decoders by input."
package_version: "1.0.1"
---

# Measure PDF pages and inspect media or 3D scenes

* Obtain `importPageProperties(index).measurementViewports` from [PdfImporter](../reference/pdf/import.md). Select a viewport by point and validate it. Preserve box origin, scale ratio, number formats and coordinate system. Use the [measurement converters](../reference/pdf/measurement.md) for round trips. Compare both `value` and `formatted` for distance, area, angle or slope. The Raw helpers preserve measurement and point-data dictionaries.
* For [media](../reference/pdf/media.md), validate source type and base URL before resolution. Resolve temporal sections against their playback context. `computePdfMediaPlacement(200, 100, 100, 100, 0)` fits to 100 × 50 centered at y=25. Mode 1 covers with clipping, 2 stretches, and 3 through 5 retain intrinsic size with different scrolling or clipping behavior.
* Inspect [3D annotations](../reference/pdf/annotation-media.md) to identify the payload. Pass decoded stream bytes to `decodeU3dScene` or `decodePrcScene`. Check `calculatePdf3DSceneBounds` for empty geometry. Supply scene coordinates to `measurePdf3DScene`. [renderPdf3DPoster](../reference/pdf/scene.md) returns content and primitives at the requested dimensions. Inspect the poster separately from the embedded model.
