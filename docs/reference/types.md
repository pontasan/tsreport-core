---
type: catalog
title: "Type exports by subject"
description: "Search all type-only exports by exact spelling."
package_version: "1.0.4"
---

# Type exports by subject

Use `import type` from `tsreport-core` for shared types. Import `BrowserPdfImageResources` and `BrowserPdfImagePreparationOptions` from `tsreport-core/browser`. For classes and values see the [runtime index](runtime.md). Names marked local in the reference cannot be imported from that declaration. Derive them [through the owner](lookup.md).

## Report creation and layout

* [Build and edit reports](reports/create.md) - CreateReportOptions, FontMap, ReportResources, ResolvedSubreportTemplate, SubreportTemplateResolver
* [Check the finished layout](reports/preflight.md) - LayoutIssue, LayoutIssueCode, PreflightOptions
* [Combine parts and insert contents](reports/books.md) - ReportBookOptions, ReportBookPart, TocOptions
* [Node runtime integration](reports/runtime.md) - NodeRuntimeBridge
* [Parse, evaluate and format expressions](reports/expressions.md) - BinaryExpressionNode, CallExpressionNode, ConditionalExpressionNode, ExpressionAstNode, ExpressionEvaluationOptions, ExpressionReferenceMap, IdentifierExpressionNode, LiteralExpressionNode, MemberExpressionNode, ParsedExpression, TemplateExpressionNode, TemplateExpressionPart, TemplateTextPart, TemplateValuePart, UnaryExpressionNode
* [Fit text in a box](reports/text.md) - LayoutLine, TextContentElement, TextContentStyle, TextLayoutOptions, TextLayoutResult
* [Unicode boundaries, direction and coverage](reports/unicode.md) - BidiOptions, BidiResult, GlyphCoverageIssue, UnicodeNormalizationForm
* [Compose blocks, borders and barcodes](reports/blocks.md) - BarcodeOptions, FlowBlock, FlowPageDecorator, FlowPageInfo, FlowPageSettings
* [Lay out tables and crosstabs directly](reports/tables.md) - CrosstabDef, CrosstabGroupDef, CrosstabLayoutContext, CrosstabMeasureDef, TableCellDef, TableCellStyleDef, TableColumnDef, TableDef, TableLayoutContext, TableRowDef
* [Parse and lay out formulas](reports/math.md) - AtomType, MathAccent, MathBox, MathDelimited, MathFraction, MathGlyph, MathLayoutContext, MathMatrix, MathNode, MathOperator, MathRadical, MathRow, MathScript, MathSpace, MathStyle, MathText

## Template schema

* [Page, band and data definitions](template/structure.md) - BandDef, BandSet, DataSource, GroupDef, PageSettings, PageTransparencyGroupDef, ParagraphDef, ReportTemplate, VariableDef
* [Element union, callbacks and nested data](template/elements.md) - BarcodeDef, BreakDef, CrosstabElementDef, ElementBase, ElementDef, Expression, ExpressionCallback, HyperlinkDef, MathDef, OnBeforeRenderCallback, ReportContext, SubreportDef, SvgElementDef, TableElementDef
* [Styles, text and form controls](template/text.md) - BorderDef, FormFieldDef, LineSpacingDef, Padding, StaticTextDef, StyleDef, TextFieldDef
* [Shapes, frames, images and imported vectors](template/graphics.md) - EllipseDef, FrameDef, ImageDef, LineDef, PathDef, PdfCmykJpegDef, PdfFormXObjectDef, PdfImageAlternateDef, PdfOpiMetadataDef, PdfPageTransitionDef, PdfSourceTextRunDef, PdfSourceVectorDef, PdfSourceVectorDefinitionDef, PdfSourceVectorInstanceDef, RectangleDef
* [Gradient, mesh and pattern fills](template/paint.md) - FillDef, FunctionShadingDef, GradientDef, GradientStopDef, LinearGradientDef, MeshGradientDef, MeshLatticeDef, MeshPatchDef, MeshTriangleDef, RadialGradientDef, TileGraphicDef, TileImageDef, TilePathDef, TileTextDef, TilingPatternDef
* [PDF color spaces and native shading](template/colors.md) - PdfAxialRadialShadingDef, PdfDeviceNColorSpaceDef, PdfDeviceNMixingHintsDef, PdfDeviceNProcessDef, PdfFunctionDef, PdfIndexedColorSpaceDef, PdfMeshShadingDef, PdfNativeAxialRadialShadingDef, PdfNativeFunctionShadingDef, PdfNativeMeshShadingDef, PdfProcessColorSpaceDef, PdfSeparationColorSpaceDef, PdfShadingColorSpaceDef, PdfSpecialColorDef
* [Optional content and layer visibility](template/layers.md) - OptionalContentDef, PdfOptionalContentConfigurationDef, PdfOptionalContentExpressionDef, PdfOptionalContentGroupDef, PdfOptionalContentMembershipDef, PdfOptionalContentOrderDef, PdfOptionalContentPropertiesDef, PdfOptionalContentStateDef, PdfOptionalContentUsageApplicationDef
* [Actions, destinations and raw PDF values](template/actions.md) - PdfActionAnnotationTargetDef, PdfActionDef, PdfActionFieldTargetsDef, PdfActionSubtypeDef, PdfArticleActionTargetDef, PdfDestinationDef, PdfDestinationFitDef, PdfEmbeddedTargetDef, PdfEmbeddedTargetSelectorDef, PdfLaunchPlatformParametersDef, PdfRawValueDef, PdfStructureDestinationDef, PdfWindowsLaunchParametersDef

## Render tree and drawing backends

* [Document, page and drawable nodes](render/tree.md) - RenderDocument, RenderGroup, RenderNode, RenderOptionalContent, RenderOptions, RenderPage, RenderPageTransparencyGroup
* [Structure tags and accessibility attributes](render/tags.md) - MathMlStructureNode, StructureAttribute, StructureAttributeOwner, StructureNamespace, StructureNamespaceDefinition, StructureNamespaceRoleTarget, StructurePhoneticAlphabet, StructureRole, StructureTag, StructureUserProperty
* [Backend contract and render lifecycle](render/backend.md) - AnchorEntry, BookmarkEntry, LinkAnnotation, PathPaintOptions, RectCornerRadii, RectDrawOptions, RenderBackend, ResolvedRectCornerRadii, ShapeDrawOptions, TextDrawOptions
* [Backend paint values](render/paints.md) - GradientPaint, GradientStop, LinearGradientPaint, PaintValue, RadialGradientPaint
* [Canvas surfaces, cache and viewport](render/canvas.md) - CanvasBackendOptions
* [SVG page backend](render/svg.md) - SvgBackendOptions
* [PDF backend and output settings](render/pdf.md) - PdfBackendOptions
* [Raster operations and transparency](render/raster.md) - FlattenedPdfPath, PdfDeviceMatrix, PdfPredefinedSpotFunction
* [ICC conversion and overprint](render/color.md) - CalibratedColor, DeviceNColor, IccProfileClass, IccProfileHeader, IccRenderingIntent, IccTransform, PdfOverprintPaint, PdfPageTransparencyAnalysis, PdfPrintColor, PdfPrintColorKind, PdfPrintColorTransform, PdfTransparencyAnalysisOptions, PdfTransparencyFinding, PdfTransparencyReason, TemplateColor
* [Drawable geometry, resources and interactive nodes](render/shapes.md) - RenderEllipse, RenderImage, RenderLine, RenderPath, RenderRect, RenderSvg
* [Positioned text and shaped runs](render/text.md) - RenderGlyphRun, RenderText

## Font engine

* [Metrics, glyphs, shaping and measurement](fonts/metrics.md) - AatFeatureDescription, AatFeatureSettingDescription, AatGlyphProperties, BitmapGlyphRenderData, ColorPaletteColor, ColorPaletteInfo, FontDeviceMetrics, FontLoadOptions, FontMetrics, Glyph, GlyphOutline, ShapeOptions, ShapedGlyph, TextMeasurement
* [Font collections, subsets, WOFF and signatures](fonts/containers.md) - DsigSignature, DsigTable, FontCollectionBuildOptions, FontFormat, OpenTypeSignatureVerification, OpenTypeSigningOptions, SubsetResult, WebFontContainerData, Woff2WriteOptions, WoffMetadataContent, WoffMetadataDocument, WoffMetadataElement, WoffWriteOptions
* [Hinting, bitmaps and rasterization](fonts/raster.md) - CffHintParams, EbscStrike, EbscTable, TrueTypeHintingState, TrueTypeHintingTransform, TrueTypeRasterBitmap, TrueTypeRasterTransform
* [Color glyph paint trees](fonts/color.md) - Affine2x3, ClipBox, ColorLine, ColorStop, CompositeMode, ExtendMode, PaintNode
* [OpenType features, positioning and axes](fonts/opentype.md) - BaseTable, BaselineValue, CharacterVariantFeatureParams, DesignSizeFeatureParams, JstfPriority, JstfTable, MinMaxValue, NamedInstance, OpenTypeFeatureParams, OpenTypeFeatureSetting, OpenTypeLayoutFeatureRecord, StylisticSetFeatureParams, VariationAxis
* [Math variants and assemblies](fonts/math.md) - GlyphAssembly, GlyphConstruction, GlyphPartRecord, MathGlyphVariantRecord, MathTable, MathValueRecord
* [AAT properties, feature metadata and baselines](fonts/aat.md) - AcntComponent, AcntGlyphAttachment, AcntTable, AnkrAnchorPoint, AnkrTable, BslnTable, FdscDescriptor, FdscTable, FeatFeature, FeatSelector, FeatTable, FmtxTable, GcidTable, LcarTable, MergGlyphGroup, MergTable, MetaTable, OpbdBounds, OpbdTable, PcltTable, PropTable, TrakData, TrakEntry, TrakTable, ZapfFeatureInfo, ZapfGlyphInfo, ZapfGroup, ZapfIdentifier, ZapfSubgroup, ZapfTable
* [AAT state and justification structures](fonts/state.md) - MortChain, MortTable, MorxChain, MorxTable
* [Graphite features, glyphs and compression](fonts/graphite.md) - GlatTable, GlocTable, GraphiteFeatTable, GraphiteGlyphMetadata, GraphiteJustificationOptions, SilfTable, SillTable
* [Font tables, names, character maps and permissions](fonts/metadata.md) - CmapTable, FontEmbeddingPermissions, FontOpenTypeLayoutFeature, FontOpticalSizeRange, Os2Table, PostScriptMemoryUsage

## PDF objects and interactive features

* [Parse objects, resolve page trees and merge files](pdf/objects.md) - CollectedPage, PdfDict, PdfValue
* [Rewrite, append revisions, linearize and redact](pdf/edit.md) - IncrementalObject, IncrementalUpdateOptions, PdfRedactionApplyOptions
* [Importer, pages and font resources](pdf/import.md) - ImportedFontInfo, ImportedMathMlStructureNode, ImportedPage, ImportedPageBoxes, ImportedPageProperties, PdfFontResolver, PdfImportOptions, PdfImportProgress, PdfImportProgressCallback, PdfImportProgressStage, PdfResolvedFontProgram
* [Imported catalog and document metadata](pdf/import-catalog.md) - ImportedArticleThread, ImportedCatalogModel, ImportedCollection, ImportedCollectionField, ImportedDocumentPart, ImportedDocumentPartHierarchy, ImportedEmbeddedFile, ImportedJavaScript, ImportedLinkAction, ImportedNameTreeEntry, ImportedNamedDestination, ImportedNumberTreeEntry, ImportedOutlineNode, ImportedPageLabel, ImportedWebCapture
* [Imported annotations, fields and widgets](pdf/import-forms.md) - Imported3DArtwork, ImportedAnnotation, ImportedFormField, ImportedFormFieldFlag, ImportedFormWidget, ImportedRedactionAppearance
* [Imported logical structure](pdf/import-tags.md) - ImportedArtifactStructure, ImportedListStructure, ImportedMarkedContentArtifact, ImportedPronunciationLexicon, ImportedRubyStructure, ImportedStructureAttribute, ImportedStructureContent, ImportedStructureModel, ImportedStructureNamespace, ImportedStructureNamespaceRoleTarget, ImportedStructureNode, ImportedStructureUserProperty, ImportedTableStructure, ImportedWarichuStructure
* [Catalog, navigation, pages and output profiles](pdf/catalog.md) - PdfArticleBead, PdfArticleInfo, PdfArticleThread, PdfCatalogModel, PdfDestinationFit, PdfDocumentPart, PdfDocumentPartHierarchy, PdfDocumentPartMetadataValue, PdfDocumentRequirement, PdfDocumentRequirementHandler, PdfDocumentRequirementType, PdfDocumentRequirementVersion, PdfInfoCustomValue, PdfJavaScriptAction, PdfNameTreeEntry, PdfNamedDestination, PdfNumberTreeEntry, PdfOpenAction, PdfPageLayout, PdfPageMode, PdfStructureObjectReference, PdfViewerPreferences
* [Files, portfolios and web capture](pdf/attachments.md) - PdfAFRelationship, PdfCollection, PdfCollectionColors, PdfCollectionField, PdfCollectionFieldSubtype, PdfCollectionFolder, PdfCollectionItemValue, PdfCollectionNavigator, PdfCollectionRgb, PdfCollectionSort, PdfCollectionSplit, PdfCollectionSubitem, PdfCollectionView, PdfEmbeddedFile, PdfEmbeddedFileMacParameters, PdfWebCapture, PdfWebCaptureCommand, PdfWebCaptureCommandSettings, PdfWebCaptureContentObject, PdfWebCaptureContentSet, PdfWebCaptureImageSet, PdfWebCapturePageSet, PdfWebCapturePostedData, PdfWebCaptureSource, PdfWebCaptureUrlAlias
* [Annotation variants and appearance geometry](pdf/annotations.md) - PdfAnnotation, PdfAnnotationBase, PdfAnnotationBorderEffect, PdfAnnotationBorderStyle, PdfAnnotationFileAttachmentIcon, PdfAnnotationLineEnding, PdfAnnotationPoint, PdfAnnotationQuadPoints, PdfAnnotationStampIcon, PdfAnnotationSubtype, PdfAnnotationTextIcon, PdfCaretAnnotation, PdfCaretAnnotationSymbol, PdfFileAttachmentAnnotation, PdfFixedPrint, PdfFixedPrintMatrix, PdfFreeTextAnnotation, PdfHighlightAnnotation, PdfInkAnnotation, PdfLineAnnotation, PdfLinkAnnotation, PdfPolygonAnnotation, PdfPopupAnnotation, PdfPrepressAppearance, PdfPreservedAnnotation, PdfPrinterMarkAnnotation, PdfPrinterMarkAppearance, PdfRedactAnnotation, PdfSoundEncoding, PdfSquareCircleAnnotation, PdfStampAnnotation, PdfTextAnnotation, PdfTextMarkupAnnotation, PdfTextMarkupAnnotationSubtype, PdfTrapNetAnnotation, PdfWatermarkAnnotation
* [FDF and XFA data exchange](pdf/forms.md) - FdfWriteOptions, PdfXfa, PdfXfaDocument, PdfXfaPacket, PdfXfaPacketArray
* [XMP, language, extensions and output intent](pdf/metadata.md) - ParsedPdfXmpMetadata, PdfDeveloperExtension, PdfDeveloperExtensions, PdfNameClass, PdfPronunciation, PdfPronunciationLexeme, PdfPronunciationLexicon, PdfResolvedPronunciation, PdfSpecificationVersion, PdfXOutputConditionValidator, PdfXOutputProfileResolver, PdfXRegisteredOutputCondition, PdfXmpExtensionProperty, PdfXmpExtensionSchema, PdfXmpMetadata, PdfXmpProperty, PdfXmpPropertyValue, PdfXmpSynchronizedFields
* [PDF fragment identifiers](pdf/fragments.md) - PdfFragmentIdentifier, PdfFragmentObjectParameter, PdfFragmentOpenParameter, PdfFragmentParameter, PdfFragmentResolutionContext, PdfResolvedFragmentIdentifier
* [Measurement viewports, units and point data](pdf/measurement.md) - PdfAngularDisplayUnit, PdfAreaDisplayUnit, PdfConvertedMeasurementPoint, PdfFormattedMeasurement, PdfGeographicCoordinateSystem, PdfGeospatialCoordinate, PdfGeospatialCoordinateSystem, PdfGeospatialMeasure, PdfLinearDisplayUnit, PdfMeasurement, PdfMeasurementPoint, PdfMeasurementViewport, PdfNumberFormat, PdfNumberFormatLabelPosition, PdfNumberFormatMode, PdfPointData, PdfPointDataCoordinate, PdfPreferredDisplayUnits, PdfProjectedCoordinateSystem, PdfRectilinearCoordinate, PdfRectilinearMeasure
* [Media references, timing and placement](pdf/media.md) - PdfMediaClipSection, PdfMediaDefinition, PdfMediaDuration, PdfMediaFit, PdfMediaFloatingWindow, PdfMediaOffset, PdfMediaPlacement, PdfMediaPlayParameters, PdfMediaScreenParameters, PdfMediaTemporalContext, PdfMediaTemporalSelection, PdfMediaTemporaryFilePermission
* [U3D and PRC scenes and poster generation](pdf/scene.md) - Pdf3DBoundingBox, Pdf3DBoundingSphere, Pdf3DClippingPlane, Pdf3DDecodedScene, Pdf3DGroupNode, Pdf3DLightNode, Pdf3DLightSource, Pdf3DLinePrimitive, Pdf3DMatrix4, Pdf3DMeasurement, Pdf3DModelNode, Pdf3DParentTransform, Pdf3DPointPrimitive, Pdf3DPoster, Pdf3DPrimitive, Pdf3DRenderPass, Pdf3DScene, Pdf3DSceneNode, Pdf3DSurfaceMaterial, Pdf3DTextPrimitive, Pdf3DTextureImage, Pdf3DTextureLayer, Pdf3DTrianglePrimitive, Pdf3DVector3, Pdf3DViewNode, Prc3DScene, U3dBlock, U3dDecodeOptions, U3dHeader, U3dMetadataEntry, U3dModifierChain, U3dViewTextureLayer
* [Page options, labels, separations and conformance](pdf/pages.md) - PdfAConformance, PdfDeviceColorant, PdfOutputIntent, PdfOutputIntentProfile, PdfPageBoundary, PdfPageBox, PdfPageLabel, PdfPageLabelStyle, PdfPageOptions, PdfPageRotation, PdfPageTransparencyGroup, PdfSeparationInfo
* [Media and 3D annotations](pdf/annotation-media.md) - PdfMovie, PdfMovieAnnotation, PdfMovieRotation, PdfProjectionAnnotation, PdfScreenAnnotation, PdfScreenAppearanceCharacteristics, PdfSoundAnnotation

## PDF protection and signatures

* [PDF signatures and policy](signatures/sign.md) - PdfCertificateSeedConstraint, PdfCertificateSeedValue, PdfDocumentTimestampOptions, PdfDocumentTimestampPreparation, PdfLocalSignatureSubFilter, PdfRsaPssOptions, PdfSignOptions, PdfSignatureAlgorithm, PdfSignatureDigestAlgorithm, PdfSignatureFieldLock, PdfSignatureFieldSelection, PdfSignatureSeedConstraint, PdfSignatureSeedValue, PdfSignatureVerification, PdfUsageRights, RsaPrivateKey
* [Timestamps, certificates and validation evidence](signatures/time.md) - ParsedX509Crl, PdfDocumentSecurityStore, PdfLongTermValidationInput, PdfLongTermValidationVerification, PdfLongTermValidationVerificationOptions, PdfValidationRelatedInformation, PdfVriClaimedTime, PdfVriInput, Rfc3161Accuracy, Rfc3161DigestAlgorithm, Rfc3161Extension, Rfc3161GeneralName, Rfc3161RequestOptions, Rfc3161TimestampInfo, Rfc3161TimestampRequestInfo, VerifiedOcspResponse, X509CertificateChainOptions, X509CertificateChainValidation
* [Password and recipient encryption](signatures/encryption.md) - PdfAesKeyWrap, PdfEcdhKdf, PdfEncryptionOptions, PdfPermissions, PdfPubSecContentEncryption, PdfPubSecEncryptionOptions, PdfPubSecKeyAgreementOptions, PdfPubSecRecipient, PdfRsaKeyTransportOptions, PdfRsaOaepDigest, PubSecCredential
* [Digest, key and signature primitives](signatures/primitives.md) - EdDsaCurveName, Pbkdf2Prf

## Images, SVG and byte streams

* [Image inspection, PNG, JPEG and JBIG2](assets/images.md) - DecodedJpeg, DecodedJpegSamples, DecodedJpegWithSamples, DecodedPngImage, ImageFormat, Jbig2Comment, Jbig2Image, JpegInfo, PngInfo
* [WebP, AVIF and raster decoders](assets/modern.md) - AvifCicpInfo, AvifContentLightLevelInfo, AvifDecodeOptions, AvifInfo, AvifMasteringDisplayColorVolumeInfo, DecodedAvifImage, DecodedImage, DecodedRgbaImage, RasterDecodableFormat, RasterImageDecoder, WebpInfo
* [Browser image preparation](assets/browser.md) - BrowserPdfImagePreparationOptions, BrowserPdfImageResources
* [SVG parsing, paths and source vectors](assets/svg.md) - MaterializedPdfSourceVector, SvgCircle, SvgClipPath, SvgColor, SvgDefs, SvgDocument, SvgEllipse, SvgGradient, SvgGradientStop, SvgGroup, SvgImage, SvgLine, SvgLinearGradient, SvgMatrix, SvgNode, SvgPaint, SvgPath, SvgPathData, SvgPolygon, SvgPolyline, SvgRadialGradient, SvgRect, SvgStyle, SvgText
* [Binary I/O and compressed streams](assets/binary.md) - BrotliCompressionOptions
