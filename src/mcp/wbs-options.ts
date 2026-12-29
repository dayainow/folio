import { earliest, sheetImpact } from './wbs-sheet-impact'
import type { compare, Task } from './wbs-sheet'

type Plan = ReturnType<typeof compare>
export type ProjectSchedule = { assignees?:string[]; today?:string }
type Booking = Pick<Task,'start'|'end'|'owner'>
const day = 86400000
const notice = '이 프로젝트의 미완료 업무 일정만 비교했습니다. 휴가, 다른 프로젝트, 투입 시간과 업무 적합성은 담당자와 확인하세요. 저장된 변경은 없습니다.'

function finish(start:string,span:number) {
  const end = new Date(Date.parse(start)+span)
  return Number.isFinite(end.getTime()) && end.getUTCFullYear()<=9999 ? end.toISOString().slice(0,10) : ''
}

// Calculate only from the caller's current WBS. No model, calendar or write API.
export function scheduleOptions(tasks:Task[], project:ProjectSchedule, id:number, requested?:string, plan?:Plan) {
  const original = tasks.find(task=>task.id===id)
  if (!original) throw Error('프로젝트의 업무 번호를 확인하세요.')
  const stop = (check:string)=>({id,check})
  if (original.progress===null || ['Review','Done'].includes(original.status))
    return stop('상위·검토·완료 업무는 일정 조정 대상에서 제외합니다.')

  const projected = new Map(tasks.map(task=>[task.id,task]))
  const bookings:Booking[] = []
  const unknown = new Set<number>()
  if (plan) {
    for (const change of plan.changes) {
      if (change.id) projected.set(change.id,{...projected.get(change.id)!,...change})
      else if (change.owner) bookings.push({owner:change.owner,start:change.start??'',end:change.end??''})
    }
    for (const item of sheetImpact(plan,tasks)) {
      if (item.check) unknown.add(item.id)
      else projected.set(item.id,{...projected.get(item.id)!,start:item.estimatedStart!,end:item.estimatedEnd!})
    }
  }
  const task = projected.get(id)!
  if (unknown.has(id)) return stop('선행 연결과 대기일을 확인한 뒤 다시 비교하세요.')
  const originalStart = Date.parse(original.start)
  const span = Date.parse(task.end)-Date.parse(task.start)
  if (!Number.isFinite(span) || span<0) return stop('업무의 시작일과 종료일을 먼저 확인하세요.')

  // Do not recommend a date that depends on the task itself.
  const upstream = new Set(task.predecessors)
  for (const parent of upstream) {
    if (parent===id) return stop('선행 업무의 순환 연결을 먼저 확인하세요.')
    for (const ancestor of projected.get(parent)?.predecessors??[]) upstream.add(ancestor)
  }
  let start = [task.start,requested??'',project.today??''].sort().at(-1)!
  for (const prior of task.predecessors??[]) {
    const predecessor = projected.get(prior)
    const lag = task.predecessorLagDays?.[prior]
    const bound = predecessor?.end && lag!==undefined ? earliest(predecessor.end,lag) : ''
    if (!bound || unknown.has(prior)) return stop('선행 업무의 종료일과 대기일을 확인하세요.')
    if (bound>start) start=bound
  }
  const weekday = new Date(start).getUTCDay()
  if (weekday===0 || weekday===6) start=earliest(start,0)
  if (!start || !finish(start,span)) return stop('계산 가능한 날짜 범위를 확인하세요.')

  for (const other of projected.values()) {
    if (other.id===id || other.status==='Done' || other.progress===null) continue
    bookings.push(unknown.has(other.id) ? {owner:other.owner,start:'',end:''} : other)
  }
  const byOwner = new Map<string,Booking[]>()
  for (const booking of bookings) {
    if (!booking.owner) continue
    if (!byOwner.has(booking.owner)) byOwner.set(booking.owner,[])
    byOwner.get(booking.owner)!.push(booking)
  }
  function load(owner:string,from:string,to:string) {
    let overlaps=0,undated=0
    for (const job of byOwner.get(owner)??[]) {
      if (!job.start || !job.end || job.start>job.end) undated++
      else if (job.start<=to && from<=job.end) overlaps++
    }
    return {owner,overlaps,undated}
  }
  function scenario(from:string) {
    const end=finish(from,span)
    const extra=sheetImpact({changes:[{id,start:from,end}],sourceRows:[1]},[...projected.values()])
    return {start:from,end,daysFromOriginal:Number.isFinite(originalStart)?(Date.parse(from)-originalStart)/day:null,
      furtherDelays:extra.filter(item=>!item.check).length,
      needsCheck:extra.filter(item=>item.check).length}
  }
  const earliestSlot=scenario(start)
  const current=load(task.owner,start,earliestSlot.end)
  const members=new Set(project.assignees??[])
  const canKeep=!!task.owner && members.has(task.owner) && task.owner!==task.reviewer
  // Search a bounded period and retain the calendar span. A handoff cannot
  // circumvent a dependency, even when a teammate has an empty schedule.
  let keepOwner
  if (canKeep) {
    let from=start
    for (let i=0; i<30 && from; i++,from=earliest(from,0)) {
      const end=finish(from,span)
      if (!end) break
      if (load(task.owner,from,end).overlaps===0) {
        keepOwner=from===start ? earliestSlot : scenario(from)
        break
      }
    }
  }
  const candidates=[...members]
    .filter(owner=>owner && owner!==task.owner && owner!==task.reviewer)
    .map(owner=>load(owner,start,earliestSlot.end))
    .filter(item=>item.overlaps===0)
    .sort((a,b)=>a.undated-b.undated || a.owner.localeCompare(b.owner,'ko'))
    .slice(0,2)
  const advice=keepOwner && keepOwner.start===start ? '기존 담당자의 일정에 겹치는 업무가 없습니다. 담당자를 유지하는 안부터 확인하세요.'
    : candidates.length ? '가장 이른 시작일을 유지하려면 담당 변경 후보와 먼저 협의하세요.'
    : keepOwner ? '담당자 변경 후보가 없어 기존 담당자의 다음 빈 일정을 확인하세요.'
    : '겹치는 업무의 우선순위와 배정 가능한 인원을 팀에서 확인하세요.'
  return {id,title:task.title,original:{owner:original.owner,start:original.start,end:original.end},
    advice,earliestSlot,current,keepOwner:keepOwner??null,
    ...(!keepOwner && {keepReason:canKeep?'다음 30개 평일에 겹치지 않는 시작일이 없습니다.':'기존 담당자의 배정 자격을 확인하세요.'}),
    handoff:{start,end:earliestSlot.end,candidates},
    ...(!candidates.length && {handoffReason:'기록된 일정이 겹치지 않는 다른 배정 후보가 없습니다.'}),
    ...(task.status==='Blocked' && {blocker:'차단 사유를 먼저 확인하세요.'}),note:notice}
}
