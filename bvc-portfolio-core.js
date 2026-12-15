/*
 * Archivo: bvc-portfolio-core.js
 * Version: 2026-12-15 (v1.0.0)
 * Cambio clave: Extrae calculo de cartera, reconstruccion de lotes/splits/dividendos,
 * historico de paralelo en cache y ventana temporal de graficas fuera de index.html.
 */

(function () {
  function num(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : (fallback === undefined ? 0 : fallback);
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.macro && Array.isArray(parsed.holdings)) {
          return parsed;
        }
      }
    } catch (e) {}
    return JSON.parse(JSON.stringify(DEFAULT_STATE));
  }

  function saveState() {
    try {
      if (typeof state !== 'undefined' && state && typeof state === 'object') {
        state.stateUpdatedAt = Date.now();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      }
    } catch (e) {}
    if (typeof pushToCloud === 'function') {
      try { pushToCloud(); } catch (e) {}
    }
  }

  function getSpreadInfo(bidPrice, askPrice) {
    const b = num(bidPrice, 0);
    const a = num(askPrice, 0);
    if (b <= 0 || a <= 0 || a < b) return null;
    const pct = ((a - b) / a) * 100;
    if (pct < 2) {
      return { pct, label: 'Sano', cls: 'bg-emerald-500/15 text-[#10B981] ring-1 ring-emerald-500/35' };
    }
    if (pct <= 5) {
      return { pct, label: 'Moderado', cls: 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/35' };
    }
    return { pct, label: 'Caro', cls: 'bg-rose-500/15 text-rose-400 ring-1 ring-rose-500/35' };
  }

  function recomputeHoldingsFromTrades() {
    if (typeof state === 'undefined' || !state || !Array.isArray(state.trades)) return;
    const prevPrices = {};
    const prevNames = {};
    (state.holdings || []).forEach((h) => {
      prevPrices[h.ticker] = h.currentPrice;
      prevNames[h.ticker] = h.name;
    });

    const map = {};
    const ordered = state.trades
      .map((t, idx) => ({ t, idx }))
      .sort((a, b) => String(a.t.date || '').localeCompare(String(b.t.date || '')) || (a.idx - b.idx))
      .map((x) => x.t);

    const namesDict = (typeof KNOWN_NAMES !== 'undefined' && KNOWN_NAMES) ? KNOWN_NAMES : {};

    ordered.forEach((t) => {
      if (!t || !t.ticker) return;
      const ticker = String(t.ticker).toUpperCase().trim();
      if (!map[ticker]) {
        map[ticker] = {
          ticker,
          name: t.name || prevNames[ticker] || namesDict[ticker] || ticker,
          shares: 0,
          currentPrice: prevPrices[ticker] || num(t.price, 0),
          investedBs: 0,
          investedUsd: 0,
          investedUsdBcv: 0
        };
      }
      const h = map[ticker];
      const sh = num(t.shares, 0);
      const pr = num(t.price, 0);
      const tBs = num(t.totalBs, 0);
      if (t.type === 'BUY') {
        h.shares += sh;
        h.investedBs += tBs;
        h.investedUsd += num(t.totalUsd, 0);
        const bcvFallback = Math.max(0.01, num(state.macro && state.macro.bcv, 1));
        h.investedUsdBcv += num(t.totalUsdBcv, num(t.rateBcv, 0) > 0 ? tBs / num(t.rateBcv, 1) : tBs / bcvFallback);
        if (!prevPrices[ticker] && pr > 0) h.currentPrice = pr;
      } else if (t.type === 'STOCK_DIV') {
        h.shares += sh;
      } else if (t.type === 'SPLIT') {
        const f = Math.max(1, pr || 1);
        h.shares = Number((h.shares * f).toFixed(4));
      } else if (t.type === 'REVERSE_SPLIT') {
        const f = Math.max(1, pr || 1);
        h.shares = Number((h.shares / f).toFixed(4));
      } else {
        const sellRatio = h.shares > 0 ? Math.min(1, sh / h.shares) : 1;
        h.shares = Math.max(0, h.shares - sh);
        h.investedBs = Math.max(0, h.investedBs * (1 - sellRatio));
        h.investedUsd = Math.max(0, h.investedUsd * (1 - sellRatio));
        h.investedUsdBcv = Math.max(0, h.investedUsdBcv * (1 - sellRatio));
      }
    });

    state.holdings = Object.values(map).filter((h) => h.shares > 0);
  }

  function computePortfolio() {
    const macro = (typeof state !== 'undefined' && state && state.macro) ? state.macro : {};
    const bcv = Math.max(1, num(macro.bcv, 1));
    const parallel = Math.max(1, num(macro.parallel, bcv));
    const holdings = (typeof state !== 'undefined' && Array.isArray(state.holdings)) ? state.holdings : [];

    let totalCurrentBs = 0;
    let totalInvestedBs = 0;
    let totalInvestedUsd = 0;
    let totalInvestedUsdBcv = 0;

    const rows = holdings.map((h) => {
      const valBs = num(h.shares, 0) * num(h.currentPrice, 0);
      const invBs = num(h.investedBs, 0);
      const invUsd = num(h.investedUsd, invBs / parallel);
      const invUsdBcv = num(h.investedUsdBcv, invBs / bcv);
      totalCurrentBs += valBs;
      totalInvestedBs += invBs;
      totalInvestedUsd += invUsd;
      totalInvestedUsdBcv += invUsdBcv;
      const valUsdParallel = valBs / parallel;
      const returnPct = invUsd > 0 ? ((valUsdParallel - invUsd) / invUsd) * 100 : 0;
      return {
        ...h,
        valBs,
        invBs,
        invUsd,
        valUsdBcv: valBs / bcv,
        valUsdParallel,
        returnPct
      };
    });

    rows.forEach((r) => {
      r.weightPct = totalCurrentBs > 0 ? (r.valBs / totalCurrentBs) * 100 : 0;
    });

    const totalUsdBcv = totalCurrentBs / bcv;
    const totalUsdParallel = totalCurrentBs / parallel;
    const gainUsd = totalUsdParallel - totalInvestedUsd;
    const gainPct = totalInvestedUsd > 0 ? (gainUsd / totalInvestedUsd) * 100 : 0;
    const gainUsdBcv = totalUsdBcv - totalInvestedUsdBcv;

    return {
      rows,
      totalCurrentBs,
      totalInvestedBs,
      totalInvestedUsd,
      totalInvestedUsdBcv,
      totalUsdBcv,
      totalUsdParallel,
      gainUsd,
      gainUsdBcv,
      gainPct,
      gapPct: ((parallel - bcv) / bcv) * 100
    };
  }

  function getTargetWeightsMap(rows) {
    const n = Array.isArray(rows) ? rows.length : 0;
    const equal = n > 0 ? 100 / n : 0;
    const custom = (typeof state !== 'undefined' && state && state.targetWeights) ? state.targetWeights : {};
    const hasCustom = (rows || []).some((r) => num(custom[r.ticker], 0) > 0);
    const map = {};
    if (!hasCustom) {
      (rows || []).forEach((r) => { map[r.ticker] = equal; });
      return { map, isCustom: false };
    }
    let sum = 0;
    (rows || []).forEach((r) => { sum += Math.max(0, num(custom[r.ticker], 0)); });
    (rows || []).forEach((r) => {
      const raw = Math.max(0, num(custom[r.ticker], 0));
      map[r.ticker] = sum > 0 ? (raw / sum) * 100 : equal;
    });
    return { map, isCustom: true };
  }

  function getTickerBidAsk(ticker) {
    const tk = String(ticker || '').toUpperCase().trim();
    const list = (typeof state !== 'undefined' && Array.isArray(state.marketPricesList)) ? state.marketPricesList : [];
    const row = list.find((r) => String(r.ticker || '').toUpperCase().trim() === tk);
    return {
      bidPrice: num(row && row.bid_price, 0),
      bidVol: num(row && row.bid_vol, 0),
      askPrice: num(row && row.ask_price, 0),
      askVol: num(row && row.ask_vol, 0)
    };
  }

  function getNormalizedMarketRows() {
    const namesDict = (typeof KNOWN_NAMES !== 'undefined' && KNOWN_NAMES) ? KNOWN_NAMES : {};
    const list = (typeof state !== 'undefined' && Array.isArray(state.marketPricesList) && state.marketPricesList.length > 0)
      ? state.marketPricesList
      : Object.keys(namesDict).map((tk) => ({
          ticker: tk,
          price_bs: typeof getLivePriceBs === 'function' ? getLivePriceBs(tk) : 0,
          change_pct: 0,
          volume_bs: 0
        }));

    return list
      .filter((r) => r && r.ticker && num(r.price_bs, 0) > 0)
      .map((r) => {
        const pBs = num(r.price_bs, 0);
        const vBs = num(r.volume_bs, 0);
        const rawShares = num(r.volume_shares || r.shares_traded, 0);
        const vShares = rawShares > 0 ? rawShares : (pBs > 0 && vBs > 0 ? Math.round(vBs / pBs) : 0);
        return {
          ticker: String(r.ticker).toUpperCase().trim(),
          price_bs: pBs,
          change_pct: num(r.change_pct, 0),
          volume_bs: vBs,
          volume_shares: vShares,
          shares_exact: rawShares > 0,
          bid_price: num(r.bid_price, 0),
          bid_vol: num(r.bid_vol, 0),
          ask_price: num(r.ask_price, 0),
          ask_vol: num(r.ask_vol, 0)
        };
      });
  }

  function shiftMonthsStr(dateStr, deltaMonths) {
    const d = new Date(String(dateStr) + 'T00:00:00');
    d.setMonth(d.getMonth() + deltaMonths);
    return d.toISOString().slice(0, 10);
  }

  function thinDatesForDisplay(dates, rangeMonths) {
    if (!dates || dates.length <= 2 || !rangeMonths || rangeMonths === 0) return dates;
    const lastDate = dates[dates.length - 1];
    const lastMs = new Date(lastDate + 'T00:00:00').getTime();
    const oneWeekAgoMs = lastMs - (7 * 86400000);
    const out = [dates[0]];
    let lastKeptMs = new Date(dates[0] + 'T00:00:00').getTime();
    for (let i = 1; i < dates.length; i++) {
      const d = dates[i];
      const dMs = new Date(d + 'T00:00:00').getTime();
      if (dMs >= oneWeekAgoMs) {
        out.push(d);
        lastKeptMs = dMs;
      } else if (dMs - lastKeptMs >= 14 * 86400000) {
        out.push(d);
        lastKeptMs = dMs;
      }
    }
    return out;
  }

  function applySlidingWindow(allDates, rangeMonths, stepOffset) {
    if (!allDates || allDates.length === 0) return { dates: [], canPrev: false, canNext: false };
    const minDate = allDates[0];
    const maxDate = allDates[allDates.length - 1];
    if (!rangeMonths || rangeMonths <= 0) {
      return { dates: allDates, canPrev: false, canNext: false };
    }
    const offset = Math.max(0, num(stepOffset, 0));
    let endDate = offset === 0 ? maxDate : shiftMonthsStr(maxDate, -offset * 2);
    let startDate = shiftMonthsStr(endDate, -rangeMonths);
    if (startDate < minDate) {
      startDate = minDate;
      const minPlusRange = shiftMonthsStr(minDate, rangeMonths);
      if (endDate < minPlusRange && minPlusRange <= maxDate) endDate = minPlusRange;
    }
    const filtered = allDates.filter((d) => d >= startDate && d <= endDate);
    const dates = filtered.length >= 2 ? filtered : allDates;
    const canPrev = dates[0] > minDate;
    const canNext = offset > 0 && dates[dates.length - 1] < maxDate;
    return { dates: thinDatesForDisplay(dates, rangeMonths), canPrev, canNext };
  }

  function loadParallelCacheFromStorage() {
    if (typeof cachedHistParalelo !== 'undefined' && Array.isArray(cachedHistParalelo) && cachedHistParalelo.length > 0) {
      return cachedHistParalelo;
    }
    try {
      const raw = localStorage.getItem('bvc_hist_paralelo_cache');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          if (typeof cachedHistParalelo !== 'undefined') cachedHistParalelo = parsed;
          return parsed;
        }
      }
    } catch (e) {}
    return null;
  }

  function getCachedParallelRateAtDate(dateStr) {
    const todayStr = typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10);
    if (dateStr >= todayStr) return num(state && state.macro && state.macro.parallel, 0) || null;
    const arr = loadParallelCacheFromStorage();
    if (!Array.isArray(arr) || arr.length === 0) return null;
    let best = null;
    for (const row of arr) {
      const f = String(row.fecha).slice(0, 10);
      const v = num(row.valor || row.promedio || row.venta || row.compra, 0);
      if (f <= dateStr && v > 0) best = v;
      else if (f > dateStr) break;
    }
    return best;
  }

  window.loadState = loadState;
  window.saveState = saveState;
  window.getSpreadInfo = getSpreadInfo;
  window.recomputeHoldingsFromTrades = recomputeHoldingsFromTrades;
  window.computePortfolio = computePortfolio;
  window.getTargetWeightsMap = getTargetWeightsMap;
  window.getTickerBidAsk = getTickerBidAsk;
  window.getNormalizedMarketRows = getNormalizedMarketRows;
  window.shiftMonthsStr = shiftMonthsStr;
  window.thinDatesForDisplay = thinDatesForDisplay;
  window.applySlidingWindow = applySlidingWindow;
  window.loadParallelCacheFromStorage = loadParallelCacheFromStorage;
  window.getCachedParallelRateAtDate = getCachedParallelRateAtDate;
})();
