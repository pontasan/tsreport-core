---
type: reference
title: "Document, page and drawable nodes"
description: "Traverse groups in child order."
package_version: "1.0.3"
---

# Document, page and drawable nodes

Traverse groups in child order. Accumulate local offsets and transformations and track clipping. Fonts and images use exact IDs. A template element can generate multiple render nodes.

[Usage guide](../../advanced/nodes.md) · [Import rules](../lookup.md)

## Type-only exports

### RenderDocument

```text
// Final output of the layout engine
interface RenderDocument {
  pages: RenderPage[];
  /** Bookmark list (for the PDF outline) */
  bookmarks?: RenderBookmark[];
  /** Anchor name → { pageIndex, y } mapping (for hyperlink destinations) */
  anchors?: Map<string, {
      pageIndex: number;
      y: number;
  }>;
  /** Image resources (imageId → base64/data URI string or binary) */
  images?: Record<string, string | Uint8Array>;
  /** Enable Tagged PDF */
  tagged?: boolean;
  /** Document language (BCP 47) */
  lang?: string;
  /** Maps custom structure type names used in tags to standard PDF structure types (emitted as the StructTreeRoot /RoleMap). */
  roleMap?: Record<string, string>;
  /** Structure namespace URIs (PDF 2.0 /Namespaces, ISO 32000-2 14.7.4). Tags reference one by index via StructureTag.namespaceIndex. */
  structureNamespaces?: StructureNamespace[];
  /** Indexes into PdfBackendOptions.embeddedFiles, in pronunciation match order. */
  pronunciationLexiconFileIndexes?: number[];
}
```

### RenderPage

```text
// Render tree for one page
interface RenderPage {
  /** Page width (pt) */
  width: number;
  /** Page height (pt) */
  height: number;
  children: RenderNode[];
  /** Stable cache namespace for repeated Canvas rendering. Used only with revision. */
  cacheKey?: string;
  /** Increment whenever page content or referenced visual resources change. */
  revision?: number;
  /** PDF page transparency blending color space and group flags. */
  transparencyGroup?: RenderPageTransparencyGroup;
}
```

### RenderPageTransparencyGroup

```text
type RenderPageTransparencyGroup = PageTransparencyGroupDef;
```

### RenderNode

```text
type RenderNode = RenderGroup | RenderText | RenderLine | RenderRect | RenderEllipse | RenderPath | RenderImage | RenderSvg | RenderFormField;
```

### RenderGroup

```text
// Group (composite) The only node type that has children. Represents bands, frames, clipping regions, etc.
interface RenderGroup extends RenderTransparencyState {
  type: 'group';
  /** X coordinate relative to parent (pt) */
  x: number;
  /** Y coordinate relative to parent (pt) */
  y: number;
  /** Width (pt) */
  width: number;
  /** Height (pt) */
  height: number;
  /** Stable cache namespace for this top-level group. Used only with revision. */
  cacheKey?: string;
  /** Increment whenever group content or referenced visual resources change. */
  revision?: number;
  /** Whether to clip children to the rectangular region */
  clip?: boolean;
  clipPath?: {
      commands: Uint8Array;
      coords: Float32Array;
      fillRule?: 'nonzero' | 'evenodd';
  };
  /** Opacity (0.0-1.0) */
  opacity?: number;
  /** Blend mode applied while drawing this group */
  blendMode?: BlendMode;
  /** Nonstroking overprint flag applied while drawing this group */
  overprintFill?: boolean;
  /** Stroking overprint flag applied while drawing this group */
  overprintStroke?: boolean;
  /** PDF overprint mode */
  overprintMode?: OverprintMode;
  /** PDF color rendering intent (ExtGState /RI). */
  renderingIntent?: RenderingIntent;
  /** PDF optional content group (layer). */
  optionalContent?: RenderOptionalContent;
  /** Preserves the presence of a PDF transparency-group boundary even when /I and /K are both false. */
  transparencyGroup?: boolean;
  isolated?: boolean;
  /** Knockout transparency group (PDF /Group /K). */
  knockout?: boolean;
  /** Soft mask applied while compositing this group (PDF ExtGState /SMask). */
  softMask?: RenderSoftMask;
  /** Device print-production parameters (PDF ExtGState /TR /BG /UCR /HT). */
  deviceParams?: RenderDeviceParams;
  /** Rotation angle (degrees) */
  rotation?: number;
  /** Rotation origin X (relative to the group, pt) */
  rotationOriginX?: number;
  /** Rotation origin Y (relative to the group, pt) */
  rotationOriginY?: number;
  /** Maps group-local top-down coordinates into its parent coordinate space. */
  affineTransform?: [number, number, number, number, number, number];
  /** Original PDF Form XObject boundary and dictionary metadata. */
  pdfForm?: PdfFormXObjectDef;
  children: RenderNode[];
  /** Hyperlink info */
  link?: RenderLink;
  /** Structure tag (for Tagged PDF) */
  tag?: StructureTag;
}
```

### RenderOptions

```text
interface RenderOptions {
  /** Scaling factor (default: 1.0 = actual size) */
  scale?: number;
}
```

### RenderOptionalContent

```text
type RenderOptionalContent = OptionalContentDef;
```

## Referenced definitions (no direct import)

### BlendMode

```text
type BlendMode = 'normal' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten' | 'color-dodge' | 'color-burn' | 'hard-light' | 'soft-light' | 'difference' | 'exclusion' | 'hue' | 'saturation' | 'color' | 'luminosity';
```

### OverprintMode

```text
type OverprintMode = 0 | 1;
```

### RenderBookmark

```text
interface RenderBookmark {
  /** Bookmark label */
  label: string;
  /** Hierarchy level (1-6) */
  level: number;
  /** Page index (0-based) */
  pageIndex: number;
  /** Y coordinate within the page (pt) */
  y: number;
}
```

### RenderTransparencyState

```text
// PDF transparent-imaging graphics-state flags shared by rendered objects.
interface RenderTransparencyState {
  pdfPaint?: PdfFormPaintDef;
  /** Interpret the current alpha constant and soft mask as shape values (/AIS). */
  alphaIsShape?: boolean;
  /** Treat all glyphs in one text object as a knockout unit (/TK). Default true. */
  textKnockout?: boolean;
}
```

### RenderingIntent

```text
// PDF color rendering intent (ISO 32000 §8.6.5.8, ExtGState /RI).
type RenderingIntent = 'AbsoluteColorimetric' | 'RelativeColorimetric' | 'Saturation' | 'Perceptual';
```

### RenderSoftMask

```text
interface RenderSoftMask {
  pdfSource?: FrameSoftMaskDef['pdfSource'];
  /** Mask derived from the group's luminosity or alpha. */
  type: 'luminosity' | 'alpha';
  /** Blending color space of the soft-mask transparency group. */
  colorSpace?: PdfProcessColorSpaceDef;
  /** Isolation flag of the soft-mask transparency group. */
  isolated?: boolean;
  /** Knockout flag of the soft-mask transparency group. */
  knockout?: boolean;
  /** Backdrop color (DeviceRGB 0-1) for a luminosity mask outside the mask group's bounding box. PDF /SMask /BC. Default black (fully masked). */
  backdrop?: [number, number, number];
  /** Nodes whose composited luminosity/alpha define the mask. */
  content: RenderNode[];
  /** Optional /TR transfer function (PDF /SMask /TR) remapping the computed mask value (0..1) before it is applied. 'Identity' or absent means none. */
  transferFunction?: 'Identity' | RenderTransferFunction;
}
```

## Referenced contracts

* [RenderDeviceParams, RenderTransferFunction](device.md)
* [RenderEllipse, RenderFormField, RenderImage, RenderLine, RenderLink, RenderPath, RenderRect, RenderSvg](shapes.md)
* [StructureNamespace, StructureTag](tags.md)
* [RenderText](text.md)
* [PdfProcessColorSpaceDef](../template/colors.md)
* [FrameSoftMaskDef, PdfFormXObjectDef](../template/graphics.md)
* [OptionalContentDef](../template/layers.md)
* [PageTransparencyGroupDef, PdfFormPaintDef](../template/structure.md)
