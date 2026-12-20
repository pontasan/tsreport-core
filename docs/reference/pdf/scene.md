---
type: reference
title: "U3D and PRC scenes and poster generation"
description: "decodeU3dScene, decodePrcScene, scene bounds, measurements and posters."
package_version: "1.1.0"
---

# U3D and PRC scenes and poster generation

Select a decoder by stream subtype. Check scene bounds before measuring. Keep scene coordinates separate from PDF page units and poster dimensions.

[`tsreport-core`](../lookup.md) · [Measure PDF pages and inspect media or 3D scenes](../../advanced/spatial.md)

## Runtime exports

### decodeU3dScene

```text
// Decodes the ECMA-363 block stream and its scene/view semantics.
function decodeU3dScene(data: Uint8Array, options?: U3dDecodeOptions): Pdf3DScene;
```

### calculatePdf3DSceneBounds

```text
// Returns world-space geometry bounds after applying all model and parent transforms.
function calculatePdf3DSceneBounds(scene: Pdf3DSceneGeometry): Pdf3DBoundingBox | null;
```

### measurePdf3DScene

```text
// Measures a scene-space segment and applies the U3D defined-units scale when present.
function measurePdf3DScene(scene: Pdf3DDecodedScene, start: Pdf3DVector3, end: Pdf3DVector3): Pdf3DMeasurement;
```

### renderPdf3DPoster

```text
// Creates the normal-appearance poster used while a PDF 3D annotation is inactive.
function renderPdf3DPoster(scene: Pdf3DDecodedScene, width: number, height: number): Pdf3DPoster;
```

### decodePrcScene

```text
// Decodes ISO 14739-1 PRC file sections and renderable tessellation primitives.
function decodePrcScene(data: Uint8Array): Prc3DScene;
```

## Type-only exports

### Pdf3DVector3

```text
type Pdf3DVector3 = [number, number, number];
```

### Pdf3DMatrix4

```text
type Pdf3DMatrix4 = [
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

### Pdf3DParentTransform

```text
interface Pdf3DParentTransform {
  name: string;
  matrix: Pdf3DMatrix4;
}
```

### Pdf3DSceneNode

```text
type Pdf3DSceneNode = Pdf3DGroupNode | Pdf3DModelNode | Pdf3DLightNode | Pdf3DViewNode;
```

### Pdf3DGroupNode

```text
interface Pdf3DGroupNode extends Pdf3DNodeBase {
  kind: 'group';
}
```

### Pdf3DModelNode

```text
interface Pdf3DModelNode extends Pdf3DNodeBase {
  kind: 'model';
  resourceName: string;
  visibility: 0 | 1 | 2 | 3;
  color?: [number, number, number, number];
  surface?: Pdf3DSurfaceMaterial;
  renderPasses?: Pdf3DRenderPass[];
}
```

### Pdf3DLightNode

```text
interface Pdf3DLightNode extends Pdf3DNodeBase {
  kind: 'light';
  resourceName: string;
}
```

### Pdf3DViewNode

```text
interface Pdf3DViewNode extends Pdf3DNodeBase {
  kind: 'view';
  resourceName: string;
  screenUnits: 'pixels' | 'fraction';
  projection: 'perspective' | 'orthographic' | 'two-point' | 'one-point';
  nearClip: number;
  farClip: number;
  projectionValue: number | Pdf3DVector3;
  viewport: [number, number, number, number];
  backdrops: U3dViewTextureLayer[];
  overlays: U3dViewTextureLayer[];
}
```

### Pdf3DBoundingSphere

```text
interface Pdf3DBoundingSphere {
  center: Pdf3DVector3;
  radius: number;
}
```

### Pdf3DBoundingBox

```text
interface Pdf3DBoundingBox {
  minimum: Pdf3DVector3;
  maximum: Pdf3DVector3;
}
```

### Pdf3DScene

```text
interface Pdf3DScene {
  format: 'U3D';
  header: U3dHeader;
  blocks: U3dBlock[];
  nodes: Pdf3DSceneNode[];
  modifierChains: U3dModifierChain[];
  primitives: Pdf3DPrimitive[];
  bounds: Pdf3DBoundingBox | null;
  backgroundColor?: [number, number, number];
  lights?: Pdf3DLightSource[];
  clippingPlanes?: Pdf3DClippingPlane[];
}
```

### Prc3DScene

```text
interface Prc3DScene {
  format: 'PRC';
  minimalVersion: number;
  authoringVersion: number;
  unitsInMeters: number | null;
  nodes: Pdf3DSceneNode[];
  primitives: Pdf3DPrimitive[];
  bounds: Pdf3DBoundingBox | null;
  backgroundColor?: [number, number, number];
  lights?: Pdf3DLightSource[];
  clippingPlanes?: Pdf3DClippingPlane[];
}
```

### Pdf3DDecodedScene

```text
type Pdf3DDecodedScene = Pdf3DScene | Prc3DScene;
```

### Pdf3DPrimitive

```text
type Pdf3DPrimitive = Pdf3DTrianglePrimitive | Pdf3DLinePrimitive | Pdf3DPointPrimitive | Pdf3DTextPrimitive;
```

### Pdf3DTrianglePrimitive

```text
interface Pdf3DTrianglePrimitive {
  kind: 'triangles';
  name: string;
  positions: Pdf3DVector3[];
  indices: number[];
  colors?: Array<[number, number, number, number]>;
  normals?: Pdf3DVector3[];
  surfaces?: Pdf3DSurfaceMaterial[];
  faceRenderPasses?: Pdf3DRenderPass[][];
  faceTextureCoordinates?: Array<Array<[
    [
      number,
      number,
      number,
      number
    ],
    [
      number,
      number,
      number,
      number
    ],
    [
      number,
      number,
      number,
      number
    ]
  ]>>;
}
```

### Pdf3DLinePrimitive

```text
interface Pdf3DLinePrimitive {
  kind: 'lines';
  name: string;
  positions: Pdf3DVector3[];
  indices: number[];
  colors?: Array<[number, number, number, number]>;
  lineWidth?: number;
}
```

### Pdf3DPointPrimitive

```text
interface Pdf3DPointPrimitive {
  kind: 'points';
  name: string;
  positions: Pdf3DVector3[];
  colors?: Array<[number, number, number, number]>;
}
```

### Pdf3DTextPrimitive

```text
interface Pdf3DTextPrimitive {
  kind: 'text';
  name: string;
  positions: [Pdf3DVector3, Pdf3DVector3, Pdf3DVector3];
  text: string;
  fontFamily: string;
  fontAttributes: number;
  color?: [number, number, number, number];
}
```

### Pdf3DSurfaceMaterial

```text
interface Pdf3DSurfaceMaterial {
  lighting: boolean;
  ambient: Pdf3DVector3;
  diffuse: Pdf3DVector3;
  specular: Pdf3DVector3;
  emissive: Pdf3DVector3;
  reflectivity: number;
  opacity: number;
}
```

### Pdf3DTextureImage

```text
interface Pdf3DTextureImage {
  width: number;
  height: number;
  rgba: Uint8Array;
}
```

### Pdf3DTextureLayer

```text
interface Pdf3DTextureLayer {
  channel: number;
  textureName: string;
  image: Pdf3DTextureImage;
  intensity: number;
  blendFunction: 0 | 1 | 2 | 3;
  blendSource: 0 | 1;
  blendConstant: number;
  textureMode: 0 | 1 | 2 | 3 | 4;
  textureTransform: Pdf3DMatrix4;
  wrapTransform: Pdf3DMatrix4;
  repeat: number;
  componentMask?: number;
  blendColor?: [number, number, number, number];
  prcTextureFunction?: 2 | 3 | 4 | 5;
  wrapModes?: [number, number];
}
```

### Pdf3DRenderPass

```text
interface Pdf3DRenderPass {
  material: Pdf3DSurfaceMaterial;
  alphaReference: number;
  alphaCompare: number;
  frameBufferBlend: number;
  alphaTextureChannels: number;
  layers: Pdf3DTextureLayer[];
}
```

### Pdf3DLightSource

```text
interface Pdf3DLightSource {
  name: string;
  nodeName: string;
  type: 'ambient' | 'directional' | 'point' | 'spot';
  enabled: boolean;
  specular: boolean;
  color: Pdf3DVector3;
  ambientColor?: Pdf3DVector3;
  diffuseColor?: Pdf3DVector3;
  emissiveColor?: Pdf3DVector3;
  specularColor?: Pdf3DVector3;
  attenuation: Pdf3DVector3;
  spotAngle: number;
  spotExponent?: number;
  intensity: number;
}
```

### Pdf3DClippingPlane

```text
interface Pdf3DClippingPlane {
  point: Pdf3DVector3;
  normal: Pdf3DVector3;
}
```

### Pdf3DMeasurement

```text
interface Pdf3DMeasurement {
  sourceUnits: number;
  metres: number | null;
}
```

### Pdf3DPoster

```text
interface Pdf3DPoster {
  width: number;
  height: number;
  content: string; // PDF appearance-stream operators in a local [0,width] x [0,height] box.
  resources?: string;
}
```

### U3dMetadataEntry

```text
interface U3dMetadataEntry {
  attributes: number;
  key: string;
  value: string | Uint8Array;
}
```

### U3dBlock

```text
interface U3dBlock {
  type: number;
  data: Uint8Array;
  metadata: U3dMetadataEntry[];
  offset: number;
  byteLength: number;
}
```

### U3dHeader

```text
interface U3dHeader {
  majorVersion: number;
  minorVersion: number;
  profile: number;
  declarationSize: number;
  fileSize: number;
  characterEncoding: 106;
  unitsInMeters: number | null;
}
```

### U3dDecodeOptions

```text
interface U3dDecodeOptions {
  resolveExternalTexture?: (urls: readonly string[], textureName: string, imageIndex: number) => Uint8Array;
}
```

### U3dModifierChain

```text
interface U3dModifierChain {
  name: string;
  chainType: 0 | 1 | 2;
  boundingSphere?: Pdf3DBoundingSphere;
  boundingBox?: Pdf3DBoundingBox;
  modifierBlocks: U3dBlock[];
}
```

### U3dViewTextureLayer

```text
interface U3dViewTextureLayer {
  textureName: string;
  blend: number;
  rotation: number;
  location: [number, number];
  registration: [number, number];
  scale: [number, number];
}
```

## Referenced definitions (no direct import)

### Pdf3DSceneGeometry (local to calculatePdf3DSceneBounds)

```text
interface Pdf3DSceneGeometry {
  nodes: Pdf3DSceneNode[];
  primitives: Pdf3DPrimitive[];
}
```

### Pdf3DNodeBase (local to Pdf3DGroupNode)

```text
interface Pdf3DNodeBase {
  name: string;
  parents: Pdf3DParentTransform[];
  sourceBlockOffset: number;
}
```
