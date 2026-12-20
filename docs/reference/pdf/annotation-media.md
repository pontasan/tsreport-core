---
type: reference
title: "Media and 3D annotations"
description: "Movie, sound, screen, 3D and rich media annotation data."
package_version: "1.1.0"
---

# Media and 3D annotations

Preserve the media source, scene and poster with the annotation. Reopen the PDF and check its resource references.

[`tsreport-core`](../lookup.md) · [Measure PDF pages and inspect media or 3D scenes](../../advanced/spatial.md)

## Type-only exports

### PdfMovieRotation

```text
type PdfMovieRotation = 0 | 90 | 180 | 270;
```

### PdfMovie

```text
interface PdfMovie {
  file: PdfEmbeddedFile;
  aspect?: [number, number];
  rotate?: PdfMovieRotation;
  poster?: boolean;
}
```

### PdfScreenAppearanceCharacteristics

```text
interface PdfScreenAppearanceCharacteristics {
  rotation?: PdfMovieRotation;
  borderColor?: string;
  backgroundColor?: string;
  normalCaption?: string;
  rolloverCaption?: string;
  alternateCaption?: string;
}
```

### PdfSoundAnnotation

```text
interface PdfSoundAnnotation extends PdfAnnotationBase {
  subtype: 'Sound';
  data: Uint8Array; // Raw sample bytes stored in the PDF /Sound stream.
  sampleRate: number; // Sampling rate in samples per second.
  channels: number; // Number of sound channels.
  bitsPerSample: number; // Bits per sample value written as /B.
  encoding: PdfSoundEncoding; // Sample encoding name written as /E.
  icon?: 'Speaker' | 'Mic'; // Optional speaker icon name.
}
```

### PdfMovieAnnotation

```text
interface PdfMovieAnnotation extends PdfAnnotationBase {
  subtype: 'Movie';
  title?: string;
  movie: PdfMovie;
  activation?: boolean;
}
```

### PdfScreenAnnotation

```text
interface PdfScreenAnnotation extends PdfAnnotationBase {
  subtype: 'Screen';
  title?: string;
  appearance?: PdfScreenAppearanceCharacteristics;
  media?: PdfScreenMedia; // Media rendition bound via a /Rendition action (ISO 32000 12.6.4.14).
}
```

### PdfProjectionAnnotation

```text
// PDF 2.0 projection annotation associated with an external run-time environment.
interface PdfProjectionAnnotation extends PdfAnnotationBase {
  subtype: 'Projection';
}
```

## Referenced definitions (no direct import)

### PdfScreenMedia (local to PdfScreenAnnotation)

```text
// Embedded media played by a Screen annotation's /Rendition action (ISO 32000 13.2).
interface PdfScreenMedia extends PdfMediaDefinition {
  name: string; // Rendition and media-clip name (/N), shown by viewers in playback UI.
  mimeType: string; // Media MIME type (media clip /CT).
  fileName: string; // File name for the embedded media file specification.
  data: Uint8Array; // Embedded media bytes.
}
```

### Pdf3DAnnotation (local to PdfAnnotation)

```text
// 3D artwork annotation (ISO 32000 13.6.2).
interface Pdf3DAnnotation extends PdfAnnotationBase {
  subtype: '3D';
  format: 'U3D' | 'PRC'; // 3D stream subtype: Universal 3D or Product Representation Compact.
  data: Uint8Array; // 3D artwork bytes, embedded as the /3DD stream.
  viewName?: string; // External name of the default view (/3DV /XN, ISO 32000 13.6.4).
  activateOnPageOpen?: boolean; // Activate the artwork when its page opens (/3DA /A /PO, table 298).
  poster?: 'scene'; // Render the decoded scene bounds as the annotation's inactive normal appearance.
}
```

### PdfRichMediaAnnotation (local to PdfAnnotation)

```text
// Rich media annotation (ISO 32000-2 12.5.6.24). The media bytes pass through.
interface PdfRichMediaAnnotation extends PdfAnnotationBase {
  subtype: 'RichMedia';
  contentType: 'Video' | 'Sound' | 'Flash' | '3D'; // Configuration and instance content type.
  assetName: string; // Asset name in the RichMediaContent assets name tree.
  mimeType: string; // Asset MIME type for the embedded file stream.
  data: Uint8Array; // Embedded media bytes.
  activationCondition?: 'PO' | 'PV' | 'XA'; // Activation condition (/RichMediaSettings /Activation /Condition, default XA=explicit).
  deactivationCondition?: 'PC' | 'PI' | 'XD'; // Deactivation condition (/Deactivation /Condition, default XD=explicit).
}
```

## Referenced contracts

* [PdfAnnotationBase, PdfSoundEncoding](annotations.md)
* [PdfEmbeddedFile](attachments.md)
* [PdfMediaDefinition](media.md)
