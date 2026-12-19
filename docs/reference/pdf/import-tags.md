---
type: reference
title: "Imported logical structure"
description: "Traverse semantic children in structure order."
package_version: "1.0.3"
---

# Imported logical structure

Traverse semantic children in structure order. Check actual text, artifacts, table relationships, ruby and mathematical roles separately from visual drawing order.

[Usage guide](../../advanced/catalog.md) · [Import rules](../lookup.md)

## Type-only exports

### ImportedStructureNode

```text
// One imported logical structure (Tagged PDF) element.
interface ImportedStructureNode {
  /** Structure type /S as written */
  role: string;
  /** Standard role after /RoleMap resolution (only when a mapping applies) */
  mappedRole?: string;
  /** Index into ImportedStructureModel.namespaces for the element's explicit /NS. */
  namespaceIndex?: number;
  /** Namespace index after RoleMapNS resolution, omitted for the default namespace. */
  mappedNamespaceIndex?: number;
  alt?: string;
  actualText?: string;
  /** Expanded form of an abbreviation (/E). */
  expandedText?: string;
  phoneme?: string;
  phoneticAlphabet?: 'ipa' | 'x-sampa' | 'zh-Latn-pinyin' | 'zh-Latn-wadegile';
  lang?: string;
  /** Human-readable title (/T). */
  title?: string;
  /** Table summary (/Summary), only on Table elements. */
  summary?: string;
  /** Element identifier (/ID). */
  id?: string;
  /** Exact /ID byte string used by Annex O structelem resolution. */
  idBytes?: Uint8Array;
  /** Deprecated StructElem /R revision, retained for interchange. */
  revision?: number;
  /** Expanded /A and /C attribute objects in effective array order. */
  attributes?: ImportedStructureAttribute[];
  /** Parsed /UserProperties entries. */
  userProperties?: ImportedStructureUserProperty[];
  ruby?: ImportedRubyStructure;
  warichu?: ImportedWarichuStructure;
  mathml?: ImportedMathMlStructureNode;
  list?: ImportedListStructure;
  table?: ImportedTableStructure;
  artifact?: ImportedArtifactStructure;
  /** Structure-element /AF files, decoded from their shared file specifications. */
  associatedFiles?: ImportedEmbeddedFile[];
  /** Indices into importEmbeddedFiles(), ready for Render StructureTag. */
  associatedFileIndexes?: number[];
  content: ImportedStructureContent[];
  children: ImportedStructureNode[];
}
```

### ImportedStructureContent

```text
// Marked-content or annotation reference inside a structure element.
type ImportedStructureContent = {
  kind: 'mcid';
  pageIndex: number;
  mcid: number;
  streamObject?: {
      objectNumber: number;
      generation: number;
      structParents: number;
  };
} | {
  kind: 'annotation';
  pageIndex: number;
  annotationIndex: number;
  objectNumber: number;
  generation: number;
} | {
  kind: 'object';
  pageIndex?: number;
  objectNumber: number;
  generation: number;
};
```

### ImportedStructureModel

```text
// Document-wide Tagged PDF dictionaries and logical roots.
interface ImportedStructureModel {
  roots: ImportedStructureNode[];
  roleMap: Record<string, string>;
  classMap: Record<string, PdfRawValueDef>;
  namespaces: ImportedStructureNamespace[];
  pronunciationLexicons: ImportedPronunciationLexicon[];
  pronunciationLexiconFileIndexes?: number[];
  parentTreeNextKey?: number;
}
```

### ImportedStructureAttribute

```text
interface ImportedStructureAttribute {
  owner: string;
  entries: Record<string, PdfRawValueDef>;
  namespaceIndex?: number;
  streamData?: Uint8Array;
  revision?: number;
  className?: string;
}
```

### ImportedStructureUserProperty

```text
interface ImportedStructureUserProperty {
  name: string;
  value: PdfRawValueDef;
  formattedValue?: string;
  hidden?: boolean;
  revision?: number;
}
```

### ImportedStructureNamespace

```text
interface ImportedStructureNamespace {
  uri: string;
  entries: Record<string, PdfRawValueDef>;
  schemaFileIndex?: number;
  schema?: PdfRawValueDef;
  roleMap: Record<string, ImportedStructureNamespaceRoleTarget>;
}
```

### ImportedStructureNamespaceRoleTarget

```text
interface ImportedStructureNamespaceRoleTarget {
  role: string;
  namespaceIndex?: number;
}
```

### ImportedPronunciationLexicon

```text
interface ImportedPronunciationLexicon {
  file: ImportedEmbeddedFile;
  fileIndex?: number;
  lexicon: PdfPronunciationLexicon;
}
```

### ImportedRubyStructure

```text
interface ImportedRubyStructure {
  bases: ImportedStructureNode[];
  rubyTexts: ImportedStructureNode[];
  punctuations: ImportedStructureNode[];
}
```

### ImportedWarichuStructure

```text
interface ImportedWarichuStructure {
  texts: ImportedStructureNode[];
  punctuations: ImportedStructureNode[];
}
```

### ImportedListStructure

```text
interface ImportedListStructure {
  numbering?: string;
  continuedList?: boolean;
  continuedFrom?: string;
}
```

### ImportedTableStructure

```text
interface ImportedTableStructure {
  rowSpan?: number;
  colSpan?: number;
  scope?: string;
  headerIds?: string[];
  headerElementIndexes?: number[];
}
```

### ImportedArtifactStructure

```text
interface ImportedArtifactStructure {
  type?: string;
  subtype?: string;
  bbox?: [number, number, number, number];
  attached?: string[];
}
```

### ImportedMarkedContentArtifact

```text
interface ImportedMarkedContentArtifact extends ImportedArtifactStructure {
  pageIndex: number;
  actualText?: string;
  lang?: string;
  streamObject?: {
      objectNumber: number;
      generation: number;
  };
}
```

## Referenced contracts

* [ImportedEmbeddedFile](import-catalog.md)
* [ImportedMathMlStructureNode](import.md)
* [PdfPronunciationLexicon](metadata.md)
* [PdfRawValueDef](../template/actions.md)
