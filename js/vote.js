// vote.js — 참가자(휴대폰) 화면. 한 사람 = 한 표, 이름·로그인 없음
import { EVENT } from './config.js';
import { PARTS, QUESTIONS } from './data.js';
import { watch, set, onConnection, MODE, PROJECT } from './db.js';
import { h, batcher, tally, topIdx, names, MARKS, INITIAL } from './common.js';

const app = document.getElementById('app');
const SLOT = new URLSearchParams(location.search).get('slot') || '';   // 한 PC에서 여러 탭 시험용
const KEY = `jigok:vid${SLOT}`;
const vid = (() => {
  try { let v = localStorage.getItem(KEY); if (!v) { v = 'v' + Math.random().toString(36).slice(2, 10); localStorage.setItem(KEY, v); } return v; }
  catch { return 'v' + Math.random().toString(36).slice(2, 10); }
})();

const S = { state: null, votes: {}, manual: {}, pick: {}, editing: {}, sending: false, lastReset: null };
const render = batcher(draw);
let dbErr = '';
window.addEventListener('dberror', e => { dbErr = `${e.detail.code} (${PROJECT}/${e.detail.path})`; render(); });

watch('state', v => {
  S.state = { ...INITIAL, ...(v || {}) };
  if (S.lastReset !== S.state.resetAt) { S.lastReset = S.state.resetAt; S.pick = {}; S.editing = {}; join(); }
  render();
});
watch('votes', v => { S.votes = v || {}; render(); });
watch('manual', v => { S.manual = v || {}; render(); });
onConnection(c => document.body.classList.toggle('offline', !c));
const join = () => set(`joined/${vid}`, Date.now()).catch(() => {});

// 화면 꺼짐 방지 (지원 기기만)
const wake = async () => { try { await navigator.wakeLock?.request('screen'); } catch { /* */ } };
wake(); document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && wake());

const mine = q => {
  const v = S.votes[q.id]?.[vid]?.c;
  return Array.isArray(v) ? v : v ? Object.values(v) : null;
};

function toggle(q, i) {
  const cur = S.pick[q.id] || [];
  let nx;
  if (cur.includes(i)) nx = cur.filter(x => x !== i);
  else if (q.max === 1) nx = [i];
  else if (cur.length < q.max) nx = [...cur, i];
  else { nx = cur; flash(`${q.max}개까지 고를 수 있어요`); }
  S.pick[q.id] = nx; render();
}
async function send(q) {
  const c = S.pick[q.id] || [];
  if (!c.length || S.sending) return;
  S.sending = true; render();
  try { await set(`votes/${q.id}/${vid}`, { c, at: Date.now() }); S.editing[q.id] = false; }
  catch { flash('전송이 안 됐어요. 다시 눌러 주세요'); }
  S.sending = false; render();
}
let toastT;
function flash(msg) {
  const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 1800);
}

function top() {
  return h('div', { class: 'ptop' }, h('span', null, EVENT.title), h('span', { class: 'logo' }, EVENT.brand));
}

function waiting(big, small) {
  return h('div', { class: 'wait' }, h('div', { class: 'big' }, big), small ? h('p', null, small) : null);
}

function qScreen() {
  const s = S.state, q = QUESTIONS[s.index];
  const sent = mine(q);
  const head = [
    h('div', { class: 'pmeta' }, h('span', { class: `pill p${q.part}` }, `${q.part}부 ${PARTS[q.part].name}`), h('span', null, `${s.index + 1} / ${QUESTIONS.length}`)),
    h('h2', { class: 'pq' }, q.text)
  ];

  // 투표 전
  if (s.step === 0) {
    return [head, h('div', { class: 'plist dim' }, q.options.map((o, i) => h('div', { class: 'popt' }, h('span', { class: 'mk' }, MARKS[i]), h('div', null, h('b', null, o.t), h('small', null, o.d))))),
      h('p', { class: 'pnote' }, '잠시 후 투표가 열립니다. 어떤 것을 고를지 생각해 보세요.')];
  }

  // 투표 중
  if (s.step === 1) {
    if (sent && !S.editing[q.id]) {
      return [head, h('div', { class: 'done' }, h('div', { class: 'ok' }, '✓'), h('p', null, '보냈습니다'),
        h('div', { class: 'mychoice' }, sent.map(i => h('span', null, `${MARKS[i]} ${q.options[i].t}`))),
        h('button', { class: 'ghost', onclick: () => { S.pick[q.id] = [...sent]; S.editing[q.id] = true; render(); } }, '다시 고르기'))];
    }
    const cur = S.pick[q.id] || [];
    return [head,
      h('p', { class: 'phint' }, q.max > 1 ? `${q.max}개까지 고르세요 (${cur.length}/${q.max})` : '1개를 고르세요'),
      h('div', { class: 'plist' }, q.options.map((o, i) => h('button', {
        class: `popt${cur.includes(i) ? ' on' : ''}`, onclick: () => toggle(q, i)
      }, h('span', { class: 'mk' }, cur.includes(i) ? '✓' : MARKS[i]), h('div', null, h('b', null, o.t), h('small', null, o.d))))),
      h('button', { class: 'send', disabled: !cur.length || S.sending, onclick: () => send(q) }, S.sending ? '보내는 중…' : '보내기')];
  }

  // 마감 후
  const t = tally(q, S.votes[q.id], S.manual[q.id]);
  const ourTop = t.total ? topIdx(t.counts) : [];
  const out = [head, h('div', { class: 'res' },
    sent ? h('div', { class: 'row' }, h('span', null, '내 선택'), h('b', null, sent.map(i => q.options[i].t).join(' · '))) : null,
    h('div', { class: 'row ours' }, h('span', null, `오늘 우리 1위 (${t.total}명)`), h('b', null, ourTop.length ? names(q, ourTop) : '–')),
    s.step >= 3 ? h('div', { class: 'row survey' }, h('span', null, `주민 ${EVENT.surveyN}명 1위`), h('b', null, names(q, topIdx(q.survey.values)))) : null)];
  out.push(h('p', { class: 'pnote' }, s.step >= 4 ? '조별로 이야기를 나눠 주세요.' : '앞 화면을 봐 주세요.'));
  return out;
}

function draw() {
  const s = S.state;
  if (!s) { app.replaceChildren(top(), dbErr ? waiting('연결 오류', `데이터베이스가 읽기를 막고 있어요.\n진행자에게 이 화면을 보여 주세요.\n\n${dbErr}`) : waiting('연결 중…', `연결 대상: ${PROJECT}`)); return; }
  let body;
  if (s.phase === 'q' && QUESTIONS[s.index]) body = qScreen();
  else if (s.phase === 'end') body = waiting('함께해 주셔서 감사합니다', '앞 화면에서 결과를 함께 봐요.');
  else body = waiting('곧 시작합니다', `${EVENT.subtitle}\n화면을 켜 두고 기다려 주세요.`);
  app.replaceChildren(...[top(), h('main', { class: 'pbody' }, body),
    MODE === 'local' ? h('div', { class: 'modetag' }, '로컬 시험 모드') : null].filter(Boolean));
}
draw();
