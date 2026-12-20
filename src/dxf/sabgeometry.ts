import type { DxfPoint } from './entities.js'
import type { DxfSatRecord, DxfSatToken } from './sat.js'
import { modelTopology, type DxfSatTopology } from './sattopology.js'
import { createSatPrism } from './satbuild.js'
import type { DxfSabDocument, DxfSabToken, DxfSabRecord } from './sab.js'

const topology = new Set(['body', 'lump', 'shell', 'face', 'loop', 'coedge', 'edge', 'vertex', 'point', 'transform'])
function number(value: number): DxfSatToken {
  if (!Number.isFinite(value)) throw new RangeError('Invalid SAB topology number')
  return { kind: 'number', value }
}

function transformFields(s: string, tokens: DxfSatToken[]) {
  const parts = s.trim().split(/\s+/)
  if (parts.length !== 16) throw new SyntaxError('Invalid SAB transform text')
  for (let j = 0; j < 13; j++) {
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(parts[j]!)) throw new SyntaxError('Invalid SAB transform coefficient')
    tokens.push(number(Number(parts[j])))
  }
  for (const w of parts.slice(13)) tokens.push({ kind: 'word', value: w })
}
export function sabFields(r: DxfSabRecord): DxfSatRecord {
  const type = r.name.join('-'), tokens: DxfSatToken[] = []
  for (const t of r.tokens) {
    switch (t.tag) {
      case 12: tokens.push({ kind: 'reference', value: t.value }); break
      case 2: case 3: case 5: case 6: tokens.push(number(t.value)); break
      case 4: case 21: case 23: {
        if (!Number.isSafeInteger(Number(t.value))) throw new RangeError('SAB topology integer is not exact')
        tokens.push(number(Number(t.value)))
        break
      }
      case 10: case 11: tokens.push(number(t.tag === 10 ? 1 : 0)); break
      case 19: case 20: case 22:
        for (const v of t.value) tokens.push(number(v))
        break
      case 18:
        if (type === 'transform') transformFields(t.value, tokens)
        else tokens.push({ kind: 'string', value: t.value })
        break
      case 7: case 8: case 9: tokens.push({ kind: 'string', value: t.value }); break
      case 13: case 14: tokens.push({ kind: 'word', value: t.value }); break
      case 15: tokens.push({ kind: 'open' }); break
      case 16: tokens.push({ kind: 'close' }); break
    }
  }
  return { type, tokens }
}

/** Retain stream indices, including the header and non-geometric attributes. */
export function dxfSabTopology(doc: DxfSabDocument): DxfSatTopology {
  return modelTopology(doc.records.map(r => {
    const type = r.name.join('-')
    return topology.has(type) ? sabFields(r) : { type, tokens: [] }
  }))
}

function pointer(id = -1): DxfSabToken { return { tag: 12, value: id } }
function int(value: number): DxfSabToken { return { tag: 4, value } }
function real(value: number): DxfSabToken { return { tag: 6, value } }
function flag(value: boolean): DxfSabToken { return { tag: value ? 10 : 11 } }

/** Build the tagged form directly from the shared indexed prism construction. */
export function createSabPrism(outline: readonly DxfPoint[], extrusion?: DxfPoint, version: 21800 | 22300 = 22300, units = 1): DxfSabDocument {
  if (version !== 21800 && version !== 22300) throw new RangeError('Unsupported SAB prism version')
  const sat = createSatPrism(outline, extrusion, units)
  const records: DxfSabRecord[] = [{ name: ['asmheader'], tokens: [pointer(), int(-1), { tag: 7, value: '223.0.1.1930' }] }]
  function index(t: DxfSatToken) {
    if (t.kind !== 'reference') throw new TypeError('Expected prism reference')
    return t.value
  }
  function ref(t: DxfSatToken) {
    const id = index(t)
    return pointer(id === -1 ? id : id + 1)
  }
  function xyz(list: DxfSatToken[], i: number): [number, number, number] {
    return [coordinate(list[i]!), coordinate(list[i + 1]!), coordinate(list[i + 2]!)]
  }
  function coordinate(t: DxfSatToken) {
    if (t.kind !== 'number') throw new TypeError('Expected prism coordinate')
    return t.value
  }
  function position(id: number) {
    const vertex = sat.records[id]!
    return xyz(sat.records[index(vertex.tokens[2]!)]!.tokens, 1)
  }
  for (const [id, row] of sat.records.entries()) {
    const s = row.tokens, tokens = [pointer(), int(-1), pointer()]
    switch (row.type) {
      case 'body': case 'lump': case 'shell': case 'loop':
        for (let j = 1; j < s.length; j++)tokens.push(ref(s[j]!))
        break
      case 'face':
        for (let j = 1; j <= 5; j++)tokens.push(ref(s[j]!))
        tokens.push(flag(false), flag(!extrusion))
        if (!extrusion) tokens.push(flag(false))
        break
      case 'coedge': {
        const sense = s[5]!
        tokens.push(ref(s[1]!), ref(s[2]!), ref(s[3]!), ref(s[4]!), flag(sense.kind === 'word' && sense.value === 'reversed'),
          ref(s[6]!), int(0), ref(s[7]!))
        break
      }
      case 'edge': {
        const a = position(index(s[1]!)), b = position(index(s[2]!))
        tokens.push(ref(s[1]!), real(0), ref(s[2]!), real(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])),
          ref(s[3]!), ref(s[4]!), flag(false), { tag: 7, value: 'unknown' })
        break
      }
      case 'vertex': {
        const edge = sat.records[index(s[1]!)]!
        tokens.push(ref(s[1]!), int(index(edge.tokens[1]!) === id ? 0 : 1), ref(s[2]!))
        break
      }
      case 'point': tokens.push({ tag: 19, value: xyz(s, 1) }); break
      case 'straight-curve':
        tokens.push({ tag: 19, value: xyz(s, 1) }, { tag: 20, value: xyz(s, 4) }, flag(false), flag(false))
        break
      case 'plane-surface':
        tokens.push({ tag: 19, value: xyz(s, 1) }, { tag: 20, value: xyz(s, 4) }, { tag: 20, value: xyz(s, 7) },
          flag(false), flag(false), flag(false), flag(false), flag(false))
        break
      default: throw new RangeError('Unexpected SAT prism record ' + row.type)
    }
    records.push({ name: row.type.split('-'), tokens })
  }
  return {
    signature: version === 21800 ? 'ACIS BinaryFile' : 'ASM BinaryFile4', version, recordCount: 0, entityCount: 2, flags: version === 21800 ? 12 : 4,
    producer: 'DXF', system: 'SAB', date: '', units, resolution: sat.header.source!.resolution, normalTolerance: sat.header.source!.normalTolerance,
    records, endMarker: 'End-of-ASM-data'
  }
}
