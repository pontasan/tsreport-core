import { check, kind, type DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import { tag } from './fields.js'

export interface DxfDimensionStyle {
  name: string
  /** Ordered fields following group 2. Include flags (70) to preserve their position. */
  settings?: readonly DxfGroup[]
}

const variables = new Map<string, number>()
function define(first: number, names: string): void {
  for (const [offset, name] of names.split(' ').entries()) variables.set(name, first + offset)
}

define(3, 'DIMPOST DIMAPOST')
define(40, 'DIMSCALE DIMASZ DIMEXO DIMDLI DIMEXE DIMRND DIMDLE DIMTP DIMTM DIMFXL')
define(50, 'DIMJOGANG')
define(69, 'DIMTFILL DIMTFILLCLR DIMTOL DIMLIM DIMTIH DIMTOH DIMSE1 DIMSE2 DIMTAD DIMZIN DIMAZIN')
define(140, 'DIMTXT DIMCEN DIMTSZ DIMALTF DIMLFAC DIMTVP DIMTFAC DIMGAP DIMALTRND')
define(170, 'DIMALT DIMALTD DIMTOFL DIMSAH DIMTIX DIMSOXD DIMCLRD DIMCLRE DIMCLRT DIMADEC')
define(270, 'DIMUNIT DIMDEC DIMTDEC DIMALTU DIMALTTD DIMAUNIT DIMFRAC DIMLUNIT DIMDSEP DIMTMOVE')
define(280, 'DIMJUST DIMSD1 DIMSD2 DIMTOLJ DIMTZIN DIMALTZ DIMALTTZ DIMFIT DIMUPT DIMATFIT DIMFXLON')
define(294, 'DIMTXTDIRECTION')
define(340, 'DIMTXSTY DIMLDRBLK DIMBLK DIMBLK1 DIMBLK2 DIMLTYPE DIMLTEX1 DIMLTEX2')
define(371, 'DIMLWD DIMLWE')

export function dxfDimensionSetting(name: string, value: number | string | boolean, version = 'AC1032'): DxfGroup {
  const key = name.toUpperCase()
  let code = variables.get(key)
  if (code === undefined) throw new RangeError('Unknown dimension variable ' + name)
  if (version < 'AC1015' && code >= 342 && code <= 344) code -= 337
  const g = tag(code, value)
  check(g, kind(code, false, {}), name)
  return g
}

export function dxfDimensionStyle(record: DxfRecord): DxfDimensionStyle {
  if (record.type !== 'DIMSTYLE') throw new RangeError('Expected DXF DIMSTYLE')
  const start = record.groups.findIndex(g => g.code === 2)
  const name = record.groups[start]?.value
  if (typeof name !== 'string' || !name) throw new SyntaxError('Missing DXF dimension style name')
  const settings: DxfGroup[] = []
  for (let i = start + 1; i < record.groups.length; i++) {
    const g = record.groups[i]!
    if (g.code === 1001) break
    if (g.code !== 999) settings.push({ ...g })
  }
  return { name, settings }
}

export function dxfDimensionStyleFields(style: DxfDimensionStyle): DxfGroup[] {
  const out = [tag(2, style.name)]
  if (!style.settings?.some(g => g.code === 70)) out.push(tag(70, 0))
  for (const g of style.settings ?? []) {
    if ([0, 2, 100, 102, 105, 330].includes(g.code) || g.code >= 999) throw new RangeError('Invalid DXF style field ' + g.code)
    check(g, kind(g.code, false, {}), style.name)
    out.push({ ...g })
  }
  return out
}
