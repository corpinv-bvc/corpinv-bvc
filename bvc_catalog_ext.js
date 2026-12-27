/*
 * Archivo: bvc-catalog-ext.js
 * Version: 2026-12-26 (v1.0.0)
 * Cambio clave: Extiende bvc-catalog.js sin tocar ninguno de los 40 logos base64 existentes.
 * - Agrega 5 emisoras oficiales faltantes verificadas en Mercosur Casa de Bolsa y BVC:
 *   ARC.A, PER, RFM, CIE y PIV.A (total 45 emisoras).
 * - Asigna sectores y logos SVG limpios (reutilizando ARC.B para ARC.A y PIV.B para PIV.A).
 * - Retira ABC.B (unificada en ABC.A el 16-12-2026) de listas/alertas de mercado activas
 *   sin afectar el historial ni las carteras guardadas.
 */

(function () {
  if (window.__pbvcCatalogExtLoaded) return;
  window.__pbvcCatalogExtLoaded = true;

  var EXTRA_NAMES = {
    'ARC.A': 'Arca Inmuebles y Valores A',
    'PER': 'PC-IBC Fondo Mutual (Per Capital)',
    'RFM': 'Rendivalores Fondo Mutual Cap. Cerrado',
    'CIE': 'Corporación Industrial de Energía',
    'PIV.A': 'Pivca Clase A'
  };

  var EXTRA_SECTORS = {
    'ARC.A': 'Inmobiliario y Valores',
    'PER': 'Banca y Finanzas',
    'RFM': 'Banca y Finanzas',
    'CIE': 'Telecom y Energía',
    'PIV.A': 'Inmobiliario y Valores'
  };

  function makeSvgLogo(bg, fg, topText, subText, accent) {
    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">' +
      '<rect width="128" height="128" rx="64" fill="' + bg + '"/>' +
      '<circle cx="64" cy="64" r="56" fill="none" stroke="' + accent + '" stroke-width="5" opacity="0.85"/>' +
      '<text x="64" y="' + (subText ? '62' : '74') + '" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="' + (topText.length >= 3 ? '34' : '40') + '" fill="' + fg + '" letter-spacing="1">' + topText + '</text>' +
      (subText ? '<text x="64" y="88" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="15" fill="' + accent + '" letter-spacing="1.2">' + subText + '</text>' : '') +
      '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  var EXTRA_LOGOS = {
    'PER': makeSvgLogo('#0f172a', '#f8fafc', 'PER', 'CAPITAL', '#10b981'),
    'RFM': makeSvgLogo('#1e293b', '#f8fafc', 'RFM', 'F. MUTUAL', '#f59e0b'),
    'CIE': makeSvgLogo('#0c4a6e', '#f0f9ff', 'CIE', 'ENERGÍA', '#38bdf8')
  };

  // Emisoras unificadas/retiradas de la pizarra activa (NO borra registros historicos del usuario)
  window.PBVC_RETIRED_TICKERS = ['ABC.B'];

  function applyCatalogExtension() {
    if (typeof KNOWN_NAMES === 'object' && KNOWN_NAMES) {
      Object.keys(EXTRA_NAMES).forEach(function (tk) {
        if (!KNOWN_NAMES[tk]) KNOWN_NAMES[tk] = EXTRA_NAMES[tk];
      });
    }

    if (typeof TICKER_SECTORS === 'object' && TICKER_SECTORS) {
      Object.keys(EXTRA_SECTORS).forEach(function (tk) {
        if (!TICKER_SECTORS[tk]) TICKER_SECTORS[tk] = EXTRA_SECTORS[tk];
      });
    }

    if (typeof COMPANY_LOGOS === 'object' && COMPANY_LOGOS) {
      if (!COMPANY_LOGOS['ARC.A'] && COMPANY_LOGOS['ARC.B']) COMPANY_LOGOS['ARC.A'] = COMPANY_LOGOS['ARC.B'];
      if (!COMPANY_LOGOS['PIV.A'] && COMPANY_LOGOS['PIV.B']) COMPANY_LOGOS['PIV.A'] = COMPANY_LOGOS['PIV.B'];
      Object.keys(EXTRA_LOGOS).forEach(function (tk) {
        if (!COMPANY_LOGOS[tk]) COMPANY_LOGOS[tk] = EXTRA_LOGOS[tk];
      });
    }

    // Re-poblar selectores con las 45 emisoras si ya existe la funcion
    if (typeof populateBvcSelects === 'function') {
      try { populateBvcSelects(); } catch (_) {}
    }

    // Filtrar ABC.B de cotizaciones/alertas de mercado activas (preservando historiales)
    if (typeof window.getNormalizedMarketRows === 'function' && !window.__pbvcNormWrapped) {
      var origNorm = window.getNormalizedMarketRows;
      window.getNormalizedMarketRows = function () {
        var rows = origNorm.apply(this, arguments);
        if (!Array.isArray(rows)) return rows;
        return rows.filter(function (r) {
          var tk = String((r && r.ticker) || '').toUpperCase();
          return window.PBVC_RETIRED_TICKERS.indexOf(tk) === -1;
        });
      };
      window.__pbvcNormWrapped = true;
    }
  }

  applyCatalogExtension();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyCatalogExtension);
  }
})();