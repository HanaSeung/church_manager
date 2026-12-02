
  import { auth, db } from "./firebase-config.js";
  import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-auth.js";
  import {
    collection, query, where, getDocs, doc, getDoc, setDoc, deleteDoc, serverTimestamp, runTransaction
  } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-firestore.js";
  // 로컬 사본: 헌금은 Firestore 를 다시 읽지 않고 로컬에서 합산한다 → 읽기 0.
  import { sync, localRange } from "./finstore.js";

  const $ = (id) => document.getElementById(id);
  const MIN_LEVEL = 3;                 // 재정담당 이상
  const CFG = 'receiptConfig';         // 교회 기본정보 · 첨부 서류 (finConfig 는 항목 트리라 섞지 않는다)
  const LEDGER = 'receipts';           // 발급대장. 주민등록번호는 넣지 않는다.
  const DONATION_CODE = '41';          // 종교단체 기부금
  const ITEM_NAME = '십일조외 일반헌금'; // 기부내용 품명 (기존 영수증과 같은 표기)
  const DEFAULT_LAW = '「법인세법 시행령」 제39조제1항제1호마목(405)';   // 종교단체 + 서식 뒷면의 근거법령 코드. 설정에서 고칠 수 있다.
  // 합산 범위. 영수증 한 장에 누구의 헌금까지 넣을지.
  const SCOPES = { self: '개인', spouse: '배우자포함', family: '가족포함' };
  const ATTS = [
    { id: 'att_permit', label: '법인설립허가서' },
    { id: 'att_idcert', label: '고유번호증' },
    { id: 'att_affil',  label: '소속증명서' }
  ];
  const IMG_MAX_CHARS = 900000;        // Firestore 문서 한도(1MiB) 아래로. dataURL 글자 수 기준.

  let me = null;
  let church = null;                   // receiptConfig/church
  let atts = {};                       // { att_permit: {img, name}, … }
  let members = [];                    // 명부 [{ id, no, name, householdId, spouseId, relation, addr }]
  let year = 0;                        // 합계·대장을 읽어 둔 연도 (0 = 아직 안 읽음)
  let totals = {};                     // memberId → 그해 헌금 합계
  let skipped = { count: 0, total: 0 };// 무기명 · 명부 미연결
  let cur = null;                      // 고른 헌금인 { m, fam: { self, spouse, others }, scope }
  // ★ 주민등록번호는 여기(메모리)에만 둔다. localStorage·IndexedDB·Firestore 어디에도 쓰지 않는다.
  let people = {};                     // 성도번호(숫자) → { rrn, addr, name }
  let ledger = [];
  let sealDraft = '';                  // 편집 중인 직인 dataURL

  // <pure> ---- 순수 함수 (tools\_test_receipt.mjs 가 이 구간을 잘라 검사한다) ----
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => Number(n || 0).toLocaleString('ko-KR');
  const pad = (n) => String(n).padStart(2, '0');
  // 성도 ID 표시 형식 (members.html · report.html 과 같은 규칙: #001)
  const padNo = (n) => {
    const v = Number(n);
    return (Number.isFinite(v) && v > 0) ? '#' + String(v).padStart(3, '0') : '';
  };
  // 엑셀의 ID 칸: 12 · '012' · '#012' 모두 12 로 읽는다.
  const parseNo = (v) => Number(String(v == null ? '' : v).replace(/[^0-9]/g, '')) || 0;
  // 기부금영수증은 회기가 아니라 역년(1.1~12.31) 기준이다.
  const yearRange = (y) => ({ from: `${y}-01-01`, to: `${y}-12-31` });
  const serialOf = (y, seq) => `${y}-${String(seq).padStart(3, '0')}`;

  // 주민등록번호 정리. 숫자 13자리만 인정한다.
  //   엑셀이 숫자로 읽으면 앞자리 0 이 사라진다(2000년대생) → 13자리로 다시 채운다.
  function normRrn(v) {
    if (v == null || v === '') return '';
    let d = String(v).replace(/[^0-9]/g, '');
    if (typeof v === 'number' && d.length < 13) d = d.padStart(13, '0');
    return d.length === 13 ? d.slice(0, 6) + '-' + d.slice(6) : '';
  }

  // 성도별 연간 합계. 사람을 가르는 기준은 명부 링크(memberId) 다 (report.html memberHtml 과 같다).
  //   memberId 가 없는 헌금(무기명 · 명부 미연결)은 누구 것인지 증명할 수 없으므로 어느 합계에도 넣지 않는다.
  function sumByMember(docs) {
    const tot = {};
    const skip = { count: 0, total: 0 };
    docs.forEach((d) => {
      const amt = Number(d.amount || 0);
      if (!amt) return;
      if (!d.memberId) { skip.count += 1; skip.total += amt; return; }
      tot[d.memberId] = (tot[d.memberId] || 0) + amt;
    });
    return { totals: tot, skipped: skip };
  }

  // 가족 찾기 (members.html 의 세대 규칙과 같다).
  //   배우자 = spouseId 로 이어진 사람 (한쪽만 연결돼 있어도 인정).
  //   가족   = 같은 세대(householdId = 세대주의 문서 id) + 배우자.
  function familyOf(m, list) {
    const spouse = list.find((x) => x.id !== m.id && (x.id === m.spouseId || x.spouseId === m.id)) || null;
    const others = list.filter((x) => x.id !== m.id && (!spouse || x.id !== spouse.id)
        && m.householdId && x.householdId === m.householdId)
      .sort((a, b) => (a.no || 1e9) - (b.no || 1e9) || a.name.localeCompare(b.name, 'ko'));
    return { self: m, spouse, others };
  }
  // 합산 범위에 들어가는 사람들. self ⊂ spouse ⊂ family.
  function scopeList(fam, scope) {
    const out = [fam.self];
    if (scope !== 'self' && fam.spouse) out.push(fam.spouse);
    if (scope === 'family') fam.others.forEach((x) => out.push(x));
    return out;
  }
  // 헌금인 기준 관계. 그 밖의 가족은 명부의 '세대주와의 관계'를 그대로 보여 준다.
  const relOf = (x, fam) => x.id === fam.self.id ? '본인'
    : (fam.spouse && x.id === fam.spouse.id) ? '배우자'
    : (x.relation === '본인' ? '세대주' : (x.relation || '가족'));
  // 이미 '다른' 영수증에 들어간 사람이 있는 대장 기록. 같은 헌금이 두 장에 실리는 것을 막는 데 쓴다.
  //   includedIds 가 없는 옛 기록은 헌금인 한 명만 들어간 것으로 본다.
  function conflictsOf(led, docId, ids) {
    return led.filter((r) => r.id !== docId
      && ((Array.isArray(r.includedIds) && r.includedIds.length) ? r.includedIds : [r.memberId]).some((id) => ids.includes(id)));
  }

  // 인적사항 엑셀(2차원 배열) → { 성도번호: { rrn, addr, name } }
  //   머리글 줄을 찾아 열 위치를 정한다. 열 순서가 달라도 된다.
  function parsePeople(aoa) {
    const str = (v) => (v == null ? '' : (typeof v === 'object' && typeof v.text === 'function' ? v.text() : String(v))).trim();
    let hi = -1, col = null;
    for (let i = 0; i < Math.min(aoa.length, 10); i++) {
      const h = (aoa[i] || []).map((c) => str(c).replace(/\s+/g, ''));
      const c = {
        no: h.findIndex((x) => /^(id|번호|성도번호|회원번호)$/i.test(x)),
        name: h.findIndex((x) => /^(이름|성명)$/.test(x)),
        rrn: h.findIndex((x) => x.includes('주민')),
        addr: h.findIndex((x) => x.includes('주소'))
      };
      if (c.no >= 0 && c.rrn >= 0) { hi = i; col = c; break; }
    }
    if (hi < 0) return { map: {}, count: 0, bad: [], error: "머리글에 'ID'와 '주민등록번호' 열이 있어야 합니다." };
    const map = {}, bad = [];
    for (let i = hi + 1; i < aoa.length; i++) {
      const r = aoa[i] || [];
      const no = parseNo(r[col.no]);
      const raw = r[col.rrn];
      if (!no && (raw == null || raw === '')) continue;            // 빈 줄
      if (raw == null || str(raw) === '') continue;                 // 아직 안 채운 사람
      const rrn = normRrn(typeof raw === 'number' ? raw : str(raw));
      if (!no || !rrn) { bad.push(i + 1); continue; }               // 엑셀 줄 번호(1부터)
      map[no] = {
        rrn,
        addr: col.addr >= 0 ? str(r[col.addr]) : '',
        name: col.name >= 0 ? str(r[col.name]) : ''
      };
    }
    return { map, count: Object.keys(map).length, bad, error: '' };
  }

  // 법정서식(소득세법 시행규칙 별지 제45호의2서식) 한 장
  //   ❹ 기부내용의 값 줄은 품명·수량·단가 세 칸을 하나로 합쳐 쓴다 (금전 기부는 수량·단가가 없다).
  function receiptHtml(o) {
    const c = o.church || {};
    const seal = (c.seal && /^data:image\//.test(c.seal)) ? `<img src="${esc(c.seal)}" alt="">` : '';
    const d = o.date;
    const dateTxt = `${d.getFullYear()}년 ${pad(d.getMonth() + 1)}월 ${pad(d.getDate())}일`;
    return `<div class="pg rc">
      <div class="form">■ 소득세법 시행규칙 [별지 제45호의2서식]</div>
      <div class="topline"><div class="serial">일련번호 ${esc(o.serial)}</div><h1>기부금 영수증</h1></div>
      <div class="sec">❶ 기부자</div>
      <table>
        <tr><th style="width:13%">성명(법인명)</th><td style="width:38%">${esc(o.name)}</td>
            <th style="width:19%">주민등록번호<br>(사업자등록번호)</th><td>${esc(o.rrn)}</td></tr>
        <tr><th>주소(소재지)</th><td colspan="3">${esc(o.addr)}</td></tr>
      </table>
      <div class="sec">❷ 기부금 단체</div>
      <table>
        <tr><th style="width:13%">단체명</th><td style="width:38%">${esc(c.name)}</td>
            <th style="width:19%">사업자등록번호<br>(고유번호)</th><td>${esc(c.regNo)}</td></tr>
        <tr><th>소재지</th><td>${esc(c.addr)}</td>
            <th>기부금공제대상<br>기부금단체 근거법령</th><td>${esc(c.law)}</td></tr>
      </table>
      <div class="sec">❸ 기부금 모집처(언론기관 등)</div>
      <table>
        <tr><th style="width:13%">단체명</th><td style="width:38%"></td><th style="width:19%">사업자등록번호</th><td></td></tr>
        <tr><th>소재지</th><td colspan="3"></td></tr>
      </table>
      <div class="sec">❹ 기부내용</div>
      <table>
        <colgroup><col style="width:7%"><col style="width:19%"><col style="width:25%"><col style="width:11%">
          <col style="width:10%"><col style="width:10%"><col style="width:18%"></colgroup>
        <tr><th rowspan="2">코드</th><th rowspan="2" class="nw">구분<br>(금전 또는 현물)</th>
            <th rowspan="2">연월일</th><th colspan="3">내용</th><th rowspan="2">금액</th></tr>
        <tr><th>품명</th><th>수량</th><th>단가</th></tr>
        <tr><td class="ctr">${DONATION_CODE}</td><td class="ctr">금전</td>
            <td class="ctr nw">${o.year}.01.01 ~ ${o.year}.12.31</td>
            <td class="ctr nw" colspan="3">${ITEM_NAME}</td><td class="num">${fmt(o.amount)}</td></tr>
      </table>
      <div class="stmt">「소득세법」 제34조, 「조세특례제한법」 제58조ㆍ제76조ㆍ제88조의4 및 「법인세법」 제24조에 따른 기부금을 위와 같이 기부하였음을 증명하여 주시기 바랍니다.</div>
      <div class="sign"><div class="dt">${dateTxt}</div>신청인 &nbsp; ${esc(o.name)} &nbsp; (서명 또는 인)</div>
      <div class="hr"></div>
      <div class="stmt">위와 같이 기부금을 기부받았음을 증명합니다.</div>
      <div class="sign"><div class="dt">${dateTxt}</div>
        <span class="sealwrap">기부금 수령인 &nbsp; ${esc(c.name)} &nbsp; ${esc(c.rep)} &nbsp; <span class="sealpos">(서명 또는 인)${seal}</span></span></div>
    </div>`;
  }
  const attHtml = (img) => (img && /^data:image\//.test(img)) ? `<div class="pg att"><img src="${esc(img)}" alt=""></div>` : '';
  // </pure>

  const setMsg = (id, text, kind) => { const el = $(id); el.textContent = text || ''; el.className = 'msg' + (kind ? ' ' + kind : ''); };

  // ---- 외부 라이브러리 (필요할 때만 받는다) ----
  // SheetJS: 양식·대장 '내보내기'용 (report.html 과 같은 버전).
  // xlsx-populate: 암호 걸린 엑셀 '읽기'용. SheetJS 0.18.5 는 암호 걸린 xlsx 를 열지 못한다.
  const SHEETJS_CDN = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
  const XLPOP_CDN = 'https://cdn.jsdelivr.net/npm/xlsx-populate@1.21.0/browser/xlsx-populate.min.js';
  function loadScript(src, globalName) {
    if (window[globalName]) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = () => res();
      s.onerror = () => rej(new Error(globalName + ' 로드 실패'));
      document.head.appendChild(s);
    });
  }

  // ---- 탭 ----
  function showTab(name) {
    ['issue', 'ledger', 'setup'].forEach((t) => { $('tab-' + t).hidden = (t !== name); });
    $('tabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
    if (name === 'ledger') loadLedger();
  }
  $('tabs').addEventListener('click', (e) => { const b = e.target.closest('button[data-tab]'); if (b) showTab(b.dataset.tab); });
  $('backBtn').addEventListener('click', () => { if (history.length > 1) history.back(); else location.href = 'index.html'; });

  // ---- 연도 ----
  // 영수증은 보통 다음 해 1월에 뗀다. 1~3월에는 지난해를 기본으로 고른다.
  function buildYears() {
    const now = new Date();
    const cur = now.getFullYear();
    const def = now.getMonth() < 3 ? cur - 1 : cur;
    $('yearSel').innerHTML = Array.from({ length: 6 }, (_, i) => cur - i)
      .map((y) => `<option value="${y}"${y === def ? ' selected' : ''}>${y}년</option>`).join('');
  }

  // ---- 설정 읽기 ----
  async function loadConfig() {
    const qs = await getDocs(collection(db, CFG));
    church = null; atts = {};
    qs.docs.forEach((d) => { if (d.id === 'church') church = d.data(); else atts[d.id] = d.data(); });
    renderChurch(); renderAtts(); renderAttChecks(); refreshPrintState();
  }
  const churchReady = () => !!(church && church.name && church.regNo);

  function renderChurch() {
    const c = church || {};
    const v = (s) => s ? esc(s) : '<span style="color:var(--hint)">미등록</span>';
    $('chView').innerHTML =
      `<span class="k">단체명</span><span>${v(c.name)}</span>` +
      `<span class="k">고유번호</span><span>${v(c.regNo)}</span>` +
      `<span class="k">소재지</span><span>${v(c.addr)}</span>` +
      `<span class="k">대표자</span><span>${v(c.rep)}</span>` +
      `<span class="k">근거법령</span><span>${v(c.law)}</span>` +
      `<span class="k">직인 이미지</span><span>${c.seal
        ? '<span class="bd ok">등록됨</span>' : '<span class="bd wn">미등록</span>'}</span>`;
  }
  function editChurch(on) {
    $('chView').hidden = on; $('chForm').hidden = !on;
    $('chEdit').hidden = on; $('chSave').hidden = !on; $('chCancel').hidden = !on;
    if (!on) return;
    const c = church || {};
    $('cName').value = c.name || ''; $('cReg').value = c.regNo || ''; $('cAddr').value = c.addr || '';
    $('cRep').value = c.rep || ''; $('cLaw').value = c.law || DEFAULT_LAW;
    sealDraft = c.seal || ''; showSeal();
    setMsg('chMsg', '');
  }
  function showSeal() { $('sealPrev').hidden = !sealDraft; if (sealDraft) $('sealPrev').src = sealDraft; }
  $('chEdit').addEventListener('click', () => editChurch(true));
  $('chCancel').addEventListener('click', () => editChurch(false));
  $('sealPick').addEventListener('click', () => $('sealFile').click());
  $('sealDel').addEventListener('click', () => { sealDraft = ''; showSeal(); });
  $('sealFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try { sealDraft = await shrinkImage(f, 400, 'image/png'); showSeal(); }   // 직인은 투명 배경을 살린다
    catch (err) { setMsg('chMsg', err.message, 'err'); }
  });
  $('chSave').addEventListener('click', async () => {
    const data = {
      name: $('cName').value.trim(), regNo: $('cReg').value.trim(), addr: $('cAddr').value.trim(),
      rep: $('cRep').value.trim(), law: $('cLaw').value.trim(), seal: sealDraft
    };
    if (!data.name || !data.regNo) { setMsg('chMsg', '단체명과 고유번호를 입력해 주세요.', 'err'); return; }
    $('chSave').disabled = true;
    try {
      await setDoc(doc(db, CFG, 'church'), { ...data, updatedAt: serverTimestamp(), updatedBy: me.uid });
      church = data;
      editChurch(false); renderChurch(); refreshPrintState();
      setMsg('chMsg', '저장했습니다.', 'ok');
    } catch (err) { console.error(err); setMsg('chMsg', '저장하지 못했습니다. (' + (err.code || err.message) + ')', 'err'); }
    $('chSave').disabled = false;
  });

  // ---- 이미지 줄이기 ----
  // 스캔 원본은 수 MB 다. Firestore 문서 한도(1MiB)에 맞게 긴 변을 줄이고, 그래도 크면 화질을 낮춘다.
  function shrinkImage(file, maxSide, type) {
    return new Promise((res, rej) => {
      if (!/^image\//.test(file.type)) { rej(new Error('이미지 파일(JPG·PNG)만 등록할 수 있습니다.')); return; }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        let side = maxSide, q = 0.85, out = '';
        for (let i = 0; i < 8; i++) {
          const k = Math.min(1, side / Math.max(img.width, img.height));
          const cv = document.createElement('canvas');
          cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
          const cx = cv.getContext('2d');
          if (type === 'image/jpeg') { cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); }
          cx.drawImage(img, 0, 0, cv.width, cv.height);
          out = cv.toDataURL(type, q);
          if (out.length <= IMG_MAX_CHARS) { res(out); return; }
          if (q > 0.6) q -= 0.1; else side = Math.round(side * 0.85);
        }
        rej(new Error('이미지가 너무 큽니다. 해상도를 낮춰 다시 올려 주세요.'));
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('이미지를 읽지 못했습니다.')); };
      img.src = url;
    });
  }

  // ---- 첨부 서류 ----
  let attTarget = null;
  function renderAtts() {
    $('attBox').innerHTML = ATTS.map((a) => {
      const has = !!(atts[a.id] && atts[a.id].img);
      return `<div class="attrow"><span class="nm">${a.label}</span>
        <span class="bd ${has ? 'ok">등록됨' : 'wn">미등록'}</span>
        ${has ? `<button class="btn sm gray" data-act="view" data-id="${a.id}">보기</button>` : ''}
        <button class="btn sm" data-act="up" data-id="${a.id}">${has ? '교체' : '등록'}</button>
        ${has ? `<button class="btn sm gray" data-act="del" data-id="${a.id}">삭제</button>` : ''}</div>`;
    }).join('');
  }
  $('attBox').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const id = b.dataset.id, a = ATTS.find((x) => x.id === id);
    if (b.dataset.act === 'view') { $('viewerImg').src = atts[id].img; $('viewer').hidden = false; return; }
    if (b.dataset.act === 'up') { attTarget = id; $('attFile').click(); return; }
    if (!confirm(`${a.label} 등록을 삭제할까요?`)) return;
    try {
      await deleteDoc(doc(db, CFG, id));
      delete atts[id]; renderAtts(); renderAttChecks();
      setMsg('attMsg', `${a.label}을(를) 삭제했습니다.`, 'ok');
    } catch (err) { console.error(err); setMsg('attMsg', '삭제하지 못했습니다. (' + (err.code || err.message) + ')', 'err'); }
  });
  $('viewer').addEventListener('click', () => { $('viewer').hidden = true; $('viewerImg').removeAttribute('src'); });
  $('attFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    const id = attTarget; attTarget = null;
    if (!f || !id) return;
    const a = ATTS.find((x) => x.id === id);
    setMsg('attMsg', '올리는 중…');
    try {
      const img = await shrinkImage(f, 1754, 'image/jpeg');        // A4 150dpi 긴 변
      await setDoc(doc(db, CFG, id), { label: a.label, img, name: f.name, updatedAt: serverTimestamp(), updatedBy: me.uid });
      atts[id] = { label: a.label, img, name: f.name };
      renderAtts(); renderAttChecks();
      setMsg('attMsg', `${a.label}을(를) 등록했습니다.`, 'ok');
    } catch (err) { console.error(err); setMsg('attMsg', err.code ? '등록하지 못했습니다. (' + err.code + ')' : err.message, 'err'); }
  });
  // 발급 탭의 '함께 출력' 체크박스. 등록된 서류만 고를 수 있다.
  function renderAttChecks() {
    $('attChecks').innerHTML = '<span class="lab">함께 출력</span>' + ATTS.map((a) => {
      const has = !!(atts[a.id] && atts[a.id].img);
      return `<label class="row" style="gap:4px; font-size:13px;${has ? '' : ' color:var(--hint);'}">
        <input type="checkbox" data-att="${a.id}"${has ? ' checked' : ' disabled'}> ${a.label}</label>`;
    }).join('');
  }

  // ---- 1. 헌금인 검색 ----
  const fetchLedger = async (y) => {
    const qs = await getDocs(query(collection(db, LEDGER), where('year', '==', y)));
    return qs.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.seq || 0) - (b.seq || 0));
  };
  // 한 해의 성도별 합계와 발급대장을 한 번만 읽어 둔다. 연도를 바꾸면 다시 읽는다.
  async function loadYear() {
    const y = Number($('yearSel').value);
    if (year === y) return;
    const r = yearRange(y);
    await sync();                                     // 로컬 사본을 최신으로 (변경 없으면 읽기 0)
    const res = sumByMember(await localRange('offerings', r.from, r.to));
    const led = await fetchLedger(y);
    totals = res.totals; skipped = res.skipped; ledger = led; year = y;
  }
  function clearPerson() {
    cur = null;
    ['scopeCard', 'holderCard', 'printCard'].forEach((id) => { $(id).hidden = true; });
    $('candBox').hidden = true; $('headTxt').textContent = '';
    refreshPrintState();
  }
  $('findBtn').addEventListener('click', find);
  ['qNo', 'qName'].forEach((id) => $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') find(); }));
  async function find() {
    const no = parseNo($('qNo').value);
    const nm = $('qName').value.replace(/\s+/g, '');
    if (!no && !nm) { setMsg('aggMsg', 'ID 또는 이름을 입력해 주세요.', 'err'); return; }
    setMsg('aggMsg', '불러오는 중…');
    $('findBtn').disabled = true;
    try {
      await loadYear();
      // ID 가 있으면 ID 로, 없으면 이름 일부로 찾는다 (공백 무시).
      const hits = members.filter((m) => no ? m.no === no : m.name.replace(/\s+/g, '').includes(nm));
      if (!hits.length) { clearPerson(); setMsg('aggMsg', '일치하는 성도가 없습니다.', 'err'); }
      else if (hits.length === 1) selectPerson(hits[0]);
      else {
        clearPerson();
        $('candBox').innerHTML = hits.slice(0, 40).map((m) =>
          `<button class="btn sm gray" data-pick="${esc(m.id)}">${esc(padNo(m.no))} ${esc(m.name)}</button>`).join('');
        $('candBox').hidden = false;
        setMsg('aggMsg', `${hits.length}명이 검색되었습니다. 한 명을 고르세요.`);
      }
    } catch (err) {
      console.error(err);
      setMsg('aggMsg', '헌금 자료를 불러오지 못했습니다. (' + (err.code || err.message) + ')', 'err');
    }
    $('findBtn').disabled = false;
  }
  $('candBox').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-pick]'); if (!b) return;
    const m = members.find((x) => x.id === b.dataset.pick);
    if (m) selectPerson(m);
  });

  // opt: 재발급으로 들어올 때 대장에 남은 범위·명의를 되살린다.
  function selectPerson(m, opt) {
    const o = opt || {};
    cur = { m, fam: familyOf(m, members), scope: SCOPES[o.scope] ? o.scope : 'self' };
    $('qNo').value = m.no ? String(m.no).padStart(3, '0') : ''; $('qName').value = m.name;
    $('candBox').hidden = true;
    const head = members.find((x) => x.id === m.householdId);
    $('headTxt').textContent = '신앙세대주 ' + (head ? `${padNo(head.no)} ${head.name}` : '미등록');
    ['scopeCard', 'holderCard', 'printCard'].forEach((id) => { $(id).hidden = false; });
    // 명의자 후보: 가족 전원 + 직접 입력
    const famAll = scopeList(cur.fam, 'family');
    $('hSel').innerHTML = famAll.map((x) =>
      `<option value="${esc(x.id)}">${esc(x.name)} (${esc(relOf(x, cur.fam))})</option>`).join('') +
      '<option value="">직접 입력</option>';
    const keep = o.holderName ? famAll.find((x) => x.name === o.holderName) : m;
    $('hSel').value = keep ? keep.id : '';
    fillHolder();
    if (o.holderName && !keep) $('hName').value = o.holderName;       // 가족이 아닌 이름으로 발급했던 경우
    setMsg('aggMsg', skipped.count
      ? `무기명·명부 미연결 헌금 ${skipped.count}건 ${fmt(skipped.total)}원은 누구의 합계에도 들어가지 않습니다.` : '');
    setMsg('printMsg', '');
    renderScope();
  }

  // ---- 2. 합산 범위 ----
  const amtOf = (x) => Number(totals[x.id] || 0);
  const sumOf = (scope) => scopeList(cur.fam, scope).reduce((s, x) => s + amtOf(x), 0);
  const docIdOf = () => year + '_' + cur.m.id;
  function renderScope() {
    const r = yearRange(year);
    $('rangeTxt').textContent = `${r.from} ~ ${r.to}`;
    $('scopeBox').innerHTML = Object.keys(SCOPES).map((s) =>
      `<button type="button" class="scope${s === cur.scope ? ' on' : ''}" data-scope="${s}">
        <span class="lab">${SCOPES[s]}</span><b>${fmt(sumOf(s))}</b></button>`).join('');
    const inc = scopeList(cur.fam, cur.scope);
    $('famBox').innerHTML = `<table class="t">
      <colgroup><col style="width:58px"><col><col style="width:90px"><col style="width:110px"><col style="width:64px"></colgroup>
      <thead><tr><th>ID</th><th>이름</th><th>관계</th><th class="r">연간 합계</th><th>포함</th></tr></thead>
      <tbody>${scopeList(cur.fam, 'family').map((x) => {
        const on = inc.includes(x);
        return `<tr${on ? '' : ' class="off"'}><td>${esc(padNo(x.no))}</td><td>${esc(x.name)}</td><td>${esc(relOf(x, cur.fam))}</td>
          <td class="r">${fmt(amtOf(x))}</td><td>${on ? '<span class="bd ok">포함</span>' : ''}</td></tr>`;
      }).join('')}</tbody></table>` +
      (cur.fam.spouse || cur.fam.others.length ? ''
        : '<div class="note">명부에 배우자·세대 정보가 없어 개인 합계만 나옵니다. (성도 관리에서 세대주·배우자를 연결하면 합산됩니다)</div>');
    // 같은 헌금이 영수증 두 장에 들어가지 않게 알린다.
    const mine = ledger.find((x) => x.id === docIdOf());
    const dup = conflictsOf(ledger, docIdOf(), inc.map((x) => x.id));
    const lines = [];
    if (mine) lines.push(`이 헌금인은 이미 ${mine.serial} (${SCOPES[mine.scope] || SCOPES.self} · ${fmt(mine.amount)}원)으로 발급되었습니다. 다시 인쇄하면 같은 번호로, 지금 고른 내용으로 바뀝니다.`);
    dup.forEach((d) => lines.push(`⚠ ${d.serial} (${d.holderName || d.name} 명의)에 이미 포함된 사람이 있습니다. 같은 헌금이 두 번 발급됩니다.`));
    $('dupBox').hidden = !lines.length;
    $('dupBox').innerHTML = lines.map(esc).join('<br>');
    $('sumTxt').textContent = `발급 금액 ${fmt(sumOf(cur.scope))}원 · ${SCOPES[cur.scope]} · ${inc.map((x) => x.name).join(', ')}`;
    refreshPrintState();
  }
  $('scopeBox').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-scope]'); if (!b || !cur) return;
    cur.scope = b.dataset.scope; renderScope();
  });

  // ---- 3. 영수증 명의 ----
  // 명의자를 고르면 성명·주소(명부)·주민번호(엑셀)를 채운다. 칸은 언제든 직접 고칠 수 있다.
  function fillHolder() {
    const x = members.find((m) => m.id === $('hSel').value);
    const p = (x && x.no && people[x.no]) || null;
    $('hName').value = x ? x.name : '';
    $('hRrn').value = p ? p.rrn : '';
    $('hAddr').value = (p && p.addr) || (x ? x.addr : '');
  }
  $('hSel').addEventListener('change', fillHolder);

  let xlBuf = null;
  $('xlPick').addEventListener('click', () => $('xlFile').click());
  $('xlFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    xlBuf = await f.arrayBuffer();
    $('xlName').textContent = f.name;
    setMsg('xlMsg', '');
  });
  $('xlPw').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('xlLoad').click(); });
  $('xlLoad').addEventListener('click', async () => {
    if (!xlBuf) { setMsg('xlMsg', '엑셀 파일을 먼저 선택해 주세요.', 'err'); return; }
    // 암호 걸린 xlsx 는 zip(PK) 이 아니라 CFB(D0 CF 11 E0) 로 시작한다.
    const head = new Uint8Array(xlBuf.slice(0, 4));
    const locked = head[0] === 0xD0 && head[1] === 0xCF;
    const pw = $('xlPw').value;
    if (locked && !pw) { setMsg('xlMsg', '파일 암호를 입력해 주세요.', 'err'); return; }
    setMsg('xlMsg', '읽는 중…');
    try {
      await loadScript(XLPOP_CDN, 'XlsxPopulate');
      const wb = await window.XlsxPopulate.fromDataAsync(xlBuf, locked ? { password: pw } : {});
      const used = wb.sheet(0).usedRange();
      const res = parsePeople(used ? used.value() : []);
      if (res.error) { setMsg('xlMsg', res.error, 'err'); return; }
      people = res.map;
      $('xlPw').value = '';
      setMsg('xlMsg', `${res.count}명 불러옴` +
        (res.bad.length ? ` · 읽지 못한 줄: ${res.bad.join(', ')} (ID 또는 주민번호 13자리 확인)` : '') +
        (locked ? '' : ' · ⚠ 이 파일은 암호가 걸려 있지 않습니다. 엑셀에서 암호를 설정해 보관하세요.'),
        (res.bad.length || !locked) ? 'err' : 'ok');
      if (cur && $('hSel').value && !$('hRrn').value) fillHolder();      // 직접 입력한 값은 덮지 않는다
    } catch (err) {
      console.error(err);
      setMsg('xlMsg', locked ? '암호가 맞지 않거나 파일을 열 수 없습니다.' : '파일을 열 수 없습니다. xlsx 형식인지 확인해 주세요.', 'err');
    }
  });
  // 빈 양식: 명부의 ID·이름을 채워서 내려준다. 주민번호·주소 칸은 비어 있다.
  $('xlTpl').addEventListener('click', async () => {
    try {
      await loadScript(SHEETJS_CDN, 'XLSX');
      const src = members.filter((m) => m.no).sort((a, b) => a.no - b.no);
      const aoa = [['ID', '이름', '주민등록번호', '주소']].concat(src.map((m) => [m.no, m.name, '', '']));
      const ws = window.XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [{ wch: 8 }, { wch: 12 }, { wch: 18 }, { wch: 50 }];
      // 주민번호 칸을 '텍스트' 서식으로: 숫자로 바뀌어 앞자리 0 이 사라지는 것을 막는다.
      for (let i = 1; i < aoa.length; i++) ws['C' + (i + 1)] = { t: 's', v: '', z: '@' };
      const wb = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(wb, ws, '인적사항');
      window.XLSX.writeFile(wb, '기부금영수증_인적사항_양식.xlsx');
      setMsg('xlMsg', '양식을 내려받았습니다. 채운 뒤 엑셀에서 [파일 > 정보 > 통합 문서 보호 > 암호 설정]으로 암호를 거세요.', 'ok');
    } catch (err) { console.error(err); setMsg('xlMsg', '양식을 만들지 못했습니다.', 'err'); }
  });

  // ---- 4. 출력 ----
  function refreshPrintState() {
    $('needSetup').hidden = churchReady();
    $('printBtn').disabled = !cur || !churchReady() || !sumOf(cur.scope);
    $('printBtn').textContent = '인쇄';
  }

  // 일련번호 발급 + 대장 기록.
  // 문서 id = `${연도}_${헌금인 memberId}` 로 고정한다 → 같은 헌금인을 다시 인쇄해도 같은 번호가 나온다.
  // 새 번호는 counters/receipt_${연도}.lastNo 를 트랜잭션으로 올린다 (members 번호 발급과 같은 방식).
  async function issueSerial(rec, y) {
    const cRef = doc(db, 'counters', 'receipt_' + y);
    const ref = doc(db, LEDGER, y + '_' + rec.memberId);
    return runTransaction(db, async (tx) => {
      const cSnap = await tx.get(cRef);
      const s = await tx.get(ref);                                   // 읽기를 모두 끝낸 뒤에 쓴다
      if (s.exists()) {
        tx.update(ref, { ...rec, printCount: (Number(s.data().printCount) || 1) + 1,
          reissuedAt: serverTimestamp(), reissuedBy: me.uid });
        return s.data().serial;
      }
      const last = ((cSnap.exists() && Number(cSnap.data().lastNo)) || 0) + 1;
      const serial = serialOf(y, last);
      tx.set(ref, { ...rec, year: y, seq: last, serial, printCount: 1, issuedAt: serverTimestamp(), issuedBy: me.uid });
      tx.set(cRef, { lastNo: last }, { merge: true });
      return serial;
    });
  }

  $('printBtn').addEventListener('click', async () => {
    if (!cur || !churchReady()) return;
    const inc = scopeList(cur.fam, cur.scope).filter((x) => amtOf(x) > 0);
    const amount = inc.reduce((s, x) => s + amtOf(x), 0);
    const name = $('hName').value.trim();
    const rrnRaw = $('hRrn').value.trim();
    const rrn = normRrn(rrnRaw);
    if (!amount) { setMsg('printMsg', '발급할 헌금이 없습니다.', 'err'); return; }
    if (!name) { setMsg('printMsg', '명의자 성명을 입력해 주세요.', 'err'); $('hName').focus(); return; }
    if (rrnRaw && !rrn) { setMsg('printMsg', '주민등록번호 13자리를 확인해 주세요.', 'err'); $('hRrn').focus(); return; }
    setMsg('printMsg', '');
    if (!rrn && !confirm('주민등록번호가 비어 있습니다. 빈칸으로 출력할까요?')) return;
    const dup = conflictsOf(ledger, docIdOf(), inc.map((x) => x.id));
    if (dup.length && !confirm(`${dup.map((d) => d.serial).join(', ')} 영수증에 이미 포함된 사람이 있습니다.\n같은 헌금이 두 번 발급됩니다. 계속할까요?`)) return;

    $('printBtn').disabled = true; $('printBtn').textContent = '발급 중…';
    try {
      // ★ 대장에는 이름·금액만 남긴다. 주민등록번호·주소는 넣지 않는다.
      const serial = await issueSerial({
        memberId: cur.m.id, memberNo: cur.m.no, name: cur.m.name, holderName: name, scope: cur.scope,
        included: inc.map((x) => ({ memberId: x.id, memberNo: x.no, name: x.name, amount: amtOf(x) })),
        includedIds: inc.map((x) => x.id), amount
      }, year);
      const useAtt = ATTS.filter((a) => { const c = $('attChecks').querySelector(`[data-att="${a.id}"]`); return c && c.checked; })
        .map((a) => atts[a.id] && atts[a.id].img).filter(Boolean);
      $('printArea').innerHTML = receiptHtml({ serial, name, rrn, addr: $('hAddr').value.trim(),
        church, year, amount, date: new Date() }) + useAtt.map(attHtml).join('');
      await imagesReady($('printArea'));
      window.print();
      ledger = await fetchLedger(year);
      renderScope();
    } catch (err) {
      console.error(err);
      setMsg('printMsg', '발급하지 못했습니다. (' + (err.code || err.message) + ')', 'err');
    }
    refreshPrintState();
  });
  const imagesReady = (root) => Promise.all(Array.from(root.querySelectorAll('img')).map((im) =>
    im.complete ? null : new Promise((r) => { im.onload = im.onerror = r; })));
  // 인쇄가 끝나면 주민번호가 들어 있는 인쇄용 화면을 바로 지운다.
  window.addEventListener('afterprint', () => { $('printArea').innerHTML = ''; });
  window.addEventListener('pagehide', () => { people = {}; xlBuf = null; $('hRrn').value = ''; $('printArea').innerHTML = ''; });

  // ---- 발급대장 ----
  const ymdOf = (ts) => { if (!ts || !ts.toDate) return ''; const d = ts.toDate(); return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`; };
  async function loadLedger() {
    const y = Number($('yearSel').value);
    $('ledTitle').textContent = `${y}년 발급 내역`;
    $('ledBox').innerHTML = '<div class="loading">불러오는 중…</div>';
    $('ledXls').disabled = true;
    try {
      ledger = await fetchLedger(y);
      if (!ledger.length) { $('ledBox').innerHTML = `<div class="loading">${y}년에 발급한 영수증이 없습니다.</div>`; return; }
      const sum = ledger.reduce((s, r) => s + Number(r.amount || 0), 0);
      $('ledBox').innerHTML = `<table class="t">
        <colgroup><col style="width:84px"><col style="width:52px"><col><col><col style="width:84px"><col style="width:100px"><col style="width:88px"><col style="width:40px"><col style="width:66px"></colgroup>
        <thead><tr><th>일련번호</th><th>ID</th><th>헌금인</th><th>명의</th><th>범위</th><th class="r">금액</th><th>발급일</th><th class="r">횟수</th><th></th></tr></thead>
        <tbody>${ledger.map((r) => `<tr><td>${esc(r.serial)}</td><td>${esc(padNo(r.memberNo))}</td><td>${esc(r.name)}</td>
          <td>${esc(r.holderName || r.name)}</td><td>${esc(SCOPES[r.scope] || SCOPES.self)}</td>
          <td class="r">${fmt(r.amount)}</td><td>${ymdOf(r.issuedAt)}</td><td class="r">${Number(r.printCount) || 1}</td>
          <td><button class="btn sm gray" data-re="${esc(r.id)}">재발급</button></td></tr>`).join('')}
          <tr><td colspan="5"><b>합계 ${ledger.length}건</b></td><td class="r"><b>${fmt(sum)}</b></td><td colspan="3"></td></tr>
        </tbody></table>`;
      $('ledXls').disabled = false;
    } catch (err) {
      console.error(err);
      $('ledBox').innerHTML = `<div class="loading">발급대장을 불러오지 못했습니다. (${esc(err.code || err.message)})</div>`;
    }
  }
  // 재발급: 그 헌금인을 대장에 남은 범위·명의 그대로 발급 탭에 띄운다. 주민번호는 다시 넣어야 한다.
  $('ledBox').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-re]'); if (!b) return;
    const r = ledger.find((x) => x.id === b.dataset.re);
    const m = r && members.find((x) => x.id === r.memberId);
    if (!m) { alert('명부에서 해당 성도를 찾을 수 없습니다.'); return; }
    try { await loadYear(); } catch (err) { console.error(err); alert('헌금 자료를 불러오지 못했습니다.'); return; }
    showTab('issue');
    selectPerson(m, { scope: r.scope, holderName: r.holderName || r.name });
  });
  $('ledXls').addEventListener('click', async () => {
    try {
      await loadScript(SHEETJS_CDN, 'XLSX');
      const y = Number($('yearSel').value);
      const incTxt = (r) => (Array.isArray(r.included) && r.included.length ? r.included : [{ name: r.name, amount: r.amount }])
        .map((x) => `${x.name} ${fmt(x.amount)}`).join(', ');
      const aoa = [['일련번호', 'ID', '헌금인', '명의', '범위', '포함 내역', '금액', '발급일', '발급 횟수']]
        .concat(ledger.map((r) => [r.serial, Number(r.memberNo) || '', r.name, r.holderName || r.name, SCOPES[r.scope] || SCOPES.self,
          incTxt(r), Number(r.amount || 0), ymdOf(r.issuedAt), Number(r.printCount) || 1]));
      const ws = window.XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [{ wch: 12 }, { wch: 7 }, { wch: 12 }, { wch: 12 }, { wch: 11 }, { wch: 44 }, { wch: 14 }, { wch: 12 }, { wch: 10 }];
      const wb = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(wb, ws, y + '년');
      window.XLSX.writeFile(wb, `기부금영수증_발급대장_${y}.xlsx`);
    } catch (err) { console.error(err); alert('엑셀로 내보내지 못했습니다.'); }
  });
  // 연도를 바꾸면 합계·대장을 다시 읽어야 한다. 고른 사람도 비운다.
  $('yearSel').addEventListener('change', () => { year = 0; clearPerson(); setMsg('aggMsg', ''); if (!$('tab-ledger').hidden) loadLedger(); });

  // ---- 시작 ----
  onAuthStateChanged(auth, async (user) => {
    if (!user) { location.replace('index.html'); return; }
    try {
      const snap = await getDoc(doc(db, 'users', user.uid));
      const lv = snap.exists() ? (snap.data().level || 1) : 1;
      if (lv < MIN_LEVEL) { alert('기부금영수증은 재정 담당자만 이용할 수 있습니다.'); location.replace('index.html'); return; }
      me = user;
    } catch (e) {
      alert('정보를 불러오지 못했습니다. 다시 시도해 주세요.');
      location.replace('index.html'); return;
    }
    buildYears();
    renderChurch(); renderAtts(); renderAttChecks(); refreshPrintState();
    try {
      const ms = await getDocs(collection(db, 'members'));
      members = ms.docs.map((d) => {
        const m = d.data();
        return { id: d.id, no: Number(m.memberNo) || 0, name: String(m.name || '').trim(),
          householdId: m.householdId || null, spouseId: m.spouseId || null, relation: m.relation || '',
          addr: [m.address, m.addressDetail].map((s) => String(s || '').trim()).filter(Boolean).join(' ') };
      });
    } catch (e) { console.error(e); setMsg('aggMsg', '성도 명부를 불러오지 못했습니다. (' + (e.code || e.message) + ')', 'err'); }
    try { await loadConfig(); }
    catch (e) {
      console.error(e);
      setMsg('chMsg', '설정을 불러오지 못했습니다. Firestore 규칙(receiptConfig)이 배포되었는지 확인해 주세요. (' + (e.code || e.message) + ')', 'err');
    }
  });
