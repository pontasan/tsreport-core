# Report creation and layout

* [Build and edit reports](create.md) - createReport, createReportFromFile, FontMap, ReportResources and element lookup.
* [Check the finished layout](preflight.md) - preflight, LayoutIssueCode, node paths and expectedText.
* [Combine parts and insert contents](books.md) - createReportBook, combineReports and insertTableOfContents.
* [Node runtime integration](runtime.md) - NodeRuntimeBridge and installNodeRuntime.
* [Parse, evaluate and format expressions](expressions.md) - Expression validation, parsing, evaluation, formatting and caching.
* [Fit text in a box](text.md) - layoutText, TextLayoutOptions, truncation and renderTextToGroup.
* [Unicode boundaries, direction and coverage](unicode.md) - Grapheme boundaries, normalization, resolveBidi and checkGlyphCoverage.
* [Build a subject index](subject-index.md) - buildSubjectIndex, readings, cross-references and page ranges.
* [Merge adjacent table records](table-bands.md) - layoutTableBands, data-dependent rectangular spans and atomic groups.
* [Paginate a keyed comparison matrix](matrix.md) - layoutMatrix, renderMatrix, row and column continuations.
* [Flow records over facing pages](spreads.md) - layoutSpreads, renderSpreads, crossing the spine and binding direction.
* [Flow records through linked frames](frames.md) - layoutFrames, renderFrames, variable widths and repeated headings.
* [Arrange measured boxes](stack.md) - layoutStack, baseline alignment, wrapping and distribution.
* [Paginate records on a grid](grid.md) - inferGridMaster, layoutGrid, renderGrid, GridMaster, record spans and page sides.
* [Compose blocks, borders and barcodes](blocks.md) - flowLayout, FlowBlock, renderBarcode, borders and backgrounds.
* [Lay out tables and crosstabs directly](tables.md) - layoutTable, TableDef, TableLayoutContext, layoutCrosstab and CrosstabDef.
* [Parse and lay out formulas](math.md) - parseMathLaTeX, MathNode, layoutMathFormula and MathBox.
