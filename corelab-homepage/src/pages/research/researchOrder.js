/**
 * Research "순서 바꾸기" 도우미.
 *  - Publications · Dissertations: 연도별로 묶여 보이므로 같은 연도 안에서만 옮깁니다. (목록에 저장된 차례 = 보이는 차례)
 *  - Projects · Patents: 기본은 최근 날짜 순. 관리자가 순서를 저장하면 그 순서(order)대로 보입니다.
 *  - Systems & Tools: 목록에 저장된 차례대로 보입니다.
 */

/** 순서를 저장한 적 없는(새로 추가한) 항목은 최근 날짜 순으로 맨 앞에, 나머지는 저장한 순서대로 (Lab Life와 같은 규칙) */
export function sortByOrder(list, dateOf) {
  const has = (x) => Number.isFinite(x.order)
  const fresh = list.filter((x) => !has(x)).sort((a, b) => (dateOf(b) ?? '').localeCompare(dateOf(a) ?? ''))
  const fixed = list.filter(has).sort((a, b) => a.order - b.order)
  return [...fresh, ...fixed]
}

export const projectDate = (p) => p.start
export const patentDate = (p) => p.date

/** ids(임시 순서)대로 늘어놓기. ids에 없는 항목은 맨 뒤에 */
export function applyDraft(list, ids) {
  if (!ids) return list
  const rank = new Map(ids.map((id, i) => [id, i]))
  return [...list].sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9))
}

const isThesis = (p) => p.type === 'other'

/** 탭마다: 어느 목록의 어떤 항목을, 어떤 묶음 안에서 옮기는지 */
export const ORDER_TABS = {
  publications: { dataKey: 'publications', pick: (p) => !isThesis(p), groupOf: (p) => p.year ?? '기타' },
  theses: { dataKey: 'publications', pick: isThesis, groupOf: (p) => p.year ?? '기타' },
  projects: { dataKey: 'projects', dateOf: projectDate },
  patents: { dataKey: 'patents', dateOf: patentDate },
  tools: { dataKey: 'tools' },
}

/** 그 탭에 지금 보이는 순서대로의 항목 목록 */
export function itemsOf(data, tab) {
  const { dataKey, pick, dateOf } = ORDER_TABS[tab]
  const list = (data?.[dataKey] ?? []).filter(pick ?? (() => true))
  return dateOf ? sortByOrder(list, dateOf) : list
}

/** 같은 묶음 안에서 항목을 옮긴 새 id 순서. to: -1 / 1 / 'first' / 'last' */
export function moveInDraft(items, ids, tab, id, to) {
  const { groupOf } = ORDER_TABS[tab]
  const group = new Map(items.map((x) => [x.id, groupOf ? groupOf(x) : '']))
  const same = ids.filter((x) => group.get(x) === group.get(id))
  const i = same.indexOf(id)
  const j = to === 'first' ? 0 : to === 'last' ? same.length - 1 : i + to
  if (i < 0 || j < 0 || j >= same.length || i === j) return ids
  same.splice(j, 0, same.splice(i, 1)[0])
  let k = 0
  return ids.map((x) => (group.get(x) === group.get(id) ? same[k++] : x))
}

/** 저장: 최신 데이터(data)에 임시 순서를 반영합니다. 다른 탭의 항목과 내용은 건드리지 않습니다. */
export function writeOrder(data, tab, ids) {
  const { dataKey, pick, dateOf } = ORDER_TABS[tab]
  const list = data[dataKey] ?? []
  const rank = new Map(ids.map((id, i) => [id, i]))
  if (dateOf) {
    // 바꾸는 사이 새로 추가된 항목은 번호를 매기지 않아 날짜 순으로 맨 앞에 보입니다.
    list.forEach((x) => {
      if (rank.has(x.id)) x.order = rank.get(x.id) + 1
    })
    return data
  }
  // 옮긴 항목들이 있던 자리끼리만 바꿔 넣습니다. (논문을 옮겨도 학위논문의 자리는 그대로)
  const movable = (x) => rank.has(x.id) && (!pick || pick(x))
  const queue = list.filter(movable).sort((a, b) => rank.get(a.id) - rank.get(b.id))
  let k = 0
  data[dataKey] = list.map((x) => (movable(x) ? queue[k++] : x))
  return data
}
