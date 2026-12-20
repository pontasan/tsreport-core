import type { StepColor } from './geometry.js'
import {
  stepBool,
  stepDerived,
  stepEnum,
  stepInt,
  stepList,
  stepReal,
  stepRef,
  stepString,
  stepTyped,
  stepUnset,
  type StepDocument,
  type StepEntity,
  type StepFormat,
  type StepHeaderEntity,
  type StepSimpleRecord,
  type StepValue,
  type StepVec2,
  type StepVec3,
} from './values.js'

export type StepSchema = 'AP203' | 'AP214' | 'AP242'
export type StepLengthUnit = 'mm' | 'cm' | 'm' | 'in'

export interface StepPlacement3D {
  origin?: StepVec3
  axis?: StepVec3
  refDirection?: StepVec3
}

export type StepCurveDef =
  | { type: 'line'; start: StepVec3; end: StepVec3 }
  | { type: 'polyline'; points: readonly StepVec3[] }
  | { type: 'circle'; center: StepVec3; radius: number; normal?: StepVec3; refDirection?: StepVec3 }
  | {
      type: 'arc'
      center: StepVec3
      radius: number
      startAngle: number
      endAngle: number
      normal?: StepVec3
      refDirection?: StepVec3
    }
  | {
      type: 'bspline'
      degree: number
      controlPoints: readonly StepVec3[]
      knots?: readonly number[]
      weights?: readonly number[]
      closed?: boolean
    }

export interface StepFacetFaceDef {
  outer: readonly number[]
  holes?: readonly (readonly number[])[]
}

export type StepShapeDef = {
  name?: string
  color?: StepColor
} & (
  | ({
      type: 'box'
      width: number
      depth: number
      height: number
    } & StepPlacement3D)
  | ({
      type: 'cylinder'
      radius: number
      height: number
    } & StepPlacement3D)
  | ({
      type: 'cone'
      radius1: number
      radius2: number
      height: number
    } & StepPlacement3D)
  | {
      type: 'sphere'
      radius: number
      center?: StepVec3
    }
  | ({
      type: 'torus'
      majorRadius: number
      minorRadius: number
    } & StepPlacement3D)
  | ({
      type: 'extrude'
      outerLoop: readonly StepVec2[]
      holes?: readonly (readonly StepVec2[])[]
      depth: number
    } & StepPlacement3D)
  | {
      type: 'faceted-brep'
      vertices: readonly StepVec3[]
      faces: readonly StepFacetFaceDef[]
    }
  | {
      type: 'mesh'
      vertices: readonly StepVec3[]
      triangles: readonly (readonly [number, number, number])[]
      normals?: readonly StepVec3[]
    }
  | {
      type: 'nurbs-surface'
      uDegree: number
      vDegree: number
      controlPoints: readonly (readonly StepVec3[])[]
      uKnots?: readonly number[]
      vKnots?: readonly number[]
      weights?: readonly (readonly number[])[]
    }
  | {
      type: 'wireframe'
      curves: readonly StepCurveDef[]
    }
)

export interface StepPartInstanceDef extends StepPlacement3D {
  name?: string
  part: string
}

export interface StepPartDef {
  name: string
  shapes?: readonly StepShapeDef[]
  instances?: readonly StepPartInstanceDef[]
}

export interface StepCreateOptions {
  name?: string
  schema?: StepSchema
  format?: StepFormat
  units?: StepLengthUnit
  author?: string
  organization?: string
  timeStamp?: string
  description?: string
  shapes?: readonly StepShapeDef[]
  parts?: readonly StepPartDef[]
  rootPart?: string
}

interface LocalFrame {
  origin: [number, number, number]
  x: [number, number, number]
  y: [number, number, number]
  z: [number, number, number]
}

function vAdd(a: StepVec3, b: StepVec3): [number, number, number] {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

function vSub(a: StepVec3, b: StepVec3): [number, number, number] {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

function vScale(a: StepVec3, s: number): [number, number, number] {
  return [a[0] * s, a[1] * s, a[2] * s]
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

function vNorm(a: StepVec3): [number, number, number] {
  const len = Math.hypot(a[0], a[1], a[2])
  if (!(len > 1e-15)) throw new RangeError('Zero-length STEP direction vector')
  return [a[0] / len, a[1] / len, a[2] / len]
}

function buildFrame(placement?: StepPlacement3D): LocalFrame {
  const origin: [number, number, number] = placement?.origin
    ? [placement.origin[0], placement.origin[1], placement.origin[2]]
    : [0, 0, 0]
  const z = placement?.axis ? vNorm(placement.axis) : ([0, 0, 1] as [number, number, number])
  let xCandidate: [number, number, number] = placement?.refDirection
    ? vNorm(placement.refDirection)
    : Math.abs(z[2]) < 0.999
      ? [1, 0, 0]
      : [1, 0, 0]
  let proj = vSub(xCandidate, vScale(z, vDot(xCandidate, z)))
  if (Math.hypot(proj[0], proj[1], proj[2]) <= 1e-12) {
    const alt: StepVec3 = Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]
    proj = vCross(alt, z)
  }
  const x = vNorm(proj)
  const y = vNorm(vCross(z, x))
  return { origin, x, y, z }
}

function toWorld(f: LocalFrame, lx: number, ly: number, lz: number): [number, number, number] {
  return [
    f.origin[0] + f.x[0] * lx + f.y[0] * ly + f.z[0] * lz,
    f.origin[1] + f.x[1] * lx + f.y[1] * ly + f.z[1] * lz,
    f.origin[2] + f.x[2] * lx + f.y[2] * ly + f.z[2] * lz,
  ]
}

function dirToWorld(f: LocalFrame, dx: number, dy: number, dz: number): [number, number, number] {
  return vNorm([
    f.x[0] * dx + f.y[0] * dy + f.z[0] * dz,
    f.x[1] * dx + f.y[1] * dy + f.z[1] * dz,
    f.x[2] * dx + f.y[2] * dy + f.z[2] * dz,
  ])
}

function positive(n: number, label: string): number {
  if (!(Number.isFinite(n) && n > 0)) throw new RangeError('STEP ' + label + ' must be a positive finite number')
  return n
}

function nonNegative(n: number, label: string): number {
  if (!(Number.isFinite(n) && n >= 0)) throw new RangeError('STEP ' + label + ' must be a non-negative finite number')
  return n
}

function signedArea2D(ring: readonly StepVec2[]): number {
  let s = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    s += a[0] * b[1] - b[0] * a[1]
  }
  return 0.5 * s
}

function dedupeRing2D(ring: readonly StepVec2[]): StepVec2[] {
  const out: StepVec2[] = []
  for (const p of ring) {
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) throw new RangeError('Non-finite 2D coordinate in STEP profile')
    const prev = out[out.length - 1]
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 1e-9) out.push([p[0], p[1]])
  }
  if (out.length > 1) {
    const first = out[0]!
    const last = out[out.length - 1]!
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= 1e-9) out.pop()
  }
  if (out.length < 3) throw new RangeError('STEP extrusion loop requires at least 3 distinct vertices')
  return out
}

function compressKnots(flat: readonly number[]): { mults: number[]; unique: number[] } {
  const mults: number[] = []
  const unique: number[] = []
  for (const k of flat) {
    if (unique.length > 0 && k < unique[unique.length - 1]! - 1e-12) {
      throw new RangeError('STEP B-spline knot vector must be non-decreasing')
    }
    if (unique.length > 0 && Math.abs(k - unique[unique.length - 1]!) <= 1e-12) {
      mults[mults.length - 1]!++
    } else {
      unique.push(k)
      mults.push(1)
    }
  }
  return { mults, unique }
}

function defaultClampedKnots(degree: number, count: number): number[] {
  if (degree < 1 || count <= degree) {
    throw new RangeError('Invalid STEP B-spline degree ' + degree + ' for ' + count + ' control points')
  }
  const spans = count - degree
  const flat: number[] = []
  for (let i = 0; i <= degree; i++) flat.push(0)
  for (let s = 1; s < spans; s++) flat.push(s / spans)
  for (let i = 0; i <= degree; i++) flat.push(1)
  return flat
}

class StepBuilder {
  readonly entities: StepEntity[] = []
  private nextId = 1

  add(typeName: string, parameters: StepValue[]): number {
    const id = this.nextId++
    this.entities.push({ id, records: [{ typeName, parameters }] })
    return id
  }

  addComplex(records: StepSimpleRecord[]): number {
    const id = this.nextId++
    // ISO 10303-21 Clause 11.2.5 requires external-mapping record types in alphabetical order.
    const sorted = [...records].sort((a, b) => (a.typeName < b.typeName ? -1 : a.typeName > b.typeName ? 1 : 0))
    this.entities.push({ id, records: sorted })
    return id
  }

  point3(p: StepVec3, name = ''): number {
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1]) || !Number.isFinite(p[2])) {
      throw new RangeError('Non-finite 3D point in STEP builder')
    }
    return this.add('CARTESIAN_POINT', [stepString(name), stepList([stepReal(p[0]), stepReal(p[1]), stepReal(p[2])])])
  }

  dir3(d: StepVec3, name = ''): number {
    const n = vNorm(d)
    return this.add('DIRECTION', [stepString(name), stepList([stepReal(n[0]), stepReal(n[1]), stepReal(n[2])])])
  }

  vec3(d: StepVec3, mag = 1, name = ''): number {
    return this.add('VECTOR', [stepString(name), stepRef(this.dir3(d)), stepReal(mag)])
  }

  axis2(origin: StepVec3, z: StepVec3, x: StepVec3, name = ''): number {
    return this.add('AXIS2_PLACEMENT_3D', [
      stepString(name),
      stepRef(this.point3(origin)),
      stepRef(this.dir3(z)),
      stepRef(this.dir3(x)),
    ])
  }

  vertex(p: StepVec3): number {
    return this.add('VERTEX_POINT', [stepString(''), stepRef(this.point3(p))])
  }

  lineEdge(vStart: number, pStart: StepVec3, vEnd: number, pEnd: StepVec3): number {
    const diff = vSub(pEnd, pStart)
    const lineId = this.add('LINE', [stepString(''), stepRef(this.point3(pStart)), stepRef(this.vec3(diff, 1))])
    return this.add('EDGE_CURVE', [stepString(''), stepRef(vStart), stepRef(vEnd), stepRef(lineId), stepBool(true)])
  }

  circleEdge(vStart: number, vEnd: number, center: StepVec3, zAxis: StepVec3, xRef: StepVec3, radius: number): number {
    const circleId = this.add('CIRCLE', [
      stepString(''),
      stepRef(this.axis2(center, zAxis, xRef)),
      stepReal(radius),
    ])
    return this.add('EDGE_CURVE', [stepString(''), stepRef(vStart), stepRef(vEnd), stepRef(circleId), stepBool(true)])
  }

  orientedEdge(edgeCurveId: number, orientation: boolean): number {
    return this.add('ORIENTED_EDGE', [
      stepString(''),
      stepDerived(),
      stepDerived(),
      stepRef(edgeCurveId),
      stepBool(orientation),
    ])
  }

  edgeLoop(edges: readonly { edge: number; ori: boolean }[]): number {
    const oeIds = edges.map(e => stepRef(this.orientedEdge(e.edge, e.ori)))
    return this.add('EDGE_LOOP', [stepString(''), stepList(oeIds)])
  }

  plane(origin: StepVec3, normal: StepVec3, xRef: StepVec3): number {
    return this.add('PLANE', [stepString(''), stepRef(this.axis2(origin, normal, xRef))])
  }

  advancedFace(
    outerLoopId: number,
    holeLoopIds: readonly number[],
    surfaceId: number,
    sameSense = true,
  ): number {
    const bounds: number[] = [
      this.add('FACE_OUTER_BOUND', [stepString(''), stepRef(outerLoopId), stepBool(true)]),
      ...holeLoopIds.map(hid => this.add('FACE_BOUND', [stepString(''), stepRef(hid), stepBool(true)])),
    ]
    return this.add('ADVANCED_FACE', [
      stepString(''),
      stepList(bounds.map(stepRef)),
      stepRef(surfaceId),
      stepBool(sameSense),
    ])
  }

  manifoldSolid(name: string, faceIds: readonly number[]): number {
    const shell = this.add('CLOSED_SHELL', [stepString(''), stepList(faceIds.map(stepRef))])
    return this.add('MANIFOLD_SOLID_BREP', [stepString(name), stepRef(shell)])
  }

  buildBox(shape: Extract<StepShapeDef, { type: 'box' }>): number {
    const w = positive(shape.width, 'box width')
    const d = positive(shape.depth, 'box depth')
    const h = positive(shape.height, 'box height')
    const f = buildFrame(shape)

    const pts: [number, number, number][] = [
      toWorld(f, 0, 0, 0),
      toWorld(f, w, 0, 0),
      toWorld(f, w, d, 0),
      toWorld(f, 0, d, 0),
      toWorld(f, 0, 0, h),
      toWorld(f, w, 0, h),
      toWorld(f, w, d, h),
      toWorld(f, 0, d, h),
    ]
    const v = pts.map(p => this.vertex(p))

    // 4 bottom edges (0->1, 1->2, 2->3, 3->0)
    const eb0 = this.lineEdge(v[0]!, pts[0]!, v[1]!, pts[1]!)
    const eb1 = this.lineEdge(v[1]!, pts[1]!, v[2]!, pts[2]!)
    const eb2 = this.lineEdge(v[2]!, pts[2]!, v[3]!, pts[3]!)
    const eb3 = this.lineEdge(v[3]!, pts[3]!, v[0]!, pts[0]!)
    // 4 top edges (4->5, 5->6, 6->7, 7->4)
    const et0 = this.lineEdge(v[4]!, pts[4]!, v[5]!, pts[5]!)
    const et1 = this.lineEdge(v[5]!, pts[5]!, v[6]!, pts[6]!)
    const et2 = this.lineEdge(v[6]!, pts[6]!, v[7]!, pts[7]!)
    const et3 = this.lineEdge(v[7]!, pts[7]!, v[4]!, pts[4]!)
    // 4 vertical edges (0->4, 1->5, 2->6, 3->7)
    const ev0 = this.lineEdge(v[0]!, pts[0]!, v[4]!, pts[4]!)
    const ev1 = this.lineEdge(v[1]!, pts[1]!, v[5]!, pts[5]!)
    const ev2 = this.lineEdge(v[2]!, pts[2]!, v[6]!, pts[6]!)
    const ev3 = this.lineEdge(v[3]!, pts[3]!, v[7]!, pts[7]!)

    const nx = f.x, ny = f.y, nz = f.z
    const faces = [
      // Bottom (-Z): 0 -> 3 -> 2 -> 1
      this.advancedFace(
        this.edgeLoop([
          { edge: eb3, ori: false },
          { edge: eb2, ori: false },
          { edge: eb1, ori: false },
          { edge: eb0, ori: false },
        ]),
        [],
        this.plane(pts[0]!, vScale(nz, -1), nx),
        true,
      ),
      // Top (+Z): 4 -> 5 -> 6 -> 7
      this.advancedFace(
        this.edgeLoop([
          { edge: et0, ori: true },
          { edge: et1, ori: true },
          { edge: et2, ori: true },
          { edge: et3, ori: true },
        ]),
        [],
        this.plane(pts[4]!, nz, nx),
        true,
      ),
      // Front (-Y): 0 -> 1 -> 5 -> 4
      this.advancedFace(
        this.edgeLoop([
          { edge: eb0, ori: true },
          { edge: ev1, ori: true },
          { edge: et0, ori: false },
          { edge: ev0, ori: false },
        ]),
        [],
        this.plane(pts[0]!, vScale(ny, -1), nx),
        true,
      ),
      // Right (+X): 1 -> 2 -> 6 -> 5
      this.advancedFace(
        this.edgeLoop([
          { edge: eb1, ori: true },
          { edge: ev2, ori: true },
          { edge: et1, ori: false },
          { edge: ev1, ori: false },
        ]),
        [],
        this.plane(pts[1]!, nx, ny),
        true,
      ),
      // Back (+Y): 2 -> 3 -> 7 -> 6
      this.advancedFace(
        this.edgeLoop([
          { edge: eb2, ori: true },
          { edge: ev3, ori: true },
          { edge: et2, ori: false },
          { edge: ev2, ori: false },
        ]),
        [],
        this.plane(pts[2]!, ny, vScale(nx, -1)),
        true,
      ),
      // Left (-X): 3 -> 0 -> 4 -> 7
      this.advancedFace(
        this.edgeLoop([
          { edge: eb3, ori: true },
          { edge: ev0, ori: true },
          { edge: et3, ori: false },
          { edge: ev3, ori: false },
        ]),
        [],
        this.plane(pts[3]!, vScale(nx, -1), vScale(ny, -1)),
        true,
      ),
    ]

    return this.manifoldSolid(shape.name ?? 'Box', faces)
  }

  buildExtrude(shape: Extract<StepShapeDef, { type: 'extrude' }>): number {
    const depth = positive(shape.depth, 'extrude depth')
    const f = buildFrame(shape)

    let outer = dedupeRing2D(shape.outerLoop)
    if (signedArea2D(outer) < 0) outer = [...outer].reverse()
    const holes = (shape.holes ?? []).map(h => {
      const cleaned = dedupeRing2D(h)
      return signedArea2D(cleaned) > 0 ? [...cleaned].reverse() : cleaned
    })

    const sideFaces: number[] = []
    const buildRingEdges = (ring: readonly StepVec2[]) => {
      const n = ring.length
      const bPts = ring.map(p => toWorld(f, p[0], p[1], 0))
      const tPts = ring.map(p => toWorld(f, p[0], p[1], depth))
      const bVerts = bPts.map(p => this.vertex(p))
      const tVerts = tPts.map(p => this.vertex(p))
      const eb = ring.map((_, i) => this.lineEdge(bVerts[i]!, bPts[i]!, bVerts[(i + 1) % n]!, bPts[(i + 1) % n]!))
      const et = ring.map((_, i) => this.lineEdge(tVerts[i]!, tPts[i]!, tVerts[(i + 1) % n]!, tPts[(i + 1) % n]!))
      const ev = ring.map((_, i) => this.lineEdge(bVerts[i]!, bPts[i]!, tVerts[i]!, tPts[i]!))

      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        const dx = ring[j]![0] - ring[i]![0]
        const dy = ring[j]![1] - ring[i]![1]
        // Outward normal for CCW outer ring (and inward-into-hole normal for CW hole ring): `(dy, -dx, 0)`.
        const normal = dirToWorld(f, dy, -dx, 0)
        const tangent = dirToWorld(f, dx, dy, 0)
        sideFaces.push(
          this.advancedFace(
            this.edgeLoop([
              { edge: eb[i]!, ori: true },
              { edge: ev[j]!, ori: true },
              { edge: et[i]!, ori: false },
              { edge: ev[i]!, ori: false },
            ]),
            [],
            this.plane(bPts[i]!, normal, tangent),
            true,
          ),
        )
      }
      return { eb, et, bOrigin: bPts[0]!, tOrigin: tPts[0]! }
    }

    const outerData = buildRingEdges(outer)
    const holeData = holes.map(h => buildRingEdges(h))

    // Bottom face (-Z): reversed ring traversal so outward normal (-Z) obeys right-hand rule.
    const bottomOuterLoop = this.edgeLoop(
      [...outerData.eb].reverse().map(e => ({ edge: e, ori: false })),
    )
    const bottomHoleLoops = holeData.map(hd =>
      this.edgeLoop([...hd.eb].reverse().map(e => ({ edge: e, ori: false }))),
    )
    const bottomFace = this.advancedFace(
      bottomOuterLoop,
      bottomHoleLoops,
      this.plane(outerData.bOrigin, vScale(f.z, -1), f.x),
      true,
    )

    // Top face (+Z): forward ring traversal.
    const topOuterLoop = this.edgeLoop(outerData.et.map(e => ({ edge: e, ori: true })))
    const topHoleLoops = holeData.map(hd => this.edgeLoop(hd.et.map(e => ({ edge: e, ori: true }))))
    const topFace = this.advancedFace(
      topOuterLoop,
      topHoleLoops,
      this.plane(outerData.tOrigin, f.z, f.x),
      true,
    )

    return this.manifoldSolid(shape.name ?? 'ExtrudedSolid', [bottomFace, topFace, ...sideFaces])
  }

  buildCylinder(shape: Extract<StepShapeDef, { type: 'cylinder' }>): number {
    const r = positive(shape.radius, 'cylinder radius')
    const h = positive(shape.height, 'cylinder height')
    const f = buildFrame(shape)
    const cBot = f.origin
    const cTop = toWorld(f, 0, 0, h)

    // 4 quadrant vertices per cap -> 90-degree arcs with zero 180-degree direction ambiguity.
    const angles = [0, 0.5 * Math.PI, Math.PI, 1.5 * Math.PI]
    const bPts = angles.map(a => toWorld(f, r * Math.cos(a), r * Math.sin(a), 0))
    const tPts = angles.map(a => toWorld(f, r * Math.cos(a), r * Math.sin(a), h))
    const bV = bPts.map(p => this.vertex(p))
    const tV = tPts.map(p => this.vertex(p))

    const bArcs = [0, 1, 2, 3].map(i =>
      this.circleEdge(bV[i]!, bV[(i + 1) % 4]!, cBot, f.z, dirToWorld(f, Math.cos(angles[i]!), Math.sin(angles[i]!), 0), r),
    )
    const tArcs = [0, 1, 2, 3].map(i =>
      this.circleEdge(tV[i]!, tV[(i + 1) % 4]!, cTop, f.z, dirToWorld(f, Math.cos(angles[i]!), Math.sin(angles[i]!), 0), r),
    )
    const vLines = [0, 1, 2, 3].map(i => this.lineEdge(bV[i]!, bPts[i]!, tV[i]!, tPts[i]!))

    const cylSurface = this.add('CYLINDRICAL_SURFACE', [
      stepString(''),
      stepRef(this.axis2(cBot, f.z, f.x)),
      stepReal(r),
    ])

    const lateralFaces = [0, 1, 2, 3].map(i =>
      this.advancedFace(
        this.edgeLoop([
          { edge: bArcs[i]!, ori: true },
          { edge: vLines[(i + 1) % 4]!, ori: true },
          { edge: tArcs[i]!, ori: false },
          { edge: vLines[i]!, ori: false },
        ]),
        [],
        cylSurface,
        true,
      ),
    )

    const bottomFace = this.advancedFace(
      this.edgeLoop([3, 2, 1, 0].map(i => ({ edge: bArcs[i]!, ori: false }))),
      [],
      this.plane(cBot, vScale(f.z, -1), f.x),
      true,
    )
    const topFace = this.advancedFace(
      this.edgeLoop([0, 1, 2, 3].map(i => ({ edge: tArcs[i]!, ori: true }))),
      [],
      this.plane(cTop, f.z, f.x),
      true,
    )

    return this.manifoldSolid(shape.name ?? 'Cylinder', [bottomFace, topFace, ...lateralFaces])
  }

  buildCone(shape: Extract<StepShapeDef, { type: 'cone' }>): number {
    const r1 = nonNegative(shape.radius1, 'cone radius1')
    const r2 = nonNegative(shape.radius2, 'cone radius2')
    const h = positive(shape.height, 'cone height')
    if (r1 <= 1e-12 && r2 <= 1e-12) throw new RangeError('STEP cone requires at least one positive radius')
    if (Math.abs(r1 - r2) <= 1e-12) {
      return this.buildCylinder({ ...shape, type: 'cylinder', radius: r1 })
    }
    // If r1 === 0 (apex at bottom), flip local frame so base r > 0 is at z'=0 and apex is at z'=h.
    if (r1 <= 1e-12) {
      const fOrig = buildFrame(shape)
      return this.buildCone({
        ...shape,
        radius1: r2,
        radius2: 0,
        origin: toWorld(fOrig, 0, 0, h),
        axis: vScale(fOrig.z, -1),
        refDirection: fOrig.x,
      })
    }

    const f = buildFrame(shape)
    const cBot = f.origin
    const cTop = toWorld(f, 0, 0, h)
    // ISO 10303-42 Clause 4.4.49 requires `0 < semi_angle < pi/2`, with the surface Z axis
    // pointing in the direction of increasing radius.
    const increasingUp = r2 > r1
    const semiAngle = Math.atan2(Math.abs(r2 - r1), h)
    const coneAxisOrigin = increasingUp ? cBot : cTop
    const coneAxisDir = increasingUp ? f.z : vScale(f.z, -1)
    const coneBaseRadius = increasingUp ? r1 : r2
    const coneSurface = this.add('CONICAL_SURFACE', [
      stepString(''),
      stepRef(this.axis2(coneAxisOrigin, coneAxisDir, f.x)),
      stepReal(coneBaseRadius),
      stepReal(semiAngle),
    ])

    const angles = [0, 0.5 * Math.PI, Math.PI, 1.5 * Math.PI]
    const bPts = angles.map(a => toWorld(f, r1 * Math.cos(a), r1 * Math.sin(a), 0))
    const bV = bPts.map(p => this.vertex(p))
    const bArcs = [0, 1, 2, 3].map(i =>
      this.circleEdge(bV[i]!, bV[(i + 1) % 4]!, cBot, f.z, dirToWorld(f, Math.cos(angles[i]!), Math.sin(angles[i]!), 0), r1),
    )
    const bottomFace = this.advancedFace(
      this.edgeLoop([3, 2, 1, 0].map(i => ({ edge: bArcs[i]!, ori: false }))),
      [],
      this.plane(cBot, vScale(f.z, -1), f.x),
      true,
    )

    if (r2 <= 1e-12) {
      // Pointed cone: 4 triangular quadrant faces meeting cleanly at apex vertex.
      const apexV = this.vertex(cTop)
      const slant = [0, 1, 2, 3].map(i => this.lineEdge(bV[i]!, bPts[i]!, apexV, cTop))
      const lateral = [0, 1, 2, 3].map(i =>
        this.advancedFace(
          this.edgeLoop([
            { edge: bArcs[i]!, ori: true },
            { edge: slant[(i + 1) % 4]!, ori: true },
            { edge: slant[i]!, ori: false },
          ]),
          [],
          coneSurface,
          true,
        ),
      )
      return this.manifoldSolid(shape.name ?? 'Cone', [bottomFace, ...lateral])
    }

    // Frustum cone: r1 > 0 and r2 > 0.
    const tPts = angles.map(a => toWorld(f, r2 * Math.cos(a), r2 * Math.sin(a), h))
    const tV = tPts.map(p => this.vertex(p))
    const tArcs = [0, 1, 2, 3].map(i =>
      this.circleEdge(tV[i]!, tV[(i + 1) % 4]!, cTop, f.z, dirToWorld(f, Math.cos(angles[i]!), Math.sin(angles[i]!), 0), r2),
    )
    const slant = [0, 1, 2, 3].map(i => this.lineEdge(bV[i]!, bPts[i]!, tV[i]!, tPts[i]!))
    const lateral = [0, 1, 2, 3].map(i =>
      this.advancedFace(
        this.edgeLoop([
          { edge: bArcs[i]!, ori: true },
          { edge: slant[(i + 1) % 4]!, ori: true },
          { edge: tArcs[i]!, ori: false },
          { edge: slant[i]!, ori: false },
        ]),
        [],
        coneSurface,
        true,
      ),
    )
    const topFace = this.advancedFace(
      this.edgeLoop([0, 1, 2, 3].map(i => ({ edge: tArcs[i]!, ori: true }))),
      [],
      this.plane(cTop, f.z, f.x),
      true,
    )
    return this.manifoldSolid(shape.name ?? 'Cone', [bottomFace, topFace, ...lateral])
  }

  buildSphere(shape: Extract<StepShapeDef, { type: 'sphere' }>): number {
    const r = positive(shape.radius, 'sphere radius')
    const c: [number, number, number] = shape.center ? [shape.center[0], shape.center[1], shape.center[2]] : [0, 0, 0]

    // 8-octant analytic SPHERICAL_SURFACE decomposition (6 vertices, 12 90-degree great-circle arcs, 8 faces: V-E+F = 2).
    const pXP = vAdd(c, [r, 0, 0])
    const pYP = vAdd(c, [0, r, 0])
    const pXN = vAdd(c, [-r, 0, 0])
    const pYN = vAdd(c, [0, -r, 0])
    const pZP = vAdd(c, [0, 0, r])
    const pZN = vAdd(c, [0, 0, -r])

    const vEq = [this.vertex(pXP), this.vertex(pYP), this.vertex(pXN), this.vertex(pYN)]
    const vN = this.vertex(pZP)
    const vS = this.vertex(pZN)

    const eqDirs: [number, number, number][] = [
      [1, 0, 0],
      [0, 1, 0],
      [-1, 0, 0],
      [0, -1, 0],
    ]
    const meridianNormals: [number, number, number][] = [
      [0, -1, 0], // plane through +X and +Z has normal -Y so +X rotates toward +Z!
      [1, 0, 0],  // plane through +Y and +Z has normal +X so +Y rotates toward +Z!
      [0, 1, 0],  // plane through -X and +Z has normal +Y so -X rotates toward +Z!
      [-1, 0, 0], // plane through -Y and +Z has normal -X so -Y rotates toward +Z!
    ]

    // Equatorial quarter-circles: eq[i] goes from vEq[i] -> vEq[(i+1)%4] around +Z.
    const eq = [0, 1, 2, 3].map(i => this.circleEdge(vEq[i]!, vEq[(i + 1) % 4]!, c, [0, 0, 1], eqDirs[i]!, r))
    // Northern meridian quarter-circles: mN[i] goes from vEq[i] -> vN.
    const mN = [0, 1, 2, 3].map(i => this.circleEdge(vEq[i]!, vN, c, meridianNormals[i]!, eqDirs[i]!, r))
    // Southern meridian quarter-circles: mS[i] goes from vS -> vEq[i] (from -Z rotating by +90 deg toward eqDirs[i] around meridianNormals[i]).
    const mS = [0, 1, 2, 3].map(i => this.circleEdge(vS, vEq[i]!, c, meridianNormals[i]!, [0, 0, -1], r))

    const sphereSurface = this.add('SPHERICAL_SURFACE', [
      stepString(''),
      stepRef(this.axis2(c, [0, 0, 1], [1, 0, 0])),
      stepReal(r),
    ])

    const faces: number[] = []
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      // Northern octant i: vEq[i] -> vEq[j] -> vN -> vEq[i] (CCW from outside).
      faces.push(
        this.advancedFace(
          this.edgeLoop([
            { edge: eq[i]!, ori: true },
            { edge: mN[j]!, ori: true },
            { edge: mN[i]!, ori: false },
          ]),
          [],
          sphereSurface,
          true,
        ),
      )
      // Southern octant i: vEq[j] -> vEq[i] -> vS -> vEq[j] (CCW from outside).
      faces.push(
        this.advancedFace(
          this.edgeLoop([
            { edge: eq[i]!, ori: false },
            { edge: mS[i]!, ori: false },
            { edge: mS[j]!, ori: true },
          ]),
          [],
          sphereSurface,
          true,
        ),
      )
    }

    return this.manifoldSolid(shape.name ?? 'Sphere', faces)
  }

  buildTorus(shape: Extract<StepShapeDef, { type: 'torus' }>): number {
    const maj = positive(shape.majorRadius, 'torus majorRadius')
    const min = positive(shape.minorRadius, 'torus minorRadius')
    if (min >= maj) throw new RangeError('STEP torus minorRadius must be smaller than majorRadius')
    const f = buildFrame(shape)

    const torusSurface = this.add('TOROIDAL_SURFACE', [
      stepString(''),
      stepRef(this.axis2(f.origin, f.z, f.x)),
      stepReal(maj),
      stepReal(min),
    ])

    const angles = [0, 0.5 * Math.PI, Math.PI, 1.5 * Math.PI]
    // 4x4 grid of vertices `[uIdx][vIdx]`.
    const verts: number[][] = []
    for (let i = 0; i < 4; i++) {
      const u = angles[i]!
      const row: number[] = []
      for (let j = 0; j < 4; j++) {
        const v = angles[j]!
        const rad = maj + min * Math.cos(v)
        row.push(this.vertex(toWorld(f, rad * Math.cos(u), rad * Math.sin(u), min * Math.sin(v))))
      }
      verts.push(row)
    }

    // Parallel (constant-v) quarter-circle edges: uEdges[j][i] from u_i -> u_{i+1} at fixed v_j.
    const uEdges: number[][] = []
    for (let j = 0; j < 4; j++) {
      const v = angles[j]!
      const rad = maj + min * Math.cos(v)
      const center = toWorld(f, 0, 0, min * Math.sin(v))
      const row: number[] = []
      for (let i = 0; i < 4; i++) {
        const u = angles[i]!
        row.push(
          this.circleEdge(
            verts[i]![j]!,
            verts[(i + 1) % 4]![j]!,
            center,
            f.z,
            dirToWorld(f, Math.cos(u), Math.sin(u), 0),
            rad,
          ),
        )
      }
      uEdges.push(row)
    }

    // Meridian (constant-u) quarter-circle edges: vEdges[i][j] from v_j -> v_{j+1} at fixed u_i.
    const vEdges: number[][] = []
    for (let i = 0; i < 4; i++) {
      const u = angles[i]!
      const center = toWorld(f, maj * Math.cos(u), maj * Math.sin(u), 0)
      const normal = dirToWorld(f, Math.sin(u), -Math.cos(u), 0)
      const row: number[] = []
      for (let j = 0; j < 4; j++) {
        const v = angles[j]!
        const xRef = dirToWorld(f, Math.cos(u) * Math.cos(v), Math.sin(u) * Math.cos(v), Math.sin(v))
        row.push(this.circleEdge(verts[i]![j]!, verts[i]![(j + 1) % 4]!, center, normal, xRef, min))
      }
      vEdges.push(row)
    }

    const faces: number[] = []
    for (let i = 0; i < 4; i++) {
      const iNext = (i + 1) % 4
      for (let j = 0; j < 4; j++) {
        const jNext = (j + 1) % 4
        faces.push(
          this.advancedFace(
            this.edgeLoop([
              { edge: uEdges[j]![i]!, ori: true },
              { edge: vEdges[iNext]![j]!, ori: true },
              { edge: uEdges[jNext]![i]!, ori: false },
              { edge: vEdges[i]![j]!, ori: false },
            ]),
            [],
            torusSurface,
            true,
          ),
        )
      }
    }

    return this.manifoldSolid(shape.name ?? 'Torus', faces)
  }

  buildFacetedBrep(shape: Extract<StepShapeDef, { type: 'faceted-brep' }>): number {
    if (shape.vertices.length < 4 || shape.faces.length < 4) {
      throw new RangeError('STEP faceted-brep requires at least 4 vertices and 4 faces')
    }
    const ptIds = shape.vertices.map(v => this.point3(v))
    const faceIds: number[] = []

    for (const face of shape.faces) {
      if (face.outer.length < 3) throw new RangeError('STEP facet outer loop requires at least 3 vertex indices')
      for (const idx of face.outer) {
        if (!Number.isInteger(idx) || idx < 0 || idx >= ptIds.length) {
          throw new RangeError('STEP facet vertex index out of bounds: ' + idx)
        }
      }
      const p0 = shape.vertices[face.outer[0]!]!
      const p1 = shape.vertices[face.outer[1]!]!
      const p2 = shape.vertices[face.outer[2]!]!
      const e1 = vSub(p1, p0)
      const normal = vNorm(vCross(e1, vSub(p2, p0)))
      const xRef = vNorm(e1)
      const planeId = this.plane(p0, normal, xRef)

      const outerPoly = this.add('POLY_LOOP', [stepString(''), stepList(face.outer.map(i => stepRef(ptIds[i]!)))])
      const bounds: number[] = [this.add('FACE_OUTER_BOUND', [stepString(''), stepRef(outerPoly), stepBool(true)])]
      for (const hole of face.holes ?? []) {
        if (hole.length < 3) throw new RangeError('STEP facet hole loop requires at least 3 vertex indices')
        const holePoly = this.add('POLY_LOOP', [stepString(''), stepList(hole.map(i => stepRef(ptIds[i]!)))])
        bounds.push(this.add('FACE_BOUND', [stepString(''), stepRef(holePoly), stepBool(true)]))
      }
      faceIds.push(this.add('FACE_SURFACE', [stepString(''), stepList(bounds.map(stepRef)), stepRef(planeId), stepBool(true)]))
    }

    const shell = this.add('CLOSED_SHELL', [stepString(''), stepList(faceIds.map(stepRef))])
    return this.add('FACETED_BREP', [stepString(shape.name ?? 'FacetedSolid'), stepRef(shell)])
  }

  buildMesh(shape: Extract<StepShapeDef, { type: 'mesh' }>, schema: StepSchema): { itemId: number; tessellated: boolean } {
    if (shape.vertices.length < 3 || shape.triangles.length < 1) {
      throw new RangeError('STEP mesh requires at least 3 vertices and 1 triangle')
    }
    for (const [a, b, c] of shape.triangles) {
      if (
        !Number.isInteger(a) || a < 0 || a >= shape.vertices.length ||
        !Number.isInteger(b) || b < 0 || b >= shape.vertices.length ||
        !Number.isInteger(c) || c < 0 || c >= shape.vertices.length ||
        a === b || b === c || a === c
      ) {
        throw new RangeError('Invalid triangle vertex indices in STEP mesh')
      }
    }

    if (schema === 'AP242') {
      const coordValues = shape.vertices.map(v => stepList([stepReal(v[0]), stepReal(v[1]), stepReal(v[2])]))
      const coordsId = this.add('COORDINATES_LIST', [
        stepString(''),
        stepInt(shape.vertices.length),
        stepList(coordValues),
      ])
      const normalValues = (shape.normals ?? []).map(n => {
        const u = vNorm(n)
        return stepList([stepReal(u[0]), stepReal(u[1]), stepReal(u[2])])
      })
      const pnindex = shape.vertices.map((_, idx) => stepInt(idx + 1))
      const triValues = shape.triangles.map(([a, b, c]) => stepList([stepInt(a + 1), stepInt(b + 1), stepInt(c + 1)]))
      const tss = this.add('TRIANGULATED_SURFACE_SET', [
        stepString(shape.name ?? 'Mesh'),
        stepRef(coordsId),
        stepInt(shape.vertices.length),
        stepList(normalValues),
        stepList(pnindex),
        stepList(triValues),
      ])
      return { itemId: tss, tessellated: true }
    }

    // For AP203 / AP214, emit a SHELL_BASED_SURFACE_MODEL of planar triangular FACE_SURFACEs.
    const ptIds = shape.vertices.map(v => this.point3(v))
    const faceIds: number[] = []
    for (const [a, b, c] of shape.triangles) {
      const p0 = shape.vertices[a]!
      const p1 = shape.vertices[b]!
      const p2 = shape.vertices[c]!
      const e1 = vSub(p1, p0)
      const normal = vNorm(vCross(e1, vSub(p2, p0)))
      const planeId = this.plane(p0, normal, vNorm(e1))
      const loop = this.add('POLY_LOOP', [stepString(''), stepList([stepRef(ptIds[a]!), stepRef(ptIds[b]!), stepRef(ptIds[c]!)])])
      const bound = this.add('FACE_OUTER_BOUND', [stepString(''), stepRef(loop), stepBool(true)])
      faceIds.push(this.add('FACE_SURFACE', [stepString(''), stepList([stepRef(bound)]), stepRef(planeId), stepBool(true)]))
    }
    const openShell = this.add('OPEN_SHELL', [stepString(''), stepList(faceIds.map(stepRef))])
    const sbsm = this.add('SHELL_BASED_SURFACE_MODEL', [stepString(shape.name ?? 'Mesh'), stepList([stepRef(openShell)])])
    return { itemId: sbsm, tessellated: false }
  }

  buildNurbsSurface(shape: Extract<StepShapeDef, { type: 'nurbs-surface' }>): number {
    const uDeg = shape.uDegree
    const vDeg = shape.vDegree
    const nU = shape.controlPoints.length
    const nV = shape.controlPoints[0]?.length ?? 0
    if (nU <= uDeg || nV <= vDeg) {
      throw new RangeError('STEP NURBS surface control grid must exceed (uDegree, vDegree)')
    }
    const cpRows = shape.controlPoints.map(row => {
      if (row.length !== nV) throw new RangeError('Ragged control-point grid in STEP NURBS surface')
      return stepList(row.map(pt => stepRef(this.point3(pt))))
    })
    const uFlat = shape.uKnots ? [...shape.uKnots] : defaultClampedKnots(uDeg, nU)
    const vFlat = shape.vKnots ? [...shape.vKnots] : defaultClampedKnots(vDeg, nV)
    if (uFlat.length !== nU + uDeg + 1 || vFlat.length !== nV + vDeg + 1) {
      throw new RangeError('Invalid knot vector length on STEP NURBS surface')
    }
    const uComp = compressKnots(uFlat)
    const vComp = compressKnots(vFlat)

    let surfId: number
    if (shape.weights) {
      if (shape.weights.length !== nU || shape.weights.some(r => r.length !== nV)) {
        throw new RangeError('STEP NURBS surface weights matrix must match controlPoints dimensions')
      }
      const wRows = shape.weights.map(row => stepList(row.map(w => stepReal(positive(w, 'NURBS weight')))))
      surfId = this.addComplex([
        { typeName: 'BOUNDED_SURFACE', parameters: [] },
        {
          typeName: 'B_SPLINE_SURFACE',
          parameters: [
            stepInt(uDeg),
            stepInt(vDeg),
            stepList(cpRows),
            stepEnum('UNSPECIFIED'),
            stepBool(false),
            stepBool(false),
            stepBool(false),
          ],
        },
        {
          typeName: 'B_SPLINE_SURFACE_WITH_KNOTS',
          parameters: [
            stepList(uComp.mults.map(stepInt)),
            stepList(vComp.mults.map(stepInt)),
            stepList(uComp.unique.map(stepReal)),
            stepList(vComp.unique.map(stepReal)),
            stepEnum('UNSPECIFIED'),
          ],
        },
        { typeName: 'GEOMETRIC_REPRESENTATION_ITEM', parameters: [] },
        { typeName: 'RATIONAL_B_SPLINE_SURFACE', parameters: [stepList(wRows)] },
        { typeName: 'REPRESENTATION_ITEM', parameters: [stepString(shape.name ?? '')] },
        { typeName: 'SURFACE', parameters: [] },
      ])
    } else {
      surfId = this.add('B_SPLINE_SURFACE_WITH_KNOTS', [
        stepString(shape.name ?? ''),
        stepInt(uDeg),
        stepInt(vDeg),
        stepList(cpRows),
        stepEnum('UNSPECIFIED'),
        stepBool(false),
        stepBool(false),
        stepBool(false),
        stepList(uComp.mults.map(stepInt)),
        stepList(vComp.mults.map(stepInt)),
        stepList(uComp.unique.map(stepReal)),
        stepList(vComp.unique.map(stepReal)),
        stepEnum('UNSPECIFIED'),
      ])
    }

    // Wrap bounded surface patch into a 4-edge topological FACE_SURFACE -> OPEN_SHELL -> SHELL_BASED_SURFACE_MODEL
    // so all CAD kernels import it as a manifold surface item.
    const u0 = uFlat[uDeg]!, u1 = uFlat[uFlat.length - 1 - uDeg]!
    const v0 = vFlat[vDeg]!, v1 = vFlat[vFlat.length - 1 - vDeg]!
    const corners: StepVec3[] = [
      shape.controlPoints[0]![0]!,
      shape.controlPoints[nU - 1]![0]!,
      shape.controlPoints[nU - 1]![nV - 1]!,
      shape.controlPoints[0]![nV - 1]!,
    ]
    const cv = corners.map(c => this.vertex(c))
    const extractIsoCurve = (pts: StepVec3[], deg: number, flatKnots: number[], wts?: number[]): number => {
      const kc = compressKnots(flatKnots)
      const cpRefs = stepList(pts.map(p => stepRef(this.point3(p))))
      if (wts) {
        return this.addComplex([
          { typeName: 'BOUNDED_CURVE', parameters: [] },
          {
            typeName: 'B_SPLINE_CURVE',
            parameters: [stepInt(deg), cpRefs, stepEnum('UNSPECIFIED'), stepBool(false), stepBool(false)],
          },
          {
            typeName: 'B_SPLINE_CURVE_WITH_KNOTS',
            parameters: [stepList(kc.mults.map(stepInt)), stepList(kc.unique.map(stepReal)), stepEnum('UNSPECIFIED')],
          },
          { typeName: 'CURVE', parameters: [] },
          { typeName: 'GEOMETRIC_REPRESENTATION_ITEM', parameters: [] },
          { typeName: 'RATIONAL_B_SPLINE_CURVE', parameters: [stepList(wts.map(stepReal))] },
          { typeName: 'REPRESENTATION_ITEM', parameters: [stepString('')] },
        ])
      }
      return this.add('B_SPLINE_CURVE_WITH_KNOTS', [
        stepString(''),
        stepInt(deg),
        cpRefs,
        stepEnum('UNSPECIFIED'),
        stepBool(false),
        stepBool(false),
        stepList(kc.mults.map(stepInt)),
        stepList(kc.unique.map(stepReal)),
        stepEnum('UNSPECIFIED'),
      ])
    }
    void u0; void u1; void v0; void v1
    const cBottom = extractIsoCurve(
      shape.controlPoints.map(r => r[0]!),
      uDeg,
      uFlat,
      shape.weights ? shape.weights.map(r => r[0]!) : undefined,
    )
    const cRight = extractIsoCurve(
      [...shape.controlPoints[nU - 1]!],
      vDeg,
      vFlat,
      shape.weights ? [...shape.weights[nU - 1]!] : undefined,
    )
    const cTop = extractIsoCurve(
      shape.controlPoints.map(r => r[nV - 1]!),
      uDeg,
      uFlat,
      shape.weights ? shape.weights.map(r => r[nV - 1]!) : undefined,
    )
    const cLeft = extractIsoCurve(
      [...shape.controlPoints[0]!],
      vDeg,
      vFlat,
      shape.weights ? [...shape.weights[0]!] : undefined,
    )
    const e0 = this.add('EDGE_CURVE', [stepString(''), stepRef(cv[0]!), stepRef(cv[1]!), stepRef(cBottom), stepBool(true)])
    const e1 = this.add('EDGE_CURVE', [stepString(''), stepRef(cv[1]!), stepRef(cv[2]!), stepRef(cRight), stepBool(true)])
    const e2 = this.add('EDGE_CURVE', [stepString(''), stepRef(cv[3]!), stepRef(cv[2]!), stepRef(cTop), stepBool(true)])
    const e3 = this.add('EDGE_CURVE', [stepString(''), stepRef(cv[0]!), stepRef(cv[3]!), stepRef(cLeft), stepBool(true)])
    const face = this.advancedFace(
      this.edgeLoop([
        { edge: e0, ori: true },
        { edge: e1, ori: true },
        { edge: e2, ori: false },
        { edge: e3, ori: false },
      ]),
      [],
      surfId,
      true,
    )
    const shell = this.add('OPEN_SHELL', [stepString(''), stepList([stepRef(face)])])
    return this.add('SHELL_BASED_SURFACE_MODEL', [stepString(shape.name ?? 'NurbsSurface'), stepList([stepRef(shell)])])
  }

  buildWireframe(shape: Extract<StepShapeDef, { type: 'wireframe' }>): number {
    if (shape.curves.length === 0) throw new RangeError('STEP wireframe requires at least one curve')
    const curveIds: number[] = []

    for (const c of shape.curves) {
      switch (c.type) {
        case 'line': {
          const d = vSub(c.end, c.start)
          const len = positive(Math.hypot(d[0], d[1], d[2]), 'wireframe line length')
          const basis = this.add('LINE', [stepString(''), stepRef(this.point3(c.start)), stepRef(this.vec3(d, 1))])
          curveIds.push(
            this.add('TRIMMED_CURVE', [
              stepString(''),
              stepRef(basis),
              stepList([stepTyped('PARAMETER_VALUE', stepReal(0)), stepRef(this.point3(c.start))]),
              stepList([stepTyped('PARAMETER_VALUE', stepReal(len)), stepRef(this.point3(c.end))]),
              stepBool(true),
              stepEnum('CARTESIAN'),
            ]),
          )
          break
        }
        case 'polyline': {
          if (c.points.length < 2) throw new RangeError('STEP polyline requires at least 2 points')
          curveIds.push(this.add('POLYLINE', [stepString(''), stepList(c.points.map(p => stepRef(this.point3(p))))]))
          break
        }
        case 'circle': {
          const f = buildFrame({ origin: c.center, axis: c.normal, refDirection: c.refDirection })
          curveIds.push(
            this.add('CIRCLE', [
              stepString(''),
              stepRef(this.axis2(f.origin, f.z, f.x)),
              stepReal(positive(c.radius, 'circle radius')),
            ]),
          )
          break
        }
        case 'arc': {
          const r = positive(c.radius, 'arc radius')
          const f = buildFrame({ origin: c.center, axis: c.normal, refDirection: c.refDirection })
          const basis = this.add('CIRCLE', [stepString(''), stepRef(this.axis2(f.origin, f.z, f.x)), stepReal(r)])
          const a0 = (c.startAngle * Math.PI) / 180
          const a1 = (c.endAngle * Math.PI) / 180
          const p0 = toWorld(f, r * Math.cos(a0), r * Math.sin(a0), 0)
          const p1 = toWorld(f, r * Math.cos(a1), r * Math.sin(a1), 0)
          curveIds.push(
            this.add('TRIMMED_CURVE', [
              stepString(''),
              stepRef(basis),
              stepList([stepTyped('PARAMETER_VALUE', stepReal(a0)), stepRef(this.point3(p0))]),
              stepList([stepTyped('PARAMETER_VALUE', stepReal(a1)), stepRef(this.point3(p1))]),
              stepBool(a1 >= a0),
              stepEnum('PARAMETER'),
            ]),
          )
          break
        }
        case 'bspline': {
          const flat = c.knots ? [...c.knots] : defaultClampedKnots(c.degree, c.controlPoints.length)
          if (flat.length !== c.controlPoints.length + c.degree + 1) {
            throw new RangeError('Invalid STEP B-spline curve knot vector length')
          }
          const kc = compressKnots(flat)
          const cpRefs = stepList(c.controlPoints.map(p => stepRef(this.point3(p))))
          if (c.weights) {
            if (c.weights.length !== c.controlPoints.length) throw new RangeError('Mismatched STEP B-spline weights')
            curveIds.push(
              this.addComplex([
                { typeName: 'BOUNDED_CURVE', parameters: [] },
                {
                  typeName: 'B_SPLINE_CURVE',
                  parameters: [
                    stepInt(c.degree),
                    cpRefs,
                    stepEnum('UNSPECIFIED'),
                    stepBool(Boolean(c.closed)),
                    stepBool(false),
                  ],
                },
                {
                  typeName: 'B_SPLINE_CURVE_WITH_KNOTS',
                  parameters: [
                    stepList(kc.mults.map(stepInt)),
                    stepList(kc.unique.map(stepReal)),
                    stepEnum('UNSPECIFIED'),
                  ],
                },
                { typeName: 'CURVE', parameters: [] },
                { typeName: 'GEOMETRIC_REPRESENTATION_ITEM', parameters: [] },
                {
                  typeName: 'RATIONAL_B_SPLINE_CURVE',
                  parameters: [stepList(c.weights.map(w => stepReal(positive(w, 'B-spline weight'))))],
                },
                { typeName: 'REPRESENTATION_ITEM', parameters: [stepString('')] },
              ]),
            )
          } else {
            curveIds.push(
              this.add('B_SPLINE_CURVE_WITH_KNOTS', [
                stepString(''),
                stepInt(c.degree),
                cpRefs,
                stepEnum('UNSPECIFIED'),
                stepBool(Boolean(c.closed)),
                stepBool(false),
                stepList(kc.mults.map(stepInt)),
                stepList(kc.unique.map(stepReal)),
                stepEnum('UNSPECIFIED'),
              ]),
            )
          }
          break
        }
      }
    }

    return this.add('GEOMETRIC_CURVE_SET', [stepString(shape.name ?? 'Wireframe'), stepList(curveIds.map(stepRef))])
  }

  styleItem(itemId: number, color: StepColor): number {
    for (const ch of color) {
      if (!Number.isFinite(ch) || ch < 0 || ch > 1) {
        throw new RangeError('STEP color channel must lie in [0, 1]')
      }
    }
    const rgb = this.add('COLOUR_RGB', [stepString(''), stepReal(color[0]), stepReal(color[1]), stepReal(color[2])])
    const fillColour = this.add('FILL_AREA_STYLE_COLOUR', [stepString(''), stepRef(rgb)])
    const fillStyle = this.add('FILL_AREA_STYLE', [stepString(''), stepList([stepRef(fillColour)])])
    const surfFill = this.add('SURFACE_STYLE_FILL_AREA', [stepRef(fillStyle)])
    const sideStyle = this.add('SURFACE_SIDE_STYLE', [stepString(''), stepList([stepRef(surfFill)])])
    const usage = this.add('SURFACE_STYLE_USAGE', [stepEnum('BOTH'), stepRef(sideStyle)])
    const psa = this.add('PRESENTATION_STYLE_ASSIGNMENT', [stepList([stepRef(usage)])])
    return this.add('STYLED_ITEM', [stepString(''), stepList([stepRef(psa)]), stepRef(itemId)])
  }
}

function schemaHeaderIdentifier(schema: StepSchema): {
  fileSchema: string
  protocol: string
  year: number
  contextName: string
} {
  switch (schema) {
    case 'AP203':
      return {
        fileSchema: 'CONFIG_CONTROL_DESIGN',
        protocol: 'configuration_controlled_3d_designs_of_mechanical_parts_and_assemblies',
        year: 1994,
        contextName: 'configuration controlled 3d designs of mechanical parts and assemblies',
      }
    case 'AP242':
      return {
        fileSchema: 'MANAGED_MODEL_BASED_3D_ENGINEERING_MIM_LF { 1 0 10303 442 1 1 4 }',
        protocol: 'managed_model_based_3d_engineering',
        year: 2014,
        contextName: 'managed model based 3d engineering',
      }
    case 'AP214':
    default:
      return {
        fileSchema: 'AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }',
        protocol: 'automotive_design',
        year: 2000,
        contextName: 'automotive design',
      }
  }
}

/**
 * Author a complete, standards-compliant 3D STEP (`AP203`, `AP214`, or `AP242`) document with exact B-Rep solids,
 * NURBS surfaces, AP242 tessellated meshes, 3D wireframes, colors, and hierarchical assemblies.
 */
export function createStep(options: StepCreateOptions = {}): StepDocument {
  const schema = options.schema ?? 'AP214'
  const format = options.format ?? 'p21'
  const units = options.units ?? 'mm'
  const meta = schemaHeaderIdentifier(schema)
  const docName = options.name ?? 'Model'

  const b = new StepBuilder()
  const appCtx = b.add('APPLICATION_CONTEXT', [stepString(meta.contextName)])
  b.add('APPLICATION_PROTOCOL_DEFINITION', [
    stepString('international standard'),
    stepString(meta.protocol),
    stepInt(meta.year),
    stepRef(appCtx),
  ])
  const prodCtx =
    schema === 'AP203'
      ? b.add('MECHANICAL_CONTEXT', [stepString(''), stepRef(appCtx), stepString('mechanical')])
      : b.add('PRODUCT_CONTEXT', [stepString(''), stepRef(appCtx), stepString('mechanical')])
  const pdCtx =
    schema === 'AP203'
      ? b.add('DESIGN_CONTEXT', [stepString(''), stepRef(appCtx), stepString('design')])
      : b.add('PRODUCT_DEFINITION_CONTEXT', [stepString('part definition'), stepRef(appCtx), stepString('design')])

  // Unit definitions
  let lenUnit: number
  if (units === 'in') {
    const mmUnit = b.addComplex([
      { typeName: 'LENGTH_UNIT', parameters: [] },
      { typeName: 'NAMED_UNIT', parameters: [stepDerived()] },
      { typeName: 'SI_UNIT', parameters: [stepEnum('MILLI'), stepEnum('METRE')] },
    ])
    const dims = b.add('DIMENSIONAL_EXPONENTS', [
      stepReal(1), stepReal(0), stepReal(0), stepReal(0), stepReal(0), stepReal(0), stepReal(0),
    ])
    const mwu = b.add('LENGTH_MEASURE_WITH_UNIT', [stepTyped('LENGTH_MEASURE', stepReal(25.4)), stepRef(mmUnit)])
    lenUnit = b.addComplex([
      { typeName: 'CONVERSION_BASED_UNIT', parameters: [stepString('INCH'), stepRef(mwu)] },
      { typeName: 'LENGTH_UNIT', parameters: [] },
      { typeName: 'NAMED_UNIT', parameters: [stepRef(dims)] },
    ])
  } else {
    const prefix = units === 'mm' ? stepEnum('MILLI') : units === 'cm' ? stepEnum('CENTI') : stepUnset()
    lenUnit = b.addComplex([
      { typeName: 'LENGTH_UNIT', parameters: [] },
      { typeName: 'NAMED_UNIT', parameters: [stepDerived()] },
      { typeName: 'SI_UNIT', parameters: [prefix, stepEnum('METRE')] },
    ])
  }
  const angUnit = b.addComplex([
    { typeName: 'NAMED_UNIT', parameters: [stepDerived()] },
    { typeName: 'PLANE_ANGLE_UNIT', parameters: [] },
    { typeName: 'SI_UNIT', parameters: [stepUnset(), stepEnum('RADIAN')] },
  ])
  const solidAngUnit = b.addComplex([
    { typeName: 'NAMED_UNIT', parameters: [stepDerived()] },
    { typeName: 'SI_UNIT', parameters: [stepUnset(), stepEnum('STERADIAN')] },
    { typeName: 'SOLID_ANGLE_UNIT', parameters: [] },
  ])
  const uncert = b.add('UNCERTAINTY_MEASURE_WITH_UNIT', [
    stepTyped('LENGTH_MEASURE', stepReal(1e-6)),
    stepRef(lenUnit),
    stepString('distance_accuracy_value'),
    stepString('confusion accuracy'),
  ])
  const geomCtx = b.addComplex([
    { typeName: 'GEOMETRIC_REPRESENTATION_CONTEXT', parameters: [stepInt(3)] },
    { typeName: 'GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT', parameters: [stepList([stepRef(uncert)])] },
    {
      typeName: 'GLOBAL_UNIT_ASSIGNED_CONTEXT',
      parameters: [stepList([stepRef(lenUnit), stepRef(angUnit), stepRef(solidAngUnit)])],
    },
    { typeName: 'REPRESENTATION_CONTEXT', parameters: [stepString('Context #1'), stepString('3D Context')] },
  ])

  const worldAxis = b.axis2([0, 0, 0], [0, 0, 1], [1, 0, 0])

  const partInputList: StepPartDef[] =
    options.parts && options.parts.length > 0
      ? [...options.parts]
      : [{ name: docName, ...(options.shapes ? { shapes: options.shapes } : {}) }]

  const partMap = new Map<string, StepPartDef>()
  for (const p of partInputList) {
    if (!p.name.trim()) throw new RangeError('STEP part name cannot be empty')
    if (partMap.has(p.name)) throw new RangeError('Duplicate STEP part name: ' + p.name)
    partMap.set(p.name, p)
  }

  // Detect missing or circular assembly references before emitting entities.
  const checkCycles = (name: string, stack: Set<string>): void => {
    const def = partMap.get(name)
    if (!def) throw new RangeError('Undefined STEP part referenced in assembly: ' + name)
    if (stack.has(name)) throw new RangeError('Circular STEP assembly reference involving ' + name)
    const next = new Set(stack)
    next.add(name)
    for (const inst of def.instances ?? []) checkCycles(inst.part, next)
  }
  for (const p of partInputList) checkCycles(p.name, new Set())

  const styledItemIds: number[] = []
  const builtParts = new Map<string, { pdId: number; rootRepId: number; prodId: number }>()

  for (const part of partInputList) {
    const prodId = b.add('PRODUCT', [
      stepString(part.name),
      stepString(part.name),
      stepString(''),
      stepList([stepRef(prodCtx)]),
    ])
    const formId = b.add('PRODUCT_DEFINITION_FORMATION', [stepString('1'), stepString(''), stepRef(prodId)])
    const pdId = b.add('PRODUCT_DEFINITION', [stepString('design'), stepString(''), stepRef(formId), stepRef(pdCtx)])
    const pdsId = b.add('PRODUCT_DEFINITION_SHAPE', [stepString(''), stepString(''), stepRef(pdId)])

    const advBrepItems: number[] = []
    const facetedItems: number[] = []
    const surfaceItems: number[] = []
    const tessItems: number[] = []
    const wireItems: number[] = []

    for (const shape of part.shapes ?? []) {
      let itemId: number
      switch (shape.type) {
        case 'box':
          itemId = b.buildBox(shape)
          advBrepItems.push(itemId)
          break
        case 'extrude':
          itemId = b.buildExtrude(shape)
          advBrepItems.push(itemId)
          break
        case 'cylinder':
          itemId = b.buildCylinder(shape)
          advBrepItems.push(itemId)
          break
        case 'cone':
          itemId = b.buildCone(shape)
          advBrepItems.push(itemId)
          break
        case 'sphere':
          itemId = b.buildSphere(shape)
          advBrepItems.push(itemId)
          break
        case 'torus':
          itemId = b.buildTorus(shape)
          advBrepItems.push(itemId)
          break
        case 'faceted-brep':
          itemId = b.buildFacetedBrep(shape)
          facetedItems.push(itemId)
          break
        case 'mesh': {
          const built = b.buildMesh(shape, schema)
          itemId = built.itemId
          if (built.tessellated) tessItems.push(itemId)
          else surfaceItems.push(itemId)
          break
        }
        case 'nurbs-surface':
          itemId = b.buildNurbsSurface(shape)
          surfaceItems.push(itemId)
          break
        case 'wireframe':
          itemId = b.buildWireframe(shape)
          wireItems.push(itemId)
          break
      }
      if (shape.color && schema !== 'AP203') {
        styledItemIds.push(b.styleItem(itemId, shape.color))
      }
    }

    const subReps: number[] = []
    if (advBrepItems.length > 0) {
      subReps.push(
        b.add('ADVANCED_BREP_SHAPE_REPRESENTATION', [
          stepString(part.name),
          stepList([stepRef(worldAxis), ...advBrepItems.map(stepRef)]),
          stepRef(geomCtx),
        ]),
      )
    }
    if (facetedItems.length > 0) {
      subReps.push(
        b.add('FACETED_BREP_SHAPE_REPRESENTATION', [
          stepString(part.name),
          stepList([stepRef(worldAxis), ...facetedItems.map(stepRef)]),
          stepRef(geomCtx),
        ]),
      )
    }
    if (surfaceItems.length > 0) {
      subReps.push(
        b.add('MANIFOLD_SURFACE_SHAPE_REPRESENTATION', [
          stepString(part.name),
          stepList([stepRef(worldAxis), ...surfaceItems.map(stepRef)]),
          stepRef(geomCtx),
        ]),
      )
    }
    if (tessItems.length > 0) {
      subReps.push(
        b.add('TESSELLATED_SHAPE_REPRESENTATION', [
          stepString(part.name),
          stepList([stepRef(worldAxis), ...tessItems.map(stepRef)]),
          stepRef(geomCtx),
        ]),
      )
    }
    if (wireItems.length > 0) {
      subReps.push(
        b.add('GEOMETRICALLY_BOUNDED_WIREFRAME_SHAPE_REPRESENTATION', [
          stepString(part.name),
          stepList([stepRef(worldAxis), ...wireItems.map(stepRef)]),
          stepRef(geomCtx),
        ]),
      )
    }

    let rootRepId: number
    const hasAssemblyInstances = (part.instances?.length ?? 0) > 0
    if (subReps.length === 1 && !hasAssemblyInstances) {
      rootRepId = subReps[0]!
    } else {
      rootRepId = b.add('SHAPE_REPRESENTATION', [
        stepString(part.name),
        stepList([stepRef(worldAxis)]),
        stepRef(geomCtx),
      ])
      for (const sr of subReps) {
        b.add('SHAPE_REPRESENTATION_RELATIONSHIP', [stepString(''), stepString(''), stepRef(rootRepId), stepRef(sr)])
      }
    }

    b.add('SHAPE_DEFINITION_REPRESENTATION', [stepRef(pdsId), stepRef(rootRepId)])
    builtParts.set(part.name, { pdId, rootRepId, prodId })
  }

  // Category registration
  const allProdIds = Array.from(builtParts.values(), v => stepRef(v.prodId))
  b.add('PRODUCT_RELATED_PRODUCT_CATEGORY', [stepString('part'), stepUnset(), stepList(allProdIds)])

  // Assembly instance links
  let usageCounter = 1
  for (const part of partInputList) {
    if (!part.instances || part.instances.length === 0) continue
    const parentInfo = builtParts.get(part.name)!
    const parentRepEntity = b.entities.find(e => e.id === parentInfo.rootRepId)!
    const parentItemsList = parentRepEntity.records[0]!.parameters[1]!
    const itemRefs = parentItemsList.kind === 'list' ? parentItemsList.items : []

    for (const inst of part.instances) {
      const childInfo = builtParts.get(inst.part)!
      const f = buildFrame(inst)
      const placedAxis = b.axis2(f.origin, f.z, f.x)
      itemRefs.push(stepRef(placedAxis))

      const idt = b.add('ITEM_DEFINED_TRANSFORMATION', [
        stepString(''),
        stepString(''),
        stepRef(worldAxis),
        stepRef(placedAxis),
      ])
      const repRel = b.addComplex([
        {
          typeName: 'REPRESENTATION_RELATIONSHIP',
          parameters: [stepString(''), stepString(''), stepRef(childInfo.rootRepId), stepRef(parentInfo.rootRepId)],
        },
        { typeName: 'REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION', parameters: [stepRef(idt)] },
        { typeName: 'SHAPE_REPRESENTATION_RELATIONSHIP', parameters: [] },
      ])
      const uid = String(usageCounter++)
      const instName = inst.name ?? inst.part + '_' + uid
      const nauo = b.add('NEXT_ASSEMBLY_USAGE_OCCURRENCE', [
        stepString(uid),
        stepString(instName),
        stepString(''),
        stepRef(parentInfo.pdId),
        stepRef(childInfo.pdId),
        stepUnset(),
      ])
      const nauoPds = b.add('PRODUCT_DEFINITION_SHAPE', [stepString(''), stepString(''), stepRef(nauo)])
      b.add('CONTEXT_DEPENDENT_SHAPE_REPRESENTATION', [stepRef(repRel), stepRef(nauoPds)])
    }
  }

  if (styledItemIds.length > 0) {
    b.add('MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION', [
      stepString(''),
      stepList(styledItemIds.map(stepRef)),
      stepRef(geomCtx),
    ])
  }

  const header: StepHeaderEntity[] = [
    {
      typeName: 'FILE_DESCRIPTION',
      parameters: [stepList([stepString(options.description ?? 'tsreport-core 3D STEP model')]), stepString('2;1')],
    },
    {
      typeName: 'FILE_NAME',
      parameters: [
        stepString(docName),
        stepString(options.timeStamp ?? '2026-01-01T00:00:00'),
        stepList([stepString(options.author ?? '')]),
        stepList([stepString(options.organization ?? '')]),
        stepString('tsreport-core'),
        stepString('tsreport-core'),
        stepString(''),
      ],
    },
    {
      typeName: 'FILE_SCHEMA',
      parameters: [stepList([stepString(meta.fileSchema)])],
    },
  ]

  return {
    format,
    header,
    dataSections: [{ entities: b.entities }],
  }
}

export interface StepPath2DInput {
  /** `tsreport-core` path command buffer (`0 = MoveTo`, `1 = LineTo`, `2 = CubicTo`, `3 = Close`). */
  commands: Uint8Array
  /** Flat `[x, y, ...]` coordinates corresponding to `commands`. */
  coords: ArrayLike<number>
  color?: StepColor
  name?: string
}

export interface StepFromPathsOptions extends StepPlacement3D {
  name?: string
  schema?: StepSchema
  format?: StepFormat
  units?: StepLengthUnit
  /**
   * Extrusion thickness along the placement Z axis.
   * When positive, closed 2D contours (with automatically detected inner holes) become `MANIFOLD_SOLID_BREP` solids.
   * When `0` or omitted, paths are emitted as 3D `GEOMETRIC_CURVE_SET` wireframe curves on the placement plane.
   */
  depth?: number
  /** Chord subdivisions per cubic Bezier segment (default `12`). */
  curveSegments?: number
  /** Flip input Y coordinates (useful when converting top-down PDF/SVG page coordinates into Z-up CAD XY, default `false`). */
  flipY?: boolean
  /**
   * Automatically nest closed inner hole contours across separate input `paths` when `depth > 0`
   * (e.g. PDF drawings where outer borders and inner holes are separate path elements, default `true`).
   */
  mergePaths?: boolean
}

function pointInPoly2D(pt: StepVec2, ring: readonly StepVec2[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!
    const b = ring[j]!
    if (a[1] > pt[1] !== b[1] > pt[1] && pt[0] < ((b[0] - a[0]) * (pt[1] - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside
    }
  }
  return inside
}

/**
 * Convert 2D vector paths (from `PdfImporter`, `RenderPath`, or `parseSvgPath`) into a 3D STEP document —
 * either extruded into watertight `MANIFOLD_SOLID_BREP` 3D solids (with automatic outer/hole nesting when `depth > 0`)
 * or placed as 3D `GEOMETRIC_CURVE_SET` wireframe geometry.
 */
export function stepFromPaths(paths: readonly StepPath2DInput[], options: StepFromPathsOptions = {}): StepDocument {
  const segs = Math.max(2, Math.round(options.curveSegments ?? 12))
  const flipY = options.flipY ?? false
  const mergePaths = options.mergePaths ?? true
  const frame = buildFrame(options)
  const shapes: StepShapeDef[] = []

  interface ExtractedClosedContour {
    ring: StepVec2[]
    area: number
    name?: string
    color?: StepColor
    pathIdx: number
  }
  const pooledClosed: ExtractedClosedContour[] = []

  const emitNestedSolids = (contours: readonly ExtractedClosedContour[]): void => {
    if (contours.length === 0 || !(options.depth !== undefined && options.depth > 0)) return
    const parents = contours.map((c, idx) => {
      let bestParent = -1
      let bestArea = Infinity
      for (let j = 0; j < contours.length; j++) {
        if (j === idx) continue
        const cand = contours[j]!
        if (cand.area > c.area && pointInPoly2D(c.ring[0]!, cand.ring)) {
          if (cand.area < bestArea) {
            bestArea = cand.area
            bestParent = j
          }
        }
      }
      return bestParent
    })
    const depths = contours.map((_, idx) => {
      let d = 0
      let p = parents[idx]!
      while (p >= 0 && d < contours.length) {
        d++
        p = parents[p]!
      }
      return d
    })
    for (let i = 0; i < contours.length; i++) {
      if (depths[i]! % 2 !== 0) continue
      const outer = contours[i]!
      const holes = contours
        .filter((_, j) => parents[j] === i && depths[j] === depths[i]! + 1)
        .map(h => h.ring)
      shapes.push({
        type: 'extrude',
        name: outer.name ?? 'PathSolid_' + (outer.pathIdx + 1),
        outerLoop: outer.ring,
        holes,
        depth: options.depth,
        origin: frame.origin,
        axis: frame.z,
        refDirection: frame.x,
        ...(outer.color ? { color: outer.color } : {}),
      })
    }
  }

  for (const [pathIdx, path] of paths.entries()) {
    const subpaths: { pts: StepVec2[]; closed: boolean }[] = []
    let cur: StepVec2[] = []
    let ci = 0
    const ySign = flipY ? -1 : 1

    const flushSub = (closed: boolean): void => {
      if (cur.length >= 2) subpaths.push({ pts: cur, closed })
      cur = []
    }

    for (let i = 0; i < path.commands.length; i++) {
      const cmd = path.commands[i]!
      if (cmd === 0) {
        flushSub(false)
        cur = [[Number(path.coords[ci] ?? 0), ySign * Number(path.coords[ci + 1] ?? 0)]]
        ci += 2
      } else if (cmd === 1) {
        cur.push([Number(path.coords[ci] ?? 0), ySign * Number(path.coords[ci + 1] ?? 0)])
        ci += 2
      } else if (cmd === 2) {
        const p0 = cur[cur.length - 1] ?? [0, 0]
        const x1 = Number(path.coords[ci] ?? 0), y1 = ySign * Number(path.coords[ci + 1] ?? 0)
        const x2 = Number(path.coords[ci + 2] ?? 0), y2 = ySign * Number(path.coords[ci + 3] ?? 0)
        const x3 = Number(path.coords[ci + 4] ?? 0), y3 = ySign * Number(path.coords[ci + 5] ?? 0)
        ci += 6
        for (let s = 1; s <= segs; s++) {
          const t = s / segs
          const mt = 1 - t
          const x = mt * mt * mt * p0[0] + 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t * x3
          const y = mt * mt * mt * p0[1] + 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t * y3
          cur.push([x, y])
        }
      } else if (cmd === 3) {
        flushSub(true)
      }
    }
    flushSub(false)

    if (options.depth !== undefined && options.depth > 0) {
      const localClosed: ExtractedClosedContour[] = []
      const openCurves: StepCurveDef[] = []
      for (const sp of subpaths) {
        const first = sp.pts[0]!
        const last = sp.pts[sp.pts.length - 1]!
        const implicitlyClosed = Math.hypot(first[0] - last[0], first[1] - last[1]) <= 1e-6
        if (sp.closed || implicitlyClosed) {
          try {
            const ring = dedupeRing2D(sp.pts)
            const area = Math.abs(signedArea2D(ring))
            if (area > 1e-8) {
              const entry: ExtractedClosedContour = {
                ring,
                area,
                pathIdx,
                ...(path.name !== undefined ? { name: path.name } : {}),
                ...(path.color !== undefined ? { color: path.color } : {}),
              }
              if (mergePaths) pooledClosed.push(entry)
              else localClosed.push(entry)
            }
          } catch {
            // Skip degenerate sub-3-point ring.
          }
        } else {
          openCurves.push({ type: 'polyline', points: sp.pts.map(p => toWorld(frame, p[0], p[1], 0)) })
        }
      }

      if (!mergePaths && localClosed.length > 0) emitNestedSolids(localClosed)

      if (openCurves.length > 0) {
        shapes.push({
          type: 'wireframe',
          name: path.name ?? 'PathWire_' + (pathIdx + 1),
          curves: openCurves,
          ...(path.color ? { color: path.color } : {}),
        })
      }
    } else {
      const curves: StepCurveDef[] = subpaths.map(sp => {
        const pts3 = sp.pts.map(p => toWorld(frame, p[0], p[1], 0))
        if (sp.closed && pts3.length >= 2) {
          const f0 = pts3[0]!
          const fn = pts3[pts3.length - 1]!
          if (Math.hypot(f0[0] - fn[0], f0[1] - fn[1], f0[2] - fn[2]) > 1e-9) pts3.push(f0)
        }
        return { type: 'polyline', points: pts3 }
      })
      if (curves.length > 0) {
        shapes.push({
          type: 'wireframe',
          name: path.name ?? 'PathWire_' + (pathIdx + 1),
          curves,
          ...(path.color ? { color: path.color } : {}),
        })
      }
    }
  }

  if (mergePaths && pooledClosed.length > 0) emitNestedSolids(pooledClosed)

  const createOpts: StepCreateOptions = {
    shapes,
    ...(options.name !== undefined ? { name: options.name } : {}),
    ...(options.schema !== undefined ? { schema: options.schema } : {}),
    ...(options.format !== undefined ? { format: options.format } : {}),
    ...(options.units !== undefined ? { units: options.units } : {}),
  }
  return createStep(createOpts)
}
