import { describe, expect, it } from 'vitest'
import {
  readStep,
  writeStep,
  writeStepText,
} from '../../src/step/codec.js'
import {
  appendStepEntity,
  nextStepId,
  removeStepEntity,
  replaceStepEntity,
  setStepHeader,
  stepEntities,
  stepEntityMap,
  stepHeader,
  stepRecord,
  stepReferences,
  stepUnits,
} from '../../src/step/document.js'
import {
  stepBinary,
  stepBool,
  stepDerived,
  stepEnum,
  stepInt,
  stepList,
  stepNumber,
  stepNumberList,
  stepReal,
  stepRef,
  stepRefId,
  stepRefList,
  stepString,
  stepText,
  stepTyped,
  stepUnset,
  stepBoolean,
} from '../../src/step/values.js'

const MINIMAL_P21 = [
  'ISO-10303-21;',
  'HEADER;',
  "FILE_DESCRIPTION(('test'),'2;1');",
  "FILE_NAME('part.stp','2026-12-20T00:00:00',('Author'),('Org'),'pre','orig','');",
  "FILE_SCHEMA(('AUTOMOTIVE_DESIGN'));",
  'ENDSEC;',
  'DATA;',
  "#1=CARTESIAN_POINT('origin',(0.,-2.5,100.));",
  'ENDSEC;',
  'END-ISO-10303-21;',
  '',
].join('\n')

describe('ISO 10303-21 STEP physical file codec', () => {
  it('distinguishes integer and real tokens, 64-bit+ bigints, enums, booleans, typed values and complex entities', () => {
    const source = `
      /* Leading comment */
      ISO-10303-21;
      HEADER;
      FILE_DESCRIPTION(('Unit & Select Test'), '2;1');
      FILE_NAME('demo.stp', '2026-12-20T12:00:00', ('Author'), ('Organization'), '1.0', 'tsreport-core', 'none');
      FILE_SCHEMA(('MANAGED_MODEL_BASED_3D_ENGINEERING_MIM_LF'));
      ENDSEC;
      DATA;
      #10 = (
        LENGTH_UNIT()
        NAMED_UNIT(*)
        SI_UNIT(.MILLI., .METRE.)
      );
      #20 = PROPERTY_VALUE(42, 42., 9007199254740993, -9007199254740995, $, .T., .F., .U., POSITIVE_LENGTH_MEASURE(12.75));
      ENDSEC;
      END-ISO-10303-21;
    `
    const doc = readStep(source)
    expect(doc.format).toBe('p21')
    expect(stepHeader(doc)).toEqual({
      description: ['Unit & Select Test'],
      implementationLevel: '2;1',
      name: 'demo.stp',
      timeStamp: '2026-12-20T12:00:00',
      author: ['Author'],
      organization: ['Organization'],
      preprocessorVersion: '1.0',
      originatingSystem: 'tsreport-core',
      authorization: 'none',
      schemas: ['MANAGED_MODEL_BASED_3D_ENGINEERING_MIM_LF'],
    })

    const map = stepEntityMap(doc)
    const complex = map.get(10)!
    expect(complex.records.map(r => r.typeName)).toEqual(['LENGTH_UNIT', 'NAMED_UNIT', 'SI_UNIT'])
    expect(stepRecord(complex, 'NAMED_UNIT')!.parameters[0]).toEqual({ kind: 'derived' })

    const prop = stepRecord(map.get(20)!)!
    expect(prop.parameters[0]).toEqual({ kind: 'integer', value: 42 })
    expect(prop.parameters[1]).toEqual({ kind: 'real', value: 42 })
    expect(prop.parameters[2]).toEqual({ kind: 'integer', value: 9007199254740993n })
    expect(prop.parameters[3]).toEqual({ kind: 'integer', value: -9007199254740995n })
    expect(prop.parameters[4]).toEqual({ kind: 'unset' })
    expect(stepBoolean(prop.parameters[5])).toBe(true)
    expect(stepBoolean(prop.parameters[6])).toBe(false)
    expect(stepBoolean(prop.parameters[7])).toBeUndefined()
    expect(stepNumber(prop.parameters[8])).toBe(12.75)

    // Verify integer vs real tokens survive full text serialization and re-parse.
    const serialized = writeStepText(doc)
    expect(serialized).toContain('PROPERTY_VALUE(42,42.,9007199254740993,-9007199254740995,$,.T.,.F.,.U.,POSITIVE_LENGTH_MEASURE(12.75));')
    const reparsed = readStep(serialized)
    expect(reparsed.dataSections).toEqual(doc.dataSections)
  })

  it('decodes and encodes all ISO 10303-21 string control directives and UTF-8 Edition 3 strings', () => {
    const raw = [
      'ISO-10303-21;',
      'HEADER;',
      "FILE_DESCRIPTION((''),'2;1');",
      "FILE_NAME('','',(''),(''),'','','');",
      "FILE_SCHEMA(('AUTOMOTIVE_DESIGN'));",
      'ENDSEC;',
      'DATA;',
      // Wrapped physical newline inside string (including split directives and split '' quote), \PG\ + \X\E1 -> α, \X2\ Japanese, \X4\ Emoji
      "#1=DESCRIPTIVE_REPRESENTATION_ITEM('Quote:'\r\n' Backslash:\\\r\n\\\nLine2:\\X\\\r\n0ASect:\\S\\'' Greek:\\P\r\nG\\\\X\\E1\\PA\\ JP:\\X\r\n2\\65E5672C8A9E\\X\r\n0\\ Emoji:\\X4\\0001F6800001F600\\X0\\','ok');",
      'ENDSEC;',
      'END-ISO-10303-21;',
    ].join('\r\n')

    const doc = readStep(new TextEncoder().encode('\ufeff' + raw))
    const rec = stepRecord(stepEntities(doc)[0]!)!
    const decoded = stepText(rec.parameters[0])!
    expect(decoded).toBe("Quote:' Backslash:\\Line2:\nSect:§ Greek:α JP:日本語 Emoji:🚀😀")

    // Default ASCII mode emits standard \X\0A, \X2\...\X0\, and \X4\...\X0\.
    const asciiText = writeStepText(doc, { stringEncoding: 'ascii', lineEnding: '\r\n' })
    expect(asciiText).toContain('\\X\\0A')
    expect(asciiText).toContain('\\X2\\00A7')
    expect(asciiText).toContain('\\X4\\0001F6800001F600\\X0\\')
    expect(stepText(stepRecord(readStep(asciiText).dataSections[0]!.entities[0]!)!.parameters[0])).toBe(decoded)

    // Edition 3 UTF-8 mode keeps non-ASCII Unicode directly while still escaping control characters and quotes.
    const utf8Bytes = writeStep(doc, { stringEncoding: 'utf8' })
    const utf8Str = new TextDecoder().decode(utf8Bytes)
    expect(utf8Str).toContain('日本語')
    expect(utf8Str).toContain('🚀😀')
    expect(stepText(stepRecord(readStep(utf8Bytes).dataSections[0]!.entities[0]!)!.parameters[0])).toBe(decoded)
  })

  it('round-trips binary bitstrings of arbitrary bit lengths and gzip-compressed .stpZ archives', () => {
    const doc = readStep(MINIMAL_P21)
    const id = appendStepEntity(doc, {
      typeName: 'BINARY_TEST',
      parameters: [
        stepBinary(new Uint8Array(0), 0),
        stepBinary(Uint8Array.of(0b0000_0001), 1), // "31"
        stepBinary(Uint8Array.of(0x0a), 4),        // "0A"
        stepBinary(Uint8Array.of(0x3e), 6),        // "23E" (0011_1110 -> 6 bits)
        stepBinary(Uint8Array.of(0xde, 0xad, 0xbe, 0xef), 32),
      ],
    })
    const text = writeStepText(doc)
    expect(text).toContain('#2=BINARY_TEST("0","31","0A","23E","0DEADBEEF");')

    const stpz = writeStep(doc, { format: 'stpz' })
    expect(stpz[0]).toBe(0x1f)
    expect(stpz[1]).toBe(0x8b)

    const fromStpz = readStep(stpz)
    expect(fromStpz.format).toBe('stpz')
    const binRec = stepRecord(stepEntityMap(fromStpz).get(id)!)!
    expect(binRec.parameters).toEqual([
      { kind: 'binary', bytes: new Uint8Array(0), bitLength: 0 },
      { kind: 'binary', bytes: Uint8Array.of(0x01), bitLength: 1 },
      { kind: 'binary', bytes: Uint8Array.of(0x0a), bitLength: 4 },
      { kind: 'binary', bytes: Uint8Array.of(0x3e), bitLength: 6 },
      { kind: 'binary', bytes: Uint8Array.of(0xde, 0xad, 0xbe, 0xef), bitLength: 32 },
    ])
  })

  it('supports Edition 1 &SCOPE, Edition 3 ANCHOR / REFERENCE / parameterized DATA / SIGNATURE sections', () => {
    const ed3 = [
      'ISO-10303-21;',
      'HEADER;',
      "FILE_DESCRIPTION(('Ed3'),'3;1');",
      "FILE_NAME('ed3.stp','2026-12-20',(''),(''),'','','');",
      "FILE_SCHEMA(('AUTOMOTIVE_DESIGN'));",
      'ENDSEC;',
      'ANCHOR;',
      "<root_pt>=#10 {VERSION:'1.2'} {REV:3};",
      'ENDSEC;',
      'REFERENCE;',
      '#99=<external.stp#part>;',
      '@1=<constants.stp#pi>;',
      'ENDSEC;',
      "DATA('main_sec',('AUTOMOTIVE_DESIGN'));",
      '#10=&SCOPE',
      "#11=CARTESIAN_POINT('',(1.,2.,3.));",
      'ENDSCOPE /#11/ VERTEX_POINT(\'v\',#11);',
      'ENDSEC;',
      'END-ISO-10303-21;',
      'SIGNATURE;',
      'MIIBbase64signaturepayload==',
      'ENDSEC;',
    ].join('\n')

    const doc = readStep(ed3)
    expect(doc.anchors).toEqual([
      {
        name: 'root_pt',
        value: { kind: 'ref', id: 10 },
        tags: [
          { name: 'VERSION', value: { kind: 'string', value: '1.2' } },
          { name: 'REV', value: { kind: 'integer', value: 3 } },
        ],
      },
    ])
    expect(doc.references).toEqual([
      { lhs: { kind: 'ref', id: 99 }, uri: 'external.stp#part' },
      { lhs: { kind: 'constant', name: '1' }, uri: 'constants.stp#pi' },
    ])
    expect(doc.dataSections[0]!.name).toBe('main_sec')
    expect(doc.dataSections[0]!.schema).toBe('AUTOMOTIVE_DESIGN')
    expect(doc.dataSections[0]!.entities[0]!.scope).toHaveLength(1)
    expect(doc.dataSections[0]!.entities[0]!.exports).toEqual([11])
    expect(doc.signatures).toEqual(['MIIBbase64signaturepayload=='])
    // Scoped entity #11 must be indexed by stepEntityMap, stepEntities, nextStepId, and replaceStepEntity
    expect(stepEntityMap(doc).has(11)).toBe(true)
    expect(stepEntities(doc, 'CARTESIAN_POINT')).toHaveLength(1)
    expect(nextStepId(doc)).toBe(12)

    const round = readStep(writeStepText(doc))
    expect(round).toEqual(doc)
  })

  it('mutates headers and entity graphs safely and resolves SI and imperial conversion units', () => {
    const doc = readStep(MINIMAL_P21)
    setStepHeader(doc, { name: 'updated.stp', author: ['Editor'] })
    expect(stepHeader(doc).name).toBe('updated.stp')
    expect(stepHeader(doc).author).toEqual(['Editor'])

    expect(nextStepId(doc)).toBe(2)
    const dirId = appendStepEntity(doc, {
      typeName: 'DIRECTION',
      parameters: [stepString('z'), stepList([stepReal(0), stepReal(0), stepReal(1)])],
    })
    const axId = appendStepEntity(doc, {
      typeName: 'AXIS1_PLACEMENT',
      parameters: [stepString('ax'), stepRef(1), stepRef(dirId)],
    })
    expect(stepReferences(stepEntityMap(doc).get(axId)!)).toEqual([1, dirId])
    expect(stepNumberList(stepRecord(stepEntityMap(doc).get(1)!)!.parameters[1])).toEqual([0, -2.5, 100])
    expect(stepRefId(stepRef(axId))).toBe(axId)
    expect(stepRefList(stepList([stepRef(1), stepRef(dirId)]))).toEqual([1, dirId])
    expect(stepTyped('LABEL', stepString('A'))).toEqual({
      kind: 'typed',
      typeName: 'LABEL',
      parameter: { kind: 'string', value: 'A' },
    })
    expect(stepUnset()).toEqual({ kind: 'unset' })
    expect(stepDerived()).toEqual({ kind: 'derived' })
    expect(stepEnum('.milli.')).toEqual({ kind: 'enum', value: 'MILLI' })
    expect(stepBool(true)).toEqual({ kind: 'enum', value: 'T' })
    expect(stepInt(7)).toEqual({ kind: 'integer', value: 7 })

    // Cannot remove #1 or #2 while #3 still references them.
    expect(() => removeStepEntity(doc, dirId)).toThrow(/referenced/)
    replaceStepEntity(doc, axId, {
      typeName: 'AXIS1_PLACEMENT',
      parameters: [stepString('ax'), stepRef(1), stepUnset()],
    })
    expect(removeStepEntity(doc, dirId)).toBe(true)

    // Imperial inch + degree conversion unit resolution.
    const inchStep = `
      ISO-10303-21;
      HEADER;
      FILE_DESCRIPTION((''),'2;1');
      FILE_NAME('','',(''),(''),'','','');
      FILE_SCHEMA(('CONFIG_CONTROL_DESIGN'));
      ENDSEC;
      DATA;
      #1=(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.));
      #2=DIMENSIONAL_EXPONENTS(1.,0.,0.,0.,0.,0.,0.);
      #3=LENGTH_MEASURE_WITH_UNIT(LENGTH_MEASURE(25.4),#1);
      #4=(CONVERSION_BASED_UNIT('INCH',#3)LENGTH_UNIT()NAMED_UNIT(#2));
      #5=(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.));
      #6=PLANE_ANGLE_MEASURE_WITH_UNIT(PLANE_ANGLE_MEASURE(0.0174532925199433),#5);
      #7=(CONVERSION_BASED_UNIT('DEGREE',#6)NAMED_UNIT(#2)PLANE_ANGLE_UNIT());
      #8=(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNIT_ASSIGNED_CONTEXT((#4,#7))REPRESENTATION_CONTEXT('',''));
      ENDSEC;
      END-ISO-10303-21;
    `
    const units = stepUnits(readStep(inchStep))
    expect(units.lengthUnit).toBe('in')
    expect(units.lengthScaleToMm).toBeCloseTo(25.4, 8)
    expect(units.angleUnit).toBe('deg')
    expect(units.angleScaleToRad).toBeCloseTo(Math.PI / 180, 8)
  })

  it('rejects every truncated prefix and malformed syntax construct cleanly', () => {
    const bytes = new TextEncoder().encode(MINIMAL_P21)
    for (let end = 0; end < bytes.length - 1; end++) {
      expect(() => readStep(bytes.subarray(0, end))).toThrow()
    }
    const malformed = [
      '',
      'ISO-10303-21; HEADER; ENDSEC; END-ISO-10303-21;', // missing DATA
      'ISO-10303-21; HEADER; /* unclosed comment',
      "ISO-10303-21; HEADER; FILE_NAME('unterminated); ENDSEC; DATA; ENDSEC; END-ISO-10303-21;",
      "ISO-10303-21; HEADER; ENDSEC; DATA; #1=PT('\\X2\\123\\X0\\'); ENDSEC; END-ISO-10303-21;",
      "ISO-10303-21; HEADER; ENDSEC; DATA; #1=PT('\\X4\\00110000\\X0\\'); ENDSEC; END-ISO-10303-21;",
      'ISO-10303-21; HEADER; ENDSEC; DATA; #1=PT("4FF"); ENDSEC; END-ISO-10303-21;',
      'ISO-10303-21; HEADER; ENDSEC; DATA; #1=PT(12abc); ENDSEC; END-ISO-10303-21;',
      'ISO-10303-21; HEADER; ENDSEC; DATA; #1=(); ENDSEC; END-ISO-10303-21;',
      MINIMAL_P21 + 'EXTRA;',
    ]
    for (const bad of malformed) {
      expect(() => readStep(bad)).toThrow()
    }
    const dup = readStep(
      MINIMAL_P21.replace(
        "#1=CARTESIAN_POINT('origin',(0.,-2.5,100.));",
        "#1=CARTESIAN_POINT('a',(0.,0.,0.));\n#1=CARTESIAN_POINT('b',(1.,1.,1.));",
      ),
    )
    expect(() => stepEntityMap(dup)).toThrow(/Duplicate/)
  })
})
