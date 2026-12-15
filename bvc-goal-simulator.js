// bvc-goal-simulator.js
// Modulo externo: Simulador de Meta de Cartera ($ o Bs.) por Horizonte y Escenario (Alcista, Moderado, Bajista).
// Lee en vivo tus acciones actuales (state.holdings), tasas BCV/Paralelo (state.macro) y comision de salida (5,74%).
// Adaptado a Modo Claro (theme-light) y Modo Oscuro.

(function () {
  function num(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : (fallback || 0);
  }

  function isLight() {
    if (typeof isLightTheme === 'function') return Boolean(isLightTheme());
    return Boolean(document.body && document.body.classList && document.body.classList.contains('theme-light'));
  }

  function fNum(n, dec) {
    if (typeof fmtNum === 'function') return fmtNum(n, dec === undefined ? 2 : dec);
    return num(n, 0).toLocaleString('es-VE', {
      minimumFractionDigits: dec === undefined ? 2 : dec,
      maximumFractionDigits: dec === undefined ? 2 : dec
    });
  }

  function getRates() {
    const macro = (typeof state !== 'undefined' && state && state.macro) ? state.macro : {};
    const par = Math.max(0.01, num(macro.parallel, num(macro.bcv, 1)));
    const bcv = Math.max(0.01, num(macro.bcv, par));
    return { par, bcv };
  }

  function getExitFeeRate() {
    return (typeof MERCOSUR_EXIT_FEE !== 'undefined') ? num(MERCOSUR_EXIT_FEE, 0.0574) : 0.0574;
  }

  function getPortfolioTotals() {
    const holdings = (typeof state !== 'undefined' && Array.isArray(state.holdings)) ? state.holdings : [];
    const { par, bcv } = getRates();
    const exitFee = getExitFeeRate();
    let grossBs = 0;
    holdings.forEach((h) => {
      if (!h) return;
      grossBs += num(h.shares, 0) * num(h.currentPrice, 0);
    });
    const netBs = grossBs * (1 - exitFee);
    return {
      grossBs,
      grossUsdPar: grossBs / par,
      grossUsdBcv: grossBs / bcv,
      netBs,
      netUsdPar: netBs / par,
      netUsdBcv: netBs / bcv,
      par,
      bcv,
      exitFee
    };
  }

  // Escenarios anuales realistas para renta variable venezolana (BVC) y deslizamiento cambiario
  const SCENARIOS = {
    bajista: {
      key: 'bajista',
      label: 'Bajista',
      emoji: '📉',
      desc: 'Mercado flojo y presión cambiaria fuerte',
      bvcAnnualPct: 18,    // +18% anual nominal en Bs.
      fxAnnualPct: 55      // +55% anual devaluación Paralelo
    },
    moderado: {
      key: 'moderado',
      label: 'Moderado',
      emoji: '⚖️',
      desc: 'Crecimiento gradual acompañando inflación/dólar',
      bvcAnnualPct: 65,    // +65% anual nominal en Bs.
      fxAnnualPct: 45      // +45% anual devaluación Paralelo
    },
    alcista: {
      key: 'alcista',
      label: 'Alcista',
      emoji: '🚀',
      desc: 'Expansión bursátil BVC por encima del tipo de cambio',
      bvcAnnualPct: 125,   // +125% anual nominal en Bs.
      fxAnnualPct: 40      // +40% anual devaluación Paralelo
    }
  };

  function getGoalPrefs() {
    if (typeof state === 'undefined' || !state) {
      return { currency: 'USD', targetAmount: 1000, months: 12, scenario: 'moderado', deductExitFee: true };
    }
    if (!state.goalSimPrefs || typeof state.goalSimPrefs !== 'object') {
      const totals = getPortfolioTotals();
      const suggestedUsd = Math.max(500, Math.ceil((totals.grossUsdPar * 1.35) / 50) * 50);
      state.goalSimPrefs = {
        currency: 'USD',
        targetAmount: suggestedUsd,
        months: 12,
        scenario: 'moderado',
        deductExitFee: true
      };
    }
    return state.goalSimPrefs;
  }

  function saveGoalPrefs() {
    if (typeof saveState === 'function') {
      try { saveState(); } catch (e) {}
    }
  }

  function ensureGoalSimulatorCard() {
    let card = document.getElementById('bvc-goal-simulator-card');
    if (card) return card;

    const projTab = document.getElementById('tab-proyeccion');
    if (!projTab) return null;

    card = document.createElement('div');
    card.id = 'bvc-goal-simulator-card';
    card.className = 'glass-card rounded-2xl border-indigo-500/35 p-4 sm:p-5 space-y-4';
    card.innerHTML = `
      <div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between border-b border-slate-200/80 dark:border-slate-800/80 pb-3">
        <div class="space-y-0.5">
          <div class="flex flex-wrap items-center gap-2">
            <span class="rounded-lg bg-indigo-600 px-2 py-0.5 text-[10.5px] font-black uppercase tracking-wider text-white">Meta</span>
            <h2 id="gs-title" class="text-sm sm:text-base font-extrabold text-white">Simulador de Meta de Cartera ($ o Bs.)</h2>
          </div>
          <p id="gs-subtitle" class="text-[11.5px] leading-snug text-slate-400">Define cuánto quieres alcanzar, el tiempo que mantendrás tus acciones y el escenario de mercado para saber si logras tu objetivo.</p>
        </div>
        <span id="gs-current-pill" class="self-start sm:self-auto shrink-0 rounded-full bg-indigo-500/15 px-2.5 py-1 text-[10.5px] font-bold text-indigo-300 ring-1 ring-indigo-500/30">Hoy: $0,00</span>
      </div>

      <!-- Controles: Moneda, Monto Meta, Tiempo y Escenario -->
      <div class="grid grid-cols-1 gap-3 md:grid-cols-12">
        <!-- Meta + Moneda -->
        <div id="gs-box-target" class="rounded-xl border border-slate-800 bg-slate-900/65 p-3.5 space-y-2 md:col-span-5">
          <div class="flex items-center justify-between gap-2">
            <label for="gs-target-input" id="gs-lbl-target" class="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">1. Tu Meta Financiera</label>
            <div class="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5" role="group" aria-label="Moneda de la meta">
              <button type="button" id="gs-curr-usd" data-gs-curr="USD" class="rounded-md px-2.5 py-0.5 text-[11px] font-extrabold transition">USD ($)</button>
              <button type="button" id="gs-curr-bs" data-gs-curr="BS" class="rounded-md px-2.5 py-0.5 text-[11px] font-extrabold transition">Bolívares (Bs.)</button>
            </div>
          </div>
          <div class="relative">
            <span id="gs-prefix" class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs font-extrabold text-slate-400">$</span>
            <input id="gs-target-input" type="number" step="any" min="1" placeholder="Ej: 1500" class="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm font-extrabold text-white focus:border-indigo-500 focus:outline-none" />
          </div>
          <div id="gs-target-equiv" class="text-[10.5px] text-slate-400">Equivale hoy a Bs. 0,00</div>
        </div>

        <!-- Horizonte de tiempo -->
        <div id="gs-box-time" class="rounded-xl border border-slate-800 bg-slate-900/65 p-3.5 space-y-2 md:col-span-7">
          <div class="flex items-center justify-between gap-2">
            <label for="gs-months-slider" id="gs-lbl-time" class="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">2. Tiempo a Mantener la Cartera</label>
            <span id="gs-months-badge" class="rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-xs font-extrabold text-indigo-300">12 meses (1 año)</span>
          </div>
          <input id="gs-months-slider" type="range" min="1" max="60" step="1" value="12" class="w-full accent-indigo-500 cursor-pointer" />
          <div class="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
            <div class="flex flex-wrap gap-1.5">
              <button type="button" data-gs-months="3" class="gs-m-btn rounded-md border px-2 py-0.5 text-[10.5px] font-bold">3 meses</button>
              <button type="button" data-gs-months="6" class="gs-m-btn rounded-md border px-2 py-0.5 text-[10.5px] font-bold">6 meses</button>
              <button type="button" data-gs-months="12" class="gs-m-btn rounded-md border px-2 py-0.5 text-[10.5px] font-bold">1 año</button>
              <button type="button" data-gs-months="24" class="gs-m-btn rounded-md border px-2 py-0.5 text-[10.5px] font-bold">2 años</button>
              <button type="button" data-gs-months="36" class="gs-m-btn rounded-md border px-2 py-0.5 text-[10.5px] font-bold">3 años</button>
              <button type="button" data-gs-months="60" class="gs-m-btn rounded-md border px-2 py-0.5 text-[10.5px] font-bold">5 años</button>
            </div>
            <label class="inline-flex items-center gap-1.5 text-[10.5px] font-semibold cursor-pointer select-none">
              <input id="gs-net-fee-chk" type="checkbox" checked class="rounded accent-indigo-500" />
              <span id="gs-net-fee-lbl">Descontar 5,74% al vender</span>
            </label>
          </div>
        </div>
      </div>

      <!-- Selector de Escenario -->
      <div class="space-y-1.5">
        <div id="gs-lbl-scen" class="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">3. Elige el Escenario de Mercado</div>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button type="button" data-gs-scen="bajista" id="gs-scen-bajista" class="rounded-xl border p-3 text-left transition space-y-1">
            <div class="flex items-center justify-between">
              <span class="text-xs font-extrabold">📉 Bajista</span>
              <span class="text-[10px] font-bold opacity-80">BVC +18%/año · FX +55%</span>
            </div>
            <p class="text-[10.5px] opacity-80 leading-snug">Bolsa lenta y dólar subiendo más rápido que las acciones.</p>
          </button>

          <button type="button" data-gs-scen="moderado" id="gs-scen-moderado" class="rounded-xl border p-3 text-left transition space-y-1">
            <div class="flex items-center justify-between">
              <span class="text-xs font-extrabold">⚖️ Moderado</span>
              <span class="text-[10px] font-bold opacity-80">BVC +65%/año · FX +45%</span>
            </div>
            <p class="text-[10.5px] opacity-80 leading-snug">Crecimiento equilibrado superando gradualmente la devaluación.</p>
          </button>

          <button type="button" data-gs-scen="alcista" id="gs-scen-alcista" class="rounded-xl border p-3 text-left transition space-y-1">
            <div class="flex items-center justify-between">
              <span class="text-xs font-extrabold">🚀 Alcista</span>
              <span class="text-[10px] font-bold opacity-80">BVC +125%/año · FX +40%</span>
            </div>
            <p class="text-[10.5px] opacity-80 leading-snug">Fuerte expansión bursátil en BVC por encima del tipo de cambio.</p>
          </button>
        </div>
      </div>

      <!-- Veredicto y Progreso hacia la Meta -->
      <div id="gs-verdict-box" class="rounded-2xl border p-4 space-y-3"></div>
    `;

    // Insert right after the top simulator/chart grid (before the VS card)
    const firstGrid = projTab.querySelector(':scope > .grid');
    if (firstGrid) {
      firstGrid.insertAdjacentElement('afterend', card);
    } else {
      projTab.appendChild(card);
    }

    bindGoalSimulatorEvents();
    return card;
  }

  function bindGoalSimulatorEvents() {
    const usdBtn = document.getElementById('gs-curr-usd');
    const bsBtn = document.getElementById('gs-curr-bs');
    const targetInp = document.getElementById('gs-target-input');
    const monthsSlider = document.getElementById('gs-months-slider');
    const netChk = document.getElementById('gs-net-fee-chk');

    const switchCurrency = (newCurr) => {
      const prefs = getGoalPrefs();
      if (prefs.currency === newCurr) return;
      const { par } = getRates();
      const curVal = num(prefs.targetAmount, 0);
      if (newCurr === 'BS') {
        prefs.targetAmount = Math.round(curVal * par);
      } else {
        prefs.targetAmount = Number((curVal / par).toFixed(2));
      }
      prefs.currency = newCurr;
      if (targetInp) targetInp.value = prefs.targetAmount > 0 ? prefs.targetAmount : '';
      saveGoalPrefs();
      renderGoalSimulator();
    };

    if (usdBtn) usdBtn.addEventListener('click', () => switchCurrency('USD'));
    if (bsBtn) bsBtn.addEventListener('click', () => switchCurrency('BS'));

    if (targetInp) {
      targetInp.addEventListener('input', (e) => {
        const prefs = getGoalPrefs();
        prefs.targetAmount = Math.max(0, num(e.target.value, 0));
        saveGoalPrefs();
        renderGoalSimulator(true);
      });
    }

    if (monthsSlider) {
      monthsSlider.addEventListener('input', (e) => {
        const prefs = getGoalPrefs();
        prefs.months = Math.max(1, Math.min(120, Math.round(num(e.target.value, 12))));
        saveGoalPrefs();
        renderGoalSimulator();
      });
    }

    document.querySelectorAll('[data-gs-months]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prefs = getGoalPrefs();
        prefs.months = Math.max(1, Math.round(num(btn.dataset.gsMonths, 12)));
        saveGoalPrefs();
        renderGoalSimulator();
      });
    });

    ['bajista', 'moderado', 'alcista'].forEach((scKey) => {
      const btn = document.getElementById(`gs-scen-${scKey}`);
      if (btn) {
        btn.addEventListener('click', () => {
          const prefs = getGoalPrefs();
          prefs.scenario = scKey;
          saveGoalPrefs();
          renderGoalSimulator();
        });
      }
    });

    if (netChk) {
      netChk.addEventListener('change', (e) => {
        const prefs = getGoalPrefs();
        prefs.deductExitFee = Boolean(e.target.checked);
        saveGoalPrefs();
        renderGoalSimulator();
      });
    }
  }

  function formatHorizonLabel(months) {
    const m = Math.max(1, Math.round(num(months, 12)));
    if (m < 12) return `${m} ${m === 1 ? 'mes' : 'meses'}`;
    const yrs = Math.floor(m / 12);
    const rem = m % 12;
    const yrTxt = `${yrs} ${yrs === 1 ? 'año' : 'años'}`;
    if (rem === 0) return `${m} meses (${yrTxt})`;
    return `${m} meses (${yrTxt} y ${rem} m)`;
  }

  function renderGoalSimulator(skipInputSync) {
    const card = ensureGoalSimulatorCard();
    if (!card) return;

    const light = isLight();
    const prefs = getGoalPrefs();
    const totals = getPortfolioTotals();
    const scen = SCENARIOS[prefs.scenario] || SCENARIOS.moderado;
    const months = Math.max(1, Math.round(num(prefs.months, 12)));
    const years = months / 12;
    const isUsd = prefs.currency !== 'BS';

    // Styling adaptation for Light vs Dark mode
    const titleEl = document.getElementById('gs-title');
    const subEl = document.getElementById('gs-subtitle');
    const curPill = document.getElementById('gs-current-pill');
    const boxTarget = document.getElementById('gs-box-target');
    const boxTime = document.getElementById('gs-box-time');
    const lblTarget = document.getElementById('gs-lbl-target');
    const lblTime = document.getElementById('gs-lbl-time');
    const lblScen = document.getElementById('gs-lbl-scen');
    const monthsBadge = document.getElementById('gs-months-badge');
    const netFeeLbl = document.getElementById('gs-net-fee-lbl');
    const targetInp = document.getElementById('gs-target-input');
    const prefixEl = document.getElementById('gs-prefix');
    const equivEl = document.getElementById('gs-target-equiv');
    const monthsSlider = document.getElementById('gs-months-slider');
    const netChk = document.getElementById('gs-net-fee-chk');

    if (titleEl) titleEl.className = `text-sm sm:text-base font-extrabold ${light ? 'text-slate-900' : 'text-white'}`;
    if (subEl) subEl.className = `text-[11.5px] leading-snug ${light ? 'text-slate-600' : 'text-slate-400'}`;
    if (curPill) {
      curPill.className = light
        ? 'self-start sm:self-auto shrink-0 rounded-full bg-indigo-100 px-2.5 py-1 text-[10.5px] font-bold text-indigo-800 ring-1 ring-indigo-300'
        : 'self-start sm:self-auto shrink-0 rounded-full bg-indigo-500/15 px-2.5 py-1 text-[10.5px] font-bold text-indigo-300 ring-1 ring-indigo-500/30';
      const curDisp = isUsd
        ? `$${fNum(prefs.deductExitFee ? totals.netUsdPar : totals.grossUsdPar, 2)} Par.`
        : `Bs. ${fNum(prefs.deductExitFee ? totals.netBs : totals.grossBs, 2)}`;
      curPill.textContent = `Cartera hoy${prefs.deductExitFee ? ' (neta)' : ''}: ${curDisp}`;
    }

    const panelCls = light
      ? 'rounded-xl border border-slate-200 bg-slate-50/90 p-3.5 space-y-2'
      : 'rounded-xl border border-slate-800 bg-slate-900/65 p-3.5 space-y-2';
    if (boxTarget) boxTarget.className = `${panelCls} md:col-span-5`;
    if (boxTime) boxTime.className = `${panelCls} md:col-span-7`;

    const lblCls = `text-[11px] font-extrabold uppercase tracking-wider ${light ? 'text-slate-700' : 'text-slate-300'}`;
    if (lblTarget) lblTarget.className = lblCls;
    if (lblTime) lblTime.className = lblCls;
    if (lblScen) lblScen.className = lblCls;
    if (netFeeLbl) netFeeLbl.className = light ? 'text-slate-700' : 'text-slate-300';
    if (monthsBadge) {
      monthsBadge.className = light
        ? 'rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-extrabold text-indigo-800'
        : 'rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-xs font-extrabold text-indigo-300';
      monthsBadge.textContent = formatHorizonLabel(months);
    }

    // Currency buttons
    const usdBtn = document.getElementById('gs-curr-usd');
    const bsBtn = document.getElementById('gs-curr-bs');
    const toggleWrap = usdBtn ? usdBtn.parentElement : null;
    if (toggleWrap) {
      toggleWrap.className = light
        ? 'inline-flex rounded-lg border border-slate-300 bg-white p-0.5'
        : 'inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5';
    }
    const activeCurrCls = 'rounded-md bg-indigo-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-2xs';
    const inactiveCurrCls = light
      ? 'rounded-md px-2.5 py-0.5 text-[11px] font-bold text-slate-600 hover:text-slate-900'
      : 'rounded-md px-2.5 py-0.5 text-[11px] font-bold text-slate-400 hover:text-white';
    if (usdBtn) usdBtn.className = isUsd ? activeCurrCls : inactiveCurrCls;
    if (bsBtn) bsBtn.className = !isUsd ? activeCurrCls : inactiveCurrCls;

    if (prefixEl) {
      prefixEl.textContent = isUsd ? '$' : 'Bs.';
      prefixEl.className = `pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs font-extrabold ${light ? 'text-slate-500' : 'text-slate-400'}`;
    }
    if (targetInp) {
      targetInp.className = light
        ? 'w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm font-extrabold text-slate-900 focus:border-indigo-600 focus:outline-none'
        : 'w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm font-extrabold text-white focus:border-indigo-500 focus:outline-none';
      if (!skipInputSync) {
        targetInp.value = num(prefs.targetAmount, 0) > 0 ? prefs.targetAmount : '';
      }
    }

    if (monthsSlider) monthsSlider.value = String(months);
    if (netChk) netChk.checked = Boolean(prefs.deductExitFee);

    // Month preset buttons
    document.querySelectorAll('[data-gs-months]').forEach((btn) => {
      const mVal = Math.round(num(btn.dataset.gsMonths, 0));
      const isSel = mVal === months;
      if (isSel) {
        btn.className = 'gs-m-btn rounded-md border border-indigo-500 bg-indigo-600 px-2 py-0.5 text-[10.5px] font-extrabold text-white';
      } else {
        btn.className = light
          ? 'gs-m-btn rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[10.5px] font-bold text-slate-700 hover:border-indigo-400'
          : 'gs-m-btn rounded-md border border-slate-700 bg-slate-950 px-2 py-0.5 text-[10.5px] font-bold text-slate-300 hover:border-indigo-500';
      }
    });

    // Scenario buttons
    ['bajista', 'moderado', 'alcista'].forEach((scKey) => {
      const btn = document.getElementById(`gs-scen-${scKey}`);
      if (!btn) return;
      const active = prefs.scenario === scKey;
      if (active) {
        const ringMap = {
          bajista: light ? 'border-rose-500 bg-rose-50 text-rose-950 ring-1 ring-rose-400' : 'border-rose-500 bg-rose-500/15 text-white ring-1 ring-rose-500/40',
          moderado: light ? 'border-indigo-600 bg-indigo-50 text-indigo-950 ring-1 ring-indigo-400' : 'border-indigo-500 bg-indigo-500/15 text-white ring-1 ring-indigo-500/40',
          alcista: light ? 'border-emerald-600 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-400' : 'border-emerald-500 bg-emerald-500/15 text-white ring-1 ring-emerald-500/40'
        };
        btn.className = `rounded-xl border p-3 text-left transition space-y-1 ${ringMap[scKey]}`;
      } else {
        btn.className = light
          ? 'rounded-xl border border-slate-200 bg-white p-3 text-left text-slate-700 transition space-y-1 hover:border-slate-300'
          : 'rounded-xl border border-slate-800 bg-slate-900/50 p-3 text-left text-slate-300 transition space-y-1 hover:border-slate-700';
      }
    });

    // Core projection math
    const targetVal = Math.max(0, num(prefs.targetAmount, 0));
    if (equivEl) {
      equivEl.className = `text-[10.5px] ${light ? 'text-slate-600' : 'text-slate-400'}`;
      if (targetVal <= 0) {
        equivEl.textContent = 'Escribe el monto que quieres lograr.';
      } else if (isUsd) {
        equivEl.textContent = `Equivale a tasa hoy a Bs. ${fNum(targetVal * totals.par, 2)} (Par.) · $${fNum((targetVal * totals.par) / totals.bcv, 2)} BCV`;
      } else {
        equivEl.textContent = `Equivale a tasa hoy a $${fNum(targetVal / totals.par, 2)} Par. · $${fNum(targetVal / totals.bcv, 2)} BCV`;
      }
    }

    const startBs = prefs.deductExitFee ? totals.netBs : totals.grossBs;
    const bvcFactor = Math.pow(1 + (scen.bvcAnnualPct / 100), years);
    const fxFactor = Math.pow(1 + (scen.fxAnnualPct / 100), years);

    const projectedBs = startBs * bvcFactor;
    const projectedParRate = totals.par * fxFactor;
    const projectedBcvRate = totals.bcv * fxFactor;
    const projectedUsdPar = projectedBs / projectedParRate;
    const projectedUsdBcv = projectedBs / projectedBcvRate;

    const currentInChosen = isUsd
      ? (prefs.deductExitFee ? totals.netUsdPar : totals.grossUsdPar)
      : startBs;
    const projectedInChosen = isUsd ? projectedUsdPar : projectedBs;

    const verdictBox = document.getElementById('gs-verdict-box');
    if (!verdictBox) return;

    if (totals.grossBs <= 0) {
      verdictBox.className = light
        ? 'rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600'
        : 'rounded-2xl border border-slate-800 bg-slate-900/60 p-4 text-xs text-slate-400';
      verdictBox.innerHTML = 'Aún no tienes acciones registradas en tu cartera. Registra tus compras en <strong>Inversión</strong> para proyectar si alcanzas tu meta.';
      return;
    }

    if (targetVal <= 0) {
      verdictBox.className = light
        ? 'rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600'
        : 'rounded-2xl border border-slate-800 bg-slate-900/60 p-4 text-xs text-slate-400';
      verdictBox.innerHTML = 'Ingresa un monto meta arriba para calcular si la alcanzas en el plazo elegido.';
      return;
    }

    const achieved = projectedInChosen >= targetVal;
    const diff = projectedInChosen - targetVal;
    const pctCoverage = Math.min(100, Math.max(0, (projectedInChosen / targetVal) * 100));
    const rawPctOfGoal = (projectedInChosen / targetVal) * 100;

    // Estimate how many months it would take at this scenario's compound rate
    const monthlyRateChosen = isUsd
      ? (Math.pow(bvcFactor / fxFactor, 1 / months) - 1)
      : (Math.pow(bvcFactor, 1 / months) - 1);

    let timeEstimateTxt = '';
    if (currentInChosen >= targetVal) {
      timeEstimateTxt = 'Ya superas esta meta con tu cartera actual.';
    } else if (monthlyRateChosen > 0.0001) {
      const neededMonths = Math.ceil(Math.log(targetVal / Math.max(0.01, currentInChosen)) / Math.log(1 + monthlyRateChosen));
      if (Number.isFinite(neededMonths) && neededMonths > 0 && neededMonths <= 240) {
        timeEstimateTxt = `A este ritmo (${scen.label}), alcanzarías la meta en aproximadamente <strong>${formatHorizonLabel(neededMonths)}</strong>.`;
      } else {
        timeEstimateTxt = `A este ritmo (${scen.label}), tomaría más de 20 años sin aportes adicionales.`;
      }
    } else {
      timeEstimateTxt = `En el escenario <strong>${scen.label}</strong>, la devaluación supera el rendimiento en Bs., por lo que el valor en USD no crece sin aportes nuevos.`;
    }

    // Monthly extra contribution needed if short
    let shortfallHint = '';
    if (!achieved) {
      const shortfall = Math.abs(diff);
      const approxMonthlyAdd = shortfall / months;
      shortfallHint = isUsd
        ? `Te faltarían <strong>$${fNum(shortfall, 2)}</strong> (equivale a aportar aprox. <strong>$${fNum(approxMonthlyAdd, 2)}/mes</strong>).`
        : `Te faltarían <strong>Bs. ${fNum(shortfall, 2)}</strong> (equivale a aportar aprox. <strong>Bs. ${fNum(approxMonthlyAdd, 2)}/mes</strong>).`;
    } else {
      const surplus = diff;
      shortfallHint = isUsd
        ? `Superarías tu meta por <strong>+$${fNum(surplus, 2)}</strong> (${fNum(rawPctOfGoal, 0)}% de la meta).`
        : `Superarías tu meta por <strong>+Bs. ${fNum(surplus, 2)}</strong> (${fNum(rawPctOfGoal, 0)}% de la meta).`;
    }

    const fmtChosen = (v) => (isUsd ? `$${fNum(v, 2)}` : `Bs. ${fNum(v, 2)}`);

    if (achieved) {
      verdictBox.className = light
        ? 'rounded-2xl border border-emerald-300 bg-emerald-50/90 p-4 space-y-3'
        : 'rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-4 space-y-3';
    } else {
      verdictBox.className = light
        ? 'rounded-2xl border border-amber-300 bg-amber-50/90 p-4 space-y-3'
        : 'rounded-2xl border border-amber-500/40 bg-amber-950/25 p-4 space-y-3';
    }

    const badgeHtml = achieved
      ? (light
          ? '<span class="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-xs font-extrabold text-white">✅ SÍ LOGRAS LA META</span>'
          : '<span class="inline-flex items-center gap-1 rounded-full bg-[#10B981] px-3 py-1 text-xs font-extrabold text-slate-950">✅ SÍ LOGRAS LA META</span>')
      : (light
          ? '<span class="inline-flex items-center gap-1 rounded-full bg-amber-600 px-3 py-1 text-xs font-extrabold text-white">⏳ NO SE ALCANZA EN ESTE PLAZO</span>'
          : '<span class="inline-flex items-center gap-1 rounded-full bg-amber-400 px-3 py-1 text-xs font-extrabold text-slate-950">⏳ NO SE ALCANZA EN ESTE PLAZO</span>');

    const barFillCls = achieved ? 'bg-[#10B981]' : 'bg-amber-500';
    const barTrackCls = light ? 'bg-slate-200' : 'bg-slate-800';
    const vTitleCls = light ? 'text-slate-900' : 'text-white';
    const vSubCls = light ? 'text-slate-700' : 'text-slate-300';
    const statCardCls = light
      ? 'rounded-xl border border-slate-200/90 bg-white/90 p-2.5'
      : 'rounded-xl border border-slate-800 bg-slate-950/60 p-2.5';

    verdictBox.innerHTML = `
      <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          ${badgeHtml}
          <h3 class="mt-2 text-sm sm:text-base font-extrabold ${vTitleCls}">
            En ${formatHorizonLabel(months)} (${scen.emoji} Escenario ${scen.label}) tendrías ${fmtChosen(projectedInChosen)}
          </h3>
          <p class="mt-0.5 text-xs ${vSubCls}">${shortfallHint}</p>
        </div>
        <div class="text-left sm:text-right shrink-0">
          <span class="text-[10.5px] font-bold uppercase tracking-wider ${light ? 'text-slate-500' : 'text-slate-400'}">Progreso proyectado</span>
          <div class="text-xl font-black ${achieved ? (light ? 'text-emerald-700' : 'text-[#10B981]') : (light ? 'text-amber-700' : 'text-amber-300')}">${fNum(rawPctOfGoal, 1)}%</div>
        </div>
      </div>

      <!-- Barra de progreso -->
      <div class="w-full h-2.5 rounded-full overflow-hidden ${barTrackCls}">
        <div class="h-full rounded-full transition-all duration-300 ${barFillCls}" style="width: ${pctCoverage.toFixed(1)}%"></div>
      </div>

      <!-- Desglose en USD Paralelo, USD BCV y Bolívares -->
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
        <div class="${statCardCls}">
          <div class="text-[10px] font-bold uppercase ${light ? 'text-slate-500' : 'text-slate-400'}">Valor Estimado (USD Par.)</div>
          <div class="mt-0.5 text-sm font-extrabold ${vTitleCls}">$${fNum(projectedUsdPar, 2)}</div>
          <div class="text-[10px] ${light ? 'text-slate-500' : 'text-slate-400'}">Tasa est.: Bs. ${fNum(projectedParRate, 2)}/$</div>
        </div>
        <div class="${statCardCls}">
          <div class="text-[10px] font-bold uppercase ${light ? 'text-slate-500' : 'text-slate-400'}">Valor Estimado (USD BCV)</div>
          <div class="mt-0.5 text-sm font-extrabold ${vTitleCls}">$${fNum(projectedUsdBcv, 2)}</div>
          <div class="text-[10px] ${light ? 'text-slate-500' : 'text-slate-400'}">Tasa est.: Bs. ${fNum(projectedBcvRate, 2)}/$</div>
        </div>
        <div class="${statCardCls}">
          <div class="text-[10px] font-bold uppercase ${light ? 'text-slate-500' : 'text-slate-400'}">Valor Estimado (Bolívares)</div>
          <div class="mt-0.5 text-sm font-extrabold ${vTitleCls}">Bs. ${fNum(projectedBs, 2)}</div>
          <div class="text-[10px] ${light ? 'text-slate-500' : 'text-slate-400'}">${prefs.deductExitFee ? 'Ya descontado 5,74% salida' : 'Bruto sin comisión venta'}</div>
        </div>
      </div>

      <p class="text-[11px] ${vSubCls} border-t ${light ? 'border-slate-200/80' : 'border-slate-800/80'} pt-2">
        💡 ${timeEstimateTxt}
      </p>
    `;
  }

  window.renderGoalSimulator = renderGoalSimulator;

  if (typeof window.renderProjection === 'function') {
    const origRenderProjection = window.renderProjection;
    window.renderProjection = function () {
      origRenderProjection.apply(this, arguments);
      renderGoalSimulator();
    };
  }

  if (typeof window.renderAll === 'function') {
    const origRenderAll = window.renderAll;
    window.renderAll = function () {
      origRenderAll.apply(this, arguments);
      renderGoalSimulator();
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => renderGoalSimulator());
  } else {
    renderGoalSimulator();
  }
})();
