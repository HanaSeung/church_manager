/* 설교준비 모드 (PC 전용 뷰) — bible.html 엔진(window.BIBLEVIEW) 재사용, 레이아웃만 담당.
   진입: window.SERMON.open() / 종료: window.SERMON.close()
   조건 게이팅(PC & 등급≥2)·진입 버튼은 bible.html이 담당. */
(function () {
  "use strict";
  if (window.SERMON) return;
  var LS = "sermonPrefs.v1";
  var st = { cols: null, sel: null, tab: "comm", stron: false, wonjeon: false, stronAct: null,
             wsFrac: 0.58, infoH: 230, cpVer: null, cpRef: "", cpNums: true, notes: {},
             mode: "par", cmpCols: null };
  try { var raw = localStorage.getItem(LS); if (raw) { var s = JSON.parse(raw); for (var k in s) st[k] = s[k]; } } catch (e) {}
  if (!st.notes) st.notes = {};
  function save() { try { localStorage.setItem(LS, JSON.stringify(st)); } catch (e) {} }

  function BV() { return window.BIBLEVIEW; }
  var root = null, book = 0, chap = 0, baseVer = "", dataCache = {}, wjData = null;

  function $(s) { return root ? root.querySelector(s) : null; }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

  /* ---------- 스타일 ---------- */
  var CSS = ""
    + "#sermonRoot{position:fixed;inset:0;z-index:4000;background:var(--bg,#f4f6f2);color:var(--text,#1f2421);display:flex;flex-direction:column;font-family:inherit}"
    + "#sermonRoot .sp-bar{display:flex;align-items:center;gap:10px;padding:11px 16px;background:linear-gradient(180deg,#44855f,#387050);color:#fff}"
    + "#sermonRoot .sp-bar .sp-ico{width:32px;height:32px;border-radius:50%;background:rgba(255,255,255,.16);border:0;color:#fff;font-size:18px;display:grid;place-items:center;cursor:pointer}"
    + "#sermonRoot .sp-bar .sp-ttl{font-weight:700;font-size:16px}#sermonRoot .sp-bar .sp-sub{font-size:12px;opacity:.85;margin-left:2px}"
    + "#sermonRoot .sp-bar .sp-sp{flex:1}"
    + "#sermonRoot .sp-bar .sp-exit{border:1px solid rgba(255,255,255,.5);background:rgba(255,255,255,.12);color:#fff;border-radius:8px;padding:6px 12px;font-size:12.5px;font-weight:600;cursor:pointer}"
    + "#sermonRoot .sp-ws{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1.5fr) 7px minmax(0,1fr)}"
    + "#sermonRoot .sp-div{background:#e0e5df;cursor:col-resize;position:relative}#sermonRoot .sp-div::after{content:'';position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:2px;height:34px;border-radius:2px;background:#9aa89e}#sermonRoot .sp-div:hover{background:#e5f0e8}"
    + "#sermonRoot .sp-pane{display:flex;flex-direction:column;min-height:0;min-width:0;background:#fff}"
    + "#sermonRoot .sp-hd{display:flex;align-items:center;gap:9px;padding:9px 14px;border-bottom:1px solid #eef1ec;flex-wrap:wrap}"
    + "#sermonRoot .sp-nav{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap}"
    + "#sermonRoot .sp-nsel{font-family:inherit;font-size:13px;font-weight:600;border:1px solid #e3e8e2;background:#fff;color:#232a24;border-radius:8px;padding:6px 8px;cursor:pointer}#sermonRoot .sp-nsel:focus{outline:none;border-color:#3f7d5c}#sermonRoot .sp-nbook{min-width:100px}"
    + "#sermonRoot .sp-narr{display:inline-flex;gap:4px;margin-left:2px}#sermonRoot .sp-nb{border:1px solid #e3e8e2;background:#fff;color:#2f6147;font-weight:700;border-radius:8px;padding:6px 9px;font-size:13px;line-height:1;cursor:pointer}#sermonRoot .sp-nb:hover{border-color:#3f7d5c;background:#e8f2ea}"
    + "#sermonRoot #spL.cmp .sp-scroll{overflow:hidden}"
    + "#sermonRoot .sp-cmp{display:flex;height:100%;overflow-x:auto;align-items:stretch}"
    + "#sermonRoot .sp-ccol{flex:1 0 360px;border-right:1px solid #e3e8e2;display:flex;flex-direction:column;min-width:0}"
    + "#sermonRoot .sp-chd{padding:8px 10px;border-bottom:1px solid #eef1ec;background:#f6f8f5;display:flex;align-items:center;gap:4px;flex-wrap:nowrap}"
    + "#sermonRoot .sp-chd select{font-family:inherit;font-size:12px;font-weight:600;border:1px solid #e3e8e2;background:#fff;color:#232a24;border-radius:7px;padding:4px 6px;cursor:pointer;min-width:0}#sermonRoot .sp-chd .sp-cvsel{color:#2f6147}#sermonRoot .sp-chd .sp-cbk{min-width:64px}#sermonRoot .sp-chd .sp-nb{flex:0 0 auto;padding:5px 7px}"
    + "#sermonRoot .sp-cx{border:0;background:transparent;color:#93a096;font-size:15px;cursor:pointer;margin-left:auto;padding:0 4px;flex:0 0 auto}#sermonRoot .sp-cx:hover{color:#c76}"
    + "#sermonRoot .sp-cgrip{height:15px;display:flex;align-items:center;justify-content:center;color:#b7c1b8;background:#eef2ec;border-bottom:1px solid #e3e8e2;cursor:grab;font-size:10px;letter-spacing:3px;line-height:1;user-select:none}#sermonRoot .sp-cgrip:hover{color:#3f7d5c;background:#e3ede4}#sermonRoot .sp-cgrip:active{cursor:grabbing}"
    + "#sermonRoot .sp-cbody{flex:1;overflow:auto;min-height:0}"
    + "#sermonRoot .sp-cvrow{display:grid;grid-template-columns:26px 1fr;gap:4px 8px;padding:8px 12px;border-bottom:1px solid #eef1ec;cursor:pointer}#sermonRoot .sp-cvrow:hover{background:#f3f5f2}#sermonRoot .sp-cvrow.sel{background:#fbf0cf}"
    + "#sermonRoot .sp-cvn{color:#3f7d5c;font-weight:700;font-size:12px;text-align:right}#sermonRoot .sp-cvt{font-size:14px;line-height:1.7}"
    + "#sermonRoot.sp-stron #spL.cmp .sp-cvt .w.has{border-bottom:1.5px dotted #3f7d5c;cursor:pointer}"
    + "#sermonRoot .sp-cempty{color:#93a096;font-size:12.5px;text-align:center;padding:24px 10px;line-height:1.6}"
    + "#sermonRoot .sp-tb.on{background:#3f7d5c;color:#fff;border-color:#3f7d5c}"
    + "#sermonRoot .sp-hdsp{flex:1}"
    + "#sermonRoot .sp-tb{border:1px solid #e3e8e2;background:#fff;color:#68766c;border-radius:8px;padding:5px 11px;font-size:12.5px;font-weight:600;cursor:pointer}#sermonRoot .sp-tb:hover{border-color:#3f7d5c;color:#2f6147}#sermonRoot .sp-tb.on{background:#3f7d5c;color:#fff;border-color:#3f7d5c}#sermonRoot .sp-tb:disabled{opacity:.4;cursor:not-allowed;background:#fff;color:#68766c;border-color:#e3e8e2}#sermonRoot .sp-tb:disabled:hover{border-color:#e3e8e2;color:#68766c}"
    + "#sermonRoot .sp-vers{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:9px 14px;border-bottom:1px solid #eef1ec}"
    + "#sermonRoot .sp-chip{display:inline-flex;align-items:center;gap:6px;border:1px solid #e3e8e2;background:#f6f8f5;border-radius:20px;padding:4px 6px 4px 11px;font-size:12.5px;font-weight:600}#sermonRoot .sp-chip .x{border:0;background:transparent;color:#93a096;font-size:15px;cursor:pointer;padding:0 2px}#sermonRoot .sp-chip .x:hover{color:#c76}"
    + "#sermonRoot .sp-chip[draggable=true]{cursor:grab}#sermonRoot .sp-gh[data-ver]{cursor:grab}#sermonRoot .sp-dragging{opacity:.45}#sermonRoot .sp-dropzone{outline:2px dashed #3f7d5c;outline-offset:-2px;background:#e8f2ea}"
    + "#sermonRoot .sp-add{position:relative}#sermonRoot .sp-addb{border:1px dashed #e3e8e2;background:transparent;color:#2f6147;font-weight:700;border-radius:20px;padding:5px 12px;font-size:12.5px;cursor:pointer}#sermonRoot .sp-addb:disabled{opacity:.4;cursor:not-allowed}"
    + "#sermonRoot .sp-menu{position:absolute;top:calc(100% + 6px);left:0;z-index:30;background:#fff;border:1px solid #e3e8e2;border-radius:10px;box-shadow:0 8px 30px rgba(24,40,30,.14);padding:6px;min-width:150px;max-height:50vh;overflow:auto;display:none}#sermonRoot .sp-menu.open{display:block}#sermonRoot .sp-menu button{display:block;width:100%;text-align:left;border:0;background:transparent;color:#1f2421;padding:8px 10px;border-radius:7px;font-size:13px;cursor:pointer}#sermonRoot .sp-menu button:hover{background:#e8f2ea}"
    + "#sermonRoot .sp-vhint{font-size:12px;color:#93a096;margin-left:2px}"
    + "#sermonRoot .sp-scroll{flex:1;overflow:auto;min-height:0}"
    + "#sermonRoot .sp-head{display:grid;width:100%;min-width:100%;position:sticky;top:0;z-index:12;background:#f6f8f5}"
    + "#sermonRoot .sp-grid{display:grid;width:100%;min-width:100%}"
    + "#sermonRoot .sp-gh{background:#f6f8f5;font-weight:700;font-size:12.5px;color:#68766c;padding:9px 12px;border-bottom:1px solid #e3e8e2;white-space:nowrap}#sermonRoot .sp-gh.corner{position:sticky;left:0;z-index:13}#sermonRoot .sp-gh .lg{font-weight:500;font-size:10.5px;color:#93a096;margin-left:5px}"
    + "#sermonRoot .sp-gn{position:sticky;left:0;z-index:6;background:#fff;color:#3f7d5c;font-weight:700;font-variant-numeric:tabular-nums;font-size:12px;text-align:center;padding:12px 6px;border-bottom:1px solid #eef1ec;cursor:pointer}"
    + "#sermonRoot .sp-gc{padding:11px 13px;font-size:15px;line-height:1.75;border-bottom:1px solid #eef1ec;border-left:1px solid #eef1ec;cursor:pointer}#sermonRoot .sp-gc.en{font-size:13.5px}#sermonRoot .sp-gc:hover{background:#f3f5f2}"
    + "#sermonRoot .sp-row-sel .sp-gc,#sermonRoot .sp-row-sel.sp-gn{background:#fbf0cf !important}#sermonRoot .sp-row-sel .sp-gc{box-shadow:inset 0 0 0 1px rgba(63,125,92,.28)}"
    + "#sermonRoot .sp-note-dot{display:inline-block;margin-left:5px;width:6px;height:6px;border-radius:50%;background:#3f7d5c;vertical-align:middle}"
    + "#sermonRoot.sp-stron .sp-gc .w.has{border-bottom:1.5px dotted #3f7d5c;cursor:pointer;border-radius:2px}#sermonRoot.sp-stron .sp-gc .w.has:hover{background:#e8f2ea}"
    + "#sermonRoot .sp-gc .w{color:inherit}"
    + "#sermonRoot .sp-gwj{grid-column:1 / -1;padding:8px 12px 10px 44px;border-bottom:1px solid #eef1ec;background:#f6f8f5}#sermonRoot .sp-wjcell{display:flex;flex-wrap:wrap;gap:6px 12px}"
    + "#sermonRoot .sp-wt{display:inline-flex;flex-direction:column;align-items:center;line-height:1.25;cursor:pointer;padding:3px 6px;border-radius:7px;text-align:center}#sermonRoot .sp-wt:hover{background:#e8f2ea}#sermonRoot .sp-wt b{font-size:15px;font-weight:600}#sermonRoot .sp-wt em{font-size:11px;font-style:normal;color:#68766c;max-width:96px}#sermonRoot .sp-wt code{font-size:9.5px;color:#2f6147;font-weight:700}"
    + "#sermonRoot .sp-right{display:flex;flex-direction:column;min-height:0}"
    + "#sermonRoot .sp-rtop{display:flex;flex-direction:column;flex:1;min-height:0}"
    + "#sermonRoot .sp-tabs{display:flex;gap:2px;padding:8px 10px 0;border-bottom:1px solid #eef1ec;flex-wrap:wrap}#sermonRoot .sp-tab{border:0;background:transparent;color:#68766c;font-weight:600;font-size:13px;padding:8px 12px;border-radius:8px 8px 0 0;cursor:pointer;position:relative}#sermonRoot .sp-tab:hover{color:#1f2421}#sermonRoot .sp-tab.on{color:#2f6147;background:#f6f8f5}#sermonRoot .sp-tab.on::after{content:'';position:absolute;left:10px;right:10px;bottom:-1px;height:2px;background:#3f7d5c;border-radius:2px}"
    + "#sermonRoot .sp-tabbody{flex:1;overflow:auto;padding:15px 16px;min-height:0}"
    + "#sermonRoot .sp-empty{color:#93a096;font-size:13px;text-align:center;padding:32px 10px;line-height:1.7}"
    + "#sermonRoot .sp-cref{font-weight:700;font-size:15px;color:#2f6147;margin:0 0 6px}#sermonRoot .sp-csrc{font-size:11px;color:#93a096;font-weight:600;margin-bottom:10px}#sermonRoot .sp-ctxt{font-size:14px;line-height:1.8}"
    + "#sermonRoot .sp-xr{display:inline-block;border:1px solid #e3e8e2;background:#f6f8f5;color:#2f6147;font-weight:600;border-radius:8px;padding:7px 11px;font-size:13px;margin:0 8px 8px 0;cursor:pointer}#sermonRoot .sp-xr:hover{border-color:#3f7d5c;background:#e8f2ea}"
    + "#sermonRoot .sp-sbar{display:flex;gap:8px;margin-bottom:13px;flex-wrap:wrap}#sermonRoot .sp-sbar input{flex:1;min-width:110px;border:1px solid #e3e8e2;background:#f6f8f5;color:#1f2421;border-radius:9px;padding:9px 11px;font-size:13.5px;font-family:inherit}#sermonRoot .sp-sbar input:focus{outline:none;border-color:#3f7d5c}#sermonRoot .sp-sbar select{border:1px solid #e3e8e2;background:#f6f8f5;color:#1f2421;border-radius:9px;padding:0 8px;font-size:13px;font-weight:600}#sermonRoot .sp-sbar select:disabled{opacity:.45;cursor:not-allowed}#sermonRoot .sp-sbar .sp-sin2{min-width:82px}"
    + "#sermonRoot .sp-dd{position:relative}#sermonRoot .sp-ddbtn{display:flex;align-items:center;gap:7px;border:1px solid #e3e8e2;background:#f6f8f5;border-radius:9px;padding:8px 10px;font-size:13px;cursor:pointer;min-width:132px}#sermonRoot .sp-ddbtn .nm{font-weight:700;color:#232a24}#sermonRoot .sp-ddbtn .rg{color:#93a096;font-weight:400;font-size:12px}#sermonRoot .sp-ddbtn .car{margin-left:auto;color:#9aa89e;font-size:11px}#sermonRoot .sp-dd.dis{opacity:.45;pointer-events:none}"
    + "#sermonRoot .sp-ddmenu{position:absolute;top:calc(100% + 5px);left:0;z-index:30;background:#fff;border:1px solid #e3e8e2;border-radius:11px;box-shadow:0 10px 34px rgba(24,40,30,.16);padding:5px;min-width:190px;max-height:320px;overflow:auto}#sermonRoot .sp-ddmenu[hidden]{display:none}#sermonRoot .sp-ddit{display:flex;align-items:baseline;gap:8px;padding:8px 11px;border-radius:8px;cursor:pointer;white-space:nowrap}#sermonRoot .sp-ddit .nm{font-weight:700;color:#232a24;font-size:13.5px}#sermonRoot .sp-ddit .rg{color:#93a096;font-weight:400;font-size:12px;margin-left:auto;padding-left:14px}#sermonRoot .sp-ddit:hover{background:#f3f5f2}#sermonRoot .sp-ddit.sel{background:#e8f2ea}#sermonRoot .sp-ddit.sel .nm{color:#2f6147}"
    + "#sermonRoot .sp-sres{border:1px solid #eef1ec;border-radius:10px;padding:10px 12px;margin-bottom:8px;cursor:pointer;background:#f6f8f5}#sermonRoot .sp-sres:hover{border-color:#3f7d5c}#sermonRoot .sp-sres .r{font-weight:700;color:#2f6147;font-size:12px;margin-bottom:3px}#sermonRoot .sp-sres .t{font-size:13px;line-height:1.6}#sermonRoot .sp-scount{font-size:12px;color:#68766c;margin-bottom:10px}#sermonRoot mark.q{background:#ffe6a0;border-radius:3px;padding:0 2px;box-shadow:inset 0 -2px 0 #e0b73f}"
    + "#sermonRoot .sp-ta{width:100%;min-height:150px;border:1px solid #e3e8e2;background:#f6f8f5;color:#1f2421;border-radius:10px;padding:11px 12px;font-size:13.5px;font-family:inherit;line-height:1.7;resize:vertical}#sermonRoot .sp-ta:focus{outline:none;border-color:#3f7d5c}#sermonRoot .sp-nhd{display:flex;align-items:center;gap:8px;margin-bottom:10px}#sermonRoot .sp-nhd .r{font-weight:700;color:#2f6147;font-size:14px}#sermonRoot .sp-saved{font-size:11.5px;color:#3f7d5c;font-weight:600;opacity:0;transition:opacity .2s}#sermonRoot .sp-saved.show{opacity:1}"
    + "#sermonRoot .sp-cprow{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:13px}#sermonRoot .sp-cplab{font-size:11px;font-weight:700;color:#93a096;min-width:32px}#sermonRoot .sp-cpsel{border:1px solid #e3e8e2;background:#f6f8f5;color:#1f2421;border-radius:9px;padding:8px 10px;font-size:13.5px;font-weight:600;font-family:inherit}#sermonRoot .sp-cpin{flex:1;min-width:92px;border:1px solid #e3e8e2;background:#f6f8f5;color:#1f2421;border-radius:9px;padding:8px 11px;font-size:14px;font-weight:600;font-family:inherit}#sermonRoot .sp-cpin:focus{outline:none;border-color:#3f7d5c}#sermonRoot .sp-cpgo{border:1px solid #3f7d5c;background:#3f7d5c;color:#fff;font-weight:700;border-radius:9px;padding:8px 15px;font-size:13px;cursor:pointer}#sermonRoot .sp-cpgo:hover{background:#2f6147}#sermonRoot .sp-cpv{display:inline-flex;align-items:center;gap:6px;font-size:13px;cursor:pointer}#sermonRoot .sp-mini{border:1px solid #e3e8e2;background:#f6f8f5;color:#1f2421;font-weight:600;border-radius:8px;padding:6px 11px;font-size:12.5px;cursor:pointer}#sermonRoot .sp-mini:hover{border-color:#3f7d5c;color:#2f6147}#sermonRoot .sp-cpcopy{flex:0 0 auto}"
    + "#sermonRoot .sp-cpwrap{display:flex;flex-direction:column;height:100%;min-height:0}#sermonRoot .sp-cpout{flex:1;min-height:120px;resize:none;margin-bottom:0}"
    + "#sermonRoot .sp-hdiv{flex:0 0 auto;height:7px;cursor:row-resize;background:#e0e5df;position:relative}#sermonRoot .sp-hdiv::after{content:'';position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);height:2px;width:34px;border-radius:2px;background:#9aa89e}#sermonRoot .sp-hdiv:hover{background:#e5f0e8}"
    + "#sermonRoot .sp-info{flex:0 0 auto;height:230px;display:flex;flex-direction:column;background:#f6f8f5}#sermonRoot .sp-ihd{display:flex;align-items:center;gap:8px;padding:9px 14px;border-bottom:1px solid #eef1ec}#sermonRoot .sp-it{font-weight:700;font-size:13px;color:#2f6147}#sermonRoot .sp-isub{font-size:11.5px;color:#93a096}#sermonRoot .sp-ix{border:0;background:transparent;color:#93a096;font-size:15px;cursor:pointer;padding:2px 6px;border-radius:6px}#sermonRoot .sp-ix:hover{color:#1f2421;background:#eef1ec}#sermonRoot .sp-ibody{flex:1;min-height:0;overflow:hidden;padding:13px 16px;display:flex;flex-direction:column}"
    + "#sermonRoot .sp-itc{flex:1;min-height:0;overflow:auto}"
    + "#sermonRoot .w.sp-wsel,#sermonRoot .sp-wt.sp-wsel{background:#ffe6a0;border-radius:3px;box-shadow:inset 0 -2px 0 #e0b73f}"
    + "#sermonRoot .sp-sense{margin-top:11px;border:1px solid #e3e8e2;border-radius:10px;background:#fff;padding:10px 12px}#sermonRoot .sp-senshd{font-size:11px;font-weight:700;color:#93a096;margin-bottom:7px}#sermonRoot .sp-sensr{font-size:13px;line-height:1.6;margin:4px 0;color:#1f2421}#sermonRoot .sp-sensr b{color:#2f6147}#sermonRoot .sp-cav{margin-top:9px;padding-top:8px;border-top:1px dashed #e3e8e2;font-size:11.5px;color:#93a096;line-height:1.6}"
    + "#sermonRoot .sp-iw{font-weight:700;font-size:18px;margin-bottom:2px}#sermonRoot .sp-iref{font-size:11.5px;color:#93a096;font-weight:600;margin-bottom:12px}#sermonRoot .sp-irow{display:flex;gap:10px;margin:7px 0;font-size:14px}#sermonRoot .sp-irow .k{flex:0 0 52px;font-size:12px;font-weight:700;color:#93a096}#sermonRoot .sp-irow .v{flex:1;line-height:1.6}#sermonRoot .sp-icode{color:#2f6147;font-weight:700}#sermonRoot .sp-iempty{color:#93a096;font-size:12.5px;text-align:center;padding:26px 10px;line-height:1.7}"
    + "#sermonRoot .sp-ihead{display:flex;align-items:flex-end;gap:10px;margin-bottom:2px}#sermonRoot .sp-iorig{font-size:24px;font-weight:700;line-height:1.15;color:#1f2421}#sermonRoot .sp-itr{font-size:12.5px;color:#68766c;padding-bottom:3px}#sermonRoot .sp-itr b{color:#1f2421}#sermonRoot .sp-iwd{font-size:12px;color:#93a096;margin-bottom:10px}#sermonRoot .sp-iwd b{color:#2f6147;font-size:13px}"
    + "#sermonRoot .sp-itabs{display:flex;gap:3px;background:#eef1ec;padding:3px;border-radius:9px;margin-bottom:11px}#sermonRoot .sp-itab{flex:1;border:0;background:transparent;color:#68766c;font-family:inherit;font-weight:700;font-size:12px;padding:6px 4px;border-radius:7px;cursor:pointer;white-space:nowrap}#sermonRoot .sp-itab:hover{color:#2f6147}#sermonRoot .sp-itab.on{background:#fff;color:#2f6147;box-shadow:0 1px 2px rgba(24,40,30,.12)}"
    + "#sermonRoot .sp-idef{font-size:16px;font-weight:700;line-height:1.5;color:#1f2421;margin:2px 0 11px}"
    + "#sermonRoot .sp-itbl{border:1px solid #e3e8e2;border-radius:10px;overflow:hidden;background:#fff}#sermonRoot .sp-itr2{display:flex;gap:9px;padding:8px 11px;border-bottom:1px solid #eef1ec}#sermonRoot .sp-itr2:last-child{border-bottom:0}#sermonRoot .sp-itk{flex:0 0 62px;font-size:11.5px;font-weight:700;color:#93a096}#sermonRoot .sp-itv{flex:1;font-size:13.5px;font-weight:600;line-height:1.5}"
    + "#sermonRoot .sp-idict{font-size:13.5px;line-height:1.75}#sermonRoot .sp-idict.clip{max-height:150px;overflow:hidden;-webkit-mask-image:linear-gradient(#000 70%,transparent);mask-image:linear-gradient(#000 70%,transparent)}#sermonRoot .sp-imore{width:100%;margin-top:8px;border:1px solid #e3e8e2;background:#fff;color:#2f6147;font-family:inherit;font-weight:700;font-size:12.5px;border-radius:9px;padding:8px;cursor:pointer}#sermonRoot .sp-imore:hover{border-color:#3f7d5c}"
    + "#sermonRoot .sp-iocn{font-size:12px;color:#68766c;margin-bottom:8px}#sermonRoot .sp-iocn b{color:#2f6147}#sermonRoot .sp-ocr{display:flex;gap:9px;padding:7px 2px;border-bottom:1px solid #eef1ec;cursor:pointer}#sermonRoot .sp-ocr:hover{background:#f3f5f2}#sermonRoot .sp-ocref{flex:0 0 58px;font-size:11.5px;font-weight:700;color:#2f6147;font-variant-numeric:tabular-nums;padding-top:2px}#sermonRoot .sp-octx{flex:1;font-size:13px;line-height:1.6}#sermonRoot mark.oc{background:#ffe6a0;border-radius:3px;padding:0 2px;font-weight:700;box-shadow:inset 0 -2px 0 #e0b73f}"
    + "#sermonRoot .sp-toast{position:fixed;left:50%;bottom:26px;transform:translateX(-50%) translateY(12px);background:#1f2421;color:#fff;font-size:13px;font-weight:600;padding:10px 18px;border-radius:10px;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;z-index:4100}#sermonRoot .sp-toast.show{opacity:1;transform:translateX(-50%) translateY(0)}"
    + "@media (max-width:860px){#sermonRoot .sp-ws{grid-template-columns:1fr}#sermonRoot .sp-div{display:none}}";

  function injectStyle() { if (document.getElementById("sermonStyle")) return; var s = document.createElement("style"); s.id = "sermonStyle"; s.textContent = CSS; document.head.appendChild(s); }

  /* ---------- 데이터 ---------- */
  function getData(name, cb) {
    if (dataCache[name]) { cb(dataCache[name]); return; }
    var bv = BV(); var fn = bv.getVersionData || bv.getVersion;
    fn(name, function (d) { if (d) dataCache[name] = d; cb(d); });
  }
  function chapVerses(data) { try { return data.books[book].chapters[chap]; } catch (e) { return null; } }
  function isEng(nm) { return /^(ESV|NIV|KJV|NASB|LXX|NKJV|NLT|NRSV|RSV|NET|AMP|CSB|GNT|MSG|YLT|MLV|Darby|NHEB)/i.test(nm); }
  function bookLabel() { try { var b = BV().bible.books[book]; return (b.abbr || b.name); } catch (e) { return ""; } }
  function bookFull() { try { return BV().bible.books[book].name; } catch (e) { return ""; } }
  function plain(txt) { try { return BV().parText(txt); } catch (e) { return String(txt || "").replace(/<[^>]*>/g, ""); } }
  function renderVT(txt, v, nm) { try { return BV().renderVerseText(txt, v, nm); } catch (e) { return esc(plain(txt)); } }

  var toastT;
  function toast(m) { var t = $(".sp-toast"); if (!t) return; t.textContent = m; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("show"); }, 1600); }

  /* ---------- 마크업 ---------- */
  function build() {
    injectStyle();
    root = document.createElement("div"); root.id = "sermonRoot";
    root.innerHTML = ""
      + "<div class='sp-bar'><button class='sp-ico' id='spExit' title='뒤로'>&#8249;</button><span class='sp-ttl'>설교준비</span><span class='sp-sub' id='spSub'></span><span class='sp-sp'></span><button class='sp-exit' id='spExit2'>성경뷰어로</button></div>"
      + "<div class='sp-ws' id='spWs'>"
      +   "<div class='sp-pane' id='spL'>"
      +     "<div class='sp-hd'><span class='sp-nav' id='spNav'></span><span class='sp-hdsp'></span><button class='sp-tb' id='spMode' title='대조 모드: 열마다 다른 본문'>대조</button><button class='sp-tb' id='spAddCol' title='대조 열 추가 (최대 5)' disabled>열 추가</button><button class='sp-tb' id='spStron'>원어</button><button class='sp-tb' id='spWjb'>원전분해</button></div>"
      +     "<div class='sp-vers' id='spVers'></div>"
      +     "<div class='sp-scroll'><div class='sp-head' id='spHead'></div><div class='sp-grid' id='spGrid'></div><div class='sp-cmp' id='spCmp' style='display:none'></div></div>"
      +   "</div>"
      +   "<div class='sp-div' id='spDiv'></div>"
      +   "<div class='sp-pane sp-right' id='spR'>"
      +     "<div class='sp-rtop'>"
      +       "<div class='sp-tabs' id='spTabs'>"
      +         "<button class='sp-tab on' data-tab='comm'>주석</button><button class='sp-tab' data-tab='xref'>상호참조</button><button class='sp-tab' data-tab='search'>단어검색</button><button class='sp-tab' data-tab='note'>노트</button><button class='sp-tab' data-tab='passage'>본문복사</button>"
      +       "</div><div class='sp-tabbody' id='spTabBody'></div>"
      +     "</div>"
      +     "<div class='sp-hdiv' id='spHDiv'></div>"
      +     "<div class='sp-info'><div class='sp-ihd'><span class='sp-it'>정보</span><span class='sp-isub' id='spISub'>원어·원전분해에서 단어를 누르면 여기에 표시됩니다</span><span class='sp-hdsp'></span><button class='sp-ix' id='spIX' title='비우기'>&#10005;</button></div><div class='sp-ibody' id='spIBody'></div></div>"
      +   "</div>"
      + "</div>"
      + "<div class='sp-toast'></div>";
    document.body.appendChild(root);
    wire();
  }

  /* ---------- 렌더: 역본 칩 ---------- */
  function renderVers() {
    var row = $("#spVers"); row.innerHTML = "";
    var all = (BV().versions ? BV().versions() : []) || [];
    var chips = document.createElement("div"); chips.id = "spChips"; chips.style.cssText = "display:flex;align-items:center;gap:6px;flex-wrap:wrap";
    st.cols.forEach(function (nm) {
      var c = document.createElement("span"); c.className = "sp-chip"; c.setAttribute("draggable", "true"); c.setAttribute("data-ver", nm);
      c.innerHTML = "<span>" + esc(nm) + "</span>";
      var x = document.createElement("button"); x.className = "x"; x.textContent = "×"; x.title = "열 제거"; x.setAttribute("draggable", "false");
      x.onclick = function () { if (st.cols.length <= 1) { toast("역본은 최소 1개 필요합니다"); return; } st.cols = st.cols.filter(function (v) { return v !== nm; }); save(); renderVers(); renderGrid(); };
      c.appendChild(x); chips.appendChild(c);
    });
    row.appendChild(chips);
    var wrap = document.createElement("span"); wrap.className = "sp-add";
    var add = document.createElement("button"); add.className = "sp-addb"; add.textContent = "+ 역본";
    var rest = all.filter(function (n) { return st.cols.indexOf(n) < 0; });
    var full = st.cols.length >= 5 || !rest.length; add.disabled = full;
    var menu = document.createElement("div"); menu.className = "sp-menu";
    rest.forEach(function (n) { var b = document.createElement("button"); b.textContent = n; b.onclick = function () { if (st.cols.length >= 5) return; st.cols.push(n); save(); renderVers(); renderGrid(); }; menu.appendChild(b); });
    add.onclick = function (e) { e.stopPropagation(); menu.classList.toggle("open"); };
    wrap.appendChild(add); wrap.appendChild(menu); row.appendChild(wrap);
    var hint = document.createElement("span"); hint.className = "sp-vhint"; hint.textContent = st.cols.length + "/5 · 드래그로 순서 변경 · 함께 스크롤"; row.appendChild(hint);
    initChipSortable(chips);
  }
  function initChipSortable(chips) {
    if (window.Sortable) {
      if (chipSortable) { try { chipSortable.destroy(); } catch (e) {} chipSortable = null; }
      chipSortable = window.Sortable.create(chips, {
        animation: 150, draggable: ".sp-chip", filter: ".x", preventOnFilter: false,
        ghostClass: "sp-dropzone", chosenClass: "sp-dragging",
        onEnd: function () { st.cols = [].map.call(chips.querySelectorAll(".sp-chip"), function (c) { return c.getAttribute("data-ver"); }); save(); renderGrid(); }
      });
    } else {
      dndBind(chips); // SortableJS 미로드 시 기본 드래그로 폴백
    }
  }

  /* ---------- 렌더: 병행 그리드 ---------- */
  function wjRowFull(v, selc) {
    var toks = (wjData && wjData.verses && wjData.verses[String(v)]) || [];
    if (!toks.length) return "";
    var h = "<div class='sp-gwj rc-" + v + selc + "' data-n='" + v + "'><div class='sp-wjcell'>";
    toks.forEach(function (t, i) {
      var mean = (t.m && t.m !== "_") ? t.m : "";
      h += "<span class='sp-wt' data-v='" + v + "' data-i='" + i + "'><b>" + esc(t.w) + "</b><em>" + esc(mean) + "</em><code>" + esc(t.c) + "</code></span>";
    });
    return h + "</div></div>";
  }
  function renderGrid() {
    var g = $("#spGrid"); if (!g) return;
    var cols = st.cols, n = cols.length, wj = st.wonjeon;
    var datas = {}, pending = n, done = false;
    cols.forEach(function (nm) { getData(nm, function (d) { datas[nm] = d; if (--pending === 0 && !done) { done = true; paint(datas); } }); });
    function paint(datas) {
      var base = datas[cols[0]] || null; var vs = base ? chapVerses(base) : null;
      if (!vs) { for (var j = 0; j < n; j++) { if (datas[cols[j]] && chapVerses(datas[cols[j]])) { base = datas[cols[j]]; vs = chapVerses(base); break; } } }
      var cnt = vs ? vs.length : 0;
      var tmpl = "2.6rem repeat(" + n + ", minmax(180px,1fr))";
      var head = $("#spHead"); head.style.gridTemplateColumns = tmpl;
      var hh = "<div class='sp-gh corner'></div>";
      cols.forEach(function (nm) { hh += "<div class='sp-gh' draggable='true' data-ver='" + esc(nm) + "'>" + esc(nm) + "<span class='lg'>" + (isEng(nm) ? "영" : "한") + "</span></div>"; });
      head.innerHTML = hh;
      g.style.gridTemplateColumns = tmpl;
      var html = "";
      for (var v = 1; v <= cnt; v++) {
        var selc = (st.sel === v ? " sp-row-sel" : "");
        var noteKey = book + "|" + chap + "|" + v, dot = st.notes[noteKey] ? "<span class='sp-note-dot'></span>" : "";
        html += "<div class='sp-gn rc-" + v + selc + "' data-n='" + v + "'>" + v + dot + "</div>";
        cols.forEach(function (nm) {
          var d = datas[nm], txt = "";
          try { txt = d.books[book].chapters[chap][v - 1] || ""; } catch (e) {}
          html += "<div class='sp-gc rc-" + v + (isEng(nm) ? " en" : "") + selc + "' data-n='" + v + "'>" + renderVT(txt, v, nm) + "</div>";
        });
        if (wj) html += wjRowFull(v, selc);
      }
      g.innerHTML = html;
      g.onclick = gridClick;
      reapplyWordMark();                                // 재렌더(원전분해 토글 등) 후 선택 단어 표시 복원
      initHeadSortable(head);
    }
  }
  function initHeadSortable(head) {
    if (window.Sortable) {
      if (headSortable) { try { headSortable.destroy(); } catch (e) {} headSortable = null; }
      headSortable = window.Sortable.create(head, {
        animation: 150, draggable: ".sp-gh[data-ver]",
        ghostClass: "sp-dropzone", chosenClass: "sp-dragging",
        onEnd: function () { st.cols = [].map.call(head.querySelectorAll(".sp-gh[data-ver]"), function (c) { return c.getAttribute("data-ver"); }); save(); renderGrid(); }
      });
    } else {
      dndBind(head);
    }
  }
  function gridClick(e) {
    var w = e.target.closest ? e.target.closest(".w.has") : null;
    var t = e.target.closest ? e.target.closest(".sp-wt") : null;
    if (w) { var cell = e.target.closest("[data-n]"); if (cell) selectVerse(+cell.dataset.n); markWord(w); openLexInfo(w.getAttribute("data-code"), (w.textContent || "").trim()); return; }
    if (t) { selectVerse(+t.dataset.v); markWord(t); openWjInfo(+t.dataset.v, +t.dataset.i); return; }
    var c = e.target.closest ? e.target.closest("[data-n]") : null; if (c) selectVerse(parseInt(c.dataset.n, 10));
  }
  /* 선택한 단어 본문 하이라이트 — 정보 창에 보는 동안 유지, 다른 단어를 누르면 해제 */
  var selWord = null;                                  // {v, ci, wi, code} — 본문 재렌더 후 복원용
  function clearWordMark() { if (root) root.querySelectorAll(".sp-wsel").forEach(function (x) { x.classList.remove("sp-wsel"); }); selWord = null; }
  function markWord(el) {
    clearWordMark();
    if (!el) return;
    el.classList.add("sp-wsel");
    var cell = el.closest ? el.closest(".sp-gc") : null; if (!cell) return;   // 병행 그리드에서만 위치 기억
    var v = +cell.getAttribute("data-n");
    var cells = root.querySelectorAll("#spGrid .sp-gc[data-n='" + v + "']");
    var ws = cell.querySelectorAll(".w");
    selWord = { v: v, ci: [].indexOf.call(cells, cell), wi: [].indexOf.call(ws, el), code: el.getAttribute("data-code") };
  }
  function reapplyWordMark() {
    if (!selWord || selWord.ci < 0 || selWord.wi < 0) return;
    var cell = root.querySelectorAll("#spGrid .sp-gc[data-n='" + selWord.v + "']")[selWord.ci]; if (!cell) return;
    var el = cell.querySelectorAll(".w")[selWord.wi];
    if (el && el.getAttribute("data-code") === selWord.code) el.classList.add("sp-wsel");   // 열 구성이 바뀌었으면 복원 안 함
  }
  function markRow() {
    root.querySelectorAll(".sp-row-sel").forEach(function (el) { el.classList.remove("sp-row-sel"); });
    if (st.sel != null) root.querySelectorAll(".rc-" + st.sel).forEach(function (el) { el.classList.add("sp-row-sel"); });
  }
  function selectVerse(v) { st.sel = v; save(); markRow(); if (st.tab === "comm" || st.tab === "xref" || st.tab === "note") renderTab(); }

  /* 성경 이동 (책·장·절 리스트박스 + 이전/다음 장) */
  function books() { return (BV().bible && BV().bible.books) || []; }
  function renderNav() {
    var nav = $("#spNav"); if (!nav) return;
    var bs = books(); if (!bs.length) { nav.innerHTML = ""; return; }
    if (book < 0 || book >= bs.length) book = 0;
    var nch = (bs[book] && bs[book].chapters) ? bs[book].chapters.length : 1;
    if (chap < 0) chap = 0; if (chap >= nch) chap = nch - 1;
    var nv = 1; try { nv = bs[book].chapters[chap].length; } catch (e) {}
    var bopt = bs.map(function (bk, i) { return "<option value='" + i + "'" + (i === book ? " selected" : "") + ">" + esc(bk.name || (i + 1)) + "</option>"; }).join("");
    var copt = ""; for (var c = 0; c < nch; c++) copt += "<option value='" + c + "'" + (c === chap ? " selected" : "") + ">" + (c + 1) + "</option>";
    var vsel = st.sel || 1, vopt = ""; for (var v = 1; v <= nv; v++) vopt += "<option value='" + v + "'" + (v === vsel ? " selected" : "") + ">" + v + "</option>";
    nav.innerHTML = "<select class='sp-nsel sp-nbook' id='spNavB'>" + bopt + "</select>"
      + "<select class='sp-nsel' id='spNavC'>" + copt + "</select>"
      + "<select class='sp-nsel' id='spNavV'>" + vopt + "</select>"
      + "<span class='sp-narr'><button class='sp-nb' id='spNavPrev' title='이전 장'>&#9664;</button><button class='sp-nb' id='spNavNext' title='다음 장'>&#9654;</button></span>";
    $("#spNavB").onchange = function () { gotoPassage(+this.value, 0, null); };
    $("#spNavC").onchange = function () { gotoPassage(book, +this.value, null); };
    $("#spNavV").onchange = function () { gotoPassage(book, chap, +this.value); };
    $("#spNavPrev").onclick = function () { if (chap > 0) gotoPassage(book, chap - 1, null); };
    $("#spNavNext").onclick = function () { var m = (bs[book] && bs[book].chapters) ? bs[book].chapters.length : 1; if (chap < m - 1) gotoPassage(book, chap + 1, null); };
  }
  function scrollToVerse(v) {
    var g = $("#spGrid"); if (!g) return; var el = g.querySelector('[data-n="' + v + '"]'); if (!el) return;
    var sc = el.closest ? el.closest(".sp-scroll") : null;
    if (!sc) { if (el.scrollIntoView) el.scrollIntoView({ block: "start" }); return; }
    var head = sc.querySelector(".sp-head"), hh = head ? head.offsetHeight : 0;
    sc.scrollTop += el.getBoundingClientRect().top - sc.getBoundingClientRect().top - hh; // 고정 헤더 아래 최상단에 위치
  }
  function gotoPassage(b, c, v) {
    var bs = books(); if (!bs.length) return;
    if (b < 0 || b >= bs.length) return;
    book = b; var maxc = (bs[book] && bs[book].chapters) ? bs[book].chapters.length : 1;
    chap = Math.max(0, Math.min(c, maxc - 1));
    wjData = null; st.sel = v || null; save();
    $("#spSub").textContent = bookFull() + " " + (chap + 1) + "장";
    renderNav();
    var done = function () { renderGrid(); syncTabs(); renderTab(); if (v) setTimeout(function () { scrollToVerse(v); }, 0); };
    if (st.wonjeon) ensureWj(done); else done();
    if (BV().gotoRef) { try { BV().gotoRef(book, chap, v || 1); } catch (e) {} }
  }

  /* ---------- 대조 모드 (열별 독립 본문) ---------- */
  function chapCount(b) { var bs = books(); return (bs[b] && bs[b].chapters) ? bs[b].chapters.length : 1; }
  function ensureCmpCols() {
    var avail = (BV().versions ? BV().versions() : []) || [], bs = books();
    if (!st.cmpCols || !st.cmpCols.length) st.cmpCols = st.cols.map(function (v) { return { v: v, b: book, c: chap }; });
    st.cmpCols = st.cmpCols.filter(function (c) { return avail.indexOf(c.v) >= 0; });
    if (!st.cmpCols.length) st.cmpCols = [{ v: (st.cols[0] || avail[0]), b: book, c: chap }];
    st.cmpCols.forEach(function (c) { if (c.b < 0 || c.b >= bs.length) c.b = book; var m = chapCount(c.b); if (c.c < 0 || c.c >= m) c.c = 0; });
  }
  function cmpBodyHtml(col, idx) {
    var d = dataCache[col.v], vs = null;
    try { vs = d.books[col.b].chapters[col.c]; } catch (e) {}
    if (!vs || !vs.length) return "<div class='sp-cempty'>이 역본에 이 본문이 없습니다.</div>";
    var h = "";
    for (var i = 0; i < vs.length; i++) h += "<div class='sp-cvrow' data-v='" + (i + 1) + "' data-ci='" + idx + "'><div class='sp-cvn'>" + (i + 1) + "</div><div class='sp-cvt'>" + renderVT(vs[i], i + 1, col.v) + "</div></div>";
    return h;
  }
  function renderCmp() {
    ensureCmpCols();
    var need = {}; st.cmpCols.forEach(function (c) { need[c.v] = 1; });
    var names = Object.keys(need), pending = names.length;
    if (!pending) { paintCmp(); return; }
    names.forEach(function (nm) { getData(nm, function () { if (--pending === 0) paintCmp(); }); });
  }
  function paintCmp() {
    var wrap = $("#spCmp"); if (!wrap) return;
    var avail = (BV().versions ? BV().versions() : []) || [], bs = books();
    var html = "";
    st.cmpCols.forEach(function (col, idx) {
      var vopt = avail.map(function (v) { return "<option" + (v === col.v ? " selected" : "") + ">" + esc(v) + "</option>"; }).join("");
      var bopt = bs.map(function (bk, i) { return "<option value='" + i + "'" + (i === col.b ? " selected" : "") + ">" + esc(bk.name || (i + 1)) + "</option>"; }).join("");
      var nch = chapCount(col.b), copt = "";
      for (var c = 0; c < nch; c++) copt += "<option value='" + c + "'" + (c === col.c ? " selected" : "") + ">" + (c + 1) + "</option>";
      html += "<div class='sp-ccol' data-i='" + idx + "'>"
        + "<div class='sp-cgrip' title='드래그하여 열 순서 변경'>⠿⠿⠿</div>"
        + "<div class='sp-chd'>"
        + "<select class='sp-cvsel' data-k='v' data-i='" + idx + "'>" + vopt + "</select>"
        + "<select class='sp-cbk' data-k='b' data-i='" + idx + "'>" + bopt + "</select>"
        + "<select data-k='c' data-i='" + idx + "'>" + copt + "</select>"
        + "<button class='sp-nb' data-k='prev' data-i='" + idx + "' title='이전 장'>&#9664;</button><button class='sp-nb' data-k='next' data-i='" + idx + "' title='다음 장'>&#9654;</button>"
        + "<button class='sp-cx' data-k='x' data-i='" + idx + "' title='열 제거'>&times;</button>"
        + "</div><div class='sp-cbody'>" + cmpBodyHtml(col, idx) + "</div></div>";
    });
    wrap.innerHTML = html;
    wrap.querySelectorAll("[data-k]").forEach(function (elm) {
      var i = +elm.getAttribute("data-i"), k = elm.getAttribute("data-k");
      if (k === "v") elm.onchange = function () { st.cmpCols[i].v = this.value; save(); renderCmp(); };
      else if (k === "b") elm.onchange = function () { st.cmpCols[i].b = +this.value; st.cmpCols[i].c = 0; save(); renderCmp(); };
      else if (k === "c") elm.onchange = function () { st.cmpCols[i].c = +this.value; save(); renderCmp(); };
      else if (k === "prev") elm.onclick = function () { if (st.cmpCols[i].c > 0) { st.cmpCols[i].c--; save(); renderCmp(); } };
      else if (k === "next") elm.onclick = function () { if (st.cmpCols[i].c < chapCount(st.cmpCols[i].b) - 1) { st.cmpCols[i].c++; save(); renderCmp(); } };
      else if (k === "x") elm.onclick = function () { if (st.cmpCols.length <= 1) { toast("열은 최소 1개 필요합니다"); return; } st.cmpCols.splice(i, 1); save(); renderCmp(); };
    });
    wrap.onclick = cmpClick;
    initCmpSortable(wrap);
    syncAddCol();
    applyWs();
  }
  function syncAddCol() {
    var btn = $("#spAddCol"); if (!btn) return;
    var cmp = st.mode === "cmp", full = !!(st.cmpCols && st.cmpCols.length >= 5);
    btn.disabled = !cmp || full;
    btn.title = !cmp ? "대조 모드에서만 사용할 수 있습니다" : (full ? "최대 5열입니다" : "대조 열 추가");
  }
  function initCmpSortable(wrap) {
    if (!window.Sortable) return;
    if (cmpSortable) { try { cmpSortable.destroy(); } catch (e) {} cmpSortable = null; }
    cmpSortable = window.Sortable.create(wrap, {
      animation: 150, draggable: ".sp-ccol", handle: ".sp-cgrip",
      ghostClass: "sp-dropzone", chosenClass: "sp-dragging",
      onEnd: function () {
        var order = [].map.call(wrap.querySelectorAll(".sp-ccol"), function (c) { return +c.getAttribute("data-i"); });
        st.cmpCols = order.map(function (i) { return st.cmpCols[i]; });
        save(); renderCmp();
      }
    });
  }
  function cmpClick(e) {
    var w = e.target.closest ? e.target.closest(".w.has") : null;
    var row = e.target.closest ? e.target.closest(".sp-cvrow") : null;
    if (row) focusCmp(+row.getAttribute("data-ci"), +row.getAttribute("data-v"));
    if (w) openLexInfo(w.getAttribute("data-code"), (w.textContent || "").trim());
  }
  function focusCmp(ci, v) {
    var col = st.cmpCols[ci]; if (!col) return;
    book = col.b; chap = col.c; st.sel = v; save();
    $("#spCmp").querySelectorAll(".sp-cvrow.sel").forEach(function (el) { el.classList.remove("sel"); });
    var el = $("#spCmp").querySelector(".sp-cvrow[data-ci='" + ci + "'][data-v='" + v + "']"); if (el) el.classList.add("sel");
    $("#spSub").textContent = "대조 · " + bookLabel() + " " + (chap + 1) + ":" + v;
    syncTabs(); renderTab();
  }
  function syncMode() {
    var cmp = st.mode === "cmp";
    $("#spMode").classList.toggle("on", cmp);
    $("#spL").classList.toggle("cmp", cmp);
    $("#spNav").style.display = cmp ? "none" : "";
    $("#spVers").style.display = cmp ? "none" : "";
    $("#spWjb").disabled = cmp; $("#spWjb").title = cmp ? "대조 모드에서는 사용할 수 없습니다" : "각 절 아래 원어 분해 줄";
    $("#spHead").style.display = cmp ? "none" : "";
    $("#spGrid").style.display = cmp ? "none" : "";
    $("#spCmp").style.display = cmp ? "flex" : "none";
    $("#spSub").textContent = cmp ? "대조 모드" : (bookFull() + " " + (chap + 1) + "장");
    syncAddCol();
    applyWs();
  }

  /* 역본 순서 드래그 (칩=SortableJS 애니메이션 / 머리글=기본 드래그) */
  var dragVer = null, chipSortable = null, headSortable = null, cmpSortable = null;
  function reorderCols(from, to) {
    if (from === to) return;
    var a = st.cols.slice(), fi = a.indexOf(from); if (fi < 0) return;
    a.splice(fi, 1);
    var ti = (to == null) ? a.length : a.indexOf(to);
    if (ti < 0) a.push(from); else a.splice(ti, 0, from);
    st.cols = a; save(); renderVers(); renderGrid();
  }
  function dndBind(container) {
    container.addEventListener("dragstart", function (e) {
      var t = e.target.closest ? e.target.closest("[data-ver]") : null; if (!t) return;
      dragVer = t.getAttribute("data-ver"); t.classList.add("sp-dragging");
      try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragVer); } catch (_) {}
    });
    container.addEventListener("dragend", function () {
      root.querySelectorAll(".sp-dragging,.sp-dropzone").forEach(function (el) { el.classList.remove("sp-dragging"); el.classList.remove("sp-dropzone"); });
      dragVer = null;
    });
    container.addEventListener("dragover", function (e) {
      if (dragVer == null) return; e.preventDefault(); try { e.dataTransfer.dropEffect = "move"; } catch (_) {}
      root.querySelectorAll(".sp-dropzone").forEach(function (el) { el.classList.remove("sp-dropzone"); });
      var t = e.target.closest ? e.target.closest("[data-ver]") : null;
      if (t && t.getAttribute("data-ver") !== dragVer) t.classList.add("sp-dropzone");
    });
    container.addEventListener("drop", function (e) {
      if (dragVer == null) return; e.preventDefault();
      var t = e.target.closest ? e.target.closest("[data-ver]") : null;
      if (t) reorderCols(dragVer, t.getAttribute("data-ver"));
      dragVer = null;
    });
  }

  /* ---------- 정보 패널 (원어 통합: 뜻·문법·사전·용례) ---------- */
  var iSt = { code: null, word: "", ref: "", tok: null, lex: null, tab: "mean" };
  var LEXIDX = null, idxBusy = false, idxWait = [];
  var OCC_MAX = 200;                                   // 한 번에 표시할 최대 용례 절 수

  function clearInfo() {
    iSt = { code: null, word: "", ref: "", tok: null, lex: null, tab: iSt ? iSt.tab : "mean" };   // 보던 탭 유지
    clearWordMark();
    $("#spISub").textContent = "원어·원전분해에서 단어를 누르면 여기에 표시됩니다";
    $("#spIBody").innerHTML = "<div class='sp-iempty'>아직 선택한 단어가 없습니다.<br>왼쪽에서 <b>원어</b> 단어나 <b>원전분해</b> 항목을 눌러 보세요.</div>";
  }
  // 원어사전 원문 파싱: "원어^<font>음역</font><br><font>뜻</font><br><br>해설…"
  function lexParse(raw) {
    if (!raw) return null;
    var s = String(raw), i = s.indexOf("^");
    var head = i >= 0 ? s.slice(0, i) : "", body = i >= 0 ? s.slice(i + 1) : s;
    var fonts = body.match(/<font[^>]*>[\s\S]*?<\/font>/g) || [];
    function tx(x) { return x ? x.replace(/<[^>]*>/g, "").trim() : ""; }
    return { h: head.replace(/<[^>]*>/g, "").trim(), t: tx(fonts[0]), g: tx(fonts[1]), body: body };
  }
  // 문법 파싱 분해 (히브리=어간·시상 / 헬라=시제·태·법)
  var MORPH_CAT = [
    ["품사", ["명사", "동사", "형용사", "부사", "전치사", "접속사", "대명사", "관사", "감탄사", "불변화사", "수사", "고유명사", "접미사", "접두사", "의문사"]],
    ["어간", ["칼", "니팔", "피엘", "푸알", "히트파엘", "히필", "호팔", "히쉬타펠", "폴렐", "폴랄", "필펠"]],
    ["시제", ["현재", "미완료", "미래", "부정과거", "제2부정과거", "완료", "과거완료"]],
    ["시상", ["완료", "미완료", "명령", "부정사", "분사", "청유", "지시", "바브연속", "연계", "절대"]],
    ["태", ["능동", "중간", "수동", "중수동", "디포넌트"]],
    ["법", ["직설", "가정", "명령", "부정사", "분사", "기원", "희구"]],
    ["인칭", ["1인칭", "2인칭", "3인칭", "1인", "2인", "3인"]],
    ["성", ["남성", "여성", "중성", "공성"]],
    ["수", ["단수", "복수", "양수"]],
    ["격", ["주격", "속격", "여격", "대격", "호격", "연계형", "절대형"]]
  ];
  function decodeMorph(g, isH) {
    var toks = String(g || "").split(/[\s,·]+/).filter(Boolean), used = {}, out = [];
    MORPH_CAT.forEach(function (cat) {
      if (isH && cat[0] === "시제") return;
      if (!isH && (cat[0] === "어간" || cat[0] === "시상")) return;
      var hit = toks.filter(function (x) { return cat[1].indexOf(x) >= 0 && !used[x]; });
      hit.forEach(function (x) { used[x] = 1; });
      if (hit.length) out.push([cat[0], hit.join(" ")]);
    });
    var rest = toks.filter(function (x) { return !used[x]; });
    if (rest.length) out.push(["기타", rest.join(" ")]);
    return out;
  }
  // 파싱 요소별 뜻풀이 — 문법적 사실만 기술(신학적 함의는 넣지 않음)
  var MORPH_SENSE = {
    // 히브리 어간
    "칼": "기본형·능동 — 주어가 직접 하는 행동",
    "니팔": "수동·재귀 — 주어가 그 행동을 당하거나 스스로 함",
    "피엘": "강조·집중 — 행동을 강하게 하거나 반복함",
    "푸알": "피엘의 수동 — 강조된 행동을 당함",
    "히트파엘": "재귀·상호 — 자신에게 하거나 서로 함",
    "히필": "사역 — 남에게 ~하게 함",
    "호팔": "히필의 수동 — ~하게 됨을 당함",
    "폴렐": "어근 반복형 — 피엘에 준함",
    "폴랄": "어근 반복형의 수동 — 푸알에 준함",
    "필펠": "어근 반복형 — 반복·지속",
    // 히브리 시상
    "완료": "이미 일어난 일로 봄(완결된 사건)",
    "미완료": "아직 끝나지 않은 일 — 진행·반복·미래",
    "분사": "진행·상태 — '~하는 중', '~하는 자'(명사처럼)",
    "청유": "권유·다짐 — '~하자', '~하리라'",
    "지시": "3인칭 명령 — '~하게 하라'",
    "부정사": "동사의 명사형 — '~하는 것', 목적·수단",
    "바브연속": "앞 사건에 이어짐 — 이야기 진행",
    "연계": "뒤 단어와 묶임 — '~의'",
    "절대": "독립형 — 강조를 위해 겹쳐 쓰기도 함",
    // 헬라 시제
    "현재": "계속·반복되는 행동",
    "미래": "앞으로 있을 일",
    "부정과거": "사건 자체를 하나로 봄(시점·완료 강조 아님)",
    "제2부정과거": "부정과거의 다른 형태 — 뜻은 같음",
    "과거완료": "과거 어느 시점에 이미 끝나 있던 일",
    // 태
    "능동": "주어가 행함",
    "중간": "주어 자신과 관련되게 행함",
    "수동": "주어가 당함",
    "중수동": "중간·수동 형태가 같음 — 문맥으로 구분",
    "디포넌트": "형태는 중간·수동, 뜻은 능동",
    // 법
    "직설": "사실 진술",
    "가정": "가능·조건·권유",
    "명령": "명령·요청",
    "기원": "바람·소원",
    "희구": "바람·소원",
    // 격
    "주격": "문장의 주어",
    "속격": "소유·기원·관계 — '~의'",
    "여격": "간접목적·수단·장소 — '~에게', '~로'",
    "대격": "직접목적 — '~을/를'",
    "호격": "부름 — '~여'",
    "연계형": "뒤 단어와 묶임 — '~의'",
    "절대형": "독립된 기본 형태",
    // 수
    "복수": "주어·대상이 둘 이상",
    "양수": "둘(쌍)을 가리킴"
  };
  var MORPH_CAVEAT = "문법은 문맥을 이기지 못합니다. 문맥에 따라 달라질 수 있습니다.";
  function senseHTML(rows) {
    var seen = {}, out = "";
    rows.forEach(function (r) {
      String(r[1]).split(/\s+/).forEach(function (term) {
        if (!term || seen[term] || !MORPH_SENSE[term]) return;
        seen[term] = 1;
        out += "<div class='sp-sensr'><b>" + esc(term) + "</b> — " + esc(MORPH_SENSE[term]) + "</div>";
      });
    });
    if (!out) return "";
    return "<div class='sp-sense'><div class='sp-senshd'>파싱의 뜻</div>" + out
      + "<div class='sp-cav'>" + esc(MORPH_CAVEAT) + "</div></div>";
  }
  function infoLoading() { $("#spISub").textContent = iSt.code || ""; $("#spIBody").innerHTML = "<div class='sp-iempty'>불러오는 중…</div>"; }

  // 원어(스트롱) 단어 클릭 — 같은 절 원전분해 토큰을 찾아 문법까지 통합
  function openLexInfo(code, word) {
    iSt = { code: code, word: word, ref: bookLabel() + " " + (chap + 1) + (st.sel ? ":" + st.sel : ""), tok: null, lex: null, tab: iSt.tab || "mean" };   // 보던 탭 유지
    infoLoading();
    ensureWj(function () {
      if (iSt.code !== code) return;
      var toks = (wjData && wjData.verses && wjData.verses[String(st.sel)]) || [];
      for (var i = 0; i < toks.length; i++) { if (toks[i].c === code) { iSt.tok = toks[i]; break; } }
      BV().lexGet(code, function (raw) { if (iSt.code !== code) return; iSt.lex = lexParse(raw); infoRender(); });
    });
  }
  // 원전분해 토큰 클릭
  function openWjInfo(v, i) {
    var toks = (wjData && wjData.verses && wjData.verses[String(v)]) || [], t = toks[i];
    if (!t) return;
    iSt = { code: t.c || null, word: t.w, ref: bookLabel() + " " + (chap + 1) + ":" + v, tok: t, lex: null, tab: iSt.tab || "mean" };   // 보던 탭 유지
    infoLoading();
    if (!t.c) { infoRender(); return; }
    BV().lexGet(t.c, function (raw) { if (iSt.tok !== t) return; iSt.lex = lexParse(raw); infoRender(); });
  }
  function infoRender() {
    var lx = iSt.lex, tok = iSt.tok, code = iSt.code;
    var isH = !!(code && code.charAt(0) === "H");
    $("#spISub").textContent = iSt.ref + (code ? " · " + code : "");
    var orig = (lx && lx.h) || (tok && tok.w) || iSt.word;
    var trans = (tok && tok.p) || (lx && lx.t) || "";
    var tabs = [["mean", "뜻"], ["gram", "문법"], ["dict", "사전"], ["occ", "용례"]];
    var h = "<div class='sp-ihead'><span class='sp-iorig'>" + esc(orig) + "</span>"
      + (trans ? "<span class='sp-itr'><b>" + esc(trans) + "</b></span>" : "") + "</div>"
      + (iSt.word && iSt.word !== orig ? "<div class='sp-iwd'>본문 <b>" + esc(iSt.word) + "</b></div>" : "<div class='sp-iwd'></div>")
      + "<div class='sp-itabs'>";
    tabs.forEach(function (t) { h += "<button class='sp-itab" + (t[0] === iSt.tab ? " on" : "") + "' data-it='" + t[0] + "'>" + t[1] + "</button>"; });
    h += "</div><div class='sp-itc' id='spIT'></div>";   // 헤더·탭은 고정, 내용만 스크롤
    var body = $("#spIBody");
    body.innerHTML = h;
    body.querySelector(".sp-itabs").onclick = function (e) {
      var b = e.target.closest ? e.target.closest(".sp-itab") : null; if (!b) return;
      iSt.tab = b.getAttribute("data-it"); infoRender();
    };
    infoTab(isH);
  }
  function tblHTML(rows) {
    if (!rows.length) return "";
    return "<div class='sp-itbl'>" + rows.map(function (r) {
      return "<div class='sp-itr2'><span class='sp-itk'>" + esc(r[0]) + "</span><span class='sp-itv'>" + r[1] + "</span></div>";
    }).join("") + "</div>";
  }
  function infoTab(isH) {
    var el = $("#spIT"); if (!el) return;
    var lx = iSt.lex, tok = iSt.tok, code = iSt.code;
    if (iSt.tab === "mean") {
      var rows = [];
      if (tok && tok.m && tok.m !== "_") rows.push(["이 구절", esc(tok.m)]);
      if (tok && tok.l) rows.push(["기본형", esc(tok.l)]);
      if (lx && lx.t) rows.push(["음역", esc(lx.t)]);
      if (code) rows.push(["스트롱", "<span class='sp-icode'>" + esc(code) + "</span>"]);
      el.innerHTML = (lx && lx.g ? "<div class='sp-idef'>" + esc(lx.g) + "</div>" : "")
        + tblHTML(rows)
        + (lx ? "" : "<div class='sp-iempty'>이 단어의 원어사전 정보가 없습니다.</div>");
      return;
    }
    if (iSt.tab === "gram") {
      if (!tok || !tok.g) { el.innerHTML = "<div class='sp-iempty'>이 단어의 문법 정보가 없습니다.<br>원전분해 데이터를 불러오면 표시됩니다.</div>"; return; }
      var morph = decodeMorph(tok.g, isH), rs = [];
      if (tok.l) rs.push(["기본형", esc(tok.l)]);
      morph.forEach(function (r) { rs.push([r[0], esc(r[1])]); });
      el.innerHTML = tblHTML(rs) + senseHTML(morph)
        + "<div class='sp-iocn' style='margin:9px 0 0'>파싱 원문 · " + esc(tok.g) + "</div>";
      return;
    }
    if (iSt.tab === "dict") {
      if (!lx || !lx.body) { el.innerHTML = "<div class='sp-iempty'>사전 해설이 없습니다.</div>"; return; }
      el.innerHTML = "<div class='sp-idict clip' id='spIDict'>" + lx.body + "</div><button class='sp-imore' id='spIMore'>&#9662; 해설 더 보기</button>";
      var mb = $("#spIMore");
      if (mb) mb.onclick = function () { var d = $("#spIDict"); var clip = d.classList.toggle("clip"); mb.innerHTML = clip ? "&#9662; 해설 더 보기" : "&#9652; 접기"; };
      return;
    }
    renderOcc(el);
  }

  /* ---------- 용례 (스트롱 역색인) ---------- */
  function flushIdx(ok) { var q = idxWait; idxWait = []; idxBusy = false; q.forEach(function (f) { f(ok); }); }
  function buildLexIdx(cb) {
    if (LEXIDX) { cb(true); return; }
    idxWait.push(cb);
    if (idxBusy) return;
    if (!BV().wonjeonAll) { flushIdx(false); return; }
    idxBusy = true;
    var idx = {};
    BV().wonjeonAll(function (rec) {
      var b = rec.book | 0, c = rec.chap | 0, vs = rec.verses || {};
      for (var v in vs) {
        var toks = vs[v] || [], key = b * 1000000 + c * 1000 + (+v);
        for (var i = 0; i < toks.length; i++) {
          var cd = toks[i].c; if (!cd) continue;
          var arr = idx[cd] || (idx[cd] = []);
          if (arr[arr.length - 1] !== key) arr.push(key);   // 같은 절 중복 제거
        }
      }
    }, function (ok) { LEXIDX = ok ? idx : null; flushIdx(ok); });
  }
  // 용례 본문 역본: 형광 표시를 위해 스트롱판(개역개정S) 우선
  function occVersion() {
    var av = (BV().versions ? BV().versions() : []) || [];
    if (av.indexOf("개역개정S") >= 0) return "개역개정S";
    for (var i = 0; i < av.length; i++) { if (/S$/.test(av[i])) return av[i]; }
    return st.cols[0] || BV().curVersion || "";
  }
  // 해당 스트롱 코드 조각만 형광 표시
  function occHTML(vtext, code) {
    var s = String(vtext || "");
    if (s.indexOf("<W") < 0) return esc(s);
    var re = /([^<]*)<W([HG]\d+[a-z]?)>/g, m, out = "", last = 0;
    while ((m = re.exec(s)) !== null) {
      if (m[2] === code) {
        var raw = m[1], lead = raw.match(/^\s*/)[0], tail = raw.match(/\s*$/)[0];
        var core = raw.slice(lead.length, raw.length - tail.length);
        out += esc(lead) + (core ? "<mark class='oc'>" + esc(core) + "</mark>" : "") + esc(tail);
      } else out += esc(m[1]);
      last = re.lastIndex;
    }
    if (last < s.length) out += esc(s.slice(last));
    return out;
  }
  function bnoToCur(cur, bno) {
    for (var i = 0; i < cur.length; i++) { if ((cur[i].no != null ? cur[i].no : i + 1) === bno) return i; }
    return -1;
  }
  function renderOcc(el) {
    var code = iSt.code;
    if (!code) { el.innerHTML = "<div class='sp-iempty'>스트롱 코드가 없어 용례를 찾을 수 없습니다.</div>"; return; }
    el.innerHTML = "<div class='sp-iocn'>용례 색인 준비 중…</div>";
    buildLexIdx(function (ok) {
      if (iSt.tab !== "occ" || iSt.code !== code) return;      // 그 사이 다른 단어·탭으로 이동
      if (!ok) { el.innerHTML = "<div class='sp-iempty'>용례를 보려면 <b>원전분해</b> 데이터가 필요합니다.<br>성경뷰어 옵션 → ＋불러오기로 먼저 임포트하세요.</div>"; return; }
      var keys = (LEXIDX && LEXIDX[code]) || [];
      if (!keys.length) { el.innerHTML = "<div class='sp-iocn'>이 단어의 용례를 찾지 못했습니다.</div>"; return; }
      var vname = occVersion();
      getData(vname, function (d) {
        if (iSt.tab !== "occ" || iSt.code !== code) return;
        var bs = (d && d.books) || [];
        if (!bs.length) { el.innerHTML = "<div class='sp-iempty'>용례 본문 역본을 불러오지 못했습니다.</div>"; return; }
        var map = {}; bs.forEach(function (bk, i) { map[bk.no != null ? bk.no : (i + 1)] = i; });
        var cur = books(), show = keys.slice(0, OCC_MAX);
        var h = "<div class='sp-iocn'>전체 <b>" + keys.length + "절</b>에 나옴"
          + (keys.length > show.length ? " · 처음 " + show.length + "절 표시" : "") + " · " + esc(vname) + "</div>";
        show.forEach(function (k) {
          var bno = Math.floor(k / 1000000), c = Math.floor((k % 1000000) / 1000), v = k % 1000;
          var bi = map[bno]; if (bi == null) return;
          var bk = bs[bi], chs = bk && bk.chapters;
          var vt = (chs && chs[c - 1] && chs[c - 1][v - 1]) || "";
          var ab = (bk && (bk.abbr || bk.name)) || bno;
          h += "<div class='sp-ocr' data-b='" + bnoToCur(cur, bno) + "' data-c='" + (c - 1) + "' data-v='" + v + "'>"
            + "<span class='sp-ocref'>" + esc(ab) + " " + c + ":" + v + "</span>"
            + "<span class='sp-octx'>" + occHTML(vt, code) + "</span></div>";
        });
        el.innerHTML = h;
        el.querySelectorAll(".sp-ocr").forEach(function (it) {
          it.onclick = function () { var b = +it.getAttribute("data-b"); if (b < 0) { toast("현재 번역본에 없는 책입니다"); return; } gotoPassage(b, +it.getAttribute("data-c"), +it.getAttribute("data-v")); };
        });
      });
    });
  }

  /* ---------- 탭 ---------- */
  function syncTabs() { root.querySelectorAll(".sp-tab").forEach(function (t) { t.classList.toggle("on", t.dataset.tab === st.tab); }); }
  function renderTab() {
    var b = $("#spTabBody"); var ref = bookFull() + " " + (chap + 1) + (st.sel ? ":" + st.sel : "");
    if (st.tab === "comm") {
      if (st.sel == null) { b.innerHTML = "<div class='sp-empty'>왼쪽에서 절을 선택하면<br>그 절의 주석이 여기로 <b>따라옵니다</b>.</div>"; return; }
      var names = (BV().commNames ? BV().commNames() : []) || [];
      if (!names.length) { b.innerHTML = "<div class='sp-empty'>불러온 주석이 없습니다.<br>성경뷰어 옵션에서 주석을 불러오세요.</div>"; return; }
      b.innerHTML = "<div class='sp-cref'>" + esc(ref) + "</div><div id='spCommOut'><div class='sp-empty'>불러오는 중…</div></div>";
      var out = $("#spCommOut"), acc = [], pend = names.length;
      names.forEach(function (nm) {
        BV().getComm(nm, book + 1, chap + 1, function (rec) {
          var blocks = (rec && rec.blocks) || []; var hit = blocks.filter(function (x) { return (+x.v) === st.sel; });
          if (hit.length) acc.push("<div class='sp-csrc'>" + esc(nm) + "</div><div class='sp-ctxt'>" + hit.map(function (x) { return x.html || ""; }).join("<br>") + "</div>");
          if (--pend === 0) out.innerHTML = acc.length ? acc.join("<div style='height:12px'></div>") : "<div class='sp-empty'>이 절에 대한 주석이 없습니다.</div>";
        });
      });
    } else if (st.tab === "xref") {
      b.innerHTML = "<div class='sp-empty'>상호참조는 본문의 각주·참조 데이터가 있을 때 표시됩니다.<br>(현재 번역본에 참조 정보가 없으면 비어 있습니다.)</div>";
    } else if (st.tab === "search") {
      var cur = (st._sv && st.cols.indexOf(st._sv) >= 0) ? st._sv : st.cols[0];
      var opts = st.cols.map(function (n) { return "<option value='" + esc(n) + "'" + (n === cur ? " selected" : "") + ">" + esc(n) + "</option>"; }).join("");
      var scv = st._scope || "all", g0 = GROUP_MAP[scv] || GROUP_MAP.all;
      var items = SGROUPS.map(function (g) { return "<div class='sp-ddit" + (g.key === scv ? " sel" : "") + "' data-k='" + g.key + "'><span class='nm'>" + esc(g.label) + "</span><span class='rg'>" + esc(g.hint) + "</span></div>"; }).join("");
      b.innerHTML = "<div class='sp-sbar'>"
        + "<select id='spSVer'>" + opts + "</select>"
        + "<div class='sp-dd' id='spScopeDD'><div class='sp-ddbtn' id='spScopeBtn'><span class='nm' id='spScopeNm'>" + esc(g0.label) + "</span><span class='rg' id='spScopeRg'>" + esc(g0.hint) + "</span><span class='car'>&#9662;</span></div><div class='sp-ddmenu' id='spScopeMenu' hidden>" + items + "</div></div>"
        + "<input id='spSRange' class='sp-sin2' placeholder='범위: 창, 시119, 창-신' value='" + esc(st._srange || "") + "'>"
        + "</div>"
        + "<div class='sp-sbar'>"
        + "<input id='spSIn' placeholder='검색 단어' value='" + esc(st._sq || "") + "'>"
        + "<button class='sp-cpgo' id='spSGo'>검색</button>"
        + "</div><div id='spSOut'></div>";
      var apply = function () { st._sv = $("#spSVer").value; st._sq = $("#spSIn").value; st._srange = $("#spSRange").value; save(); syncScopeUI(); };
      var run = function () { apply(); runSearch(); };
      $("#spSVer").onchange = apply;
      $("#spSRange").oninput = apply;
      $("#spSIn").oninput = apply;
      $("#spSIn").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); run(); } });
      $("#spSGo").onclick = run;
      var ddBtn = $("#spScopeBtn"), ddMenu = $("#spScopeMenu");
      ddBtn.onclick = function (e) { e.stopPropagation(); if ($("#spScopeDD").classList.contains("dis")) return; ddMenu.hidden = !ddMenu.hidden; };
      ddMenu.onclick = function (e) { e.stopPropagation(); var it = e.target.closest(".sp-ddit"); if (!it) return; st._scope = it.getAttribute("data-k"); var g = GROUP_MAP[st._scope] || GROUP_MAP.all; $("#spScopeNm").textContent = g.label; $("#spScopeRg").textContent = g.hint; ddMenu.querySelectorAll(".sp-ddit").forEach(function (x) { x.classList.toggle("sel", x === it); }); ddMenu.hidden = true; save(); };
      syncScopeUI(); runSearch(); $("#spSIn").focus();
    } else if (st.tab === "note") {
      if (st.sel == null) { b.innerHTML = "<div class='sp-empty'>절을 선택하면 그 절에 대한<br>개인 노트를 적을 수 있습니다.</div>"; return; }
      var key = book + "|" + chap + "|" + st.sel;
      b.innerHTML = "<div class='sp-nhd'><span class='r'>" + esc(ref) + " 노트</span><span class='sp-saved' id='spSaved'>저장됨 &#10003;</span></div><textarea class='sp-ta' id='spNote' placeholder='관찰·묵상·적용을 적어 두세요. 같은 기기에 저장됩니다.'>" + esc(st.notes[key] || "") + "</textarea>";
      var box = $("#spNote"), tag = $("#spSaved"), tmr;
      box.addEventListener("input", function () { if (box.value.trim()) st.notes[key] = box.value; else delete st.notes[key]; save(); renderGrid(); tag.classList.add("show"); clearTimeout(tmr); tmr = setTimeout(function () { tag.classList.remove("show"); }, 1200); });
    } else if (st.tab === "passage") {
      var rv = esc(st.cpRef || ""), cv = st.cpVer || st.cols[0];
      var vopts = st.cols.map(function (n) { return "<option value='" + esc(n) + "'" + (n === cv ? " selected" : "") + ">" + esc(n) + "</option>"; }).join("");
      b.innerHTML = "<div class='sp-cpwrap'>"
        + "<div class='sp-cprow'><span class='sp-cplab'>본문</span><select id='spCpVer' class='sp-cpsel'>" + vopts + "</select><input id='spCpRef' class='sp-cpin' placeholder='예: 창1:1~10' value='" + rv + "'><button class='sp-cpgo' id='spCpGo'>검색</button><button class='sp-mini sp-cpcopy' id='spCpCopy'>&#10696; 본문 복사</button></div>"
        + "<div class='sp-cprow'><span class='sp-cplab'>옵션</span><label class='sp-cpv'><input type='checkbox' id='spCpNums'" + (st.cpNums !== false ? " checked" : "") + ">절 번호 포함</label></div>"
        + "<textarea class='sp-ta sp-cpout' id='spCpOut' readonly placeholder='본문을 입력하고 검색을 누르면 결과가 나옵니다.'></textarea>"
        + "</div>";
      var go = function () { var txt = passageText(); if (!txt) { toast("본문 형식을 확인하세요 (예: 창1:1~10)"); return; } $("#spCpOut").value = txt; };
      $("#spCpRef").oninput = function () { st.cpRef = this.value; save(); };
      $("#spCpRef").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); go(); } });
      $("#spCpVer").onchange = function () { st.cpVer = this.value; save(); if ($("#spCpOut").value) go(); };
      $("#spCpNums").onchange = function () { st.cpNums = this.checked; save(); if ($("#spCpOut").value) go(); };
      $("#spCpGo").onclick = go;
      $("#spCpCopy").onclick = function () { var t = $("#spCpOut").value; if (!t) { toast("먼저 검색하세요"); return; } doCopy(t); };
      var init = passageText(); if (init) $("#spCpOut").value = init; // 재렌더(탭 전환·대조 토글) 시 검색 결과 복원. open에선 cpRef=""이라 빈 칸 유지
    }
  }
  // 단어검색 범위 그룹 (개신교 66권 순서, 인덱스 0~65)
  var SGROUPS = [
    { key: "all", label: "전체", hint: "창~계", r: [0, 65] },
    { key: "ot", label: "구약", hint: "창~말", r: [0, 38] },
    { key: "nt", label: "신약", hint: "마~계", r: [39, 65] },
    { key: "penta", label: "모세오경", hint: "창~신", r: [0, 4] },
    { key: "hist", label: "역사서", hint: "수~에", r: [5, 16] },
    { key: "poetry", label: "시가서", hint: "욥~아", r: [17, 21] },
    { key: "major", label: "대선지서", hint: "사~단", r: [22, 26] },
    { key: "minor", label: "소선지서", hint: "호~말", r: [27, 38] },
    { key: "gospel", label: "복음서", hint: "마~요", r: [39, 42] },
    { key: "acts", label: "사도행전", hint: "행", r: [43, 43] },
    { key: "paul", label: "바울서신", hint: "롬~몬", r: [44, 56] },
    { key: "general", label: "공동서신", hint: "히~유", r: [57, 64] },
    { key: "rev", label: "계시록", hint: "계", r: [65, 65] }
  ];
  var GROUP_MAP = {}; SGROUPS.forEach(function (g) { GROUP_MAP[g.key] = g; });
  function syncScopeUI() { var r = $("#spSRange"), dd = $("#spScopeDD"); if (!r || !dd) return; var dis = !!r.value.trim(); dd.classList.toggle("dis", dis); if (dis) { var m = $("#spScopeMenu"); if (m) m.hidden = true; } } // 직접 입력 있으면 범위 드롭다운 비활성
  var searchTimer = null; function scheduleSearch() { clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 160); }
  function parseScopeInput(raw) {                 // "창" / "창-신" / "시119" / "시119-121" / "시119:1~16"
    var s = (raw || "").replace(/\s+/g, ""); if (!s) return null;
    var bv = BV(); if (!bv || !bv.bible) return null; var data = bv.bible, m;
    if ((m = s.match(/^(\D+)[-~](\D+)$/))) { var b1 = findBook(data, m[1]), b2 = findBook(data, m[2]); if (b1 < 0 || b2 < 0) return null; return [{ bFrom: Math.min(b1, b2), bTo: Math.max(b1, b2) }]; }
    if ((m = s.match(/^(\D+)(\d+):(\d+)(?:[-~](\d+))?$/))) { var bb = findBook(data, m[1]); if (bb < 0) return null; var c = (+m[2]) - 1, vF = +m[3], vT = m[4] ? +m[4] : +m[3]; return [{ bFrom: bb, bTo: bb, cFrom: c, cTo: c, vFrom: Math.min(vF, vT), vTo: Math.max(vF, vT) }]; }
    if ((m = s.match(/^(\D+)(\d+)(?:[-~](\d+))?$/))) { var b3 = findBook(data, m[1]); if (b3 < 0) return null; var cF = (+m[2]) - 1, cT = m[3] ? (+m[3]) - 1 : cF; return [{ bFrom: b3, bTo: b3, cFrom: Math.min(cF, cT), cTo: Math.max(cF, cT) }]; }
    if ((m = s.match(/^(\D+)$/))) { var b4 = findBook(data, m[1]); if (b4 < 0) return null; return [{ bFrom: b4, bTo: b4 }]; }
    return null;
  }
  function runSearch() {
    var out = $("#spSOut"); if (!out) return;
    var nm = st._sv || st.cols[0], q = (st._sq || "").trim(), bs = books();
    var rangeRaw = (st._srange || "").trim(), segs, scopeLabel;
    if (rangeRaw) { segs = parseScopeInput(rangeRaw); scopeLabel = rangeRaw; }
    else { var g = GROUP_MAP[st._scope] || GROUP_MAP.all; segs = [{ bFrom: g.r[0], bTo: g.r[1] }]; scopeLabel = g.label + " (" + g.hint + ")"; }
    if (!q) { out.innerHTML = "<div class='sp-empty'>" + esc(nm) + "에서 검색할 단어를 입력하세요.<br><span style='color:#93a096'>범위: " + esc(scopeLabel) + "</span></div>"; return; }
    if (segs === null) { out.innerHTML = "<div class='sp-empty'>범위 형식을 확인하세요.<br>예: <b>창</b>(창세기 전체) · <b>시119</b> · <b>시119:1~16</b> · <b>창-신</b></div>"; return; }
    out.innerHTML = "<div class='sp-scount'>검색 중…</div>";
    getData(nm, function (d) {
      if (!d || !d.books) { out.innerHTML = "<div class='sp-empty'>역본 데이터를 불러오지 못했습니다.</div>"; return; }
      var ql = q.toLowerCase(), hits = [];
      for (var si = 0; si < segs.length; si++) {
        var seg = segs[si];
        for (var b = seg.bFrom; b <= seg.bTo; b++) {
          var bk = d.books[b]; if (!bk || !bk.chapters) continue;
          var cLo = seg.cFrom != null ? seg.cFrom : 0, cHi = seg.cTo != null ? Math.min(seg.cTo, bk.chapters.length - 1) : bk.chapters.length - 1;
          for (var c = cLo; c <= cHi; c++) {
            var vs = bk.chapters[c]; if (!vs) continue;
            var vLo = seg.vFrom != null ? seg.vFrom : 1, vHi = seg.vTo != null ? Math.min(seg.vTo, vs.length) : vs.length;
            for (var v = vLo; v <= vHi; v++) {
              var p = plain(vs[v - 1]); if (p && p.toLowerCase().indexOf(ql) >= 0) hits.push({ b: b, c: c, v: v, t: p });
            }
          }
        }
      }
      if (!hits.length) { out.innerHTML = "<div class='sp-scount'>‘" + esc(q) + "’ — " + esc(scopeLabel) + "에서 일치 없음</div>"; return; }
      var re = new RegExp("(" + q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig");
      var h = "<div class='sp-scount'>‘" + esc(q) + "’ · " + esc(nm) + " · " + esc(scopeLabel) + " · " + hits.length + "절</div>";
      hits.forEach(function (hh) {
        var ab = (bs[hh.b] && (bs[hh.b].abbr || bs[hh.b].name)) || (hh.b + 1);
        h += "<div class='sp-sres' data-b='" + hh.b + "' data-c='" + hh.c + "' data-v='" + hh.v + "'><div class='r'>" + esc(ab) + " " + (hh.c + 1) + ":" + hh.v + "</div><div class='t'>" + esc(hh.t).replace(re, "<mark class='q'>$1</mark>") + "</div></div>";
      });
      out.innerHTML = h;
      out.querySelectorAll(".sp-sres").forEach(function (it) { it.onclick = function () { gotoPassage(+it.dataset.b, +it.dataset.c, +it.dataset.v); }; });
    });
  }

  /* ---------- 본문복사 (참조 파싱) ---------- */
  function findBook(data, token) {
    var t = token.replace(/\s+/g, "");
    var bs = data.books || [];
    for (var i = 0; i < bs.length; i++) { var nm = (bs[i].name || "").replace(/\s+/g, ""), ab = (bs[i].abbr || "").replace(/\s+/g, ""); if (nm === t || ab === t) return i; }
    for (var j = 0; j < bs.length; j++) { var nm2 = (bs[j].name || "").replace(/\s+/g, ""); if (nm2.indexOf(t) === 0 || t.indexOf(nm2) === 0) return j; }
    return -1;
  }
  function parseRef(str) {
    var s = (str || "").trim(); if (!s) return null;
    // 책 장:절 [- [장:]절]  (예: 역대상4:1 / 역대상4:1-5 / 역대상4:1-5:3)
    var m = s.replace(/\s+/g, "").match(/^(.+?)(\d+):(\d+)(?:[-~–](?:(\d+):)?(\d+))?$/); if (!m) return null;
    var token = m[1], ch = +m[2], from = +m[3], ch2 = m[4] ? +m[4] : ch, to = m[5] ? +m[5] : from;
    if (ch2 < ch || (ch2 === ch && to < from)) { var x = ch; ch = ch2; ch2 = x; x = from; from = to; to = x; }
    return { token: token, chap: ch, from: from, chap2: ch2, to: to };
  }
  function passageText() {
    var p = parseRef(st.cpRef); if (!p) return "";
    var nm = st.cpVer || st.cols[0], d = dataCache[nm];
    if (!d) { getData(nm, function () { var o = $("#spCpOut"); if (o) { var t = passageText(); if (t) o.value = t; } }); }
    var nums = st.cpNums !== false;
    var bi = d ? findBook(d, p.token) : -1;
    var multi = p.chap2 !== p.chap;
    var range = multi ? p.chap + ":" + p.from + "-" + p.chap2 + ":" + p.to : p.chap + ":" + (p.from === p.to ? p.from : p.from + "-" + p.to);
    var label = (bi >= 0 ? (d.books[bi].abbr || d.books[bi].name) : p.token) + " " + range;
    var lines = [label], count = 0, MAX = 200;
    for (var c = p.chap; c <= p.chap2 && count < MAX; c++) {
      var chap = (bi >= 0 && d.books[bi].chapters[c - 1]) || null;
      var vFrom = c === p.chap ? p.from : 1;
      var vTo = c === p.chap2 ? p.to : (chap ? chap.length : 0);
      if (multi && lines.length > 1) lines.push("");                     // 장 경계 빈 줄
      if (multi) lines.push(c + "장");
      for (var v = vFrom; v <= vTo && count < MAX; v++, count++) {
        var txt = "(본문 없음)";
        if (chap) { try { var raw = chap[v - 1]; if (raw != null) txt = plain(raw); } catch (e) {} }
        lines.push((nums ? v + " " : "") + txt);
      }
    }
    return lines.join("\n");
  }
  function doCopy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(function () { toast("복사했습니다"); }, function () { fb(text); }); } else fb(text);
    function fb(t) { try { var ta = document.createElement("textarea"); ta.value = t; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta); toast("복사했습니다"); } catch (e) { toast("복사를 지원하지 않는 환경입니다"); } }
  }

  /* ---------- 토글·리사이저 ---------- */
  var CMP_COL_MIN = 361; // 열 1개 최소폭(360 + 우측 경계 1px)
  function applyWs() {
    var f = Math.max(.08, Math.min(.92, st.wsFrac || .58)), ws = $("#spWs"); if (!ws) return;
    if (st.mode === "cmp") {
      var n = (st.cmpCols && st.cmpCols.length) || 1;
      var need = n * CMP_COL_MIN;                        // 현재 열 전부를 담는 폭 = 대조창 최소 크기
      var avail = ws.clientWidth - 7; if (avail < 1) avail = need;
      var leftPx = Math.min(Math.max(need, Math.round(f * avail)), avail); // 최소폭 보장 + 화면 넘지 않게
      ws.style.gridTemplateColumns = leftPx + "px 7px 1fr"; // 오른쪽(주석)이 남은 폭 전부 채움 → 여백 없음
    } else {
      ws.style.gridTemplateColumns = "minmax(0," + f + "fr) 7px minmax(0," + (1 - f) + "fr)";
    }
  }
  function applyInfoH() { var pr = $("#spR"); var max = pr ? Math.max(160, pr.clientHeight - 150) : 460; $(".sp-info").style.height = Math.max(110, Math.min(max, st.infoH || 230)) + "px"; }
  function syncStudy() { $("#spStron").classList.toggle("on", st.stron); $("#spWjb").classList.toggle("on", st.wonjeon); root.classList.toggle("sp-stron", st.stron); }
  function codedOf(name) { return name + "S"; }          // 스트롱판 이름 규칙 (개역개정 → 개역개정S)
  function isCodedTwin(name, avail) { return /S$/.test(name) && avail.indexOf(name.slice(0, -1)) >= 0; }
  // 원어 켜기: 개역개정 있으면 개역개정S로 교체 / 없으면 맨 오른쪽에 개역개정S 추가.
  function stronEnable() {
    var avail = (BV().versions ? BV().versions() : []) || [];
    if (st.cols.some(function (c) { return isCodedTwin(c, avail); })) { st.stronAct = { mode: "none" }; return true; }
    var idx = -1;
    if (st.cols.indexOf("개역개정") >= 0 && avail.indexOf("개역개정S") >= 0) idx = st.cols.indexOf("개역개정");
    else { for (var i = 0; i < st.cols.length; i++) { if (avail.indexOf(codedOf(st.cols[i])) >= 0) { idx = i; break; } } }
    if (idx >= 0) { var plain = st.cols[idx]; st.cols[idx] = codedOf(plain); st.stronAct = { mode: "swap", plain: plain, coded: codedOf(plain) }; return true; }
    if (avail.indexOf("개역개정S") >= 0) {
      if (st.cols.length >= 5) { toast("역본이 5개라 개역개정S를 추가할 수 없습니다 · 하나 제거 후 다시 시도하세요"); return false; }
      st.cols.push("개역개정S"); st.stronAct = { mode: "add", coded: "개역개정S" }; return true;
    }
    toast("개역개정S가 이 기기에 없습니다 · 성경뷰어 번역본 선택 → ＋불러오기로 먼저 임포트하세요"); return false;
  }
  // 원어 끄기: 켤 때 한 일을 되돌림 (교체→평문 복귀 / 추가→제거). 사용자가 직접 넣은 열은 안 건드림.
  function stronDisable() {
    var a = st.stronAct || { mode: "none" };
    if (a.mode === "swap") { var i = st.cols.indexOf(a.coded); if (i >= 0) st.cols[i] = a.plain; }
    else if (a.mode === "add") { var j = st.cols.indexOf(a.coded); if (j >= 0) st.cols.splice(j, 1); }
    st.stronAct = null;
  }
  // 모드 전환/열기 시 원어 상태를 깨끗이 초기화 (par·cmp 교체 모두 되돌림)
  function resetStron() {
    if (st.stronAct) { try { stronDisable(); } catch (e) {} }
    if (st.cmpCols) {
      st.cmpCols.forEach(function (col) { if (col._plain) { col.v = col._plain; delete col._plain; } });
      st.cmpCols = st.cmpCols.filter(function (col) { return !col._added; });
    }
    st.stron = false;
  }
  function ensureWj(cb) {
    if (wjData && wjData.b === book + 1 && wjData.c === chap + 1) { cb(); return; }
    if (!BV().getWonjeon) { wjData = { b: book + 1, c: chap + 1, verses: {} }; cb(); return; }
    BV().getWonjeon(book + 1, chap + 1, function (rec) { wjData = { b: book + 1, c: chap + 1, verses: (rec && rec.verses) || {} }; cb(); });
  }

  function wire() {
    $("#spExit").onclick = close; $("#spExit2").onclick = close;
    $("#spStron").onclick = function () {
      if (st.mode === "cmp") {
        st.stron = !st.stron;
        var av = (BV().versions ? BV().versions() : []) || [];
        if (st.stron) {
          st.cmpCols.forEach(function (col) { var cd = codedOf(col.v); if (!/S$/.test(col.v) && av.indexOf(cd) >= 0) { col._plain = col.v; col.v = cd; } });
          var hasCoded = st.cmpCols.some(function (col) { return /S$/.test(col.v); });
          if (!hasCoded && av.indexOf("개역개정S") >= 0) { var r0 = st.cmpCols[0] || { b: book, c: chap }; st.cmpCols.push({ v: "개역개정S", b: r0.b, c: r0.c, _added: true }); }  // 개역개정 없으면 맨 오른쪽에 생성
        } else {
          st.cmpCols.forEach(function (col) { if (col._plain) { col.v = col._plain; delete col._plain; } });
          st.cmpCols = st.cmpCols.filter(function (col) { return !col._added; });  // 원어가 생성한 열 제거
        }
        save(); syncStudy(); renderCmp();
        if (st.stron) { var any = st.cmpCols.some(function (col) { return /S$/.test(col.v); }); toast(any ? "각 열의 단어를 누르면 원어 뜻이 아래 ‘정보’에 표시됩니다" : "이 기기에 개역개정S가 없어 원어를 표시할 수 없습니다"); }
        return;
      }
      if (!st.stron) {
        if (!stronEnable()) return;               // 개역개정S 없으면 토글 안 됨 (안내만)
        st.stron = true; save(); syncStudy(); renderVers(); renderGrid();
        toast("본문 단어를 누르면 오른쪽 아래 ‘정보’에 원어 뜻이 표시됩니다");
      } else {
        stronDisable();
        st.stron = false; save(); syncStudy(); renderVers(); renderGrid();
      }
    };
    $("#spWjb").onclick = function () { st.wonjeon = !st.wonjeon; save(); syncStudy(); if (st.wonjeon) ensureWj(renderGrid); else renderGrid(); };
    $("#spAddCol").onclick = function () {
      if (st.mode !== "cmp") return;
      if (st.cmpCols.length >= 5) { toast("최대 5열입니다"); return; }
      var last = st.cmpCols[st.cmpCols.length - 1] || { v: st.cols[0], b: book, c: chap };
      st.cmpCols.push({ v: last.v, b: last.b, c: last.c }); save(); renderCmp();
    };
    $("#spMode").onclick = function () {
      resetStron();
      st.mode = (st.mode === "cmp") ? "par" : "cmp"; save(); syncMode(); syncStudy();
      if (st.mode === "cmp") { ensureCmpCols(); renderCmp(); }
      else { renderNav(); if (st.wonjeon) ensureWj(renderGrid); else renderGrid(); }
      syncTabs(); renderTab();
    };
    $("#spIX").onclick = clearInfo;
    $("#spTabs").onclick = function (e) { var t = e.target.closest(".sp-tab"); if (!t) return; st.tab = t.dataset.tab; save(); syncTabs(); renderTab(); };
    document.addEventListener("click", function () { var m = root && root.querySelector(".sp-menu.open"); if (m) m.classList.remove("open"); var dm = root && root.querySelector(".sp-ddmenu"); if (dm && !dm.hidden) dm.hidden = true; });
    // 세로 경계
    (function () { var dv = $("#spDiv"), ws = $("#spWs"), dr = false;
      function mv(e) { if (!dr) return; var r = ws.getBoundingClientRect(); var cx = e.touches ? e.touches[0].clientX : e.clientX; st.wsFrac = Math.max(.08, Math.min(.92, (cx - r.left) / r.width)); applyWs(); if (e.cancelable) e.preventDefault(); }
      function up() { if (dr) { dr = false; save(); document.body.style.userSelect = ""; } }
      dv.addEventListener("mousedown", function () { dr = true; document.body.style.userSelect = "none"; });
      dv.addEventListener("touchstart", function () { dr = true; }, { passive: true });
      window.addEventListener("mousemove", mv); window.addEventListener("touchmove", mv, { passive: false });
      window.addEventListener("mouseup", up); window.addEventListener("touchend", up);
    })();
    // 가로 경계 (정보 높이)
    (function () { var hd = $("#spHDiv"), pr = $("#spR"), dr = false;
      function mv(e) { if (!dr) return; var r = pr.getBoundingClientRect(); var cy = e.touches ? e.touches[0].clientY : e.clientY; st.infoH = r.bottom - cy; applyInfoH(); if (e.cancelable) e.preventDefault(); }
      function up() { if (dr) { dr = false; save(); document.body.style.userSelect = ""; } }
      hd.addEventListener("mousedown", function () { dr = true; document.body.style.userSelect = "none"; });
      hd.addEventListener("touchstart", function () { dr = true; }, { passive: true });
      window.addEventListener("mousemove", mv); window.addEventListener("touchmove", mv, { passive: false });
      window.addEventListener("mouseup", up); window.addEventListener("touchend", up);
    })();
    // ESC 닫기
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && root && root.style.display !== "none") close(); });
  }

  /* ---------- open / close ---------- */
  function open() {
    var bv = BV();
    if (!bv) { alert("성경 데이터를 아직 불러오는 중입니다. 잠시 후 다시 시도해 주세요."); return; }
    if (!bv.bible) { alert("먼저 번역본을 불러와 성경을 연 뒤 설교준비를 사용하세요."); return; }
    if (!root) build();
    book = bv.curBook | 0; chap = bv.curChap | 0; baseVer = bv.curVersion || "";
    var avail = (bv.versions ? bv.versions() : []) || [];
    if (!st.cols || !st.cols.length) st.cols = [baseVer];
    // 사라진 역본 제거 + 중복 제거, 기준 역본(또는 그 스트롱판)이 없으면 앞에 추가
    st.cols = st.cols.filter(function (n, i, a) { return avail.indexOf(n) >= 0 && a.indexOf(n) === i; });
    if (st.cols.indexOf(baseVer) < 0 && st.cols.indexOf(codedOf(baseVer)) < 0 && avail.indexOf(baseVer) >= 0) st.cols.unshift(baseVer);
    if (!st.cols.length) st.cols = avail.slice(0, 1);
    if (!st.cpVer || st.cols.indexOf(st.cpVer) < 0) st.cpVer = st.cols[0];
    st.cpRef = "";   // 본문복사: 열 때마다 빈 칸으로 시작
    st._sq = ""; st._srange = ""; st._scope = "all";   // 단어검색: 열 때마다 빈 칸으로 시작(범위=전체)
    st.sel = null; wjData = null;

    document.body.style.overflow = "hidden";
    root.style.display = "flex";
    $("#spSub").textContent = bookFull() + " " + (chap + 1) + "장";
    dataCache = {};
    resetStron();
    applyWs(); applyInfoH(); syncStudy(); clearInfo(); renderVers(); renderNav(); syncMode();
    if (st.mode === "cmp") { ensureCmpCols(); renderCmp(); }
    else { if (st.wonjeon) ensureWj(renderGrid); else renderGrid(); }
    syncTabs(); renderTab();
  }
  function close() { if (root) root.style.display = "none"; document.body.style.overflow = ""; }

  window.SERMON = { open: open, close: close };
})();
