import { journal, summaries, calendar, routinePanel, historyList } from './journal.js';
import { fmt, esc as h, positive, external } from './core.js';
import {
  arrow,
  iconImage,
  amountLabel,
  label,
  out,
  factBox,
  goldBlock,
  chat,
  calendarStrip,
} from './components.js';
import { hasTopics } from './events.js';
import { read, storageOK } from './store.js';
import { icon } from './icons.js';
import { qrSvg, SITE_URL } from './util.js';
import { canMeasure, canAdvertise } from './metrics.js';

export function appDetails(m, a) {
  const id = h(a.id),
    s = m.s,
    joined = s.inviteDone.has(a.id),
    inList = s.routine.has(a.id),
    liked = s.inviteLike.has(a.id);
  const normal = a.id === 'tiktok',
    lite = a.id === 'tiktok-lite';
  const next = m.offers.filter((b) => b.id !== a.id && !s.hidden.has(b.id)).slice(0, 4);
  const qr = qrSvg(a.url, a.name + ' 초대 QR');
  const conditions = normal
    ? '만 19세 이상 신규 가입자 · 본인 인증 필요'
    : lite
      ? '초대 대상과 신규 설치 여부를 앱에서 확인하세요.'
      : a.condition;
  const steps = lite
    ? [
        '초대 링크를 열고 앱의 대상 조건을 확인하세요.',
        '신규 설치 또는 기존 가입 이력에 따라 보상이 달라질 수 있습니다.',
        '리워드 탭에서 본인 인증, 출석 등 필요한 조건과 지급 내역을 확인하세요.',
      ]
    : a.steps || [];
  return `<div class="appDetail"><div class="detailsMain">
    <div class="modalAd">${iconImage(a)}<div><b>${h(amountLabel(a))}</b><small>${h(a.amountSub || a.amountBigNote)}</small></div></div>
    ${factBox([
      ['참여 대상', conditions],
      ['추천 코드', a.code ? a.code + (normal ? ' · 가입 후 24시간 내 입력 안내' : '') : null],
      [
        '참여 방법',
        !a.code ? (lite ? '등록된 초대 링크로 참여해 본인 인증과 미션을 확인하세요.' : a.condition) : null,
      ],
      [
        '지급 방식',
        normal
          ? '리워드 잔액으로 지급됩니다. 교환 조건은 앱 안내를 확인하세요.'
          : lite
            ? '신규 가입 혜택과 출석 보너스가 구분됩니다.'
            : a.note || a.amountSub,
      ],
      ['확인일', a.checkedAt + ' 기준 · ' + a.kindLabel],
    ])}
    <p class="modalIntro">앱의 현재 조건에 따라 금액과 지급 방식이 바뀔 수 있습니다. 초대 조건 충족 시 운영자도 보상을 받습니다.</p>
    <div class="ctaRow">${a.code ? `<button data-copy="${id}" data-place="details" class="btnAlt">${icon('copy', 16)}코드 복사</button>` : ''}${out(a.url, '초대 링크 열기 ↗', 'btnIn', 'invite_click', 'details', a.id)}</div>
    <button class="btnPlain" data-joined="${id}">${joined ? '가입 완료 취소 · 홈에 다시 표시' : s.hidden.has(a.id) ? '홈에 다시 표시하기' : '이미 가입했어요 · 홈에서 숨기기'}</button>
    <div class="tags"><button data-routine="${id}" aria-pressed="${inList}">${inList ? '루틴에서 빼기' : '루틴에 추가'}</button><button data-like="${id}" aria-pressed="${liked}">${liked ? '♥ 좋아요 1' : '♡ 좋아요'}</button><button data-action="shareApp">공유</button></div>
    <p class="fine">내 조회 ${fmt(s.views.get(a.id) || 0)}회 · 이 기기 기준</p>
   </div><div class="detailsMore">
    <details class="howto" ${m.wide ? 'open' : ''}><summary>참여 순서와 주의사항</summary>
      ${factBox([
        ['예상 시간', a.spec?.minutes],
        ['난이도', a.spec?.difficulty],
        ['지원 기기', a.spec?.platform],
        ['제공사', a.company],
      ])}
      <ol>${steps.map((x) => `<li>${h(x)}</li>`).join('')}</ol>
      <p class="fine">${h((a.tips || []).join(' '))}</p><div class="tags">
        ${out(a.stores?.ios, 'App Store ↗', '', 'store_open', 'details', a.id)}${out(a.stores?.android, 'Google Play ↗', '', 'store_open', 'details', a.id)}
      </div></details>
      ${qr ? `<details class="howto qr" ${m.wide ? 'open' : ''}><summary>초대 QR 보기</summary>${qr}<p class="fine">휴대폰 카메라로 초대 링크를 여세요.</p></details>` : ''}
      ${next.length ? `<div class="nextApps"><h3>다른 가입 혜택</h3>${next.map((b) => `<button data-app="${h(b.id)}">${iconImage(b)}<span>${h(b.name)}</span><b>${h(amountLabel(b))}</b>${arrow}</button>`).join('')}</div>` : ''}
   </div></div>`;
}
function topics(m) {
  const words = m.s.words,
    hit = m.active.filter((r) => hasTopics(r, words) && !m.s.passed.has(r.id));
  return `<section class="mod topicSettings"><div class="rowTitle"><h2>관심어 알림</h2><small>이 기기에서 표시</small></div>
   <p class="hintLine">관심 있는 경품이나 기관을 등록하면 사이트를 열 때 일치하는 글을 모아드려요.</p>
   <form id="topics"><input class="search" maxlength="24" required placeholder="예) 스타벅스" aria-label="관심어" id="topic"><button class="btnIn">추가</button></form>
   <div class="tags">${words.map((w) => `<button data-word="${h(w)}" aria-label="${h(w)} 지우기">${h(w)} ×</button>`).join('')}</div>
   ${words.length ? `<a class="guideLink" href="#list/topics">관심어 이벤트 ${fmt(hit.length)}건 · 새 소식 ${fmt(hit.filter((r) => m.s.fresh.has(r.id)).length)}건 ${arrow}</a>` : ''}
  </section>`;
}
export function recordsPage(m) {
  const j = journal(m);
  const panel = m.panel;
  const otherChannels = Object.entries(m.channels).filter(([k, v]) => k !== 'kakao' && external(v?.url));
  return (
    summaries(m, j) +
    (panel === 'results'
      ? calendar(m, j)
      : panel === 'routine'
        ? routinePanel(m, j)
        : panel === 'keywords'
          ? topics(m)
          : historyList(m, j)) +
    `<section class="mod privacyNotice"><p class="fine">기록은 이 브라우저에만 저장됩니다. 사이트 데이터를 지우기 전에 내역을 저장해 두세요.</p></section>
    ${calendarStrip(m)}
   <section class="mod"><div class="rowTitle"><h2>알림과 공유</h2></div><div class="tags"><button data-action="daily">매일 8시 5분 일정 저장</button><button data-action="install">홈 화면에 추가</button><button data-action="share">사이트 공유</button>${otherChannels.map(([k, v]) => out(v.url, h(v.label || k), '', 'channel_open', 'me', k)).join('')}</div>
   <p class="fine">일정을 내려받아 기기의 캘린더에 추가하면 알림을 설정할 수 있습니다.</p></section>${chat(m)}${goldBlock(m, 'me')}
    <div class="startWrap"><a class="btnIn" href="#list/start">오늘 참여할 이벤트 찾기 ${arrow}</a></div>`
  );
}
export function criteria(m) {
  const all = m.active.length,
    winners = m.active.filter((r) => positive(r.winners));
  const total = winners.reduce((sum, r) => sum + r.winners, 0);
  const verified = m.active.filter((r) => r.src.verified).length;
  const qr = qrSvg(SITE_URL, '백수 생존 쌀먹 레이더 홈 QR');
  return (
    label('확인 기준과 개인정보', '마감과 혜택은 주최자 또는 앱의 최신 안내를 먼저 확인하세요.') +
    `<section class="mod guideBody"><h2>이벤트는 어떻게 고르나요?</h2>
    <p>한국 시간 기준 마감 전인 카드 ${fmt(all)}건 중 원문 확인 ${fmt(verified)}건, 집계 기준 ${fmt(all - verified)}건입니다. 마지막 수집일은 ${h(m.meta.referenceDate || '미확인')}입니다.</p>
    <p>같은 게시물이나 폼으로 확인한 중복을 정리합니다. 주최 기관의 공지와 집계 사이트의 안내를 구분하고, 종료 시각이 불분명한 행사는 날짜만 표시합니다. 주최 측에서 조기에 마감할 수 있습니다.</p>
    <p>마감이 가까운 행사 중 원문 확인 여부, 소요 시간과 참여 방식, 공개 당첨 인원을 기준으로 최대 3건을 골라 보여줍니다. 필요한 정보를 모르면 빠른 참여 필터에서 제외합니다.</p>
    <p>확인된 당첨 인원은 공고 ${fmt(winners.length)}건 기준 총 ${fmt(total)}명입니다. 인원 미표기 ${fmt(all - winners.length)}건은 합계에서 제외했습니다. 중복 당첨과 개인의 당첨 가능성은 알 수 없습니다.</p>
    <h2>발표와 개인 기록</h2><p>주최 측이 응모·추첨·발송을 관리합니다. 사이트에서는 원문을 열거나 개인 기록을 남겨도 주최 측에 정보가 제출되지 않습니다. 발표일과 개별 발송일을 공고에 따라 안내합니다.</p>
    <p>찜, 참여 결과, 입력한 수령액, 직접 추가한 응모, 보류·확인, 패스, 관심어, 선호 분야, 방문일과 루틴은 이 브라우저에서 관리됩니다. 최초 방문 이후 이전에 없던 카드는 NEW로 표시합니다. ${storageOK ? '' : '현재 브라우저에서는 기록 저장을 사용할 수 없습니다.'}</p>
    <h2>광고와 제휴 관계</h2><p>초대 링크 또는 추천 코드의 조건을 달성하면 운영자도 보상을 받을 수 있습니다. 각 혜택은 카드의 확인일 기준이며 가입 전 앱에서 유효한 대상과 방법을 확인하세요.</p><p>${h(m.gold.notice)}</p>
    <h2>개인정보와 외부 서비스</h2><p>이 사이트는 GitHub Pages에서 제공됩니다. 사이트를 열거나 쿠팡 상품 이미지를 불러오면 서비스 제공자에게 IP 주소 등 접속 정보가 전달될 수 있습니다. 외부 페이지에서는 해당 운영자의 개인정보 처리 기준이 적용됩니다.</p>
    ${canMeasure || canAdvertise ? `<p>선택 동의 시 ${canMeasure ? 'Google Analytics로 메뉴별 방문과 버튼 사용을 측정합니다. ' : ''}${canAdvertise ? 'Google AdSense가 광고를 표시합니다. ' : ''}쿠키가 사용될 수 있으며 동의하지 않아도 이용할 수 있습니다.</p><div class="tags"><button data-consent="yes" aria-pressed="${read('consent', '') === 'yes'}">동의</button><button data-consent="no" aria-pressed="${read('consent', '') === 'no'}">거절·철회</button></div>` : '<p>현재 별도의 외부 방문 분석 도구와 맞춤형 광고 스크립트를 사용하지 않습니다.</p>'}
    <div class="siteQr">${qr}<button data-action="share" class="btnAlt">사이트 공유</button></div></section>`
  );
}
