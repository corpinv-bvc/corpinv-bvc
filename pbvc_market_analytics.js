/* ============================================================================
 * Archivo: pbvc_market_analytics.js | Versión: v2.0.7 (2027-01-01)
 * REEMPLAZA: pbvc_market_analytics.js (raíz de corpinv-bvc/corpinv-bvc)
 * Cambios clave:
 *  - Gráfica 3 Líneas (D1, 1M, 3M, 6M, YTD, 1A, Todo): IBC oficial completo
 *    (dic 2025 – dic 2026), TWR diario sin saltos falsos en compras/feriados,
 *    eje X con fecha final garantizada ("Hoy"), tooltips unificados, visibilidad
 *    en empate YTD (0,0% vs 0,0%) y aritmética coherente de puntos porcentuales.
 *  - Precio de Salida Sin Perder: denominador corregido ((BE - P) / P) y
 *    referencia adicional de salida sin perder en USD reales (Par.).
 * ============================================================================ */
/* Puente Beta v2.0: hidrata precios BVC y noticias reales desde Supabase en modo seguro (solo lectura) */
  (function initPbvcBetaLiveBridge() {
    var SB_URL = 'https://cnhpnpbzfnjrhetbjrxr.supabase.co';
    var SB_KEY = 'sb_publishable_V9l6kdvxy1OmJEHkxIWZCQ_-krvuR0t';

    async function hydrateLiveBvc() {
      try {
        var headers = window.pbvcSbReadHeaders(SB_KEY);
        var results = [null, null]; // Sincronización exacta manejada por syncSupabaseExact()
        var mpRes = results[0];
        var newsRes = results[1];

        if (mpRes && mpRes.ok) {
          var rows = await mpRes.json();
          if (Array.isArray(rows) && rows.length >= 3 && typeof MARKET_STOCKS !== 'undefined') {
            MARKET_STOCKS.length = 0;
            rows.forEach(function (r) {
              var px = Number(r.price || 0);
              if (!isFinite(px) || px <= 0) return;
              var chgNum = Number(r.change_pct || 0);
              var chgStr = (chgNum >= 0 ? '+' : '') + chgNum.toFixed(2) + '%';
              var volNum = Number(r.volume_bs || 0);
              MARKET_STOCKS.push({
                tk: String(r.ticker || '').toUpperCase(),
                name: r.name || r.ticker || '',
                sector: r.sector || 'BVC',
                px: px,
                chg: chgStr,
                vol: 'Bs. ' + Math.round(volNum).toLocaleString('es-VE'),
                sma: Number(r.sma20 || (px * 0.96))
              });
            });
            if (typeof renderMarket === 'function') renderMarket();
            if (typeof renderTicker === 'function') renderTicker();
            if (typeof renderTreemap === 'function') renderTreemap();
            // Recalcula valor real de PRINCIPAL con los precios vivos de Supabase
            if (typeof WALLETS !== 'undefined' && WALLETS.PRINCIPAL) {
              var pxMap = {};
              MARKET_STOCKS.forEach(function (ms) { pxMap[ms.tk] = ms.px; });
              var usdRate = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 1);
              var tBs = 0, tCost = 0;
              WALLETS.PRINCIPAL.positions.forEach(function (pos) {
                var livePx = pxMap[pos.ticker] || pos.liveBs || pos.avgBs;
                pos.liveBs = livePx;
                var valBs = pos.qty * livePx;
                var costBs = pos.costBs || (pos.qty * pos.avgBs);
                pos.usd = Number((valBs / usdRate).toFixed(2));
                var pPct = pos.avgBs > 0 ? ((livePx - pos.avgBs) / pos.avgBs) * 100 : 0;
                pos.chg = (pPct >= 0 ? '+' : '') + pPct.toFixed(1) + '%';
                tBs += valBs;
                tCost += costBs;
              });
              WALLETS.PRINCIPAL.bs = Number(tBs.toFixed(2));
              WALLETS.PRINCIPAL.usd = Number((tBs / usdRate).toFixed(2));
              var gPct = tCost > 0 ? ((tBs - tCost) / tCost) * 100 : 0;
              var gUsd = (tBs - tCost) / usdRate;
              WALLETS.PRINCIPAL.varPct = (gPct >= 0 ? '+' : '') + gPct.toFixed(2) + '%';
              WALLETS.PRINCIPAL.varUsd = (gUsd >= 0 ? '+$' : '-$') + Math.abs(gUsd).toFixed(2);
              if (typeof renderWallets === 'function') renderWallets();
            }
          }
        }

        if (newsRes && newsRes.ok) {
          var nrows = await newsRes.json();
          if (Array.isArray(nrows) && nrows.length > 0 && typeof NEWS !== 'undefined') {
            NEWS.length = 0;
            nrows.forEach(function (n) {
              var dt = n.published_at ? new Date(n.published_at).toLocaleDateString('es-VE', { day: '2-digit', month: 'short' }) : 'Hoy';
              NEWS.push({ ticker: n.ticker || 'BVC', date: dt, title: n.title || '' });
            });
            if (typeof renderNews === 'function') renderNews();
          }
        }
      } catch (_) {
        // Mantiene datos locales de respaldo si falla la red
      }
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { setTimeout(hydrateLiveBvc, 350); });
    } else {
      setTimeout(hydrateLiveBvc, 350);
    }
  })();

/* Parche Integral Beta v2.0 (13 puntos verificados) */
(function initPbvcBeta13Fixes() {
  var SB_URL = window.DEFAULT_SUPABASE_URL || 'https://cnhpnpbzfnjrhetbjrxr.supabase.co';
  var SB_KEY = window.DEFAULT_SUPABASE_ANON_KEY || 'sb_publishable_V9l6kdvxy1OmJEHkxIWZCQ_-krvuR0t';

  var ALL_ISSUERS = window.PBVC_ALL_ISSUERS = window.PBVC_ALL_ISSUERS || [];
  var LIVE_BY_TK = window.PBVC_LIVE_BY_TK = window.PBVC_LIVE_BY_TK || {};
  var REAL_NEWS_ITEMS = window.PBVC_REAL_NEWS = window.PBVC_REAL_NEWS || [];
  function pbvcGetCaracasNow() {
    try {
      var parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Caracas',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).formatToParts(new Date());
      var m = {};
      parts.forEach(function (p) { m[p.type] = p.value; });
      var y = Number(m.year), mo = Number(m.month) - 1, d = Number(m.day);
      var hr = Number(m.hour) % 24, mn = Number(m.minute);
      if (isFinite(y) && isFinite(mo) && isFinite(d)) {
        return {
          year: y, month: mo, day: d, hour: hr, minute: mn,
          isoDate: m.year + '-' + m.month + '-' + m.day,
          hhmm: String(hr).padStart(2, '0') + ':' + String(mn).padStart(2, '0')
        };
      }
    } catch (_) {}
    var dt = new Date(Date.now() - 4 * 3600 * 1000);
    var yr = dt.getUTCFullYear(), mon = dt.getUTCMonth(), dy = dt.getUTCDate();
    var h = dt.getUTCHours(), mi = dt.getUTCMinutes();
    return {
      year: yr, month: mon, day: dy, hour: h, minute: mi,
      isoDate: yr + '-' + String(mon + 1).padStart(2, '0') + '-' + String(dy).padStart(2, '0'),
      hhmm: String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0')
    };
  }
  window.pbvcGetCaracasNow = pbvcGetCaracasNow;
  var _initCcs = pbvcGetCaracasNow();
  var CAL_YEAR = _initCcs.year, CAL_MONTH = _initCcs.month, CAL_SEL_DAY = _initCcs.day;
  var _pbvcLastCaracasIso = _initCcs.isoDate;
  var CAL_STORE_KEY = 'pbvc_beta_cal_events_v2';
  var BE_ALERTS_KEY = 'pbvc_beta_be_alerts_v2';

  // Catálogo oficial completo de Renta Variable BVC / Mercosur360 (47 emisoras activas en pizarra BVC)
  var PBVC_OFFICIAL_RV_NAMES = {
    'ABC.A': 'Bancaribe Clase A',
    'ALZ.B': 'Alalza Inversiones Clase B',
    'ARC.A': 'Arca Inmuebles y Valores Clase A',
    'ARC.B': 'Arca Inmuebles y Valores Clase B',
    'BNC': 'Banco Nacional de Crédito',
    'BPV': 'Banco Provincial',
    'BVCC': 'Bolsa de Valores de Caracas',
    'BVL': 'Banco de Venezuela',
    'CCP.B': 'Clabe Capital Clase B',
    'CCR': 'Cerámica Carabobo',
    'CGQ': 'Corp. Grupo Químico',
    'CIE': 'Corp. Industrial de Energía',
    'CRM.A': 'Corimon',
    'DOM': 'Domínguez & Cía.',
    'EFE': 'Productos EFE',
    'ENV': 'Envases Venezolanos',
    'FFV.A': 'Fivenca Fondo Capital Privado A',
    'FFV.B': 'Fivenca Fondo Capital Privado B',
    'FNC': 'Fábrica Nacional de Cementos',
    'FNV': 'Fábrica Nacional de Vidrio',
    'GMC.B': 'Grupo Mantra Corp. Clase B',
    'GZL': 'Grupo Zuliano',
    'GZL.A': 'Grupo Zuliano Pref. Clase A',
    'GZL.B': 'Grupo Zuliano Pref. Clase B',
    'ICP.B': 'Inversiones Crecepymes Clase B',
    'IMP.A': 'Impulsa Venture Capital Clase A',
    'IMP.B': 'Impulsa Venture Capital Clase B',
    'IVC.A': 'Invaca Investment Company Clase A',
    'IVC.B': 'Invaca Investment Company Clase B',
    'MPA': 'Manufacturas de Papel (MANPA)',
    'MTC.B': 'Montesco Capital Global Clase B',
    'MVZ.A': 'Mercantil Serv. Financieros Clase A',
    'MVZ.B': 'Mercantil Serv. Financieros Clase B',
    'PCP.B': 'Fondo Petrolia Clase B',
    'PER': 'PC-IBC Fondo Mutual (Per Capital)',
    'PGR': 'Proagro',
    'PIV.A': 'PIVCA Promotora Inv. y Valores A',
    'PIV.B': 'PIVCA Promotora Inv. y Valores B',
    'PTN': 'Protinal',
    'RFM': 'Rendivalores Fondo Mutual',
    'RST': 'C.A. Ron Santa Teresa',
    'RST.B': 'C.A. Ron Santa Teresa Clase B',
    'SVS': 'Sivensa',
    'TDV.D': 'CANTV Clase D',
    'TPG': 'Telares de Palo Grande',
    'VMV.B': 'Venezuela Mobility Ventures Clase B',
    'VNA.B': 'Venealternative Clase B'
  };

  var PBVC_SECTOR_FALLBACK = {
    'ABC.A':'Banca y Finanzas','BNC':'Banca y Finanzas','BPV':'Banca y Finanzas','BVL':'Banca y Finanzas',
    'MVZ.A':'Banca y Finanzas','MVZ.B':'Banca y Finanzas',
    'BVCC':'Mercado de Valores','CCP.B':'Mercado de Valores','FFV.A':'Mercado de Valores','FFV.B':'Mercado de Valores',
    'GMC.B':'Mercado de Valores','ICP.B':'Mercado de Valores','IMP.A':'Mercado de Valores','IMP.B':'Mercado de Valores',
    'MTC.B':'Mercado de Valores','PCP.B':'Mercado de Valores','PER':'Mercado de Valores','PIV.A':'Mercado de Valores',
    'PIV.B':'Mercado de Valores','RFM':'Mercado de Valores','VNA.B':'Mercado de Valores',
    'ALZ.B':'Alimentos y Bebidas','EFE':'Alimentos y Bebidas','PGR':'Alimentos y Bebidas',
    'PTN':'Alimentos y Bebidas','RST':'Alimentos y Bebidas','RST.B':'Alimentos y Bebidas',
    'CCR':'Industria y Manufactura','CGQ':'Industria y Manufactura','CRM.A':'Industria y Manufactura',
    'DOM':'Industria y Manufactura','ENV':'Industria y Manufactura','FNC':'Industria y Manufactura',
    'FNV':'Industria y Manufactura','GZL':'Industria y Manufactura','GZL.A':'Industria y Manufactura',
    'GZL.B':'Industria y Manufactura','MPA':'Industria y Manufactura','SVS':'Industria y Manufactura',
    'TPG':'Industria y Manufactura',
    'ARC.A':'Inmobiliario','ARC.B':'Inmobiliario','IVC.A':'Inmobiliario','IVC.B':'Inmobiliario',
    'CIE':'Telecomunicaciones y Servicios','TDV.D':'Telecomunicaciones y Servicios','VMV.B':'Telecomunicaciones y Servicios'
  };

  // Emisoras retiradas/unificadas (no se muestran en pizarra activa, pero se respetan en historiales guardados)
  var PBVC_INACTIVE_RV = { 'ABC.B': true, 'FVI.A': true, 'FVI.B': true, 'BVC': true, 'IBC': true, 'I.FINANCIE': true, 'I.INDUSTR': true, 'IFIN': true, 'IIND': true, 'USD': true, 'BCV': true, 'PARALELO': true };

  function pbvcResolveSector(tk, hint) {
    if (PBVC_SECTOR_FALLBACK[tk]) return PBVC_SECTOR_FALLBACK[tk];
    if (typeof TICKER_SECTORS !== 'undefined' && TICKER_SECTORS && TICKER_SECTORS[tk]) {
      return TICKER_SECTORS[tk];
    }
    var h = String(hint || '').trim();
    if (h && h.toUpperCase() !== 'BVC' && h.toUpperCase() !== 'OTROS') return h;
    return 'Otros / Servicios';
  }

  function loadCatalog45() {
    var map = {};
    // Sincronizar nombres, sectores y logos hermanos con el catálogo base si existen
    try {
      if (typeof KNOWN_NAMES !== 'undefined' && KNOWN_NAMES && typeof KNOWN_NAMES === 'object') {
        Object.keys(PBVC_OFFICIAL_RV_NAMES).forEach(function (tk) {
          if (!KNOWN_NAMES[tk]) KNOWN_NAMES[tk] = PBVC_OFFICIAL_RV_NAMES[tk];
        });
      }
      if (typeof TICKER_SECTORS !== 'undefined' && TICKER_SECTORS && typeof TICKER_SECTORS === 'object') {
        Object.keys(PBVC_SECTOR_FALLBACK).forEach(function (tk) {
          TICKER_SECTORS[tk] = PBVC_SECTOR_FALLBACK[tk];
        });
      }
      if (typeof COMPANY_LOGOS !== 'undefined' && COMPANY_LOGOS && typeof COMPANY_LOGOS === 'object') {
        var logoSiblings = { 'GZL.A': 'GZL', 'GZL.B': 'GZL', 'ARC.A': 'ARC.B', 'PIV.A': 'PIV.B', 'FFV.A': 'FFV.B', 'IMP.A': 'IMP.B' };
        Object.keys(logoSiblings).forEach(function (tk) {
          var sib = logoSiblings[tk];
          if (!COMPANY_LOGOS[tk] && COMPANY_LOGOS[sib]) COMPANY_LOGOS[tk] = COMPANY_LOGOS[sib];
        });
      }
    } catch (_) {}

    var addItem = function (tkRaw, nameRaw, sectorHint, logoRaw) {
      var tk = String(tkRaw || '').toUpperCase().trim();
      if (!tk || PBVC_INACTIVE_RV[tk]) return;
      if (Array.isArray(window.PBVC_RETIRED_TICKERS) && window.PBVC_RETIRED_TICKERS.indexOf(tk) !== -1) return;
      var prev = map[tk] || {};
      var bestName = PBVC_OFFICIAL_RV_NAMES[tk] || (typeof KNOWN_NAMES !== 'undefined' && KNOWN_NAMES && KNOWN_NAMES[tk]) || (nameRaw && nameRaw !== tk ? nameRaw : '') || prev.name || tk;
      var bestSec = pbvcResolveSector(tk, sectorHint || prev.sector);
      var bestLogo = logoRaw || prev.logo || '';
      map[tk] = { tk: tk, name: bestName, sector: bestSec, logo: bestLogo };
    };

    if (Array.isArray(window.BVC_CATALOG)) {
      window.BVC_CATALOG.forEach(function (it) { if (it) addItem(it.ticker || it.tk || it.symbol, it.name || it.nombre, it.sector, it.logo || it.logoUrl || it.img); });
    }
    if (Array.isArray(window.BVC_CATALOG_EXT)) {
      window.BVC_CATALOG_EXT.forEach(function (it) { if (it) addItem(it.ticker || it.tk || it.symbol, it.name || it.nombre, it.sector, it.logo || it.logoUrl || it.img); });
    }
    if (window.BVC_COMPANIES && typeof window.BVC_COMPANIES === 'object') {
      Object.keys(window.BVC_COMPANIES).forEach(function (k) {
        var o = window.BVC_COMPANIES[k] || {};
        addItem(k, o.name, o.sector, o.logo);
      });
    }
    if (typeof KNOWN_NAMES !== 'undefined' && KNOWN_NAMES && typeof KNOWN_NAMES === 'object') {
      Object.keys(KNOWN_NAMES).forEach(function (k) { addItem(k, KNOWN_NAMES[k], '', ''); });
    }
    if (window.PBVC_LIVE_BY_TK && typeof window.PBVC_LIVE_BY_TK === 'object') {
      Object.keys(window.PBVC_LIVE_BY_TK).forEach(function (k) {
        var r = window.PBVC_LIVE_BY_TK[k] || {};
        addItem(k, r.name || '', r.sector || '', '');
      });
    }
    // Garantiza siempre las 47 emisoras oficiales de Renta Variable BVC / Mercosur360
    Object.keys(PBVC_OFFICIAL_RV_NAMES).forEach(function (tk) {
      addItem(tk, PBVC_OFFICIAL_RV_NAMES[tk], PBVC_SECTOR_FALLBACK[tk] || '', '');
    });
    ALL_ISSUERS = window.PBVC_ALL_ISSUERS = Object.values(map).sort(function (a, b) { return a.tk.localeCompare(b.tk); });
  }

  function issuerBadgeHtml(tk, logo) {
    if (typeof window.getCompanyLogoHtml === 'function') {
      var h = window.getCompanyLogoHtml(tk);
      if (h) return h;
    }
    if (logo) {
      return '<img src="' + logo + '" alt="' + tk + '" class="w-6 h-6 rounded-full object-contain bg-white/95 p-0.5 shrink-0 border border-slate-700" onerror="this.style.display=\'none\'" />';
    }
    var initials = tk.replace(/[^A-Z0-9]/g, '').slice(0, 3);
    return '<span class="w-6 h-6 rounded-full inline-flex items-center justify-center text-[9px] font-black shrink-0 border border-amber-400/40 bg-slate-900 text-amber-300">' + initials + '</span>';
  }
  window.pbvcIssuerBadgeHtml = issuerBadgeHtml;

  function populateAllIssuerSelectors() {
    var ids = ['ficha-select', 'buy-calc-ticker', 'ord-ticker', 'duel-add-select', 'pbvc-split-ticker', 'bt-ticker', 'pbvc-div-ticker'];
    ids.forEach(function (id) {
      var sel = document.getElementById(id);
      if (!sel) return;
      var prev = sel.value;
      sel.innerHTML = ALL_ISSUERS.map(function (it) {
        return '<option value="' + it.tk + '">' + it.tk + ' — ' + it.name + '</option>';
      }).join('');
      if (prev && Array.from(sel.options).some(function (o) { return o.value === prev; })) sel.value = prev;
      else if (id === 'buy-calc-ticker' || id === 'ord-ticker' || id === 'bt-ticker') sel.value = 'BVCC';
      else if (id === 'pbvc-split-ticker') sel.value = 'BPV';
    });
  }

  // 1. Render Precio de Salida Sin Perder
  window.renderBreakevenCard = function renderBreakevenCard() {
    var sumEl = document.getElementById('pbvc-be-summary');
    var rowsEl = document.getElementById('pbvc-be-rows');
    if (!sumEl || !rowsEl || typeof WALLETS === 'undefined') return;
    var w = WALLETS[activeWallet] || { positions: [], trades: [] };
    var usdPar = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 1) || 1;
    var usdBcv = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('bcv') : usdPar) || usdPar;
    var sellFee = 0.0574;
    var alerts = {};
    try { alerts = JSON.parse(localStorage.getItem(BE_ALERTS_KEY) || '{}'); } catch (_) {}

    var realizedBs = 0, realizedUsd = 0;
    var tradesList = Array.isArray(w.trades) ? w.trades : [];
    var avgTracker = {};
    tradesList.slice().sort(function (a, b) {
      return String(a.date || a.Fecha || '').localeCompare(String(b.date || b.Fecha || ''));
    }).forEach(function (t) {
      var tk = String(t.ticker || t.Ticker || '').toUpperCase().trim();
      var tp = String(t.type || t.Tipo || 'BUY').toUpperCase();
      var qty = Number(t.shares || t.qty || t.Titulos || 0);
      var bs = Number(t.totalBs || t.Total_Bs || 0);
      var rP = Number(t.rateParallel || t.rate || usdPar) || usdPar;
      var uVal = Number(t.totalUsd || 0) > 0 ? Number(t.totalUsd) : (bs > 0 ? bs / rP : 0);
      if (!avgTracker[tk]) avgTracker[tk] = { qty: 0, costBs: 0, costUsd: 0 };
      if (tp === 'BUY' || tp === 'COMPRA') {
        avgTracker[tk].qty += qty; avgTracker[tk].costBs += bs; avgTracker[tk].costUsd += uVal;
      } else if (tp === 'SELL' || tp === 'VENTA') {
        if (avgTracker[tk].qty > 0 && qty > 0) {
          var sQty = Math.min(qty, avgTracker[tk].qty);
          var cBs = (avgTracker[tk].costBs / avgTracker[tk].qty) * sQty;
          var cUsd = (avgTracker[tk].costUsd / avgTracker[tk].qty) * sQty;
          realizedBs += (bs - cBs);
          realizedUsd += (uVal - cUsd);
          avgTracker[tk].qty -= sQty;
          avgTracker[tk].costBs = Math.max(0, avgTracker[tk].costBs - cBs);
          avgTracker[tk].costUsd = Math.max(0, avgTracker[tk].costUsd - cUsd);
        }
      } else if (tp === 'CASH_DIV' || tp === 'DIVIDEND' || tp === 'DIV') {
        realizedBs += bs;
        realizedUsd += uVal;
      }
    });
    var stDivs = (window.state && Array.isArray(window.state.dividends)) ? window.state.dividends : [];
    stDivs.forEach(function (d) {
      var amtBs = Number(d.amountBs || d.totalBs || d.amount || 0);
      if (amtBs > 0) {
        realizedBs += amtBs;
        realizedUsd += (Number(d.amountUsd || 0) > 0 ? Number(d.amountUsd) : amtBs / usdPar);
      }
    });
    var realizedBcv = usdBcv > 0 ? (realizedBs / usdBcv) : 0;

    var totalCostBs = Number(w.costBs || 0);
    var totalValBs = Number(w.bs || 0);
    var totalInvUsd = Number(w.invUsdHist || 0) || (usdPar > 0 ? totalCostBs / usdPar : 0);
    var totalValUsd = Number(w.usd || 0);
    var enJuegoPar = totalValUsd - totalInvUsd;
    var enJuegoBs = totalValBs - totalCostBs;
    var enJuegoBcv = usdBcv > 0 ? (enJuegoBs / usdBcv) : 0;

    sumEl.innerHTML =
      '<div class="card-2 rounded-xl p-3 space-y-1">' +
        '<div class="flex items-center justify-between"><span class="text-[10px] font-extrabold uppercase text-sky-400">YA COBRADO (EFECTIVO)</span><span class="rounded bg-slate-800 px-2 py-0.5 text-[10px] muted">Ventas cerradas + Dividendos</span></div>' +
        '<div class="text-lg font-black ' + (realizedUsd >= 0 ? 'text-emerald-400' : 'text-rose-400') + ' sensitive">' + (realizedUsd >= 0 ? '+' : '-') + '$' + Math.abs(realizedUsd).toFixed(2) + ' <span class="text-xs font-bold muted">Par.</span></div>' +
        '<div class="text-[11px] muted sensitive">BCV: ' + (realizedBcv >= 0 ? '+' : '-') + '$' + Math.abs(realizedBcv).toFixed(2) + ' · ' + (realizedBs >= 0 ? '+' : '-') + 'Bs. ' + Math.abs(realizedBs).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' · Dinero ya materializado.</div>' +
      '</div>' +
      '<div class="card-2 rounded-xl p-3 space-y-1">' +
        '<div class="flex items-center justify-between"><span class="text-[10px] font-extrabold uppercase text-amber-300">EN JUEGO HOY (ACCIONES ABIERTAS)</span><span class="rounded bg-slate-800 px-2 py-0.5 text-[10px] muted">Posición sin vender</span></div>' +
        '<div class="text-lg font-black ' + (enJuegoPar >= 0 ? 'text-emerald-400' : 'text-rose-400') + ' sensitive">' + (enJuegoPar >= 0 ? '+' : '-') + '$' + Math.abs(enJuegoPar).toFixed(2) + ' <span class="text-xs font-bold muted">Par.</span></div>' +
        '<div class="text-[11px] muted sensitive">BCV: ' + (enJuegoBcv >= 0 ? '+' : '-') + '$' + Math.abs(enJuegoBcv).toFixed(2) + ' · ' + (enJuegoBs >= 0 ? '+' : '-') + 'Bs. ' + Math.abs(enJuegoBs).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</div>' +
      '</div>';

    rowsEl.innerHTML = w.positions.map(function (p) {
      var px = Number(LIVE_BY_TK[p.ticker]?.price_bs || p.liveBs || p.avgBs || 0);
      var beBs = Number(p.avgBs || 0) / (1 - sellFee);
      var netGainPct = beBs > 0 ? ((px - beBs) / beBs) * 100 : 0;
      var win = netGainPct >= 0;
      var alertVal = alerts[p.ticker] !== undefined ? alerts[p.ticker] : beBs.toFixed(2);
      return '<div class="card-2 rounded-xl p-3 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between text-xs">' +
        '<div>' +
          '<div class="font-extrabold">' + p.ticker + ' <span class="font-normal muted sensitive">' + Number(p.qty).toLocaleString('es-VE') + ' acciones · Precio hoy: <strong>Bs. ' + px.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</strong></span></div>' +
          '<div class="text-[11px] muted sensitive">Vendes sin perder desde: <strong class="text-white">Bs. ' + beBs.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</strong> ($' + (beBs / usdPar).toFixed(2) + ' Par. · $' + (beBs / usdBcv).toFixed(2) + ' BCV)</div>' +
        '</div>' +
        '<div class="flex flex-wrap items-center gap-2 shrink-0">' +
          '<span class="rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ' + (win ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300') + '">' + (win ? 'Ya ganas al vender ' : 'Bajo breakeven ') + (netGainPct >= 0 ? '+' : '') + netGainPct.toFixed(1) + '%</span>' +
          '<label class="flex items-center gap-1 text-[11px] muted">Avisar si baja a (Bs.): <input type="number" step="0.01" value="' + alertVal + '" onchange="window.pbvcSaveBeAlert(\'' + p.ticker + '\', this.value)" class="input-field w-24 py-0.5 px-2 text-right text-xs font-bold" /></label>' +
        '</div>' +
      '</div>';
    }).join('');
  }
  window.pbvcSaveBeAlert = function (tk, val) {
    try {
      var a = JSON.parse(localStorage.getItem(BE_ALERTS_KEY) || '{}');
      a[tk] = val;
      localStorage.setItem(BE_ALERTS_KEY, JSON.stringify(a));
      if (typeof window.pbvcSaveAllNow === 'function') {
        window.pbvcSaveAllNow(function (st) { st.beAlertsV2 = a; });
      }
      if (typeof showToast === 'function') showToast('Alerta breakeven guardada para ' + tk + ': Bs. ' + val);
    } catch (_) {}
  };

  // 2. Gráfica 3 Líneas con oscilaciones diarias reales + botones 1M/3M/6M/1A/Todo
  var PBVC_PAR_HIST_MAP = null;
  var PBVC_PAR_HIST_LOADING = false;
  var PBVC_LAST_RANGE = 'D1';
  var PBVC_USER_PICKED_RANGE = false;
  var PBVC_LINES3_MODE = 'roi'; // 'roi' = Mi Ganancia Real (ROI/Dietz) | 'twr' = TWR diario
  var PBVC_MODAL_CHART = null;

  function pbvcEnsureLines3ToolbarControls(btnContainer) {
    if (!btnContainer || btnContainer.dataset.pbvcExtBound === '1') return;
    btnContainer.dataset.pbvcExtBound = '1';
    var wrap = document.createElement('span');
    wrap.id = 'pbvc-lines3-extra-ctrls';
    wrap.className = 'inline-flex items-center gap-1 ml-1 pl-1.5 border-l';
    wrap.style.borderColor = 'var(--border)';
    wrap.innerHTML =
      '<button type="button" id="pbvc-l3-mode-roi" onclick="window.setLines3Mode(\'roi\')" title="Ganancia real sobre tu capital invertido (coincide con tu tarjeta Nominal Bs.)" class="rounded px-1.5 py-0.5 text-[10px] font-bold bg-emerald-500/20 text-emerald-400">Real</button>' +
      '<button type="button" id="pbvc-l3-mode-twr" onclick="window.setLines3Mode(\'twr\')" title="Retorno Ponderado por Tiempo (TWR, estándar de fondos)" class="card-2 rounded px-1.5 py-0.5 text-[10px] font-bold">TWR</button>' +
      '<button type="button" id="pbvc-l3-expand-btn" onclick="window.pbvcOpenLines3Modal()" title="Ampliar gráfica a pantalla completa" class="card-2 rounded px-1.5 py-0.5 text-[10px] font-bold hover:border-amber-400 transition">⤢ Ampliar</button>';
    btnContainer.appendChild(wrap);
  }

  function pbvcSyncModeButtons() {
    ['pbvc-l3-mode-roi', 'pbvc-modal-mode-roi'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.className = PBVC_LINES3_MODE === 'roi'
        ? 'rounded px-1.5 py-0.5 text-[10px] font-bold bg-emerald-500/20 text-emerald-400'
        : 'card-2 rounded px-1.5 py-0.5 text-[10px] font-bold';
    });
    ['pbvc-l3-mode-twr', 'pbvc-modal-mode-twr'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.className = PBVC_LINES3_MODE === 'twr'
        ? 'rounded px-1.5 py-0.5 text-[10px] font-bold bg-emerald-500/20 text-emerald-400'
        : 'card-2 rounded px-1.5 py-0.5 text-[10px] font-bold';
    });
  }

  window.setLines3Mode = function (mode) {
    PBVC_LINES3_MODE = (mode === 'twr') ? 'twr' : 'roi';
    pbvcSyncModeButtons();
    if (typeof window.setLines3Range === 'function') window.setLines3Range(PBVC_LAST_RANGE);
  };

  function pbvcSyncLines3ModalIfOpen() {
    var modal = document.getElementById('pbvc-lines3-modal');
    if (!modal || modal.classList.contains('hidden')) return;
    if (typeof charts === 'undefined' || !charts.lines3 || !window.Chart) return;
    var rangeBtns = modal.querySelectorAll('button[data-modal-range]');
    rangeBtns.forEach(function (b) {
      var active = b.getAttribute('data-modal-range') === PBVC_LAST_RANGE;
      b.className = active
        ? 'rounded px-2 py-1 text-xs font-bold bg-sky-500/20 text-sky-400'
        : 'card-2 rounded px-2 py-1 text-xs font-bold';
    });
    pbvcSyncModeButtons();
    var mInterp = document.getElementById('pbvc-modal-interp');
    var srcInterp = document.getElementById('lines3-interpretation');
    if (mInterp && srcInterp) mInterp.innerHTML = srcInterp.innerHTML;
    var cv = document.getElementById('pbvc-lines3-modal-canvas');
    if (!cv) return;
    var labelsCopy = (charts.lines3.data && Array.isArray(charts.lines3.data.labels)) ? charts.lines3.data.labels.slice() : [];
    var isLight = document.body && document.body.classList.contains('theme-light');
    var tickCol = isLight ? '#52637A' : '#94A3B8';
    var gridCol = isLight ? 'rgba(16,35,63,0.08)' : 'rgba(148,163,184,0.10)';
    var hoverBorder = isLight ? '#FFFFFF' : '#0F172A';
    var cleanDatasets = (charts.lines3.data && Array.isArray(charts.lines3.data.datasets) ? charts.lines3.data.datasets : []).map(function (ds) {
      return {
        label: ds.label || '',
        data: Array.isArray(ds.data) ? ds.data.slice() : [],
        borderColor: ds.borderColor || '#10B981',
        backgroundColor: ds.borderColor || '#10B981',
        borderWidth: ds.borderWidth || 2.2,
        borderDash: Array.isArray(ds.borderDash) ? ds.borderDash.slice() : [],
        order: ds.order || 1,
        tension: 0.25,
        radius: 0,
        pointRadius: 0,
        pointHoverRadius: 5,
        pointHoverBorderWidth: 2,
        pointHoverBorderColor: hoverBorder,
        pointHoverBackgroundColor: ds.borderColor || '#10B981',
        pointBorderColor: ds.borderColor || '#10B981',
        pointBackgroundColor: ds.borderColor || '#10B981',
        pointHitRadius: 18,
        spanGaps: false
      };
    });
    var renderModal = function () {
      if (PBVC_MODAL_CHART) { try { PBVC_MODAL_CHART.destroy(); } catch (_) {} PBVC_MODAL_CHART = null; }
      try { var prev = Chart.getChart(cv); if (prev) prev.destroy(); } catch (_) {}
      PBVC_MODAL_CHART = new Chart(cv.getContext('2d'), {
        type: 'line',
        data: { labels: labelsCopy, datasets: cleanDatasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 120 },
          interaction: { mode: 'index', intersect: false },
          elements: { point: { radius: 0, hoverRadius: 5, hitRadius: 18 } },
          plugins: {
            legend: { labels: { color: tickCol, boxWidth: 12, font: { size: 12 } } },
            tooltip: {
              enabled: true,
              mode: 'index',
              intersect: false,
              callbacks: {
                label: function (ctx) {
                  var v = ctx.parsed && ctx.parsed.y;
                  if (v === null || v === undefined || !isFinite(v)) return null;
                  var sign = v >= 0 ? '+' : '';
                  return ' ' + ctx.dataset.label + ': ' + sign + v.toFixed(2).replace('.', ',') + '%';
                }
              }
            }
          },
          scales: {
            x: {
              grid: { display: false },
              border: { display: false },
              ticks: {
                color: tickCol,
                autoSkip: false,
                maxRotation: 0,
                font: { size: 11 },
                callback: function (val, index) {
                  var total = labelsCopy.length;
                  if (total <= 10) return labelsCopy[index];
                  var step = Math.ceil((total - 1) / 8);
                  if (index === 0 || index === total - 1) return labelsCopy[index];
                  if (index % step === 0 && (total - 1 - index) >= Math.ceil(step * 0.6)) return labelsCopy[index];
                  return '';
                }
              }
            },
            y: {
              grid: { color: gridCol, drawBorder: false },
              border: { display: false },
              ticks: { color: tickCol, font: { size: 11 } }
            }
          }
        }
      });
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(renderModal);
    else setTimeout(renderModal, 30);
  }

  window.pbvcCloseLines3Modal = function () {
    var modal = document.getElementById('pbvc-lines3-modal');
    if (modal) modal.classList.add('hidden');
    if (PBVC_MODAL_CHART) { try { PBVC_MODAL_CHART.destroy(); } catch (_) {} PBVC_MODAL_CHART = null; }
  };

  window.pbvcOpenLines3Modal = function () {
    var modal = document.getElementById('pbvc-lines3-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'pbvc-lines3-modal';
      modal.className = 'fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-sm';
      modal.innerHTML =
        '<div class="card rounded-2xl w-full max-w-6xl max-h-[94vh] overflow-y-auto p-4 sm:p-6 space-y-3 border shadow-2xl" style="border-color: var(--border);" onclick="event.stopPropagation()">' +
          '<div class="flex flex-wrap items-center justify-between gap-2">' +
            '<div class="font-extrabold text-sm sm:text-base">Mi Inversión vs. IBC e Inflación (Vista Ampliada)</div>' +
            '<div class="flex flex-wrap items-center gap-1.5">' +
              ['D1','1M','3M','6M','YTD','1A','Todo'].map(function (r) {
                return '<button type="button" data-modal-range="' + r + '" onclick="window.setLines3Range(\'' + r + '\', this)" class="card-2 rounded px-2 py-1 text-xs font-bold">' + r + '</button>';
              }).join('') +
              '<span class="inline-flex items-center gap-1 ml-1 pl-2 border-l" style="border-color: var(--border);">' +
                '<button type="button" id="pbvc-modal-mode-roi" onclick="window.setLines3Mode(\'roi\')" class="rounded px-1.5 py-0.5 text-[10px] font-bold bg-emerald-500/20 text-emerald-400">Real</button>' +
                '<button type="button" id="pbvc-modal-mode-twr" onclick="window.setLines3Mode(\'twr\')" class="card-2 rounded px-1.5 py-0.5 text-[10px] font-bold">TWR</button>' +
              '</span>' +
              '<button type="button" onclick="window.pbvcCloseLines3Modal()" class="card-2 rounded px-2.5 py-1 text-xs font-extrabold hover:border-rose-400 ml-1">✕ Cerrar</button>' +
            '</div>' +
          '</div>' +
          '<div style="height: min(62vh, 520px); position: relative;"><canvas id="pbvc-lines3-modal-canvas"></canvas></div>' +
          '<div id="pbvc-modal-interp" class="card-2 rounded-xl p-3 text-xs space-y-1.5"></div>' +
        '</div>';
      modal.addEventListener('click', function () { window.pbvcCloseLines3Modal(); });
      document.body.appendChild(modal);
      document.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape') window.pbvcCloseLines3Modal();
      });
    }
    modal.classList.remove('hidden');
    pbvcSyncLines3ModalIfOpen();
  };

  function loadRealParallelHistoryOnce() {
    if (PBVC_PAR_HIST_MAP || PBVC_PAR_HIST_LOADING) return;
    PBVC_PAR_HIST_LOADING = true;
    var p = (typeof window.ensureParallelHistoryLoaded === 'function')
      ? window.ensureParallelHistoryLoaded()
      : fetch('https://ve.dolarapi.com/v1/historicos/dolares/paralelo').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    Promise.resolve(p).then(function (arr) {
      PBVC_PAR_HIST_LOADING = false;
      if (!Array.isArray(arr) || !arr.length) return;
      var m = {};
      arr.forEach(function (row) {
        var dt = String(row.fecha || row.date || '').slice(0, 10);
        var val = Number(row.promedio || row.venta || row.compra || row.valor || row.price || 0);
        if (dt && val > 0) m[dt] = val;
      });
      PBVC_PAR_HIST_MAP = m;
      if (typeof window.renderWallets === 'function') { try { window.renderWallets(); } catch (_) {} }
      if (typeof window.pbvcRebuildResumenCharts === 'function') { try { window.pbvcRebuildResumenCharts(); } catch (_) {} }
      if (typeof window.renderWallets === 'function') { try { window.renderWallets(); } catch (_) {} }
      if (typeof window.setLines3Range === 'function') { try { window.setLines3Range(PBVC_LAST_RANGE); } catch (_) {} }
    }).catch(function () { PBVC_PAR_HIST_LOADING = false; });
  }
  window.pbvcLoadParallelHist = loadRealParallelHistoryOnce;

  // Ancla histórica verificada de cierre dic 2025 (USDT P2P / Paralelo Venezuela) para ventanas 1A/Todo cuando DolarAPI inicia en feb 2026
  var PBVC_PAR_ANCHORS = {
    '2025-12-30': 570.78
  };

  function getRealParallelRateAt(dateStr, fallbackRate, tradesByDateRate) {
    var merged = Object.assign({}, PBVC_PAR_ANCHORS, PBVC_PAR_HIST_MAP || {});
    var keys = Object.keys(merged).sort();
    if (keys.length) {
      if (merged[dateStr] > 0) return merged[dateStr];
      var prevKey = '', nextKey = '';
      for (var i = 0; i < keys.length; i++) {
        if (keys[i] <= dateStr) prevKey = keys[i];
        else { nextKey = keys[i]; break; }
      }
      if (prevKey) {
        // Si hay brecha >4 días entre el ancla dic 2025 y el inicio de DolarAPI, interpola linealmente en vez de dejar meseta plana
        if (nextKey) {
          var msPrev = Date.parse(prevKey + 'T00:00:00');
          var msNext = Date.parse(nextKey + 'T00:00:00');
          var msCur = Date.parse(dateStr + 'T00:00:00');
          if ((msNext - msPrev) / 86400000 > 4 && msCur > msPrev && msCur < msNext) {
            return merged[prevKey] + (merged[nextKey] - merged[prevKey]) * ((msCur - msPrev) / (msNext - msPrev));
          }
        }
        return merged[prevKey];
      }
      // Fecha anterior al primer dato histórico real: jamás sustituir con fxToday (evita caídas falsas de -50% en 1A)
      if (tradesByDateRate && tradesByDateRate[dateStr] > 0) return tradesByDateRate[dateStr];
      return 0;
    }
    if (tradesByDateRate && tradesByDateRate[dateStr] > 0) return tradesByDateRate[dateStr];
    return fallbackRate;
  }
  window.pbvcGetHistParallelForDate = function (dateStr, fallbackRate) {
    loadRealParallelHistoryOnce();
    return getRealParallelRateAt(String(dateStr || '').slice(0, 10), fallbackRate || 0, null);
  };

  var PBVC_PORT_PRICE_HIST = { byTk: {}, loadedKey: '', loadingKey: '' };

  function loadPortfolioPriceHistoryOnce(tickers, fromDate) {
    if (!Array.isArray(tickers) || !tickers.length || !fromDate) return;
    var url = SB_URL || window.DEFAULT_SUPABASE_URL || '';
    var key = SB_KEY || window.DEFAULT_SUPABASE_ANON_KEY || '';
    if (!url || !key) return;
    var uniq = Array.from(new Set(tickers.map(function (t) { return String(t || '').toUpperCase().trim(); }).filter(Boolean))).sort();
    if (!uniq.length) return;
    var reqKey = uniq.join(',') + '|' + fromDate;
    if (PBVC_PORT_PRICE_HIST.loadedKey === reqKey || PBVC_PORT_PRICE_HIST.loadingKey === reqKey) return;
    PBVC_PORT_PRICE_HIST.loadingKey = reqKey;

    var inList = uniq.map(function (t) { return '"' + t.replace(/"/g, '') + '"'; }).join(',');
    var endpoint = url + '/rest/v1/price_history?select=ticker,trade_date,close_bs&ticker=in.(' + encodeURIComponent(inList) + ')&trade_date=gte.' + encodeURIComponent(fromDate) + '&order=trade_date.asc&limit=5000';
    fetch(endpoint, { headers: { 'apikey': key } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (rows) {
        PBVC_PORT_PRICE_HIST.loadingKey = '';
        PBVC_PORT_PRICE_HIST.loadedKey = reqKey;
        if (!Array.isArray(rows) || !rows.length) return;
        rows.forEach(function (r) {
          var tk = String(r.ticker || '').toUpperCase().trim();
          var dt = String(r.trade_date || '').slice(0, 10);
          var px = Number(r.close_bs || 0);
          if (!tk || !dt || !(px > 0)) return;
          if (!PBVC_PORT_PRICE_HIST.byTk[tk]) PBVC_PORT_PRICE_HIST.byTk[tk] = {};
          PBVC_PORT_PRICE_HIST.byTk[tk][dt] = px;
        });
        if (typeof window.setLines3Range === 'function') {
          try { window.setLines3Range(PBVC_LAST_RANGE); } catch (_) {}
        }
      })
      .catch(function () { PBVC_PORT_PRICE_HIST.loadingKey = ''; });
  }

  window.setLines3Range = function (range, btnEl) {
    if (btnEl) {
      PBVC_USER_PICKED_RANGE = true;
      PBVC_LAST_RANGE = (range === 'Inicio') ? 'D1' : (range || 'D1');
    } else if (range && range !== '1A') {
      PBVC_LAST_RANGE = (range === 'Inicio') ? 'D1' : range;
    } else if (!PBVC_USER_PICKED_RANGE) {
      // Mantiene D1 como vista por defecto cuando otros módulos inicializan el gráfico sin click del usuario
      PBVC_LAST_RANGE = PBVC_LAST_RANGE || 'D1';
    }
    var activeRange = PBVC_LAST_RANGE || 'D1';
    if (activeRange === 'Inicio') activeRange = 'D1';

    var btnContainer = document.getElementById('lines3-tf-btns') || ((btnEl && btnEl.parentElement) ? btnEl.parentElement : null);
    if (btnContainer) {
      pbvcEnsureLines3ToolbarControls(btnContainer);
      btnContainer.querySelectorAll('button').forEach(function (b) {
        if (b.closest && b.closest('#pbvc-lines3-extra-ctrls')) return;
        var rAttr = b.getAttribute('data-range') || b.textContent.trim();
        var isMatch = (rAttr === activeRange);
        b.className = isMatch
          ? 'rounded px-1.5 py-0.5 bg-sky-500/20 text-sky-400'
          : 'card-2 rounded px-1.5 py-0.5';
      });
      pbvcSyncModeButtons();
    }
    if (typeof charts === 'undefined' || !charts.lines3) return;
    loadRealParallelHistoryOnce();

    var w = (typeof WALLETS !== 'undefined' && typeof activeWallet !== 'undefined') ? WALLETS[activeWallet] : null;
    var fxToday = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 1) || 1;
    var trades = (w && Array.isArray(w.trades)) ? w.trades.slice() : [];
    trades.sort(function (a, b) {
      var da = String(a.tradeDate || a.date || a.Fecha || '').slice(0, 10);
      var db = String(b.tradeDate || b.date || b.Fecha || '').slice(0, 10);
      return da.localeCompare(db);
    });

    if (!trades.length || !w || !w.positions || !w.positions.length) {
      charts.lines3.data.labels = [];
      charts.lines3.data.datasets[0].data = [];
      charts.lines3.data.datasets[1].data = [];
      charts.lines3.data.datasets[2].data = [];
      charts.lines3.update();
      var emptyInterp = document.getElementById('lines3-interpretation');
      if (emptyInterp) {
        emptyInterp.innerHTML = '<div class="muted">Registra tu primera operación en esta cartera para comparar tu rendimiento contra el índice IBC y el dólar paralelo.</div>';
      }
      return;
    }

    // 1. IBC histórico real (cierres oficiales BVC dic 2025 – dic 2026 + snapshots + dato vivo Supabase)
    var IBC_SEED = {
      '2025-12-30': 2082.26, '2026-06-09': 5562.90, '2026-06-19': 5601.96,
      '2026-06-22': 5521.80, '2026-06-23': 5727.00, '2026-06-30': 5478.02,
      '2026-07-29': 5129.71, '2026-07-30': 5110.92, '2026-07-31': 5134.46,
      '2026-08-26': 5690.10, '2026-08-28': 5625.11, '2026-08-31': 5588.28,
      '2026-09-08': 6374.38, '2026-09-18': 7096.02, '2026-09-22': 7247.61,
      '2026-09-25': 7340.50, '2026-09-28': 7324.03, '2026-09-30': 7257.00,
      '2026-10-09': 9385.56, '2026-10-13': 9385.56, '2026-10-16': 9907.90,
      '2026-10-27': 9010.31, '2026-10-30': 8483.27, '2026-11-06': 8351.09,
      '2026-11-13': 8745.52, '2026-11-17': 9009.34, '2026-11-20': 9157.61,
      '2026-11-25': 9584.94, '2026-11-26': 9667.93, '2026-11-27': 9187.43,
      '2026-11-30': 8965.95, '2026-12-11': 9280.41, '2026-12-18': 8918.26,
      '2026-12-23': 9333.34, '2026-12-30': 9981.09
    };
    var ibcByDate = Object.assign({}, IBC_SEED);
    var st = window.state || {};
    if (Array.isArray(st.snapshots)) {
      st.snapshots.forEach(function (s) {
        if (s && s.date && Number(s.ibc) >= 1000) ibcByDate[String(s.date).slice(0, 10)] = Number(s.ibc);
      });
    }
    var todayStr = (function () {
      try {
        return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
      } catch (_) {
        return new Date(Date.now() - 4 * 3600000).toISOString().slice(0, 10);
      }
    })();
    var liveIbc = Number(st.macro && st.macro.ibc || 0);
    if (!liveIbc && window.PBVC_LIVE_BY_TK) {
      var anyRow = Object.values(window.PBVC_LIVE_BY_TK).find(function (r) { return Number(r && r.ibc) >= 1000; });
      if (anyRow) liveIbc = Number(anyRow.ibc);
    }
    if (liveIbc >= 1000) ibcByDate[todayStr] = liveIbc;

    var ibcKeys = Object.keys(ibcByDate).sort();
    var earliestIbcDate = ibcKeys[0] || '2025-12-30';
    function getIbcAt(d) {
      if (ibcByDate[d]) return ibcByDate[d];
      var prevKey = '', nextKey = '';
      for (var i = 0; i < ibcKeys.length; i++) {
        if (ibcKeys[i] <= d) prevKey = ibcKeys[i];
        else { nextKey = ibcKeys[i]; break; }
      }
      if (!prevKey) return 0;
      if (nextKey) {
        var msPrev = Date.parse(prevKey + 'T00:00:00');
        var msNext = Date.parse(nextKey + 'T00:00:00');
        var msCur = Date.parse(d + 'T00:00:00');
        var gapDays = (msNext - msPrev) / 86400000;
        // Entre hitos históricos separados >4 días (antes de capturas diarias), puentea linealmente para evitar mesetas falsas
        if (gapDays > 4 && msCur > msPrev && msCur < msNext) {
          var ratio = (msCur - msPrev) / (msNext - msPrev);
          return ibcByDate[prevKey] + (ibcByDate[nextKey] - ibcByDate[prevKey]) * ratio;
        }
      }
      return ibcByDate[prevKey];
    }

    // 2. Fechas reales combinadas según el rango seleccionado (línea de tiempo maestra unificada hasta Hoy)
    var firstTradeDate = String(trades[0].tradeDate || trades[0].date || trades[0].Fecha || '').slice(0, 10);
    var walletTickers = [];
    var tradeRateByDate = {};
    var lastTrRate = 0;
    var allKnownDates = {};
    trades.forEach(function (t) {
      var d = String(t.tradeDate || t.date || t.Fecha || '').slice(0, 10);
      var tk = String(t.ticker || t.Ticker || '').toUpperCase().trim();
      if (tk) walletTickers.push(tk);
      if (!d) return;
      allKnownDates[d] = true;
      var rp = Number(t.rateParallel || t.rate || 0);
      if (rp > 0) lastTrRate = rp;
      if (lastTrRate > 0) tradeRateByDate[d] = lastTrRate;
    });
    loadPortfolioPriceHistoryOnce(walletTickers, firstTradeDate || earliestIbcDate);

    walletTickers.forEach(function (tk) {
      var m = PBVC_PORT_PRICE_HIST.byTk[tk];
      if (m) {
        Object.keys(m).forEach(function (d) { if (d <= todayStr) allKnownDates[d] = true; });
      }
    });
    ibcKeys.forEach(function (d) { if (d <= todayStr) allKnownDates[d] = true; });
    if (PBVC_PAR_HIST_MAP) {
      Object.keys(PBVC_PAR_HIST_MAP).forEach(function (d) {
        if (d <= todayStr) allKnownDates[d] = true;
      });
    }
    allKnownDates[todayStr] = true;

    var sortedKnown = Object.keys(allKnownDates).sort();
    var todayMs = Date.parse(todayStr + 'T12:00:00Z');
    var curYear = Number(todayStr.slice(0, 4)) || new Date().getFullYear();
    var prevYearEnd = String(curYear - 1) + '-12-31';

    function shiftMonthsIso(isoStr, deltaMonths) {
      var p = isoStr.split('-').map(Number);
      var dt = new Date(Date.UTC(p[0], (p[1] - 1) + deltaMonths, p[2]));
      return dt.toISOString().slice(0, 10);
    }

    var minDateStr = null;
    if (activeRange === 'D1') {
      minDateStr = firstTradeDate || sortedKnown[0];
    } else if (activeRange === 'YTD') {
      // Base financiera YTD: último cierre hábil del año anterior (ej. 2026-12-30/31) hasta Hoy
      var ytdBase = '';
      for (var yi = sortedKnown.length - 1; yi >= 0; yi--) {
        if (sortedKnown[yi] <= prevYearEnd) { ytdBase = sortedKnown[yi]; break; }
      }
      minDateStr = ytdBase || (String(curYear) + '-01-01');
    } else if (activeRange === 'Todo') {
      minDateStr = (firstTradeDate && firstTradeDate < earliestIbcDate) ? firstTradeDate : earliestIbcDate;
    } else if (activeRange === '1A') {
      var raw1A = shiftMonthsIso(todayStr, -12);
      // En 1A mantiene la ventana real de 12 meses (desde cierre dic año anterior o primer dato IBC) sin recortar a firstTradeDate
      minDateStr = (raw1A < earliestIbcDate) ? earliestIbcDate : raw1A;
    } else {
      var monthsMap = { '1M': -1, '3M': -3, '6M': -6 };
      var rawWin = monthsMap[activeRange] ? shiftMonthsIso(todayStr, monthsMap[activeRange]) : new Date(todayMs - 365 * 86400000).toISOString().slice(0, 10);
      minDateStr = (rawWin < earliestIbcDate) ? earliestIbcDate : rawWin;
    }

    // Garantiza fecha base exacta (si minDateStr no tiene punto exacto, toma el último punto previo <= minDateStr)
    var anchorDate = minDateStr;
    if (minDateStr && allKnownDates[minDateStr] !== true) {
      for (var ai = sortedKnown.length - 1; ai >= 0; ai--) {
        if (sortedKnown[ai] <= minDateStr) { anchorDate = sortedKnown[ai]; break; }
      }
    }

    var allDates = sortedKnown.filter(function (d) {
      return d <= todayStr && (!anchorDate || d >= anchorDate);
    });
    if (activeRange === 'D1' && firstTradeDate && allDates.indexOf(firstTradeDate) === -1) {
      allDates.unshift(firstTradeDate);
      allDates.sort();
    }
    if (allDates.indexOf(todayStr) === -1) {
      allDates.push(todayStr);
      allDates.sort();
    }
    if (allDates.length < 2) {
      var idxToday = sortedKnown.indexOf(todayStr);
      if (idxToday > 0) allDates = [sortedKnown[idxToday - 1], todayStr];
      else allDates = sortedKnown.slice(-2);
    }

    // 3. Precios diarios REALES por emisora (Supabase price_history + history_20 + precio vivo)
    var curPrices = {};
    w.positions.forEach(function (p) { curPrices[String(p.ticker || '').toUpperCase().trim()] = Number(p.liveBs || p.avgBs || 0); });
    var liveMap = window.PBVC_LIVE_BY_TK || LIVE_BY_TK || {};
    var priceMapsByTk = {};
    var priceKeysByTk = {};

    walletTickers.forEach(function (tk) {
      if (priceMapsByTk[tk]) return;
      var pm = Object.assign({}, PBVC_PORT_PRICE_HIST.byTk[tk] || {});
      var lv = liveMap[tk];
      if (lv && Array.isArray(lv.history_20)) {
        lv.history_20.forEach(function (h) {
          if (h && typeof h === 'object' && h.date && Number(h.close || h.price || 0) > 0) {
            var hd = String(h.date).slice(0, 10);
            if (!pm[hd]) pm[hd] = Number(h.close || h.price);
          }
        });
      }
      var curP = Number(curPrices[tk] || (lv && lv.price_bs) || 0);
      if (curP > 0) pm[todayStr] = curP;
      priceMapsByTk[tk] = pm;
      priceKeysByTk[tk] = Object.keys(pm).sort();
    });

    function getRealStockPriceAt(tk, dStr, fallbackPx) {
      var pm = priceMapsByTk[tk];
      if (pm && pm[dStr] > 0) return pm[dStr];
      var keys = priceKeysByTk[tk] || [];
      var best = 0;
      for (var i = 0; i < keys.length; i++) {
        if (keys[i] <= dStr) best = pm[keys[i]];
        else break;
      }
      if (best > 0) return best;
      return fallbackPx > 0 ? fallbackPx : (curPrices[tk] || 0);
    }

    function hasMarketPriceUpdateOn(dStr) {
      for (var i = 0; i < walletTickers.length; i++) {
        var pm = priceMapsByTk[walletTickers[i]];
        if (pm && pm[dStr] > 0) return true;
      }
      return false;
    }

    // 4. Reconstrucción diaria con TWR (Retorno Ponderado por Tiempo) exacto sin saltos falsos en compras/feriados
    var tradesByDate = {};
    trades.forEach(function (t) {
      var dt = String(t.tradeDate || t.date || t.Fecha || '').slice(0, 10);
      if (!dt) return;
      if (!tradesByDate[dt]) tradesByDate[dt] = [];
      tradesByDate[dt].push(t);
    });

    var holdingsSh = {};
    var costBasisByTk = {};
    var lastBuyPx = {};
    var realizedPnlBs = 0;
    var defaultBuyFee = (typeof window.pbvcGetBuyFeePct === 'function' ? Number(window.pbvcGetBuyFeePct() || 4.74) : 4.74) / 100;
    function applyTradeToHoldings(t, dStr) {
      var tk = String(t.ticker || t.Ticker || '').toUpperCase().trim();
      if (!tk) return { cfBuy: 0, cfSell: 0 };
      var tp = String(t.type || t.Tipo || 'BUY').toUpperCase();
      var sh = Number(t.shares || t.qty || t.Titulos || 0);
      var px = Number(t.price || t.priceBs || t.Precio_Bs || 0);
      var f = Math.max(1, Number(t.ratio || t.price || t.shares || t.qty || 1));
      if (!holdingsSh[tk]) holdingsSh[tk] = 0;
      if (!costBasisByTk[tk]) costBasisByTk[tk] = 0;
      var cfBuy = 0, cfSell = 0;
      var prevRefPx = getRealStockPriceAt(tk, dStr, lastBuyPx[tk] || curPrices[tk] || 0);
      if (tp === 'BUY' || tp === 'COMPRA') {
        holdingsSh[tk] += sh;
        var isRightsSub = (px > 0 && prevRefPx > 0 && px < prevRefPx * 0.25);
        if (px > 0 && !isRightsSub) lastBuyPx[tk] = px;
        else if (px > 0 && !lastBuyPx[tk]) lastBuyPx[tk] = px;
        var grossBuy = sh * (px > 0 ? px : (prevRefPx > 0 ? prevRefPx : (lastBuyPx[tk] || curPrices[tk] || 0)));
        var exactTotal = Number(t.totalBs || t.total_bs || 0);
        var feeBs = Number(t.feeBs || t.fee_bs || 0);
        cfBuy = exactTotal > 0 ? exactTotal : (feeBs > 0 ? (grossBuy + feeBs) : (grossBuy * (1 + defaultBuyFee)));
        costBasisByTk[tk] += cfBuy;
        if (isRightsSub) return { cfBuy: cfBuy, cfSell: 0, isCorpGain: true };
      } else if (tp === 'SELL' || tp === 'VENTA') {
        var preSh = holdingsSh[tk] || 0;
        var sold = Math.min(preSh, sh);
        var avgCostTk = preSh > 0 ? (costBasisByTk[tk] / preSh) : 0;
        var costReleased = sold * avgCostTk;
        holdingsSh[tk] = Math.max(0, preSh - sold);
        costBasisByTk[tk] = Math.max(0, costBasisByTk[tk] - costReleased);
        var grossSell = sold * (px > 0 ? px : (prevRefPx > 0 ? prevRefPx : (lastBuyPx[tk] || curPrices[tk] || 0)));
        var exactSell = Number(t.totalBs || t.total_bs || 0);
        cfSell = exactSell > 0 ? exactSell : grossSell;
        realizedPnlBs += (cfSell - costReleased);
      } else if (tp === 'STOCK_DIV' || tp === 'DIV_ACCIONES' || tp === 'BONUS') {
        // Dividendo en acciones = flujo externo 0 (ganancia real del accionista, nunca efectivo salido del bolsillo)
        holdingsSh[tk] += sh;
        return { cfBuy: 0, cfSell: 0, isCorpGain: true };
      } else if (tp === 'SPLIT') {
        holdingsSh[tk] *= f;
        if (lastBuyPx[tk]) lastBuyPx[tk] /= f;
      } else if (tp === 'REVERSE_SPLIT' || tp === 'CONTRASPLIT' || tp === 'SPLIT_INVERSO') {
        holdingsSh[tk] /= f;
        if (lastBuyPx[tk]) lastBuyPx[tk] *= f;
      }
      return { cfBuy: cfBuy, cfSell: cfSell };
    }

    function getActiveCostBasisBs() {
      var tot = 0;
      Object.keys(costBasisByTk).forEach(function (tk) {
        if ((holdingsSh[tk] || 0) > 0.0001) tot += (costBasisByTk[tk] || 0);
      });
      return tot;
    }

    function markPortfolioToMarket(dStr) {
      var total = 0;
      Object.keys(holdingsSh).forEach(function (tk) {
        var sh = holdingsSh[tk] || 0;
        if (sh <= 0.0001) return;
        total += sh * getRealStockPriceAt(tk, dStr, lastBuyPx[tk] || 0);
      });
      return total;
    }

    var winStart = allDates[0];
    trades.forEach(function (t) {
      var dt = String(t.tradeDate || t.date || t.Fecha || '').slice(0, 10);
      if (dt && dt < winStart) applyTradeToHoldings(t, dt);
    });

    var twrFactor = 1.0;
    var hasStartedPort = false;
    var prevVal = 0;
    var hadPreWindowHoldings = markPortfolioToMarket(winStart) > 0 && (activeRange !== 'D1' && activeRange !== 'Todo' && activeRange !== '1A');
    var dietzV0 = 0;
    var dietzStartMs = 0;
    var dietzFlows = [];

    var snaps = allDates.map(function (d) {
      var dayTrades = tradesByDate[d] || [];
      var cfBuy = 0, cfSell = 0, hasCorpGain = false;
      dayTrades.forEach(function (t) {
        var res = applyTradeToHoldings(t, d);
        cfBuy += res.cfBuy;
        cfSell += res.cfSell;
        if (res.isCorpGain) hasCorpGain = true;
      });
      var curVal = markPortfolioToMarket(d);
      var portPct = null;

      if (!hasStartedPort) {
        if (curVal > 0) {
          hasStartedPort = true;
          twrFactor = 1.0;
          portPct = 0;
          prevVal = curVal;
          dietzV0 = curVal;
          dietzStartMs = Date.parse(d + 'T12:00:00Z');
        }
      } else {
        // 1) TWR diario
        var denom = prevVal + cfBuy;
        if (denom > 0 && (dayTrades.length > 0 || hasMarketPriceUpdateOn(d) || d === todayStr)) {
          var dayRet = (curVal - prevVal - cfBuy + cfSell) / denom;
          if (!isFinite(dayRet)) dayRet = 0;
          if (dayRet < -0.35) dayRet = -0.35;
          var maxUp = hasCorpGain ? 1.5 : 0.5;
          if (dayRet > maxUp) dayRet = maxUp;
          twrFactor *= (1 + dayRet);
        }
        var twrPct = Number(((twrFactor - 1) * 100).toFixed(2));

        // 2) Mi Ganancia Real (ROI acumulado sobre capital real en D1/1A/Todo; Dietz Modificado en 1M/3M/6M/YTD)
        var roiPct = twrPct;
        if (hadPreWindowHoldings) {
          var netDayCf = cfBuy - cfSell;
          var dMs = Date.parse(d + 'T12:00:00Z');
          if (Math.abs(netDayCf) > 0.0001) dietzFlows.push({ ms: dMs, cf: netDayCf });
          var totalSpan = Math.max(86400000, dMs - dietzStartMs);
          var sumCf = 0, weightedCf = 0;
          for (var fi = 0; fi < dietzFlows.length; fi++) {
            var fl = dietzFlows[fi];
            sumCf += fl.cf;
            var wFrac = Math.max(0, Math.min(1, (dMs - fl.ms) / totalSpan));
            weightedCf += fl.cf * wFrac;
          }
          var dietzDen = dietzV0 + weightedCf;
          if (dietzDen > 0) {
            var rawDietz = ((curVal - dietzV0 - sumCf) / dietzDen) * 100;
            roiPct = isFinite(rawDietz) ? Number(rawDietz.toFixed(2)) : 0;
          }
        } else {
          var activeCost = getActiveCostBasisBs();
          if (d === todayStr && w && Number(w.costBs) > 0 && Number(w.valBs) > 0) {
            roiPct = Number((((Number(w.valBs) - Number(w.costBs)) / Number(w.costBs)) * 100).toFixed(2));
          } else if (activeCost > 0) {
            var rawRoi = ((curVal - activeCost) / activeCost) * 100;
            roiPct = isFinite(rawRoi) ? Number(rawRoi.toFixed(2)) : 0;
          }
        }

        portPct = (PBVC_LINES3_MODE === 'twr') ? twrPct : roiPct;
        prevVal = curVal;
      }

      return {
        date: d,
        portPct: portPct,
        ibc: getIbcAt(d),
        par: getRealParallelRateAt(d, fxToday, tradeRateByDate)
      };
    });

    var basePortIdx = snaps.findIndex(function (s) { return s.portPct !== null; });
    var baseIbcIdx = snaps.findIndex(function (s) { return s.ibc > 0; });
    var baseParIdx = snaps.findIndex(function (s) { return s.par > 0; });

    var baseIbcSnap = baseIbcIdx >= 0 ? snaps[baseIbcIdx] : null;
    var baseParSnap = baseParIdx >= 0 ? snaps[baseParIdx] : null;

    var spansMultiYear = allDates.length > 40 && allDates[0].slice(0, 4) !== todayStr.slice(0, 4);
    var labels = snaps.map(function (s) {
      if (s.date === todayStr) return 'Hoy';
      return spansMultiYear ? s.date.slice(2) : s.date.slice(5);
    });

    var portSeries = snaps.map(function (s) { return s.portPct; });
    var ibcSeries = snaps.map(function (s, idx) {
      if (!baseIbcSnap || idx < baseIbcIdx || !s.ibc) return null;
      if (idx === baseIbcIdx) return 0;
      return Number((((s.ibc - baseIbcSnap.ibc) / baseIbcSnap.ibc) * 100).toFixed(2));
    });
    var infSeries = snaps.map(function (s, idx) {
      if (!baseParSnap || idx < baseParIdx || !s.par) return null;
      if (idx === baseParIdx) return 0;
      return Number((((s.par - baseParSnap.par) / baseParSnap.par) * 100).toFixed(2));
    });

    var isFlatOverlap = (activeRange === 'YTD' && snaps.length <= 3);

    var isLightTheme = document.body && document.body.classList.contains('theme-light');
    var hoverBorderCol = isLightTheme ? '#FFFFFF' : '#0F172A';
    charts.lines3.data.labels = labels;
    charts.lines3.data.datasets = [
      {
        label: 'Mi Inversión (%)',
        data: portSeries,
        borderColor: '#10B981',
        backgroundColor: '#10B981',
        borderWidth: 2.2,
        borderDash: [],
        order: 1,
        tension: 0.25,
        radius: 0,
        pointRadius: 0,
        pointBorderWidth: 0,
        pointHoverRadius: 5,
        pointHoverBorderWidth: 2,
        pointHoverBorderColor: hoverBorderCol,
        pointHoverBackgroundColor: '#10B981',
        pointBorderColor: '#10B981',
        pointBackgroundColor: '#10B981',
        pointHitRadius: 18,
        spanGaps: false
      },
      {
        label: 'IBC Caracas (%)',
        data: ibcSeries,
        borderColor: '#38BDF8',
        backgroundColor: '#38BDF8',
        borderWidth: isFlatOverlap ? 3.2 : 2,
        borderDash: isFlatOverlap ? [6, 4] : [],
        order: 2,
        tension: 0.25,
        radius: 0,
        pointRadius: 0,
        pointBorderWidth: 0,
        pointHoverRadius: 5,
        pointHoverBorderWidth: 2,
        pointHoverBorderColor: hoverBorderCol,
        pointHoverBackgroundColor: '#38BDF8',
        pointBorderColor: '#38BDF8',
        pointBackgroundColor: '#38BDF8',
        pointHitRadius: 18,
        spanGaps: false
      },
      {
        label: 'Inflación / Paralelo (%)',
        data: infSeries,
        borderColor: '#F59E0B',
        backgroundColor: '#F59E0B',
        borderWidth: 2,
        borderDash: [5, 4],
        order: 3,
        tension: 0.25,
        radius: 0,
        pointRadius: 0,
        pointBorderWidth: 0,
        pointHoverRadius: 5,
        pointHoverBorderWidth: 2,
        pointHoverBorderColor: hoverBorderCol,
        pointHoverBackgroundColor: '#F59E0B',
        pointBorderColor: '#F59E0B',
        pointBackgroundColor: '#F59E0B',
        pointHitRadius: 18,
        spanGaps: false
      }
    ];
    if (!charts.lines3.options) charts.lines3.options = {};
    charts.lines3.options.animation = { duration: 150 };
    charts.lines3.options.interaction = { mode: 'index', intersect: false };
    charts.lines3.options.elements = { point: { radius: 0, borderWidth: 0, hoverRadius: 5, hitRadius: 18 } };
    if (!charts.lines3.options.scales) charts.lines3.options.scales = {};
    if (!charts.lines3.options.scales.x) charts.lines3.options.scales.x = {};
    charts.lines3.options.scales.x.grid = { display: false };
    charts.lines3.options.scales.x.border = { display: false };
    if (!charts.lines3.options.scales.x.ticks) charts.lines3.options.scales.x.ticks = {};
    if (!charts.lines3.options.scales.y) charts.lines3.options.scales.y = {};
    charts.lines3.options.scales.y.grid = { color: isLightTheme ? 'rgba(16,35,63,0.08)' : 'rgba(148,163,184,0.10)', drawBorder: false };
    charts.lines3.options.scales.y.border = { display: false };
    // Fuerza que el primer punto y el último ("Hoy") aparezcan SIEMPRE en el eje X en todos los rangos
    charts.lines3.options.scales.x.ticks.autoSkip = false;
    charts.lines3.options.scales.x.ticks.maxRotation = 0;
    charts.lines3.options.scales.x.ticks.callback = function (val, index) {
      var total = labels.length;
      if (total <= 7) return labels[index];
      var step = Math.ceil((total - 1) / 5);
      if (index === 0 || index === total - 1) return labels[index];
      if (index % step === 0 && (total - 1 - index) >= Math.ceil(step * 0.6)) return labels[index];
      return '';
    };
    if (!charts.lines3.options.plugins) charts.lines3.options.plugins = {};
    charts.lines3.options.plugins.tooltip = {
      enabled: true,
      mode: 'index',
      intersect: false,
      callbacks: {
        title: function (items) {
          if (!items || !items.length) return '';
          var idx = items[0].dataIndex;
          var sn = snaps[idx];
          return sn ? (sn.date === todayStr ? ('Hoy (' + sn.date + ')') : sn.date) : (items[0].label || '');
        },
        label: function (ctx) {
          var v = ctx.parsed && ctx.parsed.y;
          if (v === null || v === undefined || !isFinite(v)) return null;
          var sign = v >= 0 ? '+' : '';
          return ' ' + ctx.dataset.label + ': ' + sign + v.toFixed(2).replace('.', ',') + '%';
        }
      }
    };
    charts.lines3.update('none');

    var interpEl = document.getElementById('lines3-interpretation');
    if (interpEl) {
      function lastValid(arr) {
        for (var i = arr.length - 1; i >= 0; i--) {
          if (arr[i] !== null && arr[i] !== undefined && isFinite(arr[i])) return Number(arr[i]);
        }
        return null;
      }
      var pVal = lastValid(portSeries);
      var iVal = lastValid(ibcSeries);
      var fVal = lastValid(infSeries);
      var round1 = function (v) { return v === null ? null : Number(v.toFixed(1)); };
      var pDisp = round1(pVal);
      var iDisp = round1(iVal);
      var fDisp = round1(fVal);
      var fmtP = function (v) { return (v === null ? '—' : ((v >= 0 ? '+' : '') + v.toFixed(1).replace('.', ',') + '%')); };
      var rangeLblMap = {
        'D1': 'desde tu 1er día · ' + firstTradeDate,
        '1M': 'último mes',
        '3M': 'últimos 3 meses',
        '6M': 'últimos 6 meses',
        'YTD': 'año en curso · YTD ' + curYear,
        '1A': 'último año',
        'Todo': 'todo el historial'
      };
      var rangeLbl = rangeLblMap[activeRange] || activeRange;
      var verdictHtml = '';

      if (activeRange !== 'D1' && basePortIdx > 0 && pDisp !== null) {
        var pStartSnap = snaps[basePortIdx];
        var lastSnap = snaps[snaps.length - 1];
        var ibcActive = (pStartSnap && pStartSnap.ibc > 0 && lastSnap && lastSnap.ibc > 0)
          ? round1(((lastSnap.ibc - pStartSnap.ibc) / pStartSnap.ibc) * 100) : null;
        var parActive = (pStartSnap && pStartSnap.par > 0 && lastSnap && lastSnap.par > 0)
          ? round1(((lastSnap.par - pStartSnap.par) / pStartSnap.par) * 100) : null;
        verdictHtml =
          '<span class="font-extrabold" style="color: var(--gold);">Lectura (' + rangeLbl + '):</span> ' +
          'En toda esta ventana el IBC acumula <strong>' + fmtP(iDisp) + '</strong> y el paralelo <strong>' + fmtP(fDisp) + '</strong>. ' +
          'Desde tu 1er día (<strong>' + firstTradeDate + '</strong>), tu cartera rinde <strong>' + fmtP(pDisp) + '</strong> ' +
          'frente a <strong>' + fmtP(ibcActive) + '</strong> del IBC y <strong>' + fmtP(parActive) + '</strong> del paralelo en ese mismo tramo ' +
          '<span class="muted">(pulsa <strong>D1</strong> para ver ese tramo en base 0% común)</span>.';
      } else if (pDisp !== null && fDisp !== null && iDisp !== null) {
        // Calcula diferencias sobre los valores ya redondeados a 1 decimal para garantizar consistencia exacta en los "pts"
        var diffInf = Number((pDisp - fDisp).toFixed(1));
        var diffIbc = Number((pDisp - iDisp).toFixed(1));
        var ibcTie = Math.abs(diffIbc) < 0.05;
        var infTie = Math.abs(diffInf) < 0.05;
        var ibcRelation = ibcTie
          ? 'empata con el IBC (<strong>' + fmtP(iDisp) + '</strong>)'
          : (diffIbc > 0 ? 'supera al IBC (<strong>' + fmtP(iDisp) + '</strong>)' : 'va por debajo del IBC (<strong>' + fmtP(iDisp) + '</strong>)');
        if (diffInf > 0 && diffIbc > 0) {
          verdictHtml = '<span class="text-emerald-400 font-extrabold">Lectura (' + rangeLbl + '):</span> Tu cartera (<strong>' + fmtP(pDisp) + '</strong>) supera tanto a la inflación/paralelo (<strong>' + fmtP(fDisp) + '</strong>, ventaja de +' + diffInf.toFixed(1).replace('.', ',') + ' pts) como al IBC (<strong>' + fmtP(iDisp) + '</strong>): estás protegiendo tu poder adquisitivo y batiendo al mercado.';
        } else if (diffInf >= 0) {
          var infLead = infTie ? 'empata con la inflación/paralelo (<strong>' + fmtP(fDisp) + '</strong>)' : 'le gana a la inflación/paralelo (<strong>' + fmtP(fDisp) + '</strong>, ventaja de +' + diffInf.toFixed(1).replace('.', ',') + ' pts)';
          verdictHtml = '<span class="text-emerald-400 font-extrabold">Lectura (' + rangeLbl + '):</span> Tu cartera (<strong>' + fmtP(pDisp) + '</strong>) ' + infLead + ' y ' + ibcRelation + '.';
        } else {
          var closeNote = Math.abs(diffInf) <= 8 ? ' — estás muy cerca de empatar la devaluación.' : '.';
          verdictHtml = '<span class="text-amber-400 font-extrabold">Lectura (' + rangeLbl + '):</span> Tu cartera (<strong>' + fmtP(pDisp) + '</strong>) ' + ibcRelation + ' y queda ' + Math.abs(diffInf).toFixed(1).replace('.', ',') + ' pts por debajo de la inflación/paralelo (<strong>' + fmtP(fDisp) + '</strong>)' + closeNote;
        }
      } else {
        verdictHtml = '<span class="font-extrabold" style="color: var(--gold);">Lectura (' + rangeLbl + '):</span> Compara el rendimiento real ponderado por tiempo (TWR) de tus acciones frente al IBC y el dólar paralelo.';
      }

      interpEl.innerHTML =
        '<div>' + verdictHtml + '</div>' +
        '<div class="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-1 border-t text-[10.5px]" style="border-color: var(--border);">' +
          '<div><span class="font-extrabold text-emerald-400">● Mi Inversión (' + (PBVC_LINES3_MODE === 'twr' ? 'TWR' : 'Ganancia Real') + '):</span> ' + (PBVC_LINES3_MODE === 'twr' ? 'Retorno ponderado por tiempo (TWR) en Bs., estándar de fondos sin sesgo por monto de aportes.' : 'Rentabilidad real en Bs. sobre tu capital efectivamente invertido (en D1 coincide con tu tarjeta Nominal Bs.).') + '</div>' +
          '<div><span class="font-extrabold text-sky-400">● IBC Caracas:</span> Rendimiento promedio del mercado BVC. Si tu línea verde va arriba, bates al índice.</div>' +
          '<div><span class="font-extrabold text-amber-400">● Inflación / Paralelo:</span> Referencia de devaluación. Superar esta línea significa ganar poder de compra real.</div>' +
        '</div>';
    }
    pbvcSyncLines3ModalIfOpen();
  };

  // 3. Treemap de TODAS las emisoras oficiales BVC divididas por sector (1D / 1S / 1M / 3M / 6M / YTD / 1A)
  var PBVC_TM_HIST_CACHE = {};
  var PBVC_TM_HIST_LOADING = {};
  var PBVC_TM_FX_HIST = null;
  var PBVC_TM_FX_BCV_HIST = null;

  async function pbvcEnsureTreemapFxHist(kind) {
    var isBcv = (kind === 'bcv');
    if (isBcv && PBVC_TM_FX_BCV_HIST) return PBVC_TM_FX_BCV_HIST;
    if (!isBcv && PBVC_TM_FX_HIST) return PBVC_TM_FX_HIST;
    try {
      var url = isBcv
        ? 'https://ve.dolarapi.com/v1/historicos/dolares/oficial'
        : 'https://ve.dolarapi.com/v1/historicos/dolares/paralelo';
      var res = await fetch(url);
      if (res && res.ok) {
        var arr = await res.json();
        if (Array.isArray(arr) && arr.length) {
          var norm = arr
            .filter(function (x) { return x && x.fecha && Number(x.promedio) > 0; })
            .map(function (x) { return { date: String(x.fecha).slice(0, 10), rate: Number(x.promedio) }; })
            .sort(function (a, b) { return a.date.localeCompare(b.date); });
          if (isBcv) PBVC_TM_FX_BCV_HIST = norm;
          else PBVC_TM_FX_HIST = norm;
          return norm;
        }
      }
    } catch (_) {}
    return [];
  }

  function pbvcFxRatioFromDate(isoDate, kind) {
    var arr = (kind === 'bcv') ? PBVC_TM_FX_BCV_HIST : PBVC_TM_FX_HIST;
    if (!arr || arr.length < 2 || !isoDate) return 1;
    var latest = arr[arr.length - 1];
    var base = arr[0];
    for (var i = 0; i < arr.length; i++) {
      if (arr[i].date <= isoDate) base = arr[i];
      else break;
    }
    if (!base || !(base.rate > 0) || !(latest.rate > 0)) return 1;
    return latest.rate / base.rate;
  }

  function pbvcFxRatioForDays(days, kind) {
    var arr = (kind === 'bcv') ? PBVC_TM_FX_BCV_HIST : PBVC_TM_FX_HIST;
    if (!arr || arr.length < 2) return 1;
    var latest = arr[arr.length - 1];
    var targetIso = new Date(new Date(latest.date + 'T12:00:00Z').getTime() - (days * 86400000)).toISOString().slice(0, 10);
    return pbvcFxRatioFromDate(targetIso, kind);
  }

  function pbvcTreemapFromIso(period) {
    var nowVe = new Date(Date.now() - 4 * 3600 * 1000);
    var y = nowVe.getUTCFullYear();
    if (period === 'YTD') return y + '-01-01';
    var d = new Date(nowVe.getTime());
    if (period === '1M') d.setUTCDate(d.getUTCDate() - 32);
    else if (period === '3M') d.setUTCDate(d.getUTCDate() - 92);
    else if (period === '6M') d.setUTCDate(d.getUTCDate() - 183);
    else d.setUTCDate(d.getUTCDate() - 365);
    return d.toISOString().slice(0, 10);
  }

  var PBVC_TM_LAST_ERR = '';
  async function pbvcEnsureTreemapHistory(period) {
    if (period === '1D' || period === '1S') return;
    if (PBVC_TM_HIST_CACHE[period] || PBVC_TM_HIST_LOADING[period]) return;
    var url = SB_URL || window.DEFAULT_SUPABASE_URL || '';
    var key = SB_KEY || window.DEFAULT_SUPABASE_ANON_KEY || '';
    if (!url || !key) return;
    PBVC_TM_HIST_LOADING[period] = true;
    PBVC_TM_LAST_ERR = '';
    var fromIso = pbvcTreemapFromIso(period);
    var byTk = {};
    var okStatus = false;

    var ingestRpcRows = function (rows) {
      if (!Array.isArray(rows)) return;
      rows.forEach(function (r) {
        var tk = String(r.ticker || '').toUpperCase().trim();
        var bPx = Number(r.base_close_bs || 0);
        var lPx = Number(r.last_close_bs || 0);
        if (!tk || !(bPx > 0)) return;
        byTk[tk] = {
          first: bPx,
          last: lPx > 0 ? lPx : bPx,
          firstDate: String(r.base_date || '').slice(0, 10),
          lastDate: String(r.last_date || '').slice(0, 10),
          points: Number(r.points_count || 1)
        };
      });
    };

    // 1. Vía rápida: RPC get_treemap_baseline con apikey puro (sin JWT expirado)
    try {
      var rpcRes = await fetch(url + '/rest/v1/rpc/get_treemap_baseline', {
        method: 'POST',
        headers: { 'apikey': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_from_date: fromIso })
      });
      if (rpcRes && rpcRes.ok) {
        okStatus = true;
        ingestRpcRows(await rpcRes.json());
      } else if (rpcRes) {
        PBVC_TM_LAST_ERR = 'RPC ' + rpcRes.status;
      }
    } catch (e) { PBVC_TM_LAST_ERR = 'RPC net'; }

    // 2. Respaldo directo automático sobre GET /rest/v1/price_history (apikey puro)
    if (Object.keys(byTk).length === 0) {
      try {
        var dirRes = await fetch(
          url + '/rest/v1/price_history?select=ticker,trade_date,close_bs&trade_date=gte.' + fromIso + '&order=trade_date.asc&limit=1000',
          { headers: { 'apikey': key } }
        );
        if (dirRes && dirRes.ok) {
          okStatus = true;
          var dRows = await dirRes.json();
          if (Array.isArray(dRows)) {
            dRows.forEach(function (r) {
              var tk = String(r.ticker || '').toUpperCase().trim();
              var px = Number(r.close_bs || 0);
              var dt = String(r.trade_date || '').slice(0, 10);
              if (!tk || !(px > 0) || !dt) return;
              if (!byTk[tk]) {
                byTk[tk] = { first: px, last: px, firstDate: dt, lastDate: dt, points: 1 };
              } else {
                byTk[tk].last = px;
                byTk[tk].lastDate = dt;
                byTk[tk].points++;
              }
            });
          }
        } else if (dirRes) {
          PBVC_TM_LAST_ERR = (PBVC_TM_LAST_ERR ? PBVC_TM_LAST_ERR + ' / ' : '') + 'REST ' + dirRes.status;
        }
      } catch (e) { PBVC_TM_LAST_ERR = 'REST net'; }
    }

    // 3. Respaldo vía SDK oficial window.supabase (si está inicializado)
    if (Object.keys(byTk).length === 0 && window.supabase && typeof window.supabase.createClient === 'function') {
      try {
        var cli = window._pbvcPublicSb || (window._pbvcPublicSb = window.supabase.createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }));
        var sdkRes = await cli.rpc('get_treemap_baseline', { p_from_date: fromIso });
        if (sdkRes && !sdkRes.error && Array.isArray(sdkRes.data)) {
          okStatus = true;
          ingestRpcRows(sdkRes.data);
        } else if (sdkRes && sdkRes.error) {
          PBVC_TM_LAST_ERR = 'SDK ' + (sdkRes.error.code || sdkRes.error.message || 'err');
        }
      } catch (_) {}
    }

    PBVC_TM_HIST_CACHE[period] = { fromIso: fromIso, byTk: byTk, count: Object.keys(byTk).length, failed: !okStatus && Object.keys(byTk).length === 0 };
    PBVC_TM_HIST_LOADING[period] = false;
  }

  window.renderFullSectorTreemap = function renderFullSectorTreemap() {
    var box = document.getElementById('treemap-grid');
    if (!box) return;
    loadCatalog45();
    if (!ALL_ISSUERS.length) return;

    var period = document.getElementById('tm-period')?.value || '1M';
    var ccy = document.getElementById('tm-ccy')?.value || 'USD';
    var liveMap = window.PBVC_LIVE_BY_TK || LIVE_BY_TK || {};

    var isUsdMode = (ccy === 'USD' || ccy === 'USD_BCV');
    var fxKind = (ccy === 'USD_BCV') ? 'bcv' : 'paralelo';
    var fxLbl = (ccy === 'USD_BCV') ? 'BCV' : 'Paralelo';
    // Cargar histórico de FX (Paralelo o BCV) y serie larga de Supabase en caché, re-renderizando al llegar
    if (ccy === 'USD' && !PBVC_TM_FX_HIST) {
      pbvcEnsureTreemapFxHist('paralelo').then(function () { window.renderFullSectorTreemap(); });
    } else if (ccy === 'USD_BCV' && !PBVC_TM_FX_BCV_HIST) {
      pbvcEnsureTreemapFxHist('bcv').then(function () { window.renderFullSectorTreemap(); });
    }
    if (period !== '1D' && period !== '1S' && !PBVC_TM_HIST_CACHE[period] && !PBVC_TM_HIST_LOADING[period]) {
      pbvcEnsureTreemapHistory(period).then(function () { window.renderFullSectorTreemap(); });
    }

    var cacheEntry = PBVC_TM_HIST_CACHE[period] || null;
    var histByTk = (cacheEntry && cacheEntry.byTk) ? cacheEntry.byTk : {};
    var hasLongHist = cacheEntry && cacheEntry.count > 0;
    var isYtdEmpty = (period === 'YTD' && cacheEntry && cacheEntry.count === 0);

    var groups = {};
    var aboveSma = 0, withSma = 0, upCnt = 0, activeCnt = 0;

    ALL_ISSUERS.forEach(function (it) {
      var sec = it.sector || 'Otros / Servicios';
      if (!groups[sec]) groups[sec] = [];
      var live = liveMap[it.tk] || LIVE_BY_TK[it.tk] || {};
      var px = Number(live.price_bs || 0);
      var sma = Number(live.sma20 || 0);
      if (px > 0 && sma > 0) {
        withSma++;
        if (px >= sma) aboveSma++;
      }

      // Normalizar history_20 (soporta números u objetos {close, date})
      var h20Raw = live.history_20;
      if (typeof h20Raw === 'string') {
        try { h20Raw = JSON.parse(h20Raw); } catch (_) { h20Raw = []; }
      }
      if (!Array.isArray(h20Raw)) h20Raw = [];
      var h20Pts = h20Raw.map(function (v) {
        if (typeof v === 'number') return { px: v, date: '' };
        if (v && typeof v === 'object') {
          return {
            px: Number(v.price_bs || v.price || v.close || v.value || 0),
            date: v.date ? String(v.date).slice(0, 10) : ''
          };
        }
        return { px: 0, date: '' };
      }).filter(function (o) { return o.px > 0; });

      var chgBs = Number(live.change_pct || 0);
      var stockFxRatio = 1;

      if (period === '1D') {
        chgBs = Number(live.change_pct || 0);
        stockFxRatio = isUsdMode ? pbvcFxRatioForDays(1, fxKind) : 1;
      } else if (period === '1S') {
        if (h20Pts.length >= 2) {
          var baseIdx5 = Math.max(0, h20Pts.length - 5);
          var base5 = h20Pts[baseIdx5];
          var cur5 = px > 0 ? px : h20Pts[h20Pts.length - 1].px;
          if (base5 && base5.px > 0 && cur5 > 0) chgBs = ((cur5 - base5.px) / base5.px) * 100;
          stockFxRatio = isUsdMode ? (base5 && base5.date ? pbvcFxRatioFromDate(base5.date, fxKind) : pbvcFxRatioForDays(7, fxKind)) : 1;
        } else {
          stockFxRatio = isUsdMode ? pbvcFxRatioForDays(1, fxKind) : 1;
        }
      } else if (isYtdEmpty) {
        // Primer día del año sin sesiones bursátiles operadas todavía en el año en curso
        chgBs = 0;
        stockFxRatio = 1;
      } else {
        var hp = histByTk[it.tk];
        if (hp && hp.first > 0 && hp.firstDate) {
          var curP = px > 0 ? px : hp.last;
          chgBs = ((curP - hp.first) / hp.first) * 100;
          stockFxRatio = isUsdMode ? pbvcFxRatioFromDate(hp.firstDate, fxKind) : 1;
        } else if (h20Pts.length >= 2) {
          var baseH = h20Pts[0];
          var curH = px > 0 ? px : h20Pts[h20Pts.length - 1].px;
          if (baseH && baseH.px > 0 && curH > 0) chgBs = ((curH - baseH.px) / baseH.px) * 100;
          stockFxRatio = isUsdMode ? (baseH && baseH.date ? pbvcFxRatioFromDate(baseH.date, fxKind) : pbvcFxRatioForDays(28, fxKind)) : 1;
        } else {
          stockFxRatio = isUsdMode ? pbvcFxRatioForDays(1, fxKind) : 1;
        }
      }

      // Si la moneda es USD (Paralelo o BCV), deflactar EXACTAMENTE por la variación cambiaria en la misma ventana
      var chgFinal = chgBs;
      if (isUsdMode && stockFxRatio > 0 && stockFxRatio !== 1) {
        chgFinal = (((1 + (chgBs / 100)) / stockFxRatio) - 1) * 100;
      }

      if (px > 0) {
        activeCnt++;
        if (chgFinal > 0) upCnt++;
      }
      groups[sec].push({ tk: it.tk, name: it.name, chg: chgFinal, px: px });
    });

    var pulseEl = document.getElementById('tm-pulse-lbl');
    if (pulseEl) {
      var smaPct = withSma > 0 ? Math.round((aboveSma / withSma) * 100) : 0;
      var upPct = activeCnt > 0 ? Math.round((upCnt / activeCnt) * 100) : 0;
      var earliestHist = '';
      Object.keys(histByTk).forEach(function (k) {
        var d = histByTk[k] && histByTk[k].firstDate;
        if (d && (!earliestHist || d < earliestHist)) earliestHist = d;
      });
      var noteHtml = '';
      if (isYtdEmpty) {
        var curYear = new Date(Date.now() - 4 * 3600 * 1000).getUTCFullYear();
        noteHtml = ' · Sin sesiones operadas aún en ' + curYear + ' (YTD arranca con la primera rueda del año)';
      } else if (period === '1D') {
        var fx1d = isUsdMode ? pbvcFxRatioForDays(1, fxKind) : 1;
        noteHtml = ' · Última rueda operada' + ((isUsdMode && fx1d !== 1) ? (' · ' + fxLbl + ' (1D): ' + ((fx1d - 1) * 100 >= 0 ? '+' : '') + ((fx1d - 1) * 100).toFixed(1) + '%') : '');
      } else if (period === '1S') {
        var fx1s = isUsdMode ? pbvcFxRatioForDays(7, fxKind) : 1;
        noteHtml = (isUsdMode && fx1s !== 1) ? (' · ' + fxLbl + ' (5 ses.): ' + ((fx1s - 1) * 100 >= 0 ? '+' : '') + ((fx1s - 1) * 100).toFixed(1) + '%') : ' · Ventana: 5 sesiones';
      } else if (hasLongHist && earliestHist) {
        var fxLong = isUsdMode ? pbvcFxRatioFromDate(earliestHist, fxKind) : 1;
        noteHtml = ' · Serie oficial desde ' + earliestHist + ((isUsdMode && fxLong !== 1) ? (' · ' + fxLbl + ': ' + ((fxLong - 1) * 100 >= 0 ? '+' : '') + ((fxLong - 1) * 100).toFixed(1) + '%') : '');
      } else {
        var fx20 = isUsdMode ? pbvcFxRatioForDays(28, fxKind) : 1;
        noteHtml = ' · Respaldo 20 sesiones' + (PBVC_TM_LAST_ERR ? ' [' + PBVC_TM_LAST_ERR + ']' : '') + ((isUsdMode && fx20 !== 1) ? (' · ' + fxLbl + ': ' + ((fx20 - 1) * 100 >= 0 ? '+' : '') + ((fx20 - 1) * 100).toFixed(1) + '%') : '');
      }
      var ccyTitle = (ccy === 'USD') ? 'USD Paralelo' : (ccy === 'USD_BCV' ? 'USD BCV' : 'Bs. nominal');
      pulseEl.innerHTML = 'Pulso BVC (' + ALL_ISSUERS.length + ' emisoras · ' + period + ' en <strong>' + ccyTitle + '</strong>): <strong>' + smaPct + '% sobre SMA20</strong> · <strong>' + upPct + '% positivas</strong>' + noteHtml;
    }

    var usdDivisor = (ccy === 'USD_BCV')
      ? ((window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('bcv') : 1) || 1)
      : ((window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 1) || 1);
    box.className = 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3';
    box.innerHTML = Object.keys(groups).sort(function (a, b) { return groups[b].length - groups[a].length; }).map(function (sec) {
      var sortedSec = groups[sec].sort(function (a, b) {
        if ((b.px > 0) !== (a.px > 0)) return (b.px > 0) ? 1 : -1;
        return Math.abs(b.chg) - Math.abs(a.chg);
      });
      // Escala proporcional visual basada en la magnitud porcentual (|chg|) + volumen operado
      var cells = sortedSec.map(function (c) {
        var liveRow = liveMap[c.tk] || LIVE_BY_TK[c.tk] || {};
        var volBs = Number(liveRow.volume_bs || 0);
        var absChg = Math.abs(c.chg || 0);
        // Peso suavizado (logarítmico para que un extremo de +2000% no aplaste el resto)
        var pctScore = Math.min(3.5, Math.log1p(absChg) / Math.log(10));
        var volScore = volBs > 0 ? Math.min(1.5, Math.log10(1 + volBs) / 6) : 0;
        var weight = c.px > 0 ? Math.max(1, Number((1 + pctScore * 1.4 + volScore).toFixed(2))) : 0.85;
        var basisPx = Math.round(72 + Math.min(130, (weight - 1) * 34));
        var minH = Math.round(54 + Math.min(54, (weight - 1) * 14));
        var tkSize = weight >= 3.2 ? 'text-sm' : weight >= 2.1 ? 'text-xs' : 'text-[11px]';

        var bg = c.px <= 0 ? 'bg-slate-800/80 text-slate-300' : (c.chg > 0.05 ? (c.chg > 10 ? 'bg-emerald-600 text-white' : 'bg-emerald-500/85 text-white') : (c.chg < -0.05 ? (c.chg < -10 ? 'bg-rose-600 text-white' : 'bg-rose-500/85 text-white') : 'bg-slate-700/80 text-slate-100'));
        var chgStr = c.px > 0 ? ((c.chg >= 0 ? '+' : '') + c.chg.toFixed(2) + '%') : 'Sin cierre';
        var pxTxt = c.px > 0
          ? (isUsdMode && usdDivisor > 1 ? ('$' + (c.px / usdDivisor).toFixed(2)) : ('Bs. ' + c.px.toLocaleString('es-VE', { maximumFractionDigits: 2 })))
          : '—';
        return '<button type="button" onclick="openStockAnalysis(\'' + c.tk + '\')" title="' + c.name + ' · ' + chgStr + '" style="flex:' + weight + ' 1 ' + basisPx + 'px; min-height:' + minH + 'px;" class="rounded-lg p-2 text-left flex flex-col justify-between transition hover:scale-[1.02] ' + bg + '">' +
          '<div class="font-black ' + tkSize + ' truncate">' + c.tk + '</div>' +
          '<div><div class="text-[10.5px] font-extrabold opacity-95">' + chgStr + '</div>' +
          '<div class="text-[9.5px] opacity-85 truncate">' + pxTxt + '</div></div>' +
        '</button>';
      }).join('');
      return '<div class="card-2 rounded-xl p-3 space-y-2"><div class="flex items-center justify-between"><div class="text-[10px] font-extrabold uppercase tracking-wider muted">' + sec + '</div><span class="text-[9.5px] muted font-bold">' + sortedSec.length + ' emisoras</span></div><div class="flex flex-wrap gap-1.5 items-stretch">' + cells + '</div></div>';
    }).join('');
  };


  // === CONTROLADOR VISTA ESENCIAL / VISTA TERMINAL (v2.0, 100% no destructivo) ===
  window.pbvcSetViewDensity = function pbvcSetViewDensity(mode, silent) {
    var m = (mode === 'essential') ? 'essential' : 'terminal';
    try { localStorage.setItem('pbvc_view_density_v1', m); } catch (_) {}
    if (m === 'essential') {
      document.body.classList.add('pbvc-essential-mode');
    } else {
      document.body.classList.remove('pbvc-essential-mode');
    }
    var lbl = document.getElementById('pbvc-density-lbl');
    var dot = document.getElementById('pbvc-density-dot');
    if (lbl) lbl.textContent = (m === 'essential') ? 'Esencial' : 'Terminal';
    if (dot) {
      dot.className = 'w-2 h-2 rounded-full ' + (m === 'essential' ? 'bg-emerald-400' : 'bg-amber-400');
    }
    if (m === 'terminal') {
      setTimeout(function () {
        try { window.dispatchEvent(new Event('resize')); } catch (_) {}
      }, 60);
    }
    if (!silent && typeof window.showToast === 'function') {
      window.showToast(m === 'essential' ? 'Vista Esencial activada (interfaz limpia)' : 'Vista Terminal activada (todas las herramientas)');
    }
  };
  window.pbvcShowLanding = function pbvcShowLanding() {
    document.getElementById('public-landing-shell')?.classList.remove('hidden');
    document.getElementById('app-logged-shell')?.classList.add('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  window.pbvcToggleViewDensity = function pbvcToggleViewDensity() {
    var isEss = document.body.classList.contains('pbvc-essential-mode');
    window.pbvcSetViewDensity(isEss ? 'terminal' : 'essential', false);
  };
  (function initViewDensity() {
    var saved = null;
    try { saved = localStorage.getItem('pbvc_view_density_v1'); } catch (_) {}
    window.pbvcSetViewDensity(saved === 'essential' ? 'essential' : 'terminal', true);
  })();


  // === FUENTE ÚNICA HISTÓRICO BCV (DolarAPI oficial) + SALIDA SIN PERDER / DIVIDENDOS POR CARTERA ACTIVA (v2.0) ===
  var PBVC_BCV_HIST_PROMISE = null;
  window.pbvcLoadBcvHist = async function pbvcLoadBcvHist() {
    if (Array.isArray(window.PBVC_BCV_HIST_CACHE) && window.PBVC_BCV_HIST_CACHE.length) return window.PBVC_BCV_HIST_CACHE;
    if (PBVC_BCV_HIST_PROMISE) return PBVC_BCV_HIST_PROMISE;
    PBVC_BCV_HIST_PROMISE = (async function () {
      var parseRows = function (arr) {
        if (!Array.isArray(arr) || !arr.length) return [];
        return arr
          .map(function (x) {
            var dt = String((x && (x.fecha || x.date)) || '').slice(0, 10);
            var rt = Number((x && (x.promedio || x.venta || x.compra || x.valor || x.price)) || 0);
            return (dt && rt > 0) ? { date: dt, rate: rt } : null;
          })
          .filter(Boolean)
          .sort(function (a, b) { return a.date.localeCompare(b.date); });
      };
      // 1. Intenta caché localStorage instantáneo si ya existe
      try {
        var cachedRaw = localStorage.getItem('bvc_hist_bcv_cache_v1');
        if (cachedRaw) {
          var parsed = JSON.parse(cachedRaw);
          if (Array.isArray(parsed) && parsed.length > 10) {
            window.PBVC_BCV_HIST_CACHE = parsed;
          }
        }
      } catch (_) {}

      // 2. Descarga histórico oficial fresco desde DolarAPI
      var endpoints = [
        'https://ve.dolarapi.com/v1/historicos/dolares/oficial',
        'https://ve.dolarapi.com/v1/historicos/dolares'
      ];
      for (var i = 0; i < endpoints.length; i++) {
        try {
          var res = await fetch(endpoints[i]);
          if (res && res.ok) {
            var raw = await res.json();
            if (Array.isArray(raw) && raw.length) {
              var filtered = i === 1
                ? raw.filter(function (x) { return x && String(x.fuente || '').toLowerCase() === 'oficial'; })
                : raw;
              var clean = parseRows(filtered);
              if (clean.length) {
                window.PBVC_BCV_HIST_CACHE = clean;
                try { localStorage.setItem('bvc_hist_bcv_cache_v1', JSON.stringify(clean)); } catch (_) {}
                if (typeof window.calcFx === 'function') { try { window.calcFx(); } catch (_) {} }
                if (typeof window.renderWallets === 'function') { try { window.renderWallets(); } catch (_) {} }
                if (typeof window.pbvcUpdateHeaderFxStrip === 'function') { try { window.pbvcUpdateHeaderFxStrip(); } catch (_) {} }
                return clean;
              }
            }
          }
        } catch (_) {}
      }
      return Array.isArray(window.PBVC_BCV_HIST_CACHE) ? window.PBVC_BCV_HIST_CACHE : [];
    })();
    var outArr = await PBVC_BCV_HIST_PROMISE;
    PBVC_BCV_HIST_PROMISE = null;
    return outArr;
  };

  window.pbvcGetHistBcvForDate = function (dateStr, fallbackRate) {
    var iso = String(dateStr || '').slice(0, 10);
    var hist = window.PBVC_BCV_HIST_CACHE;
    if (!Array.isArray(hist) || !hist.length) {
      if (typeof window.pbvcLoadBcvHist === 'function') window.pbvcLoadBcvHist();
      return fallbackRate || 0;
    }
    var best = 0;
    for (var i = 0; i < hist.length; i++) {
      if (hist[i].date <= iso) best = hist[i].rate;
      else break;
    }
    if (best > 0) return best;
    return (hist[0] && hist[0].rate > 0) ? hist[0].rate : (fallbackRate || 0);
  };

  window.pbvcFetchBcvForDate = async function (dateStr) {
    var iso = String(dateStr || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return 0;
    var parts = iso.split('-');
    try {
      var res = await fetch('https://ve.dolarapi.com/v1/historicos/dolares/oficial/' + parts[0] + '/' + parts[1] + '/' + parts[2]);
      if (res && res.ok) {
        var d = await res.json();
        var v = Number((d && (d.promedio || d.venta || d.compra || d.valor)) || 0);
        if (v > 0) return v;
      }
    } catch (_) {}
    var arr = await window.pbvcLoadBcvHist();
    if (Array.isArray(arr) && arr.length) return window.pbvcGetHistBcvForDate(iso, 0);
    return 0;
  };

  window.pbvcRenderSalidaAndDividends = function pbvcRenderSalidaAndDividends() {
    var wName = (typeof activeWallet !== 'undefined' && activeWallet) ? activeWallet : 'PRINCIPAL';
    var w = (typeof WALLETS !== 'undefined' && WALLETS && WALLETS[wName]) ? WALLETS[wName] : { positions: [], trades: [] };
    var trades = Array.isArray(w.trades) ? w.trades : [];
    var positions = Array.isArray(w.positions) ? w.positions : [];
    var fxPar = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 1) || 1;
    var fxBcv = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('bcv') : fxPar) || fxPar;
    var sellFeeRate = 0.0574;

    var wn1 = document.getElementById('pbvc-salida-wallet-name');
    var wn2 = document.getElementById('pbvc-div-wallet-name');
    if (wn1) wn1.textContent = wName;
    if (wn2) wn2.textContent = wName;

    var divCashBs = 0, divCashUsdPar = 0, divShares = 0;
    var divCashByTk = {};
    var realizedSellBs = 0;
    var divRows = [];
    trades.forEach(function (t) {
      var tp = String(t.type || t.Tipo || '').toUpperCase();
      var tk = String(t.ticker || t.Ticker || '').toUpperCase().trim();
      var qty = Number(t.shares || t.qty || t.Titulos || 0);
      var bs = Number(t.totalBs || t.Total_Bs || 0);
      var dt = String(t.tradeDate || t.date || t.Fecha || '').slice(0, 10);
      if (tp === 'DIV' || tp === 'DIVIDEND' || tp === 'DIVIDENDO') {
        var amt = bs > 0 ? bs : Number(t.price || t.priceBs || 0);
        if (amt > 0) {
          divCashBs += amt;
          var rH = (typeof window.pbvcGetHistParallelForDate === 'function' && dt) ? (window.pbvcGetHistParallelForDate(dt, fxPar) || fxPar) : fxPar;
          divCashUsdPar += (rH > 0 ? amt / rH : 0);
          if (tk) divCashByTk[tk] = (divCashByTk[tk] || 0) + amt;
          divRows.push({ dt: dt, tk: tk || 'BVC', kind: 'Efectivo', val: 'Bs. ' + amt.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) });
        }
      } else if (tp === 'STOCK_DIV' || tp === 'DIV_ACCIONES' || tp === 'BONUS') {
        if (qty > 0) {
          divShares += qty;
          divRows.push({ dt: dt, tk: tk || 'BVC', kind: 'Acciones', val: '+' + qty.toLocaleString('es-VE') + ' tít.' });
        }
      } else if (tp === 'SELL' || tp === 'VENTA') {
        var sBs = bs > 0 ? bs : Math.max(0, qty * Number(t.price || t.priceBs || 0) - Number(t.fee || t.feeBs || 0));
        if (sBs > 0) realizedSellBs += sBs;
      }
    });

    var divSumEl = document.getElementById('pbvc-div-summary');
    if (divSumEl) {
      divSumEl.innerHTML = '<span>Efectivo cobrado: <strong class="text-emerald-400"><span class="sensitive">Bs. ' +
        divCashBs.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
        ' (~$' + divCashUsdPar.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ')</span></strong> · Acciones recibidas: <strong style="color: var(--gold);"><span class="sensitive">' +
        divShares.toLocaleString('es-VE') + ' acciones</span></strong></span>';
    }
    var divListEl = document.getElementById('pbvc-div-list');
    if (divListEl) {
      divListEl.innerHTML = divRows.length
        ? divRows.slice().reverse().map(function (r) {
            return '<div class="card-2 rounded-lg px-2.5 py-1.5 flex justify-between"><span><strong>' + r.tk + '</strong> · ' + r.kind + ' <span class="muted">(' + (r.dt || '—') + ')</span></span><strong class="text-emerald-400 sensitive">' + r.val + '</strong></div>';
          }).join('')
        : '<div class="muted text-center py-1">Sin dividendos registrados en ' + wName + '.</div>';
    }

    var totalRealizedBs = realizedSellBs + divCashBs;
    var totalRealizedPar = fxPar > 0 ? totalRealizedBs / fxPar : 0;
    var totalRealizedBcv = fxBcv > 0 ? totalRealizedBs / fxBcv : 0;
    var elRealUsd = document.getElementById('resumen-realized-usd');
    var elRealSub = document.getElementById('pbvc-salida-realized-sub');
    if (elRealUsd) elRealUsd.innerHTML = '$' + totalRealizedPar.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' <span class="text-xs font-bold">Par.</span>';
    if (elRealSub) elRealSub.textContent = 'BCV $' + totalRealizedBcv.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' · Bs. ' + totalRealizedBs.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' — Dinero ya materializado en caja en ' + wName + '.';

    var curValBs = 0, costTotalBs = 0, invUsdHistTotal = 0;
    positions.forEach(function (p) {
      var livePx = Number(((window.PBVC_LIVE_BY_TK && window.PBVC_LIVE_BY_TK[p.ticker] && window.PBVC_LIVE_BY_TK[p.ticker].price_bs) || p.livePx || p.avgBs || 0));
      curValBs += Number(p.qty || 0) * livePx;
      costTotalBs += Number(p.costBs || (Number(p.qty || 0) * Number(p.avgBs || 0)));
      invUsdHistTotal += Number(p.invUsdHistExact || p.invUsdHist || 0);
    });
    var openPnlBs = curValBs - costTotalBs;
    var openPnlPar = (fxPar > 0 ? curValBs / fxPar : 0) - invUsdHistTotal;
    var openPnlBcv = fxBcv > 0 ? (openPnlBs / fxBcv) : 0;
    var elOpenUsd = document.getElementById('pbvc-salida-open-usd');
    var elOpenSub = document.getElementById('pbvc-salida-open-sub');
    if (elOpenUsd) {
      elOpenUsd.className = 'sensitive text-lg font-black ' + (openPnlPar >= 0 ? 'text-emerald-400' : 'text-rose-400');
      elOpenUsd.innerHTML = (openPnlPar >= 0 ? '+' : '-') + '$' + Math.abs(openPnlPar).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' <span class="text-xs font-bold">Par.</span>';
    }
    if (elOpenSub) {
      elOpenSub.textContent = 'BCV ' + (openPnlBcv >= 0 ? '+' : '-') + '$' + Math.abs(openPnlBcv).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' · ' + (openPnlBs >= 0 ? '+' : '-') + 'Bs. ' + Math.abs(openPnlBs).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' — Variación abierta en ' + wName + '.';
    }

    var listEl = document.getElementById('pbvc-salida-list');
    if (listEl) {
      if (!positions.length) {
        listEl.innerHTML = '<div class="card-2 rounded-xl p-3 text-center muted">Sin posiciones abiertas en ' + wName + '.</div>';
      } else {
        listEl.innerHTML = positions.map(function (p) {
          var qty = Number(p.qty || 0);
          var livePx = Number(((window.PBVC_LIVE_BY_TK && window.PBVC_LIVE_BY_TK[p.ticker] && window.PBVC_LIVE_BY_TK[p.ticker].price_bs) || p.livePx || p.avgBs || 0));
          var costBs = Number(p.costBs || (qty * Number(p.avgBs || 0)));
          var divTk = Number(divCashByTk[p.ticker] || 0);
          var netCostBs = Math.max(0, costBs - divTk);
          var breakEvenBs = qty > 0 ? (netCostBs / (qty * (1 - sellFeeRate))) : 0;
          var histUsdPos = Number(p.invUsdHistExact || p.invUsdHist || 0);
          var divUsdPos = (fxPar > 1 && divTk > 0) ? (divTk / fxPar) : 0;
          var netCostUsd = Math.max(0, histUsdPos - divUsdPos);
          var breakEvenUsdReal = (qty > 0 && netCostUsd > 0) ? (netCostUsd / (qty * (1 - sellFeeRate))) : 0;
          var breakEvenBsReal = (breakEvenUsdReal > 0 && fxPar > 1) ? (breakEvenUsdReal * fxPar) : 0;
          var inProfit = livePx >= breakEvenBs;
          var gainOverBePct = breakEvenBs > 0 ? (((livePx - breakEvenBs) / breakEvenBs) * 100) : 0;
          var riseNeededPct = livePx > 0 ? (((breakEvenBs - livePx) / livePx) * 100) : 0;
          var badge = inProfit
            ? '<span class="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-400">En ganancia neta (+' + gainOverBePct.toFixed(2) + '%)</span>'
            : '<span class="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-extrabold text-amber-400">Falta +' + riseNeededPct.toFixed(2) + '% para salir sin perder (Bs.)</span>';
          var realUsdNote = (breakEvenBsReal > 0)
            ? (' · Salida real USD: <strong class="text-sky-400">Bs. ' + breakEvenBsReal.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</strong> ($' + breakEvenUsdReal.toFixed(2) + ' Par.)')
            : '';
          return '<div class="card-2 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2">' +
            '<div><strong>' + p.ticker + '</strong> <span class="muted"><span class="sensitive">' + qty.toLocaleString('es-VE') + ' acciones</span> · Precio hoy: Bs. ' + livePx.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</span>' +
            '<div class="text-[11px] muted">Salida nominal Bs. (incl. 5,74% venta): <strong style="color: var(--gold);">Bs. ' + breakEvenBs.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</strong>' + realUsdNote + '</div></div>' +
            '<div class="flex items-center gap-2">' + badge + '</div></div>';
        }).join('');
      }
    }
  };

  window.pbvcAddDividend = function pbvcAddDividend() {
    var tp = document.getElementById('pbvc-div-type')?.value || 'DIV';
    var tk = String(document.getElementById('pbvc-div-ticker')?.value || '').trim().toUpperCase();
    var amt = Number(document.getElementById('pbvc-div-amount')?.value || 0);
    var dt = String(document.getElementById('pbvc-div-date')?.value || '').trim() || new Date().toISOString().slice(0, 10);
    if (!tk || !(amt > 0)) {
      if (typeof window.showToast === 'function') window.showToast('Selecciona una emisora e ingresa un monto o cantidad válida');
      return;
    }
    var fxPar = (typeof window.pbvcGetHistParallelForDate === 'function' && window.pbvcGetHistParallelForDate(dt, 0)) || (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 1) || 1;
    if (typeof window.pbvcAddRealTrade === 'function') {
      window.pbvcAddRealTrade({
        id: 'div_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        date: dt,
        tradeDate: dt,
        settleDate: dt,
        type: tp === 'STOCK_DIV' ? 'STOCK_DIV' : 'DIV',
        ticker: tk,
        shares: tp === 'STOCK_DIV' ? amt : 0,
        qty: tp === 'STOCK_DIV' ? amt : 0,
        price: tp === 'DIV' ? amt : 0,
        priceBs: tp === 'DIV' ? amt : 0,
        fee: 0,
        feeBs: 0,
        totalBs: tp === 'DIV' ? amt : 0,
        totalUsd: tp === 'DIV' && fxPar > 0 ? Number((amt / fxPar).toFixed(2)) : 0,
        fxParallel: fxPar
      });
      var inp = document.getElementById('pbvc-div-amount');
      if (inp) inp.value = '';
      window.pbvcRenderSalidaAndDividends();
      if (typeof window.showToast === 'function') window.showToast('Dividendo guardado en ' + (typeof activeWallet !== 'undefined' ? activeWallet : 'cartera activa'));
    }
  };

  window.renderFullMarketCards = function renderFullMarketCards() {
    var grid = document.getElementById('market-cards-grid');
    var tbody = document.getElementById('market-table-body') || document.getElementById('market-tbody');
    if (!grid && !tbody) return;
    loadCatalog45();
    var liveMap = window.PBVC_LIVE_BY_TK || LIVE_BY_TK || {};
    var q = (document.getElementById('market-search')?.value || '').trim().toUpperCase();
    var filterMode = (typeof mktFilter !== 'undefined') ? mktFilter : 'all';
    var onlyFavs = (typeof mktOnlyFavs !== 'undefined') ? mktOnlyFavs : false;
    var favList = [];
    try { favList = JSON.parse(localStorage.getItem('pbvc_fav_tickers_v2') || '["MVZ.B","BNC"]'); } catch (_) { favList = ['MVZ.B','BNC']; }
    if (!Array.isArray(favList)) favList = [];
    var favSet = {};
    favList.forEach(function (tk) { favSet[tk] = true; });
    var favCntEl = document.getElementById('mkt-fav-count');
    if (favCntEl) favCntEl.textContent = favList.length;

    var usdPar = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 1) || 1;

    var items = ALL_ISSUERS.map(function (it) {
      var live = liveMap[it.tk] || LIVE_BY_TK[it.tk] || {};
      var px = Number(live.price_bs || 0);
      var chg = Number(live.change_pct || 0);
      var bid = Number(live.bid_price || 0);
      var ask = Number(live.ask_price || 0);
      var sma = Number(live.sma20 || 0);
      var vol = Number(live.volume_bs || 0);
      var shares = Number(live.volume_shares || 0);
      var spreadPct = (bid > 0 && ask > 0 && ask >= bid) ? (((ask - bid) / bid) * 100) : null;
      var spreadLbl = spreadPct === null ? '—' : (spreadPct <= 3.5 ? 'Sano' : spreadPct <= 7 ? 'Moderado' : 'Caro');
      return {
        tk: it.tk, name: it.name, sector: it.sector, logo: it.logo,
        px: px, usd: (px > 0 && usdPar > 1) ? (px / usdPar) : 0,
        chg: chg, bid: bid, ask: ask, sma: sma, vol: vol, shares: shares,
        hist20: live.history_20 || null,
        spreadPct: spreadPct, spreadLbl: spreadLbl, fav: !!favSet[it.tk]
      };
    });

    if (q) {
      items = items.filter(function (x) {
        return x.tk.indexOf(q) !== -1 || String(x.name || '').toUpperCase().indexOf(q) !== -1 || String(x.sector || '').toUpperCase().indexOf(q) !== -1;
      });
    }
    if (onlyFavs) items = items.filter(function (x) { return x.fav; });
    if (filterMode === 'traded') items = items.filter(function (x) { return x.vol > 0 || x.shares > 0; });
    else if (filterMode === 'sano') items = items.filter(function (x) { return x.spreadLbl === 'Sano'; });
    else if (filterMode === 'below_sma') items = items.filter(function (x) { return x.px > 0 && x.sma > 0 && x.px < x.sma; });
    else if (filterMode === 'drops') items = items.filter(function (x) { return x.chg < 0; });
    else if (filterMode === 'vol') items.sort(function (a, b) { return b.vol - a.vol; });
    else {
      items.sort(function (a, b) {
        if ((b.px > 0) !== (a.px > 0)) return (b.px > 0) ? 1 : -1;
        if (b.vol !== a.vol) return b.vol - a.vol;
        return a.tk.localeCompare(b.tk);
      });
    }

    var cntLbl = document.getElementById('mkt-count-lbl');
    if (cntLbl) cntLbl.textContent = items.length + (items.length === 1 ? ' título' : ' títulos');

    function buildMiniSparkline(histRaw, px, sma, chg) {
      var pts = [];
      var arr = histRaw;
      if (typeof arr === 'string') {
        try { arr = JSON.parse(arr); } catch (_) { arr = []; }
      }
      if (Array.isArray(arr)) {
        arr.forEach(function (v) {
          var n = (v && typeof v === 'object')
            ? Number(v.price_bs || v.close_bs || v.close || v.price || v.c || v.v || 0)
            : Number(v || 0);
          if (isFinite(n) && n > 0) pts.push(n);
        });
      }
      if (px > 0 && (!pts.length || Math.abs(pts[pts.length - 1] - px) > 0.0001)) pts.push(px);
      if (pts.length === 1) {
        var ref = (sma > 0) ? sma : pts[0];
        pts = [ref, pts[0]];
      }
      var W = 92, H = 26, pad = 2.5;
      if (pts.length < 2) {
        return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="w-[92px] h-[26px] shrink-0" aria-hidden="true"><line x1="2" y1="13" x2="90" y2="13" stroke="rgba(148,163,184,0.35)" stroke-width="1.4" stroke-dasharray="2 2"/></svg>';
      }
      var minV = Math.min.apply(null, pts), maxV = Math.max.apply(null, pts);
      var span = (maxV - minV) || (maxV * 0.02) || 1;
      var coords = pts.map(function (v, idx) {
        var x = pad + ((W - pad * 2) * idx) / (pts.length - 1);
        var y = (H - pad) - ((v - minV) / span) * (H - pad * 2);
        return [Number(x.toFixed(1)), Number(y.toFixed(1))];
      });
      var polyPts = coords.map(function (c) { return c[0] + ',' + c[1]; }).join(' ');
      var areaPts = coords[0][0] + ',' + (H - 1) + ' ' + polyPts + ' ' + coords[coords.length - 1][0] + ',' + (H - 1);
      var isUp = chg > 0 || (chg === 0 && pts[pts.length - 1] > pts[0]);
      var isDn = chg < 0 || (chg === 0 && pts[pts.length - 1] < pts[0]);
      var strokeCol = isUp ? '#34D399' : isDn ? '#FB7185' : '#38BDF8';
      var fillCol = isUp ? 'rgba(16,185,129,0.16)' : isDn ? 'rgba(244,63,94,0.16)' : 'rgba(56,189,248,0.14)';
      var last = coords[coords.length - 1];
      return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="w-[92px] h-[26px] shrink-0 overflow-visible" title="Tendencia 20 sesiones (en vivo)">' +
        '<polygon points="' + areaPts + '" fill="' + fillCol + '"/>' +
        '<polyline points="' + polyPts + '" fill="none" stroke="' + strokeCol + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<circle cx="' + last[0] + '" cy="' + last[1] + '" r="2.2" fill="' + strokeCol + '"/>' +
      '</svg>';
    }

    if (grid) {
      grid.innerHTML = items.map(function (it) {
        var chgCls = it.chg > 0 ? 'text-emerald-400' : it.chg < 0 ? 'text-rose-400' : 'muted';
        var bidTxt = it.bid > 0 ? it.bid.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—';
        var askTxt = it.ask > 0 ? it.ask.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—';
        var smaTxt = it.sma > 0 ? it.sma.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—';
        var sparkSvg = buildMiniSparkline(it.hist20, it.px, it.sma, it.chg);
        return '<div class="card-2 rounded-xl p-3 space-y-2 border border-slate-700/60 hover:border-amber-400/60 transition">' +
          '<div class="flex items-start justify-between gap-2">' +
            '<div class="flex items-center gap-2 min-w-0">' +
              '<button type="button" onclick="toggleStockFav(\'' + it.tk + '\')" class="text-sm leading-none ' + (it.fav ? 'text-amber-400' : 'muted hover:text-amber-400') + '" title="Favorito">' + (it.fav ? '★' : '☆') + '</button>' +
              issuerBadgeHtml(it.tk, it.logo) +
              '<div class="min-w-0"><div class="font-black text-xs truncate">' + it.tk + '</div><div class="text-[10px] muted truncate">' + it.name + '</div></div>' +
            '</div>' +
            '<div class="text-right shrink-0"><div class="font-black text-xs">' + (it.px > 0 ? 'Bs. ' + it.px.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : 'Sin cierre') + '</div><div class="text-[10px] font-bold ' + chgCls + '">' + (it.chg >= 0 ? '+' : '') + it.chg.toFixed(2) + '%' + (it.usd > 0 ? ' · $' + it.usd.toFixed(2) : '') + '</div></div>' +
          '</div>' +
          '<div class="flex items-center justify-between gap-2 pt-1.5 border-t" style="border-color: var(--border);">' +
            '<div class="flex flex-wrap items-center gap-1 min-w-0 text-[10px]">' +
              '<span class="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 font-extrabold text-emerald-400" title="Mejor oferta de compra (Bid)">Bid ' + bidTxt + '</span>' +
              '<span class="inline-flex items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/10 px-1.5 py-0.5 font-extrabold text-rose-400" title="Mejor oferta de venta (Ask)">Ask ' + askTxt + '</span>' +
            '</div>' +
            sparkSvg +
          '</div>' +
          '<div class="flex items-center justify-between gap-2 text-[10px]">' +
            '<span class="muted truncate">SMA20: <strong class="text-sky-400">' + smaTxt + '</strong> · Monto: Bs. ' + Math.round(it.vol).toLocaleString('es-VE') + '</span>' +
            '<button type="button" onclick="openStockAnalysis(\'' + it.tk + '\')" class="rounded px-2 py-0.5 font-extrabold bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 shrink-0">PRO →</button>' +
          '</div>' +
        '</div>';
      }).join('');
    }

    if (tbody) {
      tbody.innerHTML = items.map(function (it) {
        var chgCls = it.chg > 0 ? 'text-emerald-400' : it.chg < 0 ? 'text-rose-400' : 'muted';
        var spCls = it.spreadLbl === 'Sano' ? 'bg-emerald-500/20 text-emerald-400' : it.spreadLbl === 'Moderado' ? 'bg-amber-500/20 text-amber-400' : it.spreadLbl === 'Caro' ? 'bg-rose-500/20 text-rose-400' : 'bg-slate-700/50 muted';
        return '<tr class="border-t hover:bg-slate-800/30 transition" style="border-color: var(--border);">' +
          '<td class="px-2.5 py-2"><div class="flex items-center gap-2">' +
            '<button type="button" onclick="toggleStockFav(\'' + it.tk + '\')" class="text-sm leading-none ' + (it.fav ? 'text-amber-400' : 'muted hover:text-amber-400') + '">' + (it.fav ? '★' : '☆') + '</button>' +
            issuerBadgeHtml(it.tk, it.logo) +
            '<div><div class="font-black">' + it.tk + '</div><div class="text-[10px] muted">' + it.name + '</div></div>' +
          '</div></td>' +
          '<td class="px-2.5 py-2 text-right font-black">' + (it.px > 0 ? 'Bs. ' + it.px.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : 'Sin cierre') + '</td>' +
          '<td class="px-2.5 py-2 text-right text-emerald-400 font-bold">' + (it.bid > 0 ? 'Bs. ' + it.bid.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—') + '</td>' +
          '<td class="px-2.5 py-2 text-right text-rose-400 font-bold">' + (it.ask > 0 ? 'Bs. ' + it.ask.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—') + '</td>' +
          '<td class="px-2.5 py-2 text-center"><span class="rounded-full px-2 py-0.5 text-[10px] font-bold ' + spCls + '">' + it.spreadLbl + '</span></td>' +
          '<td class="px-2.5 py-2 text-right font-bold ' + chgCls + '">' + (it.chg >= 0 ? '+' : '') + it.chg.toFixed(2) + '%</td>' +
          '<td class="px-2.5 py-2 text-right text-sky-400 font-bold">' + (it.sma > 0 ? 'Bs. ' + it.sma.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—') + '</td>' +
          '<td class="px-2.5 py-2 text-right font-bold">' + (it.shares > 0 ? Math.round(it.shares).toLocaleString('es-VE') : '—') + '</td>' +
          '<td class="px-2.5 py-2 text-right font-black text-amber-400">' + (it.vol > 0 ? 'Bs. ' + it.vol.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : 'Bs. 0,00') + '</td>' +
          '<td class="px-2.5 py-2 text-center"><button type="button" onclick="openStockAnalysis(\'' + it.tk + '\')" class="rounded px-2 py-0.5 text-[10px] font-extrabold bg-amber-500/20 text-amber-300 hover:bg-amber-500/30">Ver</button></td>' +
        '</tr>';
      }).join('');
    }
  };
  var renderFullMarketCards = window.renderFullMarketCards;

  // 5. Noticias reales de Supabase: 15 Recientes + Noticias Anteriores por mes
  var NEWS_TAB_MODE = 'recent';
  window.setNewsTab = function (mode) {
    NEWS_TAB_MODE = (mode === 'archive') ? 'archive' : 'recent';
    var btnR = document.getElementById('news-tab-recent');
    var btnA = document.getElementById('news-tab-archive');
    var barA = document.getElementById('news-archive-bar');
    if (btnR && btnA) {
      if (NEWS_TAB_MODE === 'recent') {
        btnR.style.background = 'var(--gold)'; btnR.style.color = '#0E1F38';
        btnA.style.background = 'transparent'; btnA.style.color = '';
      } else {
        btnA.style.background = 'var(--gold)'; btnA.style.color = '#0E1F38';
        btnR.style.background = 'transparent'; btnR.style.color = '';
      }
    }
    if (barA) barA.classList.toggle('hidden', NEWS_TAB_MODE !== 'archive');
    if (NEWS_TAB_MODE === 'archive' && typeof window.pbvcSyncNewsMonthSelect === 'function') window.pbvcSyncNewsMonthSelect();
    window.renderNews();
  };

  function pbvcParseNewsDate(n) {
    var raw = n && (n.published_at || n.created_at || n.date || '');
    if (!raw) return null;
    var s = String(raw).trim();
    var mVe = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (mVe) return new Date(Number(mVe[3]), Number(mVe[2]) - 1, Number(mVe[1]));
    var d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }

  var PBVC_NEWS_MONTH_FETCHED = {};
  window.pbvcSyncNewsMonthSelect = function () {
    var sel = document.getElementById('news-archive-month');
    if (!sel) return;
    var src = (window.PBVC_REAL_NEWS && window.PBVC_REAL_NEWS.length) ? window.PBVC_REAL_NEWS : REAL_NEWS_ITEMS;
    if (!src || !src.length) return;
    var monthNames = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
    var counts = {};
    src.forEach(function (n) {
      var d = pbvcParseNewsDate(n);
      if (!d) return;
      var ym = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      counts[ym] = (counts[ym] || 0) + 1;
    });
    var keys = Object.keys(counts).sort().reverse();
    if (!keys.length) return;
    var prev = sel.value;
    var opts = '<option value="ALL">Todos los meses (' + src.length + ')</option>' + keys.map(function (ym) {
      var parts = ym.split('-');
      var mIdx = Number(parts[1]) - 1;
      return '<option value="' + ym + '">' + monthNames[mIdx] + ' ' + parts[0] + ' (' + counts[ym] + ')</option>';
    }).join('');
    sel.innerHTML = opts;
    if (prev && Array.from(sel.options).some(function (o) { return o.value === prev; })) sel.value = prev;
    else sel.value = keys[0];
  };

  window.renderNews = function () {
    var box = document.getElementById('news-list');
    if (!box) return;
    var onlyMine = document.getElementById('news-only-mine')?.checked;
    var myTks = (typeof WALLETS !== 'undefined' && WALLETS[activeWallet]) ? WALLETS[activeWallet].positions.map(function (p) { return p.ticker; }) : [];
    var srcNews = (window.PBVC_REAL_NEWS && window.PBVC_REAL_NEWS.length) ? window.PBVC_REAL_NEWS : REAL_NEWS_ITEMS;
    var allItems = srcNews.length ? srcNews.slice() : (typeof NEWS !== 'undefined' ? NEWS.slice() : []);
    if (onlyMine && myTks.length) {
      allItems = allItems.filter(function (n) {
        var hay = (String(n.title || '') + ' ' + String(n.ticker || '')).toUpperCase();
        return myTks.some(function (tk) { return hay.indexOf(tk.split('.')[0]) !== -1; });
      });
    }
    var items = allItems;
    var monthNames = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
    if (NEWS_TAB_MODE === 'recent') {
      items = allItems.slice(0, 15);
    } else {
      var selEl = document.getElementById('news-archive-month');
      var selVal = selEl ? String(selEl.value) : 'ALL';
      var lbl = 'archivo completo';
      if (selVal === 'ALL') {
        items = allItems;
      } else if (/^\d{4}-\d{2}$/.test(selVal)) {
        var parts = selVal.split('-');
        var yr = Number(parts[0]), mo = Number(parts[1]) - 1;
        lbl = monthNames[mo] + ' ' + yr;
        items = allItems.filter(function (n) {
          var d = pbvcParseNewsDate(n);
          return d && d.getFullYear() === yr && d.getMonth() === mo;
        });
      } else {
        var selMonth = Number(selVal);
        lbl = monthNames[selMonth] || 'mes seleccionado';
        items = allItems.filter(function (n) {
          var d = pbvcParseNewsDate(n);
          return d && d.getMonth() === selMonth;
        });
      }
      var cntEl = document.getElementById('news-archive-count');
      if (cntEl) cntEl.textContent = items.length + ' comunicado(s) en ' + lbl;
    }
    if (!items.length) {
      box.innerHTML = '<div class="card-2 rounded-xl p-4 text-xs muted text-center">' +
        (NEWS_TAB_MODE === 'archive'
          ? 'No hay noticias registradas para este mes con el filtro actual. Selecciona otro mes o actualiza noticias.'
          : 'No hay comunicados filtrados para tu cartera. Desmarca "Solo mi cartera" para ver todos los hechos de interés BVC.') +
      '</div>';
      return;
    }
    box.innerHTML = items.map(function (n, idx) {
      var dt = n.published_at ? new Date(n.published_at).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : (n.date || 'Hoy');
      var sum = (n.summary && String(n.summary).trim().length > 20) ? String(n.summary).trim() : (String(n.title || '').trim() + ' — Publicado el ' + dt + ' en los hechos de interés de la BVC. Usa "Leer comunicado completo" para ver el documento oficial.');
      var url = n.url || 'https://www.bolsadecaracas.com/hechos-de-interes/';
      return '<div class="card-2 rounded-xl p-3 space-y-1.5">' +
        '<div class="flex items-center justify-between gap-2 text-[10px]"><span class="font-extrabold uppercase text-sky-400">HECHO DE INTERÉS</span><span class="muted">' + dt + '</span></div>' +
        '<div class="flex items-start justify-between gap-2">' +
          '<div class="text-xs font-extrabold leading-snug">' + (n.title || '') + '</div>' +
          '<button type="button" onclick="document.getElementById(\'news-sum-' + idx + '\').classList.toggle(\'hidden\')" class="shrink-0 text-[11px] font-bold text-sky-400 hover:underline">Ver resumen ▾</button>' +
        '</div>' +
        '<div id="news-sum-' + idx + '" class="hidden pt-1.5 border-t text-[11px] muted space-y-1.5" style="border-color: var(--border);">' +
          '<p>' + sum + '</p>' +
          '<a href="' + url + '" target="_blank" rel="noopener" class="inline-block font-bold text-sky-400 hover:underline">Leer comunicado completo ↗</a>' +
        '</div>' +
      '</div>';
    }).join('');
  };

  // 6. Calculadora de Compra completa + Casa de Bolsa
  window.calcBuyBs = function () {
    var tk = document.getElementById('buy-calc-ticker')?.value || 'BVCC';
    var bs = Number(document.getElementById('buy-calc-bs')?.value || 0);
    var feePct = Number(document.getElementById('buy-calc-fee')?.value || 4.74);
    var customPx = Number(document.getElementById('buy-calc-px')?.value || 0);
    var livePx = Number(LIVE_BY_TK[tk]?.price_bs || 960);
    var pxInp = document.getElementById('buy-calc-px');
    if (pxInp) pxInp.placeholder = 'Hoy BVC: Bs. ' + livePx.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    var unitPx = customPx > 0 ? customPx : livePx;
    var out = document.getElementById('buy-calc-out');
    if (!out) return;
    if (!bs || bs <= 0 || unitPx <= 0) {
      var fxParLive = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 0) || 0;
      var fxBcvLive = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('bcv') : 0) || 0;
      var eqParTxt = fxParLive > 1 ? ('$' + (livePx / fxParLive).toFixed(2) + ' Par.') : '';
      var eqBcvTxt = fxBcvLive > 1 ? (' · $' + (livePx / fxBcvLive).toFixed(2) + ' BCV') : '';
      out.innerHTML = 'Precio actual de <strong>' + tk + '</strong>: <strong>Bs. ' + livePx.toLocaleString('es-VE', { minimumFractionDigits: 2 }) + '</strong>' + (eqParTxt ? (' (' + eqParTxt + eqBcvTxt + ')') : '') + '. Ingresa un monto en Bs. para calcular cuántos títulos puedes comprar.';
      return;
    }
    var netForShares = bs / (1 + feePct / 100);
    var shares = Math.floor(netForShares / unitPx);
    var grossBs = shares * unitPx;
    var commBs = grossBs * (feePct / 100);
    var totalUsed = grossBs + commBs;
    var leftover = Math.max(0, bs - totalUsed);
    out.innerHTML =
      'Con <strong>Bs. ' + bs.toLocaleString('es-VE', { minimumFractionDigits: 2 }) + '</strong> (comisión <strong>' + feePct.toFixed(2) + '%</strong>) compras <strong class="text-emerald-400">' + shares.toLocaleString('es-VE') + ' títulos de ' + tk + '</strong> a Bs. ' + unitPx.toLocaleString('es-VE', { minimumFractionDigits: 2 }) + '.<br>' +
      '<span class="muted">Bruto: Bs. ' + grossBs.toLocaleString('es-VE', { minimumFractionDigits: 2 }) + ' · Comisión + Imp.: Bs. ' + commBs.toLocaleString('es-VE', { minimumFractionDigits: 2 }) + ' · Remanente: Bs. ' + leftover.toLocaleString('es-VE', { minimumFractionDigits: 2 }) + '</span>';
  };

  // 7. Calendario interactivo (cambiar mes, seleccionar día, añadir y eliminar eventos)
  function pbvcGetActiveCalWallet() {
    return String(typeof activeWallet !== 'undefined' && activeWallet ? activeWallet : 'PRINCIPAL').toUpperCase().trim();
  }
  function pbvcIsActiveWalletPrimary() {
    if (typeof WALLETS === 'undefined' || !WALLETS) return true;
    var aw = pbvcGetActiveCalWallet();
    if (WALLETS[aw]) return Boolean(WALLETS[aw].isPrimary);
    var keys = Object.keys(WALLETS);
    return !keys.length || keys[0].toUpperCase().trim() === aw;
  }
  function pbvcFilterCalEventsForWallet(allEvs) {
    var aw = pbvcGetActiveCalWallet();
    var isPrim = pbvcIsActiveWalletPrimary();
    return (Array.isArray(allEvs) ? allEvs : []).filter(function (ev) {
      if (!ev || typeof ev !== 'object') return false;
      var wTag = String(ev.wallet || '').toUpperCase().trim();
      if (!wTag) return isPrim;
      return wTag === aw;
    });
  }
  function getCalEvents() {
    try {
      var saved = JSON.parse(localStorage.getItem(CAL_STORE_KEY) || 'null');
      if (Array.isArray(saved)) return saved;
    } catch (_) {}
    return [];
  }
  function pbvcBuildCalendarNotesMap(list, prevNotes) {
    var map = {};
    var prevNotified = {};
    if (prevNotes && typeof prevNotes === 'object') {
      Object.keys(prevNotes).forEach(function (dk) {
        if (!Array.isArray(prevNotes[dk])) return;
        prevNotes[dk].forEach(function (it) {
          if (!it || !it.notified) return;
          if (it.id) prevNotified['id:' + it.id] = it.notifiedAt || true;
          prevNotified['k:' + dk + '|' + String(it.time || '') + '|' + String(it.text || '').trim()] = it.notifiedAt || true;
        });
      });
    }
    (Array.isArray(list) ? list : []).forEach(function (ev) {
      if (!ev || !ev.key || !ev.text) return;
      var dk = String(ev.key).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dk)) return;
      if (!map[dk]) map[dk] = [];
      var tm = String(ev.time || '09:00').trim();
      var txt = String(ev.text || '').trim();
      var prevFlag = (ev.id && prevNotified['id:' + ev.id]) || prevNotified['k:' + dk + '|' + tm + '|' + txt] || false;
      var isNotified = Boolean(ev.fired || prevFlag);
      var entry = {
        id: ev.id || ('ev_' + dk + '_' + map[dk].length),
        text: txt,
        time: tm,
        wallet: ev.wallet || pbvcGetActiveCalWallet(),
        notified: isNotified
      };
      if (typeof prevFlag === 'string') entry.notifiedAt = prevFlag;
      map[dk].push(entry);
    });
    return map;
  }
  function saveCalEvents(list) {
    try { localStorage.setItem(CAL_STORE_KEY, JSON.stringify(list)); } catch (_) {}
    if (typeof window.pbvcSaveAllNow === 'function') {
      window.pbvcSaveAllNow(function (st) {
        st.calendarEventsV2 = list;
        st.calendarNotes = pbvcBuildCalendarNotesMap(list, st.calendarNotes);
      });
    }
    if (typeof window.pbvcSyncDevicePush === 'function') {
      try { window.pbvcSyncDevicePush(false); } catch (_) {}
    }
  }
  window.pbvcAddCalendarEvent = function (dateStr, text, timeStr) {
    var d = String(dateStr || '').trim();
    var m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    var shortM = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
    var yr, mo, day, key, lbl;
    if (m) {
      yr = Number(m[1]); mo = Number(m[2]) - 1; day = Number(m[3]);
      key = d;
      lbl = String(day).padStart(2, '0') + ' ' + shortM[mo];
    } else {
      var now = new Date();
      yr = now.getFullYear(); mo = now.getMonth(); day = now.getDate();
      key = yr + '-' + String(mo + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
      lbl = String(day).padStart(2, '0') + ' ' + shortM[mo];
    }
    var list = getCalEvents();
    var tmClean = (timeStr && /^\d{1,2}:\d{2}$/.test(String(timeStr).trim())) ? String(timeStr).trim() : '09:00';
    list.push({ id: 'ceiba_' + Date.now(), wallet: pbvcGetActiveCalWallet(), key: key, label: lbl, time: tmClean, text: String(text || 'Evento BVC').trim(), fired: false });
    saveCalEvents(list);
    CAL_YEAR = yr; CAL_MONTH = mo; CAL_SEL_DAY = day;
    renderInteractiveCalendar();
    return { key: key, label: lbl };
  };
  function renderInteractiveCalendar() {
    var months = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];
    var shortM = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
    var titleEl = document.getElementById('cal-month-title');
    var gridEl = document.getElementById('cal-grid');
    var listEl = document.getElementById('cal-events-list');
    var selLbl = document.getElementById('cal-selected-lbl');
    if (!gridEl) return;
    if (titleEl) titleEl.textContent = months[CAL_MONTH] + ' ' + CAL_YEAR;
    if (selLbl) selLbl.textContent = String(CAL_SEL_DAY).padStart(2, '0') + ' ' + shortM[CAL_MONTH] + ' ' + CAL_YEAR;

    var events = pbvcFilterCalEventsForWallet(getCalEvents());
    var firstDay = new Date(CAL_YEAR, CAL_MONTH, 1).getDay(); // 0=Dom
    var offset = (firstDay + 6) % 7; // Lun=0
    var daysInMonth = new Date(CAL_YEAR, CAL_MONTH + 1, 0).getDate();
    var cells = [];
    for (var i = 0; i < offset; i++) cells.push('<span></span>');
    var ccsToday = pbvcGetCaracasNow();
    for (var d = 1; d <= daysInMonth; d++) {
      var k = CAL_YEAR + '-' + String(CAL_MONTH + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      var dayEvs = events.filter(function (e) { return e.key === k; });
      var hasEv = dayEvs.length > 0;
      var hasAlarm = dayEvs.some(function (e) { return Boolean(e.time); });
      var isSel = (d === CAL_SEL_DAY);
      var isTodayCcs = (k === ccsToday.isoDate);
      var tip = (isTodayCcs ? 'Hoy (Caracas)' + (hasEv ? ' · ' : '') : '') + (hasEv ? dayEvs.map(function (e) { return (e.time ? ('⏰ ' + e.time + ' · ') : '') + e.text; }).join(' | ').replace(/"/g, '&quot;') : '');
      var cls = isSel
        ? ('bg-amber-400 text-slate-950' + (hasEv ? ' ring-2 ring-emerald-400' : ''))
        : (hasAlarm
            ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/70'
            : hasEv
              ? 'bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-400/50'
              : isTodayCcs
                ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400'
                : 'hover:bg-slate-700/60');
      var dot = hasEv
        ? '<span class="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full ' + (isSel ? 'bg-slate-950' : (hasAlarm ? 'bg-amber-400' : 'bg-emerald-400')) + '"></span>'
        : '';
      cells.push('<button type="button" title="' + tip + '" onclick="window.pbvcPickCalDay(' + d + ')" class="relative rounded py-0.5 font-bold transition ' + cls + '">' + d + dot + '</button>');
    }
    gridEl.innerHTML = cells.join('');

    if (listEl) {
      listEl.innerHTML = events.length ? events.map(function (ev) {
        var tm = ev.time ? ' <span class="text-sky-400 font-bold">⏰ ' + ev.time + '</span>' : '';
        return '<div class="flex items-start justify-between gap-1 rounded bg-slate-900/50 px-1.5 py-1">' +
          '<div><strong style="color: var(--gold);">' + ev.label + '</strong>' + tm + ': ' + ev.text + '</div>' +
          '<button type="button" onclick="window.pbvcDelCalEvent(\'' + ev.id + '\')" class="text-rose-400 hover:text-rose-300 font-black px-1" title="Eliminar evento">✕</button>' +
        '</div>';
      }).join('') : '<div class="muted text-center py-1">Sin eventos guardados.</div>';
    }
    if (typeof window.pbvcRenderResumenCalAlert === 'function') {
      window.pbvcRenderResumenCalAlert(events);
    }
  }
  window.pbvcRenderResumenCalAlert = function (preFilteredEvents) {
    var box = document.getElementById('pbvc-resumen-cal-alert');
    var titleEl = document.getElementById('pbvc-resumen-cal-title');
    var itemsEl = document.getElementById('pbvc-resumen-cal-items');
    if (!box || !itemsEl) return;
    var events = Array.isArray(preFilteredEvents) ? preFilteredEvents : pbvcFilterCalEventsForWallet(getCalEvents());
    var ccsToday = pbvcGetCaracasNow();
    var todayEvs = events.filter(function (e) { return e && e.key === ccsToday.isoDate; });
    if (!todayEvs.length) {
      box.classList.add('hidden');
      itemsEl.innerHTML = '';
      return;
    }
    todayEvs.sort(function (a, b) { return String(a.time || '99:99').localeCompare(String(b.time || '99:99')); });
    if (titleEl) {
      titleEl.textContent = todayEvs.length > 1
        ? ('📅 ' + todayEvs.length + ' Eventos Hoy (' + ccsToday.isoDate + '):')
        : ('📅 Evento de Hoy (' + ccsToday.isoDate + '):');
    }
    itemsEl.innerHTML = todayEvs.map(function (ev) {
      var safeTxt = String(ev.text || 'Evento').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      var tmHtml = ev.time ? '<span class="text-sky-300 font-black mr-1">⏰ ' + ev.time + '</span>' : '';
      return '<span class="inline-flex items-center gap-1 rounded-lg bg-slate-900/70 border border-amber-400/30 px-2 py-0.5 text-[11px] font-bold">' +
        tmHtml + '<span>' + safeTxt + '</span>' +
      '</span>';
    }).join('');
    box.classList.remove('hidden');
  };
  window.renderInteractiveCalendar = renderInteractiveCalendar;
  window.renderCalendarEvents = renderInteractiveCalendar;
  window.shiftCalMonth = function (delta) {
    CAL_MONTH += delta;
    if (CAL_MONTH < 0) { CAL_MONTH = 11; CAL_YEAR--; }
    if (CAL_MONTH > 11) { CAL_MONTH = 0; CAL_YEAR++; }
    CAL_SEL_DAY = 1;
    renderInteractiveCalendar();
  };
  window.pbvcPickCalDay = function (day) {
    CAL_SEL_DAY = day;
    renderInteractiveCalendar();
  };
  window.addCalEvent = function () {
    var inp = document.getElementById('cal-new-text');
    var tInp = document.getElementById('cal-new-time');
    var txt = (inp && inp.value || '').trim();
    var tm = (tInp && tInp.value || '09:00').trim();
    if (!txt) return;
    var shortM = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
    var k = CAL_YEAR + '-' + String(CAL_MONTH + 1).padStart(2, '0') + '-' + String(CAL_SEL_DAY).padStart(2, '0');
    var lbl = String(CAL_SEL_DAY).padStart(2, '0') + ' ' + shortM[CAL_MONTH];
    var evs = getCalEvents();
    evs.unshift({ id: 'ev_' + Date.now(), wallet: pbvcGetActiveCalWallet(), key: k, label: lbl, time: tm, text: txt, fired: false });
    saveCalEvents(evs);
    inp.value = '';
    renderInteractiveCalendar();
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try { Notification.requestPermission(); } catch (_) {}
    }
    if (typeof showToast === 'function') showToast('Alarma guardada: ' + lbl + ' a las ' + tm);
  };

  // Motor real de notificaciones y alarmas del Calendario (verifica cada 15 segundos)
  function pbvcPlayAlarmChime() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      var ctx = new Ctx();
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    } catch (_) {}
  }

  function pbvcCheckCalendarAlarms() {
    var notifyBtn = document.getElementById('cal-notify-btn');
    if (notifyBtn && /OFF/i.test(notifyBtn.textContent || '')) return;
    var ccs = pbvcGetCaracasNow();
    if (ccs.isoDate !== _pbvcLastCaracasIso) {
      var prevIso = _pbvcLastCaracasIso;
      _pbvcLastCaracasIso = ccs.isoDate;
      var curSelIso = CAL_YEAR + '-' + String(CAL_MONTH + 1).padStart(2, '0') + '-' + String(CAL_SEL_DAY).padStart(2, '0');
      if (curSelIso === prevIso) {
        CAL_YEAR = ccs.year;
        CAL_MONTH = ccs.month;
        CAL_SEL_DAY = ccs.day;
      }
      renderInteractiveCalendar();
    }
    var todayKey = ccs.isoDate;
    var nowHHMM = ccs.hhmm;
    var evs = getCalEvents();
    var changed = false;
    evs.forEach(function (ev) {
      if (!ev || !ev.time || ev.fired) return;
      var isDue = (ev.key < todayKey) || (ev.key === todayKey && String(ev.time) <= nowHHMM);
      if (!isDue) return;
      ev.fired = true;
      changed = true;
      var title = '⏰ PORTAFOLIO.BVC · Recordatorio';
      var body = (ev.label || ev.key) + ' ' + ev.time + ' — ' + (ev.text || 'Evento bursátil');
      pbvcPlayAlarmChime();
      if (typeof showToast === 'function') showToast('⏰ ' + body);
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
            navigator.serviceWorker.getRegistration().then(function (reg) {
              if (reg && reg.showNotification) reg.showNotification(title, { body: body, icon: 'favicon.png' });
              else new Notification(title, { body: body, icon: 'favicon.png' });
            }).catch(function () { try { new Notification(title, { body: body, icon: 'favicon.png' }); } catch (_) {} });
          } else {
            new Notification(title, { body: body, icon: 'favicon.png' });
          }
        } catch (_) {}
      }
    });
    if (changed) saveCalEvents(evs);
  }
  if (!window.__pbvcCalAlarmTimer) {
    window.__pbvcCalAlarmTimer = setInterval(pbvcCheckCalendarAlarms, 15000);
    setTimeout(pbvcCheckCalendarAlarms, 2500);
  }
  window.pbvcDelCalEvent = function (id) {
    var evs = getCalEvents().filter(function (e) { return e.id !== id; });
    saveCalEvents(evs);
    renderInteractiveCalendar();
    if (typeof showToast === 'function') showToast('Evento eliminado');
  };

  // 8. Cintillo interactivo translate3d (arrastrable con clic/dedo + rueda + pausa hover)
  function initInteractiveBetaTicker() {
    var wrap = document.getElementById('pbvc-live-ticker-wrap');
    var track = document.getElementById('pbvc-live-ticker-track');
    if (!wrap || !track || wrap.dataset.boundTicker) return;
    wrap.dataset.boundTicker = '1';
    var offset = 0, paused = false, dragging = false, startX = 0, startOffset = 0, lastTs = 0, speed = 42;
    function halfW() { return (track.scrollWidth || 0) > 40 ? track.scrollWidth / 2 : 0; }
    function norm() { var hw = halfW(); if (hw > 0) { offset = ((offset % hw) + hw) % hw; } }
    function apply() { track.style.setProperty('transform', 'translate3d(' + (-offset.toFixed(2)) + 'px, 0, 0)', 'important'); }
    function tick(ts) {
      if (!lastTs) lastTs = ts;
      var dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      if (halfW() > 0 && !paused && !dragging) { offset += speed * dt; norm(); apply(); }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
    wrap.addEventListener('mouseenter', function () { paused = true; });
    wrap.addEventListener('mouseleave', function () { paused = false; dragging = false; });
    wrap.addEventListener('wheel', function (e) {
      var hw = halfW(); if (!hw) return;
      var d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!d) return;
      e.preventDefault(); paused = true; offset += d * 0.9; norm(); apply();
    }, { passive: false });
    wrap.addEventListener('pointerdown', function (e) {
      dragging = true; paused = true; startX = e.clientX; startOffset = offset;
      if (wrap.setPointerCapture) try { wrap.setPointerCapture(e.pointerId); } catch (_) {}
    });
    wrap.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      offset = startOffset - (e.clientX - startX); norm(); apply();
    });
    function endDrag(e) {
      dragging = false;
      if (e.pointerType !== 'mouse') paused = false;
    }
    wrap.addEventListener('pointerup', endDrag);
    wrap.addEventListener('pointercancel', endDrag);
  }

  // 9. Sincronización real con Supabase (columnas exactas verificadas en bvc-cloud-sync.js)
  async function syncSupabaseExact() {
    if (!SB_URL && window.DEFAULT_SUPABASE_URL) SB_URL = window.DEFAULT_SUPABASE_URL;
    if (!SB_KEY && window.DEFAULT_SUPABASE_ANON_KEY) SB_KEY = window.DEFAULT_SUPABASE_ANON_KEY;
    if (!SB_KEY) return;
    var headers = window.pbvcSbReadHeaders(SB_KEY);
    try {
      var resAll = await Promise.all([
        fetch(SB_URL + '/rest/v1/market_prices?select=ticker,price_bs,ibc,change_pct,volume_bs,volume_shares,bid_price,bid_vol,ask_price,ask_vol,sma20,history_20', { headers: headers }),
        fetch(SB_URL + '/rest/v1/bvc_news?select=title,summary,url,published_at&order=published_at.desc&limit=500', { headers: headers })
      ]);
      if (resAll[0] && resAll[0].ok) {
        var mp = await resAll[0].json();
        if (Array.isArray(mp)) {
          mp.forEach(function (r) {
            var tk = String(r.ticker || '').toUpperCase();
            if (tk) LIVE_BY_TK[tk] = r;
          });
          // Actualiza cintillo con todos los tickers activos
          var tr = document.getElementById('pbvc-live-ticker-track');
          if (tr && mp.length) {
            loadCatalog45();
            var logoByTk = {};
            ALL_ISSUERS.forEach(function (it) { if (it && it.tk && it.logo) logoByTk[it.tk] = it.logo; });
            var spans = mp.filter(function (r) { return Number(r.price_bs) > 0; }).slice(0, 24).map(function (r) {
              var tkUp = String(r.ticker || '').toUpperCase();
              var chg = Number(r.change_pct || 0);
              var logoUrl = logoByTk[tkUp] || (typeof COMPANY_LOGOS !== 'undefined' && COMPANY_LOGOS && COMPANY_LOGOS[tkUp]) || '';
              var logoImg = logoUrl
                ? '<img src="' + logoUrl + '" alt="' + tkUp + '" class="w-4 h-4 rounded-full object-contain bg-white/95 p-[1px] shrink-0 border border-slate-600/60" onerror="this.style.display=\'none\'" />'
                : '<span class="w-4 h-4 rounded-full bg-amber-500/20 text-amber-300 text-[8px] font-black inline-flex items-center justify-center shrink-0">' + tkUp.slice(0, 2) + '</span>';
              return '<span class="cursor-pointer inline-flex items-center gap-1.5" onclick="openStockAnalysis(\'' + tkUp + '\')">' + logoImg + '<strong>' + tkUp + '</strong> Bs. ' + Number(r.price_bs).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' <span class="' + (chg < 0 ? 'text-rose-400' : 'text-emerald-400') + '">' + (chg >= 0 ? '+' : '') + chg.toFixed(2) + '%</span></span>';
            }).join('');
            if (spans) tr.innerHTML = spans + spans;
          }
          renderFullMarketCards();
          renderFullSectorTreemap();
          renderBreakevenCard();
          calcBuyBs();
        }
      }
      if (resAll[1] && resAll[1].ok) {
        var nw = await resAll[1].json();
        if (Array.isArray(nw) && nw.length) {
          REAL_NEWS_ITEMS = window.PBVC_REAL_NEWS = nw;
          if (typeof window.pbvcSyncNewsMonthSelect === "function") window.pbvcSyncNewsMonthSelect();
          window.renderNews();
        }
      }
    } catch (_) {}
  }
  window.pbvcRefreshLiveNews = function () {
    syncSupabaseExact().then(function () {
      if (typeof showToast === 'function') showToast('Noticias y mercado BVC actualizados');
    });
  };

  function boot() {
    loadCatalog45();
    populateAllIssuerSelectors();
    renderBreakevenCard();
    renderFullSectorTreemap();
    renderFullMarketCards();
    renderInteractiveCalendar();
    initInteractiveBetaTicker();
    calcBuyBs();
    if (typeof window.pbvcLoadBcvHist === 'function') window.pbvcLoadBcvHist();
    if (typeof window.pbvcUpdateHeaderFxStrip === 'function') window.pbvcUpdateHeaderFxStrip();
    setTimeout(function () { window.setLines3Range(PBVC_LAST_RANGE || 'D1'); if (typeof window.pbvcUpdateHeaderFxStrip === 'function') window.pbvcUpdateHeaderFxStrip(); }, 250);
    syncSupabaseExact();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // === BUZÓN DE NOTIFICACIONES (Supabase public.app_notifications · Lectura pública / Escritura exclusiva Admin) ===
  var PBVC_NOTIF_ADMIN_EMAIL = 'dallarpedro@gmail.com';
  var PBVC_NOTIF_READ_KEY = 'pbvc_read_notif_ids_v1';
  var PBVC_NOTIF_CACHE = [];

  function pbvcGetNotifReadSet() {
    try {
      var arr = JSON.parse(localStorage.getItem(PBVC_NOTIF_READ_KEY) || '[]');
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (_) { return new Set(); }
  }
  function pbvcSaveNotifReadSet(setObj) {
    try { localStorage.setItem(PBVC_NOTIF_READ_KEY, JSON.stringify(Array.from(setObj).slice(-200))); } catch (_) {}
  }
  function pbvcGetLoggedSessionForNotif() {
    try {
      var raw = localStorage.getItem('corpinv_bvc_sb_session');
      if (raw) {
        var s = JSON.parse(raw);
        if (s && s.access_token && s.user && s.user.email) return s;
      }
    } catch (_) {}
    return null;
  }
  function pbvcIsNotifAdmin() {
    var s = pbvcGetLoggedSessionForNotif();
    return Boolean(s && String(s.user.email || '').toLowerCase().trim() === PBVC_NOTIF_ADMIN_EMAIL);
  }
  function pbvcUpdateNotifBadge() {
    var badge = document.getElementById('pbvc-notif-badge');
    if (!badge) return;
    var readSet = pbvcGetNotifReadSet();
    var unread = PBVC_NOTIF_CACHE.filter(function (n) { return n && n.id && !readSet.has(String(n.id)); }).length;
    if (unread > 0) {
      badge.textContent = unread > 9 ? '9+' : String(unread);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }
  function pbvcRenderNotifList() {
    var box = document.getElementById('pbvc-notif-list');
    var adminBox = document.getElementById('pbvc-notif-admin-box');
    var isAdmin = pbvcIsNotifAdmin();
    if (adminBox) adminBox.classList.toggle('hidden', !isAdmin);
    if (!box) return;
    if (!PBVC_NOTIF_CACHE.length) {
      box.innerHTML = '<div class="muted text-center py-8">No hay comunicados publicados todavía.</div>';
      return;
    }
    var catStyle = {
      'Novedad': 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
      'Mantenimiento': 'bg-amber-500/15 text-amber-400 border-amber-500/35',
      'Mercado BVC': 'bg-sky-500/15 text-sky-400 border-sky-500/35',
      'Aviso': 'bg-rose-500/15 text-rose-400 border-rose-500/35'
    };
    box.innerHTML = PBVC_NOTIF_CACHE.map(function (n) {
      var cat = String(n.category || 'Novedad');
      var cls = catStyle[cat] || catStyle['Novedad'];
      var dtTxt = '';
      try {
        dtTxt = new Date(n.created_at).toLocaleString('es-VE', { timeZone: 'America/Caracas', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      } catch (_) { dtTxt = String(n.created_at || '').slice(0, 16); }
      var esc = function (s) { return String(s || '').replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); };
      var delBtn = isAdmin
        ? '<button type="button" onclick="window.pbvcDeleteNotif && window.pbvcDeleteNotif(\'' + esc(n.id) + '\')" class="text-[10px] text-rose-400 hover:underline font-bold">Eliminar</button>'
        : '';
      return '<div class="card-2 rounded-xl p-3 space-y-1.5 border" style="border-color:' + (n.pinned ? 'rgba(212,167,67,0.55)' : 'var(--border)') + ';">' +
        '<div class="flex items-center justify-between gap-2">' +
          '<div class="flex items-center gap-1.5 flex-wrap">' +
            '<span class="rounded-full border px-2 py-0.5 text-[9.5px] font-extrabold ' + cls + '">' + esc(cat) + '</span>' +
            (n.pinned ? '<span class="text-[10px] font-extrabold text-amber-400">📌 Fijado</span>' : '') +
          '</div>' +
          '<div class="flex items-center gap-2"><span class="text-[10px] muted">' + esc(dtTxt) + '</span>' + delBtn + '</div>' +
        '</div>' +
        '<div class="font-extrabold text-xs">' + esc(n.title) + '</div>' +
        '<p class="text-[11.5px] muted leading-relaxed whitespace-pre-line">' + esc(n.body) + '</p>' +
      '</div>';
    }).join('');
  }

  window.pbvcLoadNotifications = async function pbvcLoadNotifications() {
    try {
      var key = window.DEFAULT_SUPABASE_ANON_KEY || '';
      if (!key) return;
      var headers = (typeof window.pbvcSbReadHeaders === 'function') ? window.pbvcSbReadHeaders(key) : { apikey: key };
      var res = await fetch(SB_URL + '/rest/v1/app_notifications?select=id,title,body,category,pinned,created_at&order=pinned.desc,created_at.desc&limit=50', { headers: headers });
      if (res && res.ok) {
        var rows = await res.json();
        if (Array.isArray(rows)) {
          PBVC_NOTIF_CACHE = rows;
          pbvcUpdateNotifBadge();
          pbvcRenderNotifList();
        }
      }
    } catch (_) {}
  };

  window.pbvcOpenNotifInbox = async function pbvcOpenNotifInbox() {
    var modal = document.getElementById('pbvc-notif-modal');
    if (modal) modal.classList.remove('hidden');
    await window.pbvcLoadNotifications();
    var readSet = pbvcGetNotifReadSet();
    PBVC_NOTIF_CACHE.forEach(function (n) { if (n && n.id) readSet.add(String(n.id)); });
    pbvcSaveNotifReadSet(readSet);
    pbvcUpdateNotifBadge();
    if (window.lucide && typeof window.lucide.createIcons === 'function') { try { window.lucide.createIcons(); } catch (_) {} }
  };

  window.pbvcCloseNotifInbox = function pbvcCloseNotifInbox() {
    document.getElementById('pbvc-notif-modal')?.classList.add('hidden');
  };

  window.pbvcPublishNotif = async function pbvcPublishNotif() {
    var msgEl = document.getElementById('pbvc-notif-admin-msg');
    var btn = document.getElementById('pbvc-notif-send-btn');
    var title = String(document.getElementById('pbvc-notif-title')?.value || '').trim();
    var body = String(document.getElementById('pbvc-notif-body')?.value || '').trim();
    var category = String(document.getElementById('pbvc-notif-cat')?.value || 'Novedad');
    var pinned = Boolean(document.getElementById('pbvc-notif-pin')?.checked);
    if (!title || !body) {
      if (msgEl) msgEl.textContent = 'Completa título y mensaje.';
      return;
    }
    var sess = pbvcGetLoggedSessionForNotif();
    if (!sess || String(sess.user.email || '').toLowerCase().trim() !== PBVC_NOTIF_ADMIN_EMAIL) {
      if (msgEl) msgEl.textContent = 'Solo el administrador autorizado puede publicar.';
      return;
    }
    try {
      if (btn) btn.disabled = true;
      if (msgEl) msgEl.textContent = 'Publicando...';
      var res = await fetch(SB_URL + '/rest/v1/app_notifications', {
        method: 'POST',
        headers: {
          apikey: window.DEFAULT_SUPABASE_ANON_KEY || '',
          Authorization: 'Bearer ' + sess.access_token,
          'Content-Type': 'application/json',
          Prefer: 'return=representation'
        },
        body: JSON.stringify({ title: title, body: body, category: category, pinned: pinned })
      });
      if (!res.ok) {
        var errTxt = await res.text();
        if (msgEl) msgEl.textContent = 'Error (' + res.status + '): ' + errTxt.slice(0, 90);
      } else {
        document.getElementById('pbvc-notif-title').value = '';
        document.getElementById('pbvc-notif-body').value = '';
        if (document.getElementById('pbvc-notif-pin')) document.getElementById('pbvc-notif-pin').checked = false;
        if (msgEl) msgEl.textContent = '✅ Comunicado publicado a todos los usuarios.';
        await window.pbvcLoadNotifications();
        if (typeof window.showToast === 'function') window.showToast('Comunicado publicado en el buzón');
      }
    } catch (_) {
      if (msgEl) msgEl.textContent = 'Error de red al publicar.';
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  window.pbvcDeleteNotif = async function pbvcDeleteNotif(id) {
    var sess = pbvcGetLoggedSessionForNotif();
    if (!sess || !id) return;
    try {
      var res = await fetch(SB_URL + '/rest/v1/app_notifications?id=eq.' + encodeURIComponent(id), {
        method: 'DELETE',
        headers: {
          apikey: window.DEFAULT_SUPABASE_ANON_KEY || '',
          Authorization: 'Bearer ' + sess.access_token
        }
      });
      if (res.ok) {
        await window.pbvcLoadNotifications();
        if (typeof window.showToast === 'function') window.showToast('Comunicado eliminado');
      }
    } catch (_) {}
  };

  setTimeout(function () { window.pbvcLoadNotifications(); }, 1800);

})();