---
type: reference
title: "Parse and lay out formulas"
description: "Parse the formula string once."
package_version: "1.0.1"
---

# Parse and lay out formulas

Parse the formula string once. Supply the matching math font, registered font ID, point size and color when turning the AST into a box.

[Usage guide](../../elements/special.md) · [Import rules](../lookup.md)

## Runtime exports

### parseMathLaTeX

```text
// Parse a LaTeX math string into a MathNode AST
function parseMathLaTeX(input: string): MathNode;
```

### layoutMathFormula

```text
// Lay out a LaTeX math string into render nodes
function layoutMathFormula(ast: MathNode, font: Font, fontId: string, fontSize: number, color: string, devicePpem?: number): MathBox;
```

## Type-only exports

### MathBox

```text
// Laid-out box
interface MathBox {
  /** Width (pt) */
  width: number;
  /** Baseline to top edge (pt) */
  height: number;
  /** Baseline to bottom edge (pt, positive value) */
  depth: number;
  /** Render nodes */
  nodes: RenderNode[];
  /** Edge glyphs used by ExtendedShapeCoverage script positioning. */
  leftGlyphId?: number;
  rightGlyphId?: number;
}
```

### MathLayoutContext

```text
// Layout context (passed via arguments)
interface MathLayoutContext {
  /** Math font */
  font: Font;
  /** MATH table */
  math: MathTable;
  /** Font ID (for RenderText) */
  fontId: string;
  /** Base font size (pt) */
  baseFontSize: number;
  /** Text color */
  color: string;
  /** Device pixels per em for MATH Device tables. */
  devicePpem?: number;
  /** Resolved font-instance inputs shared by all MATH value lookups. */
  mathValueContext?: MathValueContext;
}
```

### MathNode

```text
// Union type of math nodes
type MathNode = MathGlyph | MathRow | MathFraction | MathScript | MathRadical | MathOperator | MathDelimited | MathAccent | MathMatrix | MathSpace | MathText;
```

### MathGlyph

```text
// Single character (variable, digit, operator)
interface MathGlyph {
  readonly type: 'glyph';
  /** Unicode code point */
  readonly codePoint: number;
  /** 'ord' | 'op' | 'bin' | 'rel' | 'open' | 'close' | 'punct' */
  readonly atomType: AtomType;
}
```

### MathRow

```text
// Horizontal list (list of child nodes)
interface MathRow {
  readonly type: 'row';
  readonly children: readonly MathNode[];
}
```

### MathFraction

```text
// Fraction (numerator/denominator + fraction bar)
interface MathFraction {
  readonly type: 'frac';
  readonly numerator: MathNode;
  readonly denominator: MathNode;
  /** Fraction bar thickness (null = font default) */
  readonly ruleThickness: number | null;
  /** OpenType MATH layout family used for this two-part construct. */
  readonly kind: 'fraction' | 'stack' | 'skewed';
}
```

### MathScript

```text
// Superscript/subscript (base + sup? + sub?)
interface MathScript {
  readonly type: 'script';
  readonly base: MathNode;
  readonly sup: MathNode | null;
  readonly sub: MathNode | null;
}
```

### MathRadical

```text
// Radical (radicand + degree?)
interface MathRadical {
  readonly type: 'radical';
  readonly radicand: MathNode;
  /** Degree of the nth root (null = square root) */
  readonly degree: MathNode | null;
}
```

### MathOperator

```text
// Large operator (∑, ∫, ∏, etc., with limits above/below)
interface MathOperator {
  readonly type: 'operator';
  /** Operator code point */
  readonly codePoint: number;
  /** Upper limit (e.g. ^{n}) */
  readonly above: MathNode | null;
  /** Lower limit (e.g. _{i=0}) */
  readonly below: MathNode | null;
  /** Render as a large operator (display style) */
  readonly largeop: boolean;
  /** Whether limits are placed above/below or to the side */
  readonly limits: boolean;
}
```

### MathDelimited

```text
// Stretchy brackets (left/right delimiters + body)
interface MathDelimited {
  readonly type: 'delimited';
  readonly open: number;
  readonly close: number;
  readonly body: MathNode;
}
```

### MathAccent

```text
// Accent (hat, tilde, vec, dot, etc.)
interface MathAccent {
  readonly type: 'accent';
  readonly base: MathNode;
  /** Accent character code point */
  readonly accentCodePoint: number;
  /** Whether the accent goes above or below */
  readonly position: 'over' | 'under';
}
```

### MathMatrix

```text
// Matrix (rows × columns cell array)
interface MathMatrix {
  readonly type: 'matrix';
  readonly cells: readonly (readonly MathNode[])[];
  /** Matrix bracket kind */
  readonly delimiters: MatrixDelimiters;
  /** Column alignment */
  readonly colAlign: readonly ('l' | 'c' | 'r')[];
}
```

### MathSpace

```text
// Math space (thin/med/thick/quad)
interface MathSpace {
  readonly type: 'space';
  /** Space width in em units */
  readonly width: number;
}
```

### MathText

```text
// Text mode (\text{...})
interface MathText {
  readonly type: 'text';
  readonly content: string;
}
```

### MathStyle

```text
// Math AST (Abstract Syntax Tree) Intermediate representation produced by the LaTeX parser and consumed by the math layout engine. Represents the TeX math structure as a tree. Math style (display/text/script/scriptscript)
const enum MathStyle {
  Display = 0,
  Text = 1,
  Script = 2,
  ScriptScript = 3,
  DisplayCramped = 4,
  TextCramped = 5,
  ScriptCramped = 6,
  ScriptScriptCramped = 7
}
```

### AtomType

```text
// Atom type — TeX atom classification
type AtomType = 'ord' | 'op' | 'bin' | 'rel' | 'open' | 'close' | 'punct';
```

## Referenced definitions (no direct import)

### MatrixDelimiters

```text
// Matrix delimiter kind
type MatrixDelimiters = 'pmatrix' | 'bmatrix' | 'Bmatrix' | 'vmatrix' | 'Vmatrix' | 'matrix' | 'cases';
```

## Referenced contracts

* [Font](../fonts/face.md)
* [MathTable, MathValueContext](../fonts/math.md)
* [RenderNode](../render/tree.md)
