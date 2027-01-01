// What was done, kept: every session of every rider, in this browser's own database (IndexedDB) and nowhere else.
//
// A session is kept in two parts, so that a list of years of them opens at once: the entry (who, when, what, how far, the blocks) and its
// trace (second by second, and stroke by stroke). A third part, `now`, holds the session being done, written every few seconds, so that one
// cut short by a flat battery or a closed page can be picked up again.
//
// An entry: { id, rider, when (ms since 1970), day ('2027-01-31', the rider's own date), kind, name, session, time (s), metres, watts, spm, strokes, hr, hrMax, drag,
//   real (a machine made the power), source, steady, intensity, blocks: summary(), complete, feel, ...whatever the app adds under `app` }
// A trace: { w: [watts], m: [metres so far], r: [strokes a minute], h: [heart rate or 0], one of each a second; strokes: [[t, watts, drive length, drive time, recovery time]], end: [s, m] }

const DB = 'scilly-log', PARTS = ['entries', 'traces', 'now'];
export const SHORTEST = 60; // s: anything shorter is not kept. Chosen.

// The database, as four promises. indexedDB: null keeps all in memory (tests, and browsers that refuse storage).
export class Log {
  constructor(idb = globalThis.indexedDB ?? null) { this.idb = idb; this.memory = Object.fromEntries(PARTS.map((p) => [p, new Map()])); this.kept = !!idb; }

  #open() {
    this.opening ??= new Promise((done, fail) => {
      const q = this.idb.open(DB, 1);
      q.onupgradeneeded = () => { for (const p of PARTS) q.result.createObjectStore(p, { keyPath: 'id' }); };
      q.onsuccess = () => { q.result.onversionchange = () => { q.result.close(); this.opening = null; }; done(q.result); };
      q.onerror = () => fail(q.error); q.onblocked = () => fail(new Error('the log is open elsewhere'));
    });
    return this.opening;
  }

  // f(store) makes the request. In private windows storage can be refused: then the memory stands in, and `kept` says so.
  async #ask(part, mode, f, inMemory) {
    if (this.kept) {
      try {
        const db = await this.#open();
        return await new Promise((done, fail) => {
          const t = db.transaction(part, mode), q = f(t.objectStore(part));
          t.oncomplete = () => done(q.result); t.onabort = t.onerror = () => fail(t.error ?? q.error);
        });
      } catch (e) { console.warn('The log cannot be kept in this browser:', e?.message); this.kept = false; }
    }
    return inMemory(this.memory[part]);
  }
  #put(part, o) { return this.#ask(part, 'readwrite', (s) => s.put(o), (m) => void m.set(o.id, structuredClone(o))); }
  #get(part, id) { return this.#ask(part, 'readonly', (s) => s.get(id), (m) => structuredClone(m.get(id))); }
  #drop(part, id) { return this.#ask(part, 'readwrite', (s) => s.delete(id), (m) => void m.delete(id)); }

  // One rider's entries, oldest first.
  async entries(rider) {
    const all = await this.#ask('entries', 'readonly', (s) => s.getAll(), (m) => [...m.values()].map((x) => structuredClone(x)));
    return all.filter((e) => !rider || e.rider === rider).sort((a, b) => a.when - b.when);
  }
  trace(id) { return this.#get('traces', id); }
  // The trace first: an entry never points at one that is not there.
  async add(entry, trace) {
    await this.#put('traces', { ...trace, id: entry.id });
    await this.#put('entries', entry);
    globalThis.navigator?.storage?.persist?.().catch?.(() => {}); // ask the browser not to clear it when space is short
    return entry;
  }
  change(entry) { return this.#put('entries', entry); }
  async remove(id) { await this.#drop('entries', id); await this.#drop('traces', id); }

  // The session being done. state: anything that can be written down.
  setNow(state) { return this.#put('now', { ...state, id: 'now' }); }
  now() { return this.#get('now', 'now'); }
  clearNow() { return this.#drop('now', 'now'); }
}

const pad = (n) => String(n).padStart(2, '0');
export const dayOf = (when) => { const d = new Date(when); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

const round = (v, k = 1) => Math.round(v * k) / k;

// Writes a session's trace down as it is done. Feed it every frame with the workout (engine.js) and what the machine says.
export class Recorder {
  constructor(from = null) {
    this.trace = from ?? { w: [], m: [], r: [], h: [], strokes: [] };
    this.drag = { sum: 0, n: 0 };
  }

  // workout: after its own update. sample: the trainer's latest, or {}. rate: strokes a minute, as the page counts them.
  update(workout, sample = {}, rate = 0) {
    const { trace: t } = this;
    if (sample.dragFactor > 0) { this.drag.sum += sample.dragFactor; this.drag.n++; }
    while (t.w.length < workout.trace.length) { // a slow frame may be more than a second
      t.w.push(Math.round(workout.trace[t.w.length])); t.m.push(round(workout.metres, 10));
      t.r.push(Math.round(rate)); t.h.push(Math.round(sample.heartRate ?? 0));
    }
  }

  // A stroke begins. The machine tells of a stroke once it is done, so its watts and lengths here are the stroke before's, as everywhere in the trainers.
  stroke(time, watts, { driveLength, driveTime, recoveryTime } = {}) {
    this.trace.strokes.push([round(time, 100), Math.round(watts), ...(driveLength || driveTime ? [round(driveLength ?? 0, 100), round(driveTime ?? 0, 100), round(recoveryTime ?? 0, 100)] : [])]);
  }

  // The entry for what was done, or null if it was too short to keep.
  entry(workout, { rider, source = 'none', machine = null, when = Date.now() - workout.time * 1000, complete = true, ...more }) {
    if (workout.time < SHORTEST) return null;
    const { trace: t } = this; t.end = [round(workout.time, 100), round(workout.metres, 10)];
    const beats = t.h.filter((h) => h > 0), blocks = workout.summary(), sum = (k) => workout.blocks.reduce((a, b) => a + b[k], 0);
    const rowed = sum('elapsed'), work = blocks.filter((b) => b.kind === 'work' || b.kind === 'free'), wt = work.reduce((a, b) => a + b.time, 0);
    return {
      id: `${Math.round(when).toString(36)}-${Math.random().toString(36).slice(2, 7)}`, rider: rider.id, when: Math.round(when), day: dayOf(when),
      time: round(workout.time, 10), metres: Math.round(workout.metres), watts: rowed ? Math.round(sum('joules') / rowed) : 0,
      workWatts: wt ? Math.round(work.reduce((a, b) => a + b.watts * b.time, 0) / wt) : 0, workTime: round(wt, 10),
      strokes: sum('strokes'), spm: rowed ? Math.round((60 * sum('strokes')) / rowed) : 0,
      hr: beats.length ? Math.round(beats.reduce((a, b) => a + b, 0) / beats.length) : 0, hrMax: beats.length ? Math.max(...beats) : 0,
      drag: this.drag.n ? Math.round(this.drag.sum / this.drag.n) : 0,
      real: source === 'measured' || source === 'machine' || source === 'estimated', source, machine, steady: workout.steadyWatts, intensity: workout.intensity,
      blocks: blocks.map((b) => ({ ...b, time: round(b.time, 10), metres: Math.round(b.metres), watts: Math.round(b.watts), spm: round(b.spm, 10), pace: b.pace && round(b.pace, 10), band: b.band === null ? null : round(b.band, 100) })),
      complete, ...more,
    };
  }
}
