---
type: reference
title: "Math variants and assemblies"
description: "Use the MATH constants, variants and assembly parts of the selected math face."
package_version: "1.0.1"
---

# Math variants and assemblies

Use the MATH constants, variants and assembly parts of the selected math face. Use layoutMathFormula for a complete expression.

[Usage guide](../../elements/special.md) · [Import rules](../lookup.md)

## Type-only exports

### MathTable

```text
// MATH table: mathematical typesetting
interface MathTable {
  /** Glyph references and source offsets required for compact table rebuilding. */
  readonly subsetData: MathSubsetData;
  /** MathConstants — 56 constants */
  readonly constants: ReadonlyMap<string, number>;
  /** Get a constant with Device / VariationIndex adjustment resolved. */
  getConstant(name: string, context?: MathValueContext): number;
  /** Resolve an arbitrary MathValueRecord. */
  resolveValue(record: MathValueRecord, context?: MathValueContext): number;
  /** Get the italic correction */
  getItalicCorrection(glyphId: number, context?: MathValueContext): number;
  /** Get the top accent attachment */
  getTopAccentAttachment(glyphId: number, context?: MathValueContext): number;
  /** Whether the glyph is an extended shape */
  isExtendedShape(glyphId: number): boolean;
  /** Get MathKern info */
  getMathKernInfo(glyphId: number, context?: MathValueContext): MathKernInfo | null;
  /** Get the list of vertical variants */
  getVerticalVariants(glyphId: number): readonly MathGlyphVariantRecord[];
  /** Get the list of horizontal variants */
  getHorizontalVariants(glyphId: number): readonly MathGlyphVariantRecord[];
  /** Get the vertical assembly */
  getVerticalAssembly(glyphId: number): GlyphAssembly | null;
  /** Get the horizontal assembly */
  getHorizontalAssembly(glyphId: number): GlyphAssembly | null;
  /** Minimum connector overlap (font units) */
  readonly minConnectorOverlap: number;
}
```

### MathValueRecord

```text
// MathValueRecord: value + device table offset
interface MathValueRecord {
  readonly value: number;
  readonly deviceOffset: number;
  readonly device: ParsedDevice | null;
  /** Absolute source position of this MathValueRecord. */
  readonly sourceOffset: number;
}
```

### MathGlyphVariantRecord

```text
// MathGlyphVariantRecord
interface MathGlyphVariantRecord {
  readonly variantGlyph: number;
  readonly advanceMeasurement: number;
}
```

### GlyphPartRecord

```text
// GlyphPartRecord (component part of a GlyphAssembly)
interface GlyphPartRecord {
  readonly glyphId: number;
  readonly startConnectorLength: number;
  readonly endConnectorLength: number;
  readonly fullAdvance: number;
  readonly partFlags: number;
}
```

### GlyphAssembly

```text
// GlyphAssembly
interface GlyphAssembly {
  readonly italicsCorrection: MathValueRecord;
  readonly partRecords: readonly GlyphPartRecord[];
}
```

### GlyphConstruction

```text
// GlyphConstruction
interface GlyphConstruction {
  readonly assembly: GlyphAssembly | null;
  readonly variants: readonly MathGlyphVariantRecord[];
}
```

## Referenced definitions (no direct import)

### MathSubsetData

```text
interface MathSubsetData {
  readonly referencedGlyphIds: ReadonlySet<number>;
  readonly coverageOffsets: ReadonlySet<number>;
  readonly explicitGlyphOffsets: readonly number[];
  readonly valueRecords: readonly MathValueRecord[];
}
```

### MathValueContext

```text
// Runtime inputs used to resolve MATH Device and VariationIndex values.
interface MathValueContext {
  readonly ppem?: number;
  readonly unitsPerEm: number;
  readonly normalizedCoords?: number[];
  readonly gdef?: GdefTable | null;
}
```

### MathKernInfo

```text
// Per-glyph MathKern for the 4 corners
interface MathKernInfo {
  readonly topRight: MathKernRecord | null;
  readonly topLeft: MathKernRecord | null;
  readonly bottomRight: MathKernRecord | null;
  readonly bottomLeft: MathKernRecord | null;
}
```

### MathKernRecord

```text
// MathKern — staircase kerning as a sequence of (correctionHeight, kernValue) pairs Returns the kern value for a given height. Used for precise placement of sub/superscripts.
interface MathKernRecord {
  readonly heights: readonly number[];
  readonly kerns: readonly number[];
}
```

## Referenced contracts

* [GdefTable, ParsedDevice](opentype.md)
