/**
 * Variable Fonts integration tests
 *
 * Verifies the variation property propagates correctly through
 * template → style resolution → RenderText → backend.
 */

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Font } from '../../src/font.js'
import { TextMeasurer } from '../../src/measure/text-measurer.js'
import { renderTextToGroup } from '../../src/layout/engine.js'
import { describe, test, expect } from 'vitest'
import { createReport } from '../../src/layout/engine.js'
import type { ReportTemplate, DataSource } from '../../src/types/template.js'
import type { RenderText, RenderGroup, RenderNode } from '../../src/types/render.js'

/** Collect all RenderText nodes from a RenderNode tree */
function collectTextNodes(nodes: RenderNode[]): RenderText[] {
  const result: RenderText[] = []
  for (const node of nodes) {
    if (node.type === 'text') {
      result.push(node)
    } else if (node.type === 'group') {
      result.push(...collectTextNodes((node as RenderGroup).children))
    }
  }
  return result
}

describe('Variable Fonts 統合', () => {
  const dataSource: DataSource = {
    rows: [{ name: 'Test' }],
  }

  test('bold selects the weight axis for shaping without changing adjacent text or explicit axes', () => {
    const bytes = readFileSync(resolve(__dirname, '../fixtures/fonts/NotoSans-VariableFont_wdth,wght.ttf'))
    const font = Font.load(bytes.buffer as ArrayBuffer)
    const measurer = new TextMeasurer(font)
    function run(bold: boolean, variation?: Record<string, number>) {
      const node = renderTextToGroup('Menu', { x: 0, y: 0, width: 200, height: 40 }, {
        fontFamily: 'menu', fontSize: 16, forecolor: '#000000', hAlign: 'left', vAlign: 'top',
        bold, italic: false, underline: false, strikethrough: false, variation,
      }, measurer, false)
      return collectTextNodes([node])[0]!
    }
    const normal = run(false)
    const selected = run(true)
    expect(selected.variation).toEqual({ wght: 700 })
    expect(selected.glyphRun!.advances).toEqual(run(true, { wght: 700 }).glyphRun!.advances)
    expect(selected.glyphRun!.advances).not.toEqual(normal.glyphRun!.advances)
    expect(run(true, { wdth: 80 }).variation).toEqual({ wdth: 80, wght: 700 })
    expect(run(true, { wght: 850 }).variation).toEqual({ wght: 850 })
    expect(run(false)).toEqual(normal)
    expect(font.variationCoordinates).toBeNull()
  })

  test('regular text selects 400 on a thin default face and preserves explicit weights', () => {
    const bytes = readFileSync(resolve(__dirname, '../fixtures/fonts/NotoSans-VariableFont_wdth,wght.ttf'))
    const font = Font.load(bytes.buffer as ArrayBuffer)
    // Model the weight range of a family whose default is Thin.
    const axes = font.variationAxes
    const index = axes.findIndex(axis => axis.tag === 'wght')
    axes[index] = { ...axes[index]!, defaultValue: 100 }
    const measurer = new TextMeasurer(font)
    function render(variation?: Record<string, number>) {
      return collectTextNodes([renderTextToGroup('1200', { x: 0, y: 0, width: 200, height: 40 }, {
        fontFamily: 'menu', fontSize: 12, forecolor: '#000000', hAlign: 'left', vAlign: 'top',
        bold: false, italic: false, underline: false, strikethrough: false, variation,
      }, measurer, false)])[0]!
    }
    expect(render().variation).toEqual({ wght: 400 })
    expect(render().glyphRun!.advances).toEqual(render({ wght: 400 }).glyphRun!.advances)
    expect(render({ wght: 100 }).variation).toEqual({ wght: 100 })
    expect(font.variationCoordinates).toBeNull()
    font.setVariation({ wght: 300 })
    expect(render().variation).toBeUndefined()
    expect(font.variationCoordinates!.wght).toBe(300)
  })

  // Verifies a style's variation axes are carried onto the RenderText node produced by the layout engine.
  test('スタイルの variation が RenderText に伝播される', () => {
    const template: ReportTemplate = {
      page: { size: 'A4' },
      styles: [
        {
          name: 'variableStyle',
          fontFamily: 'default',
          fontSize: 12,
          variation: { wght: 700, wdth: 75 },
        },
      ],
      bands: {
        details: [{
          height: 30,
          elements: [{
            type: 'staticText',
            x: 0, y: 0, width: 100, height: 20,
            text: 'Bold Condensed',
            style: 'variableStyle',
          }],
        }],
      },
    }

    const doc = createReport(template, dataSource)
    expect(doc.pages.length).toBeGreaterThan(0)

    const texts = collectTextNodes(doc.pages[0]!.children)
    expect(texts.length).toBeGreaterThan(0)

    const textNode = texts.find(t => t.text === 'Bold Condensed')
    expect(textNode).toBeDefined()
    expect(textNode!.variation).toEqual({ wght: 700, wdth: 75 })
  })

  // Verifies RenderText.variation stays undefined when the template specifies no variation.
  test('variation なしの場合は RenderText.variation が undefined', () => {
    const template: ReportTemplate = {
      page: { size: 'A4' },
      bands: {
        details: [{
          height: 30,
          elements: [{
            type: 'staticText',
            x: 0, y: 0, width: 100, height: 20,
            text: 'Normal Text',
          }],
        }],
      },
    }

    const doc = createReport(template, dataSource)
    const texts = collectTextNodes(doc.pages[0]!.children)
    const textNode = texts.find(t => t.text === 'Normal Text')
    expect(textNode).toBeDefined()
    expect(textNode!.variation).toBeUndefined()
  })

  // Verifies a child style inherits the parent's variation while adding its own properties.
  test('スタイル継承で variation が引き継がれる', () => {
    const template: ReportTemplate = {
      page: { size: 'A4' },
      styles: [
        {
          name: 'parentStyle',
          fontFamily: 'default',
          fontSize: 14,
          variation: { wght: 600 },
        },
        {
          name: 'childStyle',
          parentStyle: 'parentStyle',
          forecolor: '#FF0000',
          // variation is inherited from the parent
        },
      ],
      bands: {
        details: [{
          height: 30,
          elements: [{
            type: 'staticText',
            x: 0, y: 0, width: 100, height: 20,
            text: 'Inherited',
            style: 'childStyle',
          }],
        }],
      },
    }

    const doc = createReport(template, dataSource)
    const texts = collectTextNodes(doc.pages[0]!.children)
    const textNode = texts.find(t => t.text === 'Inherited')
    expect(textNode).toBeDefined()
    expect(textNode!.variation).toEqual({ wght: 600 })
    expect(textNode!.color).toBe('#FF0000')
  })

  // Verifies a child style's variation fully overrides the parent's variation.
  test('子スタイルで variation を上書きできる', () => {
    const template: ReportTemplate = {
      page: { size: 'A4' },
      styles: [
        {
          name: 'parentStyle',
          fontFamily: 'default',
          variation: { wght: 400 },
        },
        {
          name: 'childStyle',
          parentStyle: 'parentStyle',
          variation: { wght: 900, wdth: 50 },
        },
      ],
      bands: {
        details: [{
          height: 30,
          elements: [{
            type: 'staticText',
            x: 0, y: 0, width: 100, height: 20,
            text: 'Overridden',
            style: 'childStyle',
          }],
        }],
      },
    }

    const doc = createReport(template, dataSource)
    const texts = collectTextNodes(doc.pages[0]!.children)
    const textNode = texts.find(t => t.text === 'Overridden')
    expect(textNode).toBeDefined()
    expect(textNode!.variation).toEqual({ wght: 900, wdth: 50 })
  })

  // Verifies variation also propagates through textField elements, not just staticText.
  test('textField でも variation が伝播される', () => {
    const template: ReportTemplate = {
      page: { size: 'A4' },
      fields: [{ name: 'name', type: 'string' }],
      styles: [
        {
          name: 'varStyle',
          variation: { wght: 500 },
        },
      ],
      bands: {
        details: [{
          height: 30,
          elements: [{
            type: 'textField',
            x: 0, y: 0, width: 100, height: 20,
            expression: 'field.name',
            style: 'varStyle',
          }],
        }],
      },
    }

    const doc = createReport(template, dataSource)
    const texts = collectTextNodes(doc.pages[0]!.children)
    expect(texts.length).toBeGreaterThan(0)
    expect(texts[0]!.variation).toEqual({ wght: 500 })
  })
})
