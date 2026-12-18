---
type: reference
title: "OpenType features, positioning and axes"
description: "Inspect advertised features and axis ranges on the selected face."
package_version: "1.0.1"
---

# OpenType features, positioning and axes

Inspect advertised features and axis ranges on the selected face. Keep script and language tags consistent between shaping and line measurement. Query positioning, carets and baseline tables using shaped glyph IDs.

[Usage guide](../../fonts/measurement.md) · [Import rules](../lookup.md)

## Type-only exports

### OpenTypeFeatureSetting

```text
// One OpenType feature value applied to a source-cluster range.
interface OpenTypeFeatureSetting {
  /** Four-character OpenType feature tag. */
  readonly tag: string;
  /** Zero disables the feature; GSUB type 3 uses a one-based alternate index. */
  readonly value: number;
  /** Inclusive source code-point cluster index. */
  readonly start?: number;
  /** Exclusive source code-point cluster index. */
  readonly end?: number;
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
  /** Format-2 reference glyphs and source offsets used for compact rebuilding. */
  readonly subsetData: BaseSubsetData;
  /** Returns the baseline values for the given script */
  getBaselines(script: string, lang?: string, direction?: 'horizontal' | 'vertical', coords?: number[], context?: BaseResolutionContext): readonly BaselineValue[];
  /** Returns the default baseline value for the given script */
  getDefaultBaseline(script: string, lang?: string, direction?: 'horizontal' | 'vertical', coords?: number[], context?: BaseResolutionContext): BaselineValue | null;
  /** Returns the MinMax values for the given script */
  getMinMax(script: string, lang?: string, direction?: 'horizontal' | 'vertical', coords?: number[], context?: BaseResolutionContext): MinMaxValue | null;
  /** Returns feature-specific MinMax values from FeatMinMaxRecords. */
  getFeatureMinMax(script: string, featureTag: string, lang?: string, direction?: 'horizontal' | 'vertical', coords?: number[], context?: BaseResolutionContext): MinMaxValue | null;
}
```

### BaselineValue

```text
// Baseline value
interface BaselineValue {
  /** Baseline tag */
  readonly tag: string;
  /** Coordinate value */
  readonly coordinate: number;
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
  /** Parsed scripts and glyph closure used for compact rebuilding. */
  readonly subsetData: JstfSubsetData;
  /** Get the list of justification priorities for the given script and language */
  getPriorities(script: string, lang?: string): readonly JstfPriority[];
  /** Get the list of extender glyphs for the given script */
  getExtenderGlyphs(script: string): readonly number[];
}
```

### JstfPriority

```text
// JSTF Priority: justification priority
interface JstfPriority {
  /** GSUB shrinkage enable lookup indices */
  readonly gsubShrinkageEnableLookups: readonly number[];
  /** GSUB shrinkage disable lookup indices */
  readonly gsubShrinkageDisableLookups: readonly number[];
  /** GPOS shrinkage enable lookup indices */
  readonly gposShrinkageEnableLookups: readonly number[];
  /** GPOS shrinkage disable lookup indices */
  readonly gposShrinkageDisableLookups: readonly number[];
  /** GSUB extension enable lookup indices */
  readonly gsubExtensionEnableLookups: readonly number[];
  /** GSUB extension disable lookup indices */
  readonly gsubExtensionDisableLookups: readonly number[];
  /** GPOS extension enable lookup indices */
  readonly gposExtensionEnableLookups: readonly number[];
  /** GPOS extension disable lookup indices */
  readonly gposExtensionDisableLookups: readonly number[];
  /** Executable maximum shrinkage positioning lookups. */
  readonly shrinkageJstfMax: JstfMaxTable | null;
  /** Executable maximum extension positioning lookups. */
  readonly extensionJstfMax: JstfMaxTable | null;
  /** Absolute source offset of the shrinkage JstfMax table. */
  readonly shrinkageJstfMaxOffset: number;
  /** Absolute source offset of the extension JstfMax table. */
  readonly extensionJstfMaxOffset: number;
}
```

## Referenced definitions (no direct import)

### GdefTable

```text
interface GdefTable {
  /** Returns the glyph classification (0=unclassified, 1=Base, 2=Ligature, 3=Mark, 4=Component) */
  getGlyphClass(glyphId: number): number;
  /** Returns the MarkAttachmentClass (0=unclassified) */
  getMarkAttachClass(glyphId: number): number;
  /** MarkGlyphSets: whether the glyph is in the given set */
  isMarkInSet(glyphId: number, setIndex: number): boolean;
  /** Number of MarkGlyphSets, preserving lookup filtering-set indices. */
  readonly markGlyphSetCount: number;
  /** Contour point indices used by GPOS attachments for a glyph. */
  getAttachmentPointIndices(glyphId: number): readonly number[];
  /** Resolved ligature caret values; format 2 retains its contour point index. */
  getLigatureCaretValues(glyphId: number, ppem?: number, coords?: number[]): readonly GdefCaretValue[] | null;
  /** Item Variation Store delta for a VariationIndex device table (v1.3). Returns 0 when the store is absent. */
  getVarDelta(outerIndex: number, innerIndex: number, coords: number[]): number;
  /** Parsed caret records used when rebuilding a compact GDEF table. */
  getLigatureCaretRecords(glyphId: number): readonly ParsedGdefCaretValue[] | null;
  /** Parsed ItemVariationStore used when rebuilding a compact GDEF table. */
  readonly itemVariationStore: ItemVariationStore | null;
  /** GDEF version */
  readonly majorVersion: number;
  readonly minorVersion: number;
}
```

### ParsedDevice

```text
// A Device or VariationIndex table parsed eagerly so it can be resolved at application time without the source reader.
interface ParsedDevice {
  /** true = VariationIndex (deltaFormat 0x8000), false = ppem-based Device */
  isVariation: boolean;
  /** VariationIndex: outer index / Device: startSize */
  first: number;
  /** VariationIndex: inner index / Device: endSize */
  second: number;
  /** Device only: 1=2-bit, 2=4-bit, 3=8-bit signed deltas */
  deltaFormat: number;
  /** Device only: packed delta words */
  words: Uint16Array | null;
}
```

### BaseSubsetData

```text
interface BaseSubsetData {
  readonly referencedGlyphIds: ReadonlySet<number>;
  readonly explicitGlyphOffsets: readonly number[];
  readonly variationCoordOffsets: readonly number[];
  readonly itemVariationStore: ItemVariationStore | null;
}
```

### BaseResolutionContext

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

### JstfSubsetData

```text
interface JstfSubsetData {
  readonly majorVersion: number;
  readonly minorVersion: number;
  readonly scripts: ReadonlyMap<string, JstfSubsetScript>;
  readonly referencedGlyphIds: ReadonlySet<number>;
}
```

### JstfMaxTable

```text
// Executable GPOS lookups embedded in a JSTF JstfMax table.
interface JstfMaxTable {
  getPositionAdjustments(glyphIds: number[], gdef?: GdefTable | null, direction?: GposDirection, advanceWidths?: number[] | null, normalizedCoords?: number[] | null, ppem?: number, anchorPointResolver?: GposAnchorPointResolver | null): PositionAdjustment[];
}
```

### GdefCaretValue

```text
interface GdefCaretValue {
  readonly format: 1 | 2 | 3;
  readonly coordinate: number;
  readonly pointIndex: number | null;
  readonly deviceDelta: number;
}
```

### ParsedGdefCaretValue

```text
interface ParsedGdefCaretValue {
  readonly format: 1 | 2 | 3;
  readonly coordinate: number;
  readonly pointIndex: number | null;
  readonly device: ParsedDevice | null;
}
```

### ItemVariationStore

```text
interface ItemVariationStore {
  axisCount?: number;
  regions: VariationRegion[];
  data: ItemVariationData[];
}
```

### JstfSubsetScript

```text
interface JstfSubsetScript {
  readonly extenderGlyphs: readonly number[];
  readonly defaultPriorities: readonly JstfPriority[];
  readonly langSystems: ReadonlyMap<string, readonly JstfPriority[]>;
}
```

### GposDirection

```text
// Text direction for positioning (logical order processing)
type GposDirection = 'ltr' | 'rtl' | 'ttb';
```

### GposAnchorPointResolver

```text
// Resolves a grid-fitted TrueType contour point for Anchor format 2.
interface GposAnchorPointResolver {
  getGposAnchorPoint(glyphId: number, pointIndex: number, ppem: number): {
      x: number;
      y: number;
  } | null;
}
```

### PositionAdjustment

```text
// GPOS table: OpenType glyph positioning Supports all Lookup Types (1-9), lookupFlag glyph filtering via GDEF and every context/chain-context subtable format (1, 2 and 3). Per-glyph position adjustment
interface PositionAdjustment {
  xPlacement: number;
  yPlacement: number;
  xAdvance: number;
  yAdvance: number;
}
```

### VariationRegion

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

### ItemVariationData

```text
interface ItemVariationData {
  regionIndices: number[];
  deltaSets: number[][];
}
```
