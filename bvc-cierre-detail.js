/*
 * Archivo: bvc-cierre-detail.js
 * Version: 2026-12-15 (v1.2.0 - actualizacion v1.8.13)
 * Cambio clave: Vista movil enriquecida en Mercado Vivo & Cierre (tarjetas detalladas en movil
 * con Cierre Bs/USD, Bid, Ask, Spread, Var %, SMA20, Titulos y Monto Bs, ademas de tabla completa y ficha en vivo).
 */

(function () {
  var cierreFavOnly = false;
  var mobilePizarraMode = 'compact'; // 'compact' | 'expanded'
  var stockDetailChart = null;
  var activeDetailTicker = null;

  function getFavSet() {
    if (!state || !Array.isArray(state.favoriteTickers)) return new Set();
    return new Set(state.favoriteTickers.map((x) => String(x).toUpperCase().trim()));
  }

  function toggleFavorite(ticker) {
    if (!state) return;
    if (!Array.isArray(state.favoriteTickers)) state.favoriteTickers = [];
    const tk = String(ticker || '').toUpperCase().trim();
    const idx = state.favoriteTickers.indexOf(tk);
    if (idx >= 0) state.favoriteTickers.splice(idx, 1);
    else state.favoriteTickers.push(tk);
    if (typeof saveState === 'function') saveState();
    renderCierreBvc();
    if (activeDetailTicker === tk) openStockDetailModal(tk);
  }

  function getTickerSmaInfo(ticker, fallbackPrice) {
    const tk = String(ticker || '').toUpperCase().trim();
    const hist = (state?.priceHistory && Array.isArray(state.priceHistory[tk])) ? state.priceHistory[tk] : [];
    const mRow = (state?.marketPricesList || []).find((r) => String(r.ticker || '').toUpperCase().trim() === tk);
    const dbSma = Number(mRow?.sma20 || 0);
    if (dbSma > 0) return { n: 20, sma: dbSma, points: hist };
    if (hist.length > 0) {
      const sum = hist.reduce((a, b) => a + Number(b.p || 0), 0);
      return { n: hist.length, sma: sum / hist.length, points: hist };
    }
    return { n: 1, sma: Number(fallbackPrice || 0), points: [] };
  }

  function openStockDetailModal(ticker) {
    const tk = String(ticker || '').toUpperCase().trim();
    const modal = document.getElementById('stock-detail-modal');
    if (!modal || !tk) return;
    activeDetailTicker = tk;

    const rows = typeof getNormalizedMarketRows === 'function' ? getNormalizedMarketRows() : [];
    const row = rows.find((r) => r.ticker === tk) || { ticker: tk, price_bs: 0, change_pct: 0, volume_bs: 0, volume_shares: 0, bid_price: 0, bid_vol: 0, ask_price: 0, ask_vol: 0 };
    const fullName = (typeof KNOWN_NAMES !== 'undefined' && KNOWN_NAMES[tk]) || tk;
    const sector = (typeof TICKER_SECTORS !== 'undefined' && TICKER_SECTORS[tk]) || 'Otros';
    const par = Math.max(1, Number(state.macro?.parallel || 1));
    const favs = getFavSet();

    const logoEl = document.getElementById('sd-logo');
    if (logoEl && typeof getCompanyLogoHtml === 'function') logoEl.innerHTML = getCompanyLogoHtml(tk);
    document.getElementById('sd-ticker').textContent = tk;
    document.getElementById('sd-sector').textContent = sector;
    document.getElementById('sd-name').textContent = fullName;

    const favBtn = document.getElementById('sd-fav-btn');
    if (favBtn) {
      const isFav = favs.has(tk);
      favBtn.textContent = isFav ? '★ Favorito' : '☆ Favorito';
      favBtn.className = isFav
        ? 'rounded-lg border border-amber-400 bg-amber-500/20 px-2 py-0.5 text-xs font-bold text-amber-300'
        : 'rounded-lg border border-slate-700 bg-slate-900 px-2 py-0.5 text-xs font-bold text-slate-400 hover:border-amber-400';
      favBtn.onclick = () => toggleFavorite(tk);
    }

    document.getElementById('sd-price-bs').textContent = `Bs. ${fmtNum(row.price_bs, 2)}`;
    const chgEl = document.getElementById('sd-chg-pct');
    chgEl.textContent = `${row.change_pct > 0 ? '+' : ''}${fmtNum(row.change_pct, 2)}%`;
    chgEl.className = `text-sm font-extrabold ${row.change_pct > 0 ? 'text-[#10B981]' : (row.change_pct < 0 ? 'text-rose-400' : 'text-sky-300')}`;
    document.getElementById('sd-price-par').textContent = `Par: $${fmtNum(row.price_bs / par, 2)}`;

    document.getElementById('sd-bid').textContent = row.bid_price > 0 ? `Bs. ${fmtNum(row.bid_price, 2)}` : '—';
    document.getElementById('sd-bid-vol').textContent = row.bid_vol > 0 ? `Vol: ${fmtNum(row.bid_vol, 0)}` : 'Vol: —';
    document.getElementById('sd-ask').textContent = row.ask_price > 0 ? `Bs. ${fmtNum(row.ask_price, 2)}` : '—';
    document.getElementById('sd-ask-vol').textContent = row.ask_vol > 0 ? `Vol: ${fmtNum(row.ask_vol, 0)}` : 'Vol: —';

    const sp = typeof getSpreadInfo === 'function' ? getSpreadInfo(row.bid_price, row.ask_price) : null;
    document.getElementById('sd-spread').textContent = sp ? `${fmtNum(sp.pct, 2)}%` : '—';
    document.getElementById('sd-spread-lbl').textContent = sp ? sp.label : 'Sin puntas';

    const smaInfo = getTickerSmaInfo(tk, row.price_bs);
    document.getElementById('sd-sma-title').textContent = `SMA${smaInfo.n}`;
    document.getElementById('sd-sma-val').textContent = smaInfo.sma > 0 ? `Bs. ${fmtNum(smaInfo.sma, 2)}` : '—';
    const diffSma = smaInfo.sma > 0 ? ((row.price_bs - smaInfo.sma) / smaInfo.sma) * 100 : 0;
    document.getElementById('sd-sma-diff').textContent = smaInfo.sma > 0 ? `${diffSma >= 0 ? '+' : ''}${fmtNum(diffSma, 2)}% vs SMA` : '—';

    document.getElementById('sd-vol-bs').textContent = `Bs. ${fmtNum(row.volume_bs, 2)}`;
    document.getElementById('sd-vol-sh').textContent = `${fmtNum(row.volume_shares, 0)} títulos`;

    const holding = (state.holdings || []).find((h) => h.ticker === tk);
    document.getElementById('sd-pos-val').textContent = holding ? `${holding.shares} títulos` : 'Sin posición';
    document.getElementById('sd-pos-sub').textContent = holding ? `Valor: $${fmtNum((holding.shares * row.price_bs) / par, 2)} Par.` : 'Aún no la tienes en cartera';

    const tradeBtn = document.getElementById('sd-btn-trade');
    if (tradeBtn) {
      tradeBtn.onclick = () => {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
        if (typeof switchTab === 'function') switchTab('inversion');
        const sel = document.getElementById('trade-ticker');
        if (sel) sel.value = tk;
        const nm = document.getElementById('trade-name');
        if (nm) nm.value = fullName;
        const pr = document.getElementById('trade-price');
        if (pr && row.price_bs > 0) pr.value = Number(row.price_bs).toFixed(2);
      };
    }

    const ctx = document.getElementById('chart-stock-detail');
    if (ctx && typeof Chart !== 'undefined') {
      if (stockDetailChart) stockDetailChart.destroy();
      const pts = smaInfo.points.length > 0 ? smaInfo.points : [{ d: getLocalTodayStr(), p: row.price_bs }];
      stockDetailChart = new Chart(ctx, {
        type: 'line',
        data: {
          labels: pts.map((x) => x.d),
          datasets: [
            { label: `${tk} (Bs.)`, data: pts.map((x) => Number(x.p)), borderColor: '#10B981', tension: 0.25, borderWidth: 2 },
            { label: `SMA${smaInfo.n}`, data: pts.map(() => Number(smaInfo.sma.toFixed(2))), borderColor: '#38BDF8', borderDash: [5, 4], pointRadius: 0, borderWidth: 1.5 }
          ]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { font: { size: 10 } } } } }
      });
    }

    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }

  function renderCierreBvc() {
    const tbody = document.getElementById('cierre-tbody');
    if (!tbody || typeof getNormalizedMarketRows !== 'function') return;

    const allRows = getNormalizedMarketRows();
    const favs = getFavSet();
    const bcv = Math.max(1, Number(state.macro?.bcv || 1));
    const par = Math.max(1, Number(state.macro?.parallel || 1));

    const upCount = allRows.filter((r) => r.change_pct > 0.004).length;
    const downCount = allRows.filter((r) => r.change_pct < -0.004).length;
    const flatCount = allRows.length - upCount - downCount;
    const totShares = allRows.reduce((a, r) => a + Number(r.volume_shares || 0), 0);
    const totBs = allRows.reduce((a, r) => a + Number(r.volume_bs || 0), 0);

    const elIbc = document.getElementById('cierre-ibc');
    const elUp = document.getElementById('cierre-up-count');
    const elDown = document.getElementById('cierre-down-count');
    const elFlat = document.getElementById('cierre-flat-count');
    const elSh = document.getElementById('cierre-vol-shares');
    const elBs = document.getElementById('cierre-vol-bs');
    const elUsd = document.getElementById('cierre-vol-usd');

    if (elIbc) elIbc.textContent = fmtNum(state.macro?.ibc || 0, 2);
    if (elUp) elUp.textContent = String(upCount);
    if (elDown) elDown.textContent = String(downCount);
    if (elFlat) elFlat.textContent = String(flatCount);
    if (elSh) elSh.textContent = fmtNum(totShares, 0);
    if (elBs) elBs.textContent = `Bs. ${fmtNum(totBs, 2)}`;
    if (elUsd) elUsd.textContent = `BCV: $${fmtNum(totBs / bcv, 2)} · Par: $${fmtNum(totBs / par, 2)}`;

    const renderTop3 = (id, list, isVol) => {
      const box = document.getElementById(id);
      if (!box) return;
      box.innerHTML = list.length === 0
        ? '<p class="text-slate-500">Sin movimientos.</p>'
        : list.map((r) => {
          const chgCls = r.change_pct > 0 ? 'text-[#10B981]' : (r.change_pct < 0 ? 'text-rose-400' : 'text-slate-400');
          return `<div data-open-stock="${r.ticker}" class="flex cursor-pointer items-center justify-between rounded-lg bg-slate-950/70 px-2.5 py-1.5 hover:bg-slate-800/70">
            <span class="font-bold text-white">${r.ticker} <span class="text-[10px] font-normal text-slate-400">Bs. ${fmtNum(r.price_bs, 2)}</span></span>
            <span class="font-extrabold ${isVol ? 'text-amber-300' : chgCls}">${isVol ? 'Bs. ' + fmtNum(r.volume_bs, 0) : (r.change_pct > 0 ? '+' : '') + fmtNum(r.change_pct, 2) + '%'}</span>
          </div>`;
        }).join('');
    };

    renderTop3('cierre-top-up', [...allRows].filter((r) => r.change_pct > 0).sort((a, b) => b.change_pct - a.change_pct).slice(0, 3), false);
    renderTop3('cierre-top-down', [...allRows].filter((r) => r.change_pct < 0).sort((a, b) => a.change_pct - b.change_pct).slice(0, 3), false);
    renderTop3('cierre-top-vol', [...allRows].filter((r) => r.volume_bs > 0).sort((a, b) => b.volume_bs - a.volume_bs).slice(0, 3), true);

    // Heatmap grid
    const hmGrid = document.getElementById('cierre-heatmap-grid');
    if (hmGrid) {
      hmGrid.innerHTML = allRows.map((r) => {
        const bg = r.change_pct > 0.004
          ? 'bg-emerald-500/20 border-emerald-500/40 text-[#10B981]'
          : (r.change_pct < -0.004 ? 'bg-rose-500/20 border-rose-500/40 text-rose-300' : 'bg-slate-800/70 border-slate-700 text-slate-300');
        return `<div data-open-stock="${r.ticker}" class="cursor-pointer rounded-xl border p-2 text-center transition hover:scale-[1.02] ${bg}">
          <div class="text-xs font-extrabold text-white">${r.ticker}</div>
          <div class="text-[11px] font-bold">${r.change_pct > 0 ? '+' : ''}${fmtNum(r.change_pct, 2)}%</div>
          <div class="text-[9.5px] text-slate-300">Bs. ${fmtNum(r.price_bs, 2)}</div>
        </div>`;
      }).join('');
    }

    const q = (document.getElementById('cierre-search')?.value || '').toUpperCase().trim();
    let rows = allRows.filter((r) => {
      if (cierreFavOnly && !favs.has(r.ticker)) return false;
      if (!q) return true;
      const nm = ((typeof KNOWN_NAMES !== 'undefined' && KNOWN_NAMES[r.ticker]) || '').toUpperCase();
      return r.ticker.includes(q) || nm.includes(q);
    });

    const favBtn = document.getElementById('btn-cierre-fav-filter');
    if (favBtn) favBtn.textContent = `★ Favoritos (${favs.size})`;

    const tableHeaderControls = favBtn?.parentElement;
    if (tableHeaderControls && !document.getElementById('mobile-pizarra-toggle')) {
      const modeWrap = document.createElement('div');
      modeWrap.id = 'mobile-pizarra-toggle';
      modeWrap.className = 'inline-flex md:hidden rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-[10px] font-bold';
      modeWrap.innerHTML = `
        <button type="button" data-pizarra-mode="compact" class="rounded-md bg-[#2563EB] px-2 py-1 text-white">Compacta</button>
        <button type="button" data-pizarra-mode="expanded" class="rounded-md px-2 py-1 text-slate-300">Ampliada</button>
      `;
      tableHeaderControls.insertBefore(modeWrap, favBtn);
    }
    const modeWrapEl = document.getElementById('mobile-pizarra-toggle');
    if (modeWrapEl) {
      modeWrapEl.querySelectorAll('[data-pizarra-mode]').forEach((b) => {
        const active = b.dataset.pizarraMode === mobilePizarraMode;
        b.className = active
          ? 'rounded-md bg-[#2563EB] px-2 py-1 text-white'
          : 'rounded-md px-2 py-1 text-slate-300';
      });
    }
    const totLbl = document.getElementById('cierre-total-rows');
    if (totLbl) totLbl.textContent = `${rows.length} títulos`;

    // Mobile rich pizarra cards + scrollable full table visible on mobile
    const tableCard = document.getElementById('cierre-table-card');
    let mobileCards = document.getElementById('cierre-mobile-cards');
    if (tableCard && !mobileCards) {
      mobileCards = document.createElement('div');
      mobileCards.id = 'cierre-mobile-cards';
      mobileCards.className = 'grid grid-cols-1 gap-2.5 md:hidden mb-3';
      const tableWrap = tableCard.querySelector('.overflow-x-auto');
      if (tableWrap) tableCard.insertBefore(mobileCards, tableWrap);
    }

    const tableWrapEl = tableCard?.querySelector('.overflow-x-auto');
    if (tableWrapEl) tableWrapEl.classList.add('hidden', 'md:block');

    if (mobileCards) {
      const isExpanded = mobilePizarraMode === 'expanded';
      mobileCards.className = isExpanded
        ? 'grid grid-cols-1 gap-2.5 md:hidden'
        : 'grid grid-cols-1 gap-1.5 md:hidden';
      mobileCards.innerHTML = rows.length === 0
        ? '<p class="py-4 text-center text-xs text-slate-500">No hay títulos que coincidan.</p>'
        : rows.map((r) => {
          const fullName = (typeof KNOWN_NAMES !== 'undefined' && KNOWN_NAMES[r.ticker]) || r.ticker;
          const isFav = favs.has(r.ticker);
          const chgCls = r.change_pct > 0 ? 'text-[#10B981]' : (r.change_pct < 0 ? 'text-rose-400' : 'text-slate-300');
          const sp = typeof getSpreadInfo === 'function' ? getSpreadInfo(r.bid_price, r.ask_price) : null;
          const smaInfo = getTickerSmaInfo(r.ticker, r.price_bs);
          const diffSma = smaInfo.sma > 0 ? (((r.price_bs - smaInfo.sma) / smaInfo.sma) * 100) : 0;
          const logo = typeof getCompanyLogoHtml === 'function' ? getCompanyLogoHtml(r.ticker, 'sm') : '';
          const spreadTxt = sp ? `${sp.label} (${fmtNum(sp.pct, 1)}%)` : '—';

          if (!isExpanded) {
            return `<div class="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/75 px-2.5 py-2 text-[11px]">
              <div class="flex items-center gap-1.5 min-w-0">
                <button type="button" data-toggle-fav="${r.ticker}" class="text-xs font-bold ${isFav ? 'text-amber-400' : 'text-slate-500'}">${isFav ? '★' : '☆'}</button>
                ${logo}
                <div data-open-stock="${r.ticker}" class="min-w-0 cursor-pointer">
                  <div class="font-extrabold text-white leading-tight">${r.ticker}</div>
                  <div class="text-[9.5px] text-slate-400 truncate">SMA20: ${smaInfo.sma > 0 ? fmtNum(smaInfo.sma, 2) : '—'} · Vol: Bs. ${fmtNum(r.volume_bs, 0)}</div>
                </div>
              </div>
              <div data-open-stock="${r.ticker}" class="text-right cursor-pointer shrink-0">
                <div class="font-extrabold text-white leading-tight">Bs. ${fmtNum(r.price_bs, 2)}</div>
                <div class="text-[10px] font-bold ${chgCls}">${r.change_pct > 0 ? '+' : ''}${fmtNum(r.change_pct, 2)}%</div>
              </div>
            </div>`;
          }

          return `<div class="rounded-xl border border-slate-800 bg-slate-900/75 p-3 space-y-2">
            <div class="flex items-start justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <button type="button" data-toggle-fav="${r.ticker}" class="text-sm font-bold ${isFav ? 'text-amber-400' : 'text-slate-500'}">${isFav ? '★' : '☆'}</button>
                ${logo}
                <div data-open-stock="${r.ticker}" class="min-w-0 cursor-pointer">
                  <div class="text-xs font-extrabold text-white">${r.ticker}</div>
                  <div class="truncate text-[10.5px] text-slate-400">${fullName}</div>
                </div>
              </div>
              <div data-open-stock="${r.ticker}" class="text-right cursor-pointer shrink-0">
                <div class="text-[10px] font-semibold uppercase text-slate-400">Precio</div>
                <div class="text-xs font-extrabold text-white">Bs. ${fmtNum(r.price_bs, 2)}</div>
                <div class="text-[11px] font-extrabold ${chgCls}">${r.change_pct > 0 ? '+' : ''}${fmtNum(r.change_pct, 2)}% · $${fmtNum(r.price_bs / par, 2)} Par.</div>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2 border-t border-slate-800/80 pt-2 text-[10.5px]">
              <div><span class="text-slate-400 block">Bid (Compra) / Ask (Venta)</span><span class="font-bold text-[#10B981]">${r.bid_price > 0 ? 'Bs. ' + fmtNum(r.bid_price, 2) : '—'}</span> <span class="text-slate-500">/</span> <span class="font-bold text-rose-400">${r.ask_price > 0 ? 'Bs. ' + fmtNum(r.ask_price, 2) : '—'}</span><span class="block text-[9.5px] text-slate-400">Vol. Bid: ${r.bid_vol > 0 ? fmtNum(r.bid_vol, 0) : '—'} · Ask: ${r.ask_vol > 0 ? fmtNum(r.ask_vol, 0) : '—'}</span></div>
              <div class="text-right"><span class="text-slate-400 block">SMA20 · Spread</span><span class="font-bold text-sky-300">${smaInfo.sma > 0 ? 'Bs. ' + fmtNum(smaInfo.sma, 2) : '—'}</span> <span class="text-[9.5px] text-slate-400">(${smaInfo.sma > 0 ? (diffSma >= 0 ? '+' : '') + fmtNum(diffSma, 1) + '%' : '—'})</span><span class="block text-[10px] text-slate-300">Spread: <strong>${spreadTxt}</strong></span></div>
            </div>
            <div class="flex items-center justify-between border-t border-slate-800/60 pt-1.5 text-[10.5px] text-slate-300">
              <span>Títulos: <strong class="text-white">${fmtNum(r.volume_shares, 0)}</strong></span>
              <span>Monto: <strong class="text-amber-300">Bs. ${fmtNum(r.volume_bs, 2)}</strong></span>
            </div>
          </div>`;
        }).join('');
    }

    tbody.innerHTML = rows.map((r) => {
      const fullName = (typeof KNOWN_NAMES !== 'undefined' && KNOWN_NAMES[r.ticker]) || r.ticker;
      const isFav = favs.has(r.ticker);
      const chgCls = r.change_pct > 0 ? 'text-[#10B981]' : (r.change_pct < 0 ? 'text-rose-400' : 'text-slate-400');
      const sp = typeof getSpreadInfo === 'function' ? getSpreadInfo(r.bid_price, r.ask_price) : null;
      const smaInfo = getTickerSmaInfo(r.ticker, r.price_bs);
      const logo = typeof getCompanyLogoHtml === 'function' ? getCompanyLogoHtml(r.ticker, 'sm') : '';
      return `<tr class="hover:bg-slate-800/40">
        <td class="sticky-col-symbol py-2 pr-3 pl-1 whitespace-nowrap">
          <div class="inline-flex items-center gap-1.5">
            <button type="button" data-toggle-fav="${r.ticker}" class="text-xs ${isFav ? 'text-amber-400' : 'text-slate-500 hover:text-amber-300'}">${isFav ? '★' : '☆'}</button>
            ${logo}
            <button type="button" data-open-stock="${r.ticker}" class="font-bold text-white hover:text-sky-300">${r.ticker}</button>
          </div>
        </td>
        <td data-open-stock="${r.ticker}" class="py-2 pr-2 cursor-pointer text-slate-300 max-w-[180px] truncate">${fullName}</td>
        <td class="py-2 pr-2 text-right font-bold text-white">Bs. ${fmtNum(r.price_bs, 2)}</td>
        <td class="py-2 pr-2 text-right font-semibold text-[#10B981]">${r.bid_price > 0 ? 'Bs. ' + fmtNum(r.bid_price, 2) : '—'}</td>
        <td class="py-2 pr-2 text-right font-semibold text-rose-400">${r.ask_price > 0 ? 'Bs. ' + fmtNum(r.ask_price, 2) : '—'}</td>
        <td class="py-2 pr-2 text-center">${sp ? `<span class="rounded-full px-2 py-0.5 text-[10px] font-bold ${sp.cls}">${sp.label}</span>` : '—'}</td>
        <td class="py-2 pr-2 text-right font-bold ${chgCls}">${r.change_pct > 0 ? '+' : ''}${fmtNum(r.change_pct, 2)}%</td>
        <td class="py-2 pr-2 text-right font-semibold text-sky-300">${smaInfo.sma > 0 ? 'Bs. ' + fmtNum(smaInfo.sma, 2) : '—'}</td>
        <td class="py-2 pr-2 text-right text-slate-300">${fmtNum(r.volume_shares, 0)}</td>
        <td class="py-2 text-right font-semibold text-amber-300">Bs. ${fmtNum(r.volume_bs, 2)}</td>
      </tr>`;
    }).join('');
  }

  document.getElementById('cierre-search')?.addEventListener('input', renderCierreBvc);
  document.addEventListener('click', (e) => {
    const modeBtn = e.target.closest('[data-pizarra-mode]');
    if (modeBtn) {
      mobilePizarraMode = modeBtn.dataset.pizarraMode === 'expanded' ? 'expanded' : 'compact';
      renderCierreBvc();
    }
  });
  document.getElementById('btn-cierre-fav-filter')?.addEventListener('click', () => {
    cierreFavOnly = !cierreFavOnly;
    renderCierreBvc();
  });
  document.getElementById('btn-close-stock-detail')?.addEventListener('click', () => {
    const m = document.getElementById('stock-detail-modal');
    if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
  });
  document.addEventListener('click', (e) => {
    const favBtn = e.target.closest('[data-toggle-fav]');
    if (favBtn) {
      e.stopPropagation();
      toggleFavorite(favBtn.dataset.toggleFav);
      return;
    }
    const openBtn = e.target.closest('[data-open-stock]');
    if (openBtn) {
      openStockDetailModal(openBtn.dataset.openStock);
    }
  });

  window.getTickerSmaInfo = getTickerSmaInfo;
  window.renderCierreBvc = renderCierreBvc;
  window.openStockDetailModal = openStockDetailModal;
})();
