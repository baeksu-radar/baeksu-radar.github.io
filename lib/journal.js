import {
  dayKey,
  kst,
  stamp,
  validDate,
  addDays,
  deadlineOf,
  announcement,
  isSurvey,
  resultText,
  fmt,
  won,
  shortDay,
  endLabel,
  esc as h,
} from './core.js';
import { arrow, out, routine } from './components.js';
import { outcomeName } from './events.js';
import { membersOf } from './store.js';
import { isTrial, review } from './review.js';

export function journal(m) {
  const { s, byId, today } = m;
  const items = (key) => membersOf(s, byId, key);
  const done = items('done'),
    held = items('held'),
    saved = items('saved'),
    passed = items('passed');
  const rec = (r) => s.records.get(r.id) || {};
  const waiting = done.filter((r) => !rec(r).status || rec(r).status === 'waiting');
  const received = done.filter((r) => rec(r).status === 'received');
  const amount = received.reduce((v, r) => {
    const a = rec(r).amount;
    return v + (Number.isSafeInteger(a) && a > 0 ? a : 0);
  }, 0);
  const queue = waiting
    .filter((r) => announcement(r))
    .sort((a, b) => announcement(a).localeCompare(announcement(b)));
  const next = queue.find((r) => announcement(r) >= today) || queue.at(-1);
  const days = new Map(),
    trend = new Map(Array.from({ length: 10 }, (_, i) => [addDays(today, i - 9), 0]));
  const index = (date, row, kind) => {
    if (!validDate(date)) return;
    if (!days.has(date)) days.set(date, new Map());
    const byEvent = days.get(date);
    if (!byEvent.has(row.id)) byEvent.set(row.id, { row, kinds: new Set() });
    byEvent.get(row.id).kinds.add(kind);
  };
  const all = new Map([...done, ...held, ...saved].map((r) => [r.id, r]));
  for (const r of all.values()) {
    const d = rec(r).doneAt;
    if (s.done.has(r.id)) {
      index(d, r, 'entry');
      if (trend.has(d)) trend.set(d, trend.get(d) + 1);
      index(announcement(r), r, 'result');
    }
    index(deadlineOf(r)?.day, r, 'end');
  }
  return {
    done,
    held,
    saved,
    passed,
    waiting,
    received,
    amount,
    next,
    days,
    trend,
    all,
    rec,
    trials: waiting.filter(isTrial).length,
    surveys: done.filter(isSurvey).length,
  };
}
export function summaries(m, j) {
  const n = j.next,
    date = n && announcement(n);
  const next = n
    ? `<button class="upcoming" data-ev="${h(n.id)}"><b>${date === m.today ? '오늘' : date < m.today ? '결과 확인' : shortDay(date)} · ${/발송/.test(n.announceLabel || '') ? '발송' : '발표'}</b><span>${h(n.title)}</span>${arrow}</button>`
    : `<a class="upcoming" href="#my/entries"><b>발표 안내</b><span>${j.waiting.length ? '개별 통지와 날짜 미정 내역 확인' : '참여를 마치면 발표일을 모아드려요'}</span>${arrow}</a>`;
  const tabs = [
    ['results', '달력'],
    ['entries', '응모 내역'],
    ['holds', '보류·확인'],
    ['routine', '루틴'],
  ];
  return `<header class="journalTop"><div class="journalTitle"><h1>내 기록</h1><button data-action="manual">＋ 기록 추가</button></div>
 <p>누적 수령 혜택</p><div class="cash"><strong>${won(j.amount)}</strong><small>수령 ${j.received.length}건 · 직접 입력</small></div>
 <div class="counters">${[
   ['entries', '총 응모', j.done.length],
   ['waiting', '발표 대기', j.waiting.length],
   ['holds', '보류·확인', j.held.length],
 ]
   .map(([key, text, nr]) => `<a href="#my/${key}">${text}<b>${fmt(nr)}건</b></a>`)
   .join('')}</div>
 ${next}</header>
 <section class="mod journalTabs"><div class="recordTabs">${tabs.map(([k, t]) => `<a href="#my/${k}" ${m.panel === k ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</div>
 <div class="miniLinks">${[
   ['saved', '찜 ' + fmt(j.saved.length)],
   ['passed', '패스 ' + fmt(j.passed.length)],
   ['keywords', '관심어'],
 ]
   .map(([k, t]) => `<a href="#my/${k}" ${m.panel === k ? 'aria-current="page"' : ''}>${t}</a>`)
   .join('')}<button data-action="exportJournal">내역 저장 ↓</button></div></section>`;
}
export function journalTile(m, row, note = '') {
  const s = m.s,
    id = row.id,
    rec = s.records.get(id);
  const done = s.done.has(id),
    held = s.held.has(id);
  const k = done ? rec?.status || 'waiting' : held ? 'hold' : s.saved.has(id) ? 'star' : 'passed';
  const text = done ? outcomeName(k) : held ? '보류' : k === 'star' ? '찜' : '패스';
  const sub = row.archived
    ? '상세 정보 없음 · 이 기기 기록'
    : k === 'received' && Number.isSafeInteger(rec?.amount)
      ? won(rec.amount) + ' 수령'
      : done
        ? resultText(row, m.today)
        : endLabel(row) + ' 마감';
  const meta = [note, done && rec?.doneAt && !note ? shortDay(rec.doneAt) + ' 응모' : '', row.host, sub]
    .filter(Boolean)
    .join(' · ');
  return `<button class="contactRow" data-ev="${h(id)}"><span class="smallState state-${h(k)}">${h(text)}</span><span><b class="miniName">${h(row.title)}</b><span class="miniMeta">${h(meta)}</span></span>${arrow}</button>`;
}
const legends = { entry: '응모', end: '마감', result: '발표·발송' };
export function calendar(m, j) {
  const month = m.month || m.today.slice(0, 7),
    start = month + '-01';
  const prev = addDays(start, -1).slice(0, 7),
    next = addDays(start, 32).slice(0, 7);
  const blanks = new Date(start + 'T00:00:00Z').getUTCDay();
  const days = Number(addDays(next + '-01', -1).slice(-2));
  const selected = m.date;
  const cells = Array.from({ length: days }, (_, i) => {
    const key = addDays(start, i),
      matches = j.days.get(key),
      count = matches?.size || 0;
    const kinds = new Set(matches ? [...matches.values()].flatMap((x) => [...x.kinds]) : []);
    const labels = Object.keys(legends).filter((k) => kinds.has(k));
    return `<button class="calendarDay ${key === m.today ? 'today' : ''}" aria-label="${shortDay(key)} 일정 ${count}건 ${labels.map((k) => legends[k]).join(', ')}" data-day="${key}" aria-pressed="${selected === key}" ${count ? '' : 'disabled'}>${i + 1}<span class="dayDots" aria-hidden="true">${labels.map((k) => `<i class="dot ${k}"></i>`).join('')}</span></button>`;
  }).join('');
  const sorted = [...j.done].sort((a, b) =>
    (announcement(a) || '9999').localeCompare(announcement(b) || '9999')
  );
  const list = selected
    ? [...(j.days.get(selected)?.values() || [])]
        .map(({ row, kinds }) => journalTile(m, row, [...kinds].map((k) => legends[k]).join('·')))
        .join('')
    : sorted.map((r) => journalTile(m, r)).join('');
  return `<section class="mod myCalendar"><div class="rowTitle"><h2>나의 일정</h2><button data-month="${m.today.slice(0, 7)}">이번 달로</button></div>
 <div class="monthNav"><button aria-label="이전 달" data-month="${prev}">‹</button><b>${month.slice(0, 4)}년 ${Number(month.slice(-2))}월</b><button aria-label="다음 달" data-month="${next}">›</button></div>
 <div class="monthGrid">${[...'일월화수목금토'].map((t) => `<span>${t}</span>`).join('')}${'<i></i>'.repeat(blanks)}${cells}</div>
 <div class="dayLegend">${Object.entries(legends)
   .map(([k, t]) => `<span><i class="dot ${k}"></i>${t}</span>`)
   .join('')}</div>
 <p class="fine">응모·찜·보류한 이벤트의 마감일을 표시합니다. 발표일은 참여 완료한 이벤트 중 날짜가 확인된 경우만 표시합니다.</p>
 <div class="rowTitle subTitle"><h2>${selected ? shortDay(selected) + ' 일정' : '응모 내역'}</h2>${selected ? '<button data-day="">날짜 해제</button>' : '<a class="showAll" href="#my/entries">활동 보기 ' + arrow + '</a>'}</div>
 ${list || '<p class="empty">이벤트 참여를 마치면 ‘참여 완료’를 눌러보세요.</p>'}</section>`;
}
export function series(j) {
  const values = [...j.trend.values()],
    max = Math.max(1, ...values);
  return `<section class="mod"><div class="rowTitle"><h2>최근 10일 참여</h2><small>총 ${fmt(values.reduce((s, n) => s + n, 0))}건</small></div>
 <div class="tenDays">${[...j.trend].map(([day, n], i) => `<div role="img" aria-label="${shortDay(day)} 응모 ${n}건"><b>${n}</b><span><i style="height:${Math.round((n / max) * 100)}%"></i></span><small>${i === 9 ? '오늘' : Number(day.slice(8)) + '일'}</small></div>`).join('')}</div>
 <p class="fine">응모일이 있는 내역을 집계합니다.<br>전체 설문 응모 ${j.surveys}건 · 체험단 발표 대기 ${j.trials}건</p></section>`;
}
export function historyList(m, j) {
  const panel = m.panel;
  const titles = { saved: '찜한 이벤트', passed: '패스한 이벤트', holds: '보류·확인', entries: '응모 내역' };
  const status = m.resultFilter || 'all';
  let rows = panel === 'entries' ? j.done : panel === 'holds' ? j.held : j[panel] || [];
  if (panel === 'entries')
    rows = rows
      .filter((r) => {
        const state = j.rec(r).status || 'waiting';
        return (
          status === 'all' ||
          (status === 'trial'
            ? isTrial(r)
            : status === 'won'
              ? ['won', 'received'].includes(state)
              : state === status)
        );
      })
      .sort((a, b) => (j.rec(b).doneAt || '').localeCompare(j.rec(a).doneAt || ''));
  const filters = [
    ['all', '전체'],
    ['waiting', '발표 대기'],
    ['won', '당첨·수령'],
    ['lost', '미당첨'],
    ['trial', '체험단'],
  ];
  const head =
    panel === 'entries'
      ? `<div class="tags">${filters.map(([key, label]) => `<button data-status="${key}" aria-pressed="${key === status}">${label}</button>`).join('')}</div>`
      : panel === 'holds'
        ? '<p class="fine">다시 살펴볼 이벤트를 직접 보류해 둔 목록입니다. 완료를 표시하면 응모 내역으로 옮겨집니다.</p>'
        : '';
  const empty = {
    holds: '이벤트 상세에서 ‘보류·확인’을 눌러 나중에 다시 살펴보세요.',
    entries: '이 조건에 맞는 응모 기록이 없습니다.',
  };
  return `${panel === 'entries' ? series(j) : ''}<section class="mod"><div class="rowTitle"><h2>${titles[panel]}</h2><small>${rows.length}건</small></div>${head}
 ${
   rows
     .map((r) => {
       const v = review(r);
       const direct =
         panel === 'holds'
           ? v.link
             ? out(v.link, h(v.label) + ' ↗', 'textLink', 'evidence_open', 'me')
             : ''
           : panel === 'entries' && v.status !== 'block' && r.resultUrl
             ? out(r.resultUrl, '발표 결과 확인 ↗', 'textLink', 'result_open', 'result')
             : '';
       return journalTile(m, r) + (direct ? `<div class="direct">${direct}</div>` : '');
     })
     .join('') || `<p class="empty">${empty[panel] || '아직 저장된 기록이 없습니다.'}</p>`
 }
 <a class="btnAlt loadMore" href="#list">이벤트 찾기</a></section>`;
}

// These are optional checklists, never background submissions, logins or alarms.
export const reminders = [
  ['points', '08:30', '출석·포인트', '맘큐 퍼즐과 룰렛, 네이버페이 리뷰·잔액 확인'],
  ['trial', '10:00', '쇼핑몰 체험단', '네이버 쇼핑, 11번가, SSG, 아모레몰, 매일유업, 동원몰, 카카오 선물하기'],
  ['events', '11:00', '설문·퀴즈·공모전', '참여 조건과 원문, 제출 여부 확인'],
  ['gift', '수시', '기프티콘 만료일', '카카오 선물함에서 사용 기한과 연장 가능 여부 확인'],
];
export function routinePanel(m, j) {
  const list = reminders
    .map(([id, time, title, copy]) => {
      const at = m.s.checks.get(id),
        on = !m.s.muted.has(id);
      const checked = Number.isFinite(kst(at)) && dayKey(kst(at)) === m.today;
      return `<div class="toDo"><div><span>${time}</span><b>${title}</b><button data-pause="${id}" aria-label="${title} 표시" aria-pressed="${on}">${on ? '사용 중' : '쉬는 중'}</button></div>
  ${on ? `<p>${copy}</p><div class="tickRow"><button aria-pressed="${checked}" data-tick="${id}">${checked ? '✓ 오늘 확인함' : '오늘 확인'}</button>${id === 'events' ? '<a href="#list/simple">간단 설문·퀴즈 ↗</a>' : id === 'trial' ? '<button data-action="trial">체험단 기록 추가</button>' : ''}</div>` : ''}
  <p class="fine">${at ? '최근 확인 ' + stamp(at) : '최근 확인 기록 없음'}</p></div>`;
    })
    .join('');
  return `<section class="mod"><div class="rowTitle"><h2>오늘의 체크리스트</h2><small>체험단 대기 ${j.trials}건</small></div>
 <p class="fine">권장 시간에 직접 확인하고 표시해 주세요. 이 기기에서만 기록되며 예약 실행이나 자동 제출은 하지 않습니다.</p>${list}</section>${routine(m)}`;
}
export function manualFields(today, trial = false) {
  return `<form id="privateEntry"><p class="modalIntro">이벤트나 체험단에 직접 응모한 내역을 남겨요. 이름, 연락처, 인증번호는 적지 마세요.</p>
 <label>구분<select id="entryKind" class="search">${['이벤트', '설문', '체험단', '퀴즈·투표', '공모전', '포인트 적립'].map((t) => `<option ${t === '체험단' && trial ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
 <label>행사명<input class="search" required maxlength="80" id="entryTitle" placeholder="예) 누리집 만족도 설문"></label>
 <label>주최 기관 <small>선택</small><input class="search" id="entryHost" maxlength="60"></label>
 <label>경품 <small>선택</small><input class="search" id="entryPrize" maxlength="80"></label>
 <label>응모일<input class="search" type="date" id="entryDate" required min="2000-01-01" max="${today}" value="${today}"></label>
 <label>마감일 <small>선택</small><input class="search" type="date" min="2000-01-01" max="2099-12-31" id="entryEnd"></label>
 <label>발표일 <small>선택</small><input class="search" type="date" min="2000-01-01" max="2099-12-31" id="entryResult"></label>
 <p class="fine">이 브라우저에만 저장됩니다. 실제 응모는 주최 측에서 진행하세요.</p>
 <button class="btnIn" type="submit">내 기록에 저장</button></form>`;
}
export function manualEntry(f, today, id) {
  const title = f.title.trim();
  if (!title || !validDate(f.day) || f.day > today) return { error: '행사명과 응모일을 확인해 주세요.' };
  if (f.end && (!validDate(f.end) || f.end < f.day)) return { error: '마감일이 응모일보다 빠릅니다.' };
  if (f.result && (!validDate(f.result) || f.result < f.day)) return { error: '발표일이 응모일보다 빠릅니다.' };
  const earned = f.type === '포인트 적립';
  const row = {
    id,
    manual: true,
    joinType: f.type,
    title,
    host: f.host.trim(),
    prizeTag: f.prize.trim(),
    deadline: f.end || '',
    announceAt: f.result || '',
    source: { label: '직접 입력', checkedAt: today },
  };
  return { row, mark: { status: earned ? 'received' : 'waiting', amount: null, doneAt: f.day } };
}
export function notes(m) {
  const j = journal(m);
  const safe = (value) =>
    String(value ?? '')
      .replace(/[\r\n\t]/g, ' ')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('|', '&#124;')
      .replaceAll('[', '&#91;')
      .replaceAll(']', '&#93;')
      .replaceAll('`', '&#96;');
  const table = [
    '# 나의 이벤트 기록 · ' + m.today,
    '',
    '직접 수령을 확인한 혜택 ' + won(j.amount),
    '',
    '| 날짜 | 제목 | 기관 | 유형 | 상태 | 마감일 | 발표·발송 | 경품 | 수령액(원) | 링크 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | ---: | --- |',
  ];
  for (const r of j.all.values()) {
    const a = j.rec(r),
      done = m.s.done.has(r.id);
    const state = done ? outcomeName(a.status) : m.s.held.has(r.id) ? '보류·확인' : '찜';
    const cells = [
      done ? a.doneAt : a.heldAt || a.savedAt,
      r.title,
      r.host,
      r.joinType,
      state,
      deadlineOf(r)?.day,
      announcement(r) || r.announceLabel,
      r.prizeTag,
      done && a.status === 'received' ? a.amount : '',
      review(r).link,
    ];
    table.push('| ' + cells.map(safe).join(' | ') + ' |');
  }
  table.push('', '## 루틴별 최근 확인', '');
  for (const [id, , t] of reminders) {
    const when = m.s.checks.get(id);
    table.push(
      '- ' +
        t +
        ' · ' +
        (m.s.muted.has(id) ? '쉬는 중' : '사용 중') +
        ' · ' +
        (when ? stamp(when) : '확인 기록 없음')
    );
  }
  return table.join('\n') + '\n';
}
