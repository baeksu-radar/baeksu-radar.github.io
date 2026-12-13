import {
  fmt,
  esc as h,
  positive,
  shortDay,
  stamp,
  resultText,
  announcement,
  eventSource,
  isSurvey,
  timeLeft,
  addDays,
  endLabel,
  publicRatio,
  isActive,
} from './core.js';
import { label, choice, calendarStrip, arrow, factBox, out } from './components.js';
import { icon } from './icons.js';
import { review, reviewBox, needsSteps, isTrial } from './review.js';
import { ad } from './metrics.js';

export function newFilters(filter = '') {
  return {
    type: filter === 'survey' ? '설문' : filter === 'quiz' ? '퀴즈·투표' : '',
    prize: filter === 'coffee' ? '커피·음료' : '',
    date: /^\d{4}-\d\d-\d\d$/.test(filter) ? filter : ['today', 'week'].includes(filter) ? filter : '',
    q: '',
    sort: 'closing',
    new: filter === 'new',
    topics: filter === 'topics',
    free: filter === 'free',
    quick: filter === 'quick',
    official: false,
    unseen: false,
    showPass: false,
    simple: filter === 'simple',
    trial: filter === 'trial',
    canJoin: filter === 'start',
    advanced: ['simple', 'trial', 'start'].includes(filter),
    limit: 24,
  };
}
export const hasTopics = (r, words) =>
  words.some((w) => r.searchText?.includes(w.toLowerCase().replace(/\s+/g, '')));
export function filteredRows(m) {
  const f = m.filters,
    words = f.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const until = f.date === 'week' ? addDays(m.today, 6) : null;
  const rows = m.active.filter((r) => {
    if (!f.showPass && m.s.passed.has(r.id)) return false;
    if (f.type === '설문' ? !isSurvey(r) : f.type && f.type !== r.joinType) return false;
    if (f.prize && f.prize !== r.prizeCategory) return false;
    if (
      f.date &&
      (f.date === 'week' ? r.end.day > until : r.end.day !== (f.date === 'today' ? m.today : f.date))
    )
      return false;
    if ((f.unseen || f.canJoin) && m.s.done.has(r.id)) return false;
    if (f.simple && (needsSteps(r) || (!isSurvey(r) && r.joinType !== '퀴즈·투표'))) return false;
    if (f.trial && !isTrial(r)) return false;
    if (f.canJoin && (m.s.held.has(r.id) || m.s.passed.has(r.id))) return false;
    if (f.new && !m.s.fresh.has(r.id)) return false;
    if (f.topics && !hasTopics(r, m.s.words)) return false;
    if (f.quick && !(positive(r.minutes) && r.minutes <= 5)) return false;
    if (f.free && r.login !== false) return false;
    if (f.official && !r.src.verified) return false;
    return words.every((word) => r.searchText.includes(word));
  });
  const sort = {
    fast: (a, b) => (positive(a.minutes) ? a.minutes : Infinity) - (positive(b.minutes) ? b.minutes : Infinity),
    people: (a, b) => (b.winners ?? -1) - (a.winners ?? -1),
    fresh: (a, b) =>
      Number(m.s.fresh.has(b.id)) - Number(m.s.fresh.has(a.id)) ||
      String(b.firstSeenAt || '').localeCompare(a.firstSeenAt || ''),
  }[f.sort];
  return sort ? rows.sort((a, b) => sort(a, b) || a.end.close - b.end.close) : rows;
}
function card(m, r) {
  const id = h(r.id),
    done = m.s.done.has(r.id),
    saved = m.s.saved.has(r.id),
    passed = m.s.passed.has(r.id);
  const values = [
    positive(r.minutes) ? '약 ' + fmt(r.minutes) + '분' : '시간 미확인',
    r.login === false ? '로그인 불필요' : r.login === true ? '로그인 필요' : '로그인 확인 필요',
    positive(r.winners) ? fmt(r.winners) + '명' : '인원 미표기',
  ];
  return `<article class="eventCard">
  <div class="eventBadges"><span class="due">${timeLeft(r, m.today)}</span><span>${h(r.joinType)}</span>${r.src.verified ? '<span class="sourced">원문 확인</span>' : '<span>집계 기준</span>'}${m.s.fresh.has(r.id) ? '<span class="newFlag">NEW</span>' : ''}${m.s.held.has(r.id) ? '<span>보류</span>' : ''}${passed ? '<span>패스</span>' : ''}</div>
  <button class="eventBody" data-ev="${id}">
   <span class="host">${h(r.host)} · ${h(r.channel || r.prizeCategory)}</span><b>${h(r.title)}</b>
   <span class="eventPrize">${h(r.prizeTag || '경품 정보 확인 필요')}</span>
   <span class="detailLine">${values.join(' · ')}</span>
   <span class="detailLine">${endLabel(r)} 마감${r.announceLabel ? ' · ' + h(r.announceLabel) : ''}</span>
  </button>
  <div class="cardActions">
    <button data-star="${id}" aria-pressed="${saved}" aria-label="${saved ? '찜 해제' : '찜'}">${icon('star', 17)}<span>${saved ? '찜함' : '찜'}</span></button>
    <button data-mark="${id}" aria-pressed="${done}">${icon('check', 16)}${done ? '완료 취소' : '참여 완료'}</button>
    <button class="moreBtn" data-ev="${id}">상세 보기 ${arrow}</button>
  </div></article>`;
}
export function listResults(m) {
  const f = m.filters,
    rows = filteredRows(m);
  const rest = rows.length - f.limit;
  if (m.loadError)
    return '<p class="empty">이벤트를 불러오지 못했습니다.<button data-action="reload" class="btnPlain">다시 불러오기</button></p>';
  return `<div class="resultRow"><span aria-live="polite" id="listCount">${fmt(rows.length)}건</span><button data-action="clearList">필터 초기화</button></div>
   ${
     rows.length
       ? `<div id="eventList">${rows
           .slice(0, f.limit)
           .map((r, i) => card(m, r) + (i === 7 ? ad('list') : ''))
           .join('')}</div>`
       : '<div class="empty">이 조건에 맞는 이벤트가 없습니다.<button class="btnPlain" data-action="clearList">전체 이벤트 보기</button></div>'
   }
   ${rest > 0 ? `<button class="btnAlt loadMore" data-action="more">이벤트 ${Math.min(rest, 24)}건 더 보기 · ${fmt(rest)}건 남음</button>` : ''}
   <a class="btnPlain" href="#list" data-action="up">필터로 돌아가기 ↑</a>`;
}
export function eventsPage(m) {
  const f = m.filters;
  const types = [...new Set(m.active.map((e) => e.joinType).filter(Boolean))].sort(
    (a, b) => ['퀴즈·투표', '설문'].indexOf(b) - ['퀴즈·투표', '설문'].indexOf(a)
  );
  const prizes = [...new Set(m.active.map((e) => e.prizeCategory).filter(Boolean))];
  const filterCount = [f.prize, f.new, f.topics, f.showPass, f.simple, f.trial, f.canJoin].filter(
    Boolean
  ).length;
  const surveyCount = m.active.filter(isSurvey).length;
  return (
    label(
      f.type === '설문' ? '오늘의 설문' : '마감 전 이벤트',
      m.meta.updatedAt
        ? stamp(m.meta.updatedAt) + ' 수집 · 주최 측에서 실제 마감과 접수 조건을 확인하세요.'
        : '최근 확인 시각을 불러오지 못했습니다.'
    ) +
    `<section class="mod eventFilters">
    <input class="search" id="eventSearch" type="search" maxlength="80" placeholder="제목, 주최 기관, 경품 검색" aria-label="이벤트 검색" value="${h(f.q)}">
    <div class="tags groupMain">${choice('type', '', !f.type, '전체')}${types.map((t) => choice('type', t, t === f.type, t === '설문' ? '설문 ' + fmt(surveyCount) : t)).join('')}</div>
    <div class="tags primaryFilters">${choice('date', 'today', f.date === 'today', '오늘 마감')}${choice('date', 'week', f.date === 'week', '7일 이내')}${f.date?.length === 10 ? choice('date', f.date, true, shortDay(f.date) + ' 마감 ×') : ''}
    ${[
      ['unseen', '미참여만'],
      ['free', '로그인 없이'],
      ['official', '원문 확인'],
      ['quick', '5분 이하'],
    ]
      .map(([k, t]) => choice(k, 'toggle', f[k], t))
      .join('')}</div>
    <div class="sortLine"><button data-action="advanced" aria-expanded="${f.advanced}">경품·추가 필터 ${filterCount || ''} ${f.advanced ? '−' : '＋'}</button>
    <select id="sortEvents" aria-label="이벤트 정렬">${[
      ['closing', '마감 임박순'],
      ['people', '당첨 인원순'],
      ['fast', '짧은 소요순'],
      ['fresh', '새로 확인한 순'],
    ]
      .map(([k, v]) => `<option value="${k}" ${f.sort === k ? 'selected' : ''}>${v}</option>`)
      .join('')}</select></div>
    <div class="moreFilters" ${f.advanced ? '' : 'hidden'}><div class="tags">${choice('prize', '', !f.prize, '경품 전체')}${prizes.map((t) => choice('prize', t, t === f.prize)).join('')}</div>
    <div class="tags">${choice('simple', 'toggle', f.simple, '간단 설문·퀴즈')}${choice('trial', 'toggle', f.trial, '체험단')}${choice('canJoin', 'toggle', f.canJoin, '완료·보류 제외')}${choice('new', 'toggle', f.new, '새로 본 이벤트')}${choice('showPass', 'toggle', f.showPass, '패스 포함')}${m.s.words.length ? choice('topics', 'toggle', f.topics, '내 관심어') : ''}<a href="#my/keywords">관심어 설정</a></div>${f.simple ? '<p class="fine">로그인이 필요 없고, 안내에 가입·인증·SNS 미션이 없는 설문과 퀴즈입니다. 실제 조건은 공지에서 확인하세요.</p>' : ''}</div>
    ${f.type === '설문' ? '<p class="fine">제목에 설문·만족도 조사 등이 있는 복합 참여도 포함합니다.</p>' : ''}
    <div id="results">${listResults(m)}</div></section>${calendarStrip(m)}`
  );
}
const stateNames = { waiting: '발표 대기', won: '당첨', received: '수령', lost: '미당첨' };
export const outcomeName = (value) => stateNames[value] || stateNames.waiting;
export function eventDetails(m, r) {
  const id = h(r.id);
  const s = m.s,
    done = s.done.has(r.id),
    passed = s.passed.has(r.id);
  if (r.archived)
    return `<p class="modalIntro">초기 버전에서 저장한 행사입니다. 공개 목록에서 빠져 상세 정보가 남아 있지 않습니다.</p><button class="btnAlt" data-remove="${id}">이 기기에서 기록 지우기</button>`;
  const src = eventSource(r),
    open = isActive(r, Date.now()),
    checked = r.source?.checkedAt?.slice(0, 10);
  const rec = s.records.get(r.id) || {},
    ratio = publicRatio(r);
  const login = r.login === false ? '로그인 불필요' : r.login === true ? '로그인 필요' : '로그인 확인 필요';
  const allPrizes = Array.isArray(r.prizes) ? r.prizes.join(' · ') : '';
  const when = announcement(r),
    canAdd = when && when >= m.today;
  const check = review(r),
    held = s.held.has(r.id);
  const extraLinks =
    check.status === 'block'
      ? []
      : [
          ...new Set(
            [src.ref, src.official, ...(r.also || [])].filter(
              (v) => v && v !== check.link && (!check.onlyEvidence || v === check.proof)
            )
          ),
        ];
  const entry =
    open && check.link
      ? out(
          check.link,
          h(check.label) + ' ↗',
          'btnIn ink',
          check.onlyEvidence ? 'evidence_open' : 'event_open',
          'details'
        )
      : '';
  const prog = done
    ? `<div class="statusBox"><h3>응모 결과</h3><div class="tags">${Object.entries(stateNames)
        .map(
          ([v, name]) =>
            `<button data-outcome="${v}" aria-pressed="${(rec.status || 'waiting') === v}">${name}</button>`
        )
        .join(
          ''
        )}</div>${rec.status === 'received' ? `<form id="receipt"><label>확인한 수령액 <span class="fine">선택 · 원</span><input inputmode="numeric" type="number" min="0" max="999999999" step="1" id="received" value="${h(rec.amount ?? '')}" placeholder="금액 미입력"></label><button class="btnAlt" type="submit">저장</button></form>` : ''}</div>`
    : '';
  return `<span class="tag ${src.verified ? 'green' : ''}">${src.verified ? '원문 확인' : '집계 정보 · 원문 확인 필요'} · ${shortDay(checked)}</span>
   <h3 class="eventTitle">${h(r.title)}</h3><div class="prize">${h(allPrizes || r.prizeTag || '경품 미표기')}</div>
   ${factBox([
     ['주최', r.host || '확인 필요'],
     ['응모일', done ? rec.doneAt || '기록 없음' : null],
     ['마감', r.manual && !r.deadline ? null : (open || r.manual ? '' : '접수 종료 · ') + endLabel(r)],
     [
       '참여 조건',
       r.manual ? null : login + ' · ' + (positive(r.minutes) ? '약 ' + r.minutes + '분' : '시간 미확인'),
     ],
     ['참여 대상', r.eligibility || null],
     ['참여 방법', [r.joinType, r.channel].filter(Boolean).join(' · ')],
     ['당첨 인원', positive(r.winners) ? fmt(r.winners) + '명' : '미표기'],
     ['발표 안내', resultText(r, m.today)],
   ])}
   ${r.source?.discovery ? `<p class="fine">처음 확인 ${shortDay(r.firstSeenAt?.slice(0, 10))} · 주최 측 공지와 대조</p>` : ''}
   ${r.notes ? `<p class="modalIntro">${h(r.notes)}</p>` : ''}
   ${ratio && check.status !== 'block' ? `<p class="notice">${h(ratio.text)} · ${h(ratio.at)} 확인. 중복 참여가 있을 수 있어 당첨 확률로 해석할 수 없습니다. ${out(ratio.url, '출처 보기', 'textLink', 'evidence_open', 'details')}</p>` : ''}
   ${r.manual ? '<p class="noteDark">이 기기에서 직접 추가한 기록입니다.</p>' : reviewBox(r)}
   ${
     r.manual
       ? ''
       : `<div class="ctaRow"><button class="btnAlt" data-star="${id}">${icon('star', 17)}${s.saved.has(r.id) ? '찜 해제' : '찜하기'}</button>${entry}</div>
   ${!open && check.link ? out(check.link, '종료된 행사 안내 보기 ↗', 'btnPlain', 'evidence_open', 'details') : ''}
   <div class="ctaRow"><button class="btnAlt" data-mark="${id}">${done ? '참여 완료 취소' : '참여를 마쳤어요'}</button>${!done && !r.manual && (open || held) ? `<button class="btnAlt compact" aria-pressed="${held}" data-hold="${id}">${held ? '보류 해제' : '보류·확인'}</button>` : ''}${!done && !r.manual && (open || passed) ? `<button class="btnAlt compact" data-pass="${id}">${passed ? '패스 취소' : '패스'}</button>` : ''}</div>`
   }
   <p class="noteDark">주최 측에서 직접 응모한 뒤 완료를 표시하세요. 이 기기에서 표시를 바꿔도 실제 응모에는 영향이 없습니다.</p>
   ${prog}
   ${r.resultUrl && check.status !== 'block' ? out(r.resultUrl, '발표 결과 확인 ↗', 'btnIn', 'result_open', 'result') : ''}
   <div class="tags">
   ${check.status !== 'block' && open && r.deadline ? `<button data-calendar="deadline">마감 알림 저장</button>` : ''}${check.status !== 'block' && canAdd ? '<button data-calendar="announce">발표 일정 저장</button>' : ''}
   ${r.manual || check.status === 'block' ? '' : '<button data-action="shareEvent">공유</button>'}</div>
   <div class="sourceBox">${h(r.source?.label || '등록 정보')} · ${h(checked || '확인일 미상')} ${extraLinks.map((v, i) => out(v, v === src.official ? '공식 공지 ↗' : '출처 ' + (i + 1) + ' ↗', 'textLink', 'evidence_open', 'details')).join(' ')}</div>
   ${done || s.saved.has(r.id) || passed || held ? `<button class="btnPlain" data-remove="${id}">내 기록에서 지우기</button>` : ''}`;
}
