import { describe, expect, it } from 'vitest'
import { appendIncrementalUpdate } from '../../src/pdf/pdf-incremental.js'
import { getPdfPageCount, importPdfPage, PdfImporter } from '../../src/pdf/pdf-page-importer.js'
import { mergePdfFiles } from '../../src/pdf/pdf-import.js'
import { analyzePdfPageTransparency } from '../../src/pdf/pdf-transparency-analysis.js'
import { PdfInput, PdfCache } from '../../src/pdf/pdf-input.js'
import { parsePdf, PdfRef, readStartXref } from '../../src/pdf/pdf-parser.js'
import { rewritePdfToTraditional } from '../../src/pdf/pdf-rewrite.js'

const encoder = new TextEncoder()

interface ClassicObject {
  num: number
  generation: number
  body: string
}

interface FreeEntry {
  next: number
  generation: number
}

function classicPdf(objects: ClassicObject[], size: number, freeEntries: Map<number, FreeEntry>): Uint8Array {
  let body = '%PDF-2.0\n'
  const offsets = new Map<number, number>()
  const generations = new Map<number, number>()
  for (let i = 0; i < objects.length; i++) {
    const object = objects[i]!
    offsets.set(object.num, encoder.encode(body).length)
    generations.set(object.num, object.generation)
    body += `${object.num} ${object.generation} obj\n${object.body}\nendobj\n`
  }
  const xrefOffset = encoder.encode(body).length
  body += `xref\n0 ${size}\n`
  for (let num = 0; num < size; num++) {
    const offset = offsets.get(num)
    if (offset !== undefined) {
      body += `${String(offset).padStart(10, '0')} ${String(generations.get(num)!).padStart(5, '0')} n \n`
    } else {
      const free = freeEntries.get(num) ?? { next: 0, generation: 0xFFFF }
      body += `${String(free.next).padStart(10, '0')} ${String(free.generation).padStart(5, '0')} f \n`
    }
  }
  const root = objects.find(object => object.body.includes('/Type /Catalog'))!
  body += `trailer\n<< /Size ${size} /Root ${root.num} ${root.generation} R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  return encoder.encode(body)
}

const pageObjects = [
  { num: 1, generation: 0, body: '<< /Type /Catalog /Pages 2 0 R >>' },
  { num: 2, generation: 0, body: '<< /Type /Pages /Count 1 /Kids [3 0 R] >>' },
  { num: 3, generation: 0, body: '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 120 80] /Resources << >> >>' },
]

function pageWithXrefStream(width: number, generation: number): Uint8Array {
  let body = '%PDF-1.7\n'
  const offsets = [0]
  for (const object of pageObjects) {
    offsets.push(body.length)
    body += `${object.num} 0 obj\n${object.body}\nendobj\n`
  }
  offsets.push(body.length)
  const entries = new Uint8Array(offsets.length * (5 + width))
  const view = new DataView(entries.buffer)
  for (let i = 0; i < offsets.length; i++) {
    const at = i * (5 + width)
    entries[at] = i === 0 ? 0 : 1
    view.setUint32(at + 1, offsets[i]!)
  }
  if (width === 1) view.setUint8(5, generation)
  if (width === 2) view.setUint16(5, generation)
  return concatBytes(
    encoder.encode(body + `4 0 obj\n<< /Type /XRef /Size 5 /W [1 4 ${width}] /Root 1 0 R /Length ${entries.length} >>\nstream\n`),
    entries,
    encoder.encode(`\nendstream\nendobj\nstartxref\n${body.length}\n%%EOF\n`),
  )
}

function generationPdf(): Uint8Array {
  return classicPdf([
    { num: 1, generation: 2, body: '<< /Type /Catalog /Target 2 4 R >>' },
    { num: 2, generation: 4, body: '<< /Value 42 >>' },
  ], 4, new Map([
    [0, { next: 3, generation: 0xFFFF }],
    [3, { next: 0, generation: 1 }],
  ]))
}

function xrefStreamEntry(type: number, field1: number, field2: number): Uint8Array {
  return new Uint8Array([type, (field1 >> 8) & 0xFF, field1 & 0xFF, (field2 >> 8) & 0xFF, field2 & 0xFF])
}

function objectStreamPdf(data: string, first = 4, objectStreamGeneration = 0): Uint8Array {
  const header = encoder.encode('%PDF-2.0\n')
  const catalog = encoder.encode('1 0 obj\n<< /Type /Catalog /Target 2 0 R >>\nendobj\n')
  const objectStreamOffset = header.length + catalog.length
  const payload = encoder.encode(data)
  const objectStream = concatBytes(
    encoder.encode(`3 ${objectStreamGeneration} obj\n<< /Type /ObjStm /N 1 /First ${first} /Length ${payload.length} >>\nstream\n`),
    payload,
    encoder.encode('\nendstream\nendobj\n'),
  )
  const xrefOffset = objectStreamOffset + objectStream.length
  const entries = concatBytes(
    xrefStreamEntry(0, 0, 0xFFFF),
    xrefStreamEntry(1, header.length, 0),
    xrefStreamEntry(2, 3, 0),
    xrefStreamEntry(1, objectStreamOffset, objectStreamGeneration),
    xrefStreamEntry(1, xrefOffset, 0),
  )
  const xref = concatBytes(
    encoder.encode(`4 0 obj\n<< /Type /XRef /Size 5 /W [1 2 2] /Root 1 0 R /Length ${entries.length} >>\nstream\n`),
    entries,
    encoder.encode(`\nendstream\nendobj\nstartxref\n${xrefOffset}\n%%EOF\n`),
  )
  return concatBytes(header, catalog, objectStream, xref)
}

function cyclicExtendsPdf(): Uint8Array {
  const header = encoder.encode('%PDF-2.0\n')
  const catalog = encoder.encode('1 0 obj\n<< /Type /Catalog /Target 2 0 R >>\nendobj\n')
  const offset3 = header.length + catalog.length
  const payload3 = encoder.encode('2 0 << /Value 42 >>')
  const stream3 = concatBytes(
    encoder.encode(`3 0 obj\n<< /Type /ObjStm /N 1 /First 4 /Extends 5 0 R /Length ${payload3.length} >>\nstream\n`),
    payload3,
    encoder.encode('\nendstream\nendobj\n'),
  )
  const offset5 = offset3 + stream3.length
  const stream5 = encoder.encode('5 0 obj\n<< /Type /ObjStm /N 0 /First 0 /Extends 3 0 R /Length 0 >>\nstream\n\nendstream\nendobj\n')
  const xrefOffset = offset5 + stream5.length
  const entries = concatBytes(
    xrefStreamEntry(0, 0, 0xFFFF),
    xrefStreamEntry(1, header.length, 0),
    xrefStreamEntry(2, 3, 0),
    xrefStreamEntry(1, offset3, 0),
    xrefStreamEntry(0, 0, 0xFFFF),
    xrefStreamEntry(1, offset5, 0),
    xrefStreamEntry(1, xrefOffset, 0),
  )
  const xref = concatBytes(
    encoder.encode(`6 0 obj\n<< /Type /XRef /Size 7 /W [1 2 2] /Root 1 0 R /Length ${entries.length} >>\nstream\n`),
    entries,
    encoder.encode(`\nendstream\nendobj\nstartxref\n${xrefOffset}\n%%EOF\n`),
  )
  return concatBytes(header, catalog, stream3, stream5, xref)
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  let length = 0
  for (let i = 0; i < parts.length; i++) length += parts[i]!.length
  const out = new Uint8Array(length)
  let offset = 0
  for (let i = 0; i < parts.length; i++) {
    out.set(parts[i]!, offset)
    offset += parts[i]!.length
  }
  return out
}

describe('PDF cross-reference object identity', () => {
  it.each([[0, 0], [1, 0], [1, 255], [2, 0], [2, 65534], [2, 65535]] as const)(
    'reads a page with W[2] = %i and free head generation %i without rewriting the input',
    (width, generation) => {
      const bytes = pageWithXrefStream(width, generation)
      const original = bytes.slice()
      const doc = parsePdf(bytes, { validationMode: 'structural' })
      expect(doc.getObjectGeneration(0)).toBe(generation)
      expect(doc.getObject(0, generation)).toBeNull()
      expect(getPdfPageCount(bytes)).toBe(1)
      expect(importPdfPage(bytes, 0)).toMatchObject({ width: 120, height: 80 })
      expect(analyzePdfPageTransparency(bytes, 0).transparent).toBe(false)
      expect(parsePdf(mergePdfFiles([bytes])).getObjectGeneration(0)).toBe(65535)
      expect(bytes).toEqual(original)
      if (generation === 65535) expect(parsePdf(bytes).getObjectGeneration(0)).toBe(65535)
      else expect(() => parsePdf(bytes)).toThrow(/object 0.*generation 65535/)
    },
  )

  it('walks the free list of a classic table independently of the head generation', () => {
    const bytes = classicPdf(pageObjects, 5, new Map([
      [0, { next: 4, generation: 0 }], [4, { next: 0, generation: 2 }],
    ]))
    const doc = parsePdf(bytes, { validationMode: 'structural' })
    expect(doc.getFreeObjectNext(0)).toBe(4)
    expect(doc.getObjectGeneration(4)).toBe(2)
    expect(PdfImporter.open(bytes).pageCount).toBe(1)
    expect(() => parsePdf(bytes)).toThrow(/object 0.*generation 65535/)
  })

  it('still rejects an in-use head, dangling links, in-use links and cycles on import', () => {
    const inUse = classicPdf([{ num: 0, generation: 0, body: 'null' }, ...pageObjects], 4, new Map())
    expect(() => PdfImporter.open(inUse)).toThrow(/object 0 must be a free/)
    for (const [next, error] of [[5, /outside/], [1, /in-use/], [4, /circular/]] as const) {
      const bytes = classicPdf(pageObjects, 5, new Map([
        [0, { next: 4, generation: 0 }], [4, { next, generation: 2 }],
      ]))
      expect(() => PdfImporter.open(bytes)).toThrow(error)
    }
  })

  it('resolves only the active generation and exposes free-entry generations', () => {
    const document = parsePdf(generationPdf())
    const catalog = document.getCatalog()
    expect(document.resolve(catalog.get('Target')!)).toBeInstanceOf(Map)
    expect(document.resolve(new PdfRef(2, 3))).toBeNull()
    expect(document.getObjectGeneration(1)).toBe(2)
    expect(document.getObjectGeneration(2)).toBe(4)
    expect(document.getObjectGeneration(3)).toBe(1)
    expect(document.getObjectReferences().map(function (reference) {
      return [reference.num, reference.gen]
    })).toEqual([[1, 2], [2, 4]])
    expect(document.isObjectFree(3)).toBe(true)
    expect(document.getFreeObjectNext(0)).toBe(3)
  })

  it('rejects a generation mismatch between an xref entry and its indirect-object header', () => {
    const bytes = generationPdf()
    const text = new TextDecoder().decode(bytes).replace('00002 n', '00003 n')
    const document = parsePdf(encoder.encode(text))
    expect(() => document.getObject(1)).toThrow(/generation mismatch/)
    expect(() => parsePdf(encoder.encode(text), { validationMode: 'structural' }).getObject(1)).toThrow(/generation mismatch/)
  })

  it('rejects invalid object-zero entries and non-zero free-list cycles', () => {
    const badZero = classicPdf([
      { num: 1, generation: 0, body: '<< /Type /Catalog >>' },
    ], 2, new Map([[0, { next: 0, generation: 0 }]]))
    expect(() => parsePdf(badZero)).toThrow(/object 0.*generation 65535/)

    const cycle = classicPdf([
      { num: 1, generation: 0, body: '<< /Type /Catalog >>' },
    ], 4, new Map([
      [0, { next: 2, generation: 0xFFFF }],
      [2, { next: 3, generation: 1 }],
      [3, { next: 2, generation: 2 }],
    ]))
    expect(() => parsePdf(cycle)).toThrow(/circular free xref list/)
  })

  it('detects recursive indirect-object resolution through a stream Length reference', () => {
    const bytes = classicPdf([
      { num: 1, generation: 0, body: '<< /Type /Catalog /Data 2 0 R >>' },
      { num: 2, generation: 0, body: '<< /Length 2 0 R >>\nstream\nx\nendstream' },
    ], 3, new Map([[0, { next: 0, generation: 0xFFFF }]]))
    const document = parsePdf(bytes)
    expect(() => document.getObject(2)).toThrow(/circular indirect object resolution/)
  })

  it('preserves active generations through incremental replacement and traditional rewrite', () => {
    const source = generationPdf()
    const updated = appendIncrementalUpdate(source, [
      { num: 2, gen: 4, body: '<< /Value 84 >>' },
    ])
    const updatedDocument = parsePdf(updated)
    expect((updatedDocument.getObject(2, 4) as Map<string, unknown>).get('Value')).toBe(84)
    expect(() => appendIncrementalUpdate(source, [{ num: 2, gen: 0, body: 'null' }])).toThrow(/active generation 4/)

    const rewritten = parsePdf(rewritePdfToTraditional(updated))
    expect(rewritten.trailer.get('Root')).toEqual(new PdfRef(1, 2))
    expect(rewritten.getObjectGeneration(1)).toBe(2)
    expect(rewritten.getObjectGeneration(2)).toBe(4)
    expect(rewritten.getObjectGeneration(3)).toBe(1)
  })

  it('reuses a free object only at its active generation and rebuilds the free list', () => {
    const source = generationPdf()
    const reused = appendIncrementalUpdate(source, [
      { num: 3, gen: 1, body: '<< /Reused true >>' },
    ])
    const document = parsePdf(reused)
    expect((document.getObject(3, 1) as Map<string, unknown>).get('Reused')).toBe(true)
    expect(document.getFreeObjectNext(0)).toBe(0)
    expect(() => appendIncrementalUpdate(source, [{ num: 3, gen: 0, body: 'null' }])).toThrow(/active generation 1/)
  })

  it('resolves generation-0 compressed objects by their object-stream index', () => {
    const document = parsePdf(objectStreamPdf('2 0 << /Value 42 >>'))
    const target = document.resolve(document.getCatalog().get('Target')!) as Map<string, unknown>
    expect(target.get('Value')).toBe(42)
    expect(document.resolve(new PdfRef(2, 1))).toBeNull()
  })

  it('rejects forbidden compressed-object forms and malformed object-stream offsets', () => {
    expect(() => parsePdf(objectStreamPdf('2 0 1 0 R')).getObject(2)).toThrow(/cannot consist only of an indirect reference/)
    expect(() => parsePdf(objectStreamPdf('2 1 x<< /Value 42 >>')).getObject(2)).toThrow(/offsets must be strictly increasing from zero/)
    expect(() => parsePdf(objectStreamPdf('2 0 << /Value 42 >> true')).getObject(2)).toThrow(/trailing data in compressed object/)
    expect(() => parsePdf(objectStreamPdf('2 0 << /Value 42 >>', 4, 1)).getObject(2)).toThrow(/uncompressed generation-0 object/)
  })

  it('rejects a cycle in an object-stream Extends graph', () => {
    expect(() => parsePdf(cyclicExtendsPdf()).getObject(2)).toThrow(/circular object stream \/Extends graph/)
  })
})

describe('position-addressable PDF imports', () => {
  it('replaces the retained size and recency of a cached object, even when it grows too large', () => {
    const cache = new PdfCache<string>(10)
    cache.set(1, 'original', 6)
    cache.set(2, 'oldest', 4)
    cache.set(1, 'replacement', 4)
    cache.set(3, 'new', 6)
    expect(cache.get(2)).toBeUndefined()
    expect(cache.get(1)).toBe('replacement')
    cache.set(1, 'oversized', 11)
    expect(cache.get(1)).toBeUndefined()
    expect(cache.get(3)).toBe('new')
    cache.set(3, 'smaller', 4)
    cache.set(4, 'large', 8)
    expect(cache.get(4)).toBe('large')
    expect(cache.get(3)).toBeUndefined()
  })

  it('does not issue a read for an invalid byte interval', () => {
    const input = new PdfInput({ length: 8, read() { throw new Error('unexpected read') } })
    expect(() => input.subarray(-1, 2)).toThrow(RangeError)
    expect(() => input.subarray(4, 3)).toThrow(RangeError)
    expect(() => input.subarray(0, 9)).toThrow(RangeError)
  })

  it('finds split trailer markers and rejects missing markers in bounded reverse reads', () => {
    function read(text: string) {
      const bytes = encoder.encode(text)
      return readStartXref(new PdfInput({ length: bytes.length, read(offset, length) {
        expect(length).toBeLessThanOrEqual(65536)
        return bytes.subarray(offset, offset + length)
      } }))
    }
    const header = 'x'.repeat(100) + '\n'
    for (let split = 1; split < 5; split++) {
      expect(read(' '.repeat(65536 - 13 - split) + 'startxref\n12\n%%EOF' + ' '.repeat(65536))).toBe(12)
    }
    for (let split = 1; split < 9; split++) {
      expect(read(' '.repeat(65536 - split) + 'startxref\n12' + ' '.repeat(65536) + '\n%%EOF')).toBe(12)
    }
    let reads = 0
    const missing = new PdfInput({ length: 16 * 65536, read(_offset, length) {
      reads++
      return new Uint8Array(length)
    } })
    expect(() => readStartXref(missing)).toThrow(/final %%EOF/)
    expect(reads).toBe(17)
    expect(() => read('x'.repeat(200000))).toThrow(/final %%EOF/)
    expect(() => read('x'.repeat(200000) + '\n%%EOF')).toThrow(/startxref not found/)
    expect(() => read(header + 'startxref\n12\nfalse\n%%EOF')).toThrow(/unexpected data/)
  })

  it('reads bounded ranges, skips unrelated bytes and isolates concurrent imports and close', () => {
    const bytes = classicPdf([...pageObjects, { num: 4, generation: 0, body: '(' + 'x'.repeat(600000) + ')' }], 300, new Map())
    let closed = 0
    let largest = 0
    let read = 0
    const source = {
      length: bytes.length,
      read(offset: number, length: number) {
        largest = Math.max(largest, length)
        read += length
        return bytes.subarray(offset, offset + length)
      },
      close() { closed++ },
    }
    const a = PdfImporter.open(source)
    const b = PdfImporter.open({ length: source.length, read: source.read })
    const page = a.importPage(0)
    a.close()
    a.close()
    expect(closed).toBe(1)
    expect(() => a.importPage(0)).toThrow(/closed/)
    expect(page).toEqual(b.importPage(0))
    expect(b.importPage(0)).toEqual(importPdfPage(bytes, 0))
    b.close()
    expect(largest).toBeLessThanOrEqual(65536)
    expect(read).toBeLessThan(bytes.length)
  })

  it('accepts streams and tokens spanning windows, including a short final chunk', () => {
    const commands = ' '.repeat(130000) + '0 0 10 20 re f'
    const bytes = classicPdf([...pageObjects.slice(0, 2),
      { num: 3, generation: 0, body: pageObjects[2]!.body.slice(0, -2) + '/Contents 4 0 R >>' },
      { num: 4, generation: 0, body: `<< /Length ${commands.length} >>\nstream\n${commands}\nendstream` },
    ], 5, new Map())
    const reader = PdfImporter.open({ length: bytes.length, read(offset, length) { return bytes.subarray(offset, offset + length) } })
    expect(reader.importPage(0)).toEqual(importPdfPage(bytes, 0))
    reader.close()
  })

  it('closes owned input on a short read and propagates the original read exception', () => {
    let closes = 0
    const source = { length: 512, read() { return new Uint8Array(3) }, close() { closes++ } }
    expect(() => PdfImporter.open(source)).toThrow(/incomplete range/)
    expect(() => PdfImporter.open({ ...source, read() { throw new Error('read failed') } })).toThrow('read failed')
    expect(closes).toBe(2)
  })

  it('preserves offsets above 4 GiB in dense xref groups without visiting the gap', () => {
    const header = encoder.encode('%PDF-1.7\n')
    const base = 2 ** 32 + 65536
    let content = '\n'
    let table = 'xref\n0 301\n0000000000 65535 f \n'
    for (const obj of pageObjects) {
      table += String(base + content.length).padStart(10, '0') + ' 00000 n \n'
      content += `${obj.num} 0 obj\n${obj.body}\nendobj\n`
    }
    table += '0000000000 65535 f \n'.repeat(297)
    const tail = encoder.encode(content + table + `trailer\n<< /Size 301 /Root 1 0 R >>\nstartxref\n${base + content.length}\n%%EOF\n`)
    const doc = PdfImporter.open({ length: base + tail.length, read(offset, length) {
      if (offset >= base) return tail.subarray(offset - base, offset - base + length)
      expect(offset).toBe(0)
      const chunk = new Uint8Array(length)
      chunk.set(header)
      return chunk
    } })
    expect(doc.importPage(0).width).toBe(120)
    doc.close()
  })
})
