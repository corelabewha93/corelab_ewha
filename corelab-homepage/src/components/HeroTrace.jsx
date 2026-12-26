import { useEffect, useRef } from 'react'
import '../styles/hero-trace.css'
import { HAND_SHAPES } from './heroHands'

/**
 * 메인 인트로 — "I"에서 "We"로, 함께 고쳐 쓰는 한 문장 (약 6.5초)
 *
 *  0.3–1.75s  문장이 한 줄씩 써짐: "… Learn" → "Exploring How"  (가운데에는 "I")
 *  1.75–3.0s  금빛 손이 "I"를 가리킴
 *  2.4–4.0s   하늘빛 손이 연필 뒤쪽 지우개로 "I"를 지움 (지우개 가루)
 *  3.6–4.9s   장밋빛 손이 연필로 "We"를 씀
 *  4.7–5.25s  "Together"가 이어짐
 *  5.3–6.4s   문장이 흰색으로 모이며 모토 자리로 내려앉음 → 그 위로 CoRe Lab이 솟아오름(CSS)
 *  6.4s       문장이 제자리에 도착. 글자는 처음부터 실제 모토(.hero-motto) 하나라 바꿔치기가 없음. 캔버스는 손만 그리고 멈춤
 *
 * 손은 "학습자"입니다. 실제 손 비례의 윤곽을 가는 흰 선으로 그리고(heroHands.js), 소매와 연필만 학습자 색(금 · 하늘 · 장밋빛)으로 칠합니다.
 * 캔버스는 손과 지우개 가루만 그리고, 글자의 색 · 위치는 실제 모토(.hero-motto)의 글자를 직접 바꿉니다
 * (관리자가 모토를 바꿔도 "We"가 들어 있으면 같은 연출, 없으면 손 없이 문장만 써서 내려앉습니다).
 * 클릭 건너뛰기 · 재방문 · 동작 줄이기는 HeroIntro.jsx가 처리합니다(이 경우 캔버스는 그리지 않음).
 */

const END = 6.6
// 바깥(HeroIntro · hero-trace.css)과 맞춘 시각(초)
export const TRACE_RULE = 5.9 // 이름 아래 흰 가로선이 나타나는 때
export const GATHER_AT = 0 // 캔버스 시계가 시작되는 순간 = HeroIntro의 "시작" 신호
const SWAP = 6.4 // 모토가 제자리에 도착해 CSS 색(흰색 → 민트)에 넘겨지는 때

const COL = {
  A: [233, 196, 106], // 금
  B: [120, 196, 214], // 하늘
  C: [228, 164, 170], // 장밋빛(배꽃)
}

const T = {
  learn: [0.3, 0.9],
  sh: [1.0, 1.75],
  point: [1.75, 3.0],
  eraser: [2.4, 4.0],
  rub: [2.8, 3.8],
  pencil: [3.6, 4.9],
  write: [3.95, 4.6],
  tog: [4.7, 5.25],
  white: [5.3, 5.7],
  move: [5.6, 6.4],
}

const clamp = (x) => Math.max(0, Math.min(1, x))
const ease = (x) => (1 - Math.cos(Math.PI * clamp(x))) / 2
const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3)
const pr = (t, a, b) => clamp((t - a) / (b - a))
const smooth = (t, a, b) => ease(pr(t, a, b))
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${Math.max(0, Math.min(1, a))})`
const mixW = (c, w) => [c[0] + (255 - c[0]) * w, c[1] + (255 - c[1]) * w, c[2] + (255 - c[2]) * w]

// ───────────────────────── 손 (흰 선 드로잉) ─────────────────────────
// 손 모양 좌표는 heroHands.js. 모든 손의 "닿는 점"(손가락 끝 · 연필 끝 · 지우개 끝)이 (0,0)입니다.
const HAND_SIZE = 1.24 // 손 크기(글자 크기에 비례하는 sc에 곱함)
const SLEEVE = 46 // 소매가 옅어지며 사라지는 길이

/** 점들을 부드러운 곡선으로 잇습니다. */
function curve(a, closed = false) {
  const P = new Path2D()
  const n = a.length / 2
  P.moveTo(a[0], a[1])
  for (let i = 1; i < n - 1; i++) {
    P.quadraticCurveTo(a[2 * i], a[2 * i + 1], (a[2 * i] + a[2 * i + 2]) / 2, (a[2 * i + 1] + a[2 * i + 3]) / 2)
  }
  P.lineTo(a[2 * n - 2], a[2 * n - 1])
  if (closed) P.closePath()
  return P
}
/** 점들을 곧은 선으로 잇습니다(연필처럼 모서리가 살아야 하는 것). */
function straight(a) {
  const P = new Path2D()
  P.moveTo(a[0], a[1])
  for (let i = 2; i < a.length; i += 2) P.lineTo(a[i], a[i + 1])
  return P
}

/** 손목 양 끝에 이어지는 소매: 살짝 휜 소매 끝 두 줄 + 옅어지는 팔선 두 줄 */
function sleeveOf({ axis, wrist }) {
  const [ax, ay] = axis
  const along = (e) => e[0] * ax + e[1] * ay
  const across = (e) => -e[0] * ay + e[1] * ax
  const [w0, w1] = across(wrist[0]) < across(wrist[1]) ? wrist : [wrist[1], wrist[0]]
  const base = Math.max(along(w0), along(w1)) + 1
  const at = (d, c) => [ax * (base + d) - ay * c, ay * (base + d) + ax * c]
  const h0 = across(w0)
  const h1 = across(w1)
  const cuff = (d) => {
    const p = at(d, h0 - 4)
    const m = at(d - 9, (h0 + h1) / 2)
    const q = at(d, h1 + 4)
    const P = new Path2D()
    P.moveTo(p[0], p[1])
    P.quadraticCurveTo(m[0], m[1], q[0], q[1])
    return P
  }
  const area = cuff(0)
  const f1 = at(SLEEVE, h1 + 8)
  const f0 = at(SLEEVE, h0 - 8)
  area.lineTo(f1[0], f1[1])
  area.lineTo(f0[0], f0[1])
  area.closePath()
  return {
    skin: [straight([...w0, ...at(-3, h0)]), straight([...w1, ...at(-3, h1)])], // 손목 → 소매 속으로
    cuff: cuff(0),
    hem: cuff(7),
    area,
    sides: [
      straight([...at(0, h0 - 4), ...f0]),
      straight([...at(0, h1 + 4), ...f1]),
    ],
    from: at(0, (h0 + h1) / 2),
    to: at(SLEEVE, (h0 + h1) / 2),
  }
}

let HANDS = null
function buildHands() {
  HANDS = {}
  Object.entries(HAND_SHAPES).forEach(([kind, h]) => {
    HANDS[kind] = {
      hand: h.hand.map((a) => curve(a)),
      nail: h.nail.map((a) => curve(a)),
      pen: h.pen.map(straight),
      cover: [...h.mh, ...h.mp].map((a) => curve(a, true)),
      sleeve: sleeveOf(h),
    }
  })
}

/** 손 좌표계로 옮기고, 손 좌표 1단위가 화면 몇 px인지 돌려줍니다. */
function place(ctx, x, y, sc, rot, flipY) {
  const k = sc * HAND_SIZE
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.scale(k, flipY ? -k : k)
  return k
}
function fadeAlong(ctx, S, col, a) {
  const g = ctx.createLinearGradient(S.from[0], S.from[1], S.to[0], S.to[1])
  g.addColorStop(0, rgba(col, a))
  g.addColorStop(1, rgba(col, 0))
  return g
}
/** 손과 소매가 놓인 자리를 비웁니다(아래 글자가 비치지 않게). */
function clearUnder(ctx, H) {
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillStyle = '#000'
  H.cover.forEach((P) => ctx.fill(P))
  ctx.fillStyle = fadeAlong(ctx, H.sleeve, [0, 0, 0], 1)
  ctx.fill(H.sleeve.area)
}

/** 손 하나를 "완전히 또렷하게" 그립니다. kind: 'point' | 'eraser' | 'pencil' */
function paintHand(ctx, kind, x, y, sc, rot, col, flipY) {
  if (!HANDS) buildHands()
  const H = HANDS[kind]
  const S = H.sleeve
  ctx.save()
  const k = place(ctx, x, y, sc, rot, flipY)
  const px = (v) => (v * Math.max(0.8, sc / 0.75)) / k // 손 크기와 상관없이 선 굵기를 화면 px로
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.save()
  clearUnder(ctx, H)
  ctx.restore()
  // 소매(학습자 색)
  ctx.strokeStyle = fadeAlong(ctx, S, col, 0.95)
  ctx.lineWidth = px(1.6)
  S.sides.forEach((P) => ctx.stroke(P))
  ctx.strokeStyle = rgba(col, 0.55)
  ctx.lineWidth = px(1)
  ctx.stroke(S.hem)
  // 연필(학습자 색) → 손(흰 선) → 손톱(옅은 선)
  ctx.strokeStyle = rgba(col, 0.95)
  ctx.lineWidth = px(1.3)
  H.pen.forEach((P) => ctx.stroke(P))
  ctx.strokeStyle = 'rgba(255,255,255,0.94)'
  ctx.lineWidth = px(1.5)
  H.hand.forEach((P) => ctx.stroke(P))
  S.skin.forEach((P) => ctx.stroke(P))
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'
  ctx.lineWidth = px(1)
  H.nail.forEach((P) => ctx.stroke(P))
  ctx.strokeStyle = rgba(col, 0.95)
  ctx.lineWidth = px(1.9)
  ctx.stroke(S.cuff)
  ctx.restore()
}

/** 손이 놓인 자리의 글자를 가립니다(alpha만큼). */
function eraseUnder(ctx, kind, x, y, sc, rot, flipY, alpha) {
  ctx.save()
  place(ctx, x, y, sc, rot, flipY)
  ctx.globalAlpha = alpha
  clearUnder(ctx, HANDS[kind])
  ctx.restore()
}

/**
 * 손을 그립니다. 나타나거나 사라지는 중(alpha < 1)에는 따로 그린 그림을 투명도로 얹어,
 * 윤곽이 겹쳐 비치는 일(마디처럼 보임) 없이 부드럽게 나타나고 사라지게 합니다.
 */
function drawHand(ctx, s, kind, x, y, sc, rot, col, flipY, alpha) {
  if (alpha <= 0.003) return
  if (!HANDS) buildHands()
  if (alpha >= 0.999 || !s.off) {
    paintHand(ctx, kind, x, y, sc, rot, col, flipY)
    return
  }
  eraseUnder(ctx, kind, x, y, sc, rot, flipY, alpha)
  s.off.clearRect(0, 0, s.W, s.H)
  paintHand(s.off, kind, x, y, sc, rot, col, flipY)
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.drawImage(s.offCv, 0, 0)
  ctx.restore()
}

// ───────────────────────── 화면 읽기 · 문장 배치 ─────────────────────────
/** transform(등장 효과의 이동)을 빼고 요소의 원래 자리를 돌려줍니다. */
function restRect(el, cvRect) {
  const r = el.getBoundingClientRect()
  let ty = 0
  let tx = 0
  const tf = getComputedStyle(el).transform
  if (tf && tf !== 'none') {
    const m = new DOMMatrixReadOnly(tf)
    tx = m.e
    ty = m.f
  }
  return { left: r.left - cvRect.left - tx, top: r.top - cvRect.top - ty, width: r.width, height: r.height }
}

/** 화면 크기 · 글꼴이 정해진 뒤 한 번(창 크기가 바뀌면 다시) 장면의 자리를 잽니다. */
function layout(ctx, s, host, cv) {
  const cvRect = cv.getBoundingClientRect()
  const mottoEl = host.querySelector('.hero-motto')
  const nameEl = host.querySelector('.hero-name')
  if (!mottoEl || !nameEl) return false
  const cs = getComputedStyle(mottoEl)
  const fs = parseFloat(cs.fontSize) || 56
  s.fs = fs
  // 실제 모토의 글꼴(모양 · 굵기 · 글꼴 이름)을 그대로 읽어 씀 — CSS에서 글꼴을 바꿔도 캔버스 문장과 어긋나지 않음
  s.font = `${cs.fontStyle} ${cs.fontWeight} ${fs}px ${cs.fontFamily}`
  s.ls = parseFloat(cs.letterSpacing) || 0
  ctx.font = s.font
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${s.ls}px`
  const mt = ctx.measureText('Hg')
  const asc = mt.fontBoundingBoxAscent || fs * 0.95
  const desc = mt.fontBoundingBoxDescent || fs * 0.3
  const lhRaw = parseFloat(cs.lineHeight)
  const LH = Number.isFinite(lhRaw) ? lhRaw : asc + desc
  s.LH = LH

  resetMotto(mottoEl) // 이동 · 가림이 걸려 있으면 풀고 원래 자리를 잽니다.
  s.cv = cv
  s.motto = mottoEl
  s.wraps = ['.mt-hand', '.mt-pen', '.mt-rest'].map((q) => mottoEl.querySelector(q))
  s.iEl = mottoEl.querySelector('.mt-i')
  const words = Array.from(mottoEl.querySelectorAll('.mt-w'), (el) => {
    const r = el.getClientRects()[0]
    const chars = Array.from(el.querySelectorAll('.mt-ch'))
    return { el, chars, w: chars.map((c) => c.textContent).join(''), top: r.top - cvRect.top, left: r.left - cvRect.left, width: r.width }
  })
  if (!words.length) return false
  const tops = []
  words.forEach((w) => {
    if (!tops.some((t) => Math.abs(t - w.top) < 4)) tops.push(w.top)
  })
  tops.sort((a, b) => a - b)
  words.forEach((w) => {
    w.line = tops.findIndex((t) => Math.abs(t - w.top) < 4)
  })
  const lines = []
  words.forEach((w) => {
    ;(lines[w.line] = lines[w.line] || []).push(w)
  })
  const weIdx = words.findIndex((w) => w.w === 'We')
  s.hasWe = weIdx >= 0
  const roles = words.map((w, i) => {
    if (!s.hasWe) return { ...w, grp: 'tog', gi: i }
    if (i < weIdx) return { ...w, grp: 'sh', gi: i }
    if (i === weIdx) return { ...w, grp: 'we', gi: 0 }
    if (i === weIdx + 1) return { ...w, grp: 'learn', gi: 0 }
    return { ...w, grp: 'tog', gi: i - weIdx - 2 }
  })
  s.roles = roles
  s.nLines = lines.length
  s.groups = {}
  roles.forEach((r) => {
    ;(s.groups[r.grp] = s.groups[r.grp] || []).push(r)
  })

  const nr = restRect(nameEl, cvRect)
  const lineTops = lines.map((ln) => Math.min(...ln.map((w) => w.top)))
  const pitch = lineTops.length > 1 ? lineTops[1] - lineTops[0] : LH
  s.endBase = (i) => lineTops[i] + asc
  const y0 = nr.top + nr.height * 0.62
  s.startBase = (i) => y0 + (i - (s.nLines - 1) / 2) * pitch
  s.sc = (0.85 * fs) / 58
  return true
}

// ───────────────────────── 모토 글자 다루기 ─────────────────────────
// 글자는 처음부터 끝까지 실제 모토(DOM) 하나만 씁니다. 캔버스에 따로 그렸다가 바꿔치기하지 않으므로
// 색이 바뀔 때 깜빡이거나 위치가 어긋나는 일이 없습니다. 캔버스는 손과 지우개 가루만 그립니다.
function resetMotto(el) {
  el.querySelectorAll('.mt-w, .mt-ch, .mt-i, .mt-hand, .mt-pen, .mt-rest').forEach((n) => n.removeAttribute('style'))
}

function paintChar(el, color) {
  if (el && el.style.color !== color) el.style.color = color
}

/** 손 모양(다각형)을 화면 좌표로 옮깁니다. place()와 같은 변환입니다. */
function toScreen(a, x, y, sc, rot, flipY) {
  const k = sc * HAND_SIZE
  const c = Math.cos(rot) * k
  const n = Math.sin(rot) * k
  const f = flipY ? -1 : 1
  const out = []
  for (let i = 0; i < a.length; i += 2) out.push([x + c * a[i] - n * f * a[i + 1], y + n * a[i] + c * f * a[i + 1]])
  return out
}

/** 구멍(다각형)들 자리만 비운 clip-path. 바깥 테두리와 반대 방향으로 돌아야 구멍이 됩니다. */
function clipOutside(el, polys, cvRect) {
  if (!el) return
  if (!polys.length) {
    if (el.style.clipPath) el.style.clipPath = ''
    return
  }
  const r = el.getBoundingClientRect()
  const ox = r.left - cvRect.left
  const oy = r.top - cvRect.top
  let d = 'M-4000 -4000H4000V4000H-4000Z'
  polys.forEach((p) => {
    let area = 0
    p.forEach(([x, y], i) => {
      const [u, v] = p[(i + 1) % p.length]
      area += x * v - u * y
    })
    const q = area > 0 ? [...p].reverse() : p
    d += 'M' + q.map(([x, y]) => `${(x - ox).toFixed(1)} ${(y - oy).toFixed(1)}`).join('L') + 'Z'
  })
  el.style.clipPath = `path('${d}')`
}

/** 단어 묶음(grp)에 타이핑 진행을 나눠 줍니다: 단어별로 지금 보이는 글자 수(소수 = 마지막 글자가 나타나는 중) */
function typedCount(group, p) {
  const total = group.reduce((a, w) => a + w.w.length + 1, 0) - 1
  let left = p * total
  return group.map((w) => {
    const n = Math.max(0, Math.min(w.w.length, left))
    left -= w.w.length + 1
    return n
  })
}

function draw(ctx, s, t) {
  const { W, H, fs } = s
  ctx.clearRect(0, 0, W, H)
  const G = s.groups
  const white = smooth(t, T.white[0], T.white[1])
  const move = smooth(t, T.move[0], T.move[1])
  const hands = s.hasWe

  const iVis = pr(t, T.learn[0], T.learn[0] + 0.15)
  const erased = smooth(t, T.rub[0], T.rub[1])
  const we = pr(t, T.write[0], T.write[1])

  // 묶음별 타이핑 진행
  const prog = {
    sh: pr(t, ...T.sh),
    learn: pr(t, ...T.learn),
    tog: pr(t, ...T.tog),
  }
  if (!s.hasWe) prog.tog = pr(t, T.learn[0], T.sh[1])
  const cnt = {}
  Object.keys(G).forEach((g) => {
    if (g === 'we') return
    cnt[g] = typedCount(G[g], prog[g] ?? 0)
  })

  const colOf = (grp) => (grp === 'sh' ? COL.B : grp === 'we' ? COL.C : s.hasWe ? COL.A : COL.B)
  const finalA = 0.9 // 실제 모토의 투명도(rgba(255,255,255,.9))와 맞춤
  const a = 1 - (1 - finalA) * white

  const pos = {} // 손이 따라갈 자리
  s.roles.forEach((r) => {
    // 모든 단어의 가로 자리는 "완성된 문장" 그대로이고, 시작 위치에서 모토 자리까지 위아래로만 움직입니다.
    const y = s.startBase(r.line) + (s.endBase(r.line) - s.startBase(r.line)) * move
    const off = y - s.endBase(r.line)
    r.el.style.top = `${off.toFixed(2)}px`
    const c = mixW(colOf(r.grp), white)
    if (r.grp === 'we') {
      r.chars.forEach((ch) => paintChar(ch, we > 0 ? rgba(c, a) : 'transparent'))
      // "I"는 "We" 자리의 오른쪽 끝에 붙여 두어, 처음에는 "I Learn"이 자연스럽게 읽히고 "We"가 들어올 왼쪽 자리는 비워 둡니다.
      paintChar(s.iEl, rgba(mixW(COL.A, white), (1 - erased) * iVis))
      pos.wI = s.iEl ? s.iEl.getBoundingClientRect().width : 0
      pos.wWe = r.width
      pos.xWe = r.left
      pos.xI = r.left + r.width - pos.wI
      pos.y = y
    } else {
      const n = cnt[r.grp][r.gi]
      const f = Math.floor(n)
      r.chars.forEach((ch, i) => paintChar(ch, i < f ? rgba(c, a) : i === f && n > f ? rgba(c, a * (n - f)) : 'transparent'))
    }
  })

  const cvRect = s.cv.getBoundingClientRect()
  const handHoles = []
  const penHoles = []
  const restHoles = []
  // "We"는 연필이 지나간 데까지만 보입니다.
  if (we > 0 && we < 1) {
    const x0 = pos.xWe + pos.wWe * we
    const x1 = pos.xWe + pos.wWe + 4
    restHoles.push([[x0, pos.y - fs], [x1, pos.y - fs], [x1, pos.y + fs * 0.4], [x0, pos.y + fs * 0.4]])
  }
  /** 손을 그리고, 그 아래 글자가 비치지 않도록 가릴 자리를 모아 둡니다. */
  const hand = (kind, x, y, sc, rot, col, flipY, k) => {
    drawHand(ctx, s, kind, x, y, sc, rot, col, flipY, k)
    if (k < 0.35) return
    HAND_SHAPES[kind].mh.forEach((p) => handHoles.push(toScreen(p, x, y, sc, rot, flipY)))
    HAND_SHAPES[kind].mp.forEach((p) => penHoles.push(toScreen(p, x, y, sc, rot, flipY)))
  }
  const clipAll = () => [handHoles, penHoles, restHoles].forEach((p, i) => clipOutside(s.wraps[i], p, cvRect))

  if (!hands || pos.y === undefined) return
  const { xI, xWe, y, wI, wWe } = pos
  const sc = s.sc
  const inOut = (a, b, e = 0.35) => Math.min(easeOut(pr(t, a, a + e)), 1 - ease(pr(t, b - e, b)))

  // 지우개 가루
  if (t > T.rub[0] && t < T.rub[1] + 0.7) {
    for (let i = 0; i < 12; i++) {
      const st = T.rub[0] + i * 0.08
      const u = pr(t, st, st + 0.6)
      if (u <= 0 || u >= 1) continue
      const px = xI + wI / 2 + (((i * 37) % 17) - 8) * 1.2 + u * (i % 2 ? 1 : -1) * 10
      const py = y + 4 + u * u * 34
      ctx.fillStyle = `rgba(250,246,236,${0.75 * (1 - u)})`
      ctx.beginPath()
      ctx.arc(px, py, 1.6, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // 1) 금빛 손이 "I"를 가리킴
  {
    const k = inOut(...T.point)
    const tap = Math.sin(Math.PI * pr(t, 2.2, 2.6)) * 4
    hand('point', xI + wI * 0.1 - tap * 0.5 - (1 - k) * 60 * sc, y + fs * 0.12 + tap * 0.5 + (1 - k) * 60 * sc, sc, Math.PI * 0.73, COL.A, true, k)
  }
  // 2) 하늘빛 손이 지우개로 "I"를 지움
  {
    const k = inOut(...T.eraser)
    const rub = t > T.rub[0] && t < T.rub[1] ? Math.sin((t - T.rub[0]) * 30) * 6 * sc : 0
    hand('eraser', xI + wI / 2 + rub + (1 - k) * 70 * sc, y - fs * 0.3 + (1 - k) * 70 * sc, sc * 0.92, 0.62, COL.B, true, k)
  }
  // 3) 장밋빛 손이 연필로 "We"를 씀
  {
    const k = inOut(...T.pencil)
    const bob = t > T.write[0] && t < T.write[1] ? Math.sin((t - T.write[0]) * 26) * 2.6 * sc : 0
    const tipX = xWe + wWe * we
    hand('pencil', tipX + (1 - k) * 70 * sc, y - fs * 0.22 + bob - (1 - k) * 70 * sc, sc * 0.92, -0.62, COL.C, false, k)
  }
  clipAll()
}

export default function HeroTrace({ animated, skipped = false, onGo, onStall }) {
  const ref = useRef(null)
  const goRef = useRef(onGo)
  const stallRef = useRef(onStall)
  useEffect(() => {
    goRef.current = onGo
    stallRef.current = onStall
  })
  useEffect(() => {
    const cv = ref.current
    if (!cv || !animated || skipped) {
      if (cv) cv.getContext('2d').clearRect(0, 0, cv.width, cv.height)
      return undefined
    }
    const ctx = cv.getContext('2d')
    const host = cv.parentElement
    const s = { W: 0, H: 0 }
    let ok = false
    let raf = 0
    let guard = 0
    let cancelled = false
    const size = () => {
      s.W = host.clientWidth || window.innerWidth
      s.H = host.clientHeight || window.innerHeight
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      cv.width = Math.round(s.W * dpr)
      cv.height = Math.round(s.H * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      s.offCv = s.offCv || document.createElement('canvas')
      s.offCv.width = cv.width
      s.offCv.height = cv.height
      s.off = s.offCv.getContext('2d')
      s.off.setTransform(dpr, 0, 0, dpr, 0, 0)
      ok = layout(ctx, s, host, cv)
    }
    const onResize = () => size()
    const finish = () => {
      ctx.clearRect(0, 0, s.W, s.H)
      const m = s.motto
      if (!m || m.classList.contains('mt-done')) return
      resetMotto(m)
      m.classList.add('mt-done')
    }
    let t0 = 0
    let went = false
    let last = 0
    let frames = 0
    // 연출이 끊기면(=프레임이 안 오거나 한참 뒤에 이어지면) 어색한 중간 장면에 멈추지 않고 완성된 화면으로 바로 넘어갑니다.
    // 예) 문자·메신저의 링크로 열 때 페이지가 잠깐 '보이지 않는 상태'로 시작하면 브라우저가 프레임을 멈춰 둡니다.
    const bail = () => {
      if (cancelled) return
      cancelled = true
      cancelAnimationFrame(raf)
      ctx.clearRect(0, 0, s.W, s.H)
      stallRef.current?.()
    }
    const tick = () => {
      if (cancelled) return
      const now = performance.now()
      if (last && now - last > 700) {
        bail()
        return
      }
      last = now
      frames += 1
      const t = (now - t0) / 1000
      if (!went) {
        went = true
        goRef.current?.()
      }
      if (ok && !s.motto.isConnected) ok = layout(ctx, s, host, cv)
      if (ok && t < SWAP) draw(ctx, s, t)
      else finish()
      if (t < END) raf = requestAnimationFrame(tick)
    }
    // 모토 글꼴이 준비된 뒤에 시계를 시작합니다(늦어도 1.2초). 그래야 문장 폭 · 자리가 정확합니다.
    const fontReady = Promise.race([
      // 글꼴 파일을 못 받아 와도(폰 네트워크 문제 등) 인트로가 멈추지 않게 실패는 무시
      Promise.all([
        document.fonts?.load?.('500 40px "Playfair Display"'),
        document.fonts?.load?.('italic 500 40px "EB Garamond"'),
      ]).catch(() => {}),
      new Promise((r) => setTimeout(r, 1200)),
    ])
    fontReady.then(() => {
      if (cancelled) return
      if (document.visibilityState === 'hidden') {
        bail()
        return
      }
      size()
      t0 = performance.now()
      // 시작 뒤 2.5초가 지났는데 프레임이 몇 장밖에 안 그려졌다면 화면이 멈춘 것으로 보고 넘어갑니다.
      guard = setTimeout(() => {
        if (frames < 12) bail()
      }, 2500)
      raf = requestAnimationFrame(tick)
    })
    const onVis = () => {
      if (document.visibilityState === 'hidden') bail()
    }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('resize', onResize)
    return () => {
      cancelled = true
      clearTimeout(guard)
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('resize', onResize)
      if (s.motto) resetMotto(s.motto)
    }
  }, [animated, skipped])
  return <canvas ref={ref} className="hero-chalk hero-trace-canvas" aria-hidden="true" />
}
