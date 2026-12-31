---
type: reference
title: "Document, page and drawable nodes"
description: "RenderDocument, RenderPage, RenderNode and RenderGroup traversal."
package_version: "1.4.0"
---

# Document, page and drawable nodes

Visit pages[i].children in order. Recurse through groups, accumulating offsets, transforms and clipping. One template element may produce multiple nodes.

[`tsreport-core`](../lookup.md) · [Draw without a template](../../advanced/nodes.md)

## Type-only exports

### RenderDocument

```text
// Final output of the layout engine
interface RenderDocument {
  pages: RenderPage[];
  bookmarks?: RenderBookmark[]; // Bookmark list (for the PDF outline)
  /** Anchor name → { pageIndex, y } mapping (for hyperlink destinations) */
  anchors?: Map<string, {
    pageIndex: number;
    y: number;
  }>;
  images?: Record<string, string | Uint8Array>; // Image resources (imageId → base64/data URI string or binary)
  tagged?: boolean; // Enable Tagged PDF
  lang?: string; // Document language (BCP 47)
  roleMap?: Record<string, string>; // Maps custom structure type names used in tags to standard PDF structure types (emitted as the StructTreeRoot /RoleMap).
  structureNamespaces?: StructureNamespace[]; // Structure namespace URIs (PDF 2.0 /Namespaces, ISO 32000-2 14.7.4). Tags reference one by index via StructureTag.namespaceIndex.
  pronunciationLexiconFileIndexes?: number[]; // Indexes into PdfBackendOptions.embeddedFiles, in pronunciation match order.
}
```

### RenderPage

```text
// Render tree for one page
interface RenderPage {
  width: number; // Page width (pt)
  height: number; // Page height (pt)
  children: RenderNode[];
  cacheKey?: string; // Stable cache namespace for repeated Canvas rendering. Used only with revision.
  revision?: number; // Increment whenever page content or referenced visual resources change.
  transparencyGroup?: RenderPageTransparencyGroup; // PDF page transparency blending color space and group flags.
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
  /** The final line layout omitted text that did not fit the available height. */
  textTruncated?: boolean;
  x: number; // X coordinate relative to parent (pt)
  y: number; // Y coordinate relative to parent (pt)
  width: number; // Width (pt)
  height: number; // Height (pt)
  cacheKey?: string; // Stable cache namespace for this top-level group. Used only with revision.
  revision?: number; // Increment whenever group content or referenced visual resources change.
  clip?: boolean; // Whether to clip children to the rectangular region
  clipPath?: {
    commands: Uint8Array;
    coords: Float32Array;
    fillRule?: 'nonzero' | 'evenodd';
  };
  opacity?: number;
  blendMode?: BlendMode; // Blend mode applied while drawing this group
  overprintFill?: boolean; // Nonstroking overprint flag applied while drawing this group
  overprintStroke?: boolean; // Stroking overprint flag applied while drawing this group
  overprintMode?: OverprintMode; // PDF overprint mode
  renderingIntent?: RenderingIntent; // PDF color rendering intent (ExtGState /RI).
  optionalContent?: RenderOptionalContent; // PDF optional content group (layer).
  transparencyGroup?: boolean; // Preserves the presence of a PDF transparency-group boundary even when /I and /K are both false.
  isolated?: boolean;
  knockout?: boolean; // Knockout transparency group (PDF /Group /K).
  softMask?: RenderSoftMask; // Soft mask applied while compositing this group (PDF ExtGState /SMask).
  deviceParams?: RenderDeviceParams; // Device print-production parameters (PDF ExtGState /TR /BG /UCR /HT).
  rotation?: number; // Rotation angle (degrees)
  rotationOriginX?: number; // Rotation origin X (relative to the group, pt)
  rotationOriginY?: number; // Rotation origin Y (relative to the group, pt)
  affineTransform?: [number, number, number, number, number, number]; // Maps group-local top-down coordinates into its parent coordinate space.
  pdfForm?: PdfFormXObjectDef; // Original PDF Form XObject boundary and dictionary metadata.
  children: RenderNode[];
  link?: RenderLink; // Hyperlink info
  tag?: StructureTag; // Structure tag (for Tagged PDF)
}
```

### RenderOptions

```text
interface RenderOptions {
  scale?: number; // Scaling factor (default: 1.0 = actual size)
}
```

### RenderOptionalContent

```text
type RenderOptionalContent = OptionalContentDef;
```

## Referenced definitions (no direct import)

### BlendMode (local to TextContentElement)

```text
type BlendMode = 'normal' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten' | 'color-dodge' | 'color-burn' | 'hard-light' | 'soft-light' | 'difference' | 'exclusion' | 'hue' | 'saturation' | 'color' | 'luminosity';
```

### OverprintMode (local to TextContentElement)

```text
type OverprintMode = 0 | 1;
```

### RenderBookmark (local to RenderDocument)

```text
interface RenderBookmark {
  label: string; // Bookmark label
  level: number; // Hierarchy level (1-6)
  pageIndex: number; // Page index (0-based)
  y: number; // Y coordinate within the page (pt)
}
```

### RenderTransparencyState (local to RenderGroup)

```text
// PDF transparent-imaging graphics-state flags shared by rendered objects.
interface RenderTransparencyState {
  pdfPaint?: PdfFormPaintDef;
  alphaIsShape?: boolean; // Interpret the current alpha constant and soft mask as shape values (/AIS).
  textKnockout?: boolean; // Treat all glyphs in one text object as a knockout unit (/TK). Default true.
}
```

### RenderingIntent (local to RenderGroup)

```text
// PDF color rendering intent (ISO 32000 §8.6.5.8, ExtGState /RI).
type RenderingIntent = 'AbsoluteColorimetric' | 'RelativeColorimetric' | 'Saturation' | 'Perceptual';
```

### RenderSoftMask (local to RenderGroup)

```text
interface RenderSoftMask {
  pdfSource?: FrameSoftMaskDef['pdfSource'];
  type: 'luminosity' | 'alpha'; // Mask derived from the group's luminosity or alpha.
  colorSpace?: PdfProcessColorSpaceDef; // Blending color space of the soft-mask transparency group.
  isolated?: boolean; // Isolation flag of the soft-mask transparency group.
  knockout?: boolean; // Knockout flag of the soft-mask transparency group.
  backdrop?: [number, number, number]; // Backdrop color (DeviceRGB 0-1) for a luminosity mask outside the mask group's bounding box. PDF /SMask /BC. Default black (fully masked).
  content: RenderNode[]; // Nodes whose composited luminosity/alpha define the mask.
  transferFunction?: 'Identity' | RenderTransferFunction; // Optional /TR transfer function (PDF /SMask /TR) remapping the computed mask value (0..1) before it is applied. 'Identity' or absent means none.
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
