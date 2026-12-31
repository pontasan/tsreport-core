---
type: reference
title: "Barcodes, math and form fields"
description: "Choose the value property and resources for machine-readable codes, formulas and interactive PDF fields."
package_version: "1.4.0"
---

# Barcodes, math and form fields

Assign this `ElementDef[]` to `bands.details[0].elements` with height 100, at least 290 pt of width and both `math` and `default` fonts. Use JSON row `{ "code": "A01", "formula": "\\frac{1}{2}", "name": "Bob" }`. Expect a QR code, a fraction and a text field named `recipient`.

```json
[
  { "type": "barcode", "x": 0, "y": 0, "width": 90, "height": 90,
    "barcodeType": "qrcode", "expression": "field.code", "errorCorrectionLevel": "M" },
  { "type": "math", "x": 110, "y": 0, "width": 180, "height": 42,
    "formula": "field.formula", "mathFontFamily": "math", "fontSize": 16 },
  { "type": "formField", "x": 110, "y": 54, "width": 180, "height": 24,
    "fieldType": "text", "fieldName": "recipient", "value": "field.name", "required": true }
]
```

* Supply codes as strings to retain leading zeros. `barcodeType` supports `code39`, `code128`, `ean13`, `ean8`, `qrcode`, `datamatrix`, `pdf417`, `upca`, `upce`, `itf`, `codabar`, `code93` and `msi`. QR correction levels are L, M, Q, H. Unknown types draw a placeholder. Allow clear space and scan the final print. For standalone drawing use `renderBarcode('qrcode', 'A01', { x: 0, y: 0, width: 90, height: 90 })`.
* Register a [math font](../fonts/setup.md) containing OpenType MATH under `math`. For a standalone box call `layoutMathFormula(parseMathLaTeX(source), font, 'math', 16, '#000000')`.
* Use distinct `fieldName` values for independent PDF controls. Repeated details with a fixed name can share state. For checkbox or radio use `checked` and `exportValue`. Radios in a set share a name. For dropdown or listbox supply `options: [{ value: 'A', label: 'Alpha' }]`. Pushbuttons use `caption`. A signature field creates a control. [Signing a PDF](../output/pdf.md) is a separate operation. Test interactive behavior in the exported file.

Both `math.formula` and `formField.value` are expressions. Use `field.formula` for raw LaTeX in row data. For a constant fraction in JSON or TypeScript write `"'\\\\frac{1}{2}'"` so both the host string and the expression parser preserve the backslash. For a fixed form value use `value: "'A'"`. `checked` also takes an expression. `exportValue` and `defaultValue` take plain strings.

## API reference

* [Styles, text and form controls](../reference/template/text.md)
* [Compose blocks, borders and barcodes](../reference/reports/blocks.md)
* [Parse and lay out formulas](../reference/reports/math.md)
