import { external, urlOf, eventSource, kst, stamp, esc as h } from './core.js';

const forms =
  /(^|\.)(forms\.gle|form\.naver\.com|forms\.office\.com|forms\.cloud\.microsoft|form\.office\.com|naver\.me|surveylink\.co\.kr)$/i;
const short =
  /(^|\.)(bit\.ly|vo\.la|naver\.me|han\.gl|url\.kr|tinyurl\.com|buly\.kr|t\.co|m\.site\.naver\.com|me2\.do)$/i;
const isForm = (u) =>
  !!u && (forms.test(u.hostname) || (u.hostname === 'docs.google.com' && u.pathname.startsWith('/forms/')));
const aggregators =
  /(^|\.)(eventnara\.co\.kr|freeticket\.co\.kr|ssalmeok\.net|events\.kr|ssulbox\.com|eventhouse\.kr|moapick24\.com|ddalkak\.work)$/i;
// A separate check of the form and collector is required even for verified source posts.
export function review(r) {
  const checks = r.review || {},
    src = eventSource(r);
  const input = urlOf(r.formUrl || src.href || r.url, false);
  const domain = input?.hostname || '';
  const shortLink = short.test(domain);
  const official = urlOf(r.officialUrl);
  const hasProof =
    !!official && !isForm(official) && !short.test(official.hostname) && !aggregators.test(official.hostname);
  const risks = Array.isArray(checks.risks)
    ? checks.risks.filter((v) => typeof v === 'string' && v.trim())
    : [];
  const raw = String(r.notes || '') + ' ' + String(r.requires || '');
  const requiresSecret =
    /(주민등록번호\s*(전체|13자리)|카드\s*비밀번호|계좌\s*비밀번호|신분증\s*사본|통장\s*사본|카드번호\s*\/\s*CVC|APK\s*(파일\s*)?설치)/i.test(
      raw
    );
  const deny = ['blocked', 'block', 'unsafe', 'invalid', 'mismatch', 'cancelled'];
  const blocked =
    [checks.status, r.sourceStatus, r.formStatus].some((v) => deny.includes(String(v).toLowerCase())) ||
    requiresSecret ||
    ['asksForSecrets', 'idCopy', 'unknownInstaller', 'unverifiedMessenger', 'fakeLogin', 'issuerMismatch'].some(
      (k) => checks[k] === true
    );
  const held = ['hold', 'review', 'unverified'].some((v) =>
    [checks.status, r.sourceStatus, r.formStatus].some((status) => String(status).toLowerCase() === v)
  );
  const target = urlOf(checks.finalUrl);
  const form = !!r.formUrl || isForm(input) || isForm(target);
  const proofTime = kst(checks.checkedAt);
  const approved = !!(
    hasProof &&
    target &&
    !!external(src.href) &&
    checks.link === src.href &&
    (input?.href === target.href || shortLink || isForm(input)) &&
    input?.protocol === 'https:' &&
    !short.test(target.hostname) &&
    checks.collector &&
    checks.purpose &&
    checks.contactChecked === true &&
    checks.issuerMatched === true &&
    checks.consentChecked === true &&
    checks.risksChecked === true &&
    Array.isArray(checks.risks) &&
    !risks.length &&
    Number.isFinite(proofTime) &&
    proofTime <= Date.now() + 300000 &&
    String(checks.status).toLowerCase() === 'pass' &&
    checks.link === input.href
  );
  const status = blocked ? 'block' : approved && !held ? 'pass' : 'hold';
  const reason = blocked
    ? '신원 불일치 또는 위험한 요구가 표시되어 외부 이동을 차단했습니다.'
    : status === 'pass'
      ? '공지와 폼의 수집 주체, 목적, 연락처를 대조한 자료입니다. 변경된 조건이 있는지 확인하세요.'
      : risks.length
        ? risks.join(' · ')
        : r.reviewReason ||
          (!input
            ? '참여 주소가 없습니다.'
            : !input.href.startsWith('https:')
              ? '암호화된 참여 주소를 확인하세요.'
              : shortLink
                ? '단축 주소입니다. 공식 공지와 이동한 주소를 먼저 대조하세요.'
                : form && !hasProof
                  ? '신청 양식을 연결한 주최 측 공식 공지를 먼저 확인하세요.'
                  : !src.verified
                    ? '주최 측 원문과 응모 조건을 먼저 확인하세요.'
                    : '원문 확인과 별개로 양식의 개인정보 수집 주체와 목적을 확인하세요.');
  const onlyEvidence =
    status === 'hold' && (form || held || input?.protocol === 'http:' || (r.source?.discovery && hasProof));
  const proof = hasProof ? official.href : '';
  const ref = urlOf(src.ref);
  const evidence = proof || (ref && !isForm(ref) && !short.test(ref.hostname) ? ref.href : '');
  const link = blocked ? '' : onlyEvidence ? evidence : external(src.href);
  const label = onlyEvidence
    ? proof
      ? '공식 공지 보기'
      : '출처 보기'
    : status === 'pass'
      ? src.name
      : shortLink
        ? '연결 주소 확인'
        : form
          ? '폼 정보 확인'
          : src.name;
  return {
    status,
    reason,
    domain,
    link,
    label,
    form,
    shortLink,
    onlyEvidence,
    proof,
    final: target?.hostname || '',
    collector: checks.collector || '',
    purpose: checks.purpose || '',
    at: Number.isFinite(proofTime) ? stamp(checks.checkedAt) : '',
  };
}
export function reviewBox(r) {
  const verdict = review(r);
  const { status, reason, domain, final, collector, purpose, at } = verdict;
  const label = { pass: '확인 완료', hold: '직접 확인 필요', block: '링크 차단' }[status];
  return `<div class="sourceCheck ${status}"><b>${label} · ${h(domain || '주소 미확인')}</b>
  <p>${h(reason)}</p><details><summary>개인정보 입력 전 확인할 사항</summary>
  <p>공식 공지　${h(urlOf(verdict.proof)?.hostname || '별도 근거 미등록')}<br>최종 주소　${h(final || '확인 필요')}<br>수집 주체　${h(collector || '확인 필요')}<br>수집 목적　${h(purpose || '확인 필요')}${at ? '<br>검토 시각　' + h(at) : ''}</p>
  <p>기관명과 담당자 연락처를 공식 공지와 대조하세요. 신분증 사본, 계좌 비밀번호, 카드 보안번호, 출처가 불분명한 앱 설치를 요구하면 중단하세요.</p></details></div>`;
}
export function needsSteps(r) {
  const details = [r.title, r.channel, r.joinType, r.notes, r.requires].join(' ');
  return (
    r.login !== false ||
    r.purchaseRequired === true ||
    r.authRequired === true ||
    /회원\s*가입|본인\s*인증|휴대폰\s*인증|문자\s*인증|캡차|앱\s*설치|공유\s*필수|팔로[우잉]|구독|댓글|태그|친구\s*추가|SNS|인스타그램|매크로\s*금지|AI\s*금지/i.test(
      details
    )
  );
}
export const isTrial = (r) =>
  r.joinType === '체험단' || /체험단|서포터즈|제품\s*테스터|리뷰어\s*모집|테스터\s*모집/.test(r.title || '');

// Additional publishers must provide first-party evidence. Keep legacy, labelled listings usable.
export function canDisplay(r, now) {
  const check = review(r);
  if (check.status === 'block') return false;
  if (!r.source?.discovery) return true;
  const verified = kst(r.source.checkedAt),
    first = kst(r.firstSeenAt);
  return Boolean(
    check.proof &&
      r.host &&
      r.verification === 'original' &&
      r.source.label &&
      Number.isFinite(verified) &&
      verified <= now + 300000 &&
      Number.isFinite(first) &&
      first <= now + 300000 &&
      (r.deadlinePrecision || r.deadline?.length === 10) &&
      !r.manual
  );
}
