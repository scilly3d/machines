// Today's row: fifteen minutes, the same for everyone on the same date, and another one tomorrow. Two easy minutes, eleven of something, two easy minutes.
// Under 14 its firm and hard pieces are steady ones (sessions.js). The shapes are this project's own.
import { dayNumber } from './bests.js';
import { dayOf } from './log.js';

const piece = (time, effort, label, rate) => ({ kind: effort === 'easy' ? 'rest' : 'work', time, effort, label, ...(rate ? { rate } : {}) });
const easy = (time) => piece(time, 'easy', 'Easy');
const SHAPES = [
  ['Five pushes', 'Five pushes of 80 seconds with a breather after each.', Array.from({ length: 5 }, (_, i) => [piece(80, 'firm', `Push ${i + 1}/5`), easy(52)]).flat()],
  ['Up the rates', 'Long and slow to begin with, and a little quicker every two minutes.', [18, 20, 22, 24, 22].map((r) => piece(132, r > 22 ? 'firm' : 'steady', `Rate ${r}`, r))],
  ['Three threes', 'Three lots of three minutes with a minute off between.', [1, 2, 3].flatMap((i) => [piece(180, 'firm', `Three ${i}/3`), ...(i < 3 ? [easy(60)] : [])])],
  ['Long strokes', 'Eleven minutes at 20 strokes a minute. Make each one count.', [piece(660, 'steady', 'Long strokes', 20)]],
  ['Quick ones', 'Ten short hard ones with a rest after each.', Array.from({ length: 10 }, (_, i) => [piece(40, 'hard', `Hard ${i + 1}/10`), easy(26)]).flat()],
  ['Little hill', 'One, two, three, two and one minutes, with half a minute off between.', [1, 2, 3, 2, 1].flatMap((m, i) => [piece(60 * m, 'firm', `${m} min`), ...(i < 4 ? [easy(30)] : [])])],
  ['Build it up', 'Easy, then steady, then firm: finish quicker than you began.', [piece(220, 'easy', 'Easy'), piece(220, 'steady', 'Steady'), piece(220, 'firm', 'Firm')]],
];

// A number from the date, 0 up to 1, different for each `salt`. For whatever else the app draws for the day.
export function dayDraw(day, salt = 0) {
  let a = (dayNumber(day) * 2654435761 + salt * 40503) >>> 0;
  a = Math.imul(a ^ (a >>> 15), a | 1); a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
  return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
}

export function dailySession(day = dayOf(Date.now()), young = false) {
  // Each seven days go through all seven shapes, in an order of their own.
  const n = dayNumber(day), block = Math.floor(n / 7), order = SHAPES.map((s, i) => [dayDraw(dayOf0(block * 7), i + 1), s]).sort((a, b) => a[0] - b[0]);
  const [name, blurb, middle] = order[((n % 7) + 7) % 7][1];
  const mild = (b) => (young && (b.effort === 'firm' || b.effort === 'hard') ? { ...b, effort: 'steady', label: b.label.replace('Hard', 'Steady').replace('Firm', 'Steady') } : { ...b });
  return {
    id: `daily-${day}`, group: 'Today', name: `Today’s row: ${name.toLowerCase()}`, short: name, young: true, warmable: false,
    blurb: young ? `${blurb.replace(' hard', '')} No need to go fast.` : blurb,
    blocks: [{ kind: 'warm', time: 120, effort: 'easy', label: 'Warm-up' }, ...middle.map(mild), { kind: 'cool', time: 120, effort: 'easy', label: 'Cool-down' }],
  };
}
const dayOf0 = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
