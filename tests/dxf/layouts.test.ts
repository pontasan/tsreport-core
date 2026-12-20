import { describe, it, expect } from 'vitest'
import {
  createDxf, dxfLayout, dxfLayouts, dxfPlotSettings, dxfPlotScale, dxfPrintableSize,
  dxfActiveLayout, dxfPageSetups, dxfValue, dxfHandles, dxfRecords, dxfPlotSettingsFields,
  setDxfLayout, setDxfPlotSettings, appendDxfEntity, renameDxfLayout, setDxfActiveLayout,
  writeDxf, readDxf, type DxfDocument, type DxfPlotSettings, type DxfViewport
} from '../../src/index.js'

const page: DxfPlotSettings = {
  name: 'A', device: 'Print', media: 'A4', margins: [10, 15, 20, 25], paperSize: [210, 297],
  offset: [2, 3], window: [[3, 5], [9, 12]], scale: [1, 50], flags: 16, units: 1, rotation: 1, area: 4,
  standardScale: 25, shadeMode: 1, shadeResolution: 5, shadeDpi: 300, scaleFactor: 0.02, imageOrigin: [0, 1]
}
const frame: DxfViewport = { type: 'VIEWPORT', id: 2, status: 1, width: 120, height: 80, center: [60, 40], viewHeight: 800 }
function book() {
  return createDxf({
    modelLayout: { name: 'Model', activeViewportIndex: 0 },
    viewTables: [{ type: 'VPORT', name: '*Active', viewHeight: 2, lowerLeft: [0, 0], upperRight: [1, 1] }],
    pageSetups: [page],
    paperLayouts: [
      { name: 'First', activeViewportIndex: 0, entities: [frame, { type: 'POLYLINE', vertices: [[0, 0], [1, 1]] }] },
      {
        name: 'Second', active: true, plot: page, plotOverride: { ...page, name: '', rotation: 3 }, activeViewportIndex: 0,
        entities: [{ type: 'POINT', point: [123, 456], extra: [{ code: 410, value: 'Second' }] }, frame]
      },
      { name: 'Empty' }]
  })
}
const entry = (d: DxfDocument, name: string) => dxfLayouts(d).find(v => v.layout.name === name)!
describe('DXF paper layouts and print settings', () => {
  for (const format of ['ascii', 'binary'] as const) {
    it('separates named setups, overrides and sheet ownership in ' + format, () => {
      const d = readDxf(writeDxf(book(), { format }))
      expect(dxfLayouts(d).flatMap(e => e.issues)).toEqual([])
      expect(dxfActiveLayout(d)?.layout.name).toBe('Second')
      expect(entry(d, 'Model').activeViewport?.type).toBe('VPORT')
      expect(entry(d, 'First').layout.tabOrder).toBe(1)
      expect(entry(d, 'Second').layout.tabOrder).toBe(2)
      expect(entry(d, 'Second').activeViewport?.type).toBe('VIEWPORT')
      expect(dxfPlotSettings(entry(d, 'Second').plotOverride!).rotation).toBe(3)
      expect(dxfPlotSettings(dxfPageSetups(d).get('A')!)).toMatchObject(page)
      expect(entry(d, 'First').entities.map(r => r.type)).toEqual(['VIEWPORT', 'POLYLINE', 'VERTEX', 'VERTEX', 'SEQEND'])
      expect(dxfRecords(d).map(r => r.type)).toEqual(['POINT', 'VIEWPORT'])
    })
    it('appends to inactive blocks and moves whole sequences through sheet changes in ' + format, () => {
      const d = book()
      const id = appendDxfEntity(d, { type: 'CIRCLE', center: [5, 3], radius: 4, layer: 'Marks' }, { layout: 'first' })
      const p = entry(d, 'First'), owner = p.layout.blockHandle
      expect(dxfValue(dxfHandles(d).get(id)!, 330)).toBe(owner)
      const before = p.entities.map(r => dxfValue(r, 5))
      setDxfActiveLayout(d, 'First')
      const copy = readDxf(writeDxf(d, { format }))
      expect(dxfActiveLayout(copy)?.entities.map(r => dxfValue(r, 5))).toEqual(before)
      expect(dxfRecords(copy).map(r => dxfValue(r, 5))).toEqual(before)
      expect(entry(copy, 'Second').entities.map(r => r.type)).toEqual(['POINT', 'VIEWPORT'])
      setDxfActiveLayout(copy, 'Empty')
      expect(dxfRecords(copy)).toHaveLength(0)
      setDxfActiveLayout(copy, 'Model')
      expect(dxfActiveLayout(copy)?.layout.name).toBe('Model')
      setDxfActiveLayout(copy, 'Second')
      expect(entry(copy, 'First').entities.map(r => dxfValue(r, 5))).toEqual(before)
      expect(dxfLayouts(copy).flatMap(e => e.issues)).toEqual([])
    })
    it('renames the sheet, dictionary and explicit layout tags in ' + format, () => {
      const d = book()
      renameDxfLayout(d, 'Second', '図面2')
      const copy = readDxf(writeDxf(d, { format }))
      expect(dxfActiveLayout(copy)?.layout.name).toBe('図面2')
      expect(dxfValue(dxfRecords(copy)[0]!, 410)).toBe('図面2')
      expect(dxfLayouts(copy).flatMap(e => e.issues)).toEqual([])
    })
  }
  it('edits the selected subclass without overwriting common and extended data', () => {
    const d = book()
    const first = entry(d, 'Second')
    d.groups.splice(first.record.end, 0, { code: 1001, value: 'ACAD' }, { code: 1000, value: 'Unrelated' })
    const r = entry(d, 'Second').record
    setDxfPlotSettings(d, r, { ...dxfPlotSettings(r), name: 'B', rotation: 2 })
    expect(() => setDxfPlotSettings(d, r, page)).toThrow(/Stale/)
    const current = entry(d, 'Second')
    expect(current.layout.name).toBe('Second')
    setDxfLayout(d, current.record, { ...current.layout, elevation: 4 })
    const v = entry(d, 'Second')
    expect(v.layout.elevation).toBe(4)
    expect(v.layout.plot?.name).toBe('B')
    expect(dxfValue(v.record, 1000)).toBe('Unrelated')
    expect(v.layout.blockHandle).toBe(first.layout.blockHandle)
  })
  it('computes rotated printable extents and scale in the declared units', () => {
    expect(dxfPrintableSize(page)).toEqual([257, 180])
    expect(dxfPrintableSize({ ...page, units: 0 })[0]).toBeCloseTo(257 / 25.4)
    expect(dxfPrintableSize({ ...page, units: 2 }, 254)).toEqual([2570, 1800])
    expect(dxfPlotScale(page)).toBe(0.02)
    expect(dxfPlotScale({ ...page, standardScale: 8 })).toBeCloseTo(1 / 48)
    expect(dxfPlotScale({ ...page, flags: 0, scale: [2, 3] })).toBeCloseTo(2 / 3)
    expect(dxfPlotScale({ ...page, standardScale: 0 }, [514, 180])).toBe(0.5)
    expect(dxfPlotScale({ ...page, standardScale: 0, units: 2 }, [514, 180], 254)).toBe(5)
    expect(() => dxfPrintableSize({ ...page, units: 2 })).toThrow()
    expect(() => dxfPlotSettingsFields({ ...page, shadeDpi: 99 })).toThrow()
    expect(() => dxfPlotSettingsFields({ ...page, scale: [1, 0] })).toThrow()
  })
  it('rejects conflicting sheets and broken links before mutation', () => {
    expect(() => createDxf({ paperLayouts: [{ name: 'X' }, { name: 'x' }] })).toThrow()
    expect(() => createDxf({ paperSpace: [], paperLayouts: [{ name: 'X' }] })).toThrow()
    expect(() => createDxf({ paperLayouts: [{ name: 'A', active: true }, { name: 'B', active: true }] })).toThrow()
    expect(() => createDxf({ version: 'AC1014', paperLayouts: [{ name: 'Sheet' }] })).toThrow()
    expect(() => createDxf({ paperLayouts: [{ name: 'Sheet', activeViewportIndex: 0 }] })).toThrow()
    expect(() => createDxf({ pageSetups: [page, page] })).toThrow()
    const d = book(), before = writeDxf(d)
    expect(() => renameDxfLayout(d, 'Model', 'New')).toThrow()
    expect(() => renameDxfLayout(d, 'First', 'Second')).toThrow()
    expect(() => appendDxfEntity(d, frame, { layout: 'Missing' })).toThrow()
    const e = entry(d, 'First')
    expect(() => setDxfLayout(d, e.record, { ...e.layout, viewportHandle: entry(d, 'Second').layout.viewportHandle })).toThrow()
    expect(writeDxf(d)).toEqual(before)
    const last = e.record.groups.filter(g => g.code === 330).pop()!
    last.value = 'FFFF'
    expect(dxfLayout(e.record).blockHandle).toBe('FFFF')
    expect(entry(d, 'First').issues).toContain('unresolved block reference')
    expect(() => setDxfActiveLayout(d, 'First')).toThrow()
  })
})
