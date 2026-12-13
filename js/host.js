// host.js — 진행자(프로젝터) 화면
import { EVENT } from './config.js';
import { PARTS, QUESTIONS } from './data.js';
import { watch, set, update, remove, onConnection, hostSignIn, MODE, DEMO, PROJECT } from './db.js';
import { h, batcher, tally, ranks, topIdx, fmtSurvey, bars, names, MARKS, STEPS, INITIAL } from './common.js';

const app = document.getElementById('app');
const ctl = document.getElementById('ctl');
const S = { state: null, votes: {}, manual: {}, joined: {}, connected: MODE !== 'firebase', ready: false, err: '', showManual: false };
const render = batcher(draw);
window.addEventListener('dberror', e => { S.err = `데이터베이스 연결 오류: ${e.detail.code}\n프로젝트 ${PROJECT} · 경로 jigok/${e.detail.path}\nFirebase 콘솔 > Realtime Database > 규칙에 jigok 블록이 있는지 확인하세요.`; render(); });

// ── 시작 ────────────────────────────────────────────────────
(async () => {
  // 익명 로그인이 꺼져 있어도 규칙이 공개(.write: true)면 그대로 진행한다
  try { await hostSignIn(); } catch (e) { console.warn('익명 로그인 생략:', e.code || e.message); }
  S.ready = true;
  watch('state', v => { S.state = { ...INITIAL, ...(v || {}) }; render(); });
  watch('votes', v => { S.votes = v || {}; render(); });
  watch('manual', v => { S.manual = v || {}; render(); });
  watch('joined', v => { S.joined = v || {}; render(); });
  onConnection(c => { S.connected = c; document.body.classList.toggle('offline', !c); });
  render();
})();

const st = () => S.state || INITIAL;
const Q = () => QUESTIONS[st().index];
const put = patch => set('state', { ...st(), ...patch }).catch(e => alert(`저장 실패: ${e.code || e.message}\n(Firebase 규칙에 jigok 블록이 있는지 확인)`));

// ── 조작 ────────────────────────────────────────────────────
function next() {
  const s = st();
  if (s.phase === 'lobby') return put({ phase: 'q', index: 0, step: 0 });
  if (s.phase === 'end') return;
  if (s.step < STEPS.length - 1) return put({ step: s.step + 1 });
  if (s.index < QUESTIONS.length - 1) return put({ index: s.index + 1, step: 0 });
  put({ phase: 'end' });
}
function prev() {
  const s = st();
  if (s.phase === 'end') return put({ phase: 'q', index: QUESTIONS.length - 1, step: STEPS.length - 1 });
  if (s.phase !== 'q') return;
  if (s.step > 0) return put({ step: s.step - 1 });
  if (s.index > 0) return put({ index: s.index - 1, step: STEPS.length - 1 });
  put({ phase: 'lobby' });
}
const goQ = i => put({ phase: 'q', index: i, step: 0 });
function resetQ() {
  const q = Q();
  if (!confirm(`「${q.text}」 투표를 지우고 처음부터 다시 할까요?`)) return;
  remove(`votes/${q.id}`); remove(`manual/${q.id}`); put({ step: 0 });
}
function resetAll() {
  if (!confirm('모든 투표·현장집계·접속 기록을 지우고 처음 화면으로 돌아갈까요?\n(리허설 후 본 진행 전에 한 번 눌러 주세요)')) return;
  remove('votes'); remove('manual'); remove('joined');
  set('state', { ...INITIAL, resetAt: Date.now() });
}
function bump(key, d) {
  const q = Q(); const cur = Number(S.manual[q.id]?.[key] || 0);
  update(`manual/${q.id}`, { [key]: Math.max(0, cur + d) });
}

document.addEventListener('keydown', e => {
  if (e.target.closest('input,textarea')) return;
  if (e.key === ' ' || e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); next(); }
  else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prev(); }
  else if (e.key === 'n' || e.key === 'N') { if (st().phase === 'q' && st().index < QUESTIONS.length - 1) goQ(st().index + 1); }
  else if (e.key === 'm' || e.key === 'M') { S.showManual = !S.showManual; render(); }
  else if (e.key === 'r' || e.key === 'R') { if (st().phase === 'q') resetQ(); }
  else if (e.key === 'f' || e.key === 'F') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); }
});

// ── 데모: 투표가 열려 있으면 가상 응답을 조금씩 만든다 ───────
if (DEMO) {
  setInterval(() => {
    const s = st(); if (s.phase !== 'q' || s.step !== 1) return;
    const q = Q(); const have = Object.keys(S.votes[q.id] || {}).length;
    if (have >= 18) return;
    const w = q.survey.values.map(v => (v == null ? 8 : v) + 6);
    const pick = () => { let r = Math.random() * w.reduce((a, b) => a + b, 0); return w.findIndex(x => (r -= x) < 0); };
    const c = [...new Set(Array.from({ length: q.max }, pick))];
    set(`votes/${q.id}/demo${have}`, { c, at: Date.now() });
  }, 450);
}

// ── 그리기 ──────────────────────────────────────────────────
let qrNode = null;
function qr() {
  if (qrNode) return qrNode;
  qrNode = h('div', { class: 'qr' });
  try {
    const g = window.qrcode(0, 'M'); g.addData(EVENT.joinUrl); g.make();
    qrNode.innerHTML = g.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
  } catch { qrNode.textContent = 'QR 생성 실패'; }
  return qrNode;
}

const joinedN = () => Object.keys(S.joined).length;
const brand = () => h('div', { class: 'brandbar' }, h('span', { class: 'org' }, EVENT.org), h('span', { class: 'logo' }, EVENT.brand));

function lobby() {
  return h('section', { class: 'lobby' },
    brand(),
    h('div', { class: 'lobby-main' },
      h('div', { class: 'lobby-left' },
        h('div', { class: 'band' }, '실시간 투표'),
        h('h1', null, EVENT.title),
        h('p', { class: 'sub' }, EVENT.subtitle),
        h('ol', { class: 'agenda' },
          [1, 2].map(p => h('li', null,
            h('b', null, `${p}부 ${PARTS[p].name}`),
            h('span', null, QUESTIONS.filter(q => q.part === p).map(q => q.tag).join(' → '))))),
        h('p', { class: 'how' }, '① 질문을 보고 → ② 휴대폰으로 고르고 → ③ 우리 결과 → ④ 주민 56명 결과와 비교 → ⑤ 이야기')),
      h('div', { class: 'lobby-right' },
        qr(),
        h('p', { class: 'joinmsg' }, EVENT.lobbyMessage),
        h('p', { class: 'joinurl' }, EVENT.joinUrl.replace(/^https?:\/\//, '')),
        h('div', { class: 'joined' }, h('b', null, joinedN()), '명 접속')))
  );
}

function head(q, s) {
  return h('div', { class: 'qhead' },
    h('span', { class: `pill p${q.part}` }, `${q.part}부 ${PARTS[q.part].name}`),
    h('span', { class: 'pill tag' }, q.tag),
    h('span', { class: 'ref' }, q.ref),
    h('div', { class: 'steps' }, STEPS.map((n, i) => h('span', { class: i === s.step ? 'on' : i < s.step ? 'done' : '' }, n))),
    h('span', { class: 'qno' }, `${s.index + 1} / ${QUESTIONS.length}`));
}

function optionGrid(q, t, live) {
  return h('div', { class: `opts n${q.options.length}` },
    q.options.map((o, i) => h('div', { class: 'opt' },
      h('span', { class: 'mk' }, MARKS[i]),
      h('div', { class: 'ot' }, h('b', null, o.t), h('small', null, o.d)),
      live && S.showManual ? h('div', { class: 'man' },
        h('button', { onclick: () => bump(`o${i}`, -1) }, '−'),
        h('span', null, t.counts[i]),
        h('button', { onclick: () => bump(`o${i}`, 1) }, '+')) : null)));
}

function manualPeople(t) {
  return h('div', { class: 'manpeople' }, '현장(손들기·스티커) 참여 인원',
    h('button', { onclick: () => bump('people', -1) }, '−'), h('b', null, t.onsite),
    h('button', { onclick: () => bump('people', 1) }, '+'),
    h('small', null, '보기별 + / − 는 손 든 사람 수를 더합니다'));
}

function question() {
  const s = st(), q = Q();
  const t = tally(q, S.votes[q.id], S.manual[q.id]);
  const ours = t.total ? t.counts : q.options.map(() => null);
  const ourTop = t.total ? topIdx(t.counts) : [];
  const svTop = topIdx(q.survey.values);
  const body = [];

  body.push(h('h2', { class: 'q' }, q.text));
  body.push(h('p', { class: 'hint' }, q.max > 1 ? `${q.max}개까지 고를 수 있어요` : '1개만 골라 주세요'));

  if (s.step <= 1) {
    body.push(optionGrid(q, t, s.step === 1));
    body.push(h('div', { class: `counter${s.step === 1 ? ' live' : ''}` },
      s.step === 1
        ? [h('span', { class: 'dot' }), '투표 중 · ', h('b', null, t.total), '명 응답',
          t.onsite ? h('small', null, ` (휴대폰 ${t.phone} · 현장 ${t.onsite})`) : null,
          h('small', null, ` / 접속 ${joinedN()}명`)]
        : '먼저 생각해 보세요 — 주민 56명은 무엇을 1위로 골랐을까요?'));
    if (s.step === 1 && S.showManual) body.push(manualPeople(t));
  } else if (s.step === 2) {
    body.push(h('div', { class: 'single' },
      h('div', { class: 'coltitle ours' }, `오늘 우리 (${t.total}명)`),
      bars(q, ours, i => (ours[i] == null ? '–' : `${ours[i]}명`), 'ours'),
      h('div', { class: 'callout' }, ourTop.length ? ['우리의 선택 1위 ', h('b', null, names(q, ourTop))] : '아직 응답이 없습니다'),
      h('p', { class: 'tease' }, '그렇다면 주민 56명은?')));
  } else if (s.step === 3) {
    const same = ourTop.length && ourTop.some(i => svTop.includes(i));
    body.push(h('div', { class: 'compare' },
      h('div', { class: 'col' },
        h('div', { class: 'coltitle ours' }, `오늘 우리 (${t.total}명)`),
        bars(q, ours, i => (ours[i] == null ? '–' : `${ours[i]}명`), 'ours')),
      h('div', { class: 'col' },
        h('div', { class: 'coltitle survey' }, `주민 ${EVENT.surveyN}명 설문`),
        bars(q, q.survey.values, i => fmtSurvey(q, i), 'survey'),
        h('p', { class: 'note' }, q.survey.note + (q.survey.values.includes(null) ? ' · “–”는 보고서 미기재' : '')))));
    body.push(h('div', { class: `verdict ${same ? 'same' : 'diff'}` },
      ourTop.length ? (same ? '1위가 같아요!' : '1위가 달라요 — 왜 다를까요?') : '',
      h('p', { html: q.insight.replace(/\n/g, '<br>') })));
  } else {
    body.push(h('div', { class: 'talk' },
      h('div', { class: 'talk-h' }, '조별로 이야기 나눠요'),
      h('ol', null, q.talk.map(x => h('li', null, x))),
      h('div', { class: 'chips' },
        h('span', { class: 'chip ours' }, '우리 1위 ', h('b', null, ourTop.length ? names(q, ourTop) : '–')),
        h('span', { class: 'chip survey' }, `주민 ${EVENT.surveyN}명 1위 `, h('b', null, names(q, svTop))))));
  }
  return h('section', { class: `qview step${s.step}` }, brand(), head(q, s), h('div', { class: 'qbody' }, body));
}

function ending() {
  return h('section', { class: 'end' }, brand(),
    h('div', { class: 'band' }, '한눈에 보기'),
    h('h1', null, '우리의 선택 vs 주민 56명의 선택'),
    h('table', { class: 'sum' },
      h('thead', null, h('tr', null, h('th', null, '구분'), h('th', null, '질문'), h('th', null, '오늘 우리 1위'), h('th', null, `주민 ${EVENT.surveyN}명 1위`))),
      h('tbody', null, QUESTIONS.map(q => {
        const t = tally(q, S.votes[q.id], S.manual[q.id]);
        const o = t.total ? topIdx(t.counts) : [], sv = topIdx(q.survey.values);
        const same = o.some(i => sv.includes(i));
        return h('tr', { class: same ? 'same' : '' },
          h('td', null, `${q.part}부 · ${q.tag}`), h('td', null, q.text),
          h('td', { class: 'o' }, o.length ? names(q, o) : '–'), h('td', null, names(q, sv)));
      }))),
    h('p', { class: 'endmsg' }, '같은 것은 “확인된 우선순위”, 다른 것은 “더 이야기할 거리”입니다.'));
}

function controls() {
  const s = st();
  const b = (label, fn, cls) => h('button', { onclick: fn, class: cls || '' }, label);
  const items = [b('◀', prev), b('▶', next, 'pri')];
  if (s.phase === 'q') {
    items.push(h('select', { onchange: e => goQ(Number(e.target.value)) },
      QUESTIONS.map((q, i) => h('option', { value: i, selected: i === s.index }, `${i + 1}. ${q.tag}`))));
    items.push(b(S.showManual ? '현장집계 닫기' : '현장집계', () => { S.showManual = !S.showManual; render(); }));
    items.push(b('이 문항 다시', resetQ));
  }
  if (s.phase !== 'lobby') items.push(b('처음 화면', () => put({ phase: 'lobby' })));
  if (s.phase === 'lobby') items.push(b('전체 초기화', resetAll, 'warn'));
  items.push(h('span', { class: `mode ${MODE}` }, MODE === 'firebase' ? (S.connected ? '● 연결됨' : '○ 끊김') : MODE === 'demo' ? '데모' : '로컬 시험'));
  return items;
}

function draw() {
  if (S.err) { app.replaceChildren(h('div', { class: 'err' }, S.err)); return; }
  if (!S.ready || !S.state) { app.replaceChildren(h('div', { class: 'loading' }, '불러오는 중…')); return; }
  const s = st();
  app.replaceChildren(s.phase === 'q' ? question() : s.phase === 'end' ? ending() : lobby());
  ctl.replaceChildren(...controls());
}
