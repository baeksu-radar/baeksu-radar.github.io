// Run on the data publisher's machine before committing. No network, secrets, or writes.
import fs from 'node:fs';
import { review, canDisplay } from '../lib/review.js';
import {
  dayKey,
  kst,
  readGold,
  partnerLink,
  liveOffers,
  normalizeEvents,
  rankForHome,
  isActive,
  deadlineOf,
  external,
  DAY,
} from '../lib/core.js';
const load = (name) => JSON.parse(fs.readFileSync(new URL('../' + name + '.json', import.meta.url), 'utf8'));
const events = load('events'),
  gold = load('goldbox'),
  apps = load('affiliates'),
  rooms = load('retention');
const errors = [],
  warnings = [];
const check = (ok, message) => {
  if (!ok) errors.push(message);
};
const warn = (ok, message) => {
  if (!ok) warnings.push(message);
};
const now = Date.now(),
  today = dayKey(now);
check(Array.isArray(events.events) && events.events.length > 0, 'Empty or missing event feed');
check(Array.isArray(gold.items) && gold.items.length > 0, 'Invalid product feed');
check(!!partnerLink(apps.coupang.link, apps.coupang.tag), 'Verify partner landing link');
check(!!gold.notice?.includes('수수료') && gold.notice.includes('쿠팡 파트너스'), 'Missing partner disclosure');
check(!!external(rooms.channels?.kakao?.url), 'Missing Kakao room');
if (errors.length) {
  console.error(errors);
  process.exit(1);
}
const products = readGold(gold, apps.coupang, kst(gold.updatedAt));
check(
  Number.isFinite(kst(gold.updatedAt)) && kst(gold.updatedAt) <= now + 300000,
  'Invalid or future Goldbox date'
);
check(
  products.items.length === gold.items.length,
  'Goldbox rows with duplicate vendors, unavailable items, or invalid affiliate links'
);
check(
  gold.items.every(
    (p) => p.url?.includes('/a/') || new URL(p.url).searchParams.get('lptag') === apps.coupang.tag
  ),
  'Unexpected affiliate tag'
);
warn(dayKey(kst(gold.updatedAt) || 0) === today, 'Goldbox has not refreshed for this KST date');
check(!!products.items.length, 'The Goldbox feed is empty');
check(
  Number.isFinite(kst(events.updatedAt)) && kst(events.updatedAt) <= now + 300000,
  'Invalid or future event feed date'
);
warn(kst(events.updatedAt) > now - 1.1 * DAY, 'Previous event feed still active');
const rows = events.events;
check(new Set(rows.map((r) => r.id)).size === rows.length, 'Duplicate event IDs');
check(
  rows.every((r) => r.id && r.title && deadlineOf(r) && external(r.url || r.officialUrl, false)),
  'Malformed event'
);
const expanded = rows.filter((r) => r.source?.discovery);
check(
  expanded.every((r) => canDisplay(r, now)),
  'Expanded search needs an official source, dates and issuer'
);
check(
  rows.every(
    (r) =>
      !r.manual &&
      !['phone', 'email', 'address', 'answers', 'account', 'private', 'userId', 'accessToken'].some((k) =>
        Object.hasOwn(r, k)
      )
  ),
  'Unexpected private fields in public feed'
);
check(
  rows.every((r) => String(r.review?.status).toLowerCase() !== 'pass' || review(r).status === 'pass'),
  'Incomplete or mismatched form review'
);
const active = normalizeEvents(rows).all.filter((r) => isActive(r, now) && canDisplay(r, now));
const offers = liveOffers(apps);
warn(active.length > 0, 'No active events');
for (const a of offers) {
  check(
    a.checkedAt && a.name && fs.existsSync(new URL('../icons/' + a.id + '.png', import.meta.url)),
    'Missing offer display information ' + a.id
  );
  warn(now - kst(a.checkedAt) < 7 * DAY, 'Recheck benefit and eligibility for ' + a.id);
}
const result = {
  day: today,
  raw: rows.length,
  eligible: active.length,
  expanded: expanded.length,
  picks: rankForHome(
    active.filter((r) => review(r).link),
    today
  ).length,
  apps: offers.length,
  received: gold.items.length,
  distinctPartnerProducts: products.items.length,
  errors,
  warnings,
};
console.log(JSON.stringify(result, null, 2));
if (errors.length) process.exitCode = 1;
