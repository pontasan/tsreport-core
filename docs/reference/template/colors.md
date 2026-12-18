---
type: reference
title: "PDF color spaces and native shading"
description: "Match the number of tint components to the colorants."
package_version: "1.0.1"
---

# PDF color spaces and native shading

Match the number of tint components to the colorants. Retain the alternate space and tint transform for previews. Use native shading dictionaries only when their function and coordinate domains are known.

[Usage guide](../../advanced/paint.md) · [Import rules](../lookup.md)

## Type-only exports

### PdfFunctionDef

```text
// Serializable PDF function used by process/spot color models.
type PdfFunctionDef = {
  functionType: 0;
  domain: number[];
  range: number[];
  size: number[];
  bitsPerSample: 1 | 2 | 4 | 8 | 12 | 16 | 24 | 32;
  order: 1 | 3;
  encode: number[];
  decode: number[];
  data: Uint8Array;
} | {
  functionType: 2;
  domain: [number, number];
  range?: number[];
  c0: number[];
  c1: number[];
  exponent: number;
} | {
  functionType: 3;
  domain: [number, number];
  range?: number[];
  functions: PdfFunctionDef[];
  bounds: number[];
  encode: number[];
} | {
  functionType: 4;
  domain: number[];
  range: number[];
  expression: string;
};
```

### PdfProcessColorSpaceDef

```text
type PdfProcessColorSpaceDef = {
  kind: 'gray';
} | {
  kind: 'rgb';
} | {
  kind: 'cmyk';
} | {
  kind: 'calgray';
  whitePoint: [number, number, number];
  blackPoint: [number, number, number];
  gamma: number;
} | {
  kind: 'calrgb';
  whitePoint: [number, number, number];
  blackPoint: [number, number, number];
  gamma: [number, number, number];
  matrix: [number, number, number, number, number, number, number, number, number];
} | {
  kind: 'lab';
  whitePoint: [number, number, number];
  blackPoint: [number, number, number];
  range: [number, number, number, number];
} | {
  kind: 'icc';
  components: 1 | 3 | 4;
  range: number[];
  profile: Uint8Array;
};
```

### PdfSeparationColorSpaceDef

```text
interface PdfSeparationColorSpaceDef {
  kind: 'separation';
  name: string;
  alternate: PdfProcessColorSpaceDef;
  tintTransform: PdfFunctionDef;
}
```

### PdfDeviceNProcessDef

```text
interface PdfDeviceNProcessDef {
  colorSpace: PdfProcessColorSpaceDef;
  components: string[];
}
```

### PdfDeviceNMixingHintsDef

```text
interface PdfDeviceNMixingHintsDef {
  solidities: Record<string, number>;
  printingOrder: string[];
  dotGain: Record<string, PdfFunctionDef>;
}
```

### PdfDeviceNColorSpaceDef

```text
interface PdfDeviceNColorSpaceDef {
  kind: 'deviceN';
  names: string[];
  alternate: PdfProcessColorSpaceDef;
  tintTransform: PdfFunctionDef;
  subtype: 'DeviceN' | 'NChannel';
  colorants: Record<string, PdfSeparationColorSpaceDef>;
  process?: PdfDeviceNProcessDef;
  mixingHints?: PdfDeviceNMixingHintsDef;
}
```

### PdfIndexedColorSpaceDef

```text
interface PdfIndexedColorSpaceDef {
  kind: 'indexed';
  base: PdfProcessColorSpaceDef | PdfSeparationColorSpaceDef | PdfDeviceNColorSpaceDef;
  high: number;
  lookup: Uint8Array;
}
```

### PdfShadingColorSpaceDef

```text
type PdfShadingColorSpaceDef = PdfProcessColorSpaceDef | PdfSeparationColorSpaceDef | PdfDeviceNColorSpaceDef | PdfIndexedColorSpaceDef;
```

### PdfSpecialColorDef

```text
// A Separation/DeviceN value with an independently computed display color.
interface PdfSpecialColorDef {
  type: 'pdfSpecialColor';
  colorSpace: PdfSeparationColorSpaceDef | PdfDeviceNColorSpaceDef;
  components: number[];
  displayColor: string;
}
```

### PdfAxialRadialShadingDef

```text
interface PdfAxialRadialShadingDef {
  domain: [number, number];
  extend: [boolean, boolean];
  functions?: PdfFunctionDef[];
  colorSpace?: PdfShadingColorSpaceDef;
  background?: number[];
  bbox?: [number, number, number, number];
  antiAlias?: boolean;
  native?: PdfNativeAxialRadialShadingDef;
}
```

### PdfNativeAxialRadialShadingDef

```text
interface PdfNativeAxialRadialShadingDef {
  shadingType: 2 | 3;
  coords: [number, number, number, number] | [number, number, number, number, number, number];
  /** Shading-pattern coordinates to element-local top-down coordinates. */
  patternMatrix: [number, number, number, number, number, number];
  bbox?: [number, number, number, number];
  paintOperator: 'pattern' | 'sh';
}
```

### PdfMeshShadingDef

```text
interface PdfMeshShadingDef {
  background?: number[];
  bbox?: [number, number, number, number];
  antiAlias?: boolean;
  native?: PdfNativeMeshShadingDef;
  nativeFunction?: PdfNativeFunctionShadingDef;
}
```

### PdfNativeMeshShadingDef

```text
// Normative source representation retained for lossless PDF mesh re-emission.
interface PdfNativeMeshShadingDef {
  shadingType: 4 | 5 | 6 | 7;
  bitsPerCoordinate: 1 | 2 | 4 | 8 | 12 | 16 | 24 | 32;
  bitsPerComponent: 1 | 2 | 4 | 8 | 12 | 16;
  bitsPerFlag?: 2 | 4 | 8;
  verticesPerRow?: number;
  decode: number[];
  functions?: PdfFunctionDef[];
  colorSpace: PdfShadingColorSpaceDef;
  data: Uint8Array;
  /** Shading coordinates to element-local top-down coordinates. */
  matrix: [number, number, number, number, number, number];
  /** Background components in the retained color space. */
  background?: number[];
  bbox?: [number, number, number, number];
  antiAlias?: boolean;
}
```

### PdfNativeFunctionShadingDef

```text
// Normative source representation retained for lossless Type 1 shading re-emission.
interface PdfNativeFunctionShadingDef {
  domain: [number, number, number, number];
  matrix: [number, number, number, number, number, number];
  /** Shading-pattern coordinates to element-local top-down coordinates. */
  patternMatrix: [number, number, number, number, number, number];
  functions: PdfFunctionDef[];
  colorSpace: PdfShadingColorSpaceDef;
  background?: number[];
  bbox?: [number, number, number, number];
  antiAlias?: boolean;
  paintOperator: 'pattern' | 'sh';
}
```
