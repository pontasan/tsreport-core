---
type: reference
title: "Unicode boundaries, direction and coverage"
description: "Grapheme boundaries, normalization, resolveBidi and checkGlyphCoverage."
package_version: "1.0.4"
---

# Unicode boundaries, direction and coverage

Keep input in logical order. graphemeBreaks indexes code points. Check coverage after layout with the renderer font record. Check unregistered IDs separately.

[`tsreport-core`](../lookup.md) · [Load and register fonts](../../fonts/setup.md)

## Runtime exports

### canBreakGraphemeAt

```text
// Unicode extended grapheme cluster boundaries (UAX #29). Returns true when UAX #29 permits a grapheme cluster boundary at breakIndex.
function canBreakGraphemeAt(chars: readonly string[], breakIndex: number): boolean;
```

### graphemeBreaks

```text
function graphemeBreaks(text: string): number[];
```

### graphemeClusters

```text
function graphemeClusters(text: string): string[];
```

### normalizeUnicodeText

```text
function normalizeUnicodeText(text: string, form: UnicodeNormalizationForm): string;
```

### resolveBidi

```text
// Run BiDi processing
function resolveBidi(text: string, options?: BidiOptions): BidiResult;
```

### getBaseDirection

```text
// Determine the base direction of text (P2-P3, skipping isolate content)
function getBaseDirection(text: string): 'ltr' | 'rtl';
```

### getMirrorChar

```text
// Mapping for characters that require mirroring (full BidiMirroring.txt)
function getMirrorChar(cp: number): number;
```

### checkGlyphCoverage

```text
// Checks all text nodes in a RenderDocument and reports characters for which the font has no glyph.
function checkGlyphCoverage(doc: RenderDocument, fonts: Record<string, Font>): GlyphCoverageIssue[];
```

## Type-only exports

### UnicodeNormalizationForm

```text
type UnicodeNormalizationForm = 'NFC' | 'NFD' | 'NFKC' | 'NFKD';
```

### BidiResult

```text
interface BidiResult {
  visualOrder: number[]; // Code point index array in visual order
  levels: Uint8Array; // Embedding level of each character
  paragraphLevel: number; // Base direction of the paragraph
}
```

### BidiOptions

```text
// Options for BiDi processing
interface BidiOptions {
  direction?: 'ltr' | 'rtl' | 'auto'; // Base direction of the paragraph (auto-detected if not specified)
}
```

### GlyphCoverageIssue

```text
// Missing-glyph report
interface GlyphCoverageIssue {
  text: string; // Full text
  fontId: string;
  missingChars: string[]; // Array of missing characters (for display)
  missingCodePoints: number[]; // Array of missing code points
  page: number; // Page number (1-based)
}
```

## Referenced contracts

* [Font](../fonts/face.md)
* [RenderDocument](../render/tree.md)
