// A machine that isn't there: rows (or pedals) by itself at a set rate and power. For working on a game without
// a machine, and for tests. Change rate and power at any time.
import { Trainer } from '../trainer.js';

export class SimulatedTrainer extends Trainer {
  static id = 'simulated';
  static label = 'Simulated rower';
  static kind = 'rower';
  static powerSource = 'simulated';

  constructor({ rate = 24, power = 180, driveTime = 0.75, kind = 'rower', ...opts } = {}) {
    super(opts);
    Object.assign(this, { rate, power, driveTime });
    this.latest.kind = kind;
    this.count = 0;
    this.distance = 0;
  }

  async connect() {
    this.setState('connected');
    this.start = this.lastTick = this.clock();
    this.nextStroke = this.start;
    this.timer = setInterval(() => this.tick(), 50);
    return this;
  }

  async disconnect() {
    clearInterval(this.timer);
    this.setState('disconnected');
  }

  // Advances to time t (s); called by the timer, or by a test with its own clock.
  tick(t = this.clock()) {
    if (this.start === undefined) this.start = this.lastTick = this.nextStroke = t;
    // A rower's speed from power: P = 2.80 v^3 (Concept2's pace formula, watts = 2.80 / pace^3, pace in s/m).
    const speed = this.rate > 0 ? Math.cbrt(this.power / 2.8) : 0;
    this.distance += speed * (t - this.lastTick);
    this.lastTick = t;
    if (this.rate > 0 && t >= this.nextStroke) {
      this.count++;
      this.lastStrokeAt = t;
      this.nextStroke = Math.max(this.nextStroke + 60 / this.rate, t);
      this.publish({ power: this.power, strokeRate: this.rate, cadence: this.rate, strokeCount: this.count, strokePhase: 'drive', driveTime: this.driveTime });
      this.strokeStarted({ driveTime: this.driveTime });
    }
    const phase = this.rate > 0 && this.lastStrokeAt !== undefined ? (t - this.lastStrokeAt < this.driveTime ? 'drive' : 'recovery') : 'idle';
    if (phase === 'recovery' && this.curved !== this.count) { // the drive is done: what a PM5 says of it
      this.curved = this.count;
      const k = 1 + 0.06 * Math.sin(this.count * 1.7);
      this.publish({ driveLength: 1.35 * k, driveTime: this.driveTime, recoveryTime: 60 / this.rate - this.driveTime, peakForce: this.power * 3.2 * k });
      this.emit('curve', Array.from({ length: 30 }, (_, i) => Math.round(100 * k * Math.sin(Math.PI * ((i + 0.5) / 30) ** 0.85))));
    }
    this.publish({ speed, distance: this.distance, elapsed: t - this.start, pace: speed > 0 ? 500 / speed : undefined, strokePhase: phase, strokeRate: this.rate, cadence: this.rate });
  }
}
