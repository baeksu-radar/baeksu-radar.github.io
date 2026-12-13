import { addDays, validDate } from './core.js';
export const keys = {
  saved: 'rewardradar.saved.v1',
  held: 'radar.held.v1',
  checks: 'radar.checks.v1',
  muted: 'radar.muted.v1',
  done: 'rewardradar.done.v1',
  passed: 'radar.skipped.v2',
  inviteDone: 'radar.invite.done.v1',
  inviteLike: 'radar.invite.like.v1',
  views: 'radar.invite.views.v1',
  routine: 'radar.routine.v1',
  routineDone: 'radar.routine.done.v1',
  hidden: 'radar.invite.hidden.v2',
  visitDays: 'radar.visit.days.v1',
  seen: 'radar.seen.ids.v1',
  records: 'radar.entries.v2',
  words: 'radar.topics.v2',
  category: 'radar.deal.preference.v2',
  fresh: 'radar.fresh.v2',
  consent: 'radar.consent.v1',
  routineDay: 'radar.routine.day.v2',
};
export let storageOK = true;
export function read(key, defaultValue) {
  try {
    const v = JSON.parse(localStorage.getItem(keys[key] || key));
    return v ?? defaultValue;
  } catch {
    return defaultValue;
  }
}
export function write(key, value) {
  try {
    localStorage.setItem(keys[key] || key, JSON.stringify(value));
    return true;
  } catch {
    storageOK = false;
    return false;
  }
}
function strings(key) {
  const a = read(key, []);
  return (Array.isArray(a) ? a : []).filter((k) => typeof k === 'string' && k);
}
function map(key) {
  const value = read(key, {});
  return new Map(Object.entries(value && typeof value === 'object' && !Array.isArray(value) ? value : {}));
}
export function loadState(today) {
  const state = {};
  for (const key of [
    'saved',
    'held',
    'muted',
    'done',
    'passed',
    'inviteDone',
    'inviteLike',
    'hidden',
    'routine',
    'routineDone',
  ])
    state[key] = new Set(strings(key));
  state.records = map('records');
  for (const [k, v] of state.records)
    if (!v || typeof v !== 'object' || v.row?.id !== k) state.records.delete(k);
  state.views = map('views');
  state.checks = map('checks');
  state.words = strings('words')
    .filter((w) => w.length <= 24)
    .slice(0, 8);
  state.category = read('category', '');
  const days = strings('visitDays').filter((d) => validDate(d) && d <= today);
  if (read('routineDay', days.at(-1)) !== today) {
    state.routineDone.clear();
    write('routineDone', []);
  }
  write('routineDay', today);
  state.returning = days.some((d) => d < today && d >= addDays(today, -7));
  state.previous = days
    .filter((d) => d < today)
    .sort()
    .at(-1);
  state.days = [...new Set([...days, today])].sort().slice(-365);
  write('visitDays', state.days);
  state.fresh = new Set();
  return state;
}
export function toggle(s, name, id, enabled = !s[name].has(id)) {
  if (enabled) s[name].add(id);
  else s[name].delete(id);
  write(name, [...s[name]]);
  return enabled;
}
export function record(s, e, patch = {}) {
  if (s.saved.has(e.id) || s.done.has(e.id) || s.held.has(e.id)) {
    const prev = s.records.get(e.id) || {};
    s.records.set(e.id, { ...prev, ...patch, row: e });
  } else s.records.delete(e.id);
  write('records', Object.fromEntries(s.records));
}
export function sync(s, normalized, active, today) {
  // Resolve changed source IDs without losing users' marks when the feed is de-duplicated.
  const oldId = (k) => normalized.alias.get(k) || k;
  const byId = new Map(normalized.all.map((r) => [r.id, r]));
  for (const name of ['saved', 'done', 'passed', 'held']) {
    s[name] = new Set([...s[name]].map(oldId));
    write(name, [...s[name]]);
  }
  // A completed record wins over an earlier hold or skip after a merge.
  for (const id of s.done) {
    s.passed.delete(id);
    s.held.delete(id);
  }
  for (const id of s.held) s.passed.delete(id);
  write('held', [...s.held]);
  write('passed', [...s.passed]);
  for (const [id, prev] of s.records) {
    const key = oldId(id);
    if (key !== id) {
      if (!s.records.has(key) || (!s.records.get(key).status && prev.status))
        s.records.set(key, { ...prev, row: { ...prev.row, id: key } });
      s.records.delete(id);
    }
  }
  for (const id of new Set([...s.saved, ...s.done, ...s.held])) {
    const row = byId.get(id);
    if (row) {
      const old = s.records.get(id) || {};
      const prior = old.row || {};
      s.records.set(id, {
        ...old,
        row: {
          ...row,
          announceAt: row.announceAt || prior.announceAt,
          announceLabel: row.announceLabel || prior.announceLabel,
          resultUrl: row.resultUrl || prior.resultUrl,
        },
      });
    }
  }
  for (const id of s.records.keys())
    if (!s.saved.has(id) && !s.done.has(id) && !s.held.has(id)) s.records.delete(id);
  write('records', Object.fromEntries(s.records));
  if (!active.length) return;
  const seen = new Set(strings('seen').map(oldId));
  const batch = read('fresh', null);
  const diff = active.filter((r) => seen.size && !seen.has(r.id)).map((r) => r.id);
  const todayIDs = batch?.day === today && Array.isArray(batch.ids) ? batch.ids : [];
  s.fresh = new Set([
    ...todayIDs.map(oldId),
    ...diff.filter(() => diff.length <= active.length * 0.5),
    ...active.filter((r) => r.firstSeenAt?.slice(0, 10) === today).map((r) => r.id),
  ]);
  write('fresh', { day: today, ids: [...s.fresh] });
  write(
    'seen',
    active.map((r) => r.id)
  );
}
export function membersOf(s, rows, key) {
  return [...s[key]]
    .reverse()
    .map((id) => s.records.get(id)?.row || rows.get(id) || { id, title: '예전 참여 기록', archived: true })
    .filter(Boolean);
}
