---
type: recipe
title: "Combine reports and build a table of contents"
description: "Select the merge stage based on whether page numbers must be recalculated."
package_version: "1.0.4"
---

# Combine reports and build a table of contents

Use nonempty arrays. Choose by input type and whether to recalculate printed labels.

* For continuous numbering across templates use `createReportBook(parts, { continuousPageNumbers: true })`. Each `ReportBookPart` is `{ template, data, options }`. Supply `fontMap` in each part’s `options` and all referenced fonts at final render. For a cover with a title pass one empty row. Use [deferred page counts](../data/timing.md).
* For existing render trees, `combineReports([a, b])` adjusts bookmark and anchor page indices. Printed page numbers stay as laid out. The first duplicate anchor wins. Later image ID collisions are renamed and references can be rewritten in the input trees.
* For existing PDF files, `mergePdfFiles([pdfA, pdfB])` returns PDF bytes. Check `getPdfPageCount` against the sum. Use [import](import.md) if page elements must change.

```ts
import { createReportBook, insertTableOfContents, type ReportBookPart } from 'tsreport-core'

export function bookWithContents(parts: ReportBookPart[]) {
  const book = createReportBook(parts, { continuousPageNumbers: true })
  return insertTableOfContents(book, {
    width: 595, height: 842, marginTop: 36, marginBottom: 36,
  }, 'default', { title: 'Contents', maxLevel: 3 })
}
```

With two one-page parts and one short level-1 bookmark per part, expect a contents page followed by the two body pages. Set `bookmarkLevel` (1 to 6) on text with a nonempty label to populate `doc.bookmarks`. `insertTableOfContents` reads bookmarks and returns the original document when none exist. It prepends pages after layout. Already printed body numbers exclude those pages.

For a named destination use `anchorName: "terms"` on the target and `hyperlink: { type: "localAnchor", target: "'terms'" }` on the source. The target is an [expression](../data/expressions.md). An anchor alone does not create a TOC entry.

## API reference

* [Combine parts and insert contents](../reference/reports/books.md)
