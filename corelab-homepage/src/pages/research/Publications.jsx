import { useEffect, useMemo, useRef, useState } from 'react'
import { EditButton } from '../../components/admin/AdminControls'
import { getIndexes } from './journalIndex'
import { normalizeName } from './authorMatch'
import ReorderControls from '../../components/admin/ReorderControls'
import { applyDraft } from './researchOrder'
import { useLang } from '../../i18n/LangContext'

// 처음에는 가장 최근 몇 해의 연구만 펼쳐 두고, 그 이전은 "이전 연구 더보기"로 엽니다.
const RECENT_YEARS = 3

function Chevron({ up = false }) {
  return (
    <svg className="pub-more-chev" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
      <path
        d={up ? 'M2.5 7.5 6 4l3.5 3.5' : 'M2.5 4.5 6 8l3.5-3.5'}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'journal', label: 'Journal' },
  { key: 'conference', label: 'Conference' },
  { key: 'book', label: 'Book' },
]

/** 제목 끝의 "(석사학위논문)" 같은 꼬리표를 떼어 배지로 보여줍니다. */
export function splitThesis(title = '') {
  const m = title.match(/\s*\((석사|박사)학위\s*논문\)\s*$/)
  if (!m) return { title, thesis: null }
  return { title: title.slice(0, m.index), thesis: `${m[1]}학위논문` }
}

/** 검색어를 공백으로 나눠 단어 목록으로 (모든 단어가 들어간 논문만 남깁니다). */
export function toTerms(query) {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean)
}

const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** 검색어와 일치하는 부분만 은은하게 표시합니다. */
export function Highlight({ text = '', terms }) {
  if (!terms.length || !text) return text
  const re = new RegExp(`(${terms.map(escapeRe).join('|')})`, 'gi')
  return text.split(re).map((part, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="pub-hl">
        {part}
      </mark>
    ) : (
      part
    ),
  )
}

function NameList({ names = [], terms, focus }) {
  return names.map((a, i) => (
    <span key={i}>
      {i > 0 && ', '}
      {focus?.has(normalizeName(a)) ? (
        <mark className="pub-hl-author">{a}</mark>
      ) : (
        <Highlight text={a} terms={terms} />
      )}
    </span>
  ))
}

function Authors({ authors = [], translators = [], terms, focus }) {
  const { tr } = useLang()
  const isTranslation = translators.length > 0
  if (!authors.length && !translators.length) return null
  return (
    <p className="pub-authors">
      {isTranslation && authors.length > 0 && <span className="pub-role-label">{tr('지은이', 'Author')}</span>}
      <NameList names={authors} terms={terms} focus={focus} />
      {isTranslation && (
        <>
          <span className="pub-role-sep"> · </span>
          <span className="pub-role-label">{tr('옮긴이', 'Translator')}</span>
          <NameList names={translators} terms={terms} focus={focus} />
        </>
      )}
    </p>
  )
}

export function SearchBox({ value, onChange, placeholder }) {
  const inputRef = useRef(null)
  const { tr } = useLang()
  const ph = placeholder ?? tr('검색어를 입력하세요.', 'Search publications')
  return (
    <div className={`pub-search${value ? ' has-value' : ''}`} role="search">
      <svg className="pub-search-icon" viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
        <circle cx="8.5" cy="8.5" r="5.75" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M13 13l4.25 4.25" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <input
        ref={inputRef}
        type="search"
        className="pub-search-input"
        placeholder={ph}
        aria-label={tr('검색', 'Search')}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && onChange('')}
      />
      {value && (
        <button
          type="button"
          className="pub-search-clear"
          aria-label={tr('검색어 지우기', 'Clear search')}
          onClick={() => {
            onChange('')
            inputRef.current?.focus()
          }}
        >
          ×
        </button>
      )}
    </div>
  )
}

/** 등재 등급 배지 — 해당하는 등급을 모두 나란히 (예: SSCI · SCIE · Scopus) */
function IndexBadges({ indexes }) {
  // SCIE 배지는 보이지 않게 (교수님 요청). 통계 숫자(SSCI·Scopus)에는 영향 없습니다.
  indexes = indexes.filter((ix) => ix.toUpperCase() !== 'SCIE')
  if (!indexes.length) return null
  return (
    <span className="pub-index-badges">
      {indexes.map((ix) => (
        <span key={ix} className={`pub-index pub-index-${ix.toLowerCase()}`}>
          {ix}
        </span>
      ))}
    </span>
  )
}

/**
 * 수상 배지 — 상장 모양 아이콘 + 상 이름.
 * org(수여 기관)를 함께 적으면 상 이름 옆에 가는 선으로 구분해 기관이 붙고, 배지는 청록색이 됩니다.
 * org가 없으면 예전처럼 금색 배지 하나로 보입니다. (박사학위논문 태그의 금색과는 별개입니다.)
 */
export function AwardBadge({ award, org = '' }) {
  const { en, tr, pack } = useLang()
  if (!award) return null
  // 영어 화면: 상 이름·수여 기관을 영어로 (en.json의 terms에 있는 것만, 없으면 그대로)
  if (en) {
    award = pack?.terms?.awards?.[award.trim()] ?? award
    if (org) org = pack?.terms?.orgs?.[org.trim()] ?? org
  }
  const orgText = (org ?? '').trim()
  const kind = orgText ? ' pub-award-org-badge' : ''
  return (
    <span className={`pub-award${kind}`} title={orgText ? tr(`${orgText} 수여`, `Awarded by ${orgText}`) : tr('수상', 'Award')}>
      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
        <path
          d="M4.5 1.5h7l-.9 6.2a2.6 2.6 0 0 1-5.2 0z"
          fill="currentColor"
          opacity="0.28"
        />
        <path
          d="M4.5 1.5h7l-.9 6.2a2.6 2.6 0 0 1-5.2 0zM3.2 3H1.6a.6.6 0 0 0-.6.6c0 1.9 1.1 3 2.5 3.2M12.8 3h1.6a.6.6 0 0 1 .6.6c0 1.9-1.1 3-2.5 3.2M8 10.2v2.3M5.6 14.5h4.8"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {award}
      {orgText && <span className="pub-award-org">{orgText}</span>}
    </span>
  )
}

/** 저역서 종류 배지 문구: 직접 적은 문구(bookRole) > 옮긴이 있으면 번역서 > 저서
 *  배지는 Conference · KCI 등 다른 배지와 맞춰 한국어 화면에서도 영어로 씁니다 (데이터는 한글 그대로). */
const BOOK_ROLE_EN = { 저서: 'Book', 번역서: 'Translation', '저서 (챕터 저술)': 'Book Chapter', '저서(챕터 저술)': 'Book Chapter', 공저: 'Co-authored Book', 편저: 'Edited Book' }
const THESIS_EN = { 석사학위논문: "Master's thesis", 박사학위논문: 'Doctoral dissertation' }

function bookRoleOf(pub) {
  const ko = pub.bookRole?.trim() ? pub.bookRole.trim() : (pub.translators?.length ?? 0) > 0 ? '번역서' : '저서'
  return BOOK_ROLE_EN[ko] ?? ko
}

/** 영어 화면: 한글 학술지·학회 이름은 en.json의 영문 이름으로 (관리자가 적은 영문 칸이 있으면 그것을 우선) */
function venueEn(venue, pack) {
  if (!venue) return venue
  const v = venue.trim()
  const hit = pack?.terms?.venues?.[v]
  if (hit) return hit
  // "… (Routledge) 수록" → "… (Routledge)"
  return v.replace(/\s*수록\s*$/, '')
}

/** 쪽수 등 세부 정보에 "절판"·"품절" 같은 판매 상태가 섞여 있으면 빼고 보여줍니다. */
const PLACE_EN = {
  서울: 'Seoul',
  대전: 'Daejeon',
  제주: 'Jeju',
  광주: 'Gwangju',
  안동: 'Andong',
  부산: 'Busan',
  대구: 'Daegu',
  인천: 'Incheon',
  수원: 'Suwon',
  춘천: 'Chuncheon',
  청주: 'Cheongju',
  전주: 'Jeonju',
  공주: 'Gongju',
  온라인: 'Online',
}

function detailsEn(text = '') {
  return String(text ?? '')
    .replace(/(\d+)\s*쪽/g, '$1 pp.')
    .replace(/서울|대전|제주|광주|안동|부산|대구|인천|수원|춘천|청주|전주|공주|온라인/g, (m) => PLACE_EN[m])
    .replace(/(\d+)\s*판/g, (m, n) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 0 : n % 10]} ed.`)
}

function stripSaleStatus(text = '') {
  // 도서: 절판/품절 표시와 함께, 총 쪽수("422쪽", "372p")와 챕터 쪽범위("pp. 1-18")도 화면에서는 뺍니다 (교수님 요청).
  return text
    .split('·')
    .map((part) =>
      part
        .replace(/\(?\s*(절판|품절)\s*\)?/g, '')
        .replace(/\b(?:pp?\.\s*)\d+\s*[-–~]\s*\d+\b/gi, '')
        .replace(/(?:^|\s)\d{1,4}\s*(?:쪽|페이지|pages?|p\.?)(?=$|[\s,;)])/gi, '')
        .replace(/^[\s,;]+|[\s,;]+$/g, '')
        .trim(),
    )
    .filter(Boolean)
    .join(' · ')
}

export function PubItem({ pub: raw, onEdit, terms = [], focus = null, authorTool = null, reorder = null }) {
  const { en, tr, loc, pack } = useLang()
  // 영어 화면: 영문 제목 칸(titleEn)이 있으면 그 제목으로. 없으면 원래 제목 그대로(학계 관례).
  const pub = loc(raw, 'publications')
  const isBook = pub.type === 'book'
  const split = pub.type === 'other' ? splitThesis(pub.title) : { title: pub.title, thesis: null }
  // 학위논문 표시는 한글 원제목에서 읽습니다(영문 제목에는 꼬리표가 없을 수 있으므로)
  const thesisKo = pub.type === 'other' ? splitThesis(raw.title).thesis : null
  const title = split.title
  const thesis = split.thesis ?? thesisKo

  let typeTag = null
  let typeTagClass = ''
  if (pub.type === 'conference') typeTag = 'Conference'
  else if (pub.type === 'other') {
    typeTag = thesis ? (en ? THESIS_EN[thesis] ?? thesis : thesis) : 'Other'
    typeTagClass = thesis === '박사학위논문' ? ' pub-type-tag-phd' : thesis === '석사학위논문' ? ' pub-type-tag-ma' : ''
  } else if (isBook) {
    typeTag = bookRoleOf(pub, en)
    // 저서(초록) / 번역서(회색)를 색으로 구분합니다.
    typeTagClass = (pub.translators?.length ?? 0) > 0 ? ' pub-type-tag-translation' : ' pub-type-tag-book'
  }

  let details = isBook ? stripSaleStatus(pub.details) : pub.details
  if (en && details) details = detailsEn(details)
  const venue = en && !(raw.venueEn ?? '').trim() ? venueEn(pub.venue, pack) : pub.venue

  return (
    <li
      className={`pub-item admin-item${authorTool?.excluded ? ' pub-item-excluded' : ''}${reorder ? ' pub-item-reordering' : ''}${reorder?.justMoved ? ' is-just-moved' : ''}`}
      data-order-id={reorder ? raw.id : undefined}
    >
      {!reorder && <EditButton onClick={() => onEdit(raw)} />}
      {authorTool && (
        <button
          type="button"
          className={`pub-exclude-btn${authorTool.excluded ? ' is-excluded' : ''}`}
          onClick={authorTool.onToggle}
          title={
            authorTool.excluded
              ? `${authorTool.name}의 연구 실적에 다시 포함합니다`
              : `동명이인 등 ${authorTool.name}의 실적이 아닐 때, 이 사람의 모아보기에서만 뺍니다 (전체 논문 목록에는 그대로 남아요)`
          }
        >
          {authorTool.excluded ? '다시 포함' : '내 실적 아님'}
        </button>
      )}
      <p className="pub-title">
        {pub.link ? (
          <a href={pub.link} target="_blank" rel="noreferrer">
            <Highlight text={title} terms={terms} />
          </a>
        ) : (
          <Highlight text={title} terms={terms} />
        )}
      </p>
      <Authors authors={pub.authors} translators={isBook ? pub.translators : []} terms={terms} focus={focus} />
      <div className="pub-meta">
        {venue && (
          <span className="pub-venue">
            <Highlight text={venue} terms={terms} />
            {details ? <span className="pub-details">, {details}</span> : null}
          </span>
        )}
        {typeTag && <span className={`pub-type-tag${typeTagClass}`}>{typeTag}</span>}
        <IndexBadges indexes={getIndexes(pub)} />
        <AwardBadge award={pub.award} org={pub.awardOrg} />
        {authorTool?.excluded && (
          <span className="badge badge-hidden">{authorTool.name} 실적에서 제외됨 · 관리자에게만 보임</span>
        )}
        {pub.doi && (
          <a className="pub-doi" href={`https://doi.org/${pub.doi}`} target="_blank" rel="noreferrer">
            DOI
          </a>
        )}
      </div>
      {reorder && <ReorderControls reorder={reorder} />}
    </li>
  )
}

/** 연도별로 묶어서 (최신 연도부터) 돌려줍니다. */
export function groupByYear(list) {
  const groups = {}
  list.forEach((pub) => {
    const y = pub.year ?? '기타'
    if (!groups[y]) groups[y] = []
    groups[y].push(pub)
  })
  return Object.entries(groups).sort((a, b) => Number(b[0]) - Number(a[0]))
}

export function YearGroups({ groups, onEdit, terms = [], focus = null, authorTool = null, reorderFor = null }) {
  const { tr } = useLang()
  return groups.map(([year, list]) => (
    <section key={year} className="pub-year-group">
      <h3 className="pub-year-title">{year === '기타' ? tr('기타', 'Other') : year}</h3>
      <ul className="pub-list">
        {list.map((pub) => (
          <PubItem
            key={pub.id}
            pub={pub}
            onEdit={onEdit}
            terms={terms}
            focus={focus}
            reorder={reorderFor ? reorderFor(pub) : null}
            authorTool={
              authorTool
                ? {
                    name: authorTool.name,
                    excluded: authorTool.isExcluded(pub),
                    onToggle: () => authorTool.onToggle(pub),
                  }
                : null
            }
          />
        ))}
      </ul>
    </section>
  ))
}

/** 검색용 문자열 */
export function searchText(p) {
  return [p.title, p.titleEn, (p.authors ?? []).join(' '), (p.translators ?? []).join(' '), p.venue, p.venueEn, p.year, p.award]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
}

/**
 * Publications — 학술지 논문 · 학회 발표 · 저역서를 연도별로 한 목록에 보여줍니다.
 * (학위논문은 Theses 탭에서 따로 보여줍니다.)
 *
 * embedded: "OOO의 연구 실적" 화면 안에 들어갈 때 — 상단 연구실 전체 통계를 숨깁니다.
 * order · reorderFor: 관리자가 "순서 바꾸기" 중일 때만. 이때는 필터와 검색을 잠시 접고 전체를 보여줍니다.
 * focus: 모아보기 중인 사람 이름(비교용 Set). 저자 목록에서 그 이름만 초록색으로 표시합니다.
 */
export default function Publications({
  items = [],
  onEdit,
  initialQuery = '',
  embedded = false,
  focus = null,
  authorTool = null,
  filter: controlledFilter,
  filterRow,
  order = null,
  reorderFor = null,
}) {
  // filter: 위에서 종류(Journal/Conference/Book)를 정해 줄 때 쓰는 값. 없으면 이 화면이 직접 고릅니다.
  // filterRow: undefined면 기본 필터 칩, null이면 칩 없음, 그 밖의 값이면 그것을 대신 보여줍니다.
  const [ownFilter, setFilter] = useState('all')
  const ordering = Boolean(order)
  const filter = ordering ? 'all' : controlledFilter ?? ownFilter
  const [query, setQuery] = useState(initialQuery)
  const [showAll, setShowAll] = useState(false)
  const moreRef = useRef(null)
  const { en, tr } = useLang()
  const terms = useMemo(() => (ordering ? [] : toTerms(query)), [query, ordering])

  // 검색어가 주소에서 바뀌면 Research.jsx가 key를 바꿔 이 컴포넌트를 새로 그리므로
  // 필터와 검색칸은 자연스럽게 처음 상태로 돌아갑니다.

  // 학위논문(other)은 Theses 탭에서 따로 보여줍니다.
  const pubs = useMemo(() => applyDraft(items.filter((p) => p.type !== 'other'), order), [items, order])

  const filtered = useMemo(
    () =>
      pubs.filter((p) => {
        if (filter !== 'all' && p.type !== filter) return false
        if (!terms.length) return true
        const hay = searchText(p)
        return terms.every((t) => hay.includes(t))
      }),
    [pubs, filter, terms],
  )

  const byYear = useMemo(() => groupByYear(filtered), [filtered])

  // 최근 RECENT_YEARS년(가장 최신 연도 기준)만 먼저 보여줍니다.
  // 검색 중이거나, Book 필터이거나, 개인 연구 실적 화면(embedded)이거나, 최근 연구가 하나도 없으면 전부 보여줍니다.
  const latestYear = useMemo(
    () => Math.max(...pubs.map((p) => Number(p.year)).filter(Number.isFinite)),
    [pubs],
  )
  const isRecent = ([y]) => Number(y) > latestYear - RECENT_YEARS
  const recentGroups = byYear.filter(isRecent)
  const olderGroups = byYear.filter((g) => !isRecent(g))
  // Book(저역서)은 편수가 적어 접지 않고 모두 보여줍니다.
  const collapsible =
    !embedded && filter !== 'book' && !terms.length && recentGroups.length > 0 && olderGroups.length > 0
  const olderYears = olderGroups.map(([y]) => Number(y)).filter(Number.isFinite)
  const olderRange = olderYears.length
    ? `${Math.max(...olderYears)}–${Math.min(...olderYears)}`
    : ''

  const collapse = () => {
    setShowAll(false)
    requestAnimationFrame(() => {
      const el = moreRef.current
      if (!el) return
      const y = el.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.45
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' })
    })
  }

  // PC: 필터(All · Journal · Conference · Book)와 검색칸 줄을 스크롤해도 제목 아래에 고정합니다.
  // 그 높이(--pubbar-h)를 알려 주면 연도(2026 …)가 그 바로 아래에 붙고,
  // 실제로 고정된 동안에만 아래쪽에 얇은 선을 그어 목록과 구분합니다(개인 연구 실적 화면은 제외).
  const barRef = useRef(null)
  const hasPubs = pubs.length > 0
  useEffect(() => {
    const el = barRef.current
    if (embedded || !el) return undefined
    const root = document.documentElement
    const set = () => root.style.setProperty('--pubbar-h', `${Math.round(el.getBoundingClientRect().height)}px`)
    let raf = 0
    const check = () => {
      raf = 0
      const top = parseFloat(getComputedStyle(el).top) || 0
      el.classList.toggle('is-stuck', window.scrollY > 0 && el.getBoundingClientRect().top <= top + 0.5)
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check)
    }
    set()
    check()
    let ro = null
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(set)
      ro.observe(el)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      if (ro) ro.disconnect()
      if (raf) cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      root.style.removeProperty('--pubbar-h')
    }
  }, [embedded, hasPubs, ordering])

  if (pubs.length === 0) return <p className="empty-state">{tr('등록된 논문이 없습니다.', 'No publications yet.')}</p>

  const presentTypes = new Set(pubs.map((p) => p.type))
  return (
    <div className={`pubs${embedded ? '' : ' pubs-pinned'}`}>
      {/* 실적 숫자(Journal Articles·KCI·…) 요약은 교수님 요청으로 뺌 (2026-10) */}

      {pubs.length > 0 && !ordering && (
        <div className={`pub-toolbar${embedded ? '' : ' pub-toolbar-pin'}`} ref={barRef}>
          {filterRow !== undefined ? (
            filterRow
          ) : (
            <div className="filter-row">
              {FILTERS.filter((f) => f.key === 'all' || presentTypes.has(f.key)).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className={`filter-chip${filter === f.key ? ' active' : ''}`}
                  onClick={() => setFilter(f.key)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
          <SearchBox value={query} onChange={setQuery} />
        </div>
      )}

      {terms.length > 0 && (
        <p className="pub-search-summary" aria-live="polite">
          {en ? (
            <>
              {filtered.length} {filtered.length === 1 ? 'result' : 'results'} for <strong>‘{query.trim()}’</strong>
            </>
          ) : (
            <>
              <strong>‘{query.trim()}’</strong> 검색 결과 {filtered.length}편
            </>
          )}
        </p>
      )}

      {byYear.length === 0 && (
        <p className="empty-state">
          {terms.length
            ? tr('검색어와 일치하는 논문이 없습니다.', 'No publications match your search.')
            : tr('해당하는 논문이 없습니다.', 'No publications in this category.')}
        </p>
      )}

      {!collapsible ? (
        <YearGroups groups={byYear} onEdit={onEdit} terms={terms} focus={focus} authorTool={authorTool} reorderFor={reorderFor} />
      ) : (
        <>
          <YearGroups groups={recentGroups} onEdit={onEdit} terms={terms} focus={focus} authorTool={authorTool} reorderFor={reorderFor} />
          <div ref={moreRef} />
          {showAll ? (
            <>
              <div className="pub-older">
                <YearGroups groups={olderGroups} onEdit={onEdit} terms={terms} focus={focus} authorTool={authorTool} reorderFor={reorderFor} />
              </div>
              <div className="pub-more">
                <button type="button" className="pub-more-btn is-less" onClick={collapse} aria-expanded="true">
                  {tr('최근 연구만 보기', 'Show recent only')}
                  <Chevron up />
                </button>
              </div>
            </>
          ) : (
            <div className="pub-more">
              <button type="button" className="pub-more-btn" onClick={() => setShowAll(true)} aria-expanded="false">
                {tr('이전 연구 더보기', 'Earlier publications')}
                <span className="pub-more-meta">
                  {olderRange}
                </span>
                <Chevron />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
