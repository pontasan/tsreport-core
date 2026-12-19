---
type: reference
title: "Font tables, names, character maps and permissions"
description: "Check font.cmap and glyph IDs against the actual text."
package_version: "1.0.3"
---

# Font tables, names, character maps and permissions

Check font.cmap and glyph IDs against the actual text. Review embeddingPermissions before subsetting. The header tables describe the selected face.

[Usage guide](../../advanced/font-files.md) · [Import rules](../lookup.md)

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
  /** Source layout table containing this FeatureList record. */
  readonly table: 'GSUB' | 'GPOS';
}
```

### CmapTable

```text
// cmap table: Unicode codepoint → glyphId mapping
interface CmapTable {
  /** All encoding records, including records not selected for Unicode lookup. */
  readonly encodingRecords: readonly CmapEncodingRecord[];
  /** Encoding record selected for the default character-to-glyph mapping. */
  readonly selectedEncoding: CmapEncodingRecord;
  /** Get glyphId from a Unicode codepoint */
  getGlyphId(codePoint: number): number;
  getGlyphIdWithVariation(codePoint: number, variationSelector: number): number;
  /** Resolve only a UVS declared by format 14. Null means that the sequence is not declared; a default UVS returns the base cmap glyph. */
  getVariationGlyphId(codePoint: number, variationSelector: number): number | null;
  /** Enumerate every default and non-default format-14 variation sequence. */
  variationSequences(): Iterable<CmapVariationSequence>;
  /** Iterator over all mapped entries */
  entries(): Iterable<[codePoint: number, glyphId: number]>;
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
  /** v1+: ulCodePageRange1 (0 when absent) */
  readonly codePageRange1: number;
  /** v1+: ulCodePageRange2 (0 when absent) */
  readonly codePageRange2: number;
  /** v2+: usDefaultChar (0 when absent) */
  readonly defaultChar: number;
  /** v2+: usBreakChar (0 when absent) */
  readonly breakChar: number;
  /** v2+: usMaxContext (0 when absent) */
  readonly maxContext: number;
  /** v5: usLowerOpticalPointSize in TWIPs (0 when absent) */
  readonly lowerOpticalPointSize: number;
  /** v5: usUpperOpticalPointSize in TWIPs (0xFFFF when absent) */
  readonly upperOpticalPointSize: number;
}
```

## Referenced definitions (no direct import)

### HeadTable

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

### HheaTable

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

### MaxpTable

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

### NameRecord

```text
// name table record
interface NameRecord {
  readonly platformId: number;
  readonly encodingId: number;
  readonly languageId: number;
  readonly nameId: number;
  /** Decoded string; absent only for uninterpreted/custom data or a legacy Mac record without a usable cmap bridge. */
  readonly value?: string;
  /** Original bytes when the platform intentionally has no standard character encoding or no exact decoder is available. */
  readonly rawValue?: Uint8Array;
  /** format 1 langTag (only when languageId >= 0x8000) */
  readonly langTag?: string;
}
```

### PostTable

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
  /** Glyph names supplied or synthesized by formats 1.0, 2.0, 2.5, and 4.0. */
  readonly glyphNames?: readonly (string | null)[];
  /** Composite-font character codes supplied by Apple format 4.0. */
  readonly glyphNameCharacterCodes?: Uint16Array;
}
```

### CmapEncodingRecord

```text
// A decoded cmap encoding record and its character-code mapping.
interface CmapEncodingRecord {
  readonly platformId: number;
  readonly encodingId: number;
  readonly format: number;
  readonly language: number | null;
  /** Null only for format 14, whose UVS mapping is exposed by CmapTable. */
  readonly mapping: CmapMapping | null;
}
```

### CmapVariationSequence

```text
interface CmapVariationSequence {
  readonly codePoint: number;
  readonly variationSelector: number;
  readonly glyphId: number;
  readonly isDefault: boolean;
}
```

### TableDirectoryEntry

```text
// SFNT table directory entry
interface TableDirectoryEntry {
  /** Table tag (4-character ASCII) */
  readonly tag: string;
  /** Checksum */
  readonly checksum: number;
  /** Offset of the table data (bytes) */
  readonly offset: number;
  /** Length of the table data (bytes) */
  readonly length: number;
}
```

### CmapMapping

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
