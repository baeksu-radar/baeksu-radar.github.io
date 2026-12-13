import {
  dayKey,
  kst,
  addDays,
  esc as h,
  terms,
  normalizeEvents,
  eventSource,
  isActive,
  liveOffers,
  deadlineOf,
  rankForHome,
  readGold,
  validDate,
} from './lib/core.js';
import { write, loadState, sync, record, toggle, storageOK } from './lib/store.js';
import { menu, out, home, appsPage, shopPage, shopResults } from './lib/components.js';
import { eventDetails, eventsPage, newFilters, listResults } from './lib/events.js';
import { appDetails, recordsPage, criteria } from './lib/personal.js';
import { notes, manualEntry, manualFields, reminders } from './lib/journal.js';
import { review, canDisplay } from './lib/review.js';
import { icon } from './lib/icons.js';
import { activate, measure, mountAds, consent } from './lib/metrics.js';
import { SITE_URL, downloadText, dailyIcsText, eventIcsText, copy, share } from './lib/util.js';

const q = (selector) => document.querySelector(selector);
const sheet = q('#sheet'),
  modal = q('#modal'),
  main = q('#main');
const today = dayKey();
const blankShop = () => ({ term: '', category: '', sort: '', rocket: false });
const m = {
  tab: 'home',
  today,
  s: loadState(today),
  meta: {},
  offers: [],
  gold: { items: [] },
  channels: {},
  active: [],
  byId: new Map(),
  picks: [],
  filters: newFilters(),
  shop: blankShop(),
  date: '',
  month: today.slice(0, 7),
  panel: 'results',
  resultFilter: 'all',
  loadError: false,
};
const pages = { home, events: eventsPage, apps: appsPage, shop: shopPage, me: recordsPage, criteria };
const hashMap = {
  top: 'home',
  home: 'home',
  list: 'events',
  events: 'events',
  affiliate: 'apps',
  apps: 'apps',
  goldbox: 'shop',
  shop: 'shop',
  my: 'me',
  me: 'me',
  criteria: 'criteria',
  notice: 'criteria',
};
let activeItem,
  toastTimer,
  installPrompt,
  loading = false,
  ready = false,
  lastRefresh = 0,
  clockTimer,
  feed = null,
  normal = null,
  renderedDay = today;
const byID = (id) => m.s.records.get(id)?.row || m.byId.get(id) || m.byId.get(normal?.alias.get(id));
const appID = (id) => m.offers.find((r) => r.id === id);
const track = (name, from = m.tab, offer = '') => measure(name, from, offer, m.s.returning);
const safeId = (value) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return '';
  }
};
function toast(text) {
  if (!text) return;
  const node = q('#snack');
  (sheet.open ? sheet : document.body).append(node);
  node.textContent = text;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    node.hidden = true;
  }, 2700);
}
function rememberScroll() {
  const scroll = window.scrollY;
  return () => window.scrollTo(0, scroll);
}
function chrome() {
  q('#appNav').innerHTML = menu(m.tab);
  q('#wideNav').innerHTML = menu(m.tab);
  const channel = out(
    m.channels.kakao?.url,
    icon('bell', 14) + '핫딜 알림',
    'alert',
    'channel_open',
    'header',
    'kakao'
  );
  q('#headerAction').innerHTML = channel || '<a href="#my" class="alert">' + icon('bell', 14) + '내 일정</a>';
  q('#updated').textContent = m.meta.referenceDate ? ' · 이벤트 자료 ' + m.meta.referenceDate : '';
}
function prepare(now) {
  const day = dayKey(now);
  if (day !== renderedDay) {
    m.s = loadState(day);
    m.today = day;
    renderedDay = day;
    m.month = day.slice(0, 7);
    m.date = '';
  }
  m.active = normal.all
    .filter((e) => isActive(e, now) && canDisplay(e, now))
    .map((e) => ({ ...e, src: eventSource(e), searchText: terms(e), end: deadlineOf(e) }))
    .sort((a, b) => a.end.close - b.end.close);
  m.byId = new Map(normal.all.map((e) => [e.id, e]));
  sync(m.s, normal, m.active, m.today);
  m.picks = rankForHome(
    m.active.filter((r) => !m.s.passed.has(r.id) && !m.s.held.has(r.id) && review(r).link),
    m.today
  );
  m.offers = liveOffers(feed.apps);
  m.gold = readGold(feed.gold, feed.apps?.coupang, now);
  m.channels = feed.retention?.channels || {};
  if (!m.gold.items.some((i) => i.category === m.shop.category)) m.shop.category = '';
}
function draw(keep = false) {
  const initial = rememberScroll();
  m.wide = matchMedia('(min-width:850px)').matches;
  chrome();
  main.dataset.page = m.tab;
  main.innerHTML = (pages[m.tab] || home)(m);
  mountAds();
  if (keep) initial();
  else window.scrollTo(0, 0);
}
function close() {
  if (sheet.open) sheet.close();
  if (q('#snack')?.parentNode === sheet) {
    document.body.append(q('#snack'));
    q('#snack').hidden = true;
  }
  activeItem = null;
  modal.replaceChildren();
  document.documentElement.classList.remove('showing');
}
function show(title, body, kind, id, keep = false) {
  const previous = modal.scrollTop;
  activeItem = { kind, id };
  sheet.dataset.kind = kind;
  modal.innerHTML = `<div class="modalHeading"><h2 id="modalTitle">${h(title)}</h2><button aria-label="닫기" data-action="close" class="xbtn">${icon('close', 19)}</button></div>${body}`;
  if (!sheet.open) sheet.showModal();
  document.documentElement.classList.add('showing');
  q('#modal .xbtn').focus({ preventScroll: true });
  modal.scrollTop = keep ? previous : 0;
}
function openEvent(id, keep = false) {
  const row = byID(id);
  if (!row && ![m.s.saved, m.s.done, m.s.held, m.s.passed].some((set) => set.has(id))) {
    show(
      '이벤트 안내',
      '<p class="modalIntro">해당 행사가 종료됐거나 주소가 바뀌었습니다.</p><a href="#list" class="btnIn">진행 중인 이벤트 보기</a>',
      'info'
    );
    return;
  }
  if (!keep) track('event_detail');
  show('이벤트 상세', eventDetails(m, row || { id, archived: true }), 'event', row?.id || id, keep);
}
function openApp(id, keep = false) {
  const a = appID(id);
  if (!a) {
    toast('현재 확인할 수 없는 혜택입니다.');
    return;
  }
  if (!keep) {
    m.s.views.set(id, (Number(m.s.views.get(id)) || 0) + 1);
    write('views', Object.fromEntries(m.s.views));
    track('invite_detail', m.tab, id);
  }
  show(a.name + ' 신규 혜택', appDetails(m, a), 'app', id, keep);
}
function route() {
  if (!ready) return;
  close();
  const [slug, param = ''] = location.hash.slice(1).split('/');
  const from = safeId(param);
  m.tab = hashMap[slug] || 'home';
  if (m.tab === 'events') m.filters = newFilters(from);
  if (m.tab === 'shop') m.shop = blankShop();
  if (m.tab === 'me') {
    m.panel =
      from === 'waiting'
        ? 'entries'
        : ['saved', 'passed', 'keywords', 'holds', 'entries', 'routine'].includes(from)
          ? from
          : 'results';
    m.resultFilter = from === 'waiting' ? 'waiting' : 'all';
    m.date = '';
    m.month = m.today.slice(0, 7);
  }
  draw();
  if (slug === 'app' || slug === 'event') {
    const id = from;
    history.replaceState(null, '', '#top');
    if (slug === 'app') openApp(id);
    else openEvent(id);
  }
  track('screen_view');
}
function go(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}
async function request(path) {
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), 12500);
  try {
    const response = await fetch(path, { cache: 'no-store', signal: controller.signal });
    if (!response.ok) throw new Error('feed');
    return await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(deadline);
  }
}
function timeCheck() {
  clearTimeout(clockTimer);
  const now = Date.now();
  const critical = Math.min(kst(addDays(m.today, 1)), m.active[0]?.end.close || Infinity);
  // Keep a visible page fresh when an event closes, without polling in background tabs.
  const delta = Math.min(900000, Math.max(1200, critical - now + 600));
  clockTimer = setTimeout(() => {
    if (
      document.hidden ||
      sheet.open ||
      ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)
    ) {
      clockTimer = setTimeout(timeCheck, 60000);
      return;
    }
    if (dayKey() !== m.today || Date.now() - lastRefresh >= 900000) load();
    else {
      prepare(Date.now());
      draw(true);
      timeCheck();
    }
  }, delta);
}
async function load() {
  if (loading) return;
  loading = true;
  const [events, apps, gold, retention] = await Promise.all(
    ['events.json', 'affiliates.json', 'goldbox.json', 'retention.json'].map(request)
  );
  const data = Array.isArray(events?.events) ? events : feed?.events;
  feed = {
    events: data,
    apps: apps || feed?.apps,
    gold: gold || feed?.gold,
    retention: retention || feed?.retention,
  };
  m.loadError = !data;
  m.meta = { referenceDate: data?.referenceDate, updatedAt: data?.updatedAt };
  normal = normalizeEvents(data?.events);
  prepare(Date.now());
  lastRefresh = Date.now();
  loading = false;
  if (ready) {
    if (!sheet.open) draw(true);
  } else {
    ready = true;
    route();
    if (!storageOK) toast('브라우저 저장을 사용할 수 없어 닫으면 기록이 사라질 수 있어요.');
  }
  timeCheck();
}
function refreshEvents() {
  const node = q('#results');
  if (node) {
    node.innerHTML = listResults(m);
    mountAds();
  }
}
function filter(group, value) {
  if (group === 'category') {
    m.shop.category = m.shop.category === value ? '' : value;
  } else {
    const f = m.filters;
    f[group] = value === 'toggle' ? !f[group] : f[group] === value ? '' : value;
    f.limit = 24;
  }
  draw(true);
}
function mark(name, id) {
  const e = byID(id);
  if (!e) return;
  const on = toggle(m.s, name, id);
  const wasHeld = m.s.held.has(id);
  if (name === 'held' && on) toggle(m.s, 'passed', id, false);
  if (name === 'done' && on) {
    toggle(m.s, 'passed', id, false);
    toggle(m.s, 'held', id, false);
    track('event_mark', sheet.open ? 'details' : m.tab);
  }
  const update =
    name === 'done'
      ? { status: on ? 'waiting' : null, amount: null, doneAt: on ? m.today : null, heldAt: null }
      : name === 'held'
        ? { heldAt: on ? m.today : null }
        : { savedAt: on ? m.today : null };
  record(m.s, e, update);
  if (name === 'held' || (wasHeld && name === 'done')) prepare(Date.now());
  if (name === 'saved' && on) track('event_save', sheet.open ? 'details' : m.tab);
  close();
  draw(true);
  const msg =
    name === 'held'
      ? on
        ? '보류·확인 목록에 남겼어요.'
        : '보류를 해제했어요.'
      : name === 'saved'
        ? on
          ? '내 기록에 찜했어요.'
          : '찜을 해제했어요.'
        : on
          ? '참여 완료 · 내 기록에서 발표 일정을 확인하세요.'
          : '참여 완료를 취소했어요.';
  toast(storageOK ? msg : '저장 공간이 부족해 기기에 기록하지 못했어요.');
}
function removeItem(id) {
  const row = byID(id);
  for (const key of ['done', 'saved', 'passed', 'held']) toggle(m.s, key, id, false);
  if (row) record(m.s, row);
  close();
  prepare(Date.now());
  draw(true);
  toast('이 기기에서 해당 기록을 지웠어요.');
}
function explainInstall() {
  if (installPrompt) {
    installPrompt.prompt();
    installPrompt = null;
    return;
  }
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const content =
    matchMedia('(display-mode: standalone)').matches || navigator.standalone
      ? '지금 홈 화면에서 앱으로 열려 있어요.'
      : ios
        ? 'Safari에서 공유 버튼을 누르고 ‘홈 화면에 추가’를 선택하세요.'
        : 'Chrome 또는 Edge 메뉴에서 ‘홈 화면에 추가’ 또는 ‘앱 설치’를 선택하세요. 설치가 보이지 않으면 즐겨찾기에 추가해 주세요.';
  show(
    '홈 화면에 추가',
    `<p class="modalIntro">${content}</p><button data-action="close" class="btnIn">확인</button>`,
    'info'
  );
}
async function actions(action) {
  const current = activeItem;
  switch (action) {
    case 'close':
      close();
      break;
    case 'reload':
      await load();
      break;
    case 'jump':
      q('#picked')?.scrollIntoView({
        block: 'start',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
      break;
    case 'results':
      go('#my/results');
      break;
    case 'criteria':
      go('#criteria');
      break;
    case 'clearList':
      m.filters = newFilters();
      history.replaceState(null, '', '#list');
      draw();
      break;
    case 'more':
      m.filters.limit += 24;
      refreshEvents();
      break;
    case 'advanced':
      m.filters.advanced = !m.filters.advanced;
      draw(true);
      break;
    case 'up':
      window.scrollTo({ top: 0, behavior: 'smooth' });
      break;
    case 'clearShop':
      m.shop = blankShop();
      draw();
      break;
    case 'rocket':
      m.shop.rocket = !m.shop.rocket;
      draw(true);
      break;
    case 'preference': {
      const s = m.s;
      s.category = m.shop.category === s.category ? '' : m.shop.category;
      write('category', s.category);
      draw(true);
      toast(s.category ? '홈에 ' + s.category + ' 상품을 먼저 보여드릴게요.' : '관심 분야를 해제했어요.');
      break;
    }
    case 'manual':
    case 'trial':
      show('기록 추가', manualFields(m.today, action === 'trial'), 'entry');
      break;
    case 'exportJournal': {
      const saved = downloadText('radar-notes-' + m.today + '.md', 'text/markdown', notes(m));
      toast(saved ? '이 기기의 내역을 저장했습니다.' : '파일을 저장하지 못했습니다.');
      break;
    }
    case 'daily':
      downloadText('radar-daily.ics', 'text/calendar', dailyIcsText());
      track('calendar_save', 'me');
      break;
    case 'install':
      explainInstall();
      break;
    case 'share':
      toast(await share('백수 생존 쌀먹 레이더', SITE_URL));
      break;
    case 'shareApp':
      if (current?.id)
        toast(
          await share(appID(current.id)?.name || '앱테크', SITE_URL + '#app/' + encodeURIComponent(current.id))
        );
      break;
    case 'shareEvent':
      if (current?.id)
        toast(
          await share(
            byID(current.id)?.title || '이벤트',
            SITE_URL + '#event/' + encodeURIComponent(current.id)
          )
        );
      break;
  }
}

document.addEventListener('click', async (e) => {
  if (!ready) return;
  if (e.target === sheet) {
    close();
    return;
  }
  const target = e.target.closest('button,a');
  if (!target || target.disabled) return;
  const d = target.dataset;
  if (d.track) track(d.track, d.place || m.tab, d.offer || '');
  if (d.action) {
    e.preventDefault();
    return actions(d.action);
  }
  const href = target.getAttribute('href');
  if (href === '#main') {
    e.preventDefault();
    main.focus();
    return;
  }
  if (href?.startsWith('#') && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
    e.preventDefault();
    go(href);
    return;
  }
  if (d.app != null) {
    openApp(d.app);
    return;
  }
  if (d.ev != null) {
    openEvent(d.ev);
    return;
  }
  if (d.copy) {
    const code = appID(d.copy)?.code;
    if (!code) return;
    const ok = await copy(code);
    if (ok) track('invite_copy', d.place, d.copy);
    toast(ok ? '추천 코드 ' + code + ' 복사 완료' : '추천 코드 ' + code + '를 길게 눌러 복사하세요.');
    if (!ok) openApp(d.copy);
    return;
  }
  if (d.filter) return filter(d.filter, d.value);
  if (d.mark) return mark('done', d.mark);
  if (d.star) return mark('saved', d.star);
  if (d.status) {
    m.resultFilter = d.status;
    draw(true);
    return;
  }
  if (d.hold) return mark('held', d.hold);
  if (d.pass) {
    const passed = toggle(m.s, 'passed', d.pass);
    if (passed && m.s.held.has(d.pass)) {
      const row = byID(d.pass);
      toggle(m.s, 'held', d.pass, false);
      if (row) record(m.s, row, { heldAt: null });
    }
    close();
    prepare(Date.now());
    draw(true);
    toast(passed ? '목록에서 숨겼어요. 내 기록에서 복원할 수 있어요.' : '다시 목록에 표시합니다.');
    return;
  }
  if (d.outcome && activeItem?.kind === 'event') {
    const r = byID(activeItem.id);
    if (!r || !m.s.done.has(r.id)) return;
    record(m.s, r, { status: d.outcome, ...(d.outcome === 'received' ? {} : { amount: null }) });
    draw(true);
    openEvent(r.id, true);
    if (d.outcome === 'received') q('#received')?.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (d.remove) {
    show(
      '기록을 지울까요?',
      `<p class="modalIntro">이 기기에서 해당 찜, 보류, 참여와 수령 기록을 지웁니다. 주최 측 응모 기록은 유지됩니다.</p><div class="ctaRow"><button class="btnAlt" data-ev="${h(d.remove)}">취소</button><button class="btnIn" data-confirm="${h(d.remove)}">기록 지우기</button></div>`,
      'confirm',
      d.remove
    );
    return;
  }
  if (d.confirm) return removeItem(d.confirm);
  if (d.hide || d.joined) {
    const id = d.hide || d.joined;
    const hide = toggle(m.s, 'hidden', id);
    if (d.joined || !hide) toggle(m.s, 'inviteDone', id, hide);
    close();
    draw(true);
    toast(hide ? '홈에서 숨겼어요. 앱테크에서 다시 표시할 수 있어요.' : '홈에 다시 표시합니다.');
    return;
  }
  if (d.routine || d.like || d.check) {
    const id = d.routine || d.like || d.check;
    const on = toggle(m.s, d.routine ? 'routine' : d.like ? 'inviteLike' : 'routineDone', id);
    if (!on && d.routine) toggle(m.s, 'routineDone', id, false);
    draw(true);
    if (activeItem?.kind === 'app') openApp(id, true);
    if (d.routine) toast(on ? '루틴에 추가했어요.' : '루틴에서 뺐어요.');
    return;
  }
  if (d.pause || d.tick) {
    const id = d.pause || d.tick;
    if (!reminders.some(([key]) => key === id)) return;
    if (d.pause) toggle(m.s, 'muted', id);
    else {
      const at = kst(m.s.checks.get(id));
      if (Number.isFinite(at) && dayKey(at) === m.today) m.s.checks.delete(id);
      else m.s.checks.set(id, new Date().toISOString());
      write('checks', Object.fromEntries(m.s.checks));
    }
    draw(true);
    return;
  }
  if (d.month && validDate(d.month + '-01')) {
    m.month = d.month;
    m.date = '';
    draw(true);
    return;
  }
  if (d.day != null) {
    m.date = m.date === d.day ? '' : d.day;
    draw(true);
    return;
  }
  if (d.calendar && activeItem?.kind === 'event') {
    const r = byID(activeItem.id),
      file = eventIcsText(r, d.calendar);
    if (!file) {
      toast('저장할 수 있는 일정이 없어요.');
      return;
    }
    const ok = downloadText('radar-' + d.calendar + '.ics', 'text/calendar', file);
    if (ok) track('calendar_save', 'calendar');
    toast(ok ? '파일을 열고 기기 캘린더에 추가하세요.' : '일정을 저장하지 못했습니다.');
    return;
  }
  if (d.word) {
    m.s.words = m.s.words.filter((w) => w !== d.word);
    write('words', m.s.words);
    draw(true);
    return;
  }
  if (d.consent) {
    consent(d.consent === 'yes');
    location.reload();
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'eventSearch') {
    m.filters.q = e.target.value;
    m.filters.limit = 24;
    refreshEvents();
  }
  if (e.target.id === 'shopSearch') {
    m.shop.term = e.target.value;
    q('#shopResults').innerHTML = shopResults(m);
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'sortShop') {
    m.shop.sort = e.target.value;
    q('#shopResults').innerHTML = shopResults(m);
  }
  if (e.target.id === 'sortEvents') {
    m.filters.sort = e.target.value;
    m.filters.limit = 24;
    refreshEvents();
  }
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id === 'privateEntry') {
    const result = manualEntry(
      {
        title: q('#entryTitle').value,
        type: q('#entryKind').value,
        host: q('#entryHost').value,
        prize: q('#entryPrize').value,
        day: q('#entryDate').value,
        end: q('#entryEnd').value,
        result: q('#entryResult').value,
      },
      m.today,
      'mine-' + crypto.randomUUID()
    );
    if (result.error) return toast(result.error);
    const { row, mark: details } = result;
    if (
      [...m.s.records.values()].some(
        (rec) => rec.row.title === row.title && rec.row.host === row.host && rec.doneAt === details.doneAt
      )
    )
      return toast('같은 날 같은 이름으로 기록한 행사가 있어요.');
    toggle(m.s, 'done', row.id, true);
    record(m.s, row, details);
    close();
    m.panel = 'entries';
    m.resultFilter = 'all';
    history.replaceState(null, '', '#my/entries');
    draw();
    if (details.status === 'received') openEvent(row.id);
    toast(storageOK ? '이 기기에 기록했어요.' : '저장 공간이 부족해 기록하지 못했어요.');
    return;
  }
  if (e.target.id === 'topics') {
    const word = q('#topic').value.trim().replace(/\s+/g, ' ');
    if (!word || word.length > 24) return;
    if (m.s.words.length >= 8) {
      toast('관심어를 최대 8개까지 등록할 수 있어요.');
      return;
    }
    m.s.words = [...new Set([...m.s.words, word])];
    write('words', m.s.words);
    draw(true);
    toast('이 기기에 관심어를 저장했어요.');
  }
  if (e.target.id === 'receipt' && activeItem?.kind === 'event') {
    const value = q('#received').value,
      amount = Number(value);
    const r = byID(activeItem.id);
    if (!r || !Number.isSafeInteger(amount) || amount < 0 || amount > 999999999) return;
    record(m.s, r, { status: 'received', amount: value === '' ? null : amount });
    close();
    draw(true);
    toast(storageOK ? '수령 기록을 저장했어요.' : '저장 공간이 부족해요.');
  }
});
document.addEventListener(
  'error',
  (e) => {
    if (e.target.matches?.('.picture img,.appTag img,.modalAd img')) e.target.remove();
  },
  true
);
sheet.addEventListener('cancel', (e) => {
  e.preventDefault();
  close();
});
window.addEventListener('hashchange', route);
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
});
document.addEventListener('visibilitychange', () => {
  if (!ready || document.hidden || sheet.open) return;
  if (Date.now() - lastRefresh > 300000 || dayKey() !== m.today) load();
  else if (m.active.length && m.active[0].end.close <= Date.now()) {
    prepare(Date.now());
    draw(true);
  }
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
activate();
load().catch(() => {
  loading = false;
  main.innerHTML =
    '<section class="mod empty">현재 데이터를 표시할 수 없습니다.<a href="./" class="btnPlain">다시 불러오기</a></section>';
});
