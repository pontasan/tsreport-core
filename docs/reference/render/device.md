---
type: reference
title: "Resolved device state"
description: "Keep device settings on their originating group and validate before rasterizing."
package_version: "1.0.3"
---

# Resolved device state

Keep device settings on their originating group and validate before rasterizing. These are render-tree shapes.

[Usage guide](../../advanced/paint.md) · [Import rules](../lookup.md)

## Referenced definitions (no direct import)

### RenderDeviceParams

```text
// Device print-production graphics-state parameters (PDF ExtGState /TR /BG /UCR /HT). These affect device color separation, not the on-screen page.
interface RenderDeviceParams {
  /** /TR transfer function: 'Identity', 'Default', a single calculator function applied to every colorant, or an array of four per-colorant functions. */
  transferFunction?: 'Identity' | 'Default' | RenderTransferFunction | RenderTransferFunction[];
  /** /BG black-generation function, or 'Default' (from /BG2) for the device default. */
  blackGeneration?: 'Default' | RenderCalculatorFunction;
  /** /UCR undercolor-removal function, or 'Default' (from /UCR2) for the device default. */
  undercolorRemoval?: 'Default' | RenderCalculatorFunction;
  /** /HT halftone: 'Default' or a type-1 halftone screen. */
  halftone?: 'Default' | RenderHalftone;
  /** PDF 2.0 halftone origin (/HTO) in device-space pixels. */
  halftoneOrigin?: [number, number];
  /** PDF 2.0 black-point compensation control (/UseBlackPtComp). */
  useBlackPointCompensation?: 'on' | 'off' | 'default';
  /** Flatness tolerance (/FL). */
  flatness?: number;
  /** Smoothness tolerance (/SM). */
  smoothness?: number;
  /** Automatic stroke adjustment (/SA). */
  strokeAdjustment?: boolean;
}
```

### RenderTransferFunction

```text
type RenderTransferFunction = RenderCalculatorFunction | PdfFunctionDef;
```

### RenderCalculatorFunction

```text
// A PostScript calculator function (FunctionType 4) mapping one 0..1 input to one 0..1 output.
interface RenderCalculatorFunction {
  /** PostScript body, e.g. '{ 1 exch sub }' for an inverting transfer curve. */
  expression: string;
}
```

### RenderHalftone

```text
type RenderHalftone = RenderHalftoneScreen | RenderHalftoneThreshold | RenderHalftoneAngled | RenderHalftoneThreshold16 | RenderHalftoneCollection;
```

### RenderHalftoneScreen

```text
// A type-1 halftone screen (PDF /HT, ISO 32000 §10.6.5.2). Type-1 spot-function halftone screen.
interface RenderHalftoneScreen {
  type?: 1;
  /** Screen frequency in halftone cells per inch. */
  frequency: number;
  /** Screen angle in degrees. */
  angle: number;
  /** A predefined spot-function name (e.g. 'Round', 'Ellipse', 'Line', 'Diamond'), or a calculator function taking (x, y) in [-1, 1] to [-1, 1]. */
  spotFunction: string | RenderCalculatorFunction;
  /** Requests the high-precision screen construction algorithm. */
  accurateScreens?: boolean;
  /** Optional /TransferFunction applied during halftoning: 'Identity' or a function. */
  transferFunction?: 'Identity' | RenderTransferFunction;
}
```

### RenderHalftoneThreshold

```text
// Type-6 threshold-array halftone (Width×Height bytes).
interface RenderHalftoneThreshold {
  type: 6;
  width: number;
  height: number;
  thresholds: number[];
  /** Optional /TransferFunction applied during halftoning: 'Identity' or a function. */
  transferFunction?: 'Identity' | RenderTransferFunction;
}
```

### RenderHalftoneAngled

```text
// Type-10 angled threshold halftone (Xsquare/Ysquare cells).
interface RenderHalftoneAngled {
  type: 10;
  xsquare: number;
  ysquare: number;
  thresholds: number[];
  /** Optional /TransferFunction applied during halftoning: 'Identity' or a function. */
  transferFunction?: 'Identity' | RenderTransferFunction;
}
```

### RenderHalftoneThreshold16

```text
// Type-16 threshold halftone with 16-bit thresholds and optional second rectangle.
interface RenderHalftoneThreshold16 {
  type: 16;
  width: number;
  height: number;
  width2?: number;
  height2?: number;
  thresholds: number[];
  /** Optional /TransferFunction applied during halftoning: 'Identity' or a function. */
  transferFunction?: 'Identity' | RenderTransferFunction;
}
```

### RenderHalftoneCollection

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
