// ==========================================
// 4. CIERRE DEL DÍA BVC, SMA20, FICHA EN VIVO Y EXPORTACIÓN PNG
// ==========================================
      var onlyFavoritesFilter = false;
      var activeStockDetailTicker = null;

      function isFavTicker(tk) {
        return Array.isArray(state.favorites) && state.favorites.includes(String(tk || '').toUpperCase());
      }

      function toggleFavTicker(tk) {
        const clean = String(tk || '').toUpperCase().trim();
        if (!clean) return;
        if (!Array.isArray(state.favorites)) state.favorites = [];
        if (state.favorites.includes(clean)) {
          state.favorites = state.favorites.filter(x => x !== clean);
          showToast(`${clean} quitada de favoritos.`);
        } else {
          state.favorites.push(clean);
          showToast(`★ ${clean} agregada a favoritos.`);
        }
        saveState();
        renderCierreBvc();
        if (activeStockDetailTicker === clean) openStockDetailModal(clean);
      }

      function getTickerSmaInfo(ticker, currentPrice) {
        const sbRow = (state.marketPricesList || []).find(r => r.ticker === ticker);
        const sbHist = (sbRow && Array.isArray(sbRow.history_20)) ? sbRow.history_20 : [];
        if (sbRow && Number(sbRow.sma20) > 0) {
          return { n: sbHist.length >= 20 ? 20 : (sbHist.length || 20), sma: Number(sbRow.sma20), hist: sbHist };
        }
        if (sbHist.length > 0) {
          const win = sbHist.slice(-20);
          const sma = win.reduce((a, b) => a + Number(b.close || b.p || 0), 0) / win.length;
          return { n: win.length, sma, hist: win };
        }
        const hist = (state.priceHistory && Array.isArray(state.priceHistory[ticker])) ? state.priceHistory[ticker] : [];
        const win = hist.slice(-20);
        const n = win.length || 1;
        const sma = win.length > 0
          ? (win.reduce((a, b) => a + Number(b.p || 0), 0) / win.length)
          : Number(currentPrice || 0);
        return { n, sma, hist: win.map(x => ({ date: x.d, close: x.p })) };
      }

      function openStockDetailModal(ticker) {
        const tk = String(ticker || '').toUpperCase().trim();
        const rows = getNormalizedMarketRows();
        const r = rows.find(x => x.ticker === tk);
        if (!r) return;
        activeStockDetailTicker = tk;

        const m = document.getElementById('stock-detail-modal');
        if (!m) return;

        const bcv = Math.max(1, Number(state.macro.bcv || 1));
        const par = Math.max(1, Number(state.macro.parallel || 1));
        const fav = isFavTicker(tk);

        document.getElementById('sd-logo').innerHTML = getCompanyLogoHtml(tk);
        document.getElementById('sd-ticker').textContent = tk;
        document.getElementById('sd-name').textContent = KNOWN_NAMES[tk] || tk;
        document.getElementById('sd-sector').textContent = (TICKER_SECTORS[tk] || 'Otros');

        const favBtn = document.getElementById('sd-fav-btn');
        if (favBtn) {
          favBtn.textContent = fav ? '★ En Favoritos' : '☆ Favorito';
          favBtn.className = fav
            ? 'rounded-lg border border-amber-400 bg-amber-500/20 px-2.5 py-0.5 text-xs font-bold text-amber-300'
            : 'rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-xs font-bold text-slate-400 hover:border-amber-400';
        }

        document.getElementById('sd-price-bs').textContent = `Bs. ${fmtNum(r.price_bs, 2)}`;
        const chgEl = document.getElementById('sd-chg-pct');
        chgEl.textContent = `${r.change_pct > 0 ? '+' : ''}${fmtNum(r.change_pct, 2)}%`;
        chgEl.className = `text-sm font-extrabold ${r.change_pct > 0 ? 'text-[#10B981]' : (r.change_pct < 0 ? 'text-rose-400' : 'text-sky-300')}`;
        document.getElementById('sd-price-par').textContent = `Par: $${fmtNum(r.price_bs / par, 2)}`;
        document.getElementById('sd-price-bcv').textContent = `BCV: $${fmtNum(r.price_bs / bcv, 2)}`;

        document.getElementById('sd-bid').textContent = r.bid_price > 0 ? `Bs. ${fmtNum(r.bid_price, 2)}` : '—';
        document.getElementById('sd-bid-vol').textContent = r.bid_vol > 0 ? `Vol: ${fmtNum(r.bid_vol, 0)} tít.` : 'Sin punta';
        document.getElementById('sd-ask').textContent = r.ask_price > 0 ? `Bs. ${fmtNum(r.ask_price, 2)}` : '—';
        document.getElementById('sd-ask-vol').textContent = r.ask_vol > 0 ? `Vol: ${fmtNum(r.ask_vol, 0)} tít.` : 'Sin punta';

        const sp = getSpreadInfo(r.bid_price, r.ask_price);
        document.getElementById('sd-spread').textContent = sp ? `${fmtNum(sp.pct, 2)}%` : '—';
        document.getElementById('sd-spread-lbl').textContent = sp ? sp.label : 'Sin puntas completas';

        const { n, sma, hist } = getTickerSmaInfo(tk, r.price_bs);
        document.getElementById('sd-sma-title').textContent = `SMA${n}`;
        document.getElementById('sd-sma-val').textContent = `Bs. ${fmtNum(sma, 2)}`;
        const diffSma = sma > 0 ? (((r.price_bs - sma) / sma) * 100) : 0;
        document.getElementById('sd-sma-diff').textContent = `${diffSma >= 0 ? '+' : ''}${fmtNum(diffSma, 2)}% (${diffSma >= 0 ? 'Sobre SMA' : 'Bajo SMA'})`;

        document.getElementById('sd-vol-bs').textContent = `Bs. ${fmtNum(r.volume_bs, 2)}`;
        document.getElementById('sd-vol-sh').textContent = `${fmtNum(r.volume_shares, 0)} títulos`;

        const port = computePortfolio();
        const pos = port.rows.find(x => x.ticker === tk);
        if (pos) {
          document.getElementById('sd-pos-val').textContent = `${pos.shares} tít. ($${fmtNum(pos.valUsdParallel, 2)})`;
          document.getElementById('sd-pos-sub').textContent = `Retorno: ${pos.returnPct >= 0 ? '+' : ''}${fmtNum(pos.returnPct, 2)}% · Peso ${fmtNum(pos.weightPct, 1)}%`;
        } else {
          document.getElementById('sd-pos-val').textContent = 'Sin posición';
          document.getElementById('sd-pos-sub').textContent = 'No tienes títulos aún';
        }

        const cHist = (hist && hist.length > 0) ? hist : [{ date: getLocalTodayStr(), close: r.price_bs }];
        document.getElementById('sd-chart-sub').textContent = `${cHist.length} cierres registrados`;
        const ctxSd = document.getElementById('chart-stock-detail');
        if (ctxSd) {
          if (charts.stockDetail) charts.stockDetail.destroy();
          const sdLabels = cHist.map(x => String(x.date || x.d || '').slice(5));
          const sdPrices = cHist.map(x => Number(x.close || x.p || r.price_bs));
          const sdSmaArr = cHist.map(() => Number(sma.toFixed(2)));
          charts.stockDetail = new Chart(ctxSd, {
            type: 'line',
            data: {
              labels: sdLabels,
              datasets: [
                { label: 'Precio (Bs.)', data: sdPrices, borderColor: '#10B981', backgroundColor: 'rgba(16,185,129,0.12)', fill: true, tension: 0.25, borderWidth: 2, pointRadius: 2.5 },
                { label: `SMA${n}`, data: sdSmaArr, borderColor: '#38BDF8', borderDash: [5, 4], backgroundColor: 'transparent', borderWidth: 1.75, pointRadius: 0 }
              ]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              plugins: { legend: { labels: { boxWidth: 12, color: isLightTheme() ? '#1E293B' : '#CBD5E1', font: { size: 10 } } } },
              scales: {
                x: { ticks: { maxTicksLimit: 7, color: isLightTheme() ? '#475569' : '#94A3B8', font: { size: 10 } }, grid: { display: false } },
                y: { ticks: { color: isLightTheme() ? '#475569' : '#94A3B8', font: { size: 10 }, callback: v => 'Bs. ' + fmtNum(v, 0) }, grid: { color: 'rgba(148,163,184,0.08)' } }
              }
            }
          });
        }

        m.classList.remove('hidden');
        m.classList.add('flex');
      }

      function renderCierreBvc() {
        const tbody = document.getElementById('cierre-tbody');
        if (!tbody) return;
        const rows = getNormalizedMarketRows();
        const bcv = Math.max(1, Number(state.macro.bcv || 1));
        const parallel = Math.max(1, Number(state.macro.parallel || 1));
        const todayStr = getLocalTodayStr();

        const sub = document.getElementById('cierre-subtitle');
        if (sub) sub.textContent = `Jornada del ${todayStr} · Tasa BCV ${fmtNum(bcv, 4)} · Paralelo ${fmtNum(parallel, 2)} · Valores en bolívares`;

        const upRows = rows.filter(r => r.change_pct > 0.004);
        const downRows = rows.filter(r => r.change_pct < -0.004);
        const flatRows = rows.filter(r => Math.abs(r.change_pct) <= 0.004);
        const totalVolBs = rows.reduce((acc, r) => acc + Number(r.volume_bs || 0), 0);
        const totalShares = rows.reduce((acc, r) => acc + Number(r.volume_shares || 0), 0);

        const ibcEl = document.getElementById('cierre-ibc');
        const upEl = document.getElementById('cierre-up-count');
        const downEl = document.getElementById('cierre-down-count');
        const flatEl = document.getElementById('cierre-flat-count');
        const volBsEl = document.getElementById('cierre-vol-bs');
        const volUsdEl = document.getElementById('cierre-vol-usd');

        if (ibcEl) ibcEl.textContent = fmtNum(Number(state.macro.ibc || 0), 2);
        if (upEl) upEl.textContent = String(upRows.length);
        if (downEl) downEl.textContent = String(downRows.length);
        if (flatEl) flatEl.textContent = String(flatRows.length);
        const volShEl = document.getElementById('cierre-vol-shares');
        if (volShEl) volShEl.textContent = fmtNum(totalShares, 0);
        if (volBsEl) volBsEl.textContent = `Bs. ${fmtNum(totalVolBs, 2)}`;
        if (volUsdEl) volUsdEl.textContent = `BCV: $${fmtNum(totalVolBs / bcv, 2)} · Par: $${fmtNum(totalVolBs / parallel, 2)}`;

        const renderTop3 = (elId, items, isVol) => {
          const el = document.getElementById(elId);
          if (!el) return;
          if (items.length === 0) {
            el.innerHTML = '<p class="text-slate-500">Sin movimientos registrados.</p>';
            return;
          }
          el.innerHTML = items.map((r, i) => {
            const name = KNOWN_NAMES[r.ticker] || r.ticker;
            const chgCls = r.change_pct > 0 ? 'text-[#10B981]' : (r.change_pct < 0 ? 'text-rose-400' : 'text-slate-400');
            const right = isVol
              ? `<span class="font-bold text-white">Bs. ${fmtNum(r.volume_bs, 2)}</span>`
              : `<span class="font-bold ${chgCls}">${r.change_pct > 0 ? '+' : ''}${fmtNum(r.change_pct, 2)}%</span>`;
            return `
              <div class="rounded-lg bg-slate-950/60 px-2.5 py-1.5">
                <div class="truncate text-[10px] text-slate-400">${name}</div>
                <div class="mt-0.5 flex items-center justify-between gap-2">
                  <span><strong class="text-white">${i + 1}. ${r.ticker}</strong> <span class="text-slate-400">Bs. ${fmtNum(r.price_bs, 2)}</span></span>
                  ${right}
                </div>
              </div>`;
          }).join('');
        };

        renderTop3('cierre-top-up', [...upRows].sort((a, b) => b.change_pct - a.change_pct).slice(0, 3), false);
        renderTop3('cierre-top-down', [...downRows].sort((a, b) => a.change_pct - b.change_pct).slice(0, 3), false);
        renderTop3('cierre-top-vol', [...rows].filter(r => r.volume_bs > 0).sort((a, b) => b.volume_bs - a.volume_bs).slice(0, 3), true);

        const hmGrid = document.getElementById('cierre-heatmap-grid');
        if (hmGrid && !isProActive()) {
          hmGrid.innerHTML = '<div class="col-span-full py-12 text-center text-xs text-slate-500">Contenido PRO</div>';
        } else if (hmGrid) {
          const hmSorted = [...rows].sort((a, b) => b.change_pct - a.change_pct);
          const light = isLightTheme();
          hmGrid.innerHTML = hmSorted.map(r => {
            const chg = r.change_pct;
            const mag = Math.min(1, Math.abs(chg) / 10);
            const alpha = (0.16 + mag * 0.68).toFixed(2);
            let bg, border, txtCls;
            if (chg > 0.004) {
              bg = `rgba(16, 185, 129, ${alpha})`;
              border = 'rgba(16, 185, 129, 0.55)';
              txtCls = light && mag < 0.35 ? 'text-[#059669]' : 'text-white';
            } else if (chg < -0.004) {
              bg = `rgba(239, 68, 68, ${alpha})`;
              border = 'rgba(239, 68, 68, 0.55)';
              txtCls = light && mag < 0.35 ? 'text-[#DC2626]' : 'text-white';
            } else {
              bg = light ? '#E2E8F0' : 'rgba(100, 116, 139, 0.22)';
              border = light ? '#CBD5E1' : 'rgba(148, 163, 184, 0.30)';
              txtCls = light ? 'text-slate-700' : 'text-slate-300';
            }
            return `
              <div style="background:${bg};border:1px solid ${border};" class="flex flex-col items-center justify-center rounded px-2 py-2.5 text-center">
                ${getCompanyLogoHtml(r.ticker)}
                <div class="mt-1.5 text-[11px] font-bold ${txtCls}">${r.ticker}</div>
                <div class="font-mono-num text-[11px] font-bold ${txtCls}">${chg > 0 ? '+' : ''}${fmtNum(chg, 2)}%</div>
              </div>`;
          }).join('');
        }

        const normTxt = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
        const q = normTxt(document.getElementById('cierre-search')?.value || '');
        const favCount = Array.isArray(state.favorites) ? state.favorites.length : 0;
        const favBtn = document.getElementById('btn-cierre-fav-filter');
        if (favBtn) {
          favBtn.textContent = `★ Favoritos (${favCount})`;
          favBtn.className = onlyFavoritesFilter
            ? 'rounded-lg border border-amber-400 bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-300'
            : 'rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:border-amber-400';
        }

        const sorted = [...rows]
          .filter(r => (!onlyFavoritesFilter || isFavTicker(r.ticker)) && (!q || normTxt(r.ticker).includes(q) || normTxt(KNOWN_NAMES[r.ticker] || '').includes(q)))
          .sort((a, b) => (b.volume_bs - a.volume_bs) || (b.price_bs - a.price_bs));

        const quickResEl = document.getElementById('cierre-search-results');
        if (quickResEl) {
          if (!q) {
            quickResEl.classList.add('hidden');
            quickResEl.innerHTML = '';
          } else {
            quickResEl.classList.remove('hidden');
            if (sorted.length === 0) {
              quickResEl.innerHTML = '<div class="text-xs text-slate-400">No se encontraron empresas para esa búsqueda.</div>';
            } else {
              quickResEl.innerHTML = `<div class="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-300"><span>Resultados (${sorted.length})</span><button type="button" onclick="document.getElementById('cierre-table-card')?.scrollIntoView({behavior:'smooth'})" class="text-[#60A5FA] hover:underline">Ver en tabla ↓</button></div>` +
                sorted.slice(0, 5).map(r => {
                  const chg = r.change_pct;
                  const chgCls = chg > 0 ? 'text-[#10B981]' : (chg < 0 ? 'text-rose-400' : 'text-sky-300');
                  const sp = getSpreadInfo(r.bid_price, r.ask_price);
                  return `<div data-detail-ticker="${r.ticker}" class="cursor-pointer flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-2 text-xs hover:border-[#2563EB]/50">
                    <div class="flex items-center gap-2 min-w-0">${getCompanyLogoHtml(r.ticker)}<span class="font-extrabold text-white">${r.ticker}</span><span class="truncate text-[11px] text-slate-400">${KNOWN_NAMES[r.ticker] || r.ticker}</span></div>
                    <div class="flex flex-wrap items-center gap-2.5 text-[11px]">
                      <span class="font-bold text-white">Bs. ${fmtNum(r.price_bs, 2)}</span>
                      <span class="font-bold ${chgCls}">${chg > 0 ? '+' : ''}${fmtNum(chg, 2)}%</span>
                      ${r.bid_price > 0 ? `<span class="text-[#10B981]">Bid: ${fmtNum(r.bid_price, 2)}</span>` : ''}
                      ${r.ask_price > 0 ? `<span class="text-rose-400">Ask: ${fmtNum(r.ask_price, 2)}</span>` : ''}
                      ${sp ? `<span class="rounded-full px-1.5 py-0.5 text-[10px] font-bold ${sp.cls}">Spread ${fmtNum(sp.pct, 2)}%</span>` : ''}
                    </div>
                  </div>`;
                }).join('');
            }
          }
        }

        const cntEl = document.getElementById('cierre-total-rows');
        if (cntEl) cntEl.textContent = `${sorted.length} títulos`;

        tbody.innerHTML = sorted.map(r => {
          const name = KNOWN_NAMES[r.ticker] || r.ticker;
          const chg = r.change_pct;
          const chgCls = chg > 0 ? 'text-[#10B981]' : (chg < 0 ? 'text-rose-400' : 'text-sky-300');
          const { n, sma } = getTickerSmaInfo(r.ticker, r.price_bs);
          const isFav = isFavTicker(r.ticker);
          return `
            <tr data-detail-ticker="${r.ticker}" class="cursor-pointer hover:bg-slate-800/40">
              <td class="sticky-col-symbol py-2 pr-3 pl-1 font-extrabold text-white whitespace-nowrap">
                <div class="flex items-center gap-1.5">
                  <button type="button" data-fav-ticker="${r.ticker}" title="${isFav ? 'Quitar de favoritos' : 'Marcar como favorita'}" class="text-sm leading-none transition ${isFav ? 'text-amber-400' : 'text-slate-500 hover:text-amber-300'}">${isFav ? '★' : '☆'}</button>
                  ${getCompanyLogoHtml(r.ticker)}
                  <span>${r.ticker}</span>
                </div>
              </td>
              <td class="py-2 pr-2 text-slate-300 max-w-[200px] truncate">${name}</td>
              <td class="py-2 pr-2 text-right font-bold text-white whitespace-nowrap">Bs. ${fmtNum(r.price_bs, 2)}</td>
              <td class="py-2 pr-2 text-right font-semibold text-[#10B981] whitespace-nowrap">${r.bid_price > 0 ? `Bs. ${fmtNum(r.bid_price, 2)}${r.bid_vol > 0 ? ` <span class="text-[9px] text-slate-400">(${fmtNum(r.bid_vol, 0)})</span>` : ''}` : '<span class="text-slate-500">—</span>'}</td>
              <td class="py-2 pr-2 text-right font-semibold text-rose-400 whitespace-nowrap">${r.ask_price > 0 ? `Bs. ${fmtNum(r.ask_price, 2)}${r.ask_vol > 0 ? ` <span class="text-[9px] text-slate-400">(${fmtNum(r.ask_vol, 0)})</span>` : ''}` : '<span class="text-slate-500">—</span>'}</td>
              <td class="py-2 pr-2 text-center whitespace-nowrap">${(() => { const sp = getSpreadInfo(r.bid_price, r.ask_price); return sp ? `<span class="inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${sp.cls}">${fmtNum(sp.pct, 2)}%</span>` : '<span class="text-slate-500">—</span>'; })()}</td>
              <td class="py-2 pr-2 text-right font-bold ${chgCls} whitespace-nowrap">${chg > 0 ? '+' : ''}${fmtNum(chg, 2)}%</td>
              <td class="py-2 pr-2 text-right text-sky-300 whitespace-nowrap">
                <span class="font-bold">Bs. ${fmtNum(sma, 2)}</span>
                <span class="text-[9px] text-slate-400">(SMA${n})</span>
              </td>
              <td class="py-2 pr-2 text-right font-semibold text-slate-300 whitespace-nowrap">${r.volume_shares > 0 ? (r.shares_exact ? '' : '~') + fmtNum(r.volume_shares, 0) : '0'}</td>
              <td class="py-2 text-right font-semibold text-slate-200 whitespace-nowrap">Bs. ${fmtNum(r.volume_bs, 2)}</td>
            </tr>`;
        }).join('');
      }

      document.getElementById('cierre-search')?.addEventListener('input', renderCierreBvc);
      async function exportCierreTableBothPng() {
        const card = document.getElementById('cierre-table-card');
        if (!card || typeof html2canvas === 'undefined') {
          showToast('No se pudo inicializar el generador de imágenes PNG.');
          return;
        }

        const todayStr = getLocalTodayStr();
        const isLight = document.body.classList.contains('theme-light');
        const bgColor = isLight ? '#FFFFFF' : '#1E293B';
        const scrollBox = card.querySelector('.overflow-x-auto');
        const tableEl = card.querySelector('table');

        showToast('Generando imágenes PNG (Completa y Compacta)...');

        try {
          // 1. Formato PNG Completo (despliega el ancho total de la tabla sin recortes horizontales)
          const prevOverflow = scrollBox ? scrollBox.style.overflow : '';
          const prevWidth = card.style.width;
          const fullW = Math.max(card.scrollWidth, tableEl ? tableEl.scrollWidth + 40 : 860);

          if (scrollBox) scrollBox.style.overflow = 'visible';
          card.style.width = fullW + 'px';

          const canvasFull = await html2canvas(card, {
            backgroundColor: bgColor,
            scale: 2,
            useCORS: true,
            windowWidth: fullW
          });

          card.style.width = prevWidth;
          if (scrollBox) scrollBox.style.overflow = prevOverflow;

          const linkFull = document.createElement('a');
          linkFull.download = `cierre-bvc-completo-${todayStr}.png`;
          linkFull.href = canvasFull.toDataURL('image/png');
          linkFull.click();

          // 2. Formato PNG Compacto / Vertical (optimizado para WhatsApp / Telegram / Instagram)
          const rows = getNormalizedMarketRows().slice(0, 20);
          const compactWrap = document.createElement('div');
          compactWrap.style.cssText = `position:fixed;left:-9999px;top:0;width:540px;padding:20px;background:${isLight ? '#F8FAFC' : '#0F172A'};color:${isLight ? '#0F172A' : '#F8FAFC'};font-family:Inter,system-ui,sans-serif;border-radius:12px;`;
          compactWrap.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid ${isLight ? '#CBD5E1' : '#334155'};padding-bottom:10px;margin-bottom:12px;">
              <div>
                <div style="font-size:15px;font-weight:800;">PORTAFOLIO.BVC · Cierre del Día</div>
                <div style="font-size:11px;color:#94A3B8;">Jornada ${todayStr} · IBC ${fmtNum(Number(state.macro.ibc || 0), 2)}</div>
              </div>
              <div style="font-size:11px;font-weight:700;color:#10B981;">portafoliobvc.com</div>
            </div>
            <table style="width:100%;border-collapse:collapse;font-size:11px;">
              <thead>
                <tr style="color:#94A3B8;border-bottom:1px solid ${isLight ? '#CBD5E1' : '#334155'};text-align:left;">
                  <th style="padding:5px 4px;">Símbolo</th>
                  <th style="padding:5px 4px;text-align:right;">Cierre Bs.</th>
                  <th style="padding:5px 4px;text-align:right;">Var. %</th>
                  <th style="padding:5px 4px;text-align:right;">Monto Bs.</th>
                </tr>
              </thead>
              <tbody>
                ${rows.map(r => {
                  const chg = Number(r.change_pct || 0);
                  const color = chg > 0.004 ? '#10B981' : (chg < -0.004 ? '#EF4444' : '#94A3B8');
                  return `<tr style="border-bottom:1px solid ${isLight ? '#E2E8F0' : '#1E293B'};">
                    <td style="padding:5px 4px;font-weight:700;">${r.ticker}</td>
                    <td style="padding:5px 4px;text-align:right;font-family:'JetBrains Mono',monospace;">${fmtNum(r.price_bs, 2)}</td>
                    <td style="padding:5px 4px;text-align:right;font-weight:700;color:${color};font-family:'JetBrains Mono',monospace;">${chg > 0 ? '+' : ''}${fmtNum(chg, 2)}%</td>
                    <td style="padding:5px 4px;text-align:right;font-family:'JetBrains Mono',monospace;">${fmtNum(r.volume_bs, 0)}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          `;
          document.body.appendChild(compactWrap);
          const canvasCompact = await html2canvas(compactWrap, { backgroundColor: isLight ? '#F8FAFC' : '#0F172A', scale: 2 });
          document.body.removeChild(compactWrap);

          setTimeout(() => {
            const linkCompact = document.createElement('a');
            linkCompact.download = `cierre-bvc-compacto-${todayStr}.png`;
            linkCompact.href = canvasCompact.toDataURL('image/png');
            linkCompact.click();
            showToast('Descargados ambos formatos PNG (Completo y Compacto).');
          }, 350);
        } catch (err) {
          console.error(err);
          showToast('Error al exportar las imágenes PNG.');
        }
      }

      document.getElementById('btn-export-cierre-png-both')?.addEventListener('click', exportCierreTableBothPng);
      document.getElementById('btn-cierre-fav-filter')?.addEventListener('click', () => {
        onlyFavoritesFilter = !onlyFavoritesFilter;
        renderCierreBvc();
      });
      document.getElementById('cierre-tbody')?.addEventListener('click', (e) => {
        const favBtn = e.target.closest('[data-fav-ticker]');
        if (favBtn) {
          e.stopPropagation();
          toggleFavTicker(favBtn.dataset.favTicker);
          return;
        }
        const row = e.target.closest('[data-detail-ticker]');
        if (row) openStockDetailModal(row.dataset.detailTicker);
      });
      document.getElementById('cierre-search-results')?.addEventListener('click', (e) => {
        const row = e.target.closest('[data-detail-ticker]');
        if (row) openStockDetailModal(row.dataset.detailTicker);
      });
      document.getElementById('btn-close-stock-detail')?.addEventListener('click', () => {
        document.getElementById('stock-detail-modal')?.classList.add('hidden');
        document.getElementById('stock-detail-modal')?.classList.remove('flex');
      });
      document.getElementById('stock-detail-modal')?.addEventListener('click', (e) => {
        if (e.target.id === 'stock-detail-modal') {
          e.target.classList.add('hidden');
          e.target.classList.remove('flex');
        }
      });
      document.getElementById('sd-fav-btn')?.addEventListener('click', () => {
        if (activeStockDetailTicker) toggleFavTicker(activeStockDetailTicker);
      });
      document.getElementById('sd-btn-trade')?.addEventListener('click', () => {
        if (!activeStockDetailTicker) return;
        const tk = activeStockDetailTicker;
        document.getElementById('stock-detail-modal')?.classList.add('hidden');
        document.getElementById('stock-detail-modal')?.classList.remove('flex');
        switchTab('registro');
        const sel = document.getElementById('trade-ticker');
        if (sel) {
          sel.value = tk;
          sel.dispatchEvent(new Event('change'));
        }
      });
