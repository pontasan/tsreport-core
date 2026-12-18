---
type: reference
title: "AAT properties, feature metadata and baselines"
description: "Query the face before choosing layout features."
package_version: "1.0.1"
---

# AAT properties, feature metadata and baselines

Query the face before choosing layout features. Use returned feature and selector IDs. Metadata tables can be absent. Resolve glyph-specific anchors and properties on the same face.

[Usage guide](../../advanced/font-files.md) · [Import rules](../lookup.md)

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
  /** Baseline deltas in font units (formats 0 and 1), indexed by baseline class */
  readonly deltas: Int16Array | null;
  /** Standard glyph whose control points define the baselines (formats 2 and 3) */
  readonly stdGlyph: number | null;
  /** Control point numbers per baseline class, 0xFFFF = none (formats 2 and 3) */
  readonly ctlPoints: Uint16Array | null;
  /** Baseline class of the glyph (per-glyph mapping or the default baseline) */
  getBaselineClass(glyphId: number): number;
}
```

### LcarTable

```text
interface LcarTable {
  readonly version: number;
  /** 0 = distance values, 1 = control point numbers */
  readonly format: number;
  /** Caret division values for a ligature glyph */
  getCaretValues(glyphId: number): readonly number[] | null;
}
```

### AcntComponent

```text
interface AcntComponent {
  /** Attachment control point in the primary glyph */
  readonly primaryAttachmentPoint: number;
  /** Accent glyph index */
  readonly secondaryGlyphIndex: number;
  /** Attachment control point in the accent glyph */
  readonly secondaryGlyphAttachmentNumber: number;
}
```

### AcntGlyphAttachment

```text
interface AcntGlyphAttachment {
  /** Base (primary) glyph index the accented glyph is composed from */
  readonly primaryGlyphIndex: number;
  /** Accent components attached to the primary glyph */
  readonly components: readonly AcntComponent[];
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
  /** Glyph whose points represent the metrics */
  readonly glyphIndex: number;
  /** Point number for the horizontal ascent */
  readonly horizontalBefore: number;
  /** Point number for the horizontal descent */
  readonly horizontalAfter: number;
  /** Point number for the horizontal caret head */
  readonly horizontalCaretHead: number;
  /** Point number for the horizontal caret base */
  readonly horizontalCaretBase: number;
  /** Point number for the vertical ascent */
  readonly verticalBefore: number;
  /** Point number for the vertical descent */
  readonly verticalAfter: number;
  /** Point number for the vertical caret head */
  readonly verticalCaretHead: number;
  /** Point number for the vertical caret base */
  readonly verticalCaretBase: number;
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
  /** CID for the glyph, or null when the glyph has no CID */
  getCid(glyphId: number): number | null;
}
```

### PropTable

```text
interface PropTable {
  readonly version: number;
  readonly format: number;
  readonly defaultProperties: number;
  /** 16-bit property word for the glyph (default properties if unlisted) */
  getProperties(glyphId: number): number;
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
  /** Offset-array slots in order; null is the 0xFFFFFFFF no-group sentinel. */
  readonly groupReferences: readonly (number | null)[];
  readonly groups: readonly ZapfGroup[];
  readonly feature: ZapfFeatureInfo | null;
}
```

### ZapfGroup

```text
interface ZapfGroup {
  /** Byte offset from the extraInfo origin. */
  readonly offset: number;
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
  /** Map of metadata entries (tag → UTF-8 value) */
  readonly entries: Map<string, string>;
  /** Map of metadata entries (tag → raw bytes) */
  readonly data: Map<string, Uint8Array>;
  /** Get a metadata value by tag */
  getValue(tag: string): string | null;
  /** Get raw metadata bytes by tag */
  getData(tag: string): Uint8Array | null;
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

### LtagTable

```text
interface LtagTable {
  readonly version: number;
  readonly flags: number;
  /** Language tags in index order (referenced by other tables via index) */
  readonly tags: readonly string[];
  getTag(index: number): string | null;
}
```
