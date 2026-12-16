/*
 * Archivo: bvc-sim-vs.js
 * Version: 2026-12-16 (v1.4.1 - Simulador de Mercado Profesional con 3 Escenarios + VS 1, VS 2 y Multi-VS)
 * Cambio clave:
 * - Incorpora selector rapido y comparativa simultanea de 3 escenarios predefinidos
 *   (Pesimista: Mercado -15% / Paralelo +35%, Base: Mercado +20% / Paralelo +20%,
 *    Alcista: Mercado +80% / Paralelo +25%) junto al control manual completo,
 *   descuento opcional de comision de salida (5,74%) y proyeccion compuesta en USD real.
 * - Mantiene intactos los 3 modos de duelos VS (VS 1, VS 2 y Multi-VS) con persistencia de sesion.
 */

(function () {
  var vsChart1 = null;
  var vsChart2 = null;
  var vsMultiChart = null;
  var MULTI_COLORS = ['#10B981', '#38BDF8', '#F59E0B', '#A855F7', '#F43F5E', '#14B8A6', '#FB7185', '#6366F1'];

  var PRO_SCENARIOS = {
    pessimistic: { key: 'pessimistic', label: 'Pesimista', mkt: -15, fx: 35, badgeCls: 'border-rose-500/40 bg-rose-500/15 text-rose-300' },
    base:        { key: 'base',        label: 'Base',      mkt: 20,  fx: 20, badgeCls: 'border-sky-500/40 bg-sky-500/15 text-sky-300' },
    bullish:     { key: 'bullish',     label: 'Alcista',   mkt: 80,  fx: 25, badgeCls: 'border-emerald-500/40 bg-emerald-500/15 text-[#10B981]' }
  };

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

  function evalScenarioUsd(data, basePar, mktPct, fxPct, exitMult) {
    const simPar = Math.max(0.01, basePar * (1 + fxPct / 100));
    const mktFactor = 1 + mktPct / 100;
    let totalBs = 0;
    (data.rows || []).forEach((r) => {
      const simPrice = Number(r.currentPrice || 0) * mktFactor;
      totalBs += Number(r.shares || 0) * simPrice * exitMult;
    });
    const valUsd = totalBs / simPar;
    const retPct = data.totalInvestedUsd > 0 ? ((valUsd - data.totalInvestedUsd) / data.totalInvestedUsd) * 100 : 0;
    return { valUsd, totalBs, retPct, simPar };
  }

  function ensureProSimToolbar() {
    const simCard = document.getElementById('mkt-sim-slider')?.closest('.glass-card');
    if (!simCard) return;

    // 1) Inject 3-Scenario Preset Selector & Mini Matrix right above the market slider box
    const sliderBox = document.getElementById('mkt-sim-slider')?.closest('.rounded-xl');
    if (sliderBox && !document.getElementById('mkt-sim-scenarios-bar')) {
      const scBox = document.createElement('div');
      scBox.id = 'mkt-sim-scenarios-bar';
      scBox.className = 'rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-2.5';
      scBox.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">Escenarios Predefinidos</span>
          <span id="mkt-sim-active-scenario" class="text-[10px] font-bold text-slate-400">Personalizado</span>
        </div>
        <div class="grid grid-cols-3 gap-1.5">
          <button type="button" data-sim-scenario="pessimistic" class="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2 py-1.5 text-center transition hover:bg-rose-500/20">
            <div class="text-[11px] font-extrabold text-rose-300">Pesimista</div>
            <div id="sc-card-pessimistic-val" class="text-[10.5px] font-bold text-white mt-0.5">$0,00</div>
            <div id="sc-card-pessimistic-ret" class="text-[9.5px] text-rose-300">-15% BVC · +35% Par.</div>
          </button>
          <button type="button" data-sim-scenario="base" class="rounded-lg border border-sky-500/35 bg-sky-500/10 px-2 py-1.5 text-center transition hover:bg-sky-500/20">
            <div class="text-[11px] font-extrabold text-sky-300">Base</div>
            <div id="sc-card-base-val" class="text-[10.5px] font-bold text-white mt-0.5">$0,00</div>
            <div id="sc-card-base-ret" class="text-[9.5px] text-sky-300">+20% BVC · +20% Par.</div>
          </button>
          <button type="button" data-sim-scenario="bullish" class="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-1.5 text-center transition hover:bg-emerald-500/20">
            <div class="text-[11px] font-extrabold text-[#10B981]">Alcista</div>
            <div id="sc-card-bullish-val" class="text-[10.5px] font-bold text-white mt-0.5">$0,00</div>
            <div id="sc-card-bullish-ret" class="text-[9.5px] text-[#10B981]">+80% BVC · +25% Par.</div>
          </button>
        </div>
      `;
      sliderBox.parentNode.insertBefore(scBox, sliderBox);

      scBox.querySelectorAll('[data-sim-scenario]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const sc = PRO_SCENARIOS[btn.dataset.simScenario];
          if (!sc) return;
          const mSl = document.getElementById('mkt-sim-slider');
          const fSl = document.getElementById('mkt-sim-fx-slider');
          if (mSl) mSl.value = String(sc.mkt);
          if (fSl) fSl.value = String(sc.fx);
          renderProjection();
        });
      });
    }

    // 2) Inject Net Exit Commission (5.74%) & Protection vs. Parallel summary below FX slider
    const fxBox = document.getElementById('mkt-sim-fx-slider')?.closest('.rounded-xl');
    if (fxBox && !document.getElementById('mkt-sim-pro-options')) {
      const box = document.createElement('div');
      box.id = 'mkt-sim-pro-options';
      box.className = 'rounded-xl border border-slate-800 bg-slate-900/50 p-3 space-y-2 text-[11px]';
      box.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <span class="font-semibold text-slate-300">Comisión de salida BVC (5,74%)</span>
          <label class="inline-flex cursor-pointer items-center gap-1.5 font-bold text-sky-300">
            <input id="mkt-sim-net-exit" type="checkbox" class="h-3.5 w-3.5 accent-[#2563EB]" />
            <span>Calcular neto</span>
          </label>
        </div>
        <div id="mkt-sim-fx-summary" class="text-[10.5px] text-slate-400">
          Retorno vs. Paralelo: <strong class="text-slate-200">0,00%</strong>
        </div>
      `;
      fxBox.parentNode.insertBefore(box, fxBox.nextSibling);
      document.getElementById('mkt-sim-net-exit')?.addEventListener('change', renderProjection);
    }
  }

  function renderProjection() {
    ensureProSimToolbar();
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
    const deductExit = Boolean(document.getElementById('mkt-sim-net-exit')?.checked);
    const exitMult = deductExit ? (1 - 0.0574) : 1;

    const basePar = Math.max(1, Number(state.macro?.parallel || 1));
    const simPar = basePar * (1 + fxPct / 100);
    const mktFactor = 1 + mktPct / 100;

    // Highlight active preset scenario if sliders match
    const activeScLbl = document.getElementById('mkt-sim-active-scenario');
    let matchedSc = null;
    Object.values(PRO_SCENARIOS).forEach((sc) => {
      const btn = document.querySelector(`[data-sim-scenario="${sc.key}"]`);
      const isMatch = mktPct === sc.mkt && fxPct === sc.fx;
      if (isMatch) matchedSc = sc;
      if (btn) btn.classList.toggle('ring-2', isMatch);
      if (btn) btn.classList.toggle('ring-white/60', isMatch);
    });
    if (activeScLbl) {
      activeScLbl.textContent = matchedSc ? `Activo: ${matchedSc.label}` : (mktPct === 0 && fxPct === 0 ? 'Escenario Hoy' : 'Personalizado');
    }

    if (pctBadge) {
      pctBadge.textContent = mktPct === 0
        ? '0% (Hoy)'
        : `${mktPct > 0 ? '+' : ''}${fmtNum(mktPct, 0)}% · ${months}m`;
    }
    if (fxBadge) {
      fxBadge.textContent = `${fxPct > 0 ? '+' : ''}${fmtNum(fxPct, 0)}% (Bs. ${fmtNum(simPar, 2)}/$)`;
    }

    const data = computePortfolio();

    // Update the 3 predefined scenario mini-cards live
    Object.values(PRO_SCENARIOS).forEach((sc) => {
      const ev = evalScenarioUsd(data, basePar, sc.mkt, sc.fx, exitMult);
      const vEl = document.getElementById(`sc-card-${sc.key}-val`);
      const rEl = document.getElementById(`sc-card-${sc.key}-ret`);
      if (vEl) vEl.textContent = `$${fmtNum(ev.valUsd, 2)}`;
      if (rEl) rEl.textContent = `${ev.retPct >= 0 ? '+' : ''}${fmtNum(ev.retPct, 1)}% (${sc.mkt > 0 ? '+' : ''}${sc.mkt}% / +${sc.fx}%)`;
    });

    let simTotalBs = 0;
    const perRowSim = (data.rows || []).map((r) => {
      const simPrice = Number(r.currentPrice || 0) * mktFactor;
      const simValBs = Number(r.shares || 0) * simPrice * exitMult;
      simTotalBs += simValBs;
      const simValUsd = simValBs / Math.max(0.01, simPar);
      const simRet = r.invUsd > 0 ? ((simValUsd - r.invUsd) / r.invUsd) * 100 : 0;
      return { ...r, simPrice, simValBs, simValUsd, simRet };
    });

    const totalSimUsdAll = Math.max(0.01, perRowSim.reduce((a, x) => a + x.simValUsd, 0));

    if (tbody) {
      tbody.innerHTML = perRowSim.length === 0
        ? '<tr><td colspan="4" class="py-4 text-center text-slate-500">Sin acciones en cartera.</td></tr>'
        : perRowSim.map((r) => {
          const retCls = r.simRet >= 0 ? 'text-[#10B981]' : 'text-rose-400';
          const wSim = (r.simValUsd / totalSimUsdAll) * 100;
          return `<tr>
            <td class="py-1.5 font-bold text-white">${r.ticker} <span class="text-[10px] font-normal text-slate-400">(${r.shares} · ${fmtNum(wSim, 0)}%)</span></td>
            <td class="py-1.5 text-right text-slate-200">Bs. ${fmtNum(r.simPrice, 2)}</td>
            <td class="py-1.5 text-right font-semibold text-sky-300">$${fmtNum(r.simValUsd, 2)}</td>
            <td class="py-1.5 text-right font-bold ${retCls}">${r.simRet >= 0 ? '+' : ''}${fmtNum(r.simRet, 2)}%</td>
          </tr>`;
        }).join('');
    }

    const realValUsd = data.totalUsdParallel * exitMult;
    const realRetPct = data.totalInvestedUsd > 0 ? ((realValUsd - data.totalInvestedUsd) / data.totalInvestedUsd) * 100 : 0;
    const simValUsd = simTotalBs / Math.max(0.01, simPar);
    const simRetPct = data.totalInvestedUsd > 0 ? ((simValUsd - data.totalInvestedUsd) / data.totalInvestedUsd) * 100 : 0;
    const diffUsd = simValUsd - realValUsd;

    const fxSumEl = document.getElementById('mkt-sim-fx-summary');
    if (fxSumEl) {
      const vsParDiff = simRetPct - fxPct;
      const clsPar = vsParDiff >= 0 ? 'text-[#10B981]' : 'text-rose-400';
      fxSumEl.innerHTML = `Retorno vs. Paralelo (${fxPct >= 0 ? '+' : ''}${fmtNum(fxPct, 0)}%): <strong class="${clsPar}">${vsParDiff >= 0 ? '+' : ''}${fmtNum(vsParDiff, 2)}%</strong> · Modo: <strong>${deductExit ? 'Neto (-5,74%)' : 'Bruto'}</strong>`;
    }

    const elRealVal = document.getElementById('sim-kpi-real-val');
    const elRealRet = document.getElementById('sim-kpi-real-ret');
    const elSimVal = document.getElementById('sim-kpi-sim-val');
    const elSimRet = document.getElementById('sim-kpi-sim-ret');
    const elDiffVal = document.getElementById('sim-kpi-diff-val');
    const elDiffSub = document.getElementById('sim-kpi-diff-sub');

    if (elRealVal) elRealVal.textContent = `$${fmtNum(realValUsd, 2)}`;
    if (elRealRet) elRealRet.textContent = `${realRetPct >= 0 ? '+' : ''}${fmtNum(realRetPct, 2)}% (Inv: $${fmtNum(data.totalInvestedUsd, 2)})`;
    if (elSimVal) elSimVal.textContent = `$${fmtNum(simValUsd, 2)}`;
    if (elSimRet) elSimRet.textContent = `${simRetPct >= 0 ? '+' : ''}${fmtNum(simRetPct, 2)}% · Bs. ${fmtNum(simTotalBs, 0)}`;
    if (elDiffVal) elDiffVal.textContent = `${diffUsd >= 0 ? '+' : '-'}$${fmtNum(Math.abs(diffUsd), 2)}`;
    if (elDiffSub) {
      elDiffSub.textContent = mktPct === 0 && fxPct === 0
        ? 'Escenario base (hoy)'
        : `${diffUsd >= 0 ? '+' : ''}${fmtNum(realValUsd > 0 ? (diffUsd / realValUsd) * 100 : 0, 1)}% vs. hoy en ${months}m`;
    }

    // Build USD Real historical + monthly compounded trajectory
    const todayStr = getLocalTodayStr();
    const validTrades = (state.trades || []).filter((t) => t && t.date && t.date <= todayStr).sort((a, b) => a.date.localeCompare(b.date));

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

    const histLabels = [];
    const histPortUsd = [];
    const histIbcUsd = [];
    const histParPct = [];

    rawDates.forEach((d, i) => {
      histLabels.push(d);
      const prog = rawDates.length > 1 ? i / (rawDates.length - 1) : 1;
      histPortUsd.push(Number((realRetPct * prog).toFixed(2)));

      const ibcVal = ibcMap.get(d) || baseIbc;
      const pVal = (typeof getCachedParallelRateAtDate === 'function' ? getCachedParallelRateAtDate(d) : null) || basePar;
      const ibcRatioNow = ibcVal / baseIbc;
      const parRatioNow = pVal / baseParHist;
      const ibcUsdReturn = ((ibcRatioNow / Math.max(0.01, parRatioNow)) - 1) * 100;
      histIbcUsd.push(Number(ibcUsdReturn.toFixed(2)));
      histParPct.push(Number(((parRatioNow - 1) * 100).toFixed(2)));
    });

    const lastRealPortUsd = histPortUsd.length ? histPortUsd[histPortUsd.length - 1] : realRetPct;
    const lastRealIbcUsd = histIbcUsd.length ? histIbcUsd[histIbcUsd.length - 1] : 0;
    const lastRealParPct = histParPct.length ? histParPct[histParPct.length - 1] : 0;

    const targetPortUsdPct = simRetPct;
    const targetIbcUsdPct = ((1 + lastRealIbcUsd / 100) * ((1 + mktPct / 100) / Math.max(0.01, 1 + fxPct / 100)) - 1) * 100;
    const targetParPct = ((1 + lastRealParPct / 100) * (1 + fxPct / 100) - 1) * 100;

    const stepCount = Math.min(months, 24);
    const allLabels = [...histLabels];
    const realSeries = [...histPortUsd];
    const simSeries = histPortUsd.map((_, idx) => (idx === histPortUsd.length - 1 ? lastRealPortUsd : null));
    const ibcSeries = [...histIbcUsd];
    const parSeries = [...histParPct];

    for (let s = 1; s <= stepCount; s++) {
      const mIndex = Math.round((s / stepCount) * months);
      const frac = mIndex / Math.max(1, months);

      const portMultStep = Math.pow(Math.max(0.01, (1 + targetPortUsdPct / 100) / Math.max(0.01, 1 + lastRealPortUsd / 100)), frac);
      const pStep = ((1 + lastRealPortUsd / 100) * portMultStep - 1) * 100;

      const ibcMultStep = Math.pow(Math.max(0.01, (1 + targetIbcUsdPct / 100) / Math.max(0.01, 1 + lastRealIbcUsd / 100)), frac);
      const iStep = ((1 + lastRealIbcUsd / 100) * ibcMultStep - 1) * 100;

      const parMultStep = Math.pow(Math.max(0.01, (1 + targetParPct / 100) / Math.max(0.01, 1 + lastRealParPct / 100)), frac);
      const fxStep = ((1 + lastRealParPct / 100) * parMultStep - 1) * 100;

      allLabels.push(addMonthsToDateStr(todayStr, mIndex));
      realSeries.push(null);
      simSeries.push(Number(pStep.toFixed(2)));
      ibcSeries.push(Number(iStep.toFixed(2)));
      parSeries.push(Number(fxStep.toFixed(2)));
    }

    const badgesEl = document.getElementById('sim-chart-badges');
    if (badgesEl) {
      badgesEl.innerHTML = `
        <span class="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[#10B981]">Cartera USD: ${targetPortUsdPct >= 0 ? '+' : ''}${fmtNum(targetPortUsdPct, 1)}%</span>
        <span class="rounded-full bg-blue-500/15 px-2.5 py-0.5 text-sky-300">IBC USD: ${targetIbcUsdPct >= 0 ? '+' : ''}${fmtNum(targetIbcUsdPct, 1)}%</span>
        <span class="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-amber-300">Paralelo: ${targetParPct >= 0 ? '+' : ''}${fmtNum(targetParPct, 1)}%</span>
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
            label: 'Mi Cartera Real ($ USD)',
            data: realSeries,
            borderColor: '#10B981',
            backgroundColor: 'rgba(16, 185, 129, 0.12)',
            fill: true,
            tension: 0.35,
            borderWidth: 2,
            pointRadius: 2.5
          },
          {
            label: `Cartera Simulada (${months}m) ($ USD)`,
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
            label: 'IBC Ajustado a USD (%)',
            data: ibcSeries,
            borderColor: '#2563EB',
            backgroundColor: 'transparent',
            tension: 0.35,
            borderWidth: 2,
            pointRadius: 2
          },
          {
            label: 'Paralelo Acumulado (%)',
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

  function getTickerChangePct(ticker) {
    const tk = String(ticker || '').toUpperCase().trim();
    const mRow = Array.isArray(state?.marketPricesList)
      ? state.marketPricesList.find((r) => String(r?.ticker || '').toUpperCase().trim() === tk)
      : null;
    return Number(mRow?.change_pct || 0);
  }

  function getTickerPriceTimeline(ticker) {
    const tk = String(ticker || '').toUpperCase().trim();
    const todayStr = getLocalTodayStr();
    const liveP = typeof getLivePriceBs === 'function' ? Number(getLivePriceBs(tk) || 0) : 0;
    const byDate = new Map();

    const mRow = Array.isArray(state?.marketPricesList)
      ? state.marketPricesList.find((r) => String(r?.ticker || '').toUpperCase().trim() === tk)
      : null;

    if (mRow && Array.isArray(mRow.history_20) && mRow.history_20.length > 0) {
      const rawArr = mRow.history_20;
      const n = rawArr.length;
      rawArr.forEach((item, idx) => {
        if (item && typeof item === 'object') {
          const d = String(item.date || item.d || item.fecha || '').slice(0, 10);
          const p = Number(item.price || item.p || item.close || item.cierre || item.price_bs || 0);
          if (d && p > 0) byDate.set(d, p);
        } else {
          const p = Number(item || 0);
          if (p > 0) {
            const dObj = new Date(todayStr + 'T00:00:00');
            const daysBack = (n - 1) - idx;
            dObj.setDate(dObj.getDate() - daysBack);
            byDate.set(dObj.toISOString().slice(0, 10), p);
          }
        }
      });
    }

    const localArr = (state?.priceHistory && Array.isArray(state.priceHistory[tk])) ? state.priceHistory[tk] : [];
    localArr.forEach((item) => {
      if (item && item.d && Number(item.p) > 0) {
        byDate.set(String(item.d).slice(0, 10), Number(item.p));
      }
    });

    if (liveP > 0) {
      byDate.set(todayStr, liveP);
    }

    return Array.from(byDate.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([d, p]) => ({ d, p }));
  }

  function getPriceAtOrBeforeFromTimeline(timeline, dateStr, fallbackPrice) {
    if (!Array.isArray(timeline) || timeline.length === 0) return Number(fallbackPrice || 0);
    let best = null;
    for (const item of timeline) {
      if (item.d <= dateStr && item.p > 0) best = item.p;
      else if (item.d > dateStr) break;
    }
    if (best !== null) return best;
    return timeline[0].p > 0 ? timeline[0].p : Number(fallbackPrice || 0);
  }

  function enumerateDatesRange(startStr, endStr) {
    if (!startStr || !endStr || startStr > endStr) return [endStr || getLocalTodayStr()];
    const out = [];
    const cur = new Date(startStr + 'T00:00:00');
    const end = new Date(endStr + 'T00:00:00');
    let guard = 0;
    while (cur <= end && guard < 366) {
      out.push(cur.toISOString().slice(0, 10));
      cur.setDate(cur.getDate() + 1);
      guard++;
    }
    if (out.length === 0 || out[out.length - 1] !== endStr) out.push(endStr);
    return out;
  }

  function getVsSession(stateKey) {
    if (!state) return null;
    const sess = state[stateKey];
    if (!sess || typeof sess !== 'object' || sess.active !== true) return null;
    if (sess.ownerId && typeof sbUser !== 'undefined' && sbUser && sbUser.id && sess.ownerId !== sbUser.id) {
      return null;
    }
    return sess;
  }

  function hydrateInputsFromSession(prefix, sess) {
    if (!sess) return;
    const tkAEl = document.getElementById(`${prefix}-ticker-a`);
    const tkBEl = document.getElementById(`${prefix}-ticker-b`);
    const shAEl = document.getElementById(`${prefix}-shares-a`);
    const shBEl = document.getElementById(`${prefix}-shares-b`);
    const prAEl = document.getElementById(`${prefix}-price-a`);
    const prBEl = document.getElementById(`${prefix}-price-b`);

    if (tkAEl && sess.tickerA && tkAEl.value !== sess.tickerA) tkAEl.value = sess.tickerA;
    if (tkBEl && sess.tickerB && tkBEl.value !== sess.tickerB) tkBEl.value = sess.tickerB;
    if (shAEl && sess.sharesA && document.activeElement !== shAEl) shAEl.value = sess.sharesA;
    if (shBEl && sess.sharesB && document.activeElement !== shBEl) shBEl.value = sess.sharesB;
    if (prAEl && sess.priceA && document.activeElement !== prAEl) prAEl.value = sess.priceA;
    if (prBEl && sess.priceB && document.activeElement !== prBEl) prBEl.value = sess.priceB;
  }

  function buildRealVsSeries(sess, tkA, tkB, entryA, entryB, curA, curB) {
    const todayStr = getLocalTodayStr();
    const startStr = (sess && sess.startedAt) ? String(sess.startedAt).slice(0, 10) : todayStr;
    const dates = enumerateDatesRange(startStr, todayStr);

    const tlA = getTickerPriceTimeline(tkA);
    const tlB = getTickerPriceTimeline(tkB);

    const basePriceA = entryA > 0 ? entryA : (curA || 1);
    const basePriceB = entryB > 0 ? entryB : (curB || 1);

    const series = dates.map((d, idx) => {
      if (idx === 0) {
        return { date: d, retA: 0, retB: 0 };
      }
      const pA = d === todayStr ? curA : getPriceAtOrBeforeFromTimeline(tlA, d, basePriceA);
      const pB = d === todayStr ? curB : getPriceAtOrBeforeFromTimeline(tlB, d, basePriceB);
      const rA = basePriceA > 0 ? ((pA - basePriceA) / basePriceA) * 100 : 0;
      const rB = basePriceB > 0 ? ((pB - basePriceB) / basePriceB) * 100 : 0;
      return {
        date: d,
        retA: Number(rA.toFixed(2)),
        retB: Number(rB.toFixed(2))
      };
    });

    if (sess) {
      sess.history = series;
    }
    return series;
  }

  function renderSingleVs(prefix, stateKey, canvasId, existingChart) {
    const sess = getVsSession(stateKey);
    const isActive = Boolean(sess && sess.active === true);

    if (isActive) {
      hydrateInputsFromSession(prefix, sess);
    }

    const tkAEl = document.getElementById(`${prefix}-ticker-a`);
    const tkBEl = document.getElementById(`${prefix}-ticker-b`);
    const shAEl = document.getElementById(`${prefix}-shares-a`);
    const shBEl = document.getElementById(`${prefix}-shares-b`);
    const prAEl = document.getElementById(`${prefix}-price-a`);
    const prBEl = document.getElementById(`${prefix}-price-b`);

    [tkAEl, tkBEl, shAEl, shBEl, prAEl, prBEl].forEach((el) => {
      if (el) el.disabled = isActive;
    });

    const startBtn = document.getElementById(`btn-${prefix}-start`);
    const stopBtn = document.getElementById(`btn-${prefix}-stop`);
    const statusBadge = document.getElementById(`${prefix}-session-status`);
    const winBadge = document.getElementById(`${prefix}-winner-badge`);

    if (startBtn) startBtn.classList.toggle('hidden', isActive);
    if (stopBtn) stopBtn.classList.toggle('hidden', !isActive);

    const defaultA = prefix === 'vs2' ? 'RST.B' : 'BVCC';
    const defaultB = prefix === 'vs2' ? 'MVZ.B' : 'BPV';
    const tkA = (isActive ? sess.tickerA : tkAEl?.value) || defaultA;
    const tkB = (isActive ? sess.tickerB : tkBEl?.value) || defaultB;
    const shA = Math.max(0.0001, Number((isActive ? sess.sharesA : shAEl?.value) || 1));
    const shB = Math.max(0.0001, Number((isActive ? sess.sharesB : shBEl?.value) || 1));

    const liveA = typeof getLivePriceBs === 'function' ? getLivePriceBs(tkA) : 0;
    const liveB = typeof getLivePriceBs === 'function' ? getLivePriceBs(tkB) : 0;
    if (prAEl && liveA > 0) prAEl.placeholder = `Hoy: Bs. ${fmtNum(liveA, 2)}`;
    if (prBEl && liveB > 0) prBEl.placeholder = `Hoy: Bs. ${fmtNum(liveB, 2)}`;

    const rawEntryA = Number((isActive ? sess.priceA : prAEl?.value) || 0);
    const rawEntryB = Number((isActive ? sess.priceB : prBEl?.value) || 0);
    const curA = liveA > 0 ? liveA : (rawEntryA || 1);
    const curB = liveB > 0 ? liveB : (rawEntryB || 1);

    const entryA = rawEntryA > 0 ? rawEntryA : curA;
    const entryB = rawEntryB > 0 ? rawEntryB : curB;

    const varTodayA = getTickerChangePct(tkA);
    const varTodayB = getTickerChangePct(tkB);

    const retA = entryA > 0 ? ((curA - entryA) / entryA) * 100 : 0;
    const retB = entryB > 0 ? ((curB - entryB) / entryB) * 100 : 0;

    const par = Math.max(1, Number(state.macro?.parallel || 1));
    const entryPar = isActive && Number(sess.startParallel) > 0 ? Number(sess.startParallel) : par;

    const invUsdA = (shA * entryA) / entryPar;
    const curUsdA = (shA * curA) / par;
    const diffUsdA = curUsdA - invUsdA;

    const invUsdB = (shB * entryB) / entryPar;
    const curUsdB = (shB * curB) / par;
    const diffUsdB = curUsdB - invUsdB;

    let builtSeries = null;
    let dayNum = 1;
    if (isActive) {
      builtSeries = buildRealVsSeries(sess, tkA, tkB, entryA, entryB, curA, curB);
      dayNum = Math.max(1, builtSeries.length);
    }

    if (statusBadge) {
      if (isActive) {
        statusBadge.textContent = `En curso desde ${sess.startedAt || getLocalTodayStr()} (Día ${dayNum})`;
        statusBadge.className = 'rounded-full bg-emerald-500/20 px-3 py-1 text-[11px] font-bold text-[#10B981] ring-1 ring-emerald-500/40';
      } else {
        statusBadge.textContent = 'Sin iniciar';
        statusBadge.className = 'rounded-full bg-slate-800/90 px-3 py-1 text-[11px] font-semibold text-slate-300';
      }
    }

    const spreadPct = Math.abs(retA - retB);
    const leaderTk = retA >= retB ? tkA : tkB;
    const leaderRet = retA >= retB ? retA : retB;

    if (winBadge) {
      winBadge.textContent = `Ganando: ${leaderTk} (${leaderRet >= 0 ? '+' : ''}${fmtNum(spreadPct, 2)}% arriba)`;
      winBadge.className = 'rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-extrabold text-[#10B981] ring-1 ring-emerald-500/30';
    }

    const logoA = document.getElementById(`${prefix}-logo-a`);
    const logoB = document.getElementById(`${prefix}-logo-b`);
    if (logoA && typeof getCompanyLogoHtml === 'function') logoA.innerHTML = getCompanyLogoHtml(tkA, 'sm');
    if (logoB && typeof getCompanyLogoHtml === 'function') logoB.innerHTML = getCompanyLogoHtml(tkB, 'sm');

    const stA = document.getElementById(`${prefix}-stats-a`);
    const stB = document.getElementById(`${prefix}-stats-b`);
    const renderLegStats = (el, entryBs, curBs, curUsd, varToday, retPct, sharesCount) => {
      if (!el) return;
      const varCls = varToday >= 0 ? 'text-[#10B981]' : 'text-rose-400';
      const retCls = retPct >= 0 ? 'text-[#10B981]' : 'text-rose-400';
      el.innerHTML = `
        <div class="flex items-center justify-between"><span class="text-slate-400">Entrada fija:</span><strong class="text-white">Bs. ${fmtNum(entryBs, 2)}</strong></div>
        <div class="flex items-center justify-between"><span class="text-slate-400">Precio hoy:</span><strong class="text-white">Bs. ${fmtNum(curBs, 2)} ($${fmtNum(curUsd, 2)})</strong></div>
        <div class="flex items-center justify-between"><span class="text-slate-400">Var. hoy:</span><strong class="${varCls}">${varToday >= 0 ? '+' : ''}${fmtNum(varToday, 2)}%</strong></div>
        <div class="flex items-center justify-between"><span class="text-slate-400">Simulación (${sharesCount} tít.):</span><strong class="${retCls}">$${fmtNum(curUsd, 2)} (${retPct >= 0 ? '+' : ''}${fmtNum(retPct, 2)}%)</strong></div>
      `;
    };
    renderLegStats(stA, entryA, curA, curUsdA, varTodayA, retA, shA);
    renderLegStats(stB, entryB, curB, curUsdB, varTodayB, retB, shB);

    const sumBox = document.getElementById(`${prefix}-summary-box`);
    if (sumBox) {
      const titleSuffix = prefix === 'vs2' ? ' 2' : '';
      const rightNote = prefix === 'vs2' ? 'Rendimiento % independiente de la cantidad' : 'El % mide el rendimiento del precio (independiente de la cantidad)';
      const cardA = (tk, sh, invU, curU, diffU, rPct, colCls) => `
        <div class="rounded-xl border border-slate-800 bg-slate-900/80 p-3 space-y-1">
          <div class="flex items-center justify-between">
            <strong class="${colCls}">${tk} <span class="text-[11px] font-normal text-slate-400">(${sh} tít.)</span></strong>
            <span class="font-bold text-slate-200">${rPct >= 0 ? '+' : ''}${fmtNum(rPct, 2)}%</span>
          </div>
          <div class="text-[11px] text-slate-400">Invertido: $${fmtNum(invU, 2)} → Hoy: <strong class="text-white">$${fmtNum(curU, 2)}</strong></div>
          <div class="text-[11px] font-bold ${diffU >= 0 ? 'text-[#10B981]' : 'text-rose-400'}">Resultado: ${diffU >= 0 ? '+' : '-'}$${fmtNum(Math.abs(diffU), 2)} (${rPct >= 0 ? '+' : ''}${fmtNum(rPct, 2)}%)</div>
        </div>`;
      sumBox.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 pb-1">
          <span class="text-[10px] font-extrabold uppercase tracking-wider text-slate-300">RESUMEN COMPARATIVO VS${titleSuffix}</span>
          <span class="text-[10px] text-slate-400">${rightNote}</span>
        </div>
        <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          ${cardA(tkA, shA, invUsdA, curUsdA, diffUsdA, retA, 'text-[#10B981]')}
          ${cardA(tkB, shB, invUsdB, curUsdB, diffUsdB, retB, 'text-sky-400')}
        </div>
        <div class="pt-1 text-[11px] font-semibold text-amber-300">
          🏆 Va ganando ${leaderTk} con ${retA >= retB ? (retA >= 0 ? '+' : '') + fmtNum(retA, 2) : (retB >= 0 ? '+' : '') + fmtNum(retB, 2)}% (+${fmtNum(spreadPct, 2)}% por encima de ${retA >= retB ? tkB : tkA}).
        </div>`;
    }

    const ctx = document.getElementById(canvasId);
    if (!ctx || typeof Chart === 'undefined') return existingChart;
    if (existingChart) existingChart.destroy();
    const light = typeof isLightTheme === 'function' && isLightTheme();

    let labels = ['Entrada', 'Hoy (En vivo)'];
    let seriesA = [0, Number(retA.toFixed(2))];
    let seriesB = [0, Number(retB.toFixed(2))];

    if (isActive && Array.isArray(builtSeries) && builtSeries.length >= 1) {
      if (builtSeries.length === 1) {
        labels = [sess.startedAt || 'Inicio', 'Hoy (En vivo)'];
        seriesA = [0, Number(retA.toFixed(2))];
        seriesB = [0, Number(retB.toFixed(2))];
      } else {
        labels = builtSeries.map((h) => h.date);
        seriesA = builtSeries.map((h) => Number(h.retA || 0));
        seriesB = builtSeries.map((h) => Number(h.retB || 0));
      }
    }

    return new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label: `${tkA} (%)`, data: seriesA, borderColor: '#10B981', backgroundColor: 'rgba(16,185,129,0.1)', tension: 0.25, borderWidth: 2.2 },
          { label: `${tkB} (%)`, data: seriesB, borderColor: '#38BDF8', backgroundColor: 'rgba(56,189,248,0.1)', tension: 0.25, borderWidth: 2.2 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: { labels: { color: light ? '#1E293B' : '#CBD5E1', font: { size: 11 } } } },
        scales: {
          x: { ticks: { color: light ? '#475569' : '#94A3B8', font: { size: 10 } }, grid: { color: 'rgba(148,163,184,0.06)' } },
          y: { ticks: { color: light ? '#475569' : '#94A3B8', font: { size: 10 }, callback: (v) => `${Number(Number(v).toFixed(2))}%` }, grid: { color: 'rgba(148,163,184,0.06)' } }
        }
      }
    });
  }

  function startSingleVs(prefix, stateKey, renderFn) {
    const tkA = document.getElementById(`${prefix}-ticker-a`)?.value || 'BVCC';
    const tkB = document.getElementById(`${prefix}-ticker-b`)?.value || 'BPV';
    const shA = Math.max(0.0001, Number(document.getElementById(`${prefix}-shares-a`)?.value || 1));
    const shB = Math.max(0.0001, Number(document.getElementById(`${prefix}-shares-b`)?.value || 1));
    const liveA = typeof getLivePriceBs === 'function' ? getLivePriceBs(tkA) : 0;
    const liveB = typeof getLivePriceBs === 'function' ? getLivePriceBs(tkB) : 0;
    const rawPrA = Number(document.getElementById(`${prefix}-price-a`)?.value || 0);
    const rawPrB = Number(document.getElementById(`${prefix}-price-b`)?.value || 0);
    const priceA = rawPrA > 0 ? rawPrA : (liveA || 1);
    const priceB = rawPrB > 0 ? rawPrB : (liveB || 1);
    const todayStr = getLocalTodayStr();
    const par = Math.max(1, Number(state.macro?.parallel || 1));

    state[stateKey] = {
      active: true,
      ownerId: (typeof sbUser !== 'undefined' && sbUser && sbUser.id) ? sbUser.id : null,
      startedAt: todayStr,
      startParallel: par,
      tickerA: tkA,
      tickerB: tkB,
      sharesA: shA,
      sharesB: shB,
      priceA,
      priceB,
      history: [{ date: todayStr, retA: 0, retB: 0 }]
    };
    if (typeof saveState === 'function') saveState();
    renderFn();
    if (typeof showToast === 'function') showToast(`Duelo ${tkA} vs ${tkB} iniciado y guardado en tu cuenta.`);
  }

  function stopSingleVs(prefix, stateKey, renderFn) {
    state[stateKey] = null;
    if (typeof saveState === 'function') saveState();
    renderFn();
    if (typeof showToast === 'function') showToast('Duelo reiniciado.');
  }

  function renderVsStocks() {
    vsChart1 = renderSingleVs('vs', 'vsSession', 'chart-vs-stocks', vsChart1);
  }
  function renderVs2Stocks() {
    vsChart2 = renderSingleVs('vs2', 'vs2Session', 'chart-vs-stocks-2', vsChart2);
  }

  document.getElementById('btn-vs-start')?.addEventListener('click', () => startSingleVs('vs', 'vsSession', renderVsStocks));
  document.getElementById('btn-vs-stop')?.addEventListener('click', () => stopSingleVs('vs', 'vsSession', renderVsStocks));
  document.getElementById('btn-vs2-start')?.addEventListener('click', () => startSingleVs('vs2', 'vs2Session', renderVs2Stocks));
  document.getElementById('btn-vs2-stop')?.addEventListener('click', () => stopSingleVs('vs2', 'vs2Session', renderVs2Stocks));

  function getMultiSession() {
    if (!state) return { active: false, startedAt: null, items: [] };
    if (state.vsMultiSession && typeof state.vsMultiSession === 'object') {
      if (!Array.isArray(state.vsMultiSession.items)) state.vsMultiSession.items = [];
      return state.vsMultiSession;
    }
    if (Array.isArray(state.vsMultiItems) && state.vsMultiItems.length > 0) {
      state.vsMultiSession = { active: false, startedAt: null, items: state.vsMultiItems };
      return state.vsMultiSession;
    }
    state.vsMultiSession = { active: false, startedAt: null, items: [] };
    return state.vsMultiSession;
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
    const sess = getMultiSession();
    const items = sess.items;
    const isActive = Boolean(sess.active);

    const listEl = document.getElementById('vsm-items-list');
    const rankBox = document.getElementById('vsm-ranking-box');
    const winBadge = document.getElementById('vsm-winner-badge');
    const statusBadge = document.getElementById('vsm-session-status');
    const startBtn = document.getElementById('btn-vsm-start');
    const stopBtn = document.getElementById('btn-vsm-stop');
    const ctx = document.getElementById('chart-vs-multi');
    const par = Math.max(1, Number(state.macro?.parallel || 1));

    if (startBtn) startBtn.classList.toggle('hidden', isActive);
    if (stopBtn) stopBtn.classList.toggle('hidden', !isActive && items.length === 0);
    if (statusBadge) {
      if (isActive) {
        statusBadge.textContent = `En curso desde ${sess.startedAt || getLocalTodayStr()}`;
        statusBadge.className = 'rounded-full bg-emerald-500/20 px-3 py-1 text-[11px] font-bold text-[#10B981] ring-1 ring-emerald-500/40';
      } else {
        statusBadge.textContent = 'Sin iniciar';
        statusBadge.className = 'rounded-full bg-slate-800/90 px-3 py-1 text-[11px] font-semibold text-slate-300';
      }
    }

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
      if (rankBox) rankBox.innerHTML = '<div class="text-center text-slate-400">Añade 2 o más acciones para comenzar la comparativa Multi-VS.</div>';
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
              <div class="text-[10px] text-slate-400">Entrada fija: Bs. ${fmtNum(c.entryBs, 2)} · Hoy: Bs. ${fmtNum(c.liveBs, 2)}</div>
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
      const todayStr = getLocalTodayStr();
      const startStr = isActive && sess.startedAt ? String(sess.startedAt).slice(0, 10) : todayStr;
      const dates = isActive ? enumerateDatesRange(startStr, todayStr) : [];

      let labels = ['Entrada', 'Hoy (En vivo)'];
      let datasets = computed.map((c) => ({
        label: `${c.ticker} (%)`,
        data: [0, Number(c.retPct.toFixed(2))],
        borderColor: c.color,
        backgroundColor: 'transparent',
        tension: 0.25,
        borderWidth: 2.2
      }));

      if (isActive && dates.length >= 2) {
        labels = dates;
        datasets = computed.map((c) => {
          const tl = getTickerPriceTimeline(c.ticker);
          const baseP = c.entryBs;
          return {
            label: `${c.ticker} (%)`,
            data: dates.map((d, idx) => {
              if (idx === 0) return 0;
              const p = d === todayStr ? c.liveBs : getPriceAtOrBeforeFromTimeline(tl, d, baseP);
              const r = baseP > 0 ? ((p - baseP) / baseP) * 100 : 0;
              return Number(r.toFixed(2));
            }),
            borderColor: c.color,
            backgroundColor: 'transparent',
            tension: 0.25,
            borderWidth: 2.2
          };
        });
      }

      vsMultiChart = new Chart(ctx, {
        type: 'line',
        data: { labels, datasets },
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
    const sess = getMultiSession();
    if (sess.items.some((x) => x.ticker === tk)) {
      if (typeof showToast === 'function') showToast(`${tk} ya está en el duelo Multi-VS.`, 'error');
      return;
    }
    sess.items.push({ ticker: tk, shares, entryPrice });
    state.vsMultiItems = sess.items;
    if (typeof saveState === 'function') saveState();
    if (document.getElementById('vsm-add-price')) document.getElementById('vsm-add-price').value = '';
    renderVsMulti();
  });

  document.getElementById('vsm-items-list')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-vsm-del]');
    if (!btn) return;
    const idx = Number(btn.dataset.vsmDel);
    const sess = getMultiSession();
    if (idx >= 0 && idx < sess.items.length) {
      sess.items.splice(idx, 1);
      state.vsMultiItems = sess.items;
      if (typeof saveState === 'function') saveState();
      renderVsMulti();
    }
  });

  document.getElementById('btn-vsm-start')?.addEventListener('click', () => {
    const sess = getMultiSession();
    if (sess.items.length < 2) {
      if (typeof showToast === 'function') showToast('Añade al menos 2 acciones para iniciar el Multi-VS.', 'error');
      return;
    }
    sess.active = true;
    sess.startedAt = getLocalTodayStr();
    state.vsMultiSession = sess;
    if (typeof saveState === 'function') saveState();
    renderVsMulti();
    if (typeof showToast === 'function') showToast('Batalla Multi-VS iniciada y guardada.');
  });

  document.getElementById('btn-vsm-stop')?.addEventListener('click', () => {
    state.vsMultiSession = { active: false, startedAt: null, items: [] };
    state.vsMultiItems = [];
    if (typeof saveState === 'function') saveState();
    renderVsMulti();
    if (typeof showToast === 'function') showToast('Multi-VS reiniciado.');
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
