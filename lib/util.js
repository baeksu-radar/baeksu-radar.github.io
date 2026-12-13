import { esc, kst, external, announcement, dayKey, addDays, deadlineOf, endLabel } from './core.js';
import { review } from './review.js';
export const SITE_URL = 'https://baeksu-radar.github.io/';
const kstKey = dayKey;
const shiftDayKey = addDays;
export function qrSvg(text, label) {
  if (typeof qrcode !== 'function') return '';
  try {
    var q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    var n = q.getModuleCount();
    var d = '';
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (q.isDark(r, c)) d += 'M' + c + ' ' + r + 'h1v1h-1z';
      }
    }
    var q4 = 4,
      span = n + q4 * 2;
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
      -q4 +
      ' ' +
      -q4 +
      ' ' +
      span +
      ' ' +
      span +
      '" width="100%" height="100%" shape-rendering="crispEdges" role="img" aria-label="' +
      esc(label || 'QR코드') +
      '"><rect x="' +
      -q4 +
      '" y="' +
      -q4 +
      '" width="' +
      span +
      '" height="' +
      span +
      '" fill="#ffffff"/><path d="' +
      d +
      '" fill="#1c1917"/></svg>'
    );
  } catch {
    return '';
  }
}
/* ---------- .ics 캘린더 파일 (표준 VCALENDAR, 외부 API 없음) ---------- */
function icsEsc(s) {
  return String(s == null ? '' : s)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}
/* RFC 5545 75바이트 줄바꿈 — 한글·이모지를 중간에서 자르지 않는다 */
function icsFold(line) {
  var chars = Array.from(String(line == null ? '' : line));
  var out = [],
    buf = '',
    bytes = 0;
  for (var i = 0; i < chars.length; i++) {
    var ch = chars[i];
    var b = unescape(encodeURIComponent(ch)).length;
    if (bytes + b > 73) {
      out.push(buf);
      buf = ' ';
      bytes = 1;
    }
    buf += ch;
    bytes += b;
  }
  out.push(buf);
  return out.join('\r\n');
}
function icsStamp(d) {
  var p = function (n) {
    return (n < 10 ? '0' : '') + n;
  };
  return (
    d.getUTCFullYear() +
    p(d.getUTCMonth() + 1) +
    p(d.getUTCDate()) +
    'T' +
    p(d.getUTCHours()) +
    p(d.getUTCMinutes()) +
    p(d.getUTCSeconds()) +
    'Z'
  );
}
function icsLocal(key, hh, mm) {
  return key.replace(/-/g, '') + 'T' + (hh < 10 ? '0' : '') + hh + (mm < 10 ? '0' : '') + mm + '00';
}
function icsHash(s) {
  var h = 5381;
  for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
function icsTimezone() {
  return [
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Seoul',
    'X-LIC-LOCATION:Asia/Seoul',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:+0900',
    'TZOFFSETTO:+0900',
    'TZNAME:KST',
    'DTSTART:19700101T000000',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];
}

/* 매일 오전 8시 5분 체크 루틴 */
export function dailyIcsText() {
  var now = new Date();
  var today = kstKey(now);
  var start = today;
  if (now.getTime() > Date.parse(today + 'T08:05:00+09:00')) start = shiftDayKey(today, 1);
  var lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Baeksu Radar//Daily Check//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ].concat(icsTimezone());
  lines.push('BEGIN:VEVENT');
  lines.push('UID:daily-check@baeksu-radar.github.io');
  lines.push('DTSTAMP:' + icsStamp(now));
  lines.push('DTSTART;TZID=Asia/Seoul:' + icsLocal(start, 8, 5));
  lines.push('DTEND;TZID=Asia/Seoul:' + icsLocal(start, 8, 20));
  lines.push('RRULE:FREQ=DAILY;BYHOUR=8;BYMINUTE=5');
  lines.push('SUMMARY:' + icsEsc('🔥 쌀먹 레이더 오늘의 기프티콘 체크'));
  lines.push(
    'DESCRIPTION:' + icsEsc('마감 전 기프티콘·설문·앱테크 이벤트를 확인하는 시간입니다.\n' + SITE_URL)
  );
  lines.push('URL:' + SITE_URL);
  lines.push('BEGIN:VALARM');
  lines.push('TRIGGER:PT0M');
  lines.push('ACTION:DISPLAY');
  lines.push('DESCRIPTION:' + icsEsc('쌀먹 레이더 — 오늘 새 이벤트 확인'));
  lines.push('END:VALARM');
  lines.push('END:VEVENT');
  lines.push('END:VCALENDAR');
  return lines.map(icsFold).join('\r\n') + '\r\n';
}
export function downloadText(name, mime, text) {
  try {
    var blob = new Blob([text], { type: mime + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.hidden = true;
    a.textContent = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 1500);
    return true;
  } catch {
    return false;
  }
}

// Reminders are files downloaded explicitly. No background notifications.
export function eventIcsText(e, kind = 'deadline', now = Date.now()) {
  const announce = kind === 'announce';
  const when = deadlineOf(e);
  const key = announce ? announcement(e) : when?.day;
  if (!key) return '';
  const morning = kst(key + 'T09:00');
  const start = announce ? morning : Math.max(now + 60000, Math.min(morning, when.close - 3600000));
  if (!announce && start >= when.close) return '';
  const verdict = review(e);
  if (verdict.status === 'block') return '';
  const href = (announce && external(e.resultUrl)) || verdict.link || SITE_URL + '#my';
  const end = announce ? start + 900000 : Math.min(start + 900000, when.close);
  const label = (announce ? '발표 확인 · ' : '마감 확인 · ') + e.title;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Baeksu Radar//Calendar//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    'UID:' + kind + '-' + icsHash(e.id) + '@baeksu-radar.github.io',
    'DTSTAMP:' + icsStamp(new Date(now)),
    'DTSTART:' + icsStamp(new Date(start)),
    'DTEND:' + icsStamp(new Date(end)),
    'SUMMARY:' + icsEsc(label),
    'DESCRIPTION:' +
      icsEsc((announce ? e.announceLabel || '공지 확인' : endLabel(e)) + '\n' + href + '\n' + SITE_URL + '#my'),
    'URL:' + href,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:PT0M',
    'DESCRIPTION:' + icsEsc(label),
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(icsFold).join('\r\n') + '\r\n';
}
export async function copy(text) {
  if (!text) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const node = document.createElement('textarea');
    node.value = text;
    node.style.cssText = 'position:fixed;top:0;left:-9999px';
    (document.querySelector('dialog[open]') || document.body).append(node);
    node.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      node.remove();
    }
  }
}
export async function share(title, url) {
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return '';
    } catch (e) {
      if (e.name === 'AbortError') return '';
    }
  }
  return (await copy(url))
    ? '공유 주소를 복사했어요.'
    : '복사하지 못했어요. 브라우저의 공유 기능을 이용하세요.';
}
