/*
 * Archivo: bvc-goal-simulator.js
 * Version: 2026-12-15 (v1.1.0 - actualizacion v1.8.6)
 * Cambio clave: Plazo del Simulador de Meta ampliado mas alla de 5 anos (hasta 20 anos / 240 meses)
 * con campo numerico directo en meses y botones de acceso rapido.
 */

(function () {
  var goalChart = null;
  var goalCurrency = 'USD';
  var goalFreq = 'MONTHLY';

  function ensureGoalSection() {
    const tab = document.getElementById('tab-proyeccion');
    if (!tab || document.getElementById('goal-sim-card')) return;

    const card = document.createElement('div');
    card.id = 'goal-sim-card';
    card.className = 'glass-card rounded-2xl p-5 space-y-5';
    card.innerHTML = `
      <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex items-center gap-2.5">
          <span class="rounded-lg bg-indigo-500 px-2.5 py-1 text-xs font-black tracking-wider text-white">META + APORTES</span>
          <div>
            <h2 class="text-base font-bold text-white">Simulador de Meta de Cartera ($ o Bs.)</h2>
            <p class="text-xs text-slate-400">Define tu meta, el plazo (en meses o años), aportes periódicos y el % por acción para proyectar tu resultado real.</p>
          </div>
        </div>
        <span id="goal-current-badge" class="rounded-full bg-slate-800 px-3 py-1 text-xs font-bold text-slate-200">Cartera hoy: $0,00</span>
      </div>

      <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div class="lg:col-span-5 rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-extrabold uppercase tracking-wider text-slate-300">1. Tu Meta Financiera</span>
            <div class="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-[11px] font-bold">
              <button type="button" data-goal-curr="USD" class="rounded-md bg-indigo-500 px-2.5 py-1 text-white">USD ($)</button>
              <button type="button" data-goal-curr="BS" class="rounded-md px-2.5 py-1 text-slate-400 hover:text-white">Bolívares (Bs.)</button>
            </div>
          </div>
          <div class="relative">
            <span id="goal-curr-prefix" class="absolute inset-y-0 left-3 flex items-center text-sm font-extrabold text-slate-400">$</span>
            <input id="goal-target-amount" type="number" min="1" step="any" value="10000" class="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-9 pr-3 text-base font-extrabold text-white focus:border-indigo-500 focus:outline-none" />
          </div>
          <div id="goal-equiv-line" class="text-[11px] text-slate-400">Equivale a tasa hoy: Bs. 0,00</div>
        </div>

        <div class="lg:col-span-7 rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-extrabold uppercase tracking-wider text-slate-300">2. Tiempo a Mantener la Cartera</span>
            <div class="flex items-center gap-2">
              <input id="goal-months-input" type="number" min="1" max="360" step="1" value="60" class="w-20 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-right text-xs font-extrabold text-indigo-300 focus:border-indigo-500 focus:outline-none" />
              <span id="goal-months-badge" class="rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-extrabold text-indigo-300">60 meses (5 años)</span>
            </div>
          </div>
          <input id="goal-months-slider" type="range" min="1" max="240" step="1" value="60" class="w-full accent-indigo-500 cursor-pointer" />
          <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div class="flex flex-wrap gap-1.5">
              <button type="button" data-goal-m="6" class="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:border-indigo-400">6 meses</button>
              <button type="button" data-goal-m="12" class="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:border-indigo-400">1 año</button>
              <button type="button" data-goal-m="36" class="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:border-indigo-400">3 años</button>
              <button type="button" data-goal-m="60" class="rounded-lg border border-indigo-500 bg-indigo-500/20 px-2.5 py-1 text-[11px] font-bold text-indigo-200">5 años</button>
              <button type="button" data-goal-m="120" class="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:border-indigo-400">10 años</button>
              <button type="button" data-goal-m="180" class="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:border-indigo-400">15 años</button>
              <button type="button" data-goal-m="240" class="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:border-indigo-400">20 años</button>
            </div>
            <label class="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-300">
              <input id="goal-deduct-exit" type="checkbox" checked class="h-3.5 w-3.5 accent-indigo-500" />
              <span>Descontar 5,74% al vender</span>
            </label>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div class="lg:col-span-5 rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-extrabold uppercase tracking-wider text-slate-300">3. Aportes Periódicos</span>
            <div class="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-[11px] font-bold">
              <button type="button" data-goal-freq="MONTHLY" class="rounded-md bg-[#10B981] px-2.5 py-1 text-emerald-950">Mensual</button>
              <button type="button" data-goal-freq="ANNUAL" class="rounded-md px-2.5 py-1 text-slate-400 hover:text-white">Anual</button>
            </div>
          </div>
          <input id="goal-contrib-amount" type="number" min="0" step="any" value="100" placeholder="Aporte periódico" class="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-extrabold text-white focus:border-[#10B981] focus:outline-none" />
          <div class="grid grid-cols-3 gap-2 pt-1 text-[11px]">
            <div>
              <label class="block text-slate-400">Bajista (%/año)</label>
              <input id="goal-rate-bear" type="number" step="1" value="8" class="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs font-bold text-rose-300" />
            </div>
            <div>
              <label class="block text-slate-400">Moderado (%/año)</label>
              <input id="goal-rate-mod" type="number" step="1" value="22" class="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs font-bold text-sky-300" />
            </div>
            <div>
              <label class="block text-slate-400">Alcista (%/año)</label>
              <input id="goal-rate-bull" type="number" step="1" value="45" class="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs font-bold text-[#10B981]" />
            </div>
          </div>
          <div id="goal-verdict-box" class="rounded-xl border border-slate-800 bg-slate-950/75 p-3 text-xs text-slate-200 space-y-1"></div>
        </div>

        <div class="lg:col-span-7 rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-xs font-bold uppercase tracking-wider text-slate-300">Proyección de Meta por Escenario</h3>
            <div id="goal-scenarios-kpis" class="flex flex-wrap gap-2 text-[11px] font-bold"></div>
          </div>
          <div class="relative h-64">
            <canvas id="chart-goal-sim"></canvas>
          </div>
        </div>
      </div>
    `;

    tab.appendChild(card);

    card.querySelectorAll('[data-goal-curr]').forEach((btn) => {
      btn.addEventListener('click', () => {
        goalCurrency = btn.dataset.goalCurr;
        card.querySelectorAll('[data-goal-curr]').forEach((b) => {
          b.className = b.dataset.goalCurr === goalCurrency
            ? 'rounded-md bg-indigo-500 px-2.5 py-1 text-white'
            : 'rounded-md px-2.5 py-1 text-slate-400 hover:text-white';
        });
        const pref = document.getElementById('goal-curr-prefix');
        if (pref) pref.textContent = goalCurrency === 'USD' ? '$' : 'Bs.';
        renderGoalSimulator();
      });
    });

    card.querySelectorAll('[data-goal-freq]').forEach((btn) => {
      btn.addEventListener('click', () => {
        goalFreq = btn.dataset.goalFreq;
        card.querySelectorAll('[data-goal-freq]').forEach((b) => {
          b.className = b.dataset.goalFreq === goalFreq
            ? 'rounded-md bg-[#10B981] px-2.5 py-1 text-emerald-950'
            : 'rounded-md px-2.5 py-1 text-slate-400 hover:text-white';
        });
        renderGoalSimulator();
      });
    });

    const syncMonthsUI = (m) => {
      const clamped = Math.max(1, Math.min(360, Math.round(Number(m) || 60)));
      const inp = document.getElementById('goal-months-input');
      const sl = document.getElementById('goal-months-slider');
      const badge = document.getElementById('goal-months-badge');
      if (inp) inp.value = clamped;
      if (sl) sl.value = String(Math.min(240, clamped));
      if (badge) {
        const yrs = (clamped / 12).toFixed(clamped % 12 === 0 ? 0 : 1);
        badge.textContent = `${clamped} meses (${yrs} ${Number(yrs) === 1 ? 'año' : 'años'})`;
      }
      card.querySelectorAll('[data-goal-m]').forEach((b) => {
        b.className = Number(b.dataset.goalM) === clamped
          ? 'rounded-lg border border-indigo-500 bg-indigo-500/20 px-2.5 py-1 text-[11px] font-bold text-indigo-200'
          : 'rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:border-indigo-400';
      });
      renderGoalSimulator();
    };

    document.getElementById('goal-months-slider')?.addEventListener('input', (e) => syncMonthsUI(e.target.value));
    document.getElementById('goal-months-input')?.addEventListener('input', (e) => syncMonthsUI(e.target.value));
    card.querySelectorAll('[data-goal-m]').forEach((btn) => {
      btn.addEventListener('click', () => syncMonthsUI(btn.dataset.goalM));
    });

    ['goal-target-amount', 'goal-contrib-amount', 'goal-rate-bear', 'goal-rate-mod', 'goal-rate-bull', 'goal-deduct-exit'].forEach((id) => {
      document.getElementById(id)?.addEventListener('input', renderGoalSimulator);
      document.getElementById(id)?.addEventListener('change', renderGoalSimulator);
    });
  }

  function simulatePath(startVal, contrib, months, annualPct, freq, deductExit) {
    const rMonthly = Math.pow(1 + annualPct / 100, 1 / 12) - 1;
    let bal = startVal;
    const pts = [bal];
    for (let m = 1; m <= months; m++) {
      bal = bal * (1 + rMonthly);
      if (freq === 'MONTHLY') {
        bal += contrib;
      } else if (freq === 'ANNUAL' && m % 12 === 0) {
        bal += contrib;
      }
      const net = deductExit ? bal * (1 - 0.0574) : bal;
      pts.push(Number(net.toFixed(2)));
    }
    return pts;
  }

  function renderGoalSimulator() {
    ensureGoalSection();
    if (typeof computePortfolio !== 'function') return;
    const data = computePortfolio();
    const par = Math.max(1, Number(state.macro?.parallel || 1));
    const bcv = Math.max(1, Number(state.macro?.bcv || 1));
    const deductExit = Boolean(document.getElementById('goal-deduct-exit')?.checked);

    const rawStart = goalCurrency === 'USD' ? data.totalUsdParallel : data.totalCurrentBs;
    const startNet = deductExit ? rawStart * (1 - 0.0574) : rawStart;

    const curBadge = document.getElementById('goal-current-badge');
    if (curBadge) {
      curBadge.textContent = goalCurrency === 'USD'
        ? `Cartera hoy (neta): $${fmtNum(startNet, 2)} Par.`
        : `Cartera hoy (neta): Bs. ${fmtNum(startNet, 2)}`;
    }

    const target = Math.max(1, Number(document.getElementById('goal-target-amount')?.value || 10000));
    const months = Math.max(1, Math.min(360, Math.round(Number(document.getElementById('goal-months-input')?.value || 60))));
    const contrib = Math.max(0, Number(document.getElementById('goal-contrib-amount')?.value || 0));
    const rBear = Number(document.getElementById('goal-rate-bear')?.value ?? 8);
    const rMod = Number(document.getElementById('goal-rate-mod')?.value ?? 22);
    const rBull = Number(document.getElementById('goal-rate-bull')?.value ?? 45);

    const eqEl = document.getElementById('goal-equiv-line');
    if (eqEl) {
      eqEl.textContent = goalCurrency === 'USD'
        ? `Equivale a tasa hoy a Bs. ${fmtNum(target * par, 2)} (Par.) · $${fmtNum((target * par) / bcv, 2)} BCV`
        : `Equivale a tasa hoy a $${fmtNum(target / par, 2)} (Par.) · $${fmtNum(target / bcv, 2)} BCV`;
    }

    const bearPts = simulatePath(rawStart, contrib, months, rBear, goalFreq, deductExit);
    const modPts = simulatePath(rawStart, contrib, months, rMod, goalFreq, deductExit);
    const bullPts = simulatePath(rawStart, contrib, months, rBull, goalFreq, deductExit);

    const endBear = bearPts[bearPts.length - 1] || 0;
    const endMod = modPts[modPts.length - 1] || 0;
    const endBull = bullPts[bullPts.length - 1] || 0;
    const prefix = goalCurrency === 'USD' ? '$' : 'Bs. ';

    const kpiBox = document.getElementById('goal-scenarios-kpis');
    if (kpiBox) {
      kpiBox.innerHTML = `
        <span class="rounded bg-rose-500/15 px-2 py-0.5 text-rose-300">Bajista: ${prefix}${fmtNum(endBear, 2)}</span>
        <span class="rounded bg-sky-500/15 px-2 py-0.5 text-sky-300">Moderado: ${prefix}${fmtNum(endMod, 2)}</span>
        <span class="rounded bg-emerald-500/15 px-2 py-0.5 text-[#10B981]">Alcista: ${prefix}${fmtNum(endBull, 2)}</span>
      `;
    }

    const verdict = document.getElementById('goal-verdict-box');
    if (verdict) {
      const pctReached = Math.min(999, (endMod / target) * 100);
      verdict.innerHTML = endMod >= target
        ? `<strong class="text-[#10B981]">¡Meta alcanzada en escenario moderado!</strong> Proyectas <strong>${prefix}${fmtNum(endMod, 2)}</strong> (${fmtNum(pctReached, 1)}% de tu meta) en ${months} meses.`
        : `En escenario moderado alcanzarías <strong>${prefix}${fmtNum(endMod, 2)}</strong> (${fmtNum(pctReached, 1)}% de tu meta de ${prefix}${fmtNum(target, 2)}). Puedes aumentar el plazo en meses o el aporte periódico.`;
    }

    const ctx = document.getElementById('chart-goal-sim');
    if (!ctx || typeof Chart === 'undefined') return;
    if (goalChart) goalChart.destroy();
    const step = Math.max(1, Math.ceil(months / 24));
    const labels = [];
    const sBear = [];
    const sMod = [];
    const sBull = [];
    const sGoal = [];
    for (let m = 0; m <= months; m += step) {
      labels.push(m === 0 ? 'Hoy' : `Mes ${m}`);
      sBear.push(bearPts[m]);
      sMod.push(modPts[m]);
      sBull.push(bullPts[m]);
      sGoal.push(target);
    }
    if ((months % step) !== 0) {
      labels.push(`Mes ${months}`);
      sBear.push(endBear);
      sMod.push(endMod);
      sBull.push(endBull);
      sGoal.push(target);
    }

    const light = typeof isLightTheme === 'function' && isLightTheme();
    goalChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label: 'Meta Objetivo', data: sGoal, borderColor: '#A855F7', borderDash: [6, 4], pointRadius: 0, borderWidth: 1.8 },
          { label: `Alcista (${rBull}%)`, data: sBull, borderColor: '#10B981', backgroundColor: 'rgba(16,185,129,0.08)', fill: true, tension: 0.3, borderWidth: 2 },
          { label: `Moderado (${rMod}%)`, data: sMod, borderColor: '#38BDF8', tension: 0.3, borderWidth: 2.2 },
          { label: `Bajista (${rBear}%)`, data: sBear, borderColor: '#F43F5E', tension: 0.3, borderWidth: 1.8 }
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
              label: (c) => `${c.dataset.label}: ${prefix}${fmtNum(c.parsed.y, 2)}`
            }
          }
        },
        scales: {
          x: { ticks: { color: light ? '#475569' : '#94A3B8', font: { size: 10 } }, grid: { color: 'rgba(148,163,184,0.06)' } },
          y: { ticks: { color: light ? '#475569' : '#94A3B8', font: { size: 10 }, callback: (v) => `${prefix}${fmtNum(v, 0)}` }, grid: { color: 'rgba(148,163,184,0.06)' } }
        }
      }
    });
  }

  window.renderGoalSimulator = renderGoalSimulator;
})();
