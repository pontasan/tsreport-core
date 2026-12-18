---
type: reference
title: "Node runtime integration"
description: "The Node entry installs its runtime on import."
package_version: "1.0.1"
---

# Node runtime integration

The Node entry installs its runtime on import. Use installNodeRuntime only when the host supplies the bridge. Keep Node module access out of browser code.

[Usage guide](../../start/file.md) · [Import rules](../lookup.md)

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

### NodeRequire

```text
type NodeRequire = (id: string) => unknown;
```
