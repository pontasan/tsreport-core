---
type: reference
title: "Math variants and assemblies"
description: "MathTable, MathValueRecord, glyph variants and assembly parts."
package_version: "1.1.0"
---

# Math variants and assemblies

Check font.math for null. Resolve variants and assembly glyphs in the same face. Use layoutMathFormula for a complete expression.

[`tsreport-core`](../lookup.md) · [Barcodes, math and form fields](../../elements/special.md)

## Type-only exports

### MathTable

```text
// MATH table: mathematical typesetting
interface MathTable {
  readonly subsetData: MathSubsetData; // Glyph references and source offsets required for compact table rebuilding.
  readonly constants: ReadonlyMap<string, number>; // MathConstants — 56 constants
  getConstant(name: string, context?: MathValueContext): number; // Get a constant with Device / VariationIndex adjustment resolved.
  resolveValue(record: MathValueRecord, context?: MathValueContext): number; // Resolve an arbitrary MathValueRecord.
  getItalicCorrection(glyphId: number, context?: MathValueContext): number; // Get the italic correction
  getTopAccentAttachment(glyphId: number, context?: MathValueContext): number; // Get the top accent attachment
  isExtendedShape(glyphId: number): boolean; // Whether the glyph is an extended shape
  getMathKernInfo(glyphId: number, context?: MathValueContext): MathKernInfo | null;
  getVerticalVariants(glyphId: number): readonly MathGlyphVariantRecord[]; // Get the list of vertical variants
  getHorizontalVariants(glyphId: number): readonly MathGlyphVariantRecord[]; // Get the list of horizontal variants
  getVerticalAssembly(glyphId: number): GlyphAssembly | null; // Get the vertical assembly
  getHorizontalAssembly(glyphId: number): GlyphAssembly | null; // Get the horizontal assembly
  readonly minConnectorOverlap: number; // Minimum connector overlap (font units)
}
```

### MathValueRecord

```text
// MathValueRecord: value + device table offset
interface MathValueRecord {
  readonly value: number;
  readonly deviceOffset: number;
  readonly device: ParsedDevice | null;
  readonly sourceOffset: number; // Absolute source position of this MathValueRecord.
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

### MathSubsetData (local to MathTable)

```text
interface MathSubsetData {
  readonly referencedGlyphIds: ReadonlySet<number>;
  readonly coverageOffsets: ReadonlySet<number>;
  readonly explicitGlyphOffsets: readonly number[];
  readonly valueRecords: readonly MathValueRecord[];
}
```

### MathValueContext (local to MathTable)

```text
// Runtime inputs used to resolve MATH Device and VariationIndex values.
interface MathValueContext {
  readonly ppem?: number;
  readonly unitsPerEm: number;
  readonly normalizedCoords?: number[];
  readonly gdef?: GdefTable | null;
}
```

### MathKernInfo (local to MathTable)

```text
// Per-glyph MathKern for the 4 corners
interface MathKernInfo {
  readonly topRight: MathKernRecord | null;
  readonly topLeft: MathKernRecord | null;
  readonly bottomRight: MathKernRecord | null;
  readonly bottomLeft: MathKernRecord | null;
}
```

### MathKernRecord (local to MathKernInfo)

```text
// MathKern — staircase kerning as a sequence of (correctionHeight, kernValue) pairs Returns the kern value for a given height. Used for precise placement of sub/superscripts.
interface MathKernRecord {
  readonly heights: readonly number[];
  readonly kerns: readonly number[];
}
```

## Referenced contracts

* [GdefTable, ParsedDevice](opentype.md)
