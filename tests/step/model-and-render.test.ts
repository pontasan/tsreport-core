import { describe, expect, it } from 'vitest'
import { decodeU3dScene } from '../../src/pdf/pdf-3d.js'
import { PdfImporter } from '../../src/pdf/pdf-page-importer.js'
import { PdfBackend } from '../../src/renderer/pdf-backend.js'
import { render } from '../../src/renderer/renderer.js'
import { SvgBackend } from '../../src/renderer/svg-backend.js'
import { parseSvg } from '../../src/svg/svg-parser.js'
import { parseSvgPath } from '../../src/svg/svg-path-parser.js'
import { createStep, stepFromPaths, type StepShapeDef } from '../../src/step/builder.js'
import { readStep, writeStep } from '../../src/step/codec.js'
import { evaluateStepCurve, extractStepModel, type StepMesh } from '../../src/step/geometry.js'
import { encodeStepToU3d, stepFromPdf3DScene } from '../../src/step/pdf3d.js'
import { projectStepModel, renderStepToNodes, renderStepToPage } from '../../src/step/render.js'
import { buildLitPrcFixture } from '../helpers/prc-fixture.js'

function meshSignedVolume(mesh: StepMesh): { volume: number; area: number } {
  const pos = mesh.positions
  const idx = mesh.indices
  let vol6 = 0
  let area2 = 0
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i]! * 3
    const b = idx[i + 1]! * 3
    const c = idx[i + 2]! * 3
    const ax = pos[a]!, ay = pos[a + 1]!, az = pos[a + 2]!
    const bx = pos[b]!, by = pos[b + 1]!, bz = pos[b + 2]!
    const cx = pos[c]!, cy = pos[c + 1]!, cz = pos[c + 2]!
    vol6 += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)
    const ux = bx - ax, uy = by - ay, uz = bz - az
    const vx = cx - ax, vy = cy - ay, vz = cz - az
    area2 += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
  }
  return { volume: vol6 / 6, area: area2 / 2 }
}

describe('3D STEP solid modeling, B-Rep/NURBS triangulation and 2D/PDF/SVG bridges', () => {
  it.each([
    {
      label: 'box',
      shape: { type: 'box', width: 40, depth: 30, height: 20, origin: [10, -20, 5] } as StepShapeDef,
      expectedVolume: 40 * 30 * 20,
      expectedMin: [10, -20, 5],
      expectedMax: [50, 10, 25],
    },
    {
      label: 'cylinder',
      shape: { type: 'cylinder', radius: 15, height: 50, origin: [0, 0, -10] } as StepShapeDef,
      expectedVolume: Math.PI * 15 * 15 * 50,
      expectedMin: [-15, -15, -10],
      expectedMax: [15, 15, 40],
    },
    {
      label: 'frustum-cone',
      shape: { type: 'cone', radius1: 20, radius2: 10, height: 30 } as StepShapeDef,
      expectedVolume: ((Math.PI * 30) / 3) * (400 + 200 + 100),
      expectedMin: [-20, -20, 0],
      expectedMax: [20, 20, 30],
    },
    {
      label: 'pointed-cone',
      shape: { type: 'cone', radius1: 18, radius2: 0, height: 40 } as StepShapeDef,
      expectedVolume: ((Math.PI * 40) / 3) * (18 * 18),
      expectedMin: [-18, -18, 0],
      expectedMax: [18, 18, 40],
    },
    {
      label: 'sphere',
      shape: { type: 'sphere', radius: 25, center: [10, -5, 15] } as StepShapeDef,
      expectedVolume: (4 / 3) * Math.PI * 25 ** 3,
      expectedMin: [-15, -30, -10],
      expectedMax: [35, 20, 40],
    },
    {
      label: 'torus',
      shape: { type: 'torus', majorRadius: 30, minorRadius: 8 } as StepShapeDef,
      expectedVolume: 2 * Math.PI * Math.PI * 30 * 64,
      expectedMin: [-38, -38, -8],
      expectedMax: [38, 38, 8],
    },
    {
      label: 'extrude-with-holes',
      shape: {
        type: 'extrude',
        outerLoop: [
          [0, 0],
          [100, 0],
          [100, 60],
          [0, 60],
        ],
        holes: [
          [
            [15, 15],
            [35, 15],
            [35, 45],
            [15, 45],
          ],
          [
            [65, 20],
            [85, 20],
            [85, 40],
            [65, 40],
          ],
        ],
        depth: 8,
      } as StepShapeDef,
      expectedVolume: (100 * 60 - 20 * 30 - 20 * 20) * 8,
      expectedMin: [0, 0, 0],
      expectedMax: [100, 60, 8],
    },
  ])('builds watertight outward-oriented B-Rep for $label with accurate volume and bounds', ({ shape, expectedVolume, expectedMin, expectedMax }) => {
    const doc = createStep({ shapes: [shape] })
    const model = extractStepModel(readStep(writeStep(doc)), { angularSegments: 64 })
    expect(model.meshes).toHaveLength(1)
    const mesh = model.meshes[0]!
    expect(mesh.positions.length).toBe(mesh.normals.length)
    expect(mesh.indices.length).toBeGreaterThanOrEqual(36)

    for (let k = 0; k < 3; k++) {
      expect(model.bounds.min[k]).toBeCloseTo(expectedMin[k]!, 1)
      expect(model.bounds.max[k]).toBeCloseTo(expectedMax[k]!, 1)
    }

    const { volume, area } = meshSignedVolume(mesh)
    expect(volume).toBeGreaterThan(0)
    expect(area).toBeGreaterThan(0)
    expect(Math.abs(volume - expectedVolume) / expectedVolume).toBeLessThan(0.015)
  })

  it('supports hierarchical assemblies, colors, NURBS surfaces, wireframes, AP203/AP214/AP242 and unit scaling', () => {
    for (const schema of ['AP203', 'AP214', 'AP242'] as const) {
      const doc = createStep({
        name: 'サンプル組立_' + schema,
        schema,
        units: 'in',
        parts: [
          {
            name: 'TopAssembly',
            instances: [
              { name: 'Base_1', part: 'BasePlate', origin: [0, 0, 0] },
              { name: 'Pin_1', part: 'Pin', origin: [2, 1, 0.5] },
              { name: 'Pin_2', part: 'Pin', origin: [-2, -1, 0.5] },
            ],
          },
          {
            name: 'BasePlate',
            shapes: [
              { type: 'box', width: 4, depth: 2, height: 0.5, origin: [-2, -1, 0], color: [0.2, 0.4, 0.8] },
              {
                type: 'nurbs-surface',
                uDegree: 2,
                vDegree: 2,
                controlPoints: [
                  [[-1, -1, 1], [-1, 0, 1.2], [-1, 1, 1]],
                  [[0, -1, 1.2], [0, 0, 1.6], [0, 1, 1.2]],
                  [[1, -1, 1], [1, 0, 1.2], [1, 1, 1]],
                ],
                weights: [
                  [1, 1.1, 1],
                  [1.1, 1.5, 1.1],
                  [1, 1.1, 1],
                ],
              },
              {
                type: 'wireframe',
                curves: [
                  { type: 'line', start: [0, 0, 0], end: [1, 1, 2] },
                  { type: 'circle', center: [0, 0, 1], radius: 0.5 },
                  { type: 'arc', center: [0, 0, 1], radius: 0.5, startAngle: 0, endAngle: 90 },
                  { type: 'polyline', points: [[0, 0, 0], [0.5, 0, 1], [1, 0, 0]] },
                  {
                    type: 'bspline',
                    degree: 2,
                    controlPoints: [[0, 0, 0], [0.5, 0.5, 1], [1, 0, 0]],
                    weights: [1, 1.4, 1],
                  },
                ],
              },
            ],
          },
          {
            name: 'Pin',
            shapes: [
              {
                type: 'mesh',
                vertices: [[0, 0, 0], [0.5, 0, 0], [0.25, 0.5, 0], [0.25, 0.2, 1]],
                triangles: [[0, 2, 1], [0, 1, 3], [1, 2, 3], [2, 0, 3]],
                color: [0.9, 0.3, 0.1],
              },
            ],
          },
        ],
      })

      const round = readStep(writeStep(doc, { format: schema === 'AP242' ? 'stpz' : 'p21' }))
      const model = extractStepModel(round)
      // BasePlate (box + nurbs = 2 meshes) + Pin_1 (1 mesh) + Pin_2 (1 mesh) = 4 meshes, 5 curves
      expect(model.meshes).toHaveLength(4)
      expect(model.curves).toHaveLength(5)
      expect(model.roots).toHaveLength(1)
      expect(model.roots[0]!.children).toHaveLength(3)
      // Inch -> mm scaling: x spans from -2 in (-50.8 mm) to 2.5 in (+63.5 mm).
      expect(model.bounds.min[0]).toBeCloseTo(-2 * 25.4, 2)
      expect(model.bounds.max[0]).toBeCloseTo(2.5 * 25.4, 2)
      if (schema !== 'AP203') {
        expect(model.meshes[0]!.color).toEqual([0.2, 0.4, 0.8])
      }
    }

    // Direct 3D curve evaluation helper
    const curveDoc = createStep({
      shapes: [{ type: 'wireframe', curves: [{ type: 'circle', center: [10, 0, 0], radius: 5 }] }],
    })
    const circleEnt = roundFindCircleId(curveDoc)
    const sampled = evaluateStepCurve(curveDoc, circleEnt, { angularSegments: 16 })
    expect(sampled.length).toBe(17)
    expect(sampled[0]![0]).toBeCloseTo(15, 5)
  })

  it('exports 3D STEP views to PDF and SVG and converts 2D SVG/PDF paths with holes into 3D STEP solids', () => {
    // 1. 2D path with a hole (mounting plate 80x50 with an inner circular Bezier hole) -> 3D STEP solid!
    const svgPath = parseSvgPath(
      'M 0 0 L 80 0 L 80 50 L 0 50 Z M 30 25 C 30 19.48 34.48 15 40 15 C 45.52 15 50 19.48 50 25 C 50 30.52 45.52 35 40 35 C 34.48 35 30 30.52 30 25 Z',
    )
    const stepFrom2D = stepFromPaths([{ commands: svgPath.commands, coords: svgPath.coords, color: [0.35, 0.55, 0.8] }], {
      name: 'BracketFrom2D',
      depth: 10,
    })
    const extrudedModel = extractStepModel(readStep(writeStep(stepFrom2D)))
    expect(extrudedModel.meshes).toHaveLength(1)
    const { volume } = meshSignedVolume(extrudedModel.meshes[0]!)
    const expectedPlateVol = (80 * 50 - Math.PI * 10 * 10) * 10
    expect(Math.abs(volume - expectedPlateVol) / expectedPlateVol).toBeLessThan(0.01)

    // 2. Render 3D STEP model to PDF (shaded-edges) and SVG (silhouette & wireframe), then re-import PDF vector paths!
    for (const style of ['shaded-edges', 'shaded', 'wireframe', 'silhouette'] as const) {
      const proj = projectStepModel(extrudedModel, { view: 'isometric', width: 320, height: 240 })
      expect(proj.triangles.length).toBeGreaterThan(0)
      expect(proj.polylines.length).toBeGreaterThan(0)

      const nodes = renderStepToNodes(extrudedModel, { style, view: 'front', width: 320, height: 240, background: '#ffffff' })
      expect(nodes.length).toBeGreaterThan(1)

      const page = renderStepToPage(stepFrom2D, { style, view: 'isometric', width: 320, height: 240 })
      const pdfBackend = new PdfBackend({ fonts: {} })
      render({ pages: [page] }, pdfBackend)
      const pdfBytes = pdfBackend.toUint8Array()
      const importer = PdfImporter.open(pdfBytes)
      expect(importer.pageCount).toBe(1)

      // Import vector paths back out of the generated PDF and lift into a 3D wireframe STEP document.
      if (style === 'wireframe') {
        const importedPage = importer.importPage(0)
        const pdfPaths = importedPage.elements
          .filter((el): el is Extract<typeof el, { type: 'path' }> => el.type === 'path')
          .map(el => parseSvgPath(el.d))
        expect(pdfPaths.length).toBeGreaterThan(0)
        const wireStep = stepFromPaths(pdfPaths)
        const wireModel = extractStepModel(readStep(writeStep(wireStep)))
        expect(wireModel.curves.length).toBeGreaterThan(0)
      }

      const svgBackend = new SvgBackend()
      render({ pages: [page] }, svgBackend)
      const svgText = svgBackend.getPages()[0]!
      const parsedSvg = parseSvg(svgText)
      expect(parsedSvg.children.length).toBeGreaterThan(0)
    }
  })

  it('round-trips 3D STEP <-> interactive 3D PDF (ECMA-363 U3D annotation with auto-rendered vector poster)', () => {
    const sourceStep = createStep({
      name: 'Sample3DPdf',
      schema: 'AP242',
      units: 'mm',
      shapes: [
        { type: 'box', name: 'BaseBlock', width: 60, depth: 40, height: 25, origin: [-30, -20, 0], color: [0.2, 0.5, 0.85] },
        { type: 'cylinder', name: 'CylinderBoss', radius: 14, height: 12, origin: [0, 0, 25], color: [0.9, 0.35, 0.15] },
        {
          type: 'wireframe',
          name: 'AxisGuide',
          color: [0.1, 0.7, 0.3],
          curves: [
            { type: 'line', start: [0, 0, -10], end: [0, 0, 50] },
            { type: 'circle', center: [0, 0, 37], radius: 14 },
          ],
        },
      ],
    })

    const u3dBytes = encodeStepToU3d(sourceStep)
    const decodedScene = decodeU3dScene(u3dBytes)
    expect(decodedScene.format).toBe('U3D')
    expect(decodedScene.header.unitsInMeters).toBeCloseTo(0.001, 9)
    expect(decodedScene.primitives.filter(p => p.kind === 'triangles')).toHaveLength(2)
    expect(decodedScene.primitives.filter(p => p.kind === 'lines')).toHaveLength(1)

    // Embed into a real interactive 3D PDF with auto-generated 3D scene appearance poster
    const pdfBackend = new PdfBackend({
      fonts: {},
      annotations: [
        {
          subtype: '3D',
          pageIndex: 0,
          x: 36,
          y: 36,
          width: 420,
          height: 300,
          format: 'U3D',
          data: u3dBytes,
          viewName: 'DefaultView',
          activateOnPageOpen: true,
          poster: 'scene',
        },
      ],
    })
    render({ pages: [{ width: 500, height: 380, children: [] }] }, pdfBackend)
    const pdfBytes = pdfBackend.toUint8Array()

    // Re-open the 3D PDF and convert its embedded 3D scene back into a 3D STEP document
    const importer = PdfImporter.open(pdfBytes)
    const annotations = importer.importAnnotations(0)
    expect(annotations).toHaveLength(1)
    expect(annotations[0]!.subtype).toBe('3D')
    expect(annotations[0]!.threeDimensional?.format).toBe('U3D')
    expect(annotations[0]!.threeDimensional?.viewName).toBe('DefaultView')
    expect(annotations[0]!.threeDimensional?.activateOnPageOpen).toBe(true)

    for (const schema of ['AP242', 'AP214'] as const) {
      const recoveredStep = stepFromPdf3DScene(annotations[0]!.threeDimensional!.scene, {
        name: 'RecoveredFrom3DPdf',
        schema,
      })
      const recoveredModel = extractStepModel(readStep(writeStep(recoveredStep)))
      expect(recoveredModel.meshes).toHaveLength(2)
      expect(recoveredModel.curves.length).toBeGreaterThan(1)
      expect(recoveredModel.bounds.min[0]).toBeCloseTo(-30, 2)
      expect(recoveredModel.bounds.max[0]).toBeCloseTo(30, 2)
      expect(recoveredModel.bounds.min[1]).toBeCloseTo(-20, 2)
      expect(recoveredModel.bounds.max[1]).toBeCloseTo(20, 2)
      expect(recoveredModel.bounds.min[2]).toBeCloseTo(-10, 2)
      expect(recoveredModel.bounds.max[2]).toBeCloseTo(50, 2)
      expect(recoveredModel.meshes[0]!.color?.[0]).toBeCloseTo(0.2, 2)
      expect(recoveredModel.meshes[1]!.color?.[0]).toBeCloseTo(0.9, 2)
    }

    // Also verify ISO 14739-1 PRC 3D PDF -> 3D STEP conversion
    const prcPdfBackend = new PdfBackend({
      fonts: {},
      annotations: [
        {
          subtype: '3D',
          pageIndex: 0,
          x: 20,
          y: 20,
          width: 240,
          height: 180,
          format: 'PRC',
          data: buildLitPrcFixture(),
          poster: 'scene',
        },
      ],
    })
    render({ pages: [{ width: 300, height: 220, children: [] }] }, prcPdfBackend)
    const prcImported = PdfImporter.open(prcPdfBackend.toUint8Array()).importAnnotations(0)
    expect(prcImported[0]!.threeDimensional?.format).toBe('PRC')
    const prcStep = stepFromPdf3DScene(prcImported[0]!.threeDimensional!.scene, { name: 'RecoveredFromPrc' })
    const prcModel = extractStepModel(readStep(writeStep(prcStep)))
    expect(prcModel.meshes.length).toBeGreaterThanOrEqual(1)
  })

  it('evaluates external-mapping rational NURBS, PCURVE, swept/offset surfaces, MAPPED_ITEM and COMPLEX_TRIANGULATED_SURFACE_SET', () => {
    const complexStepText = `ISO-10303-21;
HEADER;
FILE_DESCRIPTION(('Commercial CAD external-mapping & AP242 tessellation test'),'2;1');
FILE_NAME('complex_cad.stp','2026-01-01T00:00:00',(''),(''),'tsreport-core','','');
FILE_SCHEMA(('AP242_MANAGED_MODEL_BASED_3D_ENGINEERING_MIM_LF { 1 0 10303 442 1 1 4 }'));
ENDSEC;
DATA;
#1=APPLICATION_CONTEXT('automotive design');
#2=APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2014,#1);
#3=PRODUCT_CONTEXT('',#1,'mechanical');
#4=PRODUCT('Part1','Part1','',(#3));
#5=PRODUCT_DEFINITION_FORMATION('','',#4);
#6=PRODUCT_DEFINITION_CONTEXT('part definition',#1,'design');
#7=PRODUCT_DEFINITION('design','',#5,#6);
#8=PRODUCT_DEFINITION_SHAPE('','',#7);
#9=(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.));
#10=(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.));
#11=(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT());
#12=(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNIT_ASSIGNED_CONTEXT((#9,#10,#11))REPRESENTATION_CONTEXT('3D','3D'));
#13=CARTESIAN_POINT('',(0.,0.,0.));
#14=DIRECTION('',(0.,0.,1.));
#15=DIRECTION('',(1.,0.,0.));
#16=AXIS2_PLACEMENT_3D('',#13,#14,#15);
/* External-mapping rational NURBS patch without leading name on B_SPLINE_SURFACE */
#20=CARTESIAN_POINT('',(0.,0.,0.));
#21=CARTESIAN_POINT('',(0.,10.,2.));
#22=CARTESIAN_POINT('',(10.,0.,2.));
#23=CARTESIAN_POINT('',(10.,10.,5.));
#24=(BOUNDED_SURFACE()B_SPLINE_SURFACE(1,1,((#20,#21),(#22,#23)),.UNSPECIFIED.,.F.,.F.,.F.)B_SPLINE_SURFACE_WITH_KNOTS((2,2),(2,2),(0.,1.),(0.,1.),.UNSPECIFIED.)GEOMETRIC_REPRESENTATION_ITEM()RATIONAL_B_SPLINE_SURFACE(((1.,1.2),(1.2,1.5)))REPRESENTATION_ITEM('Patch')SURFACE());
#25=VERTEX_POINT('',#20);
#26=VERTEX_POINT('',#21);
#27=VERTEX_POINT('',#22);
#28=VERTEX_POINT('',#23);
#29=POLYLINE('',(#20,#22));
#30=POLYLINE('',(#22,#23));
#31=POLYLINE('',(#23,#21));
#32=POLYLINE('',(#21,#20));
#33=EDGE_CURVE('',#25,#27,#29,.T.);
#34=EDGE_CURVE('',#27,#28,#30,.T.);
#35=EDGE_CURVE('',#28,#26,#31,.T.);
#36=EDGE_CURVE('',#26,#25,#32,.T.);
#37=ORIENTED_EDGE('',*,*,#33,.T.);
#38=ORIENTED_EDGE('',*,*,#34,.T.);
#39=ORIENTED_EDGE('',*,*,#35,.T.);
#40=ORIENTED_EDGE('',*,*,#36,.T.);
#41=EDGE_LOOP('',(#37,#38,#39,#40));
#42=FACE_OUTER_BOUND('',#41,.T.);
#43=ADVANCED_FACE('',(#42),#24,.T.);
/* Surface of linear extrusion + offset surface */
#50=VECTOR('',#14,15.);
#51=SURFACE_OF_LINEAR_EXTRUSION('',#29,#50);
#52=OFFSET_SURFACE('',#51,2.,.F.);
#53=CARTESIAN_POINT('',(0.,-2.,0.));
#54=CARTESIAN_POINT('',(10.,-2.,2.));
#55=CARTESIAN_POINT('',(10.,-2.,17.));
#56=CARTESIAN_POINT('',(0.,-2.,15.));
#57=VERTEX_POINT('',#53);
#58=VERTEX_POINT('',#54);
#59=VERTEX_POINT('',#55);
#60=VERTEX_POINT('',#56);
#61=POLYLINE('',(#53,#54));
#62=POLYLINE('',(#54,#55));
#63=POLYLINE('',(#55,#56));
#64=POLYLINE('',(#56,#53));
#65=EDGE_CURVE('',#57,#58,#61,.T.);
#66=EDGE_CURVE('',#58,#59,#62,.T.);
#67=EDGE_CURVE('',#59,#60,#63,.T.);
#68=EDGE_CURVE('',#60,#57,#64,.T.);
#69=ORIENTED_EDGE('',*,*,#65,.T.);
#70=ORIENTED_EDGE('',*,*,#66,.T.);
#71=ORIENTED_EDGE('',*,*,#67,.T.);
#72=ORIENTED_EDGE('',*,*,#68,.T.);
#73=EDGE_LOOP('',(#69,#70,#71,#72));
#74=FACE_OUTER_BOUND('',#73,.T.);
#75=ADVANCED_FACE('',(#74),#52,.T.);
#76=OPEN_SHELL('',(#43,#75));
#77=SHELL_BASED_SURFACE_MODEL('SweptAndNurbs',(#76));
/* AP242 COMPLEX_TRIANGULATED_SURFACE_SET with strip + fan and MAPPED_ITEM instance */
#80=COORDINATES_LIST('',5,((20.,0.,0.),(30.,0.,0.),(20.,10.,0.),(30.,10.,0.),(25.,18.,4.)));
#81=COMPLEX_TRIANGULATED_SURFACE_SET('StripFanMesh',#80,3,((0.,0.,1.),(0.,0.,1.),(0.,0.,1.)),(1,2,3,4,5),((1,2,3,4)),((3,4,5)));
#82=DRAUGHTING_PRE_DEFINED_COLOUR('red');
#83=FILL_AREA_STYLE_COLOUR('',#82);
#84=FILL_AREA_STYLE('',(#83));
#85=SURFACE_STYLE_FILL_AREA(#84);
#86=SURFACE_SIDE_STYLE('',(#85));
#87=SURFACE_STYLE_USAGE(.BOTH.,#86);
#88=PRESENTATION_STYLE_ASSIGNMENT((#87));
#89=STYLED_ITEM('',(#88),#81);
#90=MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',(#89),#12);
#91=TESSELLATED_SHAPE_REPRESENTATION('ChildTess',(#16,#81),#12);
#92=REPRESENTATION_MAP(#16,#91);
#93=CARTESIAN_POINT('',(50.,0.,0.));
#94=AXIS2_PLACEMENT_3D('',#93,#14,#15);
#95=MAPPED_ITEM('MappedCopy',#92,#94);
#96=SHAPE_REPRESENTATION('RootRep',(#16,#77,#95),#12);
#97=SHAPE_DEFINITION_REPRESENTATION(#8,#96);
ENDSEC;
END-ISO-10303-21;
`
    const parsed = readStep(complexStepText)
    const model = extractStepModel(parsed)
    expect(model.meshes).toHaveLength(2)
    // Mapped instance shifts x=[20..30] by +50 -> max x = 80
    expect(model.bounds.min[0]).toBeCloseTo(0, 3)
    expect(model.bounds.max[0]).toBeCloseTo(80, 3)
    expect(model.bounds.min[1]).toBeCloseTo(-2, 3)
    expect(model.bounds.max[1]).toBeCloseTo(18, 3)
    expect(model.bounds.max[2]).toBeCloseTo(17, 3)
    const mappedMesh = model.meshes.find(m => m.bounds.max[0] > 70)!
    expect(mappedMesh.color).toEqual([1, 0, 0])
    // Strip (4 verts -> 2 tris) + Fan (3 verts -> 1 tri) = 3 triangles = 9 indices
    expect(mappedMesh.indices.length).toBe(9)
  })

  it('handles per-face OVER_RIDING_STYLED_ITEM in U3D, TRIANGULATED_FACE pnindex, TESSELLATED_WIRE, polar revolution dome, multi-path nesting and hidden-line removal', () => {
    // 1. Analytical hidden-line removal on an isometric box: 12 total edges -> 9 visible edges (3 back edges occluded!)
    const boxDoc = createStep({
      shapes: [{ type: 'box', width: 30, depth: 30, height: 30, color: [0.2, 0.4, 0.8] }],
    })
    const boxModel = extractStepModel(boxDoc)
    const wireProj = projectStepModel(boxModel, { view: 'isometric', hideOccludedEdges: false })
    const hlrProj = projectStepModel(boxModel, { view: 'isometric', hideOccludedEdges: true })
    expect(wireProj.polylines).toHaveLength(12)
    expect(hlrProj.polylines).toHaveLength(9)
    const hlrPage = renderStepToPage(boxModel, { view: 'isometric', style: 'hidden-line', width: 300, height: 240 })
    expect(hlrPage.children.length).toBeGreaterThan(0)

    // 2. Per-face simple OVER_RIDING_STYLED_ITEM on the last face of the box + U3D round-trip preserving both face colors
    const faceEntities = boxDoc.dataSections[0]!.entities.filter(e => e.records.some(r => r.typeName === 'ADVANCED_FACE'))
    expect(faceEntities).toHaveLength(6)
    const targetFaceId = faceEntities[5]!.id
    const baseStyled = boxDoc.dataSections[0]!.entities.find(e => e.records.some(r => r.typeName === 'STYLED_ITEM'))!
    const mechPres = boxDoc.dataSections[0]!.entities.find(e =>
      e.records.some(r => r.typeName === 'MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION'),
    )!
    // Append green OVER_RIDING_STYLED_ITEM('', (#psa), #targetFace, #baseStyled)
    const maxId = Math.max(...boxDoc.dataSections[0]!.entities.map(e => e.id))
    boxDoc.dataSections[0]!.entities.push(
      { id: maxId + 1, records: [{ typeName: 'COLOUR_RGB', parameters: [{ kind: 'string', value: '' }, { kind: 'real', value: 0.1 }, { kind: 'real', value: 0.85 }, { kind: 'real', value: 0.2 }] }] },
      { id: maxId + 2, records: [{ typeName: 'FILL_AREA_STYLE_COLOUR', parameters: [{ kind: 'string', value: '' }, { kind: 'ref', id: maxId + 1 }] }] },
      { id: maxId + 3, records: [{ typeName: 'FILL_AREA_STYLE', parameters: [{ kind: 'string', value: '' }, { kind: 'list', items: [{ kind: 'ref', id: maxId + 2 }] }] }] },
      { id: maxId + 4, records: [{ typeName: 'SURFACE_STYLE_FILL_AREA', parameters: [{ kind: 'ref', id: maxId + 3 }] }] },
      { id: maxId + 5, records: [{ typeName: 'SURFACE_SIDE_STYLE', parameters: [{ kind: 'string', value: '' }, { kind: 'list', items: [{ kind: 'ref', id: maxId + 4 }] }] }] },
      { id: maxId + 6, records: [{ typeName: 'SURFACE_STYLE_USAGE', parameters: [{ kind: 'enum', value: 'BOTH' }, { kind: 'ref', id: maxId + 5 }] }] },
      { id: maxId + 7, records: [{ typeName: 'PRESENTATION_STYLE_ASSIGNMENT', parameters: [{ kind: 'list', items: [{ kind: 'ref', id: maxId + 6 }] }] }] },
      {
        id: maxId + 8,
        records: [
          {
            typeName: 'OVER_RIDING_STYLED_ITEM',
            parameters: [
              { kind: 'string', value: '' },
              { kind: 'list', items: [{ kind: 'ref', id: maxId + 7 }] },
              { kind: 'ref', id: targetFaceId },
              { kind: 'ref', id: baseStyled.id },
            ],
          },
        ],
      },
    )
    if (mechPres.records[0]!.parameters[1]?.kind === 'list') {
      mechPres.records[0]!.parameters[1].items.push({ kind: 'ref', id: maxId + 8 })
    }
    const overriddenModel = extractStepModel(readStep(writeStep(boxDoc)))
    expect(overriddenModel.meshes[0]!.faces[5]!.color?.[1]).toBeCloseTo(0.85, 2)
    const u3dFromOverridden = decodeU3dScene(encodeStepToU3d(overriddenModel))
    const recoveredMultiColor = extractStepModel(stepFromPdf3DScene(u3dFromOverridden))
    // 5 blue faces (10 tris) + 1 green face (2 tris) split into 2 colored meshes!
    expect(recoveredMultiColor.meshes).toHaveLength(2)

    // 3. Multi-path PDF-style separate paths (outer diamond + 2 symmetric holes sharing rightmost vertex (50,0))
    const outerDiamond = parseSvgPath('M -50 0 L 0 -50 L 50 0 L 0 50 Z')
    const holeUpper = parseSvgPath('M 10 10 L 25 10 L 25 22 L 10 22 Z')
    const holeLower = parseSvgPath('M 10 -22 L 25 -22 L 25 -10 L 10 -10 Z')
    const nestedStep = stepFromPaths([outerDiamond, holeUpper, holeLower], { depth: 5 })
    const nestedModel = extractStepModel(nestedStep)
    expect(nestedModel.meshes).toHaveLength(1)
    const expectedDiamondVol = (0.5 * 100 * 100 - 15 * 12 - 15 * 12) * 5
    expect(Math.abs(meshSignedVolume(nestedModel.meshes[0]!).volume - expectedDiamondVol) / expectedDiamondVol).toBeLessThan(1e-4)

    // 4. AP242 TRIANGULATED_FACE (pnindex at param 5), TESSELLATED_WIRE + TESSELLATED_EDGE, &SCOPE, and polar SURFACE_OF_REVOLUTION dome
    const ap242Step = `ISO-10303-21;
HEADER;
FILE_DESCRIPTION(('AP242 face & wire & revolution dome'),'2;1');
FILE_NAME('dome.stp','2026-01-01',(''),(''),'','','');
FILE_SCHEMA(('AP242_MANAGED_MODEL_BASED_3D_ENGINEERING_MIM_LF'));
ENDSEC;
DATA;
#1=(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.));
#2=(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.));
#3=(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNIT_ASSIGNED_CONTEXT((#1,#2))REPRESENTATION_CONTEXT('3D','3D'));
#4=CARTESIAN_POINT('',(0.,0.,0.));
#5=DIRECTION('',(0.,0.,1.));
#6=DIRECTION('',(1.,0.,0.));
#7=AXIS2_PLACEMENT_3D('',#4,#5,#6);
/* Polar dome: profile polyline from (0,0,10) on Z-axis down to (10,0,0), revolved 360 deg */
#10=&SCOPE
#11=CARTESIAN_POINT('',(0.,0.,10.));
ENDSCOPE /#11/ CARTESIAN_POINT('',(10.,0.,0.));
#12=POLYLINE('',(#11,#10));
#13=SURFACE_OF_REVOLUTION('',#12,#7);
#14=CIRCLE('',#7,10.);
#15=VERTEX_POINT('',#10);
#16=EDGE_CURVE('',#15,#15,#14,.T.);
#17=ORIENTED_EDGE('',*,*,#16,.T.);
#18=EDGE_LOOP('',(#17));
#19=FACE_OUTER_BOUND('',#18,.T.);
#20=ADVANCED_FACE('',(#19),#13,.T.);
#21=OPEN_SHELL('',(#20));
#22=SHELL_BASED_SURFACE_MODEL('Dome',(#21));
/* TRIANGULATED_FACE with geometric_link=$ at [4] and non-identity pnindex=(3,2,1) at [5] */
#30=COORDINATES_LIST('',3,((0.,0.,0.),(20.,0.,0.),(0.,20.,0.)));
#31=TRIANGULATED_FACE('TFace',#30,3,((0.,0.,1.),(0.,0.,1.),(0.,0.,1.)),$,(3,2,1),((1,2,3)));
#32=TESSELLATED_SOLID('TSolid',(#31),$);
/* TESSELLATED_WIRE -> TESSELLATED_EDGE */
#40=TESSELLATED_EDGE('TEdge',#30,$,(1,2,3));
#41=TESSELLATED_WIRE('TWire',(#40),$);
#50=SHAPE_REPRESENTATION('Root',(#7,#22,#32,#41),#3);
ENDSEC;
END-ISO-10303-21;`
    const ap242Model = extractStepModel(readStep(ap242Step))
    expect(ap242Model.meshes).toHaveLength(2)
    expect(ap242Model.curves).toHaveLength(1)
    expect(ap242Model.curves[0]!.points).toHaveLength(3)
    // Polar revolution dome reaches apex Z = 10
    expect(ap242Model.bounds.max[2]).toBeCloseTo(10, 3)

    // 5. ECMA-363 Clause 10.2 static context boundary [0x3FFF..0x43FF] (e.g. 16,654 vertices) round-trips losslessly through U3D
    const boundaryVertCount = 16654
    const largePositions = new Float32Array(boundaryVertCount * 3)
    const largeNormals = new Float32Array(boundaryVertCount * 3)
    for (let i = 0; i < boundaryVertCount; i++) {
      largePositions[i * 3] = (i % 130) * 0.5
      largePositions[i * 3 + 1] = Math.floor(i / 130) * 0.5
      largePositions[i * 3 + 2] = (i % 7) * 0.1
      largeNormals[i * 3 + 2] = 1
    }
    const largeIndices = Uint32Array.of(0, 1, 130, boundaryVertCount - 3, boundaryVertCount - 2, 130)
    const u3dBoundaryBytes = encodeStepToU3d({
      name: 'BoundaryMesh16654',
      schemas: ['AP242'],
      units: { lengthScaleToMm: 1, lengthUnit: 'mm', angleScaleToRad: 1, angleUnit: 'rad' },
      normalizedToMm: true,
      meshes: [
        {
          name: 'HighVertPart',
          entityId: 1,
          positions: largePositions,
          normals: largeNormals,
          indices: largeIndices,
          faces: [{ faceId: 1, triangleStart: 0, triangleCount: 2 }],
          edges: [],
          bounds: { min: [0, 0, 0], max: [65, 65, 1] },
        },
      ],
      curves: [],
      roots: [],
      bounds: { min: [0, 0, 0], max: [65, 65, 1] },
    })
    const decodedBoundary = decodeU3dScene(u3dBoundaryBytes)
    expect(decodedBoundary.primitives).toHaveLength(1)
  })

  it('rejects circular assemblies, missing parts and invalid geometric dimensions', () => {
    expect(() => createStep({ shapes: [{ type: 'box', width: -5, depth: 10, height: 10 }] })).toThrow()
    expect(() => createStep({ shapes: [{ type: 'torus', majorRadius: 5, minorRadius: 10 }] })).toThrow()
    expect(() =>
      createStep({
        parts: [{ name: 'A', instances: [{ part: 'Missing' }] }],
      }),
    ).toThrow(/Undefined STEP part/)
    expect(() =>
      createStep({
        parts: [
          { name: 'A', instances: [{ part: 'B' }] },
          { name: 'B', instances: [{ part: 'A' }] },
        ],
      }),
    ).toThrow(/Circular STEP assembly/)
  })
})

function roundFindCircleId(doc: ReturnType<typeof createStep>): number {
  for (const ent of doc.dataSections[0]!.entities) {
    if (ent.records.some(r => r.typeName === 'CIRCLE')) return ent.id
  }
  throw new Error('Missing CIRCLE entity')
}
