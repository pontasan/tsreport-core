export {
  normalizePdfEmbeddedFont,
} from './pdf/pdf-embedded-font.js'
export {
  Font,
  type FontLoadOptions,
  type ShapedGlyph,
  type ShapeOptions,
  type BitmapGlyphRenderData,
  type AatFeatureDescription,
  type AatFeatureSettingDescription,
  type AatGlyphProperties,
  type FontDeviceMetrics,
  type PostScriptMemoryUsage,
  type FontEmbeddingPermissions,
  type FontOpticalSizeRange,
  type FontOpenTypeLayoutFeature,
  type ColorPaletteColor,
  type ColorPaletteInfo,
} from './font.js'
export type { TrueTypeHintingState, TrueTypeHintingTransform } from './hinting/tt-glyph-hinter.js'
export { rasterizeTrueTypeHintingState, usesTrueTypeDropoutControl } from './hinting/tt-rasterizer.js'
export type { TrueTypeRasterBitmap, TrueTypeRasterTransform } from './hinting/tt-rasterizer.js'
export type { GraphiteGlyphMetadata, GraphiteJustificationOptions } from './shaping/graphite.js'
export type { OpenTypeFeatureSetting } from './parsers/tables/gsub.js'
export type {
  OpenTypeFeatureParams,
  OpenTypeLayoutFeatureRecord,
  DesignSizeFeatureParams,
  StylisticSetFeatureParams,
  CharacterVariantFeatureParams,
} from './parsers/tables/otl-common.js'
export type { VariationAxis, NamedInstance } from './parsers/tables/fvar.js'
export type { PaintNode, ColorLine, ColorStop, ClipBox, Affine2x3, CompositeMode, ExtendMode } from './parsers/tables/colr.js'
export type { MathTable, MathValueRecord, MathGlyphVariantRecord, GlyphPartRecord, GlyphAssembly, GlyphConstruction } from './parsers/tables/math.js'
export type { BaseTable, BaselineValue, MinMaxValue } from './parsers/tables/base.js'
export type { JstfTable, JstfPriority } from './parsers/tables/jstf.js'
export type { FeatTable, FeatFeature, FeatSelector } from './parsers/tables/feat.js'
export type { TrakTable, TrakData, TrakEntry } from './parsers/tables/trak.js'
export type { OpbdTable, OpbdBounds } from './parsers/tables/opbd.js'
export type { EbscTable, EbscStrike } from './parsers/tables/ebsc.js'
export type { BslnTable } from './parsers/tables/bsln.js'
export type { LcarTable } from './parsers/tables/lcar.js'
export type { MorxTable, MorxChain } from './parsers/tables/morx.js'
export type { MortTable, MortChain } from './parsers/tables/mort.js'
export type { SilfTable, GlocTable, GlatTable, SillTable, GraphiteFeatTable } from './parsers/tables/graphite.js'
export type { CffHintParams } from './hinting/cff-hinter.js'
export type { AcntComponent, AcntGlyphAttachment, AcntTable } from './parsers/tables/acnt.js'
export type { AnkrAnchorPoint, AnkrTable } from './parsers/tables/ankr.js'
export type { FdscDescriptor, FdscTable } from './parsers/tables/fdsc.js'
export type { FmtxTable } from './parsers/tables/fmtx.js'
export type { GcidTable } from './parsers/tables/gcid.js'
export type { PropTable } from './parsers/tables/prop.js'
export type { ZapfFeatureInfo, ZapfGlyphInfo, ZapfGroup, ZapfIdentifier, ZapfSubgroup, ZapfTable } from './parsers/tables/zapf.js'
export type { MergGlyphGroup, MergTable } from './parsers/tables/merg.js'
export type { MetaTable } from './parsers/tables/meta.js'
export type { PcltTable } from './parsers/tables/pclt.js'
export type { DsigSignature, DsigTable } from './parsers/tables/dsig.js'
export {
  signOpenTypeResource,
  verifyOpenTypeSignatures,
  type OpenTypeSignatureVerification,
  type OpenTypeSigningOptions,
} from './font-signature.js'
export { compressLz4Block, decompressLz4Block, compressGraphiteTable } from './parsers/tables/graphite.js'
export { TextMeasurer } from './measure/text-measurer.js'
export { BinaryReader } from './binary/reader.js'
export { BinaryWriter } from './binary/writer.js'
export { collectFontGlyphReferences, subsetFont, subsetFontPreservingTables, type SubsetResult } from './subset/index.js'
export { buildFontCollection, type FontCollectionBuildOptions } from './subset/collection.js'
export {
  wrapWoff2,
  wrapWoff2Collection,
  type Woff2WriteOptions,
} from './parsers/woff2-parser.js'
export { wrapWoff, type WoffWriteOptions } from './parsers/woff-parser.js'
export { parseWoffMetadata, selectWoffMetadataLanguage } from './parsers/woff-metadata.js'
export type {
  Glyph,
  GlyphOutline,
  FontMetrics,
  TextMeasurement,
  CmapTable,
  FontFormat,
  WebFontContainerData,
  WoffMetadataContent,
  WoffMetadataDocument,
  WoffMetadataElement,
  Os2Table,
} from './types/index.js'
export { PathCommand } from './types/index.js'

// Layout engine
export { preflight, type LayoutIssue, type LayoutIssueCode, type PreflightPlacement, type PreflightOptions } from './layout/preflight.js'
export { layoutText, type TextLayoutOptions, type TextLayoutResult, type LayoutLine } from './layout/text-layout.js'
export { canBreakGraphemeAt, graphemeBreaks, graphemeClusters } from './layout/grapheme-break.js'
export { normalizeUnicodeText, type UnicodeNormalizationForm } from './layout/unicode-normalization.js'
export {
  createReport,
  createReportBook,
  combineReports,
  renderTextToGroup,
  type FontMap,
  type TextContentStyle,
  type TextContentElement,
  type CreateReportOptions,
  type ReportBookPart, type ReportBookInput,
  type ReportBookOptions,
  type ResolvedSubreportTemplate,
  type SubreportTemplateResolver,
} from './layout/engine.js'
export { createReportFromFile } from './layout/create-report-from-file.js'
export { findElementById, getElementChildren } from './template-element-selector.js'
export type { ReportResources, SubreportResources } from './layout/resource-resolver.js'
export { installNodeRuntime, type NodeRuntimeBridge } from './node-runtime-bridge.js'
export { brotliCompress, brotliDecompress } from './compression/brotli.js'
export type { BrotliCompressionOptions } from './compression/brotli.js'
export { evaluateExpression, formatValue, clearExpressionCache } from './layout/expression.js'
export {
  ExpressionLanguageError,
  parseExpressionSource,
  validateExpressionSource,
  evaluateScopedExpression,
  evaluateExpressionAst,
  formatExpressionValue,
  clearParsedExpressionCache,
} from './expression-language.js'
export { renderBarcode, type BarcodeOptions } from './layout/barcode-renderer.js'
export { appendBorderNodes, buildBackgroundRect, lineStyleDash } from './layout/decoration.js'
export { layoutTable, type TableDef, type TableColumnDef, type TableRowDef, type TableCellDef, type TableCellStyleDef, type TableLayoutContext } from './layout/table-layout.js'
export {
  layoutTableBands, type BandColumn, type TableBandOptions, type BandCell, type TableBand,
} from './layout/table-bands.js'
export {
  layoutMatrix, renderMatrix, type MatrixMaster, type MatrixTrack, type MatrixHeaderLevel, type MatrixHeader, type MatrixEntry, type MatrixCell,
  type MatrixPlacement, type MatrixOptions, type MatrixPage, type MatrixRenderer,
} from './layout/matrix.js'
export {
  layoutSpreads, renderSpreads, type SpreadMaster, type SpreadItem, type SpreadOptions,
  type SpreadPlacement, type SpreadPage, type SpreadRenderer,
} from './layout/spreads.js'
export { layoutCrosstab, type CrosstabDef, type CrosstabGroupDef, type CrosstabMeasureDef, type CrosstabLayoutContext } from './layout/crosstab-layout.js'
export { inferGridMaster, type GridRule } from './layout/ruled-grid.js'
export {
  layoutGrid, renderGrid,
  type GridArea, type GridMaster, type GridItem, type GridOptions,
  type GridPlacement, type GridPage, type GridRenderer,
} from './layout/grid.js'
export {
  layoutFrames, renderFrames, type FrameArea, type FrameItem, type FrameMaster, type FrameOptions,
  type FramePage, type FramePlacement, type FrameRenderer,
} from './layout/frames.js'
export {
  layoutStack, type StackAlign, type StackItem, type StackLayout, type StackOptions,
  type StackPacking, type StackPlacement,
} from './layout/stack.js'
export { flowLayout, type FlowBlock, type FlowPageSettings, type FlowPageInfo, type FlowPageDecorator } from './layout/flow-layout.js'
export {
  buildSubjectIndex, type IndexTerm, type IndexPageRange, type IndexMarker,
  type SubjectIndexOptions, type SubjectIndexEntry,
} from './layout/subject-index.js'
export { insertTableOfContents, type TocOptions } from './layout/toc-generator.js'
export { resolveBidi, getBaseDirection, getMirrorChar, type BidiResult, type BidiOptions } from './layout/bidi.js'
export { checkGlyphCoverage, type GlyphCoverageIssue } from './layout/glyph-coverage.js'

// Math typesetting
export { parseMathLaTeX } from './math/math-parser.js'
export { layoutMathFormula, type MathBox, type MathLayoutContext } from './math/math-layout.js'
export type {
  MathNode, MathGlyph, MathRow, MathFraction, MathScript,
  MathRadical, MathOperator, MathDelimited, MathAccent,
  MathMatrix, MathSpace, MathText, MathStyle, AtomType,
} from './math/math-ast.js'

// Template and render tree types
export type {
  ReportTemplate, ParagraphDef, DataSource, PageSettings, PageTransparencyGroupDef, BandSet, BandDef,
  ElementDef, ElementBase, StyleDef, VariableDef, GroupDef, LineSpacingDef,
  Padding, BorderDef,
  StaticTextDef, FormFieldDef, TextFieldDef, LineDef, RectangleDef, EllipseDef,
  PathDef, PdfSourceVectorDef, PdfSourceVectorDefinitionDef, PdfSourceVectorInstanceDef, ImageDef, FrameDef, SubreportDef, BreakDef, BarcodeDef,
  Expression, ExpressionCallback, ReportContext, OnBeforeRenderCallback,
  MathDef, SvgElementDef, HyperlinkDef, TableElementDef, CrosstabElementDef,
  GradientStopDef, LinearGradientDef, RadialGradientDef, GradientDef, FillDef,
  PdfFunctionDef, PdfProcessColorSpaceDef, PdfSeparationColorSpaceDef, PdfDeviceNProcessDef, PdfDeviceNMixingHintsDef, PdfDeviceNColorSpaceDef, PdfIndexedColorSpaceDef, PdfShadingColorSpaceDef, PdfSpecialColorDef,
  PdfAxialRadialShadingDef, PdfNativeAxialRadialShadingDef, PdfMeshShadingDef, PdfNativeMeshShadingDef, PdfNativeFunctionShadingDef,
  MeshPatchDef, MeshTriangleDef, MeshLatticeDef, MeshGradientDef, FunctionShadingDef, TilePathDef, TileImageDef, TileTextDef, TileGraphicDef, TilingPatternDef,
  OptionalContentDef, PdfOptionalContentGroupDef, PdfOptionalContentMembershipDef, PdfOptionalContentExpressionDef,
  PdfOptionalContentPropertiesDef, PdfOptionalContentConfigurationDef, PdfOptionalContentUsageApplicationDef, PdfOptionalContentOrderDef,
  PdfFormXObjectDef, PdfRawValueDef, PdfActionSubtypeDef, PdfActionDef, PdfActionAnnotationTargetDef,
  PdfDestinationDef, PdfDestinationFitDef, PdfStructureDestinationDef, PdfEmbeddedTargetDef, PdfEmbeddedTargetSelectorDef,
  PdfLaunchPlatformParametersDef, PdfWindowsLaunchParametersDef, PdfActionFieldTargetsDef, PdfArticleActionTargetDef, PdfOptionalContentStateDef,
  PdfPageTransitionDef, PdfOpiMetadataDef, PdfImageAlternateDef, PdfCmykJpegDef, PdfSourceTextRunDef,
} from './types/template.js'
export type {
  ExpressionAstNode,
  LiteralExpressionNode,
  IdentifierExpressionNode,
  MemberExpressionNode,
  CallExpressionNode,
  UnaryExpressionNode,
  BinaryExpressionNode,
  ConditionalExpressionNode,
  TemplateExpressionNode,
  TemplateExpressionPart,
  TemplateTextPart,
  TemplateValuePart,
  ParsedExpression,
  ExpressionReferenceMap,
  ExpressionEvaluationOptions,
} from './expression-language.js'
export type {
  RenderDocument, RenderPage, RenderPageTransparencyGroup, RenderNode, RenderGroup,
  RenderText, RenderLine, RenderRect, RenderEllipse,
  RenderPath, RenderImage, RenderSvg, RenderOptions,
  StructureRole, StructureTag, StructurePhoneticAlphabet, StructureAttributeOwner, StructureAttribute, StructureUserProperty, StructureNamespace,
  StructureNamespaceDefinition, StructureNamespaceRoleTarget, MathMlStructureNode, RenderGlyphRun, RenderOptionalContent,
} from './types/render.js'

// Compression
export { deflate, zlibDeflate } from './compression/deflate.js'
export { inflate, zlibInflate, gzipInflate } from './compression/inflate.js'

// PDF parser / merge
export type { PdfByteSource } from './pdf/pdf-input.js'
export {
  parsePdf, parsePdfObject, PdfDocument, PdfName, PdfString, PdfRef, PdfStream,
  type PdfDict, type PdfValue, type PdfParseOptions,
} from './pdf/pdf-parser.js'
export { mergePdfFiles, collectPdfPages, type CollectedPage } from './pdf/pdf-import.js'
export {
  validatePdfMediaMimeType,
  validatePdfMediaBaseUrl,
  resolvePdfMediaUrl,
  validatePdfMediaOffset,
  validatePdfMediaDefinition,
  resolvePdfMediaTemporalSelection,
  computePdfMediaPlacement,
  type PdfMediaTemporaryFilePermission,
  type PdfMediaOffset,
  type PdfMediaClipSection,
  type PdfMediaDuration,
  type PdfMediaFit,
  type PdfMediaPlayParameters,
  type PdfMediaFloatingWindow,
  type PdfMediaScreenParameters,
  type PdfMediaDefinition,
  type PdfMediaTemporalContext,
  type PdfMediaTemporalSelection,
  type PdfMediaPlacement,
} from './pdf/pdf-media.js'
export {
  decodeU3dScene,
  calculatePdf3DSceneBounds,
  measurePdf3DScene,
  renderPdf3DPoster,
  type Pdf3DVector3,
  type Pdf3DMatrix4,
  type Pdf3DParentTransform,
  type Pdf3DSceneNode,
  type Pdf3DGroupNode,
  type Pdf3DModelNode,
  type Pdf3DLightNode,
  type Pdf3DViewNode,
  type Pdf3DBoundingSphere,
  type Pdf3DBoundingBox,
  type Pdf3DScene,
  type Prc3DScene,
  type Pdf3DDecodedScene,
  type Pdf3DPrimitive,
  type Pdf3DTrianglePrimitive,
  type Pdf3DLinePrimitive,
  type Pdf3DPointPrimitive,
  type Pdf3DTextPrimitive,
  type Pdf3DSurfaceMaterial,
  type Pdf3DTextureImage,
  type Pdf3DTextureLayer,
  type Pdf3DRenderPass,
  type Pdf3DLightSource,
  type Pdf3DClippingPlane,
  type Pdf3DMeasurement,
  type Pdf3DPoster,
  type U3dMetadataEntry,
  type U3dBlock,
  type U3dHeader,
  type U3dDecodeOptions,
  type U3dModifierChain,
  type U3dViewTextureLayer,
} from './pdf/pdf-3d.js'
export { decodePrcScene } from './pdf/pdf-prc.js'
export {
  analyzePdfPageTransparency,
  analyzeParsedPdfPageTransparency,
  type PdfTransparencyReason,
  type PdfTransparencyFinding,
  type PdfPageTransparencyAnalysis,
  type PdfTransparencyAnalysisOptions,
} from './pdf/pdf-transparency-analysis.js'
export {
  PdfImporter, type ImportedOutlineNode, type ImportedEmbeddedFile, type ImportedAnnotation, type Imported3DArtwork, type ImportedLinkAction, type ImportedNamedDestination, type ImportedNameTreeEntry, type ImportedNumberTreeEntry, type ImportedPageLabel, type ImportedJavaScript, type ImportedCollection, type ImportedCollectionField, type ImportedDocumentPart, type ImportedDocumentPartHierarchy, type ImportedArticleThread, type ImportedCatalogModel, type ImportedWebCapture, type ImportedFormField, type ImportedFormFieldFlag, type ImportedFormWidget, type ImportedStructureNode, type ImportedStructureContent, type ImportedStructureModel, type ImportedStructureAttribute, type ImportedStructureUserProperty, type ImportedStructureNamespace, type ImportedStructureNamespaceRoleTarget, type ImportedPronunciationLexicon, type ImportedRubyStructure, type ImportedWarichuStructure, type ImportedMathMlStructureNode, type ImportedListStructure, type ImportedTableStructure, type ImportedArtifactStructure, type ImportedMarkedContentArtifact, type ImportedPageProperties, type ImportedPageBoxes, type ImportedRedactionAppearance,
  getPdfPageCount,
  importPdfPage,
  pdfStringToText,
  parsePdfDateText,
  type ImportedPage,
  type ImportedFontInfo,
  type PdfImportOptions, type PdfImportProgress, type PdfImportProgressCallback, type PdfImportProgressStage,
  type PdfFontResolver, type PdfResolvedFontProgram,
} from './pdf/pdf-page-importer.js'
export { PdfMissingGlyphError, PdfMissingFontProgramError } from './pdf/pdf-text-decoder.js'
export {
  parsePdfPronunciationLexicon,
  resolvePdfPronunciation,
  type PdfPronunciation,
  type PdfPronunciationLexeme,
  type PdfPronunciationLexicon,
  type PdfResolvedPronunciation,
} from './pdf/pdf-pronunciation-lexicon.js'
export {
  decodePdfXfaXml,
  validatePdfXfa,
  type PdfXfa,
  type PdfXfaDocument,
  type PdfXfaPacket,
  type PdfXfaPacketArray,
} from './pdf/pdf-xfa.js'
export {
  classifyPdfName,
  validatePdfSecondClassName,
  validatePdfThirdClassName,
  validatePdfDeveloperExtensions,
  requiredPdfVersionForExtensions,
  comparePdfSpecificationVersions,
  type PdfSpecificationVersion,
  type PdfDeveloperExtension,
  type PdfDeveloperExtensions,
  type PdfNameClass,
} from './pdf/pdf-extensions.js'
export { validatePdfOpiMetadata } from './pdf/pdf-opi.js'
export { validatePdfDestinationProfileReference } from './pdf/pdf-output-intent.js'
export type { PdfXRegisteredOutputCondition, PdfXOutputProfileResolver, PdfXOutputConditionValidator } from './pdf/pdf-output-intent.js'
export { validateBcp47LanguageTag } from './pdf/language-tag.js'
export {
  inspectIccProfile,
  parseIccProfile,
  type IccProfileHeader,
  type IccProfileClass,
  type IccRenderingIntent,
  type IccTransform,
} from './pdf/icc-profile-reader.js'
export { applyPdfRedactions, type PdfRedactionApplyOptions } from './pdf/pdf-redaction.js'
export {
  buildPdfXmpPacket,
  parsePdfXmpPacket,
  validatePdfXmpSynchronization,
  type PdfXmpPropertyValue,
  type PdfXmpProperty,
  type PdfXmpExtensionProperty,
  type PdfXmpExtensionSchema,
  type PdfXmpMetadata,
  type ParsedPdfXmpMetadata,
  type PdfXmpSynchronizedFields,
} from './pdf/pdf-xmp.js'
export {
  parsePdfFragmentIdentifier,
  serializePdfFragmentIdentifier,
  resolvePdfFragmentIdentifier,
  type PdfFragmentIdentifier,
  type PdfFragmentParameter,
  type PdfFragmentObjectParameter,
  type PdfFragmentOpenParameter,
  type PdfFragmentResolutionContext,
  type PdfResolvedFragmentIdentifier,
} from './pdf/pdf-fragment-identifier.js'
export {
  validatePdfMeasurementViewport,
  isPdfMeasurementViewport,
  pdfMeasurementViewportToRaw,
  pdfMeasurementViewportFromRaw,
  pdfMeasurementToRaw,
  pdfMeasurementFromRaw,
  pdfPointDataToRaw,
  pdfPointDataFromRaw,
  selectPdfMeasurementViewport,
  convertPdfPagePointToMeasurement,
  convertPdfMeasurementPointToPage,
  formatPdfMeasurement,
  measurePdfPolyline,
  measurePdfArea,
  measurePdfAngle,
  measurePdfSlope,
  extractPdfPointDataCoordinates,
  type PdfMeasurementPoint,
  type PdfNumberFormatMode,
  type PdfNumberFormatLabelPosition,
  type PdfNumberFormat,
  type PdfRectilinearMeasure,
  type PdfGeographicCoordinateSystem,
  type PdfProjectedCoordinateSystem,
  type PdfGeospatialCoordinateSystem,
  type PdfLinearDisplayUnit,
  type PdfAreaDisplayUnit,
  type PdfAngularDisplayUnit,
  type PdfPreferredDisplayUnits,
  type PdfGeospatialMeasure,
  type PdfMeasurement,
  type PdfPointData,
  type PdfMeasurementViewport,
  type PdfRectilinearCoordinate,
  type PdfGeospatialCoordinate,
  type PdfConvertedMeasurementPoint,
  type PdfFormattedMeasurement,
  type PdfPointDataCoordinate,
} from './pdf/pdf-measurement.js'
export { decodePdfTextStringBytes, encodePdfTextStringBytes } from './pdf/pdf-text-string.js'
export { verifyPdfSignatures, type PdfSignatureVerification } from './pdf/pdf-signature.js'
export type {
  PdfSignatureFieldSelection,
  PdfSignatureFieldLock,
  PdfSignatureSeedConstraint,
  PdfCertificateSeedConstraint,
  PdfCertificateSeedValue,
  PdfSignatureSeedValue,
  PdfUsageRights,
} from './pdf/pdf-signature-policy.js'
export {
  recoverPubSecFileKey,
  createPubSecEncryptionContext,
  type PubSecCredential,
  type PdfPubSecRecipient,
  type PdfPubSecEncryptionOptions,
  type PdfPubSecKeyAgreementOptions,
  type PdfEcdhKdf,
  type PdfAesKeyWrap,
  type PdfPubSecContentEncryption,
  type PdfRsaKeyTransportOptions,
  type PdfRsaOaepDigest,
} from './pdf/pdf-pubsec.js'
export { sha3_256, sha3_384, sha3_512, shake256 } from './encryption/sha3.js'
export { deriveEdDsaPublicKey, signEdDsa, verifyEdDsa, type EdDsaCurveName } from './encryption/eddsa.js'
export { pbkdf2, hmac, type Pbkdf2Prf } from './encryption/pbkdf2.js'
export { decryptPkcs8PrivateKey } from './encryption/pkcs8.js'
export { appendIncrementalUpdate, type IncrementalObject, type IncrementalUpdateOptions } from './pdf/pdf-incremental.js'
export { rewritePdfToTraditional } from './pdf/pdf-rewrite.js'
export { parseFdf, writeFdf, FdfDocument, type FdfWriteOptions } from './pdf/fdf.js'
export { linearizePdf } from './pdf/pdf-linearize.js'
export {
  signPdf,
  preparePdfDocumentTimestamp,
  signRsaPkcs1Sha256,
  buildCmsSignedData,
  parseRsaPrivateKey,
  type RsaPrivateKey,
  type PdfSignOptions,
  type PdfSignatureDigestAlgorithm,
  type PdfSignatureAlgorithm,
  type PdfLocalSignatureSubFilter,
  type PdfRsaPssOptions,
  type PdfDocumentTimestampPreparation,
  type PdfDocumentTimestampOptions,
} from './pdf/pdf-signer.js'
export {
  buildRfc3161TimestampRequest,
  parseRfc3161TimestampRequest,
  parseRfc3161TimestampToken,
  type Rfc3161DigestAlgorithm,
  type Rfc3161Extension,
  type Rfc3161RequestOptions,
  type Rfc3161TimestampRequestInfo,
  type Rfc3161Accuracy,
  type Rfc3161GeneralName,
  type Rfc3161TimestampInfo,
} from './pdf/pdf-rfc3161.js'
export {
  appendPdfLongTermValidation,
  readPdfDocumentSecurityStore,
  verifyPdfLongTermValidation,
  pdfVriKey,
  type PdfVriClaimedTime,
  type PdfVriInput,
  type PdfLongTermValidationInput,
  type PdfValidationRelatedInformation,
  type PdfDocumentSecurityStore,
  type PdfLongTermValidationVerification,
  type PdfLongTermValidationVerificationOptions,
} from './pdf/pdf-ltv.js'
export {
  verifyX509CertificateChain,
  parseAndVerifyX509Crl,
  parseAndVerifyOcspResponse,
  type X509CertificateChainValidation,
  type X509CertificateChainOptions,
  type ParsedX509Crl,
  type VerifiedOcspResponse,
} from './pdf/x509-validation.js'

// Image utilities
export { detectImageFormat, normalizeImageData, decodeBase64, getImageDimensions, type ImageFormat } from './image/image-utils.js'
export { parseJpegInfo, type JpegInfo } from './image/jpeg-parser.js'
export { parsePngInfo, decompressPng, decodePng, type PngInfo, type DecodedPngImage } from './image/png-parser.js'
export { parseWebpInfo, decodeWebp, type WebpInfo, type DecodedImage } from './image/webp-parser.js'
export {
  parseAvifInfo,
  decodeAvif,
  extractPrimaryAv1Payload,
  type AvifInfo,
  type AvifDecodeOptions,
  type AvifCicpInfo,
  type AvifContentLightLevelInfo,
  type AvifMasteringDisplayColorVolumeInfo,
  type DecodedAvifImage,
} from './image/avif-parser.js'

// SVG
export { parseSvg } from './svg/svg-parser.js'
export { parseSvgPath, type SvgPathData } from './svg/svg-path-parser.js'
export { buildSvgPathD } from './svg/svg-path-builder.js'
export {
  materializePdfSourceVector,
  materializePdfSourceVectorPath,
  type MaterializedPdfSourceVector,
} from './pdf/pdf-source-vector.js'
export { renderSvg, renderSvgGlyph } from './svg/svg-renderer.js'
export type {
  SvgDocument, SvgNode, SvgDefs, SvgStyle, SvgPaint, SvgColor,
  SvgMatrix, SvgGradient, SvgLinearGradient, SvgRadialGradient,
  SvgGradientStop, SvgClipPath,
  SvgGroup, SvgPath, SvgRect, SvgCircle, SvgEllipse,
  SvgLine, SvgPolyline, SvgPolygon, SvgText, SvgImage,
} from './svg/svg-types.js'

// Renderers
export { render, renderPage, renderToPdf } from './renderer/renderer.js'
export { parseTemplateColor, toDisplayColor, isPrintColor, type CalibratedColor, type DeviceNColor, type TemplateColor } from './renderer/color.js'
export type {
  RenderBackend,
  TextDrawOptions,
  ShapeDrawOptions,
  RectCornerRadii,
  ResolvedRectCornerRadii,
  RectDrawOptions,
  GradientStop,
  LinearGradientPaint,
  RadialGradientPaint,
  GradientPaint,
  PaintValue,
  PathPaintOptions,
  LinkAnnotation,
  BookmarkEntry,
  AnchorEntry,
} from './renderer/backend.js'
export { CanvasBackend, CanvasRenderCache, clearCanvasImageCache, type CanvasBackendOptions } from './renderer/canvas-backend.js'
export { SvgBackend, type SvgBackendOptions } from './renderer/svg-backend.js'
export {
  applyDeviceRasterToRgba,
  applyDeviceRasterToComponents,
  validateRenderDeviceParams,
  evaluatePredefinedSpotFunction,
  PDF_PREDEFINED_SPOT_FUNCTIONS,
  type PdfPredefinedSpotFunction,
} from './renderer/device-raster.js'
export {
  flattenPdfPath,
  adjustPdfStrokePath,
  adjustPdfStrokeWidth,
  type FlattenedPdfPath,
  type PdfDeviceMatrix,
} from './renderer/pdf-scan-conversion.js'
export { compositePdfTransparencyObject, extractPdfTransparencyGroup, compositePdfPixel, blendPdfColor } from './renderer/pdf-compositor.js'
export {
  createPdfPrintColorTransform,
  resolvePdfPrintColor,
  compositePdfPrintPlates,
  compositePdfOverprintRgba,
  type PdfPrintColor,
  type PdfPrintColorKind,
  type PdfOverprintPaint,
  type PdfPrintColorTransform,
} from './renderer/pdf-print-color.js'
export {
  PdfBackend,
  type PdfBackendOptions,
  type PdfAConformance,
  type PdfInfoCustomValue,
  type PdfPageMode,
  type PdfPageLayout,
  type PdfPageBoundary,
  type PdfPageLabelStyle,
  type PdfPageLabel,
  type PdfDocumentPartMetadataValue,
  type PdfDocumentPart,
  type PdfDocumentPartHierarchy,
  type PdfDestinationFit,
  type PdfOpenAction,
  type PdfNamedDestination,
  type PdfNameTreeEntry,
  type PdfNumberTreeEntry,
  type PdfJavaScriptAction,
  type PdfEmbeddedFile,
  type PdfEmbeddedFileMacParameters,
  type PdfAFRelationship,
  type PdfCollection,
  type PdfCollectionField,
  type PdfCollectionFieldSubtype,
  type PdfCollectionItemValue,
  type PdfCollectionSubitem,
  type PdfCollectionSort,
  type PdfCollectionView,
  type PdfCollectionRgb,
  type PdfCollectionColors,
  type PdfCollectionSplit,
  type PdfCollectionNavigator,
  type PdfCollectionFolder,
  type PdfArticleInfo,
  type PdfArticleBead,
  type PdfArticleThread,
  type PdfDocumentRequirementType,
  type PdfDocumentRequirementVersion,
  type PdfDocumentRequirementHandler,
  type PdfDocumentRequirement,
  type PdfWebCaptureUrlAlias,
  type PdfWebCaptureSource,
  type PdfWebCaptureCommandSettings,
  type PdfWebCapturePostedData,
  type PdfWebCaptureCommand,
  type PdfWebCaptureContentObject,
  type PdfWebCapturePageSet,
  type PdfWebCaptureImageSet,
  type PdfWebCaptureContentSet,
  type PdfWebCapture,
  type PdfAnnotationSubtype,
  type PdfAnnotationLineEnding,
  type PdfAnnotationTextIcon,
  type PdfAnnotationStampIcon,
  type PdfAnnotationFileAttachmentIcon,
  type PdfSoundEncoding,
  type PdfFixedPrintMatrix,
  type PdfFixedPrint,
  type PdfMovieRotation,
  type PdfMovie,
  type PdfScreenAppearanceCharacteristics,
  type PdfAnnotationPoint,
  type PdfAnnotationBorderStyle,
  type PdfAnnotationBorderEffect,
  type PdfAnnotationQuadPoints,
  type PdfCaretAnnotationSymbol,
  type PdfAnnotationBase,
  type PdfPreservedAnnotation,
  type PdfLinkAnnotation,
  type PdfTextAnnotation,
  type PdfFreeTextAnnotation,
  type PdfLineAnnotation,
  type PdfSquareCircleAnnotation,
  type PdfTextMarkupAnnotationSubtype,
  type PdfTextMarkupAnnotation,
  type PdfHighlightAnnotation,
  type PdfPolygonAnnotation,
  type PdfStampAnnotation,
  type PdfCaretAnnotation,
  type PdfInkAnnotation,
  type PdfPopupAnnotation,
  type PdfSoundAnnotation,
  type PdfMovieAnnotation,
  type PdfScreenAnnotation,
  type PdfPrepressAppearance,
  type PdfPrinterMarkAppearance,
  type PdfPrinterMarkAnnotation,
  type PdfTrapNetAnnotation,
  type PdfWatermarkAnnotation,
  type PdfFileAttachmentAnnotation,
  type PdfRedactAnnotation,
  type PdfProjectionAnnotation,
  type PdfAnnotation,
  type PdfStructureObjectReference,
  type PdfPageRotation,
  type PdfPageBox,
  type PdfDeviceColorant,
  type PdfSeparationInfo,
  type PdfPageTransparencyGroup,
  type PdfPageOptions,
  type PdfViewerPreferences,
  type PdfCatalogModel,
  type PdfOutputIntentProfile,
  type PdfOutputIntent,
} from './renderer/pdf-backend.js'
export {
  createPureRasterImageDecoder,
  createNodeExternalRasterImageDecoder,
  getDefaultRasterImageDecoder,
  setDefaultRasterImageDecoder,
  type RasterImageDecoder,
  type RasterDecodableFormat,
  type DecodedRgbaImage,
} from './renderer/raster-image-decoder.js'
export type { PdfEncryptionOptions, PdfPermissions } from './renderer/pdf-encryption.js'
export {
  decodeJpegSamples,
  decodeJpegToRgba,
  decodeJpegToRgbaWithSamples,
  type DecodedJpeg,
  type DecodedJpegSamples,
  type DecodedJpegWithSamples,
} from './image/jpeg-decoder.js'
export { decodeJbig2, decodeJbig2Pages, type Jbig2Image, type Jbig2Comment } from './compression/jbig2-decoder.js'
export { readDxf, writeDxf, writeDxfText } from './dxf/codec.js'
export { dxfValueType } from './dxf/groups.js'
export type { DxfValue, DxfValueType, DxfGroup, DxfFormat, DxfDocument, DxfReadOptions, DxfWriteOptions } from './dxf/groups.js'
export { dxfSections, dxfRecords, dxfHeader, setDxfHeader, dxfVersion, dxfValue, replaceDxfRecord } from './dxf/document.js'
export type { DxfSection, DxfRecord } from './dxf/document.js'
export { dxfPoint, dxfVertices, dxfText } from './dxf/entities.js'
export type { DxfPoint, DxfVertex, DxfEntity } from './dxf/entities.js'
export { createDxf, appendDxfEntity } from './dxf/drawing.js'
export type { DxfVersion, DxfLayer, DxfBlock, DxfDrawingOptions } from './dxf/drawing.js'
export { readEarlyDxf, writeEarlyDxf } from './dxf/early.js'
export type { DxfEarlyDocument, DxfEarlyRecord } from './dxf/early.js'
export { dxfTables, dxfBlocks, dxfXData, dxfHandles, dxfBinaryGroups, dxfThumbnail, setDxfThumbnail } from './dxf/sections.js'
export type { DxfContainer, DxfExtendedData } from './dxf/sections.js'
export type { DxfAttribute } from './dxf/entities.js'
export { dxfSequences, dxfDictionary, dxfSubclasses } from './dxf/sections.js'
export type { DxfSequence, DxfSubclass } from './dxf/sections.js'
export { dxfHatch } from './dxf/hatch.js'
export type { DxfXY, DxfHatchEdge, DxfHatchPath, DxfPatternLine, DxfGradient, DxfHatch } from './dxf/hatch.js'
export { dxfMesh } from './dxf/mesh.js'
export type { DxfMesh } from './dxf/mesh.js'
export { dxfClasses, dxfClassGroups } from './dxf/classes.js'
export type { DxfClass } from './dxf/classes.js'
export {
  dxfVariable,
  setDxfVariable,
  dxfJulianToDate,
  dxfDateToJulian,
  dxfElapsedDaysToMs,
  dxfMsToElapsedDays,
} from './dxf/variables.js'
export type { DxfVariableValue } from './dxf/variables.js'
export { dxfObjectData, dxfObjectFields, setDxfObjectData } from './dxf/objects.js'
export type { DxfObjectData } from './dxf/objects.js'
export { dxfDataPayloads, setDxfDataPayload, dxfModeler, dxfModelerFields, dxfModelerPayload } from './dxf/modeler.js'
export type { DxfDataPayload, DxfModeler } from './dxf/modeler.js'
export { dxfOcsTransform, dxfWorldToOcs, dxfTransformPoint, composeDxfTransforms, dxfInsert, dxfInsertTransform, dxfPlacements } from './dxf/coordinates.js'
export type { DxfInsert, DxfPlacement, DxfTransform } from './dxf/coordinates.js'
export { dxfDimension, dxfDimensionFields, dxfDimensionOverrides, dxfDimensionOverrideGroups, dxfDimensionScale, dxfDimensionMeasurement } from './dxf/dimensions.js'
export type { DxfDimension, DxfDimensionOverride } from './dxf/dimensions.js'
export { dxfLeader, dxfTolerance, dxfLeaderFields } from './dxf/leaders.js'
export type { DxfLeader, DxfTolerance } from './dxf/leaders.js'
export { dxfMultiLeader, dxfMultiLeaderFields } from './dxf/multileader.js'
export type { DxfMultiLeader, DxfMLeaderNode, DxfMLeaderLine, DxfMLeaderStyle, DxfMLeaderContext, DxfMLeaderText, DxfMLeaderBlock } from './dxf/multileader.js'
export { dxfDimensionStyle, dxfDimensionStyleFields, dxfDimensionSetting } from './dxf/dimstyles.js'
export type { DxfDimensionStyle } from './dxf/dimstyles.js'
export {
  dxfSpline,
  dxfSplineFields,
  dxfSplinePoint,
  dxfInterpolateSpline,
  dxfEvaluateSpline,
  dxfHelix,
  dxfHelixFields,
  dxfHelixPoint,
} from './dxf/splines.js'
export type { DxfSpline, DxfHelix } from './dxf/splines.js'
export { dxfPolyline, dxfLightweightPolyline, dxfBulgePoint } from './dxf/polylines.js'
export type { DxfPolyline, DxfPolylineVertex, DxfLightweightPolyline } from './dxf/polylines.js'
export { dxfShape, dxfMline, dxfMlineFields, dxfMlineStyle, dxfMlineStyleFields } from './dxf/multilines.js'
export type { DxfShape, DxfMline, DxfMlineVertex, DxfMlineStyle } from './dxf/multilines.js'
export { dxfRaster, dxfRasterFields, dxfRasterPoint, dxfUnderlay, dxfUnderlayFields, dxfUnderlayTransform, dxfExternalDefinition, dxfExternalDefinitionFields, dxfImageReactor, dxfImageReactorFields, dxfRasterVariables, dxfWipeoutVariables, dxfRasterVariableFields } from './dxf/attachments.js'
export type { DxfPixelPair, DxfRaster, DxfUnderlay, DxfImageDefinition, DxfUnderlayDefinition, DxfImageReactor, DxfRasterVariables, DxfWipeoutVariables } from './dxf/attachments.js'
export { dxfAttachments } from './dxf/references.js'
export type { DxfNamedDefinition, DxfAttachmentOptions, DxfAttachmentIndex } from './dxf/references.js'
export { appendDxfDefinition } from './dxf/drawing.js'

// --- 3D STEP (ISO 10303-21 / AP203 / AP214 / AP242) ---
export {
  stepUnset,
  stepDerived,
  stepInt,
  stepReal,
  stepString,
  stepEnum,
  stepBool,
  stepBinary,
  stepRef,
  stepTyped,
  stepList,
  stepNumber,
  stepBoolean,
  stepText,
  stepRefId,
  stepNumberList,
  stepRefList,
} from './step/values.js'
export type {
  StepFormat,
  StepVec2,
  StepVec3,
  StepValue,
  StepSimpleRecord,
  StepEntity,
  StepHeaderEntity,
  StepAnchorTag,
  StepAnchorItem,
  StepReferenceItem,
  StepDataSection,
  StepDocument,
  StepReadOptions,
  StepWriteOptions,
} from './step/values.js'
export { decodeStepStringContent, encodeStepString } from './step/strings.js'
export { readStep, writeStep, writeStepText } from './step/codec.js'
export {
  stepHeader,
  setStepHeader,
  stepEntities,
  stepEntityMap,
  stepRecord,
  stepReferences,
  nextStepId,
  appendStepEntity,
  replaceStepEntity,
  removeStepEntity,
  stepUnits,
} from './step/document.js'
export type { StepHeaderInfo, StepUnits } from './step/document.js'
export { extractStepModel, evaluateStepCurve } from './step/geometry.js'
export type {
  StepColor,
  StepMat4,
  StepBoundingBox,
  StepFaceGroup,
  StepMesh,
  StepPolyline3D,
  StepAssemblyNode,
  StepModel,
  StepTessellationOptions,
} from './step/geometry.js'
export { projectStepModel, renderStepToNodes, renderStepToPage } from './step/render.js'
export type {
  StepPresetView,
  StepRenderStyle,
  StepCameraOptions,
  StepProjectionOptions,
  StepProjectedTriangle,
  StepProjectedPolyline,
  StepProjection,
  StepRenderOptions,
} from './step/render.js'
export { createStep, stepFromPaths } from './step/builder.js'
export type {
  StepSchema,
  StepLengthUnit,
  StepPlacement3D,
  StepCurveDef,
  StepFacetFaceDef,
  StepShapeDef,
  StepPartInstanceDef,
  StepPartDef,
  StepCreateOptions,
  StepPath2DInput,
  StepFromPathsOptions,
} from './step/builder.js'
export { encodeStepToU3d, stepFromPdf3DScene } from './step/pdf3d.js'
export type { StepToU3dOptions, StepFromPdf3DOptions } from './step/pdf3d.js'
export { dxfViewport, dxfViewportFields, dxfViewportScale, dxfViewportTransform, dxfViewportLinks, dxfViewports, dxfViewportTable, dxfNamedView, dxfUcs, dxfViewTableFields } from './dxf/views.js'
export type { DxfViewAxes, DxfViewLighting, DxfViewCamera, DxfViewWindow, DxfMView, DxfViewport, DxfViewportTable, DxfNamedView, DxfUcs, DxfViewTableEntry, DxfViewportLinks, DxfViewportPlacement } from './dxf/views.js'
export { dxfPlotSettings, dxfPlotSettingsFields, dxfPlotScale, dxfPrintableSize, dxfLayout, dxfLayoutFields, dxfLayouts, dxfPageSetups, dxfActiveLayout, setDxfActiveLayout, renameDxfLayout, setDxfPlotSettings, setDxfLayout } from './dxf/layouts.js'
export type { DxfPlotSettings, DxfLayout, DxfLayoutSpec, DxfPaperLayout, DxfLayoutOptions, DxfLayoutEntry } from './dxf/layouts.js'
export { dxfTable, dxfTableOwners, dxfTableFields } from './dxf/tables.js'
export type { DxfCellValue, DxfTableCell, DxfTable } from './dxf/tables.js'
export { dxfDataTable, dxfDataTableFields, setDxfDataTable, dxfTableStyle, dxfTableStyleFields, dxfTableStyles } from './dxf/tabular.js'
export type { DxfDataColumn, DxfDataTable, DxfTableBorder, DxfTableRowStyle, DxfTableStyle } from './dxf/tabular.js'
export { dxfLinkedTable, dxfTableGeometry } from './dxf/tableblocks.js'
export type { DxfTabularOptions } from './dxf/tableblocks.js'
export { dxfField, dxfFieldFields, setDxfField, dxfFieldList, dxfFieldListFields } from './dxf/fielddata.js'
export type { DxfFieldValue, DxfField, DxfFieldList } from './dxf/fielddata.js'
export { dxfFieldIndex, rebuildDxfFieldList, dxfFieldTree, dxfFieldText, dxfFieldTextChecksum, setDxfFieldResult } from './dxf/fieldlinks.js'
export type { DxfFieldBinding, DxfFieldTree, DxfFieldIndex, DxfFieldResult } from './dxf/fieldlinks.js'
export { appendDxfTextField } from './dxf/attachfield.js'
export { dxfObjectLinks, dxfNamedObject, dxfNamedObjectGroups } from './dxf/namedobjects.js'
export type { DxfObjectLinks, DxfDictionaryEntry, DxfDictionaryData, DxfXRecord, DxfEntityGroup, DxfSortTable, DxfNamedData, DxfNamedObject } from './dxf/namedobjects.js'
export { dxfDisplayLinks, dxfDictionaryIndex, dxfDictionaryEntry, dxfRedrawOrder, renameDxfDictionaryEntry, setDxfDictionaryDefault, setDxfNamedData, appendDxfNamedObject, removeDxfNamedObject } from './dxf/directories.js'
export type { DxfDictionaryIndex, DxfDisplayLinks } from './dxf/directories.js'
export { dxfTableContent, dxfTableContentFields, dxfTableGeometryData, dxfTableGeometryFields } from './dxf/tablecontent.js'
export type { DxfTableContent, DxfLinkedCell, DxfTableProperties, DxfTableItem, DxfCellGeometry, DxfTableGeometryData } from './dxf/tablecontent.js'
export type { DxfContentFormat, DxfGridFormat, DxfTableFormat } from './dxf/tableformat.js'
export { dxfTableLinks, setDxfTableText } from './dxf/tableedit.js'
export type { DxfTableTextEdit, DxfTableLinks } from './dxf/tableedit.js'
export { dxfProxyGraphics, dxfProxyGraphicsFields, setDxfProxyGraphics } from './dxf/proxygraphics.js'
export type { DxfProxyGraphics } from './dxf/proxygraphics.js'
export { dxfPrimitive, dxfPrimitiveFields, dxfPrimitiveIssues, setDxfPrimitives } from './dxf/primitives.js'
export type { DxfPrimitive, DxfPrimitiveEdit, DxfPrimitiveIssue } from './dxf/primitives.js'
export { dxfPrimitiveBounds, dxfPrimitivePoint, dxfNormalizeEllipse, dxfFaceEdges } from './dxf/primitivegeometry.js'
export type { DxfFaceEdge, DxfFacePrimitive, DxfPoint3, DxfPrimitiveBounds } from './dxf/primitivegeometry.js'
export { dxfTextEntity, dxfTextEntityFields } from './dxf/textentities.js'
export type { DxfTextProperties, DxfTextAlignment, DxfAttributeExtension, DxfTextEntity } from './dxf/textentities.js'
export type { DxfMText, DxfMTextColumns, DxfEmbeddedColumns, DxfMTextBackground } from './dxf/mtext.js'
export { dxfMTextXData, dxfMTextXDataFields, dxfMTextColumnRecords } from './dxf/textcolumns.js'
export type { DxfMTextXData } from './dxf/textcolumns.js'
export { dxfTextStyle, dxfTextStyleFields } from './dxf/textstyle.js'
export type { DxfTextStyle } from './dxf/textstyle.js'
export { dxfTextAnchors, dxfAttributeBindings, setDxfTextEntities } from './dxf/textedit.js'
export type { DxfTextEdit, DxfAttributeBinding } from './dxf/textedit.js'
export { dxfAppId, dxfAppIdFields, dxfLayer, dxfLayerFields, dxfLayerTransparency, dxfLineType, dxfLineTypeFields, dxfLineTypeLength, dxfLinkedLineType } from './dxf/symbols.js'
export type { DxfAppId, DxfLineType, DxfLineElement } from './dxf/symbols.js'
export { dxfBlockRecord, dxfBlockRecordFields, dxfBlockUnitData, dxfBlockBoundary, dxfBlockBoundaryGroups } from './dxf/blockrecords.js'
export type { DxfBlockRecord, DxfBlockProperties, DxfBoundaryStyle, DxfBlockBoundary } from './dxf/blockrecords.js'
export { dxfBlockReferences, setDxfSymbols } from './dxf/symboledit.js'
export type { DxfBlockReference, DxfSymbolChanges } from './dxf/symboledit.js'
export { setDxfBlockProperties } from './dxf/symboledit.js'
export type { DxfBlockUpdate } from './dxf/symboledit.js'
export { dxfDimensionAssociation, dxfDimensionAssociationFields, dxfResolveDimensionAssociation } from './dxf/dimassoc.js'
export type { DxfSnapTarget, DxfSnapPoint, DxfDimensionAssociation, DxfResolvedDimensionPoint, DxfResolvedDimension } from './dxf/dimassoc.js'
export { dxfLeaderStyleDefinition, dxfLeaderStyleFields, dxfLeaderStyles, dxfLeaderOverrideMask, dxfLeaderOverrides, dxfEffectiveLeaderStyle } from './dxf/leaderstyles.js'
export type { DxfLeaderStyleDefinition, DxfLeaderOverride } from './dxf/leaderstyles.js'
export { appendDxfDimensionAssociation, dxfDimensionAssociationRecord, setDxfDimensionAssociation, refreshDxfDimension, appendDxfLeaderStyle, setDxfLeaderStyle, setDxfLeaderStyleReference } from './dxf/annotationedit.js'
export { dxfLight, dxfLightFields, dxfLightList, dxfLightListFields, dxfResolveLightList, dxfSun, dxfSunFields, dxfSunSeconds, dxfSunStudy, dxfSunStudyFields } from './dxf/lighting.js'
export type { DxfLight, DxfLightList, DxfSun, DxfSunStudy } from './dxf/lighting.js'
export { appendDxfLightList, appendDxfSun, appendDxfSunStudy, dxfViewSun, setDxfLight, setDxfLightList, setDxfSun, setDxfSunStudy } from './dxf/lightedit.js'
export { dxfVisualStyle, dxfVisualStyleFields, dxfApplyVisualStyle } from './dxf/visualstyle.js'
export type { DxfVisualStyle, DxfVisualTraits, DxfAppearanceColor } from './dxf/visualstyle.js'
export { dxfMaterial, dxfMaterialFields, dxfMapCoordinates } from './dxf/material.js'
export type { DxfMaterial, DxfMaterialColor, DxfMaterialMap, DxfMaterialParameter } from './dxf/material.js'
export { dxfAppearanceDefinitions, dxfAppearanceLinks, appendDxfMaterial, appendDxfVisualStyle, setDxfMaterial, setDxfVisualStyle, setDxfAppearanceReference } from './dxf/appearance.js'
export type { DxfAppearanceLink } from './dxf/appearance.js'
export { dxfProxyClass } from './dxf/classes.js'
export { dxfProxy, dxfProxyFields, dxfProxyReferences, dxfRebindProxy } from './dxf/proxy.js'
export type { DxfProxyReference, DxfProxyBits, DxfBinaryProxy, DxfEmbeddedProxy, DxfProxy } from './dxf/proxy.js'
export { appendDxfProxyClass, appendDxfProxyObject, setDxfProxy, dxfProxyLinks } from './dxf/proxyedit.js'
export type { DxfProxyLink } from './dxf/proxyedit.js'
export { dxfProxyVariable, dxfProxyVariableSubclass } from './dxf/proxyvariable.js'
export type { DxfProxyVariable } from './dxf/proxyvariable.js'
export { dxfProxyGraphicBytes } from './dxf/proxygraphics.js'
export { dxfGraphicCommand, dxfGraphicCommandBytes } from './dxf/proxycommands.js'
export type { DxfGraphicCommand, DxfGraphicTraits, DxfGraphicSurface, DxfGraphicText, DxfGraphicTextStyle, DxfGraphicString } from './dxf/proxycommands.js'
export { dxfOleFrame, dxfOleFrameFields, dxfVbaProject, dxfVbaProjectFields, dxfOleEnvelope, dxfOleEnvelopeBytes, dxfTranslateOleFrame, dxfWithOleContent } from './dxf/embedded.js'
export type { DxfEmbeddedData, DxfOleFrame, DxfOleEnvelope, DxfVbaProject } from './dxf/embedded.js'
export { dxfVbaProjectRecord, appendDxfVbaProject, setDxfOleFrame, setDxfVbaProject } from './dxf/embeddededit.js'
export { readDxfCompound, dxfCompoundEntry } from './dxf/compound.js'
export type { DxfCompoundFile, DxfCompoundStorage, DxfCompoundStream } from './dxf/compound.js'
export { writeDxfCompound } from './dxf/compoundwrite.js'
export type { DxfLayerIndex, DxfLayerFilter } from './dxf/objects.js'
export { dxfLayerLinks, appendDxfLayerIndex, refreshDxfLayerIndex, appendDxfLayerFilter, dxfFilterBlockLayers } from './dxf/layerindex.js'
export type { DxfLayerLinks } from './dxf/layerindex.js'
export type { DxfGeoData, DxfGeoScale, DxfGeoMesh, DxfLegacyGrid } from './dxf/geodata.js'
export { dxfGeoData, dxfGeoDataFields, dxfGeoDataRecord, appendDxfGeoData, setDxfGeoData } from './dxf/geodata.js'
export type { DxfLocalGridOptions } from './dxf/geomapping.js'
export { dxfLocalGridPoint, dxfGeoMeshPoint } from './dxf/geomapping.js'
export type { DxfCoordinationModel, DxfCoordinationDefinition } from './dxf/coordination.js'
export { dxfCoordinationModel, dxfCoordinationModelFields, dxfCoordinationPoint, dxfCoordinationBounds, dxfTransformCoordinationModel } from './dxf/coordination.js'
export { setDxfCoordinationModel, setDxfExternalDefinition, rebindDxfAttachment, removeDxfDefinition, removeDxfDanglingImageReactors } from './dxf/attachmentedit.js'
export type { DxfRenderBase, DxfRenderFilter, DxfRapidPreset, DxfRayTracePreset, DxfRenderPreset, DxfRenderTarget } from './dxf/renderpresets.js'
export { dxfRenderTarget } from './dxf/renderpresets.js'
export type { DxfRenderObject, DxfRenderBackground } from './dxf/renderobjects.js'
export { dxfRenderObject, dxfRenderObjectFields } from './dxf/renderobjects.js'
export type { DxfRenderEntry, DxfRenderLink } from './dxf/renderedit.js'
export { dxfRenderEntries, dxfRenderLinks, appendDxfRenderObject, setDxfRenderObject, setDxfActiveRenderPreset, setDxfViewBackground, removeDxfRenderObject } from './dxf/renderedit.js'
export type { DxfSectionColor, DxfSectionPlane, DxfSectionGeometry, DxfSectionGeneration, DxfSectionSettings, DxfSectionManager, DxfSectionLine } from './dxf/cutplanes.js'
export { dxfSectionPlane, dxfSectionPlaneFields, dxfSectionManager, dxfSectionManagerFields, dxfSectionSettings, dxfSectionSettingsFields, dxfSectionLine, dxfSectionLineFields } from './dxf/cutplanes.js'
export type { DxfSectionEntry, DxfSectionRegistry } from './dxf/cutedit.js'
export { dxfSectionRegistry, appendDxfSectionPlane, setDxfSectionPlane, setDxfSectionLine } from './dxf/cutedit.js'
export type { DxfModelerStorage } from './dxf/modeler.js'
export type { DxfSurfaceProfile, DxfSweepOptions, DxfLoftOptions, DxfSurface } from './dxf/surfaces.js'
export { dxfSurface, dxfSurfaceFields, dxfSurfacePoint } from './dxf/surfaces.js'
export { appendDxfLinkedModeler, setDxfModelerPayload, setDxfSurface } from './dxf/modeleredit.js'
export type { DxfSatHeader, DxfSatToken, DxfSatRecord, DxfSatDocument } from './dxf/sat.js'
export { readSatText, writeSatText, dxfSat, dxfSatStorage, setDxfSat } from './dxf/sat.js'
export type { DxfSatTopology } from './dxf/sattopology.js'
export { dxfSatTopology } from './dxf/sattopology.js'
export { createSatPrism } from './dxf/satbuild.js'
export type { DxfSabSignature, DxfSabToken, DxfSabRecord, DxfSabDocument } from './dxf/sab.js'
export { readSab, writeSab, dxfSab, setDxfSab } from './dxf/sab.js'
export { dxfSabTopology, createSabPrism } from './dxf/sabgeometry.js'
export type { DxfModelInterval, DxfModelCurve, DxfModelNet, DxfModelSurface, DxfModelTrim, DxfModelGeometry } from './dxf/modelgeometry.js'
export { dxfModelGeometry } from './dxf/modelgeometry.js'
export type { DxfModelEdge, DxfModelCheck } from './dxf/modeleval.js'
export { dxfModelCurvePoint, dxfModelSurfacePoint, dxfModelTrimPoint, dxfModelEdges, dxfModelEdgePoint, checkDxfModelGeometry } from './dxf/modeleval.js'
export { translateDxfModelBody } from './dxf/modelplacement.js'
export type { DxfEvaluationNode, DxfEvaluationEdge, DxfEvaluationGraph, DxfSolidHistory, DxfHistoryPrimitive, DxfHistoryObject } from './dxf/history.js'
export { dxfHistoryObject, dxfHistoryFields, dxfHistoryMatrix, dxfHistoryMatrixFields } from './dxf/history.js'
export type { DxfHistoryChain, DxfEvaluationIssue } from './dxf/historyedit.js'
export { dxfEvaluationIssues, dxfSolidHistory, attachDxfSolidHistory, setDxfHistoryFlags, translateDxfHistorySolid } from './dxf/historyedit.js'
export {
  DXF_STANDARD_LINEWEIGHTS,
  dxfRgbHex,
  dxfParseHexColor,
  dxfAciRgb,
  dxfAciHex,
  dxfNearestAci,
  dxfTransparencyToOpacity,
  dxfOpacityToTransparency,
  dxfLineWeightMm,
  dxfLineWeightPt,
  dxfNearestLineWeight,
  dxfUnitToMm,
  dxfUnitToPt,
} from './dxf/styles.js'
export type { DxfTextRunStyle, DxfFormattedSpan, DxfMTextParagraph } from './dxf/mtextformat.js'
export { decodeDxfSpecialChars, parseDxfSingleText, parseDxfMText, dxfPlainText } from './dxf/mtextformat.js'
export type { Dxf3dLine, DxfRText, DxfArcAlignedText, DxfArcAlignedGlyph } from './dxf/extentities.js'
export {
  dxf3dLine,
  dxf3dLineFields,
  dxfRText,
  dxfRTextFields,
  dxfArcAlignedText,
  dxfArcAlignedTextFields,
  dxfArcAlignedGlyphs,
} from './dxf/extentities.js'
export type { DxfDimensionStyleResolved } from './dxf/dimblocks.js'
export { resolveDxfDimensionStyle, formatDxfDimensionText, dxfDimensionGeometry } from './dxf/dimblocks.js'
export type { DxfSlideRecord, DxfSlide, DxfSlideInit, DxfSlideLibraryEntry } from './dxf/slide.js'
export { readDxfSlide, writeDxfSlide, readDxfSlideLibrary, writeDxfSlideLibrary } from './dxf/slide.js'
export type { DxfRing2D } from './dxf/hatchrender.js'
export { sampleDxfHatchRings, selectActiveDxfHatchRings, generateDxfHatchPatternSegments } from './dxf/hatchrender.js'
export type { DxfInput, DxfBounds, DxfRenderOptions } from './dxf/render.js'
export {
  ensureDxfDocument,
  dxfBounds,
  getDxfIntrinsicSize,
  renderDxfToNodes,
  renderDxfToPage,
  renderDxfToDocument,
  renderDxf,
  renderDxfSlideToNodes,
  renderDxfSlideToPage,
} from './dxf/render.js'
export type { DxfToPdfOptions } from './dxf/export.js'
export { DXF_STANDARD_PDF_FONTS, dxfToPdf, dxfToSvg, dxfToSvgPages } from './dxf/export.js'
export type { DxfOutputUnits, DxfMultiPageMode, DxfConvertOptions, PdfToDxfResult } from './dxf/pdfconvert.js'
export {
  DxfBackend,
  renderToDxf,
  renderToDxfBytes,
  dxfFromImportedPage,
  pdfToDxfWithAssets,
  pdfToDxf,
  pdfToDxfBytes,
} from './dxf/pdfconvert.js'

export {
  composePages, compositionPart, paginateComposition, paginateSection,
  type PageComposition, type PagePattern, type PageSection, type PageDesign, type PageRecord, type CompositionPage,
} from './layout/composition.js'
export {
  designBounds, compositionMarks, compositionEvidence, measureRuledTable, compositionIssue, emptyCompositionSlots, extractCompositionPage, inferPageSection, matchPageSection, reconcilePageAnalyses, type PageEvidence,
  type PageField, type PageAnalysis, type PageExtraction,
} from './layout/composition-source.js'

export * as reportModel from './document/index.js'
export type { ReportDocument } from './document/model.js'
export { compileReportDocument, convertShapeStroke, isOutputBand } from './document/compile.js'
export { saveReportDocument, openReportDocument, readReportTemplate, resolveReportTemplate, isReportInput } from './document/report.js'
export { parseTemplateJson, stringifyTemplateJson, encodeTemplateValue, decodeTemplateValue } from './document/json.js'
export * from './document/composition.js'
export * from './document/page-layout.js'
export * from './document/pattern-sharing.js'
export type { CompositionArea, AreaSource } from './layout/composition-areas.js'
export * from './document/revision.js'
export type { ReportFit } from './layout/report-fit.js'
export { LayoutConflictError, type LayoutParameter } from './layout/layout-flow.js'
export type { LayoutFlow, LayoutCondition, LayoutOrder, LayoutDetail, LayoutGroup, LayoutDecision } from './layout/layout-flow.js'
export { catalogIndex, type CatalogRules } from './layout/catalog.js'

export { compositionImageStats, type CompositionImageStat, compositionCells, compositionBindingIssue, bindCompositionCells, type CompositionMark, type CompositionCell, type CompositionBinding } from './layout/composition-bindings.js'
