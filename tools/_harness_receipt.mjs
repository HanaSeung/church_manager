// receipt.html 을 Firebase 없이 띄워 보는 시험용 HTML 을 만든다 (가짜 명부·헌금·대장).
// 로그인 없이 발급 탭의 실제 코드(검색 → 합산 범위 → 명의)가 도는지, 화면 배치가 어떤지 확인하는 용도다.
//   실행: node tools\_harness_receipt.mjs <출력 html 경로> [self|spouse|family]
import { readFileSync, writeFileSync } from 'node:fs';

const scope = process.argv[3] || 'family';
let s = readFileSync(new URL('../receipt.html', import.meta.url), 'utf8');
const stub = `
  // ---- 시험용 가짜 Firebase · finstore ----
  const DATA = {
    members: [
      { id: 'a', memberNo: 12, name: '홍길동', householdId: 'a', spouseId: 'b', relation: '본인', address: '경남 함안군 칠원읍 예시로 1', addressDetail: '101동 202호' },
      { id: 'b', memberNo: 13, name: '김영희', householdId: 'a', spouseId: 'a', relation: '배우자' },
      { id: 'c', memberNo: 14, name: '홍민수', householdId: 'a', relation: '자녀' },
      { id: 'e', memberNo: 20, name: '홍길순', householdId: 'e', relation: '본인' }
    ],
    receiptConfig: [{ id: 'church', name: '대한예수교장로회 예닮교회', regNo: '608-89-02879', addr: '경상남도 함안군 칠원읍 구성길 196.', rep: '김노승 목사', law: '「법인세법 시행령」 제39조제1항제1호마목(405)', seal: '' }],
    receipts: [{ id: '2026_c', year: 2026, seq: 3, serial: '2026-003', memberId: 'c', memberNo: 14, name: '홍민수', holderName: '홍민수', scope: 'self', includedIds: ['c'], amount: 150000, printCount: 1 }]
  };
  const OFFER = [
    { memberId: 'a', amount: 3000000 }, { memberId: 'a', amount: 240000 },
    { memberId: 'b', amount: 1200000 }, { memberId: 'c', amount: 150000 }, { amount: 420000 }
  ];
  const auth = {}, db = {};
  const onAuthStateChanged = (a, cb) => setTimeout(() => cb({ uid: 'u1' }), 0);
  const collection = (d, name) => ({ col: name });
  const query = (c) => c, where = () => null, doc = (d, col, id) => ({ col, id });
  const getDoc = async (r) => r.col === 'users' ? { exists: () => true, data: () => ({ level: 4 }) } : { exists: () => false };
  const getDocs = async (c) => ({ docs: (DATA[c.col] || []).map((x) => ({ id: x.id, data: () => x })) });
  const setDoc = async () => {}, deleteDoc = async () => {}, serverTimestamp = () => null, runTransaction = async () => '2026-009';
  const sync = async () => ({}), localRange = async () => OFFER;
  setTimeout(() => {
    document.getElementById('qName').value = '홍길동';
    document.getElementById('findBtn').click();
    setTimeout(() => {
      const b = document.querySelector('[data-scope="${scope}"]'); if (b) b.click();
      document.getElementById('hRrn').value = '800101-1234567';
    }, 200);
  }, 200);
`;
const before = s.length;
s = s.replace(/import \{ auth, db \}[\s\S]*?from "\.\/finstore\.js";/, stub);
if (s.length === before) throw new Error('import 구간을 찾지 못했다');
writeFileSync(process.argv[2], s, 'utf8');
console.log('WROTE', process.argv[2], scope);
