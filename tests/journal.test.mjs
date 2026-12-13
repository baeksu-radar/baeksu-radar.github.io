import test from 'node:test';
import assert from 'node:assert/strict';
import { dayKey, kst, normalizeEvents, addDays } from '../lib/core.js';
import { review, canDisplay, needsSteps } from '../lib/review.js';
import { manualEntry, journal, calendar, notes } from '../lib/journal.js';
import { loadState, sync, record, toggle } from '../lib/store.js';
import { eventIcsText } from '../lib/util.js';
import { eventDetails } from '../lib/events.js';

const today = dayKey(),
  tomorrow = addDays(today, 1);
const event = {
  id: 'survey1',
  title: '응답 설문',
  host: '기관',
  joinType: '설문',
  deadline: tomorrow,
  login: false,
  url: 'https://forms.gle/exampleform',
  verification: 'original',
};
const expanded = {
  ...event,
  formUrl: event.url,
  officialUrl: 'https://example.org/public/post',
  firstSeenAt: today,
  source: { discovery: '기관 공지', checkedAt: today, label: '기관 공지' },
};
function state() {
  const storage = new Map();
  globalThis.localStorage = {
    getItem: (key) => storage.get(key) || null,
    setItem: (key, value) => storage.set(key, value),
  };
  return { today, s: loadState(today), byId: new Map() };
}
test('a form alone is held; first-party notice is preferred until evidence is complete', () => {
  const v = review(event);
  assert.equal(v.status, 'hold');
  assert.equal(v.link, '');
  assert.equal(review(expanded).link, expanded.officialUrl);
  assert.ok(!eventIcsText(expanded, 'deadline', kst(today)).includes(event.url));
  const proof = {
    status: 'pass',
    collector: '기관',
    purpose: '의견 수렴',
    link: event.url,
    finalUrl: 'https://docs.google.com/forms/d/e/example/viewform',
    contactChecked: true,
    issuerMatched: true,
    consentChecked: true,
    risksChecked: true,
    risks: [],
    checkedAt: today,
  };
  assert.equal(review({ ...expanded, review: proof }).status, 'pass');
  assert.equal(review({ ...expanded, review: proof }).link, event.url);
  for (const field of [
    'contactChecked',
    'issuerMatched',
    'consentChecked',
    'risksChecked',
    'collector',
    'purpose',
    'checkedAt',
    'link',
    'finalUrl',
    'risks',
  ]) {
    const partial = { ...proof };
    delete partial[field];
    assert.equal(review({ ...expanded, review: partial }).status, 'hold', field);
  }
  assert.equal(review({ ...expanded, review: proof, formUrl: 'https://forms.gle/changed' }).status, 'hold');
  assert.equal(review({ ...expanded, review: { ...proof, risks: ['기관 연락처 확인 필요'] } }).status, 'hold');
});
test('blocked destinations cannot be opened by archived entries, notes or calendar files', () => {
  const m = state();
  for (const extra of [
    { review: { status: 'BLOCK' } },
    { review: { issuerMismatch: true } },
    { notes: '계좌 비밀번호 입력' },
    { formStatus: 'mismatch' },
  ]) {
    const r = { ...expanded, resultUrl: 'https://example.org/winners', ...extra };
    toggle(m.s, 'held', r.id, true);
    record(m.s, r);
    assert.equal(review(r).link, '');
    assert.equal(canDisplay(r, Date.now()), false);
    assert.ok(!eventDetails(m, r).includes('href='));
    assert.equal(eventIcsText(r), '');
    assert.ok(!notes(m).includes('https:'));
  }
});
test('new sources have stricter evidence and date fields than stored listings', () => {
  assert(canDisplay(expanded, Date.now()));
  assert(canDisplay(event, Date.now()));
  for (const extra of [
    { verification: 'aggregator' },
    { officialUrl: null },
    { firstSeenAt: tomorrow },
    { source: { discovery: 'x' } },
    { officialUrl: event.url },
    { host: null },
    { officialUrl: 'https://eventnara.co.kr/news/1' },
  ])
    assert(!canDisplay({ ...expanded, ...extra }, Date.now()));
  assert(!needsSteps(event));
  for (const extra of [
    { login: null },
    { notes: '본인 인증' },
    { notes: '회원 가입 후' },
    { title: '유튜브 구독 설문' },
    { purchaseRequired: true },
  ])
    assert(needsSteps({ ...event, ...extra }));
});
test('holds survive a changed source ID and loss of feed, and stay out of receipts', () => {
  const m = state(),
    duplicate = { ...event, id: 'another' };
  toggle(m.s, 'held', duplicate.id, true);
  record(m.s, duplicate, { heldAt: today });
  const normalized = normalizeEvents([event, duplicate]);
  sync(m.s, normalized, normalized.all, today);
  assert(m.s.held.has(event.id));
  assert(!m.s.held.has(duplicate.id));
  m.s = loadState(tomorrow);
  sync(m.s, normalizeEvents([]), [], tomorrow);
  const j = journal(m);
  assert.equal(j.held.length, 1);
  assert.equal(j.amount, 0);
  assert.equal(j.waiting.length, 0);
  assert.equal(j.held[0].title, event.title);
  assert(notes(m).includes('보류·확인'));
});
test('journal splits mark, deadline and result dates, counts entered receipts once, and displays 10 days', () => {
  const m = state();
  const item = { ...event, deadline: today, announceAt: tomorrow };
  toggle(m.s, 'saved', item.id, true);
  toggle(m.s, 'done', item.id, true);
  record(m.s, item, { status: 'waiting', amount: 90000, doneAt: today });
  const j = journal(m);
  assert.equal(j.amount, 0);
  assert.equal(j.trend.size, 10);
  assert.equal(j.trend.get(today), 1);
  assert.equal(j.waiting.length, 1);
  assert.equal(j.days.get(today).size, 1);
  assert.deepEqual([...j.days.get(today).get(item.id).kinds], ['entry', 'end']);
  assert.deepEqual([...j.days.get(tomorrow).get(item.id).kinds], ['result']);
  assert(calendar(m, j).includes('dayDots'));
  record(m.s, item, { status: 'received', amount: 2500 });
  assert.equal(journal(m).amount, 2500);
  assert.equal(journal(m).waiting.length, 0);
  const prior = { ...event, id: 'earlier' };
  toggle(m.s, 'done', prior.id, true);
  record(m.s, prior, { doneAt: addDays(today, -10) });
  assert.equal(
    [...journal(m).trend.values()].reduce((a, b) => a + b),
    1
  );
});
test('manually recorded trials stay local and dates are checked', () => {
  const f = {
    title: '개인 | 테스트',
    host: '기관',
    type: '체험단',
    prize: '',
    day: today,
    end: today,
    result: tomorrow,
  };
  const added = manualEntry(f, today, 'mine-1');
  assert(added.row.manual);
  assert(!added.row.url);
  assert.equal(added.mark.status, 'waiting');
  for (const extra of [{ title: ' ' }, { day: tomorrow }, { result: addDays(today, -1) }, { end: 'invalid' }])
    assert(manualEntry({ ...f, ...extra }, today, 'mine-2').error);
  const m = state();
  toggle(m.s, 'done', added.row.id, true);
  record(m.s, added.row, added.mark);
  const j = journal(m);
  assert.equal(j.trials, 1);
  assert.equal(j.next.title, f.title);
  assert(notes(m).includes('개인 &#124; 테스트'));
  assert(!eventDetails(m, added.row).includes('shareEvent'));
});
