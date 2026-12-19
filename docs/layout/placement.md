---
type: reference
title: "Element placement, conditions and edits"
description: "Target a template element, apply row-level visibility and control stretching."
package_version: "1.0.3"
---

# Element placement, conditions and edits

Every `ElementDef` needs a `type` discriminator and numeric `x`, `y`, `width`, `height` in pt. Plan `x + width` within the parent and `y + height` within the initial band. For deliberate overlap put backgrounds first. A frame's children use local coordinates.

* `positionType` selects `fixRelativeToTop` (default), `float` to move down by the largest individual growth of elements entirely above it when the band stretches or `fixRelativeToBottom` to preserve the bottom gap.
* `stretchType` selects `noStretch` (default), `containerHeight` for the effective band height or `containerBottom` to extend the lower edge. Use this for vertical separators.
* Use `printWhenExpression: "field.urgent"` to show an element conditionally. `isRemoveLineWhenBlank: true` can collapse a skipped vertical strip if no printed element shares that strip. `isPrintRepeatedValues: false` suppresses repeated text field values.
* For row-specific TypeScript overrides, `onBeforeRender(elem, field, vars, param, report)` returns an `ElementDef` or `null` to skip. The resulting element is checked for visibility before styling. Keep callbacks free of side effects because measurement can also evaluate them.

Assign unique `id` values. Apply persistent edits before `createReport`, then rebuild the document.

```ts
import { findElementById, type ReportTemplate } from 'tsreport-core'

export function renameTitle(template: ReportTemplate, text: string) {
  const item = findElementById(template, 'heading')
  if (item?.type !== 'staticText') throw new Error('Expected staticText with id heading')
  item.text = text
  return template
}
```

`findElementById` returns the first original object in depth-first traversal of bands then groups, or `undefined`. `getElementChildren(item)` returns direct frame content followed by mask elements, or table cell elements in header/detail/footer order. All other types return an empty array. Edit a [child template](../elements/subreports.md) separately. See [text styles](../elements/text.md) for visual overrides.

## API reference

* [Element union, callbacks and nested data](../reference/template/elements.md)
* [Build and edit reports](../reference/reports/create.md)
