import { describe, it, expect } from 'vitest'
import {
  createDxf, writeDxf, readDxf, appendDxfEntity, dxfRecords, dxfValue, dxfTables,
  dxfViewport, dxfViewports, dxfViewportFields, dxfViewportLinks, dxfViewportScale,
  dxfViewportTransform, dxfTransformPoint, dxfUcs, dxfNamedView, dxfViewportTable, dxfViewTableFields,
  type DxfViewport, type DxfMView, type DxfViewportTable, type DxfNamedView, type DxfUcs,
} from '../../src/index.js'

const frame: DxfViewport = {
  type: 'VIEWPORT', center: [50, 40, 0], width: 40, height: 20, status: 2, id: 2,
  viewHeight: 10, viewCenter: [1, 2], target: [20, 30, 4], direction: [0, 0, 1], twist: 90
}
const pane: DxfViewportTable = {
  type: 'VPORT', name: '*ACTIVE', viewHeight: 10, aspect: 1, lowerLeft: [0, 0], upperRight: [0.5, 1],
  snapSpacing: [2, 2], gridSpacing: [4, 4], mode: 0, grid: 1, snap: 0, isoPair: 0
}
const named: DxfNamedView = {
  type: 'VIEW', name: 'Plan', viewCenter: [1, 2], viewHeight: 3, viewWidth: 4,
  axes: { origin: [0, 0, 0], xAxis: [1, 0, 0], yAxis: [0, 1, 0] }, visualStyle: 'F1', liveSection: 'E1'
}
const axes: DxfUcs = {
  type: 'UCS', name: 'Ref', origin: [1, 2, 3], xAxis: [1, 0, 0], yAxis: [0, 1, 0],
  origins: [{ type: 2, origin: [0, 0, 9] }, { type: 5, origin: [1, 2, 3] }]
}
const descriptor: DxfMView = {
  target: [20, 30, 4], direction: [0, 0, 1], twistRadians: Math.PI / 2, viewHeight: 10, viewCenter: [1, 2],
  lens: 50, frontClip: 0, backClip: -2, mode: 0, circleZoom: 1000, fastZoom: 1, ucsIcon: 3, snap: 0, grid: 1, snapStyle: 1,
  isoPair: 2, snapRadians: 0.25, snapBase: [1, 2], snapSpacing: [3, 4], gridSpacing: [5, 6], hidePlot: 1, frozenLayerNames: ['Hidden', 'X|L']
}
const legacy: DxfViewport = { type: 'VIEWPORT', id: 2, status: 2, center: frame.center, width: 40, height: 20, legacy: descriptor }

describe('DXF views', () => {
  for (const format of ['ascii', 'binary'] as const) {
    it('preserves tiled views and paired UCS origins in ' + format, () => {
      const d = createDxf({
        viewTables: [pane, {
          ...pane, lowerLeft: [0.5, 0], upperRight: [1, 1], heightCode: 45,
          hardFrozenLayers: [7], xdata: [{ application: 'ViewApp', groups: [{ code: 1070, value: 5 }] }]
        }, named, axes]
      })
      const copy = readDxf(writeDxf(d, { format }))
      const tables = dxfTables(copy)
      const panes = tables.find(t => t.name === 'VPORT')!.records.map(dxfViewportTable)
      expect(panes.map(p => p.name)).toEqual(['*ACTIVE', '*ACTIVE'])
      expect(panes.map(p => p.heightCode)).toEqual([40, 45])
      expect(panes[1]!.hardFrozenLayers).toEqual([7])
      expect(panes[1]!.xdata![0]!.application).toBe('ViewApp')
      expect(tables.find(t => t.name === 'APPID')!.records.some(r => dxfValue(r, 2) === 'ViewApp')).toBe(true)
      expect(dxfUcs(tables.find(t => t.name === 'UCS')!.records[0]!).origins).toEqual(axes.origins)
      expect(dxfNamedView(tables.find(t => t.name === 'VIEW')!.records[0]!)).toMatchObject({ ...named, hasUcs: 1 })
    })
    it('preserves optional viewport properties and resolves paper ownership in ' + format, () => {
      const d = createDxf({ layers: [{ name: 'Hidden' }], paperSpace: [{ type: 'CIRCLE', center: [1, 2], radius: 1 }] })
      const layer = String(dxfValue(dxfRecords(d, 'TABLES').find(r => r.type === 'LAYER' && dxfValue(r, 2) === 'Hidden')!, 5))
      const clip = String(dxfValue(dxfRecords(d)[0]!, 5))
      const id = appendDxfEntity(d, {
        ...frame, flags: 65536, clipHandle: clip, frozenLayers: [layer],
        lighting: { ambientName: 'Grey', ambientIndex: 8, ambientColor: 0x333333, defaultLighting: false, brightness: 0.4, sun: '45' },
        overrides: [{ code: 335, value: 'A' }, { code: 335, value: 'B' }, { code: 91, value: 2 }]
      })
      const copy = readDxf(writeDxf(d, { format }))
      const placement = dxfViewports(copy)[0]!
      expect(placement).toMatchObject({ block: '*Paper_Space', layout: 'Layout1', paperSpace: true })
      expect(dxfValue(placement.record, 5)).toBe(id)
      expect(placement.viewport.overrides).toHaveLength(3)
      expect(placement.viewport.lighting?.defaultLighting).toBe(false)
      const links = dxfViewportLinks(copy, placement.viewport)
      expect(links.missing).toEqual([])
      expect(links.clip?.type).toBe('CIRCLE')
      expect(dxfValue(links.frozenLayers[0]!, 2)).toBe('Hidden')
      expect(dxfViewportLinks(copy, { ...frame, frozenLayers: ['FFD'], clipHandle: 'FFE' }).missing).toEqual(['FFD', 'FFE'])
    })
    for (const version of ['AC1009', 'AC1012', 'AC1014'] as const) it('decodes MVIEW in ' + version + ' ' + format, () => {
      const d = createDxf({ version, paperSpace: [legacy] })
      const copy = readDxf(writeDxf(d, { format }))
      const r = dxfRecords(copy)[0]!
      expect(dxfViewport(r).legacy).toEqual(descriptor)
      expect(dxfViewportTransform(dxfViewport(r))).toEqual(dxfViewportTransform(frame))
      r.groups.find(g => g.code === 1070)!.value = 17
      expect(() => dxfViewport(r)).toThrow(/version/)
    })
  }
  it('maps view twist, offset, scale and signed model depth', () => {
    expect(dxfViewportScale(frame)).toBe(2)
    const m = dxfViewportTransform(frame)
    expect(dxfTransformPoint(m, [20, 30, 4])).toEqual([48, 36, 0])
    const p = dxfTransformPoint(m, [21, 32, 7])
    expect(p[0]).toBeCloseTo(44)
    expect(p[1]).toBeCloseTo(38)
    expect(p[2]).toBe(3)
    const q = dxfTransformPoint(dxfViewportTransform({ ...frame, direction: [0, 1, 0], twist: 0 }), [21, 32, 7])
    expect(q).toEqual([46, 42, 2])
  })
  it('rejects unknown scale, perspective projection and invalid storage', () => {
    expect(() => dxfViewportScale({ ...frame, viewHeight: undefined })).toThrow()
    expect(() => dxfViewportTransform({ ...frame, flags: 1 })).toThrow(/Perspective/)
    expect(() => dxfViewportFields({ ...frame, legacy: descriptor })).toThrow(/Mixed/)
    expect(() => createDxf({ version: 'AC1009', paperSpace: [frame] })).toThrow()
    expect(() => createDxf({ entities: [frame] })).toThrow()
    expect(() => createDxf({ viewTables: [named, named] })).toThrow()
    expect(() => dxfViewTableFields({ ...named, hasUcs: 0 })).toThrow()
  })
  it('separates missing and duplicated status and rejects broken UCS pairs', () => {
    const d = createDxf({ paperSpace: [{ ...legacy, earlyStatus: 1 }], viewTables: [axes] })
    const r = dxfRecords(d)[0]!
    expect(dxfViewport(r)).toMatchObject({ earlyStatus: 1, status: 2 })
    r.groups = r.groups.filter(g => g.code !== 68)
    expect(() => dxfViewport(r)).toThrow()
    const u = dxfRecords(d, 'TABLES').find(v => v.type === 'UCS')!
    u.groups.pop()
    expect(() => dxfUcs(u)).toThrow()
  })
})
