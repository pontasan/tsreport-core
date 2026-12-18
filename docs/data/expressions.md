---
type: reference
title: "Expression syntax and formatting"
description: "Choose a literal, a parsed string expression or a TypeScript callback and test its result."
package_version: "1.0.1"
---

# Expression syntax and formatting

Use literal text in `staticText.text`. In an `Expression` property, a string is source code for the built-in parser. JSON `"expression": "'Paid'"` prints a constant. `"expression": "field.status"` reads a value. The same quoting applies to `templateExpression`, `formula`, `svgContent` and link targets.

* Roots are `field`, `param`, `vars` (alias `var`), `PAGE_NUMBER`, `COLUMN_NUMBER`, `REPORT_COUNT`, `TOTAL_PAGES`. Use dot paths such as `field.customer.name`. The evaluator reads own properties. Missing members yield `undefined`. A null parent yields `null`. Only built-in functions can be called. A forbidden property access throws. Use `blankWhenNull: true` for an intentionally empty text field. Otherwise a null or missing result prints the literal string `null`. Validate required input separately.
* Use numbers, quoted strings, booleans, `null`, `undefined`, parentheses, unary `! + -`, `+ - * /`, `=== !== < <= > >=`, `&& || ??`, ternaries and template literals. Avoid `==`, `%`, `**`, array indexing, optional chaining, assignments and method calls.
* Built-ins include `format(value, pattern)`, `now()`, `round`, `roundUp`, `roundDown`, `roundHalfEven`, `ceil`, `floor` and `trunc`. The rounding functions accept an optional decimal count. Use `pattern: "#,##0.00"` on a numeric `textField` or `format` inside a longer expression. `yyyy/MM/dd HH:mm:ss` uses local date components. Pass preformatted data when the business time zone differs.
* TypeScript also accepts `(field, vars, param, report) => unknown`. Values are `unknown`. Narrow them before access. A callback can use `report.PAGE_NUMBER` and `report.format`. Register custom `template.formatters` by pattern name for `textField.pattern`. JSON cannot carry these functions.

```ts
import { validateExpressionSource, parseExpressionSource, evaluateScopedExpression } from 'tsreport-core'

const source = "format(field.qty * field.price, '#,##0')"
const error = validateExpressionSource(source)
if (error) throw error
const parsed = parseExpressionSource(source)
const result = evaluateScopedExpression(parsed, { field: { qty: 3, price: 400 } })
if (result !== '1,200') throw new Error(String(result))
```

Valid syntax does not guarantee a value or a permitted call. Test with actual references. Propagate `ExpressionLanguageError`. See [evaluation time](timing.md) for late-bound values and [table cells](../elements/table.md) for a narrower row scope.

## API reference

* [Parse, evaluate and format expressions](../reference/reports/expressions.md)
