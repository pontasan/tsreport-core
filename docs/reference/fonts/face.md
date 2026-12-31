---
type: reference
title: "Font methods and properties"
description: "Font.load, shaping, variation, glyphs, subsetting and conversion."
package_version: "1.4.0"
---

# Font methods and properties

Font has a private constructor. Load an ArrayBuffer with Font.load and select the face and variation before measuring. Use getGlyphId for a code point or shapeText for contextual glyph selection.

[`tsreport-core`](../lookup.md) · [Inspect and convert font resources](../../advanced/font-files.md)

## Find a method

* Open or convert a face with `load`, `getCollectionFont`, `toWoff` or `toWoff2`.
* For text use `getGlyphId`, `shapeText`, `getGlyphBoundingBox` and `getAdvanceWidth`.
* For device output use `getHintedGlyph`, `rasterizeTrueTypeGlyph` or `getBitmapGlyphRender`.
* Inspect `variationAxes` before `setVariation`. Use `getPaintTree` for color layers and `getOpenTypeLayoutFeatures` for substitutions and positioning.
* Use `subsetWithMapping` for remapped glyph IDs and `subsetPreservingTables` to retain original IDs.

For Node Buffer slices use `Font.load(Uint8Array.from(bytes).buffer)` so the face receives only the selected bytes. Inspect `font.embeddingPermissions` for OS/2 `fsType` constraints before creating subsets or PDFs.

## Runtime exports

### Font

```text
class Font {
  static load(buffer: ArrayBuffer, options?: FontLoadOptions): Font; // Accepted containers: TTF, OTF, TTC, OTC, WOFF, WOFF2, EOT
  validateOpenTypeConformance(): void; // Validates normative OpenType 1.9.1 constraints that span decoded tables.
  get format(): FontFormat; // Font format
  get webFontContainer(): WebFontContainerData | null; // WOFF/WOFF2 container metadata and private data.
  get collection(): FontCollectionData | null; // Collection metadata for TTC/OTC resources.
  getCollectionFont(fontIndex: number): Font; // Loads another face from the same TTC/OTC resource.
  toWoff(options?: WoffWriteOptions): ArrayBuffer; // Packages this font resource as WOFF 1.0.
  toWoff2(options?: Woff2WriteOptions): ArrayBuffer; // Packages this font resource as WOFF2 using null table transforms.
  get isCff(): boolean; // Whether this is a CFF-based font
  get hasScalableOutlines(): boolean; // Whether the font carries scalable glyph outlines (glyf / CFF / CFF2), as opposed to being bitmap-only. Used to prefer outlines over monochrome embedded bitmaps (EBDT) for resolution-independent output.
  get hasColrGlyphs(): boolean; // Whether this font contains COLR glyph paint data.
  get hasSvgGlyphs(): boolean; // Whether this font contains OpenType SVG glyph documents.
  get hasEmbeddedBitmapGlyphs(): boolean; // Whether this font contains an embedded bitmap glyph format.
  get isCff2(): boolean; // Whether this is a CFF2 variable-outline font.
  get fontHeader(): HeadTable; // Complete OpenType head fields for revision, bounds, scaler policy, and loca selection.
  get horizontalHeader(): HheaTable; // Complete OpenType hhea fields that define horizontal layout and caret geometry.
  get maximumProfile(): MaxpTable; // Complete maxp memory profile used by outline composition and TrueType hinting.
  get familyName(): string; // Font name (family name)
  get subfamilyName(): string; // Font subfamily name
  get fullName(): string;
  get postScriptName(): string;
  getName(nameId: number, language?: number | string): string | undefined; // Resolves any standard or custom name ID using the name table's language precedence.
  get nameRecords(): readonly NameRecord[]; // Complete decoded name records, including exact bytes for uninterpreted custom data.
  getGlyphName(glyphId: number): string | null; // Glyph name from the OpenType post table or the CFF charset.
  get postScriptMemoryUsage(): PostScriptMemoryUsage; // PostScript virtual-memory estimates declared by the OpenType post table.
  get postMetadata(): PostTable; // Complete post table metadata, including format-specific glyph names or character codes.
  get os2Metadata(): Os2Table; // Complete OS/2 classification and metric data.
  get embeddingPermissions(): FontEmbeddingPermissions; // Embedding and subsetting permissions encoded by OS/2.fsType.
  get opticalSizeRange(): FontOpticalSizeRange | null; // Version-5 optical-style range in points; null means no optical-style range.
  getOpenTypeLayoutFeatures(table?: 'GSUB' | 'GPOS'): readonly FontOpenTypeLayoutFeature[]; // Complete GSUB/GPOS FeatureList metadata at the current variation instance, including registered size, stylistic-set and character-variant parameters.
  supportsUnicodeRange(bit: number): boolean;
  supportsCodePageRange(bit: number): boolean;
  get metrics(): FontMetrics; // Font metrics
  get cmap(): CmapTable; // Direct access to the cmap table
  get hasCmap(): boolean; // Whether the font carries a 'cmap' table (embedded PDF subsets often omit it).
  get unitsPerEm(): number; // Design units from head, independent of optional tables in PDF subsets.
  get numGlyphs(): number; // Number of glyphs
  getGlyphId(codePoint: number): number; // Gets the glyphId for a Unicode codepoint
  getGlyph(glyphId: number): Glyph; // Gets Glyph data for a glyphId (cached)
  getGlyphBoundingBox(glyphId: number): {
    xMin: number;
    yMin: number;
    xMax: number;
    yMax: number;
  };
  getHintedGlyph(glyphId: number, ppem: number, horizontalPpem?: number): Glyph;
  getTrueTypeHintingState(glyphId: number, ppem: number, transform?: TrueTypeHintingTransform): TrueTypeHintingState | null; // Exact TrueType grid-fitted point and scan-control state in F26Dot6 device pixels.
  rasterizeTrueTypeGlyph(glyphId: number, ppem: number, transform?: TrueTypeHintingTransform): TrueTypeRasterBitmap | null; // Monochrome TrueType scan conversion with the glyph's SCANCTRL/SCANTYPE state.
  getGlyphByCodePoint(codePoint: number): Glyph; // Gets Glyph data for a Unicode codepoint
  getGlyphIds(text: string): number[]; // Gets the array of glyphIds for all codepoints in a string
  getAdvanceWidth(glyphId: number): number; // Gets the advanceWidth (font units) for a glyphId
  getLeftSideBearing(glyphId: number): number; // Horizontal left side bearing with HVAR or gvar variation applied.
  getRightSideBearing(glyphId: number): number; // Horizontal right side bearing with HVAR or gvar variation applied.
  getKerning(leftGlyphId: number, rightGlyphId: number): number; // Gets the kerning value between two glyphs (font units) Prefers GPOS, then AAT kerx, then the legacy kern table.
  subset(text: string, extraGlyphIds?: Iterable<number>): ArrayBuffer; // Generates a subset font containing only the glyphs used by the given text
  subsetWithMapping(text: string, extraGlyphIds?: Iterable<number>): SubsetResult; // Generates a subset font containing only the glyphs used by the given text (with GID mapping)
  subsetPreservingTables(text: string, extraGlyphIds?: Iterable<number>): SubsetResult;
  subsetCollection(textByFont: readonly string[]): ArrayBuffer; // Subsets every face in this TTC/OTC resource and rebuilds the collection. Each entry supplies the text used by the face at the same collection index.
  subsetByGlyphIds(glyphIds: Set<number>, codePointToGlyphId?: Map<number, number>): SubsetResult; // Generates a subset font containing only the given glyph IDs (with GID mapping)
  getAdvanceHeight(glyphId: number): number; // Gets the vertical advance height (font units) Returns unitsPerEm if the vmtx table is absent
  getTopSideBearing(glyphId: number): number; // Vertical top side bearing with VVAR variation applied.
  getBottomSideBearing(glyphId: number): number; // Vertical bottom side bearing with VVAR variation applied.
  getVerticalOrigin(glyphId: number): number; // Gets the Vertical Origin Y of a glyph (font units) Priority: VORG → vmtx top side bearing (originY = yMax + tsb) → ascender
  getBitmapGlyph(glyphId: number, ppemY: number, ppemX?: number, ppi?: number): BitmapGlyphData | null; // Gets a bitmap glyph (checks sbix → CBDT → EBDT in order)
  /** Gets a bitmap glyph with all information required for rendering (strike ppem, image format, normalized pixel metrics). Checks sbix → CBDT → EBDT in specification priority order. */
  getBitmapGlyphRender(glyphId: number, ppemY: number, ppemX?: number, options?: {
    vertical?: boolean;
    ppi?: number;
  }): BitmapGlyphRenderData | null;
  getColorLayers(glyphId: number): ColorLayer[] | null; // Gets the color font layers Returns null if the COLR table is absent
  getPaintTree(glyphId: number): PaintNode | null; // Gets the COLR v1 paint tree Variable font: current normalized coordinates apply COLR ItemVariationStore deltas
  getClipBox(glyphId: number): ClipBox | null; // Gets the COLR v1 clip box Variable font: current normalized coordinates apply COLR ItemVariationStore deltas
  getSvgGlyphDocument(glyphId: number): string | null;
  get numColorPalettes(): number; // Gets the number of color palettes
  get colorPaletteIndex(): number; // Currently selected CPAL palette index.
  getColorPalettes(): readonly ColorPaletteInfo[]; // Returns CPAL v1 palette types and localized labels.
  setColorPalette(selection: number | 'light' | 'dark'): void; // Selects a palette explicitly or by its CPAL v1 background suitability.
  setColorPaletteOverrides(overrides: ReadonlyMap<number, ColorPaletteColor> | null): void; // Applies application colors to selected CPAL entry indexes.
  /** Gets a color from a color palette */
  getColorFromPalette(paletteIndex: number, colorIndex: number): {
    r: number;
    g: number;
    b: number;
    a: number;
  } | null;
  getColorFromSelectedPalette(colorIndex: number): ColorPaletteColor | null; // Resolves an entry through the selected palette and application overrides.
  get math(): MathTable | null; // MATH table (math typesetting)
  get base(): BaseTable | null; // BASE table (baseline adjustment)
  get jstf(): JstfTable | null; // JSTF table (justification)
  get gdef(): GdefTable | null; // GDEF table (glyph classes, attachment points, and ligature carets).
  get meta(): MetaTable | null; // OpenType `meta` table.
  get pclt(): PcltTable | null; // PCL 5 printer compatibility metrics and classification data.
  get dsig(): DsigTable | null; // OpenType digital-signature table attached to this standalone font.
  verifySignatures(): OpenTypeSignatureVerification[]; // Verifies every DSIG signature attached to this font or its collection.
  get ltag(): LtagTable | null; // AAT `ltag` language-tag table.
  getLanguageTag(index: number): string | null;
  get silf(): SilfTable | null; // Graphite rule passes and class maps.
  get gloc(): GlocTable | null; // Graphite glyph-attribute locations.
  get glat(): GlatTable | null; // Graphite glyph attributes.
  get sill(): SillTable | null; // Graphite language-specific feature defaults.
  get graphiteFeatures(): GraphiteFeatTable | null; // Graphite feature definitions.
  get just(): JustTable | null; // just table (Apple AAT Justification)
  get feat(): FeatTable | null; // feat table (Apple AAT Feature Names)
  getAatFeatureDescriptions(): readonly AatFeatureDescription[]; // Resolves AAT feature and setting names, exclusivity, and default selectors.
  get trak(): TrakTable | null; // trak table (Apple AAT Tracking)
  get opbd(): OpbdTable | null; // opbd table (Apple AAT Optical Bounds)
  get bsln(): BslnTable | null; // bsln table (Apple AAT Baseline)
  get lcar(): LcarTable | null; // lcar table (Apple AAT Ligature Caret)
  get acnt(): AcntTable | null; // acnt table (Apple AAT accent attachment).
  get ankr(): AnkrTable | null; // ankr table (Apple AAT anchor-point coordinates).
  get fdsc(): FdscTable | null; // fdsc table (Apple AAT font descriptors).
  get fmtx(): FmtxTable | null; // fmtx table (Apple AAT point-defined font metrics).
  get gcid(): GcidTable | null; // gcid table (Apple AAT glyph-to-CID mapping).
  get prop(): PropTable | null; // prop table (Apple AAT glyph properties).
  get zapf(): ZapfTable | null; // Zapf table (Apple AAT glyph reference information).
  get merg(): MergTable | null; // MERG table (glyph merge classes).
  /** Resolves an acnt accented glyph to control-point coordinates. */
  getAccentAttachment(glyphId: number): {
    primaryGlyphId: number;
    components: readonly {
      secondaryGlyphId: number;
      primaryPoint: {
        x: number;
        y: number;
      };
      secondaryPoint: {
        x: number;
        y: number;
      };
    }[];
  } | null;
  getAatAnchorPoints(glyphId: number): readonly AnkrAnchorPoint[] | null; // Returns the AAT anchor-point coordinates associated with a glyph.
  getAatFontDescriptor(tag: string): number | null; // Returns an fdsc descriptor value by tag.
  /** Resolves all fmtx point references to font-unit coordinates. */
  getAatPointMetrics(): {
    horizontalBefore: {
      x: number;
      y: number;
    };
    horizontalAfter: {
      x: number;
      y: number;
    };
    horizontalCaretHead: {
      x: number;
      y: number;
    };
    horizontalCaretBase: {
      x: number;
      y: number;
    };
    verticalBefore: {
      x: number;
      y: number;
    };
    verticalAfter: {
      x: number;
      y: number;
    };
    verticalCaretHead: {
      x: number;
      y: number;
    };
    verticalCaretBase: {
      x: number;
      y: number;
    };
  } | null;
  getGlyphCid(glyphId: number): number | null; // Returns the CID associated with a glyph by gcid.
  getAatGlyphProperties(glyphId: number): number | null; // Returns the AAT prop property word for a glyph.
  getAatGlyphPropertyInfo(glyphId: number): AatGlyphProperties | null; // Decodes every semantic field in the AAT prop property word.
  getZapfGlyphInfo(glyphId: number): ZapfGlyphInfo | null; // Returns Zapf glyph reference information.
  getMergeAction(leftGlyphId: number, rightGlyphId: number): number | null; // Returns the MERG action for a glyph pair.
  getMergeGroups(glyphIds: ArrayLike<number>, direction?: 'ltr' | 'rtl'): readonly MergGlyphGroup[]; // Resolves MERG sequences that must be composed before antialiasing.
  get ebsc(): EbscTable | null; // EBSC table (Embedded Bitmap Scaling)
  getTracking(trackValue: number, pointSize: number, direction?: 'horizontal' | 'vertical'): number; // Gets the tracking value (Apple AAT trak table)
  getJustificationGrowWeight(glyphId: number, direction?: 'horizontal' | 'vertical'): number; // Gets the AAT just grow weight for a glyph. Positive before/after grow limits make the glyph eligible for justification expansion.
  getOpticalBounds(glyphId: number): OpbdBounds | null; // Gets the optical bounds (Apple AAT opbd table)
  /** TrueType control point coordinate after composite resolution and variation deltas. Used by AAT tables whose values point into glyph outlines. */
  getGlyphControlPoint(glyphId: number, pointIndex: number): {
    x: number;
    y: number;
  };
  /** Resolves an Anchor format-2 contour point in grid-fitted font units. */
  getGposAnchorPoint(glyphId: number, pointIndex: number, ppem: number): {
    x: number;
    y: number;
  } | null;
  /** GDEF attachment points resolved to current-instance outline coordinates. */
  getGdefAttachmentPoints(glyphId: number): readonly {
    pointIndex: number;
    x: number;
    y: number;
  }[];
  getLigatureCaretPositions(glyphId: number, direction?: 'horizontal' | 'vertical', ppem?: number): number[] | null; // Ligature caret positions in font units. OpenType GDEF values take precedence over AAT lcar values. Contour-point values are resolved against the current glyph instance and Device values use the requested ppem.
  getAatBaselineClass(glyphId: number): number | null; // Baseline class for a glyph from the AAT bsln table.
  getAatBaselineCoordinate(glyphId: number): number | null; // Baseline coordinate in font units from the AAT bsln table. Distance formats return the baseline delta directly. Control-point formats resolve the standard glyph's referenced control point y coordinate.
  getAatBaselinePosition(baselineClass: number): number | null; // Position of one of the 32 AAT baseline classes in font units.
  getDeviceAdvanceWidth(glyphId: number, ppem: number): number | null; // Device advance width in pixels at the given ppem (hdmx table).
  isLinearAtPpem(glyphId: number, ppem: number): boolean | null; // Whether the glyph's advance scales linearly at the given ppem (LTSH table linear threshold).
  /** Exact raster vertical bounds at the given ppem (VDMX table). */
  getDeviceVerticalBounds(ppem: number, xRatio?: number, yRatio?: number, characterSet?: 0 | 1): {
    yMax: number;
    yMin: number;
  } | null;
  getGaspBehavior(ppem: number): number | null; // Grid-fitting / anti-aliasing behavior flags at the given ppem (gasp table; GASP_* flag constants).
  getDeviceMetrics(glyphId: number, xPpem: number, yPpem?: number, characterSet?: 0 | 1): FontDeviceMetrics; // Resolves all ppem-dependent metrics and raster policy through one model. Vector layout continues to use hmtx/vmtx; callers opt into these integer metrics only when targeting a concrete raster device.
  getFontMetadata(tag: string): string | null; // A metadata value from the `meta` table by its tag (e.g. 'dlng', 'slng').
  getDesignLanguages(): string[] | null; // Design languages the font was primarily designed for (`meta` 'dlng': a comma-separated list of ScriptLangTags, e.g. 'en-Latn, ja-Jpan').
  getSupportedLanguages(): string[] | null; // Languages the font supports (`meta` 'slng'), same ScriptLangTag list form.
  get variationAxes(): VariationAxis[]; // List of variation axes
  get namedInstances(): NamedInstance[]; // List of named instances
  setNamedInstance(index: number): void; // Selects an fvar named instance by its zero-based record index.
  getNamedInstanceName(index: number): string | null; // Localized subfamily name for an fvar named instance.
  getNamedInstancePostScriptName(index: number): string | null; // PostScript name for an fvar named instance when the record provides one.
  get isVariable(): boolean; // Whether this is a Variable Font
  get variationCoordinates(): Readonly<Record<string, number>> | null; // Active user-space variation coordinates, or null at the default instance.
  getNormalizedVariationCoordinates(): number[] | null; // Current normalized variation coordinates in fvar axis order.
  /** Resolves a glyph and its HVAR-aware advance at a temporary variation instance without changing the font's externally visible variation state. */
  getGlyphAtVariation(glyphId: number, coords: Record<string, number>): {
    glyph: Glyph;
    advanceWidth: number;
    advanceHeight: number;
  };
  getVariationStyleName(): string | null;
  setVariation(coords: Record<string, number>): void;
  getGlyphIdWithVariation(codePoint: number, variationSelector: number): number; // Gets the glyph ID with a variation selector
  shapeText(text: string, options?: ShapeOptions): ShapedGlyph[]; // Text shaping: codepoints → cmap → glyphIds → GSUB substitution → GPOS positioning
  clearGlyphCache(): void; // Clears the glyph cache
}
```

## Referenced contracts

* [AcntTable, AnkrAnchorPoint, AnkrTable, BslnTable, FdscTable, FeatTable, FmtxTable, GcidTable, LcarTable, LtagTable, MergGlyphGroup, MergTable, MetaTable, OpbdBounds, OpbdTable, PcltTable, PropTable, TrakTable, ZapfGlyphInfo, ZapfTable](aat.md)
* [ClipBox, ColorLayer, PaintNode](color.md)
* [DsigTable, FontCollectionData, FontFormat, OpenTypeSignatureVerification, SubsetResult, WebFontContainerData, Woff2WriteOptions, WoffWriteOptions](containers.md)
* [GlatTable, GlocTable, GraphiteFeatTable, SilfTable, SillTable](graphite.md)
* [MathTable](math.md)
* [CmapTable, FontEmbeddingPermissions, FontOpenTypeLayoutFeature, FontOpticalSizeRange, HeadTable, HheaTable, MaxpTable, NameRecord, Os2Table, PostScriptMemoryUsage, PostTable](metadata.md)
* [AatFeatureDescription, AatGlyphProperties, BitmapGlyphRenderData, ColorPaletteColor, ColorPaletteInfo, FontDeviceMetrics, FontLoadOptions, FontMetrics, Glyph, ShapeOptions, ShapedGlyph](metrics.md)
* [BaseTable, GdefTable, JstfTable, NamedInstance, VariationAxis](opentype.md)
* [BitmapGlyphData, EbscTable, TrueTypeHintingState, TrueTypeHintingTransform, TrueTypeRasterBitmap](raster.md)
* [JustTable](state.md)
