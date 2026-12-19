---
type: reference
title: "Node runtime integration"
description: "NodeRuntimeBridge and installNodeRuntime."
package_version: "1.0.4"
---

# Node runtime integration

Import tsreport-core/node to install the Node bridge. Call installNodeRuntime only for a host-supplied bridge. Browser exports do not provide filesystem access.

[`tsreport-core/node`](../lookup.md) · [Load a .report file and JSON rows](../../start/file.md)

## Runtime exports

### installNodeRuntime

```text
function installNodeRuntime(runtime: NodeRuntimeBridge): void;
```

## Type-only exports

### NodeRuntimeBridge

```text
interface NodeRuntimeBridge {
  require: NodeRequire;
  execPath: string;
  randomFill(bytes: Uint8Array): void;
}
```

## Referenced definitions (no direct import)

### NodeRequire (local to NodeRuntimeBridge)

```text
type NodeRequire = (id: string) => unknown;
```
