// Riders: the people who share a machine, one rowing at a time. They are not called rowers by default, as that is also the machine's name.
// Each keeps a name, an age, their steady watts and an intensity, in this browser's
// localStorage. Age decides which sessions they can pick and how the cox talks (sessions.js isYoung).
import { INTENSITY, isYoung } from './sessions.js';

const STORE = 'white-water.riders';
export const COLOURS = ['#c2451b', '#1f5fa8', '#1c7c54', '#7a3fa0', '#8a5a00', '#b0275c', '#0b7285', '#4a5560']; // of the badges, all dark enough for white letters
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
    ...(Number.isInteger(r.colour) && COLOURS[r.colour] ? { colour: r.colour } : {}), // of their badge
    ...(r.plan && typeof r.plan === 'object' ? { plan: r.plan } : {}), // the plan they follow and how far they are (plans.js)
    ...(r.app && typeof r.app === 'object' ? { app: r.app } : {}), // whatever the app keeps of its own for each rider
  };
}

// empty: whether there may be nobody yet (profiles-ui.js asks who it is). Otherwise somebody is made up, to have someone to row.
export function loadRiders(storage = globalThis.localStorage, { empty = false } = {}) {
  let d = {};
  try { d = JSON.parse(storage?.getItem(STORE) || '{}'); } catch { d = {}; }
  const list = (Array.isArray(d.list) ? d.list : []).map(cleanRider);
  if (!list.length && !empty) list.push(cleanRider({ name: 'Person 1' }));
  return { list, last: list.some((r) => r.id === d.last) ? d.last : list[0]?.id ?? null };
}

// The steady watts to begin with when they are not known. Guesses: 150 for an adult, and 5 for each year of age under 14.
export const firstWatts = (age) => (isYoung(age) ? Math.max(20, 5 * age) : 150);
export const freeColour = (list) => { const n = COLOURS.map((_, i) => list.filter((r) => r.colour === i).length); return n.indexOf(Math.min(...n)); };

// Before there were profiles the page made people up: Person 1, and Person 2 and on at a press. Those nobody ever used go, and all others get a colour. used: the ids of those with rows. True if anything changed.
export function tidyRiders(riders, used) {
  const plain = cleanRider(), blank = (r) => /^Person( \d+)?$/.test(r.name) && !used.has(r.id) && !r.plan && !Object.values(r.app ?? {}).some((v) => v && Object.keys(v.rowed ?? v).length)
    && ['age', 'steadyWatts', 'intensity', 'goal', 'maxHr', 'seenHr'].every((k) => r[k] === plain[k]);
  const was = JSON.stringify(riders), list = riders.list.filter((r) => !blank(r));
  for (const r of list) r.colour ??= freeColour(list);
  riders.list.splice(0, riders.list.length, ...list);
  if (!list.some((r) => r.id === riders.last)) riders.last = list[0]?.id ?? null;
  return JSON.stringify(riders) !== was;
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
