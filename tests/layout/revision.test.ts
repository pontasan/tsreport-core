import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { commonReportFields, packAssets, freezeLayout, resolveLayoutReports, Font, TextMeasurer, preflight, layoutGrid, layoutInspection, paginateLayout, layoutSequence, openReportDocument, emptyLayout, pageLayoutFromComposition, planRevision, savePageLayout, openPageLayout, revisionRecords, layoutComposition, paginateComposition } from '../../src/node.js'

function sample() {
  const project = pageLayoutFromComposition(emptyLayout(200, 200, 2, 2))
  project.datasets.data1 = [
    { design: 'blank', values: { id: 'p1', price: 20, note: 'theme' } },
    { design: 'blank', values: { id: 'p2', price: 15 } },
  ]
  project.datasets.other = { rows: [{ id: 'p1', price: 20 }, { id: 'p1', price: 20 }] }
  return project
}
const options = { fields: ['id'], datasets: ['data1','other'], batch: 'one' }
const input = [{ id:'p2', price:15 }, { id:'p1', price:30 }]
it('updates three placements, preserves IDs on reorder and round-trips accepted values',async () => {
  const plan = planRevision(sample(),input,{...options,reorder:true})
  expect(plan.changes.map(c=>c.kind)).toEqual(['change','move','change','change'])
  const saved = await openPageLayout(savePageLayout(plan.apply(plan.changes.map(()=>'accept'))))
  const listing = revisionRecords(saved.datasets,'data1')[1]!
  expect(listing.values).toEqual({ id:'p1', price:30, note:'theme' })
  expect(listing.revision!.id).toBe('one-1')
  expect(planRevision(saved,input,options).changes).toEqual([])
  listing.values.price=44
  const next=planRevision(saved,[input[0]!,{id:'p1',price:35}],options)
  expect(next.changes.map(c=>c.kind)).toEqual(['conflict','change','change'])
  const resolved=next.apply(['keep','defer','accept'])
  expect(revisionRecords(resolved.datasets,'other').map(r=>r.values.price)).toEqual([30,35])
  expect(revisionRecords(resolved.datasets,'data1')[1]!.values.price).toBe(44)
  expect(planRevision(resolved,[input[0]!,{id:'p1',price:35}],options).changes).toHaveLength(1)
})
it('accepts withdrawals, empty lists, new products and explicit gaps',()=>{
  const initial=sample()
  expect(()=>planRevision(initial,[{id:'p3'}],{...options,appendTo:'data1'})).toThrow(/shared report/)
  initial.layout.reports.example=openReportDocument(JSON.stringify({name:'Example',bands:[{id:'detail',type:'detail',height:40,elements:[]}]}))
  initial.layout.patterns.pattern1!.reports={detail:'example'}
  const plan=planRevision(initial,[{id:'p3',price:42}],{...options,appendTo:'data1'})
  const next=plan.apply(['vacate','accept','accept','accept','accept'])
  const page=paginateComposition(layoutComposition(next).data)[0]!
  expect(page.items[0]!.record.vacant).toBe(true)
  expect(page.items[1]!.record.values.id).toBe('p3')
  expect(planRevision(next,[],options).changes).toHaveLength(1)
})
it('rejects ambiguous source keys and keeps manual headings',()=>{
  expect(()=>planRevision(sample(),[input[0]!,input[0]!],options)).toThrow(/Duplicate/)
  expect(()=>planRevision(sample(),[{}],options)).toThrow(/key/)
  const project=sample()
  revisionRecords(project.datasets,'data1').unshift({design:'blank',heading:true,values:{title:'hello'}})
  const next=planRevision(project,input,options).apply(['accept','accept','accept'])
  expect(revisionRecords(next.datasets,'data1')[0]!.heading).toBe(true)
})

it('preserves listing IDs, keeps deferred withdrawals in place and drops empty headings',()=>{
  const original=sample()
  const rows=revisionRecords(original.datasets,'data1')
  rows.splice(1,0,{design:'blank',values:{id:'removed'}})
  rows.push({heading:true,design:'blank',values:{}},{design:'blank',values:{id:'last'}})
  const plan=planRevision(original,input,{...options,reorder:true})
  expect(plan.changes[0]!.listingId).toEqual('one-1')
  const result=plan.apply(plan.changes.map(c=>c.key==='["removed"]'?'defer':'accept'))
  expect(revisionRecords(result.datasets,'data1').map(r=>r.values.id)).toEqual(['p2','removed','p1'])
  revisionRecords(result.datasets,'data1').push({design:'blank',values:{id:'extra'}})
  const again=planRevision(result,input,options)
  expect(again.apply(again.changes.map(()=>'defer'))).toBeDefined()
})

it('flows measured lines, groups and variants without changing the source records',()=>{
  const project=sample()
  const section=project.layout.sections[0]!
  if(section.kind!=='pattern') throw Error()
  const pattern=project.layout.patterns.pattern1!
  const detail=openReportDocument(JSON.stringify({name:'Shared',bands:[{id:'d',type:'detail',height:15,elements:[]}]}))
  project.layout.reports.detail=detail
  pattern.reports={detail:'detail',heading:'detail'}
  pattern.master.rows=4
  project.layout.patterns.large={...pattern}
  const rows=revisionRecords(project.datasets,'data1')
  rows[0]!.values.points=78
  rows[1]!.values.points=26
  rows[0]!.values.text='a\nb\nc'
  rows[1]!.values.text='d'
  const rule={when:{field:'id',equals:'p1'},pattern:'large',placement:{columnSpan:2}}
  section.rules={sort:{field:'price'},height:{field:'points'},required:['cost'],images:['image'],
    variants:[rule,{when:{field:'id',equals:'p2'},pattern:'pattern1'}]}
  const run=()=>paginateLayout({book:layoutComposition(project).data,...layoutSequence(project,{})},()=>0)
  const pages=run()
  const page=pages[0]!
  if(page.kind!=='pattern') throw Error()
  expect(page.sheet.items.map(i=>[i.y,i.height,i.record.values.id])).toEqual([[0,26,'p2'],[26,78,'p1']])
  expect(page.sheet.items[1]!.pattern).toBe('large')
  expect(layoutInspection(pages,layoutComposition(project).data.sections).issues.map(i=>i.code)).toEqual(['missing-value','missing-image','missing-value','missing-image'])
  expect(rows[0]!.values.id).toBe('p1')
  section.rules.group={field:'id',height:30}
  expect(run()).toHaveLength(1)
  section.rules.variants!.push(rule)
  expect(run).toThrow(/one matching/)
  section.rules.variants=[rule]
  expect(run).toThrow(/one matching/)
  section.rules.variants=undefined
  rows[0]!.values.points=210
  expect(run).toThrow()
})
it('resolves a preceding index and page references again after repagination',()=>{
  const project=sample()
  const section=project.layout.sections[0]!
  if(section.kind!=='pattern') throw Error()
  project.datasets.empty=[]
  project.layout.reports.detail=openReportDocument(JSON.stringify({name:'Index',bands:[{id:'d',type:'detail',height:15,elements:[]}]}))
  project.layout.patterns.pattern1!.reports={detail:'detail'}
  project.layout.sections.unshift({...section,id:'index',dataKey:'empty',rules:{index:'id'}})
  revisionRecords(project.datasets,'data1')[0]!.values.link='p2'
  section.rules={reference:{field:'link',target:'id',output:'see'}}
  const run=()=>paginateLayout({book:layoutComposition(project).data,...layoutSequence(project,{})},()=>0)
    .flatMap(p=>p.kind==='pattern'?p.sheet.items.map(i=>i.record.values):[])
  expect(run().map(r=>r.pages??r.see)).toEqual(['2','2','2',undefined])
  project.layout.patterns.pattern1!.master.columns=1
  project.layout.patterns.pattern1!.master.rows=1
  expect(run().map(r=>r.pages??r.see)).toEqual(['3','4','4',undefined])
})

it('measures cells at the actual width and carries taller tracks to the next page',()=>{
  const pages=layoutGrid([20,30,70,20,40],{
    master:{width:100,height:100,columns:2,rows:5},rowSizing:'content',pagination:'compact',
    measureHeight(value,width){ expect(width).toBe(50);return value },
  })
  expect(pages.map(p=>p.items.map(i=>[i.y,i.height]))).toEqual([[[0,30],[0,30],[30,70],[30,70]],[[0,40]]])
})

it('uses actual font shaping to wrap a continuous line before allocating the row',()=>{
  const font=Font.load(readFileSync('tests/fixtures/fonts/Roboto-Regular.ttf').buffer as ArrayBuffer)
  const project=sample()
  const section=project.layout.sections[0]!
  if(section.kind!=='pattern') throw Error()
  section.rules={height:{field:'id',text:{fontId:'F',width:35,fontSize:11}}}
  revisionRecords(project.datasets,'data1')[0]!.values.id='wrapping without explicit breaks'
  const data=layoutComposition(project,{},new Map([['F',new TextMeasurer(font)]])).data
  const page=paginateComposition(data)[0]!
  expect(page.items[0]!.height).toBeGreaterThan(35)
  expect(page.items[1]!.height).toBe(page.items[0]!.height)
  const issues=preflight({pages:[{width:120,height:100,children:[
    {type:'image',imageId:'unknown',x:-3,y:0,width:10,height:10},
    {type:'text',x:0,y:20,fontId:'F',fontSize:12,text:'abcd',color:'#000',writingMode:'vertical-rl',inlineHeight:12}
  ]}]},{fontMap:new Map([['F',new TextMeasurer(font)]]),placements:[[{item:2,x:0,y:0,width:80,height:100,listing:'item'}]]})
  expect(issues).toContainEqual(expect.objectContaining({code:'missing-image',listing:'item'}))
  expect(issues).toContainEqual(expect.objectContaining({code:'text-overflow',listing:'item'}))
})

it('reopens pinned reports, data and binary images without reopening mutable sources',async()=>{
  const project=sample()
  project.layout.patterns.pattern1!.reports={detail:'external'}
  project.layout.reports.external={workspace:'a',path:'original.report'}
  const template=openReportDocument(JSON.stringify({name:'Captured',bands:[{id:'d',type:'detail',height:15,elements:[]}]}))
  const snapshot=freezeLayout(project,{external:{template,data:{rows:[{price:32}]}}},
    {images:{picture:new Uint8Array([1,2,3])},subreports:{}})
  const saved=await openPageLayout(savePageLayout(snapshot))
  const reports=await resolveLayoutReports(saved,()=>{throw Error('Unexpected external access')})
  expect(reports.external!.data.rows[0]!.price).toBe(32)
  expect(saved.layout.snapshot!.images.picture).toEqual(new Uint8Array([1,2,3]))
  expect(project.layout.snapshot).toBeUndefined()
  saved.layout.reports.external={workspace:'b',path:'original.report'}
  await expect(resolveLayoutReports(saved)).rejects.toThrow(/changed/)
})

it('promotes only matching imported fields within an explicit geometric tolerance',async()=>{
  const project=emptyLayout(200,200,2,1)
  const design=(x:number)=>({styles:[],fields:{0:'title'},elements:[{type:'staticText' as const,x,y:0,width:50,height:15,text:'sample'}]})
  project.assets=[await packAssets({images:{},designs:{'0_a':design(4),'0_b':design(4.5)}})]
  project.data.sections[0]!.records=['0_a','0_b'].map(design=>({design,values:{title:'title'}}))
  expect((await commonReportFields(project,'pattern1')).excluded).toEqual(['title'])
  const result=await commonReportFields(project,'pattern1',undefined,0.5)
  expect(result.fields.map(f=>f.name)).toEqual(['title'])
  expect(result.differences.get('title')).toBe(.5)
})
it('measures generated references after resolving them and excludes filtered references',()=>{
  const font=Font.load(readFileSync('tests/fixtures/fonts/Roboto-Regular.ttf').buffer as ArrayBuffer)
  const metrics=new Map([['F',new TextMeasurer(font)]])
  const project=sample()
  const section=project.layout.sections[0]!
  if(section.kind!=='pattern') throw Error()
  const rows=revisionRecords(project.datasets,'data1')
  rows[0]!.values.link='p1'
  rows[1]!.values.link='removed'
  section.rules={filter:{field:'id',equals:'p1'},reference:{field:'link',target:'id',output:'see'},
    height:{field:'see',text:{fontId:'F',width:20,fontSize:10}}}
  const pages=paginateLayout({book:layoutComposition(project,{},metrics).data,...layoutSequence(project,{})},()=>0,undefined,metrics)
  const page=pages[0]!
  if(page.kind!=='pattern') throw Error()
  expect(page.sheet.items[0]!.record.values.see).toBe('1')
  expect(page.sheet.items[0]!.record.sourceValues).toBe(rows[0]!.values)
})
