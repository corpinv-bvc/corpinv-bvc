/*
 * Archivo: pbvc_simulators.js
 * Versión: v2.0.1 (2027-01-01)
 * Módulo: Simuladores (Monte Carlo, Meta de Cartera, Backtesting real con comisiones BVC, Alarma Calendario)
 * Cambios v2.0.1:
 *  - Sharpe real consistente con modo ajustado por inflación (fórmula de Fisher) y guarda vol === 0
 *  - Etiqueta "Cartera hoy (bruto)" en Meta de Cartera + comisión de venta dinámica por Casa de Bolsa
 *  - Backtesting real con comisiones BVC (compra/venta) en cada cruce, filtro RSI(14) real en SMA20/50 + RSI y conteo de operaciones
 *  - Estilo limpio TradingView en todas las gráficas (pointRadius: 0, hover interactivo, sin cuadrícula vertical, soporte claro/oscuro)
 */

/* Motor de Simulación Estadística Avanzada (inflación, dividendos, P10/P25/P50/P75/P90, Sharpe real y VaR 95%) */
window.runStatSimulation = function () {
  var readNum = function (id, defVal) {
    var el = document.getElementById(id);
    if (!el) return defVal;
    var raw = String(el.value).trim();
    if (raw === '' || raw === '-' || raw === '+') return defVal;
    var n = Number(raw);
    return isFinite(n) ? n : defVal;
  };
  var yrs = Math.max(1, Math.min(30, readNum('mc-years', 10)));
  var lblYr = document.getElementById('mc-yr-lbl'); if (lblYr) lblYr.textContent = yrs;
  var contrib = Math.max(0, readNum('mc-contrib', 0));
  var growth = readNum('mc-growth', 0) / 100;
  var goal = Math.max(0, readNum('mc-goal', 0));
  var infl = Math.max(0, readNum('mc-infl', 0)) / 100;
  var ret = readNum('mc-ret', 0) / 100;
  var divY = Math.max(0, readNum('mc-div', 0)) / 100;
  var vol = Math.max(0, readNum('mc-vol', 0)) / 100;
  var realMode = Boolean(document.getElementById('mc-real')?.checked);

  var activeW = (typeof WALLETS !== 'undefined' && typeof activeWallet !== 'undefined') ? WALLETS[activeWallet] : null;
  var startUsd = (activeW && (Number(activeW.valUsd) > 0 || Number(activeW.usd) > 0))
    ? Number(activeW.valUsd || activeW.usd)
    : 2400;

  var effNomRet = ret + divY;
  var muReal = (1 + effNomRet) / (1 + infl) - 1;
  var mu = realMode ? muReal : effNomRet;
  var N = 800; // simulaciones internas
  var byYear = [];
  for (var y = 0; y <= yrs; y++) byYear.push([]);

  function randn() {
    var u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  var hitsGoal = 0, beatsInfl = 0;
  var totalContributedNom = startUsd;
  var totalContributedReal = startUsd;
  for (var yy = 0; yy < yrs; yy++) {
    var cYr = contrib * 12 * Math.pow(1 + growth, yy);
    totalContributedNom += cYr;
    totalContributedReal += cYr / Math.pow(1 + infl, yy + 1);
  }
  var baseContrib = realMode ? totalContributedReal : totalContributedNom;

  for (var s = 0; s < N; s++) {
    var val = startUsd;
    byYear[0].push(val);
    var cAnnual = contrib * 12;
    for (var step = 1; step <= yrs; step++) {
      var drift = mu - 0.5 * vol * vol;
      var cStep = realMode ? (cAnnual / Math.pow(1 + infl, step)) : cAnnual;
      val = val * Math.exp(drift + vol * randn()) + cStep;
      if (val < 0) val = 0;
      byYear[step].push(val);
      cAnnual *= (1 + growth);
    }
    if (val >= goal) hitsGoal++;
    if (realMode ? val >= totalContributedReal : val >= totalContributedNom * Math.pow(1 + infl, yrs)) beatsInfl++;
  }

  function q(arr, p) {
    var sArr = arr.slice().sort(function (a, b) { return a - b; });
    return sArr[Math.min(sArr.length - 1, Math.max(0, Math.floor(p * sArr.length)))] || 0;
  }

  var labels = [], p10 = [], p25 = [], p50 = [], p75 = [], p90 = [];
  for (var k = 0; k <= yrs; k++) {
    labels.push('Año ' + k);
    p10.push(+q(byYear[k], 0.10).toFixed(0));
    p25.push(+q(byYear[k], 0.25).toFixed(0));
    p50.push(+q(byYear[k], 0.50).toFixed(0));
    p75.push(+q(byYear[k], 0.75).toFixed(0));
    p90.push(+q(byYear[k], 0.90).toFixed(0));
  }

  var finals = byYear[yrs];
  var f10 = q(finals, 0.10), f25 = q(finals, 0.25), f50 = q(finals, 0.50), f75 = q(finals, 0.75), f90 = q(finals, 0.90), f05 = q(finals, 0.05);
  var inflFactor = Math.pow(1 + infl, yrs);
  var nomMed = realMode ? f50 * inflFactor : f50;
  var realMed = realMode ? f50 : f50 / inflFactor;

  // Sharpe consistente: en modo real usa retorno real (Fisher) sobre tasa libre de riesgo real (~1.5%); en modo nominal usa rf = 4%
  var rfNom = 0.04;
  var rfReal = (1 + rfNom) / (1 + 0.025) - 1;
  var sharpe = vol > 0 ? (realMode ? ((muReal - rfReal) / vol) : ((effNomRet - rfNom) / vol)) : 0;
  if (!isFinite(sharpe)) sharpe = 0;
  var var95Loss = Math.max(0, baseContrib - f05);

  var setTxt = function (id, txt) { var el = document.getElementById(id); if (el) el.textContent = txt; };
  setTxt('mc-p10', '$' + Math.round(f10).toLocaleString('en-US'));
  setTxt('mc-p25', '$' + Math.round(f25).toLocaleString('en-US'));
  setTxt('mc-p50', '$' + Math.round(f50).toLocaleString('en-US'));
  setTxt('mc-p75', '$' + Math.round(f75).toLocaleString('en-US'));
  setTxt('mc-p90', '$' + Math.round(f90).toLocaleString('en-US'));
  setTxt('mc-prob', ((hitsGoal / N) * 100).toFixed(1) + '%');
  setTxt('mc-beat-infl', ((beatsInfl / N) * 100).toFixed(1) + '%');
  setTxt('mc-real-vs-nom', '$' + Math.round(realMed).toLocaleString('en-US') + ' real / $' + Math.round(nomMed).toLocaleString('en-US') + ' nom.');
  setTxt('mc-sharpe', sharpe.toFixed(2));
  setTxt('mc-var95', var95Loss > 0 ? '-$' + Math.round(var95Loss).toLocaleString('en-US') : 'Sin pérdida vs. aporte');

  var conc = document.getElementById('mc-conclusion');
  if (conc) {
    var contribDesc = realMode
      ? ('aportes acumulados en valor real de hoy de <strong>$' + Math.round(totalContributedReal).toLocaleString('en-US') + '</strong> ($' + Math.round(totalContributedNom).toLocaleString('en-US') + ' nominales)')
      : ('aportes acumulados nominales de <strong>$' + Math.round(totalContributedNom).toLocaleString('en-US') + '</strong>');
    conc.innerHTML = '<div class="font-extrabold text-emerald-400">Conclusión Estadística (' + yrs + ' años · ' + (realMode ? 'ajustado por inflación ' + (infl * 100).toFixed(1) + '%/año' : 'valores nominales') + ')</div>' +
      '<p>Con un capital inicial de <strong>$' + Math.round(startUsd).toLocaleString('en-US') + '</strong> y ' + contribDesc + ', la mediana esperada (P50) es <strong>$' + Math.round(f50).toLocaleString('en-US') + '</strong> (rango intercuartil P25–P75: $' + Math.round(f25).toLocaleString('en-US') + ' a $' + Math.round(f75).toLocaleString('en-US') + '). La probabilidad de superar la inflación es de <strong>' + ((beatsInfl / N) * 100).toFixed(1) + '%</strong> y de alcanzar tu meta ($' + Math.round(goal).toLocaleString('en-US') + ') es de <strong>' + ((hitsGoal / N) * 100).toFixed(1) + '%</strong>.</p>';
  }

  var cv = document.getElementById('chart-mc');
  if (cv && window.Chart) {
    if (typeof charts !== 'undefined' && charts.mc) { try { charts.mc.destroy(); } catch (_) {} }
    var isLight = document.body && document.body.classList.contains('theme-light');
    var tc = isLight ? '#52637A' : '#94A3B8';
    var gc = isLight ? 'rgba(16,35,63,0.08)' : 'rgba(148,163,184,0.10)';
    var hoverBorder = isLight ? '#FFFFFF' : '#0F172A';
    charts.mc = new Chart(cv.getContext('2d'), {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          { label: 'Optimista (P90)', data: p90, borderColor: '#C89B4F', borderDash: [4, 3], tension: 0.25, pointRadius: 0, pointHoverRadius: 5, pointHoverBorderWidth: 2, pointHoverBorderColor: hoverBorder, pointHoverBackgroundColor: '#C89B4F', pointHitRadius: 18 },
          { label: 'Favorable (P75)', data: p75, borderColor: '#38BDF8', tension: 0.25, pointRadius: 0, pointHoverRadius: 5, pointHoverBorderWidth: 2, pointHoverBorderColor: hoverBorder, pointHoverBackgroundColor: '#38BDF8', pointHitRadius: 18 },
          { label: 'Mediana (P50)', data: p50, borderColor: '#10B981', borderWidth: 2.5, tension: 0.25, pointRadius: 0, pointHoverRadius: 5, pointHoverBorderWidth: 2, pointHoverBorderColor: hoverBorder, pointHoverBackgroundColor: '#10B981', pointHitRadius: 18 },
          { label: 'Conservador (P25)', data: p25, borderColor: '#F59E0B', tension: 0.25, pointRadius: 0, pointHoverRadius: 5, pointHoverBorderWidth: 2, pointHoverBorderColor: hoverBorder, pointHoverBackgroundColor: '#F59E0B', pointHitRadius: 18 },
          { label: 'Pesimista (P10)', data: p10, borderColor: '#F43F5E', borderDash: [4, 3], tension: 0.25, pointRadius: 0, pointHoverRadius: 5, pointHoverBorderWidth: 2, pointHoverBorderColor: hoverBorder, pointHoverBackgroundColor: '#F43F5E', pointHitRadius: 18 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { labels: { color: tc, boxWidth: 10, font: { size: 10 } } },
          tooltip: { enabled: true, mode: 'index', intersect: false }
        },
        scales: {
          x: { ticks: { color: tc }, grid: { display: false }, border: { display: false } },
          y: { ticks: { color: tc }, grid: { color: gc, drawBorder: false }, border: { display: false } }
        }
      }
    });
  }
};
window.runMonteCarlo = window.runStatSimulation;

/* Motores interactivos en vivo: Simulador de Meta de Cartera + Backtesting + Alarma de Calendario */
(function () {
  var GOAL_YEARS = 5;

  window.setGoalYears = function (yrs) {
    GOAL_YEARS = Number(yrs) || 5;
    document.querySelectorAll('#goal-years-btns button[data-goal-years]').forEach(function (b) {
      var active = Number(b.getAttribute('data-goal-years')) === GOAL_YEARS;
      b.className = active
        ? 'rounded px-2 py-1 bg-sky-500/20 text-sky-400 border border-sky-400/50 transition'
        : 'card rounded px-2 py-1 hover:border-amber-400 transition';
    });
    window.updateGoalSim();
  };

  window.updateGoalSim = function () {
    var target = Math.max(100, Number(document.getElementById('goal-target')?.value) || 10000);
    var monthly = Math.max(0, Number(document.getElementById('goal-monthly')?.value) || 0);
    var applyFee = Boolean(document.getElementById('goal-sell-fee')?.checked);
    var activeW = (typeof WALLETS !== 'undefined' && typeof activeWallet !== 'undefined') ? WALLETS[activeWallet] : null;
    var startUsd = (activeW && (Number(activeW.valUsd) > 0 || Number(activeW.usd) > 0))
      ? Number(activeW.valUsd || activeW.usd)
      : 2435.94;
    var ratePar = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 1);
    var sellFeeRate = (typeof window.pbvcGetSellFeePct === 'function' ? Number(window.pbvcGetSellFeePct() || 5.74) : 5.74) / 100;

    var wEl = document.getElementById('goal-wallet-net');
    if (wEl) wEl.textContent = 'Cartera hoy (bruto): $' + startUsd.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' Par.';
    var bsEl = document.getElementById('goal-bs-eq');
    if (bsEl) bsEl.textContent = 'Equivale a tasa hoy a Bs. ' + (target * ratePar).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' (Par.)';

    var feeMult = applyFee ? (1 - sellFeeRate) : 1;
    function projectSeries(annualRate) {
      var rM = Math.pow(1 + annualRate, 1 / 12) - 1;
      var pts = [Number((startUsd * feeMult).toFixed(2))];
      var v = startUsd;
      for (var y = 1; y <= GOAL_YEARS; y++) {
        for (var m = 0; m < 12; m++) v = v * (1 + rM) + monthly;
        pts.push(Number((v * feeMult).toFixed(2)));
      }
      return pts;
    }

    var labels = [];
    for (var i = 0; i <= GOAL_YEARS; i++) labels.push('Año ' + i);
    var sLow = projectSeries(0.08);
    var sMod = projectSeries(0.22);
    var sHigh = projectSeries(0.45);
    var sGoal = labels.map(function () { return target; });

    var endLow = sLow[sLow.length - 1];
    var endMod = sMod[sMod.length - 1];
    var endHigh = sHigh[sHigh.length - 1];
    var pctMod = (endMod / target) * 100;
    var reached = endMod >= target;

    var sumEl = document.getElementById('goal-summary');
    if (sumEl) {
      sumEl.style.borderLeftColor = reached ? '#10B981' : '#F59E0B';
      sumEl.innerHTML =
        '<strong>' + (reached ? '¡Meta alcanzada en escenario moderado!' : 'Falta impulso para alcanzar la meta en escenario moderado.') + '</strong> ' +
        'Proyectas <strong class="text-sky-400">$' + endMod.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</strong> ' +
        '(' + pctMod.toFixed(1) + '% de tu meta de $' + target.toLocaleString('es-VE') + ') en ' + (GOAL_YEARS * 12) + ' meses · ' +
        'Bajista: <strong class="text-rose-400">$' + endLow.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</strong> · ' +
        'Alcista: <strong class="text-emerald-400">$' + endHigh.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</strong>.';
    }

    var cv = document.getElementById('chart-goal-sim');
    if (cv && window.Chart) {
      if (typeof charts !== 'undefined' && charts.goalSim) { try { charts.goalSim.destroy(); } catch (_) {} }
      var isLight = document.body && document.body.classList.contains('theme-light');
      var tc = isLight ? '#52637A' : '#94A3B8';
      var gc = isLight ? 'rgba(16,35,63,0.08)' : 'rgba(148,163,184,0.10)';
      var hoverBorder = isLight ? '#FFFFFF' : '#0F172A';
      charts.goalSim = new Chart(cv.getContext('2d'), {
        type: 'line',
        data: {
          labels: labels,
          datasets: [
            { label: 'Alcista (45%/año)', data: sHigh, borderColor: '#10B981', tension: 0.25, pointRadius: 0, pointHoverRadius: 5, pointHoverBorderWidth: 2, pointHoverBorderColor: hoverBorder, pointHoverBackgroundColor: '#10B981', pointHitRadius: 18 },
            { label: 'Moderado (22%/año)', data: sMod, borderColor: '#38BDF8', borderWidth: 2.5, tension: 0.25, pointRadius: 0, pointHoverRadius: 5, pointHoverBorderWidth: 2, pointHoverBorderColor: hoverBorder, pointHoverBackgroundColor: '#38BDF8', pointHitRadius: 18 },
            { label: 'Bajista (8%/año)', data: sLow, borderColor: '#F43F5E', tension: 0.25, pointRadius: 0, pointHoverRadius: 5, pointHoverBorderWidth: 2, pointHoverBorderColor: hoverBorder, pointHoverBackgroundColor: '#F43F5E', pointHitRadius: 18 },
            { label: 'Tu Meta ($)', data: sGoal, borderColor: '#C89B4F', borderDash: [6, 4], pointRadius: 0, pointHoverRadius: 0, pointHitRadius: 0 }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { labels: { color: tc, boxWidth: 10, font: { size: 10 } } },
            tooltip: { enabled: true, mode: 'index', intersect: false }
          },
          scales: {
            x: { ticks: { color: tc }, grid: { display: false }, border: { display: false } },
            y: { ticks: { color: tc }, grid: { color: gc, drawBorder: false }, border: { display: false } }
          }
        }
      });
    }
  };

  var PBVC_BT_CACHE = {};
  window.updateBacktestSim = async function () {
    var tk = (document.getElementById('bt-ticker')?.value || 'BVCC').toUpperCase();
    var st = document.getElementById('bt-strategy')?.value || 'sma_rsi';
    var stratNames = {
      'sma_rsi': 'SMA20/50 + RSI',
      'macd': 'Cruce MACD',
      'bollinger': 'Bandas Bollinger'
    };
    var stratLabel = stratNames[st] || 'SMA20/50 + RSI';

    // 1. Obtener serie histórica real de public.price_history (hasta 2 años), con respaldo de history_20
    var series = PBVC_BT_CACHE[tk] || null;
    if (!series) {
      var url = (typeof SB_URL !== 'undefined' && SB_URL) || window.DEFAULT_SUPABASE_URL || '';
      var key = (typeof SB_KEY !== 'undefined' && SB_KEY) || window.DEFAULT_SUPABASE_ANON_KEY || '';
      if (url && key) {
        try {
          var res = await fetch(
            url + '/rest/v1/price_history?ticker=eq.' + encodeURIComponent(tk) + '&select=trade_date,close_bs&order=trade_date.asc&limit=600',
            { headers: window.pbvcSbReadHeaders(key) }
          );
          if (res && res.ok) {
            var rows = await res.json();
            if (Array.isArray(rows) && rows.length >= 5) {
              series = rows
                .map(function (r) { return { date: String(r.trade_date || '').slice(0, 10), px: Number(r.close_bs || 0) }; })
                .filter(function (p) { return p.date && p.px > 0; });
            }
          }
        } catch (_) {}
      }
      if (!series || series.length < 5) {
        var liveMap = window.PBVC_LIVE_BY_TK || (typeof LIVE_BY_TK !== 'undefined' ? LIVE_BY_TK : {}) || {};
        var liveRow = liveMap[tk] || {};
        var h20Raw = liveRow.history_20;
        if (typeof h20Raw === 'string') { try { h20Raw = JSON.parse(h20Raw); } catch (_) { h20Raw = []; } }
        if (Array.isArray(h20Raw) && h20Raw.length >= 3) {
          series = h20Raw.map(function (v, idx) {
            if (typeof v === 'number') return { date: 'S-' + (h20Raw.length - idx), px: v };
            return { date: String((v && v.date) || ('S-' + (h20Raw.length - idx))).slice(0, 10), px: Number((v && (v.close || v.price_bs || v.price)) || 0) };
          }).filter(function (p) { return p.px > 0; });
        }
      }
      if (series && series.length >= 3) PBVC_BT_CACHE[tk] = series;
    }

    var setTxt = function (id, txt) { var el = document.getElementById(id); if (el) el.textContent = txt; };
    var conc = document.getElementById('bt-conclusion');
    if (!series || series.length < 3) {
      setTxt('bt-ret-strat', '—');
      setTxt('bt-ret-bh', '—');
      setTxt('bt-dd', '—');
      setTxt('bt-sharpe', '—');
      if (conc) conc.innerHTML = '<strong>Sin histórico suficiente (' + tk + '):</strong> Aún no hay suficientes cierres diarios registrados en <code>price_history</code> para simular esta emisora.';
      return;
    }

    // 2. Simulación real día a día (base 100) en Bs. descontando comisiones reales BVC en cada operación
    var buyFeeRate = (typeof window.pbvcGetBuyFeePct === 'function' ? Number(window.pbvcGetBuyFeePct() || 4.74) : 4.74) / 100;
    var sellFeeRate = (typeof window.pbvcGetSellFeePct === 'function' ? Number(window.pbvcGetSellFeePct() || 5.74) : 5.74) / 100;
    var n = series.length;
    var p0 = series[0].px;
    var bhCurve = [];
    var stratCurve = [];
    // Ambos arrancan comprando en sesión 0 pagando comisión de entrada BVC
    var stratVal = 100 * (1 - buyFeeRate);
    var inPos = true;
    var numTrades = 1;
    var dailyStratRets = [];
    var peak = stratVal;
    var maxDd = 0;

    var smaAt = function (idx, win) {
      var sIdx = Math.max(0, idx - win + 1);
      var sum = 0;
      for (var k = sIdx; k <= idx; k++) sum += series[k].px;
      return sum / (idx - sIdx + 1);
    };
    var rsiAt = function (idx, period) {
      var start = Math.max(1, idx - period + 1);
      var gains = 0, losses = 0, cnt = 0;
      for (var k = start; k <= idx; k++) {
        var chg = series[k].px - series[k - 1].px;
        if (chg > 0) gains += chg;
        else losses += Math.abs(chg);
        cnt++;
      }
      if (!cnt) return 50;
      if (losses === 0) return gains > 0 ? 100 : 50;
      var rs = (gains / cnt) / (losses / cnt);
      return 100 - (100 / (1 + rs));
    };

    var emaFast = series[0].px;
    var emaSlow = series[0].px;

    for (var i = 0; i < n; i++) {
      var cur = series[i].px;
      var bhVal = (cur / p0) * 100 * (1 - buyFeeRate);
      bhCurve.push(Number(bhVal.toFixed(2)));
      if (i > 0) {
        var prev = series[i - 1].px;
        var r = prev > 0 ? ((cur - prev) / prev) : 0;
        // Evitar distorsión por splits/errores extremos (>80% en un día)
        if (Math.abs(r) > 0.8) r = 0;
        var effR = inPos ? r : 0;
        stratVal = stratVal * (1 + effR);
        dailyStratRets.push(effR);
        if (stratVal > peak) peak = stratVal;
        var ddCur = peak > 0 ? ((stratVal - peak) / peak) * 100 : 0;
        if (ddCur < maxDd) maxDd = ddCur;
      }
      stratCurve.push(Number(stratVal.toFixed(2)));

      // Actualizar señal técnica para la sesión siguiente y cobrar comisión BVC real en cada cambio de posición
      var nextInPos = inPos;
      emaFast = emaFast * (1 - 2 / 13) + cur * (2 / 13);
      emaSlow = emaSlow * (1 - 2 / 27) + cur * (2 / 27);
      if (st === 'macd') {
        nextInPos = emaFast >= emaSlow;
      } else if (st === 'bollinger') {
        var wB = Math.min(20, i + 1);
        var meanB = smaAt(i, wB);
        var varSum = 0;
        for (var b = Math.max(0, i - wB + 1); b <= i; b++) varSum += Math.pow(series[b].px - meanB, 2);
        var sd = Math.sqrt(varSum / wB);
        if (cur <= meanB - 1.2 * sd) nextInPos = true;
        else if (cur >= meanB + 1.8 * sd) nextInPos = false;
      } else {
        var shortW = n >= 50 ? 20 : Math.max(3, Math.floor(n / 4));
        var longW = n >= 50 ? 50 : Math.max(6, Math.floor(n / 2));
        var rsi14 = rsiAt(i, 14);
        var trendUp = smaAt(i, shortW) >= smaAt(i, longW);
        if (trendUp && rsi14 < 75) nextInPos = true;
        else if (!trendUp || rsi14 >= 82) nextInPos = false;
      }

      if (i < n - 1 && nextInPos !== inPos) {
        if (nextInPos) stratVal *= (1 - buyFeeRate);
        else stratVal *= (1 - sellFeeRate);
        numTrades++;
        inPos = nextInPos;
      }
    }

    var retStrat = stratCurve[n - 1] - 100;
    var retBh = bhCurve[n - 1] - 100;
    var diff = retStrat - retBh;
    var avgR = dailyStratRets.length ? (dailyStratRets.reduce(function (a, b) { return a + b; }, 0) / dailyStratRets.length) : 0;
    var stdR = dailyStratRets.length > 1 ? Math.sqrt(dailyStratRets.reduce(function (a, b) { return a + Math.pow(b - avgR, 2); }, 0) / (dailyStratRets.length - 1)) : 0;
    var sharpe = stdR > 0 ? ((avgR / stdR) * Math.sqrt(252)) : 0;
    if (!Number.isFinite(sharpe)) sharpe = 0;

    setTxt('bt-ret-strat', (retStrat >= 0 ? '+' : '') + retStrat.toFixed(1).replace('.', ',') + '%');
    setTxt('bt-ret-bh', (retBh >= 0 ? '+' : '') + retBh.toFixed(1).replace('.', ',') + '%');
    setTxt('bt-dd', maxDd.toFixed(1).replace('.', ',') + '%');
    setTxt('bt-sharpe', sharpe.toFixed(2).replace('.', ','));

    if (conc) {
      conc.innerHTML = '<strong>Lectura real en Bs. neto de comisiones BVC (' + tk + ' · ' + n + ' sesiones desde ' + series[0].date + '):</strong> ' +
        'La regla <strong>' + stratLabel + '</strong> ejecutó <strong>' + numTrades + ' operaciones</strong> (comisión ' + (buyFeeRate * 100).toFixed(2).replace('.', ',') + '% compra / ' + (sellFeeRate * 100).toFixed(2).replace('.', ',') + '% venta) y obtuvo <strong>' +
        (diff >= 0 ? '+' : '') + diff.toFixed(1).replace('.', ',') + ' puntos</strong> frente a Comprar y Mantener, con un drawdown máximo de <strong>' +
        maxDd.toFixed(1).replace('.', ',') + '%</strong> y Ratio Sharpe nominal anualizado de <strong>' + sharpe.toFixed(2).replace('.', ',') + '</strong>.';
    }

    var labels = series.map(function (p) { return p.date.length === 10 ? p.date.slice(2) : p.date; });
    var cv = document.getElementById('chart-backtest');
    if (cv && window.Chart) {
      if (typeof charts !== 'undefined' && charts.bt) { try { charts.bt.destroy(); } catch (_) {} }
      var isLight = document.body && document.body.classList.contains('theme-light');
      var tc = isLight ? '#52637A' : '#94A3B8';
      var gc = isLight ? 'rgba(16,35,63,0.08)' : 'rgba(148,163,184,0.10)';
      var hoverBorder = isLight ? '#FFFFFF' : '#0F172A';
      charts.bt = new Chart(cv.getContext('2d'), {
        type: 'line',
        data: {
          labels: labels,
          datasets: [
            { label: stratLabel + ' (' + tk + ' · neto BVC)', data: stratCurve, borderColor: '#10B981', backgroundColor: 'rgba(16,185,129,0.12)', fill: true, tension: 0.25, pointRadius: 0, pointHoverRadius: 5, pointHoverBorderWidth: 2, pointHoverBorderColor: hoverBorder, pointHoverBackgroundColor: '#10B981', pointHitRadius: 18 },
            { label: 'Comprar y Mantener (' + tk + ')', data: bhCurve, borderColor: '#94A3B8', borderDash: [5, 5], tension: 0.25, pointRadius: 0, pointHoverRadius: 5, pointHoverBorderWidth: 2, pointHoverBorderColor: hoverBorder, pointHoverBackgroundColor: '#94A3B8', pointHitRadius: 18 }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { labels: { color: tc, boxWidth: 10, font: { size: 10 } } },
            tooltip: { enabled: true, mode: 'index', intersect: false }
          },
          scales: {
            x: { ticks: { color: tc, maxTicksLimit: 8, font: { size: 9 } }, grid: { display: false }, border: { display: false } },
            y: { ticks: { color: tc, font: { size: 10 }, callback: function (v) { return 'Base ' + v; } }, grid: { color: gc, drawBorder: false }, border: { display: false } }
          }
        }
      });
    }
  };

  // Asegura calendario desbloqueado desde el primer render y verificación de alarmas cada 30s
  setTimeout(function () {
    if (typeof window.renderInteractiveCalendar === 'function') window.renderInteractiveCalendar();
    window.updateGoalSim();
  }, 150);

  setInterval(function () {
    try {
      if (typeof pushOn !== 'undefined' && !pushOn) return;
      var raw = localStorage.getItem('pbvc_beta_cal_events_v1');
      if (!raw) return;
      var list = JSON.parse(raw);
      if (!Array.isArray(list)) return;
      var now = new Date();
      var k = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
      var hhmm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
      list.forEach(function (ev) {
        if (ev.key === k && ev.time === hhmm && !ev._fired) {
          ev._fired = true;
          if (typeof showToast === 'function') showToast('🔔 Alarma Calendario (' + hhmm + '): ' + ev.text);
        }
      });
    } catch (_) {}
  }, 30000);
})();