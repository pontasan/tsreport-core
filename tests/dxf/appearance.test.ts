import { describe, expect, it } from 'vitest'
import {
  appendDxfMaterial, appendDxfVisualStyle, appendDxfEntity, createDxf, dxfAppearanceDefinitions, dxfAppearanceLinks,
  dxfApplyVisualStyle, dxfClasses, dxfHandles, dxfMapCoordinates, dxfMaterial, dxfMaterialFields, dxfProxyClass,
  dxfRecords, dxfValue, dxfVisualStyle, dxfVisualStyleFields, readDxf, setDxfAppearanceReference, setDxfMaterial, setDxfVisualStyle, writeDxf,
  type DxfDocument, type DxfGroup, type DxfRecord, type DxfMaterial, type DxfVisualStyle, type DxfVisualTraits
} from '../../src/index.js'
function get(d: DxfDocument, id: string) { return dxfHandles(d).get(id)! }
function row(type: string, groups: DxfGroup[]): DxfRecord { return { type, start: 0, end: groups.length, groups } }
const basic: DxfVisualTraits = {
  lightingModel: 0,
  lightingQuality: 1,
  faceColorMode: 2,
  faceFlags: 3,
  faceOpacity: 4.25,
  specularLevel: 5.25,
  monochrome: { index: 6, rgb: 106, name: 'Color 6' },
  edgeModel: 7,
  edges: 8,
  intersectionColor: { index: 9, rgb: 109, name: 'Color 9' },
  obscuredColor: { index: 10, rgb: 110, name: 'Color 10' },
  obscuredPattern: 11,
  intersectionPattern: 12,
  creaseAngle: 13.25,
  edgeFlags: 14,
  edgeColor: { index: 15, rgb: 115, name: 'Color 15' },
  edgeOpacity: 16.25,
  edgeWidth: 17,
  overhang: 18,
  jitter: 19,
  silhouetteColor: { index: 20, rgb: 120, name: 'Color 20' },
  silhouetteWidth: 21,
  haloGap: 22,
  isolines: 23,
  preciseHiddenLines: false,
  displayFlags: 25,
  brightness: 26.25,
  shadowType: 27
}
const all: DxfVisualTraits = {
  ...basic,
  useDrawOrder: false,
  viewportTransparency: true,
  lightingEnabled: false,
  posterize: true,
  monochromeEffect: false,
  blur: true,
  pencil: false,
  bloom: true,
  pastel: false,
  blurAmount: 37,
  pencilAngle: 38.25,
  pencilScale: 39.25,
  pencilPattern: 40,
  pencilColor: { index: 41, rgb: 141, name: 'Color 41' },
  bloomThreshold: 42,
  bloomRadius: 43,
  tintColor: { index: 44, rgb: 144, name: 'Color 44' },
  adjustFaces: true,
  postContrast: 46,
  postBrightness: 47,
  postPower: 48,
  tint: true,
  bloomIntensity: 50,
  color: { index: 51, rgb: 151, name: 'Color 51' },
  transparency: 52.25,
  edgeWiggle: 53,
  edgeTexturePath: 'stroke.tif',
  depthOfField: true,
  focusDistance: 56.25,
  focusWidth: 57.25
}
const classic: DxfVisualStyle = { description: 'A', styleType: 4, format: 'classic', traits: { brightness: 2, faceOpacity: 0.4, monochrome: { index: 7 } }, edgeApplication: 0, group45: 3 }
const tagged: DxfVisualStyle = { description: 'B', styleType: 5, format: 'tagged', traits: basic, operations: { edges: 2 }, baseColor: { index: 8 } }
const modern: DxfVisualStyle = { description: 'C', styleType: 6, format: 'indexed', traits: all, operations: { displayFlags: 3, edgeFlags: 2, faceOpacity: 0 } }
function map(i: number) {
  return { file: 'path/' + i, projection: 2, tiling: 3, autoTransform: 1, blend: 0.5, source: 1, transform: Array.from({ length: 16 }, (_, j) => i * 100 + j) }
}
const full: DxfMaterial = {
  name: 'Paper', description: 'Warm gray', ambient: { method: 0, value: -200, factor: 1 }, diffuse: { method: 1, value: 7, factor: 0.5 },
  diffuseMap: map(1), gloss: 0.22, specular: { method: 0, value: 5, factor: 0.77 }, specularMap: map(2), reflectionMap: map(3),
  opacity: 0.7, opacityMap: map(4), bumpMap: map(5), refractionIndex: 1.25, refractionMap: map(6),
  colorBleedScale: 0.25, indirectDumpScale: 0.5, reflectanceScale: 0.2, transmittanceScale: 0.4, twoSided: false,
  luminance: 3, luminanceMode: 2, normalMethod: 0, normalStrength: 1, normalMap: map(7), anonymous: true, globalIllumination: 2,
  finalGather: 3, parameters: [{ name: 'On', kind: 'boolean', value: false }, { name: 'Count', kind: 'integer', value: 4 },
  { name: 'Amount', kind: 'real', value: 2.5 }, { name: 'Label', kind: 'text', value: 'Detail' },
  { name: 'Shade', kind: 'color', value: { index: 2, rgb: 0x1188ff, name: 'Ink' } }], tableEnd: true, procedureColor: { index: 7 },
  mapUTile: 4, translucence: 0.05, selfIllumination: 17, reflectivity: 0.8, illuminationModel: 6, channelFlags: 127,
  xdata: [{ application: 'SURFACE_DATA', groups: [{ code: 1070, value: 12 }] }]
}
describe('Drawing appearances', () => {
  for (const format of ['ascii', 'binary'] as const) {
    it('round trips seven independent maps and repeated channels in ' + format, () => {
      const doc = createDxf()
      const id = appendDxfMaterial(doc, full)
      const d = readDxf(writeDxf(doc, { format }))
      const r = get(d, id)
      expect(dxfMaterial(r)).toMatchObject(full)
      expect(r.groups.filter(g => g.code === 43).map(g => g.value)).toEqual([...map(1).transform, ...map(7).transform])
      expect(r.groups.filter(g => g.code === 270).map(g => g.value)).toEqual([2, 2, 4])
      expect(r.groups.filter(g => g.code === 73).map(g => g.value)).toEqual([2, 2])
      expect(r.groups.filter(g => g.code === 90).map(g => g.value)).toEqual([-200, 17])
      expect(dxfRecords(d, 'TABLES').some(t => t.type === 'APPID' && dxfValue(t, 2) === 'SURFACE_DATA')).toBe(true)
      setDxfMaterial(d, r, { name: 'Wool', description: 'Texture' })
      expect(dxfMaterial(get(d, id)).xdata).toEqual(full.xdata)
      expect([...dxfAppearanceDefinitions(d).materials.keys()]).toEqual(['Wool'])
    })
    for (const [version, v] of [['AC1015', classic], ['AC1018', classic], ['AC1021', classic], ['AC1024', tagged], ['AC1027', modern], ['AC1032', modern]] as const) {
      it('preserves visual traits and separate dictionary keys in ' + version + ' ' + format, () => {
        const d = createDxf({ version })
        const h = appendDxfVisualStyle(d, 'Custom', v)
        const copy = readDxf(writeDxf(d, { format }))
        const record = get(copy, h)
        expect(dxfVisualStyle(record)).toMatchObject(v)
        const values = record.groups.filter(g => g.code === 176)
        expect(values).toHaveLength(v.format === 'indexed' ? 58 : v.format === 'tagged' ? 28 : 0)
        if (v.format === 'indexed') {
          expect(dxfValue(record, 70, 1)).toBe(58)
          expect(values[4]!.value).toBe(0)
          expect(values[14]!.value).toBe(2)
          expect(values[25]!.value).toBe(3)
          expect(dxfValue(record, 1)).toBe('stroke.tif')
        }
        setDxfVisualStyle(copy, record, { ...v, description: 'Changed' })
        const styles = dxfAppearanceDefinitions(copy).visualStyles
        expect(dxfVisualStyle(styles.get('Custom')!).description).toBe('Changed')
        expect(styles.has('Changed')).toBe(false)
      })
    }
  }
  it('composes inherited values and bit masks', () => {
    const result = dxfApplyVisualStyle({ faceOpacity: 0.95, edgeFlags: 31, displayFlags: 4 }, modern)
    expect(result.faceOpacity).toBe(0.95)
    expect(result.edgeFlags).toBe(17)
    expect(result.displayFlags).toBe(29)
    expect(result.edgeTexturePath).toBe('stroke.tif')
    expect(() => dxfApplyVisualStyle({}, modern)).toThrow(/base flags/)
    expect(() => dxfVisualStyleFields({ ...modern, operations: { edgeWidth: 2 } })).toThrow()
  })
  it('reads a sparse tagged material with legacy specular method 73', () => {
    const fields = dxfMaterialFields({ name: 'Stone', diffuseMap: { projection: 1 }, gloss: 0.5, specular: { method: 0, factor: 1 }, specularMethodCode: 73, refractionIndex: 1, normalMap: { projection: 3 } })
    expect(fields.map(g => g.code)).toEqual([100, 1, 73, 44, 73, 45, 145, 73])
    const m = dxfMaterial(row('MATERIAL', fields))
    expect(m.specular?.method).toBe(0)
    expect(m.normalMap?.projection).toBe(3)
    expect(m.diffuseMap?.projection).toBe(1)
  })
  it('keeps common and view-specific style pointers separate', () => {
    const doc = createDxf()
    const a = appendDxfVisualStyle(doc, 'Face', modern), b = appendDxfVisualStyle(doc, 'Edges', modern)
    const mat = appendDxfMaterial(doc, { name: 'Paint' })
    const h = appendDxfEntity(doc, { type: 'VIEWPORT', entityVisualStyle: a, material: mat, center: [0, 0], width: 20, height: 10, id: 2, status: 2, lighting: { visualStyle: b } })
    const links = () => dxfAppearanceLinks(doc).filter(l => dxfValue(l.source, 5) === h).map(l => [l.scope, l.handle, l.status])
    expect(links()).toEqual([['entity', mat, 'ok'], ['entity', a, 'ok'], ['view', b, 'ok']])
    setDxfAppearanceReference(doc, get(doc, h), 'VISUALSTYLE', null, 'entity')
    expect(links()).toEqual([['entity', mat, 'ok'], ['view', b, 'ok']])
    setDxfAppearanceReference(doc, get(doc, h), 'VISUALSTYLE', a, 'view')
    expect(links()[1]).toEqual(['view', a, 'ok'])
    setDxfAppearanceReference(doc, get(doc, h), 'MATERIAL', null)
    expect(links()).toEqual([['view', a, 'ok']])
  })
  it('renames without changing material handles and rejects conflicts atomically', () => {
    const d = createDxf()
    const a = appendDxfMaterial(d, { name: 'One' }), b = appendDxfMaterial(d, { name: 'Two' })
    const layer = dxfRecords(d, 'TABLES').find(r => r.type === 'LAYER')!
    setDxfAppearanceReference(d, layer, 'MATERIAL', a)
    setDxfMaterial(d, get(d, a), { name: 'First' })
    expect(dxfAppearanceLinks(d).find(l => l.handle === a)!.status).toBe('ok')
    const before = writeDxf(d)
    expect(() => setDxfMaterial(d, get(d, b), { name: 'FIRST' })).toThrow(/Duplicate/)
    expect(() => appendDxfMaterial(d, { name: 'first' })).toThrow(/Duplicate/)
    expect(() => setDxfAppearanceReference(d, get(d, a), 'MATERIAL', b)).toThrow(/owner/)
    expect(() => appendDxfVisualStyle(d, 'Legacy', classic)).toThrow(/indexed/)
    expect(writeDxf(d)).toEqual(before)
  })
  it('does not silently reinterpret overlapping or incomplete fields', () => {
    expect(() => dxfMaterialFields({ name: 'A', normalMap: { file: 'alone' } })).toThrow(/Ambiguous/)
    expect(() => dxfMaterialFields({ name: 'A', ambient: { factor: 1.5 } })).toThrow(/factor/)
    expect(() => dxfMaterialFields({ name: 'A', bumpMap: { transform: [1] } })).toThrow(/16/)
    const g = dxfMaterialFields({ name: 'A', diffuseMap: map(1) })
    expect(() => dxfMaterial(row('MATERIAL', g.slice(0, -1)))).toThrow()
    expect(() => dxfVisualStyleFields({ ...modern, traits: basic })).toThrow(/Missing/)
    expect(() => dxfVisualStyleFields({ ...classic, traits: all })).toThrow(/Indexed/)
    const v = dxfVisualStyleFields(modern)
    v[5]!.value = 57
    expect(() => dxfVisualStyle(row('VISUALSTYLE', v))).toThrow(/count/)
  })
  it('maps coordinates in row order with perspective division', () => {
    expect(dxfMapCoordinates({ transform: [2, 0, 0, 1, 0, 3, 0, 2, 0, 0, 4, 3, 0, 0, 1, 1] }, [2, 4, 1])).toEqual([2.5, 7, 3.5])
    expect(() => dxfMapCoordinates({ transform: Array(16).fill(0) }, [1, 2, 3])).toThrow()
  })
  it('resolves proxy classes by position and rejects the wrong class kind', () => {
    const d = createDxf()
    appendDxfMaterial(d, { name: 'A' })
    const classes = dxfClasses(d)
    const id = classes.findIndex(c => c.name === 'MATERIAL') + 500
    const r = row('ACAD_PROXY_OBJECT', [{ code: 100, value: 'AcDbZombieObject' }, { code: 90, value: 499 }, { code: 91, value: id }])
    expect(dxfProxyClass(r, classes).name).toBe('MATERIAL')
    expect(() => dxfProxyClass(r, [])).toThrow()
    expect(() => dxfProxyClass(r, classes.map(c => ({ ...c, isEntity: true })))).toThrow()
  })
})
