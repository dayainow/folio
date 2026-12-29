// @vitest-environment node
import { expect, it } from 'vitest'
import { compare, type Task } from './wbs-sheet'
import { sheetImpact, impactPage } from './wbs-sheet-impact'

function work(id:number,start:string,end:string,links:Record<string,number>={}):Task {
  return {id,version:1,title:'T'+id,owner:id===1?'Lee':'Kim',start,end,
    progress:0,status:'Backlog',predecessors:Object.keys(links).map(Number),predecessorLagDays:links}
}
const root=work(1,'2027-01-04','2027-01-06')
const child=work(2,'2027-01-07','2027-01-08',{1:0})
function project(tasks:Task[],edits:string[][]=[['1','T1','','2027-01-08']]){
  const rows=[['Folio ID','업무명','시작일','종료일','담당자'],...edits]
    .map(row=>row.map(formattedValue=>({formattedValue})))
  return sheetImpact(compare({title:'WBS',rows},tasks,'plan'),tasks)
}

it('moves Friday handoffs to Monday, keeps calendar span and follows subsequent links',()=>{
  const next=work(3,'2027-01-11','2027-01-11',{2:1})
  const impact=project([next,child,root])
  expect(impact).toMatchObject([
    {id:2,owner:'Kim',sourceRow:2,via:1,estimatedStart:'2027-01-11',estimatedEnd:'2027-01-12',delayDays:4},
    {id:3,owner:'Kim',sourceRow:2,via:2,estimatedStart:'2027-01-14',estimatedEnd:'2027-01-14',delayDays:3},
  ])
  expect(impactPage(impact)).toMatchObject({matched:2,delayed:2,needsCheck:0,owners:1})
  expect(child.start).toBe('2027-01-07')
})

it('waits for both branches and a separate prerequisite, reporting a join only once',()=>{
  const right=work(3,'2027-01-07','2027-01-09',{1:0})
  const other=work(4,'2027-01-04','2027-01-06')
  const join=work(5,'2027-01-11','2027-01-12',{2:0,3:0,4:0})
  const impact=project([join,right,root,other,child],[
    ['1','T1','','2027-01-08'],['4','T4','','2027-01-15'],['5','T5','','','Park'],
  ])
  expect(impact.filter(item=>item.id===5)).toEqual([expect.objectContaining({
    owner:'Park',previousOwner:'Kim',via:4,sourceRow:3,estimatedStart:'2027-01-18',delayDays:7,
  })])
  expect(impactPage(impact).owners).toBe(2)
})

it('respects slack, completed branches and a successor already moved in the same proposal',()=>{
  expect(project([root,{...child,status:'Done'},work(3,'2027-01-11','2027-01-12',{1:0})])).toEqual([])
  expect(project([root,child],[['1','T1','','2027-01-08'],['2','T2','2027-01-12','2027-01-13']])).toEqual([])
  expect(project([root,child],[['1','T1','','2027-01-05']])).toEqual([])
  expect(project([{...root,end:'2027-01-08'},child],[['1','T1','','2027-01-10']])).toEqual([])
})

it('requests review for missing dates, unknown lag, cycles and an undated second prerequisite',()=>{
  for(const tasks of [
    [root,{...child,start:'',end:''}],
    [root,{...child,predecessorLagDays:undefined}],
    [root,work(2,'2027-01-07','2027-01-08',{1:0,3:0}),work(3,'','')],
  ]){
    const impact=project(tasks)
    expect(impactPage(impact)).toMatchObject({needsCheck:1,delayed:0})
    expect(impact[0].estimatedStart).toBeUndefined()
  }
  const cycle=project([{...root,predecessors:[2],predecessorLagDays:{2:0}},child])
  expect(cycle).toHaveLength(2)
  expect(cycle.every(item=>item.check?.includes('순환'))).toBe(true)
})

it('does not suggest moving a successor when the source row is stale or duplicated',()=>{
  expect(project([root,child],[['1','T1','','2027-01-08'],['1','T1','','2027-01-15']])).toEqual([])
  expect(project([root,child],[['1','other title','','2027-01-08']])).toEqual([])
})

it('shows a bounded, deterministic impact list even with more than 30 successors',()=>{
  const tasks=Array.from({length:34},(_,index)=>work(index+2,'2027-01-07','2027-01-08',{1:0}))
  const impact=project([root,...tasks.reverse()])
  expect(impactPage(impact)).toMatchObject({matched:34,nextOffset:5,owners:1})
  expect(impactPage(impact,0,30).nextOffset).toBe(30)
  expect(impactPage(impact,30,30).items.map(item=>item.id)).toEqual([32,33,34,35])
  expect(impactPage(impact,30,30).nextOffset).toBeNull()
})
