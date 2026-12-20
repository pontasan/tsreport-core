import type { DxfPoint } from './entities.js'
import type { DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import { annotationBody, optionalPoint, numberAt, requiredNumber } from './annotation-fields.js'
import { Fields, point, tag, whole } from './fields.js'

export interface DxfSpline {
  type: 'SPLINE'
  degree: number
  knots: readonly number[]
  controlPoints: readonly DxfPoint[]
  weights?: readonly number[]
  fitPoints?: readonly DxfPoint[]
  startTangent?: DxfPoint
  endTangent?: DxfPoint
  knotTolerance?: number
  controlTolerance?: number
  fitTolerance?: number
  extrusion?: DxfPoint
  closed?: boolean
  periodic?: boolean
  rational?: boolean
  planar?: boolean
  linear?: boolean
  /** Additional flags above the five standard low bits. */
  extraFlags?: number
}

export interface DxfHelix {
  type: 'HELIX'
  spline: DxfSpline
  majorVersion: number
  maintenanceVersion: number
  axisBase: DxfPoint
  start: DxfPoint
  axis: DxfPoint
  radius: number
  turns: number
  turnHeight: number
  rightHanded: boolean
  constraint: number
}

function validate(s: DxfSpline): void {
  const count = s.controlPoints.length
  whole(s.degree, 1, 32767)
  whole(count, 0, 32767)
  whole(s.knots.length, 0, 32767)
  whole(s.fitPoints?.length ?? 0, 0, 32767)
  if (!count) {
    if (s.knots.length || s.weights?.length || (s.fitPoints?.length ?? 0) < 2) throw new RangeError('Invalid DXF fit-only spline')
  } else {
    if (s.degree >= count || s.knots.length !== count + s.degree + 1) throw new RangeError('Invalid DXF spline counts')
    let previous = -Infinity
    for (const k of s.knots) {
      if (!Number.isFinite(k) || k < previous) throw new RangeError('Invalid DXF spline knots')
      previous = k
    }
    if (s.knots[count]! <= s.knots[s.degree]!) throw new RangeError('Empty DXF spline interval')
    if (s.weights && (s.weights.length !== count || s.weights.some(w => !Number.isFinite(w)))) throw new RangeError('Invalid DXF spline weights')
  }
  if (s.extraFlags !== undefined && (whole(s.extraFlags, -32768, 32767) & 31)) throw new RangeError('Reserved DXF spline flag bits')
}

export function dxfSpline(record: DxfRecord): DxfSpline {
  if (record.type !== 'SPLINE' && record.type !== 'HELIX') throw new RangeError('Expected DXF SPLINE or HELIX')
  const g = annotationBody(record, 'AcDbSpline')
  const flags = requiredNumber(g, 70)
  const knots: number[] = [], weights: number[] = [], controls: DxfPoint[] = [], fit: DxfPoint[] = []
  for (let i = 0; i < g.length; i++) {
    const code = g[i]!.code
    if (code === 40 || code === 41) {
      const value = g[i]!.value
      if (typeof value !== 'number') throw new SyntaxError('Invalid DXF spline scalar')
      if (code === 40) knots.push(value)
      else weights.push(value)
    } else if (code === 10 || code === 11) {
      const x = g[i]!, y = g[++i]
      if (y?.code !== code + 10 || typeof x.value !== 'number' || typeof y.value !== 'number') {
        throw new SyntaxError('Incomplete DXF spline point')
      }
      let zVal = 0
      if (g[i + 1]?.code === code + 20) {
        const z = g[++i]!
        if (typeof z.value !== 'number') throw new SyntaxError('Incomplete DXF spline point')
        zVal = z.value
      }
      const list = code === 10 ? controls : fit
      list.push([x.value, y.value, zVal])
    } else if (code === 20 || code === 30 || code === 21 || code === 31) throw new SyntaxError('Unpaired DXF spline coordinate')
  }
  if (knots.length !== requiredNumber(g, 72) || controls.length !== requiredNumber(g, 73) ||
    fit.length !== (numberAt(g, 74) ?? 0)) throw new SyntaxError('DXF spline count mismatch')
  const result: DxfSpline = {
    type: 'SPLINE', degree: requiredNumber(g, 71), knots, controlPoints: controls,
    closed: !!(flags & 1), periodic: !!(flags & 2), rational: !!(flags & 4), planar: !!(flags & 8), linear: !!(flags & 16),
    extraFlags: flags & ~31, extrusion: optionalPoint(g, 210), startTangent: optionalPoint(g, 12), endTangent: optionalPoint(g, 13),
    knotTolerance: numberAt(g, 42), controlTolerance: numberAt(g, 43), fitTolerance: numberAt(g, 44),
  }
  if (weights.length) result.weights = weights
  if (fit.length) result.fitPoints = fit
  validate(result)
  return result
}

export function dxfSplineFields(s: DxfSpline): DxfGroup[] {
  validate(s)
  const out = [tag(100, 'AcDbSpline')]
  if (s.extrusion) out.push(...point(210, s.extrusion))
  const flags = (s.closed ? 1 : 0) | (s.periodic ? 2 : 0) | ((s.rational ?? !!s.weights) ? 4 : 0) |
    ((s.planar ?? s.linear) ? 8 : 0) | (s.linear ? 16 : 0) | (s.extraFlags ?? 0)
  out.push(tag(70, flags), tag(71, s.degree), tag(72, s.knots.length), tag(73, s.controlPoints.length), tag(74, s.fitPoints?.length ?? 0))
  if (s.knotTolerance !== undefined) out.push(tag(42, s.knotTolerance))
  if (s.controlTolerance !== undefined) out.push(tag(43, s.controlTolerance))
  if (s.fitTolerance !== undefined) out.push(tag(44, s.fitTolerance))
  if (s.startTangent) out.push(...point(12, s.startTangent))
  if (s.endTangent) out.push(...point(13, s.endTangent))
  for (const k of s.knots) out.push(tag(40, k))
  for (const w of s.weights ?? []) out.push(tag(41, w))
  for (const p of s.controlPoints) out.push(...point(10, p))
  for (const p of s.fitPoints ?? []) out.push(...point(11, p))
  return out
}

/** Homogeneous de Boor evaluation on the native knot interval. */
export function dxfSplinePoint(s: DxfSpline, t: number): [number, number, number] {
  validate(s)
  const { knots: k, degree: p, controlPoints: points, weights } = s
  if (!points.length) throw new RangeError('Spline evaluation requires a control frame')
  if (!(t >= k[p]! && t <= k[points.length]!)) throw new RangeError('Parameter outside DXF spline interval')
  let lo = p, hi = points.length
  while (lo + 1 < hi) {
    const mid = (lo + hi) >>> 1
    if (t < k[mid]!) hi = mid
    else lo = mid
  }
  // At the right endpoint select the final interval with positive length.
  if (t === k[points.length]) while (lo > p && k[lo] === t) lo--
  const work = new Float64Array(4 * (p + 1))
  for (let j = 0; j <= p; j++) {
    const i = lo - p + j, q = points[i]!, w = weights?.[i] ?? 1
    work[j * 4] = w * q[0]
    work[j * 4 + 1] = w * q[1]
    work[j * 4 + 2] = w * (q[2] ?? 0)
    work[j * 4 + 3] = w
  }
  for (let r = 1; r <= p; r++) for (let j = p; j >= r; j--) {
    const i = lo - p + j
    const denom = k[i + p - r + 1]! - k[i]!
    const u = denom === 0 ? 0 : (t - k[i]!) / denom
    for (let c = j * 4; c < j * 4 + 4; c++) work[c] = (1 - u) * work[c - 4]! + u * work[c]!
  }
  const at = p * 4, w = work[at + 3]!
  if (!w || !Number.isFinite(w)) throw new RangeError('Undefined DXF spline point')
  return [work[at]! / w, work[at + 1]! / w, work[at + 2]! / w]
}

function cubicBasis3(knots: readonly number[], span: number, u: number): [number, number, number] {
  // Evaluate the 3 nonzero degree-3 B-spline basis functions at an interior knot u == knots[span]
  // where knots[span] < knots[span + 1]; basis indices are span-3, span-2, span-1.
  const b = new Float64Array(4)
  b[0] = 1
  for (let j = 1; j <= 3; j++) {
    let saved = 0
    for (let r = 0; r < j; r++) {
      const right = knots[span + r + 1]! - u
      const left = u - knots[span + 1 - j + r]!
      const denom = right + left
      const temp = denom === 0 ? 0 : b[r]! / denom
      b[r] = saved + right * temp
      saved = left * temp
    }
    b[j] = saved
  }
  return [b[0]!, b[1]!, b[2]!]
}

function scaledTangent(dir: DxfPoint, totalLength: number): [number, number, number] | null {
  const tx = dir[0], ty = dir[1], tz = dir[2] ?? 0
  const len = Math.hypot(tx, ty, tz)
  if (!(len > 0 && Number.isFinite(len))) return null
  const scale = totalLength / len
  return [tx * scale, ty * scale, tz * scale]
}

function solveTridiagonal3D(
  sub: Float64Array,
  diag: Float64Array,
  sup: Float64Array,
  rhsX: Float64Array,
  rhsY: Float64Array,
  rhsZ: Float64Array,
  n: number,
): [number, number, number][] {
  const cPrime = new Float64Array(n)
  const dx = new Float64Array(n)
  const dy = new Float64Array(n)
  const dz = new Float64Array(n)
  cPrime[0] = sup[0]! / diag[0]!
  dx[0] = rhsX[0]! / diag[0]!
  dy[0] = rhsY[0]! / diag[0]!
  dz[0] = rhsZ[0]! / diag[0]!
  for (let i = 1; i < n; i++) {
    const denom = diag[i]! - sub[i]! * cPrime[i - 1]!
    if (Math.abs(denom) < 1e-18) throw new RangeError('Singular DXF spline interpolation system')
    cPrime[i] = i < n - 1 ? sup[i]! / denom : 0
    dx[i] = (rhsX[i]! - sub[i]! * dx[i - 1]!) / denom
    dy[i] = (rhsY[i]! - sub[i]! * dy[i - 1]!) / denom
    dz[i] = (rhsZ[i]! - sub[i]! * dz[i - 1]!) / denom
  }
  const out = new Array<[number, number, number]>(n)
  out[n - 1] = [dx[n - 1]!, dy[n - 1]!, dz[n - 1]!]
  for (let i = n - 2; i >= 0; i--) {
    const next = out[i + 1]!
    out[i] = [
      dx[i]! - cPrime[i]! * next[0],
      dy[i]! - cPrime[i]! * next[1],
      dz[i]! - cPrime[i]! * next[2],
    ]
  }
  return out
}

/**
 * Reconstruct a control-point cubic B-spline from a fit-point-only DXF SPLINE
 * using chord-length parameterization with natural (C''=0) or explicit end tangents.
 * If the spline already has control points, returns it unchanged.
 */
export function dxfInterpolateSpline(s: DxfSpline): DxfSpline {
  validate(s)
  if (s.controlPoints.length > 0) return s
  const rawFit = s.fitPoints!
  const fit: [number, number, number][] = []
  for (let i = 0; i < rawFit.length; i++) {
    const p = rawFit[i]!
    fit.push([p[0], p[1], p[2] ?? 0])
  }
  if (s.closed && fit.length >= 3) {
    const first = fit[0]!, last = fit[fit.length - 1]!
    if (Math.hypot(first[0] - last[0], first[1] - last[1], first[2] - last[2]) > 1e-9) {
      fit.push([first[0], first[1], first[2]])
    }
  }
  const m = fit.length
  const chords = new Float64Array(m - 1)
  let totalLength = 0
  for (let i = 0; i < m - 1; i++) {
    const a = fit[i]!, b = fit[i + 1]!
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    chords[i] = d
    totalLength += d
  }
  if (totalLength <= 1e-12) {
    const p0 = fit[0]!, p1 = fit[m - 1]!
    return {
      ...s,
      degree: 3,
      knots: [0, 0, 0, 0, 1, 1, 1, 1],
      controlPoints: [p0, p0, p1, p1],
    }
  }
  if (m === 2) {
    const p0 = fit[0]!, p1 = fit[1]!
    const chordVec: [number, number, number] = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]
    const t0 = (s.startTangent ? scaledTangent(s.startTangent, totalLength) : null) ?? chordVec
    const t1 = (s.endTangent ? scaledTangent(s.endTangent, totalLength) : null) ?? chordVec
    const c1: [number, number, number] = [p0[0] + t0[0] / 3, p0[1] + t0[1] / 3, p0[2] + t0[2] / 3]
    const c2: [number, number, number] = [p1[0] - t1[0] / 3, p1[1] - t1[1] / 3, p1[2] - t1[2] / 3]
    return {
      ...s,
      degree: 3,
      knots: [0, 0, 0, 0, 1, 1, 1, 1],
      controlPoints: [p0, c1, c2, p1],
    }
  }

  // Chord-length parameters u[0]=0 .. u[m-1]=1 with strict monotonicity guard for coincident fit points.
  const u = new Float64Array(m)
  const minStep = 1e-6 / m
  let acc = 0
  for (let i = 0; i < m - 1; i++) {
    acc += Math.max(chords[i]! / totalLength, minStep)
    u[i + 1] = acc
  }
  for (let i = 1; i < m; i++) u[i] = u[i]! / acc
  u[m - 1] = 1

  const knots: number[] = [0, 0, 0, 0]
  for (let i = 1; i <= m - 2; i++) knots.push(u[i]!)
  knots.push(1, 1, 1, 1)

  // Solve for interior control points P_1 .. P_m (size m), with P_0 = Q_0 and P_{m+1} = Q_{m-1}.
  const sub = new Float64Array(m)
  const diag = new Float64Array(m)
  const sup = new Float64Array(m)
  const rhsX = new Float64Array(m)
  const rhsY = new Float64Array(m)
  const rhsZ = new Float64Array(m)

  const p0 = fit[0]!, pm1 = fit[m - 1]!
  const d0 = s.startTangent ? scaledTangent(s.startTangent, totalLength) : null
  const u1 = knots[4]!, u2 = knots[5]!
  if (d0) {
    diag[0] = 1
    sup[0] = 0
    rhsX[0] = p0[0] + (u1 / 3) * d0[0]
    rhsY[0] = p0[1] + (u1 / 3) * d0[1]
    rhsZ[0] = p0[2] + (u1 / 3) * d0[2]
  } else {
    diag[0] = 2 * u1 + u2
    sup[0] = -u1
    const f0 = u1 + u2
    rhsX[0] = f0 * p0[0]
    rhsY[0] = f0 * p0[1]
    rhsZ[0] = f0 * p0[2]
  }

  for (let i = 1; i <= m - 2; i++) {
    // At u[i] == knots[i + 3], the active span is (i + 3) where knots[i + 3] < knots[i + 4].
    const [n0, n1, n2] = cubicBasis3(knots, i + 3, u[i]!)
    sub[i] = n0
    diag[i] = n1
    sup[i] = n2
    const qi = fit[i]!
    rhsX[i] = qi[0]
    rhsY[i] = qi[1]
    rhsZ[i] = qi[2]
  }

  const d1 = s.endTangent ? scaledTangent(s.endTangent, totalLength) : null
  const h1 = 1 - knots[knots.length - 5]!
  const h2 = 1 - knots[knots.length - 6]!
  if (d1) {
    sub[m - 1] = 0
    diag[m - 1] = 1
    rhsX[m - 1] = pm1[0] - (h1 / 3) * d1[0]
    rhsY[m - 1] = pm1[1] - (h1 / 3) * d1[1]
    rhsZ[m - 1] = pm1[2] - (h1 / 3) * d1[2]
  } else {
    sub[m - 1] = -h1
    diag[m - 1] = 2 * h1 + h2
    const fm = h1 + h2
    rhsX[m - 1] = fm * pm1[0]
    rhsY[m - 1] = fm * pm1[1]
    rhsZ[m - 1] = fm * pm1[2]
  }

  const interior = solveTridiagonal3D(sub, diag, sup, rhsX, rhsY, rhsZ, m)
  const controlPoints: DxfPoint[] = [p0, ...interior, pm1]
  return {
    ...s,
    degree: 3,
    knots,
    controlPoints,
  }
}

/** Sample any DXF SPLINE (control-point, rational NURBS, or fit-point-only) into 3D polyline points. */
export function dxfEvaluateSpline(s: DxfSpline, segmentsPerSpan = 16): [number, number, number][] {
  if (!Number.isInteger(segmentsPerSpan) || segmentsPerSpan < 1) {
    throw new RangeError('Invalid spline segmentsPerSpan: ' + segmentsPerSpan)
  }
  const resolved = s.controlPoints.length > 0 ? s : dxfInterpolateSpline(s)
  const { knots, degree, controlPoints } = resolved
  const tStart = knots[degree]!
  const tEnd = knots[controlPoints.length]!
  // Count distinct positive spans for accurate adaptive density.
  let spans = 0
  for (let i = degree; i < controlPoints.length; i++) {
    if (knots[i + 1]! > knots[i]!) spans++
  }
  const totalSteps = Math.max(segmentsPerSpan, spans * segmentsPerSpan)
  const points: [number, number, number][] = []
  for (let i = 0; i <= totalSteps; i++) {
    const t = i === totalSteps ? tEnd : tStart + ((tEnd - tStart) * i) / totalSteps
    points.push(dxfSplinePoint(resolved, t))
  }
  return points
}

function validateHelix(h: DxfHelix): void {
  if (!Math.hypot(h.axis[0], h.axis[1], h.axis[2] ?? 0) || !(h.turns > 0) || !(h.radius >= 0)) throw new RangeError('Invalid DXF helix')
  whole(h.constraint, 0, 2)
}

export function dxfHelix(record: DxfRecord): DxfHelix {
  if (record.type !== 'HELIX') throw new RangeError('Expected DXF HELIX')
  const f = new Fields(record, 'AcDbHelix')
  const majorVersion = f.number(90), maintenanceVersion = f.number(91)
  const axisBase = f.point(10), start = f.point(11), axis = f.point(12)
  const radius = f.number(40), turns = f.number(41), turnHeight = f.number(42)
  const rightHanded = f.take(290)
  if (typeof rightHanded !== 'boolean') throw new SyntaxError('Invalid DXF helix handedness')
  const constraint = f.number(280)
  f.end()
  const h: DxfHelix = {
    type: 'HELIX', spline: dxfSpline(record), majorVersion, maintenanceVersion, axisBase, start, axis,
    radius, turns, turnHeight, rightHanded, constraint
  }
  validateHelix(h)
  return h
}

export function dxfHelixFields(h: DxfHelix): DxfGroup[] {
  validateHelix(h)
  const out = dxfSplineFields(h.spline)
  out.push(tag(100, 'AcDbHelix'), tag(90, h.majorVersion), tag(91, h.maintenanceVersion),
    ...point(10, h.axisBase), ...point(11, h.start), ...point(12, h.axis), tag(40, h.radius), tag(41, h.turns),
    tag(42, h.turnHeight), tag(290, h.rightHanded), tag(280, h.constraint))
  return out
}

/** Evaluate a 3D HELIX analytically from its parametric definition at fraction t in [0, 1]. */
export function dxfHelixPoint(h: DxfHelix, t: number): [number, number, number] {
  validateHelix(h)
  if (!Number.isFinite(t) || t < 0 || t > 1) {
    throw new RangeError('Helix fraction must be in [0, 1], received ' + t)
  }
  const axLen = Math.hypot(h.axis[0], h.axis[1], h.axis[2] ?? 0)
  const ax = h.axis[0] / axLen
  const ay = h.axis[1] / axLen
  const az = (h.axis[2] ?? 0) / axLen
  const bx = h.axisBase[0], by = h.axisBase[1], bz = h.axisBase[2] ?? 0
  const rx = h.start[0] - bx
  const ry = h.start[1] - by
  const rz = (h.start[2] ?? 0) - bz
  const h0 = rx * ax + ry * ay + rz * az
  const ux = rx - h0 * ax
  const uy = ry - h0 * ay
  const uz = rz - h0 * az
  const baseRadius = Math.hypot(ux, uy, uz)
  let e1x: number, e1y: number, e1z: number
  if (baseRadius > 1e-12) {
    e1x = ux / baseRadius
    e1y = uy / baseRadius
    e1z = uz / baseRadius
  } else {
    // Pick an arbitrary perpendicular unit vector when start lies on the axis.
    if (Math.abs(ax) < 0.9) {
      const len = Math.hypot(az, -ay)
      e1x = 0
      e1y = az / len
      e1z = -ay / len
    } else {
      const len = Math.hypot(-az, ax)
      e1x = -az / len
      e1y = 0
      e1z = ax / len
    }
  }
  // e2 = a x e1
  const e2x = ay * e1z - az * e1y
  const e2y = az * e1x - ax * e1z
  const e2z = ax * e1y - ay * e1x
  const angle = (h.rightHanded ? 1 : -1) * 2 * Math.PI * h.turns * t
  const r = baseRadius + (h.radius - baseRadius) * t
  const z = h0 + h.turns * h.turnHeight * t
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  return [
    bx + z * ax + r * (cos * e1x + sin * e2x),
    by + z * ay + r * (cos * e1y + sin * e2y),
    bz + z * az + r * (cos * e1z + sin * e2z),
  ]
}
