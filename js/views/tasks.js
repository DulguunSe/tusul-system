/* Бүх төслийн даалгавар нэг дор */
(function (App) {
  'use strict';
  const U = App.util;
  const S = App.store;
  const ui = App.ui;
  App.views = App.views || {};

  const FILTERS = [
    ['overdue', 'Хоцорсон'],
    ['week', 'Энэ 7 хоногт дуусах'],
    ['open', 'Бүх нээлттэй'],
    ['done', 'Хийсэн'],
  ];

  App.views.tasks = (root, params) => {
    const today = U.today();
    const weekEnd = U.addDays(today, 7);
    const activeIds = new Set(S.projects().filter((p) => p.status === 'active').map((p) => p.id));
    const all = S.data.tasks.filter((t) => S.project(t.projectId));
    const tests = {
      overdue: (t) => S.isOverdue(t),
      week: (t) => S.taskStatus(t) === 'open' && !!t.due && t.due >= today && t.due <= weekEnd,
      open: (t) => S.taskStatus(t) === 'open',
      done: (t) => S.taskStatus(t) === 'done',
    };
    const counts = {};
    FILTERS.forEach(([k]) => {
      counts[k] = all.filter((t) => tests[k](t) && (k === 'done' || activeIds.has(t.projectId))).length;
    });
    let f = params.f && tests[params.f] ? params.f : counts.overdue ? 'overdue' : 'open';

    const shown = all
      .filter((t) => tests[f](t) && (f === 'done' || activeIds.has(t.projectId)))
      .sort((a, b) =>
        f === 'done'
          ? ((S.lastEntry(b) || {}).date || '').localeCompare((S.lastEntry(a) || {}).date || '')
          : (a.due || '9999').localeCompare(b.due || '9999')
      );

    // Төслөөр бүлэглэх
    const groups = new Map();
    shown.forEach((t) => {
      if (!groups.has(t.projectId)) groups.set(t.projectId, []);
      groups.get(t.projectId).push(t);
    });

    root.innerHTML = `
      <div class="page-head"><div><h1>Даалгаврууд</h1><p class="muted">Идэвхтэй бүх төслийн даалгавар</p></div></div>
      <div class="chips chips-lg" role="group" aria-label="Даалгавар шүүх">${FILTERS.map(
        ([k, l]) => `<a class="chip ${k === 'overdue' && counts[k] ? 'chip-bad' : ''}" href="#/tasks?f=${k}" aria-pressed="${f === k}">${l} <span>${counts[k]}</span></a>`
      ).join('')}</div>
      ${
        shown.length
          ? Array.from(groups.entries())
              .map(([pid, ts]) => {
                const p = S.project(pid);
                return `<section class="card task-group">
                  <div class="card-head"><h2><a href="#/p/${p.id}/tasks">${U.esc(p.name)}</a></h2><span class="muted">${ts.length}</span></div>
                  <ul class="task-list">${ts.map((t) => ui.taskRow(t)).join('')}</ul>
                </section>`;
              })
              .join('')
          : ui.empty(
              f === 'overdue' ? 'Хоцорсон даалгавар алга' : 'Энэ ангилалд даалгавар алга',
              f === 'overdue' ? 'Бүх баг хугацаандаа ажиллаж байна.' : 'Уулзалт тэмдэглэхдээ “Дараагийн уулзалт хүртэлх даалгавар” хэсэгт даалгавар нэмнэ.',
              ''
            )
      }`;

    ui.bindTaskActions(root, () => App.rerender());
  };
})(window.App);
