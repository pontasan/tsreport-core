---
type: reference
title: "AAT state and justification structures"
description: "MorxTable, MortTable and AAT justification state."
package_version: "1.1.0"
---

# AAT state and justification structures

Select AAT features via ShapeOptions and call font.shapeText. Treat state records as parsed data. The parser functions referenced by table types are internal.

[`tsreport-core`](../lookup.md) · [Inspect and convert font resources](../../advanced/font-files.md)

## Type-only exports

### MorxTable

```text
interface MorxTable {
  readonly version: number;
  readonly chains: MorxChain[];
  readonly referencedGlyphIds: readonly number[]; // Glyphs stored as substitution, ligature, or insertion results.
  applySubstitutions(glyphIds: number[], features?: readonly MorxFeatureSelector[], rightToLeft?: boolean, context?: AatProcessContext): number[];
  applySubstitutionsTracked(run: MorxRun, features?: readonly MorxFeatureSelector[], rightToLeft?: boolean, context?: AatProcessContext): MorxRun; // Like applySubstitutions but tracks source clusters through the pipeline.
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
  readonly referencedGlyphIds: readonly number[]; // Glyphs stored as substitution, ligature, or insertion results.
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

### JustTable (local to Font)

```text
interface JustTable {
  readonly version: number;
  readonly format: number;
  readonly horizontal: JustDirectionData | null;
  readonly vertical: JustDirectionData | null;
}
```

### MorxFeatureSelector (local to ShapeOptions)

```text
interface MorxFeatureSelector {
  featureType: number;
  featureSetting: number;
}
```

### AatProcessContext (local to MorxTable)

```text
interface AatProcessContext {
  boundary?: AatStateBoundary;
  vertical?: boolean;
  rightToLeft?: boolean;
}
```

### MorxRun (local to MorxTable)

```text
interface MorxRun {
  glyphs: number[];
  clusters: number[]; // CoreText-style source association for each glyph.
  flags?: number[]; // Opaque per-glyph properties carried through every AAT action.
  breakClusters?: number[]; // HarfBuzz-style merged cluster used to prohibit breaks inside an AAT action.
  glyphsWithDeletions?: number[];
  clustersWithDeletions?: number[];
}
```

### MorxSubtable (local to MorxChain)

```text
interface MorxSubtable {
  type: number;
  subFeatureFlags: number;
  vertical: boolean; // Coverage: subtable applies only to vertical text (0x80000000).
  descending: boolean; // Coverage: state machine processes the run last-to-first (0x40000000).
  allDirections: boolean; // Coverage: applies regardless of text direction (0x20000000).
  logical: boolean; // Coverage: process in logical (input) order, ignoring text direction (0x10000000).
  glyphCoverage: Uint8Array | null; // morx v3 run-level subtable filter; null means no coverage bitfield.
  readonly subsetData: MorxSubsetSubtableData;
  apply(run: MorxRun, boundary: AatStateBoundary): MorxRun;
}
```

### MortFeatureSelector (local to MortTable)

```text
type MortFeatureSelector = MorxFeatureSelector;
```

### MortSubtable (local to MortChain)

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

### JustDirectionData (local to JustTable)

```text
interface JustDirectionData {
  readonly classTable: JustClassTable | null; // Justification category state table (null if the font has none)
  getCategories(glyphIds: readonly number[], boundary?: AatStateBoundary): Uint8Array; // Resolves contextual justification categories for a complete glyph run.
  getWidthDeltaPairs(glyphId: number): readonly JustWidthDeltaPair[] | null;
  getPostcompActions(glyphId: number): readonly JustPostcompAction[] | null;
}
```

### AatStateBoundary (local to AatProcessContext)

```text
type AatStateBoundary = 'text' | 'line';
```

### MorxSubsetSubtableData (local to MorxSubtable)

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

### MortSubsetSubtableData (local to MortSubtable)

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

### JustClassTable (local to JustDirectionData)

```text
interface JustClassTable {
  readonly length: number;
  readonly coverage: number;
  readonly subFeatureFlags: number;
  readonly stateTable: AatStateTable;
}
```

### JustWidthDeltaPair (local to JustDirectionData)

```text
interface JustWidthDeltaPair {
  readonly justClass: number; // Justification category (7 bits used)
  readonly beforeGrowLimit: number; // Ratio the glyph can grow on the left/top side (Fixed)
  readonly beforeShrinkLimit: number; // Ratio the glyph can shrink on the left/top side (Fixed, negative)
  readonly afterGrowLimit: number; // Ratio the glyph can grow on the right/bottom side (Fixed)
  readonly afterShrinkLimit: number; // Ratio the glyph can shrink on the right/bottom side (Fixed, negative)
  readonly growFlags: number;
  readonly shrinkFlags: number;
}
```

### JustPostcompAction (local to JustDirectionData)

```text
type JustPostcompAction = JustDecompositionAction | JustUnconditionalAddAction | JustConditionalAddAction | JustStretchAction | JustDuctileAction | JustRepeatedAddAction;
```

### parseExtendedStateTable (local to MorxSubsetSubtableData)

```text
// Extended State Table (32-bit, used by morx) Header: nClasses(4) + classTableOffset(4) + stateArrayOffset(4) + entryTableOffset(4)
function parseExtendedStateTable(reader: BinaryReader, subtableStart: number, extraPerEntry: number, numGlyphs?: number, validateEntry?: (entry: AatStateEntry, index: number) => void): AatStateTable;
```

### parseStateTable (local to MortSubsetSubtableData)

```text
// 16-bit State Table (used by mort and kern format 1) Header: nClasses(2) + classTableOffset(2) + stateArrayOffset(2) + entryTableOffset(2)
function parseStateTable(reader: BinaryReader, subtableStart: number, extraPerEntry: number, validateEntry?: (entry: AatStateEntry, index: number) => void): AatStateTable;
```

### AatStateTable (local to JustClassTable)

```text
interface AatStateTable {
  nClasses: number;
  readonly stateIndices?: readonly number[]; // Reachable state numbers in ascending order, used by semantic rebuilding.
  getClass(glyphId: number): number;
  getEntry(stateIndex: number, classIndex: number): AatStateEntry;
}
```

### JustDecompositionAction (local to JustPostcompAction)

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

### JustUnconditionalAddAction (local to JustPostcompAction)

```text
// Type 1: unconditional add glyph
interface JustUnconditionalAddAction {
  readonly actionClass: number;
  readonly actionType: 1;
  readonly addGlyph: number;
}
```

### JustConditionalAddAction (local to JustPostcompAction)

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

### JustStretchAction (local to JustPostcompAction)

```text
// Type 3: stretch glyph (no action data)
interface JustStretchAction {
  readonly actionClass: number;
  readonly actionType: 3;
}
```

### JustDuctileAction (local to JustPostcompAction)

```text
// Type 4: ductile glyph (font variation based ductility)
interface JustDuctileAction {
  readonly actionClass: number;
  readonly actionType: 4;
  readonly variationAxis: string; // Variation axis tag (normally 'duct')
  readonly minimumLimit: number;
  readonly noStretchValue: number;
  readonly maximumLimit: number;
}
```

### JustRepeatedAddAction (local to JustPostcompAction)

```text
// Type 5: repeated add glyph
interface JustRepeatedAddAction {
  readonly actionClass: number;
  readonly actionType: 5;
  readonly flags: number;
  readonly glyph: number;
}
```

### AatStateEntry (local to parseExtendedStateTable)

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
