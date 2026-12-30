import type { TableCell, TableCellStyle, TableColumn, TableRow, TableSectionKey, TemplateElement } from './model.js'

// Before explicit background modes, only the exact default white meant inheritance.
export function tableBackground(style: TableCellStyle): string | null | undefined {
  if (style.backcolorMode === 'none') return null
  if (style.backcolorMode === 'inherit') return undefined
  if (style.backcolorMode === undefined && style.backcolor === '#FFFFFF') return undefined
  return style.backcolor
}

/** Get the Column Frame */
export function getTableColumnFrame(element: TemplateElement): TemplateElement | null {
  for (let i = 0; i < element.children.length; i++) {
    if (element.children[i]!.kind === 'tableColumnFrame') return element.children[i]!
  }
  return null
}

/** Get the Row Frame for the given section */
export function getTableRowFrame(element: TemplateElement, section: TableSectionKey): TemplateElement | null {
  if (section === 'header') return getTableColumnFrame(element)
  for (let i = 0; i < element.children.length; i++) {
    if (element.children[i]!.kind === 'tableRowFrame' && element.children[i]!.tableSection === section) return element.children[i]!
  }
  return null
}

/** Get the column definitions (from the Column Frame's tableColumns) */
export function getTableColumns(element: TemplateElement): TableColumn[] {
  const frame = getTableColumnFrame(element)
  return frame !== null ? frame.tableColumns : []
}

/** Get the column count */
export function getTableColumnCount(element: TemplateElement): number {
  const frame = getTableColumnFrame(element)
  return frame !== null ? frame.tableColumns.length : 0
}

/** Build TableRow[] from children */
function childrenToTableRows(frame: TemplateElement): TableRow[] {
  const rows: TableRow[] = []
  for (let ri = 0; ri < frame.children.length; ri++) {
    const rowEl = frame.children[ri]!
    if (rowEl.kind !== 'tableRow') continue
    const cells: TableCell[] = []
    for (let ci = 0; ci < rowEl.children.length; ci++) {
      const cellEl = rowEl.children[ci]!
      cells.push({
        expression: cellEl.expression,
        colSpan: cellEl.colSpan,
        rowSpan: cellEl.rowSpan,
        style: cellEl.tableCellStyle,
        children: cellEl.children,
      })
    }
    rows.push({ height: rowEl.height, cells })
  }
  return rows
}

/** Get the section rows */
export function getTableSectionRows(element: TemplateElement, section: TableSectionKey): TableRow[] {
  const frame = getTableRowFrame(element, section)
  return frame !== null ? childrenToTableRows(frame) : []
}
