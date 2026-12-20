import { describe, it, expect } from 'vitest'
import {
  createDxf, appendDxfEntity, dxfHandles, dxfRecords, dxfObjectLinks, dxfClasses, dxfValue, dxfDimension, dxfDimensionAssociation, dxfDimensionAssociationFields,
  appendDxfDimensionAssociation, dxfDimensionAssociationRecord, dxfResolveDimensionAssociation, refreshDxfDimension, setDxfDimensionAssociation,
  setDxfPrimitives, readDxf, writeDxf, dxfLeaderStyleDefinition, dxfLeaderStyleFields, dxfLeaderOverrideMask, dxfLeaderOverrides, dxfEffectiveLeaderStyle,
  appendDxfLeaderStyle, dxfLeaderStyles, setDxfLeaderStyle, setDxfLeaderStyleReference, dxfMultiLeader,
  type DxfDocument, type DxfRecord, type DxfSnapPoint, type DxfLeaderStyleDefinition, type DxfMultiLeader, type DxfDimensionAssociation
} from '../../src/index.js'
const id = (r: DxfRecord) => String(dxfValue(r, 5))
const get = (d: DxfDocument, h: string) => dxfHandles(d).get(h)!
const snap = (handle: string, slot: 0 | 1 = 0): DxfSnapPoint => ({
  slot, snap: slot ? 1 : 13, target: { path: [handle], subentity: 2, marker: 0 }, parameter: slot, point: [0, 0, 2e50], hasLastPoint: false
})
const line = { type: 'LINE', start: [1, 2], end: [6, 2] } as const
const dimension = { type: 'DIMENSION', kind: 'aligned', definition: [1, 4], textPosition: [3, 4], first: [1, 2], second: [6, 2] } as const
function setup(version: 'AC1015' | 'AC1018' | 'AC1021' | 'AC1024' | 'AC1027' | 'AC1032' = 'AC1032') {
  const doc = createDxf({ version, entities: [line, dimension, { ...line, start: [1, 7], end: [13, 7] }] })
  const [l, d, other] = dxfRecords(doc).map(id) as [string, string, string]
  const spec: DxfDimensionAssociation = { dimension: d, transSpace: false, rotatedType: 0, points: [snap(l), snap(l, 1)] }
  const link = appendDxfDimensionAssociation(doc, spec)
  return { doc, l, d, other, spec, link }
}
function definition(doc: DxfDocument): DxfLeaderStyleDefinition {
  return {
    version: 2, contentType: 2, drawOrder: 1, leaderOrder: 0, maxPoints: 2, firstAngle: 0, secondAngle: 0,
    lineType: 1, lineColor: -1056964608, lineWeight: -2, landing: true, landingGap: 1, dogleg: true, doglegLength: 2,
    description: 'Label', arrowSize: 2, defaultText: 'Note', textStyle: id(dxfRecords(doc, 'TABLES').find(r => r.type === 'STYLE')!),
    leftAttachment: 1, rightAttachment: 3, textAngleType: 1, textAlignment: 0, textColor: -1056964608, textHeight: 3,
    frame: false, alignLeft: false, alignmentSpace: 2, blockColor: -1056964608, blockScale: [1, 1, 1], enableBlockScale: true,
    blockRotation: 0, enableBlockRotation: true, blockConnection: 0, scale: 1, overwrite: false, annotative: false, breakGap: 1,
    attachmentDirection: 0, bottomAttachment: 9, topAttachment: 10, group298: false
  }
}

describe('associative dimensions', () => {
  for (const version of ['AC1015', 'AC1018', 'AC1021', 'AC1024', 'AC1027', 'AC1032'] as const) {
    it('updates the dimension and its inverse links in ' + version, () => {
      const { doc, l, d, other, spec, link } = setup(version)
      expect(dxfClasses(doc).find(v => v.name === 'DIMASSOC')?.instances).toBe(version >= 'AC1018' ? 1 : undefined)
      for (const format of ['ascii', 'binary'] as const) {
        const copy = readDxf(writeDxf(doc, { format }))
        const index = dxfHandles(copy)
        const r = dxfDimensionAssociationRecord(index.get(d)!, index)!
        expect(id(r)).toBe(link)
        expect(dxfDimensionAssociation(r)).toEqual(spec)
        expect(dxfObjectLinks(index.get(l)!).reactors).toEqual([link])
        expect(dxfObjectLinks(index.get(d)!).reactors).toEqual([link])
        expect(dxfResolveDimensionAssociation(copy, r).measurement).toBe(5)
        setDxfPrimitives(copy, [{ record: get(copy, l), primitive: { ...line, end: [7, 10] } }])
        const result = dxfResolveDimensionAssociation(copy, get(copy, link))
        expect(result.geometricMeasurement).toBe(10)
        expect(result.points[1]!.position).toEqual([7, 10, 0])
        expect(refreshDxfDimension(copy, get(copy, link))).toBe(10)
        expect(dxfDimension(get(copy, d))).toMatchObject({ second: [7, 10, 0], storedMeasurement: 10 })
        setDxfDimensionAssociation(copy, get(copy, link), { ...spec, points: [snap(other), snap(other, 1)] })
        expect(dxfObjectLinks(get(copy, l)).reactors).toEqual([])
        expect(dxfObjectLinks(get(copy, other)).reactors).toEqual([link])
        expect(refreshDxfDimension(copy, get(copy, link))).toBe(12)
        expect(dxfDimension(get(copy, d))).toMatchObject({ first: [1, 7, 0], second: [13, 7, 0] })
      }
    })
  }
  it('preserves sparse slots, intersection handles and external paths', () => {
    const p = {
      ...snap('B', 1), snap: 6, target: { path: ['A', 'B'], subentity: 2, marker: 1, external: 'AB' },
      intersection: { path: ['C', 'D'], subentity: 2, marker: 3, external: 'CD' }, hasLastPoint: true
    }
    const a = { dimension: 'A0', transSpace: true, rotatedType: 1, points: [p] }
    const fields = dxfDimensionAssociationFields(a)
    expect(fields[2]).toEqual({ code: 90, value: 2 })
    const r = { type: 'DIMASSOC', start: 0, end: fields.length, groups: fields }
    expect(dxfDimensionAssociation(r)).toEqual(a)
    expect(() => dxfDimensionAssociation({ ...r, groups: fields.slice(0, -1) })).toThrow()
    expect(() => dxfDimensionAssociationFields({ ...a, points: [p, p] })).toThrow(/Duplicate/)
  })
  it('intersects two finite lines and rejects a skew pair', () => {
    const { doc, l, other, spec, link } = setup()
    setDxfPrimitives(doc, [{ record: get(doc, other), primitive: { ...line, start: [3, 0], end: [3, 8] } }])
    const crossing = { ...snap(l), snap: 6, intersection: { path: [other], subentity: 2, marker: 0 } }
    setDxfDimensionAssociation(doc, get(doc, link), { ...spec, points: [crossing] })
    expect(dxfResolveDimensionAssociation(doc, get(doc, link)).points[0]!.position).toEqual([3, 2, 0])
    setDxfPrimitives(doc, [{ record: get(doc, other), primitive: { ...line, start: [3, 0, 1], end: [3, 8, 1] } }])
    expect(() => refreshDxfDimension(doc, get(doc, link))).toThrow(/Skew/)
  })
  it('resolves a closed bulge midpoint and a circle quadrant', () => {
    const doc = createDxf({
      entities: [{ type: 'LWPOLYLINE', closed: true, vertices: [{ x: 0, y: 0 }, { x: 2, y: 0, bulge: 1 }] },
      { type: 'CIRCLE', center: [4, 3], radius: 2 }, dimension]
    })
    const [l, c, d] = dxfRecords(doc).map(id) as [string, string, string]
    const first = { ...snap(l), snap: 2, target: { path: [l], marker: 2, subentity: 2 } }
    const second = { ...snap(c, 1), snap: 5, point: [4, 5, 0] as const }
    const link = appendDxfDimensionAssociation(doc, { dimension: d, transSpace: false, rotatedType: 0, points: [first, second] })
    const { points } = dxfResolveDimensionAssociation(doc, get(doc, link))
    expect(points[0]!.position[0]).toBeCloseTo(1)
    expect(points[0]!.position[1]).toBeCloseTo(1)
    expect(points[1]!.position).toEqual([4, 5, 0])
  })
  it('keeps an associated picture intact when regeneration is unavailable', () => {
    const doc = createDxf({ blocks: [{ name: '*D1', entities: [line] }], entities: [line, { ...dimension, block: '*D1' }] })
    const [l, d] = dxfRecords(doc).map(id) as [string, string]
    const link = appendDxfDimensionAssociation(doc, { dimension: d, rotatedType: 0, transSpace: false, points: [snap(l), snap(l, 1)] })
    setDxfPrimitives(doc, [{ record: get(doc, l), primitive: { ...line, end: [11, 2] } }])
    const before = writeDxf(doc)
    expect(dxfResolveDimensionAssociation(doc, get(doc, link)).measurement).toBe(10)
    expect(() => refreshDxfDimension(doc, get(doc, link))).toThrow(/picture/)
    expect(writeDxf(doc)).toEqual(before)
  })
  it('does not mutate the drawing for invalid or duplicate dependencies', () => {
    const { doc, spec, link, d } = setup()
    const before = writeDxf(doc)
    expect(() => appendDxfDimensionAssociation(doc, spec)).toThrow(/Duplicate/)
    expect(() => setDxfDimensionAssociation(doc, get(doc, link), { ...spec, points: [snap('FFFF')] })).toThrow()
    expect(() => setDxfDimensionAssociation(doc, get(doc, link), { ...spec, points: [snap(d)] })).toThrow()
    expect(writeDxf(doc)).toEqual(before)
  })
})

describe('independent leader style objects', () => {
  it('preserves optional fields, historical order and duplicate attachment codes', () => {
    const style = { ...definition(createDxf()), repeated272: 9, topAttachment: undefined, rightAfterAlignment: true, rotationFlagFirst: true, enableBlockScale: undefined }
    const fields = dxfLeaderStyleFields(style)
    const r = { type: 'MLEADERSTYLE', groups: fields, start: 0, end: fields.length }
    expect(dxfLeaderStyleDefinition(r)).toEqual(style)
    expect(fields.filter(g => g.code === 272)).toHaveLength(2)
    expect(() => dxfLeaderStyleDefinition({ ...r, groups: fields.filter(g => g.code !== 342) })).toThrow(/342/)
  })
  it('handles all override bits including the high flag', () => {
    const names = dxfLeaderOverrides(0x7fffffff)
    expect(new Set(names).size).toBe(31)
    expect(dxfLeaderOverrideMask(names)).toBe(0x7fffffff)
    expect(dxfLeaderOverrides(279552)).toEqual(['contentType', 'textAlignment', 'defaultText'])
    expect(() => dxfLeaderOverrides(-1)).toThrow()
  })
  it('updates registration and distinguishes explicit overrides from the saved context', () => {
    const doc = createDxf(), s = definition(doc)
    const one = appendDxfLeaderStyle(doc, 'First', s)
    const two = appendDxfLeaderStyle(doc, 'Second', { ...s, description: 'Separate', xdata: [{ application: 'ACAD_MLEADERVER', groups: [{ code: 1070, value: 2 }] }] })
    const entity: DxfMultiLeader = {
      type: 'MULTILEADER', context: { leaders: [], text: { text: 'Changed' }, textHeight: 4 },
      properties: { style: one, textAlignment: 2, overrides: dxfLeaderOverrideMask(['textHeight', 'defaultText', 'textAlignment', 'blockHandle']) }
    }
    const h = appendDxfEntity(doc, entity)
    expect(dxfObjectLinks(get(doc, one)).reactors).toContain(h)
    setDxfLeaderStyleReference(doc, get(doc, h), get(doc, two))
    expect(dxfObjectLinks(get(doc, one)).reactors).not.toContain(h)
    expect(dxfObjectLinks(get(doc, two)).reactors).toContain(h)
    setDxfLeaderStyle(doc, get(doc, two), { ...s, description: 'Updated' })
    const copy = readDxf(writeDxf(doc, { format: 'binary' })), styles = dxfLeaderStyles(copy)
    expect(styles.size).toBe(2)
    const def = dxfLeaderStyleDefinition(styles.get('Second')!)
    expect(def.xdata?.[0]?.application).toBe('ACAD_MLEADERVER')
    expect(def.description).toBe('Updated')
    const leader = dxfMultiLeader(get(copy, h))
    expect(leader.properties.style).toBe(two)
    const effective = dxfEffectiveLeaderStyle(def, leader)
    expect(effective.values).toMatchObject({ textHeight: 4, textAlignment: 2, defaultText: 'Changed' })
    expect(effective.unresolved).toEqual(['blockHandle'])
    expect(dxfClasses(copy).find(c => c.name === 'MLEADERSTYLE')?.instances).toBe(2)
    const before = writeDxf(doc)
    expect(() => appendDxfLeaderStyle(doc, 'FIRST', s)).toThrow(/Duplicate/)
    expect(() => appendDxfLeaderStyle(doc, 'Invalid', { ...s, textStyle: 'FFFF' })).toThrow()
    expect(writeDxf(doc)).toEqual(before)
  })
})
