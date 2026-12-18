/* Archivo: bvc-quick-search.js | Versión: 2026-12-17 | Cambio: Modal ligero de búsqueda universal (Ctrl+K) para pestañas y tickers BVC */
(function () {
  const TABS = [
    { tab: 'resumen', label: 'Resumen & Asesor', desc: 'KPIs en USD, balanceo y gráficas' },
    { tab: 'inversion', label: 'Inversión & Órdenes', desc: 'Compras, ventas, dividendos y splits' },
    { tab: 'proyeccion', label: 'Simular Mercado & VS', desc: 'Escenarios y duelos cara a cara' },
    { tab: 'noticias', label: 'Noticias BVC', desc: 'Hechos de interés y comunicados' },
    { tab: 'cierre', label: 'Mercado Vivo & Cierre', desc: 'Puntas Bid/Ask, mapa de calor y SMA20' },
    { tab: 'perfil', label: 'Mi Perfil & Referidos', desc: 'Cuenta, perfil inversor y tickets PRO' }
  ];

  let modalEl = null;
  let inputEl = null;
  let listEl = null;

  function ensureModal() {
    if (modalEl) return;
    modalEl = document.createElement('div');
    modalEl.id = 'bvc-cmdk-modal';
    modalEl.className = 'fixed inset-0 z-[70] hidden items-start justify-center bg-black/75 pt-20 p-4 backdrop-blur-sm';
    modalEl.innerHTML = `
      <div class="glass-card w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-4 shadow-2xl space-y-3">
        <div class="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
          <input id="bvc-cmdk-input" type="text" placeholder="Buscar sección o acción BVC (ej. BPV, MVZ.B, Cierre, VS)..." class="w-full bg-transparent text-xs font-semibold text-white placeholder-slate-400 focus:outline-none" />
          <button id="bvc-cmdk-close" type="button" class="rounded-lg border border-slate-700 px-2 py-1 text-[11px] font-bold text-slate-300 hover:bg-slate-800">ESC</button>
        </div>
        <div id="bvc-cmdk-results" class="max-h-72 overflow-y-auto space-y-1 text-xs"></div>
      </div>
    `;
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
    const names = (typeof window.KNOWN_NAMES === 'object' && window.KNOWN_NAMES) ? window.KNOWN_NAMES : {};
    return Object.keys(names).map((ticker) => ({
      ticker,
      name: names[ticker] || ticker
    }));
  }

  function renderResults() {
    if (!inputEl || !listEl) return;
    const q = inputEl.value.trim().toLowerCase();
    const matchedTabs = TABS.filter((t) => !q || t.label.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q) || t.tab.includes(q));
    const matchedTickers = getTickers()
      .filter((tk) => !q || tk.ticker.toLowerCase().includes(q) || tk.name.toLowerCase().includes(q))
      .slice(0, 12);

    let html = '';
    if (matchedTabs.length > 0) {
      html += '<div class="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Secciones</div>';
      html += matchedTabs.map((t) => `
        <button type="button" data-cmdk-tab="${t.tab}" class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-slate-800/90">
          <span class="font-bold text-white">${t.label}</span>
          <span class="text-[11px] text-slate-400">${t.desc}</span>
        </button>
      `).join('');
    }

    if (matchedTickers.length > 0) {
      html += '<div class="mt-2 px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Acciones BVC</div>';
      html += matchedTickers.map((item) => `
        <button type="button" data-cmdk-ticker="${item.ticker}" class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-slate-800/90">
          <span class="font-bold text-emerald-300">${item.ticker}</span>
          <span class="truncate pl-2 text-[11px] text-slate-300">${item.name}</span>
        </button>
      `).join('');
    }

    if (!html) {
      html = '<p class="py-6 text-center text-slate-400">Sin coincidencias para tu búsqueda.</p>';
    }

    listEl.innerHTML = html;

    listEl.querySelectorAll('[data-cmdk-tab]').forEach((btn) => {
      btn.addEventListener('click', function () {
        const tab = btn.getAttribute('data-cmdk-tab');
        if (typeof window.switchTab === 'function' && tab) {
          window.switchTab(tab);
        }
        closeModal();
      });
    });

    listEl.querySelectorAll('[data-cmdk-ticker]').forEach((btn) => {
      btn.addEventListener('click', function () {
        const tk = btn.getAttribute('data-cmdk-ticker');
        if (typeof window.switchTab === 'function') {
          window.switchTab('cierre');
        }
        const searchInp = document.getElementById('cierre-search');
        if (searchInp && tk) {
          searchInp.value = tk;
          searchInp.dispatchEvent(new Event('input', { bubbles: true }));
        }
        closeModal();
      });
    });
  }

  function openModal() {
    ensureModal();
    modalEl.classList.remove('hidden');
    modalEl.classList.add('flex');
    inputEl.value = '';
    renderResults();
    setTimeout(() => inputEl.focus(), 20);
  }

  function closeModal() {
    if (!modalEl) return;
    modalEl.classList.add('hidden');
    modalEl.classList.remove('flex');
  }

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k') {
      e.preventDefault();
      if (modalEl && !modalEl.classList.contains('hidden')) {
        closeModal();
      } else {
        openModal();
      }
    } else if (e.key === 'Escape' && modalEl && !modalEl.classList.contains('hidden')) {
      closeModal();
    }
  });
})();