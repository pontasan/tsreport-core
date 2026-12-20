import { describe, it, expect } from 'vitest'
import {
  createDxf, readDxf, writeDxf, appendDxfEntity, dxfRecords, dxfHandles, dxfValue, dxfClasses,
  dxfOleFrame, dxfOleFrameFields, dxfOleEnvelope, dxfOleEnvelopeBytes, dxfTranslateOleFrame, dxfWithOleContent,
  dxfVbaProject, dxfVbaProjectFields, dxfVbaProjectRecord, setDxfOleFrame, setDxfVbaProject, appendDxfVbaProject,
  readDxfCompound, writeDxfCompound, dxfCompoundEntry, dxfDictionaryIndex, dxfDictionaryEntry,
  type DxfCompoundFile, type DxfCompoundStorage, type DxfCompoundStream, type DxfOleFrame, type DxfOleEnvelope,
  type DxfRecord, type DxfGroup
} from '../../src/index.js'

function stream(name: string, size: number): DxfCompoundStream {
  const bytes = new Uint8Array(size)
  for (let j = 0; j < size; j++)bytes[j] = (j * 17 + size) % 251
  return { name, kind: 'stream', bytes }
}
function file(version: 3 | 4 = 3, entries: DxfCompoundStorage['entries'] = []): DxfCompoundFile {
  return { version, transaction: 17, root: { kind: 'storage', name: 'Root Entry', entries } }
}
function envelope(content: Uint8Array): DxfOleEnvelope {
  return { marker: 0x5580, upperLeft: [1, 4, 7], upperRight: [6, 5, 7], lowerRight: [7, 0, 7], lowerLeft: [2, -1, 7], properties: stream('flags', 26).bytes, content }
}
const data = writeDxfCompound(file(3, [stream('Sample', 129)]))
const bytes = dxfOleEnvelopeBytes(envelope(data))
const modern: DxfOleFrame = { type: 'OLE2FRAME', version: 2, upperLeft: [1, 4, 7], lowerRight: [7, 0, 7], objectType: 2, group73: 1, label: 'OLE', bytes, chunks: 32 }
const old: DxfOleFrame = { type: 'OLEFRAME', version: 1111, omitEnd: true, bytes, chunks: 64 }
function record(type: string, groups: DxfGroup[]): DxfRecord { return { type, groups, start: 0, end: groups.length } }

describe('Embedded DXF records', () => {
  for (const format of ['ascii', 'binary'] as const) {
    for (const version of ['AC1012', 'AC1014', 'AC1015', 'AC1018', 'AC1021', 'AC1024', 'AC1027', 'AC1032'] as const) {
      it('keeps frame placement, bytes and terminators for ' + version + ' ' + format, () => {
        const doc = createDxf({ version, entities: [old, modern] })
        const encoded = writeDxf(doc, { format })
        const d = readDxf(encoded)
        const [first, second] = dxfRecords(d)
        expect(dxfValue(first!, 1)).toBeUndefined()
        expect(dxfValue(second!, 1)).toBe('OLE')
        expect(dxfValue(second!, 90)).toBe(data.length + 128)
        expect(dxfOleFrame(first!)).toMatchObject(old)
        const v = dxfOleFrame(second!)
        expect(v).toMatchObject(modern)
        expect(dxfOleEnvelope(v)).toMatchObject(envelope(data))
        const moved = dxfTranslateOleFrame(v, [3, -5, 2])
        setDxfOleFrame(d, second!, moved)
        const revised = dxfOleFrame(dxfRecords(readDxf(writeDxf(d, { format })))[1]!)
        expect(revised).toMatchObject({ upperLeft: [4, -1, 9], lowerRight: [10, -5, 9] })
        expect(dxfOleEnvelope(revised)).toMatchObject({ upperRight: [9, 0, 9], lowerLeft: [5, -6, 9], content: data })
      })
    }
    it('writes a project dictionary and replaces its stream in ' + format, () => {
      const doc = createDxf()
      expect(dxfVbaProjectRecord(doc)).toBeUndefined()
      const handle = appendDxfVbaProject(doc, { type: 'VBA_PROJECT', bytes: data, chunks: 61, xdata: [{ application: 'ATTACHED', groups: [{ code: 1070, value: 2 }] }] })
      const out = readDxf(writeDxf(doc, { format }))
      const r = dxfVbaProjectRecord(out)!
      expect(dxfValue(r, 5)).toBe(handle)
      expect(dxfVbaProject(r).bytes).toEqual(data)
      expect(dxfClasses(out).find(c => c.name === 'VBA_PROJECT')!.instances).toBe(1)
      expect(dxfDictionaryEntry(dxfDictionaryIndex(out), ['ACAD_VBA', 'VBAProject'])!.start).toBe(r.start)
      expect(dxfRecords(out, 'TABLES').some(t => t.type === 'APPID' && dxfValue(t, 2) === 'ATTACHED')).toBe(true)
      const larger = writeDxfCompound(file(4, [stream('Example', 5000)]))
      setDxfVbaProject(out, r, { type: 'VBA_PROJECT', bytes: larger })
      expect(dxfVbaProject(dxfHandles(out).get(handle)!).bytes).toEqual(larger)
      expect(dxfVbaProject(dxfVbaProjectRecord(out)!).xdata![0]!.application).toBe('ATTACHED')
      expect(() => setDxfVbaProject(out, r, { type: 'VBA_PROJECT', bytes: data })).toThrow(/Stale/)
      const before = writeDxf(out)
      expect(() => appendDxfVbaProject(out, { type: 'VBA_PROJECT', bytes: data })).toThrow(/Duplicate/)
      expect(writeDxf(out)).toEqual(before)
    })
  }
  it('propagates paper space and handles long lists of chunks', () => {
    const d = createDxf()
    const id = appendDxfEntity(d, { ...modern, paper: true, bytes: new Uint8Array(140000), chunks: 1 })
    const r = dxfHandles(d).get(id)!
    expect(dxfValue(r, 67)).toBe(1)
    expect(dxfValue(r, 72)).toBe(1)
    expect(dxfOleFrame(r).bytes.length).toBe(140000)
    expect(() => setDxfOleFrame(d, r, { ...modern, paper: false })).toThrow(/space/)
    expect(() => appendDxfEntity(d, { ...modern, paper: true }, 'model')).toThrow(/space/)
  })
  it('preserves unusual chunk boundaries, zero bytes and unknown envelopes', () => {
    const part = Uint8Array.of(2, 3, 5, 7, 11, 13)
    const fields = dxfOleFrameFields({ ...old, chunks: [1, 2, 0, 3], bytes: part })
    const frame = dxfOleFrame(record('OLEFRAME', fields))
    expect(frame.chunks).toEqual([1, 2, 0, 3])
    expect(dxfOleFrameFields(frame)).toEqual(fields)
    expect(dxfOleEnvelope(frame)).toBeUndefined()
    expect(() => dxfTranslateOleFrame(frame, [1, 2])).toThrow()
    expect(() => dxfOleFrameFields({ ...frame, chunks: [2, 2] })).toThrow()
    expect(() => dxfVbaProjectFields({ type: 'VBA_PROJECT', bytes: part, chunks: 128 })).toThrow()
  })
  it('preserves a declared size discrepancy until content is replaced', () => {
    const h = { ...envelope(data), marker: 0x5581 as const, sizeDelta: 512 }
    const v = { ...modern, bytes: dxfOleEnvelopeBytes(h) }
    expect(dxfOleEnvelope(v)).toEqual(h)
    const changed = dxfWithOleContent(v, Uint8Array.of(1, 2, 3))
    expect(dxfOleEnvelope(changed)!.sizeDelta).toBe(0)
    expect(dxfOleEnvelope(changed)!.content).toEqual(Uint8Array.of(1, 2, 3))
    expect(dxfOleFrameFields(changed).find(g => g.code === 90)!.value).toBe(131)
  })
  it('validates lengths, end markers, object type and paper flag', () => {
    for (const [code, value] of [[90, -1], [90, bytes.length + 1], [90, 0xffffffff], [1, 'NO'], [71, 0], [72, 2]] as const) {
      const fields = dxfOleFrameFields(modern).map(g => g.code === code ? { code, value } : g)
      expect(() => dxfOleFrame(record('OLE2FRAME', fields))).toThrow()
    }
    expect(() => dxfOleEnvelope({ ...old, bytes: bytes.slice(0, 125) })).toThrow(/Truncated/)
    expect(() => dxfOleEnvelopeBytes({ ...envelope(data), properties: new Uint8Array(25) })).toThrow()
    const project = dxfVbaProjectFields({ type: 'VBA_PROJECT', bytes: data })
    expect(() => dxfVbaProject(record('VBA_PROJECT', project.slice(0, -1)))).toThrow(/length/)
  })
})

describe('Compound containers in DXF', () => {
  for (const version of [3, 4] as const) {
    it('separates small and regular streams, including boundary sizes, in version ' + version, () => {
      const sizes = [0, 1, 63, 64, 65, 511, 512, 513, 4095, 4096, 4097]
      const folder: DxfCompoundStorage = {
        kind: 'storage', name: 'Sub', state: 42, created: 12345678901234567n, modified: 9n,
        classId: stream('id', 16).bytes, entries: sizes.map((size, i) => stream('File' + i, size))
      }
      const input = file(version, [folder, stream('Other', 4096)])
      const b = writeDxfCompound(input), h = new DataView(b.buffer)
      expect(h.getUint16(26, true)).toBe(version)
      expect(h.getUint16(30, true)).toBe(version === 3 ? 9 : 12)
      expect(h.getUint32(56, true)).toBe(4096)
      const v = readDxfCompound(b)
      expect(v.transaction).toBe(17)
      expect(dxfCompoundEntry(v, ['sub'])).toMatchObject(folder)
      for (const [i, size] of sizes.entries()) expect(dxfCompoundEntry(v, ['SUB', 'file' + i])).toEqual(stream('File' + i, size))
      expect(dxfCompoundEntry(v, ['Other', 'File0'])).toBeUndefined()
      expect(dxfCompoundEntry(v, ['Missing'])).toBeUndefined()
      expect(writeDxfCompound(v)).toEqual(b)
    })
    it('handles empty root and unaligned byte windows in version ' + version, () => {
      const b = writeDxfCompound(file(version))
      const window = new Uint8Array(b.length + 13)
      window.set(b, 7)
      expect(readDxfCompound(window.subarray(7, -6)).root.entries.length).toBe(0)
    })
  }
  it('chains external allocation tables and rejects a cyclic link', () => {
    const s = stream('Large', 16 * 1024 * 1024)
    const b = writeDxfCompound(file(3, [s]))
    const view = new DataView(b.buffer)
    expect(view.getUint32(72, true)).toBeGreaterThan(1)
    const result = dxfCompoundEntry(readDxfCompound(b), ['Large']) as DxfCompoundStream
    expect(result.bytes.length).toBe(s.bytes.length)
    expect(result.bytes.every((x, i) => x === s.bytes[i])).toBe(true)
    const first = view.getUint32(68, true)
    view.setUint32((first + 2) * 512 - 4, first, true)
    expect(() => readDxfCompound(b)).toThrow(/allocation table/)
  })
  it('rejects collisions, cycles, invalid names and impossible stream metadata', () => {
    const folder: DxfCompoundStorage = { name: 'Loop', kind: 'storage', entries: [] }
    folder.entries = [folder]
    expect(() => writeDxfCompound(file(3, [folder]))).toThrow(/Repeated/)
    expect(() => writeDxfCompound(file(3, [stream('Data', 1), stream('DATA', 2)]))).toThrow(/Duplicate/)
    for (const name of ['', 'A'.repeat(32), 'one/two', 'a\0b']) expect(() => writeDxfCompound(file(3, [stream(name, 1)]))).toThrow(/name/)
    expect(() => writeDxfCompound(file(3, [{ ...folder, entries: [], classId: bytes }]))).toThrow(/class ID/)
  })
  it('rejects impossible sector counts and shared or cyclic stream chains', () => {
    const b = writeDxfCompound(file(3, [stream('A', 5000), stream('B', 5000)]))
    const h = new DataView(b.buffer), fat = (h.getUint32(76, true) + 1) * 512
    const first = h.getUint32(512 + 128 + 116, true)
    for (const [at, n] of [[0, 0], [44, 0xffffffff], [48, 0x7fffffff], [fat + 4 * first, first], [512 + 256 + 116, first], [512 + 76, 0], [512 + 128 + 76, 0], [512 + 128 + 120, 0xfffffffe]] as const) {
      const broken = b.slice()
      new DataView(broken.buffer).setUint32(at, n, true)
      expect(() => readDxfCompound(broken)).toThrow()
    }
    expect(() => readDxfCompound(b.subarray(0, -1))).toThrow(/length/)
  })
  it('detects overlapping mini streams before reading beyond the root', () => {
    const b = writeDxfCompound(file(3, [stream('A', 3), stream('B', 3)]))
    new DataView(b.buffer).setUint32(512 + 256 + 116, 0, true)
    expect(() => readDxfCompound(b)).toThrow(/Reused/)
  })
})
