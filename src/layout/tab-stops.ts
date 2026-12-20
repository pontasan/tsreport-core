import type { TabStopDef } from '../types/template.js'

/**
 * A field starts at the last tab. Recompute its start as it grows so that
 * a line break only counts characters that actually fit on the line.
 */
export class TabLine {
  private edge = 0
  private field = 0
  private target = 0
  private alignment: TabStopDef['alignment']
  private character = ''
  private anchor?: number

  constructor(private stops: readonly TabStopDef[] = [], private interval = 40) {
    if (!(interval > 0 && Number.isFinite(interval))) throw new RangeError('Invalid tab interval')
    for (const stop of stops) {
      if (!Number.isFinite(stop.position) || stop.position < 0) throw new RangeError('Invalid tab position')
      if (stop.alignment === 'decimal' && stop.alignOn !== undefined && [...stop.alignOn].length !== 1)
        throw new RangeError('A decimal tab requires one alignment character')
    }
  }

  get start(): number {
    switch (this.alignment) {
      case 'center': return Math.max(this.edge, this.target - this.field / 2)
      case 'right': return Math.max(this.edge, this.target - this.field)
      case 'decimal': return Math.max(this.edge, this.target - (this.anchor ?? this.field))
      default: return this.target
    }
  }

  get width(): number {
    // Keep an exact right edge when subtraction followed by addition
    // would place the cursor just before the stop and reuse it.
    if (this.alignment === 'right' || (this.alignment === 'decimal' && this.anchor === undefined))
      return Math.max(this.edge + this.field, this.target)
    return this.start + this.field
  }

  get padding(): number {
    return this.start - this.edge
  }

  tab(): void {
    this.edge = this.width
    let chosen: TabStopDef | undefined
    for (const stop of this.stops) {
      if (stop.position > this.edge && (!chosen || stop.position < chosen.position)) chosen = stop
    }
    this.target = chosen?.position ?? (Math.floor(this.edge / this.interval) + 1) * this.interval
    this.alignment = chosen?.alignment
    this.character = chosen?.alignOn ?? '.'
    this.field = 0
    this.anchor = undefined
  }

  add(text: string, advance: number, gap = 0): void {
    this.field += gap
    if (this.alignment === 'decimal' && this.anchor === undefined && text.includes(this.character))
      this.anchor = this.field
    this.field += advance
  }
}
