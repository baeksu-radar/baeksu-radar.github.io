// Pure rules shared by the screens and the offline regression tests.
export const DAY = 86400000;
export const COUPANG_NOTICE =
  '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받을 수 있습니다.';
export const fmt = (value) => Number(value).toLocaleString('ko-KR');
export const won = (value) => fmt(value) + '원';
export const esc = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
export const positive = (value) => Number.isFinite(value) && value > 0;
export function urlOf(value, secure = true) {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value.trim())) return null;
  try {
    const u = new URL(value);
    if (u.username || u.password || (secure && u.protocol !== 'https:')) return null;
    return u;
  } catch {
    return null;
  }
}
export function external(value, secure = true) {
  return urlOf(value, secure)?.href || '';
}
export const validDate = (value) =>
  typeof value === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().startsWith(value);
export const dayKey = (date = Date.now()) => new Date(Number(date) + 9 * 3600000).toISOString().slice(0, 10);
export function kst(value) {
  if (typeof value !== 'string' || !validDate(value.slice(0, 10))) return NaN;
  if (value.length === 10) return Date.parse(value + 'T00:00:00+09:00');
  return Date.parse(value + (/(Z|[+-]\d\d:?\d\d)$/i.test(value) ? '' : '+09:00'));
}
export const addDays = (date, n) => dayKey(kst(date) + n * DAY);
export const shortDay = (d) => (validDate(d) ? d.slice(5).replace('-', '.') : '미확인');
export const weekday = (d) => '일월화수목금토'[new Date(d + 'T00:00:00Z').getUTCDay()];
export const dayWord = (d) =>
  Number(d.slice(5, 7)) + '월 ' + Number(d.slice(8, 10)) + '일 ' + weekday(d) + '요일';
export function localTime(ms) {
  return Number.isFinite(ms) ? new Date(ms + 9 * 3600000).toISOString().slice(11, 16) : '';
}
export function stamp(iso) {
  const t = kst(iso);
  return Number.isFinite(t) ? shortDay(dayKey(t)) + ' ' + localTime(t) : '갱신 시각 미확인';
}
export function deadlineOf(row) {
  const time = kst(row.deadline);
  if (!Number.isFinite(time)) return null;
  const day = dayKey(time),
    hm = localTime(time);
  // The legacy feed uses midnight for a day without a documented end time.
  const precise =
    !['day', 'date', 'unknown'].includes(row.deadlinePrecision) &&
    row.deadline.length > 10 &&
    (hm !== '00:00' || ['time', 'minute', 'exact'].includes(row.deadlinePrecision));
  return { day, hm: precise ? hm : '', close: precise ? time : kst(day) + DAY };
}
export function announcement(row) {
  const known = kst(row.announceAt);
  if (Number.isFinite(known)) return dayKey(known);
  const line = String(row.announceLabel || '');
  if (!line || /예정일 미정|정정|추후|미확인|미정|~|부터|순차|이내|이후|중순|말경/.test(line)) return '';
  const m = line.match(/(?:^|\s|[(])(?:(20\d{2})[년.\/-]\s*)?(\d{1,2})[월.\/-]\s*(\d{1,2})(?!\d)/);
  if (!m || !validDate(row.deadline?.slice(0, 10))) return '';
  const deadline = row.deadline.slice(0, 10);
  const roll = deadline.slice(5, 7) === '12' && Number(m[2]) === 1;
  const key = [
    m[1] || +deadline.slice(0, 4) + (roll ? 1 : 0),
    m[2].padStart(2, '0'),
    m[3].padStart(2, '0'),
  ].join('-');
  return validDate(key) && key >= deadline ? key : '';
}
export function endLabel(row) {
  const end = deadlineOf(row);
  return end
    ? shortDay(end.day) + '(' + weekday(end.day) + ') ' + (end.hm || '시각 확인 필요')
    : '마감 미확인';
}
export function timeLeft(row, today) {
  const d = deadlineOf(row);
  if (!d) return '마감 확인';
  const n = Math.round((kst(d.day) - kst(today)) / DAY);
  return n < 0 ? '마감' : n === 0 ? '오늘 마감' : n === 1 ? '내일 마감' : 'D-' + n;
}
export function resultText(r, today) {
  const date = announcement(r);
  const line = r.announceLabel || r.announceMethod || '';
  if (date && date <= today)
    return (date === today ? '오늘' : '결과 확인') + ' · ' + (line || shortDay(date) + ' 발표');
  return line || (date ? shortDay(date) + ' 발표 예정' : '발표일 미확인');
}
export function eventSource(row) {
  const official = external(row.officialUrl, false);
  const form = external(row.formUrl, false);
  const link = external(row.url, false);
  const ref = external(row.source?.ref, false);
  const group = urlOf(link, false)?.hostname || '';
  const aggregate = /(^|\.)(eventnara\.co\.kr|freeticket\.co\.kr|ssalmeok\.net)$/i.test(group);
  const blocked = ['blocked', 'unsafe', 'invalid', 'mismatch'].includes(row.sourceStatus);
  const closed = ['blocked', 'unsafe', 'closed', 'invalid', 'mismatch'].includes(row.formStatus);
  if (blocked) return { href: '', name: '확인 중', ref: '', verified: false };
  const fallback = closed ? '' : link;
  const href = (!closed && form) || official || fallback;
  const verified = !!official || (row.verification === 'original' && !aggregate);
  const name = !href
    ? '확인 중'
    : href === form
      ? '참여 양식 보기'
      : href === official
        ? '공식 공지 보기'
        : aggregate || (href === ref && !verified)
          ? '집계 글 보기'
          : verified
            ? '원문 보기'
            : '참여 페이지 보기';
  return { href, name, verified, ref: ref !== href ? ref : '', official: official !== href ? official : '' };
}
export function canonical(row) {
  // Only stable, event-specific identifiers. A publisher's home URL is not an event ID.
  const round = String(row.roundId || row.deadline?.slice(0, 10) || '');
  const u = urlOf(row.formUrl || row.url, false);
  if (row.formKey) return 'form:' + row.formKey + ':' + round;
  if (row.campaignId) return 'campaign:' + row.campaignId + ':' + round;
  if (u) {
    const m = u.pathname.match(/\/(?:p|reel|tv)\/([^/]+)/);
    if (/(^|\.)instagram\.com$/i.test(u.hostname) && m) {
      // One feed represents an end-of-day as 23:59, another as the next 00:00.
      const d = deadlineOf(row);
      const date =
        !row.roundId && d && !d.hm && row.deadline?.includes('T00:00') ? addDays(d.day, -1) : round;
      return 'ig:' + m[1] + ':' + date;
    }
    const key = u.pathname.replace(/\/+$/, '').replace(/\/(viewform|formResponse)$/, '');
    if (
      (['forms.gle', 'form.naver.com'].includes(u.hostname) ||
        (u.hostname === 'docs.google.com' && key.includes('/forms/'))) &&
      key.length >= 5
    )
      return u.hostname + key + ':' + round;
  }
  return 'id:' + row.id;
}
export function normalizeEvents(rows) {
  const groups = new Map(),
    alias = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (
      !row ||
      typeof row.id !== 'string' ||
      !row.id ||
      typeof row.title !== 'string' ||
      !row.title.trim() ||
      !deadlineOf(row)
    )
      continue;
    const key = canonical(row);
    const g = groups.get(key) || { row, ids: new Set(), refs: new Set(), first: null };
    if (
      (row.verification === 'original' && g.row.verification !== 'original') ||
      (row.verification === g.row.verification && deadlineOf(row).hm && !deadlineOf(g.row).hm) ||
      (row.verification === g.row.verification &&
        !!deadlineOf(row).hm === !!deadlineOf(g.row).hm &&
        String(row.source?.checkedAt || '') > String(g.row.source?.checkedAt || ''))
    )
      g.row = row;
    for (const id of [row.id, ...(Array.isArray(row.aliases) ? row.aliases : [])])
      if (typeof id === 'string' && id) g.ids.add(id);
    const ref = external(row.source?.ref, false);
    if (ref) g.refs.add(ref);
    if (Number.isFinite(kst(row.firstSeenAt)) && (!g.first || row.firstSeenAt < g.first))
      g.first = row.firstSeenAt;
    groups.set(key, g);
  }
  const all = [];
  for (const { row, ids, refs, first } of groups.values()) {
    for (const id of ids) alias.set(id, row.id);
    const e = {
      ...row,
      firstSeenAt: first,
      aliases: [...ids].filter((i) => i !== row.id),
      also: [...refs].filter((x) => x !== row.source?.ref),
    };
    all.push(e);
  }
  return { alias, all };
}
export function isActive(r, now) {
  return (
    deadlineOf(r)?.close > now &&
    !['closed', 'blocked', 'unsafe', 'mismatch', 'invalid', 'cancelled'].includes(r.sourceStatus) &&
    !['closed', 'blocked', 'unsafe', 'invalid', 'mismatch'].includes(r.formStatus)
  );
}
export function isSurvey(row) {
  return (
    row.joinType === '설문' ||
    row.joinTags?.includes?.('설문') ||
    (/설문|만족도\s*조사|수요\s*조사/.test(row.title) && !/설문\s*결과/.test(row.title))
  );
}
export function terms(row) {
  return [
    row.title,
    row.host,
    row.prizeTag,
    row.joinType,
    row.channel,
    row.prizeCategory,
    ...(Array.isArray(row.prizes) ? row.prizes : []),
  ]
    .join(' ')
    .toLowerCase()
    .replace(/\s+/g, '');
}
export function rankForHome(rows, today) {
  const certain = rows.filter(
    (r) =>
      eventSource(r).href &&
      r.formStatus !== 'closed' &&
      !r.purchaseRequired &&
      !/구매\s*(?:인증|필수|후)|구매\s*고객/.test(r.title + ' ' + (r.notes || '')) &&
      r.joinType !== '가입·방문'
  );
  const daily = certain.filter((r) => deadlineOf(r).day === today);
  const pool = daily.length ? daily : certain;
  const score = (r) =>
    (eventSource(r).verified ? 80 : 0) +
    (positive(r.minutes) && r.minutes <= 5 ? 20 : 0) +
    (r.login === false ? 6 : 0) +
    (isSurvey(r) ? 18 : 0) +
    (r.joinType === '퀴즈·투표' ? 9 : 0) +
    (r.announceLabel ? 3 : 0) +
    (positive(r.winners) ? Math.min(10, Math.log10(r.winners + 1) * 3) : 0) +
    (deadlineOf(r).hm ? 5 : 0);
  return [...pool]
    .sort(
      (a, b) =>
        deadlineOf(a).day.localeCompare(deadlineOf(b).day) || score(b) - score(a) || a.id.localeCompare(b.id)
    )
    .slice(0, 3);
}
export function labelFor(r) {
  return (
    r.shortTitle ||
    r.title
      .replace(/^20\d\d년?\s*/, '')
      .replace(/\s*(?:이벤트|경품행사)$/, '')
      .replace('한국장애인개발원 인지도 설문조사', '장애인개발원 인지도 조사')
      .replace('을 대표하는 10대 과학기술', '10대 과학기술')
      .replace(/^\s+|\s+$/g, '') ||
    r.title
  );
}
export function prizeLine(r) {
  let line = (r.prizeTag || r.prizes?.[0] || '경품 확인 필요').replace(/(\d)(천|만)원/g, '$1$2 원');
  if (positive(r.winners)) {
    if (/\d[\d,]*명/.test(line)) {
      const match = line.match(/\s*([\d,]+)명$/);
      if (match)
        line =
          line.slice(0, match.index).trim() +
          (Number(match[1].replaceAll(',', '')) !== r.winners ? ' 등 · 총 ' : ' · ') +
          fmt(r.winners) +
          '명';
    } else line += ' · ' + fmt(r.winners) + '명';
  }
  if ((r.rewardMode === '추첨' || /추첨/.test(r.notes || '')) && !line.includes('추첨') && line.length < 21)
    line += ' 추첨';
  if (r.login === true && line.length < 20) line += ' · 로그인';
  return line;
}
// A ratio is shown only for a dated, sourced public observation, never inferred from clicks or page views.
export function publicRatio(r) {
  const p = r.participation;
  if (
    !p ||
    !['comments', 'entries'].includes(p.kind) ||
    !Number.isInteger(p.count) ||
    p.count < 0 ||
    !Number.isInteger(r.winners) ||
    r.winners <= 0 ||
    !external(p.url) ||
    !Number.isFinite(kst(p.checkedAt))
  )
    return null;
  return {
    text:
      (p.kind === 'comments' ? '댓글' : '응모') +
      ' ' +
      fmt(p.count) +
      '건 ÷ 당첨 ' +
      fmt(r.winners) +
      '명 = ' +
      (p.count / r.winners).toLocaleString('ko-KR', { maximumFractionDigits: 2 }),
    at: stamp(p.checkedAt),
    url: p.url,
  };
}
export function liveOffers(data) {
  return (Array.isArray(data?.invites) ? data.invites : []).filter(
    (x) =>
      x && x.name && /^[a-z0-9_-]+$/i.test(x.id) && !x.hidden && x.placeholder === false && !!external(x.url)
  );
}
export function partnerLink(raw, tag) {
  const u = urlOf(raw);
  if (!u || u.hostname !== 'link.coupang.com' || u.port || !tag) return '';
  const tags = u.searchParams.getAll('lptag');
  if (tags.some((t) => t !== tag) || tags.length > 1) return '';
  if (/^\/a\/[A-Za-z0-9_-]+\/?$/.test(u.pathname)) return raw;
  if (u.pathname.startsWith('/re/') && tags.length === 1 && u.searchParams.get('pageKey')) return raw;
  return '';
}
export function readGold(data, partner, now) {
  const list = Array.isArray(data?.items) ? data.items : Array.isArray(data?.data) ? data.data : [];
  const date = kst(data?.updatedAt);
  const dated = Number.isFinite(date) && date <= now + 300000;
  const today = dated && dayKey(date) === dayKey(now);
  const recent =
    dated &&
    !today &&
    now - date <= DAY + 30 * 60000 &&
    dayKey(date) === addDays(dayKey(now), -1) &&
    localTime(now) <= '08:30';
  const link = !partner?.placeholder ? partnerLink(partner?.link, partner?.tag) : '';
  const notice =
    typeof data?.notice === 'string' &&
    data.notice.includes('쿠팡 파트너스') &&
    data.notice.includes('수수료')
      ? data.notice
      : COUPANG_NOTICE;
  const items = [],
    seen = new Set();
  if ((today || recent) && !partner?.placeholder)
    for (const item of list) {
      if (!item) continue;
      const url = partnerLink(item.url || item.productUrl, partner?.tag);
      const name = String(item.name || item.productName || '').trim();
      const category = String(item.category || item.categoryName || '기타').trim();
      const image = urlOf(item.image || item.productImage);
      const price = Number(item.price ?? item.productPrice);
      if (
        !name ||
        !url ||
        item.soldOut === true ||
        item.isSoldOut === true ||
        (item.endsAt && kst(item.endsAt) <= now)
      )
        continue;
      const q = new URL(url).searchParams,
        product = q.get('pageKey') || item.id || item.productId;
      const id = String(
        q.get('vendorItemId') ||
          item.vendorItemId ||
          [product, q.get('itemId') || item.itemId || ''].filter(Boolean).join('-') ||
          url
      );
      if (seen.has(id)) continue;
      seen.add(id);
      items.push({
        id,
        name,
        price: positive(price) && Number.isSafeInteger(price) ? price : null,
        category,
        url,
        image: image && /(^|\.)coupangcdn\.com$/.test(image.hostname) ? image.href : '',
        isRocket: item.isRocket === true,
      });
    }
  return { items, notice, link, today, recent, updatedAt: data?.updatedAt, unavailable: !data || !dated };
}
export function goldPreview(items, wanted = '') {
  const result = [],
    cats = new Set(),
    copy = wanted
      ? [...items.filter((p) => p.category === wanted), ...items.filter((p) => p.category !== wanted)]
      : items;
  for (const p of copy)
    if (!cats.has(p.category) && result.length < 3) {
      cats.add(p.category);
      result.push(p);
    }
  return result.concat(copy.filter((x) => !result.includes(x))).slice(0, 3);
}
export function streak(visited, today) {
  let i = 0;
  const days = new Set(visited);
  while (i < 3660 && days.has(addDays(today, -i))) i++;
  return i;
}
