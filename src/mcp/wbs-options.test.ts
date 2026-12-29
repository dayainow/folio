// @vitest-environment node
import { expect, it } from 'vitest'
import { scheduleOptions } from './wbs-options'
import type { Task } from './wbs-sheet'

const project={today:'2027-01-04',assignees:['Lee','Kim','Park','Han']}
const task:Task={id:1,title:'검수',owner:'Lee',start:'2027-01-08',end:'2027-01-09',progress:0,
  version:1,status:'Backlog',reviewer:'Park',predecessors:[2],predecessorLagDays:{2:1}}
const prior:Task={id:2,title:'개발',owner:'Kim',start:'2027-01-04',end:'2027-01-08',progress:20,
  version:1,status:'In Progress'}
const busy:Task={...prior,id:3,title:'교육',owner:'Lee',start:'2027-01-12',end:'2027-01-15'}

it('respects the handoff, compares overlap-free windows and recalculates further slips',()=>{
  const successor={...prior,id:4,start:'2027-01-14',end:'2027-01-14',predecessors:[1],predecessorLagDays:{1:0}}
  const tasks=[task,prior,busy,successor,{...busy,id:5,owner:'Han'}]
  const before=structuredClone(tasks)
  expect(scheduleOptions(tasks,project,1)).toMatchObject({
    earliestSlot:{start:'2027-01-12',end:'2027-01-13',furtherDelays:0},
    current:{owner:'Lee',overlaps:1},
    keepOwner:{start:'2027-01-18',end:'2027-01-19',furtherDelays:1},
    handoff:{start:'2027-01-12',end:'2027-01-13',candidates:[{owner:'Kim',undated:0}]},
  })
  expect(tasks).toEqual(before)
})

it('does not treat incomplete bookings as confirmed availability',()=>{
  const tasks=[task,prior,{...busy,id:4,owner:'Han',start:'',end:''},
    {...busy,id:5,owner:'Kim',status:'Done'},{...busy,id:6,owner:'Lee',progress:null}]
  expect(scheduleOptions(tasks,project,1,'2027-01-16')).toMatchObject({
    current:{overlaps:0},keepOwner:{start:'2027-01-18'},
    handoff:{candidates:[{owner:'Kim',undated:0},{owner:'Han',undated:1}]},
  })
})

it('requires usable dates and known lag, and excludes protected work',()=>{
  for (const edit of [{status:'Done'},{status:'Review'},{progress:null},{start:''},{predecessorLagDays:undefined}]) {
    const result=scheduleOptions([{...task,...edit},prior],project,1)
    expect(result).toHaveProperty('check')
    expect(result).not.toHaveProperty('handoff')
  }
  expect(scheduleOptions([task,{...prior,predecessors:[1]}],project,1)).toMatchObject({check:expect.stringContaining('순환')})
  expect(()=>scheduleOptions([],project,1)).toThrow('번호')
})

it('bounds the search and never fills in missing eligibility with arbitrary owners',()=>{
  const long={...busy,end:'2027-06-01'}
  expect(scheduleOptions([task,prior,long],{assignees:['Lee','Park']},1)).toMatchObject({
    keepOwner:null,keepReason:expect.stringContaining('30'),handoff:{candidates:[]},
  })
  expect(scheduleOptions([task,prior],{assignees:[]},1)).toMatchObject({keepOwner:null,handoff:{candidates:[]}})
})
