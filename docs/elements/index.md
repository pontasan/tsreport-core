# ElementDef by type

Every element needs `type`, `x`, `y`, `width` and `height` in pt. See [ElementBase](../reference/template/elements.md) for shared options.

* [staticText, textField](text.md) - Literal text, expressions, typography and overflow.
* [line, rectangle, ellipse, path, frame, svg](graphics.md) - Local geometry, clipping and SVG markup.
* [image](images.md) - Image ID, bytes, scaling, missing resources and PDF decoders.
* [table](table.md) - Repeat child rows, evaluate cells and merge spans.
* [crosstab](crosstab.md) - Pivot rows by field names and aggregate measures.
* [subreport](subreports.md) - Resolve a template, bind child data and return totals.
* [barcode, math, formField](special.md) - Codes, formulas and interactive PDF values.
* [break](../layout/pagination.md) - Force a page or column break in a band.
