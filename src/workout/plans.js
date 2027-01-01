// Training plans of several weeks. They are this project's own, built on the shapes that rowing plans share: most of it steady, one or two harder days a
// week, a little more each week and a lighter one now and then (compare Concept2's, https://www.concept2.com/training/plans). No coach has looked at them.
//
// A week is a list of sessions, each an id of sessions.js or a custom one's word (custom.js). They are done in order and a week is not tied to the calendar:
// somebody who misses three days goes on where they were. Not for under 14s, who row for fun and no more than twice a week (sessions.js).
import { SESSIONS, isYoung } from './sessions.js';
import { customFrom, customSession } from './custom.js';
import { dailySession } from './daily.js';

const own = (...rows) => `own:${rows.join('_')}`;
const s = (reps, min, effort, rest = 0, rate = '') => `${reps}x${Math.round(min * 60)}s.${effort}.${Math.round(rest * 60)}${rate ? `.${rate}` : ''}`;
const m = (reps, metres, effort, rest = 0) => `${reps}x${metres}m.${effort}.${Math.round(rest * 60)}`;

export const PLANS = [
  {
    id: 'start', name: 'Getting going', blurb: 'Six weeks, three rows a week, from ten easy minutes to half an hour without stopping.',
    weeks: [
      [own(s(3, 3, 'easy', 1)), own(s(4, 3, 'easy', 1)), own(s(3, 4, 'steady', 1))],
      [own(s(3, 5, 'easy', 1)), own(s(4, 4, 'steady', 1)), own(s(3, 5, 'steady', 1, 20))],
      [own(s(2, 8, 'steady', 2)), own(s(6, 1, 'firm', 1)), own(s(2, 10, 'steady', 2, 20))],
      ['steady-10', own(s(3, 6, 'steady', 1)), own(s(2, 10, 'steady', 1, 20))],
      [own(s(2, 12, 'steady', 2, 20)), own(s(8, 1, 'firm', 1)), 'steady-20'],
      [own(s(3, 8, 'steady', 1, 20)), 'steady-20', 'steady-30'],
    ],
  },
  {
    id: 'faster-2k', name: 'A faster 2 km', blurb: 'Eight weeks, four rows a week. It begins and ends with the 2 km test, which sets your targets. For somebody who rows half an hour already.',
    weeks: [
      ['dist-2k', 'steady-20', own(s(3, 8, 'firm', 2)), 'rate-20-30'],
      ['steady-30', 'int-4x4', 'rate-20-20', own(s(3, 10, 'firm', 2))],
      ['steady-30', 'int-8x500', 'rate-20-30', 'rate-ladder'],
      ['steady-20', own(s(4, 3, 'hard', 3)), 'rate-18-20', 'steady-20'],
      ['steady-45', own(m(4, 1000, 'hard', 4)), 'rate-20-30', own(s(3, 10, 'firm', 2))],
      ['steady-30', 'int-8x500', 'rate-20-30', own(s(2, 15, 'firm', 3))],
      ['steady-45', own(m(3, 1000, 'hard', 5)), 'rate-20-20', 'int-pyramid'],
      ['steady-20', own(m(4, 500, 'hard', 3)), 'rate-18-20', 'dist-2k'],
    ],
  },
  {
    id: 'further', name: 'Row further', blurb: 'Eight weeks, three rows a week, nearly all of it steady, up to 10 km in one go.',
    weeks: [
      ['steady-20', own(s(2, 12, 'steady', 1, 20)), own(s(3, 8, 'steady', 1))],
      ['steady-20', own(s(3, 8, 'firm', 2)), 'steady-30'],
      ['rate-20-20', own(s(2, 15, 'steady', 1)), 'dist-5k'],
      ['steady-20', own(s(5, 2, 'firm', 1)), 'steady-20'],
      ['rate-20-30', own(s(3, 10, 'firm', 2)), own(m(1, 6000, 'steady'))],
      ['steady-30', own(s(3, 12, 'steady', 1, 20)), own(m(1, 7500, 'steady'))],
      ['rate-20-30', own(s(3, 10, 'firm', 2)), 'steady-45'],
      ['steady-20', own(s(2, 10, 'steady', 1, 20)), 'dist-10k'],
    ],
  },
];
export const planById = (id) => PLANS.find((p) => p.id === id) ?? null;

// A session from its id or its word. A custom one keeps its word as its id, so that it can be told again in the log.
export function sessionOf(id, young = false) {
  if (/^daily-\d{4}-\d\d-\d\d$/.test(id)) return dailySession(id.slice(6), young);
  const ready = SESSIONS.find((x) => x.id === id);
  if (ready) return ready;
  const rows = customFrom(id);
  if (!rows) return null;
  const { custom, ...s } = customSession({ id, rows }); // not one of the rider's own, so there is nothing to edit
  return { ...s, group: 'Picked for you' };
}

// Where a rider is in their plan: { plan, week, day (both from 0), done, of, session, over }, or null without one. rider.plan: { id, done, since }
export function planNow(rider) {
  const plan = !isYoung(rider.age) && planById(rider.plan?.id);
  if (!plan) return null;
  const all = plan.weeks.flatMap((w, week) => w.map((id, day) => ({ id, week, day }))), done = Math.min(rider.plan.done ?? 0, all.length), next = all[done];
  return { plan, done, of: all.length, over: !next, week: next?.week ?? plan.weeks.length - 1, day: next?.day ?? 0, days: plan.weeks[next?.week ?? 0].length, session: next ? sessionOf(next.id) : null };
}
export const startPlan = (id) => ({ id, done: 0, since: Date.now() });
// A finished session moves the plan on if it is the one that was next. It is asked for by id, not by whether it was rowed from the plan's own button.
export function planAfter(rider, entry) {
  const now = planNow(rider);
  return now?.session && entry.complete && entry.real && entry.session === now.session.id ? { ...rider.plan, done: now.done + 1 } : null;
}
