---
type: reference
title: "Combine parts and insert contents"
description: "createReportBook, combineReports and insertTableOfContents."
package_version: "1.1.0"
---

# Combine parts and insert contents

Choose continuous numbering before layout. combineReports preserves printed numbers. Insert contents after bookmarks exist. Already printed numbers exclude prepended pages.

[`tsreport-core`](../lookup.md) · [Combine reports and build a table of contents](../../output/books.md)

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
  data: DataSource | (DataSource & Record<string, unknown>);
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
  title?: string; // TOC title (default: "Table of Contents")
  titleFontId?: string; // Font ID for the title
  titleFontSize?: number; // Title font size (default: 16)
  entryFontId?: string; // Font ID for entries
  entryFontSize?: number; // Entry font size (default: 9)
  showPageNumbers?: boolean; // Whether to show page numbers (default: true)
  showDotLeader?: boolean; // Whether to show dot leaders (default: true)
  indentPerLevel?: number; // Indent per level in pt (default: 15)
  entrySpacing?: number; // Spacing between entries in pt (default: 4)
  maxLevel?: number; // Maximum level to display (default: 6)
}
```

## Referenced contracts

* [RenderDocument](../render/tree.md)
* [CreateReportOptions](create.md)
* [DataSource, ReportTemplate](../template/structure.md)
