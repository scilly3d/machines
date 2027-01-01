// "Who's rowing?": the profiles of the people who share a machine. One is picked when the app opens; here they are also added, changed and removed. Looks in profiles.css.
import { weeks } from './bests.js';
import { COLOURS, cleanRider, freeColour, firstWatts } from './riders.js';
import { YOUNG_UNDER, isYoung } from './sessions.js';

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// The round badge: the first letter of the name on the person's own colour.
export const badge = (r) => `<i class="badge" style="background:${COLOURS[r.colour ?? 0]}" aria-hidden="true">${esc([...r.name.trim()][0]?.toUpperCase() ?? '?')}</i>`;

// What a profile's button says under the name.
export function profileLine(rider, entries, now = Date.now()) {
  const last = entries.at(-1); if (!last) return 'No rows yet';
  const n = weeks(entries, 1, now)[0].rows, days = Math.round((new Date(now).setHours(12, 0, 0, 0) - new Date(last.when).setHours(12, 0, 0, 0)) / 864e5);
  return `${n} of ${plural(rider.goal, 'row')} this week. Last rowed ${days <= 0 ? 'today' : days === 1 ? 'yesterday' : days < 7 ? new Date(last.when).toLocaleDateString('en-GB', { weekday: 'long' }) : new Date(last.when).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(days > 300 ? { year: 'numeric' } : {}) })}.`;
}

// log: a Log. riders: from loadRiders(localStorage, { empty: true }); save(riders) keeps them. onPick(rider): this one rows now. unfinished(rider): whether a row of theirs was cut short. title: the question.
export function profilesPage(el, { log, riders, save, onPick, unfinished = () => false, title = 'Who’s rowing?' }) {
  let editing = null, fresh = false, sure = false, n = 0; // editing: the rider whose form is open
  el.classList.add('who');

  const list = async () => {
    const mine = ++n, all = await log.entries(); if (mine !== n || editing) return;
    el.innerHTML = `<div class="tag"><h1>${title}</h1><ul>${riders.list.map((r) => `<li><button type="button" class="pick" data-pick="${r.id}">${badge(r)}<span><b>${esc(r.name)}</b>${unfinished(r) ? 'A row was cut short. Carry on with it?' : profileLine(r, all.filter((e) => e.rider === r.id))}</span></button><button type="button" class="edit" data-edit="${r.id}" aria-label="Change ${esc(r.name)}’s profile">Edit</button></li>`).join('')}</ul>
      <button type="button" class="add" data-add>+ Add a person</button><p class="hint">Each person has their own targets, rows, bests and progress. They stay on this device.</p></div>`;
  };
  const form = () => {
    n++; const r = editing, first = !riders.list.length;
    el.innerHTML = `<form class="tag"><h1>${fresh ? (first ? title : 'Add a person') : 'Edit profile'}</h1>${first ? '<p>Make a profile, and your targets, rows and bests are kept with it. You can add more people later.</p>' : ''}
      <label>Name <input name="name" maxlength="24" autocomplete="off" required value="${esc(r.name)}"></label>
      <div class="two"><label>Age <input name="age" type="number" inputmode="numeric" min="5" max="120" placeholder="adult" value="${r.age || ''}"></label>
      <label>Steady watts <input name="watts" type="number" inputmode="numeric" min="20" max="600" placeholder="${firstWatts(r.age)}" value="${fresh ? '' : r.steadyWatts}"></label></div>
      <p class="hint young"></p>
      <p class="hint">Steady watts are what you could hold while chatting. Not sure? Leave it empty to start from a guess. Steady rows raise it when you beat it.</p>
      <fieldset><legend>Colour</legend>${COLOURS.map((c, i) => `<label style="--c:${c}"><input type="radio" name="colour" value="${i}"${i === r.colour ? ' checked' : ''} aria-label="Colour ${i + 1}"><i></i></label>`).join('')}</fieldset>
      <button type="submit" class="save">${fresh ? 'Start' : 'Save'}</button>
      ${first ? '' : `<div class="acts"><button type="button" data-back>Back</button>${fresh ? '' : '<button type="button" class="del" data-del>Remove this person</button>'}</div>`}</form>`;
    const f = el.querySelector('form'), age = f.elements.age, say = () => { f.querySelector('.young').textContent = isYoung(+age.value) ? `Under ${YOUNG_UNDER}: free rows, steady rows up to 30 minutes and races, and no more than two rows a week.` : ''; f.elements.watts.placeholder = firstWatts(+age.value); };
    age.addEventListener('input', say); say(); if (fresh) f.elements.name.focus({ preventScroll: true });
  };

  el.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = ev.target.elements, name = f.name.value.trim(); if (!name) { f.name.focus(); return; }
    const r = cleanRider({ ...editing, name, age: f.age.value, steadyWatts: f.watts.value || firstWatts(+f.age.value), colour: +f.colour.value, ...(fresh ? { goal: undefined } : {}) });
    if (isYoung(r.age) && !isYoung(editing.age)) delete r.plan; // the plans are for adults
    const i = riders.list.findIndex((x) => x.id === r.id); if (i < 0) riders.list.push(r); else riders.list[i] = r;
    editing = null; if (fresh) { pick(r); return; } save(riders); list();
  });
  const pick = (r) => { riders.last = r.id; save(riders); el.hidden = true; onPick(r); };
  el.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button'), d = b?.dataset; if (!b) return;
    const by = (id) => riders.list.find((r) => r.id === id);
    if (d.pick) pick(by(d.pick));
    else if (d.edit) { editing = by(d.edit); fresh = sure = false; form(); }
    else if ('add' in d) { editing = cleanRider({ name: '', colour: freeColour(riders.list) }); editing.name = ''; fresh = true; form(); }
    else if ('back' in d) { editing = null; list(); }
    else if ('del' in d) {
      const rows = await log.entries(editing.id);
      if (!sure) { sure = true; b.textContent = rows.length ? `Really remove ${editing.name} and ${plural(rows.length, 'row')}` : `Really remove ${editing.name}`; return; }
      for (const e of rows) await log.remove(e.id);
      riders.list.splice(0, riders.list.length, ...riders.list.filter((r) => r !== editing)); if (riders.last === editing.id) riders.last = riders.list[0]?.id ?? null;
      editing = null; save(riders); api.open();
    }
  });
  const api = {
    open() {
      el.hidden = false; editing = null; fresh = sure = false;
      if (riders.list.length) list(); else { editing = cleanRider({ colour: 0 }); editing.name = ''; fresh = true; form(); }
      el.scrollTop = 0;
    },
    draw() { if (!el.hidden && !editing) list(); },
  };
  return api;
}
