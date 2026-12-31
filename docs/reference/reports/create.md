---
type: reference
title: "Build and edit reports"
description: "createReport, createReportFromFile, FontMap, ReportResources and element lookup."
package_version: "1.4.0"
---

# Build and edit reports

Use createReport for parsed objects or createReportFromFile for Node paths. Combine fontMap and resources in argument three. Edit the template before layout and regenerate after changes.

[`tsreport-core` or `tsreport-core/node`](../lookup.md) · [Build an invoice in TypeScript](../../start/program.md)

## Editable documents

Use the shared `ReportDocument` type for editable files and composition patterns. Its ordered `bands` array retains disabled bands, drafts, group names and element IDs. The authoring client owns selection, undo history and the interpretation of `testDataPath`. Core never reads test data from this field.

Import `openReportDocument`, `createReport` and `saveReportDocument` from `tsreport-core`. Supply the .report string `json`, the array of data objects `rows` and `options: CreateReportOptions`.

```ts
const source = openReportDocument(json)
const document = createReport(source, { rows }, options)
const saved = saveReportDocument(source, 2)
```

- `openReportDocument` reads unversioned and version 1 documents, including binary artwork. `saveReportDocument` writes `reportVersion: 1`. An unsupported version fails on read.
- `reportModel.createDefaultTemplate(name)` and `reportModel.createDefaultElement(id, kind, x, y, width, height)` construct editable objects.
- `compileReportDocument(source)` produces the native `ReportTemplate` for a normalized document. Disabled bands and drafts are excluded. Use `readReportTemplate(json)` for a stored document or a native template. In Node, `createReportFromFile` supports both forms for the main report and relative subreports.
- Keep callbacks in memory. JSON expressions must be serializable. Use `parseTemplateJson` and `stringifyTemplateJson` to preserve binary arrays in partial documents.

## Runtime exports

### createReport

```text
function createReport<T extends DataSource>(template: ReportTemplate | ReportDocument, dataSource: T, fontMap?: FontMap): RenderDocument;
function createReport<T extends DataSource>(template: ReportTemplate | ReportDocument, dataSource: T, options?: CreateReportOptions): RenderDocument;
```

### createReportFromFile (Node filesystem)

```text
function createReportFromFile<T extends DataSource>(templateFilePath: string, dataSource: T, fontMap?: FontMap): RenderDocument;
function createReportFromFile<T extends DataSource>(templateFilePath: string, dataSource: T, options?: CreateReportOptions): RenderDocument;
```

### findElementById

Both this helper and `ResolvedSubreportTemplate.template` require a `ReportTemplate`. Compile an editable document first with `compileReportDocument`.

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

### SubreportResources

```text
interface SubreportResources extends ReportResources {
  /** Images already registered on the containing page, keyed by their published ID. */
  pageImages?: ReportResources['images'];
}
```

### ResolvedSubreportTemplate

```text
interface ResolvedSubreportTemplate {
  template: ReportTemplate;
  resources?: SubreportResources;
  resolveSubreportTemplate?: SubreportTemplateResolver;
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
