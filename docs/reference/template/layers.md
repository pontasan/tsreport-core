---
type: reference
title: "Optional content and layer visibility"
description: "For simple layers set optionalContent.name, visible and print."
package_version: "1.0.3"
---

# Optional content and layer visibility

For simple layers set optionalContent.name, visible and print. For imported groups preserve IDs, membership and document configurations. Check both screen and print visibility.

[Usage guide](../../advanced/catalog.md) · [Import rules](../lookup.md)

## Type-only exports

### OptionalContentDef

```text
interface OptionalContentDef {
  /** Optional content group name shown by PDF viewers. */
  name: string;
  /** Initial view state. Default is true. */
  visible?: boolean;
  /** Initial print state. Default is visible. */
  print?: boolean;
  /** Original OCG or OCMD semantics retained from a PDF source. */
  membership?: PdfOptionalContentGroupDef | PdfOptionalContentMembershipDef;
  /** Catalog-level optional-content configurations shared by this membership. */
  properties?: PdfOptionalContentPropertiesDef;
}
```

### PdfOptionalContentGroupDef

```text
interface PdfOptionalContentGroupDef {
  kind: 'group';
  id: string;
  name: string;
  intents: string[];
  usage?: Record<string, PdfRawValueDef>;
}
```

### PdfOptionalContentMembershipDef

```text
interface PdfOptionalContentMembershipDef {
  kind: 'membership';
  groups: PdfOptionalContentGroupDef[];
  policy: 'AllOn' | 'AnyOn' | 'AnyOff' | 'AllOff';
  expression?: PdfOptionalContentExpressionDef;
}
```

### PdfOptionalContentExpressionDef

```text
interface PdfOptionalContentExpressionDef {
  operator: 'And' | 'Or' | 'Not';
  operands: Array<PdfOptionalContentGroupDef | PdfOptionalContentExpressionDef>;
}
```

### PdfOptionalContentPropertiesDef

```text
interface PdfOptionalContentPropertiesDef {
  groups: PdfOptionalContentGroupDef[];
  defaultConfiguration: PdfOptionalContentConfigurationDef;
  configurations: PdfOptionalContentConfigurationDef[];
}
```

### PdfOptionalContentConfigurationDef

```text
interface PdfOptionalContentConfigurationDef {
  name?: string;
  creator?: string;
  baseState: 'ON' | 'OFF' | 'Unchanged';
  on: string[];
  off: string[];
  intents: string[] | 'All';
  applications: PdfOptionalContentUsageApplicationDef[];
  order: PdfOptionalContentOrderDef[];
  listMode: 'AllPages' | 'VisiblePages';
  radioButtonGroups: string[][];
  locked: string[];
}
```

### PdfOptionalContentUsageApplicationDef

```text
interface PdfOptionalContentUsageApplicationDef {
  event: 'View' | 'Print' | 'Export';
  groupIds: string[];
  categories: Array<'CreatorInfo' | 'Language' | 'Export' | 'Zoom' | 'Print' | 'View' | 'User' | 'PageElement'>;
}
```

### PdfOptionalContentOrderDef

```text
type PdfOptionalContentOrderDef = {
  kind: 'group';
  groupId: string;
} | {
  kind: 'branch';
  label?: string;
  children: PdfOptionalContentOrderDef[];
};
```

### PdfOptionalContentStateDef

```text
type PdfOptionalContentStateDef = {
  kind: 'operator';
  value: 'ON' | 'OFF' | 'Toggle';
} | {
  kind: 'group';
  groupId: string;
};
```

## Referenced contracts

* [PdfRawValueDef](actions.md)
