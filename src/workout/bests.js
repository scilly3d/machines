// A rider's weeks, and their bests. All of it is worked out from the log's entries each time, so nothing can fall out of step with them.
// Only sessions that a real machine powered count: the keyboard's watts are nobody's.
import { dayOf } from './log.js';

// Days as numbers, so that weeks are easy. They are the rider's own dates, whatever the clocks do.
export const dayNumber = (day) => Math.round(Date.parse(`${day}T00:00:00Z`) / 864e5);
export const weekOf = (n) => Math.floor((n + 3) / 7); // 1970-01-01 was a Thursday; weeks run Monday to Sunday
export const counted = (entries) => entries.filter((e) => e.real);

// The last `n` weeks, oldest first, ending with the one `now` is in: { week, rows, time, metres, days: [7 of true or false, Monday first] }
export function weeks(entries, n = 8, now = Date.now()) {
  const last = weekOf(dayNumber(dayOf(now)));
  const out = Array.from({ length: n }, (_, i) => ({ week: last - n + 1 + i, rows: 0, time: 0, metres: 0, days: Array(7).fill(false) }));
  for (const e of counted(entries)) {
    const d = dayNumber(e.day), w = out[weekOf(d) - out[0].week];
    if (w) { w.rows++; w.time += e.time; w.metres += e.metres; w.days[(((d + 3) % 7) + 7) % 7] = true; }
  }
  return out;
}

// How many weeks in a row have met the goal. This week counts once it has; until then it does not break the run.
export function streak(entries, goal, now = Date.now()) {
  const per = new Map();
  for (const e of counted(entries)) { const w = weekOf(dayNumber(e.day)); per.set(w, (per.get(w) ?? 0) + 1); }
  let w = weekOf(dayNumber(dayOf(now))), n = 0;
  if ((per.get(w) ?? 0) < goal) w--;
  while ((per.get(w) ?? 0) >= goal) { n++; w--; }
  return n;
}

// The fastest `metres` anywhere in a trace, in seconds, or null if it is not that long.
export function fastest(trace, metres) {
  const m = [0, ...trace.m], t = m.map((_, i) => i); // metres at the end of each second, from the start
  if (trace.end?.[0] > t.at(-1)) { t.push(trace.end[0]); m.push(trace.end[1]); } // and the part of a second at the very end
  let best = null, j = 1;
  for (let i = 0; i < m.length; i++) {
    while (j < m.length && m[j] - m[i] < metres - 0.05) j++; // metres are kept to the tenth
    if (j >= m.length) break;
    const over = Math.max(0, m[j] - m[i] - metres), took = t[j] - t[i] - (m[j] > m[j - 1] ? (over * (t[j] - t[j - 1])) / (m[j] - m[j - 1]) : 0);
    if (best === null || took < best) best = took;
  }
  return best;
}
// The furthest in `seconds`, in metres, or null.
export function furthest(trace, seconds) {
  const m = [0, ...trace.m];
  let best = null;
  for (let i = 0; i + seconds < m.length; i++) best = Math.max(best ?? 0, m[i + seconds] - m[i]);
  return best;
}

export const DISTANCES = [{ id: '500', name: '500 m', metres: 500 }, { id: '2000', name: '2 km', metres: 2000 }, { id: '5000', name: '5 km', metres: 5000 }];
const HALF_HOUR = 1800;
// What a session would set, kept with its entry when it is saved so that its trace need not be read again.
export const marksOf = (trace) => ({
  ...Object.fromEntries(DISTANCES.map((d) => [d.id, fastest(trace, d.metres)]).filter(([, t]) => t !== null).map(([k, t]) => [k, Math.round(t * 10) / 10])),
  ...(trace.m.length >= HALF_HOUR ? { half: Math.round(furthest(trace, HALF_HOUR)) } : {}),
});

// The bests: [{ id, name, value, unit: 's' | 'm', better: 'less' | 'more', entry }]. young: only how far and how long, never how fast (sessions.js), but for a race they rowed to the finish.
export function bests(entries, { young = false } = {}) {
  const list = counted(entries), out = [];
  const top = (id, name, unit, better, of) => {
    let best = null;
    for (const e of list) { const v = of(e); if (v > 0 && (!best || (better === 'less' ? v < best.value : v > best.value))) best = { id, name, unit, better, value: v, entry: e }; }
    if (best) out.push(best);
  };
  if (!young) {
    for (const d of DISTANCES) top(d.id, d.name, 's', 'less', (e) => e.marks?.[d.id]);
    top('half', '30 minutes', 'm', 'more', (e) => e.marks?.half);
  }
  for (const c of new Map(list.filter((e) => e.course?.time).map((e) => [e.course.id, e.course])).values()) top(`course-${c.id}`, c.name, 's', 'less', (e) => (e.course?.id === c.id ? e.course.time : 0)); // entry.course: { id, name, time }, if the app raced one
  top('far', 'Longest distance', 'm', 'more', (e) => e.metres);
  top('long', 'Longest time', 's', 'more', (e) => e.time);
  return out;
}

// What the newest entry beat: the bests it holds, each with what it was before. The first ever of a kind is not a beating.
export function beaten(entries, entry, options) {
  const before = new Map(bests(entries.filter((e) => e.id !== entry.id), options).map((b) => [b.id, b]));
  return bests([...entries.filter((e) => e.id !== entry.id), entry], options).filter((b) => b.entry.id === entry.id && before.has(b.id)).map((b) => ({ ...b, was: before.get(b.id).value }));
}
