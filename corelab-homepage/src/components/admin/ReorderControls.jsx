import '../../styles/research-order.css'

/**
 * 순서 바꾸기 버튼 줄 (관리자 전용): 맨 위로 · 위로 · 현재 위치 · 아래로 · 맨 아래로
 * reorder = { index, count, move(to) }  — to: -1(위) / 1(아래) / 'first' / 'last'
 */
export default function ReorderControls({ reorder }) {
  const { index, count, move } = reorder
  if (count < 2) return null // 옮길 곳이 없음
  const top = index === 0
  const bottom = index === count - 1
  return (
    <div className="reorder-controls pub-reorder-controls research-reorder-controls">
      <button type="button" className="is-wide" onClick={() => move('first')} disabled={top}>
        맨 위로
      </button>
      <button type="button" onClick={() => move(-1)} disabled={top} aria-label="위로" title="위로">
        ▲
      </button>
      <span className="reorder-pos" aria-live="polite">
        {index + 1} / {count}
      </span>
      <button type="button" onClick={() => move(1)} disabled={bottom} aria-label="아래로" title="아래로">
        ▼
      </button>
      <button type="button" className="is-wide" onClick={() => move('last')} disabled={bottom}>
        맨 아래로
      </button>
    </div>
  )
}
