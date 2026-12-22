/*
- Archivo: pbvc-calendar-push-toggle.js
- Version: 2026-12-22 (v2.0.0)
- Cambio clave: Interruptor bidireccional (ON/OFF) para la campanita del calendario.
- Permite activar y desactivar alertas a voluntad sin borrar calendarNotes ni
- calendarUpdatedAt, y sincroniza con la nube si hay sesión activa.
 */
(function () {
  var PUSH_FLAG_KEY = 'pbvc_calendar_push_enabled';
  var BELL_SELECTOR =
    '#calendar-push-toggle, [data-calendar-push-toggle], .pbvc-bell-toggle, button[aria-label*="notificacion" i], button[aria-label*="alerta" i]';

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

  function readEnabledState(btn) {
    if (btn) {
      if (btn.dataset.pushEnabled === '1' || btn.getAttribute('aria-pressed') === 'true') return true;
      if (btn.dataset.pushEnabled === '0' || btn.getAttribute('aria-pressed') === 'false') return false;
      var txt = (btn.textContent || '').trim().toLowerCase();
      if (txt === 'on') return true;
      if (txt === 'off') return false;
    }
    var saved = localStorage.getItem(PUSH_FLAG_KEY);
    if (saved === '1') return true;
    if (saved === '0') return false;
    return Boolean(window.state && (window.state.calendarPushEnabled || window.state.pushEnabled));
  }

  function setBellVisualState(enabled) {
    document.querySelectorAll(BELL_SELECTOR).forEach(function (btn) {
      btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
      btn.dataset.pushEnabled = enabled ? '1' : '0';
      btn.classList.toggle('is-active', enabled);
      btn.classList.toggle('active', enabled);
      var txt = (btn.textContent || '').trim();
      if (/^(on|off)$/i.test(txt)) {
        btn.textContent = enabled ? 'On' : 'Off';
      }
    });
  }

  function persistFlagOnly(enabled) {
    try {
      localStorage.setItem(PUSH_FLAG_KEY, enabled ? '1' : '0');
    } catch (_) {}

    if (window.state && typeof window.state === 'object') {
      // Se preservan intactos state.calendarNotes y state.calendarUpdatedAt
      window.state.calendarPushEnabled = Boolean(enabled);
      window.state.pushEnabled = Boolean(enabled);
      if (typeof window.saveState === 'function') {
        window.saveState();
      }
    }
  }

  async function ensurePushSubscriptionIfConfigured() {
    if (!('serviceWorker' in navigator)) return null;
    var reg = await navigator.serviceWorker.ready;
    var sub = await reg.pushManager.getSubscription();
    var vapidKey = window.PBVC_VAPID_PUBLIC_KEY || '';
    if (!sub && vapidKey) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey)
      });
    }
    return sub;
  }

  async function toggleCalendarPush(targetEnabled) {
    if (targetEnabled) {
      if (!('Notification' in window)) {
        throw new Error('Este navegador no soporta notificaciones.');
      }
      var permission = Notification.permission;
      if (permission === 'default') {
        permission = await Notification.requestPermission();
      }
      if (permission !== 'granted') {
        throw new Error('Permiso de notificaciones ' + permission + '. Habilítalo en el navegador.');
      }
      await ensurePushSubscriptionIfConfigured();
      persistFlagOnly(true);
      setBellVisualState(true);
    } else {
      // Apaga el envío lógico sin borrar la suscripción ni tocar las fechas del calendario
      persistFlagOnly(false);
      setBellVisualState(false);
    }

    if (
      typeof window.sbUser !== 'undefined' &&
      window.sbUser &&
      typeof window.pushToCloud === 'function'
    ) {
      await window.pushToCloud(true);
    }
  }

  async function handleBellClick(event) {
    var btn = event.target.closest(BELL_SELECTOR);
    if (!btn || btn.dataset.pbvcBusy === '1') return;

    event.preventDefault();
    event.stopImmediatePropagation();
    btn.dataset.pbvcBusy = '1';

    var nextState = !readEnabledState(btn);
    try {
      await toggleCalendarPush(nextState);
      if (typeof window.showToast === 'function') {
        window.showToast(
          nextState
            ? 'Notificaciones del calendario activadas.'
            : 'Notificaciones del calendario pausadas. Tus fechas se conservan.'
        );
      }
    } catch (err) {
      if (typeof window.showToast === 'function') {
        window.showToast(err.message || 'No se pudo cambiar el estado de la campanita.', 'error');
      }
    } finally {
      delete btn.dataset.pbvcBusy;
    }
  }

  function syncInitialState() {
    var saved = localStorage.getItem(PUSH_FLAG_KEY);
    var enabled = saved === null
      ? Boolean(window.state && (window.state.calendarPushEnabled || window.state.pushEnabled))
      : saved === '1';
    persistFlagOnly(enabled);
    setBellVisualState(enabled);
  }

  document.addEventListener('click', handleBellClick, true);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncInitialState);
  } else {
    syncInitialState();
  }
})();
