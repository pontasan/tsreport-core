---
type: reference
title: "Font collections, subsets, WOFF and signatures"
description: "Prefer the corresponding Font methods when starting with bytes."
package_version: "1.0.3"
---

# Font collections, subsets, WOFF and signatures

Prefer the corresponding Font methods when starting with bytes. Lower-level functions take decoded SFNT structures where indicated. Keep the glyph ID remap together with the subset.

[Usage guide](../../advanced/font-files.md) · [Import rules](../lookup.md)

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
  /** Signature format (currently only 1) */
  readonly format: number;
  /** Signature binary data (PKCS#7 DER) */
  readonly signature: Uint8Array;
}
```

### DsigTable

```text
// DSIG table: digital signature Signature data for verifying font authenticity
interface DsigTable {
  /** Table version */
  readonly version: number;
  /** Flags */
  readonly flags: number;
  /** Signature records */
  readonly signatures: readonly DsigSignature[];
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
  /** Subsetted font binary (SFNT-wrapped) */
  buffer: ArrayBuffer;
  /** Mapping from old GID to new GID */
  oldToNewGlyphId: Map<number, number>;
  /** CID-keyed CFF data (for PDF embedding, CFF fonts only) */
  cidKeyedCff?: Uint8Array;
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

### FontCollectionData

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

### ParseFontOptions

```text
type ParseFontOptions = FontLoadOptions;
```

### SfntData

```text
// Internal data structure of an SFNT font Tables are parsed lazily on first access
interface SfntData {
  /** Format type */
  readonly format: FontFormat;
  /** SFNT version (0x00010000=TrueType, 'OTTO'=CFF) */
  readonly sfntVersion: number;
  /** Table directory */
  readonly tableDirectory: Map<string, TableDirectoryEntry>;
  /** Reference to the source data buffer */
  readonly buffer: ArrayBuffer;
  /** Offset within the buffer (for TTC) */
  readonly offsetInBuffer: number;
  /** WOFF/WOFF2 container data, absent for raw sfnt fonts. */
  readonly webFontContainer?: WebFontContainerData;
  /** TTC/OTC resource metadata, including the collection-level signature. */
  readonly collection?: FontCollectionData;
}
```

### FontLoadOptions (local shape)

This is the base of ParseFontOptions. Use [the exported FontLoadOptions](metrics.md) in application code.

```text
// Font load options
interface FontLoadOptions {
  /** Font index for TTC/OTC (default: 0) */
  fontIndex?: number;
  /** Validate normative OpenType 1.9.1 constraints after decoding. */
  conformance?: 'opentype-1.9.1';
}
```

## Referenced contracts

* [TableDirectoryEntry](metadata.md)
* [CmsDetachedSignatureVerification](../signatures/sign.md)
