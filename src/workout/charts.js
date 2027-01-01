// The charts of the history: bars for the weeks, and lines for one session. One measure to a chart, each with its own axis.
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Round steps for an axis that reaches `top`: three or four of them.
export function steps(lo, hi, n = 3) {
  const raw = (hi - lo) / n, ten = 10 ** Math.floor(Math.log10(raw || 1)), step = [1, 2, 2.5, 5, 10].map((k) => k * ten).find((k) => k >= raw - 1e-9) ?? ten * 10, out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6));
  return out;
}

// bars: [{ label, value, tip }]. The last one is the one still going on, so it is drawn lighter.
export function barChart(bars, { unit = '', height = 150 } = {}) {
  const W = 360, L = 26, B = 24, T = 18, top = Math.max(1, ...bars.map((b) => b.value)), ticks = steps(0, top), max = Math.max(top, ticks.at(-1)), y = (v) => height - B - ((height - B - T) * v) / max, w = (W - L) / bars.length, thick = Math.min(24, w - 8);
  const most = bars.reduce((a, b, i) => (b.value > bars[a].value ? i : a), 0);
  return `<svg class="chart bars" viewBox="0 0 ${W} ${height}" role="img" aria-label="${esc(bars.map((b) => b.tip).join('; '))}">
    ${ticks.map((v) => `<line class="grid" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text class="tick" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    ${bars.map((b, i) => {
    const x = L + w * i + (w - thick) / 2, h = height - B - y(b.value), r = Math.min(4, h);
    return `<g class="bar${i === bars.length - 1 ? ' now' : ''}" tabindex="0"><title>${esc(b.tip)}</title><rect class="hit" x="${L + w * i}" y="${T}" width="${w}" height="${height - B - T}"/>
      ${h > 0 ? `<path d="M${x} ${height - B}v${-(h - r)}q0 ${-r} ${r} ${-r}h${thick - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>` : ''}
      ${b.value && (i === most || i === bars.length - 1) ? `<text class="val" x="${x + thick / 2}" y="${y(b.value) - 5}" text-anchor="middle">${b.value < 10 ? +b.value.toFixed(1) : Math.round(b.value)}${unit}</text>` : ''}
      <text class="tick" x="${x + thick / 2}" y="${height - 7}" text-anchor="middle">${esc(b.label)}</text></g>`;
  }).join('')}</svg>`;
}

// One session as lines, one chart above the other on the same time axis. series: [{ name, unit, values (one a second), smooth (s) }]. say(second) -> text for the reading line.
// Move over it, or touch it, to read a moment. Returns the element.
export function timeCharts(series, { seconds, clock }) {
  const W = 360, H = 92, L = 30, T = 8, B = 8, el = document.createElement('div'); el.className = 'times';
  const x = (i) => L + ((W - L - 4) * i) / Math.max(1, seconds);
  const drawn = series.filter((s) => s.values.some((v) => v > 0)).map((s) => {
    const k = Math.max(1, s.smooth ?? 1), v = s.values.map((_, i) => { const part = s.values.slice(Math.max(0, i - k + 1), i + 1).filter((n) => n > 0); return part.length ? part.reduce((a, b) => a + b, 0) / part.length : null; });
    const real = v.filter((n) => n !== null), hi = Math.max(...real) * 1.05, lo = s.fromZero ? 0 : Math.max(0, Math.min(...real) * 0.95), y = (n) => H - B - ((H - B - T) * (n - lo)) / (hi - lo || 1);
    const every = Math.max(1, Math.floor(v.length / 500)); let d = '', on = false;
    v.forEach((n, i) => { if (i % every) return; if (n === null) { on = false; return; } d += `${on ? 'L' : 'M'}${x(i + 1).toFixed(1)} ${y(n).toFixed(1)}`; on = true; });
    return { ...s, v, y, html: `<h3>${esc(s.name)}</h3><svg class="chart line" viewBox="0 0 ${W} ${H}" aria-hidden="true">${steps(lo, hi, 2).map((n) => `<line class="grid" x1="${L}" x2="${W}" y1="${y(n)}" y2="${y(n)}"/><text class="tick" x="${L - 6}" y="${y(n) + 4}" text-anchor="end">${n}</text>`).join('')}<path d="${d}"/><line class="at" y1="${T}" y2="${H - B}" hidden/><circle r="4" hidden/></svg>` };
  });
  const mid = steps(0, seconds / 60, 4).filter((m) => m * 60 <= seconds);
  el.innerHTML = `<p class="read" aria-live="off"></p>${drawn.map((d) => d.html).join('')}<svg class="chart" viewBox="0 0 ${W} 18" aria-hidden="true">${mid.map((m, i) => `<text class="tick" x="${x(m * 60)}" y="13" text-anchor="${i ? 'middle' : 'start'}">${m}${i ? '' : ' min'}</text>`).join('')}</svg>`;
  const read = el.querySelector('.read'), svgs = [...el.querySelectorAll('svg.line')], rest = () => { read.textContent = 'Touch a line to read a moment.'; for (const s of svgs) for (const o of s.querySelectorAll('.at, circle')) o.setAttribute('visibility', 'hidden'); };
  const at = (e) => {
    const svg = e.target.closest?.('svg.line'); if (!svg) return;
    const box = svg.getBoundingClientRect(), i = Math.max(0, Math.min(seconds - 1, Math.round(((((e.clientX - box.left) / box.width) * W - L) / (W - L - 4)) * seconds)));
    read.textContent = [clock(i + 1), ...drawn.map((d) => (d.v[i] == null ? null : `${Math.round(d.v[i])} ${d.unit}`)).filter(Boolean)].join(' · ');
    drawn.forEach((d, k) => { const [l, c] = [svgs[k].querySelector('.at'), svgs[k].querySelector('circle')], n = d.v[i]; for (const o of [l, c]) { o.removeAttribute('hidden'); o.setAttribute('visibility', n == null ? 'hidden' : 'visible'); } l.setAttribute('x1', x(i + 1)); l.setAttribute('x2', x(i + 1)); if (n != null) { c.setAttribute('cx', x(i + 1)); c.setAttribute('cy', d.y(n)); } });
  };
  el.addEventListener('pointermove', at); el.addEventListener('pointerdown', at); el.addEventListener('pointerleave', rest); rest();
  return el;
}
