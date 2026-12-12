// ==========================================
// 2. SIMULADOR DE MERCADO Y DUELOS VS (1, 2 Y MULTI)
// ==========================================
      function renderProjection() {
        const real = computePortfolio();
        const mktPct = Number(document.getElementById('mkt-sim-slider')?.value || 0);
        const fxPct = Number(document.getElementById('mkt-sim-fx-slider')?.value || 0);
        const parallel = Math.max(1, Number(state.macro.parallel || 1));
        const simParallel = Math.max(1, parallel * (1 + fxPct / 100));
        const factorMkt = 1 + (mktPct / 100);

        const mktBadge = document.getElementById('mkt-sim-pct-badge');
        if (mktBadge) {
          if (mktPct === 0) {
            mktBadge.textContent = '0% (Mercado Hoy)';
            mktBadge.className = 'rounded-full bg-slate-800 px-3 py-0.5 text-xs font-extrabold text-white';
          } else if (mktPct > 0) {
            mktBadge.textContent = `+${mktPct}% (Alcista)`;
            mktBadge.className = 'rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-extrabold text-[#10B981]';
          } else {
            mktBadge.textContent = `${mktPct}% (Bajista)`;
            mktBadge.className = 'rounded-full bg-rose-500/20 px-3 py-0.5 text-xs font-extrabold text-rose-400';
          }
        }
        const fxBadge = document.getElementById('mkt-sim-fx-badge');
        if (fxBadge) fxBadge.textContent = `${fxPct >= 0 ? '+' : ''}${fxPct}% (Bs. ${fmtNum(simParallel, 2)}/$)`;

        let simTotalUsd = 0;
        const tbody = document.getElementById('mkt-sim-tbody');
        if (tbody) {
          if (!real.rows || real.rows.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" class="py-4 text-center text-slate-500">Agrega acciones en Inversión para simular el mercado.</td></tr>';
          } else {
            tbody.innerHTML = '';
            real.rows.forEach(r => {
              const simPriceBs = Number(r.currentPrice || 0) * factorMkt;
              const simRowUsd = (Number(r.shares || 0) * simPriceBs) / simParallel;
              const invUsd = Number(r.invUsd || r.investedUsd || 0);
              const simRowRet = invUsd > 0 ? (((simRowUsd - invUsd) / invUsd) * 100) : 0;
              simTotalUsd += simRowUsd;
              const tr = document.createElement('tr');
              tr.innerHTML = `
                <td class="py-2 font-bold text-white">${r.ticker} <span class="text-[10px] font-normal text-slate-400">(${r.shares})</span></td>
                <td class="py-2 text-right text-slate-300">Bs. ${fmtNum(simPriceBs, 2)}</td>
                <td class="py-2 text-right font-bold text-sky-300">$${fmtNum(simRowUsd, 2)}</td>
                <td class="py-2 text-right font-bold ${simRowRet >= 0 ? 'text-[#10B981]' : 'text-rose-400'}">${simRowRet >= 0 ? '+' : ''}${fmtNum(simRowRet, 2)}%</td>
              `;
              tbody.appendChild(tr);
            });
          }
        }

        const realVal = real.totalUsdParallel;
        const realPct = real.gainPct;
        const simPct = real.totalInvestedUsd > 0 ? (((simTotalUsd - real.totalInvestedUsd) / real.totalInvestedUsd) * 100) : 0;
        const diffVal = simTotalUsd - realVal;
        const diffPct = simPct - realPct;

        const rValEl = document.getElementById('sim-kpi-real-val');
        const rRetEl = document.getElementById('sim-kpi-real-ret');
        const sValEl = document.getElementById('sim-kpi-sim-val');
        const sRetEl = document.getElementById('sim-kpi-sim-ret');
        const dValEl = document.getElementById('sim-kpi-diff-val');
        const dSubEl = document.getElementById('sim-kpi-diff-sub');

        if (rValEl) rValEl.textContent = `$${fmtNum(realVal, 2)}`;
        if (rRetEl) {
          rRetEl.textContent = `${realPct >= 0 ? '+' : ''}${fmtNum(realPct, 2)}% (Inv: $${fmtNum(real.totalInvestedUsd, 2)})`;
          rRetEl.className = `mt-1 text-xs font-bold ${realPct >= 0 ? 'text-[#10B981]' : 'text-rose-400'}`;
        }
        if (sValEl) sValEl.textContent = `$${fmtNum(simTotalUsd, 2)}`;
        if (sRetEl) {
          sRetEl.textContent = `${simPct >= 0 ? '+' : ''}${fmtNum(simPct, 2)}% retorno total`;
          sRetEl.className = `mt-1 text-xs font-bold ${simPct >= 0 ? 'text-sky-300' : 'text-rose-400'}`;
        }
        if (dValEl) {
          dValEl.textContent = `${diffVal >= 0 ? '+' : '-'}$${fmtNum(Math.abs(diffVal), 2)}`;
          dValEl.className = `mt-1.5 text-xl font-extrabold ${diffVal >= 0 ? 'text-[#10B981]' : 'text-rose-400'}`;
        }
        if (dSubEl) {
          dSubEl.textContent = mktPct === 0 && fxPct === 0
            ? 'Escenario base (hoy)'
            : `Variación vs hoy: ${diffPct >= 0 ? '+' : ''}${fmtNum(diffPct, 2)}%`;
        }

        const todayStr = getLocalTodayStr();
        const IBC_SEED_SIM = {
          '2026-06-09': 5562.90, '2026-06-19': 5601.96, '2026-06-22': 5521.80,
          '2026-06-23': 5727.00, '2026-06-30': 5478.02, '2026-07-29': 5129.71,
          '2026-07-30': 5110.92, '2026-07-31': 5134.46, '2026-08-26': 5690.10,
          '2026-08-28': 5625.11, '2026-08-31': 5588.28, '2026-09-22': 7247.61,
          '2026-09-25': 7340.50, '2026-09-28': 7324.03, '2026-09-30': 7257.00,
          '2026-10-13': 9385.56, '2026-10-16': 9907.90, '2026-10-30': 8483.27,
          '2026-11-06': 8351.09, '2026-11-13': 8745.52, '2026-11-17': 9009.34,
          '2026-11-20': 9157.61, '2026-11-25': 9584.94, '2026-11-26': 9667.93
        };
        const ibcMap = new Map(Object.entries(IBC_SEED_SIM));
        state.snapshots.forEach(s => { if (s?.date && Number(s.ibc) >= 1000) ibcMap.set(s.date, Number(s.ibc)); });
        if (Number(state.macro.ibc) >= 1000) ibcMap.set(todayStr, Number(state.macro.ibc));

        const validTr = (state.trades || []).filter(t => t && t.date && t.date <= todayStr).sort((a, b) => a.date.localeCompare(b.date));
        const firstTrDate = validTr.length > 0 ? validTr[0].date : null;
        const dateSetSim = new Set();
        ibcMap.forEach((_, d) => { if (!firstTrDate || d >= firstTrDate) dateSetSim.add(d); });
        validTr.forEach(t => dateSetSim.add(t.date));
        dateSetSim.add(todayStr);
        const fullSimDates = Array.from(dateSetSim).sort();
        const simWin = applySlidingWindow(fullSimDates, homeChartRangeMonths, homeChartStepOffset);
        const baseLabels = simWin.dates;
        const simSteps = ['Proy. 1/3', 'Proy. 2/3', 'Simulación'];
        const labels = [...baseLabels, ...simSteps];

        const sortedIbcKeys = Array.from(ibcMap.keys()).sort();
        const getIbcAt = (d) => {
          if (ibcMap.has(d)) return ibcMap.get(d);
          let best = null;
          for (const k of sortedIbcKeys) { if (k <= d) best = ibcMap.get(k); else break; }
          return best;
        };

        const curPSim = {};
        state.holdings.forEach(h => { curPSim[h.ticker] = Number(h.currentPrice || 0); });
        const todayMsSim = new Date(todayStr + 'T00:00:00').getTime();

        const portRatioAt = (dateStr) => {
          if (dateStr === todayStr && real.totalInvestedBs > 0 && real.totalCurrentBs > 0) {
            return real.totalCurrentBs / real.totalInvestedBs;
          }
          const dMs = new Date(dateStr + 'T00:00:00').getTime();
          const lotsByTk = {}, invByTk = {}, fSplit = {};
          validTr.forEach(t => {
            const tk = t.ticker;
            if (t.date > dateStr) {
              const f = Math.max(1, Number(t.price || 1));
              if (t.type === 'REVERSE_SPLIT') fSplit[tk] = (fSplit[tk] || 1) / f;
              else if (t.type === 'SPLIT') fSplit[tk] = (fSplit[tk] || 1) * f;
              return;
            }
            if (!lotsByTk[tk]) { lotsByTk[tk] = []; invByTk[tk] = 0; }
            if (t.type === 'BUY') {
              const sh = Number(t.shares || 0);
              lotsByTk[tk].push({ sh, buyPrice: Number(t.price || 0), ms: new Date(t.date + 'T00:00:00').getTime() });
              invByTk[tk] += Number(t.totalBs || (sh * Number(t.price || 0)));
            } else if (t.type === 'STOCK_DIV') {
              lotsByTk[tk].push({ sh: Number(t.shares || 0), buyPrice: 0, ms: new Date(t.date + 'T00:00:00').getTime(), isDiv: true });
            } else if (t.type === 'SPLIT') {
              const f = Math.max(1, Number(t.price || 1));
              lotsByTk[tk].forEach(l => { l.sh *= f; l.buyPrice /= f; });
            } else if (t.type === 'REVERSE_SPLIT') {
              const f = Math.max(1, Number(t.price || 1));
              lotsByTk[tk].forEach(l => { l.sh /= f; l.buyPrice *= f; });
            } else if (t.type === 'SELL') {
              const totSh = lotsByTk[tk].reduce((s, l) => s + l.sh, 0);
              const ratio = totSh > 0 ? Math.min(1, Number(t.shares || 0) / totSh) : 1;
              lotsByTk[tk].forEach(l => { l.sh *= (1 - ratio); });
              invByTk[tk] = Math.max(0, invByTk[tk] * (1 - ratio));
            }
          });
          let cBs = 0, iBs = 0;
          Object.entries(lotsByTk).forEach(([tk, lots]) => {
            if (lots.reduce((s, l) => s + l.sh, 0) <= 0) return;
            iBs += invByTk[tk] || 0;
            const liveP = (curPSim[tk] || 0) * (fSplit[tk] || 1);
            lots.forEach(l => {
              if (l.sh <= 0) return;
              const span = Math.max(1, todayMsSim - l.ms);
              const prog = Math.min(1, Math.max(0, (dMs - l.ms) / span));
              if (l.isDiv || l.buyPrice <= 0) cBs += l.sh * (liveP * prog);
              else {
                const endP = liveP > 0 ? liveP : l.buyPrice;
                cBs += l.sh * (l.buyPrice + (endP - l.buyPrice) * prog);
              }
            });
          });
          return (iBs > 0 && cBs > 0) ? (cBs / iBs) : null;
        };

        const rawRatiosSim = baseLabels.map(d => portRatioAt(d));
        const firstSimIdx = rawRatiosSim.findIndex(r => r !== null);
        const baseSimIdx = firstSimIdx >= 0 ? firstSimIdx : 0;

        const isFullSimStart = !firstTrDate || baseLabels[0] <= firstTrDate;
        const baseSimPortRatio = (firstSimIdx >= 0 && rawRatiosSim[firstSimIdx])
          ? (isFullSimStart ? 1 : rawRatiosSim[firstSimIdx])
          : 1;
        const realCurve = baseLabels.map((d, idx) => {
          const r = rawRatiosSim[idx];
          if (r === null) return null;
          if (idx === baseSimIdx) return 0;
          return Number((((r / baseSimPortRatio) - 1) * 100).toFixed(2));
        });
        const todayPortBsPct = realCurve[baseLabels.length - 1] ?? 0;
        const todayPortRatio = rawRatiosSim[baseLabels.length - 1] ?? 1;
        const simPortBsPct = Number(((((todayPortRatio * (1 + mktPct / 100)) / baseSimPortRatio) - 1) * 100).toFixed(2));
        realCurve.push(null, null, null);

        const interp = (startVal, endVal, frac) => (startVal === null || endVal === null)
          ? null
          : Number((startVal + (endVal - startVal) * frac).toFixed(2));

        const simCurve = labels.map((_, idx) => {
          if (idx < baseLabels.length - 1) return null;
          if (idx === baseLabels.length - 1) return todayPortBsPct;
          const step = idx - (baseLabels.length - 1);
          return interp(todayPortBsPct, simPortBsPct, step / 3);
        });

        const baseIbcSim = getIbcAt(baseLabels[baseSimIdx]);
        const lastIbcSim = getIbcAt(todayStr) || baseIbcSim;
        const ibcHistCurve = baseLabels.map((d, idx) => {
          if (idx < baseSimIdx || !baseIbcSim) return null;
          const v = getIbcAt(d);
          return v ? Number((((v - baseIbcSim) / baseIbcSim) * 100).toFixed(2)) : null;
        });
        const todayIbcPctSim = ibcHistCurve[baseLabels.length - 1] ?? 0;
        const simIbcPct = baseIbcSim ? Number(((((lastIbcSim * (1 + mktPct / 100)) - baseIbcSim) / baseIbcSim) * 100).toFixed(2)) : null;
        ibcHistCurve.push(
          interp(todayIbcPctSim, simIbcPct, 1 / 3),
          interp(todayIbcPctSim, simIbcPct, 2 / 3),
          simIbcPct
        );

        const baseParSim = getCachedParallelRateAtDate(baseLabels[baseSimIdx]);
        const lastParSim = getCachedParallelRateAtDate(todayStr) || Number(state.macro.parallel || 0) || baseParSim;
        const parHistCurve = baseLabels.map((d, idx) => {
          if (idx < baseSimIdx || !baseParSim) return null;
          const v = getCachedParallelRateAtDate(d);
          return v ? Number((((v - baseParSim) / baseParSim) * 100).toFixed(2)) : null;
        });
        const todayParPctSim = parHistCurve[baseLabels.length - 1] ?? 0;
        const simParPct = baseParSim && lastParSim ? Number(((((lastParSim * (1 + fxPct / 100)) - baseParSim) / baseParSim) * 100).toFixed(2)) : null;
        parHistCurve.push(
          interp(todayParPctSim, simParPct, 1 / 3),
          interp(todayParPctSim, simParPct, 2 / 3),
          simParPct
        );

        const simBadgesEl = document.getElementById('sim-chart-badges');
        if (simBadgesEl) {
          simBadgesEl.innerHTML =
            `<span class="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[#10B981]">Cartera Sim: ${simPortBsPct >= 0 ? '+' : ''}${fmtNum(simPortBsPct, 1)}%</span>` +
            (simIbcPct !== null ? `<span class="rounded-full bg-[#2563EB]/15 px-2.5 py-0.5 text-[#60A5FA]">IBC Sim: ${simIbcPct >= 0 ? '+' : ''}${fmtNum(simIbcPct, 1)}%</span>` : '') +
            (simParPct !== null ? `<span class="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-amber-400">Paralelo Sim: ${simParPct >= 0 ? '+' : ''}${fmtNum(simParPct, 1)}%</span>` : '');
        }

        const ptRadiusFn = (ctxPt) => {
          const i = ctxPt.dataIndex;
          if (i === baseLabels.length - 1 || i === labels.length - 1) return 4.5;
          return 1.5;
        };

        const ctx = document.getElementById('chart-projection');
        if (!ctx) return;
        if (charts.projection) charts.projection.destroy();
        charts.projection = new Chart(ctx, {
          type: 'line',
          data: {
            labels,
            datasets: [
              { label: 'Mi Cartera Real (%)', data: realCurve, borderColor: '#10B981', backgroundColor: 'rgba(16,185,129,0.10)', fill: true, tension: 0.3, borderWidth: 2, pointRadius: ptRadiusFn, pointHoverRadius: 5, spanGaps: true },
              { label: 'Mi Cartera Simulada (%)', data: simCurve, borderColor: mktPct >= 0 ? '#059669' : '#EF4444', backgroundColor: mktPct >= 0 ? 'rgba(16,185,129,0.14)' : 'rgba(239,68,68,0.10)', borderDash: [6, 4], fill: true, tension: 0.25, borderWidth: 2.4, pointRadius: ptRadiusFn, pointHoverRadius: 6 },
              { label: 'IBC Caracas + Sim. (%)', data: ibcHistCurve, borderColor: '#2563EB', backgroundColor: 'transparent', tension: 0.3, borderWidth: 2, pointRadius: ptRadiusFn, pointHoverRadius: 5, spanGaps: true, segment: { borderDash: ctxSeg => ctxSeg.p1DataIndex >= baseLabels.length ? [6, 4] : undefined } },
              { label: 'Inflación / Paralelo + Sim. (%)', data: parHistCurve, borderColor: '#F59E0B', backgroundColor: 'transparent', borderDash: [5, 4], tension: 0.3, borderWidth: 2, pointRadius: ptRadiusFn, pointHoverRadius: 5, spanGaps: true }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: { legend: { labels: { boxWidth: 14, padding: 12, color: isLightTheme() ? '#1E293B' : '#CBD5E1', font: { size: 11, weight: '600' } } } },
            scales: {
              x: { ticks: { maxTicksLimit: 9, maxRotation: 25, color: isLightTheme() ? '#475569' : '#94A3B8', font: { size: 10 } }, grid: { color: 'rgba(148,163,184,0.06)' } },
              y: { ticks: { color: isLightTheme() ? '#475569' : '#94A3B8', font: { size: 10 }, callback: v => `${v >= 0 ? '+' : ''}${v}%` }, grid: { color: 'rgba(148,163,184,0.08)' } }
            }
          }
        });


      }

      function getVsMktRow(tk) {
        const found = Array.isArray(state.marketPricesList) ? state.marketPricesList.find(x => x.ticker === tk) : null;
        const pBs = (found && Number(found.price_bs) > 0) ? Number(found.price_bs) : getLivePriceBs(tk);
        const chg = found && found.change_pct !== undefined ? Number(found.change_pct || 0) : 0;
        const vol = found && found.volume_bs !== undefined ? Number(found.volume_bs || 0) : 0;
        return { pBs, chg, vol };
      }

      function renderVsStocks() {
        const sess = state.vsSession && state.vsSession.active ? state.vsSession : null;
        const elTA = document.getElementById('vs-ticker-a');
        const elTB = document.getElementById('vs-ticker-b');
        const elSA = document.getElementById('vs-shares-a');
        const elSB = document.getElementById('vs-shares-b');
        const elPA = document.getElementById('vs-price-a');
        const elPB = document.getElementById('vs-price-b');
        const btnStart = document.getElementById('btn-vs-start');
        const btnStop = document.getElementById('btn-vs-stop');
        const statusEl = document.getElementById('vs-session-status');

        if (sess) {
          if (elTA) { elTA.value = sess.tickerA; elTA.disabled = true; }
          if (elTB) { elTB.value = sess.tickerB; elTB.disabled = true; }
          if (elSA) { elSA.value = sess.sharesA; elSA.disabled = true; }
          if (elSB) { elSB.value = sess.sharesB; elSB.disabled = true; }
          if (elPA) { elPA.value = sess.entryPriceA; elPA.disabled = true; }
          if (elPB) { elPB.value = sess.entryPriceB; elPB.disabled = true; }
          if (btnStart) btnStart.classList.add('hidden');
          if (btnStop) btnStop.classList.remove('hidden');
          if (statusEl) {
            const startD = new Date(sess.startedAt + 'T00:00:00');
            const nowD = new Date(getLocalTodayStr() + 'T00:00:00');
            const days = Math.max(1, Math.round((nowD - startD) / 86400000) + 1);
            statusEl.textContent = `En curso desde ${sess.startedAt} (Día ${days})`;
            statusEl.className = 'rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-[#10B981]';
          }
        } else {
          if (elTA) elTA.disabled = false;
          if (elTB) elTB.disabled = false;
          if (elSA) elSA.disabled = false;
          if (elSB) elSB.disabled = false;
          if (elPA) elPA.disabled = false;
          if (elPB) elPB.disabled = false;
          if (btnStart) btnStart.classList.remove('hidden');
          if (btnStop) btnStop.classList.add('hidden');
          if (statusEl) {
            statusEl.textContent = 'Vista previa (presiona Iniciar VS)';
            statusEl.className = 'rounded-full bg-slate-800/90 px-3 py-1 text-[11px] font-semibold text-slate-300';
          }
        }

        const tA = sess ? sess.tickerA : (elTA?.value || 'BVCC');
        const tB = sess ? sess.tickerB : (elTB?.value || 'BPV');
        const sA = Math.max(0.0001, Number(sess ? sess.sharesA : (elSA?.value || 100)));
        const sB = Math.max(0.0001, Number(sess ? sess.sharesB : (elSB?.value || 100)));
        const parallel = Math.max(1, Number(state.macro.parallel || 1));

        const mA = getVsMktRow(tA);
        const mB = getVsMktRow(tB);
        const entryA = sess ? Number(sess.entryPriceA) : (Number(elPA?.value || 0) || mA.pBs);
        const entryB = sess ? Number(sess.entryPriceB) : (Number(elPB?.value || 0) || mB.pBs);

        const retA = entryA > 0 && mA.pBs > 0 ? (((mA.pBs - entryA) / entryA) * 100) : mA.chg;
        const retB = entryB > 0 && mB.pBs > 0 ? (((mB.pBs - entryB) / entryB) * 100) : mB.chg;
        const valUsdA = (sA * mA.pBs) / parallel;
        const valUsdB = (sB * mB.pBs) / parallel;

        if (!sess) {
          if (elPA && mA.pBs > 0) elPA.placeholder = `Hoy: Bs. ${fmtNum(mA.pBs, 2)}`;
          if (elPB && mB.pBs > 0) elPB.placeholder = `Hoy: Bs. ${fmtNum(mB.pBs, 2)}`;
        }
        const logoA = document.getElementById('vs-logo-a');
        const logoB = document.getElementById('vs-logo-b');
        if (logoA) logoA.innerHTML = getCompanyLogoHtml(tA);
        if (logoB) logoB.innerHTML = getCompanyLogoHtml(tB);

        const stA = document.getElementById('vs-stats-a');
        const stB = document.getElementById('vs-stats-b');
        if (stA) stA.innerHTML = `
          ${sess ? `<div class="flex justify-between"><span>Entrada fija:</span><strong class="text-slate-300">Bs. ${fmtNum(entryA, 2)}</strong></div>` : ''}
          <div class="flex justify-between"><span>Precio hoy:</span><strong class="text-white">Bs. ${fmtNum(mA.pBs, 2)} ($${fmtNum(mA.pBs / parallel, 2)})</strong></div>
          <div class="flex justify-between"><span>Var. hoy:</span><strong class="${mA.chg >= 0 ? 'text-[#10B981]' : 'text-rose-400'}">${mA.chg >= 0 ? '+' : ''}${fmtNum(mA.chg, 2)}%</strong></div>
          <div class="flex justify-between"><span>Simulación (${sA} tít.):</span><strong class="text-[#10B981]">$${fmtNum(valUsdA, 2)} (${retA >= 0 ? '+' : ''}${fmtNum(retA, 2)}%)</strong></div>
        `;
        if (stB) stB.innerHTML = `
          ${sess ? `<div class="flex justify-between"><span>Entrada fija:</span><strong class="text-slate-300">Bs. ${fmtNum(entryB, 2)}</strong></div>` : ''}
          <div class="flex justify-between"><span>Precio hoy:</span><strong class="text-white">Bs. ${fmtNum(mB.pBs, 2)} ($${fmtNum(mB.pBs / parallel, 2)})</strong></div>
          <div class="flex justify-between"><span>Var. hoy:</span><strong class="${mB.chg >= 0 ? 'text-[#10B981]' : 'text-rose-400'}">${mB.chg >= 0 ? '+' : ''}${fmtNum(mB.chg, 2)}%</strong></div>
          <div class="flex justify-between"><span>Simulación (${sB} tít.):</span><strong class="text-sky-300">$${fmtNum(valUsdB, 2)} (${retB >= 0 ? '+' : ''}${fmtNum(retB, 2)}%)</strong></div>
        `;

        // Record today's real VS snapshot if a session is active
        const todayStr = getLocalTodayStr();
        if (sess) {
          if (!Array.isArray(sess.history)) sess.history = [];
          const rA = Number(retA.toFixed(2));
          const rB = Number(retB.toFixed(2));
          const idx = sess.history.findIndex(h => h.date === todayStr);
          if (idx >= 0) {
            if (sess.history[idx].aPct !== rA || sess.history[idx].bPct !== rB) {
              sess.history[idx] = { date: todayStr, aPct: rA, bPct: rB, aBs: mA.pBs, bBs: mB.pBs };
              saveState();
            }
          } else {
            sess.history.push({ date: todayStr, aPct: rA, bPct: rB, aBs: mA.pBs, bBs: mB.pBs });
            sess.history.sort((a, b) => a.date.localeCompare(b.date));
            saveState();
          }
        }

        const badge = document.getElementById('vs-winner-badge');
        if (badge) {
          if (Math.abs(retA - retB) < 0.01) {
            badge.textContent = `${tA} vs ${tB}: Empate (${fmtNum(retA, 2)}%)`;
            badge.className = 'rounded-full bg-slate-800 px-3 py-1 text-xs font-bold text-slate-300';
          } else if (retA > retB) {
            badge.textContent = `Ganando: ${tA} (+${fmtNum(retA - retB, 2)}% arriba)`;
            badge.className = 'rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-[#10B981]';
          } else {
            badge.textContent = `Ganando: ${tB} (+${fmtNum(retB - retA, 2)}% arriba)`;
            badge.className = 'rounded-full bg-sky-500/20 px-3 py-1 text-xs font-bold text-sky-300';
          }
        }

        const ctx = document.getElementById('chart-vs-stocks');
        if (!ctx) return;
        let ptsLabels, curveA, curveB;
        if (sess && Array.isArray(sess.history) && sess.history.length >= 2) {
          ptsLabels = [`Inicio (${sess.startedAt})`, ...sess.history.map(h => h.date)];
          curveA = [0, ...sess.history.map(h => Number(h.aPct))];
          curveB = [0, ...sess.history.map(h => Number(h.bPct))];
        } else if (sess) {
          ptsLabels = [`Inicio (${sess.startedTime || 'Hoy'})`, 'Hoy (En vivo)'];
          curveA = [0, Number(retA.toFixed(2))];
          curveB = [0, Number(retB.toFixed(2))];
        } else {
          ptsLabels = ['Entrada', 'Hoy (En vivo)'];
          curveA = [0, Number(retA.toFixed(2))];
          curveB = [0, Number(retB.toFixed(2))];
        }

        if (charts.vsStocks) charts.vsStocks.destroy();
        charts.vsStocks = new Chart(ctx, {
          type: 'line',
          data: {
            labels: ptsLabels,
            datasets: [
              { label: `${tA} (%)`, data: curveA, borderColor: '#10B981', backgroundColor: 'rgba(16,185,129,0.10)', fill: true, tension: 0.3, borderWidth: 1.75 },
              { label: `${tB} (%)`, data: curveB, borderColor: '#2563EB', backgroundColor: 'rgba(37,99,235,0.10)', fill: true, tension: 0.3, borderWidth: 1.75 }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: { legend: { labels: { color: isLightTheme() ? '#1E293B' : '#CBD5E1', font: { size: 11 } } } },
            scales: {
              x: { ticks: { color: isLightTheme() ? '#475569' : '#94A3B8', font: { size: 10 } }, grid: { color: 'rgba(148,163,184,0.04)' } },
              y: { ticks: { color: isLightTheme() ? '#475569' : '#94A3B8', font: { size: 10 }, callback: v => `${v >= 0 ? '+' : ''}${v}%` }, grid: { color: 'rgba(148,163,184,0.04)' } }
            }
          }
        });

        const sumBox = document.getElementById('vs-summary-box');
        if (sumBox) {
          const invUsdA = (sA * entryA) / parallel;
          const invUsdB = (sB * entryB) / parallel;
          const diffUsdA = valUsdA - invUsdA;
          const diffUsdB = valUsdB - invUsdB;
          let verdictHtml = '';
          if (Math.abs(retA - retB) < 0.01) {
            const momWinner = Math.abs(mA.chg - mB.chg) < 0.01
              ? 'Ambas cerraron sin variación en la última rueda.'
              : (mA.chg > mB.chg
                ? `Última rueda: <strong class="text-[#10B981]">${tA}</strong> (${mA.chg >= 0 ? '+' : ''}${fmtNum(mA.chg, 2)}%) superó a ${tB} (${mB.chg >= 0 ? '+' : ''}${fmtNum(mB.chg, 2)}%).`
                : `Última rueda: <strong class="text-sky-300">${tB}</strong> (${mB.chg >= 0 ? '+' : ''}${fmtNum(mB.chg, 2)}%) superó a ${tA} (${mA.chg >= 0 ? '+' : ''}${fmtNum(mA.chg, 2)}%).`);
            verdictHtml = sess
              ? `<p class="text-amber-200/90">⏳ <strong>VS en curso (${sess.startedAt} ${sess.startedTime || ''})</strong>: el precio de entrada coincide con la cotización actual porque aún no hay nuevos cierres desde que iniciaste el VS. En cuanto cambien los precios hoy y en los próximos días, la curva mostrará el ganador real. ${momWinner}</p>`
              : `<p class="text-slate-400">Presiona <strong class="text-[#10B981]">▶ Iniciar VS</strong> para fijar el precio de entrada y medir el crecimiento real día a día. ${momWinner}</p>`;
          } else if (retA > retB) {
            verdictHtml = `<p class="text-[#10B981] font-bold">🏆 Va ganando ${tA} con ${retA >= 0 ? '+' : ''}${fmtNum(retA, 2)}% (+${fmtNum(retA - retB, 2)}% por encima de ${tB}).</p>`;
          } else {
            verdictHtml = `<p class="text-sky-300 font-bold">🏆 Va ganando ${tB} con ${retB >= 0 ? '+' : ''}${fmtNum(retB, 2)}% (+${fmtNum(retB - retA, 2)}% por encima de ${tA}).</p>`;
          }
          sumBox.innerHTML = `
            <div class="flex items-center justify-between border-b border-slate-800 pb-1.5">
              <span class="font-extrabold uppercase tracking-wider text-slate-300">Resumen Comparativo VS</span>
              <span class="text-[10px] text-slate-400">El % mide el rendimiento del precio (independiente de la cantidad)</span>
            </div>
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div class="rounded-lg bg-slate-900/80 px-2.5 py-2">
                <div class="font-bold text-[#10B981]">${tA} (${sA} tít.)</div>
                <div>Invertido: <strong>$${fmtNum(invUsdA, 2)}</strong> → Hoy: <strong>$${fmtNum(valUsdA, 2)}</strong></div>
                <div>Resultado: <strong class="${diffUsdA >= 0 ? 'text-[#10B981]' : 'text-rose-400'}">${diffUsdA >= 0 ? '+' : '-'}$${fmtNum(Math.abs(diffUsdA), 2)} (${retA >= 0 ? '+' : ''}${fmtNum(retA, 2)}%)</strong></div>
              </div>
              <div class="rounded-lg bg-slate-900/80 px-2.5 py-2">
                <div class="font-bold text-sky-300">${tB} (${sB} tít.)</div>
                <div>Invertido: <strong>$${fmtNum(invUsdB, 2)}</strong> → Hoy: <strong>$${fmtNum(valUsdB, 2)}</strong></div>
                <div>Resultado: <strong class="${diffUsdB >= 0 ? 'text-[#10B981]' : 'text-rose-400'}">${diffUsdB >= 0 ? '+' : '-'}$${fmtNum(Math.abs(diffUsdB), 2)} (${retB >= 0 ? '+' : ''}${fmtNum(retB, 2)}%)</strong></div>
              </div>
            </div>
            ${verdictHtml}
          `;
        }
      }


      function renderVsInstance(cfg) {
        const sess = state[cfg.stateKey] && state[cfg.stateKey].active ? state[cfg.stateKey] : null;
        const elTA = document.getElementById(cfg.prefix + 'ticker-a');
        const elTB = document.getElementById(cfg.prefix + 'ticker-b');
        const elSA = document.getElementById(cfg.prefix + 'shares-a');
        const elSB = document.getElementById(cfg.prefix + 'shares-b');
        const elPA = document.getElementById(cfg.prefix + 'price-a');
        const elPB = document.getElementById(cfg.prefix + 'price-b');
        const btnStart = document.getElementById('btn-' + cfg.prefix + 'start');
        const btnStop = document.getElementById('btn-' + cfg.prefix + 'stop');
        const statusEl = document.getElementById(cfg.prefix + 'session-status');

        if (sess) {
          if (elTA) { elTA.value = sess.tickerA; elTA.disabled = true; }
          if (elTB) { elTB.value = sess.tickerB; elTB.disabled = true; }
          if (elSA) { elSA.value = sess.sharesA; elSA.disabled = true; }
          if (elSB) { elSB.value = sess.sharesB; elSB.disabled = true; }
          if (elPA) { elPA.value = sess.entryPriceA; elPA.disabled = true; }
          if (elPB) { elPB.value = sess.entryPriceB; elPB.disabled = true; }
          if (btnStart) btnStart.classList.add('hidden');
          if (btnStop) btnStop.classList.remove('hidden');
          if (statusEl) {
            const startD = new Date(sess.startedAt + 'T00:00:00');
            const nowD = new Date(getLocalTodayStr() + 'T00:00:00');
            const days = Math.max(1, Math.round((nowD - startD) / 86400000) + 1);
            statusEl.textContent = `En curso desde ${sess.startedAt} (Día ${days})`;
            statusEl.className = 'rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-[#10B981]';
          }
        } else {
          if (elTA) elTA.disabled = false;
          if (elTB) elTB.disabled = false;
          if (elSA) elSA.disabled = false;
          if (elSB) elSB.disabled = false;
          if (elPA) elPA.disabled = false;
          if (elPB) elPB.disabled = false;
          if (btnStart) btnStart.classList.remove('hidden');
          if (btnStop) btnStop.classList.add('hidden');
          if (statusEl) {
            statusEl.textContent = `Vista previa (presiona ${cfg.startLabel})`;
            statusEl.className = 'rounded-full bg-slate-800/90 px-3 py-1 text-[11px] font-semibold text-slate-300';
          }
        }

        const tA = sess ? sess.tickerA : (elTA?.value || cfg.defaultA);
        const tB = sess ? sess.tickerB : (elTB?.value || cfg.defaultB);
        const sA = Math.max(0.0001, Number(sess ? sess.sharesA : (elSA?.value || 1)));
        const sB = Math.max(0.0001, Number(sess ? sess.sharesB : (elSB?.value || 1)));
        const parallel = Math.max(1, Number(state.macro.parallel || 1));

        const mA = getVsMktRow(tA);
        const mB = getVsMktRow(tB);
        const entryA = sess ? Number(sess.entryPriceA) : (Number(elPA?.value || 0) || mA.pBs);
        const entryB = sess ? Number(sess.entryPriceB) : (Number(elPB?.value || 0) || mB.pBs);

        const retA = entryA > 0 && mA.pBs > 0 ? (((mA.pBs - entryA) / entryA) * 100) : mA.chg;
        const retB = entryB > 0 && mB.pBs > 0 ? (((mB.pBs - entryB) / entryB) * 100) : mB.chg;
        const valUsdA = (sA * mA.pBs) / parallel;
        const valUsdB = (sB * mB.pBs) / parallel;

        if (!sess) {
          if (elPA && mA.pBs > 0) elPA.placeholder = `Hoy: Bs. ${fmtNum(mA.pBs, 2)}`;
          if (elPB && mB.pBs > 0) elPB.placeholder = `Hoy: Bs. ${fmtNum(mB.pBs, 2)}`;
        }
        const logoA = document.getElementById(cfg.prefix + 'logo-a');
        const logoB = document.getElementById(cfg.prefix + 'logo-b');
        if (logoA) logoA.innerHTML = getCompanyLogoHtml(tA);
        if (logoB) logoB.innerHTML = getCompanyLogoHtml(tB);

        const stA = document.getElementById(cfg.prefix + 'stats-a');
        const stB = document.getElementById(cfg.prefix + 'stats-b');
        if (stA) stA.innerHTML = `
          ${sess ? `<div class="flex justify-between"><span>Entrada fija:</span><strong class="text-slate-300">Bs. ${fmtNum(entryA, 2)}</strong></div>` : ''}
          <div class="flex justify-between"><span>Precio hoy:</span><strong class="text-white">Bs. ${fmtNum(mA.pBs, 2)} ($${fmtNum(mA.pBs / parallel, 2)})</strong></div>
          <div class="flex justify-between"><span>Var. hoy:</span><strong class="${mA.chg >= 0 ? 'text-[#10B981]' : 'text-rose-400'}">${mA.chg >= 0 ? '+' : ''}${fmtNum(mA.chg, 2)}%</strong></div>
          <div class="flex justify-between"><span>Simulación (${sA} tít.):</span><strong class="text-[#10B981]">$${fmtNum(valUsdA, 2)} (${retA >= 0 ? '+' : ''}${fmtNum(retA, 2)}%)</strong></div>
        `;
        if (stB) stB.innerHTML = `
          ${sess ? `<div class="flex justify-between"><span>Entrada fija:</span><strong class="text-slate-300">Bs. ${fmtNum(entryB, 2)}</strong></div>` : ''}
          <div class="flex justify-between"><span>Precio hoy:</span><strong class="text-white">Bs. ${fmtNum(mB.pBs, 2)} ($${fmtNum(mB.pBs / parallel, 2)})</strong></div>
          <div class="flex justify-between"><span>Var. hoy:</span><strong class="${mB.chg >= 0 ? 'text-[#10B981]' : 'text-rose-400'}">${mB.chg >= 0 ? '+' : ''}${fmtNum(mB.chg, 2)}%</strong></div>
          <div class="flex justify-between"><span>Simulación (${sB} tít.):</span><strong class="text-sky-300">$${fmtNum(valUsdB, 2)} (${retB >= 0 ? '+' : ''}${fmtNum(retB, 2)}%)</strong></div>
        `;

        const todayStr = getLocalTodayStr();
        if (sess) {
          if (!Array.isArray(sess.history)) sess.history = [];
          const rA = Number(retA.toFixed(2));
          const rB = Number(retB.toFixed(2));
          const idx = sess.history.findIndex(h => h.date === todayStr);
          if (idx >= 0) {
            if (sess.history[idx].aPct !== rA || sess.history[idx].bPct !== rB) {
              sess.history[idx] = { date: todayStr, aPct: rA, bPct: rB, aBs: mA.pBs, bBs: mB.pBs };
              saveState();
            }
          } else {
            sess.history.push({ date: todayStr, aPct: rA, bPct: rB, aBs: mA.pBs, bBs: mB.pBs });
            sess.history.sort((a, b) => a.date.localeCompare(b.date));
            saveState();
          }
        }

        const badge = document.getElementById(cfg.prefix + 'winner-badge');
        if (badge) {
          if (Math.abs(retA - retB) < 0.01) {
            badge.textContent = `${tA} vs ${tB}: Empate (${fmtNum(retA, 2)}%)`;
            badge.className = 'rounded-full bg-slate-800 px-3 py-1 text-xs font-bold text-slate-300';
          } else if (retA > retB) {
            badge.textContent = `Ganando: ${tA} (+${fmtNum(retA - retB, 2)}% arriba)`;
            badge.className = 'rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-[#10B981]';
          } else {
            badge.textContent = `Ganando: ${tB} (+${fmtNum(retB - retA, 2)}% arriba)`;
            badge.className = 'rounded-full bg-sky-500/20 px-3 py-1 text-xs font-bold text-sky-300';
          }
        }

        const ctx = document.getElementById(cfg.canvasId);
        if (ctx) {
          let ptsLabels, curveA, curveB;
          if (sess && Array.isArray(sess.history) && sess.history.length >= 2) {
            ptsLabels = [`Inicio (${sess.startedAt})`, ...sess.history.map(h => h.date)];
            curveA = [0, ...sess.history.map(h => Number(h.aPct))];
            curveB = [0, ...sess.history.map(h => Number(h.bPct))];
          } else if (sess) {
            ptsLabels = [`Inicio (${sess.startedTime || 'Hoy'})`, 'Hoy (En vivo)'];
            curveA = [0, Number(retA.toFixed(2))];
            curveB = [0, Number(retB.toFixed(2))];
          } else {
            ptsLabels = ['Entrada', 'Hoy (En vivo)'];
            curveA = [0, Number(retA.toFixed(2))];
            curveB = [0, Number(retB.toFixed(2))];
          }
          if (charts[cfg.chartKey]) charts[cfg.chartKey].destroy();
          charts[cfg.chartKey] = new Chart(ctx, {
            type: 'line',
            data: {
              labels: ptsLabels,
              datasets: [
                { label: `${tA} (%)`, data: curveA, borderColor: '#10B981', backgroundColor: 'rgba(16,185,129,0.10)', fill: true, tension: 0.3, borderWidth: 1.75 },
                { label: `${tB} (%)`, data: curveB, borderColor: '#2563EB', backgroundColor: 'rgba(37,99,235,0.10)', fill: true, tension: 0.3, borderWidth: 1.75 }
              ]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              interaction: { mode: 'index', intersect: false },
              plugins: { legend: { labels: { color: isLightTheme() ? '#1E293B' : '#CBD5E1', font: { size: 11 } } } },
              scales: {
                x: { ticks: { color: isLightTheme() ? '#475569' : '#94A3B8', font: { size: 10 } }, grid: { color: 'rgba(148,163,184,0.04)' } },
                y: { ticks: { color: isLightTheme() ? '#475569' : '#94A3B8', font: { size: 10 }, callback: v => `${v >= 0 ? '+' : ''}${v}%` }, grid: { color: 'rgba(148,163,184,0.04)' } }
              }
            }
          });
        }

        const sumBox = document.getElementById(cfg.prefix + 'summary-box');
        if (sumBox) {
          const invUsdA = (sA * entryA) / parallel;
          const invUsdB = (sB * entryB) / parallel;
          const diffUsdA = valUsdA - invUsdA;
          const diffUsdB = valUsdB - invUsdB;
          let verdictHtml = '';
          if (Math.abs(retA - retB) < 0.01) {
            const momWinner = Math.abs(mA.chg - mB.chg) < 0.01
              ? 'Ambas cerraron sin variación en la última rueda.'
              : (mA.chg > mB.chg
                ? `Última rueda: <strong class="text-[#10B981]">${tA}</strong> (${mA.chg >= 0 ? '+' : ''}${fmtNum(mA.chg, 2)}%) superó a ${tB} (${mB.chg >= 0 ? '+' : ''}${fmtNum(mB.chg, 2)}%).`
                : `Última rueda: <strong class="text-sky-300">${tB}</strong> (${mB.chg >= 0 ? '+' : ''}${fmtNum(mB.chg, 2)}%) superó a ${tA} (${mA.chg >= 0 ? '+' : ''}${fmtNum(mA.chg, 2)}%).`);
            verdictHtml = sess
              ? `<p class="text-amber-200/90">⏳ <strong>VS en curso (${sess.startedAt} ${sess.startedTime || ''})</strong>: el precio de entrada coincide con la cotización actual porque aún no hay nuevos cierres desde el inicio. ${momWinner}</p>`
              : `<p class="text-slate-400">Presiona <strong class="text-[#10B981]">▶ ${cfg.startLabel}</strong> para fijar precios y medir el crecimiento real día a día. ${momWinner}</p>`;
          } else if (retA > retB) {
            verdictHtml = `<p class="text-[#10B981] font-bold">🏆 Va ganando ${tA} con ${retA >= 0 ? '+' : ''}${fmtNum(retA, 2)}% (+${fmtNum(retA - retB, 2)}% por encima de ${tB}).</p>`;
          } else {
            verdictHtml = `<p class="text-sky-300 font-bold">🏆 Va ganando ${tB} con ${retB >= 0 ? '+' : ''}${fmtNum(retB, 2)}% (+${fmtNum(retB - retA, 2)}% por encima de ${tA}).</p>`;
          }
          sumBox.innerHTML = `
            <div class="flex flex-wrap items-center justify-between gap-1 border-b border-slate-800 pb-1.5">
              <span class="font-extrabold uppercase tracking-wider text-slate-300">${cfg.title}</span>
              <span class="text-[10px] text-slate-400">Rendimiento % independiente de la cantidad</span>
            </div>
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div class="rounded-lg bg-slate-900/80 px-2.5 py-2">
                <div class="font-bold text-[#10B981]">${tA} (${sA} tít.)</div>
                <div>Invertido: <strong>$${fmtNum(invUsdA, 2)}</strong> → Hoy: <strong>$${fmtNum(valUsdA, 2)}</strong></div>
                <div>Resultado: <strong class="${diffUsdA >= 0 ? 'text-[#10B981]' : 'text-rose-400'}">${diffUsdA >= 0 ? '+' : '-'}$${fmtNum(Math.abs(diffUsdA), 2)} (${retA >= 0 ? '+' : ''}${fmtNum(retA, 2)}%)</strong></div>
              </div>
              <div class="rounded-lg bg-slate-900/80 px-2.5 py-2">
                <div class="font-bold text-sky-300">${tB} (${sB} tít.)</div>
                <div>Invertido: <strong>$${fmtNum(invUsdB, 2)}</strong> → Hoy: <strong>$${fmtNum(valUsdB, 2)}</strong></div>
                <div>Resultado: <strong class="${diffUsdB >= 0 ? 'text-[#10B981]' : 'text-rose-400'}">${diffUsdB >= 0 ? '+' : '-'}$${fmtNum(Math.abs(diffUsdB), 2)} (${retB >= 0 ? '+' : ''}${fmtNum(retB, 2)}%)</strong></div>
              </div>
            </div>
            ${verdictHtml}
          `;
        }
      }

      var VS2_CFG = {
        prefix: 'vs2-',
        stateKey: 'vsSession2',
        canvasId: 'chart-vs-stocks-2',
        chartKey: 'vsStocks2',
        startLabel: 'Iniciar VS 2',
        title: 'Resumen Comparativo VS 2',
        defaultA: 'RST.B',
        defaultB: 'MVZ.B'
      };

      function renderVs2Stocks() {
        renderVsInstance(VS2_CFG);
      }

      ['vs2-ticker-a', 'vs2-ticker-b', 'vs2-shares-a', 'vs2-shares-b', 'vs2-price-a', 'vs2-price-b'].forEach(id => {
        document.getElementById(id)?.addEventListener('input', renderVs2Stocks);
        document.getElementById(id)?.addEventListener('change', renderVs2Stocks);
      });

      document.getElementById('btn-vs2-start')?.addEventListener('click', () => {
        if (!isProActive()) {
          openProModal('El Plan Free incluye 1 duelo activo. Pásate a PRO para usar el Duelo #2.');
          return;
        }
        const tA = document.getElementById('vs2-ticker-a')?.value || 'RST.B';
        const tB = document.getElementById('vs2-ticker-b')?.value || 'MVZ.B';
        if (tA === tB) {
          showToast('Elige dos acciones distintas para iniciar el VS 2.', 'error');
          return;
        }
        const sA = Math.max(0.0001, Number(document.getElementById('vs2-shares-a')?.value || 1));
        const sB = Math.max(0.0001, Number(document.getElementById('vs2-shares-b')?.value || 1));
        const mA = getVsMktRow(tA);
        const mB = getVsMktRow(tB);
        const pA = Number(document.getElementById('vs2-price-a')?.value || 0) || mA.pBs;
        const pB = Number(document.getElementById('vs2-price-b')?.value || 0) || mB.pBs;
        if (pA <= 0 || pB <= 0) {
          showToast('No hay precio válido para iniciar el VS 2.', 'error');
          return;
        }
        const now = new Date();
        const todayStr = getLocalTodayStr();
        const timeStr = now.toTimeString().slice(0, 5);
        const rA = Number((((mA.pBs - pA) / pA) * 100).toFixed(2));
        const rB = Number((((mB.pBs - pB) / pB) * 100).toFixed(2));
        state.vsSession2 = {
          active: true,
          startedAt: todayStr,
          startedTime: timeStr,
          tickerA: tA,
          tickerB: tB,
          sharesA: sA,
          sharesB: sB,
          entryPriceA: pA,
          entryPriceB: pB,
          history: [{ date: todayStr, aPct: rA, bPct: rB, aBs: mA.pBs, bBs: mB.pBs }]
        };
        saveState();
        renderVs2Stocks();
        showToast(`VS 2 iniciado: ${tA} vs ${tB} desde hoy (${todayStr}).`);
      });

      document.getElementById('btn-vs2-stop')?.addEventListener('click', () => {
        state.vsSession2 = { active: false };
        saveState();
        renderVs2Stocks();
        showToast('VS 2 reiniciado. Ya puedes elegir otras dos acciones.');
      });

      var VSM_COLORS = ['#10B981', '#2563EB', '#F59E0B', '#EC4899', '#8B5CF6', '#06B6D4', '#F97316', '#84CC16', '#E11D48', '#14B8A6'];

      function getVsMultiDraft() {
        if (!Array.isArray(state.vsMultiDraft) || state.vsMultiDraft.length === 0) {
          state.vsMultiDraft = [
            { ticker: 'BVCC', shares: 10, entryPrice: 0 },
            { ticker: 'BPV', shares: 10, entryPrice: 0 },
            { ticker: 'RST.B', shares: 10, entryPrice: 0 }
          ];
        }
        return state.vsMultiDraft;
      }

      function renderVsMulti() {
        const sess = state.vsMultiSession && state.vsMultiSession.active ? state.vsMultiSession : null;
        const addBar = document.getElementById('vsm-add-bar');
        const btnStart = document.getElementById('btn-vsm-start');
        const btnStop = document.getElementById('btn-vsm-stop');
        const statusEl = document.getElementById('vsm-session-status');
        const listEl = document.getElementById('vsm-items-list');
        const badge = document.getElementById('vsm-winner-badge');
        const rankBox = document.getElementById('vsm-ranking-box');
        const parallel = Math.max(1, Number(state.macro.parallel || 1));

        const addTk = document.getElementById('vsm-add-ticker')?.value || 'BVCC';
        const addPriceInp = document.getElementById('vsm-add-price');
        if (addPriceInp) {
          const liveAdd = getVsMktRow(addTk).pBs;
          addPriceInp.placeholder = liveAdd > 0 ? `Hoy: Bs. ${fmtNum(liveAdd, 2)}` : 'Precio hoy';
        }

        if (sess) {
          if (addBar) addBar.classList.add('hidden');
          if (btnStart) btnStart.classList.add('hidden');
          if (btnStop) btnStop.classList.remove('hidden');
          if (statusEl) {
            const startD = new Date(sess.startedAt + 'T00:00:00');
            const nowD = new Date(getLocalTodayStr() + 'T00:00:00');
            const days = Math.max(1, Math.round((nowD - startD) / 86400000) + 1);
            statusEl.textContent = `En curso (${sess.items.length} acc.) · Día ${days}`;
            statusEl.className = 'rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-[#10B981]';
          }
        } else {
          if (addBar) addBar.classList.remove('hidden');
          if (btnStart) btnStart.classList.remove('hidden');
          if (btnStop) btnStop.classList.add('hidden');
          if (statusEl) {
            statusEl.textContent = 'Vista previa (presiona Iniciar Multi-VS)';
            statusEl.className = 'rounded-full bg-slate-800/90 px-3 py-1 text-[11px] font-semibold text-slate-300';
          }
        }

        const rawItems = sess ? sess.items : getVsMultiDraft();
        const evaluated = rawItems.map((it, idx) => {
          const m = getVsMktRow(it.ticker);
          const entry = Number(it.entryPrice || 0) > 0 ? Number(it.entryPrice) : m.pBs;
          const retPct = entry > 0 && m.pBs > 0 ? (((m.pBs - entry) / entry) * 100) : m.chg;
          const sh = Math.max(0.0001, Number(it.shares || 1));
          const invUsd = (sh * entry) / parallel;
          const valUsd = (sh * m.pBs) / parallel;
          return {
            ...it,
            color: VSM_COLORS[idx % VSM_COLORS.length],
            entryPrice: entry,
            livePrice: m.pBs,
            chgToday: m.chg,
            retPct: Number(retPct.toFixed(2)),
            invUsd,
            valUsd,
            diffUsd: valUsd - invUsd
          };
        });

        const todayStr = getLocalTodayStr();
        if (sess) {
          if (!Array.isArray(sess.history)) sess.history = [];
          const snapRates = {};
          evaluated.forEach(e => { snapRates[e.ticker] = e.retPct; });
          const idxH = sess.history.findIndex(h => h.date === todayStr);
          if (idxH >= 0) {
            if (JSON.stringify(sess.history[idxH].rates) !== JSON.stringify(snapRates)) {
              sess.history[idxH] = { date: todayStr, rates: snapRates };
              saveState();
            }
          } else {
            sess.history.push({ date: todayStr, rates: snapRates });
            sess.history.sort((a, b) => a.date.localeCompare(b.date));
            saveState();
          }
        }

        if (listEl) {
          listEl.innerHTML = evaluated.map(e => `
            <div class="vsm-action-card rounded-xl border border-slate-800 bg-slate-900/75 p-2.5 text-xs space-y-1">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="h-2.5 w-2.5 shrink-0 rounded-full" style="background:${e.color}"></span>
                  ${getCompanyLogoHtml(e.ticker, 'sm')}
                  <strong class="vsm-card-title text-white">${e.ticker}</strong>
                  <span class="vsm-card-sub text-[10px] text-slate-400">(${e.shares} tít.)</span>
                </div>
                <div class="flex items-center gap-2">
                  <span class="font-bold ${e.retPct >= 0 ? 'text-[#10B981]' : 'text-rose-400'}">${e.retPct >= 0 ? '+' : ''}${fmtNum(e.retPct, 2)}%</span>
                  ${!sess ? `<button type="button" data-vsm-del="${e.ticker}" title="Quitar acción" class="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300 hover:bg-rose-500/30">×</button>` : ''}
                </div>
              </div>
              <div class="flex flex-wrap justify-between text-[10px] text-slate-400">
                <span class="vsm-card-sub">Entrada: Bs. ${fmtNum(e.entryPrice, 2)} · Hoy: Bs. ${fmtNum(e.livePrice, 2)}</span>
                <span class="vsm-card-usd">$${fmtNum(e.invUsd, 2)} → <strong class="vsm-card-title text-slate-200">$${fmtNum(e.valUsd, 2)}</strong></span>
              </div>
            </div>
          `).join('');
        }

        const ranked = [...evaluated].sort((a, b) => (b.retPct - a.retPct) || (b.chgToday - a.chgToday));
        if (badge) {
          if (ranked.length < 2) {
            badge.textContent = 'Añade 2 o más acciones';
            badge.className = 'rounded-full bg-slate-800 px-3 py-1 text-xs font-bold text-slate-300';
          } else {
            const top = ranked[0];
            badge.textContent = `Líder: ${top.ticker} (${top.retPct >= 0 ? '+' : ''}${fmtNum(top.retPct, 2)}%)`;
            badge.className = 'rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-300';
          }
        }

        const ctx = document.getElementById('chart-vs-multi');
        if (ctx) {
          let ptsLabels;
          if (sess && Array.isArray(sess.history) && sess.history.length >= 2) {
            ptsLabels = [`Inicio (${sess.startedAt})`, ...sess.history.map(h => h.date)];
          } else if (sess) {
            ptsLabels = [`Inicio (${sess.startedTime || 'Hoy'})`, 'Hoy (En vivo)'];
          } else {
            ptsLabels = ['Entrada', 'Hoy (En vivo)'];
          }

          const datasets = evaluated.map(e => {
            let series;
            if (sess && Array.isArray(sess.history) && sess.history.length >= 2) {
              series = [0, ...sess.history.map(h => Number(h.rates?.[e.ticker] ?? 0))];
            } else {
              series = [0, e.retPct];
            }
            return {
              label: `${e.ticker} (%)`,
              data: series,
              borderColor: e.color,
              backgroundColor: 'transparent',
              tension: 0.3,
              borderWidth: 2,
              pointRadius: 2.5
            };
          });

          if (charts.vsMulti) charts.vsMulti.destroy();
          charts.vsMulti = new Chart(ctx, {
            type: 'line',
            data: { labels: ptsLabels, datasets },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              interaction: { mode: 'index', intersect: false },
              plugins: { legend: { labels: { color: isLightTheme() ? '#1E293B' : '#CBD5E1', font: { size: 11 } } } },
              scales: {
                x: { ticks: { color: isLightTheme() ? '#475569' : '#94A3B8', font: { size: 10 } }, grid: { color: 'rgba(148,163,184,0.04)' } },
                y: { ticks: { color: isLightTheme() ? '#475569' : '#94A3B8', font: { size: 10 }, callback: v => `${v >= 0 ? '+' : ''}${v}%` }, grid: { color: 'rgba(148,163,184,0.04)' } }
              }
            }
          });
        }

        if (rankBox) {
          rankBox.innerHTML = `
            <div class="flex items-center justify-between border-b border-slate-800 pb-1.5">
              <span class="font-extrabold uppercase tracking-wider text-amber-300">Ranking Multi-VS (${ranked.length} acciones)</span>
              <span class="text-[10px] text-slate-400">Ordenado por rendimiento %</span>
            </div>
            <div class="space-y-1.5">
              ${ranked.map((r, i) => `
                <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-900/80 px-2.5 py-1.5">
                  <div class="flex items-center gap-2">
                    <span class="font-black text-slate-400">#${i + 1}</span>
                    <span class="h-2 w-2 rounded-full" style="background:${r.color}"></span>
                    <strong class="text-white">${r.ticker}</strong>
                    <span class="text-[10px] text-slate-400">${KNOWN_NAMES[r.ticker] || ''}</span>
                  </div>
                  <div class="flex items-center gap-3">
                    <span class="text-[11px] text-slate-300">$${fmtNum(r.valUsd, 2)} (${r.diffUsd >= 0 ? '+' : '-'}$${fmtNum(Math.abs(r.diffUsd), 2)})</span>
                    <strong class="${r.retPct >= 0 ? 'text-[#10B981]' : 'text-rose-400'}">${r.retPct >= 0 ? '+' : ''}${fmtNum(r.retPct, 2)}%</strong>
                  </div>
                </div>
              `).join('')}
            </div>
          `;
        }
      }

      document.getElementById('btn-unlock-vsm')?.addEventListener('click', () => {
        openProModal('El Duelo Multi-Acción (VS #3) es exclusivo del Plan PRO.');
      });
      document.getElementById('vsm-add-ticker')?.addEventListener('change', renderVsMulti);
      document.getElementById('btn-vsm-add')?.addEventListener('click', () => {
        if (!isProActive()) {
          openProModal('El Duelo Multi-Acción es exclusivo del Plan PRO.');
          return;
        }
        const tk = document.getElementById('vsm-add-ticker')?.value;
        const sh = Math.max(0.0001, Number(document.getElementById('vsm-add-shares')?.value || 10));
        const pr = Math.max(0, Number(document.getElementById('vsm-add-price')?.value || 0));
        if (!tk) return;
        const draft = getVsMultiDraft();
        if (draft.some(x => x.ticker === tk)) {
          showToast(`${tk} ya está agregada en el Multi-VS.`, 'error');
          return;
        }
        draft.push({ ticker: tk, shares: sh, entryPrice: pr });
        if (document.getElementById('vsm-add-price')) document.getElementById('vsm-add-price').value = '';
        saveState();
        renderVsMulti();
        showToast(`${tk} añadida al Multi-VS.`);
      });
      document.getElementById('vsm-items-list')?.addEventListener('click', e => {
        const btn = e.target.closest('[data-vsm-del]');
        if (!btn) return;
        const draft = getVsMultiDraft();
        if (draft.length <= 2) {
          showToast('Debes mantener al menos 2 acciones en el duelo.', 'error');
          return;
        }
        state.vsMultiDraft = draft.filter(x => x.ticker !== btn.dataset.vsmDel);
        saveState();
        renderVsMulti();
      });
      document.getElementById('btn-vsm-start')?.addEventListener('click', () => {
        if (!isProActive()) {
          openProModal('El Duelo Multi-Acción es exclusivo del Plan PRO.');
          return;
        }
        const draft = getVsMultiDraft();
        if (draft.length < 2) {
          showToast('Añade al menos 2 acciones para iniciar el Multi-VS.', 'error');
          return;
        }
        const now = new Date();
        const todayStr = getLocalTodayStr();
        const timeStr = now.toTimeString().slice(0, 5);
        const items = draft.map(it => {
          const live = getVsMktRow(it.ticker).pBs;
          return {
            ticker: it.ticker,
            shares: Math.max(0.0001, Number(it.shares || 1)),
            entryPrice: Number(it.entryPrice || 0) > 0 ? Number(it.entryPrice) : live
          };
        });
        if (items.some(x => x.entryPrice <= 0)) {
          showToast('Verifica que todas las acciones tengan precio válido.', 'error');
          return;
        }
        const initRates = {};
        items.forEach(it => {
          const live = getVsMktRow(it.ticker).pBs;
          initRates[it.ticker] = Number((((live - it.entryPrice) / it.entryPrice) * 100).toFixed(2));
        });
        state.vsMultiSession = {
          active: true,
          startedAt: todayStr,
          startedTime: timeStr,
          items,
          history: [{ date: todayStr, rates: initRates }]
        };
        saveState();
        renderVsMulti();
        showToast(`Multi-VS iniciado con ${items.length} acciones desde hoy (${todayStr}).`);
      });
      document.getElementById('btn-vsm-stop')?.addEventListener('click', () => {
        state.vsMultiSession = { active: false };
        saveState();
        renderVsMulti();
        showToast('Multi-VS reiniciado. Ya puedes modificar la lista de acciones.');
      });


      [
        ['vs-ticker-a', 'vs-price-a', renderVsStocks],
        ['vs-ticker-b', 'vs-price-b', renderVsStocks],
        ['vs2-ticker-a', 'vs2-price-a', renderVs2Stocks],
        ['vs2-ticker-b', 'vs2-price-b', renderVs2Stocks]
      ].forEach(([tkId, prId, fn]) => {
        document.getElementById(tkId)?.addEventListener('change', () => {
          const pEl = document.getElementById(prId);
          if (pEl && !pEl.disabled) pEl.value = '';
          fn();
        });
      });

      ['vs-ticker-a', 'vs-ticker-b', 'vs-shares-a', 'vs-shares-b', 'vs-price-a', 'vs-price-b'].forEach(id => {
        document.getElementById(id)?.addEventListener('input', renderVsStocks);
        document.getElementById(id)?.addEventListener('change', renderVsStocks);
      });

      document.getElementById('btn-vs-start')?.addEventListener('click', () => {
        const tA = document.getElementById('vs-ticker-a')?.value || 'BVCC';
        const tB = document.getElementById('vs-ticker-b')?.value || 'BPV';
        if (tA === tB) {
          showToast('Elige dos acciones distintas para iniciar el VS.', 'error');
          return;
        }
        const sA = Math.max(0.0001, Number(document.getElementById('vs-shares-a')?.value || 100));
        const sB = Math.max(0.0001, Number(document.getElementById('vs-shares-b')?.value || 100));
        const mA = getVsMktRow(tA);
        const mB = getVsMktRow(tB);
        const pA = Number(document.getElementById('vs-price-a')?.value || 0) || mA.pBs;
        const pB = Number(document.getElementById('vs-price-b')?.value || 0) || mB.pBs;
        if (pA <= 0 || pB <= 0) {
          showToast('No hay precio válido para iniciar el VS.', 'error');
          return;
        }
        const now = new Date();
        const todayStr = getLocalTodayStr();
        const timeStr = now.toTimeString().slice(0, 5);
        const rA = Number((((mA.pBs - pA) / pA) * 100).toFixed(2));
        const rB = Number((((mB.pBs - pB) / pB) * 100).toFixed(2));
        state.vsSession = {
          active: true,
          startedAt: todayStr,
          startedTime: timeStr,
          tickerA: tA,
          tickerB: tB,
          sharesA: sA,
          sharesB: sB,
          entryPriceA: pA,
          entryPriceB: pB,
          history: [{ date: todayStr, aPct: rA, bPct: rB, aBs: mA.pBs, bBs: mB.pBs }]
        };
        saveState();
        renderVsStocks();
        showToast(`VS iniciado: ${tA} vs ${tB} desde hoy (${todayStr}).`);
      });

      document.getElementById('btn-vs-stop')?.addEventListener('click', () => {
        state.vsSession = { active: false };
        saveState();
        renderVsStocks();
        showToast('VS reiniciado. Ya puedes elegir dos acciones nuevas.');
      });


      document.getElementById('mkt-sim-slider')?.addEventListener('input', renderProjection);
      document.getElementById('mkt-sim-fx-slider')?.addEventListener('input', renderProjection);
      document.getElementById('btn-mkt-sim-reset')?.addEventListener('click', () => {
        const s1 = document.getElementById('mkt-sim-slider');
        const s2 = document.getElementById('mkt-sim-fx-slider');
        if (s1) s1.value = '0';
        if (s2) s2.value = '0';
        renderProjection();
      });
      document.querySelectorAll('[data-mkt-preset]').forEach(btn => {
        btn.addEventListener('click', () => {
          const s1 = document.getElementById('mkt-sim-slider');
          if (s1) s1.value = btn.dataset.mktPreset;
          renderProjection();
        });
      });
