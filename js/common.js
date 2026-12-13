// common.js — 화면 공용 헬퍼 + 집계 (진행자·참가자 공용)

export const MARKS = ['①', '②', '③', '④', '⑤', '⑥'];
export const STEPS = ['질문', '투표', '우리 결과', '주민 56명', '이야기'];
export const INITIAL = { phase: 'lobby', index: 0, step: 0, resetAt: 0 };

/** h('div', {class:'x', onclick}, ...children) */
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;          // data.js의 고정 문구(<b>)에만 쓴다
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat(9).filter(c => c != null && c !== false));
  return el;
}

/** 같은 틱의 렌더 호출을 하나로 묶는다 */
export function batcher(fn) {
  let q = false;
  return () => { if (q) return; q = true; setTimeout(() => { q = false; fn(); }, 0); };
}

const asArr = v => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []);

/** 휴대폰 투표 + 현장 집계(손들기·스티커)를 합친 보기별 인원 */
export function tally(q, votes, manual) {
  const counts = q.options.map(() => 0);
  let phone = 0;
  for (const v of Object.values(votes || {})) {
    const c = asArr(v?.c).filter(i => Number.isInteger(i) && i >= 0 && i < counts.length);
    if (!c.length) continue;
    phone++;
    for (const i of new Set(c)) counts[i]++;
  }
  const m = manual || {};
  q.options.forEach((_, i) => { counts[i] += Math.max(0, Number(m[`o${i}`] || 0)); });
  const onsite = Math.max(0, Number(m.people || 0));
  return { counts, phone, onsite, total: phone + onsite };
}

/** 값 배열 → 순위 배열 (null·0은 순위 없음, 동점은 같은 순위) */
export function ranks(values) {
  return values.map(v => (v == null || v <= 0 ? null : 1 + values.filter(x => x != null && x > v).length));
}
export const topIdx = values => ranks(values).map((r, i) => (r === 1 ? i : -1)).filter(i => i >= 0);

export const fmtSurvey = (q, i) => {
  const s = q.survey, v = s.values[i];
  if (v == null) return '–';
  if (s.kind === 'pct') return `${v.toFixed(1)}%` + (s.counts?.[i] != null ? ` (${s.counts[i]}명)` : '');
  return `${v}${s.unit}`;
};

/** 막대 목록. values: 숫자|null 배열, label(i): 오른쪽 글자, tone: 'ours'|'survey' */
export function bars(q, values, label, tone) {
  const max = Math.max(1, ...values.filter(v => v != null));
  const rk = ranks(values);
  return h('div', { class: `bars ${tone}` },
    q.options.map((o, i) => {
      const v = values[i];
      return h('div', { class: `bar${rk[i] === 1 ? ' top' : ''}${v == null ? ' na' : ''}` },
        h('div', { class: 'bl' }, h('span', { class: 'mk' }, MARKS[i]), o.t,
          rk[i] && rk[i] <= 3 ? h('span', { class: `rk r${rk[i]}` }, `${rk[i]}위`) : null),
        h('div', { class: 'bt' },
          h('div', { class: 'bf', style: { width: v == null ? '0%' : `${Math.max(v > 0 ? 3 : 0, (v / max) * 100)}%` } }),
          h('span', { class: 'bv' }, label(i)))
      );
    })
  );
}

export const names = (q, idx) => idx.map(i => q.options[i].t).join(' · ');
