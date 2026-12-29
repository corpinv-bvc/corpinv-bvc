/*
- Archivo: bvc-cloud-sync.js
- Version: 2026-12-26 (v1.2.2)
- Cambio clave: Actualiza siempre sma20 e history_20 desde Supabase aunque price_bs
- venga null/0 (ej. fin de semana o feriado), sin pisar precios/puntas/volumen reales.
- Mantiene carga de ultimo cierre (anon/authenticated) y corte SIM_RESET_EPOCH.
 */

(function () {
  var SIM_RESET_EPOCH = '2026-12-18-full-v1';
  var histParaleloPromise = null;

  function num(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : (fallback === undefined ? 0 : fallback);
  }

  function setAuthInlineMsg(text, type) {
    const box = document.getElementById('auth-inline-msg');
    if (!box) return;
    if (!text) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    if (type === 'error') {
      box.className = 'rounded-lg border border-rose-500/40 bg-rose-950/70 px-3 py-2 text-xs font-medium text-rose-200';
    } else if (type === 'info') {
      box.className = 'rounded-lg border border-sky-500/40 bg-sky-950/70 px-3 py-2 text-xs font-medium text-sky-200';
    } else {
      box.className = 'rounded-lg border border-emerald-500/40 bg-emerald-950/70 px-3 py-2 text-xs font-medium text-emerald-200';
    }
    box.textContent = text;
  }

  function getSbConfig() {
    try {
      const raw = localStorage.getItem(SB_CFG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.url && parsed.key) return parsed;
      }
    } catch (e) {}
    return {
      url: typeof DEFAULT_SUPABASE_URL !== 'undefined' ? DEFAULT_SUPABASE_URL : '',
      key: typeof DEFAULT_SUPABASE_ANON_KEY !== 'undefined' ? DEFAULT_SUPABASE_ANON_KEY : ''
    };
  }

  function applySimResetIfNeeded(targetState) {
    if (!targetState || typeof targetState !== 'object') return;
    if (targetState.simResetEpoch === SIM_RESET_EPOCH) return;
    targetState.vsSession = null;
    targetState.vs2Session = null;
    targetState.vsMultiSession = { active: false, startedAt: null, items: [] };
    targetState.vsMultiItems = [];
    delete targetState.simMarketState;
    delete targetState.mktSimState;
    targetState.simResetEpoch = SIM_RESET_EPOCH;
  }

  async function ensureParallelHistoryLoaded() {
    if (typeof cachedHistParalelo !== 'undefined' && Array.isArray(cachedHistParalelo) && cachedHistParalelo.length > 0) {
      return cachedHistParalelo;
    }
    if (histParaleloPromise) return histParaleloPromise;
    histParaleloPromise = (async () => {
      try {
        const rAll = await fetch('https://ve.dolarapi.com/v1/historicos/dolares/paralelo');
        if (rAll.ok) {
          const arr = await rAll.json();
          if (Array.isArray(arr)) {
            const clean = arr
              .filter((x) => x && x.fecha && num(x.promedio || x.venta || x.compra, 0) > 0)
              .map((x) => ({ fecha: String(x.fecha).slice(0, 10), valor: num(x.promedio || x.venta || x.compra, 0) }))
              .sort((a, b) => a.fecha.localeCompare(b.fecha));
            if (typeof cachedHistParalelo !== 'undefined') cachedHistParalelo = clean;
            try { localStorage.setItem('bvc_hist_paralelo_cache', JSON.stringify(clean)); } catch (e) {}
            return clean;
          }
        }
      } catch (e) {}
      return null;
    })();
    const res = await histParaleloPromise;
    histParaleloPromise = null;
    return res;
  }

  async function fetchHistoricalParallelRate(dateStr) {
    if (!dateStr) return null;
    const todayStr = typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10);
    if (dateStr >= todayStr) return num(state && state.macro && state.macro.parallel, 0) || null;

    const [yyyy, mm, dd] = dateStr.split('-');
    try {
      const r = await fetch(`https://ve.dolarapi.com/v1/historicos/dolares/paralelo/${yyyy}/${mm}/${dd}`);
      if (r.ok) {
        const d = await r.json();
        const v = num(d && (d.promedio || d.venta || d.compra), 0);
        if (v > 0) return v;
      }
    } catch (e) {}

    try {
      const arr = await ensureParallelHistoryLoaded();
      if (Array.isArray(arr) && arr.length > 0) {
        let best = null;
        for (const row of arr) {
          const f = String(row.fecha).slice(0, 10);
          if (f <= dateStr) best = row;
          else break;
        }
        if (best) return num(best.valor || best.promedio || best.venta || best.compra, 0);
      }
    } catch (e) {}

    try {
      const rOf = await fetch(`https://ve.dolarapi.com/v1/historicos/dolares/oficial/${yyyy}/${mm}/${dd}`);
      if (rOf.ok) {
        const d = await rOf.json();
        const v = num(d && (d.promedio || d.venta || d.compra), 0);
        if (v > 0) return v;
      }
    } catch (e) {}
    return null;
  }

  async function fetchHistoricalBcvRate(dateStr) {
    if (!dateStr) return null;
    const todayStr = typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10);
    if (dateStr >= todayStr) return num(state && state.macro && state.macro.bcv, 0) || null;

    const [yyyy, mm, dd] = dateStr.split('-');
    try {
      const r = await fetch(`https://ve.dolarapi.com/v1/historicos/dolares/oficial/${yyyy}/${mm}/${dd}`);
      if (r.ok) {
        const d = await r.json();
        const v = num(d && (d.promedio || d.venta || d.compra), 0);
        if (v > 0) return v;
      }
    } catch (e) {}

    try {
      if (typeof cachedHistBcv !== 'undefined' && !Array.isArray(cachedHistBcv)) {
        const rAll = await fetch('https://ve.dolarapi.com/v1/historicos/dolares/oficial');
        if (rAll.ok) {
          const arr = await rAll.json();
          if (Array.isArray(arr)) {
            cachedHistBcv = arr
              .filter((x) => x && x.fecha && num(x.promedio || x.venta || x.compra, 0) > 0)
              .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
          }
        }
      }
      if (typeof cachedHistBcv !== 'undefined' && Array.isArray(cachedHistBcv) && cachedHistBcv.length > 0) {
        let best = null;
        for (const row of cachedHistBcv) {
          const f = String(row.fecha).slice(0, 10);
          if (f <= dateStr) best = row;
          else break;
        }
        if (best) return num(best.promedio || best.venta || best.compra, 0);
      }
    } catch (e) {}
    return null;
  }

  function hasLiveMarketData(row) {
    if (!row || typeof row !== 'object') return false;
    return (
      !row._fallback &&
      (
        num(row.bid_price, 0) > 0 ||
        num(row.ask_price, 0) > 0 ||
        num(row.volume_bs, 0) > 0 ||
        num(row.volume_shares, 0) > 0 ||
        num(row.change_pct, 0) !== 0
      )
    );
  }

  function mergeMarketPricesWithCatalog(liveRows, previousRows) {
    const prevByTicker = new Map();
    if (Array.isArray(previousRows)) {
      previousRows.forEach((r) => {
        const tk = String((r && r.ticker) || '').toUpperCase().trim();
        if (!tk || tk === 'IBC') return;
        if (num(r && r.price_bs, 0) > 0) prevByTicker.set(tk, r);
      });
    }

    const byTicker = new Map();
    if (Array.isArray(liveRows)) {
      liveRows.forEach((r) => {
        const tk = String((r && r.ticker) || '').toUpperCase().trim();
        if (!tk || tk === 'IBC') return;
        const p = num(r && r.price_bs, 0);
        if (p <= 0) return;

        const prev = prevByTicker.get(tk);
        const merged = { ...r, ticker: tk, price_bs: p };

        if (prev && hasLiveMarketData(prev) && !hasLiveMarketData(r)) {
          if (num(merged.bid_price, 0) <= 0 && num(prev.bid_price, 0) > 0) merged.bid_price = prev.bid_price;
          if (num(merged.bid_vol, 0) <= 0 && num(prev.bid_vol, 0) > 0) merged.bid_vol = prev.bid_vol;
          if (num(merged.ask_price, 0) <= 0 && num(prev.ask_price, 0) > 0) merged.ask_price = prev.ask_price;
          if (num(merged.ask_vol, 0) <= 0 && num(prev.ask_vol, 0) > 0) merged.ask_vol = prev.ask_vol;
          if (num(merged.volume_bs, 0) <= 0 && num(prev.volume_bs, 0) > 0) merged.volume_bs = prev.volume_bs;
          if (num(merged.volume_shares, 0) <= 0 && num(prev.volume_shares, 0) > 0) merged.volume_shares = prev.volume_shares;
          if (num(merged.change_pct, 0) === 0 && num(prev.change_pct, 0) !== 0) merged.change_pct = prev.change_pct;
          if (num(merged.sma20, 0) <= 0 && num(prev.sma20, 0) > 0) merged.sma20 = prev.sma20;
          if ((!Array.isArray(merged.history_20) || merged.history_20.length === 0) && Array.isArray(prev.history_20) && prev.history_20.length > 0) {
            merged.history_20 = prev.history_20;
          }
        }
        delete merged._fallback;
        byTicker.set(tk, merged);
      });
    }

    prevByTicker.forEach((prev, tk) => {
      if (!byTicker.has(tk)) {
        byTicker.set(tk, { ...prev, ticker: tk });
      }
    });

    if (typeof KNOWN_NAMES !== 'undefined' && KNOWN_NAMES && typeof KNOWN_NAMES === 'object') {
      Object.keys(KNOWN_NAMES).forEach((rawTk) => {
        const tk = String(rawTk || '').toUpperCase().trim();
        if (!tk || tk === 'IBC' || byTicker.has(tk)) return;
        const fbPrice = (typeof FALLBACK_BVC_PRICES !== 'undefined' && FALLBACK_BVC_PRICES)
          ? num(FALLBACK_BVC_PRICES[tk], 0)
          : 0;
        if (fbPrice > 0) {
          byTicker.set(tk, {
            ticker: tk,
            price_bs: fbPrice,
            change_pct: 0,
            volume_bs: 0,
            volume_shares: 0,
            _fallback: true
          });
        }
      });
    }
    return Array.from(byTicker.values());
  }

  async function syncMarketRatesAndPrices(silent) {
    let updated = false;
    try {
      const res = await fetch('https://ve.dolarapi.com/v1/dolares');
      if (res.ok) {
        const list = await res.json();
        const oficial = Array.isArray(list) ? list.find((x) => x.fuente === 'oficial') : null;
        const paralelo = Array.isArray(list) ? list.find((x) => x.fuente === 'paralelo') : null;
        if (oficial && num(oficial.promedio, 0) > 0) { state.macro.bcv = num(oficial.promedio, 0); updated = true; }
        if (paralelo && num(paralelo.promedio, 0) > 0) { state.macro.parallel = num(paralelo.promedio, 0); updated = true; }
      }
    } catch (e) {}

    const cfg = getSbConfig();
    if (cfg.url && cfg.key) {
      try {
        let res = await fetch(`${cfg.url}/rest/v1/market_prices?select=ticker,price_bs,ibc,change_pct,volume_bs,volume_shares,bid_price,bid_vol,ask_price,ask_vol,sma20,history_20`, {
          headers: { apikey: cfg.key }
        });
        if (!res.ok) {
          res = await fetch(`${cfg.url}/rest/v1/market_prices?select=ticker,price_bs,ibc,change_pct,volume_bs,volume_shares,bid_price,bid_vol,ask_price,ask_vol`, {
            headers: { apikey: cfg.key }
          });
        }
        if (!res.ok) {
          res = await fetch(`${cfg.url}/rest/v1/market_prices?select=ticker,price_bs,ibc,change_pct,volume_bs,volume_shares`, {
            headers: { apikey: cfg.key }
          });
        }
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0) {
            const retiredTickers = (typeof window !== 'undefined' && Array.isArray(window.BVC_RETIRED_TICKERS)) ? new Set(window.BVC_RETIRED_TICKERS.map((x) => String(x).toUpperCase().trim())) : new Set(['ABC.B']);
            const liveOnly = data.filter((r) => {
              const tk = String(r.ticker || '').toUpperCase().trim();
              return tk !== 'IBC' && !retiredTickers.has(tk) && num(r.price_bs, 0) > 0;
            });
            const prevList = Array.isArray(state.marketPricesList) ? state.marketPricesList : [];
            state.marketPricesList = mergeMarketPricesWithCatalog(liveOnly, prevList);

            // Actualiza siempre sma20 e history_20 aunque price_bs sea null/0 en market_prices
            const smaByTicker = new Map();
            data.forEach((r) => {
              const tk = String((r && r.ticker) || '').toUpperCase().trim();
              if (!tk || tk === 'IBC') return;
              if (num(r.sma20, 0) > 0 || (Array.isArray(r.history_20) && r.history_20.length > 0)) {
                smaByTicker.set(tk, {
                  sma20: num(r.sma20, 0),
                  history_20: Array.isArray(r.history_20) ? r.history_20 : null
                });
              }
            });
            if (smaByTicker.size > 0 && Array.isArray(state.marketPricesList)) {
              state.marketPricesList = state.marketPricesList.map((row) => {
                const tk = String((row && row.ticker) || '').toUpperCase().trim();
                const fresh = smaByTicker.get(tk);
                if (!fresh) return row;
                const next = { ...row };
                if (fresh.sma20 > 0) next.sma20 = fresh.sma20;
                if (fresh.history_20 && fresh.history_20.length > 0) next.history_20 = fresh.history_20;
                return next;
              });
            }

            data.forEach((row) => {
              if (row.ticker === 'IBC' && num(row.ibc, 0) >= 1000) {
                state.macro.ibc = num(row.ibc, 0);
                const todaySnap = typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10);
                const liveBsSnap = typeof computePortfolio === 'function' ? computePortfolio().totalCurrentBs : 0;
                state.snapshots = (state.snapshots || []).filter((s) => s.date !== todaySnap);
                state.snapshots.push({ date: todaySnap, ibc: num(row.ibc, 0), portfolioBs: liveBsSnap });
                updated = true;
              } else {
                const h = (state.holdings || []).find((x) => x.ticker === row.ticker);
                if (h && num(row.price_bs, 0) > 0) {
                  h.currentPrice = num(row.price_bs, 0);
                  updated = true;
                }
              }
            });
            updated = true;
          }
        }
      } catch (e) {}
    }

    if (Array.isArray(state.marketPricesList) && state.marketPricesList.length > 0) {
      if (!state.priceHistory || typeof state.priceHistory !== 'object') state.priceHistory = {};
      const tStr = typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10);
      state.marketPricesList.forEach((row) => {
        const tk = String(row.ticker || '').toUpperCase().trim();
        const p = num(row.price_bs, 0);
        if (!tk || p <= 0) return;
        if (!Array.isArray(state.priceHistory[tk])) state.priceHistory[tk] = [];
        const arr = state.priceHistory[tk];
        const idx = arr.findIndex((x) => x.d === tStr);
        if (idx >= 0) arr[idx].p = p;
        else arr.push({ d: tStr, p });
        if (arr.length > 20) state.priceHistory[tk] = arr.slice(-20);
      });
    }

    if (updated) {
      if (typeof saveState === 'function') saveState();
      if (typeof renderAll === 'function') renderAll();
      if (!silent && typeof showToast === 'function') showToast('Tasas y precios de mercado sincronizados.');
    } else if (!silent && typeof showToast === 'function') {
      showToast('No se pudieron obtener datos nuevos en este momento.', 'error');
    }
  }

  async function loadBvcNews(silent) {
    const listEl = document.getElementById('news-list');
    if (!listEl) return;
    const cfg = getSbConfig();
    if (!cfg.url || !cfg.key) {
      listEl.innerHTML = '<p class="py-4 text-center text-slate-400">Conecta Supabase para cargar noticias automáticas.</p>';
      return;
    }
    try {
      let res = await fetch(`${cfg.url}/rest/v1/bvc_news?select=title,summary,url,published_at&order=published_at.desc&limit=15`, {
        headers: { apikey: cfg.key }
      });
      if (!res.ok) {
        res = await fetch(`${cfg.url}/rest/v1/bvc_news?select=title,url,published_at&order=published_at.desc&limit=15`, {
          headers: { apikey: cfg.key }
        });
      }
      if (res.ok) {
        const rawItems = await res.json();
        const navNoise = /^(mercado de valores|productos y servicios|inicio|hechos de inter[eé]s|ver todas|noticias|resumen|contacto|quienes somos|casas de bolsa|diario de la bolsa|descargas|emisoras|miembros|bolet[ií]n)$/i;
        const items = Array.isArray(rawItems)
          ? rawItems.filter((x) => x && x.title && !navNoise.test(x.title.trim()) && x.title.trim().length > 16)
          : [];
        const fmtNewsDate = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');
        const detectTag = (t) => {
          const u = String(t || '').toUpperCase();
          if (/DIVIDEND/.test(u)) return ['Dividendo', 'bg-emerald-500/15 text-[#10B981]'];
          if (/ASAMBLEA|CONVOCATORIA/.test(u)) return ['Asamblea', 'bg-amber-500/15 text-amber-300'];
          if (/AUMENTO|CIRCULACI[ÓO]N|OFERTA P[ÚU]BLICA/.test(u)) return ['Capital / Acciones', 'bg-sky-500/15 text-sky-300'];
          if (/ESTADOS FINANCIEROS|TRIMESTRE|SEMESTRE|AUDITAD/.test(u)) return ['Estados Financieros', 'bg-indigo-500/15 text-indigo-300'];
          return ['Hecho de Interés', 'bg-slate-800 text-slate-300'];
        };
        if (items.length > 0) {
          listEl.innerHTML = items.map((n, idx) => {
            const [tagLabel, tagCls] = detectTag(n.title);
            const summaryHtml = n.summary
              ? `<p class="text-[11px] leading-relaxed text-slate-300">${n.summary}</p>`
              : '<p class="text-[11px] italic text-slate-400">Toca el enlace inferior para consultar el comunicado completo en el portal oficial de la BVC.</p>';
            return `
              <details ${idx === 0 ? 'open' : ''} class="group rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 transition hover:border-[#2563EB]/40">
                <summary class="cursor-pointer list-none space-y-1.5">
                  <div class="flex items-center justify-between gap-2">
                    <span class="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${tagCls}">${tagLabel}</span>
                    <span class="shrink-0 text-[10px] text-slate-400">${fmtNewsDate(n.published_at)}</span>
                  </div>
                  <div class="flex items-start justify-between gap-2">
                    <span class="font-bold text-white text-xs leading-snug">${n.title}</span>
                    <span class="shrink-0 text-[10px] font-bold text-[#60A5FA] group-open:hidden">Ver resumen ▾</span>
                    <span class="shrink-0 text-[10px] font-bold text-slate-400 hidden group-open:inline">Ocultar ▴</span>
                  </div>
                </summary>
                <div class="mt-2.5 space-y-2 border-t border-slate-800/80 pt-2.5">
                  ${summaryHtml}
                  <a href="${n.url || 'https://www.bolsadecaracas.com/noticias/home/notificaciones-de-empresas-emisoras/'}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-[11px] font-bold text-[#60A5FA] hover:underline">
                    Leer comunicado completo ↗
                  </a>
                </div>
              </details>
            `;
          }).join('');
          if (!silent && typeof showToast === 'function') showToast('Noticias BVC actualizadas.');
          return;
        }
      }
    } catch (e) {}
    listEl.innerHTML = '<p class="py-4 text-center text-slate-400">No hay comunicados recientes disponibles por ahora.</p>';
  }

  async function refreshSbSession() {
    const cfg = getSbConfig();
    if (!cfg.url || !cfg.key || !sbRefreshToken) return false;
    try {
      const res = await fetch(`${cfg.url}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: { apikey: cfg.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: sbRefreshToken })
      });
      if (!res.ok) return false;
      const data = await res.json();
      if (data && data.access_token) {
        sbToken = data.access_token;
        sbRefreshToken = data.refresh_token || sbRefreshToken;
        sbUser = data.user || sbUser;
        if (typeof sbAuthWarned !== 'undefined') sbAuthWarned = false;
        try {
          localStorage.setItem(SB_SESSION_KEY, JSON.stringify({ user: sbUser, access_token: sbToken, refresh_token: sbRefreshToken }));
        } catch (e) {}
        return true;
      }
    } catch (e) {}
    return false;
  }

  async function pushToCloud(force) {
    const cfg = getSbConfig();
    if (!cfg.url || !cfg.key || !sbUser || !sbToken) return;
    const hasNotes = state.calendarNotes && Object.keys(state.calendarNotes).length > 0;
    if (!force && !hasNotes && (!state.holdings || state.holdings.length === 0) && (!state.trades || state.trades.length === 0)) return;
    const doPost = () => fetch(`${cfg.url}/rest/v1/portfolios?on_conflict=user_id`, {
      method: 'POST',
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${sbToken}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates'
      },
      body: JSON.stringify({
        user_id: sbUser.id,
        data: state,
        updated_at: new Date().toISOString()
      })
    });
    try {
      let res = await doPost();
      if (res.status === 401) {
        const refreshed = await refreshSbSession();
        if (refreshed) res = await doPost();
        else if (typeof sbAuthWarned !== 'undefined' && !sbAuthWarned) {
          sbAuthWarned = true;
          if (typeof showToast === 'function') {
            showToast('Tu sesión en la nube expiró. Haz clic en tu usuario y vuelve a iniciar sesión para sincronizar.', 'error');
          }
        }
      }
      if (!res.ok && force && typeof showToast === 'function') {
        showToast('No se pudo guardar el cambio en la nube (revisa tu sesión).', 'error');
      }
    } catch (e) {
      if (force && typeof showToast === 'function') {
        showToast('Error de conexión al subir datos a la nube.', 'error');
      }
    }
  }

  async function pullFromCloud(silent) {
    const cfg = getSbConfig();
    if (!cfg.url || !cfg.key || !sbUser || !sbToken) return;
    const doGet = () => fetch(`${cfg.url}/rest/v1/portfolios?user_id=eq.${encodeURIComponent(sbUser.id)}&select=data`, {
      headers: { apikey: cfg.key, Authorization: `Bearer ${sbToken}` }
    });
    try {
      let res = await doGet();
      if (res.status === 401) {
        const refreshed = await refreshSbSession();
        if (refreshed) res = await doGet();
        else if (typeof sbAuthWarned !== 'undefined' && !sbAuthWarned) {
          sbAuthWarned = true;
          if (typeof showToast === 'function') {
            showToast('Tu sesión en la nube expiró. Vuelve a iniciar sesión para sincronizar entre dispositivos.', 'error');
          }
        }
      }
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows) && rows[0] && rows[0].data && rows[0].data.macro) {
          const localCalNotes = (state && state.calendarNotes && typeof state.calendarNotes === 'object') ? { ...state.calendarNotes } : {};
          const localCalTs = num(state && state.calendarUpdatedAt, 0);
          const localMarketList = (state && Array.isArray(state.marketPricesList)) ? [...state.marketPricesList] : [];
          const cloudData = rows[0].data;
          const cloudCalNotes = (cloudData.calendarNotes && typeof cloudData.calendarNotes === 'object') ? { ...cloudData.calendarNotes } : {};
          const cloudCalTs = num(cloudData.calendarUpdatedAt, 0);
          const cloudMarketList = Array.isArray(cloudData.marketPricesList) ? cloudData.marketPricesList : [];

          state = cloudData;
          applySimResetIfNeeded(state);

          const localLive = localMarketList.filter(hasLiveMarketData);
          const cloudLive = cloudMarketList.filter(hasLiveMarketData);
          const baseLive = localLive.length >= cloudLive.length ? localLive : cloudLive;
          const prevFallback = localLive.length >= cloudLive.length ? cloudMarketList : localMarketList;
          state.marketPricesList = mergeMarketPricesWithCatalog(baseLive, prevFallback);

          let needPushNewerLocalCal = false;

          if (localCalTs > 0 && cloudCalTs > 0) {
            if (localCalTs > cloudCalTs) {
              state.calendarNotes = localCalNotes;
              state.calendarUpdatedAt = localCalTs;
              needPushNewerLocalCal = true;
            } else {
              state.calendarNotes = cloudCalNotes;
              state.calendarUpdatedAt = cloudCalTs;
            }
          } else if (localCalTs > 0 && cloudCalTs === 0) {
            state.calendarNotes = localCalNotes;
            state.calendarUpdatedAt = localCalTs;
            needPushNewerLocalCal = true;
          } else {
            state.calendarNotes = cloudCalNotes;
            if (cloudCalTs > 0) state.calendarUpdatedAt = cloudCalTs;
          }

          if (needPushNewerLocalCal) await pushToCloud(true);
          if (Array.isArray(state.trades) && state.trades.length > 0 && typeof recomputeHoldingsFromTrades === 'function') {
            recomputeHoldingsFromTrades();
          }
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
          if (typeof renderAll === 'function') renderAll();
          if (typeof renderSidebarCalendar === 'function') renderSidebarCalendar();
          if (typeof renderTodayCalendarBanner === 'function') renderTodayCalendarBanner();
          if (!silent && typeof showToast === 'function') showToast('Cartera y calendario sincronizados con la nube.');
        }
      }
    } catch (e) {}
  }

  function subscribePortfolioRealtime() {
    const cfg = getSbConfig();
    if (!cfg.url || !cfg.key || !sbUser || !sbUser.id || !sbToken) return;
    if (!window.supabase || typeof window.supabase.createClient !== 'function') return;
    if (typeof _sbPortfolioChannel !== 'undefined' && _sbPortfolioChannel && _sbRealtimeUserId === sbUser.id) return;

    try {
      if (typeof _sbPortfolioChannel !== 'undefined' && _sbPortfolioChannel && _sbRealtimeClient) {
        _sbRealtimeClient.removeChannel(_sbPortfolioChannel);
        _sbPortfolioChannel = null;
      }
      _sbRealtimeClient = window.supabase.createClient(cfg.url, cfg.key, {
        global: { headers: { Authorization: `Bearer ${sbToken}` } },
        realtime: { params: { eventsPerSecond: 10 } }
      });
      if (_sbRealtimeClient.realtime && typeof _sbRealtimeClient.realtime.setAuth === 'function') {
        _sbRealtimeClient.realtime.setAuth(sbToken);
      }
      _sbRealtimeUserId = sbUser.id;
      _sbPortfolioChannel = _sbRealtimeClient
        .channel(`portfolios-sync-${sbUser.id}`)
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'portfolios',
          filter: `user_id=eq.${sbUser.id}`
        }, async () => {
          if (typeof isUserActivelyEditing === 'function' && isUserActivelyEditing()) return;
          await pullFromCloud(true);
        })
        .subscribe();
    } catch (e) {}
  }

  function initSupabase() {
    const cfg = getSbConfig();
    const urlEl = document.getElementById('sb-url');
    const keyEl = document.getElementById('sb-key');
    if (urlEl) urlEl.value = cfg.url || '';
    if (keyEl) keyEl.value = cfg.key || '';
    sbClient = Boolean(cfg.url && cfg.key);
    try {
      if (window.location.hash && window.location.hash.includes('access_token=')) {
        const hashParams = new URLSearchParams(window.location.hash.slice(1));
        const hType = hashParams.get('type');
        const hToken = hashParams.get('access_token');
        const hRefresh = hashParams.get('refresh_token');
        if (hType === 'recovery' && hToken) {
          window._sbRecoveryToken = hToken;
          window._sbRecoveryRefresh = hRefresh || null;
          try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) {}
          if (typeof openRecoveryModeUI === 'function') {
            setTimeout(() => openRecoveryModeUI(), 150);
          }
        } else if (hToken && cfg.url && cfg.key) {
          // Callback de confirmacion de correo (type=signup / email / magiclink) u OAuth
          try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) {}
          (async () => {
            try {
              const uRes = await fetch(`${cfg.url}/auth/v1/user`, {
                method: 'GET',
                headers: { apikey: cfg.key, Authorization: `Bearer ${hToken}` }
              });
              if (!uRes.ok) return;
              const uObj = await uRes.json().catch(() => null);
              if (!uObj || !uObj.id) return;
              sbUser = uObj;
              sbToken = hToken;
              sbRefreshToken = hRefresh || null;
              try {
                localStorage.setItem(SB_SESSION_KEY, JSON.stringify({
                  user: sbUser,
                  access_token: sbToken,
                  refresh_token: sbRefreshToken
                }));
              } catch (_) {}
              if (typeof updateAuthUI === 'function') updateAuthUI();
              const authModal = document.getElementById('auth-modal');
              if (authModal) { authModal.classList.add('hidden'); authModal.classList.remove('flex'); }
              subscribePortfolioRealtime();
              await pullFromCloud(true).catch(() => {});
              await syncMarketRatesAndPrices(true).catch(() => {});
              if (typeof loadUserSubscription === 'function') await loadUserSubscription().catch(() => {});
              if (typeof renderAll === 'function') renderAll();
              if (hType === 'signup') {
                const notifiedKey = 'pbvc_tg_notified_' + uObj.id;
                let alreadyNotified = false;
                try { alreadyNotified = localStorage.getItem(notifiedKey) === '1'; } catch (_) {}
                if (!alreadyNotified) {
                  try { localStorage.setItem(notifiedKey, '1'); } catch (_) {}
                  const meta = uObj.user_metadata || {};
                  fetch(`${cfg.url}/functions/v1/telegram`, {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      apikey: cfg.key,
                      Authorization: `Bearer ${hToken}`
                    },
                    body: JSON.stringify({
                      type: 'new_user',
                      email: uObj.email || '',
                      username: meta.username || (uObj.email || '').split('@')[0],
                      referred_by: meta.referred_by || null,
                      version: typeof CURRENT_APP_VER !== 'undefined' ? CURRENT_APP_VER : 'v1.9.9'
                    })
                  }).catch(() => {});
                }
                if (typeof showToast === 'function') showToast('¡Correo confirmado! Bienvenido a PORTAFOLIO.BVC.');
              } else if (typeof showToast === 'function') {
                showToast('Sesión iniciada correctamente.');
              }
            } catch (_) {}
          })();
        }
      }
    } catch (e) {}

    syncMarketRatesAndPrices(true);

    try {
      const sess = JSON.parse(localStorage.getItem(SB_SESSION_KEY) || 'null');
      if (sess && sess.user && sess.access_token) {
        sbUser = sess.user;
        sbToken = sess.access_token;
        sbRefreshToken = sess.refresh_token || null;
        if (typeof updateAuthUI === 'function') updateAuthUI();
        (async () => {
          if (sbRefreshToken) await refreshSbSession();
          subscribePortfolioRealtime();
          await pullFromCloud(true);
          await syncMarketRatesAndPrices(true);
          if (typeof loadUserSubscription === 'function') await loadUserSubscription();
        })();
      }
    } catch (e) {}
  }

  window.setAuthInlineMsg = setAuthInlineMsg;
  window.getSbConfig = getSbConfig;
  window.ensureParallelHistoryLoaded = ensureParallelHistoryLoaded;
  window.fetchHistoricalParallelRate = fetchHistoricalParallelRate;
  window.fetchHistoricalBcvRate = fetchHistoricalBcvRate;
  window.syncMarketRatesAndPrices = syncMarketRatesAndPrices;
  window.loadBvcNews = loadBvcNews;
  window.refreshSbSession = refreshSbSession;
  window.pushToCloud = pushToCloud;
  window.pullFromCloud = pullFromCloud;
  window.subscribePortfolioRealtime = subscribePortfolioRealtime;
  window.initSupabase = initSupabase;
})();
