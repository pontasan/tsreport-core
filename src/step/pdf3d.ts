import type {
  Pdf3DDecodedScene,
  Pdf3DMatrix4,
  Pdf3DModelNode,
  Pdf3DPrimitive,
  Pdf3DSceneNode,
  Pdf3DSurfaceMaterial,
  Pdf3DVector3,
} from '../pdf/pdf-3d.js'
import {
  createStep,
  type StepCreateOptions,
  type StepCurveDef,
  type StepLengthUnit,
  type StepSchema,
  type StepShapeDef,
} from './builder.js'
import {
  extractStepModel,
  type StepColor,
  type StepMesh,
  type StepModel,
  type StepPolyline3D,
  type StepTessellationOptions,
} from './geometry.js'
import type { StepDocument, StepVec3 } from './values.js'

const U3D_FILE_HEADER = 0x00443355
const U3D_MODIFIER_CHAIN = 0xFFFFFF14
const U3D_GROUP_NODE = 0xFFFFFF21
const U3D_MODEL_NODE = 0xFFFFFF22
const U3D_LIGHT_NODE = 0xFFFFFF23
const U3D_VIEW_NODE = 0xFFFFFF24
const U3D_CLOD_MESH_DECLARATION = 0xFFFFFF31
const U3D_LINE_SET_DECLARATION = 0xFFFFFF37
const U3D_CLOD_BASE_MESH_CONTINUATION = 0xFFFFFF3B
const U3D_LINE_SET_CONTINUATION = 0xFFFFFF3F
const U3D_SHADING_MODIFIER = 0xFFFFFF45
const U3D_LIGHT_RESOURCE = 0xFFFFFF51
const U3D_LIT_TEXTURE_SHADER = 0xFFFFFF53
const U3D_MATERIAL_RESOURCE = 0xFFFFFF54

const U3D_STATIC_CONTEXT_BASE = 0x400
const U3D_MAX_CONTEXT = U3D_STATIC_CONTEXT_BASE + 0x3FFF

const U3D_CONTEXTS: Readonly<Record<string, number>> = {
  cLineCnt: 1,
  cBaseShading: 1,
  cPosDiffSign: 20,
  cPosDiffX: 21,
  cPosDiffY: 22,
  cPosDiffZ: 23,
  cNormlCnt: 40,
  cDiffNormalSign: 41,
  cNormlIdx: 45,
  cColorDup: 56,
  cColorDiff0: 60,
  cColorDiff1: 61,
  cColorDiff2: 62,
  cColorDiff3: 63,
}

export interface StepToU3dOptions {
  /** Tessellation controls used when `source` is a `StepDocument`. */
  tessellation?: StepTessellationOptions
  /** Default RGB color for unstyled solids/surfaces (default `[0.72, 0.76, 0.82]`). */
  defaultColor?: StepColor
  /** Default RGB color for unstyled 3D curves/edges (default `[0.16, 0.24, 0.34]`). */
  defaultCurveColor?: StepColor
  /** Also export topological B-Rep mesh edges as U3D line sets (default `false`). */
  includeMeshEdges?: boolean
  /** Include an isometric orthographic default `ViewNode` (`DefaultView`, default `true`). */
  includeDefaultView?: boolean
  /** Name of the default U3D view node when `includeDefaultView` is enabled (default `'DefaultView'`). */
  viewName?: string
}

export interface StepFromPdf3DOptions {
  name?: string
  schema?: StepSchema
  units?: StepLengthUnit
  /** Override coordinate scale factor; otherwise derived from `scene` `unitsInMeters` and target `units`. */
  scale?: number
  /** Geometry representation used for triangle primitives (default `'mesh'` for `AP242`, `'faceted-brep'` for `AP203`/`AP214`). */
  representation?: 'mesh' | 'faceted-brep'
  author?: string
  organization?: string
  description?: string
}

function isStepModel(source: StepDocument | StepModel): source is StepModel {
  return 'meshes' in source && Array.isArray(source.meshes) && 'bounds' in source
}

function pushU16(out: number[], value: number): void {
  out.push(value & 0xFF, (value >>> 8) & 0xFF)
}

function pushI16(out: number[], value: number): void {
  pushU16(out, value & 0xFFFF)
}

function pushU32(out: number[], value: number): void {
  out.push(value & 0xFF, (value >>> 8) & 0xFF, (value >>> 16) & 0xFF, (value >>> 24) & 0xFF)
}

function pushI32(out: number[], value: number): void {
  pushU32(out, value >>> 0)
}

function pushU64(out: number[], value: number): void {
  const bytes = new Uint8Array(8)
  new DataView(bytes.buffer).setBigUint64(0, BigInt(value), true)
  for (let i = 0; i < 8; i++) out.push(bytes[i]!)
}

const F32_SCRATCH = new Uint8Array(4)
const F32_VIEW = new DataView(F32_SCRATCH.buffer)
function pushF32(out: number[], value: number): void {
  F32_VIEW.setFloat32(0, Number.isFinite(value) ? value : 0, true)
  out.push(F32_SCRATCH[0]!, F32_SCRATCH[1]!, F32_SCRATCH[2]!, F32_SCRATCH[3]!)
}

function pushF64(out: number[], value: number): void {
  const bytes = new Uint8Array(8)
  new DataView(bytes.buffer).setFloat64(0, value, true)
  for (let i = 0; i < 8; i++) out.push(bytes[i]!)
}

const UTF8_ENCODER = new TextEncoder()
function pushString(out: number[], value: string): void {
  const safe = value.replace(/\0/g, '')
  const bytes = UTF8_ENCODER.encode(safe)
  pushU16(out, bytes.length)
  for (let i = 0; i < bytes.length; i++) out.push(bytes[i]!)
}

function pad4(out: number[]): void {
  while ((out.length & 3) !== 0) out.push(0)
}

function makeBlock(type: number, data: readonly number[], metadata: readonly number[] = []): number[] {
  const out: number[] = []
  pushU32(out, type)
  pushU32(out, data.length)
  pushU32(out, metadata.length)
  for (let i = 0; i < data.length; i++) out.push(data[i]!)
  pad4(out)
  for (let i = 0; i < metadata.length; i++) out.push(metadata[i]!)
  pad4(out)
  return out
}

function reverseByte(value: number): number {
  let result = value & 0xFF
  result = ((result & 0x55) << 1) | ((result >>> 1) & 0x55)
  result = ((result & 0x33) << 2) | ((result >>> 2) & 0x33)
  return ((result & 0x0F) << 4) | (result >>> 4)
}

/** ECMA-363 Clause 10 arithmetic bit-stream writer matching `U3dBitReader` in `src/pdf/pdf-3d.ts`. */
class U3dBitWriter {
  private high = 0xFFFF
  private low = 0
  private underflow = 0
  private byte = 0
  private bit = 0
  private readonly output: number[] = []
  private readonly contexts = new Map<number, number[]>()

  u8(value: number): void {
    this.encodeSymbol(reverseByte(value), 1, 256)
  }

  u16(value: number): void {
    this.u8(value & 0xFF)
    this.u8((value >>> 8) & 0xFF)
  }

  u32(value: number): void {
    this.u16(value & 0xFFFF)
    this.u16((value >>> 16) & 0xFFFF)
  }

  f32(value: number): void {
    F32_VIEW.setFloat32(0, Number.isFinite(value) ? value : 0, true)
    this.u8(F32_SCRATCH[0]!)
    this.u8(F32_SCRATCH[1]!)
    this.u8(F32_SCRATCH[2]!)
    this.u8(F32_SCRATCH[3]!)
  }

  string(value: string): void {
    const safe = value.replace(/\0/g, '')
    const bytes = UTF8_ENCODER.encode(safe)
    this.u16(bytes.length)
    for (let i = 0; i < bytes.length; i++) this.u8(bytes[i]!)
  }

  staticIndex(value: number, range: number): void {
    if (range <= 0) throw new RangeError('U3D static index range must be positive')
    if (U3D_STATIC_CONTEXT_BASE + range >= U3D_MAX_CONTEXT) {
      this.u32(value)
      return
    }
    this.encodeSymbol(value, 1, range)
  }

  compressedU32(contextName: string, value: number): void {
    this.encodeDynamic(this.resolveContext(contextName), value >>> 0, 32)
  }

  compressedU16(contextName: string, value: number): void {
    this.encodeDynamic(this.resolveContext(contextName), value & 0xFFFF, 16)
  }

  compressedU8(contextName: string, value: number): void {
    this.encodeDynamic(this.resolveContext(contextName), value & 0xFF, 8)
  }

  finish(): number[] {
    this.u32(0)
    if (this.bit !== 0) this.output.push(this.byte)
    return this.output
  }

  private resolveContext(name: string): number {
    const ctx = U3D_CONTEXTS[name]
    if (ctx === undefined) throw new Error(`Unknown U3D arithmetic context ${name}`)
    return ctx
  }

  private addFrequency(context: number, symbol: number): void {
    if (context >= U3D_STATIC_CONTEXT_BASE || context === 0 || symbol >= 0xFFFF) return
    let values = this.contexts.get(context)
    if (values === undefined) {
      values = [1]
      this.contexts.set(context, values)
    }
    let total = 0
    for (let i = 0; i < values.length; i++) total += values[i]!
    if (total >= 0x1FFF) {
      for (let i = 0; i < values.length; i++) values[i] = values[i]! >>> 1
      values[0] = values[0]! + 1
    }
    while (values.length <= symbol) values.push(0)
    values[symbol] = values[symbol]! + 1
  }

  private encodeDynamic(context: number, value: number, width: 8 | 16 | 32): void {
    let frequencies = this.contexts.get(context)
    if (frequencies === undefined) {
      frequencies = [1]
      this.contexts.set(context, frequencies)
    }
    const symbol = value + 1
    let total = 0
    for (let i = 0; i < frequencies.length; i++) total += frequencies[i]!
    const freq = symbol < frequencies.length ? (frequencies[symbol] ?? 0) : 0
    if (freq === 0) {
      this.encodeSymbol(0, frequencies[0]!, total)
      this.addFrequency(context, 0)
      if (width === 8) this.u8(value)
      else if (width === 16) this.u16(value)
      else this.u32(value)
      this.addFrequency(context, symbol)
      return
    }
    let cumulative = 0
    for (let i = 0; i < symbol; i++) cumulative += frequencies[i]!
    this.encodeSymbol(cumulative, freq, total)
    this.addFrequency(context, symbol)
  }

  private encodeSymbol(cumulative: number, frequency: number, total: number): void {
    const range = this.high + 1 - this.low
    this.high = this.low - 1 + Math.floor((range * (cumulative + frequency)) / total)
    this.low = this.low + Math.floor((range * cumulative) / total)
    let msb = this.low >>> 15
    while ((this.high & 0x8000) === (this.low & 0x8000)) {
      this.high = ((this.high & 0x7FFF) << 1) | 1
      this.writeBit(msb)
      while (this.underflow > 0) {
        this.underflow--
        this.writeBit((~msb) & 1)
      }
      this.low = (this.low & 0x7FFF) << 1
      msb = this.low >>> 15
    }
    while ((this.high & 0x4000) === 0 && (this.low & 0x4000) !== 0) {
      this.high = ((this.high & 0x3FFF) << 1) | 0x8001
      this.low = (this.low & 0x3FFF) << 1
      this.underflow++
    }
  }

  private writeBit(value: number): void {
    this.byte |= (value & 1) << this.bit
    this.bit++
    if (this.bit === 8) {
      this.output.push(this.byte)
      this.byte = 0
      this.bit = 0
    }
  }
}

const IDENTITY_MATRIX: Pdf3DMatrix4 = [
  1, 0, 0, 0,
  0, 1, 0, 0,
  0, 0, 1, 0,
  0, 0, 0, 1,
]

function clampUnit(v: number): number {
  if (!Number.isFinite(v)) return 0
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function colorKey(c: StepColor): string {
  return `${Math.round(clampUnit(c[0]) * 1000)}_${Math.round(clampUnit(c[1]) * 1000)}_${Math.round(clampUnit(c[2]) * 1000)}`
}

interface PreparedTriangle {
  i0: number
  i1: number
  i2: number
  n0: number
  n1: number
  n2: number
  colorIdx: number
}

interface PreparedMesh {
  resourceName: string
  nodeName: string
  positions: [number, number, number][]
  normals: [number, number, number][]
  colors: [number, number, number, number][]
  triangles: PreparedTriangle[]
  min: [number, number, number]
  max: [number, number, number]
}

function prepareU3dMesh(
  mesh: StepMesh,
  index: number,
  defaultColor: StepColor,
): PreparedMesh | null {
  const vertexCount = Math.floor(mesh.positions.length / 3)
  if (vertexCount < 3 || mesh.indices.length < 3) return null

  const positions: [number, number, number][] = new Array(vertexCount)
  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity
  for (let v = 0; v < vertexCount; v++) {
    const x = mesh.positions[v * 3]!
    const y = mesh.positions[v * 3 + 1]!
    const z = mesh.positions[v * 3 + 2]!
    positions[v] = [x, y, z]
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (z < minZ) minZ = z
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
    if (z > maxZ) maxZ = z
  }

  // Map each 0-based triangle index to its face color if styled per face
  const baseColor: StepColor = mesh.color ?? defaultColor
  const triCount = Math.floor(mesh.indices.length / 3)
  const triColors = new Array<StepColor>(triCount)
  triColors.fill(baseColor)
  for (const fg of mesh.faces) {
    if (fg.color !== undefined) {
      const startTri = Math.max(0, fg.triangleStart)
      const endTri = Math.min(triCount, startTri + fg.triangleCount)
      for (let t = startTri; t < endTri; t++) triColors[t] = fg.color
    }
  }

  const colors: [number, number, number, number][] = []
  const colorMap = new Map<string, number>()
  const getColorIdx = (c: StepColor): number => {
    const key = colorKey(c)
    const existing = colorMap.get(key)
    if (existing !== undefined) return existing
    const idx = colors.length
    colors.push([clampUnit(c[0]), clampUnit(c[1]), clampUnit(c[2]), 1])
    colorMap.set(key, idx)
    return idx
  }

  const normals: [number, number, number][] = []
  const normalMap = new Map<string, number>()
  const getNormalIdx = (nx: number, ny: number, nz: number): number => {
    const key = `${Math.round(nx * 10000)}_${Math.round(ny * 10000)}_${Math.round(nz * 10000)}`
    const existing = normalMap.get(key)
    if (existing !== undefined) return existing
    const idx = normals.length
    normals.push([nx, ny, nz])
    normalMap.set(key, idx)
    return idx
  }

  const triangles: PreparedTriangle[] = []
  const hasVertexNormals = mesh.normals.length >= vertexCount * 3

  for (let t = 0; t < triCount; t++) {
    const i0 = mesh.indices[t * 3]!
    const i1 = mesh.indices[t * 3 + 1]!
    const i2 = mesh.indices[t * 3 + 2]!
    if (i0 >= vertexCount || i1 >= vertexCount || i2 >= vertexCount) continue
    if (i0 === i1 || i1 === i2 || i2 === i0) continue
    const p0 = positions[i0]!
    const p1 = positions[i1]!
    const p2 = positions[i2]!
    const ax = p1[0] - p0[0]
    const ay = p1[1] - p0[1]
    const az = p1[2] - p0[2]
    const bx = p2[0] - p0[0]
    const by = p2[1] - p0[1]
    const bz = p2[2] - p0[2]
    const cx = ay * bz - az * by
    const cy = az * bx - ax * bz
    const cz = ax * by - ay * bx
    const area2 = Math.hypot(cx, cy, cz)
    // Filter degenerate triangles so U3D geometric face normal never throws
    if (!(area2 > 1e-9)) continue
    const fnx = cx / area2
    const fny = cy / area2
    const fnz = cz / area2

    const cornerNormal = (vi: number): number => {
      if (hasVertexNormals) {
        const vx = mesh.normals[vi * 3]!
        const vy = mesh.normals[vi * 3 + 1]!
        const vz = mesh.normals[vi * 3 + 2]!
        const len = Math.hypot(vx, vy, vz)
        if (len > 1e-6) return getNormalIdx(vx / len, vy / len, vz / len)
      }
      return getNormalIdx(fnx, fny, fnz)
    }

    triangles.push({
      i0,
      i1,
      i2,
      n0: cornerNormal(i0),
      n1: cornerNormal(i1),
      n2: cornerNormal(i2),
      colorIdx: getColorIdx(triColors[t]!),
    })
  }

  if (triangles.length === 0) return null
  const cleanBase = (mesh.name.trim() || `Part_${index + 1}`).replace(/[\0]/g, '')
  return {
    resourceName: `StepMesh_${index + 1}_${cleanBase}`,
    nodeName: `StepModel_${index + 1}_${cleanBase}`,
    positions,
    normals,
    colors,
    triangles,
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
  }
}

function buildGroupNodeBlock(name: string): number[] {
  const data: number[] = []
  pushString(data, name)
  pushU32(data, 0)
  return makeBlock(U3D_GROUP_NODE, data)
}

function buildModelNodeBlock(
  nodeName: string,
  parentName: string,
  resourceName: string,
  matrix: Pdf3DMatrix4 = IDENTITY_MATRIX,
): number[] {
  const data: number[] = []
  pushString(data, nodeName)
  pushU32(data, 1)
  pushString(data, parentName)
  for (let i = 0; i < 16; i++) pushF32(data, matrix[i]!)
  pushString(data, resourceName)
  pushU32(data, 3) // Front and back visible
  return makeBlock(U3D_MODEL_NODE, data)
}

function buildLightResourceBlock(
  name: string,
  type: 0 | 1,
  color: readonly [number, number, number],
  intensity: number,
): number[] {
  const data: number[] = []
  pushString(data, name)
  pushU32(data, 0x03) // Enabled + Specular
  data.push(type)
  pushF32(data, color[0])
  pushF32(data, color[1])
  pushF32(data, color[2])
  pushF32(data, 1) // reserved alpha = 1
  pushF32(data, 1) // attenuation constant
  pushF32(data, 0) // attenuation linear
  pushF32(data, 0) // attenuation quadratic
  pushF32(data, 180) // spotAngle
  pushF32(data, intensity)
  return makeBlock(U3D_LIGHT_RESOURCE, data)
}

function buildLightNodeBlock(nodeName: string, parentName: string, resourceName: string, matrix: Pdf3DMatrix4): number[] {
  const data: number[] = []
  pushString(data, nodeName)
  pushU32(data, 1)
  pushString(data, parentName)
  for (let i = 0; i < 16; i++) pushF32(data, matrix[i]!)
  pushString(data, resourceName)
  return makeBlock(U3D_LIGHT_NODE, data)
}

function buildMaterialResourceBlock(name: string): number[] {
  const data: number[] = []
  pushString(data, name)
  pushU32(data, 0x3F) // ambient | diffuse | specular | emissive | reflectivity | opacity
  // Ambient
  pushF32(data, 0.45)
  pushF32(data, 0.45)
  pushF32(data, 0.45)
  // Diffuse (overridden by vertex diffuse color when shader attributes bit 2 is set)
  pushF32(data, 0.76)
  pushF32(data, 0.78)
  pushF32(data, 0.82)
  // Specular
  pushF32(data, 0.14)
  pushF32(data, 0.14)
  pushF32(data, 0.14)
  // Emissive
  pushF32(data, 0)
  pushF32(data, 0)
  pushF32(data, 0)
  // Reflectivity & Opacity
  pushF32(data, 0.22)
  pushF32(data, 1)
  return makeBlock(U3D_MATERIAL_RESOURCE, data)
}

function buildVertexLitShaderBlock(name: string, materialName: string): number[] {
  const data: number[] = []
  pushString(data, name)
  pushU32(data, 0x05) // Bit 0: Lighting Enabled, Bit 2: Use Vertex Color
  pushF32(data, 0) // Alpha Test Reference
  pushU32(data, 0x0617) // ALWAYS
  pushU32(data, 0x0608) // FB_REPLACE
  pushU32(data, 1) // Render Pass Enabled
  pushU32(data, 0) // Shader Channels (no textures)
  pushU32(data, 0) // Alpha Texture Channels
  pushString(data, materialName)
  return makeBlock(U3D_LIT_TEXTURE_SHADER, data)
}

function buildMeshModifierChainBlock(pm: PreparedMesh, shaderName: string): number[] {
  const declData: number[] = []
  pushString(declData, pm.resourceName)
  pushU32(declData, 0) // Chain Index 0
  pushU32(declData, 0) // Mesh Attributes (0 = normals present)
  pushU32(declData, pm.triangles.length)
  pushU32(declData, pm.positions.length)
  pushU32(declData, pm.normals.length)
  pushU32(declData, pm.colors.length)
  pushU32(declData, 0) // specularColorCount
  pushU32(declData, 0) // textureCoordinateCount
  pushU32(declData, 1) // shadingCount = 1
  // Shading Description 0: per-vertex diffuse color (bit 0 = 1), 0 texture layers, original shading ID 0
  pushU32(declData, 1)
  pushU32(declData, 0)
  pushU32(declData, 0)
  // Minimum & Final Maximum CLOD Resolution (full base mesh, no progressive splits needed)
  pushU32(declData, pm.positions.length)
  pushU32(declData, pm.positions.length)
  // Quality Factors (position, normal, texCoord)
  pushU32(declData, 1000)
  pushU32(declData, 1000)
  pushU32(declData, 1000)
  // Inverse Quantization Constants
  pushF32(declData, 1)
  pushF32(declData, 1)
  pushF32(declData, 1)
  pushF32(declData, 1)
  pushF32(declData, 1)
  // Resource Parameters (normalCrease, normalUpdate, normalTolerance)
  pushF32(declData, 0.9)
  pushF32(declData, 0.5)
  pushF32(declData, 0.985)
  // Skeleton Bone Count = 0
  pushU32(declData, 0)
  const declBlock = makeBlock(U3D_CLOD_MESH_DECLARATION, declData)

  const shadingData: number[] = []
  pushString(shadingData, pm.resourceName)
  pushU32(shadingData, 1) // Chain Index 1
  pushU32(shadingData, 1) // Shading Attributes: Mesh (bit 0)
  pushU32(shadingData, 1) // Shading List Count = 1
  pushU32(shadingData, 1) // Shader Count in List 0 = 1
  pushString(shadingData, shaderName)
  const shadingBlock = makeBlock(U3D_SHADING_MODIFIER, shadingData)

  const chainData: number[] = []
  pushString(chainData, pm.resourceName)
  pushU32(chainData, 1) // Chain Type 1 = Model Resource Modifier Chain
  pushU32(chainData, 2) // Attributes bit 1 = Bounding Box present
  pushF32(chainData, pm.min[0])
  pushF32(chainData, pm.min[1])
  pushF32(chainData, pm.min[2])
  pushF32(chainData, pm.max[0])
  pushF32(chainData, pm.max[1])
  pushF32(chainData, pm.max[2])
  pad4(chainData)
  pushU32(chainData, 2) // 2 modifier blocks in chain
  for (let i = 0; i < declBlock.length; i++) chainData.push(declBlock[i]!)
  for (let i = 0; i < shadingBlock.length; i++) chainData.push(shadingBlock[i]!)
  return makeBlock(U3D_MODIFIER_CHAIN, chainData)
}

function buildBaseMeshContinuationBlock(pm: PreparedMesh): number[] {
  const writer = new U3dBitWriter()
  writer.string(pm.resourceName)
  writer.u32(0) // Chain Index 0
  writer.u32(pm.triangles.length)
  writer.u32(pm.positions.length)
  writer.u32(pm.normals.length)
  writer.u32(pm.colors.length)
  writer.u32(0) // baseSpecularColorCount
  writer.u32(0) // baseTexCoordCount

  for (let i = 0; i < pm.positions.length; i++) {
    const p = pm.positions[i]!
    writer.f32(p[0])
    writer.f32(p[1])
    writer.f32(p[2])
  }
  for (let i = 0; i < pm.normals.length; i++) {
    const n = pm.normals[i]!
    writer.f32(n[0])
    writer.f32(n[1])
    writer.f32(n[2])
  }
  for (let i = 0; i < pm.colors.length; i++) {
    const c = pm.colors[i]!
    writer.f32(c[0])
    writer.f32(c[1])
    writer.f32(c[2])
    writer.f32(c[3])
  }

  const posCount = pm.positions.length
  const normCount = pm.normals.length
  const colCount = pm.colors.length
  for (let i = 0; i < pm.triangles.length; i++) {
    const tri = pm.triangles[i]!
    writer.compressedU32('cBaseShading', 0)
    writer.staticIndex(tri.i0, posCount)
    writer.staticIndex(tri.n0, normCount)
    writer.staticIndex(tri.colorIdx, colCount)
    writer.staticIndex(tri.i1, posCount)
    writer.staticIndex(tri.n1, normCount)
    writer.staticIndex(tri.colorIdx, colCount)
    writer.staticIndex(tri.i2, posCount)
    writer.staticIndex(tri.n2, normCount)
    writer.staticIndex(tri.colorIdx, colCount)
  }

  return makeBlock(U3D_CLOD_BASE_MESH_CONTINUATION, writer.finish())
}

interface PreparedLineSet {
  resourceName: string
  nodeName: string
  positions: [number, number, number][]
  /** For each vertex index `r > 0`, segments `(startIdx, r)` where `startIdx < r` and segment RGBA color. */
  segmentsAtResolution: Array<Array<{ first: number; color: [number, number, number, number] }>>
  segmentCount: number
  positionInverseQuant: number
  diffuseInverseQuant: number
  min: [number, number, number]
  max: [number, number, number]
}

function prepareU3dLineSet(
  polylines: readonly StepPolyline3D[],
  defaultCurveColor: StepColor,
): PreparedLineSet | null {
  const positions: [number, number, number][] = []
  const segmentsAtResolution: Array<Array<{ first: number; color: [number, number, number, number] }>> = []
  let segmentCount = 0
  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity

  for (const poly of polylines) {
    if (poly.points.length < 2) continue
    const c = poly.color ?? defaultCurveColor
    const rgba: [number, number, number, number] = [clampUnit(c[0]), clampUnit(c[1]), clampUnit(c[2]), 1]
    let prevIdx = -1
    for (let i = 0; i < poly.points.length; i++) {
      const pt = poly.points[i]!
      if (!Number.isFinite(pt[0]) || !Number.isFinite(pt[1]) || !Number.isFinite(pt[2])) continue
      const curIdx = positions.length
      positions.push([pt[0], pt[1], pt[2]])
      segmentsAtResolution.push([])
      if (pt[0] < minX) minX = pt[0]
      if (pt[1] < minY) minY = pt[1]
      if (pt[2] < minZ) minZ = pt[2]
      if (pt[0] > maxX) maxX = pt[0]
      if (pt[1] > maxY) maxY = pt[1]
      if (pt[2] > maxZ) maxZ = pt[2]
      if (prevIdx >= 0) {
        segmentsAtResolution[curIdx]!.push({ first: prevIdx, color: rgba })
        segmentCount++
      }
      prevIdx = curIdx
    }
  }

  if (segmentCount === 0 || positions.length < 2) return null
  const maxExtent = Math.max(
    1,
    Math.abs(minX),
    Math.abs(minY),
    Math.abs(minZ),
    Math.abs(maxX),
    Math.abs(maxY),
    Math.abs(maxZ),
    maxX - minX,
    maxY - minY,
    maxZ - minZ,
  )
  const positionInverseQuant = Math.max(1e-4, maxExtent / 1e7)

  return {
    resourceName: 'StepCurves',
    nodeName: 'StepCurvesModel',
    positions,
    segmentsAtResolution,
    segmentCount,
    positionInverseQuant,
    diffuseInverseQuant: 1 / 1000,
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
  }
}

function buildLineSetDeclarationBlock(ls: PreparedLineSet): number[] {
  const data: number[] = []
  pushString(data, ls.resourceName)
  pushU32(data, 0) // Chain Index 0
  pushU32(data, 0) // Reserved = 0
  pushU32(data, ls.segmentCount)
  pushU32(data, ls.positions.length)
  pushU32(data, 0) // normalCount
  pushU32(data, ls.segmentCount * 2) // upper bound on diffuseColorCount pool
  pushU32(data, 0) // specularColorCount
  pushU32(data, 0) // textureCoordinateCount
  pushU32(data, 1) // shadingCount = 1
  // Shading 0: per-vertex diffuse color (attributes = 1), 0 texture layers, original shading ID 0
  pushU32(data, 1)
  pushU32(data, 0)
  pushU32(data, 0)
  // Quality Factors
  pushU32(data, 1000)
  pushU32(data, 1000)
  pushU32(data, 1000)
  // Inverse Quantization Constants
  pushF32(data, ls.positionInverseQuant)
  pushF32(data, 1)
  pushF32(data, 1)
  pushF32(data, ls.diffuseInverseQuant)
  pushF32(data, 1)
  // Reserved resource parameters (must be 0)
  pushU32(data, 0)
  pushU32(data, 0)
  pushU32(data, 0)
  // Skeleton Bone Count = 0
  pushU32(data, 0)
  return makeBlock(U3D_LINE_SET_DECLARATION, data)
}

function quantizeDelta(target: number, prediction: number, inverseQuant: number): { sign: 0 | 1; diff: number; actual: number } {
  const delta = target - prediction
  const sign: 0 | 1 = delta < 0 ? 1 : 0
  const diff = Math.max(0, Math.round(Math.abs(delta) / inverseQuant))
  const actual = prediction + (sign === 0 ? diff : -diff) * inverseQuant
  return { sign, diff, actual }
}

function buildLineSetContinuationBlock(ls: PreparedLineSet): number[] {
  const writer = new U3dBitWriter()
  writer.string(ls.resourceName)
  writer.u32(0) // Chain Index 0
  writer.u32(0) // Start Resolution
  writer.u32(ls.positions.length) // End Resolution

  const decodedPositions: [number, number, number][] = []
  const diffusePool: [number, number, number, number][] = []
  const elementPositionIndices: number[] = []
  const elementDiffuseIndices: number[] = []

  const predictDiffuseAtSplit = (splitPos: number): [number, number, number, number] => {
    if (elementDiffuseIndices.length === 0) return [0, 0, 0, 0]
    const sum: [number, number, number, number] = [0, 0, 0, 0]
    let count = 0
    for (let i = 0; i < elementPositionIndices.length && i < elementDiffuseIndices.length; i++) {
      if (elementPositionIndices[i] !== splitPos) continue
      const col = diffusePool[elementDiffuseIndices[i]!]
      if (col === undefined) continue
      sum[0] += col[0]
      sum[1] += col[1]
      sum[2] += col[2]
      sum[3] += col[3]
      count++
    }
    if (count === 0) return [0, 0, 0, 0]
    return [sum[0] / count, sum[1] / count, sum[2] / count, sum[3] / count]
  }

  const writeDiffuseColor = (
    target: [number, number, number, number],
    prediction: [number, number, number, number],
  ): void => {
    if (diffusePool.length > 0) {
      const prev = diffusePool[diffusePool.length - 1]!
      if (
        Math.abs(prev[0] - target[0]) < 1e-4 &&
        Math.abs(prev[1] - target[1]) < 1e-4 &&
        Math.abs(prev[2] - target[2]) < 1e-4 &&
        Math.abs(prev[3] - target[3]) < 1e-4
      ) {
        writer.compressedU8('cColorDup', 2)
        elementDiffuseIndices.push(diffusePool.length - 1)
        return
      }
    }
    writer.compressedU8('cColorDup', 0)
    const c0 = quantizeDelta(target[0], prediction[0], ls.diffuseInverseQuant)
    const c1 = quantizeDelta(target[1], prediction[1], ls.diffuseInverseQuant)
    const c2 = quantizeDelta(target[2], prediction[2], ls.diffuseInverseQuant)
    const c3 = quantizeDelta(target[3], prediction[3], ls.diffuseInverseQuant)
    const signs = c0.sign | (c1.sign << 1) | (c2.sign << 2) | (c3.sign << 3)
    writer.compressedU8('cDiffNormalSign', signs)
    writer.compressedU32('cColorDiff0', c0.diff)
    writer.compressedU32('cColorDiff1', c1.diff)
    writer.compressedU32('cColorDiff2', c2.diff)
    writer.compressedU32('cColorDiff3', c3.diff)
    diffusePool.push([c0.actual, c1.actual, c2.actual, c3.actual])
    elementDiffuseIndices.push(diffusePool.length - 1)
  }

  for (let r = 0; r < ls.positions.length; r++) {
    const splitIndex = r === 0 ? 0 : r - 1
    writer.staticIndex(splitIndex, r === 0 ? 1 : r)
    const predPos: [number, number, number] = r === 0 ? [0, 0, 0] : decodedPositions[splitIndex]!
    const targetPos = ls.positions[r]!
    const qx = quantizeDelta(targetPos[0], predPos[0], ls.positionInverseQuant)
    const qy = quantizeDelta(targetPos[1], predPos[1], ls.positionInverseQuant)
    const qz = quantizeDelta(targetPos[2], predPos[2], ls.positionInverseQuant)
    const posSigns = qx.sign | (qy.sign << 1) | (qz.sign << 2)
    writer.compressedU8('cPosDiffSign', posSigns)
    writer.compressedU32('cPosDiffX', qx.diff)
    writer.compressedU32('cPosDiffY', qy.diff)
    writer.compressedU32('cPosDiffZ', qz.diff)
    decodedPositions.push([qx.actual, qy.actual, qz.actual])

    writer.compressedU32('cNormlCnt', 0)
    const segs = ls.segmentsAtResolution[r]!
    writer.compressedU32('cLineCnt', segs.length)
    for (let s = 0; s < segs.length; s++) {
      const seg = segs[s]!
      writer.compressedU32('cBaseShading', 0)
      const diffusePrediction = predictDiffuseAtSplit(splitIndex)
      writer.staticIndex(seg.first, r)
      elementPositionIndices.push(seg.first, r)
      writer.compressedU32('cNormlIdx', 0)
      writeDiffuseColor(seg.color, diffusePrediction)
      writeDiffuseColor(seg.color, diffusePrediction)
    }
  }

  return makeBlock(U3D_LINE_SET_CONTINUATION, writer.finish())
}

function buildIsometricCameraMatrix(
  min: readonly [number, number, number],
  max: readonly [number, number, number],
): { cameraMatrix: Pdf3DMatrix4; lightMatrix: Pdf3DMatrix4; orthoHeight: number; nearClip: number; farClip: number } {
  const cx = (min[0] + max[0]) * 0.5
  const cy = (min[1] + max[1]) * 0.5
  const cz = (min[2] + max[2]) * 0.5
  const dx = Math.max(0, max[0] - min[0])
  const dy = Math.max(0, max[1] - min[1])
  const dz = Math.max(0, max[2] - min[2])
  const radius = Math.max(1, Math.hypot(dx, dy, dz) * 0.5)

  // Isometric camera looking from (+1, -1, +0.8) toward center with world +Z up
  let bx = 1
  let by = -1
  let bz = 0.8
  const bLen = Math.hypot(bx, by, bz)
  bx /= bLen
  by /= bLen
  bz /= bLen

  // right = normalize(worldUp x b) where worldUp = (0, 0, 1)
  let rx = -by
  let ry = bx
  let rz = 0
  const rLen = Math.hypot(rx, ry, rz)
  rx /= rLen
  ry /= rLen
  rz /= rLen

  // up = b x right
  const ux = by * rz - bz * ry
  const uy = bz * rx - bx * rz
  const uz = bx * ry - by * rx

  const dist = radius * 3.5
  const ex = cx + bx * dist
  const ey = cy + by * dist
  const ez = cz + bz * dist

  const cameraMatrix: Pdf3DMatrix4 = [
    rx, ry, rz, 0,
    ux, uy, uz, 0,
    bx, by, bz, 0,
    ex, ey, ez, 1,
  ]

  // Headlight offset slightly up-right for crisp 3D CAD shading
  let lx = bx + rx * 0.35 + ux * 0.45
  let ly = by + ry * 0.35 + uy * 0.45
  let lz = bz + rz * 0.35 + uz * 0.45
  const lLen = Math.hypot(lx, ly, lz)
  lx /= lLen
  ly /= lLen
  lz /= lLen
  let lrx = -ly
  let lry = lx
  let lrz = 0
  const lrLen = Math.hypot(lrx, lry, lrz) || 1
  lrx /= lrLen
  lry /= lrLen
  const lux = ly * lrz - lz * lry
  const luy = lz * lrx - lx * lrz
  const luz = lx * lry - ly * lrx
  const lightMatrix: Pdf3DMatrix4 = [
    lrx, lry, lrz, 0,
    lux, luy, luz, 0,
    lx, ly, lz, 0,
    ex, ey, ez, 1,
  ]

  return {
    cameraMatrix,
    lightMatrix,
    orthoHeight: Math.max(1, radius * 2.2),
    nearClip: Math.max(0.01, dist - radius * 2.5),
    farClip: dist + radius * 4,
  }
}

function buildViewNodeBlock(
  viewName: string,
  parentName: string,
  cameraMatrix: Pdf3DMatrix4,
  orthoHeight: number,
  nearClip: number,
  farClip: number,
): number[] {
  const data: number[] = []
  pushString(data, viewName)
  pushU32(data, 1) // 1 parent
  pushString(data, parentName)
  for (let i = 0; i < 16; i++) pushF32(data, cameraMatrix[i]!)
  pushString(data, '') // View Resource Name
  pushU32(data, 2) // Attributes = 2 (orthographic projection, pixel screen units)
  pushF32(data, nearClip)
  pushF32(data, farClip)
  pushF32(data, orthoHeight)
  // Viewport [width, height, horizontal, vertical]
  pushF32(data, 800)
  pushF32(data, 600)
  pushF32(data, 0)
  pushF32(data, 0)
  // 0 backdrops, 0 overlays
  pushU32(data, 0)
  pushU32(data, 0)
  return makeBlock(U3D_VIEW_NODE, data)
}

/**
 * Encodes a 3D STEP document or extracted `StepModel` into an ECMA-363 Universal 3D (`U3D`)
 * binary stream ready to embed directly in a 3D PDF annotation (`PdfBackend` `subtype: '3D', format: 'U3D'`).
 */
export function encodeStepToU3d(source: StepDocument | StepModel, options: StepToU3dOptions = {}): Uint8Array {
  const model = isStepModel(source) ? source : extractStepModel(source, options.tessellation)
  const defaultColor: StepColor = options.defaultColor ?? [0.72, 0.76, 0.82]
  const defaultCurveColor: StepColor = options.defaultCurveColor ?? [0.16, 0.24, 0.34]

  const preparedMeshes: PreparedMesh[] = []
  for (let i = 0; i < model.meshes.length; i++) {
    const pm = prepareU3dMesh(model.meshes[i]!, i, defaultColor)
    if (pm !== null) preparedMeshes.push(pm)
  }

  const linePolylines: StepPolyline3D[] = [...model.curves]
  if (options.includeMeshEdges === true) {
    for (const mesh of model.meshes) {
      for (const edge of mesh.edges) linePolylines.push(edge)
    }
  }
  const preparedLines = prepareU3dLineSet(linePolylines, defaultCurveColor)

  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity
  for (const pm of preparedMeshes) {
    if (pm.min[0] < minX) minX = pm.min[0]
    if (pm.min[1] < minY) minY = pm.min[1]
    if (pm.min[2] < minZ) minZ = pm.min[2]
    if (pm.max[0] > maxX) maxX = pm.max[0]
    if (pm.max[1] > maxY) maxY = pm.max[1]
    if (pm.max[2] > maxZ) maxZ = pm.max[2]
  }
  if (preparedLines !== null) {
    if (preparedLines.min[0] < minX) minX = preparedLines.min[0]
    if (preparedLines.min[1] < minY) minY = preparedLines.min[1]
    if (preparedLines.min[2] < minZ) minZ = preparedLines.min[2]
    if (preparedLines.max[0] > maxX) maxX = preparedLines.max[0]
    if (preparedLines.max[1] > maxY) maxY = preparedLines.max[1]
    if (preparedLines.max[2] > maxZ) maxZ = preparedLines.max[2]
  }
  if (!Number.isFinite(minX)) {
    minX = -1
    minY = -1
    minZ = -1
    maxX = 1
    maxY = 1
    maxZ = 1
  }

  const declarationBlocks: number[][] = []
  const continuationBlocks: number[][] = []

  const rootName = 'Root'
  declarationBlocks.push(buildGroupNodeBlock(rootName))

  const cam = buildIsometricCameraMatrix([minX, minY, minZ], [maxX, maxY, maxZ])
  if (options.includeDefaultView !== false) {
    const viewName = (options.viewName?.trim() || 'DefaultView').replace(/\0/g, '')
    declarationBlocks.push(
      buildViewNodeBlock(viewName, rootName, cam.cameraMatrix, cam.orthoHeight, cam.nearClip, cam.farClip),
    )
  }

  if (preparedMeshes.length > 0) {
    const ambientRes = 'StepAmbientLight'
    const dirRes = 'StepKeyLight'
    const matName = 'StepLitMaterial'
    const shaderName = 'StepVertexLitShader'

    declarationBlocks.push(buildLightResourceBlock(ambientRes, 0, [1, 1, 1], 1))
    declarationBlocks.push(buildLightResourceBlock(dirRes, 1, [0.82, 0.84, 0.88], 1))
    declarationBlocks.push(buildLightNodeBlock('StepAmbientLightNode', rootName, ambientRes, IDENTITY_MATRIX))
    declarationBlocks.push(buildLightNodeBlock('StepKeyLightNode', rootName, dirRes, cam.lightMatrix))
    declarationBlocks.push(buildMaterialResourceBlock(matName))
    declarationBlocks.push(buildVertexLitShaderBlock(shaderName, matName))

    for (const pm of preparedMeshes) {
      declarationBlocks.push(buildMeshModifierChainBlock(pm, shaderName))
      declarationBlocks.push(buildModelNodeBlock(pm.nodeName, rootName, pm.resourceName))
      continuationBlocks.push(buildBaseMeshContinuationBlock(pm))
    }
  }

  if (preparedLines !== null) {
    declarationBlocks.push(buildLineSetDeclarationBlock(preparedLines))
    declarationBlocks.push(buildModelNodeBlock(preparedLines.nodeName, rootName, preparedLines.resourceName))
    continuationBlocks.push(buildLineSetContinuationBlock(preparedLines))
  }

  const unitsInMeters = model.normalizedToMm ? 0.001 : model.units.lengthScaleToMm * 0.001
  const headerDataSize = 32
  const headerBlockSize = 12 + headerDataSize

  let declarationSize = headerBlockSize
  for (const blk of declarationBlocks) declarationSize += blk.length
  let continuationSize = 0
  for (const blk of continuationBlocks) continuationSize += blk.length
  const fileSize = declarationSize + continuationSize

  const headerData: number[] = []
  pushI16(headerData, 0) // majorVersion = 0
  pushI16(headerData, 0) // minorVersion = 0
  pushU32(headerData, 0x08) // profile = DefinedUnits (0x08), BaseProfile (0x00)
  pushU32(headerData, declarationSize)
  pushU64(headerData, fileSize)
  pushU32(headerData, 106) // UTF-8 MIBenum
  pushF64(headerData, unitsInMeters > 0 && Number.isFinite(unitsInMeters) ? unitsInMeters : 0.001)
  const headerBlock = makeBlock(U3D_FILE_HEADER, headerData)

  const out = new Uint8Array(fileSize)
  let offset = 0
  out.set(headerBlock, offset)
  offset += headerBlock.length
  for (const blk of declarationBlocks) {
    out.set(blk, offset)
    offset += blk.length
  }
  for (const blk of continuationBlocks) {
    out.set(blk, offset)
    offset += blk.length
  }
  return out
}

function unitLengthInMm(unit: StepLengthUnit): number {
  switch (unit) {
    case 'mm':
      return 1
    case 'cm':
      return 10
    case 'm':
      return 1000
    case 'in':
      return 25.4
  }
}

function multiplyPdf3DMatrices(a: Pdf3DMatrix4, b: Pdf3DMatrix4): Pdf3DMatrix4 {
  const result = new Array<number>(16)
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0
      for (let k = 0; k < 4; k++) sum += a[k * 4 + row]! * b[col * 4 + k]!
      result[col * 4 + row] = sum
    }
  }
  return result as Pdf3DMatrix4
}

function matrix3x3Determinant(m: Pdf3DMatrix4): number {
  return (
    m[0] * (m[5] * m[10] - m[9] * m[6]) -
    m[4] * (m[1] * m[10] - m[9] * m[2]) +
    m[8] * (m[1] * m[6] - m[5] * m[2])
  )
}

function transformPdf3DPoint(m: Pdf3DMatrix4, p: Pdf3DVector3, scale: number): [number, number, number] {
  const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]
  const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]
  const z = m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]
  const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]
  const invW = Math.abs(w) > 1e-15 ? scale / w : scale
  return [x * invW, y * invW, z * invW]
}

function resolveNodeWorldMatrices(
  node: Pdf3DSceneNode,
  nodeMap: ReadonlyMap<string, Pdf3DSceneNode>,
  active: Set<string>,
): Pdf3DMatrix4[] {
  if (active.has(node.name)) return [IDENTITY_MATRIX]
  if (node.parents.length === 0) return [IDENTITY_MATRIX]
  active.add(node.name)
  const out: Pdf3DMatrix4[] = []
  for (const rel of node.parents) {
    const parent = nodeMap.get(rel.name)
    if (parent === undefined) {
      out.push(rel.matrix)
    } else {
      const parentMats = resolveNodeWorldMatrices(parent, nodeMap, active)
      for (const pm of parentMats) out.push(multiplyPdf3DMatrices(pm, rel.matrix))
    }
  }
  active.delete(node.name)
  return out
}

interface ExpandedSceneInstance {
  primitive: Pdf3DPrimitive
  matrix: Pdf3DMatrix4
  nodeName: string
  color?: [number, number, number, number]
  surface?: Pdf3DSurfaceMaterial
}

function expandPdf3DInstances(scene: Pdf3DDecodedScene): ExpandedSceneInstance[] {
  const nodeMap = new Map<string, Pdf3DSceneNode>()
  for (const n of scene.nodes) nodeMap.set(n.name, n)
  const hasHierarchy = scene.nodes.some(n => n.kind === 'group' || n.kind === 'model')
  const out: ExpandedSceneInstance[] = []

  for (const primitive of scene.primitives) {
    const models = scene.nodes.filter(
      (n): n is Pdf3DModelNode => n.kind === 'model' && n.resourceName === primitive.name && n.visibility !== 1,
    )
    if (models.length === 0) {
      if (!hasHierarchy) {
        out.push({ primitive, matrix: IDENTITY_MATRIX, nodeName: primitive.name })
      }
      continue
    }
    for (const model of models) {
      const mats = resolveNodeWorldMatrices(model, nodeMap, new Set())
      for (const matrix of mats) {
        out.push({
          primitive,
          matrix,
          nodeName: model.name,
          ...(model.color !== undefined ? { color: model.color } : {}),
          ...(model.surface !== undefined ? { surface: model.surface } : {}),
        })
      }
    }
  }
  return out
}

function resolveInstanceRgb(
  inst: ExpandedSceneInstance,
  vertexIndices: readonly number[],
): StepColor | undefined {
  if (inst.color !== undefined) {
    return [clampUnit(inst.color[0]), clampUnit(inst.color[1]), clampUnit(inst.color[2])]
  }
  if (inst.surface !== undefined) {
    return [clampUnit(inst.surface.diffuse[0]), clampUnit(inst.surface.diffuse[1]), clampUnit(inst.surface.diffuse[2])]
  }
  const prim = inst.primitive
  if ((prim.kind === 'triangles' || prim.kind === 'lines') && prim.colors !== undefined && vertexIndices.length > 0) {
    let r = 0
    let g = 0
    let b = 0
    let count = 0
    for (const idx of vertexIndices) {
      const c = prim.colors[idx]
      if (c !== undefined) {
        r += clampUnit(c[0])
        g += clampUnit(c[1])
        b += clampUnit(c[2])
        count++
      }
    }
    if (count > 0) return [r / count, g / count, b / count]
  }
  if (prim.kind === 'triangles' && prim.surfaces !== undefined && vertexIndices.length > 0) {
    const s = prim.surfaces[vertexIndices[0]!]
    if (s !== undefined) return [clampUnit(s.diffuse[0]), clampUnit(s.diffuse[1]), clampUnit(s.diffuse[2])]
  }
  return undefined
}

/**
 * Converts a decoded 3D PDF scene (`U3D` from `decodeU3dScene`, `PRC` from `decodePrcScene`,
 * or `PdfImporter.open(pdf).importAnnotations(page)[i].threeDimensional.scene`) into a 3D `StepDocument`.
 */
export function stepFromPdf3DScene(scene: Pdf3DDecodedScene, options: StepFromPdf3DOptions = {}): StepDocument {
  const schema: StepSchema = options.schema ?? 'AP242'
  const units: StepLengthUnit = options.units ?? 'mm'
  const sceneUnitsInMeters = scene.format === 'U3D' ? scene.header.unitsInMeters : scene.unitsInMeters
  const scale =
    options.scale ??
    (sceneUnitsInMeters !== null && sceneUnitsInMeters > 0 && Number.isFinite(sceneUnitsInMeters)
      ? (sceneUnitsInMeters * 1000) / unitLengthInMm(units)
      : 1)

  const repMode: 'mesh' | 'faceted-brep' =
    options.representation ?? (schema === 'AP242' ? 'mesh' : 'faceted-brep')

  const instances = expandPdf3DInstances(scene)
  const shapes: StepShapeDef[] = []
  const wireGroups = new Map<string, { color?: StepColor; curves: StepCurveDef[] }>()

  for (let instIdx = 0; instIdx < instances.length; instIdx++) {
    const inst = instances[instIdx]!
    const prim = inst.primitive

    if (prim.kind === 'triangles') {
      const worldPts = prim.positions.map(p => transformPdf3DPoint(inst.matrix, p, scale))
      const flipWinding = matrix3x3Determinant(inst.matrix) < 0

      // Group triangles by quantized RGB color so per-face / per-part colors are preserved in STEP
      const colorBuckets = new Map<string, { color?: StepColor; tris: [number, number, number][] }>()
      for (let i = 0; i + 2 < prim.indices.length; i += 3) {
        const ia = prim.indices[i]!
        const ib = flipWinding ? prim.indices[i + 2]! : prim.indices[i + 1]!
        const ic = flipWinding ? prim.indices[i + 1]! : prim.indices[i + 2]!
        const pa = worldPts[ia]
        const pb = worldPts[ib]
        const pc = worldPts[ic]
        if (pa === undefined || pb === undefined || pc === undefined) continue
        const abx = pb[0] - pa[0]
        const aby = pb[1] - pa[1]
        const abz = pb[2] - pa[2]
        const acx = pc[0] - pa[0]
        const acy = pc[1] - pa[1]
        const acz = pc[2] - pa[2]
        const area2 = Math.hypot(
          aby * acz - abz * acy,
          abz * acx - abx * acz,
          abx * acy - aby * acx,
        )
        if (!(area2 > 1e-12)) continue

        const rgb = resolveInstanceRgb(inst, [ia, ib, ic])
        const key = rgb !== undefined ? colorKey(rgb) : 'default'
        let bucket = colorBuckets.get(key)
        if (bucket === undefined) {
          bucket = { ...(rgb !== undefined ? { color: rgb } : {}), tris: [] }
          colorBuckets.set(key, bucket)
        }
        bucket.tris.push([ia, ib, ic])
      }

      let bucketIdx = 0
      for (const bucket of colorBuckets.values()) {
        if (bucket.tris.length === 0) continue
        // Deduplicate vertices within 1e-7 so unindexed U3D triangle soups weld into a clean topological mesh
        const vertices: StepVec3[] = []
        const weldMap = new Map<string, number>()
        const weldedTris: [number, number, number][] = []
        const weldVertex = (pt: [number, number, number]): number => {
          const key = `${Math.round(pt[0] * 1e6)}_${Math.round(pt[1] * 1e6)}_${Math.round(pt[2] * 1e6)}`
          const found = weldMap.get(key)
          if (found !== undefined) return found
          const idx = vertices.length
          vertices.push(pt)
          weldMap.set(key, idx)
          return idx
        }
        for (const [ia, ib, ic] of bucket.tris) {
          const wa = weldVertex(worldPts[ia]!)
          const wb = weldVertex(worldPts[ib]!)
          const wc = weldVertex(worldPts[ic]!)
          if (wa === wb || wb === wc || wc === wa) continue
          weldedTris.push([wa, wb, wc])
        }
        if (weldedTris.length === 0) continue

        const shapeName =
          colorBuckets.size > 1 ? `${inst.nodeName}_${++bucketIdx}` : inst.nodeName || `Mesh_${instIdx + 1}`
        if (repMode === 'mesh') {
          shapes.push({
            type: 'mesh',
            name: shapeName,
            vertices,
            triangles: weldedTris,
            ...(bucket.color !== undefined ? { color: bucket.color } : {}),
          })
        } else {
          shapes.push({
            type: 'faceted-brep',
            name: shapeName,
            vertices,
            faces: weldedTris.map(t => ({ outer: t })),
            ...(bucket.color !== undefined ? { color: bucket.color } : {}),
          })
        }
      }
    } else if (prim.kind === 'lines') {
      const worldPts = prim.positions.map(p => transformPdf3DPoint(inst.matrix, p, scale))
      for (let i = 0; i + 1 < prim.indices.length; i += 2) {
        const ia = prim.indices[i]!
        const ib = prim.indices[i + 1]!
        const pa = worldPts[ia]
        const pb = worldPts[ib]
        if (pa === undefined || pb === undefined) continue
        if (Math.hypot(pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]) <= 1e-12) continue
        const rgb = resolveInstanceRgb(inst, [ia, ib])
        const key = rgb !== undefined ? colorKey(rgb) : 'default'
        let group = wireGroups.get(key)
        if (group === undefined) {
          group = { ...(rgb !== undefined ? { color: rgb } : {}), curves: [] }
          wireGroups.set(key, group)
        }
        group.curves.push({ type: 'line', start: pa, end: pb })
      }
    }
  }

  let wireIdx = 0
  for (const wg of wireGroups.values()) {
    if (wg.curves.length === 0) continue
    shapes.push({
      type: 'wireframe',
      name: `Curves_${++wireIdx}`,
      curves: wg.curves,
      ...(wg.color !== undefined ? { color: wg.color } : {}),
    })
  }

  const createOpts: StepCreateOptions = {
    name: options.name ?? 'pdf3d_import',
    schema,
    units,
    shapes,
    ...(options.author !== undefined ? { author: options.author } : {}),
    ...(options.organization !== undefined ? { organization: options.organization } : {}),
    ...(options.description !== undefined ? { description: options.description } : {}),
  }
  return createStep(createOpts)
}
