---
type: reference
title: "Graphite features, glyphs and compression"
description: "Select IDs from the face feature table and pass graphiteFeatures during shaping."
package_version: "1.0.3"
---

# Graphite features, glyphs and compression

Select IDs from the face feature table and pass graphiteFeatures during shaping. Preserve slot associations when mapping results to input. Use the Graphite-specific wrapper only for matching table structures.

[Usage guide](../../advanced/font-files.md) · [Import rules](../lookup.md)

## Runtime exports

### compressLz4Block

```text
// Encodes a byte array as one valid raw LZ4 block.
function compressLz4Block(data: Uint8Array): Uint8Array;
```

### decompressLz4Block

```text
function decompressLz4Block(src: Uint8Array, dst: Uint8Array, dstOffset: number): number;
```

### compressGraphiteTable

```text
// Wraps an uncompressed Silf 5 or Glat 3 table in Graphite LZ4 scheme 1.
function compressGraphiteTable(data: Uint8Array, table: 'Glat' | 'Silf'): Uint8Array;
```

## Type-only exports

### GraphiteGlyphMetadata

```text
interface GraphiteGlyphMetadata {
  original: number;
  sourceStart: number;
  /** Exclusive input code-point boundary. */
  sourceEnd: number;
  associationBefore: number;
  associationAfter: number;
  breakWeight: number;
  insertBefore: boolean;
  bidiLevel: number;
  attachmentParent: number;
  pseudoGlyphId: number | null;
  substituted: boolean;
  justification: number;
  userAttributes: readonly number[];
}
```

### GraphiteJustificationOptions

```text
// Graphite line-justification parameters, expressed in font design units.
interface GraphiteJustificationOptions {
  width: number;
  /** The shaped range starts inside an existing line. */
  startInline?: boolean;
  /** The shaped range ends inside an existing line. */
  endInline?: boolean;
  /** First input code-point index included in width distribution. */
  firstCodePoint?: number;
  /** Last input code-point index included in width distribution. */
  lastCodePoint?: number;
}
```

### SilfTable

```text
interface SilfTable {
  /** Raw 16.16 table version (0x00020000 .. 0x00050000) */
  version: number;
  /** Compiler version that generated this font (version 3.0+; 0 otherwise) */
  compilerVersion: number;
  subtables: SilfSubtable[];
}
```

### GlocTable

```text
class GlocTable {
  /** Raw 16.16 table version (0x00010000 or 0x00010001) */
  readonly version: number;
  /** bit 0 = long (32-bit) locations, bit 1 = attribIds array present */
  readonly flags: number;
  /** Number of attributes */
  readonly numAttribs: number;
  /** Byte offsets into the Glat table, one per glyph plus a final terminator */
  readonly locations: Uint32Array;
  /** Debug name-table IDs for each attribute (null when stripped) */
  readonly attribIds: Uint16Array | null;
  constructor(version: number, flags: number, numAttribs: number, locations: Uint32Array, attribIds: Uint16Array | null);
  get isLongFormat(): boolean;
  get hasAttribIds(): boolean;
  /** Number of glyphs covered by the locations array */
  get numGlyphs(): number;
}
```

### GlatTable

```text
class GlatTable {
  /** Raw 16.16 table version (0x00010000, 0x00020000 or 0x00030000) */
  readonly version: number;
  /** Whether per-glyph octabox metrics precede the attribute runs (version 3) */
  readonly hasOctaboxes: boolean;
  constructor(version: number, hasOctaboxes: boolean, reader: BinaryReader, gloc: GlocTable);
  /** Parses the attribute block of one glyph (Gloc gives the byte range) */
  getGlyphAttrs(glyphId: number): GlatGlyphAttrs;
  /** Returns the value of one glyph attribute. Glyph attributes form a sparse array; attributes not stored in any run have the value 0 per the Graphite engine semantics. */
  getAttr(glyphId: number, attrNum: number): number;
}
```

### SillTable

```text
class SillTable {
  /** Raw 16.16 table version (0x00010000) */
  readonly version: number;
  readonly languages: SillLanguage[];
  constructor(version: number, languages: SillLanguage[]);
  /** Returns the default feature settings for a language code, or null */
  getFeatures(langCode: string): SillFeatureSetting[] | null;
}
```

### GraphiteFeatTable

```text
class GraphiteFeatTable {
  /** Raw 16.16 table version (0x00010000, 0x00020000 or 0x00020001) */
  readonly version: number;
  readonly features: GraphiteFeature[];
  constructor(version: number, features: GraphiteFeature[]);
  getFeature(id: number): GraphiteFeature | null;
}
```

## Referenced definitions (no direct import)

### SilfSubtable

```text
// One independent rendering description
interface SilfSubtable {
  /** Stack-machine language version (raw 16.16, version 3.0+; 0 otherwise) */
  ruleVersion: number;
  /** Offset of oPasses[0] relative to the subtable start (version 3.0+; 0 otherwise) */
  passOffset: number;
  /** Offset of pseudo maps relative to the subtable start (version 3.0+; 0 otherwise) */
  pseudosOffset: number;
  /** Maximum valid glyph ID including line-break and pseudo glyphs */
  maxGlyphId: number;
  extraAscent: number;
  extraDescent: number;
  numPasses: number;
  /** Index of the first substitution pass */
  iSubst: number;
  /** Index of the first positioning pass */
  iPos: number;
  /** Index of the first justification pass */
  iJust: number;
  /** Index of the first pass after the bidi pass; 0xFF = no bidi pass */
  iBidi: number;
  /** bit 0 line-end contextuals, bit 1 contextuals, bits 2-4 space contextuals, bit 5 collision pass */
  flags: number;
  maxPreContext: number;
  maxPostContext: number;
  /** Glyph attribute number holding the real glyph ID of a pseudo-glyph */
  attrPseudo: number;
  attrBreakWeight: number;
  attrDirectionality: number;
  attrMirroring: number;
  attrSkipPasses: number;
  jLevels: SilfJustificationLevel[];
  /** Number of initial glyph attributes representing ligature components */
  numLigComp: number;
  numUserDefn: number;
  maxCompPerLig: number;
  direction: number;
  /** First attribute holding collision flags and constraint box */
  attCollisions: number;
  critFeatures: Uint16Array;
  /** Script tags as 4-character strings */
  scriptTags: string[];
  /** Glyph ID of the line-break pseudo-glyph */
  lbGID: number;
  /** numPasses + 1 offsets to passes relative to the subtable start */
  oPasses: Uint32Array;
  searchPseudo: number;
  pseudoSelector: number;
  pseudoShift: number;
  pseudoMaps: SilfPseudoMap[];
  classMap: SilfClassMap;
  passes: SilfPass[];
}
```

### GlatGlyphAttrs

```text
// Parsed attribute data for one glyph
interface GlatGlyphAttrs {
  octabox: GlatOctabox | null;
  runs: GlatAttrRun[];
}
```

### SillLanguage

```text
interface SillLanguage {
  /** ISO-639 language code with trailing NUL padding stripped */
  langCode: string;
  settings: SillFeatureSetting[];
}
```

### SillFeatureSetting

```text
interface SillFeatureSetting {
  /** Feature ID number (matches an ID in the Graphite Feat table) */
  featureId: number;
  /** Default feature value for this language */
  value: number;
}
```

### GraphiteFeature

```text
interface GraphiteFeature {
  /** Feature ID number (USHORT in version 1.0, ULONG in 2.0+) */
  id: number;
  /** Bit 0 = this feature is an alias of the previous one (version 2.1) */
  flags: number;
  /** Name table ID for the feature's UI label */
  label: number;
  settings: GraphiteFeatureSetting[];
}
```

### SilfJustificationLevel

```text
// Glyph attribute numbers for one justification level
interface SilfJustificationLevel {
  attrStretch: number;
  attrShrink: number;
  attrStep: number;
  attrWeight: number;
  /** Which level starts the next stage */
  runto: number;
}
```

### SilfPseudoMap

```text
// Unicode codepoint -> pseudo-glyph mapping
interface SilfPseudoMap {
  unicode: number;
  pseudoGlyph: number;
}
```

### SilfClassMap

```text
// Replacement classes used by substitution actions
interface SilfClassMap {
  numClass: number;
  numLinear: number;
  /** numClass + 1 byte offsets from the start of the class map */
  offsets: Uint32Array;
  /** Glyph arrays for the first numLinear classes */
  linearClasses: Uint16Array[];
  /** Lookup structures for classes numLinear .. numClass-1 */
  lookupClasses: SilfLookupClass[];
}
```

### SilfPass

```text
interface SilfPass {
  /** bits 0-2 collision runs, 3-4 kerning collisions, 5 reverse direction */
  flags: number;
  maxRuleLoop: number;
  maxRuleContext: number;
  maxBackup: number;
  numRules: number;
  /** Offset of the FSM (numRows) relative to the start of this pass */
  fsmOffset: number;
  /** Offset to pass constraint code relative to the subtable start (0 = none) */
  pcCode: number;
  /** Offset to rule constraint code relative to the subtable start */
  rcCode: number;
  /** Offset to action code relative to the subtable start */
  aCode: number;
  /** Offset to debug arrays relative to the subtable start (0 = stripped) */
  oDebug: number;
  /** Number of FSM states */
  numRows: number;
  /** Number of transitional states (rows of the transition matrix) */
  numTransitional: number;
  /** Number of success states */
  numSuccess: number;
  /** Number of FSM columns */
  numColumns: number;
  searchRange: number;
  entrySelector: number;
  rangeShift: number;
  /** Glyph ID ranges mapping to FSM columns */
  ranges: SilfPassRange[];
  /** numSuccess + 1 offsets into ruleMap; entry i corresponds to state numRows - numSuccess + i */
  oRuleMap: Uint16Array;
  /** Rule numbers for each success state */
  ruleMap: Uint16Array;
  minRulePreContext: number;
  maxRulePreContext: number;
  /** Start states indexed by available pre-context (maxRulePreContext - minRulePreContext + 1 entries) */
  startStates: Uint16Array;
  /** Precedence sort key for each rule (length numRules) */
  ruleSortKeys: Uint16Array;
  /** Number of pre-context items for each rule (length numRules) */
  rulePreContext: Uint8Array;
  collisionThreshold: number;
  /** Length of the pass constraint code block in bytes */
  passConstraintLength: number;
  /** numRules + 1 offsets into ruleConstraints for per-rule constraint code */
  oConstraints: Uint16Array;
  /** numRules + 1 offsets into actions for per-rule action code */
  oActions: Uint16Array;
  /** FSM transition matrix, numTransitional rows * numColumns, flattened row-major */
  stateTransitions: Uint16Array;
  /** Pass-level constraint bytecode */
  passConstraints: Uint8Array;
  /** Rule constraint bytecode (sliced per rule via oConstraints) */
  ruleConstraints: Uint8Array;
  /** Action bytecode (sliced per rule via oActions) */
  actions: Uint8Array;
  /** Debug arrays, null when stripped (oDebug = 0) */
  debug: SilfPassDebug | null;
}
```

### GlatOctabox

```text
// Octabox metrics for a whole glyph (Glat version 3 with octaboxes flag)
interface GlatOctabox {
  /** Bit set of existing subboxes; bit index = (y * 4) + x */
  subboxBitmap: number;
  diagNegMin: number;
  diagNegMax: number;
  diagPosMin: number;
  diagPosMax: number;
  /** One entry per set bit in subboxBitmap, in ascending bit order */
  subboxes: GlatSubbox[];
}
```

### GlatAttrRun

```text
// One run of contiguous glyph attributes
interface GlatAttrRun {
  /** Attribute number of the first attribute in the run */
  firstAttr: number;
  /** Attribute values for firstAttr, firstAttr+1, ... */
  values: Int16Array;
}
```

### GraphiteFeatureSetting

```text
interface GraphiteFeatureSetting {
  /** Feature setting value */
  value: number;
  /** Name table ID for the setting's UI label */
  label: number;
}
```

### SilfLookupClass

```text
// Fast binary-search lookup class (glyph ID -> index)
interface SilfLookupClass {
  numIds: number;
  searchRange: number;
  entrySelector: number;
  rangeShift: number;
  /** Glyph IDs in ascending order */
  glyphIds: Uint16Array;
  /** Index in the original ordered list for each glyph ID */
  indices: Uint16Array;
}
```

### SilfPassRange

```text
// Contiguous glyph ID range mapping to an FSM column
interface SilfPassRange {
  firstId: number;
  lastId: number;
  colId: number;
}
```

### SilfPassDebug

```text
// Debug name-table indices (present only when oDebug is non-zero)
interface SilfPassDebug {
  /** Name index for each action (length numRules) */
  dActions: Uint16Array;
  /** Name index for each intermediate FSM state (length numRows - numRules) */
  dStates: Uint16Array;
  /** Name index for each state (length numRows) */
  dCols: Uint16Array;
}
```

### GlatSubbox

```text
// Octabox approximation for one cell of the 4x4 subbox grid
interface GlatSubbox {
  left: number;
  right: number;
  bottom: number;
  top: number;
  diagNegMin: number;
  diagNegMax: number;
  diagPosMin: number;
  diagPosMax: number;
}
```

## Referenced contracts

* [BinaryReader](../assets/binary.md)
