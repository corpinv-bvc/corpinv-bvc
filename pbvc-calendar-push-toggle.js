/*
- Archivo: pbvc-calendar-push-toggle.js
- Version: 2026-12-22 (v2.1.0)
- Cambio clave: Apunta directamente a #btn-cal-notify, ejecuta unsubscribe() al
- pasar a OFF (y re-suscribe si hay VAPID al pasar a ON), conserva calendarNotes y
- calendarUpdatedAt, y actualiza el texto/clases del boton sin rebotes.
 */
(function () {
  var PUSH_FLAG_KEY = 'pbvc_calendar_push_enabled';
  var BTN_ID = 'btn-cal-notify';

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

  function getBtn() {
    return document.getElementById(BTN_ID);
  }

  function paintButton(enabled) {
    var btn = getBtn();
    if (!btn) return;
    btn.dataset.pushEnabled = enabled ? '1' : '0';
    btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    btn.textContent = enabled ? '🔔 ON' : '🔕 OFF';
    btn.classList.toggle('ring-emerald-500/50', enabled);
    btn.classList.toggle('bg-emerald-500/20', enabled);
    btn.classList.toggle('text-emerald-300', enabled);
    btn.classList.toggle('ring-slate-600', !enabled);
    btn.classList.toggle('bg-slate-800', !enabled);
    btn.classList.toggle('text-slate-300', !enabled);
  }

  function saveFlagWithoutTouchingDates(enabled) {
    try {
      localStorage.setItem(PUSH_FLAG_KEY, enabled ? '1' : '0');
    } catch (_) {}
    if (window.state && typeof window.state === 'object') {
      window.state.calendarPushEnabled = Boolean(enabled);
      window.state.pushEnabled = Boolean(enabled);
      if (typeof window.saveState === 'function') window.saveState();
    }
  }

  async function setPushActive(enable) {
    if (enable) {
      if (!('Notification' in window)) {
        throw new Error('Este navegador no soporta notificaciones.');
      }
      var perm = Notification.permission;
      if (perm === 'default') perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        throw new Error('Permiso ' + perm + '. Actívalo en el navegador.');
      }

      if ('serviceWorker' in navigator) {
        var reg = await navigator.serviceWorker.ready;
        var sub = await reg.pushManager.getSubscription();
        var vapid = window.PBVC_VAPID_PUBLIC_KEY || '';
        if (!sub && vapid) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapid)
          });
        }
      }
      saveFlagWithoutTouchingDates(true);
      paintButton(true);
    } else {
      if ('serviceWorker' in navigator) {
        try {
          var regOff = await navigator.serviceWorker.ready;
          var subOff = await regOff.pushManager.getSubscription();
          if (subOff) await subOff.unsubscribe();
        } catch (err) {
          console.warn('No se pudo hacer unsubscribe:', err);
        }
      }
      saveFlagWithoutTouchingDates(false);
      paintButton(false);
    }

    if (typeof window.sbUser !== 'undefined' && window.sbUser && typeof window.pushToCloud === 'function') {
      try { await window.pushToCloud(true); } catch (_) {}
    }
  }

  function isCurrentlyOn(btn) {
    if (btn && btn.dataset.pushEnabled === '1') return true;
    if (btn && btn.dataset.pushEnabled === '0') return false;
    return /on/i.test((btn && btn.textContent) || '');
  }

  function bindButton() {
    var btn = getBtn();
    if (!btn || btn.dataset.pbvcBound === '1') return;
    btn.dataset.pbvcBound = '1';

    // Neutraliza onclick inline si existiera
    btn.removeAttribute('onclick');

    btn.addEventListener('click', async function (e) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (btn.dataset.pbvcBusy === '1') return;
      btn.dataset.pbvcBusy = '1';

      var next = !isCurrentlyOn(btn);
      try {
        await setPushActive(next);
        if (typeof window.showToast === 'function') {
          window.showToast(next ? 'Alertas del calendario activadas.' : 'Alertas del calendario desactivadas. Fechas intactas.');
        }
      } catch (err) {
        if (typeof window.showToast === 'function') {
          window.showToast(err.message || 'Error al cambiar alertas.', 'error');
        }
      } finally {
        delete btn.dataset.pbvcBusy;
      }
    }, true);
  }

  async function initSync() {
    bindButton();
    var hasSub = false;
    try {
      if ('serviceWorker' in navigator && Notification.permission === 'granted') {
        var reg = await navigator.serviceWorker.ready;
        var sub = await reg.pushManager.getSubscription();
        hasSub = Boolean(sub);
      }
    } catch (_) {}

    var saved = localStorage.getItem(PUSH_FLAG_KEY);
    var enabled = saved === null ? hasSub : saved === '1';
    saveFlagWithoutTouchingDates(enabled);
    paintButton(enabled);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSync);
  } else {
    initSync();
  }

  // Re-vincula si el sidebar/calendario se re-renderiza
  var obs = new MutationObserver(function () {
    if (getBtn() && !getBtn().dataset.pbvcBound) {
      initSync();
    }
  });
  obs.observe(document.documentElement, { childList: true, subtree: true });
})();
