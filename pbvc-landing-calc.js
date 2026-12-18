/* Archivo: pbvc-landing-calc.js | Versión: 2026-12-17 | Cambio: Conversor Bs./USD (BCV y Paralelo), brecha y calculadora de salida neta sin perder en portada */
(function () {
  function parseNum(val, fallback) {
    if (val === undefined || val === null) return fallback;
    const clean = String(val).trim().replace(/\s+/g, '').replace(',', '.');
    if (clean === '') return fallback;
    const n = Number(clean);
    return Number.isFinite(n) ? n : fallback;
  }

  function fmtUsd(n) {
    return '$' + Number(n || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtBs(n) {
    return 'Bs. ' + Number(n || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtPct(n) {
    const num = Number(n || 0);
    const sign = num > 0 ? '+' : '';
    return sign + num.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
  }

  function getRates() {
    const stMacro = (window.state && window.state.macro) ? window.state.macro : {};
    const bcvInp = document.getElementById('pbvc-calc-bcv');
    const parInp = document.getElementById('pbvc-calc-par');

    let bcv = parseNum(bcvInp && bcvInp.value, NaN);
    if (!Number.isFinite(bcv) || bcv <= 0) {
      bcv = parseNum(stMacro.bcv, 939.32);
    }

    let par = parseNum(parInp && parInp.value, NaN);
    if (!Number.isFinite(par) || par <= 0) {
      par = parseNum(stMacro.parallel, 1095.05);
    }

    return {
      bcv: bcv > 0 ? bcv : 939.32,
      par: par > 0 ? par : 1095.05
    };
  }

  function recalculateLandingTools() {
    const bsInp = document.getElementById('pbvc-calc-bs');
    const buyInp = document.getElementById('pbvc-calc-buy-price');
    const feeBuyInp = document.getElementById('pbvc-calc-fee-buy');
    const feeSellInp = document.getElementById('pbvc-calc-fee-sell');

    const outUsdBcv = document.getElementById('pbvc-out-usd-bcv');
    const outUsdPar = document.getElementById('pbvc-out-usd-par');
    const outGap = document.getElementById('pbvc-out-gap');
    const outExitPrice = document.getElementById('pbvc-out-exit-price');
    const outNeededPct = document.getElementById('pbvc-out-needed-pct');

    if (!bsInp || !outUsdBcv || !outUsdPar || !outGap || !outExitPrice || !outNeededPct) return;

    const { bcv, par } = getRates();
    const bsAmount = Math.max(0, parseNum(bsInp.value, 0));
    const buyPrice = Math.max(0, parseNum(buyInp && buyInp.value, 0));
    const feeBuyPct = Math.max(0, Math.min(90, parseNum(feeBuyInp && feeBuyInp.value, 4.74)));
    const feeSellPct = Math.max(0, Math.min(90, parseNum(feeSellInp && feeSellInp.value, 5.74)));

    const usdBcv = bsAmount / bcv;
    const usdPar = bsAmount / par;
    const gapPct = ((par - bcv) / bcv) * 100;

    outUsdBcv.textContent = fmtUsd(usdBcv);
    outUsdPar.textContent = fmtUsd(usdPar);
    outGap.textContent = fmtPct(gapPct);

    // Costo efectivo de entrada tras comisión de compra y precio mínimo de venta neto tras comisión de venta
    const fBuy = feeBuyPct / 100;
    const fSell = feeSellPct / 100;
    const denom = Math.max(0.05, 1 - fSell);

    if (buyPrice > 0) {
      const effectiveBuy = buyPrice * (1 + fBuy);
      const breakEvenSell = effectiveBuy / denom;
      const neededGainPct = ((breakEvenSell - buyPrice) / buyPrice) * 100;
      outExitPrice.textContent = fmtBs(breakEvenSell);
      outNeededPct.textContent = fmtPct(neededGainPct);
    } else {
      outExitPrice.textContent = 'Bs. 0,00';
      outNeededPct.textContent = '0,00%';
    }
  }

  function bindEvents() {
    ['pbvc-calc-bs', 'pbvc-calc-bcv', 'pbvc-calc-par', 'pbvc-calc-buy-price', 'pbvc-calc-fee-buy', 'pbvc-calc-fee-sell'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', recalculateLandingTools);
        el.addEventListener('change', recalculateLandingTools);
      }
    });

    const syncBtn = document.getElementById('pbvc-calc-sync-rates');
    if (syncBtn) {
      syncBtn.addEventListener('click', function () {
        const bcvInp = document.getElementById('pbvc-calc-bcv');
        const parInp = document.getElementById('pbvc-calc-par');
        const stMacro = (window.state && window.state.macro) ? window.state.macro : {};
        if (bcvInp && Number(stMacro.bcv) > 0) bcvInp.value = Number(stMacro.bcv).toFixed(2);
        if (parInp && Number(stMacro.parallel) > 0) parInp.value = Number(stMacro.parallel).toFixed(2);
        recalculateLandingTools();
      });
    }

    recalculateLandingTools();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindEvents);
  } else {
    bindEvents();
  }
})();