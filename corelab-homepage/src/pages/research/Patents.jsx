import { EditButton } from '../../components/admin/AdminControls'
import { useAdminAuth } from '../../admin/AdminAuthContext'
import FocusNames from './FocusNames'
import ReorderControls from '../../components/admin/ReorderControls'
import { applyDraft, patentDate, sortByOrder } from './researchOrder'
import { useLang } from '../../i18n/LangContext'

/**
 * 등록번호 표기 — 특허청 13자리 번호(예: 1022189730000)나 "10-2218973"을
 * "등록번호 제 10-2218973호 (등록일 2021년 2월 17일)" 형식으로 보여 줍니다 (교수님 요청).
 * 출원 상태이면 출원번호(예: 10-2026-0261796)를
 * "출원번호 제 10-2026-0261796호 (출원일 2026년 12월 15일)" 형식으로 보여 줍니다.
 */
function patentNumber(number = '', date = '', en = false, status = 'registered') {
  const raw = String(number).replace(/\s/g, '')
  const d = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split('-').map(Number) : null
  const dateEnText = d
    ? new Date(d[0], d[1] - 1, d[2]).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
    : ''

  if (status === 'pending') {
    const a = raw.match(/(\d{2})-?(\d{4})-?(\d{7})/) // 1020260261796 · 10-2026-0261796
    if (!a) return ''
    const core = `${a[1]}-${a[2]}-${a[3]}`
    if (en) return `Application No. ${core}${d ? ` (filed ${dateEnText})` : ''}`
    return `출원번호 제 ${core}호${d ? ` (출원일 ${d[0]}년 ${d[1]}월 ${d[2]}일)` : ''}`
  }

  let core = ''
  const m13 = raw.match(/^(\d{2})(\d{7})\d{4}$/) // 1022189730000 → 10-2218973
  if (m13) core = `${m13[1]}-${m13[2]}`
  else {
    const m = raw.match(/(\d{2})-?(\d{7})/)
    if (m) core = `${m[1]}-${m[2]}`
  }
  if (!core) return ''
  if (en) return `Registration No. ${core}${d ? ` (registered ${dateEnText})` : ''}`
  return `등록번호 제 ${core}호${d ? ` (등록일 ${d[0]}년 ${d[1]}월 ${d[2]}일)` : ''}`
}

const STATUS_LABELS = {
  registered: '등록',
  pending: '출원',
}
const STATUS_LABELS_EN = {
  registered: 'Registered',
  pending: 'Filed',
}

/**
 * Patents — 특허 목록.
 * hidden: true 인 특허는 방문자에게 보이지 않습니다. (등록이 확정되지 않은 특허를 잠시 감춰 둘 때)
 * 관리자에게는 흐리게 표시되고, 오른쪽의 "표시하기 / 숨기기" 버튼으로 바로 바꿀 수 있습니다.
 */
export default function Patents({ items = [], onEdit, onToggleHidden, focus = null, authorTool = null, order = null, reorderFor = null }) {
  const { isAdmin } = useAdminAuth()
  const { en, tr, loc } = useLang()

  const visible = isAdmin ? items : items.filter((p) => !p.hidden)
  if (visible.length === 0) return <p className="empty-state">{tr('등록된 특허가 없습니다.', 'No patents yet.')}</p>

  // 최근 날짜부터. 관리자가 순서를 저장했으면 그 순서대로
  const sorted = applyDraft(sortByOrder(visible, patentDate), order)

  return (
    <div>
      {sorted.map((raw) => {
        // 영어 화면: 영문 특허명이 제목 자리에 오고, 아래 작은 영문 줄은 숨깁니다.
        const pat = loc(raw, 'patents')
        const reorder = reorderFor?.(raw)
        return (
        <div
          key={pat.id}
          className={`patent-item admin-item${pat.hidden || authorTool?.isExcluded(pat) ? ' patent-hidden' : ''}${reorder ? ' is-research-reordering' : ''}${reorder?.justMoved ? ' is-just-moved' : ''}`}
          data-order-id={reorder ? raw.id : undefined}
        >
          {!reorder && <EditButton onClick={() => onEdit(raw)} />}
          {isAdmin && authorTool && (
            <button
              type="button"
              className={`pub-exclude-btn${authorTool.isExcluded(pat) ? ' is-excluded' : ''}`}
              onClick={() => authorTool.onToggle(raw)}
              title={`${authorTool.name}의 실적이 아닐 때, 이 사람의 모아보기에서만 뺍니다 (전체 특허 목록에는 그대로 남아요)`}
            >
              {authorTool.isExcluded(pat) ? '다시 포함' : '내 실적 아님'}
            </button>
          )}
          {isAdmin && onToggleHidden && !reorder && (
            <button
              type="button"
              className={`patent-hide-btn${pat.hidden ? ' is-hidden' : ''}`}
              onClick={() => onToggleHidden(raw)}
              title={pat.hidden ? '방문자에게 다시 보이게 합니다' : '방문자에게 보이지 않게 숨깁니다'}
            >
              {pat.hidden ? '표시하기' : '숨기기'}
            </button>
          )}
          <div className="pub-title" style={{ fontWeight: 600 }}>
            {pat.title}{' '}
            {/* 등록은 눈에 띄게, 출원은 차분하게 (교수님 요청) */}
            <span className={`badge ${pat.status === 'registered' ? 'badge-patent-reg' : 'badge-patent-filed'}`}>
              {(en ? STATUS_LABELS_EN : STATUS_LABELS)[pat.status] ?? pat.status}
            </span>
            {pat.hidden && <span className="badge badge-hidden">숨김 · 관리자에게만 보임</span>}
            {authorTool?.isExcluded(pat) && (
              <span className="badge badge-hidden">{authorTool.name} 실적에서 제외됨 · 관리자에게만 보임</span>
            )}
          </div>
          {/* 영어 제목은 한글 화면에서 보이지 않습니다 (교수님 요청). 영어 화면에서는 제목 자리에 쓰입니다. */}
          <div className="pub-venue">
            <FocusNames names={pat.inventors ?? []} focus={focus} />
          </div>
          {patentNumber(pat.number, pat.date, en, pat.status) && (
            <p className="patent-number">{patentNumber(pat.number, pat.date, en, pat.status)}</p>
          )}
          {pat.description && <p className="patent-desc">{pat.description}</p>}
          {reorder && <ReorderControls reorder={reorder} />}
        </div>
        )
      })}
    </div>
  )
}
