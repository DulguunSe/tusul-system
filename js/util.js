/* Жижиг туслах функцууд: огноо, escape, татаж авах гэх мэт */
window.App = window.App || {};
(function (App) {
  'use strict';
  const U = (App.util = {});

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  U.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

  U.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  const pad = (n) => String(n).padStart(2, '0');
  U.pad = pad;

  U.toISODate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  U.today = () => U.toISODate(new Date());
  U.nowTime = () => {
    const d = new Date();
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  U.isISODate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  U.parseDate = (s) => {
    if (!U.isISODate(s)) return null;
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  U.addDays = (s, n) => {
    const d = U.parseDate(s);
    if (!d) return '';
    d.setDate(d.getDate() + n);
    return U.toISODate(d);
  };
  /** a - b, хоногоор */
  U.diffDays = (a, b) => {
    const da = U.parseDate(a);
    const db = U.parseDate(b);
    if (!da || !db) return null;
    return Math.round((da - db) / 86400000);
  };

  const WEEKDAYS = ['Ням', 'Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба'];
  U.weekday = (s) => {
    const d = U.parseDate(s);
    return d ? WEEKDAYS[d.getDay()] : '';
  };
  U.fmtDate = (s) => (U.isISODate(s) ? s.replace(/-/g, '.') : s || '—');
  U.fmtShort = (s) => (U.isISODate(s) ? `${s.slice(5, 7)}.${s.slice(8, 10)}` : s || '—');
  U.fmtDateLong = (s) => (U.isISODate(s) ? `${U.fmtDate(s)}, ${U.weekday(s)}` : '—');
  U.relDays = (s) => {
    const n = U.diffDays(s, U.today());
    if (n === null) return '';
    if (n === 0) return 'өнөөдөр';
    if (n === 1) return 'маргааш';
    if (n === -1) return 'өчигдөр';
    return n > 0 ? `${n} хоногийн дараа` : `${-n} хоногийн өмнө`;
  };

  U.pct = (a, b) => (b ? Math.round((a * 100) / b) : null);
  U.norm = (s) => String(s ?? '').toLocaleLowerCase('mn').trim();

  U.debounce = (fn, ms) => {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), ms);
    };
  };

  U.safeUrl = (u) => {
    const s = String(u || '').trim();
    return /^https?:\/\/[^\s]+$/i.test(s) ? s : null;
  };

  /** Текстийг escape хийгээд доторх http(s) холбоосыг дарагддаг болгоно */
  U.linkify = (text) =>
    U.esc(text).replace(/https?:\/\/[^\s<]+/g, (url) => {
      const clean = url.replace(/[.,;:)]+$/, '');
      const rest = url.slice(clean.length);
      return `<a href="${clean}" target="_blank" rel="noopener noreferrer">${clean}</a>${rest}`;
    });

  U.download = (filename, content, mime) => {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  /** Excel-д зөв нээгдэх UTF-8 CSV */
  U.toCsv = (rows) =>
    '﻿' +
    rows
      .map((r) =>
        r
          .map((v) => {
            const s = String(v ?? '');
            return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(',')
      )
      .join('\r\n');
})(window.App);
