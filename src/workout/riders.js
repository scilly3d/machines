// Riders: the people who share a machine, one rowing at a time. They are not called rowers by default, as that is also the machine's name.
// Each keeps a name, an age, their steady watts and an intensity, in this browser's
// localStorage. Age decides which sessions they can pick and how the cox talks (sessions.js isYoung).
import { INTENSITY, isYoung } from './sessions.js';

const STORE = 'white-water.riders';
const clamp = (v, lo, hi, d) => (Number.isFinite(+v) && v !== '' ? Math.max(lo, Math.min(hi, +v)) : d);

export function cleanRider(r = {}) {
  return {
    id: r.id || Math.random().toString(36).slice(2, 10),
    name: String(r.name ?? 'Person').slice(0, 24).replace(/^Rower (\d+)$/, 'Person $1') || 'Person',
    age: Math.round(clamp(r.age, 0, 120, 0)), // 0: not given, treated as an adult
    steadyWatts: Math.round(clamp(r.steadyWatts, 20, 600, 150)),
    intensity: Math.round(clamp(r.intensity, INTENSITY.min, INTENSITY.max, 100) / INTENSITY.step) * INTENSITY.step,
    goal: Math.round(clamp(r.goal, 1, isYoung(+r.age) ? 2 : 7, isYoung(+r.age) ? 1 : 3)), // rows a week to aim at. Under 14 no more than two (sessions.js)
    maxHr: Math.round(clamp(r.maxHr, 0, 230, 0)), // the most their heart does, if they know it; 0: worked out (zones.js)
    seenHr: Math.round(clamp(r.seenHr, 0, 230, 0)), // the most it has held here
    ...(r.plan && typeof r.plan === 'object' ? { plan: r.plan } : {}), // the plan they follow and how far they are (plans.js)
    ...(r.app && typeof r.app === 'object' ? { app: r.app } : {}), // whatever the app keeps of its own for each rider
  };
}

export function loadRiders(storage = globalThis.localStorage) {
  let d = {};
  try { d = JSON.parse(storage?.getItem(STORE) || '{}'); } catch { d = {}; }
  const list = (Array.isArray(d.list) ? d.list : []).map(cleanRider);
  if (!list.length) list.push(cleanRider({ name: 'Person 1' }));
  return { list, last: list.some((r) => r.id === d.last) ? d.last : list[0].id };
}

export function saveRiders(riders, storage = globalThis.localStorage) {
  try { storage?.setItem(STORE, JSON.stringify(riders)); } catch { /* private mode */ }
}

// Steady watts learned from a session: in a steady session, ten minutes in a row averaged above the rider's
// steady band means their steady is higher than the number says, so it is raised to that average. It is never
// lowered by a session (an easy day says nothing about what they can hold); the rider can lower it by hand.
// The ten minutes and the steady-only rule are chosen, not sourced.
export const LEARN_SECONDS = 600;
export function learnedSteady(rider, workout, session) {
  const steady = session.blocks.every((b) => b.effort === 'steady');
  if (!steady) return null;
  const best = workout.bestAverage(LEARN_SECONDS);
  const top = (rider.steadyWatts * workout.intensity) / 100;
  if (!(best > top)) return null;
  return { from: rider.steadyWatts, to: Math.round(best * 100 / workout.intensity) };
}
