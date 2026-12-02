// 영수증 인쇄 모양 미리보기용 HTML 을 만든다 (기부자는 예시 값). 브라우저·로그인 없이 서식 배치만 확인한다.
//   실행: node tools\_preview_receipt.mjs <출력 html 경로>
import { readFileSync, writeFileSync } from 'node:fs';

const src = readFileSync(new URL('../receipt.html', import.meta.url), 'utf8');
const pure = src.match(/\/\/ <pure>[^\n]*\n([\s\S]*?)\/\/ <\/pure>/)[1];
const css = src.match(/<style>([\s\S]*?)<\/style>/)[1];
const { receiptHtml } = new Function("const DONATION_CODE = '41', ITEM_NAME = '십일조외 일반헌금';\n" +
  pure + '\nreturn { receiptHtml };')();
// 직인 자리 확인용 예시 도장 (흰 바탕 + 빨간 테두리). 실제 직인이 아니다.
const SAMPLE_SEAL = 'data:image/svg+xml;base64,' + Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#fff"/>' +
  '<rect x="10" y="10" width="180" height="180" fill="none" stroke="#d22" stroke-width="12"/>' +
  '<text x="100" y="118" font-size="52" text-anchor="middle" fill="#d22">예시</text></svg>').toString('base64');
const body = receiptHtml({ serial: '2026-001', name: '홍길동', rrn: '800101-1234567', addr: '경남 함안군 칠원읍 예시로 1',
  church: { name: '대한예수교장로회 예닮교회', regNo: '608-89-02879', addr: '경상남도 함안군 칠원읍 구성길 196.', rep: '김노승 목사',
    law: '「법인세법 시행령」 제39조제1항제1호마목(405)', seal: SAMPLE_SEAL },
  year: 2026, amount: 3240000, date: new Date(2026, 11, 2) });
// A4(210mm) 한 장 크기로 띄운다. 여백은 .pg 의 padding 이 준다(인쇄와 같다).
writeFileSync(process.argv[2], `<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"><style>${css}
  #printArea{display:block; width:210mm; margin:0 auto; background:#fff;} body{background:#fff;}</style></head>
  <body><div id="printArea">${body}</div></body></html>`, 'utf8');
console.log('WROTE', process.argv[2]);
