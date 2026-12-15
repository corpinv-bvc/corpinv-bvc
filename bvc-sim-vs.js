/*
 * Archivo: bvc-sim-vs.js
 * Version: 2026-12-15 (v1.1.0 - actualizacion v1.8.6)
 * Cambio clave:
 * - Proyeccion de mercado interpolada suavemente por horizonte en meses (#mkt-sim-months) para evitar saltos bruscos.
 * - Rango de variacion de mercado y dolar paralelo ampliado hasta +300%.
 * - Duelo Multi-VS inicia vacio (sin acciones predeterminadas) para elegir desde la primera accion.
 */

(function () {
  var vsChart1 = null;
  var vsChart2 = null;
  var vsMultiChart = null;
  var MULTI_COLORS = ['#10B981', '#38BDF8', '#F59E0B', '#A855F7', '#F43F5E', '#14B8A6', '#FB7185', '#6366F1'];

  function getSimMonths() {
    const inp = document.getElementById('mkt-sim-months');
    const val = Number(inp?.value || 6);
    return Math.max(1, Math.min(120, Math.round(val || 6)));
  }

  function addMonthsToDateStr(baseDateStr, addM) {
    const d = new Date(baseDateStr + 'T00:00:00');
    d.setMonth(d.getMonth() + addM);
    return d.toISOString().slice(0, 10);
  }

  function renderProjection() {
    const slider = document.getElementById('mkt-sim-slider');
    const fxSlider = document.getElementById('mkt-sim-fx-slider');
    const pctBadge = document.getElementById('mkt-sim-pct-badge');
    const fxBadge = document.getElementById('mkt-sim-fx-badge');
    const tbody = document.getElementById('mkt-sim-tbody');
    const ctx = document.getElementById('chart-projection');
    if (!slider || !ctx || typeof computePortfolio !== 'function') return;

    const mktPct = Number(slider.value || 0);
    const fxPct = Number(fxSlider?.value || 0);
    const months = getSimMonths();

    if (pctBadge) {
      pctBadge.textContent = mktPct === 0 ? '0% (Hoy)' : `${mktPct > 0 ? '+' : ''}${fmtNum(mktPct, 0)}% (${months}m)`;
    }
    if (fxBadge) {
      const basePar = Math.max(1, Number(state.macro?.parallel || 1));
      const simPar = basePar * (1 + fxPct / 100);
      fxBadge.textContent = `${fxPct > 0 ? '+' : ''}${fmtNum(fxPct, 0)}% (Bs. ${fmtNum(simPar, 2)}/$)`;
    }

    const data = computePortfolio();
    const basePar = Math.max(1, Number(state.macro?.parallel || 1));
    const simPar = basePar * (1 + fxPct / 100);
    const mktFactor = 1 + mktPct / 100;

    let simTotalBs = 0;
    const rowsHtml = (data.rows || []).map((r) => {
      const simPrice = Number(r.currentPrice || 0) * mktFactor;
      const simValBs = Number(r.shares || 0) * simPrice;
      simTotalBs += simValBs;
      const simValUsd = simValBs / simPar;
      const simRet = r.invUsd > 0 ? ((simValUsd - r.invUsd) / r.invUsd) * 100 : 0;
      const retCls = simRet >= 0 ? 'text-[#10B981]' : 'text-rose-400';
      return `<tr>
        <td class="py-1.5 font-bold text-white">${r.ticker} <span class="text-[10px] font-normal text-slate-400">(${r.shares})</span></td>
        <td class="py-1.5 text-right text-slate-200">Bs. ${fmtNum(simPrice, 2)}</td>
        <td class="py-1.5 text-right font-semibold text-sky-300">$${fmtNum(simValUsd, 2)}</td>
        <td class="py-1.5 text-right font-bold ${retCls}">${simRet >= 0 ? '+' : ''}${fmtNum(simRet, 2)}%</td>
      </tr>`;
    }).join('');

    if (tbody) {
      tbody.innerHTML = rowsHtml || '<tr><td colspan="4" class="py-4 text-center text-slate-500">Sin acciones en cartera.</td></tr>';
    }

    const realValUsd = data.totalUsdParallel;
    const realRetPct = data.gainPct;
    const simValUsd = simTotalBs / simPar;
    const simRetPct = data.totalInvestedUsd > 0 ? ((simValUsd - data.totalInvestedUsd) / data.totalInvestedUsd) * 100 : 0;
    const diffUsd = simValUsd - realValUsd;

    const elRealVal = document.getElementById('sim-kpi-real-val');
    const elRealRet = document.getElementById('sim-kpi-real-ret');
    const elSimVal = document.getElementById('sim-kpi-sim-val');
    const elSimRet = document.getElementById('sim-kpi-sim-ret');
    const elDiffVal = document.getElementById('sim-kpi-diff-val');
    const elDiffSub = document.getElementById('sim-kpi-diff-sub');

    if (elRealVal) elRealVal.textContent = `$${fmtNum(realValUsd, 2)}`;
    if (elRealRet) elRealRet.textContent = `${realRetPct >= 0 ? '+' : ''}${fmtNum(realRetPct, 2)}% (Inv: $${fmtNum(data.totalInvestedUsd, 2)})`;
    if (elSimVal) elSimVal.textContent = `$${fmtNum(simValUsd, 2)}`;
    if (elSimRet) elSimRet.textContent = `${simRetPct >= 0 ? '+' : ''}${fmtNum(simRetPct, 2)}% retorno total`;
    if (elDiffVal) elDiffVal.textContent = `${diffUsd >= 0 ? '+' : '-'}$${fmtNum(Math.abs(diffUsd), 2)}`;
    if (elDiffSub) elDiffSub.textContent = mktPct === 0 && fxPct === 0 ? 'Escenario base (hoy)' : `Proyección gradual a ${months} ${months === 1 ? 'mes' : 'meses'}`;

    // Build smooth historical + monthly projected points (no abrupt jump!)
    const todayStr = getLocalTodayStr();
    const validTrades = (state.trades || []).filter((t) => t && t.date && t.date <= todayStr).sort((a, b) => a.date.localeCompare(b.date));
    const histLabels = [];
    const histPort = [];
    const histIbc = [];
    const histPar = [];

    const IBC_SEED = {
      '2026-06-09': 5562.90, '2026-06-30': 5478.02, '2026-07-31': 5134.46,
      '2026-08-31': 5588.28, '2026-09-30': 7257.00, '2026-10-30': 8483.27,
      '2026-11-26': 9667.93
    };
    const ibcMap = new Map(Object.entries(IBC_SEED));
    (state.snapshots || []).forEach((s) => { if (s?.date && Number(s.ibc) >= 1000) ibcMap.set(s.date, Number(s.ibc)); });
    if (Number(state.macro?.ibc) >= 1000) ibcMap.set(todayStr, Number(state.macro.ibc));

    const firstDate = validTrades.length > 0 ? validTrades[0].date : todayStr;
    const rawDates = Array.from(new Set([...Array.from(ibcMap.keys()).filter((d) => d >= firstDate), todayStr])).sort();
    const baseIbc = ibcMap.get(rawDates[0]) || Number(state.macro?.ibc || 9667.93);
    const baseParHist = (typeof getCachedParallelRateAtDate === 'function' ? getCachedParallelRateAtDate(rawDates[0]) : null) || basePar;

    rawDates.forEach((d, i) => {
      histLabels.push(d);
      const prog = rawDates.length > 1 ? i / (rawDates.length - 1) : 1;
      histPort.push(Number((realRetPct * prog).toFixed(2)));
      const ibcVal = ibcMap.get(d) || baseIbc;
      histIbc.push(Number((((ibcVal - baseIbc) / baseIbc) * 100).toFixed(2)));
      const pVal = (typeof getCachedParallelRateAtDate === 'function' ? getCachedParallelRateAtDate(d) : null) || basePar;
      histPar.push(Number((((pVal - baseParHist) / baseParHist) * 100).toFixed(2)));
    });

    const lastRealPort = histPort.length ? histPort[histPort.length - 1] : realRetPct;
    const lastRealIbc = histIbc.length ? histIbc[histIbc.length - 1] : 0;
    const lastRealPar = histPar.length ? histPar[histPar.length - 1] : 0;

    // Target Bs return % vs today (combining current Bs return + market variation)
    const currentBsRet = data.totalInvestedBs > 0 ? ((data.totalCurrentBs - data.totalInvestedBs) / data.totalInvestedBs) * 100 : 0;
    const targetPortBsPct = data.totalInvestedBs > 0 ? (((simTotalBs - data.totalInvestedBs) / data.totalInvestedBs) * 100) : mktPct;
    const targetIbcPct = ((1 + lastRealIbc / 100) * (1 + mktPct / 100) - 1) * 100;
    const targetParPct = ((1 + lastRealPar / 100) * (1 + fxPct / 100) - 1) * 100;

    // Generate smooth monthly steps from 1 to `months`
    const stepCount = Math.min(months, 24);
    const allLabels = [...histLabels];
    const realSeries = [...histPort];
    const simSeries = histPort.map((_, idx) => (idx === histPort.length - 1 ? lastRealPort : null));
    const ibcSeries = [...histIbc];
    const parSeries = [...histPar];

    for (let s = 1; s <= stepCount; s++) {
      const mIndex = Math.round((s / stepCount) * months);
      const t = s / stepCount;
      // Smooth compound/linear transition over the chosen months so the curve never breaks abruptly
      const interpPort = lastRealPort + (targetPortBsPct - lastRealPort) * t;
      const interpIbc = lastRealIbc + (targetIbcPct - lastRealIbc) * t;
      const interpPar = lastRealPar + (targetParPct - lastRealPar) * t;

      allLabels.push(addMonthsToDateStr(todayStr, mIndex));
      realSeries.push(null);
      simSeries.push(Number(interpPort.toFixed(2)));
      ibcSeries.push(Number(interpIbc.toFixed(2)));
      parSeries.push(Number(interpPar.toFixed(2)));
    }

    const badgesEl = document.getElementById('sim-chart-badges');
    if (badgesEl) {
      badgesEl.innerHTML = `
        <span class="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[#10B981]">Cartera Sim: ${targetPortBsPct >= 0 ? '+' : ''}${fmtNum(targetPortBsPct, 1)}%</span>
        <span class="rounded-full bg-blue-500/15 px-2.5 py-0.5 text-sky-300">IBC Sim: ${targetIbcPct >= 0 ? '+' : ''}${fmtNum(targetIbcPct, 1)}%</span>
        <span class="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-amber-300">Paralelo Sim: ${targetParPct >= 0 ? '+' : ''}${fmtNum(targetParPct, 1)}%</span>
      `;
    }

    if (typeof Chart === 'undefined') return;
    if (charts.projection) charts.projection.destroy();
    const light = typeof isLightTheme === 'function' && isLightTheme();
    charts.projection = new Chart(ctx, {
      type: 'line',
      data: {
        labels: allLabels,
        datasets: [
          {
            label: 'Mi Cartera Real (%)',
            data: realSeries,
            borderColor: '#10B981',
            backgroundColor: 'rgba(16, 185, 129, 0.12)',
            fill: true,
            tension: 0.35,
            borderWidth: 2,
            pointRadius: 2.5
          },
          {
            label: `Mi Cartera Simulada (${months}m) (%)`,
            data: simSeries,
            borderColor: '#10B981',
            backgroundColor: 'rgba(16, 185, 129, 0.08)',
            borderDash: [6, 4],
            fill: true,
            tension: 0.35,
            borderWidth: 2.2,
            pointRadius: 3
          },
          {
            label: 'IBC Caracas + Sim. (%)',
            data: ibcSeries,
            borderColor: '#2563EB',
            backgroundColor: 'transparent',
            tension: 0.35,
            borderWidth: 2,
            pointRadius: 2
          },
          {
            label: 'Inflación / Paralelo + Sim. (%)',
            data: parSeries,
            borderColor: '#F59E0B',
            backgroundColor: 'transparent',
            borderDash: [5, 4],
            tension: 0.35,
            borderWidth: 2,
            pointRadius: 2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { labels: { color: light ? '#1E293B' : '#CBD5E1', font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: (c) => (c.parsed.y === null ? '' : `${c.dataset.label}: ${c.parsed.y >= 0 ? '+' : ''}${fmtNum(c.parsed.y, 2)}%`)
            }
          }
        },
        scales: {
          x: { ticks: { color: light ? '#475569' : '#94A3B8', font: { size: 10 }, maxTicksLimit: 10 }, grid: { color: 'rgba(148,163,184,0.06)' } },
          y: { ticks: { color: light ? '#475569' : '#94A3B8', font: { size: 10 }, callback: (v) => `${Number(Number(v).toFixed(2))}%` }, grid: { color: 'rgba(148,163,184,0.06)' } }
        }
      }
    });
  }

  // Bind Market Simulator controls
  document.getElementById('mkt-sim-slider')?.addEventListener('input', renderProjection);
  document.getElementById('mkt-sim-fx-slider')?.addEventListener('input', renderProjection);
  document.getElementById('mkt-sim-months')?.addEventListener('input', () => {
    const m = getSimMonths();
    const s = document.getElementById('mkt-sim-months-slider');
    if (s) s.value = String(Math.min(60, m));
    renderProjection();
  });
  document.getElementById('mkt-sim-months-slider')?.addEventListener('input', (e) => {
    const inp = document.getElementById('mkt-sim-months');
    if (inp) inp.value = e.target.value;
    renderProjection();
  });
  document.querySelectorAll('[data-mkt-months]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = Number(btn.dataset.mktMonths || 6);
      const inp = document.getElementById('mkt-sim-months');
      const s = document.getElementById('mkt-sim-months-slider');
      if (inp) inp.value = m;
      if (s) s.value = String(Math.min(60, m));
      renderProjection();
    });
  });
  document.querySelectorAll('[data-mkt-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = document.getElementById('mkt-sim-slider');
      if (s) s.value = btn.dataset.mktPreset;
      renderProjection();
    });
  });
  document.getElementById('btn-mkt-sim-reset')?.addEventListener('click', () => {
    const s = document.getElementById('mkt-sim-slider');
    const fx = document.getElementById('mkt-sim-fx-slider');
    const mInp = document.getElementById('mkt-sim-months');
    const mSl = document.getElementById('mkt-sim-months-slider');
    if (s) s.value = '0';
    if (fx) fx.value = '0';
    if (mInp) mInp.value = '6';
    if (mSl) mSl.value = '6';
    renderProjection();
  });

  // === VS 1 & VS 2 ===
  function renderSingleVs(prefix, canvasId, existingChart) {
    const tkA = document.getElementById(`${prefix}-ticker-a`)?.value || 'BVCC';
    const tkB = document.getElementById(`${prefix}-ticker-b`)?.value || 'BPV';
    const shA = Math.max(0, Number(document.getElementById(`${prefix}-shares-a`)?.value || 10));
    const shB = Math.max(0, Number(document.getElementById(`${prefix}-shares-b`)?.value || 10));
    const liveA = typeof getLivePriceBs === 'function' ? getLivePriceBs(tkA) : 0;
    const liveB = typeof getLivePriceBs === 'function' ? getLivePriceBs(tkB) : 0;
    const pAInp = document.getElementById(`${prefix}-price-a`);
    const pBInp = document.getElementById(`${prefix}-price-b`);
    if (pAInp && liveA > 0) pAInp.placeholder = `Hoy: Bs. ${fmtNum(liveA, 2)}`;
    if (pBInp && liveB > 0) pBInp.placeholder = `Hoy: Bs. ${fmtNum(liveB, 2)}`;
    const entryA = Number(pAInp?.value || 0) > 0 ? Number(pAInp.value) : (liveA || 1);
    const entryB = Number(pBInp?.value || 0) > 0 ? Number(pBInp.value) : (liveB || 1);

    const retA = entryA > 0 ? (((liveA || entryA) - entryA) / entryA) * 100 : 0;
    const retB = entryB > 0 ? (((liveB || entryB) - entryB) / entryB) * 100 : 0;
    const par = Math.max(1, Number(state.macro?.parallel || 1));

    const logoA = document.getElementById(`${prefix}-logo-a`);
    const logoB = document.getElementById(`${prefix}-logo-b`);
    if (logoA && typeof getCompanyLogoHtml === 'function') logoA.innerHTML = getCompanyLogoHtml(tkA, 'sm');
    if (logoB && typeof getCompanyLogoHtml === 'function') logoB.innerHTML = getCompanyLogoHtml(tkB, 'sm');

    const stA = document.getElementById(`${prefix}-stats-a`);
    const stB = document.getElementById(`${prefix}-stats-b`);
    if (stA) stA.innerHTML = `<div>Hoy: <strong>Bs. ${fmtNum(liveA || entryA, 2)}</strong> (~$${fmtNum(((liveA || entryA) * shA) / par, 2)})</div><div class="${retA >= 0 ? 'text-[#10B981]' : 'text-rose-400'} font-bold">${retA >= 0 ? '+' : ''}${fmtNum(retA, 2)}%</div>`;
    if (stB) stB.innerHTML = `<div>Hoy: <strong>Bs. ${fmtNum(liveB || entryB, 2)}</strong> (~$${fmtNum(((liveB || entryB) * shB) / par, 2)})</div><div class="${retB >= 0 ? 'text-[#10B981]' : 'text-rose-400'} font-bold">${retB >= 0 ? '+' : ''}${fmtNum(retB, 2)}%</div>`;

    const winBadge = document.getElementById(`${prefix}-winner-badge`);
    if (winBadge) {
      if (Math.abs(retA - retB) < 0.01) winBadge.textContent = `Empate (${fmtNum(retA, 2)}%)`;
      else if (retA > retB) winBadge.textContent = `Líder: ${tkA} (+${fmtNum(retA, 2)}%)`;
      else winBadge.textContent = `Líder: ${tkB} (+${fmtNum(retB, 2)}%)`;
    }

    const sumBox = document.getElementById(`${prefix}-summary-box`);
    if (sumBox) {
      sumBox.innerHTML = `<div class="flex justify-between"><span><strong>${tkA}</strong> (${shA} tít.)</span><span class="font-bold text-[#10B981]">${retA >= 0 ? '+' : ''}${fmtNum(retA, 2)}%</span></div>
      <div class="flex justify-between"><span><strong>${tkB}</strong> (${shB} tít.)</span><span class="font-bold text-sky-400">${retB >= 0 ? '+' : ''}${fmtNum(retB, 2)}%</span></div>`;
    }

    const ctx = document.getElementById(canvasId);
    if (!ctx || typeof Chart === 'undefined') return existingChart;
    if (existingChart) existingChart.destroy();
    const light = typeof isLightTheme === 'function' && isLightTheme();
    return new Chart(ctx, {
      type: 'line',
      data: {
        labels: ['Entrada', 'Hoy (En vivo)'],
        datasets: [
          { label: `${tkA} (%)`, data: [0, Number(retA.toFixed(2))], borderColor: '#10B981', backgroundColor: 'rgba(16,185,129,0.1)', tension: 0.25, borderWidth: 2.2 },
          { label: `${tkB} (%)`, data: [0, Number(retB.toFixed(2))], borderColor: '#38BDF8', backgroundColor: 'rgba(56,189,248,0.1)', tension: 0.25, borderWidth: 2.2 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: light ? '#1E293B' : '#CBD5E1', font: { size: 11 } } } },
        scales: {
          x: { ticks: { color: light ? '#475569' : '#94A3B8', font: { size: 10 } }, grid: { color: 'rgba(148,163,184,0.06)' } },
          y: { ticks: { color: light ? '#475569' : '#94A3B8', font: { size: 10 }, callback: (v) => `${Number(Number(v).toFixed(2))}%` }, grid: { color: 'rgba(148,163,184,0.06)' } }
        }
      }
    });
  }

  function renderVsStocks() {
    vsChart1 = renderSingleVs('vs', 'chart-vs-stocks', vsChart1);
  }
  function renderVs2Stocks() {
    vsChart2 = renderSingleVs('vs2', 'chart-vs-stocks-2', vsChart2);
  }

  // === VS #3: Multi-Acción (Starts completely empty — NO default stocks!) ===
  function getVsMultiItems() {
    if (!state) return [];
    if (!Array.isArray(state.vsMultiItems)) state.vsMultiItems = [];
    return state.vsMultiItems;
  }

  function ensureMultiSelectPlaceholder() {
    const sel = document.getElementById('vsm-add-ticker');
    if (!sel) return;
    if (!sel.querySelector('option[value=""]')) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '— Selecciona una acción BVC —';
      sel.insertBefore(opt, sel.firstChild);
    }
    if (!sel.dataset.userPicked) {
      sel.value = '';
    }
  }

  function renderVsMulti() {
    ensureMultiSelectPlaceholder();
    const listEl = document.getElementById('vsm-items-list');
    const rankBox = document.getElementById('vsm-ranking-box');
    const winBadge = document.getElementById('vsm-winner-badge');
    const ctx = document.getElementById('chart-vs-multi');
    const items = getVsMultiItems();
    const par = Math.max(1, Number(state.macro?.parallel || 1));

    const addSel = document.getElementById('vsm-add-ticker');
    const addPriceInp = document.getElementById('vsm-add-price');
    if (addSel && addPriceInp) {
      const tk = addSel.value;
      const lp = tk && typeof getLivePriceBs === 'function' ? getLivePriceBs(tk) : 0;
      addPriceInp.placeholder = lp > 0 ? `Hoy: Bs. ${fmtNum(lp, 2)}` : 'Precio hoy';
    }

    if (items.length === 0) {
      if (listEl) {
        listEl.innerHTML = '<div class="rounded-xl border border-dashed border-slate-700 bg-slate-900/40 p-4 text-center text-xs text-slate-400">No hay acciones en este duelo todavía.<br/>Elige tu primera empresa arriba y pulsa <strong class="text-amber-300">+ Añadir</strong>.</div>';
      }
      if (winBadge) winBadge.textContent = 'Elige tu primera acción';
      if (rankBox) rankBox.innerHTML = '<div class="text-center text-slate-400">Añade 1 o más acciones para comenzar la comparativa Multi-VS.</div>';
      if (vsMultiChart) { vsMultiChart.destroy(); vsMultiChart = null; }
      return;
    }

    const computed = items.map((it, idx) => {
      const liveBs = typeof getLivePriceBs === 'function' ? (getLivePriceBs(it.ticker) || it.entryPrice) : it.entryPrice;
      const entryBs = Number(it.entryPrice || liveBs || 1);
      const retPct = entryBs > 0 ? ((liveBs - entryBs) / entryBs) * 100 : 0;
      const startUsd = (Number(it.shares || 1) * entryBs) / par;
      const curUsd = (Number(it.shares || 1) * liveBs) / par;
      const color = MULTI_COLORS[idx % MULTI_COLORS.length];
      return { ...it, liveBs, entryBs, retPct, startUsd, curUsd, diffUsd: curUsd - startUsd, color };
    });

    if (listEl) {
      listEl.innerHTML = computed.map((c, idx) => {
        const logo = typeof getCompanyLogoHtml === 'function' ? getCompanyLogoHtml(c.ticker, 'sm') : '';
        const retCls = c.retPct >= 0 ? 'text-[#10B981]' : 'text-rose-400';
        return `<div class="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs">
          <div class="flex items-center gap-2 min-w-0">
            <span class="h-2.5 w-2.5 rounded-full shrink-0" style="background:${c.color}"></span>
            ${logo}
            <div class="min-w-0">
              <div class="font-bold text-white truncate">${c.ticker} <span class="text-[10px] font-normal text-slate-400">(${c.shares} tít.)</span></div>
              <div class="text-[10px] text-slate-400">Entrada: Bs. ${fmtNum(c.entryBs, 2)} · Hoy: Bs. ${fmtNum(c.liveBs, 2)}</div>
            </div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <div class="text-right">
              <div class="font-extrabold ${retCls}">${c.retPct >= 0 ? '+' : ''}${fmtNum(c.retPct, 2)}%</div>
              <div class="text-[10px] text-slate-300">$${fmtNum(c.startUsd, 2)} → <strong>$${fmtNum(c.curUsd, 2)}</strong></div>
            </div>
            <button type="button" data-vsm-del="${idx}" class="rounded bg-rose-500/20 px-1.5 py-0.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/30">×</button>
          </div>
        </div>`;
      }).join('');
    }

    const ranked = [...computed].sort((a, b) => b.retPct - a.retPct);
    if (winBadge && ranked[0]) {
      winBadge.textContent = `Líder: ${ranked[0].ticker} (${ranked[0].retPct >= 0 ? '+' : ''}${fmtNum(ranked[0].retPct, 2)}%)`;
    }

    if (rankBox) {
      rankBox.innerHTML = `<div class="flex items-center justify-between text-[11px] font-extrabold text-amber-300 mb-1.5"><span>RANKING MULTI-VS (${computed.length} ${computed.length === 1 ? 'ACCIÓN' : 'ACCIONES'})</span><span class="text-slate-400 font-normal">Ordenado por rendimiento %</span></div>` +
        ranked.map((r, i) => {
          const fullName = (typeof KNOWN_NAMES !== 'undefined' && KNOWN_NAMES[r.ticker]) || r.ticker;
          const retCls = r.retPct >= 0 ? 'text-[#10B981]' : 'text-rose-400';
          return `<div class="flex items-center justify-between rounded-lg bg-slate-900/70 px-2.5 py-1.5">
            <div class="flex items-center gap-2 min-w-0">
              <span class="font-extrabold text-slate-400">#${i + 1}</span>
              <span class="h-2 w-2 rounded-full shrink-0" style="background:${r.color}"></span>
              <strong class="text-white">${r.ticker}</strong>
              <span class="truncate text-[11px] text-slate-400">${fullName}</span>
            </div>
            <div class="flex items-center gap-3 shrink-0">
              <span class="text-slate-300">$${fmtNum(r.curUsd, 2)} (${r.diffUsd >= 0 ? '+' : '-'}$${fmtNum(Math.abs(r.diffUsd), 2)})</span>
              <span class="font-extrabold ${retCls}">${r.retPct >= 0 ? '+' : ''}${fmtNum(r.retPct, 2)}%</span>
            </div>
          </div>`;
        }).join('');
    }

    if (ctx && typeof Chart !== 'undefined') {
      if (vsMultiChart) vsMultiChart.destroy();
      const light = typeof isLightTheme === 'function' && isLightTheme();
      vsMultiChart = new Chart(ctx, {
        type: 'line',
        data: {
          labels: ['Entrada', 'Hoy (En vivo)'],
          datasets: computed.map((c) => ({
            label: `${c.ticker} (%)`,
            data: [0, Number(c.retPct.toFixed(2))],
            borderColor: c.color,
            backgroundColor: 'transparent',
            tension: 0.25,
            borderWidth: 2.2
          }))
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { labels: { color: light ? '#1E293B' : '#CBD5E1', font: { size: 11 } } } },
          scales: {
            x: { ticks: { color: light ? '#475569' : '#94A3B8', font: { size: 10 } }, grid: { color: 'rgba(148,163,184,0.06)' } },
            y: { ticks: { color: light ? '#475569' : '#94A3B8', font: { size: 10 }, callback: (v) => `${Number(Number(v).toFixed(2))}%` }, grid: { color: 'rgba(148,163,184,0.06)' } }
          }
        }
      });
    }
  }

  document.getElementById('vsm-add-ticker')?.addEventListener('change', (e) => {
    e.target.dataset.userPicked = '1';
    renderVsMulti();
  });

  document.getElementById('btn-vsm-add')?.addEventListener('click', () => {
    const sel = document.getElementById('vsm-add-ticker');
    const tk = (sel?.value || '').toUpperCase().trim();
    if (!tk) {
      if (typeof showToast === 'function') showToast('Selecciona primero una acción BVC.', 'error');
      return;
    }
    const shares = Math.max(0.0001, Number(document.getElementById('vsm-add-shares')?.value || 1));
    const rawPrice = Number(document.getElementById('vsm-add-price')?.value || 0);
    const liveBs = typeof getLivePriceBs === 'function' ? getLivePriceBs(tk) : 0;
    const entryPrice = rawPrice > 0 ? rawPrice : (liveBs || 1);
    const items = getVsMultiItems();
    if (items.some((x) => x.ticker === tk)) {
      if (typeof showToast === 'function') showToast(`${tk} ya está en el duelo Multi-VS.`, 'error');
      return;
    }
    items.push({ ticker: tk, shares, entryPrice });
    if (typeof saveState === 'function') saveState();
    if (document.getElementById('vsm-add-price')) document.getElementById('vsm-add-price').value = '';
    renderVsMulti();
  });

  document.getElementById('vsm-items-list')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-vsm-del]');
    if (!btn) return;
    const idx = Number(btn.dataset.vsmDel);
    const items = getVsMultiItems();
    if (idx >= 0 && idx < items.length) {
      items.splice(idx, 1);
      if (typeof saveState === 'function') saveState();
      renderVsMulti();
    }
  });

  document.getElementById('btn-vsm-stop')?.addEventListener('click', () => {
    state.vsMultiItems = [];
    if (typeof saveState === 'function') saveState();
    renderVsMulti();
  });

  ['vs-ticker-a', 'vs-ticker-b', 'vs-shares-a', 'vs-shares-b', 'vs-price-a', 'vs-price-b'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', renderVsStocks);
    document.getElementById(id)?.addEventListener('change', renderVsStocks);
  });
  ['vs2-ticker-a', 'vs2-ticker-b', 'vs2-shares-a', 'vs2-shares-b', 'vs2-price-a', 'vs2-price-b'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', renderVs2Stocks);
    document.getElementById(id)?.addEventListener('change', renderVs2Stocks);
  });

  window.renderProjection = renderProjection;
  window.renderVsStocks = renderVsStocks;
  window.renderVs2Stocks = renderVs2Stocks;
  window.renderVsMulti = renderVsMulti;
})();
