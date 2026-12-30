/*
 * Archivo: bvc-pro-analytics.js
 * Version: 2026-12-29 (v2.0.0)
 * Descripcion:
 *   Motor analitico EXCLUSIVO PRO aislado para PORTAFOLIO.BVC (modo oscuro y theme-light):
 *   1) Analisis de Accion Independiente (3 sub-pestanas: Resumen y Rango, Indicadores RSI/MACD + 11 filas, Lectura y Ficha Nivel 1).
 *   2) Simulacion Monte Carlo (500 escenarios con percentiles P10, P50, P90).
 *   3) Backtesting de Estrategias (Lump Sum vs DCA vs Rebalanceo).
 *   4) Duelo #3 Batalla Multi-Accion BVC (3 a 5 acciones base 100 con curva diaria no lineal).
 *   5) Gestor de 2da Cartera PRO en la misma cuenta sin alterar la estructura base de public.portfolios.
 *   Expone window.PBVCProAnalytics.
 */
(function () {
  var charts = {};

  function isProUser() {
    if (typeof window.isUserPro === 'function') return Boolean(window.isUserPro());
    if (window.state && window.state.isPro) return true;
    return false;
  }

  function destroyChart(key) {
    if (charts[key] && typeof charts[key].destroy === 'function') {
      try { charts[key].destroy(); } catch (_) {}
      delete charts[key];
    }
  }

  function getThemeColors() {
    var light = document.body.classList.contains('theme-light');
    return {
      text: light ? '#334155' : '#CBD5E1',
      grid: light ? 'rgba(148,163,184,0.22)' : 'rgba(148,163,184,0.12)',
      gold: '#D4A743',
      emerald: '#10B981',
      cyan: '#38BDF8',
      rose: '#F43F5E',
      violet: '#A855F7'
    };
  }

  // === 1. CALCULOS TECNICOS REALES (SMA, RSI14, MACD 6/13/5, BOLLINGER, ESTOCASTICO, WILLIAMS %R, CCI) ===
  function calcSMA(arr, period) {
    if (!arr.length) return [];
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      var start = Math.max(0, i - period + 1);
      var slice = arr.slice(start, i + 1);
      var sum = slice.reduce(function (a, b) { return a + b; }, 0);
      out.push(sum / slice.length);
    }
    return out;
  }

  function calcEMA(arr, period) {
    if (!arr.length) return [];
    var k = 2 / (period + 1);
    var out = [arr[0]];
    for (var i = 1; i < arr.length; i++) {
      out.push(arr[i] * k + out[i - 1] * (1 - k));
    }
    return out;
  }

  function calcRSI(arr, period) {
    period = period || 14;
    if (arr.length < 2) return arr.map(function () { return 50; });
    var out = [50];
    var gains = 0, losses = 0;
    for (var i = 1; i < arr.length; i++) {
      var diff = arr[i] - arr[i - 1];
      var g = diff > 0 ? diff : 0;
      var l = diff < 0 ? -diff : 0;
      if (i <= period) {
        gains += g;
        losses += l;
        var avgG = gains / i;
        var avgL = losses / i;
        out.push(avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL));
      } else {
        gains = (gains * (period - 1) + g) / period;
        losses = (losses * (period - 1) + l) / period;
        out.push(losses === 0 ? 100 : 100 - 100 / (1 + gains / losses));
      }
    }
    return out;
  }

  function computeTechnicalSnapshot(series) {
    var prices = (series || []).map(Number).filter(function (n) { return isFinite(n) && n > 0; });
    if (prices.length < 2) prices = [1, 1];
    var last = prices[prices.length - 1];
    var first = prices[0];
    var minP = Math.min.apply(null, prices);
    var maxP = Math.max.apply(null, prices);
    var avgP = prices.reduce(function (a, b) { return a + b; }, 0) / prices.length;

    var sma5Arr = calcSMA(prices, 5);
    var sma10Arr = calcSMA(prices, 10);
    var sma20Arr = calcSMA(prices, 20);
    var sma5 = sma5Arr[sma5Arr.length - 1];
    var sma10 = sma10Arr[sma10Arr.length - 1];
    var sma20 = sma20Arr[sma20Arr.length - 1];

    var rsiArr = calcRSI(prices, 14);
    var rsi = rsiArr[rsiArr.length - 1];

    var ema6 = calcEMA(prices, 6);
    var ema13 = calcEMA(prices, 13);
    var macdLine = ema6.map(function (v, i) { return v - ema13[i]; });
    var signalLine = calcEMA(macdLine, 5);
    var hist = macdLine.map(function (v, i) { return v - signalLine[i]; });

    // Bollinger (20, 2 sigma)
    var win = prices.slice(-20);
    var mean20 = win.reduce(function (a, b) { return a + b; }, 0) / win.length;
    var variance = win.reduce(function (a, b) { return a + Math.pow(b - mean20, 2); }, 0) / win.length;
    var std20 = Math.sqrt(variance);
    var bbSup = mean20 + 2 * std20;
    var bbInf = Math.max(0, mean20 - 2 * std20);
    var bbPctB = (bbSup - bbInf) > 0 ? ((last - bbInf) / (bbSup - bbInf)) * 100 : 50;
    var bbWidth = mean20 > 0 ? ((bbSup - bbInf) / mean20) * 100 : 0;

    // Estocastico (14, 3) y Williams %R (14)
    var win14 = prices.slice(-14);
    var hi14 = Math.max.apply(null, win14);
    var lo14 = Math.min.apply(null, win14);
    var stochK = (hi14 - lo14) > 0 ? ((last - lo14) / (hi14 - lo14)) * 100 : 50;
    var williamsR = (hi14 - lo14) > 0 ? ((hi14 - last) / (hi14 - lo14)) * -100 : -50;

    // CCI (14)
    var mean14 = win14.reduce(function (a, b) { return a + b; }, 0) / win14.length;
    var mad14 = win14.reduce(function (a, b) { return a + Math.abs(b - mean14); }, 0) / win14.length;
    var cci = mad14 > 0 ? (last - mean14) / (0.015 * mad14) : 0;

    var rows = [
      { name: 'RSI (14)', value: rsi.toFixed(1), signal: rsi > 70 ? 'Sobrecompra' : rsi < 30 ? 'Sobreventa' : rsi >= 50 ? 'Alcista' : 'Bajista', bias: rsi >= 50 && rsi <= 70 ? 'bull' : rsi > 70 || rsi < 50 ? 'bear' : 'neu' },
      { name: 'MACD (6/13/5)', value: macdLine[macdLine.length - 1].toFixed(3) + ' / Sig ' + signalLine[signalLine.length - 1].toFixed(3), signal: hist[hist.length - 1] >= 0 ? 'Alcista' : 'Bajista', bias: hist[hist.length - 1] >= 0 ? 'bull' : 'bear' },
      { name: 'SMA 5', value: 'Bs. ' + sma5.toFixed(2) + ' (' + (((last - sma5) / sma5) * 100).toFixed(1) + '%)', signal: last >= sma5 ? 'Precio sobre SMA' : 'Bajo SMA', bias: last >= sma5 ? 'bull' : 'bear' },
      { name: 'SMA 10', value: 'Bs. ' + sma10.toFixed(2) + ' (' + (((last - sma10) / sma10) * 100).toFixed(1) + '%)', signal: last >= sma10 ? 'Precio sobre SMA' : 'Bajo SMA', bias: last >= sma10 ? 'bull' : 'bear' },
      { name: 'SMA 20', value: 'Bs. ' + sma20.toFixed(2) + ' (' + (((last - sma20) / sma20) * 100).toFixed(1) + '%)', signal: last >= sma20 ? 'Tendencia alcista' : 'Tendencia bajista', bias: last >= sma20 ? 'bull' : 'bear' },
      { name: 'Bollinger (20, 2σ) Media', value: 'Bs. ' + mean20.toFixed(2), signal: 'Sup ' + bbSup.toFixed(2) + ' · Inf ' + bbInf.toFixed(2), bias: 'neu' },
      { name: 'Bollinger %B', value: bbPctB.toFixed(1) + '%', signal: bbPctB >= 85 ? 'Banda superior' : bbPctB <= 15 ? 'Banda inferior' : 'Zona media', bias: bbPctB >= 85 ? 'bear' : bbPctB <= 15 ? 'bull' : 'neu' },
      { name: 'Bollinger Ancho %', value: bbWidth.toFixed(2) + '%', signal: bbWidth >= 18 ? 'Alta' : bbWidth >= 8 ? 'Moderada' : 'Baja', bias: 'neu' },
      { name: 'Estocástico (14, 3)', value: '%K ' + stochK.toFixed(1), signal: stochK >= 80 ? 'Sobrecompra' : stochK <= 20 ? 'Sobreventa' : 'Equilibrado', bias: stochK >= 80 ? 'bear' : stochK <= 20 ? 'bull' : 'neu' },
      { name: 'Williams %R (14)', value: williamsR.toFixed(1), signal: williamsR >= -20 ? 'Sobrecompra' : williamsR <= -80 ? 'Sobreventa' : 'Neutro', bias: williamsR >= -20 ? 'bear' : williamsR <= -80 ? 'bull' : 'neu' },
      { name: 'CCI (14)', value: cci.toFixed(1), signal: cci >= 100 ? 'Impulso alcista' : cci <= -100 ? 'Impulso bajista' : 'Equilibrado', bias: cci >= 100 ? 'bull' : cci <= -100 ? 'bear' : 'neu' }
    ];

    var bull = rows.filter(function (r) { return r.bias === 'bull'; }).length;
    var bear = rows.filter(function (r) { return r.bias === 'bear'; }).length;
    var neu = rows.length - bull - bear;

    return {
      sessions: prices.length,
      first: first,
      last: last,
      varPct: first > 0 ? ((last - first) / first) * 100 : 0,
      min: minP,
      max: maxP,
      avg: avgP,
      prevClose: prices.length > 1 ? prices[prices.length - 2] : last,
      sma20Arr: sma20Arr,
      rsiArr: rsiArr,
      macdLine: macdLine,
      signalLine: signalLine,
      hist: hist,
      rows: rows,
      confluence: { bull: bull, bear: bear, neu: neu, label: bull > bear ? 'ALCISTA' : bear > bull ? 'BAJISTA' : 'NEUTRO' }
    };
  }

  // === 2. SIMULACION MONTE CARLO (500 ESCENARIOS - PRO) ===
  function runMonteCarlo(opts) {
    opts = opts || {};
    var initial = Math.max(1, Number(opts.initialUsd) || 1000);
    var months = Math.max(3, Math.min(60, Number(opts.months) || 12));
    var annualReturn = Number(opts.annualReturnPct !== undefined ? opts.annualReturnPct : 18) / 100;
    var annualVol = Math.max(0.05, Number(opts.annualVolPct !== undefined ? opts.annualVolPct : 28) / 100);
    var sims = Math.max(100, Math.min(1000, Number(opts.simulations) || 500));

    var dt = 1 / 12;
    var drift = (annualReturn - 0.5 * annualVol * annualVol) * dt;
    var volStep = annualVol * Math.sqrt(dt);

    // Box-Muller normal random
    function randn() {
      var u = 0, v = 0;
      while (u === 0) u = Math.random();
      while (v === 0) v = Math.random();
      return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
    }

    var pathsByMonth = [];
    for (var m = 0; m <= months; m++) pathsByMonth.push([]);

    var wins = 0;
    for (var s = 0; s < sims; s++) {
      var val = initial;
      pathsByMonth[0].push(val);
      for (var step = 1; step <= months; step++) {
        val = val * Math.exp(drift + volStep * randn());
        pathsByMonth[step].push(val);
      }
      if (val >= initial) wins++;
    }

    function pct(arr, p) {
      var sorted = arr.slice().sort(function (a, b) { return a - b; });
      var idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((p / 100) * sorted.length)));
      return Number(sorted[idx].toFixed(2));
    }

    var labels = [];
    var p10 = [], p50 = [], p90 = [];
    for (var k = 0; k <= months; k++) {
      labels.push('M' + k);
      p10.push(pct(pathsByMonth[k], 10));
      p50.push(pct(pathsByMonth[k], 50));
      p90.push(pct(pathsByMonth[k], 90));
    }

    return {
      simulations: sims,
      labels: labels,
      p10: p10,
      p50: p50,
      p90: p90,
      finalP10: p10[p10.length - 1],
      finalP50: p50[p50.length - 1],
      finalP90: p90[p90.length - 1],
      winProbabilityPct: Number(((wins / sims) * 100).toFixed(1))
    };
  }

  function renderMonteCarloChart(canvasId, result) {
    if (!window.Chart) return;
    var el = document.getElementById(canvasId);
    if (!el || !result) return;
    destroyChart(canvasId);
    var c = getThemeColors();
    charts[canvasId] = new window.Chart(el.getContext('2d'), {
      type: 'line',
      data: {
        labels: result.labels,
        datasets: [
          { label: 'Escenario Optimista (P90)', data: result.p90, borderColor: c.emerald, backgroundColor: 'rgba(16,185,129,0.08)', fill: '+1', tension: 0.35, pointRadius: 0 },
          { label: 'Mediana Esperada (P50)', data: result.p50, borderColor: c.gold, borderWidth: 2.5, fill: false, tension: 0.35, pointRadius: 2 },
          { label: 'Escenario Conservador (P10)', data: result.p10, borderColor: c.rose, backgroundColor: 'rgba(244,63,94,0.06)', fill: false, borderDash: [5, 4], tension: 0.35, pointRadius: 0 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: c.text, boxWidth: 12, font: { size: 11 } } } },
        scales: {
          x: { ticks: { color: c.text }, grid: { color: c.grid } },
          y: { ticks: { color: c.text }, grid: { color: c.grid } }
        }
      }
    });
  }

  // === 3. BACKTESTING DE ESTRATEGIAS (LUMP SUM vs DCA vs REBALANCEO - PRO) ===
  function runBacktest(priceSeries, totalCapitalUsd) {
    var prices = (priceSeries || []).map(Number).filter(function (n) { return isFinite(n) && n > 0; });
    if (prices.length < 3) prices = [100, 104, 101, 108, 115, 112, 121, 129, 126, 134, 142, 150];
    var cap = Math.max(100, Number(totalCapitalUsd) || 1200);
    var n = prices.length;

    // Estrategia 1: Compra Unica (Lump Sum)
    var lsShares = cap / prices[0];
    var lsCurve = prices.map(function (p) { return Number((lsShares * p).toFixed(2)); });

    // Estrategia 2: DCA periodico uniforme
    var stepCap = cap / n;
    var dcaShares = 0;
    var dcaCurve = [];
    for (var i = 0; i < n; i++) {
      dcaShares += stepCap / prices[i];
      var cashLeft = cap - stepCap * (i + 1);
      dcaCurve.push(Number((dcaShares * prices[i] + cashLeft).toFixed(2)));
    }

    // Estrategia 3: Rebalanceo tactico 70/30 con reserva liquida
    var eqVal = cap * 0.7;
    var cashVal = cap * 0.3;
    var rebCurve = [Number(cap.toFixed(2))];
    for (var j = 1; j < n; j++) {
      var ret = prices[j] / prices[j - 1];
      eqVal = eqVal * ret;
      var tot = eqVal + cashVal;
      if (j % 3 === 0) {
        eqVal = tot * 0.7;
        cashVal = tot * 0.3;
      }
      rebCurve.push(Number(tot.toFixed(2)));
    }

    function maxDrawdown(curve) {
      var peak = curve[0] || 1;
      var mdd = 0;
      for (var k = 0; k < curve.length; k++) {
        if (curve[k] > peak) peak = curve[k];
        var dd = ((peak - curve[k]) / peak) * 100;
        if (dd > mdd) mdd = dd;
      }
      return Number(mdd.toFixed(2));
    }

    return {
      labels: prices.map(function (_, idx) { return 'P' + (idx + 1); }),
      lumpSum: { curve: lsCurve, final: lsCurve[n - 1], returnPct: Number((((lsCurve[n - 1] - cap) / cap) * 100).toFixed(2)), maxDD: maxDrawdown(lsCurve) },
      dca: { curve: dcaCurve, final: dcaCurve[n - 1], returnPct: Number((((dcaCurve[n - 1] - cap) / cap) * 100).toFixed(2)), maxDD: maxDrawdown(dcaCurve) },
      rebalance: { curve: rebCurve, final: rebCurve[n - 1], returnPct: Number((((rebCurve[n - 1] - cap) / cap) * 100).toFixed(2)), maxDD: maxDrawdown(rebCurve) }
    };
  }

  // === 4. DUELO #3 MULTI-ACCION BVC (BASE 100 NO LINEAL - PRO) ===
  function renderMultiDuelChart(canvasId, seriesMap, labels) {
    if (!window.Chart) return;
    var el = document.getElementById(canvasId);
    if (!el || !seriesMap) return;
    destroyChart(canvasId);
    var c = getThemeColors();
    var palette = [c.emerald, c.gold, c.cyan, c.violet, c.rose];
    var tickers = Object.keys(seriesMap).slice(0, 5);
    var datasets = tickers.map(function (tk, idx) {
      var raw = seriesMap[tk] || [];
      var base = Number(raw[0]) || 1;
      var norm = raw.map(function (v) { return Number(((Number(v) / base) * 100).toFixed(2)); });
      return {
        label: tk,
        data: norm,
        borderColor: palette[idx % palette.length],
        borderWidth: 2.2,
        fill: false,
        tension: 0.25,
        pointRadius: 2
      };
    });

    charts[canvasId] = new window.Chart(el.getContext('2d'), {
      type: 'line',
      data: { labels: labels, datasets: datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: c.text, boxWidth: 12, font: { size: 11 } } } },
        scales: {
          x: { ticks: { color: c.text }, grid: { color: c.grid } },
          y: { ticks: { color: c.text }, grid: { color: c.grid } }
        }
      }
    });
  }

  // === 5. GESTOR DE 2DA CARTERA PRO EN LA MISMA CUENTA ===
  var MULTI_PORTFOLIO_KEY = 'pbvc_secondary_portfolio_pro_v2';
  var portfolios = {
    getSecondary: function () {
      try {
        var raw = localStorage.getItem(MULTI_PORTFOLIO_KEY);
        return raw ? JSON.parse(raw) : { name: 'CARTERA 2 (PRO)', trades: [] };
      } catch (_) {
        return { name: 'CARTERA 2 (PRO)', trades: [] };
      }
    },
    saveSecondary: function (obj) {
      if (!isProUser()) return false;
      try {
        localStorage.setItem(MULTI_PORTFOLIO_KEY, JSON.stringify(obj));
        return true;
      } catch (_) {
        return false;
      }
    }
  };

  window.PBVCProAnalytics = {
    isProUser: isProUser,
    computeTechnicalSnapshot: computeTechnicalSnapshot,
    runMonteCarlo: runMonteCarlo,
    renderMonteCarloChart: renderMonteCarloChart,
    runBacktest: runBacktest,
    renderMultiDuelChart: renderMultiDuelChart,
    portfolios: portfolios
  };
})();