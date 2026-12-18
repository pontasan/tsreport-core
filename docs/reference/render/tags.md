---
type: reference
title: "Structure tags and accessibility attributes"
description: "Set tagging and language on the document."
package_version: "1.0.1"
---

# Structure tags and accessibility attributes

Set tagging and language on the document. Attach semantic roles and attributes to content and inspect the imported structure after PDF generation.

[Usage guide](../../advanced/catalog.md) · [Import rules](../lookup.md)

## Type-only exports

### StructureRole

```text
type StructureRole = 'Document' | 'DocumentFragment' | 'Part' | 'Art' | 'Sect' | 'Div' | 'Aside' | 'BlockQuote' | 'Caption' | 'TOC' | 'TOCI' | 'Index' | 'NonStruct' | 'Private' | 'H' | 'H1' | 'H2' | 'H3' | 'H4' | 'H5' | 'H6' | 'P' | 'Title' | 'FENote' | 'L' | 'LI' | 'Lbl' | 'LBody' | 'Table' | 'TR' | 'TH' | 'TD' | 'THead' | 'TBody' | 'TFoot' | 'Span' | 'Sub' | 'Em' | 'Strong' | 'Quote' | 'Note' | 'Reference' | 'BibEntry' | 'Code' | 'Link' | 'Annot' | 'Ruby' | 'RB' | 'RT' | 'RP' | 'Warichu' | 'WT' | 'WP' | 'Figure' | 'Formula' | 'Form' | 'Artifact';
```

### StructureTag

```text
interface StructureTag {
  role: StructureRole | (string & {});
  alt?: string;
  /** Replacement text used by assistive technology and text extraction. */
  actualText?: string;
  /** Expanded form of an abbreviation. */
  expandedText?: string;
  /** Exact pronunciation replacement for this structure element's content. */
  phoneme?: string;
  /** Alphabet used by phoneme; defaults to ipa when omitted. */
  phoneticAlphabet?: StructurePhoneticAlphabet;
  lang?: string;
  /** For TH: distinguishes row/column headers */
  scope?: 'row' | 'column' | 'both';
  /** Table cell row span for TH/TD structure elements. */
  rowSpan?: number;
  /** Table cell column span for TH/TD structure elements. */
  colSpan?: number;
  /** IDs of header cells associated with a TD/TH structure element. */
  headers?: string[];
  /** PDF /Layout structure attributes. */
  layout?: StructureLayoutAttributes;
  /** PDF /List /ListNumbering structure attribute for L structure elements. */
  listNumbering?: StructureListNumbering;
  id?: string;
  /** Human-readable title of the structure element (PDF /T). */
  title?: string;
  /** Deprecated structure-element revision number /R, retained for interchange. */
  revision?: number;
  /** Additional standard attribute objects, optionally revision-qualified. */
  attributes?: StructureAttribute[];
  /** UserProperties attribute owner entries. */
  userProperties?: StructureUserProperty[];
  /** Revision associated with the UserProperties attribute object. */
  userPropertiesRevision?: number;
  /** Table summary describing structure and purpose (PDF Table /Summary). */
  summary?: string;
  /** Artifact classification (PDF /Artifact /Type) for role 'Artifact'. */
  artifactType?: 'Pagination' | 'Layout' | 'Page' | 'Background';
  /** Artifact subtype (PDF /Artifact /Subtype) for pagination artifacts. */
  artifactSubtype?: 'Header' | 'Footer' | 'Watermark';
  /** Artifact bounding box in default user space. */
  artifactBBox?: [number, number, number, number];
  /** Page edges to which an artifact is logically attached. */
  artifactAttached?: ('Top' | 'Bottom' | 'Left' | 'Right')[];
  /** Treats role Artifact as the PDF 2.0 structure type instead of a marked-content artifact. */
  artifactStructureElement?: boolean;
  /** Index into the document's structure namespaces (PDF 2.0 /NS, ISO 32000-2 14.7.4). The element's /S is then interpreted within that namespace. */
  namespaceIndex?: number;
  /** Indexes into PdfBackendOptions.embeddedFiles, emitted as this element's /AF array. */
  associatedFileIndexes?: number[];
  /** PDF /PrintField structure attributes for tagged form-field content. */
  printField?: {
      role: 'radioButton' | 'checkBox' | 'pushButton' | 'textValue' | 'listBox';
      checked?: 'on' | 'off' | 'neutral';
      description?: string;
  };
  /** MathML semantic subtree for a Formula element (PDF 2.0 namespace structure). */
  mathml?: MathMlStructureNode;
}
```

### StructurePhoneticAlphabet

```text
type StructurePhoneticAlphabet = 'ipa' | 'x-sampa' | 'zh-Latn-pinyin' | 'zh-Latn-wadegile';
```

### StructureAttributeOwner

```text
type StructureAttributeOwner = 'ARIA-1.1' | 'Artifact' | 'CSS-1' | 'CSS-2' | 'CSS-3' | 'HTML-3.20' | 'HTML-4.01' | 'HTML-5.00' | 'Layout' | 'List' | 'NSO' | 'OEB-1.00' | 'PrintField' | 'RDFa-1.10' | 'RTF-1.05' | 'Table' | 'XML-1.00';
```

### StructureAttribute

```text
interface StructureAttribute {
  owner: StructureAttributeOwner;
  entries: Record<string, PdfRawValueDef>;
  /** Required for NSO and forbidden for every other owner. */
  namespaceIndex?: number;
  /** Emits this attribute object as an indirect stream rather than a dictionary. */
  streamData?: Uint8Array;
  /** Revision associated with this attribute object in the StructElem /A array. */
  revision?: number;
}
```

### StructureUserProperty

```text
interface StructureUserProperty {
  name: string;
  value: string | PdfRawValueDef;
  formattedValue?: string;
  hidden?: boolean;
}
```

### StructureNamespace

```text
type StructureNamespace = string | StructureNamespaceDefinition;
```

### StructureNamespaceDefinition

```text
interface StructureNamespaceDefinition {
  uri: string;
  /** Index into PdfBackendOptions.embeddedFiles for the namespace schema file. */
  schemaFileIndex?: number;
  /** Raw file specification when the schema is not selected from embeddedFiles. */
  schema?: PdfRawValueDef;
  /** Namespace-local role map emitted as /RoleMapNS. */
  roleMap?: Record<string, string | StructureNamespaceRoleTarget>;
}
```

### StructureNamespaceRoleTarget

```text
interface StructureNamespaceRoleTarget {
  role: string;
  /** Omit to target the default PDF 1.7 standard structure namespace. */
  namespaceIndex?: number;
}
```

### MathMlStructureNode

```text
// Semantic MathML tree embedded below a Formula structure element.
interface MathMlStructureNode {
  name: string;
  text?: string;
  attributes?: Record<string, string>;
  children?: MathMlStructureNode[];
}
```

## Referenced definitions (no direct import)

### StructureLayoutAttributes

```text
interface StructureLayoutAttributes {
  placement?: StructurePlacement;
  writingMode?: StructureWritingMode;
  bbox?: [number, number, number, number];
  width?: number | 'auto';
  height?: number | 'auto';
  startIndent?: number;
  endIndent?: number;
  textIndent?: number;
  spaceBefore?: number;
  spaceAfter?: number;
  textAlign?: StructureTextAlign;
  blockAlign?: StructureBlockAlign;
  inlineAlign?: StructureInlineAlign;
}
```

### StructureListNumbering

```text
type StructureListNumbering = 'none' | 'disc' | 'circle' | 'square' | 'decimal' | 'upper-roman' | 'lower-roman' | 'upper-alpha' | 'lower-alpha';
```

### StructurePlacement

```text
type StructurePlacement = 'block' | 'inline' | 'before' | 'start' | 'end';
```

### StructureWritingMode

```text
type StructureWritingMode = 'lr-tb' | 'rl-tb' | 'tb-rl';
```

### StructureTextAlign

```text
type StructureTextAlign = 'start' | 'center' | 'end' | 'justify';
```

### StructureBlockAlign

```text
type StructureBlockAlign = 'before' | 'middle' | 'after' | 'justify';
```

### StructureInlineAlign

```text
type StructureInlineAlign = 'start' | 'center' | 'end';
```

## Referenced contracts

* [PdfRawValueDef](../template/actions.md)
