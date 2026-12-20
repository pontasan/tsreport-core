import { describe, it, expect } from 'vitest'
import {
  createDxf, readDxf, writeDxf, dxfRecords, dxfHandles, dxfTables, dxfValue, dxfClasses, dxfDictionaryIndex, dxfDictionaryEntry,
  dxfRenderObject, dxfRenderObjectFields, dxfRenderEntries, dxfRenderLinks, appendDxfRenderObject, setDxfRenderObject,
  setDxfActiveRenderPreset, removeDxfRenderObject, dxfRenderTarget, setDxfViewBackground,
  type DxfRenderObject, type DxfRapidPreset, type DxfRayTracePreset, type DxfRenderBackground,
  type DxfRecord, type DxfGroup, type DxfDocument
} from '../../src/index.js'

const rapid: DxfRapidPreset = {
  type: 'RAPIDRTRENDERSETTINGS', version: 2, name: 'Studio', materials: true, textureSampling: false, backFaces: false,
  shadows: true, preview: '', description: 'One hour', displayIndex: 4, predefined: false,
  presetVersion: 3, durationType: 1, levels: 3, minutes: 60, accuracy: 1, filter: 2, width: 3, height: 4
}
const ray: DxfRayTracePreset = {
  type: 'MENTALRAYRENDERSETTINGS', version: 1, name: 'Fine', materials: true, textureSampling: 2, backFaces: false,
  shadows: true, preview: 'preview.png', presetVersion: 1, minimumRate: -2, maximumRate: 3, filter: 4, width: 2, height: 3,
  contrast: [0.1, 0.2, 0.3, 0.4], shadowMode: 1, shadowMaps: true, rayTracing: false, rayDepth: [1, 2, 3],
  globalIllumination: true, photonsPerSample: 4, usePhotonRadius: false, photonRadius: 5, photonsPerLight: 6, photonDepth: [7, 8, 9],
  finalGather: true, gatherRays: 100, useMinimumRadius: true, useMaximumRadius: false, radiusInPixels: true, gatherRadii: [0.5, 2.5],
  luminanceScale: 12, diagnosticMode: 4, diagnosticGrid: 2, gridSize: 6, diagnosticPhoton: 1, diagnosticBsp: 0,
  exportStatistics: true, statisticsFile: 'work.mi', tileSize: 32, tileOrder: 5, memoryLimit: 256
}
const light: DxfRenderBackground = {
  type: 'RAPIDRTRENDERENVIRONMENT', enabled: true, file: 'env.hdr', rotation: -60, displayImage: false, background: '0', version: 2
}
const settings: DxfRenderObject[] = [
  rapid, { ...rapid, predefinedAtEnd: true }, ray, { ...ray, diagnosticSamples: false, energyMultiplier: 2 },
  { type: 'RENDERSETTINGS', version: 2, name: 'Base', materials: true, textureSampling: false, backFaces: true, shadows: false, preview: '' },
  light, { type: 'IBL_BACKGROUND', enabled: false, file: '', rotation: 180, displayImage: true, displayCode: 291, background: '0' },
  { type: 'SOLID_BACKGROUND', color: -1 },
  { type: 'GRADIENT_BACKGROUND', version: 1, top: 1, middle: 2, bottom: 3, horizon: 1, height: 0.5, rotation: 20 },
  { type: 'GROUND_PLANE_BACKGROUND', skyZenith: 12, skyHorizon: 13, undergroundHorizon: 14, undergroundAzimuth: 15, near: 16, far: 17 },
  { type: 'IMAGE_BACKGROUND', file: 'tree.png', fit: true, maintainAspect: false, tile: true, offset: [1, 2], scale: [3, 4] },
  { type: 'SKYLIGHT_BACKGROUND', version: 1, sun: '0' },
  { type: 'RENDERGLOBAL', version: 2, procedure: 0, destination: 1, save: true, filename: 'out.png', width: 1680, height: 960, presetsFirst: true, highInfo: false },
  { type: 'RENDERENVIRONMENT', version: 1, fog: true, backgroundFog: false, color: [0, 10, 255], density: [4, 30], distance: [10, 100], useImage: false, image: '' }
]
function row(type: string, groups: DxfGroup[]): DxfRecord { return { type, groups, start: 0, end: groups.length } }
function get(doc: DxfDocument, id: string) { return dxfHandles(doc).get(id)! }
function literal(type: string, body: readonly (readonly [number, string | number | boolean])[]) {
  return row(type, body.map(([code, value]) => ({ code, value })))
}

describe('DXF rendering fields', () => {
  it('decodes legacy integer sampling and the positional depth triples', () => {
    const r = literal(ray.type, [
      [100, 'AcDbRenderSettings'], [90, 1], [1, 'Fine'], [290, true], [90, 2], [290, false], [290, true], [1, 'preview.png'],
      [100, 'AcDbMentalRayRenderSettings'], [90, 1], [90, -2], [90, 3], [70, 4], [40, 2], [40, 3],
      [40, 0.1], [40, 0.2], [40, 0.3], [40, 0.4], [70, 1], [290, true], [290, false], [90, 1], [90, 2], [90, 3],
      [290, true], [90, 4], [290, false], [40, 5], [90, 6], [90, 7], [90, 8], [90, 9], [290, true], [90, 100],
      [290, true], [290, false], [290, true], [40, 0.5], [40, 2.5], [40, 12], [70, 4], [70, 2], [40, 6], [70, 1], [70, 0],
      [290, true], [1, 'work.mi'], [90, 32], [70, 5], [90, 256]
    ])
    expect(dxfRenderObject(r)).toEqual(ray)
    expect(dxfRenderObjectFields(ray)).toEqual(r.groups)
  })
  it('keeps both positions of the predefined flag and both duration conventions', () => {
    const r = literal(rapid.type, [
      [100, 'AcDbRenderSettings'], [90, 2], [1, 'Studio'], [290, true], [290, false], [290, false], [290, true], [1, ''], [1, 'One hour'], [90, 4],
      [290, false], [100, 'AcDbRapidRTRenderSettings'], [90, 3], [70, 1], [90, 3], [90, 60], [70, 1], [70, 2], [40, 3], [40, 4]
    ])
    expect(dxfRenderObject(r)).toEqual(rapid)
    expect(dxfRenderObjectFields(rapid)).toEqual(r.groups)
    r.groups.push(r.groups.splice(10, 1)[0]!)
    expect(dxfRenderObject(r)).toEqual({ ...rapid, predefinedAtEnd: true })
    expect(dxfRenderTarget(rapid, 'level-first')).toEqual({ mode: 'time', minutes: 60 })
    expect(dxfRenderTarget(rapid, 'time-first')).toEqual({ mode: 'levels', levels: 3 })
    for (const mode of ['level-first', 'time-first'] as const) {
      expect(dxfRenderTarget({ ...rapid, durationType: 2 }, mode)).toEqual({ mode: 'unlimited' })
    }
    r.groups.splice(10, 0, { code: 290, value: true })
    expect(() => dxfRenderObject(r)).toThrow(/Duplicate/)
  })
  it('separates the two environment bits with or without a version', () => {
    const r = literal(light.type, [[100, 'AcDbIBLBackground'], [90, 2], [290, true], [1, 'env.hdr'], [40, -60], [290, false], [340, '0']])
    expect(dxfRenderObject(r)).toEqual(light)
    expect(dxfRenderObjectFields(light)).toEqual(r.groups)
    r.groups.splice(1, 1)
    r.groups[4]!.code = 291
    expect(dxfRenderObjectFields(dxfRenderObject(r))).toEqual(r.groups)
  })
  it('rejects missing, surplus and invalid fields', () => {
    for (const s of settings) {
      const body = dxfRenderObjectFields(s)
      expect(() => dxfRenderObject(row(s.type, [...body, { code: 7, value: 'other' }]))).toThrow()
      expect(() => dxfRenderObject(row(s.type, [...body, { code: 100, value: 'Extra' }]))).toThrow()
    }
    for (const v of [{ ...rapid, levels: 51 }, { ...rapid, minutes: 0 }, { ...rapid, minutes: 1441 }, { ...ray, tileSize: 3 },
    { ...ray, memoryLimit: 127 }, { ...ray, minimumRate: 4 }, { ...ray, maximumRate: 6 }, { ...light, rotation: 181 }]) {
      expect(() => dxfRenderObjectFields(v)).toThrow()
    }
    expect(() => dxfRenderObject(row(rapid.type, dxfRenderObjectFields(rapid).slice(0, -1)))).toThrow()
  })
  for (const version of ['AC1027', 'AC1032'] as const) for (const format of ['ascii', 'binary'] as const) {
    it('registers named records and preserves active copies in ' + version + ' ' + format, () => {
      const doc = createDxf({ version })
      const ids = settings.map((value, i) => appendDxfRenderObject(doc, ['Settings', 'Set ' + i], value))
      const active = setDxfActiveRenderPreset(doc, rapid)
      expect(setDxfActiveRenderPreset(doc, { ...rapid, minutes: 12 })).toBe(active)
      const other = setDxfActiveRenderPreset(doc, ray)
      const out = readDxf(writeDxf(doc, { format }))
      const entries = dxfRenderEntries(out)
      expect(entries).toHaveLength(settings.length + 2)
      for (const [i, id] of ids.entries()) {
        const item = entries.find(e => e.handle === id)!
        expect(item.path).toEqual(['Settings', 'Set ' + i])
        expect(item.data).toEqual(settings[i])
      }
      expect(dxfRenderObject(get(out, active))).toEqual({ ...rapid, minutes: 12 })
      expect(dxfRenderObject(get(out, other))).toEqual(ray)
      expect(dxfRenderObject(get(out, ids[0]!))).toEqual(rapid)
      expect(dxfClasses(out).find(c => c.name === rapid.type)?.instances).toBe(3)
      expect(dxfDictionaryIndex(out).issues).toEqual([])
      expect(dxfDictionaryEntry(dxfDictionaryIndex(out), ['ACAD_RENDER_ACTIVE_SETTINGS'])?.start).toBe(get(out, other).start)
      removeDxfRenderObject(out, get(out, active))
      expect(dxfClasses(out).find(c => c.name === rapid.type)?.instances).toBe(2)
      expect(dxfHandles(out).has(active)).toBe(false)
    })
  }
})

describe('DXF render references and edits', () => {
  it('binds view records and rejects cycles, wrong classes and removal while referenced', () => {
    const doc = createDxf({
      viewTables: [
        { type: 'VIEW', name: 'Main', viewCenter: [1, 1], viewWidth: 8, viewHeight: 6, sun: '0' },
        { type: 'VPORT', name: '*ACTIVE', lowerLeft: [0, 0], upperRight: [1, 1], viewHeight: 8, aspect: 2, gridFlags: 1 }
      ], paperSpace: [{ type: 'VIEWPORT', center: [1, 1], width: 3, height: 2, status: 2, id: 2, lighting: { defaultLighting: true } }]
    })
    const a = appendDxfRenderObject(doc, ['ACAD_BACKGROUND', 'Solid'], { type: 'SOLID_BACKGROUND', color: 0xff0011 })
    const b = appendDxfRenderObject(doc, ['ACAD_BACKGROUND', 'Light'], { ...light, background: a })
    const c = appendDxfRenderObject(doc, ['ACAD_BACKGROUND', 'Other'], { ...light, background: b })
    const ids = ['VIEW', 'VPORT'].map(t => String(dxfValue(dxfRecords(doc, 'TABLES').find(r => r.type === t)!, 5)))
    ids.push(String(dxfValue(dxfRecords(doc).find(r => r.type === 'VIEWPORT' && dxfValue(r, 69) === 2)!, 5)))
    for (const id of ids) setDxfViewBackground(doc, get(doc, id), b)
    const links = dxfRenderLinks(doc)
    expect(links.filter(l => l.handle === b && l.code === 332)).toHaveLength(3)
    expect(links.every(l => l.status === 'ok')).toBe(true)
    const before = writeDxf(doc)
    expect(() => removeDxfRenderObject(doc, get(doc, a))).toThrow(/referenced/)
    expect(() => setDxfRenderObject(doc, get(doc, b), { ...light, background: c })).toThrow(/cycle/)
    expect(() => setDxfViewBackground(doc, get(doc, ids[0]!), ids[1]!)).toThrow(/background/)
    expect(() => appendDxfRenderObject(doc, ['Other'], { ...light, background: 'FFFF' })).toThrow(/missing/)
    expect(writeDxf(doc)).toEqual(before)
    for (const id of ids) setDxfViewBackground(doc, get(doc, id), null)
    removeDxfRenderObject(doc, get(doc, c))
    removeDxfRenderObject(doc, get(doc, b))
    removeDxfRenderObject(doc, get(doc, a))
    expect(dxfRenderLinks(doc)).toEqual([])
  })
  it('reports an invalid imported handle until explicitly reassigned', () => {
    const d = createDxf()
    const id = appendDxfRenderObject(d, ['ACAD_BACKGROUND', 'Map'], light)
    const ptr = get(d, id).groups.find(g => g.code === 340)!
    ptr.value = 'FFFF'
    expect(dxfRenderLinks(d)[0]?.status).toBe('missing')
    ptr.value = id
    expect(dxfRenderLinks(d)[0]?.status).toBe('cycle')
    ptr.value = String(dxfValue(dxfRecords(d, 'TABLES')[0]!, 5))
    expect(dxfRenderLinks(d)[0]?.status).toBe('wrongType')
    const v = dxfRenderObject(get(d, id))
    if (v.type !== 'RAPIDRTRENDERENVIRONMENT') throw new Error()
    setDxfRenderObject(d, get(d, id), { ...v, rotation: 90 })
    expect(dxfRenderLinks(d)[0]?.status).toBe('wrongType')
    setDxfRenderObject(d, get(d, id), light)
    expect(dxfRenderLinks(d)[0]?.status).toBe('null')
  })
  it('preserves comments and extended data and registers applications', () => {
    const doc = createDxf()
    const xdata = [{ application: 'Added', groups: [{ code: 1070, value: 1 }] }]
    const id = appendDxfRenderObject(doc, ['ACAD_RENDER_RAPIDRT_SETTINGS', 'Custom'], { ...rapid, xdata })
    const r = get(doc, id)
    doc.groups.splice(r.start + 8, 0, { code: 999, value: 'retain' })
    expect(() => setDxfRenderObject(doc, r, rapid)).toThrow(/Stale/)
    setDxfRenderObject(doc, get(doc, id), { ...rapid, minutes: 80 })
    const out = readDxf(writeDxf(doc))
    expect(dxfRenderObject(get(out, id))).toEqual({ ...rapid, minutes: 80, xdata })
    expect(dxfValue(get(out, id), 999)).toBe('retain')
    expect(dxfTables(out).find(t => t.name === 'APPID')!.records.some(r => dxfValue(r, 2) === 'Added')).toBe(true)
    setDxfRenderObject(out, get(out, id), { ...rapid, xdata: [] })
    expect(dxfRenderObject(get(out, id))).toEqual(rapid)
  })
  for (const version of ['AC1015', 'AC1018'] as const) {
    it('preserves registered ray tracing presets in ' + version, () => {
      const doc = createDxf({ version })
      const id = setDxfActiveRenderPreset(doc, { ...ray, diagnosticSamples: false, energyMultiplier: 1 })
      for (const format of ['ascii', 'binary'] as const) {
        const out = readDxf(writeDxf(doc, { format }))
        expect(dxfRenderObject(get(out, id))).toEqual({ ...ray, diagnosticSamples: false, energyMultiplier: 1 })
        const entry = dxfClasses(out).find(c => c.name === ray.type)!
        expect(entry.instances).toBe(version === 'AC1015' ? undefined : 1)
      }
    })
  }
  it('rejects unavailable versions and duplicate dictionary keys without changes', () => {
    const doc = createDxf({ version: 'AC1024' })
    expect(() => appendDxfRenderObject(doc, ['Settings', 'New'], rapid)).toThrow(/AC1027/)
    const id = appendDxfRenderObject(doc, ['Settings', 'Old'], ray)
    const before = writeDxf(doc)
    expect(() => appendDxfRenderObject(doc, ['settings', 'old'], ray)).toThrow(/Duplicate/)
    expect(() => setDxfRenderObject(doc, get(doc, id), rapid)).toThrow(/Mismatched/)
    expect(writeDxf(doc)).toEqual(before)
  })
})
