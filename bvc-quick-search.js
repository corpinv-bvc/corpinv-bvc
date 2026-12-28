/*
 * Archivo: bvc-quick-search.js
 * Version: 2026-12-28 (v1.1.0)
 * Cambio clave:
 * - Expone window.openQuickSearchModal() / window.closeQuickSearchModal().
 * - Agrega botón visible de lupa (🔍) en el encabezado de la terminal (móvil y PC, con dark + theme-light).
 * - Excluye emisoras retiradas (ABC.B) y permite abrir directo la ficha técnica (openStockDetailModal) al tocar un ticker.
 */
(function () {
  var TABS = [
    { tab: 'resumen', label: 'Resumen & Asesor', desc: 'KPIs en USD, balanceo y gráficas' },
    { tab: 'inversion', label: 'Inversión & Órdenes', desc: 'Compras, ventas, dividendos y splits' },
    { tab: 'proyeccion', label: 'Simular Mercado & VS', desc: 'Escenarios y duelos cara a cara' },
    { tab: 'noticias', label: 'Noticias BVC', desc: 'Hechos de interés y comunicados' },
    { tab: 'cierre', label: 'Mercado Vivo & Cierre', desc: 'Puntas Bid/Ask, mapa de calor y SMA20' },
    { tab: 'perfil', label: 'Mi Perfil & Referidos', desc: 'Cuenta, perfil inversor y tickets PRO' }
  ];

  var modalEl = null;
  var inputEl = null;
  var listEl = null;

  var LENS_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';

  function ensureModal() {
    if (modalEl) return;
    modalEl = document.createElement('div');
    modalEl.id = 'bvc-cmdk-modal';
    modalEl.className = 'fixed inset-0 z-[70] hidden items-start justify-center bg-black/75 pt-16 sm:pt-20 p-4 backdrop-blur-sm';
    modalEl.innerHTML =
      '<div class="glass-card w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-4 shadow-2xl space-y-3">' +
        '<div class="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">' +
          '<span class="text-slate-400 shrink-0">' + LENS_SVG + '</span>' +
          '<input id="bvc-cmdk-input" type="text" placeholder="Buscar sección o acción BVC (ej. BPV, MVZ.B, Cierre, VS)..." class="w-full bg-transparent text-xs font-semibold text-white placeholder-slate-400 focus:outline-none" />' +
          '<button id="bvc-cmdk-close" type="button" class="rounded-lg border border-slate-700 px-2 py-1 text-[11px] font-bold text-slate-300 hover:bg-slate-800">ESC</button>' +
        '</div>' +
        '<div id="bvc-cmdk-results" class="max-h-72 overflow-y-auto space-y-1 text-xs"></div>' +
      '</div>';
    document.body.appendChild(modalEl);

    inputEl = document.getElementById('bvc-cmdk-input');
    listEl = document.getElementById('bvc-cmdk-results');

    document.getElementById('bvc-cmdk-close').addEventListener('click', closeModal);
    modalEl.addEventListener('click', function (e) {
      if (e.target === modalEl) closeModal();
    });
    inputEl.addEventListener('input', renderResults);
  }

  function getTickers() {
    var retiredSet = (typeof window !== 'undefined' && Array.isArray(window.BVC_RETIRED_TICKERS))
      ? new Set(window.BVC_RETIRED_TICKERS.map(function (x) { return String(x).toUpperCase().trim(); }))
      : new Set(['ABC.B']);
    var names = (typeof window.KNOWN_NAMES === 'object' && window.KNOWN_NAMES) ? window.KNOWN_NAMES : {};
    return Object.keys(names)
      .filter(function (ticker) { return !retiredSet.has(String(ticker).toUpperCase().trim()); })
      .sort()
      .map(function (ticker) {
        return { ticker: ticker, name: names[ticker] || ticker };
      });
  }

  function renderResults() {
    if (!inputEl || !listEl) return;
    var q = inputEl.value.trim().toLowerCase();
    var matchedTabs = TABS.filter(function (t) {
      return !q || t.label.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q) || t.tab.includes(q);
    });
    var matchedTickers = getTickers()
      .filter(function (tk) {
        return !q || tk.ticker.toLowerCase().includes(q) || tk.name.toLowerCase().includes(q);
      })
      .slice(0, 14);

    var html = '';
    if (matchedTabs.length > 0) {
      html += '<div class="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Secciones</div>';
      html += matchedTabs.map(function (t) {
        return '<button type="button" data-cmdk-tab="' + t.tab + '" class="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left hover:bg-slate-800/70">' +
          '<span class="font-bold text-white shrink-0">' + t.label + '</span>' +
          '<span class="truncate text-[11px] text-slate-400">' + t.desc + '</span>' +
        '</button>';
      }).join('');
    }

    if (matchedTickers.length > 0) {
      html += '<div class="mt-2 px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Acciones BVC</div>';
      html += matchedTickers.map(function (item) {
        return '<button type="button" data-cmdk-ticker="' + item.ticker + '" class="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left hover:bg-slate-800/70">' +
          '<span class="font-bold text-[#10B981] shrink-0">' + item.ticker + '</span>' +
          '<span class="truncate text-[11px] text-slate-300">' + item.name + '</span>' +
        '</button>';
      }).join('');
    }

    if (!html) {
      html = '<p class="py-6 text-center text-slate-400">Sin coincidencias para tu búsqueda.</p>';
    }

    listEl.innerHTML = html;

    listEl.querySelectorAll('[data-cmdk-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tab = btn.getAttribute('data-cmdk-tab');
        if (typeof window.switchTab === 'function' && tab) window.switchTab(tab);
        closeModal();
      });
    });

    listEl.querySelectorAll('[data-cmdk-ticker]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tk = btn.getAttribute('data-cmdk-ticker');
        closeModal();
        if (typeof window.switchTab === 'function') window.switchTab('cierre');
        var searchInp = document.getElementById('cierre-search');
        if (searchInp && tk) {
          searchInp.value = '';
          searchInp.dispatchEvent(new Event('input', { bubbles: true }));
        }
        if (typeof window.openStockDetailModal === 'function' && tk) {
          setTimeout(function () { window.openStockDetailModal(tk); }, 60);
        } else if (searchInp && tk) {
          searchInp.value = tk;
          searchInp.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
    });
  }

  function openModal() {
    ensureModal();
    modalEl.classList.remove('hidden');
    modalEl.classList.add('flex');
    inputEl.value = '';
    renderResults();
    setTimeout(function () { if (inputEl) inputEl.focus(); }, 20);
  }

  function closeModal() {
    if (!modalEl) return;
    modalEl.classList.add('hidden');
    modalEl.classList.remove('flex');
  }

  function injectHeaderSearchButton() {
    if (document.getElementById('btn-cmdk-lens')) return;
    var anchor = document.getElementById('badge-gap');
    var container = anchor ? anchor.parentElement : document.querySelector('header.sticky .flex');
    if (!container) return;

    var btn = document.createElement('button');
    btn.id = 'btn-cmdk-lens';
    btn.type = 'button';
    btn.title = 'Buscar acción o sección (Ctrl+K)';
    btn.setAttribute('aria-label', 'Buscar acción o sección (Ctrl+K)');
    btn.className = 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#1E293B] px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:border-amber-400/60 transition cursor-pointer';
    btn.innerHTML = LENS_SVG + '<span class="hidden xl:inline text-[10px] opacity-75">Ctrl K</span>';
    btn.addEventListener('click', openModal);

    if (anchor) container.insertBefore(btn, anchor);
    else container.appendChild(btn);
  }

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k') {
      e.preventDefault();
      if (modalEl && !modalEl.classList.contains('hidden')) closeModal();
      else openModal();
    } else if (e.key === 'Escape' && modalEl && !modalEl.classList.contains('hidden')) {
      closeModal();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectHeaderSearchButton);
  } else {
    injectHeaderSearchButton();
  }
  setTimeout(injectHeaderSearchButton, 400);

  window.openQuickSearchModal = openModal;
  window.closeQuickSearchModal = closeModal;
})();
