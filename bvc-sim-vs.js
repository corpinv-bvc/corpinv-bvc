/*
 * Archivo: bvc-sim-vs.js
 * Version: 2026-12-16 (v2.4.0 - Historico Identico a Resumen (3 Lineas) + Simulacion Interactiva + Drawdown + VS)
 * Cambio clave:
 * - Restaura la grafica continua de porcentaje (%) desde el inicio historico hasta el horizonte futuro
 *   con las 4 series clave: Mi Cartera Real (%), Mi Cartera Simulada (%), IBC Caracas + Sim. (%)
 *   e Inflacion / Paralelo + Sim. (%), incorporando trayectorias no lineales con volatilidad sigma,
 *   selector de escenario (Base / Alcista / Bajista), aportes DCA, Beta, Alfa, tabla de hitos y KPIs reales/nominales.
 * - Mantiene intactos los 3 modos de duelos VS (VS 1, VS 2 y Multi-VS) con persistencia de sesion.
 */

(function () {
  var vsChart1 = null;
  var vsChart2 = null;
  var vsMultiChart = null;
  var MULTI_COLORS = ['#10B981', '#38BDF8', '#F59E0B', '#A855F7', '#F43F5E', '#14B8A6', '#FB7185', '#6366F1'];

  var simViewMode = 'real';       // 'real' | 'nominal'
  var simActiveScenario = 'base'; // 'base' | 'bull' | 'bear'
  var simPathSeed = 42;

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

  function annualToMonthlyRate(rAnnual) {
    const safeBase = Math.max(0.01, 1 + rAnnual);
    return Math.pow(safeBase, 1 / 12) - 1;
  }

  function createRng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function nextGaussian(rng) {
    let u = 0;
    let v = 0;
    while (u === 0) u = rng();
    while (v === 0) v = rng();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }

  function estimatePortfolioAnnualVol() {
    const holdings = Array.isArray(state?.holdings) ? state.holdings : [];
    const mList = Array.isArray(state?.marketPricesList) ? state.marketPricesList : [];
    const vols = [];

    holdings.forEach((h) => {
      const tk = String(h?.ticker || '').toUpperCase().trim();
      const row = mList.find((r) => String(r?.ticker || '').toUpperCase().trim() === tk);
      const arr = Array.isArray(row?.history_20) ? row.history_20 : [];
      const prices = arr
        .map((it) => (it && typeof it === 'object' ? Number(it.price || it.p || it.close || it.price_bs || 0) : Number(it || 0)))
        .filter((p) => p > 0);
      if (prices.length >= 5) {
        const logRets = [];
        for (let i = 1; i < prices.length; i++) {
          logRets.push(Math.log(prices[i] / prices[i - 1]));
        }
        const mean = logRets.reduce((a, b) => a + b, 0) / logRets.length;
        const variance = logRets.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / Math.max(1, logRets.length - 1);
        const annVol = Math.sqrt(variance) * Math.sqrt(252);
        if (annVol > 0.04 && annVol < 1.8) vols.push(annVol);
      }
    });

    if (vols.length === 0) return 0.26;
    const avg = vols.reduce((a, b) => a + b, 0) / vols.length;
    return Math.max(0.10, Math.min(0.95, avg));
  }

  function projectExactAtMonth(v0, monthlyContribution, rPortAnnual, rInfAnnual, monthN) {
    const iM = annualToMonthlyRate(rPortAnnual);
    let vNom = 0;
    if (Math.abs(iM) < 1e-8) {
      vNom = v0 + monthlyContribution * monthN;
    } else {
      const growthFactor = Math.pow(1 + iM, monthN);
      vNom = v0 * growthFactor + monthlyContribution * ((growthFactor - 1) / iM);
    }
    const years = monthN / 12;
    const infFactor = Math.pow(Math.max(0.01, 1 + rInfAnnual), years);
    const vReal = vNom / infFactor;
    const totalContributed = v0 + monthlyContribution * monthN;
    const infAccumPct = (infFactor - 1) * 100;
    return {
      month: monthN,
      vNom,
      vReal,
      totalContributed,
      infAccumPct
    };
  }

  // Generate realistic non-linear monthly path using a Brownian Bridge
  // Anchored exactly at month 0 and month N so financial targets remain exact
  function buildNonLinearPath(v0, dcaMonthly, rPortAnnual, rInfAnnual, months, annualVol, seedOffset) {
    const rng = createRng(simPathSeed + seedOffset);
    const sigmaM = annualVol / Math.sqrt(12);
    const rawW = [0];
    for (let m = 1; m <= months; m++) {
      rawW.push(rawW[m - 1] + sigmaM * nextGaussian(rng));
    }
    const wEnd = rawW[months];

    const path = [];
    for (let m = 0; m <= months; m++) {
      const exact = projectExactAtMonth(v0, dcaMonthly, rPortAnnual, rInfAnnual, m);
      if (m === 0 || m === months || months <= 1) {
        path.push(exact);
        continue;
      }
      const bridgeShock = rawW[m] - (m / months) * wEnd;
      const cycleWave = 0.22 * sigmaM * Math.sin((2 * Math.PI * m) / Math.max(6, Math.min(18, months)));
      const shockMult = Math.exp(bridgeShock + cycleWave);

      const vNomRealistic = Math.max(0, exact.vNom * shockMult);
      const years = m / 12;
      const infFactor = Math.pow(Math.max(0.01, 1 + rInfAnnual), years);
      const vRealRealistic = vNomRealistic / infFactor;

      path.push({
        month: m,
        vNom: vNomRealistic,
        vReal: vRealRealistic,
        totalContributed: exact.totalContributed,
        infAccumPct: exact.infAccumPct
      });
    }
    return path;
  }

  function ensureProSimulatorLayout() {
    const leftPanel = document.getElementById('mkt-sim-slider')?.closest('.glass-card');
    const rightCol = document.getElementById('sim-chart-card')?.parentElement;
    if (!leftPanel || !rightCol) return;

    if (!document.getElementById('pro-sim-advanced-box')) {
      const sliderBox = document.getElementById('mkt-sim-slider')?.closest('.rounded-xl');
      const fxBox = document.getElementById('mkt-sim-fx-slider')?.closest('.rounded-xl');

      if (sliderBox) {
        const titleSpan = sliderBox.querySelector('span.text-xs.font-bold');
        if (titleSpan) titleSpan.textContent = 'Crecimiento Esperado del IBC (% anual)';
      }
      if (fxBox) {
        const fxTitleSpan = fxBox.querySelector('span.font-semibold');
        if (fxTitleSpan) fxTitleSpan.textContent = 'Inflación / Devaluación Proyectada (% anual)';
      }

      const defaultVolPct = Math.round(estimatePortfolioAnnualVol() * 100);
      const advBox = document.createElement('div');
      advBox.id = 'pro-sim-advanced-box';
      advBox.className = 'rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-3 text-xs';
      advBox.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-extrabold uppercase tracking-wider text-sky-300">Parámetros de Cartera & Riesgo</span>
          <button type="button" id="btn-pro-sim-new-path" title="Generar otra trayectoria aleatoria con la misma volatilidad" class="rounded-md border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300 hover:bg-sky-500/25">↻ Otra trayectoria</button>
        </div>

        <div class="grid grid-cols-2 gap-2.5">
          <div>
            <div class="flex items-center justify-between">
              <label class="text-[10px] text-slate-400">Capital Inicial V₀ ($)</label>
              <button type="button" id="btn-pro-sim-whatif-reset" class="text-[9.5px] text-slate-400 hover:text-white underline">Auto</button>
            </div>
            <input id="sim-input-v0" type="number" step="10" min="0" placeholder="Auto cartera" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-bold text-white focus:border-[#2563EB] focus:outline-none" />
          </div>
          <div>
            <label class="block text-[10px] text-slate-400">Aporte Mensual DCA ($)</label>
            <input id="sim-input-dca" type="number" step="5" min="0" value="0" placeholder="Ej: 50" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-bold text-[#10B981] focus:border-[#10B981] focus:outline-none" />
          </div>
        </div>

        <div class="grid grid-cols-3 gap-2">
          <div>
            <label class="block text-[10px] text-slate-400">Beta (β)</label>
            <input id="sim-input-beta" type="number" step="0.05" min="0.1" max="3" value="1.00" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-bold text-white focus:border-[#2563EB] focus:outline-none" />
          </div>
          <div>
            <label class="block text-[10px] text-slate-400">Alfa (α %)</label>
            <input id="sim-input-alpha" type="number" step="0.5" min="-50" max="100" value="0" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-bold text-white focus:border-[#2563EB] focus:outline-none" />
          </div>
          <div>
            <label class="block text-[10px] text-amber-300">Volatilidad σ (%)</label>
            <input id="sim-input-vol" type="number" step="1" min="5" max="120" value="${defaultVolPct}" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-bold text-amber-300 focus:border-amber-400 focus:outline-none" />
          </div>
        </div>

        <details class="rounded-lg border border-slate-800/90 bg-slate-950/60 p-2.5">
          <summary class="cursor-pointer text-[11px] font-bold text-slate-300 select-none">Ajustar Spreads de Escenarios (Alcista / Bajista)</summary>
          <div class="mt-2.5 grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-[10px] text-[#10B981]">Spread Alcista (+pp IBC)</label>
              <input id="sim-spread-bull" type="number" step="1" min="1" max="150" value="15" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-bold text-[#10B981] focus:outline-none" />
            </div>
            <div>
              <label class="block text-[10px] text-rose-400">Spread Bajista (-pp IBC)</label>
              <input id="sim-spread-bear" type="number" step="1" min="1" max="150" value="15" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-bold text-rose-300 focus:outline-none" />
            </div>
          </div>
        </details>
      `;

      const targetRef = fxBox ? fxBox.nextSibling : null;
      if (targetRef) leftPanel.insertBefore(advBox, targetRef);
      else leftPanel.appendChild(advBox);

      ['sim-input-v0', 'sim-input-dca', 'sim-input-beta', 'sim-input-alpha', 'sim-input-vol', 'sim-spread-bull', 'sim-spread-bear'].forEach((id) => {
        document.getElementById(id)?.addEventListener('input', () => {
          if (id === 'sim-input-v0') {
            document.getElementById('sim-input-v0').dataset.userEdited = '1';
          }
          renderProjection();
        });
      });

      document.getElementById('btn-pro-sim-new-path')?.addEventListener('click', () => {
        simPathSeed = (simPathSeed + 1013) % 999983;
        renderProjection();
      });

      document.getElementById('btn-pro-sim-whatif-reset')?.addEventListener('click', () => {
        const v0El = document.getElementById('sim-input-v0');
        if (v0El) {
          delete v0El.dataset.userEdited;
          v0El.value = '';
        }
        renderProjection();
      });
    }

    const chartCard = document.getElementById('sim-chart-card');
    if (chartCard && !document.getElementById('sim-chart-controls-bar')) {
      const badgesWrap = document.getElementById('sim-chart-badges')?.parentElement;
      if (badgesWrap) {
        const ctrlBar = document.createElement('div');
        ctrlBar.id = 'sim-chart-controls-bar';
        ctrlBar.className = 'flex flex-wrap items-center gap-1.5';
        ctrlBar.innerHTML = `
          <div id="sim-scenario-pill-group" class="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-[10.5px] font-bold">
            <button type="button" data-chart-sc="bear" class="rounded-md px-2 py-1 text-rose-300 hover:text-white">Bajista</button>
            <button type="button" data-chart-sc="base" class="rounded-md bg-[#2563EB] px-2 py-1 text-white">Base</button>
            <button type="button" data-chart-sc="bull" class="rounded-md px-2 py-1 text-[#10B981] hover:text-white">Alcista</button>
          </div>
          <div id="sim-view-mode-toggle" class="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-[10.5px] font-bold">
            <button type="button" data-sim-vmode="real" class="rounded-md bg-[#10B981] px-2 py-1 text-slate-950">Real ($)</button>
            <button type="button" data-sim-vmode="nominal" class="rounded-md px-2 py-1 text-slate-300 hover:text-white">Nominal</button>
          </div>
        `;
        badgesWrap.insertBefore(ctrlBar, badgesWrap.firstChild);

        ctrlBar.querySelectorAll('[data-chart-sc]').forEach((btn) => {
          btn.addEventListener('click', () => {
            simActiveScenario = btn.dataset.chartSc || 'base';
            renderProjection();
          });
        });

        ctrlBar.querySelectorAll('[data-sim-vmode]').forEach((btn) => {
          btn.addEventListener('click', () => {
            simViewMode = btn.dataset.simVmode === 'nominal' ? 'nominal' : 'real';
            renderProjection();
          });
        });
      }
    }

    if (rightCol && !document.getElementById('sim-milestones-card')) {
      const msCard = document.createElement('div');
      msCard.id = 'sim-milestones-card';
      msCard.className = 'glass-card rounded-2xl p-4 sm:p-5 space-y-3';
      msCard.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-bold text-white">Tabla de Hitos Temporales (Alcista · Base · Bajista)</h3>
            <p id="sim-milestones-sub" class="text-xs text-slate-400">Evolución compuesta con volatilidad σ, inflación acumulada y brecha frente al escenario Base</p>
          </div>
          <span id="sim-cagr-badge" class="rounded-full bg-sky-500/15 px-3 py-1 text-[11px] font-bold text-sky-300 ring-1 ring-sky-500/30">CAGR Real Base: 0,00%</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="border-b border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <th class="py-2 pr-2">Hito</th>
                <th class="py-2 px-2 text-right">Aportado</th>
                <th class="py-2 px-2 text-right text-rose-400">Bajista</th>
                <th class="py-2 px-2 text-right text-sky-300">Base</th>
                <th class="py-2 px-2 text-right text-[#10B981]">Alcista</th>
                <th class="py-2 px-2 text-right text-amber-300">Infl. Acum.</th>
                <th class="py-2 pl-2 text-right">Alcista vs Base</th>
              </tr>
            </thead>
            <tbody id="sim-milestones-tbody" class="divide-y divide-slate-800/70"></tbody>
          </table>
        </div>
        <div class="rounded-xl border border-slate-800/90 bg-slate-950/60 px-3 py-2 text-[10.5px] text-slate-400">
          ℹ️ <strong class="text-slate-300">Aviso de simulación:</strong> Proyección matemática estocástica basada en los supuestos ingresados (crecimiento IBC, inflación, beta, volatilidad y aportes DCA). No constituye asesoría financiera ni garantiza resultados futuros.
        </div>
      `;
      rightCol.appendChild(msCard);
    }
  }

  function renderProjection() {
    ensureProSimulatorLayout();

    const slider = document.getElementById('mkt-sim-slider');
    const fxSlider = document.getElementById('mkt-sim-fx-slider');
    const pctBadge = document.getElementById('mkt-sim-pct-badge');
    const fxBadge = document.getElementById('mkt-sim-fx-badge');
    const tbody = document.getElementById('mkt-sim-tbody');
    const ctx = document.getElementById('chart-projection');
    if (!slider || !ctx || typeof computePortfolio !== 'function') return;

    const rIbcBasePct = Number(slider.value || 0);
    const rInfPct = Number(fxSlider?.value || 0);
    const months = getSimMonths();

    const data = computePortfolio();
    const basePar = Math.max(1, Number(state.macro?.parallel || 1));

    const v0Inp = document.getElementById('sim-input-v0');
    if (v0Inp && !v0Inp.dataset.userEdited && document.activeElement !== v0Inp) {
      v0Inp.value = Number(data.totalUsdParallel || 0).toFixed(2);
    }
    const v0 = Math.max(0, Number(v0Inp?.value ?? data.totalUsdParallel ?? 0));
    const dcaMonthly = Math.max(0, Number(document.getElementById('sim-input-dca')?.value || 0));
    const beta = Math.max(0.1, Math.min(3, Number(document.getElementById('sim-input-beta')?.value || 1)));
    const alphaPct = Number(document.getElementById('sim-input-alpha')?.value || 0);
    const annualVol = Math.max(0.05, Math.min(1.5, Number(document.getElementById('sim-input-vol')?.value || 26) / 100));
    const spreadBullPct = Math.max(1, Number(document.getElementById('sim-spread-bull')?.value || 15));
    const spreadBearPct = Math.max(1, Number(document.getElementById('sim-spread-bear')?.value || 15));

    // Update scenario & real/nominal toggle pill buttons
    const scGroup = document.getElementById('sim-scenario-pill-group');
    if (scGroup) {
      scGroup.querySelectorAll('[data-chart-sc]').forEach((b) => {
        const sc = b.dataset.chartSc;
        const active = sc === simActiveScenario;
        if (active) {
          b.className = sc === 'bull'
            ? 'rounded-md bg-[#10B981] px-2 py-1 text-slate-950'
            : (sc === 'bear' ? 'rounded-md bg-rose-500 px-2 py-1 text-white' : 'rounded-md bg-[#2563EB] px-2 py-1 text-white');
        } else {
          b.className = 'rounded-md px-2 py-1 text-slate-300 hover:text-white';
        }
      });
    }

    const toggleWrap = document.getElementById('sim-view-mode-toggle');
    if (toggleWrap) {
      toggleWrap.querySelectorAll('[data-sim-vmode]').forEach((b) => {
        const active = b.dataset.simVmode === simViewMode;
        b.className = active
          ? 'rounded-md bg-[#10B981] px-2 py-1 text-slate-950'
          : 'rounded-md px-2 py-1 text-slate-300 hover:text-white';
      });
    }

    // Annual rates per scenario
    const rIbcBase = rIbcBasePct / 100;
    const rIbcBull = (rIbcBasePct + spreadBullPct) / 100;
    const rIbcBear = (rIbcBasePct - spreadBearPct) / 100;
    const rInf = rInfPct / 100;
    const alpha = alphaPct / 100;

    const rPortBase = rIbcBase * beta + alpha;
    const rPortBull = rIbcBull * beta + alpha;
    const rPortBear = rIbcBear * beta + alpha;

    if (pctBadge) {
      pctBadge.textContent = `${rIbcBasePct >= 0 ? '+' : ''}${fmtNum(rIbcBasePct, 0)}% / año (${months}m)`;
    }
    if (fxBadge) {
      const simParEnd = basePar * Math.pow(Math.max(0.01, 1 + rInf), months / 12);
      fxBadge.textContent = `${rInfPct >= 0 ? '+' : ''}${fmtNum(rInfPct, 0)}% / año (Bs. ${fmtNum(simParEnd, 2)}/$)`;
    }

    // Non-linear stochastic paths for the 3 scenarios
    const fullPathBear = buildNonLinearPath(v0, dcaMonthly, rPortBear, rInf, months, annualVol * 1.15, 101);
    const fullPathBase = buildNonLinearPath(v0, dcaMonthly, rPortBase, rInf, months, annualVol, 202);
    const fullPathBull = buildNonLinearPath(v0, dcaMonthly, rPortBull, rInf, months, annualVol * 1.1, 303);

    const endBear = fullPathBear[months];
    const endBase = fullPathBase[months];
    const endBull = fullPathBull[months];

    const isReal = simViewMode === 'real';
    const valBear = isReal ? endBear.vReal : endBear.vNom;
    const valBase = isReal ? endBase.vReal : endBase.vNom;
    const valBull = isReal ? endBull.vReal : endBull.vNom;
    const contribEnd = Math.max(0.01, endBase.totalContributed);

    const retBearPct = ((valBear - contribEnd) / contribEnd) * 100;
    const retBasePct = ((valBase - contribEnd) / contribEnd) * 100;
    const retBullPct = ((valBull - contribEnd) / contribEnd) * 100;

    const years = months / 12;
    const cagrRealBase = (endBase.vReal > 0 && contribEnd > 0 && years > 0)
      ? (Math.pow(endBase.vReal / contribEnd, 1 / years) - 1) * 100
      : 0;
    const netRealOverInfPct = ((endBase.vReal - contribEnd) / contribEnd) * 100;

    // Update top 3 KPI cards (Bajista, Base, Alcista)
    const kpi1Card = document.getElementById('sim-kpi-real-val')?.closest('.glass-card');
    const kpi2Card = document.getElementById('sim-kpi-sim-val')?.closest('.glass-card');
    const kpi3Card = document.getElementById('sim-kpi-diff-val')?.closest('.glass-card');

    if (kpi1Card) {
      const lbl1 = kpi1Card.querySelector('span');
      if (lbl1) {
        lbl1.textContent = `Escenario Bajista (${isReal ? 'Real' : 'Nom.'})`;
        lbl1.className = 'text-[11px] font-semibold uppercase tracking-wider text-rose-400';
      }
      const v1 = document.getElementById('sim-kpi-real-val');
      const s1 = document.getElementById('sim-kpi-real-ret');
      if (v1) {
        v1.textContent = `$${fmtNum(valBear, 2)}`;
        v1.className = 'mt-1.5 text-xl font-extrabold text-rose-400';
      }
      if (s1) {
        s1.textContent = `${retBearPct >= 0 ? '+' : ''}${fmtNum(retBearPct, 2)}% · Nom: $${fmtNum(endBear.vNom, 0)}`;
        s1.className = 'mt-1 text-xs font-bold text-rose-300';
      }
    }

    if (kpi2Card) {
      const lbl2 = kpi2Card.querySelector('span');
      if (lbl2) {
        lbl2.textContent = `Escenario Base (${isReal ? 'Real' : 'Nom.'})`;
        lbl2.className = 'text-[11px] font-semibold uppercase tracking-wider text-sky-400';
      }
      const v2 = document.getElementById('sim-kpi-sim-val');
      const s2 = document.getElementById('sim-kpi-sim-ret');
      if (v2) v2.textContent = `$${fmtNum(valBase, 2)}`;
      if (s2) s2.textContent = `${retBasePct >= 0 ? '+' : ''}${fmtNum(retBasePct, 2)}% · Real neto: ${netRealOverInfPct >= 0 ? '+' : ''}${fmtNum(netRealOverInfPct, 1)}%`;
    }

    if (kpi3Card) {
      const lbl3 = kpi3Card.querySelector('span');
      if (lbl3) {
        lbl3.textContent = `Escenario Alcista (${isReal ? 'Real' : 'Nom.'})`;
        lbl3.className = 'text-[11px] font-semibold uppercase tracking-wider text-[#10B981]';
      }
      const v3 = document.getElementById('sim-kpi-diff-val');
      const s3 = document.getElementById('sim-kpi-diff-sub');
      if (v3) {
        v3.textContent = `$${fmtNum(valBull, 2)}`;
        v3.className = 'mt-1.5 text-xl font-extrabold text-[#10B981]';
      }
      if (s3) {
        s3.textContent = `${retBullPct >= 0 ? '+' : ''}${fmtNum(retBullPct, 2)}% · Nom: $${fmtNum(endBull.vNom, 0)}`;
        s3.className = 'mt-1 text-xs font-bold text-[#10B981]';
      }
    }

    const cagrBadge = document.getElementById('sim-cagr-badge');
    if (cagrBadge) {
      cagrBadge.textContent = `CAGR Real Base: ${cagrRealBase >= 0 ? '+' : ''}${fmtNum(cagrRealBase, 2)}% · σ: ${fmtNum(annualVol * 100, 0)}%`;
    }

    // Stock-level breakdown for selected scenario
    const selectedPortRate = simActiveScenario === 'bull' ? rPortBull : (simActiveScenario === 'bear' ? rPortBear : rPortBase);
    const selectedEndVal = simActiveScenario === 'bull' ? valBull : (simActiveScenario === 'bear' ? valBear : valBase);
    const selGrowthMult = v0 > 0 ? (selectedEndVal / v0) : Math.pow(Math.max(0.01, 1 + selectedPortRate), years);

    if (tbody) {
      tbody.innerHTML = (data.rows || []).length === 0
        ? '<tr><td colspan="4" class="py-4 text-center text-slate-500">Sin acciones en cartera.</td></tr>'
        : (data.rows || []).map((r) => {
          const simUsdRow = Number(r.valUsdParallel || 0) * selGrowthMult;
          const simPriceBs = Number(r.currentPrice || 0) * Math.pow(Math.max(0.01, 1 + selectedPortRate), years);
          const retRow = r.invUsd > 0 ? ((simUsdRow - r.invUsd) / r.invUsd) * 100 : 0;
          const retCls = retRow >= 0 ? 'text-[#10B981]' : 'text-rose-400';
          return `<tr>
            <td class="py-1.5 font-bold text-white">${r.ticker} <span class="text-[10px] font-normal text-slate-400">(${r.shares})</span></td>
            <td class="py-1.5 text-right text-slate-200">Bs. ${fmtNum(simPriceBs, 2)}</td>
            <td class="py-1.5 text-right font-semibold text-sky-300">$${fmtNum(simUsdRow, 2)}</td>
            <td class="py-1.5 text-right font-bold ${retCls}">${retRow >= 0 ? '+' : ''}${fmtNum(retRow, 2)}%</td>
          </tr>`;
        }).join('');
    }

    // === CONTINUOUS HISTORICAL + NON-LINEAR PROJECTED % CHART (like Captura 2026-12-16 052325.png) ===
    // Shows:
    // 1) Mi Cartera Real (%) [solid green with fill up to today]
    // 2) Mi Cartera Simulada (Xm) (%) [dashed green with realistic non-linear volatility swings from today]
    // 3) IBC Caracas + Sim. (%) [solid blue historical + non-linear projected IBC path]
    // 4) Inflación / Paralelo + Sim. (%) [dashed amber historical + projected inflation/parallel path]
    const todayStr = getLocalTodayStr();
    const validTrades = (state.trades || []).filter((t) => t && t.date && t.date <= todayStr).sort((a, b) => a.date.localeCompare(b.date));

    const IBC_SEED = {
      '2026-06-09': 5562.90, '2026-06-19': 5601.96, '2026-06-22': 5521.80,
      '2026-06-23': 5727.00, '2026-06-30': 5478.02, '2026-07-29': 5129.71,
      '2026-07-30': 5110.92, '2026-07-31': 5134.46, '2026-08-26': 5690.10,
      '2026-08-28': 5625.11, '2026-08-31': 5588.28, '2026-09-22': 7247.61,
      '2026-09-25': 7340.50, '2026-09-28': 7324.03, '2026-09-30': 7257.00,
      '2026-10-13': 9385.56, '2026-10-16': 9907.90, '2026-10-30': 8483.27,
      '2026-11-06': 8351.09, '2026-11-13': 8745.52, '2026-11-17': 9009.34,
      '2026-11-20': 9157.61, '2026-11-25': 9584.94, '2026-11-26': 9667.93
    };
    const ibcByDate = new Map(Object.entries(IBC_SEED));
    (state.snapshots || []).forEach((s) => { if (s?.date && Number(s.ibc) >= 1000) ibcByDate.set(s.date, Number(s.ibc)); });
    if (Number(state.macro?.ibc) >= 1000) ibcByDate.set(todayStr, Number(state.macro.ibc));

    const firstTradeDate = validTrades.length > 0 ? validTrades[0].date : null;
    const dateSet = new Set();
    ibcByDate.forEach((_, d) => {
      if (!firstTradeDate || d >= firstTradeDate) dateSet.add(d);
    });
    validTrades.forEach((t) => dateSet.add(t.date));
    dateSet.add(todayStr);

    const fullDates = Array.from(dateSet).sort();
    const rawDates = (typeof applySlidingWindow === 'function')
      ? applySlidingWindow(fullDates, typeof homeChartRangeMonths !== 'undefined' ? homeChartRangeMonths : 8, typeof homeChartStepOffset !== 'undefined' ? homeChartStepOffset : 0).dates
      : fullDates;

    const curPrices = {};
    (state.holdings || []).forEach((h) => { curPrices[h.ticker] = Number(h.currentPrice || 0); });
    const todayMs = new Date(todayStr + 'T00:00:00').getTime();

    const computeAtDateSmooth = (dateStr) => {
      if (dateStr === todayStr && data.totalCurrentBs > 0) {
        return { currentBs: data.totalCurrentBs, investedBs: data.totalInvestedBs };
      }
      const dMs = new Date(dateStr + 'T00:00:00').getTime();
      const lotsByTicker = {};
      const invByTicker = {};
      const futureSplitAdj = {};
      validTrades.forEach((t) => {
        const tk = t.ticker;
        if (t.date > dateStr) {
          const f = Math.max(1, Number(t.price || 1));
          if (t.type === 'REVERSE_SPLIT') futureSplitAdj[tk] = (futureSplitAdj[tk] || 1) / f;
          else if (t.type === 'SPLIT') futureSplitAdj[tk] = (futureSplitAdj[tk] || 1) * f;
          return;
        }
        if (!lotsByTicker[tk]) { lotsByTicker[tk] = []; invByTicker[tk] = 0; }
        if (t.type === 'BUY') {
          const sh = Number(t.shares || 0);
          const costBs = Number(t.totalBs || (sh * Number(t.price || 0)));
          lotsByTicker[tk].push({ sh, buyPrice: Number(t.price || 0), ms: new Date(t.date + 'T00:00:00').getTime() });
          invByTicker[tk] += costBs;
        } else if (t.type === 'STOCK_DIV') {
          const sh = Number(t.shares || 0);
          lotsByTicker[tk].push({ sh, buyPrice: 0, ms: new Date(t.date + 'T00:00:00').getTime(), isDiv: true });
        } else if (t.type === 'SPLIT') {
          const f = Math.max(1, Number(t.price || 1));
          lotsByTicker[tk].forEach((l) => { l.sh *= f; l.buyPrice /= f; });
        } else if (t.type === 'REVERSE_SPLIT') {
          const f = Math.max(1, Number(t.price || 1));
          lotsByTicker[tk].forEach((l) => { l.sh /= f; l.buyPrice *= f; });
        } else if (t.type === 'SELL') {
          const sellSh = Number(t.shares || 0);
          const totalSh = lotsByTicker[tk].reduce((s, l) => s + l.sh, 0);
          const ratio = totalSh > 0 ? Math.min(1, sellSh / totalSh) : 1;
          lotsByTicker[tk].forEach((l) => { l.sh *= (1 - ratio); });
          invByTicker[tk] = Math.max(0, invByTicker[tk] * (1 - ratio));
        }
      });
      let cBs = 0;
      let iBs = 0;
      Object.entries(lotsByTicker).forEach(([tk, lots]) => {
        const totalSh = lots.reduce((s, l) => s + l.sh, 0);
        if (totalSh <= 0) return;
        iBs += invByTicker[tk] || 0;
        const liveP = (curPrices[tk] || 0) * (futureSplitAdj[tk] || 1);
        lots.forEach((l) => {
          if (l.sh <= 0) return;
          const endP = (l.isDiv || l.buyPrice <= 0) ? liveP : (liveP > 0 ? liveP : l.buyPrice);
          const startP = (l.isDiv || l.buyPrice <= 0) ? 0 : l.buyPrice;
          const span = Math.max(1, todayMs - l.ms);
          const prog = Math.min(1, Math.max(0, (dMs - l.ms) / span));
          const estP = startP + (endP - startP) * prog;
          cBs += l.sh * estP;
        });
      });
      return { currentBs: cBs, investedBs: iBs };
    };

    const sortedIbcDates = Array.from(ibcByDate.keys()).sort();
    const getIbcAtOrBefore = (d) => {
      if (ibcByDate.has(d)) return ibcByDate.get(d);
      let best = null;
      for (const k of sortedIbcDates) {
        if (k <= d) best = ibcByDate.get(k);
        else break;
      }
      return best;
    };

    const chartSnaps = rawDates.map((d) => {
      const stats = computeAtDateSmooth(d);
      return { date: d, ibc: getIbcAtOrBefore(d), currentBs: stats.currentBs, investedBs: stats.investedBs };
    });

    const firstPortIdx = chartSnaps.findIndex((s) => s.investedBs > 0 && s.currentBs > 0);
    const baseIdx = firstPortIdx >= 0 ? firstPortIdx : 0;
    const baseIbc = chartSnaps[baseIdx]?.ibc || Number(state.macro?.ibc || 9667.93);
    const isFullStart = !firstTradeDate || (rawDates[0] && rawDates[0] <= firstTradeDate);
    const basePortRatio = (firstPortIdx >= 0 && chartSnaps[firstPortIdx].investedBs > 0 && chartSnaps[firstPortIdx].currentBs > 0)
      ? (isFullStart ? 1 : (chartSnaps[firstPortIdx].currentBs / chartSnaps[firstPortIdx].investedBs))
      : 1;
    const baseParDate = chartSnaps[baseIdx]?.date || rawDates[0] || todayStr;
    const baseParRate = (typeof getCachedParallelRateAtDate === 'function' ? getCachedParallelRateAtDate(baseParDate) : null) || basePar;

    const histLabels = [];
    const histPort = [];
    const histIbc = [];
    const histPar = [];

    chartSnaps.forEach((s, idx) => {
      histLabels.push(s.date);
      if (firstPortIdx < 0 || idx < firstPortIdx || s.investedBs <= 0 || s.currentBs <= 0) {
        histPort.push(null);
      } else if (idx === firstPortIdx) {
        histPort.push(0);
      } else {
        const r = s.currentBs / s.investedBs;
        histPort.push(Number((((r / basePortRatio) - 1) * 100).toFixed(2)));
      }
      if (idx < baseIdx || !s.ibc || !baseIbc) {
        histIbc.push(null);
      } else {
        histIbc.push(Number((((s.ibc - baseIbc) / baseIbc) * 100).toFixed(2)));
      }
      const pVal = (typeof getCachedParallelRateAtDate === 'function' ? getCachedParallelRateAtDate(s.date) : null);
      if (idx < baseIdx || !baseParRate || baseParRate <= 0 || !pVal || pVal <= 0) {
        histPar.push(null);
      } else {
        histPar.push(Number((((pVal - baseParRate) / baseParRate) * 100).toFixed(2)));
      }
    });

    const lastRealPort = histPort.length ? histPort[histPort.length - 1] : realRetTodayPct;
    const lastRealIbc = histIbc.length ? histIbc[histIbc.length - 1] : 0;
    const lastRealPar = histPar.length ? histPar[histPar.length - 1] : 0;

    // Pick selected scenario path (Base, Alcista, or Bajista) for the main projected curve
    const activePortPath = simActiveScenario === 'bull'
      ? fullPathBull
      : (simActiveScenario === 'bear' ? fullPathBear : fullPathBase);
    const activeIbcAnnualRate = simActiveScenario === 'bull'
      ? rIbcBull
      : (simActiveScenario === 'bear' ? rIbcBear : rIbcBase);

    // Also build a non-linear IBC trajectory so the blue IBC line isn't flat/linear either
    const ibcSimPath = buildNonLinearPath(100, 0, activeIbcAnnualRate, 0, months, annualVol * 0.85, 404);

    const chartStride = months <= 24 ? 1 : 2;
    const futureMonths = [];
    for (let m = chartStride; m < months; m += chartStride) futureMonths.push(m);
    if (futureMonths[futureMonths.length - 1] !== months) futureMonths.push(months);

    const allLabels = [...histLabels];
    const realSeries = [...histPort];
    const simSeries = histPort.map((_, idx) => (idx === histPort.length - 1 ? lastRealPort : null));
    const ibcSeries = [...histIbc];
    const parSeries = [...histPar];

    const baseSimRef = Math.max(0.01, isReal ? activePortPath[0].vReal : activePortPath[0].vNom);

    futureMonths.forEach((m) => {
      const pt = activePortPath[m];
      const ptVal = isReal ? pt.vReal : pt.vNom;
      // Cumulative % change relative to today's portfolio value, chained onto lastRealPort
      const stepMult = ptVal / baseSimRef;
      const chainedPortPct = ((1 + lastRealPort / 100) * stepMult - 1) * 100;

      const ibcMult = ibcSimPath[m].vNom / 100;
      const chainedIbcPct = ((1 + lastRealIbc / 100) * ibcMult - 1) * 100;

      const parMult = Math.pow(Math.max(0.01, 1 + rInf), m / 12);
      const chainedParPct = ((1 + lastRealPar / 100) * parMult - 1) * 100;

      allLabels.push(addMonthsToDateStr(todayStr, m));
      realSeries.push(null);
      simSeries.push(Number(chainedPortPct.toFixed(2)));
      ibcSeries.push(Number(chainedIbcPct.toFixed(2)));
      parSeries.push(Number(chainedParPct.toFixed(2)));
    });

    const endSimPct = simSeries[simSeries.length - 1] ?? lastRealPort;
    const endIbcPct = ibcSeries[ibcSeries.length - 1] ?? lastRealIbc;
    const endParPct = parSeries[parSeries.length - 1] ?? lastRealPar;

    const badgesEl = document.getElementById('sim-chart-badges');
    if (badgesEl) {
      badgesEl.innerHTML = `
        <span class="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[#10B981]">Cartera Sim: ${endSimPct >= 0 ? '+' : ''}${fmtNum(endSimPct, 1)}%</span>
        <span class="rounded-full bg-blue-500/15 px-2.5 py-0.5 text-sky-300">IBC Sim: ${endIbcPct >= 0 ? '+' : ''}${fmtNum(endIbcPct, 1)}%</span>
        <span class="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-amber-300">Paralelo Sim: ${endParPct >= 0 ? '+' : ''}${fmtNum(endParPct, 1)}%</span>
      `;
    }

    // Populate Temporal Milestones Table
    const msTbody = document.getElementById('sim-milestones-tbody');
    if (msTbody) {
      const tableStep = months <= 12 ? 1 : (months <= 36 ? 3 : 6);
      const milestoneMonths = [];
      for (let m = tableStep; m < months; m += tableStep) milestoneMonths.push(m);
      if (milestoneMonths[milestoneMonths.length - 1] !== months) milestoneMonths.push(months);

      msTbody.innerHTML = milestoneMonths.map((m) => {
        const pBear = fullPathBear[m];
        const pBase = fullPathBase[m];
        const pBull = fullPathBull[m];
        const bVal = isReal ? pBear.vReal : pBear.vNom;
        const mVal = isReal ? pBase.vReal : pBase.vNom;
        const uVal = isReal ? pBull.vReal : pBull.vNom;
        const spreadDiff = uVal - mVal;
        const labelHito = m % 12 === 0 ? `Año ${m / 12} (${m}m)` : `Mes ${m}`;
        return `<tr class="hover:bg-slate-800/40">
          <td class="py-2 pr-2 font-bold text-white whitespace-nowrap">${labelHito}</td>
          <td class="py-2 px-2 text-right text-slate-300">$${fmtNum(pBase.totalContributed, 2)}</td>
          <td class="py-2 px-2 text-right font-semibold text-rose-400">$${fmtNum(bVal, 2)}</td>
          <td class="py-2 px-2 text-right font-bold text-sky-300">$${fmtNum(mVal, 2)}</td>
          <td class="py-2 px-2 text-right font-bold text-[#10B981]">$${fmtNum(uVal, 2)}</td>
          <td class="py-2 px-2 text-right text-amber-300">+${fmtNum(pBase.infAccumPct, 1)}%</td>
          <td class="py-2 pl-2 text-right font-bold text-[#10B981]">+$${fmtNum(spreadDiff, 2)}</td>
        </tr>`;
      }).join('');
    }

    if (typeof Chart === 'undefined') return;
    if (charts.projection) charts.projection.destroy();
    const light = typeof isLightTheme === 'function' && isLightTheme();
    const scName = simActiveScenario === 'bull' ? 'Alcista' : (simActiveScenario === 'bear' ? 'Bajista' : 'Base');

    // Compute running high-water mark across combined trajectory for drawdown red shading
    const combinedPort = allLabels.map((_, idx) => {
      if (realSeries[idx] !== null && realSeries[idx] !== undefined) return Number(realSeries[idx]);
      if (simSeries[idx] !== null && simSeries[idx] !== undefined) return Number(simSeries[idx]);
      return null;
    });
    let runningPeak = -Infinity;
    const peakSeries = combinedPort.map((v) => {
      if (v === null || Number.isNaN(v)) return null;
      if (v > runningPeak) runningPeak = v;
      return Number(runningPeak.toFixed(2));
    });

    const drawdownPlugin = {
      id: 'drawdownRedShading',
      beforeDatasetsDraw(chart) {
        const { ctx: c, scales } = chart;
        const xScale = scales.x;
        const yScale = scales.y;
        if (!xScale || !yScale) return;

        c.save();
        c.fillStyle = 'rgba(239, 68, 68, 0.34)';

        for (let i = 0; i < combinedPort.length - 1; i++) {
          const y0 = combinedPort[i];
          const y1 = combinedPort[i + 1];
          const p0 = peakSeries[i];
          const p1 = peakSeries[i + 1];
          if (y0 === null || y1 === null || p0 === null || p1 === null) continue;
          if (y0 < p0 || y1 < p1) {
            const x0 = xScale.getPixelForValue(i);
            const x1 = xScale.getPixelForValue(i + 1);
            const py0 = yScale.getPixelForValue(p0);
            const py1 = yScale.getPixelForValue(p1);
            const cy0 = yScale.getPixelForValue(y0);
            const cy1 = yScale.getPixelForValue(y1);

            c.beginPath();
            c.moveTo(x0, py0);
            c.lineTo(x1, py1);
            c.lineTo(x1, cy1);
            c.lineTo(x0, cy0);
            c.closePath();
            c.fill();
          }
        }
        c.restore();
      }
    };

    charts.projection = new Chart(ctx, {
      type: 'line',
      data: {
        labels: allLabels,
        datasets: [
          {
            label: 'Mi Cartera Real (%)',
            data: realSeries,
            borderColor: '#10B981',
            backgroundColor: 'rgba(16, 185, 129, 0.14)',
            fill: true,
            tension: 0.3,
            borderWidth: 2,
            pointRadius: 2.2
          },
          {
            label: `Mi Cartera Simulada ${scName} (${months}m) (%)`,
            data: simSeries,
            borderColor: '#10B981',
            backgroundColor: 'rgba(16, 185, 129, 0.08)',
            borderDash: [6, 4],
            fill: true,
            tension: 0.22,
            borderWidth: 2.2,
            pointRadius: 2.5
          },
          {
            label: 'IBC Caracas + Sim. (%)',
            data: ibcSeries,
            borderColor: '#2563EB',
            backgroundColor: 'transparent',
            tension: 0.25,
            borderWidth: 2.1,
            pointRadius: 2
          },
          {
            label: 'Inflación / Paralelo + Sim. (%)',
            data: parSeries,
            borderColor: '#F59E0B',
            backgroundColor: 'transparent',
            borderDash: [5, 4],
            tension: 0.25,
            borderWidth: 2,
            pointRadius: 2
          }
        ]
      },
      plugins: [drawdownPlugin],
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
    const v0El = document.getElementById('sim-input-v0');
    const dcaEl = document.getElementById('sim-input-dca');
    const betaEl = document.getElementById('sim-input-beta');
    const alphaEl = document.getElementById('sim-input-alpha');
    if (s) s.value = '0';
    if (fx) fx.value = '0';
    if (mInp) mInp.value = '6';
    if (mSl) mSl.value = '6';
    if (v0El) { delete v0El.dataset.userEdited; v0El.value = ''; }
    if (dcaEl) dcaEl.value = '0';
    if (betaEl) betaEl.value = '1.00';
    if (alphaEl) alphaEl.value = '0';
    simActiveScenario = 'base';
    renderProjection();
  });

  // === VS MODULES (VS 1, VS 2, MULTI-VS) ===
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
