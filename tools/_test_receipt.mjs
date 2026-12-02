// receipt.html 의 순수 함수(// <pure> ~ // </pure>)만 잘라 검사한다. 브라우저·Firebase 없이 돈다.
//   실행: node tools\_test_receipt.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const src = readFileSync(new URL('../receipt.html', import.meta.url), 'utf8');
const m = src.match(/\/\/ <pure>[^\n]*\n([\s\S]*?)\/\/ <\/pure>/);
assert.ok(m, 'pure 구간을 찾지 못했다');
const api = new Function("const DONATION_CODE = '41', ITEM_NAME = '십일조외 일반헌금';\n" + m[1] +
  '\nreturn { esc, fmt, padNo, parseNo, yearRange, serialOf, normRrn, sumByMember, familyOf, scopeList, relOf, conflictsOf, parsePeople, receiptHtml, attHtml };')();

// 연도 범위 · 일련번호
assert.deepEqual(api.yearRange(2026), { from: '2026-01-01', to: '2026-12-31' });
assert.equal(api.serialOf(2026, 1), '2026-001');
assert.equal(api.serialOf(2026, 1234), '2026-1234');

// ID 읽기
assert.equal(api.parseNo('#012'), 12);
assert.equal(api.parseNo(27), 27);
assert.equal(api.parseNo(''), 0);

// 주민등록번호
assert.equal(api.normRrn('800101-1234567'), '800101-1234567');
assert.equal(api.normRrn('8001011234567'), '800101-1234567');
assert.equal(api.normRrn(8001011234567), '800101-1234567');
assert.equal(api.normRrn(1013234567), '000101-3234567');      // 숫자로 읽혀 앞자리 0 이 사라진 2000년생
assert.equal(api.normRrn('800101-123456'), '');                  // 12자리 → 무효
assert.equal(api.normRrn(''), '');

// 성도별 합계: memberId 기준, 무기명·미연결 제외
const docs = [
  { memberId: 'a', memberName: '홍길동', amount: 100000 },
  { memberId: 'a', memberName: '홍 길동', amount: '50000' },
  { memberId: 'b', memberName: '김영희', amount: 30000 },
  { memberId: 'c', amount: 7000 },
  { memberName: '무명', amount: 7000 },                          // 명부 미연결
  { amount: 5000 },                                               // 무기명
  { memberId: 'a', amount: 0 }
];
const sm = api.sumByMember(docs);
assert.deepEqual(sm.totals, { a: 150000, b: 30000, c: 7000 });
assert.deepEqual(sm.skipped, { count: 2, total: 12000 });

// 가족: a(세대주) — b(배우자, a 쪽에서만 연결) — c·d(자녀, 같은 세대) / e(다른 세대) / f(세대 정보 없음)
const A = { id: 'a', no: 12, name: '홍길동', householdId: 'a', spouseId: 'b', relation: '본인' };
const B = { id: 'b', no: 13, name: '김영희', householdId: 'a', spouseId: null, relation: '배우자' };
const C = { id: 'c', no: 15, name: '홍민수', householdId: 'a', spouseId: null, relation: '자녀' };
const D = { id: 'd', no: 14, name: '홍민지', householdId: 'a', spouseId: null, relation: '' };
const E = { id: 'e', no: 20, name: '남남', householdId: 'e', spouseId: null, relation: '본인' };
const F = { id: 'f', no: 21, name: '혼자', householdId: null, spouseId: null, relation: '' };
const all = [A, B, C, D, E, F];
const famA = api.familyOf(A, all);
assert.equal(famA.spouse, B);
assert.deepEqual(famA.others.map((x) => x.id), ['d', 'c']);       // ID 순 (14, 15)
assert.deepEqual(api.scopeList(famA, 'self').map((x) => x.id), ['a']);
assert.deepEqual(api.scopeList(famA, 'spouse').map((x) => x.id), ['a', 'b']);
assert.deepEqual(api.scopeList(famA, 'family').map((x) => x.id), ['a', 'b', 'd', 'c']);
// 배우자 쪽에서 찾아도(역방향 연결) 서로 배우자다
const famB = api.familyOf(B, all);
assert.equal(famB.spouse, A);
assert.deepEqual(famB.others.map((x) => x.id), ['d', 'c']);
// 자녀 기준: 배우자 없음, 세대 전원이 가족
const famC = api.familyOf(C, all);
assert.equal(famC.spouse, null);
assert.deepEqual(api.scopeList(famC, 'spouse').map((x) => x.id), ['c']);
assert.deepEqual(api.scopeList(famC, 'family').map((x) => x.id), ['c', 'a', 'b', 'd']);
// 세대 정보가 없으면 개인뿐 (householdId 가 null 인 사람끼리 묶이면 안 된다)
const famF = api.familyOf(F, all.concat([{ id: 'g', no: 22, name: '또혼자', householdId: null, spouseId: null }]));
assert.deepEqual(api.scopeList(famF, 'family').map((x) => x.id), ['f']);
// 관계 표시
assert.equal(api.relOf(A, famA), '본인');
assert.equal(api.relOf(B, famA), '배우자');
assert.equal(api.relOf(C, famA), '자녀');
assert.equal(api.relOf(D, famA), '가족');
assert.equal(api.relOf(A, famC), '세대주');

// 중복 발급 찾기: 다른 영수증에 이미 들어간 사람
const led = [
  { id: '2026_a', memberId: 'a', serial: '2026-001', includedIds: ['a', 'b'] },
  { id: '2026_e', memberId: 'e', serial: '2026-002' }              // 옛 기록(includedIds 없음)
];
assert.deepEqual(api.conflictsOf(led, '2026_b', ['b']).map((r) => r.serial), ['2026-001']);
assert.deepEqual(api.conflictsOf(led, '2026_a', ['a', 'b', 'c']), []);     // 자기 자신의 기록은 중복이 아니다
assert.deepEqual(api.conflictsOf(led, '2026_c', ['c']), []);
assert.deepEqual(api.conflictsOf(led, '2026_x', ['e']).map((r) => r.serial), ['2026-002']);

// 엑셀 읽기: 열 순서가 달라도, 머리글 위에 제목 줄이 있어도 된다
const aoa = [
  ['2026 기부금영수증 인적사항'],
  ['이름', 'ID', '주소', '주민등록번호'],
  ['홍길동', '#012', '경남 함안군 칠원읍', '800101-1234567'],
  ['김영희', 3, '', 7505051234567],
  ['홍민수', 41, '주소만', ''],                                   // 아직 안 채움 → 건너뜀
  ['오류', 50, '', '12345'],                                      // 자릿수 오류 → bad
  []
];
const pp = api.parsePeople(aoa);
assert.equal(pp.error, '');
assert.equal(pp.count, 2);
assert.deepEqual(pp.map[12], { rrn: '800101-1234567', addr: '경남 함안군 칠원읍', name: '홍길동' });
assert.equal(pp.map[3].rrn, '750505-1234567');
assert.deepEqual(pp.bad, [6]);
assert.ok(api.parsePeople([['이름', '금액']]).error);

// 영수증: 값이 들어가고, HTML 이 이스케이프된다
const html = api.receiptHtml({ serial: '2026-001', name: '김<가>은', rrn: '800101-1234567', addr: '주소',
  church: { name: '예닮교회', regNo: '000-00-00000', addr: '소재지', rep: '대표', law: '근거', seal: 'data:image/png;base64,AAAA' },
  year: 2026, amount: 3240000, date: new Date(2027, 0, 5) });
assert.ok(html.includes('일련번호 2026-001'));
assert.ok(html.includes('김&lt;가&gt;은') && !html.includes('김<가>은'));
assert.ok(html.includes('3,240,000'));
assert.ok(html.includes('2026.01.01 ~ 2026.12.31'));
assert.ok(html.includes('2027년 01월 05일'));
assert.ok(html.includes('>41<'));
assert.ok(html.includes('십일조외 일반헌금'));
assert.ok(!html.includes('class="blank"'));                       // 기부내용은 연간 합계 1줄뿐, 빈 줄 없음
assert.ok(!html.includes('대표자'));                              // 수령인 줄에 '대표자' 글자를 붙이지 않는다
assert.ok(html.includes('data:image/png;base64,AAAA'));
assert.equal(api.attHtml('javascript:alert(1)'), '');             // 이미지 dataURL 만 허용
assert.ok(api.attHtml('data:image/jpeg;base64,BBBB').includes('<img'));

// 화면 연결: 스크립트가 $('id') 로 찾는 요소가 HTML 에 모두 있어야 한다 (탭·칸을 고치다 빠뜨린 것 잡기)
const htmlIds = new Set([...src.matchAll(/id="([\w-]+)"/g)].map((x) => x[1]));
const usedIds = [...new Set([...src.matchAll(/\$\('([\w-]+)'\)/g)].map((x) => x[1]))];
assert.deepEqual(usedIds.filter((id) => !htmlIds.has(id) && !id.startsWith('tab-')), []);
['issue', 'ledger', 'setup'].forEach((t) => assert.ok(htmlIds.has('tab-' + t)));

console.log('ALL PASS');
