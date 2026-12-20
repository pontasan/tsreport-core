import { describe, expect, it } from 'vitest'
import {
  createDxf, appendDxfEntity, writeDxf, readDxf, dxfRecords, dxfHandles, dxfClasses, dxfValue, dxfTables, dxfDictionary,
  dxfSectionPlane, dxfSectionPlaneFields, dxfSectionSettings, dxfSectionSettingsFields, dxfSectionManager, dxfSectionManagerFields,
  dxfSectionRegistry, appendDxfSectionPlane, setDxfSectionPlane, dxfSectionLine, dxfSectionLineFields, setDxfSectionLine,
  type DxfSectionPlane, type DxfSectionSettings, type DxfSectionLine, type DxfSectionGeometry, type DxfGroup, type DxfRecord
} from '../../src/index.js'

const geometry: DxfSectionGeometry = {
  sectionType: 2, kind: 2, flags: 5, color: { code: 63, index: 2, rgb: 0xff9900, name: 'Orange' }, layer: '0', lineType: 'Continuous',
  lineTypeScale: 1.2, plotStyle: 'ByColor', lineWeight: 40, faceTransparency: 15, edgeTransparency: 23, hatchType: 1,
  hatchName: 'ANGLE', angle: 0.5, scale: 16, spacing: 3, endMarker: 'SectionGeometrySettingsEnd'
}
const settings: DxfSectionSettings = {
  current: 2, generations: [
    { sectionType: 2, options: 65, sources: [], destination: '0', file: 'sheet.dxf', geometry: [geometry] },
    { sectionType: 4, options: 17, sources: [], destination: '0', file: '', geometry: [{ ...geometry, sectionType: 4, kind: 8, color: { code: 62, index: 256 }, endMarker: 'SectionGeometrySettings' }] }
  ], xdata: [{ application: 'Test', groups: [{ code: 1070, value: 12 }] }]
}
const plane: Omit<DxfSectionPlane, 'settings'> = {
  name: 'North', state: 4, flags: 1, vertical: [0, 0, 1], vertices: [[0, 0, 3], [12, 0, 3], [14, 4, 3]], back: [[14, 12, 3], [0, 12, 3]],
  top: 12, bottom: 3, transparency: 45, indicator: { code: 63, index: 6, detail: 'Shade' }, xdata: [{ application: 'Test', groups: [{ code: 1040, value: 1.5 }] }]
}
const line: DxfSectionLine = {
  type: 'SECTIONLINE', viewVersion: 0, style: '0', scale: 1.25, view: '0', viewCode: 1001, symbolVersion: 0, flags: 0,
  vertices: [{ point: [2, 3, 4], bulge: 0.25, label: 'A', offset: [3, 0, 1], flag: 0 }, { point: [5, 6, 0], bulge: 0, label: 'B', offset: [2, 1, 0], flag: 1 }],
  xdata: plane.xdata
}
function record(type: string, groups: DxfGroup[]): DxfRecord { return { type, groups, start: 0, end: groups.length } }
describe('Section planes and generated section settings', () => {
  it.each(['AC1021', 'AC1024', 'AC1027', 'AC1032'] as const)('keeps a single ordered registry in %s', version => {
    const doc = createDxf({ version })
    const id = appendDxfSectionPlane(doc, plane, settings, { layer: 'Cut', color: 4 })
    const other = appendDxfSectionPlane(doc, { ...plane, name: 'West' }, settings)
    for (const format of ['ascii', 'binary'] as const) {
      const d = readDxf(writeDxf(doc, { format })), reg = dxfSectionRegistry(d)
      expect(reg.data).toEqual({ members: [id, other], fullUpdate: true })
      expect(dxfDictionary(dxfRecords(d, 'OBJECTS')[0]!).get('ACAD_SECTION_MANAGER')).toBe(dxfValue(reg.manager!, 5))
      expect(reg.entries.map(e => e.plane.name)).toEqual(['North', 'West'])
      const e = reg.entries[0]!
      expect(e.plane).toEqual({ ...plane, settings: dxfValue(e.settingsRecord, 5) })
      expect(dxfValue(e.record, 62)).toBe(4)
      expect(e.settings).toEqual(settings)
      expect(dxfValue(e.settingsRecord, 330)).toBe(id)
      expect(dxfClasses(d).filter(c => c.name.startsWith('SECTION')).map(c => [c.name, c.instances, c.isEntity])).toEqual([
        ['SECTIONOBJECT', 2, true], ['SECTION_SETTINGS', 2, false], ['SECTION_MANAGER', 1, false]
      ])
      expect(dxfTables(d).find(t => t.name === 'APPID')!.records.filter(r => dxfValue(r, 2) === 'Test')).toHaveLength(1)
      expect(dxfTables(d).find(t => t.name === 'LAYER')!.records.some(r => dxfValue(r, 2) === 'Cut')).toBe(true)
    }
  })
  it('changes selection and destination block without changing ownership', () => {
    const doc = createDxf({ blocks: [{ name: 'Target', entities: [] }] })
    const id = appendDxfEntity(doc, { type: 'POINT', point: [0, 2] })
    const target = dxfRecords(doc, 'TABLES').find(r => r.type === 'BLOCK_RECORD' && dxfValue(r, 2) === 'Target')!
    const destination = String(dxfValue(target, 5))
    appendDxfSectionPlane(doc, plane, settings)
    const e = dxfSectionRegistry(doc).entries[0]!
    const generations = [{ ...settings.generations[0]!, options: 34, sources: [id], destination, file: '' }]
    setDxfSectionPlane(doc, e.record, { ...e.plane, back: [], state: 1, xdata: undefined }, { current: 2, generations })
    const entry = dxfSectionRegistry(doc).entries[0]!
    expect(entry.plane).toEqual({ ...e.plane, back: [], state: 1 })
    expect(entry.settings).toEqual({ ...settings, generations })
    expect(entry.plane.settings).toBe(e.plane.settings)
    expect(() => setDxfSectionPlane(doc, e.record, e.plane)).toThrow(/Stale/)
  })
  it('recognizes both object spellings and rejects count, marker and handle errors', () => {
    const g = dxfSectionSettingsFields(settings)
    expect(dxfSectionSettings(record('SECTIONSETTINGS', g))).toEqual(settings)
    const m = { fullUpdate: false, members: ['A', 'B'] }
    expect(dxfSectionManager(record('SECTIONMANAGER', dxfSectionManagerFields(m)))).toEqual(m)
    expect(() => dxfSectionManagerFields({ ...m, members: ['A', '0a'] })).toThrow(/duplicate/)
    for (const code of [91, 92, 93, 3]) {
      const fields = g.map(f => ({ ...f }))
      fields.find(f => f.code === code)!.value = code === 3 ? 'Wrong' : 2000000
      expect(() => dxfSectionSettings(record('SECTION_SETTINGS', fields))).toThrow()
    }
    const fields = dxfSectionPlaneFields({ ...plane, settings: 'F' })
    fields.find(f => f.code === 93)!.value = 1
    expect(() => dxfSectionPlane(record('SECTIONOBJECT', fields))).toThrow()
    expect(() => dxfSectionPlane(record('SECTION', fields))).toThrow()
  })
  it('refuses invalid edits atomically, including ambiguous references', () => {
    const doc = createDxf()
    appendDxfSectionPlane(doc, plane, settings)
    const e = dxfSectionRegistry(doc).entries[0]!, bytes = writeDxf(doc)
    for (const v of [{ options: 18, sources: [] }, { options: 18, sources: [e.plane.settings] }, { options: 33, destination: '0' }, { options: 65, file: '' }, { options: 49 }]) {
      expect(() => setDxfSectionPlane(doc, e.record, e.plane, { current: 2, generations: [{ ...settings.generations[0]!, ...v }] })).toThrow()
    }
    expect(() => appendDxfSectionPlane(doc, { ...plane, name: 'NORTH' }, settings)).toThrow(/Duplicate/)
    expect(() => appendDxfSectionPlane(doc, { ...plane, name: 'Side', top: NaN }, settings)).toThrow()
    expect(() => setDxfSectionPlane(doc, e.record, { ...e.plane, settings: '0' })).toThrow()
    expect(writeDxf(doc)).toEqual(bytes)
    e.settingsRecord.groups.find(g => g.code === 330)!.value = '0'
    expect(() => dxfSectionRegistry(doc)).toThrow(/owner/)
  })
  it('rejects invalid direction, transparency, missing vertices and unsupported versions', () => {
    const value = { ...plane, settings: '10' }
    expect(() => dxfSectionPlaneFields({ ...value, vertical: [0, 0] })).toThrow()
    expect(() => dxfSectionPlaneFields({ ...value, vertices: [] })).toThrow()
    expect(() => dxfSectionPlaneFields({ ...value, transparency: 101 })).toThrow()
    expect(() => appendDxfSectionPlane(createDxf({ version: 'AC1018' }), plane, settings)).toThrow(/AC1021/)
  })
  it('separates view and section data and updates both point counts', () => {
    const doc = createDxf({ version: 'AC1027', entities: [line] })
    const id = appendDxfEntity(doc, line, 'paper')
    const r = dxfHandles(doc).get(id)!
    expect(dxfValue(r, 67)).toBe(1)
    const next = { ...line, vertices: [...line.vertices, { point: [8, 9, 0] as const, bulge: 0, label: 'C', offset: [0, 0, 0] as const, flag: 1 }] }
    setDxfSectionLine(doc, r, next)
    for (const format of ['ascii', 'binary'] as const) {
      const [a, b] = dxfRecords(readDxf(writeDxf(doc, { format })))
      expect(dxfSectionLine(a!)).toEqual(line)
      expect(dxfSectionLine(b!)).toEqual(next)
      expect(b!.groups.filter(g => g.code === 90).map(g => g.value)).toEqual([3, 0, 3])
    }
    const bad = dxfSectionLineFields(line)
    bad.find(g => g.code === 90)!.value = 3
    expect(() => dxfSectionLine(record('SECTIONLINE', bad))).toThrow(/counts/)
    expect(() => createDxf({ version: 'AC1024', entities: [line] })).toThrow(/AC1027/)
  })
})
