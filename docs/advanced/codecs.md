---
type: recipe
title: "Choose a decoder or compression wrapper"
description: "Distinguish metadata from pixels and pair binary operations with the correct stream format."
package_version: "1.1.0"
---

# Choose a decoder or compression wrapper

* For base64, data URI or bytes call `normalizeImageData` before `detectImageFormat`. Fetch remote URLs in the host. Use `getImageDimensions` for JPEG, PNG, WebP or AVIF pixel dimensions or [DXF](../reference/assets/dxf.md) intrinsic `pt` dimensions (`null` for SVG or unknown), or `parsePngInfo`, `parseJpegInfo`, `parseWebpInfo`, `parseAvifInfo` for container metadata.
* Use [decodePng and decodeJpegToRgba](../reference/assets/images.md) for display pixels. JPEG component workflows can use `decodeJpegSamples` or `decodeJpegToRgbaWithSamples`. For JBIG2 pass the globals separately and select `decodeJbig2Pages` for multiple images.
* [decodeWebp and decodeAvif](../reference/assets/modern.md) use the external Node decoder. Supply optional `sharp` in the application. Frame index 0 is the supported AVIF frame. Gain-map headroom and transfer-control requests throw. `extractPrimaryAv1Payload` always throws. For browser PDF use [image preparation](../elements/images.md). Prefer per-render decoder injection to changing the process-wide default.
* Pair raw `deflate` with `inflate`, zlib streams with `zlibInflate`, gzip streams with `gzipInflate` and Brotli with `brotliDecompress`. Use [Graphite LZ4 helpers](../reference/fonts/graphite.md) only for matching blocks. Verify decompressed length and wrapper before interpreting bytes.

```ts
import { BinaryWriter, BinaryReader, zlibDeflate, zlibInflate } from 'tsreport-core'

const writer = new BinaryWriter()
writer.writeTag('DATA')
writer.writeUint32(42)
const decoded = zlibInflate(zlibDeflate(writer.toUint8Array()))
const reader = new BinaryReader(Uint8Array.from(decoded).buffer)
if (reader.readTag() !== 'DATA' || reader.readUint32() !== 42 || reader.remaining !== 0)
  throw new Error('Binary round trip failed')
```

For a view over an ArrayBuffer use `new BinaryReader(view.buffer, view.byteOffset, view.byteLength)`. [Sub-readers](../reference/assets/binary.md) share the same bytes.
