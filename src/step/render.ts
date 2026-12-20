import type { RenderNode, RenderPage, RenderPath, RenderRect } from '../types/render.js'
import {
  extractStepModel,
  type StepColor,
  type StepMesh,
  type StepModel,
  type StepTessellationOptions,
} from './geometry.js'
import type { StepDocument, StepVec2, StepVec3 } from './values.js'

export type StepPresetView =
  | 'front'
  | 'back'
  | 'left'
  | 'right'
  | 'top'
  | 'bottom'
  | 'isometric'
  | 'dimetric'

export type StepRenderStyle = 'shaded-edges' | 'shaded' | 'wireframe' | 'hidden-line' | 'silhouette'

export interface StepCameraOptions {
  /** Preset view direction (default `'isometric'`). Ignored when explicit `viewDirection` is supplied. */
  view?: StepPresetView
  /** Vector pointing from the model center toward the camera eye. */
  viewDirection?: StepVec3
  /** World up vector (default `[0, 0, 1]` for Z-up views, `[0, 1, 0]` when looking along ±Z). */
  upDirection?: StepVec3
  projection?: 'orthographic' | 'perspective'
  /** Vertical field of view in degrees when `projection === 'perspective'` (default `35`). */
  fovDegrees?: number
}

export interface StepProjectionOptions extends StepCameraOptions {
  x?: number
  y?: number
  width?: number
  height?: number
  padding?: number
  /** Cull back-facing triangles on closed solids (default `false` so open shells remain two-sided). */
  cullBackfaces?: boolean
  /** Default base sRGB color `[r, g, b]` in `0..1` for unstyled parts (default `[0.76, 0.80, 0.85]`). */
  defaultColor?: StepColor
  /** Directional light vector in camera space `[right, up, towardEye]` (default `[0.45, 0.6, 0.75]`). */
  lightDirection?: StepVec3
  /** Ambient light intensity in `0..1` (default `0.38`). */
  ambient?: number
  /** Analytically clip 3D edge segments occluded behind opaque triangles (default `false`; enabled automatically by `renderStepToNodes` for `'shaded-edges'` and `'hidden-line'`). */
  hideOccludedEdges?: boolean
}

export interface StepProjectedTriangle {
  points: [StepVec2, StepVec2, StepVec2]
  depth: number
  fill: string
  frontFacing: boolean
}

export interface StepProjectedPolyline {
  points: StepVec2[]
  depth: number
  stroke: string
}

export interface StepProjection {
  width: number
  height: number
  scale: number
  triangles: StepProjectedTriangle[]
  polylines: StepProjectedPolyline[]
}

export interface StepRenderOptions extends StepProjectionOptions {
  style?: StepRenderStyle
  background?: string
  edgeColor?: string
  edgeWidth?: number
  /** Flat fill color used when `style === 'silhouette'` (default `'#b0b4ba'`). */
  silhouetteColor?: string
  tessellation?: StepTessellationOptions
}

function vSub(a: StepVec3, b: StepVec3): [number, number, number] {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

function vDot(a: StepVec3, b: StepVec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

function vCross(a: StepVec3, b: StepVec3): [number, number, number] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ]
}

function vNorm(a: StepVec3, fallback: StepVec3 = [0, 0, 1]): [number, number, number] {
  const len = Math.hypot(a[0], a[1], a[2])
  return len > 1e-15 ? [a[0] / len, a[1] / len, a[2] / len] : [fallback[0], fallback[1], fallback[2]]
}

function presetCameraAxes(view: StepPresetView): { dir: [number, number, number]; up: [number, number, number] } {
  switch (view) {
    case 'front':
      return { dir: [0, -1, 0], up: [0, 0, 1] }
    case 'back':
      return { dir: [0, 1, 0], up: [0, 0, 1] }
    case 'right':
      return { dir: [1, 0, 0], up: [0, 0, 1] }
    case 'left':
      return { dir: [-1, 0, 0], up: [0, 0, 1] }
    case 'top':
      return { dir: [0, 0, 1], up: [0, 1, 0] }
    case 'bottom':
      return { dir: [0, 0, -1], up: [0, -1, 0] }
    case 'dimetric':
      return { dir: vNorm([0.35, -0.9, 0.35]), up: [0, 0, 1] }
    case 'isometric':
    default:
      return { dir: vNorm([1, -1, 1]), up: [0, 0, 1] }
  }
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (x: number): string =>
    Math.min(255, Math.max(0, Math.round(x * 255)))
      .toString(16)
      .padStart(2, '0')
  return '#' + clamp(r) + clamp(g) + clamp(b)
}

function resolveFaceColorLookup(mesh: StepMesh, defaultColor: StepColor): (triIndex: number) => StepColor {
  const base = mesh.color ?? defaultColor
  if (mesh.faces.length === 0) return () => base
  // Binary search over sorted `triangleStart` ranges.
  const groups = mesh.faces
  return (triIndex: number): StepColor => {
    let lo = 0
    let hi = groups.length - 1
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      const g = groups[mid]!
      if (triIndex < g.triangleStart) hi = mid - 1
      else if (triIndex >= g.triangleStart + g.triangleCount) lo = mid + 1
      else return g.color ?? base
    }
    return base
  }
}

interface OccluderTriangle2D {
  // CCW 2D camera-plane coordinates + screen-linear depth metric `d` (larger = closer to camera eye)
  x0: number
  y0: number
  d0: number
  x1: number
  y1: number
  d1: number
  x2: number
  y2: number
  d2: number
  area2: number
  minX: number
  maxX: number
  minY: number
  maxY: number
  maxD: number
}

function subtractInterval(
  intervals: [number, number][],
  occ0: number,
  occ1: number,
): [number, number][] {
  if (occ1 <= occ0 + 1e-6) return intervals
  const out: [number, number][] = []
  for (const [a, b] of intervals) {
    if (occ1 <= a + 1e-6 || occ0 >= b - 1e-6) {
      out.push([a, b])
    } else {
      if (occ0 > a + 1e-6) out.push([a, occ0])
      if (occ1 < b - 1e-6) out.push([occ1, b])
    }
  }
  return out
}

function clipSegmentAgainstOccluders(
  ax: number,
  ay: number,
  ad: number,
  bx: number,
  by: number,
  bd: number,
  candidates: readonly OccluderTriangle2D[],
  depthTol: number,
): [number, number][] {
  let visible: [number, number][] = [[0, 1]]
  const dx = bx - ax
  const dy = by - ay
  const dd = bd - ad
  const segMinX = Math.min(ax, bx)
  const segMaxX = Math.max(ax, bx)
  const segMinY = Math.min(ay, by)
  const segMaxY = Math.max(ay, by)
  const segMinD = Math.min(ad, bd)

  for (let i = 0; i < candidates.length && visible.length > 0; i++) {
    const tri = candidates[i]!
    if (tri.maxD <= segMinD + depthTol) continue
    if (tri.maxX < segMinX || tri.minX > segMaxX || tri.maxY < segMinY || tri.minY > segMaxY) continue

    // Barycentric edge functions f0, f1, f2 >= 0 (sum = tri.area2 > 0)
    const e0x = tri.x2 - tri.x1, e0y = tri.y2 - tri.y1
    const e1x = tri.x0 - tri.x2, e1y = tri.y0 - tri.y2
    const e2x = tri.x1 - tri.x0, e2y = tri.y1 - tri.y0

    const f0A = e0x * (ay - tri.y1) - e0y * (ax - tri.x1)
    const f0B = e0x * (by - tri.y1) - e0y * (bx - tri.x1)
    const f1A = e1x * (ay - tri.y2) - e1y * (ax - tri.x2)
    const f1B = e1x * (by - tri.y2) - e1y * (bx - tri.x2)
    const f2A = e2x * (ay - tri.y0) - e2y * (ax - tri.x0)
    const f2B = e2x * (by - tri.y0) - e2y * (bx - tri.x0)

    let sEnter = 0
    let sExit = 1
    const clipHalf = (fa: number, fb: number): boolean => {
      const df = fb - fa
      if (Math.abs(df) <= 1e-14) return fa >= 0
      const r = -fa / df
      if (df > 0) {
        if (r > sEnter) sEnter = r
      } else {
        if (r < sExit) sExit = r
      }
      return sEnter < sExit - 1e-6
    }
    if (!clipHalf(f0A, f0B) || !clipHalf(f1A, f1B) || !clipHalf(f2A, f2B)) continue

    const evalRawDelta = (s: number): number => {
      const f0 = f0A + (f0B - f0A) * s
      const f1 = f1A + (f1B - f1A) * s
      const f2 = f2A + (f2B - f2A) * s
      const dTri = (f0 * tri.d0 + f1 * tri.d1 + f2 * tri.d2) / tri.area2
      const dSeg = ad + dd * s
      return dTri - dSeg
    }

    const rawEnter = evalRawDelta(sEnter)
    const rawExit = evalRawDelta(sExit)
    // Ignore coplanar / shared-face triangles within chordal tolerance `depthTol`;
    // once confirmed as a genuine front occluder, clip at the exact plane intersection `rawDelta = 0` so shared corner vertices leave zero stubs.
    if (Math.max(rawEnter, rawExit) <= depthTol) continue
    if (rawEnter >= -1e-7 && rawExit >= -1e-7) {
      visible = subtractInterval(visible, sEnter, sExit)
    } else if (rawEnter > 0) {
      const sCross = sEnter + (sExit - sEnter) * (rawEnter / (rawEnter - rawExit))
      visible = subtractInterval(visible, sEnter, sCross)
    } else if (rawExit > 0) {
      const sCross = sEnter + (sExit - sEnter) * (-rawEnter / (rawExit - rawEnter))
      visible = subtractInterval(visible, sCross, sExit)
    }

    void dx
    void dy
  }

  return visible
}

/**
 * Project a 3D `StepModel` into 2D viewport coordinates (in `pt`), depth-sorting shaded triangles and 3D edges.
 */
export function projectStepModel(model: StepModel, options: StepProjectionOptions = {}): StepProjection {
  const offsetX = options.x ?? 0
  const offsetY = options.y ?? 0
  const width = options.width ?? 540
  const height = options.height ?? 400
  const padding = Math.max(0, options.padding ?? 24)
  if (!(width > 0 && height > 0)) throw new RangeError('STEP projection viewport dimensions must be positive')

  const preset = presetCameraAxes(options.view ?? 'isometric')
  const forwardToEye = options.viewDirection ? vNorm(options.viewDirection, preset.dir) : preset.dir
  let rawUp = options.upDirection ? vNorm(options.upDirection, preset.up) : preset.up
  if (Math.abs(vDot(forwardToEye, rawUp)) > 0.999) {
    rawUp = Math.abs(forwardToEye[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0]
  }
  const camRight = vNorm(vCross(rawUp, forwardToEye), [1, 0, 0])
  const camUp = vNorm(vCross(forwardToEye, camRight), [0, 1, 0])

  const bMin = model.bounds.min
  const bMax = model.bounds.max
  const center: [number, number, number] = [
    0.5 * (bMin[0] + bMax[0]),
    0.5 * (bMin[1] + bMax[1]),
    0.5 * (bMin[2] + bMax[2]),
  ]
  const radius = Math.max(1e-3, 0.5 * Math.hypot(bMax[0] - bMin[0], bMax[1] - bMin[1], bMax[2] - bMin[2]))
  const isPerspective = options.projection === 'perspective'
  const fovRad = ((options.fovDegrees ?? 35) * Math.PI) / 180
  const camDist = radius / Math.max(0.1, Math.sin(0.5 * fovRad))

  const toCamera = (p: StepVec3): [number, number, number] => {
    const rel = vSub(p, center)
    const cx = vDot(rel, camRight)
    const cy = vDot(rel, camUp)
    const cz = vDot(rel, forwardToEye)
    if (!isPerspective) return [cx, cy, cz]
    const dist = Math.max(1e-3, camDist - cz)
    const persp = camDist / dist
    return [cx * persp, cy * persp, cz]
  }

  // First pass: measure projected 2D bounding box in camera plane.
  let min2X = Infinity
  let max2X = -Infinity
  let min2Y = Infinity
  let max2Y = -Infinity
  const visitCamPoint = (p: StepVec3): void => {
    const [cx, cy] = toCamera(p)
    if (cx < min2X) min2X = cx
    if (cx > max2X) max2X = cx
    if (cy < min2Y) min2Y = cy
    if (cy > max2Y) max2Y = cy
  }

  for (const mesh of model.meshes) {
    const pos = mesh.positions
    for (let i = 0; i < pos.length; i += 3) {
      visitCamPoint([pos[i]!, pos[i + 1]!, pos[i + 2]!])
    }
  }
  for (const curve of model.curves) {
    for (const pt of curve.points) visitCamPoint(pt)
  }

  if (!Number.isFinite(min2X)) {
    return { width, height, scale: 1, triangles: [], polylines: [] }
  }

  const spanX = Math.max(1e-6, max2X - min2X)
  const spanY = Math.max(1e-6, max2Y - min2Y)
  const innerW = Math.max(1, width - 2 * padding)
  const innerH = Math.max(1, height - 2 * padding)
  const scale = Math.min(innerW / spanX, innerH / spanY)
  const mid2X = 0.5 * (min2X + max2X)
  const mid2Y = 0.5 * (min2Y + max2Y)
  const pageMidX = offsetX + 0.5 * width
  const pageMidY = offsetY + 0.5 * height

  const mapToPage = (camPt: [number, number, number]): StepVec2 => [
    pageMidX + (camPt[0] - mid2X) * scale,
    pageMidY - (camPt[1] - mid2Y) * scale,
  ]

  const defaultColor = options.defaultColor ?? [0.76, 0.8, 0.85]
  const lightCam = vNorm(options.lightDirection ?? [0.45, 0.6, 0.75])
  const ambient = Math.min(1, Math.max(0, options.ambient ?? 0.38))
  const diffuseWeight = 1 - ambient
  const cullBackfaces = options.cullBackfaces ?? false
  const hideOccludedEdges = options.hideOccludedEdges ?? false

  const linearDepth = (cz: number): number =>
    isPerspective ? 1 / Math.max(1e-3, camDist - cz) : cz

  const triangles: StepProjectedTriangle[] = []
  const polylines: StepProjectedPolyline[] = []
  const occluders: OccluderTriangle2D[] = []
  let minDepthMetric = Infinity
  let maxDepthMetric = -Infinity

  for (const mesh of model.meshes) {
    const pos = mesh.positions
    const norm = mesh.normals
    const idx = mesh.indices
    const colorOfTri = resolveFaceColorLookup(mesh, defaultColor)
    const triCount = Math.floor(idx.length / 3)

    for (let t = 0; t < triCount; t++) {
      const i0 = idx[3 * t]! * 3
      const i1 = idx[3 * t + 1]! * 3
      const i2 = idx[3 * t + 2]! * 3

      const c0 = toCamera([pos[i0]!, pos[i0 + 1]!, pos[i0 + 2]!])
      const c1 = toCamera([pos[i1]!, pos[i1 + 1]!, pos[i1 + 2]!])
      const c2 = toCamera([pos[i2]!, pos[i2 + 1]!, pos[i2 + 2]!])

      // Screen-space 2D signed area (before Y flip, positive means counter-clockwise facing camera +Z).
      const area2 = (c1[0] - c0[0]) * (c2[1] - c0[1]) - (c1[1] - c0[1]) * (c2[0] - c0[0])
      const frontFacing = area2 >= 0
      if (cullBackfaces && !frontFacing) continue

      if (hideOccludedEdges && Math.abs(area2) > 1e-12) {
        const d0 = linearDepth(c0[2])
        const d1 = linearDepth(c1[2])
        const d2 = linearDepth(c2[2])
        if (d0 < minDepthMetric) minDepthMetric = d0
        if (d1 < minDepthMetric) minDepthMetric = d1
        if (d2 < minDepthMetric) minDepthMetric = d2
        if (d0 > maxDepthMetric) maxDepthMetric = d0
        if (d1 > maxDepthMetric) maxDepthMetric = d1
        if (d2 > maxDepthMetric) maxDepthMetric = d2
        const ccw = area2 > 0
        occluders.push({
          x0: c0[0],
          y0: c0[1],
          d0,
          x1: ccw ? c1[0] : c2[0],
          y1: ccw ? c1[1] : c2[1],
          d1: ccw ? d1 : d2,
          x2: ccw ? c2[0] : c1[0],
          y2: ccw ? c2[1] : c1[1],
          d2: ccw ? d2 : d1,
          area2: Math.abs(area2),
          minX: Math.min(c0[0], c1[0], c2[0]),
          maxX: Math.max(c0[0], c1[0], c2[0]),
          minY: Math.min(c0[1], c1[1], c2[1]),
          maxY: Math.max(c0[1], c1[1], c2[1]),
          maxD: Math.max(d0, d1, d2),
        })
      }

      // Average vertex normal transformed into camera space `[camRight, camUp, forwardToEye]`.
      const wn: StepVec3 = [
        norm[i0]! + norm[i1]! + norm[i2]!,
        norm[i0 + 1]! + norm[i1 + 1]! + norm[i2 + 1]!,
        norm[i0 + 2]! + norm[i1 + 2]! + norm[i2 + 2]!,
      ]
      let cn = vNorm([vDot(wn, camRight), vDot(wn, camUp), vDot(wn, forwardToEye)])
      if (cn[2] < 0) cn = [-cn[0], -cn[1], -cn[2]]

      const ndotl = Math.max(0, vDot(cn, lightCam))
      const intensity = Math.min(1, ambient + diffuseWeight * ndotl)
      const baseColor = colorOfTri(t)
      const fill = rgbToHex(baseColor[0] * intensity, baseColor[1] * intensity, baseColor[2] * intensity)

      triangles.push({
        points: [mapToPage(c0), mapToPage(c1), mapToPage(c2)],
        depth: (c0[2] + c1[2] + c2[2]) / 3,
        fill,
        frontFacing,
      })
    }
  }

  // Build 32x32 2D spatial grid over camera XY when analytical hidden-line removal is enabled.
  const GRID_N = 32
  let gridBuckets: OccluderTriangle2D[][] | undefined
  const depthTol =
    Number.isFinite(minDepthMetric) && maxDepthMetric > minDepthMetric
      ? (maxDepthMetric - minDepthMetric) * 0.012
      : 1e-4

  const bucketIndex = (val: number, lo: number, span: number): number =>
    Math.min(GRID_N - 1, Math.max(0, Math.floor(((val - lo) / span) * GRID_N)))

  if (hideOccludedEdges && occluders.length > 0) {
    gridBuckets = Array.from({ length: GRID_N * GRID_N }, () => [])
    for (const tri of occluders) {
      const ix0 = bucketIndex(tri.minX, min2X, spanX)
      const ix1 = bucketIndex(tri.maxX, min2X, spanX)
      const iy0 = bucketIndex(tri.minY, min2Y, spanY)
      const iy1 = bucketIndex(tri.maxY, min2Y, spanY)
      for (let iy = iy0; iy <= iy1; iy++) {
        for (let ix = ix0; ix <= ix1; ix++) {
          gridBuckets[iy * GRID_N + ix]!.push(tri)
        }
      }
    }
  }

  const emitPolyline = (points3D: readonly StepVec3[], stroke: string): void => {
    if (points3D.length < 2) return
    const camPts = points3D.map(toCamera)
    if (!gridBuckets) {
      let zSum = 0
      const pts2: StepVec2[] = []
      for (const cp of camPts) {
        zSum += cp[2]
        pts2.push(mapToPage(cp))
      }
      polylines.push({ points: pts2, depth: zSum / camPts.length, stroke })
      return
    }

    // Clip each segment analytically against candidate occluder triangles and chain contiguous visible pieces.
    let activeChain: StepVec2[] = []
    let activeZSum = 0

    const flushChain = (): void => {
      if (activeChain.length >= 2) {
        polylines.push({
          points: activeChain,
          depth: activeZSum / activeChain.length,
          stroke,
        })
      }
      activeChain = []
      activeZSum = 0
    }

    for (let i = 0; i + 1 < camPts.length; i++) {
      const a = camPts[i]!
      const b = camPts[i + 1]!
      const ad = linearDepth(a[2])
      const bd = linearDepth(b[2])

      const ix0 = bucketIndex(Math.min(a[0], b[0]), min2X, spanX)
      const ix1 = bucketIndex(Math.max(a[0], b[0]), min2X, spanX)
      const iy0 = bucketIndex(Math.min(a[1], b[1]), min2Y, spanY)
      const iy1 = bucketIndex(Math.max(a[1], b[1]), min2Y, spanY)
      const candidates: OccluderTriangle2D[] = []
      const seen = new Set<OccluderTriangle2D>()
      for (let iy = iy0; iy <= iy1; iy++) {
        for (let ix = ix0; ix <= ix1; ix++) {
          for (const tri of gridBuckets[iy * GRID_N + ix]!) {
            if (!seen.has(tri)) {
              seen.add(tri)
              candidates.push(tri)
            }
          }
        }
      }

      const vis = clipSegmentAgainstOccluders(a[0], a[1], ad, b[0], b[1], bd, candidates, depthTol)
      if (vis.length === 0) {
        flushChain()
        continue
      }

      for (const [s0, s1] of vis) {
        const pStartCam: [number, number, number] = [
          a[0] + (b[0] - a[0]) * s0,
          a[1] + (b[1] - a[1]) * s0,
          a[2] + (b[2] - a[2]) * s0,
        ]
        const pEndCam: [number, number, number] = [
          a[0] + (b[0] - a[0]) * s1,
          a[1] + (b[1] - a[1]) * s1,
          a[2] + (b[2] - a[2]) * s1,
        ]
        const pStart2 = mapToPage(pStartCam)
        const pEnd2 = mapToPage(pEndCam)
        if (s0 > 1e-5 || activeChain.length === 0) {
          flushChain()
          activeChain = [pStart2, pEnd2]
          activeZSum = pStartCam[2] + pEndCam[2]
        } else {
          activeChain.push(pEnd2)
          activeZSum += pEndCam[2]
        }
        if (s1 < 1 - 1e-5) {
          flushChain()
        }
      }
    }
    flushChain()
  }

  for (const mesh of model.meshes) {
    for (const edge of mesh.edges) {
      const stroke = edge.color ? '#1e293b' : '#1e293b'
      emitPolyline(edge.points, stroke)
    }
  }

  for (const curve of model.curves) {
    const stroke = curve.color ? rgbToHex(curve.color[0], curve.color[1], curve.color[2]) : '#1e293b'
    emitPolyline(curve.points, stroke)
  }

  // Painter's algorithm: back-to-front by camera-space Z depth.
  triangles.sort((a, b) => a.depth - b.depth)
  polylines.sort((a, b) => a.depth - b.depth)

  return { width, height, scale, triangles, polylines }
}

function isStepDocument(source: StepDocument | StepModel): source is StepDocument {
  return 'dataSections' in source && Array.isArray(source.dataSections)
}

/**
 * Convert a 3D `StepDocument` or `StepModel` directly into `tsreport-core` `RenderNode[]`
 * ready for `PdfBackend`, `SvgBackend`, or `CanvasBackend`.
 */
export function renderStepToNodes(source: StepDocument | StepModel, options: StepRenderOptions = {}): RenderNode[] {
  const model = isStepDocument(source) ? extractStepModel(source, options.tessellation) : source
  const style = options.style ?? 'shaded-edges'
  const proj = projectStepModel(model, {
    ...options,
    hideOccludedEdges: options.hideOccludedEdges ?? (style === 'shaded-edges' || style === 'hidden-line'),
  })
  const nodes: RenderNode[] = []

  if (options.background) {
    const bg: RenderRect = {
      type: 'rect',
      x: options.x ?? 0,
      y: options.y ?? 0,
      width: proj.width,
      height: proj.height,
      fill: options.background,
    }
    nodes.push(bg)
  }

  if (style !== 'wireframe' && style !== 'hidden-line' && proj.triangles.length > 0) {
    const silhouetteColor = options.silhouetteColor ?? '#b0b4ba'
    // Batch consecutive triangles sharing the same fill color into a single RenderPath.
    let currentColor = ''
    let cmds: number[] = []
    let coords: number[] = []

    const flushBatch = (): void => {
      if (cmds.length === 0) return
      const pathNode: RenderPath = {
        type: 'path',
        commands: new Uint8Array(cmds),
        coords: new Float32Array(coords),
        fill: currentColor,
        stroke: currentColor,
        strokeWidth: 0.25,
        strokeLinejoin: 'round',
      }
      nodes.push(pathNode)
      cmds = []
      coords = []
    }

    for (const tri of proj.triangles) {
      const color = style === 'silhouette' ? silhouetteColor : tri.fill
      if (color !== currentColor) {
        flushBatch()
        currentColor = color
      }
      const [p0, p1, p2] = tri.points
      cmds.push(0, 1, 1, 3) // MoveTo, LineTo, LineTo, Close
      coords.push(p0[0], p0[1], p1[0], p1[1], p2[0], p2[1])
    }
    flushBatch()
  }

  if ((style === 'wireframe' || style === 'hidden-line' || style === 'shaded-edges') && proj.polylines.length > 0) {
    const edgeOverride = options.edgeColor
    const edgeWidth = options.edgeWidth ?? (style === 'wireframe' || style === 'hidden-line' ? 0.75 : 0.45)

    let currentStroke = ''
    let cmds: number[] = []
    let coords: number[] = []

    const flushStrokes = (): void => {
      if (cmds.length === 0) return
      const strokeNode: RenderPath = {
        type: 'path',
        commands: new Uint8Array(cmds),
        coords: new Float32Array(coords),
        stroke: currentStroke,
        strokeWidth: edgeWidth,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      }
      nodes.push(strokeNode)
      cmds = []
      coords = []
    }

    for (const line of proj.polylines) {
      if (line.points.length < 2) continue
      const stroke = edgeOverride ?? line.stroke
      if (stroke !== currentStroke) {
        flushStrokes()
        currentStroke = stroke
      }
      const first = line.points[0]!
      cmds.push(0)
      coords.push(first[0], first[1])
      for (let i = 1; i < line.points.length; i++) {
        const pt = line.points[i]!
        cmds.push(1)
        coords.push(pt[0], pt[1])
      }
    }
    flushStrokes()
  }

  return nodes
}

/**
 * Render a 3D `StepDocument` or `StepModel` into a standalone `RenderPage` (in `pt`)
 * that can be exported directly to PDF (`render({ pages: [page] }, pdfBackend); pdfBackend.toUint8Array()`),
 * SVG (`render({ pages: [page] }, svgBackend); svgBackend.getPages()`), or HTML5 Canvas (`CanvasBackend.renderPage(page, ctx)`).
 */
export function renderStepToPage(source: StepDocument | StepModel, options: StepRenderOptions = {}): RenderPage {
  const width = options.width ?? 540
  const height = options.height ?? 400
  return {
    width,
    height,
    children: renderStepToNodes(source, { ...options, x: 0, y: 0, width, height }),
  }
}
