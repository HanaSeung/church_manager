
    function adjustHeadSpace() {
      var head = document.getElementById('fixedHead');
      var wrap = document.querySelector('.wrap');
      if (head && wrap) wrap.style.paddingTop = (head.offsetHeight + 12) + 'px';
    }
    window.addEventListener('resize', adjustHeadSpace);
    window.addEventListener('load', adjustHeadSpace);

    var BIBLE = null;
    var curBook = 0, curChap = 0;
    var FS_MIN = 14, FS_MAX = 40;
    var FS = 20;
    try { var _sf = parseInt(localStorage.getItem('bibleFontPx'), 10); if (_sf >= FS_MIN && _sf <= FS_MAX) FS = _sf; } catch (e) {}
    var VERSIONS = [];
    var IMPORTED_VERSIONS = [];
    // 모든 성경은 개인 불러오기(IndexedDB) 전용. 옛 배포본 삭제/복원 설정은 정리.
    try { localStorage.removeItem('bibleRemovedDeployed'); } catch (e) {}
    var curVersion = '';

    var locBtn = document.getElementById('locBtn');
    var locBook = document.getElementById('locBook');
    var locCV = document.getElementById('locCV');
    var verBtn = document.getElementById('verBtn');
    var verOverlay = document.getElementById('verOverlay');
    var verList = document.getElementById('verList');
    var pickerOverlay = document.getElementById('pickerOverlay');
    var colBook = document.getElementById('colBook');
    var colChap = document.getElementById('colChap');
    var colVerse = document.getElementById('colVerse');
    var contentEl = document.getElementById('content');
    var statusEl = document.getElementById('status');
    var curVerse = 1;

    // DB 준비 후 앱 시작 (배포 목록 + 임포트 목록 병합)
    function startApp() {
      // 모든 성경은 개인 불러오기(IndexedDB). 배포본 없음.
      refreshVersions(function () {
        if (!VERSIONS.length) { showBlank(); return; }
        var last = readLast();
        var v = (last && last.v && VERSIONS.indexOf(last.v) !== -1) ? last.v : VERSIONS[0];
        var b = last ? (last.b | 0) : 0, c = last ? (last.c | 0) : 0, vs = last ? ((last.vs | 0) || 1) : 1;
        PENDING_VIEW = last ? { par: last.par, wj: last.wj, comm: last.comm } : null;
        curVersion = v;
        loadVersion(v, b, c, vs);
      });
    }
    openLexDB(startApp);

    // 이름 정규화 (괄호·공백 제거, 소문자) — 중복 판별용. 예: "NIV(2011)"="NIV2011"
    function normName(s) { return String(s).replace(/[()\s]/g, '').toLowerCase(); }

    // 임포트 번역본 목록 갱신 (모두 개인 불러오기)
    function refreshVersions(cb) {
      getVersionKeys(function (keys) {
        IMPORTED_VERSIONS = keys || [];
        VERSIONS = applyVerOrder(IMPORTED_VERSIONS.slice());
        buildVersionOptions();
        cb && cb();
      });
    }

    var HEB = false; // 현재 번역본이 히브리어(오른쪽→왼쪽)인지

    // 번역본 설명 — 각 번역본 JSON의 desc 필드에서 읽어 localStorage 에 캐시.
    // 데이터에 없으면 아래 기본값(DEFAULT_DESC)으로 폴백 (알려진 번역본은 재임포트 없이 즉시 표시)
    var DEFAULT_DESC = {
      '개역개정': '대한성서공회가 펴낸 한국 개신교의 공인 표준 번역. 1961년 개역한글판을 현대 어법에 맞게 다듬어 1998년 개정한 판으로, 대다수 한국 교회가 예배·설교에 표준으로 사용한다.',
      '개역개정S': '개역개정 본문에 히브리어·헬라어 스트롱 코드를 붙인 원어 연구용 판. 한글 단어를 탭하면 해당 원어의 뜻을 바로 확인할 수 있어 묵상·설교 준비에 유용하다.',
      '새번역': '대한성서공회가 원문에 충실하면서도 현대 한국어 어법으로 다듬은 번역. 예배와 개인 묵상을 모두 염두에 두어 자연스러운 문장과 정확성의 균형을 지향한다.',
      '쉬운성경': '원문의 뜻을 초신자와 어린이도 쉽게 이해하도록 풀어 쓴 우리말 번역. 어려운 신학 용어와 문장을 일상적 표현으로 바꿔 통독과 처음 성경 읽기에 적합하다.',
      '공동번역': '개신교와 천주교가 공동으로 번역해 1977년 펴낸 초교파 번역. 유려하고 문학적인 우리말 문체가 특징으로, 두 교단이 함께 읽을 수 있도록 만들어졌다.',
      '바른성경': '원문에 충실한 보수적 직역을 지향하는 한국어 번역. 한국성경공회가 펴냈으며 정확한 축자적 번역과 보수 신학적 관점을 특징으로 한다.',
      '현대인': '원문의 의미를 쉬운 현대 한국어로 풀어 옮긴 의역 번역. 문장을 부드럽게 다듬어 읽기 편하며 통독과 개인 묵상에 적합하다.',
      'ESV': '원문의 어순과 표현을 최대한 살린 직역 위주의 현대 영어 번역(English Standard Version). 2001년 초판으로 정확성과 문학적 품위를 함께 추구해 영어권에서 널리 쓰인다.',
      'NASB': '원문을 가장 문자적으로 옮긴 것으로 평가받는 직역 위주의 영어 번역(New American Standard Bible). 정확성을 최우선으로 해 원어 연구와 정밀한 본문 비교에 유용하다.',
      'NIV(2011)': '성경 원문의 의미를 자연스러운 현대 영어로 옮긴 국제 표준 번역(New International Version). 1978년 초판, 2011년 개정판이며 직역과 의역의 균형을 지향해 전 세계에서 가장 널리 읽히는 영어 성경 중 하나.',
      'KJV(1611)': '1611년 영국 제임스 1세의 명으로 완성된 흠정역(King James Version). 장중하고 고전적인 영어 문체로 400년 넘게 영어권 교회의 표준으로 사랑받아 온 대표적 전통 번역.',
      'BHSStp': '히브리어 구약 원문 표준판(Biblia Hebraica Stuttgartensia)에 스트롱 코드를 붙인 판. 마소라 본문 기반의 구약 원어 텍스트로 히브리어 단어 연구에 사용한다.',
      'LXXStp': '헬라어로 번역된 구약 성경인 70인역(Septuagint)에 스트롱 코드를 붙인 판. 기원전 3~2세기 번역으로 신약의 구약 인용 연구와 헬라어 학습에 유용하다.'
    };
    var DESC_MAP = {};
    try { DESC_MAP = JSON.parse(localStorage.getItem('bibleVerDesc') || '{}') || {}; } catch (e) { DESC_MAP = {}; }
    function setDesc(name, desc) {
      if (!name || !desc || DESC_MAP[name] === desc) return;
      DESC_MAP[name] = desc;
      try { localStorage.setItem('bibleVerDesc', JSON.stringify(DESC_MAP)); } catch (e) {}
    }
    // 알려진 번역본은 코드의 상세 설명(DEFAULT_DESC) 우선 → 옛 캐시에 막히지 않음. 그 외는 파일 desc(DESC_MAP).
    function getDesc(name) { return DEFAULT_DESC[name] || DESC_MAP[name] || ''; }

    function buildVersionOptions() {
      verList.innerHTML = '';
      VERSIONS.forEach(function (v) {
        var el = document.createElement('div');
        el.className = 'pick-item ver-item' + (v === curVersion ? ' on' : '');
        el.setAttribute('data-ver', v);
        var h = document.createElement('span');
        h.className = 'ver-handle'; h.textContent = '≡'; h.title = '드래그로 순서 변경';
        el.appendChild(h);
        var nm = document.createElement('span');
        nm.className = 'ver-name';
        nm.textContent = v;
        el.appendChild(nm);
        var d = getDesc(v);
        if (d) {
          var ds = document.createElement('span');
          ds.className = 'ver-desc';
          ds.textContent = d;
          el.appendChild(ds);
        }
        el.addEventListener('click', function (e) {
          if (e.target.closest && e.target.closest('.ver-handle')) return; // 손잡이는 선택 아님
          if (PAR_PICK_IDX >= 0) { pickParVersion(v); return; }             // 병행 슬롯 선택
          verOverlay.style.display = 'none';
          if (v !== curVersion) loadVersion(v, curBook, curChap);
        });
        verList.appendChild(el);
      });
    }

    // 드래그로 번역본 순서 변경 — SortableJS (터치·마우스 안정 지원)
    function saveVerOrderFromDOM() {
      var order = [];
      verList.querySelectorAll('.ver-item').forEach(function (el) { order.push(el.getAttribute('data-ver')); });
      VERSIONS = order.slice();
      try { localStorage.setItem('bibleVerOrder', JSON.stringify(order)); } catch (e) {}
    }
    if (window.Sortable) {
      Sortable.create(verList, {
        handle: '.ver-handle',
        animation: 150,
        delay: 120,               // 살짝 눌러야 시작(스크롤과 구분)
        delayOnTouchOnly: true,
        touchStartThreshold: 5,
        onEnd: saveVerOrderFromDOM
      });
    }
    // 저장된 사용자 순서 적용 (새 번역본은 뒤에 붙임)
    function applyVerOrder(list) {
      var saved = [];
      try { saved = JSON.parse(localStorage.getItem('bibleVerOrder') || '[]'); } catch (e) {}
      if (!saved.length) return list;
      var out = [];
      saved.forEach(function (n) { if (list.indexOf(n) !== -1 && out.indexOf(n) === -1) out.push(n); });
      list.forEach(function (n) { if (out.indexOf(n) === -1) out.push(n); });
      return out;
    }

    function applyBible(data, version, bookIdx, chapIdx, jumpVerse) {
      BIBLE = data;
      try { HEB = /[֐-׿]/.test((data.books[0].chapters[0][0]) || ''); } catch (e) { HEB = false; }
      curVersion = version;
      verBtn.textContent = version;
      if (data && data.desc) setDesc(version, data.desc);
      buildVersionOptions();
      detectCodes();
      statusEl.style.display = 'none';
      showChapter(bookIdx || 0, chapIdx || 0, jumpVerse);
      adjustHeadSpace();
    }

    // 번역본이 하나도 없을 때
    function showBlank() {
      BIBLE = null; curVersion = '';
      verBtn.textContent = '번역본 없음';
      try { locBook.textContent = ''; locCV.textContent = ''; } catch (e) {}
      statusEl.style.display = 'none';
      contentEl.style.display = 'block';
      contentEl.innerHTML = '<div style="color:var(--muted);text-align:center;padding:48px 16px;font-size:15px;line-height:1.8;">번역본이 없습니다.<br>우측 상단 옵션 또는 번역본 선택(＋불러오기)에서 불러오세요.</div>';
      if (window._closeCommSheet) window._closeCommSheet();
    }

    function loadVersion(version, bookIdx, chapIdx, jumpVerse) {
      statusEl.style.display = 'block';
      statusEl.textContent = version + ' 데이터를 불러오는 중…';
      contentEl.style.display = 'none';
      // 모든 성경은 개인 임포트(IndexedDB)에서 로드
      getVersion(version, function (data) {
        if (data && data.books) { applyBible(data, version, bookIdx, chapIdx, jumpVerse); }
        else { statusEl.style.display = 'block'; statusEl.textContent = version + ' 데이터를 불러오지 못했습니다. 옵션에서 다시 불러오세요.'; }
      });
    }

    // 버전 선택창
    verBtn.addEventListener('click', function () {
      buildVersionOptions();
      verOverlay.style.display = 'flex';
    });
    document.getElementById('verBack').addEventListener('click', function () {
      PAR_PICK_IDX = -1;
      verOverlay.style.display = 'none';
    });
    verOverlay.addEventListener('click', function (e) {
      if (e.target === verOverlay) { PAR_PICK_IDX = -1; verOverlay.style.display = 'none'; }
    });

    function updateLocBtn() {
      if (!BIBLE) return;
      locBook.textContent = BIBLE.books[curBook].abbr || BIBLE.books[curBook].name;
      locCV.textContent = (curChap + 1) + ':' + curVerse;
    }

    function showChapter(bookIdx, chapIdx, jumpVerse) {
      if (!BIBLE || !BIBLE.books) return;
      if (!BIBLE.books[bookIdx]) bookIdx = 0;                              // 다른 번역본은 책 구성이 달라 범위 보정
      if (!BIBLE.books[bookIdx].chapters[chapIdx]) chapIdx = 0;
      curBook = bookIdx; curChap = chapIdx;
      curVerse = jumpVerse && jumpVerse >= 1 ? jumpVerse : 1;
      contentEl.style.display = 'block';
      contentEl.dir = HEB ? 'rtl' : 'ltr'; // 히브리어는 오른쪽→왼쪽

      updateLocBtn();
      if (window._refreshComm) window._refreshComm(); // 주석 시트 열려있으면 현재 장으로 갱신

      // 원전분해 켜짐: 현재 장 데이터 준비 후 다시 렌더 (단일·병행 공통)
      if (WONJEON_ON && (!WONJEON_CH || WONJEON_CH.book !== bookIdx + 1 || WONJEON_CH.chap !== chapIdx + 1)) {
        ensureWonjeon(bookIdx, chapIdx, function () { showChapter(bookIdx, chapIdx, jumpVerse); });
        return;
      }

      if (PAR_ON) { contentEl.dir = 'ltr'; renderParallel(); return; } // 병행 보기

      var book = BIBLE.books[bookIdx];
      var verses = book.chapters[chapIdx];

      CUR_FN = {}; // 장 바뀔 때 각주 초기화
      var html = '<div class="chap-title">' + book.name + ' ' + (chapIdx + 1) + '장</div>';
      verses.forEach(function (txt, i) {
        html += '<p class="verse" id="v' + (i + 1) + '"><span class="vnum">' + (i + 1) + '</span>' +
          '<span class="vtext">' + renderVerseText(txt, i + 1) + '</span></p>';
        if (WONJEON_ON) html += wonjeonHTML(i + 1); // 각 절 아래 원전분해
      });
      contentEl.innerHTML = html;

      if (jumpVerse && jumpVerse >= 1 && jumpVerse <= verses.length) {
        highlightVerse(jumpVerse);
      } else {
        window.scrollTo(0, 0);
      }
      updateTopVerse();
      if (!VIEW_RESTORED) { VIEW_RESTORED = true; applyPendingView(); } // 최초 렌더 후 저장된 보기 상태 복원
      if (window.AUDIO) window.AUDIO.onRender();
      saveLast();
    }

    // 화면 맨 위에 보이는 절을 찾아 표시 갱신
    function updateTopVerse() {
      if (!BIBLE) return;
      var head = document.getElementById('fixedHead');
      var threshold = (head ? head.offsetHeight : 0) + 8;
      var verses = contentEl.querySelectorAll('.verse');
      var top = 1;
      for (var i = 0; i < verses.length; i++) {
        if (verses[i].getBoundingClientRect().top <= threshold) top = i + 1;
        else break;
      }
      if (top !== curVerse) {
        curVerse = top;
        locCV.textContent = (curChap + 1) + ':' + curVerse;
        if (VIEW_RESTORED) saveLast(); // 스크롤로 절 바뀌면 위치 저장
      }
    }

    var scrollTick = false;
    window.addEventListener('scroll', function () {
      if (scrollTick) return;
      scrollTick = true;
      window.requestAnimationFrame(function () {
        updateTopVerse();
        scrollTick = false;
      });
    });

    function highlightVerse(v) {
      var el = document.getElementById('v' + v);
      if (!el) return;
      document.querySelectorAll('.verse.hl').forEach(function (e) { e.classList.remove('hl'); });
      el.classList.add('hl');
      var y = el.getBoundingClientRect().top + window.pageYOffset - 120;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }

    function escapeHtml(s) {
      return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    // ===== 3단 피커 (책·장·절) =====
    var pickBook = 0, pickChap = 0;

    function openPicker() {
      pickBook = curBook; pickChap = curChap;
      renderBookCol();
      renderChapCol();
      renderVerseCol();
      // 현재 책이 구약(0~38)/신약(39~)인지에 따라 분절 버튼 활성 표시
      document.getElementById('otTab').classList.toggle('on', pickBook < 39);
      document.getElementById('ntTab').classList.toggle('on', pickBook >= 39);
      pickerOverlay.style.display = 'flex';
      setTimeout(scrollPickerToSelected, 0);
    }
    function closePicker() { pickerOverlay.style.display = 'none'; }

    function renderBookCol() {
      var html = '';
      BIBLE.books.forEach(function (b, i) {
        html += '<div class="pick-item' + (i === pickBook ? ' on' : '') +
          '" data-i="' + i + '">' + b.name + '</div>';
      });
      colBook.innerHTML = html;
      colBook.querySelectorAll('.pick-item').forEach(function (el) {
        el.addEventListener('click', function () {
          pickBook = parseInt(this.getAttribute('data-i'), 10);
          pickChap = 0;
          renderBookCol(); renderChapCol(); renderVerseCol();
        });
      });
    }

    function renderChapCol() {
      var n = BIBLE.books[pickBook].chapters.length;
      var html = '';
      for (var c = 0; c < n; c++) {
        html += '<div class="pick-item' + (c === pickChap ? ' on' : '') +
          '" data-i="' + c + '">' + (c + 1) + '</div>';
      }
      colChap.innerHTML = html;
      colChap.querySelectorAll('.pick-item').forEach(function (el) {
        el.addEventListener('click', function () {
          pickChap = parseInt(this.getAttribute('data-i'), 10);
          renderChapCol(); renderVerseCol();
        });
      });
    }

    function renderVerseCol() {
      var verses = BIBLE.books[pickBook].chapters[pickChap];
      var html = '';
      for (var v = 1; v <= verses.length; v++) {
        html += '<div class="pick-item" data-v="' + v + '">' + v + '</div>';
      }
      colVerse.innerHTML = html;
      colVerse.querySelectorAll('.pick-item').forEach(function (el) {
        el.addEventListener('click', function () {
          var v = parseInt(this.getAttribute('data-v'), 10);
          closePicker();
          showChapter(pickBook, pickChap, v);
        });
      });
    }

    function scrollPickerToSelected() {
      [colBook, colChap].forEach(function (col) {
        var on = col.querySelector('.pick-item.on');
        if (on) col.scrollTop = on.offsetTop - col.clientHeight / 2 + on.clientHeight / 2;
      });
    }

    function findBookIndex(name) {
      for (var i = 0; i < BIBLE.books.length; i++) {
        if (BIBLE.books[i].name === name) return i;
      }
      return -1;
    }

    function scrollBookToIndex(idx) {
      if (idx < 0) return;
      var items = colBook.querySelectorAll('.pick-item');
      if (items[idx]) colBook.scrollTop = items[idx].offsetTop;
    }

    locBtn.addEventListener('click', openPicker);

    // '<' : 적용 없이 창 닫기 (나가기)
    document.getElementById('pickerBack').addEventListener('click', closePicker);

    // 구약 : 책 목록을 창세기로 스크롤
    document.getElementById('otTab').addEventListener('click', function () {
      this.classList.add('on');
      document.getElementById('ntTab').classList.remove('on');
      var i = findBookIndex('창세기');
      scrollBookToIndex(i >= 0 ? i : 0);
    });

    // 신약 : 책 목록을 마태복음으로 스크롤
    document.getElementById('ntTab').addEventListener('click', function () {
      this.classList.add('on');
      document.getElementById('otTab').classList.remove('on');
      var i = findBookIndex('마태복음');
      scrollBookToIndex(i >= 0 ? i : 39);
    });

    // 확인 : 현재 선택(책·장)으로 본문 표시 후 닫기
    document.getElementById('pickerOk').addEventListener('click', function () {
      closePicker();
      showChapter(pickBook, pickChap);
    });

    pickerOverlay.addEventListener('click', function (e) {
      if (e.target === pickerOverlay) closePicker();
    });

    document.getElementById('prevBtn').addEventListener('click', function () {
      if (curChap > 0) showChapter(curBook, curChap - 1);
      else if (curBook > 0) showChapter(curBook - 1, BIBLE.books[curBook - 1].chapters.length - 1);
    });
    document.getElementById('nextBtn').addEventListener('click', function () {
      if (curChap < BIBLE.books[curBook].chapters.length - 1) showChapter(curBook, curChap + 1);
      else if (curBook < BIBLE.books.length - 1) showChapter(curBook + 1, 0);
    });

    function setFont(v) {
      FS = Math.max(FS_MIN, Math.min(FS_MAX, v));
      document.documentElement.style.setProperty('--fs', FS + 'px');
      try { localStorage.setItem('bibleFontPx', FS); } catch (e) {}
    }
    document.getElementById('fsUp').addEventListener('click', function () { setFont(FS + 2); });
    document.getElementById('fsDown').addEventListener('click', function () { setFont(FS - 2); });
    setFont(FS);

    // ===== 오디오 플레이어 + 절 정밀 동기화 (Firebase Storage → 기기 저장 → 오프라인) =====
    window.AUDIO = (function () {
      var SYNC = null;
      var BOOKS66 = ['창세기','출애굽기','레위기','민수기','신명기','여호수아','사사기','룻기','사무엘상','사무엘하','열왕기상','열왕기하','역대상','역대하','에스라','느헤미야','에스더','욥기','시편','잠언','전도서','아가','이사야','예레미야','예레미야애가','에스겔','다니엘','호세아','요엘','아모스','오바댜','요나','미가','나훔','하박국','스바냐','학개','스가랴','말라기','마태복음','마가복음','누가복음','요한복음','사도행전','로마서','고린도전서','고린도후서','갈라디아서','에베소서','빌립보서','골로새서','데살로니가전서','데살로니가후서','디모데전서','디모데후서','디도서','빌레몬서','히브리서','야고보서','베드로전서','베드로후서','요한일서','요한이서','요한삼서','유다서','요한계시록'];
      var NAME2NO = {}; BOOKS66.forEach(function (n, i) { NAME2NO[n] = i + 1; });

      var au = document.getElementById('bAudio');
      var bar = document.getElementById('audioBar');
      var elTitle = document.getElementById('auTitle'), elCur = document.getElementById('auCur'),
          elDur = document.getElementById('auDur'), elSeek = document.getElementById('auSeek'),
          btnPlay = document.getElementById('auPlay'), btnPrev = document.getElementById('auPrev'),
          btnNext = document.getElementById('auNext'), btnRate = document.getElementById('auRate'),
          btnAuto = document.getElementById('auAuto'), btnManage = document.getElementById('auManage'),
          btnClose = document.getElementById('auClose'), audioBtn = document.getElementById('audioBtn');
      var mgr = document.getElementById('auMgr'), mgrBody = document.getElementById('auMgrBody'),
          mgrMask = document.getElementById('auMgrMask'), mgrX = document.getElementById('auMgrX');
      var on = false, curName = '', curCh = 0, curVIdx = -1, seeking = false, curURL = null;
      var RATES = [1, 1.25, 1.5, 2, 0.8];
      var rate = parseFloat(localStorage.getItem('bibleAuRate') || '1') || 1;
      var autoAdv = localStorage.getItem('bibleAuAuto') !== '0';

      function tst(m) { try { toast(m); } catch (e) {} }
      function fmt(s) { s = Math.max(0, s | 0); var m = (s / 60) | 0, x = s % 60; return m + ':' + (x < 10 ? '0' : '') + x; }
      function rlabel(r) { return (String(r).indexOf('.') === -1 ? r + '.0' : String(r)) + '×'; }
      function bookName() { return (BIBLE && BIBLE.books && BIBLE.books[curBook]) ? BIBLE.books[curBook].name : ''; }
      function bookNo(name) { return NAME2NO[name] || 0; }
      function isMember() { return !!(window.CHURCH && window.CHURCH.level >= 2); }

      // --- IndexedDB 오디오 저장소 (key "책번호/장") ---
      function akey(no, ch) { return no + '/' + ch; }
      function putAudio(no, ch, blob, cb) { if (!LEXDB) { cb && cb(false); return; } try { var tx = LEXDB.transaction('audio', 'readwrite'); tx.objectStore('audio').put(blob, akey(no, ch)); tx.oncomplete = function () { cb && cb(true); }; tx.onerror = function () { cb && cb(false); }; } catch (e) { cb && cb(false); } }
      function getAudio(no, ch, cb) { if (!LEXDB) { cb && cb(null); return; } try { var r = LEXDB.transaction('audio', 'readonly').objectStore('audio').get(akey(no, ch)); r.onsuccess = function () { cb && cb(r.result || null); }; r.onerror = function () { cb && cb(null); }; } catch (e) { cb && cb(null); } }
      function delAudio(no, ch, cb) { if (!LEXDB) { cb && cb(); return; } try { var tx = LEXDB.transaction('audio', 'readwrite'); tx.objectStore('audio').delete(akey(no, ch)); tx.oncomplete = function () { cb && cb(); }; tx.onerror = function () { cb && cb(); }; } catch (e) { cb && cb(); } }
      function audioKeys(cb) { if (!LEXDB) { cb && cb([]); return; } try { var r = LEXDB.transaction('audio', 'readonly').objectStore('audio').getAllKeys(); r.onsuccess = function () { cb && cb(r.result || []); }; r.onerror = function () { cb && cb([]); }; } catch (e) { cb && cb([]); } }

      // --- 재생 ---
      function setTitle() { elTitle.textContent = bookName() + ' ' + (curChap + 1) + '장'; }
      function revokeURL() { if (curURL) { try { URL.revokeObjectURL(curURL); } catch (e) {} curURL = null; } }
      function playBlob(blob, startAt) {
        revokeURL(); curURL = URL.createObjectURL(blob);
        au.src = curURL; au.playbackRate = rate;
        if (startAt != null) { try { au.currentTime = startAt; } catch (e) {} }
        au.play().catch(function () {});
      }
      function fetchChapter(no, ch, cb) {
        if (!window.CHURCH || !window.CHURCH.getBlob) { cb(false); return; }
        window.CHURCH.getBlob('audio/' + no + '/' + ch + '.mp3').then(function (b) { cb(true, b); }).catch(function () { cb(false); });
      }
      function playCur(startAt) {
        var name = bookName(), no = bookNo(name), ch = curChap + 1;
        if (!no) { au.pause(); clearHL(); setTitle(); return; }
        curName = name; curCh = ch; curVIdx = -1; setTitle(); mediaMeta();
        getAudio(no, ch, function (blob) {
          if (blob) { playBlob(blob, startAt); return; }
          if (!isMember()) { openManage(); return; }
          elTitle.textContent = name + ' ' + ch + '장 · 받는 중…';
          fetchChapter(no, ch, function (ok, blob2) {
            if (ok && blob2) { putAudio(no, ch, blob2, function () { playBlob(blob2, startAt); setTitle(); refreshManage(); }); }
            else { tst('오디오를 불러오지 못했습니다'); setTitle(); }
          });
        });
      }
      function openBar() { on = true; bar.hidden = false; document.body.classList.add('auopen'); audioBtn.classList.add('on'); playCur(null); }
      function closeBar() { on = false; bar.hidden = true; document.body.classList.remove('auopen'); audioBtn.classList.remove('on'); au.pause(); revokeURL(); clearHL(); }

      function clearHL() { var e = contentEl.querySelector('.verse.auplay'); if (e) e.classList.remove('auplay'); }
      function highlightPlaying(vidx) {
        if (vidx === curVIdx) return; curVIdx = vidx; clearHL();
        if (vidx < 1) return;
        var el = document.getElementById('v' + vidx); if (!el) return;
        el.classList.add('auplay');
        var r = el.getBoundingClientRect(), head = document.getElementById('fixedHead');
        var top = (head ? head.offsetHeight : 0) + 70, bot = window.innerHeight - 170;
        if (r.top < top || r.bottom > bot) window.scrollTo({ top: r.top + window.pageYOffset - top, behavior: 'smooth' });
      }
      function syncVerse() {
        var arr = SYNC && SYNC[curName] && SYNC[curName][String(curCh)];
        if (!arr || !arr.length) return;
        var t = au.currentTime, i = 0;
        for (var k = 0; k < arr.length; k++) { if (arr[k] <= t + 0.02) i = k + 1; else break; }
        if (t < arr[0]) i = 0;
        highlightPlaying(i);
      }
      function gotoNext() { if (curChap < BIBLE.books[curBook].chapters.length - 1) showChapter(curBook, curChap + 1); else if (curBook < BIBLE.books.length - 1) showChapter(curBook + 1, 0); else return false; return true; }
      function gotoPrev() { if (curChap > 0) showChapter(curBook, curChap - 1); else if (curBook > 0) showChapter(curBook - 1, BIBLE.books[curBook - 1].chapters.length - 1); }

      au.addEventListener('timeupdate', function () { if (!seeking && au.duration) { elSeek.value = (au.currentTime / au.duration * 1000) | 0; elCur.textContent = fmt(au.currentTime); } syncVerse(); });
      au.addEventListener('loadedmetadata', function () { elDur.textContent = fmt(au.duration); });
      au.addEventListener('play', function () { btnPlay.textContent = '⏸'; });
      au.addEventListener('pause', function () { btnPlay.textContent = '▶'; });
      au.addEventListener('ended', function () { if (!(autoAdv && gotoNext())) clearHL(); });
      elSeek.addEventListener('input', function () { seeking = true; if (au.duration) { au.currentTime = au.duration * elSeek.value / 1000; elCur.textContent = fmt(au.currentTime); } });
      elSeek.addEventListener('change', function () { seeking = false; });
      btnPlay.addEventListener('click', function () { if (au.paused) au.play(); else au.pause(); });
      btnPrev.addEventListener('click', gotoPrev);
      btnNext.addEventListener('click', gotoNext);
      btnClose.addEventListener('click', closeBar);
      btnRate.addEventListener('click', function () { rate = RATES[(RATES.indexOf(rate) + 1) % RATES.length]; au.playbackRate = rate; btnRate.textContent = rlabel(rate); try { localStorage.setItem('bibleAuRate', rate); } catch (e) {} });
      btnAuto.addEventListener('click', function () { autoAdv = !autoAdv; btnAuto.classList.toggle('on', autoAdv); try { localStorage.setItem('bibleAuAuto', autoAdv ? '1' : '0'); } catch (e) {} });
      if (btnManage) btnManage.addEventListener('click', openManage);
      audioBtn.addEventListener('click', function () { if (on) { closeBar(); return; } if (!isMember()) { openManage(); return; } openBar(); });
      contentEl.addEventListener('click', function (e) {
        if (!on) return;
        var p = e.target.closest && e.target.closest('.verse'); if (!p || !p.id) return;
        var v = parseInt(p.id.slice(1), 10); if (!v) return;
        var arr = SYNC && SYNC[curName] && SYNC[curName][String(curCh)];
        if (arr && arr[v - 1] != null) { au.currentTime = arr[v - 1]; au.play(); }
      });

      // --- 다운로드 관리 ---
      function chaptersOf(names) { var out = []; names.forEach(function (nm) { var no = NAME2NO[nm]; var chs = SYNC && SYNC[nm] ? Object.keys(SYNC[nm]) : []; chs.forEach(function (c) { out.push({ no: no, ch: parseInt(c, 10) }); }); }); return out; }
      function scopeList(scope) { if (scope === 'all') return chaptersOf(BOOKS66); if (scope === 'ot') return chaptersOf(BOOKS66.slice(0, 39)); if (scope === 'nt') return chaptersOf(BOOKS66.slice(39)); return chaptersOf([scope]); }
      var dlBusy = false;
      function downloadScope(scope, btn) {
        if (dlBusy) { tst('다운로드 진행 중입니다'); return; }
        if (!isMember()) { tst('성도 로그인이 필요합니다'); return; }
        var list = scopeList(scope); if (!list.length) return;
        dlBusy = true; var i = 0, okc = 0; var orig = btn ? btn.textContent : '';
        function step() {
          if (i >= list.length) { dlBusy = false; if (btn) btn.textContent = orig; refreshManage(); tst('다운로드 완료: ' + okc + '장'); return; }
          var it = list[i++];
          if (btn) btn.textContent = Math.round(i / list.length * 100) + '%';
          getAudio(it.no, it.ch, function (existing) {
            if (existing) { okc++; step(); return; }
            fetchChapter(it.no, it.ch, function (ok, blob) {
              if (ok && blob) { putAudio(it.no, it.ch, blob, function () { okc++; step(); }); }
              else { step(); }
            });
          });
        }
        step();
      }
      function deleteScope(scope) { var list = scopeList(scope), i = 0; function step() { if (i >= list.length) { refreshManage(); return; } var it = list[i++]; delAudio(it.no, it.ch, step); } step(); }

      function openManage() { if (!mgr) return; mgr.hidden = false; mgrMask.hidden = false; document.body.classList.add('mgropen'); refreshManage(); }
      function closeManage() { if (!mgr) return; mgr.hidden = true; mgrMask.hidden = true; document.body.classList.remove('mgropen'); }
      function rowHTML(label, scope, set) {
        var list = scopeList(scope), have = 0; list.forEach(function (it) { if (set[it.no + '/' + it.ch]) have++; });
        return '<div class="mgr-row"><div class="mgr-nm">' + label + ' <span class="mgr-sub">' + have + '/' + list.length + '장</span></div>' +
          '<div class="mgr-act"><button class="mgr-dl" data-dl="' + scope + '">' + (list.length && have >= list.length ? '완료' : '다운로드') + '</button>' +
          (have > 0 ? '<button class="mgr-del" data-del="' + scope + '">삭제</button>' : '') + '</div></div>';
      }
      function refreshManage() {
        if (!mgr || mgr.hidden) return;
        if (!window.CHURCH || !window.CHURCH.ready) { mgrBody.innerHTML = '<div class="mgr-msg">로그인 상태 확인 중…</div>'; return; }
        if (!isMember()) {
          mgrBody.innerHTML = '<div class="mgr-msg">오디오 성경은 <b>성도(회원 2단계 이상)</b>만 이용할 수 있습니다.<br>로그인 후 관리자 승인이 필요합니다.</div>' +
            '<div class="mgr-act" style="justify-content:center"><a class="mgr-dl" href="index.html">로그인 하러 가기</a></div>';
          return;
        }
        if (!SYNC) { mgrBody.innerHTML = '<div class="mgr-msg">준비 중…</div>'; return; }
        audioKeys(function (keys) {
          var set = {}; keys.forEach(function (k) { set[k] = 1; });
          var mb = Math.round(keys.length * 2.6);
          var h = '<div class="mgr-msg">저장됨 <b>' + keys.length + '장</b> (약 ' + mb + 'MB) · 다운로드 후엔 오프라인 재생됩니다</div>';
          h += rowHTML('전체', 'all', set) + rowHTML('구약', 'ot', set) + rowHTML('신약', 'nt', set);
          h += '<div class="mgr-hd">책별 (탭하면 그 책 다운로드)</div><div class="mgr-books">';
          BOOKS66.forEach(function (nm) { var list = scopeList(nm), have = 0; list.forEach(function (it) { if (set[it.no + '/' + it.ch]) have++; });
            h += '<button class="mgr-book' + (list.length && have >= list.length ? ' done' : '') + '" data-dl="' + nm + '">' + nm + (have > 0 ? ' <span class="mgr-sub">' + have + '/' + list.length + '</span>' : '') + '</button>'; });
          h += '</div>';
          mgrBody.innerHTML = h;
          mgrBody.querySelectorAll('[data-dl]').forEach(function (b) { b.onclick = function () { downloadScope(b.getAttribute('data-dl'), b); }; });
          mgrBody.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = function () { if (confirm('삭제할까요?')) deleteScope(b.getAttribute('data-del')); }; });
        });
      }
      if (mgrMask) mgrMask.addEventListener('click', closeManage);
      if (mgrX) mgrX.addEventListener('click', closeManage);

      function onRender() { updateBtn(); if (!on) return; if (bookName() !== curName || (curChap + 1) !== curCh) { playCur(null); } else { curVIdx = -1; syncVerse(); } }
      function onAuth() { updateBtn(); refreshManage(); }
      function updateBtn() { audioBtn.style.display = (SYNC && bookNo(bookName())) ? '' : 'none'; }
      function mediaMeta() { if (!('mediaSession' in navigator)) return; try { navigator.mediaSession.metadata = new MediaMetadata({ title: bookName() + ' ' + (curChap + 1) + '장', artist: '개역개정 · 빠른성경' }); navigator.mediaSession.setActionHandler('play', function () { au.play(); }); navigator.mediaSession.setActionHandler('pause', function () { au.pause(); }); navigator.mediaSession.setActionHandler('previoustrack', gotoPrev); navigator.mediaSession.setActionHandler('nexttrack', gotoNext); } catch (e) {} }

      btnRate.textContent = rlabel(rate); btnAuto.classList.toggle('on', autoAdv);
      fetch('data/bible/audio_sync.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { SYNC = j || {}; updateBtn(); }).catch(function () { SYNC = {}; });
      return { onRender: onRender, updateBtn: updateBtn, onAuth: onAuth };
    })();

    // ===== 원어(스트롱) 기능 =====
    var HAS_CODES = false;
    var stronBtn = document.getElementById('stronBtn');
    var sheetMask = document.getElementById('sheetMask');
    var sheetEl = document.getElementById('lexSheet');
    var lexFile = document.getElementById('lexFile');
    var LEXDB = null;

    // 개인 저장소 (IndexedDB — 기기 내부, 서버 전송 없음)
    //  store 'lex'      : 원어사전 { 코드: 뜻 }
    //  store 'versions' : 임포트한 번역본 { 이름: 성경JSON }
    //  store 'comm'     : 임포트한 주석 (장 단위) key="이름|책|장" -> {name,book,chap,blocks}
    //  store 'wonjeon'  : 원전분해 (장 단위) key="책|장" -> {book,chap,verses:{절:[토큰]}}
    function openLexDB(cb) {
      try {
        var req = indexedDB.open('bibleLex', 5);
        req.onupgradeneeded = function (e) {
          var db = e.target.result;
          if (!db.objectStoreNames.contains('lex')) db.createObjectStore('lex');
          if (!db.objectStoreNames.contains('versions')) db.createObjectStore('versions');
          if (!db.objectStoreNames.contains('comm')) db.createObjectStore('comm');
          if (!db.objectStoreNames.contains('wonjeon')) db.createObjectStore('wonjeon');
          if (!db.objectStoreNames.contains('audio')) db.createObjectStore('audio'); // 오디오 blob: key "책번호/장"
        };
        req.onsuccess = function (e) { LEXDB = e.target.result; cb && cb(); };
        req.onerror = function () { LEXDB = null; cb && cb(); };
      } catch (e) { LEXDB = null; cb && cb(); }
    }

    // 임포트 번역본 저장/조회
    function putVersion(name, obj, cb) {
      if (!LEXDB) { cb && cb(); return; }
      try {
        var tx = LEXDB.transaction('versions', 'readwrite');
        tx.objectStore('versions').put(obj, name);
        tx.oncomplete = function () { cb && cb(); };
        tx.onerror = function () { cb && cb(); };
      } catch (e) { cb && cb(); }
    }
    function delVersion(name, cb) {
      if (!LEXDB) { cb && cb(); return; }
      try {
        var tx = LEXDB.transaction('versions', 'readwrite');
        tx.objectStore('versions').delete(name);
        tx.oncomplete = function () { cb && cb(); };
        tx.onerror = function () { cb && cb(); };
      } catch (e) { cb && cb(); }
    }
    function getVersion(name, cb) {
      if (!LEXDB) { cb(null); return; }
      try {
        var r = LEXDB.transaction('versions', 'readonly').objectStore('versions').get(name);
        r.onsuccess = function () { cb(r.result || null); };
        r.onerror = function () { cb(null); };
      } catch (e) { cb(null); }
    }
    function getVersionKeys(cb) {
      if (!LEXDB) { cb([]); return; }
      try {
        var r = LEXDB.transaction('versions', 'readonly').objectStore('versions').getAllKeys();
        r.onsuccess = function () { cb(r.result || []); };
        r.onerror = function () { cb([]); };
      } catch (e) { cb([]); }
    }

    // 주석 저장 (장 단위 레코드) / 조회
    function commKey(name, book, chap) { return name + '|' + book + '|' + chap; }
    function putCommObj(obj, cb) {
      // obj = {type:'commentary', name, books:{book:{chap:[{v,html}]}}}
      if (!LEXDB || !obj || !obj.name || !obj.books) { cb && cb(0); return; }
      try {
        var tx = LEXDB.transaction('comm', 'readwrite');
        var store = tx.objectStore('comm');
        var name = obj.name, cnt = 0;
        Object.keys(obj.books).forEach(function (bk) {
          var chaps = obj.books[bk];
          Object.keys(chaps).forEach(function (ch) {
            store.put({ name: name, book: +bk, chap: +ch, blocks: chaps[ch] }, commKey(name, bk, ch));
            cnt++;
          });
        });
        tx.oncomplete = function () { addCommName(name); cb && cb(cnt); };
        tx.onerror = function () { cb && cb(0); };
      } catch (e) { cb && cb(0); }
    }
    function getCommChapter(name, book, chap, cb) {
      if (!LEXDB) { cb(null); return; }
      try {
        var r = LEXDB.transaction('comm', 'readonly').objectStore('comm').get(commKey(name, book, chap));
        r.onsuccess = function () { cb(r.result || null); };
        r.onerror = function () { cb(null); };
      } catch (e) { cb(null); }
    }
    // 임포트된 주석 목록 (localStorage 로 가볍게 관리)
    var COMM_NAMES = [];
    try { COMM_NAMES = JSON.parse(localStorage.getItem('bibleCommNames') || '[]') || []; } catch (e) { COMM_NAMES = []; }
    function addCommName(name) {
      if (COMM_NAMES.indexOf(name) === -1) {
        COMM_NAMES.push(name);
        try { localStorage.setItem('bibleCommNames', JSON.stringify(COMM_NAMES)); } catch (e) {}
      }
    }
    function delCommByName(name, cb) {
      var i = COMM_NAMES.indexOf(name);
      if (i !== -1) { COMM_NAMES.splice(i, 1); try { localStorage.setItem('bibleCommNames', JSON.stringify(COMM_NAMES)); } catch (e) {} }
      if (!LEXDB) { cb && cb(); return; }
      try {
        var tx = LEXDB.transaction('comm', 'readwrite');
        var store = tx.objectStore('comm');
        var kr = store.getAllKeys();
        kr.onsuccess = function () {
          (kr.result || []).forEach(function (k) { if (String(k).indexOf(name + '|') === 0) store.delete(k); });
        };
        tx.oncomplete = function () { cb && cb(); };
        tx.onerror = function () { cb && cb(); };
      } catch (e) { cb && cb(); }
    }

    // 원전분해: 장 단위 저장/조회
    var WONJEON_AVAILABLE = false;
    try { WONJEON_AVAILABLE = localStorage.getItem('bibleHasWonjeon') === '1'; } catch (e) {}
    function putWonjeonObj(obj, cb) {
      // obj = {type:'wonjeon', name, books:{책:{장:{절:[토큰]}}}}
      if (!LEXDB || !obj || !obj.books) { cb && cb(0); return; }
      try {
        var tx = LEXDB.transaction('wonjeon', 'readwrite');
        var store = tx.objectStore('wonjeon');
        var cnt = 0;
        Object.keys(obj.books).forEach(function (bk) {
          var chaps = obj.books[bk];
          Object.keys(chaps).forEach(function (ch) {
            store.put({ book: +bk, chap: +ch, verses: chaps[ch] }, bk + '|' + ch);
            cnt++;
          });
        });
        tx.oncomplete = function () {
          WONJEON_AVAILABLE = true;
          try { localStorage.setItem('bibleHasWonjeon', '1'); } catch (e) {}
          cb && cb(cnt);
        };
        tx.onerror = function () { cb && cb(0); };
      } catch (e) { cb && cb(0); }
    }
    function getWonjeonChapter(book, chap, cb) {
      if (!LEXDB) { cb(null); return; }
      try {
        var r = LEXDB.transaction('wonjeon', 'readonly').objectStore('wonjeon').get(book + '|' + chap);
        r.onsuccess = function () { cb(r.result || null); };
        r.onerror = function () { cb(null); };
      } catch (e) { cb(null); }
    }
    // 원전분해 전체 순회 (스트롱 용례 색인 구축용) — 커서 1회 패스
    function wonjeonAll(onRec, done) {
      if (!LEXDB) { done && done(false); return; }
      try {
        var r = LEXDB.transaction('wonjeon', 'readonly').objectStore('wonjeon').openCursor();
        r.onsuccess = function () { var c = r.result; if (!c) { done && done(true); return; } try { onRec(c.value); } catch (e) {} c.continue(); };
        r.onerror = function () { done && done(false); };
      } catch (e) { done && done(false); }
    }
    function delWonjeon(cb) {
      WONJEON_AVAILABLE = false;
      try { localStorage.removeItem('bibleHasWonjeon'); } catch (e) {}
      if (!LEXDB) { cb && cb(); return; }
      try {
        var tx = LEXDB.transaction('wonjeon', 'readwrite');
        tx.objectStore('wonjeon').clear();
        tx.oncomplete = function () { cb && cb(); };
        tx.onerror = function () { cb && cb(); };
      } catch (e) { cb && cb(); }
    }

    function lexGet(code, cb) {
      if (!LEXDB) { cb(null); return; }
      try {
        var r = LEXDB.transaction('lex', 'readonly').objectStore('lex').get(code);
        r.onsuccess = function () { cb(r.result || null); };
        r.onerror = function () { cb(null); };
      } catch (e) { cb(null); }
    }
    function lexCount(cb) {
      if (!LEXDB) { cb(0); return; }
      try {
        var r = LEXDB.transaction('lex', 'readonly').objectStore('lex').count();
        r.onsuccess = function () { cb(r.result || 0); };
        r.onerror = function () { cb(0); };
      } catch (e) { cb(0); }
    }
    function lexImport(obj, cb) {
      if (!LEXDB) { cb(false); return; }
      try {
        var tx = LEXDB.transaction('lex', 'readwrite');
        var store = tx.objectStore('lex');
        Object.keys(obj).forEach(function (k) { store.put(obj[k], k); });
        tx.oncomplete = function () { cb(true); };
        tx.onerror = function () { cb(false); };
      } catch (e) { cb(false); }
    }

    var CUR_FN = {}; // 현재 장 각주: "절번호|마커" -> 각주 HTML

    // 각주 본문 렌더 (이탤릭, 상호참조 링크)
    function renderNote(body) {
      var S1='\u0001',S2='\u0002',S3='\u0003',S4='\u0004',S5='\u0005',S6='\u0006';
      var t = body;
      // 상호참조 앵커 + 뒤따르는 숫자 → 링크 자리표시
      t = t.replace(/<a name='B:\d+\s+(\d+):(\d+)'>\s*(\d+)/g, function (_, ch, v, disp) {
        return S1 + ch + S2 + v + S3 + disp + S4;
      });
      // 이탤릭 자리표시
      t = t.replace(/<i>([\s\S]*?)<\/i>/g, function (_, x) { return S5 + x + S6; });
      t = t.replace(/<[^>]*>/g, '');           // 나머지 태그 제거
      t = escapeHtml(t);                         // 텍스트 escape
      // 자리표시 복원
      t = t.replace(new RegExp(S5 + '([\\s\\S]*?)' + S6, 'g'), '<em>$1</em>');
      t = t.replace(new RegExp(S1 + '(\\d+)' + S2 + '(\\d+)' + S3 + '(\\d+)' + S4, 'g'),
        '<a class="xref" data-c="$1" data-v="$2">$3</a>');
      return t.replace(/\s+/g, ' ').trim();
    }

    // 주 본문 렌더 (이탤릭 + 각주 마커)
    function renderMain(main, vnum, vkey) {
      vkey = vkey || '';
      var out = '', re = /<i>([\s\S]*?)<\/i>|<sup>([\s\S]*?)<\/sup>|<[^>]*>|([^<]+)/g, m;
      while ((m = re.exec(main)) !== null) {
        if (m[1] !== undefined) out += '<em>' + escapeHtml(m[1]) + '</em>';
        else if (m[2] !== undefined) {
          var mk = m[2].replace(/<[^>]*>/g, '');
          out += '<sup class="fn" data-vk="' + escapeHtml(vkey) + '" data-v="' + vnum + '" data-fn="' + escapeHtml(mk) + '">' + escapeHtml(mk) + '</sup>';
        }
        else if (m[3] !== undefined) out += escapeHtml(m[3]);
        // else: 기타 태그 제거
      }
      return out;
    }

    // 본문 렌더: 원어 코드 / 각주·이탤릭 / 순수 텍스트
    function renderVerseText(txt, vnum, vkey) {
      vkey = vkey || '';
      if (!txt) return '';
      // 1) 원어(스트롱) 코드 번역본
      if (txt.indexOf('<W') !== -1) {
        var html = '', re = /([^<]*)<W([HG]\d+[a-z]?)>/g, m, last = 0;
        while ((m = re.exec(txt)) !== null) {
          var seg = m[1], code = m[2];
          var tappable = (code !== 'G0' && code !== 'H0');
          html += '<span class="w' + (tappable ? ' has' : '') + '" data-code="' + code + '">' + escapeHtml(seg) + '</span>';
          last = re.lastIndex;
        }
        if (last < txt.length) html += escapeHtml(txt.slice(last));
        return html;
      }
      // 2) 순수 텍스트(태그 없음) — 개역개정 등
      if (txt.indexOf('<') === -1 && txt.indexOf('▷') === -1) return escapeHtml(txt);
      // 3) 각주/이탤릭 번역본 (ESV·새번역 등)
      var main = txt, notesRaw = '';
      var bi = txt.indexOf('▷');
      if (bi !== -1) { main = txt.slice(0, bi); notesRaw = txt.slice(bi + 1); }
      if (notesRaw) {
        var parts = notesRaw.split(/<sup>([\s\S]*?)<\/sup>/);
        for (var i = 1; i < parts.length; i += 2) {
          var marker = parts[i].replace(/<[^>]*>/g, '').trim();
          if (marker) CUR_FN[vkey + '|' + vnum + '|' + marker] = renderNote(parts[i + 1] || '');
        }
      }
      return renderMain(main.replace(/<br\s*\/?>\s*$/, ''), vnum, vkey);
    }

    // 토스트 (비침습 알림)
    var toastEl = document.getElementById('toast');
    var toastTimer = null;
    function toast(msg) {
      toastEl.textContent = msg;
      toastEl.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2200);
    }

    var PENDING_STRON = false;
    var PRE_STRON = null; // 원어로 전환하기 직전 번역본 (원어 끄면 복귀)

    // 원어 모드 켜기 (사전 없으면 임포트 유도)
    function enableStron() {
      lexCount(function (n) {
        if (n === 0) {
          if (confirm('원어사전이 필요합니다.\n사전 파일(lexicon_ko.json)을 불러올까요?')) lexFile.click();
          return;
        }
        document.body.classList.add('stron');
        stronBtn.classList.add('on');
        try { localStorage.setItem('bibleStron', '1'); } catch (e) {}
      });
    }

    // 현재 버전이 스트롱 코드를 가졌는지 감지 → 원어 버튼 활성/비활성
    function detectCodes() {
      HAS_CODES = false;
      try { HAS_CODES = (BIBLE.books[0].chapters[0][0] || '').indexOf('<W') !== -1; } catch (e) {}
      stronBtn.classList.toggle('disabled', !HAS_CODES);
      if (!HAS_CODES) {
        document.body.classList.remove('stron');
        stronBtn.classList.remove('on');
        return;
      }
      if (PENDING_STRON) {
        PENDING_STRON = false;
        enableStron();
      } else if (localStorage.getItem('bibleStron') === '1') {
        lexCount(function (n) {
          if (n > 0) { document.body.classList.add('stron'); stronBtn.classList.add('on'); }
        });
      }
    }

    // 원어 버튼: 개역개정S면 토글 / 다른 번역본이면 개역개정S로 자동 전환 후 켜기
    stronBtn.addEventListener('click', function () {
      if (!HAS_CODES) {
        if (VERSIONS.indexOf('개역개정S') === -1) { toast('개역개정S 번역본이 없습니다'); return; }
        PRE_STRON = curVersion; // 돌아올 번역본 기억
        PENDING_STRON = true;
        toast('개역개정S(원어)로 전환했습니다');
        loadVersion('개역개정S', curBook, curChap);
        return;
      }
      if (document.body.classList.contains('stron')) {
        document.body.classList.remove('stron');
        stronBtn.classList.remove('on');
        try { localStorage.setItem('bibleStron', '0'); } catch (e) {}
        if (PRE_STRON && PRE_STRON !== curVersion) { var p = PRE_STRON; PRE_STRON = null; loadVersion(p, curBook, curChap); } // 이전 번역본 복귀
      } else {
        enableStron();
      }
    });

    // 임포트 코어 — payloads: [{name, text}] (번역본/원어사전 자동 판별)
    function _importPayloads(payloads, done) {
      var res = { added: [], lex: 0, errors: 0, skipped: 0 };
      var i = 0;
      (function next() {
        if (i >= payloads.length) { done(res); return; }
        var p = payloads[i++];
        var obj;
        try { obj = JSON.parse(p.text); } catch (e) { res.errors++; return next(); }
        if (obj && obj.type === 'wonjeon' && obj.books) {
          putWonjeonObj(obj, function () { if (res.added.indexOf('원전분해') === -1) res.added.push('원전분해'); next(); });
        } else if (obj && obj.type === 'commentary' && obj.name && obj.books) {
          putCommObj(obj, function (c) { if (res.added.indexOf(obj.name) === -1) res.added.push(obj.name); next(); });
        } else if (obj && obj.books) {
          var fbase = String(p.name || '').replace(/\.json$/i, '');
          var name = obj.version || fbase || '번역본';
          obj.version = name;
          if (obj.desc) setDesc(name, obj.desc);
          putVersion(name, obj, function () { if (res.added.indexOf(name) === -1) res.added.push(name); next(); });
        } else if (obj && typeof obj === 'object') {
          var keys = Object.keys(obj);
          if (keys.length && /^[HG]\d/.test(keys[0])) {
            lexImport(obj, function () { res.lex += keys.length; next(); }); // 원어사전
          } else { res.errors++; next(); }
        } else { res.errors++; next(); }
      })();
    }

    // 파일(File[]) → 텍스트로 읽어 임포트
    function importFiles(fileList, done) {
      var arr = Array.prototype.slice.call(fileList);
      if (!arr.length) { done({ added: [], lex: 0, errors: 0 }); return; }
      var payloads = [], pending = arr.length;
      arr.forEach(function (f) {
        var reader = new FileReader();
        reader.onload = function () { payloads.push({ name: f.name, text: reader.result }); if (--pending === 0) _importPayloads(payloads, done); };
        reader.onerror = function () { if (--pending === 0) _importPayloads(payloads, done); };
        reader.readAsText(f);
      });
    }

    // 텍스트 payload 직접 임포트 (공유 받기용)
    function importTexts(payloads, done) { _importPayloads(payloads, done); }

    // 파일 선택 → 임포트 (번역본/사전 공용, 다중 선택)
    lexFile.addEventListener('change', function () {
      var input = this;
      var files = input.files; if (!files || !files.length) return;
      statusEl.style.display = 'block';
      statusEl.textContent = '불러오는 중…';
      importFiles(files, function (res) {
        input.value = '';
        statusEl.style.display = 'none';
        var msg = [];
        if (res.added.length) msg.push('번역본 ' + res.added.length + '개');
        if (res.lex) msg.push('원어사전');
        if (res.skipped) msg.push('중복제외 ' + res.skipped);
        if (res.errors) msg.push('실패 ' + res.errors);
        toast(msg.length ? ('불러오기 완료: ' + msg.join(', ')) : '불러온 파일이 없습니다');
        refreshVersions();
        if (res.lex && HAS_CODES) {
          document.body.classList.add('stron'); stronBtn.classList.add('on');
          try { localStorage.setItem('bibleStron', '1'); } catch (e) {}
        }
      });
    });

    // 번역본 선택창의 '불러오기' 버튼
    (function () {
      var vi = document.getElementById('verImport');
      if (vi) vi.addEventListener('click', function () { lexFile.click(); });
    })();

    // 본문 탭: 각주(①) / 상호참조 / 원어 단어
    contentEl.addEventListener('click', function (e) {
      var t = e.target;
      var fn = t.closest ? t.closest('.fn') : null;
      if (fn) { openFn(fn.getAttribute('data-vk') || '', fn.getAttribute('data-v'), fn.getAttribute('data-fn')); return; }
      var xr = t.closest ? t.closest('.xref') : null;
      if (xr) { jumpXref(xr); return; }
      if (document.body.classList.contains('stron') || PAR_ON) {   // 병행에서도 원어 탭
        var el = t.closest ? t.closest('.w.has') : null;
        if (el) openSheet(el.getAttribute('data-code'), el.textContent.trim());
      }
    });

    // 각주 보기 (하단 시트 재사용)
    function openFn(vk, vnum, marker) {
      var html = CUR_FN[(vk || '') + '|' + vnum + '|' + marker] || '(각주 내용 없음)';
      document.getElementById('shCode').textContent = '각주 ' + marker;
      var ab = (BIBLE && BIBLE.books[curBook]) ? (BIBLE.books[curBook].abbr || '') : '';
      document.getElementById('shWord').textContent = ab + ' ' + (curChap + 1) + ':' + vnum;
      document.getElementById('shBody').innerHTML = html;
      sheetMask.classList.add('show'); sheetEl.classList.add('show');
    }
    // 상호참조 이동 (현재 책 기준)
    function jumpXref(el) {
      var c = parseInt(el.getAttribute('data-c'), 10), v = parseInt(el.getAttribute('data-v'), 10);
      closeSheet();
      if (c >= 1 && BIBLE && c <= BIBLE.books[curBook].chapters.length) showChapter(curBook, c - 1, v);
    }
    // 시트 안 상호참조 클릭
    document.getElementById('shBody').addEventListener('click', function (e) {
      var xr = e.target.closest ? e.target.closest('.xref') : null;
      if (xr) jumpXref(xr);
    });

    function openSheet(code, word) {
      lexGet(code, function (txt) {
        document.getElementById('shCode').textContent = code;
        document.getElementById('shWord').textContent = word;
        document.getElementById('shBody').innerHTML = txt
          ? txt.replace('^', '<br>')
          : '<span class="noentry">이 단어의 원어 뜻 정보가 없습니다.</span>';
        sheetMask.classList.add('show');
        sheetEl.classList.add('show');
      });
    }
    function closeSheet() { sheetMask.classList.remove('show'); sheetEl.classList.remove('show'); }
    document.getElementById('shX').addEventListener('click', closeSheet);
    sheetMask.addEventListener('click', closeSheet);

    // ===== 주석 보기 (버튼 → 바텀시트, 상단 탭으로 주석 종류 전환) =====
    (function () {
      var commBtn = document.getElementById('commBtn');
      var commSheet = document.getElementById('commSheet');
      var commTabs = document.getElementById('commTabs');
      var commBody = document.getElementById('commBody');
      var commTitle = document.getElementById('commTitle');
      var COMM_ON = false, COMM_SRC = '';
      try { COMM_SRC = localStorage.getItem('bibleCommSrc') || ''; } catch (e) {}

      function openS() { sheetMask.classList.add('show'); commSheet.classList.add('show'); commBtn.classList.add('on'); COMM_ON = true; if (window.saveLast) saveLast(); }
      function closeS() { commSheet.classList.remove('show'); sheetMask.classList.remove('show'); commBtn.classList.remove('on'); COMM_ON = false; if (window.saveLast) saveLast(); }
      window._closeCommSheet = closeS;
      window._commOn = function () { return COMM_ON; };
      window._openCommSheet = function () { if (!COMM_NAMES.length) return; renderTabs(); renderComm(); openS(); };
      window._refreshComm = function () { if (COMM_ON) renderComm(); };

      function renderTabs() {
        if (COMM_NAMES.indexOf(COMM_SRC) === -1) COMM_SRC = COMM_NAMES[0] || '';
        var h = '';
        COMM_NAMES.forEach(function (n) {
          h += '<span class="comm-tab' + (n === COMM_SRC ? ' on' : '') + '" data-n="' + n + '">' + n + '</span>';
        });
        commTabs.innerHTML = h;
        commTabs.querySelectorAll('.comm-tab').forEach(function (t) {
          t.onclick = function () {
            COMM_SRC = t.getAttribute('data-n');
            try { localStorage.setItem('bibleCommSrc', COMM_SRC); } catch (e) {}
            renderTabs(); renderComm();
          };
        });
      }
      function renderComm() {
        var book = curBook + 1, chap = curChap + 1;
        var bn = ''; try { bn = BIBLE.books[curBook].name; } catch (e) {}
        commTitle.textContent = bn + ' ' + chap + '장 · ' + COMM_SRC;
        commBody.innerHTML = '<div class="noentry">불러오는 중…</div>';
        getCommChapter(COMM_SRC, book, chap, function (rec) {
          var blocks = rec && rec.blocks;
          if (!blocks || !blocks.length) {
            commBody.innerHTML = '<div class="noentry">이 장에 ' + COMM_SRC + ' 주석이 없습니다.</div>';
            return;
          }
          var perVerse = blocks.length > 20; // 절 단위 주석이면 단일 절 표기
          var h = '';
          for (var i = 0; i < blocks.length; i++) {
            var b = blocks[i], nx = blocks[i + 1];
            var range = perVerse ? (b.v + '절') : (nx ? (b.v + '~' + (nx.v - 1) + '절') : (b.v + '절~'));
            h += '<div class="comm-blk"><div class="cv">' + range + '</div>' + (b.html || '') + '</div>';
          }
          commBody.innerHTML = h; commBody.scrollTop = 0;
        });
      }

      commBtn.addEventListener('click', function () {
        if (COMM_ON) { closeS(); return; }
        if (!COMM_NAMES.length) { toast('주석을 먼저 불러오세요 (＋ 불러오기)'); return; }
        renderTabs(); renderComm(); openS();
      });
      document.getElementById('commX').addEventListener('click', closeS);
      sheetMask.addEventListener('click', function () { if (COMM_ON) closeS(); });
    })();

    // ===== 옵션 (번역본·주석 관리) =====
    (function () {
      var optOverlay = document.getElementById('optOverlay');
      var optBody = document.getElementById('optBody');

      function isImported(v) { return IMPORTED_VERSIONS.indexOf(v) !== -1; }

      function afterVersionChange(done) {
        refreshVersions(function () {
          if (!curVersion || VERSIONS.indexOf(curVersion) === -1) {
            if (VERSIONS.length) { curVersion = VERSIONS[0]; loadVersion(curVersion, 0, 0); }
            else { showBlank(); }
          }
          done && done();
        });
      }
      function deleteVersionByName(name, done) {
        delVersion(name, function () { afterVersionChange(done); });
      }

      function render() {
        var h = '<div class="opt-sec"><div class="opt-sec-t">번역본 관리</div>';
        if (!VERSIONS.length) h += '<div class="opt-empty">표시할 번역본이 없습니다.</div>';
        VERSIONS.forEach(function (v) {
          h += '<div class="opt-item"><span class="oi-name">' + v + '</span>' +
            '<button class="opt-del" data-delv="' + v + '">삭제</button></div>';
        });
        h += '</div>';

        h += '<div class="opt-sec"><div class="opt-sec-t">주석 관리</div>';
        if (!COMM_NAMES.length) h += '<div class="opt-empty">불러온 주석이 없습니다.</div>';
        COMM_NAMES.forEach(function (n) {
          h += '<div class="opt-item"><span class="oi-name">' + n + '</span>' +
            '<button class="opt-del" data-delc="' + n + '">삭제</button></div>';
        });
        h += '</div>';
        if (WONJEON_AVAILABLE) {
          h += '<div class="opt-sec"><div class="opt-sec-t">원전분해 관리</div>' +
            '<div class="opt-item"><span class="oi-name">원전분해</span>' +
            '<button class="opt-del" data-delw="1">삭제</button></div></div>';
        }
        optBody.innerHTML = h;
        optBody.querySelectorAll('[data-delv]').forEach(function (b) {
          b.onclick = function () {
            var v = b.getAttribute('data-delv');
            if (!confirm('"' + v + '" 번역본을 삭제할까요?')) return;
            deleteVersionByName(v, render);
          };
        });

        var bw = optBody.querySelector('[data-delw]');
        if (bw) bw.onclick = function () {
          if (!confirm('원전분해를 삭제할까요?')) return;
          delWonjeon(function () {
            if (WONJEON_ON) {
              WONJEON_ON = false; wjbBtn.classList.remove('on'); WONJEON_CH = null;
              if (PAR_ON) renderParallel(); else showChapter(curBook, curChap, curVerse);
            }
            render();
          });
        };
        optBody.querySelectorAll('[data-delc]').forEach(function (b) {
          b.onclick = function () {
            var n = b.getAttribute('data-delc');
            if (!confirm('"' + n + '" 주석을 삭제할까요?')) return;
            delCommByName(n, render);
          };
        });
      }

      document.getElementById('optBtn').addEventListener('click', function () { render(); optOverlay.style.display = 'flex'; });
      document.getElementById('optBack').addEventListener('click', function () { optOverlay.style.display = 'none'; });
      optOverlay.addEventListener('click', function (e) { if (e.target === optOverlay) optOverlay.style.display = 'none'; });
    })();

    // ===== 원전분해 보기 (토글: 단일=각 절 아래 / 병행=마지막 줄) =====
    var WONJEON_ON = false;
    var WONJEON_CH = null; // { book, chap, verses:{절:[토큰]} }
    var wjbBtn = document.getElementById('wjbBtn');
    var wjbSheet = document.getElementById('wjbSheet');

    function ensureWonjeon(bookIdx, chapIdx, cb) {
      var b = bookIdx + 1, c = chapIdx + 1;
      if (WONJEON_CH && WONJEON_CH.book === b && WONJEON_CH.chap === c) { cb && cb(); return; }
      getWonjeonChapter(b, c, function (rec) {
        WONJEON_CH = { book: b, chap: c, verses: (rec && rec.verses) || {} };
        cb && cb();
      });
    }
    function wonjeonHTML(v) {
      var toks = (WONJEON_CH && WONJEON_CH.verses[String(v)]) || [];
      if (!toks.length) return '';
      var rtl = /[֐-׿]/.test(toks[0].w) ? ' rtl' : '';
      var h = '<div class="wjb-line' + rtl + '">';
      for (var i = 0; i < toks.length; i++) {
        var t = toks[i];
        h += '<span class="wjb-w" data-wv="' + v + '" data-wi="' + i + '">' +
          '<span class="wh">' + escapeHtml(t.w) + '</span>' +
          '<span class="wg">' + escapeHtml(t.m && t.m !== '_' ? t.m : '·') + '</span>' +
          '<span class="ws">' + escapeHtml(t.c) + '</span></span>';
      }
      return h + '</div>';
    }
    function openWjbToken(v, i) {
      var arr = (WONJEON_CH && WONJEON_CH.verses[String(v)]) || [];
      var t = arr[i]; if (!t) return;
      document.getElementById('wjbHeb').textContent = t.w;
      document.getElementById('wjbMean').textContent = (t.m && t.m !== '_') ? t.m : '';
      document.getElementById('wjbBody').innerHTML =
        '<div class="wr"><span class="wk">기본형</span><span class="wv">' + escapeHtml(t.l) + ' <span style="color:var(--muted)">' + escapeHtml(t.p) + '</span></span></div>' +
        '<div class="wr"><span class="wk">스트롱</span><span class="wv code wjb-code">' + escapeHtml(t.c) + '</span></div>' +
        '<div class="wr"><span class="wk">문법</span><span class="wv">' + escapeHtml(t.g || '-') + '</span></div>';
      var cc = document.querySelector('#wjbBody .wjb-code');
      if (cc) cc.onclick = function () { closeWjb(); openSheet(t.c, t.w); }; // 스트롱 → 원어 사전
      sheetMask.classList.add('show'); wjbSheet.classList.add('show');
    }
    function closeWjb() { wjbSheet.classList.remove('show'); sheetMask.classList.remove('show'); }
    document.getElementById('wjbX').addEventListener('click', closeWjb);
    sheetMask.addEventListener('click', function () { if (wjbSheet.classList.contains('show')) closeWjb(); });
    contentEl.addEventListener('click', function (e) {
      var w = e.target.closest ? e.target.closest('.wjb-w') : null;
      if (w) openWjbToken(+w.getAttribute('data-wv'), +w.getAttribute('data-wi'));
    });
    wjbBtn.addEventListener('click', function () {
      if (!WONJEON_AVAILABLE) { toast('원전분해를 먼저 불러오세요 (＋ 불러오기)'); return; }
      WONJEON_ON = !WONJEON_ON;
      wjbBtn.classList.toggle('on', WONJEON_ON);
      WONJEON_CH = null; // 현재 장 다시 로드
      if (PAR_ON) renderParallel();
      else showChapter(curBook, curChap, curVerse);
      saveLast();
    });

    // ===== 마지막 위치·보기 상태 기억 =====
    var VIEW_RESTORED = false;
    var PENDING_VIEW = null;
    function readLast() { try { return JSON.parse(localStorage.getItem('bibleLast') || 'null'); } catch (e) { return null; } }
    function saveLast() {
      if (!curVersion) return;
      try {
        localStorage.setItem('bibleLast', JSON.stringify({
          v: curVersion, b: curBook, c: curChap, vs: curVerse,
          par: PAR_ON ? 1 : 0, wj: WONJEON_ON ? 1 : 0,
          comm: (window._commOn && window._commOn()) ? 1 : 0
        }));
      } catch (e) {}
    }
    function applyPendingView() {
      var p = PENDING_VIEW; PENDING_VIEW = null;
      if (!p) return;
      if (p.wj && WONJEON_AVAILABLE) { WONJEON_ON = true; wjbBtn.classList.add('on'); WONJEON_CH = null; }
      if (p.par) {
        PAR_ON = true; parBtn.classList.add('on'); parBar.style.display = 'flex'; document.body.classList.add('par');
        if (BIBLE) PAR_CACHE[curVersion] = BIBLE;
        renderParBar();
        renderParallel();
      } else if (WONJEON_ON) {
        showChapter(curBook, curChap, curVerse); // 원전분해 반영해 단일 재렌더
      }
      if (p.comm && window._openCommSheet) window._openCommSheet();
    }

    // ===== 병행 보기 (현재 번역본 기준 + 추가 최대 2개) =====
    var parBtn = document.getElementById('parBtn');
    var parBar = document.getElementById('parBar');
    var PAR_ON = false, PAR_EXTRA = [], PAR_CACHE = {}, PAR_PICK_IDX = -1;
    try { PAR_EXTRA = JSON.parse(localStorage.getItem('bibleParExtra') || '[]') || []; } catch (e) {}
    if (PAR_EXTRA.length > 2) PAR_EXTRA = PAR_EXTRA.slice(0, 2);

    function savePar() { try { localStorage.setItem('bibleParExtra', JSON.stringify(PAR_EXTRA)); } catch (e) {} }
    function isEngVer(nm) { return /^(ESV|NIV|KJV|NASB|LXX|NKJV|NLT|NRSV|RSV|NET|AMP|CSB|GNT|MSG|YLT|MLV|Darby|NHEB)/.test(nm); }

    // 표시 목록: 현재(기준) + 추가(기준·중복 제외), 최대 3
    function parList() {
      var out = [curVersion];
      PAR_EXTRA.forEach(function (n) { if (out.indexOf(n) === -1) out.push(n); });
      return out.slice(0, 3);
    }

    function renderParBar() {
      parBar.innerHTML = '';
      var base = document.createElement('span'); base.className = 'parbase';
      base.textContent = curVersion + ' · 기준';
      parBar.appendChild(base);
      PAR_EXTRA.forEach(function (nm, idx) {
        var chip = document.createElement('span'); chip.className = 'parchip';
        var t = document.createElement('span'); t.className = 'pname'; t.textContent = nm;
        t.addEventListener('click', function () { openParPick(idx); });
        chip.appendChild(t);
        var x = document.createElement('span'); x.className = 'parx'; x.textContent = '✕';
        x.addEventListener('click', function () { PAR_EXTRA.splice(idx, 1); savePar(); renderParBar(); renderParallel(); });
        chip.appendChild(x);
        parBar.appendChild(chip);
      });
      if (PAR_EXTRA.length < 2) {
        var add = document.createElement('span'); add.className = 'paradd'; add.textContent = '＋';
        add.title = '번역본 추가';
        add.addEventListener('click', function () { openParPick(PAR_EXTRA.length); });
        parBar.appendChild(add);
      }
      adjustHeadSpace();
    }

    function openParPick(idx) { PAR_PICK_IDX = idx; buildVersionOptions(); verOverlay.style.display = 'flex'; }
    function pickParVersion(v) {
      var idx = PAR_PICK_IDX; PAR_PICK_IDX = -1;
      verOverlay.style.display = 'none';
      if (v !== curVersion && PAR_EXTRA.indexOf(v) === -1) {   // 기준·중복 제외
        if (idx >= PAR_EXTRA.length) PAR_EXTRA.push(v); else PAR_EXTRA[idx] = v;
      }
      if (PAR_EXTRA.length > 2) PAR_EXTRA = PAR_EXTRA.slice(0, 2);
      savePar(); renderParBar(); renderParallel();
    }

    // 번역본 데이터 로드 (캐시) — 모두 개인 임포트(IndexedDB)
    function getVersionData(name, cb) {
      if (PAR_CACHE[name]) { cb(PAR_CACHE[name]); return; }
      getVersion(name, function (d) { if (d) PAR_CACHE[name] = d; cb(d); });
    }

    // 병행용 순수 텍스트 (원어 코드·각주 제거)
    function parText(txt) {
      if (!txt) return '';
      txt = txt.replace(/<W[HG]\d+[a-z]?>/g, '');
      txt = txt.split('▷')[0].replace(/<[^>]*>/g, '');
      return escapeHtml(txt.replace(/\s+/g, ' ').trim());
    }

    function renderParallel() {
      if (!PAR_ON) return;
      if (WONJEON_ON && (!WONJEON_CH || WONJEON_CH.book !== curBook + 1 || WONJEON_CH.chap !== curChap + 1)) {
        ensureWonjeon(curBook, curChap, renderParallel); return; // 원전분해 데이터 준비 후 재렌더
      }
      var list = parList(), datas = {}, pending = list.length;
      list.forEach(function (nm) { getVersionData(nm, function (d) { datas[nm] = d; if (--pending === 0) paintParallel(list, datas); }); });
    }
    function paintParallel(list, datas) {
      var base = datas[list[0]] || null, i;
      if (!base) { for (i = 0; i < list.length; i++) { if (datas[list[i]]) { base = datas[list[i]]; break; } } }
      if (!base) { contentEl.innerHTML = '<div class="status">번역본을 불러오지 못했습니다.</div>'; return; }
      CUR_FN = {}; // 각주 초기화 (번역본별 키)
      var book = base.books[curBook], verses = book.chapters[curChap];
      var html = '<div class="chap-title">' + book.name + ' ' + (curChap + 1) + '장</div>';
      for (var v = 0; v < verses.length; v++) {
        html += '<div class="pv" id="v' + (v + 1) + '"><div class="pvnum">' + (v + 1) + '</div><div class="pvbody">';
        for (i = 0; i < list.length; i++) {
          var nm = list[i], txt = '';
          try { txt = datas[nm].books[curBook].chapters[curChap][v] || ''; } catch (e) {}
          var heb = /[֐-׿]/.test(txt);
          html += '<div class="pvrow"><span class="plabel' + (isEngVer(nm) ? ' eng' : '') + '">' +
            escapeHtml(nm) + '</span><span class="ptext"' + (heb ? ' dir="rtl"' : '') + '>' +
            renderVerseText(txt, v + 1, nm) + '</span></div>';
        }
        if (WONJEON_ON) { // 마지막 줄에 원전분해
          var wh = wonjeonHTML(v + 1);
          if (wh) html += '<div class="pvrow"><span class="plabel orig">원전분해</span>' + wh + '</div>';
        }
        html += '</div></div>';
      }
      contentEl.innerHTML = html;
      window.scrollTo(0, 0);
      adjustHeadSpace();
    }

    // 병행 토글
    parBtn.addEventListener('click', function () {
      if (PAR_ON) {
        PAR_ON = false; parBtn.classList.remove('on');
        parBar.style.display = 'none'; document.body.classList.remove('par');
        adjustHeadSpace();
        loadVersion(curVersion, curBook, curChap, curVerse); // 단일 보기 복귀
      } else {
        PAR_ON = true; parBtn.classList.add('on');
        parBar.style.display = 'flex'; document.body.classList.add('par');
        if (BIBLE) PAR_CACHE[curVersion] = BIBLE;   // 기준 데이터 재사용
        renderParBar();
        renderParallel();                            // 기준만이라도 병행 형식으로
        if (PAR_EXTRA.length === 0) openParPick(0);   // 추가 없으면 선택창 바로
      }
      saveLast();
    });

    // 공유(Share Target)로 받은 파일 처리 — 서비스워커가 캐시에 담아두면 여기서 임포트
    function processSharedIfAny() {
      if (location.search.indexOf('shared=1') === -1 || !('caches' in window)) return;
      caches.open('shared-incoming').then(function (cache) {
        cache.match('shared-payload.json').then(function (resp) {
          if (!resp) return;
          resp.json().then(function (payloads) {
            if (!payloads || !payloads.length) return;
            importTexts(payloads, function (res) {
              cache.delete('shared-payload.json');
              var msg = [];
              if (res.added.length) msg.push('번역본 ' + res.added.length + '개');
              if (res.lex) msg.push('원어사전');
              if (res.skipped) msg.push('중복제외 ' + res.skipped);
              toast(msg.length ? ('공유 불러오기 완료: ' + msg.join(', ')) : '불러온 파일이 없습니다');
              refreshVersions();
            });
          });
        });
      });
    }
    // ===== 설교준비 모드 연동 (엔진 노출 + PC 게이팅) =====
    window.BIBLEVIEW = {
      get bible() { return BIBLE; },
      get curBook() { return curBook; },
      get curChap() { return curChap; },
      get curVerse() { return curVerse; },
      get curVersion() { return curVersion; },
      versions: function () { return VERSIONS.slice(); },
      getVersion: getVersion,
      getVersionData: getVersionData,
      renderVerseText: renderVerseText,
      parText: parText,
      lexGet: lexGet,
      lexCount: lexCount,
      getComm: getCommChapter,
      commNames: function () { return COMM_NAMES.slice(); },
      getWonjeon: getWonjeonChapter,
      wonjeonAll: wonjeonAll,
      ensureWonjeon: ensureWonjeon,
      gotoRef: function (b, c, v) { showChapter(b, c, v); }
    };
    var _mqPC = null;
    try { _mqPC = window.matchMedia('(min-width:1024px) and (pointer:fine)'); } catch (e) {}
    function _updSermonBtn() {
      var btn = document.getElementById('sermonBtn'); if (!btn) return;
      var pc = _mqPC ? _mqPC.matches : (window.innerWidth >= 1024);
      var lv = (window.CHURCH && window.CHURCH.level) || 0;
      btn.style.display = (pc && lv >= 2) ? '' : 'none';
    }
    window._updSermonBtn = _updSermonBtn;
    if (_mqPC) { try { _mqPC.addEventListener('change', _updSermonBtn); } catch (e) { try { _mqPC.addListener(_updSermonBtn); } catch (_) {} } }
    window.addEventListener('resize', _updSermonBtn);
    (function () { var b = document.getElementById('sermonBtn'); if (b) b.addEventListener('click', function () { if (window.SERMON && window.SERMON.open) window.SERMON.open(); else alert('설교준비 모듈을 불러오지 못했습니다.'); }); })();
    _updSermonBtn();

    processSharedIfAny();
  