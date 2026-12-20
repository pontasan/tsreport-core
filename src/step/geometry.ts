import { stepEntityMap, stepHeader, stepRecord, stepUnits, type StepUnits } from './document.js'
import {
  stepBoolean,
  stepNumber,
  stepNumberList,
  stepRefId,
  stepRefList,
  stepText,
  type StepDocument,
  type StepEntity,
  type StepSimpleRecord,
  type StepValue,
  type StepVec2,
  type StepVec3,
} from './values.js'

/** Normalized sRGB color with channels in `[0, 1]`. */
export type StepColor = readonly [number, number, number]

/** Column-major 4x4 affine transformation matrix. */
export type StepMat4 = readonly [
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
]

export interface StepBoundingBox {
  min: [number, number, number]
  max: [number, number, number]
}

export interface StepFaceGroup {
  faceId: number
  /** 0-based triangle index inside `mesh` (`indexOffset / 3`). */
  triangleStart: number
  /** Number of triangles belonging to this topological face. */
  triangleCount: number
  color?: StepColor
}

export interface StepMesh {
  name: string
  entityId: number
  /** Flat `[x0, y0, z0, x1, y1, z1, ...]` vertex coordinates (WebGL / WebGPU ready). */
  positions: Float32Array
  /** Flat `[nx0, ny0, nz0, ...]` unit vertex normals matching `positions`. */
  normals: Float32Array
  /** Flat `[i0, i1, i2, ...]` 0-based triangle vertex indices. */
  indices: Uint32Array
  color?: StepColor
  faces: StepFaceGroup[]
  /** 3D topological boundary edge polylines in model coordinates. */
  edges: StepPolyline3D[]
  bounds: StepBoundingBox
}

export interface StepPolyline3D {
  entityId?: number
  points: StepVec3[]
  color?: StepColor
}

export interface StepAssemblyNode {
  name: string
  productId?: number
  transform: StepMat4
  color?: StepColor
  meshIndices: number[]
  curveIndices: number[]
  children: StepAssemblyNode[]
}

export interface StepModel {
  name: string
  schemas: string[]
  units: StepUnits
  /** True when coordinates were scaled to millimeters (`options.normalizeToMm !== false`). */
  normalizedToMm: boolean
  meshes: StepMesh[]
  curves: StepPolyline3D[]
  roots: StepAssemblyNode[]
  bounds: StepBoundingBox
}

export interface StepTessellationOptions {
  /** Convert all coordinates into millimeters using each representation's unit context (default `true`). */
  normalizeToMm?: boolean
  /** Number of chord segments per full 360-degree revolution on curved edges and surfaces (default `32`). */
  angularSegments?: number
  /** Subdivision count per NURBS knot span (default `6`). */
  splineSegmentsPerSpan?: number
}

const IDENTITY_MAT4: StepMat4 = [
  1, 0, 0, 0,
  0, 1, 0, 0,
  0, 0, 1, 0,
  0, 0, 0, 1,
]

const PREDEFINED_COLORS: Readonly<Record<string, StepColor>> = {
  RED: [1, 0, 0],
  GREEN: [0, 1, 0],
  BLUE: [0, 0, 1],
  YELLOW: [1, 1, 0],
  MAGENTA: [1, 0, 1],
  CYAN: [0, 1, 1],
  WHITE: [1, 1, 1],
  BLACK: [0, 0, 0],
}

function vecAdd(a: StepVec3, b: StepVec3): [number, number, number] {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

function vecSub(a: StepVec3, b: StepVec3): [number, number, number] {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

function vecScale(a: StepVec3, s: number): [number, number, number] {
  return [a[0] * s, a[1] * s, a[2] * s]
}

function vecDot(a: StepVec3, b: StepVec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

function vecCross(a: StepVec3, b: StepVec3): [number, number, number] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ]
}

function vecLen(a: StepVec3): number {
  return Math.hypot(a[0], a[1], a[2])
}

function vecDist(a: StepVec3, b: StepVec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

function vecNorm(a: StepVec3, fallback: StepVec3 = [0, 0, 1]): [number, number, number] {
  const len = vecLen(a)
  return len > 1e-15 ? [a[0] / len, a[1] / len, a[2] / len] : [fallback[0], fallback[1], fallback[2]]
}

function fallbackPerp(z: StepVec3): [number, number, number] {
  const candidate: StepVec3 = Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]
  return vecNorm(vecCross(z, candidate), [1, 0, 0])
}

function matMul(a: StepMat4, b: StepMat4): StepMat4 {
  const out = new Array<number>(16).fill(0)
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      out[col * 4 + row] =
        a[0 * 4 + row]! * b[col * 4 + 0]! +
        a[1 * 4 + row]! * b[col * 4 + 1]! +
        a[2 * 4 + row]! * b[col * 4 + 2]! +
        a[3 * 4 + row]! * b[col * 4 + 3]!
    }
  }
  return out as unknown as StepMat4
}

function matScale(s: number): StepMat4 {
  return [
    s, 0, 0, 0,
    0, s, 0, 0,
    0, 0, s, 0,
    0, 0, 0, 1,
  ]
}

function matFromFrame(origin: StepVec3, x: StepVec3, y: StepVec3, z: StepVec3): StepMat4 {
  return [
    x[0], x[1], x[2], 0,
    y[0], y[1], y[2], 0,
    z[0], z[1], z[2], 0,
    origin[0], origin[1], origin[2], 1,
  ]
}

function matRigidInverse(m: StepMat4): StepMat4 {
  // Inverse of [R t; 0 1] where R has orthogonal columns (possibly uniformly scaled).
  const sx2 = m[0] * m[0] + m[1] * m[1] + m[2] * m[2] || 1
  const sy2 = m[4] * m[4] + m[5] * m[5] + m[6] * m[6] || 1
  const sz2 = m[8] * m[8] + m[9] * m[9] + m[10] * m[10] || 1
  const r00 = m[0] / sx2, r01 = m[1] / sx2, r02 = m[2] / sx2
  const r10 = m[4] / sy2, r11 = m[5] / sy2, r12 = m[6] / sy2
  const r20 = m[8] / sz2, r21 = m[9] / sz2, r22 = m[10] / sz2
  const tx = m[12], ty = m[13], tz = m[14]
  return [
    r00, r10, r20, 0,
    r01, r11, r21, 0,
    r02, r12, r22, 0,
    -(r00 * tx + r01 * ty + r02 * tz),
    -(r10 * tx + r11 * ty + r12 * tz),
    -(r20 * tx + r21 * ty + r22 * tz),
    1,
  ]
}

function matDet3(m: StepMat4): number {
  return (
    m[0] * (m[5] * m[10] - m[6] * m[9]) -
    m[4] * (m[1] * m[10] - m[2] * m[9]) +
    m[8] * (m[1] * m[6] - m[2] * m[5])
  )
}

function transformPoint(m: StepMat4, p: StepVec3): [number, number, number] {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ]
}

function transformDirection(m: StepMat4, d: StepVec3): [number, number, number] {
  return vecNorm([
    m[0] * d[0] + m[4] * d[1] + m[8] * d[2],
    m[1] * d[0] + m[5] * d[1] + m[9] * d[2],
    m[2] * d[0] + m[6] * d[1] + m[10] * d[2],
  ])
}

function emptyBounds(): StepBoundingBox {
  return {
    min: [Infinity, Infinity, Infinity],
    max: [-Infinity, -Infinity, -Infinity],
  }
}

function expandBounds(box: StepBoundingBox, p: StepVec3): void {
  if (p[0] < box.min[0]) box.min[0] = p[0]
  if (p[1] < box.min[1]) box.min[1] = p[1]
  if (p[2] < box.min[2]) box.min[2] = p[2]
  if (p[0] > box.max[0]) box.max[0] = p[0]
  if (p[1] > box.max[1]) box.max[1] = p[1]
  if (p[2] > box.max[2]) box.max[2] = p[2]
}

function finalizeBounds(box: StepBoundingBox): StepBoundingBox {
  if (!Number.isFinite(box.min[0])) {
    return { min: [0, 0, 0], max: [0, 0, 0] }
  }
  return box
}

interface AxisFrame3D {
  origin: [number, number, number]
  x: [number, number, number]
  y: [number, number, number]
  z: [number, number, number]
}

interface AxisFrame2D {
  origin: [number, number]
  x: [number, number]
  y: [number, number]
}

interface UnitContext {
  lengthScale: number
  angleScale: number
}

// Cox-de Boor basis evaluation for clamped and periodic B-splines / NURBS.
function bsplineBasis(degree: number, knots: readonly number[], t: number, count: number): number[] {
  const m = knots.length - 1
  const tMin = knots[degree]!
  const tMax = knots[m - degree]!
  const u = Math.min(tMax, Math.max(tMin, t))

  // Locate knot span index `span` in `[degree, count - 1]`.
  let span = degree
  if (u >= tMax - 1e-14) {
    span = count - 1
    while (span > degree && Math.abs(knots[span]! - knots[span + 1]!) < 1e-15) span--
  } else {
    let low = degree
    let high = count
    let mid = (low + high) >> 1
    while (u < knots[mid]! || u >= knots[mid + 1]!) {
      if (u < knots[mid]!) high = mid
      else low = mid
      mid = (low + high) >> 1
      if (low >= high - 1) {
        mid = low
        break
      }
    }
    span = mid
  }

  const N = new Array<number>(degree + 1).fill(0)
  const left = new Array<number>(degree + 1).fill(0)
  const right = new Array<number>(degree + 1).fill(0)
  N[0] = 1
  for (let j = 1; j <= degree; j++) {
    left[j] = u - knots[span + 1 - j]!
    right[j] = knots[span + j]! - u
    let saved = 0
    for (let r = 0; r < j; r++) {
      const denom = right[r + 1]! + left[j - r]!
      const temp = Math.abs(denom) > 1e-16 ? N[r]! / denom : 0
      N[r] = saved + right[r + 1]! * temp
      saved = left[j - r]! * temp
    }
    N[j] = saved
  }

  const full = new Array<number>(count).fill(0)
  for (let j = 0; j <= degree; j++) {
    const idx = span - degree + j
    if (idx >= 0 && idx < count) full[idx] = N[j]!
  }
  return full
}

function buildKnotVector(
  record: StepSimpleRecord | undefined,
  entity: StepEntity,
  degree: number,
  ctrlCount: number,
  multParamIdx: number,
  knotParamIdx: number,
): number[] {
  if (record) {
    const mults = stepNumberList(record.parameters[multParamIdx])
    const vals = stepNumberList(record.parameters[knotParamIdx])
    if (mults && vals && mults.length === vals.length) {
      const flat: number[] = []
      for (let i = 0; i < vals.length; i++) {
        const m = Math.max(1, Math.round(mults[i]!))
        for (let k = 0; k < m; k++) flat.push(vals[i]!)
      }
      if (flat.length === ctrlCount + degree + 1) return flat
      // Periodic B-splines in STEP sometimes omit or include 2 end knots; adjust symmetrically if needed.
      if (flat.length > ctrlCount + degree + 1) {
        const trim = Math.floor((flat.length - (ctrlCount + degree + 1)) / 2)
        return flat.slice(trim, trim + ctrlCount + degree + 1)
      }
    }
  }
  // Implicit knot vectors defined by ISO 10303-42 subtypes.
  const isUniform = entity.records.some(r => r.typeName === 'UNIFORM_CURVE' || r.typeName === 'UNIFORM_SURFACE')
  if (isUniform) {
    const flat: number[] = []
    for (let i = 0; i < ctrlCount + degree + 1; i++) flat.push(i - degree)
    return flat
  }
  // BEZIER_* and QUASI_UNIFORM_* share clamped endpoints of multiplicity `degree + 1` and single interior knots.
  const spans = Math.max(1, ctrlCount - degree)
  const flat: number[] = []
  for (let k = 0; k <= degree; k++) flat.push(0)
  for (let s = 1; s < spans; s++) flat.push(s)
  for (let k = 0; k <= degree; k++) flat.push(spans)
  return flat
}

// ---------------------------------------------------------------------------
// 2D Polygon with Holes Triangulation + Conforming UV Subdivision
// ---------------------------------------------------------------------------

function signedArea2D(ring: readonly StepVec2[]): number {
  let area = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    area += a[0] * b[1] - b[0] * a[1]
  }
  return 0.5 * area
}

function cleanRing2D(points: readonly StepVec2[], eps?: number): StepVec2[] {
  let tolerance = eps
  if (tolerance === undefined) {
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity
    for (const p of points) {
      if (p[0] < minU) minU = p[0]
      if (p[0] > maxU) maxU = p[0]
      if (p[1] < minV) minV = p[1]
      if (p[1] > maxV) maxV = p[1]
    }
    const span = Math.hypot(maxU - minU, maxV - minV)
    tolerance = Math.max(1e-9, span * 1e-6)
  }
  const out: StepVec2[] = []
  for (const p of points) {
    const prev = out[out.length - 1]
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > tolerance) {
      out.push(p)
    }
  }
  if (out.length > 1) {
    const first = out[0]!
    const last = out[out.length - 1]!
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= tolerance) out.pop()
  }
  return out
}

function cross2D(a: StepVec2, b: StepVec2, c: StepVec2): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
}

function pointInTriangle2D(p: StepVec2, a: StepVec2, b: StepVec2, c: StepVec2): boolean {
  const c1 = cross2D(a, b, p)
  const c2 = cross2D(b, c, p)
  const c3 = cross2D(c, a, p)
  return c1 >= -1e-11 && c2 >= -1e-11 && c3 >= -1e-11
}

function pointInRing2D(p: StepVec2, ring: readonly StepVec2[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const pi = ring[i]!
    const pj = ring[j]!
    if (pi[1] > p[1] !== pj[1] > p[1] && p[0] < ((pj[0] - pi[0]) * (p[1] - pi[1])) / (pj[1] - pi[1]) + pi[0]) {
      inside = !inside
    }
  }
  return inside
}

/**
 * Bridge inner CW hole loops into a CCW outer polygon using horizontal visibility rays (Eberly's method).
 * Returns the merged vertex array and index list into that vertex array (repeating bridge vertices by index).
 */
function bridgeHoles2D(
  outerCCW: readonly StepVec2[],
  holesCW: readonly (readonly StepVec2[])[],
): { verts: StepVec2[]; loop: number[] } {
  const verts: StepVec2[] = [...outerCCW]
  let loop: number[] = outerCCW.map((_, idx) => idx)
  if (holesCW.length === 0) return { verts, loop }

  // Process holes sorted by their rightmost X coordinate descending.
  const sortedHoles = holesCW
    .map(ring => {
      let maxIdx = 0
      for (let i = 1; i < ring.length; i++) {
        if (ring[i]![0] > ring[maxIdx]![0]) maxIdx = i
      }
      return { ring, maxIdx, maxX: ring[maxIdx]![0] }
    })
    .sort((a, b) => b.maxX - a.maxX)

  for (const { ring, maxIdx } of sortedHoles) {
    if (ring.length < 3) continue
    const holeStart = verts.length
    for (const p of ring) verts.push(p)
    const mPt = ring[maxIdx]!
    const mx = mPt[0]
    const my = mPt[1]

    // Cast ray +X from mPt to intersect outer polygon edges.
    let bestT = Infinity
    let bestEdgePos = -1
    let intersectPt: StepVec2 = mPt
    for (let i = 0; i < loop.length; i++) {
      const a = verts[loop[i]!]!
      const b = verts[loop[(i + 1) % loop.length]!]!
      if ((a[1] > my && b[1] > my) || (a[1] < my && b[1] < my)) continue
      if (Math.abs(b[1] - a[1]) < 1e-13) {
        if (Math.abs(a[1] - my) < 1e-13) {
          const xHit = Math.max(a[0], b[0])
          if (xHit >= mx - 1e-11 && xHit - mx < bestT) {
            bestT = xHit - mx
            bestEdgePos = a[0] >= b[0] ? i : (i + 1) % loop.length
            intersectPt = [xHit, my]
          }
        }
        continue
      }
      // Require strictly one endpoint above or at `my` to avoid double-counting vertices.
      const yMin = Math.min(a[1], b[1])
      const yMax = Math.max(a[1], b[1])
      if (my < yMin || my > yMax) continue
      const s = (my - a[1]) / (b[1] - a[1])
      const xHit = a[0] + s * (b[0] - a[0])
      if (xHit >= mx - 1e-11 && xHit - mx < bestT) {
        bestT = xHit - mx
        bestEdgePos = a[0] >= b[0] ? i : (i + 1) % loop.length
        intersectPt = [xHit, my]
      }
    }

    if (bestEdgePos < 0) {
      // Fallback: nearest outer vertex.
      let bestDist = Infinity
      bestEdgePos = 0
      for (let i = 0; i < loop.length; i++) {
        const d = Math.hypot(verts[loop[i]!]![0] - mx, verts[loop[i]!]![1] - my)
        if (d < bestDist) {
          bestDist = d
          bestEdgePos = i
        }
      }
    } else {
      // Check if any reflex outer vertex lies strictly inside triangle (mPt, intersectPt, P) and pick the narrowest angle.
      const pPos = bestEdgePos
      const pPt = verts[loop[pPos]!]!
      let minTan = Infinity
      let chosenPos = pPos
      for (let i = 0; i < loop.length; i++) {
        const prev = verts[loop[(i - 1 + loop.length) % loop.length]!]!
        const cur = verts[loop[i]!]!
        const next = verts[loop[(i + 1) % loop.length]!]!
        if (cross2D(prev, cur, next) >= 0) continue // convex
        const triA = mPt
        const triB = pPt[1] >= my ? intersectPt : pPt
        const triC = pPt[1] >= my ? pPt : intersectPt
        if (pointInTriangle2D(cur, triA, triB, triC)) {
          const dx = cur[0] - mx
          const dy = Math.abs(cur[1] - my)
          const tan = dx > 1e-12 ? dy / dx : Infinity
          if (tan < minTan) {
            minTan = tan
            chosenPos = i
          }
        }
      }
      bestEdgePos = chosenPos
    }

    const bridgeOuterVertex = loop[bestEdgePos]!
    // If `bridgeOuterVertex` already appears multiple times in `loop` from an earlier hole bridge,
    // pick the occurrence whose CCW interior angular sector contains the ray `P -> mPt`.
    const candidatePositions: number[] = []
    for (let i = 0; i < loop.length; i++) {
      if (loop[i] === bridgeOuterVertex) candidatePositions.push(i)
    }
    if (candidatePositions.length > 1) {
      const pCoord = verts[bridgeOuterVertex]!
      const rayVec: StepVec2 = [mx - pCoord[0], my - pCoord[1]]
      const inInteriorSector = (posIdx: number): boolean => {
        const prevPt = verts[loop[(posIdx - 1 + loop.length) % loop.length]!]!
        const nextPt = verts[loop[(posIdx + 1) % loop.length]!]!
        const eIn: StepVec2 = [prevPt[0] - pCoord[0], prevPt[1] - pCoord[1]]
        const eOut: StepVec2 = [nextPt[0] - pCoord[0], nextPt[1] - pCoord[1]]
        // In a CCW loop, interior angles sweep CCW from `eOut` to `eIn`.
        const turn = eOut[0] * eIn[1] - eOut[1] * eIn[0]
        const cOut = eOut[0] * rayVec[1] - eOut[1] * rayVec[0]
        const cIn = rayVec[0] * eIn[1] - rayVec[1] * eIn[0]
        return turn >= 0 ? cOut >= -1e-12 && cIn >= -1e-12 : cOut >= -1e-12 || cIn >= -1e-12
      }
      const match = candidatePositions.find(inInteriorSector)
      if (match !== undefined) bestEdgePos = match
    }

    const orderedHole: number[] = []
    for (let k = 0; k < ring.length; k++) {
      orderedHole.push(holeStart + ((maxIdx + k) % ring.length))
    }
    orderedHole.push(holeStart + maxIdx)

    const nextLoop: number[] = []
    for (let i = 0; i <= bestEdgePos; i++) nextLoop.push(loop[i]!)
    for (const hIdx of orderedHole) nextLoop.push(hIdx)
    nextLoop.push(bridgeOuterVertex)
    for (let i = bestEdgePos + 1; i < loop.length; i++) nextLoop.push(loop[i]!)
    loop = nextLoop
  }

  return { verts, loop }
}

function earClip2D(verts: readonly StepVec2[], initialLoop: readonly number[]): [number, number, number][] {
  const poly = [...initialLoop]
  const tris: [number, number, number][] = []
  let guard = poly.length * poly.length + 32

  while (poly.length > 3 && guard-- > 0) {
    const n = poly.length
    let clipped = false

    for (let pass = 0; pass < 2 && !clipped; pass++) {
      const tol = pass === 0 ? 1e-12 : -1e-9
      for (let i = 0; i < n; i++) {
        const iPrev = poly[(i - 1 + n) % n]!
        const iCur = poly[i]!
        const iNext = poly[(i + 1) % n]!
        if (iPrev === iCur || iCur === iNext || iPrev === iNext) {
          poly.splice(i, 1)
          clipped = true
          break
        }
        const a = verts[iPrev]!
        const b = verts[iCur]!
        const c = verts[iNext]!
        if (cross2D(a, b, c) <= tol) continue

        let containsOther = false
        if (pass === 0) {
          for (let j = 0; j < n; j++) {
            const idx = poly[j]!
            if (idx === iPrev || idx === iCur || idx === iNext) continue
            const p = verts[idx]!
            if (
              (Math.abs(p[0] - a[0]) < 1e-11 && Math.abs(p[1] - a[1]) < 1e-11) ||
              (Math.abs(p[0] - b[0]) < 1e-11 && Math.abs(p[1] - b[1]) < 1e-11) ||
              (Math.abs(p[0] - c[0]) < 1e-11 && Math.abs(p[1] - c[1]) < 1e-11)
            ) {
              continue
            }
            if (pointInTriangle2D(p, a, b, c)) {
              containsOther = true
              break
            }
          }
        }
        if (containsOther) continue

        tris.push([iPrev, iCur, iNext])
        poly.splice(i, 1)
        clipped = true
        break
      }
    }

    if (!clipped) {
      // Degenerate self-touching polygon fallback: emit fan step and shrink.
      tris.push([poly[0]!, poly[1]!, poly[2]!])
      poly.splice(1, 1)
    }
  }

  if (poly.length === 3 && poly[0] !== poly[1] && poly[1] !== poly[2] && poly[0] !== poly[2]) {
    tris.push([poly[0]!, poly[1]!, poly[2]!])
  }
  return tris
}

function densifyRing2D(ring: readonly StepVec2[], stepU: number, stepV: number): StepVec2[] {
  const out: StepVec2[] = []
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    const du = (b[0] - a[0]) / stepU
    const dv = (b[1] - a[1]) / stepV
    const segs = Math.min(64, Math.max(1, Math.ceil(Math.hypot(du, dv))))
    for (let s = 0; s < segs; s++) {
      const t = s / segs
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
  }
  return out
}

/**
 * Triangulate a 2D `(u, v)` domain with optional holes and conformingly refine interior edges
 * longer than `(stepU, stepV)` so curved surfaces mesh smoothly without T-junction cracks.
 */
function triangulateUVDomain(
  outerRing: readonly StepVec2[],
  holeRings: readonly (readonly StepVec2[])[],
  stepU?: number,
  stepV?: number,
): { uvs: StepVec2[]; triangles: [number, number, number][] } {
  let outer = cleanRing2D(outerRing)
  if (outer.length < 3) return { uvs: [], triangles: [] }
  if (signedArea2D(outer) < 0) outer = [...outer].reverse()

  const holes: StepVec2[][] = []
  for (const h of holeRings) {
    let cleaned = cleanRing2D(h)
    if (cleaned.length < 3) continue
    if (signedArea2D(cleaned) > 0) cleaned = [...cleaned].reverse()
    holes.push(cleaned)
  }

  if (stepU !== undefined && stepV !== undefined && stepU > 0 && stepV > 0) {
    outer = densifyRing2D(outer, stepU, stepV)
    for (let i = 0; i < holes.length; i++) {
      holes[i] = densifyRing2D(holes[i]!, stepU, stepV)
    }
  }

  const bridged = bridgeHoles2D(outer, holes)
  const uvs = bridged.verts
  let triangles = earClip2D(uvs, bridged.loop)

  if (stepU === undefined || stepV === undefined || !(stepU > 0 && stepV > 0) || triangles.length === 0) {
    return { uvs, triangles }
  }

  // Record locked boundary edges (undirected key) so boundary vertices match adjacent faces.
  const edgeKey = (a: number, b: number): string => (a < b ? a + ':' + b : b + ':' + a)
  const boundaryEdges = new Set<string>()
  const markRing = (start: number, len: number): void => {
    for (let i = 0; i < len; i++) {
      boundaryEdges.add(edgeKey(start + i, start + ((i + 1) % len)))
    }
  }
  markRing(0, outer.length)
  let offset = outer.length
  for (const h of holes) {
    markRing(offset, h.length)
    offset += h.length
  }

  const normDist2 = (i: number, j: number): number => {
    const a = uvs[i]!
    const b = uvs[j]!
    const du = (b[0] - a[0]) / stepU
    const dv = (b[1] - a[1]) / stepV
    return du * du + dv * dv
  }

  // 4-pass O(N) conforming edge-midpoint subdivision on interior edges exceeding `(stepU, stepV)`.
  const maxTriangles = 1024
  const threshold2 = 1.65 * 1.65
  for (let pass = 0; pass < 5 && triangles.length < maxTriangles; pass++) {
    const midMap = new Map<string, number>()
    const trySplit = (a: number, b: number): void => {
      const key = edgeKey(a, b)
      if (boundaryEdges.has(key) || midMap.has(key)) return
      if (normDist2(a, b) > threshold2) {
        const pa = uvs[a]!
        const pb = uvs[b]!
        const midIdx = uvs.length
        uvs.push([0.5 * (pa[0] + pb[0]), 0.5 * (pa[1] + pb[1])])
        midMap.set(key, midIdx)
      }
    }
    for (const [i0, i1, i2] of triangles) {
      trySplit(i0, i1)
      trySplit(i1, i2)
      trySplit(i2, i0)
    }
    if (midMap.size === 0) break

    const nextTris: [number, number, number][] = []
    for (const [i0, i1, i2] of triangles) {
      const m01 = midMap.get(edgeKey(i0, i1))
      const m12 = midMap.get(edgeKey(i1, i2))
      const m20 = midMap.get(edgeKey(i2, i0))
      const count = (m01 !== undefined ? 1 : 0) + (m12 !== undefined ? 1 : 0) + (m20 !== undefined ? 1 : 0)
      if (count === 0) {
        nextTris.push([i0, i1, i2])
      } else if (count === 3) {
        nextTris.push([i0, m01!, m20!], [m01!, i1, m12!], [m20!, m12!, i2], [m01!, m12!, m20!])
      } else if (count === 1) {
        if (m01 !== undefined) nextTris.push([i0, m01, i2], [m01, i1, i2])
        else if (m12 !== undefined) nextTris.push([i1, m12, i0], [m12, i2, i0])
        else nextTris.push([i2, m20!, i1], [m20!, i0, i1])
      } else {
        // count === 2: rotate so the unsplit edge is (c, a), split edges are (a,b)->mab and (b,c)->mbc.
        let a = i0, b = i1, c = i2, mab = m01, mbc = m12
        if (m01 === undefined) {
          a = i1; b = i2; c = i0; mab = m12; mbc = m20
        } else if (m12 === undefined) {
          a = i2; b = i0; c = i1; mab = m20; mbc = m01
        }
        nextTris.push([mab!, b, mbc!], [a, mab!, mbc!], [a, mbc!, c])
      }
    }
    triangles = nextTris
  }

  return { uvs, triangles }
}

// ---------------------------------------------------------------------------
// STEP Geometry Evaluator Context
// ---------------------------------------------------------------------------

interface EvaluatedSurfacePoint {
  point: [number, number, number]
  normal: [number, number, number]
}

interface SurfaceDescriptor {
  kind: 'plane' | 'cylinder' | 'cone' | 'sphere' | 'torus' | 'extrusion' | 'revolution' | 'bspline' | 'offset'
  entityId: number
  uPeriod?: number
  vPeriod?: number
  uDomain?: [number, number]
  vDomain?: [number, number]
  stepU?: number
  stepV?: number
  eval(u: number, v: number): EvaluatedSurfacePoint
  invert(p: StepVec3, hint?: StepVec2): [number, number]
}

class StepGeometryEvaluator {
  readonly map: Map<number, StepEntity>
  readonly docUnits: StepUnits
  readonly normalizeToMm: boolean
  readonly angularSegments: number
  readonly splineSegmentsPerSpan: number

  private readonly itemColors = new Map<number, StepColor>()
  private readonly repUnitsCache = new Map<number, UnitContext>()

  constructor(
    readonly doc: StepDocument,
    options: StepTessellationOptions = {},
  ) {
    this.map = stepEntityMap(doc)
    this.docUnits = stepUnits(doc)
    this.normalizeToMm = options.normalizeToMm ?? true
    this.angularSegments = Math.max(8, Math.round(options.angularSegments ?? 32))
    this.splineSegmentsPerSpan = Math.max(2, Math.round(options.splineSegmentsPerSpan ?? 6))
    this.indexStyles()
  }

  private resolveColorEntity(id: number, depth = 0): StepColor | undefined {
    if (depth > 10) return undefined
    const ent = this.map.get(id)
    if (!ent) return undefined
    const rgb = stepRecord(ent, 'COLOUR_RGB')
    if (rgb) {
      const r = stepNumber(rgb.parameters[1]) ?? 0.75
      const g = stepNumber(rgb.parameters[2]) ?? 0.75
      const b = stepNumber(rgb.parameters[3]) ?? 0.75
      return [
        Math.min(1, Math.max(0, r)),
        Math.min(1, Math.max(0, g)),
        Math.min(1, Math.max(0, b)),
      ]
    }
    const pre = stepRecord(ent, 'DRAUGHTING_PRE_DEFINED_COLOUR')
    if (pre) {
      const name = (stepText(pre.parameters[0]) ?? '').trim().toUpperCase()
      return PREDEFINED_COLORS[name]
    }
    for (const rec of ent.records) {
      for (const param of rec.parameters) {
        if (param.kind === 'ref') {
          const found = this.resolveColorEntity(param.id, depth + 1)
          if (found) return found
        } else if (param.kind === 'typed' && param.parameter.kind === 'ref') {
          const found = this.resolveColorEntity(param.parameter.id, depth + 1)
          if (found) return found
        } else if (param.kind === 'list') {
          for (const sub of param.items) {
            const subId = stepRefId(sub)
            if (subId !== undefined) {
              const found = this.resolveColorEntity(subId, depth + 1)
              if (found) return found
            }
          }
        }
      }
    }
    return undefined
  }

  private indexStyles(): void {
    // First pass: base STYLED_ITEM. Second pass: OVER_RIDING_STYLED_ITEM overrides face/item colors.
    for (const pass of [0, 1] as const) {
      for (const ent of this.map.values()) {
        const isOverride = ent.records.some(r => r.typeName === 'OVER_RIDING_STYLED_ITEM')
        if ((pass === 0 && isOverride) || (pass === 1 && !isOverride)) continue
        const styled = stepRecord(ent, 'STYLED_ITEM') ?? stepRecord(ent, 'OVER_RIDING_STYLED_ITEM')
        if (!styled) continue
        // In complex OVER_RIDING_STYLED_ITEM + STYLED_ITEM, STYLED_ITEM(styles, item) has 2 params or (name, styles, item) has 3.
        const params = styled.parameters
        const stylesParam = params.length >= 3 ? params[1] : params[0]
        const targetParam = params.length >= 3 ? params[2] : params[1]
        const targetId = stepRefId(targetParam)
        if (targetId === undefined) continue
        let color: StepColor | undefined
        if (stylesParam?.kind === 'list') {
          for (const s of stylesParam.items) {
            const sid = stepRefId(s)
            if (sid !== undefined) {
              color = this.resolveColorEntity(sid)
              if (color) break
            }
          }
        }
        if (color) this.itemColors.set(targetId, color)
      }
    }
  }

  unitsForContext(contextId: number | undefined): UnitContext {
    const defaultLength = this.normalizeToMm ? this.docUnits.lengthScaleToMm : 1
    const defaultAngle = this.docUnits.angleScaleToRad
    if (contextId === undefined) return { lengthScale: defaultLength, angleScale: defaultAngle }
    const cached = this.repUnitsCache.get(contextId)
    if (cached) return cached

    const ctxEnt = this.map.get(contextId)
    let lengthScale = defaultLength
    let angleScale = defaultAngle
    const unitRec = ctxEnt ? stepRecord(ctxEnt, 'GLOBAL_UNIT_ASSIGNED_CONTEXT') : undefined
    if (unitRec && unitRec.parameters[0]?.kind === 'list') {
      const subDoc: StepDocument = {
        format: 'p21',
        header: [],
        dataSections: [{ entities: Array.from(this.map.values()) }],
      }
      // Evaluate directly against referenced unit IDs in this context.
      const unitIds = stepRefList(unitRec.parameters[0]) ?? []
      if (unitIds.length > 0) {
        const subset: StepEntity[] = [
          {
            id: contextId,
            records: [unitRec],
          },
        ]
        const visited = new Set<number>([contextId])
        const queue = [...unitIds]
        while (queue.length > 0) {
          const uid = queue.pop()!
          if (visited.has(uid)) continue
          visited.add(uid)
          const uEnt = this.map.get(uid)
          if (!uEnt) continue
          subset.push(uEnt)
          for (const r of uEnt.records) {
            for (const p of r.parameters) {
              const ref = stepRefId(p)
              if (ref !== undefined && !visited.has(ref)) queue.push(ref)
            }
          }
        }
        subDoc.dataSections[0]!.entities = subset
        const resolved = stepUnits(subDoc)
        lengthScale = this.normalizeToMm ? resolved.lengthScaleToMm : 1
        angleScale = resolved.angleScaleToRad
      }
    }

    const res = { lengthScale, angleScale }
    this.repUnitsCache.set(contextId, res)
    return res
  }

  readPoint3(id: number | undefined): [number, number, number] {
    if (id === undefined) return [0, 0, 0]
    const ent = this.map.get(id)
    if (!ent) return [0, 0, 0]
    const vp = stepRecord(ent, 'VERTEX_POINT')
    if (vp) return this.readPoint3(stepRefId(vp.parameters[1]))
    const cp = stepRecord(ent, 'CARTESIAN_POINT')
    if (!cp) return [0, 0, 0]
    const coords = stepNumberList(cp.parameters[1]) ?? []
    return [coords[0] ?? 0, coords[1] ?? 0, coords[2] ?? 0]
  }

  readPoint2(id: number | undefined): [number, number] {
    if (id === undefined) return [0, 0]
    const ent = this.map.get(id)
    if (!ent) return [0, 0]
    const cp = stepRecord(ent, 'CARTESIAN_POINT')
    if (!cp) return [0, 0]
    const coords = stepNumberList(cp.parameters[1]) ?? []
    return [coords[0] ?? 0, coords[1] ?? 0]
  }

  readDirection3(id: number | undefined, fallback: StepVec3 = [0, 0, 1]): [number, number, number] {
    if (id === undefined) return [fallback[0], fallback[1], fallback[2]]
    const ent = this.map.get(id)
    const dir = ent ? stepRecord(ent, 'DIRECTION') : undefined
    if (!dir) return [fallback[0], fallback[1], fallback[2]]
    const r = stepNumberList(dir.parameters[1]) ?? []
    return vecNorm([r[0] ?? fallback[0], r[1] ?? fallback[1], r[2] ?? fallback[2]], fallback)
  }

  readDirection2(id: number | undefined, fallback: StepVec2 = [1, 0]): [number, number] {
    if (id === undefined) return [fallback[0], fallback[1]]
    const ent = this.map.get(id)
    const dir = ent ? stepRecord(ent, 'DIRECTION') : undefined
    if (!dir) return [fallback[0], fallback[1]]
    const r = stepNumberList(dir.parameters[1]) ?? []
    const dx = r[0] ?? fallback[0]
    const dy = r[1] ?? fallback[1]
    const len = Math.hypot(dx, dy)
    return len > 1e-15 ? [dx / len, dy / len] : [fallback[0], fallback[1]]
  }

  readVector3(id: number | undefined): [number, number, number] {
    if (id === undefined) return [0, 0, 0]
    const ent = this.map.get(id)
    const vec = ent ? stepRecord(ent, 'VECTOR') : undefined
    if (!vec) return [0, 0, 0]
    const dir = this.readDirection3(stepRefId(vec.parameters[1]), [1, 0, 0])
    const mag = stepNumber(vec.parameters[2]) ?? 1
    return vecScale(dir, mag)
  }

  readVector2(id: number | undefined): [number, number] {
    if (id === undefined) return [0, 0]
    const ent = this.map.get(id)
    const vec = ent ? stepRecord(ent, 'VECTOR') : undefined
    if (!vec) return [0, 0]
    const dir = this.readDirection2(stepRefId(vec.parameters[1]), [1, 0])
    const mag = stepNumber(vec.parameters[2]) ?? 1
    return [dir[0] * mag, dir[1] * mag]
  }

  readAxis2Placement3D(id: number | undefined): AxisFrame3D {
    if (id === undefined) {
      return { origin: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }
    }
    const ent = this.map.get(id)
    const ax = ent ? stepRecord(ent, 'AXIS2_PLACEMENT_3D') : undefined
    if (!ax) {
      const ax1 = ent ? stepRecord(ent, 'AXIS1_PLACEMENT') : undefined
      if (ax1) {
        const origin = this.readPoint3(stepRefId(ax1.parameters[1]))
        const z = this.readDirection3(stepRefId(ax1.parameters[2]), [0, 0, 1])
        const x = fallbackPerp(z)
        const y = vecNorm(vecCross(z, x))
        return { origin, x, y, z }
      }
      return { origin: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }
    }
    const origin = this.readPoint3(stepRefId(ax.parameters[1]))
    const hasAxis = ax.parameters[2] !== undefined && ax.parameters[2].kind !== 'unset'
    const hasRef = ax.parameters[3] !== undefined && ax.parameters[3].kind !== 'unset'
    const z = hasAxis ? this.readDirection3(stepRefId(ax.parameters[2]), [0, 0, 1]) : ([0, 0, 1] as [number, number, number])
    let rawX: [number, number, number] = hasRef
      ? this.readDirection3(stepRefId(ax.parameters[3]), [1, 0, 0])
      : [1, 0, 0]
    // Project refDirection orthogonal to Z per ISO 10303-42 build_axes.
    const proj = vecSub(rawX, vecScale(z, vecDot(rawX, z)))
    if (vecLen(proj) <= 1e-12) {
      rawX = fallbackPerp(z)
    } else {
      rawX = vecNorm(proj)
    }
    const y = vecNorm(vecCross(z, rawX))
    return { origin, x: rawX, y, z }
  }

  readAxis2Placement2D(id: number | undefined): AxisFrame2D {
    if (id === undefined) return { origin: [0, 0], x: [1, 0], y: [0, 1] }
    const ent = this.map.get(id)
    const ax = ent ? stepRecord(ent, 'AXIS2_PLACEMENT_2D') : undefined
    if (!ax) return { origin: [0, 0], x: [1, 0], y: [0, 1] }
    const origin = this.readPoint2(stepRefId(ax.parameters[1]))
    const x =
      ax.parameters[2] && ax.parameters[2].kind !== 'unset'
        ? this.readDirection2(stepRefId(ax.parameters[2]), [1, 0])
        : ([1, 0] as [number, number])
    const y: [number, number] = [-x[1], x[0]]
    return { origin, x, y }
  }

  readOperatorTransform(id: number | undefined, lengthScale = 1): StepMat4 {
    if (id === undefined) return IDENTITY_MAT4
    const ent = this.map.get(id)
    if (!ent) return IDENTITY_MAT4

    const idt = stepRecord(ent, 'ITEM_DEFINED_TRANSFORMATION')
    if (idt) {
      const f1 = this.readAxis2Placement3D(stepRefId(idt.parameters[2]))
      const f2 = this.readAxis2Placement3D(stepRefId(idt.parameters[3]))
      const m1 = matFromFrame(vecScale(f1.origin, lengthScale), f1.x, f1.y, f1.z)
      const m2 = matFromFrame(vecScale(f2.origin, lengthScale), f2.x, f2.y, f2.z)
      return matMul(m2, matRigidInverse(m1))
    }

    const cto =
      stepRecord(ent, 'CARTESIAN_TRANSFORMATION_OPERATOR_3D') ??
      stepRecord(ent, 'CARTESIAN_TRANSFORMATION_OPERATOR')
    if (cto) {
      const hasAx1 = cto.parameters[1] && cto.parameters[1].kind !== 'unset'
      const hasAx2 = cto.parameters[2] && cto.parameters[2].kind !== 'unset'
      const localOrigin = vecScale(this.readPoint3(stepRefId(cto.parameters[3])), lengthScale)
      const scale = (cto.parameters[4] && stepNumber(cto.parameters[4])) ?? 1
      const hasAx3 = cto.parameters[5] && cto.parameters[5].kind !== 'unset'
      const z = hasAx3 ? this.readDirection3(stepRefId(cto.parameters[5]), [0, 0, 1]) : [0, 0, 1] as [number, number, number]
      let x = hasAx1 ? this.readDirection3(stepRefId(cto.parameters[1]), [1, 0, 0]) : fallbackPerp(z)
      x = vecNorm(vecSub(x, vecScale(z, vecDot(x, z))), fallbackPerp(z))
      const y = hasAx2 ? this.readDirection3(stepRefId(cto.parameters[2]), vecCross(z, x)) : vecNorm(vecCross(z, x))
      return matFromFrame(localOrigin, vecScale(x, scale), vecScale(y, scale), vecScale(z, scale))
    }

    const ax3 = stepRecord(ent, 'AXIS2_PLACEMENT_3D')
    if (ax3) {
      const f = this.readAxis2Placement3D(id)
      return matFromFrame(vecScale(f.origin, lengthScale), f.x, f.y, f.z)
    }

    return IDENTITY_MAT4
  }

  // -------------------------------------------------------------------------
  // 2D PCURVE Curve Sampling (in Surface UV Parameter Space)
  // -------------------------------------------------------------------------

  sampleCurve2D(
    curveId: number,
    units: UnitContext,
    trimStart?: StepVec2,
    trimEnd?: StepVec2,
    sameSense = true,
  ): StepVec2[] {
    const ent = this.map.get(curveId)
    if (!ent) return trimStart && trimEnd ? [trimStart, trimEnd] : []

    const line = stepRecord(ent, 'LINE')
    if (line) {
      const p0 = this.readPoint2(stepRefId(line.parameters[1]))
      const v = this.readVector2(stepRefId(line.parameters[2]))
      const v2 = v[0] * v[0] + v[1] * v[1]
      if (trimStart && trimEnd && v2 > 1e-20) {
        const t0 = ((trimStart[0] - p0[0]) * v[0] + (trimStart[1] - p0[1]) * v[1]) / v2
        let t1 = ((trimEnd[0] - p0[0]) * v[0] + (trimEnd[1] - p0[1]) * v[1]) / v2
        if (Math.abs(t1 - t0) <= 1e-7) {
          // Closed 3D edge mapped onto a periodic 2D PCURVE line (spans one full 2*pi period).
          const period = (2 * Math.PI) / (units.angleScale || 1)
          const dirSign = sameSense ? 1 : -1
          t1 = t0 + (dirSign * period) / Math.sqrt(v2)
        }
        return [
          [p0[0] + v[0] * t0, p0[1] + v[1] * t0],
          [p0[0] + v[0] * t1, p0[1] + v[1] * t1],
        ]
      }
      if (trimStart && trimEnd) return [trimStart, trimEnd]
      return [p0, [p0[0] + v[0], p0[1] + v[1]]]
    }

    const poly = stepRecord(ent, 'POLYLINE')
    if (poly) {
      const ids = stepRefList(poly.parameters[1]) ?? []
      const pts = ids.map(pid => this.readPoint2(pid))
      return sameSense ? pts : [...pts].reverse()
    }

    const circle = stepRecord(ent, 'CIRCLE')
    const ellipse = stepRecord(ent, 'ELLIPSE')
    if (circle || ellipse) {
      const rec = (circle ?? ellipse)!
      const frame = this.readAxis2Placement2D(stepRefId(rec.parameters[1]))
      const r1 = stepNumber(rec.parameters[2]) ?? 1
      const r2 = circle ? r1 : (stepNumber(rec.parameters[3]) ?? r1)
      const angleOf = (pt: StepVec2): number => {
        const dx = pt[0] - frame.origin[0]
        const dy = pt[1] - frame.origin[1]
        const lx = (dx * frame.x[0] + dy * frame.x[1]) / (r1 || 1)
        const ly = (dx * frame.y[0] + dy * frame.y[1]) / (r2 || 1)
        return Math.atan2(ly, lx)
      }
      let a0 = trimStart ? angleOf(trimStart) : 0
      let a1 = trimEnd ? angleOf(trimEnd) : 2 * Math.PI
      if (trimStart && trimEnd) {
        if (sameSense) {
          while (a1 <= a0 + 1e-9) a1 += 2 * Math.PI
        } else {
          while (a1 >= a0 - 1e-9) a1 -= 2 * Math.PI
        }
      } else if (!sameSense) {
        const tmp = a0
        a0 = a1
        a1 = tmp
      }
      const steps = Math.max(4, Math.ceil((Math.abs(a1 - a0) / (2 * Math.PI)) * this.angularSegments))
      const pts: StepVec2[] = []
      for (let i = 0; i <= steps; i++) {
        const a = a0 + ((a1 - a0) * i) / steps
        const ca = r1 * Math.cos(a)
        const sa = r2 * Math.sin(a)
        pts.push([
          frame.origin[0] + ca * frame.x[0] + sa * frame.y[0],
          frame.origin[1] + ca * frame.x[1] + sa * frame.y[1],
        ])
      }
      return pts
    }

    const trimmed = stepRecord(ent, 'TRIMMED_CURVE')
    if (trimmed) {
      const basisId = stepRefId(trimmed.parameters[1])
      const sense = stepBoolean(trimmed.parameters[4]) ?? true
      if (basisId === undefined) return []
      const p1 = this.extractTrim2D(trimmed.parameters[2], basisId, units)
      const p2 = this.extractTrim2D(trimmed.parameters[3], basisId, units)
      return this.sampleCurve2D(basisId, units, p1, p2, sense === sameSense)
    }

    const bspline =
      stepRecord(ent, 'B_SPLINE_CURVE') ??
      stepRecord(ent, 'B_SPLINE_CURVE_WITH_KNOTS') ??
      stepRecord(ent, 'QUASI_UNIFORM_CURVE') ??
      stepRecord(ent, 'BEZIER_CURVE') ??
      stepRecord(ent, 'UNIFORM_CURVE')
    if (bspline) {
      const off = bspline.parameters[0]?.kind === 'string' ? 1 : 0
      const degree = Math.max(1, Math.round(stepNumber(bspline.parameters[off]) ?? 1))
      const cpIds = stepRefList(bspline.parameters[off + 1]) ?? []
      if (cpIds.length < 2) return []
      const cps = cpIds.map(id => this.readPoint2(id))
      const knotsRec = stepRecord(ent, 'B_SPLINE_CURVE_WITH_KNOTS')
      const kOff = knotsRec && knotsRec.parameters.length >= 8 ? 6 : knotsRec && knotsRec.parameters[0]?.kind === 'string' ? 1 : 0
      const knots = buildKnotVector(knotsRec, ent, degree, cps.length, kOff, kOff + 1)
      const ratRec = stepRecord(ent, 'RATIONAL_B_SPLINE_CURVE')
      const weights = ratRec ? stepNumberList(ratRec.parameters[ratRec.parameters.length - 1]) : undefined
      const tMin = knots[degree]!
      const tMax = knots[knots.length - 1 - degree]!
      const evalAt = (t: number): [number, number] => {
        const basis = bsplineBasis(degree, knots, t, cps.length)
        let wx = 0, wy = 0, wSum = 0
        for (let i = 0; i < cps.length; i++) {
          const w = basis[i]! * (weights?.[i] ?? 1)
          wx += w * cps[i]![0]
          wy += w * cps[i]![1]
          wSum += w
        }
        return wSum > 1e-16 ? [wx / wSum, wy / wSum] : [cps[0]![0], cps[0]![1]]
      }
      if (degree === 1 && !weights && !trimStart && !trimEnd) {
        return sameSense ? cps : [...cps].reverse()
      }
      const uniqueSpans = new Set(knots.slice(degree, knots.length - degree)).size
      const samples = Math.max(8, uniqueSpans * this.splineSegmentsPerSpan)
      let u0 = tMin
      let u1 = tMax
      const closed2d = Math.hypot(evalAt(tMin)[0] - evalAt(tMax)[0], evalAt(tMin)[1] - evalAt(tMax)[1]) <= 1e-6
      if (trimStart && trimEnd && !(closed2d && Math.hypot(trimStart[0] - trimEnd[0], trimStart[1] - trimEnd[1]) <= 1e-6)) {
        u0 = this.nearestCurveParam(evalAt, tMin, tMax, trimStart, samples * 2)
        u1 = this.nearestCurveParam(evalAt, tMin, tMax, trimEnd, samples * 2)
      } else if (!sameSense) {
        u0 = tMax
        u1 = tMin
      }
      const pts: StepVec2[] = []
      for (let i = 0; i <= samples; i++) {
        const u = u0 + ((u1 - u0) * i) / samples
        pts.push(evalAt(u))
      }
      return pts
    }

    return trimStart && trimEnd ? [trimStart, trimEnd] : []
  }

  private nearestCurveParam(
    evalAt: (t: number) => StepVec2,
    tMin: number,
    tMax: number,
    target: StepVec2,
    steps: number,
  ): number {
    let bestT = tMin
    let bestD = Infinity
    for (let i = 0; i <= steps; i++) {
      const t = tMin + ((tMax - tMin) * i) / steps
      const p = evalAt(t)
      const d = (p[0] - target[0]) ** 2 + (p[1] - target[1]) ** 2
      if (d < bestD) {
        bestD = d
        bestT = t
      }
    }
    return bestT
  }

  private extractTrim2D(listVal: StepValue | undefined, basisId: number, units: UnitContext): StepVec2 | undefined {
    if (!listVal || listVal.kind !== 'list') return undefined
    for (const item of listVal.items) {
      const ref = stepRefId(item)
      if (ref !== undefined) return this.readPoint2(ref)
      const param = stepNumber(item)
      if (param !== undefined) {
        const ent = this.map.get(basisId)
        const circle = ent ? stepRecord(ent, 'CIRCLE') : undefined
        if (circle) {
          const f = this.readAxis2Placement2D(stepRefId(circle.parameters[1]))
          const r = stepNumber(circle.parameters[2]) ?? 1
          const a = param * units.angleScale
          return [
            f.origin[0] + r * Math.cos(a) * f.x[0] + r * Math.sin(a) * f.y[0],
            f.origin[1] + r * Math.cos(a) * f.x[1] + r * Math.sin(a) * f.y[1],
          ]
        }
      }
    }
    return undefined
  }

  // -------------------------------------------------------------------------
  // 3D Curve Sampling
  // -------------------------------------------------------------------------

  sampleCurve3D(
    curveId: number,
    units: UnitContext,
    startVertex?: StepVec3,
    endVertex?: StepVec3,
    sameSense = true,
  ): [number, number, number][] {
    const ent = this.map.get(curveId)
    if (!ent) return startVertex && endVertex ? [[...startVertex], [...endVertex]] : []

    const sc =
      stepRecord(ent, 'SURFACE_CURVE') ??
      stepRecord(ent, 'SEAM_CURVE') ??
      stepRecord(ent, 'INTERSECTION_CURVE')
    if (sc) {
      const master3d = stepRefId(sc.parameters[1])
      if (master3d !== undefined) {
        return this.sampleCurve3D(master3d, units, startVertex, endVertex, sameSense)
      }
    }

    const line = stepRecord(ent, 'LINE')
    if (line) {
      if (startVertex && endVertex) return [[...startVertex], [...endVertex]]
      const p0 = this.readPoint3(stepRefId(line.parameters[1]))
      const v = this.readVector3(stepRefId(line.parameters[2]))
      return sameSense ? [p0, vecAdd(p0, v)] : [vecAdd(p0, v), p0]
    }

    const poly = stepRecord(ent, 'POLYLINE')
    if (poly) {
      const ids = stepRefList(poly.parameters[1]) ?? []
      const pts = ids.map(id => this.readPoint3(id))
      if (!sameSense) pts.reverse()
      if (startVertex && pts.length > 0) pts[0] = [...startVertex]
      if (endVertex && pts.length > 1) pts[pts.length - 1] = [...endVertex]
      return pts
    }

    const circle = stepRecord(ent, 'CIRCLE')
    const ellipse = stepRecord(ent, 'ELLIPSE')
    if (circle || ellipse) {
      const rec = (circle ?? ellipse)!
      const frame = this.readAxis2Placement3D(stepRefId(rec.parameters[1]))
      const r1 = stepNumber(rec.parameters[2]) ?? 1
      const r2 = circle ? r1 : (stepNumber(rec.parameters[3]) ?? r1)
      const evalAngle = (a: number): [number, number, number] =>
        vecAdd(
          frame.origin,
          vecAdd(vecScale(frame.x, r1 * Math.cos(a)), vecScale(frame.y, r2 * Math.sin(a))),
        )
      const angleOf = (p: StepVec3): number => {
        const d = vecSub(p, frame.origin)
        return Math.atan2(vecDot(d, frame.y) / (r2 || 1), vecDot(d, frame.x) / (r1 || 1))
      }

      let a0 = 0
      let a1 = sameSense ? 2 * Math.PI : -2 * Math.PI
      if (startVertex && endVertex) {
        a0 = angleOf(startVertex)
        a1 = angleOf(endVertex)
        if (vecDist(startVertex, endVertex) <= 1e-7 * Math.max(1, r1, r2)) {
          a1 = sameSense ? a0 + 2 * Math.PI : a0 - 2 * Math.PI
        } else if (sameSense) {
          while (a1 <= a0 + 1e-8) a1 += 2 * Math.PI
        } else {
          while (a1 >= a0 - 1e-8) a1 -= 2 * Math.PI
        }
      }

      const steps = Math.max(4, Math.ceil((Math.abs(a1 - a0) / (2 * Math.PI)) * this.angularSegments))
      const pts: [number, number, number][] = []
      for (let i = 0; i <= steps; i++) {
        if (i === 0 && startVertex) pts.push([...startVertex])
        else if (i === steps && endVertex) pts.push([...endVertex])
        else pts.push(evalAngle(a0 + ((a1 - a0) * i) / steps))
      }
      return pts
    }

    const parabola = stepRecord(ent, 'PARABOLA')
    if (parabola) {
      const f = this.readAxis2Placement3D(stepRefId(parabola.parameters[1]))
      const fd = stepNumber(parabola.parameters[2]) ?? 1
      const paramOf = (p: StepVec3): number => vecDot(vecSub(p, f.origin), f.y) / (2 * fd || 1)
      const t0 = startVertex ? paramOf(startVertex) : -1
      const t1 = endVertex ? paramOf(endVertex) : 1
      const steps = 16
      const pts: [number, number, number][] = []
      for (let i = 0; i <= steps; i++) {
        const t = t0 + ((t1 - t0) * i) / steps
        pts.push(vecAdd(f.origin, vecAdd(vecScale(f.x, fd * t * t), vecScale(f.y, 2 * fd * t))))
      }
      return pts
    }

    const hyperbola = stepRecord(ent, 'HYPERBOLA')
    if (hyperbola) {
      const f = this.readAxis2Placement3D(stepRefId(hyperbola.parameters[1]))
      const r = stepNumber(hyperbola.parameters[2]) ?? 1
      const im = stepNumber(hyperbola.parameters[3]) ?? 1
      const paramOf = (p: StepVec3): number => Math.asinh(vecDot(vecSub(p, f.origin), f.y) / (im || 1))
      const t0 = startVertex ? paramOf(startVertex) : -1
      const t1 = endVertex ? paramOf(endVertex) : 1
      const steps = 16
      const pts: [number, number, number][] = []
      for (let i = 0; i <= steps; i++) {
        const t = t0 + ((t1 - t0) * i) / steps
        pts.push(vecAdd(f.origin, vecAdd(vecScale(f.x, r * Math.cosh(t)), vecScale(f.y, im * Math.sinh(t)))))
      }
      return pts
    }

    const trimmed = stepRecord(ent, 'TRIMMED_CURVE')
    if (trimmed) {
      const basisId = stepRefId(trimmed.parameters[1])
      if (basisId === undefined) return []
      const trimSense = stepBoolean(trimmed.parameters[4]) ?? true
      const masterRep = trimmed.parameters[5]?.kind === 'enum' ? trimmed.parameters[5].value : 'UNSPECIFIED'
      const preferParam = masterRep === 'PARAMETER'
      const p1 = this.extractTrimPoint3D(trimmed.parameters[2], basisId, units, preferParam)
      const p2 = this.extractTrimPoint3D(trimmed.parameters[3], basisId, units, preferParam)
      const pts = this.sampleCurve3D(basisId, units, p1 ?? startVertex, p2 ?? endVertex, trimSense)
      if (!sameSense) pts.reverse()
      return pts
    }

    const comp = stepRecord(ent, 'COMPOSITE_CURVE')
    if (comp) {
      const segIds = stepRefList(comp.parameters[1]) ?? []
      const pts: [number, number, number][] = []
      for (const sid of segIds) {
        const segEnt = this.map.get(sid)
        const segRec = segEnt ? stepRecord(segEnt, 'COMPOSITE_CURVE_SEGMENT') : undefined
        if (!segRec) continue
        const segSense = stepBoolean(segRec.parameters[1]) ?? true
        const parentCurve = stepRefId(segRec.parameters[2])
        if (parentCurve === undefined) continue
        const sub = this.sampleCurve3D(parentCurve, units, undefined, undefined, segSense)
        for (let i = pts.length > 0 ? 1 : 0; i < sub.length; i++) pts.push(sub[i]!)
      }
      if (!sameSense) pts.reverse()
      return pts
    }

    const bspline =
      stepRecord(ent, 'B_SPLINE_CURVE') ??
      stepRecord(ent, 'B_SPLINE_CURVE_WITH_KNOTS') ??
      stepRecord(ent, 'QUASI_UNIFORM_CURVE') ??
      stepRecord(ent, 'BEZIER_CURVE') ??
      stepRecord(ent, 'UNIFORM_CURVE')
    if (bspline) {
      const off = bspline.parameters[0]?.kind === 'string' ? 1 : 0
      const degree = Math.max(1, Math.round(stepNumber(bspline.parameters[off]) ?? 1))
      const cpIds = stepRefList(bspline.parameters[off + 1]) ?? []
      if (cpIds.length < 2) return []
      const cps = cpIds.map(id => this.readPoint3(id))
      const knotsRec = stepRecord(ent, 'B_SPLINE_CURVE_WITH_KNOTS')
      const kOff = knotsRec && knotsRec.parameters.length >= 8 ? 6 : knotsRec && knotsRec.parameters[0]?.kind === 'string' ? 1 : 0
      const knots = buildKnotVector(knotsRec, ent, degree, cps.length, kOff, kOff + 1)
      const ratRec = stepRecord(ent, 'RATIONAL_B_SPLINE_CURVE')
      const weights = ratRec ? stepNumberList(ratRec.parameters[ratRec.parameters.length - 1]) : undefined
      const tMin = knots[degree]!
      const tMax = knots[knots.length - 1 - degree]!

      const evalAt = (t: number): [number, number, number] => {
        const basis = bsplineBasis(degree, knots, t, cps.length)
        let wx = 0, wy = 0, wz = 0, wSum = 0
        for (let i = 0; i < cps.length; i++) {
          const w = basis[i]! * (weights?.[i] ?? 1)
          const p = cps[i]!
          wx += w * p[0]
          wy += w * p[1]
          wz += w * p[2]
          wSum += w
        }
        return wSum > 1e-16 ? [wx / wSum, wy / wSum, wz / wSum] : [...cps[0]!]
      }

      const uniqueSpans = Math.max(1, new Set(knots.slice(degree, knots.length - degree)).size - 1)
      const totalSamples = degree === 1 && !weights ? cps.length - 1 : Math.max(8, uniqueSpans * this.splineSegmentsPerSpan)

      let u0 = tMin
      let u1 = tMax
      const closedCurve = vecDist(evalAt(tMin), evalAt(tMax)) <= 1e-6
      if (startVertex && endVertex) {
        const findParam = (target: StepVec3): number => {
          let bestU = tMin
          let bestD = Infinity
          const searchN = Math.max(32, totalSamples * 3)
          for (let i = 0; i <= searchN; i++) {
            const u = tMin + ((tMax - tMin) * i) / searchN
            const d = vecDist(evalAt(u), target)
            if (d < bestD) {
              bestD = d
              bestU = u
            }
          }
          return bestU
        }
        u0 = findParam(startVertex)
        u1 = findParam(endVertex)
        if (vecDist(startVertex, endVertex) <= 1e-6 && closedCurve) {
          u0 = sameSense ? tMin : tMax
          u1 = sameSense ? tMax : tMin
        } else if (closedCurve) {
          // Handle seam wrap across tMax -> tMin on closed periodic B-spline curves.
          if (sameSense && u1 < u0 - 1e-7) {
            const seg1 = Math.max(2, Math.ceil(((tMax - u0) / (tMax - tMin)) * totalSamples))
            const seg2 = Math.max(2, Math.ceil(((u1 - tMin) / (tMax - tMin)) * totalSamples))
            const pts: [number, number, number][] = [[...startVertex]]
            for (let i = 1; i <= seg1; i++) pts.push(evalAt(u0 + ((tMax - u0) * i) / seg1))
            for (let i = 1; i < seg2; i++) pts.push(evalAt(tMin + ((u1 - tMin) * i) / seg2))
            pts.push([...endVertex])
            return pts
          }
          if (!sameSense && u1 > u0 + 1e-7) {
            const seg1 = Math.max(2, Math.ceil(((u0 - tMin) / (tMax - tMin)) * totalSamples))
            const seg2 = Math.max(2, Math.ceil(((tMax - u1) / (tMax - tMin)) * totalSamples))
            const pts: [number, number, number][] = [[...startVertex]]
            for (let i = 1; i <= seg1; i++) pts.push(evalAt(u0 - ((u0 - tMin) * i) / seg1))
            for (let i = 1; i < seg2; i++) pts.push(evalAt(tMax - ((tMax - u1) * i) / seg2))
            pts.push([...endVertex])
            return pts
          }
        }
      } else if (!sameSense) {
        u0 = tMax
        u1 = tMin
      }

      const pts: [number, number, number][] = []
      for (let i = 0; i <= totalSamples; i++) {
        if (i === 0 && startVertex) pts.push([...startVertex])
        else if (i === totalSamples && endVertex) pts.push([...endVertex])
        else pts.push(evalAt(u0 + ((u1 - u0) * i) / totalSamples))
      }
      return pts
    }

    return startVertex && endVertex ? [[...startVertex], [...endVertex]] : []
  }

  private extractTrimPoint3D(
    listVal: StepValue | undefined,
    basisId: number,
    units: UnitContext,
    preferParameter = false,
  ): [number, number, number] | undefined {
    if (!listVal || listVal.kind !== 'list') return undefined
    if (preferParameter) {
      for (const item of listVal.items) {
        const param = stepNumber(item)
        if (param !== undefined) {
          const evaluated = this.evalCurvePointAtParam(basisId, param, units)
          if (evaluated) return evaluated
        }
      }
    }
    for (const item of listVal.items) {
      const ref = stepRefId(item)
      if (ref !== undefined) return this.readPoint3(ref)
    }
    for (const item of listVal.items) {
      const param = stepNumber(item)
      if (param !== undefined) return this.evalCurvePointAtParam(basisId, param, units)
    }
    return undefined
  }

  private evalCurvePointAtParam(curveId: number, param: number, units: UnitContext): [number, number, number] | undefined {
    const ent = this.map.get(curveId)
    if (!ent) return undefined
    const line = stepRecord(ent, 'LINE')
    if (line) {
      const p0 = this.readPoint3(stepRefId(line.parameters[1]))
      const v = this.readVector3(stepRefId(line.parameters[2]))
      return vecAdd(p0, vecScale(v, param))
    }
    const circle = stepRecord(ent, 'CIRCLE')
    const ellipse = stepRecord(ent, 'ELLIPSE')
    if (circle || ellipse) {
      const rec = (circle ?? ellipse)!
      const f = this.readAxis2Placement3D(stepRefId(rec.parameters[1]))
      const r1 = stepNumber(rec.parameters[2]) ?? 1
      const r2 = circle ? r1 : (stepNumber(rec.parameters[3]) ?? r1)
      const a = param * units.angleScale
      return vecAdd(f.origin, vecAdd(vecScale(f.x, r1 * Math.cos(a)), vecScale(f.y, r2 * Math.sin(a))))
    }
    const bspline =
      stepRecord(ent, 'B_SPLINE_CURVE') ??
      stepRecord(ent, 'B_SPLINE_CURVE_WITH_KNOTS') ??
      stepRecord(ent, 'QUASI_UNIFORM_CURVE') ??
      stepRecord(ent, 'BEZIER_CURVE') ??
      stepRecord(ent, 'UNIFORM_CURVE')
    if (bspline) {
      const off = bspline.parameters[0]?.kind === 'string' ? 1 : 0
      const degree = Math.max(1, Math.round(stepNumber(bspline.parameters[off]) ?? 1))
      const cpIds = stepRefList(bspline.parameters[off + 1]) ?? []
      if (cpIds.length < 2) return undefined
      const cps = cpIds.map(id => this.readPoint3(id))
      const knotsRec = stepRecord(ent, 'B_SPLINE_CURVE_WITH_KNOTS')
      const kOff = knotsRec && knotsRec.parameters.length >= 8 ? 6 : knotsRec && knotsRec.parameters[0]?.kind === 'string' ? 1 : 0
      const knots = buildKnotVector(knotsRec, ent, degree, cps.length, kOff, kOff + 1)
      const ratRec = stepRecord(ent, 'RATIONAL_B_SPLINE_CURVE')
      const weights = ratRec ? stepNumberList(ratRec.parameters[ratRec.parameters.length - 1]) : undefined
      const basis = bsplineBasis(degree, knots, param, cps.length)
      let wx = 0, wy = 0, wz = 0, wSum = 0
      for (let i = 0; i < cps.length; i++) {
        const w = basis[i]! * (weights?.[i] ?? 1)
        wx += w * cps[i]![0]
        wy += w * cps[i]![1]
        wz += w * cps[i]![2]
        wSum += w
      }
      return wSum > 1e-16 ? [wx / wSum, wy / wSum, wz / wSum] : [...cps[0]!]
    }
    return undefined
  }

  // -------------------------------------------------------------------------
  // 3D Surface Descriptors & Parametric Evaluation
  // -------------------------------------------------------------------------

  buildSurface(surfaceId: number, units: UnitContext): SurfaceDescriptor | undefined {
    const ent = this.map.get(surfaceId)
    if (!ent) return undefined
    const dAngle = (2 * Math.PI) / this.angularSegments

    const rts = stepRecord(ent, 'RECTANGULAR_TRIMMED_SURFACE')
    if (rts) {
      const basisId = stepRefId(rts.parameters[1])
      if (basisId === undefined) return undefined
      const base = this.buildSurface(basisId, units)
      if (!base) return undefined
      const u1 = stepNumber(rts.parameters[2]) ?? 0
      const u2 = stepNumber(rts.parameters[3]) ?? 1
      const v1 = stepNumber(rts.parameters[4]) ?? 0
      const v2 = stepNumber(rts.parameters[5]) ?? 1
      const uScale = base.uPeriod ? units.angleScale : 1
      const vScale = base.vPeriod ? units.angleScale : 1
      return {
        ...base,
        entityId: surfaceId,
        uDomain: [u1 * uScale, u2 * uScale],
        vDomain: [v1 * vScale, v2 * vScale],
      }
    }

    const offsetSurf = stepRecord(ent, 'OFFSET_SURFACE')
    if (offsetSurf) {
      const basisId = stepRefId(offsetSurf.parameters[1])
      const dist = stepNumber(offsetSurf.parameters[2]) ?? 0
      if (basisId === undefined) return undefined
      const base = this.buildSurface(basisId, units)
      if (!base) return undefined
      return {
        ...base,
        kind: 'offset',
        entityId: surfaceId,
        eval: (u, v) => {
          const b = base.eval(u, v)
          return {
            point: vecAdd(b.point, vecScale(b.normal, dist)),
            normal: b.normal,
          }
        },
      }
    }

    const plane = stepRecord(ent, 'PLANE')
    if (plane) {
      const f = this.readAxis2Placement3D(stepRefId(plane.parameters[1]))
      return {
        kind: 'plane',
        entityId: surfaceId,
        eval: (u, v) => ({
          point: vecAdd(f.origin, vecAdd(vecScale(f.x, u), vecScale(f.y, v))),
          normal: f.z,
        }),
        invert: p => {
          const d = vecSub(p, f.origin)
          return [vecDot(d, f.x), vecDot(d, f.y)]
        },
      }
    }

    const cyl = stepRecord(ent, 'CYLINDRICAL_SURFACE')
    if (cyl) {
      const f = this.readAxis2Placement3D(stepRefId(cyl.parameters[1]))
      const r = stepNumber(cyl.parameters[2]) ?? 1
      // Note: PCURVEs in STEP use radians or file angle unit! When evaluating `(u, v)`, `u` is always stored in radians internally.
      return {
        kind: 'cylinder',
        entityId: surfaceId,
        uPeriod: 2 * Math.PI,
        stepU: dAngle,
        stepV: Math.max(r * dAngle * 2, 1e6), // linear along v; no curvature along v!
        eval: (u, v) => {
          const radial = vecAdd(vecScale(f.x, Math.cos(u)), vecScale(f.y, Math.sin(u)))
          return {
            point: vecAdd(f.origin, vecAdd(vecScale(radial, r), vecScale(f.z, v))),
            normal: radial,
          }
        },
        invert: p => {
          const d = vecSub(p, f.origin)
          return [Math.atan2(vecDot(d, f.y), vecDot(d, f.x)), vecDot(d, f.z)]
        },
      }
    }

    const cone = stepRecord(ent, 'CONICAL_SURFACE')
    if (cone) {
      const f = this.readAxis2Placement3D(stepRefId(cone.parameters[1]))
      const r0 = stepNumber(cone.parameters[2]) ?? 0
      const semi = (stepNumber(cone.parameters[3]) ?? 0) * units.angleScale
      const tanA = Math.tan(semi)
      const cosA = Math.cos(semi)
      const sinA = Math.sin(semi)
      return {
        kind: 'cone',
        entityId: surfaceId,
        uPeriod: 2 * Math.PI,
        stepU: dAngle,
        stepV: 1e6,
        eval: (u, v) => {
          const radial = vecAdd(vecScale(f.x, Math.cos(u)), vecScale(f.y, Math.sin(u)))
          const rv = r0 + v * tanA
          const normal = vecNorm(vecSub(vecScale(radial, cosA), vecScale(f.z, sinA)))
          return {
            point: vecAdd(f.origin, vecAdd(vecScale(radial, rv), vecScale(f.z, v))),
            normal,
          }
        },
        invert: (p, hint) => {
          const d = vecSub(p, f.origin)
          const v = vecDot(d, f.z)
          const x = vecDot(d, f.x)
          const y = vecDot(d, f.y)
          if (Math.hypot(x, y) <= 1e-8) return [hint ? hint[0] : 0, v]
          const sign = r0 + v * tanA < -1e-9 ? -1 : 1
          return [Math.atan2(sign * y, sign * x), v]
        },
      }
    }

    const sphere = stepRecord(ent, 'SPHERICAL_SURFACE')
    if (sphere) {
      const f = this.readAxis2Placement3D(stepRefId(sphere.parameters[1]))
      const r = stepNumber(sphere.parameters[2]) ?? 1
      return {
        kind: 'sphere',
        entityId: surfaceId,
        uPeriod: 2 * Math.PI,
        stepU: dAngle,
        stepV: dAngle,
        eval: (u, v) => {
          const cv = Math.cos(v)
          const sv = Math.sin(v)
          const dir = vecAdd(
            vecScale(vecAdd(vecScale(f.x, Math.cos(u)), vecScale(f.y, Math.sin(u))), cv),
            vecScale(f.z, sv),
          )
          const normal = vecNorm(dir)
          return {
            point: vecAdd(f.origin, vecScale(normal, r)),
            normal,
          }
        },
        invert: (p, hint) => {
          const d = vecScale(vecSub(p, f.origin), 1 / (r || 1))
          const z = Math.min(1, Math.max(-1, vecDot(d, f.z)))
          const v = Math.asin(z)
          const x = vecDot(d, f.x)
          const y = vecDot(d, f.y)
          if (Math.hypot(x, y) <= 1e-8) return [hint ? hint[0] : 0, v]
          return [Math.atan2(y, x), v]
        },
      }
    }

    const torus = stepRecord(ent, 'TOROIDAL_SURFACE') ?? stepRecord(ent, 'DEGENERATE_TOROIDAL_SURFACE')
    if (torus) {
      const f = this.readAxis2Placement3D(stepRefId(torus.parameters[1]))
      const maj = stepNumber(torus.parameters[2]) ?? 1
      const min = stepNumber(torus.parameters[3]) ?? 0.25
      return {
        kind: 'torus',
        entityId: surfaceId,
        uPeriod: 2 * Math.PI,
        vPeriod: 2 * Math.PI,
        stepU: dAngle,
        stepV: dAngle,
        eval: (u, v) => {
          const radial = vecAdd(vecScale(f.x, Math.cos(u)), vecScale(f.y, Math.sin(u)))
          const ringR = maj + min * Math.cos(v)
          const normal = vecNorm(vecAdd(vecScale(radial, Math.cos(v)), vecScale(f.z, Math.sin(v))))
          return {
            point: vecAdd(f.origin, vecAdd(vecScale(radial, ringR), vecScale(f.z, min * Math.sin(v)))),
            normal,
          }
        },
        invert: p => {
          const d = vecSub(p, f.origin)
          const x = vecDot(d, f.x)
          const y = vecDot(d, f.y)
          const z = vecDot(d, f.z)
          const u = Math.atan2(y, x)
          const rho = Math.hypot(x, y) - maj
          const v = Math.atan2(z, rho)
          return [u, v]
        },
      }
    }

    const extrude = stepRecord(ent, 'SURFACE_OF_LINEAR_EXTRUSION')
    if (extrude) {
      const curveId = stepRefId(extrude.parameters[1])
      const vec = this.readVector3(stepRefId(extrude.parameters[2]))
      if (curveId === undefined) return undefined
      const samples = this.sampleCurve3D(curveId, units)
      if (samples.length < 2) return undefined
      const nSeg = samples.length - 1
      const dirLen = vecLen(vec) || 1
      const evalCurve = (u: number): { pt: [number, number, number]; tan: [number, number, number] } => {
        const s = Math.min(1, Math.max(0, u)) * nSeg
        const idx = Math.min(nSeg - 1, Math.floor(s))
        const frac = s - idx
        const a = samples[idx]!
        const b = samples[idx + 1]!
        return {
          pt: [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac, a[2] + (b[2] - a[2]) * frac],
          tan: vecNorm(vecSub(b, a), [1, 0, 0]),
        }
      }
      return {
        kind: 'extrusion',
        entityId: surfaceId,
        uDomain: [0, 1],
        stepU: 1 / Math.max(8, nSeg),
        stepV: 1e6,
        eval: (u, v) => {
          const c = evalCurve(u)
          return {
            point: vecAdd(c.pt, vecScale(vec, v)),
            normal: vecNorm(vecCross(c.tan, vec)),
          }
        },
        invert: p => {
          const unitDir = vecScale(vec, 1 / dirLen)
          let bestU = 0
          let bestV = 0
          let bestD = Infinity
          for (let i = 0; i < nSeg; i++) {
            const a = samples[i]!
            const b = samples[i + 1]!
            const ab = vecSub(b, a)
            // Project orthogonal to extrusion direction `unitDir` to solve continuous segment fraction `t in [0, 1]`.
            const abPerp = vecSub(ab, vecScale(unitDir, vecDot(ab, unitDir)))
            const ap = vecSub(p, a)
            const apPerp = vecSub(ap, vecScale(unitDir, vecDot(ap, unitDir)))
            const denom = vecDot(abPerp, abPerp)
            const t = denom > 1e-16 ? Math.min(1, Math.max(0, vecDot(apPerp, abPerp) / denom)) : 0
            const c: [number, number, number] = [
              a[0] + ab[0] * t,
              a[1] + ab[1] * t,
              a[2] + ab[2] * t,
            ]
            const v = vecDot(vecSub(p, c), unitDir) / dirLen
            const reconstructed = vecAdd(c, vecScale(vec, v))
            const d = vecDist(p, reconstructed)
            if (d < bestD) {
              bestD = d
              bestU = (i + t) / nSeg
              bestV = v
            }
          }
          return [bestU, bestV]
        },
      }
    }

    const rev = stepRecord(ent, 'SURFACE_OF_REVOLUTION')
    if (rev) {
      const curveId = stepRefId(rev.parameters[1])
      const axisFrame = this.readAxis2Placement3D(stepRefId(rev.parameters[2]))
      if (curveId === undefined) return undefined
      const samples = this.sampleCurve3D(curveId, units)
      if (samples.length < 2) return undefined
      const nSeg = samples.length - 1
      const evalCurve = (v: number): { pt: [number, number, number]; tan: [number, number, number] } => {
        const s = Math.min(1, Math.max(0, v)) * nSeg
        const idx = Math.min(nSeg - 1, Math.floor(s))
        const frac = s - idx
        const a = samples[idx]!
        const b = samples[idx + 1]!
        return {
          pt: [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac, a[2] + (b[2] - a[2]) * frac],
          tan: vecNorm(vecSub(b, a), axisFrame.z),
        }
      }
      const rotateAroundAxis = (pt: StepVec3, angle: number): [number, number, number] => {
        const rel = vecSub(pt, axisFrame.origin)
        const axial = vecScale(axisFrame.z, vecDot(rel, axisFrame.z))
        const perp = vecSub(rel, axial)
        const cross = vecCross(axisFrame.z, perp)
        return vecAdd(
          axisFrame.origin,
          vecAdd(axial, vecAdd(vecScale(perp, Math.cos(angle)), vecScale(cross, Math.sin(angle)))),
        )
      }
      return {
        kind: 'revolution',
        entityId: surfaceId,
        uPeriod: 2 * Math.PI,
        vDomain: [0, 1],
        stepU: dAngle,
        stepV: 1 / Math.max(8, nSeg),
        eval: (u, v) => {
          const c = evalCurve(v)
          const point = rotateAroundAxis(c.pt, u)
          const du = vecCross(axisFrame.z, vecSub(point, axisFrame.origin))
          const dv = vecSub(rotateAroundAxis(vecAdd(c.pt, c.tan), u), point)
          return {
            point,
            normal: vecNorm(vecCross(du, dv)),
          }
        },
        invert: p => {
          const rel = vecSub(p, axisFrame.origin)
          const zVal = vecDot(rel, axisFrame.z)
          const radVal = vecLen(vecSub(rel, vecScale(axisFrame.z, zVal)))
          let bestV = 0
          let bestErr = Infinity
          for (let i = 0; i < nSeg; i++) {
            const aRel = vecSub(samples[i]!, axisFrame.origin)
            const az = vecDot(aRel, axisFrame.z)
            const ar = vecLen(vecSub(aRel, vecScale(axisFrame.z, az)))
            const bRel = vecSub(samples[i + 1]!, axisFrame.origin)
            const bz = vecDot(bRel, axisFrame.z)
            const br = vecLen(vecSub(bRel, vecScale(axisFrame.z, bz)))
            const dz = bz - az
            const dr = br - ar
            const denom = dz * dz + dr * dr
            const t = denom > 1e-16 ? Math.min(1, Math.max(0, ((zVal - az) * dz + (radVal - ar) * dr) / denom)) : 0
            const cz = az + dz * t
            const cr = ar + dr * t
            const err = Math.hypot(cz - zVal, cr - radVal)
            if (err < bestErr) {
              bestErr = err
              bestV = (i + t) / nSeg
            }
          }
          const c0 = vecSub(evalCurve(bestV).pt, axisFrame.origin)
          const cPerp = vecSub(c0, vecScale(axisFrame.z, vecDot(c0, axisFrame.z)))
          const refX = vecLen(cPerp) > 1e-10 ? vecNorm(cPerp) : axisFrame.x
          const refY = vecNorm(vecCross(axisFrame.z, refX))
          const u = Math.atan2(vecDot(rel, refY), vecDot(rel, refX))
          return [u, bestV]
        },
      }
    }

    const bsurf =
      stepRecord(ent, 'B_SPLINE_SURFACE') ??
      stepRecord(ent, 'B_SPLINE_SURFACE_WITH_KNOTS') ??
      stepRecord(ent, 'QUASI_UNIFORM_SURFACE') ??
      stepRecord(ent, 'BEZIER_SURFACE') ??
      stepRecord(ent, 'UNIFORM_SURFACE')
    if (bsurf) {
      const off = bsurf.parameters[0]?.kind === 'string' ? 1 : 0
      const uDeg = Math.max(1, Math.round(stepNumber(bsurf.parameters[off]) ?? 1))
      const vDeg = Math.max(1, Math.round(stepNumber(bsurf.parameters[off + 1]) ?? 1))
      const gridParam = bsurf.parameters[off + 2]
      const uClosed = stepBoolean(bsurf.parameters[off + 4]) ?? false
      const vClosed = stepBoolean(bsurf.parameters[off + 5]) ?? false
      if (!gridParam || gridParam.kind !== 'list' || gridParam.items.length < 2) return undefined
      const grid: [number, number, number][][] = []
      for (const rowVal of gridParam.items) {
        const ids = stepRefList(rowVal) ?? []
        grid.push(ids.map(id => this.readPoint3(id)))
      }
      const nU = grid.length
      const nV = grid[0]?.length ?? 0
      if (nU < 2 || nV < 2) return undefined

      const knotsRec = stepRecord(ent, 'B_SPLINE_SURFACE_WITH_KNOTS')
      const kOff =
        knotsRec && knotsRec.parameters.length >= 12
          ? 8
          : knotsRec && knotsRec.parameters.length >= 6
            ? 1
            : 0
      const uKnots = buildKnotVector(knotsRec, ent, uDeg, nU, kOff + 0, kOff + 2)
      const vKnots = buildKnotVector(knotsRec, ent, vDeg, nV, kOff + 1, kOff + 3)

      const ratRec = stepRecord(ent, 'RATIONAL_B_SPLINE_SURFACE')
      let weights: number[][] | undefined
      const wParam = ratRec?.parameters[ratRec.parameters.length - 1]
      if (wParam?.kind === 'list') {
        weights = wParam.items.map(row => stepNumberList(row) ?? [])
      }

      const uMin = uKnots[uDeg]!
      const uMax = uKnots[uKnots.length - 1 - uDeg]!
      const vMin = vKnots[vDeg]!
      const vMax = vKnots[vKnots.length - 1 - vDeg]!

      const evalPos = (u: number, v: number): [number, number, number] => {
        const bu = bsplineBasis(uDeg, uKnots, u, nU)
        const bv = bsplineBasis(vDeg, vKnots, v, nV)
        let wx = 0, wy = 0, wz = 0, wSum = 0
        for (let i = 0; i < nU; i++) {
          const ui = bu[i]!
          if (ui === 0) continue
          const row = grid[i]!
          const wRow = weights?.[i]
          for (let j = 0; j < nV; j++) {
            const vj = bv[j]!
            if (vj === 0) continue
            const w = ui * vj * (wRow?.[j] ?? 1)
            const p = row[j]!
            wx += w * p[0]
            wy += w * p[1]
            wz += w * p[2]
            wSum += w
          }
        }
        return wSum > 1e-16 ? [wx / wSum, wy / wSum, wz / wSum] : [...grid[0]![0]!]
      }

      const uSpanCount = Math.max(1, new Set(uKnots.slice(uDeg, uKnots.length - uDeg)).size - 1)
      const vSpanCount = Math.max(1, new Set(vKnots.slice(vDeg, vKnots.length - vDeg)).size - 1)
      const stepU = uDeg === 1 && !weights ? (uMax - uMin) / Math.max(1, nU - 1) : (uMax - uMin) / (uSpanCount * this.splineSegmentsPerSpan)
      const stepV = vDeg === 1 && !weights ? (vMax - vMin) / Math.max(1, nV - 1) : (vMax - vMin) / (vSpanCount * this.splineSegmentsPerSpan)
      const epsU = Math.max(1e-7, (uMax - uMin) * 1e-5)
      const epsV = Math.max(1e-7, (vMax - vMin) * 1e-5)

      const evalWithNormal = (u: number, v: number): EvaluatedSurfacePoint => {
        const point = evalPos(u, v)
        const uA = Math.max(uMin, u - epsU)
        const uB = Math.min(uMax, u + epsU)
        const vA = Math.max(vMin, v - epsV)
        const vB = Math.min(vMax, v + epsV)
        const du = vecScale(vecSub(evalPos(uB, v), evalPos(uA, v)), 1 / Math.max(1e-12, uB - uA))
        const dv = vecScale(vecSub(evalPos(u, vB), evalPos(u, vA)), 1 / Math.max(1e-12, vB - vA))
        return {
          point,
          normal: vecNorm(vecCross(du, dv)),
        }
      }

      // Coarse seed grid for fast 3D->(u,v) point inversion when PCURVE is absent.
      const seedNU = Math.min(24, Math.max(8, uSpanCount * 4))
      const seedNV = Math.min(24, Math.max(8, vSpanCount * 4))
      let seeds: { u: number; v: number; p: [number, number, number] }[] | undefined

      const desc: SurfaceDescriptor = {
        kind: 'bspline',
        entityId: surfaceId,
        uDomain: [uMin, uMax],
        vDomain: [vMin, vMax],
        eval: evalWithNormal,
        invert: (target, hint) => {
          let u = hint ? Math.min(uMax, Math.max(uMin, hint[0])) : 0.5 * (uMin + uMax)
          let v = hint ? Math.min(vMax, Math.max(vMin, hint[1])) : 0.5 * (vMin + vMax)
          let bestErr = vecDist(evalPos(u, v), target)
          if (!hint || bestErr > 1e-2) {
            if (!seeds) {
              seeds = []
              for (let i = 0; i <= seedNU; i++) {
                const su = uMin + ((uMax - uMin) * i) / seedNU
                for (let j = 0; j <= seedNV; j++) {
                  const sv = vMin + ((vMax - vMin) * j) / seedNV
                  seeds.push({ u: su, v: sv, p: evalPos(su, sv) })
                }
              }
            }
            for (const s of seeds) {
              const d = vecDist(s.p, target)
              if (d < bestErr) {
                bestErr = d
                u = s.u
                v = s.v
              }
            }
          }
          // Damped Gauss-Newton refinement in (u, v).
          for (let it = 0; it < 12; it++) {
            const cur = evalPos(u, v)
            const r = vecSub(target, cur)
            if (vecLen(r) <= 1e-8) break
            const uA = Math.max(uMin, u - epsU), uB = Math.min(uMax, u + epsU)
            const vA = Math.max(vMin, v - epsV), vB = Math.min(vMax, v + epsV)
            const su = vecScale(vecSub(evalPos(uB, v), evalPos(uA, v)), 1 / Math.max(1e-12, uB - uA))
            const sv = vecScale(vecSub(evalPos(u, vB), evalPos(u, vA)), 1 / Math.max(1e-12, vB - vA))
            const g11 = vecDot(su, su) + 1e-12
            const g12 = vecDot(su, sv)
            const g22 = vecDot(sv, sv) + 1e-12
            const det = g11 * g22 - g12 * g12
            if (Math.abs(det) <= 1e-20) break
            const b1 = vecDot(su, r)
            const b2 = vecDot(sv, r)
            const du = (g22 * b1 - g12 * b2) / det
            const dv = (g11 * b2 - g12 * b1) / det
            u = Math.min(uMax, Math.max(uMin, u + du))
            v = Math.min(vMax, Math.max(vMin, v + dv))
          }
          return [u, v]
        },
      }
      if (stepU > 0) desc.stepU = stepU
      if (stepV > 0) desc.stepV = stepV
      if (uClosed && uMax > uMin) desc.uPeriod = uMax - uMin
      if (vClosed && vMax > vMin) desc.vPeriod = vMax - vMin
      return desc
    }

    return undefined
  }

  // -------------------------------------------------------------------------
  // Face Trim Loop Extraction (PCURVE + 3D Fallback + Periodic Seam Handling)
  // -------------------------------------------------------------------------

  private findPcurvesForSurface(edgeGeomId: number, surfaceId: number): number[] {
    const ent = this.map.get(edgeGeomId)
    if (!ent) return []
    const out: number[] = []
    const pc = stepRecord(ent, 'PCURVE')
    if (pc && stepRefId(pc.parameters[1]) === surfaceId) {
      const defRepId = stepRefId(pc.parameters[2])
      const defEnt = defRepId !== undefined ? this.map.get(defRepId) : undefined
      const defRec = defEnt ? stepRecord(defEnt, 'DEFINITIONAL_REPRESENTATION') : undefined
      const c2d = defRec ? (stepRefList(defRec.parameters[1]) ?? [])[0] : undefined
      if (c2d !== undefined) out.push(c2d)
    }
    const sc =
      stepRecord(ent, 'SURFACE_CURVE') ??
      stepRecord(ent, 'SEAM_CURVE') ??
      stepRecord(ent, 'INTERSECTION_CURVE')
    if (sc && sc.parameters[2]?.kind === 'list') {
      for (const item of sc.parameters[2].items) {
        const pid = stepRefId(item)
        if (pid === undefined) continue
        const pEnt = this.map.get(pid)
        const pRec = pEnt ? stepRecord(pEnt, 'PCURVE') : undefined
        if (pRec && stepRefId(pRec.parameters[1]) === surfaceId) {
          const defRepId = stepRefId(pRec.parameters[2])
          const defEnt = defRepId !== undefined ? this.map.get(defRepId) : undefined
          const defRec = defEnt ? stepRecord(defEnt, 'DEFINITIONAL_REPRESENTATION') : undefined
          const c2d = defRec ? (stepRefList(defRec.parameters[1]) ?? [])[0] : undefined
          if (c2d !== undefined) out.push(c2d)
        }
      }
    }
    return out
  }

  private extractFaceLoops(
    faceEnt: StepEntity,
    surface: SurfaceDescriptor,
    surfaceId: number,
    units: UnitContext,
  ): {
    uvLoops: { uvs: StepVec2[]; isOuter: boolean }[]
    edges3D: { edgeId?: number; edgeKey?: string; points: [number, number, number][] }[]
  } {
    const faceRec = stepRecord(faceEnt, 'ADVANCED_FACE') ?? stepRecord(faceEnt, 'FACE_SURFACE')
    if (!faceRec) return { uvLoops: [], edges3D: [] }
    const boundIds = stepRefList(faceRec.parameters[1]) ?? []

    const uvLoops: { uvs: StepVec2[]; isOuter: boolean }[] = []
    const edges3D: { edgeId?: number; edgeKey?: string; points: [number, number, number][] }[] = []

    for (const boundId of boundIds) {
      const boundEnt = this.map.get(boundId)
      if (!boundEnt) continue
      const isOuter = boundEnt.records.some(r => r.typeName === 'FACE_OUTER_BOUND')
      const boundRec = stepRecord(boundEnt, 'FACE_OUTER_BOUND') ?? stepRecord(boundEnt, 'FACE_BOUND')
      if (!boundRec) continue
      const loopId = stepRefId(boundRec.parameters[1])
      const boundOri = stepBoolean(boundRec.parameters[2]) ?? true
      const loopEnt = loopId !== undefined ? this.map.get(loopId) : undefined
      if (!loopEnt) continue

      const polyLoop = stepRecord(loopEnt, 'POLY_LOOP')
      if (polyLoop) {
        let ptIds = stepRefList(polyLoop.parameters[1]) ?? []
        if (!boundOri) ptIds = [...ptIds].reverse()
        const pts3 = ptIds.map(id => this.readPoint3(id))
        if (pts3.length >= 2) {
          for (let i = 0; i < pts3.length; i++) {
            const idA = ptIds[i]!
            const idB = ptIds[(i + 1) % pts3.length]!
            const pA = pts3[i]!
            const pB = pts3[(i + 1) % pts3.length]!
            const key = idA < idB ? `P:${idA}:${idB}` : `P:${idB}:${idA}`
            edges3D.push({ edgeKey: key, points: [pA, pB] })
          }
        }
        const uvs: StepVec2[] = []
        let prevUV: StepVec2 | undefined
        for (const p of pts3) {
          let uv = surface.invert(p, prevUV)
          uv = this.unwrapPeriodic(uv, prevUV, surface)
          uvs.push(uv)
          prevUV = uv
        }
        if (uvs.length >= 3) uvLoops.push({ uvs, isOuter })
        continue
      }

      const vertexLoop = stepRecord(loopEnt, 'VERTEX_LOOP')
      if (vertexLoop) {
        // Pole degeneracy marker; handled automatically by periodic cap closure below.
        continue
      }

      const edgeLoop = stepRecord(loopEnt, 'EDGE_LOOP')
      if (!edgeLoop) continue
      let oeIds = stepRefList(edgeLoop.parameters[1]) ?? []
      if (!boundOri) oeIds = [...oeIds].reverse()

      // First evaluate each oriented edge's 3D polyline and candidate 2D PCURVE polylines.
      interface EdgeEval {
        pts3: [number, number, number][]
        pcurveCandidates: StepVec2[][]
      }
      const edgeEvals: EdgeEval[] = []

      for (const oeId of oeIds) {
        const oeEnt = this.map.get(oeId)
        const oeRec = oeEnt ? stepRecord(oeEnt, 'ORIENTED_EDGE') : undefined
        if (!oeRec) continue
        const edgeId = stepRefId(oeRec.parameters[3])
        const oeOri = (stepBoolean(oeRec.parameters[4]) ?? true) === boundOri
        const edgeEnt = edgeId !== undefined ? this.map.get(edgeId) : undefined
        const edgeCurve = edgeEnt ? stepRecord(edgeEnt, 'EDGE_CURVE') : undefined
        if (!edgeCurve) continue

        const vStartRaw = this.readPoint3(stepRefId(edgeCurve.parameters[1]))
        const vEndRaw = this.readPoint3(stepRefId(edgeCurve.parameters[2]))
        const edgeSameSense = stepBoolean(edgeCurve.parameters[3]) ?? true
        const geomId = stepRefId(edgeCurve.parameters[4])
        // Wait: in ISO 10303-42, EDGE_CURVE is (name, edge_start, edge_end, edge_geometry, same_sense)!
        // Let's check parameter indices 3 vs 4!
        const geomIdActual = stepRefId(edgeCurve.parameters[3]) ?? geomId
        const sameSenseActual =
          stepBoolean(edgeCurve.parameters[4]) ?? stepBoolean(edgeCurve.parameters[3]) ?? edgeSameSense
        const startPt = oeOri ? vStartRaw : vEndRaw
        const endPt = oeOri ? vEndRaw : vStartRaw
        const netSense = oeOri ? sameSenseActual : !sameSenseActual

        const pts3 =
          geomIdActual !== undefined
            ? this.sampleCurve3D(geomIdActual, units, startPt, endPt, netSense)
            : [startPt, endPt]
        if (pts3.length >= 2) {
          edges3D.push(
            edgeId !== undefined
              ? { edgeId, edgeKey: `E:${edgeId}`, points: pts3 }
              : { points: pts3 },
          )
        }

        const pcurveCandidates: StepVec2[][] = []
        if (geomIdActual !== undefined) {
          const pcIds = this.findPcurvesForSurface(geomIdActual, surfaceId)
          if (pcIds.length > 0) {
            const uScale = surface.uPeriod ? units.angleScale : 1
            const vScale = surface.vPeriod || surface.kind === 'sphere' ? units.angleScale : 1
            const invStartRaw = surface.invert(startPt)
            const invEndRaw = surface.invert(endPt, invStartRaw)
            const trimStartP: StepVec2 = [invStartRaw[0] / (uScale || 1), invStartRaw[1] / (vScale || 1)]
            const trimEndP: StepVec2 = [invEndRaw[0] / (uScale || 1), invEndRaw[1] / (vScale || 1)]
            for (const pc2dId of pcIds) {
              const raw2d = this.sampleCurve2D(pc2dId, units, trimStartP, trimEndP, netSense)
              if (raw2d.length >= 2) {
                pcurveCandidates.push(raw2d.map(uv => [uv[0] * uScale, uv[1] * vScale]))
              }
            }
          }
        }
        edgeEvals.push({ pts3, pcurveCandidates })
      }

      if (edgeEvals.length === 0) continue

      // Assemble continuous UV loop across edges, choosing the right seam PCURVE when multiple exist.
      // Swept surfaces (`extrusion`, `revolution`) use normalized [0, 1] chord parameterization, so invert 3D edges directly.
      const allHavePcurve =
        surface.kind !== 'extrusion' &&
        surface.kind !== 'revolution' &&
        edgeEvals.every(e => e.pcurveCandidates.length > 0)
      const loopUVs: StepVec2[] = []

      if (allHavePcurve) {
        let prevEnd: StepVec2 | undefined
        for (let idx = 0; idx < edgeEvals.length; idx++) {
          const e = edgeEvals[idx]!
          let chosen = e.pcurveCandidates[0]!
          if (e.pcurveCandidates.length > 1) {
            if (prevEnd) {
              let bestD = Infinity
              for (const cand of e.pcurveCandidates) {
                const d = Math.hypot(cand[0]![0] - prevEnd[0], cand[0]![1] - prevEnd[1])
                if (d < bestD) {
                  bestD = d
                  chosen = cand
                }
              }
            } else if (edgeEvals.length > 1) {
              const nextCands = edgeEvals[1]!.pcurveCandidates
              let bestD = Infinity
              for (const cand of e.pcurveCandidates) {
                const candEnd = cand[cand.length - 1]!
                for (const nc of nextCands) {
                  const d = Math.hypot(candEnd[0] - nc[0]![0], candEnd[1] - nc[0]![1])
                  if (d < bestD) {
                    bestD = d
                    chosen = cand
                  }
                }
              }
            }
          }
          // If periodic surface still has a 2*pi jump between adjacent PCURVEs, shift whole edge smoothly.
          let duShift = 0
          let dvShift = 0
          if (prevEnd) {
            if (surface.uPeriod) {
              duShift = Math.round((prevEnd[0] - chosen[0]![0]) / surface.uPeriod) * surface.uPeriod
            }
            if (surface.vPeriod) {
              dvShift = Math.round((prevEnd[1] - chosen[0]![1]) / surface.vPeriod) * surface.vPeriod
            }
          }
          for (let k = prevEnd ? 1 : 0; k < chosen.length; k++) {
            const pt: StepVec2 = [chosen[k]![0] + duShift, chosen[k]![1] + dvShift]
            loopUVs.push(pt)
          }
          const last = chosen[chosen.length - 1]!
          prevEnd = [last[0] + duShift, last[1] + dvShift]
        }
      } else {
        let prevUV: StepVec2 | undefined
        const isOnPole = (pt: StepVec3): boolean => {
          if (surface.kind !== 'cone' && surface.kind !== 'sphere' && surface.kind !== 'revolution') return false
          const surfEnt = this.map.get(surface.entityId)
          const rec = surfEnt?.records[0]
          const axId = rec ? stepRefId(rec.parameters[surface.kind === 'revolution' ? 2 : 1]) : undefined
          const frame = this.readAxis2Placement3D(axId)
          const rel = vecSub(pt, frame.origin)
          const perp = vecSub(rel, vecScale(frame.z, vecDot(rel, frame.z)))
          return vecLen(perp) <= 1e-7
        }
        for (const e of edgeEvals) {
          const startsAtPole = e.pts3.length >= 2 && isOnPole(e.pts3[0]!) && !isOnPole(e.pts3[e.pts3.length - 1]!)
          if (startsAtPole) {
            // Determine the true meridian angle `u` of this outgoing edge from its non-pole point.
            const nextPt = e.pts3[1]!
            let nextUV = surface.invert(nextPt, prevUV)
            nextUV = this.unwrapPeriodic(nextUV, prevUV, surface)
            const poleV = surface.invert(e.pts3[0]!, nextUV)[1]
            const poleStartUV: [number, number] = [nextUV[0], poleV]
            loopUVs.push(poleStartUV)
            prevUV = poleStartUV
            for (let k = 1; k < e.pts3.length; k++) {
              let uv = surface.invert(e.pts3[k]!, prevUV)
              uv = this.unwrapPeriodic(uv, prevUV, surface)
              loopUVs.push(uv)
              prevUV = uv
            }
          } else {
            for (let k = prevUV ? 1 : 0; k < e.pts3.length; k++) {
              let uv = surface.invert(e.pts3[k]!, prevUV)
              uv = this.unwrapPeriodic(uv, prevUV, surface)
              loopUVs.push(uv)
              prevUV = uv
            }
          }
        }
      }

      if (loopUVs.length >= 2) uvLoops.push({ uvs: loopUVs, isOuter })
    }

    return { uvLoops: this.closePeriodicLoops(uvLoops, surface), edges3D }
  }

  private unwrapPeriodic(uv: [number, number], prev: StepVec2 | undefined, surface: SurfaceDescriptor): [number, number] {
    if (!prev) return uv
    let [u, v] = uv
    if (surface.uPeriod) {
      const p = surface.uPeriod
      while (u - prev[0] > 0.5 * p) u -= p
      while (u - prev[0] < -0.5 * p) u += p
    }
    if (surface.vPeriod) {
      const p = surface.vPeriod
      while (v - prev[1] > 0.5 * p) v -= p
      while (v - prev[1] < -0.5 * p) v += p
    }
    return [u, v]
  }

  /**
   * Handle seam-free 360-degree periodic faces (such as a full cylindrical or conical tube bounded
   * by two 2*pi-winding circular loops, or a spherical/conical cap bounded by one 2*pi-winding loop).
   */
  private closePeriodicLoops(
    loops: { uvs: StepVec2[]; isOuter: boolean }[],
    surface: SurfaceDescriptor,
  ): { uvs: StepVec2[]; isOuter: boolean }[] {
    if (!surface.uPeriod || loops.length === 0) return loops
    const period = surface.uPeriod

    const winding = loops.map(l => {
      const first = l.uvs[0]!
      const last = l.uvs[l.uvs.length - 1]!
      return last[0] - first[0]
    })
    const openPeriodicIndices = winding
      .map((du, idx) => (Math.abs(Math.abs(du) - period) < 0.35 * period ? idx : -1))
      .filter(idx => idx >= 0)

    if (openPeriodicIndices.length === 0) return loops

    // Case 1: Two 2*pi-winding boundary loops (top and bottom of a seam-free cylinder / cone / sphere belt / torus).
    if (openPeriodicIndices.length === 2) {
      const i0 = openPeriodicIndices[0]!
      const i1 = openPeriodicIndices[1]!
      let loopA = [...loops[i0]!.uvs]
      let loopB = [...loops[i1]!.uvs]
      // Align loopA to run from uStart to uStart + period, and loopB to run from uStart + period back to uStart.
      if (loopA[loopA.length - 1]![0] < loopA[0]![0]) loopA.reverse()
      if (loopB[loopB.length - 1]![0] > loopB[0]![0]) loopB.reverse()
      const uStartA = loopA[0]![0]
      const uEndB = loopB[loopB.length - 1]![0]
      const shift = Math.round((uStartA - uEndB) / period) * period
      if (shift !== 0) loopB = loopB.map(p => [p[0] + shift, p[1]])

      const combined: StepVec2[] = [...loopA, ...loopB]
      const remaining = loops.filter((_, idx) => idx !== i0 && idx !== i1).map(l => ({ ...l, isOuter: false }))
      // Align any interior holes into `[uStartA, uStartA + period]`.
      for (const rem of remaining) {
        const cx = rem.uvs.reduce((acc, p) => acc + p[0], 0) / rem.uvs.length
        const targetMid = uStartA + 0.5 * period
        const hShift = Math.round((targetMid - cx) / period) * period
        if (hShift !== 0) rem.uvs = rem.uvs.map(p => [p[0] + hShift, p[1]])
      }
      return [{ uvs: combined, isOuter: true }, ...remaining]
    }

    // Case 2: Single 2*pi-winding loop on a sphere, cone, or polar surface of revolution (polar cap / dome / cone apex).
    if (
      openPeriodicIndices.length === 1 &&
      (surface.kind === 'sphere' || surface.kind === 'cone' || surface.kind === 'revolution')
    ) {
      const idx = openPeriodicIndices[0]!
      let cap = [...loops[idx]!.uvs]
      if (cap[cap.length - 1]![0] < cap[0]![0]) cap.reverse()
      const u0 = cap[0]![0]
      const u1 = cap[cap.length - 1]![0]
      const avgV = cap.reduce((s, p) => s + p[1], 0) / cap.length
      let poleV = avgV >= 0 ? 0.5 * Math.PI : -0.5 * Math.PI
      if (surface.kind === 'cone') {
        const e0 = surface.eval(0, 0).point
        const e1 = surface.eval(0, 1).point
        poleV = vecDist(e0, e1) > 1e-9 ? -avgV : 0
        const coneRec = stepRecord(this.map.get(surface.entityId)!, 'CONICAL_SURFACE')
        if (coneRec) {
          const r0 = stepNumber(coneRec.parameters[2]) ?? 0
          const semi = (stepNumber(coneRec.parameters[3]) ?? 0) * this.docUnits.angleScaleToRad
          if (Math.abs(Math.tan(semi)) > 1e-9) poleV = -r0 / Math.tan(semi)
        }
      } else if (surface.kind === 'revolution') {
        // Choose whichever end (`v = 0` or `v = 1`) of the revolved curve lies on the revolution axis.
        const spread0 = vecDist(surface.eval(0, 0).point, surface.eval(Math.PI, 0).point)
        const spread1 = vecDist(surface.eval(0, 1).point, surface.eval(Math.PI, 1).point)
        poleV = spread0 <= spread1 ? 0 : 1
      }
      const combined: StepVec2[] = [...cap, [u1, poleV], [u0, poleV]]
      const remaining = loops.filter((_, k) => k !== idx).map(l => ({ ...l, isOuter: false }))
      return [{ uvs: combined, isOuter: true }, ...remaining]
    }

    return loops
  }

  // -------------------------------------------------------------------------
  // Face, Shell, Solid & Tessellated Item Extraction
  // -------------------------------------------------------------------------

  private triangulateFaceEntity(
    faceEnt: StepEntity,
    units: UnitContext,
    transform: StepMat4,
    invertShell: boolean,
    inheritedColor: StepColor | undefined,
    outPos: number[],
    outNorm: number[],
    outIdx: number[],
    outFaces: StepFaceGroup[],
    outEdges: StepPolyline3D[],
    seenEdgeKeys?: Set<string>,
  ): void {
    const faceRec = stepRecord(faceEnt, 'ADVANCED_FACE') ?? stepRecord(faceEnt, 'FACE_SURFACE')
    if (!faceRec) return
    const surfaceId = stepRefId(faceRec.parameters[2])
    const sameSense = (stepBoolean(faceRec.parameters[3]) ?? true) !== invertShell
    if (surfaceId === undefined) return
    const surface = this.buildSurface(surfaceId, units)
    if (!surface) return

    const faceColor = this.itemColors.get(faceEnt.id) ?? this.itemColors.get(surfaceId) ?? inheritedColor
    const { uvLoops, edges3D } = this.extractFaceLoops(faceEnt, surface, surfaceId, units)
    for (const edge of edges3D) {
      if (edge.edgeKey !== undefined && seenEdgeKeys !== undefined) {
        if (seenEdgeKeys.has(edge.edgeKey)) continue
        seenEdgeKeys.add(edge.edgeKey)
      }
      const transformed = edge.points.map(p => transformPoint(transform, p))
      const edgeColor = (edge.edgeId !== undefined ? this.itemColors.get(edge.edgeId) : undefined) ?? faceColor
      outEdges.push({
        points: transformed,
        ...(edge.edgeId !== undefined ? { entityId: edge.edgeId } : {}),
        ...(edgeColor !== undefined ? { color: edgeColor } : {}),
      })
    }
    if (uvLoops.length === 0) return

    // Pick outer loop (explicit FACE_OUTER_BOUND, or largest absolute UV area).
    let outerIdx = uvLoops.findIndex(l => l.isOuter)
    if (outerIdx < 0) {
      let maxArea = -1
      outerIdx = 0
      for (let i = 0; i < uvLoops.length; i++) {
        const area = Math.abs(signedArea2D(uvLoops[i]!.uvs))
        if (area > maxArea) {
          maxArea = area
          outerIdx = i
        }
      }
    }
    const outer = uvLoops[outerIdx]!.uvs
    const holes = uvLoops.filter((_, idx) => idx !== outerIdx).map(l => l.uvs)

    const stepU = surface.kind === 'plane' ? undefined : surface.stepU
    const stepV = surface.kind === 'plane' ? undefined : surface.stepV
    const { uvs, triangles } = triangulateUVDomain(outer, holes, stepU, stepV)
    if (triangles.length === 0) return

    // Determine whether 2D CCW `(u, v)` triangles already agree with `sameSense * surface.normal`.
    const detFlip = matDet3(transform) < 0
    const baseVertexOffset = outPos.length / 3
    const localNormals: [number, number, number][] = []
    const localPoints: [number, number, number][] = []

    for (const [u, v] of uvs) {
      const ev = surface.eval(u, v)
      const nLocal = sameSense ? ev.normal : vecScale(ev.normal, -1)
      localPoints.push(ev.point)
      localNormals.push(nLocal)
      const wp = transformPoint(transform, ev.point)
      let wn = transformDirection(transform, nLocal)
      if (detFlip) wn = vecScale(wn, -1)
      outPos.push(wp[0], wp[1], wp[2])
      outNorm.push(wn[0], wn[1], wn[2])
    }

    // Check geometric winding agreement against surface normal in local 3D space.
    let agreeSum = 0
    for (const [a, b, c] of triangles) {
      const pa = localPoints[a]!
      const pb = localPoints[b]!
      const pc = localPoints[c]!
      const geomCross = vecCross(vecSub(pb, pa), vecSub(pc, pa))
      const avgN = vecAdd(localNormals[a]!, vecAdd(localNormals[b]!, localNormals[c]!))
      agreeSum += vecDot(geomCross, avgN)
    }
    const flipWinding = (agreeSum < 0) !== detFlip

    const triStart = outIdx.length / 3
    for (const [a, b, c] of triangles) {
      if (flipWinding) outIdx.push(baseVertexOffset + a, baseVertexOffset + c, baseVertexOffset + b)
      else outIdx.push(baseVertexOffset + a, baseVertexOffset + b, baseVertexOffset + c)
    }
    const fg: StepFaceGroup = {
      faceId: faceEnt.id,
      triangleStart: triStart,
      triangleCount: triangles.length,
    }
    if (faceColor) fg.color = faceColor
    outFaces.push(fg)
  }

  private appendUntrimmedSurface(
    surfEnt: StepEntity,
    units: UnitContext,
    transform: StepMat4,
    inheritedColor: StepColor | undefined,
    outPos: number[],
    outNorm: number[],
    outIdx: number[],
    outFaces: StepFaceGroup[],
    outEdges: StepPolyline3D[],
  ): void {
    const surface = this.buildSurface(surfEnt.id, units)
    if (!surface || !surface.uDomain || !surface.vDomain) return
    const [u0, u1] = surface.uDomain
    const [v0, v1] = surface.vDomain
    const outer: StepVec2[] = [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    ]
    const faceColor = this.itemColors.get(surfEnt.id) ?? inheritedColor
    const { uvs, triangles } = triangulateUVDomain(outer, [], surface.stepU, surface.stepV)
    if (triangles.length === 0) return

    const baseOffset = outPos.length / 3
    const detFlip = matDet3(transform) < 0
    for (const [u, v] of uvs) {
      const ev = surface.eval(u, v)
      const wp = transformPoint(transform, ev.point)
      let wn = transformDirection(transform, ev.normal)
      if (detFlip) wn = vecScale(wn, -1)
      outPos.push(wp[0], wp[1], wp[2])
      outNorm.push(wn[0], wn[1], wn[2])
    }
    const triStart = outIdx.length / 3
    for (const [a, b, c] of triangles) {
      if (detFlip) outIdx.push(baseOffset + a, baseOffset + c, baseOffset + b)
      else outIdx.push(baseOffset + a, baseOffset + b, baseOffset + c)
    }
    const fg: StepFaceGroup = { faceId: surfEnt.id, triangleStart: triStart, triangleCount: triangles.length }
    if (faceColor) fg.color = faceColor
    outFaces.push(fg)

    // 4 boundary curves of the untrimmed patch.
    const nEdge = 16
    const loops: StepVec2[][] = [
      Array.from({ length: nEdge + 1 }, (_, i) => [u0 + ((u1 - u0) * i) / nEdge, v0] as StepVec2),
      Array.from({ length: nEdge + 1 }, (_, i) => [u1, v0 + ((v1 - v0) * i) / nEdge] as StepVec2),
      Array.from({ length: nEdge + 1 }, (_, i) => [u1 - ((u1 - u0) * i) / nEdge, v1] as StepVec2),
      Array.from({ length: nEdge + 1 }, (_, i) => [u0, v1 - ((v1 - v0) * i) / nEdge] as StepVec2),
    ]
    for (const l of loops) {
      const pts = l.map(([u, v]) => transformPoint(transform, surface.eval(u, v).point))
      outEdges.push(faceColor ? { points: pts, color: faceColor } : { points: pts })
    }
  }

  private appendTessellatedEntity(
    ent: StepEntity,
    transform: StepMat4,
    inheritedColor: StepColor | undefined,
    outPos: number[],
    outNorm: number[],
    outIdx: number[],
    outFaces: StepFaceGroup[],
  ): boolean {
    const tFace =
      stepRecord(ent, 'TRIANGULATED_FACE') ??
      stepRecord(ent, 'TRIANGULATED_SURFACE_SET') ??
      stepRecord(ent, 'COMPLEX_TRIANGULATED_FACE') ??
      stepRecord(ent, 'COMPLEX_TRIANGULATED_SURFACE_SET')
    if (!tFace) return false

    const coordsId = stepRefId(tFace.parameters[1])
    const coordsEnt = coordsId !== undefined ? this.map.get(coordsId) : undefined
    const coordsRec = coordsEnt ? stepRecord(coordsEnt, 'COORDINATES_LIST') : undefined
    if (!coordsRec || coordsRec.parameters[2]?.kind !== 'list') return false

    const rawPoints: [number, number, number][] = coordsRec.parameters[2].items.map(v => {
      const nums = stepNumberList(v) ?? []
      return transformPoint(transform, [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0])
    })

    const rawNormalsVal = tFace.parameters[3]
    const rawNormals: [number, number, number][] =
      rawNormalsVal?.kind === 'list'
        ? rawNormalsVal.items.map(v => {
            const nums = stepNumberList(v) ?? []
            return transformDirection(transform, [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 1])
          })
        : []

    // `tessellated_face` subtypes carry `geometric_link` at index 4 (`pnindex` at 5), whereas `tessellated_surface_set` subtypes have `pnindex` at 4.
    const isTessFace = tFace.typeName.endsWith('_FACE')
    const pnindex = stepNumberList(tFace.parameters[isTessFace ? 5 : 4])
    const isComplex = tFace.typeName.startsWith('COMPLEX_')
    const rawTris: [number, number, number][] = []

    const mapIndex = (oneBased: number): number => {
      if (pnindex && pnindex.length >= oneBased && oneBased >= 1) {
        return Math.max(0, Math.round(pnindex[oneBased - 1]!) - 1)
      }
      return Math.max(0, Math.round(oneBased) - 1)
    }

    if (!isComplex) {
      const triList = tFace.parameters[tFace.parameters.length - 1]
      if (triList?.kind === 'list') {
        for (const item of triList.items) {
          const t = stepNumberList(item)
          if (t && t.length >= 3) rawTris.push([mapIndex(t[0]!), mapIndex(t[1]!), mapIndex(t[2]!)])
        }
      }
    } else {
      const strips = tFace.parameters[tFace.parameters.length - 2]
      const fans = tFace.parameters[tFace.parameters.length - 1]
      if (strips?.kind === 'list') {
        for (const stripVal of strips.items) {
          const s = stepNumberList(stripVal) ?? []
          for (let i = 0; i + 2 < s.length; i++) {
            const a = mapIndex(s[i]!)
            const b = mapIndex(s[i + 1]!)
            const c = mapIndex(s[i + 2]!)
            rawTris.push(i % 2 === 0 ? [a, b, c] : [b, a, c])
          }
        }
      }
      if (fans?.kind === 'list') {
        for (const fanVal of fans.items) {
          const f = stepNumberList(fanVal) ?? []
          for (let i = 1; i + 1 < f.length; i++) {
            rawTris.push([mapIndex(f[0]!), mapIndex(f[i]!), mapIndex(f[i + 1]!)])
          }
        }
      }
    }

    if (rawTris.length === 0) return false
    const baseOffset = outPos.length / 3
    const computedNormals = rawPoints.map(() => [0, 0, 0] as [number, number, number])
    for (const [i0, i1, i2] of rawTris) {
      const p0 = rawPoints[i0]
      const p1 = rawPoints[i1]
      const p2 = rawPoints[i2]
      if (!p0 || !p1 || !p2) continue
      const fn = vecCross(vecSub(p1, p0), vecSub(p2, p0))
      computedNormals[i0] = vecAdd(computedNormals[i0]!, fn)
      computedNormals[i1] = vecAdd(computedNormals[i1]!, fn)
      computedNormals[i2] = vecAdd(computedNormals[i2]!, fn)
    }

    for (let i = 0; i < rawPoints.length; i++) {
      const p = rawPoints[i]!
      const n =
        rawNormals.length === rawPoints.length
          ? rawNormals[i]!
          : rawNormals.length === 1
            ? rawNormals[0]!
            : vecNorm(computedNormals[i]!)
      outPos.push(p[0], p[1], p[2])
      outNorm.push(n[0], n[1], n[2])
    }

    const detFlip = matDet3(transform) < 0
    const triStart = outIdx.length / 3
    for (const [i0, i1, i2] of rawTris) {
      if (i0 >= rawPoints.length || i1 >= rawPoints.length || i2 >= rawPoints.length) continue
      if (detFlip) outIdx.push(baseOffset + i0, baseOffset + i2, baseOffset + i1)
      else outIdx.push(baseOffset + i0, baseOffset + i1, baseOffset + i2)
    }
    const faceColor = this.itemColors.get(ent.id) ?? inheritedColor
    const fg: StepFaceGroup = { faceId: ent.id, triangleStart: triStart, triangleCount: outIdx.length / 3 - triStart }
    if (faceColor) fg.color = faceColor
    outFaces.push(fg)
    return true
  }

  extractItemInto(
    itemId: number,
    units: UnitContext,
    worldTransform: StepMat4,
    inheritedColor: StepColor | undefined,
    meshes: StepMesh[],
    curves: StepPolyline3D[],
    depth = 0,
  ): { meshIndices: number[]; curveIndices: number[] } {
    if (depth > 24) return { meshIndices: [], curveIndices: [] }
    const ent = this.map.get(itemId)
    if (!ent) return { meshIndices: [], curveIndices: [] }

    const itemColor = this.itemColors.get(itemId) ?? inheritedColor
    const meshIndices: number[] = []
    const curveIndices: number[] = []
    // Apply representation length scale in local frame before parent worldTransform!
    const localToWorld = matMul(worldTransform, matScale(units.lengthScale))

    // MAPPED_ITEM -> REPRESENTATION_MAP(mapping_origin, mapped_representation)
    const mapped = stepRecord(ent, 'MAPPED_ITEM')
    if (mapped) {
      const mapSourceId = stepRefId(mapped.parameters[1])
      const mapTargetId = stepRefId(mapped.parameters[2])
      const mapSourceEnt = mapSourceId !== undefined ? this.map.get(mapSourceId) : undefined
      const repMap = mapSourceEnt ? stepRecord(mapSourceEnt, 'REPRESENTATION_MAP') : undefined
      if (repMap) {
        const originId = stepRefId(repMap.parameters[0])
        const mappedRepId = stepRefId(repMap.parameters[1])
        const fOrigin = this.readAxis2Placement3D(originId)
        const mOrigin = matFromFrame(vecScale(fOrigin.origin, units.lengthScale), fOrigin.x, fOrigin.y, fOrigin.z)
        const mTarget = this.readOperatorTransform(mapTargetId, units.lengthScale)
        const childWorld = matMul(worldTransform, matMul(mTarget, matRigidInverse(mOrigin)))
        if (mappedRepId !== undefined) {
          return this.extractRepresentationInto(mappedRepId, childWorld, itemColor, meshes, curves, depth + 1)
        }
      }
      return { meshIndices, curveIndices }
    }

    // Solid / Shell / Tessellated Solid -> emits one StepMesh
    const solidRec =
      stepRecord(ent, 'MANIFOLD_SOLID_BREP') ??
      stepRecord(ent, 'BREP_WITH_VOIDS') ??
      stepRecord(ent, 'FACETED_BREP')
    const shellBased =
      stepRecord(ent, 'SHELL_BASED_SURFACE_MODEL') ??
      stepRecord(ent, 'FACE_BASED_SURFACE_MODEL')
    const directShell = stepRecord(ent, 'CLOSED_SHELL') ?? stepRecord(ent, 'OPEN_SHELL')
    const tessContainer = stepRecord(ent, 'TESSELLATED_SOLID') ?? stepRecord(ent, 'TESSELLATED_SHELL')

    if (solidRec || shellBased || directShell || tessContainer || ent.records.some(r => r.typeName.includes('TRIANGULATED_'))) {
      const pos: number[] = []
      const norm: number[] = []
      const idx: number[] = []
      const faces: StepFaceGroup[] = []
      const edges: StepPolyline3D[] = []
      const seenEdgeKeys = new Set<string>()

      const collectShell = (shellId: number, invert: boolean): void => {
        const sEnt = this.map.get(shellId)
        if (!sEnt) return
        const shellColor = this.itemColors.get(shellId) ?? itemColor
        const sRec =
          stepRecord(sEnt, 'CLOSED_SHELL') ??
          stepRecord(sEnt, 'OPEN_SHELL') ??
          stepRecord(sEnt, 'CONNECTED_FACE_SET')
        if (sRec) {
          const faceIds = stepRefList(sRec.parameters[1]) ?? []
          for (const fid of faceIds) {
            const fEnt = this.map.get(fid)
            if (fEnt) {
              this.triangulateFaceEntity(
                fEnt,
                units,
                localToWorld,
                invert,
                shellColor,
                pos,
                norm,
                idx,
                faces,
                edges,
                seenEdgeKeys,
              )
            }
          }
        }
      }

      if (solidRec) {
        const name = stepText(solidRec.parameters[0]) ?? 'Solid'
        const outerShellId = stepRefId(solidRec.parameters[1])
        if (outerShellId !== undefined) collectShell(outerShellId, false)
        const voidsRec = stepRecord(ent, 'BREP_WITH_VOIDS')
        if (voidsRec) {
          const voidListParam = voidsRec.parameters[voidsRec.parameters.length - 1]
          for (const vid of stepRefList(voidListParam) ?? []) {
            const vEnt = this.map.get(vid)
            const osRec = vEnt ? stepRecord(vEnt, 'ORIENTED_CLOSED_SHELL') : undefined
            if (osRec) {
              const innerShell = stepRefId(osRec.parameters[2])
              const ori = stepBoolean(osRec.parameters[3]) ?? true
              if (innerShell !== undefined) collectShell(innerShell, !ori)
            } else {
              collectShell(vid, true)
            }
          }
        }
        if (idx.length > 0) {
          meshIndices.push(this.pushMesh(meshes, name || 'Solid', ent.id, pos, norm, idx, faces, edges, itemColor))
        }
        return { meshIndices, curveIndices }
      }

      if (shellBased) {
        const name = stepText(shellBased.parameters[0]) ?? 'SurfaceModel'
        for (const sid of stepRefList(shellBased.parameters[1]) ?? []) {
          collectShell(sid, false)
        }
        if (idx.length > 0) {
          meshIndices.push(this.pushMesh(meshes, name || 'SurfaceModel', ent.id, pos, norm, idx, faces, edges, itemColor))
        }
        return { meshIndices, curveIndices }
      }

      if (directShell) {
        const name = stepText(directShell.parameters[0]) ?? 'Shell'
        collectShell(ent.id, false)
        if (idx.length > 0) {
          meshIndices.push(this.pushMesh(meshes, name || 'Shell', ent.id, pos, norm, idx, faces, edges, itemColor))
        }
        return { meshIndices, curveIndices }
      }

      if (tessContainer) {
        const name = stepText(tessContainer.parameters[0]) ?? 'TessellatedSolid'
        const itemsParam =
          tessContainer.typeName === 'TESSELLATED_SHELL' ? tessContainer.parameters[1] : tessContainer.parameters[1]
        for (const subId of stepRefList(itemsParam) ?? []) {
          const subEnt = this.map.get(subId)
          if (subEnt) {
            this.appendTessellatedEntity(subEnt, localToWorld, itemColor, pos, norm, idx, faces)
          }
        }
        if (idx.length > 0) {
          meshIndices.push(this.pushMesh(meshes, name || 'TessellatedSolid', ent.id, pos, norm, idx, faces, edges, itemColor))
        }
        return { meshIndices, curveIndices }
      }

      if (this.appendTessellatedEntity(ent, localToWorld, itemColor, pos, norm, idx, faces) && idx.length > 0) {
        const rec0 = ent.records[0]!
        const name = stepText(rec0.parameters[0]) ?? 'TessellatedMesh'
        meshIndices.push(this.pushMesh(meshes, name || 'TessellatedMesh', ent.id, pos, norm, idx, faces, edges, itemColor))
        return { meshIndices, curveIndices }
      }
    }

    // GEOMETRIC_SET / GEOMETRIC_CURVE_SET (wireframes and untrimmed bounded surfaces)
    const geomSet = stepRecord(ent, 'GEOMETRIC_CURVE_SET') ?? stepRecord(ent, 'GEOMETRIC_SET')
    if (geomSet) {
      const pos: number[] = []
      const norm: number[] = []
      const idx: number[] = []
      const faces: StepFaceGroup[] = []
      const edges: StepPolyline3D[] = []
      for (const elemId of stepRefList(geomSet.parameters[1]) ?? []) {
        const elemEnt = this.map.get(elemId)
        if (!elemEnt) continue
        const elemColor = this.itemColors.get(elemId) ?? itemColor
      if (
        elemEnt.records.some(r =>
          [
            'B_SPLINE_SURFACE',
            'B_SPLINE_SURFACE_WITH_KNOTS',
            'QUASI_UNIFORM_SURFACE',
            'BEZIER_SURFACE',
            'UNIFORM_SURFACE',
            'RECTANGULAR_TRIMMED_SURFACE',
            'SURFACE',
          ].includes(r.typeName),
        )
      ) {
          this.appendUntrimmedSurface(elemEnt, units, localToWorld, elemColor, pos, norm, idx, faces, edges)
        } else if (elemEnt.records.some(r => r.typeName === 'ADVANCED_FACE' || r.typeName === 'FACE_SURFACE')) {
          this.triangulateFaceEntity(elemEnt, units, localToWorld, false, elemColor, pos, norm, idx, faces, edges)
        } else {
          const pts = this.sampleCurve3D(elemId, units)
          if (pts.length >= 2) {
            const transformed = pts.map(p => transformPoint(localToWorld, p))
            curveIndices.push(curves.length)
            curves.push(
              elemColor
                ? { entityId: elemId, points: transformed, color: elemColor }
                : { entityId: elemId, points: transformed },
            )
          }
        }
      }
      if (idx.length > 0) {
        const name = stepText(geomSet.parameters[0]) ?? 'SurfaceSet'
        meshIndices.push(this.pushMesh(meshes, name || 'SurfaceSet', ent.id, pos, norm, idx, faces, edges, itemColor))
      }
      return { meshIndices, curveIndices }
    }

    // Wireframe models (EDGE_BASED_WIREFRAME_MODEL / SHELL_BASED_WIREFRAME_MODEL / TESSELLATED_WIRE)
    const ebwm = stepRecord(ent, 'EDGE_BASED_WIREFRAME_MODEL') ?? stepRecord(ent, 'SHELL_BASED_WIREFRAME_MODEL')
    if (ebwm) {
      for (const setId of stepRefList(ebwm.parameters[1]) ?? []) {
        const setEnt = this.map.get(setId)
        const cEdgeSet = setEnt ? stepRecord(setEnt, 'CONNECTED_EDGE_SET') : undefined
        for (const edgeId of (cEdgeSet ? stepRefList(cEdgeSet.parameters[1]) : undefined) ?? []) {
          const edgeEnt = this.map.get(edgeId)
          const ec = edgeEnt ? stepRecord(edgeEnt, 'EDGE_CURVE') : undefined
          if (!ec) continue
          const p0 = this.readPoint3(stepRefId(ec.parameters[1]))
          const p1 = this.readPoint3(stepRefId(ec.parameters[2]))
          const geomId = stepRefId(ec.parameters[3])
          const sense = stepBoolean(ec.parameters[4]) ?? true
          const pts = geomId !== undefined ? this.sampleCurve3D(geomId, units, p0, p1, sense) : [p0, p1]
          if (pts.length >= 2) {
            curveIndices.push(curves.length)
            const cColor = this.itemColors.get(edgeId) ?? itemColor
            const transformed = pts.map(p => transformPoint(localToWorld, p))
            curves.push(cColor ? { entityId: edgeId, points: transformed, color: cColor } : { entityId: edgeId, points: transformed })
          }
        }
      }
      return { meshIndices, curveIndices }
    }

    const tessCurveSet = stepRecord(ent, 'TESSELLATED_CURVE_SET')
    if (tessCurveSet) {
      const coordsId = stepRefId(tessCurveSet.parameters[1])
      const coordsEnt = coordsId !== undefined ? this.map.get(coordsId) : undefined
      const coordsRec = coordsEnt ? stepRecord(coordsEnt, 'COORDINATES_LIST') : undefined
      const lineStrips = tessCurveSet.parameters[2]
      if (coordsRec && coordsRec.parameters[2]?.kind === 'list' && lineStrips?.kind === 'list') {
        const ptsAll = coordsRec.parameters[2].items.map(v => {
          const nums = stepNumberList(v) ?? []
          return transformPoint(localToWorld, [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0])
        })
        for (const stripVal of lineStrips.items) {
          const indices1 = stepNumberList(stripVal) ?? []
          const stripPts = indices1
            .map(i => ptsAll[Math.max(0, Math.round(i) - 1)])
            .filter((p): p is [number, number, number] => p !== undefined)
          if (stripPts.length >= 2) {
            curveIndices.push(curves.length)
            curves.push(itemColor ? { entityId: ent.id, points: stripPts, color: itemColor } : { entityId: ent.id, points: stripPts })
          }
        }
      }
      return { meshIndices, curveIndices }
    }

    const tessWire = stepRecord(ent, 'TESSELLATED_WIRE')
    if (tessWire) {
      for (const edgeItemId of stepRefList(tessWire.parameters[1]) ?? []) {
        const edgeItemEnt = this.map.get(edgeItemId)
        const tEdge =
          edgeItemEnt
            ? (stepRecord(edgeItemEnt, 'TESSELLATED_EDGE') ?? stepRecord(edgeItemEnt, 'TESSELLATED_CONNECTING_EDGE'))
            : undefined
        if (!tEdge) continue
        const coordsId = stepRefId(tEdge.parameters[1])
        const coordsEnt = coordsId !== undefined ? this.map.get(coordsId) : undefined
        const coordsRec = coordsEnt ? stepRecord(coordsEnt, 'COORDINATES_LIST') : undefined
        const indices1 = stepNumberList(tEdge.parameters[3]) ?? []
        if (coordsRec && coordsRec.parameters[2]?.kind === 'list' && indices1.length >= 2) {
          const ptsAll = coordsRec.parameters[2].items.map(v => {
            const nums = stepNumberList(v) ?? []
            return transformPoint(localToWorld, [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0])
          })
          const stripPts = indices1
            .map(i => ptsAll[Math.max(0, Math.round(i) - 1)])
            .filter((p): p is [number, number, number] => p !== undefined)
          if (stripPts.length >= 2) {
            const edgeColor = this.itemColors.get(edgeItemId) ?? itemColor
            curveIndices.push(curves.length)
            curves.push(edgeColor ? { entityId: edgeItemId, points: stripPts, color: edgeColor } : { entityId: edgeItemId, points: stripPts })
          }
        }
      }
      return { meshIndices, curveIndices }
    }

    // Standalone curve directly inside a SHAPE_REPRESENTATION
    if (
      ent.records.some(r =>
        ['LINE', 'CIRCLE', 'ELLIPSE', 'PARABOLA', 'HYPERBOLA', 'POLYLINE', 'TRIMMED_CURVE', 'COMPOSITE_CURVE', 'B_SPLINE_CURVE'].includes(
          r.typeName,
        ),
      )
    ) {
      const pts = this.sampleCurve3D(ent.id, units)
      if (pts.length >= 2) {
        curveIndices.push(curves.length)
        const transformed = pts.map(p => transformPoint(localToWorld, p))
        curves.push(itemColor ? { entityId: ent.id, points: transformed, color: itemColor } : { entityId: ent.id, points: transformed })
      }
    }

    return { meshIndices, curveIndices }
  }

  private pushMesh(
    meshes: StepMesh[],
    name: string,
    entityId: number,
    pos: number[],
    norm: number[],
    idx: number[],
    faces: StepFaceGroup[],
    edges: StepPolyline3D[],
    color: StepColor | undefined,
  ): number {
    const bounds = emptyBounds()
    for (let i = 0; i < pos.length; i += 3) {
      expandBounds(bounds, [pos[i]!, pos[i + 1]!, pos[i + 2]!])
    }
    const mesh: StepMesh = {
      name,
      entityId,
      positions: new Float32Array(pos),
      normals: new Float32Array(norm),
      indices: new Uint32Array(idx),
      faces,
      edges,
      bounds: finalizeBounds(bounds),
    }
    if (color) mesh.color = color
    const index = meshes.length
    meshes.push(mesh)
    return index
  }

  extractRepresentationInto(
    repId: number,
    worldTransform: StepMat4,
    inheritedColor: StepColor | undefined,
    meshes: StepMesh[],
    curves: StepPolyline3D[],
    depth = 0,
    plainRelChildren?: Map<number, number[]>,
  ): { meshIndices: number[]; curveIndices: number[] } {
    if (depth > 24) return { meshIndices: [], curveIndices: [] }
    const repEnt = this.map.get(repId)
    if (!repEnt) return { meshIndices: [], curveIndices: [] }
    const repRec = repEnt.records.find(r => r.typeName.endsWith('REPRESENTATION'))
    if (!repRec) return { meshIndices: [], curveIndices: [] }

    const itemIds = stepRefList(repRec.parameters[1]) ?? []
    const ctxId = stepRefId(repRec.parameters[2])
    const units = this.unitsForContext(ctxId)
    const repColor = this.itemColors.get(repId) ?? inheritedColor

    const meshIndices: number[] = []
    const curveIndices: number[] = []
    for (const itemId of itemIds) {
      const sub = this.extractItemInto(itemId, units, worldTransform, repColor, meshes, curves, depth + 1)
      meshIndices.push(...sub.meshIndices)
      curveIndices.push(...sub.curveIndices)
    }

    // Traverse identity SHAPE_REPRESENTATION_RELATIONSHIP links (e.g. empty parent SHAPE_REPRESENTATION -> ADVANCED_BREP_SHAPE_REPRESENTATION).
    const linked = plainRelChildren?.get(repId)
    if (linked) {
      for (const childRepId of linked) {
        const sub = this.extractRepresentationInto(
          childRepId,
          worldTransform,
          repColor,
          meshes,
          curves,
          depth + 1,
          plainRelChildren,
        )
        meshIndices.push(...sub.meshIndices)
        curveIndices.push(...sub.curveIndices)
      }
    }

    return { meshIndices, curveIndices }
  }
}

/**
 * Evaluate a single 3D curve entity (`LINE`, `CIRCLE`, `ELLIPSE`, `TRIMMED_CURVE`, `B_SPLINE_CURVE`, `POLYLINE`, etc.)
 * into an ordered 3D polyline.
 */
export function evaluateStepCurve(
  doc: StepDocument,
  entityId: number,
  options: StepTessellationOptions = {},
): StepVec3[] {
  const ev = new StepGeometryEvaluator(doc, options)
  const scale = (options.normalizeToMm ?? true) ? ev.docUnits.lengthScaleToMm : 1
  const pts = ev.sampleCurve3D(entityId, { lengthScale: scale, angleScale: ev.docUnits.angleScaleToRad })
  return pts.map(p => vecScale(p, scale))
}

/**
 * Extract the full 3D assembly hierarchy, B-Rep / NURBS / tessellated triangle meshes, 3D boundary & wireframe curves,
 * colors, units, and world bounding box from an ISO 10303-21 STEP document.
 */
export function extractStepModel(doc: StepDocument, options: StepTessellationOptions = {}): StepModel {
  const ev = new StepGeometryEvaluator(doc, options)
  const header = stepHeader(doc)

  // Map PRODUCT_DEFINITION -> name and ShapeRepresentation(s).
  const pdName = new Map<number, string>()
  const pdReps = new Map<number, number[]>()
  const pdsToDef = new Map<number, number>()

  for (const ent of ev.map.values()) {
    const pd = stepRecord(ent, 'PRODUCT_DEFINITION')
    if (pd) {
      let label = stepText(pd.parameters[0]) ?? ''
      const formId = stepRefId(pd.parameters[2])
      const formEnt = formId !== undefined ? ev.map.get(formId) : undefined
      const formRec =
        formEnt
          ? (stepRecord(formEnt, 'PRODUCT_DEFINITION_FORMATION') ??
            stepRecord(formEnt, 'PRODUCT_DEFINITION_FORMATION_WITH_SPECIFIED_SOURCE'))
          : undefined
      const prodId = formRec ? stepRefId(formRec.parameters[2]) : undefined
      const prodEnt = prodId !== undefined ? ev.map.get(prodId) : undefined
      const prodRec = prodEnt ? stepRecord(prodEnt, 'PRODUCT') : undefined
      const prodName = prodRec ? (stepText(prodRec.parameters[1]) || stepText(prodRec.parameters[0])) : undefined
      if (prodName) label = prodName
      pdName.set(ent.id, label || 'Part_' + ent.id)
    }
    const pds = stepRecord(ent, 'PRODUCT_DEFINITION_SHAPE')
    if (pds) {
      const defId = stepRefId(pds.parameters[2])
      if (defId !== undefined) pdsToDef.set(ent.id, defId)
    }
  }

  for (const ent of ev.map.values()) {
    const sdr = stepRecord(ent, 'SHAPE_DEFINITION_REPRESENTATION')
    if (!sdr) continue
    const propId = stepRefId(sdr.parameters[0])
    const repId = stepRefId(sdr.parameters[1])
    if (propId === undefined || repId === undefined) continue
    const defId = pdsToDef.get(propId)
    if (defId !== undefined) {
      const list = pdReps.get(defId) ?? []
      if (!list.includes(repId)) list.push(repId)
      pdReps.set(defId, list)
    }
  }

  // Index plain SHAPE_REPRESENTATION_RELATIONSHIP (without transformation) vs transformed assembly links.
  interface AssemblyChildEdge {
    instanceName: string
    parentPd?: number
    childPd?: number
    childRepId: number
    transform: StepMat4
  }
  const plainRelChildren = new Map<number, number[]>()
  const assemblyChildrenByPd = new Map<number, AssemblyChildEdge[]>()
  const childPds = new Set<number>()
  const childReps = new Set<number>()

  // Map CONTEXT_DEPENDENT_SHAPE_REPRESENTATION(rep_rel, pds) -> NAUO.
  const repRelToNauo = new Map<number, StepEntity>()
  for (const ent of ev.map.values()) {
    const cdsr = stepRecord(ent, 'CONTEXT_DEPENDENT_SHAPE_REPRESENTATION')
    if (!cdsr) continue
    const relId = stepRefId(cdsr.parameters[0])
    const pdsId = stepRefId(cdsr.parameters[1])
    const nauoId = pdsId !== undefined ? pdsToDef.get(pdsId) : undefined
    const nauoEnt = nauoId !== undefined ? ev.map.get(nauoId) : undefined
    if (relId !== undefined && nauoEnt) repRelToNauo.set(relId, nauoEnt)
  }

  for (const ent of ev.map.values()) {
    const srr = stepRecord(ent, 'SHAPE_REPRESENTATION_RELATIONSHIP')
    if (!srr) continue
    const rr = stepRecord(ent, 'REPRESENTATION_RELATIONSHIP') ?? srr
    const rep1 = stepRefId(rr.parameters[2])
    const rep2 = stepRefId(rr.parameters[3])
    if (rep1 === undefined || rep2 === undefined) continue

    const rwt = stepRecord(ent, 'REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION')
    if (!rwt) {
      // Identity sub-representation link (e.g. empty root SHAPE_REPRESENTATION -> ADVANCED_BREP_SHAPE_REPRESENTATION).
      const list = plainRelChildren.get(rep1) ?? []
      list.push(rep2)
      plainRelChildren.set(rep1, list)
      childReps.add(rep2)
      continue
    }

    const opId = stepRefId(rwt.parameters[0])
    const nauoEnt = repRelToNauo.get(ent.id)
    const nauo = nauoEnt ? stepRecord(nauoEnt, 'NEXT_ASSEMBLY_USAGE_OCCURRENCE') : undefined
    const parentPd = nauo ? stepRefId(nauo.parameters[3]) : undefined
    const childPd = nauo ? stepRefId(nauo.parameters[4]) : undefined
    const instanceName = (nauo && (stepText(nauo.parameters[1]) || stepText(nauo.parameters[0]))) ?? ''

    // Determine which of (rep1, rep2) is the parent representation and which is the child representation.
    let parentRep = rep2
    let childRep = rep1
    if (parentPd !== undefined && childPd !== undefined) {
      const pList = pdReps.get(parentPd) ?? []
      const cList = pdReps.get(childPd) ?? []
      if (pList.includes(rep1) && cList.includes(rep2)) {
        parentRep = rep1
        childRep = rep2
      }
    }

    // Resolve parent representation's unit scale for translation offsets in ITEM_DEFINED_TRANSFORMATION.
    const parentRepEnt = ev.map.get(parentRep)
    const parentRepRec = parentRepEnt?.records.find(r => r.typeName.endsWith('REPRESENTATION'))
    const parentUnits = ev.unitsForContext(parentRepRec ? stepRefId(parentRepRec.parameters[2]) : undefined)
    const childRepEnt = ev.map.get(childRep)
    const childRepRec = childRepEnt?.records.find(r => r.typeName.endsWith('REPRESENTATION'))
    const childUnits = ev.unitsForContext(childRepRec ? stepRefId(childRepRec.parameters[2]) : undefined)

    let transform = IDENTITY_MAT4
    const opEnt = opId !== undefined ? ev.map.get(opId) : undefined
    const idt = opEnt ? stepRecord(opEnt, 'ITEM_DEFINED_TRANSFORMATION') : undefined
    if (idt) {
      const ax1Id = stepRefId(idt.parameters[2])
      const ax2Id = stepRefId(idt.parameters[3])
      const f1 = ev.readAxis2Placement3D(ax1Id)
      const f2 = ev.readAxis2Placement3D(ax2Id)
      const parentItems = parentRepRec ? (stepRefList(parentRepRec.parameters[1]) ?? []) : []
      const ax1InParent = ax1Id !== undefined && parentItems.includes(ax1Id)
      const ax2InParent = ax2Id !== undefined && parentItems.includes(ax2Id)
      if (ax1InParent && !ax2InParent) {
        const mParent = matFromFrame(vecScale(f1.origin, parentUnits.lengthScale), f1.x, f1.y, f1.z)
        const mChild = matFromFrame(vecScale(f2.origin, childUnits.lengthScale), f2.x, f2.y, f2.z)
        transform = matMul(mParent, matRigidInverse(mChild))
      } else {
        const mChild = matFromFrame(vecScale(f1.origin, childUnits.lengthScale), f1.x, f1.y, f1.z)
        const mParent = matFromFrame(vecScale(f2.origin, parentUnits.lengthScale), f2.x, f2.y, f2.z)
        transform = matMul(mParent, matRigidInverse(mChild))
      }
    } else if (opId !== undefined) {
      transform = ev.readOperatorTransform(opId, parentUnits.lengthScale)
    }

    if (parentPd !== undefined && childPd !== undefined) {
      const edges = assemblyChildrenByPd.get(parentPd) ?? []
      edges.push({ instanceName, parentPd, childPd, childRepId: childRep, transform })
      assemblyChildrenByPd.set(parentPd, edges)
      childPds.add(childPd)
      childReps.add(childRep)
    }
  }

  const meshes: StepMesh[] = []
  const curves: StepPolyline3D[] = []
  const roots: StepAssemblyNode[] = []

  const buildPdNode = (
    pdId: number,
    nameOverride: string | undefined,
    worldTransform: StepMat4,
    ancestors: Set<number>,
  ): StepAssemblyNode => {
    const nodeName = nameOverride || pdName.get(pdId) || 'Part_' + pdId
    const meshIndices: number[] = []
    const curveIndices: number[] = []
    const children: StepAssemblyNode[] = []

    if (ancestors.has(pdId)) {
      return { name: nodeName, productId: pdId, transform: worldTransform, meshIndices, curveIndices, children }
    }
    const nextAncestors = new Set(ancestors)
    nextAncestors.add(pdId)

    for (const repId of pdReps.get(pdId) ?? []) {
      const extracted = ev.extractRepresentationInto(
        repId,
        worldTransform,
        undefined,
        meshes,
        curves,
        0,
        plainRelChildren,
      )
      meshIndices.push(...extracted.meshIndices)
      curveIndices.push(...extracted.curveIndices)
    }

    for (const child of assemblyChildrenByPd.get(pdId) ?? []) {
      if (child.childPd !== undefined) {
        const childWorld = matMul(worldTransform, child.transform)
        children.push(buildPdNode(child.childPd, child.instanceName || undefined, childWorld, nextAncestors))
      }
    }

    return { name: nodeName, productId: pdId, transform: worldTransform, meshIndices, curveIndices, children }
  }

  const rootPds = Array.from(pdName.keys()).filter(id => !childPds.has(id) && (pdReps.has(id) || assemblyChildrenByPd.has(id)))
  if (rootPds.length > 0) {
    for (const pdId of rootPds) {
      roots.push(buildPdNode(pdId, undefined, IDENTITY_MAT4, new Set()))
    }
  } else {
    // Fallback for geometry-only STEP files without PRODUCT_DEFINITION boilerplate.
    const shapeReps = Array.from(ev.map.values()).filter(
      e =>
        !childReps.has(e.id) &&
        e.records.some(
          r =>
            r.typeName.endsWith('SHAPE_REPRESENTATION') ||
            (r.typeName === 'REPRESENTATION' && !r.typeName.includes('MECHANICAL_DESIGN')),
        ),
    )
    if (shapeReps.length > 0) {
      for (const rep of shapeReps) {
        const rec = rep.records[0]!
        const label = stepText(rec.parameters[0]) || 'Representation_' + rep.id
        const extracted = ev.extractRepresentationInto(rep.id, IDENTITY_MAT4, undefined, meshes, curves, 0, plainRelChildren)
        if (extracted.meshIndices.length > 0 || extracted.curveIndices.length > 0) {
          roots.push({
            name: label,
            transform: IDENTITY_MAT4,
            meshIndices: extracted.meshIndices,
            curveIndices: extracted.curveIndices,
            children: [],
          })
        }
      }
    } else {
      // Bare solids or curve sets in DATA section.
      const units = {
        lengthScale: ev.normalizeToMm ? ev.docUnits.lengthScaleToMm : 1,
        angleScale: ev.docUnits.angleScaleToRad,
      }
      const meshIndices: number[] = []
      const curveIndices: number[] = []
      for (const ent of ev.map.values()) {
        if (
          ent.records.some(r =>
            ['MANIFOLD_SOLID_BREP', 'BREP_WITH_VOIDS', 'FACETED_BREP', 'SHELL_BASED_SURFACE_MODEL', 'TESSELLATED_SOLID', 'GEOMETRIC_CURVE_SET'].includes(
              r.typeName,
            ),
          )
        ) {
          const sub = ev.extractItemInto(ent.id, units, IDENTITY_MAT4, undefined, meshes, curves)
          meshIndices.push(...sub.meshIndices)
          curveIndices.push(...sub.curveIndices)
        }
      }
      if (meshIndices.length > 0 || curveIndices.length > 0) {
        roots.push({
          name: header.name || 'Model',
          transform: IDENTITY_MAT4,
          meshIndices,
          curveIndices,
          children: [],
        })
      }
    }
  }

  const totalBounds = emptyBounds()
  for (const m of meshes) {
    expandBounds(totalBounds, m.bounds.min)
    expandBounds(totalBounds, m.bounds.max)
  }
  for (const c of curves) {
    for (const p of c.points) expandBounds(totalBounds, p)
  }

  return {
    name: roots[0]?.name || header.name || 'StepModel',
    schemas: header.schemas,
    units: ev.docUnits,
    normalizedToMm: ev.normalizeToMm,
    meshes,
    curves,
    roots,
    bounds: finalizeBounds(totalBounds),
  }
}
