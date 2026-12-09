/* Тохиргоо ба өгөгдлийн нөөц */
(function (App) {
  'use strict';
  const U = App.util;
  const S = App.store;
  const ui = App.ui;
  App.views = App.views || {};

  App.backupNow = () => {
    U.download(`tusul-noots-${U.today()}.json`, S.exportBackup(), 'application/json');
    ui.toast('Нөөц файл татагдлаа. Үүнийг Google Drive эсвэл флаш дээр хадгалаарай.');
    App.rerender();
  };

  function exportCsv(kind) {
    const stages = S.stages();
    let rows;
    let name;
    if (kind === 'projects') {
      name = 'tusul-hurangui';
      rows = [['Төсөл', 'Төлөв', 'Үе шат', 'Гишүүд', 'Анги', 'Уулзалтын тоо', 'Сүүлийн уулзалт', 'Дараагийн уулзалт', 'Нээлттэй даалгавар', 'Хоцорсон', 'Гүйцэтгэл %', 'Ахиц %', 'Байдал', 'Шалтгаан']];
      S.projects().forEach((p) => {
        const st = S.projectStats(p);
        rows.push([
          p.name,
          S.PROJECT_STATUS[p.status],
          stages[p.stage] || '',
          p.members.map((m) => m.name).join(', '),
          p.info.cls || '',
          st.count,
          st.last ? st.last.date : '',
          st.next || '',
          st.open,
          st.overdue,
          st.completion == null ? '' : Math.round(st.completion * 100),
          p.progress == null ? '' : p.progress,
          st.health.label,
          st.health.reasons.join('; '),
        ]);
      });
    } else if (kind === 'meetings') {
      name = 'uulzaltyn-burtgel';
      rows = [['Төсөл', 'Огноо', 'Цаг', 'Хэлбэр', 'Ирц', 'Танилцуулсан ахиц', 'Ярилцсан зүйл', 'Бэрхшээл', 'Өгсөн даалгавар', 'Дараагийн уулзалт', 'Үе шат', 'Ахиц %', 'Шалгуурын оноо']];
      S.data.meetings
        .slice()
        .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))
        .forEach((m) => {
          const p = S.project(m.projectId);
          if (!p) return;
          const ids = Object.keys(m.attendance || {});
          const given = S.data.tasks.filter((t) => t.meetingId === m.id).map((t) => `${t.title} (${S.assigneeName(p, t.assignee)})`);
          const total = m.scores ? S.CRITERIA.reduce((a, c) => a + (m.scores[c.key] || 0), 0) : '';
          rows.push([
            p.name,
            m.date,
            m.time || '',
            m.mode === 'online' ? 'Онлайн' : 'Танхимаар',
            ids.length ? `${ids.filter((id) => m.attendance[id]).length}/${ids.length}` : '',
            m.progressNote || '',
            m.discussion || '',
            m.blockers || '',
            given.join('\n'),
            m.nextDate || '',
            typeof m.stage === 'number' ? stages[m.stage] || '' : '',
            m.progressPct == null ? '' : m.progressPct,
            total,
          ]);
        });
    } else {
      name = 'daalgavruud';
      rows = [['Төсөл', 'Даалгавар', 'Хариуцагч', 'Өгсөн огноо', 'Хугацаа', 'Төлөв', 'Хоцорсон', 'Шилжсэн тоо', 'Түүх']];
      S.data.tasks.forEach((t) => {
        const p = S.project(t.projectId);
        if (!p) return;
        rows.push([
          p.name,
          t.title,
          S.assigneeName(p, t.assignee),
          S.taskOriginDate(t),
          t.due || '',
          { open: 'Нээлттэй', done: 'Хийсэн', cancelled: 'Цуцалсан' }[S.taskStatus(t)],
          S.isOverdue(t) ? 'Тийм' : '',
          S.carryCount(t),
          S.sortedHistory(t)
            .map((h) => `${h.date} ${S.OUTCOMES[h.outcome]}${h.note ? `: ${h.note}` : ''}`)
            .join('; '),
        ]);
      });
    }
    U.download(`${name}-${U.today()}.csv`, U.toCsv(rows), 'text/csv;charset=utf-8');
  }

  App.views.settings = (root) => {
    const s = S.settings();
    const d = S.data;
    const lastBackup = s.lastBackupAt ? `${U.fmtDate(s.lastBackupAt.slice(0, 10))} (${U.relDays(s.lastBackupAt.slice(0, 10))})` : 'Нөөц татаж аваагүй';

    const cloudOn = App.cloud.enabled && App.cloud.signedIn();
    root.innerHTML = `
      <div class="page-head"><h1>Тохиргоо</h1></div>
      ${App.account.settingsHtml()}
      <form class="stack" data-form novalidate>
        <section class="card card-pad">
          <h2>Ерөнхий</h2>
          <div class="form-grid">
            <label class="field"><span>Багшийн нэр</span><input name="teacherName" value="${U.esc(s.teacherName)}" placeholder="Тайлангийн толгойд гарна"></label>
            <label class="field"><span>Сургууль</span><input name="schoolName" value="${U.esc(s.schoolName)}"></label>
            <label class="field"><span>Уулзалтын давтамж (хоног)</span><input type="number" min="1" max="60" name="meetingIntervalDays" value="${U.esc(s.meetingIntervalDays)}">
              <small class="muted">Дараагийн уулзалтын огноог анхдагчаар ингэж тооцно.</small></label>
            <label class="field"><span>Анхааруулах хугацаа (хоног)</span><input type="number" min="1" max="90" name="staleDays" value="${U.esc(s.staleDays)}">
              <small class="muted">Энэ хугацаанд уулзаагүй багийг “Анхаарах”, хоёр дахин удвал “Эрсдэлтэй” гэж тэмдэглэнэ.</small></label>
            <label class="field field-full"><span>Төслийн үе шатууд (мөр бүрт нэг)</span>
              <textarea name="stages" rows="7">${U.esc(s.stages.join('\n'))}</textarea>
              <small class="muted">Дарааллыг өөрчилбөл одоогийн төслүүдийн үе шат дугаараараа хадгалагдана.</small></label>
          </div>
          <div class="form-actions"><span class="spacer"></span><button type="submit" class="btn btn-primary">Тохиргоо хадгалах</button></div>
        </section>
      </form>

      <section class="card card-pad">
        <h2>Өгөгдөл</h2>
        ${
          cloudOn
            ? '<p>Тэмдэглэл таны бүртгэлд сервер дээр хадгалагддаг. Нэмэлт хамгаалалт болгож сард нэг удаа нөөц файл татаж, Google Drive эсвэл флаш дээр хадгалж болно.</p>'
            : '<p>Бүх тэмдэглэл <strong>зөвхөн энэ хөтөч дээр</strong> хадгалагддаг бөгөөд интернэтэд илгээгддэггүй. Хөтчийн түүх, cookie цэвэрлэх эсвэл өөр компьютер ашиглахад алга болох тул долоо хоногт нэг удаа нөөцөө татаж авна уу.</p>'
        }
        <p class="muted small">Одоо: ${d.projects.length} төсөл · ${d.meetings.length} уулзалт · ${d.tasks.length} даалгавар. Сүүлийн нөөц: ${U.esc(lastBackup)}</p>
        <div class="inline-actions wrap">
          <button type="button" class="btn btn-primary" data-action="backup">Нөөц татах (.json)</button>
          <label class="btn"><input type="file" accept=".json,application/json" class="sr-only" data-restore>Нөөцөөс сэргээх</label>
        </div>
        <h3>Excel-ээр гаргах</h3>
        <div class="inline-actions wrap">
          <button type="button" class="btn" data-action="csv" data-kind="projects">Төслийн хураангуй</button>
          <button type="button" class="btn" data-action="csv" data-kind="meetings">Уулзалтын бүртгэл</button>
          <button type="button" class="btn" data-action="csv" data-kind="tasks">Даалгаврын жагсаалт</button>
        </div>
        <h3>Устгах</h3>
        <button type="button" class="btn btn-danger-ghost" data-action="reset">Бүх өгөгдлийг устгах</button>
      </section>`;

    App.account.bindSettings(root);
    const form = root.querySelector('[data-form]');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const F = (n) => form.elements.namedItem(n);
      const stages = F('stages')
        .value.split('\n')
        .map((x) => x.trim())
        .filter(Boolean);
      S.updateSettings({
        teacherName: F('teacherName').value.trim(),
        schoolName: F('schoolName').value.trim(),
        meetingIntervalDays: Math.max(1, Number(F('meetingIntervalDays').value) || 7),
        staleDays: Math.max(1, Number(F('staleDays').value) || 14),
        stages: stages.length ? stages : S.DEFAULT_STAGES.slice(),
      });
      // Үе шат цөөрсөн бол төслүүдийн үе шатыг хязгаарлана
      const max = S.stages().length - 1;
      S.projects().forEach((p) => {
        if (p.stage > max) S.updateProject(p.id, { stage: max });
      });
      ui.toast('Тохиргоо хадгалагдлаа.');
      App.rerender();
    });

    root.addEventListener('click', async (e) => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const act = el.dataset.action;
      if (act === 'backup') App.backupNow();
      else if (act === 'csv') exportCsv(el.dataset.kind);
      else if (act === 'reset') {
        const ok = await ui.confirm({
          title: 'Бүх өгөгдлийг устгах',
          message: `${d.projects.length} төсөл, ${d.meetings.length} уулзалт, ${d.tasks.length} даалгаврыг бүрмөсөн устгах уу? Эхлээд нөөц татаж авахыг зөвлөж байна.`,
          confirmLabel: 'Бүгдийг устгах',
          danger: true,
        });
        if (ok) {
          S.resetAll();
          ui.toast('Бүх өгөгдөл устгагдлаа.');
          location.hash = '#/';
        }
      }
    });

    root.querySelector('[data-restore]').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      let obj;
      try {
        obj = JSON.parse(await file.text());
        if (!Array.isArray(obj.projects) || !Array.isArray(obj.meetings) || !Array.isArray(obj.tasks)) throw new Error();
      } catch (err) {
        ui.toast('Энэ файл “Төслийн хяналт”-ын нөөц биш байна. Татаж авсан .json файлаа сонгоно уу.', 'error');
        return;
      }
      const ok = await ui.confirm({
        title: 'Нөөцөөс сэргээх',
        message: `Нөөцөд ${obj.projects.length} төсөл, ${obj.meetings.length} уулзалт, ${obj.tasks.length} даалгавар байна. Одоогийн өгөгдлийг (${d.projects.length} төсөл, ${d.meetings.length} уулзалт) бүхэлд нь солих уу?`,
        confirmLabel: 'Нөөцөөр солих',
        danger: true,
      });
      if (!ok) return;
      try {
        S.importBackup(obj);
        ui.toast('Нөөцөөс амжилттай сэргээлээ.');
        location.hash = '#/';
      } catch (err) {
        ui.toast(err.message || 'Сэргээж чадсангүй.', 'error');
      }
    });
  };
})(window.App);
