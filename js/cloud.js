/* Supabase-тай синк: нэвтрэх, өөрчлөлтийг сервер рүү хадгалах, өөр төхөөрөмжийн өөрчлөлтийг татах.
 * Өгөгдөл энэ хөтчийн localStorage-д ч хуулбартай тул сүлжээгүй үед ажилласаар, холбогдмогц илгээнэ. */
(function (App) {
  'use strict';
  const cfg = App.config || {};
  const BASE = String(cfg.supabaseUrl || '').trim().replace(/\/+$/, '');
  const KEY = String(cfg.supabaseKey || '').trim();
  const enabled = !!(BASE && KEY);

  const AUTH_KEY = 'tusul:auth';
  const META_KEY = 'tusul:cloud:meta';
  const LOCAL_KEY = 'tusul:local-mode';

  const cloud = (App.cloud = { enabled });

  if (!enabled) {
    Object.assign(cloud, {
      signedIn: () => false,
      gate: () => null,
      changed: () => {},
      status: () => ({ kind: 'disabled' }),
      onStatus: () => {},
      start: () => Promise.resolve(),
    });
    return;
  }

  const read = (k) => {
    try {
      return JSON.parse(localStorage.getItem(k) || 'null');
    } catch (e) {
      return null;
    }
  };
  const write = (k, v) => {
    try {
      if (v == null) localStorage.removeItem(k);
      else localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {
      /* ignore */
    }
  };

  const session = () => read(AUTH_KEY);
  const setSession = (s) => write(AUTH_KEY, s);
  const meta = () => read(META_KEY) || {};
  const setMeta = (patch) => write(META_KEY, Object.assign(meta(), patch));
  const uid = () => {
    const s = session();
    return (s && s.user && s.user.id) || null;
  };
  const signedIn = () => {
    const s = session();
    return !!(s && s.access_token);
  };
  const localMode = () => !!read(LOCAL_KEY);

  function sessionFrom(json) {
    const now = Math.floor(Date.now() / 1000);
    return {
      access_token: json.access_token,
      refresh_token: json.refresh_token,
      expires_at: json.expires_at ? Number(json.expires_at) : now + Number(json.expires_in || 3600),
      user: json.user ? { id: json.user.id, email: json.user.email } : null,
    };
  }

  /* ---------- Төлөв ---------- */
  let phase = 'idle'; // idle | loading | saving | offline | error | conflict
  let errMsg = '';
  let seq = 0; // энэ табд хийсэн өөрчлөлтийн тоолуур
  let sentSeq = 0;
  let timer = null;
  let running = null;
  let retryMs = 0;
  let firstPending = false;
  const listeners = new Set();
  const notify = () => listeners.forEach((fn) => fn());
  const setPhase = (p, msg) => {
    phase = p;
    errMsg = msg || '';
    notify();
  };

  /* ---------- HTTP ---------- */
  const netError = (msg) => Object.assign(new Error(msg || 'Сүлжээнд холбогдож чадсангүй.'), { network: true });
  const authLost = () => Object.assign(new Error('Нэвтрэх хугацаа дууссан. Дахин нэвтэрнэ үү.'), { auth: true });

  function errText(json, status) {
    const raw = String((json && (json.error_description || json.msg || json.message || json.error)) || '');
    const r = raw.toLowerCase();
    const code = json && (json.code || json.error_code);
    if (status === 429 || r.includes('rate limit')) return 'Хэт олон оролдлого хийлээ. Хэдэн минут хүлээгээд дахин оролдоно уу.';
    if (r.includes('invalid login')) return 'И-мэйл эсвэл нууц үг буруу байна.';
    if (r.includes('email not confirmed')) return 'И-мэйл хаягаа баталгаажуулаагүй байна. Ирсэн захидал дахь холбоос дээр дарна уу.';
    if (r.includes('already registered') || r.includes('already been registered')) return 'Энэ и-мэйлээр бүртгэл үүссэн байна. Нэвтэрнэ үү.';
    if (r.includes('signups not allowed') || r.includes('signup') && r.includes('disabled')) return 'Шинэ бүртгэл хаалттай байна.';
    if (r.includes('password') && (r.includes('at least') || r.includes('weak') || r.includes('short') || r.includes('characters'))) {
      return 'Нууц үг хэт богино эсвэл сул байна. Дор хаяж 8 тэмдэгт оруулна уу.';
    }
    if (r.includes('same password') || r.includes('different from the old')) return 'Шинэ нууц үг хуучинтайгаа ижил байна.';
    if (r.includes('valid email') || r.includes('invalid email') || r.includes('email address') && r.includes('invalid')) return 'И-мэйл хаяг буруу бичигдсэн байна.';
    if (['PGRST202', 'PGRST205', '42P01', '42883'].includes(code)) {
      return 'Supabase дээр хүснэгт үүсээгүй байна. supabase/schema.sql файлыг SQL Editor дээр ажиллуулна уу.';
    }
    return raw ? `Серверийн алдаа: ${raw}` : `Сервертэй холбогдоход алдаа гарлаа (${status}).`;
  }

  async function request(path, { method = 'GET', body, token } = {}) {
    const headers = { apikey: KEY };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    let res;
    try {
      res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch (e) {
      throw netError();
    }
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch (e) {
      /* ignore */
    }
    return { res, json };
  }

  let refreshing = null;
  function refresh() {
    if (refreshing) return refreshing;
    refreshing = (async () => {
      const s = session();
      if (!s || !s.refresh_token) throw authLost();
      const { res, json } = await request('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } });
      if (res.ok && json && json.access_token) {
        const next = sessionFrom(json);
        if (!next.user) next.user = s.user;
        setSession(next);
        return;
      }
      const now = session();
      if (now && now.refresh_token !== s.refresh_token) return; // өөр таб шинэчилсэн
      if (res.status >= 500 || res.status === 429) throw netError('Сервер түр хариу өгөхгүй байна.');
      setSession(null);
      throw authLost();
    })().finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  async function accessToken() {
    const s = session();
    if (!s || !s.access_token) throw authLost();
    if (Number(s.expires_at || 0) - 60 > Date.now() / 1000) return s.access_token;
    await refresh();
    return session().access_token;
  }

  /** Нэвтэрсэн хэрэглэгчийн нэрийн өмнөөс REST дуудлага */
  async function api(path, opts = {}) {
    let { res, json } = await request(path, Object.assign({}, opts, { token: await accessToken() }));
    if (res.status === 401) {
      await refresh();
      ({ res, json } = await request(path, Object.assign({}, opts, { token: session().access_token })));
      if (res.status === 401) {
        setSession(null);
        throw authLost();
      }
    }
    if (!res.ok) throw Object.assign(new Error(errText(json, res.status)), { status: res.status, code: json && json.code });
    return json;
  }

  /** Нэвтрэлтийн (GoTrue) дуудлага */
  async function authCall(path, body) {
    const { res, json } = await request(path, { method: 'POST', body });
    if (!res.ok) throw Object.assign(new Error(errText(json, res.status)), { status: res.status });
    return json;
  }

  async function loadUser() {
    const s = session();
    if (s && s.user && s.user.id) return s.user.id;
    const json = await api('/auth/v1/user');
    const cur = session();
    if (!cur) throw authLost();
    cur.user = { id: json.id, email: json.email };
    setSession(cur);
    return json.id;
  }

  /* ---------- Өгөгдөл харьцуулах ---------- */
  function stable(v) {
    if (Array.isArray(v)) return `[${v.map((x) => (x === undefined ? 'null' : stable(x))).join(',')}]`;
    if (v && typeof v === 'object') {
      return `{${Object.keys(v)
        .filter((k) => v[k] !== undefined)
        .sort()
        .map((k) => `${JSON.stringify(k)}:${stable(v[k])}`)
        .join(',')}}`;
    }
    return JSON.stringify(v === undefined ? null : v);
  }
  const essence = (d) => {
    const s = Object.assign({}, (d && d.settings) || {});
    delete s.lastBackupAt;
    return stable({ p: (d && d.projects) || [], m: (d && d.meetings) || [], t: (d && d.tasks) || [], s });
  };
  const same = (a, b) => essence(a) === essence(b);
  const isEmpty = (d) => !d || (!(d.projects || []).length && !(d.meetings || []).length && !(d.tasks || []).length);
  const counts = (d) => `${(d.projects || []).length} төсөл · ${(d.meetings || []).length} уулзалт · ${(d.tasks || []).length} даалгавар`;
  cloud.counts = counts;

  /* ---------- Синк ---------- */
  function adopt(remote, me) {
    App.store.replaceData(remote.data);
    setMeta({ userId: me, rev: remote.rev, dirty: false, syncedAt: new Date().toISOString() });
    sentSeq = seq;
    setPhase('idle');
  }

  async function push() {
    const me = uid();
    const m = meta();
    const sendSeq = seq;
    setPhase('saving');
    const rev = await api('/rest/v1/rpc/save_state', { method: 'POST', body: { p_data: App.store.data, p_rev: m.rev || 0 } });
    if (rev == null || Number(rev) < 0) {
      // Өөр төхөөрөмж түрүүлж хадгалсан
      const rows = await api(`/rest/v1/app_state?select=rev,data,updated_at&user_id=eq.${me}`);
      return reconcile(rows[0] || null, me);
    }
    const stillDirty = seq !== sendSeq;
    setMeta({ userId: me, rev: Number(rev), dirty: stillDirty, syncedAt: new Date().toISOString() });
    sentSeq = sendSeq;
    retryMs = 0;
    setPhase('idle');
    if (stillDirty) schedule(800);
  }

  async function reconcile(remote, me) {
    const m = meta();
    const local = App.store.data;
    if (!remote) {
      if (isEmpty(local)) {
        setMeta({ userId: me, rev: 0, dirty: false, syncedAt: new Date().toISOString() });
        setPhase('idle');
        return;
      }
      setMeta({ userId: me, rev: 0, dirty: true });
      return push();
    }
    if (m.userId === me && remote.rev === m.rev) {
      if (m.dirty) return push();
      setPhase('idle');
      return;
    }
    if (same(local, remote.data)) {
      setMeta({ userId: me, rev: remote.rev, dirty: false, syncedAt: new Date().toISOString() });
      sentSeq = seq;
      setPhase('idle');
      return;
    }
    // Энэ хөтөч дээр илгээгээгүй өөрчлөлт байхгүй бол серверийнхийг шууд авна
    if ((m.userId === me && !m.dirty) || isEmpty(local)) {
      adopt(remote, me);
      return;
    }
    return askConflict(remote, me, m.userId === me ? 'conflict' : 'first');
  }

  function askConflict(remote, me, kind) {
    setPhase('conflict');
    const U = App.util;
    const at = remote.updated_at ? `${U.fmtDate(remote.updated_at.slice(0, 10))} ${new Date(remote.updated_at).toTimeString().slice(0, 5)}` : '';
    const intro =
      kind === 'first'
        ? 'Таны бүртгэлд сервер дээр өгөгдөл хадгалагдсан байна. Энэ хөтөч дээр бас өөр өгөгдөл байна.'
        : 'Энэ хөтөч дээрх сүүлийн өөрчлөлт сервер рүү очоогүй байхад өөр төхөөрөмж дээр өөрчлөлт хадгалагдсан байна.';
    return new Promise((resolve) => {
      let choice = null;
      App.ui.modal({
        title: kind === 'first' ? 'Аль өгөгдлийг ашиглах вэ?' : 'Хоёр төхөөрөмж дээр өөр өөрчлөлт байна',
        body: `<p>${U.esc(intro)}</p>
          <div class="choice-list">
            <div class="choice"><strong>Сервер дээр</strong><span>${U.esc(counts(remote.data))}</span>${at ? `<small class="muted">Хадгалсан: ${U.esc(at)}</small>` : ''}</div>
            <div class="choice"><strong>Энэ хөтөч дээр</strong><span>${U.esc(counts(App.store.data))}</span></div>
          </div>
          <p class="muted small">Аль нэгийг нь сонгоход нөгөө нь устахгүй — Тохиргоо → Хуучин хувилбарууд хэсэгт хадгалагдана.</p>`,
        actions: [
          { label: 'Энэ хөтчийнхийг хадгалах', fn: () => (choice = 'local') },
          { label: 'Сервер дээрхийг авах', kind: 'primary', fn: () => (choice = 'remote') },
        ],
        onClose: async () => {
          try {
            if (choice === 'remote') {
              if (!isEmpty(App.store.data)) await api('/rest/v1/rpc/snapshot_state', { method: 'POST', body: { p_data: App.store.data } });
              adopt(remote, me);
              App.ui.toast('Сервер дээрх өгөгдлийг ачааллаа.');
            } else if (choice === 'local') {
              await api('/rest/v1/rpc/snapshot_state', { method: 'POST', body: {} });
              setMeta({ userId: me, rev: remote.rev, dirty: true });
              await push();
              App.ui.toast('Энэ хөтчийн өгөгдлийг сервер дээр хадгаллаа.');
            } else {
              notify(); // шийдээгүй — төлөв "conflict" хэвээр
            }
          } catch (e) {
            onError(e);
          }
          resolve();
        },
      });
    });
  }

  async function fullSync() {
    const me = await loadUser();
    const m = meta();
    if (m.userId === me && m.rev) {
      const head = await api(`/rest/v1/app_state?select=rev&user_id=eq.${me}`);
      if (head[0] && head[0].rev === m.rev) {
        if (m.dirty) return push();
        setPhase('idle');
        return;
      }
    }
    const rows = await api(`/rest/v1/app_state?select=rev,data,updated_at&user_id=eq.${me}`);
    return reconcile(rows[0] || null, me);
  }

  /** Илгээх эсвэл татах ажлыг нэг нэгээр нь гүйцэтгэнэ */
  function run(interactive) {
    if (!signedIn()) return Promise.resolve();
    if (running) return running;
    if (phase === 'conflict' && !interactive) return Promise.resolve();
    const m = meta();
    const job = m.userId && m.userId === uid() && (m.dirty || seq !== sentSeq) && !interactive ? push : fullSync;
    running = job()
      .catch(onError)
      .finally(() => {
        running = null;
        if (firstPending) {
          firstPending = false;
        }
        notify();
        if (phase !== 'conflict' && signedIn() && meta().dirty && !timer && phase === 'idle') schedule(500);
      });
    return running;
  }

  function onError(e) {
    console.warn('[cloud]', e);
    if (e && e.auth) {
      setPhase('idle');
      App.ui.toast(e.message, 'error');
      return;
    }
    retryMs = Math.min(retryMs ? retryMs * 2 : 5000, 120000);
    if (e && e.network) setPhase('offline');
    else setPhase('error', (e && e.message) || 'Алдаа гарлаа.');
    if (meta().dirty) schedule(retryMs);
  }

  function schedule(ms) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      run(false);
    }, ms);
  }

  /* ---------- Нийтийн API ---------- */
  Object.assign(cloud, {
    signedIn,
    localMode,
    email: () => {
      const s = session();
      return (s && s.user && s.user.email) || '';
    },
    onStatus: (fn) => listeners.add(fn),

    /** Нэвтрэх дэлгэц харуулах эсэх: 'login' | 'loading' | null */
    gate() {
      if (!signedIn()) return localMode() ? null : 'login';
      if (firstPending && isEmpty(App.store.data)) return 'loading';
      return null;
    },

    status() {
      if (!signedIn()) return { kind: 'local' };
      const m = meta();
      if (phase === 'conflict') return { kind: 'conflict' };
      if (phase === 'offline') return { kind: 'offline', pending: !!m.dirty };
      if (phase === 'error') return { kind: 'error', message: errMsg };
      if (phase === 'saving' || timer || running || m.dirty) return { kind: 'saving' };
      return { kind: 'synced', at: m.syncedAt || null };
    },

    /** Store-д өөрчлөлт орох бүрт дуудагдана */
    changed() {
      if (!signedIn()) return;
      seq += 1;
      if (!meta().dirty) setMeta({ dirty: true });
      if (phase === 'conflict') {
        notify();
        return;
      }
      schedule(1200);
      notify();
    },

    /** Хүлээгдэж буй өөрчлөлтийг одоо илгээх / серверээс шалгах */
    syncNow() {
      clearTimeout(timer);
      timer = null;
      if (running) return running.then(() => run(true));
      return run(true);
    },

    pending: () => signedIn() && (!!meta().dirty || !!timer || !!running),

    async signIn(email, password) {
      const json = await authCall('/auth/v1/token?grant_type=password', { email, password });
      setSession(sessionFrom(json));
      write(LOCAL_KEY, null);
      firstPending = meta().userId !== uid();
      notify();
      run(true);
    },

    async signUp(email, password) {
      const json = await authCall(`/auth/v1/signup?redirect_to=${encodeURIComponent(location.origin + location.pathname)}`, { email, password });
      if (json && json.access_token) {
        setSession(sessionFrom(json));
        write(LOCAL_KEY, null);
        firstPending = true;
        notify();
        run(true);
        return { signedIn: true };
      }
      const user = (json && json.user) || json;
      if (user && Array.isArray(user.identities) && user.identities.length === 0) {
        throw new Error('Энэ и-мэйлээр бүртгэл үүссэн байна. Нэвтэрнэ үү.');
      }
      return { confirm: true };
    },

    recover: (email) => authCall(`/auth/v1/recover?redirect_to=${encodeURIComponent(location.origin + location.pathname)}`, { email }),

    setPassword: (password) => api('/auth/v1/user', { method: 'PUT', body: { password } }),

    async signOut({ wipe } = {}) {
      clearTimeout(timer);
      timer = null;
      const s = session();
      if (s) {
        request('/auth/v1/logout', { method: 'POST', token: s.access_token }).catch(() => {});
      }
      setSession(null);
      write(META_KEY, null);
      seq = 0;
      sentSeq = 0;
      if (wipe) {
        try {
          Object.keys(localStorage)
            .filter((k) => k.startsWith('tusul:draft:'))
            .forEach((k) => localStorage.removeItem(k));
        } catch (e) {
          /* ignore */
        }
        App.store.resetAll();
      }
      setPhase('idle');
    },

    useLocal() {
      write(LOCAL_KEY, true);
      notify();
    },

    listVersions: () => api('/rest/v1/rpc/list_versions', { method: 'POST', body: {} }),

    async restoreVersion(id) {
      const rows = await api(`/rest/v1/app_state_history?select=data&id=eq.${encodeURIComponent(id)}`);
      if (!rows || !rows[0]) throw new Error('Энэ хувилбар олдсонгүй.');
      await api('/rest/v1/rpc/snapshot_state', { method: 'POST', body: {} });
      App.store.replaceData(rows[0].data);
      cloud.changed();
      return cloud.syncNow();
    },

    /** app.js эхлэхэд дуудна */
    async start() {
      window.addEventListener('online', () => run(false));
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') run(false);
        else if (timer) {
          clearTimeout(timer);
          timer = null;
          run(false);
        }
      });
      setInterval(() => {
        if (document.visibilityState === 'visible' && !timer) run(false);
      }, 60000);
      window.addEventListener('beforeunload', (e) => {
        if (signedIn() && (timer || running)) {
          e.preventDefault();
          e.returnValue = '';
        }
      });
      window.addEventListener('storage', (e) => {
        if (e.key === AUTH_KEY || e.key === LOCAL_KEY) notify();
      });

      if (redirect) {
        if (redirect.error) {
          App.ui.toast(`Холбоос хүчингүй эсвэл хугацаа нь дууссан байна. ${redirect.error}`, 'error');
        } else if (redirect.tokens) {
          setSession(sessionFrom(redirect.tokens));
          write(LOCAL_KEY, null);
          try {
            await loadUser();
          } catch (e) {
            App.ui.toast('Нэвтэрч чадсангүй. Дахин оролдоно уу.', 'error');
          }
          if (redirect.type === 'recovery' && signedIn() && App.account) App.account.askNewPassword();
          else if (signedIn()) App.ui.toast('И-мэйл баталгаажлаа. Тавтай морил!');
        }
        redirect = null;
      }
      if (signedIn()) {
        firstPending = meta().userId !== uid();
        notify();
        await run(true);
      }
    },
  });

  /* И-мэйлийн холбоосоор буцаж ирэхэд (#access_token=...) чиглүүлэгчээс өмнө уншина */
  let redirect = null;
  (function parseRedirect() {
    const h = location.hash.replace(/^#/, '');
    if (!/(^|&)(access_token|error_description|error)=/.test(h)) return;
    const p = new URLSearchParams(h);
    redirect = {
      type: p.get('type'),
      error: p.get('error_description') || (p.get('access_token') ? null : p.get('error')),
      tokens: p.get('access_token')
        ? { access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_in: p.get('expires_in'), expires_at: p.get('expires_at') }
        : null,
    };
    history.replaceState(null, '', `${location.pathname}${location.search}#/`);
  })();
})(window.App);
