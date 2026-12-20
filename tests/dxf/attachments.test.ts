import { describe, expect, it } from 'vitest'
import {
  appendDxfDefinition, appendDxfEntity, createDxf, readDxf, writeDxf, dxfAttachments, dxfHandles,
  dxfClasses, dxfDictionary, dxfRecords, dxfSections, dxfValue, dxfHeader, dxfRaster, dxfRasterFields,
  dxfRasterPoint, dxfUnderlay, dxfUnderlayFields, dxfUnderlayTransform, dxfTransformPoint,
  dxfExternalDefinition, dxfImageReactor, dxfWipeoutVariables, dxfRasterVariables,
  type DxfDocument, type DxfNamedDefinition, type DxfRaster, type DxfUnderlay,
} from '../../src/index.js'

const image: DxfNamedDefinition = {
  key: 'Tile', definition: {
    type: 'IMAGEDEF', file: './画像.png', size: [12, 6],
    pixelSize: [0.025, 0.025], loaded: true, units: 2
  }
}
const background: DxfNamedDefinition = { key: ['Sheet', 'Tile'], definition: { type: 'PDFDEFINITION', file: './plan.pdf', name: '3' } }
const raster: DxfRaster = { type: 'IMAGE', definitionKey: 'tile', position: [5, 7, 3], size: [12, 6], u: [0, 2, 0], v: [-2, 0, 1] }
const underlay: DxfUnderlay = {
  type: 'PDFUNDERLAY', definitionKey: ['sheet', 'TILE'], position: [1, 2],
  scale: [2, 3, 4], rotation: 90, flags: 31, contrast: 20, fade: 80, boundary: [[0, 0], [2, 5]]
}
const mask: DxfRaster = {
  type: 'WIPEOUT', position: [1, 1], u: [10, 0], v: [0, 5], size: [1, 1],
  boundary: [[-0.5, -0.5], [0.5, -0.5], [0, 0.5]], clipInside: true
}
function body(doc: DxfDocument, type: string) {
  return dxfRecords(doc, 'OBJECTS').find(r => r.type === type)!
}

describe('DXF attachments', () => {
  for (const format of ['ascii', 'binary'] as const) {
    it('remaps definition and reactor handles on creation and append in ' + format, () => {
      const doc = createDxf({
        definitions: [image, background], blocks: [{ name: 'Part', entities: [raster] }],
        entities: [{ ...raster, definitionHandle: 'FFFF', reactorHandle: 'EEEE' }, mask], paperSpace: [underlay],
        rasterVariables: { frame: false, highQuality: true, units: 3 }, wipeoutVariables: { frame: true }
      })
      const copy = readDxf(writeDxf(doc, { format }))
      const first = appendDxfEntity(copy, raster)
      appendDxfEntity(copy, underlay)
      const d = readDxf(writeDxf(copy, { format }))
      const index = dxfAttachments(d)
      expect(index.issues).toEqual([])
      expect(index.references.map(v => v.section)).toEqual(['BLOCKS', ...Array(5).fill('ENTITIES')])
      expect(index.references.filter(v => v.reference.type === 'PDFUNDERLAY').map(v => v.reference.definitionKey))
        .toEqual([background.key, background.key])
      expect(index.definitions).toHaveLength(2)
      expect(dxfExternalDefinition(body(d, 'IMAGEDEF')).file).toBe('./画像.png')
      expect(dxfRasterVariables(body(d, 'RASTERVARIABLES')).highQuality).toBe(true)
      expect(dxfWipeoutVariables(body(d, 'WIPEOUTVARIABLES')).frame).toBe(true)
      const handles = dxfHandles(d)
      const r = dxfRaster(handles.get(first)!)
      expect(dxfImageReactor(handles.get(r.reactorHandle!)!).imageHandle).toBe(first)
      expect(r.boundary).toEqual([[-0.5, -0.5], [11.5, 5.5]])
      expect(r.definitionHandle).toEqual(dxfValue(body(d, 'IMAGEDEF'), 5))
      expect(dxfClasses(d).filter(c => c.name === 'IMAGE' || c.name === 'IMAGEDEF_REACTOR').map(c => c.instances)).toEqual([3, 3])
      expect(handles.has(String(dxfHeader(d, '$HANDSEED')[0]!.value))).toBe(false)
    })
    it('adds an object section and reuses nested dictionaries in ' + format, () => {
      const doc: DxfDocument = {
        format, groups: [{ code: 0, value: 'SECTION' }, { code: 2, value: 'HEADER' },
        { code: 9, value: '$ACADVER' }, { code: 1, value: 'AC1032' }, { code: 0, value: 'ENDSEC' },
        { code: 0, value: 'SECTION' }, { code: 2, value: 'ENTITIES' }, { code: 0, value: 'ENDSEC' }, { code: 0, value: 'EOF' }]
      }
      const id = appendDxfDefinition(doc, background)
      appendDxfDefinition(doc, { ...background, key: ['sheet', 'Plan'] })
      appendDxfDefinition(doc, image)
      appendDxfEntity(doc, underlay)
      appendDxfEntity(doc, raster)
      const copy = readDxf(writeDxf(doc, { format }))
      expect(dxfSections(copy).map(s => s.name)).toEqual(['HEADER', 'CLASSES', 'ENTITIES', 'OBJECTS'])
      expect(dxfAttachments(copy).issues).toEqual([])
      const byId = dxfHandles(copy)
      const root = dxfDictionary(body(copy, 'DICTIONARY'))
      const dict = dxfDictionary(byId.get(root.get('ACAD_PDFDEFINITIONS')!)!)
      const folder = dxfDictionary(byId.get(dict.get('Sheet')!)!)
      expect(folder.size).toBe(2)
      expect(folder.get('Tile')).toBe(id)
      expect(dxfUnderlay(dxfRecords(copy)[0]!).definitionHandle).toBe(id)
    })
    it('supports both wipeout subclass spellings and clip-mode positions in ' + format, () => {
      const doc = createDxf({
        entities: [{ ...mask, subclass: 'AcDbRasterImage' }],
        wipeoutVariables: { frame: false, subclass: 'AcDbRasterVariables', version: 0 }
      })
      const saved = readDxf(writeDxf(doc, { format }))
      const r = dxfRecords(saved)[0]!
      r.groups.splice(r.groups.findIndex(g => g.code === 360), 0, r.groups.pop()!)
      expect(dxfRaster(r)).toMatchObject({ type: 'WIPEOUT', clipInside: true, boundaryType: 2, subclass: 'AcDbRasterImage' })
      expect(dxfWipeoutVariables(body(saved, 'WIPEOUTVARIABLES')).version).toBe(0)
    })
  }
  it('maps pixel centers in WCS and underlay points through the OCS', () => {
    expect(dxfRasterPoint(raster, [-0.5, -0.5])).toEqual([5, 7, 3])
    expect(dxfRasterPoint(raster, [0, 0])).toEqual([4, 8, 3.5])
    expect(dxfRasterPoint(raster, [11.5, 5.5])).toEqual([-7, 31, 9])
    const q = dxfTransformPoint(dxfUnderlayTransform({ ...underlay, extrusion: [0, 0, -1] }), [1, 1, 2])
    expect(q[0]).toBeCloseTo(2)
    expect(q[1]).toBeCloseTo(4)
    expect(q[2]).toBeCloseTo(-8)
  })
  it('rejects missing definitions, collisions and invalid adjustments atomically', () => {
    const d = createDxf({ definitions: [image, background] })
    const before = writeDxf(d)
    expect(() => appendDxfDefinition(d, { ...image, key: 'tILE' })).toThrow()
    expect(() => appendDxfDefinition(d, { ...image, key: ['tile', 'a'] })).toThrow()
    expect(() => appendDxfDefinition(d, { ...background, key: 'Sheet' })).toThrow()
    expect(() => appendDxfEntity(d, { ...raster, definitionKey: 'unknown' })).toThrow()
    expect(() => appendDxfEntity(d, { ...raster, brightness: 101 })).toThrow()
    expect(() => appendDxfEntity(d, { ...underlay, fade: 81 })).toThrow()
    expect(() => appendDxfEntity(d, { ...underlay, contrast: 19 })).toThrow()
    expect(() => appendDxfEntity(d, { ...mask, definitionHandle: '7' })).toThrow()
    expect(writeDxf(d)).toEqual(before)
  })
  it('keeps null back pointers distinct from missing reactor records', () => {
    const d = createDxf({ definitions: [image], entities: [raster] })
    const reactor = body(d, 'IMAGEDEF_REACTOR')
    for (const g of reactor.groups) if (g.code === 330) g.value = '0'
    expect(dxfImageReactor(reactor).imageHandle).toBe('0')
    expect(dxfAttachments(d).issues.map(i => i.reason)).toEqual(['image reactor mismatch'])
    dxfRecords(d)[0]!.groups.find(v => v.code === 360)!.value = 'FFFF'
    expect(dxfAttachments(d).issues.map(i => i.reason)).toEqual(['missing image reactor', 'unlisted image reactor', 'orphan image reactor'])
  })
  it('reads the subclass handle separately from a common extension dictionary', () => {
    const d = createDxf({ definitions: [image], entities: [raster] })
    const r = dxfRecords(d)[0]!
    const reactor = dxfValue(r, 360)
    r.groups.splice(2, 0, { code: 102, value: '{ACAD_XDICTIONARY' }, { code: 360, value: 'ABC' }, { code: 102, value: '}' })
    expect(dxfRaster(r).reactorHandle).toBe(reactor)
    r.groups.find(g => g.code === 91)!.value = 3
    expect(() => dxfRaster(r)).toThrow()
  })
  it('rejects single corners, missing coordinate pairs and short polygons', () => {
    expect(() => dxfRasterFields({ ...mask, boundaryType: 1 })).toThrow()
    expect(() => dxfRasterFields({ ...mask, boundaryType: 2, boundary: [[0, 0], [1, 1]] })).toThrow()
    expect(() => dxfUnderlayFields({ ...underlay, definitionHandle: 'A', boundary: [[0, 1]] })).toThrow()
    const r = dxfRecords(createDxf({ entities: [mask] }))[0]!
    r.groups.splice(r.groups.findIndex(g => g.code === 24), 1)
    expect(() => dxfRaster(r)).toThrow()
  })
  it('detects dictionary loops and supports distinct files under the same leaf key', () => {
    const d = createDxf({ definitions: [background, { ...background, key: ['second', 'tile'] }] })
    const h = dxfHandles(d)
    expect(dxfAttachments(d).definitions).toHaveLength(2)
    const id = dxfDictionary(body(d, 'DICTIONARY')).get('ACAD_PDFDEFINITIONS')!
    h.get(id)!.groups.find(g => g.code === 350)!.value = id
    expect(() => dxfAttachments(d)).toThrow(/Repeated/)
  })
  it('does not allow attachment records before object sections', () => {
    expect(() => createDxf({ version: 'AC1009', entities: [mask] })).toThrow()
    expect(() => appendDxfDefinition(createDxf({ version: 'AC1009' }), image)).toThrow()
  })
})
