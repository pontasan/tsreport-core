---
type: reference
title: "Imported annotations, fields and widgets"
description: "ImportedAnnotation, ImportedFormField, widgets and redaction appearances."
package_version: "1.0.4"
---

# Imported annotations, fields and widgets

Use importFormFields() for values and widgets, importAnnotations(index) for page annotations. Match widgets by page and field name. A redaction appearance is a proposed change.

[`tsreport-core`](../lookup.md) · [Inspect forms, add annotations and apply redactions](../../advanced/forms.md)

## Type-only exports

### ImportedAnnotation

```text
interface ImportedAnnotation {
  sourceIndex: number; // Index across all page /Annots arrays in document page order.
  subtype: string; // Annotation /Subtype.
  x: number; // Annotation rectangle in report top-left coordinates (pt).
  y: number;
  width: number;
  height: number;
  contents?: string; // /Contents text, when present.
  name?: string; // /NM annotation name, when present.
  color?: string; // /C color as #RRGGBB (gray/RGB arrays), when present.
  interiorColor?: string; // /IC interior color as #RRGGBB, when present.
  overlayText?: string; // /OverlayText (Redact), when present.
  defaultAppearance?: string; // /DA byte string (Redact), when present.
  repeatOverlay?: boolean; // /Repeat (Redact), default false.
  overlayQuadding?: 0 | 1 | 2; // /Q overlay quadding (Redact), default 0.
  /** /RO replacement Form XObject stream (Redact), when present. */
  overlayAppearance?: Extract<PdfRawValueDef, {
    kind: 'stream';
  }>;
  overlayFont?: ImportedFontInfo; // Font selected by the Redact annotation /DA string.
  quadPoints?: number[][]; // /QuadPoints regions (text markup / Redact) in report top-left coordinates, one 8-number quad (UL UR LL LR point pairs) per marked region.
  vertices?: number[]; // /Vertices (Polygon / PolyLine) in report top-left coordinates, as x,y pairs.
  inkList?: number[][]; // /InkList (Ink) in report top-left coordinates: one x,y-pair array per stroke path.
  line?: [number, number, number, number]; // /L (Line) start/end as [x1, y1, x2, y2] in report top-left coordinates.
  lineEndings?: [string, string]; // /LE line-ending styles (Line / PolyLine), e.g. ['OpenArrow', 'None'].
  borderWidth?: number; // /BS /W border width (pt), when a border style dictionary is present.
  dashArray?: number[]; // /BS /D dash array (pt), when the border style is dashed.
  borderStyle?: 'solid' | 'dashed' | 'beveled' | 'inset' | 'underline'; // /BS /S border style name.
  /** /BE cloudy border intensity. */
  borderEffect?: {
    style: 'cloudy';
    intensity: number;
  };
  opacity?: number; // /CA constant opacity (0..1), when present.
  modifiedDate?: string; // /M modification date string, when present.
  flags?: number; // /F annotation flags bitset, when present.
  action?: ImportedLinkAction; // Non-navigation Link action preserved for a viewer or editor to execute.
  actionModel?: PdfActionDef; // Complete action dictionary, including Next chains. Never executed.
  destination?: PdfDestinationDef; // Link annotation /Dest with a semantic page reference.
  additionalActionModels?: Record<string, PdfActionDef>; // Annotation trigger actions from /AA. Never executed.
  appearance?: Record<string, PdfRawValueDef>; // Normal/rollover/down appearance dictionary entries from /AP.
  appearanceState?: string; // Appearance state /AS.
  popupIndex?: number; // Global page-order index referenced by a markup annotation /Popup.
  parentIndex?: number; // Global page-order parent index for a Popup annotation.
  replyToIndex?: number; // Global page-order reply target from /IRT.
  entries: Record<string, PdfRawValueDef>; // All unmodelled annotation entries, including subtype-specific dictionaries.
  associatedFiles?: ImportedEmbeddedFile[]; // Annotation-level associated files from /AF.
  threeDimensional?: Imported3DArtwork; // Decoded 3D artwork carried by a /Subtype /3D annotation.
}
```

### Imported3DArtwork

```text
interface Imported3DArtwork {
  format: 'U3D' | 'PRC';
  data: Uint8Array;
  scene: Pdf3DDecodedScene; // Decoded ECMA-363 or ISO 14739-1 scene semantics.
  viewName?: string;
  activateOnPageOpen: boolean;
}
```

### ImportedFormField

```text
// One imported interactive form (AcroForm) field.
interface ImportedFormField {
  name: string; // Fully qualified name: parent partial names joined with '.' (ISO 32000 12.7.3.2)
  type: string; // Field type /FT: 'Btn' | 'Tx' | 'Ch' | 'Sig' (inherited from ancestors)
  value?: string; // Field value /V as text: string content, checkbox/radio state name, or comma-joined choices
  valueStream?: Uint8Array; // Decoded bytes when /V is a stream-valued field value.
  valueRaw?: PdfRawValueDef; // Lossless field value, including names, arrays, dictionaries, and streams.
  flags: number; // Inheritance-resolved /Ff bit mask.
  flagNames: ImportedFormFieldFlag[]; // Semantic names of every set field flag for this field type.
  defaultValueRaw?: PdfRawValueDef; // Inheritance-resolved default value /DV.
  defaultAppearance?: string; // Inheritance-resolved default appearance /DA.
  defaultStyle?: string; // Default rich-text style /DS.
  quadding?: 0 | 1 | 2; // Inheritance-resolved quadding /Q.
  richValue?: PdfRawValueDef; // Rich-text value /RV, retained as a string or stream object.
  additionalActions?: Record<string, PdfRawValueDef>; // Field-level additional actions /AA, retained but never executed.
  additionalActionModels?: Record<string, PdfActionDef>; // Field trigger actions as typed, non-executable action trees.
  signatureLock?: PdfSignatureFieldLock; // Parsed signature-field /Lock policy.
  signatureSeedValue?: PdfSignatureSeedValue; // Parsed signature-field /SV constraints, including certificate constraints.
  entries: Record<string, PdfRawValueDef>; // All non-relational entries from the field dictionary for type-specific round-trip.
  calculationOrderIndex?: number; // Zero-based position in AcroForm /CO, when this field participates in calculation order.
  pageIndex?: number; // 0-based page of the field's widget (when the widget carries /P)
  widgets: ImportedFormWidget[]; // Terminal widget dictionaries, including radio/checkbox appearance states.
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
