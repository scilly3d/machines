// What to do today, from what has been done: a hard day after an easy one or a rest, an easy day after a hard one, and a rest after three days running.
// The rules are cycle-trainer-xbox's (suggest.h, training.h), with rowing sessions. Chosen, not sourced, but for the under-14s' two sessions a week (sessions.js).
import { isYoung } from './sessions.js';
import { counted, dayNumber, weekOf } from './bests.js';
import { dayOf } from './log.js';
import { planNow, sessionOf } from './plans.js';

// How hard a session was. An hour at the top of the firm band, what somebody can hold for about an hour, is 100; twice as hard for half as long is more.
export const load = (e) => { const f = (e.workWatts || e.watts) / (1.15 * (e.steady || 150)); return (e.workTime || e.time) / 36 * f * f; };
export const wasHard = (e) => e.feel === 'hard' || (e.workWatts || e.watts) >= 1.03 * (e.steady || 150) || load(e) >= 75;

// Fitness is the daily load averaged over six weeks, tiredness over one. form below -30: a lot at once.
export function form(entries, now = Date.now()) {
  const today = dayNumber(dayOf(now)), list = counted(entries); let fit = 0, tired = 0;
  if (!list.length) return 0;
  for (let d = Math.max(today - 180, dayNumber(list[0].day)); d <= today; d++) {
    const l = list.filter((e) => dayNumber(e.day) === d).reduce((a, e) => a + load(e), 0);
    fit += (l - fit) / 42; tired += (l - tired) / 7;
  }
  return fit - tired;
}

const HARD = ['int-4x4', 'rate-ladder', 'own:3x480s.firm.120', 'int-8x500', 'int-pyramid', 'int-quick'];

// { kind: 'rest' | 'easy' | 'hard' | 'plan', session (null for a rest), why }
export function suggest(entries, rider, now = Date.now()) {
  const list = counted(entries), today = dayNumber(dayOf(now)), young = isYoung(rider.age), on = (d) => list.filter((e) => dayNumber(e.day) === d);
  const rest = (why) => ({ kind: 'rest', session: null, why }), easy = (id, why) => ({ kind: 'easy', session: sessionOf(id), why });
  if (on(today).length) return rest(young ? 'You have rowed today. Well done!' : 'You have rowed today.');
  if (young) {
    const n = list.filter((e) => weekOf(dayNumber(e.day)) === weekOf(today)).length;
    if (n >= 2) return rest('Two rows this week already. Resting is how you get stronger.');
    if (on(today - 1).length) return rest('You rowed yesterday, so give your arms and legs a day off.');
    return easy('steady-20', 'Long, easy strokes. Or pick a race and have fun.');
  }
  let run = 0; while (on(today - 1 - run).length) run++;
  if (run >= 3) return rest(`You have rowed ${run} days in a row.`);
  const plan = planNow(rider);
  if (plan?.session) return { kind: 'plan', session: plan.session, why: `${plan.plan.name}: week ${plan.week + 1}, row ${plan.day + 1} of ${plan.days}.` };
  if (!list.length) return easy('steady-20', 'A first row to see how it feels.');
  const gap = today - dayNumber(list.at(-1).day);
  if (gap >= 7) return easy('steady-20', 'It has been a week or more, so start gently.');
  if (on(today - 1).some(wasHard)) return easy('rate-20-20', 'Yesterday was a hard one.');
  if (form(list, now) < -30) return easy('rate-20-20', 'You have done a lot in the last few days.');
  const last = (id) => list.findLast((e) => e.session === id)?.when ?? 0, id = [...HARD].sort((a, b) => last(a) - last(b))[0];
  return { kind: 'hard', session: sessionOf(id), why: gap > 1 ? 'You are rested, so today can be a hard one.' : 'Yesterday was easy, so today can be a hard one.' };
}

// "Too easy or too hard?": what the answer does to the rider's intensity, a step of 5% within its limits. null: nothing changes.
export function intensityAfter(rider, feel, { min, max, step }) {
  const to = Math.max(min, Math.min(max, rider.intensity + (feel === 'easy' ? step : feel === 'hard' ? -step : 0)));
  return to === rider.intensity ? null : to;
}
