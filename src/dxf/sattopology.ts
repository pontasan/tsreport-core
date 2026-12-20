import type { DxfSatDocument, DxfSatRecord, DxfSatToken } from './sat.js'
import type { DxfPoint3 } from './primitivegeometry.js'

export interface DxfSatTopology {
  bodies: { id: number; lumps: number[]; wire: number; transform: number }[]
  lumps: { id: number; body: number; shells: number[] }[]
  shells: { id: number; lump: number; subshell: number; faces: number[]; wire: number }[]
  faces: { id: number; shell: number; loops: number[]; surface: number; reversed: boolean; doubleSided: boolean }[]
  loops: { id: number; face: number; coedges: number[] }[]
  coedges: { id: number; loop: number; edge: number; partner: number; reversed: boolean; pcurve: number }[]
  edges: { id: number; start: number; end: number; startParameter?: number; endParameter?: number; curve: number; reversed: boolean; coedge: number }[]
  vertices: { id: number; edge: number; point: number; position: DxfPoint3; count?: number }[]
  transforms: { id: number; basis: number[]; translation: DxfPoint3; scale: number }[]
}
function at(r: DxfSatRecord, i: number, kind: DxfSatToken['kind']) {
  const t = r.tokens[i]
  if (t?.kind !== kind) throw new SyntaxError('Expected SAT ' + kind + ' in ' + r.type + ' at ' + i)
  return t
}
function real(r: DxfSatRecord, i: number) {
  return (at(r, i, 'number') as { value: number }).value
}
function vector(r: DxfSatRecord, i: number): DxfPoint3 {
  return [real(r, i), real(r, i + 1), real(r, i + 2)]
}
function flag(r: DxfSatRecord, i: number, no: string, yes: string) {
  const t = r.tokens[i]
  if (t?.kind === 'word' && (t.value === no || t.value === yes)) return t.value === yes
  if (t?.kind === 'number' && (t.value === 0 || t.value === 1)) return t.value === 1
  throw new SyntaxError('Invalid SAT flag in ' + r.type)
}
function reversed(r: DxfSatRecord, i: number) { return flag(r, i, 'forward', 'reversed') }

/** Resolve indices into the original records. Null references use -1. */
export function dxfSatTopology(doc: DxfSatDocument): DxfSatTopology {
  return modelTopology(doc.records)
}

export function modelTopology(records: readonly DxfSatRecord[]): DxfSatTopology {
  const graph: DxfSatTopology = { bodies: [], lumps: [], shells: [], faces: [], loops: [], coedges: [], edges: [], vertices: [], transforms: [] }
  const offset = (r: DxfSatRecord) => r.tokens[1]?.kind === 'number' && r.tokens[2]?.kind === 'reference' ? 3 : 1
  function ref(r: DxfSatRecord, index: number, kind?: string, required = false) {
    const id = (at(r, index, 'reference') as { value: number }).value
    if (id === -1 && !required) return id
    const target = records[id]
    if (!target || (kind && target.type !== kind)) throw new SyntaxError('Invalid SAT ' + r.type + ' link to ' + (kind ?? 'record') + ' ' + id)
    return id
  }
  const owners = new Map<number, number>()
  function chain(owner: number, first: number, kind: string) {
    const list: number[] = []
    let curr = first
    while (curr !== -1) {
      if (owners.has(curr)) throw new SyntaxError('Repeated SAT ' + kind + ' link')
      owners.set(curr, owner)
      list.push(curr)
      const row = records[curr]!
      curr = ref(row, offset(row), kind)
    }
    return list
  }
  const edges = new Map<number, DxfSatTopology['edges'][number]>()
  const coedges = new Map<number, DxfSatTopology['coedges'][number]>()
  for (const [id, r] of records.entries()) {
    const i = offset(r)
    switch (r.type) {
      case 'body':
        graph.bodies.push({ id, lumps: chain(id, ref(r, i, 'lump'), 'lump'), wire: ref(r, i + 1), transform: ref(r, i + 2, 'transform') })
        break
      case 'lump':
        graph.lumps.push({ id, body: ref(r, i + 2, 'body', true), shells: chain(id, ref(r, i + 1, 'shell'), 'shell') })
        break
      case 'shell': {
        const wire = r.tokens.length === i + 5 ? ref(r, i + 3) : -1
        graph.shells.push({ id, lump: ref(r, r.tokens.length - 1, 'lump', true), subshell: ref(r, i + 1), faces: chain(id, ref(r, i + 2, 'face'), 'face'), wire })
        break
      }
      case 'face':
        graph.faces.push({
          id, shell: ref(r, i + 2, 'shell', true), loops: chain(id, ref(r, i + 1, 'loop'), 'loop'), surface: ref(r, i + 4),
          reversed: reversed(r, i + 5), doubleSided: flag(r, i + 6, 'single', 'double')
        })
        break
      case 'loop': {
        const first = ref(r, i + 1, 'coedge')
        const ring: number[] = []
        let curr = first
        while (curr !== -1) {
          if (owners.has(curr)) throw new SyntaxError('Invalid SAT coedge cycle')
          owners.set(curr, id)
          ring.push(curr)
          const c = records[curr]!
          const next = ref(c, offset(c), 'coedge', true)
          if (ref(records[next]!, offset(records[next]!) + 1, 'coedge', true) !== curr) throw new SyntaxError('Broken SAT coedge predecessor')
          if (next === first) break
          curr = next
        }
        graph.loops.push({ id, face: ref(r, i + 2, 'face', true), coedges: ring })
        break
      }
      case 'coedge': {
        const c = { id, loop: ref(r, i + 5, 'loop', true), edge: ref(r, i + 3, 'edge', true), partner: ref(r, i + 2, 'coedge'), reversed: reversed(r, i + 4), pcurve: ref(r, i + (r.tokens[i + 6]?.kind === 'number' ? 7 : 6)) }
        graph.coedges.push(c)
        coedges.set(id, c)
        break
      }
      case 'edge': {
        const hasRange = r.tokens[i + 1]?.kind === 'number'
        const j = i + (hasRange ? 4 : 2)
        const e = {
          id, start: ref(r, i, 'vertex', true), end: ref(r, i + (hasRange ? 2 : 1), 'vertex', true),
          ...hasRange ? { startParameter: real(r, i + 1), endParameter: real(r, i + 3) } : {},
          coedge: ref(r, j, 'coedge', true), curve: ref(r, j + 1), reversed: reversed(r, j + 2)
        }
        graph.edges.push(e)
        edges.set(id, e)
        break
      }
      case 'vertex': {
        const hasCount = r.tokens[i + 1]?.kind === 'number'
        const point = ref(r, i + (hasCount ? 2 : 1), 'point', true)
        const p = records[point]!
        const v = { id, edge: ref(r, i, 'edge', true), point, position: vector(p, offset(p)), ...hasCount ? { count: real(r, i + 1) } : {} }
        graph.vertices.push(v)
        break
      }
      case 'transform': {
        const start = r.tokens[1]?.kind === 'number' && r.tokens.length === 18 ? 2 : 1
        graph.transforms.push({ id, basis: [...vector(r, start), ...vector(r, start + 3), ...vector(r, start + 6)], translation: vector(r, start + 9), scale: real(r, start + 12) })
        break
      }
    }
  }
  function parent(id: number, expected: number) {
    if (owners.get(id) !== expected) throw new SyntaxError('Incorrect SAT owner of ' + id)
  }
  for (const v of graph.lumps) parent(v.id, v.body)
  for (const v of graph.shells) parent(v.id, v.lump)
  for (const v of graph.faces) parent(v.id, v.shell)
  for (const v of graph.loops) parent(v.id, v.face)
  for (const c of graph.coedges) {
    parent(c.id, c.loop)
    if (c.partner !== -1 && coedges.get(c.partner)?.edge !== c.edge) throw new SyntaxError('Incorrect SAT coedge partner')
  }
  for (const e of graph.edges) {
    if (coedges.get(e.coedge)?.edge !== e.id) throw new SyntaxError('Incorrect SAT edge owner')
  }
  for (const v of graph.vertices) {
    const e = edges.get(v.edge)!
    if (e.start !== v.id && e.end !== v.id) throw new SyntaxError('Incorrect SAT vertex owner')
  }
  for (const loop of graph.loops) {
    let prev: number | undefined, first: number | undefined
    for (const id of loop.coedges) {
      const c = coedges.get(id)!, e = edges.get(c.edge)!
      const a = c.reversed ? e.end : e.start, b = c.reversed ? e.start : e.end
      if (prev !== undefined && a !== prev) throw new SyntaxError('Disconnected SAT loop')
      first ??= a
      prev = b
    }
    if (first !== prev) throw new SyntaxError('Open SAT loop')
  }
  return graph
}
