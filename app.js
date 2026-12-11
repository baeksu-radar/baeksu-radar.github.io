(function () {
  "use strict";

  var STORE_KEYS = {
    saved: "rewardradar.saved.v1",
    done: "rewardradar.done.v1",
    inviteDone: "radar.invite.done.v1",
    inviteLike: "radar.invite.like.v1",
    inviteView: "radar.invite.views.v1",
    routine: "radar.routine.v1",
    routineDone: "radar.routine.done.v1",
    visitDays: "radar.visit.days.v1",
    seenIds: "radar.seen.ids.v1",
    installDismiss: "radar.install.dismiss.v1"
  };

  /* 카드 앞에 붙는 경품 아이콘 — 경품 분류만 보고 고른다(데이터에 없는 값은 만들지 않음) */
  var PRIZE_EMOJI = {
    "커피·음료": "☕",
    "상품권·포인트": "💰",
    "편의점·간식": "🏪",
    "외식·치킨": "🍗",
    "식품·생활": "🧴",
    "전자기기": "📱",
    "뷰티·패션": "💄",
    "여행·공연": "🎟️",
    "굿즈·문화": "🎀",
    "기타": "🎁"
  };

  var PREVIEW_LIMIT = 8;

  /* 카테고리별 보기 그리드 — 참여 유형 아이콘(데이터에 없는 유형은 만들지 않는다) */
  var TYPE_EMOJI = {
    "댓글·SNS": "💬",
    "퀴즈·투표": "🧩",
    "설문": "📝",
    "응모·기타": "🎁",
    "유튜브·구독": "▶️",
    "가입·방문": "👤"
  };
  var TYPE_ORDER = ["댓글·SNS", "퀴즈·투표", "설문", "응모·기타", "유튜브·구독", "가입·방문"];

  var state = {
    closing: "all",
    type: "all",
    collapsed: true,
    prize: "all",
    loginOnly: false,
    flag: "all",
    sort: "deadline",
    q: "",
    saved: loadSet(STORE_KEYS.saved),
    done: loadSet(STORE_KEYS.done),
    inviteDone: loadSet(STORE_KEYS.inviteDone),
    inviteLike: loadSet(STORE_KEYS.inviteLike),
    routine: loadSet(STORE_KEYS.routine),
    routineDone: loadSet(STORE_KEYS.routineDone),
    views: loadMap(STORE_KEYS.inviteView),
    newOnly: false,
    dateKey: null,
    newIds: new Set()
  };

  var events = [];
  var meta = {};
  var affiliates = null;
  var invites = [];
  var lastFocus = null;
  var deferredPrompt = null;
  var retention = null;
  var SITE_URL = "https://baeksu-radar.github.io/";

  var el = {};
  ["todayLabel", "countAll", "heroWeek", "heroWinners", "heroWinnerNote", "heroDate",
   "countSub", "countCoffee", "countInvite", "countDone",
   "typeChips", "prizeChips", "loginChips", "eventList", "emptyState",
   "listCount", "myFilterNote", "myFilterText", "myFilterClear",
   "inviteList", "inviteChecked", "noticeText", "coupangHead", "coupangSub", "coupangLink",
   "coupangDisclosure", "progressDone", "progressSaved", "myBar", "myCaption",
   "footDate", "footQr", "footUrl", "toast",
   "openAllInvites", "sheet", "sheetBody", "sheetTitle", "sheetKicker",
   "goldbox", "goldboxList", "goldboxStamp", "goldboxNotice",
   "eventSearch", "eventSearchClear", "routineList", "routineEmpty", "routineProgress", "routineBar",
   "toolsToggle", "toolsPanel", "toolsState", "sortTabs",
   "streakDays", "streakNum", "streakSub", "streakWeek", "calSummary", "calDays", "icsDaily",
   "shareBtn", "newFilter", "newFilterCount", "dateFilterNote", "dateFilterText", "dateFilterClear",
   "installBanner", "installBtn", "installClose", "iosGuide", "channels", "channelList",
   "hotdealBanner", "hotdealTitle",
   "listSummary", "catGrid", "listMore", "listMoreNote",
   "listToggleTop", "listToggleTopLabel", "listToggleBottom", "listToggleBottomLabel"].forEach(function (id) {
    el[id] = document.getElementById(id);
  });

  /* ---------- storage ---------- */
  function loadSet(key) {
    try {
      var raw = localStorage.getItem(key);
      return new Set(raw ? JSON.parse(raw) : []);
    } catch (e) {
      return new Set();
    }
  }
  function loadMap(key) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }
  function saveSet(key, set) {
    try { localStorage.setItem(key, JSON.stringify(Array.from(set))); } catch (e) {}
  }
  function saveMap(key, map) {
    try { localStorage.setItem(key, JSON.stringify(map)); } catch (e) {}
  }

  /* ---------- date helpers (Asia/Seoul) ---------- */
  var kstFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit"
  });
  function kstKey(d) { return kstFmt.format(d); }
  function kstMidnight(key) { return Date.parse(key + "T00:00:00+09:00"); }
  function daysLeft(deadline) {
    var d = new Date(deadline);
    if (isNaN(d.getTime())) return null;
    return Math.round((kstMidnight(kstKey(d)) - kstMidnight(kstKey(new Date()))) / 86400000);
  }
  function ddayLabel(days) {
    if (days === null) return "";
    if (days < 0) return "마감";
    if (days === 0) return "오늘 마감";
    return "D-" + days;
  }
  function ddayClass(days) {
    if (days === null) return "";
    if (days <= 1) return "is-urgent";
    if (days > 7) return "is-far";
    return "";
  }
  function weekdayKR(d) { return ["일", "월", "화", "수", "목", "금", "토"][d.getDay()]; }
  function shortDate(iso) {
    if (!iso) return "";
    var d = new Date(iso.length <= 10 ? iso + "T00:00:00+09:00" : iso);
    if (isNaN(d.getTime())) return iso;
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return (d.getMonth() + 1) + "." + p(d.getDate());
  }
  function numKR(n) { return Number(n).toLocaleString("ko-KR"); }

  /* ---------- utils ---------- */
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function nl2br(s) { return esc(s).replace(/\n/g, "<br>"); }
  var toastTimer = null;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove("is-on"); }, 2400);
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);
  }
  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      ok ? resolve() : reject(new Error("copy failed"));
    });
  }

  /* ---------- QR (클라이언트 생성, 외부 API 없음) ---------- */
  function qrSvg(text, label) {
    if (typeof qrcode !== "function") return "";
    try {
      var q = qrcode(0, "M");
      q.addData(text);
      q.make();
      var n = q.getModuleCount();
      var d = "";
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
          if (q.isDark(r, c)) d += "M" + c + " " + r + "h1v1h-1z";
        }
      }
      var q4 = 4, span = n + q4 * 2;
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + (-q4) + " " + (-q4) + " " + span + " " + span +
        '" width="100%" height="100%" shape-rendering="crispEdges" role="img" aria-label="' +
        esc(label || "QR코드") + '"><rect x="' + (-q4) + '" y="' + (-q4) + '" width="' + span + '" height="' + span +
        '" fill="#ffffff"/><path d="' + d + '" fill="#1c1917"/></svg>';
    } catch (e) {
      return "";
    }
  }

  /* ---------- 재방문: 스트릭 · 캘린더 · 새 이벤트 · 공유 · 설치 ---------- */
  function readArr(key) {
    try {
      var raw = localStorage.getItem(key);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function writeArr(key, arr) {
    try { localStorage.setItem(key, JSON.stringify(arr)); } catch (e) {}
  }
  function shiftDayKey(key, n) {
    return kstKey(new Date(kstMidnight(key) + n * 86400000));
  }
  function fmtDateLabel(key) {
    var d = new Date(kstMidnight(key));
    return (d.getMonth() + 1) + "." + (d.getDate() < 10 ? "0" : "") + d.getDate();
  }
  function validDay(k) {
    return typeof k === "string" && /^\d{4}-\d{2}-\d{2}$/.test(k);
  }

  /* 방문한 날을 이 기기에만 남긴다(최근 120일) */
  function recordVisit() {
    var today = kstKey(new Date());
    var days = readArr(STORE_KEYS.visitDays).filter(validDay);
    if (days.indexOf(today) === -1) days.push(today);
    days.sort();
    days = days.slice(-120);
    writeArr(STORE_KEYS.visitDays, days);
    return days;
  }

  function streakFrom(days) {
    var set = {};
    days.forEach(function (k) { set[k] = true; });
    var today = kstKey(new Date());
    var streak = 0, cur = today;
    while (set[cur]) { streak++; cur = shiftDayKey(cur, -1); }
    var best = 0, run = 0, prev = null;
    days.slice().sort().forEach(function (k) {
      run = (prev && shiftDayKey(prev, 1) === k) ? run + 1 : 1;
      if (run > best) best = run;
      prev = k;
    });
    return { streak: streak, best: Math.max(best, streak) };
  }

  function renderStreak() {
    var days = readArr(STORE_KEYS.visitDays);
    var info = streakFrom(days);
    if (el.streakDays) el.streakDays.textContent = info.streak;
    if (el.streakNum) el.streakNum.textContent = info.streak;
    if (el.streakSub) {
      el.streakSub.textContent = info.streak <= 1
        ? "오늘 첫 출석! 내일 또 오면 2일째 · 최고 " + info.best + "일"
        : "오늘도 출석했어요 · 최고 " + info.best + "일";
    }
    if (el.streakWeek) {
      var today = kstKey(new Date());
      var set = {};
      days.forEach(function (k) { set[k] = true; });
      var html = "";
      for (var i = 6; i >= 0; i--) {
        var key = shiftDayKey(today, -i);
        var d = new Date(kstMidnight(key));
        html += '<span class="streak-dot' + (set[key] ? " is-on" : "") + (i === 0 ? " is-today" : "") +
          '" title="' + key + '"><b>' + weekdayKR(d) + "</b>" + fmtDateLabel(key) + "</span>";
      }
      el.streakWeek.innerHTML = html;
    }
  }

  /* 지난 방문에서 보지 못한 이벤트 = 오늘 새로 추가된 이벤트 (아이디 기준, 이 기기 한정) */
  function computeNewIds() {
    var stored = readArr(STORE_KEYS.seenIds);
    var prev = {};
    stored.forEach(function (id) { prev[id] = true; });
    var fresh = new Set();
    if (stored.length && events.length) {
      events.forEach(function (ev) { if (!prev[ev.id]) fresh.add(ev.id); });
      /* 아이디 체계가 통째로 바뀐 날은 '새 이벤트'로 보지 않는다 */
      if (fresh.size > events.length * 0.5) fresh = new Set();
    }
    writeArr(STORE_KEYS.seenIds, events.map(function (ev) { return ev.id; }));
    return fresh;
  }

  function deadlineCounts() {
    var byDate = {};
    events.forEach(function (ev) {
      var d = daysLeft(ev.deadline);
      if (d === null || d < 0) return;
      var key = kstKey(new Date(ev.deadline));
      byDate[key] = (byDate[key] || 0) + 1;
    });
    return byDate;
  }

  /* 마감 캘린더 — 오늘/내일/이번 주 8일을 날짜별 건수로 */
  function renderCalendar() {
    if (!el.calDays) return;
    var byDate = deadlineCounts();
    var today = kstKey(new Date());
    var todayN = 0, tomorrowN = 0, weekSum = 0, html = "";
    for (var i = 0; i < 8; i++) {
      var key = shiftDayKey(today, i);
      var n = byDate[key] || 0;
      if (i === 0) todayN = n;
      if (i === 1) tomorrowN = n;
      weekSum += n;
      var d = new Date(kstMidnight(key));
      var dow = i === 0 ? "오늘" : i === 1 ? "내일" : weekdayKR(d);
      html += '<button type="button" class="cal-day' + (i < 2 ? " is-soon" : "") +
        '" data-cal-date="' + key + '" aria-pressed="false" aria-label="' +
        fmtDateLabel(key) + " " + n + '건 마감">' +
        '<span class="cal-dow">' + esc(dow) + "</span>" +
        '<span class="cal-date">' + fmtDateLabel(key) + "</span>" +
        '<span class="cal-n">' + n + "건</span></button>";
    }
    el.calDays.innerHTML = html;
    if (el.calSummary) {
      el.calSummary.innerHTML = "오늘 마감 <b>" + numKR(todayN) + "</b>건 · 내일 마감 <b>" +
        numKR(tomorrowN) + "</b>건 · 이번 주(7일 내) <b>" + numKR(weekSum) + "</b>건";
    }
    el.calDays.querySelectorAll("[data-cal-date]").forEach(function (b) {
      b.addEventListener("click", function () {
        state.dateKey = state.dateKey === b.dataset.calDate ? null : b.dataset.calDate;
        expandList();
        renderList();
        if (state.dateKey) scrollToSection("list");
      });
    });
  }

  /* ---------- .ics 캘린더 파일 (표준 VCALENDAR, 외부 API 없음) ---------- */
  function icsEsc(s) {
    return String(s == null ? "" : s)
      .replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,")
      .replace(/\r?\n/g, "\\n");
  }
  /* RFC 5545 75바이트 줄바꿈 — 한글·이모지를 중간에서 자르지 않는다 */
  function icsFold(line) {
    var chars = Array.from(String(line == null ? "" : line));
    var out = [], buf = "", bytes = 0;
    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      var b = unescape(encodeURIComponent(ch)).length;
      if (bytes + b > 73) { out.push(buf); buf = " "; bytes = 1; }
      buf += ch; bytes += b;
    }
    out.push(buf);
    return out.join("\r\n");
  }
  function icsStamp(d) {
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + "T" +
      p(d.getUTCHours()) + p(d.getUTCMinutes()) + p(d.getUTCSeconds()) + "Z";
  }
  function icsLocal(key, hh, mm) {
    return key.replace(/-/g, "") + "T" + (hh < 10 ? "0" : "") + hh + (mm < 10 ? "0" : "") + mm + "00";
  }
  function icsHash(s) {
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }
  function icsTimezone() {
    return [
      "BEGIN:VTIMEZONE",
      "TZID:Asia/Seoul",
      "X-LIC-LOCATION:Asia/Seoul",
      "BEGIN:STANDARD",
      "TZOFFSETFROM:+0900",
      "TZOFFSETTO:+0900",
      "TZNAME:KST",
      "DTSTART:19700101T000000",
      "END:STANDARD",
      "END:VTIMEZONE"
    ];
  }

  /* 매일 오전 8시 5분 체크 루틴 */
  function dailyIcsText() {
    var now = new Date();
    var today = kstKey(now);
    var start = today;
    if (now.getTime() > Date.parse(today + "T08:05:00+09:00")) start = shiftDayKey(today, 1);
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Baeksu Radar//Daily Check//KO",
      "CALSCALE:GREGORIAN", "METHOD:PUBLISH"].concat(icsTimezone());
    lines.push("BEGIN:VEVENT");
    lines.push("UID:daily-check@baeksu-radar.github.io");
    lines.push("DTSTAMP:" + icsStamp(now));
    lines.push("DTSTART;TZID=Asia/Seoul:" + icsLocal(start, 8, 5));
    lines.push("DTEND;TZID=Asia/Seoul:" + icsLocal(start, 8, 20));
    lines.push("RRULE:FREQ=DAILY;BYHOUR=8;BYMINUTE=5");
    lines.push("SUMMARY:" + icsEsc("🔥 쌀먹 레이더 오늘의 기프티콘 체크"));
    lines.push("DESCRIPTION:" + icsEsc("마감 전 기프티콘·설문·앱테크 이벤트를 확인하는 시간입니다.\n" + SITE_URL));
    lines.push("URL:" + SITE_URL);
    lines.push("BEGIN:VALARM");
    lines.push("TRIGGER:PT0M");
    lines.push("ACTION:DISPLAY");
    lines.push("DESCRIPTION:" + icsEsc("쌀먹 레이더 — 오늘 새 이벤트 확인"));
    lines.push("END:VALARM");
    lines.push("END:VEVENT");
    lines.push("END:VCALENDAR");
    return lines.map(icsFold).join("\r\n") + "\r\n";
  }

  /* 이벤트 마감일 당일 오전 9시 알림 */
  function eventIcsText(ev) {
    var now = new Date();
    var key = kstKey(new Date(ev.deadline));
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Baeksu Radar//Deadline//KO",
      "CALSCALE:GREGORIAN", "METHOD:PUBLISH"].concat(icsTimezone());
    lines.push("BEGIN:VEVENT");
    lines.push("UID:deadline-" + icsHash(ev.id) + "@baeksu-radar.github.io");
    lines.push("DTSTAMP:" + icsStamp(now));
    lines.push("DTSTART;TZID=Asia/Seoul:" + icsLocal(key, 9, 0));
    lines.push("DTEND;TZID=Asia/Seoul:" + icsLocal(key, 9, 15));
    lines.push("SUMMARY:" + icsEsc("⏰ 오늘 마감 — " + ev.title));
    lines.push("DESCRIPTION:" + icsEsc("마감 " + ev.deadlineLabel + " " + ev.deadline.slice(11, 16) +
      "\n참여: " + ev.joinType + " · " + (ev.channel || "원문 페이지") +
      "\n원본: " + ev.url + "\n사이트: " + SITE_URL));
    lines.push("URL:" + ev.url);
    lines.push("BEGIN:VALARM");
    lines.push("TRIGGER:PT0M");
    lines.push("ACTION:DISPLAY");
    lines.push("DESCRIPTION:" + icsEsc("오늘 마감: " + ev.title));
    lines.push("END:VALARM");
    lines.push("END:VEVENT");
    lines.push("END:VCALENDAR");
    return lines.map(icsFold).join("\r\n") + "\r\n";
  }

  function downloadText(name, mime, text) {
    try {
      var blob = new Blob([text], { type: mime + ";charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        URL.revokeObjectURL(url);
        if (a.parentNode) a.parentNode.removeChild(a);
      }, 1500);
      return true;
    } catch (e) { return false; }
  }

  /* ---------- 공유 (Web Share → 미지원이면 복사) ---------- */
  function shareSite() {
    var text = "마감 전 기프티콘·설문·앱테크 이벤트 " + numKR(events.length) + "건 — 매일 오전 8시 갱신";
    if (navigator.share) {
      try {
        navigator.share({ title: "백수 생존 쌀먹 레이더", text: text, url: SITE_URL }).catch(function () {});
        return;
      } catch (e) { /* 아래 복사로 */ }
    }
    copyText(text + "\n" + SITE_URL).then(function () {
      toast("공유 문구와 링크를 복사했어요 · 붙여넣기만 하세요");
    }).catch(function () {
      toast("링크를 복사하지 못했어요. 주소창의 주소를 복사해 주세요.");
    });
  }

  /* ---------- 홈 화면에 추가(PWA) ---------- */
  function isStandalone() {
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true;
  }
  function isIOS() {
    var ua = navigator.userAgent || "";
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }
  function installDismissed() {
    try {
      var t = Number(localStorage.getItem(STORE_KEYS.installDismiss) || 0);
      return t > 0 && Date.now() - t < 7 * 86400000;
    } catch (e) { return false; }
  }
  function setInstallMode(mode) {
    if (!el.installBanner) return;
    el.installBanner.dataset.mode = mode;
    if (el.installBtn) el.installBtn.textContent = mode === "ios" ? "설치 방법 보기" : "홈 화면에 추가";
    var sub = el.installBanner.querySelector(".install-sub");
    if (sub) sub.textContent = mode === "ios"
      ? "사파리 공유 ↗ → 홈 화면에 추가를 누르면 끝"
      : "설치하면 앱처럼 전체 화면으로 열려요";
  }
  function showInstallBanner(mode) {
    if (!el.installBanner || isStandalone() || installDismissed()) return;
    setInstallMode(mode || "android");
    el.installBanner.hidden = false;
  }
  function hideInstallBanner() { if (el.installBanner) el.installBanner.hidden = true; }

  function registerSW() {
    if (!("serviceWorker" in navigator)) return;
    try { navigator.serviceWorker.register("sw.js").catch(function () {}); } catch (e) {}
  }

  /* 알림방 슬롯 — 링크가 하나도 없으면 섹션을 아예 그리지 않는다(빈 자리 금지) */
  function renderChannels(data) {
    retention = data;
    if (!el.channels || !el.channelList) return;
    var ch = (data && data.channels) || {};
    var order = ["telegram", "kakao", "instagram"];
    var keys = order.concat(Object.keys(ch).filter(function (k) { return order.indexOf(k) === -1; }));
    var live = keys.filter(function (k) {
      return ch[k] && typeof ch[k].url === "string" && /^https?:\/\//.test(ch[k].url);
    }).filter(function (k, i, arr) { return arr.indexOf(k) === i; });
    if (!live.length) {
      el.channelList.innerHTML = "";
      el.channels.hidden = true;
      if (el.hotdealBanner) el.hotdealBanner.hidden = true;
      return;
    }
    var icons = { telegram: "✈️", kakao: "💬", instagram: "📸" };
    el.channelList.innerHTML = live.map(function (k) {
      return '<a class="channel-link" href="' + esc(ch[k].url) + '" target="_blank" rel="noopener">' +
        '<span aria-hidden="true">' + (icons[k] || "🔔") + "</span>" +
        esc(ch[k].label || k) + "</a>";
    }).join("");
    el.channels.hidden = false;

    /* 상단 재방문 배너 — 카카오 오픈채팅을 먼저, 없으면 첫 번째 등록 방 */
    var pick = live.indexOf("kakao") !== -1 ? "kakao" : live[0];
    if (el.hotdealBanner && pick) {
      el.hotdealBanner.href = ch[pick].url;
      if (el.hotdealTitle) el.hotdealTitle.textContent = (ch[pick].label || "알림방") + " 입장";
      el.hotdealBanner.hidden = false;
    }
  }

  function wireRetention() {
    if (el.shareBtn) el.shareBtn.addEventListener("click", shareSite);
    if (el.dateFilterClear) el.dateFilterClear.addEventListener("click", function () {
      state.dateKey = null;
      renderList();
    });
    if (el.newFilter) el.newFilter.addEventListener("click", function () {
      state.newOnly = !state.newOnly;
      expandList();
      renderList();
    });
    if (el.icsDaily) el.icsDaily.addEventListener("click", function () {
      var ok = downloadText("baeksu-radar-daily-check.ics", "text/calendar", dailyIcsText());
      toast(ok ? "캘린더 파일을 내려받았어요 — 열면 매일 8시 체크가 등록됩니다"
        : "캘린더 파일을 만들지 못했어요");
    });

    window.addEventListener("beforeinstallprompt", function (e) {
      e.preventDefault();
      deferredPrompt = e;
      showInstallBanner("android");
    });
    window.addEventListener("appinstalled", function () {
      deferredPrompt = null;
      hideInstallBanner();
      toast("홈 화면에 추가됐어요 · 매일 8시에 만나요");
    });
    if (el.installBtn) el.installBtn.addEventListener("click", function () {
      if (deferredPrompt && deferredPrompt.prompt) {
        var prompt = deferredPrompt;
        deferredPrompt = null;
        prompt.prompt();
        var choice = prompt.userChoice;
        if (choice && choice.then) {
          choice.then(function (res) {
            hideInstallBanner();
            if (res && res.outcome === "accepted") toast("홈 화면에 추가했어요");
          }).catch(function () { hideInstallBanner(); });
        } else {
          hideInstallBanner();
        }
        return;
      }
      if (isIOS()) {
        if (el.iosGuide) el.iosGuide.hidden = false;
      } else {
        toast("브라우저 메뉴(⋮)에서 ‘홈 화면에 추가’를 선택해 주세요");
      }
    });
    if (el.installClose) el.installClose.addEventListener("click", function () {
      hideInstallBanner();
      try { localStorage.setItem(STORE_KEYS.installDismiss, String(Date.now())); } catch (e) {}
    });
    if (el.iosGuide) {
      el.iosGuide.addEventListener("click", function (e) {
        if (e.target.closest("[data-close-ios]")) el.iosGuide.hidden = true;
      });
    }
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && el.iosGuide && !el.iosGuide.hidden) el.iosGuide.hidden = true;
    });

    if (isIOS() && !isStandalone()) showInstallBanner("ios");
  }

  /* ---------- data ---------- */
  function load() {
    return Promise.all([
      fetch("events.json", { cache: "no-store" }).then(function (r) {
        if (!r.ok) throw new Error("events.json " + r.status);
        return r.json();
      }),
      fetch("affiliates.json", { cache: "no-store" }).then(function (r) {
        if (!r.ok) throw new Error("affiliates.json " + r.status);
        return r.json();
      }).catch(function () { return null; }),
      fetch("goldbox.json", { cache: "no-store" }).then(function (r) {
        if (!r.ok) throw new Error("goldbox.json " + r.status);
        return r.json();
      }).catch(function () { return null; }),
      fetch("retention.json", { cache: "no-store" }).then(function (r) {
        if (!r.ok) throw new Error("retention.json " + r.status);
        return r.json();
      }).catch(function () { return null; })
    ]);
  }

  function boot() {
    var now = new Date();
    el.todayLabel.textContent = shortDate(kstKey(now)) + " " + weekdayKR(now);

    load().then(function (res) {
      var data = res[0];
      meta = {
        updatedAt: data.updatedAt,
        notice: data.notice,
        referenceDate: data.referenceDate || kstKey(now)
      };
      events = (data.events || []).filter(function (ev) {
        var d = daysLeft(ev.deadline);
        return d !== null && d >= 0;
      });
      el.heroDate.textContent = meta.referenceDate;
      if (el.footDate) el.footDate.textContent = meta.referenceDate;

      state.newIds = computeNewIds();
      recordVisit();
      renderStreak();
      renderCalendar();

      renderSummary();
      renderChips();
      renderCategoryGrid();
      renderNotice();
      renderList();
      renderAffiliates(res[1]);
      renderGoldbox(res[2]);
      if (res[1] && res[1].coupang) renderCoupang(res[1].coupang);
      renderFootQr();
      renderChannels(res[3]);
      registerSW();
    }).catch(function (err) {
      el.heroWinnerNote.textContent = "불러오기 실패";
      el.listCount.textContent = "0건";
      el.noticeText.textContent = "events.json 을 읽지 못했습니다(" + err.message +
        "). 파일을 직접 열었다면 로컬 서버로 열어 주세요: python3 -m http.server";
      el.emptyState.hidden = false;
      el.emptyState.textContent = "이벤트 데이터를 불러오지 못했습니다.";
    });

    wireStatic();
    wireRetention();
  }

  function wireStatic() {
    [el.listToggleTop, el.listToggleBottom].forEach(function (btn) {
      if (!btn) return;
      btn.addEventListener("click", function () { setCollapsed(!state.collapsed); });
    });
    if (el.toolsToggle && el.toolsPanel) {
      el.toolsToggle.addEventListener("click", function () {
        var open = el.toolsToggle.getAttribute("aria-expanded") === "true";
        el.toolsToggle.setAttribute("aria-expanded", String(!open));
        el.toolsPanel.hidden = open;
      });
      var mqDesktopTools = window.matchMedia("(min-width: 768px)");
      var syncTools = function () {
        if (mqDesktopTools.matches) {
          el.toolsPanel.hidden = false;
          el.toolsToggle.setAttribute("aria-expanded", "true");
        }
      };
      syncTools();
      if (mqDesktopTools.addEventListener) mqDesktopTools.addEventListener("change", syncTools);
    }
    document.querySelectorAll(".seg").forEach(function (btn) {
      btn.addEventListener("click", function () {
        applyFilter({ closing: btn.dataset.closing });
        collapseToolsOnMobile();
      });
    });
    document.querySelectorAll(".sorttab").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.sort = btn.dataset.sort;
        renderList();
      });
    });
    el.eventSearch.addEventListener("input", function () {
      state.q = el.eventSearch.value.trim();
      el.eventSearchClear.hidden = !state.q;
      if (state.q) expandList();
      renderList();
    });
    el.eventSearchClear.addEventListener("click", function () {
      el.eventSearch.value = "";
      state.q = "";
      el.eventSearchClear.hidden = true;
      renderList();
      el.eventSearch.focus();
    });
    el.myFilterClear.addEventListener("click", function () { setFlag("all"); });
    document.querySelectorAll(".my-stat").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setFlag(state.flag === btn.dataset.flag ? "all" : btn.dataset.flag);
      });
    });
    document.querySelectorAll("[data-quick]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var kind = btn.dataset.quick;
        if (kind === "week") {
          applyFilter({ closing: "week", type: "all", prize: "all", flag: "all", loginOnly: false });
          scrollToSection("list");
        } else if (kind === "coffee") {
          applyFilter({ closing: "all", type: "all", prize: "커피·음료", flag: "all", loginOnly: false });
          scrollToSection("list");
        } else if (kind === "affiliate") {
          scrollToSection("affiliate");
        } else if (kind === "my") {
          scrollToSection("my");
        }
      });
    });

    if (el.openAllInvites) el.openAllInvites.addEventListener("click", function () { openSheet("list"); });
    el.sheet.addEventListener("click", function (e) {
      if (e.target.closest("[data-close-sheet]")) closeSheet();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !el.sheet.hidden) closeSheet();
    });
  }

  function scrollToSection(id) {
    var node = document.getElementById(id);
    if (!node) return;
    var top = node.getBoundingClientRect().top + window.pageYOffset - 64;
    window.scrollTo({ top: top, behavior: "smooth" });
  }

  function applyFilter(patch) {
    Object.keys(patch).forEach(function (k) { state[k] = patch[k]; });
    expandList();
    syncFilterUI();
    renderList();
  }

  function setFlag(flag) {
    state.flag = flag;
    expandList();
    syncFilterUI();
    renderList();
  }

  function syncFilterUI() {
    document.querySelectorAll(".seg").forEach(function (b) {
      var on = b.dataset.closing === state.closing;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", String(on));
    });
    document.querySelectorAll(".sorttab").forEach(function (b) {
      var on = b.dataset.sort === state.sort;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", String(on));
    });
    markChips(el.typeChips, state.type);
    markChips(el.prizeChips, state.prize);
    document.querySelectorAll(".my-stat").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.flag === state.flag));
    });
    var on = state.flag !== "all";
    syncCatActive();
    el.myFilterNote.hidden = !on;
    if (on) {
      el.myFilterText.textContent = state.flag === "saved" ? "찜한 이벤트만 보는 중" : "참여완료한 이벤트만 보는 중";
    }
    document.querySelectorAll(".cal-day").forEach(function (b) {
      var picked = b.dataset.calDate === state.dateKey;
      b.classList.toggle("is-on", picked);
      b.setAttribute("aria-pressed", String(picked));
    });
    if (el.dateFilterNote) {
      el.dateFilterNote.hidden = !state.dateKey;
      if (state.dateKey) {
        el.dateFilterText.textContent = fmtDateLabel(state.dateKey) + "(" +
          weekdayKR(new Date(kstMidnight(state.dateKey))) + ") 마감만 보는 중";
      }
    }
  }

  /* ---------- summary ---------- */
  function renderSummary() {
    var week = 0, coffee = 0, winnerSum = 0, withWinners = 0, missing = 0;
    events.forEach(function (ev) {
      var d = daysLeft(ev.deadline);
      if (d >= 0 && d <= 7) week++;
      if (ev.prizeCategory === "커피·음료") coffee++;
      if (typeof ev.winners === "number") { winnerSum += ev.winners; withWinners++; }
      else missing++;
    });
    el.countAll.textContent = numKR(events.length);
    el.heroWeek.textContent = week;
    el.countSub.textContent = week;
    el.countCoffee.textContent = coffee;
    el.heroWinners.textContent = numKR(winnerSum);
    el.heroWinnerNote.textContent = withWinners + "건 합계" + (missing ? " · 미표기 " + missing + "건" : "");
    updateMy();
  }

  function updateMy() {
    var total = events.length || 0;
    var done = state.done.size;
    el.progressDone.textContent = done + "건";
    el.progressSaved.textContent = state.saved.size + "건";
    el.countDone.textContent = done;
    var raw = total ? Math.min(100, (done / total) * 100) : 0;
    var pct = raw > 0 && raw < 1 ? Math.max(0.1, Math.round(raw * 10) / 10) : Math.round(raw);
    el.myBar.style.width = pct + "%";
    el.myCaption.textContent = total + "건 중 " + done + "건 완료 · " + (pct % 1 ? pct.toFixed(1) : pct) + "%";
  }

  /* ---------- chips ---------- */
  function counts() {
    var byType = {}, byPrize = {};
    events.forEach(function (ev) {
      byType[ev.joinType] = (byType[ev.joinType] || 0) + 1;
      byPrize[ev.prizeCategory] = (byPrize[ev.prizeCategory] || 0) + 1;
    });
    return { type: byType, prize: byPrize };
  }

  function renderChips() {
    var c = counts();
    var typeOrder = ["설문", "퀴즈·투표", "댓글·SNS", "유튜브·구독", "가입·방문", "응모·기타", "앱테크"];
    var prizeOrder = ["커피·음료", "상품권·포인트", "편의점·간식", "외식·치킨", "식품·생활", "전자기기",
                      "뷰티·패션", "여행·공연", "굿즈·문화", "기타"];

    el.typeChips.innerHTML = chipHTML("type", "전체", events.length) +
      typeOrder.filter(function (t) { return c.type[t]; })
        .map(function (t) { return chipHTML("type", t, c.type[t]); }).join("");

    el.prizeChips.innerHTML = chipHTML("prize", "전체", events.length) +
      prizeOrder.filter(function (p) { return c.prize[p]; })
        .map(function (p) { return chipHTML("prize", p, c.prize[p]); }).join("");

    el.typeChips.querySelectorAll(".chip-btn").forEach(function (b) {
      b.addEventListener("click", function () { applyFilter({ type: b.dataset.value }); collapseToolsOnMobile(); });
    });
    el.prizeChips.querySelectorAll(".chip-btn").forEach(function (b) {
      b.addEventListener("click", function () { applyFilter({ prize: b.dataset.value }); collapseToolsOnMobile(); });
    });
    markChips(el.typeChips, state.type);
    markChips(el.prizeChips, state.prize);
  }
  function chipHTML(group, value, count) {
    var dataValue = value === "전체" ? "all" : value;
    var on = (group === "type" ? state.type : state.prize) === dataValue;
    return '<button type="button" class="chip-btn' + (on ? " is-on" : "") +
      '" data-group="' + group + '" data-value="' + esc(dataValue) + '" aria-pressed="' + on + '">' +
      esc(value) + '<span class="n">' + count + "</span></button>";
  }
  function markChips(container, active) {
    if (!container) return;
    container.querySelectorAll(".chip-btn").forEach(function (b) {
      var on = b.dataset.value === active;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", String(on));
    });
  }

  /* ---------- list ---------- */
  function filtered() {
    var q = state.q.toLowerCase();
    var list = events.filter(function (ev) {
      var d = daysLeft(ev.deadline);
      if (state.closing === "week" && !(d >= 0 && d <= 7)) return false;
      if (state.type !== "all" && ev.joinType !== state.type) return false;
      if (state.prize !== "all" && ev.prizeCategory !== state.prize) return false;
      if (state.loginOnly && ev.login !== false) return false;
      if (state.newOnly && !state.newIds.has(ev.id)) return false;
      if (state.dateKey && kstKey(new Date(ev.deadline)) !== state.dateKey) return false;
      if (state.flag === "saved" && !state.saved.has(ev.id)) return false;
      if (state.flag === "done" && !state.done.has(ev.id)) return false;
      if (q) {
        var hay = [ev.title, ev.host, ev.prizeTag, ev.joinType, ev.channel,
          (ev.prizes || []).join(" "), ev.notes || ""].join(" ").toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
    list.sort(function (a, b) {
      if (state.sort === "winners") {
        var wa = a.winners == null ? -1 : a.winners;
        var wb = b.winners == null ? -1 : b.winners;
        if (wb !== wa) return wb - wa;
      }
      if (state.sort === "time") {
        var ma = a.minutes == null ? 999 : a.minutes;
        var mb = b.minutes == null ? 999 : b.minutes;
        if (ma !== mb) return ma - mb;
      }
      return new Date(a.deadline) - new Date(b.deadline);
    });
    return list;
  }

  function renderToolsState() {
    if (!el.toolsState) return;
    var parts = [];
    if (state.closing === "week") parts.push("이번 주");
    if (state.type !== "all") parts.push(state.type);
    if (state.prize !== "all") parts.push(state.prize);
    if (state.loginOnly) parts.push("로그인 없이");
    if (state.flag === "saved") parts.push("찜만");
    if (state.flag === "done") parts.push("참여완료만");
    if (state.q) parts.push("'" + state.q + "'");
    el.toolsState.textContent = parts.length ? parts.join(" · ") : "전체";
    el.toolsState.classList.toggle("is-all", !parts.length);
  }

  function collapseToolsOnMobile() {
    if (!el.toolsPanel || el.toolsPanel.hidden) return;
    if (window.matchMedia("(min-width: 768px)").matches) return;
    el.toolsPanel.hidden = true;
    el.toolsToggle.setAttribute("aria-expanded", "false");
  }

  function renderLoginChip() {
    if (!el.loginChips) return;
    var n = events.filter(function (ev) { return ev.login === false; }).length;
    var on = state.loginOnly;
    el.loginChips.innerHTML = '<button type="button" class="chip-btn login-chip' + (on ? " is-on" : "") +
      '" data-login="open" aria-pressed="' + on + '">로그인 없이 참여<span class="n">' + n + "</span></button>";
    el.loginChips.querySelector(".chip-btn").addEventListener("click", function () {
      applyFilter({ loginOnly: !state.loginOnly });
      collapseToolsOnMobile();
    });
  }

  /* ---------- 카테고리별 보기 그리드 (접힌 홈) ---------- */
  function renderCategoryGrid() {
    if (!el.catGrid) return;
    var c = counts();
    var types = TYPE_ORDER.filter(function (t) { return c.type[t]; })
      .sort(function (a, b) { return c.type[b] - c.type[a]; });
    var html = types.map(function (t) {
      return '<button type="button" class="cat-card" data-cat-type="' + esc(t) + '" aria-pressed="false">' +
        '<span class="cat-ico" aria-hidden="true">' + (TYPE_EMOJI[t] || "🎁") + "</span>" +
        '<span class="cat-copy"><b>' + esc(t) + "</b><span>" + numKR(c.type[t]) + "건</span></span>" +
      "</button>";
    }).join("");
    var nLogin = events.filter(function (ev) { return ev.login === false; }).length;
    html += '<button type="button" class="cat-card is-login" data-cat-login="1" aria-pressed="false">' +
      '<span class="cat-ico" aria-hidden="true">🔓</span>' +
      '<span class="cat-copy"><b>로그인 없이</b><span>' + numKR(nLogin) + "건</span></span></button>";
    el.catGrid.innerHTML = html;

    el.catGrid.querySelectorAll("[data-cat-type]").forEach(function (b) {
      b.addEventListener("click", function () {
        var t = b.dataset.catType;
        applyFilter({ type: state.type === t ? "all" : t });
        scrollToSection("list");
      });
    });
    var loginBtn = el.catGrid.querySelector("[data-cat-login]");
    if (loginBtn) {
      loginBtn.addEventListener("click", function () {
        applyFilter({ loginOnly: !state.loginOnly });
        scrollToSection("list");
      });
    }
    syncCatActive();
  }

  function syncCatActive() {
    if (!el.catGrid) return;
    el.catGrid.querySelectorAll("[data-cat-type]").forEach(function (b) {
      var on = state.type === b.dataset.catType;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", String(on));
    });
    var loginBtn = el.catGrid.querySelector("[data-cat-login]");
    if (loginBtn) {
      loginBtn.classList.toggle("is-on", state.loginOnly);
      loginBtn.setAttribute("aria-pressed", String(state.loginOnly));
    }
  }

  /* ---------- 접힘/펼침 ---------- */
  /* 필터·검색·카테고리·날짜를 건드리면 결과를 바로 보여 주려고 자동으로 펼친다 */
  function expandList() {
    state.collapsed = false;
  }

  function setCollapsed(on) {
    state.collapsed = on;
    renderList();
    scrollToSection("list");
  }

  function renderCollapseUI(total) {
    var preview = state.collapsed;
    document.body.classList.toggle("list-collapsed", preview);
    var label = "전체 " + numKR(total) + "건 펼쳐보기";
    [[el.listToggleTop, el.listToggleTopLabel], [el.listToggleBottom, el.listToggleBottomLabel]]
      .forEach(function (pair) {
        var btn = pair[0];
        if (!btn) return;
        btn.setAttribute("aria-expanded", String(!preview));
        btn.classList.toggle("is-open", !preview);
        if (pair[1]) pair[1].textContent = preview ? label : "접기";
        var ico = btn.querySelector(".list-toggle-ico");
        if (ico) ico.textContent = preview ? "▾" : "▴";
      });
    if (el.listSummary) el.listSummary.hidden = !preview;
    if (el.listMore) el.listMore.hidden = total === 0;
    if (el.listMoreNote) {
      var note = preview && total > PREVIEW_LIMIT;
      el.listMoreNote.hidden = !note;
      if (note) {
        el.listMoreNote.textContent = "전체 " + numKR(total) + "건 중 마감 임박 " +
          numKR(Math.min(PREVIEW_LIMIT, total)) + "건만 보는 중";
      }
    }
  }

  function renderList() {
    var list = filtered();
    var preview = state.collapsed;
    var shown = preview ? list.slice(0, PREVIEW_LIMIT) : list;
    renderLoginChip();
    el.listCount.textContent = preview
      ? numKR(list.length) + "건 중 " + numKR(shown.length) + "건 미리보기"
      : numKR(list.length) + " / " + numKR(events.length) + "건";
    el.eventList.classList.toggle("is-preview", preview);
    el.eventList.innerHTML = shown.map(function (ev) { return cardHTML(ev, preview); }).join("");
    el.emptyState.hidden = list.length !== 0;
    if (!list.length) {
      el.emptyState.textContent = state.q
        ? "‘" + state.q + "’와 맞는 이벤트가 없습니다. 검색어를 지워 보세요."
        : state.newOnly
          ? "오늘 새로 추가된 이벤트가 없습니다. 내일 오전 8시 갱신 때 다시 확인해 주세요."
          : state.dateKey
            ? "이 날 마감인 이벤트가 없습니다. 다른 날짜를 눌러 보세요."
            : state.flag === "saved"
              ? "아직 찜한 이벤트가 없습니다. 카드의 ‘찜’을 눌러 모아 두세요."
              : state.flag === "done"
                ? "아직 참여완료로 표시한 이벤트가 없습니다."
                : "조건에 맞는 이벤트가 없습니다. 필터를 풀어 보세요.";
    }

    el.eventList.querySelectorAll("[data-copy]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var ev = events.find(function (x) { return x.id === btn.dataset.copy; });
        if (!ev) return;
        copyText(promptFor(ev)).then(function () {
          toast("복사 완료 · 피클에게 붙여넣기");
          btn.textContent = "복사됨 ✓";
          setTimeout(function () { btn.textContent = "피클 프롬프트 복사"; }, 1800);
        }).catch(function () {
          toast("복사 권한이 없어요. 링크를 길게 눌러 복사해 주세요.");
        });
      });
    });

    el.eventList.querySelectorAll("[data-toggle-save]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        toggleInSet("saved", STORE_KEYS.saved, btn.dataset.toggleSave, btn);
      });
    });
    el.eventList.querySelectorAll("[data-toggle-done]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        toggleInSet("done", STORE_KEYS.done, btn.dataset.toggleDone, btn);
      });
    });
    el.eventList.querySelectorAll("[data-open-event]").forEach(function (btn) {
      btn.addEventListener("click", function () { openEventSheet(btn.dataset.openEvent); });
    });

    renderToolsState();
    syncFilterUI();
    updateMy();
    renderCollapseUI(list.length);
    if (el.newFilter) {
      el.newFilter.hidden = state.newIds.size === 0;
      el.newFilter.classList.toggle("is-on", state.newOnly);
      el.newFilter.setAttribute("aria-pressed", String(state.newOnly));
      if (el.newFilterCount) el.newFilterCount.textContent = numKR(state.newIds.size);
    }
  }

  /* 접힌 홈의 8장 미리보기 — 큰 카드에서 확인·링크만 남긴 컴팩트 카드 */
  function compactCardHTML(ev) {
    var d = daysLeft(ev.deadline);
    var isDone = state.done.has(ev.id);
    var prizeEmoji = PRIZE_EMOJI[ev.prizeCategory] || "🎁";
    var prizes = ev.prizes && ev.prizes.length > 1
      ? ev.prizes[0] + " 외 " + (ev.prizes.length - 1) + "종"
      : (ev.prizes && ev.prizes[0]) || ev.prizeTag;
    if (prizes && ev.title && prizes.trim() === ev.title.trim()) prizes = "";

    return '<article class="card event is-compact' + (isDone ? " is-done" : "") + '" data-id="' + esc(ev.id) + '">' +
      '<div class="event-top">' +
        '<span class="event-emoji" aria-hidden="true">' + prizeEmoji + "</span>" +
        (state.newIds.has(ev.id) ? '<span class="tag new">NEW</span>' : "") +
        '<span class="dday ' + ddayClass(d) + '">' + esc(ddayLabel(d)) + "</span>" +
      "</div>" +
      '<h3 class="event-title"><button type="button" class="event-title-btn" data-open-event="' + esc(ev.id) +
        '" aria-label="' + esc(ev.title) + ' 상세 보기">' + esc(ev.title) + "</button></h3>" +
      '<p class="event-prize">' + (prizes ? prizeEmoji + ' ' + esc(prizes) : "") + "</p>" +
      '<p class="event-when">마감 ' + esc(ev.deadlineLabel) + "</p>" +
      '<div class="compact-actions">' +
        '<a class="btn btn-primary" href="' + esc(ev.url) + '" target="_blank" rel="noopener nofollow" ' +
          'aria-label="' + esc(ev.title) + ' 원본 링크 열기">참여 →</a>' +
        '<button type="button" class="toggle is-compact" data-toggle-done="' + esc(ev.id) + '" data-compact="1" ' +
          'aria-pressed="' + isDone + '">' + (isDone ? "완료 ✓" : "완료") + "</button>" +
      "</div>" +
    "</article>";
  }

  function toggleInSet(kind, key, id, btn) {
    var set = state[kind];
    if (set.has(id)) set.delete(id); else set.add(id);
    saveSet(key, set);
    var on = set.has(id);

    if (state.flag !== "all") {
      /* 내 기록 필터 중이면 목록에서 빠지거나 들어와야 하므로 다시 그린다 */
      renderList();
      return;
    }
    btn.setAttribute("aria-pressed", String(on));
    if (btn.dataset.compact) {
      btn.textContent = on ? "완료 ✓" : "완료";
    } else {
      btn.textContent = kind === "saved"
        ? (on ? "찜 ✓" : "찜")
        : (on ? "참여완료 ✓" : "참여완료");
    }
    if (kind === "done") {
      var card = btn.closest(".event");
      if (card) card.classList.toggle("is-done", on);
    }
    updateMy();
  }

  function cardHTML(ev, compact) {
    if (compact) return compactCardHTML(ev);
    var d = daysLeft(ev.deadline);
    var loginBadge = ev.login === true ? '<li class="is-login">로그인 필요</li>'
      : ev.login === false ? '<li class="is-open">로그인 없이</li>' : "";
    var prizeEmoji = PRIZE_EMOJI[ev.prizeCategory] || "🎁";
    var isDone = state.done.has(ev.id);
    var isSaved = state.saved.has(ev.id);
    var prizes = ev.prizes && ev.prizes.length > 1
      ? ev.prizes[0] + " 외 " + (ev.prizes.length - 1) + "종"
      : (ev.prizes && ev.prizes[0]) || ev.prizeTag;
    if (prizes && ev.title && prizes.trim() === ev.title.trim()) prizes = "";
    var verifBadge = ev.verification === "aggregator"
      ? '<span class="tag verif" title="집계 사이트 목록에서 확인한 정보입니다. 응모 전 원문에서 다시 확인하세요.">집계 기준</span>'
      : "";
    var srcLabel = ev.source && ev.source.label ? ev.source.label : "원문 확인";
    var srcDate = ev.source && ev.source.checkedAt ? ev.source.checkedAt + " 확인" : "";

    return '<article class="card event' + (isDone ? " is-done" : "") + '" data-id="' + esc(ev.id) + '">' +
      '<div class="event-top">' +
        '<span class="event-emoji" aria-hidden="true">🎁</span>' +
        (state.newIds.has(ev.id) ? '<span class="tag new">NEW</span>' : "") +
        verifBadge +
        (ev.highlight ? '<span class="tag hot">' + esc(ev.highlight) + "</span>" : "") +
        '<span class="dday ' + ddayClass(d) + '">' + esc(ddayLabel(d)) + "</span>" +
      "</div>" +
      '<h3 class="event-title"><button type="button" class="event-title-btn" data-open-event="' + esc(ev.id) +
        '" aria-label="' + esc(ev.title) + ' 상세 보기">' + esc(ev.title) + "</button></h3>" +
      '<p class="event-host">' + esc(ev.host) + " · " + esc(ev.joinType) +
        " · " + esc(ev.channel || "원문 페이지") + "</p>" +
      (prizes ? '<p class="event-prize">' + prizeEmoji + ' ' + esc(prizes) + "</p>" : "") +
      '<ul class="event-meta">' +
        (ev.winners ? "<li>당첨 " + numKR(ev.winners) + "명</li>" : "<li>당첨 인원 미표기</li>") +
        (ev.minutes ? "<li>약 " + ev.minutes + "분</li>" : "") +
        loginBadge +
        (ev.announceLabel ? "<li>" + esc(ev.announceLabel) + "</li>" : "") +
        "<li>마감 " + esc(ev.deadlineLabel) + "</li>" +
      "</ul>" +
      (ev.notes ? '<p class="event-notes">' + esc(ev.notes) + "</p>" : "") +
      '<div class="event-actions">' +
        '<a class="btn btn-primary" href="' + esc(ev.url) + '" target="_blank" rel="noopener nofollow" ' +
          'aria-label="' + esc(ev.title) + ' 원본 링크 열기">원본 링크 열기</a>' +
        '<button type="button" class="btn btn-ghost" data-copy="' + esc(ev.id) + '">피클 프롬프트 복사</button>' +
      "</div>" +
      '<div class="event-foot">' +
        '<div class="toggles">' +
          '<button type="button" class="toggle" data-toggle-save="' + esc(ev.id) + '" aria-pressed="' + isSaved + '">' +
            (isSaved ? "찜 ✓" : "찜") + "</button>" +
          '<button type="button" class="toggle" data-toggle-done="' + esc(ev.id) + '" aria-pressed="' + isDone + '">' +
            (isDone ? "참여완료 ✓" : "참여완료") + "</button>" +
        "</div>" +
        '<p class="event-src"><b>' + esc(srcLabel) + "</b>" +
          (srcDate ? " · " + esc(srcDate) : "") + "</p>" +
      "</div>" +
    "</article>";
  }

  /* ---------- 이벤트 상세 시트 (폰 전체 화면) ---------- */
  function eventById(id) {
    return events.find(function (x) { return x.id === id; }) || null;
  }
  function promptFor(ev) {
    var verb = ev.joinType === "설문" ? "설문 참여" : "이벤트 참여";
    return "이 링크 열어서 내 정보로 무난하게 " + verb + "해 줘: " + ev.url +
      "\n(" + ev.host + " · " + ev.deadlineLabel + " 마감)";
  }

  function eventSheetHTML(ev) {
    var d = daysLeft(ev.deadline);
    var prizes = (ev.prizes && ev.prizes.length ? ev.prizes.join(" / ") : ev.prizeTag) || "경품 미표기";
    var loginText = ev.login === true ? "로그인 필요" : ev.login === false ? "로그인 없이 참여" : "확인 안 됨";
    var facts = [
      ["당첨 인원", ev.winners ? numKR(ev.winners) + "명" : "미표기"],
      ["참여 조건", loginText],
      ["참여 유형", ev.joinType + " · " + (ev.channel || "원문 페이지")],
      ["소요 시간", ev.minutes ? "약 " + ev.minutes + "분" : "미표기"]
    ];
    var srcHref = ev.source && ev.source.ref ? ev.source.ref : "";
    var isDone = state.done.has(ev.id);
    var isSaved = state.saved.has(ev.id);

    return '<div class="ev-sheet">' +
      '<div class="ev-sheet-top">' +
        '<span class="dday ' + ddayClass(d) + '">' + esc(ddayLabel(d)) + "</span>" +
        (ev.verification === "aggregator"
          ? '<span class="tag verif">집계 기준</span>' : '<span class="tag type">원문 확인</span>') +
        (ev.highlight ? '<span class="tag hot">' + esc(ev.highlight) + "</span>" : "") +
      "</div>" +
      '<p class="ev-sheet-host">' + esc(ev.host) + "</p>" +
      '<p class="ev-sheet-prize">' + esc(prizes) + "</p>" +
      '<dl class="ev-sheet-facts">' + facts.map(function (f) {
        return '<div class="ev-fact"><dt>' + f[0] + '</dt><dd>' + esc(f[1]) + "</dd></div>";
      }).join("") +
        '<div class="ev-fact" style="grid-column:1/-1"><dt>마감</dt><dd>' +
          esc(ev.deadlineLabel) + " · " + esc(ev.deadline.slice(11, 16)) + "</dd></div>" +
      "</dl>" +
      '<div class="ev-sheet-actions">' +
        '<a class="btn btn-primary" href="' + esc(ev.url) + '" target="_blank" rel="noopener nofollow">원본 링크 열기</a>' +
        '<button type="button" class="btn btn-ghost" data-sheet-copy="' + esc(ev.id) + '">피클 프롬프트 복사</button>' +
        '<button type="button" class="btn btn-ghost" data-ics-event="' + esc(ev.id) + '">📅 마감일 알림(.ics)</button>' +
      "</div>" +
      (ev.notes ? '<p class="ev-sheet-notes">' + esc(ev.notes) + "</p>" : "") +
      '<div class="toggles">' +
        '<button type="button" class="toggle" data-sheet-save="' + esc(ev.id) + '" aria-pressed="' + isSaved + '">' +
          (isSaved ? "찜 ✓" : "찜") + "</button>" +
        '<button type="button" class="toggle" data-sheet-done="' + esc(ev.id) + '" aria-pressed="' + isDone + '">' +
          (isDone ? "참여완료 ✓" : "참여완료") + "</button>" +
      "</div>" +
      (srcHref ? '<p class="ev-sheet-src">근거: <a href="' + esc(srcHref) + '" target="_blank" rel="noopener nofollow">' +
        esc((ev.source && ev.source.label) || "원문") + "</a> · " + esc((ev.source && ev.source.checkedAt) || "") +
        " 확인" + (ev.verification === "aggregator" ? " · 원문 미확인" : "") + "</p>" : "") +
      '<button type="button" class="ev-sheet-close" data-close-sheet>닫기</button>' +
    "</div>";
  }

  function openEventSheet(id) {
    var ev = eventById(id);
    if (!ev) return;
    lastFocus = document.activeElement;
    el.sheetBody.innerHTML = eventSheetHTML(ev);
    el.sheetKicker.textContent = "이벤트 상세";
    el.sheetTitle.textContent = ev.title;
    el.sheet.hidden = false;
    document.body.classList.add("sheet-open");
    wireEventSheet(ev);
    var close = el.sheet.querySelector(".sheet-close");
    if (close) close.focus();
    el.sheet.querySelector(".sheet-panel").scrollTop = 0;
  }

  function wireEventSheet(ev) {
    var copyBtn = el.sheetBody.querySelector("[data-sheet-copy]");
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        copyText(promptFor(ev)).then(function () {
          toast("복사 완료 · 피클에게 붙여넣기");
          copyBtn.textContent = "복사됨 ✓";
          setTimeout(function () { copyBtn.textContent = "피클 프롬프트 복사"; }, 1800);
        }).catch(function () { toast("복사 권한이 없어요. 링크를 길게 눌러 복사해 주세요."); });
      });
    }
    var saveBtn = el.sheetBody.querySelector("[data-sheet-save]");
    if (saveBtn) {
      saveBtn.addEventListener("click", function () {
        toggleInSet("saved", STORE_KEYS.saved, ev.id, saveBtn);
      });
    }
    var doneBtn = el.sheetBody.querySelector("[data-sheet-done]");
    if (doneBtn) {
      doneBtn.addEventListener("click", function () {
        toggleInSet("done", STORE_KEYS.done, ev.id, doneBtn);
      });
    }
    var icsBtn = el.sheetBody.querySelector("[data-ics-event]");
    if (icsBtn) {
      icsBtn.addEventListener("click", function () {
        var ok = downloadText("baeksu-radar-" + icsHash(ev.id) + ".ics", "text/calendar", eventIcsText(ev));
        toast(ok ? "마감일 오전 9시 알림 파일을 내려받았어요" : "캘린더 파일을 만들지 못했어요");
      });
    }
  }

  /* ---------- affiliates (가입 보너스 · 세모앱테크 상세 구조 반영) ---------- */
  function checkedLabel(s) {
    if (!s) return "";
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (m) return (+m[1]) + "." + (+m[2]) + "." + m[3] + " 확인";
    var m2 = /^(\d{4})-(\d{2})$/.exec(s);
    if (m2) return (+m2[2]) + "월 확인";
    return String(s);
  }
  function checkedDate(s) {
    if (!s) return "";
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (m) return m[1] + "." + m[2] + "." + m[3];
    var m2 = /^(\d{4})-(\d{2})$/.exec(s);
    if (m2) return m2[1] + "." + m2[2] + " (월 단위 확인)";
    return String(s);
  }
  function unitClass(unit) {
    if (unit === "현금") return "u-cash";
    if (unit === "포인트") return "u-point";
    return "u-etc";
  }
  function isLive(inv) { return !!inv.url && !inv.placeholder; }
  function iconHTML(inv, cls) {
    if (!inv.icon) return '<span class="' + cls + ' no-icon" aria-hidden="true">' + esc(inv.name.charAt(0)) + "</span>";
    return '<span class="' + cls + '"><img src="' + esc(inv.icon) + '" alt="" width="44" height="44" loading="lazy" decoding="async"></span>';
  }

  function inviteHTML(inv) {
    var kind = inv.kind === "1-B" ? "1-B" : "1-A";
    var live = isLive(inv);
    var codeCell, codeBtn;
    if (inv.code) {
      codeCell = '<span class="code-box is-live">' + esc(inv.code) + "</span>";
      codeBtn = '<button type="button" class="code-btn" data-copy-code="' + esc(inv.code) +
        '" aria-label="' + esc(inv.name) + ' 추천인 코드 복사">복사</button>';
    } else if (live) {
      codeCell = '<span class="code-box is-live">초대 링크</span>';
      codeBtn = '<button type="button" class="code-btn" data-copy-link="' + esc(inv.url) +
        '" aria-label="' + esc(inv.name) + ' 초대 링크 복사">링크 복사</button>';
    } else {
      codeCell = '<span class="code-box">코드 자리</span>';
      codeBtn = '<button type="button" class="code-btn" disabled>복사</button>';
    }

    return '<article class="card invite' + (live ? " is-live" : "") + '" data-id="' + esc(inv.id) +
        '" data-kind="' + kind + '"' + (live ? "" : ' data-placeholder="true"') + ">" +
      '<button type="button" class="invite-open" data-open-invite="' + esc(inv.id) + '" aria-label="' + esc(inv.name) + ' 리워드 상세 보기">' +
        '<span class="invite-top">' +
          iconHTML(inv, "invite-ico") +
          '<span class="ad-badge">광고</span>' +
        "</span>" +
        '<span class="invite-name">' + esc(inv.name) + "</span>" +
        '<span class="invite-amount"><b>' + esc(inv.amountBig || inv.amountLabel) + "</b></span>" +
        '<span class="invite-sub">' + esc(inv.amountBigNote || inv.amountSub || "") + "</span>" +
      "</button>" +
      '<div class="code-row">' + codeCell + codeBtn + "</div>" +
      (live ? "" : '<span class="badge-warn">[초대 링크 설정 전 — 예시]</span>') +
    "</article>";
  }

  function renderAffiliates(data) {
    if (!data || !data.invites) return;
    affiliates = data;
    /* hidden: true 인 칸은 데이터에만 남기고 화면에는 그리지 않는다 */
    invites = data.invites.filter(function (inv) { return !inv.hidden; });
    if (el.countInvite) el.countInvite.textContent = invites.length;
    if (el.inviteChecked && data.bonusMeta && data.bonusMeta.checkedAt) {
      el.inviteChecked.textContent = data.bonusMeta.checkedAt;
    }
    if (el.openAllInvites) el.openAllInvites.textContent = "전체 " + invites.length + "개 보기 →";

    el.inviteList.innerHTML = invites.map(inviteHTML).join("");

    el.inviteList.querySelectorAll("[data-copy-code]").forEach(function (b) {
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        copyText(b.dataset.copyCode).then(function () {
          toast("추천인 코드를 복사했어요.");
          var old = b.textContent;
          b.textContent = "복사됨 ✓";
          setTimeout(function () { b.textContent = old; }, 1600);
        }).catch(function () { toast("복사하지 못했어요."); });
      });
    });
    el.inviteList.querySelectorAll("[data-copy-link]").forEach(function (b) {
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        copyText(b.dataset.copyLink).then(function () {
          toast("초대 링크를 복사했어요.");
          var old = b.textContent;
          b.textContent = "복사됨 ✓";
          setTimeout(function () { b.textContent = old; }, 1600);
        }).catch(function () { toast("복사하지 못했어요."); });
      });
    });
    el.inviteList.querySelectorAll("[data-open-invite]").forEach(function (b) {
      b.addEventListener("click", function () { openSheet("detail", b.dataset.openInvite); });
    });
    renderRoutine();
  }

  function renderCoupang(c) {
    el.coupangHead.textContent = c.headline || "생활용품 최저가";
    el.coupangSub.textContent = c.subline || "같은 가격, 같은 배송";
    el.coupangLink.textContent = (c.cta || "쿠팡 가기") + " →";
    el.coupangLink.href = c.link || "#";
    el.coupangDisclosure.textContent = c.disclosure;
    if (c.placeholder && c.placeholderNote) el.coupangLink.title = c.placeholderNote;
  }

  /* ---------- 오늘의 골드박스 (쿠팡 파트너스 상품 6개) ---------- */
  function goldboxStampLabel(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(iso || ""));
    if (!m) return "";
    return (+m[2]) + "." + m[3] + " " + m[4] + ":" + m[5] + " 기준";
  }

  function goldboxCardHTML(g) {
    var price = typeof g.price === "number" ? numKR(g.price) + "원" : "가격 확인 필요";
    return '<a class="goldbox-card" href="' + esc(g.url) + '" target="_blank" ' +
        'rel="nofollow sponsored noopener" aria-label="' + esc(g.name) + ' — 쿠팡 골드박스에서 보기">' +
      '<span class="goldbox-thumb">' +
        '<img src="' + esc(g.image) + '" alt="" loading="lazy" decoding="async" width="240" height="240">' +
      "</span>" +
      '<span class="goldbox-body">' +
        '<span class="goldbox-cat">' + esc(g.category || "골드박스") + "</span>" +
        '<span class="goldbox-name">' + esc(g.name) + "</span>" +
        '<span class="goldbox-price">' + price + "</span>" +
        '<span class="goldbox-tags">' + (g.isRocket ? '<span class="gb-rocket">로켓배송</span>' : "") + "</span>" +
      "</span>" +
    "</a>";
  }

  /* 이미지가 깨지면 회색 바탕 + 🛒 로 대체한다(깨진 아이콘 노출 금지) */
  function wireGoldboxImages() {
    if (!el.goldboxList) return;
    el.goldboxList.querySelectorAll(".goldbox-thumb img").forEach(function (img) {
      var replace = function () {
        if (img.parentNode) img.parentNode.classList.add("is-missing");
        img.removeAttribute("src");
        img.style.display = "none";
      };
      img.addEventListener("error", replace);
      if (img.complete && img.naturalWidth === 0) replace();
    });
  }

  function renderGoldbox(data) {
    if (!el.goldbox || !el.goldboxList) return;
    /* 데이터가 없거나 비었으면 블록을 띄우지 않는다(빈 블록·에러 노출 금지) */
    if (!data || !data.items || !data.items.length) return;
    el.goldboxList.innerHTML = data.items.slice(0, 6).map(goldboxCardHTML).join("");
    if (el.goldboxNotice && data.notice) el.goldboxNotice.textContent = data.notice;
    if (el.goldboxStamp) el.goldboxStamp.textContent = goldboxStampLabel(data.updatedAt) || "오늘 기준";
    el.goldbox.hidden = false;
    wireGoldboxImages();
  }

  /* ---------- sheet (상세 / 전체 목록) ---------- */
  function openSheet(mode, id) {
    lastFocus = document.activeElement;
    el.sheetBody.innerHTML = mode === "list" ? listSheetHTML() : detailHTML(byId(id));
    el.sheetKicker.textContent = mode === "list" ? "가입 보너스 전체" : "가입 보너스 상세";
    el.sheetTitle.textContent = mode === "list" ? "보너스 " + invites.length + "개" : (byId(id) || {}).name || "상세";
    el.sheet.hidden = false;
    document.body.classList.add("sheet-open");
    wireSheet(mode, id);
    var close = el.sheet.querySelector(".sheet-close");
    if (close) close.focus();
    el.sheet.querySelector(".sheet-panel").scrollTop = 0;
  }
  function closeSheet() {
    el.sheet.hidden = true;
    el.sheetBody.innerHTML = "";
    document.body.classList.remove("sheet-open");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function byId(id) {
    return invites.find(function (x) { return x.id === id; }) || null;
  }

  function listSheetHTML() {
    return '<div class="invite-all">' + invites.map(function (inv) {
      var live = isLive(inv);
      return '<button type="button" class="invite-all-row" data-open-invite="' + esc(inv.id) + '">' +
        iconHTML(inv, "invite-all-ico") +
        '<span class="invite-all-copy"><span class="invite-all-name">' + esc(inv.fullName || inv.name) +
          (live ? "" : ' <span class="mini-warn">예시</span>') + "</span>" +
          '<span class="invite-all-sub">' + esc(inv.amountLabel) + " · " + esc(inv.condition) + "</span></span>" +
        '<span class="invite-all-amt">' + esc(inv.amountBig || "") + "</span>" +
        '<span class="invite-all-go" aria-hidden="true">→</span>' +
      "</button>";
    }).join("") +
    '<p class="invite-all-note">' + esc((affiliates && affiliates.bonusMeta && affiliates.bonusMeta.disclosure) || "") + "</p></div>";
  }

  function detailHTML(inv) {
    if (!inv) return "";
    var live = isLive(inv);
    var kindLabel = inv.kindLabel || (inv.kind === "1-B" ? "추가 미션" : "가입 즉시");
    var views = state.views[inv.id] || 0;
    var liked = state.inviteLike.has(inv.id);
    var isDone = state.inviteDone.has(inv.id);
    var isRoutine = state.routine.has(inv.id);
    var nexts = invites.filter(function (x) { return x.id !== inv.id; }).slice(0, 4);
    var spec = inv.spec || {};
    var bonusMeta = (affiliates && affiliates.bonusMeta) || {};

    var banner = '<div class="detail-banner">' +
      '<span class="detail-banner-ico" aria-hidden="true">🎁</span>' +
      '<span class="detail-banner-copy"><span class="detail-banner-label">가입 혜택</span>' +
        '<b>' + esc(inv.amountBig || inv.amountLabel) + "</b>" +
        '<span class="detail-banner-note">' + esc(inv.amountBigNote || inv.amountSub || "") + "</span></span>" +
      '<span class="unit ' + unitClass(inv.unit) + '">' + esc(inv.unit || "") + "</span>" +
    "</div>";

    var ctaHead = '<div class="cta-head">' + iconHTML(inv, "cta-ico") +
      '<div class="cta-head-copy"><p class="cta-name">' + esc(inv.fullName || inv.name) + "</p>" +
      '<p class="cta-kicker">추천 가입 혜택</p></div></div>';

    var ctaBtn = live
      ? '<a class="cta-btn" href="' + esc(inv.url) + '" target="_blank" rel="noopener nofollow sponsored">지금 가입하고 혜택받기 →</a>'
      : '<span class="cta-btn is-off" aria-disabled="true">가입 링크 준비 중 — 코드·링크 설정 전</span>';

    var codeRow;
    if (inv.code) {
      codeRow = '<div class="cta-code"><span class="cta-code-label">추천인 코드</span>' +
        '<span class="code-box is-live">' + esc(inv.code) + "</span>" +
        '<button type="button" class="code-btn" data-copy-code="' + esc(inv.code) + '">복사</button></div>';
    } else if (live) {
      codeRow = '<div class="cta-code"><span class="cta-code-label">초대 링크</span>' +
        '<span class="code-box is-live">코드 입력 없이 링크로 가입</span>' +
        '<button type="button" class="code-btn" data-copy-link="' + esc(inv.url) + '">링크 복사</button></div>';
    } else {
      codeRow = '<div class="cta-code"><span class="cta-code-label">추천인 코드</span>' +
        '<span class="code-box">코드 자리</span><button type="button" class="code-btn" disabled>복사</button></div>';
    }

    var qrBlock = live
      ? '<div class="qr-wrap"><div class="qr-box" data-qr="' + esc(inv.url) + '">' +
          qrSvg(inv.url, inv.name + " 추천 링크 QR") + "</div>" +
          '<p class="qr-cap">폰으로 스캔하면 추천 링크로 바로 가입·설치 후 코드를 입력</p></div>'
      : '<div class="qr-wrap is-off"><div class="qr-box qr-empty" aria-hidden="true">QR</div>' +
          '<p class="qr-cap">가입 링크가 설정되면 여기에 QR이 자동으로 그려집니다(폰으로 스캔).</p></div>';

    return '<div class="detail" data-detail-id="' + esc(inv.id) + '">' +
      '<div class="detail-main">' +
        '<p class="detail-crumb">앱테크 <span aria-hidden="true">/</span> <b>' + esc(inv.tag || kindLabel) + "</b></p>" +
        '<div class="detail-head">' + iconHTML(inv, "detail-ico") +
          '<div class="detail-head-copy"><h3 class="detail-title">' + esc(inv.fullName || inv.name) +
            (inv.code ? " 추천인 코드" : " 가입 보너스") + "</h3>" +
            '<p class="detail-lede">' + esc(inv.summary || inv.amountSub || "") + "</p></div></div>" +
        '<ul class="detail-facts">' +
          '<li><b>수령 조건</b> ' + esc(inv.condition || "확인 필요") + "</li>" +
          (inv.amountSub ? '<li><b>금액 안내</b> ' + esc(inv.amountSub) + "</li>" : "") +
          (inv.inviter ? '<li><b>초대한 사람 몫</b> ' + esc(inv.inviter) + "</li>" : "") +
          (inv.note ? '<li class="is-warn"><b>주의</b> ' + esc(inv.note) + "</li>" : "") +
          '<li><b>최근 확인</b> ' + esc(checkedDate(inv.checkedAt)) + "</li>" +
        "</ul>" +
        '<div class="detail-chips">' +
          '<span class="chip-soft">🏢 ' + esc(inv.company || "확인 필요") + "</span>" +
          '<span class="chip-soft">✓ ' + esc(checkedLabel(inv.checkedAt)) + "</span>" +
          '<span class="chip-soft ' + (inv.kind === "1-B" ? "is-1b" : "is-1a") + '">' + esc(inv.kind || "1-A") + " " + esc(kindLabel) + "</span>" +
        "</div>" +
        banner +
        '<div class="detail-done"><p>가입 끝나셨나요?</p>' +
          '<button type="button" class="done-btn' + (isDone ? " is-on" : "") + '" data-done-invite="' + esc(inv.id) +
          '" aria-pressed="' + isDone + '">' + (isDone ? "완료했어요 ✓" : "완료했어요") + "</button></div>" +
        '<div class="spec-grid">' +
          specCard("💰", "예상 혜택", spec.earnings || inv.amountLabel) +
          specCard("⏱️", "하루 소요", spec.minutes || "확인 필요") +
          specCard("🎚️", "난이도", spec.difficulty || "확인 필요") +
          specCard("📱", "플랫폼", spec.platform || "확인 필요") +
        "</div>" +
        '<p class="detail-note">' + esc(bonusMeta.specNotice || "") + "</p>" +
        '<div class="detail-tags">' + (inv.tags || []).map(function (t) {
          return '<span class="tag-chip">' + esc(t) + "</span>";
        }).join("") + "</div>" +
        '<div class="detail-actions">' +
          '<button type="button" class="btn btn-routine' + (isRoutine ? " is-on" : "") + '" data-routine="' + esc(inv.id) +
            '" aria-pressed="' + isRoutine + '">' + (isRoutine ? "내 루틴에서 빼기" : "내 루틴에 추가") + "</button>" +
          '<button type="button" class="link-btn-plain" data-go-routine>루틴 보기 →</button>' +
        "</div>" +
        '<div class="detail-social">' +
          '<button type="button" class="pill-btn" data-like="' + esc(inv.id) + '" aria-pressed="' + liked + '">' +
            (liked ? "❤️" : "🤍") + " 좋아요 <b>" + (liked ? 1 : 0) + "</b></button>" +
          '<span class="pill-btn is-static">👀 내 조회 <b>' + views + "</b></span>" +
          '<button type="button" class="pill-btn" data-share="' + esc(inv.id) + '">↗ 공유</button>' +
        "</div>" +
        '<section class="detail-sec"><h4>시작 방법</h4><ol class="steps">' +
          (inv.steps || []).map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") +
        "</ol></section>" +
        '<section class="detail-sec"><h4>꿀팁</h4><div class="tipbox">' +
          (inv.tips || [inv.note]).filter(Boolean).map(function (t) { return "<p>" + esc(t) + "</p>"; }).join("") +
        "</div></section>" +
        '<section class="detail-sec"><h4>앱 설치</h4><div class="store-row">' +
          (inv.stores && inv.stores.android ? '<a class="store-btn" href="' + esc(inv.stores.android) + '" target="_blank" rel="noopener nofollow">🤖 Android · Google Play</a>' : "") +
          (inv.stores && inv.stores.ios ? '<a class="store-btn" href="' + esc(inv.stores.ios) + '" target="_blank" rel="noopener nofollow">🍎 iPhone · App Store</a>' : "") +
        "</div>" +
        '<p class="store-note">' + (inv.code
          ? "설치 후 가입할 때 추천인 코드 <b>" + esc(inv.code) + "</b>를 입력해야 혜택이 적용됩니다."
          : "추천인 코드는 앱에서 코드를 발급받은 뒤 이 카드에 넣어 두세요.") + "</p></section>" +
      "</div>" +
      '<aside class="detail-side">' +
        '<div class="cta-card">' + ctaHead +
          '<p class="cta-benefit">' + esc(inv.amountLabel) + "</p>" +
          '<div class="cta-body">' + ctaBtn + codeRow +
            '<p class="cta-disc">' + esc((bonusMeta.disclosure || "")) + "</p>" + qrBlock +
          "</div>" +
        "</div>" +
        '<div class="next-card">' +
          '<p class="next-title">💸 이 앱 다음엔</p>' +
          '<p class="next-sub">가입만 해도 돈 되는 앱 — 이어서 챙기세요</p>' +
          "<ul>" + nexts.map(function (n) {
            return '<li><button type="button" data-open-invite="' + esc(n.id) + '">' +
              iconHTML(n, "next-ico") + '<span class="next-copy"><b>' + esc(n.name) + "</b>" +
              '<span>' + esc(n.amountLabel) + "</span></span>" +
              '<span class="next-go" aria-hidden="true">→</span></button></li>';
          }).join("") + "</ul>" +
          '<button type="button" class="next-all" data-open-list>보너스 ' + invites.length + "개 전체 보기 →</button>" +
        "</div>" +
      "</aside>" +
    "</div>";
  }

  function specCard(emoji, label, value) {
    return '<div class="spec-card"><p class="spec-label"><span aria-hidden="true">' + emoji + "</span>" + esc(label) + "</p>" +
      '<p class="spec-value">' + nl2br(value) + "</p></div>";
  }

  function wireSheet(mode, id) {
    el.sheetBody.querySelectorAll("[data-open-invite]").forEach(function (b) {
      b.addEventListener("click", function () { openSheet("detail", b.dataset.openInvite); });
    });
    el.sheetBody.querySelectorAll("[data-open-list]").forEach(function (b) {
      b.addEventListener("click", function () { openSheet("list"); });
    });
    el.sheetBody.querySelectorAll("[data-copy-link]").forEach(function (b) {
      b.addEventListener("click", function () {
        copyText(b.dataset.copyLink).then(function () {
          toast("초대 링크를 복사했어요.");
          var old = b.textContent;
          b.textContent = "복사됨 ✓";
          setTimeout(function () { b.textContent = old; }, 1600);
        }).catch(function () { toast("복사하지 못했어요."); });
      });
    });
    el.sheetBody.querySelectorAll("[data-copy-code]").forEach(function (b) {
      b.addEventListener("click", function () {
        copyText(b.dataset.copyCode).then(function () {
          toast("추천인 코드를 복사했어요.");
          var old = b.textContent;
          b.textContent = "복사됨 ✓";
          setTimeout(function () { b.textContent = old; }, 1600);
        }).catch(function () { toast("복사하지 못했어요."); });
      });
    });
    var goRoutine = el.sheetBody.querySelector("[data-go-routine]");
    if (goRoutine) {
      goRoutine.addEventListener("click", function () {
        closeSheet();
        scrollToSection("my");
      });
    }
    el.sheetBody.querySelectorAll("[data-routine]").forEach(function (b) {
      b.addEventListener("click", function () {
        var rid = b.dataset.routine;
        var on = !state.routine.has(rid);
        if (on) state.routine.add(rid); else state.routine.delete(rid);
        saveSet(STORE_KEYS.routine, state.routine);
        b.classList.toggle("is-on", on);
        b.setAttribute("aria-pressed", String(on));
        b.textContent = on ? "내 루틴에서 빼기" : "내 루틴에 추가";
        toast(on ? "내 루틴에 담았어요 (이 기기에만 저장)" : "내 루틴에서 뺐어요");
        renderRoutine();
      });
    });
    el.sheetBody.querySelectorAll("[data-done-invite]").forEach(function (b) {
      b.addEventListener("click", function () {
        var vid = b.dataset.doneInvite;
        var on = !state.inviteDone.has(vid);
        if (on) state.inviteDone.add(vid); else state.inviteDone.delete(vid);
        saveSet(STORE_KEYS.inviteDone, state.inviteDone);
        b.classList.toggle("is-on", on);
        b.setAttribute("aria-pressed", String(on));
        b.textContent = on ? "완료했어요 ✓" : "완료했어요";
        toast(on ? "가입 완료로 기록했어요 (이 기기에만 저장)" : "완료 표시를 해제했어요");
        renderRoutine();
      });
    });
    el.sheetBody.querySelectorAll("[data-like]").forEach(function (b) {
      b.addEventListener("click", function () {
        var vid = b.dataset.like;
        var on = !state.inviteLike.has(vid);
        if (on) state.inviteLike.add(vid); else state.inviteLike.delete(vid);
        saveSet(STORE_KEYS.inviteLike, state.inviteLike);
        b.setAttribute("aria-pressed", String(on));
        b.innerHTML = (on ? "❤️" : "🤍") + " 좋아요 <b>" + (on ? 1 : 0) + "</b>";
      });
    });
    el.sheetBody.querySelectorAll("[data-share]").forEach(function (b) {
      b.addEventListener("click", function () {
        var inv = byId(b.dataset.share);
        if (!inv) return;
        var text = inv.name + " 추천인 코드" + (inv.code ? " " + inv.code : "") +
          (inv.url ? " · " + inv.url : "") + " — 백수 생존 쌀먹 레이더";
        if (navigator.share) {
          navigator.share({ title: "백수 생존 쌀먹 레이더", text: text, url: location.href }).catch(function () {});
        } else {
          copyText(text).then(function () { toast("공유 문구를 복사했어요."); })
            .catch(function () { toast("복사하지 못했어요."); });
        }
      });
    });
    if (mode === "detail" && id) {
      state.views[id] = (state.views[id] || 0) + 1;
      saveMap(STORE_KEYS.inviteView, state.views);
      var viewEl = el.sheetBody.querySelector(".pill-btn.is-static b");
      if (viewEl) viewEl.textContent = state.views[id];
    }
  }

  /* ---------- 루틴 ---------- */
  function renderRoutine() {
    if (!el.routineList) return;
    var list = invites.filter(function (inv) { return state.routine.has(inv.id); });
    var doneCount = list.filter(function (inv) { return state.inviteDone.has(inv.id); }).length;
    el.routineList.innerHTML = list.map(function (inv) {
      var done = state.inviteDone.has(inv.id);
      return '<li class="routine-item' + (done ? " is-done" : "") + '">' +
        iconHTML(inv, "routine-ico") +
        '<span class="routine-copy"><b>' + esc(inv.name) + "</b>" +
        '<span>' + esc(inv.amountLabel) + " · " + esc(inv.condition) + "</span></span>" +
        '<button type="button" class="routine-check" data-routine-done="' + esc(inv.id) + '" aria-pressed="' + done + '">' +
          (done ? "✓ 완료" : "체크") + "</button>" +
      "</li>";
    }).join("");
    el.routineEmpty.hidden = list.length !== 0;
    var pct = list.length ? Math.round((doneCount / list.length) * 100) : 0;
    el.routineProgress.textContent = list.length + "개 중 " + doneCount + "개 완료";
    el.routineBar.style.width = pct + "%";

    el.routineList.querySelectorAll("[data-routine-done]").forEach(function (b) {
      b.addEventListener("click", function () {
        var id = b.dataset.routineDone;
        var on = !state.inviteDone.has(id);
        if (on) state.inviteDone.add(id); else state.inviteDone.delete(id);
        saveSet(STORE_KEYS.inviteDone, state.inviteDone);
        renderRoutine();
      });
    });
  }

  /* ---------- 푸터 QR ---------- */
  function renderFootQr() {
    if (!el.footQr) return;
    var local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === "file:";
    var url = local ? "https://baeksu-radar.github.io/" : location.origin + location.pathname;
    if (el.footUrl) el.footUrl.textContent = url.replace(/^https?:\/\//, "").replace(/\/$/, "");
    el.footQr.innerHTML = qrSvg(url, "이 사이트로 이동하는 QR코드");
  }

  /* ---------- notice ---------- */
  function renderNotice() {
    var when = meta.updatedAt ? meta.updatedAt.replace("T", " ").slice(0, 16) : "";
    el.noticeText.textContent = (meta.notice || "") + (when ? " (데이터 갱신 " + when + ")" : "");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
