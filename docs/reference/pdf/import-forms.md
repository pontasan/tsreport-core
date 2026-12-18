---
type: reference
title: "Imported annotations, fields and widgets"
description: "Inspect field values separately from their widget appearances."
package_version: "1.0.1"
---

# Imported annotations, fields and widgets

Inspect field values separately from their widget appearances. Match widgets by page and field name. A redaction appearance describes proposed changes.

[Usage guide](../../advanced/forms.md) · [Import rules](../lookup.md)

## Type-only exports

### ImportedAnnotation

```text
interface ImportedAnnotation {
  /** Index across all page /Annots arrays in document page order. */
  sourceIndex: number;
  /** Annotation /Subtype. */
  subtype: string;
  /** Annotation rectangle in report top-left coordinates (pt). */
  x: number;
  y: number;
  width: number;
  height: number;
  /** /Contents text, when present. */
  contents?: string;
  /** /NM annotation name, when present. */
  name?: string;
  /** /C color as #RRGGBB (gray/RGB arrays), when present. */
  color?: string;
  /** /IC interior color as #RRGGBB, when present. */
  interiorColor?: string;
  /** /OverlayText (Redact), when present. */
  overlayText?: string;
  /** /DA byte string (Redact), when present. */
  defaultAppearance?: string;
  /** /Repeat (Redact), default false. */
  repeatOverlay?: boolean;
  /** /Q overlay quadding (Redact), default 0. */
  overlayQuadding?: 0 | 1 | 2;
  /** /RO replacement Form XObject stream (Redact), when present. */
  overlayAppearance?: Extract<PdfRawValueDef, {
      kind: 'stream';
  }>;
  /** Font selected by the Redact annotation /DA string. */
  overlayFont?: ImportedFontInfo;
  /** /QuadPoints regions (text markup / Redact) in report top-left coordinates, one 8-number quad (UL UR LL LR point pairs) per marked region. */
  quadPoints?: number[][];
  /** /Vertices (Polygon / PolyLine) in report top-left coordinates, as x,y pairs. */
  vertices?: number[];
  /** /InkList (Ink) in report top-left coordinates: one x,y-pair array per stroke path. */
  inkList?: number[][];
  /** /L (Line) start/end as [x1, y1, x2, y2] in report top-left coordinates. */
  line?: [number, number, number, number];
  /** /LE line-ending styles (Line / PolyLine), e.g. ['OpenArrow', 'None']. */
  lineEndings?: [string, string];
  /** /BS /W border width (pt), when a border style dictionary is present. */
  borderWidth?: number;
  /** /BS /D dash array (pt), when the border style is dashed. */
  dashArray?: number[];
  /** /BS /S border style name. */
  borderStyle?: 'solid' | 'dashed' | 'beveled' | 'inset' | 'underline';
  /** /BE cloudy border intensity. */
  borderEffect?: {
      style: 'cloudy';
      intensity: number;
  };
  /** /CA constant opacity (0..1), when present. */
  opacity?: number;
  /** /M modification date string, when present. */
  modifiedDate?: string;
  /** /F annotation flags bitset, when present. */
  flags?: number;
  /** Non-navigation Link action preserved for a viewer or editor to execute. */
  action?: ImportedLinkAction;
  /** Complete action dictionary, including Next chains. Never executed. */
  actionModel?: PdfActionDef;
  /** Link annotation /Dest with a semantic page reference. */
  destination?: PdfDestinationDef;
  /** Annotation trigger actions from /AA. Never executed. */
  additionalActionModels?: Record<string, PdfActionDef>;
  /** Normal/rollover/down appearance dictionary entries from /AP. */
  appearance?: Record<string, PdfRawValueDef>;
  /** Appearance state /AS. */
  appearanceState?: string;
  /** Global page-order index referenced by a markup annotation /Popup. */
  popupIndex?: number;
  /** Global page-order parent index for a Popup annotation. */
  parentIndex?: number;
  /** Global page-order reply target from /IRT. */
  replyToIndex?: number;
  /** All unmodelled annotation entries, including subtype-specific dictionaries. */
  entries: Record<string, PdfRawValueDef>;
  /** Annotation-level associated files from /AF. */
  associatedFiles?: ImportedEmbeddedFile[];
  /** Decoded 3D artwork carried by a /Subtype /3D annotation. */
  threeDimensional?: Imported3DArtwork;
}
```

### Imported3DArtwork

```text
interface Imported3DArtwork {
  format: 'U3D' | 'PRC';
  data: Uint8Array;
  /** Decoded ECMA-363 or ISO 14739-1 scene semantics. */
  scene: Pdf3DDecodedScene;
  viewName?: string;
  activateOnPageOpen: boolean;
}
```

### ImportedFormField

```text
// One imported interactive form (AcroForm) field.
interface ImportedFormField {
  /** Fully qualified name: parent partial names joined with '.' (ISO 32000 12.7.3.2) */
  name: string;
  /** Field type /FT: 'Btn' | 'Tx' | 'Ch' | 'Sig' (inherited from ancestors) */
  type: string;
  /** Field value /V as text: string content, checkbox/radio state name, or comma-joined choices */
  value?: string;
  /** Decoded bytes when /V is a stream-valued field value. */
  valueStream?: Uint8Array;
  /** Lossless field value, including names, arrays, dictionaries, and streams. */
  valueRaw?: PdfRawValueDef;
  /** Inheritance-resolved /Ff bit mask. */
  flags: number;
  /** Semantic names of every set field flag for this field type. */
  flagNames: ImportedFormFieldFlag[];
  /** Inheritance-resolved default value /DV. */
  defaultValueRaw?: PdfRawValueDef;
  /** Inheritance-resolved default appearance /DA. */
  defaultAppearance?: string;
  /** Default rich-text style /DS. */
  defaultStyle?: string;
  /** Inheritance-resolved quadding /Q. */
  quadding?: 0 | 1 | 2;
  /** Rich-text value /RV, retained as a string or stream object. */
  richValue?: PdfRawValueDef;
  /** Field-level additional actions /AA, retained but never executed. */
  additionalActions?: Record<string, PdfRawValueDef>;
  /** Field trigger actions as typed, non-executable action trees. */
  additionalActionModels?: Record<string, PdfActionDef>;
  /** Parsed signature-field /Lock policy. */
  signatureLock?: PdfSignatureFieldLock;
  /** Parsed signature-field /SV constraints, including certificate constraints. */
  signatureSeedValue?: PdfSignatureSeedValue;
  /** All non-relational entries from the field dictionary for type-specific round-trip. */
  entries: Record<string, PdfRawValueDef>;
  /** Zero-based position in AcroForm /CO, when this field participates in calculation order. */
  calculationOrderIndex?: number;
  /** 0-based page of the field's widget (when the widget carries /P) */
  pageIndex?: number;
  /** Terminal widget dictionaries, including radio/checkbox appearance states. */
  widgets: ImportedFormWidget[];
  children: ImportedFormField[];
}
```

### ImportedFormFieldFlag

```text
type ImportedFormFieldFlag = 'ReadOnly' | 'Required' | 'NoExport' | 'NoToggleToOff' | 'Radio' | 'Pushbutton' | 'RadiosInUnison' | 'Multiline' | 'Password' | 'FileSelect' | 'DoNotSpellCheck' | 'DoNotScroll' | 'Comb' | 'RichText' | 'Combo' | 'Edit' | 'Sort' | 'MultiSelect' | 'CommitOnSelChange';
```

### ImportedFormWidget

```text
interface ImportedFormWidget {
  pageIndex?: number;
  appearanceState?: string;
  appearance?: Record<string, PdfRawValueDef>;
}
```

### ImportedRedactionAppearance

```text
interface ImportedRedactionAppearance {
  elements: ElementDef[];
  images: Record<string, Uint8Array>;
  fonts: ImportedFontInfo[];
  styles: StyleDef[];
}
```

## Referenced contracts

* [ImportedEmbeddedFile, ImportedLinkAction](import-catalog.md)
* [ImportedFontInfo](import.md)
* [Pdf3DDecodedScene](scene.md)
* [PdfSignatureFieldLock, PdfSignatureSeedValue](../signatures/sign.md)
* [PdfActionDef, PdfDestinationDef, PdfRawValueDef](../template/actions.md)
* [ElementDef](../template/elements.md)
* [StyleDef](../template/text.md)
