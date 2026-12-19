---
type: reference
title: "Resolved device state"
description: "RenderDeviceParams, transfer functions and render halftones."
package_version: "1.0.4"
---

# Resolved device state

Preserve parameters on the originating group. Validate them before rasterizing. For templates use FrameDef.deviceParams.

[Nested types](../lookup.md) · [Check print colors, compositing and output profiles](../../advanced/paint.md)

## Referenced definitions (no direct import)

### RenderDeviceParams (local to RenderGroup)

```text
// Device print-production graphics-state parameters (PDF ExtGState /TR /BG /UCR /HT). These affect device color separation, not the on-screen page.
interface RenderDeviceParams {
  transferFunction?: 'Identity' | 'Default' | RenderTransferFunction | RenderTransferFunction[]; // /TR transfer function: 'Identity', 'Default', a single calculator function applied to every colorant, or an array of four per-colorant functions.
  blackGeneration?: 'Default' | RenderCalculatorFunction; // /BG black-generation function, or 'Default' (from /BG2) for the device default.
  undercolorRemoval?: 'Default' | RenderCalculatorFunction; // /UCR undercolor-removal function, or 'Default' (from /UCR2) for the device default.
  halftone?: 'Default' | RenderHalftone; // /HT halftone: 'Default' or a type-1 halftone screen.
  halftoneOrigin?: [number, number]; // PDF 2.0 halftone origin (/HTO) in device-space pixels.
  useBlackPointCompensation?: 'on' | 'off' | 'default'; // PDF 2.0 black-point compensation control (/UseBlackPtComp).
  flatness?: number; // Flatness tolerance (/FL).
  smoothness?: number; // Smoothness tolerance (/SM).
  strokeAdjustment?: boolean; // Automatic stroke adjustment (/SA).
}
```

### RenderTransferFunction (local to RenderBackend)

```text
type RenderTransferFunction = RenderCalculatorFunction | PdfFunctionDef;
```

### RenderCalculatorFunction (local to RenderDeviceParams)

```text
// A PostScript calculator function (FunctionType 4) mapping one 0..1 input to one 0..1 output.
interface RenderCalculatorFunction {
  expression: string; // PostScript body, e.g. '{ 1 exch sub }' for an inverting transfer curve.
}
```

### RenderHalftone (local to RenderDeviceParams)

```text
type RenderHalftone = RenderHalftoneScreen | RenderHalftoneThreshold | RenderHalftoneAngled | RenderHalftoneThreshold16 | RenderHalftoneCollection;
```

### RenderHalftoneScreen (local to RenderHalftone)

```text
// A type-1 halftone screen (PDF /HT, ISO 32000 §10.6.5.2). Type-1 spot-function halftone screen.
interface RenderHalftoneScreen {
  type?: 1;
  frequency: number; // Screen frequency in halftone cells per inch.
  angle: number; // Screen angle in degrees.
  spotFunction: string | RenderCalculatorFunction; // A predefined spot-function name (e.g. 'Round', 'Ellipse', 'Line', 'Diamond'), or a calculator function taking (x, y) in [-1, 1] to [-1, 1].
  accurateScreens?: boolean; // Requests the high-precision screen construction algorithm.
  transferFunction?: 'Identity' | RenderTransferFunction; // Optional /TransferFunction applied during halftoning: 'Identity' or a function.
}
```

### RenderHalftoneThreshold (local to RenderHalftone)

```text
// Type-6 threshold-array halftone (Width×Height bytes).
interface RenderHalftoneThreshold {
  type: 6;
  width: number;
  height: number;
  thresholds: number[];
  transferFunction?: 'Identity' | RenderTransferFunction; // Optional /TransferFunction applied during halftoning: 'Identity' or a function.
}
```

### RenderHalftoneAngled (local to RenderHalftone)

```text
// Type-10 angled threshold halftone (Xsquare/Ysquare cells).
interface RenderHalftoneAngled {
  type: 10;
  xsquare: number;
  ysquare: number;
  thresholds: number[];
  transferFunction?: 'Identity' | RenderTransferFunction; // Optional /TransferFunction applied during halftoning: 'Identity' or a function.
}
```

### RenderHalftoneThreshold16 (local to RenderHalftone)

```text
// Type-16 threshold halftone with 16-bit thresholds and optional second rectangle.
interface RenderHalftoneThreshold16 {
  type: 16;
  width: number;
  height: number;
  width2?: number;
  height2?: number;
  thresholds: number[];
  transferFunction?: 'Identity' | RenderTransferFunction; // Optional /TransferFunction applied during halftoning: 'Identity' or a function.
}
```

### RenderHalftoneCollection (local to RenderHalftone)

```text
// Type-5 halftone: a per-colorant collection (Cyan/Magenta/.../Default).
interface RenderHalftoneCollection {
  type: 5;
  halftones: Array<{
    colorant: string;
    halftone: RenderHalftoneScreen | RenderHalftoneThreshold | RenderHalftoneAngled | RenderHalftoneThreshold16;
  }>;
}
```

## Referenced contracts

* [PdfFunctionDef](../template/colors.md)
