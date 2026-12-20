import { check, dxfValueType, type DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import { Fields, tag } from './fields.js'
import { dxfXData, type DxfExtendedData } from './sections.js'
import { writeApplications } from './symbols.js'
import { put } from './annotation-fields.js'
import { appearanceColor, colorFields, type DxfAppearanceColor } from './visualstyle.js'

export interface DxfMaterialMap {
  blend?: number
  source?: number
  file?: string
  projection?: number
  tiling?: number
  autoTransform?: number
  /** Four rows of four numbers, in row-major order. */
  transform?: readonly number[]
}

export interface DxfMaterialColor {
  method?: number
  factor?: number
  /** Packed 32-bit color. Signed input retains its sign. */
  value?: number
}

export type DxfMaterialParameter = { name: string } & (
  | { kind: 'boolean'; value: boolean }
  | { kind: 'integer' | 'real'; value: number }
  | { kind: 'text'; value: string }
  | { kind: 'color'; value: DxfAppearanceColor }
)

export interface DxfMaterial {
  name: string
  description?: string
  ambient?: DxfMaterialColor
  diffuse?: DxfMaterialColor
  diffuseMap?: DxfMaterialMap
  gloss?: number
  specular?: DxfMaterialColor
  specularMethodCode?: 73 | 76
  specularMap?: DxfMaterialMap
  reflectionMap?: DxfMaterialMap
  opacity?: number
  opacityMap?: DxfMaterialMap
  bumpMap?: DxfMaterialMap
  refractionIndex?: number
  refractionMap?: DxfMaterialMap
  colorBleedScale?: number
  indirectDumpScale?: number
  reflectanceScale?: number
  transmittanceScale?: number
  twoSided?: boolean
  luminance?: number
  luminanceMode?: number
  normalMethod?: number
  normalStrength?: number
  normalMap?: DxfMaterialMap
  anonymous?: boolean
  globalIllumination?: number
  finalGather?: number
  parameters?: readonly DxfMaterialParameter[]
  tableEnd?: boolean
  procedureColor?: DxfAppearanceColor
  mapUTile?: number
  translucence?: number
  selfIllumination?: number
  reflectivity?: number
  illuminationModel?: number
  channelFlags?: number
  xdata?: readonly DxfExtendedData[]
}

type Codes = readonly [number, number, number, number, number, number, number]
const diffuse: Codes = [42, 72, 3, 73, 74, 75, 43]
const specular: Codes = [46, 77, 4, 78, 79, 170, 47]
const reflection: Codes = [48, 171, 6, 172, 173, 174, 49]
const opacity: Codes = [141, 175, 7, 176, 177, 178, 142]
const bump: Codes = [143, 179, 8, 270, 271, 272, 144]
const refraction: Codes = [146, 273, 9, 274, 275, 276, 147]

function num(f: Fields, c: number) { return f.is(c) ? f.number(c) : undefined }
function text(f: Fields, c: number) { return f.is(c) ? f.text(c) : undefined }
function flag(f: Fields, c: number) {
  if (!f.is(c)) return
  const v = f.take(c)
  if (typeof v !== 'boolean') throw new SyntaxError('Invalid DXF material flag')
  return v
}
function factor(n: number) {
  if (!(n >= 0 && n <= 1)) throw new RangeError('Invalid DXF material color factor')
  return n
}
function readColor(f: Fields, m: number, c: number, v: number): DxfMaterialColor | undefined {
  const method = num(f, m), scale = num(f, c), value = num(f, v)
  if (method === undefined && scale === undefined && value === undefined) return
  return { method, factor: scale === undefined ? undefined : factor(scale), value }
}
function writeColor(g: DxfGroup[], v: DxfMaterialColor | undefined, m: number, c: number, p: number) {
  if (!v) return
  put(g, m, v.method)
  if (v.factor !== undefined) put(g, c, factor(v.factor))
  put(g, p, v.value)
}
function readMap(f: Fields, c: Codes): DxfMaterialMap | undefined {
  if (!c.some(code => f.is(code))) return
  const result: DxfMaterialMap = { blend: num(f, c[0]), source: num(f, c[1]), file: text(f, c[2]), projection: num(f, c[3]), tiling: num(f, c[4]), autoTransform: num(f, c[5]) }
  if (f.is(c[6])) {
    const matrix = []
    for (let i = 0; i < 16; i++)matrix.push(f.number(c[6]))
    result.transform = matrix
  }
  return result
}
function writeMap(g: DxfGroup[], v: DxfMaterialMap | undefined, c: Codes) {
  if (!v) return
  put(g, c[0], v.blend)
  put(g, c[1], v.source)
  put(g, c[2], v.file)
  put(g, c[3], v.projection)
  put(g, c[4], v.tiling)
  put(g, c[5], v.autoTransform)
  if (v.transform) {
    if (v.transform.length !== 16) throw new RangeError('DXF material matrix requires 16 entries')
    for (const n of v.transform) g.push(tag(c[6], n))
  }
}

function readParameters(f: Fields) {
  if (!f.is(300)) return
  const values: DxfMaterialParameter[] = []
  while (f.is(300)) {
    const name = f.text(300)
    if (f.is(291)) values.push({ name, kind: 'boolean', value: flag(f, 291)! })
    else if (f.is(271)) values.push({ name, kind: 'integer', value: f.number(271) })
    else if (f.is(469)) values.push({ name, kind: 'real', value: f.number(469) })
    else if (f.is(301)) values.push({ name, kind: 'text', value: f.text(301) })
    else if (f.is(62)) values.push({ name, kind: 'color', value: appearanceColor(f, 62) })
    else throw new SyntaxError('Missing DXF material procedure value')
  }
  return values
}

export function dxfMaterial(r: DxfRecord): DxfMaterial {
  if (r.type !== 'MATERIAL') throw new RangeError('Expected DXF MATERIAL')
  const f = new Fields(r, 'AcDbMaterial')
  const name = f.text(1), description = text(f, 2), ambient = readColor(f, 70, 40, 90)
  const base = readColor(f, 71, 41, 91), diffuseMap = readMap(f, diffuse)
  const gloss = num(f, 44)
  // Some older writers emit 73 between gloss and the specular color factor.
  const specularMethodCode = f.is(73) && (gloss !== undefined || f.is(45, 1)) ? 73 : f.is(76) ? 76 : undefined
  const shine = readColor(f, specularMethodCode ?? 76, 45, 92)
  const v: DxfMaterial = {
    name, description, ambient, diffuse: base, diffuseMap, gloss, specular: shine, specularMethodCode,
    specularMap: readMap(f, specular), reflectionMap: readMap(f, reflection), opacity: num(f, 140), opacityMap: readMap(f, opacity),
    bumpMap: readMap(f, bump), refractionIndex: num(f, 145), refractionMap: readMap(f, refraction),
    colorBleedScale: num(f, 460), indirectDumpScale: num(f, 461), reflectanceScale: num(f, 462), transmittanceScale: num(f, 463),
    twoSided: flag(f, 290), luminance: num(f, 464), luminanceMode: num(f, 270), normalMethod: num(f, 271), normalStrength: num(f, 465),
    normalMap: readMap(f, diffuse), anonymous: flag(f, 293), globalIllumination: num(f, 272), finalGather: num(f, 273),
    parameters: readParameters(f), tableEnd: flag(f, 292), procedureColor: f.is(62) ? appearanceColor(f, 62) : undefined,
    mapUTile: num(f, 270), translucence: num(f, 148), selfIllumination: num(f, 90), reflectivity: num(f, 468),
    illuminationModel: num(f, 93), channelFlags: num(f, 94), xdata: dxfXData(r)
  }
  f.end()
  return v
}

// Sparse materials can omit every tag separating two uses of the same code.
// Reject an encoding that would bind an explicitly supplied field to another channel.
function verifyChannels(g: DxfGroup[], v: DxfMaterial) {
  const read = dxfMaterial({ type: 'MATERIAL', start: 0, end: g.length, groups: g })
  for (const key of ['luminanceMode', 'normalMethod', 'globalIllumination', 'finalGather', 'mapUTile', 'selfIllumination'] as const) {
    if (v[key] !== read[key]) throw new RangeError('Ambiguous DXF material field ' + key)
  }
  if (v.specular?.method !== read.specular?.method) throw new RangeError('Ambiguous DXF specular method')
  if (v.normalMap) {
    const m = v.normalMap, n = read.normalMap
    for (const key of ['blend', 'source', 'file', 'projection', 'tiling', 'autoTransform', 'transform'] as const) {
      if ((m[key] !== undefined) !== (n?.[key] !== undefined)) throw new RangeError('Ambiguous DXF normal map')
    }
  }
}

export function dxfMaterialFields(v: DxfMaterial): DxfGroup[] {
  const g = [tag(100, 'AcDbMaterial'), tag(1, v.name)]
  put(g, 2, v.description)
  writeColor(g, v.ambient, 70, 40, 90)
  writeColor(g, v.diffuse, 71, 41, 91)
  writeMap(g, v.diffuseMap, diffuse)
  put(g, 44, v.gloss)
  writeColor(g, v.specular, v.specularMethodCode ?? 76, 45, 92)
  writeMap(g, v.specularMap, specular)
  writeMap(g, v.reflectionMap, reflection)
  put(g, 140, v.opacity)
  writeMap(g, v.opacityMap, opacity)
  writeMap(g, v.bumpMap, bump)
  put(g, 145, v.refractionIndex)
  writeMap(g, v.refractionMap, refraction)
  put(g, 460, v.colorBleedScale)
  put(g, 461, v.indirectDumpScale)
  put(g, 462, v.reflectanceScale)
  put(g, 463, v.transmittanceScale)
  put(g, 290, v.twoSided)
  put(g, 464, v.luminance)
  put(g, 270, v.luminanceMode)
  put(g, 271, v.normalMethod)
  put(g, 465, v.normalStrength)
  writeMap(g, v.normalMap, diffuse)
  put(g, 293, v.anonymous)
  put(g, 272, v.globalIllumination)
  put(g, 273, v.finalGather)
  for (const p of v.parameters ?? []) {
    g.push(tag(300, p.name))
    switch (p.kind) {
      case 'color': colorFields(g, 62, p.value); break
      case 'boolean': g.push(tag(291, p.value)); break
      case 'integer': g.push(tag(271, p.value)); break
      case 'real': g.push(tag(469, p.value)); break
      case 'text': g.push(tag(301, p.value)); break
      default: throw new RangeError('Invalid DXF material parameter')
    }
  }
  put(g, 292, v.tableEnd)
  if (v.procedureColor) colorFields(g, 62, v.procedureColor)
  put(g, 270, v.mapUTile)
  put(g, 148, v.translucence)
  put(g, 90, v.selfIllumination)
  put(g, 468, v.reflectivity)
  put(g, 93, v.illuminationModel)
  put(g, 94, v.channelFlags)
  for (const field of g) check(field, dxfValueType(field.code)!, 'material')
  if (v.normalMap || v.specularMethodCode === 73 || v.luminanceMode !== undefined || v.normalMethod !== undefined ||
    v.globalIllumination !== undefined || v.finalGather !== undefined || v.mapUTile !== undefined || v.selfIllumination !== undefined) verifyChannels(g, v)
  writeApplications(g, v.xdata)
  return g
}

/** Resolve row-major mapping coordinates, including perspective division. */
export function dxfMapCoordinates(map: DxfMaterialMap, point: readonly [number, number, number]): [number, number, number] {
  const m = map.transform
  if (!m) return [...point]
  if (m.length !== 16) throw new RangeError('DXF material matrix requires 16 entries')
  const [x, y, z] = point
  const w = m[12]! * x + m[13]! * y + m[14]! * z + m[15]!
  if (!Number.isFinite(w) || w === 0) throw new RangeError('Undefined DXF mapping coordinates')
  const result: [number, number, number] = [0, 0, 0]
  for (let i = 0; i < 3; i++) {
    const k = i * 4
    result[i] = (m[k]! * x + m[k + 1]! * y + m[k + 2]! * z + m[k + 3]!) / w
    if (!Number.isFinite(result[i])) throw new RangeError('Invalid DXF mapping coordinate')
  }
  return result
}
