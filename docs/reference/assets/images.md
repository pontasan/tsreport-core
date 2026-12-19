---
type: reference
title: "Image inspection, PNG, JPEG and JBIG2"
description: "Detect the format before calling a format-specific parser."
package_version: "1.0.3"
---

# Image inspection, PNG, JPEG and JBIG2

Detect the format before calling a format-specific parser. Choose samples for component-preserving workflows or RGBA for display. Keep any JBIG2 globals with the corresponding stream.

[Usage guide](../../advanced/codecs.md) · [Import rules](../lookup.md)

## Runtime exports

### detectImageFormat

```text
// Detect the image format from the binary data's magic bytes
function detectImageFormat(data: Uint8Array): ImageFormat;
```

### normalizeImageData

```text
// Normalize image data (string | Uint8Array) into a Uint8Array - Uint8Array: returned as-is - data URI ("data:image/...;base64,..."): decode the base64 part - base64 string: decode
function normalizeImageData(source: string | Uint8Array): Uint8Array;
```

### decodeBase64

```text
// Decode a base64 string into a Uint8Array
function decodeBase64(base64: string): Uint8Array;
```

### getImageDimensions

```text
// Fast extraction of pixel dimensions from JPEG/PNG headers. Returns null for SVG and unknown formats.
function getImageDimensions(data: Uint8Array): {
  width: number;
  height: number;
} | null;
```

### parseJpegInfo

```text
// Extract header info from JPEG data
function parseJpegInfo(data: Uint8Array): JpegInfo;
```

### parsePngInfo

```text
// Parse PNG structure: IHDR fields, PLTE / tRNS payloads, and the concatenated IDAT stream. Validates chunk CRCs and IHDR constraints.
function parsePngInfo(data: Uint8Array): PngInfo;
```

### decompressPng

```text
// Legacy API compatibility: decode the result of parsePngInfo into RGBA 8-bit
function decompressPng(info: PngInfo): Uint8Array;
```

### decodePng

```text
// Decode a PNG into RGBA 8-bit pixels. Full spec coverage: bit depths 1/2/4/8/16, color types 0/2/3/4/6, tRNS transparency, and Adam7 interlacing.
function decodePng(data: Uint8Array): DecodedPngImage;
```

### decodeJpegSamples

```text
function decodeJpegSamples(data: Uint8Array, colorTransform?: 0 | 1, rows?: SampleRows): DecodedJpegSamples;
```

### decodeJpegToRgba

```text
function decodeJpegToRgba(data: Uint8Array, decode?: number[], colorTransform?: 0 | 1): DecodedJpeg;
```

### decodeJpegToRgbaWithSamples

```text
function decodeJpegToRgbaWithSamples(data: Uint8Array, decode?: number[], colorTransform?: 0 | 1): DecodedJpegWithSamples;
```

### decodeJbig2

```text
// Decode a PDF-style single-page JBIG2 stream.
function decodeJbig2(data: Uint8Array, globals?: Uint8Array | null): Jbig2Image;
```

### decodeJbig2Pages

```text
// Decode every page in a standalone or embedded JBIG2 stream.
function decodeJbig2Pages(data: Uint8Array, globals?: Uint8Array | null): Jbig2Image[];
```

## Type-only exports

### ImageFormat

```text
// Image utilities Image format detection, base64/data URI → Uint8Array conversion Image format
type ImageFormat = 'jpeg' | 'png' | 'svg' | 'webp' | 'avif' | 'jpx' | 'jbig2' | 'unknown';
```

### JpegInfo

```text
// JPEG header parser Extracts width/height/components from the SOF marker. Does not perform decoding itself (PDF passes JPEG through via DCTDecode). JPEG image info
interface JpegInfo {
  width: number;
  height: number;
  components: number;
  bitsPerComponent: number;
  isAdobeCMYK: boolean;
}
```

### PngInfo

```text
// PNG image info
interface PngInfo {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  interlace: number;
  palette: Uint8Array | null;
  tRNS: Uint8Array | null;
  idatData: Uint8Array;
  sourceData: Uint8Array;
}
```

### DecodedPngImage

```text
interface DecodedPngImage {
  width: number;
  height: number;
  pixels: Uint8Array;
}
```

### DecodedJpeg

```text
interface DecodedJpeg {
  width: number;
  height: number;
  bitDepth: number;
  rgba: Uint8Array;
}
```

### DecodedJpegSamples

```text
interface DecodedJpegSamples {
  width: number;
  height: number;
  bitDepth: number;
  componentCount: number;
  samples: Uint8Array | Uint16Array;
}
```

### DecodedJpegWithSamples

```text
interface DecodedJpegWithSamples extends DecodedJpeg {
  componentCount: number;
  samples: Uint8Array | Uint16Array;
}
```

### Jbig2Image

```text
interface Jbig2Image {
  pageAssociation: number;
  width: number;
  height: number;
  /** 1 byte per pixel: 1 = black */
  pixels: Uint8Array;
  profiles: readonly number[];
  comments: readonly Jbig2Comment[];
}
```

### Jbig2Comment

```text
interface Jbig2Comment {
  readonly pageAssociation: number;
  readonly segmentNumber: number;
  readonly values: Readonly<Record<string, string>>;
}
```

## Referenced definitions (no direct import)

### SampleRows

```text
interface SampleRows {
  start: number;
  end: number;
}
```
