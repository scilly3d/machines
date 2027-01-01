// What a machine is sending, as it comes: the numbers by name, a light that flashes on each stroke, and the messages as they are. For seeing whether a machine works with an app,
// and for writing an adapter for a new one. The Connect panel has it behind "Check what it sends"; any page can put it in an element of its own.
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, to = (n, unit) => (v) => `${v.toFixed(n)} ${unit}`;

// The fields of trainer.js's samples, in the order that a rower would ask after them.
const FIELDS = [
  ['power', 'Power', to(0, 'W')], ['strokeRate', 'Strokes a minute', to(0, '')], ['pace', 'Pace', (v) => `${clock(v)} /500 m`], ['speed', 'Speed', to(2, 'm/s')], ['distance', 'Distance', to(0, 'm')], ['elapsed', 'Time', clock],
  ['strokeCount', 'Strokes counted', to(0, '')], ['heartRate', 'Heart rate', to(0, 'a minute')], ['dragFactor', 'Drag factor', to(0, '')], ['resistance', 'Resistance level', to(1, '')], ['driveLength', 'Drive length', to(2, 'm')],
  ['driveTime', 'Drive', to(2, 's')], ['recoveryTime', 'Recovery', to(2, 's')], ['peakForce', 'Hardest pull', to(0, 'N')], ['avgPower', 'Average power', to(0, 'W')], ['cadence', 'Cadence', to(0, 'a minute')], ['calories', 'Calories', to(0, 'kcal')],
];
const POWER = { measured: 'measured by the monitor', machine: 'as the machine reports it', simulated: 'pretend' };

// The rows to show for a sample: [[name, value]].
export function readings(sample, powerSource) {
  return FIELDS.filter(([k]) => typeof sample[k] === 'number' && Number.isFinite(sample[k]))
    .map(([k, name, text]) => [name, `${text(sample[k]).trim()}${k === 'power' && POWER[powerSource] ? `, ${POWER[powerSource]}` : ''}`]);
}

const CSS = `
.tc-state { font-weight: 600; } .tc-light { display: inline-block; width: 18px; height: 18px; border-radius: 50%; background: currentColor; opacity: .18; vertical-align: -3px; margin-right: 8px; transition: opacity .4s; } .tc-light.on { opacity: 1; background: #e8501f; transition: none; }
.tc table { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; margin: 8px 0; } .tc td { padding: 4px 8px 4px 0; border-bottom: 1px solid rgba(128, 128, 128, .3); } .tc td:first-child { opacity: .75; width: 46%; }
.tc summary { cursor: pointer; min-height: 40px; display: flex; align-items: center; } .tc pre { font: 12px/1.35 ui-monospace, monospace; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 180px; overflow: auto; margin: 0; user-select: text; -webkit-user-select: text; }
`;

// Shows it in el until the function it returns is called.
export function trainerCheck(el, trainer) {
  if (!document.getElementById('tc-style')) document.head.append(Object.assign(document.createElement('style'), { id: 'tc-style', textContent: CSS }));
  const what = trainer.name === trainer.constructor.label ? trainer.name : `${trainer.name} (${trainer.constructor.label})`, raw = [], STATE = { connected: 'connected', reconnecting: 'lost, trying again', disconnected: 'not connected', connecting: 'connecting' };
  el.innerHTML = '<div class="tc"><p class="tc-state"></p><p><i class="tc-light"></i><span class="tc-strokes">No stroke seen yet. Take a few.</span></p><table></table><details><summary>Messages as they come</summary><pre></pre></details></div>';
  const $ = (q) => el.querySelector(q), state = (s) => { $('.tc-state').textContent = `${what}: ${STATE[s] ?? s}`; }, draw = (s) => { $('table').innerHTML = readings(s, trainer.powerSource).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join(''); };
  let n = 0, drawn = -Infinity;
  state(trainer.state); draw(trainer.latest);
  const off = [
    trainer.on('state', state),
    trainer.on('sample', (s) => { const t = performance.now(); if (t - drawn > 200) { drawn = t; draw(s); } }), // some send ten a second
    trainer.on('stroke', (s) => {
      $('.tc-strokes').textContent = `${++n} stroke${n === 1 ? '' : 's'} seen${s.power > 0 ? `, the last at ${Math.round(s.power)} W` : ''}`;
      const l = $('.tc-light'); l.classList.add('on'); setTimeout(() => l.classList.remove('on'), 120);
    }),
    trainer.on('raw', (r) => {
      raw.unshift(`${r.characteristic.slice(0, 8)}  ${[...r.bytes].map((x) => x.toString(16).padStart(2, '0')).join(' ')}`); raw.length = Math.min(raw.length, 100);
      if ($('details').open) $('pre').textContent = raw.join('\n');
    }),
  ];
  $('details').addEventListener('toggle', () => { $('pre').textContent = raw.join('\n') || 'None yet.'; });
  return () => { for (const f of off) f(); el.innerHTML = ''; };
}
