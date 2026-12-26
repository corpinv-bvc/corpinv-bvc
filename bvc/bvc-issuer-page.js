/*
- Archivo: bvc/bvc-issuer-page.js
- Version: 2026-12-26 (v1.0.0)
- Carga en vivo precio, Bid/Ask, spread, SMA20, volumen e historia de 20 sesiones
- desde Supabase public.market_prices + tasas BCV/Paralelo via DolarApi.
 */
(function () {
  var SB_URL = 'https://cnhpnpbzfnjrhetbjrxr.supabase.co';
  var SB_KEY = 'sb_publishable_V9l6kdvxy1OmJEHkxIWZCQ_-krvuR0t';
  var root = document.getElementById('issuer-app');
  if (!root) return;
  var ticker = (root.dataset.ticker || '').toUpperCase().trim();
  if (!ticker) return;

  function fmt(n, d) {
    var v = Number(n || 0);
    return v.toLocaleString('es-VE', { minimumFractionDigits: d === undefined ? 2 : d, maximumFractionDigits: d === undefined ? 2 : d });
  }
  function setText(id, val) {
    var el = document.getElementById(id);
    if (el) el.textContent = val;
  }

  function renderChart(points, sma) {
    var box = document.getElementById('issuer-chart');
    if (!box) return;
    var clean = Array.isArray(points) ? points.filter(function (p) { return p && Number(p.close) > 0; }) : [];
    if (clean.length < 2) {
      box.innerHTML = '<p style="font-size:12px;opacity:.7;margin:0;">Sin suficientes sesiones históricas para graficar.</p>';
      return;
    }
    var vals = clean.map(function (p) { return Number(p.close); });
    if (sma > 0) vals.push(Number(sma));
    var min = Math.min.apply(null, vals);
    var max = Math.max.apply(null, vals);
    var span = Math.max(0.01, max - min);
    var w = 640, h = 180, pad = 16;
    var coords = clean.map(function (p, i) {
      var x = pad + (i / (clean.length - 1)) * (w - pad * 2);
      var y = h - pad - ((Number(p.close) - min) / span) * (h - pad * 2);
      return x.toFixed(1) + ',' + y.toFixed(1);
    }).join(' ');
    var smaLine = '';
    if (sma > 0) {
      var sy = (h - pad - ((Number(sma) - min) / span) * (h - pad * 2)).toFixed(1);
      smaLine = '<line x1="' + pad + '" y1="' + sy + '" x2="' + (w - pad) + '" y2="' + sy + '" stroke="#38BDF8" stroke-width="1.5" stroke-dasharray="6 5" />';
    }
    var firstDate = clean[0].date || '';
    var lastDate = clean[clean.length - 1].date || '';
    box.innerHTML =
      '<svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="180" role="img" aria-label="Gráfica histórica de ' + ticker + '">' +
      smaLine +
      '<polyline fill="none" stroke="#10B981" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" points="' + coords + '" />' +
      '</svg>' +
      '<div style="display:flex;justify-content:space-between;font-size:11px;opacity:.7;margin-top:6px;">' +
      '<span>' + firstDate + '</span>' +
      '<span>Línea azul: SMA20</span>' +
      '<span>' + lastDate + '</span></div>';
  }

  async function load() {
    var bcv = 0, par = 0;
    try {
      var rFx = await fetch('https://ve.dolarapi.com/v1/dolares');
      if (rFx.ok) {
        var list = await rFx.json();
        var o = Array.isArray(list) ? list.find(function (x) { return x.fuente === 'oficial'; }) : null;
        var p = Array.isArray(list) ? list.find(function (x) { return x.fuente === 'paralelo'; }) : null;
        if (o && Number(o.promedio) > 0) bcv = Number(o.promedio);
        if (p && Number(p.promedio) > 0) par = Number(p.promedio);
      }
    } catch (_) {}

    try {
      var url = SB_URL + '/rest/v1/market_prices?ticker=eq.' + encodeURIComponent(ticker) + '&select=ticker,price_bs,change_pct,volume_bs,volume_shares,bid_price,bid_vol,ask_price,ask_vol,sma20,history_20,updated_at';
      var res = await fetch(url, { headers: { apikey: SB_KEY } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var rows = await res.json();
      var row = Array.isArray(rows) ? rows[0] : null;
      if (!row) {
        setText('issuer-status', 'Sin cotización disponible por el momento.');
        return;
      }
      var hist = Array.isArray(row.history_20) ? row.history_20 : [];
      var lastHistClose = hist.length > 0 ? Number(hist[hist.length - 1].close || 0) : 0;
      var price = Number(row.price_bs || 0) > 0 ? Number(row.price_bs) : lastHistClose;
      var chg = Number(row.change_pct || 0);
      var sma = Number(row.sma20 || 0);
      var bid = Number(row.bid_price || 0);
      var ask = Number(row.ask_price || 0);

      setText('issuer-price', price > 0 ? 'Bs. ' + fmt(price, 2) : '—');
      var chgEl = document.getElementById('issuer-chg');
      if (chgEl) {
        chgEl.textContent = (chg > 0 ? '+' : '') + fmt(chg, 2) + '%';
        chgEl.style.color = chg > 0 ? '#10B981' : (chg < 0 ? '#F43F5E' : '#94A3B8');
      }
      if (price > 0 && par > 0) {
        setText('issuer-usd-par', 'Paralelo: $' + fmt(price / par, 2) + (bcv > 0 ? ' · BCV: $' + fmt(price / bcv, 2) : ''));
      }
      setText('issuer-bid', bid > 0 ? 'Bs. ' + fmt(bid, 2) + (Number(row.bid_vol || 0) > 0 ? ' (' + fmt(row.bid_vol, 0) + ')' : '') : '—');
      setText('issuer-ask', ask > 0 ? 'Bs. ' + fmt(ask, 2) + (Number(row.ask_vol || 0) > 0 ? ' (' + fmt(row.ask_vol, 0) + ')' : '') : '—');
      if (bid > 0 && ask > 0) {
        var sp = ((ask - bid) / ask) * 100;
        var spLabel = sp <= 3 ? 'Sano' : (sp <= 7 ? 'Moderado' : 'Caro');
        setText('issuer-spread', fmt(sp, 2) + '% (' + spLabel + ')');
      } else {
        setText('issuer-spread', 'Sin puntas');
      }
      setText('issuer-sma', sma > 0 ? 'Bs. ' + fmt(sma, 2) : '—');
      if (sma > 0 && price > 0) {
        var dSma = ((price - sma) / sma) * 100;
        setText('issuer-sma-diff', (dSma >= 0 ? '+' : '') + fmt(dSma, 2) + '% vs. SMA20');
      }
      setText('issuer-vol-bs', Number(row.volume_bs || 0) > 0 ? 'Bs. ' + fmt(row.volume_bs, 0) : '—');
      setText('issuer-vol-sh', Number(row.volume_shares || 0) > 0 ? fmt(row.volume_shares, 0) + ' títulos' : '—');
      setText('issuer-status', row.price_bs ? 'Datos de referencia en vivo · BVC' : 'Último cierre disponible · BVC');
      renderChart(hist, sma);
    } catch (_) {
      setText('issuer-status', 'No se pudo cargar la cotización en este momento.');
    }
  }
  load();
})();
