---
type: reference
title: "Device and halftone definitions"
description: "Frame deviceParams, blend modes, transfer functions and halftones."
package_version: "1.1.0"
---

# Device and halftone definitions

Use FrameDef.deviceParams for device operations. Set blendMode and overprint flags on the element. Derive these types through their owning fields.

[Nested types](../lookup.md) · [Check print colors, compositing and output profiles](../../advanced/paint.md)

## Referenced definitions (no direct import)

### BlendModeDef (local to ElementBase)

```text
type BlendModeDef = 'normal' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten' | 'color-dodge' | 'color-burn' | 'hard-light' | 'soft-light' | 'difference' | 'exclusion' | 'hue' | 'saturation' | 'color' | 'luminosity';
```

### OverprintModeDef (local to ElementBase)

```text
type OverprintModeDef = 0 | 1;
```

### RenderingIntentDef (local to ElementBase)

```text
// PDF color rendering intent (ExtGState /RI).
type RenderingIntentDef = 'AbsoluteColorimetric' | 'RelativeColorimetric' | 'Saturation' | 'Perceptual';
```

### DeviceParamsDef (local to FrameDef)

```text
// Device print-production graphics-state parameters (PDF ExtGState /TR /BG /UCR /HT). These affect device color separation, not the on-screen page.
interface DeviceParamsDef {
  transferFunction?: 'Identity' | 'Default' | TransferFunctionDef | TransferFunctionDef[]; // /TR transfer function: 'Identity', 'Default', a single calculator function applied to every colorant, or an array of four per-colorant functions.
  blackGeneration?: 'Default' | CalculatorFunctionDef; // /BG black-generation function, or 'Default' (from /BG2) for the device default.
  undercolorRemoval?: 'Default' | CalculatorFunctionDef; // /UCR undercolor-removal function, or 'Default' (from /UCR2) for the device default.
  halftone?: 'Default' | HalftoneDef; // /HT halftone: 'Default' or a type-1 halftone screen.
  halftoneOrigin?: [number, number]; // PDF 2.0 halftone origin (/HTO) in device-space pixels.
  useBlackPointCompensation?: 'on' | 'off' | 'default'; // PDF 2.0 black-point compensation control (/UseBlackPtComp).
  flatness?: number;
  smoothness?: number;
  strokeAdjustment?: boolean;
}
```

### TransferFunctionDef (local to FrameSoftMaskDef)

```text
type TransferFunctionDef = CalculatorFunctionDef | PdfFunctionDef;
```

### CalculatorFunctionDef (local to DeviceParamsDef)

```text
// A PostScript calculator function (FunctionType 4), e.g. '{ 1 exch sub }'.
interface CalculatorFunctionDef {
  expression: string;
}
```

### HalftoneDef (local to DeviceParamsDef)

```text
type HalftoneDef = HalftoneScreenDef | HalftoneThresholdDef | HalftoneAngledDef | HalftoneThreshold16Def | HalftoneCollectionDef;
```

### SampledFunctionDef (local to SampledFunctionShadingDef)

```text
interface SampledFunctionDef {
  size: [number, number]; // FunctionType 0 sample grid dimensions for x and y.
  bitsPerSample: 1 | 2 | 4 | 8 | 12 | 16 | 24 | 32; // Raw sample precision used in the PDF stream.
  range: [number, number, number, number, number, number]; // Output range pairs. RGB shadings use [0,1,0,1,0,1].
  samples: number[]; // Sample values in x-major order, three values per grid point.
  encode?: [number, number, number, number]; // Optional FunctionType 0 Encode array.
  decode?: [number, number, number, number, number, number]; // Optional FunctionType 0 Decode array.
}
```

### HalftoneScreenDef (local to HalftoneDef)

```text
// A type-1 halftone screen (PDF /HT). Type-1 spot-function halftone screen.
interface HalftoneScreenDef {
  type?: 1;
  frequency: number;
  angle: number;
  spotFunction: string | CalculatorFunctionDef; // A predefined spot-function name (e.g. 'Round'), or a calculator function taking (x, y) in [-1, 1] to a value in [-1, 1].
  accurateScreens?: boolean; // Requests the high-precision screen construction algorithm.
  transferFunction?: 'Identity' | TransferFunctionDef; // Optional /TransferFunction applied during halftoning: 'Identity' or a function.
}
```

### HalftoneThresholdDef (local to HalftoneDef)

```text
// Type-6 threshold-array halftone (Width×Height bytes).
interface HalftoneThresholdDef {
  type: 6;
  width: number;
  height: number;
  thresholds: number[]; // Width×Height threshold bytes (0-255), row-major.
  transferFunction?: 'Identity' | TransferFunctionDef; // Optional /TransferFunction applied during halftoning: 'Identity' or a function.
}
```

### HalftoneAngledDef (local to HalftoneDef)

```text
// Type-10 angled threshold halftone (Xsquare/Ysquare cells).
interface HalftoneAngledDef {
  type: 10;
  xsquare: number;
  ysquare: number;
  thresholds: number[]; // (Xsquare²+Ysquare²) threshold bytes (0-255).
  transferFunction?: 'Identity' | TransferFunctionDef; // Optional /TransferFunction applied during halftoning: 'Identity' or a function.
}
```

### HalftoneThreshold16Def (local to HalftoneDef)

```text
// Type-16 threshold halftone with 16-bit thresholds and optional second rectangle.
interface HalftoneThreshold16Def {
  type: 16;
  width: number;
  height: number;
  width2?: number;
  height2?: number;
  thresholds: number[]; // 16-bit threshold values (Width×Height, plus Width2×Height2 when present).
  transferFunction?: 'Identity' | TransferFunctionDef; // Optional /TransferFunction applied during halftoning: 'Identity' or a function.
}
```

### HalftoneCollectionDef (local to HalftoneDef)

```text
// Type-5 halftone: a per-colorant collection (Cyan/Magenta/.../Default).
interface HalftoneCollectionDef {
  type: 5;
  halftones: Array<{
    colorant: string;
    halftone: HalftoneScreenDef | HalftoneThresholdDef | HalftoneAngledDef | HalftoneThreshold16Def;
  }>;
}
```

## Referenced contracts

* [PdfFunctionDef](colors.md)
