/* Жижиг график сан (гадны сангүй): багана, хэвтээ багана, хэсэгчилсэн мөр, хэмжүүр, шугам.
 * Бүх графикт хулганаар/гараар заахад тайлбар гарна, мөн "Хүснэгтээр харах" хувилбартай. */
(function (App) {
  'use strict';
  const U = App.util;
  const C = (App.charts = {});

  /** Дүрсийн өнгө — өгөгдлийн утга тээх үүрэгтэй */
  C.colors = {
    accent: '#5a3fc0',
    track: '#e8e3f8',
    good: '#0aac23',
    pending: '#257de0',
    warning: '#fbb315',
    critical: '#dc3c3d',
    neutral: '#a3a3a3',
  };
  /** Будгийн дотор бичих текстийн өнгө (шар дээр бараан) */
  const inkOn = (hex) => (hex === C.colors.warning ? '#0b0b0b' : '#ffffff');

  const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

  /** Тэнхлэгийн цэвэр хуваалт: 0, 1, 2, 5, 10, 20, 50 ... */
  function niceTicks(max, count = 4) {
    if (!(max > 0)) return [0, 1];
    const raw = max / count;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) || 10 * mag;
    const s = Math.max(1, step);
    const top = Math.ceil(max / s) * s;
    const ticks = [];
    for (let v = 0; v <= top + 1e-9; v += s) ticks.push(v);
    return ticks;
  }

  const tipAttrs = (value, label) => `tabindex="0" data-tip-v="${U.esc(value)}" data-tip-l="${U.esc(label)}" aria-label="${U.esc(`${label}: ${value}`)}"`;

  /** Хүснэгтэн хувилбар (дэлгэц уншигч, хэвлэх, нарийн утга) */
  C.table = (head, rows) => `
    <details class="vz-table">
      <summary>Хүснэгтээр харах</summary>
      <div class="table-wrap"><table class="table table-compact">
        <thead><tr>${head.map((h, i) => `<th${i ? ' class="num"' : ''}>${U.esc(h)}</th>`).join('')}</tr></thead>
        <tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="num"' : ''}>${U.esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>
    </details>`;

  /**
   * Босоо багана — нэг цуваа (хугацааны хандлага).
   * items: [{ label, value, tip }]; labelEvery: хэд дэх шошгыг харуулах
   */
  C.columns = ({ items, unit = '', height = 168, highlight = [] }) => {
    const max = Math.max(0, ...items.map((d) => d.value));
    const ticks = niceTicks(max, 4);
    const top = ticks[ticks.length - 1] || 1;
    const maxIdx = items.reduce((b, d, i) => (d.value > items[b].value ? i : b), 0);
    const labelIdx = new Set([items.length - 1, max > 0 ? maxIdx : -1, ...highlight]);
    return `
      <div class="vz-cols" style="--plot-h:${height}px">
        <div class="vz-yaxis" aria-hidden="true">${ticks
          .map((t) => `<span style="bottom:${(t / top) * 100}%">${t}</span>`)
          .join('')}</div>
        <div class="vz-plot">
          ${ticks.map((t) => `<span class="vz-gridline${t === 0 ? ' vz-baseline' : ''}" style="bottom:${(t / top) * 100}%"></span>`).join('')}
          <div class="vz-col-row">${items
            .map((d, i) => {
              const h = (d.value / top) * 100;
              return `<div class="vz-col" ${tipAttrs(`${d.value}${unit}`, d.tip || d.label)}>
                <span class="vz-col-bar" style="height:${h}%">${
                  labelIdx.has(i) && d.value > 0 ? `<span class="vz-col-cap">${d.value}</span>` : ''
                }</span>
              </div>`;
            })
            .join('')}</div>
        </div>
        <div class="vz-xaxis" aria-hidden="true">${items.map((d) => `<span>${U.esc(d.label)}</span>`).join('')}</div>
      </div>`;
  };

  /** Хэвтээ багана — ангиллын хэмжээ. rows: [{ label, value, href? }] */
  C.hbars = ({ rows, unit = '' }) => {
    const max = Math.max(1, ...rows.map((r) => r.value));
    return `<div class="vz-hbars">${rows
      .map((r) => {
        const w = (r.value / max) * 100;
        const tag = r.href ? `a href="${r.href}"` : 'div';
        return `<${tag} class="vz-hbar-row" ${tipAttrs(`${r.value}${unit}`, r.label)}>
          <span class="vz-hbar-label">${U.esc(r.label)}</span>
          <span class="vz-hbar-track">${r.value ? `<span class="vz-hbar-bar" style="width:${w}%"></span>` : ''}<span class="vz-hbar-val">${r.value}</span></span>
        </${r.href ? 'a' : 'div'}>`;
      })
      .join('')}</div>`;
  };

  /**
   * Нэг бүхлийг хэсгүүдэд хуваасан өндөр мөр.
   * parts: [{ key, label, value, color, href? }]; total-д хуваана
   */
  C.segbar = ({ parts, name }) => {
    const total = parts.reduce((a, p) => a + p.value, 0);
    if (!total) return '<p class="muted small">Өгөгдөл алга.</p>';
    const shown = parts.filter((p) => p.value > 0);
    return `
      <div class="vz-seg" role="img" aria-label="${U.esc(`${name}: ${shown.map((p) => `${p.label} ${p.value}`).join(', ')}`)}">
        ${shown
          .map((p) => {
            const pct = Math.round((p.value / total) * 100);
            return `<span class="vz-seg-part" data-seg="${U.esc(p.key)}" style="flex-grow:${p.value};background:${p.color};color:${inkOn(p.color)}"
              ${tipAttrs(`${p.value} (${pct}%)`, p.label)}><span class="vz-seg-label">${p.value}</span></span>`;
          })
          .join('')}
      </div>
      <ul class="vz-legend">${parts
        .map(
          (p) => `<li data-seg-legend="${U.esc(p.key)}">${p.href ? `<a href="${p.href}">` : ''}<span class="vz-swatch" style="background:${p.color}"></span>${U.esc(p.label)}<span class="vz-legend-n"${p.value ? ' hidden' : ''}> ${p.value}</span>${
            p.href ? '</a>' : ''
          }</li>`
        )
        .join('')}</ul>`;
  };

  /** Хэмжүүрийн жагсаалт: нэр, мөр, тоо. rows: [{ label, value, max, display }] */
  C.meters = ({ rows }) =>
    `<div class="vz-meters">${rows
      .map((r) => {
        const w = r.max ? Math.max(0, Math.min(1, r.value / r.max)) * 100 : 0;
        const shown = r.display != null ? r.display : `${fmt(r.value)} / ${r.max}`;
        return `<div class="vz-meter-row" ${tipAttrs(shown, r.label)}>
          <span class="vz-meter-label">${U.esc(r.label)}</span>
          <span class="vz-meter-track"><span class="vz-meter-fill" style="width:${w}%"></span></span>
          <span class="vz-meter-val">${U.esc(shown)}</span>
        </div>`;
      })
      .join('')}</div>`;

  /** Нимгэн хэмжүүр (статистикийн хавтанд) */
  C.thinMeter = (value, max) => {
    const w = max ? Math.max(0, Math.min(1, value / max)) * 100 : 0;
    return `<span class="vz-thin" aria-hidden="true"><span style="width:${w}%"></span></span>`;
  };

  /**
   * Шугаман график (огноогоор). points: [{ date, value, tip }], yMax тогтмол (жишээ нь 100)
   */
  C.line = ({ points, yMax = 100, unit = '%', w = 300, h = 140 }) => {
    if (points.length < 2) return '';
    const pad = { l: 30, r: 26, t: 14, b: 22 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const t0 = U.parseDate(points[0].date).getTime();
    const t1 = U.parseDate(points[points.length - 1].date).getTime();
    const span = Math.max(1, t1 - t0);
    const x = (d) => pad.l + ((U.parseDate(d).getTime() - t0) / span) * pw;
    const y = (v) => pad.t + ph - (v / yMax) * ph;
    const ticks = [0, yMax / 2, yMax];
    const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
    const area = `${path} L${x(points[points.length - 1].date).toFixed(1)},${y(0)} L${x(points[0].date).toFixed(1)},${y(0)} Z`;
    const last = points[points.length - 1];
    return `
      <svg class="vz-line" viewBox="0 0 ${w} ${h}" role="img" aria-label="${U.esc(points.map((p) => `${U.fmtShort(p.date)}: ${p.value}${unit}`).join(', '))}">
        ${ticks
          .map(
            (t) => `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y(t)}" y2="${y(t)}" class="${t === 0 ? 'vz-axis' : 'vz-grid'}"/>
              <text x="${pad.l - 6}" y="${y(t) + 4}" text-anchor="end" class="vz-tick">${t}</text>`
          )
          .join('')}
        <text x="${pad.l}" y="${h - 4}" class="vz-tick">${U.fmtShort(points[0].date)}</text>
        <text x="${w - pad.r}" y="${h - 4}" text-anchor="end" class="vz-tick">${U.fmtShort(last.date)}</text>
        <path d="${area}" class="vz-area"/>
        <path d="${path}" class="vz-stroke"/>
        ${points
          .map(
            (p) => `<g class="vz-pt" ${tipAttrs(`${p.value}${unit}`, p.tip || U.fmtDate(p.date))}>
              <circle cx="${x(p.date)}" cy="${y(p.value)}" r="12" class="vz-hit"/>
              <circle cx="${x(p.date)}" cy="${y(p.value)}" r="4" class="vz-dot"/></g>`
          )
          .join('')}
        <text x="${x(last.date) + 7}" y="${y(last.value) + 4}" class="vz-endlabel">${last.value}</text>
      </svg>`;
  };

  /* ---------- Тайлбар (tooltip) ба шошго багтаах ---------- */
  let tip = null;
  function ensureTip() {
    if (tip) return tip;
    tip = document.createElement('div');
    tip.className = 'vz-tip';
    tip.setAttribute('role', 'tooltip');
    tip.hidden = true;
    tip.innerHTML = '<strong></strong><span></span>';
    document.body.appendChild(tip);
    return tip;
  }
  function show(el) {
    const t = ensureTip();
    t.firstChild.textContent = el.dataset.tipV;
    t.lastChild.textContent = el.dataset.tipL;
    t.hidden = false;
    const r = el.getBoundingClientRect();
    const tr = t.getBoundingClientRect();
    let left = r.left + r.width / 2 - tr.width / 2;
    left = Math.max(8, Math.min(left, window.innerWidth - tr.width - 8));
    let top = r.top - tr.height - 8;
    if (top < 8) top = r.bottom + 8;
    t.style.left = `${left + window.scrollX}px`;
    t.style.top = `${top + window.scrollY}px`;
  }
  const hide = () => {
    if (tip) tip.hidden = true;
  };

  /** Графикийг DOM-д оруулсны дараа дуудна */
  C.bind = (root) => {
    root.addEventListener('pointerover', (e) => {
      const el = e.target.closest('[data-tip-v]');
      if (el && root.contains(el)) show(el);
    });
    root.addEventListener('pointerout', (e) => {
      const el = e.target.closest('[data-tip-v]');
      if (el && !el.contains(e.relatedTarget)) hide();
    });
    root.addEventListener('focusin', (e) => {
      const el = e.target.closest('[data-tip-v]');
      if (el) show(el);
    });
    root.addEventListener('focusout', hide);
    C.fit(root);
  };

  /** Хэсэгчилсэн мөрөнд багтахгүй тоог нууж, тайлбар дээр нь харуулна */
  C.fit = (root) => {
    root.querySelectorAll('.vz-seg').forEach((seg) => {
      const wrap = seg.parentElement;
      seg.querySelectorAll('.vz-seg-part').forEach((part) => {
        const label = part.querySelector('.vz-seg-label');
        label.hidden = false;
        const fits = label.offsetWidth + 12 <= part.clientWidth;
        label.hidden = !fits;
        const leg = wrap.querySelector(`[data-seg-legend="${part.dataset.seg}"] .vz-legend-n`);
        if (leg) leg.hidden = fits;
      });
    });
  };
  window.addEventListener('resize', () => {
    hide();
    const app = document.getElementById('app');
    if (app) C.fit(app);
  });
  window.addEventListener('hashchange', hide);
  window.addEventListener('scroll', hide, { passive: true });
})(window.App);
