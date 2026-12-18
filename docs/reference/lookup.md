---
type: guide
title: "Resolve an API name and verify the build"
description: "Choose a package entry point and distinguish runtime exports, type-only exports and nested shapes."
package_version: "1.0.1"
---

# Resolve an API name and verify the build

These definitions cover 1.0.1 (09a50c8). For the 1.0.2 working tree also read the [API changes](../development/api.md). Use only the package entry points. Node.js 18+ supports ESM and CommonJS.

* `tsreport-core` selects the host entry. `tsreport-core/node` installs the Node bridge for local files and Node-specific operations. Both expose 225 values and 665 type-only names.
* `tsreport-core/browser` also exports `prepareBrowserPdfImageResources`, `BrowserPdfImageResources` and `BrowserPdfImagePreparationOptions`. Browser exposure of a function does not supply Node filesystem access or external decoders.
* Search the [runtime list](runtime.md) for a value or the [type list](types.md) for a type-only import. For local search from the package root use `rg --no-ignore '^### ReportTemplate$' docs/reference`. Replace the name exactly. For a method search its owning class, e.g. [Font](fonts/face.md) or [PdfImporter](pdf/import.md).
* Read the nearest section heading before importing. Runtime exports use a normal import. Type-only exports use `import type`. Referenced definitions describe fields, arguments or return values and cannot be imported directly. Declaration excerpts omit private members and module qualifiers. A missing constructor in an excerpt does not imply a public constructor.
* Follow `extends` and the discriminated union branch. A question mark means optional. For example, follow [TextFieldDef](template/text.md) to TextProperties and [ElementBase](template/elements.md). A template cell has its own local style shape. The exported [TableCellStyleDef](reports/tables.md) belongs to standalone table layout. Derive nested types as needed, e.g. `NonNullable<ReportTemplate['columns']>`.
* Use the linked usage guide for runtime restrictions. Check generated code with the consuming application's TypeScript settings and [verify the output](../verify/checks.md). Validate JSON separately. A type assertion performs no runtime validation.
