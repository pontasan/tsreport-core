import { check, dxfValueType, type DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import type { DxfPoint } from './entities.js'
import { Fields, point, positive, tag, whole } from './fields.js'
import { objectId } from './namedobjects.js'
import { profile, readSweep, writeProfile, writeSweep, type DxfSurfaceProfile, type DxfSweepOptions } from './surfaces.js'

export interface DxfEvaluationNode {
  id: number
  flags: number
  expressionId: number
  handle: string
  firstIn: number
  lastIn: number
  firstOut: number
  lastOut: number
}
export interface DxfEvaluationEdge {
  id: number
  flags: number
  references: number
  source: number
  target: number
  previousIn: number
  nextIn: number
  previousOut: number
  nextOut: number
  reverse: number
}
export interface DxfEvaluationGraph {
  type: 'ACAD_EVALUATION_GRAPH'
  firstId: number
  firstIdCopy: number
  nodes: readonly DxfEvaluationNode[]
  edges: readonly DxfEvaluationEdge[]
}
export interface DxfSolidHistory {
  type: 'ACSH_HISTORY_CLASS'
  major: number
  minor: number
  graph: string
  rootId: number
  showHistory: boolean
  recordHistory: boolean
}
export type DxfHistoryPrimitive = {
  expressionId: number
  expressionMajor: number
  expressionMinor: number
  nodeMajor: number
  nodeMinor: number
  /** Original groups 40 through 55. Use dxfHistoryMatrix for spatial calculations. */
  matrixFields: readonly number[]
  color: number
  trueColor?: number
  colorName?: string
  stepId: number
  material: string
  major: number
  minor: number
} & (
    | { type: 'ACSH_BOX_CLASS'; length: number; width: number; height: number }
    | { type: 'ACSH_SWEEP_CLASS'; base: DxfPoint; profile: DxfSurfaceProfile; path: DxfSurfaceProfile; sweep: DxfSweepOptions }
  )
export type DxfHistoryObject = DxfSolidHistory | DxfEvaluationGraph | DxfHistoryPrimitive

function required(id: string) {
  if (objectId(id) === '0') throw new RangeError('Null DXF history reference')
  return id
}
function unique<T extends { id: number }>(items: readonly T[]) {
  const ids = new Map<number, T>()
  for (const row of items) {
    if (ids.has(row.id)) throw new RangeError('Duplicate DXF graph index')
    ids.set(whole(row.id, 0, 0x7fffffff), row)
  }
  return ids
}

/** Validate both incidence lists without assuming a topological or physical record order. */
function validateGraph(g: DxfEvaluationGraph) {
  const nodes = unique(g.nodes), edges = unique(g.edges)
  const handles = new Set<string>(), ids = new Set<number>()
  for (const n of g.nodes) {
    const h = objectId(n.handle)
    if ((h !== '0' && handles.has(h)) || ids.has(n.expressionId)) throw new RangeError('Duplicate DXF graph expression')
    handles.add(h)
    ids.add(n.expressionId)
  }
  for (const e of g.edges) {
    if (e.reverse === -1) continue
    const other = edges.get(e.reverse)
    if (!other || other.reverse !== e.id || other.source !== e.target || other.target !== e.source) throw new RangeError('Broken DXF reverse edge')
  }
  for (const incoming of [true, false]) {
    const seen = new Set<number>()
    for (const n of nodes.values()) {
      let link = incoming ? n.firstIn : n.firstOut, previous = -1
      while (link !== -1) {
        const e = edges.get(link)
        if (!e || seen.has(link) || (incoming ? e.target : e.source) !== n.id || (incoming ? e.previousIn : e.previousOut) !== previous)
          throw new RangeError('Broken DXF edge chain')
        seen.add(link)
        previous = link
        link = incoming ? e.nextIn : e.nextOut
      }
      if (previous !== (incoming ? n.lastIn : n.lastOut)) throw new RangeError('Wrong DXF graph tail')
    }
    if (seen.size !== edges.size) throw new RangeError('Unlinked DXF graph edge')
  }
}
function graph(f: Fields): DxfEvaluationGraph {
  const firstId = f.number(96), firstIdCopy = f.number(97), nodes: DxfEvaluationNode[] = [], edges: DxfEvaluationEdge[] = []
  while (f.is(91)) nodes.push({
    id: f.number(91), flags: f.number(93), expressionId: f.number(95), handle: f.text(360),
    firstIn: f.number(92), lastIn: f.number(92), firstOut: f.number(92), lastOut: f.number(92)
  })
  while (f.is(92)) edges.push({
    id: f.number(92), flags: f.number(93), references: f.number(94), source: f.number(91), target: f.number(91),
    previousIn: f.number(92), nextIn: f.number(92), previousOut: f.number(92), nextOut: f.number(92), reverse: f.number(92)
  })
  f.end()
  const data: DxfEvaluationGraph = { type: 'ACAD_EVALUATION_GRAPH', firstId, firstIdCopy, nodes, edges }
  validateGraph(data)
  return data
}
function graphFields(g: DxfGroup[], data: DxfEvaluationGraph) {
  validateGraph(data)
  g.push(tag(100, 'AcDbEvalGraph'), tag(96, data.firstId), tag(97, data.firstIdCopy))
  for (const n of data.nodes) g.push(tag(91, n.id), tag(93, n.flags), tag(95, n.expressionId), tag(360, n.handle),
    tag(92, n.firstIn), tag(92, n.lastIn), tag(92, n.firstOut), tag(92, n.lastOut))
  for (const e of data.edges) g.push(tag(92, e.id), tag(93, e.flags), tag(94, e.references), tag(91, e.source), tag(91, e.target),
    tag(92, e.previousIn), tag(92, e.nextIn), tag(92, e.previousOut), tag(92, e.nextOut), tag(92, e.reverse))
}

function convert(values: readonly number[], factor: number) {
  if (values.length !== 16) throw new RangeError('Expected DXF history matrix')
  const result: number[] = []
  for (let i = 0; i < 16; i++) {
    const n = i < 10 ? values[i]! : values[i]! * factor
    if (!Number.isFinite(n)) throw new RangeError('Invalid DXF history matrix')
    result.push(n)
  }
  return result
}
/** The last six components use angle group codes, including the Z translation. */
export function dxfHistoryMatrix(node: DxfHistoryPrimitive): number[] { return convert(node.matrixFields, Math.PI / 180) }
export function dxfHistoryMatrixFields(matrix: readonly number[]): number[] { return convert(matrix, 180 / Math.PI) }

export function dxfHistoryObject(r: DxfRecord): DxfHistoryObject {
  const type = r.type
  if (type === 'ACAD_EVALUATION_GRAPH') return graph(new Fields(r, 'AcDbEvalGraph'))
  if (type === 'ACSH_HISTORY_CLASS') {
    const f = new Fields(r, 'AcDbShHistory')
    const data = { type, major: f.number(90), minor: f.number(91), graph: required(f.text(360)), rootId: f.number(92), showHistory: f.flag(280), recordHistory: f.flag(281) } as const
    f.end()
    return data
  }
  if (type !== 'ACSH_BOX_CLASS' && type !== 'ACSH_SWEEP_CLASS') throw new RangeError('Unsupported DXF history object ' + type)
  const expr = new Fields(r, 'AcDbEvalExpr'), node = new Fields(r, 'AcDbShHistoryNode')
  const expressionId = expr.number(90), expressionMajor = expr.number(98), expressionMinor = expr.number(99)
  expr.end()
  const nodeMajor = node.number(90), nodeMinor = node.number(91), matrixFields: number[] = []
  for (let i = 40; i <= 55; i++)matrixFields.push(node.number(i))
  const color = node.number(62), trueColor = node.is(420) ? node.number(420) : undefined, colorName = node.is(430) ? node.text(430) : undefined
  const stepId = node.number(92), material = node.text(347)
  objectId(material)
  node.end()
  new Fields(r, 'AcDbShPrimitive').end()
  const f = new Fields(r, type === 'ACSH_BOX_CLASS' ? 'AcDbShBox' : 'AcDbShSweepBase')
  const common = {
    expressionId, expressionMajor, expressionMinor, nodeMajor, nodeMinor, matrixFields, color,
    ...trueColor !== undefined ? { trueColor } : {}, ...colorName !== undefined ? { colorName } : {}, stepId, material, major: f.number(90), minor: f.number(91)
  }
  let data: DxfHistoryPrimitive
  if (type === 'ACSH_BOX_CLASS') data = { ...common, type, length: positive(f.number(40)), width: positive(f.number(41)), height: positive(f.number(42)) }
  else {
    data = { ...common, type, base: f.point(10), profile: profile(f, 92), path: profile(f, 93), sweep: readSweep(f) }
    new Fields(r, 'AcDbShSweep').end()
  }
  f.end()
  return data
}

export function dxfHistoryFields(data: DxfHistoryObject): DxfGroup[] {
  const g: DxfGroup[] = []
  if (data.type === 'ACAD_EVALUATION_GRAPH') graphFields(g, data)
  else if (data.type === 'ACSH_HISTORY_CLASS') {
    if (typeof data.showHistory !== 'boolean' || typeof data.recordHistory !== 'boolean') throw new RangeError('Invalid DXF history flags')
    g.push(tag(100, 'AcDbShHistory'), tag(90, data.major), tag(91, data.minor), tag(360, required(data.graph)), tag(92, data.rootId),
      tag(280, Number(data.showHistory)), tag(281, Number(data.recordHistory)))
  } else {
    objectId(data.material)
    dxfHistoryMatrix(data)
    g.push(tag(100, 'AcDbEvalExpr'), tag(90, data.expressionId), tag(98, data.expressionMajor), tag(99, data.expressionMinor),
      tag(100, 'AcDbShHistoryNode'), tag(90, data.nodeMajor), tag(91, data.nodeMinor))
    for (let i = 0; i < 16; i++)g.push(tag(40 + i, data.matrixFields[i]!))
    g.push(tag(62, data.color))
    if (data.trueColor !== undefined) g.push(tag(420, data.trueColor))
    if (data.colorName !== undefined) g.push(tag(430, data.colorName))
    g.push(tag(92, data.stepId), tag(347, data.material), tag(100, 'AcDbShPrimitive'),
      tag(100, data.type === 'ACSH_BOX_CLASS' ? 'AcDbShBox' : 'AcDbShSweepBase'), tag(90, data.major), tag(91, data.minor))
    if (data.type === 'ACSH_BOX_CLASS') g.push(tag(40, positive(data.length)), tag(41, positive(data.width)), tag(42, positive(data.height)))
    else {
      g.push(...point(10, data.base))
      writeProfile(g, data.profile, [92])
      writeProfile(g, data.path, [93])
      writeSweep(g, data.sweep)
      g.push(tag(100, 'AcDbShSweep'))
    }
  }
  for (const field of g) check(field, dxfValueType(field.code)!, 'history')
  return g
}
