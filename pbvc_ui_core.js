/* ============================================================================
 * Archivo: pbvc_ui_core.js | Versión: v2.0.1 (2027-01-01)
 * REEMPLAZA: pbvc_ui_core.js (raíz de corpinv-bvc/corpinv-bvc)
 * Cambios clave:
 *  - Histórico BCV y Capital Invertido (A BCV): elimina la inversión imposible
 *    (BCV < Paralelo) y el fallback fijo a tasa de hoy en calcFx() usando
 *    anclas oficiales BCV verificadas + histórico DolarAPI.
 *  - Redondeo exacto al 100,0% (largest remainder) en Balance por Sectores y
 *    Distribución por Acción.
 *  - Gráfica Contraste inicializada con costo histórico USD (invUsdHist),
 *    sincronización de w.costUsd para Ceiba IA y fórmula de spread unificada.
 * ============================================================================ */
const REAL_HISTORY_TRADES = [];
    const WALLETS = {
      PRINCIPAL: {
        isPrimary: true,
        usd: 0.00,
        bs: 0.00,
        costBs: 0.00,
        varPct: '0.00%',
        varUsd: '$0.00',
        positions: []
      }
    };

    const MARKET_STOCKS = [
      { tk:'MPA', name:'Manpa', sector:'Industria', px:280.00, chg:'+11.04%', vol:'Bs. 27,688,102', sma:233.03 },
      { tk:'BNC', name:'Banco Nacional de Crédito', sector:'Banca', px:86.20, chg:'+4.10%', vol:'Bs. 6,210,400', sma:79.10 },
      { tk:'BVCC', name:'Bolsa de Valores de Caracas', sector:'Mercado', px:930.00, chg:'+1.80%', vol:'Bs. 4,120,800', sma:885.00 },
      { tk:'TDV.D', name:'CANTV Clase D', sector:'Telecom', px:63.00, chg:'+2.40%', vol:'Bs. 2,950,000', sma:59.80 },
      { tk:'BPV', name:'Banco Provincial', sector:'Banca', px:1502.00, chg:'+1.90%', vol:'Bs. 2,810,500', sma:1420.00 },
      { tk:'MVZ.A', name:'Mercantil Servicios Fin.', sector:'Banca', px:414.00, chg:'+0.90%', vol:'Bs. 1,920,000', sma:401.20 },
      { tk:'RST', name:'Ron Santa Teresa', sector:'Consumo', px:84.90, chg:'-0.60%', vol:'Bs. 1,140,200', sma:86.10 },
      { tk:'MVZ.B', name:'Mercantil Servicios Fin. B', sector:'Banca', px:9500.00, chg:'+1.20%', vol:'Bs. 3,420,000', sma:9250.00 },
      { tk:'RST.B', name:'Ron Santa Teresa Clase B', sector:'Consumo', px:359.00, chg:'+2.10%', vol:'Bs. 1,850,000', sma:332.00 },
      { tk:'DOM', name:'Domínguez y Cía', sector:'Industria', px:49.50, chg:'-1.40%', vol:'Bs. 620,100', sma:51.00 }
    ];

    const ALL_SHORTCUTS = [
      { id:'orden', label:'+ Nueva Orden', icon:'plus', color:'text-emerald-400', fn: () => setView('inversion') },
      { id:'excel', label:'Importar Excel', icon:'file-spreadsheet', color:'text-sky-400', fn: () => openExcelModal() },
      { id:'cierre', label:'Mercado Vivo', icon:'bar-chart-3', color:'text-amber-400', fn: () => setView('cierre') },
      { id:'ficha', label:'Análisis Acción', icon:'scan-line', color:'text-amber-400', fn: () => setView('ficha') },
      { id:'treemap', label:'Treemap PRO', icon:'grid-2x2', color:'text-emerald-400', fn: () => setView('treemap') },
      { id:'duelos', label:'Duelos VS', icon:'swords', color:'text-purple-400', fn: () => setView('duelos') },
      { id:'mc', label:'Monte Carlo', icon:'trending-up', color:'text-emerald-400', fn: () => setView('montecarlo') },
      { id:'calc', label:'Calculadoras', icon:'calculator', color:'text-teal-400', fn: () => setView('calculadoras') },
      { id:'ceiba', label:'Ceiba IA', icon:'sparkles', color:'text-amber-400', fn: () => toggleCeibaGlobe(true) }
    ];

    // 2 atajos iniciales + 4 vacíos (+) personalizables por el usuario
    let shortcutSlots = ['orden', 'excel', null, null, null, null];
    let pickingSlotIndex = null;

    const CAL_EVENTS = [
      { date: '29 Dic', text: 'Cierre regular de sesión BVC (1:00 PM).' },
      { date: '02 Ene', text: 'Reinicio de operaciones BVC 2027.' }
    ];
    const NEWS = [
      { ticker: 'BNC', date: '29 Dic', title: 'BNC anuncia resultados del 4T 2026 con crecimiento en cartera crediticia.' },
      { ticker: 'BVCC', date: '28 Dic', title: 'Bolsa de Valores de Caracas publica calendario de sesiones enero 2027.' },
      { ticker: 'DOM', date: '27 Dic', title: 'Domínguez y Cía convoca asamblea extraordinaria.' },
      { ticker: 'BPV', date: '26 Dic', title: 'Banco Provincial informa fecha de registro de dividendo.' }
    ];

    let activeWallet = 'PRINCIPAL', pendingRows = [], pushOn = true, lastSnapshot = null, logScale = false;
    const charts = {};

    function renderShortcuts() {
      const c = document.getElementById('shortcuts-container');
      c.innerHTML = shortcutSlots.map((id, idx) => {
        if (!id) {
          return `<button class="w-9 h-9 rounded-xl border border-dashed flex items-center justify-center muted hover:text-amber-400 hover:border-amber-400/70 transition" style="border-color: var(--border);" onclick="openShortcutPicker(${idx})" data-tip="Añadir atajo personalizado"><i data-lucide="plus" class="w-4 h-4"></i></button>`;
        }
        const s = ALL_SHORTCUTS.find(x => x.id === id);
        return `<div class="relative group">
          <button class="card-2 w-9 h-9 rounded-xl flex items-center justify-center hover:border-amber-500/60 transition" onclick="runShortcut('${s.id}')" data-tip="${s.label}" aria-label="${s.label}">
            <i data-lucide="${s.icon}" class="w-4 h-4 ${s.color}"></i>
          </button>
          <button onclick="removeShortcut(${idx})" class="hidden group-hover:flex absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-black items-center justify-center shadow" title="Quitar atajo">✕</button>
        </div>`;
      }).join('');
      lucide.createIcons();
    }
    function runShortcut(id) { const s = ALL_SHORTCUTS.find(x => x.id === id); if (s) s.fn(); }
    function openShortcutPicker(idx) {
      pickingSlotIndex = idx;
      document.getElementById('shortcut-options').innerHTML = ALL_SHORTCUTS.map(s => `
        <button onclick="pickShortcut('${s.id}')" class="card-2 rounded-xl p-2 text-left font-bold flex items-center gap-1.5 hover:border-amber-500/60">
          <i data-lucide="${s.icon}" class="w-3.5 h-3.5 ${s.color} shrink-0"></i><span class="truncate">${s.label}</span>
        </button>
      `).join('');
      const m = document.getElementById('shortcut-picker'); m.classList.remove('hidden'); m.classList.add('flex');
      lucide.createIcons();
    }
    function pickShortcut(id) {
      if (pickingSlotIndex !== null) shortcutSlots[pickingSlotIndex] = id;
      closeModal('shortcut-picker');
      renderShortcuts();
      showToast('Atajo añadido');
    }
    function removeShortcut(idx) { shortcutSlots[idx] = null; renderShortcuts(); }

    function renderWallets() {
      ['wallet-active-name', 'header-wallet-name', 'advisor-wallet', 'inv-wallet-name'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = activeWallet; });
      const w = WALLETS[activeWallet];
      const tb = document.getElementById('wallet-tier-badge');
      tb.textContent = w.isPrimary ? 'PRINCIPAL' : '2DA · SOLO PRO';
      tb.className = w.isPrimary ? 'badge-free' : 'badge-pro';
      const wCount = Object.keys(WALLETS).length;
      const pc = document.getElementById('perfil-wallet-count'); if (pc) pc.textContent = wCount + (wCount === 1 ? ' cartera' : ' carteras');
      const addWBtn = document.getElementById('btn-add-wallet');
      const addWLbl = document.getElementById('btn-add-wallet-lbl');
      const addWBadge = document.getElementById('btn-add-wallet-badge');
      if (addWBtn) {
        const atLimit = wCount >= 2;
        addWBtn.disabled = atLimit;
        addWBtn.className = atLimit
          ? 'w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-bold opacity-50 cursor-not-allowed'
          : 'w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-bold hover:bg-amber-500/15';
        if (addWLbl) addWLbl.innerHTML = atLimit
          ? '<i data-lucide="lock" class="w-3.5 h-3.5"></i> Límite alcanzado (2/2)'
          : '<i data-lucide="plus-circle" class="w-3.5 h-3.5"></i> Añadir 2da cartera';
        if (addWBadge) addWBadge.textContent = atLimit ? 'MÁX 2' : 'SOLO PRO';
      }
      document.getElementById('wallet-list').innerHTML = Object.entries(WALLETS).map(([name, obj]) => `
        <div class="w-full flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg ${name === activeWallet ? 'bg-amber-500/20' : 'hover:bg-slate-500/10'}">
          <button type="button" onclick="selectWallet('${name}')" class="flex-1 flex items-center justify-between px-1 py-0.5 text-left text-xs font-bold min-w-0">
            <span class="flex items-center gap-1.5 truncate">${name} ${obj.proOnly ? '<span class="badge-pro">SOLO PRO</span>' : ''}</span>
            ${name === activeWallet ? '<span class="text-emerald-400 ml-1">●</span>' : ''}
          </button>
          ${!obj.isPrimary ? `<button type="button" title="Eliminar cartera secundaria" onclick="event.stopPropagation(); deleteSecondaryWallet('${name}')" class="shrink-0 rounded-md p-1 text-rose-400 hover:bg-rose-500/20 hover:text-rose-300 transition"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>` : ''}
        </div>
      `).join('');
      if (window.lucide) { try { lucide.createIcons(); } catch (_) {} }
      const fxLiveNow = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 1) || 1;
      const fxBcvNow = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('bcv') : fxLiveNow) || fxLiveNow;

      // Actualiza las tasas vigentes visibles en el encabezado (BCV · Paralelo/USDT · Brecha)
      if (typeof window.pbvcUpdateHeaderFxStrip !== 'function') {
        window.pbvcUpdateHeaderFxStrip = function () {
          const bcv = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('bcv') : 0) || 0;
          const par = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 0) || 0;
          const elBcv = document.getElementById('hdr-fx-bcv');
          const elPar = document.getElementById('hdr-fx-par');
          const elGap = document.getElementById('hdr-fx-gap');
          if (elBcv && bcv > 5) elBcv.textContent = 'Bs. ' + bcv.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
          if (elPar && par > 5) elPar.textContent = 'Bs. ' + par.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
          if (elGap && bcv > 5 && par > 5) {
            const gap = ((par - bcv) / bcv) * 100;
            elGap.textContent = (gap >= 0 ? '+' : '') + gap.toFixed(1).replace('.', ',') + '%';
          }
        };
      }
      window.pbvcUpdateHeaderFxStrip();

      if (typeof window.pbvcAllocPct1 !== 'function') {
        window.pbvcAllocPct1 = function (values) {
          const vals = Array.isArray(values) ? values.map(v => Math.max(0, Number(v) || 0)) : [];
          const total = vals.reduce((s, v) => s + v, 0);
          if (!(total > 0)) return vals.map(() => 0);
          const scaled = vals.map((v, idx) => {
            const exact = (v / total) * 1000;
            const floor = Math.floor(exact);
            return { idx, floor, rem: exact - floor };
          });
          let diff = 1000 - scaled.reduce((s, x) => s + x.floor, 0);
          scaled.slice().sort((a, b) => b.rem - a.rem).forEach(item => {
            if (diff > 0) { scaled[item.idx].floor += 1; diff--; }
          });
          return scaled.map(x => x.floor / 10);
        };
      }
      if (typeof window.pbvcResolveBcvRateAt !== 'function') {
        const PBVC_BCV_SEED = [
          { date: '2024-01-02', rate: 35.95 },
          { date: '2024-06-01', rate: 36.50 },
          { date: '2024-12-30', rate: 51.93 },
          { date: '2025-12-30', rate: 298.1431 },
          { date: '2026-12-30', rate: 950.6469 }
        ];
        window.pbvcResolveBcvRateAt = function (iso, liveFallback) {
          const d = String(iso || '').slice(0, 10);
          if (!d) return Number(liveFallback || 0) || 0;
          const apiHist = (Array.isArray(window.PBVC_BCV_HIST_CACHE) && window.PBVC_BCV_HIST_CACHE.length)
            ? window.PBVC_BCV_HIST_CACHE : [];
          const map = {};
          PBVC_BCV_SEED.forEach(x => { map[x.date] = x.rate; });
          apiHist.forEach(x => {
            if (x && x.date && Number(x.rate) > 0) map[String(x.date).slice(0, 10)] = Number(x.rate);
          });
          const keys = Object.keys(map).sort();
          if (map[d] > 0) return map[d];
          let prevK = '', nextK = '';
          for (let i = 0; i < keys.length; i++) {
            if (keys[i] <= d) prevK = keys[i];
            else { nextK = keys[i]; break; }
          }
          if (prevK && nextK) {
            const msP = Date.parse(prevK + 'T00:00:00Z');
            const msN = Date.parse(nextK + 'T00:00:00Z');
            const msC = Date.parse(d + 'T00:00:00Z');
            if (msN > msP && msC > msP && msC < msN) {
              const ratio = (msC - msP) / (msN - msP);
              return map[prevK] + (map[nextK] - map[prevK]) * ratio;
            }
          }
          if (prevK) return map[prevK];
          if (nextK) return map[nextK];
          return Number(liveFallback || 0) || 0;
        };
      }

      if (typeof window.pbvcComputeHistoricalCostMap !== 'function') {
        window.pbvcComputeHistoricalCostMap = function (tradesArr, fxFallback, fxBcvFallback) {
          const fxDef = Number(fxFallback || 1) || 1;
          const fxBcvDef = Number(fxBcvFallback || fxDef || 1) || 1;
          const sortedT = (Array.isArray(tradesArr) ? tradesArr : []).slice().sort((a, b) =>
            String(a.tradeDate || a.date || a.settleDate || a.Fecha || '').localeCompare(String(b.tradeDate || b.date || b.settleDate || b.Fecha || ''))
          );
          const costMap = {};
          sortedT.forEach(t => {
            const tk = String(t.ticker || t.Ticker || '').toUpperCase().trim();
            if (!tk) return;
            if (!costMap[tk]) costMap[tk] = { qty: 0, usd: 0, usdBcv: 0 };
            const tp = String(t.type || t.Tipo || 'BUY').toUpperCase();
            const qty = Number(t.shares || t.qty || t.Titulos || 0);
            const px = Number(t.price || t.priceBs || t.Precio || 0);
            const fee = Number(t.fee || t.feeBs || 0);
            let bs = Number(t.totalBs || t.Total_Bs || 0);
            if (!(bs > 0) && qty > 0 && px > 0) bs = (tp === 'SELL' || tp === 'VENTA') ? Math.max(0, qty * px - fee) : (qty * px + fee);
            const dt = String(t.tradeDate || t.date || t.settleDate || t.Fecha || '').slice(0, 10);

            let rPar = 0;
            if (t.fxManual === true && Number(t.fxParallel || t.rateParallel || t.fx || t.rate || 0) > 0) {
              rPar = Number(t.fxParallel || t.rateParallel || t.fx || t.rate);
            } else if (dt && typeof window.pbvcGetHistParallelForDate === 'function') {
              rPar = Number(window.pbvcGetHistParallelForDate(dt, 0) || 0);
            }
            if (!(rPar > 0)) rPar = Number(t.rateParallel || t.fxParallel || t.fx || t.rate || 0);
            if (!(rPar > 0)) rPar = fxDef;

            let rBcv = 0;
            if (dt && typeof window.pbvcResolveBcvRateAt === 'function') {
              rBcv = Number(window.pbvcResolveBcvRateAt(dt, 0) || 0);
            } else if (dt && typeof window.pbvcGetHistBcvForDate === 'function') {
              rBcv = Number(window.pbvcGetHistBcvForDate(dt, 0) || 0);
            }
            if (!(rBcv > 0)) rBcv = Number(t.rateBcv || t.fxBcv || 0);
            if (!(rBcv > 0)) rBcv = Math.min(fxBcvDef, rPar);
            // Garantiza consistencia económica (BCV <= Paralelo en la misma fecha histórica)
            if (rPar > 0 && rBcv > rPar) rBcv = rPar;

            const explicitUsd = Number(t.totalUsd || t.usd || 0);
            const tUsd = (bs > 0 && rPar > 0) ? (bs / rPar) : (explicitUsd > 0 ? explicitUsd : 0);
            const tUsdBcv = (bs > 0 && rBcv > 0) ? (bs / rBcv) : tUsd;

            if (tp === 'SELL' || tp === 'VENTA') {
              if (costMap[tk].qty > 0 && qty > 0) {
                const sQty = Math.min(qty, costMap[tk].qty);
                const ratio = sQty / costMap[tk].qty;
                costMap[tk].qty = Math.max(0, costMap[tk].qty - sQty);
                costMap[tk].usd = Math.max(0, costMap[tk].usd * (1 - ratio));
                costMap[tk].usdBcv = Math.max(0, costMap[tk].usdBcv * (1 - ratio));
              }
            } else if (tp === 'REVERSE_SPLIT' || tp === 'CONTRASPLIT' || tp === 'SPLIT_INVERSO') {
              const rFact = Number(t.ratio || px || qty || 0);
              if (rFact > 1 && costMap[tk].qty > 0) costMap[tk].qty = costMap[tk].qty / rFact;
              else if (qty > 0 && costMap[tk].qty > 0 && qty < costMap[tk].qty) costMap[tk].qty = qty;
            } else if (tp === 'SPLIT') {
              const sFact = Number(t.ratio || px || qty || 0);
              if (sFact > 0 && costMap[tk].qty > 0) costMap[tk].qty *= sFact;
            } else if (tp === 'STOCK_DIV' || tp === 'DIV_ACCIONES') {
              if (qty > 0) costMap[tk].qty += qty;
            } else if (tp !== 'DIV' && tp !== 'DIVIDEND' && tp !== 'DIVIDENDO') {
              if (qty > 0) costMap[tk].qty += qty;
              if (tUsd > 0) costMap[tk].usd += tUsd;
              if (tUsdBcv > 0) costMap[tk].usdBcv += tUsdBcv;
            }
          });
          return costMap;
        };
      }
      if (typeof window.pbvcLoadParallelHist === 'function') window.pbvcLoadParallelHist();
      if (typeof window.pbvcLoadBcvHist === 'function') window.pbvcLoadBcvHist();
      const costMap = (w.trades && Array.isArray(w.trades) && w.trades.length)
        ? window.pbvcComputeHistoricalCostMap(w.trades, fxLiveNow, fxBcvNow)
        : {};
      let invUsdNow = 0;
      let invBcvNow = 0;
      if (Array.isArray(w.positions) && w.positions.length) {
        w.positions.forEach(p => {
          const cm = costMap[p.ticker];
          const pInv = (cm && cm.usd > 0)
            ? cm.usd
            : ((p.costBs > 0 && fxLiveNow > 0) ? (p.costBs / fxLiveNow) : Number(p.usd || 0));
          const pInvBcv = (cm && cm.usdBcv > 0)
            ? cm.usdBcv
            : ((p.costBs > 0 && fxBcvNow > 0) ? (p.costBs / fxBcvNow) : pInv);
          const livePx = Number(((window.PBVC_LIVE_BY_TK && window.PBVC_LIVE_BY_TK[p.ticker] && window.PBVC_LIVE_BY_TK[p.ticker].price_bs) || p.livePx || p.avgBs || 0));
          const curUsdExact = (livePx > 0 && Number(p.qty || 0) > 0 && fxLiveNow > 0)
            ? ((Number(p.qty) * livePx) / fxLiveNow)
            : Number(p.usd || 0);
          p.invUsdHistExact = pInv;
          p.invUsdHist = Number(pInv.toFixed(2));
          p.invBcvHistExact = pInvBcv;
          invUsdNow += pInv;
          invBcvNow += pInvBcv;
          const pctUsd = pInv > 0 ? (((curUsdExact - pInv) / pInv) * 100) : 0;
          p.chg = (pctUsd >= 0 ? '+' : '') + pctUsd.toFixed(2) + '%';
        });
      } else {
        Object.values(costMap).forEach(v => {
          if (v.qty > 0.0001) {
            invUsdNow += v.usd;
            invBcvNow += (v.usdBcv || v.usd);
          }
        });
      }
      if (!invUsdNow && w.costBs > 0) invUsdNow = w.costBs / fxLiveNow;
      if (!invBcvNow && w.costBs > 0) invBcvNow = w.costBs / fxBcvNow;
      w.invUsdHist = Number(invUsdNow.toFixed(2));
      w.costUsd = w.invUsdHist;
      w.invBcvHist = Number(invBcvNow.toFixed(2));
      const kpiInvSub = document.getElementById('kpi-inv-sub');
      if (kpiInvSub) {
        kpiInvSub.textContent = `A BCV: $${invBcvNow.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} · Bs. ${(w.costBs || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      }
      if (typeof window.pbvcRenderSalidaAndDividends === 'function') window.pbvcRenderSalidaAndDividends();
      const distBadge = document.getElementById('dist-assets-badge');
      if (distBadge) {
        const pCnt = (w.positions || []).length;
        distBadge.textContent = pCnt + (pCnt === 1 ? ' Activo' : ' Activos');
      }
      const spreadPills = document.getElementById('pbvc-spread-pills');
      if (spreadPills) {
        const posList = Array.isArray(w.positions) ? w.positions : [];
        if (!posList.length) {
          spreadPills.innerHTML = '<span class="muted">Sin posiciones activas en esta cartera para analizar liquidez.</span>';
        } else {
          spreadPills.innerHTML = posList.map(p => {
            const live = (window.PBVC_LIVE_BY_TK && window.PBVC_LIVE_BY_TK[p.ticker]) || {};
            const bid = Number(live.bid_price || 0), ask = Number(live.ask_price || 0);
            const sp = (bid > 0 && ask > 0 && ask >= bid) ? (((ask - bid) / ask) * 100) : null;
            if (sp === null) return `<span class="rounded-lg border border-slate-500/30 bg-slate-500/10 px-2.5 py-1 font-bold muted">${p.ticker}: Sin puntas vivas</span>`;
            const cls = sp <= 3 ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' : (sp <= 6 ? 'border-amber-500/40 bg-amber-500/10 text-amber-300' : 'border-rose-500/40 bg-rose-500/10 text-rose-300');
            const lbl = sp <= 3 ? 'Sano' : (sp <= 6 ? 'Moderado' : 'Caro · Lee antes de salir');
            return `<span class="rounded-lg border ${cls} px-2.5 py-1 font-bold">${p.ticker}: Spread ${sp.toFixed(1).replace('.', ',')}% (${lbl})</span>`;
          }).join('');
        }
      }
      const advBadge = document.getElementById('pbvc-advisor-badge');
      const advBody = document.getElementById('pbvc-advisor-body');
      if (advBadge && advBody) {
        const posList = Array.isArray(w.positions) ? w.positions : [];
        if (!posList.length) {
          advBadge.textContent = 'Cartera vacía';
          advBadge.className = 'rounded-full bg-slate-500/20 px-2 py-0.5 text-[10px] font-bold muted';
          advBody.textContent = 'Añade tu primera operación en Inversión y Órdenes o desde Ceiba para activar el análisis de rebalanceo de esta cartera.';
        } else {
          const totalU = posList.reduce((s, p) => s + Number(p.usd || 0), 0) || 1;
          const sortedP = posList.slice().sort((a, b) => (b.usd || 0) - (a.usd || 0));
          const top = sortedP[0];
          const topW = ((top.usd || 0) / totalU) * 100;
          const targetEq = 100 / posList.length;
          const isUnbal = posList.length > 1 && Math.abs(topW - targetEq) > 8;
          advBadge.textContent = isUnbal ? 'Cartera Desbalanceada' : 'Balance Saludable';
          advBadge.className = isUnbal
            ? 'rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-400'
            : 'rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-400';
          advBody.innerHTML = posList.length === 1
            ? `Tienes <strong>1 activo (${top.ticker})</strong> representando el <strong>100%</strong> de esta cartera. Considera diversificar en otro sector BVC cuando añadas capital.`
            : `Tu mayor posición es <strong>${top.ticker}</strong> con <strong>${topW.toFixed(1).replace('.', ',')}%</strong> (referencia equitativa: ${targetEq.toFixed(1).replace('.', ',')}%). Usa el simulador de capital disponible para equilibrar tus aportes.`;
        }
      }
      const advThermo = document.getElementById('pbvc-advisor-thermo');
      if (advThermo) {
        const posList = Array.isArray(w.positions) ? w.positions : [];
        if (!posList.length) {
          advThermo.textContent = 'Sin posiciones aún en esta cartera';
          advThermo.className = 'font-bold muted';
        } else if (posList.length === 1) {
          advThermo.textContent = `Concentrada 100% en ${posList[0].ticker}`;
          advThermo.className = 'font-bold text-amber-400';
        } else {
          const totalU = posList.reduce((s, p) => s + Number(p.usd || 0), 0) || 1;
          const eq = 100 / posList.length;
          const sortedP = posList.slice().sort((a, b) => (b.usd || 0) - (a.usd || 0));
          const top = sortedP[0], low = sortedP[sortedP.length - 1];
          const topDiff = ((top.usd || 0) / totalU) * 100 - eq;
          const lowDiff = ((low.usd || 0) / totalU) * 100 - eq;
          const unbal = Math.abs(topDiff) > 8 || Math.abs(lowDiff) > 8;
          advThermo.textContent = (unbal ? 'Desbalanceada' : 'Equilibrada')
            + ` · Mayor peso: ${top.ticker} (${topDiff >= 0 ? '+' : ''}${topDiff.toFixed(1).replace('.', ',')}%) · Menor peso: ${low.ticker} (${lowDiff >= 0 ? '+' : ''}${lowDiff.toFixed(1).replace('.', ',')}%)`;
          advThermo.className = 'font-bold ' + (unbal ? 'text-amber-400' : 'text-emerald-400');
        }
      }
      const secEl = document.getElementById('pbvc-sector-balance');
      if (secEl) {
        const posList = Array.isArray(w.positions) ? w.positions : [];
        const baseSectors = ['Banca y Finanzas', 'Alimentos y Bebidas', 'Mercado de Valores', 'Industria y Manufactura', 'Telecomunicaciones y Servicios', 'Inmobiliario'];
        if (!posList.length) {
          secEl.innerHTML = '<div class="muted text-[11.5px] py-2">Sin posiciones registradas en esta cartera.</div>'
            + baseSectors.map(s => `<div class="flex justify-between muted text-[11px]"><span>${s}</span><span>0,0%</span></div>`).join('');
        } else {
          const secTotals = {};
          let totU = 0;
          const secFallback = {
            'ABC.A':'Banca y Finanzas','BNC':'Banca y Finanzas','BPV':'Banca y Finanzas','BVC':'Banca y Finanzas','BVL':'Banca y Finanzas','MVZ.A':'Banca y Finanzas','MVZ.B':'Banca y Finanzas',
            'BVCC':'Mercado de Valores','CCP.B':'Mercado de Valores','FFV.A':'Mercado de Valores','FFV.B':'Mercado de Valores','GMC.B':'Mercado de Valores','ICP.B':'Mercado de Valores','IMP.A':'Mercado de Valores','IMP.B':'Mercado de Valores','MTC.B':'Mercado de Valores','PCP.B':'Mercado de Valores','PER':'Mercado de Valores','PIV.A':'Mercado de Valores','PIV.B':'Mercado de Valores','RFM':'Mercado de Valores','VNA.B':'Mercado de Valores',
            'ALZ.B':'Alimentos y Bebidas','EFE':'Alimentos y Bebidas','PGR':'Alimentos y Bebidas','PTN':'Alimentos y Bebidas','RST':'Alimentos y Bebidas','RST.B':'Alimentos y Bebidas',
            'CCR':'Industria y Manufactura','CGQ':'Industria y Manufactura','CRM.A':'Industria y Manufactura','DOM':'Industria y Manufactura','ENV':'Industria y Manufactura','FNC':'Industria y Manufactura','FNV':'Industria y Manufactura','GZL':'Industria y Manufactura','GZL.A':'Industria y Manufactura','GZL.B':'Industria y Manufactura','MPA':'Industria y Manufactura','SVS':'Industria y Manufactura','TPG':'Industria y Manufactura',
            'ARC.A':'Inmobiliario','ARC.B':'Inmobiliario','IVC.A':'Inmobiliario','IVC.B':'Inmobiliario',
            'CIE':'Telecomunicaciones y Servicios','TDV.D':'Telecomunicaciones y Servicios','VMV.B':'Telecomunicaciones y Servicios'
          };
          posList.forEach(p => {
            const tk = String(p.ticker || '').toUpperCase();
            const u = Number(p.usd || 0);
            const sec = (typeof TICKER_SECTORS !== 'undefined' && TICKER_SECTORS && TICKER_SECTORS[tk]) || secFallback[tk] || 'Otros / Servicios';
            secTotals[sec] = (secTotals[sec] || 0) + u;
            totU += u;
          });
          const activeSecs = Object.entries(secTotals).sort((a, b) => b[1] - a[1]);
          const barColors = [
            { txt: 'text-sky-400', bg: 'bg-sky-400' },
            { txt: 'text-emerald-400', bg: 'bg-emerald-400' },
            { txt: 'text-amber-400', bg: 'bg-amber-400' },
            { txt: 'text-purple-400', bg: 'bg-purple-400' },
            { txt: 'text-rose-400', bg: 'bg-rose-400' }
          ];
          const secPcts = window.pbvcAllocPct1(activeSecs.map(([, val]) => val));
          const activeHtml = activeSecs.map(([sec, val], i) => {
            const pct = secPcts[i] || 0;
            const c = barColors[i % barColors.length];
            const valFmt = '$' + val.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            return `<div><div class="flex justify-between font-bold mb-0.5"><span>${sec}</span><span class="${c.txt}">${pct.toFixed(1).replace('.', ',')}% (<span class="sensitive">${valFmt}</span>)</span></div><div class="h-1.5 rounded-full card-2 overflow-hidden"><div class="h-full ${c.bg}" style="width:${Math.min(100, pct).toFixed(1)}%"></div></div></div>`;
          }).join('');
          const missingHtml = baseSectors.filter(s => !secTotals[s]).map(s => `<div class="flex justify-between muted text-[11px]"><span>${s}</span><span>0,0% (Falta)</span></div>`).join('');
          secEl.innerHTML = activeHtml + (missingHtml ? '<div class="pt-1 space-y-1">' + missingHtml + '</div>' : '');
        }
      }
      const hmEl = document.getElementById('pbvc-wallet-heatmap');
      if (hmEl) {
        const posList = Array.isArray(w.positions) ? w.positions : [];
        if (!posList.length) {
          hmEl.innerHTML = '<div class="col-span-full muted text-[11.5px] font-normal py-4 card-2 rounded-xl">Sin posiciones en esta cartera aún.</div>';
        } else {
          hmEl.innerHTML = posList.map(p => {
            const chgNum = parseFloat(String(p.chg || '0').replace('%', '').replace(',', '.')) || 0;
            const bgCls = chgNum >= 15 ? 'bg-emerald-600/85' : (chgNum >= 0 ? 'bg-emerald-500/65' : (chgNum <= -10 ? 'bg-rose-600/85' : 'bg-rose-500/70'));
            const chgTxt = (chgNum >= 0 ? '+' : '') + chgNum.toFixed(1).replace('.', ',') + '%';
            const usdTxt = '$' + Math.round(Number(p.usd || 0)).toLocaleString('es-VE');
            return `<div class="rounded-xl p-3 ${bgCls} text-white">${p.ticker}<div class="text-[10.5px] font-normal">${chgTxt} · <span class="sensitive">${usdTxt}</span></div></div>`;
          }).join('');
        }
      }
      const kpiAssets = document.getElementById('kpi-assets-count');
      if (kpiAssets) {
        const cnt = (w.positions || []).length;
        kpiAssets.textContent = cnt + (cnt === 1 ? ' empresa' : ' empresas');
      }
      const kpiInvEl = document.getElementById('kpi-inv');
      if (kpiInvEl) kpiInvEl.textContent = '$' + invUsdNow.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const mcNetEl = document.getElementById('mc-wallet-net');
      if (mcNetEl) mcNetEl.textContent = '$' + (w.usd || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const spBar = document.getElementById('resumen-spreads-bar');
      if (spBar) {
        if (w.positions && w.positions.length && window.PBVC_LIVE_BY_TK) {
          const badges = w.positions.map(p => {
            const lv = window.PBVC_LIVE_BY_TK[p.ticker] || {};
            const bid = Number(lv.bid_price || 0), ask = Number(lv.ask_price || 0);
            if (bid > 0 && ask > 0 && ask >= bid) {
              const sp = ((ask - bid) / ask) * 100;
              const cls = sp <= 3 ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' : sp <= 6 ? 'border-amber-500/40 bg-amber-500/10 text-amber-300' : 'border-rose-500/40 bg-rose-500/10 text-rose-300';
              return `<span class="rounded-lg border ${cls} px-2.5 py-1 font-bold">${p.ticker}: Spread ${sp.toFixed(1)}%</span>`;
            }
            return `<span class="rounded-lg border border-slate-600/50 bg-slate-700/30 px-2.5 py-1 font-bold muted">${p.ticker}: Sin puntas</span>`;
          }).join('');
          spBar.innerHTML = `<span class="font-extrabold text-amber-400">💧 Lectura de Puntas / Liquidez en tu Cartera:</span>${badges}`;
        } else {
          spBar.innerHTML = `<span class="font-extrabold text-amber-400">💧 Lectura de Puntas / Liquidez en tu Cartera:</span><span class="muted">Sin posiciones cargadas.</span>`;
        }
      }
      document.getElementById('kpi-usd').textContent = '$' + (w.usd || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const curBcv = fxBcvNow > 0 ? ((w.bs || 0) / fxBcvNow) : 0;
      document.getElementById('kpi-bs').textContent = `A BCV: $${curBcv.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} · Bs. ${(w.bs || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const realGainUsd = (w.usd || 0) - invUsdNow;
      const realGainPct = invUsdNow > 0 ? (realGainUsd / invUsdNow) * 100 : 0;
      const kpiVarEl = document.getElementById('kpi-var');
      if (kpiVarEl) {
        kpiVarEl.textContent = `${realGainPct >= 0 ? '+' : ''}${realGainPct.toFixed(2)}% real · ${realGainUsd >= 0 ? '+$' : '-$'}${Math.abs(realGainUsd).toFixed(2)}`;
        kpiVarEl.classList.toggle('text-rose-400', realGainUsd < 0);
        kpiVarEl.classList.toggle('text-emerald-400', realGainUsd >= 0);
      }
      const kpiVarSub = document.getElementById('kpi-var-sub');
      if (kpiVarSub) {
        const nomBsGain = (w.bs || 0) - (w.costBs || 0);
        const nomBsPct = (w.costBs || 0) > 0 ? (nomBsGain / w.costBs) * 100 : 0;
        kpiVarSub.textContent = `Nominal Bs.: ${nomBsPct >= 0 ? '+' : ''}${nomBsPct.toFixed(2)}% (${nomBsGain >= 0 ? '+' : '-'}Bs. ${Math.abs(nomBsGain).toLocaleString('es-VE', { maximumFractionDigits: 2 })})`;
        kpiVarSub.classList.toggle('text-rose-400', nomBsGain < 0);
        kpiVarSub.classList.toggle('text-emerald-400', nomBsGain >= 0);
      }
      document.getElementById('positions-body').innerHTML = w.positions.map((p, idx) => `<tr><td class="px-3 py-2 font-extrabold">${p.ticker}</td><td class="px-3 py-2 text-right sensitive">${p.qty.toLocaleString('en-US')}</td><td class="px-3 py-2 text-right"><input type="number" step="0.01" data-pos-price-tk="${p.ticker}" value="${Number(p.liveBs || p.avgBs).toFixed(2)}" class="input-field !py-1 !px-2 text-right w-24 inline-block font-bold" /></td><td class="px-3 py-2 text-right font-bold sensitive">$${p.usd.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td><td class="px-3 py-2 text-right font-bold sensitive ${p.chg.startsWith('-') ? 'text-rose-400' : 'text-emerald-400'}">${p.chg}</td><td class="px-3 py-2 text-right"><button onclick="deletePos(${idx})" class="text-rose-400 hover:underline">Borrar</button></td></tr>`).join('');
      // Actualiza barras de Distribución por Acción con posiciones reales
      const distListEl = document.getElementById('dist-bars-list');
      if (distListEl) {
        const barColors = ['bg-amber-400', 'bg-sky-400', 'bg-violet-400', 'bg-emerald-400', 'bg-rose-400'];
        const distPcts = window.pbvcAllocPct1(w.positions.map(p => Number(p.usd) || 0));
        distListEl.innerHTML = w.positions.length ? w.positions.map((p, idx) => {
          const wt = distPcts[idx] || 0;
          const isNeg = String(p.chg || '').startsWith('-');
          return `<div class="card-2 rounded-lg p-2"><div class="flex justify-between font-bold"><span>${p.ticker} <span class="muted font-normal">· <span class="sensitive">${Number(p.qty).toLocaleString('es-VE')} títulos · $${Number(p.usd).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span></span></span><span>${wt.toFixed(1)}% <span class="${isNeg ? 'text-rose-400' : 'text-emerald-400'}">(${p.chg})</span></span></div><div class="text-[10.5px] muted">Costo prom: Bs. ${Number(p.avgBs).toFixed(2)} · Precio ref: Bs. ${Number(p.liveBs || p.avgBs).toFixed(2)}</div><div class="h-1.5 rounded-full bg-slate-700 mt-1 overflow-hidden"><div class="h-full ${barColors[idx % barColors.length]}" style="width:${wt.toFixed(1)}%"></div></div></div>`;
        }).join('') : '<div class="text-xs muted p-2">Sin posiciones en esta cartera.</div>';
      }
      // Actualiza gráficas de Contraste y Distribución en vivo
      if (charts && charts.contrast) {
        charts.contrast.data.labels = w.positions.map(p => p.ticker);
        charts.contrast.data.datasets[0].data = w.positions.map(p => Number((p.invUsdHist || ((p.costBs || (p.qty * p.avgBs)) / fxLiveNow)).toFixed(2)));
        charts.contrast.data.datasets[1].data = w.positions.map(p => Number((p.usd || 0).toFixed(2)));
        charts.contrast.update();
      }
      if (charts && charts.dist) {
        charts.dist.data.labels = w.positions.map(p => p.ticker);
        charts.dist.data.datasets[0].data = w.positions.map(p => Number((p.usd || 0).toFixed(2)));
        charts.dist.update();
      }
      renderNews();
    }

    function renderTicker() {
      const tr = document.getElementById('pbvc-live-ticker-track');
      if (!tr || !Array.isArray(MARKET_STOCKS) || !MARKET_STOCKS.length) return;
      const items = MARKET_STOCKS.slice(0, 12).map(s => {
        const neg = String(s.chg || '').startsWith('-');
        return `<span class="cursor-pointer" onclick="openStockAnalysis('${s.tk}')"><strong>${s.tk}</strong> Bs. ${Number(s.px).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span class="${neg ? 'text-rose-400' : 'text-emerald-400'}">${s.chg}</span></span>`;
      }).join('');
      tr.innerHTML = items + items;
    }



    function openStockAnalysis(tk) {
      const sel = document.getElementById('ficha-select');
      if (sel && [...sel.options].some(o => o.value === tk)) sel.value = tk;
      setView('ficha');
      renderStockFicha();
    }

    function renderStockFicha() {
      const tk = document.getElementById('ficha-select')?.value || 'MPA';
      const s = MARKET_STOCKS.find(x => x.tk === tk) || MARKET_STOCKS[0];
      document.getElementById('ficha-price').textContent = 'Bs. ' + s.px.toFixed(2);
      document.getElementById('ficha-chg').textContent = s.chg;
      document.getElementById('ficha-sma').textContent = 'Bs. ' + s.sma.toFixed(2);
      document.getElementById('ficha-vol').textContent = s.vol;
      if (charts.ficha) {
        const base = s.px * 0.82;
        const pts = [0.98,0.97,0.96,0.90,0.99,0.98,0.95,0.95,0.93,0.93,0.96,1.01,1.06,1.08,1.08,1.08,1.08,1.08,1.11,1.22].map(f => +(base * f).toFixed(2));
        charts.ficha.data.datasets[0].label = `${tk} (Bs.)`;
        charts.ficha.data.datasets[0].data = pts;
        charts.ficha.data.datasets[1].data = pts.map((v, i) => +(s.sma * (0.94 + i * 0.003)).toFixed(2));
        charts.ficha.update();
      }
    }

    const DUEL_SERIES = {
      MPA:  { color:'#10B981', data:[0,-0.4,-8.2,0.9,-2.4,-4.9,-1.6,2.9,7.3,8.4,8.6,8.6,8.6,7.1,8.9,10.2,9.8,11.8,12.2,24.17] },
      BNC:  { color:'#C89B4F', data:[0,1.2,0.5,2.8,1.9,4.1,3.3,5.0,4.2,6.8,8.1,7.4,9.2,10.5,9.8,11.4,13.0,12.1,14.5,16.8] },
      BVCC: { color:'#38BDF8', data:[0,-0.8,0.4,1.1,2.0,1.5,0.9,2.4,3.1,2.8,4.0,5.2,4.7,6.1,5.9,7.0,6.5,7.8,8.6,9.4] },
      'TDV.D':{ color:'#F59E0B', data:[0,0.6,-1.2,1.5,2.2,0.8,1.9,3.4,2.7,4.5,5.1,4.3,6.0,5.4,7.2,8.1,7.6,9.3,10.4,12.1] },
      BPV:  { color:'#EC4899', data:[0,0.4,1.1,0.3,1.8,2.5,1.7,3.1,3.8,4.2,5.0,4.6,5.8,6.3,7.1,6.8,8.0,8.7,9.5,11.2] },
      'MVZ.A':{ color:'#22D3EE', data:[0,-0.5,0.2,0.9,0.4,1.3,1.9,1.1,2.2,2.8,3.1,2.9,3.6,4.0,3.8,4.5,5.1,5.6,6.0,6.7] },
      RST:  { color:'#A855F7', data:[0,0.5,-1.1,-0.6,-2.3,-1.8,-3.0,-2.1,-1.5,-2.9,-3.4,-2.0,-1.2,-2.6,-3.1,-1.9,-2.8,-1.6,-1.9,-2.15] },
      DOM:  { color:'#F43F5E', data:[0,-1.0,-0.4,-2.1,-1.5,-3.2,-2.8,-4.0,-3.5,-2.9,-4.1,-3.8,-4.5,-3.9,-4.8,-5.1,-4.2,-4.6,-5.0,-5.4] }
    };
    const PBVC_DUEL_SLOTS_KEY = 'pbvc_duel_slots_v2';
    const PBVC_DUEL_MODE_KEY = 'pbvc_duel_mode_v2';
    const DEFAULT_DUEL_SLOTS = { 1: [], 2: [], 3: [] };

    function pbvcLoadDuelSlots() {
      try {
        const raw = localStorage.getItem(PBVC_DUEL_SLOTS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') return parsed;
        }
        // Migración desde clave previa si existía
        const legacy = localStorage.getItem('pbvc_duel_tickers_v2');
        if (legacy) {
          const arr = JSON.parse(legacy);
          if (Array.isArray(arr)) return Object.assign({}, DEFAULT_DUEL_SLOTS, { 3: arr });
        }
      } catch (_) {}
      return Object.assign({}, DEFAULT_DUEL_SLOTS);
    }

    function pbvcPersistDuelState() {
      try {
        const mode = (typeof activeDuelModeNum !== 'undefined') ? activeDuelModeNum : 3;
        const slots = pbvcLoadDuelSlots();
        slots[mode] = Array.isArray(activeDuelTickers) ? activeDuelTickers.slice() : [];
        localStorage.setItem(PBVC_DUEL_SLOTS_KEY, JSON.stringify(slots));
        localStorage.setItem(PBVC_DUEL_MODE_KEY, String(mode));
        localStorage.setItem('pbvc_duel_tickers_v2', JSON.stringify(slots[mode]));
        if (typeof window.pbvcSaveAllNow === 'function') {
          window.pbvcSaveAllNow(function (st) {
            st.duelSlots = slots;
            st.duelMode = mode;
          });
        }
      } catch (_) {}
    }

    let _initDuelMode = 3;
    try { _initDuelMode = Number(localStorage.getItem(PBVC_DUEL_MODE_KEY) || 3) || 3; } catch (_) {}
    let _initSlots = pbvcLoadDuelSlots();
    let activeDuelTickers = Array.isArray(_initSlots[_initDuelMode]) ? _initSlots[_initDuelMode].slice() : [];

    function pbvcExtractLegacyTickers(src) {
      if (!src) return null;
      if (Array.isArray(src)) {
        const list = src.map(function (it) {
          if (typeof it === 'string') return it.trim().toUpperCase();
          if (it && typeof it === 'object') return String(it.ticker || it.tk || it.symbol || '').trim().toUpperCase();
          return '';
        }).filter(Boolean);
        return list.length ? Array.from(new Set(list)) : null;
      }
      if (typeof src === 'object') {
        const tks = [];
        ['a','b','tkA','tkB','tickerA','tickerB','left','right','stockA','stockB'].forEach(function (k) {
          if (typeof src[k] === 'string' && src[k].trim()) tks.push(src[k].trim().toUpperCase());
        });
        if (Array.isArray(src.tickers)) src.tickers.forEach(function (t) { if (t) tks.push(String(t).trim().toUpperCase()); });
        if (Array.isArray(src.items)) src.items.forEach(function (it) {
          const t = typeof it === 'string' ? it : (it && (it.ticker || it.tk || it.symbol));
          if (t) tks.push(String(t).trim().toUpperCase());
        });
        return tks.length ? Array.from(new Set(tks)) : null;
      }
      return null;
    }

    window.pbvcApplyCloudDuels = function (stateObj) {
      if (!stateObj || typeof stateObj !== 'object') return;
      var slots = null;
      // 1. Si el usuario ya guardó duelSlots en v2.0 en la nube, respetarlos fielmente (incluso si vació alguno a [])
      if (stateObj.duelSlots && typeof stateObj.duelSlots === 'object') {
        slots = Object.assign({}, DEFAULT_DUEL_SLOTS, stateObj.duelSlots);
      } else {
        // 2. Migración automática de duelos VS existentes de usuarios v1.9.10 (vsMultiItems, vsSession, vs2Session, etc.)
        var s1 = pbvcExtractLegacyTickers(stateObj.vsSession || stateObj.vs1 || stateObj.vsStocks);
        var s2 = pbvcExtractLegacyTickers(stateObj.vs2Session || stateObj.vs2 || stateObj.vs2Stocks);
        var s3 = pbvcExtractLegacyTickers(stateObj.vsMultiItems || stateObj.vsMulti);
        if (s1 || s2 || s3) {
          slots = {
            1: s1 || DEFAULT_DUEL_SLOTS[1].slice(),
            2: s2 || DEFAULT_DUEL_SLOTS[2].slice(),
            3: s3 || DEFAULT_DUEL_SLOTS[3].slice()
          };
        }
      }
      if (!slots) return;
      try { localStorage.setItem(PBVC_DUEL_SLOTS_KEY, JSON.stringify(slots)); } catch (_) {}
      var mode = (stateObj.duelMode && [1,2,3].includes(Number(stateObj.duelMode)))
        ? Number(stateObj.duelMode)
        : (typeof activeDuelModeNum !== 'undefined' ? activeDuelModeNum : 3);
      if (typeof activeDuelModeNum !== 'undefined') activeDuelModeNum = mode;
      activeDuelTickers = Array.isArray(slots[mode]) ? slots[mode].slice() : [];
      if (typeof renderDuelChart === 'function') renderDuelChart();
    };

    function setDuelPreset(list, label) {
      activeDuelTickers = Array.isArray(list) ? [...list] : [];
      pbvcPersistDuelState();
      renderDuelChart();
      if (label) showToast(label);
    }
    function addDuelTicker() {
      const tk = document.getElementById('duel-add-select').value;
      if (activeDuelTickers.includes(tk)) { showToast(tk + ' ya está en la batalla'); return; }
      const isFreeDuel = (typeof activeDuelModeNum !== 'undefined' && activeDuelModeNum !== 3);
      if (isFreeDuel && activeDuelTickers.length >= 2) {
        showToast('Duelo #' + activeDuelModeNum + ' (FREE) admite máximo 2 acciones. Usa Duelo #3 Multi-VS (PRO) para 3 a 5 acciones.');
        return;
      }
      if (activeDuelTickers.length >= 5) { showToast('Máximo 5 acciones en Duelo #3 Multi-VS'); return; }
      activeDuelTickers.push(tk);
      try { localStorage.setItem('pbvc_duel_mode_' + activeDuelModeNum, JSON.stringify(activeDuelTickers)); } catch (_) {}
      pbvcPersistDuelState();
      renderDuelChart();
      showToast(tk + ' añadido al VS');
    }
    function getOrBuildDuelSeries(tk) {
      if (DUEL_SERIES[tk] && Array.isArray(DUEL_SERIES[tk].data) && DUEL_SERIES[tk].data.length) {
        return DUEL_SERIES[tk];
      }
      var palette = ['#10B981','#38BDF8','#F59E0B','#F43F5E','#A855F7','#EC4899','#14B8A6','#FB923C','#84CC16','#6366F1'];
      var hash = 0;
      for (var i = 0; i < tk.length; i++) hash = ((hash << 5) - hash) + tk.charCodeAt(i);
      var color = palette[Math.abs(hash) % palette.length];
      var live = (window.PBVC_LIVE_BY_TK && window.PBVC_LIVE_BY_TK[tk]) || {};
      var h20 = Array.isArray(live.history_20) ? live.history_20.map(function (v) {
        return typeof v === 'number' ? v : Number((v && (v.price_bs || v.price || v.close || v.value)) || 0);
      }).filter(function (v) { return v > 0; }) : [];
      var dataArr = [];
      if (h20.length >= 2) {
        var base = h20[0];
        dataArr = h20.slice(-20).map(function (v) { return Number((((v - base) / base) * 100).toFixed(2)); });
        while (dataArr.length < 20) dataArr.unshift(0);
      } else {
        var chg = Number(live.change_pct || 0);
        dataArr = Array.from({ length: 20 }, function (_, idx) { return idx === 19 ? Number(chg.toFixed(2)) : 0; });
      }
      DUEL_SERIES[tk] = { color: color, data: dataArr };
      return DUEL_SERIES[tk];
    }

    function removeDuelTicker(tk) {
      activeDuelTickers = activeDuelTickers.filter(x => x !== tk);
      pbvcPersistDuelState();
      renderDuelChart();
    }
    function renderDuelChart() {
      const chips = document.getElementById('duel-chips');
      const cards = document.getElementById('duel-cards');
      const conc = document.getElementById('duel-conclusion');
      if (!chips) return;
      if (!activeDuelTickers.length) {
        chips.innerHTML = '<span class="text-xs muted">Sin acciones seleccionadas · Elige acciones arriba y pulsa <strong>+ Añadir al VS</strong> para armar tu duelo.</span>';
        if (cards) cards.innerHTML = '';
        if (conc) conc.innerHTML = '<strong>Duelo sin acciones aún:</strong> añade 2 o más empresas arriba para graficar su desempeño diario.';
        const tickColor = document.body.classList.contains('theme-light') ? '#334155' : '#94a3b8';
        const gridColor = document.body.classList.contains('theme-light') ? 'rgba(16,35,63,0.1)' : 'rgba(148,163,184,0.14)';
        if (charts.duelo) { try { charts.duelo.destroy(); } catch (_) {} charts.duelo = null; }
        const dCanvas = document.getElementById('chart-duelo-multi');
        if (dCanvas && typeof Chart !== 'undefined') {
          const dLabels = Array.from({ length: 20 }, (_, i) => 'D' + (i + 1));
          charts.duelo = new Chart(dCanvas, {
            type: 'line',
            data: { labels: dLabels, datasets: [] },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              plugins: { legend: { display: false } },
              scales: {
                x: { ticks: { color: tickColor, font: { size: 10 } }, grid: { color: gridColor } },
                y: { suggestedMin: -5, suggestedMax: 5, ticks: { color: tickColor, font: { size: 10 }, callback: function (v) { return v + '%'; } }, grid: { color: gridColor } }
              }
            }
          });
        }
        return;
      }
      chips.innerHTML = activeDuelTickers.map(tk => {
        const s = getOrBuildDuelSeries(tk);
        return `<span class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold card" style="border-color:${s.color}">
          <span class="w-2 h-2 rounded-full" style="background:${s.color}"></span>${tk}
          <button onclick="removeDuelTicker('${tk}')" class="muted hover:text-rose-400">✕</button>
        </span>`;
      }).join('');

      const stats = activeDuelTickers.map(tk => {
        const s = getOrBuildDuelSeries(tk);
        const arr = s.data || [0];
        const last = arr[arr.length - 1];
        const minV = Math.min(...arr), maxV = Math.max(...arr);
        return { tk, color: s.color || '#10B981', last, range: +(maxV - minV).toFixed(2), minV };
      }).sort((a, b) => b.last - a.last);

      cards.innerHTML = stats.map(st => `
        <div class="card-2 rounded-xl p-2.5">
          <div class="font-extrabold" style="color:${st.color}">${st.tk}</div>
          <div class="text-sm font-black ${st.last >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${st.last >= 0 ? '+' : ''}${st.last.toFixed(2)}%</div>
          <div class="text-[10px] muted">Amplitud: ${st.range}%</div>
        </div>
      `).join('');

      const leader = stats[0], second = stats[1], laggard = stats[stats.length - 1];
      const mostVol = [...stats].sort((a, b) => b.range - a.range)[0];
      const spread = second ? +(leader.last - second.last).toFixed(2) : 0;
      conc.innerHTML = `
        <div class="font-extrabold" style="color: var(--gold);">Conclusión del Análisis Diario (20 sesiones)</div>
        <p class="muted leading-relaxed"><strong>${leader.tk}</strong> lidera la batalla con <strong>${leader.last >= 0 ? '+' : ''}${leader.last.toFixed(2)}%</strong>, superando por <strong>+${spread}%</strong> a <strong>${second ? second.tk : '-'}</strong>. La mayor oscilación diaria fue en <strong>${mostVol.tk}</strong> (amplitud de ${mostVol.range}%, piso de ${mostVol.minV}%), mientras que <strong>${laggard.tk}</strong> mostró el desempeño más rezagado (${laggard.last >= 0 ? '+' : ''}${laggard.last.toFixed(2)}%).</p>
      `;

      if (!window.Chart) return;
      const tickColor = document.body.classList.contains('theme-light') ? '#52637A' : '#94A3B8';
      const gridColor = document.body.classList.contains('theme-light') ? 'rgba(16,35,63,0.1)' : 'rgba(148,163,184,0.14)';
      if (charts.duelo) charts.duelo.destroy();
      const dLabels = Array.from({ length: 20 }, (_, i) => 'D' + (i + 1));
      charts.duelo = new Chart(document.getElementById('chart-duelo-multi'), {
        type: 'line',
        data: {
          labels: dLabels,
          datasets: activeDuelTickers.map(tk => {
            const s = getOrBuildDuelSeries(tk);
            return {
              label: tk + ' (%)',
              data: s.data,
              borderColor: s.color,
              tension: 0,
              pointRadius: 2.5
            };
          })
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: tickColor, boxWidth: 10, font: { size: 10 } } } }, scales: { x: { ticks: { color: tickColor, font: { size: 10 } }, grid: { color: gridColor } }, y: { ticks: { color: tickColor, font: { size: 10 } }, grid: { color: gridColor } } } }
      });
    }

    let calMonthIdx = 11, calYear = 2026; // Dic 2026
    const MONTHS_ES = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];
    function shiftCalMonth(delta) {
      calMonthIdx += delta;
      if (calMonthIdx < 0) { calMonthIdx = 11; calYear--; }
      if (calMonthIdx > 11) { calMonthIdx = 0; calYear++; }
      renderCalendarEvents();
    }
    function renderCalendarEvents() {
      const title = document.getElementById('cal-month-title');
      const grid = document.getElementById('cal-grid');
      if (title) title.textContent = `${MONTHS_ES[calMonthIdx]} ${calYear}`;
      if (grid) {
        const firstDay = (new Date(calYear, calMonthIdx, 1).getDay() + 6) % 7; // Lunes = 0
        const daysInMonth = new Date(calYear, calMonthIdx + 1, 0).getDate();
        let cells = '';
        for (let i = 0; i < firstDay; i++) cells += '<span></span>';
        for (let d = 1; d <= daysInMonth; d++) {
          const isToday = calYear === 2026 && calMonthIdx === 11 && d === 29;
          const hasEv = (calYear === 2026 && calMonthIdx === 11 && (d === 23 || d === 29)) || (calYear === 2027 && calMonthIdx === 0 && (d === 2 || d === 15));
          cells += `<button onclick="showToast('${d} ${MONTHS_ES[calMonthIdx].slice(0,3)}: ${hasEv ? 'Evento bursátil agendado' : 'Sin eventos'}')" class="py-1 rounded ${isToday ? 'border border-blue-400 font-black' : 'hover:bg-amber-500/15'} ${hasEv ? 'text-emerald-400 font-extrabold' : ''}">${d}${hasEv ? '•' : ''}</button>`;
        }
        grid.innerHTML = cells;
      }
      document.getElementById('cal-events-list').innerHTML = CAL_EVENTS.map(e => `
        <div class="rounded-lg p-1.5" style="background: var(--gold-soft);"><strong>${e.date}:</strong> ${e.text}</div>
      `).join('');
    }

    function toggleGroup(id, btn) {
      const el = document.getElementById(id);
      const hidden = el.classList.toggle('hidden');
      const icon = btn.querySelector('svg');
      if (icon) icon.style.transform = hidden ? 'rotate(-90deg)' : 'rotate(0deg)';
    }

    function setView(view, btn) {
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
      const t = btn || document.querySelector(`.nav-btn[data-view="${view}"]`); if (t) t.classList.add('active');
      document.querySelectorAll('.app-pane').forEach(p => p.classList.add('hidden'));
      const target = document.getElementById('pane-' + view);
      if (target) target.classList.remove('hidden');
      const titles = { resumen:'Resumen', inversion:'Inversión y Órdenes', perfil:'Mi Perfil y Referidos', cierre:'Mercado Vivo y Cierre', ficha:'Análisis de Acción (PRO)', treemap:'Mapa Calor Treemap', duelos:'Duelos VS · Multi-Acción', finanzas:'Finanzas y Dividendos', noticias:'Noticias y Alertas', montecarlo:'Simulación Monte Carlo', backtest:'Backtesting', calculadoras:'Calculadoras y BCV', ceiba:'Ceiba IA', seo:'Público y SEO' };
      document.getElementById('header-view-name').textContent = titles[view] || view;
      setTimeout(() => { initChartsFor(view); if (view === 'calculadoras' && typeof window.calcFx === 'function') window.calcFx(); }, 30);
      if (window.innerWidth < 1024) toggleDrawer(false);
    }

    function initChartsFor(view) {
      if (!window.Chart) return;
      const gridColor = document.body.classList.contains('theme-light') ? 'rgba(16,35,63,0.1)' : 'rgba(148,163,184,0.14)';
      const tickColor = document.body.classList.contains('theme-light') ? '#52637A' : '#94A3B8';
      const baseOpt = { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { labels: { color: tickColor, boxWidth: 10, font: { size: 10 } } }, tooltip: { enabled: true, mode: 'index', intersect: false } }, scales: { x: { ticks: { color: tickColor, font: { size: 10 } }, grid: { color: gridColor } }, y: { ticks: { color: tickColor, font: { size: 10 } }, grid: { color: gridColor } } } };

      if (view === 'resumen' && !charts.dist) {
        const wCur = WALLETS[activeWallet] || { positions: [] };
        const pList = wCur.positions || [];
        const pLabels = pList.map(p => p.ticker);
        const fxCur = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 1) || 1;
        const pInv = pList.map(p => Number((p.invUsdHist || ((p.costBs || (p.qty * p.avgBs)) / fxCur)).toFixed(2)));
        const pVal = pList.map(p => Number((p.usd || 0).toFixed(2)));
        const contrastOpt = JSON.parse(JSON.stringify(baseOpt));
        contrastOpt.scales.y.beginAtZero = true;
        const _elDist = document.getElementById('chart-dist');
        if (_elDist) {
          try { const _prevD = Chart.getChart(_elDist); if (_prevD) _prevD.destroy(); } catch (_) {}
          charts.dist = new Chart(_elDist, { type: 'doughnut', data: { labels: pLabels, datasets: [{ data: pVal, backgroundColor: ['#C89B4F','#10B981','#38BDF8','#A855F7','#F43F5E'], borderWidth: 0 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right', labels: { color: tickColor, font: { size: 11 } } } } } });
        }
        const _elL3 = document.getElementById('chart-3lines');
        if (_elL3) {
          try { const _prevL3 = Chart.getChart(_elL3); if (_prevL3) _prevL3.destroy(); } catch (_) {}
        }
        charts.lines3 = new Chart(_elL3, { type: 'line', data: { labels: ['Inicio','Hoy'], datasets: [{ label:'Mi Cartera (USD)', data:[100,100], borderColor:'#10B981', tension:.25 }, { label:'IBC Ref.', data:[100,100], borderColor:'#C89B4F', tension:.25 }, { label:'Inflación USD Est.', data:[100,100], borderColor:'#F43F5E', borderDash:[4,4], tension:.25 }] }, options: baseOpt });
        if (typeof window.setLines3Range === 'function') window.setLines3Range('D1');
        charts.contrast = new Chart(document.getElementById('chart-contrast'), { type: 'bar', data: { labels: pLabels, datasets: [{ label:'Invertido ($)', data: pInv, backgroundColor:'#38BDF8' }, { label:'Valor Actual ($)', data: pVal, backgroundColor:'#10B981' }] }, options: contrastOpt });
      }
      if (view === 'ficha' && !charts.ficha) {
        const days = ['12-02','12-04','12-07','12-09','12-11','12-15','12-17','12-19','12-22','12-24','12-26','12-28','12-29'];
        charts.ficha = new Chart(document.getElementById('chart-ficha'), { type: 'line', data: { labels: days, datasets: [
          { label:'MPA (Bs.)', data:[225.5,224.8,207.0,227.5,220.0,214.5,221.8,232.0,244.5,245.0,245.0,252.2,280.0], borderColor:'#10B981', tension: 0, pointRadius: 3 },
          { label:'SMA20', data:[225,224,220,221,221,220,221,222,224,226,228,230,233], borderColor:'#38BDF8', borderDash:[5,4], tension: 0, pointRadius: 0 },
          { label:'BB Sup (2σ)', data:[226,226,236,237,236,234,233,241,247,250,253,257,266], borderColor:'#C89B4F', borderDash:[2,3], tension: 0, pointRadius: 0 }
        ] }, options: baseOpt });
      }
      if (view === 'duelos') { renderDuelChart(); }
      if (view === 'montecarlo') { runMonteCarlo(); }
      
    }

    function runMonteCarlo() {
      const yrs = Number(document.getElementById('mc-years')?.value || 10);
      const contrib0 = Number(document.getElementById('mc-contrib')?.value || 150);
      const growth = Number(document.getElementById('mc-growth')?.value || 5) / 100;
      const goal = Number(document.getElementById('mc-goal')?.value || 25000);
      const realMode = document.getElementById('mc-real')?.checked;
      document.getElementById('mc-yr-lbl').textContent = yrs;

      const start = WALLETS[activeWallet].usd || 4820;
      const mu = realMode ? 0.08 : 0.13;
      const sigma = 0.20;
      const sims = 500;
      const yearly = Array.from({ length: yrs + 1 }, () => []);
      let hitGoal = 0;

      for (let s = 0; s < sims; s++) {
        let val = start;
        yearly[0].push(val);
        for (let y = 1; y <= yrs; y++) {
          const z = (Math.random() + Math.random() + Math.random() + Math.random() + Math.random() + Math.random() - 3) / Math.sqrt(0.5);
          const r = mu + sigma * z * 0.65;
          const annualContrib = contrib0 * 12 * Math.pow(1 + growth, y - 1);
          val = Math.max(0, val * (1 + r) + annualContrib);
          yearly[y].push(val);
        }
        if (val >= goal) hitGoal++;
      }
      const p10 = [], p50 = [], p90 = [], labels = [];
      for (let y = 0; y <= yrs; y++) {
        yearly[y].sort((a, b) => a - b);
        labels.push(y === 0 ? 'Hoy' : `${y}A`);
        p10.push(Math.round(yearly[y][Math.floor(sims * 0.10)]));
        p50.push(Math.round(yearly[y][Math.floor(sims * 0.50)]));
        p90.push(Math.round(yearly[y][Math.floor(sims * 0.90)]));
      }
      const prob = Math.round((hitGoal / sims) * 100);
      document.getElementById('mc-prob').textContent = prob + '%';
      const fmt = v => '$' + v.toLocaleString('en-US');
      document.getElementById('mc-p10').textContent = fmt(p10[yrs]);
      document.getElementById('mc-p50').textContent = fmt(p50[yrs]);
      document.getElementById('mc-p90').textContent = fmt(p90[yrs]);
      let totalContrib = start;
      for (let y = 1; y <= yrs; y++) totalContrib += contrib0 * 12 * Math.pow(1 + growth, y - 1);
      const gainP50 = Math.max(0, p50[yrs] - totalContrib);
      const statusTxt = prob >= 80
        ? `Tu plan es <strong>muy sólido</strong>: incluso en el escenario conservador (P10: <strong>${fmt(p10[yrs])}</strong>) ${p10[yrs] >= goal ? 'superas' : 'quedas cerca de'} tu meta de <strong>${fmt(goal)}</strong>.`
        : prob >= 50
          ? `Tienes una probabilidad <strong>moderada (${prob}%)</strong>. Subir el aporte mensual o el horizonte 2–3 años aumentaría el colchón de seguridad.`
          : `Con los parámetros actuales la meta es <strong>exigente (${prob}%)</strong>. Conviene aumentar el aporte mensual o extender el horizonte.`;
      document.getElementById('mc-conclusion').innerHTML = `
        <div class="font-extrabold text-emerald-400">Conclusión del Análisis (${yrs} años · ${realMode ? 'en bolívares de hoy ajustado por inflación' : 'nominal USD'})</div>
        <p class="muted leading-relaxed">${statusTxt} En el escenario mediano (<strong>${fmt(p50[yrs])}</strong>), aportarías <strong>${fmt(Math.round(totalContrib))}</strong> de tu bolsillo y el interés compuesto generaría aproximadamente <strong>${fmt(Math.round(gainP50))}</strong> adicionales.</p>
      `;

      if (!window.Chart) return;
      const tickColor = document.body.classList.contains('theme-light') ? '#52637A' : '#94A3B8';
      const gridColor = document.body.classList.contains('theme-light') ? 'rgba(16,35,63,0.1)' : 'rgba(148,163,184,0.14)';
      if (charts.mc) charts.mc.destroy();
      charts.mc = new Chart(document.getElementById('chart-mc'), {
        type: 'line',
        data: { labels, datasets: [
          { label:'Optimista (P90)', data: p90, borderColor:'#C89B4F', tension:.25, pointRadius: 0 },
          { label:'Mediana (P50)', data: p50, borderColor:'#10B981', backgroundColor:'rgba(16,185,129,0.14)', fill:true, tension:.25, pointRadius: 0 },
          { label:'Pesimista (P10)', data: p10, borderColor:'#F43F5E', borderDash:[4,4], tension:.25, pointRadius: 0 }
        ] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: tickColor, font: { size: 10 } } } }, scales: { x: { ticks: { color: tickColor }, grid: { color: gridColor } }, y: { ticks: { color: tickColor }, grid: { color: gridColor } } } }
      });
    }

    function aiExecuteOrder() {
      WALLETS[activeWallet].positions.push({ ticker: 'MPA', qty: 300, avgBs: 280.00, usd: (300*280)/51.5, chg: '+11.04%' });
      renderWallets();
      document.getElementById('ai-card-order').innerHTML = '<div class="text-emerald-400 font-bold">✓ Orden añadida: 300 MPA a Bs. 280.00 en ' + activeWallet + '.</div>';
      showToast('Ceiba IA añadió 300 MPA a tu cartera');
    }
    function aiExecuteCalendar() {
      CAL_EVENTS.unshift({ date: '15 Ene', text: 'Pago dividendo BVCC (agendado por Ceiba IA).' });
      renderCalendarEvents();
      toggleCalendar(true);
      document.getElementById('ai-card-cal').innerHTML = '<div class="text-emerald-400 font-bold">✓ Agendado en tu Calendario: 15 Ene · Pago dividendo BVCC.</div>';
      showToast('Ceiba IA agendó la fecha en tu calendario');
    }
    function aiExecuteAlert() {
      document.getElementById('ai-card-alert').innerHTML = '<div class="text-emerald-400 font-bold">✓ Alerta Web Push activa: BNC ≥ Bs. 100.00.</div>';
      showToast('Alerta Push activada');
    }

    function exportPortfolioXlsx() {
      const w = WALLETS[activeWallet] || { trades: [], positions: [] };
      const fxLive = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 1) || 1;
      const trades = Array.isArray(w.trades) ? w.trades.slice().sort((a, b) => String(a.settleDate || a.date || a.Fecha || '').localeCompare(String(b.settleDate || b.date || b.Fecha || ''))) : [];
      const typeToEs = (t) => {
        const u = String(t || 'BUY').toUpperCase();
        if (u === 'SELL' || u === 'VENTA') return 'VENTA';
        if (u === 'STOCK_DIV' || u === 'DIV_ACCIONES' || u === 'BONUS') return 'DIV_ACCIONES';
        if (u === 'REVERSE_SPLIT' || u === 'CONTRASPLIT' || u === 'SPLIT_INVERSO') return 'SPLIT_INVERSO';
        if (u === 'SPLIT') return 'SPLIT';
        if (u === 'DIV' || u === 'DIVIDEND' || u === 'DIVIDENDO') return 'DIVIDENDO';
        return 'COMPRA';
      };
      let dataRows = [];
      if (trades.length) {
        const simQtyByTk = {};
        const lastDateByTk = {};
        dataRows = trades.map(t => {
          const dtPacto = String(t.tradeDate || t.date || t.Fecha || '').slice(0, 10);
          const dtLiq = String(t.settleDate || t.date || t.Fecha || dtPacto).slice(0, 10);
          const tk = String(t.ticker || t.Ticker || '').toUpperCase().trim();
          const tEs = typeToEs(t.type || t.Tipo);
          const isSplit = (tEs === 'SPLIT' || tEs === 'SPLIT_INVERSO');
          const rawQty = Number(t.shares || t.qty || t.Titulos || 0);
          const rawPx = Number(t.price || t.priceBs || t.Precio || 0);
          const splitFactor = isSplit ? Number(t.ratio || rawPx || rawQty || 1) : 0;
          const qty = isSplit ? Number(splitFactor.toFixed(6)) : rawQty;
          const px = isSplit ? 0 : rawPx;
          const feeBs = isSplit ? 0 : Number(t.fee || t.feeBs || 0);
          const gross = isSplit ? 0 : (qty * px);
          const feePct = isSplit ? 0 : Number(t.feePct || (gross > 0 && feeBs > 0 ? ((feeBs / gross) * 100) : 0));
          const totBs = isSplit ? 0 : Number(t.totalBs || (tEs === 'VENTA' ? Math.max(0, gross - feeBs) : (gross + feeBs)));
          const fxT = Number(t.fxParallel || t.rateParallel || t.rate || fxLive) || fxLive;
          const totUsd = isSplit ? 0 : Number(t.totalUsd || (fxT > 0 ? (totBs / fxT) : 0));

          if (tk) {
            if (!simQtyByTk[tk]) simQtyByTk[tk] = 0;
            if (dtLiq) lastDateByTk[tk] = dtLiq;
            if (tEs === 'COMPRA' || tEs === 'DIV_ACCIONES') simQtyByTk[tk] += rawQty;
            else if (tEs === 'VENTA') simQtyByTk[tk] = Math.max(0, simQtyByTk[tk] - rawQty);
            else if (tEs === 'SPLIT_INVERSO' && splitFactor > 1) simQtyByTk[tk] = simQtyByTk[tk] / splitFactor;
            else if (tEs === 'SPLIT' && splitFactor > 0) simQtyByTk[tk] = simQtyByTk[tk] * splitFactor;
          }

          return [
            dtPacto,
            dtLiq,
            tEs,
            tk,
            qty,
            Number(px.toFixed(2)),
            Number(feePct.toFixed(2)),
            Number(feeBs.toFixed(2)),
            Number(totBs.toFixed(2)),
            Number(fxT.toFixed(2)),
            Number(totUsd.toFixed(2)),
            String(t.broker || ''),
            String(t.notes || '')
          ];
        });

        // Reconciliar splits legacy que estaban aplicados directo en holdings sin fila en trades (ej. Reverse Split BPV)
        const todayCcs = (typeof window.pbvcGetCaracasNow === 'function') ? window.pbvcGetCaracasNow().isoDate : new Date().toISOString().slice(0, 10);
        if (Array.isArray(w.positions) && w.positions.length) {
          w.positions.forEach(p => {
            const tk = String(p.ticker || '').toUpperCase().trim();
            const realQty = Number(p.qty || 0);
            const simQty = Number(simQtyByTk[tk] || 0);
            if (tk && realQty > 0.0001 && simQty > 0.0001) {
              const relDiff = Math.abs(simQty - realQty) / realQty;
              if (relDiff > 0.02) {
                const effDt = lastDateByTk[tk] || todayCcs;
                if (simQty > realQty) {
                  const factor = Number((simQty / realQty).toFixed(6));
                  dataRows.push([effDt, effDt, 'SPLIT_INVERSO', tk, factor, 0, 0, 0, 0, Number(fxLive.toFixed(2)), 0, '', 'Split inverso reconciliado desde posición real']);
                } else {
                  const factor = Number((realQty / simQty).toFixed(6));
                  dataRows.push([effDt, effDt, 'SPLIT', tk, factor, 0, 0, 0, 0, Number(fxLive.toFixed(2)), 0, '', 'Split reconciliado desde posición real']);
                }
              }
            }
          });
        }
      } else if (Array.isArray(w.positions) && w.positions.length) {
        const todayCcs = (typeof window.pbvcGetCaracasNow === 'function') ? window.pbvcGetCaracasNow().isoDate : new Date().toISOString().slice(0, 10);
        dataRows = w.positions.map(p => {
          const totBs = Number((p.costBs || (p.qty * p.avgBs) || 0).toFixed(2));
          const totUsd = Number((p.invUsdHist || (fxLive > 0 ? totBs / fxLive : 0)).toFixed(2));
          return [todayCcs, todayCcs, 'COMPRA', p.ticker, p.qty, Number((p.avgBs || 0).toFixed(2)), 0, 0, totBs, Number(fxLive.toFixed(2)), totUsd, '', 'Exportado desde posiciones'];
        });
      }
      const rows = [PBVC_XLSX_HEADERS, ...dataRows];
      if (window.XLSX) {
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet(rows);
        ws['!cols'] = [{wch:13},{wch:17},{wch:12},{wch:10},{wch:10},{wch:12},{wch:13},{wch:13},{wch:14},{wch:14},{wch:12},{wch:24},{wch:30}];
        XLSX.utils.book_append_sheet(wb, ws, 'Operaciones_BVC');
        const safeName = String(activeWallet || 'PRINCIPAL').replace(/[^a-zA-Z0-9_-]+/g, '_');
        XLSX.writeFile(wb, `Registro_${safeName}_PORTAFOLIO_BVC.xlsx`);
      }
      showToast(`Registro completo de ${activeWallet} exportado (${dataRows.length} operaciones)`);
    }

    function renderTreemap() {
      if (typeof window.renderFullSectorTreemap === 'function') {
        window.renderFullSectorTreemap();
      }
    }
    function renderNews() {
      const only = document.getElementById('news-only-mine')?.checked;
      const myTickers = new Set(WALLETS[activeWallet].positions.map(p => p.ticker));
      const rows = only ? NEWS.filter(n => myTickers.has(n.ticker)) : NEWS;
      document.getElementById('news-list').innerHTML = rows.length ? rows.map(n => `<div class="card-2 rounded-xl p-3 flex items-start justify-between gap-2 text-xs"><div><span class="badge-live mr-1.5">${n.ticker}</span><strong>${n.title}</strong></div><span class="muted shrink-0">${n.date}</span></div>`).join('') : '<div class="text-xs muted">Sin hechos recientes para esta cartera.</div>';
    }

    function updateOrderBrokerFee(fromManualFee) {
      var brokerEl = document.getElementById('ord-broker');
      var typeEl = document.getElementById('ord-type');
      var feePctEl = document.getElementById('ord-fee-pct');
      var feeBsEl = document.getElementById('ord-fee-bs');
      var qty = Number(document.getElementById('ord-qty')?.value || 0);
      var px = Number(document.getElementById('ord-px')?.value || 0);
      var rawType = String(typeEl?.value || 'COMPRA').toUpperCase();
      var isSell = rawType.indexOf('VENTA') !== -1 || rawType === 'SELL';
      if (feePctEl && (!fromManualFee || String(feePctEl.value || '').trim() === '')) {
        var bVal = String(brokerEl?.value || '4.74|5.74');
        var parts = bVal.split('|');
        var defPct = Number(isSell ? (parts[1] || parts[0] || 0) : (parts[0] || 0));
        feePctEl.value = isFinite(defPct) ? defPct.toFixed(2) : '0.00';
      }
      var pct = Number(feePctEl?.value || 0);
      if (feeBsEl) {
        if (qty > 0 && px > 0 && pct >= 0) {
          var feeBs = (qty * px) * (pct / 100);
          feeBsEl.value = feeBs.toFixed(2);
        } else {
          feeBsEl.value = '';
        }
      }
    }
    window.updateOrderBrokerFee = updateOrderBrokerFee;
    document.addEventListener('DOMContentLoaded', function () {
      setTimeout(function () { try { updateOrderBrokerFee(false); } catch (_) {} }, 120);
    });

    function addOrderDemo() {
      var tk = String(document.getElementById('ord-ticker')?.value || '').trim().toUpperCase();
      var qty = Number(document.getElementById('ord-qty')?.value || 0);
      var px = Number(document.getElementById('ord-px')?.value || 0);
      if (!tk || !(qty > 0) || !(px > 0)) {
        showToast('Completa empresa, cantidad y precio válidos');
        return;
      }
      var rawType = String(document.getElementById('ord-type')?.value || 'COMPRA').toUpperCase();
      var type = (rawType.indexOf('VENTA') !== -1 || rawType === 'SELL') ? 'SELL' : 'BUY';
      var todayIso = (typeof window.pbvcGetCaracasNow === 'function') ? window.pbvcGetCaracasNow().isoDate : new Date().toISOString().slice(0, 10);
      var tradeDate = String(document.getElementById('ord-date')?.value || '').trim();
      var settleDate = String(document.getElementById('ord-settle')?.value || '').trim();
      // Fecha efectiva: fecha de liquidación (o pacto si no se indicó liquidación) para ordenar historial y aplicar splits/dividendos correctamente
      var effDate = settleDate || tradeDate || todayIso;
      var rawFeeStr = String(document.getElementById('ord-fee-pct')?.value || '').trim();
      var feePct = rawFeeStr !== '' ? Number(rawFeeStr) : NaN;
      if (!isFinite(feePct)) {
        // Fallback automático a la comisión de la casa de bolsa seleccionada si el campo quedó vacío
        var brokerVal = String(document.getElementById('ord-broker')?.value || '4.74|5.74');
        var bParts = brokerVal.split('|');
        feePct = Number(type === 'SELL' ? (bParts[1] || bParts[0] || 0) : (bParts[0] || 0)) || 0;
      }
      var feeBsRaw = String(document.getElementById('ord-fee-bs')?.value || '').replace(/[^0-9.,]/g, '');
      var feeBsInput = Number(feeBsRaw.indexOf(',') !== -1 && feeBsRaw.indexOf('.') !== -1 ? feeBsRaw.replace(/\./g, '').replace(',', '.') : feeBsRaw.replace(',', '.')) || 0;
      var grossBs = qty * px;
      var feeBs = feeBsInput > 0 ? feeBsInput : (feePct > 0 ? Number((grossBs * feePct / 100).toFixed(2)) : 0);
      var totalBs = type === 'SELL' ? Math.max(0, grossBs - feeBs) : (grossBs + feeBs);
      var manualFx = Number(document.getElementById('ord-fx-rate')?.value || 0);
      var pactoIso = tradeDate || effDate;
      var histFx = (typeof window.pbvcGetHistParallelForDate === 'function') ? Number(window.pbvcGetHistParallelForDate(pactoIso, 0) || 0) : 0;
      var liveFx = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 1) || 1;
      var fxPar = manualFx > 0 ? manualFx : (histFx > 0 ? histFx : liveFx);
      var totalUsd = fxPar > 0 ? Number((totalBs / fxPar).toFixed(2)) : 0;

      if (typeof window.pbvcAddRealTrade === 'function') {
        window.pbvcAddRealTrade({
          id: 'tr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
          date: pactoIso,
          tradeDate: pactoIso,
          settleDate: settleDate || effDate,
          type: type,
          ticker: tk,
          shares: qty,
          qty: qty,
          price: px,
          priceBs: px,
          fee: feeBs,
          feeBs: feeBs,
          feePct: feePct,
          totalBs: Number(totalBs.toFixed(2)),
          totalUsd: totalUsd,
          fxParallel: fxPar,
          fxManual: manualFx > 0
        });
      } else {
        lastSnapshot = JSON.parse(JSON.stringify(WALLETS[activeWallet].positions));
        WALLETS[activeWallet].positions.push({ ticker: tk, qty: qty, avgBs: px, usd: totalUsd, chg: '+0.0%' });
        renderWallets();
      }
      showToast((type === 'SELL' ? 'Venta' : 'Compra') + ' guardada: ' + tk + ' × ' + qty + ' (' + effDate + ')', true);
    }
    function deletePos(idx) {
      if (typeof window.pbvcDeletePositionByIdx === 'function') {
        window.pbvcDeletePositionByIdx(idx);
        return;
      }
      lastSnapshot = JSON.parse(JSON.stringify(WALLETS[activeWallet].positions));
      WALLETS[activeWallet].positions.splice(idx, 1);
      renderWallets();
      showToast('Posición eliminada', true);
    }
    function undoLast() { if (!lastSnapshot) return; WALLETS[activeWallet].positions = lastSnapshot; lastSnapshot = null; renderWallets(); showToast('Cambio deshecho'); }
    function combineRepeatsDemo() {
      const map = {};
      WALLETS[activeWallet].positions.forEach(p => {
        if (!map[p.ticker]) map[p.ticker] = { ...p };
        else { const q = map[p.ticker].qty + p.qty; map[p.ticker].avgBs = ((map[p.ticker].qty * map[p.ticker].avgBs) + (p.qty * p.avgBs)) / q; map[p.ticker].qty = q; map[p.ticker].usd += p.usd; }
      });
      WALLETS[activeWallet].positions = Object.values(map); renderWallets(); showToast('Operaciones repetidas combinadas');
    }
    function toggleLogScale() { logScale = !logScale; document.getElementById('btn-log').textContent = 'Log: ' + (logScale ? 'ON' : 'OFF'); if (charts.ficha) { charts.ficha.options.scales.y.type = logScale ? 'logarithmic' : 'linear'; charts.ficha.update(); } }
    function calcCompound() {
      const p = Number(document.getElementById('ci-init').value||0), mo = Number(document.getElementById('ci-mo').value||0), r = Number(document.getElementById('ci-rate').value||0)/100/12, n = Number(document.getElementById('ci-yrs').value||1)*12;
      const fv = r > 0 ? p*Math.pow(1+r,n) + mo*((Math.pow(1+r,n)-1)/r) : p + mo*n, contrib = p + mo*n;
      document.getElementById('ci-out').textContent = '$' + fv.toLocaleString('en-US', { minimumFractionDigits:2, maximumFractionDigits:2 });
      document.getElementById('ci-breakdown').innerHTML = `Aportado: $${contrib.toLocaleString('en-US')}<br>Intereses: $${(fv-contrib).toLocaleString('en-US',{maximumFractionDigits:0})}`;
    }
    var _pbvcFxDateCache = {};
    function calcFx() {
      var bs = Number(document.getElementById('fx-bs')?.value || 0);
      var d1 = String(document.getElementById('fx-date-1')?.value || '2026-01-02').slice(0, 10);
      var d2 = String(document.getElementById('fx-date-2')?.value || '2026-12-30').slice(0, 10);
      var liveBcv = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('bcv') : 0) || 0;
      var hist = (Array.isArray(window.PBVC_BCV_HIST_CACHE) && window.PBVC_BCV_HIST_CACHE.length) ? window.PBVC_BCV_HIST_CACHE : null;

      if (!hist && typeof window.pbvcLoadBcvHist === 'function') {
        window.pbvcLoadBcvHist().then(function (loaded) {
          if (Array.isArray(loaded) && loaded.length) {
            try { calcFx(); } catch (_) {}
          }
        });
      }

      function pickBcv(iso) {
        if (!iso) return liveBcv > 0 ? liveBcv : 0;
        if (_pbvcFxDateCache[iso] > 0) return _pbvcFxDateCache[iso];
        if (hist && hist.length && hist[0].date <= iso) {
          var best = 0;
          for (var i = 0; i < hist.length; i++) {
            if (hist[i].date <= iso) best = hist[i].rate;
            else break;
          }
          if (best > 0) return best;
        }
        if (typeof window.pbvcResolveBcvRateAt === 'function') {
          var resolved = Number(window.pbvcResolveBcvRateAt(iso, 0) || 0);
          if (resolved > 0) return resolved;
        }
        return 0;
      }

      var r1 = pickBcv(d1);
      var r2 = d2 ? pickBcv(d2) : liveBcv;

      // Respaldo puntual por fecha si el histórico completo aún no cargó
      if ((!(r1 > 0) || !(r2 > 0)) && typeof window.pbvcFetchBcvForDate === 'function') {
        var reqs = [];
        if (!(r1 > 0) && d1 && !_pbvcFxDateCache['__req_' + d1]) {
          _pbvcFxDateCache['__req_' + d1] = true;
          reqs.push(window.pbvcFetchBcvForDate(d1).then(function (v) { if (v > 0) _pbvcFxDateCache[d1] = v; }));
        }
        if (!(r2 > 0) && d2 && !_pbvcFxDateCache['__req_' + d2]) {
          _pbvcFxDateCache['__req_' + d2] = true;
          reqs.push(window.pbvcFetchBcvForDate(d2).then(function (v) { if (v > 0) _pbvcFxDateCache[d2] = v; }));
        }
        if (reqs.length) {
          Promise.all(reqs).then(function () { try { calcFx(); } catch (_) {} });
        }
      }

      var l1 = document.getElementById('fx-lbl-1');
      var l2 = document.getElementById('fx-lbl-2');
      if (l1) l1.textContent = 'Fecha 1' + (r1 > 0 ? (' (Bs. ' + r1.toFixed(2) + ')') : ' (Cargando BCV...)');
      if (l2) l2.textContent = 'Fecha 2' + (r2 > 0 ? (' (Bs. ' + r2.toFixed(2) + ')') : ' (Cargando BCV...)');
      var v1 = (r1 > 0) ? (bs / r1) : 0;
      var v2 = (r2 > 0) ? (bs / r2) : 0;
      var el1 = document.getElementById('fx-v1');
      var el2 = document.getElementById('fx-v2');
      if (el1) el1.textContent = r1 > 0 ? ('$' + v1.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })) : 'Consultando BCV...';
      if (el2) el2.textContent = r2 > 0 ? ('$' + v2.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })) : 'Consultando BCV...';
      var elRate = document.getElementById('fx-var-rate');
      var elUsd = document.getElementById('fx-var-usd');
      if (r1 > 0 && r2 > 0) {
        var rateChg = ((r2 - r1) / r1) * 100;
        var usdChg = v1 > 0 ? (((v2 - v1) / v1) * 100) : 0;
        if (elRate) elRate.textContent = (rateChg >= 0 ? '+' : '') + rateChg.toFixed(1) + '%';
        if (elUsd) {
          elUsd.className = usdChg >= 0 ? 'text-emerald-400' : 'text-rose-400';
          elUsd.textContent = (usdChg >= 0 ? '+' : '') + usdChg.toFixed(1) + '% (' + (usdChg < 0 ? 'depreciación del bolívar' : 'apreciación del bolívar') + ')';
        }
      } else {
        if (elRate) elRate.textContent = '—';
        if (elUsd) elUsd.textContent = '—';
      }
    }
    window.calcFx = calcFx;
    function toggleWalletMenu() { document.getElementById('wallet-menu').classList.toggle('hidden'); }
    function toggleAccountMenu() { document.getElementById('acct-menu').classList.toggle('hidden'); }
    function selectWallet(n) {
      document.getElementById('wallet-menu')?.classList.add('hidden');
      if (!n || !WALLETS[n]) return;
      if (n === activeWallet) return;
      try { localStorage.setItem('pbvc_active_wallet_v2', n); } catch (_) {}
      activeWallet = n;
      if (typeof REAL_HISTORY_TRADES !== 'undefined' && Array.isArray(REAL_HISTORY_TRADES)) {
        REAL_HISTORY_TRADES.length = 0;
        var nextTrades = Array.isArray(WALLETS[n].trades) ? WALLETS[n].trades : [];
        nextTrades.forEach(function (t) { REAL_HISTORY_TRADES.push(t); });
      }
      renderWallets();
      if (typeof window.pbvcRebuildResumenCharts === 'function') { try { window.pbvcRebuildResumenCharts(); } catch (_) {} }
      if (typeof window.setLines3Range === 'function') { try { window.setLines3Range(); } catch (_) {} }
      if (typeof window.runStatSimulation === 'function') { try { window.runStatSimulation(); } catch (_) {} }
      if (typeof window.updateGoalSim === 'function') { try { window.updateGoalSim(); } catch (_) {} }
      if (typeof window.renderBreakevenCard === 'function') { try { window.renderBreakevenCard(); } catch (_) {} }
      if (typeof window.renderInteractiveCalendar === 'function') { try { window.renderInteractiveCalendar(); } catch (_) {} }
      if (typeof window.renderNews === 'function') { try { window.renderNews(); } catch (_) {} }
      showToast('Cartera activa: ' + n);
    }
    function pbvcEnsurePortfoliosArray(st) {
      if (!st || typeof st !== 'object') return [];
      if (!Array.isArray(st.portfolios) || !st.portfolios.length) {
        var baseName = String(st.activePortfolioName || Object.keys(WALLETS)[0] || 'PRINCIPAL').toUpperCase().trim();
        var baseTrades = Array.isArray(st.trades) ? st.trades.slice() : ((WALLETS[baseName] && Array.isArray(WALLETS[baseName].trades)) ? WALLETS[baseName].trades.slice() : []);
        st.portfolios = [{ id: 'default', name: baseName, trades: baseTrades, holdings: st.holdings || null }];
      }
      return st.portfolios;
    }
    async function renameActiveWallet() {
      const prev = activeWallet;
      const raw = await window.pbvcPromptModal({
        title: 'Renombrar cartera',
        message: 'Escribe el nuevo nombre para tu cartera "' + prev + '". Se guardará en la nube.',
        defaultValue: prev,
        placeholder: 'Ej. CARTERA PRINCIPAL',
        confirmText: 'Guardar nombre'
      });
      const next = String(raw || '').trim().toUpperCase();
      if (!next || next === prev) return;
      if (WALLETS[next]) { showToast('Ya existe una cartera llamada ' + next); return; }
      WALLETS[next] = WALLETS[prev];
      delete WALLETS[prev];
      activeWallet = next;
      try { localStorage.setItem('pbvc_active_wallet_v2', next); } catch (_) {}
      if (typeof window.pbvcSaveAllNow === 'function') {
        window.pbvcSaveAllNow(function (st) {
          var arr = pbvcEnsurePortfoliosArray(st);
          var p = arr.find(function (x) { return String(x.name || x.id || '').toUpperCase().trim() === prev; });
          if (!p && arr[0]) p = arr[0];
          if (p) p.name = next;
          if (arr[0] === p) st.activePortfolioName = next;
          if (Array.isArray(st.calendarEventsV2)) {
            st.calendarEventsV2.forEach(function (ev) {
              if (ev && String(ev.wallet || '').toUpperCase().trim() === prev) ev.wallet = next;
            });
            try { localStorage.setItem('pbvc_beta_cal_events_v2', JSON.stringify(st.calendarEventsV2)); } catch (_) {}
          }
        });
      }
      renderWallets();
      showToast('Cartera renombrada a ' + next);
    }
    async function createNewWallet() {
      document.getElementById('wallet-menu')?.classList.add('hidden');
      if (Object.keys(WALLETS).length >= 2) {
        showToast('Límite máximo alcanzado: solo se permiten 2 carteras por cuenta.');
        return;
      }
      const raw = await window.pbvcPromptModal({
        title: 'Crear 2da cartera (PRO)',
        message: 'Indica el nombre de tu 2da cartera independiente (máximo 2 carteras por cuenta). Iniciará vacía.',
        defaultValue: 'LARGO PLAZO',
        placeholder: 'Ej. LARGO PLAZO',
        confirmText: 'Crear cartera'
      });
      const name = String(raw || '').trim().toUpperCase();
      if (!name) return;
      if (WALLETS[name]) { showToast('Ya existe una cartera llamada ' + name); return; }
      WALLETS[name] = { isPrimary:false, proOnly:true, usd:0, bs:0, costBs:0, invUsdHist:0, varPct:'0.00%', varUsd:'$0.00', positions:[], trades:[] };
      try { localStorage.setItem('pbvc_active_wallet_v2', name); } catch (_) {}
      if (typeof window.pbvcSaveAllNow === 'function') {
        await window.pbvcSaveAllNow(function (st) {
          var arr = pbvcEnsurePortfoliosArray(st);
          var exists = arr.some(function (x) { return String(x.name || x.id || '').toUpperCase().trim() === name; });
          if (!exists && arr.length < 2) {
            arr.push({ id: name.toLowerCase().replace(/[^a-z0-9]+/g, '_') + '_' + Date.now(), name: name, trades: [], holdings: null });
          }
        });
      }
      window.location.reload();
    }
    async function deleteSecondaryWallet(name) {
      document.getElementById('wallet-menu')?.classList.add('hidden');
      const targetName = String(name || '').trim().toUpperCase();
      if (!targetName || !WALLETS[targetName]) return;
      if (WALLETS[targetName].isPrimary) {
        showToast('La cartera principal no se puede eliminar.');
        return;
      }
      const ok = await window.pbvcConfirmModal({
        title: 'Eliminar cartera secundaria ' + targetName,
        message: '¿Deseas eliminar la cartera "' + targetName + '" junto con todas sus operaciones y notas de calendario? Tu cartera principal no se verá afectada.',
        confirmText: 'Eliminar cartera',
        danger: true
      });
      if (!ok) return;
      const primaryKey = Object.keys(WALLETS).find(k => WALLETS[k] && WALLETS[k].isPrimary) || Object.keys(WALLETS)[0] || 'PRINCIPAL';
      delete WALLETS[targetName];
      try { localStorage.setItem('pbvc_active_wallet_v2', primaryKey); } catch (_) {}
      if (typeof window.pbvcSaveAllNow === 'function') {
        await window.pbvcSaveAllNow(function (st) {
          var arr = pbvcEnsurePortfoliosArray(st);
          // Nunca eliminar el índice 0 (cartera principal)
          st.portfolios = arr.filter(function (p, idx) {
            if (idx === 0) return true;
            return String(p.name || p.id || '').toUpperCase().trim() !== targetName;
          });
          if (Array.isArray(st.calendarEventsV2)) {
            st.calendarEventsV2 = st.calendarEventsV2.filter(function (ev) {
              return !(ev && String(ev.wallet || '').toUpperCase().trim() === targetName);
            });
            try { localStorage.setItem('pbvc_beta_cal_events_v2', JSON.stringify(st.calendarEventsV2)); } catch (_) {}
          }
        });
      }
      showToast('Cartera secundaria "' + targetName + '" eliminada');
      window.location.reload();
    }
    function toggleCollapseSidebar() { document.getElementById('sidebar').classList.toggle('collapsed'); }
    function toggleDrawer(open) { document.getElementById('sidebar').classList.toggle('-translate-x-full', !open); document.getElementById('mobile-backdrop').classList.toggle('hidden', !open); }
    function toggleCalendar(force) { const b = document.getElementById('cal-body'), c = document.getElementById('cal-chevron'); const open = typeof force === 'boolean' ? force : b.classList.contains('hidden'); b.classList.toggle('hidden', !open); c.style.transform = open ? 'rotate(180deg)' : 'rotate(0deg)'; if (open && typeof window.renderInteractiveCalendar === 'function') window.renderInteractiveCalendar(); }
    function togglePushCal() { if (typeof window.pbvcTogglePushCal === 'function') return window.pbvcTogglePushCal(); }
    function toggleTheme() {
      const light = document.body.classList.toggle('theme-light');
      const knob = document.getElementById('theme-knob');
      if (knob) knob.textContent = light ? '☀️' : '🌙';
      const btn = document.getElementById('theme-btn');
      if (btn) btn.setAttribute('data-tip', light ? 'Cambiar a Modo Oscuro' : 'Cambiar a Modo Claro');
    }
    function applyPrivacyMask(on) {
      document.querySelectorAll('.sensitive').forEach(el => {
        if (on) {
          if (!el.dataset.origHtml) el.dataset.origHtml = el.innerHTML;
          el.textContent = '****';
        } else if (el.dataset.origHtml !== undefined) {
          el.innerHTML = el.dataset.origHtml;
          delete el.dataset.origHtml;
        }
      });
    }

    function togglePrivacy() {
      const on = document.body.classList.toggle('privacy-on');
      const btn = document.getElementById('privacy-btn');
      if (btn) {
        btn.setAttribute('data-tip', on ? 'Modo privacidad ACTIVO · Clic para mostrar saldos' : 'Ocultar saldos (Modo privacidad)');
        if (on) {
          btn.style.background = '#10B981';
          btn.style.borderColor = '#10B981';
          btn.style.boxShadow = '0 0 0 3px rgba(16,185,129,0.32)';
          btn.innerHTML = '<i id="privacy-icon-only" data-lucide="eye-off" class="w-4 h-4 text-emerald-950"></i>';
        } else {
          btn.style.background = '';
          btn.style.borderColor = '';
          btn.style.boxShadow = '';
          btn.innerHTML = '<i id="privacy-icon-only" data-lucide="eye" class="w-4 h-4 text-emerald-400"></i>';
        }
      }
      applyPrivacyMask(on);
      if (window.lucide) lucide.createIcons();
    }
    function openExcelModal() { const m = document.getElementById('excel-modal'); m.classList.remove('hidden'); m.classList.add('flex'); }
    function closeModal(id) { const m = document.getElementById(id); m.classList.add('hidden'); m.classList.remove('flex'); }
    const PBVC_XLSX_HEADERS = [
      'Fecha_Pacto','Fecha_Liquidacion','Tipo','Ticker','Titulos','Precio_Bs',
      'Comision_Pct','Comision_Bs','Total_Bs','Tasa_Paralelo','Total_USD','Casa_de_Bolsa','Notas'
    ];
    function pbvcParseExcelDate(raw) {
      if (raw instanceof Date && !isNaN(raw.getTime())) {
        return raw.getFullYear() + '-' + String(raw.getMonth() + 1).padStart(2, '0') + '-' + String(raw.getDate()).padStart(2, '0');
      }
      if (typeof raw === 'number' && isFinite(raw) && raw > 25000 && raw < 90000) {
        const d = new Date(Math.round((raw - 25569) * 86400 * 1000));
        if (!isNaN(d.getTime())) {
          return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
        }
      }
      const s = String(raw || '').trim();
      if (!s) return '';
      const iso = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
      if (iso) return iso[1] + '-' + iso[2].padStart(2, '0') + '-' + iso[3].padStart(2, '0');
      const dmy = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
      if (dmy) return dmy[3] + '-' + dmy[2].padStart(2, '0') + '-' + dmy[1].padStart(2, '0');
      return '';
    }
    function pbvcParseExcelNum(val) {
      if (typeof val === 'number') return isFinite(val) ? val : 0;
      const s = String(val == null ? '' : val).replace(/[Bs.$%\s]/gi, '').trim();
      if (!s) return 0;
      if (s.includes(',') && s.includes('.')) {
        return s.lastIndexOf(',') > s.lastIndexOf('.') ? Number(s.replace(/\./g, '').replace(',', '.')) || 0 : Number(s.replace(/,/g, '')) || 0;
      }
      if (s.includes(',')) {
        const parts = s.split(',');
        if (parts.length === 2 && parts[1].length <= 4) return Number(s.replace(',', '.')) || 0;
        return Number(s.replace(/,/g, '')) || 0;
      }
      return Number(s) || 0;
    }
    function pbvcNormalizeTradeType(raw) {
      const s = String(raw || 'BUY').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      if (s.includes('VENTA') || s === 'SELL') return 'SELL';
      if (s.includes('STOCK_DIV') || s.includes('DIV_ACC') || s.includes('ACCION')) return 'STOCK_DIV';
      if (s.includes('INVERS') || s.includes('REVERSE') || s.includes('CONTRA')) return 'REVERSE_SPLIT';
      if (s.includes('SPLIT')) return 'SPLIT';
      if (s.includes('DIV')) return 'DIV';
      return 'BUY';
    }
    function pbvcRowToRealTrade(row) {
      const norm = {};
      Object.keys(row || {}).forEach(k => {
        const nk = String(k || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
        norm[nk] = row[k];
      });
      const pick = (...keys) => {
        for (const k of keys) { if (norm[k] !== undefined && norm[k] !== null && String(norm[k]).trim() !== '') return norm[k]; }
        return '';
      };
      const tk = String(pick('ticker', 'emisora', 'accion', 'simbolo')).toUpperCase().trim();
      if (!tk || tk === 'EJEMPLO') return null;
      const type = pbvcNormalizeTradeType(pick('tipo', 'operacion', 'type'));
      const qty = pbvcParseExcelNum(pick('titulos', 'cantidad', 'shares', 'qty', 'ejecutado'));
      const px = pbvcParseExcelNum(pick('precio_bs', 'precio', 'precio_pactado', 'precio_prom_bs', 'price', 'pricebs'));
      if (!(qty > 0) && type !== 'DIV') return null;

      const todayCcs = (typeof window.pbvcGetCaracasNow === 'function') ? window.pbvcGetCaracasNow().isoDate : new Date().toISOString().slice(0, 10);
      const tradeDate = pbvcParseExcelDate(pick('fecha_pacto', 'fecha', 'date', 'tradedate')) || todayCcs;
      const settleDate = pbvcParseExcelDate(pick('fecha_liquidacion', 'liquidacion', 'settledate')) || tradeDate;
      const effDate = settleDate || tradeDate;

      let feePct = pbvcParseExcelNum(pick('comision_pct', 'comision_', 'feepct'));
      let feeBs = pbvcParseExcelNum(pick('comision_bs', 'comision_imp_bs', 'comision', 'fee', 'feebs'));
      const grossBs = qty * px;
      if (!feeBs && feePct > 0 && grossBs > 0) feeBs = Number((grossBs * feePct / 100).toFixed(2));
      if (!feePct && feeBs > 0 && grossBs > 0) feePct = Number(((feeBs / grossBs) * 100).toFixed(2));

      let totalBs = pbvcParseExcelNum(pick('total_bs', 'monto_bs', 'totalbs'));
      if (!(totalBs > 0) && grossBs > 0) {
        totalBs = type === 'SELL' ? Math.max(0, grossBs - feeBs) : (grossBs + feeBs);
      }
      totalBs = Number(totalBs.toFixed(2));

      const fxLive = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 1) || 1;
      let fxPar = pbvcParseExcelNum(pick('tasa_paralelo', 'tasa_par', 'tasa', 'fxparallel', 'rateparallel'));
      if (!(fxPar > 0)) fxPar = fxLive;

      let totalUsd = pbvcParseExcelNum(pick('total_usd', 'valor_usd', 'monto_usd', 'totalusd', 'usd'));
      if (!(totalUsd > 0) && totalBs > 0 && fxPar > 0) totalUsd = Number((totalBs / fxPar).toFixed(2));
      if (!(fxPar > 0) && totalBs > 0 && totalUsd > 0) fxPar = Number((totalBs / totalUsd).toFixed(2));

      const broker = String(pick('casa_de_bolsa', 'broker', 'casa_bolsa') || '').trim();
      const notes = String(pick('notas', 'nota', 'notes', 'observaciones') || '').trim();

      const isSplitRow = (type === 'SPLIT' || type === 'REVERSE_SPLIT');
      const splitRatio = isSplitRow ? ((px > 0 && px !== qty) ? px : (qty > 0 ? qty : (px > 0 ? px : 1))) : 0;
      return {
        id: 'tr_xlsx_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        date: effDate,
        tradeDate: tradeDate,
        settleDate: settleDate,
        type: type,
        ticker: tk,
        ratio: isSplitRow ? splitRatio : undefined,
        shares: isSplitRow ? splitRatio : qty,
        qty: isSplitRow ? splitRatio : qty,
        price: isSplitRow ? splitRatio : px,
        priceBs: isSplitRow ? 0 : px,
        fee: isSplitRow ? 0 : feeBs,
        feeBs: isSplitRow ? 0 : feeBs,
        feePct: isSplitRow ? 0 : feePct,
        totalBs: isSplitRow ? 0 : totalBs,
        totalUsd: isSplitRow ? 0 : Number(totalUsd.toFixed(2)),
        fxParallel: Number(fxPar.toFixed(2)),
        rateParallel: Number(fxPar.toFixed(2)),
        broker: broker,
        notes: notes
      };
    }
    window.pbvcApplyCorporateSplit = function () {
      const tpEl = document.getElementById('pbvc-split-type');
      const tkEl = document.getElementById('pbvc-split-ticker');
      const numEl = document.getElementById('pbvc-split-num');
      const denEl = document.getElementById('pbvc-split-den');
      const dtEl = document.getElementById('pbvc-split-date');
      const type = tpEl ? tpEl.value : 'SPLIT';
      const ticker = tkEl ? String(tkEl.value || '').toUpperCase().trim() : '';
      const n = Number(numEl ? numEl.value : 0);
      const d = Number(denEl ? denEl.value : 1) || 1;
      const factor = (n > 0 && d > 0) ? (n / d) : 0;
      const todayCcs = (typeof window.pbvcGetCaracasNow === 'function') ? window.pbvcGetCaracasNow().isoDate : new Date().toISOString().slice(0, 10);
      const dt = (dtEl && dtEl.value) ? dtEl.value : todayCcs;
      if (!ticker || !(factor > 0)) {
        showToast('Indica emisora y proporción válida para el split');
        return;
      }
      if (typeof window.pbvcAddRealTrade === 'function') {
        window.pbvcAddRealTrade({
          id: 'tr_split_' + Date.now(),
          date: dt,
          tradeDate: dt,
          settleDate: dt,
          type: type,
          ticker: ticker,
          ratio: Number(factor.toFixed(6)),
          shares: Number(factor.toFixed(6)),
          qty: Number(factor.toFixed(6)),
          price: Number(factor.toFixed(6)),
          priceBs: 0,
          fee: 0,
          feeBs: 0,
          feePct: 0,
          totalBs: 0,
          totalUsd: 0,
          notes: (type === 'REVERSE_SPLIT' ? 'Split Inverso ' : 'Split ') + n + ':' + d
        });
      }
      showToast((type === 'REVERSE_SPLIT' ? 'Split Inverso ' : 'Split ') + n + ':' + d + ' aplicado a ' + ticker);
    };
    function downloadTemplateXlsx() {
      const todayCcs = (typeof window.pbvcGetCaracasNow === 'function') ? window.pbvcGetCaracasNow().isoDate : new Date().toISOString().slice(0, 10);
      const fxLive = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 500) || 500;
      const sample1Gross = 100 * 940;
      const sample1Fee = Number((sample1Gross * 0.0474).toFixed(2));
      const sample1Tot = Number((sample1Gross + sample1Fee).toFixed(2));
      const rows = [
        PBVC_XLSX_HEADERS,
        [todayCcs, todayCcs, 'COMPRA', 'BVCC', 100, 940.00, 4.74, sample1Fee, sample1Tot, Number(fxLive.toFixed(2)), Number((sample1Tot / fxLive).toFixed(2)), 'Mercosur Casa de Bolsa', 'Ejemplo (borra o reemplaza esta fila)']
      ];
      const guide = [
        ['Columna', 'Obligatoria', 'Descripción / Formato'],
        ['Fecha_Pacto', 'Sí', 'Fecha de la operación en formato AAAA-MM-DD (ej. 2026-12-15)'],
        ['Fecha_Liquidacion', 'Opcional', 'Fecha efectiva de liquidación AAAA-MM-DD (si se deja vacía usa Fecha_Pacto)'],
        ['Tipo', 'Sí', 'COMPRA, VENTA, DIVIDENDO, SPLIT, SPLIT_INVERSO o DIV_ACCIONES'],
        ['Ticker', 'Sí', 'Código BVC en mayúsculas (ej. BVCC, BPV, RST.B, MVZ.B, BNC)'],
        ['Titulos', 'Sí', 'Cantidad de acciones (en SPLIT factor multiplicador; en SPLIT_INVERSO factor divisor, ej. 60)'],
        ['Precio_Bs', 'Sí', 'Precio unitario pactado en bolívares'],
        ['Comision_Pct', 'Opcional', 'Porcentaje total de comisión + IVA + registro (ej. 4.74 compra, 5.74 venta)'],
        ['Comision_Bs', 'Opcional', 'Se calcula automáticamente si se deja vacío'],
        ['Total_Bs', 'Opcional', 'Monto total en Bs. (se calcula automáticamente si se deja vacío)'],
        ['Tasa_Paralelo', 'Opcional', 'Tasa Bs./$ del día de la operación (si se deja vacía usa tasa de referencia)'],
        ['Total_USD', 'Opcional', 'Equivalente en USD reales (se calcula automáticamente con Total_Bs / Tasa_Paralelo)'],
        ['Casa_de_Bolsa', 'Opcional', 'Nombre de la Casa de Bolsa (ej. Mercosur Casa de Bolsa)'],
        ['Notas', 'Opcional', 'Comentarios personales de la operación']
      ];
      if (window.XLSX) {
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet(rows);
        ws['!cols'] = [{wch:13},{wch:17},{wch:12},{wch:10},{wch:10},{wch:12},{wch:13},{wch:13},{wch:14},{wch:14},{wch:12},{wch:24},{wch:30}];
        const wsGuide = XLSX.utils.aoa_to_sheet(guide);
        wsGuide['!cols'] = [{wch:18},{wch:12},{wch:72}];
        XLSX.utils.book_append_sheet(wb, ws, 'Operaciones_BVC');
        XLSX.utils.book_append_sheet(wb, wsGuide, 'Instrucciones');
        XLSX.writeFile(wb, 'Plantilla_PORTAFOLIO_BVC.xlsx');
      }
      showToast('Plantilla oficial descargada (.xlsx)');
    }
    function handleExcelUpload(e) {
      const file = e.target.files?.[0];
      if (!file) return;
      const r = new FileReader();
      r.onload = (ev) => {
        pendingRows = [];
        try {
          if (window.XLSX) {
            const wb = XLSX.read(ev.target.result, { type: 'array', cellDates: true });
            const sheetName = wb.SheetNames.find(n => /operacion|historial|trades|cartera/i.test(n)) || wb.SheetNames[0];
            const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: '' });
            pendingRows = rawRows.map(pbvcRowToRealTrade).filter(Boolean);
          }
        } catch (err) {
          console.error('[PBVC] Error leyendo Excel/CSV:', err);
        }
        const p = document.getElementById('excel-preview');
        p.classList.remove('hidden');
        if (pendingRows.length) {
          const uniqTks = [...new Set(pendingRows.map(x => x.ticker))];
          p.innerHTML = `<strong>${file.name}</strong> · <strong>${pendingRows.length}</strong> operación(es) válidas (${uniqTks.slice(0, 6).join(', ')}${uniqTks.length > 6 ? '…' : ''}). Listo para importar y guardar en la nube.`;
        } else {
          p.innerHTML = `<span class="text-rose-400 font-bold">No se encontraron operaciones válidas en ${file.name}.</span> Verifica que incluya al menos Ticker, Títulos y Precio_Bs.`;
        }
        document.getElementById('btn-confirm-import').disabled = pendingRows.length === 0;
      };
      r.readAsArrayBuffer(file);
    }
    async function confirmExcelImport() {
      if (!pendingRows.length) return;
      const modeEl = document.querySelector('input[name="excel-import-mode"]:checked');
      const replaceAll = modeEl && modeEl.value === 'replace';
      if (replaceAll) {
        const ok = await window.pbvcConfirmModal({
          title: 'Reemplazar historial de ' + activeWallet,
          message: 'Se reemplazará todo el historial actual de "' + activeWallet + '" por las ' + pendingRows.length + ' operaciones del archivo Excel y se guardará en la nube.',
          confirmText: 'Reemplazar e importar',
          danger: true
        });
        if (!ok) return;
      }
      if (typeof window.pbvcImportRealTradesBatch === 'function') {
        await window.pbvcImportRealTradesBatch(pendingRows, replaceAll);
      }
      const nImported = pendingRows.length;
      pendingRows = [];
      const inp = document.getElementById('excel-file-input'); if (inp) inp.value = '';
      const prev = document.getElementById('excel-preview'); if (prev) prev.classList.add('hidden');
      const btn = document.getElementById('btn-confirm-import'); if (btn) btn.disabled = true;
      closeModal('excel-modal');
      showToast(`✅ ${nImported} operación(es) importadas en ${activeWallet} y guardadas en la nube`);
    }
    let tt; function showToast(m, allowUndo) { const t = document.getElementById('toast'); document.getElementById('toast-text').textContent = m; document.getElementById('toast-undo').classList.toggle('hidden', !allowUndo); t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), allowUndo ? 6000 : 2500); }
    window.pbvcConfirmModal = function (opts) {
      return new Promise(function (resolve) {
        var o = (typeof opts === 'string') ? { message: opts } : (opts || {});
        var modal = document.getElementById('pbvc-confirm-modal');
        if (!modal) { resolve(true); return; }
        var titleEl = document.getElementById('pbvc-confirm-title');
        var msgEl = document.getElementById('pbvc-confirm-msg');
        var okBtn = document.getElementById('pbvc-confirm-ok');
        var cancelBtn = document.getElementById('pbvc-confirm-cancel');
        var iconEl = document.getElementById('pbvc-confirm-icon');
        var isDanger = o.danger !== false;
        if (titleEl) titleEl.textContent = o.title || 'Confirmar acción';
        if (msgEl) msgEl.textContent = o.message || '¿Deseas continuar con esta acción?';
        if (okBtn) {
          okBtn.textContent = o.confirmText || (isDanger ? 'Eliminar' : 'Confirmar');
          okBtn.className = isDanger
            ? 'rounded-xl bg-rose-500 hover:bg-rose-400 px-4 py-2 text-xs font-extrabold text-white transition shadow-lg shadow-rose-500/20'
            : 'rounded-xl bg-amber-400 hover:bg-amber-300 px-4 py-2 text-xs font-extrabold text-slate-950 transition shadow-lg shadow-amber-400/20';
        }
        if (cancelBtn) cancelBtn.textContent = o.cancelText || 'Cancelar';
        if (iconEl) {
          iconEl.className = isDanger
            ? 'w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-rose-500/15 border border-rose-500/35 text-rose-400'
            : 'w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-amber-500/15 border border-amber-500/35 text-amber-400';
        }
        var done = false;
        function finish(val) {
          if (done) return;
          done = true;
          modal.classList.add('hidden');
          modal.classList.remove('flex');
          document.removeEventListener('keydown', onKey);
          modal.removeEventListener('click', onBackdrop);
          if (okBtn) okBtn.onclick = null;
          if (cancelBtn) cancelBtn.onclick = null;
          resolve(val);
        }
        function onKey(e) {
          if (e.key === 'Escape') finish(false);
          else if (e.key === 'Enter') finish(true);
        }
        function onBackdrop(e) {
          if (e.target === modal) finish(false);
        }
        if (okBtn) okBtn.onclick = function () { finish(true); };
        if (cancelBtn) cancelBtn.onclick = function () { finish(false); };
        modal.addEventListener('click', onBackdrop);
        document.addEventListener('keydown', onKey);
        modal.classList.remove('hidden');
        modal.classList.add('flex');
        if (window.lucide) { try { lucide.createIcons(); } catch (_) {} }
        if (cancelBtn) setTimeout(function () { try { cancelBtn.focus(); } catch (_) {} }, 30);
      });
    };
    window.pbvcPromptModal = function (opts) {
      return new Promise(function (resolve) {
        var o = (typeof opts === 'string') ? { message: opts } : (opts || {});
        var modal = document.getElementById('pbvc-prompt-modal');
        if (!modal) { resolve(null); return; }
        var titleEl = document.getElementById('pbvc-prompt-title');
        var msgEl = document.getElementById('pbvc-prompt-msg');
        var inputEl = document.getElementById('pbvc-prompt-input');
        var okBtn = document.getElementById('pbvc-prompt-ok');
        var cancelBtn = document.getElementById('pbvc-prompt-cancel');
        if (titleEl) titleEl.textContent = o.title || 'Nombre de la cartera';
        if (msgEl) msgEl.textContent = o.message || '';
        if (inputEl) {
          inputEl.value = o.defaultValue || '';
          inputEl.placeholder = o.placeholder || 'Ej. LARGO PLAZO';
        }
        if (okBtn) okBtn.textContent = o.confirmText || 'Guardar';
        if (cancelBtn) cancelBtn.textContent = o.cancelText || 'Cancelar';
        var done = false;
        function finish(val) {
          if (done) return;
          done = true;
          modal.classList.add('hidden');
          modal.classList.remove('flex');
          document.removeEventListener('keydown', onKey);
          modal.removeEventListener('click', onBackdrop);
          if (okBtn) okBtn.onclick = null;
          if (cancelBtn) cancelBtn.onclick = null;
          resolve(val);
        }
        function submitVal() {
          var v = inputEl ? String(inputEl.value || '').trim() : '';
          finish(v || null);
        }
        function onKey(e) {
          if (e.key === 'Escape') finish(null);
          else if (e.key === 'Enter') { e.preventDefault(); submitVal(); }
        }
        function onBackdrop(e) {
          if (e.target === modal) finish(null);
        }
        if (okBtn) okBtn.onclick = submitVal;
        if (cancelBtn) cancelBtn.onclick = function () { finish(null); };
        modal.addEventListener('click', onBackdrop);
        document.addEventListener('keydown', onKey);
        modal.classList.remove('hidden');
        modal.classList.add('flex');
        if (window.lucide) { try { lucide.createIcons(); } catch (_) {} }
        if (inputEl) setTimeout(function () { try { inputEl.focus(); inputEl.select(); } catch (_) {} }, 30);
      });
    };
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#wallet-btn') && !e.target.closest('#wallet-menu')) document.getElementById('wallet-menu').classList.add('hidden');
      if (!e.target.closest('#acct-btn') && !e.target.closest('#acct-menu')) document.getElementById('acct-menu').classList.add('hidden');
    });

    // (Inicialización movida al final del script para evitar TDZ)
  
    // ==================== DATOS ENRIQUECIDOS MERCADO BVC ====================
    const BVC_MARKET_FULL = [
      { tk:'GZL', name:'Grupo Zuliano', px:1550.00, usd:1.41, chg:0.00, bid:1650.00, ask:1750.00, bidVol:30, askVol:250, sma20:1532.04, spreadLbl:'Caro', spreadPct:'6,1%', titles:3175706, volNum:4878863271, vol:'4.878.863.271,00', fav:false },
      { tk:'MVZ.B', name:'Mercantil Serv. Financieros B', px:11450.00, usd:10.40, chg:12.37, bid:11165.00, ask:11169.99, bidVol:9, askVol:50, sma20:9905.26, spreadLbl:'Sano', spreadPct:'0,1%', titles:46513, volNum:336030665, vol:'336.030.665,42', fav:true },
      { tk:'IVC.B', name:'Invaca Clase B', px:520.00, usd:0.47, chg:0.00, bid:520.00, ask:539.99, bidVol:29, askVol:200, sma20:525.00, spreadLbl:'Moderado', spreadPct:'3,9%', titles:643547, volNum:333734270, vol:'333.734.270,24', fav:false },
      { tk:'TDV.D', name:'CANTV Clase D', px:1600.00, usd:1.45, chg:7.59, bid:1755.00, ask:1894.00, bidVol:40, askVol:120, sma20:1512.78, spreadLbl:'Caro', spreadPct:'7,9%', titles:249143, volNum:203401664, vol:'203.401.664,35', fav:false },
      { tk:'BNC', name:'Banco Nacional de Crédito', px:260.00, usd:0.24, chg:1.96, bid:258.00, ask:260.00, bidVol:626, askVol:1250, sma20:249.64, spreadLbl:'Sano', spreadPct:'0,8%', titles:469308, volNum:100284364, vol:'100.284.364,77', fav:true },
      { tk:'DOM', name:'Domínguez y Cía', px:1187.00, usd:1.08, chg:0.00, bid:1145.00, ask:1187.00, bidVol:10, askVol:167, sma20:1148.55, spreadLbl:'Moderado', spreadPct:'3,5%', titles:136826, volNum:95199727, vol:'95.199.727,50', fav:false },
      { tk:'BPV', name:'Banco Provincial', px:1600.00, usd:1.45, chg:3.88, bid:1680.00, ask:1850.00, bidVol:12, askVol:80, sma20:1672.06, spreadLbl:'Caro', spreadPct:'8,2%', titles:206559, volNum:361467448, vol:'361.467.448,40', fav:false },
      { tk:'BVCC', name:'Bolsa de Valores de Caracas', px:960.00, usd:0.87, chg:3.23, bid:952.00, ask:960.00, bidVol:50, askVol:830, sma20:929.20, spreadLbl:'Sano', spreadPct:'0,8%', titles:102212, volNum:74155360, vol:'74.155.360,11', fav:false },
      { tk:'RST.B', name:'Ron Santa Teresa Clase B', px:690.00, usd:0.63, chg:11.29, bid:700.00, ask:720.00, bidVol:85, askVol:310, sma20:609.50, spreadLbl:'Moderado', spreadPct:'2,9%', titles:143119, volNum:69217798, vol:'69.217.798,25', fav:false },
      { tk:'MPA', name:'Manpa', px:280.00, usd:0.25, chg:11.04, bid:270.00, ask:298.00, bidVol:22, askVol:90, sma20:233.03, spreadLbl:'Caro', spreadPct:'9,4%', titles:156610, volNum:27688102, vol:'27.688.102,54', fav:false },
      { tk:'MVZ.A', name:'Mercantil Serv. Financieros A', px:13710.00, usd:12.45, chg:-1.38, bid:12800.00, ask:13150.00, bidVol:5, askVol:14, sma20:13264.74, spreadLbl:'Moderado', spreadPct:'2,7%', titles:726, volNum:9846790, vol:'9.846.790,75', fav:false },
      { tk:'RST', name:'Ron Santa Teresa', px:542.00, usd:0.49, chg:-0.37, bid:540.00, ask:560.00, bidVol:40, askVol:110, sma20:548.10, spreadLbl:'Moderado', spreadPct:'3,6%', titles:246146, volNum:159642663, vol:'159.642.663,92', fav:false }
    ];

    let mktViewMode = 'compact';
    let mktFilter = 'all';
    let mktOnlyFavs = false;

    function spreadBadgeHtml(lbl, pct) {
      const cls = lbl === 'Sano'
        ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
        : lbl === 'Moderado'
          ? 'bg-amber-500/20 text-amber-400 border-amber-500/40'
          : 'bg-rose-500/20 text-rose-400 border-rose-500/40';
      return `<span class="inline-block rounded-full border px-2 py-0.5 text-[9.5px] font-extrabold ${cls}">${lbl}${pct ? ' ('+pct+')' : ''}</span>`;
    }

    function setMarketViewMode(mode) {
      mktViewMode = mode;
      const bC = document.getElementById('mkt-mode-compact');
      const bE = document.getElementById('mkt-mode-expanded');
      const g = document.getElementById('market-cards-grid');
      const t = document.getElementById('market-table-wrap');
      if (mode === 'compact') {
        g.classList.remove('hidden'); t.classList.add('hidden');
        bC.style.background = 'var(--gold)'; bC.style.color = '#0E1F38';
        bE.style.background = 'var(--bg-card-2)'; bE.style.color = 'var(--text)';
      } else {
        g.classList.add('hidden'); t.classList.remove('hidden');
        bE.style.background = 'var(--gold)'; bE.style.color = '#0E1F38';
        bC.style.background = 'var(--bg-card-2)'; bC.style.color = 'var(--text)';
      }
    }

    function setMarketFilter(f) {
      mktFilter = f;
      document.querySelectorAll('#mkt-filter-pills button').forEach(b => {
        if (b.dataset.f === f) {
          b.className = 'rounded-full bg-sky-500/20 border border-sky-500/50 px-2.5 py-0.5 text-sky-400';
        } else {
          b.className = 'card-2 rounded-full px-2.5 py-0.5 hover:border-sky-400';
        }
      });
      renderMarketTable();
    }

    function toggleMarketFavFilter() {
      mktOnlyFavs = !mktOnlyFavs;
      const btn = document.getElementById('mkt-fav-btn');
      if (btn) {
        btn.style.borderColor = mktOnlyFavs ? 'var(--gold)' : 'var(--border)';
        btn.style.color = mktOnlyFavs ? 'var(--gold)' : 'var(--text)';
      }
      renderMarketTable();
    }

    function toggleStockFav(tk) {
      var favs = [];
      try { favs = JSON.parse(localStorage.getItem('pbvc_fav_tickers_v2') || '["MVZ.B","BNC"]'); } catch (_) { favs = ['MVZ.B','BNC']; }
      if (!Array.isArray(favs)) favs = [];
      var idx = favs.indexOf(tk);
      if (idx !== -1) favs.splice(idx, 1);
      else favs.push(tk);
      try { localStorage.setItem('pbvc_fav_tickers_v2', JSON.stringify(favs)); } catch (_) {}
      if (typeof window.pbvcSaveAllNow === 'function') {
        window.pbvcSaveAllNow(function (st) { st.favTickersV2 = favs.slice(); });
      }
      const cnt = document.getElementById('mkt-fav-count');
      if (cnt) cnt.textContent = favs.length;
      renderMarketTable();
    }

    function renderMarketTable() {
      if (typeof window.renderFullMarketCards === 'function') {
        window.renderFullMarketCards();
      }
    }

    function openAuthPreviewModal(mode) {
      const m = document.getElementById('auth-preview-modal');
      const t = document.getElementById('auth-modal-title');
      const n = document.getElementById('auth-verify-note');
      if (mode === 'signup') {
        t.textContent = 'Crear Cuenta Gratis en PORTAFOLIO.BVC';
        n.classList.remove('hidden');
      } else {
        t.textContent = 'Iniciar Sesión en PORTAFOLIO.BVC';
        n.classList.add('hidden');
      }
      m.classList.remove('hidden');
    }

    function pbvcHasActiveSession() {
      try {
        var raw = localStorage.getItem('corpinv_bvc_sb_session');
        if (raw) {
          var s = JSON.parse(raw);
          if (s && s.access_token) return true;
        }
      } catch (_) {}
      return false;
    }

    window.setAppMode = function setAppMode(mode) {
      var pub = document.getElementById('public-landing-shell');
      var app = document.getElementById('app-logged-shell');
      var ceibaWrap = document.getElementById('ceiba-fab-wrap');
      var ceibaPanel = document.getElementById('ceiba-panel');
      if (mode === 'app') {
        if (!pbvcHasActiveSession()) {
          if (pub) pub.classList.remove('hidden');
          if (app) app.classList.add('hidden');
          if (ceibaWrap) ceibaWrap.classList.add('hidden');
          if (ceibaPanel) ceibaPanel.classList.add('hidden');
          if (typeof window.openAuthPreviewModal === 'function') window.openAuthPreviewModal('login');
          if (typeof window.showToast === 'function') window.showToast('Inicia sesión o crea tu cuenta gratis para entrar a la terminal');
          return false;
        }
        if (pub) pub.classList.add('hidden');
        if (app) app.classList.remove('hidden');
        if (ceibaWrap) ceibaWrap.classList.remove('hidden');
        window.scrollTo({ top: 0, behavior: 'auto' });
        if (window.lucide && typeof window.lucide.createIcons === 'function') { try { window.lucide.createIcons(); } catch (_) {} }
        return true;
      } else {
        if (pub) pub.classList.remove('hidden');
        if (app) app.classList.add('hidden');
        if (ceibaWrap) ceibaWrap.classList.add('hidden');
        if (ceibaPanel) ceibaPanel.classList.add('hidden');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return true;
      }
    };

    window.pbvcEnterOrLogin = function pbvcEnterOrLogin() {
      try {
        var raw = localStorage.getItem('corpinv_bvc_sb_session');
        if (raw) {
          var s = JSON.parse(raw);
          if (s && s.access_token && s.user && s.user.email) {
            window.setAppMode('app');
            return;
          }
        }
      } catch (_) {}
      if (typeof openAuthPreviewModal === 'function') openAuthPreviewModal('login');
    };

    function pbvcBuildLivePublicRows() {
      var liveMap = window.PBVC_LIVE_BY_TK || {};
      var liveKeys = Object.keys(liveMap).filter(function (k) { return Number(liveMap[k] && liveMap[k].price_bs) > 0; });
      if (!liveKeys.length) {
        return (typeof BVC_MARKET_FULL !== 'undefined' && Array.isArray(BVC_MARKET_FULL)) ? BVC_MARKET_FULL.slice() : [];
      }
      var nameMap = {};
      if (Array.isArray(window.PBVC_ALL_ISSUERS)) {
        window.PBVC_ALL_ISSUERS.forEach(function (it) { if (it && it.tk) nameMap[it.tk] = it.name || it.tk; });
      }
      if (typeof KNOWN_NAMES !== 'undefined' && KNOWN_NAMES) {
        Object.keys(KNOWN_NAMES).forEach(function (k) { if (!nameMap[k]) nameMap[k] = KNOWN_NAMES[k]; });
      }
      return liveKeys.map(function (tk) {
        var r = liveMap[tk] || {};
        var px = Number(r.price_bs || 0);
        var bid = Number(r.bid_price || 0);
        var ask = Number(r.ask_price || 0);
        var spreadPct = (bid > 0 && ask > 0 && ask >= bid) ? (((ask - bid) / ask) * 100) : null;
        return {
          tk: tk,
          name: nameMap[tk] || r.name || tk,
          px: px,
          chg: Number(r.change_pct || 0),
          sma20: Number(r.sma20 || 0),
          vol: Number(r.volume_bs || 0),
          shares: Number(r.volume_shares || 0),
          ibc: Number(r.ibc || 0),
          bid: bid,
          ask: ask,
          spreadPct: spreadPct
        };
      }).sort(function (a, b) { return (b.vol - a.vol) || a.tk.localeCompare(b.tk); });
    }

    function renderPublicMarket() {
      var grid = document.getElementById('pub-market-grid');
      if (!grid) return;
      var q = (document.getElementById('pub-search')?.value || '').trim().toUpperCase();
      var allRows = pbvcBuildLivePublicRows();
      var items = allRows.filter(function (s) {
        return !q || s.tk.includes(q) || String(s.name || '').toUpperCase().includes(q);
      }).slice(0, 9);
      if (!items.length) {
        grid.innerHTML = '<div class="col-span-full card-2 rounded-xl p-4 text-center muted">Sin emisoras que coincidan con "' + q + '".</div>';
        return;
      }
      grid.innerHTML = items.map(function (s) {
        var sp = s.spreadPct;
        var spHtml = (sp === null || !isFinite(sp))
          ? '<span class="rounded-full px-2 py-0.5 text-[10px] font-bold bg-slate-700/50 muted">Sin puntas</span>'
          : (sp <= 3.5
              ? '<span class="rounded-full px-2 py-0.5 text-[10px] font-bold bg-emerald-500/20 text-emerald-400">Sano (' + sp.toFixed(1).replace('.', ',') + '%)</span>'
              : sp <= 7
                ? '<span class="rounded-full px-2 py-0.5 text-[10px] font-bold bg-amber-500/20 text-amber-400">Moderado (' + sp.toFixed(1).replace('.', ',') + '%)</span>'
                : '<span class="rounded-full px-2 py-0.5 text-[10px] font-bold bg-rose-500/20 text-rose-400">Caro (' + sp.toFixed(1).replace('.', ',') + '%)</span>');
        var smaTxt = s.sma20 > 0 ? ('Bs. ' + s.sma20.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })) : '—';
        return '<button type="button" onclick="setAppMode(\'app\'); openStockAnalysis(\'' + s.tk + '\')" class="card-2 rounded-xl p-3 space-y-1.5 text-left hover:border-amber-400/60 transition">' +
          '<div class="flex items-start justify-between gap-2">' +
            '<div class="min-w-0"><div class="font-black text-sm">' + s.tk + '</div><div class="text-[10.5px] muted truncate">' + s.name + '</div></div>' +
            '<div class="text-right shrink-0"><div class="font-black">Bs. ' + s.px.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</div><div class="' + (s.chg >= 0 ? 'text-emerald-400' : 'text-rose-400') + ' font-bold text-[11px]">' + (s.chg > 0 ? '+' : '') + s.chg.toFixed(2) + '%</div></div>' +
          '</div>' +
          '<div class="flex justify-between items-center text-[10.5px] muted border-t pt-1.5" style="border-color: var(--border);">' +
            '<span>SMA20: ' + smaTxt + '</span>' + spHtml +
          '</div>' +
        '</button>';
      }).join('');
    }
    window.renderPublicMarket = renderPublicMarket;

    window.pbvcHydratePublicLanding = function pbvcHydratePublicLanding() {
      var rows = pbvcBuildLivePublicRows();
      if (!rows.length) return;

      // 1. Pulso del Mercado BVC (Hoy)
      var liveMap = window.PBVC_LIVE_BY_TK || {};
      var rawIbcEntry = liveMap.IBC || Object.values(liveMap).find(function (x) { return x && Number(x.ibc) >= 1000; });
      var ibcRow = rows.find(function (r) { return r.ibc >= 1000; });
      var ibcVal = (rawIbcEntry && Number(rawIbcEntry.ibc) >= 1000)
        ? Number(rawIbcEntry.ibc)
        : (rawIbcEntry && Number(rawIbcEntry.price_bs) >= 1000)
          ? Number(rawIbcEntry.price_bs)
          : (ibcRow ? ibcRow.ibc : Number(window.state && window.state.macro && window.state.macro.ibc || 0));
      if (!(ibcVal > 0)) ibcVal = 9981.09;
      var totalVol = rows.reduce(function (s, r) { return s + (r.vol || 0); }, 0);
      var totalSh = rows.reduce(function (s, r) { return s + (r.shares || 0); }, 0);
      var upCnt = rows.filter(function (r) { return r.chg > 0.005; }).length;
      var dnCnt = rows.filter(function (r) { return r.chg < -0.005; }).length;
      var flatCnt = Math.max(0, rows.length - upCnt - dnCnt);
      var topUp = rows.filter(function (r) { return r.chg > 0; }).sort(function (a, b) { return b.chg - a.chg; });
      var topDn = rows.filter(function (r) { return r.chg < 0; }).sort(function (a, b) { return a.chg - b.chg; });
      var topVol = rows.filter(function (r) { return r.vol > 0; }).sort(function (a, b) { return b.vol - a.vol; });

      var setT = function (id, txt) { var el = document.getElementById(id); if (el) el.textContent = txt; };
      if (ibcVal > 0) setT('pub-kpi-ibc', ibcVal.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
      setT('pub-kpi-ibc-chg', rows.length + ' emisoras en vivo');
      setT('pub-kpi-vol', totalVol >= 1e6 ? ('Bs. ' + (totalVol / 1e6).toLocaleString('es-VE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' M') : ('Bs. ' + Math.round(totalVol).toLocaleString('es-VE')));
      setT('pub-kpi-shares', Math.round(totalSh).toLocaleString('es-VE') + ' títulos');
      setT('pub-kpi-up', String(upCnt));
      setT('pub-kpi-down', String(dnCnt));
      setT('pub-kpi-flat', flatCnt + ' sin cambio');
      if (topUp[0]) {
        setT('pub-kpi-leader', topUp[0].tk);
        setT('pub-kpi-leader-sub', '+' + topUp[0].chg.toFixed(2).replace('.', ',') + '% · Bs. ' + topUp[0].px.toLocaleString('es-VE', { maximumFractionDigits: 2 }));
      } else if (topVol[0]) {
        setT('pub-kpi-leader', topVol[0].tk);
        setT('pub-kpi-leader-sub', 'Bs. ' + topVol[0].px.toLocaleString('es-VE', { maximumFractionDigits: 2 }));
      }

      // 2. TOP 3 cards
      var elUp = document.getElementById('pub-top-up');
      if (elUp) {
        elUp.innerHTML = '<div class="font-extrabold text-emerald-400">TOP 3 · MAYORES ALZAS</div>' +
          (topUp.length ? topUp.slice(0, 3).map(function (r) {
            return '<div class="flex justify-between"><span>' + r.tk + ' · Bs. ' + r.px.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</span><strong class="text-emerald-400">+' + r.chg.toFixed(2).replace('.', ',') + '%</strong></div>';
          }).join('') : '<div class="muted">Sin alzas registradas en la última rueda.</div>');
      }
      var elDn = document.getElementById('pub-top-down');
      if (elDn) {
        elDn.innerHTML = '<div class="font-extrabold text-rose-400">TOP 3 · MAYORES BAJAS</div>' +
          (topDn.length ? topDn.slice(0, 3).map(function (r) {
            return '<div class="flex justify-between"><span>' + r.tk + ' · Bs. ' + r.px.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</span><strong class="text-rose-400">' + r.chg.toFixed(2).replace('.', ',') + '%</strong></div>';
          }).join('') : '<div class="muted">Sin bajas registradas en la última rueda.</div>');
      }
      var elVol = document.getElementById('pub-top-vol');
      if (elVol) {
        elVol.innerHTML = '<div class="font-extrabold text-amber-400">TOP 3 · MÁS TRANSADOS (BS.)</div>' +
          (topVol.length ? topVol.slice(0, 3).map(function (r) {
            return '<div class="flex justify-between"><span>' + r.tk + ' · Bs. ' + r.px.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</span><strong class="text-amber-400">Bs. ' + Math.round(r.vol).toLocaleString('es-VE') + '</strong></div>';
          }).join('') : '<div class="muted">Sin volumen registrado aún.</div>');
      }

      // 3. Cintillo superior público
      var pt = document.getElementById('pub-ticker-track');
      if (pt) {
        var bcvNow = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('bcv') : 0) || 0;
        var parNow = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 0) || 0;
        var fxTxt = (bcvNow > 1 || parNow > 1)
          ? '<span class="muted">BCV: Bs. ' + bcvNow.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' · Paralelo: Bs. ' + parNow.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' · ' + rows.length + ' emisoras BVC en vivo</span>'
          : '';
        var ibcSpan = ibcVal > 0 ? '<span><strong>IBC</strong> ' + ibcVal.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</span>' : '';
        var itemsHtml = ibcSpan + rows.slice(0, 14).map(function (r) {
          return '<span><strong>' + r.tk + '</strong> Bs. ' + r.px.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' <span class="' + (r.chg < 0 ? 'text-rose-400' : 'text-emerald-400') + '">' + (r.chg >= 0 ? '+' : '') + r.chg.toFixed(2).replace('.', ',') + '%</span></span>';
        }).join('') + fxTxt;
        pt.innerHTML = itemsHtml + itemsHtml;
      }

      // 4. Grid de 9 emisoras en vivo
      renderPublicMarket();
    };
    function switchInvTab(tab) {
      if (typeof window.pbvcRenderSalidaAndDividends === 'function') window.pbvcRenderSalidaAndDividends();
      ['ord','salida','div'].forEach(t => {
        const pane = document.getElementById('inv-pane-' + t);
        const btn = document.getElementById('inv-tab-' + t);
        if (!pane || !btn) return;
        if (t === tab) {
          pane.classList.remove('hidden');
          btn.style.background = 'var(--gold)'; btn.style.color = '#0E1F38';
        } else {
          pane.classList.add('hidden');
          btn.style.background = 'var(--bg-card-2)'; btn.style.color = 'var(--text)';
        }
      });
    }

    function parseVeNum(str) {
      if (str === null || str === undefined) return 0;
      var s = String(str).replace(/[^0-9.,-]/g, '').replace(/[.,]+$/g, '').replace(/^[.,]+/g, '').trim();
      if (!s) return 0;
      if (s.indexOf(',') !== -1 && s.indexOf('.') !== -1) {
        if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
        else s = s.replace(/,/g, '');
      } else if (s.indexOf(',') !== -1) {
        var cParts = s.split(',');
        if (cParts[cParts.length - 1].length <= 4) s = s.replace(/\./g, '').replace(',', '.');
        else s = s.replace(/,/g, '');
      } else if (s.indexOf('.') !== -1) {
        var dParts = s.split('.');
        if (dParts.length === 2 && dParts[1].length !== 3) {
          // decimal con punto (ej. 1.0000 o 9.50)
        } else {
          s = s.replace(/\./g, '');
        }
      }
      var n = parseFloat(s);
      return isFinite(n) ? n : 0;
    }

    window.pbvcParseOrderSlipText = function (raw) {
      var text = String(raw || '').replace(/\r/g, '\n');
      var up = text.toUpperCase();
      var res = { type: null, ticker: null, date: '', settleDate: '', qty: 0, price: 0, comision: 0, iva: 0, registro: 0, totalFee: 0, netAmount: 0 };

      if (/\bVENTA\b|\bSELL\b|VENDID|ACREDITAD[OA]\s+EN\s+SU\s+CUENTA/.test(up)) res.type = 'SELL';
      else if (/\bCOMPRA\b|\bBUY\b|COMPRAD|DEBITAD[OA]\s+DE\s+SU\s+CUENTA/.test(up)) res.type = 'BUY';

      var known = ['MVZ.B','MVZ.A','RST.B','TDV.D','IVC.A','IVC.B','ABC.A','ALZ.B','CRM.A','ICP.B','IMP.B','MTC.B','PIV.B','BVCC','BNC','BPV','MPA','RST','DOM','ENV','FNC','EFE','GZL','PTN','SVS','TPG','CCR','CGQ','FNV','PGR','BVC'];
      for (var i = 0; i < known.length; i++) {
        var tk = known[i];
        var esc = tk.replace('.', '\\.');
        if (new RegExp('(?:^|[^A-Z0-9.])' + esc + '(?:[^A-Z0-9.]|$)').test(up)) {
          if (tk === 'BVC' && /OPERACIONES\s*\(\d+\)\s*\n\s*BVC\b/.test(up)) continue;
          res.ticker = tk;
          break;
        }
      }

      var normDate = function (d) {
        if (!d) return '';
        var m = String(d).match(/(\d{2})\/(\d{2})\/(\d{4})/);
        if (m) return m[3] + '-' + m[2] + '-' + m[1];
        var iso = String(d).match(/(\d{4}-\d{2}-\d{2})/);
        return iso ? iso[1] : '';
      };

      var fPacto = text.match(/fecha\s*(?:de\s*)?pacto[\s:]*([0-9]{2}\/[0-9]{2}\/[0-9]{4}|[0-9]{4}-[0-9]{2}-[0-9]{2})/i);
      var fReg = text.match(/fecha\s*(?:de\s*)?registro[\s:]*([0-9]{2}\/[0-9]{2}\/[0-9]{4}|[0-9]{4}-[0-9]{2}-[0-9]{2})/i);
      var fLiq = text.match(/(?:fecha\s*(?:de\s*)?liquidaci[oó]n|liq\.?)[\s:]*([0-9]{2}\/[0-9]{2}\/[0-9]{4}|[0-9]{4}-[0-9]{2}-[0-9]{2})/i);
      var fCompact = text.match(/([0-9]{2}\/[0-9]{2}\/[0-9]{4})\s*[·\-|]\s*liq\.?\s*([0-9]{2}\/[0-9]{2}\/[0-9]{4})/i);
      if (fPacto) res.date = normDate(fPacto[1]);
      else if (fCompact) res.date = normDate(fCompact[1]);
      else if (fReg) res.date = normDate(fReg[1]);
      if (fLiq) res.settleDate = normDate(fLiq[1]);
      else if (fCompact) res.settleDate = normDate(fCompact[2]);

      var qExec = text.match(/\bejecutado[\s:]+([0-9][0-9.,]*)\s*(?:\/\s*[0-9][0-9.,]*)?/i);
      var qCant = text.match(/(?:cant\.?|cantidad|t[ií]tulos|acciones)[\s:]+([0-9][0-9.,]*)/i);
      if (qExec) res.qty = parseVeNum(qExec[1]);
      else if (qCant) res.qty = parseVeNum(qCant[1]);

      var pxPact = text.match(/precio\s*pactado[\s:]+(?:bs\.?\s*)?([0-9][0-9.,]*)/i);
      var pxGen = text.match(/(?:^|\n)\s*precio[\s:]+(?:bs\.?\s*)?([0-9][0-9.,]*)/i);
      var pxLim = text.match(/precio\s*l[ií]mite[\s:]+(?:bs\.?\s*)?([0-9][0-9.,]*)/i);
      if (pxPact) res.price = parseVeNum(pxPact[1]);
      else if (pxGen) res.price = parseVeNum(pxGen[1]);
      else if (pxLim) res.price = parseVeNum(pxLim[1]);

      var mCom = text.match(/comisi[oó]n[\s:]+(?:bs\.?\s*)?([0-9][0-9.,]*)/i);
      var mIva = text.match(/\biva[\s:]+(?:bs\.?\s*)?([0-9][0-9.,]*)/i);
      var mReg = text.match(/(?:der\.?\s*(?:de\s*)?registro|derecho(?:s)?\s*de\s*registro)[\s:]+(?:bs\.?\s*)?([0-9][0-9.,]*)/i);
      var mNet = text.match(/monto\s*neto(?:\s*final)?[\s:]+(?:bs\.?\s*)?([0-9][0-9.,]*)/i);
      res.comision = mCom ? parseVeNum(mCom[1]) : 0;
      res.iva = mIva ? parseVeNum(mIva[1]) : 0;
      res.registro = mReg ? parseVeNum(mReg[1]) : 0;
      res.totalFee = Number((res.comision + res.iva + res.registro).toFixed(2));
      res.netAmount = mNet ? parseVeNum(mNet[1]) : 0;
      return res;
    };

    window.pbvcSyncOrderLivePrice = function (force) {
      var tkEl = document.getElementById('ord-ticker');
      var pxEl = document.getElementById('ord-px');
      if (!tkEl || !pxEl) return;
      var tk = String(tkEl.value || '').trim().toUpperCase();
      var liveMap = window.PBVC_LIVE_BY_TK || {};
      var row = liveMap[tk];
      var livePx = row ? Number(row.price_bs || 0) : 0;
      if (livePx > 0) {
        pxEl.placeholder = 'Último cierre: Bs. ' + livePx.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        if (force || !String(pxEl.value || '').trim()) {
          pxEl.value = livePx.toFixed(2);
        }
        if (typeof updateOrderBrokerFee === 'function') updateOrderBrokerFee();
      }
    };

    function autocompleteSlipDemo() {
      var raw = (document.getElementById('ord-slip')?.value || '').trim();
      if (!raw) { showToast('Pega primero el texto de tu boleta o detalle de operación'); return; }
      var parsed = window.pbvcParseOrderSlipText(raw);

      var typeEl = document.getElementById('ord-type');
      if (typeEl && parsed.type) {
        var opts = Array.from(typeEl.options || []);
        var want = parsed.type === 'SELL' ? 'VENTA' : 'COMPRA';
        var matchOpt = opts.find(function (o) { return o.text.toUpperCase().indexOf(want) !== -1; });
        if (matchOpt) typeEl.value = matchOpt.value;
      }
      var tkEl = document.getElementById('ord-ticker');
      if (tkEl && parsed.ticker) {
        var tkOpts = Array.from(tkEl.options || []);
        var tkMatch = tkOpts.find(function (o) { return o.value.toUpperCase() === parsed.ticker || o.text.toUpperCase().indexOf(parsed.ticker) === 0; });
        if (tkMatch) tkEl.value = tkMatch.value;
      }
      if (parsed.date && document.getElementById('ord-date')) document.getElementById('ord-date').value = parsed.date;
      if (parsed.settleDate && document.getElementById('ord-settle')) document.getElementById('ord-settle').value = parsed.settleDate;
      if (parsed.qty > 0 && document.getElementById('ord-qty')) document.getElementById('ord-qty').value = parsed.qty;
      if (parsed.price > 0 && document.getElementById('ord-px')) document.getElementById('ord-px').value = parsed.price.toFixed(2);

      var bruto = parsed.qty * parsed.price;
      if (parsed.totalFee > 0) {
        var feeBsEl = document.getElementById('ord-fee-bs');
        if (feeBsEl) feeBsEl.value = 'Bs. ' + parsed.totalFee.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        if (bruto > 0 && document.getElementById('ord-fee-pct')) {
          document.getElementById('ord-fee-pct').value = ((parsed.totalFee / bruto) * 100).toFixed(2);
        }
      } else if (typeof updateOrderBrokerFee === 'function') {
        updateOrderBrokerFee();
      }

      var parts = [];
      if (parsed.type) parts.push(parsed.type === 'SELL' ? 'VENTA' : 'COMPRA');
      if (parsed.ticker) parts.push(parsed.ticker);
      if (parsed.qty > 0) parts.push(parsed.qty + ' tít.');
      if (parsed.price > 0) parts.push('Bs. ' + parsed.price.toLocaleString('es-VE', { minimumFractionDigits: 2 }));
      if (parsed.totalFee > 0) parts.push('Com. Bs. ' + parsed.totalFee.toLocaleString('es-VE', { minimumFractionDigits: 2 }));
      showToast(parts.length ? 'Boleta cargada: ' + parts.join(' · ') : 'No se detectaron campos; revisa el texto pegado');
    }

    function calcBuyBs() {
      const bs = parseFloat(document.getElementById('buy-calc-bs')?.value) || 0;
      const fee = parseFloat(document.getElementById('buy-calc-fee')?.value) || 4.74;
      const qty = Math.floor((bs / (1 + fee/100)) / 960);
      const el = document.getElementById('buy-calc-out');
      if (el) el.innerHTML = `Con Bs. ${bs.toLocaleString('es-VE')} (comisión ${fee}%) compras aprox. <strong class="text-emerald-400">${qty} títulos de BVCC</strong> a Bs. 960,00.`;
    }

    function calcInf6m() {
      const ccy = document.getElementById('inf-ccy')?.value || 'USD';
      const lbl = document.getElementById('inf-base-lbl');
      if (lbl) lbl.textContent = ccy === 'BS' ? 'Capital Base (Bs.)' : 'Capital Base ($)';
      const rawBase = document.getElementById('inf-base')?.value;
      const rawRate = document.getElementById('inf-rate')?.value;
      const base = (rawBase === '' || rawBase === undefined || isNaN(parseFloat(rawBase))) ? 0 : Math.max(0, parseFloat(rawBase));
      const r = ((rawRate === '' || rawRate === undefined || isNaN(parseFloat(rawRate))) ? 0 : Math.max(0, parseFloat(rawRate))) / 100;
      const real = base / Math.pow(1 + r, 6);
      const loss = base > 0 ? (((real - base) / base) * 100) : 0;
      const fxPar = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 0) || 0;
      const el = document.getElementById('inf-out');
      if (!el) return;
      if (ccy === 'BS') {
        const eqUsd = fxPar > 1 ? ` · ≈ <strong>$${(real / fxPar).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong> Par. hoy` : '';
        el.innerHTML = `En 6 meses valdrá <strong class="text-amber-400">Bs. ${real.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} reales</strong> (<strong class="text-rose-400">${loss.toFixed(1)}%</strong> poder de compra)${eqUsd}.`;
      } else {
        const eqBs = fxPar > 1 ? ` · ≈ <strong>Bs. ${(real * fxPar).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong> Par. hoy` : '';
        el.innerHTML = `En 6 meses valdrá <strong class="text-amber-400">$${real.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} reales</strong> (<strong class="text-rose-400">${loss.toFixed(1)}%</strong> poder de compra)${eqBs}.`;
      }
    }

    // ==================== SIMULACIÓN: SUB-TABS + MERCADO (±%) + BACKTESTING ====================
    function initBacktestChart() {
      if (charts.bt) return;
      const ctx = document.getElementById('chart-backtest');
      if (!ctx) return;
      charts.bt = new Chart(ctx, {
        type: 'line',
        data: {
          labels: ['2022', '2023', '2024', '2025', '2026'],
          datasets: [
            { label: 'Estrategia SMA+RSI', data: [100, 118, 132, 149, 162.4], borderColor: '#10B981', backgroundColor: 'rgba(16,185,129,0.12)', fill: true, tension: 0.25 },
            { label: 'Comprar y Mantener', data: [100, 110, 121, 130, 141.0], borderColor: '#94A3B8', borderDash: [5,5], tension: 0.25 }
          ]
        },
        options: { responsive: true, maintainAspectRatio: false }
      });
    }

    function switchSimTab(tab) {
      ['mc','mkt','goal','bt'].forEach(t => {
        const pane = document.getElementById('sim-pane-' + t);
        const btn = document.getElementById('sim-tab-' + t);
        if (!pane || !btn) return;
        if (t === tab) {
          pane.classList.remove('hidden');
          btn.style.background = 'var(--gold)'; btn.style.color = '#0E1F38';
        } else {
          pane.classList.add('hidden');
          btn.style.background = 'var(--bg-card-2)'; btn.style.color = 'var(--text)';
        }
      });
      if (tab === 'mc' && typeof window.runStatSimulation === 'function') window.runStatSimulation();
      if (tab === 'mkt') updateMarketSim();
      if (tab === 'goal' && typeof window.updateGoalSim === 'function') window.updateGoalSim();
      if (tab === 'bt' && typeof window.updateBacktestSim === 'function') window.updateBacktestSim();
      if (typeof updateOrderBrokerFee === 'function') updateOrderBrokerFee();
    }

    function setMktSim(v) {
      const sl = document.getElementById('sim-mkt-slider');
      if (sl) { sl.value = v; updateMarketSim(); }
    }

    function updateMarketSim() {
      const mkt = parseFloat(document.getElementById('sim-mkt-slider')?.value) || 0;
      const fx = parseFloat(document.getElementById('sim-fx-slider')?.value) || 0;
      const pEl = document.getElementById('sim-mkt-pct'); if (pEl) pEl.textContent = (mkt>=0?'+':'') + mkt + '%';
      const bEl = document.getElementById('sim-mkt-badge'); if (bEl) bEl.textContent = (mkt>=0?'+':'') + mkt + '%';
      const fEl = document.getElementById('sim-fx-pct'); if (fEl) fEl.textContent = (fx>=0?'+':'') + fx + '%';
      const baseNet = 825.52;
      const factor = (1 + mkt/100) / (1 + fx/100);
      const simVal = baseNet * factor;
      const delta = simVal - baseNet;
      const vEl = document.getElementById('sim-mkt-val'); if (vEl) vEl.textContent = '$' + simVal.toFixed(2);
      const dEl = document.getElementById('sim-mkt-delta');
      if (dEl) { dEl.textContent = (delta>=0?'+':'-') + '$' + Math.abs(delta).toFixed(2); dEl.className = 'text-lg font-black sensitive ' + (delta>=0?'text-emerald-400':'text-rose-400'); }
      const holdings = [
        { tk:'BVCC', val:240.84 }, { tk:'RST.B', val:244.61 }, { tk:'BPV', val:203.16 }, { tk:'MVZ.B', val:187.18 }
      ];
      const rows = document.getElementById('sim-mkt-rows');
      if (rows) rows.innerHTML = holdings.map(h => `<div class="flex justify-between"><strong>${h.tk}</strong><span>$${(h.val*factor).toFixed(2)}</span><span class="${delta>=0?'text-emerald-400':'text-rose-400'} font-bold">${((factor-1)*100)>=0?'+':''}${((factor-1)*100).toFixed(1)}%</span></div>`).join('');
      const bars = document.getElementById('sim-mkt-bars');
      if (bars) bars.innerHTML = holdings.map(h => {
        const sv = h.val * factor;
        const pct = Math.min(100, Math.max(10, (sv / (300 * Math.max(1, factor))) * 100));
        return `<div><div class="flex justify-between font-bold mb-0.5"><span>${h.tk}</span><span>Hoy: $${h.val.toFixed(0)} → Simulado: <strong class="text-sky-400">$${sv.toFixed(2)}</strong></span></div><div class="h-2 rounded-full card-2 overflow-hidden"><div class="h-full bg-sky-400" style="width:${pct}%"></div></div></div>`;
      }).join('');
    }



  
    // ==================== CEIBA IA: GLOBO FLOTANTE ARRASTRABLE Y CHAT ACCIONABLE ====================
    function toggleCeibaGlobe(forceOpen) {
      const p = document.getElementById('ceiba-panel');
      const wrap = document.getElementById('ceiba-fab-wrap');
      if (!p) return;
      if (!pbvcHasActiveSession()) {
        p.classList.add('hidden');
        if (wrap) wrap.classList.add('hidden');
        if (forceOpen !== false && typeof window.openAuthPreviewModal === 'function') {
          window.openAuthPreviewModal('login');
          if (typeof window.showToast === 'function') window.showToast('Inicia sesión para usar Ceiba IA');
        }
        return;
      }
      if (typeof forceOpen === 'boolean') p.classList.toggle('hidden', !forceOpen);
      else p.classList.toggle('hidden');
      if (!p.classList.contains('hidden')) {
        setTimeout(() => document.getElementById('ceiba-chat-input')?.focus(), 50);
        if (window.lucide) lucide.createIcons();
      }
    }

    window.pbvcResetCeibaChat = function pbvcResetCeibaChat() {
      const log = document.getElementById('ceiba-chat-log');
      if (!log) return;
      log.innerHTML = '<div class="card-2 rounded-xl p-3 space-y-1.5">' +
        '<p class="leading-relaxed">Hola, soy <strong>Ceiba</strong>. Leo tus registros reales (compras, ventas, dividendos, costos promedio, metas y sectores) junto con los datos en vivo de la BVC.</p>' +
        '<p class="leading-relaxed">¿Qué quieres revisar hoy?</p>' +
        '</div>';
    };

    function appendCeibaMsg(htmlContent) {
      const log = document.getElementById('ceiba-chat-log');
      if (!log) return;
      const div = document.createElement('div');
      div.innerHTML = htmlContent;
      log.appendChild(div.firstElementChild);
      log.scrollTop = log.scrollHeight;
    }

    function showCeibaHistory() {
      appendCeibaMsg(`<div class="card-2 rounded-xl p-2.5 text-[11px] space-y-1 border-l-2 border-amber-400">
        <div class="font-extrabold" style="color: var(--gold);">Historial reciente</div>
        <div class="muted">• 28 Dic: Diagnóstico efecto precio vs. tasa (+3,4% / -0,6%)</div>
        <div class="muted">• 26 Dic: Análisis técnico de MPA y rango de 20 sesiones</div>
        <div class="muted">• 22 Dic: Registro de dividendo BPV (Bs. 4.000)</div>
      </div>`);
    }

    let ceibaTier = 'PRO';
    function pbvcLoadCeibaUsedToday() {
      try {
        const todayKey = (typeof window.pbvcGetCaracasNow === 'function') ? window.pbvcGetCaracasNow().isoDate : new Date().toISOString().slice(0, 10);
        const saved = JSON.parse(localStorage.getItem('pbvc_ceiba_usage_v2') || 'null');
        if (saved && saved.date === todayKey && isFinite(Number(saved.used))) return Number(saved.used);
      } catch (_) {}
      return 0;
    }
    function pbvcSaveCeibaUsedToday(n) {
      try {
        const todayKey = (typeof window.pbvcGetCaracasNow === 'function') ? window.pbvcGetCaracasNow().isoDate : new Date().toISOString().slice(0, 10);
        localStorage.setItem('pbvc_ceiba_usage_v2', JSON.stringify({ date: todayKey, used: Number(n) || 0 }));
      } catch (_) {}
    }
    let ceibaUsed = pbvcLoadCeibaUsedToday();

    function updateCeibaQuotaBadge() {
      const b = document.getElementById('ceiba-quota-badge');
      const maxQ = ceibaTier === 'PRO' ? 10 : 3;
      if (b) {
        b.textContent = `${ceibaUsed}/${maxQ} · ${ceibaTier}`;
        b.className = ceibaTier === 'PRO'
          ? 'rounded-full bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-extrabold text-emerald-400'
          : 'rounded-full bg-sky-500/20 border border-sky-500/40 px-2 py-0.5 text-[10px] font-extrabold text-sky-400';
      }
    }

    function toggleCeibaTierDemo() {
      ceibaTier = ceibaTier === 'PRO' ? 'FREE' : 'PRO';
      ceibaUsed = pbvcLoadCeibaUsedToday();
      updateCeibaQuotaBadge();
      const btn = document.getElementById('ceiba-tier-sim');
      if (btn) btn.textContent = ceibaTier === 'PRO' ? 'Ver como FREE' : 'Ver como PRO';
      showToast('Ceiba IA en modo: ' + ceibaTier);
    }

    function consumeCeibaQuery() {
      const maxQ = ceibaTier === 'PRO' ? 10 : 3;
      if (ceibaUsed >= maxQ) {
        appendCeibaMsg(`<div class="card-2 rounded-xl p-2.5 border border-amber-500/40 text-[11px]">Alcanzaste tu cupo diario de <strong>${maxQ} consultas (${ceibaTier})</strong>. ${ceibaTier==='FREE' ? 'Actualiza a PRO o invita amigos para ampliar tu límite diario.' : 'Se reinicia mañana.'}</div>`);
        return false;
      }
      ceibaUsed++;
      pbvcSaveCeibaUsedToday(ceibaUsed);
      updateCeibaQuotaBadge();
      return true;
    }

    function pbvcCeibaIssuerOptionsHtml() {
      var list = (window.PBVC_ALL_ISSUERS && window.PBVC_ALL_ISSUERS.length)
        ? window.PBVC_ALL_ISSUERS.map(function (x) { return x.tk; })
        : ['BNC','BPV','BVCC','MVZ.B','RST.B','MPA','TDV.D','DOM','GZL','IVC.B'];
      return list.map(function (tk) { return '<option value="' + tk + '">' + tk + '</option>'; }).join('');
    }

    function ceibaFreeCmd(kind) {
      if (!pbvcHasActiveSession()) { toggleCeibaGlobe(false); return; }
      if (!consumeCeibaQuery()) return;
      var w = (typeof WALLETS !== 'undefined' && WALLETS[activeWallet]) ? WALLETS[activeWallet] : { positions: [], usd: 0, bs: 0, costUsd: 0 };
      var liveMap = window.PBVC_LIVE_BY_TK || {};
      if (kind === 'costos') {
        var cRows = (w.positions || []).map(function (p) {
          var livePx = Number((liveMap[p.ticker] && liveMap[p.ticker].price_bs) || p.liveBs || p.avgBs || 0);
          return '<div>• <strong>' + p.ticker + '</strong>: ' + Number(p.qty || 0).toLocaleString('es-VE') + ' títulos · Prom <strong>Bs. ' + Number(p.avgBs || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</strong> · Hoy Bs. ' + livePx.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' (' + (p.chg || '0%') + ')</div>';
        }).join('') || '<div class="muted">Sin posiciones registradas.</div>';
        appendCeibaMsg('<div class="card-2 rounded-xl p-2.5 space-y-1"><div class="font-extrabold text-emerald-400">Costos promedio · ' + activeWallet + '</div>' + cRows + '</div>');
      } else if (kind === 'cartera') {
        var valUsd = Number(w.usd || 0);
        var invUsd = Number(w.costUsd || 0);
        var gainUsd = valUsd - invUsd;
        var gainPct = invUsd > 0 ? ((gainUsd / invUsd) * 100) : 0;
        var cls = gainUsd >= 0 ? 'text-emerald-400' : 'text-rose-400';
        appendCeibaMsg('<div class="card-2 rounded-xl p-2.5 space-y-1"><div class="font-extrabold text-emerald-400">Mi cartera hoy · ' + activeWallet + '</div><p>Invertido real: <strong>$' + invUsd.toFixed(2) + ' Par.</strong> · Valor actual: <strong>$' + valUsd.toFixed(2) + ' Par.</strong> (Bs. ' + Number(w.bs || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ') · Resultado: <strong class="' + cls + '">' + (gainUsd >= 0 ? '+' : '') + '$' + gainUsd.toFixed(2) + ' (' + (gainPct >= 0 ? '+' : '') + gainPct.toFixed(2) + '%)</strong> en ' + (w.positions ? w.positions.length : 0) + ' empresas.</p></div>');
      } else if (kind === 'resumen') {
        var rows = Object.keys(liveMap).map(function (tk) { return liveMap[tk]; }).filter(function (r) { return r && Number(r.price_bs) > 0; });
        var up = rows.filter(function (r) { return Number(r.change_pct || 0) > 0.01; }).length;
        var dn = rows.filter(function (r) { return Number(r.change_pct || 0) < -0.01; }).length;
        var eq = rows.length - up - dn;
        var top3 = rows.slice().sort(function (a, b) { return Number(b.change_pct || 0) - Number(a.change_pct || 0); }).slice(0, 3)
          .map(function (r) { return '<strong>' + r.ticker + ' (' + (Number(r.change_pct || 0) >= 0 ? '+' : '') + Number(r.change_pct || 0).toFixed(2) + '%)</strong>'; }).join(', ');
        var ibcRow = rows.find(function (r) { return Number(r.ibc) >= 1000; });
        var ibcTxt = ibcRow ? Number(ibcRow.ibc).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—';
        appendCeibaMsg('<div class="card-2 rounded-xl p-2.5 space-y-1"><div class="font-extrabold text-emerald-400">Resumen BVC en vivo</div><p>IBC: <strong>' + ibcTxt + '</strong> · ' + up + ' alzas, ' + dn + ' bajas, ' + eq + ' inmóviles (' + rows.length + ' activas). Líderes: ' + (top3 || 'Sin cierres hoy') + '.</p></div>');
      } else if (kind === 'sma20') {
        var below = Object.keys(liveMap).map(function (tk) {
          var r = liveMap[tk] || {};
          var px = Number(r.price_bs || 0), sma = Number(r.sma20 || 0);
          return { tk: tk, px: px, sma: sma, diff: (px > 0 && sma > 0) ? (((px - sma) / sma) * 100) : 0 };
        }).filter(function (x) { return x.px > 0 && x.sma > 0 && x.px < x.sma; }).sort(function (a, b) { return a.diff - b.diff; }).slice(0, 6);
        var bHtml = below.length ? below.map(function (x) {
          return '• <strong>' + x.tk + ':</strong> Bs. ' + x.px.toLocaleString('es-VE', { minimumFractionDigits: 2 }) + ' vs SMA20 Bs. ' + x.sma.toLocaleString('es-VE', { minimumFractionDigits: 2 }) + ' (<strong class="text-amber-400">' + x.diff.toFixed(1) + '%</strong>)';
        }).join('<br>') : '<span class="muted">Ninguna emisora con cierre está por debajo de su SMA20 hoy.</span>';
        appendCeibaMsg('<div class="card-2 rounded-xl p-2.5 space-y-1"><div class="font-extrabold text-sky-400">Acciones bajo SMA20 (en vivo)</div><p>' + bHtml + '</p></div>');
      }
    }

    function ceibaQuickCmd(type) {
      if (!pbvcHasActiveSession()) { toggleCeibaGlobe(false); return; }
      if (!consumeCeibaQuery()) return;
      var w = (typeof WALLETS !== 'undefined' && WALLETS[activeWallet]) ? WALLETS[activeWallet] : { positions: [], usd: 0, bs: 0, costUsd: 0 };
      var liveMap = window.PBVC_LIVE_BY_TK || {};
      var todayIso = (typeof window.pbvcGetCaracasNow === 'function') ? window.pbvcGetCaracasNow().isoDate : new Date().toISOString().slice(0, 10);

      if (type === 'diag') {
        var valUsd = Number(w.usd || 0);
        var invUsd = Number(w.costUsd || 0);
        var gainUsd = valUsd - invUsd;
        var gainPct = invUsd > 0 ? ((gainUsd / invUsd) * 100) : 0;
        var posList = (w.positions || []).slice().sort(function (a, b) { return Number(b.usd || 0) - Number(a.usd || 0); });
        var topPos = posList[0];
        var topWeight = (topPos && valUsd > 0) ? ((Number(topPos.usd || 0) / valUsd) * 100).toFixed(1) : '0';
        var spreadAlerts = posList.map(function (p) {
          var lv = liveMap[p.ticker] || {};
          var bid = Number(lv.bid_price || 0), ask = Number(lv.ask_price || 0);
          if (bid > 0 && ask > 0 && ask >= bid) {
            var sp = ((ask - bid) / bid) * 100;
            if (sp > 5) return '<strong>' + p.ticker + '</strong> (spread ' + sp.toFixed(1) + '%)';
          }
          return null;
        }).filter(Boolean);
        appendCeibaMsg('<div class="card-2 rounded-xl p-2.5 space-y-1 border-l-4 border-emerald-400">' +
          '<div class="font-extrabold text-emerald-400">Diagnóstico real · Cartera ' + activeWallet + '</div>' +
          '<p>Invertido: <strong>$' + invUsd.toFixed(2) + ' Par.</strong> · Valor actual: <strong>$' + valUsd.toFixed(2) + ' Par.</strong> · Resultado real: <strong class="' + (gainUsd >= 0 ? 'text-emerald-400' : 'text-rose-400') + '">' + (gainPct >= 0 ? '+' : '') + gainPct.toFixed(2) + '% (' + (gainUsd >= 0 ? '+' : '') + '$' + gainUsd.toFixed(2) + ')</strong>.</p>' +
          (topPos ? '<p class="text-[11px] muted">Mayor peso: <strong>' + topPos.ticker + '</strong> (' + topWeight + '% de tu cartera).' + (spreadAlerts.length ? ' Spread elevado en: ' + spreadAlerts.join(', ') + '.' : ' Sin alertas de spread crítico en tu cartera.') + '</p>' : '') +
        '</div>');
      } else if (type === 'orden') {
        const cid = 'c-ord-' + Date.now();
        appendCeibaMsg('<div id="' + cid + '" class="card-2 rounded-xl p-2.5 space-y-2 border border-amber-500/40">' +
          '<div class="font-extrabold" style="color: var(--gold);">Nueva Orden real · Indica los datos</div>' +
          '<div class="grid grid-cols-2 gap-1.5 text-[11px]">' +
            '<select id="' + cid + '-tk" onchange="syncCeibaOrderLivePrice(\'' + cid + '\')" class="input-field py-1">' + pbvcCeibaIssuerOptionsHtml() + '</select>' +
            '<select id="' + cid + '-tp" onchange="syncCeibaOrderFee(\'' + cid + '\')" class="input-field py-1"><option value="COMPRA">COMPRA</option><option value="VENTA">VENTA</option></select>' +
            '<input id="' + cid + '-qty" type="number" min="0" step="any" placeholder="Cantidad (ej. 10)" class="input-field py-1" />' +
            '<input id="' + cid + '-px" type="number" min="0" step="0.01" placeholder="Precio Bs." class="input-field py-1" />' +
            '<input id="' + cid + '-dt" type="date" value="' + todayIso + '" class="input-field py-1" title="Fecha liquidación / operación" />' +
            '<input id="' + cid + '-fee" type="number" step="0.01" value="2.42" class="input-field py-1" title="Comisión %" placeholder="Comisión %" />' +
          '</div>' +
          '<div class="flex gap-1.5">' +
            '<button onclick="confirmCeibaCustomOrder(\'' + cid + '\')" class="rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-black text-emerald-950">Guardar en Cartera</button>' +
            '<button onclick="document.getElementById(\'' + cid + '\').remove()" class="card rounded-lg px-2.5 py-1 text-[11px] font-bold">Cancelar</button>' +
          '</div>' +
        '</div>');
        syncCeibaOrderLivePrice(cid);
      } else if (type === 'cal') {
        const cid = 'c-cal-' + Date.now();
        const defTime = (typeof window.pbvcGetCaracasNow === 'function') ? window.pbvcGetCaracasNow().hhmm : '09:00';
        appendCeibaMsg('<div id="' + cid + '" class="card-2 rounded-xl p-2.5 space-y-2 border border-sky-500/40">' +
          '<div class="font-extrabold text-sky-400">Agendar en Calendario · Fecha, hora y nota</div>' +
          '<div class="grid grid-cols-2 gap-1.5 text-[11px]">' +
            '<input id="' + cid + '-dt" type="date" value="' + todayIso + '" class="input-field py-1" />' +
            '<input id="' + cid + '-tm" type="time" value="' + defTime + '" class="input-field py-1" title="Hora de la notificación (Caracas)" />' +
            '<input id="' + cid + '-tx" type="text" placeholder="Ej: Dividendo BPV / Revisar MPA" class="input-field py-1 col-span-2" />' +
          '</div>' +
          '<div class="flex gap-1.5">' +
            '<button onclick="confirmCeibaCalCustom(\'' + cid + '\')" class="rounded-lg bg-sky-500 px-2.5 py-1 text-[11px] font-black text-slate-950">Agendar Fecha</button>' +
            '<button onclick="document.getElementById(\'' + cid + '\').remove()" class="card rounded-lg px-2.5 py-1 text-[11px] font-bold">Cancelar</button>' +
          '</div>' +
        '</div>');
      } else if (type === 'alerta') {
        const cid = 'c-al-' + Date.now();
        appendCeibaMsg('<div id="' + cid + '" class="card-2 rounded-xl p-2.5 space-y-2 border border-violet-500/40">' +
          '<div class="font-extrabold text-violet-400">Alerta de Precio o Favorito</div>' +
          '<div class="grid grid-cols-2 gap-1.5 text-[11px]">' +
            '<select id="' + cid + '-tk" class="input-field py-1">' + pbvcCeibaIssuerOptionsHtml() + '</select>' +
            '<input id="' + cid + '-px" type="number" step="0.01" placeholder="Precio objetivo Bs. (opcional)" class="input-field py-1" />' +
          '</div>' +
          '<div class="flex flex-wrap gap-1.5">' +
            '<button onclick="confirmCeibaAlertCustom(\'' + cid + '\')" class="rounded-lg bg-violet-500 px-2.5 py-1 text-[11px] font-black text-white">Guardar Alerta + Fav</button>' +
            '<button onclick="document.getElementById(\'' + cid + '\').remove()" class="card rounded-lg px-2.5 py-1 text-[11px] font-bold">Cancelar</button>' +
          '</div>' +
        '</div>');
      }
    }

    function syncCeibaOrderLivePrice(cid) {
      var tkEl = document.getElementById(cid + '-tk');
      var pxEl = document.getElementById(cid + '-px');
      if (!tkEl || !pxEl) return;
      var tk = String(tkEl.value || '').trim().toUpperCase();
      var liveMap = window.PBVC_LIVE_BY_TK || {};
      var livePx = (liveMap[tk] && Number(liveMap[tk].price_bs || 0)) || 0;
      if (livePx > 0) {
        pxEl.value = livePx.toFixed(2);
        pxEl.placeholder = 'Cierre: Bs. ' + livePx.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      }
    }

    function syncCeibaOrderFee(cid) {
      const tp = document.getElementById(cid + '-tp')?.value || 'COMPRA';
      const feeInp = document.getElementById(cid + '-fee');
      if (feeInp) feeInp.value = (tp === 'VENTA') ? '3.42' : '2.42';
    }

    function confirmCeibaCustomOrder(cid) {
      const tk = String(document.getElementById(cid + '-tk')?.value || '').trim().toUpperCase();
      const tp = String(document.getElementById(cid + '-tp')?.value || 'COMPRA').toUpperCase();
      const type = tp === 'VENTA' ? 'SELL' : 'BUY';
      const qty = parseFloat(document.getElementById(cid + '-qty')?.value);
      const px = parseFloat(document.getElementById(cid + '-px')?.value);
      const dt = String(document.getElementById(cid + '-dt')?.value || '').trim() || new Date().toISOString().slice(0, 10);
      const rawFee = document.getElementById(cid + '-fee')?.value;
      const feePct = (rawFee === '' || isNaN(parseFloat(rawFee))) ? 0 : Math.max(0, parseFloat(rawFee));
      if (!tk || !(qty > 0) || !(px > 0)) { showToast('Indica empresa, cantidad y precio en Bs.'); return; }

      const grossBs = qty * px;
      const feeBs = Number((grossBs * feePct / 100).toFixed(2));
      const totalBs = type === 'SELL' ? Math.max(0, grossBs - feeBs) : (grossBs + feeBs);
      const fxPar = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 1) || 1;
      const totalUsd = fxPar > 0 ? Number((totalBs / fxPar).toFixed(2)) : 0;

      if (typeof window.pbvcAddRealTrade === 'function') {
        window.pbvcAddRealTrade({
          id: 'tr_ceiba_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          date: dt,
          tradeDate: dt,
          settleDate: dt,
          type: type,
          ticker: tk,
          shares: qty,
          qty: qty,
          price: px,
          priceBs: px,
          fee: feeBs,
          feeBs: feeBs,
          feePct: feePct,
          totalBs: Number(totalBs.toFixed(2)),
          totalUsd: totalUsd,
          fxParallel: fxPar
        });
      }
      const el = document.getElementById(cid);
      if (el) el.innerHTML = '<div class="text-emerald-400 font-bold">✅ ' + tp + ' guardada en tu cartera: ' + qty + ' títulos de ' + tk + ' a Bs. ' + px.toLocaleString('es-VE', { minimumFractionDigits: 2 }) + ' (' + dt + ' · comisión ' + feePct + '%).</div>';
      showToast('Orden ' + tk + ' guardada en tu cartera (' + dt + ')');
    }

    function confirmCeibaCalCustom(cid) {
      const defDt = (typeof window.pbvcGetCaracasNow === 'function') ? window.pbvcGetCaracasNow().isoDate : new Date().toISOString().slice(0, 10);
      const dt = document.getElementById(cid + '-dt')?.value || defDt;
      const tm = (document.getElementById(cid + '-tm')?.value || '09:00').trim();
      const tx = (document.getElementById(cid + '-tx')?.value || '').trim() || 'Recordatorio BVC';
      confirmCeibaCalEvent(cid, dt, tx, tm);
    }

    function confirmCeibaAlertCustom(cid) {
      const tk = String(document.getElementById(cid + '-tk')?.value || '').trim().toUpperCase();
      const px = parseFloat(document.getElementById(cid + '-px')?.value);
      if (!tk) { showToast('Selecciona una empresa'); return; }
      // 1. Guardar en Favoritos reales
      try {
        var favs = JSON.parse(localStorage.getItem('pbvc_fav_tickers_v2') || '["MVZ.B","BNC"]');
        if (!Array.isArray(favs)) favs = [];
        if (favs.indexOf(tk) === -1) favs.push(tk);
        localStorage.setItem('pbvc_fav_tickers_v2', JSON.stringify(favs));
        if (typeof window.pbvcSaveAllNow === 'function') {
          window.pbvcSaveAllNow(function (st) { st.favTickersV2 = favs.slice(); });
        }
        if (typeof window.renderFullMarketCards === 'function') window.renderFullMarketCards();
          if (typeof window.pbvcSyncOrderLivePrice === 'function') window.pbvcSyncOrderLivePrice(false);
      } catch (_) {}
      // 2. Guardar alerta real en localStorage (pbvc_beta_be_alerts_v2) si indicó precio
      var msg = '⭐ ' + tk + ' añadido a Favoritos en Mercado Vivo.';
      if (isFinite(px) && px > 0) {
        try {
          var alerts = JSON.parse(localStorage.getItem('pbvc_beta_be_alerts_v2') || '{}');
          alerts[tk] = { targetBs: px, createdAt: new Date().toISOString() };
          localStorage.setItem('pbvc_beta_be_alerts_v2', JSON.stringify(alerts));
          if (typeof window.pbvcSaveAllNow === 'function') {
            window.pbvcSaveAllNow(function (st) { st.beAlertsV2 = alerts; });
          }
        } catch (_) {}
        msg = '🔔 Alerta guardada para ' + tk + ' en Bs. ' + px.toLocaleString('es-VE', { minimumFractionDigits: 2 }) + ' y marcado como Favorito.';
      }
      const el = document.getElementById(cid);
      if (el) el.innerHTML = '<div class="text-emerald-400 font-bold">' + msg + '</div>';
      showToast(msg);
    }

    function confirmCeibaCalEvent(cardId, dateStr, title, timeStr) {
      var cleanTm = (timeStr && /^\d{1,2}:\d{2}$/.test(String(timeStr).trim())) ? String(timeStr).trim() : '09:00';
      if (typeof window.pbvcAddCalendarEvent === 'function') {
        window.pbvcAddCalendarEvent(dateStr, title, cleanTm);
      } else {
        if (typeof CAL_EVENTS !== 'undefined') CAL_EVENTS.push({ date: dateStr, text: title });
        if (typeof renderCalendarEvents === 'function') renderCalendarEvents();
      }
      // Abrir el panel del calendario lateral si está colapsado
      var calBody = document.getElementById('cal-body');
      if (calBody && calBody.classList.contains('hidden') && typeof toggleCal === 'function') toggleCal();
      const el = document.getElementById(cardId);
      if (el) el.innerHTML = '<div class="text-emerald-400 font-bold">📅 Agendado y guardado en tu Calendario: ' + dateStr + ' · ' + title + '</div>';
      showToast('Fecha agendada en tu Calendario (' + dateStr + ')');
    }

    function sendCeibaChat(ev) {
      ev.preventDefault();
      if (!pbvcHasActiveSession()) { toggleCeibaGlobe(false); return; }
      const inp = document.getElementById('ceiba-chat-input');
      const txt = (inp?.value || '').trim();
      if (!txt) return;
      inp.value = '';
      appendCeibaMsg('<div class="rounded-xl p-2.5 ml-8 text-right font-semibold" style="background: rgba(212,167,67,0.16);">' + txt.replace(/</g, '&lt;') + '</div>');
      const low = txt.toLowerCase();

      // 1. Comando directo de calendario: "agendar 2027-01-15 Dividendo BPV"
      const mCal = txt.match(/(?:agend\w*|recorda\w*|calendario)\s+(\d{4}-\d{2}-\d{2})\s+(.+)/i);
      if (mCal) {
        const cid = 'c-cal-dir-' + Date.now();
        appendCeibaMsg('<div id="' + cid + '" class="card-2 rounded-xl p-2.5 text-xs">Agendando...</div>');
        confirmCeibaCalEvent(cid, mCal[1], mCal[2].trim());
        return;
      }
      // 2. Comando directo de orden: "comprar 10 BVCC a 950" o "vender 5 MVZ.B a 11500"
      const mOrd = txt.match(/(compr\w*|vend\w*)\s+([0-9]+(?:[.,][0-9]+)?)\s+([A-Z]{2,5}(?:\.[A-Z])?)\s+(?:a|@)\s*(?:bs\.?\s*)?([0-9.,]+)/i);
      if (mOrd && typeof window.pbvcAddRealTrade === 'function') {
        const isSell = /^vend/i.test(mOrd[1]);
        const qty = parseFloat(mOrd[2].replace(',', '.'));
        const tk = mOrd[3].toUpperCase();
        const px = typeof parseVeNum === 'function' ? parseVeNum(mOrd[4]) : parseFloat(mOrd[4].replace(',', '.'));
        const dt = new Date().toISOString().slice(0, 10);
        if (qty > 0 && px > 0) {
          const feePct = isSell ? 3.42 : 2.42;
          const gross = qty * px;
          const feeBs = Number((gross * feePct / 100).toFixed(2));
          const totalBs = isSell ? Math.max(0, gross - feeBs) : (gross + feeBs);
          const fxPar = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 1) || 1;
          window.pbvcAddRealTrade({
            id: 'tr_ceiba_' + Date.now(), date: dt, tradeDate: dt, settleDate: dt,
            type: isSell ? 'SELL' : 'BUY', ticker: tk, shares: qty, qty: qty,
            price: px, priceBs: px, fee: feeBs, feeBs: feeBs, feePct: feePct,
            totalBs: Number(totalBs.toFixed(2)), totalUsd: fxPar > 0 ? Number((totalBs / fxPar).toFixed(2)) : 0, fxParallel: fxPar
          });
          appendCeibaMsg('<div class="card-2 rounded-xl p-2.5 text-emerald-400 font-bold">✅ ' + (isSell ? 'VENTA' : 'COMPRA') + ' ejecutada y guardada: ' + qty + ' ' + tk + ' a Bs. ' + px.toLocaleString('es-VE', { minimumFractionDigits: 2 }) + ' (' + dt + ').</div>');
          showToast('Orden ' + tk + ' guardada desde Ceiba');
          return;
        }
      }
      // 3. Rutas rápidas por intención
      if (low.includes('agend') || low.includes('calendario') || low.includes('recorda')) ceibaQuickCmd('cal');
      else if (low.includes('compr') || low.includes('vend') || low.includes('orden')) ceibaQuickCmd('orden');
      else if (low.includes('alert') || low.includes('avis') || low.includes('fav')) ceibaQuickCmd('alerta');
      else if (low.includes('diag')) ceibaQuickCmd('diag');
      else if (low.includes('costo') || low.includes('prom')) ceibaFreeCmd('costos');
      else if (low.includes('sma')) ceibaFreeCmd('sma20');
      else if (low.includes('resumen') || low.includes('ibc') || low.includes('mercado')) ceibaFreeCmd('resumen');
      else ceibaFreeCmd('cartera');
    }

    // Arrastre libre unificado (Pointer Events: 1 solo toque abre chat en móvil y PC, arrastrar mueve el globo)
    (function initCeibaDrag() {
      const wrap = document.getElementById('ceiba-fab-wrap');
      const btn = document.getElementById('ceiba-fab-btn');
      if (!wrap || !btn) return;
      // Restaurar última posición guardada (acotada a la pantalla actual)
      try {
        const savedPos = JSON.parse(localStorage.getItem('pbvc_ceiba_pos_v2') || 'null');
        if (savedPos && isFinite(savedPos.right) && isFinite(savedPos.bottom)) {
          wrap.style.right = Math.max(10, Math.min(window.innerWidth - 68, savedPos.right)) + 'px';
          wrap.style.bottom = Math.max(12, Math.min(window.innerHeight - 68, savedPos.bottom)) + 'px';
        }
      } catch (_) {}

      let dragging = false, moved = false, activePointerId = null;
      let startX = 0, startY = 0, origRight = 20, origBottom = 20;

      const finishPointer = (e, cancelled) => {
        if (!dragging || (activePointerId !== null && e.pointerId !== activePointerId)) return;
        dragging = false;
        activePointerId = null;
        btn.classList.remove('is-dragging');
        try { btn.releasePointerCapture(e.pointerId); } catch (_) {}
        if (moved) {
          try {
            localStorage.setItem('pbvc_ceiba_pos_v2', JSON.stringify({
              right: parseFloat(wrap.style.right) || 20,
              bottom: parseFloat(wrap.style.bottom) || 20
            }));
          } catch (_) {}
        } else if (!cancelled) {
          toggleCeibaGlobe();
          const panel = document.getElementById('ceiba-panel');
          const isOpen = panel && !panel.classList.contains('hidden');
          btn.classList.toggle('is-active', !!isOpen);
          if (isOpen && typeof triggerSmoothFade === 'function') triggerSmoothFade(panel);
        }
      };

      btn.addEventListener('pointerdown', (e) => {
        if (e.button && e.button !== 0) return;
        dragging = true;
        moved = false;
        activePointerId = e.pointerId;
        startX = e.clientX;
        startY = e.clientY;
        origRight = parseFloat(wrap.style.right) || 20;
        origBottom = parseFloat(wrap.style.bottom) || 20;
        btn.classList.add('is-dragging');
        try { btn.setPointerCapture(e.pointerId); } catch (_) {}
      });

      btn.addEventListener('pointermove', (e) => {
        if (!dragging || e.pointerId !== activePointerId) return;
        const dx = startX - e.clientX;
        const dy = startY - e.clientY;
        if (Math.abs(dx) > 10 || Math.abs(dy) > 10) moved = true;
        if (!moved) return;
        const nextR = Math.max(10, Math.min(window.innerWidth - 68, origRight + dx));
        const nextB = Math.max(12, Math.min(window.innerHeight - 68, origBottom + dy));
        wrap.style.right = nextR + 'px';
        wrap.style.bottom = nextB + 'px';
      });

      btn.addEventListener('pointerup', (e) => finishPointer(e, false));
      btn.addEventListener('pointercancel', (e) => finishPointer(e, true));
    })();

    // Asegurar que al abrir Calendario siempre se pinten los días completos
    const _origToggleCal = typeof toggleCalendar === 'function' ? toggleCalendar : null;
    if (_origToggleCal) {
      window.toggleCalendar = function(force) {
        _origToggleCal(force);
        renderCalendarEvents();
      };
    }

    // ==================== INICIALIZACIÓN LIMPIA FINAL (SIN TDZ) ====================
    renderShortcuts();
    renderWallets();
    renderMarketTable();
    renderCalendarEvents();
    renderTreemap();
    calcCompound();
    calcFx();
    updateMarketSim();
    initChartsFor('resumen');
    if (window.lucide) lucide.createIcons();

  
    function startDuelDemo() {
      if (typeof activeDuelTickers !== 'undefined' && activeDuelTickers.length < 2) {
        showToast('Añade al menos 2 acciones para iniciar el duelo VS');
        return;
      }
      const st = document.getElementById('duel-status-pill');
      if (st) {
        st.textContent = '● En curso desde 2026-12-29 (Día 1 · Entrada fija registrada)';
        st.className = 'rounded-full bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-400';
      }
      pbvcPersistDuelState();
      if (typeof renderDuelChart === 'function') renderDuelChart();
      showToast('Duelo VS iniciado con entrada fija de hoy');
    }

    async function resetDuelDemo() {
      var ok = await window.pbvcConfirmModal({
        title: 'Reiniciar duelo VS',
        message: '¿Reiniciar el duelo actual? Podrás agregar nuevas acciones y volver a iniciar.',
        confirmText: 'Reiniciar',
        danger: false
      });
      if (!ok) return;
      if (typeof activeDuelTickers !== 'undefined') activeDuelTickers.length = 0;
      const st = document.getElementById('duel-status-pill');
      if (st) {
        st.textContent = '⏸ Duelo reiniciado · Configura acciones y pulsa Iniciar VS';
        st.className = 'rounded-full bg-amber-500/15 border border-amber-500/40 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-300';
      }
      pbvcPersistDuelState();
      if (typeof renderDuelChart === 'function') renderDuelChart();
      showToast('Duelo reiniciado · Elige tus acciones y pulsa Iniciar VS');
    }

  
    let activeDuelModeNum = _initDuelMode;
    function selectDuelMode(num) {
      activeDuelModeNum = num;
      try { localStorage.setItem(PBVC_DUEL_MODE_KEY, String(num)); } catch (_) {}
      const cfg = {
        1: { tickers: [], title: 'Duelo #1 · Cara a Cara (2 Acciones)', pro: false },
        2: { tickers: [], title: 'Duelo #2 · Cara a Cara (2 Acciones)', pro: false },
        3: { tickers: [], title: 'Duelo #3 · Batalla Multi-Acción BVC (Comportamiento Diario)', pro: true }
      }[num];
      [1, 2, 3].forEach(n => {
        const b = document.getElementById('duel-btn-' + n);
        if (!b) return;
        if (n === num) {
          b.style.background = 'var(--gold)';
          b.style.color = '#0E1F38';
          b.style.borderColor = 'transparent';
        } else {
          b.style.background = 'var(--bg-card-2)';
          b.style.color = 'var(--text)';
          b.style.borderColor = 'var(--border)';
        }
      });
      const tEl = document.getElementById('duel-active-title');
      if (tEl) tEl.textContent = cfg.title;
      const tierEl = document.getElementById('duel-active-tier');
      if (tierEl) {
        tierEl.textContent = cfg.pro ? 'PRO' : 'FREE';
        tierEl.className = cfg.pro ? 'badge-pro' : 'badge-free';
      }
      const savedSlots = pbvcLoadDuelSlots();
      const slotList = Array.isArray(savedSlots[num]) ? savedSlots[num] : cfg.tickers;
      if (typeof setDuelPreset === 'function') {
        setDuelPreset(slotList, cfg.title);
      }
    }

  
    function initFichaIndicatorCharts() {
      if (!charts.fichaRsi && document.getElementById('chart-ficha-rsi')) {
        charts.fichaRsi = new Chart(document.getElementById('chart-ficha-rsi'), {
          type: 'line',
          data: {
            labels: ['12-15','12-17','12-19','12-22','12-24','12-25','12-26','12-28','12-29'],
            datasets: [
              { label: 'RSI (14)', data: [48, 52, 56, 61, 58, 76, 82, 54, 65.2], borderColor: '#A78BFA', backgroundColor: 'rgba(167,139,250,0.14)', fill: true, tension: 0.3, pointRadius: 2.5 },
              { label: '70', data: [70,70,70,70,70,70,70,70,70], borderColor: 'rgba(244,63,94,0.6)', borderDash: [4,4], pointRadius: 0 },
              { label: '30', data: [30,30,30,30,30,30,30,30,30], borderColor: 'rgba(16,185,129,0.6)', borderDash: [4,4], pointRadius: 0 }
            ]
          },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { min: 0, max: 100 } } }
        });
      }
      if (!charts.fichaMacd && document.getElementById('chart-ficha-macd')) {
        charts.fichaMacd = new Chart(document.getElementById('chart-ficha-macd'), {
          data: {
            labels: ['12-15','12-17','12-19','12-22','12-24','12-25','12-26','12-28','12-29'],
            datasets: [
              { type: 'bar', label: 'Histograma', data: [0, 0.4, 0.8, 1.2, 0.9, 2.4, 3.1, 2.9, 3.3], backgroundColor: 'rgba(16,185,129,0.6)' },
              { type: 'line', label: 'MACD', data: [0, 1.1, 2.2, 3.6, 4.1, 6.8, 8.5, 8.9, 9.4], borderColor: '#38BDF8', tension: 0.25, pointRadius: 0 },
              { type: 'line', label: 'Señal', data: [0, 0.7, 1.4, 2.4, 3.2, 4.4, 5.4, 6.0, 6.1], borderColor: '#F59E0B', tension: 0.25, pointRadius: 0 }
            ]
          },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { boxWidth: 10, font: { size: 10 } } } } }
        });
      }
    }

    function switchFichaTab(tab) {
      ['resumen','indicadores','lectura'].forEach(t => {
        const p = document.getElementById('ficha-pane-' + t);
        const b = document.getElementById('ficha-tab-' + t);
        if (!p || !b) return;
        if (t === tab) {
          p.classList.remove('hidden');
          b.style.background = 'var(--gold)';
          b.style.color = '#0E1F38';
        } else {
          p.classList.add('hidden');
          b.style.background = 'transparent';
          b.style.color = 'var(--muted)';
        }
      });
      if (tab === 'indicadores') setTimeout(initFichaIndicatorCharts, 40);
    }

  
    let lastAuthMode = 'login';
    const _origOpenAuth = openAuthPreviewModal;
    openAuthPreviewModal = function(mode) {
      lastAuthMode = mode;
      _origOpenAuth(mode);
    };
    function finishAuthPreview() {
      document.getElementById('auth-preview-modal').classList.add('hidden');
      setAppMode('app');
      if (lastAuthMode === 'signup') {
        openInvestmentModeModal();
      } else {
        showToast('Sesión iniciada correctamente');
      }
    }
    function openInvestmentModeModal() {
      document.getElementById('onboarding-mode-modal')?.classList.remove('hidden');
    }
    function selectInvestmentMode(modeLabel) {
      const el = document.getElementById('acct-mode-lbl');
      if (el) el.textContent = modeLabel;
      document.getElementById('onboarding-mode-modal')?.classList.add('hidden');
      showToast('Modo seleccionado: ' + modeLabel);
    }
    function openManualPreviewModal() {
      document.getElementById('manual-pdf-modal')?.classList.remove('hidden');
    }

  
    // ==================== BUSCADOR UNIVERSAL (CTRL+K) ====================
    const UNIVERSAL_SECTIONS = [
      { label: 'Resumen de Cartera', sub: 'KPIs, Asesor Automático y Balance', action: () => { setAppMode('app'); setView('resumen'); } },
      { label: 'Inversión y Órdenes', sub: 'Añadir/Vender, Importar Excel, Precio de Salida, Dividendos', action: () => { setAppMode('app'); setView('inversion'); } },
      { label: 'Mercado Vivo y Cierre', sub: 'Cierre BVC, Mapa de Calor y Resumen por Título', action: () => { setAppMode('app'); setView('cierre'); } },
      { label: 'Análisis de Acción (PRO)', sub: 'Resumen y Rango, Indicadores RSI/MACD y Libro de Órdenes', action: () => { setAppMode('app'); setView('ficha'); } },
      { label: 'Duelos VS (FREE / Multi-VS PRO)', sub: 'Duelo #1, Duelo #2 y Batalla Multi-Acción diaria', action: () => { setAppMode('app'); setView('duelos'); } },
      { label: 'Simulación (Monte Carlo, Mercado, Meta, Backtesting)', sub: '500 simulaciones, escenarios y prueba histórica', action: () => { setAppMode('app'); setView('montecarlo'); } },
      { label: 'Calculadoras y BCV (FREE)', sub: 'Compra en Bs., Inflación, Interés Compuesto y Tasa BCV', action: () => { setAppMode('app'); setView('calculadoras'); } },
      { label: 'Ceiba IA (Globo Flotante)', sub: 'Chat BVC, Costos promedio, Órdenes y Calendario', action: () => { setAppMode('app'); toggleCeibaGlobe(true); } },
      { label: 'Manual Oficial con Fotos (PDF)', sub: 'Guía paso a paso en español', action: () => { openManualPreviewModal(); } }
    ];

    function openUniversalSearch() {
      const m = document.getElementById('universal-search-modal');
      if (!m) return;
      m.classList.remove('hidden');
      const inp = document.getElementById('universal-search-input');
      if (inp) { inp.value = ''; setTimeout(() => inp.focus(), 30); }
      renderUniversalSearchResults();
      if (window.lucide) lucide.createIcons();
    }

    function closeUniversalSearch() {
      document.getElementById('universal-search-modal')?.classList.add('hidden');
    }

    function renderUniversalSearchResults() {
      const box = document.getElementById('universal-search-results');
      if (!box) return;
      const q = (document.getElementById('universal-search-input')?.value || '').trim().toLowerCase();
      const stockHits = BVC_MARKET_FULL.filter(s => !q || s.tk.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)).slice(0, 5);
      const secHits = UNIVERSAL_SECTIONS.filter(x => !q || x.label.toLowerCase().includes(q) || x.sub.toLowerCase().includes(q)).slice(0, 5);
      let out = '';
      if (stockHits.length) {
        out += '<div class="px-2 pt-1 text-[9.5px] font-extrabold uppercase muted">Emisoras BVC</div>';
        out += stockHits.map(s => `<button onclick="closeUniversalSearch(); setAppMode('app'); openStockAnalysis('${s.tk}')" class="w-full card-2 rounded-xl px-3 py-2 flex items-center justify-between hover:border-sky-400 text-left">
          <div><strong class="text-sky-400">${s.tk}</strong> <span class="muted">· ${s.name}</span></div>
          <div class="text-right font-bold">Bs. ${s.px.toLocaleString('es-VE',{minimumFractionDigits:2})} <span class="${s.chg>=0?'text-emerald-400':'text-rose-400'}">${s.chg>0?'+':''}${s.chg.toFixed(2)}%</span></div>
        </button>`).join('');
      }
      if (secHits.length) {
        out += '<div class="px-2 pt-2 text-[9.5px] font-extrabold uppercase muted">Apartados y Herramientas</div>';
        out += secHits.map((x, idx) => `<button onclick="closeUniversalSearch(); UNIVERSAL_SECTIONS[${UNIVERSAL_SECTIONS.indexOf(x)}].action()" class="w-full card-2 rounded-xl px-3 py-2 text-left hover:border-amber-400">
          <div class="font-extrabold">${x.label}</div>
          <div class="text-[10.5px] muted">${x.sub}</div>
        </button>`).join('');
      }
      box.innerHTML = out || '<div class="p-4 text-center muted">Sin resultados para esa búsqueda.</div>';
    }

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openUniversalSearch();
      } else if (e.key === 'Escape') {
        closeUniversalSearch();
      }
    });

  
    // === TRANSICIÓN SUAVE AL CAMBIAR DE OPCIÓN (Único efecto visual activo) ===
    function triggerSmoothFade(el) {
      if (!el) return;
      el.classList.remove('pbvc-fade-in');
      void el.offsetWidth;
      el.classList.add('pbvc-fade-in');
    }
    window.triggerSmoothFade = triggerSmoothFade;

    const _origSetViewSmooth = typeof setView === 'function' ? setView : null;
    if (_origSetViewSmooth) {
      window.setView = function (view, btn) {
        _origSetViewSmooth(view, btn);
        triggerSmoothFade(document.getElementById('pane-' + view));
      };
    }
    const _origInvTabSmooth = typeof switchInvTab === 'function' ? switchInvTab : null;
    if (_origInvTabSmooth) {
      window.switchInvTab = function (tab) {
        _origInvTabSmooth(tab);
        triggerSmoothFade(document.getElementById('inv-pane-' + tab));
      };
    }
    const _origSimTabSmooth = typeof switchSimTab === 'function' ? switchSimTab : null;
    if (_origSimTabSmooth) {
      window.switchSimTab = function (tab) {
        _origSimTabSmooth(tab);
        triggerSmoothFade(document.getElementById('sim-pane-' + tab));
      };
    }
    const _origFichaTabSmooth = typeof switchFichaTab === 'function' ? switchFichaTab : null;
    if (_origFichaTabSmooth) {
      window.switchFichaTab = function (tab) {
        _origFichaTabSmooth(tab);
        triggerSmoothFade(document.getElementById('ficha-pane-' + tab));
      };
    }

    function sharedOpenStock(tk) {
      if (typeof openStockAnalysis === 'function') openStockAnalysis(tk);
      triggerSmoothFade(document.getElementById('pane-ficha'));
    }
    window.sharedOpenStock = sharedOpenStock;

    // === MODAL SOPORTE / SUGERENCIAS → TELEGRAM (Supabase Edge Function /functions/v1/telegram) ===
    window.openSupportModal = function openSupportModal() {
      var modal = document.getElementById('pbvc-support-modal');
      if (!modal) {
        if (typeof showToast === 'function') showToast('Soporte no disponible en esta vista');
        return;
      }
      var stEl = document.getElementById('pbvc-sup-status');
      if (stEl) { stEl.textContent = ''; stEl.className = 'text-[11px] font-bold min-h-[16px]'; }
      modal.classList.remove('hidden');
      if (window.lucide && typeof window.lucide.createIcons === 'function') { try { window.lucide.createIcons(); } catch (_) {} }
      setTimeout(function () {
        var ta = document.getElementById('pbvc-sup-msg');
        if (ta) ta.focus();
      }, 60);
    };

    window.closeSupportModal = function closeSupportModal() {
      var modal = document.getElementById('pbvc-support-modal');
      if (modal) modal.classList.add('hidden');
    };

    window.pbvcSendSupportTicket = async function pbvcSendSupportTicket() {
      var cat = String(document.getElementById('pbvc-sup-cat')?.value || 'Soporte').trim();
      var contact = String(document.getElementById('pbvc-sup-contact')?.value || '').trim();
      var msgEl = document.getElementById('pbvc-sup-msg');
      var message = String(msgEl?.value || '').trim();
      var stEl = document.getElementById('pbvc-sup-status');
      var btn = document.getElementById('pbvc-sup-send-btn');

      if (message.length < 5) {
        if (stEl) { stEl.textContent = 'Escribe al menos unas palabras describiendo tu reporte o sugerencia.'; stEl.className = 'text-[11px] font-bold text-amber-400 min-h-[16px]'; }
        return;
      }

      var sbUrl = window.DEFAULT_SUPABASE_URL || 'https://cnhpnpbzfnjrhetbjrxr.supabase.co';
      var sbKey = window.DEFAULT_SUPABASE_ANON_KEY || 'sb_publishable_V9l6kdvxy1OmJEHkxIWZCQ_-krvuR0t';
      var userEmail = 'Invitado';
      var authToken = sbKey;
      try {
        var rawSess = localStorage.getItem('corpinv_bvc_sb_session');
        if (rawSess) {
          var s = JSON.parse(rawSess);
          if (s && s.user && s.user.email) userEmail = s.user.email;
          if (s && s.access_token) authToken = s.access_token;
        }
      } catch (_) {}

      try {
        if (btn) { btn.disabled = true; btn.textContent = 'Enviando...'; }
        if (stEl) { stEl.textContent = 'Enviando ticket a soporte...'; stEl.className = 'text-[11px] font-bold text-sky-400 min-h-[16px]'; }
        var res = await fetch(sbUrl + '/functions/v1/telegram', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: sbKey,
            Authorization: 'Bearer ' + authToken
          },
          body: JSON.stringify({
            type: 'support_ticket',
            category: cat,
            email: userEmail,
            contact: contact,
            version: 'v2.0',
            message: message
          })
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        if (msgEl) msgEl.value = '';
        var cEl = document.getElementById('pbvc-sup-contact');
        if (cEl) cEl.value = '';
        if (stEl) { stEl.textContent = '✅ Reporte enviado. ¡Gracias por ayudarnos a mejorar!'; stEl.className = 'text-[11px] font-bold text-emerald-400 min-h-[16px]'; }
        if (typeof showToast === 'function') showToast('Reporte enviado a soporte');
        setTimeout(function () { window.closeSupportModal(); }, 1200);
      } catch (_) {
        if (stEl) { stEl.textContent = 'No se pudo enviar en este momento. Intenta de nuevo en unos segundos.'; stEl.className = 'text-[11px] font-bold text-rose-400 min-h-[16px]'; }
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'Enviar reporte'; }
      }
    };