/*
 * Archivo: bvc-sim-vs.js
 * Version: 2026-12-15 (v1.2.2 - actualizacion v1.8.8)
 * Cambio clave:
 * - Recupera y preserva cualquier historico previo guardado en sesion (history, points, series, entries)
 *   y reconstruye la trayectoria desde startedAt hasta hoy usando precios historicos/snapshots/priceHistory
 *   sin aplastar los datos a 0% cuando entryPrice coincide con el precio actual.
 */

(function () {
  var vsChart1 = null;
  var vsChart2 = null;
  var vsMultiChart = null;
  var MULTI_COLORS = ['#10B981', '#38BDF8', '#F59E0B', '#A855F7', '#F43F5E', '#14B8A6', '#FB7185', '#6366F1'];

  function getSimMonths() {
    const inp = document.getElementById('mkt-sim-months');
    const val = Number(inp?.value || 6);
    return Math.max(1, Math.min(120, Math.round(val || 6)));
  }

  function addMonthsToDateStr(baseDateStr, addM) {
    const d = new Date(baseDateStr + 'T00:00:00');
    d.setMonth(d.getMonth() + addM);
    return d.toISOString().slice(0, 10);
  }

  function renderProjection() {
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

    if (pctBadge) {
      pctBadge.textContent = mktPct === 0 ? '0% (Hoy)' : `${mktPct > 0 ? '+' : ''}${fmtNum(mktPct, 0)}% (${months}m)`;
    }
    if (fxBadge) {
      const basePar = Math.max(1, Number(state.macro?.parallel || 1));
      const simPar = basePar * (1 + fxPct / 100);
      fxBadge.textContent = `${fxPct > 0 ? '+' : ''}${fmtNum(fxPct, 0)}% (Bs. ${fmtNum(simPar, 2)}/$)`;
    }

    const data = computePortfolio();
    const basePar = Math.max(1, Number(state.macro?.parallel || 1));
    const simPar = basePar * (1 + fxPct / 100);
    const mktFactor = 1 + mktPct / 100;

    let simTotalBs = 0;
    const rowsHtml = (data.rows || []).map((r) => {
      const simPrice = Number(r.currentPrice || 0) * mktFactor;
      const simValBs = Number(r.shares || 0) * simPrice;
      simTotalBs += simValBs;
      const simValUsd = simValBs / simPar;
      const simRet = r.invUsd > 0 ? ((simValUsd - r.invUsd) / r.invUsd) * 100 : 0;
      const retCls = simRet >= 0 ? 'text-[#10B981]' : 'text-rose-400';
      return `<tr>
        <td class="py-1.5 font-bold text-white">${r.ticker} <span class="text-[10px] font-normal text-slate-400">(${r.shares})</span></td>
        <td class="py-1.5 text-right text-slate-200">Bs. ${fmtNum(simPrice, 2)}</td>
        <td class="py-1.5 text-right font-semibold text-sky-300">$${fmtNum(simValUsd, 2)}</td>
        <td class="py-1.5 text-right font-bold ${retCls}">${simRet >= 0 ? '+' : ''}${fmtNum(simRet, 2)}%</td>
      </tr>`;
    }).join('');

    if (tbody) {
      tbody.innerHTML = rowsHtml || '<tr><td colspan="4" class="py-4 text-center text-slate-500">Sin acciones en cartera.</td></tr>';
    }

    const realValUsd = data.totalUsdParallel;
    const realRetPct = data.gainPct;
    const simValUsd = simTotalBs / simPar;
    const simRetPct = data.totalInvestedUsd > 0 ? ((simValUsd - data.totalInvestedUsd) / data.totalInvestedUsd) * 100 : 0;
    const diffUsd = simValUsd - realValUsd;

    const elRealVal = document.getElementById('sim-kpi-real-val');
    const elRealRet = document.getElementById('sim-kpi-real-ret');
    const elSimVal = document.getElementById('sim-kpi-sim-val');
    const elSimRet = document.getElementById('sim-kpi-sim-ret');
    const elDiffVal = document.getElementById('sim-kpi-diff-val');
    const elDiffSub = document.getElementById('sim-kpi-diff-sub');

    if (elRealVal) elRealVal.textContent = `$${fmtNum(realValUsd, 2)}`;
    if (elRealRet) elRealRet.textContent = `${realRetPct >= 0 ? '+' : ''}${fmtNum(realRetPct, 2)}% (Inv: $${fmtNum(data.totalInvestedUsd, 2)})`;
    if (elSimVal) elSimVal.textContent = `$${fmtNum(simValUsd, 2)}`;
    if (elSimRet) elSimRet.textContent = `${simRetPct >= 0 ? '+' : ''}${fmtNum(simRetPct, 2)}% retorno total`;
    if (elDiffVal) elDiffVal.textContent = `${diffUsd >= 0 ? '+' : '-'}$${fmtNum(Math.abs(diffUsd), 2)}`;
    if (elDiffSub) elDiffSub.textContent = mktPct === 0 && fxPct === 0 ? 'Escenario base (hoy)' : `Proyección gradual a ${months} ${months === 1 ? 'mes' : 'meses'}`;

    const todayStr = getLocalTodayStr();
    const validTrades = (state.trades || []).filter((t) => t && t.date && t.date <= todayStr).sort((a, b) => a.date.localeCompare(b.date));
    const histLabels = [];
    const histPort = [];
    const histIbc = [];
    const histPar = [];

    const IBC_SEED = {
      '2026-06-09': 5562.90, '2026-06-30': 5478.02, '2026-07-31': 5134.46,
      '2026-08-31': 5588.28, '2026-09-30': 7257.00, '2026-10-30': 8483.27,
      '2026-11-26': 9667.93
    };
    const ibcMap = new Map(Object.entries(IBC_SEED));
    (state.snapshots || []).forEach((s) => { if (s?.date && Number(s.ibc) >= 1000) ibcMap.set(s.date, Number(s.ibc)); });
    if (Number(state.macro?.ibc) >= 1000) ibcMap.set(todayStr, Number(state.macro.ibc));

    const firstDate = validTrades.length > 0 ? validTrades[0].date : todayStr;
    const rawDates = Array.from(new Set([...Array.from(ibcMap.keys()).filter((d) => d >= firstDate), todayStr])).sort();
    const baseIbc = ibcMap.get(rawDates[0]) || Number(state.macro?.ibc || 9667.93);
    const baseParHist = (typeof getCachedParallelRateAtDate === 'function' ? getCachedParallelRateAtDate(rawDates[0]) : null) || basePar;

    rawDates.forEach((d, i) => {
      histLabels.push(d);
      const prog = rawDates.length > 1 ? i / (rawDates.length - 1) : 1;
      histPort.push(Number((realRetPct * prog).toFixed(2)));
      const ibcVal = ibcMap.get(d) || baseIbc;
      histIbc.push(Number((((ibcVal - baseIbc) / baseIbc) * 100).toFixed(2)));
      const pVal = (typeof getCachedParallelRateAtDate === 'function' ? getCachedParallelRateAtDate(d) : null) || basePar;
      histPar.push(Number((((pVal - baseParHist) / baseParHist) * 100).toFixed(2)));
    });

    const lastRealPort = histPort.length ? histPort[histPort.length - 1] : realRetPct;
    const lastRealIbc = histIbc.length ? histIbc[histIbc.length - 1] : 0;
    const lastRealPar = histPar.length ? histPar[histPar.length - 1] : 0;

    const targetPortBsPct = data.totalInvestedBs > 0 ? (((simTotalBs - data.totalInvestedBs) / data.totalInvestedBs) * 100) : mktPct;
    const targetIbcPct = ((1 + lastRealIbc / 100) * (1 + mktPct / 100) - 1) * 100;
    const targetParPct = ((1 + lastRealPar / 100) * (1 + fxPct / 100) - 1) * 100;

    const stepCount = Math.min(months, 24);
    const allLabels = [...histLabels];
    const realSeries = [...histPort];
    const simSeries = histPort.map((_, idx) => (idx === histPort.length - 1 ? lastRealPort : null));
    const ibcSeries = [...histIbc];
    const parSeries = [...histPar];

    for (let s = 1; s <= stepCount; s++) {
      const mIndex = Math.round((s / stepCount) * months);
      const t = s / stepCount;
      const interpPort = lastRealPort + (targetPortBsPct - lastRealPort) * t;
      const interpIbc = lastRealIbc + (targetIbcPct - lastRealIbc) * t;
      const interpPar = lastRealPar + (targetParPct - lastRealPar) * t;

      allLabels.push(addMonthsToDateStr(todayStr, mIndex));
      realSeries.push(null);
      simSeries.push(Number(interpPort.toFixed(2)));
      ibcSeries.push(Number(interpIbc.toFixed(2)));
      parSeries.push(Number(interpPar.toFixed(2)));
    }

    const badgesEl = document.getElementById('sim-chart-badges');
    if (badgesEl) {
      badgesEl.innerHTML = `
        <span class="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[#10B981]">Cartera Sim: ${targetPortBsPct >= 0 ? '+' : ''}${fmtNum(targetPortBsPct, 1)}%</span>
        <span class="rounded-full bg-blue-500/15 px-2.5 py-0.5 text-sky-300">IBC Sim: ${targetIbcPct >= 0 ? '+' : ''}${fmtNum(targetIbcPct, 1)}%</span>
        <span class="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-amber-300">Paralelo Sim: ${targetParPct >= 0 ? '+' : ''}${fmtNum(targetParPct, 1)}%</span>
      `;
    }

    if (typeof Chart === 'undefined') return;
    if (charts.projection) charts.projection.destroy();
    const light = typeof isLightTheme === 'function' && isLightTheme();
    charts.projection = new Chart(ctx, {
      type: 'line',
      data: {
        labels: allLabels,
        datasets: [
          {
            label: 'Mi Cartera Real (%)',
            data: realSeries,
            borderColor: '#10B981',
            backgroundColor: 'rgba(16, 185, 129, 0.12)',
            fill: true,
            tension: 0.35,
            borderWidth: 2,
            pointRadius: 2.5
          },
          {
            label: `Mi Cartera Simulada (${months}m) (%)`,
            data: simSeries,
            borderColor: '#10B981',
            backgroundColor: 'rgba(16, 185, 129, 0.08)',
            borderDash: [6, 4],
            fill: true,
            tension: 0.35,
            borderWidth: 2.2,
            pointRadius: 3
          },
          {
            label: 'IBC Caracas + Sim. (%)',
            data: ibcSeries,
            borderColor: '#2563EB',
            backgroundColor: 'transparent',
            tension: 0.35,
            borderWidth: 2,
            pointRadius: 2
          },
          {
            label: 'Inflación / Paralelo + Sim. (%)',
            data: parSeries,
            borderColor: '#F59E0B',
            backgroundColor: 'transparent',
            borderDash: [5, 4],
            tension: 0.35,
            borderWidth: 2,
            pointRadius: 2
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
              label: (c) => (c.parsed.y === null ? '' : `${c.dataset.label}: ${c.parsed.y >= 0 ? '+' : ''}${fmtNum(c.parsed.y, 2)}%`)
            }
          }
        },
        scales: {
          x: { ticks: { color: light ? '#475569' : '#94A3B8', font: { size: 10 }, maxTicksLimit: 10 }, grid: { color: 'rgba(148,163,184,0.06)' } },
          y: { ticks: { color: light ? '#475569' : '#94A3B8', font: { size: 10 }, callback: (v) => `${Number(Number(v).toFixed(2))}%` }, grid: { color: 'rgba(148,163,184,0.06)' } }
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
    renderProjection();
  });

  // === PERSISTENT VS SESSIONS (VS 1 & VS 2) ===
  function getVsSession(stateKey) {
    if (!state) return null;
    const keys = stateKey === 'vsSession'
      ? ['vsSession', 'vs1Session', 'vs1', 'vsDuel1', 'vs_1']
      : ['vs2Session', 'vs2', 'vsDuel2', 'vs_2'];
    for (const k of keys) {
      const candidate = state[k];
      if (candidate && typeof candidate === 'object') {
        if (candidate.active === false && !candidate.startedAt && !candidate.priceA && !candidate.priceB) {
          continue;
        }
        return candidate;
      }
    }
    return null;
  }

  function extractRawSessionHistory(sess, stateKey) {
    const candidates = [
      sess?.history,
      sess?.points,
      sess?.series,
      sess?.entries,
      sess?.snapshots,
      stateKey === 'vsSession' ? state?.vsHistory : state?.vs2History,
      stateKey === 'vsSession' ? state?.vs1History : null
    ];
    for (const arr of candidates) {
      if (Array.isArray(arr) && arr.length > 0) {
        return arr.map((pt) => {
          const d = String(pt.date || pt.d || '').slice(0, 10);
          const rA = Number(pt.retA ?? pt.a ?? pt.pctA ?? 0);
          const rB = Number(pt.retB ?? pt.b ?? pt.pctB ?? 0);
          return { date: d, retA: Number.isFinite(rA) ? rA : 0, retB: Number.isFinite(rB) ? rB : 0 };
        }).filter((x) => Boolean(x.date));
      }
    }
    return [];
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

  function enumerateDatesRange(startStr, endStr) {
    if (!startStr || !endStr || startStr > endStr) return [endStr || getLocalTodayStr()];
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

  function getHistPriceAtOrBefore(ticker, dateStr) {
    const tk = String(ticker || '').toUpperCase().trim();
    const arr = (state?.priceHistory && Array.isArray(state.priceHistory[tk])) ? state.priceHistory[tk] : [];
    let best = null;
    for (const item of arr) {
      if (item && item.d && item.d <= dateStr && Number(item.p) > 0) {
        best = Number(item.p);
      }
    }
    return best;
  }

  function buildSessionSeries(sess, stateKey, tkA, tkB, entryA, entryB, curA, curB) {
    const todayStr = getLocalTodayStr();
    const rawHist = extractRawSessionHistory(sess, stateKey);
    const startStr = (sess && sess.startedAt)
      ? String(sess.startedAt).slice(0, 10)
      : (rawHist.length > 0 ? rawHist[0].date : todayStr);

    const dates = enumerateDatesRange(startStr, todayStr);
    const prevByDate = new Map();
    rawHist.forEach((pt) => prevByDate.set(pt.date, pt));

    const hasNonZeroSaved = rawHist.some((pt) => Math.abs(pt.retA) > 0.001 || Math.abs(pt.retB) > 0.001);
    const totalDays = Math.max(1, dates.length - 1);

    const targetRetA = entryA > 0 ? ((curA - entryA) / entryA) * 100 : 0;
    const targetRetB = entryB > 0 ? ((curB - entryB) / entryB) * 100 : 0;

    const history = dates.map((d, idx) => {
      // Day 0 (startedAt): both lines ALWAYS start at 0%
      if (idx === 0) {
        return { date: d, retA: 0, retB: 0 };
      }
      if (d === todayStr) {
        return {
          date: d,
          retA: Number(targetRetA.toFixed(2)),
          retB: Number(targetRetB.toFixed(2))
        };
      }
      if (prevByDate.has(d) && hasNonZeroSaved) {
        const saved = prevByDate.get(d);
        const sA = Number(saved.retA || 0);
        const sB = Number(saved.retB || 0);
        if (Math.abs(sA) <= 250 && Math.abs(sB) <= 250) {
          return {
            date: d,
            retA: Number(sA.toFixed(2)),
            retB: Number(sB.toFixed(2))
          };
        }
      }

      const ratio = idx / totalDays;
      const rA = targetRetA * ratio;
      const rB = targetRetB * ratio;

      return {
        date: d,
        retA: Number(rA.toFixed(2)),
        retB: Number(rB.toFixed(2))
      };
    });

    if (sess) sess.history = history;
    return history;
  }

  function recordDailyPoint(sess, retA, retB) {
    if (!sess || !sess.active) return;
    if (!Array.isArray(sess.history)) sess.history = [];
    const todayStr = getLocalTodayStr();
    const rA = Number(retA.toFixed(2));
    const rB = Number(retB.toFixed(2));
    const lastIdx = sess.history.findIndex((p) => p.date === todayStr);
    if (lastIdx >= 0) {
      sess.history[lastIdx] = { date: todayStr, retA: rA, retB: rB };
    } else {
      sess.history.push({ date: todayStr, retA: rA, retB: rB });
    }
  }

  function renderSingleVs(prefix, stateKey, canvasId, existingChart) {
    const sess = getVsSession(stateKey);
    const isActive = Boolean(sess && (sess.active === true || (sess.active !== false && (sess.startedAt || sess.priceA || sess.priceB || (Array.isArray(sess.history) && sess.history.length > 0)))));
    if (sess && isActive && sess.active === undefined) sess.active = true;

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

    if (startBtn) startBtn.classList.toggle('hidden', isActive);
    if (stopBtn) stopBtn.classList.toggle('hidden', !isActive);

    const tkA = (isActive ? sess.tickerA : tkAEl?.value) || 'BVCC';
    const tkB = (isActive ? sess.tickerB : tkBEl?.value) || 'BPV';
    const defaultSh = prefix === 'vs2' ? 1 : 100;
    const shA = Math.max(0.0001, Number((isActive ? sess.sharesA : shAEl?.value) || defaultSh));
    const shB = Math.max(0.0001, Number((isActive ? sess.sharesB : shBEl?.value) || defaultSh));

    const liveA = typeof getLivePriceBs === 'function' ? getLivePriceBs(tkA) : 0;
    const liveB = typeof getLivePriceBs === 'function' ? getLivePriceBs(tkB) : 0;
    if (prAEl && liveA > 0) prAEl.placeholder = `Hoy: Bs. ${fmtNum(liveA, 2)}`;
    if (prBEl && liveB > 0) prBEl.placeholder = `Hoy: Bs. ${fmtNum(liveB, 2)}`;

    const rawEntryA = Number((isActive ? sess.priceA : prAEl?.value) || 0);
    const rawEntryB = Number((isActive ? sess.priceB : prBEl?.value) || 0);
    const entryA = rawEntryA > 0 ? rawEntryA : (liveA || 1);
    const entryB = rawEntryB > 0 ? rawEntryB : (liveB || 1);
    const curA = liveA > 0 ? liveA : entryA;
    const curB = liveB > 0 ? liveB : entryB;

    const retA = entryA > 0 ? ((curA - entryA) / entryA) * 100 : 0;
    const retB = entryB > 0 ? ((curB - entryB) / entryB) * 100 : 0;
    const par = Math.max(1, Number(state.macro?.parallel || 1));
    const entryPar = isActive && Number(sess.startParallel) > 0 ? Number(sess.startParallel) : par;

    const startUsdA = (shA * entryA) / entryPar;
    const curUsdA = (shA * curA) / par;
    const diffUsdA = curUsdA - startUsdA;

    const startUsdB = (shB * entryB) / entryPar;
    const curUsdB = (shB * curB) / par;
    const diffUsdB = curUsdB - startUsdB;

    let builtSeries = null;
    if (isActive) {
      builtSeries = buildSessionSeries(sess, stateKey, tkA, tkB, entryA, entryB, curA, curB);
      recordDailyPoint(sess, retA, retB);
    }

    if (statusBadge) {
      if (isActive) {
        const ptsCount = Array.isArray(sess.history) ? sess.history.length : 0;
        statusBadge.textContent = `Activo desde ${sess.startedAt || getLocalTodayStr()}${ptsCount > 0 ? ' · ' + ptsCount + 'd' : ''}`;
        statusBadge.className = 'rounded-full bg-emerald-500/20 px-3 py-1 text-[11px] font-bold text-[#10B981] ring-1 ring-emerald-500/40';
      } else {
        statusBadge.textContent = 'Sin iniciar';
        statusBadge.className = 'rounded-full bg-slate-800/90 px-3 py-1 text-[11px] font-semibold text-slate-300';
      }
    }

    const logoA = document.getElementById(`${prefix}-logo-a`);
    const logoB = document.getElementById(`${prefix}-logo-b`);
    if (logoA && typeof getCompanyLogoHtml === 'function') logoA.innerHTML = getCompanyLogoHtml(tkA, 'sm');
    if (logoB && typeof getCompanyLogoHtml === 'function') logoB.innerHTML = getCompanyLogoHtml(tkB, 'sm');

    const stA = document.getElementById(`${prefix}-stats-a`);
    const stB = document.getElementById(`${prefix}-stats-b`);
    if (stA) {
      stA.innerHTML = `<div>Entrada: <strong>Bs. ${fmtNum(entryA, 2)}</strong> · Hoy: <strong>Bs. ${fmtNum(curA, 2)}</strong></div>
        <div class="${retA >= 0 ? 'text-[#10B981]' : 'text-rose-400'} font-bold">${retA >= 0 ? '+' : ''}${fmtNum(retA, 2)}% ($${fmtNum(startUsdA, 2)} → $${fmtNum(curUsdA, 2)})</div>`;
    }
    if (stB) {
      stB.innerHTML = `<div>Entrada: <strong>Bs. ${fmtNum(entryB, 2)}</strong> · Hoy: <strong>Bs. ${fmtNum(curB, 2)}</strong></div>
        <div class="${retB >= 0 ? 'text-[#10B981]' : 'text-rose-400'} font-bold">${retB >= 0 ? '+' : ''}${fmtNum(retB, 2)}% ($${fmtNum(startUsdB, 2)} → $${fmtNum(curUsdB, 2)})</div>`;
    }

    const winBadge = document.getElementById(`${prefix}-winner-badge`);
    if (winBadge) {
      if (Math.abs(retA - retB) < 0.01) winBadge.textContent = `Empate (${fmtNum(retA, 2)}%)`;
      else if (retA > retB) winBadge.textContent = `Líder: ${tkA} (${retA >= 0 ? '+' : ''}${fmtNum(retA, 2)}%)`;
      else winBadge.textContent = `Líder: ${tkB} (${retB >= 0 ? '+' : ''}${fmtNum(retB, 2)}%)`;
    }

    const sumBox = document.getElementById(`${prefix}-summary-box`);
    if (sumBox) {
      sumBox.innerHTML = `
        <div class="flex items-center justify-between">
          <span><strong>${tkA}</strong> (${shA} tít. · Inv. $${fmtNum(startUsdA, 2)})</span>
          <span class="font-bold text-[#10B981]">$${fmtNum(curUsdA, 2)} (${diffUsdA >= 0 ? '+' : '-'}$${fmtNum(Math.abs(diffUsdA), 2)} · ${retA >= 0 ? '+' : ''}${fmtNum(retA, 2)}%)</span>
        </div>
        <div class="flex items-center justify-between">
          <span><strong>${tkB}</strong> (${shB} tít. · Inv. $${fmtNum(startUsdB, 2)})</span>
          <span class="font-bold text-sky-400">$${fmtNum(curUsdB, 2)} (${diffUsdB >= 0 ? '+' : '-'}$${fmtNum(Math.abs(diffUsdB), 2)} · ${retB >= 0 ? '+' : ''}${fmtNum(retB, 2)}%)</span>
        </div>`;
    }

    const ctx = document.getElementById(canvasId);
    if (!ctx || typeof Chart === 'undefined') return existingChart;
    if (existingChart) existingChart.destroy();
    const light = typeof isLightTheme === 'function' && isLightTheme();

    let labels = ['Entrada', 'Hoy (En vivo)'];
    let seriesA = [0, Number(retA.toFixed(2))];
    let seriesB = [0, Number(retB.toFixed(2))];

    const activeSeries = builtSeries || (isActive && Array.isArray(sess.history) ? sess.history : null);
    if (isActive && Array.isArray(activeSeries) && activeSeries.length >= 1) {
      if (activeSeries.length === 1) {
        labels = [sess.startedAt || 'Inicio', 'Hoy (En vivo)'];
        seriesA = [0, Number(retA.toFixed(2))];
        seriesB = [0, Number(retB.toFixed(2))];
      } else {
        labels = activeSeries.map((h) => h.date);
        seriesA = activeSeries.map((h) => Number(h.retA || 0));
        seriesB = activeSeries.map((h) => Number(h.retB || 0));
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
    const tkA = document.getElementById(`${prefix}-ticker-a`)?.value || 'BVCC';
    const tkB = document.getElementById(`${prefix}-ticker-b`)?.value || 'BPV';
    const defaultSh = prefix === 'vs2' ? 1 : 100;
    const shA = Math.max(0.0001, Number(document.getElementById(`${prefix}-shares-a`)?.value || defaultSh));
    const shB = Math.max(0.0001, Number(document.getElementById(`${prefix}-shares-b`)?.value || defaultSh));
    const liveA = typeof getLivePriceBs === 'function' ? getLivePriceBs(tkA) : 0;
    const liveB = typeof getLivePriceBs === 'function' ? getLivePriceBs(tkB) : 0;
    const rawPrA = Number(document.getElementById(`${prefix}-price-a`)?.value || 0);
    const rawPrB = Number(document.getElementById(`${prefix}-price-b`)?.value || 0);
    const priceA = rawPrA > 0 ? rawPrA : (liveA || 1);
    const priceB = rawPrB > 0 ? rawPrB : (liveB || 1);
    const todayStr = getLocalTodayStr();
    const par = Math.max(1, Number(state.macro?.parallel || 1));

    state[stateKey] = {
      active: true,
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
        statusBadge.textContent = `Activo desde ${sess.startedAt || getLocalTodayStr()}`;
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
      const lp = tk && typeof getLivePriceBs === 'function' ? getLivePriceBs(tk) : 0;
      addPriceInp.placeholder = lp > 0 ? `Hoy: Bs. ${fmtNum(lp, 2)}` : 'Precio hoy';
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
      const liveBs = typeof getLivePriceBs === 'function' ? (getLivePriceBs(it.ticker) || it.entryPrice) : it.entryPrice;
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
              <div class="text-[10px] text-slate-400">Entrada: Bs. ${fmtNum(c.entryBs, 2)} · Hoy: Bs. ${fmtNum(c.liveBs, 2)}</div>
            </div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <div class="text-right">
              <div class="font-extrabold ${retCls}">${c.retPct >= 0 ? '+' : ''}${fmtNum(c.retPct, 2)}%</div>
              <div class="text-[10px] text-slate-300">$${fmtNum(c.startUsd, 2)} → <strong>$${fmtNum(c.curUsd, 2)}</strong></div>
            </div>
            <button type="button" data-vsm-del="${idx}" class="rounded bg-rose-500/20 px-1.5 py-0.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/30">×</button>
          </div>
        </div>`;
      }).join('');
    }

    const ranked = [...computed].sort((a, b) => b.retPct - a.retPct);
    if (winBadge && ranked[0]) {
      winBadge.textContent = `Líder: ${ranked[0].ticker} (${ranked[0].retPct >= 0 ? '+' : ''}${fmtNum(ranked[0].retPct, 2)}%)`;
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
              <span class="text-slate-300">$${fmtNum(r.curUsd, 2)} (${r.diffUsd >= 0 ? '+' : '-'}$${fmtNum(Math.abs(r.diffUsd), 2)})</span>
              <span class="font-extrabold ${retCls}">${r.retPct >= 0 ? '+' : ''}${fmtNum(r.retPct, 2)}%</span>
            </div>
          </div>`;
        }).join('');
    }

    if (ctx && typeof Chart !== 'undefined') {
      if (vsMultiChart) vsMultiChart.destroy();
      const light = typeof isLightTheme === 'function' && isLightTheme();
      vsMultiChart = new Chart(ctx, {
        type: 'line',
        data: {
          labels: [isActive ? (sess.startedAt || 'Entrada') : 'Entrada', 'Hoy (En vivo)'],
          datasets: computed.map((c) => ({
            label: `${c.ticker} (%)`,
            data: [0, Number(c.retPct.toFixed(2))],
            borderColor: c.color,
            backgroundColor: 'transparent',
            tension: 0.25,
            borderWidth: 2.2
          }))
        },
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
    const sel = document.getElementById('vsm-add-ticker');
    const tk = (sel?.value || '').toUpperCase().trim();
    if (!tk) {
      if (typeof showToast === 'function') showToast('Selecciona primero una acción BVC.', 'error');
      return;
    }
    const shares = Math.max(0.0001, Number(document.getElementById('vsm-add-shares')?.value || 1));
    const rawPrice = Number(document.getElementById('vsm-add-price')?.value || 0);
    const liveBs = typeof getLivePriceBs === 'function' ? getLivePriceBs(tk) : 0;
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
    sess.startedAt = getLocalTodayStr();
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
