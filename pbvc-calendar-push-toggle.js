/*
- Archivo: pbvc-calendar-push-toggle.js
- Version: 2026-12-22 (v2.3.0)
- Cambio clave: Mantiene el estado ON tras refrescar/sincronizar sin borrar
- calendarNotes ni calendarUpdatedAt, y mejora la respuesta tactil en movil
- sobre #btn-cal-notify.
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

  function readSavedFlag() {
    try {
      var v = localStorage.getItem(PUSH_FLAG_KEY);
      if (v === '1') return true;
      if (v === '0') return false;
    } catch (_) {}
    if (window.state && typeof window.state.calendarPushEnabled === 'boolean') {
      return window.state.calendarPushEnabled;
    }
    return null;
  }

  function writeFlagOnly(enabled) {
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

  async function applyPushState(enable) {
    if (enable && 'Notification' in window && Notification.permission === 'default') {
      var perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        throw new Error('Permiso ' + perm + ' en el navegador.');
      }
    }

    if ('serviceWorker' in navigator) {
      try {
        var reg = await withTimeout(navigator.serviceWorker.ready, 2000);
        var sub = await withTimeout(reg.pushManager.getSubscription(), 2000);
        if (!enable && sub) {
          await withTimeout(sub.unsubscribe(), 2000);
        }
      } catch (_) {}
    }

    writeFlagOnly(enable);
    paintBtn(enable);

    if (typeof window.saveState === 'function') {
      try { window.saveState(); } catch (_) {}
    }
    if (typeof window.sbUser !== 'undefined' && window.sbUser && typeof window.pushToCloud === 'function') {
      try { await withTimeout(window.pushToCloud(true), 2500); } catch (_) {}
    }
  }

  function currentVisualState(btn) {
    if (btn && btn.dataset.pushEnabled === '1') return true;
    if (btn && btn.dataset.pushEnabled === '0') return false;
    var saved = readSavedFlag();
    if (saved !== null) return saved;
    return /on/i.test((btn && btn.textContent) || '');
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
    // Pintado optimista inmediato para que el movil no se sienta muerto
    writeFlagOnly(next);
    paintBtn(next);

    applyPushState(next)
      .then(function () {
        showNotice(next ? 'Alertas activadas.' : 'Alertas desactivadas. Fechas intactas.', false);
      })
      .catch(function (err) {
        var prev = !next;
        writeFlagOnly(prev);
        paintBtn(prev);
        showNotice(err && err.message ? err.message : 'No se pudo cambiar el estado.', true);
      })
      .finally(function () {
        delete btn.dataset.pbvcBusy;
      });
  }

  function syncFromStorage() {
    var saved = readSavedFlag();
    if (saved === null) return;
    writeFlagOnly(saved);
    paintBtn(saved);
  }

  // Delegacion en document para sobrevivir re-renders del sidebar en PC y movil
  document.addEventListener('click', handleToggle, true);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncFromStorage);
  } else {
    syncFromStorage();
  }
  window.addEventListener('pageshow', syncFromStorage);
  window.addEventListener('focus', syncFromStorage);

  // Reaplica el estado guardado si el calendario se redibuja tras pullFromCloud
  setInterval(function () {
    var btn = getBtn();
    if (!btn || btn.dataset.pbvcBusy === '1') return;
    var saved = readSavedFlag();
    if (saved === null) return;
    var shown = btn.dataset.pushEnabled === '1';
    if (shown !== saved) {
      writeFlagOnly(saved);
      paintBtn(saved);
    }
  }, 1200);
})();
