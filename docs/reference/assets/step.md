---
type: reference
title: "Read, edit, render and write 3D STEP models"
description: "ISO 10303-21 physical files, AP203/AP214/AP242 B-Rep and NURBS tessellation, WebGL meshes, 2D vector projection and bidirectional 3D PDF (U3D/PRC) conversion."
package_version: "1.4.0"
---

# Read, edit, render and write 3D STEP models

[`tsreport-core`](../lookup.md)

Import from `tsreport-core`, `tsreport-core/browser` or `tsreport-core/node`. The 3D STEP codec, B-Rep/NURBS evaluator, 2D vector projector and 3D PDF (`U3D`/`PRC`) bridges run synchronously in memory with zero external dependencies.

## Create and write a 3D STEP model

```ts
import { createStep, writeStep, readStep, extractStepModel } from 'tsreport-core'

const doc = createStep({
  name: 'BracketAssembly',
  schema: 'AP242',
  units: 'mm',
  parts: [
    {
      name: 'Bracket',
      instances: [
        { name: 'Pin_1', part: 'CylinderPin', origin: [0, 0, 0] },
        { name: 'Flange_1', part: 'FlangePlate', origin: [0, 0, -4] },
      ],
    },
    {
      name: 'CylinderPin',
      shapes: [
        { type: 'cylinder', radius: 50, height: 85, color: [0.22, 0.24, 0.28] },
      ],
    },
    {
      name: 'FlangePlate',
      shapes: [
        {
          type: 'extrude',
          outerLoop: [[-60, -60], [60, -60], [60, 60], [-60, 60]],
          holes: [[[-45, -45], [45, -45], [45, 45], [-45, 45]]],
          depth: 4,
          color: [0.92, 0.93, 0.95],
        },
      ],
    },
  ],
})

const stpzBytes = writeStep(doc, { format: 'stpz' })
const model = extractStepModel(readStep(stpzBytes))
```

* `createStep` supports `'AP203'`, `'AP214'` and `'AP242'` schemas with `'mm'`, `'cm'`, `'m'` or `'in'` units.
* Supported shape definitions include `box`, `cylinder`, `cone` (frustum or pointed apex), `sphere`, `torus`, `extrude` (outer polygon with arbitrary inner holes), `faceted-brep`, `mesh` (`TRIANGULATED_SURFACE_SET`), `nurbs-surface` (polynomial or rational B-spline surface) and `wireframe` (`line`, `polyline`, `circle`, `arc`, `bspline`).
* `writeStep` serializes either uncompressed ISO 10303-21 text bytes (`format: 'p21'`) or RFC 1952 gzip-compressed `.stpZ` bytes (`format: 'stpz'`). `readStep` auto-detects `.stp`/`.step`/`.p21` text and `.stpZ` gzip bytes.

For the remaining examples, supply `stepBytes` or `rawBytes` as a `Uint8Array` containing a STEP file. The rendering examples accept `doc` from `createStep` above or `readStep(stepBytes)`. Run each example in a separate module.

## Extract 3D WebGL / WebGPU meshes and assembly trees

```ts
import { readStep, extractStepModel } from 'tsreport-core'

const model = extractStepModel(readStep(stepBytes), {
  normalizeToMm: true,
  angularSegments: 48,
  splineSegmentsPerSpan: 8,
})

for (const mesh of model.meshes) {
  // Ready for WebGL / WebGPU vertex and index buffers:
  // mesh.positions: Float32Array [x0, y0, z0, ...]
  // mesh.normals:   Float32Array [nx0, ny0, nz0, ...]
  // mesh.indices:   Uint32Array  [i0, i1, i2, ...]
  // mesh.color:     readonly [r, g, b] | undefined
}
```

* `extractStepModel` evaluates `MANIFOLD_SOLID_BREP`, `BREP_WITH_VOIDS`, `FACETED_BREP`, `SHELL_BASED_SURFACE_MODEL`, AP242 tessellated entities (`TRIANGULATED_FACE`, `COMPLEX_TRIANGULATED_FACE`, `TRIANGULATED_SURFACE_SET`, `COMPLEX_TRIANGULATED_SURFACE_SET`, `TESSELLATED_SOLID`, `TESSELLATED_SHELL`, `TESSELLATED_WIRE`) and 3D curve sets (`GEOMETRIC_CURVE_SET`, `EDGE_BASED_WIREFRAME_MODEL`).
* Analytic and freeform geometry includes `PLANE`, `CYLINDRICAL_SURFACE`, `CONICAL_SURFACE`, `SPHERICAL_SURFACE`, `TOROIDAL_SURFACE`, `SURFACE_OF_LINEAR_EXTRUSION`, `SURFACE_OF_REVOLUTION`, `OFFSET_SURFACE`, `RECTANGULAR_TRIMMED_SURFACE`, polynomial and rational `B_SPLINE_CURVE` / `B_SPLINE_SURFACE` (both simple internal mapping and complex external mapping), `PCURVE` + `DEFINITIONAL_REPRESENTATION`, `TRIMMED_CURVE` and `COMPOSITE_CURVE`.
* Assembly occurrences (`NEXT_ASSEMBLY_USAGE_OCCURRENCE` + `ITEM_DEFINED_TRANSFORMATION` and `MAPPED_ITEM` + `REPRESENTATION_MAP`) and RGB styling (`STYLED_ITEM`, `OVER_RIDING_STYLED_ITEM`, `COLOUR_RGB`, `DRAUGHTING_PRE_DEFINED_COLOUR`) are resolved into world-space meshes and `model.roots`.

## Render 3D STEP to 2D PDF, SVG or Canvas, and lift 2D paths to 3D STEP

```ts
import {
  renderStepToPage,
  PdfBackend,
  SvgBackend,
  render,
  parseSvgPath,
  stepFromPaths,
} from 'tsreport-core'

const page = renderStepToPage(doc, {
  view: 'isometric',
  style: 'shaded-edges',
  width: 480,
  height: 360,
})

const pdf = new PdfBackend({ fonts: {} })
render({ pages: [page] }, pdf)
const pdfBytes = pdf.toUint8Array()

const svg = new SvgBackend()
render({ pages: [page] }, svg)
const svgMarkup = svg.getPages()[0]!

// Extrude closed SVG contours in a single top-down coordinate system.
const paths = [parseSvgPath('M0 0 L30 0 L30 20 L0 20 Z'), parseSvgPath('M40 0 L50 0 L50 10 L40 10 Z')]
const solidDoc = stepFromPaths(paths, { depth: 10, flipY: true })
```

For PDF paths, `PathDef.d` can be local to an element. Transform each contour into a common page coordinate system using its placement and any affine transform before combining paths. Otherwise unrelated parts can overlap or become holes.

* `renderStepToNodes` and `renderStepToPage` support `'shaded-edges'` (with analytical hidden-line clipping), `'shaded'`, `'hidden-line'` (technical line art with occluded edges removed), `'wireframe'` and `'silhouette'` styles, `'orthographic'` and `'perspective'` projections, and standard preset views (`'front'`, `'back'`, `'left'`, `'right'`, `'top'`, `'bottom'`, `'isometric'`, `'dimetric'`) or arbitrary `viewDirection` / `upDirection` vectors.

## Interactive 3D PDF (`U3D` / `PRC`) ↔ 3D STEP

```ts
import {
  encodeStepToU3d,
  stepFromPdf3DScene,
  PdfBackend,
  PdfImporter,
  render,
} from 'tsreport-core'

const u3dBytes = encodeStepToU3d(doc)
const pdf3d = new PdfBackend({
  fonts: {},
  annotations: [{
    subtype: '3D',
    pageIndex: 0,
    x: 36,
    y: 36,
    width: 520,
    height: 380,
    format: 'U3D',
    data: u3dBytes,
    viewName: 'DefaultView',
    activateOnPageOpen: true,
    poster: 'scene',
  }],
})
render({ pages: [{ width: 592, height: 452, children: [] }] }, pdf3d)

const reader = PdfImporter.open(pdf3d.toUint8Array())
try {
  const imported3d = reader.importAnnotations(0)[0]!
  const roundTrippedStep = stepFromPdf3DScene(imported3d.threeDimensional!.scene)
} finally {
  reader.close()
}
```

* `encodeStepToU3d` writes an ECMA-363 Universal 3D (`U3D`) stream with physical millimeter unit scaling (`unitsInMeters = 0.001`), per-face/part colors, vertex normals, lighting and an isometric default view.
* `stepFromPdf3DScene` converts any decoded 3D PDF scene (`U3D` via `decodeU3dScene` or `PRC` via `decodePrcScene`) into an `AP242` (`TRIANGULATED_SURFACE_SET`), `AP214` or `AP203` (`FACETED_BREP`) 3D `StepDocument`.

## Edit low-level ISO 10303-21 entities

```ts
import {
  readStep,
  stepHeader,
  setStepHeader,
  stepEntities,
  appendStepEntity,
  stepString,
  stepList,
  stepReal,
  writeStepText,
} from 'tsreport-core'

const step = readStep(rawBytes)
const info = stepHeader(step)
setStepHeader(step, { author: ['Engineering'], description: ['Updated ' + info.name] })
const points = stepEntities(step, 'CARTESIAN_POINT')
const newPtId = appendStepEntity(step, {
  typeName: 'CARTESIAN_POINT',
  parameters: [stepString('RefOrigin'), stepList([stepReal(0), stepReal(0), stepReal(0)])],
})
const text = writeStepText(step, { stringEncoding: 'utf8' })
```

* `readStep` and `writeStepText` support ISO 10303-21 Editions 1, 2 and 3, including complex external-mapping records, `\PA\`..`\PI\` code-page directives, `\S\`, `\X\HH`, `\X2\...\X0\`, `\X4\...\X0\`, Edition 3 UTF-8 strings, arbitrary-width binary bitstrings, 64-bit+ `bigint` integers, `&SCOPE ... ENDSCOPE`, `ANCHOR`, `REFERENCE`, parameterized multi-`DATA` sections and `SIGNATURE` blocks.

## Runtime exports

### stepUnset

```text
function stepUnset(): StepValue;
```

### stepDerived

```text
function stepDerived(): StepValue;
```

### stepInt

```text
function stepInt(value: number | bigint): StepValue;
```

### stepReal

```text
function stepReal(value: number): StepValue;
```

### stepString

```text
function stepString(value: string): StepValue;
```

### stepEnum

```text
function stepEnum(value: string): StepValue;
```

### stepBool

```text
function stepBool(value: boolean | 'unknown'): StepValue;
```

### stepBinary

```text
function stepBinary(bytes: Uint8Array, bitLength?: number): StepValue;
```

### stepRef

```text
function stepRef(id: number): StepValue;
```

### stepTyped

```text
function stepTyped(typeName: string, parameter: StepValue): StepValue;
```

### stepList

```text
function stepList(items: readonly StepValue[]): StepValue;
```

### stepNumber

```text
// Extract a finite numeric value from an integer, real, or typed numeric parameter.
function stepNumber(value: StepValue | undefined): number | undefined;
```

### stepBoolean

```text
// Extract a STEP BOOLEAN or LOGICAL (`.T.` -> true, `.F.` -> false, `.U.` -> undefined).
function stepBoolean(value: StepValue | undefined): boolean | undefined;
```

### stepText

```text
// Extract string content from a plain or typed STEP string parameter.
function stepText(value: StepValue | undefined): string | undefined;
```

### stepRefId

```text
// Extract an entity instance `#id` from a ref or typed ref parameter.
function stepRefId(value: StepValue | undefined): number | undefined;
```

### stepNumberList

```text
// Extract a homogeneous list of finite numbers (such as 2D/3D coordinates or knot vectors).
function stepNumberList(value: StepValue | undefined): number[] | undefined;
```

### stepRefList

```text
// Extract a list of `#id` entity references from a STEP aggregate parameter.
function stepRefList(value: StepValue | undefined): number[] | undefined;
```

### decodeStepStringContent

```text
// Decode the interior of a STEP `'...'` literal (after `''` has already been unescaped to `'` or with raw interior content passed directly from the lexer).
function decodeStepStringContent(rawInterior: string): string;
```

### encodeStepString

```text
// Format a JavaScript string as an ISO 10303-21 `'...'` literal. Rejects unpaired UTF-16 surrogates in all modes.
function encodeStepString(value: string, mode?: 'ascii' | 'utf8'): string;
```

### readStep

```text
// Parse an ISO 10303-21 clear-text (`.stp` / `.step` / `.p21`) or gzip-compressed (`.stpZ`) exchange file.
function readStep(input: string | Uint8Array | ArrayBuffer, options?: StepReadOptions): StepDocument;
```

### writeStep

```text
// Serialize a `StepDocument` to UTF-8 bytes (`format: 'p21'`) or RFC 1952 gzip-compressed `.stpZ` bytes (`format: 'stpz'`).
function writeStep(doc: StepDocument, options?: StepWriteOptions): Uint8Array;
```

### writeStepText

```text
// Serialize a `StepDocument` into canonical ISO 10303-21 clear text.
function writeStepText(doc: StepDocument, options?: Omit<StepWriteOptions, 'format'>): string;
```

### stepHeader

```text
// Extract structured ISO 10303-21 `FILE_DESCRIPTION`, `FILE_NAME`, and `FILE_SCHEMA` metadata.
function stepHeader(doc: StepDocument): StepHeaderInfo;
```

### setStepHeader

```text
// Update or populate standard ISO 10303-21 HEADER section records (`FILE_DESCRIPTION`, `FILE_NAME`, `FILE_SCHEMA`).
function setStepHeader(doc: StepDocument, patch: Partial<StepHeaderInfo>): void;
```

### stepEntities

```text
// List all entity instances across DATA sections (including `&SCOPE` entities), optionally filtered by record `typeName` (matching both simple entities and complex external-mapping entities).
function stepEntities(doc: StepDocument, typeName?: string): StepEntity[];
```

### stepEntityMap

```text
// Index all `#id` entity instances across DATA sections (including `&SCOPE` entities) and reject duplicate IDs.
function stepEntityMap(doc: StepDocument): Map<number, StepEntity>;
```

### stepRecord

```text
// Return the matching `StepSimpleRecord` on an entity (or the sole record when `typeName` is omitted on a simple entity).
function stepRecord(entity: StepEntity, typeName?: string): StepSimpleRecord | undefined;
```

### stepReferences

```text
// Collect every outgoing `#id` entity reference contained inside a `StepEntity`'s parameters.
function stepReferences(entity: StepEntity): number[];
```

### nextStepId

```text
function nextStepId(doc: StepDocument): number;
```

### appendStepEntity

```text
// Allocate the next free `#id` and append a simple or complex entity to the target DATA section.
function appendStepEntity(doc: StepDocument, records: StepSimpleRecord | readonly StepSimpleRecord[], sectionIndex?: number): number;
```

### replaceStepEntity

```text
// Replace an existing entity's record(s) in place by `#id`.
function replaceStepEntity(doc: StepDocument, id: number, records: StepSimpleRecord | readonly StepSimpleRecord[]): void;
```

### removeStepEntity

```text
// Delete an entity by `#id`. Throws if any remaining entity still references `#id`.
function removeStepEntity(doc: StepDocument, id: number): boolean;
```

### stepUnits

```text
// Resolve length (to millimeters) and plane-angle (to radians) units from `GLOBAL_UNIT_ASSIGNED_CONTEXT` or unit entities.
function stepUnits(doc: StepDocument): StepUnits;
```

### extractStepModel

```text
// Extract the full 3D assembly hierarchy, B-Rep / NURBS / tessellated triangle meshes, 3D boundary & wireframe curves, colors, units, and world bounding box from an ISO 10303-21 STEP document.
function extractStepModel(doc: StepDocument, options?: StepTessellationOptions): StepModel;
```

### evaluateStepCurve

```text
// Evaluate a single 3D curve entity (`LINE`, `CIRCLE`, `ELLIPSE`, `TRIMMED_CURVE`, `B_SPLINE_CURVE`, `POLYLINE`, etc.) into an ordered 3D polyline.
function evaluateStepCurve(doc: StepDocument, entityId: number, options?: StepTessellationOptions): StepVec3[];
```

### projectStepModel

```text
// Project a 3D `StepModel` into 2D viewport coordinates (in `pt`), depth-sorting shaded triangles and 3D edges.
function projectStepModel(model: StepModel, options?: StepProjectionOptions): StepProjection;
```

### renderStepToNodes

```text
// Convert a 3D `StepDocument` or `StepModel` directly into `tsreport-core` `RenderNode[]` ready for `PdfBackend`, `SvgBackend`, or `CanvasBackend`.
function renderStepToNodes(source: StepDocument | StepModel, options?: StepRenderOptions): RenderNode[];
```

### renderStepToPage

```text
// Render a 3D `StepDocument` or `StepModel` into a standalone `RenderPage` (in `pt`) that can be exported directly to PDF (`render({ pages: [page] }, pdfBackend); pdfBackend.toUint8Array()`), SVG (`render({ pages: [page] }, svgBackend); svgBackend.getPages()`), or HTML5 Canvas (`CanvasBackend.renderPage(page, ctx)`).
function renderStepToPage(source: StepDocument | StepModel, options?: StepRenderOptions): RenderPage;
```

### createStep

```text
// Author a complete, standards-compliant 3D STEP (`AP203`, `AP214`, or `AP242`) document with exact B-Rep solids, NURBS surfaces, AP242 tessellated meshes, 3D wireframes, colors, and hierarchical assemblies.
function createStep(options?: StepCreateOptions): StepDocument;
```

### stepFromPaths

```text
// Convert 2D vector paths (from `PdfImporter`, `RenderPath`, or `parseSvgPath`) into a 3D STEP document — either extruded into watertight `MANIFOLD_SOLID_BREP` 3D solids (with automatic outer/hole nesting when `depth > 0`) or placed as 3D `GEOMETRIC_CURVE_SET` wireframe geometry.
function stepFromPaths(paths: readonly StepPath2DInput[], options?: StepFromPathsOptions): StepDocument;
```

### encodeStepToU3d

```text
// Encodes a 3D STEP document or extracted `StepModel` into an ECMA-363 Universal 3D (`U3D`) binary stream ready to embed directly in a 3D PDF annotation (`PdfBackend` `subtype: '3D', format: 'U3D'`).
function encodeStepToU3d(source: StepDocument | StepModel, options?: StepToU3dOptions): Uint8Array;
```

### stepFromPdf3DScene

```text
// Converts a decoded 3D PDF scene (`U3D` from `decodeU3dScene`, `PRC` from `decodePrcScene`, or `PdfImporter.open(pdf).importAnnotations(page)[i].threeDimensional.scene`) into a 3D `StepDocument`.
function stepFromPdf3DScene(scene: Pdf3DDecodedScene, options?: StepFromPdf3DOptions): StepDocument;
```

## Type-only exports

### StepFormat

```text
// Physical encoding of an ISO 10303-21 exchange file (`p21` clear text or `stpz` gzip).
type StepFormat = 'p21' | 'stpz';
```

### StepVec2

```text
type StepVec2 = readonly [number, number];
```

### StepVec3

```text
type StepVec3 = readonly [number, number, number];
```

### StepValue

```text
// Discriminated AST for every parameter token defined by ISO 10303-21 (Editions 1-3). Keeping integers and reals distinct preserves untyped EXPRESS SELECT semantics on round-trip.
type StepValue = {
    kind: 'unset';
} | {
    kind: 'derived';
} | {
    kind: 'integer';
    value: number | bigint;
} | {
    kind: 'real';
    value: number;
} | {
    kind: 'string';
    value: string;
} | {
    kind: 'enum';
    value: string;
} | {
    kind: 'binary';
    bytes: Uint8Array;
    bitLength: number;
} | {
    kind: 'ref';
    id: number;
} | {
    kind: 'constant';
    name: string;
} | {
    kind: 'url';
    uri: string;
} | {
    kind: 'typed';
    typeName: string;
    parameter: StepValue;
} | {
    kind: 'list';
    items: StepValue[];
};
```

### StepSimpleRecord

```text
interface StepSimpleRecord {
    typeName: string;
    parameters: StepValue[];
}
```

### StepEntity

```text
// An entity instance in a DATA section (`#id = TYPE(...)` or complex `#id = (A(...) B(...))`).
interface StepEntity {
    id: number;
    records: StepSimpleRecord[];
    /** Legacy Edition 1 `&SCOPE ... ENDSCOPE` local instances, if present. */
    scope?: StepEntity[];
    /** Optional Edition 1 `EXPORT (#id, ...)` list attached to `&SCOPE`. */
    exports?: number[];
}
```

### StepHeaderEntity

```text
interface StepHeaderEntity {
    typeName: string;
    parameters: StepValue[];
}
```

### StepAnchorTag

```text
interface StepAnchorTag {
    name: string;
    value: StepValue;
}
```

### StepAnchorItem

```text
interface StepAnchorItem {
    name: string;
    value: StepValue;
    tags?: StepAnchorTag[];
}
```

### StepReferenceItem

```text
interface StepReferenceItem {
    lhs: {
        kind: 'ref';
        id: number;
    } | {
        kind: 'constant';
        name: string;
    };
    uri: string;
}
```

### StepDataSection

```text
interface StepDataSection {
    name?: string;
    schema?: string;
    entities: StepEntity[];
}
```

### StepDocument

```text
interface StepDocument {
    format: StepFormat;
    header: StepHeaderEntity[];
    anchors?: StepAnchorItem[];
    references?: StepReferenceItem[];
    dataSections: StepDataSection[];
    signatures?: string[];
}
```

### StepReadOptions

```text
interface StepReadOptions {
    /** Fallback character encoding for non-conformant raw 8-bit bytes inside string literals. */
    encoding?: string;
}
```

### StepWriteOptions

```text
interface StepWriteOptions {
    format?: StepFormat;
    lineEnding?: '\n' | '\r\n';
    /**
     * `'ascii'` (default) emits standard `\X2\...\X0\` / `\X4\...\X0\` directives accepted by all CAD kernels.
     * `'utf8'` emits Edition 3 raw UTF-8 characters inside string literals.
     */
    stringEncoding?: 'ascii' | 'utf8';
}
```

### StepHeaderInfo

```text
interface StepHeaderInfo {
    description: string[];
    implementationLevel: string;
    name: string;
    timeStamp: string;
    author: string[];
    organization: string[];
    preprocessorVersion: string;
    originatingSystem: string;
    authorization: string;
    schemas: string[];
}
```

### StepUnits

```text
interface StepUnits {
    /** Multiplier converting file length values into millimeters (e.g. 1 for mm, 1000 for m, 25.4 for inch). */
    lengthScaleToMm: number;
    /** Human-readable length unit symbol (`'mm'`, `'m'`, `'cm'`, `'in'`, `'ft'`, etc.). */
    lengthUnit: string;
    /** Multiplier converting file plane-angle values into radians (e.g. 1 for rad, pi/180 for deg). */
    angleScaleToRad: number;
    /** Human-readable plane-angle unit symbol (`'rad'` or `'deg'`). */
    angleUnit: string;
}
```

### StepColor

```text
// Normalized sRGB color with channels in `[0, 1]`.
type StepColor = readonly [number, number, number];
```

### StepMat4

```text
// Column-major 4x4 affine transformation matrix.
type StepMat4 = readonly [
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
    number,
    number,
    number,
    number,
    number
];
```

### StepBoundingBox

```text
interface StepBoundingBox {
    min: [number, number, number];
    max: [number, number, number];
}
```

### StepFaceGroup

```text
interface StepFaceGroup {
    faceId: number;
    /** 0-based triangle index inside `mesh` (`indexOffset / 3`). */
    triangleStart: number;
    /** Number of triangles belonging to this topological face. */
    triangleCount: number;
    color?: StepColor;
}
```

### StepMesh

```text
interface StepMesh {
    name: string;
    entityId: number;
    /** Flat `[x0, y0, z0, x1, y1, z1, ...]` vertex coordinates (WebGL / WebGPU ready). */
    positions: Float32Array;
    /** Flat `[nx0, ny0, nz0, ...]` unit vertex normals matching `positions`. */
    normals: Float32Array;
    /** Flat `[i0, i1, i2, ...]` 0-based triangle vertex indices. */
    indices: Uint32Array;
    color?: StepColor;
    faces: StepFaceGroup[];
    /** 3D topological boundary edge polylines in model coordinates. */
    edges: StepPolyline3D[];
    bounds: StepBoundingBox;
}
```

### StepPolyline3D

```text
interface StepPolyline3D {
    entityId?: number;
    points: StepVec3[];
    color?: StepColor;
}
```

### StepAssemblyNode

```text
interface StepAssemblyNode {
    name: string;
    productId?: number;
    transform: StepMat4;
    color?: StepColor;
    meshIndices: number[];
    curveIndices: number[];
    children: StepAssemblyNode[];
}
```

### StepModel

```text
interface StepModel {
    name: string;
    schemas: string[];
    units: StepUnits;
    /** True when coordinates were scaled to millimeters (`options.normalizeToMm !== false`). */
    normalizedToMm: boolean;
    meshes: StepMesh[];
    curves: StepPolyline3D[];
    roots: StepAssemblyNode[];
    bounds: StepBoundingBox;
}
```

### StepTessellationOptions

```text
interface StepTessellationOptions {
    /** Convert all coordinates into millimeters using each representation's unit context (default `true`). */
    normalizeToMm?: boolean;
    /** Number of chord segments per full 360-degree revolution on curved edges and surfaces (default `32`). */
    angularSegments?: number;
    /** Subdivision count per NURBS knot span (default `6`). */
    splineSegmentsPerSpan?: number;
}
```

### StepPresetView

```text
type StepPresetView = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom' | 'isometric' | 'dimetric';
```

### StepRenderStyle

```text
type StepRenderStyle = 'shaded-edges' | 'shaded' | 'wireframe' | 'hidden-line' | 'silhouette';
```

### StepCameraOptions

```text
interface StepCameraOptions {
    /** Preset view direction (default `'isometric'`). Ignored when explicit `viewDirection` is supplied. */
    view?: StepPresetView;
    /** Vector pointing from the model center toward the camera eye. */
    viewDirection?: StepVec3;
    /** World up vector (default `[0, 0, 1]` for Z-up views, `[0, 1, 0]` when looking along ±Z). */
    upDirection?: StepVec3;
    projection?: 'orthographic' | 'perspective';
    /** Vertical field of view in degrees when `projection === 'perspective'` (default `35`). */
    fovDegrees?: number;
}
```

### StepProjectionOptions

```text
interface StepProjectionOptions extends StepCameraOptions {
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    padding?: number;
    /** Cull back-facing triangles on closed solids (default `false` so open shells remain two-sided). */
    cullBackfaces?: boolean;
    /** Default base sRGB color `[r, g, b]` in `0..1` for unstyled parts (default `[0.76, 0.80, 0.85]`). */
    defaultColor?: StepColor;
    /** Directional light vector in camera space `[right, up, towardEye]` (default `[0.45, 0.6, 0.75]`). */
    lightDirection?: StepVec3;
    /** Ambient light intensity in `0..1` (default `0.38`). */
    ambient?: number;
    /** Analytically clip 3D edge segments occluded behind opaque triangles (default `false`; enabled automatically by `renderStepToNodes` for `'shaded-edges'` and `'hidden-line'`). */
    hideOccludedEdges?: boolean;
}
```

### StepProjectedTriangle

```text
interface StepProjectedTriangle {
    points: [StepVec2, StepVec2, StepVec2];
    depth: number;
    fill: string;
    frontFacing: boolean;
}
```

### StepProjectedPolyline

```text
interface StepProjectedPolyline {
    points: StepVec2[];
    depth: number;
    stroke: string;
}
```

### StepProjection

```text
interface StepProjection {
    width: number;
    height: number;
    scale: number;
    triangles: StepProjectedTriangle[];
    polylines: StepProjectedPolyline[];
}
```

### StepRenderOptions

```text
interface StepRenderOptions extends StepProjectionOptions {
    style?: StepRenderStyle;
    background?: string;
    edgeColor?: string;
    edgeWidth?: number;
    /** Flat fill color used when `style === 'silhouette'` (default `'#b0b4ba'`). */
    silhouetteColor?: string;
    tessellation?: StepTessellationOptions;
}
```

### StepSchema

```text
type StepSchema = 'AP203' | 'AP214' | 'AP242';
```

### StepLengthUnit

```text
type StepLengthUnit = 'mm' | 'cm' | 'm' | 'in';
```

### StepPlacement3D

```text
interface StepPlacement3D {
    origin?: StepVec3;
    axis?: StepVec3;
    refDirection?: StepVec3;
}
```

### StepCurveDef

```text
type StepCurveDef = {
    type: 'line';
    start: StepVec3;
    end: StepVec3;
} | {
    type: 'polyline';
    points: readonly StepVec3[];
} | {
    type: 'circle';
    center: StepVec3;
    radius: number;
    normal?: StepVec3;
    refDirection?: StepVec3;
} | {
    type: 'arc';
    center: StepVec3;
    radius: number;
    startAngle: number;
    endAngle: number;
    normal?: StepVec3;
    refDirection?: StepVec3;
} | {
    type: 'bspline';
    degree: number;
    controlPoints: readonly StepVec3[];
    knots?: readonly number[];
    weights?: readonly number[];
    closed?: boolean;
};
```

### StepFacetFaceDef

```text
interface StepFacetFaceDef {
    outer: readonly number[];
    holes?: readonly (readonly number[])[];
}
```

### StepShapeDef

```text
type StepShapeDef = {
    name?: string;
    color?: StepColor;
} & (({
    type: 'box';
    width: number;
    depth: number;
    height: number;
} & StepPlacement3D) | ({
    type: 'cylinder';
    radius: number;
    height: number;
} & StepPlacement3D) | ({
    type: 'cone';
    radius1: number;
    radius2: number;
    height: number;
} & StepPlacement3D) | {
    type: 'sphere';
    radius: number;
    center?: StepVec3;
} | ({
    type: 'torus';
    majorRadius: number;
    minorRadius: number;
} & StepPlacement3D) | ({
    type: 'extrude';
    outerLoop: readonly StepVec2[];
    holes?: readonly (readonly StepVec2[])[];
    depth: number;
} & StepPlacement3D) | {
    type: 'faceted-brep';
    vertices: readonly StepVec3[];
    faces: readonly StepFacetFaceDef[];
} | {
    type: 'mesh';
    vertices: readonly StepVec3[];
    triangles: readonly (readonly [number, number, number])[];
    normals?: readonly StepVec3[];
} | {
    type: 'nurbs-surface';
    uDegree: number;
    vDegree: number;
    controlPoints: readonly (readonly StepVec3[])[];
    uKnots?: readonly number[];
    vKnots?: readonly number[];
    weights?: readonly (readonly number[])[];
} | {
    type: 'wireframe';
    curves: readonly StepCurveDef[];
});
```

### StepPartInstanceDef

```text
interface StepPartInstanceDef extends StepPlacement3D {
    name?: string;
    part: string;
}
```

### StepPartDef

```text
interface StepPartDef {
    name: string;
    shapes?: readonly StepShapeDef[];
    instances?: readonly StepPartInstanceDef[];
}
```

### StepCreateOptions

```text
interface StepCreateOptions {
    name?: string;
    schema?: StepSchema;
    format?: StepFormat;
    units?: StepLengthUnit;
    author?: string;
    organization?: string;
    timeStamp?: string;
    description?: string;
    shapes?: readonly StepShapeDef[];
    parts?: readonly StepPartDef[];
    rootPart?: string;
}
```

### StepPath2DInput

```text
interface StepPath2DInput {
    /** `tsreport-core` path command buffer (`0 = MoveTo`, `1 = LineTo`, `2 = CubicTo`, `3 = Close`). */
    commands: Uint8Array;
    /** Flat `[x, y, ...]` coordinates corresponding to `commands`. */
    coords: ArrayLike<number>;
    color?: StepColor;
    name?: string;
}
```

### StepFromPathsOptions

```text
interface StepFromPathsOptions extends StepPlacement3D {
    name?: string;
    schema?: StepSchema;
    format?: StepFormat;
    units?: StepLengthUnit;
    /**
     * Extrusion thickness along the placement Z axis.
     * When positive, closed 2D contours (with automatically detected inner holes) become `MANIFOLD_SOLID_BREP` solids.
     * When `0` or omitted, paths are emitted as 3D `GEOMETRIC_CURVE_SET` wireframe curves on the placement plane.
     */
    depth?: number;
    /** Chord subdivisions per cubic Bezier segment (default `12`). */
    curveSegments?: number;
    /** Flip input Y coordinates (useful when converting top-down PDF/SVG page coordinates into Z-up CAD XY, default `false`). */
    flipY?: boolean;
    /**
     * Automatically nest closed inner hole contours across separate input `paths` when `depth > 0`
     * (e.g. PDF drawings where outer borders and inner holes are separate path elements, default `true`).
     */
    mergePaths?: boolean;
}
```

### StepToU3dOptions

```text
interface StepToU3dOptions {
    /** Tessellation controls used when `source` is a `StepDocument`. */
    tessellation?: StepTessellationOptions;
    /** Default RGB color for unstyled solids/surfaces (default `[0.72, 0.76, 0.82]`). */
    defaultColor?: StepColor;
    /** Default RGB color for unstyled 3D curves/edges (default `[0.16, 0.24, 0.34]`). */
    defaultCurveColor?: StepColor;
    /** Also export topological B-Rep mesh edges as U3D line sets (default `false`). */
    includeMeshEdges?: boolean;
    /** Include an isometric orthographic default `ViewNode` (`DefaultView`, default `true`). */
    includeDefaultView?: boolean;
    /** Name of the default U3D view node when `includeDefaultView` is enabled (default `'DefaultView'`). */
    viewName?: string;
}
```

### StepFromPdf3DOptions

```text
interface StepFromPdf3DOptions {
    name?: string;
    schema?: StepSchema;
    units?: StepLengthUnit;
    /** Override coordinate scale factor; otherwise derived from `scene` `unitsInMeters` and target `units`. */
    scale?: number;
    /** Geometry representation used for triangle primitives (default `'mesh'` for `AP242`, `'faceted-brep'` for `AP203`/`AP214`). */
    representation?: 'mesh' | 'faceted-brep';
    author?: string;
    organization?: string;
    description?: string;
}
```

## Referenced contracts

* [Pdf3DDecodedScene](../pdf/scene.md)
* [RenderNode, RenderPage](../render/tree.md)
