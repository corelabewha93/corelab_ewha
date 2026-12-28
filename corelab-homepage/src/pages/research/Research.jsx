import { useLayoutEffect, useMemo, useState } from 'react'
import { useData } from '../../hooks/useData'
import { useHashRoute, useQueryTab } from '../../router/useHashRoute'
import { useAdminAuth } from '../../admin/AdminAuthContext'
import { upsertItem, deleteItem } from '../../admin/collection'
import { makeId, saveData } from '../../admin/dataStore'
import { showToast } from '../../admin/toast'
import { publicationFields, projectFields, patentFields, toolFields } from '../../admin/schemas'
import Tabs from '../../components/Tabs'
import PageTitle from '../../components/PageTitle'
import BirthdayTimesBanner from '../../components/BirthdayTimesBanner'
import EditModal from '../../components/admin/LazyEditModal'
import { AdminFab } from '../../components/admin/AdminControls'
import { useDocumentMeta } from '../../router/useDocumentMeta'
import Publications from './Publications'
import Projects from './Projects'
import Patents from './Patents'
import Tools from './Tools'
import Theses from './Theses'
import AuthorResearch from './AuthorResearch'
import { ORDER_TABS, applyDraft, itemsOf, moveInDraft, writeOrder } from './researchOrder'
import { useLang, fillSeed } from '../../i18n/LangContext'

const TABS = [
  { key: 'publications', label: 'Publications' },
  { key: 'theses', label: 'Dissertations' },
  { key: 'projects', label: 'Projects' },
  { key: 'patents', label: 'Patents' },
  { key: 'tools', label: 'Systems & Tools' },
]

const EDITORS = {
  // 학술지 논문 · 학회 발표 · 저역서(type: 'book')가 모두 publications 목록에 함께 저장됩니다.
  publications: { fields: publicationFields, label: '논문', prefix: 'pub', titleOf: (i) => i.title },
  // 학위논문도 같은 목록(publications)에 type: 'other'로 저장되고, Dissertations 탭에서만 보여줍니다.
  theses: {
    fields: publicationFields,
    label: '학위논문',
    prefix: 'pub',
    titleOf: (i) => i.title,
    dataKey: 'publications',
    defaults: () => ({ type: 'other', year: new Date().getFullYear() }),
  },
  projects: { fields: projectFields, label: '연구과제', prefix: 'proj', titleOf: (i) => i.title },
  patents: { fields: patentFields, label: '특허', prefix: 'pat', titleOf: (i) => i.title },
  tools: { fields: toolFields, label: '시스템/도구', prefix: 'tool', titleOf: (i) => i.name },
}

export default function Research() {
  const { data, error, loading } = useData('research.json')
  const [tab, setTab] = useQueryTab('/research', TABS.map((t) => t.key), 'publications')
  const { query: routeQuery } = useHashRoute()
  const searchQuery = routeQuery.q ?? ''

  const { tr, loc, seedOf } = useLang()
  useDocumentMeta(
    'Research',
    tr(
      'CoRe Lab의 논문·저역서, 학위논문, 연구과제, 특허, 시스템 및 도구 연구 실적입니다.',
      'Publications, dissertations, research projects, patents, and systems & tools from CoRe Lab.',
    ),
  )

  // People 페이지의 "OOO의 연구 실적" 링크(#/research?author=이름)로 들어오면
  // 그 사람 이름이 올라간 논문·저역서·특허를 한 화면에 모아 보여줍니다(AuthorResearch).
  // people.json에 적어둔 영문 표기(pubNames)도 같은 사람으로 봅니다.
  const { data: people } = useData('people.json')
  const { token, isAdmin } = useAdminAuth()
  const authorName = routeQuery.author ?? ''
  const authorFilter = useMemo(() => {
    if (!authorName) return null
    const everyone = ['faculty', 'students', 'alumni'].flatMap((k) => people?.[k] ?? [])
    const person = everyone.find((p) => p.name === authorName)
    // 본인이 원치 않아 모아보기를 숨긴 사람은, 주소로 직접 들어와도 방문자에게는 전체 목록을 보여줍니다.
    if (person?.hideResearch && !isAdmin) return null
    const extra = Array.isArray(person?.pubNames) ? person.pubNames : []
    const displayName = person ? loc(person, 'people').name : authorName
    return { name: authorName, displayName, aliases: [authorName, ...extra], hidden: Boolean(person?.hideResearch) }
  }, [authorName, people, isAdmin, loc])
  const [editing, setEditing] = useState(null) // { key, item|null }

  // "순서 바꾸기"(모든 탭): draft = 바꾸는 중인 항목 id 순서 (아니면 null). 규칙은 researchOrder.js에 있습니다.
  const [draft, setDraft] = useState(null)
  const [moved, setMoved] = useState(null) // 방금 옮긴 항목 { id, top } — top: 옮기기 전 화면에서의 높이
  const [savingOrder, setSavingOrder] = useState(false)
  const ordering = isAdmin && !authorName && Boolean(draft)
  const orderItems = useMemo(() => itemsOf(data, tab), [data, tab])

  const startOrdering = () => {
    setMoved(null)
    setDraft(orderItems.map((x) => x.id))
  }
  const stopOrdering = () => {
    setDraft(null)
    setMoved(null)
  }

  const reorderFor = useMemo(() => {
    if (!ordering) return null
    const { groupOf } = ORDER_TABS[tab]
    const seq = applyDraft(orderItems, draft)
    return (item) => {
      const same = groupOf ? seq.filter((x) => groupOf(x) === groupOf(item)) : seq
      return {
        index: same.findIndex((x) => x.id === item.id),
        count: same.length,
        justMoved: moved?.id === item.id,
        move: (to) => {
          const el = document.querySelector(`[data-order-id="${CSS.escape(item.id)}"]`)
          setMoved({ id: item.id, top: el?.getBoundingClientRect().top ?? null })
          setDraft((ids) => moveInDraft(orderItems, ids, tab, item.id, to))
        },
      }
    }
  }, [ordering, tab, orderItems, draft, moved])

  // 옮긴 항목이 화면에서 사라지지 않고 손가락(마우스) 밑에 그대로 있도록, 움직인 만큼 화면을 따라 옮깁니다.
  useLayoutEffect(() => {
    if (!moved || moved.top === null) return
    const el = document.querySelector(`[data-order-id="${CSS.escape(moved.id)}"]`)
    if (el) window.scrollBy({ top: el.getBoundingClientRect().top - moved.top, behavior: 'instant' })
  }, [moved])

  const saveOrder = async () => {
    setSavingOrder(true)
    try {
      await saveData(token, 'research.json', (latest) => writeOrder(latest, tab, draft), `${EDITORS[tab].label} 순서 변경`)
      stopOrdering()
      showToast('순서를 저장했어요. 방문자 화면에는 1~2분 뒤 반영됩니다.')
    } catch (err) {
      showToast(`저장 실패: ${err.message}`, 6000)
    } finally {
      setSavingOrder(false)
    }
  }

  const onEdit = (key) => (item) => setEditing({ key, item })
  const editor = editing && EDITORS[editing.key]

  const handleSave = async (values) => {
    const { key, item: original } = editing
    const ed = EDITORS[key]
    const item = { ...values, id: original?.id ?? makeId(ed.prefix) }
    const verb = original ? '수정' : '추가'
    const dataKey = ed.dataKey ?? key
    // 새 논문 · 학위논문은 목록 맨 앞에 저장해, 그 연도의 맨 위에 보이게 합니다. (수정할 때는 자리가 바뀌지 않음)
    await upsertItem(token, 'research.json', dataKey, item, `${ed.label} ${verb}: ${ed.titleOf(item)}`, {
      prepend: !original && dataKey === 'publications',
    })
  }

  const handleDelete = async () => {
    const { key, item } = editing
    const ed = EDITORS[key]
    await deleteItem(token, 'research.json', ed.dataKey ?? key, item.id, `${ed.label} 삭제: ${ed.titleOf(item)}`)
  }

  // 특허 "숨김/표시" 버튼: 등록이 확정되지 않은 특허를 잠시 감춰 두었다가 다시 띄울 때 씁니다.
  const togglePatentHidden = async (pat) => {
    // 값은 관리자 입력창의 "표시 여부" 선택칸과 같은 형식('hidden' 또는 빈 문자열)으로 저장합니다.
    const hidden = pat.hidden ? '' : 'hidden'
    await upsertItem(
      token,
      'research.json',
      'patents',
      { ...pat, hidden },
      `특허 ${hidden ? '숨김' : '표시'}: ${pat.title}`,
    )
  }

  // 모아보기에서 "내 실적 아님 / 다시 포함" 버튼: 동명이인 논문을 이 사람의 실적에서만 빼거나 되돌립니다.
  // 항목에 excludeAuthors(제외할 사람 이름 목록)를 적어 두는 방식이라, 전체 논문 목록에는 영향이 없습니다.
  const toggleExclude = async (item, dataKey, name) => {
    const current = Array.isArray(item.excludeAuthors) ? item.excludeAuthors : []
    const excluded = current.includes(name)
    const next = excluded ? current.filter((n) => n !== name) : [...current, name]
    const title = item.title ?? ''
    try {
      await upsertItem(
        token,
        'research.json',
        dataKey,
        { ...item, excludeAuthors: next },
        `${name} 실적 ${excluded ? '다시 포함' : '제외'}: ${title}`,
      )
      showToast(
        excluded
          ? `${name}의 연구 실적에 다시 포함했어요. 방문자 화면에는 1~2분 뒤 반영됩니다.`
          : `${name}의 연구 실적에서 뺐어요. 방문자 화면에는 1~2분 뒤 반영됩니다.`,
      )
    } catch (err) {
      showToast(`저장 실패: ${err.message}`, 6000)
    }
  }

  const initialFor = (key) =>
    EDITORS[key].defaults?.() ?? (key === 'publications' ? { year: new Date().getFullYear() } : {})

  return (
    <div className="page container">
      <PageTitle pinDesktop sub={authorFilter ? authorFilter.displayName : TABS.find((t) => t.key === tab)?.label}>
        Research
      </PageTitle>

      {/* 2026-11-14 교수님 생신 하루만 뜨는 특별판 신문 배너 (다른 날에는 아무것도 나오지 않음) */}
      <BirthdayTimesBanner />

      <div className={`tabs-layout${authorFilter ? ' is-author' : ''}`}>
        {/* 모아보기 중에는 어떤 탭도 선택된 것으로 표시하지 않습니다. 탭을 누르면 모아보기가 끝납니다. */}
        <Tabs
          tabs={TABS}
          current={authorFilter ? '' : tab}
          onChange={(t) => {
            stopOrdering()
            setTab(t)
          }}
        />

        <div className="tabs-content">
          {loading && !data && <div>{tr('불러오는 중...', 'Loading...')}</div>}
          {error && <div className="error-state">{error}</div>}

          {data && authorFilter && (
            <AuthorResearch
              key={authorName}
              data={data}
              author={authorFilter}
              onClear={() => {
                setTab('publications')
                window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
              }}
              onEdit={{
                publications: onEdit('publications'),
                theses: onEdit('theses'),
                patents: onEdit('patents'),
                projects: onEdit('projects'),
              }}
              onToggleHidden={togglePatentHidden}
              onToggleExclude={toggleExclude}
            />
          )}

          {data && !authorFilter && ordering && (
            <p className="reorder-banner">
              버튼으로 순서를 바꾼 뒤, 오른쪽 아래 “순서 저장”을 눌러주세요. 위쪽일수록 먼저 보입니다.
              {ORDER_TABS[tab].groupOf && ' (같은 연도 안에서만 옮길 수 있어요)'}
            </p>
          )}

          {data && !authorFilter && (
            <>
              {tab === 'publications' && (
                <Publications
                  key={searchQuery}
                  items={data.publications}
                  onEdit={onEdit('publications')}
                  initialQuery={searchQuery}
                  order={ordering ? draft : null}
                  reorderFor={reorderFor}
                />
              )}
              {tab === 'theses' && (
                <Theses
                  items={data.publications}
                  onEdit={onEdit('theses')}
                  order={ordering ? draft : null}
                  reorderFor={reorderFor}
                />
              )}
              {tab === 'projects' && (
                <Projects items={data.projects} onEdit={onEdit('projects')} order={ordering ? draft : null} reorderFor={reorderFor} />
              )}
              {tab === 'patents' && (
                <Patents
                  items={data.patents}
                  onEdit={onEdit('patents')}
                  onToggleHidden={togglePatentHidden}
                  order={ordering ? draft : null}
                  reorderFor={reorderFor}
                />
              )}
              {tab === 'tools' && (
                <Tools items={data.tools} onEdit={onEdit('tools')} order={ordering ? draft : null} reorderFor={reorderFor} />
              )}
            </>
          )}
        </div>
      </div>

      <AdminFab>
        {ordering ? (
          <>
            <button type="button" className="admin-fab-btn secondary" onClick={stopOrdering} disabled={savingOrder}>
              취소
            </button>
            <button type="button" className="admin-fab-btn" onClick={saveOrder} disabled={savingOrder}>
              {savingOrder ? '저장 중...' : '순서 저장'}
            </button>
          </>
        ) : (
          <>
            {!authorName && orderItems.length > 1 && (
              <button type="button" className="admin-fab-btn secondary" onClick={startOrdering}>
                ↔ 순서 바꾸기
              </button>
            )}
            <button type="button" className="admin-fab-btn" onClick={() => setEditing({ key: tab, item: null })}>
              + {EDITORS[tab].label} 추가
            </button>
          </>
        )}
      </AdminFab>

      {editing && (
        <EditModal
          title={editing.item ? `${editor.label} 수정` : `새 ${editor.label} 추가`}
          fields={editor.fields}
          initial={
            editing.item
              ? fillSeed(editing.item, seedOf(editing.item, (EDITORS[editing.key].dataKey ?? editing.key)))
              : initialFor(editing.key)
          }
          uploadName={(v) => v.name || editor.prefix}
          onSave={handleSave}
          onDelete={editing.item ? handleDelete : undefined}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}
