---
type: reference
title: "Combine parts and insert contents"
description: "Pass each part its own data and options."
package_version: "1.0.3"
---

# Combine parts and insert contents

Pass each part its own data and options. Select continuous numbering before layout. TOC generation reads bookmarks from a completed tree.

[Usage guide](../../output/books.md) · [Import rules](../lookup.md)

## Runtime exports

### createReportBook

```text
// Generates multiple report templates + data as a single RenderDocument. Each part may have a different paper size and orientation (portrait and landscape can be mixed within a single PDF).
function createReportBook(parts: ReportBookPart[], options?: ReportBookOptions): RenderDocument;
```

### combineReports

```text
function combineReports(docs: RenderDocument[]): RenderDocument;
```

### insertTableOfContents

```text
// Inserts TOC pages into a document. Reads doc.bookmarks, generates TOC pages, and inserts them at the front of the document. Returns doc unchanged if there are no bookmarks.
function insertTableOfContents(doc: RenderDocument, pageSettings: {
  width: number;
  height: number;
  marginTop?: number;
  marginBottom?: number;
  marginLeft?: number;
  marginRight?: number;
}, fontId: string, options?: TocOptions): RenderDocument;
```

## Type-only exports

### ReportBookPart

```text
// A single report that makes up a report book
interface ReportBookPart {
  template: ReportTemplate;
  data: DataSource & Record<string, unknown>;
  options?: CreateReportOptions;
}
```

### ReportBookOptions

```text
interface ReportBookOptions {
  continuousPageNumbers?: boolean;
}
```

### TocOptions

```text
interface TocOptions {
  /** TOC title (default: "Table of Contents") */
  title?: string;
  /** Font ID for the title */
  titleFontId?: string;
  /** Title font size (default: 16) */
  titleFontSize?: number;
  /** Font ID for entries */
  entryFontId?: string;
  /** Entry font size (default: 9) */
  entryFontSize?: number;
  /** Whether to show page numbers (default: true) */
  showPageNumbers?: boolean;
  /** Whether to show dot leaders (default: true) */
  showDotLeader?: boolean;
  /** Indent per level in pt (default: 15) */
  indentPerLevel?: number;
  /** Spacing between entries in pt (default: 4) */
  entrySpacing?: number;
  /** Maximum level to display (default: 6) */
  maxLevel?: number;
}
```

## Referenced contracts

* [RenderDocument](../render/tree.md)
* [CreateReportOptions](create.md)
* [DataSource, ReportTemplate](../template/structure.md)
