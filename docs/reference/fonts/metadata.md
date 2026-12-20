---
type: reference
title: "Font tables, names, character maps and permissions"
description: "FontEmbeddingPermissions, CmapTable, name and header records."
package_version: "1.1.0"
---

# Font tables, names, character maps and permissions

Check font.cmap and getGlyphId against the actual text. Inspect embeddingPermissions for the selected face before subsetting.

[`tsreport-core`](../lookup.md) · [Inspect and convert font resources](../../advanced/font-files.md)

## Type-only exports

### PostScriptMemoryUsage

```text
interface PostScriptMemoryUsage {
  readonly minType42: number;
  readonly maxType42: number;
  readonly minType1: number;
  readonly maxType1: number;
}
```

### FontEmbeddingPermissions

```text
interface FontEmbeddingPermissions {
  readonly level: 'installable' | 'restricted' | 'preview-print' | 'editable';
  readonly noSubsetting: boolean;
  readonly bitmapOnly: boolean;
}
```

### FontOpticalSizeRange

```text
interface FontOpticalSizeRange {
  readonly lowerInclusive: number;
  readonly upperExclusive: number | null;
}
```

### FontOpenTypeLayoutFeature

```text
interface FontOpenTypeLayoutFeature extends OpenTypeLayoutFeatureRecord {
  readonly table: 'GSUB' | 'GPOS'; // Source layout table containing this FeatureList record.
}
```

### CmapTable

```text
// cmap table: Unicode codepoint → glyphId mapping
interface CmapTable {
  readonly encodingRecords: readonly CmapEncodingRecord[]; // All encoding records, including records not selected for Unicode lookup.
  readonly selectedEncoding: CmapEncodingRecord; // Encoding record selected for the default character-to-glyph mapping.
  getGlyphId(codePoint: number): number; // Get glyphId from a Unicode codepoint
  getGlyphIdWithVariation(codePoint: number, variationSelector: number): number;
  getVariationGlyphId(codePoint: number, variationSelector: number): number | null; // Resolve only a UVS declared by format 14. Null means that the sequence is not declared; a default UVS returns the base cmap glyph.
  variationSequences(): Iterable<CmapVariationSequence>; // Enumerate every default and non-default format-14 variation sequence.
  entries(): Iterable<[codePoint: number, glyphId: number]>; // Iterator over all mapped entries
}
```

### Os2Table

```text
// OS/2 table
interface Os2Table {
  readonly version: number;
  readonly avgCharWidth: number;
  readonly weightClass: number;
  readonly widthClass: number;
  readonly fsType: number;
  readonly subscriptXSize: number;
  readonly subscriptYSize: number;
  readonly subscriptXOffset: number;
  readonly subscriptYOffset: number;
  readonly superscriptXSize: number;
  readonly superscriptYSize: number;
  readonly superscriptXOffset: number;
  readonly superscriptYOffset: number;
  readonly strikeoutSize: number;
  readonly strikeoutPosition: number;
  readonly familyClass: number;
  readonly panose: Uint8Array;
  readonly unicodeRange1: number;
  readonly unicodeRange2: number;
  readonly unicodeRange3: number;
  readonly unicodeRange4: number;
  readonly achVendID: string;
  readonly fsSelection: number;
  readonly firstCharIndex: number;
  readonly lastCharIndex: number;
  readonly typoAscender: number;
  readonly typoDescender: number;
  readonly typoLineGap: number;
  readonly winAscent: number;
  readonly winDescent: number;
  readonly xHeight: number;
  readonly capHeight: number;
  readonly codePageRange1: number; // v1+: ulCodePageRange1 (0 when absent)
  readonly codePageRange2: number; // v1+: ulCodePageRange2 (0 when absent)
  readonly defaultChar: number; // v2+: usDefaultChar (0 when absent)
  readonly breakChar: number; // v2+: usBreakChar (0 when absent)
  readonly maxContext: number; // v2+: usMaxContext (0 when absent)
  readonly lowerOpticalPointSize: number; // v5: usLowerOpticalPointSize in TWIPs (0 when absent)
  readonly upperOpticalPointSize: number; // v5: usUpperOpticalPointSize in TWIPs (0xFFFF when absent)
}
```

## Referenced definitions (no direct import)

### HeadTable (local to Font)

```text
// head table
interface HeadTable {
  readonly majorVersion: number;
  readonly minorVersion: number;
  readonly fontRevision: number;
  readonly checksumAdjustment: number;
  readonly magicNumber: number;
  readonly flags: number;
  readonly unitsPerEm: number;
  readonly created: bigint;
  readonly modified: bigint;
  readonly xMin: number;
  readonly yMin: number;
  readonly xMax: number;
  readonly yMax: number;
  readonly macStyle: number;
  readonly lowestRecPPEM: number;
  readonly fontDirectionHint: number;
  readonly indexToLocFormat: number;
  readonly glyphDataFormat: number;
}
```

### HheaTable (local to Font)

```text
// hhea table
interface HheaTable {
  readonly majorVersion: number;
  readonly minorVersion: number;
  readonly ascender: number;
  readonly descender: number;
  readonly lineGap: number;
  readonly advanceWidthMax: number;
  readonly minLeftSideBearing: number;
  readonly minRightSideBearing: number;
  readonly xMaxExtent: number;
  readonly caretSlopeRise: number;
  readonly caretSlopeRun: number;
  readonly caretOffset: number;
  readonly metricDataFormat: number;
  readonly numberOfHMetrics: number;
}
```

### MaxpTable (local to Font)

```text
// maxp table
interface MaxpTable {
  readonly version: number;
  readonly numGlyphs: number;
  readonly maxPoints?: number;
  readonly maxContours?: number;
  readonly maxCompositePoints?: number;
  readonly maxCompositeContours?: number;
  readonly maxZones?: number;
  readonly maxTwilightPoints?: number;
  readonly maxStorage?: number;
  readonly maxFunctionDefs?: number;
  readonly maxInstructionDefs?: number;
  readonly maxStackElements?: number;
  readonly maxSizeOfInstructions?: number;
  readonly maxComponentElements?: number;
  readonly maxComponentDepth?: number;
}
```

### NameRecord (local to Font)

```text
// name table record
interface NameRecord {
  readonly platformId: number;
  readonly encodingId: number;
  readonly languageId: number;
  readonly nameId: number;
  readonly value?: string; // Decoded string; absent only for uninterpreted/custom data or a legacy Mac record without a usable cmap bridge.
  readonly rawValue?: Uint8Array; // Original bytes when the platform intentionally has no standard character encoding or no exact decoder is available.
  readonly langTag?: string; // format 1 langTag (only when languageId >= 0x8000)
}
```

### PostTable (local to Font)

```text
// post table
interface PostTable {
  readonly version: number;
  readonly italicAngle: number;
  readonly underlinePosition: number;
  readonly underlineThickness: number;
  readonly isFixedPitch: number;
  readonly minMemType42: number;
  readonly maxMemType42: number;
  readonly minMemType1: number;
  readonly maxMemType1: number;
  readonly glyphNames?: readonly (string | null)[]; // Glyph names supplied or synthesized by formats 1.0, 2.0, 2.5, and 4.0.
  readonly glyphNameCharacterCodes?: Uint16Array; // Composite-font character codes supplied by Apple format 4.0.
}
```

### CmapEncodingRecord (local to CmapTable)

```text
// A decoded cmap encoding record and its character-code mapping.
interface CmapEncodingRecord {
  readonly platformId: number;
  readonly encodingId: number;
  readonly format: number;
  readonly language: number | null;
  readonly mapping: CmapMapping | null; // Null only for format 14, whose UVS mapping is exposed by CmapTable.
}
```

### CmapVariationSequence (local to CmapTable)

```text
interface CmapVariationSequence {
  readonly codePoint: number;
  readonly variationSelector: number;
  readonly glyphId: number;
  readonly isDefault: boolean;
}
```

### TableDirectoryEntry (local to SfntData)

```text
// SFNT table directory entry
interface TableDirectoryEntry {
  readonly tag: string; // Table tag (4-character ASCII)
  readonly checksum: number; // Checksum
  readonly offset: number; // Offset of the table data (bytes)
  readonly length: number; // Length of the table data (bytes)
}
```

### CmapMapping (local to CmapEncodingRecord)

```text
// Mapping semantics shared by non-format-14 cmap subtables.
interface CmapMapping {
  getGlyphId(characterCode: number): number;
  getGlyphIdWithVariation(characterCode: number, variationSelector: number): number;
  entries(): Iterable<[characterCode: number, glyphId: number]>;
}
```

## Referenced contracts

* [OpenTypeLayoutFeatureRecord](opentype.md)
