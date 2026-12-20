import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfSections, dxfVersion, replaceDxfRecord, type DxfRecord } from './document.js'
import type { DxfPoint } from './entities.js'
import { dxfHandles } from './sections.js'
import { recordId, objectId, objectOwner } from './namedobjects.js'
import { drawingEdit } from './drawing.js'
import { validRecord } from './directories.js'
import { updatedObjectFields } from './objects.js'
import { tag } from './fields.js'
import { dxfModeler } from './modeler.js'
import { dxfHistoryFields, dxfHistoryObject, type DxfEvaluationGraph, type DxfHistoryPrimitive, type DxfSolidHistory } from './history.js'
import { dxfSat, setDxfSat } from './sat.js'
import { dxfSab, setDxfSab } from './sab.js'
import { dxfSatTopology } from './sattopology.js'
import { dxfSabTopology } from './sabgeometry.js'
import { translateDxfModelBody } from './modelplacement.js'

export interface DxfEvaluationIssue {
  node: number
  handle: string
  kind: 'missing' | 'owner' | 'expression'
}
export interface DxfHistoryChain {
  history: DxfSolidHistory
  graph: DxfEvaluationGraph
  primitives: DxfHistoryPrimitive[]
}
function issues(handles: Map<string, DxfRecord>, id: string, g: DxfEvaluationGraph) {
  const result: DxfEvaluationIssue[] = []
  for (const n of g.nodes) {
    const handle = objectId(n.handle), r = handles.get(handle), node = n.id
    if (handle === '0' || !r) { result.push({ node, handle, kind: 'missing' }); continue }
    if (objectOwner(r) !== id) result.push({ node, handle, kind: 'owner' })
    const start = r.groups.findIndex(x => x.code === 100 && x.value === 'AcDbEvalExpr')
    let index = start + 1
    while (r.groups[index]?.code === 999) index++
    const expr = r.groups[index]
    if (start < 0 || expr?.code !== 90 || expr.value !== n.expressionId) result.push({ node, handle, kind: 'expression' })
  }
  return result
}
export function dxfEvaluationIssues(doc: DxfDocument, r: DxfRecord): DxfEvaluationIssue[] {
  validRecord(doc, r)
  const g = dxfHistoryObject(r)
  if (g.type !== 'ACAD_EVALUATION_GRAPH') throw new RangeError('Expected DXF evaluation graph')
  return issues(dxfHandles(doc), recordId(r), g)
}
function material(handles: Map<string, DxfRecord>, p: DxfHistoryPrimitive) {
  const id = objectId(p.material)
  if (id !== '0' && handles.get(id)?.type !== 'MATERIAL') throw new RangeError('Missing DXF history material ' + id)
}
function historyId(doc: DxfDocument, r: DxfRecord) {
  validRecord(doc, r)
  if (r.type !== '3DSOLID') throw new RangeError('Expected DXF 3DSOLID')
  return objectId(dxfModeler(r).history ?? '0')
}
function owned(handles: Map<string, DxfRecord>, id: string, owner: string) {
  const r = handles.get(id)
  if (!r || objectOwner(r) !== owner) throw new RangeError('Missing or misowned DXF history object ' + id)
  return r
}
function chain(doc: DxfDocument, r: DxfRecord) {
  const id = historyId(doc, r)
  if (id === '0') return
  const handles = dxfHandles(doc), header = owned(handles, id, recordId(r)), history = dxfHistoryObject(header)
  if (history.type !== 'ACSH_HISTORY_CLASS') throw new RangeError('Expected DXF solid history')
  const graphId = objectId(history.graph), graph = dxfHistoryObject(owned(handles, graphId, id))
  if (graph.type !== 'ACAD_EVALUATION_GRAPH' || !graph.nodes.some(n => n.expressionId === history.rootId))
    throw new RangeError('Missing DXF history root')
  const problems = issues(handles, graphId, graph)
  if (problems.length) throw new RangeError('Invalid DXF history expression ' + problems[0]!.node)
  const primitives: DxfHistoryPrimitive[] = [], records: DxfRecord[] = []
  for (const n of graph.nodes) {
    const row = handles.get(objectId(n.handle))!, p = dxfHistoryObject(row)
    if (p.type === 'ACAD_EVALUATION_GRAPH' || p.type === 'ACSH_HISTORY_CLASS') throw new RangeError('Expected DXF history primitive')
    material(handles, p)
    primitives.push(p)
    records.push(row)
  }
  return { header, records, history, graph, primitives }
}
export function dxfSolidHistory(doc: DxfDocument, r: DxfRecord): DxfHistoryChain | undefined {
  const resolved = chain(doc, r)
  if (!resolved) return
  const { history, graph, primitives } = resolved
  return { history, graph, primitives }
}

export function setDxfHistoryFlags(doc: DxfDocument, r: DxfRecord, flags: Pick<DxfSolidHistory, 'showHistory' | 'recordHistory'>): void {
  const resolved = chain(doc, r)
  if (!resolved) throw new RangeError('Missing DXF solid history')
  const { header, history } = resolved
  const next = { ...history, showHistory: flags.showHistory, recordHistory: flags.recordHistory }
  replaceDxfRecord(doc, header, updatedObjectFields(header, dxfHistoryFields(history), dxfHistoryFields(next)))
}

/** Attach a caller-supplied construction to existing geometry. This does not rebuild the body. */
export function attachDxfSolidHistory(doc: DxfDocument, r: DxfRecord, p: DxfHistoryPrimitive, flags: Pick<DxfSolidHistory, 'showHistory' | 'recordHistory'>): string {
  const version = dxfVersion(doc)
  if (!/^AC\d{4}$/.test(version) || version < 'AC1021') throw new RangeError('DXF solid history requires AC1021')
  if (historyId(doc, r) !== '0') throw new RangeError('Existing DXF history link')
  const section = dxfSections(doc).find(s => s.name === 'OBJECTS')
  if (!section) throw new RangeError('Missing DXF OBJECTS section')
  if (p.expressionId !== 1) throw new RangeError('Expected initial DXF expression 1')
  material(dxfHandles(doc), p)
  const edit = drawingEdit(doc, version), primitive = edit.handle(), graph = edit.handle(), id = edit.handle()
  const header: DxfSolidHistory = { type: 'ACSH_HISTORY_CLASS', major: p.major, minor: p.minor, graph, rootId: 1, showHistory: flags.showHistory, recordHistory: flags.recordHistory }
  const data: DxfEvaluationGraph = {
    type: 'ACAD_EVALUATION_GRAPH', firstId: 1, firstIdCopy: 1,
    nodes: [{ id: 0, flags: 32, expressionId: 1, handle: primitive, firstIn: -1, lastIn: -1, firstOut: -1, lastOut: -1 }], edges: []
  }
  const groups: DxfGroup[] = []
  for (const [value, handle, owner] of [[header, id, recordId(r)], [data, graph, id], [p, primitive, graph]] as const) {
    groups.push(tag(0, value.type), tag(5, handle), tag(330, owner))
    for (const g of dxfHistoryFields(value)) groups.push(g)
  }
  const start = r.groups.findIndex(g => g.code === 100 && g.value === 'AcDb3dSolid')
  if (start === -1) {
    const xdata = r.groups.findIndex(g => g.code === 1001)
    edit.inserts.push({ at: xdata < 0 ? r.end : r.start + xdata, groups: [tag(100, 'AcDb3dSolid'), tag(350, id)] })
  } else {
    const at = r.start + r.groups.findIndex((g, i) => i > start && g.code === 350)
    edit.inserts.push({ at, end: at + 1, groups: [tag(350, id)] })
  }
  edit.inserts.push({ at: section.end, groups })
  edit.commitClasses(new Map([[header.type, 1], [data.type, 1], [p.type, 1]]))
  return id
}

/** Apply one world-space translation to a single body and its primitive history in the same edit. */
export function translateDxfHistorySolid(doc: DxfDocument, r: DxfRecord, offset: DxfPoint): void {
  const resolved = chain(doc, r)
  if (!resolved || resolved.primitives.length !== 1 || resolved.graph.edges.length) throw new RangeError('Expected single DXF history primitive')
  const p = resolved.primitives[0]!, record = resolved.records[0]!, matrixFields = p.matrixFields.slice()
  matrixFields[3] = matrixFields[3]! + offset[0]
  matrixFields[7] = matrixFields[7]! + offset[1]
  matrixFields[11] = matrixFields[11]! + (offset[2] ?? 0) * (180 / Math.PI)
  const fields = updatedObjectFields(record, dxfHistoryFields(p), dxfHistoryFields({ ...p, matrixFields }))
  const staged = { ...doc, groups: doc.groups.slice() }
  for (let i = 0; i < fields.length; i++)staged.groups[record.start + i] = fields[i]!
  const model = dxfModeler(r).storage === 'linked' ? dxfSab(staged, r) : dxfSat(r)
  const { bodies } = 'signature' in model ? dxfSabTopology(model) : dxfSatTopology(model)
  if (bodies.length !== 1) throw new RangeError('Expected a single model body')
  translateDxfModelBody(model, bodies[0]!.id, offset)
  if ('signature' in model) setDxfSab(staged, r, model)
  else setDxfSat(staged, r, model)
  doc.groups = staged.groups
}
