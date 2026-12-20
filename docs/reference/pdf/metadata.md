---
type: reference
title: "XMP, language, extensions and output intent"
description: "XMP synchronization, pronunciation lexicons, names and developer extensions."
package_version: "1.1.0"
---

# XMP, language, extensions and output intent

Build XMP from document fields, parse the packet and validate synchronization. Validate language tags and extension prefixes. Check the required PDF version for extensions.

[`tsreport-core`](../lookup.md) · [Build document navigation, metadata and logical structure](../../advanced/catalog.md)

## Runtime exports

### parsePdfPronunciationLexicon

```text
// Parses and validates a W3C Pronunciation Lexicon Specification 1.0 document.
function parsePdfPronunciationLexicon(data: Uint8Array): PdfPronunciationLexicon;
```

### resolvePdfPronunciation

```text
// Resolves a grapheme in document lexicon order, as required by PDF 2.0.
function resolvePdfPronunciation(lexicons: PdfPronunciationLexicon[], grapheme: string, language?: string): PdfResolvedPronunciation | null;
```

### classifyPdfName

```text
// Classifies a PDF name according to Annex E's reserved prefix syntax.
function classifyPdfName(name: string): PdfNameClass;
```

### validatePdfSecondClassName

```text
// Validates a second-class name against the registered prefix that owns it.
function validatePdfSecondClassName(name: string, registeredPrefix: string): void;
```

### validatePdfThirdClassName

```text
// Validates the Annex E prefix reserved for third-class internal data.
function validatePdfThirdClassName(name: string): void;
```

### validatePdfDeveloperExtensions

```text
function validatePdfDeveloperExtensions(extensions: PdfDeveloperExtensions): void;
```

### requiredPdfVersionForExtensions

```text
function requiredPdfVersionForExtensions(extensions: PdfDeveloperExtensions | undefined): PdfSpecificationVersion;
```

### comparePdfSpecificationVersions

```text
function comparePdfSpecificationVersions(a: string, b: string): number;
```

### validatePdfOpiMetadata

```text
// Validates an OPI 1.3 or 2.0 dictionary before generation or after import.
function validatePdfOpiMetadata(metadata: PdfOpiMetadataDef, ownerLabel: string): void;
```

### validatePdfDestinationProfileReference

```text
// Validates the typed entries defined for a PDF 2.0 DestOutputProfileRef dictionary.
function validatePdfDestinationProfileReference(entries: Record<string, PdfRawValueDef>, intentIndex: number): void;
```

### validateBcp47LanguageTag

```text
// Validates the complete structural grammar of an RFC 5646 / BCP 47 tag.
function validateBcp47LanguageTag(tag: string, label?: string): void;
```

### buildPdfXmpPacket

```text
function buildPdfXmpPacket(metadata: PdfXmpSynchronizedFields, pdfaPart?: 1 | 2 | 3, pdfxVersion?: string): Uint8Array;
```

### parsePdfXmpPacket

```text
function parsePdfXmpPacket(bytes: Uint8Array): ParsedPdfXmpMetadata;
```

### validatePdfXmpSynchronization

```text
function validatePdfXmpSynchronization(metadata: PdfXmpSynchronizedFields, xmp: ParsedPdfXmpMetadata): void;
```

## Type-only exports

### PdfPronunciation

```text
interface PdfPronunciation {
  value: string;
  alphabet: string;
}
```

### PdfPronunciationLexeme

```text
interface PdfPronunciationLexeme {
  graphemes: string[];
  pronunciations: PdfPronunciation[];
  aliases: string[];
}
```

### PdfPronunciationLexicon

```text
interface PdfPronunciationLexicon {
  language: string;
  alphabet: string;
  lexemes: PdfPronunciationLexeme[];
}
```

### PdfResolvedPronunciation

```text
interface PdfResolvedPronunciation {
  lexiconIndex: number;
  language: string;
  grapheme: string;
  phoneme?: string;
  alphabet?: string;
  alias?: string;
}
```

### PdfSpecificationVersion

```text
type PdfSpecificationVersion = '1.0' | '1.1' | '1.2' | '1.3' | '1.4' | '1.5' | '1.6' | '1.7' | '2.0';
```

### PdfDeveloperExtension

```text
// One entry in a Catalog /Extensions developer-prefix dictionary.
interface PdfDeveloperExtension {
  baseVersion: PdfSpecificationVersion; // PDF specification version extended by this entry.
  extensionLevel: number; // Developer-defined, monotonically increasing level for a given base version.
  extensionRevision?: string; // Revision identifier used by ISO extension specifications.
  url?: string; // Public documentation URL for the extension.
  entries?: Record<string, PdfRawValueDef>; // Extension-specific entries not owned by the standard dictionary model.
}
```

### PdfDeveloperExtensions

```text
// Prefix name to one extension, or the ISO_ array of standardized extensions.
type PdfDeveloperExtensions = Record<string, PdfDeveloperExtension | PdfDeveloperExtension[]>;
```

### PdfNameClass

```text
type PdfNameClass = 'first' | 'second' | 'third';
```

### PdfXRegisteredOutputCondition

```text
interface PdfXRegisteredOutputCondition {
  registryName: string;
  outputConditionIdentifier: string;
}
```

### PdfXOutputProfileResolver

```text
// Supplies the CMYK ICC profile for one exact registered PDF/X condition.
type PdfXOutputProfileResolver = (condition: PdfXRegisteredOutputCondition) => Uint8Array;
```

### PdfXOutputConditionValidator

```text
// Confirms that the identifier is an exact entry in the named registry.
type PdfXOutputConditionValidator = (condition: PdfXRegisteredOutputCondition) => boolean;
```

### PdfXmpPropertyValue

```text
type PdfXmpPropertyValue = string | number | boolean | Date | {
  kind: 'bag' | 'seq';
  items: string[];
} | {
  kind: 'alt';
  items: Record<string, string>;
};
```

### PdfXmpProperty

```text
interface PdfXmpProperty {
  namespaceUri: string;
  prefix: string;
  name: string;
  value: PdfXmpPropertyValue;
}
```

### PdfXmpExtensionProperty

```text
interface PdfXmpExtensionProperty {
  name: string;
  valueType: string;
  category: 'internal' | 'external';
  description: string;
}
```

### PdfXmpExtensionSchema

```text
interface PdfXmpExtensionSchema {
  schema: string;
  namespaceUri: string;
  prefix: string;
  properties: PdfXmpExtensionProperty[];
}
```

### PdfXmpMetadata

```text
interface PdfXmpMetadata {
  properties?: PdfXmpProperty[]; // Additional typed XMP properties outside the synchronized Info fields.
  extensionSchemas?: PdfXmpExtensionSchema[]; // PDF/A extension-schema declarations for custom properties.
  rawPacket?: Uint8Array; // Exact UTF-8 XMP packet retained by import. Mutually exclusive with structured additions.
}
```

### ParsedPdfXmpMetadata

```text
interface ParsedPdfXmpMetadata {
  rawPacket: Uint8Array;
  title?: string;
  author?: string;
  authorEntryCount: number; // Number of rdf:li entries in dc:creator.
  subject?: string;
  keywords?: string;
  creator?: string;
  producer?: string;
  creationDate?: Date;
  modDate?: Date;
  trapped?: boolean | 'unknown';
}
```

### PdfXmpSynchronizedFields

```text
interface PdfXmpSynchronizedFields {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string;
  creator?: string;
  producer?: string;
  creationDate?: Date;
  modDate?: Date;
  trapped?: boolean | 'unknown';
  xmp?: PdfXmpMetadata;
}
```

## Referenced contracts

* [PdfRawValueDef](../template/actions.md)
* [PdfOpiMetadataDef](../template/graphics.md)
