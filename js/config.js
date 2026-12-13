// config.js — 행사 설정 + Firebase 연결값
// 문항·설문결과는 js/data.js 에서 고친다.

export const EVENT = {
  title: '지곡면 주민 생각 맞히기',
  subtitle: '우리의 선택 vs 주민 56명의 선택',
  org: '2026 함양군 시군역량강화사업 · 지곡면 퍼실리테이션 회의',
  brand: '라인교육연구소',
  lobbyMessage: '휴대폰으로 QR코드를 찍어 들어와 주세요',
  // ★ 참가자 휴대폰 주소 — GitHub Pages에 올린 뒤 실제 주소로 바꾼다 (끝에 / 포함)
  joinUrl: 'https://mimo3126-hub.github.io/jigok-quiz/',
  surveyN: 56
};

// ─────────────────────────────────────────────────────────────
// Firebase — Dot Voting 프로젝트(dot-voting-ade78)를 재사용하고,
// 데이터는 ROOT('jigok') 아래에만 쓴다. (콘솔 규칙에 jigok 블록 추가 필요: database.rules.json 참고)
// 값을 비우면(apiKey: '') 같은 컴퓨터 브라우저 탭끼리만 연결되는 로컬 시험 모드로 돈다.
// ─────────────────────────────────────────────────────────────
export const FIREBASE = {
  apiKey: 'AIzaSyBC_vlLOWQ82PX-mKp7WXU-mCO4Je2RGXk',
  authDomain: 'dot-voting-ade78.firebaseapp.com',
  databaseURL: 'https://dot-voting-ade78-default-rtdb.firebaseio.com',
  projectId: 'dot-voting-ade78',
  appId: '1:397961015415:web:5cdd5111c9194d83cb1672'
};

export const ROOT = 'jigok';
