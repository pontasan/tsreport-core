---
type: reference
title: "Actions, destinations and raw PDF values"
description: "PdfRawValueDef, PdfActionDef, destinations and annotation targets."
package_version: "1.4.0"
---

# Actions, destinations and raw PDF values

Use hyperlink for simple links. Preserve action trees as data. Inspect external targets and scripts before forwarding imported actions.

[`tsreport-core`](../lookup.md) · [Build document navigation, metadata and logical structure](../../advanced/catalog.md)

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
  destination?: PdfDestinationDef; // /D for GoTo, GoToR, and GoToE, with page references made semantic.
  structureDestination?: PdfStructureDestinationDef; // PDF 2.0 /SD, with a local StructElem or remote structure ID made semantic.
  annotationTarget?: PdfActionAnnotationTargetDef; // Annotation identity used by Rendition, GoTo3DView, and RichMediaExecute.
  optionalContentState?: PdfOptionalContentStateDef[]; // /State sequence for SetOCGState, with OCG identity made semantic.
  documentPartIndex?: number; // /Dp for GoToDp: documentParts index, or documentPartHierarchy depth-first descendant index.
  embeddedTarget?: PdfEmbeddedTargetDef; // /T recursive embedded-file target for GoToE.
  launchParameters?: PdfLaunchPlatformParametersDef; // Platform dictionaries for Launch; retained but never executed.
  richMediaInstanceIndex?: number; // Optional /TI RichMediaInstance index within the targeted annotation.
  fieldTargets?: PdfActionFieldTargetsDef; // Hide/SubmitForm/ResetForm field selection, canonicalized to field names.
  articleTarget?: PdfArticleActionTargetDef; // Thread/bead identity for Thread actions.
  next?: PdfActionDef | PdfActionDef[];
}
```

### PdfActionAnnotationTargetDef

```text
interface PdfActionAnnotationTargetDef {
  entry: 'AN' | 'TA' | 'Annotation'; // /AN for Rendition, /TA for GoTo3DView and RichMediaExecute.
  annotationIndex: number; // Index in PdfBackendOptions.annotations, or imported page-order annotation index.
}
```

### PdfDestinationDef

Both local `pageIndex` and remote `pageNumber` are zero-based. A template [HyperlinkDef](elements.md#hyperlinkdef) page target starts at one.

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
