/* Google Form-ын хариултаас төсөл оруулах */
(function (App) {
  'use strict';
  const U = App.util;
  const S = App.store;
  const ui = App.ui;
  App.views = App.views || {};

  App.views.import = (root) => {
    let parsed = null; // { items }
    let selected = new Set();
    let q = '';
    const importedKeys = new Set(S.projects().map((p) => p.importKey).filter(Boolean));
    const keyOf = (it) => `${it.submittedAt}|${it.name}`;

    root.innerHTML = `
      <a class="back" href="#/projects">← Төслүүд</a>
      <div class="page-head"><div><h1>Excel-ээс төсөл оруулах</h1>
        <p class="muted">Google Form-ын хариултыг (Google Sheets → Файл → Татаж авах → .xlsx эсвэл .csv) оруулна.</p></div></div>
      <section class="card card-pad">
        <label class="drop" data-drop>
          <input type="file" accept=".xlsx,.csv,.tsv" data-file class="sr-only">
          <strong>Файл сонгох</strong>
          <span class="muted">эсвэл энд чирж оруулна (.xlsx, .csv)</span>
        </label>
        <p class="muted small">Файл зөвхөн таны хөтөч дотор уншигдана — хаашаа ч илгээгдэхгүй.</p>
        <p class="text-bad small" data-error hidden></p>
      </section>
      <div data-preview></div>`;

    const preview = root.querySelector('[data-preview]');
    const errEl = root.querySelector('[data-error]');

    const who = (it) =>
      it.students ? it.students : it.teacherName ? `${it.teacherName}${it.subject ? ` (${it.subject})` : ''}` : it.ideaBy || '';

    const renderPreview = () => {
      if (!parsed) return;
      const items = parsed.items;
      const nq = U.norm(q);
      const visible = items.filter((it) => !nq || U.norm(`${it.name} ${who(it)} ${it.solutionType} ${it.cls}`).includes(nq));
      const nSel = selected.size;
      preview.innerHTML = `
        <section class="card">
          <div class="card-head card-head-wrap">
            <h2>${items.length} хариулт олдлоо</h2>
            <div class="inline-actions">
              <button type="button" class="btn btn-sm" data-action="sel-software" title="Апп, вебсайт, систем гэх мэт програм хангамжийн шийдэлтэй төслүүдийг сонгоно">Апп/веб төслүүдийг сонгох</button>
              <button type="button" class="btn btn-sm" data-action="sel-all">Бүгдийг сонгох</button>
              <button type="button" class="btn btn-sm btn-ghost" data-action="sel-none">Сонголт арилгах</button>
            </div>
          </div>
          <div class="pad-x">
            <label class="field"><span class="sr-only">Хайх</span><input type="search" data-q placeholder="Төсөл, сурагч, багшийн нэрээр хайх" value="${U.esc(q)}"></label>
          </div>
          <div class="table-wrap"><table class="table table-select">
            <thead><tr><th class="col-check"><span class="sr-only">Сонгох</span></th><th>Төсөл</th><th>Шийдлийн төрөл</th><th class="hide-sm">Санаа гаргасан</th><th class="hide-sm">Анги</th></tr></thead>
            <tbody>${visible
              .map((it) => {
                const k = keyOf(it);
                const done = importedKeys.has(k);
                return `<tr class="${done ? 'row-disabled' : ''}">
                  <td class="col-check"><input type="checkbox" data-pick="${U.esc(k)}" ${selected.has(k) ? 'checked' : ''} ${done ? 'disabled' : ''} aria-label="${U.esc(it.name || 'Нэргүй')} сонгох"></td>
                  <td><strong>${U.esc(it.name || '(нэргүй)')}</strong>${done ? ' <span class="badge badge-neutral">Өмнө нь оруулсан</span>' : ''}
                    ${it.software ? ' <span class="badge badge-accent">Апп/веб</span>' : ''}
                    <div class="muted small clamp">${U.esc(it.problem)}</div></td>
                  <td class="small">${U.esc(it.solutionType)}</td>
                  <td class="hide-sm small">${U.esc(who(it))}</td>
                  <td class="hide-sm small">${U.esc(it.cls)}</td>
                </tr>`;
              })
              .join('')}</tbody>
          </table></div>
          <div class="form-actions pad">
            <span class="muted small">Нэргүй болон туршилтын мөрүүдийг сонголтоос хасаарай. Гишүүдийн нэрийг дараа нь засаж болно.</span>
            <span class="spacer"></span>
            <button type="button" class="btn btn-primary" data-action="do-import" ${nSel ? '' : 'disabled'}>${nSel ? `${nSel} төсөл нэмэх` : 'Төсөл сонгоно уу'}</button>
          </div>
        </section>`;
    };

    const handleFile = async (file) => {
      errEl.hidden = true;
      try {
        parsed = await App.xlsx.readFile(file);
        if (!parsed.items.length) throw new Error('Файлд хариулт олдсонгүй.');
        // Анхдагчаар: нэртэй, өмнө оруулаагүй мөрүүд
        selected = new Set(parsed.items.filter((it) => it.name && it.name.length > 2 && !importedKeys.has(keyOf(it))).map(keyOf));
        renderPreview();
      } catch (e) {
        parsed = null;
        preview.innerHTML = '';
        errEl.textContent = `Файлыг уншиж чадсангүй: ${e.message || e}. Google Sheets-ээс .xlsx эсвэл .csv хэлбэрээр дахин татаж үзнэ үү.`;
        errEl.hidden = false;
      }
    };

    const fileInput = root.querySelector('[data-file]');
    fileInput.addEventListener('change', () => fileInput.files[0] && handleFile(fileInput.files[0]));
    const drop = root.querySelector('[data-drop]');
    ['dragenter', 'dragover'].forEach((ev) =>
      drop.addEventListener(ev, (e) => {
        e.preventDefault();
        drop.classList.add('drop-over');
      })
    );
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('drop-over')));
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    });

    preview.addEventListener('input', (e) => {
      if (e.target.matches('[data-q]')) {
        q = e.target.value;
        const pos = e.target.selectionStart;
        renderPreview();
        const inp = preview.querySelector('[data-q]');
        inp.focus();
        inp.setSelectionRange(pos, pos);
      }
    });
    preview.addEventListener('change', (e) => {
      const k = e.target.dataset.pick;
      if (k === undefined) return;
      if (e.target.checked) selected.add(k);
      else selected.delete(k);
      const btn = preview.querySelector('[data-action="do-import"]');
      btn.disabled = !selected.size;
      btn.textContent = selected.size ? `${selected.size} төсөл нэмэх` : 'Төсөл сонгоно уу';
    });
    preview.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (!el || !parsed) return;
      const avail = parsed.items.filter((it) => !importedKeys.has(keyOf(it)));
      const act = el.dataset.action;
      if (act === 'sel-all') selected = new Set(avail.filter((it) => it.name).map(keyOf));
      else if (act === 'sel-none') selected = new Set();
      else if (act === 'sel-software') selected = new Set(avail.filter((it) => it.software && it.name).map(keyOf));
      else if (act === 'do-import') {
        const chosen = parsed.items.filter((it) => selected.has(keyOf(it)));
        const projects = chosen.map((it) => {
          const cls = it.cls || '';
          const members = App.xlsx.splitNames(it.students).map((name) => ({ id: U.uid(), name, cls, role: '' }));
          return {
            name: it.name || '(нэргүй төсөл)',
            importKey: keyOf(it),
            members,
            info: {
              direction: it.direction,
              solutionType: it.solutionType,
              problem: it.problem,
              solution: it.solution,
              audience: it.audience,
              novelty: it.novelty,
              how: it.how,
              goal: it.goal,
              ideaBy: it.ideaBy,
              teacherName: it.teacherName,
              subject: it.subject,
              studentsRaw: it.students,
              cls,
              fileLink: it.fileLink,
              submittedAt: it.submittedAt,
            },
          };
        });
        S.addProjects(projects);
        ui.toast(`${projects.length} төсөл нэмэгдлээ.`);
        location.hash = '#/projects';
        return;
      } else return;
      renderPreview();
    });
  };
})(window.App);
