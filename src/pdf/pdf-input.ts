/** Stable, position-addressable PDF input. Each read returns exactly length bytes.
 * Supply close only when transferring ownership to the importer. */
export interface PdfByteSource {
  readonly length: number
  read(offset: number, length: number): Uint8Array
  close?(): void
}

const WINDOW = 64 * 1024

/** One lexer window per input. Returned streams never retain the lexer window. */
export class PdfInput {
  readonly length: number
  private start = 0
  private window: Uint8Array = new Uint8Array(0)

  constructor(private source: PdfByteSource) {
    this.length = source.length
    if (!Number.isSafeInteger(this.length) || this.length < 0) throw new Error('PDF input error: invalid source length')
  }

  byte(offset: number): number | undefined {
    if (offset < 0 || offset >= this.length) return undefined
    if (offset < this.start || offset >= this.start + this.window.length) {
      const start = Math.floor(offset / WINDOW) * WINDOW
      this.window = this.read(start, Math.min(WINDOW, this.length - start))
      this.start = start
    }
    return this.window[offset - this.start]
  }

  private read(offset: number, length: number): Uint8Array {
    const bytes = this.source.read(offset, length)
    if (bytes.length !== length) throw new Error('PDF input error: incomplete range read at ' + offset)
    return bytes
  }

  /** Borrow the current window or read the previous block, including the marker overlap. */
  blockBefore(end: number, minimum: number): Uint8Array {
    if (end - minimum >= this.start && end <= this.start + this.window.length) {
      return this.window.subarray(0, end - this.start)
    }
    // Align the initial tail read. Subsequent reverse reads use a full window.
    const start = end > this.start + this.window.length
      ? Math.max(end - WINDOW, Math.floor((end - minimum) / WINDOW) * WINDOW)
      : Math.max(0, end - WINDOW)
    this.window = this.read(start, end - start)
    this.start = start
    return this.window
  }

  subarray(start: number, end: number): Uint8Array {
    if (start < 0 || end < start || end > this.length) throw new RangeError('PDF input error: invalid byte range')
    if (start >= this.start && end <= this.start + this.window.length) {
      return new Uint8Array(this.window.subarray(start - this.start, end - this.start))
    }
    const result = new Uint8Array(end - start)
    for (let pos = start; pos < end; pos += WINDOW) {
      result.set(this.read(pos, Math.min(WINDOW, end - pos)), pos - start)
    }
    return result
  }
}

export type PdfBytes = Uint8Array | PdfInput

export function byteAt(bytes: PdfBytes, index: number): number | undefined {
  return bytes instanceof PdfInput ? bytes.byte(index) : bytes[index]
}

/** LRU measured in retained bytes. Oversized values are used only by their caller. */
export class PdfCache<T> {
  private readonly items = new Map<number, { value: T, size: number }>()
  private retained = 0

  constructor(private readonly limit: number) {}

  get(key: number): T | undefined {
    const item = this.items.get(key)
    if (item === undefined) return undefined
    if (this.limit !== Infinity) {
      this.items.delete(key)
      this.items.set(key, item)
    }
    return item.value
  }

  set(key: number, value: T, size: number): void {
    const previous = this.items.get(key)
    if (previous !== undefined) {
      this.items.delete(key)
      this.retained -= previous.size
    }
    if (size > this.limit) return
    while (this.retained + size > this.limit) {
      const oldest = this.items.keys().next().value!
      this.retained -= this.items.get(oldest)!.size
      this.items.delete(oldest)
    }
    this.items.set(key, { value, size })
    this.retained += size
  }
}
