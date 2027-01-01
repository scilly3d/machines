// What the numbers mean for one rider: the effort bands in watts and as a pace, what a 2 km test sets, and heart rate zones.
import { EFFORTS } from './sessions.js';
import { ergSpeed } from './engine.js';

// A 2 km test sets the steady watts, which every band is a multiple of (sessions.js EFFORTS). The steady band is the rowing world's UT1, 60 to 70% of the
// power held over 2 km, so the steady watts, its top, are 70%.
export const STEADY_OF_2K = 0.7;
export const steadyFrom2k = (watts) => Math.round(watts * STEADY_OF_2K);

// What a finished session says of the rider's steady watts: { from, to, watts } after a whole 2 km test on a real machine, which may lower them as well; otherwise null.
export function tested(rider, entry) {
  if (entry?.session !== 'dist-2k' || !entry.complete || !entry.real) return null;
  const b = entry.blocks.find((x) => x.kind === 'work');
  return b?.metres >= 1999 && b.watts > 0 ? { from: rider.steadyWatts, to: steadyFrom2k(b.watts), watts: b.watts } : null;
}

export const paceOf = (watts) => (watts > 0 ? 500 / ergSpeed(watts) : null); // s per 500 m
export const bandsOf = (rider) => Object.entries(EFFORTS).filter(([id]) => id !== 'test').map(([id, e]) => ({ id, name: e.name, what: e.what, lo: Math.round(e.lo * rider.steadyWatts), hi: e.hi === Infinity ? null : Math.round(e.hi * rider.steadyWatts) }));

// Heart rate: five zones as shares of the most the heart does, the split that Garmin and Polar start with. From cycle-trainer-xbox (hr_zones.h).
// The most is what the rider typed; or else the higher of 208 - 0.7 x age (Tanaka, Monahan and Seals, 2001; an adult of no age given is taken as 35)
// and the highest they have held here for ten seconds.
const STARTS = [0, 0.6, 0.7, 0.8, 0.9];
const NAMES = ['recovery', 'easy', 'aerobic', 'threshold', 'maximum'], PLAIN = ['gentle', 'easy', 'steady', 'hard', 'flat out'];
export const mostBeats = (rider) => rider.maxHr || Math.max(Math.round(208 - 0.7 * (rider.age || 35)), rider.seenHr || 0);
export function beatZone(bpm, rider, young = false) {
  if (!(bpm > 0)) return null;
  const f = bpm / mostBeats(rider), n = STARTS.findLastIndex((s) => f >= s);
  return { n: n + 1, name: (young ? PLAIN : NAMES)[n] };
}
export function timeInZones(trace, rider) {
  const out = [0, 0, 0, 0, 0];
  for (const h of trace.h) if (h > 0) out[beatZone(h, rider).n - 1]++;
  return out;
}
export const zoneName = (n, young = false) => (young ? PLAIN : NAMES)[n - 1];
// The highest rate held for ten seconds together. Above 230 a belt is at fault, not a heart.
export function heldBeats(trace, seconds = 10) {
  let best = 0;
  for (let i = 0; i + seconds <= trace.h.length; i++) { const few = Math.min(...trace.h.slice(i, i + seconds)); if (few <= 230) best = Math.max(best, few); }
  return best;
}
