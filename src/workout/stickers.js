// Stickers for under 14s, for turning up and for resting, never for power or speed: from cycle-trainer-xbox (rewards.h). They are worked out from the log
// each time. British Rowing's level 1 is at most two rowing sessions a week (sessions.js), so a week counts from one row and a good week has no more than two.
import { counted, dayNumber, weekOf } from './bests.js';
import { dayOf } from './log.js';

const list = (kind, goals, name, how) => goals.map((n) => ({ id: `${kind}-${n}`, kind, goal: n, name: name(n), how: how(n) }));
export const STICKERS = [
  ...list('rows', [1, 3, 5, 10, 25, 50], (n) => (n === 1 ? 'First row' : `${n} rows`), (n) => (n === 1 ? 'Row once' : `Row ${n} times`)),
  ...list('km', [2, 5, 10, 25, 50, 100], (n) => `${n} km`, (n) => `Row ${n} km in all`),
  ...list('hours', [1, 3, 5, 10, 25], (n) => (n === 1 ? '1 hour' : `${n} hours`), (n) => `Row for ${n === 1 ? 'an hour' : `${n} hours`} in all`),
  ...list('streak', [2, 4, 8, 12, 26], (n) => `${n} weeks`, (n) => `Row in ${n} weeks running`),
  ...list('rested', [1, 4, 12], (n) => (n === 1 ? 'Well rested' : `${n} good weeks`), (n) => (n === 1 ? 'A week with a row, and no more than two' : `${n} weeks with a row, and no more than two`)),
];

export function progress(entries, now = Date.now()) {
  const l = counted(entries), per = new Map(), thisWeek = weekOf(dayNumber(dayOf(now)));
  for (const e of l) { const w = weekOf(dayNumber(e.day)); per.set(w, (per.get(w) ?? 0) + 1); }
  let streak = 0, run = 0, before = null;
  for (const w of [...per.keys()].sort((a, b) => a - b)) { run = before === w - 1 ? run + 1 : 1; before = w; streak = Math.max(streak, run); }
  return { rows: l.length, km: l.reduce((a, e) => a + e.metres, 0) / 1000, hours: l.reduce((a, e) => a + e.time, 0) / 3600, streak, rested: [...per].filter(([w, n]) => w < thisWeek && n <= 2).length };
}
export const earned = (entries, now) => { const p = progress(entries, now); return STICKERS.filter((s) => p[s.kind] >= s.goal - 1e-6); };
export function newStickers(entries, entry, now) {
  const had = new Set(earned(entries.filter((e) => e.id !== entry.id), now).map((s) => s.id));
  return earned(entries, now).filter((s) => !had.has(s.id));
}
