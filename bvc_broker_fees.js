/*
 * Archivo: bvc-broker-fees.js
 * Version: 2026-12-29 (v2.0.0)
 * Descripcion:
 *   Catalogo de Casas de Bolsa de Venezuela con calculo automatico editable de comisiones:
 *   - Comision Casa de Bolsa (%) editable
 *   - IVA (16% sobre la comision)
 *   - Derechos de registro BVC / CVV / SUNAVAL (~0,20% editable)
 *   Se conecta sin modificar logica existente a #trade-shares, #trade-price,
 *   #trade-fee-comision, #trade-fee-iva, #trade-fee-reg y #trade-fee.
 *   Expone window.PBVCBrokerFees para reutilizarse en Calculadoras y Ceiba IA.
 */
(function () {
  var STORAGE_KEY = 'pbvc_selected_broker_v2';

  var BROKERS = [
    { id: 'estandar', name: 'Estándar BVC (4,00% + IVA + Reg.)', comPct: 4.00, ivaOnComPct: 16.0, regPct: 0.10 },
    { id: 'rendivalores', name: 'Rendivalores Casa de Bolsa', comPct: 4.00, ivaOnComPct: 16.0, regPct: 0.10 },
    { id: 'mercosur', name: 'Mercosur Casa de Bolsa', comPct: 3.50, ivaOnComPct: 16.0, regPct: 0.10 },
    { id: 'fivenca', name: 'Fivenca Casa de Bolsa', comPct: 3.50, ivaOnComPct: 16.0, regPct: 0.10 },
    { id: 'ratio', name: 'Ratio Casa de Bolsa', comPct: 3.00, ivaOnComPct: 16.0, regPct: 0.10 },
    { id: 'interbono', name: 'Interbono Casa de Bolsa', comPct: 3.50, ivaOnComPct: 16.0, regPct: 0.10 },
    { id: 'solfin', name: 'Solfin Casa de Bolsa', comPct: 3.50, ivaOnComPct: 16.0, regPct: 0.10 },
    { id: 'maximiza', name: 'Maximiza Casa de Bolsa', comPct: 4.00, ivaOnComPct: 16.0, regPct: 0.10 },
    { id: 'cajacaracas', name: 'Caja Caracas Casa de Bolsa', comPct: 3.50, ivaOnComPct: 16.0, regPct: 0.10 },
    { id: 'valoris', name: 'Valoris Casa de Bolsa', comPct: 3.50, ivaOnComPct: 16.0, regPct: 0.10 },
    { id: 'activalores', name: 'Activalores Casa de Bolsa', comPct: 4.00, ivaOnComPct: 16.0, regPct: 0.10 },
    { id: 'personalizada', name: 'Otra / Comisión personalizada', comPct: 4.00, ivaOnComPct: 16.0, regPct: 0.10 }
  ];

  function getBrokerById(id) {
    for (var i = 0; i < BROKERS.length; i++) {
      if (BROKERS[i].id === id) return BROKERS[i];
    }
    return BROKERS[0];
  }

  function getSavedBrokerId() {
    try {
      return localStorage.getItem(STORAGE_KEY) || 'estandar';
    } catch (_) {
      return 'estandar';
    }
  }

  function saveBrokerId(id) {
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch (_) {}
  }

  function computeBreakdown(brutoBs, brokerId, overrideComPct) {
    var bruto = Number(brutoBs) || 0;
    var broker = getBrokerById(brokerId);
    var comPct = (overrideComPct !== undefined && overrideComPct !== null && overrideComPct !== '' && !isNaN(Number(overrideComPct)))
      ? Math.max(0, Number(overrideComPct))
      : broker.comPct;
    var ivaPct = broker.ivaOnComPct;
    var regPct = broker.regPct;

    var comision = bruto * (comPct / 100);
    var iva = comision * (ivaPct / 100);
    var reg = bruto * (regPct / 100);
    var total = comision + iva + reg;
    var totalPct = comPct + (comPct * (ivaPct / 100)) + regPct;

    return {
      broker: broker,
      comPct: comPct,
      totalPct: Number(totalPct.toFixed(2)),
      comision: Number(comision.toFixed(2)),
      iva: Number(iva.toFixed(2)),
      reg: Number(reg.toFixed(2)),
      total: Number(total.toFixed(2))
    };
  }

  function populateSelect(selectEl, selectedId) {
    if (!selectEl) return;
    selectEl.innerHTML = '';
    for (var i = 0; i < BROKERS.length; i++) {
      var b = BROKERS[i];
      var opt = document.createElement('option');
      opt.value = b.id;
      var eff = computeBreakdown(100, b.id).totalPct;
      opt.textContent = b.name + ' (~' + eff.toFixed(2).replace('.', ',') + '% total)';
      if (b.id === selectedId) opt.selected = true;
      selectEl.appendChild(opt);
    }
  }

  function triggerInputEvent(el) {
    if (!el) return;
    try {
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    } catch (_) {}
  }

  function attachToTradeForm() {
    var comInput = document.getElementById('trade-fee-comision');
    var ivaInput = document.getElementById('trade-fee-iva');
    var regInput = document.getElementById('trade-fee-reg');
    var feeInput = document.getElementById('trade-fee');
    var sharesInput = document.getElementById('trade-shares');
    var priceInput = document.getElementById('trade-price');

    if (!comInput || !sharesInput || !priceInput) return;
    if (document.getElementById('pbvc-broker-row')) return;

    var hostGrid = comInput.closest('.grid') || comInput.parentElement;
    if (!hostGrid || !hostGrid.parentElement) return;

    var savedId = getSavedBrokerId();
    var initialBroker = getBrokerById(savedId);

    var row = document.createElement('div');
    row.id = 'pbvc-broker-row';
    row.className = 'grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-2.5';
    row.innerHTML =
      '<div class="sm:col-span-2">' +
        '<label for="pbvc-trade-broker" class="block text-[11px] font-semibold text-slate-400">Casa de Bolsa (auto-comisión)</label>' +
        '<select id="pbvc-trade-broker" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-[#D4A743] focus:outline-none"></select>' +
      '</div>' +
      '<div>' +
        '<label for="pbvc-trade-broker-pct" class="block text-[11px] font-semibold text-slate-400">Comisión (%) editable</label>' +
        '<input id="pbvc-trade-broker-pct" type="number" min="0" max="20" step="0.05" value="' + initialBroker.comPct.toFixed(2) + '" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-[#D4A743] focus:outline-none" />' +
      '</div>';

    hostGrid.parentElement.insertBefore(row, hostGrid);

    var selectEl = document.getElementById('pbvc-trade-broker');
    var pctEl = document.getElementById('pbvc-trade-broker-pct');
    populateSelect(selectEl, savedId);

    function recalcFees() {
      var shares = parseFloat(sharesInput.value) || 0;
      var price = parseFloat(priceInput.value) || 0;
      var bruto = shares * price;
      if (bruto <= 0) return;

      var bd = computeBreakdown(bruto, selectEl.value, pctEl.value);
      comInput.value = bd.comision.toFixed(2);
      if (ivaInput) ivaInput.value = bd.iva.toFixed(2);
      if (regInput) regInput.value = bd.reg.toFixed(2);
      if (feeInput) feeInput.value = bd.total.toFixed(2);
      triggerInputEvent(feeInput || comInput);
    }

    selectEl.addEventListener('change', function () {
      var b = getBrokerById(selectEl.value);
      saveBrokerId(b.id);
      pctEl.value = b.comPct.toFixed(2);
      recalcFees();
    });

    pctEl.addEventListener('input', recalcFees);
    sharesInput.addEventListener('input', recalcFees);
    priceInput.addEventListener('input', recalcFees);
  }

  function attachToCalculator(selectId, pctInputId) {
    var selectEl = document.getElementById(selectId);
    var pctEl = document.getElementById(pctInputId);
    if (!selectEl || !pctEl) return;

    var savedId = getSavedBrokerId();
    populateSelect(selectEl, savedId);
    var initial = computeBreakdown(100, savedId);
    if (!pctEl.value) pctEl.value = initial.totalPct.toFixed(2);

    selectEl.addEventListener('change', function () {
      var bd = computeBreakdown(100, selectEl.value);
      saveBrokerId(selectEl.value);
      pctEl.value = bd.totalPct.toFixed(2);
      triggerInputEvent(pctEl);
    });
  }

  function init() {
    attachToTradeForm();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.PBVCBrokerFees = {
    getCatalog: function () { return BROKERS.slice(); },
    getBrokerById: getBrokerById,
    getSavedBrokerId: getSavedBrokerId,
    computeBreakdown: computeBreakdown,
    populateSelect: populateSelect,
    attachToTradeForm: attachToTradeForm,
    attachToCalculator: attachToCalculator
  };
})();