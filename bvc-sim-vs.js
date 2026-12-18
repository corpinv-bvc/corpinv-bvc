/*
- Archivo: bvc-sim-vs.js
- Version: 2026-12-18 (v2.6.0 - Fuente unica de precios y FX en VS + Simulador de Meta intacto)
- Cambio clave:
- - Unifica Precio hoy y Var. hoy en VS / VS 2 / Multi-VS desde getNormalizedMarketRows() (misma fuente del Cierre).
- - Evita mezclar tasas FX distintas dentro de una misma tarjeta VS (usa par actual o modo "FX fijo de inicio").
- - Mantiene intactos el simulador de sensibilidad por accion, ajuste cambiario y persistencia de duelos.
 */

(function () {
  var vsChart1 = null;
  var vsChart2 = null;
  var vsMultiChart = null;
  var MULTI_COLORS = ['#10B981', '#38BDF8', '#F59E0B', '#A855F7', '#F43F5E', '#14B8A6', '#FB7185', '#6366F1'];

  var simDeductExit = true; // Por defecto calcula neto tras comision de salida 5,74%
  var perTickerOverridePct = {}; // Ej: { BVCC: 25, BPV: -10 }

  function safeFmtNum(n, dec) {
    if (typeof fmtNum === 'function') return fmtNum(n, dec);
    const d = dec === undefined ? 2 : dec;
    return Number(n || 0).toLocaleString('es-VE', { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  function safeTodayStr() {
    if (typeof getLocalTodayStr === 'function') return getLocalTodayStr();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function getMarketRowMap() {
    const map = new Map();
    const rows = typeof getNormalizedMarketRows === 'function'
      ? getNormalizedMarketRows()
      : (Array.isArray(state?.marketPricesList) ? state.marketPricesList : []);

    rows.forEach((r) => {
      const tk = String(r?.ticker || '').toUpperCase().trim();
      if (!tk) return;
      map.set(tk, {
        ticker: tk,
        price_bs: Number(r?.price_bs ?? r?.price ?? 0),
        change_pct: Number(r?.change_pct ?? 0),
        history_20: Array.isArray(r?.history_20) ? r.history_20 : []
      });
    });
    return map;
  }

  function getUnifiedTickerMarket(ticker, marketMap) {
    const tk = String(ticker || '').toUpperCase().trim();
    const map = marketMap || getMarketRowMap();
    const mRow = map.get(tk);
    const holding = Array.isArray(state?.holdings)
      ? state.holdings.find((h) => String(h?.ticker || '').toUpperCase().trim() === tk)
      : null;

    let priceBs = Number(mRow?.price_bs || 0);
    if (priceBs <= 0 && typeof getLivePriceBs === 'function') {
      priceBs = Number(getLivePriceBs(tk) || 0);
    }
    if (priceBs <= 0 && holding) {
      priceBs = Number(holding.currentPrice || 0);
    }

    const changePct = mRow ? Number(mRow.change_pct || 0) : 0;
    return { ticker: tk, priceBs, changePct, history_20: mRow?.history_20 || [] };
  }

  function getSimMonths() {
    const inp = document.getElementById('mkt-sim-months');
    const val = Number(inp?.value || 6);
    return Math.max(1, Math.min(120, Math.round(val || 6)));
  }

  function ensureInvestorSimControls() {
    const leftPanel = document.getElementById('mkt-sim-slider')?.closest('.glass-card');
    const chartCard = document.getElementById('sim-chart-card');
    if (!leftPanel || !chartCard) return;

    const oldMs = document.getElementById('sim-milestones-card');
    if (oldMs) oldMs.remove();

    const h3 = chartCard.querySelector('h3');
    const pSub = chartCard.querySelector('p');
    if (h3) h3.textContent = 'Contribución por Acción y Sensibilidad Cambiaria ($ USD)';
    if (pSub) pSub.textContent = 'Compara Capital Invertido, Valor Hoy y Valor Simulado por acción (ajustado por Paralelo y comisión de salida)';

    if (!document.getElementById('sim-chart-controls-bar')) {
      const badgesWrap = document.getElementById('sim-chart-badges')?.parentElement;
      if (badgesWrap) {
        const ctrlBar = document.createElement('div');
        ctrlBar.id = 'sim-chart-controls-bar';
        ctrlBar.className = 'flex flex-wrap items-center gap-1.5';
        ctrlBar.innerHTML = `
          <button type="button" id="btn-sim-net-toggle" class="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[10.5px] font-bold text-[#10B981]">Neto (-5,74%)</button>
          <button type="button" id="btn-sim-clear-overrides" class="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[10.5px] font-bold text-slate-300 hover:text-white">Reset Acciones</button>
        `;
        badgesWrap.insertBefore(ctrlBar, badgesWrap.firstChild);

        document.getElementById('btn-sim-net-toggle')?.addEventListener('click', () => {
          simDeductExit = !simDeductExit;
          renderProjection();
        });
        document.getElementById('btn-sim-clear-overrides')?.addEventListener('click', () => {
          perTickerOverridePct = {};
          renderProjection();
        });
      }
    }

    const stockTableWrap = document.getElementById('mkt-sim-tbody')?.closest('.border-t');
    if (stockTableWrap && !document.getElementById('sim-per-stock-box')) {
      const box = document.createElement('div');
      box.id = 'sim-per-stock-box';
      box.className = 'rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-2 text-xs';
      box.innerHTML = `
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-extrabold uppercase tracking-wider text-sky-300">Ajuste Individual por Acción (% Extra)</span>
          <span class="text-[10px] text-slate-400">Opcional</span>
        </div>
        <div id="sim-per-stock-sliders" class="space-y-2"></div>
      `;
      stockTableWrap.parentNode.insertBefore(box, stockTableWrap);
    }
  }

  function renderProjection() {
    ensureInvestorSimControls();

    const slider = document.getElementById('mkt-sim-slider');
    const fxSlider = document.getElementById('mkt-sim-fx-slider');
    const pctBadge = document.getElementById('mkt-sim-pct-badge');
    const fxBadge = document.getElementById('mkt-sim-fx-badge');
    const tbody = document.getElementById('mkt-sim-tbody');
    const ctx = document.getElementById('chart-projection');
    if (!slider || !ctx || typeof computePortfolio !== 'function') return;

    const mktPct = Number(slider.value || 0);
    const fxPct = Number(fxSlider?.value || 0);
    const months = getSimMonths();
    const exitMult = simDeductExit ? (1 - 0.0574) : 1;

    const basePar = Math.max(1, Number(state.macro?.parallel || 1));
    const simPar = Math.max(0.01, basePar * (1 + fxPct / 100));

    const netBtn = document.getElementById('btn-sim-net-toggle');
    if (netBtn) {
      netBtn.textContent = simDeductExit ? 'Neto (-5,74%)' : 'Bruto (sin 5,74%)';
      netBtn.className = simDeductExit
        ? 'rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[10.5px] font-bold text-[#10B981]'
        : 'rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[10.5px] font-bold text-slate-300 hover:text-white';
    }

    if (pctBadge) {
      pctBadge.textContent = mktPct === 0
        ? '0% (Hoy)'
        : `${mktPct > 0 ? '+' : ''}${safeFmtNum(mktPct, 0)}% (${months}m)`;
    }
    if (fxBadge) {
      fxBadge.textContent = `${fxPct > 0 ? '+' : ''}${safeFmtNum(fxPct, 0)}% (Bs. ${safeFmtNum(simPar, 2)}/$)`;
    }

    const data = computePortfolio();
    const rows = data.rows || [];
    const marketMap = getMarketRowMap();

    const slidersContainer = document.getElementById('sim-per-stock-sliders');
    if (slidersContainer) {
      if (rows.length === 0) {
        slidersContainer.innerHTML = '<p class="text-[11px] text-slate-500">Sin acciones en cartera.</p>';
      } else {
        const currentKeys = Array.from(slidersContainer.querySelectorAll('[data-tk-slider]')).map((el) => el.dataset.tkSlider);
        const targetKeys = rows.map((r) => r.ticker);
        if (JSON.stringify(currentKeys) !== JSON.stringify(targetKeys)) {
          slidersContainer.innerHTML = rows.map((r) => {
            const curOv = Number(perTickerOverridePct[r.ticker] || 0);
            return `<div class="space-y-0.5">
              <div class="flex items-center justify-between text-[11px]">
                <strong class="text-white">${r.ticker}</strong>
                <span data-tk-val="${r.ticker}" class="font-bold ${curOv >= 0 ? 'text-[#10B981]' : 'text-rose-400'}">${curOv >= 0 ? '+' : ''}${safeFmtNum(curOv, 0)}%</span>
              </div>
              <input type="range" min="-50" max="150" step="1" value="${curOv}" data-tk-slider="${r.ticker}" class="w-full accent-[#10B981] cursor-pointer h-1.5" />
            </div>`;
          }).join('');

          slidersContainer.querySelectorAll('[data-tk-slider]').forEach((inp) => {
            inp.addEventListener('input', (e) => {
              const tk = e.target.dataset.tkSlider;
              const val = Number(e.target.value || 0);
              perTickerOverridePct[tk] = val;
              const lbl = slidersContainer.querySelector(`[data-tk-val="${tk}"]`);
              if (lbl) {
                lbl.textContent = `${val >= 0 ? '+' : ''}${safeFmtNum(val, 0)}%`;
                lbl.className = `font-bold ${val >= 0 ? 'text-[#10B981]' : 'text-rose-400'}`;
              }
              renderProjection();
            });
          });
        }
      }
    }

    let totalInvUsd = 0;
    let totalNowUsd = 0;
    let totalSimUsd = 0;
    let totalSimBs = 0;

    const computedRows = rows.map((r) => {
      const mInfo = getUnifiedTickerMarket(r.ticker, marketMap);
      const curPriceBs = mInfo.priceBs > 0 ? mInfo.priceBs : Number(r.currentPrice || 0);
      const ovPct = Number(perTickerOverridePct[r.ticker] || 0);
      const effStockPct = mktPct + ovPct;
      const factor = 1 + effStockPct / 100;
      const nowUsdNet = ((Number(r.shares || 0) * curPriceBs) / basePar) * exitMult;
      const simPriceBs = curPriceBs * factor;
      const simValBs = Number(r.shares || 0) * simPriceBs * exitMult;
      const simValUsd = simValBs / simPar;
      const invUsd = Number(r.invUsd || 0);
      const retPct = invUsd > 0 ? ((simValUsd - invUsd) / invUsd) * 100 : 0;

      totalInvUsd += invUsd;
      totalNowUsd += nowUsdNet;
      totalSimUsd += simValUsd;
      totalSimBs += simValBs;

      return {
        ...r,
        currentPrice: curPriceBs,
        effStockPct,
        nowUsdNet,
        simPriceBs,
        simValBs,
        simValUsd,
        retPct,
        gainSimUsd: simValUsd - invUsd
      };
    });

    if (tbody) {
      tbody.innerHTML = computedRows.length === 0
        ? '<tr><td colspan="4" class="py-4 text-center text-slate-500">Sin acciones en cartera.</td></tr>'
        : computedRows.map((r) => {
          const retCls = r.retPct >= 0 ? 'text-[#10B981]' : 'text-rose-400';
          const extraTag = r.effStockPct !== mktPct ? ` <span class="text-[9.5px] text-sky-300">(${r.effStockPct >= 0 ? '+' : ''}${safeFmtNum(r.effStockPct, 0)}%)</span>` : '';
          return `<tr>
            <td class="py-1.5 font-bold text-white">${r.ticker} <span class="text-[10px] font-normal text-slate-400">(${r.shares})</span>${extraTag}</td>
            <td class="py-1.5 text-right text-slate-200">Bs. ${safeFmtNum(r.simPriceBs, 2)}</td>
            <td class="py-1.5 text-right font-semibold text-sky-300">$${safeFmtNum(r.simValUsd, 2)}</td>
            <td class="py-1.5 text-right font-bold ${retCls}">${r.retPct >= 0 ? '+' : ''}${safeFmtNum(r.retPct, 2)}%</td>
          </tr>`;
        }).join('');
    }

    const simTotalRetPct = totalInvUsd > 0 ? ((totalSimUsd - totalInvUsd) / totalInvUsd) * 100 : 0;
    const nowTotalRetPct = totalInvUsd > 0 ? ((totalNowUsd - totalInvUsd) / totalInvUsd) * 100 : 0;
    const diffVsNowUsd = totalSimUsd - totalNowUsd;
    const fxCoverageDiff = simTotalRetPct - fxPct;

    const kpi1Card = document.getElementById('sim-kpi-real-val')?.closest('.glass-card');
    const kpi2Card = document.getElementById('sim-kpi-sim-val')?.closest('.glass-card');
    const kpi3Card = document.getElementById('sim-kpi-diff-val')?.closest('.glass-card');

    if (kpi1Card) {
      const lbl1 = kpi1Card.querySelector('span');
      if (lbl1) {
        lbl1.textContent = `Cartera Hoy (${simDeductExit ? 'Neto' : 'Bruto'})`;
        lbl1.className = 'text-[11px] font-semibold uppercase tracking-wider text-[#10B981]';
      }
      const v1 = document.getElementById('sim-kpi-real-val');
      const s1 = document.getElementById('sim-kpi-real-ret');
      if (v1) {
        v1.textContent = `$${safeFmtNum(totalNowUsd, 2)}`;
        v1.className = 'mt-1.5 text-xl font-extrabold text-white';
      }
      if (s1) {
        s1.textContent = `${nowTotalRetPct >= 0 ? '+' : ''}${safeFmtNum(nowTotalRetPct, 2)}% (Inv: $${safeFmtNum(totalInvUsd, 2)})`;
        s1.className = 'mt-1 text-xs font-bold text-[#10B981]';
      }
    }

    if (kpi2Card) {
      const lbl2 = kpi2Card.querySelector('span');
      if (lbl2) {
        lbl2.textContent = 'Valor Simulado ($ Par.)';
        lbl2.className = 'text-[11px] font-semibold uppercase tracking-wider text-sky-400';
      }
      const v2 = document.getElementById('sim-kpi-sim-val');
      const s2 = document.getElementById('sim-kpi-sim-ret');
      if (v2) v2.textContent = `$${safeFmtNum(totalSimUsd, 2)}`;
      if (s2) s2.textContent = `${simTotalRetPct >= 0 ? '+' : ''}${safeFmtNum(simTotalRetPct, 2)}% · Bs. ${safeFmtNum(totalSimBs, 0)}`;
    }

    if (kpi3Card) {
      const lbl3 = kpi3Card.querySelector('span');
      if (lbl3) {
        lbl3.textContent = 'Delta vs. Hoy / Paralelo';
        lbl3.className = 'text-[11px] font-semibold uppercase tracking-wider text-[#60A5FA]';
      }
      const v3 = document.getElementById('sim-kpi-diff-val');
      const s3 = document.getElementById('sim-kpi-diff-sub');
      if (v3) {
        v3.textContent = `${diffVsNowUsd >= 0 ? '+' : '-'}$${safeFmtNum(Math.abs(diffVsNowUsd), 2)}`;
        v3.className = 'mt-1.5 text-xl font-extrabold text-[#60A5FA]';
      }
      if (s3) {
        s3.textContent = `vs. Paralelo: ${fxCoverageDiff >= 0 ? '+' : ''}${safeFmtNum(fxCoverageDiff, 1)}%`;
        s3.className = `mt-1 text-xs font-bold ${fxCoverageDiff >= 0 ? 'text-[#10B981]' : 'text-rose-400'}`;
      }
    }

    const badgesEl = document.getElementById('sim-chart-badges');
    if (badgesEl) {
      badgesEl.innerHTML = `
        <span class="rounded-full bg-slate-800 px-2.5 py-0.5 text-slate-200">Inv.: $${safeFmtNum(totalInvUsd, 0)}</span>
        <span class="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[#10B981]">Hoy: $${safeFmtNum(totalNowUsd, 0)}</span>
        <span class="rounded-full bg-blue-500/15 px-2.5 py-0.5 text-sky-300">Sim.: $${safeFmtNum(totalSimUsd, 0)}</span>
      `;
    }

    if (typeof Chart === 'undefined') return;
    if (charts.projection) charts.projection.destroy();
    const light = typeof isLightTheme === 'function' && isLightTheme();

    const labels = computedRows.length > 0 ? computedRows.map((r) => r.ticker) : ['Sin activos'];
    const invSeries = computedRows.length > 0 ? computedRows.map((r) => Number(r.invUsd.toFixed(2))) : [0];
    const nowSeries = computedRows.length > 0 ? computedRows.map((r) => Number(r.nowUsdNet.toFixed(2))) : [0];
    const simSeries = computedRows.length > 0 ? computedRows.map((r) => Number(r.simValUsd.toFixed(2))) : [0];

    charts.projection = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Invertido ($)',
            data: invSeries,
            backgroundColor: 'rgba(148, 163, 184, 0.55)',
            borderColor: '#94A3B8',
            borderWidth: 1,
            borderRadius: 5
          },
          {
            label: 'Valor Hoy ($)',
            data: nowSeries,
            backgroundColor: 'rgba(16, 185, 129, 0.75)',
            borderColor: '#10B981',
            borderWidth: 1,
            borderRadius: 5
          },
          {
            label: 'Valor Simulado ($)',
            data: simSeries,
            backgroundColor: 'rgba(37, 99, 235, 0.82)',
            borderColor: '#2563EB',
            borderWidth: 1,
            borderRadius: 5
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { labels: { color: light ? '#1E293B' : '#CBD5E1', font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: (c) => `${c.dataset.label}: $${safeFmtNum(c.parsed.y, 2)}`
            }
          }
        },
        scales: {
          x: { ticks: { color: light ? '#1E293B' : '#E2E8F0', font: { size: 11, weight: '600' } }, grid: { display: false } },
          y: { ticks: { color: light ? '#475569' : '#94A3B8', font: { size: 10 }, callback: (v) => `$${safeFmtNum(v, 0)}` }, grid: { color: 'rgba(148,163,184,0.08)' } }
        }
      }
    });
  }

  document.getElementById('mkt-sim-slider')?.addEventListener('input', renderProjection);
  document.getElementById('mkt-sim-fx-slider')?.addEventListener('input', renderProjection);
  document.getElementById('mkt-sim-months')?.addEventListener('input', () => {
    const m = getSimMonths();
    const s = document.getElementById('mkt-sim-months-slider');
    if (s) s.value = String(Math.min(60, m));
    renderProjection();
  });
  document.getElementById('mkt-sim-months-slider')?.addEventListener('input', (e) => {
    const inp = document.getElementById('mkt-sim-months');
    if (inp) inp.value = e.target.value;
    renderProjection();
  });
  document.querySelectorAll('[data-mkt-months]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = Number(btn.dataset.mktMonths || 6);
      const inp = document.getElementById('mkt-sim-months');
      const s = document.getElementById('mkt-sim-months-slider');
      if (inp) inp.value = m;
      if (s) s.value = String(Math.min(60, m));
      renderProjection();
    });
  });
  document.querySelectorAll('[data-mkt-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = document.getElementById('mkt-sim-slider');
      if (s) s.value = btn.dataset.mktPreset;
      renderProjection();
    });
  });
  document.getElementById('btn-mkt-sim-reset')?.addEventListener('click', () => {
    const s = document.getElementById('mkt-sim-slider');
    const fx = document.getElementById('mkt-sim-fx-slider');
    const mInp = document.getElementById('mkt-sim-months');
    const mSl = document.getElementById('mkt-sim-months-slider');
    if (s) s.value = '0';
    if (fx) fx.value = '0';
    if (mInp) mInp.value = '6';
    if (mSl) mSl.value = '6';
    perTickerOverridePct = {};
    renderProjection();
  });

  // === VS MODULES (VS 1, VS 2, MULTI-VS) ===
  function getTickerPriceTimeline(ticker, marketMap) {
    const tk = String(ticker || '').toUpperCase().trim();
    const todayStr = safeTodayStr();
    const mInfo = getUnifiedTickerMarket(tk, marketMap);
    const liveP = Number(mInfo.priceBs || 0);
    const byDate = new Map();

    if (Array.isArray(mInfo.history_20) && mInfo.history_20.length > 0) {
      const rawArr = mInfo.history_20;
      const n = rawArr.length;
      rawArr.forEach((item, idx) => {
        if (item && typeof item === 'object') {
          const d = String(item.date || item.d || item.fecha || '').slice(0, 10);
          const p = Number(item.price || item.p || item.close || item.cierre || item.price_bs || 0);
          if (d && p > 0) byDate.set(d, p);
        } else {
          const p = Number(item || 0);
          if (p > 0) {
            const dObj = new Date(todayStr + 'T00:00:00');
            const daysBack = (n - 1) - idx;
            dObj.setDate(dObj.getDate() - daysBack);
            byDate.set(dObj.toISOString().slice(0, 10), p);
          }
        }
      });
    }

    const localArr = (state?.priceHistory && Array.isArray(state.priceHistory[tk])) ? state.priceHistory[tk] : [];
    localArr.forEach((item) => {
      if (item && item.d && Number(item.p) > 0) {
        byDate.set(String(item.d).slice(0, 10), Number(item.p));
      }
    });

    if (liveP > 0) {
      byDate.set(todayStr, liveP);
    }

    return Array.from(byDate.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([d, p]) => ({ d, p }));
  }

  function getPriceAtOrBeforeFromTimeline(timeline, dateStr, fallbackPrice) {
    if (!Array.isArray(timeline) || timeline.length === 0) return Number(fallbackPrice || 0);
    let best = null;
    for (const item of timeline) {
      if (item.d <= dateStr && item.p > 0) best = item.p;
      else if (item.d > dateStr) break;
    }
    if (best !== null) return best;
    return timeline[0].p > 0 ? timeline[0].p : Number(fallbackPrice || 0);
  }

  function enumerateDatesRange(startStr, endStr) {
    if (!startStr || !endStr || startStr > endStr) return [endStr || safeTodayStr()];
    const out = [];
    const cur = new Date(startStr + 'T00:00:00');
    const end = new Date(endStr + 'T00:00:00');
    let guard = 0;
    while (cur <= end && guard < 366) {
      out.push(cur.toISOString().slice(0, 10));
      cur.setDate(cur.getDate() + 1);
      guard++;
    }
    if (out.length === 0 || out[out.length - 1] !== endStr) out.push(endStr);
    return out;
  }

  function getVsSession(stateKey) {
    if (!state) return null;
    const sess = state[stateKey];
    if (!sess || typeof sess !== 'object' || sess.active !== true) return null;
    if (sess.ownerId && typeof sbUser !== 'undefined' && sbUser && sbUser.id && sess.ownerId !== sbUser.id) {
      return null;
    }
    return sess;
  }

  function hydrateInputsFromSession(prefix, sess) {
    if (!sess) return;
    const tkAEl = document.getElementById(`${prefix}-ticker-a`);
    const tkBEl = document.getElementById(`${prefix}-ticker-b`);
    const shAEl = document.getElementById(`${prefix}-shares-a`);
    const shBEl = document.getElementById(`${prefix}-shares-b`);
    const prAEl = document.getElementById(`${prefix}-price-a`);
    const prBEl = document.getElementById(`${prefix}-price-b`);

    if (tkAEl && sess.tickerA && tkAEl.value !== sess.tickerA) tkAEl.value = sess.tickerA;
    if (tkBEl && sess.tickerB && tkBEl.value !== sess.tickerB) tkBEl.value = sess.tickerB;
    if (shAEl && sess.sharesA && document.activeElement !== shAEl) shAEl.value = sess.sharesA;
    if (shBEl && sess.sharesB && document.activeElement !== shBEl) shBEl.value = sess.sharesB;
    if (prAEl && sess.priceA && document.activeElement !== prAEl) prAEl.value = sess.priceA;
    if (prBEl && sess.priceB && document.activeElement !== prBEl) prBEl.value = sess.priceB;
  }

  function buildRealVsSeries(sess, tkA, tkB, entryA, entryB, curA, curB, marketMap) {
    const todayStr = safeTodayStr();
    const startStr = (sess && sess.startedAt) ? String(sess.startedAt).slice(0, 10) : todayStr;
    const dates = enumerateDatesRange(startStr, todayStr);

    const tlA = getTickerPriceTimeline(tkA, marketMap);
    const tlB = getTickerPriceTimeline(tkB, marketMap);

    const basePriceA = entryA > 0 ? entryA : (curA || 1);
    const basePriceB = entryB > 0 ? entryB : (curB || 1);

    const series = dates.map((d, idx) => {
      if (idx === 0) {
        return { date: d, retA: 0, retB: 0 };
      }
      const pA = d === todayStr ? curA : getPriceAtOrBeforeFromTimeline(tlA, d, basePriceA);
      const pB = d === todayStr ? curB : getPriceAtOrBeforeFromTimeline(tlB, d, basePriceB);
      const rA = basePriceA > 0 ? ((pA - basePriceA) / basePriceA) * 100 : 0;
      const rB = basePriceB > 0 ? ((pB - basePriceB) / basePriceB) * 100 : 0;
      return {
        date: d,
        retA: Number(rA.toFixed(2)),
        retB: Number(rB.toFixed(2))
      };
    });

    if (sess) {
      sess.history = series;
    }
    return series;
  }

  function renderSingleVs(prefix, stateKey, canvasId, existingChart) {
    const sess = getVsSession(stateKey);
    const isActive = Boolean(sess && sess.active === true);
    const marketMap = getMarketRowMap();

    if (isActive) {
      hydrateInputsFromSession(prefix, sess);
    }

    const tkAEl = document.getElementById(`${prefix}-ticker-a`);
    const tkBEl = document.getElementById(`${prefix}-ticker-b`);
    const shAEl = document.getElementById(`${prefix}-shares-a`);
    const shBEl = document.getElementById(`${prefix}-shares-b`);
    const prAEl = document.getElementById(`${prefix}-price-a`);
    const prBEl = document.getElementById(`${prefix}-price-b`);

    [tkAEl, tkBEl, shAEl, shBEl, prAEl, prBEl].forEach((el) => {
      if (el) el.disabled = isActive;
    });

    const startBtn = document.getElementById(`btn-${prefix}-start`);
    const stopBtn = document.getElementById(`btn-${prefix}-stop`);
    const statusBadge = document.getElementById(`${prefix}-session-status`);
    const winBadge = document.getElementById(`${prefix}-winner-badge`);

    if (startBtn) startBtn.classList.toggle('hidden', isActive);
    if (stopBtn) stopBtn.classList.toggle('hidden', !isActive);

    const defaultA = prefix === 'vs2' ? 'RST.B' : 'BVCC';
    const defaultB = prefix === 'vs2' ? 'MVZ.B' : 'BPV';
    const tkA = (isActive ? sess.tickerA : tkAEl?.value) || defaultA;
    const tkB = (isActive ? sess.tickerB : tkBEl?.value) || defaultB;
    const shA = Math.max(0.0001, Number((isActive ? sess.sharesA : shAEl?.value) || 1));
    const shB = Math.max(0.0001, Number((isActive ? sess.sharesB : shBEl?.value) || 1));

    const mA = getUnifiedTickerMarket(tkA, marketMap);
    const mB = getUnifiedTickerMarket(tkB, marketMap);
    const liveA = mA.priceBs;
    const liveB = mB.priceBs;

    if (prAEl && liveA > 0) prAEl.placeholder = `Hoy: Bs. ${safeFmtNum(liveA, 2)}`;
    if (prBEl && liveB > 0) prBEl.placeholder = `Hoy: Bs. ${safeFmtNum(liveB, 2)}`;

    const rawEntryA = Number((isActive ? sess.priceA : prAEl?.value) || 0);
    const rawEntryB = Number((isActive ? sess.priceB : prBEl?.value) || 0);
    const curA = liveA > 0 ? liveA : (rawEntryA || 1);
    const curB = liveB > 0 ? liveB : (rawEntryB || 1);

    const entryA = rawEntryA > 0 ? rawEntryA : curA;
    const entryB = rawEntryB > 0 ? rawEntryB : curB;

    const varTodayA = mA.changePct;
    const varTodayB = mB.changePct;

    const retA = entryA > 0 ? ((curA - entryA) / entryA) * 100 : 0;
    const retB = entryB > 0 ? ((curB - entryB) / entryB) * 100 : 0;

    // Usa siempre la tasa Paralelo actual para mantener consistencia con el cierre y KPIs
    const par = Math.max(1, Number(state.macro?.parallel || 1));

    const invUsdA = (shA * entryA) / par;
    const curUsdA = (shA * curA) / par;
    const diffUsdA = curUsdA - invUsdA;

    const invUsdB = (shB * entryB) / par;
    const curUsdB = (shB * curB) / par;
    const diffUsdB = curUsdB - invUsdB;

    let builtSeries = null;
    let dayNum = 1;
    if (isActive) {
      builtSeries = buildRealVsSeries(sess, tkA, tkB, entryA, entryB, curA, curB, marketMap);
      dayNum = Math.max(1, builtSeries.length);
    }

    if (statusBadge) {
      if (isActive) {
        statusBadge.textContent = `En curso desde ${sess.startedAt || safeTodayStr()} (Día ${dayNum})`;
        statusBadge.className = 'rounded-full bg-emerald-500/20 px-3 py-1 text-[11px] font-bold text-[#10B981] ring-1 ring-emerald-500/40';
      } else {
        statusBadge.textContent = 'Sin iniciar';
        statusBadge.className = 'rounded-full bg-slate-800/90 px-3 py-1 text-[11px] font-semibold text-slate-300';
      }
    }

    const spreadPct = Math.abs(retA - retB);
    const leaderTk = retA >= retB ? tkA : tkB;
    const leaderRet = retA >= retB ? retA : retB;

    if (winBadge) {
      winBadge.textContent = `Ganando: ${leaderTk} (${leaderRet >= 0 ? '+' : ''}${safeFmtNum(spreadPct, 2)}% arriba)`;
      winBadge.className = 'rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-extrabold text-[#10B981] ring-1 ring-emerald-500/30';
    }

    const logoA = document.getElementById(`${prefix}-logo-a`);
    const logoB = document.getElementById(`${prefix}-logo-b`);
    if (logoA && typeof getCompanyLogoHtml === 'function') logoA.innerHTML = getCompanyLogoHtml(tkA, 'sm');
    if (logoB && typeof getCompanyLogoHtml === 'function') logoB.innerHTML = getCompanyLogoHtml(tkB, 'sm');

    const stA = document.getElementById(`${prefix}-stats-a`);
    const stB = document.getElementById(`${prefix}-stats-b`);
    const renderLegStats = (el, entryBs, curBs, curUsd, varToday, retPct, sharesCount) => {
      if (!el) return;
      const varCls = varToday >= 0 ? 'text-[#10B981]' : 'text-rose-400';
      const retCls = retPct >= 0 ? 'text-[#10B981]' : 'text-rose-400';
      el.innerHTML = `
        <div class="flex items-center justify-between"><span class="text-slate-400">Entrada fija:</span><strong class="text-white">Bs. ${safeFmtNum(entryBs, 2)}</strong></div>
        <div class="flex items-center justify-between"><span class="text-slate-400">Precio hoy:</span><strong class="text-white">Bs. ${safeFmtNum(curBs, 2)} ($${safeFmtNum(curUsd, 2)})</strong></div>
        <div class="flex items-center justify-between"><span class="text-slate-400">Var. hoy:</span><strong class="${varCls}">${varToday >= 0 ? '+' : ''}${safeFmtNum(varToday, 2)}%</strong></div>
        <div class="flex items-center justify-between"><span class="text-slate-400">Simulación (${sharesCount} tít.):</span><strong class="${retCls}">$${safeFmtNum(curUsd, 2)} (${retPct >= 0 ? '+' : ''}${safeFmtNum(retPct, 2)}%)</strong></div>
      `;
    };
    renderLegStats(stA, entryA, curA, curUsdA, varTodayA, retA, shA);
    renderLegStats(stB, entryB, curB, curUsdB, varTodayB, retB, shB);

    const sumBox = document.getElementById(`${prefix}-summary-box`);
    if (sumBox) {
      const titleSuffix = prefix === 'vs2' ? ' 2' : '';
      const rightNote = prefix === 'vs2' ? 'Rendimiento % independiente de la cantidad' : 'El % mide el rendimiento del precio (independiente de la cantidad)';
      const cardA = (tk, sh, invU, curU, diffU, rPct, colCls) => `
        <div class="rounded-xl border border-slate-800 bg-slate-900/80 p-3 space-y-1">
          <div class="flex items-center justify-between">
            <strong class="${colCls}">${tk} <span class="text-[11px] font-normal text-slate-400">(${sh} tít.)</span></strong>
            <span class="font-bold text-slate-200">${rPct >= 0 ? '+' : ''}${safeFmtNum(rPct, 2)}%</span>
          </div>
          <div class="text-[11px] text-slate-400">Base: $${safeFmtNum(invU, 2)} → Hoy: <strong class="text-white">$${safeFmtNum(curU, 2)}</strong></div>
          <div class="text-[11px] font-bold ${diffU >= 0 ? 'text-[#10B981]' : 'text-rose-400'}">Resultado: ${diffU >= 0 ? '+' : '-'}$${safeFmtNum(Math.abs(diffU), 2)} (${rPct >= 0 ? '+' : ''}${safeFmtNum(rPct, 2)}%)</div>
        </div>`;
      sumBox.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 pb-1">
          <span class="text-[10px] font-extrabold uppercase tracking-wider text-slate-300">RESUMEN COMPARATIVO VS${titleSuffix}</span>
          <span class="text-[10px] text-slate-400">${rightNote}</span>
        </div>
        <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          ${cardA(tkA, shA, invUsdA, curUsdA, diffUsdA, retA, 'text-[#10B981]')}
          ${cardA(tkB, shB, invUsdB, curUsdB, diffUsdB, retB, 'text-sky-400')}
        </div>
        <div class="pt-1 text-[11px] font-semibold text-amber-300">
          🏆 Va ganando ${leaderTk} con ${retA >= retB ? (retA >= 0 ? '+' : '') + safeFmtNum(retA, 2) : (retB >= 0 ? '+' : '') + safeFmtNum(retB, 2)}% (+${safeFmtNum(spreadPct, 2)}% por encima de ${retA >= retB ? tkB : tkA}).
        </div>`;
    }

    const ctx = document.getElementById(canvasId);
    if (!ctx || typeof Chart === 'undefined') return existingChart;
    if (existingChart) existingChart.destroy();
    const light = typeof isLightTheme === 'function' && isLightTheme();

    let labels = ['Entrada', 'Hoy (En vivo)'];
    let seriesA = [0, Number(retA.toFixed(2))];
    let seriesB = [0, Number(retB.toFixed(2))];

    if (isActive && Array.isArray(builtSeries) && builtSeries.length >= 1) {
      if (builtSeries.length === 1) {
        labels = [sess.startedAt || 'Inicio', 'Hoy (En vivo)'];
        seriesA = [0, Number(retA.toFixed(2))];
        seriesB = [0, Number(retB.toFixed(2))];
      } else {
        labels = builtSeries.map((h) => h.date);
        seriesA = builtSeries.map((h) => Number(h.retA || 0));
        seriesB = builtSeries.map((h) => Number(h.retB || 0));
      }
    }

    return new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label: `${tkA} (%)`, data: seriesA, borderColor: '#10B981', backgroundColor: 'rgba(16,185,129,0.1)', tension: 0.25, borderWidth: 2.2 },
          { label: `${tkB} (%)`, data: seriesB, borderColor: '#38BDF8', backgroundColor: 'rgba(56,189,248,0.1)', tension: 0.25, borderWidth: 2.2 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: { labels: { color: light ? '#1E293B' : '#CBD5E1', font: { size: 11 } } } },
        scales: {
          x: { ticks: { color: light ? '#475569' : '#94A3B8', font: { size: 10 } }, grid: { color: 'rgba(148,163,184,0.06)' } },
          y: { ticks: { color: light ? '#475569' : '#94A3B8', font: { size: 10 }, callback: (v) => `${Number(Number(v).toFixed(2))}%` }, grid: { color: 'rgba(148,163,184,0.06)' } }
        }
      }
    });
  }

  function startSingleVs(prefix, stateKey, renderFn) {
    const marketMap = getMarketRowMap();
    const tkA = document.getElementById(`${prefix}-ticker-a`)?.value || 'BVCC';
    const tkB = document.getElementById(`${prefix}-ticker-b`)?.value || 'BPV';
    const shA = Math.max(0.0001, Number(document.getElementById(`${prefix}-shares-a`)?.value || 1));
    const shB = Math.max(0.0001, Number(document.getElementById(`${prefix}-shares-b`)?.value || 1));
    const liveA = getUnifiedTickerMarket(tkA, marketMap).priceBs;
    const liveB = getUnifiedTickerMarket(tkB, marketMap).priceBs;
    const rawPrA = Number(document.getElementById(`${prefix}-price-a`)?.value || 0);
    const rawPrB = Number(document.getElementById(`${prefix}-price-b`)?.value || 0);
    const priceA = rawPrA > 0 ? rawPrA : (liveA || 1);
    const priceB = rawPrB > 0 ? rawPrB : (liveB || 1);
    const todayStr = safeTodayStr();
    const par = Math.max(1, Number(state.macro?.parallel || 1));

    state[stateKey] = {
      active: true,
      ownerId: (typeof sbUser !== 'undefined' && sbUser && sbUser.id) ? sbUser.id : null,
      startedAt: todayStr,
      startParallel: par,
      tickerA: tkA,
      tickerB: tkB,
      sharesA: shA,
      sharesB: shB,
      priceA,
      priceB,
      history: [{ date: todayStr, retA: 0, retB: 0 }]
    };
    if (typeof saveState === 'function') saveState();
    renderFn();
    if (typeof showToast === 'function') showToast(`Duelo ${tkA} vs ${tkB} iniciado y guardado en tu cuenta.`);
  }

  function stopSingleVs(prefix, stateKey, renderFn) {
    state[stateKey] = null;
    if (typeof saveState === 'function') saveState();
    renderFn();
    if (typeof showToast === 'function') showToast('Duelo reiniciado.');
  }

  function renderVsStocks() {
    vsChart1 = renderSingleVs('vs', 'vsSession', 'chart-vs-stocks', vsChart1);
  }
  function renderVs2Stocks() {
    vsChart2 = renderSingleVs('vs2', 'vs2Session', 'chart-vs-stocks-2', vsChart2);
  }

  document.getElementById('btn-vs-start')?.addEventListener('click', () => startSingleVs('vs', 'vsSession', renderVsStocks));
  document.getElementById('btn-vs-stop')?.addEventListener('click', () => stopSingleVs('vs', 'vsSession', renderVsStocks));
  document.getElementById('btn-vs2-start')?.addEventListener('click', () => startSingleVs('vs2', 'vs2Session', renderVs2Stocks));
  document.getElementById('btn-vs2-stop')?.addEventListener('click', () => stopSingleVs('vs2', 'vs2Session', renderVs2Stocks));

  function getMultiSession() {
    if (!state) return { active: false, startedAt: null, items: [] };
    if (state.vsMultiSession && typeof state.vsMultiSession === 'object') {
      if (!Array.isArray(state.vsMultiSession.items)) state.vsMultiSession.items = [];
      return state.vsMultiSession;
    }
    if (Array.isArray(state.vsMultiItems) && state.vsMultiItems.length > 0) {
      state.vsMultiSession = { active: false, startedAt: null, items: state.vsMultiItems };
      return state.vsMultiSession;
    }
    state.vsMultiSession = { active: false, startedAt: null, items: [] };
    return state.vsMultiSession;
  }

  function ensureMultiSelectPlaceholder() {
    const sel = document.getElementById('vsm-add-ticker');
    if (!sel) return;
    if (!sel.querySelector('option[value=""]')) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '— Selecciona una acción BVC —';
      sel.insertBefore(opt, sel.firstChild);
    }
    if (!sel.dataset.userPicked) {
      sel.value = '';
    }
  }

  function renderVsMulti() {
    ensureMultiSelectPlaceholder();
    const sess = getMultiSession();
    const items = sess.items;
    const isActive = Boolean(sess.active);
    const marketMap = getMarketRowMap();

    const listEl = document.getElementById('vsm-items-list');
    const rankBox = document.getElementById('vsm-ranking-box');
    const winBadge = document.getElementById('vsm-winner-badge');
    const statusBadge = document.getElementById('vsm-session-status');
    const startBtn = document.getElementById('btn-vsm-start');
    const stopBtn = document.getElementById('btn-vsm-stop');
    const ctx = document.getElementById('chart-vs-multi');
    const par = Math.max(1, Number(state.macro?.parallel || 1));

    if (startBtn) startBtn.classList.toggle('hidden', isActive);
    if (stopBtn) stopBtn.classList.toggle('hidden', !isActive && items.length === 0);
    if (statusBadge) {
      if (isActive) {
        statusBadge.textContent = `En curso desde ${sess.startedAt || safeTodayStr()}`;
        statusBadge.className = 'rounded-full bg-emerald-500/20 px-3 py-1 text-[11px] font-bold text-[#10B981] ring-1 ring-emerald-500/40';
      } else {
        statusBadge.textContent = 'Sin iniciar';
        statusBadge.className = 'rounded-full bg-slate-800/90 px-3 py-1 text-[11px] font-semibold text-slate-300';
      }
    }

    const addSel = document.getElementById('vsm-add-ticker');
    const addPriceInp = document.getElementById('vsm-add-price');
    if (addSel && addPriceInp) {
      const tk = addSel.value;
      const lp = tk ? getUnifiedTickerMarket(tk, marketMap).priceBs : 0;
      addPriceInp.placeholder = lp > 0 ? `Hoy: Bs. ${safeFmtNum(lp, 2)}` : 'Precio hoy';
    }

    if (items.length === 0) {
      if (listEl) {
        listEl.innerHTML = '<div class="rounded-xl border border-dashed border-slate-700 bg-slate-900/40 p-4 text-center text-xs text-slate-400">No hay acciones en este duelo todavía.<br/>Elige tu primera empresa arriba y pulsa <strong class="text-amber-300">+ Añadir</strong>.</div>';
      }
      if (winBadge) winBadge.textContent = 'Elige tu primera acción';
      if (rankBox) rankBox.innerHTML = '<div class="text-center text-slate-400">Añade 2 o más acciones para comenzar la comparativa Multi-VS.</div>';
      if (vsMultiChart) { vsMultiChart.destroy(); vsMultiChart = null; }
      return;
    }

    const computed = items.map((it, idx) => {
      const mInfo = getUnifiedTickerMarket(it.ticker, marketMap);
      const liveBs = mInfo.priceBs > 0 ? mInfo.priceBs : Number(it.entryPrice || 1);
      const entryBs = Number(it.entryPrice || liveBs || 1);
      const retPct = entryBs > 0 ? ((liveBs - entryBs) / entryBs) * 100 : 0;
      const startUsd = (Number(it.shares || 1) * entryBs) / par;
      const curUsd = (Number(it.shares || 1) * liveBs) / par;
      const color = MULTI_COLORS[idx % MULTI_COLORS.length];
      return { ...it, liveBs, entryBs, retPct, startUsd, curUsd, diffUsd: curUsd - startUsd, color };
    });

    if (listEl) {
      listEl.innerHTML = computed.map((c, idx) => {
        const logo = typeof getCompanyLogoHtml === 'function' ? getCompanyLogoHtml(c.ticker, 'sm') : '';
        const retCls = c.retPct >= 0 ? 'text-[#10B981]' : 'text-rose-400';
        return `<div class="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs">
          <div class="flex items-center gap-2 min-w-0">
            <span class="h-2.5 w-2.5 rounded-full shrink-0" style="background:${c.color}"></span>
            ${logo}
            <div class="min-w-0">
              <div class="font-bold text-white truncate">${c.ticker} <span class="text-[10px] font-normal text-slate-400">(${c.shares} tít.)</span></div>
              <div class="text-[10px] text-slate-400">Entrada fija: Bs. ${safeFmtNum(c.entryBs, 2)} · Hoy: Bs. ${safeFmtNum(c.liveBs, 2)}</div>
            </div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <div class="text-right">
              <div class="font-extrabold ${retCls}">${c.retPct >= 0 ? '+' : ''}${safeFmtNum(c.retPct, 2)}%</div>
              <div class="text-[10px] text-slate-300">$${safeFmtNum(c.startUsd, 2)} → <strong>$${safeFmtNum(c.curUsd, 2)}</strong></div>
            </div>
            <button type="button" data-vsm-del="${idx}" class="rounded bg-rose-500/20 px-1.5 py-0.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/30">×</button>
          </div>
        </div>`;
      }).join('');
    }

    const ranked = [...computed].sort((a, b) => b.retPct - a.retPct);
    if (winBadge && ranked[0]) {
      winBadge.textContent = `Líder: ${ranked[0].ticker} (${ranked[0].retPct >= 0 ? '+' : ''}${safeFmtNum(ranked[0].retPct, 2)}%)`;
    }

    if (rankBox) {
      rankBox.innerHTML = `<div class="flex items-center justify-between text-[11px] font-extrabold text-amber-300 mb-1.5"><span>RANKING MULTI-VS (${computed.length} ${computed.length === 1 ? 'ACCIÓN' : 'ACCIONES'})</span><span class="text-slate-400 font-normal">Ordenado por rendimiento %</span></div>` +
        ranked.map((r, i) => {
          const fullName = (typeof KNOWN_NAMES !== 'undefined' && KNOWN_NAMES[r.ticker]) || r.ticker;
          const retCls = r.retPct >= 0 ? 'text-[#10B981]' : 'text-rose-400';
          return `<div class="flex items-center justify-between rounded-lg bg-slate-900/70 px-2.5 py-1.5">
            <div class="flex items-center gap-2 min-w-0">
              <span class="font-extrabold text-slate-400">#${i + 1}</span>
              <span class="h-2 w-2 rounded-full shrink-0" style="background:${r.color}"></span>
              <strong class="text-white">${r.ticker}</strong>
              <span class="truncate text-[11px] text-slate-400">${fullName}</span>
            </div>
            <div class="flex items-center gap-3 shrink-0">
              <span class="text-slate-300">$${safeFmtNum(r.curUsd, 2)} (${r.diffUsd >= 0 ? '+' : '-'}$${safeFmtNum(Math.abs(r.diffUsd), 2)})</span>
              <span class="font-extrabold ${retCls}">${r.retPct >= 0 ? '+' : ''}${safeFmtNum(r.retPct, 2)}%</span>
            </div>
          </div>`;
        }).join('');
    }

    if (ctx && typeof Chart !== 'undefined') {
      if (vsMultiChart) vsMultiChart.destroy();
      const light = typeof isLightTheme === 'function' && isLightTheme();
      const todayStr = safeTodayStr();
      const startStr = isActive && sess.startedAt ? String(sess.startedAt).slice(0, 10) : todayStr;
      const dates = isActive ? enumerateDatesRange(startStr, todayStr) : [];

      let labels = ['Entrada', 'Hoy (En vivo)'];
      let datasets = computed.map((c) => ({
        label: `${c.ticker} (%)`,
        data: [0, Number(c.retPct.toFixed(2))],
        borderColor: c.color,
        backgroundColor: 'transparent',
        tension: 0.25,
        borderWidth: 2.2
      }));

      if (isActive && dates.length >= 2) {
        labels = dates;
        datasets = computed.map((c) => {
          const tl = getTickerPriceTimeline(c.ticker, marketMap);
          const baseP = c.entryBs;
          return {
            label: `${c.ticker} (%)`,
            data: dates.map((d, idx) => {
              if (idx === 0) return 0;
              const p = d === todayStr ? c.liveBs : getPriceAtOrBeforeFromTimeline(tl, d, baseP);
              const r = baseP > 0 ? ((p - baseP) / baseP) * 100 : 0;
              return Number(r.toFixed(2));
            }),
            borderColor: c.color,
            backgroundColor: 'transparent',
            tension: 0.25,
            borderWidth: 2.2
          };
        });
      }

      vsMultiChart = new Chart(ctx, {
        type: 'line',
        data: { labels, datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { labels: { color: light ? '#1E293B' : '#CBD5E1', font: { size: 11 } } } },
          scales: {
            x: { ticks: { color: light ? '#475569' : '#94A3B8', font: { size: 10 } }, grid: { color: 'rgba(148,163,184,0.06)' } },
            y: { ticks: { color: light ? '#475569' : '#94A3B8', font: { size: 10 }, callback: (v) => `${Number(Number(v).toFixed(2))}%` }, grid: { color: 'rgba(148,163,184,0.06)' } }
          }
        }
      });
    }
  }

  document.getElementById('vsm-add-ticker')?.addEventListener('change', (e) => {
    e.target.dataset.userPicked = '1';
    renderVsMulti();
  });

  document.getElementById('btn-vsm-add')?.addEventListener('click', () => {
    const marketMap = getMarketRowMap();
    const sel = document.getElementById('vsm-add-ticker');
    const tk = (sel?.value || '').toUpperCase().trim();
    if (!tk) {
      if (typeof showToast === 'function') showToast('Selecciona primero una acción BVC.', 'error');
      return;
    }
    const shares = Math.max(0.0001, Number(document.getElementById('vsm-add-shares')?.value || 1));
    const rawPrice = Number(document.getElementById('vsm-add-price')?.value || 0);
    const liveBs = getUnifiedTickerMarket(tk, marketMap).priceBs;
    const entryPrice = rawPrice > 0 ? rawPrice : (liveBs || 1);
    const sess = getMultiSession();
    if (sess.items.some((x) => x.ticker === tk)) {
      if (typeof showToast === 'function') showToast(`${tk} ya está en el duelo Multi-VS.`, 'error');
      return;
    }
    sess.items.push({ ticker: tk, shares, entryPrice });
    state.vsMultiItems = sess.items;
    if (typeof saveState === 'function') saveState();
    if (document.getElementById('vsm-add-price')) document.getElementById('vsm-add-price').value = '';
    renderVsMulti();
  });

  document.getElementById('vsm-items-list')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-vsm-del]');
    if (!btn) return;
    const idx = Number(btn.dataset.vsmDel);
    const sess = getMultiSession();
    if (idx >= 0 && idx < sess.items.length) {
      sess.items.splice(idx, 1);
      state.vsMultiItems = sess.items;
      if (typeof saveState === 'function') saveState();
      renderVsMulti();
    }
  });

  document.getElementById('btn-vsm-start')?.addEventListener('click', () => {
    const sess = getMultiSession();
    if (sess.items.length < 2) {
      if (typeof showToast === 'function') showToast('Añade al menos 2 acciones para iniciar el Multi-VS.', 'error');
      return;
    }
    sess.active = true;
    sess.startedAt = safeTodayStr();
    state.vsMultiSession = sess;
    if (typeof saveState === 'function') saveState();
    renderVsMulti();
    if (typeof showToast === 'function') showToast('Batalla Multi-VS iniciada y guardada.');
  });

  document.getElementById('btn-vsm-stop')?.addEventListener('click', () => {
    state.vsMultiSession = { active: false, startedAt: null, items: [] };
    state.vsMultiItems = [];
    if (typeof saveState === 'function') saveState();
    renderVsMulti();
    if (typeof showToast === 'function') showToast('Multi-VS reiniciado.');
  });

  ['vs-ticker-a', 'vs-ticker-b', 'vs-shares-a', 'vs-shares-b', 'vs-price-a', 'vs-price-b'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', renderVsStocks);
    document.getElementById(id)?.addEventListener('change', renderVsStocks);
  });
  ['vs2-ticker-a', 'vs2-ticker-b', 'vs2-shares-a', 'vs2-shares-b', 'vs2-price-a', 'vs2-price-b'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', renderVs2Stocks);
    document.getElementById(id)?.addEventListener('change', renderVs2Stocks);
  });

  window.renderProjection = renderProjection;
  window.renderVsStocks = renderVsStocks;
  window.renderVs2Stocks = renderVs2Stocks;
  window.renderVsMulti = renderVsMulti;
})();
