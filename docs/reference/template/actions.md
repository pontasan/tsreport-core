---
type: reference
title: "Actions, destinations and raw PDF values"
description: "Use hyperlink for straightforward links."
package_version: "1.0.1"
---

# Actions, destinations and raw PDF values

Use hyperlink for straightforward links. Preserve typed action trees as data. Review all external targets and executable content before forwarding imported actions.

[Usage guide](../../advanced/catalog.md) · [Import rules](../lookup.md)

## Type-only exports

### PdfRawValueDef

```text
// Serializable PDF object value for metadata dictionaries that must round trip losslessly.
type PdfRawValueDef = null | boolean | number | {
  kind: 'name';
  value: string;
} | {
  kind: 'string';
  bytes: Uint8Array;
} | {
  kind: 'array';
  items: PdfRawValueDef[];
} | {
  kind: 'dictionary';
  entries: Record<string, PdfRawValueDef>;
} | {
  kind: 'stream';
  entries: Record<string, PdfRawValueDef>;
  data: Uint8Array;
};
```

### PdfActionSubtypeDef

```text
// Every standard action subtype defined by ISO 32000-2.
type PdfActionSubtypeDef = 'GoTo' | 'GoToR' | 'GoToE' | 'GoToDp' | 'Launch' | 'Thread' | 'URI' | 'Sound' | 'Movie' | 'Hide' | 'Named' | 'SubmitForm' | 'ResetForm' | 'ImportData' | 'JavaScript' | 'SetOCGState' | 'Rendition' | 'Trans' | 'GoTo3DView' | 'RichMediaExecute';
```

### PdfActionDef

```text
interface PdfActionDef {
  subtype: PdfActionSubtypeDef;
  entries: Record<string, PdfRawValueDef>;
  /** /D for GoTo, GoToR, and GoToE, with page references made semantic. */
  destination?: PdfDestinationDef;
  /** PDF 2.0 /SD, with a local StructElem or remote structure ID made semantic. */
  structureDestination?: PdfStructureDestinationDef;
  /** Annotation identity used by Rendition, GoTo3DView, and RichMediaExecute. */
  annotationTarget?: PdfActionAnnotationTargetDef;
  /** /State sequence for SetOCGState, with OCG identity made semantic. */
  optionalContentState?: PdfOptionalContentStateDef[];
  /** /Dp for GoToDp: documentParts index, or documentPartHierarchy depth-first descendant index. */
  documentPartIndex?: number;
  /** /T recursive embedded-file target for GoToE. */
  embeddedTarget?: PdfEmbeddedTargetDef;
  /** Platform dictionaries for Launch; retained but never executed. */
  launchParameters?: PdfLaunchPlatformParametersDef;
  /** Optional /TI RichMediaInstance index within the targeted annotation. */
  richMediaInstanceIndex?: number;
  /** Hide/SubmitForm/ResetForm field selection, canonicalized to field names. */
  fieldTargets?: PdfActionFieldTargetsDef;
  /** Thread/bead identity for Thread actions. */
  articleTarget?: PdfArticleActionTargetDef;
  next?: PdfActionDef | PdfActionDef[];
}
```

### PdfActionAnnotationTargetDef

```text
interface PdfActionAnnotationTargetDef {
  /** /AN for Rendition, /TA for GoTo3DView and RichMediaExecute. */
  entry: 'AN' | 'TA' | 'Annotation';
  /** Index in PdfBackendOptions.annotations, or imported page-order annotation index. */
  annotationIndex: number;
}
```

### PdfDestinationDef

```text
// PDF destination retained independently of source object numbers. Explicit destination coordinates are the native PDF values so import and re-output are byte-semantically stable even when the target page is rotated or scaled.
type PdfDestinationDef = {
  kind: 'named';
  name: string;
  representation: 'name' | 'string';
} | {
  kind: 'explicit';
  page: {
      kind: 'local';
      pageIndex: number;
  } | {
      kind: 'remote';
      pageNumber: number;
  };
  fit: PdfDestinationFitDef;
  parameters: (number | null)[];
};
```

### PdfDestinationFitDef

```text
// Explicit-destination fit names defined by ISO 32000-2, table 149.
type PdfDestinationFitDef = 'XYZ' | 'Fit' | 'FitH' | 'FitV' | 'FitR' | 'FitB' | 'FitBH' | 'FitBV';
```

### PdfStructureDestinationDef

```text
// PDF 2.0 structure destination used by GoTo and GoToR /SD.
interface PdfStructureDestinationDef {
  target: {
      kind: 'local';
      structureElementIndex: number;
  } | {
      kind: 'remote';
      structureElementId: Uint8Array;
  };
  fit: PdfDestinationFitDef;
  parameters: (number | null)[];
}
```

### PdfEmbeddedTargetDef

```text
// Recursive target path used by an embedded GoTo action.
interface PdfEmbeddedTargetDef {
  relationship: 'C' | 'P';
  name?: Uint8Array;
  page?: PdfEmbeddedTargetSelectorDef;
  annotation?: PdfEmbeddedTargetSelectorDef;
  target?: PdfEmbeddedTargetDef;
}
```

### PdfEmbeddedTargetSelectorDef

```text
type PdfEmbeddedTargetSelectorDef = number | {
  kind: 'string';
  bytes: Uint8Array;
};
```

### PdfLaunchPlatformParametersDef

```text
interface PdfLaunchPlatformParametersDef {
  windows?: PdfWindowsLaunchParametersDef;
  mac?: Record<string, PdfRawValueDef>;
  unix?: Record<string, PdfRawValueDef>;
}
```

### PdfWindowsLaunchParametersDef

```text
interface PdfWindowsLaunchParametersDef {
  file: Uint8Array;
  defaultDirectory?: Uint8Array;
  operation?: Uint8Array;
  parameters?: Uint8Array;
}
```

### PdfActionFieldTargetsDef

```text
interface PdfActionFieldTargetsDef {
  entry: 'T' | 'Fields';
  names: string[];
  scalar: boolean;
}
```

### PdfArticleActionTargetDef

```text
interface PdfArticleActionTargetDef {
  threadIndex: number;
  beadIndex?: number;
}
```

## Referenced contracts

* [PdfOptionalContentStateDef](layers.md)
