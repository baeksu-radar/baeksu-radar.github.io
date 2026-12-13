import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dayKey,
  kst,
  normalizeEvents,
  deadlineOf,
  isActive,
  announcement,
  isSurvey,
  dayWord,
  rankForHome,
  publicRatio,
  liveOffers,
  eventSource,
  partnerLink,
  readGold,
  goldPreview,
  external,
  terms,
} from '../lib/core.js';
import { eventIcsText, dailyIcsText } from '../lib/util.js';
import { record, loadState, sync, toggle, membersOf } from '../lib/store.js';
import { newFilters, filteredRows } from '../lib/events.js';
import { goldBlock, shopResults } from '../lib/components.js';
const date = '2026-12-14',
  now = kst(date + 'T10:30');
const row = (n, change = {}) => ({
  id: 'sample-' + n,
  title: '설문 행사 ' + n,
  joinType: '설문',
  deadline: date + 'T23:59+09:00',
  url: 'https://example.org/event/' + n,
  verification: 'original',
  ...change,
});
const tag = 'AF1000000',
  partner = { tag, link: 'https://link.coupang.com/a/exampleOnly' };
const product = (n) => ({
  name: '상품' + n,
  category: '분류' + (n % 5),
  price: n + 100,
  id: n,
  url: 'https://link.coupang.com/re/AFFSDP?lptag=' + tag + '&pageKey=' + n + '&vendorItemId=' + n,
});
const feed = {
  updatedAt: date + 'T08:00:00+09:00',
  items: Array.from({ length: 85 }, (_, i) => product(i + 1)),
};
test('Korean day, exact deadline, unknown times and same-day midnight', () => {
  assert.equal(dayKey(Date.parse('2026-12-13T15:00Z')), date);
  assert.equal(dayWord(date), '12월 14일 월요일');
  assert.equal(isActive(row(0, { deadline: date + 'T10:30+09:00' }), now), false);
  assert.equal(isActive(row(0, { deadline: date + 'T00:00+09:00' }), now), true);
  assert.equal(isActive(row(0, { deadline: date + 'T00:00+09:00', deadlinePrecision: 'exact' }), now), false);
  assert.equal(deadlineOf(row(1, { deadline: '2026-02-30' })), null);
  assert.equal(isActive(row(1, { sourceStatus: 'blocked' }), now), false);
  assert.equal(isActive(row(1, { formStatus: 'closed' }), now), false);
});
test('uncertain result dates are not invented and rollover is explicit', () => {
  assert.equal(announcement(row(1, { announceLabel: '12.17(목) 개별 발송' })), '2026-12-17');
  assert.equal(announcement(row(1, { announceLabel: '12월 중 개별 발송' })), '');
  assert.equal(announcement(row(1, { announceLabel: '12.27 이후' })), '');
  assert.equal(announcement(row(1, { announceLabel: '1월 4일 안내' })), '2027-01-04');
  assert.equal(announcement(row(1, { announceLabel: '12.12 발표' })), '');
});
test('merge only strong matching IDs, retain aliases and prefer verified detail', () => {
  const a = row(1, { url: 'https://www.instagram.com/p/same-post/' });
  const b = row(2, {
    url: 'https://www.instagram.com/account/p/same-post/?utm_campaign=ref',
    verification: 'aggregator',
    deadline: '2026-12-15T00:00:00+09:00',
  });
  const c = row(3, { url: a.url, roundId: 'another' });
  const { all, alias } = normalizeEvents([b, c, a]);
  assert.equal(all.length, 2);
  assert.equal(alias.get(b.id), a.id);
  assert.equal(alias.get(c.id), c.id);
  const forms = normalizeEvents([
    row(7, { formKey: 't1' }),
    row(8, { formKey: 't1' }),
    row(9, { formKey: 't1', roundId: 'B' }),
  ]);
  assert.equal(forms.all.length, 2);
});
test('no unknown values in quick or no-login filter; multiple participation types', () => {
  const rows = [
    row(1, { joinType: '퀴즈·투표', minutes: 2, login: false }),
    row(2, { minutes: 0, login: null }),
    row(3, { minutes: 5, login: true }),
    row(4, { minutes: null, login: false }),
  ];
  assert.ok(isSurvey(rows[0]));
  const filters = newFilters('survey');
  filters.quick = true;
  filters.free = true;
  const m = {
    active: rows.map((r) => ({ ...r, src: eventSource(r), end: deadlineOf(r), searchText: terms(r) })),
    s: { passed: new Set() },
    filters,
    today: date,
  };
  assert.deepEqual(
    filteredRows(m).map((r) => r.id),
    ['sample-1']
  );
  m.s.passed.add('sample-1');
  assert.equal(filteredRows(m).length, 0);
  const all = rankForHome(rows, date);
  assert.equal(all.length, 3);
  assert.equal(rankForHome([row(3, { purchaseRequired: true })], date).length, 0);
});
test('only reviewed public observations get ratios and labels', () => {
  const a = row(1, {
    winners: 10,
    participation: {
      count: 200,
      kind: 'entries',
      url: 'https://example.org/public',
      checkedAt: date + 'T08:00',
    },
  });
  assert.match(publicRatio(a).text, /= 20$/);
  assert.equal(publicRatio({ ...a, winners: null }), null);
  assert.equal(publicRatio({ ...a, participation: { count: 200 } }), null);
  assert.equal(publicRatio({ ...a, participation: { ...a.participation, kind: 'views' } }), null);
});
test('non-web links and fake affiliate hosts never become actionable', () => {
  for (const s of [
    'javascript:alert(1)',
    '//example.com',
    'https://test@example.com/',
    'data:text/html,html',
    'http://example.org',
  ])
    assert.equal(external(s), '');
  assert.equal(
    eventSource(row(1, { url: 'https://eventnara.co.kr/1', verification: 'aggregator' })).name,
    '집계 글 보기'
  );
  assert.equal(eventSource(row(2, { sourceStatus: 'unsafe' })).href, '');
  const a = { id: 'ok', name: 'Test', url: 'https://example.org/signup', placeholder: false };
  assert.equal(
    liveOffers({
      invites: [a, { ...a, hidden: true }, { ...a, placeholder: true }, { ...a, url: 'javascript:abc' }],
    }).length,
    1
  );
  assert.equal(partnerLink('https://link.coupang.com.bad.invalid/a/test', tag), '');
  assert.equal(partnerLink(product(1).url + '&lptag=OTHER', tag), '');
  assert.equal(partnerLink(product(1).url, 'AF1'), '');
  assert.equal(partnerLink(partner.link, tag), partner.link);
});
test('no list cap, no tag rewriting, exclusion of repeated vendor IDs and expired deals', () => {
  const items = [
    ...feed.items,
    product(2),
    { ...product(94), soldOut: true },
    { ...product(97), url: product(97).url.replace(tag, 'AF1') },
  ];
  const d = readGold({ ...feed, items }, partner, now);
  assert.equal(d.items.length, 85);
  assert.deepEqual(
    d.items.map((x) => x.url),
    feed.items.map((x) => x.url)
  );
  assert.equal(goldPreview(d.items).length, 3);
  assert.equal(goldPreview(d.items, '분류4')[0].category, '분류4');
  const m = { s: { category: '' }, shop: { term: '', category: '' }, gold: d };
  const home = goldBlock(m);
  assert.equal(home.match(/class="shopItem"/g).length, 3);
  assert.ok(home.includes('85개 모두 보기'));
  assert.equal(shopResults(m).match(/nofollow sponsored noopener/g).length, 85);
  m.shop.category = '분류4';
  assert.equal(shopResults(m).match(/class="shopItem"/g).length, 17);
  assert.equal(readGold(feed, partner, kst('2026-12-15T08:05')).recent, true);
  assert.equal(readGold(feed, partner, kst('2026-12-15T09:00')).items.length, 0);
  assert.equal(readGold(null, partner, now).link, partner.link);
  assert.equal(readGold({ ...feed, items: [] }, partner, now).items.length, 0);
});
test('per-device marks survive a disappearing or merged listing', () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) || null, setItem: (k, v) => mem.set(k, v) };
  const a = row(1, { url: 'https://forms.gle/exampleform' }),
    b = row(2, { url: a.url, verification: 'aggregator' });
  const s = loadState(date);
  toggle(s, 'done', b.id, true);
  record(s, b, { status: 'received', amount: 3000 });
  const combined = normalizeEvents([a, b]);
  sync(s, combined, combined.all, date);
  assert(s.done.has(a.id));
  assert(!s.done.has(b.id));
  const again = loadState('2026-12-15');
  sync(again, normalizeEvents([]), [], '2026-12-15');
  assert.equal(membersOf(again, new Map(), 'done')[0].title, a.title);
  assert.equal(again.records.get(a.id).amount, 3000);
  assert(again.returning);
  delete globalThis.localStorage;
});
test('KST reminders are escaped, folded, and only emitted for known dates', () => {
  const e = row(1, { title: '테스트'.repeat(50) + '\n보너스', announceLabel: '12.17(목) 발표' });
  const file = eventIcsText(e, 'announce', now);
  assert.ok(file.includes('DTSTART:20261217T000000Z'));
  assert.ok(file.split('\r\n').every((line) => Buffer.byteLength(line) <= 75));
  assert.ok(file.includes('\\n보너스') || file.replace(/\r\n /g, '').includes('\\n보너스'));
  assert.equal(eventIcsText(row(2), 'announce', now), '');
  assert.match(dailyIcsText(), /RRULE:FREQ=DAILY/);
});
