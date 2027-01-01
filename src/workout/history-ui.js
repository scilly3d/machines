// The page of what a rider has rowed: their weeks, every row, their bests, and either their training zones or, under 14, their stickers.
// Its looks are in history.css, which the app's page links to.
import { barChart, timeCharts } from './charts.js';
import { bests, counted, dayNumber, streak, weeks } from './bests.js';
import { saveFit } from './fit.js';
import { PLANS, planNow, startPlan } from './plans.js';
import { isYoung } from './sessions.js';
import { STICKERS, progress } from './stickers.js';
import { strokesOf } from './stroke.js';
import { bandsOf, mostBeats, paceOf, timeInZones, zoneName } from './zones.js';

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const clock = (s, tenths = false) => {
  const t = tenths ? Math.round(s * 10) / 10 : Math.round(s), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), r = t % 60, sec = tenths ? r.toFixed(1).padStart(4, '0') : String(r).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};
export const km = (m) => (m >= 10000 ? `${(m / 1000).toFixed(1)} km` : m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`);
const dayText = (e, year = false) => new Date(e.when).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(year || Date.now() - e.when > 200 * 864e5 ? { year: 'numeric' } : {}) });
export const bestText = (b) => (b.unit === 's' ? clock(b.value, b.id !== 'long') : km(b.value));
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

// This week against the goal: a dot a day and a line of words.
export function weekHtml(entries, rider, now = Date.now()) {
  const w = weeks(entries, 1, now)[0], run = streak(entries, rider.goal, now), today = (new Date(now).getDay() + 6) % 7;
  return `<div class="days" aria-hidden="true">${w.days.map((d, i) => `<span class="${d ? 'done' : ''}${i === today ? ' now' : ''}">${DAYS[i]}</span>`).join('')}</div>
    <p class="goal">${w.rows >= rider.goal ? `Goal met: ${plural(w.rows, 'row')} this week.` : `${w.rows} of ${plural(rider.goal, 'row')} this week.`}${run > 1 ? ` ${run} weeks running.` : ''}</p>`;
}

// el: the card. log: a Log. riders: from loadRiders(); save(riders) keeps them. more: tabs of the app's own, [{ id, name, html(rider, entries), click?(button, rider) }].
// profiles: who rows is picked elsewhere (profiles-ui.js), so only the one it is opened for is shown.
export function historyPage(el, { log, riders, save, more = [], profiles = false }) {
  let onClose = () => {}, rider = null, entries = [], tab = 'week', shown = null, sure = false;
  el.classList.add('history');
  const young = () => isYoung(rider.age);
  const tabs = () => [['week', 'Week'], ['rows', 'Rows'], ['bests', 'Bests'], young() ? ['stickers', 'Stickers'] : ['zones', 'Zones'], ...(young() ? [] : [['plan', 'Plan']]), ...more.map((m) => [m.id, m.name])];

  const pages = {
    week() {
      const w = weeks(entries, 8), t = w.at(-1), most = young() ? 2 : 7;
      return `${weekHtml(entries, rider)}
        <div class="figs"><div><b>${km(t.metres)}</b>this week</div><div><b>${clock(t.time)}</b>rowed this week</div><div><b>${km(counted(entries).reduce((a, e) => a + e.metres, 0))}</b>in all</div></div>
        <h2>Kilometres a week</h2>${barChart(w.map((x, i) => { const d = new Date((x.week * 7 - 3) * 864e5); return { label: i === 7 ? 'now' : `${d.getUTCDate()}/${d.getUTCMonth() + 1}`, value: x.metres / 1000, tip: `Week of ${d.getUTCDate()}/${d.getUTCMonth() + 1}: ${km(x.metres)} in ${plural(x.rows, 'row')}, ${clock(x.time)}` }; }))}
        <h2>Goal</h2><div class="pick"><button type="button" data-goal="-1" aria-label="Fewer"${rider.goal <= 1 ? ' disabled' : ''}>−</button><b>${plural(rider.goal, 'row')} a week</b><button type="button" data-goal="1" aria-label="More"${rider.goal >= most ? ' disabled' : ''}>+</button></div>
        ${young() ? '<p class="hint">No more than two rows a week under 14 (British Rowing’s advice). Days off count too.</p>' : ''}`;
    },
    rows() {
      if (!entries.length) return '<p>Nothing here yet. Every row of a minute or more is kept here by itself.</p>';
      return `<ul class="rowlist">${[...entries].reverse().map((e) => `<li><button type="button" data-entry="${e.id}"><span>${dayText(e)}</span><b>${esc(e.name)}</b><span>${clock(e.time)} · ${km(e.metres)}${young() || !e.real ? '' : ` · ${e.watts} W`}${e.real ? '' : ' · no machine'}</span></button></li>`).join('')}</ul>
        ${entries.some((e) => !e.real) ? '<p class="hint">Rows without a machine are kept but do not count towards goals and bests.</p>' : ''}
        <p class="hint">${log.kept ? 'These are kept in this browser on this device and sent nowhere. Clearing the browser’s data clears them.' : 'This browser does not let the page keep anything, so these are gone when it closes.'}</p>`;
    },
    bests() {
      const b = bests(entries, { young: young() });
      if (!b.length) return '<p>Your bests show here after your first row on a machine.</p>';
      return `<table class="list"><tr><th></th><th></th><th>${young() ? '' : '/500 m'}</th><th></th></tr>${b.map((x) => `<tr><td>${esc(x.name)}</td><td><b>${bestText(x)}</b></td><td>${young() ? '' : x.unit === 's' && +x.id ? clock((500 * x.value) / +x.id, true) : x.id === 'half' ? clock((500 * 1800) / x.value, true) : ''}</td><td><button type="button" class="link" data-entry="${x.entry.id}">${dayText(x.entry)}</button></td></tr>`).join('')}</table>
        <p class="hint">${young() ? 'Going further and turning up are what count.' : 'The fastest stretch of each length counts, wherever in a row it was. Distances are the machine’s own metres; races are timed on the water, so the sea, the tide and the gig change them.'}</p>`;
    },
    zones() {
      const tests = counted(entries).filter((e) => e.session === 'dist-2k' && e.complete), last = tests.at(-1);
      return `<p>Steady watts: <b>${rider.steadyWatts} W</b>. ${last ? `Last 2 km test ${dayText(last)}: ${clock(last.marks?.['2000'] ?? last.time, true)}.` : 'Row the 2 km test (Train, Distance) and it sets these for you.'}</p>
        <table class="list"><tr><th></th><th>watts</th><th>/500 m</th><th></th></tr>${bandsOf(rider).map((b) => `<tr><td>${esc(b.name)}</td><td>${b.hi ? `${b.lo} to ${b.hi}` : `${b.lo} up`}</td><td>${clock(paceOf(b.lo))}${b.hi ? ` to ${clock(paceOf(b.hi))}` : ''}</td><td>${esc(b.what)}</td></tr>`).join('')}</table>
        <h2>Heart rate</h2><p>Most beats a minute: <input type="number" data-max min="100" max="230" value="${rider.maxHr || ''}" placeholder="${mostBeats({ ...rider, maxHr: 0 })}"></p>
        <table class="list">${[1, 2, 3, 4, 5].map((n) => { const m = mostBeats(rider), at = [0, 0.6, 0.7, 0.8, 0.9, 1]; return `<tr><td>${n}</td><td>${zoneName(n)}</td><td>${n === 1 ? `under ${Math.round(0.6 * m)}` : `${Math.round(at[n - 1] * m)} to ${Math.round(at[n] * m)}`}</td></tr>`; }).join('')}</table>
        <p class="hint">${rider.maxHr ? 'From the number you gave.' : `Worked out from ${rider.age ? 'your age' : 'an age of 35, as you have not given yours'}, or the highest your belt has shown. If you know your own, type it in.`}</p>`;
    },
    plan() {
      const now = planNow(rider);
      const list = PLANS.map((p) => `<li><b>${esc(p.name)}</b><p>${esc(p.blurb)}</p>${now?.plan === p ? '' : `<button type="button" data-plan="${p.id}">Start this plan</button>`}</li>`).join('');
      return `${now ? `<p><b>${esc(now.plan.name)}</b>: ${now.over ? 'finished. Well done!' : `row ${now.done + 1} of ${now.of}, week ${now.week + 1} of ${now.plan.weeks.length}. Next: ${esc(now.session?.name ?? '')}.`}</p>
        <div class="meter" role="img" aria-label="${now.done} of ${now.of} rows done"><i style="width:${(100 * now.done) / now.of}%"></i></div>
        <p><button type="button" data-plan="">Stop this plan</button></p>` : '<p>A plan tells you what to row next, for a few weeks. Miss a day and it waits for you.</p>'}
        <ul class="plans">${list}</ul><p class="hint">These plans were written for this game from common rowing advice. No coach has checked them. If you have not exercised for a while or have a health condition, ask your doctor first.</p>`;
    },
    stickers() {
      const p = progress(entries);
      return `<div class="stickers">${STICKERS.map((s) => { const got = p[s.kind] >= s.goal - 1e-6; return `<div class="${got ? 'got' : ''} ${s.kind}"><i>${got ? s.goal : ''}</i><b>${esc(s.name)}</b><span>${esc(s.how)}</span></div>`; }).join('')}</div><p class="hint">Stickers are for turning up and for resting, never for how hard you pull.</p>`;
    },
  };

  const draw = () => {
    const own = more.find((m) => m.id === tab);
    el.innerHTML = `<div class="tag"><div class="top"><button type="button" class="close">Back</button><h1>${esc(rider.name)}</h1></div>
      ${riders.list.length > 1 && !profiles ? `<div class="chips">${riders.list.map((r) => `<button type="button" data-rider="${r.id}" aria-pressed="${r === rider}">${esc(r.name)}</button>`).join('')}</div>` : ''}
      <div class="tabs">${tabs().map(([id, name]) => `<button type="button" data-tab="${id}" aria-pressed="${id === tab && !shown}">${name}</button>`).join('')}</div>
      <div class="page">${shown ? '' : own ? own.html(rider, entries) : pages[tab]()}</div></div>`;
    if (shown) drawOne(el.querySelector('.page'));
  };
  const drawOne = async (page) => {
    const e = shown, trace = await log.trace(e.id);
    if (shown !== e || !page.isConnected) return;
    const st = trace && strokesOf(trace), beats = trace && timeInZones(trace, rider), all = beats?.reduce((a, b) => a + b, 0);
    page.innerHTML = `<h2>${esc(e.name)}</h2><p>${dayText(e, true)}, ${new Date(e.when).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}${e.complete ? '' : '. Ended early'}${e.course?.place ? `. ${esc(e.course.placeText)}` : ''}</p>
      <div class="figs"><div><b>${clock(e.time)}</b>time</div><div><b>${km(e.metres)}</b>on the machine</div>${young() ? '' : `<div><b>${e.metres ? clock((500 * e.time) / e.metres, true) : '–'}</b>per 500 m</div><div><b>${e.watts}</b>watts</div>`}<div><b>${e.spm}</b>strokes a minute</div>${e.hr ? `<div><b>${e.hr}</b>heart rate, most ${e.hrMax}</div>` : ''}${e.drag ? `<div><b>${e.drag}</b>drag factor</div>` : ''}</div>
      <div class="plot"></div>
      ${all ? `<h3>Time in each heart zone</h3><table class="list zones">${beats.map((s, i) => `<tr><td>${i + 1}</td><td>${zoneName(i + 1, young())}</td><td class="fill"><i style="width:${(100 * s) / all}%"></i></td><td>${clock(s)}</td></tr>`).join('')}</table>` : ''}
      ${st ? `<h3>Your strokes</h3><p>${st.length.toFixed(2)} m drive on average, recovery ${st.ratio.toFixed(1)} times as long as the drive. Lengths varied by ${Math.round(st.spread * 100)}%.</p>` : ''}
      ${e.blocks.length > 1 ? `<h3>Piece by piece</h3><table class="list"><tr><th></th><th>time</th><th>m</th>${young() ? '' : '<th>W</th><th>/500 m</th>'}<th>spm</th></tr>${e.blocks.map((b) => `<tr><td>${esc(b.label)}</td><td>${clock(b.time)}</td><td>${b.metres}</td>${young() ? '' : `<td>${b.watts}</td><td>${b.pace ? clock(b.pace) : '–'}</td>`}<td>${Math.round(b.spm)}</td></tr>`).join('')}</table>` : ''}
      <h3>How was it?</h3>${feelHtml(e.feel)}
      <div class="acts"><button type="button" data-act="fit">Save a file for Strava</button><button type="button" data-act="drop" class="del">${sure ? 'Really delete it' : 'Delete this row'}</button></div>
      <p class="hint">The file (.fit) goes to your downloads. Upload it at strava.com/upload/select, or to Garmin Connect or another site that takes them.</p>`;
    if (trace?.w.length) page.querySelector('.plot').append(timeCharts([
      ...(young() ? [] : [{ name: 'Watts', unit: 'W', values: trace.w, smooth: 5, fromZero: true }]), { name: 'Strokes a minute', unit: 'spm', values: trace.r, smooth: 5 }, { name: 'Heart rate', unit: 'bpm', values: trace.h },
    ], { seconds: trace.w.length, clock }));
  };

  el.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button'), d = b?.dataset;
    if (!b) return;
    if (b.classList.contains('close')) { if (shown) { shown = null; draw(); } else { el.hidden = true; onClose(); } return; }
    if (d.rider) { await api.open(d.rider, tab); return; }
    if (d.tab) { tab = d.tab; shown = null; draw(); el.scrollTop = 0; return; }
    if (d.entry) { shown = entries.find((e) => e.id === d.entry); sure = false; draw(); el.scrollTop = 0; return; }
    if (d.goal) { const most = young() ? 2 : 7; rider.goal = Math.max(1, Math.min(most, rider.goal + +d.goal)); save(riders); draw(); return; }
    if (d.plan !== undefined) { if (d.plan) rider.plan = startPlan(d.plan); else delete rider.plan; save(riders); draw(); return; }
    if (d.feel) { shown.feel = d.feel; await log.change(shown); draw(); return; }
    if (d.act === 'fit') { const t = await log.trace(shown.id); if (t) saveFit(shown, t); return; }
    if (d.act === 'drop') { if (!sure) { sure = true; b.textContent = 'Really delete it'; return; } await log.remove(shown.id); entries = entries.filter((e) => e !== shown); shown = null; draw(); return; }
    more.find((m) => m.id === tab)?.click?.(b, rider, draw);
  });
  el.addEventListener('change', (ev) => {
    if (!ev.target.matches('[data-max]')) return;
    const v = +ev.target.value; rider.maxHr = v >= 100 && v <= 230 ? Math.round(v) : 0; save(riders); draw();
  });
  const api = {
    // who: a rider's id. Open at a tab, or at one row. closed(): called when they go back.
    async open(who, at = 'week', entryId = null, closed = onClose) {
      onClose = closed;
      rider = riders.list.find((r) => r.id === who) ?? riders.list[0]; entries = await log.entries(rider.id);
      tab = at; if (!tabs().some(([id]) => id === tab)) tab = 'week';
      shown = entries.find((e) => e.id === entryId) ?? null; sure = false; el.hidden = false; draw(); el.scrollTop = 0;
    },
  };
  return api;
}

export const feelHtml = (feel) => `<div class="chips feel">${[['easy', 'Too easy'], ['right', 'About right'], ['hard', 'Too hard']].map(([id, name]) => `<button type="button" data-feel="${id}" aria-pressed="${id === feel}">${name}</button>`).join('')}</div>`;
