// A session as a FIT file, the format that Strava, Garmin Connect, TrainingPeaks and the like take by hand. Written from Garmin's FIT protocol and profile
// (https://developer.garmin.com/fit/protocol/): a header, messages each described before its first use, and a checksum.
const EPOCH = Date.UTC(1989, 11, 31) / 1000; // FIT counts its seconds from here
const U8 = 0x02, ENUM = 0x00, U16 = 0x84, U32 = 0x86, U32Z = 0x8c;
const SIZE = { [U8]: 1, [ENUM]: 1, [U16]: 2, [U32]: 4, [U32Z]: 4 }, NONE = { [U8]: 0xff, [ENUM]: 0xff, [U16]: 0xffff, [U32]: 0xffffffff, [U32Z]: 0 };

const CRC = [0, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401, 0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400];
export function crc16(bytes, crc = 0) {
  for (const b of bytes) for (const n of [b & 15, b >> 4]) crc = ((crc >> 4) & 0xfff) ^ CRC[crc & 15] ^ CRC[n];
  return crc;
}

class Writer {
  constructor() { this.out = []; this.known = new Map(); }
  int(v, size) { for (let i = 0; i < size; i++) this.out.push(Math.floor(v / 2 ** (8 * i)) & 255); }
  // fields: [[number, type, value or null]]. The same message with the same fields is described once.
  message(global, fields) {
    const key = `${global}:${fields.map(([n, t]) => `${n}.${t}`)}`;
    let local = this.known.get(key);
    if (local === undefined) {
      local = this.known.size; if (local > 15) throw new Error('too many kinds of message');
      this.known.set(key, local);
      this.out.push(0x40 | local, 0, 0); this.int(global, 2); this.out.push(fields.length);
      for (const [n, t] of fields) this.out.push(n, SIZE[t], t);
    }
    this.out.push(local);
    for (const [, t, v] of fields) this.int(v === null || v === undefined || !Number.isFinite(v) ? NONE[t] : Math.max(0, Math.round(v)), SIZE[t]);
  }
}

// entry and trace: from the log (log.js). Indoor rowing; each piece and each rest is a lap. No positions: it was rowed on a machine.
export function fitFile(entry, trace) {
  const w = new Writer(), t0 = Math.round(entry.when / 1000) - EPOCH, n = trace.w.length, end = t0 + Math.round(entry.time);
  const mean = (a, from = 0, to = n) => { const l = a.slice(from, to).filter((v) => v > 0); return l.length ? l.reduce((x, y) => x + y, 0) / l.length : null; };
  const most = (a, from = 0, to = n) => { const v = a.slice(from, to).reduce((x, y) => Math.max(x, y), 0); return v || null; };
  w.message(0, [[0, ENUM, 4], [1, U16, 255], [2, U16, 1], [3, U32Z, (entry.when % 0xfffffffe) + 1], [4, U32, t0]]); // an activity, from a maker in development
  w.message(21, [[253, U32, t0], [0, ENUM, 0], [1, ENUM, 0]]); // the clock starts
  for (let i = 0; i < n; i++) w.message(20, [[253, U32, t0 + i + 1], [5, U32, trace.m[i] * 100], [6, U16, Math.max(0, trace.m[i] - (trace.m[i - 1] ?? 0)) * 1000], [7, U16, trace.w[i]], [4, U8, trace.r[i]], [3, U8, trace.h[i] || null]]);
  w.message(21, [[253, U32, end], [0, ENUM, 0], [1, ENUM, 4]]); // and stops
  let at = 0;
  entry.blocks.forEach((b, i) => {
    const a = Math.round(at), z = Math.min(n, Math.round(at + b.time)); at += b.time;
    w.message(19, [[254, U16, i], [253, U32, t0 + z], [2, U32, t0 + a], [7, U32, b.time * 1000], [8, U32, b.time * 1000], [9, U32, b.metres * 100], [19, U16, b.watts], [20, U16, most(trace.w, a, z)], [17, U8, b.spm], [15, U8, mean(trace.h, a, z)], [16, U8, most(trace.h, a, z)], [25, ENUM, 15], [39, ENUM, 14], [0, ENUM, 9], [1, ENUM, 1], [23, ENUM, b.kind === 'rest' ? 1 : b.kind === 'warm' ? 2 : b.kind === 'cool' ? 3 : 0]]);
  });
  const totals = [[7, U32, entry.time * 1000], [8, U32, entry.time * 1000], [9, U32, entry.metres * 100], [10, U32, entry.strokes]];
  w.message(18, [[254, U16, 0], [253, U32, end], [2, U32, t0], ...totals, [20, U16, entry.watts], [21, U16, most(trace.w)], [18, U8, entry.spm], [16, U8, entry.hr || null], [17, U8, entry.hrMax || null], [5, ENUM, 15], [6, ENUM, 14], [25, U16, 0], [26, U16, entry.blocks.length], [0, ENUM, 8], [1, ENUM, 1]]);
  const away = -new Date(entry.when).getTimezoneOffset() * 60;
  w.message(34, [[253, U32, end], [0, U32, entry.time * 1000], [1, U16, 1], [2, ENUM, 0], [3, ENUM, 26], [4, ENUM, 1], [5, U32, end + away]]);
  const head = [14, 0x20, ...[2195 & 255, 2195 >> 8], ...[0, 1, 2, 3].map((i) => (w.out.length >> (8 * i)) & 255), 0x2e, 0x46, 0x49, 0x54], hc = crc16(head), all = [...head, hc & 255, hc >> 8];
  const crc = crc16(w.out, crc16(all));
  const out = new Uint8Array(all.length + w.out.length + 2); out.set(all); out.set(w.out, all.length); out.set([crc & 255, crc >> 8], all.length + w.out.length);
  return out;
}

export const fitName = (entry) => `${entry.day}-${entry.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.fit`;
// Hands the file to the browser's downloads.
export function saveFit(entry, trace) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([fitFile(entry, trace)], { type: 'application/octet-stream' })), download: fitName(entry) });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
