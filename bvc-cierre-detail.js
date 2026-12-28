/*
- Archivo: bvc-cierre-detail.js
- Version: 2026-12-28 (v2.1.0)
- Cambio clave: Ficha técnica institucional completa en el modal de detalle de acción (#stock-detail-modal)
- con pestañas (Resumen y Rango | Indicadores | Lectura y Ficha), motor técnico 100% client-side
- (RSI 14, MACD, SMA 5/10/20, Bollinger 20/2σ, Estocástico, Williams %R, CCI, Confluencia y Lectura de Conjunto),
- mini-gráficos RSI/MACD, libro de órdenes visual, soporte dark + theme-light y prioridad a history_20 de Supabase.
*/

(function () {
  var cierreFavOnly = false;
  var cierreQuickFilter = 'all'; // 'all' | 'spread_sano' | 'bajo_sma20' | 'caidas_5' | 'mayor_vol'
  var pizarraViewMode = 'compact'; // 'compact' (tarjetas) | 'expanded' (tabla completa)
  var stockDetailChart = null;
  var stockRsiChart = null;
  var stockMacdChart = null;
  var activeDetailTicker = null;
  var activeDetailTab = 'resumen'; // 'resumen' | 'indicadores' | 'lectura'
  var activeDetailPayload = null;
  var isExportingCierrePng = false;

  // Solo ISIN verificados oficialmente (fuentes BVC / emisoras confirmadas); el resto muestra '—'
  var VERIFIED_ISIN = {
    'BPV': 'VEV001271007',
    'PER': 'VEV004151008',
    'RFM': 'VEV004691003',
    'CIE': 'VEV0019510A6',
    'PIV.A': 'VEV0041610A6',
    'PIV.B': 'VEV0041610B4'
  };

  function ensureDetailStyles() {
    if (document.getElementById('pbvc-stock-detail-pro-styles')) return;
    var style = document.createElement('style');
    style.id = 'pbvc-stock-detail-pro-styles';
    style.textContent = [
      '#stock-detail-modal .sd-tab-bar{display:flex;gap:6px;padding:4px;border-radius:12px;background:rgba(15,23,42,0.75);border:1px solid rgba(51,65,85,0.75);}',
      '#stock-detail-modal .sd-tab-btn{flex:1;padding:7px 10px;border-radius:9px;font-size:11px;font-weight:700;color:#94A3B8;transition:all .15s ease;text-align:center;white-space:nowrap;}',
      '#stock-detail-modal .sd-tab-btn:hover{color:#F8FAFC;}',
      '#stock-detail-modal .sd-tab-btn.is-active{background:#2563EB;color:#FFFFFF;box-shadow:0 2px 10px rgba(37,99,235,0.35);}',
      '#stock-detail-modal .sd-panel-box{border-radius:12px;border:1px solid rgba(51,65,85,0.7);background:rgba(15,23,42,0.62);padding:12px;}',
      '#stock-detail-modal .sd-mini-card{border-radius:11px;border:1px solid rgba(51,65,85,0.65);background:rgba(15,23,42,0.58);padding:10px;}',
      '#stock-detail-modal .sd-table{width:100%;border-collapse:collapse;font-size:11px;}',
      '#stock-detail-modal .sd-table th{text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:#94A3B8;padding:6px 8px;border-bottom:1px solid rgba(51,65,85,0.7);}',
      '#stock-detail-modal .sd-table td{padding:7px 8px;border-bottom:1px solid rgba(30,41,59,0.75);vertical-align:middle;}',
      '#stock-detail-modal .sd-table tr:last-child td{border-bottom:none;}',
      '#stock-detail-modal .sd-range-track{position:relative;height:8px;border-radius:999px;background:linear-gradient(90deg,rgba(244,63,94,0.45),rgba(148,163,184,0.35),rgba(16,185,129,0.55));}',
      '#stock-detail-modal .sd-range-dot{position:absolute;top:50%;transform:translate(-50%,-50%);width:14px;height:14px;border-radius:999px;background:#F8FAFC;border:3px solid #2563EB;box-shadow:0 0 0 3px rgba(37,99,235,0.25);}',
      '#stock-detail-modal .sd-pill{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:10px;font-weight:800;letter-spacing:.03em;white-space:nowrap;}',
      '#stock-detail-modal .sd-pill-bull{background:rgba(16,185,129,0.16);color:#34D399;border:1px solid rgba(16,185,129,0.38);}',
      '#stock-detail-modal .sd-pill-bear{background:rgba(244,63,94,0.16);color:#FB7185;border:1px solid rgba(244,63,94,0.38);}',
      '#stock-detail-modal .sd-pill-neut{background:rgba(148,163,184,0.16);color:#CBD5E1;border:1px solid rgba(148,163,184,0.35);}',
      '#stock-detail-modal .sd-pill-warn{background:rgba(245,158,11,0.16);color:#FBBF24;border:1px solid rgba(245,158,11,0.38);}',
      '#stock-detail-modal .sd-book-bar-wrap{height:7px;border-radius:999px;background:rgba(30,41,59,0.85);overflow:hidden;}',
      'body.theme-light #stock-detail-modal .sd-tab-bar{background:#F1F5F9;border-color:#CBD5E1;}',
      'body.theme-light #stock-detail-modal .sd-tab-btn{color:#475569;}',
      'body.theme-light #stock-detail-modal .sd-tab-btn:hover{color:#0F172A;}',
      'body.theme-light #stock-detail-modal .sd-tab-btn.is-active{background:#2563EB;color:#FFFFFF;}',
      'body.theme-light #stock-detail-modal .sd-panel-box,body.theme-light #stock-detail-modal .sd-mini-card{background:#F8FAFC;border-color:#E2E8F0;color:#0F172A;}',
      'body.theme-light #stock-detail-modal .sd-table th{color:#475569;border-bottom-color:#CBD5E1;}',
      'body.theme-light #stock-detail-modal .sd-table td{border-bottom-color:#E2E8F0;color:#0F172A;}',
      'body.theme-light #stock-detail-modal .sd-pill-bull{background:#DCFCE7;color:#15803D;border-color:#86EFAC;}',
      'body.theme-light #stock-detail-modal .sd-pill-bear{background:#FFE4E6;color:#BE123C;border-color:#FDA4AF;}',
      'body.theme-light #stock-detail-modal .sd-pill-neut{background:#E2E8F0;color:#334155;border-color:#CBD5E1;}',
      'body.theme-light #stock-detail-modal .sd-pill-warn{background:#FEF3C7;color:#B45309;border-color:#FCD34D;}',
      'body.theme-light #stock-detail-modal .sd-book-bar-wrap{background:#E2E8F0;}',
      'body.theme-light #stock-detail-modal .sd-range-dot{background:#FFFFFF;border-color:#2563EB;}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function getFavSet() {
    if (!state || !Array.isArray(state.favoriteTickers)) return new Set();
    return new Set(state.favoriteTickers.map(function (x) { return String(x).toUpperCase().trim(); }));
  }

  function toggleFavorite(ticker) {
    if (!state) return;
    if (!Array.isArray(state.favoriteTickers)) state.favoriteTickers = [];
    var tk = String(ticker || '').toUpperCase().trim();
    var idx = state.favoriteTickers.indexOf(tk);
    if (idx >= 0) state.favoriteTickers.splice(idx, 1);
    else state.favoriteTickers.push(tk);
    if (typeof saveState === 'function') saveState();
    renderCierreBvc();
    if (activeDetailTicker === tk) openStockDetailModal(tk);
  }

  function safeTodayStr() {
    if (typeof getLocalTodayStr === 'function') return getLocalTodayStr();
    return new Date().toISOString().slice(0, 10);
  }

  function getTickerHistorySeries(ticker, fallbackPrice) {
    var tk = String(ticker || '').toUpperCase().trim();
    var mRow = (state && Array.isArray(state.marketPricesList))
      ? state.marketPricesList.find(function (r) { return String(r.ticker || '').toUpperCase().trim() === tk; })
      : null;

    var points = [];
    // 1) Priorizar history_20 de Supabase [{date, close}]
    if (mRow && Array.isArray(mRow.history_20) && mRow.history_20.length > 0) {
      points = mRow.history_20
        .map(function (item) {
          var d = String(item.date || item.d || '').slice(0, 10);
          var p = Number(item.close != null ? item.close : item.p);
          return (d && isFinite(p) && p > 0) ? { d: d, p: p } : null;
        })
        .filter(Boolean)
        .sort(function (a, b) { return a.d.localeCompare(b.d); });
    }

    // 2) Fallback a state.priceHistory[tk] [{d, p}] si Supabase no trae history_20
    if (points.length === 0 && state && state.priceHistory && Array.isArray(state.priceHistory[tk])) {
      points = state.priceHistory[tk]
        .map(function (item) {
          var d = String(item.d || item.date || '').slice(0, 10);
          var p = Number(item.p != null ? item.p : item.close);
          return (d && isFinite(p) && p > 0) ? { d: d, p: p } : null;
        })
        .filter(Boolean)
        .sort(function (a, b) { return a.d.localeCompare(b.d); });
    }

    // Deduplicar por fecha conservando el último valor del día
    var byDate = {};
    points.forEach(function (pt) { byDate[pt.d] = pt.p; });
    var liveP = Number(fallbackPrice || (mRow && mRow.price_bs) || 0);
    if (liveP > 0) {
      var today = safeTodayStr();
      var datesSorted = Object.keys(byDate).sort();
      var lastDate = datesSorted.length ? datesSorted[datesSorted.length - 1] : '';
      // Solo agregar/actualizar hoy si ya no hay una fecha futura o si coincide con hoy
      if (!lastDate || today >= lastDate) {
        byDate[today] = liveP;
      }
    }

    var finalSeries = Object.keys(byDate).sort().map(function (d) {
      return { d: d, p: byDate[d] };
    });

    if (finalSeries.length === 0 && liveP > 0) {
      finalSeries = [{ d: safeTodayStr(), p: liveP }];
    }
    return { series: finalSeries, mRow: mRow };
  }

  function getTickerSmaInfo(ticker, fallbackPrice) {
    var histObj = getTickerHistorySeries(ticker, fallbackPrice);
    var series = histObj.series;
    var mRow = histObj.mRow;
    var dbSma = Number(mRow && mRow.sma20 ? mRow.sma20 : 0);
    if (dbSma > 0) return { n: 20, sma: dbSma, points: series };
    if (series.length > 0) {
      var slice = series.slice(-20);
      var sum = slice.reduce(function (a, b) { return a + Number(b.p || 0); }, 0);
      return { n: slice.length, sma: sum / slice.length, points: series };
    }
    return { n: 1, sma: Number(fallbackPrice || 0), points: [] };
  }

  // ===== Motor de Indicadores Técnicos (100% client-side) =====
  function calcEmaSeries(values, period) {
    var out = [];
    if (!values.length || period <= 0) return out;
    var k = 2 / (period + 1);
    var prev = values[0];
    out.push(prev);
    for (var i = 1; i < values.length; i++) {
      prev = values[i] * k + prev * (1 - k);
      out.push(prev);
    }
    return out;
  }

  function calcSmaAt(values, period) {
    if (!values.length) return null;
    var win = Math.min(period, values.length);
    if (win < period) return null;
    var sum = 0;
    for (var i = values.length - period; i < values.length; i++) sum += values[i];
    return sum / period;
  }

  function calcRollingSmaAndBB(values, period) {
    var mid = [];
    var upper = [];
    var lower = [];
    for (var i = 0; i < values.length; i++) {
      var start = Math.max(0, i - period + 1);
      var count = i - start + 1;
      var sum = 0;
      for (var j = start; j <= i; j++) sum += values[j];
      var mean = sum / count;
      var sq = 0;
      for (var j2 = start; j2 <= i; j2++) {
        var diff = values[j2] - mean;
        sq += diff * diff;
      }
      var std = Math.sqrt(sq / count);
      mid.push(mean);
      upper.push(count >= 3 ? mean + 2 * std : null);
      lower.push(count >= 3 ? Math.max(0, mean - 2 * std) : null);
    }
    return { mid: mid, upper: upper, lower: lower };
  }

  function calcRsiSeries(values, targetPeriod) {
    var n = values.length;
    if (n < 5) return { period: targetPeriod, series: [], latest: null };
    var period = Math.min(targetPeriod, n - 1);
    var series = new Array(n).fill(null);
    var gains = 0;
    var losses = 0;
    for (var i = 1; i <= period; i++) {
      var delta = values[i] - values[i - 1];
      if (delta >= 0) gains += delta;
      else losses += Math.abs(delta);
    }
    var avgGain = gains / period;
    var avgLoss = losses / period;
    var rs = avgLoss === 0 ? (avgGain === 0 ? 1 : 999) : (avgGain / avgLoss);
    series[period] = avgLoss === 0 ? (avgGain === 0 ? 50 : 100) : (100 - (100 / (1 + rs)));

    for (var j = period + 1; j < n; j++) {
      var d = values[j] - values[j - 1];
      var g = d > 0 ? d : 0;
      var l = d < 0 ? Math.abs(d) : 0;
      avgGain = ((avgGain * (period - 1)) + g) / period;
      avgLoss = ((avgLoss * (period - 1)) + l) / period;
      if (avgLoss === 0) {
        series[j] = avgGain === 0 ? 50 : 100;
      } else {
        var r2 = avgGain / avgLoss;
        series[j] = 100 - (100 / (1 + r2));
      }
    }
    return { period: period, series: series, latest: series[n - 1] };
  }

  function calcMacdSeries(values) {
    var n = values.length;
    if (n < 7) return { label: 'MACD', fast: 12, slow: 26, sig: 9, macd: [], signal: [], hist: [], latest: null };
    var fast = 12, slow = 26, sig = 9;
    if (n < 26 && n >= 14) { fast = 6; slow = 13; sig = 5; }
    else if (n < 14) { fast = 3; slow = 6; sig = 3; }
    var emaFast = calcEmaSeries(values, fast);
    var emaSlow = calcEmaSeries(values, slow);
    var macdLine = emaFast.map(function (v, idx) { return v - emaSlow[idx]; });
    var signalLine = calcEmaSeries(macdLine, sig);
    var hist = macdLine.map(function (v, idx) { return v - signalLine[idx]; });
    return {
      label: 'MACD (' + fast + '/' + slow + '/' + sig + ')',
      fast: fast,
      slow: slow,
      sig: sig,
      macd: macdLine,
      signal: signalLine,
      hist: hist,
      latest: {
        macd: macdLine[n - 1],
        signal: signalLine[n - 1],
        hist: hist[n - 1]
      }
    };
  }

  function calcStochastic(values, targetK, smoothD) {
    var n = values.length;
    if (n < 5) return { period: targetK, k: null, d: null };
    var p = Math.min(targetK, n);
    var kArr = [];
    for (var i = p - 1; i < n; i++) {
      var hi = -Infinity, lo = Infinity;
      for (var j = i - p + 1; j <= i; j++) {
        if (values[j] > hi) hi = values[j];
        if (values[j] < lo) lo = values[j];
      }
      var kVal = (hi > lo) ? ((values[i] - lo) / (hi - lo)) * 100 : 50;
      kArr.push(kVal);
    }
    var latestK = kArr[kArr.length - 1];
    var dSlice = kArr.slice(-smoothD);
    var latestD = dSlice.reduce(function (a, b) { return a + b; }, 0) / dSlice.length;
    return { period: p, k: latestK, d: latestD };
  }

  function calcWilliamsR(values, targetPeriod) {
    var n = values.length;
    if (n < 5) return { period: targetPeriod, value: null };
    var p = Math.min(targetPeriod, n);
    var slice = values.slice(-p);
    var hi = Math.max.apply(null, slice);
    var lo = Math.min.apply(null, slice);
    var close = values[n - 1];
    var val = (hi > lo) ? ((hi - close) / (hi - lo)) * -100 : -50;
    return { period: p, value: val };
  }

  function calcCci(values, targetPeriod) {
    var n = values.length;
    if (n < 5) return { period: targetPeriod, value: null };
    var p = Math.min(targetPeriod, n);
    var slice = values.slice(-p);
    var mean = slice.reduce(function (a, b) { return a + b; }, 0) / p;
    var meanDev = slice.reduce(function (a, b) { return a + Math.abs(b - mean); }, 0) / p;
    var close = values[n - 1];
    var val = meanDev > 0 ? (close - mean) / (0.015 * meanDev) : 0;
    return { period: p, value: val };
  }

  function computeTechnicalAnalysis(series, row, dbSma20) {
    var closes = series.map(function (pt) { return Number(pt.p); });
    var labels = series.map(function (pt) { return pt.d; });
    var n = closes.length;
    var lastPrice = Number(row.price_bs || (n ? closes[n - 1] : 0));
    var firstClose = n ? closes[0] : lastPrice;
    var periodHigh = n ? Math.max.apply(null, closes) : lastPrice;
    var periodLow = n ? Math.min.apply(null, closes) : lastPrice;
    var periodAvg = n ? (closes.reduce(function (a, b) { return a + b; }, 0) / n) : lastPrice;
    var periodVarPct = firstClose > 0 ? ((lastPrice - firstClose) / firstClose) * 100 : 0;
    var rangePosPct = periodHigh > periodLow
      ? Math.max(0, Math.min(100, ((lastPrice - periodLow) / (periodHigh - periodLow)) * 100))
      : 50;

    var prevCloseEst = lastPrice;
    if (n >= 2) {
      prevCloseEst = closes[n - 2];
    } else if (Number(row.change_pct || 0) !== 0) {
      prevCloseEst = lastPrice / (1 + Number(row.change_pct) / 100);
    }

    var sma5 = calcSmaAt(closes, 5);
    var sma10 = calcSmaAt(closes, 10);
    var sma20Calc = calcSmaAt(closes, 20);
    var sma20Val = Number(dbSma20 || 0) > 0 ? Number(dbSma20) : (sma20Calc != null ? sma20Calc : periodAvg);
    var sma20N = Number(dbSma20 || 0) > 0 || sma20Calc != null ? 20 : n;

    var bbPeriod = Math.min(20, Math.max(5, n));
    var bb = calcRollingSmaAndBB(closes, bbPeriod);
    var bbUpper = n >= 3 ? bb.upper[n - 1] : null;
    var bbMid = n >= 3 ? bb.mid[n - 1] : null;
    var bbLower = n >= 3 ? bb.lower[n - 1] : null;
    var bbPctB = (bbUpper != null && bbLower != null && bbUpper > bbLower)
      ? ((lastPrice - bbLower) / (bbUpper - bbLower)) * 100
      : (bbUpper != null ? 50 : null);
    var bbWidthPct = (bbUpper != null && bbLower != null && bbMid > 0)
      ? ((bbUpper - bbLower) / bbMid) * 100
      : null;

    var rsi = calcRsiSeries(closes, 14);
    var macd = calcMacdSeries(closes);
    var stoch = calcStochastic(closes, 14, 3);
    var willR = calcWilliamsR(closes, 14);
    var cci = calcCci(closes, 14);

    // Evaluar señales individuales (bull | bear | neut)
    var indicators = [];
    var counts = { bull: 0, bear: 0, neut: 0 };

    function pushInd(name, valText, reading, tone, countInConfluence) {
      indicators.push({ name: name, val: valText, reading: reading, tone: tone });
      if (countInConfluence) {
        if (tone === 'bull') counts.bull++;
        else if (tone === 'bear') counts.bear++;
        else counts.neut++;
      }
    }

    // 1. RSI
    if (rsi.latest != null) {
      var rTone = 'neut', rLbl = 'Neutral';
      if (rsi.latest >= 70) { rTone = 'bear'; rLbl = 'Sobrecompra'; }
      else if (rsi.latest <= 30) { rTone = 'bull'; rLbl = 'Sobreventa'; }
      else if (rsi.latest >= 55) { rTone = 'bull'; rLbl = 'Alcista'; }
      else if (rsi.latest <= 45) { rTone = 'bear'; rLbl = 'Bajista'; }
      pushInd('RSI (' + rsi.period + ')', fmtNum(rsi.latest, 1), rLbl, rTone, true);
    } else {
      pushInd('RSI (14)', '—', 'Datos insuficientes', 'neut', false);
    }

    // 2. MACD
    if (macd.latest) {
      var mTone = 'neut', mLbl = 'Neutral';
      if (macd.latest.hist > 0.0001) { mTone = 'bull'; mLbl = 'Alcista'; }
      else if (macd.latest.hist < -0.0001) { mTone = 'bear'; mLbl = 'Bajista'; }
      pushInd(macd.label, fmtNum(macd.latest.macd, 2) + ' / Sig ' + fmtNum(macd.latest.signal, 2), mLbl, mTone, true);
    } else {
      pushInd('MACD', '—', 'Datos insuficientes', 'neut', false);
    }

    // 3. SMA 5
    if (sma5 != null) {
      var d5 = sma5 > 0 ? ((lastPrice - sma5) / sma5) * 100 : 0;
      var t5 = d5 > 0.35 ? 'bull' : (d5 < -0.35 ? 'bear' : 'neut');
      pushInd('SMA 5', 'Bs. ' + fmtNum(sma5, 2) + ' (' + (d5 >= 0 ? '+' : '') + fmtNum(d5, 1) + '%)', t5 === 'bull' ? 'Precio sobre SMA' : (t5 === 'bear' ? 'Precio bajo SMA' : 'En línea'), t5, true);
    } else {
      pushInd('SMA 5', '—', 'Datos insuficientes', 'neut', false);
    }

    // 4. SMA 10
    if (sma10 != null) {
      var d10 = sma10 > 0 ? ((lastPrice - sma10) / sma10) * 100 : 0;
      var t10 = d10 > 0.35 ? 'bull' : (d10 < -0.35 ? 'bear' : 'neut');
      pushInd('SMA 10', 'Bs. ' + fmtNum(sma10, 2) + ' (' + (d10 >= 0 ? '+' : '') + fmtNum(d10, 1) + '%)', t10 === 'bull' ? 'Precio sobre SMA' : (t10 === 'bear' ? 'Precio bajo SMA' : 'En línea'), t10, true);
    } else {
      pushInd('SMA 10', '—', 'Datos insuficientes', 'neut', false);
    }

    // 5. SMA 20
    if (sma20Val > 0) {
      var d20 = ((lastPrice - sma20Val) / sma20Val) * 100;
      var t20 = d20 > 0.5 ? 'bull' : (d20 < -0.5 ? 'bear' : 'neut');
      pushInd('SMA ' + sma20N, 'Bs. ' + fmtNum(sma20Val, 2) + ' (' + (d20 >= 0 ? '+' : '') + fmtNum(d20, 1) + '%)', t20 === 'bull' ? 'Tendencia alcista' : (t20 === 'bear' ? 'Tendencia bajista' : 'Lateral'), t20, true);
    } else {
      pushInd('SMA 20', '—', 'Sin referencia', 'neut', false);
    }

    // 6. Bollinger Bands
    if (bbUpper != null && bbLower != null && bbMid != null) {
      pushInd('Bollinger (' + bbPeriod + ', 2σ) Media', 'Bs. ' + fmtNum(bbMid, 2), 'Sup ' + fmtNum(bbUpper, 2) + ' · Inf ' + fmtNum(bbLower, 2), 'neut', false);
      var bTone = 'neut', bLbl = 'Zona media';
      if (bbPctB >= 85) { bTone = 'bear'; bLbl = 'Banda superior'; }
      else if (bbPctB <= 15) { bTone = 'bull'; bLbl = 'Banda inferior'; }
      else if (bbPctB >= 55) { bTone = 'bull'; bLbl = 'Mitad superior'; }
      else if (bbPctB <= 45) { bTone = 'bear'; bLbl = 'Mitad inferior'; }
      pushInd('Bollinger %B', fmtNum(bbPctB, 1) + '%', bLbl, bTone, true);
      var volLbl = bbWidthPct < 4 ? 'Baja (compresión)' : (bbWidthPct <= 14 ? 'Moderada' : 'Alta');
      pushInd('Bollinger Ancho %', fmtNum(bbWidthPct, 2) + '%', volLbl, bbWidthPct > 14 ? 'warn' : 'neut', false);
    }

    // 7. Estocástico
    if (stoch.k != null) {
      var sTone = 'neut', sLbl = 'Neutral';
      if (stoch.k >= 80) { sTone = 'bear'; sLbl = 'Sobrecompra'; }
      else if (stoch.k <= 20) { sTone = 'bull'; sLbl = 'Sobreventa'; }
      else if (stoch.k > stoch.d + 1) { sTone = 'bull'; sLbl = 'Cruce alcista'; }
      else if (stoch.k < stoch.d - 1) { sTone = 'bear'; sLbl = 'Cruce bajista'; }
      pushInd('Estocástico (' + stoch.period + ', 3)', '%K ' + fmtNum(stoch.k, 1) + ' · %D ' + fmtNum(stoch.d, 1), sLbl, sTone, true);
    }

    // 8. Williams %R
    if (willR.value != null) {
      var wTone = 'neut', wLbl = 'Neutral';
      if (willR.value >= -20) { wTone = 'bear'; wLbl = 'Sobrecompra'; }
      else if (willR.value <= -80) { wTone = 'bull'; wLbl = 'Sobreventa'; }
      else if (willR.value > -45) { wTone = 'bull'; wLbl = 'Fuerza alcista'; }
      else if (willR.value < -55) { wTone = 'bear'; wLbl = 'Presión bajista'; }
      pushInd('Williams %R (' + willR.period + ')', fmtNum(willR.value, 1), wLbl, wTone, true);
    }

    // 9. CCI
    if (cci.value != null) {
      var cTone = 'neut', cLbl = 'Neutral';
      if (cci.value >= 100) { cTone = 'bull'; cLbl = 'Impulso alcista'; }
      else if (cci.value <= -100) { cTone = 'bear'; cLbl = 'Debilidad'; }
      else if (cci.value > 25) { cTone = 'bull'; cLbl = 'Positivo'; }
      else if (cci.value < -25) { cTone = 'bear'; cLbl = 'Negativo'; }
      pushInd('CCI (' + cci.period + ')', fmtNum(cci.value, 1), cLbl, cTone, true);
    }

    // Veredicto global
    var globalLabel = 'NEUTRAL';
    var globalTone = 'neut';
    if (counts.bull >= counts.bear + 2) { globalLabel = 'ALCISTA'; globalTone = 'bull'; }
    else if (counts.bear >= counts.bull + 2) { globalLabel = 'BAJISTA'; globalTone = 'bear'; }

    // Resumen de 6 tarjetas y Lectura de Conjunto determinista
    var diffSma20 = sma20Val > 0 ? ((lastPrice - sma20Val) / sma20Val) * 100 : 0;
    var trendLabel = diffSma20 > 0.5 ? 'Alcista' : (diffSma20 < -0.5 ? 'Bajista' : 'Lateral');
    var trendTone = diffSma20 > 0.5 ? 'bull' : (diffSma20 < -0.5 ? 'bear' : 'neut');
    var volLabel = bbWidthPct == null ? 'Sin datos' : (bbWidthPct < 4 ? 'Baja' : (bbWidthPct <= 14 ? 'Moderada' : 'Alta'));
    var sp = typeof getSpreadInfo === 'function' ? getSpreadInfo(row.bid_price, row.ask_price) : null;
    var spreadCardVal = sp ? (fmtNum(sp.pct, 2) + '% · ' + sp.label) : 'Sin puntas';
    var spreadCardTone = sp ? (/sano/i.test(sp.label) ? 'bull' : (/moderado/i.test(sp.label) ? 'warn' : 'bear')) : 'neut';
    var momLabel = 'Neutral', momTone = 'neut';
    if (macd.latest && macd.latest.hist > 0.0001) { momLabel = 'Positivo'; momTone = 'bull'; }
    else if (macd.latest && macd.latest.hist < -0.0001) { momLabel = 'Negativo'; momTone = 'bear'; }

    var summaryParts = [];
    summaryParts.push(
      row.ticker + ' cotiza en Bs. ' + fmtNum(lastPrice, 2) + ' (' + (row.change_pct > 0 ? '+' : '') + fmtNum(row.change_pct, 2) + '% hoy), ' +
      (diffSma20 > 0.5
        ? 'por encima de su SMA' + sma20N + ' (+' + fmtNum(diffSma20, 2) + '%), reflejando sesgo técnico alcista'
        : (diffSma20 < -0.5
          ? 'por debajo de su SMA' + sma20N + ' (' + fmtNum(diffSma20, 2) + '%), mostrando presión bajista de corto plazo'
          : 'en línea con su SMA' + sma20N + ' (' + (diffSma20 >= 0 ? '+' : '') + fmtNum(diffSma20, 2) + '%), en fase de consolidación')) + '.'
    );
    if (rsi.latest != null) {
      summaryParts.push(
        'El RSI (' + rsi.period + ') marca ' + fmtNum(rsi.latest, 1) +
        (rsi.latest >= 70 ? ' (zona de sobrecompra)' : (rsi.latest <= 30 ? ' (zona de sobreventa)' : ' (rango equilibrado)')) +
        (macd.latest ? ' y el ' + macd.label + ' muestra momentum ' + (macd.latest.hist > 0 ? 'positivo' : (macd.latest.hist < 0 ? 'negativo' : 'plano')) + '.' : '.')
      );
    }
    if (bbWidthPct != null) {
      summaryParts.push(
        'La volatilidad en Bandas de Bollinger es ' + volLabel.toLowerCase() + ' (ancho ' + fmtNum(bbWidthPct, 2) + '%) y el precio se ubica en el ' + fmtNum(rangePosPct, 0) + '% de su rango de las últimas ' + n + ' sesiones.'
      );
    }
    if (sp) {
      summaryParts.push(
        'En el libro de órdenes el spread Bid/Ask es de ' + fmtNum(sp.pct, 2) + '% (' + sp.label + ').'
      );
    }
    summaryParts.push(
      'Balance de confluencia: ' + counts.bull + ' señales alcistas, ' + counts.bear + ' bajistas y ' + counts.neut + ' neutras (lectura global ' + globalLabel + ').'
    );

    return {
      labels: labels,
      closes: closes,
      sessions: n,
      firstClose: firstClose,
      lastPrice: lastPrice,
      prevCloseEst: prevCloseEst,
      periodHigh: periodHigh,
      periodLow: periodLow,
      periodAvg: periodAvg,
      periodVarPct: periodVarPct,
      rangePosPct: rangePosPct,
      sma5: sma5,
      sma10: sma10,
      sma20Val: sma20Val,
      sma20N: sma20N,
      diffSma20: diffSma20,
      bb: bb,
      bbPeriod: bbPeriod,
      bbUpper: bbUpper,
      bbMid: bbMid,
      bbLower: bbLower,
      bbPctB: bbPctB,
      bbWidthPct: bbWidthPct,
      rsi: rsi,
      macd: macd,
      stoch: stoch,
      willR: willR,
      cci: cci,
      indicators: indicators,
      counts: counts,
      globalLabel: globalLabel,
      globalTone: globalTone,
      cards: {
        rsiVal: rsi.latest != null ? fmtNum(rsi.latest, 1) : '—',
        rsiSub: rsi.latest != null ? (rsi.latest >= 70 ? 'Sobrecompra' : (rsi.latest <= 30 ? 'Sobreventa' : 'Equilibrado')) : 'Sin datos',
        rsiTone: rsi.latest != null ? (rsi.latest >= 70 ? 'bear' : (rsi.latest <= 30 ? 'bull' : 'neut')) : 'neut',
        trendVal: trendLabel,
        trendSub: (diffSma20 >= 0 ? '+' : '') + fmtNum(diffSma20, 2) + '% vs SMA' + sma20N,
        trendTone: trendTone,
        volVal: volLabel,
        volSub: bbWidthPct != null ? ('Ancho BB ' + fmtNum(bbWidthPct, 1) + '%') : 'Sin datos',
        volTone: bbWidthPct != null && bbWidthPct > 14 ? 'warn' : 'neut',
        spreadVal: spreadCardVal,
        spreadSub: sp ? 'Nivel 1 BVC' : 'Sin puntas activas',
        spreadTone: spreadCardTone,
        momVal: momLabel,
        momSub: macd.latest ? ('Hist ' + (macd.latest.hist >= 0 ? '+' : '') + fmtNum(macd.latest.hist, 2)) : 'Datos cortos',
        momTone: momTone,
        confVal: globalLabel,
        confSub: counts.bull + ' alc · ' + counts.bear + ' baj · ' + counts.neut + ' neu',
        confTone: globalTone
      },
      summaryText: summaryParts.join(' '),
      spread: sp
    };
  }

  function pillClass(tone) {
    if (tone === 'bull') return 'sd-pill sd-pill-bull';
    if (tone === 'bear') return 'sd-pill sd-pill-bear';
    if (tone === 'warn') return 'sd-pill sd-pill-warn';
    return 'sd-pill sd-pill-neut';
  }

  function destroyDetailCharts() {
    if (stockDetailChart) { try { stockDetailChart.destroy(); } catch (_) {} stockDetailChart = null; }
    if (stockRsiChart) { try { stockRsiChart.destroy(); } catch (_) {} stockRsiChart = null; }
    if (stockMacdChart) { try { stockMacdChart.destroy(); } catch (_) {} stockMacdChart = null; }
  }

  function renderMainPriceChart(payload) {
    var ctx = document.getElementById('chart-stock-detail');
    if (!ctx || typeof Chart === 'undefined' || !payload) return;
    if (stockDetailChart) { try { stockDetailChart.destroy(); } catch (_) {} stockDetailChart = null; }

    var ta = payload.ta;
    var isLight = document.body && document.body.classList.contains('theme-light');
    var tickColor = isLight ? '#475569' : '#94A3B8';
    var gridColor = isLight ? 'rgba(148,163,184,0.22)' : 'rgba(51,65,85,0.45)';
    var shortLabels = ta.labels.map(function (d) { return d.length >= 10 ? d.slice(5) : d; });

    var datasets = [
      {
        label: payload.tk + ' (Bs.)',
        data: ta.closes,
        borderColor: '#10B981',
        backgroundColor: 'rgba(16,185,129,0.10)',
        fill: false,
        tension: 0.25,
        borderWidth: 2.2,
        pointRadius: ta.closes.length > 15 ? 2 : 3
      },
      {
        label: 'SMA' + ta.sma20N,
        data: ta.bb.mid.map(function (v) { return Number(v.toFixed(2)); }),
        borderColor: '#38BDF8',
        borderDash: [5, 4],
        pointRadius: 0,
        borderWidth: 1.6
      }
    ];

    if (ta.sessions >= 3) {
      datasets.push({
        label: 'BB Sup (2σ)',
        data: ta.bb.upper.map(function (v) { return v != null ? Number(v.toFixed(2)) : null; }),
        borderColor: 'rgba(245,158,11,0.75)',
        borderDash: [3, 3],
        pointRadius: 0,
        borderWidth: 1.2
      });
      datasets.push({
        label: 'BB Inf (2σ)',
        data: ta.bb.lower.map(function (v) { return v != null ? Number(v.toFixed(2)) : null; }),
        borderColor: 'rgba(245,158,11,0.75)',
        borderDash: [3, 3],
        pointRadius: 0,
        borderWidth: 1.2
      });
    }

    stockDetailChart = new Chart(ctx, {
      type: 'line',
      data: { labels: shortLabels, datasets: datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { labels: { color: tickColor, boxWidth: 12, font: { size: 10 } } }
        },
        scales: {
          x: { ticks: { color: tickColor, font: { size: 9.5 }, maxRotation: 0, autoSkip: true }, grid: { color: gridColor } },
          y: { ticks: { color: tickColor, font: { size: 9.5 } }, grid: { color: gridColor } }
        }
      }
    });
  }

  function renderOscillatorCharts(payload) {
    if (typeof Chart === 'undefined' || !payload) return;
    var ta = payload.ta;
    var isLight = document.body && document.body.classList.contains('theme-light');
    var tickColor = isLight ? '#475569' : '#94A3B8';
    var gridColor = isLight ? 'rgba(148,163,184,0.22)' : 'rgba(51,65,85,0.45)';
    var shortLabels = ta.labels.map(function (d) { return d.length >= 10 ? d.slice(5) : d; });

    // RSI Chart
    var rsiCtx = document.getElementById('sd-chart-rsi');
    if (rsiCtx) {
      if (stockRsiChart) { try { stockRsiChart.destroy(); } catch (_) {} stockRsiChart = null; }
      if (ta.rsi.latest != null) {
        stockRsiChart = new Chart(rsiCtx, {
          type: 'line',
          data: {
            labels: shortLabels,
            datasets: [
              {
                label: 'RSI (' + ta.rsi.period + ')',
                data: ta.rsi.series.map(function (v) { return v != null ? Number(v.toFixed(1)) : null; }),
                borderColor: '#8B5CF6',
                backgroundColor: 'rgba(139,92,246,0.12)',
                fill: true,
                tension: 0.25,
                borderWidth: 2,
                pointRadius: 1.5
              },
              {
                label: 'Sobrecompra (70)',
                data: shortLabels.map(function () { return 70; }),
                borderColor: 'rgba(244,63,94,0.55)',
                borderDash: [4, 4],
                pointRadius: 0,
                borderWidth: 1
              },
              {
                label: 'Sobreventa (30)',
                data: shortLabels.map(function () { return 30; }),
                borderColor: 'rgba(16,185,129,0.55)',
                borderDash: [4, 4],
                pointRadius: 0,
                borderWidth: 1
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { ticks: { color: tickColor, font: { size: 9 }, maxRotation: 0, autoSkip: true }, grid: { display: false } },
              y: { min: 0, max: 100, ticks: { color: tickColor, stepSize: 30, font: { size: 9 } }, grid: { color: gridColor } }
            }
          }
        });
      }
    }

    // MACD Chart
    var macdCtx = document.getElementById('sd-chart-macd');
    if (macdCtx) {
      if (stockMacdChart) { try { stockMacdChart.destroy(); } catch (_) {} stockMacdChart = null; }
      if (ta.macd.latest) {
        stockMacdChart = new Chart(macdCtx, {
          type: 'bar',
          data: {
            labels: shortLabels,
            datasets: [
              {
                type: 'bar',
                label: 'Histograma',
                data: ta.macd.hist.map(function (v) { return Number(v.toFixed(2)); }),
                backgroundColor: ta.macd.hist.map(function (v) { return v >= 0 ? 'rgba(16,185,129,0.55)' : 'rgba(244,63,94,0.55)'; }),
                borderRadius: 2
              },
              {
                type: 'line',
                label: 'MACD',
                data: ta.macd.macd.map(function (v) { return Number(v.toFixed(2)); }),
                borderColor: '#38BDF8',
                borderWidth: 1.8,
                pointRadius: 0,
                tension: 0.2
              },
              {
                type: 'line',
                label: 'Señal',
                data: ta.macd.signal.map(function (v) { return Number(v.toFixed(2)); }),
                borderColor: '#F59E0B',
                borderWidth: 1.5,
                pointRadius: 0,
                tension: 0.2
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { labels: { color: tickColor, boxWidth: 10, font: { size: 9.5 } } } },
            scales: {
              x: { ticks: { color: tickColor, font: { size: 9 }, maxRotation: 0, autoSkip: true }, grid: { display: false } },
              y: { ticks: { color: tickColor, font: { size: 9 } }, grid: { color: gridColor } }
            }
          }
        });
      }
    }
  }

  function ensureModalProShell() {
    var modal = document.getElementById('stock-detail-modal');
    if (!modal) return null;
    var card = modal.querySelector('.glass-card');
    if (!card) return null;

    // Asegurar scroll limpio en móvil sin desbordar la pantalla
    card.classList.add('max-h-[92vh]', 'overflow-y-auto');

    // Si ya inyectamos el contenedor Pro, retornarlo
    var existingRoot = document.getElementById('sd-pro-body');
    if (existingRoot) return existingRoot;

    // Preservar el header (row 0), el price banner (row 1) y el footer CTA (último div con #sd-btn-trade)
    var children = Array.from(card.children);
    var headerEl = children[0];
    var priceBannerEl = children[1];
    var footerEl = children[children.length - 1];

    // Agregar badge global y subtítulo ISIN al header si no existen
    var tickerRow = document.getElementById('sd-ticker')?.parentElement;
    if (tickerRow && !document.getElementById('sd-global-badge')) {
      var badge = document.createElement('span');
      badge.id = 'sd-global-badge';
      badge.className = 'sd-pill sd-pill-neut';
      badge.textContent = 'NEUTRAL';
      tickerRow.appendChild(badge);
    }

    // Agregar línea BCV + Cierre previo al banner de precio
    var priceRight = document.getElementById('sd-price-par')?.parentElement;
    if (priceRight && !document.getElementById('sd-price-bcv')) {
      var bcvDiv = document.createElement('div');
      bcvDiv.id = 'sd-price-bcv';
      bcvDiv.textContent = 'BCV: $0,00';
      var prevDiv = document.createElement('div');
      prevDiv.id = 'sd-prev-close';
      prevDiv.className = 'text-[10px] text-slate-400';
      prevDiv.textContent = 'Cierre prev.: —';
      priceRight.appendChild(bcvDiv);
      priceRight.appendChild(prevDiv);
    }

    // Ocultar los 2 bloques antiguos (grid de 6 KPIs y caja de chart simple) y reemplazarlos con el layout con pestañas
    for (var i = 2; i < children.length - 1; i++) {
      children[i].style.display = 'none';
      children[i].setAttribute('data-sd-legacy', '1');
    }

    // Quitar el id duplicado del canvas legacy para que el canvas activo dentro de Tab 1 sea único
    var legacyCanvas = card.querySelector('[data-sd-legacy="1"] #chart-stock-detail');
    if (legacyCanvas) legacyCanvas.id = 'chart-stock-detail-legacy';

    var proBody = document.createElement('div');
    proBody.id = 'sd-pro-body';
    proBody.className = 'space-y-3';
    proBody.innerHTML = [
      '<div class="sd-tab-bar" role="tablist">',
      '  <button type="button" class="sd-tab-btn is-active" data-sd-tab="resumen">Resumen y Rango</button>',
      '  <button type="button" class="sd-tab-btn" data-sd-tab="indicadores">Indicadores</button>',
      '  <button type="button" class="sd-tab-btn" data-sd-tab="lectura">Lectura y Ficha</button>',
      '</div>',
      '<div id="sd-tab-resumen" class="space-y-3">',
      '  <div class="sd-panel-box space-y-2">',
      '    <div class="flex items-center justify-between text-[11px]">',
      '      <span class="font-bold text-slate-300" id="sd-range-title">Rango del Período</span>',
      '      <span class="font-extrabold text-sky-400" id="sd-range-pos">50% del rango</span>',
      '    </div>',
      '    <div class="sd-range-track"><div id="sd-range-dot" class="sd-range-dot" style="left:50%"></div></div>',
      '    <div class="flex items-center justify-between text-[10.5px] text-slate-400">',
      '      <span>Mín: <strong id="sd-range-min" class="text-white">—</strong></span>',
      '      <span>Prom: <strong id="sd-range-avg" class="text-white">—</strong></span>',
      '      <span>Máx: <strong id="sd-range-max" class="text-white">—</strong></span>',
      '    </div>',
      '  </div>',
      '  <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">',
      '    <div class="sd-mini-card"><div id="sd-pro-sma-title" class="text-[10px] font-bold uppercase text-slate-400">SMA20</div><div id="sd-pro-sma-val" class="mt-0.5 font-extrabold text-sky-400">—</div><div id="sd-pro-sma-diff" class="text-[10px] text-slate-400">—</div></div>',
      '    <div class="sd-mini-card"><div class="text-[10px] font-bold uppercase text-slate-400">Spread</div><div id="sd-pro-spread" class="mt-0.5 font-extrabold text-white">—</div><div id="sd-pro-spread-lbl" class="text-[10px] text-slate-400">Liquidez</div></div>',
      '    <div class="sd-mini-card"><div class="text-[10px] font-bold uppercase text-slate-400">Volumen Hoy</div><div id="sd-pro-vol-bs" class="mt-0.5 font-extrabold text-white">Bs. 0,00</div><div id="sd-pro-vol-sh" class="text-[10px] text-slate-400">0 títulos</div></div>',
      '    <div class="sd-mini-card"><div class="text-[10px] font-bold uppercase text-slate-400">Tu Posición</div><div id="sd-pro-pos-val" class="mt-0.5 font-extrabold text-white">Sin posición</div><div id="sd-pro-pos-sub" class="text-[10px] text-slate-400">—</div></div>',
      '  </div>',
      '  <div class="sd-panel-box space-y-2">',
      '    <div class="flex flex-wrap items-center justify-between gap-1 text-[11px]">',
      '      <span class="font-bold text-slate-300">Histórico de Cierres · SMA20 · Bollinger</span>',
      '      <span id="sd-pro-chart-sub" class="text-[10px] text-slate-400">Últimas sesiones</span>',
      '    </div>',
      '    <div class="relative h-48"><canvas id="chart-stock-detail"></canvas></div>',
      '  </div>',
      '  <div class="sd-panel-box space-y-2">',
      '    <div class="text-[11px] font-bold text-slate-300">Métricas del Período</div>',
      '    <div id="sd-period-metrics" class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]"></div>',
      '  </div>',
      '</div>',
      '<div id="sd-tab-indicadores" class="hidden space-y-3">',
      '  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">',
      '    <div class="sd-panel-box space-y-1.5">',
      '      <div class="flex items-center justify-between text-[11px]">',
      '        <span class="font-bold text-slate-300" id="sd-rsi-chart-title">RSI (14)</span>',
      '        <span id="sd-rsi-chart-badge" class="sd-pill sd-pill-neut">—</span>',
      '      </div>',
      '      <div class="relative h-32"><canvas id="sd-chart-rsi"></canvas></div>',
      '    </div>',
      '    <div class="sd-panel-box space-y-1.5">',
      '      <div class="flex items-center justify-between text-[11px]">',
      '        <span class="font-bold text-slate-300" id="sd-macd-chart-title">MACD</span>',
      '        <span id="sd-macd-chart-badge" class="sd-pill sd-pill-neut">—</span>',
      '      </div>',
      '      <div class="relative h-32"><canvas id="sd-chart-macd"></canvas></div>',
      '    </div>',
      '  </div>',
      '  <div class="sd-panel-box overflow-x-auto">',
      '    <div class="flex items-center justify-between mb-2">',
      '      <span class="text-[11px] font-bold text-slate-300">Tabla de Indicadores Técnicos</span>',
      '      <span id="sd-confluence-chip" class="sd-pill sd-pill-neut">—</span>',
      '    </div>',
      '    <table class="sd-table">',
      '      <thead><tr><th>Indicador</th><th>Valor</th><th style="text-align:right">Lectura</th></tr></thead>',
      '      <tbody id="sd-indicators-tbody"></tbody>',
      '    </table>',
      '  </div>',
      '</div>',
      '<div id="sd-tab-lectura" class="hidden space-y-3">',
      '  <div class="sd-panel-box space-y-2.5">',
      '    <div class="flex items-center justify-between">',
      '      <span class="text-[11px] font-bold text-slate-300">Lectura de Conjunto</span>',
      '      <span id="sd-summary-badge" class="sd-pill sd-pill-neut">NEUTRAL</span>',
      '    </div>',
      '    <p id="sd-summary-text" class="text-xs leading-relaxed text-slate-300">—</p>',
      '    <div id="sd-summary-cards" class="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1"></div>',
      '  </div>',
      '  <div class="sd-panel-box space-y-2.5">',
      '    <div class="flex items-center justify-between">',
      '      <span class="text-[11px] font-bold text-slate-300">Libro de Órdenes (Nivel 1 BVC)</span>',
      '      <span id="sd-book-spread" class="text-[10.5px] font-bold text-slate-400">Spread: —</span>',
      '    </div>',
      '    <div id="sd-orderbook-box" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"></div>',
      '  </div>',
      '  <div class="sd-panel-box space-y-2">',
      '    <div class="text-[11px] font-bold text-slate-300">Ficha de la Emisora</div>',
      '    <div id="sd-issuer-facts" class="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]"></div>',
      '  </div>',
      '  <div class="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[10.5px] text-amber-300">',
      '    Lectura técnica con fines informativos y educativos. No constituye asesoría de inversión ni recomendación de compra o venta.',
      '  </div>',
      '</div>'
    ].join('\n');

    card.insertBefore(proBody, footerEl);
    return proBody;
  }

  function setActiveDetailTab(tabName) {
    activeDetailTab = tabName || 'resumen';
    var modal = document.getElementById('stock-detail-modal');
    if (!modal) return;
    modal.querySelectorAll('[data-sd-tab]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.dataset.sdTab === activeDetailTab);
    });
    ['resumen', 'indicadores', 'lectura'].forEach(function (t) {
      var pane = document.getElementById('sd-tab-' + t);
      if (pane) pane.classList.toggle('hidden', t !== activeDetailTab);
    });
    if (activeDetailTab === 'resumen' && activeDetailPayload) {
      setTimeout(function () { renderMainPriceChart(activeDetailPayload); }, 20);
    } else if (activeDetailTab === 'indicadores' && activeDetailPayload) {
      setTimeout(function () { renderOscillatorCharts(activeDetailPayload); }, 20);
    }
  }

  function syncCierreTableHeader() {
    var table = document.querySelector('#cierre-table-card table');
    var theadRow = table && table.querySelector('thead tr');
    if (!theadRow) return;
    theadRow.innerHTML = '\
      <th class="sticky-col-symbol py-2 pr-3 pl-1">Símbolo / Título</th>\
      <th class="py-2 pr-2 text-right">Precio</th>\
      <th class="py-2 pr-2 text-right text-[#10B981]">Bid (Compra)</th>\
      <th class="py-2 pr-2 text-right text-rose-400">Ask (Venta)</th>\
      <th class="py-2 pr-2 text-center">Spread</th>\
      <th class="py-2 pr-2 text-right">Var. %</th>\
      <th class="py-2 pr-2 text-right text-sky-300">SMA20</th>\
      <th class="py-2 pr-2 text-right">Títulos</th>\
      <th class="py-2 text-right">Monto Bs.</th>\
    ';
  }

  function downloadCanvasPng(canvas, filename) {
    return new Promise(function (resolve) {
      if (!canvas) return resolve(false);
      var trigger = function (href, revokeAfter) {
        var a = document.createElement('a');
        a.href = href;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        if (revokeAfter) setTimeout(function () { URL.revokeObjectURL(href); }, 4000);
        resolve(true);
      };

      try {
        if (canvas.toBlob) {
          canvas.toBlob(function (blob) {
            if (blob) trigger(URL.createObjectURL(blob), true);
            else trigger(canvas.toDataURL('image/png'), false);
          }, 'image/png');
        } else {
          trigger(canvas.toDataURL('image/png'), false);
        }
      } catch (_) {
        resolve(false);
      }
    });
  }

  async function captureCierreTableCanvas(mode) {
    var tableCard = document.getElementById('cierre-table-card');
    var sourceTable = tableCard && tableCard.querySelector('table');
    if (!sourceTable) return null;
    if (typeof html2canvas !== 'function' && typeof window.pbvcEnsureHtml2Canvas === 'function') {
      try { await window.pbvcEnsureHtml2Canvas(); } catch (_) {}
    }
    if (typeof html2canvas !== 'function') return null;

    var isLight = document.body && document.body.classList && document.body.classList.contains('theme-light');
    var bg = isLight ? '#FFFFFF' : '#0F172A';
    var isMobileMode = mode === 'mobile';

    var host = document.createElement('div');
    host.style.cssText = [
      'position:fixed',
      'left:-99999px',
      'top:0',
      'padding:16px',
      'background:' + bg,
      'width:' + (isMobileMode ? '720px' : Math.max(sourceTable.scrollWidth + 32, 980) + 'px')
    ].join(';');

    var titleBar = document.createElement('div');
    titleBar.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;font-family:Inter,system-ui,sans-serif;color:' + (isLight ? '#0F172A' : '#F8FAFC');
    titleBar.innerHTML = '\
      <strong style="font-size:14px;">PORTAFOLIO.BVC · Cierre del Día (' + (isMobileMode ? 'Compacto' : 'Completo') + ')</strong>\
      <span style="font-size:11px;opacity:0.75;">' + new Date().toLocaleDateString('es-VE') + '</span>\
    ';

    var tableClone = sourceTable.cloneNode(true);
    tableClone.style.minWidth = '100%';
    tableClone.style.width = '100%';
    tableClone.querySelectorAll('th, td, thead, tbody, tr').forEach(function (el) {
      el.style.position = 'static';
      el.style.left = 'auto';
      el.style.top = 'auto';
      el.style.transform = 'none';
      el.style.maxWidth = 'none';
      el.style.whiteSpace = isMobileMode ? 'normal' : 'nowrap';
    });

    if (isMobileMode) {
      var hideCols = new Set([3, 4, 6, 7]);
      tableClone.querySelectorAll('tr').forEach(function (tr) {
        Array.from(tr.children).forEach(function (cell, idx) {
          if (hideCols.has(idx)) cell.style.display = 'none';
        });
      });
    }

    tableClone.querySelectorAll('img').forEach(function (img) {
      img.setAttribute('crossorigin', 'anonymous');
    });

    host.appendChild(titleBar);
    host.appendChild(tableClone);
    document.body.appendChild(host);

    var runCapture = function (opts) { return html2canvas(host, opts); };
    try {
      return await runCapture({
        backgroundColor: bg,
        scale: isMobileMode ? 1.5 : 2,
        useCORS: true,
        allowTaint: false,
        logging: false
      });
    } catch (_) {
      try {
        return await runCapture({
          backgroundColor: bg,
          scale: 1,
          useCORS: false,
          allowTaint: true,
          logging: false
        });
      } catch (err) {
        console.error('Error al capturar tabla PNG:', err);
        return null;
      }
    } finally {
      host.remove();
    }
  }

  async function exportCierrePngBothFormats() {
    if (isExportingCierrePng) return;
    if (typeof html2canvas !== 'function' && typeof window.pbvcEnsureHtml2Canvas === 'function') {
      try { await window.pbvcEnsureHtml2Canvas(); } catch (_) {}
    }
    if (typeof html2canvas !== 'function') {
      if (typeof showToast === 'function') showToast('html2canvas no está disponible.', 'error');
      return;
    }

    var prevMode = pizarraViewMode;
    var tableWrap = document.querySelector('#cierre-table-card .overflow-x-auto');
    var wasHidden = tableWrap && tableWrap.classList.contains('hidden');

    isExportingCierrePng = true;
    var btn = document.getElementById('btn-export-cierre-png-both');
    if (btn) btn.disabled = true;
    if (typeof showToast === 'function') showToast('Generando PNG (Completo y Compacto)...');

    try {
      syncCierreTableHeader();
      if (tableWrap && wasHidden) tableWrap.classList.remove('hidden');

      var stamp = new Date().toISOString().slice(0, 10);
      var fullCanvas = await captureCierreTableCanvas('full');
      var okCount = 0;
      if (fullCanvas && await downloadCanvasPng(fullCanvas, 'cierre-bvc-completo-' + stamp + '.png')) okCount++;

      await new Promise(function (r) { setTimeout(r, 350); });

      var mobileCanvas = await captureCierreTableCanvas('mobile');
      if (mobileCanvas && await downloadCanvasPng(mobileCanvas, 'cierre-bvc-compacto-' + stamp + '.png')) okCount++;

      if (typeof showToast === 'function') {
        if (okCount > 0) showToast('Exportación lista (' + okCount + '/2 PNG).');
        else showToast('No se pudo exportar el PNG (posible bloqueo de logos externos).', 'error');
      }
    } finally {
      if (tableWrap && wasHidden && prevMode !== 'expanded') tableWrap.classList.add('hidden');
      if (btn) btn.disabled = false;
      isExportingCierrePng = false;
    }
  }

  function openStockDetailModal(ticker) {
    var tk = String(ticker || '').toUpperCase().trim();
    var modal = document.getElementById('stock-detail-modal');
    if (!modal || !tk) return;

    ensureDetailStyles();
    ensureModalProShell();
    destroyDetailCharts();
    activeDetailTicker = tk;

    var rows = typeof getNormalizedMarketRows === 'function' ? getNormalizedMarketRows() : [];
    var row = rows.find(function (r) { return r.ticker === tk; }) || {
      ticker: tk, price_bs: 0, change_pct: 0, volume_bs: 0, volume_shares: 0,
      bid_price: 0, bid_vol: 0, ask_price: 0, ask_vol: 0
    };
    var fullName = (typeof KNOWN_NAMES !== 'undefined' && KNOWN_NAMES[tk]) || tk;
    var sector = (typeof TICKER_SECTORS !== 'undefined' && TICKER_SECTORS[tk]) || 'Otros';
    var par = Math.max(1, Number((state && state.macro && state.macro.parallel) || 1));
    var bcv = Math.max(1, Number((state && state.macro && state.macro.bcv) || 1));
    var favs = getFavSet();
    var isin = VERIFIED_ISIN[tk] || '—';

    var histObj = getTickerHistorySeries(tk, row.price_bs);
    var dbSma = Number((histObj.mRow && histObj.mRow.sma20) || 0);
    var ta = computeTechnicalAnalysis(histObj.series, row, dbSma);
    activeDetailPayload = { tk: tk, row: row, fullName: fullName, sector: sector, par: par, bcv: bcv, isin: isin, ta: ta };

    // Header
    var logoEl = document.getElementById('sd-logo');
    if (logoEl && typeof getCompanyLogoHtml === 'function') logoEl.innerHTML = getCompanyLogoHtml(tk);
    var elTicker = document.getElementById('sd-ticker');
    if (elTicker) elTicker.textContent = tk;
    var elSector = document.getElementById('sd-sector');
    if (elSector) elSector.textContent = sector;
    var elName = document.getElementById('sd-name');
    if (elName) elName.textContent = isin !== '—' ? (fullName + ' · ISIN ' + isin) : fullName;

    var gBadge = document.getElementById('sd-global-badge');
    if (gBadge) {
      gBadge.className = pillClass(ta.globalTone);
      gBadge.textContent = ta.globalLabel;
    }

    var favBtn = document.getElementById('sd-fav-btn');
    if (favBtn) {
      var isFav = favs.has(tk);
      favBtn.textContent = isFav ? '★ Favorito' : '☆ Favorito';
      favBtn.className = isFav
        ? 'rounded-lg border border-amber-400 bg-amber-500/20 px-2 py-0.5 text-xs font-bold text-amber-300'
        : 'rounded-lg border border-slate-700 bg-slate-900 px-2 py-0.5 text-xs font-bold text-slate-400 hover:border-amber-400';
      favBtn.onclick = function () { toggleFavorite(tk); };
    }

    // Banner de precio
    var elPrice = document.getElementById('sd-price-bs');
    if (elPrice) elPrice.textContent = 'Bs. ' + fmtNum(row.price_bs, 2);
    var chgEl = document.getElementById('sd-chg-pct');
    if (chgEl) {
      chgEl.textContent = (row.change_pct > 0 ? '+' : '') + fmtNum(row.change_pct, 2) + '%';
      chgEl.className = 'text-sm font-extrabold ' + (row.change_pct > 0 ? 'text-[#10B981]' : (row.change_pct < 0 ? 'text-rose-400' : 'text-sky-300'));
    }
    var elPar = document.getElementById('sd-price-par');
    if (elPar) elPar.textContent = 'Par: $' + fmtNum(row.price_bs / par, 2);
    var elBcv = document.getElementById('sd-price-bcv');
    if (elBcv) elBcv.textContent = 'BCV: $' + fmtNum(row.price_bs / bcv, 2);
    var elPrev = document.getElementById('sd-prev-close');
    if (elPrev) elPrev.textContent = 'Cierre prev.: Bs. ' + fmtNum(ta.prevCloseEst, 2);

    // ===== TAB 1: Resumen y Rango =====
    var elRangeTitle = document.getElementById('sd-range-title');
    if (elRangeTitle) elRangeTitle.textContent = 'Rango del Período (' + ta.sessions + (ta.sessions === 1 ? ' sesión)' : ' sesiones)');
    var elRangePos = document.getElementById('sd-range-pos');
    if (elRangePos) elRangePos.textContent = fmtNum(ta.rangePosPct, 0) + '% del rango';
    var elRangeDot = document.getElementById('sd-range-dot');
    if (elRangeDot) elRangeDot.style.left = Math.max(2, Math.min(98, ta.rangePosPct)) + '%';
    var elRangeMin = document.getElementById('sd-range-min');
    if (elRangeMin) elRangeMin.textContent = 'Bs. ' + fmtNum(ta.periodLow, 2);
    var elRangeAvg = document.getElementById('sd-range-avg');
    if (elRangeAvg) elRangeAvg.textContent = 'Bs. ' + fmtNum(ta.periodAvg, 2);
    var elRangeMax = document.getElementById('sd-range-max');
    if (elRangeMax) elRangeMax.textContent = 'Bs. ' + fmtNum(ta.periodHigh, 2);

    // 4 KPIs
    var elSmaT = document.getElementById('sd-pro-sma-title');
    if (elSmaT) elSmaT.textContent = 'SMA' + ta.sma20N;
    var elSmaV = document.getElementById('sd-pro-sma-val');
    if (elSmaV) elSmaV.textContent = ta.sma20Val > 0 ? 'Bs. ' + fmtNum(ta.sma20Val, 2) : '—';
    var elSmaD = document.getElementById('sd-pro-sma-diff');
    if (elSmaD) elSmaD.textContent = ta.sma20Val > 0 ? ((ta.diffSma20 >= 0 ? '+' : '') + fmtNum(ta.diffSma20, 2) + '% vs SMA') : '—';

    var sp = ta.spread;
    var elSp = document.getElementById('sd-pro-spread');
    if (elSp) elSp.textContent = sp ? (fmtNum(sp.pct, 2) + '%') : '—';
    var elSpL = document.getElementById('sd-pro-spread-lbl');
    if (elSpL) elSpL.textContent = sp ? sp.label : 'Sin puntas';

    var elVolBs = document.getElementById('sd-pro-vol-bs');
    if (elVolBs) elVolBs.textContent = 'Bs. ' + fmtNum(row.volume_bs, 2);
    var elVolSh = document.getElementById('sd-pro-vol-sh');
    if (elVolSh) elVolSh.textContent = fmtNum(row.volume_shares, 0) + ' títulos';

    var holding = (state && Array.isArray(state.holdings) ? state.holdings : []).find(function (h) { return h.ticker === tk; });
    var elPosV = document.getElementById('sd-pro-pos-val');
    if (elPosV) elPosV.textContent = holding ? (fmtNum(holding.shares, 0) + ' títulos') : 'Sin posición';
    var elPosS = document.getElementById('sd-pro-pos-sub');
    if (elPosS) elPosS.textContent = holding ? ('$' + fmtNum((holding.shares * row.price_bs) / par, 2) + ' Par.') : 'No está en cartera';

    var elChartSub = document.getElementById('sd-pro-chart-sub');
    if (elChartSub) {
      elChartSub.textContent = ta.sessions >= 2
        ? (ta.labels[0] + ' → ' + ta.labels[ta.labels.length - 1] + ' (' + ta.sessions + ' ses.)')
        : 'Último cierre disponible';
    }

    // Métricas del Período
    var metricsBox = document.getElementById('sd-period-metrics');
    if (metricsBox) {
      var pVarCls = ta.periodVarPct > 0 ? 'text-[#10B981]' : (ta.periodVarPct < 0 ? 'text-rose-400' : 'text-slate-300');
      var mItems = [
        { k: 'Sesiones', v: String(ta.sessions) },
        { k: 'Primer cierre', v: 'Bs. ' + fmtNum(ta.firstClose, 2) },
        { k: 'Último cierre', v: 'Bs. ' + fmtNum(ta.lastPrice, 2) },
        { k: 'Variación período', v: (ta.periodVarPct > 0 ? '+' : '') + fmtNum(ta.periodVarPct, 2) + '%', cls: pVarCls },
        { k: 'Máximo período', v: 'Bs. ' + fmtNum(ta.periodHigh, 2) },
        { k: 'Mínimo período', v: 'Bs. ' + fmtNum(ta.periodLow, 2) },
        { k: 'Promedio', v: 'Bs. ' + fmtNum(ta.periodAvg, 2) },
        { k: 'Cierre previo est.', v: 'Bs. ' + fmtNum(ta.prevCloseEst, 2) }
      ];
      metricsBox.innerHTML = mItems.map(function (it) {
        return '<div class="sd-mini-card"><div class="text-[9.5px] uppercase text-slate-400">' + it.k + '</div><div class="mt-0.5 font-extrabold ' + (it.cls || 'text-white') + '">' + it.v + '</div></div>';
      }).join('');
    }

    // ===== TAB 2: Indicadores =====
    var elRsiTitle = document.getElementById('sd-rsi-chart-title');
    if (elRsiTitle) elRsiTitle.textContent = 'RSI (' + ta.rsi.period + ')';
    var elRsiBadge = document.getElementById('sd-rsi-chart-badge');
    if (elRsiBadge) {
      elRsiBadge.className = pillClass(ta.cards.rsiTone);
      elRsiBadge.textContent = ta.cards.rsiVal + ' · ' + ta.cards.rsiSub;
    }

    var elMacdTitle = document.getElementById('sd-macd-chart-title');
    if (elMacdTitle) elMacdTitle.textContent = ta.macd.label;
    var elMacdBadge = document.getElementById('sd-macd-chart-badge');
    if (elMacdBadge) {
      elMacdBadge.className = pillClass(ta.cards.momTone);
      elMacdBadge.textContent = ta.cards.momVal;
    }

    var elConfChip = document.getElementById('sd-confluence-chip');
    if (elConfChip) {
      elConfChip.className = pillClass(ta.globalTone);
      elConfChip.textContent = ta.counts.bull + ' alcistas · ' + ta.counts.bear + ' bajistas · ' + ta.counts.neut + ' neutras';
    }

    var indTbody = document.getElementById('sd-indicators-tbody');
    if (indTbody) {
      indTbody.innerHTML = ta.indicators.map(function (ind) {
        return '<tr>' +
          '<td class="font-semibold text-slate-200">' + ind.name + '</td>' +
          '<td class="font-bold text-white whitespace-nowrap">' + ind.val + '</td>' +
          '<td style="text-align:right"><span class="' + pillClass(ind.tone) + '">' + ind.reading + '</span></td>' +
        '</tr>';
      }).join('');
    }

    // ===== TAB 3: Lectura y Ficha =====
    var elSumBadge = document.getElementById('sd-summary-badge');
    if (elSumBadge) {
      elSumBadge.className = pillClass(ta.globalTone);
      elSumBadge.textContent = ta.globalLabel;
    }
    var elSumTxt = document.getElementById('sd-summary-text');
    if (elSumTxt) elSumTxt.textContent = ta.summaryText;

    var sumCardsEl = document.getElementById('sd-summary-cards');
    if (sumCardsEl) {
      var c = ta.cards;
      var cardsList = [
        { title: 'RSI (' + ta.rsi.period + ')', val: c.rsiVal, sub: c.rsiSub, tone: c.rsiTone },
        { title: 'Tendencia', val: c.trendVal, sub: c.trendSub, tone: c.trendTone },
        { title: 'Volatilidad', val: c.volVal, sub: c.volSub, tone: c.volTone },
        { title: 'Spread / Liquidez', val: c.spreadVal, sub: c.spreadSub, tone: c.spreadTone },
        { title: 'Momentum', val: c.momVal, sub: c.momSub, tone: c.momTone },
        { title: 'Confluencia', val: c.confVal, sub: c.confSub, tone: c.confTone }
      ];
      sumCardsEl.innerHTML = cardsList.map(function (item) {
        var valColor = item.tone === 'bull' ? 'text-[#10B981]' : (item.tone === 'bear' ? 'text-rose-400' : (item.tone === 'warn' ? 'text-amber-400' : 'text-sky-300'));
        return '<div class="sd-mini-card">' +
          '<div class="text-[9.5px] font-bold uppercase text-slate-400">' + item.title + '</div>' +
          '<div class="mt-0.5 text-xs font-extrabold ' + valColor + '">' + item.val + '</div>' +
          '<div class="text-[10px] text-slate-400">' + item.sub + '</div>' +
        '</div>';
      }).join('');
    }

    // Libro de Órdenes visual
    var bookSpEl = document.getElementById('sd-book-spread');
    if (bookSpEl) bookSpEl.textContent = sp ? ('Spread: ' + fmtNum(sp.pct, 2) + '% (' + sp.label + ')') : 'Spread: Sin puntas';
    var bookBox = document.getElementById('sd-orderbook-box');
    if (bookBox) {
      var bidVol = Number(row.bid_vol || 0);
      var askVol = Number(row.ask_vol || 0);
      var totBookVol = bidVol + askVol;
      var bidPct = totBookVol > 0 ? Math.round((bidVol / totBookVol) * 100) : 0;
      var askPct = totBookVol > 0 ? (100 - bidPct) : 0;
      bookBox.innerHTML =
        '<div class="sd-mini-card space-y-1.5">' +
          '<div class="flex items-center justify-between text-[10.5px]">' +
            '<span class="font-bold text-[#10B981]">BID (Compra)</span>' +
            '<span class="text-slate-400">' + (totBookVol > 0 ? bidPct + '% prof.' : '—') + '</span>' +
          '</div>' +
          '<div class="flex items-baseline justify-between">' +
            '<span class="text-sm font-extrabold text-[#10B981]">' + (row.bid_price > 0 ? 'Bs. ' + fmtNum(row.bid_price, 2) : '—') + '</span>' +
            '<span class="text-[11px] font-semibold text-slate-300">' + (bidVol > 0 ? fmtNum(bidVol, 0) + ' tít.' : 'Vol: —') + '</span>' +
          '</div>' +
          '<div class="sd-book-bar-wrap"><div style="width:' + bidPct + '%;height:100%;background:#10B981;border-radius:999px;"></div></div>' +
        '</div>' +
        '<div class="sd-mini-card space-y-1.5">' +
          '<div class="flex items-center justify-between text-[10.5px]">' +
            '<span class="font-bold text-rose-400">ASK (Venta)</span>' +
            '<span class="text-slate-400">' + (totBookVol > 0 ? askPct + '% prof.' : '—') + '</span>' +
          '</div>' +
          '<div class="flex items-baseline justify-between">' +
            '<span class="text-sm font-extrabold text-rose-400">' + (row.ask_price > 0 ? 'Bs. ' + fmtNum(row.ask_price, 2) : '—') + '</span>' +
            '<span class="text-[11px] font-semibold text-slate-300">' + (askVol > 0 ? fmtNum(askVol, 0) + ' tít.' : 'Vol: —') + '</span>' +
          '</div>' +
          '<div class="sd-book-bar-wrap"><div style="width:' + askPct + '%;height:100%;background:#F43F5E;border-radius:999px;"></div></div>' +
        '</div>';
    }

    // Ficha de la Emisora
    var factsEl = document.getElementById('sd-issuer-facts');
    if (factsEl) {
      var posParUsd = holding ? ('$' + fmtNum((holding.shares * row.price_bs) / par, 2)) : '—';
      var posBcvUsd = holding ? ('$' + fmtNum((holding.shares * row.price_bs) / bcv, 2)) : '—';
      var factsList = [
        { k: 'Emisora', v: fullName },
        { k: 'Ticker / Sector', v: tk + ' · ' + sector },
        { k: 'Estado BVC', v: 'ACTIVO', cls: 'text-[#10B981]' },
        { k: 'Código ISIN', v: isin },
        { k: 'Tu Posición', v: holding ? (fmtNum(holding.shares, 0) + ' títulos') : 'Sin posición' },
        { k: 'Valor Posición', v: holding ? ('Par ' + posParUsd + ' · BCV ' + posBcvUsd) : '—' }
      ];
      factsEl.innerHTML = factsList.map(function (f) {
        return '<div class="sd-mini-card"><div class="text-[9.5px] uppercase text-slate-400">' + f.k + '</div><div class="mt-0.5 font-bold ' + (f.cls || 'text-white') + ' break-words">' + f.v + '</div></div>';
      }).join('');
    }

    // Botón Registrar Compra / Venta
    var tradeBtn = document.getElementById('sd-btn-trade');
    if (tradeBtn) {
      tradeBtn.onclick = function () {
        destroyDetailCharts();
        modal.classList.add('hidden');
        modal.classList.remove('flex');
        if (typeof switchTab === 'function') switchTab('inversion');
        var sel = document.getElementById('trade-ticker');
        if (sel) sel.value = tk;
        var nm = document.getElementById('trade-name');
        if (nm) nm.value = fullName;
        var pr = document.getElementById('trade-price');
        if (pr && row.price_bs > 0) pr.value = Number(row.price_bs).toFixed(2);
      };
    }

    modal.classList.remove('hidden');
    modal.classList.add('flex');
    setActiveDetailTab('resumen');
  }

  function renderCierreBvc() {
    var tbody = document.getElementById('cierre-tbody');
    if (!tbody || typeof getNormalizedMarketRows !== 'function') return;

    syncCierreTableHeader();

    var retiredSet = (typeof window !== 'undefined' && Array.isArray(window.BVC_RETIRED_TICKERS))
      ? new Set(window.BVC_RETIRED_TICKERS.map(function (x) { return String(x).toUpperCase().trim(); }))
      : new Set(['ABC.B']);
    var allRows = getNormalizedMarketRows().filter(function (r) {
      return !retiredSet.has(String(r.ticker || '').toUpperCase().trim());
    });
    var favs = getFavSet();
    var bcv = Math.max(1, Number((state && state.macro && state.macro.bcv) || 1));
    var par = Math.max(1, Number((state && state.macro && state.macro.parallel) || 1));

    var upCount = allRows.filter(function (r) { return r.change_pct > 0.004; }).length;
    var downCount = allRows.filter(function (r) { return r.change_pct < -0.004; }).length;
    var flatCount = allRows.length - upCount - downCount;
    var totShares = allRows.reduce(function (a, r) { return a + Number(r.volume_shares || 0); }, 0);
    var totBs = allRows.reduce(function (a, r) { return a + Number(r.volume_bs || 0); }, 0);

    var elIbc = document.getElementById('cierre-ibc');
    var elUp = document.getElementById('cierre-up-count');
    var elDown = document.getElementById('cierre-down-count');
    var elFlat = document.getElementById('cierre-flat-count');
    var elSh = document.getElementById('cierre-vol-shares');
    var elBs = document.getElementById('cierre-vol-bs');
    var elUsd = document.getElementById('cierre-vol-usd');

    if (elIbc) elIbc.textContent = fmtNum((state && state.macro && state.macro.ibc) || 0, 2);
    if (elUp) elUp.textContent = String(upCount);
    if (elDown) elDown.textContent = String(downCount);
    if (elFlat) elFlat.textContent = String(flatCount);
    if (elSh) elSh.textContent = fmtNum(totShares, 0);
    if (elBs) elBs.textContent = 'Bs. ' + fmtNum(totBs, 2);
    if (elUsd) elUsd.textContent = 'BCV: $' + fmtNum(totBs / bcv, 2) + ' · Par: $' + fmtNum(totBs / par, 2);

    var renderTop3 = function (id, list, isVol) {
      var box = document.getElementById(id);
      if (!box) return;
      box.innerHTML = list.length === 0
        ? '<p class="text-slate-500">Sin movimientos.</p>'
        : list.map(function (r) {
          var chgCls = r.change_pct > 0 ? 'text-[#10B981]' : (r.change_pct < 0 ? 'text-rose-400' : 'text-slate-400');
          return '<div data-open-stock="' + r.ticker + '" class="flex cursor-pointer items-center justify-between rounded-lg bg-slate-950/70 px-2.5 py-1.5 hover:bg-slate-800/70">' +
            '<span class="font-bold text-white">' + r.ticker + ' <span class="text-[10px] font-normal text-slate-400">Bs. ' + fmtNum(r.price_bs, 2) + '</span></span>' +
            '<span class="font-extrabold ' + (isVol ? 'text-amber-300' : chgCls) + '">' + (isVol ? 'Bs. ' + fmtNum(r.volume_bs, 0) : (r.change_pct > 0 ? '+' : '') + fmtNum(r.change_pct, 2) + '%') + '</span>' +
          '</div>';
        }).join('');
    };

    renderTop3('cierre-top-up', allRows.filter(function (r) { return r.change_pct > 0; }).sort(function (a, b) { return b.change_pct - a.change_pct; }).slice(0, 3), false);
    renderTop3('cierre-top-down', allRows.filter(function (r) { return r.change_pct < 0; }).sort(function (a, b) { return a.change_pct - b.change_pct; }).slice(0, 3), false);
    renderTop3('cierre-top-vol', allRows.filter(function (r) { return r.volume_bs > 0; }).sort(function (a, b) { return b.volume_bs - a.volume_bs; }).slice(0, 3), true);

    var hmGrid = document.getElementById('cierre-heatmap-grid');
    if (hmGrid) {
      hmGrid.innerHTML = allRows.map(function (r) {
        var bg = r.change_pct > 0.004
          ? 'bg-emerald-500/20 border-emerald-500/40 text-[#10B981]'
          : (r.change_pct < -0.004 ? 'bg-rose-500/20 border-rose-500/40 text-rose-300' : 'bg-slate-800/70 border-slate-700 text-slate-300');
        return '<div data-open-stock="' + r.ticker + '" class="cursor-pointer rounded-xl border p-2 text-center transition hover:scale-[1.02] ' + bg + '">' +
          '<div class="text-xs font-extrabold text-white">' + r.ticker + '</div>' +
          '<div class="text-[11px] font-bold">' + (r.change_pct > 0 ? '+' : '') + fmtNum(r.change_pct, 2) + '%</div>' +
          '<div class="text-[9.5px] text-slate-300">Bs. ' + fmtNum(r.price_bs, 2) + '</div>' +
        '</div>';
      }).join('');
    }

    var searchEl = document.getElementById('cierre-search');
    var q = (searchEl && searchEl.value ? searchEl.value : '').toUpperCase().trim();
    var rows = allRows.filter(function (r) {
      if (cierreFavOnly && !favs.has(r.ticker)) return false;
      if (cierreQuickFilter === 'operadas_hoy') {
        if (!(Number(r.volume_shares || 0) > 0 || Number(r.volume_bs || 0) > 0 || Math.abs(Number(r.change_pct || 0)) > 0.004)) return false;
      } else if (cierreQuickFilter === 'spread_sano') {
        var sp = typeof getSpreadInfo === 'function' ? getSpreadInfo(r.bid_price, r.ask_price) : null;
        if (!sp || !/sano/i.test(String(sp.label || ''))) return false;
      } else if (cierreQuickFilter === 'bajo_sma20') {
        var smaInfo = getTickerSmaInfo(r.ticker, r.price_bs);
        if (!(smaInfo.sma > 0 && r.price_bs > 0 && r.price_bs < smaInfo.sma)) return false;
      } else if (cierreQuickFilter === 'caidas_5') {
        if (!(Number(r.change_pct || 0) <= -5)) return false;
      } else if (cierreQuickFilter === 'mayor_vol') {
        if (!(Number(r.volume_bs || 0) > 0)) return false;
      }
      if (!q) return true;
      var nm = ((typeof KNOWN_NAMES !== 'undefined' && KNOWN_NAMES[r.ticker]) || '').toUpperCase();
      return r.ticker.includes(q) || nm.includes(q);
    });
    if (cierreQuickFilter === 'mayor_vol' || cierreQuickFilter === 'operadas_hoy') {
      rows = rows.slice().sort(function (a, b) { return Number(b.volume_bs || 0) - Number(a.volume_bs || 0); });
    } else if (cierreQuickFilter === 'caidas_5') {
      rows = rows.slice().sort(function (a, b) { return Number(a.change_pct || 0) - Number(b.change_pct || 0); });
    } else if (cierreQuickFilter === 'bajo_sma20') {
      rows = rows.slice().sort(function (a, b) {
        var sa = getTickerSmaInfo(a.ticker, a.price_bs).sma || 0;
        var sb = getTickerSmaInfo(b.ticker, b.price_bs).sma || 0;
        var da = sa > 0 ? (a.price_bs - sa) / sa : 0;
        var db = sb > 0 ? (b.price_bs - sb) / sb : 0;
        return da - db;
      });
    }

    var favBtn = document.getElementById('btn-cierre-fav-filter');
    if (favBtn) favBtn.textContent = '★ Favoritos (' + favs.size + ')';

    var tableHeaderControls = favBtn && favBtn.parentElement;
    if (tableHeaderControls && !document.getElementById('pizarra-view-toggle')) {
      var modeWrap = document.createElement('div');
      modeWrap.id = 'pizarra-view-toggle';
      modeWrap.className = 'inline-flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-[11px] font-bold';
      modeWrap.innerHTML = '\
        <button type="button" data-pizarra-mode="compact" class="rounded-md bg-[#2563EB] px-2.5 py-1 text-white">Compacta</button>\
        <button type="button" data-pizarra-mode="expanded" class="rounded-md px-2.5 py-1 text-slate-300 hover:text-white">Ampliada</button>\
      ';
      tableHeaderControls.insertBefore(modeWrap, favBtn);
    }
    var modeWrapEl = document.getElementById('pizarra-view-toggle');
    if (modeWrapEl) {
      modeWrapEl.querySelectorAll('[data-pizarra-mode]').forEach(function (b) {
        var active = b.dataset.pizarraMode === pizarraViewMode;
        b.className = active
          ? 'rounded-md bg-[#2563EB] px-2.5 py-1 text-white'
          : 'rounded-md px-2.5 py-1 text-slate-300 hover:text-white';
      });
    }
    var totLbl = document.getElementById('cierre-total-rows');
    if (totLbl) totLbl.textContent = rows.length + ' títulos';

    var tableCard = document.getElementById('cierre-table-card');
    if (tableCard) {
      var chipsBar = document.getElementById('cierre-screener-chips');
      var chipsDef = [
        { key: 'all', label: 'Todos' },
        { key: 'operadas_hoy', label: 'Operadas hoy' },
        { key: 'spread_sano', label: 'Spread Sano' },
        { key: 'bajo_sma20', label: 'Bajo SMA20' },
        { key: 'caidas_5', label: 'Caídas ≥ 5%' },
        { key: 'mayor_vol', label: 'Mayor Volumen' }
      ];
      if (!chipsBar) {
        chipsBar = document.createElement('div');
        chipsBar.id = 'cierre-screener-chips';
        chipsBar.className = 'flex flex-wrap items-center gap-1.5 pb-1';
        var tableWrapRef = tableCard.querySelector('.overflow-x-auto');
        var cardsRef = document.getElementById('cierre-mobile-cards');
        var anchor = cardsRef || tableWrapRef;
        if (anchor) tableCard.insertBefore(chipsBar, anchor);
        else tableCard.appendChild(chipsBar);
      }
      chipsBar.innerHTML = chipsDef.map(function (c) {
        var active = cierreQuickFilter === c.key;
        var cls = active
          ? 'rounded-full border border-[#2563EB] bg-[#2563EB]/20 px-2.5 py-1 text-[11px] font-bold text-[#60A5FA]'
          : 'rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:border-[#2563EB]/60';
        return '<button type="button" data-cierre-chip="' + c.key + '" class="' + cls + '">' + c.label + '</button>';
      }).join('');
    }
    var cardsGrid = document.getElementById('cierre-mobile-cards');
    if (tableCard && !cardsGrid) {
      cardsGrid = document.createElement('div');
      cardsGrid.id = 'cierre-mobile-cards';
      cardsGrid.className = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-3';
      var tableWrap = tableCard.querySelector('.overflow-x-auto');
      if (tableWrap) tableCard.insertBefore(cardsGrid, tableWrap);
    }

    var tableWrapEl = tableCard && tableCard.querySelector('.overflow-x-auto');
    var isExpanded = pizarraViewMode === 'expanded';

    if (tableWrapEl) tableWrapEl.classList.toggle('hidden', !isExpanded);

    if (cardsGrid) {
      cardsGrid.classList.toggle('hidden', isExpanded);
      cardsGrid.className = isExpanded
        ? 'hidden'
        : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-3';
      if (!isExpanded) {
        cardsGrid.innerHTML = rows.length === 0
          ? '<p class="col-span-full py-4 text-center text-xs text-slate-500">No hay títulos que coincidan.</p>'
          : rows.map(function (r) {
            var fullName = (typeof KNOWN_NAMES !== 'undefined' && KNOWN_NAMES[r.ticker]) || r.ticker;
            var isFav = favs.has(r.ticker);
            var chgCls = r.change_pct > 0 ? 'text-[#10B981]' : (r.change_pct < 0 ? 'text-rose-400' : 'text-slate-300');
            var sp = typeof getSpreadInfo === 'function' ? getSpreadInfo(r.bid_price, r.ask_price) : null;
            var smaInfo = getTickerSmaInfo(r.ticker, r.price_bs);
            var diffSma = smaInfo.sma > 0 ? (((r.price_bs - smaInfo.sma) / smaInfo.sma) * 100) : 0;
            var logo = typeof getCompanyLogoHtml === 'function' ? getCompanyLogoHtml(r.ticker, 'sm') : '';
            var spreadTxt = sp ? (sp.label + ' (' + fmtNum(sp.pct, 1) + '%)') : '—';
            return '<div class="rounded-xl border border-slate-800 bg-slate-900/75 p-3 space-y-2">' +
              '<div class="flex items-start justify-between gap-2">' +
                '<div class="flex items-center gap-2 min-w-0">' +
                  '<button type="button" data-toggle-fav="' + r.ticker + '" class="text-sm font-bold ' + (isFav ? 'text-amber-400' : 'text-slate-500') + '">' + (isFav ? '★' : '☆') + '</button>' +
                  logo +
                  '<div data-open-stock="' + r.ticker + '" class="min-w-0 cursor-pointer">' +
                    '<div class="text-xs font-extrabold text-white">' + r.ticker + '</div>' +
                    '<div class="truncate text-[10.5px] text-slate-400">' + fullName + '</div>' +
                  '</div>' +
                '</div>' +
                '<div data-open-stock="' + r.ticker + '" class="text-right cursor-pointer shrink-0">' +
                  '<div class="text-[10px] font-semibold uppercase text-slate-400">PRECIO</div>' +
                  '<div class="text-xs font-extrabold text-white">Bs. ' + fmtNum(r.price_bs, 2) + '</div>' +
                  '<div class="text-[11px] font-extrabold ' + chgCls + '">' + (r.change_pct > 0 ? '+' : '') + fmtNum(r.change_pct, 2) + '% · $' + fmtNum(r.price_bs / par, 2) + ' Par.</div>' +
                '</div>' +
              '</div>' +
              '<div class="grid grid-cols-2 gap-2 border-t border-slate-800/80 pt-2 text-[10.5px]">' +
                '<div><span class="text-slate-400 block">Bid (Compra) / Ask (Venta)</span><span class="font-bold text-[#10B981]">' + (r.bid_price > 0 ? 'Bs. ' + fmtNum(r.bid_price, 2) : '—') + '</span> <span class="text-slate-500">/</span> <span class="font-bold text-rose-400">' + (r.ask_price > 0 ? 'Bs. ' + fmtNum(r.ask_price, 2) : '—') + '</span><span class="block text-[9.5px] text-slate-400">Vol. Bid: ' + (r.bid_vol > 0 ? fmtNum(r.bid_vol, 0) : '—') + ' · Ask: ' + (r.ask_vol > 0 ? fmtNum(r.ask_vol, 0) : '—') + '</span></div>' +
                '<div class="text-right"><span class="text-slate-400 block">SMA20 · Spread</span><span class="font-bold text-sky-300">' + (smaInfo.sma > 0 ? 'Bs. ' + fmtNum(smaInfo.sma, 2) : '—') + '</span> <span class="text-[9.5px] text-slate-400">(' + (smaInfo.sma > 0 ? (diffSma >= 0 ? '+' : '') + fmtNum(diffSma, 1) + '%' : '—') + ')</span><span class="block text-[10px] text-slate-300">Spread: <strong>' + spreadTxt + '</strong></span></div>' +
              '</div>' +
              '<div class="flex items-center justify-between border-t border-slate-800/60 pt-1.5 text-[10.5px] text-slate-300">' +
                '<span>Títulos: <strong class="text-white">' + fmtNum(r.volume_shares, 0) + '</strong></span>' +
                '<span>Monto: <strong class="text-amber-300">Bs. ' + fmtNum(r.volume_bs, 2) + '</strong></span>' +
              '</div>' +
            '</div>';
          }).join('');
      }
    }

    tbody.innerHTML = rows.map(function (r) {
      var fullName = (typeof KNOWN_NAMES !== 'undefined' && KNOWN_NAMES[r.ticker]) || r.ticker;
      var isFav = favs.has(r.ticker);
      var chgCls = r.change_pct > 0 ? 'text-[#10B981]' : (r.change_pct < 0 ? 'text-rose-400' : 'text-slate-400');
      var sp = typeof getSpreadInfo === 'function' ? getSpreadInfo(r.bid_price, r.ask_price) : null;
      var smaInfo = getTickerSmaInfo(r.ticker, r.price_bs);
      var logo = typeof getCompanyLogoHtml === 'function' ? getCompanyLogoHtml(r.ticker, 'sm') : '';
      return '<tr class="hover:bg-slate-800/40">' +
        '<td class="sticky-col-symbol py-2 pr-3 pl-1">' +
          '<div class="flex items-center gap-2 min-w-0">' +
            '<button type="button" data-toggle-fav="' + r.ticker + '" class="text-xs shrink-0 ' + (isFav ? 'text-amber-400' : 'text-slate-500 hover:text-amber-300') + '">' + (isFav ? '★' : '☆') + '</button>' +
            logo +
            '<div data-open-stock="' + r.ticker + '" class="min-w-0 cursor-pointer leading-tight">' +
              '<div class="font-bold text-white hover:text-sky-300">' + r.ticker + '</div>' +
              '<div class="truncate text-[10px] text-slate-400 max-w-[155px] sm:max-w-[210px]">' + fullName + '</div>' +
            '</div>' +
          '</div>' +
        '</td>' +
        '<td class="py-2 pr-2 text-right font-bold text-white whitespace-nowrap">Bs. ' + fmtNum(r.price_bs, 2) + '</td>' +
        '<td class="py-2 pr-2 text-right font-semibold text-[#10B981] whitespace-nowrap">' + (r.bid_price > 0 ? 'Bs. ' + fmtNum(r.bid_price, 2) : '—') + '</td>' +
        '<td class="py-2 pr-2 text-right font-semibold text-rose-400 whitespace-nowrap">' + (r.ask_price > 0 ? 'Bs. ' + fmtNum(r.ask_price, 2) : '—') + '</td>' +
        '<td class="py-2 pr-2 text-center whitespace-nowrap">' + (sp ? '<span class="rounded-full px-2 py-0.5 text-[10px] font-bold ' + sp.cls + '">' + sp.label + '</span>' : '—') + '</td>' +
        '<td class="py-2 pr-2 text-right font-bold ' + chgCls + ' whitespace-nowrap">' + (r.change_pct > 0 ? '+' : '') + fmtNum(r.change_pct, 2) + '%</td>' +
        '<td class="py-2 pr-2 text-right font-semibold text-sky-300 whitespace-nowrap">' + (smaInfo.sma > 0 ? 'Bs. ' + fmtNum(smaInfo.sma, 2) : '—') + '</td>' +
        '<td class="py-2 pr-2 text-right text-slate-300 whitespace-nowrap">' + fmtNum(r.volume_shares, 0) + '</td>' +
        '<td class="py-2 text-right font-semibold text-amber-300 whitespace-nowrap">Bs. ' + fmtNum(r.volume_bs, 2) + '</td>' +
      '</tr>';
    }).join('');
  }

  var searchInput = document.getElementById('cierre-search');
  if (searchInput) searchInput.addEventListener('input', renderCierreBvc);

  document.addEventListener('click', function (e) {
    var sdTabBtn = e.target.closest('[data-sd-tab]');
    if (sdTabBtn) {
      setActiveDetailTab(sdTabBtn.dataset.sdTab);
      return;
    }
    var exportBtn = e.target.closest('#btn-export-cierre-png-both');
    if (exportBtn) {
      e.preventDefault();
      exportCierrePngBothFormats();
      return;
    }
    var chipBtn = e.target.closest('[data-cierre-chip]');
    if (chipBtn) {
      var next = chipBtn.dataset.cierreChip || 'all';
      cierreQuickFilter = (cierreQuickFilter === next && next !== 'all') ? 'all' : next;
      renderCierreBvc();
      return;
    }
    var modeBtn = e.target.closest('[data-pizarra-mode]');
    if (modeBtn) {
      pizarraViewMode = modeBtn.dataset.pizarraMode === 'expanded' ? 'expanded' : 'compact';
      renderCierreBvc();
      return;
    }
    var favBtn = e.target.closest('[data-toggle-fav]');
    if (favBtn) {
      e.stopPropagation();
      toggleFavorite(favBtn.dataset.toggleFav);
      return;
    }
    var openBtn = e.target.closest('[data-open-stock]');
    if (openBtn) {
      openStockDetailModal(openBtn.dataset.openStock);
    }
  });

  var favFilterBtn = document.getElementById('btn-cierre-fav-filter');
  if (favFilterBtn) {
    favFilterBtn.addEventListener('click', function () {
      cierreFavOnly = !cierreFavOnly;
      renderCierreBvc();
    });
  }

  var closeBtn = document.getElementById('btn-close-stock-detail');
  if (closeBtn) {
    closeBtn.addEventListener('click', function () {
      destroyDetailCharts();
      activeDetailTicker = null;
      var m = document.getElementById('stock-detail-modal');
      if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
    });
  }

  window.getTickerSmaInfo = getTickerSmaInfo;
  window.renderCierreBvc = renderCierreBvc;
  window.openStockDetailModal = openStockDetailModal;
})();
