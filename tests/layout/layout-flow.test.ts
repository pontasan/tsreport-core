import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { setLayoutPatternFrame, compositionDefinition, compositionPart, createReportBook, materializeComposition, freezeLayout, composeLayoutBook, preparePageLayout, bindLayoutRows, type RenderNode, resolveLayoutFitImages, setLayoutPositionLock, layoutSequence, paginateLayout, planRevision, renderToPdf, getPdfPageCount, Font, TextMeasurer, revisionRecords, emptyLayout, layoutComposition, openPageLayout, pageLayoutFromComposition, paginateComposition, savePageLayout, validatePageLayout, openReportDocument, composePageLayout, type LayoutFlow, type LayoutPatternSection, type PagePattern } from '../../src/node.js'

function menu(count: number, flow: LayoutFlow) {
  const project = pageLayoutFromComposition(emptyLayout(300, 300, 3, 1))
  const section = project.layout.sections[0] as LayoutPatternSection
  section.rules = { flow }
  project.layout.reports.note = openReportDocument(JSON.stringify({name:'Note',bands:[{id:'d',type:'detail',height:20,elements:[{kind:'staticText',id:'label',text:'Notice',x:0,y:0,width:60,height:16}]}]}))
  project.datasets.data1 = Array.from({length:count}, (_,i) => ({design:'blank',values:{id:i+1,price:10-i,category:i<3?'A':'B'}}))
  return project
}
function print(input: ReturnType<typeof menu>) {
  return paginateComposition(layoutComposition(input).data)
}
const finalRows: LayoutFlow = { pages: [
  {when:{expression:'remaining === 1'},pattern:'one'},
  {when:{expression:'remaining === 2'},pattern:'two'},
] }
function areas(columns:number, bottom:boolean):PagePattern {
  return {master:{width:300,height:300,columns:1,rows:1},repeat:false,keep:0,spacing:'compact',areas:[
    {id:'A',source:{type:'main'},x:0,y:0,width:300,height:100,rows:1,columns},
    {id:'B',source:{type:'independent'},x:0,y:100,width:300,height:100,rows:1,columns:1},
    ...bottom?[{id:'C',source:{type:'continue' as const,from:'A'},x:0,y:200,width:300,height:100,rows:1,columns:2}]:[],
  ]}
}
it.each([0,1,2,3,5,6,7,8,10,11])('chooses the page at the current cursor for %i records',async count=>{
  const project=menu(count,finalRows)
  project.layout.patterns={pattern1:areas(3,true),one:areas(1,false),two:areas(2,false)}
  const section=project.layout.sections[0] as LayoutPatternSection
  section.areaDataKeys={B:'notes'}
  project.datasets.notes={rows:Array.from({length:Math.ceil(count/5)},(_,i)=>({note:i+1}))}
  const restored=await openPageLayout(savePageLayout(project))
  const sheets=print(restored)
  expect(sheets).toHaveLength(Math.ceil(count/5))
  expect(sheets.flatMap(p=>p.items.filter(i=>i.area!=='B').map(i=>i.record.values.id))).toEqual(Array.from({length:count},(_,i)=>i+1))
  for (const [i,p] of sheets.entries()){
    const left=count-i*5
    expect(p.pattern).toBe(left===1?'one':left===2?'two':'pattern1')
    expect(p.items.find(item=>item.area==='B')?.record.values.note).toBe(i+1)
  }
})
it('uses typed conditions and stable order without overwriting the original list',()=>{
  const project=menu(5,{parameters:{rate:2},calculate:{cost:'field.price * param.rate'},
    filter:{all:[{field:'id',op:'between',value:[2,5]},{not:{field:'id',op:'eq',value:3}}]},
    sort:[{field:'category',order:['B','A']},{field:'cost'}]})
  const original=structuredClone(project.datasets)
  expect(print(project)[0]!.items.map(i=>i.record.values.cost)).toEqual([12,14,18])
  expect(project.datasets).toEqual(original)
})
it.each(['now() === 1','field.price > "1"','page > 1','field.constructor === 0','1 / 0 > 1','field.price','field.price && true','field.price ? true : false'])('rejects invalid filter %s',expression=>{
  expect(()=>print(menu(1,{filter:{expression}}))).toThrow()
})
it.each([5,6,10,11])('inserts once after each batch of five for %i',count=>{
  for(const includeLast of [true,false]){
    const p=menu(count,{insert:{every:5,report:'note',includeLast}})
    const items=print(p).flatMap(page=>page.items)
    expect(items.filter(i=>i.record.report==='note')).toHaveLength(Math.floor((count-Number(!includeLast))/5))
    expect(items.filter(i=>!i.record.generated)).toHaveLength(count)
  }
})
it('validates competing actions and uses an explicit first match',async()=>{
  const when={field:'id',op:'eq' as const,value:2}
  const flow:LayoutFlow={details:[{when,placement:{columnSpan:2}},{when,placement:{columnSpan:3}},{when,report:'note'}]}
  const project=menu(4,flow)
  expect(()=>validatePageLayout(project)).toThrow(/Conflicting/)
  flow.match='first'
  const sheet=print(project)[0]!
  expect(sheet.items[1]?.record.decisions).toEqual([0,2])
  expect(sheet.items[1]?.width).toBe(200)
  const {pages}=await composePageLayout(project,'body')
  expect(pages.length).toBe(2)
  delete project.layout.reports.note
  expect(()=>validatePageLayout(project)).toThrow(/Unknown/)
})
it('numbers group and page totals independently',()=>{
  const p=menu(4,{groups:[{field:'category',header:'note',footer:'note'}],sum:['price'],pageFields:['category'],total:'note'})
  p.layout.patterns.pattern1!.master.rows=6
  const sheets=print(p)
  expect(sheets[0]!.items[0]!.record.values.group).toMatchObject({count:3,sum:{price:27}})
  expect(sheets[0]!.items[0]!.record.values.folio).toMatchObject({count:4,sum:{price:34}})
  const items=sheets.flatMap(p=>p.items)
  expect(items[items.length-1]!.record.values.group).toEqual({count:4,sum:{price:34}})
})
it('rejects a span that cannot fit on an empty sheet',()=>{
  const p=menu(1,{details:[{when:{expression:'true'},placement:{columnSpan:4}}]})
  expect(()=>print(p)).toThrow(/Span/)
})
it('covers side breaks, decisions for remaining cells and signature padding',()=>{
  const p=menu(4,{multiple:4,details:[
    {when:{expression:'field.id === 2'},placement:{breakBefore:'recto'}},
    {when:{expression:'freeCells === 1'},report:'note'},
  ]})
  const sheets=print(p)
  expect(sheets.map(p=>p.items.length)).toEqual([1,0,3,0])
  expect(sheets[2]!.items[2]!.record.report).toBe('note')
})

it('keeps independent notes off parity blanks even when listed first',()=>{
  const p=menu(3,{details:[{when:{expression:'position === 1'},placement:{breakBefore:'verso'}}]})
  const pattern=areas(3,true)
  pattern.areas!.reverse()
  p.layout.patterns.pattern1=pattern
  const section=p.layout.sections[0] as LayoutPatternSection
  section.areaDataKeys={B:'notes'}
  p.datasets.notes={rows:[{note:'page two'}]}
  const sheets=print(p)
  expect(sheets[0]!.items).toHaveLength(0)
  expect(sheets[1]!.items.map(i=>i.record.values.note).filter(Boolean)).toEqual(['page two'])
})
it('marks continued headings without adding a dish to the page total',()=>{
  const p=menu(3,{groups:[{field:'category',header:'note'}],sum:['price']})
  Object.assign(p.layout.patterns.pattern1!.master,{columns:1,rows:3})
  const sheets=print(p)
  expect(sheets.map(p=>p.items.map(i=>i.record.generated?'heading':i.record.values.id))).toEqual([['heading',1,2],['heading',3]])
  expect(sheets.map(p=>p.items[0]!.record.values.group)).toEqual([false,true].map(continued=>({field:'category',key:'A',depth:0,continued,count:3,sum:{price:27}})))
  expect(sheets[1]!.items[0]!.record.values.folio).toMatchObject({count:1,sum:{price:8}})
})
it('repeats a group header only on a new physical sheet',()=>{
  const p=menu(5,{groups:[{field:'category',header:'note'}]})
  const pattern=areas(2,true)
  pattern.areas![0]!.rows=2
  p.layout.patterns.pattern1=pattern
  const sheets=print(p)
  expect(sheets[0]!.items.filter(i=>i.record.generated)).toHaveLength(1)
  expect(sheets[0]!.items.filter(i=>i.area==='C').map(i=>i.record.values.id)).toEqual([3])
})
it('preserves the file version and groups consecutive headings across breaks',async()=>{
  const p=menu(2,{groups:[{field:'category',header:'note'},{field:'id',header:'note',breakBefore:'page'}]})
  p.layout.patterns.pattern1!.master.rows=4
  const loaded=await openPageLayout(savePageLayout(p))
  expect(loaded.layout.version).toBe(3)
  expect(print(loaded).map(p=>p.items.filter(i=>!i.record.generated).length)).toEqual([1,1])
})
it('fills only the free cells and balances the final column grid',()=>{
  const p=menu(5,{balance:true,fill:'note'})
  Object.assign(p.layout.patterns.pattern1!.master,{order:'column',rows:3})
  const placements=print(p)[0]!.items
  expect(placements.filter(i=>!i.record.generated).map(i=>i.column)).toEqual([0,0,1,1,2])
  expect(new Set(placements.map(i=>i.column+'/'+i.row)).size).toBe(9)
})

it('wraps at the actual spanned width using the same font after a round trip', async () => {
  const p = menu(2, {fitText:{field:'title',fontId:'F',fontSize:12,inset:10,padding:3},details:[
    {when:{expression:'position === 2'},placement:{columnSpan:'all'}},
  ]})
  const grid = p.layout.patterns.pattern1!.master
  grid.rows = 2
  grid.columnWeights = [1, 2, 2]
  for (const r of revisionRecords(p.datasets,'data1')) r.values.title = 'A long sentence that uses multiple lines'
  const font = Font.load(readFileSync('tests/fixtures/fonts/Roboto-Regular.ttf').buffer as ArrayBuffer)
  const data = layoutComposition(await openPageLayout(savePageLayout(p)),{},new Map([['F',new TextMeasurer(font)]])).data
  const [a,b] = paginateComposition(data)[0]!.items
  expect(a!.width).toEqual(60)
  expect(b!.width).toEqual(300)
  expect(a!.height).toBeGreaterThan(b!.height)
  expect(b!.y).toEqual(a!.height)
})

it('reports missing target areas even when the rule never matches',()=>{
  const p=menu(2,{details:[{when:{expression:'false'},area:'unbound',report:'note'}]})
  expect(()=>validatePageLayout(p)).toThrow(/Unknown layout rule area/)
})
it('separates page totals and carries from signature blanks',()=>{
  const p=menu(4,{sum:['price'],multiple:4})
  const pages=print(p)
  expect(pages[0]!.items[0]!.record.values.folio).toMatchObject({isFirst:true,isLast:false,sum:{price:27}})
  expect(pages[1]!.items[0]!.record.values.folio).toMatchObject({isFirst:false,isLast:true,carry:{price:27}})
  expect(pages[2]!.items).toHaveLength(0)
})
it('returns to format 2 after deleting the last conditional section rule',async()=>{
  const p=await openPageLayout(savePageLayout(menu(2,{sum:['price']})))
  delete (p.layout.sections[0] as LayoutPatternSection).rules
  expect((await openPageLayout(savePageLayout(p))).layout.version).toBe(2)
})

it('rejects an inset covering the selected cell but permits wider spans',()=>{
  const flow:LayoutFlow={fitText:{field:'category',fontId:'F',fontSize:12,inset:100}}
  const p=menu(1,flow)
  const font=Font.load(readFileSync('tests/fixtures/fonts/Roboto-Regular.ttf').buffer as ArrayBuffer)
  const fonts=new Map([['F',new TextMeasurer(font)]])
  expect(()=>paginateComposition(layoutComposition(p,{},fonts).data)).toThrow(/measurement at width 100/)
  flow.details=[{when:{expression:'true'},placement:{columnSpan:'all'}}]
  expect(paginateComposition(layoutComposition(p,{},fonts).data)[0]!.items[0]!.width).toBe(300)
})

const font=Font.load(readFileSync('tests/fixtures/fonts/Roboto-Regular.ttf').buffer as ArrayBuffer)
const fonts=new Map([['F',new TextMeasurer(font)]])
const paper={size:'custom',width:100,height:120,marginLeft:0,marginTop:0,marginBottom:0,marginRight:0}
const style={fontFamily:'F',fontSize:12}
function measured(maximum:number) {
  const p=menu(4,{fitReports:[{report:'card',maximum,letter:0.4,line:1,size:2}]})
  p.layout.patterns.pattern1!.reports={detail:'card'}
  p.layout.patterns.pattern1!.master.rows=3
  p.layout.reports.card=openReportDocument(JSON.stringify({name:'Card',pageSettings:paper,bands:[{type:'detail',id:'d',height:10,elements:[
    {id:'photo',kind:'image',x:0,y:0,width:20,height:34,source:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='},
    {id:'title',kind:'textField',expression:'field.title',x:24,y:0,width:75,height:10,style},
    {id:'price',kind:'textField',expression:'field.category',x:24,y:12,width:75,height:10,style,positionType:'float'},
  ]}]}))
  for(const row of revisionRecords(p.datasets,'data1')) row.values.title='A long title wrapping in its own column'
  return p
}
it('preserves resolved column spans in measured designs and in generated filler cells', () => {
  const p = measured(145)
  const section = p.layout.sections[0] as LayoutPatternSection
  section.rules!.flow!.details = [{ when: { expression: 'field.id === 1' }, placement: { columnSpan: 'all' } }]
  const project = layoutComposition(p, {}, fonts)
  const pages = paginateComposition(project.data)
  expect(pages[0]!.items.map(i => i.columnSpan)).toEqual([3, 1, 1, 1])
  expect(compositionDefinition(project, 0, pages).items.map(i => i.columnSpan)).toEqual([3, 1, 1, 1])
  const filled = print(menu(1, { fill: 'note' }))[0]!.items
  expect(filled.map(i => [i.record.report, i.columnSpan])).toEqual([[undefined, 1], ['note', 1], ['note', 1]])
})

it('measures the same text, image and floating fields in a sheet and its printed PDF',async()=>{
  const p=await openPageLayout(savePageLayout(measured(145)))
  const view=paginateComposition(layoutComposition(p,{},fonts).data)
  expect(view[0]!.items[0]!.height).toBeGreaterThan(34)
  const result=await composePageLayout(p,'F',{fontMap:fonts})
  const sheets=result.pages.flatMap(x=>x.kind==='pattern'?[x.sheet]:[])
  const positions=(pages:typeof sheets)=>pages.flatMap(s=>s.items.map(({x,y,width,height,record})=>[s.number,x,y,width,height,record.values.id]))
  expect(positions(sheets)).toEqual(positions(view))
  const pdf=renderToPdf(result.document,{fonts:{F:font}})
  expect(getPdfPageCount(pdf)).toBe(view.length)
})
it('uses only explicit reductions and refuses an impossible maximum',async()=>{
  const p=measured(145)
  const original=paginateComposition(layoutComposition(p,{},fonts).data)[0]!.items[0]!.height
  const config=(p.layout.sections[0] as LayoutPatternSection).rules!.flow!.fitReports![0]!
  config.maximum=original-1
  const pages=paginateComposition(layoutComposition(p,{},fonts).data)
  const fit=pages[0]!.items[0]!.record.fit!
  expect(fit.height).toBeLessThanOrEqual(original-1)
  expect(fit.letter+fit.line+fit.size).toBeGreaterThan(0)
  await composePageLayout(p,'F',{fontMap:fonts})
  config.maximum=1
  expect(()=>paginateComposition(layoutComposition(p,{},fonts).data)).toThrow(/Report overflow/)
})
it('rejects incorrect required parameters and keeps zero, false and empty strings',()=>{
  const flow:LayoutFlow={parameterTypes:{price:{type:'number',required:true},flag:{type:'boolean',required:true},label:{type:'string',required:true}}}
  expect(()=>print(menu(2,flow))).toThrow(/parameter/)
  flow.parameters={price:'10',flag:false,label:''}
  expect(()=>print(menu(2,flow))).toThrow(/parameter/)
  flow.parameters.price=0
  expect(print(menu(2,flow))[0]!.items.length).toBe(2)
})
it('retains an edited field during seasonal changes and checks locked positions',async()=>{
  const flow:LayoutFlow={parameters:{season:'A'},filter:{expression:'field.category === param.season'}}
  const p=menu(4,flow)
  const rows=revisionRecords(p.datasets,'data1')
  rows[0]!.locks=[{section:p.layout.sections[0]!.id,page:0,pattern:'pattern1',row:0,column:0}]
  flow.sort=[{field:'id',descending:true}]
  expect(()=>print(p)).toThrow(/Fixed placement conflict/)
  delete rows[0]!.locks
  delete flow.sort
  flow.parameters!.season='B'
  const incoming=rows.map(r=>({...r.values,price:30}))
  const plan=planRevision(p,incoming,{fields:['id'],datasets:['data1'],batch:'a'})
  const changed=plan.apply(plan.changes.map(()=>'accept'))
  expect(print(changed)[0]!.items).toHaveLength(1)
  const saved=await openPageLayout(savePageLayout(changed))
  ;(saved.layout.sections[0] as LayoutPatternSection).rules!.flow!.parameters!.season='A'
  expect(print(saved)[0]!.items.map(i=>i.record.values.price)).toEqual([30,30,30])
})

it('retains linked rows in an editable design when all rows are filtered out', async () => {
  const p = menu(1, { filter: { expression: 'field.price > 5' } })
  const book = layoutComposition(p)
  const first = paginateComposition(book.data)[0]!.items[0]!.record
  const rows = [{ price: 3 }, { price: 5 }]
  const updated = await bindLayoutRows(book, 0, rows, first)
  expect(paginateComposition(updated.data)).toEqual([])
  expect(compositionDefinition(updated, 0).items.map(i => i.record.values)).toEqual(rows)
  const saved = await openPageLayout(savePageLayout(pageLayoutFromComposition(updated, p)))
  expect(print(saved)).toEqual([])
  await expect(composePageLayout(saved, 'F', { fontMap: fonts })).rejects.toThrow(/No pages/)
  await expect(bindLayoutRows(updated, 0, [], first)).rejects.toThrow(/Expected an array of records/)
  delete (saved.layout.sections[0] as LayoutPatternSection).rules!.flow!.filter
  expect(print(saved)[0]!.items.map(i => i.record.values)).toEqual(rows)
})

it('remeasures a longer menu on rebinding and keeps projected values out of the saved rows',async()=>{
  const p=measured(155)
  const book=layoutComposition(p,{},fonts)
  const first=paginateComposition(book.data)[0]!.items[0]!.record
  const rows=Array.from({length:7},(_,id)=>({title:'Dish '+id,category:'Dinner'}))
  const next=await bindLayoutRows(book,0,rows,first,undefined,async changed=>{
    const rebound=pageLayoutFromComposition(changed,p)
    return layoutComposition(rebound,{},fonts)
  })
  expect(paginateComposition(next.data).flatMap(p=>p.items.map(i=>i.record.values))).toEqual(rows)
  const saved=await openPageLayout(savePageLayout(pageLayoutFromComposition(next,p)))
  expect(revisionRecords(saved.datasets,'data1')).toEqual(rows.map(values=>({design:'blank',values})))
  const locked=setLayoutPositionLock(p,paginateComposition(book.data),paginateComposition(book.data)[0]!,0,true)
  const lockedBook=layoutComposition(locked,{},fonts)
  await expect(bindLayoutRows(lockedBook,0,rows,first)).rejects.toThrow(/Release fixed/)
  delete (locked.layout.sections[0] as LayoutPatternSection).rules
  expect(()=>savePageLayout(locked)).toThrow(/Release fixed/)
})

it('measures wide lower cards only at reachable widths and validates the selected span',async()=>{
  const p=menu(5,{fitReports:[{report:'lower',maximum:80}]})
  const pattern=areas(3,true)
  p.layout.patterns.pattern1={...pattern,reports:{areas:{C:{detail:'lower'}}}}
  p.layout.reports.lower=openReportDocument(JSON.stringify({name:'Lower',pageSettings:{...paper,width:150,marginLeft:55,marginRight:55},
    bands:[{type:'detail',id:'d',height:35,elements:[
      {id:'name',kind:'textField',expression:'field.category',x:0,y:0,width:40,height:20,style}]}]}))
  const book=layoutComposition(p,{},fonts)
  expect(book.data.sections[0]!.cells![0]!).toEqual({})
  expect(paginateComposition(book.data)[0]!.items.filter(i=>i.record.report==='lower').map(i=>i.width)).toEqual([150,150])
  expect(Object.keys(book.data.sections[0]!.cells![3]!.lower!)).toEqual(['150'])
  expect(book.data.sections[0]!.cells![0]!).toEqual({})
  const section=p.layout.sections[0] as LayoutPatternSection
  section.rules!.flow!.details=[{area:'A',when:{expression:'true'},report:'lower'}]
  expect(()=>paginateComposition(layoutComposition(p,{},fonts).data)).toThrow(/No horizontal space for report lower at width 100/)
  section.rules!.flow!.details[0]!.placement={columnSpan:'all'}
  expect(paginateComposition(layoutComposition(p,{},fonts).data)[0]!.items[0]!.width).toBe(300)
})

it('prints a text-only dish without evaluating the photo report for that dish',async()=>{
  const p=measured(155)
  const def=p.layout.reports.card!
  if ('path' in def) throw Error()
  const img=def.bands.find(b=>b.type==='detail')!.elements.find(e=>e.kind==='image')!
  const rows=revisionRecords(p.datasets,'data1')
  for (const row of rows.slice(1)) row.values.photo=img.source
  img.source=''
  img.sourceExpression='field.photo'
  const flow=(p.layout.sections[0] as LayoutPatternSection).rules!.flow!
  p.layout.reports.note=openReportDocument(JSON.stringify({name:'Without photo',pageSettings:paper,bands:[
    {type:'detail',id:'d',height:20,elements:[{id:'name',kind:'textField',expression:'field.category',x:0,y:0,width:75,height:20,style}]}
  ]}))
  flow.details=[{when:{field:'photo',op:'missing'},report:'note'}]
  const {pages,document}=await composePageLayout(p,'F',{fontMap:fonts})
  expect(pages.flatMap(p=>p.kind==='pattern'?p.sheet.items.map(i=>i.record.report):[])).toEqual(['note','card','card','card'])
  expect(getPdfPageCount(renderToPdf(document,{fonts:{F:font}}))).toBe(pages.length)
})

it.each(['page === 2','page >= 1','columns === 3','remaining === 1','freeCells === 3'])('measures only the selected report after a page break for %s', async expression=>{
  const p=measured(155)
  p.layout.patterns.pattern1!.master.rows=1
  const def=p.layout.reports.card!
  if ('path' in def) throw Error()
  const img=def.bands.find(b=>b.type==='detail')!.elements.find(e=>e.kind==='image')!
  for (const row of revisionRecords(p.datasets,'data1').slice(0,3)) row.values.photo=img.source
  img.source=''
  img.sourceExpression='field.photo'
  const flow=(p.layout.sections[0] as LayoutPatternSection).rules!.flow!
  p.layout.reports.note=openReportDocument(JSON.stringify({name:'Text',pageSettings:paper,bands:[
    {type:'detail',id:'d',height:20,elements:[{id:'name',kind:'textField',expression:'field.category',x:0,y:0,width:75,height:20,style}]}
  ]}))
  flow.details=[{when:{all:[{field:'photo',op:'missing'},{expression}]},report:'note'}]
  const saved=await openPageLayout(savePageLayout(p))
  const book=structuredClone(await preparePageLayout(saved,{},fonts))
  const {pages,document}=composeLayoutBook(book,'F',{fontMap:fonts})
  expect(pages.flatMap(p=>p.kind==='pattern'?p.sheet.items.map(i=>i.record.report):[])).toEqual(['card','card','card','note'])
  expect(getPdfPageCount(renderToPdf(document,{fonts:{F:font}}))).toBe(2)
  flow.details[0]!.when={expression:'page === 3'}
  await expect(composePageLayout(p,'F',{fontMap:fonts})).rejects.toThrow(/Image source is undefined/)
  revisionRecords(p.datasets,'data1')[3]!.values.photo='missing.png'
  flow.details[0]!.when={expression:'page === 2'}
  await expect(composePageLayout(p,'F',{fontMap:fonts})).resolves.toHaveProperty('pages.length',2)
  const edition=await openPageLayout(savePageLayout(freezeLayout(p,{},{images:{},subreports:{}})))
  await expect(composePageLayout(edition,'F',{fontMap:fonts})).resolves.toHaveProperty('pages.length',2)
  flow.details[0]!.when={expression:'page === 3'}
  await expect(composePageLayout(p,'F',{fontMap:fonts})).rejects.toThrow(/Image not found: missing.png/)
})

it('validates the combined line and type reduction limits before any candidate',()=>{
  const p=measured(155)
  const cfg=(p.layout.sections[0] as LayoutPatternSection).rules!.flow!.fitReports![0]!
  cfg.line=fonts.get('F')!.getLineHeight(12-cfg.size!)
  expect(()=>layoutComposition(p,{},fonts)).toThrow(/Line reduction reaches zero/)
})
it.each(['blank','icon'] as const)('honors the explicit %s image policy and never loads filtered resources',async policy=>{
  const p=measured(155)
  const def=p.layout.reports.card!
  if ('path' in def) throw Error()
  const img=def.bands.find(b=>b.type==='detail')!.elements.find(e=>e.kind==='image')!
  img.sourceExpression='field.file'
  img.onError=policy
  const section=p.layout.sections[0] as LayoutPatternSection
  section.rules!.filter={field:'category',equals:'A'}
  section.rules!.flow!.filter={expression:'field.id > 2'}
  for(const row of revisionRecords(p.datasets,'data1')) row.values.file=String(row.values.id)+'.png'
  const requests:string[]=[]
  const images=await resolveLayoutFitImages(p,{},async(_,ref)=>{ requests.push(ref); return null })
  expect(requests).toEqual(['3.png'])
  const sheets=paginateComposition(layoutComposition(p,{},fonts,images).data)
  expect(sheets[0]!.items.map(i=>i.record.values.id)).toEqual([3])
  const result=await composePageLayout(p,'F',{fontMap:fonts})
  expect(getPdfPageCount(renderToPdf(result.document,{fonts:{F:font}}))).toBe(1)
})

it('resolves a workspace image once, reserves vertical margins, and prints with the measured bounds',async()=>{
  const p=measured(155)
  const def=p.layout.reports.card!
  if ('path' in def) throw Error()
  const img=def.bands.find(b=>b.type==='detail')!.elements.find(e=>e.kind==='image')!
  const uri=img.source
  img.source='photo.png'
  def.pageSettings.marginTop=6
  def.pageSettings.marginBottom=8
  let calls=0
  const images=await resolveLayoutFitImages(p,{},async (id,ref)=>{
    expect([id,ref]).toEqual(['card','photo.png'])
    calls++
    return uri
  })
  expect(calls).toBe(1)
  const page=paginateComposition(layoutComposition(p,{},fonts,images).data)[0]!
  const baseline=paginateComposition(layoutComposition(measured(155),{},fonts).data)[0]!
  expect(page.items[0]!.height).toBeCloseTo(baseline.items[0]!.height+14)
  const result=await composePageLayout(p,'F',{fontMap:fonts,resources:{images:images.card!}})
  expect(getPdfPageCount(renderToPdf(result.document,{fonts:{F:font}}))).toBe(result.pages.length)
  await expect(resolveLayoutFitImages(p,{},async()=>null)).rejects.toThrow(/photo.png/)
})

it('locks one occurrence after a page break, persists and releases it without changing other occurrences',async()=>{
  const p=menu(6,{sort:[{field:'id'}]})
  const sheets=print(p)
  const pinned=setLayoutPositionLock(p,sheets,sheets[1]!,1,true)
  expect(revisionRecords(p.datasets,'data1')[4]!.locks).toBeUndefined()
  const loaded=await openPageLayout(savePageLayout(pinned))
  expect(revisionRecords(loaded.datasets,'data1')[4]!.locks).toHaveLength(1)
  const pages=print(loaded)
  const released=setLayoutPositionLock(loaded,pages,pages[1]!,1,false)
  expect(revisionRecords(released.datasets,'data1')[4]!.locks).toBeUndefined()
  const changes=planRevision(loaded,[{id:1}],{datasets:['data1'],fields:['id'],batch:'delete'})
  expect(()=>changes.apply(changes.changes.map(()=>'accept'))).toThrow(/Release/)
  const section=loaded.layout.sections[0] as LayoutPatternSection
  section.rules!.flow!.filter={field:'id',op:'ne',value:5}
  expect(()=>print(loaded)).toThrow(/fixed record/)
})
it('preserves child order without advancing the independent list twice on spill sheets',()=>{
  const p=menu(2,{sum:['price']})
  const pattern=areas(1,false)
  pattern.areas!.push({id:'C',source:{type:'children',from:'A',field:'parts'},x:0,y:200,width:300,height:100,rows:1,columns:1})
  p.layout.patterns.pattern1=pattern
  const section=p.layout.sections[0] as LayoutPatternSection
  section.areaDataKeys={B:'notes'}
  p.datasets.notes={rows:[{note:1},{note:2},{note:3},{note:4}]}
  const records=revisionRecords(p.datasets,'data1')
  records[0]!.values.parts=[{part:1},{part:2}]
  records[1]!.values.parts=[{part:3}]
  const sheets=print(p)
  expect(sheets.map(s=>s.items.find(i=>i.area==='B')?.record.values.note)).toEqual([1,2,3,4])
  expect(sheets.flatMap(s=>s.items.filter(i=>i.area==='C').map(i=>i.record.values.part))).toEqual([1,2,3])
  expect(sheets.flatMap(s=>s.items.filter(i=>i.area==='A').map(i=>i.record.values.id))).toEqual([1,2])
})

it('recomputes a preceding index and references after filtering and changing the page pattern',()=>{
  const p=menu(5,{filter:{field:'id',op:'ne',value:4},pages:[{when:{expression:'remaining === 1'},pattern:'one'}]})
  p.layout.patterns.one=structuredClone(p.layout.patterns.pattern1!)
  p.layout.patterns.one.master.columns=1
  const section=p.layout.sections[0] as LayoutPatternSection
  p.layout.patterns.pattern1!.reports={detail:'note'}
  p.datasets.empty=[]
  p.layout.sections.unshift({...section,id:'index',dataKey:'empty',rules:{index:'id'}})
  section.rules!.reference={field:'link',target:'id',output:'see'}
  const first=revisionRecords(p.datasets,'data1')[0]!
  first.values.link=5
  const run=()=>paginateLayout({book:layoutComposition(p).data,...layoutSequence(p,{})},()=>0).flatMap(q=>q.kind==='pattern'?[q.sheet]:[])
  const sheets=run()
  expect(sheets[3]!.pattern).toBe('one')
  expect(sheets[2]!.items[0]!.record.values.see).toBe('4')
  first.values.link=4
  expect(run).toThrow(/Unresolved page reference/)
})

it.each([['',3],['\n',4]] as const)('keeps minimum lines within each paragraph with separator %j',async(separator,split)=>{
  const font=Font.load(readFileSync('tests/fixtures/fonts/NotoSansJP-Regular.otf').buffer as ArrayBuffer)
  const fonts=new Map([['F',new TextMeasurer(font)]])
  const p=menu(1,{})
  const lines=['本日','限定','季節','野菜','料理']
  p.layout.reports.body=openReportDocument(JSON.stringify({name:'Text',layoutMode:'flow',pageSettings:{...paper,height:80},
    bands:[{type:'detail',id:'d',height:0,paragraph:{orphans:2,widows:2},elements:[
      {id:'body',kind:'textField',expression:'field.body',x:0,y:0,width:28,height:10,style,lineSpacingType:'fixed',lineSpacingValue:20},
    ]}]}))
  p.layout.sections.push({id:'body',kind:'report',reportId:'body',dataKey:'article'})
  p.datasets.article={rows:[{body:lines.join(separator)}]}
  const {document,pages}=await composePageLayout(await openPageLayout(savePageLayout(p)),'F',{fontMap:fonts})
  expect(pages.map(p=>p.kind)).toEqual(['pattern','report','report'])
  function read(nodes:RenderNode[]):string[] {
    return nodes.flatMap(n=>n.type==='group'?read(n.children):n.type==='text'?[n.text]:[])
  }
  expect(document.pages.slice(1).map(page=>read(page.children))).toEqual([lines.slice(0,split),lines.slice(split)])
  expect(getPdfPageCount(renderToPdf(document,{fonts:{F:font}}))).toBe(3)
})

it('keeps a resized area editable and draws its displaced records only in the continuation', async () => {
  const p = menu(5, { fitReports: [{ report: 'card', maximum: 100 }] })
  p.layout.patterns.pattern1 = { ...areas(3, true), reports: { areas: { A: { detail: 'card' }, C: { detail: 'card' } } } }
  p.layout.reports.card = openReportDocument(JSON.stringify({ name: 'Card', pageSettings: paper,
    bands: [{ type: 'detail', id: 'd', height: 90, elements: [
      { id: 'name', kind: 'textField', expression: 'field.category', x: 0, y: 70, width: 70, height: 20, style },
    ] }] }))
  const section = p.layout.sections[0] as LayoutPatternSection
  section.areaDataKeys = { B: 'notes' }
  p.datasets.notes = { rows: [{ note: 'Independent' }] }
  const before = layoutComposition(p, {}, fonts)
  expect(compositionDefinition(before, 0).items.filter(i => i.area === 'A').map(i => i.record.values.id)).toEqual([1, 2, 3])
  const resized = setLayoutPatternFrame(p, 0, { x: 10, y: 5, width: 270, height: 65 }, 'A')
  const view = layoutComposition(resized, {}, fonts)
  const pages = paginateComposition(view.data)
  const sample = compositionDefinition(view, 0, pages)
  expect(sample).toEqual(compositionDefinition(view, 0))
  expect(sample.items.filter(i => i.area === 'A').map(i => [i.x, i.y, i.width, i.height, i.record.vacant]))
    .toEqual([10, 100, 190].map(x => [x, 5, 90, 65, true]))
  expect(sample.items.find(i => i.area === 'B')!.record.values.note).toBe('Independent')
  const lower = sample.items.filter(i => i.area === 'C')
  expect(lower.map(i => i.record.values.id)).toEqual([1, 2])
  expect(lower[0]!.record).toBe(pages[0]!.items.find(i => i.area === 'C')!.record)
  expect(lower[0]!.record.fit!.height).toBe(lower[0]!.height)
  const book = await materializeComposition(view, view.data, sample)
  const part = compositionPart(sample, book, 'F', { fontMap: fonts })
  expect(createReportBook([part]).pages).toHaveLength(1)
  expect((await composePageLayout(resized, 'F', { fontMap: fonts })).document.pages).toHaveLength(3)
  expect(view.data.sections[0]!.records.every(row => !row.vacant)).toBe(true)
  const bad = { ...sample, items: [{ ...sample.items[0]!, record: view.data.sections[0]!.records[0]! }] }
  expect(() => createReportBook([compositionPart(bad, book, 'F', { fontMap: fonts })])).toThrow(/exceeds fixed box height/)
})

it('uses only the measured section on a shared sheet and restores its own origin', () => {
  const p = measured(145)
  const section = p.layout.sections[0] as LayoutPatternSection
  section.start = 'after'
  section.gap = 7
  p.layout.patterns.before = { ...areas(1, false), areas: undefined, master: { width: 300, height: 300, columns: 1, rows: 10 } }
  p.layout.sections.unshift({ kind: 'pattern', id: 'first', patternId: 'before', dataKey: 'other', furniture: [] })
  p.datasets.other = [{ design: 'blank', values: { id: 99 } }]
  const book = layoutComposition(p, {}, fonts)
  const pages = paginateComposition(book.data)
  const placed = pages[0]!.items.find(i => i.sectionIndex === 1)!
  expect(placed.y).toBe(37)
  const sample = compositionDefinition(book, 1, pages)
  expect(sample.items[0]).toMatchObject({ x: 0, y: 0, record: { values: { id: 1 } } })
  expect(sample.items[0]!.record).toBe(placed.record)
})

it('retains empty measured frames without evaluating an unbound image or using a different master', async () => {
  const p = measured(145)
  const card = p.layout.reports.card!
  if ('path' in card) throw new Error('Expected an embedded card')
  const photo = card.bands.find(b => b.type === 'detail')!.elements.find(e => e.kind === 'image')!
  photo.sourceExpression = 'field.photo'
  p.datasets.data1 = []
  const view = layoutComposition(p, {}, fonts)
  const sample = compositionDefinition(view, 0)
  expect(sample.items).toHaveLength(9)
  expect(sample.items.every(i => i.record.vacant)).toBe(true)
  const book = await materializeComposition(view, view.data, sample)
  const part = compositionPart(sample, book, 'F', { fontMap: fonts })
  expect(createReportBook([part]).pages).toHaveLength(1)
  const changed = await bindLayoutRows(view, 0, [{ title: 'Soup', category: 'Dinner', photo: 'soup.png' }],
    sample.items[0]!.record, undefined, async updated => layoutComposition(pageLayoutFromComposition(updated, p), {}, fonts))
  expect(changed.data.sections[0]!.records[0]).not.toHaveProperty('vacant')
  const alternate = measured(145)
  const section = alternate.layout.sections[0] as LayoutPatternSection
  section.rules!.flow!.pages = [{ when: { expression: 'true' }, pattern: 'other' }]
  alternate.layout.patterns.other = { ...alternate.layout.patterns.pattern1! }
  const other = layoutComposition(alternate, {}, fonts)
  const pages = paginateComposition(other.data)
  expect(pages[0]!.pattern).toBe('other')
  expect(compositionDefinition(other, 0, pages).items.every(i => i.record.vacant)).toBe(true)
})
