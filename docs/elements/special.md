---
type: reference
title: "Barcodes, math and form fields"
description: "Choose the value property and resources for machine-readable codes, formulas and interactive PDF fields."
package_version: "1.0.3"
---

# Barcodes, math and form fields

These are three `ElementDef` entries for a detail band of height 100.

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

* Supply codes as strings to retain leading zeros. `barcodeType` supports `code39`, `code128`, `ean13`, `ean8`, `qrcode`, `datamatrix`, `pdf417`, `upca`, `upce`, `itf`, `codabar`, `code93` and `msi`. QR correction levels are L, M, Q, H. Allow clear space and scan the final print. For standalone drawing use `renderBarcode('qrcode', 'A01', { x: 0, y: 0, width: 90, height: 90 })`.
* Register a [math font](../fonts/setup.md) containing OpenType MATH under `math`. Supply JSON data such as `{ "formula": "\\frac{1}{2}" }`. For a standalone box call `layoutMathFormula(parseMathLaTeX(source), font, 'math', 16, '#000000')`.
* Use distinct `fieldName` values for independent PDF controls. Repeated details with a fixed name can share state. For checkbox or radio use `checked` and `exportValue`. Radios in a set share a name. For dropdown or listbox supply `options: [{ value: 'A', label: 'Alpha' }]`. Pushbuttons use `caption`. A signature field creates a control. [Signing a PDF](../output/pdf.md) is a separate operation. Test interactive behavior in the exported file.

## API reference

* [Styles, text and form controls](../reference/template/text.md)
* [Compose blocks, borders and barcodes](../reference/reports/blocks.md)
* [Parse and lay out formulas](../reference/reports/math.md)
