---
type: reference
title: "Media references, timing and placement"
description: "Validate the media definition, resolve URLs with the supplied bases, then resolve the temporal selection against the playback context."
package_version: "1.0.1"
---

# Media references, timing and placement

Validate the media definition, resolve URLs with the supplied bases, then resolve the temporal selection against the playback context. Compute the display rectangle using both intrinsic and target dimensions.

[Usage guide](../../advanced/spatial.md) · [Import rules](../lookup.md)

## Runtime exports

### validatePdfMediaMimeType

```text
function validatePdfMediaMimeType(value: string): void;
```

### validatePdfMediaBaseUrl

```text
function validatePdfMediaBaseUrl(value: string): void;
```

### resolvePdfMediaUrl

```text
function resolvePdfMediaUrl(reference: string, baseUrl?: string, documentUrl?: string): string;
```

### validatePdfMediaOffset

```text
function validatePdfMediaOffset(offset: PdfMediaOffset): void;
```

### validatePdfMediaDefinition

```text
function validatePdfMediaDefinition(definition: PdfMediaDefinition): void;
```

### resolvePdfMediaTemporalSelection

```text
// Resolves nested MCS begin/end selectors using ISO 32000 relative/absolute rules.
function resolvePdfMediaTemporalSelection(sections: readonly PdfMediaClipSection[], context: PdfMediaTemporalContext): PdfMediaTemporalSelection;
```

### computePdfMediaPlacement

```text
// Applies media play-parameter fit semantics to an annotation or window rectangle.
function computePdfMediaPlacement(mediaWidth: number, mediaHeight: number, targetWidth: number, targetHeight: number, fit: PdfMediaFit): PdfMediaPlacement;
```

## Type-only exports

### PdfMediaTemporaryFilePermission

```text
// ISO 32000-2 media rendition semantics. Media playback remains host-owned.
type PdfMediaTemporaryFilePermission = 'TEMPNEVER' | 'TEMPEXTRACT' | 'TEMPACCESS' | 'TEMPALWAYS';
```

### PdfMediaOffset

```text
type PdfMediaOffset = {
  kind: 'time';
  seconds: number;
} | {
  kind: 'frame';
  frame: number;
} | {
  kind: 'marker';
  marker: string;
};
```

### PdfMediaClipSection

```text
interface PdfMediaClipSection {
  begin?: PdfMediaOffset;
  end?: PdfMediaOffset;
  /** Entries in an MH dictionary are mandatory for viability. */
  mustHonorBegin?: boolean;
  mustHonorEnd?: boolean;
}
```

### PdfMediaDuration

```text
type PdfMediaDuration = {
  kind: 'intrinsic';
} | {
  kind: 'infinite';
} | {
  kind: 'time';
  seconds: number;
};
```

### PdfMediaFit

```text
// ISO 32000 fit values 0 through 5.
type PdfMediaFit = 0 | 1 | 2 | 3 | 4 | 5;
```

### PdfMediaPlayParameters

```text
interface PdfMediaPlayParameters {
  volumePercent?: number;
  showController?: boolean;
  fit?: PdfMediaFit;
  duration?: PdfMediaDuration;
  autoPlay?: boolean;
  repeatCount?: number;
  /** Places supplied play parameters in MH rather than BE. */
  mustHonor?: boolean;
}
```

### PdfMediaFloatingWindow

```text
interface PdfMediaFloatingWindow {
  width: number;
  height: number;
  relativeTo?: 0 | 1 | 2 | 3;
  position?: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  offscreen?: 0 | 1 | 2;
  titleBar?: boolean;
  closeControl?: boolean;
  resize?: 0 | 1 | 2;
  title?: string;
}
```

### PdfMediaScreenParameters

```text
interface PdfMediaScreenParameters {
  window?: 0 | 1 | 2 | 3;
  backgroundRgb?: [number, number, number];
  opacity?: number;
  monitor?: number;
  floatingWindow?: PdfMediaFloatingWindow;
  /** Places supplied screen parameters in MH rather than BE. */
  mustHonor?: boolean;
}
```

### PdfMediaDefinition

```text
interface PdfMediaDefinition {
  /** Absolute base URL for relative references contained by the media. */
  baseUrl?: string;
  baseUrlMustBeHonored?: boolean;
  temporaryFilePermission?: PdfMediaTemporaryFilePermission;
  alternateText?: Array<{
      language: string;
      text: string;
  }>;
  /** Ordered from the media data outward through nested MCS dictionaries. */
  sections?: PdfMediaClipSection[];
  playParameters?: PdfMediaPlayParameters;
  screenParameters?: PdfMediaScreenParameters;
}
```

### PdfMediaTemporalContext

```text
interface PdfMediaTemporalContext {
  intrinsicDurationSeconds?: number;
  frameRate?: number;
  markers?: Readonly<Record<string, number>>;
  supportsTime?: boolean;
  supportsFrames?: boolean;
  supportsMarkers?: boolean;
}
```

### PdfMediaTemporalSelection

```text
interface PdfMediaTemporalSelection {
  viable: boolean;
  beginSeconds: number;
  endSeconds: number;
  empty: boolean;
  ignoredOffsets: PdfMediaOffset[];
}
```

### PdfMediaPlacement

```text
interface PdfMediaPlacement {
  x: number;
  y: number;
  width: number;
  height: number;
  clip: boolean;
  scroll: boolean;
}
```
