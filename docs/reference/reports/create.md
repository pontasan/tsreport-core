---
type: reference
title: "Build and edit reports"
description: "Choose createReport for parsed objects and createReportFromFile for Node paths."
package_version: "1.0.1"
---

# Build and edit reports

Choose createReport for parsed objects and createReportFromFile for Node paths. Pass all layout options in argument three. To change an element, edit the selected object before layout and regenerate the document.

[Usage guide](../../start/program.md) · [Import rules](../lookup.md)

## Runtime exports

### createReport

```text
function createReport(template: ReportTemplate, dataSource: DataSource & Record<string, unknown>, fontMap?: FontMap): RenderDocument;
function createReport(template: ReportTemplate, dataSource: DataSource & Record<string, unknown>, options?: CreateReportOptions): RenderDocument;
```

### createReportFromFile

```text
function createReportFromFile(templateFilePath: string, dataSource: DataSource & Record<string, unknown>, fontMap?: FontMap): RenderDocument;
function createReportFromFile(templateFilePath: string, dataSource: DataSource & Record<string, unknown>, options?: CreateReportOptions): RenderDocument;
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
  /** Root directory authorized for built-in local-file image resolution. */
  fileRoot?: string;
  /** Static image resource map. Keys are the reference IDs returned by source / sourceExpression on the template side. */
  images?: Record<string, string | Uint8Array>;
  /** Hints for original image sizes (in pt equivalent). Speeds up retainShape / clip / realSize calculations. */
  imageSizes?: Record<string, {
      width: number;
      height: number;
  }>;
  /** Callback that resolves an image reference ID to actual data. Return value: Uint8Array / data URI / base64 string / blob/http URL / null */
  resolveImage?: (ref: string) => string | Uint8Array | null;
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
