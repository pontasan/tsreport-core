---
type: reference
title: "OpenType features, positioning and axes"
description: "OpenType features, variation axes, positioning, carets and baselines."
package_version: "1.0.4"
---

# OpenType features, positioning and axes

Read font.getOpenTypeLayoutFeatures() and variationAxes before selecting settings. Match script and language tags across shaping and measurement. Use shaped glyph IDs for positioning queries.

[`tsreport-core`](../lookup.md) · [Measure, shape and subset text](../../fonts/measurement.md)

## Type-only exports

### OpenTypeFeatureSetting

```text
// One OpenType feature value applied to a source-cluster range.
interface OpenTypeFeatureSetting {
  readonly tag: string; // Four-character OpenType feature tag.
  readonly value: number; // Zero disables the feature; GSUB type 3 uses a one-based alternate index.
  readonly start?: number; // Inclusive source code-point cluster index.
  readonly end?: number; // Exclusive source code-point cluster index.
}
```

### OpenTypeFeatureParams

```text
type OpenTypeFeatureParams = DesignSizeFeatureParams | StylisticSetFeatureParams | CharacterVariantFeatureParams;
```

### OpenTypeLayoutFeatureRecord

```text
// One FeatureList record after FeatureVariations selection.
interface OpenTypeLayoutFeatureRecord {
  featureIndex: number;
  tag: string;
  lookupIndices: number[];
  params: OpenTypeFeatureParams | null;
}
```

### DesignSizeFeatureParams

```text
// Parameters of the registered optical-size feature. Values are in decipoints.
interface DesignSizeFeatureParams {
  kind: 'size';
  designSize: number;
  subfamilyId: number;
  subfamilyNameId: number;
  rangeStart: number;
  rangeEnd: number;
}
```

### StylisticSetFeatureParams

```text
// Parameters of a registered stylistic-set feature (ss01 through ss20).
interface StylisticSetFeatureParams {
  kind: 'stylistic-set';
  version: 0;
  uiNameId: number;
}
```

### CharacterVariantFeatureParams

```text
// Parameters of a registered character-variant feature (cv01 through cv99).
interface CharacterVariantFeatureParams {
  kind: 'character-variant';
  format: 0;
  uiLabelNameId: number;
  tooltipNameId: number;
  sampleTextNameId: number;
  namedParameterCount: number;
  firstParameterUiLabelNameId: number;
  characters: number[];
}
```

### VariationAxis

```text
// fvar table: Font Variations Defines variation axes and named instances
interface VariationAxis {
  readonly tag: string;
  readonly minValue: number;
  readonly defaultValue: number;
  readonly maxValue: number;
  readonly flags: number;
  readonly axisNameId: number;
}
```

### NamedInstance

```text
interface NamedInstance {
  readonly subfamilyNameId: number;
  readonly flags: number;
  readonly coordinates: Map<string, number>;
  readonly postScriptNameId?: number;
}
```

### BaseTable

```text
// BASE table: baseline adjustment Baseline alignment across different scripts
interface BaseTable {
  readonly subsetData: BaseSubsetData; // Format-2 reference glyphs and source offsets used for compact rebuilding.
  getBaselines(script: string, lang?: string, direction?: 'horizontal' | 'vertical', coords?: number[], context?: BaseResolutionContext): readonly BaselineValue[]; // Returns the baseline values for the given script
  getDefaultBaseline(script: string, lang?: string, direction?: 'horizontal' | 'vertical', coords?: number[], context?: BaseResolutionContext): BaselineValue | null; // Returns the default baseline value for the given script
  getMinMax(script: string, lang?: string, direction?: 'horizontal' | 'vertical', coords?: number[], context?: BaseResolutionContext): MinMaxValue | null; // Returns the MinMax values for the given script
  getFeatureMinMax(script: string, featureTag: string, lang?: string, direction?: 'horizontal' | 'vertical', coords?: number[], context?: BaseResolutionContext): MinMaxValue | null; // Returns feature-specific MinMax values from FeatMinMaxRecords.
}
```

### BaselineValue

```text
// Baseline value
interface BaselineValue {
  readonly tag: string; // Baseline tag
  readonly coordinate: number; // Coordinate value
}
```

### MinMaxValue

```text
// MinMax record
interface MinMaxValue {
  readonly min: number;
  readonly max: number;
}
```

### JstfTable

```text
// JSTF table: Justification
interface JstfTable {
  readonly subsetData: JstfSubsetData; // Parsed scripts and glyph closure used for compact rebuilding.
  getPriorities(script: string, lang?: string): readonly JstfPriority[]; // Get the list of justification priorities for the given script and language
  getExtenderGlyphs(script: string): readonly number[]; // Get the list of extender glyphs for the given script
}
```

### JstfPriority

```text
// JSTF Priority: justification priority
interface JstfPriority {
  readonly gsubShrinkageEnableLookups: readonly number[]; // GSUB shrinkage enable lookup indices
  readonly gsubShrinkageDisableLookups: readonly number[]; // GSUB shrinkage disable lookup indices
  readonly gposShrinkageEnableLookups: readonly number[]; // GPOS shrinkage enable lookup indices
  readonly gposShrinkageDisableLookups: readonly number[]; // GPOS shrinkage disable lookup indices
  readonly gsubExtensionEnableLookups: readonly number[]; // GSUB extension enable lookup indices
  readonly gsubExtensionDisableLookups: readonly number[]; // GSUB extension disable lookup indices
  readonly gposExtensionEnableLookups: readonly number[]; // GPOS extension enable lookup indices
  readonly gposExtensionDisableLookups: readonly number[]; // GPOS extension disable lookup indices
  readonly shrinkageJstfMax: JstfMaxTable | null; // Executable maximum shrinkage positioning lookups.
  readonly extensionJstfMax: JstfMaxTable | null; // Executable maximum extension positioning lookups.
  readonly shrinkageJstfMaxOffset: number; // Absolute source offset of the shrinkage JstfMax table.
  readonly extensionJstfMaxOffset: number; // Absolute source offset of the extension JstfMax table.
}
```

## Referenced definitions (no direct import)

### GdefTable (local to Font)

```text
interface GdefTable {
  getGlyphClass(glyphId: number): number; // Returns the glyph classification (0=unclassified, 1=Base, 2=Ligature, 3=Mark, 4=Component)
  getMarkAttachClass(glyphId: number): number; // Returns the MarkAttachmentClass (0=unclassified)
  isMarkInSet(glyphId: number, setIndex: number): boolean; // MarkGlyphSets: whether the glyph is in the given set
  readonly markGlyphSetCount: number; // Number of MarkGlyphSets, preserving lookup filtering-set indices.
  getAttachmentPointIndices(glyphId: number): readonly number[]; // Contour point indices used by GPOS attachments for a glyph.
  getLigatureCaretValues(glyphId: number, ppem?: number, coords?: number[]): readonly GdefCaretValue[] | null; // Resolved ligature caret values; format 2 retains its contour point index.
  getVarDelta(outerIndex: number, innerIndex: number, coords: number[]): number; // Item Variation Store delta for a VariationIndex device table (v1.3). Returns 0 when the store is absent.
  getLigatureCaretRecords(glyphId: number): readonly ParsedGdefCaretValue[] | null; // Parsed caret records used when rebuilding a compact GDEF table.
  readonly itemVariationStore: ItemVariationStore | null; // Parsed ItemVariationStore used when rebuilding a compact GDEF table.
  readonly majorVersion: number; // GDEF version
  readonly minorVersion: number;
}
```

### ParsedDevice (local to MathValueRecord)

```text
// A Device or VariationIndex table parsed eagerly so it can be resolved at application time without the source reader.
interface ParsedDevice {
  isVariation: boolean; // true = VariationIndex (deltaFormat 0x8000), false = ppem-based Device
  first: number; // VariationIndex: outer index / Device: startSize
  second: number; // VariationIndex: inner index / Device: endSize
  deltaFormat: number; // Device only: 1=2-bit, 2=4-bit, 3=8-bit signed deltas
  words: Uint16Array | null; // Device only: packed delta words
}
```

### BaseSubsetData (local to BaseTable)

```text
interface BaseSubsetData {
  readonly referencedGlyphIds: ReadonlySet<number>;
  readonly explicitGlyphOffsets: readonly number[];
  readonly variationCoordOffsets: readonly number[];
  readonly itemVariationStore: ItemVariationStore | null;
}
```

### BaseResolutionContext (local to BaseTable)

```text
interface BaseResolutionContext {
  readonly ppem?: number;
  readonly unitsPerEm: number;
  readonly controlPointResolver?: {
    getGlyphControlPoint(glyphId: number, pointIndex: number): {
      x: number;
      y: number;
    };
  };
}
```

### JstfSubsetData (local to JstfTable)

```text
interface JstfSubsetData {
  readonly majorVersion: number;
  readonly minorVersion: number;
  readonly scripts: ReadonlyMap<string, JstfSubsetScript>;
  readonly referencedGlyphIds: ReadonlySet<number>;
}
```

### JstfMaxTable (local to JstfPriority)

```text
// Executable GPOS lookups embedded in a JSTF JstfMax table.
interface JstfMaxTable {
  getPositionAdjustments(glyphIds: number[], gdef?: GdefTable | null, direction?: GposDirection, advanceWidths?: number[] | null, normalizedCoords?: number[] | null, ppem?: number, anchorPointResolver?: GposAnchorPointResolver | null): PositionAdjustment[];
}
```

### GdefCaretValue (local to GdefTable)

```text
interface GdefCaretValue {
  readonly format: 1 | 2 | 3;
  readonly coordinate: number;
  readonly pointIndex: number | null;
  readonly deviceDelta: number;
}
```

### ParsedGdefCaretValue (local to GdefTable)

```text
interface ParsedGdefCaretValue {
  readonly format: 1 | 2 | 3;
  readonly coordinate: number;
  readonly pointIndex: number | null;
  readonly device: ParsedDevice | null;
}
```

### ItemVariationStore (local to GdefTable)

```text
interface ItemVariationStore {
  axisCount?: number;
  regions: VariationRegion[];
  data: ItemVariationData[];
}
```

### JstfSubsetScript (local to JstfSubsetData)

```text
interface JstfSubsetScript {
  readonly extenderGlyphs: readonly number[];
  readonly defaultPriorities: readonly JstfPriority[];
  readonly langSystems: ReadonlyMap<string, readonly JstfPriority[]>;
}
```

### GposDirection (local to JstfMaxTable)

```text
// Text direction for positioning (logical order processing)
type GposDirection = 'ltr' | 'rtl' | 'ttb';
```

### GposAnchorPointResolver (local to JstfMaxTable)

```text
// Resolves a grid-fitted TrueType contour point for Anchor format 2.
interface GposAnchorPointResolver {
  getGposAnchorPoint(glyphId: number, pointIndex: number, ppem: number): {
    x: number;
    y: number;
  } | null;
}
```

### PositionAdjustment (local to JstfMaxTable)

```text
// GPOS table: OpenType glyph positioning Supports all Lookup Types (1-9), lookupFlag glyph filtering via GDEF and every context/chain-context subtable format (1, 2 and 3). Per-glyph position adjustment
interface PositionAdjustment {
  xPlacement: number;
  yPlacement: number;
  xAdvance: number;
  yAdvance: number;
}
```

### VariationRegion (local to ItemVariationStore)

```text
// Variation Common: shared IVS (ItemVariationStore) parsing code Used by hvar, mvar, and avar v2
interface VariationRegion {
  axes: {
    startCoord: number;
    peakCoord: number;
    endCoord: number;
  }[];
}
```

### ItemVariationData (local to ItemVariationStore)

```text
interface ItemVariationData {
  regionIndices: number[];
  deltaSets: number[][];
}
```
