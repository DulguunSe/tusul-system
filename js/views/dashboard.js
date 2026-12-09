/* Хянах самбар */
(function (App) {
  'use strict';
  const U = App.util;
  const S = App.store;
  const ui = App.ui;
  App.views = App.views || {};

  const greeting = () => {
    const h = new Date().getHours();
    return h < 12 ? 'Өглөөний мэнд' : h < 18 ? 'Өдрийн мэнд' : 'Оройн мэнд';
  };

  App.views.dashboard = (root) => {
    const today = U.today();
    const projects = S.projects();
    const settings = S.settings();
    const hello = `${greeting()}${settings.teacherName ? `, ${U.esc(settings.teacherName)}` : ''}`;

    if (!projects.length) {
      root.innerHTML = `
        <div class="page-head"><div><p class="eyebrow">${U.fmtDateLong(today)}</p><h1>${hello}</h1></div></div>
        <section class="card onboard">
          <div class="onboard-text">
            <h2>Эхлэхэд 3 алхам</h2>
            <ol class="steps-list">
              <li><strong>Төслөө оруулах.</strong> Google Form-ын хариултыг Excel-ээр татаж оруулна, эсвэл төслөө гараар нэмнэ.</li>
              <li><strong>Гишүүдийг шалгах.</strong> Төсөл бүрийн сурагчдын нэрийг засаж, үүрэг ононо.</li>
              <li><strong>Уулзалт тэмдэглэх.</strong> Юу ярилцсан, дараагийн уулзалт хүртэл ямар даалгавар өгснөө бичнэ.</li>
            </ol>
            <div class="empty-actions left">
              <a class="btn btn-primary" href="#/import">Excel-ээс төсөл оруулах</a>
              <a class="btn" href="#/project/new">Төсөл гараар нэмэх</a>
            </div>
          </div>
        </section>`;
      return;
    }

    const active = projects.filter((p) => p.status === 'active');
    const stats = new Map(projects.map((p) => [p.id, S.projectStats(p)]));
    const weekAgo = U.addDays(today, -6);
    const metThisWeek = active.filter((p) => stats.get(p.id).meetings.some((m) => m.date >= weekAgo && m.date <= today)).length;
    let openTasks = 0;
    let overdueTasks = 0;
    active.forEach((p) => {
      openTasks += stats.get(p.id).open;
      overdueTasks += stats.get(p.id).overdue;
    });

    const attention = active
      .filter((p) => stats.get(p.id).health.level > 0)
      .sort((a, b) => stats.get(b.id).health.level - stats.get(a.id).health.level || (stats.get(b.id).daysSince ?? 999) - (stats.get(a.id).daysSince ?? 999));

    // 7 хоногийн хуанли: өнөөдрөөс 7 хоног
    const days = Array.from({ length: 7 }, (_, i) => U.addDays(today, i));
    const scheduled = active.filter((p) => stats.get(p.id).next);
    const missed = scheduled.filter((p) => stats.get(p.id).next < today).sort((a, b) => stats.get(a.id).next.localeCompare(stats.get(b.id).next));
    const byDay = new Map(days.map((d) => [d, scheduled.filter((p) => stats.get(p.id).next === d)]));
    const later = scheduled.filter((p) => stats.get(p.id).next > days[6]).length;

    const recent = S.data.meetings
      .slice()
      .sort((a, b) => `${b.date} ${b.time || ''} ${b.createdAt}`.localeCompare(`${a.date} ${a.time || ''} ${a.createdAt}`))
      .filter((m) => S.project(m.projectId))
      .slice(0, 6);

    const lastBackup = settings.lastBackupAt ? settings.lastBackupAt.slice(0, 10) : null;
    const backupAge = lastBackup ? U.diffDays(today, lastBackup) : null;
    const backupBanner =
      S.data.meetings.length > 0 && (backupAge === null || backupAge >= 7)
        ? `<div class="banner banner-warn">
            <span class="banner-icon">${ui.icon.alert}</span>
            <div class="banner-text"><strong>Нөөцөө татаж аваарай.</strong> ${
              backupAge === null ? 'Одоогоор нөөц татаагүй байна.' : `Сүүлд ${backupAge} хоногийн өмнө нөөцөлсөн.`
            } Тэмдэглэл зөвхөн энэ хөтөч дээр хадгалагддаг.</div>
            <button type="button" class="btn btn-sm" data-action="backup">Нөөц татах</button>
          </div>`
        : '';

    const stat = (icon, tone, num, label, href, extra) => `
      <${href ? `a href="${href}"` : 'div'} class="stat stat-${tone}">
        <span class="stat-icon">${ui.icon[icon]}</span>
        <span class="stat-body"><span class="stat-num">${num}${extra || ''}</span><span class="stat-label">${label}</span></span>
      </${href ? 'a' : 'div'}>`;

    const dayCol = (d) => {
      const list = byDay.get(d);
      const isToday = d === today;
      return `<div class="day ${isToday ? 'day-today' : ''} ${list.length ? '' : 'day-empty'}">
        <div class="day-head"><span class="day-wd">${isToday ? 'Өнөөдөр' : U.weekday(d)}</span><span class="day-num">${U.fmtShort(d)}</span></div>
        <div class="day-body">${list
          .map((p) => `<a class="day-item" href="#/p/${p.id}/meeting/new" title="${U.esc(p.name)} — уулзалт тэмдэглэх">${U.esc(p.name)}</a>`)
          .join('')}</div>
      </div>`;
    };

    root.innerHTML = `
      <div class="page-head">
        <div><p class="eyebrow">${U.fmtDateLong(today)}</p><h1>${hello}</h1></div>
      </div>
      ${backupBanner}
      <div class="stat-grid">
        ${stat('folder', 'accent', active.length, 'Идэвхтэй төсөл', '#/projects')}
        ${stat('users', 'teal', metThisWeek, 'Сүүлийн 7 хоногт уулзсан баг', null, `<small>/${active.length}</small>`)}
        ${stat('check', 'blue', openTasks, 'Нээлттэй даалгавар', '#/tasks?f=open')}
        ${stat('clock', overdueTasks ? 'bad' : 'neutral', overdueTasks, 'Хоцорсон даалгавар', '#/tasks?f=overdue')}
      </div>

      <section class="card">
        <div class="card-head">
          <h2><span class="h-icon">${ui.icon.calendar}</span>Товлосон уулзалтууд</h2>
          <span class="muted small">${later ? `Цааш ${later} уулзалт товлогдсон` : 'Дараагийн 7 хоног'}</span>
        </div>
        ${
          missed.length
            ? `<div class="missed-row"><span class="missed-label">Хоцорсон:</span>${missed
                .map((p) => `<a class="day-item day-item-bad" href="#/p/${p.id}/meeting/new">${U.esc(p.name)} <small>${U.fmtShort(stats.get(p.id).next)}</small></a>`)
                .join('')}</div>`
            : ''
        }
        ${
          days.some((d) => byDay.get(d).length)
            ? `<div class="week">${days.map(dayCol).join('')}</div>`
            : `<p class="muted pad">${
                scheduled.length
                  ? 'Ойрын 7 хоногт товлосон уулзалт алга.'
                  : 'Уулзалт тэмдэглэхдээ “Дараагийн уулзалт”-ын огноог оруулбал энд хуанли хэлбэрээр харагдана.'
              }</p>`
        }
      </section>

      <div class="two-col">
        <section class="card">
          <div class="card-head"><h2><span class="h-icon h-icon-warn">${ui.icon.alert}</span>Анхаарах төслүүд</h2><span class="count-pill">${attention.length}</span></div>
          ${
            attention.length
              ? `<ul class="list">${attention
                  .slice(0, 7)
                  .map((p) => {
                    const st = stats.get(p.id);
                    return `<li><a class="list-link" href="#/p/${p.id}">
                      <span class="sev sev-${st.health.level}"></span>
                      <span class="list-main"><strong class="clamp">${U.esc(p.name)}</strong><span class="muted">${U.esc(st.health.reasons.join(' · '))}</span></span>
                      ${ui.healthBadge(st.health)}</a></li>`;
                  })
                  .join('')}</ul>${attention.length > 7 ? `<a class="more-link" href="#/projects?sort=risk">Бүгдийг харах (${attention.length}) →</a>` : ''}`
              : `<div class="calm"><span class="calm-icon">${ui.icon.check}</span><p>Бүх идэвхтэй төсөл хэвийн явж байна.</p></div>`
          }
        </section>

        <section class="card">
          <div class="card-head"><h2><span class="h-icon">${ui.icon.note}</span>Сүүлийн уулзалтууд</h2></div>
          ${
            recent.length
              ? `<ul class="list">${recent
                  .map((m) => {
                    const p = S.project(m.projectId);
                    const given = S.data.tasks.filter((t) => t.meetingId === m.id).length;
                    const summary = (m.discussion || m.progressNote || m.blockers || '').split('\n')[0];
                    return `<li><a class="list-link" href="#/p/${p.id}#m-${m.id}">
                      <span class="date-chip"><b>${m.date.slice(8, 10)}</b><small>${m.date.slice(5, 7)}-р сар</small></span>
                      <span class="list-main"><strong class="clamp">${U.esc(p.name)}</strong><span class="muted clamp">${U.esc(summary || 'Тэмдэглэл бичээгүй')}</span></span>
                      <span class="list-side"><small>${given} даалгавар</small></span></a></li>`;
                  })
                  .join('')}</ul>`
              : `<div class="calm"><p class="muted">Одоогоор уулзалт тэмдэглээгүй байна. Зүүн талын “Уулзалт тэмдэглэх” товчоор эхэлнэ үү.</p></div>`
          }
        </section>
      </div>`;

    root.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (el && el.dataset.action === 'backup') App.backupNow();
    });
  };
})(window.App);
