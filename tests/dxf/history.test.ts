import { describe, expect, it } from 'vitest'
import {
  createDxf, createSatPrism, dxfSatStorage, dxfRecords, dxfHandles, dxfClasses, dxfModeler, dxfSat, dxfSab, createSabPrism, writeSab, appendDxfLinkedModeler,
  dxfHistoryMatrixFields, dxfHistoryMatrix, dxfHistoryObject, dxfHistoryFields, dxfSolidHistory, attachDxfSolidHistory, setDxfHistoryFlags, translateDxfHistorySolid,
  dxfEvaluationIssues, readDxf, writeDxf, dxfModelGeometry, dxfSurfacePoint, type DxfHistoryPrimitive, type DxfEvaluationGraph, type DxfDocument, type DxfRecord
} from '../../src/index.js'
const flags = { showHistory: false, recordHistory: true }
const profile = [[0, 0], [4, 0], [4, 2], [0, 2]] as const
const matrix = [1, 0, 0, 2, 0, -1, 0, 1, 0, 0, 1, 3, 0, 0, 0, 1]
const box: DxfHistoryPrimitive = {
  type: 'ACSH_BOX_CLASS', expressionId: 1, expressionMajor: 33, expressionMinor: 29, nodeMajor: 33, nodeMinor: 29, major: 33, minor: 29,
  color: 256, stepId: 0, material: '0', matrixFields: dxfHistoryMatrixFields(matrix), length: 4, width: 2, height: 6
}
function drawing(linked = false) {
  if (!linked) return createDxf({ version: 'AC1024', entities: [{ type: '3DSOLID', ...dxfSatStorage(createSatPrism(profile, [0, 0, 6])) }] })
  const doc = createDxf({ version: 'AC1032' })
  appendDxfLinkedModeler(doc, { type: '3DSOLID', storage: 'linked', hasUid: false, uid: '{00000000-0000-0000-0000-000000000000}', history: '0' }, writeSab(createSabPrism(profile, [0, 0, 6])))
  return doc
}
function solid(doc: DxfDocument) { return dxfRecords(doc, 'ENTITIES')[0]! }
function row(doc: DxfDocument, type: string) { return dxfRecords(doc, 'OBJECTS').find(r => r.type === type)! }
describe('Construction history', () => {
  for (const linked of [false, true]) it('attaches, edits and moves a box with ' + (linked ? 'linked' : 'inline') + ' geometry', () => {
    const doc = drawing(linked), original = solid(doc)
    expect(dxfSolidHistory(doc, original)).toBeUndefined()
    const id = attachDxfSolidHistory(doc, original, box, flags)
    expect(() => dxfSolidHistory(doc, original)).toThrow(/Stale/)
    expect(dxfModeler(solid(doc)).history).toBe(id)
    expect(dxfHandles(doc).get(id)?.type).toBe('ACSH_HISTORY_CLASS')
    for (const name of ['ACAD_EVALUATION_GRAPH', 'ACSH_HISTORY_CLASS', 'ACSH_BOX_CLASS'])
      expect(dxfClasses(doc).find(c => c.name === name)).toMatchObject({ instances: 1, isEntity: false, proxyFlags: 1153 })
    expect(dxfEvaluationIssues(doc, row(doc, 'ACAD_EVALUATION_GRAPH'))).toEqual([])
    expect(dxfSolidHistory(doc, solid(doc))?.primitives).toEqual([box])
    expect(() => attachDxfSolidHistory(doc, solid(doc), box, flags)).toThrow(/Existing/)
    setDxfHistoryFlags(doc, solid(doc), { showHistory: true, recordHistory: false })
    translateDxfHistorySolid(doc, solid(doc), [2, -4, 3])
    translateDxfHistorySolid(doc, solid(doc), [-1, 1])
    for (const format of ['ascii', 'binary'] as const) {
      const copy = readDxf(writeDxf(doc, { format })), r = solid(copy), c = dxfSolidHistory(copy, r)!
      expect(c.history).toMatchObject({ showHistory: true, recordHistory: false })
      expect(dxfSurfacePoint(dxfHistoryMatrix(c.primitives[0]!), [0, 0, 0])).toEqual([3, -2, 6])
      const geom = dxfModelGeometry(linked ? dxfSab(copy, r) : dxfSat(r))
      expect([...geom.placements.values()]).toEqual([[1, 0, 0, 1, 0, 1, 0, -3, 0, 0, 1, 3]])
    }
  })
  it('keeps all raw matrix groups and converts only codes 50 to 55', () => {
    expect(box.matrixFields[10]).toBe(180 / Math.PI)
    expect(dxfHistoryMatrix(box)).toEqual(matrix)
    expect(() => dxfHistoryMatrixFields([1, 2, 3])).toThrow()
    expect(() => dxfHistoryMatrixFields([...matrix.slice(0, 15), Infinity])).toThrow()
    const data = { ...box, trueColor: 1, colorName: 'Blue' }
    const fields = dxfHistoryFields(data)
    expect(dxfHistoryObject({ type: box.type, groups: fields } as DxfRecord)).toEqual(data)
  })
  it('rejects bad inputs before changing any class counts, links or coordinates', () => {
    const doc = drawing(), before = writeDxf(doc)
    for (const p of [{ ...box, length: 0 }, { ...box, material: 'ABCDEF' }, { ...box, expressionId: 2 }, { ...box, matrixFields: [] }]) {
      expect(() => attachDxfSolidHistory(doc, solid(doc), p, flags)).toThrow()
      expect(writeDxf(doc)).toEqual(before)
    }
    attachDxfSolidHistory(doc, solid(doc), box, flags)
    const snapshot = writeDxf(doc)
    expect(() => translateDxfHistorySolid(doc, solid(doc), [0, 0, Infinity])).toThrow()
    expect(writeDxf(doc)).toEqual(snapshot)
    const graph = row(doc, 'ACAD_EVALUATION_GRAPH')
    const handle = graph.groups.find(g => g.code === 360)!
    const target = dxfHandles(doc).get(String(handle.value))!
    target.groups.find(g => g.code === 330)!.value = '0'
    target.groups.find(g => g.code === 90)!.value = 7
    expect(dxfEvaluationIssues(doc, graph).map(x => x.kind)).toEqual(['owner', 'expression'])
    handle.value = '0'
    expect(dxfEvaluationIssues(doc, graph)).toEqual([{ node: 0, handle: '0', kind: 'missing' }])
    expect(() => translateDxfHistorySolid(doc, solid(doc), [1, 2])).toThrow(/expression/)
  })
  it('validates paired directed edges independent of physical order', () => {
    const node = { id: 5, flags: 32, expressionId: 7, handle: '0', firstIn: 3, lastIn: 3, firstOut: 1, lastOut: 1 }
    const edge = { id: 1, flags: 4, references: 1, source: 5, target: 2, previousIn: -1, nextIn: -1, previousOut: -1, nextOut: -1, reverse: 3 }
    const graph: DxfEvaluationGraph = {
      type: 'ACAD_EVALUATION_GRAPH', firstId: 9, firstIdCopy: 9,
      nodes: [node, { ...node, id: 2, expressionId: 9, handle: 'A', firstIn: 1, lastIn: 1, firstOut: 3, lastOut: 3 }],
      edges: [{ ...edge, id: 3, source: 2, target: 5, reverse: 1 }, edge]
    }
    expect(dxfHistoryObject({ type: graph.type, groups: dxfHistoryFields(graph) } as DxfRecord)).toEqual(graph)
    for (const bad of [{ ...edge, reverse: 4 }, { ...edge, nextIn: 1 }, { ...edge, id: 3 }, { ...edge, source: 88 }])
      expect(() => dxfHistoryFields({ ...graph, edges: [graph.edges[0]!, bad] })).toThrow()
  })
})
