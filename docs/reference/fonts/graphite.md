---
type: reference
title: "Graphite features, glyphs and compression"
description: "GraphiteFeatTable, shaping options, glyph metadata and LZ4 blocks."
package_version: "1.4.0"
---

# Graphite features, glyphs and compression

Select IDs from font.graphiteFeatures before setting ShapeOptions.graphiteFeatures. Preserve slot associations when mapping results to input. Use compressGraphiteTable only for matching table structures.

[`tsreport-core`](../lookup.md) · [Inspect and convert font resources](../../advanced/font-files.md)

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

Class declarations in this section describe instances. They provide no constructors or `instanceof` targets at the package entry.

### GraphiteGlyphMetadata

```text
interface GraphiteGlyphMetadata {
  original: number;
  sourceStart: number;
  sourceEnd: number; // Exclusive input code-point boundary.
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
  startInline?: boolean; // The shaped range starts inside an existing line.
  endInline?: boolean; // The shaped range ends inside an existing line.
  firstCodePoint?: number; // First input code-point index included in width distribution.
  lastCodePoint?: number; // Last input code-point index included in width distribution.
}
```

### SilfTable

```text
interface SilfTable {
  version: number; // Raw 16.16 table version (0x00020000 .. 0x00050000)
  compilerVersion: number; // Compiler version that generated this font (version 3.0+; 0 otherwise)
  subtables: SilfSubtable[];
}
```

### GlocTable

```text
class GlocTable {
  readonly version: number; // Raw 16.16 table version (0x00010000 or 0x00010001)
  readonly flags: number; // bit 0 = long (32-bit) locations, bit 1 = attribIds array present
  readonly numAttribs: number; // Number of attributes
  readonly locations: Uint32Array; // Byte offsets into the Glat table, one per glyph plus a final terminator
  readonly attribIds: Uint16Array | null; // Debug name-table IDs for each attribute (null when stripped)
  constructor(version: number, flags: number, numAttribs: number, locations: Uint32Array, attribIds: Uint16Array | null);
  get isLongFormat(): boolean;
  get hasAttribIds(): boolean;
  get numGlyphs(): number; // Number of glyphs covered by the locations array
}
```

### GlatTable

```text
class GlatTable {
  readonly version: number; // Raw 16.16 table version (0x00010000, 0x00020000 or 0x00030000)
  readonly hasOctaboxes: boolean; // Whether per-glyph octabox metrics precede the attribute runs (version 3)
  constructor(version: number, hasOctaboxes: boolean, reader: BinaryReader, gloc: GlocTable);
  getGlyphAttrs(glyphId: number): GlatGlyphAttrs; // Parses the attribute block of one glyph (Gloc gives the byte range)
  getAttr(glyphId: number, attrNum: number): number; // Returns the value of one glyph attribute. Glyph attributes form a sparse array; attributes not stored in any run have the value 0 per the Graphite engine semantics.
}
```

### SillTable

```text
class SillTable {
  readonly version: number; // Raw 16.16 table version (0x00010000)
  readonly languages: SillLanguage[];
  constructor(version: number, languages: SillLanguage[]);
  getFeatures(langCode: string): SillFeatureSetting[] | null; // Returns the default feature settings for a language code, or null
}
```

### GraphiteFeatTable

```text
class GraphiteFeatTable {
  readonly version: number; // Raw 16.16 table version (0x00010000, 0x00020000 or 0x00020001)
  readonly features: GraphiteFeature[];
  constructor(version: number, features: GraphiteFeature[]);
  getFeature(id: number): GraphiteFeature | null;
}
```

## Referenced definitions (no direct import)

### SilfSubtable (local to SilfTable)

```text
// One independent rendering description
interface SilfSubtable {
  ruleVersion: number; // Stack-machine language version (raw 16.16, version 3.0+; 0 otherwise)
  passOffset: number; // Offset of oPasses[0] relative to the subtable start (version 3.0+; 0 otherwise)
  pseudosOffset: number; // Offset of pseudo maps relative to the subtable start (version 3.0+; 0 otherwise)
  maxGlyphId: number; // Maximum valid glyph ID including line-break and pseudo glyphs
  extraAscent: number;
  extraDescent: number;
  numPasses: number;
  iSubst: number; // Index of the first substitution pass
  iPos: number; // Index of the first positioning pass
  iJust: number; // Index of the first justification pass
  iBidi: number; // Index of the first pass after the bidi pass; 0xFF = no bidi pass
  flags: number; // bit 0 line-end contextuals, bit 1 contextuals, bits 2-4 space contextuals, bit 5 collision pass
  maxPreContext: number;
  maxPostContext: number;
  attrPseudo: number; // Glyph attribute number holding the real glyph ID of a pseudo-glyph
  attrBreakWeight: number;
  attrDirectionality: number;
  attrMirroring: number;
  attrSkipPasses: number;
  jLevels: SilfJustificationLevel[];
  numLigComp: number; // Number of initial glyph attributes representing ligature components
  numUserDefn: number;
  maxCompPerLig: number;
  direction: number;
  attCollisions: number; // First attribute holding collision flags and constraint box
  critFeatures: Uint16Array;
  scriptTags: string[]; // Script tags as 4-character strings
  lbGID: number; // Glyph ID of the line-break pseudo-glyph
  oPasses: Uint32Array; // numPasses + 1 offsets to passes relative to the subtable start
  searchPseudo: number;
  pseudoSelector: number;
  pseudoShift: number;
  pseudoMaps: SilfPseudoMap[];
  classMap: SilfClassMap;
  passes: SilfPass[];
}
```

### GlatGlyphAttrs (local to GlatTable)

```text
// Parsed attribute data for one glyph
interface GlatGlyphAttrs {
  octabox: GlatOctabox | null;
  runs: GlatAttrRun[];
}
```

### SillLanguage (local to SillTable)

```text
interface SillLanguage {
  langCode: string; // ISO-639 language code with trailing NUL padding stripped
  settings: SillFeatureSetting[];
}
```

### SillFeatureSetting (local to SillTable)

```text
interface SillFeatureSetting {
  featureId: number; // Feature ID number (matches an ID in the Graphite Feat table)
  value: number; // Default feature value for this language
}
```

### GraphiteFeature (local to GraphiteFeatTable)

```text
interface GraphiteFeature {
  id: number; // Feature ID number (USHORT in version 1.0, ULONG in 2.0+)
  flags: number; // Bit 0 = this feature is an alias of the previous one (version 2.1)
  label: number; // Name table ID for the feature's UI label
  settings: GraphiteFeatureSetting[];
}
```

### SilfJustificationLevel (local to SilfSubtable)

```text
// Glyph attribute numbers for one justification level
interface SilfJustificationLevel {
  attrStretch: number;
  attrShrink: number;
  attrStep: number;
  attrWeight: number;
  runto: number; // Which level starts the next stage
}
```

### SilfPseudoMap (local to SilfSubtable)

```text
// Unicode codepoint -> pseudo-glyph mapping
interface SilfPseudoMap {
  unicode: number;
  pseudoGlyph: number;
}
```

### SilfClassMap (local to SilfSubtable)

```text
// Replacement classes used by substitution actions
interface SilfClassMap {
  numClass: number;
  numLinear: number;
  offsets: Uint32Array; // numClass + 1 byte offsets from the start of the class map
  linearClasses: Uint16Array[]; // Glyph arrays for the first numLinear classes
  lookupClasses: SilfLookupClass[]; // Lookup structures for classes numLinear .. numClass-1
}
```

### SilfPass (local to SilfSubtable)

```text
interface SilfPass {
  flags: number; // bits 0-2 collision runs, 3-4 kerning collisions, 5 reverse direction
  maxRuleLoop: number;
  maxRuleContext: number;
  maxBackup: number;
  numRules: number;
  fsmOffset: number; // Offset of the FSM (numRows) relative to the start of this pass
  pcCode: number; // Offset to pass constraint code relative to the subtable start (0 = none)
  rcCode: number; // Offset to rule constraint code relative to the subtable start
  aCode: number; // Offset to action code relative to the subtable start
  oDebug: number; // Offset to debug arrays relative to the subtable start (0 = stripped)
  numRows: number; // Number of FSM states
  numTransitional: number; // Number of transitional states (rows of the transition matrix)
  numSuccess: number; // Number of success states
  numColumns: number; // Number of FSM columns
  searchRange: number;
  entrySelector: number;
  rangeShift: number;
  ranges: SilfPassRange[]; // Glyph ID ranges mapping to FSM columns
  oRuleMap: Uint16Array; // numSuccess + 1 offsets into ruleMap; entry i corresponds to state numRows - numSuccess + i
  ruleMap: Uint16Array; // Rule numbers for each success state
  minRulePreContext: number;
  maxRulePreContext: number;
  startStates: Uint16Array; // Start states indexed by available pre-context (maxRulePreContext - minRulePreContext + 1 entries)
  ruleSortKeys: Uint16Array; // Precedence sort key for each rule (length numRules)
  rulePreContext: Uint8Array; // Number of pre-context items for each rule (length numRules)
  collisionThreshold: number;
  passConstraintLength: number; // Length of the pass constraint code block in bytes
  oConstraints: Uint16Array; // numRules + 1 offsets into ruleConstraints for per-rule constraint code
  oActions: Uint16Array; // numRules + 1 offsets into actions for per-rule action code
  stateTransitions: Uint16Array; // FSM transition matrix, numTransitional rows * numColumns, flattened row-major
  passConstraints: Uint8Array; // Pass-level constraint bytecode
  ruleConstraints: Uint8Array; // Rule constraint bytecode (sliced per rule via oConstraints)
  actions: Uint8Array; // Action bytecode (sliced per rule via oActions)
  debug: SilfPassDebug | null; // Debug arrays, null when stripped (oDebug = 0)
}
```

### GlatOctabox (local to GlatGlyphAttrs)

```text
// Octabox metrics for a whole glyph (Glat version 3 with octaboxes flag)
interface GlatOctabox {
  subboxBitmap: number; // Bit set of existing subboxes; bit index = (y * 4) + x
  diagNegMin: number;
  diagNegMax: number;
  diagPosMin: number;
  diagPosMax: number;
  subboxes: GlatSubbox[]; // One entry per set bit in subboxBitmap, in ascending bit order
}
```

### GlatAttrRun (local to GlatGlyphAttrs)

```text
// One run of contiguous glyph attributes
interface GlatAttrRun {
  firstAttr: number; // Attribute number of the first attribute in the run
  values: Int16Array; // Attribute values for firstAttr, firstAttr+1, ...
}
```

### GraphiteFeatureSetting (local to GraphiteFeature)

```text
interface GraphiteFeatureSetting {
  value: number; // Feature setting value
  label: number; // Name table ID for the setting's UI label
}
```

### SilfLookupClass (local to SilfClassMap)

```text
// Fast binary-search lookup class (glyph ID -> index)
interface SilfLookupClass {
  numIds: number;
  searchRange: number;
  entrySelector: number;
  rangeShift: number;
  glyphIds: Uint16Array; // Glyph IDs in ascending order
  indices: Uint16Array; // Index in the original ordered list for each glyph ID
}
```

### SilfPassRange (local to SilfPass)

```text
// Contiguous glyph ID range mapping to an FSM column
interface SilfPassRange {
  firstId: number;
  lastId: number;
  colId: number;
}
```

### SilfPassDebug (local to SilfPass)

```text
// Debug name-table indices (present only when oDebug is non-zero)
interface SilfPassDebug {
  dActions: Uint16Array; // Name index for each action (length numRules)
  dStates: Uint16Array; // Name index for each intermediate FSM state (length numRows - numRules)
  dCols: Uint16Array; // Name index for each state (length numRows)
}
```

### GlatSubbox (local to GlatOctabox)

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
