// bvc-goal-simulator.js
// Modulo externo: Simulador de Meta de Cartera ($ o Bs.) con Aportes Periodicos (Mensuales o Anuales),
// Distribucion % por Accion de tu Cartera, Horizonte y Escenario (Alcista, Moderado, Bajista).
// Lee en vivo tus acciones actuales (state.holdings), tasas BCV/Paralelo (state.macro) y comisiones.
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

  function getEntryFeeRate() {
    return (typeof MERCOSUR_ENTRY_FEE !== 'undefined') ? num(MERCOSUR_ENTRY_FEE, 0.0474) : 0.0474;
  }

  function getActiveHoldings() {
    const raw = (typeof state !== 'undefined' && Array.isArray(state.holdings)) ? state.holdings : [];
    return raw
      .filter((h) => h && h.ticker && num(h.shares, 0) > 0)
      .map((h) => {
        const tk = String(h.ticker).toUpperCase().trim();
        const sh = num(h.shares, 0);
        const pr = Math.max(0.0001, num(h.currentPrice, 0));
        return {
          ticker: tk,
          name: h.name || (typeof KNOWN_NAMES !== 'undefined' && KNOWN_NAMES[tk]) || tk,
          shares: sh,
          currentPriceBs: pr,
          valueBs: sh * pr
        };
      })
      .sort((a, b) => b.valueBs - a.valueBs);
  }

  function getPortfolioTotals() {
    const holdings = getActiveHoldings();
    const { par, bcv } = getRates();
    const exitFee = getExitFeeRate();
    const grossBs = holdings.reduce((acc, h) => acc + h.valueBs, 0);
    const netBs = grossBs * (1 - exitFee);
    return {
      holdings,
      grossBs,
      grossUsdPar: grossBs / par,
      grossUsdBcv: grossBs / bcv,
      netBs,
      netUsdPar: netBs / par,
      netUsdBcv: netBs / bcv,
      par,
      bcv,
      exitFee,
      entryFee: getEntryFeeRate()
    };
  }

  // Escenarios anuales de referencia para renta variable venezolana (BVC) y deslizamiento cambiario
  const SCENARIOS = {
    bajista: {
      key: 'bajista',
      label: 'Bajista',
      emoji: '📉',
      bvcAnnualPct: 18,
      fxAnnualPct: 55
    },
    moderado: {
      key: 'moderado',
      label: 'Moderado',
      emoji: '⚖️',
      bvcAnnualPct: 65,
      fxAnnualPct: 45
    },
    alcista: {
      key: 'alcista',
      label: 'Alcista',
      emoji: '🚀',
      bvcAnnualPct: 125,
      fxAnnualPct: 40
    }
  };

  function getGoalPrefs() {
    if (typeof state === 'undefined' || !state) {
      return {
        currency: 'USD',
        targetAmount: 1000,
        months: 12,
        scenario: 'moderado',
        deductExitFee: true,
        contribFreq: 'NONE', // 'NONE' | 'MONTHLY' | 'ANNUAL'
        contribAmount: 50,
        allocations: {}
      };
    }
    if (!state.goalSimPrefs || typeof state.goalSimPrefs !== 'object') {
      const totals = getPortfolioTotals();
      const suggestedUsd = Math.max(500, Math.ceil((totals.grossUsdPar * 1.35) / 50) * 50);
      state.goalSimPrefs = {
        currency: 'USD',
        targetAmount: suggestedUsd,
        months: 12,
        scenario: 'moderado',
        deductExitFee: true,
        contribFreq: 'MONTHLY',
        contribAmount: 50,
        allocations: {}
      };
    }
    const p = state.goalSimPrefs;
    if (!p.contribFreq) p.contribFreq = 'NONE';
    if (p.contribAmount === undefined || p.contribAmount === null) p.contribAmount = p.currency === 'BS' ? 50000 : 50;
    if (!p.allocations || typeof p.allocations !== 'object') p.allocations = {};
    return p;
  }

  function syncDefaultAllocations(prefs, holdings) {
    if (!holdings || holdings.length === 0) return;
    const totalVal = holdings.reduce((s, h) => s + h.valueBs, 0);
    const hasAnyPositive = holdings.some((h) => num(prefs.allocations[h.ticker], 0) > 0);
    if (!hasAnyPositive) {
      let running = 0;
      holdings.forEach((h, idx) => {
        if (idx === holdings.length - 1) {
          prefs.allocations[h.ticker] = Math.max(0, Number((100 - running).toFixed(1)));
        } else {
          const w = totalVal > 0 ? Number(((h.valueBs / totalVal) * 100).toFixed(1)) : Number((100 / holdings.length).toFixed(1));
          prefs.allocations[h.ticker] = w;
          running += w;
        }
      });
    } else {
      holdings.forEach((h) => {
        if (!(h.ticker in prefs.allocations)) prefs.allocations[h.ticker] = 0;
      });
    }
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
            <span class="rounded-lg bg-indigo-600 px-2 py-0.5 text-[10.5px] font-black uppercase tracking-wider text-white">Meta + Aportes</span>
            <h2 id="gs-title" class="text-sm sm:text-base font-extrabold text-white">Simulador de Meta de Cartera ($ o Bs.)</h2>
          </div>
          <p id="gs-subtitle" class="text-[11.5px] leading-snug text-slate-400">Define tu meta, el plazo, si harás aportes mensuales o anuales y qué % destinarás a cada acción para proyectar tu resultado real.</p>
        </div>
        <span id="gs-current-pill" class="self-start sm:self-auto shrink-0 rounded-full bg-indigo-500/15 px-2.5 py-1 text-[10.5px] font-bold text-indigo-300 ring-1 ring-indigo-500/30">Hoy: $0,00</span>
      </div>

      <!-- Fila 1: Meta + Horizonte -->
      <div class="grid grid-cols-1 gap-3 md:grid-cols-12">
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

      <!-- Fila 2: Aportes Periódicos + Distribución % por Acción -->
      <div id="gs-box-contrib" class="rounded-xl border border-slate-800 bg-slate-900/65 p-3.5 space-y-3">
        <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div id="gs-lbl-contrib" class="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">3. Aportes Periódicos y Distribución por Acción</div>
            <p id="gs-contrib-sub" class="text-[11px] text-slate-400">Indica si sumarás dinero nuevo cada mes o cada año y cómo repartirlo entre tus acciones (descuenta 4,74% de comisión de compra).</p>
          </div>
          <div id="gs-freq-wrap" class="inline-flex self-start sm:self-auto rounded-lg border border-slate-700 bg-slate-950 p-0.5" role="group" aria-label="Frecuencia de aportes">
            <button type="button" id="gs-freq-none" data-gs-freq="NONE" class="rounded-md px-2.5 py-1 text-[11px] font-bold transition">Sin aportes</button>
            <button type="button" id="gs-freq-monthly" data-gs-freq="MONTHLY" class="rounded-md px-2.5 py-1 text-[11px] font-bold transition">Mensual</button>
            <button type="button" id="gs-freq-annual" data-gs-freq="ANNUAL" class="rounded-md px-2.5 py-1 text-[11px] font-bold transition">Anual</button>
          </div>
        </div>

        <div id="gs-contrib-details" class="space-y-3 pt-1">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
            <div class="sm:col-span-5 space-y-1">
              <label for="gs-contrib-input" id="gs-contrib-amt-lbl" class="block text-[11px] font-bold text-slate-300">Monto del aporte mensual ($)</label>
              <div class="relative">
                <span id="gs-contrib-prefix" class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs font-extrabold text-slate-400">$</span>
                <input id="gs-contrib-input" type="number" step="any" min="0" placeholder="Ej: 50" class="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm font-extrabold text-white focus:border-indigo-500 focus:outline-none" />
              </div>
            </div>

            <div class="sm:col-span-7 flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap gap-1.5">
                <button type="button" id="gs-alloc-current" class="rounded-lg border px-2.5 py-1 text-[10.5px] font-bold transition">Según peso actual</button>
                <button type="button" id="gs-alloc-equal" class="rounded-lg border px-2.5 py-1 text-[10.5px] font-bold transition">Partes iguales</button>
                <button type="button" id="gs-alloc-normalize" class="rounded-lg border px-2.5 py-1 text-[10.5px] font-bold transition">Ajustar a 100%</button>
              </div>
              <span id="gs-alloc-sum-badge" class="rounded-full px-2.5 py-0.5 text-[11px] font-extrabold">Total: 100%</span>
            </div>
          </div>

          <div id="gs-alloc-list" class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3"></div>
        </div>
      </div>

      <!-- Fila 3: Selector de Escenario -->
      <div class="space-y-1.5">
        <div id="gs-lbl-scen" class="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">4. Elige el Escenario de Mercado</div>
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

      <!-- Veredicto y Desglose por Acción -->
      <div id="gs-verdict-box" class="rounded-2xl border p-4 space-y-3"></div>
    `;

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
    const contribInp = document.getElementById('gs-contrib-input');

    const switchCurrency = (newCurr) => {
      const prefs = getGoalPrefs();
      if (prefs.currency === newCurr) return;
      const { par } = getRates();
      const curTarget = num(prefs.targetAmount, 0);
      const curContrib = num(prefs.contribAmount, 0);
      if (newCurr === 'BS') {
        prefs.targetAmount = Math.round(curTarget * par);
        prefs.contribAmount = Math.round(curContrib * par);
      } else {
        prefs.targetAmount = Number((curTarget / par).toFixed(2));
        prefs.contribAmount = Number((curContrib / par).toFixed(2));
      }
      prefs.currency = newCurr;
      if (targetInp) targetInp.value = prefs.targetAmount > 0 ? prefs.targetAmount : '';
      if (contribInp) contribInp.value = prefs.contribAmount > 0 ? prefs.contribAmount : '';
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
        renderGoalSimulator({ skipTargetInput: true });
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

    document.querySelectorAll('[data-gs-freq]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prefs = getGoalPrefs();
        prefs.contribFreq = btn.dataset.gsFreq || 'NONE';
        if (prefs.contribFreq !== 'NONE' && num(prefs.contribAmount, 0) <= 0) {
          prefs.contribAmount = prefs.currency === 'BS' ? 50000 : 50;
        }
        saveGoalPrefs();
        renderGoalSimulator();
      });
    });

    if (contribInp) {
      contribInp.addEventListener('input', (e) => {
        const prefs = getGoalPrefs();
        prefs.contribAmount = Math.max(0, num(e.target.value, 0));
        saveGoalPrefs();
        renderGoalSimulator({ skipContribInput: true });
      });
    }

    document.getElementById('gs-alloc-current')?.addEventListener('click', () => {
      const prefs = getGoalPrefs();
      const holdings = getActiveHoldings();
      const totalVal = holdings.reduce((s, h) => s + h.valueBs, 0);
      let running = 0;
      holdings.forEach((h, idx) => {
        if (idx === holdings.length - 1) {
          prefs.allocations[h.ticker] = Math.max(0, Number((100 - running).toFixed(1)));
        } else {
          const w = totalVal > 0 ? Number(((h.valueBs / totalVal) * 100).toFixed(1)) : Number((100 / holdings.length).toFixed(1));
          prefs.allocations[h.ticker] = w;
          running += w;
        }
      });
      saveGoalPrefs();
      renderGoalSimulator();
    });

    document.getElementById('gs-alloc-equal')?.addEventListener('click', () => {
      const prefs = getGoalPrefs();
      const holdings = getActiveHoldings();
      if (!holdings.length) return;
      let running = 0;
      const each = Number((100 / holdings.length).toFixed(1));
      holdings.forEach((h, idx) => {
        if (idx === holdings.length - 1) {
          prefs.allocations[h.ticker] = Math.max(0, Number((100 - running).toFixed(1)));
        } else {
          prefs.allocations[h.ticker] = each;
          running += each;
        }
      });
      saveGoalPrefs();
      renderGoalSimulator();
    });

    document.getElementById('gs-alloc-normalize')?.addEventListener('click', () => {
      const prefs = getGoalPrefs();
      const holdings = getActiveHoldings();
      if (!holdings.length) return;
      const sum = holdings.reduce((s, h) => s + Math.max(0, num(prefs.allocations[h.ticker], 0)), 0);
      if (sum <= 0) {
        document.getElementById('gs-alloc-equal')?.click();
        return;
      }
      let running = 0;
      holdings.forEach((h, idx) => {
        if (idx === holdings.length - 1) {
          prefs.allocations[h.ticker] = Math.max(0, Number((100 - running).toFixed(1)));
        } else {
          const norm = Number(((Math.max(0, num(prefs.allocations[h.ticker], 0)) / sum) * 100).toFixed(1));
          prefs.allocations[h.ticker] = norm;
          running += norm;
        }
      });
      saveGoalPrefs();
      renderGoalSimulator();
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

  function simulatePortfolioWithContributions(opts) {
    const {
      holdings,
      par,
      bcv,
      months,
      bvcAnnualPct,
      fxAnnualPct,
      contribFreq,
      contribAmount,
      isUsd,
      allocWeights,
      entryFeeRate,
      exitFeeRate,
      deductExitFee
    } = opts;

    const monthlyBvcGrowth = Math.pow(1 + (bvcAnnualPct / 100), 1 / 12);
    const monthlyFxGrowth = Math.pow(1 + (fxAnnualPct / 100), 1 / 12);

    // Clone holdings state for month-by-month simulation
    const simItems = holdings.map((h) => ({
      ticker: h.ticker,
      name: h.name,
      shares: h.shares,
      priceBs: h.currentPriceBs,
      weight: Math.max(0, num(allocWeights[h.ticker], 0)),
      addedShares: 0,
      addedCostBs: 0
    }));

    let curPar = par;
    let curBcv = bcv;
    let totalContributedBs = 0;
    let totalContributedUsdPar = 0;
    let contribEventsCount = 0;

    for (let m = 1; m <= months; m++) {
      // Advance prices & FX for month m
      curPar = curPar * monthlyFxGrowth;
      curBcv = curBcv * monthlyFxGrowth;
      simItems.forEach((it) => {
        it.priceBs = it.priceBs * monthlyBvcGrowth;
      });

      // Check if a contribution happens in month m
      const shouldContrib =
        contribAmount > 0 &&
        ((contribFreq === 'MONTHLY') || (contribFreq === 'ANNUAL' && m % 12 === 0));

      if (shouldContrib) {
        const contribBs = isUsd ? (contribAmount * curPar) : contribAmount;
        const contribUsdPar = isUsd ? contribAmount : (contribAmount / curPar);
        totalContributedBs += contribBs;
        totalContributedUsdPar += contribUsdPar;
        contribEventsCount += 1;

        const netInvestableBs = contribBs * (1 - entryFeeRate);
        simItems.forEach((it) => {
          if (it.weight <= 0 || it.priceBs <= 0) return;
          const allocBs = netInvestableBs * it.weight;
          const boughtShares = allocBs / it.priceBs;
          it.shares += boughtShares;
          it.addedShares += boughtShares;
          it.addedCostBs += contribBs * it.weight;
        });
      }
    }

    const exitMult = deductExitFee ? (1 - exitFeeRate) : 1;
    let finalGrossBs = 0;
    const perStock = simItems.map((it) => {
      const grossBs = it.shares * it.priceBs;
      const finalBs = grossBs * exitMult;
      finalGrossBs += grossBs;
      return {
        ticker: it.ticker,
        name: it.name,
        startShares: holdings.find((x) => x.ticker === it.ticker)?.shares || 0,
        endShares: it.shares,
        addedShares: it.addedShares,
        endPriceBs: it.priceBs,
        finalBs,
        finalUsdPar: finalBs / curPar,
        finalUsdBcv: finalBs / curBcv,
        allocPct: it.weight * 100
      };
    });

    const finalBs = finalGrossBs * exitMult;
    return {
      finalBs,
      finalUsdPar: finalBs / curPar,
      finalUsdBcv: finalBs / curBcv,
      endParRate: curPar,
      endBcvRate: curBcv,
      totalContributedBs,
      totalContributedUsdPar,
      contribEventsCount,
      perStock
    };
  }

  function renderGoalSimulator(flags) {
    const opts = flags || {};
    const card = ensureGoalSimulatorCard();
    if (!card) return;

    const light = isLight();
    const prefs = getGoalPrefs();
    const totals = getPortfolioTotals();
    syncDefaultAllocations(prefs, totals.holdings);

    const scen = SCENARIOS[prefs.scenario] || SCENARIOS.moderado;
    const months = Math.max(1, Math.round(num(prefs.months, 12)));
    const isUsd = prefs.currency !== 'BS';
    const freq = prefs.contribFreq || 'NONE';

    // Theme classes
    const titleEl = document.getElementById('gs-title');
    const subEl = document.getElementById('gs-subtitle');
    const curPill = document.getElementById('gs-current-pill');
    const boxTarget = document.getElementById('gs-box-target');
    const boxTime = document.getElementById('gs-box-time');
    const boxContrib = document.getElementById('gs-box-contrib');
    const lblTarget = document.getElementById('gs-lbl-target');
    const lblTime = document.getElementById('gs-lbl-time');
    const lblContrib = document.getElementById('gs-lbl-contrib');
    const contribSub = document.getElementById('gs-contrib-sub');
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
    if (boxContrib) {
      boxContrib.className = light
        ? 'rounded-xl border border-slate-200 bg-slate-50/90 p-3.5 space-y-3'
        : 'rounded-xl border border-slate-800 bg-slate-900/65 p-3.5 space-y-3';
    }

    const lblCls = `text-[11px] font-extrabold uppercase tracking-wider ${light ? 'text-slate-700' : 'text-slate-300'}`;
    if (lblTarget) lblTarget.className = lblCls;
    if (lblTime) lblTime.className = lblCls;
    if (lblContrib) lblContrib.className = lblCls;
    if (contribSub) contribSub.className = `text-[11px] ${light ? 'text-slate-600' : 'text-slate-400'}`;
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
      if (!opts.skipTargetInput) {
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

    // Frequency selector & allocation controls
    const freqWrap = document.getElementById('gs-freq-wrap');
    if (freqWrap) {
      freqWrap.className = light
        ? 'inline-flex self-start sm:self-auto rounded-lg border border-slate-300 bg-white p-0.5'
        : 'inline-flex self-start sm:self-auto rounded-lg border border-slate-700 bg-slate-950 p-0.5';
    }
    document.querySelectorAll('[data-gs-freq]').forEach((btn) => {
      const isAct = (btn.dataset.gsFreq || 'NONE') === freq;
      btn.className = isAct ? activeCurrCls : inactiveCurrCls;
    });

    const contribDetails = document.getElementById('gs-contrib-details');
    const contribAmtLbl = document.getElementById('gs-contrib-amt-lbl');
    const contribPrefix = document.getElementById('gs-contrib-prefix');
    const contribInp = document.getElementById('gs-contrib-input');
    const allocList = document.getElementById('gs-alloc-list');
    const allocSumBadge = document.getElementById('gs-alloc-sum-badge');

    const presetBtnCls = light
      ? 'rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[10.5px] font-bold text-slate-700 hover:border-indigo-400 transition'
      : 'rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[10.5px] font-bold text-slate-300 hover:border-indigo-500 transition';
    ['gs-alloc-current', 'gs-alloc-equal', 'gs-alloc-normalize'].forEach((id) => {
      const b = document.getElementById(id);
      if (b) b.className = presetBtnCls;
    });

    let rawAllocSum = 0;
    totals.holdings.forEach((h) => {
      rawAllocSum += Math.max(0, num(prefs.allocations[h.ticker], 0));
    });

    if (contribDetails) {
      if (freq === 'NONE') {
        contribDetails.classList.add('hidden');
      } else {
        contribDetails.classList.remove('hidden');
      }
    }

    if (contribAmtLbl) {
      contribAmtLbl.className = `block text-[11px] font-bold ${light ? 'text-slate-700' : 'text-slate-300'}`;
      const periodWord = freq === 'ANNUAL' ? 'anual' : 'mensual';
      contribAmtLbl.textContent = `Monto del aporte ${periodWord} (${isUsd ? '$' : 'Bs.'})`;
    }
    if (contribPrefix) {
      contribPrefix.textContent = isUsd ? '$' : 'Bs.';
      contribPrefix.className = `pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs font-extrabold ${light ? 'text-slate-500' : 'text-slate-400'}`;
    }
    if (contribInp) {
      contribInp.className = light
        ? 'w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm font-extrabold text-slate-900 focus:border-indigo-600 focus:outline-none'
        : 'w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm font-extrabold text-white focus:border-indigo-500 focus:outline-none';
      if (!opts.skipContribInput) {
        contribInp.value = num(prefs.contribAmount, 0) > 0 ? prefs.contribAmount : '';
      }
    }

    const allocOk = Math.abs(rawAllocSum - 100) <= 0.2;
    if (allocSumBadge) {
      if (allocOk) {
        allocSumBadge.className = light
          ? 'rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800'
          : 'rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-extrabold text-[#10B981]';
        allocSumBadge.textContent = `Asignado: ${fNum(rawAllocSum, 0)}% ✓`;
      } else {
        allocSumBadge.className = light
          ? 'rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-800'
          : 'rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-300';
        allocSumBadge.textContent = `Asignado: ${fNum(rawAllocSum, 1)}% (debe sumar 100%)`;
      }
    }

    if (allocList && !opts.skipAllocRender) {
      if (!totals.holdings.length) {
        allocList.innerHTML = `<div class="col-span-full text-xs ${light ? 'text-slate-500' : 'text-slate-400'}">Añade acciones en Inversión para repartir tus aportes.</div>`;
      } else {
        const itemCardCls = light
          ? 'flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2'
          : 'flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2';
        const pctInpCls = light
          ? 'w-16 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-right text-xs font-extrabold text-indigo-900 focus:border-indigo-600 focus:outline-none'
          : 'w-16 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-right text-xs font-extrabold text-indigo-300 focus:border-indigo-500 focus:outline-none';

        const cAmt = Math.max(0, num(prefs.contribAmount, 0));
        allocList.innerHTML = totals.holdings.map((h) => {
          const pct = Math.max(0, num(prefs.allocations[h.ticker], 0));
          const normRatio = rawAllocSum > 0 ? (pct / rawAllocSum) : 0;
          const perPeriodAmt = cAmt * normRatio;
          const perPeriodTxt = isUsd ? `$${fNum(perPeriodAmt, 2)}` : `Bs. ${fNum(perPeriodAmt, 0)}`;
          return `
            <div class="${itemCardCls}">
              <div class="min-w-0">
                <div class="text-xs font-extrabold ${light ? 'text-slate-900' : 'text-white'}">${h.ticker}</div>
                <div class="text-[10px] ${light ? 'text-slate-500' : 'text-slate-400'} truncate">${perPeriodTxt} / aporte</div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <input type="number" step="1" min="0" max="100" data-gs-alloc-tk="${h.ticker}" value="${pct}" class="${pctInpCls}" />
                <span class="text-xs font-bold ${light ? 'text-slate-500' : 'text-slate-400'}">%</span>
              </div>
            </div>
          `;
        }).join('');

        allocList.querySelectorAll('[data-gs-alloc-tk]').forEach((inp) => {
          inp.addEventListener('input', (e) => {
            const tk = String(e.target.dataset.gsAllocTk || '').toUpperCase().trim();
            if (!tk) return;
            const p = getGoalPrefs();
            p.allocations[tk] = Math.max(0, Math.min(100, num(e.target.value, 0)));
            saveGoalPrefs();
            renderGoalSimulator({ skipAllocRender: true });
          });
        });
      }
    }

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

    const verdictBox = document.getElementById('gs-verdict-box');
    if (!verdictBox) return;

    if (!totals.holdings.length || totals.grossBs <= 0) {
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

    // Build normalized allocation weights
    const allocWeights = {};
    totals.holdings.forEach((h) => {
      const w = Math.max(0, num(prefs.allocations[h.ticker], 0));
      allocWeights[h.ticker] = rawAllocSum > 0 ? (w / rawAllocSum) : (1 / totals.holdings.length);
    });

    const contribAmt = freq === 'NONE' ? 0 : Math.max(0, num(prefs.contribAmount, 0));

    const sim = simulatePortfolioWithContributions({
      holdings: totals.holdings,
      par: totals.par,
      bcv: totals.bcv,
      months,
      bvcAnnualPct: scen.bvcAnnualPct,
      fxAnnualPct: scen.fxAnnualPct,
      contribFreq: freq,
      contribAmount: contribAmt,
      isUsd,
      allocWeights,
      entryFeeRate: totals.entryFee,
      exitFeeRate: totals.exitFee,
      deductExitFee: Boolean(prefs.deductExitFee)
    });

    const projectedInChosen = isUsd ? sim.finalUsdPar : sim.finalBs;
    const achieved = projectedInChosen >= targetVal;
    const diff = projectedInChosen - targetVal;
    const pctCoverage = Math.min(100, Math.max(0, (projectedInChosen / targetVal) * 100));
    const rawPctOfGoal = (projectedInChosen / targetVal) * 100;

    // Estimate months needed (scanning up to 240 months with the exact same contribution rule)
    let neededMonths = null;
    for (let testM = 1; testM <= 240; testM++) {
      const probe = simulatePortfolioWithContributions({
        holdings: totals.holdings,
        par: totals.par,
        bcv: totals.bcv,
        months: testM,
        bvcAnnualPct: scen.bvcAnnualPct,
        fxAnnualPct: scen.fxAnnualPct,
        contribFreq: freq,
        contribAmount: contribAmt,
        isUsd,
        allocWeights,
        entryFeeRate: totals.entryFee,
        exitFeeRate: totals.exitFee,
        deductExitFee: Boolean(prefs.deductExitFee)
      });
      const val = isUsd ? probe.finalUsdPar : probe.finalBs;
      if (val >= targetVal) {
        neededMonths = testM;
        break;
      }
    }

    let timeEstimateTxt = '';
    if (neededMonths === 1 && (isUsd ? (prefs.deductExitFee ? totals.netUsdPar : totals.grossUsdPar) : (prefs.deductExitFee ? totals.netBs : totals.grossBs)) >= targetVal) {
      timeEstimateTxt = 'Ya superas esta meta con tu cartera actual.';
    } else if (neededMonths !== null) {
      timeEstimateTxt = `Con este plan (${scen.label}${freq !== 'NONE' && contribAmt > 0 ? ` + aportes ${freq === 'ANNUAL' ? 'anuales' : 'mensuales'}` : ''}), alcanzarías la meta en aproximadamente <strong>${formatHorizonLabel(neededMonths)}</strong>.`;
    } else {
      timeEstimateTxt = `Con este ritmo (${scen.label}), tomaría más de 20 años alcanzar esa meta; prueba aumentar el aporte periódico o el horizonte.`;
    }

    const fmtChosen = (v) => (isUsd ? `$${fNum(v, 2)}` : `Bs. ${fNum(v, 2)}`);
    let shortfallHint = '';
    if (!achieved) {
      const shortfall = Math.abs(diff);
      const approxMonthlyExtra = shortfall / months;
      shortfallHint = `Te faltarían <strong>${fmtChosen(shortfall)}</strong> (equivale a sumar aprox. <strong>${fmtChosen(approxMonthlyExtra)}/mes</strong> adicionales).`;
    } else {
      shortfallHint = `Superarías tu meta por <strong>+${fmtChosen(diff)}</strong> (${fNum(rawPctOfGoal, 0)}% de la meta).`;
    }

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
      ? 'rounded-xl border border-slate-200/90 bg-white/95 p-2.5'
      : 'rounded-xl border border-slate-800 bg-slate-950/60 p-2.5';

    const contribSummaryLine = (freq !== 'NONE' && sim.contribEventsCount > 0)
      ? ` · Incluye <strong>${sim.contribEventsCount}</strong> ${sim.contribEventsCount === 1 ? 'aporte' : 'aportes'} por un total de <strong>${isUsd ? `$${fNum(sim.totalContributedUsdPar, 2)}` : `Bs. ${fNum(sim.totalContributedBs, 2)}`}</strong>.`
      : '';

    const breakdownRows = sim.perStock.map((s) => {
      const addedTxt = s.addedShares > 0.001
        ? `<span class="text-[10px] font-bold ${light ? 'text-indigo-700' : 'text-indigo-300'}">+${fNum(s.addedShares, 1)} tít. nuevos</span>`
        : `<span class="text-[10px] ${light ? 'text-slate-400' : 'text-slate-500'}">Sin aportes</span>`;
      return `
        <tr class="border-t ${light ? 'border-slate-200/80' : 'border-slate-800/80'}">
          <td class="py-1.5 pr-2">
            <div class="font-extrabold ${vTitleCls}">${s.ticker}</div>
            <div class="text-[10px] ${light ? 'text-slate-500' : 'text-slate-400'}">${fNum(s.startShares, 0)} → ${fNum(s.endShares, 1)} tít.</div>
          </td>
          <td class="py-1.5 px-2 text-right">
            <div class="font-bold ${vSubCls}">${fNum(s.allocPct, 0)}%</div>
            <div>${addedTxt}</div>
          </td>
          <td class="py-1.5 pl-2 text-right">
            <div class="font-extrabold ${vTitleCls}">$${fNum(s.finalUsdPar, 2)}</div>
            <div class="text-[10px] ${light ? 'text-slate-500' : 'text-slate-400'}">Bs. ${fNum(s.finalBs, 0)}</div>
          </td>
        </tr>
      `;
    }).join('');

    verdictBox.innerHTML = `
      <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          ${badgeHtml}
          <h3 class="mt-2 text-sm sm:text-base font-extrabold ${vTitleCls}">
            En ${formatHorizonLabel(months)} (${scen.emoji} Escenario ${scen.label}) tendrías ${fmtChosen(projectedInChosen)}
          </h3>
          <p class="mt-0.5 text-xs ${vSubCls}">${shortfallHint}${contribSummaryLine}</p>
        </div>
        <div class="text-left sm:text-right shrink-0">
          <span class="text-[10.5px] font-bold uppercase tracking-wider ${light ? 'text-slate-500' : 'text-slate-400'}">Progreso proyectado</span>
          <div class="text-xl font-black ${achieved ? (light ? 'text-emerald-700' : 'text-[#10B981]') : (light ? 'text-amber-700' : 'text-amber-300')}">${fNum(rawPctOfGoal, 1)}%</div>
        </div>
      </div>

      <div class="w-full h-2.5 rounded-full overflow-hidden ${barTrackCls}">
        <div class="h-full rounded-full transition-all duration-300 ${barFillCls}" style="width: ${pctCoverage.toFixed(1)}%"></div>
      </div>

      <div class="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
        <div class="${statCardCls}">
          <div class="text-[10px] font-bold uppercase ${light ? 'text-slate-500' : 'text-slate-400'}">Valor Estimado (USD Par.)</div>
          <div class="mt-0.5 text-sm font-extrabold ${vTitleCls}">$${fNum(sim.finalUsdPar, 2)}</div>
          <div class="text-[10px] ${light ? 'text-slate-500' : 'text-slate-400'}">Tasa est.: Bs. ${fNum(sim.endParRate, 2)}/$</div>
        </div>
        <div class="${statCardCls}">
          <div class="text-[10px] font-bold uppercase ${light ? 'text-slate-500' : 'text-slate-400'}">Valor Estimado (USD BCV)</div>
          <div class="mt-0.5 text-sm font-extrabold ${vTitleCls}">$${fNum(sim.finalUsdBcv, 2)}</div>
          <div class="text-[10px] ${light ? 'text-slate-500' : 'text-slate-400'}">Tasa est.: Bs. ${fNum(sim.endBcvRate, 2)}/$</div>
        </div>
        <div class="${statCardCls}">
          <div class="text-[10px] font-bold uppercase ${light ? 'text-slate-500' : 'text-slate-400'}">Valor Estimado (Bolívares)</div>
          <div class="mt-0.5 text-sm font-extrabold ${vTitleCls}">Bs. ${fNum(sim.finalBs, 2)}</div>
          <div class="text-[10px] ${light ? 'text-slate-500' : 'text-slate-400'}">${prefs.deductExitFee ? 'Ya descontado 5,74% salida' : 'Bruto sin comisión venta'}</div>
        </div>
      </div>

      <!-- Proyección por acción con títulos acumulados -->
      <div class="${statCardCls} overflow-x-auto">
        <div class="text-[10.5px] font-extrabold uppercase tracking-wider ${light ? 'text-slate-600' : 'text-slate-300'} mb-1.5">Detalle Proyectado por Acción</div>
        <table class="w-full text-left text-xs">
          <thead>
            <tr class="text-[10px] uppercase ${light ? 'text-slate-500' : 'text-slate-400'}">
              <th class="pb-1">Acción / Títulos</th>
              <th class="pb-1 text-right">Aporte %</th>
              <th class="pb-1 text-right">Valor Final</th>
            </tr>
          </thead>
          <tbody>${breakdownRows}</tbody>
        </table>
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
