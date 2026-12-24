'use client'

/**
 * P67 — AI 도구 패널 (자동완성 · 편집 · 분석 · 의미검색)
 */
import { useCallback, useId, useMemo, useState } from 'react'
import { Sparkles, Loader2, X, Wand2, Search, BarChart3, ListChecks, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { csrfHeaders } from '@/lib/csrf'
import { loadJournals } from '@/lib/journal'
import { loadDocs } from '@/lib/docs'
import { loadTasks, loadTasksWithFallback, saveTasksWithFallback } from '@/lib/board'
import {
  recommendRelated,
  semanticSearchLocal,
  type SemanticDoc,
  type SemanticHit,
} from '@/lib/ai-semantic'
import { cn } from '@/lib/utils'
import { advancedSearchAll } from '@/lib/search'
import type { GroundedAnswer, GroundingSource } from '@/lib/ai-grounded'
import { sourceSystemLabel } from '@/lib/provenance'
import { extractActionItemsLocal, proposalsToTasks, type ActionProposal, type ActionExtractionResult } from '@/lib/ai-action-items'

type Tab = 'assist' | 'edit' | 'search' | 'actions' | 'analyze'

function collectDocs(): SemanticDoc[] {
  const journals = loadJournals()
  const docs = loadDocs()
  const tasks = loadTasks()
  const out: SemanticDoc[] = []
  for (const [date, e] of Object.entries(journals)) {
    out.push({
      id: `j:${date}`,
      source: 'journal',
      title: date,
      text: e.content ?? '',
      updatedAt: e.updatedAt,
      tags: e.tags,
    })
  }
  for (const d of docs) {
    out.push({
      id: `d:${d.id}`,
      source: 'doc',
      title: d.title,
      text: d.content ?? '',
      updatedAt: d.updatedAt,
      tags: d.category ? [d.category] : [],
    })
  }
  for (const t of tasks) {
    out.push({
      id: `t:${t.id}`,
      source: 'task',
      title: t.title,
      text: t.description ?? '',
      updatedAt: t.updatedAt,
      tags: t.tags,
    })
  }
  return out
}

export function AiToolsButton({
  getSelection,
  onInsert,
  className,
}: {
  getSelection?: () => string
  onInsert?: (text: string) => void
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const panelId = useId()

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={cn('h-7 gap-1.5 rounded-full px-2.5 text-[11px]', className)}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(true)}
      >
        <Sparkles className="h-3.5 w-3.5 text-violet-600" />
        AI
      </Button>
      {open ? (
        <AiToolsPanel
          id={panelId}
          getSelection={getSelection}
          onInsert={onInsert}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  )
}

export function AiToolsPanel({
  id,
  onClose,
  getSelection,
  onInsert,
}: {
  id?: string
  onClose: () => void
  getSelection?: () => string
  onInsert?: (text: string) => void
}) {
  const [tab, setTab] = useState<Tab>('assist')
  const [busy, setBusy] = useState(false)
  const [text, setText] = useState('')
  const [output, setOutput] = useState('')
  const [meta, setMeta] = useState('')
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<SemanticHit[]>([])
  const [targetLang, setTargetLang] = useState('en')
  const [grounded, setGrounded] = useState<GroundedAnswer | null>(null)
  const [actionNotes, setActionNotes] = useState('')
  const [actionHint, setActionHint] = useState('')
  const [proposals, setProposals] = useState<ActionProposal[]>([])
  const [selectedProposals, setSelectedProposals] = useState<Set<string>>(new Set())

  const corpus = useMemo(() => collectDocs(), [])

  const runComplete = useCallback(
    async (task: 'autocomplete' | 'tags' | 'sentence' | 'summarize' | 'keywords') => {
      setBusy(true)
      setOutput('')
      try {
        const res = await fetch('/api/ai/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
          body: JSON.stringify({ kind: 'complete', task, text }),
        })
        const data = await res.json()
        setOutput(String(data.suggestion ?? ''))
        setMeta(`${data.source}${data.provider ? ` · ${data.provider}` : ''}`)
        if (Array.isArray(data.tags) && data.tags.length) {
          setOutput((prev: string) => prev || data.tags.map((t: string) => `#${t.replace(/^#/, '')}`).join(' '))
        }
      } catch (e) {
        setOutput(e instanceof Error ? e.message : '실패')
      } finally {
        setBusy(false)
      }
    },
    [text],
  )

  const runEdit = useCallback(
    async (action: 'summarize' | 'expand' | 'rewrite' | 'grammar' | 'translate') => {
      setBusy(true)
      const selection = (getSelection?.() || text).trim()
      if (!selection) {
        setBusy(false)
        setOutput('선택된 텍스트가 없습니다.')
        return
      }
      try {
        const res = await fetch('/api/ai/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
          body: JSON.stringify({
            kind: 'edit',
            action,
            selection,
            targetLang: action === 'translate' ? targetLang : undefined,
          }),
        })
        const data = await res.json()
        setOutput(String(data.result ?? ''))
        setMeta(`${data.source}${data.provider ? ` · ${data.provider}` : ''}`)
      } catch (e) {
        setOutput(e instanceof Error ? e.message : '실패')
      } finally {
        setBusy(false)
      }
    },
    [getSelection, text, targetLang],
  )

  const runSearch = useCallback(() => {
    const q = query.trim()
    if (!q) return
    const local = semanticSearchLocal(q, corpus, 16)
    setGrounded(null)
    setHits(local)
    setOutput(
      local.length
        ? `"${q}" 의미 검색 ${local.length}건 (로컬 임베딩 · 관련성 순)`
        : '결과 없음',
    )
    setMeta('local-embedding')
  }, [query, corpus])

  const runQuestion = useCallback(async () => {
    const q = query.trim()
    if (!q || busy) return
    setBusy(true)
    setGrounded(null)
    setOutput('')
    try {
      const result = await advancedSearchAll(q, { semantic: true, sort: 'relevance' })
      const sources: GroundingSource[] = result.unified.slice(0, 6).map((hit) => ({
        id: hit.id,
        source: hit.source,
        title: hit.title,
        excerpt: hit.preview,
        updatedAt: hit.updatedAt,
        provenance: hit.provenance,
      }))
      const response = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
        body: JSON.stringify({ kind: 'answer', question: q, sources }),
      })
      const data = await response.json() as GroundedAnswer & { error?: string }
      if (!response.ok) throw new Error(data.error || '답변 생성 실패')
      setGrounded(data)
      setOutput(data.answer)
      setMeta(`${data.source}${data.provider ? ` · ${data.provider}` : ''} · 근거 ${data.citations.length}개`)
    } catch (error) {
      setOutput(error instanceof Error ? error.message : '답변 생성 실패')
    } finally {
      setBusy(false)
    }
  }, [query, busy])

  const runRelated = useCallback(() => {
    const seed = (getSelection?.() || text || query).trim()
    if (!seed) return
    const local = recommendRelated(seed, corpus, undefined, 8)
    setHits(local)
    setOutput(local.length ? `관련 추천 ${local.length}건` : '관련 항목 없음')
    setMeta('related')
  }, [getSelection, text, query, corpus])

  const runAnalyze = useCallback(async () => {
    setBusy(true)
    try {
      const journals = Object.entries(loadJournals())
        .slice(0, 20)
        .map(([date, e]) => ({ date, content: e.content ?? '', tags: e.tags }))
      const docs = loadDocs()
        .slice(0, 15)
        .map((d) => ({ title: d.title, content: d.content ?? '', category: d.category }))
      const tasks = loadTasks().slice(0, 40)
      const res = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
        body: JSON.stringify({ kind: 'analyze', journals, docs, tasks }),
      })
      const data = await res.json()
      setOutput(
        [
          `감정: ${data.sentiment} (${Number(data.sentimentScore ?? 0).toFixed(2)})`,
          `키워드: ${(data.keywords ?? []).join(', ') || '—'}`,
          `트렌드:\n${(data.trends ?? []).map((t: string) => `- ${t}`).join('\n') || '—'}`,
          '',
          data.projectSummary ?? '',
        ].join('\n'),
      )
      setMeta(`${data.source}${data.provider ? ` · ${data.provider}` : ''}`)
    } catch (e) {
      setOutput(e instanceof Error ? e.message : '실패')
    } finally {
      setBusy(false)
    }
  }, [])

  const runActionExtraction = useCallback(async () => {
    const notes = actionNotes.trim()
    if (!notes || busy) return
    setBusy(true)
    setOutput('')
    setActionHint('')
    setProposals([])
    try {
      let items: ActionProposal[]
      let offline = false
      try {
        const response = await fetch('/api/ai/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
          body: JSON.stringify({ kind: 'actions', notes }),
        })
        if (!response.ok) throw new Error('실행 항목 제안 실패')
        const data = await response.json() as ActionExtractionResult
        if (!Array.isArray(data.proposals)) throw new Error('제안 형식 오류')
        items = data.proposals
      } catch {
        // Reuse the same rule-based extractor without sending the text to another service.
        items = extractActionItemsLocal(notes.slice(0, 12000))
        offline = true
      }
      setProposals(items)
      setSelectedProposals(new Set(items.map((item) => item.id)))
      setActionHint([
        offline ? '서버를 사용할 수 없어 이 기기에서 할 일을 찾았습니다.' : '',
        !items.length ? '할 일을 찾지 못했습니다. “할 일”로 시작하는 한 줄을 적어 보세요.' : '',
      ].filter(Boolean).join(' '))
    } finally {
      setBusy(false)
    }
  }, [actionNotes, busy])

  const approveActions = useCallback(async () => {
    const approved = proposals.filter((proposal) => selectedProposals.has(proposal.id))
    if (!approved.length || busy) return
    setBusy(true)
    try {
      const existing = await loadTasksWithFallback()
      const created = proposalsToTasks(approved, existing)
      if (!created.length) {
        setOutput('비어 있거나 이미 등록된 제목입니다. 제목을 확인하세요.')
        return
      }
      await saveTasksWithFallback([...existing, ...created])
      setOutput(`${created.length}개 실행 항목을 Backlog에 추가했습니다. 승인하지 않은 항목은 저장하지 않았습니다.`)
      setMeta('사용자 승인 완료')
      setActionHint('')
      setProposals([])
      setSelectedProposals(new Set())
    } finally {
      setBusy(false)
    }
  }, [proposals, selectedProposals, busy])

  const tabs: Array<{ id: Tab; label: string; icon: typeof Wand2 }> = [
    { id: 'assist', label: '작성', icon: Wand2 },
    { id: 'edit', label: '편집', icon: Sparkles },
    { id: 'search', label: '질문', icon: Search },
    { id: 'actions', label: '실행', icon: ListChecks },
    { id: 'analyze', label: '분석', icon: BarChart3 },
  ]

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 p-3 sm:items-center">
      <div
        id={id}
        role="dialog"
        aria-modal="true"
        aria-label="AI 도구"
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-xl"
      >
        <header className="flex items-center gap-2 border-b border-border px-4 py-3">
          <Sparkles className="h-4 w-4 text-violet-600" />
          <div>
            <h2 className="text-sm font-semibold">AI 도구</h2>
            <p className="text-[11px] text-muted-foreground">작성 · 편집 · 근거 답변 · 분석</p>
          </div>
          <Button type="button" size="icon" variant="ghost" className="ml-auto size-8" onClick={onClose}>
            <X className="size-4" />
          </Button>
        </header>

        <div className="flex gap-1 border-b border-border px-3 py-2">
          {tabs.map((t) => (
            <Button
              key={t.id}
              type="button"
              size="sm"
              variant={tab === t.id ? 'default' : 'ghost'}
              className="h-7 gap-1 px-2 text-[11px]"
              onClick={() => setTab(t.id)}
            >
              <t.icon className="h-3 w-3" />
              {t.label}
            </Button>
          ))}
        </div>

        <div className="space-y-3 overflow-y-auto p-4">
          {(tab === 'assist' || tab === 'edit') && (
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={tab === 'edit' ? '편집할 텍스트 (또는 에디터 선택 영역)' : '작성 중인 텍스트'}
              className="min-h-[100px] text-sm"
            />
          )}

          {tab === 'actions' && (
            <div className="space-y-2">
              <Textarea value={actionNotes} readOnly={busy} onChange={(event) => {
                setActionNotes(event.target.value)
                setActionHint('')
                setOutput('')
                setProposals([])
              }} placeholder={'회의 기록이나 요청 메모를 붙여넣으세요.\n예: 민수가 8/20까지 배포 체크리스트를 정리하기로 함.'} className="min-h-32 text-sm" />
              <Button type="button" size="sm" className="h-7 gap-1.5 text-[11px]" disabled={busy || !actionNotes.trim()} onClick={() => void runActionExtraction()}><ListChecks className="size-3.5" />실행 항목 제안</Button>
              <p className="text-[11px] text-muted-foreground">선택한 항목을 승인할 때만 일정에 추가합니다.</p>
              {actionHint && <p role="status" className="text-xs text-muted-foreground">{actionHint}</p>}
            </div>
          )}

          {tab === 'assist' && (
            <div className="flex flex-wrap gap-1.5">
              <Button type="button" size="sm" className="h-7 text-[11px]" disabled={busy} onClick={() => void runComplete('autocomplete')}>
                문장 제안
              </Button>
              <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" disabled={busy} onClick={() => void runComplete('sentence')}>
                문장 완성
              </Button>
              <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" disabled={busy} onClick={() => void runComplete('tags')}>
                태그 추천
              </Button>
              <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" disabled={busy} onClick={() => void runComplete('summarize')}>
                요약
              </Button>
              <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" disabled={busy} onClick={() => void runComplete('keywords')}>
                키워드
              </Button>
              <Button type="button" size="sm" variant="ghost" className="h-7 text-[11px]" disabled={busy} onClick={runRelated}>
                관련 추천
              </Button>
            </div>
          )}

          {tab === 'edit' && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                <Button type="button" size="sm" className="h-7 text-[11px]" disabled={busy} onClick={() => void runEdit('summarize')}>
                  선택 요약
                </Button>
                <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" disabled={busy} onClick={() => void runEdit('expand')}>
                  확장
                </Button>
                <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" disabled={busy} onClick={() => void runEdit('rewrite')}>
                  재작성
                </Button>
                <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" disabled={busy} onClick={() => void runEdit('grammar')}>
                  문법/스타일
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <select
                  className="h-7 rounded-md border border-input bg-background px-2 text-[11px]"
                  value={targetLang}
                  onChange={(e) => setTargetLang(e.target.value)}
                  aria-label="번역 언어"
                >
                  <option value="ko">한국어</option>
                  <option value="en">English</option>
                  <option value="ja">日本語</option>
                </select>
                <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" disabled={busy} onClick={() => void runEdit('translate')}>
                  번역
                </Button>
              </div>
            </div>
          )}

          {tab === 'search' && (
            <div className="space-y-2">
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="내 기록에 질문… 예: 다음 주 가장 먼저 할 일은?"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void runQuestion()
                }}
              />
              <Button type="button" size="sm" className="h-7 text-[11px]" onClick={() => void runQuestion()} disabled={busy}>
                근거로 답하기
              </Button>
              <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" onClick={runSearch} disabled={busy}>검색 결과만 보기</Button>
            </div>
          )}

          {tab === 'analyze' && (
            <Button type="button" size="sm" className="h-7 gap-1 text-[11px]" disabled={busy} onClick={() => void runAnalyze()}>
              {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <BarChart3 className="h-3 w-3" />}
              감정 · 키워드 · 진행 요약
            </Button>
          )}

          {busy && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> 생성 중…
            </p>
          )}

          {output && (
            <div className="rounded-xl border border-border bg-muted/30 p-3">
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground">{meta || 'result'}</span>
                {onInsert && output ? (
                  <Button type="button" size="sm" variant="ghost" className="h-6 text-[10px]" onClick={() => onInsert(output)}>
                    삽입
                  </Button>
                ) : null}
              </div>
              <pre className="whitespace-pre-wrap text-xs leading-relaxed">{output}</pre>
            </div>
          )}

          {grounded?.citations.length ? (
            <section aria-label="답변 근거" className="space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">답변 근거</p>
              {grounded.citations.map((citation) => (
                <div key={`${citation.source}:${citation.id}`} className="rounded-lg border border-border/60 bg-background px-2.5 py-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-foreground text-[10px] text-background">{citation.index}</span>
                    <span className="min-w-0 flex-1 truncate font-medium">{citation.title}</span>
                    <span className="shrink-0 text-[10px] text-muted-foreground">{citation.updatedAt.slice(0, 10)}</span>
                  </div>
                  <p className="mt-1 truncate pl-7 text-[10px] text-muted-foreground">
                    {citation.provenance ? `${sourceSystemLabel(citation.provenance.system)} · ${citation.provenance.path ?? '원문'}` : citation.source === 'journal' ? 'Folio 일지' : citation.source === 'docs' ? 'Folio 문서' : 'Folio 일정'}
                  </p>
                </div>
              ))}
              <p className="text-[10px] text-muted-foreground">신뢰도 {grounded.confidence === 'high' ? '높음' : grounded.confidence === 'medium' ? '보통' : '낮음'} · 근거 없는 내용은 답변하지 않습니다.</p>
            </section>
          ) : null}

          {tab === 'actions' && proposals.length ? (
            <section aria-label="실행 항목 승인" className="space-y-2">
              {proposals.map((proposal) => {
                const selected = selectedProposals.has(proposal.id)
                return (
                  <div key={proposal.id} className={cn('rounded-xl border p-3', selected ? 'border-teal-300 bg-teal-50/40 dark:bg-teal-950/20' : 'border-border opacity-65')}>
                    <label className="flex items-start gap-2">
                      <input type="checkbox" className="mt-1" checked={selected} onChange={() => setSelectedProposals((current) => { const next = new Set(current); if (next.has(proposal.id)) next.delete(proposal.id); else next.add(proposal.id); return next })} />
                      <span className="min-w-0 flex-1">
                        <Input value={proposal.title} onChange={(event) => setProposals((current) => current.map((item) => item.id === proposal.id ? { ...item, title: event.target.value } : item))} className="h-8 text-xs font-medium" aria-label="실행 항목 제목" />
                        <span className="mt-2 flex flex-wrap gap-2">
                          <Input type="date" value={proposal.dueDate ?? ''} onChange={(event) => setProposals((current) => current.map((item) => item.id === proposal.id ? { ...item, dueDate: event.target.value || undefined } : item))} className="h-7 w-auto text-[10px]" aria-label="기한" />
                          <select value={proposal.priority} onChange={(event) => setProposals((current) => current.map((item) => item.id === proposal.id ? { ...item, priority: event.target.value as ActionProposal['priority'] } : item))} className="h-7 rounded-md border bg-background px-2 text-[10px]" aria-label="우선순위"><option value="low">낮음</option><option value="medium">보통</option><option value="high">높음</option></select>
                          {proposal.assignee ? <span className="self-center text-[10px] text-muted-foreground">담당 {proposal.assignee}</span> : null}
                        </span>
                        <span className="mt-2 block text-[10px] leading-4 text-muted-foreground">근거: {proposal.evidence}</span>
                      </span>
                    </label>
                  </div>
                )
              })}
              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-[10px] text-muted-foreground">{selectedProposals.size}개 선택</span>
                <Button type="button" size="sm" className="h-8 gap-1.5 text-[11px]" disabled={!selectedProposals.size || busy} onClick={() => void approveActions()}><CheckCircle2 className="size-3.5" />선택 항목 승인 후 추가</Button>
              </div>
            </section>
          ) : null}

          {hits.length > 0 && (
            <ul className="space-y-1.5">
              {hits.map((h) => (
                <li key={h.id} className="rounded-lg border border-border/60 px-2.5 py-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="font-medium">{h.title}</span>
                    <span className="tabular-nums text-muted-foreground">{h.score.toFixed(2)}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{h.preview}</p>
                  <span className="text-[10px] text-muted-foreground">{h.source}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
