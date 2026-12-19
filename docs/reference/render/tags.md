---
type: reference
title: "Structure tags and accessibility attributes"
description: "StructureTag, roles, namespaces and accessibility attributes."
package_version: "1.0.4"
---

# Structure tags and accessibility attributes

Set doc.tagged and doc.lang. Assign roles and appropriate replacement text to content. Check the imported structure model after export.

[`tsreport-core`](../lookup.md) · [Build document navigation, metadata and logical structure](../../advanced/catalog.md)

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
  actualText?: string; // Replacement text used by assistive technology and text extraction.
  expandedText?: string; // Expanded form of an abbreviation.
  phoneme?: string; // Exact pronunciation replacement for this structure element's content.
  phoneticAlphabet?: StructurePhoneticAlphabet; // Alphabet used by phoneme; defaults to ipa when omitted.
  lang?: string;
  scope?: 'row' | 'column' | 'both'; // For TH: distinguishes row/column headers
  rowSpan?: number; // Table cell row span for TH/TD structure elements.
  colSpan?: number; // Table cell column span for TH/TD structure elements.
  headers?: string[]; // IDs of header cells associated with a TD/TH structure element.
  layout?: StructureLayoutAttributes; // PDF /Layout structure attributes.
  listNumbering?: StructureListNumbering; // PDF /List /ListNumbering structure attribute for L structure elements.
  id?: string;
  title?: string; // Human-readable title of the structure element (PDF /T).
  revision?: number; // Deprecated structure-element revision number /R, retained for interchange.
  attributes?: StructureAttribute[]; // Additional standard attribute objects, optionally revision-qualified.
  userProperties?: StructureUserProperty[]; // UserProperties attribute owner entries.
  userPropertiesRevision?: number; // Revision associated with the UserProperties attribute object.
  summary?: string; // Table summary describing structure and purpose (PDF Table /Summary).
  artifactType?: 'Pagination' | 'Layout' | 'Page' | 'Background'; // Artifact classification (PDF /Artifact /Type) for role 'Artifact'.
  artifactSubtype?: 'Header' | 'Footer' | 'Watermark'; // Artifact subtype (PDF /Artifact /Subtype) for pagination artifacts.
  artifactBBox?: [number, number, number, number]; // Artifact bounding box in default user space.
  artifactAttached?: ('Top' | 'Bottom' | 'Left' | 'Right')[]; // Page edges to which an artifact is logically attached.
  artifactStructureElement?: boolean; // Treats role Artifact as the PDF 2.0 structure type instead of a marked-content artifact.
  namespaceIndex?: number; // Index into the document's structure namespaces (PDF 2.0 /NS, ISO 32000-2 14.7.4). The element's /S is then interpreted within that namespace.
  associatedFileIndexes?: number[]; // Indexes into PdfBackendOptions.embeddedFiles, emitted as this element's /AF array.
  /** PDF /PrintField structure attributes for tagged form-field content. */
  printField?: {
    role: 'radioButton' | 'checkBox' | 'pushButton' | 'textValue' | 'listBox';
    checked?: 'on' | 'off' | 'neutral';
    description?: string;
  };
  mathml?: MathMlStructureNode; // MathML semantic subtree for a Formula element (PDF 2.0 namespace structure).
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
  namespaceIndex?: number; // Required for NSO and forbidden for every other owner.
  streamData?: Uint8Array; // Emits this attribute object as an indirect stream rather than a dictionary.
  revision?: number; // Revision associated with this attribute object in the StructElem /A array.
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
  schemaFileIndex?: number; // Index into PdfBackendOptions.embeddedFiles for the namespace schema file.
  schema?: PdfRawValueDef; // Raw file specification when the schema is not selected from embeddedFiles.
  roleMap?: Record<string, string | StructureNamespaceRoleTarget>; // Namespace-local role map emitted as /RoleMapNS.
}
```

### StructureNamespaceRoleTarget

```text
interface StructureNamespaceRoleTarget {
  role: string;
  namespaceIndex?: number; // Omit to target the default PDF 1.7 standard structure namespace.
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

### StructureLayoutAttributes (local to StructureTag)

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

### StructureListNumbering (local to StructureTag)

```text
type StructureListNumbering = 'none' | 'disc' | 'circle' | 'square' | 'decimal' | 'upper-roman' | 'lower-roman' | 'upper-alpha' | 'lower-alpha';
```

### StructurePlacement (local to StructureLayoutAttributes)

```text
type StructurePlacement = 'block' | 'inline' | 'before' | 'start' | 'end';
```

### StructureWritingMode (local to StructureLayoutAttributes)

```text
type StructureWritingMode = 'lr-tb' | 'rl-tb' | 'tb-rl';
```

### StructureTextAlign (local to StructureLayoutAttributes)

```text
type StructureTextAlign = 'start' | 'center' | 'end' | 'justify';
```

### StructureBlockAlign (local to StructureLayoutAttributes)

```text
type StructureBlockAlign = 'before' | 'middle' | 'after' | 'justify';
```

### StructureInlineAlign (local to StructureLayoutAttributes)

```text
type StructureInlineAlign = 'start' | 'center' | 'end';
```

## Referenced contracts

* [PdfRawValueDef](../template/actions.md)
