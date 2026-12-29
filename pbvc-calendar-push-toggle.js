/*
- Archivo: pbvc-calendar-push-toggle.js
- Version: 2026-12-28 (v2.5.4)
- Cambio clave:
  1) Guarda automaticamente el PushSubscription (user_id, endpoint, p256dh, auth, updated_at)
     de CADA dispositivo en public.push_subscriptions (PC y movil por separado).
  2) Al cargar la app con sesion iniciada, si el dispositivo ya tiene suscripcion local,
     la sincroniza automaticamente con Supabase (sin tener que apagar/encender la campana).
  3) Al desactivar la campana en un dispositivo, solo elimina ese endpoint (sin tocar la PC).
  4) Auto-registra ./sw.js si no existe registro en el dispositivo.
  5) Lee window.PBVC_VAPID_PUBLIC_KEY || window.VAPID_PUBLIC_KEY y expone window.savePushSubscription.
 */
(function () {
  var PUSH_FLAG_KEY = 'pbvc_calendar_push_enabled';
  var PUSH_SYNCED_PREFIX = 'pbvc_push_synced_';
  var BTN_ID = 'btn-cal-notify';

  function getBtn() {
    return document.getElementById(BTN_ID);
  }

  function showNotice(msg, isError) {
    if (typeof window.showToast === 'function') {
      try {
        window.showToast(msg, isError ? 'error' : undefined);
        return;
      } catch (_) {}
    }
    var el = document.getElementById('pbvc-push-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'pbvc-push-toast';
      el.style.cssText =
        'position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:99999;' +
        'max-width:92vw;padding:10px 14px;border-radius:10px;font-size:12px;font-weight:700;' +
        'color:#fff;box-shadow:0 8px 24px rgba(0,0,0,.45);pointer-events:none;text-align:center;';
      document.body.appendChild(el);
    }
    el.style.background = isError ? '#991b1b' : '#065f46';
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.style.display = 'none'; }, 4200);
  }

  function readLocalFlag() {
    try {
      var v = localStorage.getItem(PUSH_FLAG_KEY);
      if (v === '1') return true;
      if (v === '0') return false;
    } catch (_) {}
    return null;
  }

  function writeLocalFlag(enabled) {
    var val = Boolean(enabled);
    try {
      localStorage.setItem(PUSH_FLAG_KEY, val ? '1' : '0');
    } catch (_) {}
    if (window.state && typeof window.state === 'object') {
      window.state.calendarPushEnabled = val;
      window.state.pushEnabled = val;
    }
  }

  function paintBtn(enabled) {
    var btn = getBtn();
    if (!btn) return;
    var on = Boolean(enabled);
    btn.dataset.pushEnabled = on ? '1' : '0';
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.textContent = on ? '🔔 ON' : '🔕 OFF';
    btn.classList.toggle('ring-emerald-500/50', on);
    btn.classList.toggle('bg-emerald-500/20', on);
    btn.classList.toggle('text-emerald-300', on);
    btn.classList.toggle('ring-slate-600', !on);
    btn.classList.toggle('bg-slate-800', !on);
    btn.classList.toggle('text-slate-300', !on);
  }

  function withTimeout(promise, ms, label) {
    return Promise.race([
      promise,
      new Promise(function (_, reject) {
        setTimeout(function () {
          reject(new Error(label || 'Tiempo agotado al conectar con el servicio push.'));
        }, ms);
      })
    ]);
  }

  function urlBase64ToUint8Array(base64String) {
    var padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    var base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    var rawData = atob(base64);
    var outputArray = new Uint8Array(rawData.length);
    for (var i = 0; i < rawData.length; i++) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  function getVapidKey() {
    return String(window.PBVC_VAPID_PUBLIC_KEY || window.VAPID_PUBLIC_KEY || '').trim();
  }

  function getSbAuth() {
    var cfg = null;
    if (typeof window.getSbConfig === 'function') {
      try { cfg = window.getSbConfig(); } catch (_) {}
    }
    var url = (cfg && cfg.url) || window.DEFAULT_SUPABASE_URL || '';
    var key = (cfg && cfg.key) || window.DEFAULT_SUPABASE_ANON_KEY || '';
    var token = window.sbToken || '';
    var userId = (window.sbUser && window.sbUser.id) || '';
    return { url: String(url).replace(/\/+$/, ''), key: String(key), token: String(token), userId: String(userId) };
  }

  function syncCacheKey(userId, endpoint) {
    var shortEnd = String(endpoint || '').slice(-32);
    return PUSH_SYNCED_PREFIX + userId + '_' + shortEnd;
  }

  function extractSubPayload(sub) {
    if (!sub || typeof sub.toJSON !== 'function') return null;
    var j = sub.toJSON();
    if (!j || !j.endpoint || !j.keys || !j.keys.p256dh || !j.keys.auth) return null;
    return {
      endpoint: String(j.endpoint),
      p256dh: String(j.keys.p256dh),
      auth: String(j.keys.auth)
    };
  }

  async function savePushSubscriptionToSupabase(sub, force) {
    var payload = extractSubPayload(sub);
    if (!payload) return { skipped: true, reason: 'invalid_sub' };

    var auth = getSbAuth();
    if (!auth.url || !auth.key || !auth.token || !auth.userId) {
      return { skipped: true, reason: 'no_session' };
    }

    var ck = syncCacheKey(auth.userId, payload.endpoint);
    if (!force) {
      try {
        if (sessionStorage.getItem(ck) === '1') return { skipped: true, reason: 'already_synced' };
      } catch (_) {}
    }

    var headers = {
      'Content-Type': 'application/json',
      apikey: auth.key,
      Authorization: 'Bearer ' + auth.token,
      Prefer: 'resolution=merge-duplicates,return=minimal'
    };
    var row = {
      user_id: auth.userId,
      endpoint: payload.endpoint,
      p256dh: payload.p256dh,
      auth: payload.auth,
      updated_at: new Date().toISOString()
    };

    var res = await withTimeout(
      fetch(auth.url + '/rest/v1/push_subscriptions?on_conflict=endpoint', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(row)
      }),
      6000,
      'No se pudo guardar este dispositivo en Supabase.'
    );

    // Fallback si endpoint no tiene constraint UNIQUE en Postgres
    if (!res.ok && (res.status === 400 || res.status === 409)) {
      var qUrl = auth.url + '/rest/v1/push_subscriptions?select=id&user_id=eq.' +
        encodeURIComponent(auth.userId) + '&endpoint=eq.' + encodeURIComponent(payload.endpoint) + '&limit=1';
      var getRes = await withTimeout(
        fetch(qUrl, {
          method: 'GET',
          headers: { apikey: auth.key, Authorization: 'Bearer ' + auth.token }
        }),
        5000,
        'No se pudo consultar push_subscriptions.'
      );
      var rows = getRes.ok ? await getRes.json().catch(function () { return []; }) : [];
      if (Array.isArray(rows) && rows.length > 0 && rows[0].id) {
        res = await withTimeout(
          fetch(auth.url + '/rest/v1/push_subscriptions?id=eq.' + encodeURIComponent(rows[0].id), {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              apikey: auth.key,
              Authorization: 'Bearer ' + auth.token,
              Prefer: 'return=minimal'
            },
            body: JSON.stringify({
              p256dh: payload.p256dh,
              auth: payload.auth,
              updated_at: row.updated_at
            })
          }),
          6000,
          'No se pudo actualizar este dispositivo en Supabase.'
        );
      } else {
        res = await withTimeout(
          fetch(auth.url + '/rest/v1/push_subscriptions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              apikey: auth.key,
              Authorization: 'Bearer ' + auth.token,
              Prefer: 'return=minimal'
            },
            body: JSON.stringify(row)
          }),
          6000,
          'No se pudo registrar este dispositivo en Supabase.'
        );
      }
    }

    if (!res.ok) {
      var errTxt = '';
      try { errTxt = await res.text(); } catch (_) {}
      throw new Error('Error al guardar dispositivo (' + res.status + ')' + (errTxt ? ': ' + errTxt.slice(0, 80) : ''));
    }

    try { sessionStorage.setItem(ck, '1'); } catch (_) {}
    return { ok: true };
  }

  async function removePushSubscriptionFromSupabase(endpoint) {
    if (!endpoint) return;
    var auth = getSbAuth();
    if (!auth.url || !auth.key || !auth.token || !auth.userId) return;
    var ck = syncCacheKey(auth.userId, endpoint);
    try { sessionStorage.removeItem(ck); } catch (_) {}
    try {
      await withTimeout(
        fetch(
          auth.url + '/rest/v1/push_subscriptions?user_id=eq.' +
            encodeURIComponent(auth.userId) + '&endpoint=eq.' + encodeURIComponent(endpoint),
          {
            method: 'DELETE',
            headers: { apikey: auth.key, Authorization: 'Bearer ' + auth.token }
          }
        ),
        5000,
        'timeout'
      );
    } catch (_) {}
  }

  window.savePushSubscription = function (sub) {
    return savePushSubscriptionToSupabase(sub, true);
  };

  async function waitForActiveWorker(reg) {
    if (!reg) return null;
    if (reg.active && reg.active.state === 'activated') return reg;
    var worker = reg.installing || reg.waiting || reg.active;
    if (!worker) return reg;
    await new Promise(function (resolve) {
      var done = false;
      function finish() {
        if (done) return;
        done = true;
        resolve();
      }
      if (worker.state === 'activated' || worker.state === 'redundant') {
        finish();
        return;
      }
      worker.addEventListener('statechange', function () {
        if (worker.state === 'activated' || worker.state === 'redundant') {
          finish();
        }
      });
      setTimeout(finish, 8000);
    });
    return reg;
  }

  async function ensureServiceWorker() {
    if (!('serviceWorker' in navigator)) {
      throw new Error('Service Worker no está disponible en este navegador.');
    }
    var reg = null;
    try {
      reg = (await navigator.serviceWorker.getRegistration('./sw.js')) ||
            (await navigator.serviceWorker.getRegistration());
    } catch (_) {}

    if (!reg) {
      try {
        reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      } catch (e1) {
        try {
          reg = await navigator.serviceWorker.register('./sw.js');
        } catch (e2) {
          throw new Error('No se pudo registrar sw.js: ' + (e2 && e2.message ? e2.message : 'verifica que sw.js exista.'));
        }
      }
    }

    await waitForActiveWorker(reg);
    try {
      var readyReg = await withTimeout(navigator.serviceWorker.ready, 5000, 'timeout');
      if (readyReg) reg = readyReg;
    } catch (_) {}
    if (!reg || !reg.pushManager) {
      throw new Error('Service Worker no respondió en este dispositivo.');
    }
    return reg;
  }

  async function applyPushState(enable) {
    if (!('Notification' in window)) {
      throw new Error('Este navegador no soporta notificaciones push.');
    }
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      throw new Error('En iPhone instala la app en pantalla de inicio para recibir push.');
    }

    if (enable) {
      if (Notification.permission === 'denied') {
        throw new Error('Notificaciones bloqueadas en el navegador. Actívalas en Ajustes.');
      }
      if (Notification.permission === 'default') {
        var perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          throw new Error('Permiso ' + perm + ' en el navegador.');
        }
      }
    }

    var reg = await withTimeout(
      ensureServiceWorker(),
      10000,
      'Service Worker no respondió en este dispositivo.'
    );
    var sub = await withTimeout(reg.pushManager.getSubscription(), 4000, 'No se pudo leer la suscripción push.');

    if (enable) {
      var vapid = getVapidKey();
      if (!sub) {
        if (!vapid) {
          throw new Error('Falta la clave pública VAPID en la página.');
        }
        sub = await withTimeout(
          reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapid)
          }),
          8000,
          'No se pudo registrar la suscripción push en este teléfono.'
        );
      }
      if (!sub) {
        throw new Error('No se obtuvo una suscripción push válida en este dispositivo.');
      }
      var saved = await savePushSubscriptionToSupabase(sub, true);
      if (saved && saved.skipped && saved.reason === 'no_session') {
        throw new Error('Inicia sesión para vincular este dispositivo a tu cuenta.');
      }
    } else if (sub) {
      var oldEndpoint = '';
      try { oldEndpoint = sub.endpoint || ''; } catch (_) {}
      await removePushSubscriptionFromSupabase(oldEndpoint);
      try { await withTimeout(sub.unsubscribe(), 4000); } catch (_) {}
    }

    writeLocalFlag(enable);
    paintBtn(enable);

    if (typeof window.saveState === 'function') {
      try { window.saveState(); } catch (_) {}
    }
    if (typeof window.sbUser !== 'undefined' && window.sbUser && typeof window.pushToCloud === 'function') {
      try { await withTimeout(window.pushToCloud(true), 3000); } catch (_) {}
    }
  }

  async function verifyDeviceSubscription() {
    var btn = getBtn();
    if (!btn || btn.dataset.pbvcBusy === '1') return;
    if (!('Notification' in window) || Notification.permission !== 'granted') {
      writeLocalFlag(false);
      paintBtn(false);
      return;
    }
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      writeLocalFlag(false);
      paintBtn(false);
      return;
    }
    try {
      var reg = (await navigator.serviceWorker.getRegistration('./sw.js')) ||
                (await navigator.serviceWorker.getRegistration());
      if (!reg) {
        navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {});
        writeLocalFlag(false);
        paintBtn(false);
        return;
      }
      var sub = await withTimeout(reg.pushManager.getSubscription(), 2500);
      var hasRealSub = Boolean(sub);
      writeLocalFlag(hasRealSub);
      paintBtn(hasRealSub);
      if (hasRealSub) {
        savePushSubscriptionToSupabase(sub, false).catch(function () {});
      }
    } catch (_) {}
  }

  function currentVisualState(btn) {
    var local = readLocalFlag();
    if (local !== null) return local;
    if (btn && btn.dataset.pushEnabled === '1') return true;
    if (btn && btn.dataset.pushEnabled === '0') return false;
    return /on/i.test((btn && btn.textContent) || '');
  }

  function hydrateFromLocal() {
    var btn = getBtn();
    if (!btn || btn.dataset.pbvcBusy === '1') return;
    var local = readLocalFlag();
    if (local === null) {
      verifyDeviceSubscription();
      return;
    }
    var expectedText = local ? '🔔 ON' : '🔕 OFF';
    if (btn.dataset.pushEnabled !== (local ? '1' : '0') || btn.textContent !== expectedText) {
      paintBtn(local);
    }
  }

  function handleToggle(e) {
    var btn = getBtn();
    if (!btn) return;
    if (e.target !== btn && !btn.contains(e.target)) return;

    e.preventDefault();
    e.stopPropagation();
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();

    var now = Date.now();
    if (btn.dataset.pbvcBusy === '1' || (now - Number(btn.dataset.pbvcTs || 0)) < 500) {
      return;
    }
    btn.dataset.pbvcBusy = '1';
    btn.dataset.pbvcTs = String(now);

    var prev = currentVisualState(btn);
    var next = !prev;

    applyPushState(next)
      .then(function () {
        showNotice(next ? 'Alertas activadas y guardadas en Supabase.' : 'Alertas desactivadas en este dispositivo.', false);
      })
      .catch(function (err) {
        writeLocalFlag(prev);
        paintBtn(prev);
        showNotice(err && err.message ? err.message : 'No se pudo activar push en este dispositivo.', true);
      })
      .finally(function () {
        delete btn.dataset.pbvcBusy;
      });
  }

  function wrapCloudPull() {
    if (typeof window.pullFromCloud === 'function' && !window.pullFromCloud._pbvcWrapped) {
      var orig = window.pullFromCloud;
      var wrapped = async function () {
        var res = await orig.apply(this, arguments);
        verifyDeviceSubscription();
        return res;
      };
      wrapped._pbvcWrapped = true;
      window.pullFromCloud = wrapped;
    }
  }

  document.addEventListener('click', handleToggle, true);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      wrapCloudPull();
      verifyDeviceSubscription();
    });
  } else {
    wrapCloudPull();
    verifyDeviceSubscription();
  }

  window.addEventListener('pageshow', function () {
    wrapCloudPull();
    verifyDeviceSubscription();
  });
  window.addEventListener('focus', verifyDeviceSubscription);

  var obs = new MutationObserver(function () {
    var btn = getBtn();
    if (!btn || btn.dataset.pbvcBusy === '1') return;
    var local = readLocalFlag();
    if (local === null) return;
    var expected = local ? '🔔 ON' : '🔕 OFF';
    if (btn.textContent !== expected || btn.dataset.pushEnabled !== (local ? '1' : '0')) {
      hydrateFromLocal();
    }
  });
  obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  setTimeout(function () { wrapCloudPull(); verifyDeviceSubscription(); }, 900);
  setTimeout(verifyDeviceSubscription, 3000);
})();
