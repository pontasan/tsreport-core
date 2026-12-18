---
type: reference
title: "AAT state and justification structures"
description: "Select AAT features through ShapeOptions and let shapeText apply the font programs."
package_version: "1.0.1"
---

# AAT state and justification structures

Select AAT features through ShapeOptions and let shapeText apply the font programs. Treat the state structures as parsed data. Helper signatures referenced by table types are internal.

[Usage guide](../../advanced/font-files.md) · [Import rules](../lookup.md)

## Type-only exports

### MorxTable

```text
interface MorxTable {
  readonly version: number;
  readonly chains: MorxChain[];
  /** Glyphs stored as substitution, ligature, or insertion results. */
  readonly referencedGlyphIds: readonly number[];
  applySubstitutions(glyphIds: number[], features?: readonly MorxFeatureSelector[], rightToLeft?: boolean, context?: AatProcessContext): number[];
  /** Like applySubstitutions but tracks source clusters through the pipeline. */
  applySubstitutionsTracked(run: MorxRun, features?: readonly MorxFeatureSelector[], rightToLeft?: boolean, context?: AatProcessContext): MorxRun;
}
```

### MorxChain

```text
// morx table: Extended Glyph Metamorphosis (Apple AAT) AAT counterpart of GSUB. 5 subtable types: Type 0: Rearrangement, Type 1: Contextual, Type 2: Ligature Type 4: Noncontextual, Type 5: Insertion
interface MorxChain {
  defaultFlags: number;
  features: {
      featureType: number;
      featureSetting: number;
      enableFlags: number;
      disableFlags: number;
  }[];
  subtables: MorxSubtable[];
}
```

### MortTable

```text
interface MortTable {
  readonly version: number;
  readonly chains: MortChain[];
  /** Glyphs stored as substitution, ligature, or insertion results. */
  readonly referencedGlyphIds: readonly number[];
  applySubstitutions(glyphIds: number[], features?: readonly MortFeatureSelector[], context?: AatProcessContext): number[];
  applySubstitutionsTracked(run: MorxRun, features?: readonly MortFeatureSelector[], context?: AatProcessContext): MorxRun;
}
```

### MortChain

```text
// mort table: Glyph Metamorphosis (Legacy Apple AAT) Older version of morx. Uses 16-bit state tables Same 5 subtable types (0: Rearrangement, 1: Contextual, 2: Ligature, 4: Noncontextual, 5: Insertion)
interface MortChain {
  defaultFlags: number;
  features: {
      featureType: number;
      featureSetting: number;
      enableFlags: number;
      disableFlags: number;
  }[];
  subtables: MortSubtable[];
}
```

## Referenced definitions (no direct import)

### JustTable

```text
interface JustTable {
  readonly version: number;
  readonly format: number;
  readonly horizontal: JustDirectionData | null;
  readonly vertical: JustDirectionData | null;
}
```

### MorxFeatureSelector

```text
interface MorxFeatureSelector {
  featureType: number;
  featureSetting: number;
}
```

### AatProcessContext

```text
interface AatProcessContext {
  boundary?: AatStateBoundary;
  vertical?: boolean;
  rightToLeft?: boolean;
}
```

### MorxRun

```text
interface MorxRun {
  glyphs: number[];
  /** CoreText-style source association for each glyph. */
  clusters: number[];
  /** Opaque per-glyph properties carried through every AAT action. */
  flags?: number[];
  /** HarfBuzz-style merged cluster used to prohibit breaks inside an AAT action. */
  breakClusters?: number[];
  glyphsWithDeletions?: number[];
  clustersWithDeletions?: number[];
}
```

### MorxSubtable

```text
interface MorxSubtable {
  type: number;
  subFeatureFlags: number;
  /** Coverage: subtable applies only to vertical text (0x80000000). */
  vertical: boolean;
  /** Coverage: state machine processes the run last-to-first (0x40000000). */
  descending: boolean;
  /** Coverage: applies regardless of text direction (0x20000000). */
  allDirections: boolean;
  /** Coverage: process in logical (input) order, ignoring text direction (0x10000000). */
  logical: boolean;
  /** morx v3 run-level subtable filter; null means no coverage bitfield. */
  glyphCoverage: Uint8Array | null;
  readonly subsetData: MorxSubsetSubtableData;
  apply(run: MorxRun, boundary: AatStateBoundary): MorxRun;
}
```

### MortFeatureSelector

```text
type MortFeatureSelector = MorxFeatureSelector;
```

### MortSubtable

```text
interface MortSubtable {
  type: number;
  subFeatureFlags: number;
  vertical: boolean;
  descending: boolean;
  allDirections: boolean;
  readonly subsetData: MortSubsetSubtableData;
  apply(run: MorxRun, boundary: AatStateBoundary): MorxRun;
}
```

### JustDirectionData

```text
interface JustDirectionData {
  /** Justification category state table (null if the font has none) */
  readonly classTable: JustClassTable | null;
  /** Resolves contextual justification categories for a complete glyph run. */
  getCategories(glyphIds: readonly number[], boundary?: AatStateBoundary): Uint8Array;
  getWidthDeltaPairs(glyphId: number): readonly JustWidthDeltaPair[] | null;
  getPostcompActions(glyphId: number): readonly JustPostcompAction[] | null;
}
```

### AatStateBoundary

```text
type AatStateBoundary = 'text' | 'line';
```

### MorxSubsetSubtableData

```text
type MorxSubsetSubtableData = {
  readonly type: 0;
  readonly stateTable: ReturnType<typeof parseExtendedStateTable>;
} | {
  readonly type: 1;
  readonly stateTable: ReturnType<typeof parseExtendedStateTable>;
  readonly lookups: ReadonlyMap<number, ReadonlyMap<number, number>>;
  readonly sourceNumGlyphs: number | undefined;
} | {
  readonly type: 2;
  readonly stateTable: ReturnType<typeof parseExtendedStateTable>;
  readonly ligatureActions: Uint32Array;
  readonly components: Uint16Array;
  readonly ligatures: Uint16Array;
  readonly sourceNumGlyphs: number | undefined;
} | {
  readonly type: 4;
  readonly lookup: ReadonlyMap<number, number>;
  readonly sourceNumGlyphs: number | undefined;
} | {
  readonly type: 5;
  readonly stateTable: ReturnType<typeof parseExtendedStateTable>;
  readonly insertionGlyphs: Uint16Array;
  readonly insertionUsed: Uint8Array;
  readonly sourceNumGlyphs: number | undefined;
};
```

### MortSubsetSubtableData

```text
type MortSubsetSubtableData = {
  readonly type: 0;
  readonly stateTable: ReturnType<typeof parseStateTable>;
} | {
  readonly type: 1;
  readonly stateTable: ReturnType<typeof parseStateTable>;
  readonly substitutions: ReadonlyMap<number, ReadonlyMap<number, number>>;
} | {
  readonly type: 2;
  readonly stateTable: ReturnType<typeof parseStateTable>;
  readonly ligatureActions: Uint32Array;
  readonly components: Uint16Array;
  readonly ligatures: Uint16Array;
  readonly componentOffset: number;
  readonly ligatureOffset: number;
} | {
  readonly type: 4;
  readonly lookup: ReadonlyMap<number, number>;
} | {
  readonly type: 5;
  readonly stateTable: ReturnType<typeof parseStateTable>;
  readonly insertionLists: ReadonlyMap<number, readonly number[]>;
};
```

### JustClassTable

```text
interface JustClassTable {
  readonly length: number;
  readonly coverage: number;
  readonly subFeatureFlags: number;
  readonly stateTable: AatStateTable;
}
```

### JustWidthDeltaPair

```text
interface JustWidthDeltaPair {
  /** Justification category (7 bits used) */
  readonly justClass: number;
  /** Ratio the glyph can grow on the left/top side (Fixed) */
  readonly beforeGrowLimit: number;
  /** Ratio the glyph can shrink on the left/top side (Fixed, negative) */
  readonly beforeShrinkLimit: number;
  /** Ratio the glyph can grow on the right/bottom side (Fixed) */
  readonly afterGrowLimit: number;
  /** Ratio the glyph can shrink on the right/bottom side (Fixed, negative) */
  readonly afterShrinkLimit: number;
  readonly growFlags: number;
  readonly shrinkFlags: number;
}
```

### JustPostcompAction

```text
type JustPostcompAction = JustDecompositionAction | JustUnconditionalAddAction | JustConditionalAddAction | JustStretchAction | JustDuctileAction | JustRepeatedAddAction;
```

### parseExtendedStateTable

```text
// Extended State Table (32-bit, used by morx) Header: nClasses(4) + classTableOffset(4) + stateArrayOffset(4) + entryTableOffset(4)
function parseExtendedStateTable(reader: BinaryReader, subtableStart: number, extraPerEntry: number, numGlyphs?: number, validateEntry?: (entry: AatStateEntry, index: number) => void): AatStateTable;
```

### parseStateTable

```text
// 16-bit State Table (used by mort and kern format 1) Header: nClasses(2) + classTableOffset(2) + stateArrayOffset(2) + entryTableOffset(2)
function parseStateTable(reader: BinaryReader, subtableStart: number, extraPerEntry: number, validateEntry?: (entry: AatStateEntry, index: number) => void): AatStateTable;
```

### AatStateTable

```text
interface AatStateTable {
  nClasses: number;
  /** Reachable state numbers in ascending order, used by semantic rebuilding. */
  readonly stateIndices?: readonly number[];
  getClass(glyphId: number): number;
  getEntry(stateIndex: number, classIndex: number): AatStateEntry;
}
```

### JustDecompositionAction

```text
// Type 0: ligature decomposition
interface JustDecompositionAction {
  readonly actionClass: number;
  readonly actionType: 0;
  readonly lowerLimit: number;
  readonly upperLimit: number;
  readonly order: number;
  readonly glyphs: readonly number[];
}
```

### JustUnconditionalAddAction

```text
// Type 1: unconditional add glyph
interface JustUnconditionalAddAction {
  readonly actionClass: number;
  readonly actionType: 1;
  readonly addGlyph: number;
}
```

### JustConditionalAddAction

```text
// Type 2: conditional add glyph
interface JustConditionalAddAction {
  readonly actionClass: number;
  readonly actionType: 2;
  readonly substThreshold: number;
  readonly addGlyph: number;
  readonly substGlyph: number;
}
```

### JustStretchAction

```text
// Type 3: stretch glyph (no action data)
interface JustStretchAction {
  readonly actionClass: number;
  readonly actionType: 3;
}
```

### JustDuctileAction

```text
// Type 4: ductile glyph (font variation based ductility)
interface JustDuctileAction {
  readonly actionClass: number;
  readonly actionType: 4;
  /** Variation axis tag (normally 'duct') */
  readonly variationAxis: string;
  readonly minimumLimit: number;
  readonly noStretchValue: number;
  readonly maximumLimit: number;
}
```

### JustRepeatedAddAction

```text
// Type 5: repeated add glyph
interface JustRepeatedAddAction {
  readonly actionClass: number;
  readonly actionType: 5;
  readonly flags: number;
  readonly glyph: number;
}
```

### AatStateEntry

```text
// AAT Common: shared infrastructure for Apple Advanced Typography - State machine parsers (16-bit / 32-bit extended) - AAT Lookup Table parser (Format 0/2/4/6/8/10)
interface AatStateEntry {
  newState: number;
  flags: number;
  extra: number[];
}
```

## Referenced contracts

* [BinaryReader](../assets/binary.md)
