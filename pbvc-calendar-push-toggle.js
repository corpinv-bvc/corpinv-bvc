/*
- Archivo: pbvc-calendar-push-toggle.js
- Version: 2026-12-22 (v2.5.0)
- Cambio clave: Blindaje contra re-renders tardios con MutationObserver,
- re-hidratacion tras pullFromCloud/pageshow y resincronizacion con
- PushManager sin alterar calendarNotes ni calendarUpdatedAt.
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
        'color:#fff;box-shadow:0 8px 24px rgba(0,0,0,.45);pointer-events:none;';
      document.body.appendChild(el);
    }
    el.style.background = isError ? '#991b1b' : '#065f46';
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.style.display = 'none'; }, 3000);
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

  function withTimeout(promise, ms) {
    return Promise.race([
      promise,
      new Promise(function (_, reject) {
        setTimeout(function () { reject(new Error('timeout')); }, ms);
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

  async function applyPushState(enable) {
    if (enable && 'Notification' in window && Notification.permission === 'default') {
      var perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        throw new Error('Permiso ' + perm + ' en el navegador.');
      }
    }

    if ('serviceWorker' in navigator) {
      try {
        var reg = await withTimeout(navigator.serviceWorker.ready, 2500);
        var sub = await withTimeout(reg.pushManager.getSubscription(), 2500);
        if (enable) {
          var vapid = window.PBVC_VAPID_PUBLIC_KEY || '';
          if (!sub && vapid && Notification.permission === 'granted') {
            sub = await withTimeout(
              reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(vapid)
              }),
              4000
            );
          }
        } else if (sub) {
          await withTimeout(sub.unsubscribe(), 2500);
        }
      } catch (_) {}
    }

    writeLocalFlag(enable);
    paintBtn(enable);

    if (typeof window.saveState === 'function') {
      try { window.saveState(); } catch (_) {}
    }
    if (typeof window.sbUser !== 'undefined' && window.sbUser && typeof window.pushToCloud === 'function') {
      try { await withTimeout(window.pushToCloud(true), 2500); } catch (_) {}
    }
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
      if (window.state && typeof window.state.calendarPushEnabled === 'boolean') {
        local = window.state.calendarPushEnabled;
      } else {
        return;
      }
    }

    if (window.state && typeof window.state === 'object') {
      window.state.calendarPushEnabled = local;
      window.state.pushEnabled = local;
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
    if (btn.dataset.pbvcBusy === '1' || (now - Number(btn.dataset.pbvcTs || 0)) < 400) {
      return;
    }
    btn.dataset.pbvcBusy = '1';
    btn.dataset.pbvcTs = String(now);

    var next = !currentVisualState(btn);
    writeLocalFlag(next);
    paintBtn(next);

    applyPushState(next)
      .then(function () {
        showNotice(next ? 'Alertas activadas.' : 'Alertas desactivadas. Fechas intactas.', false);
      })
      .catch(function (err) {
        var prev = !next;
        writeLocalFlag(prev);
        paintBtn(prev);
        showNotice(err && err.message ? err.message : 'No se pudo cambiar el estado.', true);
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
        hydrateFromLocal();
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
      hydrateFromLocal();
    });
  } else {
    wrapCloudPull();
    hydrateFromLocal();
  }

  window.addEventListener('pageshow', function () {
    wrapCloudPull();
    hydrateFromLocal();
  });
  window.addEventListener('focus', hydrateFromLocal);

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

  setTimeout(function () { wrapCloudPull(); hydrateFromLocal(); }, 600);
  setTimeout(hydrateFromLocal, 1800);
  setTimeout(hydrateFromLocal, 4000);
})();
