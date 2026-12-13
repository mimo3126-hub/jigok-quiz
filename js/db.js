// db.js — 실시간 저장소 래퍼
//  firebase : config.js의 FIREBASE 값이 있으면 Firebase Realtime Database (ROOT 아래)
//  local    : 값이 비어 있으면 같은 브라우저의 탭끼리만 연결 (리허설용)
//  demo     : host.html?demo=1 — 저장소 없이 진행자 화면 혼자 돌며 가상 투표를 만든다
import { FIREBASE, ROOT } from './config.js';

const params = new URLSearchParams(location.search);
export const DEMO = params.has('demo') || !!window.JIGOK_DEMO;
const configured = !DEMO && !!FIREBASE.apiKey && !String(FIREBASE.apiKey).includes('YOUR_');
export const PROJECT = FIREBASE.projectId;
export const MODE = DEMO ? 'demo' : configured ? 'firebase' : 'local';

const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
let fb = null;
if (MODE === 'firebase') {
  const { initializeApp } = await import(FB + 'firebase-app.js');
  const dbm = await import(FB + 'firebase-database.js');
  const app = initializeApp(FIREBASE);
  fb = { app, dbm, db: dbm.getDatabase(app) };
}

const full = p => (p.startsWith('.info') ? p : `${ROOT}/${p}`.replace(/\/+$/, ''));

// ── 로컬 / 데모 저장소 ──────────────────────────────────────
const local = MODE === 'firebase' ? null : (() => {
  const KEY = `${ROOT}:local-db`;
  let ch = null;
  if (MODE === 'local') { try { ch = new BroadcastChannel(KEY); } catch { /* 미지원 */ } }
  const load = () => { if (MODE !== 'local') return {}; try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  let tree = load();
  const subs = new Set();
  const keys = p => full(p).split('/').filter(Boolean);
  const getAt = p => (p.startsWith('.info') ? true : keys(p).reduce((n, k) => (n && typeof n === 'object' ? n[k] : undefined), tree) ?? null);
  const clean = v => {
    if (v == null) return undefined;
    if (typeof v !== 'object') return v;
    const o = {};
    for (const [k, x] of Object.entries(v)) { const y = clean(x); if (y !== undefined) o[k] = y; }
    return Object.keys(o).length ? o : undefined;
  };
  const put = (p, v) => {
    const ks = keys(p); let n = tree;
    for (const k of ks.slice(0, -1)) { if (!n[k] || typeof n[k] !== 'object') n[k] = {}; n = n[k]; }
    const val = clean(JSON.parse(JSON.stringify(v ?? null)));
    if (val === undefined) delete n[ks.at(-1)]; else n[ks.at(-1)] = val;
  };
  const notify = () => {
    for (const s of subs) {
      const j = JSON.stringify(getAt(s.path));
      if (j !== s.last) { s.last = j; s.cb(JSON.parse(j)); }
    }
  };
  const save = () => {
    if (MODE === 'local') { try { localStorage.setItem(KEY, JSON.stringify(tree)); } catch { /* */ } ch?.postMessage(1); }
    notify();
  };
  if (ch) ch.onmessage = () => { tree = load(); notify(); };
  return {
    watch(path, cb) { const s = { path, cb, last: undefined }; subs.add(s); setTimeout(notify, 0); return () => subs.delete(s); },
    set(path, v) { put(path, v); save(); },
    update(path, obj) { for (const [k, v] of Object.entries(obj)) put(`${path}/${k}`, v); save(); }
  };
})();

// ── 공개 API ────────────────────────────────────────────────
export function watch(path, cb) {
  if (local) return local.watch(path, cb);
  const { dbm, db } = fb;
  return dbm.onValue(dbm.ref(db, full(path)), s => cb(s.val()), e => {
    console.warn(path, e);
    window.dispatchEvent(new CustomEvent('dberror', { detail: { path, code: e.code || e.message } }));
  });
}
export async function set(path, v) {
  if (local) return local.set(path, v);
  return fb.dbm.set(fb.dbm.ref(fb.db, full(path)), v ?? null);
}
export async function update(path, obj) {
  if (local) return local.update(path, obj);
  return fb.dbm.update(fb.dbm.ref(fb.db, full(path)), obj);
}
export const remove = path => set(path, null);
export const onConnection = cb => watch('.info/connected', v => cb(v === true));

/** 진행자만: 익명 로그인 (규칙상 state·manual 쓰기는 로그인 필요) */
export async function hostSignIn() {
  if (!fb) return;
  const { getAuth, signInAnonymously } = await import(FB + 'firebase-auth.js');
  await signInAnonymously(getAuth(fb.app));
}
