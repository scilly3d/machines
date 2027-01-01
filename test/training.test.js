// What is kept of each row and all that is worked out from it: the log, weeks and bests, zones, strokes, suggestions, plans, stickers, today's row, and the file for Strava.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Workout } from '../src/workout/engine.js';
import { SESSIONS, planOf } from '../src/workout/sessions.js';
import { Log, Recorder, dayOf } from '../src/workout/log.js';
import { beaten, bests, dayNumber, fastest, furthest, marksOf, streak, weekOf, weeks } from '../src/workout/bests.js';
import { beatZone, bandsOf, heldBeats, mostBeats, steadyFrom2k, tested, timeInZones } from '../src/workout/zones.js';
import { StrokeCoach, shape, strokesOf } from '../src/workout/stroke.js';
import { PLANS, planAfter, planNow, sessionOf, startPlan } from '../src/workout/plans.js';
import { intensityAfter, suggest } from '../src/workout/suggest.js';
import { newStickers, progress } from '../src/workout/stickers.js';
import { dailySession } from '../src/workout/daily.js';
import { crc16, fitFile, fitName } from '../src/workout/fit.js';
import { barChart, steps } from '../src/workout/charts.js';
import { cleanRider } from '../src/workout/riders.js';
import { Coach } from '../src/workout/coach.js';

const byId = (id) => SESSIONS.find((s) => s.id === id), close = (a, b, e) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
// Row a session at watts(t), 30 frames a second, a stroke every 2.5 s.
function row(id, watts, { rider = cleanRider({ id: 'a' }), heart = () => 0, when = Date.UTC(2027, 0, 6, 12), complete = true } = {}) {
  const s = sessionOf(id), w = new Workout(planOf(s, { warmup: false }), { steadyWatts: rider.steadyWatts }), r = new Recorder();
  for (let t = 0, n = 0; !w.done; t += 1 / 30) {
    if (t >= n) { r.stroke(w.time, watts(t), { driveLength: 1.35, driveTime: 0.8, recoveryTime: 1.7 }); w.stroke(); n += 2.5; }
    w.update(1 / 30, watts(t)); r.update(w, { heartRate: heart(t), dragFactor: 120 }, 24);
  }
  const entry = r.entry(w, { rider, source: 'measured', when, complete, name: s.name, session: id, kind: 'session' });
  entry.marks = marksOf(r.trace);
  return { entry, trace: r.trace };
}
const DAY = 864e5, NOON = new Date(2027, 0, 6, 12).getTime(); // a Wednesday
const made = (daysAgo, o = {}) => ({ id: `e${daysAgo}${Math.random()}`, rider: 'a', when: NOON - daysAgo * DAY, day: dayOf(NOON - daysAgo * DAY), time: 1200, metres: 4500, watts: 130, workWatts: 130, workTime: 1200, steady: 150, real: true, complete: true, blocks: [], marks: {}, ...o });

test('a row is written down second by second, and its entry adds up', () => {
  const { entry, trace } = row('int-4x4', () => 200, { heart: (t) => 120 + t / 60 });
  close(trace.w.length, 1320, 2); assert.ok(trace.w.every((w) => w === 200), 'no gaps'); assert.equal(trace.m.length, trace.w.length); assert.equal(trace.h[0], 120);
  close(entry.time, 1320, 0.1); assert.equal(entry.watts, 200); assert.equal(entry.spm, 24); assert.equal(entry.drag, 120); assert.equal(entry.blocks.length, 7); assert.ok(entry.real);
  close(entry.workTime, 960, 0.1); assert.equal(trace.strokes[3].length, 5);
});

test('less than a minute is not kept, and a row with no machine is kept but does not count', () => {
  const w = new Workout([{ kind: 'free', label: 'Row' }]), r = new Recorder(); w.update(30, 100); r.update(w);
  assert.equal(r.entry(w, { rider: { id: 'a' } }), null);
  w.update(40, 100); r.update(w); const e = r.entry(w, { rider: { id: 'a' } });
  assert.equal(e.real, false); assert.equal(bests([e]).length, 0);
});

test('the log gives back what it was given, each rider their own, and forgets on request', async () => {
  const log = new Log(null), a = row('steady-10', () => 140);
  await log.add(a.entry, a.trace); await log.add({ ...a.entry, id: 'z', rider: 'b' }, a.trace);
  assert.deepEqual(await log.entries('a'), [a.entry]); assert.equal((await log.trace(a.entry.id)).w.length, a.trace.w.length);
  await log.setNow({ at: 5 }); assert.equal((await log.now()).at, 5); await log.clearNow(); assert.equal(await log.now(), undefined);
  await log.remove(a.entry.id); assert.deepEqual(await log.entries('a'), []); assert.equal((await log.entries('b')).length, 1);
});

test('a session saved half way goes on as if nothing had happened', () => {
  const a = new Workout(planOf(byId('int-4x4')), { steadyWatts: 180 }); for (let i = 0; i < 700; i++) a.update(1, 190);
  const b = Workout.from(JSON.parse(JSON.stringify(a.save()))); for (const w of [a, b]) for (let i = 0; i < 300; i++) w.update(1, 210);
  assert.equal(b.index, a.index); assert.equal(b.metres, a.metres); assert.deepEqual(b.target(), a.target()); assert.equal(b.done, false);
});

test('the fastest stretch is found wherever it is', () => {
  const m = []; let at = 0; for (let i = 0; i < 900; i++) m.push(at += i >= 300 && i < 400 ? 5 : 4);
  close(fastest({ m }, 500), 100, 0.01); close(fastest({ m }, 2000), 475, 0.01); assert.equal(fastest({ m }, 5000), null); assert.equal(furthest({ m }, 100), 500);
});

test('bests: fastest over a length, furthest in half an hour; under 14 only how far and how long', () => {
  const slow = row('dist-2k', () => 150).entry, quick = { ...row('dist-2k', () => 220).entry, when: Date.UTC(2027, 0, 8), id: 'q' }, l = [slow, quick];
  assert.equal(bests(l).find((b) => b.id === '2000').entry.id, 'q'); close(bests(l).find((b) => b.id === '2000').value, 2000 / Math.cbrt(220 / 2.8), 1);
  assert.ok(beaten(l, quick).some((b) => b.id === '500')); assert.equal(beaten([slow], slow).length, 0, 'the first is not a beating');
  assert.deepEqual(bests(l, { young: true }).map((b) => b.id), ['far', 'long']);
  const r = (id, time) => made(1, { id, course: { id: 'nut-rock', name: 'Nut Rock', time } });
  assert.equal(bests([r('x', 600), r('y', 580)]).find((b) => b.id === 'course-nut-rock').entry.id, 'y');
});

test('weeks run Monday to Sunday, and a goal not met yet this week does not break the run', () => {
  assert.equal(weekOf(dayNumber('2027-01-04')), weekOf(dayNumber('2027-01-10'))); assert.notEqual(weekOf(dayNumber('2027-01-03')), weekOf(dayNumber('2027-01-04')));
  const l = [made(0), made(3), made(5), made(10), made(12)], w = weeks(l, 3, NOON);
  assert.deepEqual(w.map((x) => x.rows), [2, 2, 1]); assert.equal(w[2].days[2], true);
  assert.equal(streak(l, 2, NOON), 2); assert.equal(streak([...l, made(1)], 2, NOON), 3);
});

test('a whole 2 km test sets the steady watts, up or down; anything else does not', () => {
  const rider = cleanRider({ id: 'a', steadyWatts: 180 }), { entry } = row('dist-2k', () => 200, { rider });
  assert.deepEqual(tested(rider, entry), { from: 180, to: 140, watts: 200 });
  assert.equal(tested(rider, { ...entry, complete: false }), null); assert.equal(tested(rider, { ...entry, real: false }), null); assert.equal(tested(rider, row('dist-5k', () => 200).entry), null);
  const b = bandsOf({ steadyWatts: steadyFrom2k(200) }); assert.deepEqual(b.map((x) => x.id), ['easy', 'steady', 'firm', 'hard', 'max']); assert.ok(200 > b[3].lo && 200 < b[3].hi);
});

test('heart zones: from the number typed, or the age, or the most held here', () => {
  assert.equal(mostBeats({ maxHr: 190, age: 40, seenHr: 200 }), 190); assert.equal(mostBeats({ age: 40 }), 180); assert.equal(mostBeats({ age: 40, seenHr: 186 }), 186);
  assert.equal(beatZone(150, { maxHr: 200 }).n, 3); assert.equal(beatZone(0, {}), null); assert.deepEqual(timeInZones({ h: [0, 100, 190, 190] }, { maxHr: 200 }), [1, 0, 0, 0, 2]);
  assert.equal(heldBeats({ h: [...Array(20).fill(160), 250, 250, ...Array(12).fill(170)] }), 170);
});

test('the shape of a pull: one hump or two, early or late', () => {
  const hump = Array.from({ length: 20 }, (_, i) => Math.round(200 * Math.sin((Math.PI * (i + 0.5)) / 20)));
  assert.equal(shape(hump).humps, 1); close(shape(hump).peak, 0.5, 0.06); assert.equal(shape([0, 90, 180, 200, 120, 60, 60, 120, 190, 180, 90, 0]).humps, 2); assert.ok(shape([0, 200, 180, 120, 90, 70, 50, 30, 20, 10, 5, 0]).peak < 0.2);
});

test('the stroke coach says one thing at a time, and nothing until it has seen enough', () => {
  const c = new StrokeCoach(), s = (o, n, rate = 22) => { for (let i = 0; i < n; i++) c.stroke({ driveLength: 1.4, driveTime: 0.8, recoveryTime: 1.8, ...o }, rate); };
  s({}, 5); assert.equal(c.advice, ''); s({}, 5); assert.match(c.advice, /Good strokes/); s({ recoveryTime: 0.9 }, 8); assert.match(c.advice, /Slow the slide/);
  s({ recoveryTime: 0.9 }, 8, 32); assert.match(c.advice, /Good/, 'a quick rate has a short recovery'); s({ driveLength: 1.25 }, 8); assert.match(c.advice, /shorter/);
  const { trace } = row('steady-10', () => 140), t = strokesOf(trace); close(t.length, 1.35, 1e-6); close(t.ratio, 2.125, 1e-6); assert.equal(strokesOf({ strokes: [[1, 100]] }), null);
});

test('a rate is asked for and called, but never to somebody under 14', () => {
  for (const young of [false, true]) {
    const said = [], c = new Coach((t) => said.push(t), { young }), w = new Workout(planOf(byId('rate-20-20'), { warmup: false }), { steadyWatts: 150 });
    for (let i = 0; i < 600; i++) { w.update(0.1, 140); c.update(0.1, w, 140, 28); }
    assert.match(said[0], /20 strokes a minute/); assert.equal(said.some((t) => /Rate down|fewer strokes/.test(t)), !young);
  }
});

test('every row in every plan exists, and a plan moves on only when its next row is done', () => {
  for (const p of PLANS) for (const w of p.weeks) for (const id of w) assert.ok(sessionOf(id)?.blocks.length, `${p.id}: ${id}`);
  const rider = cleanRider({ id: 'a', plan: startPlan('start') }), first = PLANS[0].weeks[0][0];
  assert.equal(planNow(rider).session.id, first); assert.equal(planAfter(rider, made(0, { session: 'just-row' })), null); assert.equal(planAfter(rider, made(0, { session: first, complete: false })), null);
  assert.equal(planAfter(rider, made(0, { session: first })).done, 1); assert.equal(planNow({ ...rider, plan: { id: 'start', done: 18 } }).over, true); assert.equal(planNow({ ...rider, age: 12 }), null);
});

test('what to row today', () => {
  const r = cleanRider({ id: 'a' }), s = (l, who = r) => suggest(l, who, NOON);
  assert.equal(s([]).session.id, 'steady-20'); assert.equal(s([made(0)]).kind, 'rest'); assert.equal(s([made(1), made(2), made(3)]).kind, 'rest');
  assert.equal(s([made(1, { workWatts: 200 })]).kind, 'easy'); assert.equal(s([made(1, { feel: 'hard' })]).kind, 'easy'); assert.equal(s([made(1)]).kind, 'hard'); assert.equal(s([made(9)]).kind, 'easy');
  const a = s([made(1)]).session.id; assert.notEqual(s([made(3, { session: a }), made(1)]).session.id, a, 'the one done longest ago');
  assert.equal(s([made(2)], { ...r, plan: startPlan('further') }).kind, 'plan');
  const kid = { ...r, age: 11 }; assert.equal(s([made(1)], kid).kind, 'rest'); assert.equal(s([made(2), made(1)], kid).kind, 'rest'); assert.ok(s([made(4)], kid).session.young);
});

test('too easy or too hard moves the intensity a step, and no further than it goes', () => {
  const I = { min: 70, max: 130, step: 5 };
  assert.equal(intensityAfter({ intensity: 100 }, 'easy', I), 105); assert.equal(intensityAfter({ intensity: 100 }, 'hard', I), 95); assert.equal(intensityAfter({ intensity: 100 }, 'right', I), null); assert.equal(intensityAfter({ intensity: 130 }, 'easy', I), null);
});

test('stickers are for turning up and for resting: how hard it was makes no difference', () => {
  const l = [made(8), made(10), made(1)], p = progress(l, NOON); assert.equal(p.rows, 3); assert.equal(p.streak, 3); assert.equal(p.rested, 2, 'this week is not over');
  assert.deepEqual(progress(l.map((e) => ({ ...e, watts: 400, workWatts: 400 })), NOON), p); assert.ok(newStickers(l, l[2], NOON).some((s) => s.id === 'rows-3')); assert.ok(!newStickers(l, l[2], NOON).some((s) => s.id === 'rows-1'));
});

test('today’s row: fifteen minutes, the same all day, all seven shapes in seven days, and nothing hard under 14', () => {
  const day = (n) => new Date(Date.UTC(2027, 0, 1) + n * DAY).toISOString().slice(0, 10), names = new Set();
  for (let i = 0; i < 60; i++) {
    const a = dailySession(day(i)), y = dailySession(day(i), true); assert.equal(a.blocks.reduce((t, b) => t + b.time, 0), 900, a.name); assert.deepEqual(a, dailySession(day(i)));
    assert.ok(y.blocks.every((b) => b.effort === 'easy' || b.effort === 'steady')); assert.ok(!/hard|push/i.test(y.blocks.map((b) => b.effort).join()));
  }
  const first = Math.ceil(dayNumber(day(0)) / 7) * 7 - dayNumber(day(0)); for (let i = 0; i < 7; i++) names.add(dailySession(day(first + i)).name); assert.equal(names.size, 7);
  assert.equal(sessionOf('daily-2027-01-01').id, 'daily-2027-01-01');
});

test('the file for Strava has the right head, length and checksums', () => {
  const { entry, trace } = row('int-4x4', () => 200, { heart: () => 140 }), f = fitFile(entry, trace), v = new DataView(f.buffer);
  assert.equal(f[0], 14); assert.equal(String.fromCharCode(...f.slice(8, 12)), '.FIT'); assert.equal(v.getUint32(4, true), f.length - 16); assert.equal(crc16(f), 0, 'a whole file with its own checksum comes to nothing');
  assert.equal(fitName(entry), `${entry.day}-4-4-min.fit`);
});

test('a chart’s axis has round steps', () => {
  assert.deepEqual(steps(0, 9), [0, 5]); assert.deepEqual(steps(0, 250), [0, 100, 200]); assert.match(barChart([{ label: 'now', value: 0, tip: 'none' }]), /^<svg/);
});
