/* Нэвтрэх дэлгэц, бүртгэлийн тохиргоо, сервер дээрх хуучин хувилбарууд */
(function (App) {
  'use strict';
  const U = App.util;
  const ui = App.ui;
  const C = App.cloud;
  const A = (App.account = {});

  const TITLES = { login: 'Нэвтрэх', signup: 'Бүртгэл үүсгэх', recover: 'Нууц үг сэргээх' };
  const SUBMIT = { login: 'Нэвтрэх', signup: 'Бүртгэл үүсгэх', recover: 'Сэргээх холбоос илгээх' };
  const BUSY = { login: 'Нэвтэрч байна…', signup: 'Үүсгэж байна…', recover: 'Илгээж байна…' };

  /** Нэвтрэх / бүртгүүлэх / нууц үг сэргээх маягт */
  function authForm(container, { onDone, heading = true } = {}) {
    let mode = 'login';
    let email = '';

    const draw = (notice) => {
      container.innerHTML = `
        <form class="auth-form" novalidate>
          ${heading ? `<h1>${TITLES[mode]}</h1>` : ''}
          ${
            mode === 'login'
              ? '<p class="muted">Тэмдэглэл таны бүртгэлд хадгалагдаж, утас, компьютер аль алинаас нээгдэнэ.</p>'
              : mode === 'signup'
              ? '<p class="muted">Энэ системийг ашиглах багшийн и-мэйл, нууц үгийг оруулна.</p>'
              : '<p class="muted">Бүртгэлтэй и-мэйл хаяг руу нууц үг солих холбоос илгээнэ.</p>'
          }
          ${notice ? `<div class="banner banner-ok" role="status">${notice}</div>` : ''}
          <label class="field"><span>И-мэйл</span>
            <input type="email" name="email" autocomplete="email" inputmode="email" required value="${U.esc(email)}"></label>
          ${
            mode === 'recover'
              ? ''
              : `<label class="field"><span>Нууц үг</span>
                  <input type="password" name="password" required minlength="${mode === 'signup' ? 8 : 1}"
                    autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}">
                  ${mode === 'signup' ? '<small class="muted">Дор хаяж 8 тэмдэгт</small>' : ''}</label>`
          }
          <p class="form-error" role="alert" hidden></p>
          <button type="submit" class="btn btn-primary btn-block">${SUBMIT[mode]}</button>
          <div class="auth-links">
            ${mode !== 'login' ? '<button type="button" class="link-btn" data-mode="login">Нэвтрэх рүү буцах</button>' : ''}
            ${mode === 'login' ? '<button type="button" class="link-btn" data-mode="recover">Нууц үгээ мартсан?</button>' : ''}
            ${mode === 'login' ? '<button type="button" class="link-btn" data-mode="signup">Бүртгэл үүсгэх</button>' : ''}
          </div>
        </form>`;
      const form = container.querySelector('form');
      const err = form.querySelector('.form-error');
      const showErr = (msg) => {
        err.textContent = msg;
        err.hidden = !msg;
      };
      form.querySelectorAll('input').forEach((i) => i.addEventListener('input', () => showErr('')));
      container.querySelectorAll('[data-mode]').forEach((b) =>
        b.addEventListener('click', () => {
          email = form.elements.namedItem('email').value.trim();
          mode = b.dataset.mode;
          draw();
          container.querySelector('input').focus();
        })
      );
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        email = form.elements.namedItem('email').value.trim();
        const pwEl = form.elements.namedItem('password');
        const pw = pwEl ? pwEl.value : '';
        if (!/^\S+@\S+\.\S+$/.test(email)) {
          showErr('И-мэйл хаягаа зөв оруулна уу.');
          form.elements.namedItem('email').focus();
          return;
        }
        if (mode !== 'recover' && !pw) {
          showErr('Нууц үгээ оруулна уу.');
          pwEl.focus();
          return;
        }
        if (mode === 'signup' && pw.length < 8) {
          showErr('Нууц үг дор хаяж 8 тэмдэгт байна.');
          pwEl.focus();
          return;
        }
        const btn = form.querySelector('[type="submit"]');
        btn.disabled = true;
        btn.textContent = BUSY[mode];
        try {
          if (mode === 'login') {
            await C.signIn(email, pw);
            if (onDone) onDone();
            return;
          }
          if (mode === 'signup') {
            const r = await C.signUp(email, pw);
            if (r.signedIn) {
              if (onDone) onDone();
              return;
            }
            mode = 'login';
            draw(`<strong>${U.esc(email)}</strong> хаяг руу баталгаажуулах захидал илгээлээ. Захидал дахь холбоос дээр дарахад энд автоматаар нэвтэрнэ.`);
            return;
          }
          await C.recover(email);
          mode = 'login';
          draw(`Нууц үг солих холбоосыг <strong>${U.esc(email)}</strong> хаяг руу илгээлээ (бүртгэлтэй бол). Ирсэн захидлаа шалгана уу.`);
        } catch (ex) {
          showErr(ex.message || 'Алдаа гарлаа. Дахин оролдоно уу.');
          btn.disabled = false;
          btn.textContent = SUBMIT[mode];
        }
      });
    };
    draw();
  }

  /** Апп-ын оронд харагдах нэвтрэх дэлгэц */
  A.renderGate = (root, kind) => {
    if (kind === 'loading') {
      root.innerHTML = `<div class="auth-wrap"><div class="auth-card card card-pad" role="status">
        <p class="auth-brand"><span class="brand-mark" aria-hidden="true">Т</span> Төслийн хяналт</p>
        <p>Өгөгдлөө серверээс татаж байна…</p></div></div>`;
      return;
    }
    root.innerHTML = `
      <div class="auth-wrap">
        <div class="auth-card card card-pad">
          <p class="auth-brand"><span class="brand-mark" aria-hidden="true">Т</span> Төслийн хяналт</p>
          <div data-auth></div>
        </div>
        <button type="button" class="link-btn auth-local" data-local>Нэвтрэхгүйгээр ашиглах — тэмдэглэл зөвхөн энэ хөтөч дээр хадгалагдана</button>
      </div>`;
    authForm(root.querySelector('[data-auth]'), { onDone: () => App.rerender() });
    root.querySelector('[data-local]').addEventListener('click', () => {
      C.useLocal();
      App.rerender();
    });
    const first = root.querySelector('input');
    if (first) first.focus();
  };

  /** Цонхонд нэвтрэх (нэвтрэхгүй ашиглаж байх үед) */
  A.openLogin = () => {
    ui.modal({
      title: 'Нэвтрэх',
      body: '<div data-auth></div>',
      onOpen: (el, close) =>
        authForm(el.querySelector('[data-auth]'), {
          heading: false,
          onDone: () => {
            close();
            App.rerender();
          },
        }),
    });
  };

  /** Нууц үг сэргээх холбоосоор орж ирэхэд */
  A.askNewPassword = () => {
    ui.modal({
      title: 'Шинэ нууц үг тохируулах',
      body: `<form class="auth-form" novalidate data-pw-form>
          <label class="field"><span>Шинэ нууц үг</span><input type="password" name="password" autocomplete="new-password" minlength="8" required>
            <small class="muted">Дор хаяж 8 тэмдэгт</small></label>
          <p class="form-error" role="alert" hidden></p>
          <button type="submit" class="btn btn-primary btn-block">Нууц үг хадгалах</button>
        </form>`,
      onOpen: (el, close) => {
        const form = el.querySelector('form');
        const err = form.querySelector('.form-error');
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const pw = form.elements.namedItem('password').value;
          if (pw.length < 8) {
            err.textContent = 'Нууц үг дор хаяж 8 тэмдэгт байна.';
            err.hidden = false;
            return;
          }
          const btn = form.querySelector('[type="submit"]');
          btn.disabled = true;
          try {
            await C.setPassword(pw);
            close();
            ui.toast('Нууц үг солигдлоо.');
          } catch (ex) {
            err.textContent = ex.message;
            err.hidden = false;
            btn.disabled = false;
          }
        });
      },
    });
  };

  /* ---------- Төлөвийн тайлбар ---------- */
  function ago(iso) {
    if (!iso) return '';
    const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
    if (mins < 1) return 'дөнгөж сая';
    if (mins < 60) return `${mins} мин өмнө`;
    if (iso.slice(0, 10) === U.today()) return new Date(iso).toTimeString().slice(0, 5);
    return U.fmtDate(iso.slice(0, 10));
  }

  A.statusInfo = () => {
    const st = C.status();
    switch (st.kind) {
      case 'synced':
        return { tone: 'ok', label: st.at ? `Хадгалагдсан · ${ago(st.at)}` : 'Хадгалагдсан', short: 'Хадгалагдсан' };
      case 'saving':
        return { tone: 'busy', label: 'Хадгалж байна…', short: 'Хадгалж байна…' };
      case 'offline':
        return { tone: 'warn', label: st.pending ? 'Сүлжээгүй — холбогдмогц илгээнэ' : 'Сүлжээгүй', short: 'Сүлжээгүй', action: 'retry' };
      case 'error':
        return { tone: 'bad', label: 'Сервер рүү хадгалж чадсангүй', short: 'Хадгалагдаагүй', detail: st.message, action: 'retry' };
      case 'conflict':
        return { tone: 'bad', label: 'Аль хувилбарыг авахаа сонгоно уу', short: 'Сонголт хүлээж байна', action: 'resolve' };
      default:
        return null;
    }
  };

  /** Хажуугийн цэсний доод хэсэг (нэвтэрсэн үед) */
  A.footHtml = () => {
    const s = A.statusInfo();
    if (!s) return '';
    const btn =
      s.action === 'retry'
        ? '<button type="button" class="link-btn" data-global="sync">Дахин оролдох</button>'
        : s.action === 'resolve'
        ? '<button type="button" class="link-btn" data-global="sync">Сонгох</button>'
        : '';
    return `
      <div class="backup-line sync-${s.tone}"><span class="dot"></span><span>${U.esc(s.label)}</span></div>
      ${s.detail ? `<p class="text-bad">${U.esc(s.detail)}</p>` : ''}
      ${btn}
      <p class="sync-email" title="${U.esc(C.email())}">${U.esc(C.email())}</p>`;
  };

  /* ---------- Тохиргооны хэсэг ---------- */
  A.settingsHtml = () => {
    if (!C.enabled) return '';
    if (!C.signedIn()) {
      return `
        <section class="card card-pad">
          <h2>Бүртгэл</h2>
          <p>Та нэвтрээгүй тул тэмдэглэл <strong>зөвхөн энэ хөтөч дээр</strong> хадгалагдаж байна. Нэвтэрвэл сервер дээр хадгалагдаж, өөр төхөөрөмжөөс нээгдэнэ.</p>
          <button type="button" class="btn btn-primary" data-acc="login">Нэвтрэх</button>
        </section>`;
    }
    const s = A.statusInfo() || { tone: 'ok', label: '' };
    return `
      <section class="card card-pad">
        <h2>Бүртгэл ба хадгалалт</h2>
        <div class="kv-list">
          <div><span class="muted">Нэвтэрсэн</span><strong>${U.esc(C.email())}</strong></div>
          <div><span class="muted">Төлөв</span><span class="backup-line sync-${s.tone}"><span class="dot"></span>${U.esc(s.label)}</span></div>
        </div>
        ${s.detail ? `<p class="text-bad small">${U.esc(s.detail)}</p>` : ''}
        <p class="muted small">Өөрчлөлт бүр автоматаар сервер (Supabase) рүү хадгалагдана. Сүлжээгүй үед энэ хөтөч дээр хадгалагдаж, холбогдмогц илгээгдэнэ.</p>
        <div class="inline-actions wrap">
          <button type="button" class="btn" data-acc="sync">Одоо шалгах</button>
          <button type="button" class="btn" data-acc="versions">Хуучин хувилбарууд</button>
          <span class="spacer"></span>
          <button type="button" class="btn btn-ghost" data-acc="logout">Гарах</button>
        </div>
      </section>`;
  };

  A.bindSettings = (root) => {
    root.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-acc]');
      if (!b) return;
      const act = b.dataset.acc;
      if (act === 'login') A.openLogin();
      else if (act === 'versions') A.openVersions();
      else if (act === 'logout') A.signOut();
      else if (act === 'sync') {
        b.disabled = true;
        await C.syncNow();
        b.disabled = false;
        const s = C.status();
        if (s.kind === 'synced') ui.toast('Сервертэй тохирч байна.');
        App.rerender();
      }
    });
  };

  A.openVersions = () => {
    ui.modal({
      title: 'Хуучин хувилбарууд',
      wide: true,
      body: '<p class="muted" data-v-body>Ачаалж байна…</p>',
      onOpen: async (el, close) => {
        const box = el.querySelector('[data-v-body]');
        let list;
        try {
          list = await C.listVersions();
        } catch (e) {
          box.outerHTML = `<p class="text-bad">${U.esc(e.message)}</p>`;
          return;
        }
        if (!list || !list.length) {
          box.outerHTML = '<p class="muted">Одоогоор хадгалагдсан хуучин хувилбар алга. Өөрчлөлт хийх явцад 15 минут тутамд, мөн төсөл, уулзалт устгах бүрт автоматаар хадгалагдана.</p>';
          return;
        }
        const cur = App.store.data;
        box.outerHTML = `
          <p class="muted small">Өгөгдлөө алдаатай өөрчилсөн, санамсаргүй устгасан бол өмнөх хувилбарыг сэргээнэ. Одоогийн хувилбар ч мөн энд хадгалагдана.<br>
            Одоо: ${U.esc(C.counts(cur))}</p>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Хэзээ</th><th>Төсөл</th><th>Уулзалт</th><th>Даалгавар</th><th></th></tr></thead>
            <tbody>${list
              .map((v) => {
                const d = new Date(v.created_at);
                const when = `${U.fmtDate(v.created_at.slice(0, 10))} ${d.toTimeString().slice(0, 5)}`;
                return `<tr><td>${U.esc(when)}</td><td>${v.projects}</td><td>${v.meetings}</td><td>${v.tasks}</td>
                  <td class="right"><button type="button" class="btn btn-sm" data-restore="${U.esc(v.id)}" data-when="${U.esc(when)}">Сэргээх</button></td></tr>`;
              })
              .join('')}</tbody></table></div>`;
        el.querySelectorAll('[data-restore]').forEach((b) =>
          b.addEventListener('click', async () => {
            close();
            const ok = await ui.confirm({
              title: 'Хувилбар сэргээх',
              message: `${b.dataset.when}-ийн хувилбараар одоогийн өгөгдлийг солих уу? Одоогийн хувилбар хуучин хувилбаруудын жагсаалтад хадгалагдана.`,
              confirmLabel: 'Сэргээх',
              danger: true,
            });
            if (!ok) return;
            try {
              await C.restoreVersion(b.dataset.restore);
              ui.toast('Хувилбарыг сэргээлээ.');
              location.hash = '#/';
            } catch (e) {
              ui.toast(e.message, 'error');
            }
          })
        );
      },
    });
  };

  A.signOut = () => {
    const pending = C.pending();
    ui.modal({
      title: 'Гарах',
      body: `<p>Энэ хөтчөөс гарах уу?</p>
        ${pending ? '<p class="text-bad">Сервер рүү илгээгдээгүй өөрчлөлт байна. Эхлээд “Одоо шалгах” дарж хадгална уу.</p>' : ''}
        <p class="muted small">Хамтран ашигладаг (сургуулийн) компьютер бол энэ хөтөч дээрх хуулбарыг устгаарай. Өгөгдөл тань сервер дээр хэвээр үлдэнэ.</p>`,
      actions: [
        { label: 'Болих' },
        {
          label: 'Гарах, хуулбарыг устгах',
          kind: 'danger-ghost',
          fn: () => {
            C.signOut({ wipe: true }).then(() => {
              location.hash = '#/';
              App.rerender();
            });
          },
        },
        {
          label: 'Гарах',
          kind: 'primary',
          fn: () => {
            C.signOut().then(() => {
              location.hash = '#/';
              App.rerender();
            });
          },
        },
      ],
    });
  };
})(window.App);
