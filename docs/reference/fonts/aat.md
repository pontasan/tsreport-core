---
type: reference
title: "AAT properties, feature metadata and baselines"
description: "AAT selectors, tracking, glyph properties, anchors and baselines."
package_version: "1.0.4"
---

# AAT properties, feature metadata and baselines

Read font.getAatFeatureDescriptions() before selecting IDs. Query anchors and properties using glyph IDs from that face. Optional tables may be absent.

[`tsreport-core`](../lookup.md) · [Inspect and convert font resources](../../advanced/font-files.md)

## Type-only exports

### FeatTable

```text
interface FeatTable {
  readonly features: FeatFeature[];
  getFeature(featureType: number): FeatFeature | null;
}
```

### FeatFeature

```text
interface FeatFeature {
  featureType: number;
  nSettings: number;
  settingTableOffset: number;
  featureFlags: number;
  nameIndex: number;
  selectors: FeatSelector[];
}
```

### FeatSelector

```text
// feat table: Feature Names (Apple AAT) Mapping from featureType + selectors to name table entries
interface FeatSelector {
  selectorValue: number;
  nameIndex: number;
}
```

### TrakTable

```text
interface TrakTable {
  readonly horizData: TrakData | null;
  readonly vertData: TrakData | null;
  getTracking(horizontal: boolean, trackValue: number, pointSize: number): number;
}
```

### TrakData

```text
interface TrakData {
  nTracks: number;
  nSizes: number;
  sizeTable: number[];
  entries: TrakEntry[];
}
```

### TrakEntry

```text
// trak table: Tracking (Apple AAT) Per-size letter spacing adjustment values
interface TrakEntry {
  track: number;
  nameIndex: number;
  values: number[];
}
```

### OpbdTable

```text
interface OpbdTable {
  readonly version: number;
  readonly format: number;
  getOpticalBounds(glyphId: number): OpbdBounds | null;
}
```

### OpbdBounds

```text
// opbd table: Optical Bounds (Apple AAT) Per-glyph optical margin adjustment values
interface OpbdBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
```

### BslnTable

```text
interface BslnTable {
  readonly version: number;
  readonly format: number;
  readonly defaultBaseline: number;
  readonly deltas: Int16Array | null; // Baseline deltas in font units (formats 0 and 1), indexed by baseline class
  readonly stdGlyph: number | null; // Standard glyph whose control points define the baselines (formats 2 and 3)
  readonly ctlPoints: Uint16Array | null; // Control point numbers per baseline class, 0xFFFF = none (formats 2 and 3)
  getBaselineClass(glyphId: number): number; // Baseline class of the glyph (per-glyph mapping or the default baseline)
}
```

### LcarTable

```text
interface LcarTable {
  readonly version: number;
  readonly format: number; // 0 = distance values, 1 = control point numbers
  getCaretValues(glyphId: number): readonly number[] | null; // Caret division values for a ligature glyph
}
```

### AcntComponent

```text
interface AcntComponent {
  readonly primaryAttachmentPoint: number; // Attachment control point in the primary glyph
  readonly secondaryGlyphIndex: number; // Accent glyph index
  readonly secondaryGlyphAttachmentNumber: number; // Attachment control point in the accent glyph
}
```

### AcntGlyphAttachment

```text
interface AcntGlyphAttachment {
  readonly primaryGlyphIndex: number; // Base (primary) glyph index the accented glyph is composed from
  readonly components: readonly AcntComponent[]; // Accent components attached to the primary glyph
}
```

### AcntTable

```text
interface AcntTable {
  readonly version: number;
  readonly firstAccentGlyphIndex: number;
  readonly lastAccentGlyphIndex: number;
  getAttachment(glyphId: number): AcntGlyphAttachment | null;
}
```

### AnkrAnchorPoint

```text
interface AnkrAnchorPoint {
  readonly x: number;
  readonly y: number;
}
```

### AnkrTable

```text
interface AnkrTable {
  readonly version: number;
  readonly flags: number;
  getAnchorPoints(glyphId: number): readonly AnkrAnchorPoint[] | null;
}
```

### FdscDescriptor

```text
interface FdscDescriptor {
  readonly tag: string;
  readonly value: number;
}
```

### FdscTable

```text
interface FdscTable {
  readonly version: number;
  readonly descriptors: readonly FdscDescriptor[];
  getDescriptor(tag: string): number | null;
}
```

### FmtxTable

```text
// fmtx table: Font Metrics (Apple Advanced Typography) Header: version(Fixed 2.0) + glyphIndex(4) + 8 point-number bytes. The named points of the referenced glyph define the font-wide metrics (overriding hhea/vhea values).
interface FmtxTable {
  readonly version: number;
  readonly glyphIndex: number; // Glyph whose points represent the metrics
  readonly horizontalBefore: number; // Point number for the horizontal ascent
  readonly horizontalAfter: number; // Point number for the horizontal descent
  readonly horizontalCaretHead: number; // Point number for the horizontal caret head
  readonly horizontalCaretBase: number; // Point number for the horizontal caret base
  readonly verticalBefore: number; // Point number for the vertical ascent
  readonly verticalAfter: number; // Point number for the vertical descent
  readonly verticalCaretHead: number; // Point number for the vertical caret head
  readonly verticalCaretBase: number; // Point number for the vertical caret base
}
```

### GcidTable

```text
interface GcidTable {
  readonly version: number;
  readonly format: number;
  readonly registry: number;
  readonly registryName: string;
  readonly order: number;
  readonly orderName: string;
  readonly supplementVersion: number;
  readonly count: number;
  getCid(glyphId: number): number | null; // CID for the glyph, or null when the glyph has no CID
}
```

### PropTable

```text
interface PropTable {
  readonly version: number;
  readonly format: number;
  readonly defaultProperties: number;
  getProperties(glyphId: number): number; // 16-bit property word for the glyph (default properties if unlisted)
}
```

### ZapfFeatureInfo

```text
interface ZapfFeatureInfo {
  readonly context: number;
  readonly aatFeatures: readonly {
    featureType: number;
    featureSetting: number;
  }[];
  readonly otTags: readonly string[];
}
```

### ZapfGlyphInfo

```text
interface ZapfGlyphInfo {
  readonly flags: number;
  readonly unicodes: readonly number[];
  readonly identifiers: readonly ZapfIdentifier[];
  readonly groupReferences: readonly (number | null)[]; // Offset-array slots in order; null is the 0xFFFFFFFF no-group sentinel.
  readonly groups: readonly ZapfGroup[];
  readonly feature: ZapfFeatureInfo | null;
}
```

### ZapfGroup

```text
interface ZapfGroup {
  readonly offset: number; // Byte offset from the extraInfo origin.
  readonly subgroups: readonly ZapfSubgroup[];
}
```

### ZapfIdentifier

```text
interface ZapfIdentifier {
  readonly kind: number;
  readonly name: string | null;
  readonly value: number | null;
}
```

### ZapfSubgroup

```text
interface ZapfSubgroup {
  readonly flags: number | null;
  readonly nameIndex: number;
  readonly glyphs: readonly number[];
}
```

### ZapfTable

```text
interface ZapfTable {
  readonly version: number;
  getGlyphInfo(glyphId: number): ZapfGlyphInfo | null;
}
```

### MergGlyphGroup

```text
interface MergGlyphGroup {
  readonly start: number;
  readonly end: number;
  readonly mergeRequired: boolean;
}
```

### MergTable

```text
// OpenType MERG class definitions and pre-antialias merge processing.
interface MergTable {
  readonly version: number;
  readonly mergeClassCount: number;
  getMergeClass(glyphId: number): number;
  getMergeActionByClass(classId1: number, classId2: number): number;
  getMergeAction(glyphId1: number, glyphId2: number): number;
  getMergeGroups(glyphIds: ArrayLike<number>, direction?: 'ltr' | 'rtl'): readonly MergGlyphGroup[];
}
```

### MetaTable

```text
// meta table: font metadata Stores metadata such as design languages and supported languages
interface MetaTable {
  readonly entries: Map<string, string>; // Map of metadata entries (tag → UTF-8 value)
  readonly data: Map<string, Uint8Array>; // Map of metadata entries (tag → raw bytes)
  getValue(tag: string): string | null; // Get a metadata value by tag
  getData(tag: string): Uint8Array | null; // Get raw metadata bytes by tag
}
```

### PcltTable

```text
// PCLT table: PCL 5 compatibility data Font information for HP PCL 5 compatible printers
interface PcltTable {
  readonly version: number;
  readonly fontNumber: number;
  readonly pitch: number;
  readonly xHeight: number;
  readonly style: number;
  readonly typeFamily: number;
  readonly capHeight: number;
  readonly symbolSet: number;
  readonly typeface: string;
  readonly characterComplement: Uint8Array;
  readonly fileName: string;
  readonly strokeWeight: number;
  readonly widthType: number;
  readonly serifStyle: number;
}
```

## Referenced definitions (no direct import)

### LtagTable (local to Font)

```text
interface LtagTable {
  readonly version: number;
  readonly flags: number;
  readonly tags: readonly string[]; // Language tags in index order (referenced by other tables via index)
  getTag(index: number): string | null;
}
```
