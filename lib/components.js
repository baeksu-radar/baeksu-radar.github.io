import {
  fmt,
  won,
  esc,
  positive,
  dayWord,
  shortDay,
  stamp,
  external,
  goldPreview,
  labelFor,
  prizeLine,
  deadlineOf,
  announcement,
  isSurvey,
  addDays,
  weekday,
  streak,
} from './core.js';
import { icon, art } from './icons.js';
import { ad } from './metrics.js';

export const h = esc;
export const arrow = icon('arrow', 14);
export const label = (caption, subtitle = '') =>
  `<header class="innerHero"><h1>${h(caption)}</h1>${subtitle ? `<p>${h(subtitle)}</p>` : ''}</header>`;
export const factBox = (entries) =>
  `<ul class="facts">${entries
    .filter(([, v]) => v != null && v !== '')
    .map(([key, value]) => `<li><b>${h(key)}</b><span>${h(value)}</span></li>`)
    .join('')}</ul>`;
export const choice = (group, value, active, text) =>
  `<button type="button" data-filter="${h(group)}" data-value="${h(value)}" aria-pressed="${!!active}">${h(text ?? value)}</button>`;
export function out(url, text, cls, kind, placement, offer = '') {
  const link = external(url, kind !== 'event_open' && kind !== 'evidence_open' && kind !== 'result_open');
  if (!link) return '';
  const affiliate = ['invite_click', 'product_click', 'goldbox_click'].includes(kind);
  return `<a class="${h(cls)}" href="${h(link)}" rel="${affiliate ? 'nofollow sponsored ' : ''}noopener" target="_blank" data-track="${h(kind)}" data-place="${h(placement)}" data-offer="${h(offer)}">${text}</a>`;
}
export function menu(tab) {
  return [
    ['home', '홈', 'home', '#top'],
    ['apps', '앱테크', 'coin', '#affiliate'],
    ['events', '이벤트', 'gift', '#list'],
    ['shop', '쿠팡 특가', 'bag', '#goldbox'],
    ['me', '내 기록', 'user', '#my'],
  ]
    .map(
      ([key, text, im, hash]) =>
        `<a href="${hash}" data-to="${key}" ${key === tab ? 'aria-current="page"' : ''}>${icon(im, 20)}${text}</a>`
    )
    .join('');
}
export function headline(m) {
  const remaining = m.picks.filter((r) => !m.s.done.has(r.id));
  const complete = m.picks.length && !remaining.length;
  const hasMinutes = remaining.length && remaining.every((r) => positive(r.minutes));
  const total = remaining.reduce((a, r) => a + (r.minutes || 0), 0);
  const today = m.picks.length && deadlineOf(m.picks[0]).day === m.today;
  const heading = m.loadError
    ? '이벤트를 불러오지 못했어요'
    : !m.picks.length
      ? '새 소식을 기다리고 있어요'
      : complete
        ? `오늘 추천 <em>${m.picks.length}건 완료</em>`
        : `${today ? '오늘 마감' : '마감 임박'} 추천 <em>${remaining.length}건</em>`;
  const sub = m.loadError
    ? '다시 불러오기'
    : complete
      ? '내 발표 일정 확인'
      : m.picks.length
        ? (hasMinutes ? '예상 ' + total + '분 · ' : '') + '바로 고르기'
        : '최근 확인일과 기준 보기';
  const action = m.loadError ? 'reload' : complete ? 'results' : m.picks.length ? 'jump' : 'criteria';
  return `<h1 class="sr">백수 생존 쌀먹 레이더</h1><button class="hero" data-action="${action}"><span class="artZone">${art}</span><span class="heroDate">${dayWord(m.today)}　·　${m.loadError ? '확인 중' : '이벤트 ' + fmt(m.active.length) + '건'}</span><strong>${heading}</strong><span class="hsub">${sub}${arrow}</span></button>`;
}
export function iconImage(a) {
  return /^[a-z0-9_-]+$/i.test(a.id) ? `<img src="./icons/${a.id}.png" width="32" height="32" alt="">` : '';
}
export function amountLabel(r) {
  return r.id === 'tiktok' && positive(r.amount)
    ? won(r.amount) + ' 상당'
    : r.id === 'tiktok-lite' && positive(r.amount)
      ? won(r.amount)
      : r.amountLabel || '혜택 확인';
}
function amountHTML(r) {
  if (['tiktok', 'tiktok-lite'].includes(r.id) && positive(r.amount))
    return `${fmt(r.amount)}<small>${r.id === 'tiktok' ? '원 상당' : '원'}</small>`;
  return h(r.amountLabel || '조건 확인');
}
export function appCards(m, all = false) {
  const entries = m.offers.filter((a) => all || !m.s.hidden.has(a.id));
  if (!entries.length) return '';
  const on = all ? 'apps' : 'home';
  const cards = entries
    .map((r) => {
      const id = h(r.id);
      const condition =
        r.id === 'tiktok'
          ? '리워드 잔액 · 신규 대상'
          : r.id === 'tiktok-lite'
            ? '신규 혜택 · 출석 별도'
            : r.condition || r.kindLabel || '지급 조건 확인';
      const call = r.code
        ? `<button class="offerGo" data-copy="${id}" data-place="${on}">${icon('copy', 13)}추천 코드 복사</button>`
        : out(r.url, icon('link', 13) + '초대 링크 열기', 'offerGo', 'invite_click', on, r.id);
      return `<div class="offer"><button class="offerInfo" data-app="${id}"><span class="appTag">${iconImage(r)}${h(r.name)}${arrow}</span><span class="value">${amountHTML(r)}</span><span class="condition">${h(condition)}</span>${all ? `<span class="fine">${m.s.inviteDone.has(r.id) ? '가입 완료 · ' : ''}${h(r.kindLabel)} · ${shortDay(r.checkedAt)} 확인</span>` : ''}</button>${call}</div>`;
    })
    .join('');
  const dates = [...new Set(entries.map((a) => a.checkedAt))];
  const compared = m.offers.length === 2 ? '두 앱 비교' : '전체 ' + m.offers.length + '개';
  const title = all
    ? `<small>${entries.length}개 앱</small>`
    : `<a class="showAll" href="#affiliate">${compared} ${arrow}</a>`;
  return `<section class="mod affiliates"><div class="rowTitle"><h2>신규 가입 혜택 <span class="flag">광고</span></h2>${title}</div><div class="offers ${entries.length === 1 ? 'single' : ''}">${cards}</div><p class="adnote">초대 조건 충족 시 운영자도 보상을 받습니다.　${dates.length === 1 ? shortDay(dates[0]) + ' 기준' : '조건·확인일은 상세에서 확인'}</p></section>`;
}
export function appsPage(m) {
  const active = m.offers;
  const pair = active.some((r) => r.id === 'tiktok') && active.some((r) => r.id === 'tiktok-lite');
  return (
    label(
      '내게 맞는 가입 혜택',
      '신규 대상 여부와 지급 조건을 앱에서 먼저 확인하세요. 혜택마다 가입 이력과 본인 인증 기준이 달라요.'
    ) +
    (appCards(m, true) || '<div class="mod empty">현재 확인할 수 있는 가입 혜택이 없습니다.</div>') +
    (active.length
      ? `<section class="mod"><div class="rowTitle"><h2>가입 전에 확인할 차이</h2></div>${factBox(active.map((a) => [a.name, a.id === 'tiktok' ? '만 19세 이상 신규 계정과 본인 인증이 필요합니다. 리워드 잔액으로 지급돼요.' : a.id === 'tiktok-lite' ? '초대 링크로 참여합니다. 신규 혜택과 출석 라운드 보상은 각각 확인하세요.' : a.condition + ' · ' + a.note]))}
  ${pair ? '<a href="./guides/tiktok/" class="guideLink" data-track="guide_read" data-place="apps">틱톡과 틱톡 라이트, 조건과 지급 방식 비교 ' + arrow + '</a>' : ''}
  <div class="rowTitle"><h2>이미 쓰는 앱은 홈에서 숨기기</h2></div>
  <div class="tags">${active.map((a) => `<button data-hide="${h(a.id)}" aria-pressed="${m.s.hidden.has(a.id)}">${h(a.name)} ${m.s.hidden.has(a.id) ? '다시 표시' : '숨기기'}</button>`).join('')}</div>
  <div class="resetRow"><a class="btnIn" href="#top">홈에서 확인하기</a></div></section>`
      : '') +
    routine(m) +
    chat(m)
  );
}
function tile(r) {
  if (isSurvey(r)) return ['survey', 1];
  if (/듣기|오디오/.test(r.title)) return ['listen', 0];
  return r.joinType === '퀴즈·투표' ? ['vote', 2] : r.joinType === '댓글·SNS' ? ['chat', 3] : ['gift', 0];
}
export function picksBlock(m) {
  const rows = m.picks,
    done = m.s.done;
  if (!rows.length)
    return `<section class="mod empty">${m.loadError ? '지금은 이벤트 목록을 확인할 수 없습니다.' : '확인된 마감 전 추천이 없어요.'}<a class="btnPlain" href="#list">전체 목록 확인하기</a></section>`;
  const doneCount = rows.filter((x) => done.has(x.id)).length;
  if (doneCount === rows.length) {
    const next = rows
      .filter((r) => announcement(r))
      .sort((a, b) => announcement(a).localeCompare(announcement(b)))[0];
    const content = next
      ? `<b>${shortDay(announcement(next))}</b>${h(labelFor(next))} · ${/발송/.test(next.announceLabel || '') ? '발송 예정' : '발표 예정'}`
      : '참여한 이벤트의 발표 안내 확인하기';
    return `<section class="mod afterDone"><div class="rowTitle"><h2>${icon('check', 18)}오늘 추천 ${doneCount}건을 마쳤어요</h2><a href="#my" class="showAll">기록 보기 ${arrow}</a></div><a class="finishNote" href="#my/results"><span>${content}</span>${arrow}</a></section>`;
  }
  return `<section class="mod picks" id="picked"><div class="rowTitle"><h2>${deadlineOf(rows[0]).day === m.today ? '오늘 마감' : '마감 임박'} 이벤트</h2><a href="#list" class="showAll">전체 보기 ${arrow}</a></div>
  <div class="pickList">${rows
    .map((r) => {
      const [im, color] = tile(r),
        id = h(r.id),
        title = labelFor(r);
      const marked = done.has(r.id);
      return `<div class="pickRow"><button class="pickOpen" data-ev="${id}"><span class="eventIcon p${color}">${icon(im, 19)}</span><span class="pickInfo"><b>${h(title)}</b><small>${h(prizeLine(r))}</small></span></button><button class="pass ${marked ? 'completed' : ''}" data-ev="${id}" aria-label="${h(title)} 상세 보기">${marked ? icon('check', 14) + '완료' : (positive(r.minutes) ? fmt(r.minutes) + '분' : '보기') + icon('arrow', 12)}</button></div>`;
    })
    .join(
      ''
    )}</div>${doneCount ? `<div class="nudge">${icon('check', 16)}<span>${doneCount}건 완료 · 발표 안내 저장</span><a href="#my/results">내 기록 보기</a></div>` : ''}</section>`;
}
export function productCards(list, where, full = false) {
  return list
    .map((p) => {
      const thumb = p.image
        ? `<img alt="" src="${h(p.image)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
        : '';
      const text = `<span class="picture">${icon('bag', 28)}${thumb}</span>${full ? `<span class="category">${h(p.category)}${p.isRocket ? '<em>로켓배송</em>' : ''}</span>` : ''}<span class="name">${h(p.name)}</span><b>${p.price ? won(p.price) : '가격 확인'}</b>`;
      return out(p.url, text, 'shopItem', 'product_click', where);
    })
    .join('');
}
export function goldLink(m, where = 'shop') {
  return out(m.gold.link, '쿠팡에서 오늘의 골드박스 보기 ↗', 'btnIn berry', 'goldbox_click', where);
}
export function goldBlock(m, where = 'home') {
  const d = m.gold,
    items = d.items;
  if (!items.length && !d.link) return '';
  const totalLabel = items.length ? fmt(items.length) + '개 모두 보기' : '특가 보기';
  const preview = goldPreview(items, m.s.category);
  return `<section class="mod shop"><div class="rowTitle"><h2>쿠팡 골드박스 <span class="flag rose">광고</span></h2><a href="#goldbox" class="showAll">${totalLabel} ${arrow}</a></div>
    <p class="adnote">${h(d.notice)}</p>
    ${items.length ? `<div class="goods">${productCards(preview, where)}</div><p class="tip">${stamp(d.updatedAt)} 기준 · ${d.recent ? '이전 특가입니다. ' : ''}현재 가격은 쿠팡에서 확인하세요.</p>` : `<p class="noFeed">오늘의 상품은 쿠팡에서 먼저 확인할 수 있어요.</p>${goldLink(m, where)}`}</section>`;
}
export function shopResults(m) {
  const f = m.shop;
  const term = f.term.toLowerCase().replace(/\s/g, '');
  const items = m.gold.items.filter(
    (r) =>
      (!f.category || r.category === f.category) &&
      (!f.rocket || r.isRocket) &&
      (!term || (r.name + r.category).toLowerCase().replace(/\s/g, '').includes(term))
  );
  if (f.sort)
    items.sort((a, b) =>
      a.price == null ? 1 : b.price == null ? -1 : (a.price - b.price) * (f.sort === 'low' ? 1 : -1)
    );
  return `<div class="resultRow"><span role="status">${fmt(items.length)}개 상품</span><button data-action="clearShop">선택 초기화</button></div>
  ${items.length ? `<div class="goods fullGrid" id="goldboxList">${productCards(items, 'shop', true)}</div>` : '<div class="empty">이 조건에 맞는 상품이 없어요.</div>'}`;
}
export function shopPage(m) {
  const d = m.gold,
    f = m.shop,
    categories = [...new Set(d.items.map((r) => r.category))];
  const sub = d.items.length
    ? stamp(d.updatedAt) +
      ' 기준 · ' +
      (d.recent ? '지난 특가입니다. ' : '') +
      '가격과 재고는 결제 전 쿠팡에서 확인하세요.'
    : '상품 목록이 갱신되면 이곳에 표시됩니다.';
  return (
    label('쿠팡 골드박스' + (d.items.length ? ' ' + fmt(d.items.length) + '개' : ''), sub) +
    `<section class="mod allGold"><p class="goldDisclosure"><span class="flag rose">광고</span> ${h(d.notice)}</p>
   ${
     d.items.length
       ? `<input class="search" id="shopSearch" type="search" maxlength="80" placeholder="상품명 또는 카테고리 검색" aria-label="골드박스 상품 검색" value="${h(f.term)}">
   <div class="tags">${choice('category', '', !f.category, '전체')}${categories.map((c) => choice('category', c, c === f.category)).join('')}</div>
   <div class="sortLine"><button data-action="rocket" aria-pressed="${f.rocket}"><span class="checkSquare">${f.rocket ? icon('check', 14) : ''}</span>로켓배송</button><select aria-label="상품 정렬" id="sortShop"><option value="">기본 순서</option><option value="low" ${f.sort === 'low' ? 'selected' : ''}>낮은 가격순</option><option value="high" ${f.sort === 'high' ? 'selected' : ''}>높은 가격순</option></select></div>
   ${f.category || m.s.category ? `<button class="pref" data-action="preference">${f.category && m.s.category !== f.category ? h(f.category) + ' 먼저 홈에 표시하기' : '홈 선호 분야 해제 · ' + h(m.s.category)}</button>` : ''}<div id="shopResults">${shopResults(m)}</div>`
       : '<div class="empty">최근 상품 표시 기간이 끝났거나 갱신 중입니다.</div>'
   }
   ${goldLink(m)}</section>${chat(m)}<section class="mod"><a class="btnAlt" href="#list">오늘의 이벤트 둘러보기</a></section>`
  );
}
export function chat(m) {
  const room = m.channels?.kakao;
  if (!room?.url) return '';
  return out(
    room.url,
    icon('chat', 23) +
      '<span><b>내일의 이벤트와 핫딜 알림</b><small>카카오 오픈채팅으로 소식 받기</small></span>' +
      icon('arrow', 16),
    'chatline',
    'channel_open',
    m.tab,
    'kakao'
  );
}
export function shortcuts(m) {
  const hits = m.s.words.length
    ? m.active.filter(
        (row) =>
          m.s.words.some((word) => row.searchText.includes(word.toLowerCase().replace(/\s+/g, ''))) &&
          !m.s.passed.has(row.id)
      )
    : [];
  const quick = [
    ['survey', '설문', m.active.filter(isSurvey).length],
    ['quiz', '퀴즈·투표', m.active.filter((r) => r.joinType === '퀴즈·투표').length],
    ['coffee', '커피·음료', m.active.filter((r) => r.prizeCategory === '커피·음료').length],
  ];
  return `<section class="mod"><div class="rowTitle"><h2>원하는 이벤트 더 찾기</h2><a class="showAll" href="#list">${fmt(m.active.length)}건 ${arrow}</a></div>
    <div class="shortcuts">${quick.map(([filter, t, n]) => `<a href="#list/${filter}">${t}<b>${fmt(n)}건</b></a>`).join('')}</div>
    <div class="tags">${m.s.fresh.size ? `<a href="#list/new">새로 본 이벤트 ${m.s.fresh.size}건</a>` : ''}<a href="#list/today">오늘 마감</a><a href="#list/quick">5분 이하</a><a href="#list/free">로그인 없이</a>${m.s.words.length ? '<a href="#list/topics">관심어 ' + fmt(hits.length) + '건 · 새 소식 ' + fmt(hits.filter((r) => m.s.fresh.has(r.id)).length) + '건</a>' : ''}</div></section>`;
}
export function calendarStrip(m) {
  const counts = new Map();
  for (const row of m.active) {
    const day = deadlineOf(row).day;
    counts.set(day, 1 + (counts.get(day) || 0));
  }
  return `<section class="mod calendar"><div class="rowTitle"><h2>이번 주 마감</h2><a class="showAll" href="#my/results">발표 일정 ${arrow}</a></div><div class="week">${Array.from(
    { length: 7 },
    (_, i) => {
      const d = addDays(m.today, i);
      return `<a href="#list/${d}" aria-label="${h(dayWord(d))} 마감 ${counts.get(d) || 0}건"><span>${i ? weekday(d) : '오늘'}</span><b>${parseInt(d.slice(-2))}</b><small>${counts.get(d) || 0}건</small></a>`;
    }
  ).join('')}</div></section>`;
}
export function routine(m) {
  const entries = m.offers.filter((r) => m.s.routine.has(r.id));
  const done = entries.filter((r) => m.s.routineDone.has(r.id)).length;
  return `<section class="mod routine"><div class="rowTitle"><h2>내 앱테크 루틴</h2><small>오늘 ${done} / ${entries.length}개</small></div>
   ${entries.length ? `<progress max="${entries.length}" value="${done}" aria-label="앱테크 진행률"></progress>` + entries.map((r) => `<div class="routineRow"><button data-check="${h(r.id)}" aria-label="${h(r.name)} 오늘 루틴 완료" aria-pressed="${m.s.routineDone.has(r.id)}">${icon('check', 14)}</button><button data-app="${h(r.id)}">${iconImage(r)}${h(r.name)}</button><button data-routine="${h(r.id)}">빼기</button></div>`).join('') : '<p class="hintLine">앱 상세에서 루틴에 추가한 뒤 매일 체크해 보세요.</p>'}
   <p class="fine">연속 방문 ${streak(m.s.days, m.today)}일 · 루틴 체크는 한국 시간 자정에 초기화돼요.</p></section>`;
}
export function home(m) {
  const done = m.picks.length && m.picks.every((r) => m.s.done.has(r.id));
  return `${headline(m)}<div class="homeGrid">
   <div class="front">${appCards(m)}${picksBlock(m)}${done ? chat(m) : ''}</div>
   <div class="deals">${goldBlock(m)}${shortcuts(m)}${!done ? chat(m) : ''}</div>
   <div class="across">${calendarStrip(m)}${m.s.routine.size ? routine(m) : ''}
    <section class="mod guideList"><div class="rowTitle"><h2>시작하기 전에 알아두세요</h2></div>
    <a href="./guides/tiktok/" data-track="guide_read" data-place="home">틱톡과 틱톡 라이트, 어떤 차이가 있나요? ${arrow}</a>
    <a href="./guides/events/" data-track="guide_read" data-place="home">설문 이벤트에 응모하고 결과를 확인하는 법 ${arrow}</a></section>
    ${ad('bottom')}
   </div></div>`;
}
