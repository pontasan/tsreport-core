---
type: catalog
title: "Runtime API by task"
description: "Find a value export and jump to its declaration by use case."
package_version: "1.0.4"
---

# Runtime API by task

Use a value import from `tsreport-core`. Check [entry requirements](lookup.md) for file access and image decoding. `PdfCanvasViewer`, `renderPageToPng` and `prepareBrowserPdfImageResources` require `tsreport-core/browser`. Use the [type index](types.md) for type-only names. The worker is a side-effect import.

## Report creation and layout

* [Build and edit reports](reports/create.md) - createReport, createReportFromFile, findElementById, getElementChildren
* [Check the finished layout](reports/preflight.md) - preflight
* [Combine parts and insert contents](reports/books.md) - combineReports, createReportBook, insertTableOfContents
* [Node runtime integration](reports/runtime.md) - installNodeRuntime
* [Parse, evaluate and format expressions](reports/expressions.md) - ExpressionLanguageError, clearExpressionCache, clearParsedExpressionCache, evaluateExpression, evaluateExpressionAst, evaluateScopedExpression, formatExpressionValue, formatValue, parseExpressionSource, validateExpressionSource
* [Fit text in a box](reports/text.md) - layoutText, renderTextToGroup
* [Unicode boundaries, direction and coverage](reports/unicode.md) - canBreakGraphemeAt, checkGlyphCoverage, getBaseDirection, getMirrorChar, graphemeBreaks, graphemeClusters, normalizeUnicodeText, resolveBidi
* [Compose blocks, borders and barcodes](reports/blocks.md) - appendBorderNodes, buildBackgroundRect, flowLayout, lineStyleDash, renderBarcode
* [Lay out tables and crosstabs directly](reports/tables.md) - layoutCrosstab, layoutTable
* [Parse and lay out formulas](reports/math.md) - layoutMathFormula, parseMathLaTeX

## Render tree and drawing backends

* [Backend contract and render lifecycle](render/backend.md) - render, renderPage, renderToPdf
* [Canvas surfaces, cache and viewport](render/canvas.md) - CanvasBackend, CanvasRenderCache, PdfCanvasViewer, clearCanvasImageCache, renderPageToPng
* [SVG page backend](render/svg.md) - SvgBackend
* [PDF backend and output settings](render/pdf.md) - PdfBackend
* [Raster operations and transparency](render/raster.md) - PDF_PREDEFINED_SPOT_FUNCTIONS, adjustPdfStrokePath, adjustPdfStrokeWidth, applyDeviceRasterToComponents, applyDeviceRasterToRgba, blendPdfColor, compositePdfPixel, compositePdfTransparencyObject, evaluatePredefinedSpotFunction, extractPdfTransparencyGroup, flattenPdfPath, validateRenderDeviceParams
* [ICC conversion and overprint](render/color.md) - analyzeParsedPdfPageTransparency, analyzePdfPageTransparency, compositePdfOverprintRgba, compositePdfPrintPlates, createPdfPrintColorTransform, inspectIccProfile, isPrintColor, parseIccProfile, parseTemplateColor, resolvePdfPrintColor, toDisplayColor

## Font engine

* [Font methods and properties](fonts/face.md) - Font
* [Metrics, glyphs, shaping and measurement](fonts/metrics.md) - PathCommand, TextMeasurer
* [Font collections, subsets, WOFF and signatures](fonts/containers.md) - buildFontCollection, collectFontGlyphReferences, parseWoffMetadata, selectWoffMetadataLanguage, signOpenTypeResource, subsetFont, subsetFontPreservingTables, verifyOpenTypeSignatures, wrapWoff, wrapWoff2, wrapWoff2Collection
* [Hinting, bitmaps and rasterization](fonts/raster.md) - rasterizeTrueTypeHintingState, usesTrueTypeDropoutControl
* [Graphite features, glyphs and compression](fonts/graphite.md) - compressGraphiteTable, compressLz4Block, decompressLz4Block

## PDF objects and interactive features

* [Parse objects, resolve page trees and merge files](pdf/objects.md) - PdfDocument, PdfName, PdfRef, PdfStream, PdfString, collectPdfPages, decodePdfTextStringBytes, encodePdfTextStringBytes, mergePdfFiles, parsePdf, parsePdfObject
* [Rewrite, append revisions, linearize and redact](pdf/edit.md) - appendIncrementalUpdate, applyPdfRedactions, linearizePdf, rewritePdfToTraditional
* [Importer, pages and font resources](pdf/import.md) - PdfImporter, getPdfPageCount, importPdfPage, normalizePdfEmbeddedFont, parsePdfDateText, pdfStringToText
* [FDF and XFA data exchange](pdf/forms.md) - FdfDocument, decodePdfXfaXml, parseFdf, validatePdfXfa, writeFdf
* [XMP, language, extensions and output intent](pdf/metadata.md) - buildPdfXmpPacket, classifyPdfName, comparePdfSpecificationVersions, parsePdfPronunciationLexicon, parsePdfXmpPacket, requiredPdfVersionForExtensions, resolvePdfPronunciation, validateBcp47LanguageTag, validatePdfDestinationProfileReference, validatePdfDeveloperExtensions, validatePdfOpiMetadata, validatePdfSecondClassName, validatePdfThirdClassName, validatePdfXmpSynchronization
* [PDF fragment identifiers](pdf/fragments.md) - parsePdfFragmentIdentifier, resolvePdfFragmentIdentifier, serializePdfFragmentIdentifier
* [Measurement viewports, units and point data](pdf/measurement.md) - convertPdfMeasurementPointToPage, convertPdfPagePointToMeasurement, extractPdfPointDataCoordinates, formatPdfMeasurement, isPdfMeasurementViewport, measurePdfAngle, measurePdfArea, measurePdfPolyline, measurePdfSlope, pdfMeasurementFromRaw, pdfMeasurementToRaw, pdfMeasurementViewportFromRaw, pdfMeasurementViewportToRaw, pdfPointDataFromRaw, pdfPointDataToRaw, selectPdfMeasurementViewport, validatePdfMeasurementViewport
* [Media references, timing and placement](pdf/media.md) - computePdfMediaPlacement, resolvePdfMediaTemporalSelection, resolvePdfMediaUrl, validatePdfMediaBaseUrl, validatePdfMediaDefinition, validatePdfMediaMimeType, validatePdfMediaOffset
* [U3D and PRC scenes and poster generation](pdf/scene.md) - calculatePdf3DSceneBounds, decodePrcScene, decodeU3dScene, measurePdf3DScene, renderPdf3DPoster

## PDF protection and signatures

* [PDF signatures and policy](signatures/sign.md) - buildCmsSignedData, parseRsaPrivateKey, preparePdfDocumentTimestamp, signPdf, signRsaPkcs1Sha256, verifyPdfSignatures
* [Timestamps, certificates and validation evidence](signatures/time.md) - appendPdfLongTermValidation, buildRfc3161TimestampRequest, parseAndVerifyOcspResponse, parseAndVerifyX509Crl, parseRfc3161TimestampRequest, parseRfc3161TimestampToken, pdfVriKey, readPdfDocumentSecurityStore, verifyPdfLongTermValidation, verifyX509CertificateChain
* [Password and recipient encryption](signatures/encryption.md) - createPubSecEncryptionContext, recoverPubSecFileKey
* [Digest, key and signature primitives](signatures/primitives.md) - decryptPkcs8PrivateKey, deriveEdDsaPublicKey, hmac, pbkdf2, sha3_256, sha3_384, sha3_512, shake256, signEdDsa, verifyEdDsa

## Images, SVG and byte streams

* [Image inspection, PNG, JPEG and JBIG2](assets/images.md) - decodeBase64, decodeJbig2, decodeJbig2Pages, decodeJpegSamples, decodeJpegToRgba, decodeJpegToRgbaWithSamples, decodePng, decompressPng, detectImageFormat, getImageDimensions, normalizeImageData, parseJpegInfo, parsePngInfo
* [WebP, AVIF and raster decoders](assets/modern.md) - createNodeExternalRasterImageDecoder, createPureRasterImageDecoder, decodeAvif, decodeWebp, extractPrimaryAv1Payload, getDefaultRasterImageDecoder, parseAvifInfo, parseWebpInfo, setDefaultRasterImageDecoder
* [Browser image preparation](assets/browser.md) - prepareBrowserPdfImageResources
* [SVG parsing, paths and source vectors](assets/svg.md) - buildSvgPathD, materializePdfSourceVector, materializePdfSourceVectorPath, parseSvg, parseSvgPath, renderSvg, renderSvgGlyph
* [Binary I/O and compressed streams](assets/binary.md) - BinaryReader, BinaryWriter, brotliCompress, brotliDecompress, deflate, gzipInflate, inflate, zlibDeflate, zlibInflate
