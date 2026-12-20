---
type: reference
title: "Text and styles"
description: "Set typography, alignment, wrapping and conditional styles on staticText and textField."
package_version: "1.1.0"
---

# Text and styles

Root fragment for `{ page: { size: 'A4' }, ...fragment }` and `rows: [{ amount: -1.23 }]`. Expect `Amount` and a red, right-aligned `-1.23`. Select a named style with `element.style`. Use `parentStyle` for inheritance and one `isDefault: true` for unstyled elements. Put `fontFamily`, `fontSize`, `bold`, `italic`, `underline`, `strikethrough` and `writingMode` on `StyleDef`. Match family IDs to [registered fonts](../fonts/setup.md).

```json
{
  "styles": [
    { "name": "body", "isDefault": true, "fontFamily": "default", "fontSize": 10 },
    { "name": "money", "parentStyle": "body", "hAlign": "right",
      "conditionalStyles": [{ "condition": "field.amount < 0", "forecolor": "#AA0000" }] }
  ],
  "bands": {
    "details": [{ "height": 22, "elements": [
      { "type": "staticText", "text": "Amount", "x": 0, "y": 0, "width": 90, "height": 18 },
      { "type": "textField", "style": "money", "expression": "field.amount", "pattern": "#,##0.00",
        "x": 90, "y": 0, "width": 110, "height": 18, "blankWhenNull": true }
    ] }]
  }
}
```

* `staticText.text` is literal. `textField.expression` is evaluated. Pick [evaluationTime](../data/timing.md) before printing aggregates. Keep masking and rounding rules in [expressions](../data/expressions.md).
* `conditionalStyles` apply in array order. Each matching condition can override `fontFamily`, `fontSize`, `bold`, `italic`, `underline`, `strikethrough`, `forecolor`, `backcolor`, `hAlign`, `vAlign`, `opacity`, `openTypeScript`, `openTypeLanguage` and `openTypeFeatures`. Later matches win for the properties they specify. Explicit element colors override style colors.
* Use `hAlign` (left, center, right, justify), `vAlign` (top, middle, bottom), `rotation` (0, 90, 180, 270), `padding` by side and `mode: "opaque"` with `backcolor`. For fixed leading use `lineSpacing: { type: "fixed", value: 14 }`. `letterSpacing`, `wordSpacing`, `firstLineIndent`, `leftIndent`, `rightIndent` and `tabStops` adjust composition. See [tab fields](../reference/reports/text.md) for numeric and character alignment.
* For long content choose expansion via [stretchWithOverflow](../layout/pagination.md), reduction via `shrinkToFit` and `minFontSize`, or a bounded `textTruncate` (none, truncate, ellipsisChar, ellipsisWord) on `textField`. Use `wrap: false` for one line. `markup` accepts `none`, `styled` or `html`. Check rendered lines and truncation using representative text.

## API reference

* [Styles, text and form controls](../reference/template/text.md)
