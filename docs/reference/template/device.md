---
type: reference
title: "Device and halftone definitions"
description: "Apply deviceParams on a frame."
package_version: "1.0.3"
---

# Device and halftone definitions

Apply deviceParams on a frame. Keep transfer functions, screen choices and overprint flags together when checking print output.

[Usage guide](../../advanced/paint.md) · [Import rules](../lookup.md)

## Referenced definitions (no direct import)

### BlendModeDef

```text
type BlendModeDef = 'normal' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten' | 'color-dodge' | 'color-burn' | 'hard-light' | 'soft-light' | 'difference' | 'exclusion' | 'hue' | 'saturation' | 'color' | 'luminosity';
```

### OverprintModeDef

```text
type OverprintModeDef = 0 | 1;
```

### RenderingIntentDef

```text
// PDF color rendering intent (ExtGState /RI).
type RenderingIntentDef = 'AbsoluteColorimetric' | 'RelativeColorimetric' | 'Saturation' | 'Perceptual';
```

### DeviceParamsDef

```text
// Device print-production graphics-state parameters (PDF ExtGState /TR /BG /UCR /HT). These affect device color separation, not the on-screen page.
interface DeviceParamsDef {
  /** /TR transfer function: 'Identity', 'Default', a single calculator function applied to every colorant, or an array of four per-colorant functions. */
  transferFunction?: 'Identity' | 'Default' | TransferFunctionDef | TransferFunctionDef[];
  /** /BG black-generation function, or 'Default' (from /BG2) for the device default. */
  blackGeneration?: 'Default' | CalculatorFunctionDef;
  /** /UCR undercolor-removal function, or 'Default' (from /UCR2) for the device default. */
  undercolorRemoval?: 'Default' | CalculatorFunctionDef;
  /** /HT halftone: 'Default' or a type-1 halftone screen. */
  halftone?: 'Default' | HalftoneDef;
  /** PDF 2.0 halftone origin (/HTO) in device-space pixels. */
  halftoneOrigin?: [number, number];
  /** PDF 2.0 black-point compensation control (/UseBlackPtComp). */
  useBlackPointCompensation?: 'on' | 'off' | 'default';
  flatness?: number;
  smoothness?: number;
  strokeAdjustment?: boolean;
}
```

### TransferFunctionDef

```text
type TransferFunctionDef = CalculatorFunctionDef | PdfFunctionDef;
```

### CalculatorFunctionDef

```text
// A PostScript calculator function (FunctionType 4), e.g. '{ 1 exch sub }'.
interface CalculatorFunctionDef {
  expression: string;
}
```

### HalftoneDef

```text
type HalftoneDef = HalftoneScreenDef | HalftoneThresholdDef | HalftoneAngledDef | HalftoneThreshold16Def | HalftoneCollectionDef;
```

### SampledFunctionDef

```text
interface SampledFunctionDef {
  /** FunctionType 0 sample grid dimensions for x and y. */
  size: [number, number];
  /** Raw sample precision used in the PDF stream. */
  bitsPerSample: 1 | 2 | 4 | 8 | 12 | 16 | 24 | 32;
  /** Output range pairs. RGB shadings use [0,1,0,1,0,1]. */
  range: [number, number, number, number, number, number];
  /** Sample values in x-major order, three values per grid point. */
  samples: number[];
  /** Optional FunctionType 0 Encode array. */
  encode?: [number, number, number, number];
  /** Optional FunctionType 0 Decode array. */
  decode?: [number, number, number, number, number, number];
}
```

### HalftoneScreenDef

```text
// A type-1 halftone screen (PDF /HT). Type-1 spot-function halftone screen.
interface HalftoneScreenDef {
  type?: 1;
  frequency: number;
  angle: number;
  /** A predefined spot-function name (e.g. 'Round'), or a calculator function taking (x, y) in [-1, 1] to a value in [-1, 1]. */
  spotFunction: string | CalculatorFunctionDef;
  /** Requests the high-precision screen construction algorithm. */
  accurateScreens?: boolean;
  /** Optional /TransferFunction applied during halftoning: 'Identity' or a function. */
  transferFunction?: 'Identity' | TransferFunctionDef;
}
```

### HalftoneThresholdDef

```text
// Type-6 threshold-array halftone (Width×Height bytes).
interface HalftoneThresholdDef {
  type: 6;
  width: number;
  height: number;
  /** Width×Height threshold bytes (0-255), row-major. */
  thresholds: number[];
  /** Optional /TransferFunction applied during halftoning: 'Identity' or a function. */
  transferFunction?: 'Identity' | TransferFunctionDef;
}
```

### HalftoneAngledDef

```text
// Type-10 angled threshold halftone (Xsquare/Ysquare cells).
interface HalftoneAngledDef {
  type: 10;
  xsquare: number;
  ysquare: number;
  /** (Xsquare²+Ysquare²) threshold bytes (0-255). */
  thresholds: number[];
  /** Optional /TransferFunction applied during halftoning: 'Identity' or a function. */
  transferFunction?: 'Identity' | TransferFunctionDef;
}
```

### HalftoneThreshold16Def

```text
// Type-16 threshold halftone with 16-bit thresholds and optional second rectangle.
interface HalftoneThreshold16Def {
  type: 16;
  width: number;
  height: number;
  width2?: number;
  height2?: number;
  /** 16-bit threshold values (Width×Height, plus Width2×Height2 when present). */
  thresholds: number[];
  /** Optional /TransferFunction applied during halftoning: 'Identity' or a function. */
  transferFunction?: 'Identity' | TransferFunctionDef;
}
```

### HalftoneCollectionDef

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
