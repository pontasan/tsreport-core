import { describe, expect, it } from 'vitest'
import {
  createSatPrism, createSabPrism, readSatText, writeSatText, readSab, writeSab, dxfModelGeometry, dxfModelEdges, dxfModelEdgePoint,
  dxfModelCurvePoint, dxfModelSurfacePoint, dxfModelTrimPoint, checkDxfModelGeometry, translateDxfModelBody,
  type DxfModelSurface, type DxfModelTrim, type DxfSatDocument, type DxfSatToken
} from '../../src/index.js'

const outline = [[0, 0], [3, 0], [3, 4], [0, 4]] as const
const range = [null, null] as const
const common = { u: range, v: range, reverseV: false }
function close(actual: number[], expected: number[]) {
  expect(actual).toHaveLength(expected.length)
  for (let i = 0; i < expected.length; i++)expect(actual[i]).toBeCloseTo(expected[i]!, 10)
}

describe('Model curves and surfaces', () => {
  it('preserves the magnitude of a line direction and uses the oriented ellipse axes', () => {
    close(dxfModelCurvePoint({ kind: 'line', origin: [10, 1, 2], direction: [5, -2, 0], range }, 0.5), [12.5, 0, 2])
    close(dxfModelCurvePoint({ kind: 'ellipse', center: [1, 2, 3], major: [4, 0, 0], normal: [0, 0, -1], ratio: 0.5, range }, Math.PI / 2), [1, 0, 3])
  })
  it('uses each analytic surface frame and V direction', () => {
    close(dxfModelSurfacePoint({ ...common, kind: 'plane', normal: [0, 0, 1], origin: [2, 3, 4], x: [0, 1, 0], reverseV: true }, 2, 3), [5, 5, 4])
    close(dxfModelSurfacePoint({ ...common, kind: 'torus', axis: [0, 1, 0], x: [1, 0, 0], center: [0, 0, 0], major: 4, minor: 1 }, Math.PI / 2, Math.PI / 2), [0, 1, -4])
    close(dxfModelSurfacePoint({ ...common, kind: 'sphere', pole: [0, 0, 1], x: [1, 0, 0], center: [1, 2, 3], radius: -3 }, 1, Math.PI / 2), [1, 2, 6])
    close(dxfModelSurfacePoint({
      ...common, kind: 'cone', section: range, axis: [0, 0, 1], center: [1, 1, 1], major: [4, 0, 0], ratio: 0.5,
      sine: 0.6, cosine: 0.8, scale: 4
    }, 5, Math.PI / 2), [1, 4.5, 5])
  })
  it('uses rational, nonuniform, U-fastest control points and rejects invalid domains', () => {
    const surface: DxfModelSurface = {
      ...common, kind: 'spline', subtype: 0, net: {
        degreeU: 1, degreeV: 1,
        knotsU: [0, 0, 0.2, 1, 1], knotsV: [0, 0, 1, 1], points: [[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 1, 0], [1, 1, 4], [2, 1, 0]],
        weights: [1, 1, 1, 1, 3, 1], tolerance: 0
      }
    }
    close(dxfModelSurfacePoint(surface, 0.2, 0.5), [1, 0.75, 3])
    close(dxfModelSurfacePoint(surface, 0.6, 0), [1.5, 0, 0])
    close(dxfModelSurfacePoint(surface, 1, 1), [2, 1, 0])
    expect(() => dxfModelSurfacePoint(surface, 1.1, 0)).toThrow(/domain/)
    const trim: DxfModelTrim = {
      surface: 3, reversed: true, tolerance: 0, offset: [2, -1],
      curve: { type: 'SPLINE', degree: 1, knots: [-4, -4, 0, 0], controlPoints: [[1, 0], [0, 2]] }
    }
    close(dxfModelTrimPoint(trim, 3), [2.75, -0.5])
  })
  it('finds incorrect line origins, surface offsets and explicit parameter limits', () => {
    const geo = dxfModelGeometry(createSatPrism(outline))
    const surface = geo.surfaces.values().next().value!
    const curve = geo.curves.values().next().value!
    if (surface.kind !== 'plane' || curve.kind !== 'line') throw new Error('Expected plane and line')
    curve.range = [0, 0.25]
    curve.origin[2] += 0.01
    surface.origin[2] += 0.125
    const report = checkDxfModelGeometry(geo, 1e-8, 4)
    expect(report.outsideRange).toHaveLength(1)
    expect(report.issues.filter(e => e.kind === 'endpoint')).toHaveLength(2)
    expect(report.issues.filter(e => e.kind === 'boundary')).toHaveLength(20)
    expect(report.maxBoundaryError).toBeCloseTo(0.125, 10)
    expect(() => checkDxfModelGeometry(geo, -1)).toThrow()
    expect(() => checkDxfModelGeometry(geo, 0, 0)).toThrow()
  })
  it('detects an interior error on the trimmed boundary of a spline patch', () => {
    const geo = dxfModelGeometry(createSatPrism(outline))
    const surface = geo.topology.faces[0]!.surface
    geo.surfaces.set(surface, {
      kind: 'spline', subtype: 0, ...common, net: {
        degreeU: 2, degreeV: 1, knotsU: [0, 0, 0, 1, 1, 1], knotsV: [0, 0, 1, 1],
        points: [[0, 0, 0], [1.5, 0, 0.5], [3, 0, 0], [0, 4, 0], [1.5, 4, 0], [3, 4, 0]], tolerance: 0
      }
    })
    const uv = [[0, 0], [1, 0], [1, 1], [0, 1]] as const
    for (const [i, c] of geo.topology.coedges.entries()) {
      c.pcurve = 100 + i
      geo.trims.set(c.pcurve, {
        surface, offset: [0, 0], reversed: false, tolerance: 0,
        curve: { type: 'SPLINE', degree: 1, knots: [0, 0, 1, 1], controlPoints: [uv[i]!, uv[(i + 1) % 4]!] }
      })
      const e = geo.topology.edges.find(e => e.id === c.edge)!
      e.startParameter = 0
      e.endParameter = 1
      const curve = geo.curves.get(e.curve)!
      if (curve.kind !== 'line') throw new Error()
      curve.direction = [curve.direction[0] * 3, curve.direction[1] * 4, 0]
    }
    const report = checkDxfModelGeometry(geo, 1e-8, 4)
    expect(report.issues.map(v => v.kind)).toEqual(['trim', 'trim', 'trim'])
    expect(report.maxEndpointError).toBe(0)
    expect(report.maxBoundaryError).toBeCloseTo(0.25, 12)
    geo.trims.get(100)!.surface++
    expect(() => checkDxfModelGeometry(geo, 1e-8)).toThrow(/trim surface/)
  })
  it('checks missing curves separately from collapsed edges', () => {
    const geo = dxfModelGeometry(createSatPrism(outline))
    const e = geo.topology.edges[0]!
    e.curve = -1
    expect(() => dxfModelEdges(geo)).toThrow(/non-degenerate/)
    e.end = e.start
    const edge = dxfModelEdges(geo).get(e.id)!
    close(dxfModelEdgePoint(edge, 0.3), edge.start)
    expect(() => dxfModelEdgePoint(edge, 1.01)).toThrow()
  })
  it('supports a reversed periodic edge crossing the angular seam', () => {
    const geo = dxfModelGeometry(createSatPrism(outline))
    const e = geo.topology.edges[0]!
    const a = geo.topology.vertices.find(v => v.id === e.start)!, b = geo.topology.vertices.find(v => v.id === e.end)!
    a.position = [1, 0, 0]
    b.position = [0, 1, 0]
    e.reversed = true
    geo.curves.set(e.curve, { kind: 'ellipse', center: [0, 0, 0], normal: [0, 0, 1], major: [1, 0, 0], ratio: 1, range })
    close(dxfModelEdgePoint(dxfModelEdges(geo).get(e.id)!, 2 / 3), [-1, 0, 0])
  })
})
describe('Model body placement', () => {
  it('stores translations without moving local geometry in both encodings', () => {
    for (const model of [createSatPrism(outline, [0, 0, 5]), createSabPrism(outline, [0, 0, 5])]) {
      const before = dxfModelGeometry(model), id = before.topology.bodies[0]!.id
      translateDxfModelBody(model, id, [5, 6, 7])
      translateDxfModelBody(model, id, [0, -3])
      const copy = 'signature' in model ? readSab(writeSab(model)) : readSatText(writeSatText(model))
      const g = dxfModelGeometry(copy)
      expect(g.topology.vertices).toEqual(before.topology.vertices)
      expect(g.topology.transforms).toHaveLength(1)
      const e = dxfModelEdges(g).values().next().value!
      close(dxfModelEdgePoint(e, 0, g.placements.get(id)), [e.start[0] + 5, e.start[1] + 3, e.start[2] + 7])
      const report = checkDxfModelGeometry(g, 1e-8, 4)
      expect(report.issues).toEqual([])
      expect(report.samples).toBe(120)
      expect(() => translateDxfModelBody(model, id, [Number.NaN, 0])).toThrow()
    }
  })
  it('clones a shared placement for one body, retaining rotation and scale', () => {
    const model: DxfSatDocument = readSatText(['400 3 2 0', '3 DXF 3 SAT 0', '1 1e-6 1e-10',
      'body $-1 $-1 $-1 $2 #', 'body $-1 $-1 $-1 $2 #',
      'transform $-1 0 1 0 -1 0 0 0 0 1 4 5 6 2 rotate no_reflect no_shear #'].join('\n'))
    translateDxfModelBody(model, 1, [0, 0, 3])
    const copy = readSatText(writeSatText(model))
    expect(copy.records).toHaveLength(4)
    const g = dxfModelGeometry(copy)
    close(dxfModelCurvePoint({ kind: 'line', origin: [0, 0, 0], direction: [1, 0, 0], range }, 1, g.placements.get(1)), [4, 7, 9])
    expect(g.placements.get(0)![11]).toBe(6)
    expect(() => translateDxfModelBody(model, 3, [1, 1])).toThrow(/body/)
  })
  it('rejects damaged geometry extensions instead of discarding fields', () => {
    const model = createSatPrism(outline)
    const row = model.records.find(r => r.type === 'plane-surface')!
    const extra: DxfSatToken = { kind: 'number', value: 1 }
    row.tokens.push(extra)
    expect(() => dxfModelGeometry(model)).toThrow(/extension/)
  })
})
