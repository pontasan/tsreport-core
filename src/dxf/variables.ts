import { check, kind, type DxfDocument, type DxfGroup } from './groups.js'
import { dxfHeader, dxfVersion, setDxfHeader } from './document.js'

export type DxfVariableValue = string | number | boolean | readonly [number, number] | readonly [number, number, number]

const definitions = new Map<string, readonly number[]>()
function define(codes: number[], names: string): void {
  for (const key of names.split(' ')) definitions.set('$' + key, codes)
}

define([1], 'ACADVER DIMAPOST DIMBLK DIMBLK1 DIMBLK2 DIMLDRBLK DIMPOST HYPERLINKBASE MENU PROJECTNAME')
define([2], 'CMLSTYLE DIMSTYLE FINGERPRINTGUID PUCSBASE PUCSNAME PUCSORTHOREF UCSBASE UCSNAME UCSORTHOREF')
define([2], 'VERSIONGUID')
define([3], 'DWGCODEPAGE')
define([5], 'HANDSEED')
define([6], 'CELTYPE')
define([7], 'DIMTXSTY TEXTSTYLE')
define([8], 'CLAYER')
define([40], 'CELTSCALE CHAMFERA CHAMFERB CHAMFERC CHAMFERD CMLSCALE DIMALTF DIMALTRND DIMASZ DIMCEN DIMDLE')
define([40], 'DIMDLI DIMEXE DIMEXO DIMFAC DIMGAP DIMLFAC DIMRND DIMSCALE DIMTFAC DIMTM DIMTP DIMTSZ DIMTVP')
define([40], 'DIMTXT ELEVATION FILLETRAD LTSCALE PDSIZE PELEVATION PLINEWID PSVPSCALE SHADOWPLANELOCATION')
define([40], 'SKETCHINC TDCREATE TDINDWG TDUCREATE TDUPDATE TDUSRTIMER TDUUPDATE TEXTSIZE THICKNESS TRACEWID')
define([40], 'USERR1 USERR2 USERR3 USERR4 USERR5 VIEWSIZE')
define([50], 'ANGBASE SNAPANG')
define([62], 'CECOLOR INTERFERECOLOR')
define([70], 'ACADMAINTVER ANGDIR ATTMODE AUNITS AUPREC CMLJUST DIMADEC DIMALT DIMALTD DIMALTTD DIMALTTZ')
define([70], 'DIMALTU DIMALTZ DIMASO DIMATFIT DIMAUNIT DIMAZIN DIMCLRD DIMCLRE DIMCLRT DIMDEC DIMDSEP DIMJUST')
define([70], 'DIMLIM DIMLUNIT DIMLWD DIMLWE DIMSAH DIMSD1 DIMSD2 DIMSE1 DIMSE2 DIMSHO DIMSOXD DIMTAD DIMTDEC')
define([70], 'DIMTIH DIMTIX DIMTMOVE DIMTOFL DIMTOH DIMTOL DIMTOLJ DIMTZIN DIMUPT DIMZIN DISPSILH FILLMODE')
define([70], 'INSUNITS INTERSECTIONCOLOR LIMCHECK LUNITS LUPREC MAXACTVP MEASUREMENT MIRRTEXT OBSCOLOR')
define([70], 'ORTHOMODE PDMODE PLIMCHECK PLINEGEN PROXYGRAPHICS PSLTSCALE PUCSORTHOVIEW QTEXTMODE REGENMODE')
define([70], 'SHADEDGE SHADEDIF SKPOLY SPLINESEGS SPLINETYPE SURFTAB1 SURFTAB2 SURFTYPE SURFU SURFV TILEMODE')
define([70], 'TREEDEPTH UCSORTHOVIEW UNITMODE USERI1 USERI2 USERI3 USERI4 USERI5 USRTIMER VISRETAIN WORLDVIEW')
define([70], 'FASTZOOM GRIDMODE HANDLING SNAPISOPAIR SNAPMODE SNAPSTYLE')
define([280], 'CSHADOW DIMASSOC ENDCAPS HALOGAP INDEXCTL JOINSTYLE OBSLTYPE SORTENTS')
define([290], 'EXTNAMES HIDETEXT INTERSECTIONDISPLAY LWDISPLAY PSTYLEMODE XCLIPFRAME XEDIT')
define([345], 'INTERFEREOBJVS')
define([346], 'INTERFEREVPVS')
define([349], 'DRAGVS')
define([370], 'CELWEIGHT')
define([380], 'CEPSNTYPE')
define([390], 'CEPSNID')
define([10, 20, 30], 'EXTMAX EXTMIN INSBASE PEXTMAX PEXTMIN PINSBASE PUCSORG PUCSORGBACK PUCSORGBOTTOM PUCSORGFRONT')
define([10, 20, 30], 'PUCSORGLEFT PUCSORGRIGHT PUCSORGTOP PUCSXDIR PUCSYDIR UCSORG UCSORGBACK UCSORGBOTTOM')
define([10, 20, 30], 'UCSORGFRONT UCSORGLEFT UCSORGRIGHT UCSORGTOP UCSXDIR UCSYDIR VIEWDIR')
define([10, 20], 'LIMMAX LIMMIN PLIMMAX PLIMMIN GRIDUNIT SNAPBASE SNAPUNIT VIEWCTR')

/** The wire type changed for several settings. Prefer an existing recognized
 * representation when editing. Never infer types of application variables. */
function codesFor(doc: DxfDocument, name: string, current: DxfGroup[]): readonly number[] {
  const expected = definitions.get(name)
  if (!expected) throw new RangeError('Unknown standard DXF variable ' + name)
  const code = current[0]?.code
  if (current.length === 2 && (name === '$EXTMIN' || name === '$EXTMAX' || name === '$INSBASE')) {
    const version = dxfVersion(doc)
    if (version === 'AC2.10' || /^AC100[0-6]$/.test(version)) return [10, 20]
  }
  if (name === '$ACADMAINTVER' && (code === 90 || (!code && dxfVersion(doc) === 'AC1032'))) return [90]
  if (name === '$HIDETEXT' || name === '$INTERSECTIONDISPLAY' || name === '$XCLIPFRAME') {
    if (code === 280 || (!code && name === '$XCLIPFRAME' && dxfVersion(doc) >= 'AC1024')) return [280]
  }
  if ((name === '$CLAYER' || name === '$TEXTSTYLE') && dxfVersion(doc) === 'AC2.10') {
    return name === '$CLAYER' ? [7] : [8]
  }
  return expected
}

/** Standard HEADER variables as scalars or coordinate tuples. */
export function dxfVariable(doc: DxfDocument, name: string): DxfVariableValue | undefined {
  const fields = dxfHeader(doc, name)
  const codes = codesFor(doc, name.toUpperCase(), fields)
  if (!fields.length) return undefined
  if (fields.length !== codes.length || !fields.every((g, i) => g.code === codes[i])) {
    throw new SyntaxError('Unexpected DXF header groups for ' + name)
  }
  for (const g of fields) check(g, kind(g.code, false, {}), name)
  if (codes.length === 1) return fields[0]!.value as string | boolean | number
  const x = fields[0]!.value as number, y = fields[1]!.value as number
  return codes.length === 2 ? [x, y] : [x, y, fields[2]!.value as number]
}

export function setDxfVariable(doc: DxfDocument, name: string, value: DxfVariableValue): void {
  const key = name.toUpperCase()
  const fields = dxfHeader(doc, key)
  const codes = codesFor(doc, key, fields)
  const items = Array.isArray(value) ? value : [value]
  if (items.length !== codes.length) throw new RangeError('Wrong DXF variable length for ' + key)
  const groups = codes.map((code, i) => {
    const g: DxfGroup = { code, value: items[i] }
    check(g, kind(code, false, {}), key)
    return g
  })
  if (fields.length === groups.length && fields.every((g, i) => g.code === groups[i]!.code)) {
    for (let i = 0; i < fields.length; i++) fields[i]!.value = groups[i]!.value
  } else setDxfHeader(doc, key, groups)
}

const MS_PER_DAY = 86_400_000
// DXF DATE / $TDCREATE / $TDUPDATE / $TDUCREATE / $TDUUPDATE store
// <Julian day number at noon>.<fraction of day since midnight>,
// so 1970-01-01T00:00:00.000Z equals 2440588.0 (and 1999-12-31T21:58:35Z equals 2451544.91568287).
const DXF_JULIAN_UNIX_EPOCH = 2440588

/** Convert a DXF Julian date ($TDCREATE, $TDUCREATE, $TDUPDATE, $TDUUPDATE) to a UTC Date. */
export function dxfJulianToDate(julian: number): Date {
  if (typeof julian !== 'number' || !Number.isFinite(julian) || julian < 0) {
    throw new RangeError('Invalid DXF Julian date: ' + julian)
  }
  return new Date(Math.round((julian - DXF_JULIAN_UNIX_EPOCH) * MS_PER_DAY))
}

/** Convert a Date or epoch millisecond timestamp to a DXF Julian date. */
export function dxfDateToJulian(date: Date | number): number {
  const ms = typeof date === 'number' ? date : date.getTime()
  if (!Number.isFinite(ms)) throw new RangeError('Invalid date for DXF Julian conversion')
  const julian = DXF_JULIAN_UNIX_EPOCH + ms / MS_PER_DAY
  if (julian < 0) throw new RangeError('DXF Julian date must be non-negative')
  return julian
}

/** Convert a DXF elapsed-days value ($TDINDWG, $TDUSRTIMER) to milliseconds. */
export function dxfElapsedDaysToMs(days: number): number {
  if (typeof days !== 'number' || !Number.isFinite(days) || days < 0) {
    throw new RangeError('Invalid DXF elapsed days: ' + days)
  }
  return days * MS_PER_DAY
}

/** Convert milliseconds to a DXF elapsed-days value ($TDINDWG, $TDUSRTIMER). */
export function dxfMsToElapsedDays(ms: number): number {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) {
    throw new RangeError('Invalid elapsed milliseconds: ' + ms)
  }
  return ms / MS_PER_DAY
}
