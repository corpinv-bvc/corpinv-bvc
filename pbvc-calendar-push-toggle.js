/*
- Archivo: pbvc-calendar-push-toggle.js
- Version: 2026-12-28 (v2.5.3)
- Cambio clave:
  1) Auto-registra ./sw.js con navigator.serviceWorker.register('./sw.js') si no existe
     registro en el dispositivo (evita el cuelgue infinito de serviceWorker.ready en movil).
  2) Lee window.PBVC_VAPID_PUBLIC_KEY || window.VAPID_PUBLIC_KEY.
  3) No oculta errores ni pinta ON falso si el dispositivo no tiene PushSubscription real.
  4) Verifica PushManager real en movil antes de mostrar ON (evita heredar ON de la PC).
  5) Amplia timeouts para SW movil (10s ready/register / 8s subscribe).
  6) Si existe window.savePushSubscription(sub), la invoca automaticamente al suscribir.
 */
(function () {
  var PUSH_FLAG_KEY = 'pbvc_calendar_push_enabled';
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
      if (sub && typeof window.savePushSubscription === 'function') {
        try { await withTimeout(window.savePushSubscription(sub), 4000); } catch (_) {}
      }
      if (!sub) {
        throw new Error('No se obtuvo una suscripción push válida en este dispositivo.');
      }
    } else if (sub) {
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
        // Sin registro aún en este dispositivo: intentar registrar silenciosamente para el próximo toque
        navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {});
        writeLocalFlag(false);
        paintBtn(false);
        return;
      }
      var sub = await withTimeout(reg.pushManager.getSubscription(), 2500);
      var hasRealSub = Boolean(sub);
      writeLocalFlag(hasRealSub);
      paintBtn(hasRealSub);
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
        showNotice(next ? 'Alertas activadas en este dispositivo.' : 'Alertas desactivadas. Fechas intactas.', false);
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
