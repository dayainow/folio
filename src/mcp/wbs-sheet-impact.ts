import type { compare, Task } from './wbs-sheet'

const day = 86_400_000
type Plan = Pick<ReturnType<typeof compare>,'changes'|'sourceRows'>
type Cause = { sourceRow:number; via:number }
type Affected = {
  id:number; title:string; owner:string; start:string; end:string
  previousOwner?:string
  sourceRow?:number; via?:number
  estimatedStart?:string; estimatedEnd?:string; delayDays?:number
  check?:string
}
const note = '후속 일정은 시트 변경을 가정한 예상입니다. 예상 날짜는 승인 요청에 자동으로 추가되지 않습니다.'

function iso(ms:number) {
  if (!Number.isFinite(ms)) return ''
  const date = new Date(ms)
  return date.getUTCFullYear() <= 9999 ? date.toISOString().slice(0,10) : ''
}

// First weekday after the finish, plus the link's extra working days.
// Keep the task's calendar span when projecting its new end.
export function earliest(end:string, lag:number) {
  if (!end || !Number.isSafeInteger(lag) || lag < 0) return ''
  const next = new Date(Date.parse(end) + day)
  const weekday = next.getUTCDay()
  const weekend = weekday === 0 ? 1 : weekday === 6 ? 2 : 0
  const weeks = Math.floor(((weekend ? 0 : weekday - 1) + lag) / 5)
  return iso(next.getTime() + (weekend + lag + 2 * weeks) * day)
}

export function sheetImpact(plan:Plan, tasks:Task[]) {
  const original = new Map(tasks.map(task => [task.id, task]))
  const proposed = new Map(original)
  const delayed = new Map<number,number>() // WBS task -> originating sheet row
  for (const [index,change] of plan.changes.entries()) {
    if (!change.id) continue // New sheet tasks have no dependency links yet.
    const task = original.get(change.id)!
    proposed.set(task.id, {...task,...change})
    if (change.end && (!task.end || change.end > task.end)) delayed.set(task.id,plan.sourceRows[index])
  }

  const following = new Map<number,number[]>()
  for (const task of tasks) {
    if (task.status === 'Done') continue
    for (const id of new Set(task.predecessors)) {
      if (!following.has(id)) following.set(id,[])
      following.get(id)!.push(task.id)
    }
  }

  // Settle every upstream path before considering a shared successor. An
  // unaffected branch can still impose the latest start at a join.
  const reachable = new Set(delayed.keys())
  for (const id of reachable) {
    for (const child of following.get(id) ?? []) reachable.add(child)
  }
  const degree = new Map<number,number>()
  const queue:number[] = []
  for (const id of reachable) {
    const incoming = [...new Set(proposed.get(id)!.predecessors)].filter(p => reachable.has(p))
    if (incoming.length) degree.set(id,incoming.length)
    else queue.push(id)
  }

  const result:Affected[] = []
  const uncertain = new Set<number>()
  function describe(task:Task) {
    const {id,title,owner,start,end} = task
    const previous = original.get(id)!.owner
    return {id,title,owner,start,end,...(previous !== owner && {previousOwner:previous})}
  }
  for (const id of queue) {
    const task = proposed.get(id)!
    let required = ''
    let drivingDate = ''
    let cause:Cause | undefined
    let missing = ''
    for (const prior of task.predecessors ?? []) {
      const lag = task.predecessorLagDays?.[prior]
      const end = proposed.get(prior)?.end ?? ''
      const date = lag === undefined ? '' : earliest(end,lag)
      const sourceRow = delayed.get(prior)
      if (!date || uncertain.has(prior)) {
        missing = lag === undefined ? '선행 업무 대기일 확인 필요' : '선행 일정 확인 필요'
        if (sourceRow && !cause) cause = {sourceRow,via:prior}
        continue
      }
      if (date > required) required = date
      const old = original.get(prior)?.end
      if (sourceRow && date > (task.start || '') && date > drivingDate &&
          (!old || date > earliest(old,lag!))) {
        cause = {sourceRow,via:prior}
        drivingDate = date
      }
    }
    if (cause) {
      const span = Date.parse(task.end) - Date.parse(task.start)
      const end = span >= 0 && required ? iso(Date.parse(required) + span) : ''
      const item = {...describe(task),...cause}
      if (missing || !end) {
        result.push({...item,check:missing || '후속 업무 시작일과 종료일 확인 필요'})
        uncertain.add(id)
      } else {
        result.push({...item,estimatedStart:required,estimatedEnd:end,
          delayDays:(Date.parse(required)-Date.parse(task.start))/day})
        proposed.set(id,{...task,start:required,end})
        delayed.set(id,cause.sourceRow)
      }
    }
    for (const child of following.get(id) ?? []) {
      const left = degree.get(child)! - 1
      if (left) degree.set(child,left)
      else {
        degree.delete(child)
        queue.push(child)
      }
    }
  }
  for (const id of degree.keys()) {
    result.push({...describe(proposed.get(id)!),check:'선행 업무 순환 연결 확인 필요'})
  }
  return result.sort((a,b) => (b.delayDays ?? 0) - (a.delayDays ?? 0) || a.id-b.id)
}

export function impactPage(impact:Affected[], offset=0, limit=5) {
  const items = impact.slice(offset,offset+limit)
  const needsCheck = impact.filter(item => item.check).length
  return {matched:impact.length,delayed:impact.length-needsCheck,needsCheck,
    owners:new Set(impact.map(item=>item.owner).filter(Boolean)).size,
    items,nextOffset:offset+items.length < impact.length ? offset+items.length : null,
    ...(impact.length && {note})}
}
