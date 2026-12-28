import { EditButton } from '../../components/admin/AdminControls'
import { PROJECT_MEMBER_ROLES } from '../../admin/schemas'
import FocusNames from './FocusNames'
import { rosteredMembers, STUDENT_ROLES } from './studentRoster'
import ReorderControls from '../../components/admin/ReorderControls'
import { applyDraft, projectDate, sortByOrder } from './researchOrder'
import { useLang } from '../../i18n/LangContext'

const ROLE_EN = { 박사후연구원: 'Postdoctoral Researchers', 학생연구원: 'Student Researchers' }

function isOngoing(end) {
  if (!end) return true
  const endDate = new Date(`${end}-01`)
  return endDate >= new Date(new Date().getFullYear(), new Date().getMonth(), 1)
}

function formatMonth(ym) {
  if (!ym) return ''
  const [y, m] = ym.split('-')
  return `${y}.${m}`
}

/** 시작~종료 월로 과제 기간(년)을 셉니다. 예: 2021-07 ~ 2024-06 → 3 */
function yearsOf(start, end) {
  if (!start || !end) return null
  const [sy, sm] = start.split('-').map(Number)
  const [ey, em] = end.split('-').map(Number)
  const months = (ey - sy) * 12 + (em - sm) + 1
  return months >= 12 ? Math.round(months / 12) : null
}

function formatWon(n) {
  if (n == null || n === '' || Number.isNaN(Number(n))) return ''
  return `${Number(n).toLocaleString('ko-KR')}원`
}

/** 예전에 입력된 박사과정·석사과정·학부연구생은 모두 "학생연구원"으로 묶어 보여줍니다. */

/** 참여연구진을 박사후연구원 → 학생연구원 순으로 묶고, 각 묶음 안에서 이름을 가나다순으로 돌려줍니다. */
function groupMembers(members = []) {
  const labelOf = (role) => (STUDENT_ROLES.has(role) ? '학생연구원' : role)
  const order = [...PROJECT_MEMBER_ROLES]
  members.forEach((m) => m.role && !order.includes(labelOf(m.role)) && order.push(labelOf(m.role)))
  return order
    .map((role) => ({
      role,
      names: members
        .filter((m) => m.name && labelOf(m.role) === role)
        .map((m) => m.name)
        .sort((x, y) => {
          // 한글 이름 가나다순, 영문 이름(외국인 연구원)은 맨 뒤
          const hx = /[가-힣]/.test(x)
          const hy = /[가-힣]/.test(y)
          return hx === hy ? x.localeCompare(y, 'ko') : hx ? -1 : 1
        }),
    }))
    .filter((g) => g.names.length > 0)
}

/**
 * Projects — 임규연 교수가 연구책임자인 연구과제.
 * 여러 해에 걸친 연속과제는 한 줄로 묶어, 전체 기간과 총 연구비를 보여줍니다.
 * 왼쪽에는 과제 기간(시작–종료 연도), 오른쪽에는 과제명 · 지원기관 · 사업명/규모 · 연구비 · 참여연구진.
 */
export default function Projects({ items = [], onEdit, focus = null, order = null, reorderFor = null }) {
  const { en, tr, loc } = useLang()
  if (items.length === 0) return <p className="empty-state">{tr('등록된 연구과제가 없습니다.', 'No research projects yet.')}</p>

  // 최근에 시작한 과제부터. 관리자가 순서를 저장했으면 그 순서대로
  const sorted = applyDraft(sortByOrder(items, projectDate), order)

  return (
    <div className="pubs">
      {sorted.map((raw) => {
        const proj = loc(raw, 'projects')
        const reorder = reorderFor?.(raw)
        const ongoing = isOngoing(proj.end)
        const sy = proj.start?.slice(0, 4)
        const ey = proj.end?.slice(0, 4)
        const years = yearsOf(proj.start, proj.end)
        const groups = groupMembers(rosteredMembers(proj))
        return (
          <section key={proj.id} className="pub-year-group project-group">
            <h3 className="pub-year-title project-years">
              {sy}
              {ey && ey !== sy ? <span className="project-years-end">–{ey}</span> : null}
            </h3>
            <div
              className={`project-item admin-item${reorder ? ' is-research-reordering' : ''}${reorder?.justMoved ? ' is-just-moved' : ''}`}
              data-order-id={reorder ? raw.id : undefined}
            >
              {!reorder && <EditButton onClick={() => onEdit(raw)} />}
              <p className="pub-title">
                {proj.title}
                {ongoing ? (
                  <span className="badge ongoing">{tr('진행 중', 'Ongoing')}</span>
                ) : (
                  <span className="badge badge-done">
                    <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true" focusable="false">
                      <path d="M3.2 8.6l3 3 6.6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    {tr('종료', 'Completed')}
                  </span>
                )}
              </p>

              {(proj.funder || proj.program || proj.scale) && (
                <p className="project-line">
                  {proj.funder && <span>{proj.funder}</span>}
                  {proj.funder && proj.program && <span className="project-sep">|</span>}
                  {proj.program && <span>{proj.program}</span>}
                  {proj.scale && <span className="pub-type-tag project-scale">{proj.scale}</span>}
                </p>
              )}

              <p className="project-line project-meta">
                <span>
                  {formatMonth(proj.start)} – {proj.end ? formatMonth(proj.end) : tr('진행 중', 'present')}
                  {years ? tr(` (${years}년)`, ` (${years} ${years === 1 ? 'year' : 'years'})`) : ''}
                </span>
                {proj.budget ? (
                  <>
                    <span className="project-sep">·</span>
                    <span>
                      {tr('총 연구비', 'Total funding')}{' '}
                      <strong className="project-budget">
                        {en ? `KRW ${Number(proj.budget).toLocaleString('en-US')}` : formatWon(proj.budget)}
                      </strong>
                    </span>
                  </>
                ) : null}
              </p>

              {/* 연구책임자(임규연 교수)는 모든 과제에 공통이라 참여연구진 앞에 항상 표시합니다 (교수님 요청) */}
              <div className="project-members">
                <span className="project-members-label">{tr('참여연구진', 'Research Team')}</span>
                <span className="project-members-list">
                  <span className="project-members-group project-members-pi">
                    <span className="project-members-role">{tr('연구책임자', 'Principal Investigator')}</span>
                    <span className="project-members-names">
                      <FocusNames names={[tr('임규연', 'Kyu Yon Lim')]} focus={focus} />
                    </span>
                  </span>
                    {groups.map((g) => (
                      <span key={g.role} className="project-members-group">
                        <span className="project-members-role">{en ? ROLE_EN[g.role] ?? g.role : g.role}</span>
                        <span className="project-members-names">
                          <FocusNames names={g.names} focus={focus} />
                        </span>
                      </span>
                    ))}
                </span>
              </div>

              {/* 과제 소개 문장은 화면에서 뺍니다 (교수님 요청). 데이터는 관리자 화면에 그대로 남아 있습니다. */}
              {reorder && <ReorderControls reorder={reorder} />}
            </div>
          </section>
        )
      })}
    </div>
  )
}
