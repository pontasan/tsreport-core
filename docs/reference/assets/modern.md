---
type: reference
title: "WebP, AVIF and raster decoders"
description: "parseWebpInfo, parseAvifInfo, decodeWebp, decodeAvif and RasterImageDecoder."
package_version: "1.4.0"
---

# WebP, AVIF and raster decoders

Metadata parsing needs no external decoder. For `decodeWebp`, `decodeAvif` and `createNodeExternalRasterImageDecoder`, import from `tsreport-core/node` and install the optional `sharp` package. Use the root entry for metadata and the pure decoder in browser bundles. The default PDF raster decoder handles PNG. Inject a decoder per export for WebP or AVIF. extractPrimaryAv1Payload always throws.

[`tsreport-core`](../lookup.md) · [Choose a decoder or compression wrapper](../../advanced/codecs.md)

## Runtime exports

### parseWebpInfo

```text
// Parse WebP container / bitstream headers (pure TypeScript). Supports lossy (VP8), lossless (VP8L) and extended (VP8X) layouts.
function parseWebpInfo(data: Uint8Array): WebpInfo;
```

### decodeWebp

```text
// Decode a WebP image into RGBA via an external decoder (Node runtime with the optional "sharp" package installed)
function decodeWebp(data: Uint8Array): DecodedImage;
```

### parseAvifInfo

```text
// Parse AVIF (ISOBMFF) structure metadata: dimensions from the ispe property, bit depth from av1C, alpha presence from auxC, and CICP from the colr(nclx) property. Pure TypeScript.
function parseAvifInfo(data: Uint8Array): AvifInfo;
```

### decodeAvif

```text
// Decode an AVIF as RGBA 8-bit
function decodeAvif(data: Uint8Array, options?: AvifDecodeOptions): DecodedAvifImage;
```

### extractPrimaryAv1Payload

```text
// Always throws in this build.
function extractPrimaryAv1Payload(_data: Uint8Array): Uint8Array;
```

### createPureRasterImageDecoder

```text
function createPureRasterImageDecoder(): RasterImageDecoder;
```

### createNodeExternalRasterImageDecoder

```text
function createNodeExternalRasterImageDecoder(): RasterImageDecoder;
```

### getDefaultRasterImageDecoder

```text
function getDefaultRasterImageDecoder(): RasterImageDecoder;
```

### setDefaultRasterImageDecoder

```text
// Replace the process-wide default raster decoder used by PdfBackend when PdfBackendOptions.rasterImageDecoder is not specified.
function setDefaultRasterImageDecoder(decoder: RasterImageDecoder | null): void;
```

## Type-only exports

### WebpInfo

```text
// WebP image info
interface WebpInfo {
  width: number;
  height: number;
  hasAlpha: boolean;
  format: 'VP8' | 'VP8L' | 'VP8X';
}
```

### DecodedImage

```text
// Decoded image
interface DecodedImage {
  width: number;
  height: number;
  pixels: Uint8Array;
  iccProfile?: Uint8Array;
}
```

### AvifInfo

```text
interface AvifInfo {
  width: number;
  height: number;
  hasAlpha: boolean;
  bitDepth?: number;
  cicp?: AvifCicpInfo;
  iccProfile?: Uint8Array;
  exif?: Uint8Array;
  xmp?: Uint8Array;
  clli?: AvifContentLightLevelInfo;
  mdcv?: AvifMasteringDisplayColorVolumeInfo;
  hasGainMap?: boolean;
  isAnimated?: boolean;
  frameCount?: number;
  durationInTimescale?: number;
  durationTimescale?: number;
  durationSeconds?: number;
}
```

### AvifDecodeOptions

```text
interface AvifDecodeOptions {
  frameIndex?: number;
  gainMapHdrHeadroom?: number;
  applyTransferCharacteristics?: boolean;
  outputTransferCharacteristics?: number;
}
```

### AvifCicpInfo

```text
interface AvifCicpInfo {
  colorPrimaries?: number;
  transferCharacteristics?: number;
  matrixCoefficients?: number;
  colorRange?: number;
}
```

### AvifContentLightLevelInfo

```text
interface AvifContentLightLevelInfo {
  maxContentLightLevel: number;
  maxPicAverageLightLevel: number;
}
```

### AvifMasteringDisplayColorVolumeInfo

```text
interface AvifMasteringDisplayColorVolumeInfo {
  displayPrimariesX: [number, number, number];
  displayPrimariesY: [number, number, number];
  whitePointX: number;
  whitePointY: number;
  maxDisplayMasteringLuminance: number;
  minDisplayMasteringLuminance: number;
}
```

### DecodedAvifImage

```text
interface DecodedAvifImage extends DecodedImage {
  cicp?: AvifCicpInfo;
  iccProfile?: Uint8Array;
  exif?: Uint8Array;
  xmp?: Uint8Array;
  clli?: AvifContentLightLevelInfo;
  mdcv?: AvifMasteringDisplayColorVolumeInfo;
  hasGainMap?: boolean;
}
```

### RasterImageDecoder

```text
// Raster decoder port used by the PDF backend. Implementations are swappable, e.g. pure TypeScript / Node external / Browser native.
interface RasterImageDecoder {
  decodeRgba(data: Uint8Array, format: RasterDecodableFormat): DecodedRgbaImage;
}
```

### RasterDecodableFormat

```text
type RasterDecodableFormat = DecodableRasterImageFormat;
```

### DecodedRgbaImage

```text
interface DecodedRgbaImage {
  width: number;
  height: number;
  pixels: Uint8Array;
}
```

## Referenced definitions (no direct import)

### DecodableRasterImageFormat (local to RasterDecodableFormat)

```text
type DecodableRasterImageFormat = Exclude<RasterImageFormat, 'jpeg'>;
```

### RasterImageFormat (local to DecodableRasterImageFormat)

```text
type RasterImageFormat = 'jpeg' | 'png' | 'webp' | 'avif';
```
