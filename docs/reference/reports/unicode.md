---
type: reference
title: "Unicode boundaries, direction and coverage"
description: "Keep source strings in logical order."
package_version: "1.0.1"
---

# Unicode boundaries, direction and coverage

Keep source strings in logical order. Segment user-visible characters before cutting text. Check coverage after layout with the renderer font record.

[Usage guide](../../fonts/setup.md) · [Import rules](../lookup.md)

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
  /** Code point index array in visual order */
  visualOrder: number[];
  /** Embedding level of each character */
  levels: Uint8Array;
  /** Base direction of the paragraph */
  paragraphLevel: number;
}
```

### BidiOptions

```text
// Options for BiDi processing
interface BidiOptions {
  /** Base direction of the paragraph (auto-detected if not specified) */
  direction?: 'ltr' | 'rtl' | 'auto';
}
```

### GlyphCoverageIssue

```text
// Missing-glyph report
interface GlyphCoverageIssue {
  /** Full text */
  text: string;
  /** Font ID */
  fontId: string;
  /** Array of missing characters (for display) */
  missingChars: string[];
  /** Array of missing code points */
  missingCodePoints: number[];
  /** Page number (1-based) */
  page: number;
}
```

## Referenced contracts

* [Font](../fonts/face.md)
* [RenderDocument](../render/tree.md)
