/*
 * Archivo: bvc-excel-free.js
 * Version: 2026-12-29 (v2.0.0)
 * Descripcion:
 *   Modulo 100% FREE para PORTAFOLIO.BVC:
 *   1) Descarga plantilla oficial .xlsx con columnas y ejemplos BVC.
 *   2) Importa ordenes masivas desde .xlsx, .xls o .csv sin borrar ordenes previas.
 *   3) Exporta todo el registro de ordenes de la cartera activa a .xlsx.
 *   Carga SheetJS bajo demanda para no frenar la carga inicial de la app.
 *   Expone window.PBVCExcelFree = { downloadTemplate, exportTrades, importFile, bindButtons }.
 */
(function () {
  var SHEETJS_CDN = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
  var sheetJsPromise = null;

  function notify(msg, type) {
    if (typeof window.showToast === 'function') {
      window.showToast(msg, type || 'success');
    } else {
      console.log('[PBVCExcelFree]', msg);
    }
  }

  function loadSheetJS() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (sheetJsPromise) return sheetJsPromise;
    sheetJsPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = SHEETJS_CDN;
      s.async = true;
      s.onload = function () {
        if (window.XLSX) resolve(window.XLSX);
        else reject(new Error('No se pudo inicializar SheetJS'));
      };
      s.onerror = function () {
        sheetJsPromise = null;
        reject(new Error('Error de red al cargar librería Excel'));
      };
      document.head.appendChild(s);
    });
    return sheetJsPromise;
  }

  function getActiveTradesArray() {
    if (window.state && Array.isArray(window.state.trades)) return window.state.trades;
    if (typeof window.getActivePortfolio === 'function') {
      var p = window.getActivePortfolio();
      if (p && Array.isArray(p.trades)) return p.trades;
    }
    return [];
  }

  function normalizeNumber(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var s = String(v || '').trim();
    if (!s) return 0;
    // Soporta formato 1.250,50 o 1250.50
    if (s.indexOf(',') !== -1 && s.indexOf('.') !== -1) {
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
        s = s.replace(/\./g, '').replace(',', '.');
      } else {
        s = s.replace(/,/g, '');
      }
    } else if (s.indexOf(',') !== -1) {
      s = s.replace(',', '.');
    }
    s = s.replace(/[^0-9.-]/g, '');
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }

  function normalizeDate(v) {
    if (!v) return new Date().toISOString().slice(0, 10);
    if (typeof v === 'number' && window.XLSX && window.XLSX.SSF) {
      var d = window.XLSX.SSF.parse_date_code(v);
      if (d && d.y && d.m && d.d) {
        return d.y + '-' + String(d.m).padStart(2, '0') + '-' + String(d.d).padStart(2, '0');
      }
    }
    var s = String(v).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    var m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (m) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
    return new Date().toISOString().slice(0, 10);
  }

  async function downloadTemplate() {
    try {
      var XLSX = await loadSheetJS();
      var rows = [
        {
          Fecha: '2026-12-15',
          Tipo: 'COMPRA',
          Ticker: 'BVCC',
          Cantidad: 100,
          Precio_Bs: 920.00,
          Comision_Bs: 4360.80,
          Tasa_Paralelo: 58.50,
          Tasa_BCV: 51.20,
          Casa_Bolsa: 'Rendivalores',
          Notas: 'Ejemplo de compra (puedes borrar esta fila)'
        },
        {
          Fecha: '2026-12-20',
          Tipo: 'COMPRA',
          Ticker: 'RST.B',
          Cantidad: 250,
          Precio_Bs: 610.00,
          Comision_Bs: 7228.50,
          Tasa_Paralelo: 59.10,
          Tasa_BCV: 51.80,
          Casa_Bolsa: 'Mercosur',
          Notas: 'Ejemplo de compra'
        }
      ];
      var ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [
        { wch: 12 }, { wch: 10 }, { wch: 10 }, { wch: 11 },
        { wch: 13 }, { wch: 13 }, { wch: 14 }, { wch: 12 },
        { wch: 16 }, { wch: 36 }
      ];
      var wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Ordenes_BVC');
      XLSX.writeFile(wb, 'Plantilla_PORTAFOLIO_BVC.xlsx');
      notify('Plantilla Excel descargada.');
    } catch (err) {
      notify(err.message || 'No se pudo generar la plantilla Excel.', 'error');
    }
  }

  async function exportTrades() {
    try {
      var XLSX = await loadSheetJS();
      var trades = getActiveTradesArray();
      if (!trades.length) {
        notify('No hay órdenes registradas para exportar.', 'error');
        return;
      }
      var rows = trades.map(function (t) {
        return {
          Fecha: t.date || '',
          Tipo: String(t.type || 'buy').toLowerCase() === 'sell' ? 'VENTA' : 'COMPRA',
          Ticker: String(t.ticker || '').toUpperCase(),
          Cantidad: Number(t.shares || 0),
          Precio_Bs: Number(t.price || 0),
          Comision_Bs: Number(t.fee || 0),
          Tasa_Paralelo: Number(t.rateParallel || t.rate || 0),
          Tasa_BCV: Number(t.rateBcv || 0),
          Casa_Bolsa: t.broker || '',
          Notas: t.notes || ''
        };
      });
      var ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [
        { wch: 12 }, { wch: 10 }, { wch: 10 }, { wch: 11 },
        { wch: 13 }, { wch: 13 }, { wch: 14 }, { wch: 12 },
        { wch: 16 }, { wch: 32 }
      ];
      var wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Mis_Ordenes_BVC');
      var today = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, 'PORTAFOLIO_BVC_Ordenes_' + today + '.xlsx');
      notify('Exportadas ' + rows.length + ' órdenes a Excel.');
    } catch (err) {
      notify(err.message || 'Error al exportar a Excel.', 'error');
    }
  }

  async function importFile(file) {
    if (!file) return { ok: false, imported: 0 };
    try {
      var XLSX = await loadSheetJS();
      var buf = await file.arrayBuffer();
      var wb = XLSX.read(buf, { type: 'array' });
      var firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        notify('El archivo no contiene hojas válidas.', 'error');
        return { ok: false, imported: 0 };
      }
      var rawRows = XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: '' });
      if (!rawRows.length) {
        notify('El archivo está vacío.', 'error');
        return { ok: false, imported: 0 };
      }

      var importedList = [];
      for (var i = 0; i < rawRows.length; i++) {
        var r = rawRows[i];
        var ticker = String(r.Ticker || r.ticker || r.Accion || r.Acción || r.Emisora || '').trim().toUpperCase();
        var shares = normalizeNumber(r.Cantidad || r.cantidad || r.Titulos || r.Títulos || r.Shares);
        var price = normalizeNumber(r.Precio_Bs || r.Precio || r.precio || r.Price);
        if (!ticker || shares <= 0 || price <= 0) continue;

        var rawType = String(r.Tipo || r.tipo || r.Operacion || r.Operación || 'COMPRA').trim().toUpperCase();
        var type = (rawType.indexOf('VENT') !== -1 || rawType === 'SELL' || rawType === 'V') ? 'sell' : 'buy';
        var fee = normalizeNumber(r.Comision_Bs || r.Comision || r.Comisión || r.Fee);
        var ratePar = normalizeNumber(r.Tasa_Paralelo || r.Paralelo || r.Tasa || r.Rate);
        var rateBcv = normalizeNumber(r.Tasa_BCV || r.BCV);

        importedList.push({
          id: 'imp_' + Date.now() + '_' + i + '_' + Math.random().toString(36).slice(2, 6),
          date: normalizeDate(r.Fecha || r.fecha || r.Date),
          type: type,
          ticker: ticker,
          shares: shares,
          price: price,
          fee: fee,
          rateParallel: ratePar > 0 ? ratePar : (window.state && window.state.parallelRate ? Number(window.state.parallelRate) : 0),
          rateBcv: rateBcv > 0 ? rateBcv : (window.state && window.state.bcvRate ? Number(window.state.bcvRate) : 0),
          broker: String(r.Casa_Bolsa || r.CasaBolsa || r.Broker || '').trim(),
          notes: String(r.Notas || r.notas || 'Importado desde Excel').trim()
        });
      }

      if (!importedList.length) {
        notify('No se encontraron filas válidas (requiere Ticker, Cantidad y Precio_Bs).', 'error');
        return { ok: false, imported: 0 };
      }

      var trades = getActiveTradesArray();
      for (var j = 0; j < importedList.length; j++) {
        trades.push(importedList[j]);
      }

      if (typeof window.saveState === 'function') window.saveState();
      if (typeof window.renderAll === 'function') window.renderAll();
      if (typeof window.pushToCloud === 'function') {
        try { window.pushToCloud(); } catch (_) {}
      }

      notify('Se importaron ' + importedList.length + ' órdenes correctamente.');
      return { ok: true, imported: importedList.length };
    } catch (err) {
      notify(err.message || 'No se pudo leer el archivo Excel/CSV.', 'error');
      return { ok: false, imported: 0 };
    }
  }

  function bindButtons() {
    document.addEventListener('click', function (ev) {
      var tplBtn = ev.target && ev.target.closest ? ev.target.closest('[data-pbvc-excel-template]') : null;
      if (tplBtn) {
        ev.preventDefault();
        downloadTemplate();
        return;
      }
      var expBtn = ev.target && ev.target.closest ? ev.target.closest('[data-pbvc-excel-export]') : null;
      if (expBtn) {
        ev.preventDefault();
        exportTrades();
        return;
      }
      var impBtn = ev.target && ev.target.closest ? ev.target.closest('[data-pbvc-excel-import-btn]') : null;
      if (impBtn) {
        ev.preventDefault();
        var fileInput = document.getElementById('pbvc-excel-file-input');
        if (!fileInput) {
          fileInput = document.createElement('input');
          fileInput.id = 'pbvc-excel-file-input';
          fileInput.type = 'file';
          fileInput.accept = '.xlsx,.xls,.csv';
          fileInput.className = 'hidden';
          fileInput.addEventListener('change', function () {
            if (fileInput.files && fileInput.files[0]) {
              importFile(fileInput.files[0]).finally(function () {
                fileInput.value = '';
              });
            }
          });
          document.body.appendChild(fileInput);
        }
        fileInput.click();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindButtons);
  } else {
    bindButtons();
  }

  window.PBVCExcelFree = {
    downloadTemplate: downloadTemplate,
    exportTrades: exportTrades,
    importFile: importFile,
    bindButtons: bindButtons
  };
})();