---
type: reference
title: "PDF fragment identifiers"
description: "parsePdfFragmentIdentifier, serialization and target resolution."
package_version: "1.1.0"
---

# PDF fragment identifiers

Use PdfImporter.resolveFragmentIdentifier for a string and an open file. The standalone resolver takes the parsed fragment and a context. Serialization omits the leading hash.

[`tsreport-core`](../lookup.md) · [Build document navigation, metadata and logical structure](../../advanced/catalog.md)

## Runtime exports

### parsePdfFragmentIdentifier

```text
// Parse the complete standardized PDF fragment-identifier parameter set.
function parsePdfFragmentIdentifier(value: string): PdfFragmentIdentifier;
```

### serializePdfFragmentIdentifier

```text
// Serialize without a leading NUMBER SIGN so the result can be appended to a URI.
function serializePdfFragmentIdentifier(fragment: PdfFragmentIdentifier): string;
```

### resolvePdfFragmentIdentifier

```text
// Resolve object identifiers in left-to-right order against a parsed PDF model.
function resolvePdfFragmentIdentifier(fragment: PdfFragmentIdentifier, context: PdfFragmentResolutionContext): PdfResolvedFragmentIdentifier;
```

## Type-only exports

### PdfFragmentIdentifier

```text
// Ordered ISO 32000-2 Annex O fragment parameters.
interface PdfFragmentIdentifier {
  parameters: PdfFragmentParameter[];
  embeddedFragment?: string; // Media-type-specific fragment following ef; it is not interpreted as PDF.
}
```

### PdfFragmentParameter

```text
type PdfFragmentParameter = PdfFragmentObjectParameter | PdfFragmentOpenParameter;
```

### PdfFragmentObjectParameter

```text
type PdfFragmentObjectParameter = {
  name: 'page';
  pageNumber: number;
} | {
  name: 'nameddest';
  destinationName: string;
} | {
  name: 'structelem';
  structureId: Uint8Array;
} | {
  name: 'comment';
  annotationName: string;
} | {
  name: 'ef';
  embeddedFileName: string;
};
```

### PdfFragmentOpenParameter

```text
type PdfFragmentOpenParameter = {
  name: 'zoom';
  scale: number;
  left?: number;
  top?: number;
} | {
  name: 'view';
  fit: PdfDestinationFitDef;
  parameters: (number | null)[];
} | {
  name: 'viewrect';
  left: number;
  top: number;
  width: number;
  height: number;
} | {
  name: 'highlight';
  left: number;
  right: number;
  top: number;
  bottom: number;
} | {
  name: 'search';
  words: string[];
} | {
  name: 'fdf';
  uri: string;
};
```

### PdfFragmentResolutionContext

```text
interface PdfFragmentResolutionContext {
  pageCount: number;
  namedDestinations?: readonly {
    name: string;
    destination: PdfDestinationDef;
  }[];
  structureElements?: readonly {
    id: Uint8Array;
    index: number;
    pageIndex?: number;
  }[];
  annotations?: readonly {
    name: string;
    index: number;
    pageIndex: number;
  }[];
  embeddedFiles?: readonly {
    name: string;
    index: number;
  }[];
}
```

### PdfResolvedFragmentIdentifier

```text
interface PdfResolvedFragmentIdentifier {
  pageIndex?: number;
  destination?: PdfDestinationDef;
  structureElementIndex?: number;
  annotationIndex?: number;
  embeddedFileIndex?: number;
  zoom?: Extract<PdfFragmentOpenParameter, {
    name: 'zoom';
  }>;
  view?: Extract<PdfFragmentOpenParameter, {
    name: 'view';
  }>;
  viewRectangle?: Extract<PdfFragmentOpenParameter, {
    name: 'viewrect';
  }>;
  highlight?: Extract<PdfFragmentOpenParameter, {
    name: 'highlight';
  }>;
  searchWords?: string[];
  fdfUri?: string;
  embeddedFragment?: string;
}
```

## Referenced contracts

* [PdfDestinationDef, PdfDestinationFitDef](../template/actions.md)
