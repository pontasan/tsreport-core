import { describe, it, expect } from 'vitest'
import {
  createDxf, readDxf, writeDxf, dxfRecords, dxfValue, dxfClasses, dxfHandles, dxfDictionaryEntry, dxfDictionaryIndex,
  dxfProxy, dxfProxyClass, dxfProxyFields, dxfProxyReferences, dxfRebindProxy, dxfProxyLinks, dxfProxyVariable, dxfProxyVariableSubclass,
  appendDxfProxyClass, appendDxfEntity, appendDxfProxyObject, setDxfProxy, dxfProxyGraphicBytes,
  dxfProxyGraphics, setDxfProxyGraphics, dxfGraphicCommand, dxfGraphicCommandBytes,
  type DxfBinaryProxy, type DxfProxy, type DxfClass, type DxfGraphicCommand, type DxfGroup, type DxfRecord
} from '../../src/index.js'

const shape: DxfClass = { name: 'SHAPE_SAMPLE', className: 'SampleShape', application: 'Sample', proxyFlags: 1, wasProxy: true, isEntity: true }
const note: DxfClass = { ...shape, name: 'NOTE_SAMPLE', className: 'SampleNote', isEntity: false }
const command = dxfGraphicCommandBytes({ type: 6, points: [[0, 0, 0], [10, 2, 1]] })
const graphics = dxfProxyGraphicBytes([command])
const payload = { bits: 11, bytes: Uint8Array.of(13, 171) }
const binary: DxfBinaryProxy = { storage: 'binary', sizeCodes: 'narrow', payload, references: [] }
const entity = { type: 'ACAD_PROXY_ENTITY', classId: 500, data: { ...binary, graphics } } as const
function mock(groups: DxfGroup[], type = 'ACAD_PROXY_OBJECT'): DxfRecord { return { groups, type, start: 0, end: groups.length } }
const bytes = (n: number) => Uint8Array.from({ length: n }, (_, i) => i % 251)
describe('Proxy records', () => {
  for (const format of ['ascii', 'binary'] as const) {
    for (const version of ['AC1012', 'AC1014', 'AC1015', 'AC1018', 'AC1021', 'AC1024', 'AC1027', 'AC1032'] as const) {
      it('maintains proxy class order and graphic boundaries in ' + version + ' ' + format, () => {
        const wide = version >= 'AC1024'
        const data: DxfBinaryProxy = {
          ...binary, graphics, sizeCodes: wide ? 'wide' : 'narrow',
          auxiliary: wide ? { bits: 1017, bytes: bytes(128) } : undefined,
          payload: { bits: 2040, bytes: bytes(255), ...(wide ? { trailingByte: 13 } : {}) },
          original: { version: 29, maintenance: 225, format: 0, position: wide ? 'before' : 'after' }
        }
        const doc = createDxf({ version, classes: [shape, note], entities: [{ ...entity, data }] })
        appendDxfEntity(doc, { ...entity, data })
        const d = readDxf(writeDxf(doc, { format })), classes = dxfClasses(d)
        expect(classes[0]!.instances).toBe(version >= 'AC1018' ? 2 : undefined)
        for (const r of dxfRecords(d)) {
          const v = dxfProxy(r)
          expect(v.data).toMatchObject(data)
          expect(dxfProxyClass(r, classes).name).toBe(shape.name)
          expect(dxfValue(r, wide ? 160 : 92)).toBe(wide ? BigInt(graphics.length) : graphics.length)
          expect(dxfValue(r, wide ? 161 : 93)).toBe(wide ? 2040n : 2040)
          expect(dxfProxyGraphics(r)?.commands).toEqual([command])
        }
        const r = dxfRecords(d)[0]!
        setDxfProxyGraphics(d, r, null)
        const next = dxfRecords(d)[0]!
        expect(dxfProxyGraphics(next)).toBeUndefined()
        expect(dxfProxy(next).data).toMatchObject({ payload: data.payload })
        setDxfProxyGraphics(d, next, { sizeCode: wide ? 160 : 92, commands: [command] })
        expect(dxfProxy(dxfRecords(d)[0]!).data).toMatchObject(data)
      })
    }
    it('registers a named proxy with references and edits its data in ' + format, () => {
      const doc = createDxf({ entities: [{ type: 'POINT', point: [0, 0] }] })
      const classId = appendDxfProxyClass(doc, note)
      const first = String(dxfValue(dxfRecords(doc)[0]!, 5))
      const v: DxfProxy = {
        type: 'ACAD_PROXY_OBJECT', classId, legacyMarker: true,
        data: { ...binary, references: [{ code: 330, handle: first }, { code: 340, handle: '0' }, { code: 350, handle: first }, { code: 360, handle: 'FFFFFF' }] },
        xdata: [{ application: 'SETTINGS', groups: [{ code: 1005, value: first }] }]
      }
      const id = appendDxfProxyObject(doc, ['Collection', 'First'], v)
      const d = readDxf(writeDxf(doc, { format }))
      const r = dxfDictionaryEntry(dxfDictionaryIndex(d), ['Collection', 'First'])!
      expect(dxfValue(r, 5)).toBe(id)
      expect(dxfProxy(r)).toMatchObject(v)
      expect(dxfProxyLinks(r, dxfHandles(d)).map(x => x.status)).toEqual(['ok', 'null', 'ownerMismatch', 'missing'])
      expect(dxfClasses(d)[classId - 500]!.instances).toBe(1)
      setDxfProxy(d, r, { classId, type: v.type, data: { ...binary, omitTerminator: true } })
      const after = dxfHandles(d).get(id)!
      expect(dxfValue(after, 94)).toBeUndefined()
      expect(dxfProxy(after).xdata).toEqual(v.xdata)
      expect(dxfProxyReferences(dxfProxy(after))).toEqual([])
      expect(() => setDxfProxy(d, r, v)).toThrow(/Stale/)
    })
  }
  it('rebinds class IDs, repeated pointers and XDATA without mutating the original', () => {
    const v: DxfProxy = {
      type: 'ACAD_PROXY_OBJECT', classId: 500, data: { ...binary, references: [{ code: 330, handle: '0a' }, { code: 340, handle: 'A' }, { code: 360, handle: '0' }] },
      xdata: [{ application: 'A', groups: [{ code: 1005, value: '0A' }] }]
    }
    const moved = dxfRebindProxy(v, [note], [shape, note], new Map([['A', 'FF']]))
    expect(moved.classId).toBe(501)
    expect(dxfProxyReferences(moved).map(x => x.handle)).toEqual(['FF', 'FF', '0'])
    expect(moved.xdata![0]!.groups[0]!.value).toBe('FF')
    expect(dxfProxyReferences(v)[0]!.handle).toBe('0a')
    expect(() => dxfRebindProxy(v, [note], [shape], new Map())).toThrow(/Unregistered/)
    expect(() => dxfRebindProxy(v, [note], [note, note], new Map())).toThrow(/Ambiguous/)
    expect(() => dxfRebindProxy(v, [note], [note], new Map())).toThrow(/Unmapped/)
  })
  it('separates embedded subclasses and the stored expression result', () => {
    const variable = {
      version: 2, name: 'Offset', expression: 'Rise/2', evaluator: 'Numeric', description: '', flags: [false, true],
      value: { code: 40, value: 2.5 }, dependencies: [{ handle: 'F', index: 0 }]
    } as const
    const v: DxfProxy = {
      type: 'ACAD_PROXY_OBJECT', classId: 500, data: {
        storage: 'embedded', version: 31, maintenance: 125,
        subclasses: [{ name: 'AcDbAssocAction', groups: [{ code: 90, value: 2 }, { code: 330, value: '0' }] }, dxfProxyVariableSubclass(variable)]
      }
    }
    const read = dxfProxy(mock(dxfProxyFields(v)))
    expect(dxfProxyVariable(read)).toEqual(variable)
    const moved = dxfRebindProxy(read, [note], [note], new Map([['F', 'AA']]))
    expect(dxfProxyVariable(moved)!.dependencies).toEqual([{ handle: 'AA', index: 0 }])
    expect(dxfProxyReferences(moved).map(x => x.handle)).toEqual(['0', 'AA'])
  })
  it('rejects malformed headers, impossible lengths and incomplete references', () => {
    const v: DxfProxy = { type: 'ACAD_PROXY_OBJECT', classId: 500, data: { ...binary, references: [{ code: 340, handle: 'FF' }] } }
    const g = dxfProxyFields(v)
    for (const [code, value] of [[90, 498], [91, 499], [93, 17], [94, 1]] as const)
      expect(() => dxfProxy(mock(g.map(x => x.code === code ? { code, value } : x)))).toThrow()
    expect(() => dxfProxy(mock(g.slice(0, -1)))).toThrow(/terminator/)
    expect(() => dxfProxyFields({ ...v, data: { ...binary, payload: { ...payload, trailingByte: 0 } } })).toThrow(/trailing/)
    expect(() => dxfProxyFields({ ...v, data: { ...binary, auxiliary: payload } })).toThrow(/wide/)
    const wide = dxfProxyFields({ ...v, data: { ...binary, sizeCodes: 'wide' } })
    expect(() => dxfProxy(mock(wide.map(x => x.code === 161 ? { code: 161, value: 1n << 60n } : x)))).toThrow(/length/)
    expect(() => dxfProxy(mock(wide.map(x => x.code === 161 ? { code: 161, value: 9n } : x)))).not.toThrow()
  })
  it('does not partially edit the document after invalid registrations', () => {
    const d = createDxf({ classes: [shape, note] })
    const before = writeDxf(d)
    expect(() => appendDxfProxyClass(d, note)).toThrow()
    expect(() => appendDxfEntity(d, { ...entity, classId: 501 })).toThrow()
    expect(() => appendDxfProxyObject(d, ['X'], { type: 'ACAD_PROXY_OBJECT', classId: 500, data: binary })).toThrow()
    expect(() => appendDxfProxyObject(d, ['X'], { type: 'ACAD_PROXY_OBJECT', classId: 501, data: { ...binary, payload: { bits: 12, bytes: bytes(1) } } })).toThrow()
    expect(writeDxf(d)).toEqual(before)
  })
})

describe('Proxy graphic commands', () => {
  const p = [0, 1, 2] as const, q = [2, 3, 4] as const, z = [0, 0, 1] as const
  const mat = Array.from({ length: 16 }, (_, i) => i)
  const text = { position: p, normal: z, direction: q, height: 4, widthFactor: 0.8, oblique: 0 }
  const values: DxfGraphicCommand[] = [
    { type: 1, minimum: p, maximum: q }, { type: 2, center: p, radius: 4, normal: z }, { type: 3, first: p, second: q, third: z },
    { type: 4, center: p, radius: 1, normal: z, startDirection: q, sweep: 2, arcType: 0 }, { type: 5, first: q, second: p, third: z, arcType: 1 },
    { type: 6, points: [p, q] }, { type: 7, points: [p, q, z] },
    { type: 8, rows: 2, columns: 2, vertices: [p, q, z, p], edgeTraits: { colors: [1, 2, 3, 4], markers: [0, 1, 2, 3] }, faceTraits: { normals: [z] }, vertexTraits: { orientation: 1 } },
    { type: 9, vertices: [p, q, z], faces: [{ negative: true, indices: [2, 1, 0] }], edgeTraits: { lineTypes: [1, 2, 3] }, faceTraits: { layers: [1], visibility: [1] }, vertexTraits: { normals: [p, q, z] } },
    { type: 10, ...text, text: { value: Uint8Array.of(120, 121) } }, { type: 36, ...text, text: { value: '幅と高さ' } },
    { type: 12, first: p, second: q }, { type: 13, first: q, second: p }, { type: 14, value: 256 }, { type: 16, value: 1 }, { type: 18, value: 0xffffffff }, { type: 19, value: 4 }, { type: 20, fill: true },
    { type: 22, value: 0xc0000000 }, { type: 23, value: 3 }, { type: 24, value: 0.5 }, { type: 25, value: 2 }, { type: 26, mode: 3, index: 25 },
    { type: 27, extrusion: z, origin: p, boundary: [[0, 1], [2, 0], [1, 2]], matrix: mat, inverse: mat, frontEnabled: true, backEnabled: false, front: 3, back: 4, drawBoundary: false },
    { type: 28 }, { type: 29, matrix: mat }, { type: 30, matrix: mat, extension: bytes(5) }, { type: 31 }, { type: 32, points: [p, q], normal: z },
    { type: 33, packed: bytes(5), trailer: bytes(3) }, { type: 34, material: 0xffffffff01234567n },
    { type: 35, first: 1, second: 2, projection: 0, uTiling: 2, vTiling: 3, autoTransform: 4, last: 0 }, { type: 37 }, { type: 51, value: 4 }
  ]
  it('reads exact lengths and preserves every command on re-encoding', () => {
    for (const v of values) {
      const c = dxfGraphicCommandBytes(v)
      expect(dxfGraphicCommand(c)).toMatchObject(v)
      expect(dxfGraphicCommandBytes(dxfGraphicCommand(c)!)).toEqual(c)
      if (v.type === 30) {
        // The matrix is required. Extension bytes occupy the rest of the command.
        expect(() => dxfGraphicCommand({ type: 30, data: c.data.subarray(0, 127) })).toThrow()
        for (let n = 0; n <= v.extension.length; n++) {
          expect(dxfGraphicCommand({ type: 30, data: c.data.subarray(0, 128 + n) }))
            .toEqual({ ...v, extension: v.extension.subarray(0, n) })
        }
      } else if (c.data.length) expect(() => dxfGraphicCommand({ type: c.type, data: c.data.subarray(0, -1) })).toThrow()
    }
  })
  it('checks independent wire coordinates with a nonzero offset', () => {
    const raw = new Uint8Array(66), view = new DataView(raw.buffer)
    view.setUint32(6, 2, true)
    for (let i = 0; i < 6; i++)view.setFloat64(10 + i * 8, i + 0.5, true)
    expect(dxfGraphicCommand({ type: 6, data: raw.subarray(6, 58) })).toEqual({ type: 6, points: [[0.5, 1.5, 2.5], [3.5, 4.5, 5.5]] })
    expect(dxfGraphicCommand({ type: 999, data: raw })).toBeUndefined()
  })
  it('rejects invalid shell and matrix shapes', () => {
    expect(() => dxfGraphicCommandBytes({ type: 29, matrix: [1] })).toThrow()
    expect(() => dxfGraphicCommandBytes({ type: 9, vertices: [p, q, z], faces: [{ negative: false, indices: [3] }], edgeTraits: {}, faceTraits: {}, vertexTraits: {} })).toThrow()
    expect(() => dxfGraphicCommand({ type: 6, data: Uint8Array.of(255, 255, 255, 255) })).toThrow()
  })
})
