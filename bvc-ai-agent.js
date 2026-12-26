/*
 * Archivo: bvc-ai-agent.js
 * Version: 2026-12-26 (v1.3.0)
 * Cambio clave: Lee cada seccion real de la app para Ceiba IA (cero datos personales):
 * - Historial completo de operaciones (state.trades), dividendos (state.dividends) y snapshots.
 * - Calcula costo promedio exacto por emisora (Bs. bruto, Bs. con comisiones, $ Par. y $ BCV)
 *   ajustado por compras, ventas, dividendos en acciones y splits.
 * - Calcula cadencia mensual real de aportes en $ Paralelo para simulaciones de metas.
 * - Incluye KPIs, Distribución, Rebalanceo, Salida Neta y Sectores + soporte de *cursivas*.
 */

(function () {
  if (window.__pbvcCeibaLoaded) return;
  window.__pbvcCeibaLoaded = true;

  var FN_PATH = '/functions/v1/ceiba-chat';
  var DEFAULT_URL = typeof DEFAULT_SUPABASE_URL !== 'undefined'
    ? DEFAULT_SUPABASE_URL
    : 'https://cnhpnpbzfnjrhetbjrxr.supabase.co';
  var DEFAULT_KEY = typeof DEFAULT_SUPABASE_ANON_KEY !== 'undefined'
    ? DEFAULT_SUPABASE_ANON_KEY
    : 'sb_publishable_V9l6kdvxy1OmJEHkxIWZCQ_-krvuR0t';

  var chatHistory = [];
  var isOpen = false;
  var isSending = false;
  var quotaState = { used: 0, limit: 3, remaining: 3, plan: 'Free', loaded: false };

  function num(v, fb) {
    var n = Number(v);
    return Number.isFinite(n) ? n : (fb === undefined ? 0 : fb);
  }

  function r2(v) {
    return Number(num(v, 0).toFixed(2));
  }

  function getCfg() {
    if (typeof getSbConfig === 'function') {
      try {
        var c = getSbConfig();
        if (c && c.url && c.key) return c;
      } catch (_) {}
    }
    return { url: DEFAULT_URL, key: DEFAULT_KEY };
  }

  function getAuthToken() {
    try {
      if (typeof sbToken === 'string' && sbToken) return sbToken;
    } catch (_) {}
    try {
      var raw = localStorage.getItem('bvc_sb_session') || localStorage.getItem('sb_session');
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.access_token) return parsed.access_token;
      }
    } catch (_) {}
    return '';
  }

  function isLoggedIn() {
    try {
      if (typeof sbUser !== 'undefined' && sbUser && sbUser.id) return true;
    } catch (_) {}
    return Boolean(getAuthToken());
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderSafeMarkdown(text) {
    var html = escapeHtml(text);
    html = html.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/(^|[\s(>])\*([^\s*][^*\n]*?)\*(?=[\s).,;:!?<]|$)/g, '$1<em>$2</em>');
    html = html.replace(/`([^`\n]+)`/g, '<code class="ceiba-code">$1</code>');
    var lines = html.split('\n');
    var out = [];
    var inList = false;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (/^[-*•]\s+/.test(line)) {
        if (!inList) { out.push('<ul class="ceiba-list">'); inList = true; }
        out.push('<li>' + line.replace(/^[-*•]\s+/, '') + '</li>');
      } else {
        if (inList) { out.push('</ul>'); inList = false; }
        if (line) out.push('<p>' + line + '</p>');
      }
    }
    if (inList) out.push('</ul>');
    return out.join('');
  }

  function cleanText(el, maxLen) {
    if (!el) return '';
    return String(el.innerText || el.textContent || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen || 600);
  }

  function findSectionTextByHeading(headingText, maxLen) {
    try {
      var hs = document.querySelectorAll('h2, h3');
      for (var i = 0; i < hs.length; i++) {
        if ((hs[i].textContent || '').indexOf(headingText) !== -1) {
          var card = hs[i].closest('section, .glass-card, div[class*="rounded-"]');
          if (card) return cleanText(card, maxLen || 700);
        }
      }
    } catch (_) {}
    return '';
  }

  function computeAverageCostsFromTrades(trades, holdings) {
    var byTicker = {};
    var buyDates = [];
    var totalBuysUsdPar = 0;
    var totalBuysBs = 0;
    var sorted = (Array.isArray(trades) ? trades.slice() : []).sort(function (a, b) {
      return String(a.date || '').localeCompare(String(b.date || ''));
    });

    function ensure(tk) {
      if (!byTicker[tk]) {
        byTicker[tk] = {
          ticker: tk,
          buyCount: 0,
          sellCount: 0,
          stockDivCount: 0,
          boughtShares: 0,
          bonusShares: 0,
          soldShares: 0,
          grossBuyBs: 0,
          feesBs: 0,
          netBuyBs: 0,
          netBuyUsdPar: 0,
          netBuyUsdBcv: 0,
          netSellBs: 0,
          netSellUsdPar: 0,
          runningShares: 0,
          runningCostBs: 0,
          runningCostUsdPar: 0,
          runningCostUsdBcv: 0
        };
      }
      return byTicker[tk];
    }

    sorted.forEach(function (t) {
      if (!t || !t.ticker) return;
      var tk = String(t.ticker).toUpperCase();
      var type = String(t.type || '').toUpperCase();
      var sh = num(t.shares, 0);
      var px = num(t.price, 0);
      var fee = num(t.fee, 0);
      var totBs = num(t.totalBs, 0);
      var totUsdPar = num(t.totalUsd, 0);
      var totUsdBcv = num(t.totalUsdBcv, 0);
      var rec = ensure(tk);

      if (type === 'BUY') {
        var gross = sh * px;
        var costBs = totBs > 0 ? totBs : (gross + fee);
        rec.buyCount += 1;
        rec.boughtShares += sh;
        rec.grossBuyBs += gross;
        rec.feesBs += fee;
        rec.netBuyBs += costBs;
        rec.netBuyUsdPar += totUsdPar;
        rec.netBuyUsdBcv += totUsdBcv;
        rec.runningShares += sh;
        rec.runningCostBs += costBs;
        rec.runningCostUsdPar += totUsdPar;
        rec.runningCostUsdBcv += totUsdBcv;
        totalBuysUsdPar += totUsdPar;
        totalBuysBs += costBs;
        if (t.date) buyDates.push(String(t.date).slice(0, 10));
      } else if (type === 'STOCK_DIV') {
        rec.stockDivCount += 1;
        rec.bonusShares += sh;
        rec.runningShares += sh;
      } else if (type === 'SPLIT' && px > 0) {
        rec.runningShares = rec.runningShares * px;
      } else if (type === 'REVERSE_SPLIT' && px > 0) {
        rec.runningShares = rec.runningShares / px;
      } else if (type === 'SELL') {
        var revBs = totBs > 0 ? totBs : Math.max(0, sh * px - fee);
        rec.sellCount += 1;
        rec.soldShares += sh;
        rec.feesBs += fee;
        rec.netSellBs += revBs;
        rec.netSellUsdPar += totUsdPar;
        if (rec.runningShares > 0) {
          var ratio = Math.min(1, sh / rec.runningShares);
          rec.runningCostBs -= rec.runningCostBs * ratio;
          rec.runningCostUsdPar -= rec.runningCostUsdPar * ratio;
          rec.runningCostUsdBcv -= rec.runningCostUsdBcv * ratio;
          rec.runningShares = Math.max(0, rec.runningShares - sh);
        }
      }
    });

    // Asegurar que cada holding actual tenga su resumen calculado
    var holdingCostMap = {};
    (Array.isArray(holdings) ? holdings : []).forEach(function (h) {
      var tk = String(h.ticker || '').toUpperCase();
      var curShares = num(h.shares || h.qty, 0);
      var rec = byTicker[tk];
      if (!rec) {
        holdingCostMap[tk] = null;
        return;
      }
      var effShares = curShares > 0 ? curShares : rec.runningShares;
      holdingCostMap[tk] = {
        buys: rec.buyCount,
        sells: rec.sellCount,
        stockDivs: rec.stockDivCount,
        boughtShares: r2(rec.boughtShares),
        bonusShares: r2(rec.bonusShares),
        soldShares: r2(rec.soldShares),
        grossBuyBs: r2(rec.grossBuyBs),
        feesBs: r2(rec.feesBs),
        totalCostBsWithFees: r2(rec.runningCostBs),
        totalCostUsdPar: r2(rec.runningCostUsdPar),
        totalCostUsdBcv: r2(rec.runningCostUsdBcv),
        avgCostBsGross: rec.boughtShares > 0 ? r2(rec.grossBuyBs / rec.boughtShares) : null,
        avgCostBsWithFees: effShares > 0 ? r2(rec.runningCostBs / effShares) : null,
        avgCostUsdPar: effShares > 0 ? Number((rec.runningCostUsdPar / effShares).toFixed(4)) : null,
        avgCostUsdBcv: effShares > 0 ? Number((rec.runningCostUsdBcv / effShares).toFixed(4)) : null
      };
    });

    buyDates.sort();
    var firstDate = buyDates[0] || null;
    var lastDate = buyDates[buyDates.length - 1] || null;
    var monthsSpan = 1;
    if (firstDate && lastDate) {
      var d1 = new Date(firstDate + 'T00:00:00');
      var d2 = new Date(lastDate + 'T00:00:00');
      var diffDays = Math.max(0, (d2 - d1) / 86400000);
      monthsSpan = Math.max(1, Number((diffDays / 30.4375).toFixed(2)));
    }
    var avgMonthlyUsdPar = totalBuysUsdPar > 0 ? r2(totalBuysUsdPar / monthsSpan) : 0;

    return {
      byTicker: holdingCostMap,
      cadence: {
        firstBuyDate: firstDate,
        lastBuyDate: lastDate,
        totalBuyOps: buyDates.length,
        monthsSpan: monthsSpan,
        totalBuysBs: r2(totalBuysBs),
        totalBuysUsdPar: r2(totalBuysUsdPar),
        avgMonthlyUsdPar: avgMonthlyUsdPar
      }
    };
  }

  function getSanitizedPortfolio() {
    try {
      if (typeof state === 'undefined' || !state) return null;
      var holdings = Array.isArray(state.holdings) ? state.holdings : [];
      var trades = Array.isArray(state.trades) ? state.trades : [];
      var dividends = Array.isArray(state.dividends) ? state.dividends : [];
      var tw = (state.targetWeights && typeof state.targetWeights === 'object') ? state.targetWeights : {};
      var macro = state.macro || {};

      var totalBs = 0;
      holdings.forEach(function (h) {
        totalBs += num(h.shares || h.qty, 0) * num(h.currentPrice || h.price, 0);
      });
      var parallel = num(macro.parallel, 0);
      var bcv = num(macro.bcv, 0);
      var calc = computeAverageCostsFromTrades(trades, holdings);

      var kpiInvestedUsd = cleanText(document.getElementById('kpi-invested-usd'), 60);
      var kpiInvestedBs = cleanText(document.getElementById('kpi-invested-bs'), 100);
      var kpiCurrentUsd = cleanText(document.getElementById('kpi-current-usd'), 60);
      var kpiCurrentBs = cleanText(document.getElementById('kpi-current-bs'), 100);

      var cashDivs = dividends.filter(function (d) { return d && d.mode !== 'SHARES'; });
      var totalDivBs = cashDivs.reduce(function (acc, d) { return acc + num(d.amountBs, 0); }, 0);

      // Ultimas 45 actividades reales (sin IDs internos ni datos personales)
      var tradesList = trades
        .slice()
        .sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); })
        .slice(0, 45)
        .map(function (t) {
          return {
            date: String(t.date || '').slice(0, 10),
            type: String(t.type || '').toUpperCase(),
            ticker: String(t.ticker || '').toUpperCase(),
            shares: r2(t.shares),
            priceBs: r2(t.price),
            feeBs: r2(t.fee),
            totalBs: r2(t.totalBs),
            totalUsdPar: r2(t.totalUsd),
            totalUsdBcv: r2(t.totalUsdBcv)
          };
        });

      var divsList = dividends.slice(0, 20).map(function (d) {
        return {
          date: String(d.date || '').slice(0, 10),
          ticker: String(d.ticker || '').toUpperCase(),
          mode: String(d.mode || 'CASH'),
          amountBs: d.mode === 'SHARES' ? null : r2(d.amountBs),
          shares: d.mode === 'SHARES' ? r2(d.shares) : null
        };
      });

      return {
        strategy: state.mode || 'FREE',
        dcaAmountUsd: num(state.dcaAmount, 0) || null,
        bcv: bcv || null,
        parallel: parallel || null,
        ibc: num(macro.ibc, 0) || null,
        brechaPct: (bcv > 0 && parallel > 0) ? Number((((parallel - bcv) / bcv) * 100).toFixed(1)) : null,
        totalValueBs: totalBs > 0 ? r2(totalBs) : null,
        totalValueUsdPar: (totalBs > 0 && parallel > 0) ? r2(totalBs / parallel) : null,
        kpiInvestedUsd: kpiInvestedUsd || null,
        kpiInvestedBs: kpiInvestedBs || null,
        kpiCurrentUsd: kpiCurrentUsd || null,
        kpiCurrentBs: kpiCurrentBs || null,
        totalCashDividendsBs: r2(totalDivBs),
        cadence: calc.cadence,
        holdingsCount: holdings.length,
        holdings: holdings.slice(0, 20).map(function (h) {
          var tk = String(h.ticker || '').toUpperCase();
          var sh = num(h.shares || h.qty, 0);
          var px = num(h.currentPrice || h.price, 0);
          var valBs = sh * px;
          var weightPct = (totalBs > 0 && valBs > 0) ? Number(((valBs / totalBs) * 100).toFixed(1)) : null;
          var targetPct = (tw[tk] !== undefined && tw[tk] !== null && tw[tk] !== '')
            ? num(tw[tk], null)
            : null;
          return {
            ticker: tk,
            shares: sh,
            currentPriceBs: px > 0 ? r2(px) : null,
            valueBs: valBs > 0 ? r2(valBs) : null,
            valueUsdPar: (valBs > 0 && parallel > 0) ? r2(valBs / parallel) : null,
            weightPct: weightPct,
            targetWeightPct: targetPct,
            costSummary: calc.byTicker[tk] || null
          };
        }),
        tradesCount: trades.length,
        trades: tradesList,
        dividends: divsList,
        resumenRebalanceo: findSectionTextByHeading('Asesor Automático de Cartera', 450) || null,
        resumenSalidaNeta: findSectionTextByHeading('Precio de Salida Sin Perder', 750) || null,
        resumenSectores: findSectionTextByHeading('Balance por Sectores', 400) || null
      };
    } catch (_) {
      return null;
    }
  }

  function injectStyles() {
    if (document.getElementById('pbvc-ceiba-styles')) return;
    var css = [
      '#pbvc-ceiba-fab {',
      '  position: fixed; right: 18px; bottom: 18px; z-index: 60;',
      '  display: inline-flex; align-items: center; gap: 8px;',
      '  padding: 11px 16px; border-radius: 9999px; border: 1px solid rgba(16,185,129,0.45);',
      '  background: linear-gradient(135deg, rgba(6,95,70,0.82) 0%, rgba(5,150,105,0.82) 100%);',
      '  backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);',
      '  color: #ecfdf5; font-weight: 800; font-size: 13px; letter-spacing: .01em;',
      '  box-shadow: 0 8px 22px rgba(0,0,0,0.28); cursor: grab;',
      '  opacity: 0.62; touch-action: none; user-select: none; -webkit-user-select: none;',
      '  transition: opacity .18s ease, background .18s ease, transform .16s ease, box-shadow .18s ease;',
      '}',
      '#pbvc-ceiba-fab:hover, #pbvc-ceiba-fab:focus-visible, #pbvc-ceiba-fab.ceiba-active {',
      '  opacity: 1;',
      '  background: linear-gradient(135deg, #065f46 0%, #059669 100%);',
      '  border-color: rgba(16,185,129,0.75);',
      '  box-shadow: 0 14px 32px rgba(16,185,129,0.35);',
      '}',
      '#pbvc-ceiba-fab.ceiba-dragging { opacity: 1; cursor: grabbing; transition: none; transform: scale(1.03); }',
      '#pbvc-ceiba-fab .ceiba-dot { width: 8px; height: 8px; border-radius: 9999px; background: #6ee7b7; box-shadow: 0 0 0 3px rgba(110,231,183,0.28); }',
      '#pbvc-ceiba-drawer {',
      '  position: fixed; right: 18px; bottom: 72px; z-index: 61;',
      '  width: min(410px, calc(100vw - 24px)); height: min(580px, calc(100vh - 104px));',
      '  display: flex; flex-direction: column; overflow: hidden;',
      '  border-radius: 18px; border: 1px solid rgba(51,65,85,0.9);',
      '  background: #0b1220; color: #e2e8f0;',
      '  box-shadow: 0 24px 60px rgba(0,0,0,0.55);',
      '}',
      '#pbvc-ceiba-drawer.hidden { display: none !important; }',
      'body.theme-light #pbvc-ceiba-drawer { background: #ffffff; color: #0f172a; border-color: #cbd5e1; box-shadow: 0 20px 50px rgba(15,23,42,0.18); }',
      '.ceiba-hdr { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:12px 14px; border-bottom:1px solid rgba(51,65,85,0.7); background:rgba(15,23,42,0.95); }',
      'body.theme-light .ceiba-hdr { background:#f8fafc; border-bottom-color:#e2e8f0; }',
      '.ceiba-title-row { display:flex; align-items:center; gap:8px; }',
      '.ceiba-badge-name { font-weight:800; font-size:14px; color:#f8fafc; }',
      'body.theme-light .ceiba-badge-name { color:#0f172a; }',
      '.ceiba-quota { font-size:10px; font-weight:800; padding:3px 8px; border-radius:9999px; background:rgba(16,185,129,0.16); color:#6ee7b7; border:1px solid rgba(16,185,129,0.35); white-space:nowrap; }',
      'body.theme-light .ceiba-quota { background:#d1fae5; color:#065f46; border-color:#6ee7b7; }',
      '.ceiba-sub { font-size:10.5px; color:#94a3b8; }',
      'body.theme-light .ceiba-sub { color:#475569; }',
      '.ceiba-close { border:1px solid rgba(71,85,105,0.7); background:transparent; color:#cbd5e1; border-radius:8px; width:28px; height:28px; font-size:15px; cursor:pointer; }',
      'body.theme-light .ceiba-close { color:#334155; border-color:#cbd5e1; }',
      '.ceiba-msgs { flex:1; overflow-y:auto; padding:12px; display:flex; flex-direction:column; gap:10px; }',
      '.ceiba-bubble { max-width:92%; padding:10px 12px; border-radius:14px; font-size:12.5px; line-height:1.45; }',
      '.ceiba-bubble p { margin:0 0 6px; } .ceiba-bubble p:last-child { margin-bottom:0; }',
      '.ceiba-list { margin:4px 0 6px 16px; padding:0; list-style:disc; } .ceiba-list li { margin-bottom:3px; }',
      '.ceiba-code { font-family:ui-monospace,monospace; font-size:11px; padding:1px 4px; border-radius:4px; background:rgba(148,163,184,0.2); }',
      '.ceiba-user { align-self:flex-end; background:#059669; color:#ecfdf5; border-bottom-right-radius:4px; }',
      '.ceiba-bot { align-self:flex-start; background:#1e293b; color:#e2e8f0; border:1px solid rgba(51,65,85,0.8); border-bottom-left-radius:4px; }',
      'body.theme-light .ceiba-bot { background:#f1f5f9; color:#0f172a; border-color:#e2e8f0; }',
      '.ceiba-err { align-self:flex-start; background:rgba(159,18,57,0.25); color:#fecdd3; border:1px solid rgba(244,63,94,0.4); }',
      'body.theme-light .ceiba-err { background:#ffe4e6; color:#9f1239; border-color:#fda4af; }',
      '.ceiba-chips { display:flex; flex-wrap:wrap; gap:6px; padding:0 12px 10px; }',
      '.ceiba-chip { font-size:11px; font-weight:600; padding:5px 9px; border-radius:9999px; border:1px solid rgba(51,65,85,0.9); background:#111827; color:#cbd5e1; cursor:pointer; }',
      '.ceiba-chip:hover { border-color:#10b981; color:#6ee7b7; }',
      'body.theme-light .ceiba-chip { background:#f8fafc; color:#334155; border-color:#cbd5e1; }',
      'body.theme-light .ceiba-chip:hover { border-color:#059669; color:#047857; }',
      '.ceiba-form { display:flex; gap:8px; padding:10px 12px; border-top:1px solid rgba(51,65,85,0.7); background:#0f172a; }',
      'body.theme-light .ceiba-form { background:#f8fafc; border-top-color:#e2e8f0; }',
      '.ceiba-input { flex:1; border-radius:10px; border:1px solid #334155; background:#020617; color:#f8fafc; padding:8px 10px; font-size:12.5px; outline:none; }',
      '.ceiba-input:focus { border-color:#10b981; }',
      'body.theme-light .ceiba-input { background:#ffffff; color:#0f172a; border-color:#cbd5e1; }',
      '.ceiba-send { border:none; border-radius:10px; padding:0 13px; background:#059669; color:#fff; font-weight:800; font-size:12px; cursor:pointer; }',
      '.ceiba-send:disabled { opacity:0.5; cursor:not-allowed; }',
      '.ceiba-foot { padding:5px 12px 8px; font-size:9.5px; text-align:center; color:#64748b; background:#0f172a; }',
      'body.theme-light .ceiba-foot { background:#f8fafc; color:#64748b; }',
      '.ceiba-cta-box { margin:6px 0; padding:12px; border-radius:12px; border:1px dashed rgba(16,185,129,0.5); background:rgba(16,185,129,0.08); text-align:center; }',
      '.ceiba-cta-btn { margin-top:8px; border:none; border-radius:8px; padding:7px 14px; background:#059669; color:#fff; font-weight:800; font-size:12px; cursor:pointer; }',
      '@media (max-width: 480px) { #pbvc-ceiba-fab { right: 12px; bottom: 12px; padding: 10px 14px; } #pbvc-ceiba-drawer { right: 10px; bottom: 64px; width: calc(100vw - 20px); height: min(76vh, 560px); } }'
    ].join('\n');
    var style = document.createElement('style');
    style.id = 'pbvc-ceiba-styles';
    style.textContent = css;
    document.head.appendChild(style);
  }

  function updateQuotaUI() {
    var el = document.getElementById('ceiba-quota-pill');
    if (!el) return;
    if (!isLoggedIn()) {
      el.textContent = '3/día gratis';
      return;
    }
    el.textContent = quotaState.used + '/' + quotaState.limit + (quotaState.plan !== 'Free' ? ' · ' + quotaState.plan : ' hoy');
  }

  function appendMessage(role, htmlOrText, isRawHtml) {
    var box = document.getElementById('ceiba-messages');
    if (!box) return null;
    var div = document.createElement('div');
    div.className = 'ceiba-bubble ' + (role === 'user' ? 'ceiba-user' : role === 'error' ? 'ceiba-err' : 'ceiba-bot');
    if (isRawHtml) div.innerHTML = htmlOrText;
    else if (role === 'user') div.textContent = htmlOrText;
    else div.innerHTML = renderSafeMarkdown(htmlOrText);
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
    return div;
  }

  async function refreshQuota() {
    var token = getAuthToken();
    if (!token) { updateQuotaUI(); return; }
    var cfg = getCfg();
    try {
      var res = await fetch(cfg.url + FN_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.key,
          Authorization: 'Bearer ' + token
        },
        body: JSON.stringify({ action: 'quota' })
      });
      if (res.ok) {
        var d = await res.json();
        quotaState = {
          used: Number(d.used || 0),
          limit: Number(d.limit || 3),
          remaining: Number(d.remaining || 0),
          plan: String(d.plan || 'Free'),
          loaded: true
        };
      }
    } catch (_) {}
    updateQuotaUI();
  }

  async function sendMessage(text) {
    var msg = String(text || '').trim();
    if (!msg || isSending) return;

    if (!isLoggedIn()) {
      appendMessage('bot',
        '<div class="ceiba-cta-box"><strong>Inicia sesión para consultar a Ceiba</strong><br>' +
        '<span>Tienes <strong>3 consultas gratis al día</strong> (10/día con PRO) usando tus registros y datos reales de la BVC.</span><br>' +
        '<button type="button" class="ceiba-cta-btn" id="ceiba-open-auth-btn">Crear cuenta / Entrar</button></div>',
        true
      );
      var btn = document.getElementById('ceiba-open-auth-btn');
      if (btn) btn.addEventListener('click', function () {
        toggleDrawer(false);
        if (typeof window.openAuthModal === 'function') window.openAuthModal('signup');
      });
      return;
    }

    var input = document.getElementById('ceiba-input');
    var sendBtn = document.getElementById('ceiba-send');
    if (input) input.value = '';
    appendMessage('user', msg);

    isSending = true;
    if (sendBtn) sendBtn.disabled = true;
    var typing = appendMessage('bot', 'Leyendo tus registros y datos reales de la BVC...', false);

    var cfg = getCfg();
    var token = getAuthToken();

    try {
      var res = await fetch(cfg.url + FN_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.key,
          Authorization: 'Bearer ' + token
        },
        body: JSON.stringify({
          message: msg,
          history: chatHistory.slice(-4),
          portfolio: getSanitizedPortfolio()
        })
      });

      var data = await res.json().catch(function () { return {}; });
      if (typing && typing.parentNode) typing.parentNode.removeChild(typing);

      if (!res.ok) {
        if (data.used !== undefined && data.limit !== undefined) {
          quotaState.used = Number(data.used);
          quotaState.limit = Number(data.limit);
          quotaState.plan = String(data.plan || quotaState.plan);
          updateQuotaUI();
        }
        appendMessage('error', data.error || 'No pude completar la consulta. Intenta nuevamente.');
      } else {
        var reply = String(data.reply || '').trim();
        appendMessage('bot', reply || 'Sin respuesta disponible.');
        chatHistory.push({ role: 'user', text: msg });
        chatHistory.push({ role: 'model', text: reply });
        if (chatHistory.length > 8) chatHistory = chatHistory.slice(-8);

        if (data.used !== undefined && data.limit !== undefined) {
          quotaState.used = Number(data.used);
          quotaState.limit = Number(data.limit);
          quotaState.remaining = Number(data.remaining || 0);
          quotaState.plan = String(data.plan || quotaState.plan);
          updateQuotaUI();
        }
      }
    } catch (_) {
      if (typing && typing.parentNode) typing.parentNode.removeChild(typing);
      appendMessage('error', 'Error de conexión con Ceiba. Verifica tu internet e intenta otra vez.');
    } finally {
      isSending = false;
      if (sendBtn) sendBtn.disabled = false;
    }
  }

  var FAB_POS_KEY = 'pbvc_ceiba_fab_pos_v1';

  function clampFabPos(x, y, fab) {
    var w = fab.offsetWidth || 124;
    var h = fab.offsetHeight || 42;
    var pad = 8;
    var maxX = Math.max(pad, window.innerWidth - w - pad);
    var maxY = Math.max(pad, window.innerHeight - h - pad);
    return {
      x: Math.min(Math.max(pad, x), maxX),
      y: Math.min(Math.max(pad, y), maxY)
    };
  }

  function applyFabPos(fab, x, y) {
    var c = clampFabPos(x, y, fab);
    fab.style.left = c.x + 'px';
    fab.style.top = c.y + 'px';
    fab.style.right = 'auto';
    fab.style.bottom = 'auto';
    return c;
  }

  function positionDrawerNearFab() {
    var fab = document.getElementById('pbvc-ceiba-fab');
    var drawer = document.getElementById('pbvc-ceiba-drawer');
    if (!fab || !drawer) return;
    var r = fab.getBoundingClientRect();
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var dw = Math.min(410, vw - 20);
    var dh = Math.min(580, vh - 96);

    // Alineacion horizontal segun mitad de pantalla
    var left = (r.left + r.width / 2 > vw / 2) ? (r.right - dw) : r.left;
    left = Math.min(Math.max(10, left), Math.max(10, vw - dw - 10));

    // Arriba si hay mas espacio arriba; si no, abajo
    var spaceAbove = r.top - 12;
    var spaceBelow = vh - r.bottom - 12;
    var top;
    if (spaceAbove >= Math.min(dh, 320) || spaceAbove >= spaceBelow) {
      top = Math.max(10, r.top - dh - 10);
    } else {
      top = Math.min(vh - dh - 10, r.bottom + 10);
    }
    drawer.style.left = Math.round(left) + 'px';
    drawer.style.top = Math.round(Math.max(10, top)) + 'px';
    drawer.style.right = 'auto';
    drawer.style.bottom = 'auto';
  }

  function bindDraggableFab(fab) {
    var dragging = false;
    var moved = false;
    var startX = 0, startY = 0, origX = 0, origY = 0;

    // Restaurar posicion guardada
    try {
      var saved = JSON.parse(localStorage.getItem(FAB_POS_KEY) || 'null');
      if (saved && Number.isFinite(Number(saved.x)) && Number.isFinite(Number(saved.y))) {
        setTimeout(function () { applyFabPos(fab, Number(saved.x), Number(saved.y)); }, 0);
      }
    } catch (_) {}

    fab.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      dragging = true;
      moved = false;
      var rect = fab.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origX = rect.left;
      origY = rect.top;
      fab.setPointerCapture && fab.setPointerCapture(e.pointerId);
      fab.classList.add('ceiba-dragging');
    });

    fab.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - startX;
      var dy = e.clientY - startY;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
      if (!moved) return;
      applyFabPos(fab, origX + dx, origY + dy);
      if (isOpen) positionDrawerNearFab();
    });

    function finishDrag(e) {
      if (!dragging) return;
      dragging = false;
      fab.classList.remove('ceiba-dragging');
      try { fab.releasePointerCapture && fab.releasePointerCapture(e.pointerId); } catch (_) {}
      if (moved) {
        var r = fab.getBoundingClientRect();
        try { localStorage.setItem(FAB_POS_KEY, JSON.stringify({ x: Math.round(r.left), y: Math.round(r.top) })); } catch (_) {}
      } else {
        toggleDrawer();
      }
    }

    fab.addEventListener('pointerup', finishDrag);
    fab.addEventListener('pointercancel', finishDrag);

    window.addEventListener('resize', function () {
      if (fab.style.left) {
        var r = fab.getBoundingClientRect();
        applyFabPos(fab, r.left, r.top);
      }
      if (isOpen) positionDrawerNearFab();
    });
  }

  function toggleDrawer(force) {
    var drawer = document.getElementById('pbvc-ceiba-drawer');
    var fab = document.getElementById('pbvc-ceiba-fab');
    if (!drawer) return;
    isOpen = typeof force === 'boolean' ? force : drawer.classList.contains('hidden');
    drawer.classList.toggle('hidden', !isOpen);
    if (fab) fab.classList.toggle('ceiba-active', isOpen);
    if (isOpen) {
      positionDrawerNearFab();
      refreshQuota();
      var inp = document.getElementById('ceiba-input');
      if (inp) setTimeout(function () { inp.focus(); }, 60);
    }
  }

  function mount() {
    if (document.getElementById('pbvc-ceiba-fab')) return;
    injectStyles();

    var fab = document.createElement('button');
    fab.id = 'pbvc-ceiba-fab';
    fab.type = 'button';
    fab.setAttribute('aria-label', 'Abrir asistente IA Ceiba');
    fab.innerHTML = '<span class="ceiba-dot"></span><span>🌿 Ceiba IA</span>';
    bindDraggableFab(fab);

    var drawer = document.createElement('aside');
    drawer.id = 'pbvc-ceiba-drawer';
    drawer.className = 'hidden';
    drawer.setAttribute('aria-label', 'Asistente IA Ceiba');
    drawer.innerHTML = [
      '<div class="ceiba-hdr">',
      '  <div>',
      '    <div class="ceiba-title-row">',
      '      <span class="ceiba-badge-name">🌿 Ceiba</span>',
      '      <span class="ceiba-quota" id="ceiba-quota-pill">3/día gratis</span>',
      '    </div>',
      '    <div class="ceiba-sub">Análisis en vivo de la BVC</div>',
      '  </div>',
      '  <button type="button" class="ceiba-close" id="ceiba-close-btn" aria-label="Cerrar Ceiba">×</button>',
      '</div>',
      '<div class="ceiba-msgs" id="ceiba-messages">',
      '  <div class="ceiba-bubble ceiba-bot">',
      '    <p>Hola, soy <strong>Ceiba</strong>. Leo tus registros reales (compras, ventas, dividendos, costos promedio, metas y sectores) junto con los datos en vivo de la BVC.</p>',
      '    <p>¿Qué quieres revisar hoy?</p>',
      '  </div>',
      '</div>',
      '<div class="ceiba-chips" id="ceiba-chips">',
      '  <button type="button" class="ceiba-chip" data-q="Dame el costo promedio exacto de cada una de mis acciones en Bs. y en dólares según mis registros">Costos promedio</button>',
      '  <button type="button" class="ceiba-chip" data-q="Evalúa mi cartera, balance por sectores y desbalance frente a mis pesos objetivo">Mi cartera</button>',
      '  <button type="button" class="ceiba-chip" data-q="Dame un resumen del cierre y movimiento de hoy en la BVC">Resumen hoy</button>',
      '  <button type="button" class="ceiba-chip" data-q="¿Qué emisoras están cotizando por debajo de su SMA20?">Bajo SMA20</button>',
      '</div>',
      '<form class="ceiba-form" id="ceiba-form">',
      '  <input type="text" id="ceiba-input" class="ceiba-input" maxlength="800" placeholder="Pregunta por costos, metas, BPV, SMA20..." autocomplete="off" />',
      '  <button type="submit" id="ceiba-send" class="ceiba-send">Enviar</button>',
      '</form>',
      '<div class="ceiba-foot">Análisis general informativo · No constituye asesoría individualizada (SUNAVAL).</div>'
    ].join('\n');

    document.body.appendChild(fab);
    document.body.appendChild(drawer);

    document.getElementById('ceiba-close-btn').addEventListener('click', function () { toggleDrawer(false); });
    document.getElementById('ceiba-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var inp = document.getElementById('ceiba-input');
      if (inp && inp.value.trim()) sendMessage(inp.value);
    });
    document.getElementById('ceiba-chips').addEventListener('click', function (e) {
      var chip = e.target.closest('.ceiba-chip');
      if (chip && chip.getAttribute('data-q')) sendMessage(chip.getAttribute('data-q'));
    });

    updateQuotaUI();
    window.openCeibaAgent = function (presetPrompt) {
      toggleDrawer(true);
      if (presetPrompt) sendMessage(presetPrompt);
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
