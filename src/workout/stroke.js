// How each stroke was made: the drive, the recovery and the shape of the pull, and what to say about them.
//
// What is looked at, and where it comes from:
//   - the recovery should take about twice as long as the drive (British Rowing, https://www.britishrowing.org/indoor-rowing/go-row-indoor/how-to-indoor-row/british-rowing-technique/,
//     and Concept2, https://concept2.co.uk/node/110). That holds at training rates; the quicker the rate, the shorter the recovery has to be, so it is not asked for above 24;
//   - the pull should rise and fall in one smooth hump. Two peaks mean the legs, back and arms do not follow on from each other, and a steep spike at the
//     start means all of it went in at the catch (Concept2, https://concept2.co.uk/node/111);
//   - there is no right drive length, it goes by the body, but it should stay the same as you tire (Concept2, https://www.concept2.com/blog/drive-length).
// How far each may be off before it is mentioned is chosen.
const RATIO_UNDER = 1.5, RATE_UP_TO = 24, FEW = 8, SHORTER = 0.06;

// The shape of one pull. points: a trainer's 'curve'. peak: how far along the drive the hardest pull comes, 0 to 1; humps: how many clear peaks; full: the average over the peak.
export function shape(points) {
  const n = points.length, top = Math.max(...points);
  if (n < 5 || !(top > 0)) return null;
  const p = points.map((_, i) => (points[Math.max(0, i - 1)] + points[i] + points[Math.min(n - 1, i + 1)]) / 3); // a little smoother than the strain gauge has it
  // A hump is clear if the pull falls by a tenth of its most before rising as much again.
  let humps = 0, low = 0, high = 0, rising = true;
  for (const v of p) {
    if (rising) { high = Math.max(high, v); if (v < high - top * 0.1) { humps++; rising = false; low = v; } }
    else { low = Math.min(low, v); if (v > low + top * 0.1) { rising = true; high = v; } }
  }
  if (rising && high > top * 0.1) humps++;
  return { peak: p.indexOf(Math.max(...p)) / (n - 1), humps, full: points.reduce((a, b) => a + b, 0) / n / top };
}

// Keeps the last strokes and says, now and then, the one thing most worth mending. Nothing is said of a stroke the machine tells too little about.
export class StrokeCoach {
  constructor() { this.last = []; this.curve = null; this.before = null; this.first = null; this.advice = ''; }

  curveOf(points) { this.before = this.curve; this.curve = points; this.shape = shape(points); }

  // A stroke: { driveLength, driveTime, recoveryTime } from the trainer, and the rate.
  stroke({ driveLength, driveTime, recoveryTime } = {}, rate = 0) {
    if (!(driveTime > 0) || !(recoveryTime > 0)) return;
    this.last.push({ length: driveLength || 0, ratio: recoveryTime / driveTime, rate, ...(this.shape ?? {}) });
    if (this.last.length > FEW) this.last.shift();
    if (this.last.length === FEW && !this.first) this.first = this.mean('length'); // what the drive was like when fresh
    this.advice = this.#think();
  }
  mean(k) { const l = this.last.filter((s) => s[k] !== undefined); return l.length ? l.reduce((a, s) => a + s[k], 0) / l.length : 0; }

  #think() {
    if (this.last.length < FEW) return '';
    if (this.mean('rate') <= RATE_UP_TO && this.mean('ratio') < RATIO_UNDER) return 'Slow the slide: take twice as long coming forward as you do driving.';
    if (this.last.filter((s) => s.humps > 1).length > FEW / 2) return 'Two pulls in one: let the back follow the legs, then the arms.';
    if (this.last.filter((s) => s.peak < 0.2).length > FEW / 2) return 'All of it at the catch: press on through the whole drive.';
    if (this.first && this.mean('length') < this.first * (1 - SHORTER)) return 'Your strokes are getting shorter: reach forward from the hips.';
    return 'Good strokes. Keep them like that.';
  }
}

// A session's strokes together, from its trace, for the history: { length (m), ratio, steady: how alike the lengths were, 0 to 1 } or null.
export function strokesOf(trace) {
  const l = trace.strokes.filter((s) => s[3] > 0 && s[4] > 0 && s[4] < 10);
  if (l.length < FEW) return null;
  const mean = (f) => l.reduce((a, s) => a + f(s), 0) / l.length, length = mean((s) => s[2]);
  return { length, ratio: mean((s) => s[4] / s[3]), spread: length ? Math.sqrt(mean((s) => (s[2] - length) ** 2)) / length : 0 };
}

// The panel: this pull over the one before, and the numbers.
export function strokePanel(el) {
  el.innerHTML = '<svg viewBox="0 0 200 84" aria-hidden="true"><path class="was"/><path class="now"/></svg><p class="none"></p><div class="nums"><span><b class="num len">–</b> m drive</span><span><b class="num rat">–</b> recovery to drive</span></div><p class="say"></p>';
  const $ = (q) => el.querySelector(q);
  const line = (p, top) => (p ? `M0 82${p.map((v, i) => `L${((200 * (i + 0.5)) / p.length).toFixed(1)} ${(82 - (76 * v) / top).toFixed(1)}`).join('')}L200 82` : '');
  return {
    update(coach, can = true) {
      const top = Math.max(1, ...(coach.curve ?? []), ...(coach.before ?? [])), s = coach.last.at(-1);
      $('.now').setAttribute('d', line(coach.curve, top)); $('.was').setAttribute('d', line(coach.before, top));
      $('svg').style.display = coach.curve ? '' : 'none';
      $('.none').textContent = coach.curve ? '' : can ? 'The shape of your pull shows here after a stroke, if your monitor sends it.' : 'Connect a rower to see your strokes.';
      $('.len').textContent = s?.length ? s.length.toFixed(2) : '–'; $('.rat').textContent = s ? `${s.ratio.toFixed(1)}:1` : '–';
      $('.say').textContent = coach.advice;
    },
  };
}
