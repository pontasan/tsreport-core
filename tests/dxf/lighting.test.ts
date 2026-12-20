import { describe, it, expect } from 'vitest'
import {
  createDxf, readDxf, writeDxf, dxfRecords, dxfValue, dxfHandles, dxfTables, dxfClasses, appendDxfEntity,
  dxfLight, dxfLightFields, dxfLightList, dxfLightListFields, dxfResolveLightList, appendDxfLightList, setDxfLight, setDxfLightList,
  dxfSun, dxfSunFields, dxfSunSeconds, dxfViewSun, appendDxfSun, setDxfSun,
  dxfSunStudy, dxfSunStudyFields, appendDxfSunStudy, setDxfSunStudy, dxfDictionary,
  type DxfLight, type DxfSun, type DxfSunStudy, type DxfDocument, type DxfGroup, type DxfRecord
} from '../../src/index.js'

const lamp: DxfLight = {
  type: 'LIGHT', version: 1, name: 'East', kind: 3, enabled: true, plotGlyph: false,
  intensity: 2.5, position: [3, 4, 5], target: [1, 2, 0], attenuation: 2, useLimits: true, startLimit: 1, endLimit: 12,
  hotspot: 33, falloff: 50, shadows: true, shadowType: 1, mapSize: 512, softness: 3, colorIndex: 4
}
const sun: DxfSun = {
  version: 1, enabled: true, colorIndex: 7, lightColor: 0xfab123, intensity: 1, shadows: true,
  julianDay: 2460999, time: 45000, daylightSaving: false, shadowType: 0, mapSize: 256, softness: 1
}
const study: DxfSunStudy = {
  version: 1, name: 'Morning', description: 'Plan', outputType: 0,
  selectDates: true, dates: [{ julianDay: 2461111, seconds: 23450 }, { julianDay: 2461200, seconds: 45678 }],
  selectRange: true, range: { start: 3600, end: 7200, interval: 300 }, hours: [false, true, false],
  pageSetup: '0', view: '0', visualStyle: '0', shadePlot: 2, viewportsPerPage: 4, rows: 2, columns: 2,
  spacing: 1, lockViewports: true, labelViewports: false, textStyle: '0'
}
function get(doc: DxfDocument, id: string) { return dxfHandles(doc).get(id)! }
function id(r: DxfRecord) { return String(dxfValue(r, 5)) }
function rec(type: string, groups: DxfGroup[]): DxfRecord { return { type, groups, start: 0, end: groups.length } }
const first = (doc: DxfDocument, t: string) => dxfRecords(doc, 'TABLES').find(r => r.type === t)!
describe('Light sources and sun settings', () => {
  for (const format of ['ascii', 'binary'] as const) {
    it('registers ordered lights, multiple lists and synchronized names in ' + format, () => {
      const doc = createDxf({ entities: [lamp, { ...lamp, name: 'South', kind: 2, legacyColor: -1023410171, layer: 'Room', color: 2 }] })
      const [a, b] = dxfRecords(doc).map(id) as [string, string]
      const c = appendDxfEntity(doc, { ...lamp, name: 'Far', kind: 1, attenuation: 0 })
      const lights = [{ handle: b, name: 'South' }, { handle: c, name: 'Far' }, { handle: a, name: 'East' }]
      const l = appendDxfLightList(doc, 'Group A', { version: 1001, lights })
      const other = appendDxfLightList(doc, 'Group B', { version: 1001, lights: [lights[0]!] })
      setDxfLight(doc, get(doc, b), { ...dxfLight(get(doc, b)), name: 'West', intensity: 3 })
      const d = readDxf(writeDxf(doc, { format }))
      expect(dxfLight(get(d, b))).toMatchObject({ legacyColor: -1023410171, kind: 2, intensity: 3, name: 'West', colorIndex: 4 })
      expect(dxfValue(get(d, b), 62)).toBe(2)
      expect(dxfClasses(d).find(r => r.name === 'LIGHT')!.instances).toBe(3)
      expect(dxfClasses(d).find(r => r.name === 'LIGHTLIST')!.instances).toBe(2)
      expect(dxfLightList(get(d, other)).lights).toEqual([{ handle: b, name: 'West' }])
      const list = dxfLightList(get(d, l))
      expect(list.lights.map(v => v.name)).toEqual(['West', 'Far', 'East'])
      expect(dxfResolveLightList(list, dxfHandles(d)).map(row => row.status)).toEqual(['ok', 'ok', 'ok'])
      setDxfLightList(d, get(d, l), { ...list, lights: [] })
      expect(dxfLightList(get(d, l)).lights).toEqual([])
    })
    it('links view and viewport owners independently in ' + format, () => {
      const d = createDxf({
        viewTables: [
          { type: 'VPORT', name: '*ACTIVE', viewHeight: 10, aspect: 1, lowerLeft: [0, 0], upperRight: [1, 1], lighting: { sun: '0' } },
          { type: 'VIEW', name: 'Front', viewHeight: 1, viewWidth: 2, viewCenter: [0, 0] }]
      })
      const frame = appendDxfEntity(d, { type: 'VIEWPORT', center: [1, 1], width: 20, height: 10, status: 2, id: 2 })
      const ids = [frame, id(first(d, 'VIEW')), id(first(d, 'VPORT'))]
      for (const owner of ids) {
        const h = appendDxfSun(d, get(d, owner), sun)
        setDxfSun(d, get(d, h), { ...sun, time: 54000000, daylightSaving: true })
        expect(() => appendDxfSun(d, get(d, owner), sun)).toThrow(/already/)
      }
      const doc = readDxf(writeDxf(d, { format }))
      for (const owner of ids) {
        const row = dxfViewSun(get(doc, owner), dxfHandles(doc))!
        expect(dxfValue(row, 330)).toBe(owner)
        expect(dxfSunSeconds(dxfSun(row), 'milliseconds')).toBe(54000)
        expect(dxfSun(row).daylightSaving).toBe(true)
      }
      expect(dxfClasses(doc).find(r => r.name === 'SUN')!.instances).toBe(3)
    })
    it('keeps sheet subset flags separate from hours and date pairs in ' + format, () => {
      const d = createDxf()
      const v = { ...study, textStyle: id(first(d, 'STYLE')), sheetSet: { name: 'Set', useSubset: false, subset: 'One' } }
      const h = appendDxfSunStudy(d, v)
      const doc = readDxf(writeDxf(d, { format }))
      const r = get(doc, h)
      expect(dxfSunStudy(r)).toMatchObject(v)
      expect(dxfDictionary(get(doc, String(dxfValue(r, 330)))).get(v.name)).toBe(h)
      setDxfSunStudy(doc, r, { ...study, dates: [], hours: [], range: undefined, selectRange: false, selectDates: false })
      const saved = dxfSunStudy(get(doc, h))
      expect(saved.range).toBeUndefined()
      expect(saved.sheetSet).toBeUndefined()
      expect(saved.dates).toEqual([])
      expect(saved.hours).toEqual([])
    })
  }
  it('keeps area-sampled shadows for both light sources and the sun', () => {
    const source = dxfLightFields({ ...lamp, shadowType: 2 })
    const sky = dxfSunFields({ ...sun, shadowType: 2 })
    expect(source.find(g => g.code === 73)!.value).toBe(2)
    expect(sky.find(g => g.code === 70)!.value).toBe(2)
    expect(dxfLight(rec('LIGHT', source)).shadowType).toBe(2)
    expect(dxfSun(rec('SUN', sky)).shadowType).toBe(2)
  })
  it('treats ambiguous time units explicitly', () => {
    expect(dxfSunSeconds(sun, 'seconds')).toBe(45000)
    expect(dxfSunSeconds(sun, 'milliseconds')).toBe(45)
    expect(() => dxfSunSeconds({ ...sun, time: 54000000 }, 'seconds')).toThrow()
    expect(() => dxfSunSeconds({ ...sun, time: 86400000 }, 'milliseconds')).toThrow()
  })
  it('distinguishes missing references, wrong types and stale names without partial edits', () => {
    const doc = createDxf({ entities: [lamp] })
    const v = { version: 1, lights: [{ handle: 'FFFF', name: 'X' }, { handle: id(first(doc, 'LAYER')), name: 'Y' }, { handle: id(dxfRecords(doc)[0]!), name: 'Z' }] }
    expect(dxfResolveLightList(v, dxfHandles(doc)).map(l => l.status)).toEqual(['missing', 'wrongType', 'nameMismatch'])
    const before = writeDxf(doc)
    expect(() => appendDxfLightList(doc, 'Bad', v)).toThrow(/reference/)
    expect(() => appendDxfSunStudy(doc, { ...study, textStyle: v.lights[1]!.handle })).toThrow(/STYLE/)
    expect(() => appendDxfSun(doc, first(doc, 'LAYER'), sun)).toThrow(/view/)
    expect(writeDxf(doc)).toEqual(before)
  })
  it('checks counts, time boundaries, flags and ordered pairs', () => {
    const f = dxfSunStudyFields(study)
    for (const code of [91, 73]) expect(() => dxfSunStudy(rec('SUNSTUDY', f.map(g => g.code === code ? { code, value: 9999999 } : g)))).toThrow()
    expect(() => dxfSunStudyFields({ ...study, range: undefined })).toThrow(/range/)
    expect(() => dxfSunStudyFields({ ...study, dates: [{ julianDay: 1, seconds: 86400 }] })).toThrow()
    expect(() => dxfLightList(rec('LIGHTLIST', dxfLightListFields({ version: 1, lights: [{ handle: 'A', name: 'One' }] }).slice(0, -1)))).toThrow()
    expect(() => dxfSun(rec('SUN', dxfSunFields(sun).filter(g => g.code !== 291)))).toThrow()
    expect(() => dxfLightFields({ ...lamp, intensity: -1 })).toThrow()
  })
  it('keeps unknown light extensions intact on rejected edits', () => {
    const doc = createDxf({ entities: [{ ...lamp, extra: [{ code: 44, value: 12 }] }] })
    const before = writeDxf(doc)
    expect(() => setDxfLight(doc, dxfRecords(doc)[0]!, lamp)).toThrow(/field 44/)
    expect(writeDxf(doc)).toEqual(before)
  })
  it('rejects stale owners and stale reverse links', () => {
    const doc = createDxf({ viewTables: [{ type: 'VIEW', name: 'Front', viewHeight: 1, viewWidth: 2, viewCenter: [0, 0] }] })
    const view = first(doc, 'VIEW')
    expect(dxfViewSun(view, dxfHandles(doc))).toBeUndefined()
    const h = appendDxfSun(doc, view, sun)
    expect(() => appendDxfSun(doc, view, sun)).toThrow(/Stale/)
    get(doc, h).groups.find(g => g.code === 330)!.value = '0'
    expect(() => dxfViewSun(first(doc, 'VIEW'), dxfHandles(doc))).toThrow(/link/)
  })
})
