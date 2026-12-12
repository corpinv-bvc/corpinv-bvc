// bvc-breakeven-alerts.js
// Modulo externo: Precio de salida sin perder (equilibrio neto) por accion en Bs. y USD,
// Ganancia cobrada en efectivo (caja) vs. ganancia abierta en acciones (papel)
// y Alertas ampliadas (caidas, precio objetivo, SMA y spread).
// Adaptado a Modo Oscuro y Modo Claro (theme-light) con lenguaje claro para cualquier lector.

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

  function fSignedUsd(val) {
    const abs = Math.abs(num(val, 0));
    return (val >= 0 ? '+$' : '-$') + fNum(abs, 2);
  }

  function fSignedBs(val) {
    const abs = Math.abs(num(val, 0));
    return (val >= 0 ? '+Bs. ' : '-Bs. ') + fNum(abs, 2);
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

  function getSmaForTicker(ticker, priceBs) {
    const tk = String(ticker || '').toUpperCase().trim();
    if (typeof getTickerSmaInfo === 'function') {
      try {
        const info = getTickerSmaInfo(tk, priceBs);
        if (info && num(info.sma, 0) > 0) {
          return { n: info.n || 20, sma: num(info.sma, 0) };
        }
      } catch (e) {}
    }
    const list = (typeof state !== 'undefined' && Array.isArray(state.marketPricesList)) ? state.marketPricesList : [];
    const row = list.find((r) => String(r?.ticker || '').toUpperCase().trim() === tk);
    if (row && num(row.sma20, 0) > 0) {
      return { n: 20, sma: num(row.sma20, 0) };
    }
    return null;
  }

  function getSpreadTag(bidPrice, askPrice) {
    const b = num(bidPrice, 0);
    const a = num(askPrice, 0);
    if (b <= 0 || a <= 0 || a < b) return null;
    const pct = ((a - b) / a) * 100;
    const light = isLight();
    if (pct < 2) return { pct, label: 'Sano', cls: light ? 'text-emerald-700' : 'text-[#10B981]' };
    if (pct <= 5) return { pct, label: 'Moderado', cls: light ? 'text-amber-700' : 'text-amber-300' };
    return { pct, label: 'Caro', cls: light ? 'text-rose-600' : 'text-rose-400' };
  }

  function computeNetBreakevenAndRealized() {
    const st = (typeof state !== 'undefined' && state) ? state : {};
    const trades = Array.isArray(st.trades) ? st.trades : [];
    const dividends = Array.isArray(st.dividends) ? st.dividends : [];
    const holdings = Array.isArray(st.holdings) ? st.holdings : [];
    const { par, bcv } = getRates();
    const exitFeeRate = getExitFeeRate();
    const entryFeeRate = getEntryFeeRate();

    const curPriceMap = {};
    const curNameMap = {};
    holdings.forEach((h) => {
      if (!h || !h.ticker) return;
      const tk = String(h.ticker).toUpperCase().trim();
      curPriceMap[tk] = num(h.currentPrice, 0);
      curNameMap[tk] = h.name || tk;
    });

    const ordered = trades
      .map((t, idx) => ({ t, idx }))
      .sort((a, b) => String(a.t.date || '').localeCompare(String(b.t.date || '')) || (a.idx - b.idx))
      .map((x) => x.t);

    const lotsByTicker = {};
    const realizedBsByTicker = {};
    const realizedUsdParByTicker = {};
    const realizedUsdBcvByTicker = {};
    const cashDivBsByTicker = {};
    const cashDivUsdParByTicker = {};
    const cashDivUsdBcvByTicker = {};

    const ensureTk = (tk) => {
      if (!lotsByTicker[tk]) lotsByTicker[tk] = [];
      if (!(tk in realizedBsByTicker)) realizedBsByTicker[tk] = 0;
      if (!(tk in realizedUsdParByTicker)) realizedUsdParByTicker[tk] = 0;
      if (!(tk in realizedUsdBcvByTicker)) realizedUsdBcvByTicker[tk] = 0;
      if (!(tk in cashDivBsByTicker)) cashDivBsByTicker[tk] = 0;
      if (!(tk in cashDivUsdParByTicker)) cashDivUsdParByTicker[tk] = 0;
      if (!(tk in cashDivUsdBcvByTicker)) cashDivUsdBcvByTicker[tk] = 0;
    };

    ordered.forEach((t) => {
      if (!t || !t.ticker) return;
      const tk = String(t.ticker).toUpperCase().trim();
      ensureTk(tk);
      const type = String(t.type || 'BUY').toUpperCase();
      const sh = num(t.shares, 0);
      const pr = num(t.price, 0);
      const grossBs = sh * pr;
      const explicitFee = num(t.fee, -1);
      const feeBs = explicitFee >= 0
        ? explicitFee
        : (type === 'BUY' ? grossBs * entryFeeRate : (type === 'SELL' ? grossBs * exitFeeRate : 0));

      const tPar = Math.max(0.01, num(t.rateParallel, par));
      const tBcv = Math.max(0.01, num(t.rateBcv, bcv));

      if (type === 'BUY' && sh > 0) {
        const netCostBs = num(t.totalBs, grossBs + feeBs);
        const netCostUsdPar = num(t.totalUsd, netCostBs / tPar);
        const netCostUsdBcv = num(t.totalUsdBcv, netCostBs / tBcv);
        lotsByTicker[tk].push({
          shares: sh,
          costBsPerShare: netCostBs / sh,
          costUsdParPerShare: netCostUsdPar / sh,
          costUsdBcvPerShare: netCostUsdBcv / sh
        });
      } else if (type === 'STOCK_DIV' && sh > 0) {
        lotsByTicker[tk].push({
          shares: sh,
          costBsPerShare: 0,
          costUsdParPerShare: 0,
          costUsdBcvPerShare: 0
        });
      } else if (type === 'SPLIT' && sh > 0) {
        const factor = Math.max(1, pr || 1);
        lotsByTicker[tk].forEach((lot) => {
          lot.shares = lot.shares * factor;
          lot.costBsPerShare = lot.costBsPerShare / factor;
          lot.costUsdParPerShare = lot.costUsdParPerShare / factor;
          lot.costUsdBcvPerShare = lot.costUsdBcvPerShare / factor;
        });
      } else if (type === 'REVERSE_SPLIT' && sh > 0) {
        const factor = Math.max(1, pr || 1);
        lotsByTicker[tk].forEach((lot) => {
          lot.shares = lot.shares / factor;
          lot.costBsPerShare = lot.costBsPerShare * factor;
          lot.costUsdParPerShare = lot.costUsdParPerShare * factor;
          lot.costUsdBcvPerShare = lot.costUsdBcvPerShare * factor;
        });
      } else if (type === 'SELL' && sh > 0) {
        const netProceedsBs = num(t.totalBs, Math.max(0, grossBs - feeBs));
        const netProceedsUsdPar = netProceedsBs / tPar;
        const netProceedsUsdBcv = netProceedsBs / tBcv;

        let remainingToSell = sh;
        let soldCostBs = 0;
        let soldCostUsdPar = 0;
        let soldCostUsdBcv = 0;

        for (let i = 0; i < lotsByTicker[tk].length && remainingToSell > 0; i++) {
          const lot = lotsByTicker[tk][i];
          if (lot.shares <= 0) continue;
          const take = Math.min(lot.shares, remainingToSell);
          soldCostBs += take * lot.costBsPerShare;
          soldCostUsdPar += take * lot.costUsdParPerShare;
          soldCostUsdBcv += take * lot.costUsdBcvPerShare;
          lot.shares -= take;
          remainingToSell -= take;
        }
        lotsByTicker[tk] = lotsByTicker[tk].filter((l) => l.shares > 1e-8);

        realizedBsByTicker[tk] += (netProceedsBs - soldCostBs);
        realizedUsdParByTicker[tk] += (netProceedsUsdPar - soldCostUsdPar);
        realizedUsdBcvByTicker[tk] += (netProceedsUsdBcv - soldCostUsdBcv);
      }
    });

    dividends.forEach((d) => {
      if (!d || !d.ticker || d.mode === 'SHARES') return;
      const tk = String(d.ticker).toUpperCase().trim();
      ensureTk(tk);
      const amtBs = num(d.amountBs, 0);
      if (amtBs <= 0) return;
      const dPar = Math.max(0.01, num(d.rateParallel, par));
      const dBcv = Math.max(0.01, num(d.rateBcv, bcv));
      cashDivBsByTicker[tk] += amtBs;
      cashDivUsdParByTicker[tk] += amtBs / dPar;
      cashDivUsdBcvByTicker[tk] += amtBs / dBcv;
    });

    const allTickers = new Set([
      ...holdings.map((h) => String(h.ticker || '').toUpperCase().trim()),
      ...Object.keys(realizedBsByTicker),
      ...Object.keys(cashDivBsByTicker)
    ]);

    let totalRealizedBs = 0;
    let totalRealizedUsdPar = 0;
    let totalRealizedUsdBcv = 0;
    let totalUnrealizedUsdPar = 0;
    let totalUnrealizedUsdBcv = 0;
    let totalUnrealizedBs = 0;

    const perHolding = [];

    allTickers.forEach((tk) => {
      if (!tk) return;
      ensureTk(tk);
      const hObj = holdings.find((x) => String(x.ticker || '').toUpperCase().trim() === tk);
      const curSh = hObj ? num(hObj.shares, 0) : lotsByTicker[tk].reduce((s, l) => s + l.shares, 0);
      const curPrBs = hObj ? num(hObj.currentPrice, 0) : num(curPriceMap[tk], 0);
      const name = curNameMap[tk] || (typeof KNOWN_NAMES !== 'undefined' && KNOWN_NAMES[tk]) || tk;

      const remCostBs = lotsByTicker[tk].reduce((s, l) => s + (l.shares * l.costBsPerShare), 0);
      const remCostUsdPar = lotsByTicker[tk].reduce((s, l) => s + (l.shares * l.costUsdParPerShare), 0);
      const remCostUsdBcv = lotsByTicker[tk].reduce((s, l) => s + (l.shares * l.costUsdBcvPerShare), 0);

      const divBs = cashDivBsByTicker[tk] || 0;
      const divUsdPar = cashDivUsdParByTicker[tk] || 0;
      const divUsdBcv = cashDivUsdBcvByTicker[tk] || 0;

      const relBs = (realizedBsByTicker[tk] || 0) + divBs;
      const relUsdPar = (realizedUsdParByTicker[tk] || 0) + divUsdPar;
      const relUsdBcv = (realizedUsdBcvByTicker[tk] || 0) + divUsdBcv;

      totalRealizedBs += relBs;
      totalRealizedUsdPar += relUsdPar;
      totalRealizedUsdBcv += relUsdBcv;

      if (curSh > 0) {
        const curValBs = curSh * curPrBs;
        const curValUsdPar = curValBs / par;
        const curValUsdBcv = curValBs / bcv;

        const unrlUsdPar = curValUsdPar - remCostUsdPar;
        const unrlUsdBcv = curValUsdBcv - remCostUsdBcv;
        const unrlBs = curValBs - remCostBs;

        totalUnrealizedUsdPar += unrlUsdPar;
        totalUnrealizedUsdBcv += unrlUsdBcv;
        totalUnrealizedBs += unrlBs;

        const denom = Math.max(0.0001, curSh * (1 - exitFeeRate));
        const beBs = Math.max(0, (remCostBs - divBs) / denom);
        const beUsdPar = beBs / par;
        const beUsdBcv = beBs / bcv;

        const distPct = beBs > 0 ? (((curPrBs - beBs) / beBs) * 100) : 0;

        perHolding.push({
          ticker: tk,
          name,
          shares: curSh,
          currentPriceBs: curPrBs,
          beBs,
          beUsdPar,
          beUsdBcv,
          distPct,
          unrealizedUsdPar: unrlUsdPar,
          realizedUsdPar: relUsdPar,
          divBs
        });
      }
    });

    perHolding.sort((a, b) => (b.shares * b.currentPriceBs) - (a.shares * a.currentPriceBs));

    return {
      totalRealizedBs,
      totalRealizedUsdPar,
      totalRealizedUsdBcv,
      totalUnrealizedBs,
      totalUnrealizedUsdPar,
      totalUnrealizedUsdBcv,
      perHolding
    };
  }

  function getPriceTargetsMap() {
    if (typeof state === 'undefined' || !state) return {};
    if (!state.priceTargets || typeof state.priceTargets !== 'object') state.priceTargets = {};
    return state.priceTargets;
  }

  function renderExpandedOpportunityAlerts() {
    const box = document.getElementById('opportunity-alerts-banner');
    if (!box) return;

    const marketRows = (typeof getNormalizedMarketRows === 'function') ? getNormalizedMarketRows() : [];
    const holdings = (typeof state !== 'undefined' && Array.isArray(state.holdings)) ? state.holdings : [];
    const myTickers = new Set(holdings.map((h) => String(h.ticker || '').toUpperCase().trim()));
    const targets = getPriceTargetsMap();
    const light = isLight();

    const chipCls = light
      ? 'border-slate-300 bg-white text-slate-900 shadow-2xs'
      : 'border-amber-400/40 bg-slate-950/75 text-white';
    const titleAmber = light ? 'text-amber-800' : 'text-amber-300';
    const titleGreen = light ? 'text-emerald-700' : 'text-[#10B981]';
    const titleSky = light ? 'text-sky-800' : 'text-sky-300';
    const titleMuted = light ? 'text-slate-800' : 'text-slate-200';
    const subMuted = light ? 'text-slate-600' : 'text-slate-400';
    const redCls = light ? 'text-rose-600' : 'text-rose-400';

    const dips = marketRows
      .filter((r) => num(r.change_pct, 0) <= -5)
      .sort((a, b) => num(a.change_pct, 0) - num(b.change_pct, 0));

    const targetHits = [];
    marketRows.forEach((r) => {
      const tk = r.ticker;
      const tgt = num(targets[tk], 0);
      if (tgt > 0 && r.price_bs <= tgt) {
        targetHits.push({ ticker: tk, price: r.price_bs, target: tgt });
      }
    });

    const belowSmaHits = [];
    marketRows.forEach((r) => {
      if (!myTickers.has(r.ticker)) return;
      const smaInfo = getSmaForTicker(r.ticker, r.price_bs);
      if (smaInfo && smaInfo.sma > 0 && r.price_bs < smaInfo.sma * 0.96) {
        const diff = ((r.price_bs - smaInfo.sma) / smaInfo.sma) * 100;
        belowSmaHits.push({ ticker: r.ticker, price: r.price_bs, sma: smaInfo.sma, n: smaInfo.n, diff });
      }
    });

    const spreadSignals = marketRows
      .filter((r) => myTickers.has(r.ticker) && num(r.bid_price, 0) > 0 && num(r.ask_price, 0) > 0)
      .map((r) => {
        const sp = getSpreadTag(r.bid_price, r.ask_price);
        return sp ? { ticker: r.ticker, ...sp } : null;
      })
      .filter((x) => x && x.pct > 2);

    if (dips.length === 0 && targetHits.length === 0 && belowSmaHits.length === 0 && spreadSignals.length === 0) {
      box.classList.add('hidden');
      return;
    }

    const sections = [];

    if (dips.length > 0) {
      const chips = dips.slice(0, 6).map((r) => {
        const mine = myTickers.has(r.ticker) ? ` <span class="${titleGreen}">★ Tu cartera</span>` : '';
        const sp = getSpreadTag(r.bid_price, r.ask_price);
        const spNote = sp ? ` · <span class="${sp.cls}">Spread ${fNum(sp.pct, 1)}% (${sp.label})</span>` : '';
        return `<span class="inline-flex flex-wrap items-center gap-1 rounded-lg border ${chipCls} px-2 py-1 text-[11px] font-bold">${r.ticker} <span class="${redCls}">${fNum(r.change_pct, 2)}%</span> (Bs. ${fNum(r.price_bs, 2)})${spNote}${mine}</span>`;
      }).join(' ');
      sections.push(`<div><div class="font-extrabold ${titleAmber} mb-1">🎯 Alerta de Oportunidad (-5% o más hoy):</div><div class="flex flex-wrap gap-1.5">${chips}</div></div>`);
    }

    if (targetHits.length > 0) {
      const tChips = targetHits.slice(0, 6).map((t) =>
        `<span class="inline-flex items-center gap-1 rounded-lg border ${chipCls} px-2 py-1 text-[11px] font-bold">${t.ticker} <span class="${titleGreen}">Bs. ${fNum(t.price, 2)}</span> <span class="text-[10px] ${subMuted}">(Meta ≤ Bs. ${fNum(t.target, 2)})</span></span>`
      ).join(' ');
      sections.push(`<div><div class="font-extrabold ${titleGreen} mb-1">🔔 Precio Meta Alcanzado:</div><div class="flex flex-wrap gap-1.5">${tChips}</div></div>`);
    }

    if (belowSmaHits.length > 0) {
      const mChips = belowSmaHits.slice(0, 5).map((m) =>
        `<span class="inline-flex items-center gap-1 rounded-lg border ${chipCls} px-2 py-1 text-[11px] font-bold">${m.ticker} <span class="${titleSky}">${fNum(m.diff, 1)}% vs SMA${m.n}</span> <span class="text-[10px] ${subMuted}">(SMA Bs. ${fNum(m.sma, 2)})</span></span>`
      ).join(' ');
      sections.push(`<div><div class="font-extrabold ${titleSky} mb-1">📉 Descuento frente al Promedio Móvil:</div><div class="flex flex-wrap gap-1.5">${mChips}</div></div>`);
    }

    if (spreadSignals.length > 0) {
      const sChips = spreadSignals.slice(0, 5).map((s) => {
        const hint = s.pct > 5 ? ' · Usa orden limitada' : ' · Liquidez aceptable';
        return `<span class="inline-flex items-center gap-1 rounded-lg border ${chipCls} px-2 py-1 text-[11px] font-bold">${s.ticker} <span class="${s.cls}">Spread ${fNum(s.pct, 1)}% (${s.label})</span><span class="text-[10px] font-normal ${light ? 'text-slate-700' : 'text-slate-300'}">${hint}</span></span>`;
      }).join(' ');
      sections.push(`<div><div class="font-extrabold ${titleMuted} mb-1">💧 Lectura de Puntas / Liquidez en tu Cartera:</div><div class="flex flex-wrap gap-1.5">${sChips}</div></div>`);
    }

    box.innerHTML = `<div class="space-y-2.5">${sections.join('')}</div>`;
    box.classList.remove('hidden');
  }

  function ensureBreakevenCard() {
    let card = document.getElementById('breakeven-realized-card');
    if (card) return card;

    const advisorCard = document.getElementById('advisor-card');
    const resumenSection = document.getElementById('tab-resumen');
    if (!resumenSection) return null;

    card = document.createElement('div');
    card.id = 'breakeven-realized-card';
    card.className = 'glass-card rounded-2xl border-sky-500/35 p-4 sm:p-5 space-y-4';
    card.innerHTML = `
      <div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between border-b border-slate-200/80 dark:border-slate-800/80 pb-3">
        <div class="space-y-0.5">
          <h2 id="be-card-title" class="text-sm sm:text-base font-extrabold text-white">Precio de Salida Sin Perder · Efectivo Cobrado vs. Cartera Actual</h2>
          <p id="be-card-sub" class="text-[11.5px] leading-snug text-slate-400">Te muestra desde qué precio vendes sin perder (tras descontar comisión de salida del 5,74%, dividendos en efectivo y splits) y cuánto ya cobraste frente a lo que está abierto.</p>
        </div>
        <span id="be-exit-pill" class="self-start sm:self-auto shrink-0 rounded-full bg-sky-500/15 px-2.5 py-1 text-[10px] font-bold text-sky-300 ring-1 ring-sky-500/30">Comisión de venta: 5,74%</span>
      </div>

      <div id="be-cash-vs-paper-grid" class="grid grid-cols-1 gap-2.5 sm:grid-cols-2"></div>

      <div id="be-holdings-container" class="space-y-2.5"></div>
    `;

    if (advisorCard && advisorCard.parentNode === resumenSection) {
      advisorCard.insertAdjacentElement('afterend', card);
    } else {
      resumenSection.appendChild(card);
    }
    return card;
  }

  function renderBreakevenAndRealizedCard() {
    const card = ensureBreakevenCard();
    if (!card) return;

    const light = isLight();
    const titleEl = document.getElementById('be-card-title');
    const subEl = document.getElementById('be-card-sub');
    const pillEl = document.getElementById('be-exit-pill');

    if (titleEl) titleEl.className = `text-sm sm:text-base font-extrabold ${light ? 'text-slate-900' : 'text-white'}`;
    if (subEl) subEl.className = `text-[11.5px] leading-snug ${light ? 'text-slate-600' : 'text-slate-400'}`;
    if (pillEl) {
      pillEl.className = light
        ? 'self-start sm:self-auto shrink-0 rounded-full bg-sky-100 px-2.5 py-1 text-[10px] font-bold text-sky-800 ring-1 ring-sky-300'
        : 'self-start sm:self-auto shrink-0 rounded-full bg-sky-500/15 px-2.5 py-1 text-[10px] font-bold text-sky-300 ring-1 ring-sky-500/30';
    }

    const stats = computeNetBreakevenAndRealized();
    const gridEl = document.getElementById('be-cash-vs-paper-grid');
    const listEl = document.getElementById('be-holdings-container');
    if (!gridEl || !listEl) return;

    const relUsdCls = stats.totalRealizedUsdPar >= 0
      ? (light ? 'text-emerald-700' : 'text-[#10B981]')
      : (light ? 'text-rose-600' : 'text-rose-400');
    const unrlUsdCls = stats.totalUnrealizedUsdPar >= 0
      ? (light ? 'text-emerald-700' : 'text-[#10B981]')
      : (light ? 'text-rose-600' : 'text-rose-400');

    const boxCls = light
      ? 'rounded-xl border border-slate-200 bg-slate-50/90 p-3.5 space-y-1'
      : 'rounded-xl border border-slate-800 bg-slate-900/65 p-3.5 space-y-1';
    const tagCls = light
      ? 'rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700'
      : 'rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300';
    const relLblCls = light ? 'text-sky-800' : 'text-sky-300';
    const unrlLblCls = light ? 'text-amber-800' : 'text-amber-300';
    const metaCls = light ? 'text-slate-600' : 'text-slate-400';
    const strongMetaCls = light ? 'text-slate-900' : 'text-slate-200';

    gridEl.innerHTML = `
      <div class="${boxCls}">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[10.5px] font-extrabold uppercase tracking-wider ${relLblCls}">Ya Cobrado (Efectivo)</span>
          <span class="${tagCls}">Ventas cerradas + Dividendos</span>
        </div>
        <div class="text-base sm:text-xl font-black ${relUsdCls}">${fSignedUsd(stats.totalRealizedUsdPar)} <span class="text-xs font-semibold ${metaCls}">Par.</span></div>
        <div class="text-[10.5px] ${metaCls}">BCV: <strong class="${strongMetaCls}">${fSignedUsd(stats.totalRealizedUsdBcv)}</strong> · ${fSignedBs(stats.totalRealizedBs)}</div>
        <div class="text-[10px] ${metaCls}">Dinero ya materializado en caja, sin depender del precio de hoy.</div>
      </div>

      <div class="${boxCls}">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[10.5px] font-extrabold uppercase tracking-wider ${unrlLblCls}">En Juego Hoy (Acciones Abiertas)</span>
          <span class="${tagCls}">Posición sin vender</span>
        </div>
        <div class="text-base sm:text-xl font-black ${unrlUsdCls}">${fSignedUsd(stats.totalUnrealizedUsdPar)} <span class="text-xs font-semibold ${metaCls}">Par.</span></div>
        <div class="text-[10.5px] ${metaCls}">BCV: <strong class="${strongMetaCls}">${fSignedUsd(stats.totalUnrealizedUsdBcv)}</strong> · ${fSignedBs(stats.totalUnrealizedBs)}</div>
        <div class="text-[10px] ${metaCls}">Variación estimada según el precio actual de tus títulos.</div>
      </div>
    `;

    if (!stats.perHolding || stats.perHolding.length === 0) {
      listEl.innerHTML = `<p class="py-3 text-center text-xs ${metaCls}">Añade acciones o dividendos en Inversión para ver desde qué precio vendes sin perder.</p>`;
      return;
    }

    const targets = getPriceTargetsMap();
    const rowCardCls = light
      ? 'rounded-xl border border-slate-200 bg-white p-3 space-y-2 shadow-2xs'
      : 'rounded-xl border border-slate-800/90 bg-slate-950/65 p-3 space-y-2';
    const tkCls = light ? 'text-slate-900' : 'text-white';
    const bodyTextCls = light ? 'text-slate-700' : 'text-slate-300';
    const divGreenCls = light ? 'text-emerald-700' : 'text-[#10B981]';
    const inputCls = light
      ? 'w-24 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-right text-[11px] font-bold text-sky-900 focus:border-sky-600 focus:outline-none'
      : 'w-24 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-right text-[11px] font-bold text-sky-300 focus:border-sky-400 focus:outline-none';

    listEl.innerHTML = stats.perHolding.map((h) => {
      const aboveBe = h.currentPriceBs >= h.beBs;
      const distCls = aboveBe
        ? (light ? 'text-emerald-700' : 'text-[#10B981]')
        : (light ? 'text-amber-700' : 'text-amber-300');
      const statusBadge = aboveBe
        ? (light
            ? '<span class="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">Ya ganas al vender</span>'
            : '<span class="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-[#10B981]">Ya ganas al vender</span>')
        : (light
            ? '<span class="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">Aún bajo salida neta</span>'
            : '<span class="rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">Aún bajo salida neta</span>');
      const curTgt = num(targets[h.ticker], 0);
      const divLine = h.divBs > 0 ? ` · Dividendos cobrados: <strong class="${divGreenCls}">Bs. ${fNum(h.divBs, 0)}</strong>` : '';

      return `
        <div class="${rowCardCls}">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2 min-w-0">
              <span class="text-xs sm:text-sm font-extrabold ${tkCls}">${h.ticker}</span>
              <span class="text-[11px] ${metaCls}">${fNum(h.shares, 0)} acciones · Precio hoy: <strong class="${strongMetaCls}">Bs. ${fNum(h.currentPriceBs, 2)}</strong></span>
            </div>
            <div class="flex items-center gap-1.5">
              ${statusBadge}
              <span class="text-xs font-extrabold ${distCls}">${h.distPct >= 0 ? '+' : ''}${fNum(h.distPct, 1)}%</span>
            </div>
          </div>

          <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-t ${light ? 'border-slate-100' : 'border-slate-800/70'} pt-2 text-[11px] ${bodyTextCls}">
            <div class="leading-relaxed">
              Vendes sin perder desde: <strong class="${tkCls}">Bs. ${fNum(h.beBs, 2)}</strong>
              <span class="${metaCls}">($${fNum(h.beUsdPar, 2)} Par. · $${fNum(h.beUsdBcv, 2)} BCV)</span>${divLine}
            </div>
            <div class="flex items-center justify-between sm:justify-end gap-1.5 shrink-0">
              <label class="text-[10.5px] font-medium ${metaCls}">Avisar si baja a (Bs.):</label>
              <input type="number" step="0.01" min="0" data-be-target-ticker="${h.ticker}" value="${curTgt > 0 ? curTgt : ''}" placeholder="${fNum(h.beBs, 2)}" class="${inputCls}" />
            </div>
          </div>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('[data-be-target-ticker]').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const tk = String(e.target.dataset.beTargetTicker || '').toUpperCase().trim();
        if (!tk) return;
        const val = num(e.target.value, 0);
        const map = getPriceTargetsMap();
        if (val > 0) map[tk] = val;
        else delete map[tk];
        if (typeof saveState === 'function') saveState();
        renderExpandedOpportunityAlerts();
      });
    });
  }

  function refreshBreakevenAndAlerts() {
    renderBreakevenAndRealizedCard();
    renderExpandedOpportunityAlerts();
  }

  window.computeNetBreakevenAndRealized = computeNetBreakevenAndRealized;
  window.renderBreakevenAndRealizedCard = renderBreakevenAndRealizedCard;
  window.renderExpandedOpportunityAlerts = renderExpandedOpportunityAlerts;
  window.refreshBreakevenAndAlerts = refreshBreakevenAndAlerts;

  if (typeof window.renderAll === 'function') {
    const origRenderAll = window.renderAll;
    window.renderAll = function () {
      origRenderAll.apply(this, arguments);
      refreshBreakevenAndAlerts();
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', refreshBreakevenAndAlerts);
  } else {
    refreshBreakevenAndAlerts();
  }
})();
