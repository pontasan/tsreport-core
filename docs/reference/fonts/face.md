---
type: reference
title: "Font methods and properties"
description: "Open with Font.load."
package_version: "1.0.3"
---

# Font methods and properties

Open with Font.load. Choose the face and variation before measuring. Use getGlyphId for a code point and shapeText for context-dependent glyph selection. Font has a private constructor.

[Usage guide](../../advanced/font-files.md) · [Import rules](../lookup.md)

## Find a method

* Open or convert a face with `load`, `getCollectionFont`, `toWoff` or `toWoff2`.
* For text use `getGlyphId`, `shapeText`, `getGlyphBoundingBox` and `getAdvanceWidth`.
* For device output use `getHintedGlyph`, `rasterizeTrueTypeGlyph` or `getBitmapGlyphRender`.
* Inspect `variationAxes` before `setVariation`. Use `getPaintTree` for color layers and `getOpenTypeLayoutFeatures` for substitutions and positioning.
* Use `subsetWithMapping` for remapped glyph IDs and `subsetPreservingTables` to retain original IDs.

## Runtime exports

### Font

```text
// Public font API Supports TTF, OTF, TTC, OTC, WOFF, WOFF2, and EOT Provides fast access via a glyph cache
class Font {
  /** Loads a font from an ArrayBuffer Supports all formats: TTF, OTF, TTC, OTC, WOFF, WOFF2, EOT */
  static load(buffer: ArrayBuffer, options?: FontLoadOptions): Font;
  /** Validates normative OpenType 1.9.1 constraints that span decoded tables. */
  validateOpenTypeConformance(): void;
  /** Font format */
  get format(): FontFormat;
  /** WOFF/WOFF2 container metadata and private data. */
  get webFontContainer(): WebFontContainerData | null;
  /** Collection metadata for TTC/OTC resources. */
  get collection(): FontCollectionData | null;
  /** Loads another face from the same TTC/OTC resource. */
  getCollectionFont(fontIndex: number): Font;
  /** Packages this font resource as WOFF 1.0. */
  toWoff(options?: WoffWriteOptions): ArrayBuffer;
  /** Packages this font resource as WOFF2 using null table transforms. */
  toWoff2(options?: Woff2WriteOptions): ArrayBuffer;
  /** Whether this is a CFF-based font */
  get isCff(): boolean;
  /** Whether the font carries scalable glyph outlines (glyf / CFF / CFF2), as opposed to being bitmap-only. Used to prefer outlines over monochrome embedded bitmaps (EBDT) for resolution-independent output. */
  get hasScalableOutlines(): boolean;
  /** Whether this font contains COLR glyph paint data. */
  get hasColrGlyphs(): boolean;
  /** Whether this font contains OpenType SVG glyph documents. */
  get hasSvgGlyphs(): boolean;
  /** Whether this font contains an embedded bitmap glyph format. */
  get hasEmbeddedBitmapGlyphs(): boolean;
  /** Whether this is a CFF2 variable-outline font. */
  get isCff2(): boolean;
  /** Complete OpenType head fields for revision, bounds, scaler policy, and loca selection. */
  get fontHeader(): HeadTable;
  /** Complete OpenType hhea fields that define horizontal layout and caret geometry. */
  get horizontalHeader(): HheaTable;
  /** Complete maxp memory profile used by outline composition and TrueType hinting. */
  get maximumProfile(): MaxpTable;
  /** Font name (family name) */
  get familyName(): string;
  /** Font subfamily name */
  get subfamilyName(): string;
  /** Full name */
  get fullName(): string;
  /** PostScript name */
  get postScriptName(): string;
  /** Resolves any standard or custom name ID using the name table's language precedence. */
  getName(nameId: number, language?: number | string): string | undefined;
  /** Complete decoded name records, including exact bytes for uninterpreted custom data. */
  get nameRecords(): readonly NameRecord[];
  /** Glyph name from the OpenType post table or the CFF charset. */
  getGlyphName(glyphId: number): string | null;
  /** PostScript virtual-memory estimates declared by the OpenType post table. */
  get postScriptMemoryUsage(): PostScriptMemoryUsage;
  /** Complete post table metadata, including format-specific glyph names or character codes. */
  get postMetadata(): PostTable;
  /** Complete OS/2 classification and metric data. */
  get os2Metadata(): Os2Table;
  /** Embedding and subsetting permissions encoded by OS/2.fsType. */
  get embeddingPermissions(): FontEmbeddingPermissions;
  /** Version-5 optical-style range in points; null means no optical-style range. */
  get opticalSizeRange(): FontOpticalSizeRange | null;
  /** Complete GSUB/GPOS FeatureList metadata at the current variation instance, including registered size, stylistic-set and character-variant parameters. */
  getOpenTypeLayoutFeatures(table?: 'GSUB' | 'GPOS'): readonly FontOpenTypeLayoutFeature[];
  supportsUnicodeRange(bit: number): boolean;
  supportsCodePageRange(bit: number): boolean;
  /** Font metrics */
  get metrics(): FontMetrics;
  /** Direct access to the cmap table */
  get cmap(): CmapTable;
  /** Whether the font carries a 'cmap' table (embedded PDF subsets often omit it). */
  get hasCmap(): boolean;
  /** Design units from head, independent of optional tables in PDF subsets. */
  get unitsPerEm(): number;
  /** Number of glyphs */
  get numGlyphs(): number;
  /** Gets the glyphId for a Unicode codepoint */
  getGlyphId(codePoint: number): number;
  /** Gets Glyph data for a glyphId (cached) */
  getGlyph(glyphId: number): Glyph;
  getGlyphBoundingBox(glyphId: number): {
      xMin: number;
      yMin: number;
      xMax: number;
      yMax: number;
  };
  getHintedGlyph(glyphId: number, ppem: number, horizontalPpem?: number): Glyph;
  /** Exact TrueType grid-fitted point and scan-control state in F26Dot6 device pixels. */
  getTrueTypeHintingState(glyphId: number, ppem: number, transform?: TrueTypeHintingTransform): TrueTypeHintingState | null;
  /** Monochrome TrueType scan conversion with the glyph's SCANCTRL/SCANTYPE state. */
  rasterizeTrueTypeGlyph(glyphId: number, ppem: number, transform?: TrueTypeHintingTransform): TrueTypeRasterBitmap | null;
  /** Gets Glyph data for a Unicode codepoint */
  getGlyphByCodePoint(codePoint: number): Glyph;
  /** Gets the array of glyphIds for all codepoints in a string */
  getGlyphIds(text: string): number[];
  /** Gets the advanceWidth (font units) for a glyphId */
  getAdvanceWidth(glyphId: number): number;
  /** Horizontal left side bearing with HVAR or gvar variation applied. */
  getLeftSideBearing(glyphId: number): number;
  /** Horizontal right side bearing with HVAR or gvar variation applied. */
  getRightSideBearing(glyphId: number): number;
  /** Gets the kerning value between two glyphs (font units) Prefers GPOS, then AAT kerx, then the legacy kern table. */
  getKerning(leftGlyphId: number, rightGlyphId: number): number;
  /** Generates a subset font containing only the glyphs used by the given text */
  subset(text: string, extraGlyphIds?: Iterable<number>): ArrayBuffer;
  /** Generates a subset font containing only the glyphs used by the given text (with GID mapping) */
  subsetWithMapping(text: string, extraGlyphIds?: Iterable<number>): SubsetResult;
  subsetPreservingTables(text: string, extraGlyphIds?: Iterable<number>): SubsetResult;
  /** Subsets every face in this TTC/OTC resource and rebuilds the collection. Each entry supplies the text used by the face at the same collection index. */
  subsetCollection(textByFont: readonly string[]): ArrayBuffer;
  /** Generates a subset font containing only the given glyph IDs (with GID mapping) */
  subsetByGlyphIds(glyphIds: Set<number>, codePointToGlyphId?: Map<number, number>): SubsetResult;
  /** Gets the vertical advance height (font units) Returns unitsPerEm if the vmtx table is absent */
  getAdvanceHeight(glyphId: number): number;
  /** Vertical top side bearing with VVAR variation applied. */
  getTopSideBearing(glyphId: number): number;
  /** Vertical bottom side bearing with VVAR variation applied. */
  getBottomSideBearing(glyphId: number): number;
  /** Gets the Vertical Origin Y of a glyph (font units) Priority: VORG → vmtx top side bearing (originY = yMax + tsb) → ascender */
  getVerticalOrigin(glyphId: number): number;
  /** Gets a bitmap glyph (checks sbix → CBDT → EBDT in order) */
  getBitmapGlyph(glyphId: number, ppemY: number, ppemX?: number, ppi?: number): BitmapGlyphData | null;
  /** Gets a bitmap glyph with all information required for rendering (strike ppem, image format, normalized pixel metrics). Checks sbix → CBDT → EBDT in specification priority order. */
  getBitmapGlyphRender(glyphId: number, ppemY: number, ppemX?: number, options?: {
      vertical?: boolean;
      ppi?: number;
  }): BitmapGlyphRenderData | null;
  /** Gets the color font layers Returns null if the COLR table is absent */
  getColorLayers(glyphId: number): ColorLayer[] | null;
  /** Gets the COLR v1 paint tree Variable font: current normalized coordinates apply COLR ItemVariationStore deltas */
  getPaintTree(glyphId: number): PaintNode | null;
  /** Gets the COLR v1 clip box Variable font: current normalized coordinates apply COLR ItemVariationStore deltas */
  getClipBox(glyphId: number): ClipBox | null;
  getSvgGlyphDocument(glyphId: number): string | null;
  /** Gets the number of color palettes */
  get numColorPalettes(): number;
  /** Currently selected CPAL palette index. */
  get colorPaletteIndex(): number;
  /** Returns CPAL v1 palette types and localized labels. */
  getColorPalettes(): readonly ColorPaletteInfo[];
  /** Selects a palette explicitly or by its CPAL v1 background suitability. */
  setColorPalette(selection: number | 'light' | 'dark'): void;
  /** Applies application colors to selected CPAL entry indexes. */
  setColorPaletteOverrides(overrides: ReadonlyMap<number, ColorPaletteColor> | null): void;
  /** Gets a color from a color palette */
  getColorFromPalette(paletteIndex: number, colorIndex: number): {
      r: number;
      g: number;
      b: number;
      a: number;
  } | null;
  /** Resolves an entry through the selected palette and application overrides. */
  getColorFromSelectedPalette(colorIndex: number): ColorPaletteColor | null;
  /** MATH table (math typesetting) */
  get math(): MathTable | null;
  /** BASE table (baseline adjustment) */
  get base(): BaseTable | null;
  /** JSTF table (justification) */
  get jstf(): JstfTable | null;
  /** GDEF table (glyph classes, attachment points, and ligature carets). */
  get gdef(): GdefTable | null;
  /** OpenType `meta` table. */
  get meta(): MetaTable | null;
  /** PCL 5 printer compatibility metrics and classification data. */
  get pclt(): PcltTable | null;
  /** OpenType digital-signature table attached to this standalone font. */
  get dsig(): DsigTable | null;
  /** Verifies every DSIG signature attached to this font or its collection. */
  verifySignatures(): OpenTypeSignatureVerification[];
  /** AAT `ltag` language-tag table. */
  get ltag(): LtagTable | null;
  getLanguageTag(index: number): string | null;
  /** Graphite rule passes and class maps. */
  get silf(): SilfTable | null;
  /** Graphite glyph-attribute locations. */
  get gloc(): GlocTable | null;
  /** Graphite glyph attributes. */
  get glat(): GlatTable | null;
  /** Graphite language-specific feature defaults. */
  get sill(): SillTable | null;
  /** Graphite feature definitions. */
  get graphiteFeatures(): GraphiteFeatTable | null;
  /** just table (Apple AAT Justification) */
  get just(): JustTable | null;
  /** feat table (Apple AAT Feature Names) */
  get feat(): FeatTable | null;
  /** Resolves AAT feature and setting names, exclusivity, and default selectors. */
  getAatFeatureDescriptions(): readonly AatFeatureDescription[];
  /** trak table (Apple AAT Tracking) */
  get trak(): TrakTable | null;
  /** opbd table (Apple AAT Optical Bounds) */
  get opbd(): OpbdTable | null;
  /** bsln table (Apple AAT Baseline) */
  get bsln(): BslnTable | null;
  /** lcar table (Apple AAT Ligature Caret) */
  get lcar(): LcarTable | null;
  /** acnt table (Apple AAT accent attachment). */
  get acnt(): AcntTable | null;
  /** ankr table (Apple AAT anchor-point coordinates). */
  get ankr(): AnkrTable | null;
  /** fdsc table (Apple AAT font descriptors). */
  get fdsc(): FdscTable | null;
  /** fmtx table (Apple AAT point-defined font metrics). */
  get fmtx(): FmtxTable | null;
  /** gcid table (Apple AAT glyph-to-CID mapping). */
  get gcid(): GcidTable | null;
  /** prop table (Apple AAT glyph properties). */
  get prop(): PropTable | null;
  /** Zapf table (Apple AAT glyph reference information). */
  get zapf(): ZapfTable | null;
  /** MERG table (glyph merge classes). */
  get merg(): MergTable | null;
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
  /** Returns the AAT anchor-point coordinates associated with a glyph. */
  getAatAnchorPoints(glyphId: number): readonly AnkrAnchorPoint[] | null;
  /** Returns an fdsc descriptor value by tag. */
  getAatFontDescriptor(tag: string): number | null;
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
  /** Returns the CID associated with a glyph by gcid. */
  getGlyphCid(glyphId: number): number | null;
  /** Returns the AAT prop property word for a glyph. */
  getAatGlyphProperties(glyphId: number): number | null;
  /** Decodes every semantic field in the AAT prop property word. */
  getAatGlyphPropertyInfo(glyphId: number): AatGlyphProperties | null;
  /** Returns Zapf glyph reference information. */
  getZapfGlyphInfo(glyphId: number): ZapfGlyphInfo | null;
  /** Returns the MERG action for a glyph pair. */
  getMergeAction(leftGlyphId: number, rightGlyphId: number): number | null;
  /** Resolves MERG sequences that must be composed before antialiasing. */
  getMergeGroups(glyphIds: ArrayLike<number>, direction?: 'ltr' | 'rtl'): readonly MergGlyphGroup[];
  /** EBSC table (Embedded Bitmap Scaling) */
  get ebsc(): EbscTable | null;
  /** Gets the tracking value (Apple AAT trak table) */
  getTracking(trackValue: number, pointSize: number, direction?: 'horizontal' | 'vertical'): number;
  /** Gets the AAT just grow weight for a glyph. Positive before/after grow limits make the glyph eligible for justification expansion. */
  getJustificationGrowWeight(glyphId: number, direction?: 'horizontal' | 'vertical'): number;
  /** Gets the optical bounds (Apple AAT opbd table) */
  getOpticalBounds(glyphId: number): OpbdBounds | null;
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
  /** Ligature caret positions in font units. OpenType GDEF values take precedence over AAT lcar values. Contour-point values are resolved against the current glyph instance and Device values use the requested ppem. */
  getLigatureCaretPositions(glyphId: number, direction?: 'horizontal' | 'vertical', ppem?: number): number[] | null;
  /** Baseline class for a glyph from the AAT bsln table. */
  getAatBaselineClass(glyphId: number): number | null;
  /** Baseline coordinate in font units from the AAT bsln table. Distance formats return the baseline delta directly. Control-point formats resolve the standard glyph's referenced control point y coordinate. */
  getAatBaselineCoordinate(glyphId: number): number | null;
  /** Position of one of the 32 AAT baseline classes in font units. */
  getAatBaselinePosition(baselineClass: number): number | null;
  /** Device advance width in pixels at the given ppem (hdmx table). */
  getDeviceAdvanceWidth(glyphId: number, ppem: number): number | null;
  /** Whether the glyph's advance scales linearly at the given ppem (LTSH table linear threshold). */
  isLinearAtPpem(glyphId: number, ppem: number): boolean | null;
  /** Exact raster vertical bounds at the given ppem (VDMX table). */
  getDeviceVerticalBounds(ppem: number, xRatio?: number, yRatio?: number, characterSet?: 0 | 1): {
      yMax: number;
      yMin: number;
  } | null;
  /** Grid-fitting / anti-aliasing behavior flags at the given ppem (gasp table; GASP_* flag constants). */
  getGaspBehavior(ppem: number): number | null;
  /** Resolves all ppem-dependent metrics and raster policy through one model. Vector layout continues to use hmtx/vmtx; callers opt into these integer metrics only when targeting a concrete raster device. */
  getDeviceMetrics(glyphId: number, xPpem: number, yPpem?: number, characterSet?: 0 | 1): FontDeviceMetrics;
  /** A metadata value from the `meta` table by its tag (e.g. 'dlng', 'slng'). */
  getFontMetadata(tag: string): string | null;
  /** Design languages the font was primarily designed for (`meta` 'dlng': a comma-separated list of ScriptLangTags, e.g. 'en-Latn, ja-Jpan'). */
  getDesignLanguages(): string[] | null;
  /** Languages the font supports (`meta` 'slng'), same ScriptLangTag list form. */
  getSupportedLanguages(): string[] | null;
  /** List of variation axes */
  get variationAxes(): VariationAxis[];
  /** List of named instances */
  get namedInstances(): NamedInstance[];
  /** Selects an fvar named instance by its zero-based record index. */
  setNamedInstance(index: number): void;
  /** Localized subfamily name for an fvar named instance. */
  getNamedInstanceName(index: number): string | null;
  /** PostScript name for an fvar named instance when the record provides one. */
  getNamedInstancePostScriptName(index: number): string | null;
  /** Whether this is a Variable Font */
  get isVariable(): boolean;
  /** Active user-space variation coordinates, or null at the default instance. */
  get variationCoordinates(): Readonly<Record<string, number>> | null;
  /** Current normalized variation coordinates in fvar axis order. */
  getNormalizedVariationCoordinates(): number[] | null;
  /** Resolves a glyph and its HVAR-aware advance at a temporary variation instance without changing the font's externally visible variation state. */
  getGlyphAtVariation(glyphId: number, coords: Record<string, number>): {
      glyph: Glyph;
      advanceWidth: number;
      advanceHeight: number;
  };
  getVariationStyleName(): string | null;
  setVariation(coords: Record<string, number>): void;
  /** Gets the glyph ID with a variation selector */
  getGlyphIdWithVariation(codePoint: number, variationSelector: number): number;
  /** Text shaping: codepoints → cmap → glyphIds → GSUB substitution → GPOS positioning */
  shapeText(text: string, options?: ShapeOptions): ShapedGlyph[];
  /** Clears the glyph cache */
  clearGlyphCache(): void;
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
