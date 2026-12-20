---
type: reference
title: "Build and edit reports"
description: "createReport, createReportFromFile, FontMap, ReportResources and element lookup."
package_version: "1.1.0"
---

# Build and edit reports

Use createReport for parsed objects or createReportFromFile for Node paths. Combine fontMap and resources in argument three. Edit the template before layout and regenerate after changes.

[`tsreport-core` or `tsreport-core/node`](../lookup.md) · [Build an invoice in TypeScript](../../start/program.md)

## Runtime exports

### createReport

```text
function createReport<T extends DataSource>(template: ReportTemplate, dataSource: T, fontMap?: FontMap): RenderDocument;
function createReport<T extends DataSource>(template: ReportTemplate, dataSource: T, options?: CreateReportOptions): RenderDocument;
```

### createReportFromFile (Node filesystem)

```text
function createReportFromFile<T extends DataSource>(templateFilePath: string, dataSource: T, fontMap?: FontMap): RenderDocument;
function createReportFromFile<T extends DataSource>(templateFilePath: string, dataSource: T, options?: CreateReportOptions): RenderDocument;
```

### findElementById

```text
function findElementById(template: ReportTemplate, id: string): ElementDef | undefined;
```

### getElementChildren

```text
function getElementChildren(element: ElementDef): ElementDef[];
```

## Type-only exports

### FontMap

```text
// Map of font ID → TextMeasurer
type FontMap = Map<string, TextMeasurer>;
```

### CreateReportOptions

```text
interface CreateReportOptions {
  fontMap?: FontMap;
  resources?: ReportResources;
  workingDirectory?: string;
  resolveSubreportTemplate?: SubreportTemplateResolver;
}
```

### ResolvedSubreportTemplate

```text
interface ResolvedSubreportTemplate {
  template: ReportTemplate;
  workingDirectory?: string;
}
```

### SubreportTemplateResolver

```text
type SubreportTemplateResolver = (ref: string, context: {
  workingDirectory: string;
}) => ResolvedSubreportTemplate | null;
```

### ReportResources

```text
interface ReportResources {
  fileRoot?: string; // Root for built-in file reads, including templates loaded by createReportFromFile.
  images?: Record<string, string | Uint8Array>; // Static image resource map. Keys are the reference IDs returned by source / sourceExpression on the template side.
  /** Hints for original image sizes (in pt equivalent). Speeds up retainShape / cover / clip / realSize calculations. */
  imageSizes?: Record<string, {
    width: number;
    height: number;
  }>;
  resolveImage?: (ref: string) => string | Uint8Array | null; // Callback that resolves an image reference ID to actual data. Return value: Uint8Array / data URI / base64 string / blob/http URL / null
  /** Callback that resolves the original size from an image reference ID. Same purpose as imageSizes, but supports dynamic resolution. */
  resolveImageSize?: (ref: string) => {
    width: number;
    height: number;
  } | null;
}
```

## Referenced contracts

* [TextMeasurer](../fonts/metrics.md)
* [RenderDocument](../render/tree.md)
* [ElementDef](../template/elements.md)
* [DataSource, ReportTemplate](../template/structure.md)
