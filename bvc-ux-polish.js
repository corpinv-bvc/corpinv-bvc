/*
 * Archivo: bvc-ux-polish.js
 * Version: 2026-12-15 (v1.0.1)
 * Cambio clave: Limpieza tipografica de cadenas/tickers pegados o duplicados
 * y banner rapido para cargar cartera demo cuando state.holdings esta vacio.
 */

(function () {
  function sanitizeDomTexts(root) {
    const scope = root || document.body;
    if (!scope) return;

    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node || !node.nodeValue) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        const tag = parent.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'CODE' || tag === 'PRE') {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);

    nodes.forEach((n) => {
      let txt = n.nodeValue;
      const orig = txt;

      txt = txt.replace(/(\d,\d{2})(-?\d{1,3},\d{2}%)/g, '$1 · $2');
      txt = txt.replace(/\b([A-Z]{2,6}(?:\.[A-Z])?)(Bs\.)/g, '$1 · $2');
      txt = txt.replace(/\b([A-Z0-9.]{2,10})\s+\1\b/g, '$1');
      txt = txt.replace(/(by\s+CORPINV)\s*\1/gi, '$1');

      if (txt !== orig) {
        n.nodeValue = txt;
      }
    });
  }

  function ensureDemoPromptBanner() {
    if (typeof state === 'undefined' || !state) return;
    const holdings = Array.isArray(state.holdings) ? state.holdings : [];
    const resumen = document.getElementById('tab-resumen');
    if (!resumen) return;

    let banner = document.getElementById('bvc-demo-quick-banner');
    if (holdings.length > 0) {
      if (banner) banner.classList.add('hidden');
      return;
    }

    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'bvc-demo-quick-banner';
      banner.className = 'glass-card rounded-2xl border-sky-500/35 p-3.5 sm:p-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between';
      banner.innerHTML = `
        <div class="space-y-0.5">
          <div class="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">¿Quieres probar la vista con datos de ejemplo?</div>
          <p class="text-[11px] text-slate-600 dark:text-slate-400">Carga una cartera de prueba para ver cómo se calculan el rendimiento en USD, el equilibrio neto y las alertas antes de ingresar tus operaciones reales.</p>
        </div>
        <button id="btn-load-sample-portfolio" type="button" class="shrink-0 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-sky-500 transition">
          Cargar ejemplo
        </button>
      `;
      resumen.prepend(banner);

      document.getElementById('btn-load-sample-portfolio')?.addEventListener('click', () => {
        const sampleTrades = [
          { id: 'demo-1', date: '2026-08-15', ticker: 'BVCC', type: 'BUY', shares: 100, price: 820, fee: 0 },
          { id: 'demo-2', date: '2026-09-10', ticker: 'RST.B', type: 'BUY', shares: 150, price: 410, fee: 0 },
          { id: 'demo-3', date: '2026-10-05', ticker: 'BPV', type: 'BUY', shares: 60, price: 1650, fee: 0 }
        ];
        state.trades = Array.isArray(state.trades) && state.trades.length ? state.trades : sampleTrades;
        if (typeof recomputeHoldingsFromTrades === 'function') {
          try { recomputeHoldingsFromTrades(); } catch (e) {}
        }
        if (typeof saveState === 'function') {
          try { saveState(); } catch (e) {}
        }
        if (typeof renderAll === 'function') {
          renderAll();
        }
      });
    }

    banner.classList.remove('hidden');
  }

  function runUxPolish() {
    ensureDemoPromptBanner();
    sanitizeDomTexts(document.body);
  }

  window.runUxPolish = runUxPolish;

  if (typeof window.renderAll === 'function') {
    const origRenderAll = window.renderAll;
    window.renderAll = function () {
      origRenderAll.apply(this, arguments);
      runUxPolish();
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runUxPolish);
  } else {
    runUxPolish();
  }
})();
