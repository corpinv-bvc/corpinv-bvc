/*
- Archivo: pbvc-calendar-push-toggle.js
- Version: 2026-12-22 (v2.2.0)
- Cambio clave: Evita bloqueos en movil por serviceWorker.ready lento,
- previene doble disparo tactil/click y muestra aviso visible en pantalla.
 */
(function () {
  var PUSH_FLAG_KEY = 'pbvc_calendar_push_enabled';
  var BTN_ID = 'btn-cal-notify';

  function getBtn() {
    return document.getElementById(BTN_ID);
  }

  function showMobileNotice(msg, isError) {
    if (typeof window.showToast === 'function') {
      window.showToast(msg, isError ? 'error' : undefined);
      return;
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
    el._t = setTimeout(function () { el.style.display = 'none'; }, 3200);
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
      if (typeof window.saveState === 'function') {
        try { window.saveState(); } catch (_) {}
      }
    }
  }

  function withTimeout(promise, ms) {
    return Promise.race([
      promise,
      new Promise(function (_, reject) {
        setTimeout(function () { reject(new Error('timeout')); }, ms);
      })
    ]);
  }

  async function setPushActive(enable) {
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
        if (!enable && sub) {
          await withTimeout(sub.unsubscribe(), 2500);
        }
      } catch (_) {
        // No bloquear el interruptor en movil si el SW tarda en responder
      }
    }

    saveFlagWithoutTouchingDates(enable);
    paintButton(enable);

    if (typeof window.sbUser !== 'undefined' && window.sbUser && typeof window.pushToCloud === 'function') {
      try { await withTimeout(window.pushToCloud(true), 3000); } catch (_) {}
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
    btn.removeAttribute('onclick');

    async function onTrigger(e) {
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();

      var now = Date.now();
      if (btn.dataset.pbvcBusy === '1' || (now - Number(btn.dataset.pbvcLast || 0)) < 350) return;
      btn.dataset.pbvcBusy = '1';
      btn.dataset.pbvcLast = String(now);

      var next = !isCurrentlyOn(btn);
      try {
        await setPushActive(next);
        showMobileNotice(
          next ? 'Alertas activadas.' : 'Alertas desactivadas. Fechas intactas.',
          false
        );
      } catch (err) {
        showMobileNotice(err && err.message ? err.message : 'No se pudo cambiar el estado.', true);
      } finally {
        delete btn.dataset.pbvcBusy;
      }
    }

    btn.addEventListener('click', onTrigger, true);
  }

  function initSync() {
    bindButton();
    var saved = localStorage.getItem(PUSH_FLAG_KEY);
    if (saved === '0' || saved === '1') {
      var enabled = saved === '1';
      saveFlagWithoutTouchingDates(enabled);
      paintButton(enabled);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSync);
  } else {
    initSync();
  }

  window.addEventListener('pageshow', initSync);

  var obs = new MutationObserver(function () {
    var btn = getBtn();
    if (btn && !btn.dataset.pbvcBound) initSync();
  });
  obs.observe(document.documentElement, { childList: true, subtree: true });
})();
