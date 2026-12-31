---
type: reference
title: "Parse and lay out formulas"
description: "parseMathLaTeX, MathNode, layoutMathFormula and MathBox."
package_version: "1.4.0"
---

# Parse and lay out formulas

Parse the formula string once. Supply the math face, registered font ID, point size and color when converting the AST to a box.

[`tsreport-core`](../lookup.md) · [Barcodes, math and form fields](../../elements/special.md)

## Runtime exports

### parseMathLaTeX

```text
// Parse a LaTeX math string into a MathNode AST
function parseMathLaTeX(input: string): MathNode;
```

### layoutMathFormula

```text
// Lay out the MathNode AST returned by parseMathLaTeX
function layoutMathFormula(ast: MathNode, font: Font, fontId: string, fontSize: number, color: string, devicePpem?: number): MathBox;
```

## Type-only exports

`MathStyle` is exported only as a type. Use the numeric literals below in expressions. Member access such as `MathStyle.Display` is unavailable.

### MathBox

```text
// Laid-out box
interface MathBox {
  width: number; // Width (pt)
  height: number; // Baseline to top edge (pt)
  depth: number; // Baseline to bottom edge (pt, positive value)
  nodes: RenderNode[]; // Render nodes
  leftGlyphId?: number; // Edge glyphs used by ExtendedShapeCoverage script positioning.
  rightGlyphId?: number;
}
```

### MathLayoutContext

```text
// Layout context (passed via arguments)
interface MathLayoutContext {
  font: Font; // Math font
  math: MathTable; // MATH table
  fontId: string; // Font ID (for RenderText)
  baseFontSize: number; // Base font size (pt)
  color: string; // Text color
  devicePpem?: number; // Device pixels per em for MATH Device tables.
  mathValueContext?: MathValueContext; // Resolved font-instance inputs shared by all MATH value lookups.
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
  readonly codePoint: number; // Unicode code point
  readonly atomType: AtomType; // 'ord' | 'op' | 'bin' | 'rel' | 'open' | 'close' | 'punct'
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
  readonly ruleThickness: number | null; // Fraction bar thickness (null = font default)
  readonly kind: 'fraction' | 'stack' | 'skewed'; // OpenType MATH layout family used for this two-part construct.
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
  readonly degree: MathNode | null; // Degree of the nth root (null = square root)
}
```

### MathOperator

```text
// Large operator (∑, ∫, ∏, etc., with limits above/below)
interface MathOperator {
  readonly type: 'operator';
  readonly codePoint: number; // Operator code point
  readonly above: MathNode | null; // Upper limit (e.g. ^{n})
  readonly below: MathNode | null; // Lower limit (e.g. _{i=0})
  readonly largeop: boolean; // Render as a large operator (display style)
  readonly limits: boolean; // Whether limits are placed above/below or to the side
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
  readonly accentCodePoint: number; // Accent character code point
  readonly position: 'over' | 'under'; // Whether the accent goes above or below
}
```

### MathMatrix

```text
// Matrix (rows × columns cell array)
interface MathMatrix {
  readonly type: 'matrix';
  readonly cells: readonly (readonly MathNode[])[];
  readonly delimiters: MatrixDelimiters; // Matrix bracket kind
  readonly colAlign: readonly ('l' | 'c' | 'r')[]; // Column alignment
}
```

### MathSpace

```text
// Math space (thin/med/thick/quad)
interface MathSpace {
  readonly type: 'space';
  readonly width: number; // Space width in em units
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

### MatrixDelimiters (local to MathMatrix)

```text
// Matrix delimiter kind
type MatrixDelimiters = 'pmatrix' | 'bmatrix' | 'Bmatrix' | 'vmatrix' | 'Vmatrix' | 'matrix' | 'cases';
```

## Referenced contracts

* [Font](../fonts/face.md)
* [MathTable, MathValueContext](../fonts/math.md)
* [RenderNode](../render/tree.md)
