---
type: reference
title: "Font collections, subsets, WOFF and signatures"
description: "SFNT collections, WOFF, WOFF2, glyph remapping and resource signatures."
package_version: "1.4.0"
---

# Font collections, subsets, WOFF and signatures

Start with Font.load for bytes. Low-level subset functions accept parsed structures. Retain the old-to-new glyph map. Sign the final resource after rebuilding collections.

[`tsreport-core`](../lookup.md) · [Inspect and convert font resources](../../advanced/font-files.md)

Functions taking `SfntData` require parsed tables. The package exposes no public byte parser returning that internal structure. For a Node Buffer use `const font = Font.load(Uint8Array.from(bytes).buffer)` and call [Font methods](face.md) such as `font.toWoff2()`, `font.subsetWithMapping(text)` and `font.verifySignatures()`.

## Runtime exports

### signOpenTypeResource

```text
// Signs a standalone sfnt or TTC/OTC resource with an OpenType Format 1 DSIG.
function signOpenTypeResource(data: ArrayBuffer | Uint8Array, options: OpenTypeSigningOptions): ArrayBuffer;
```

### verifyOpenTypeSignatures

```text
// Verifies every Format 1 DSIG signature attached to a font or collection resource.
function verifyOpenTypeSignatures(sfnt: SfntData, dsig: DsigTable | null): OpenTypeSignatureVerification[];
```

### collectFontGlyphReferences

```text
// Expands a physical subset through layout, color, AAT, and Graphite glyph references.
function collectFontGlyphReferences(sfnt: SfntData, glyphIds: Set<number>): Set<number>;
```

### subsetFont

```text
// Subset a font Substitution target glyphs referenced by the GSUB table are also collected automatically
function subsetFont(sfnt: SfntData, glyphIds: Set<number>, codePointToGlyphId?: Map<number, number>, normalizedCoords?: number[] | null): SubsetResult;
```

### subsetFontPreservingTables

```text
function subsetFontPreservingTables(sfnt: SfntData, glyphIds: Set<number>, codePointToGlyphId?: Map<number, number>): SubsetResult;
```

### buildFontCollection

```text
// Builds a TTC/OTC resource from standalone sfnt fonts. Byte-identical tables are stored once and referenced by every face that uses them. Digital signatures are omitted because rebuilding or subsetting invalidates them.
function buildFontCollection(fontBuffers: readonly ArrayBuffer[], options?: FontCollectionBuildOptions): ArrayBuffer;
```

### wrapWoff2

```text
// Packages one sfnt font resource as a WOFF2 file.
function wrapWoff2(sfnt: SfntData, options?: Woff2WriteOptions): ArrayBuffer;
```

### wrapWoff2Collection

```text
// Packages a TTC/OTC collection as WOFF2 using shared null-transform tables.
function wrapWoff2Collection(buffer: ArrayBuffer, options?: Woff2WriteOptions): ArrayBuffer;
```

### wrapWoff

```text
// Packages one sfnt font resource as WOFF 1.0.
function wrapWoff(sfnt: SfntData, options?: WoffWriteOptions): ArrayBuffer;
```

### parseWoffMetadata

```text
// Parses and validates the WOFF 1.0 extended metadata schema.
function parseWoffMetadata(xml: string): WoffMetadataDocument;
```

### selectWoffMetadataLanguage

```text
// Selects localized WOFF metadata content using BCP 47 preference order.
function selectWoffMetadataLanguage(elements: readonly WoffMetadataElement[], preferredLanguages: readonly string[]): WoffMetadataElement | null;
```

## Type-only exports

### DsigSignature

```text
// DSIG signature record
interface DsigSignature {
  readonly format: number; // Signature format (currently only 1)
  readonly signature: Uint8Array; // Signature binary data (PKCS#7 DER)
}
```

### DsigTable

```text
// DSIG table: digital signature Signature data for verifying font authenticity
interface DsigTable {
  readonly version: number; // Table version
  readonly flags: number; // Flags
  readonly signatures: readonly DsigSignature[]; // Signature records
}
```

### OpenTypeSignatureVerification

```text
interface OpenTypeSignatureVerification extends CmsDetachedSignatureVerification {
  readonly format: number;
  readonly scope: 'font' | 'collection';
  readonly cannotBeResigned: boolean;
}
```

### OpenTypeSigningOptions

```text
interface OpenTypeSigningOptions {
  readonly privateKeyDer: Uint8Array;
  readonly certDer: Uint8Array;
  readonly signingTime: Date;
  readonly cannotBeResigned?: boolean;
}
```

### SubsetResult

```text
// Subset result (font binary + GID mapping)
interface SubsetResult {
  buffer: ArrayBuffer; // Subsetted font binary (SFNT-wrapped)
  oldToNewGlyphId: Map<number, number>; // Mapping from old GID to new GID
  cidKeyedCff?: Uint8Array; // CID-keyed CFF data (for PDF embedding, CFF fonts only)
}
```

### FontCollectionBuildOptions

```text
interface FontCollectionBuildOptions {
  readonly majorVersion?: 1 | 2;
}
```

### Woff2WriteOptions

```text
interface Woff2WriteOptions {
  majorVersion?: number;
  minorVersion?: number;
  metadata?: string;
  privateData?: Uint8Array;
}
```

### WoffWriteOptions

```text
interface WoffWriteOptions {
  majorVersion?: number;
  minorVersion?: number;
  metadata?: string;
  privateData?: Uint8Array;
}
```

### FontFormat

```text
// Font format type
type FontFormat = 'ttf' | 'otf' | 'ttc' | 'otc' | 'woff' | 'woff2' | 'eot';
```

### WebFontContainerData

```text
interface WebFontContainerData {
  readonly majorVersion: number;
  readonly minorVersion: number;
  readonly metadata: string | null;
  readonly metadataDocument: WoffMetadataDocument | null;
  readonly privateData: Uint8Array | null;
}
```

### WoffMetadataContent

```text
type WoffMetadataContent = string | WoffMetadataElement;
```

### WoffMetadataDocument

```text
interface WoffMetadataDocument {
  readonly version: '1.0';
  readonly root: WoffMetadataElement;
}
```

### WoffMetadataElement

```text
interface WoffMetadataElement {
  readonly name: string;
  readonly attributes: Readonly<Record<string, string>>;
  readonly children: readonly WoffMetadataContent[];
}
```

## Referenced definitions (no direct import)

### FontCollectionData (local to Font)

```text
interface FontCollectionData {
  readonly majorVersion: 1 | 2;
  readonly minorVersion: 0;
  readonly fontIndex: number;
  readonly numFonts: number;
  readonly fontOffsets: Uint32Array;
  readonly signature: {
    readonly tag: 'DSIG';
    readonly offset: number;
    readonly data: Uint8Array;
    readonly table: DsigTable;
  } | null;
}
```

### ParseFontOptions (local to FontLoadOptions)

```text
type ParseFontOptions = FontLoadOptions;
```

### SfntData (local to verifyOpenTypeSignatures)

```text
// Internal data structure of an SFNT font Tables are parsed lazily on first access
interface SfntData {
  readonly format: FontFormat; // Format type
  readonly sfntVersion: number; // SFNT version (0x00010000=TrueType, 'OTTO'=CFF)
  readonly tableDirectory: Map<string, TableDirectoryEntry>; // Table directory
  readonly buffer: ArrayBuffer; // Reference to the source data buffer
  readonly offsetInBuffer: number; // Offset within the buffer (for TTC)
  readonly webFontContainer?: WebFontContainerData; // WOFF/WOFF2 container data, absent for raw sfnt fonts.
  readonly collection?: FontCollectionData; // TTC/OTC resource metadata, including the collection-level signature.
}
```

### FontLoadOptions (local to ParseFontOptions)

This is the base of ParseFontOptions. Use [the exported FontLoadOptions](metrics.md) in application code.

```text
// Font load options
interface FontLoadOptions {
  fontIndex?: number; // Font index for TTC/OTC (default: 0)
  conformance?: 'opentype-1.9.1'; // Validate normative OpenType 1.9.1 constraints after decoding.
}
```

## Referenced contracts

* [TableDirectoryEntry](metadata.md)
* [CmsDetachedSignatureVerification](../signatures/sign.md)
