---
type: reference
title: "Media and 3D annotations"
description: "Keep the scene, media source and poster with the annotation."
package_version: "1.0.3"
---

# Media and 3D annotations

Keep the scene, media source and poster with the annotation. Verify the resource references in the exported file.

[Usage guide](../../advanced/spatial.md) · [Import rules](../lookup.md)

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
  /** Raw sample bytes stored in the PDF /Sound stream. */
  data: Uint8Array;
  /** Sampling rate in samples per second. */
  sampleRate: number;
  /** Number of sound channels. */
  channels: number;
  /** Bits per sample value written as /B. */
  bitsPerSample: number;
  /** Sample encoding name written as /E. */
  encoding: PdfSoundEncoding;
  /** Optional speaker icon name. */
  icon?: 'Speaker' | 'Mic';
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
  /** Media rendition bound via a /Rendition action (ISO 32000 12.6.4.14). */
  media?: PdfScreenMedia;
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

### PdfScreenMedia

```text
// Embedded media played by a Screen annotation's /Rendition action (ISO 32000 13.2).
interface PdfScreenMedia extends PdfMediaDefinition {
  /** Rendition and media-clip name (/N), shown by viewers in playback UI. */
  name: string;
  /** Media MIME type (media clip /CT). */
  mimeType: string;
  /** File name for the embedded media file specification. */
  fileName: string;
  /** Embedded media bytes. */
  data: Uint8Array;
}
```

### Pdf3DAnnotation

```text
// 3D artwork annotation (ISO 32000 13.6.2).
interface Pdf3DAnnotation extends PdfAnnotationBase {
  subtype: '3D';
  /** 3D stream subtype: Universal 3D or Product Representation Compact. */
  format: 'U3D' | 'PRC';
  /** 3D artwork bytes, embedded as the /3DD stream. */
  data: Uint8Array;
  /** External name of the default view (/3DV /XN, ISO 32000 13.6.4). */
  viewName?: string;
  /** Activate the artwork when its page opens (/3DA /A /PO, table 298). */
  activateOnPageOpen?: boolean;
  /** Render the decoded scene bounds as the annotation's inactive normal appearance. */
  poster?: 'scene';
}
```

### PdfRichMediaAnnotation

```text
// Rich media annotation (ISO 32000-2 12.5.6.24). The media bytes pass through.
interface PdfRichMediaAnnotation extends PdfAnnotationBase {
  subtype: 'RichMedia';
  /** Configuration and instance content type. */
  contentType: 'Video' | 'Sound' | 'Flash' | '3D';
  /** Asset name in the RichMediaContent assets name tree. */
  assetName: string;
  /** Asset MIME type for the embedded file stream. */
  mimeType: string;
  /** Embedded media bytes. */
  data: Uint8Array;
  /** Activation condition (/RichMediaSettings /Activation /Condition, default XA=explicit). */
  activationCondition?: 'PO' | 'PV' | 'XA';
  /** Deactivation condition (/Deactivation /Condition, default XD=explicit). */
  deactivationCondition?: 'PC' | 'PI' | 'XD';
}
```

## Referenced contracts

* [PdfAnnotationBase, PdfSoundEncoding](annotations.md)
* [PdfEmbeddedFile](attachments.md)
* [PdfMediaDefinition](media.md)
