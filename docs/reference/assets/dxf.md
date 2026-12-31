---
type: reference
title: "Read, edit, render and convert DXF drawings"
description: "Ordered groups, drawing creation, ASCII and binary files, legacy encodings, PDF/SVG/Canvas rendering, PDF to DXF conversion and Slide archives."
package_version: "1.4.0"
---

# Read, edit, render and convert DXF drawings

[`tsreport-core`](../lookup.md)

Added in 1.1.0. Import from `tsreport-core`, `tsreport-core/browser` or `tsreport-core/node`. The API is synchronous and operates on in-memory data without filesystem I/O, covering ASCII and binary DXF read/write, vector rendering to PDF, SVG and HTML5 Canvas (including direct `ImageDef` vector asset rendering), analytical PDF and `RenderDocument` to DXF conversion, and AutoCAD Slide (`.sld` / `.slb`) archives.

## Create a drawing

```ts
import { createDxf, writeDxf, readDxf, dxfRecords, dxfPoint } from 'tsreport-core'

const doc = createDxf({
  units: 4,
  layers: [{ name: 'Outline', color: 3 }],
  blocks: [{ name: 'Hole', entities: [{ type: 'CIRCLE', center: [0, 0], radius: 2 }] }],
  entities: [
    { type: 'LINE', layer: 'Outline', start: [0, 0], end: [50, 0] },
    { type: 'INSERT', name: 'Hole', position: [20, 15] },
  ],
  paperSpace: [{ type: 'TEXT', text: 'A-01', position: [10, 10], height: 3 }],
})
const data = writeDxf(doc, { format: 'binary' })
const line = dxfRecords(readDxf(data))[0]!
const endpoint = dxfPoint(line, 11) // [50, 0, 0]
```

* The default is ASCII AC1032. `units: 4` declares millimeters. Coordinates are in drawing units. No rescaling, axis reversal, block expansion or coordinate-system conversion occurs. Use degrees for ARC angles and rotations, radians for ELLIPSE parameters.
* `createDxf` allocates handles, model and paper records where applicable, referenced layers and application IDs. Supply block definitions explicitly. Circular and missing INSERT references fail. Give each attribute its own position in the insertion coordinate system. `dxfSequences` groups INSERT with ATTRIB and POLYLINE with VERTEX through SEQEND.
* New drawings support the versions in `DxfVersion`. Use AC1012 or later for MTEXT, ELLIPSE, RAY, XLINE, MLINE and SPLINE, AC1014 for LWPOLYLINE and HATCH, AC1015 for MPOLYGON, insertion units and line weights, AC1018 for true color, gradients and MESH, AC1021 for HELIX. Choose the target version before creation. Changing `$ACADVER` alone cannot migrate drawing content.

## Inspect and edit basic geometry

```ts
import { createDxf, dxfRecords, dxfPrimitive, dxfPrimitiveBounds, dxfPrimitivePoint, setDxfPrimitives, writeDxf } from 'tsreport-core'

const doc = createDxf({ entities: [
  { type: 'ARC', center: [1, 2], radius: 2, startAngle: 300, endAngle: 60 }
] })
const record = dxfRecords(doc)[0]!
const arc = dxfPrimitive(record)
if (arc.type !== 'ARC') throw new Error('Expected an arc')
const middle = dxfPrimitivePoint(arc, 0.5) // approximately [3, 2, 0]
const updated = { ...arc, radius: 4 }
const bounds = dxfPrimitiveBounds(updated)
setDxfPrimitives(doc, [{ record, primitive: updated }])
const bytes = writeDxf(doc, { format: 'binary' })
```

* Call `dxfPrimitive` on POINT, LINE, RAY, XLINE, ARC, CIRCLE, ELLIPSE, 3DFACE, SOLID or TRACE. Read layer, color and handle separately. `dxfPrimitiveFields(p, version)` emits geometry groups in canonical order, including subclass markers from AC1012. It keeps missing Z components and stored measurements even when invalid. Use the original document to retain field order.
* `dxfPrimitiveIssues` identifies degenerate and nonstandard geometry. New drawing and edit operations require positive radii, nonzero directions and ellipse ratios in (0, 1]. They normalize construction directions, fill omitted Z with zero and repeat a triangle's third vertex. A zero-length line remains writable. Apply `dxfNormalizeEllipse` explicitly to exchange reversed axes while preserving the swept curve.
* `dxfPrimitivePoint(p, t, matrix)` takes a fraction from 0 through 1 for finite curves. RAY and XLINE take distance in drawing units before placement. Only XLINE accepts negative distance. POINT returns its position. CIRCLE and ARC centers, SOLID and TRACE vertices are object coordinates. ELLIPSE uses a world center and relative major axis. Pass a block placement matrix for the final world result.
* `dxfFaceEdges` returns four world-space edges in perimeter order. A triangular face includes a zero-length edge. Bit values 1, 2, 4 and 8 hide successive 3DFACE edges. `dxfPrimitiveBounds` includes signed thickness and curve extrema after placement. RAY and XLINE can return infinite bounds. It excludes line weight and point display symbols.
* Submit same-type edits together from a single document snapshot. Unchanged geometry retains its original groups. A change replaces the geometry, keeps common properties and XDATA and clears cached entity graphics. Refresh records after editing. Update associated measurements and dependent blocks separately.

## Define line patterns, layers and blocks

```ts
import {
  createDxf, dxfRecords, dxfLineType, dxfLineTypeLength, dxfBlockRecord,
  setDxfSymbols, setDxfBlockProperties, writeDxf
} from 'tsreport-core'

const doc = createDxf({
  blocks: [{ name: 'Mark', record: { units: 4 }, entities: [
    { type: 'CIRCLE', center: [0, 0], radius: 2 }
  ] }],
  entities: [{ type: 'INSERT', name: 'Mark', position: [4, 5], layer: 'Guide' }]
})
setDxfSymbols(doc, {
  lineTypes: [{ name: 'Code', elements: [
    { length: 3 },
    { length: -2, style: 'STANDARD', text: 'A', scale: 0.6, rotation: 0, offsetX: -1 }
  ] }],
  layers: [{ name: 'Guide', color: 3, lineType: 'Code', plot: false }],
  applications: [{ name: 'PART_DATA' }]
})
const rows = dxfRecords(doc, 'TABLES')
const line = rows.find(r => r.type === 'LTYPE' && dxfLineType(r).name === 'Code')!
const period = dxfLineTypeLength(dxfLineType(line)) // 5
const mark = rows.find(r => r.type === 'BLOCK_RECORD' && dxfBlockRecord(r).name === 'Mark')!
setDxfBlockProperties(doc, mark, { explodable: false, uniformScale: true })
const bytes = writeDxf(doc, { format: 'binary' })
```

* Use the same `lineTypes`, `applications`, `layers` and `textStyles` options in `createDxf`. `setDxfSymbols` adds or replaces complete definitions by case-insensitive name in existing tables. Changes in one call share new style handles. Existing rows keep handles, owner links, control groups and unrelated application data. Pass a complete definition including properties to retain. Refresh records after a batch. Renaming and deletion are separate operations.
* Line element lengths are positive for dashes, negative for spaces and zero for dots. `length` on the pattern is its declared period. Omit it to sum absolute element lengths. `dxfLineTypeLength` computes that sum independently of the declaration. Use `flags` bit 1 for absolute rotation, 2 for text and 4 for a shape. Supply `rotation` in radians. Complex patterns require AC1012 and a `style` specifying the text style name or shape file.
* To copy a complex pattern, use `dxfLinkedLineType(record, dxfRecords(source, 'TABLES'))` and supply the required STYLE rows at the destination. It matches text by name and shapes by file. `dxfLineTypeFields` instead uses explicit `styleHandle` values for writing raw row fields. The field writers for APPID, LAYER, LTYPE and BLOCK_RECORD omit the common table record prefix.
* Negative layer color means off. Flag bits 1, 2 and 4 represent frozen, frozen in new viewports and locked. Color zero is preserved by `dxfLayerFields` but rejected for new registrations. `dxfLayerTransparency` reads the packed XDATA value. Plot style, material and visual style handles must already be valid in the target document. Cross-file copying does not transfer those objects.
* `dxfBlockBoundary` reads BLOCK, ENDBLK and SEQEND, including incomplete source markers. `dxfBlockBoundaryGroups` emits the whole marker. A block may specify `beginStyle`, `endStyle`, `description`, `flags`, `path`, `xdata` and `record`. Use flag 4 for an external reference. The library stores its path without loading the file. Set `sequenceEnd` on a POLYLINE or on an INSERT with attributes for the final marker's style.
* `dxfBlockRecord` includes layout, preview, insertion units, flags, explicit inverse references and XDATA. Use `dxfBlockUnitData` for historical unit metadata. `dxfBlockReferences(record, dxfHandles(doc))` inspects listed references only. It distinguishes null, missing, unmatched and matching targets. The list is optional and is not maintained on entity edits.
* `setDxfBlockProperties` changes units, explosion and uniform scaling flags, or preview bytes. Flags require AC1021. Set `preview: null` to remove a preview. A zero-length byte array retains an empty preview. This operation does not rescale block geometry or regenerate thumbnails.

## Read and change drawing text

```ts
import {
  createDxf, dxfAttributeBindings, dxfBlocks, dxfRecords, dxfSequences,
  dxfTextEntity, dxfTextAnchors, setDxfTextEntities, writeDxf
} from 'tsreport-core'

const doc = createDxf({
  textStyles: [{
    name: 'Label', flags: 0, fixedHeight: 0, widthFactor: 1, oblique: 0,
    generation: 0, lastHeight: 2, font: 'label.shx', bigFont: ''
  }],
  blocks: [{ name: 'Part', entities: [
    { type: 'ATTDEF', tag: 'ID', prompt: 'Code', text: '', height: 2, position: [1, 1], style: 'Label' }
  ] }],
  entities: [
    { type: 'INSERT', name: 'Part', position: [10, 5], attributes: [
      { tag: 'ID', text: 'A1', height: 2, position: [11, 6], style: 'Label', locked: true }
    ] },
    { type: 'MTEXT', position: [0, 20], height: 2, width: 30, text: 'First\\PSecond' }
  ]
})
const part = dxfBlocks(doc).find(b => b.name === 'Part')!
const insert = dxfSequences(dxfRecords(doc))[0]!
const record = dxfAttributeBindings(part, insert)[0]!.attribute!
const value = dxfTextEntity(record)
if (value.type !== 'ATTRIB') throw new Error('Expected ATTRIB')
const anchors = dxfTextAnchors(value)
setDxfTextEntities(doc, [{ record, entity: { ...value, text: 'A2' } }])
const updated = writeDxf(doc)
```

* `dxfText` returns the stored string, joining MTEXT chunks. Inline formatting stays in the value. `dxfTextEntity` reads TEXT, MTEXT, ATTDEF or ATTRIB. `dxfTextEntityFields` outputs their fields without the entity header or application data. It retains source chunks when the text matches. New drawings split MTEXT using the target encoding.
* For TEXT, ATTDEF and ATTRIB, store `position` and `alignment` in object coordinates. Supply `alignment` for nonzero justification. Horizontal 3 and 5 require baseline alignment and use both points. `dxfTextAnchors` returns the world reference points, optionally placed by a matrix. It does not calculate glyph bounds. `generation` bits 2 and 4 indicate horizontal and vertical mirroring.
* Match a block to one INSERT sequence. `dxfAttributeBindings` pairs repeated tags in declaration order ignoring case and reports constants, missing values and unmatched instances. Set the attribute's own extrusion and position. The instance already includes the INSERT placement. `attributeVersion` and `locked` are distinct fields. `extension` describes the optional Xrecord. `multiline` holds an embedded MTEXT for AC1032. Supply valid secondary handles separately.
* MTEXT stores a world insertion point. `direction` is the local X axis. `rotation` retains the group 50 value and `rotationLast` records which orientation came last. `width` can be absent. Keep `actualWidth` and `actualHeight` only if their measurements are valid. For `background`, set flags, index, optional color entries 420 through 439, scale and transparency. Preserve explicit indices when the text and entity have different colors.
* Use `embedded` for AC1032 column data with the repeated insertion point, reference width, defined height and measured extents. Supply one height per manual dynamic column. `columns` stores the group 75 form. `dxfMTextXData` reads earlier application data for columns, links, border handles, line spacing and defined height. `dxfMTextColumnRecords(record, dxfHandles(doc))` returns the primary record followed by its linked columns. `dxfMTextXDataFields` writes a separate application group for use in `extra`. Remap handles before copying it to another file.
* `textStyles` defines STYLE rows. Override STANDARD by name. A shape style uses flag 1 and a shape file. `dxfTextStyle` reads a STYLE record and `dxfTextStyleFields` writes the row after the subclass markers. Typeface metadata is separate from file names. Font files are neither embedded nor loaded.
* Apply same-type replacements in one `setDxfTextEntities` call using current records. This edits individual records, including in blocks. Refresh records afterward. It keeps common data and XDATA, drops stale proxy graphics and leaves linked content unchanged. Recalculate measurements and secondary columns separately. Use `setDxfTableText` for cells and `setDxfFieldResult` for fields.

## Rebuild structured geometry

```ts
import { createDxf, dxfHatch, dxfMesh, dxfRecords, setDxfVariable } from 'tsreport-core'

const drawing = createDxf({ entities: [
  { type: 'HATCH', paths: [{ flags: 1, edges: [
    { kind: 'arc', center: [2, 3], radius: 2, startAngle: 0, endAngle: 360, ccw: true },
  ] }] },
  { type: 'MESH', vertices: [[0, 0, 0], [2, 0, 0], [0, 2, 1]], faces: [[0, 1, 2]] },
] })
setDxfVariable(drawing, '$EXTMIN', [0, 0, 0])
const [fill, surface] = dxfRecords(drawing)
const boundary = dxfHatch(fill!).paths[0]!
const triangle = dxfMesh(surface!).faces[0]!
```

* `dxfHatch` reads HATCH and MPOLYGON. Supply either simple HATCH `loops` or detailed `paths`. A path contains vertices with optional bulge, or ordered line, arc, ellipse and spline edges. Preserve separate path flags, orientation, fit points and source handles. Use object coordinates. Hatch edge and pattern angles use degrees. Gradient angles use radians. Supply pattern lines in their final drawing coordinates. A positive dash draws a segment, zero draws a dot and a negative length leaves a gap. Supply two stops for an active gradient. Use `active: false` to keep inactive color stops or `solid: true` to preserve an inactive pattern on a solid.
* `dxfMesh` reads subdivision mesh data after the subclass marker. Use zero-based vertex indices. Every face needs at least three indices. If supplying creases, give one per edge. Subentity property bodies remain ordered groups. The writer computes vertex counts, face-list length, edge counts and override count.
* These readers return shape data. Preserve common attributes, extension data, owner and references separately when copying to a new drawing. The writer stores the input geometry. Keep external handles current unless the API explicitly binds a destination key. Close edge gaps, regenerate linked geometry and recalculate extents before writing.
* `dxfClasses` reads class declarations and `dxfClassGroups` encodes a declaration with its marker. `createDxf` registers mesh and polygon classes and accepts custom `classes`. Instance counts include definitions inside blocks, model space and paper space. Supply counts only for AC1018 or later.
* `dxfVariable` reads a standard header scalar or coordinate tuple. An absent known variable returns `undefined`. `setDxfVariable` checks the code and value type before writing. Some older coordinate variables have only two components. Group 280 uses numbers and 290 uses booleans. Existing recognized wire types take priority. For application-specific variables or other encodings, use `dxfHeader` and `setDxfHeader`. The typed API checks representation, leaving units, value domains and version-specific availability to the caller.

## Compound curves and polylines

```ts
import { createDxf, dxfRecords, dxfSequences, dxfPolyline, dxfSpline, dxfSplinePoint } from 'tsreport-core'

const doc = createDxf({ entities: [
  { type: 'POLYLINE', kind: 'polyface', vertices: [[0, 0], [1, 0], [1, 1]], faces: [[1, -2, 3]] },
  { type: 'SPLINE', degree: 2, knots: [2, 2, 2, 5, 5, 5],
    controlPoints: [[1, 0], [1, 1], [0, 1]], weights: [1, Math.SQRT1_2, 1] },
] })
const [mesh, curve] = dxfSequences(dxfRecords(doc))
const faces = dxfPolyline(mesh!).faces
const midpoint = dxfSplinePoint(dxfSpline(curve!.header), 3.5)
```

* Pass a full `dxfSequences` item to `dxfPolyline`. Choose `kind` explicitly for a 2D polyline with XYZ coordinates. Omission infers 3D when any Z is supplied. Optional `vertexData` has one entry per coordinate, including widths, flags, tangent angle in degrees, identifier and bulge. Keep the elevation separate from the legacy dummy `headerXY`. Coordinates use OCS for 2D and WCS for 3D. Mesh grids use `m` and `n`. For polyfaces, index from 1 and use a negative index to hide the outgoing edge. A zero ends the list. Each face record holds up to four indices. Counts are recomputed from the actual vertices and faces.
* `dxfLightweightPolyline` returns the header and vertices. `dxfVertices` returns only the vertices. A bulge belongs to the segment starting at that vertex, including the last segment of a closed path. Call `dxfBulgePoint(a, b, bulge, fraction)` for the XY position in object coordinates at an arc length fraction from 0 to 1. Zero bulge gives a line. Positive bulge turns counterclockwise.
* `dxfSplinePoint` uses the knot parameter from `knots[degree]` through `knots[controlPoints.length]`. Weights apply to corresponding control points. Fit-only data can be stored and read. Evaluation requires a control frame. `dxfHelix` keeps the embedded spline separate from the axis, turns, handedness and constraint. Editing either does not recompute the other.
* Supply `mlineStyles` to `createDxf` and use a matching `style` name on each MLINE. Creation and append resolve the destination handle. Append requires the named dictionary entry to exist. Each vertex needs the style's element count in order, including parameters and optional fill distances. `dxfMlineFields` encodes an existing reference directly and requires `styleHandle`. `dxfShape` preserves a named shape reference and placement. Supply external shape definitions separately when displaying it.

## Dimensions, leaders and tolerance

```ts
import {
  createDxf, dxfDimension, dxfDimensionMeasurement, dxfDimensionScale,
  dxfDimensionSetting, dxfRecords,
} from 'tsreport-core'

const drawing = createDxf({
  dimensionStyles: [{ name: 'Scaled', settings: [dxfDimensionSetting('DIMLFAC', 25.4)] }],
  entities: [{
    type: 'DIMENSION', kind: 'aligned', style: 'Scaled',
    definition: [3, 5, 0], textPosition: [1.5, 3, 0],
    first: [0, 0, 0], second: [3, 4, 0],
  }],
})
const record = dxfRecords(drawing)[0]!
const dim = dxfDimension(record)
const length = dxfDimensionMeasurement(dim) // 5 drawing units
const scaled = dxfDimensionMeasurement(dim, dxfDimensionScale(drawing, record)) // 127
```

* Use `dxfDimension` with DIMENSION, ARC_DIMENSION and LARGE_RADIAL_DIMENSION. The discriminant `kind` selects the definition points. The definition and extension points are WCS coordinates. The text midpoint and the two-line angular arc marker use OCS. Group 70 high bits are `flags`. Use `axis` for ordinate direction. A null flag value preserves an absent group 70 on a linear record.
* The calculation projects onto the dimension plane and ignores `storedMeasurement` and `text`. The source may supply a stale, uninitialized or absent group 42. Results for angular dimensions are radians. Rotations and horizontal direction are degrees. Arc-length parameters are radians. A zero-length ray cannot define an angle. A single space suppresses displayed text. An empty value or `<>` selects the measured text. No formatted label or dimension picture is synthesized.
* `dxfDimensionStyle` extracts the name and ordered settings from a DIMSTYLE record. `dxfDimensionStyleFields` emits the group 2 name and settings. Use `dxfDimensionSetting` to build a setting from its variable name and supply the target version for legacy arrowhead names. For `dxfDimensionScale`, a local DIMLFAC override takes precedence over the named style. A negative scale applies to paper space only. `dxfDimensionOverrides` and `dxfDimensionOverrideGroups` operate on the DSTYLE list. Preserve unrelated XDATA when editing.
* For an explicit dimension picture, add an anonymous block such as `*D1` to `blocks` and use its name in `block`. Include its actual line, text and arrow geometry. Keep picture geometry, measured values, style references and entity handles consistent when editing.
* `dxfLeader` and `dxfTolerance` read single leaders and geometric tolerance frames. Use `dxfMultiLeader` for nested contexts, content, nodes, lines and breaks. The corresponding Fields functions emit subclass groups only. Preserve ownership and common fields separately. The structured multileader parser accepts its defined field order. Use the original groups to preserve application-specific fields and layouts.

## Associate dimensions and inspect leader overrides

```ts
import {
  createDxf, dxfRecords, dxfValue, dxfHandles, appendDxfDimensionAssociation,
  dxfResolveDimensionAssociation, setDxfPrimitives, refreshDxfDimension
} from 'tsreport-core'

const doc = createDxf({ entities: [
  { type: 'LINE', start: [0, 0], end: [5, 0] },
  { type: 'DIMENSION', kind: 'aligned', definition: [0, 2], textPosition: [2, 2],
    first: [0, 0], second: [5, 0] }
] })
const [edge, dim] = dxfRecords(doc)
const lineId = String(dxfValue(edge!, 5))
const target = { path: [lineId], subentity: 2, marker: 0 }
const link = appendDxfDimensionAssociation(doc, {
  dimension: String(dxfValue(dim!, 5)), transSpace: false, rotatedType: 0,
  points: [
    { slot: 0, snap: 13, target, parameter: 0, point: [0, 0], hasLastPoint: false },
    { slot: 1, snap: 1, target, parameter: 1, point: [5, 0], hasLastPoint: false }
  ]
})
setDxfPrimitives(doc, [{ record: dxfHandles(doc).get(lineId)!,
  primitive: { type: 'LINE', start: [0, 0], end: [8, 0] } }])
const record = dxfHandles(doc).get(link)!
const result = dxfResolveDimensionAssociation(doc, record)
const length = refreshDxfDimension(doc, record) // 8
```

* `dxfDimensionAssociation` reads a DIMASSOC record. `dxfDimensionAssociationRecord(dim, dxfHandles(doc))` follows a dimension's extension dictionary. Slots 0 through 3 select mask bits 1, 2, 4 and 8. Preserve paths, optional intersection paths, external handles and stored points separately. The saved group 10 point can contain a sentinel.
* Registration requires AC1015 or later. Use `appendDxfDimensionAssociation` once per dimension. `setDxfDimensionAssociation` changes targets and updates their persistent reactor links. Get fresh records and indexes after each edit. Editing a primitive does not automatically refresh dimensions.
* `dxfResolveDimensionAssociation` returns the original dimension record, the old and new point positions, a proposed definition, `geometricMeasurement` in drawing units and `measurement` with dimension scale. Angles are in radians. It supports direct endpoints and supported midpoint, center, nearest, insertion, node and circle quadrant snaps, plus intersections of two finite lines. Lightweight polyline segment markers start at 1. Classic vertex paths identify a segment by its starting vertex. External references, trans-space links, dependent snaps and unsupported combinations throw.
* `refreshDxfDimension` explicitly replaces measured geometry and the stored measurement. It retains text placement, styles and overrides. It refuses dimensions with a picture block. Use the proposed definition to rebuild the picture separately. No automatic label formatting or picture generation occurs.
* `dxfLeaderStyles(doc)` maps dictionary keys to MLEADERSTYLE records. Read a definition with `dxfLeaderStyleDefinition`. Its description can differ from its key. Keep `repeated272` separate from `topAttachment`. `dxfLeaderStyleFields` includes the subclass marker and XDATA. `appendDxfLeaderStyle` and `setDxfLeaderStyle` take valid local style, line type and block handles.
* For a MULTILEADER use `dxfMultiLeader(record)` and `dxfEffectiveLeaderStyle(definition, leader)`. The latter applies flagged properties only. Inspect `unresolved` for flags without a usable value. `dxfLeaderOverrides` and `dxfLeaderOverrideMask` convert the 31 property bits. `setDxfLeaderStyleReference` moves the entity reference and its reactor between styles, retaining the existing context and overrides. It does not redraw dependent entities.

## Block placement and coordinate systems

```ts
import { createDxf, dxfPlacements, dxfPoint, dxfTransformPoint } from 'tsreport-core'

const doc = createDxf({
  blocks: [{ name: 'Part', base: [1, 1], entities: [{ type: 'POINT', point: [2, 1] }] }],
  entities: [{ type: 'INSERT', name: 'Part', position: [5, 6], rotation: 90, columns: 2, columnSpacing: 8 }],
})
const points = []
for (const item of dxfPlacements(doc)) {
  const record = item.sequence.header
  if (record.type === 'POINT') points.push(dxfTransformPoint(item.transform, dxfPoint(record)))
}
// Approximately [5, 7, 0] and [5, 15, 0].
```

* `dxfOcsTransform(normal)` builds an orthonormal OCS-to-WCS frame. `dxfWorldToOcs` projects back. A transform has three rows, each containing three coefficients and a translation. `dxfTransformPoint(matrix, point, true)` transforms a vector without translation. `composeDxfTransforms(outer, inner)` applies the inner matrix first.
* `dxfInsert` reads one reference. `dxfInsertTransform` takes its block base, zero-based row and column. Array spacing rotates with the reference, independently of block scale. An attribute already includes the base insertion, so only the cell displacement and ancestor transforms apply to it.
* Iterate `dxfPlacements` lazily to resolve nested INSERT sequences. Each item includes the insertion path, effective layer, paper-space flag and a transform from owner coordinates to drawing coordinates. Use a shape's own OCS conversion first when applicable. Layer 0 inherits the insertion layer. This is a structural traversal. ATTDEF records, hidden entities and attached ATTRIB records are separate. Resolve visibility and style before rendering. Missing or cyclic block references throw.

## Object dictionaries, groups and redraw order

```ts
import { createDxf, dxfRecords, dxfDictionaryIndex, dxfDictionaryEntry,
  appendDxfNamedObject, dxfNamedObject, dxfObjectLinks, setDxfNamedData,
  dxfDisplayLinks, dxfRedrawOrder, dxfValue, writeDxf } from 'tsreport-core'

const doc = createDxf({ entities: [
  { type: 'POINT', point: [2, 1] }, { type: 'POINT', point: [4, 3] },
] })
appendDxfNamedObject(doc, ['Metadata', 'Part'], {
  type: 'XRECORD', cloning: 1, groups: [{ code: 1, value: 'A' }, { code: 90, value: 2 }],
})
const record = dxfDictionaryEntry(dxfDictionaryIndex(doc), ['Metadata', 'Part'])!
const item = dxfNamedObject(record)
if (item.data.type === 'XRECORD') {
  setDxfNamedData(doc, record, { ...item.data, groups: [...item.data.groups, { code: 1, value: 'B' }] })
}
const members = dxfRecords(doc).map(r => String(dxfValue(r, 5)))
appendDxfNamedObject(doc, ['ACAD_GROUP', 'Pair'], {
  type: 'GROUP', description: 'Points', unnamed: false, selectable: true, members,
})
const block = dxfObjectLinks(dxfRecords(doc)[0]!).owner!
const id = appendDxfNamedObject(doc, ['ACAD_SORTENTS'], {
  type: 'SORTENTSTABLE', block, entries: [{ entity: members[0]!, sort: members[1]! },
    { entity: members[1]!, sort: members[0]! }],
})
const links = dxfDisplayLinks(doc)
const ordered = dxfRedrawOrder(links.orders.get(id)!, dxfRecords(doc))
const bytes = writeDxf(doc)
```

* `dxfNamedObject(record, version)` and `dxfNamedObjectGroups(object, version)` read and emit a complete record for DICTIONARY, ACDBDICTIONARYWDFLT, ACDBPLACEHOLDER, DICTIONARYVAR, XRECORD, OBJECT_PTR, GROUP and SORTENTSTABLE. Pass the source version from `dxfVersion(doc)`. Before AC1015 a leading XRECORD group 280 belongs to the payload. Keep repeated group codes in order. Group 1001 begins XDATA. The low-level codec preserves known storage types outside the standard XRECORD range. Application-specific semantics remain with the caller.
* `dxfDictionaryIndex` checks ownership, defaults, multiple parents, missing targets and cycles. `dxfDictionaryEntry` uses case-insensitive keys. Pass a base dictionary handle to start below the root. An absent key returns `undefined`. Inspect `defaultHandle` explicitly. Use `dxfObjectLinks(record)` to separate the owner, extension and reactors. The first group 330 can be a reactor.
* `appendDxfNamedObject` requires AC1012 or later and a drawing with a root dictionary. It creates intermediate directories. Pass an owner record as the last argument to use its extension dictionary. Use `['ACDBVARIABLEDICTIONARY', key]` for DICTIONARYVAR, `['ACAD_GROUP', key]` for GROUP and `['ACAD_SORTENTS']` for SORTENTSTABLE. The latter uses its block as owner. Add an empty default dictionary with `defaultHandle: '0'`, add entries, then call `setDxfDictionaryDefault` with a key or `null`.
* Reacquire indexes and records after edits. `renameDxfDictionaryEntry` changes only the key. `setDxfNamedData` replaces a non-dictionary body of the same type. GROUP edits maintain member reactors. `removeDxfNamedObject` removes a leaf or empty dictionary and its entry. Existing defaults, extension dictionaries and incoming references can prevent deletion. This does not remap embedded application handles or validate their meaning.
* `dxfDisplayLinks` reports invalid membership, block references and sort targets. `dxfRedrawOrder` takes records from one block. Numeric hexadecimal sort handles override entity handles, equal keys retain input order and sort handle zero comes last. A null entity reference is skipped. Apply explicit ordering to sequence headers, retaining each sequence's children. This operation does not inspect the drawing's regeneration flags.

## Fields, results and text owners

```ts
import { readDxf, writeDxf, dxfFieldIndex, dxfFieldTree, dxfFieldText,
  dxfHandles, setDxfFieldResult } from 'tsreport-core'

function updateLabel(bytes: Uint8Array, leafHandle: string, value: string) {
  const doc = readDxf(bytes)
  const before = dxfFieldIndex(doc)
  if (before.issues.length) throw new Error(JSON.stringify(before.issues))
  const record = dxfHandles(doc).get(leafHandle)
  if (!record) throw new Error('Missing leaf field')
  setDxfFieldResult(doc, record, {
    cache: { dataType: 4, code: 1, value,
      extended: { flags: 0, unitType: 0, format: '', display: value } },
    formatted: value, status: 2, errorCode: 0, errorMessage: '',
  })
  const after = dxfFieldIndex(doc)
  const labels = after.bindings.filter(b => b.key === 'TEXT')
    .map(b => dxfFieldText(dxfFieldTree(after, b.handle)))
  return { bytes: writeDxf(doc), labels }
}
```

* The example publishes a computed string to a modern field. Use canonical uppercase hexadecimal handles without leading zeros. `dxfField` reads one FIELD or ACAD_FIELD object. Keep `dataType`, storage `code` and optional `extended` metadata distinct. A date can use a binary value. Preserve the stored format, evaluation options, state, status and error independently. A stored display can represent a failed evaluation.
* `dxfFieldIndex` resolves the drawing registry, ownership and extension dictionaries. It reports count, membership, ownership, cycle and object-reference problems. `dxfFieldList` preserves the declared count separately. To repair the membership and count of a single existing registry, call `rebuildDxfFieldList(doc)` explicitly, then inspect a new index. This leaves field expressions and owner links unchanged.
* `dxfFieldTree(index, handle)` resolves child handles. `dxfFieldText(tree)` expands indexed child references in `_text` nodes. Other evaluators use saved formatted strings or a caller-provided resolver. No expression language, file access or system-variable evaluation runs implicitly.
* `appendDxfTextField(doc, owner, tree)` attaches a tree to matching TEXT, MTEXT, ATTDEF or ATTRIB content and creates missing dictionaries, registry entries and class declarations. Use AC1015 or later. Supply object references in the destination drawing and matching value encodings for its version. Each child has exactly one parent. `dxfFieldTextChecksum` computes the position-weighted UTF-16 checksum.
* `setDxfFieldResult` updates a leaf, enclosing text caches, checksums and displayed text. Other parent evaluators require their own recomputation. `setDxfField` replaces one field without changing child ownership or refreshing dependent text. Reacquire all records and indexes after edits.

## Drawing tables and data objects

```ts
import { createDxf, dxfLinkedTable, dxfRecords, dxfTableOwners,
  appendDxfEntity, type DxfTableStyle, type DxfTable } from 'tsreport-core'

const row = { height: 3, alignment: 5 }
const style: DxfTableStyle = {
  description: 'Schedule', flow: 0, flags: 0, horizontalMargin: 1, verticalMargin: 1,
  suppressTitle: false, suppressHeader: true, title: row, header: row, data: row,
}
const table: DxfTable = {
  type: 'ACAD_TABLE', style: 'Schedule', position: [0, 20],
  rowHeights: [10, 8], columnWidths: [30, 10],
  cells: [{ kind: 'text', text: 'List', colSpan: 2 }, { kind: 'text' },
    { kind: 'text', text: 'Bolt' }, { kind: 'text', text: '12' }],
}
const doc = createDxf({ tableStyles: [{ name: 'Schedule', style }], entities: [table] })
const parsed = dxfLinkedTable(doc, dxfRecords(doc)[0]!)
const owners = dxfTableOwners(parsed) // [0, 0, 2, 3]
const cells = parsed.cells.slice()
const revised = { ...cells[3]!, text: '24' }
delete revised.value
cells[3] = revised
appendDxfEntity(doc, { ...parsed, position: [50, 20], cells })
```

* `dxfTables(doc)` reads symbol tables. Use `dxfTable(record)` for a drawing table or `dxfLinkedTable(doc, record)` to resolve style and symbol names. `dxfTableStyles(doc)` maps dictionary keys to records. Pass a record to `dxfTableStyle`. The description can differ from the key.
* Use AC1015 or later. Provide a slot for every row and column, including empty text slots covered by a merge. `dxfTableOwners` returns zero-based row-major indices. AC1021 and later can separate a raw literal, value payload and formatted display. To replace a literal, clear `value` or supply its new display and payload. A FIELD reference needs separate evaluation.
* `createDxf` registers styles, assigns block handles and builds an anonymous picture. `appendDxfEntity` uses styles and symbols already present in the destination. Both add tables without updating existing pictures, extension objects or linked content. `dxfTableGeometry` returns local picture entities. Alignment follows MTEXT attachment numbers. Cell symbols support lines, points, circles, arcs, ellipses, solids, traces and 3D faces. Fitting uses projected bounds including rotation, extrusion and thickness. Table-wide override fields, field links and symbol attributes can be read and emitted as fields but picture generation rejects them. No formulas are evaluated.
* For DATATABLE use `dataTables: [{ key, table }]` to create a root dictionary entry or `setDxfDataTable(doc, record, table)` to replace a data object. `dxfDataTable` returns equally sized columns. Keep both the type number and the group code, including the distinction between position and displacement. For legacy ACDBDATATABLE use `recordType: 'ACDBDATATABLE'`. Replacement keeps the original class. Reference values are destination handles. Copying a column does not remap them.

## Edit linked tables and inspect cached graphics

```ts
import { readDxf, writeDxf, dxfRecords, dxfTableLinks, dxfTableContent,
  dxfTableGeometryData, setDxfTableText } from 'tsreport-core'

function replaceTitle(bytes: Uint8Array, title: string) {
  const doc = readDxf(bytes)
  const table = dxfRecords(doc).find(r => r.type === 'ACAD_TABLE')
  if (!table) throw new Error('No table in ENTITIES')
  setDxfTableText(doc, table, [{ row: 0, column: 0, text: title }])
  const current = dxfRecords(doc).find(r => r.type === 'ACAD_TABLE')!
  const links = dxfTableLinks(doc, current)
  return {
    bytes: writeDxf(doc),
    content: links.content && dxfTableContent(links.content),
    geometry: links.geometry && dxfTableGeometryData(links.geometry),
  }
}
```

* `setDxfTableText` takes zero-based coordinates. Submit all changes in one call. Change the top-left owner of a merged range. Use an empty string to clear a label. The operation updates the table, its private MTEXT picture, linked literal values, checksums and legacy value records together. It rejects stale records, covered slots, repeated changes, shared pictures, fields, block cells, locked or linked content and inconsistent labels. It does not recalculate formulas, change row sizes or implement automatic text fitting.
* `dxfTableLinks` resolves the table's extension dictionary and round-trip XRECORD. `dxfTableContent` reads columns, rows, multiple cell items, overrides, references and merged ranges. `dxfTableGeometryData` reads stored content measurements. Both have corresponding field writers. Unlike `dxfTableGeometry`, these functions do not synthesize picture entities. Inline geometry inside a TABLECONTENT cell is unsupported.
* Supply `size: [width, height]` in drawing units for a measured label in a table with a separate geometry cache. Coordinates are local to each cell's upper left. Without measurements the edited cell's optional geometry is invalidated. A changed table drops its optional entity graphics stream to prevent an obsolete display. The editable picture block remains in the drawing.
* `dxfProxyGraphics(record)` returns the cached command stream of the common entity subclass, if present. Commands contain a numeric type and raw body bytes. `dxfProxyGraphicsFields` emits the size and chunks. `setDxfProxyGraphics(doc, record, graphics)` replaces the stream. For the common entity cache use size code 92 before AC1024 and 160 from AC1024. For ACAD_PROXY_ENTITY the API targets the proxy subclass and requires its existing size code. Pass `null` to clear the stream. The codec validates framing and counts without rendering commands.

## Layouts and page setups

```ts
import { createDxf, appendDxfEntity, setDxfActiveLayout, dxfActiveLayout,
  dxfPlotScale, dxfPrintableSize, type DxfPlotSettings } from 'tsreport-core'

const page: DxfPlotSettings = {
  name: 'Metric', media: 'A4', paperSize: [210, 297], margins: [10, 10, 10, 10],
  units: 1, rotation: 1, area: 5, flags: 0, scale: [1, 50],
}
const drawing = createDxf({
  pageSetups: [page],
  paperLayouts: [
    { name: 'Overview', active: true, plot: page },
    { name: 'Detail', plot: { ...page, scale: [1, 10] } },
  ],
})
appendDxfEntity(drawing, { type: 'POINT', point: [15, 20] }, { layout: 'Detail' })
setDxfActiveLayout(drawing, 'Detail')
const settings = dxfActiveLayout(drawing)!.layout.plot!
const size = dxfPrintableSize(settings)
const scale = dxfPlotScale(settings)
```

* Choose AC1015 or later for `modelLayout`, `paperLayouts` and `pageSetups`. Use either `paperLayouts` or the single-sheet `paperSpace` shortcut. Supply at most one active paper layout. The first is selected when no active sheet is specified. `tabOrder` defaults to input order, starting at 1. The Model tab has order 0.
* `dxfLayouts` includes inactive sheets and reports invalid links in `issues`. The returned entities include sequence children and terminators. Use `dxfSequences` to group them. `dxfActiveLayout` distinguishes model and paper by `$TILEMODE`. `setDxfActiveLayout` moves the paper streams while retaining handles. `renameDxfLayout` updates a paper layout and its dictionary key. Resolve records again after each edit.
* New drawings allocate block handles and bind `activeViewportIndex` by zero-based position among VPORT table rows for the model or VIEWPORT entities for a paper layout. Copying a raw `viewportHandle` does not bind it to a new drawing. `dxfLayoutFields` retains the supplied raw references for low-level work.
* Use `dxfPageSetups` for named dictionary entries and `entry.plotOverride` for a layout's separate publish override. Read either with `dxfPlotSettings`. To edit, spread the current value into `setDxfPlotSettings`. `setDxfLayout` replaces the layout subclass only. Retain its existing name and block handle. The two subclasses have independent names and flags.
* Paper size, margins and offset use millimeters. Margins follow left, bottom, right, top order. `dxfPrintableSize` subtracts margins, applies rotation and returns the declared paper units (0 inches, 1 mm, 2 pixels). Supply pixel DPI for pixels. Zero media dimensions are preserved but cannot yield a printable size.
* `dxfPlotScale` returns paper units per drawing unit. Flag 16 selects `standardScale`. For fit mode 0 provide drawing extents as width and height to recompute the factor, or omit them to read `scaleFactor`. Provide pixel DPI as the third argument when fitting pixel media. Custom scale uses `scale` as numerator and denominator. Editing one stored field does not recalculate related fields or send anything to a printer.

## Paper viewports, tiled views and coordinate systems

```ts
import { createDxf, dxfViewports, dxfViewportTransform, dxfTransformPoint } from 'tsreport-core'

const drawing = createDxf({
  viewTables: [{ type: 'VPORT', name: '*ACTIVE', lowerLeft: [0, 0], upperRight: [1, 1],
    viewHeight: 100, aspect: 1.5 }],
  paperSpace: [{ type: 'VIEWPORT', center: [105, 148], width: 180, height: 120,
    status: 2, id: 2, viewCenter: [0, 0], viewHeight: 1200, direction: [0, 0, 1],
    target: [100, 200, 0], twist: 0 }],
})
const frame = dxfViewports(drawing)[0]!.viewport
const pointOnPaper = dxfTransformPoint(dxfViewportTransform(frame), [100, 200, 0])
```

* Use `viewTables` for VPORT, VIEW and UCS records. Read them with `dxfViewportTable`, `dxfNamedView` and `dxfUcs`. Repeated VPORT names form an ordered split-screen configuration. Repeated VIEW and UCS names are invalid. VPORT heights use group 40 or 45. Keep the input `heightCode` on re-export. `dxfViewTableFields` omits the table and subclass markers.
* Use `paperSpace` for VIEWPORT entities. `dxfViewports` also searches inactive paper blocks and associates layouts by owner. `dxfViewportLinks` resolves frozen layer names or handles and the clipping boundary. Inspect `missing`. Handle-valued fields require valid destination references when copying across documents.
* `dxfViewportScale` divides paper height by model view height. `dxfViewportTransform` maps WCS to orthographic paper XY and signed model depth from the target. Perspective mode and missing model height throw. Apply clipping separately. Modern twist and snap angles are in degrees. For versions before AC1015 use `legacy` with the ordered MVIEW descriptor and angles in radians. Keep the camera in one representation.

## Lights, sun settings and studies

```ts
import {
  createDxf, appendDxfEntity, appendDxfLightList, dxfHandles,
  dxfLight, dxfLightList, dxfResolveLightList, setDxfLight
} from 'tsreport-core'

const doc = createDxf()
const handle = appendDxfEntity(doc, {
  type: 'LIGHT', version: 1, name: 'East', kind: 3, enabled: true,
  colorIndex: 7, plotGlyph: false, intensity: 2, position: [3, 4, 5],
  target: [1, 2, 0], attenuation: 2, useLimits: true, startLimit: 1,
  endLimit: 12, hotspot: 33, falloff: 50, shadows: true, shadowType: 1,
  mapSize: 512, softness: 3
})
const list = appendDxfLightList(doc, 'Room', {
  version: 1001, lights: [{ handle, name: 'East' }]
})
const record = dxfHandles(doc).get(handle)!
setDxfLight(doc, record, { ...dxfLight(record), name: 'West' })
const index = dxfHandles(doc)
const links = dxfResolveLightList(dxfLightList(index.get(list)!), index)
// links[0] has status 'ok' and name 'West'.
```

* Light kinds 1, 2 and 3 mean distant, point and spot. Attenuation 0, 1 and 2 mean none, inverse distance and inverse square. Angles are in degrees. Shadow types 0, 1 and 2 select ray tracing, shadow maps and area sampling. Keep the entity display color separate from the light color. Preserve an older second group 90 as `legacyColor`. Use `colorIndex` for group 63. No conversion between color encodings is implied.
* `appendDxfLightList` adds an entry to ACAD_LIGHT. The list handle precedes the subclass. Later group 5 values are references. Check every status before editing imported lists. Missing lights, wrong types and name mismatches are distinct. Renaming a light updates matching list names by handle and clears the edited light's cached graphics.
* Pass a VIEW, VPORT or VIEWPORT record to `appendDxfSun`. Read its SUN with `dxfViewSun(owner, dxfHandles(doc))` and edit it with `setDxfSun`. Group 92 is kept as the original integer. The published unit is seconds, but some writers store larger values consistent with milliseconds. Choose `dxfSunSeconds(sun, 'seconds')` or `dxfSunSeconds(sun, 'milliseconds')` explicitly. The conversion checks the day boundary. No time zone or daylight saving adjustment is applied.
* `appendDxfSunStudy` uses the study name as a dictionary key. Supply dates as Julian day and seconds since midnight. Set `sheetSet` for sheet output, supply a range when selected and preserve the individual hour flags. Use handle '0' for absent pointers. Nonzero pointers must reference existing page settings, a view, a visual style and a text style respectively. `setDxfSunStudy` keeps the key fixed. These functions store settings only. They do not simulate lighting or render shadows.
* New light entities and registration helpers require AC1015 or later. Use the field encoders to inspect older data. Editing an unsupported lighting extension throws before changing the document. Retain the raw record to preserve that extension.

## Materials and visual styles

```ts
import {
  createDxf, appendDxfMaterial, appendDxfEntity, dxfHandles, dxfMaterial,
  setDxfMaterial, dxfAppearanceDefinitions, dxfAppearanceLinks
} from 'tsreport-core'

const doc = createDxf()
const mat = appendDxfMaterial(doc, {
  name: 'Stone', diffuseMap: { file: 'stone.png', source: 1 }, gloss: 0.4
})
const id = appendDxfEntity(doc, {
  type: 'LINE', start: [0, 0], end: [4, 3], material: mat
})
const record = dxfHandles(doc).get(mat)!
setDxfMaterial(doc, record, { ...dxfMaterial(record), name: 'Slate' })
const saved = dxfAppearanceDefinitions(doc).materials.get('Slate')!
const links = dxfAppearanceLinks(doc)
// The line still refers to mat. The dictionary key and material name changed together.
```

* Look up definitions by dictionary key. Visual style descriptions can differ from their keys. Inspect `materialProxies` and `visualStyleProxies` separately. Use `dxfProxyClass(record, dxfClasses(doc))` to identify their declared application class. The proxy payload is not decoded as a native material or visual style.
* Use `appendDxfMaterial` and `appendDxfVisualStyle` for AC1015 and later. For a new visual style use `classic` through AC1021, `tagged` for AC1024 or `indexed` from AC1027. Tagged and indexed styles need 28 and 58 ordered traits respectively. Start with `dxfVisualStyle(record)` from the same generation and change named traits. Use `setDxfVisualStyle` to preserve the key. A classic style can omit traits. No automatic generation conversion is performed.
* `dxfApplyVisualStyle(base, style)` returns a new trait set. Operation 0 inherits, 1 replaces, 2 clears bits and 3 adds bits. Bit operations require an existing mask in the base. Omitted operations on supplied values mean replace. Preserve older group 45 as `group45`.
* Supply map transforms as 16 row-major numbers. `dxfMapCoordinates` applies the matrix with homogeneous division. It does not apply automatic mapping, projection or tiling. Keep map paths as references. Use `value >>> 0` for the unsigned bits of a packed material color. A source using group 73 after gloss retains that code in `specularMethodCode`. New specular colors use 76. Repeated material codes depend on order. For example, include an explicit normal strength before a normal map when it could otherwise be parsed as the diffuse map. The writer rejects ambiguous channel assignments.
* For AC1021 and later, `setDxfAppearanceReference` checks a destination handle before changing the link. Pass null to remove the field. On VIEWPORT pass scope `entity` for the common style or `view` for the view style. Check `dxfAppearanceLinks(doc)` for missing targets, wrong types and null pointers in supported headers, layers, views, entities and studies. Header pointers use the variable API and study pointers use `setDxfSunStudy`. Reacquire records after edits. Register destination definitions before assigning references across documents. Private data, external images and renderer-specific effects require separate handling.

## Image references, masks and underlays

```ts
import { createDxf, appendDxfDefinition, appendDxfEntity, dxfAttachments, writeDxf } from 'tsreport-core'

const drawing = createDxf({ rasterVariables: { frame: true, highQuality: true, units: 1 } })
appendDxfDefinition(drawing, {
  key: 'Site',
  definition: { type: 'IMAGEDEF', file: './site.png', size: [800, 600],
    pixelSize: [0.25, 0.25], loaded: true, units: 0 },
})
appendDxfEntity(drawing, {
  type: 'IMAGE', definitionKey: 'Site', size: [800, 600], position: [10, 20],
  u: [0.25, 0], v: [0, 0.25], boundary: [[-0.5, -0.5], [399.5, 599.5]],
})
const index = dxfAttachments(drawing)
if (index.issues.length) throw new Error(JSON.stringify(index.issues))
const bytes = writeDxf(drawing)
```

* Use `definitions` during creation or call `appendDxfDefinition` before appending a reference. Supply a dictionary key or a nonempty array of nested keys. Matching is case-insensitive within each definition type. The key is independent of the file path and the page or model name. The core neither opens nor embeds the referenced file. These APIs require OBJECTS support from AC1012 onward. Verify support for the individual classes in the target reader.
* `dxfAttachments` reads BLOCKS and ENTITIES in that order. Inspect `issues` for missing definitions, ownership errors and broken image reactors. Ambiguous dictionary paths and invalid record structure throw. The scan leaves source handles unchanged. When copying, use the resolved `reference.definitionKey` and carry `definitions` into the destination. Keep layer, block membership, spaces and common properties separately. Drawing creation and append allocate new links. Low-level field encoders use handles directly.
* `dxfRaster` reads IMAGE and WIPEOUT. Insertion and one-pixel U and V vectors use WCS. `dxfRasterPoint` maps DXF pixel coordinates to WCS, with (0, 0) at the lower-left pixel center. The bottom-left corner is (-0.5, -0.5). Give two opposite corners or at least three polygon vertices. Preserve display flags, clipping state and inside mode independently. A WIPEOUT uses zero definition and reactor handles. `rasterVariables.units` and IMAGEDEF resolution `units` have distinct code sets.
* Pair PDFUNDERLAY, DGNUNDERLAY and DWFUNDERLAY with PDFDEFINITION, DGNDEFINITION and DWFDEFINITION respectively. `dxfUnderlayTransform` includes insertion, scale, counterclockwise rotation in degrees and extrusion. Boundary coordinates use the underlay plane. Contrast ranges from 20 through 100 and fade from 0 through 80. Rendering the referenced file is outside this interface.

## Proxy classes, custom records and cached commands

```ts
import {
  createDxf, appendDxfProxyClass, appendDxfEntity, dxfGraphicCommandBytes,
  dxfProxyGraphicBytes, dxfHandles, dxfProxy, dxfClasses, dxfProxyClass,
  dxfProxyGraphics, dxfGraphicCommand
} from 'tsreport-core'

const doc = createDxf()
const classId = appendDxfProxyClass(doc, {
  name: 'EXAMPLE_SHAPE', className: 'ExampleShape', application: 'Example',
  proxyFlags: 1, wasProxy: true, isEntity: true
})
const line = dxfGraphicCommandBytes({ type: 6, points: [[0, 0, 0], [5, 3, 0]] })
const id = appendDxfEntity(doc, {
  type: 'ACAD_PROXY_ENTITY', classId,
  data: {
    storage: 'binary', sizeCodes: 'wide', graphics: dxfProxyGraphicBytes([line]),
    payload: { bits: 12, bytes: Uint8Array.of(0x12, 0x30) }, references: []
  }
})
const record = dxfHandles(doc).get(id)!
const source = dxfProxyClass(record, dxfClasses(doc))
const proxy = dxfProxy(record)
const preview = dxfGraphicCommand(dxfProxyGraphics(record)!.commands[0]!)
```

* The example demonstrates framing with synthetic application bytes. Supply the original application's data for a real object. IDs start at 500 in CLASSES order and are local to the drawing. Pass explicit classes to `createDxf` or register a class once with `appendDxfProxyClass`. Use `appendDxfProxyObject(doc, path, value, owner?)` for an object in a dictionary. Omit the owner for the root. Specify the owner for an extension dictionary. Use `setDxfProxy` for a same-class replacement and resolve records again after edits.
* Choose the original record's size codes. Narrow uses 92 for graphics in bytes and 93 for payload bits. Wide uses 160 and 161, plus optional 162 for auxiliary bits. Supply exactly the rounded-up byte count, including partial bytes. Only set `trailingByte` to preserve an extra byte following an aligned nonempty 161 stream. Original version and maintenance occupy the low and high words of 95. The format tag and version can appear before or after the data. Legacy markers and omitted terminators are represented explicitly. References require a terminator.
* For embedded storage retain subclass order, repeated groups, version and maintenance. `dxfProxyVariable` reads a stored variable without evaluating its expression. `dxfProxyVariableSubclass` rebuilds that subclass. Maintain dependencies and any separate cached display data when changing values.
* Inspect `dxfProxyLinks(record, dxfHandles(doc))` for missing, null or inconsistent ownership references. For another drawing use `dxfRebindProxy` with both class tables and an explicit map of normalized uppercase source handles to destination handles. It maps exposed pointers and extended-data handles. It does not migrate owners, translate private bytes or rewrite cached drawing resources.
* `dxfProxyGraphics` validates drawing command framing separately from the application data. A record can have a readable payload with invalid graphics. Use `dxfGraphicCommand` to interpret individual commands. Unknown command numbers return `undefined`. Keep those raw commands for output. Use `dxfGraphicCommandBytes` for known command bodies. Commands 33 and 51 retain a packed polyline plus its trailer and a numeric value respectively. Narrow text strings are byte arrays in their source encoding. Wide text strings are UTF-16LE. Preserve nonzero padding on unchanged fields. No commands are executed or rendered.

## Embedded frames and project data

This example stores an inert test stream in an OLE2FRAME, moves it and retrieves the payload. A working embedded application object requires its own metadata and streams.

```ts
import {
  createDxf, dxfRecords, dxfOleFrame, dxfOleEnvelope, dxfOleEnvelopeBytes,
  dxfTranslateOleFrame, setDxfOleFrame, writeDxfCompound, readDxfCompound, dxfCompoundEntry
} from 'tsreport-core'

const content = writeDxfCompound({
  version: 3,
  root: { kind: 'storage', name: 'Root Entry', entries: [
    { kind: 'stream', name: 'Sample', bytes: Uint8Array.of(1, 2, 3) }
  ] }
})
const bytes = dxfOleEnvelopeBytes({
  marker: 0x5580, upperLeft: [0, 4], upperRight: [6, 4],
  lowerRight: [6, 0], lowerLeft: [0, 0], properties: new Uint8Array(26), content
})
const doc = createDxf({ entities: [{
  type: 'OLE2FRAME', version: 2, label: 'OLE', upperLeft: [0, 4],
  lowerRight: [6, 0], objectType: 2, bytes
}] })
const record = dxfRecords(doc)[0]!
setDxfOleFrame(doc, record, dxfTranslateOleFrame(dxfOleFrame(record), [3, 2]))
const frame = dxfOleFrame(dxfRecords(doc)[0]!)
const file = readDxfCompound(dxfOleEnvelope(frame)!.content)
const sample = dxfCompoundEntry(file, ['Sample'])
```

* `dxfOleFrame` reads OLEFRAME and OLE2FRAME. Keep `bytes`, `chunks`, `omitEnd` and optional group 73 for exact body reconstruction with `dxfOleFrameFields`. Group 90 counts the bytes in group 310 chunks. New chunks default to 127 bytes. Supply a regular size or the individual lengths. Update the same type and space with `setDxfOleFrame`.
* `dxfOleEnvelope` recognizes markers 0x5580 and 0x5581. An unknown marker yields undefined. The 128-byte prefix includes four 3D corners, 26 opaque property bytes and a content length. `sizeDelta` preserves the difference from the actual length. Translation moves all corners and any external anchors. `dxfWithOleContent` replaces content and resets the difference to zero. Irregular chunk lengths are discarded if the size changes.
* For a compound file, use `readDxfCompound` and a path of names relative to the root. Streams hold bytes. Storage entries can contain other storage entries. `writeDxfCompound` rebuilds version 3 or 4 sector chains and directory trees. Keep the original payload for byte identity.
* `dxfVbaProjectRecord(doc)` follows ACAD_VBA / VBAProject and returns undefined when absent. Read with `dxfVbaProject`, update with `setDxfVbaProject` or add with `appendDxfVbaProject`. Supply type VBA_PROJECT and the complete project bytes. Use `dxfVbaProjectFields` for just the subclass and extended data. These APIs handle storage only. They do not execute code, resolve links, interpret application streams or regenerate previews. Reacquire records after structural changes.

## Layer indexes and filters

```ts
import {
  createDxf, dxfRecords, dxfTables, dxfValue, dxfHandles, dxfLayerLinks,
  appendDxfLayerIndex, appendDxfLayerFilter, dxfFilterBlockLayers, refreshDxfLayerIndex
} from 'tsreport-core'

const doc = createDxf({
  blocks: [{ name: 'Part', entities: [
    { type: 'POINT', point: [1, 2], layer: 'A' },
    { type: 'POINT', point: [4, 5], layer: 'B' }
  ] }],
  entities: [{ type: 'INSERT', name: 'Part', position: [0, 0] }]
})
const part = () => dxfTables(doc).find(t => t.name === 'BLOCK_RECORD')!
  .records.find(r => dxfValue(r, 2) === 'Part')!
const filter = { type: 'LAYER_FILTER', layers: ['A'] } as const
const id = appendDxfLayerIndex(doc, part(), ['Indexes', 'Layers'], 2460000.5)
const filterId = appendDxfLayerFilter(doc, dxfRecords(doc)[0]!, ['Filters', 'Layers'], filter)
refreshDxfLayerIndex(doc, dxfHandles(doc).get(id)!, 2460001.5)
const links = dxfLayerLinks(doc, dxfHandles(doc).get(id)!)
const selected = dxfFilterBlockLayers(doc, part(), filter)
```

* Pass a nonempty dictionary path relative to the BLOCK_RECORD or INSERT extension dictionary. The example uses application-defined keys. Choose keys recognized by the destination. Registration requires AC1015 or later.
* The index stores a Julian date and one IDBUFFER per populated layer. Refresh explicitly after edits. Existing buffers retain their handles even when empty. Filtering selects direct members by layer name, case-insensitively, in file order. It excludes nested INSERT contents and child records.
* Read LAYER_INDEX or LAYER_FILTER with `dxfObjectData`. Inspect `dxfLayerLinks` for missing layer names, broken buffer references, ownership, count and membership issues. Low-level `setDxfObjectData` edits only one record. It can preserve inconsistent references and the alternate group 40 position (`timestampInLayer`).

## Geographic coordinates

```ts
import {
  createDxf, dxfTables, dxfValue, appendDxfGeoData, dxfGeoDataRecord, dxfGeoData,
  dxfLocalGridPoint, dxfGeoMeshPoint
} from 'tsreport-core'

const doc = createDxf({ version: 'AC1032' })
const model = () => dxfTables(doc).find(t => t.name === 'BLOCK_RECORD')!
  .records.find(r => String(dxfValue(r, 2)).toUpperCase() === '*MODEL_SPACE')!
const id = appendDxfGeoData(doc, model(), {
  type: 'GEODATA', version: 3, host: String(dxfValue(model(), 5)), coordinateType: 1,
  design: [0, 0, 0], reference: [500, 200, 0], north: [0, 1], up: [0, 0, 1],
  horizontalScale: 0.001, horizontalUnits: 4, verticalScale: 0.001, verticalUnits: 4,
  method: 1, userScale: 1, seaLevelCorrection: false, seaLevelElevation: 0, projectionRadius: 0,
  definition: '', geoRss: '', observationFrom: '', observationTo: '', observationCoverage: '',
  points: [], faces: []
})
const geo = dxfGeoData(dxfGeoDataRecord(doc, model())!)
const projected = dxfLocalGridPoint(geo, [1000, 2000, 0]) // [501, 202, 0]
const original = dxfLocalGridPoint(geo, projected, { inverse: true })
const mapped = dxfGeoMeshPoint(geo, [501, 202]) // undefined without faces
```

* Reacquire the block after structural edits. `dxfGeoDataRecord` follows ACAD_GEOGRAPHICDATA, checks the host and returns undefined when absent. `setDxfGeoData` retains the host. `dxfGeoDataFields` emits the subclass only. Registration and updates require AC1021 for version 1, AC1024 for 2 and AC1027 for 3 or later drawing releases.
* Version 1 stores latitude, longitude, a north angle, drawing scales, an optional local grid and a separate description. Versions 2 and 3 use a reference point, north vector, unit scales and a definition split across 303 and 301. The definition is text. Remove an existing `order` property before changing the number or kinds of fields to use canonical order.
* `dxfLocalGridPoint` requires version 2 or 3, local coordinates, positive Z up and an east/north projected reference. Reference units default to meters. Method 1 uses unit grid scale, 2 uses `userScale`, and 3 and 4 require an externally evaluated `gridFactor`. Sea level correction uses radius divided by radius plus elevation, both in meters. Supply reference units and the correct projected coordinates explicitly. This step does not parse projection definitions or convert latitude and longitude.
* `dxfGeoMeshPoint` uses zero-based triangle indices and barycentric interpolation. Set the third argument to true for the inverse direction. Queries outside the supplied faces return undefined. Degenerate source triangles and conflicting overlapping results throw. The function does not infer faces from point pairs.

## Coordination models and external definition edits

```ts
import {
  createDxf, appendDxfDefinition, dxfHandles, dxfRecords, dxfAttachments,
  dxfCoordinationModel, dxfCoordinationPoint, dxfTransformCoordinationModel,
  setDxfCoordinationModel, setDxfExternalDefinition, rebindDxfAttachment, removeDxfDefinition,
  type DxfCoordinationDefinition
} from 'tsreport-core'

const definition: DxfCoordinationDefinition = {
  type: 'ACDBNAVISWORKSMODELDEF', file: './site.nwd', loadOnOpen: true,
  min: [0, 0, 0], max: [10, 8, 2], showHost: true
}
const doc = createDxf({
  definitions: [{ key: 'Site', definition }],
  entities: [{
    type: 'COORDINATION MODEL', definitionKey: 'Site', unitFactor: 0.001,
    transform: [1, 0, 0, 5, 0, 1, 0, 8, 0, 0, 1, 2, 0, 0, 0, 1]
  }]
})
const row = () => dxfRecords(doc)[0]!
const model = dxfCoordinationModel(row())
const point = dxfCoordinationPoint(model, [1000, 0, 0], 'source') // [6, 8, 2]
const oldId = model.definitionHandle!
const moved = dxfTransformCoordinationModel(model, [1, 0, 0, 3, 0, 1, 0, 0, 0, 0, 1, 0])
setDxfCoordinationModel(doc, row(), moved)
const id = appendDxfDefinition(doc, { key: 'Revision', definition: { ...definition, file: './new.nwd' } })
rebindDxfAttachment(doc, row(), 'Revision')
removeDxfDefinition(doc, dxfHandles(doc).get(oldId)!)
setDxfExternalDefinition(doc, dxfHandles(doc).get(id)!, { ...definition, file: './new.nwd', showHost: false })
const links = dxfAttachments(doc)
```

* Use AC1027 or AC1032 for creation and append. The definition lives under ACAD_BIM_DEFINITIONS. The first group 290 specifies loading on open, the second controls host visibility. Both records may have an optional group 70. Use `dxfExternalDefinition` and `dxfExternalDefinitionFields` for definition bodies, `dxfCoordinationModel` and `dxfCoordinationModelFields` for placements. The low-level placement writer needs a handle. Drawing writers resolve the dictionary key. No external file is fetched.
* The first 16 values of group 40 form a row-major matrix. The last value is a separate insertion unit factor. Use `'source'` to apply that factor before the matrix or `'matrix'` for coordinates already converted. `dxfCoordinationBounds` transforms an input box. Only pass the definition extents if they are in that input space. `dxfTransformCoordinationModel` composes an affine transform after the placement. For a block instance also apply the enclosing `dxfPlacements` transform.
* `setDxfCoordinationModel` retains the definition. `rebindDxfAttachment` changes one model, underlay or image link to a registered key of the same kind. Image links require a valid reactor. `setDxfExternalDefinition` replaces the file or metadata for every placement of a definition. It retains the handle and clears affected cached graphics. It does not rescale images or recompute clip boundaries. Reacquire records after edits.
* `removeDxfDefinition` requires an unused, registered definition without an extension dictionary. Parent dictionaries remain. Inspect `dxfAttachments(doc).issues`. A dangling image reactor has a definition `handle` and a missing `target`. For an intentional repair, pass the definition record to `removeDxfDanglingImageReactors`. It returns the missing IDs removed and preserves live targets. A broken back-pointer on an existing reactor requires separate correction.

## Render presets, environments and backgrounds

```ts
import {
  createDxf, dxfTables, dxfHandles, dxfRenderEntries, dxfRenderLinks, dxfRenderTarget,
  appendDxfRenderObject, setDxfActiveRenderPreset, setDxfRenderObject, setDxfViewBackground,
  type DxfRapidPreset
} from 'tsreport-core'

const doc = createDxf({ viewTables: [
  { type: 'VIEW', name: 'Scene', viewHeight: 20, viewWidth: 32, viewCenter: [0, 0] }
] })
const preset: DxfRapidPreset = {
  type: 'RAPIDRTRENDERSETTINGS', version: 2, presetVersion: 3,
  name: 'Preview', materials: true, textureSampling: true, backFaces: true, shadows: true,
  preview: '', description: 'Five levels', displayIndex: 1, predefined: false, predefinedAtEnd: true,
  durationType: 0, levels: 5, minutes: 1, accuracy: 1, filter: 2, width: 3, height: 3
}
const named = appendDxfRenderObject(doc, ['ACAD_RENDER_RAPIDRT_SETTINGS', preset.name], preset)
const active = setDxfActiveRenderPreset(doc, preset)
setDxfRenderObject(doc, dxfHandles(doc).get(active)!, { ...preset, levels: 7, description: 'Seven levels' })
const background = appendDxfRenderObject(doc, ['ACAD_BACKGROUND', 'Sky'], {
  type: 'SOLID_BACKGROUND', color: 0xc2ddeeff
})
const view = dxfTables(doc).find(t => t.name === 'VIEW')!.records[0]!
setDxfViewBackground(doc, view, background)
const target = dxfRenderTarget(preset, 'level-first')
const entries = dxfRenderEntries(doc)
const links = dxfRenderLinks(doc)
```

* Read the OBJECTS record with `dxfRenderObject`. `dxfRenderObjectFields` emits the subclass groups and extended data. `dxfRenderEntries` returns the handle, record, decoded value and actual dictionary path. The path is undefined if ownership does not resolve uniquely to the root. Preserve the dictionary key separately from the preset name.
* `appendDxfRenderObject` accepts a nonempty path relative to the named object dictionary. Use ACAD_RENDER_RAPIDRT_SETTINGS or ACAD_RENDER_SETTINGS followed by a key for named presets. The corresponding active copies use root keys ACAD_RENDER_ACTIVE_RAPIDRT_SETTINGS and ACAD_RENDER_ACTIVE_SETTINGS. `setDxfActiveRenderPreset` writes a separate copy and reuses its handle on subsequent updates. Use ACAD_BACKGROUND followed by a key for backgrounds. RENDERGLOBAL and RENDERENVIRONMENT use ACAD_RENDER_GLOBAL and ACAD_RENDER_ENVIRONMENT.
* Register RAPIDRTRENDERSETTINGS and image-based lighting from AC1027, MENTALRAYRENDERSETTINGS from AC1015 and other supported types from AC1021. Individual readers may recognize fewer classes. Read and edit each setting with its original fields. The common `version` and the renderer-specific `presetVersion` are distinct. Preserve integer or boolean texture sampling, optional description, display index, diagnostic samples, energy multiplier and the position of the predefined flag.
* Choose a duration convention explicitly. `'level-first'` maps 0 to levels and 1 to minutes, as observed in named and active presets. `'time-first'` uses the opposite order in the published DXF table. Both use 2 for unlimited duration. Level range is 1 through 50 and time range is 1 through 1440 minutes. The stored code is unchanged.
* An image-based environment uses `displayCode` 290 by default or 291 for the alternate spelling. Rotation is in degrees. Keep the background handle even when the image is displayed. Background colors are packed 32-bit words. Compare signed and unsigned representations with `>>> 0`.
* `setDxfViewBackground` changes group 332 on VIEW, VPORT or VIEWPORT. Pass null to remove the link. `dxfRenderLinks` reports these links and secondary background or sun pointers. Inspect `status` for null, missing, wrongType or cycle. Existing invalid pointers can be retained while editing other fields. New and changed pointers must resolve to a compatible object or be zero where allowed.
* `setDxfRenderObject` keeps the object type, owner, handle and dictionary key. Omit `xdata` to preserve existing extended data or pass [] to remove it. `removeDxfRenderObject` removes an unreferenced dictionary entry and its record. Reacquire records after every structural edit. These APIs store render settings and links. They do not open images or render scenes.

## Section planes and section lines

```ts
import {
  createDxf, appendDxfSectionPlane, dxfSectionRegistry, setDxfSectionPlane
} from 'tsreport-core'

const doc = createDxf({ version: 'AC1032' })
const id = appendDxfSectionPlane(doc, {
  name: 'North', state: 1, flags: 5, vertical: [0, 0, 1], top: 5, bottom: 15,
  transparency: 70, indicator: { code: 62, index: 9 },
  vertices: [[0, 0, 0], [20, 0, 0]], back: []
}, {
  current: 4,
  generations: [{
    sectionType: 4, options: 17, sources: [], destination: '0', file: '',
    geometry: [{
      sectionType: 4, kind: 1, flags: 1, color: { code: 62, index: 1 },
      layer: '0', lineType: 'Continuous', lineTypeScale: 1, plotStyle: 'ByColor',
      lineWeight: -1, faceTransparency: 0, edgeTransparency: 0,
      hatchType: 0, hatchName: '', angle: 0, scale: 1, spacing: 1,
      endMarker: 'SectionGeometrySettings'
    }]
  }]
}, { layer: 'Sections' })
const entry = dxfSectionRegistry(doc).entries[0]!
setDxfSectionPlane(doc, entry.record, { ...entry.plane, top: 9 })
const result = dxfSectionRegistry(doc)
```

* `SECTION` starts a file section. Read a cutting plane from `SECTIONOBJECT` with `dxfSectionPlane`. State bits 1, 2 and 4 denote plane, bounded section and volume. Supply a nonzero vertical direction, at least two vertices, back-line points and indicator transparency from 0 through 100.
* `appendDxfSectionPlane` requires AC1021 or later. It assigns the owned settings handle and registers the model-space entity in ACAD_SECTION_MANAGER. `dxfSectionRegistry` resolves ordered members and checks owners. For individual records, `dxfSectionManager` and `dxfSectionSettings` accept names with or without underscores.
* Use section type 1 for live, 2 for 2D or 4 for 3D. Geometry kinds 1, 2, 4, 8 and 16 select boundary, fill, background, foreground and tangency lines. Combine source 1 (all) or 2 (selected entity handles) with destination 16 (new block), 32 (existing BLOCK_RECORD handle) or 64 (file name). Use `'0'` for an unused block handle. These fields store generation instructions. The writer does not generate cut geometry or access the destination file.
* Keep color code 62 or 63, optional group 411 string and the original geometry end marker. `setDxfSectionPlane` takes the linked plane and optional replacement settings. It keeps the settings handle, clears cached graphics and requests a manager refresh. Reacquire records after structural edits. Omit `xdata` to preserve it on edits or supply an empty array to remove it.
* A separate `SECTIONLINE` view symbol uses `dxfSectionLine`, `appendDxfEntity` and `setDxfSectionLine`. Use AC1027 or later for creation. Pass the view style and view representation handles or `'0'`. Preserve the second view group 70, the middle symbol group 90 and each point's group 280 as raw values. Supply at least two vertices. The writer derives both group 90 counts.

## Surfaces and linked modeler geometry

```ts
import {
  readDxf, dxfRecords, dxfSurface, dxfSurfacePoint, setDxfSurface,
  dxfModelerPayload, createDxf, appendDxfLinkedModeler, appendDxfEntity, dxfVersion
} from 'tsreport-core'

function copySweep(bytes: Uint8Array) {
  const doc = readDxf(bytes)
  const entity = dxfRecords(doc).find(r => r.type === 'SWEPTSURFACE')
  if (!entity) throw new Error('Missing sweep')
  const value = dxfSurface(entity)
  if (value.type !== 'SWEPTSURFACE') throw new Error('Expected a swept surface')
  const origin = dxfSurfacePoint(value.sweep.pathTransform, [0, 0, 0])
  const version = dxfVersion(doc)
  if (version !== 'AC1018' && version !== 'AC1021' && version !== 'AC1024' &&
      version !== 'AC1027' && version !== 'AC1032') throw new Error('Unsupported destination version')
  const target = createDxf({ version })
  if (value.storage === 'linked') {
    const payload = dxfModelerPayload(doc, entity)
    if (!payload) throw new Error('Missing modeler data')
    appendDxfLinkedModeler(target, value, payload.bytes)
  } else {
    appendDxfEntity(target, value)
  }
  setDxfSurface(doc, entity, { ...value, uIsolines: 8 })
  return { doc, target, origin }
}
```

* `dxfSurface` reads SURFACE, PLANESURFACE, EXTRUDEDSURFACE, LOFTEDSURFACE, REVOLVEDSURFACE and SWEPTSURFACE. `dxfSurfaceFields` emits the modeler and surface subclasses plus extended data. For inline creation use AC1018, AC1021 or AC1024 with `createDxf` or `appendDxfEntity`.
* Matrices have 16 row-major entries. An omitted matrix means identity. `dxfSurfacePoint` applies homogeneous division. Distinguish transforms 40 and 41 from computed sweep and path transforms 46 and 47. Angles are in radians. Preserve optional sweep group 71 separately from the common U isoline count.
* Each profile carries its ID group, class ID, declared size and ordered 310 chunks. Keep the exact terminal byte and bit count when present. Supported lengths are byte count, rounded-up bit count or a bit count with an extra byte at an exact byte boundary. Loft profiles retain input order. The group number alone does not identify every curve's role.
* `setDxfSurface` preserves the record type, storage mode, handle and owner. Omit `xdata` to retain it or pass an empty list to clear it. Supply the fourth argument only to bind or replace linked binary geometry. Edits invalidate cached graphics. A change to construction parameters does not recompute the solid, profiles, associative history or dependencies. Supply consistent encoded geometry for such changes.
* `appendDxfLinkedModeler` accepts linked surface, 3DSOLID, REGION or BODY metadata and the matching encoded bytes for AC1027 and AC1032. It creates the ACDSDATA section or uses the destination schema IDs, then links the new record by entity handle. A nonzero solid history handle must resolve in the destination. Cross-drawing copies require separate migration of history, external dependencies and application references.
* `setDxfModelerPayload` attaches missing data or replaces existing data and invalidates the display cache. Resolve the record again after editing. Use `readSab` or `dxfSab` to inspect tagged binary data. This operation does not translate between modeler formats, generate a UID or recover missing geometry. An unsupported or ambiguous data schema can prevent an append.

## Inline SAT geometry

```ts
import {
  createDxf, dxfRecords, createSatPrism, dxfSatStorage, dxfSat,
  dxfSatTopology, writeSatText, readSatText, setDxfSat
} from 'tsreport-core'

const corners = [[0, 0], [12, 0], [12, 5], [0, 5]] as const
const sheet = createSatPrism(corners)
const box = createSatPrism(corners, [0, 0, 3])
const doc = createDxf({
  version: 'AC1024',
  entities: [
    { type: 'REGION', ...dxfSatStorage(sheet) },
    { type: '3DSOLID', ...dxfSatStorage(box) }
  ]
})
const record = dxfRecords(doc)[1]!
const sat = dxfSat(record)
const graph = dxfSatTopology(sat)
const plain = writeSatText(sat)
const parsed = readSatText(plain)
parsed.header.source!.date = '2026-01-01'
setDxfSat(doc, record, parsed)
```

* `dxfSat` decodes inline modeler version 1 on BODY, 3DSOLID, REGION and surface records. The SAT header version is independent of the DXF file version. For linked binary data use `dxfModelerPayload`. Changing the DXF version does not convert the geometry format.
* `readSatText` and `writeSatText` operate on printable SAT text with LF line breaks. Use `dxfSatStorage` to encode modeler lines for DXF. The strings in `dxfModeler` and `dxfSurface` are already encoded. Do not apply DXF control escapes yourself.
* A nonzero `recordCount` is recomputed on write. Zero selects streaming form and requires `endMarker`. Keep `entityCount` and `flags` consistent with the original root objects. A source header is required from SAT version 400. Records can span lines. Counted strings can include delimiters. Token spacing and original numeric spelling preserve precision. Keep record order or remap every reference. Unknown fields remain tokens. The reader does not evaluate history streams.
* `dxfSatTopology` follows bodies, lumps, shells, faces, loops, directed edge uses, edges and vertices. Each ID is a zero-based index into `records`, with -1 for null. A loop lists coedge IDs in traversal order. Reverse the edge endpoints when its coedge is reversed. Vertex positions are local to the body. Transform records expose basis, translation and scale separately. Wire-only geometry and subshell traversal are outside this face-loop resolver. Curved edges retain their curve record IDs. Endpoints alone do not describe a curved boundary.
* `createSatPrism` produces SAT version 400. Supply one simple planar polygon without a repeated closing vertex, collinear corners or holes. Omit the extrusion for a two-sided planar face. Pass a vector with a nonzero component normal to the plane for a solid. The third argument is millimetres per unit and defaults to 1. For a solid, each edge has two oppositely directed uses.
* `setDxfSat` updates an existing inline model and clears its display cache. Reacquire the DXF record after editing. It preserves other subclasses and extended data. The writer checks references and syntax. Run `dxfSatTopology` for connectivity checks. Coordinate edits also require updating related surfaces, curves, dimensional constraints and construction history.

## Linked SAB geometry

```ts
import {
  createDxf, createSabPrism, appendDxfLinkedModeler, writeSab, readSab, dxfHandles,
  dxfSab, dxfSabTopology, setDxfSab
} from 'tsreport-core'

const doc = createDxf({ version: 'AC1032' })
const solid = createSabPrism([[0, 0], [12, 0], [12, 5], [0, 5]], [0, 0, 3], 22300, 1)
const bytes = writeSab(solid)
const decoded = readSab(bytes)
const id = appendDxfLinkedModeler(doc, {
  type: '3DSOLID', storage: 'linked', history: '0', hasUid: false,
  uid: '{00000000-0000-0000-0000-000000000000}'
}, bytes, { layer: 'Models' })
const record = dxfHandles(doc).get(id)!
const model = dxfSab(doc, record)
const graph = dxfSabTopology(model)
model.date = '2026-01-01'
setDxfSab(doc, record, model)
```

* `readSab` and `writeSab` operate on a binary shape payload. `dxfSab` resolves a linked shape from an entity and fails on missing or ambiguous data. `setDxfSab` writes an explicit replacement, attaching a missing payload if necessary. It invalidates cached graphics. Reacquire records after editing. Either ASCII or binary DXF can contain SAB payloads.
* `createSabPrism` shares the polygon and extrusion rules of `createSatPrism`. Omit the extrusion for a planar region. The third argument selects the SAB version and the fourth specifies millimetres per unit. Use 21800 for the AC1027 layout and 22300 for AC1032. The generator writes one kernel header and one body, with no construction history.
* Keep the original signature and version on edits. ACIS BinaryFile and ASM BinaryFile4 use four-byte header words. ASM BinaryFile8 uses eight-byte words and has synthetic test coverage only. Strings are UTF-8 with lengths measured in bytes. Tags 4 and 21 use the stream integer width, tag 23 always uses a signed 64-bit integer. Use `bigint` for exact 64-bit values. Pointers are zero-based record indices with -1 for null.
* A record's `name` lists tag 14 prefixes and the final tag 13 identifier. Join with a hyphen for the full name. Each tagged field is preserved independently. Record terminators are generated by the writer. Preserve `endMarker` and its optional spelling and terminator. Zero `recordCount` requires an end marker. Positive counts are recomputed.
* `dxfSabTopology` resolves face loops, directed edge uses, edges, vertices and transforms into the same index-based structure as `dxfSatTopology`. IDs include every record in the original stream. Compare geometry across versions after matching objects and accounting for index shifts. Curve and surface definitions remain tagged records. History partitions, arbitrary attribute semantics and conversion between kernel versions are outside this resolver.

## Model geometry and body placement

```ts
import {
  createSabPrism, dxfModelGeometry, dxfModelEdges, dxfModelEdgePoint,
  checkDxfModelGeometry, translateDxfModelBody, writeSab
} from 'tsreport-core'

const model = createSabPrism([[0, 0], [8, 0], [8, 5], [0, 5]], [0, 0, 4])
const body = dxfModelGeometry(model).topology.bodies[0]!.id
translateDxfModelBody(model, body, [10, -2, 3])
const geometry = dxfModelGeometry(model)
const check = checkDxfModelGeometry(geometry, 1e-6, 16)
const first = geometry.topology.edges[0]!
const edge = dxfModelEdges(geometry).get(first.id)!
const midpoint = dxfModelEdgePoint(edge, 0.5, geometry.placements.get(body))
const bytes = writeSab(model)
```

* Pass a decoded SAT or SAB document to `dxfModelGeometry`. The maps use record IDs. The returned geometry is a snapshot. Mutating its control points or maps does not update the document. Resolve it again after changing records.
* `translateDxfModelBody` adds a displacement in drawing coordinates to one body in the decoded model. Shared transforms are copied before editing. For a DXF update, pass the modified document to `setDxfSat` or `setDxfSab` on its original entity, then reacquire records. This edits body placement only. Reconcile construction history, associated features, annotations and derived surface data separately.
* `dxfModelEdges` resolves trimmed curve intervals and vertex coordinates. `dxfModelEdgePoint` accepts a fraction from 0 to 1 along the edge. For a reversed coedge use 1 minus the traversal fraction. A collapsed edge with a null curve returns its sole vertex. `dxfModelCurvePoint` uses the underlying line parameter or ellipse angle in radians. The line direction can have nonunit length.
* Point evaluators return local coordinates by default. Pass the body's placement matrix for drawing coordinates. Apply block insertion transforms separately. Geometry is evaluated in model units. No unit conversion is implicit.
* `dxfModelSurfacePoint` uses plane distances, cone generator distance and angle, sphere longitude and latitude, or torus ring and tube angles. These are evaluation conventions, independent of native analytic trim parameter scaling. Angles use radians. For open exact spline patches use native U and V knot coordinates. Control points vary fastest in U. `dxfModelTrimPoint` evaluates an explicit parameter curve in UV space.
* `checkDxfModelGeometry` checks edge endpoints and samples each directed boundary at the specified number of equal subdivisions plus both ends. The tolerance is an absolute model-space residual. Analytic tests use surface equations. Spline tests compare 3D edges with points evaluated along UV trims. Inspect both `issues` and `outsideRange`. The latter reports parameter interval violations separately. The test does not certify unsampled portions, interior intersections, orientation of an entire solid or CAD acceptance.
* Unsupported curve definitions, unsupported spline layouts or missing spline trims can prevent evaluation. The raw SAT or SAB record API remains available. Analytic point evaluation does not clip to the face boundary.

## Solid construction history and evaluation graphs

```ts
import {
  createDxf, createSatPrism, dxfSatStorage, dxfRecords, dxfHistoryMatrixFields,
  attachDxfSolidHistory, translateDxfHistorySolid, dxfSolidHistory,
  dxfHistoryMatrix, dxfSurfacePoint
} from 'tsreport-core'

const model = createSatPrism([[0, 0], [4, 0], [4, 2], [0, 2]], [0, 0, 6])
const drawing = createDxf({
  version: 'AC1024',
  entities: [{ type: '3DSOLID', ...dxfSatStorage(model) }]
})
const solid = () => dxfRecords(drawing, 'ENTITIES')[0]!
const id = attachDxfSolidHistory(drawing, solid(), {
  type: 'ACSH_BOX_CLASS', length: 4, width: 2, height: 6,
  expressionId: 1, expressionMajor: 33, expressionMinor: 29,
  nodeMajor: 33, nodeMinor: 29, major: 33, minor: 29,
  matrixFields: dxfHistoryMatrixFields([1, 0, 0, 2, 0, -1, 0, 1, 0, 0, 1, 3, 0, 0, 0, 1]),
  color: 256, stepId: 0, material: '0'
}, { showHistory: false, recordHistory: true })
translateDxfHistorySolid(drawing, solid(), [2, -4, 3])
const chain = dxfSolidHistory(drawing, solid())!
const center = dxfSurfacePoint(dxfHistoryMatrix(chain.primitives[0]!), [0, 0, 0])
```

* The example moves the center to `[4, -3, 6]`. Use `translateDxfHistorySolid` for a single body and single primitive without graph edges. It updates the SAT or SAB placement, invalidates cached entity graphics and moves the history matrix. Reacquire records after each edit. Other associations and annotations require separate handling.
* `attachDxfSolidHistory` takes an AC1021 or newer 3DSOLID with no history link or a null handle. Supply a matching box or sweep with expression ID 1 and a material handle in the same document or `'0'`. The call adds the three owned objects and their class declarations and returns the history handle. The caller must ensure that the existing body matches the construction. Attaching history neither compares nor regenerates geometry. The example's version fields describe one encoding. Preserve individual version values on existing drawings.
* `dxfSolidHistory` follows the owner chain, expression IDs and material references. Missing or null history returns `undefined`. Broken links and unsupported history classes throw. Primitives follow graph node order. Use `setDxfHistoryFlags` with both flags on the solid to change display and recording settings.
* `dxfHistoryObject` decodes individual history records and evaluation graphs, including graphs for dynamic blocks. `dxfHistoryFields` emits their subclass groups only. Keep the common header and XDATA. Graph edge indices use -1 for absent links. Both incoming and outgoing lists must be complete. A reverse pair represents two directed edges. Null expression handles remain in the graph. `dxfEvaluationIssues` reports missing objects, mismatched owners and expression IDs. The graph reader does not execute dynamic block actions.
* `matrixFields` preserves groups 40 through 55 exactly. Convert with `dxfHistoryMatrix` before using a row-major 4 by 4 matrix. Use `dxfHistoryMatrixFields` for the inverse conversion. Groups 50 through 55 include a degrees conversion even for translations and dimensionless components. Sweep profiles retain their original length, class ID and chunks. The history profile uses ID code 92 and its path uses 93. Treat the profile contents as opaque.

## Objects and modeler data

* Read `dxfRecords(doc, 'OBJECTS')`. Use `dxfObjectData` for SPATIAL_FILTER, SPATIAL_INDEX, LAYER_FILTER, LAYER_INDEX, IDBUFFER, RENDERENVIRONMENT or RENDERGLOBAL. Use `setDxfObjectData` to edit an object of the same type. `dxfObjectFields` returns only its subclass groups. For dictionaries use `dxfDictionary`.
* A spatial filter contains either two rectangle corners or a polygon, a plane normal, an origin, optional clip distances and two matrices. Supply each matrix as 12 numbers in file order. A missing clip plane differs from an enabled plane at distance zero. IDBUFFER references exclude common owner and reactor handles.
* Use `dxfModeler` for BODY, 3DSOLID and REGION. It reads inline encoded text lines and continuation groups, or linked metadata in newer files. `dxfModelerFields` emits the subclass groups. Inline creation requires AC1012 through AC1024. Use `dxfSat` for inline SAT content. These storage functions do not calculate surfaces.
* For linked geometry, call `dxfModelerPayload(doc, record)`. The entity handle selects the matching `ASM_Data` attribute in ACDSDATA. An unresolved link returns `undefined`. Multiple matches throw. `dxfDataPayloads` selects single byte-array attributes with an owner, including thumbnails, and verifies their declared lengths. `setDxfDataPayload(doc, item.record, bytes)` replaces one such payload, splitting chunks and adjusting its byte count. Keep the original schema and owner. No companion files are opened.

## Edit an existing file

```ts
import { readDxf, writeDxf, dxfRecords, appendDxfEntity } from 'tsreport-core'

function extend(bytes: Uint8Array): Uint8Array {
  const drawing = readDxf(bytes, { preserveFormatting: true })
  const line = dxfRecords(drawing).find(r => r.type === 'LINE')
  if (!line) throw new Error('Expected a line')
  const x = line.groups.find(g => g.code === 11)
  if (!x || typeof x.value !== 'number') throw new Error('Expected an endpoint')
  x.value += 5
  appendDxfEntity(drawing, { type: 'POINT', point: [5, 0] })
  return writeDxf(drawing)
}
```

* Pass bytes when encoding is unknown. A string is already decoded ASCII-format content. The reader detects binary by signature and verifies the code width against the header. AC1021 and later use UTF-8. Older byte streams use `$DWGCODEPAGE` or an explicit `encoding` label supported by the runtime. Unsupported encodings and invalid byte sequences can throw. The older comma format has dedicated `readEarlyDxf` and `writeEarlyDxf` functions for records and padding.
* `writeDxf` returns bytes in the document format unless overridden. `writeDxfText` always returns canonical text. Legacy text output escapes non-ASCII characters. Embedded NUL is written as a Unicode escape in binary strings. Standard binary DXF excludes group 999. Decide explicitly whether to retain comments in ASCII or remove them in a separate copy. Pre-R10 data cannot be written as binary.
* `preserveFormatting` requires byte input. It retains a per-group copy of the original ASCII spelling and line endings, increasing memory use. Write the same document with `writeDxf` to keep unchanged groups. New or edited groups use canonical encoding. An explicit `lineEnding` requests canonical formatting throughout. Replacing the document or group objects loses the associated formatting. Keep the original character encoding.
* Group order and duplicates matter. `dxfRecords` defaults to ENTITIES, including paper space. Inspect group 67 and ownership to separate spaces. HEADER records begin at group 9. Use `dxfSections` for arbitrary section bodies. `dxfValue` and `dxfPoint` use zero-based occurrences. `dxfText` joins MTEXT chunks and leaves formatting commands intact.
* A record contains a slice of shared group objects. Change `group.value` in place. To insert, delete or reorder fields, pass the complete replacement, including the initial marker, to `replaceDxfRecord`. Pass an empty array to delete. Resolve records again after structural edits. `appendDxfEntity` updates existing LAYER and APPID tables. VIEWPORT and OLE2FRAME with `paper: true` default to paper space. Other entities default to model space. Pass `'paper'` as the third argument to append to the active paper space. A headerless input uses the R12 entity convention.
* `dxfHandles` indexes uppercase hexadecimal handles without leading zeros and rejects duplicates. `dxfDictionary` returns name-to-handle entries. `dxfSubclasses` preserves repeated markers. `dxfXData` checks list balance. `dxfThumbnail` checks the byte count without decoding the picture. Pass `null` to `setDxfThumbnail` to remove the section.
* Group values include `bigint` for signed 64-bit fields and `Uint8Array` for chunks. Split chunks at 127 bytes with `dxfBinaryGroups`. Binary 32-bit fields decode as signed. For unsigned color bits use `Number(value) >>> 0`. Do not JSON-serialize the document directly.
* Use ordered groups for records outside `DxfEntity`. `CUSTOM` adds the common entity prefix automatically. Supply only the remaining fields, including required subclass markers. Unknown ASCII codes default to strings. Specify `groupTypes` on both read and write for unknown binary codes. The codec checks framing and value representation.

## Render DXF to PDF, SVG and Web Canvas

```ts
import {
  createDxf, writeDxf, dxfToPdf, dxfToSvg, renderDxfToPage,
  CanvasBackend, renderPage, createReport
} from 'tsreport-core'

const drawing = createDxf({
  units: 4,
  layers: [{ name: 'Outline', color: 5 }],
  entities: [
    { type: 'CIRCLE', layer: 'Outline', center: [50, 50], radius: 30 },
    { type: 'TEXT', layer: 'Outline', text: 'A-101', position: [35, 48], height: 6 },
  ],
})

const pdfBytes = dxfToPdf(drawing, { space: 'layouts', emitOptionalContent: true })
const svgMarkup = dxfToSvg(drawing)

// Direct Web Canvas rendering
const page = renderDxfToPage(drawing, { width: 800, height: 600 })
// renderPage(page, new CanvasBackend(canvasContext, { scale: 1 }))

// Native vector ImageDef asset inside a report (renders identically to PDF, Web Canvas and SVG)
const dxfAsset = writeDxf(drawing, { format: 'binary' })
const report = createReport({
  page: { width: 595, height: 842, margins: { top: 20, right: 20, bottom: 20, left: 20 } },
  bands: {
    title: {
      height: 320,
      elements: [{ type: 'image', x: 0, y: 0, width: 500, height: 300, source: 'plan' }],
    },
  },
}, { rows: [{}] }, { resources: { images: { plan: dxfAsset } } })
void [pdfBytes, svgMarkup, page, report]
```

* `renderDxfToNodes`, `renderDxfToPage`, `renderDxfToDocument` and `renderDxf` map Model Space or Paper Space `LAYOUT` sheets (with `VIEWPORT` projections, per-viewport frozen layers, non-rectangular clip boundaries and `SORTENTSTABLE` draw order) into `tsreport-core` render primitives. `space` accepts `'model'` (default), `'active'`, `'layouts'` (all non-empty Paper Space layouts in tab order, falling back to Model Space when none exist) or a layout name. Rendering honors `$LWDISPLAY`, `$LWDEFAULT`, `$LTSCALE`, `$CELTSCALE`, `$PSLTSCALE`, complex linetype inline text, `MLEADER` blocks, `PDFUNDERLAY`/`DWFUNDERLAY`/`DGNUNDERLAY` frames, `SECTIONLINE`, ACIS `3DSOLID`/`REGION`/`BODY`/`SURFACE` edges and `AcDbEntity` proxy graphics.
* `detectImageFormat` recognizes both ASCII and binary DXF byte streams as `'dxf'`, and `getImageDimensions` returns `getDxfIntrinsicSize(data)` in `pt`. `PdfBackend`, `CanvasBackend`, `SvgBackend` and `DxfBackend` draw `'dxf'` image resources directly as crisp vectors without rasterization.
* `readDxfSlide`, `writeDxfSlide`, `readDxfSlideLibrary`, `writeDxfSlideLibrary`, `renderDxfSlideToNodes` and `renderDxfSlideToPage` read, write and render AutoCAD `.sld` (Level 1 and Level 2) and `.slb` vector slide archives.

## Convert PDF and reports to DXF

```ts
import { pdfToDxf, pdfToDxfWithAssets, renderToDxf, DxfBackend, writeDxf } from 'tsreport-core'

function convertPdfDrawing(pdfBytes: Uint8Array): Uint8Array {
  const { document, dxfBytes, images } = pdfToDxfWithAssets(pdfBytes, {
    units: 'mm',
    multiPage: 'layouts',
    format: 'ascii',
  })
  void [document, images]
  return dxfBytes
}

function captureViaBackend(): Uint8Array {
  const backend = new DxfBackend({ units: 'mm' })
  backend.beginDocument()
  backend.beginPage(400, 300)
  backend.drawEllipse(200, 150, 80, 80, { stroke: '#0044cc', strokeWidth: 1.5 })
  backend.endPage()
  backend.endDocument()
  return writeDxf(backend.toDxfDocument())
}
void [convertPdfDrawing, captureViaBackend, pdfToDxf, renderToDxf]
```

* `DxfBackend` implements `RenderBackend`, converting top-down `pt` page coordinates into bottom-up DXF coordinates (`'mm'`, `'in'` or `'pt'`) while analytically recovering `LINE`, `LWPOLYLINE` (including rounded-rectangle `bulge` arcs), `CIRCLE`, rotated `ELLIPSE`, lossless degree-3 clamped `SPLINE`, multi-loop solid and gradient `HATCH` (classifying disjoint outer rings vs holes/islands under `'nonzero'` and `'evenodd'`), `TEXT` / `MTEXT` + `STYLE` (preserving 90/180/270 and arbitrary rotation, `oblique` and `widthFactor`), Optional Content `LAYER`s, dashed `LTYPE`s, `lineWeight`, `trueColor` + nearest ACI, and `IMAGE` + `IMAGEDEF`. `rotate(angleDeg)` takes degrees and default layer `'0'` is pre-initialized so single-page `renderPage(page, new DxfBackend())` works without `beginDocument()`.
* Multi-page documents emit tiled Model Space frames paired with Paper Space `LAYOUT` tabs and `VIEWPORT` windows when `multiPage` is `'layouts'`. `pdfToDxf` and `pdfToDxfWithAssets` also convert embedded 3D `U3D` and `PRC` PDF annotations into 3D DXF `MESH` entities.

For DXF text in `renderDxfToPage` or `renderDxfToDocument`, pass the same registered fonts to the DXF renderer and PDF backend. Without a face map, standard IDs such as `Helvetica` require `standardFonts: DXF_STANDARD_PDF_FONTS` on a manually created `PdfBackend`. For characters outside WinAnsi or archival and print profiles supply embeddable faces covering the drawing.

## Runtime exports

### readDxf

```text
function readDxf(input: string | Uint8Array | ArrayBuffer, options?: DxfReadOptions): DxfDocument;
```

### writeDxf

```text
function writeDxf(doc: DxfDocument, options?: DxfWriteOptions): Uint8Array;
```

### writeDxfText

```text
function writeDxfText(doc: DxfDocument, options?: Omit<DxfWriteOptions, 'format'>): string;
```

### dxfValueType

```text
function dxfValueType(code: number): DxfValueType | undefined;
```

### dxfSections

```text
function dxfSections(doc: DxfDocument): DxfSection[];
```

### dxfRecords

```text
function dxfRecords(doc: DxfDocument, section?: string): DxfRecord[];
```

### dxfHeader

```text
function dxfHeader(doc: DxfDocument, name: string): DxfGroup[];
```

### setDxfHeader

```text
function setDxfHeader(doc: DxfDocument, name: string, values: readonly DxfGroup[]): void;
```

### dxfVersion

```text
function dxfVersion(doc: DxfDocument): string;
```

### dxfValue

```text
function dxfValue(record: DxfRecord, code: number, occurrence?: number): DxfValue | undefined;
```

### replaceDxfRecord

```text
function replaceDxfRecord(doc: DxfDocument, record: DxfRecord, replacement: readonly DxfGroup[]): void;
```

### dxfPoint

```text
function dxfPoint(record: DxfRecord, code?: number, occurrence?: number): [number, number, number];
```

### dxfVertices

```text
function dxfVertices(record: DxfRecord): DxfVertex[];
```

### dxfText

```text
function dxfText(record: DxfRecord): string;
```

### createDxf

```text
function createDxf(options?: DxfDrawingOptions): DxfDocument;
```

### appendDxfEntity

```text
function appendDxfEntity(doc: DxfDocument, entity: DxfEntity, space?: 'model' | 'paper' | {
  layout: string;
}): string;
```

### readEarlyDxf

```text
function readEarlyDxf(bytes: Uint8Array): DxfEarlyDocument;
```

### writeEarlyDxf

```text
function writeEarlyDxf(doc: DxfEarlyDocument): Uint8Array;
```

### dxfTables

```text
function dxfTables(doc: DxfDocument): DxfContainer[];
```

### dxfBlocks

```text
function dxfBlocks(doc: DxfDocument): DxfContainer[];
```

### dxfXData

```text
function dxfXData(record: DxfRecord): DxfExtendedData[];
```

### dxfHandles

```text
function dxfHandles(doc: DxfDocument): Map<string, DxfRecord>;
```

### dxfBinaryGroups

```text
function dxfBinaryGroups(bytes: Uint8Array, code?: number): DxfGroup[];
```

### dxfThumbnail

```text
function dxfThumbnail(doc: DxfDocument): Uint8Array | undefined;
```

### setDxfThumbnail

```text
function setDxfThumbnail(doc: DxfDocument, bytes: Uint8Array | null): void;
```

### dxfSequences

```text
function dxfSequences(records: readonly DxfRecord[]): DxfSequence[];
```

### dxfDictionary

```text
function dxfDictionary(record: DxfRecord): Map<string, string>;
```

### dxfSubclasses

```text
function dxfSubclasses(record: DxfRecord): DxfSubclass[];
```

### dxfHatch

```text
function dxfHatch(record: DxfRecord): DxfHatch;
```

### dxfMesh

```text
function dxfMesh(record: DxfRecord): DxfMesh;
```

### dxfClasses

```text
function dxfClasses(doc: DxfDocument): DxfClass[];
```

### dxfClassGroups

```text
function dxfClassGroups(entry: DxfClass): DxfGroup[];
```

### dxfVariable

```text
function dxfVariable(doc: DxfDocument, name: string): DxfVariableValue | undefined;
```

### setDxfVariable

```text
function setDxfVariable(doc: DxfDocument, name: string, value: DxfVariableValue): void;
```

### dxfObjectData

```text
function dxfObjectData(record: DxfRecord): DxfObjectData;
```

### dxfObjectFields

```text
function dxfObjectFields(data: DxfObjectData): DxfGroup[];
```

### setDxfObjectData

```text
function setDxfObjectData(doc: DxfDocument, record: DxfRecord, data: DxfObjectData): void;
```

### dxfDataPayloads

```text
function dxfDataPayloads(doc: DxfDocument): DxfDataPayload[];
```

### setDxfDataPayload

```text
function setDxfDataPayload(doc: DxfDocument, record: DxfRecord, bytes: Uint8Array): void;
```

### dxfModeler

```text
function dxfModeler(record: DxfRecord): DxfModeler;
```

### dxfModelerFields

```text
function dxfModelerFields(data: DxfModeler): DxfGroup[];
```

### dxfModelerPayload

```text
function dxfModelerPayload(doc: DxfDocument, record: DxfRecord): DxfDataPayload | undefined;
```

### dxfOcsTransform

```text
function dxfOcsTransform(normal: DxfPoint): DxfTransform;
```

### dxfWorldToOcs

```text
function dxfWorldToOcs(p: DxfPoint, normal: DxfPoint): [number, number, number];
```

### dxfTransformPoint

```text
function dxfTransformPoint(m: DxfTransform, p: DxfPoint, vector?: boolean): [number, number, number];
```

### composeDxfTransforms

```text
function composeDxfTransforms(outer: DxfTransform, inner: DxfTransform): DxfTransform;
```

### dxfInsert

```text
function dxfInsert(record: DxfRecord): DxfInsert;
```

### dxfInsertTransform

```text
function dxfInsertTransform(insert: DxfInsert, base?: DxfPoint, row?: number, column?: number): DxfTransform;
```

### dxfPlacements

```text
function dxfPlacements(doc: DxfDocument): Generator<DxfPlacement>;
```

### dxfDimension

```text
function dxfDimension(record: DxfRecord): DxfDimension;
```

### dxfDimensionFields

```text
function dxfDimensionFields(d: DxfDimension, version?: string): DxfGroup[];
```

### dxfDimensionOverrides

```text
function dxfDimensionOverrides(record: DxfRecord): DxfDimensionOverride[];
```

### dxfDimensionOverrideGroups

```text
function dxfDimensionOverrideGroups(items: readonly DxfDimensionOverride[]): DxfGroup[];
```

### dxfDimensionScale

```text
function dxfDimensionScale(doc: DxfDocument, record: DxfRecord): number;
```

### dxfDimensionMeasurement

```text
function dxfDimensionMeasurement(d: DxfDimension, scale?: number): number;
```

### dxfLeader

```text
function dxfLeader(record: DxfRecord): DxfLeader;
```

### dxfTolerance

```text
function dxfTolerance(record: DxfRecord): DxfTolerance;
```

### dxfLeaderFields

```text
function dxfLeaderFields(data: DxfLeader | DxfTolerance): DxfGroup[];
```

### dxfMultiLeader

```text
function dxfMultiLeader(record: DxfRecord): DxfMultiLeader;
```

### dxfMultiLeaderFields

```text
function dxfMultiLeaderFields(data: DxfMultiLeader): DxfGroup[];
```

### dxfDimensionStyle

```text
function dxfDimensionStyle(record: DxfRecord): DxfDimensionStyle;
```

### dxfDimensionStyleFields

```text
function dxfDimensionStyleFields(style: DxfDimensionStyle): DxfGroup[];
```

### dxfDimensionSetting

```text
function dxfDimensionSetting(name: string, value: number | string | boolean, version?: string): DxfGroup;
```

### dxfSpline

```text
function dxfSpline(record: DxfRecord): DxfSpline;
```

### dxfSplineFields

```text
function dxfSplineFields(s: DxfSpline): DxfGroup[];
```

### dxfSplinePoint

```text
function dxfSplinePoint(s: DxfSpline, t: number): [number, number, number];
```

### dxfHelix

```text
function dxfHelix(record: DxfRecord): DxfHelix;
```

### dxfHelixFields

```text
function dxfHelixFields(h: DxfHelix): DxfGroup[];
```

### dxfPolyline

```text
function dxfPolyline(sequence: DxfSequence): DxfPolyline;
```

### dxfLightweightPolyline

```text
function dxfLightweightPolyline(record: DxfRecord): DxfLightweightPolyline;
```

### dxfBulgePoint

```text
function dxfBulgePoint(start: DxfPoint, end: DxfPoint, bulge: number, t: number): [number, number];
```

### dxfShape

```text
function dxfShape(r: DxfRecord): DxfShape;
```

### dxfMline

```text
function dxfMline(r: DxfRecord): DxfMline;
```

### dxfMlineFields

```text
function dxfMlineFields(m: DxfMline): DxfGroup[];
```

### dxfMlineStyle

```text
function dxfMlineStyle(r: DxfRecord): DxfMlineStyle;
```

### dxfMlineStyleFields

```text
function dxfMlineStyleFields(s: DxfMlineStyle): DxfGroup[];
```

### dxfRaster

```text
function dxfRaster(record: DxfRecord): DxfRaster;
```

### dxfRasterFields

```text
function dxfRasterFields(r: DxfRaster): DxfGroup[];
```

### dxfRasterPoint

```text
function dxfRasterPoint(r: DxfRaster, p: DxfPixelPair): [number, number, number];
```

### dxfUnderlay

```text
function dxfUnderlay(record: DxfRecord): DxfUnderlay;
```

### dxfUnderlayFields

```text
function dxfUnderlayFields(r: DxfUnderlay): DxfGroup[];
```

### dxfUnderlayTransform

```text
function dxfUnderlayTransform(r: DxfUnderlay): DxfTransform;
```

### dxfExternalDefinition

```text
function dxfExternalDefinition(record: DxfRecord): DxfImageDefinition | DxfUnderlayDefinition | DxfCoordinationDefinition;
```

### dxfExternalDefinitionFields

```text
function dxfExternalDefinitionFields(d: DxfImageDefinition | DxfUnderlayDefinition | DxfCoordinationDefinition): DxfGroup[];
```

### dxfImageReactor

```text
function dxfImageReactor(record: DxfRecord): DxfImageReactor;
```

### dxfImageReactorFields

```text
function dxfImageReactorFields(r: DxfImageReactor): DxfGroup[];
```

### dxfRasterVariables

```text
function dxfRasterVariables(record: DxfRecord): DxfRasterVariables;
```

### dxfWipeoutVariables

```text
function dxfWipeoutVariables(record: DxfRecord): DxfWipeoutVariables;
```

### dxfRasterVariableFields

```text
function dxfRasterVariableFields(v: DxfRasterVariables | DxfWipeoutVariables): DxfGroup[];
```

### dxfAttachments

```text
function dxfAttachments(doc: DxfDocument): DxfAttachmentIndex;
```

### appendDxfDefinition

```text
function appendDxfDefinition(doc: DxfDocument, entry: DxfNamedDefinition): string;
```

### dxfViewport

```text
function dxfViewport(r: DxfRecord): DxfViewport;
```

### dxfViewportFields

```text
function dxfViewportFields(v: DxfViewport, version?: string): DxfGroup[];
```

### dxfViewportScale

```text
function dxfViewportScale(v: DxfViewport): number;
```

### dxfViewportTransform

```text
function dxfViewportTransform(v: DxfViewport): DxfTransform;
```

### dxfViewportLinks

```text
function dxfViewportLinks(doc: DxfDocument, v: DxfViewport): DxfViewportLinks;
```

### dxfViewports

```text
function dxfViewports(doc: DxfDocument): DxfViewportPlacement[];
```

### dxfViewportTable

```text
function dxfViewportTable(r: DxfRecord): DxfViewportTable;
```

### dxfNamedView

```text
function dxfNamedView(r: DxfRecord): DxfNamedView;
```

### dxfUcs

```text
function dxfUcs(r: DxfRecord): DxfUcs;
```

### dxfViewTableFields

```text
function dxfViewTableFields(v: DxfViewTableEntry): DxfGroup[];
```

### dxfPlotSettings

```text
function dxfPlotSettings(record: DxfRecord): DxfPlotSettings;
```

### dxfPlotSettingsFields

```text
function dxfPlotSettingsFields(p: DxfPlotSettings): DxfGroup[];
```

### dxfPlotScale

```text
function dxfPlotScale(p: DxfPlotSettings, extent?: DxfXY, pixelDpi?: number): number;
```

### dxfPrintableSize

```text
function dxfPrintableSize(p: DxfPlotSettings, pixelDpi?: number): [number, number];
```

### dxfLayout

```text
function dxfLayout(r: DxfRecord): DxfLayout;
```

### dxfLayoutFields

```text
function dxfLayoutFields(v: DxfLayout): DxfGroup[];
```

### dxfLayouts

```text
function dxfLayouts(doc: DxfDocument): DxfLayoutEntry[];
```

### dxfPageSetups

```text
function dxfPageSetups(doc: DxfDocument): Map<string, DxfRecord>;
```

### dxfActiveLayout

```text
function dxfActiveLayout(doc: DxfDocument): DxfLayoutEntry | undefined;
```

### setDxfActiveLayout

```text
function setDxfActiveLayout(doc: DxfDocument, name: string): void;
```

### renameDxfLayout

```text
function renameDxfLayout(doc: DxfDocument, name: string, newName: string): void;
```

### setDxfPlotSettings

```text
function setDxfPlotSettings(doc: DxfDocument, r: DxfRecord, p: DxfPlotSettings): void;
```

### setDxfLayout

```text
function setDxfLayout(doc: DxfDocument, r: DxfRecord, layout: Omit<DxfLayout, 'plot'>): void;
```

### dxfTable

```text
function dxfTable(record: DxfRecord): DxfTable;
```

### dxfTableOwners

```text
function dxfTableOwners(t: DxfTable): Int32Array;
```

### dxfTableFields

```text
function dxfTableFields(t: DxfTable, version?: string): DxfGroup[];
```

### dxfDataTable

```text
function dxfDataTable(r: DxfRecord): DxfDataTable;
```

### dxfDataTableFields

```text
function dxfDataTableFields(t: DxfDataTable): DxfGroup[];
```

### setDxfDataTable

```text
function setDxfDataTable(doc: DxfDocument, r: DxfRecord, t: DxfDataTable): void;
```

### dxfTableStyle

```text
function dxfTableStyle(r: DxfRecord): DxfTableStyle;
```

### dxfTableStyleFields

```text
function dxfTableStyleFields(s: DxfTableStyle): DxfGroup[];
```

### dxfTableStyles

```text
function dxfTableStyles(doc: DxfDocument): Map<string, DxfRecord>;
```

### dxfLinkedTable

```text
function dxfLinkedTable(doc: DxfDocument, r: DxfRecord): DxfTable & {
  layer: string;
  style: string;
};
```

### dxfTableGeometry

```text
function dxfTableGeometry(t: DxfTable & {
  layer?: string;
}, style: DxfTableStyle, blocks?: readonly DxfBlock[]): DxfEntity[];
```

### dxfField

```text
function dxfField(r: DxfRecord): DxfField;
```

### dxfFieldFields

```text
function dxfFieldFields(field: DxfField): DxfGroup[];
```

### setDxfField

```text
function setDxfField(doc: DxfDocument, r: DxfRecord, field: DxfField): void;
```

### dxfFieldList

```text
function dxfFieldList(r: DxfRecord): DxfFieldList;
```

### dxfFieldListFields

```text
function dxfFieldListFields(list: DxfFieldList): DxfGroup[];
```

### dxfFieldIndex

```text
function dxfFieldIndex(doc: DxfDocument): DxfFieldIndex;
```

### rebuildDxfFieldList

```text
function rebuildDxfFieldList(doc: DxfDocument): void;
```

### dxfFieldTree

```text
function dxfFieldTree(index: DxfFieldIndex, handle: string): DxfFieldTree;
```

### dxfFieldText

```text
function dxfFieldText(tree: DxfFieldTree, resolve?: (node: DxfFieldTree) => string): string;
```

### dxfFieldTextChecksum

```text
function dxfFieldTextChecksum(text: string): number;
```

### setDxfFieldResult

```text
function setDxfFieldResult(doc: DxfDocument, record: DxfRecord, result: DxfFieldResult): void;
```

### appendDxfTextField

```text
function appendDxfTextField(doc: DxfDocument, owner: DxfRecord, tree: DxfFieldTree): string;
```

### dxfObjectLinks

```text
function dxfObjectLinks(r: DxfRecord): DxfObjectLinks;
```

### dxfNamedObject

```text
function dxfNamedObject(r: DxfRecord, version?: string): DxfNamedObject;
```

### dxfNamedObjectGroups

```text
function dxfNamedObjectGroups(o: DxfNamedObject, version?: string): DxfGroup[];
```

### dxfDisplayLinks

```text
function dxfDisplayLinks(doc: DxfDocument): DxfDisplayLinks;
```

### dxfDictionaryIndex

```text
function dxfDictionaryIndex(doc: DxfDocument): DxfDictionaryIndex;
```

### dxfDictionaryEntry

```text
function dxfDictionaryEntry(index: DxfDictionaryIndex, path: readonly string[], base?: string | undefined): DxfRecord | undefined;
```

### dxfRedrawOrder

```text
function dxfRedrawOrder(table: DxfSortTable, records: readonly DxfRecord[]): DxfRecord[];
```

### renameDxfDictionaryEntry

```text
function renameDxfDictionaryEntry(doc: DxfDocument, r: DxfRecord, oldName: string, newName: string): void;
```

### setDxfDictionaryDefault

```text
function setDxfDictionaryDefault(doc: DxfDocument, r: DxfRecord, name: string | null): void;
```

### setDxfNamedData

```text
function setDxfNamedData(doc: DxfDocument, r: DxfRecord, data: Exclude<DxfNamedData, DxfDictionaryData>): void;
```

### appendDxfNamedObject

```text
function appendDxfNamedObject(doc: DxfDocument, path: readonly string[], data: DxfNamedData, owner?: DxfRecord): string;
```

### removeDxfNamedObject

```text
function removeDxfNamedObject(doc: DxfDocument, r: DxfRecord): void;
```

### dxfTableContent

```text
function dxfTableContent(record: DxfRecord): DxfTableContent;
```

### dxfTableContentFields

```text
function dxfTableContentFields(content: DxfTableContent): DxfGroup[];
```

### dxfTableGeometryData

```text
function dxfTableGeometryData(r: DxfRecord): DxfTableGeometryData;
```

### dxfTableGeometryFields

```text
function dxfTableGeometryFields(g: DxfTableGeometryData): DxfGroup[];
```

### dxfTableLinks

```text
function dxfTableLinks(doc: DxfDocument, r: DxfRecord): DxfTableLinks;
```

### setDxfTableText

```text
function setDxfTableText(doc: DxfDocument, r: DxfRecord, edits: readonly DxfTableTextEdit[]): void;
```

### dxfProxyGraphics

```text
function dxfProxyGraphics(r: DxfRecord): DxfProxyGraphics | undefined;
```

### dxfProxyGraphicsFields

```text
function dxfProxyGraphicsFields(graphics: DxfProxyGraphics): DxfGroup[];
```

### setDxfProxyGraphics

```text
function setDxfProxyGraphics(doc: DxfDocument, r: DxfRecord, graphics: DxfProxyGraphics | null): void;
```

### dxfPrimitive

```text
function dxfPrimitive(record: DxfRecord): DxfPrimitive;
```

### dxfPrimitiveFields

```text
function dxfPrimitiveFields(primitive: DxfPrimitive, version?: string): DxfGroup[];
```

### dxfPrimitiveIssues

```text
function dxfPrimitiveIssues(e: DxfPrimitive): DxfPrimitiveIssue[];
```

### setDxfPrimitives

```text
function setDxfPrimitives(doc: DxfDocument, edits: readonly DxfPrimitiveEdit[]): void;
```

### dxfPrimitiveBounds

```text
function dxfPrimitiveBounds(e: DxfPrimitive, m?: DxfTransform): DxfPrimitiveBounds;
```

### dxfPrimitivePoint

```text
function dxfPrimitivePoint(e: DxfPrimitive, t?: number, m?: DxfTransform): DxfPoint3;
```

### dxfNormalizeEllipse

```text
function dxfNormalizeEllipse(e: Extract<DxfPrimitive, {
  type: 'ELLIPSE';
}>): Extract<DxfPrimitive, {
  type: 'ELLIPSE';
}>;
```

### dxfFaceEdges

```text
function dxfFaceEdges(e: DxfFacePrimitive, m?: DxfTransform): DxfFaceEdge[];
```

### dxfTextEntity

```text
function dxfTextEntity(r: DxfRecord): DxfTextEntity;
```

### dxfTextEntityFields

```text
function dxfTextEntityFields(e: DxfTextEntity, version?: string): DxfGroup[];
```

### dxfMTextXData

```text
function dxfMTextXData(r: DxfRecord): DxfMTextXData;
```

### dxfMTextXDataFields

```text
function dxfMTextXDataFields(e: DxfMTextXData): DxfGroup[];
```

### dxfMTextColumnRecords

```text
function dxfMTextColumnRecords(record: DxfRecord, index: ReadonlyMap<string, DxfRecord>): DxfRecord[];
```

### dxfTextStyle

```text
function dxfTextStyle(r: DxfRecord): DxfTextStyle;
```

### dxfTextStyleFields

```text
function dxfTextStyleFields(s: DxfTextStyle): DxfGroup[];
```

### dxfTextAnchors

```text
function dxfTextAnchors(e: DxfTextEntity, m?: DxfTransform): [number, number, number][];
```

### dxfAttributeBindings

```text
function dxfAttributeBindings(block: DxfContainer, seq: DxfSequence): DxfAttributeBinding[];
```

### setDxfTextEntities

```text
function setDxfTextEntities(doc: DxfDocument, edits: readonly DxfTextEdit[]): void;
```

### dxfAppId

```text
function dxfAppId(record: DxfRecord): DxfAppId;
```

### dxfAppIdFields

```text
function dxfAppIdFields(app: DxfAppId): DxfGroup[];
```

### dxfLayer

```text
function dxfLayer(record: DxfRecord): DxfLayer;
```

### dxfLayerFields

```text
function dxfLayerFields(layer: DxfLayer, version?: string): DxfGroup[];
```

### dxfLayerTransparency

```text
function dxfLayerTransparency(layer: DxfLayer): number | undefined;
```

### dxfLineType

```text
function dxfLineType(record: DxfRecord): DxfLineType;
```

### dxfLineTypeFields

```text
function dxfLineTypeFields(line: DxfLineType, version?: string): DxfGroup[];
```

### dxfLineTypeLength

```text
function dxfLineTypeLength(line: DxfLineType): number;
```

### dxfLinkedLineType

```text
function dxfLinkedLineType(r: DxfRecord, styles: readonly DxfRecord[]): DxfLineType;
```

### dxfBlockRecord

```text
function dxfBlockRecord(r: DxfRecord): DxfBlockRecord;
```

### dxfBlockRecordFields

```text
function dxfBlockRecordFields(e: DxfBlockRecord): DxfGroup[];
```

### dxfBlockUnitData

```text
function dxfBlockUnitData(e: DxfBlockProperties): {
  version: number;
  units: number;
} | undefined;
```

### dxfBlockBoundary

```text
function dxfBlockBoundary(r: DxfRecord): DxfBlockBoundary;
```

### dxfBlockBoundaryGroups

```text
function dxfBlockBoundaryGroups(b: DxfBlockBoundary, version?: string): DxfGroup[];
```

### dxfBlockReferences

```text
function dxfBlockReferences(record: DxfRecord, index: ReadonlyMap<string, DxfRecord>): DxfBlockReference[];
```

### setDxfSymbols

```text
function setDxfSymbols(doc: DxfDocument, changes: DxfSymbolChanges): void;
```

### setDxfBlockProperties

```text
function setDxfBlockProperties(doc: DxfDocument, r: DxfRecord, change: DxfBlockUpdate): void;
```

### dxfDimensionAssociation

```text
function dxfDimensionAssociation(record: DxfRecord): DxfDimensionAssociation;
```

### dxfDimensionAssociationFields

```text
function dxfDimensionAssociationFields(a: DxfDimensionAssociation): DxfGroup[];
```

### dxfResolveDimensionAssociation

```text
function dxfResolveDimensionAssociation(doc: DxfDocument, r: DxfRecord, index?: ReadonlyMap<string, DxfRecord>): DxfResolvedDimension;
```

### dxfLeaderStyleDefinition

```text
function dxfLeaderStyleDefinition(r: DxfRecord): DxfLeaderStyleDefinition;
```

### dxfLeaderStyleFields

```text
function dxfLeaderStyleFields(s: DxfLeaderStyleDefinition): DxfGroup[];
```

### dxfLeaderStyles

```text
function dxfLeaderStyles(doc: DxfDocument): Map<string, DxfRecord>;
```

### dxfLeaderOverrideMask

```text
function dxfLeaderOverrideMask(names: readonly DxfLeaderOverride[]): number;
```

### dxfLeaderOverrides

```text
function dxfLeaderOverrides(mask: number): DxfLeaderOverride[];
```

### dxfEffectiveLeaderStyle

```text
function dxfEffectiveLeaderStyle(style: DxfLeaderStyleDefinition, leader: DxfMultiLeader): {
  values: DxfLeaderStyleDefinition;
  overrides: DxfLeaderOverride[];
  unresolved: DxfLeaderOverride[];
};
```

### appendDxfDimensionAssociation

```text
function appendDxfDimensionAssociation(doc: DxfDocument, a: DxfDimensionAssociation): string;
```

### dxfDimensionAssociationRecord

```text
function dxfDimensionAssociationRecord(dimension: DxfRecord, index: ReadonlyMap<string, DxfRecord>): DxfRecord | undefined;
```

### setDxfDimensionAssociation

```text
function setDxfDimensionAssociation(doc: DxfDocument, r: DxfRecord, a: DxfDimensionAssociation): void;
```

### refreshDxfDimension

```text
function refreshDxfDimension(doc: DxfDocument, association: DxfRecord): number;
```

### appendDxfLeaderStyle

```text
function appendDxfLeaderStyle(doc: DxfDocument, name: string, s: DxfLeaderStyleDefinition): string;
```

### setDxfLeaderStyle

```text
function setDxfLeaderStyle(doc: DxfDocument, r: DxfRecord, s: DxfLeaderStyleDefinition): void;
```

### setDxfLeaderStyleReference

```text
function setDxfLeaderStyleReference(doc: DxfDocument, leader: DxfRecord, style: DxfRecord): void;
```

### dxfLight

```text
function dxfLight(r: DxfRecord): DxfLight;
```

### dxfLightFields

```text
function dxfLightFields(v: DxfLight): DxfGroup[];
```

### dxfLightList

```text
function dxfLightList(r: DxfRecord): DxfLightList;
```

### dxfLightListFields

```text
function dxfLightListFields(v: DxfLightList): DxfGroup[];
```

### dxfResolveLightList

```text
function dxfResolveLightList(v: DxfLightList, index: ReadonlyMap<string, DxfRecord>): {
  handle: string;
  name: string;
  status: 'missing' | 'wrongType' | 'nameMismatch' | 'ok';
  record?: DxfRecord;
}[];
```

### dxfSun

```text
function dxfSun(r: DxfRecord): DxfSun;
```

### dxfSunFields

```text
function dxfSunFields(v: DxfSun): DxfGroup[];
```

### dxfSunSeconds

```text
function dxfSunSeconds(v: DxfSun, unit: 'seconds' | 'milliseconds'): number;
```

### dxfSunStudy

```text
function dxfSunStudy(r: DxfRecord): DxfSunStudy;
```

### dxfSunStudyFields

```text
function dxfSunStudyFields(v: DxfSunStudy): DxfGroup[];
```

### appendDxfLightList

```text
function appendDxfLightList(doc: DxfDocument, name: string, v: DxfLightList): string;
```

### appendDxfSun

```text
function appendDxfSun(doc: DxfDocument, owner: DxfRecord, v: DxfSun): string;
```

### appendDxfSunStudy

```text
function appendDxfSunStudy(doc: DxfDocument, v: DxfSunStudy): string;
```

### dxfViewSun

```text
function dxfViewSun(owner: DxfRecord, index: ReadonlyMap<string, DxfRecord>): DxfRecord | undefined;
```

### setDxfLight

```text
function setDxfLight(doc: DxfDocument, r: DxfRecord, v: DxfLight): void;
```

### setDxfLightList

```text
function setDxfLightList(doc: DxfDocument, r: DxfRecord, v: DxfLightList): void;
```

### setDxfSun

```text
function setDxfSun(doc: DxfDocument, r: DxfRecord, v: DxfSun): void;
```

### setDxfSunStudy

```text
function setDxfSunStudy(doc: DxfDocument, r: DxfRecord, v: DxfSunStudy): void;
```

### dxfVisualStyle

```text
function dxfVisualStyle(r: DxfRecord): DxfVisualStyle;
```

### dxfVisualStyleFields

```text
function dxfVisualStyleFields(v: DxfVisualStyle): DxfGroup[];
```

### dxfApplyVisualStyle

```text
function dxfApplyVisualStyle(base: DxfVisualTraits, style: DxfVisualStyle): DxfVisualTraits;
```

### dxfMaterial

```text
function dxfMaterial(r: DxfRecord): DxfMaterial;
```

### dxfMaterialFields

```text
function dxfMaterialFields(v: DxfMaterial): DxfGroup[];
```

### dxfMapCoordinates

```text
function dxfMapCoordinates(map: DxfMaterialMap, point: readonly [number, number, number]): [number, number, number];
```

### dxfAppearanceDefinitions

```text
function dxfAppearanceDefinitions(doc: DxfDocument): {
  materials: Map<string, DxfRecord>;
  visualStyles: Map<string, DxfRecord>;
  materialProxies: Map<string, DxfRecord>;
  visualStyleProxies: Map<string, DxfRecord>;
};
```

### dxfAppearanceLinks

```text
function dxfAppearanceLinks(doc: DxfDocument, index?: ReadonlyMap<string, DxfRecord>): DxfAppearanceLink[];
```

### appendDxfMaterial

```text
function appendDxfMaterial(doc: DxfDocument, v: DxfMaterial): string;
```

### appendDxfVisualStyle

```text
function appendDxfVisualStyle(doc: DxfDocument, key: string, v: DxfVisualStyle): string;
```

### setDxfMaterial

```text
function setDxfMaterial(doc: DxfDocument, r: DxfRecord, v: DxfMaterial): void;
```

### setDxfVisualStyle

```text
function setDxfVisualStyle(doc: DxfDocument, r: DxfRecord, v: DxfVisualStyle): void;
```

### setDxfAppearanceReference

```text
function setDxfAppearanceReference(doc: DxfDocument, r: DxfRecord, kind: 'MATERIAL' | 'VISUALSTYLE', handle: string | null, scope?: 'entity' | 'view' | 'layer'): void;
```

### dxfProxyClass

```text
function dxfProxyClass(record: DxfRecord, classes: readonly DxfClass[]): DxfClass;
```

### dxfProxy

```text
function dxfProxy(r: DxfRecord): DxfProxy;
```

### dxfProxyFields

```text
function dxfProxyFields(v: DxfProxy): DxfGroup[];
```

### dxfProxyReferences

```text
function dxfProxyReferences(v: DxfProxy): DxfProxyReference[];
```

### dxfRebindProxy

```text
function dxfRebindProxy(v: DxfProxy, source: readonly DxfClass[], destination: readonly DxfClass[], handles: ReadonlyMap<string, string>): DxfProxy;
```

### appendDxfProxyClass

```text
function appendDxfProxyClass(doc: DxfDocument, entry: DxfClass): number;
```

### appendDxfProxyObject

```text
function appendDxfProxyObject(doc: DxfDocument, path: readonly string[], v: DxfProxy, owner?: DxfRecord): string;
```

### setDxfProxy

```text
function setDxfProxy(doc: DxfDocument, r: DxfRecord, v: DxfProxy): void;
```

### dxfProxyLinks

```text
function dxfProxyLinks(r: DxfRecord, index: ReadonlyMap<string, DxfRecord>): DxfProxyLink[];
```

### dxfProxyVariable

```text
function dxfProxyVariable(v: DxfProxy): DxfProxyVariable | undefined;
```

### dxfProxyVariableSubclass

```text
function dxfProxyVariableSubclass(v: DxfProxyVariable): DxfSubclass;
```

### dxfProxyGraphicBytes

```text
function dxfProxyGraphicBytes(commands: DxfProxyGraphics['commands']): Uint8Array;
```

### dxfGraphicCommand

```text
function dxfGraphicCommand(command: {
  type: number;
  data: Uint8Array;
}): DxfGraphicCommand | undefined;
```

### dxfGraphicCommandBytes

```text
function dxfGraphicCommandBytes(v: DxfGraphicCommand): {
  type: number;
  data: Uint8Array;
};
```

### dxfOleFrame

```text
function dxfOleFrame(r: DxfRecord): DxfOleFrame;
```

### dxfOleFrameFields

```text
function dxfOleFrameFields(v: DxfOleFrame): DxfGroup[];
```

### dxfVbaProject

```text
function dxfVbaProject(r: DxfRecord): DxfVbaProject;
```

### dxfVbaProjectFields

```text
function dxfVbaProjectFields(v: DxfVbaProject): DxfGroup[];
```

### dxfOleEnvelope

```text
function dxfOleEnvelope(frame: DxfOleFrame): DxfOleEnvelope | undefined;
```

### dxfOleEnvelopeBytes

```text
function dxfOleEnvelopeBytes(v: DxfOleEnvelope): Uint8Array;
```

### dxfTranslateOleFrame

```text
function dxfTranslateOleFrame(frame: DxfOleFrame, delta: DxfPoint): DxfOleFrame;
```

### dxfWithOleContent

```text
function dxfWithOleContent(frame: DxfOleFrame, content: Uint8Array): DxfOleFrame;
```

### dxfVbaProjectRecord

```text
function dxfVbaProjectRecord(doc: DxfDocument): DxfRecord | undefined;
```

### appendDxfVbaProject

```text
function appendDxfVbaProject(doc: DxfDocument, v: DxfVbaProject): string;
```

### setDxfOleFrame

```text
function setDxfOleFrame(doc: DxfDocument, r: DxfRecord, v: DxfOleFrame): void;
```

### setDxfVbaProject

```text
function setDxfVbaProject(doc: DxfDocument, r: DxfRecord, v: DxfVbaProject): void;
```

### readDxfCompound

```text
function readDxfCompound(bytes: Uint8Array): DxfCompoundFile;
```

### dxfCompoundEntry

```text
function dxfCompoundEntry(file: DxfCompoundFile, path: readonly string[]): DxfCompoundStorage | DxfCompoundStream | undefined;
```

### writeDxfCompound

```text
function writeDxfCompound(file: DxfCompoundFile): Uint8Array;
```

### dxfLayerLinks

```text
function dxfLayerLinks(doc: DxfDocument, record: DxfRecord): DxfLayerLinks;
```

### appendDxfLayerIndex

```text
function appendDxfLayerIndex(doc: DxfDocument, block: DxfRecord, path: readonly string[], timestamp: number): string;
```

### refreshDxfLayerIndex

```text
function refreshDxfLayerIndex(doc: DxfDocument, record: DxfRecord, timestamp: number): void;
```

### appendDxfLayerFilter

```text
function appendDxfLayerFilter(doc: DxfDocument, insert: DxfRecord, path: readonly string[], filter: DxfLayerFilter): string;
```

### dxfFilterBlockLayers

```text
function dxfFilterBlockLayers(doc: DxfDocument, block: DxfRecord, filter: DxfLayerFilter): DxfRecord[];
```

### dxfGeoData

```text
function dxfGeoData(r: DxfRecord): DxfGeoData;
```

### dxfGeoDataFields

```text
function dxfGeoDataFields(v: DxfGeoData): DxfGroup[];
```

### dxfGeoDataRecord

```text
function dxfGeoDataRecord(doc: DxfDocument, block: DxfRecord): DxfRecord | undefined;
```

### appendDxfGeoData

```text
function appendDxfGeoData(doc: DxfDocument, block: DxfRecord, data: DxfGeoData): string;
```

### setDxfGeoData

```text
function setDxfGeoData(doc: DxfDocument, r: DxfRecord, data: DxfGeoData): void;
```

### dxfLocalGridPoint

```text
function dxfLocalGridPoint(data: DxfGeoData, p: DxfPoint, options?: DxfLocalGridOptions): DxfPoint3;
```

### dxfGeoMeshPoint

```text
function dxfGeoMeshPoint(mesh: DxfGeoMesh, p: DxfXY, inverse?: boolean): DxfXY | undefined;
```

### dxfCoordinationModel

```text
function dxfCoordinationModel(r: DxfRecord): DxfCoordinationModel;
```

### dxfCoordinationModelFields

```text
function dxfCoordinationModelFields(model: DxfCoordinationModel): DxfGroup[];
```

### dxfCoordinationPoint

```text
function dxfCoordinationPoint(model: DxfCoordinationModel, p: DxfPoint, units: 'matrix' | 'source'): DxfPoint3;
```

### dxfCoordinationBounds

```text
function dxfCoordinationBounds(model: DxfCoordinationModel, box: {
  min: DxfPoint;
  max: DxfPoint;
}, units: 'matrix' | 'source'): DxfPrimitiveBounds;
```

### dxfTransformCoordinationModel

```text
function dxfTransformCoordinationModel(model: DxfCoordinationModel, after: DxfTransform): DxfCoordinationModel;
```

### setDxfCoordinationModel

```text
function setDxfCoordinationModel(doc: DxfDocument, r: DxfRecord, model: DxfCoordinationModel): void;
```

### setDxfExternalDefinition

```text
function setDxfExternalDefinition(doc: DxfDocument, r: DxfRecord, definition: DxfNamedDefinition['definition']): void;
```

### rebindDxfAttachment

```text
function rebindDxfAttachment(doc: DxfDocument, r: DxfRecord, key: string | readonly string[]): void;
```

### removeDxfDefinition

```text
function removeDxfDefinition(doc: DxfDocument, r: DxfRecord): void;
```

### removeDxfDanglingImageReactors

```text
function removeDxfDanglingImageReactors(doc: DxfDocument, r: DxfRecord): string[];
```

### dxfRenderTarget

```text
function dxfRenderTarget(preset: DxfRapidPreset, convention: 'level-first' | 'time-first'): DxfRenderTarget;
```

### dxfRenderObject

```text
function dxfRenderObject(r: DxfRecord): DxfRenderObject;
```

### dxfRenderObjectFields

```text
function dxfRenderObjectFields(value: DxfRenderObject): DxfGroup[];
```

### dxfRenderEntries

```text
function dxfRenderEntries(doc: DxfDocument): DxfRenderEntry[];
```

### dxfRenderLinks

```text
function dxfRenderLinks(doc: DxfDocument, handles?: ReadonlyMap<string, DxfRecord>): DxfRenderLink[];
```

### appendDxfRenderObject

```text
function appendDxfRenderObject(doc: DxfDocument, path: readonly string[], value: DxfRenderObject): string;
```

### setDxfRenderObject

```text
function setDxfRenderObject(doc: DxfDocument, r: DxfRecord, value: DxfRenderObject): void;
```

### setDxfActiveRenderPreset

```text
function setDxfActiveRenderPreset(doc: DxfDocument, preset: DxfRapidPreset | DxfRayTracePreset): string;
```

### setDxfViewBackground

```text
function setDxfViewBackground(doc: DxfDocument, r: DxfRecord, handle: string | null): void;
```

### removeDxfRenderObject

```text
function removeDxfRenderObject(doc: DxfDocument, r: DxfRecord): void;
```

### dxfSectionPlane

```text
function dxfSectionPlane(r: DxfRecord): DxfSectionPlane;
```

### dxfSectionPlaneFields

```text
function dxfSectionPlaneFields(v: DxfSectionPlane): DxfGroup[];
```

### dxfSectionManager

```text
function dxfSectionManager(r: DxfRecord): DxfSectionManager;
```

### dxfSectionManagerFields

```text
function dxfSectionManagerFields(v: DxfSectionManager): DxfGroup[];
```

### dxfSectionSettings

```text
function dxfSectionSettings(r: DxfRecord): DxfSectionSettings;
```

### dxfSectionSettingsFields

```text
function dxfSectionSettingsFields(v: DxfSectionSettings): DxfGroup[];
```

### dxfSectionLine

```text
function dxfSectionLine(r: DxfRecord): DxfSectionLine;
```

### dxfSectionLineFields

```text
function dxfSectionLineFields(v: DxfSectionLine): DxfGroup[];
```

### dxfSectionRegistry

```text
function dxfSectionRegistry(doc: DxfDocument): DxfSectionRegistry;
```

### appendDxfSectionPlane

```text
function appendDxfSectionPlane(doc: DxfDocument, plane: Omit<DxfSectionPlane, 'settings'>, settings: DxfSectionSettings, appearance?: Pick<DxfEntity, 'layer' | 'lineType' | 'color' | 'trueColor' | 'lineWeight' | 'material' | 'entityVisualStyle'>): string;
```

### setDxfSectionPlane

```text
function setDxfSectionPlane(doc: DxfDocument, r: DxfRecord, plane: DxfSectionPlane, settings?: DxfSectionSettings): void;
```

### setDxfSectionLine

```text
function setDxfSectionLine(doc: DxfDocument, r: DxfRecord, value: DxfSectionLine): void;
```

### dxfSurface

```text
function dxfSurface(r: DxfRecord): DxfSurface;
```

### dxfSurfaceFields

```text
function dxfSurfaceFields(v: DxfSurface): DxfGroup[];
```

### dxfSurfacePoint

```text
function dxfSurfacePoint(m: readonly number[] | undefined, p: DxfPoint): [number, number, number];
```

### appendDxfLinkedModeler

```text
function appendDxfLinkedModeler(doc: DxfDocument, value: (DxfModeler | DxfSurface) & {
  storage: 'linked';
}, bytes: Uint8Array, appearance?: Pick<DxfEntity, 'layer' | 'lineType' | 'color' | 'trueColor' | 'lineWeight' | 'material' | 'entityVisualStyle'>, space?: 'model' | 'paper' | {
  layout: string;
}): string;
```

### setDxfModelerPayload

```text
function setDxfModelerPayload(doc: DxfDocument, r: DxfRecord, bytes: Uint8Array): void;
```

### setDxfSurface

```text
function setDxfSurface(doc: DxfDocument, r: DxfRecord, value: DxfSurface, bytes?: Uint8Array): void;
```

### readSatText

```text
function readSatText(text: string): DxfSatDocument;
```

### writeSatText

```text
function writeSatText(doc: DxfSatDocument): string;
```

### dxfSat

```text
function dxfSat(r: DxfRecord): DxfSatDocument;
```

### dxfSatStorage

```text
function dxfSatStorage(doc: DxfSatDocument): Extract<DxfModelerStorage, {
  storage: 'inline';
}>;
```

### setDxfSat

```text
function setDxfSat(doc: DxfDocument, r: DxfRecord, value: DxfSatDocument): void;
```

### dxfSatTopology

```text
function dxfSatTopology(doc: DxfSatDocument): DxfSatTopology;
```

### createSatPrism

```text
function createSatPrism(outline: readonly DxfPoint[], extrusion?: DxfPoint, units?: number): DxfSatDocument;
```

### readSab

```text
function readSab(bytes: Uint8Array): DxfSabDocument;
```

### writeSab

```text
function writeSab(doc: DxfSabDocument): Uint8Array;
```

### dxfSab

```text
function dxfSab(doc: DxfDocument, r: DxfRecord): DxfSabDocument;
```

### setDxfSab

```text
function setDxfSab(doc: DxfDocument, r: DxfRecord, value: DxfSabDocument): void;
```

### dxfSabTopology

```text
function dxfSabTopology(doc: DxfSabDocument): DxfSatTopology;
```

### createSabPrism

```text
function createSabPrism(outline: readonly DxfPoint[], extrusion?: DxfPoint, version?: 21800 | 22300, units?: number): DxfSabDocument;
```

### dxfModelGeometry

```text
function dxfModelGeometry(doc: DxfSatDocument | DxfSabDocument): DxfModelGeometry;
```

### dxfModelCurvePoint

```text
function dxfModelCurvePoint(c: DxfModelCurve, t: number, placement?: DxfTransform): DxfPoint3;
```

### dxfModelSurfacePoint

```text
function dxfModelSurfacePoint(s: DxfModelSurface, u: number, v: number, placement?: DxfTransform): DxfPoint3;
```

### dxfModelTrimPoint

```text
function dxfModelTrimPoint(trim: DxfModelTrim, t: number): [number, number];
```

### dxfModelEdges

```text
function dxfModelEdges(g: DxfModelGeometry): Map<number, DxfModelEdge>;
```

### dxfModelEdgePoint

```text
function dxfModelEdgePoint(edge: DxfModelEdge, s: number, placement?: DxfTransform): DxfPoint3;
```

### checkDxfModelGeometry

```text
function checkDxfModelGeometry(g: DxfModelGeometry, tolerance: number, segments?: number): DxfModelCheck;
```

### translateDxfModelBody

```text
function translateDxfModelBody(doc: DxfSatDocument | DxfSabDocument, id: number, offset: DxfPoint): void;
```

### dxfHistoryObject

```text
function dxfHistoryObject(r: DxfRecord): DxfHistoryObject;
```

### dxfHistoryFields

```text
function dxfHistoryFields(data: DxfHistoryObject): DxfGroup[];
```

### dxfHistoryMatrix

```text
function dxfHistoryMatrix(node: DxfHistoryPrimitive): number[];
```

### dxfHistoryMatrixFields

```text
function dxfHistoryMatrixFields(matrix: readonly number[]): number[];
```

### dxfEvaluationIssues

```text
function dxfEvaluationIssues(doc: DxfDocument, r: DxfRecord): DxfEvaluationIssue[];
```

### dxfSolidHistory

```text
function dxfSolidHistory(doc: DxfDocument, r: DxfRecord): DxfHistoryChain | undefined;
```

### attachDxfSolidHistory

```text
function attachDxfSolidHistory(doc: DxfDocument, r: DxfRecord, p: DxfHistoryPrimitive, flags: Pick<DxfSolidHistory, 'showHistory' | 'recordHistory'>): string;
```

### setDxfHistoryFlags

```text
function setDxfHistoryFlags(doc: DxfDocument, r: DxfRecord, flags: Pick<DxfSolidHistory, 'showHistory' | 'recordHistory'>): void;
```

### translateDxfHistorySolid

```text
function translateDxfHistorySolid(doc: DxfDocument, r: DxfRecord, offset: DxfPoint): void;
```


### dxfJulianToDate

```text
function dxfJulianToDate(julian: number): Date;
```

### dxfDateToJulian

```text
function dxfDateToJulian(date: Date | number): number;
```

### dxfElapsedDaysToMs

```text
function dxfElapsedDaysToMs(days: number): number;
```

### dxfMsToElapsedDays

```text
function dxfMsToElapsedDays(ms: number): number;
```

### dxfInterpolateSpline

```text
function dxfInterpolateSpline(s: DxfSpline): DxfSpline;
```

### dxfEvaluateSpline

```text
function dxfEvaluateSpline(s: DxfSpline, segmentsPerSpan?: number): [number, number, number][];
```

### dxfHelixPoint

```text
function dxfHelixPoint(h: DxfHelix, t: number): [number, number, number];
```

### DXF_STANDARD_LINEWEIGHTS

```text
const DXF_STANDARD_LINEWEIGHTS: readonly number[];
```

### dxfRgbHex

```text
function dxfRgbHex(rgb: number): string;
```

### dxfParseHexColor

```text
function dxfParseHexColor(color: string): number | null;
```

### dxfAciRgb

```text
function dxfAciRgb(aci: number, lightBackground?: boolean): number;
```

### dxfAciHex

```text
function dxfAciHex(aci: number, lightBackground?: boolean): string;
```

### dxfNearestAci

```text
function dxfNearestAci(rgb: number, lightBackground?: boolean): number;
```

### dxfTransparencyToOpacity

```text
function dxfTransparencyToOpacity(packed: number | undefined): number;
```

### dxfOpacityToTransparency

```text
function dxfOpacityToTransparency(opacity: number): number;
```

### dxfLineWeightMm

```text
function dxfLineWeightMm(weight: number | undefined, defaultMm?: number): number;
```

### dxfLineWeightPt

```text
function dxfLineWeightPt(weight: number | undefined, defaultMm?: number, hairlinePt?: number): number;
```

### dxfNearestLineWeight

```text
function dxfNearestLineWeight(strokeWidthPt: number): number;
```

### dxfUnitToMm

```text
function dxfUnitToMm(insunits: number | undefined, unitlessMm?: number): number;
```

### dxfUnitToPt

```text
function dxfUnitToPt(insunits: number | undefined, unitlessPt?: number): number;
```

### decodeDxfSpecialChars

```text
function decodeDxfSpecialChars(input: string): string;
```

### parseDxfSingleText

```text
function parseDxfSingleText(input: string, initial?: Partial<DxfTextRunStyle>): DxfFormattedSpan[];
```

### parseDxfMText

```text
function parseDxfMText(input: string, initial?: Partial<DxfTextRunStyle>): DxfMTextParagraph[];
```

### dxfPlainText

```text
function dxfPlainText(input: string, multiline?: boolean): string;
```

### dxf3dLine

```text
function dxf3dLine(record: DxfRecord): Dxf3dLine;
```

### dxf3dLineFields

```text
function dxf3dLineFields(line: Dxf3dLine, version?: string): DxfGroup[];
```

### dxfRText

```text
function dxfRText(record: DxfRecord): DxfRText;
```

### dxfRTextFields

```text
function dxfRTextFields(rtext: DxfRText): DxfGroup[];
```

### dxfArcAlignedText

```text
function dxfArcAlignedText(record: DxfRecord): DxfArcAlignedText;
```

### dxfArcAlignedTextFields

```text
function dxfArcAlignedTextFields(a: DxfArcAlignedText): DxfGroup[];
```

### dxfArcAlignedGlyphs

```text
function dxfArcAlignedGlyphs(a: DxfArcAlignedText): DxfArcAlignedGlyph[];
```

### resolveDxfDimensionStyle

```text
function resolveDxfDimensionStyle(doc: DxfDocument | undefined, record: DxfRecord | undefined, styleName?: string): DxfDimensionStyleResolved;
```

### formatDxfDimensionText

```text
function formatDxfDimensionText(dim: DxfDimension, style: DxfDimensionStyleResolved): string;
```

### dxfDimensionGeometry

```text
function dxfDimensionGeometry(dim: DxfDimension, options?: {
    doc?: DxfDocument;
    record?: DxfRecord;
    layer?: string;
    style?: DxfDimensionStyleResolved;
}): DxfEntity[];
```

### readDxfSlide

```text
function readDxfSlide(input: Uint8Array | ArrayBuffer): DxfSlide;
```

### writeDxfSlide

```text
function writeDxfSlide(slide: DxfSlideInit): Uint8Array;
```

### readDxfSlideLibrary

```text
function readDxfSlideLibrary(input: Uint8Array | ArrayBuffer): DxfSlideLibraryEntry[];
```

### writeDxfSlideLibrary

```text
function writeDxfSlideLibrary(entries: readonly {
    name: string;
    slide: DxfSlideInit;
}[]): Uint8Array;
```

### sampleDxfHatchRings

```text
function sampleDxfHatchRings(hatch: DxfHatch): DxfRing2D[];
```

### selectActiveDxfHatchRings

```text
function selectActiveDxfHatchRings(rings: readonly DxfRing2D[], style?: number): DxfRing2D[];
```

### generateDxfHatchPatternSegments

```text
function generateDxfHatchPatternSegments(hatch: DxfHatch, activeRings: readonly DxfRing2D[], maxLinesPerFamily?: number): [number, number, number, number][];
```

### ensureDxfDocument

```text
function ensureDxfDocument(input: DxfInput): DxfDocument;
```

### dxfBounds

```text
function dxfBounds(input: DxfInput, options?: {
    space?: 'model' | 'paper' | (string & {});
    plotMode?: boolean;
}): DxfBounds;
```

### getDxfIntrinsicSize

```text
function getDxfIntrinsicSize(input: DxfInput): {
    width: number;
    height: number;
};
```

### renderDxfToNodes

```text
function renderDxfToNodes(input: DxfInput, options?: DxfRenderOptions): RenderNode[];
```

### renderDxfToPage

```text
function renderDxfToPage(input: DxfInput, options?: DxfRenderOptions): RenderPage;
```

### renderDxfToDocument

```text
function renderDxfToDocument(input: DxfInput, options?: DxfRenderOptions): RenderDocument;
```

### renderDxf

```text
function renderDxf(input: DxfInput, backend: RenderBackend, x: number, y: number, width: number, height: number, options?: Omit<DxfRenderOptions, 'x' | 'y' | 'width' | 'height'>): void;
```

### renderDxfSlideToNodes

```text
function renderDxfSlideToNodes(slide: DxfSlide, options?: {
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    background?: string;
    lightBackground?: boolean;
    strokeWidth?: number;
}): RenderNode[];
```

### renderDxfSlideToPage

```text
function renderDxfSlideToPage(slide: DxfSlide, options?: {
    width?: number;
    height?: number;
    background?: string;
    lightBackground?: boolean;
    strokeWidth?: number;
}): RenderPage;
```

### DXF_STANDARD_PDF_FONTS

```text
const DXF_STANDARD_PDF_FONTS: Readonly<Record<string, string>>;
```

### dxfToPdf

```text
function dxfToPdf(input: DxfInput, options?: DxfToPdfOptions): Uint8Array;
```

### dxfToSvg

```text
function dxfToSvg(input: DxfInput, options?: DxfRenderOptions): string;
```

### dxfToSvgPages

```text
function dxfToSvgPages(input: DxfInput, options?: DxfRenderOptions): string[];
```

### DxfBackend

```text
class DxfBackend implements RenderBackend {
  constructor(options?: DxfConvertOptions);
  beginDocument(): void;
  endDocument(): void;
  setImages(images: Record<string, string | Uint8Array>): void;
  beginPage(width: number, height: number, _options?: {
        transparencyGroup?: RenderPageTransparencyGroup;
    }): void;
  endPage(): void;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(angleDeg: number): void;
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  clip(_x: number, _y: number, _width: number, _height: number): void;
  clipPath(_commands: Uint8Array, _coords: Float32Array, _fillRule?: 'nonzero' | 'evenodd'): void;
  setOpacity(opacity: number): void;
  setBlendMode(_mode: BlendMode): void;
  setOverprint(_fill: boolean, _stroke: boolean, _mode: OverprintMode): void;
  beginTransparencyGroup(_width: number, _height: number, options: TransparencyGroupOptions): void;
  endTransparencyGroup(): void;
  beginOptionalContent(group: RenderOptionalContent): void;
  endOptionalContent(): void;
  addEntity(entity: DxfEntity): void;
  drawLine(x1: number, y1: number, x2: number, y2: number, lineWidth: number, color: string, dash?: number[]): void;
  drawRect(x: number, y: number, width: number, height: number, options?: RectDrawOptions): void;
  drawEllipse(cx: number, cy: number, rx: number, ry: number, options?: ShapeDrawOptions): void;
  drawPath(commands: Uint8Array, coords: Float32Array, options?: ShapeDrawOptions): void;
  drawPathData(d: string, transform: [number, number, number, number, number, number], options?: ShapeDrawOptions): boolean;
  drawPdfSourceVector(source: RenderPdfSourceVector, options: PathPaintOptions): void;
  drawPathWithPaints(commands: Uint8Array, coords: Float32Array, options: PathPaintOptions): void;
  drawText(x: number, y: number, text: string, fontId: string, fontSize: number, color: string, options?: TextDrawOptions): void;
  drawSvg(x: number, y: number, width: number, height: number, svgData: string): void;
  drawImage(x: number, y: number, width: number, height: number, imageId: string, _options?: ImageDrawOptions): void;
  drawImageData(x: number, y: number, width: number, height: number, data: Uint8Array, mimeType?: string): void;
  drawImageAffine(a: number, b: number, c: number, d: number, e: number, f: number, imageId: string, options?: ImageDrawOptions): void;
  drawImageDataAffine(a: number, b: number, c: number, d: number, e: number, f: number, data: Uint8Array, mimeType?: string): void;
  getExtractedImages(): Record<string, Uint8Array>;
  toDxfDocument(): DxfDocument;
  toDxfString(): string;
  toUint8Array(): Uint8Array;
}
```

### renderToDxf

```text
function renderToDxf(doc: RenderDocument, options?: DxfConvertOptions): DxfDocument;
```

### renderToDxfBytes

```text
function renderToDxfBytes(doc: RenderDocument, options?: DxfConvertOptions): Uint8Array;
```

### dxfFromImportedPage

```text
function dxfFromImportedPage(page: ImportedPage, options?: DxfConvertOptions & {
    annotations?: readonly ImportedAnnotation[];
}): DxfDocument;
```

### pdfToDxfWithAssets

```text
function pdfToDxfWithAssets(pdfBytes: Uint8Array, options?: DxfConvertOptions): PdfToDxfResult;
```

### pdfToDxf

```text
function pdfToDxf(pdfBytes: Uint8Array, options?: DxfConvertOptions): DxfDocument;
```

### pdfToDxfBytes

```text
function pdfToDxfBytes(pdfBytes: Uint8Array, options?: DxfConvertOptions): Uint8Array;
```

## Type-only exports

### DxfValue

```text
type DxfValue = string | number | boolean | bigint | Uint8Array;
```

### DxfValueType

```text
type DxfValueType = 'string' | 'double' | 'int16' | 'int32' | 'int64' | 'boolean' | 'binary';
```

### DxfGroup

```text
interface DxfGroup {
  code: number;
  value: DxfValue;
}
```

### DxfFormat

```text
type DxfFormat = 'ascii' | 'binary';
```

### DxfDocument

```text
interface DxfDocument {
  format: DxfFormat;
  groups: DxfGroup[];
  dosEof?: boolean;
  /** Code width when a binary file has no version header. */
  binaryCodeWidth?: 1 | 2;
}
```

### DxfReadOptions

```text
interface DxfReadOptions {
  /** Keep the spelling and line breaks of unchanged ASCII groups for writeDxf. */
  preserveFormatting?: boolean;
  /** Original byte encoding for pre-2007 drawings without a usable code page. */
  encoding?: string;
  /** Specify the type of nonstandard codes. */
  groupTypes?: Readonly<Record<number, DxfValueType>>;
}
```

### DxfWriteOptions

```text
interface DxfWriteOptions {
  format?: DxfFormat;
  lineEnding?: '\r\n' | '\n' | '\r';
  groupTypes?: Readonly<Record<number, DxfValueType>>;
}
```

### DxfSection

```text
interface DxfSection {
  name: string;
  /** Index of the SECTION group. */
  start: number;
  /** First group after the section name. */
  content: number;
  /** Index of ENDSEC, excluded from the body. */
  end: number;
}
```

### DxfRecord

```text
interface DxfRecord {
  type: string;
  start: number;
  end: number;
  /** Includes the leading type group. The objects are shared with the document. */
  groups: DxfGroup[];
}
```

### DxfPoint

```text
type DxfPoint = readonly [number, number, number?];
```

### DxfVertex

```text
interface DxfVertex {
  x: number;
  y: number;
  startWidth?: number;
  endWidth?: number;
  bulge?: number;
  id?: number;
}
```

### DxfEntity

```text
type DxfEntity = {
    material?: string;
    entityVisualStyle?: string;
    layer?: string;
    color?: number;
    trueColor?: number;
    lineType?: string;
    lineWeight?: number;
    extrusion?: DxfPoint;
    extra?: readonly DxfGroup[];
} & (DxfCoordinationModel | DxfOleFrame | (DxfProxy & {
    type: 'ACAD_PROXY_ENTITY';
}) | DxfLight | DxfSectionLine | DxfPrimitive | Dxf3dLine | DxfArcAlignedText | DxfRText | DxfLightweightPolyline | (DxfPolyline & {
    sequenceEnd?: DxfBoundaryStyle;
}) | ({
    type: 'TEXT';
} & DxfTextProperties) | DxfMText | ({
    type: 'ATTDEF';
    prompt: string;
} & DxfAttribute) | {
    type: 'INSERT';
    position: DxfPoint;
    name: string;
    scale?: DxfPoint;
    rotation?: number;
    columns?: number;
    rows?: number;
    columnSpacing?: number;
    rowSpacing?: number;
    attributes?: readonly DxfAttribute[];
    sequenceEnd?: DxfBoundaryStyle;
} | DxfTable | DxfSpline | DxfHelix | DxfViewport | DxfRaster | DxfUnderlay | DxfShape | DxfMline | {
    type: 'HATCH';
    loops: readonly (readonly DxfVertex[])[];
} | (DxfSurface & {
    storage: 'inline';
}) | (DxfModeler & {
    storage: 'inline';
}) | DxfDimension | DxfLeader | DxfTolerance | DxfMultiLeader | DxfHatch | DxfMesh | {
    type: 'CUSTOM';
    name: string;
    fields: readonly DxfGroup[];
});
```

### DxfVersion

```text
type DxfVersion = 'AC1006' | 'AC1009' | 'AC1012' | 'AC1014' | 'AC1015' | 'AC1018' | 'AC1021' | 'AC1024' | 'AC1027' | 'AC1032';
```

### DxfLayer

```text
interface DxfLayer {
  name: string;
  color?: number;
  flags?: number;
  trueColor?: number;
  colorName?: string;
  lineType?: string;
  plot?: boolean;
  lineWeight?: number;
  plotStyle?: string;
  material?: string;
  visualStyle?: string;
  xdata?: readonly DxfExtendedData[];
}
```

### DxfBlock

```text
interface DxfBlock {
  flags?: number;
  description?: string;
  path?: string;
  beginStyle?: DxfBoundaryStyle;
  endStyle?: DxfBoundaryStyle;
  record?: DxfBlockProperties;
  xdata?: readonly DxfExtendedData[];
  name: string;
  base?: DxfPoint;
  entities: readonly DxfEntity[];
}
```

### DxfDrawingOptions

```text
interface DxfDrawingOptions extends DxfAttachmentOptions, DxfLayoutOptions, DxfTabularOptions {
  applications?: readonly DxfAppId[];
  lineTypes?: readonly DxfLineType[];
  textStyles?: readonly DxfTextStyle[];
  viewTables?: readonly DxfViewTableEntry[];
  mlineStyles?: readonly DxfMlineStyle[];
  dimensionStyles?: readonly DxfDimensionStyle[];
  classes?: readonly DxfClass[];
  version?: DxfVersion;
  format?: DxfFormat;
  units?: number;
  layers?: readonly DxfLayer[];
  blocks?: readonly DxfBlock[];
  entities?: readonly DxfEntity[];
  paperSpace?: readonly DxfEntity[];
}
```

### DxfEarlyDocument

```text
interface DxfEarlyDocument {
  records: DxfEarlyRecord[];
  padding: Uint8Array;
  lineEnding: '\r\n' | '\n' | '\r';
}
```

### DxfEarlyRecord

```text
interface DxfEarlyRecord {
  name: string;
  layer: number;
  lines: string[];
}
```

### DxfContainer

```text
interface DxfContainer {
  name: string;
  header: DxfRecord;
  records: DxfRecord[];
  end: DxfRecord;
}
```

### DxfExtendedData

```text
interface DxfExtendedData {
  application: string;
  groups: DxfGroup[];
}
```

### DxfAttribute

```text
interface DxfAttribute extends DxfTextProperties {
  tag: string;
  flags?: number;
  locked?: boolean;
  fieldLength?: number;
  attributeVersion?: number;
  secondaryAlignment?: DxfTextAlignment;
  extension?: DxfAttributeExtension;
  multiline?: DxfMText;
}
```

### DxfSequence

```text
interface DxfSequence {
  header: DxfRecord;
  children: DxfRecord[];
  end?: DxfRecord;
}
```

### DxfSubclass

```text
interface DxfSubclass {
  name: string;
  groups: DxfGroup[];
}
```

### DxfXY

```text
type DxfXY = readonly [number, number];
```

### DxfHatchEdge

```text
type DxfHatchEdge = {
  kind: 'line';
  start: DxfXY;
  end: DxfXY;
} | {
  kind: 'arc';
  center: DxfXY;
  radius: number;
  startAngle: number;
  endAngle: number;
  ccw: boolean;
} | {
  kind: 'ellipse';
  center: DxfXY;
  majorAxis: DxfXY;
  ratio: number;
  startAngle: number;
  endAngle: number;
  ccw: boolean;
} | {
  kind: 'spline';
  degree: number;
  periodic?: boolean;
  rational?: boolean;
  knots: readonly number[];
  controls: readonly DxfXY[];
  weights?: readonly number[];
  fit?: readonly DxfXY[];
  startTangent?: DxfXY;
  endTangent?: DxfXY;
};
```

### DxfHatchPath

```text
type DxfHatchPath = {
  flags?: number;
  sources?: readonly string[];
} & ({
  vertices: readonly Pick<DxfVertex, 'x' | 'y' | 'bulge'>[];
  closed?: boolean;
} | {
  edges: readonly DxfHatchEdge[];
});
```

### DxfPatternLine

```text
interface DxfPatternLine {
  angle: number;
  base: DxfXY;
  offset: DxfXY;
  dashes: readonly number[];
}
```

### DxfGradient

```text
interface DxfGradient {
  /** False preserves inactive gradient stops on a solid fill. */
  active?: boolean;
  name: string;
  angle: number;
  shift: number;
  singleColor: boolean;
  tint: number;
  stops: readonly {
      position: number;
      index?: number;
      rgb: number;
  }[];
}
```

### DxfHatch

```text
type DxfHatch = {
  extrusion?: DxfPoint;
  elevation?: number;
  name?: string;
  paths: readonly DxfHatchPath[];
  /** A solid may retain an inactive pattern definition. */
  solid?: boolean;
  patternType?: number;
  pattern?: {
      angle: number;
      scale: number;
      double?: boolean;
      lines: readonly DxfPatternLine[];
  };
  gradient?: DxfGradient;
} & ({
  type: 'HATCH';
  associative?: boolean;
  style?: number;
  pixelSize?: number;
  seeds?: readonly DxfXY[];
} | {
  type: 'MPOLYGON';
  polygonVersion?: number;
  fillColor?: number;
  offset?: DxfXY;
  annotated?: boolean;
  degenerate?: number;
});
```

### DxfMesh

```text
interface DxfMesh {
  type: 'MESH';
  meshVersion?: number;
  blendCrease?: boolean;
  subdivision?: number;
  vertices: readonly DxfPoint[];
  faces: readonly (readonly number[])[];
  edges?: readonly (readonly [number, number])[];
  creases?: readonly number[];
  /** Per-subentity property records, including their 91 and 92 headers. */
  overrides?: readonly (readonly DxfGroup[])[];
}
```

### DxfClass

```text
interface DxfClass {
  name: string;
  className: string;
  application: string;
  proxyFlags: number;
  instances?: number;
  wasProxy: boolean;
  isEntity: boolean;
}
```

### DxfVariableValue

```text
type DxfVariableValue = string | number | boolean | readonly [number, number] | readonly [number, number, number];
```

### DxfObjectData

```text
type DxfObjectData = DxfLayerIndex | DxfLayerFilter | {
  type: 'IDBUFFER';
  references: readonly string[];
} | {
  type: 'SPATIAL_INDEX';
  timestamp: number;
} | {
  type: 'SPATIAL_FILTER';
  boundary: readonly DxfXY[];
  normal: DxfPoint;
  origin: DxfPoint;
  enabled: boolean;
  front?: number;
  back?: number;
  inverseInsert: readonly number[];
  toClip: readonly number[];
} | {
  type: 'RENDERENVIRONMENT';
  version: number;
  fog: boolean;
  backgroundFog: boolean;
  color: readonly [number, number, number];
  density: DxfXY;
  distance: DxfXY;
  useImage: boolean;
  image: string;
} | {
  type: 'RENDERGLOBAL';
  version: number;
  procedure: number;
  destination: number;
  save: boolean;
  filename: string;
  width: number;
  height: number;
  presetsFirst: boolean;
  highInfo: boolean;
};
```

### DxfDataPayload

```text
interface DxfDataPayload {
  record: DxfRecord;
  handle: string;
  name: string;
  bytes: Uint8Array;
}
```

### DxfModeler

```text
type DxfModeler = {
  type: 'BODY' | '3DSOLID' | 'REGION';
  history?: string;
} & DxfModelerStorage;
```

### DxfInsert

```text
interface DxfInsert {
  type: 'INSERT';
  name: string;
  position: DxfPoint;
  scale?: DxfPoint;
  rotation?: number;
  rows?: number;
  columns?: number;
  rowSpacing?: number;
  columnSpacing?: number;
  extrusion?: DxfPoint;
  attributesFollow?: boolean;
}
```

### DxfPlacement

```text
interface DxfPlacement {
  sequence: DxfSequence;
  transform: DxfTransform;
  layer: string;
  paperSpace: boolean;
  path: readonly {
      insert: DxfRecord;
      row: number;
      column: number;
  }[];
  /** Attached attribute positions are already expressed in the parent's frame. */
  attached: boolean;
}
```

### DxfTransform

```text
type DxfTransform = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number
];
```

### DxfDimension

```text
type DxfDimension = {
  /** WCS definition point. The subtype determines its geometric role. */
  definition: DxfPoint;
  /** Text midpoint in OCS. */
  textPosition: DxfPoint;
  block?: string;
  style?: string;
  text?: string;
  extrusion?: DxfPoint;
  /** High bits of group 70. Null preserves an omitted default type. */
  flags?: number | null;
  dimensionVersion?: number;
  attachment?: number;
  lineSpacing?: number;
  spacingFactor?: number;
  storedMeasurement?: number;
  textRotation?: number;
  horizontalDirection?: number;
  group73?: number;
  group74?: number;
  group75?: number;
} & ({
  type: 'DIMENSION';
  kind: 'linear' | 'aligned';
  first: DxfPoint;
  second: DxfPoint;
  insertion?: DxfPoint;
  rotation?: number;
  oblique?: number;
} | {
  type: 'DIMENSION';
  kind: 'angular';
  first: DxfPoint;
  second: DxfPoint;
  other: DxfPoint;
  arcPoint: DxfPoint;
} | {
  type: 'DIMENSION';
  kind: 'angular3';
  first: DxfPoint;
  second: DxfPoint;
  center: DxfPoint;
  arcPoint?: DxfPoint;
} | {
  type: 'DIMENSION';
  kind: 'radius' | 'diameter';
  chord: DxfPoint;
  leaderLength?: number;
} | {
  type: 'DIMENSION';
  kind: 'ordinate';
  feature: DxfPoint;
  leaderEnd: DxfPoint;
  axis: 'x' | 'y';
} | {
  type: 'LARGE_RADIAL_DIMENSION';
  kind: 'jogged';
  overrideCenter: DxfPoint;
  jog: DxfPoint;
  chord: DxfPoint;
  jogAngle: number;
} | {
  type: 'ARC_DIMENSION';
  kind: 'arc';
  first: DxfPoint;
  second: DxfPoint;
  center: DxfPoint;
  partial: number;
  startParameter: number;
  endParameter: number;
  hasLeader: number;
  leaderStart?: DxfPoint;
  leaderEnd?: DxfPoint;
  arcType?: number;
});
```

### DxfDimensionOverride

```text
interface DxfDimensionOverride {
  variable: number;
  field: DxfGroup;
}
```

### DxfLeader

```text
interface DxfLeader {
  type: 'LEADER';
  style?: string;
  arrow?: boolean;
  spline?: boolean;
  annotationType?: number;
  hookDirection?: number;
  hook?: boolean;
  textHeight?: number;
  textWidth?: number;
  vertices: readonly DxfPoint[];
  colorByBlock?: number;
  annotation?: string;
  extrusion?: DxfPoint;
  horizontal?: DxfPoint;
  blockOffset?: DxfPoint;
  annotationOffset?: DxfPoint;
}
```

### DxfTolerance

```text
interface DxfTolerance {
  type: 'TOLERANCE';
  style?: string;
  position: DxfPoint;
  text: string;
  extrusion?: DxfPoint;
  xAxis?: DxfPoint;
}
```

### DxfMultiLeader

```text
interface DxfMultiLeader {
  type: 'MULTILEADER' | 'MLEADER';
  version?: number;
  context: DxfMLeaderContext;
  properties: DxfMLeaderStyle;
}
```

### DxfMLeaderNode

```text
interface DxfMLeaderNode {
  hasLastPoint: boolean;
  hasDogleg: boolean;
  lastPoint?: DxfPoint;
  dogleg?: DxfPoint;
  breaks?: readonly {
      start: DxfPoint;
      end: DxfPoint;
  }[];
  index: number;
  doglegLength: number;
  lines: readonly DxfMLeaderLine[];
  attachmentDirection?: number;
}
```

### DxfMLeaderLine

```text
interface DxfMLeaderLine {
  vertices: readonly DxfPoint[];
  breaks?: readonly {
      index: number;
      segments: readonly {
          start: DxfPoint;
          end: DxfPoint;
      }[];
  }[];
  index: number;
  color?: number;
}
```

### DxfMLeaderStyle

```text
interface DxfMLeaderStyle {
  style?: string;
  overrides?: number;
  lineType?: number;
  lineColor?: number;
  lineTypeHandle?: string;
  lineWeight?: number;
  landing?: boolean;
  dogleg?: boolean;
  doglegLength?: number;
  arrowHandle?: string;
  arrowSize?: number;
  contentType?: number;
  textStyle?: string;
  leftAttachment?: number;
  rightAttachment?: number;
  textAngleType?: number;
  textAlignment?: number;
  textColor?: number;
  frame?: boolean;
  blockHandle?: string;
  blockColor?: number;
  blockScale?: DxfPoint;
  blockRotation?: number;
  blockConnection?: number;
  annotationScale?: boolean;
  negativeDirection?: boolean;
  editorAlignment?: number;
  attachmentPoint?: number;
  scale?: number;
  attachmentDirection?: number;
  bottomAttachment?: number;
  topAttachment?: number;
  group295?: boolean;
  arrows?: readonly {
      index: number;
      handle: string;
  }[];
  attributes?: readonly {
      handle: string;
      index: number;
      width: number;
      text: string;
  }[];
}
```

### DxfMLeaderContext

```text
interface DxfMLeaderContext {
  scale?: number;
  base?: DxfPoint;
  textHeight?: number;
  arrowSize?: number;
  landingGap?: number;
  group174?: number;
  group175?: number;
  group176?: number;
  group177?: number;
  origin?: DxfPoint;
  xAxis?: DxfPoint;
  yAxis?: DxfPoint;
  reversedNormal?: boolean;
  bottomAttachment?: number;
  topAttachment?: number;
  text?: DxfMLeaderText;
  block?: DxfMLeaderBlock;
  leaders: readonly DxfMLeaderNode[];
}
```

### DxfMLeaderText

```text
interface DxfMLeaderText {
  text?: string;
  normal?: DxfPoint;
  style?: string;
  location?: DxfPoint;
  direction?: DxfPoint;
  rotation?: number;
  width?: number;
  height?: number;
  spacingFactor?: number;
  spacingStyle?: number;
  color?: number;
  attachment?: number;
  flow?: number;
  backgroundColor?: number;
  backgroundScale?: number;
  backgroundTransparency?: number;
  backgroundColorOn?: boolean;
  backgroundFill?: boolean;
  columnType?: number;
  autoHeight?: boolean;
  columnWidth?: number;
  gutterWidth?: number;
  reversedFlow?: boolean;
  columnHeights?: readonly number[];
  wordBreak?: boolean;
}
```

### DxfMLeaderBlock

```text
interface DxfMLeaderBlock {
  handle?: string;
  normal?: DxfPoint;
  position?: DxfPoint;
  scale?: DxfPoint;
  rotation?: number;
  color?: number;
  matrix?: readonly number[];
}
```

### DxfDimensionStyle

```text
interface DxfDimensionStyle {
  name: string;
  /** Ordered fields following group 2. Include flags (70) to preserve their position. */
  settings?: readonly DxfGroup[];
}
```

### DxfSpline

```text
interface DxfSpline {
    type: 'SPLINE';
    degree: number;
    knots: readonly number[];
    controlPoints: readonly DxfPoint[];
    weights?: readonly number[];
    fitPoints?: readonly DxfPoint[];
    startTangent?: DxfPoint;
    endTangent?: DxfPoint;
    knotTolerance?: number;
    controlTolerance?: number;
    fitTolerance?: number;
    extrusion?: DxfPoint;
    closed?: boolean;
    periodic?: boolean;
    rational?: boolean;
    planar?: boolean;
    linear?: boolean;
    /** Additional flags above the five standard low bits. */
    extraFlags?: number;
}
```

### DxfHelix

```text
interface DxfHelix {
  type: 'HELIX';
  spline: DxfSpline;
  majorVersion: number;
  maintenanceVersion: number;
  axisBase: DxfPoint;
  start: DxfPoint;
  axis: DxfPoint;
  radius: number;
  turns: number;
  turnHeight: number;
  rightHanded: boolean;
  constraint: number;
}
```

### DxfPolyline

```text
interface DxfPolyline {
  type: 'POLYLINE';
  kind?: '2d' | '3d' | 'mesh' | 'polyface';
  vertices: readonly DxfPoint[];
  vertexData?: readonly DxfPolylineVertex[];
  /** Signed one-based vertex indices. Negative hides the following edge. */
  faces?: readonly (readonly number[])[];
  closed?: boolean;
  closedN?: boolean;
  continuous?: boolean;
  curveFit?: boolean;
  splineFit?: boolean;
  /** Legacy dummy XY fields. They do not translate the vertices. */
  headerXY?: readonly [number, number];
  elevation?: number;
  thickness?: number;
  startWidth?: number;
  endWidth?: number;
  m?: number;
  n?: number;
  densityM?: number;
  densityN?: number;
  surface?: number;
  extrusion?: DxfPoint;
}
```

### DxfPolylineVertex

```text
interface DxfPolylineVertex {
  flags?: number;
  startWidth?: number;
  endWidth?: number;
  bulge?: number;
  tangent?: number;
  id?: number;
}
```

### DxfLightweightPolyline

```text
interface DxfLightweightPolyline {
  type: 'LWPOLYLINE';
  vertices: readonly DxfVertex[];
  closed?: boolean;
  continuous?: boolean;
  extraFlags?: number;
  elevation?: number;
  thickness?: number;
  constantWidth?: number;
  extrusion?: DxfPoint;
}
```

### DxfShape

```text
interface DxfShape {
  type: 'SHAPE';
  name: string;
  position: DxfPoint;
  size: number;
  thickness?: number;
  rotation?: number;
  relativeScale?: number;
  oblique?: number;
  extrusion?: DxfPoint;
}
```

### DxfMline

```text
interface DxfMline {
  type: 'MLINE';
  style: string;
  styleHandle?: string;
  scale: number;
  justification: number;
  closed?: boolean;
  suppressStart?: boolean;
  suppressEnd?: boolean;
  start: DxfPoint;
  extrusion?: DxfPoint;
  vertices: readonly DxfMlineVertex[];
  elementCount?: number;
}
```

### DxfMlineVertex

```text
interface DxfMlineVertex {
  position: DxfPoint;
  direction: DxfPoint;
  miter: DxfPoint;
  elements: readonly {
      parameters: readonly number[];
      fill?: readonly number[];
  }[];
}
```

### DxfMlineStyle

```text
interface DxfMlineStyle {
  name: string;
  flags?: number;
  description?: string;
  fillColor?: number;
  startAngle?: number;
  endAngle?: number;
  elements: readonly {
      offset: number;
      color?: number;
      lineType?: string;
  }[];
}
```

### DxfPixelPair

```text
type DxfPixelPair = readonly [number, number];
```

### DxfRaster

```text
interface DxfRaster {
  type: 'IMAGE' | 'WIPEOUT';
  version?: number;
  position: DxfPoint;
  /** WCS displacement per pixel along the lower and left edges. */
  u: DxfPoint;
  v: DxfPoint;
  size: DxfPixelPair;
  definitionKey?: string | readonly string[];
  definitionHandle?: string;
  reactorHandle?: string;
  flags?: number;
  clipping?: boolean;
  brightness?: number;
  contrast?: number;
  fade?: number;
  clipInside?: boolean;
  boundaryType?: 1 | 2;
  boundary?: readonly DxfPixelPair[];
  subclass?: 'AcDbRasterImage' | 'AcDbWipeout';
}
```

### DxfUnderlay

```text
interface DxfUnderlay {
  type: 'PDFUNDERLAY' | 'DWFUNDERLAY' | 'DGNUNDERLAY';
  definitionKey?: string | readonly string[];
  definitionHandle?: string;
  position: DxfPoint;
  scale?: DxfPoint;
  rotation?: number;
  extrusion?: DxfPoint;
  flags?: number;
  contrast?: number;
  fade?: number;
  boundary?: readonly DxfPixelPair[];
}
```

### DxfImageDefinition

```text
interface DxfImageDefinition {
  type: 'IMAGEDEF';
  file: string;
  version?: number;
  size: DxfPixelPair;
  pixelSize: DxfPixelPair;
  loaded: boolean;
  units: number;
}
```

### DxfUnderlayDefinition

```text
interface DxfUnderlayDefinition {
  type: 'PDFDEFINITION' | 'DWFDEFINITION' | 'DGNDEFINITION';
  file: string;
  name: string;
}
```

### DxfImageReactor

```text
interface DxfImageReactor {
  version: number;
  imageHandle: string;
}
```

### DxfRasterVariables

```text
interface DxfRasterVariables {
  version?: number;
  frame: boolean;
  highQuality: boolean;
  units: number;
}
```

### DxfWipeoutVariables

```text
interface DxfWipeoutVariables {
  version?: number;
  frame: boolean;
  subclass?: 'AcDbWipeoutVariables' | 'AcDbRasterVariables';
}
```

### DxfNamedDefinition

```text
interface DxfNamedDefinition {
  key: string | readonly string[];
  definition: DxfImageDefinition | DxfUnderlayDefinition | DxfCoordinationDefinition;
}
```

### DxfAttachmentOptions

```text
interface DxfAttachmentOptions {
  definitions?: readonly DxfNamedDefinition[];
  rasterVariables?: DxfRasterVariables;
  wipeoutVariables?: DxfWipeoutVariables;
}
```

### DxfAttachmentIndex

```text
interface DxfAttachmentIndex extends DxfAttachmentOptions {
  definitions: (DxfNamedDefinition & {
      handle: string;
  })[];
  references: {
      handle: string;
      section: 'BLOCKS' | 'ENTITIES';
      reference: DxfRaster | DxfUnderlay | DxfCoordinationModel;
  }[];
  issues: {
      handle: string;
      reason: string;
      target?: string;
  }[];
}
```

### DxfViewAxes

```text
interface DxfViewAxes {
  origin?: DxfPoint;
  xAxis?: DxfPoint;
  yAxis?: DxfPoint;
  ucsHandle?: string;
  baseHandle?: string;
  orthographic?: number;
  elevation?: number;
}
```

### DxfViewLighting

```text
interface DxfViewLighting {
  background?: string;
  shadePlotHandle?: string;
  visualStyle?: string;
  defaultLighting?: boolean;
  lightingType?: number;
  brightness?: number;
  contrast?: number;
  ambientIndex?: number;
  ambientColor?: number;
  ambientName?: string;
  sun?: string;
}
```

### DxfViewCamera

```text
interface DxfViewCamera {
  viewCenter?: DxfXY;
  direction?: DxfPoint;
  target?: DxfPoint;
  lens?: number;
  frontClip?: number;
  backClip?: number;
  viewHeight?: number;
  twist?: number;
  renderMode?: number;
  axes?: DxfViewAxes;
}
```

### DxfViewWindow

```text
interface DxfViewWindow extends DxfViewCamera {
  snapBase?: DxfXY;
  snapSpacing?: DxfXY;
  gridSpacing?: DxfXY;
  snapAngle?: number;
  circleZoom?: number;
  frozenLayers?: readonly string[];
  plotStyle?: string;
  perViewportUcs?: number;
  ucsIcon?: number;
  shadePlot?: number;
  majorGrid?: number;
  lighting?: DxfViewLighting;
}
```

### DxfMView

```text
interface DxfMView {
  target: DxfPoint;
  direction: DxfPoint;
  twistRadians: number;
  viewHeight: number;
  viewCenter: DxfXY;
  lens: number;
  frontClip: number;
  backClip: number;
  mode: number;
  circleZoom: number;
  fastZoom: number;
  ucsIcon: number;
  snap: number;
  grid: number;
  snapStyle: number;
  isoPair: number;
  snapRadians: number;
  snapBase: DxfXY;
  snapSpacing: DxfXY;
  gridSpacing: DxfXY;
  hidePlot: number;
  frozenLayerNames: readonly string[];
}
```

### DxfViewport

```text
interface DxfViewport extends DxfViewWindow {
  type: 'VIEWPORT';
  center: DxfPoint;
  width: number;
  height: number;
  status: number;
  id: number;
  flags?: number;
  clipHandle?: string;
  earlyStatus?: number;
  overrides?: readonly {
      code: 335 | 343 | 344 | 91;
      value: string | number;
  }[];
  legacy?: DxfMView;
}
```

### DxfViewportTable

```text
interface DxfViewportTable extends DxfViewWindow {
  type: 'VPORT';
  name: string;
  flags?: number;
  lowerLeft: DxfXY;
  upperRight: DxfXY;
  viewHeight: number;
  heightCode?: 40 | 45;
  aspect?: number;
  mode?: number;
  fastZoom?: number;
  snap?: number;
  grid?: number;
  snapStyle?: number;
  isoPair?: number;
  gridFlags?: number;
  hardFrozenLayers?: readonly number[];
  xdata?: readonly DxfExtendedData[];
}
```

### DxfNamedView

```text
interface DxfNamedView extends DxfViewCamera {
  type: 'VIEW';
  name: string;
  flags?: number;
  viewCenter: DxfXY;
  viewHeight: number;
  viewWidth: number;
  mode?: number;
  hasUcs?: number;
  plottable?: number;
  background?: string;
  liveSection?: string;
  visualStyle?: string;
  sun?: string;
  xdata?: readonly DxfExtendedData[];
}
```

### DxfUcs

```text
interface DxfUcs {
  type: 'UCS';
  name: string;
  flags?: number;
  origin: DxfPoint;
  xAxis: DxfPoint;
  yAxis: DxfPoint;
  orthographic?: number;
  elevation?: number;
  baseHandle?: string;
  origins?: readonly {
      type: number;
      origin: DxfPoint;
  }[];
  xdata?: readonly DxfExtendedData[];
}
```

### DxfViewTableEntry

```text
type DxfViewTableEntry = DxfViewportTable | DxfNamedView | DxfUcs;
```

### DxfViewportLinks

```text
interface DxfViewportLinks {
  frozenLayers: DxfRecord[];
  clip?: DxfRecord;
  missing: string[];
}
```

### DxfViewportPlacement

```text
interface DxfViewportPlacement {
  record: DxfRecord;
  viewport: DxfViewport;
  block?: string;
  layout?: string;
  paperSpace: boolean;
}
```

### DxfPlotSettings

```text
interface DxfPlotSettings {
  name?: string;
  device?: string;
  media?: string;
  view?: string;
  /** Left, bottom, right and top in millimeters. */
  margins?: readonly [number, number, number, number];
  paperSize?: DxfXY;
  offset?: DxfXY;
  window?: readonly [DxfXY, DxfXY];
  /** Paper units and drawing units. */
  scale?: DxfXY;
  flags?: number;
  units?: number;
  rotation?: number;
  area?: number;
  styleSheet?: string;
  standardScale?: number;
  shadeMode?: number;
  shadeResolution?: number;
  shadeDpi?: number;
  scaleFactor?: number;
  scaleBeforeShade?: boolean;
  imageOrigin?: DxfXY;
  shadeHandle?: string;
}
```

### DxfLayout

```text
interface DxfLayout {
  name: string;
  plot?: DxfPlotSettings;
  flags?: number;
  tabOrder?: number;
  limits?: readonly [DxfXY, DxfXY];
  base?: DxfPoint;
  extents?: readonly [DxfPoint, DxfPoint];
  elevation?: number;
  ucsOrigin?: DxfPoint;
  ucsX?: DxfPoint;
  ucsY?: DxfPoint;
  orthographic?: number;
  blockHandle?: string;
  viewportHandle?: string;
  ucsHandle?: string;
  baseUcsHandle?: string;
  shadeHandle?: string;
}
```

### DxfLayoutSpec

```text
interface DxfLayoutSpec extends DxfLayout {
  /** Zero-based VPORT index for model space, VIEWPORT index for paper. */
  activeViewportIndex?: number;
  plotOverride?: DxfPlotSettings;
}
```

### DxfPaperLayout

```text
interface DxfPaperLayout extends DxfLayoutSpec {
  active?: boolean;
  entities?: readonly DxfEntity[];
}
```

### DxfLayoutOptions

```text
interface DxfLayoutOptions {
  modelLayout?: DxfLayoutSpec;
  paperLayouts?: readonly DxfPaperLayout[];
  pageSetups?: readonly DxfPlotSettings[];
}
```

### DxfLayoutEntry

```text
interface DxfLayoutEntry {
  record: DxfRecord;
  layout: DxfLayout;
  block?: DxfRecord;
  activeViewport?: DxfRecord;
  plotOverride?: DxfRecord;
  entities: DxfRecord[];
  issues: string[];
}
```

### DxfCellValue

```text
interface DxfCellValue {
  flags: number;
  dataType: number;
  unitType: number;
  format: string;
  display: string;
  /** Non-string value fields before the unit code, in file order. */
  payload?: readonly DxfGroup[];
}
```

### DxfTableCell

```text
interface DxfTableCell {
  kind: 'text' | 'block';
  text?: string;
  fieldHandle?: string;
  blockHandle?: string;
  blockName?: string;
  blockScale?: number;
  attributes?: readonly {
      handle: string;
      text: string;
  }[];
  flags?: number;
  merged?: boolean;
  autoFit?: boolean;
  colSpan?: number;
  rowSpan?: number;
  overrideFlags?: number;
  virtualEdges?: number;
  rotation?: number;
  textStyle?: string;
  height?: number;
  alignment?: number;
  color?: number;
  fillColor?: number;
  fill?: boolean;
  borders?: {
      top?: DxfTableBorder;
      right?: DxfTableBorder;
      bottom?: DxfTableBorder;
      left?: DxfTableBorder;
  };
  extendedFlags?: number;
  value?: DxfCellValue;
}
```

### DxfTable

```text
interface DxfTable {
  type: 'ACAD_TABLE';
  position: DxfPoint;
  direction?: DxfPoint;
  blockName?: string;
  blockHandle?: string;
  style?: string;
  styleHandle?: string;
  version?: number;
  flags?: number;
  overrides?: number;
  borderColors?: number;
  borderWeights?: number;
  borderVisibility?: number;
  rowHeights: readonly number[];
  columnWidths: readonly number[];
  /** Row-major, including covered cells of merged ranges. */
  cells: readonly DxfTableCell[];
  /** Table-wide settings after the last cell. */
  overrideFields?: readonly DxfGroup[];
}
```

### DxfDataColumn

```text
type DxfDataColumn = {
  type: number;
  name: string;
} & ({
  code: 71;
  values: readonly boolean[];
} | {
  code: 93 | 40;
  values: readonly number[];
} | {
  code: 3 | 331 | 360 | 350 | 340 | 330;
  values: readonly string[];
} | {
  code: 10 | 11;
  values: readonly DxfPoint[];
} | {
  code: undefined;
  values: readonly [];
});
```

### DxfDataTable

```text
interface DxfDataTable {
  recordType?: 'DATATABLE' | 'ACDBDATATABLE';
  version: number;
  name: string;
  columns: readonly DxfDataColumn[];
}
```

### DxfTableBorder

```text
interface DxfTableBorder {
  weight?: number;
  visible?: boolean;
  color?: number;
}
```

### DxfTableRowStyle

```text
interface DxfTableRowStyle {
  textStyle?: string;
  height: number;
  alignment: number;
  color?: number;
  fillColor?: number;
  fill?: boolean;
  dataType?: number;
  unitType?: number;
  format?: string;
  /** Top, horizontal inside, bottom, left, vertical inside, right. */
  borders?: readonly DxfTableBorder[];
}
```

### DxfTableStyle

```text
interface DxfTableStyle {
  version?: number;
  description: string;
  flow: number;
  flags: number;
  horizontalMargin: number;
  verticalMargin: number;
  suppressTitle: boolean;
  suppressHeader: boolean;
  data: DxfTableRowStyle;
  title: DxfTableRowStyle;
  header: DxfTableRowStyle;
}
```

### DxfTabularOptions

```text
interface DxfTabularOptions {
  tableStyles?: readonly {
      name: string;
      style: DxfTableStyle;
  }[];
  dataTables?: readonly {
      key: string;
      table: DxfDataTable;
  }[];
}
```

### DxfFieldValue

```text
type DxfFieldValue = {
  dataType: number;
  extended?: {
      flags: number;
      unitType: number;
      format: string;
      display: string;
  };
} & ({
  code: undefined;
} | {
  code: 91 | 140;
  value: number;
} | {
  code: 1 | 330;
  value: string;
} | {
  code: 10 | 11;
  value: readonly [number, number] | readonly [number, number, number];
} | {
  code: 92;
  value: Uint8Array;
});
```

### DxfField

```text
interface DxfField {
  evaluator: string;
  expression: string;
  children: readonly string[];
  objects: readonly string[];
  format?: string;
  evaluationOptions: number;
  filingOptions: number;
  state: number;
  status: number;
  errorCode: number;
  errorMessage: string;
  data: readonly {
      key: string;
      value: DxfFieldValue;
  }[];
  cache?: DxfFieldValue;
  formatted?: string;
}
```

### DxfFieldList

```text
interface DxfFieldList {
  declaredCount: number;
  handles: readonly string[];
}
```

### DxfFieldBinding

```text
interface DxfFieldBinding {
  owner: DxfRecord;
  key: string;
  handle: string;
}
```

### DxfFieldTree

```text
type DxfFieldTree = Omit<DxfField, 'children'> & {
  children: readonly DxfFieldTree[];
};
```

### DxfFieldIndex

```text
interface DxfFieldIndex {
  fields: Map<string, DxfField>;
  lists: Map<string, DxfFieldList>;
  bindings: DxfFieldBinding[];
  issues: {
      kind: 'count' | 'missing' | 'duplicate' | 'unlisted' | 'owner' | 'cycle' | 'object' | 'registry';
      handle: string;
      target?: string;
  }[];
}
```

### DxfFieldResult

```text
interface DxfFieldResult {
  cache: DxfFieldValue;
  formatted: string;
  status: number;
  errorCode: number;
  errorMessage: string;
}
```

### DxfObjectLinks

```text
interface DxfObjectLinks {
  owner?: string;
  extension?: string;
  reactors: string[];
}
```

### DxfDictionaryEntry

```text
interface DxfDictionaryEntry {
  name: string;
  handle: string;
  /** Group 350 or 360. Independent of the dictionary's own hard-owner flag. */
  hard: boolean;
}
```

### DxfDictionaryData

```text
type DxfDictionaryData = {
  hardOwner?: boolean;
  cloning?: number;
  entries: readonly DxfDictionaryEntry[];
} & ({
  type: 'DICTIONARY';
} | {
  type: 'ACDBDICTIONARYWDFLT';
  defaultHandle: string;
});
```

### DxfXRecord

```text
interface DxfXRecord {
  type: 'XRECORD';
  cloning?: number;
  groups: readonly DxfGroup[];
}
```

### DxfEntityGroup

```text
interface DxfEntityGroup {
  type: 'GROUP';
  description: string;
  unnamed: boolean;
  selectable: boolean;
  members: readonly string[];
}
```

### DxfSortTable

```text
interface DxfSortTable {
  type: 'SORTENTSTABLE';
  block: string;
  entries: readonly {
      entity: string;
      sort: string;
  }[];
}
```

### DxfNamedData

```text
type DxfNamedData = DxfDictionaryData | DxfXRecord | DxfEntityGroup | DxfSortTable | {
  type: 'DICTIONARYVAR';
  schema: number;
  value: string;
} | {
  type: 'ACDBPLACEHOLDER';
  version?: number;
} | {
  type: 'OBJECT_PTR';
};
```

### DxfNamedObject

```text
interface DxfNamedObject {
  handle: string;
  owner?: string;
  reactors?: readonly string[];
  extension?: string;
  data: DxfNamedData;
  xdata?: readonly DxfExtendedData[];
}
```

### DxfDictionaryIndex

```text
interface DxfDictionaryIndex {
  root?: string;
  records: Map<string, DxfRecord>;
  directories: Map<string, DxfDictionaryData>;
  issues: {
      kind: 'missing' | 'owner' | 'multiple' | 'cycle' | 'default' | 'root';
      dictionary: string;
      target?: string;
  }[];
}
```

### DxfDisplayLinks

```text
interface DxfDisplayLinks {
  groups: Map<string, DxfEntityGroup>;
  orders: Map<string, DxfSortTable>;
  issues: {
      kind: 'member' | 'reactor' | 'block' | 'sort' | 'null' | 'duplicate';
      handle: string;
      target: string;
  }[];
}
```

### DxfTableContent

```text
interface DxfTableContent {
  name: string;
  description: string;
  columns: readonly (DxfTableProperties & {
      name: string;
      width: number;
  })[];
  rows: readonly (DxfTableProperties & {
      cells: readonly DxfLinkedCell[];
      height: number;
  })[];
  fields: readonly string[];
  format?: DxfTableFormat;
  merges: readonly {
      top: number;
      left: number;
      bottom: number;
      right: number;
  }[];
  styleHandle: string;
}
```

### DxfLinkedCell

```text
interface DxfLinkedCell extends DxfTableProperties {
  state?: number;
  tooltip?: string;
  link?: {
      handle: string;
      rows: number;
      columns: number;
      flags: number;
  };
  items: readonly DxfTableItem[];
}
```

### DxfTableProperties

```text
interface DxfTableProperties {
  custom?: number;
  properties?: readonly {
      key: string;
      value: DxfFieldValue;
  }[];
  format?: DxfTableFormat;
  styleId?: number;
}
```

### DxfTableItem

```text
type DxfTableItem = {
  attributes?: readonly {
      definition: string;
      text: string;
      index: number;
  }[];
  format?: DxfContentFormat;
} & ({
  kind: 'value';
  value: DxfFieldValue;
} | {
  kind: 'field' | 'block';
  handle: string;
} | {
  kind: 'unknown';
});
```

### DxfCellGeometry

```text
interface DxfCellGeometry {
  flags: number;
  width: number;
  height: number;
  handle: string;
  items: readonly {
      topLeft: DxfPoint;
      anchor: DxfPoint;
      contentWidth: number;
      contentHeight: number;
      width: number;
      height: number;
      flags: number;
  }[];
}
```

### DxfTableGeometryData

```text
interface DxfTableGeometryData {
  rows: number;
  columns: number;
  cells: readonly DxfCellGeometry[];
}
```

### DxfContentFormat

```text
interface DxfContentFormat {
  overrides: number;
  flags: number;
  dataType: number;
  unitType: number;
  format: string;
  rotation: number;
  scale: number;
  alignment: number;
  color: number;
  textStyle: string;
  height: number;
}
```

### DxfGridFormat

```text
interface DxfGridFormat {
  edges: number;
  overrides: number;
  lineStyle: number;
  color: number;
  weight: number;
  lineType: string;
  visibility: number;
  spacing: number;
}
```

### DxfTableFormat

```text
interface DxfTableFormat {
  overrides: number;
  mergeFlags: number;
  background: number;
  layout: number;
  content: DxfContentFormat;
  /** Six measurements in file order. */
  margins?: readonly [number, number, number, number, number, number];
  grid: readonly DxfGridFormat[];
}
```

### DxfTableTextEdit

```text
interface DxfTableTextEdit {
  row: number;
  column: number;
  text: string;
  /** Measured width and height in drawing units for the optional geometry cache. */
  size?: readonly [number, number];
}
```

### DxfTableLinks

```text
interface DxfTableLinks {
  carrier?: DxfRecord;
  content?: DxfRecord;
  geometry?: DxfRecord;
  legacy?: DxfRecord;
}
```

### DxfProxyGraphics

```text
interface DxfProxyGraphics {
  sizeCode: 92 | 160;
  commands: readonly {
      type: number;
      data: Uint8Array;
  }[];
}
```

### DxfPrimitive

```text
type DxfPrimitive = {
  extrusion?: DxfPoint;
} & ({
  type: 'POINT';
  point: DxfPoint;
  thickness?: number;
  ucsAngle?: number;
} | {
  type: 'LINE';
  start: DxfPoint;
  end: DxfPoint;
  thickness?: number;
} | {
  type: 'RAY' | 'XLINE';
  origin: DxfPoint;
  direction: DxfPoint;
} | {
  type: 'CIRCLE';
  center: DxfPoint;
  radius: number;
  thickness?: number;
} | {
  type: 'ARC';
  center: DxfPoint;
  radius: number;
  startAngle: number;
  endAngle: number;
  thickness?: number;
} | {
  type: 'ELLIPSE';
  center: DxfPoint;
  majorAxis: DxfPoint;
  ratio: number;
  startParameter?: number;
  endParameter?: number;
} | {
  type: '3DFACE';
  corners: readonly [DxfPoint, DxfPoint, DxfPoint, DxfPoint?];
  invisibleEdges?: number;
} | {
  type: 'SOLID' | 'TRACE';
  corners: readonly [DxfPoint, DxfPoint, DxfPoint, DxfPoint?];
  thickness?: number;
});
```

### DxfPrimitiveEdit

```text
interface DxfPrimitiveEdit {
  record: DxfRecord;
  primitive: DxfPrimitive;
}
```

### DxfPrimitiveIssue

```text
type DxfPrimitiveIssue = 'coincident-endpoints' | 'invalid-radius' | 'zero-normal' | 'zero-direction' | 'non-unit-direction' | 'zero-axis' | 'axis-out-of-plane' | 'invalid-ratio' | 'reversed-axes' | 'invalid-edge-mask';
```

### DxfFaceEdge

```text
interface DxfFaceEdge {
  start: DxfPoint3;
  end: DxfPoint3;
  visible: boolean;
}
```

### DxfFacePrimitive

```text
type DxfFacePrimitive = Extract<DxfPrimitive, {
  corners: unknown;
}>;
```

### DxfPoint3

```text
type DxfPoint3 = [number, number, number];
```

### DxfPrimitiveBounds

```text
interface DxfPrimitiveBounds {
  min: DxfPoint3;
  max: DxfPoint3;
}
```

### DxfTextProperties

```text
interface DxfTextProperties extends DxfTextAlignment {
  text: string;
  position: DxfPoint;
  height: number;
  rotation?: number;
  widthFactor?: number;
  oblique?: number;
  style?: string;
  thickness?: number;
  vertical?: number;
  extrusion?: DxfPoint;
}
```

### DxfTextAlignment

```text
interface DxfTextAlignment {
  generation?: number;
  horizontal?: number;
  alignment?: DxfPoint;
}
```

### DxfAttributeExtension

```text
interface DxfAttributeExtension {
  cloning: number;
  multiline: number;
  locked: boolean;
  secondary: readonly string[];
  alignment: DxfPoint;
  scale: number;
  tag: string;
}
```

### DxfTextEntity

```text
type DxfTextEntity = ({
  type: 'TEXT';
} & DxfTextProperties) | DxfMText | ({
  type: 'ATTDEF';
  prompt: string;
} & DxfAttribute) | ({
  type: 'ATTRIB';
} & DxfAttribute);
```

### DxfMText

```text
interface DxfMText {
  type: 'MTEXT';
  text: string;
  chunks?: readonly string[];
  position: DxfPoint;
  height: number;
  width?: number;
  definedHeight?: number;
  attachment?: number;
  flow?: number;
  style?: string;
  extrusion?: DxfPoint;
  direction?: DxfPoint;
  rotation?: number;
  rotationLast?: boolean;
  actualWidth?: number;
  actualHeight?: number;
  lineSpacing?: number;
  spacingFactor?: number;
  background?: DxfMTextBackground;
  columns?: DxfMTextColumns;
  embedded?: DxfEmbeddedColumns;
}
```

### DxfMTextColumns

```text
interface DxfMTextColumns {
  kind: number;
  count: number;
  width: number;
  gutter: number;
  reversed: boolean;
  autoHeight: boolean;
  heights?: readonly number[];
}
```

### DxfEmbeddedColumns

```text
interface DxfEmbeddedColumns extends DxfMTextColumns {
  flags: number;
  direction: DxfPoint;
  position: DxfPoint;
  referenceWidth: number;
  definedHeight: number;
  totalWidth: number;
  totalHeight: number;
}
```

### DxfMTextBackground

```text
interface DxfMTextBackground {
  flags: number;
  index?: number;
  colors?: readonly {
      code: number;
      value: number | string;
  }[];
  scale?: number;
  transparency?: number;
}
```

### DxfMTextXData

```text
interface DxfMTextXData {
  columns?: DxfMTextColumns;
  links?: readonly string[];
  definedHeight?: number;
  spacing?: {
      style: number;
      factor: number;
      flags: number;
  };
  borders?: {
      flags: number;
      scale: number;
      handles: readonly string[];
  };
}
```

### DxfTextStyle

```text
interface DxfTextStyle {
  name: string;
  flags: number;
  fixedHeight: number;
  widthFactor: number;
  oblique: number;
  generation: number;
  lastHeight: number;
  font: string;
  bigFont?: string;
  typeface?: {
      family: string;
      flags: number;
  };
}
```

### DxfTextEdit

```text
interface DxfTextEdit {
  record: DxfRecord;
  entity: DxfTextEntity;
}
```

### DxfAttributeBinding

```text
interface DxfAttributeBinding {
  tag: string;
  definition?: DxfRecord;
  attribute?: DxfRecord;
  status: 'assigned' | 'constant' | 'missing' | 'unmatched';
}
```

### DxfAppId

```text
interface DxfAppId {
  name: string;
  flags?: number;
}
```

### DxfLineType

```text
interface DxfLineType {
  name: string;
  flags?: number;
  description?: string;
  alignment?: number;
  length?: number;
  elements: readonly DxfLineElement[];
}
```

### DxfLineElement

```text
interface DxfLineElement {
  length: number;
  flags?: number;
  shape?: number;
  styleHandle?: string;
  /** Text style name or shape file in the destination drawing. */
  style?: string;
  scale?: number;
  rotation?: number;
  offsetX?: number;
  offsetY?: number;
  text?: string;
}
```

### DxfBlockRecord

```text
interface DxfBlockRecord extends DxfBlockProperties {
  name: string;
  layout?: string;
  references?: readonly string[];
}
```

### DxfBlockProperties

```text
interface DxfBlockProperties {
  units?: number;
  explodable?: boolean;
  uniformScale?: boolean;
  preview?: Uint8Array;
  xdata?: readonly DxfExtendedData[];
}
```

### DxfBoundaryStyle

```text
interface DxfBoundaryStyle {
  layer?: string;
  lineType?: string;
  lineTypeScale?: number;
  color?: number;
  paper?: boolean;
}
```

### DxfBlockBoundary

```text
interface DxfBlockBoundary extends DxfBoundaryStyle {
  type: 'BLOCK' | 'ENDBLK' | 'SEQEND';
  handle?: string;
  owner?: string;
  name?: string;
  alternateName?: string;
  flags?: number;
  base?: DxfPoint;
  path?: string;
  description?: string;
  xdata?: readonly DxfExtendedData[];
}
```

### DxfBlockReference

```text
interface DxfBlockReference {
  handle: string;
  record?: DxfRecord;
  status: 'null' | 'missing' | 'matched' | 'other' | 'mismatch';
}
```

### DxfSymbolChanges

```text
interface DxfSymbolChanges {
  applications?: readonly DxfAppId[];
  layers?: readonly DxfLayer[];
  textStyles?: readonly DxfTextStyle[];
  lineTypes?: readonly DxfLineType[];
}
```

### DxfBlockUpdate

```text
interface DxfBlockUpdate {
  preview?: Uint8Array | null;
  units?: number;
  explodable?: boolean;
  uniformScale?: boolean;
}
```

### DxfSnapTarget

```text
interface DxfSnapTarget {
  path: readonly string[];
  subentity: number;
  marker: number;
  external?: string;
}
```

### DxfSnapPoint

```text
interface DxfSnapPoint {
  slot: 0 | 1 | 2 | 3;
  snap: number;
  target: DxfSnapTarget;
  parameter: number;
  point: DxfPoint;
  intersection?: DxfSnapTarget;
  hasLastPoint: boolean;
}
```

### DxfDimensionAssociation

```text
interface DxfDimensionAssociation {
  dimension: string;
  transSpace: boolean;
  rotatedType: number;
  points: readonly DxfSnapPoint[];
}
```

### DxfResolvedDimensionPoint

```text
interface DxfResolvedDimensionPoint {
  slot: number;
  position: DxfPoint3;
  definition: DxfPoint;
  distance: number;
}
```

### DxfResolvedDimension

```text
interface DxfResolvedDimension {
  dimension: DxfRecord;
  points: DxfResolvedDimensionPoint[];
  updated: DxfDimension;
  geometricMeasurement: number;
  measurement: number;
}
```

### DxfLeaderStyleDefinition

```text
interface DxfLeaderStyleDefinition {
  version?: number;
  contentType: number;
  drawOrder: number;
  leaderOrder: number;
  maxPoints: number;
  firstAngle: number;
  secondAngle: number;
  lineType: number;
  lineColor: number;
  lineTypeHandle?: string;
  lineWeight: number;
  landing: boolean;
  landingGap: number;
  dogleg: boolean;
  doglegLength: number;
  description: string;
  arrowHandle?: string;
  arrowSize: number;
  defaultText: string;
  textStyle: string;
  leftAttachment: number;
  rightAttachment: number;
  textAngleType: number;
  textAlignment: number;
  textColor: number;
  textHeight: number;
  frame: boolean;
  alignLeft: boolean;
  alignmentSpace: number;
  blockHandle?: string;
  blockColor: number;
  blockScale: readonly [number, number, number];
  enableBlockScale?: boolean;
  blockRotation: number;
  enableBlockRotation: boolean;
  blockConnection: number;
  scale: number;
  overwrite: boolean;
  annotative: boolean;
  breakGap: number;
  attachmentDirection?: number;
  bottomAttachment?: number;
  topAttachment?: number;
  group298?: boolean;
  /** Preserve the second occurrence in nonstandard files without assigning it a new meaning. */
  repeated272?: number;
  rightAfterAlignment?: boolean;
  rotationFlagFirst?: boolean;
  xdata?: readonly DxfExtendedData[];
}
```

### DxfLeaderOverride

```text
type DxfLeaderOverride = 'lineType' | 'lineColor' | 'lineTypeHandle' | 'lineWeight' | 'landing' | 'landingGap' | 'dogleg' | 'doglegLength' | 'arrowHandle' | 'arrowSize' | 'contentType' | 'textStyle' | 'leftAttachment' | 'textAngleType' | 'textAlignment' | 'textColor' | 'textHeight' | 'frame' | 'defaultText' | 'blockHandle' | 'blockColor' | 'blockScale' | 'blockRotation' | 'blockConnection' | 'scale' | 'rightAttachment' | 'switchAlignment' | 'attachmentDirection' | 'topAttachment' | 'bottomAttachment' | 'extendToText';
```

### DxfLight

```text
interface DxfLight {
  type: 'LIGHT';
  version: number;
  name: string;
  kind: 1 | 2 | 3;
  enabled: boolean;
  legacyColor?: number;
  colorIndex?: number;
  lightColor?: number;
  colorName?: string;
  plotGlyph: boolean;
  intensity: number;
  position: DxfPoint;
  target: DxfPoint;
  attenuation: 0 | 1 | 2;
  useLimits: boolean;
  startLimit: number;
  endLimit: number;
  hotspot: number;
  falloff: number;
  shadows: boolean;
  shadowType: 0 | 1 | 2;
  mapSize: number;
  softness: number;
  xdata?: readonly DxfExtendedData[];
}
```

### DxfLightList

```text
interface DxfLightList {
  version: number;
  lights: readonly {
      handle: string;
      name: string;
  }[];
  xdata?: readonly DxfExtendedData[];
}
```

### DxfSun

```text
interface DxfSun {
  version: number;
  enabled: boolean;
  colorIndex: number;
  lightColor?: number;
  colorName?: string;
  intensity: number;
  shadows: boolean;
  julianDay: number;
  /** Group 92 in the source time unit. */
  time: number;
  daylightSaving: boolean;
  shadowType: 0 | 1 | 2;
  mapSize: number;
  softness: number;
  xdata?: readonly DxfExtendedData[];
}
```

### DxfSunStudy

```text
interface DxfSunStudy {
  version: number;
  name: string;
  description: string;
  outputType: number;
  sheetSet?: {
      name: string;
      useSubset: boolean;
      subset: string;
  };
  selectDates: boolean;
  dates: readonly {
      julianDay: number;
      seconds: number;
  }[];
  selectRange: boolean;
  range?: {
      start: number;
      end: number;
      interval: number;
  };
  hours: readonly boolean[];
  pageSetup: string;
  view: string;
  visualStyle: string;
  shadePlot: number;
  viewportsPerPage: number;
  rows: number;
  columns: number;
  spacing: number;
  lockViewports: boolean;
  labelViewports: boolean;
  textStyle: string;
  xdata?: readonly DxfExtendedData[];
}
```

### DxfVisualStyle

```text
interface DxfVisualStyle {
  description: string;
  styleType: number;
  format: 'classic' | 'tagged' | 'indexed';
  internal?: boolean;
  traits: DxfVisualTraits;
  /** 0 inherits, 1 sets, 2 clears bits, 3 adds bits. */
  operations?: Partial<Record<keyof DxfVisualTraits, 0 | 1 | 2 | 3>>;
  /** Separate color immediately preceding the monochrome color in older files. */
  baseColor?: DxfAppearanceColor;
  edgeApplication?: number;
  group45?: number;
  xdata?: readonly DxfExtendedData[];
}
```

### DxfVisualTraits

```text
interface DxfVisualTraits {
  lightingModel?: number;
  lightingQuality?: number;
  faceColorMode?: number;
  faceFlags?: number;
  faceOpacity?: number;
  specularLevel?: number;
  monochrome?: DxfAppearanceColor;
  edgeModel?: number;
  edges?: number;
  intersectionColor?: DxfAppearanceColor;
  obscuredColor?: DxfAppearanceColor;
  obscuredPattern?: number;
  intersectionPattern?: number;
  creaseAngle?: number;
  edgeFlags?: number;
  edgeColor?: DxfAppearanceColor;
  edgeOpacity?: number;
  edgeWidth?: number;
  overhang?: number;
  jitter?: number;
  silhouetteColor?: DxfAppearanceColor;
  silhouetteWidth?: number;
  haloGap?: number;
  isolines?: number;
  preciseHiddenLines?: boolean;
  displayFlags?: number;
  brightness?: number;
  shadowType?: number;
  useDrawOrder?: boolean;
  viewportTransparency?: boolean;
  lightingEnabled?: boolean;
  posterize?: boolean;
  monochromeEffect?: boolean;
  blur?: boolean;
  pencil?: boolean;
  bloom?: boolean;
  pastel?: boolean;
  blurAmount?: number;
  pencilAngle?: number;
  pencilScale?: number;
  pencilPattern?: number;
  pencilColor?: DxfAppearanceColor;
  bloomThreshold?: number;
  bloomRadius?: number;
  tintColor?: DxfAppearanceColor;
  adjustFaces?: boolean;
  postContrast?: number;
  postBrightness?: number;
  postPower?: number;
  tint?: boolean;
  bloomIntensity?: number;
  color?: DxfAppearanceColor;
  transparency?: number;
  edgeWiggle?: number;
  edgeTexturePath?: string;
  depthOfField?: boolean;
  focusDistance?: number;
  focusWidth?: number;
}
```

### DxfAppearanceColor

```text
interface DxfAppearanceColor {
  index: number;
  rgb?: number;
  name?: string;
}
```

### DxfMaterial

```text
interface DxfMaterial {
  name: string;
  description?: string;
  ambient?: DxfMaterialColor;
  diffuse?: DxfMaterialColor;
  diffuseMap?: DxfMaterialMap;
  gloss?: number;
  specular?: DxfMaterialColor;
  specularMethodCode?: 73 | 76;
  specularMap?: DxfMaterialMap;
  reflectionMap?: DxfMaterialMap;
  opacity?: number;
  opacityMap?: DxfMaterialMap;
  bumpMap?: DxfMaterialMap;
  refractionIndex?: number;
  refractionMap?: DxfMaterialMap;
  colorBleedScale?: number;
  indirectDumpScale?: number;
  reflectanceScale?: number;
  transmittanceScale?: number;
  twoSided?: boolean;
  luminance?: number;
  luminanceMode?: number;
  normalMethod?: number;
  normalStrength?: number;
  normalMap?: DxfMaterialMap;
  anonymous?: boolean;
  globalIllumination?: number;
  finalGather?: number;
  parameters?: readonly DxfMaterialParameter[];
  tableEnd?: boolean;
  procedureColor?: DxfAppearanceColor;
  mapUTile?: number;
  translucence?: number;
  selfIllumination?: number;
  reflectivity?: number;
  illuminationModel?: number;
  channelFlags?: number;
  xdata?: readonly DxfExtendedData[];
}
```

### DxfMaterialColor

```text
interface DxfMaterialColor {
  method?: number;
  factor?: number;
  /** Packed 32-bit color. Signed input retains its sign. */
  value?: number;
}
```

### DxfMaterialMap

```text
interface DxfMaterialMap {
  blend?: number;
  source?: number;
  file?: string;
  projection?: number;
  tiling?: number;
  autoTransform?: number;
  /** Four rows of four numbers, in row-major order. */
  transform?: readonly number[];
}
```

### DxfMaterialParameter

```text
type DxfMaterialParameter = {
  name: string;
} & ({
  kind: 'boolean';
  value: boolean;
} | {
  kind: 'integer' | 'real';
  value: number;
} | {
  kind: 'text';
  value: string;
} | {
  kind: 'color';
  value: DxfAppearanceColor;
});
```

### DxfAppearanceLink

```text
interface DxfAppearanceLink {
  source: DxfRecord;
  scope: 'entity' | 'view' | 'layer' | 'study' | 'header';
  kind: 'MATERIAL' | 'VISUALSTYLE';
  handle: string;
  status: 'ok' | 'missing' | 'wrongType' | 'null';
  target?: DxfRecord;
}
```

### DxfProxyReference

```text
interface DxfProxyReference {
  code: 330 | 340 | 350 | 360;
  handle: string;
}
```

### DxfProxyBits

```text
interface DxfProxyBits {
  bytes: Uint8Array;
  /** Count of meaningful bits, including a partially occupied final byte. */
  bits: number;
  /** Separate byte observed after some byte-aligned group 161 payloads. */
  trailingByte?: number;
}
```

### DxfBinaryProxy

```text
interface DxfBinaryProxy {
  storage: 'binary';
  sizeCodes: 'narrow' | 'wide';
  graphics?: Uint8Array;
  payload: DxfProxyBits;
  auxiliary?: DxfProxyBits;
  references: readonly DxfProxyReference[];
  omitTerminator?: boolean;
  original?: {
      version: number;
      maintenance: number;
      format: 0 | 1;
      position: 'before' | 'after';
      signed?: boolean;
  };
}
```

### DxfEmbeddedProxy

```text
interface DxfEmbeddedProxy {
  storage: 'embedded';
  version: number;
  maintenance: number;
  subclasses: readonly DxfSubclass[];
}
```

### DxfProxy

```text
interface DxfProxy {
  type: 'ACAD_PROXY_ENTITY' | 'ACAD_PROXY_OBJECT';
  classId: number;
  legacyMarker?: boolean;
  data: DxfBinaryProxy | DxfEmbeddedProxy;
  xdata?: readonly DxfExtendedData[];
}
```

### DxfProxyLink

```text
interface DxfProxyLink extends DxfProxyReference {
  kind: 'softPointer' | 'hardPointer' | 'softOwner' | 'hardOwner';
  status: 'ok' | 'null' | 'missing' | 'ownerMismatch';
  target?: DxfRecord;
}
```

### DxfProxyVariable

```text
interface DxfProxyVariable {
  version: number;
  name: string;
  expression: string;
  evaluator: string;
  description: string;
  value: {
      code: 90 | 40;
      value: number;
  } | {
      code: 1;
      value: string;
  };
  flags: readonly [boolean, boolean];
  dependencies: readonly {
      handle: string;
      index: number;
  }[];
}
```

### DxfGraphicCommand

```text
type DxfGraphicCommand = {
  type: 1;
  minimum: DxfPoint;
  maximum: DxfPoint;
} | {
  type: 2;
  center: DxfPoint;
  radius: number;
  normal: DxfPoint;
} | {
  type: 3;
  first: DxfPoint;
  second: DxfPoint;
  third: DxfPoint;
} | {
  type: 4;
  center: DxfPoint;
  radius: number;
  normal: DxfPoint;
  startDirection: DxfPoint;
  sweep: number;
  arcType: number;
} | {
  type: 5;
  first: DxfPoint;
  second: DxfPoint;
  third: DxfPoint;
  arcType: number;
} | {
  type: 6 | 7;
  points: readonly DxfPoint[];
} | ({
  type: 8;
  rows: number;
  columns: number;
} & DxfGraphicSurface) | ({
  type: 9;
  faces: readonly {
      negative: boolean;
      indices: readonly number[];
  }[];
} & DxfGraphicSurface) | ({
  type: 10 | 36;
} & DxfGraphicText) | ({
  type: 11;
} & DxfGraphicText & DxfGraphicTextStyle) | ({
  type: 38;
  bold: boolean;
  italic: boolean;
  charset: number;
  pitchFamily: number;
  typeface: DxfGraphicString;
} & DxfGraphicText & DxfGraphicTextStyle) | {
  type: 12 | 13;
  first: DxfPoint;
  second: DxfPoint;
} | {
  type: 14 | 16 | 18 | 19 | 22 | 23 | 51;
  value: number;
} | {
  type: 20;
  fill: boolean;
} | {
  type: 24 | 25;
  value: number;
} | {
  type: 26;
  mode: number;
  index: number;
} | {
  type: 27;
  extrusion: DxfPoint;
  origin: DxfPoint;
  boundary: readonly (readonly [number, number])[];
  matrix: readonly number[];
  inverse: readonly number[];
  frontEnabled: boolean;
  backEnabled: boolean;
  front: number;
  back: number;
  drawBoundary: boolean;
} | {
  type: 28 | 31 | 37;
} | {
  type: 29;
  matrix: readonly number[];
} | {
  type: 30;
  matrix: readonly number[];
  extension: Uint8Array;
} | {
  type: 32;
  points: readonly DxfPoint[];
  normal: DxfPoint;
} | {
  type: 33;
  packed: Uint8Array;
  trailer: Uint8Array;
} | {
  type: 34;
  material: bigint;
} | {
  type: 35;
  first: number;
  second: number;
  projection: number;
  uTiling: number;
  vTiling: number;
  autoTransform: number;
  last: number;
};
```

### DxfGraphicTraits

```text
interface DxfGraphicTraits {
  colors?: readonly number[];
  layers?: readonly number[];
  lineTypes?: readonly number[];
  markers?: readonly number[];
  normals?: readonly DxfPoint[];
  visibility?: readonly number[];
  orientation?: number;
}
```

### DxfGraphicSurface

```text
interface DxfGraphicSurface {
  vertices: readonly DxfPoint[];
  edgeTraits: DxfGraphicTraits;
  faceTraits: DxfGraphicTraits;
  vertexTraits: DxfGraphicTraits;
}
```

### DxfGraphicText

```text
interface DxfGraphicText {
  position: DxfPoint;
  normal: DxfPoint;
  direction: DxfPoint;
  text: DxfGraphicString;
  height: number;
  widthFactor: number;
  oblique: number;
}
```

### DxfGraphicTextStyle

```text
interface DxfGraphicTextStyle {
  length: number;
  interpretCodes: boolean;
  tracking: number;
  backwards: boolean;
  upsideDown: boolean;
  vertical: boolean;
  underline: boolean;
  overline: boolean;
  font: DxfGraphicString;
  bigFont: DxfGraphicString;
}
```

### DxfGraphicString

```text
interface DxfGraphicString {
  value: string | Uint8Array;
  padding?: Uint8Array;
}
```

### DxfEmbeddedData

```text
interface DxfEmbeddedData {
  bytes: Uint8Array;
  /** Full chunk size or original lengths for irregular group 310 runs. */
  chunks?: number | readonly number[];
  xdata?: readonly DxfExtendedData[];
}
```

### DxfOleFrame

```text
type DxfOleFrame = DxfEmbeddedData & {
  version: number;
  omitEnd?: boolean;
} & ({
  type: 'OLEFRAME';
} | {
  type: 'OLE2FRAME';
  label: string;
  upperLeft: DxfPoint;
  lowerRight: DxfPoint;
  objectType: 1 | 2 | 3;
  paper?: boolean;
  group73?: number;
});
```

### DxfOleEnvelope

```text
interface DxfOleEnvelope {
  marker: 0x5580 | 0x5581;
  upperLeft: DxfPoint;
  upperRight: DxfPoint;
  lowerRight: DxfPoint;
  lowerLeft: DxfPoint;
  /** Preserve the 26 bytes between the corners and the size. */
  properties: Uint8Array;
  /** Difference between the recorded content length and the actual length. */
  sizeDelta?: number;
  content: Uint8Array;
}
```

### DxfVbaProject

```text
interface DxfVbaProject extends DxfEmbeddedData {
  type: 'VBA_PROJECT';
}
```

### DxfCompoundFile

```text
interface DxfCompoundFile {
  version: 3 | 4;
  minorVersion?: number;
  transaction?: number;
  root: DxfCompoundStorage;
}
```

### DxfCompoundStorage

```text
interface DxfCompoundStorage {
  kind: 'storage';
  name: string;
  classId?: Uint8Array;
  state?: number;
  created?: bigint;
  modified?: bigint;
  entries: readonly (DxfCompoundStream | DxfCompoundStorage)[];
}
```

### DxfCompoundStream

```text
interface DxfCompoundStream {
  kind: 'stream';
  name: string;
  bytes: Uint8Array;
}
```

### DxfLayerIndex

```text
interface DxfLayerIndex {
  type: 'LAYER_INDEX';
  timestamp: number;
  /** Preserve files that place group 40 after AcDbLayerIndex. */
  timestampInLayer?: boolean;
  entries: readonly {
      layer: string;
      buffer: string;
      count: number;
  }[];
}
```

### DxfLayerFilter

```text
interface DxfLayerFilter {
  type: 'LAYER_FILTER';
  layers: readonly string[];
}
```

### DxfLayerLinks

```text
interface DxfLayerLinks {
  rows: {
      name: string;
      layer?: DxfRecord;
      buffer?: DxfRecord;
      entities: DxfRecord[];
  }[];
  issues: {
      row: number;
      kind: 'layer' | 'buffer' | 'owner' | 'count' | 'entity' | 'wrongLayer' | 'duplicateBuffer' | 'duplicateEntity';
      target: string;
  }[];
}
```

### DxfGeoData

```text
type DxfGeoData = DxfGeoMesh & {
  type: 'GEODATA';
  host: string;
  design: DxfPoint;
  up: DxfPoint;
  definition: string;
  geoRss: string;
  observationFrom: string;
  observationTo: string;
  observationCoverage: string;
  /** Nonstandard group interleaving. Omit to emit standard order after changing counts. */
  order?: readonly number[];
} & ({
  version: 1;
  flags: number;
  latitude: number;
  longitude: number;
  elevation: number;
  second: DxfPoint;
  northAngle: number;
  drawingScale: readonly [number, number, number];
  mapUnits: number;
  description: string;
  datum: string;
  units: number;
  grid?: DxfLegacyGrid;
} | DxfGeoScale & {
  version: 2 | 3;
  coordinateType: 0 | 1 | 2 | 3;
  reference: DxfPoint;
  north: DxfXY;
  horizontalScale: number;
  horizontalUnits: number;
  verticalScale: number;
  verticalUnits: number;
  /** Preserve irregular group 303 and 301 boundaries when the text is unchanged. */
  definitionParts?: readonly string[];
});
```

### DxfGeoScale

```text
interface DxfGeoScale {
  method: 1 | 2 | 3 | 4;
  userScale: number;
  seaLevelCorrection: boolean;
  seaLevelElevation: number;
  projectionRadius: number;
}
```

### DxfGeoMesh

```text
interface DxfGeoMesh {
  points: readonly {
      source: DxfXY;
      target: DxfXY;
  }[];
  faces: readonly (readonly [number, number, number])[];
}
```

### DxfLegacyGrid

```text
interface DxfLegacyGrid extends DxfGeoScale {
  marker: 'CIVIC3D' | 'CIVIL3D';
  enabled: boolean;
  local: DxfXY;
  grid: DxfXY;
  localNumber: number;
  gridNumber: number;
  useRotationPoints: boolean;
  localRotation: DxfXY;
  gridRotation: DxfXY;
  angle: number;
  azimuth: number;
}
```

### DxfLocalGridOptions

```text
interface DxfLocalGridOptions {
  inverse?: boolean;
  /** Meters per horizontal and vertical reference unit. Both default to one. */
  referenceUnits?: DxfXY;
  /** Evaluated grid factor for methods 3 and 4. */
  gridFactor?: number;
}
```

### DxfCoordinationModel

```text
interface DxfCoordinationModel {
  type: 'COORDINATION MODEL';
  group70?: number;
  definitionKey?: string | readonly string[];
  definitionHandle?: string;
  /** Row-major 4 by 4 matrix. The following unit factor is a separate group. */
  transform: readonly number[];
  unitFactor: number;
}
```

### DxfCoordinationDefinition

```text
interface DxfCoordinationDefinition {
  type: 'ACDBNAVISWORKSMODELDEF';
  group70?: number;
  file: string;
  loadOnOpen: boolean;
  min: DxfPoint;
  max: DxfPoint;
  showHost: boolean;
}
```

### DxfRenderBase

```text
interface DxfRenderBase {
  version: number;
  name: string;
  materials: boolean;
  /** Older records use integer quality in group 90 instead of a bit in group 290. */
  textureSampling: boolean | number;
  backFaces: boolean;
  shadows: boolean;
  preview: string;
  description?: string;
  displayIndex?: number;
  predefined?: boolean;
  xdata?: readonly DxfExtendedData[];
}
```

### DxfRenderFilter

```text
interface DxfRenderFilter {
  filter: 0 | 1 | 2 | 3 | 4;
  width: number;
  height: number;
}
```

### DxfRapidPreset

```text
interface DxfRapidPreset extends DxfRenderBase, DxfRenderFilter {
  type: 'RAPIDRTRENDERSETTINGS';
  presetVersion: number;
  durationType: 0 | 1 | 2;
  levels: number;
  minutes: number;
  accuracy: 0 | 1 | 2;
  /** Some writers place the predefined bit after the filter. */
  predefinedAtEnd?: boolean;
}
```

### DxfRayTracePreset

```text
interface DxfRayTracePreset extends DxfRenderBase, DxfRenderFilter {
  type: 'MENTALRAYRENDERSETTINGS';
  presetVersion: number;
  minimumRate: number;
  maximumRate: number;
  contrast: readonly [number, number, number, number];
  shadowMode: 0 | 1 | 2;
  shadowMaps: boolean;
  rayTracing: boolean;
  /** Reflection, refraction and total depths. */
  rayDepth: readonly [number, number, number];
  globalIllumination: boolean;
  photonsPerSample: number;
  usePhotonRadius: boolean;
  photonRadius: number;
  photonsPerLight: number;
  photonDepth: readonly [number, number, number];
  finalGather: boolean;
  gatherRays: number;
  useMinimumRadius: boolean;
  useMaximumRadius: boolean;
  radiusInPixels: boolean;
  gatherRadii: DxfXY;
  luminanceScale: number;
  diagnosticMode: 0 | 1 | 2 | 4;
  diagnosticGrid: 0 | 1 | 2;
  gridSize: number;
  diagnosticPhoton: 0 | 1;
  diagnosticBsp: 0 | 1;
  exportStatistics: boolean;
  statisticsFile: string;
  tileSize: number;
  tileOrder: 0 | 1 | 2 | 3 | 4 | 5;
  memoryLimit: number;
  diagnosticSamples?: boolean;
  energyMultiplier?: number;
}
```

### DxfRenderPreset

```text
type DxfRenderPreset = DxfRapidPreset | DxfRayTracePreset | (DxfRenderBase & {
  type: 'RENDERSETTINGS';
});
```

### DxfRenderTarget

```text
type DxfRenderTarget = {
  mode: 'levels';
  levels: number;
} | {
  mode: 'time';
  minutes: number;
} | {
  mode: 'unlimited';
};
```

### DxfRenderObject

```text
type DxfRenderObject = DxfRenderPreset | DxfRenderBackground | (Extract<DxfObjectData, {
  type: 'RENDERENVIRONMENT' | 'RENDERGLOBAL';
}> & {
  xdata?: readonly DxfExtendedData[];
});
```

### DxfRenderBackground

```text
type DxfRenderBackground = {
  version?: number;
  xdata?: readonly DxfExtendedData[];
} & ({
  type: 'SOLID_BACKGROUND';
  color: number;
} | {
  type: 'GRADIENT_BACKGROUND';
  top: number;
  middle: number;
  bottom: number;
  horizon: number;
  height: number;
  rotation: number;
} | {
  type: 'GROUND_PLANE_BACKGROUND';
  skyZenith: number;
  skyHorizon: number;
  undergroundHorizon: number;
  undergroundAzimuth: number;
  near: number;
  far: number;
} | {
  type: 'IMAGE_BACKGROUND';
  file: string;
  fit: boolean;
  maintainAspect: boolean;
  tile: boolean;
  offset: DxfXY;
  scale: DxfXY;
} | {
  type: 'RAPIDRTRENDERENVIRONMENT' | 'IBL_BACKGROUND';
  enabled: boolean;
  file: string;
  rotation: number;
  displayImage: boolean;
  displayCode?: 290 | 291;
  background: string;
} | {
  type: 'SKYLIGHT_BACKGROUND';
  sun: string;
});
```

### DxfRenderEntry

```text
interface DxfRenderEntry {
  record: DxfRecord;
  handle: string;
  path?: string[];
  data: DxfRenderObject;
}
```

### DxfRenderLink

```text
interface DxfRenderLink {
  source: DxfRecord;
  handle: string;
  code: 332 | 340;
  target?: DxfRecord;
  kind: 'background' | 'sun';
  status: 'ok' | 'missing' | 'wrongType' | 'null' | 'cycle';
}
```

### DxfSectionColor

```text
interface DxfSectionColor {
  code: 62 | 63;
  index: number;
  detail?: string;
  rgb?: number;
  name?: string;
}
```

### DxfSectionPlane

```text
interface DxfSectionPlane {
  state: number;
  flags: number;
  name: string;
  vertical: DxfPoint;
  top: number;
  bottom: number;
  transparency: number;
  indicator: DxfSectionColor;
  vertices: readonly DxfPoint[];
  back: readonly DxfPoint[];
  settings: string;
  xdata?: readonly DxfExtendedData[];
}
```

### DxfSectionGeometry

```text
interface DxfSectionGeometry {
  sectionType: number;
  kind: number;
  flags: number;
  color: DxfSectionColor;
  layer: string;
  lineType: string;
  lineTypeScale: number;
  plotStyle: string;
  lineWeight: number;
  faceTransparency: number;
  edgeTransparency: number;
  hatchType: number;
  hatchName: string;
  angle: number;
  scale: number;
  spacing: number;
  endMarker: 'SectionGeometrySettings' | 'SectionGeometrySettingsEnd';
}
```

### DxfSectionGeneration

```text
interface DxfSectionGeneration {
  sectionType: number;
  options: number;
  sources: readonly string[];
  destination: string;
  file: string;
  geometry: readonly DxfSectionGeometry[];
}
```

### DxfSectionSettings

```text
interface DxfSectionSettings {
  current: number;
  generations: readonly DxfSectionGeneration[];
  xdata?: readonly DxfExtendedData[];
}
```

### DxfSectionManager

```text
interface DxfSectionManager {
  fullUpdate: boolean;
  members: readonly string[];
  xdata?: readonly DxfExtendedData[];
}
```

### DxfSectionLine

```text
interface DxfSectionLine {
  type: 'SECTIONLINE';
  viewVersion: number;
  style: string;
  scale: number;
  view: string;
  viewCode: number;
  symbolVersion: number;
  flags: number;
  vertices: readonly {
      point: DxfPoint;
      bulge: number;
      label: string;
      offset: DxfPoint;
      flag: number;
  }[];
  xdata?: readonly DxfExtendedData[];
}
```

### DxfSectionEntry

```text
interface DxfSectionEntry {
  record: DxfRecord;
  plane: DxfSectionPlane;
  settingsRecord: DxfRecord;
  settings: DxfSectionSettings;
}
```

### DxfSectionRegistry

```text
interface DxfSectionRegistry {
  manager?: DxfRecord;
  data?: DxfSectionManager;
  entries: DxfSectionEntry[];
}
```

### DxfModelerStorage

```text
type DxfModelerStorage = {
  storage: 'inline';
  modelerVersion: number;
  lines: readonly string[];
} | {
  storage: 'linked';
  hasUid: boolean;
  uid: string;
};
```

### DxfSurfaceProfile

```text
interface DxfSurfaceProfile {
  idCode: 90 | 91 | 92 | 93;
  classId: number;
  size: number;
  chunks: readonly Uint8Array[];
}
```

### DxfSweepOptions

```text
interface DxfSweepOptions {
  draftAngle: number;
  draftStart: number;
  draftEnd: number;
  twist: number;
  scale: number;
  alignAngle: number;
  sweepTransform?: readonly number[];
  pathTransform?: readonly number[];
  solid: boolean;
  alignment: number;
  option71?: number;
  alignStart: boolean;
  bank: boolean;
  basePointSet: boolean;
  sweepComputed: boolean;
  pathComputed: boolean;
  reference: DxfPoint;
}
```

### DxfLoftOptions

```text
interface DxfLoftOptions {
  profiles: readonly DxfSurfaceProfile[];
  normalType: number;
  startAngle: number;
  endAngle: number;
  startMagnitude: number;
  endMagnitude: number;
  arcLength: boolean;
  noTwist: boolean;
  alignDirection: boolean;
  simple: boolean;
  closed: boolean;
  solid: boolean;
  ruled: boolean;
  virtualGuide: boolean;
}
```

### DxfSurface

```text
type DxfSurface = DxfModelerStorage & {
  uIsolines: number;
  vIsolines: number;
  xdata?: readonly DxfExtendedData[];
} & ({
  type: 'SURFACE' | 'PLANESURFACE';
} | {
  type: 'EXTRUDEDSURFACE';
  profile: DxfSurfaceProfile;
  vector: DxfPoint;
  transform?: readonly number[];
  sweep: DxfSweepOptions;
} | {
  type: 'SWEPTSURFACE';
  profile: DxfSurfaceProfile;
  path: DxfSurfaceProfile;
  transform?: readonly number[];
  pathMatrix?: readonly number[];
  sweep: DxfSweepOptions;
} | {
  type: 'LOFTEDSURFACE';
  transform?: readonly number[];
  loft: DxfLoftOptions;
} | {
  type: 'REVOLVEDSURFACE';
  profile: DxfSurfaceProfile;
  axisPoint: DxfPoint;
  axisVector: DxfPoint;
  angle: number;
  startAngle: number;
  transform?: readonly number[];
  draftAngle: number;
  draftStart: number;
  draftEnd: number;
  twist: number;
  solid: boolean;
  closeToAxis: boolean;
});
```

### DxfSatHeader

```text
interface DxfSatHeader {
  version: number;
  /** Zero when the writer uses a data terminator instead of a record count. */
  recordCount: number;
  entityCount: number;
  flags: number;
  source?: {
      producer: string;
      system: string;
      date: string;
      units: number;
      resolution: number;
      normalTolerance: number;
      prefixed: boolean;
  };
  /** Original header lines preserve precision and padding of unchanged values. */
  spelling?: readonly string[];
}
```

### DxfSatToken

```text
type DxfSatToken = {
  space?: string;
} & ({
  kind: 'number';
  value: number;
  spelling?: string;
} | {
  kind: 'reference';
  value: number;
} | {
  kind: 'word' | 'string';
  value: string;
} | {
  kind: 'open' | 'close';
});
```

### DxfSatRecord

```text
interface DxfSatRecord {
  type: string;
  sequence?: number;
  tokens: DxfSatToken[];
  space?: string;
  afterSequence?: string;
  beforeEnd?: string;
}
```

### DxfSatDocument

```text
interface DxfSatDocument {
  header: DxfSatHeader;
  records: DxfSatRecord[];
  endMarker: boolean;
  beforeMarker?: string;
  trailing?: string;
}
```

### DxfSatTopology

```text
interface DxfSatTopology {
  bodies: {
      id: number;
      lumps: number[];
      wire: number;
      transform: number;
  }[];
  lumps: {
      id: number;
      body: number;
      shells: number[];
  }[];
  shells: {
      id: number;
      lump: number;
      subshell: number;
      faces: number[];
      wire: number;
  }[];
  faces: {
      id: number;
      shell: number;
      loops: number[];
      surface: number;
      reversed: boolean;
      doubleSided: boolean;
  }[];
  loops: {
      id: number;
      face: number;
      coedges: number[];
  }[];
  coedges: {
      id: number;
      loop: number;
      edge: number;
      partner: number;
      reversed: boolean;
      pcurve: number;
  }[];
  edges: {
      id: number;
      start: number;
      end: number;
      startParameter?: number;
      endParameter?: number;
      curve: number;
      reversed: boolean;
      coedge: number;
  }[];
  vertices: {
      id: number;
      edge: number;
      point: number;
      position: DxfPoint3;
      count?: number;
  }[];
  transforms: {
      id: number;
      basis: number[];
      translation: DxfPoint3;
      scale: number;
  }[];
}
```

### DxfSabSignature

```text
type DxfSabSignature = 'ACIS BinaryFile' | 'ASM BinaryFile4' | 'ASM BinaryFile8';
```

### DxfSabToken

```text
type DxfSabToken = {
  tag: 2 | 3 | 5 | 6 | 12;
  value: number;
} | {
  tag: 4 | 21;
  value: number | bigint;
} | {
  tag: 23;
  value: bigint;
} | {
  tag: 7 | 8 | 9 | 13 | 14 | 18;
  value: string;
} | {
  tag: 10 | 11 | 15 | 16;
} | {
  tag: 19 | 20;
  value: DxfPoint3;
} | {
  tag: 22;
  value: [number, number];
};
```

### DxfSabRecord

```text
interface DxfSabRecord {
  /** Subidentifiers followed by the leaf identifier. */
  name: readonly string[];
  tokens: DxfSabToken[];
}
```

### DxfSabDocument

```text
interface DxfSabDocument {
  signature: DxfSabSignature;
  version: number;
  recordCount: number;
  entityCount: number;
  flags: number | bigint;
  producer: string;
  system: string;
  date: string;
  units: number;
  resolution: number;
  normalTolerance: number;
  records: DxfSabRecord[];
  endMarker: 'End-of-ASM-data' | 'End-of-ACIS-data' | null;
  markerComponents?: readonly string[];
  terminatedMarker?: boolean;
}
```

### DxfModelInterval

```text
type DxfModelInterval = readonly [number | null, number | null];
```

### DxfModelCurve

```text
type DxfModelCurve = {
  range: DxfModelInterval;
} & ({
  kind: 'line';
  origin: DxfPoint3;
  direction: DxfPoint3;
} | {
  kind: 'ellipse';
  center: DxfPoint3;
  normal: DxfPoint3;
  major: DxfPoint3;
  ratio: number;
});
```

### DxfModelNet

```text
interface DxfModelNet {
  degreeU: number;
  degreeV: number;
  knotsU: readonly number[];
  knotsV: readonly number[];
  points: readonly DxfPoint3[];
  weights?: readonly number[];
  tolerance: number;
}
```

### DxfModelSurface

```text
type DxfModelSurface = {
  u: DxfModelInterval;
  v: DxfModelInterval;
  reverseV: boolean;
} & ({
  kind: 'plane';
  origin: DxfPoint3;
  normal: DxfPoint3;
  x: DxfPoint3;
} | {
  kind: 'cone';
  center: DxfPoint3;
  axis: DxfPoint3;
  major: DxfPoint3;
  ratio: number;
  section: DxfModelInterval;
  sine: number;
  cosine: number;
  scale: number;
} | {
  kind: 'sphere';
  center: DxfPoint3;
  radius: number;
  x: DxfPoint3;
  pole: DxfPoint3;
} | {
  kind: 'torus';
  center: DxfPoint3;
  axis: DxfPoint3;
  major: number;
  minor: number;
  x: DxfPoint3;
} | {
  kind: 'spline';
  net: DxfModelNet;
  subtype: number;
});
```

### DxfModelTrim

```text
interface DxfModelTrim {
  curve: DxfSpline;
  reversed: boolean;
  surface: number;
  tolerance: number;
  offset: [number, number];
}
```

### DxfModelGeometry

```text
interface DxfModelGeometry {
  topology: DxfSatTopology;
  curves: Map<number, DxfModelCurve>;
  surfaces: Map<number, DxfModelSurface>;
  trims: Map<number, DxfModelTrim>;
  /** Local coordinates to drawing coordinates, indexed by body record. */
  placements: Map<number, DxfTransform>;
  resolution?: number;
}
```

### DxfModelEdge

```text
interface DxfModelEdge {
  id: number;
  start: DxfPoint3;
  end: DxfPoint3;
  curve?: DxfModelCurve;
  first: number;
  last: number;
}
```

### DxfModelCheck

```text
interface DxfModelCheck {
  ends: number;
  samples: number;
  trimSamples: number;
  maxEndpointError: number;
  maxBoundaryError: number;
  outsideRange: number[];
  issues: {
      kind: 'endpoint' | 'boundary' | 'trim';
      record: number;
      fraction: number;
      error: number;
  }[];
}
```

### DxfEvaluationNode

```text
interface DxfEvaluationNode {
  id: number;
  flags: number;
  expressionId: number;
  handle: string;
  firstIn: number;
  lastIn: number;
  firstOut: number;
  lastOut: number;
}
```

### DxfEvaluationEdge

```text
interface DxfEvaluationEdge {
  id: number;
  flags: number;
  references: number;
  source: number;
  target: number;
  previousIn: number;
  nextIn: number;
  previousOut: number;
  nextOut: number;
  reverse: number;
}
```

### DxfEvaluationGraph

```text
interface DxfEvaluationGraph {
  type: 'ACAD_EVALUATION_GRAPH';
  firstId: number;
  firstIdCopy: number;
  nodes: readonly DxfEvaluationNode[];
  edges: readonly DxfEvaluationEdge[];
}
```

### DxfSolidHistory

```text
interface DxfSolidHistory {
  type: 'ACSH_HISTORY_CLASS';
  major: number;
  minor: number;
  graph: string;
  rootId: number;
  showHistory: boolean;
  recordHistory: boolean;
}
```

### DxfHistoryPrimitive

```text
type DxfHistoryPrimitive = {
  expressionId: number;
  expressionMajor: number;
  expressionMinor: number;
  nodeMajor: number;
  nodeMinor: number;
  /** Original groups 40 through 55. Use dxfHistoryMatrix for spatial calculations. */
  matrixFields: readonly number[];
  color: number;
  trueColor?: number;
  colorName?: string;
  stepId: number;
  material: string;
  major: number;
  minor: number;
} & ({
  type: 'ACSH_BOX_CLASS';
  length: number;
  width: number;
  height: number;
} | {
  type: 'ACSH_SWEEP_CLASS';
  base: DxfPoint;
  profile: DxfSurfaceProfile;
  path: DxfSurfaceProfile;
  sweep: DxfSweepOptions;
});
```

### DxfHistoryObject

```text
type DxfHistoryObject = DxfSolidHistory | DxfEvaluationGraph | DxfHistoryPrimitive;
```

### DxfHistoryChain

```text
interface DxfHistoryChain {
  history: DxfSolidHistory;
  graph: DxfEvaluationGraph;
  primitives: DxfHistoryPrimitive[];
}
```

### DxfEvaluationIssue

```text
interface DxfEvaluationIssue {
  node: number;
  handle: string;
  kind: 'missing' | 'owner' | 'expression';
}
```

### DxfTextRunStyle

```text
interface DxfTextRunStyle {
    fontFamily?: string;
    bold?: boolean;
    italic?: boolean;
    heightFactor: number;
    absoluteHeight?: number;
    widthFactor: number;
    oblique: number;
    tracking: number;
    aciColor?: number;
    trueColor?: number;
    underline: boolean;
    overline: boolean;
    strikethrough: boolean;
    verticalAlign: 0 | 1 | 2;
}
```

### DxfFormattedSpan

```text
interface DxfFormattedSpan {
    text: string;
    style: DxfTextRunStyle;
    stacked?: {
        top: string;
        bottom: string;
        divider: '/' | '#' | '^';
    };
}
```

### DxfMTextParagraph

```text
interface DxfMTextParagraph {
    align?: 'left' | 'center' | 'right' | 'justify' | 'distribute';
    firstIndent?: number;
    leftIndent?: number;
    rightIndent?: number;
    spans: DxfFormattedSpan[];
}
```

### Dxf3dLine

```text
interface Dxf3dLine {
    type: '3DLINE';
    start: DxfPoint;
    end: DxfPoint;
    thickness?: number;
    extrusion?: DxfPoint;
}
```

### DxfRText

```text
interface DxfRText {
    type: 'RTEXT';
    position: DxfPoint;
    extrusion?: DxfPoint;
    rotation?: number;
    height: number;
    style?: string;
    /** Bit 0: 0 = file reference, 1 = DIESEL expression; Bit 1: enable inline MTEXT sequences. */
    flags: number;
    contents: string;
}
```

### DxfArcAlignedText

```text
interface DxfArcAlignedText {
    type: 'ARCALIGNEDTEXT';
    text: string;
    fontName?: string;
    bigFontName?: string;
    style?: string;
    center: DxfPoint;
    radius: number;
    widthFactor?: number;
    height: number;
    charSpacing?: number;
    offsetFromArc?: number;
    rightOffset?: number;
    leftOffset?: number;
    startAngle: number;
    endAngle: number;
    reversedCharOrder?: number;
    /** 1 = outward from center, 2 = inward toward center. */
    direction?: number;
    /** 1 = fit along arc, 2 = left, 3 = right, 4 = center. */
    alignment?: number;
    /** 1 = convex side, 2 = concave side. */
    side?: number;
    bold?: number;
    italic?: number;
    underline?: number;
    charSet?: number;
    pitchAndFamily?: number;
    shxFontFlag?: number;
    textColor?: number;
    extrusion?: DxfPoint;
    wizardFlag?: number;
    arcHandle?: string;
}
```

### DxfArcAlignedGlyph

```text
interface DxfArcAlignedGlyph {
    char: string;
    position: [number, number, number];
    /** Rotation angle in degrees in the arc's OCS plane. */
    rotation: number;
    height: number;
    widthFactor: number;
}
```

### DxfDimensionStyleResolved

```text
interface DxfDimensionStyleResolved {
    scale: number;
    arrowSize: number;
    tickSize: number;
    textHeight: number;
    extOffset: number;
    extExtend: number;
    textGap: number;
    centerMark: number;
    dimLineColor?: number;
    extLineColor?: number;
    textColor?: number;
    decimals: number;
    angularDecimals: number;
    decimalSeparator: string;
    zeroSuppression: number;
    postPrefix: string;
    linearFactor: number;
    suppressExt1: boolean;
    suppressExt2: boolean;
    suppressDim1: boolean;
    suppressDim2: boolean;
}
```

### DxfSlideRecord

```text
type DxfSlideRecord = {
    kind: 'color';
    color: number;
} | {
    kind: 'vector';
    from: readonly [number, number];
    to: readonly [number, number];
} | {
    kind: 'fill';
    vertices: readonly (readonly [number, number])[];
};
```

### DxfSlide

```text
interface DxfSlide {
    level: 1 | 2;
    littleEndian: boolean;
    width: number;
    height: number;
    aspectRatio: number;
    hardwareFill: number;
    records: DxfSlideRecord[];
}
```

### DxfSlideInit

```text
interface DxfSlideInit {
    level?: 1 | 2;
    littleEndian?: boolean;
    width: number;
    height: number;
    aspectRatio?: number;
    hardwareFill?: number;
    records: readonly DxfSlideRecord[];
}
```

### DxfSlideLibraryEntry

```text
interface DxfSlideLibraryEntry {
    name: string;
    slide: DxfSlide;
}
```

### DxfRing2D

```text
interface DxfRing2D {
    points: [number, number][];
    flags: number;
    area: number;
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}
```

### DxfInput

```text
type DxfInput = DxfDocument | Uint8Array | ArrayBuffer | string;
```

### DxfBounds

```text
interface DxfBounds {
    min: [number, number, number];
    max: [number, number, number];
    empty: boolean;
}
```

### DxfRenderOptions

```text
interface DxfRenderOptions {
    /** Target space: 'model' (default), 'active' (active layout/model), 'layouts' (all paper layouts, or model if none), or a specific layout name. */
    space?: 'model' | 'active' | 'layouts' | (string & {});
    /** Page or target box X offset in pt (default 0). */
    x?: number;
    /** Page or target box Y offset in pt (default 0). */
    y?: number;
    /** Page width in pt when fitting or when paper size is absent (default 595.28 = A4 portrait or auto-oriented). */
    width?: number;
    /** Page height in pt when fitting or when paper size is absent (default 841.89). */
    height?: number;
    /** Margin padding in pt around fitted model drawings (default 18). */
    padding?: number;
    /** Explicit scale in pt per drawing unit. Omit to fit into width x height (or use layout plot scale). */
    scale?: number;
    /** Page background hex color (default '#ffffff'; pass undefined or '' for transparent). */
    background?: string;
    /** Adapt ACI index 7 for light backgrounds (default true -> '#000000'; false -> '#ffffff'). */
    lightBackground?: boolean;
    /** View direction vector from target toward eye for 3D model projection (default [0, 0, 1] or active VPORT). */
    viewDirection?: DxfPoint;
    /** View target point in WCS (default [0, 0, 0] or active VPORT). */
    viewTarget?: DxfPoint;
    /** View twist angle in degrees (default 0). */
    viewTwist?: number;
    /** Registered OpenType fonts keyed by font ID or style/family name. */
    fonts?: Readonly<Record<string, Font>>;
    /** Fallback font ID when `fonts` is supplied (default 'default'). */
    defaultFontId?: string;
    /** External raster image bytes keyed by definition key, file path, or basename. */
    images?: Readonly<Record<string, string | Uint8Array>>;
    /** Respect layer plot=false flag (default false for screen/Web preview, true in dxfToPdf when plotMode is enabled). */
    plotMode?: boolean;
    /** Minimum hairline stroke width in pt (default 0.35). */
    minStrokeWidth?: number;
    /** Whether to scale lineweights physically into pt (default true). */
    useLineWeights?: boolean;
    /** Force synthesizing dimension geometry even when a *D anonymous block exists (default false). */
    regenerateDimensions?: boolean;
    /** Emit PDF Optional Content Group metadata per DXF layer on top-level model/paper groups (default false). */
    emitOptionalContent?: boolean;
}
```

### DxfToPdfOptions

```text
interface DxfToPdfOptions extends DxfRenderOptions {
    pdfOptions?: Omit<PdfBackendOptions, 'fonts' | 'standardFonts'>;
}
```

### DxfOutputUnits

```text
type DxfOutputUnits = 'mm' | 'in' | 'pt';
```

### DxfMultiPageMode

```text
type DxfMultiPageMode = 'layouts' | 'tile' | 'first';
```

### DxfConvertOptions

```text
interface DxfConvertOptions {
    /** Target DXF version (default 'AC1032'). */
    version?: DxfVersion;
    /** Target DXF serialization format when producing bytes (default 'ascii'). */
    format?: DxfFormat;
    /** Drawing units: 'mm' ($INSUNITS=4, default), 'in' ($INSUNITS=1), or 'pt' ($INSUNITS=0). */
    units?: DxfOutputUnits;
    /** Optional extra scale multiplier applied after pt -> drawing unit conversion (default 1). */
    scale?: number;
    /** Multi-page layout strategy: 'layouts' (Model Space + Paper Space LAYOUTs, default), 'tile' (Model Space only), or 'first'. */
    multiPage?: DxfMultiPageMode;
    /** Zero-based page index when exporting a single specific page. */
    pageIndex?: number;
    /** Horizontal gap in pt between tiled pages in Model Space (default 36). */
    pageGap?: number;
    /** Default DXF layer name when no Optional Content Group is active (default '0'). */
    defaultLayer?: string;
    /** Optional image dictionary for resolving ImageDef / RenderImage resources. */
    images?: Readonly<Record<string, string | Uint8Array>>;
    /** Options forwarded to PdfImporter when converting PDF bytes. */
    pdfImportOptions?: PdfImportOptions;
}
```

### PdfToDxfResult

```text
interface PdfToDxfResult {
    document: DxfDocument;
    dxfBytes: Uint8Array;
    images: Record<string, Uint8Array>;
}
```

## Referenced contracts

* [Font](../fonts/face.md)
* [ImportedAnnotation](../pdf/annotations.md)
* [ImportedPage, PdfImportOptions](../pdf/import.md)
* [ImageDrawOptions, PathPaintOptions, RectDrawOptions, RenderBackend, ShapeDrawOptions, TextDrawOptions, TransparencyGroupOptions](../render/backend.md)
* [PdfBackendOptions](../render/pdf.md)
* [RenderPdfSourceVector](../render/shapes.md)
* [BlendMode, OverprintMode, RenderDocument, RenderNode, RenderOptionalContent, RenderPage, RenderPageTransparencyGroup](../render/tree.md)
