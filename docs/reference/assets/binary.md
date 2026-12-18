---
type: reference
title: "Binary I/O and compressed streams"
description: "Choose a matching stream wrapper."
package_version: "1.0.1"
---

# Binary I/O and compressed streams

Choose a matching stream wrapper. Preserve byte offsets for sub-readers. Decompress with the correct dictionary and verify the decoded length or content.

[Usage guide](../../advanced/codecs.md) · [Import rules](../lookup.md)

## Runtime exports

### BinaryReader

```text
// DataView-based binary reader No dependency on Node.js Buffer; works in both browsers and Node.js Can create zero-copy sub-readers
class BinaryReader {
  constructor(buffer: ArrayBuffer, offset?: number, length?: number);
  /** Current read position */
  get position(): number;
  /** Set the read position */
  set position(value: number);
  /** Length of the data */
  get length(): number;
  /** The underlying ArrayBuffer */
  get buffer(): ArrayBuffer;
  /** Absolute offset within the underlying ArrayBuffer */
  get absoluteOffset(): number;
  /** Number of remaining bytes */
  get remaining(): number;
  /** Create a zero-copy sub-reader Shares the underlying ArrayBuffer and reads the specified range */
  subReader(offset: number, length: number): BinaryReader;
  /** Move the read position */
  seek(offset: number): void;
  /** Move the read position relatively */
  skip(bytes: number): void;
  readUint8(): number;
  readUint16(): number;
  readUint32(): number;
  readInt8(): number;
  readInt16(): number;
  readInt32(): number;
  readInt64(): bigint;
  readUint64(): bigint;
  /** Fixed (16.16 fixed-point) */
  readFixed(): number;
  /** F2DOT14 (2.14 fixed-point) */
  readF2Dot14(): number;
  /** FWord (Int16) */
  readFWord(): number;
  /** UFWord (Uint16) */
  readUFWord(): number;
  /** LONGDATETIME (Int64, seconds since 1904-01-01) */
  readLongDateTime(): bigint;
  /** Tag (4-byte ASCII string) */
  readTag(): string;
  /** Read the specified number of bytes as a Uint8Array (copy) */
  readBytes(length: number): Uint8Array;
  /** Read the specified number of elements as a Uint16Array (big-endian → native) */
  readUint16Array(count: number): Uint16Array;
  /** Read the specified number of elements as an Int16Array (big-endian → native) */
  readInt16Array(count: number): Int16Array;
  /** Read the specified number of elements as a Uint32Array (big-endian → native) */
  readUint32Array(count: number): Uint32Array;
  /** Read at a given offset (does not change the position) */
  getUint8At(offset: number): number;
  getUint16At(offset: number): number;
  getUint32At(offset: number): number;
  getInt16At(offset: number): number;
  getInt32At(offset: number): number;
  /** Read an ASCII string */
  readAscii(length: number): string;
  /** Read a UTF-16BE string */
  readUtf16Be(byteLength: number): string;
}
```

### BinaryWriter

```text
// Binary writer (for subset output) Grows the buffer dynamically
class BinaryWriter {
  constructor(initialCapacity?: number);
  /** Current write position */
  get position(): number;
  /** Set the write position */
  set position(value: number);
  /** Get the written data as an ArrayBuffer */
  toArrayBuffer(): ArrayBuffer;
  /** Get the written data as a Uint8Array */
  toUint8Array(): Uint8Array;
  writeUint8(value: number): void;
  writeUint16(value: number): void;
  writeUint32(value: number): void;
  writeInt16(value: number): void;
  writeInt32(value: number): void;
  writeTag(tag: string): void;
  writeBytes(bytes: Uint8Array): void;
  /** Pad to a 4-byte boundary */
  pad4(): void;
}
```

### brotliCompress

```text
// Compresses bytes as an RFC 7932 Brotli stream.
function brotliCompress(data: Uint8Array, options?: BrotliCompressionOptions): Uint8Array;
```

### brotliDecompress

```text
// Decompresses an RFC 7932 Brotli stream.
function brotliDecompress(data: Uint8Array, expectedOutputSize?: number): Uint8Array;
```

### deflate

```text
function deflate(data: Uint8Array, maxChain?: number): Uint8Array;
```

### zlibDeflate

```text
// Compress in zlib format (RFC 1950) 2-byte header + raw deflate + 4-byte Adler-32
function zlibDeflate(data: Uint8Array, maxChain?: number): Uint8Array;
```

### inflate

```text
// Pure JavaScript inflate (deflate decompression) implementation RFC 1951 compliant Used for decompressing WOFF tables No external dependencies, works in both Node.js and browsers Decompress deflate-compressed data
function inflate(data: Uint8Array, outputSize?: number, dictionary?: Uint8Array, windowSize?: number): Uint8Array;
```

### zlibInflate

```text
// Decompress zlib-format (RFC 1950) data Validates the RFC 1950 header and Adler-32 checksum.
function zlibInflate(data: Uint8Array, dictionary?: Uint8Array): Uint8Array;
```

### gzipInflate

```text
// Decompresses one or more RFC 1952 gzip members with full header/trailer validation.
function gzipInflate(data: Uint8Array): Uint8Array;
```

## Type-only exports

### BrotliCompressionOptions

```text
interface BrotliCompressionOptions {
  quality?: number;
  windowBits?: number;
  mode?: 'generic' | 'text' | 'font';
  sizeHint?: number;
}
```
