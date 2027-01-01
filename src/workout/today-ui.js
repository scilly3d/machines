// The top of the start screen: how the week is going, what to row today and why, and the way to the history. Looks in history.css.
import { isYoung } from './sessions.js';
import { suggest } from './suggest.js';
import { weekHtml } from './history-ui.js';

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// log: a Log. riders: from loadRiders(), and onRider(id): another of them was picked here. onSession(session): the rider wants to row this one. onHistory(rider, tab). more(rider, entries): HTML of the app's own to go under the suggestion, and onMore(button). profiles: who rows is picked elsewhere (profiles-ui.js).
export function todayPanel(el, { log, riders, onRider, onSession, onHistory, more = () => '', onMore = () => {}, profiles = false }) {
  let rider = null, now = null;
  el.classList.add('today');
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.who) onRider(b.dataset.who);
    else if (b.dataset.do === 'session') onSession(now.session); else if (b.dataset.do === 'history') onHistory(rider); else onMore(b);
  });
  return {
    async draw(who) {
      rider = who;
      const entries = await log.entries(who.id);
      if (rider !== who) return; // another rider was picked meanwhile
      now = suggest(entries, who);
      el.innerHTML = `${riders.list.length > 1 && !profiles ? `<div class="chips">${riders.list.map((r) => `<button type="button" data-who="${r.id}" aria-pressed="${r.id === who.id}">${esc(r.name)}</button>`).join('')}</div>` : ''}<div class="week">${weekHtml(entries, who)}<button type="button" data-do="history">${isYoung(who.age) ? 'My rows and stickers' : 'My rows and bests'}</button></div>
        <div class="advice"><p><b>${now.session ? esc(now.session.name) : 'Rest today'}</b> ${esc(now.why)}</p>${now.session ? '<button type="button" data-do="session">Row this</button>' : ''}</div>${more(who, entries)}`;
    },
  };
}
