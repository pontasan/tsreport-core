---
type: reference
title: "Parse, evaluate and format expressions"
description: "Expression validation, parsing, evaluation, formatting and caching."
package_version: "1.4.0"
---

# Parse, evaluate and format expressions

validateExpressionSource returns null for valid syntax. Evaluate against real references to check values. Reuse parsed expressions across rows. clearParsedExpressionCache releases cached syntax.

[`tsreport-core`](../lookup.md) · [Expression syntax and formatting](../../data/expressions.md)

## Runtime exports

### evaluateExpression

```text
function evaluateExpression(expr: Expression, field: Record<string, unknown>, vars: Record<string, unknown>, param: Record<string, unknown>, report: ReportContext): unknown;
```

### formatValue

```text
// Number and date formatting. Number patterns such as #,##0, #,##0.00, and currency forms. Date patterns such as yyyy/MM/dd and localized date forms.
function formatValue(value: unknown, pattern: string): string;
```

### clearExpressionCache

```text
// Clears the parsed expression cache.
function clearExpressionCache(): void;
```

### ExpressionLanguageError

```text
class ExpressionLanguageError extends Error {
  readonly code: 'syntax' | 'security';
  readonly position: number;
  constructor(code: 'syntax' | 'security', message: string, position: number);
}
```

### parseExpressionSource

```text
function parseExpressionSource(source: string): ParsedExpression;
```

### validateExpressionSource

```text
function validateExpressionSource(source: string): ExpressionLanguageError | null;
```

### evaluateScopedExpression

```text
function evaluateScopedExpression(expression: string | ParsedExpression, references: ExpressionReferenceMap, options?: ExpressionEvaluationOptions): unknown;
```

### evaluateExpressionAst

```text
function evaluateExpressionAst(ast: ExpressionAstNode, references: ExpressionReferenceMap, options?: ExpressionEvaluationOptions): unknown;
```

### formatExpressionValue

```text
function formatExpressionValue(value: unknown, pattern: string): string;
```

### clearParsedExpressionCache

```text
function clearParsedExpressionCache(): void;
```

## Type-only exports

### ExpressionAstNode

```text
type ExpressionAstNode = LiteralExpressionNode | IdentifierExpressionNode | MemberExpressionNode | CallExpressionNode | UnaryExpressionNode | BinaryExpressionNode | ConditionalExpressionNode | TemplateExpressionNode;
```

### LiteralExpressionNode

```text
interface LiteralExpressionNode {
  type: 'literal';
  value: boolean | number | string | null | undefined;
}
```

### IdentifierExpressionNode

```text
interface IdentifierExpressionNode {
  type: 'identifier';
  name: string;
}
```

### MemberExpressionNode

```text
interface MemberExpressionNode {
  type: 'member';
  object: ExpressionAstNode;
  property: string;
}
```

### CallExpressionNode

```text
interface CallExpressionNode {
  type: 'call';
  callee: ExpressionAstNode;
  arguments: ExpressionAstNode[];
}
```

### UnaryExpressionNode

```text
interface UnaryExpressionNode {
  type: 'unary';
  operator: '+' | '-' | '!';
  argument: ExpressionAstNode;
}
```

### BinaryExpressionNode

```text
interface BinaryExpressionNode {
  type: 'binary';
  operator: '+' | '-' | '*' | '/' | '===' | '!==' | '>' | '>=' | '<' | '<=' | '&&' | '||' | '??';
  left: ExpressionAstNode;
  right: ExpressionAstNode;
}
```

### ConditionalExpressionNode

```text
interface ConditionalExpressionNode {
  type: 'conditional';
  test: ExpressionAstNode;
  consequent: ExpressionAstNode;
  alternate: ExpressionAstNode;
}
```

### TemplateExpressionNode

```text
interface TemplateExpressionNode {
  type: 'template';
  parts: TemplateExpressionPart[];
}
```

### TemplateExpressionPart

```text
type TemplateExpressionPart = TemplateTextPart | TemplateValuePart;
```

### TemplateTextPart

```text
interface TemplateTextPart {
  type: 'text';
  value: string;
}
```

### TemplateValuePart

```text
interface TemplateValuePart {
  type: 'expression';
  expression: ExpressionAstNode;
}
```

### ParsedExpression

```text
interface ParsedExpression {
  source: string;
  ast: ExpressionAstNode;
}
```

### ExpressionReferenceMap

```text
type ExpressionReferenceMap = Record<string, unknown>;
```

### ExpressionEvaluationOptions

`evaluateScopedExpression` and `evaluateExpressionAst` accept `strictScalars`. [LayoutFlow expressions](../../layout/publication.md#rule-scope-and-precedence) enable it automatically. Logical conditions require booleans. Arithmetic requires numbers and division by zero throws. Ordered comparisons accept two numbers or two strings. Strict equality and inequality do not coerce operands.

```text
interface ExpressionEvaluationOptions {
  readonly now?: () => Date;
  readonly strictScalars?: boolean;
}
```

## Referenced contracts

* [Expression, ReportContext](../template/elements.md)
