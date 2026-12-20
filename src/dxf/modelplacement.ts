import type { DxfPoint } from './entities.js'
import type { DxfPoint3 } from './primitivegeometry.js'
import type { DxfSabDocument, DxfSabRecord, DxfSabToken } from './sab.js'
import type { DxfSatDocument, DxfSatRecord, DxfSatToken } from './sat.js'
import { dxfSabTopology } from './sabgeometry.js'
import { dxfSatTopology } from './sattopology.js'

function movedSat(r: DxfSatRecord | undefined, position: DxfPoint3, version: number): DxfSatRecord {
  if (!r) {
    const tokens: DxfSatToken[] = [{ kind: 'reference', value: -1 }]
    if (version >= 700) tokens.push({ kind: 'number', value: -1 })
    for (const n of [1, 0, 0, 0, 1, 0, 0, 0, 1, ...position, 1]) tokens.push({ kind: 'number', value: n })
    for (const v of ['no_rotate', 'no_reflect', 'no_shear']) tokens.push(version < 400 ? { kind: 'number', value: 0 } : { kind: 'word', value: v })
    return { type: 'transform', tokens }
  }
  const tokens = r.tokens.slice(), start = tokens.length - 7
  if (start !== 10 && start !== 11) throw new SyntaxError('Unsupported SAT transform layout')
  for (const [j, value] of position.entries()) {
    const t = tokens[start + j]!
    if (t.kind !== 'number') throw new SyntaxError('Missing SAT translation')
    tokens[start + j] = { ...t, value }
  }
  return { ...r, tokens }
}
function movedSab(r: DxfSabRecord | undefined, position: DxfPoint3): DxfSabRecord {
  if (!r) {
    const tokens: DxfSabToken[] = [{ tag: 12, value: -1 }, { tag: 4, value: -1 }, { tag: 20, value: [1, 0, 0] }, { tag: 20, value: [0, 1, 0] },
    { tag: 20, value: [0, 0, 1] }, { tag: 20, value: position }, { tag: 6, value: 1 }, { tag: 11 }, { tag: 11 }, { tag: 11 }]
    return { name: ['transform'], tokens }
  }
  const tokens = r.tokens.slice()
  if (tokens.length === 3 && tokens[2]!.tag === 18) {
    let i = 0
    const value = tokens[2]!.value.replace(/\S+/g, s => {
      const at = i++
      return at >= 9 && at < 12 ? String(position[at - 9]) : s
    })
    tokens[2] = { tag: 18, value }
  } else if (tokens.length === 10 && tokens[5]!.tag === 20) tokens[5] = { tag: 20, value: position }
  else throw new SyntaxError('Unsupported SAB transform layout')
  return { ...r, tokens }
}

/** Translate one body in the decoded model. Do not modify a transform used by other bodies. */
export function translateDxfModelBody(doc: DxfSatDocument | DxfSabDocument, id: number, offset: DxfPoint): void {
  const topology = 'signature' in doc ? dxfSabTopology(doc) : dxfSatTopology(doc)
  const body = topology.bodies.find(b => b.id === id)
  if (!body) throw new RangeError('Expected model body record')
  const old = body.transform
  const [x, y, z] = old === -1 ? [0, 0, 0] : topology.transforms.find(t => t.id === old)!.translation
  const position: DxfPoint3 = [x + offset[0], y + offset[1], z + (offset[2] ?? 0)]
  if (!position.every(Number.isFinite)) throw new RangeError('Invalid model translation')
  const append = old === -1 || topology.bodies.some(b => b.id !== id && b.transform === old)
  const target = append ? doc.records.length : old
  if ('signature' in doc) {
    const t = movedSab(doc.records[old], position)
    const fields = doc.records[id]!.tokens
    const last = fields[fields.length - 1]
    if (last?.tag !== 12 || last.value !== old) throw new SyntaxError('Unsupported SAB body layout')
    doc.records[target] = t
    fields[fields.length - 1] = { tag: 12, value: target }
    if (doc.recordCount) doc.recordCount = doc.records.length
  } else {
    const t = movedSat(doc.records[old], position, doc.header.version)
    const fields = doc.records[id]!.tokens
    const last = fields[fields.length - 1]
    if (last?.kind !== 'reference' || last.value !== old) throw new SyntaxError('Unsupported SAT body layout')
    if (append && doc.records[0]?.sequence !== undefined) t.sequence = target
    doc.records[target] = t
    fields[fields.length - 1] = { ...last, value: target }
    if (doc.header.recordCount) doc.header.recordCount = doc.records.length
  }
}
