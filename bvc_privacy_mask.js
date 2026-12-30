/*
 * Archivo: bvc-privacy-mask.js
 * Version: 2026-12-29 (v2.0.0)
 * Descripcion:
 *   Modo Privacidad real con asteriscos (****) en lugar de difuminado CSS.
 *   - Oculta montos en USD/Bs., cantidades de titulos, ganancias y textos de asesor con ****.
 *   - Marca visualmente el boton del ojito como activo (.is-active + aria-pressed="true").
 *   - Re-aplica automaticamente ante refrescos en vivo (60s) mediante MutationObserver seguro.
 *   - Expone window.PBVCPrivacy = { isActive, enable, disable, toggle, refresh }.
 */
(function () {
  var STORAGE_KEY = 'pbvc_privacy_mode_v2';
  var MASK_TOKEN = '****';
  var active = false;
  var observer = null;
  var applying = false;

  // Selectores explicitos de elementos con cifras personales
  var EXPLICIT_SELECTORS = [
    '[data-privacy]',
    '[data-sensitive]',
    '.pbvc-private-val',
    '#kpi-invested',
    '#kpi-current',
    '#kpi-pnl',
    '#kpi-pnl-pct',
    '#kpi-invested-bs',
    '#kpi-current-bs',
    '#kpi-pnl-bs',
    '#total-commissions-badge',
    '#advisor-summary-text'
  ];

  // Patron para detectar montos personales dentro de contenedores marcados con [data-privacy-scope]
  var PERSONAL_NUMBER_RE = /(?:US\$|\$|Bs\.?)\s*[\d.,]+|[+-]?\s*\d[\d.,]*\s*(?:t[ií]tulos?|acciones?)/gi;

  function loadInitialState() {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1';
    } catch (_) {
      return false;
    }
  }

  function saveState(val) {
    try {
      localStorage.setItem(STORAGE_KEY, val ? '1' : '0');
    } catch (_) {}
  }

  function maskElement(el) {
    if (!el || el.nodeType !== 1) return;
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return;
    if (el.closest && el.closest('[data-privacy-ignore]')) return;

    var mode = el.getAttribute('data-privacy') || 'full';
    if (!el.hasAttribute('data-pbvc-orig-html')) {
      el.setAttribute('data-pbvc-orig-html', el.innerHTML);
    }

    if (mode === 'inline') {
      var orig = el.getAttribute('data-pbvc-orig-html') || '';
      // Reemplaza solo montos y cantidades de titulos conservando el contexto del texto
      var maskedHtml = orig.replace(PERSONAL_NUMBER_RE, MASK_TOKEN);
      if (el.innerHTML !== maskedHtml) {
        el.innerHTML = maskedHtml;
      }
    } else {
      if (el.textContent !== MASK_TOKEN) {
        el.textContent = MASK_TOKEN;
      }
    }

    el.classList.add('pbvc-masked-value');
    el.style.filter = 'none';
  }

  function unmaskElement(el) {
    if (!el || el.nodeType !== 1) return;
    if (el.hasAttribute('data-pbvc-orig-html')) {
      el.innerHTML = el.getAttribute('data-pbvc-orig-html');
      el.removeAttribute('data-pbvc-orig-html');
    }
    el.classList.remove('pbvc-masked-value');
  }

  function maskTextNodesInScope(root) {
    if (!root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var node;
    while ((node = walker.nextNode())) {
      var parent = node.parentElement;
      if (!parent) continue;
      if (parent.closest('[data-privacy], [data-sensitive], [data-privacy-ignore], script, style')) continue;
      var val = node.nodeValue || '';
      if (!PERSONAL_NUMBER_RE.test(val)) continue;
      PERSONAL_NUMBER_RE.lastIndex = 0;
      if (!parent.hasAttribute('data-pbvc-orig-html')) {
        parent.setAttribute('data-pbvc-orig-html', parent.innerHTML);
      }
      node.nodeValue = val.replace(PERSONAL_NUMBER_RE, MASK_TOKEN);
      parent.classList.add('pbvc-masked-value');
    }
  }

  function updateToggleButtons() {
    var btns = document.querySelectorAll('#btn-privacy-toggle, [data-privacy-toggle], .pbvc-privacy-btn');
    for (var i = 0; i < btns.length; i++) {
      var btn = btns[i];
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      var label = active ? 'Privacidad activa (montos ocultos con ****)' : 'Ocultar montos personales';
      btn.setAttribute('title', label);
      btn.setAttribute('data-tooltip', active ? 'Privacidad ON (****)' : 'Modo privacidad');

      var iconOn = btn.querySelector('[data-eye-open]');
      var iconOff = btn.querySelector('[data-eye-closed]');
      if (iconOn && iconOff) {
        iconOn.classList.toggle('hidden', active);
        iconOff.classList.toggle('hidden', !active);
      }
    }
  }

  function applyMask() {
    if (applying) return;
    applying = true;
    try {
      document.body.classList.toggle('pbvc-privacy-on', active);
      updateToggleButtons();

      var selector = EXPLICIT_SELECTORS.join(',');
      var targets = document.querySelectorAll(selector);

      if (active) {
        for (var i = 0; i < targets.length; i++) {
          maskElement(targets[i]);
        }
        var scopes = document.querySelectorAll('[data-privacy-scope]');
        for (var j = 0; j < scopes.length; j++) {
          maskTextNodesInScope(scopes[j]);
        }
      } else {
        var masked = document.querySelectorAll('[data-pbvc-orig-html]');
        for (var k = 0; k < masked.length; k++) {
          unmaskElement(masked[k]);
        }
      }
    } finally {
      applying = false;
    }
  }

  function startObserver() {
    if (observer || typeof MutationObserver === 'undefined') return;
    observer = new MutationObserver(function (mutations) {
      if (!active || applying) return;
      var shouldReapply = false;
      for (var i = 0; i < mutations.length; i++) {
        var m = mutations[i];
        if (m.type === 'childList' && (m.addedNodes.length > 0 || m.removedNodes.length > 0)) {
          shouldReapply = true;
          break;
        }
        if (m.type === 'characterData') {
          var p = m.target && m.target.parentElement;
          if (p && p.matches && p.matches(EXPLICIT_SELECTORS.join(','))) {
            // Si la app actualizo el valor real en vivo, actualiza el respaldo antes de re-enmascarar
            if (p.textContent !== MASK_TOKEN) {
              p.setAttribute('data-pbvc-orig-html', p.innerHTML);
              shouldReapply = true;
              break;
            }
          }
        }
      }
      if (shouldReapply) {
        applyMask();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  function enable() {
    active = true;
    saveState(true);
    applyMask();
    startObserver();
  }

  function disable() {
    active = false;
    saveState(false);
    applyMask();
  }

  function toggle() {
    if (active) disable();
    else enable();
    return active;
  }

  function bindClickDelegation() {
    document.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest
        ? ev.target.closest('#btn-privacy-toggle, [data-privacy-toggle], .pbvc-privacy-btn')
        : null;
      if (!btn) return;
      ev.preventDefault();
      toggle();
    });
  }

  function init() {
    active = loadInitialState();
    bindClickDelegation();
    applyMask();
    if (active) startObserver();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.PBVCPrivacy = {
    isActive: function () { return active; },
    enable: enable,
    disable: disable,
    toggle: toggle,
    refresh: applyMask
  };
})();