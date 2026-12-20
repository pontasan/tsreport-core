---
type: reference
title: "Imported logical structure"
description: "ImportedStructureModel, semantic children and marked-content artifacts."
package_version: "1.1.0"
---

# Imported logical structure

Read importStructureModel() in logical order. Match artifacts separately with importMarkedContentArtifacts(). Compare actual text, table relationships, ruby and math roles with the intended structure.

[`tsreport-core`](../lookup.md) · [Build document navigation, metadata and logical structure](../../advanced/catalog.md)

## Type-only exports

### ImportedStructureNode

```text
// One imported logical structure (Tagged PDF) element.
interface ImportedStructureNode {
  role: string; // Structure type /S as written
  mappedRole?: string; // Standard role after /RoleMap resolution (only when a mapping applies)
  namespaceIndex?: number; // Index into ImportedStructureModel.namespaces for the element's explicit /NS.
  mappedNamespaceIndex?: number; // Namespace index after RoleMapNS resolution, omitted for the default namespace.
  alt?: string;
  actualText?: string;
  expandedText?: string; // Expanded form of an abbreviation (/E).
  phoneme?: string;
  phoneticAlphabet?: 'ipa' | 'x-sampa' | 'zh-Latn-pinyin' | 'zh-Latn-wadegile';
  lang?: string;
  title?: string; // Human-readable title (/T).
  summary?: string; // Table summary (/Summary), only on Table elements.
  id?: string; // Element identifier (/ID).
  idBytes?: Uint8Array; // Exact /ID byte string used by Annex O structelem resolution.
  revision?: number; // Deprecated StructElem /R revision, retained for interchange.
  attributes?: ImportedStructureAttribute[]; // Expanded /A and /C attribute objects in effective array order.
  userProperties?: ImportedStructureUserProperty[]; // Parsed /UserProperties entries.
  ruby?: ImportedRubyStructure;
  warichu?: ImportedWarichuStructure;
  mathml?: ImportedMathMlStructureNode;
  list?: ImportedListStructure;
  table?: ImportedTableStructure;
  artifact?: ImportedArtifactStructure;
  associatedFiles?: ImportedEmbeddedFile[]; // Structure-element /AF files, decoded from their shared file specifications.
  associatedFileIndexes?: number[]; // Indices into importEmbeddedFiles(), ready for Render StructureTag.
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
