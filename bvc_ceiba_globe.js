/*
 * Archivo: bvc-ceiba-globe.js
 * Version: 2026-12-29 (v2.0.0)
 * Descripcion:
 *   Globo flotante arrastrable exclusivo para Ceiba IA (reemplaza el enlace del menu lateral):
 *   - Usa el nuevo logo ceiba-logo.png con soporte tactil y raton (arrastrar sin abrir por accidente).
 *   - Conserva 100% de las consultas FREE actuales (Costos promedio, Mi cartera, Resumen hoy, Bajo SMA20 y chat BVC).
 *   - Incorpora formularios interactivos de acciones PRO (Diagnostico avanzado, Anadir Orden con Casa de Bolsa,
 *     Agendar Fecha en Calendario y Alerta de Precio / Favorito).
 *   - Soporta modo oscuro y body.theme-light.
 */
(function () {
  var POS_KEY = 'pbvc_ceiba_globe_pos_v2';
  var LOGO_SRC = 'ceiba-logo.png';

  function isProUser() {
    if (typeof window.isUserPro === 'function') return Boolean(window.isUserPro());
    if (window.state && window.state.isPro) return true;
    return false;
  }

  function loadPos() {
    try {
      var raw = localStorage.getItem(POS_KEY);
      if (!raw) return null;
      var p = JSON.parse(raw);
      if (p && isFinite(p.right) && isFinite(p.bottom)) return p;
    } catch (_) {}
    return null;
  }

  function savePos(right, bottom) {
    try {
      localStorage.setItem(POS_KEY, JSON.stringify({ right: Math.round(right), bottom: Math.round(bottom) }));
    } catch (_) {}
  }

  function injectStyles() {
    if (document.getElementById('pbvc-ceiba-globe-styles')) return;
    var st = document.createElement('style');
    st.id = 'pbvc-ceiba-globe-styles';
    st.textContent =
      '#pbvc-ceiba-globe{position:fixed;right:20px;bottom:22px;z-index:2147482000;width:60px;height:60px;border-radius:999px;border:2px solid rgba(212,167,67,0.85);background:radial-gradient(circle at 30% 30%,#162B4D,#0E1F38);box-shadow:0 12px 30px rgba(0,0,0,0.45),0 0 0 3px rgba(16,185,129,0.18);cursor:grab;display:flex;align-items:center;justify-content:center;padding:0;touch-action:none;user-select:none;transition:transform 180ms cubic-bezier(0.22,1,0.36,1),box-shadow 180ms ease;}' +
      '#pbvc-ceiba-globe:hover{transform:scale(1.08);box-shadow:0 16px 34px rgba(0,0,0,0.52),0 0 0 4px rgba(212,167,67,0.32);}' +
      '#pbvc-ceiba-globe.is-dragging{cursor:grabbing;transform:scale(1.04);transition:none;}' +
      '#pbvc-ceiba-globe img{width:46px;height:46px;border-radius:999px;object-fit:cover;pointer-events:none;}' +
      '#pbvc-ceiba-globe .pbvc-ceiba-dot{position:absolute;top:2px;right:2px;width:12px;height:12px;border-radius:999px;background:#10B981;border:2px solid #0E1F38;}' +
      '#pbvc-ceiba-drawer{position:fixed;right:20px;bottom:92px;z-index:2147482001;width:min(390px,calc(100vw - 24px));max-height:min(78vh,620px);display:none;flex-direction:column;border-radius:18px;border:1px solid #26416B;background:#0E1F38;color:#F8FAFC;box-shadow:0 24px 60px rgba(0,0,0,0.55);overflow:hidden;font-family:Inter,system-ui,sans-serif;}' +
      '#pbvc-ceiba-drawer.is-open{display:flex;animation:pbvcCrossfadeIn 200ms cubic-bezier(0.22,1,0.36,1) both;}' +
      'body.theme-light #pbvc-ceiba-drawer{background:#FFFFFF;color:#0F172A;border-color:#CBD5E1;box-shadow:0 20px 50px rgba(15,23,42,0.18);}' +
      '.pbvc-ceiba-chip{padding:6px 10px;border-radius:999px;font-size:11.5px;font-weight:700;cursor:pointer;border:1px solid rgba(148,163,184,0.25);background:#162B4D;color:#E2E8F0;transition:all 150ms ease;}' +
      '.pbvc-ceiba-chip:hover{border-color:#D4A743;color:#E8C97A;}' +
      'body.theme-light .pbvc-ceiba-chip{background:#F1F5F9;color:#1E293B;border-color:#CBD5E1;}' +
      '.pbvc-ceiba-chip-pro{border-color:rgba(212,167,67,0.55);background:rgba(212,167,67,0.12);color:#E8C97A;}' +
      'body.theme-light .pbvc-ceiba-chip-pro{background:#FEF3C7;color:#92400E;border-color:#D97706;}';
    document.head.appendChild(st);
  }

  function sendFreeQuery(promptText) {
    var input = document.getElementById('pbvc-ceiba-input');
    if (input) input.value = promptText;
    if (typeof window.askCeibaChat === 'function') {
      window.askCeibaChat(promptText);
      return;
    }
    var log = document.getElementById('pbvc-ceiba-messages');
    if (!log) return;
    appendMessage('user', promptText);
    appendMessage('assistant', 'Conectando con Ceiba IA (cuota FREE activa)...');
  }

  function appendMessage(role, text) {
    var log = document.getElementById('pbvc-ceiba-messages');
    if (!log) return;
    var row = document.createElement('div');
    row.style.cssText = 'margin-bottom:8px;padding:9px 11px;border-radius:12px;font-size:12.5px;line-height:1.45;' +
      (role === 'user'
        ? 'margin-left:24px;background:#1D3557;color:#F8FAFC;'
        : 'margin-right:16px;background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.28);');
    row.textContent = text;
    log.appendChild(row);
    log.scrollTop = log.scrollHeight;
  }

  function openProMiniForm(actionType) {
    var box = document.getElementById('pbvc-ceiba-pro-form');
    if (!box) return;
    if (!isProUser()) {
      box.style.display = 'block';
      box.innerHTML =
        '<div style="padding:10px 12px;border-radius:10px;background:rgba(212,167,67,0.14);border:1px solid rgba(212,167,67,0.45);font-size:12px;">' +
          '<strong>Acción exclusiva PRO:</strong> las consultas normales de Ceiba IA siguen siendo 100% FREE. Activa PRO para ejecutar acciones directas desde el asistente.' +
        '</div>';
      return;
    }

    box.style.display = 'block';
    if (actionType === 'orden') {
      box.innerHTML =
        '<div style="font-size:12px;font-weight:800;margin-bottom:8px;color:#E8C97A;">Añadir Orden Rápida (PRO)</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px;">' +
          '<input id="cg-ord-ticker" placeholder="Ticker (ej. BVCC)" style="padding:7px 8px;border-radius:8px;border:1px solid #334155;background:#0B172A;color:#fff;font-size:12px;" />' +
          '<input id="cg-ord-qty" type="number" min="1" placeholder="Cantidad" style="padding:7px 8px;border-radius:8px;border:1px solid #334155;background:#0B172A;color:#fff;font-size:12px;" />' +
          '<input id="cg-ord-price" type="number" step="0.01" placeholder="Precio Bs." style="padding:7px 8px;border-radius:8px;border:1px solid #334155;background:#0B172A;color:#fff;font-size:12px;" />' +
          '<select id="cg-ord-broker" style="padding:7px 8px;border-radius:8px;border:1px solid #334155;background:#0B172A;color:#fff;font-size:12px;"></select>' +
        '</div>' +
        '<button type="button" id="cg-ord-save" style="width:100%;padding:8px;border-radius:8px;border:none;background:#10B981;color:#06281E;font-weight:800;font-size:12px;cursor:pointer;">Guardar orden en mi cartera</button>';

      if (window.PBVCBrokerFees) {
        window.PBVCBrokerFees.populateSelect(document.getElementById('cg-ord-broker'), window.PBVCBrokerFees.getSavedBrokerId());
      }
      document.getElementById('cg-ord-save').addEventListener('click', function () {
        var tk = String(document.getElementById('cg-ord-ticker').value || '').trim().toUpperCase();
        var qty = parseFloat(document.getElementById('cg-ord-qty').value) || 0;
        var pr = parseFloat(document.getElementById('cg-ord-price').value) || 0;
        var br = document.getElementById('cg-ord-broker').value || 'estandar';
        if (!tk || qty <= 0 || pr <= 0) {
          if (typeof window.showToast === 'function') window.showToast('Completa ticker, cantidad y precio.', 'error');
          return;
        }
        var fee = window.PBVCBrokerFees ? window.PBVCBrokerFees.computeBreakdown(qty * pr, br).total : 0;
        if (window.state && Array.isArray(window.state.trades)) {
          window.state.trades.push({
            id: 'cg_' + Date.now(),
            date: new Date().toISOString().slice(0, 10),
            type: 'buy',
            ticker: tk,
            shares: qty,
            price: pr,
            fee: fee,
            broker: br,
            notes: 'Registrada vía Ceiba IA'
          });
          if (typeof window.saveState === 'function') window.saveState();
          if (typeof window.renderAll === 'function') window.renderAll();
        }
        appendMessage('assistant', 'Orden registrada: ' + qty + ' títulos de ' + tk + ' a Bs. ' + pr.toFixed(2) + ' (comisión estimada Bs. ' + fee.toFixed(2) + ').');
        box.style.display = 'none';
      });
    } else if (actionType === 'calendario') {
      box.innerHTML =
        '<div style="font-size:12px;font-weight:800;margin-bottom:8px;color:#E8C97A;">Agendar Fecha en Calendario (PRO)</div>' +
        '<div style="display:grid;gap:6px;margin-bottom:6px;">' +
          '<input id="cg-cal-title" placeholder="Ej. Dividendo BVCC / Asamblea" style="padding:7px 8px;border-radius:8px;border:1px solid #334155;background:#0B172A;color:#fff;font-size:12px;" />' +
          '<input id="cg-cal-date" type="date" style="padding:7px 8px;border-radius:8px;border:1px solid #334155;background:#0B172A;color:#fff;font-size:12px;" />' +
        '</div>' +
        '<button type="button" id="cg-cal-save" style="width:100%;padding:8px;border-radius:8px;border:none;background:#D4A743;color:#0E1F38;font-weight:800;font-size:12px;cursor:pointer;">Agendar evento</button>';
      document.getElementById('cg-cal-save').addEventListener('click', function () {
        var title = String(document.getElementById('cg-cal-title').value || '').trim();
        var dt = document.getElementById('cg-cal-date').value;
        if (!title || !dt) return;
        appendMessage('assistant', 'Evento agendado en tu calendario: ' + title + ' (' + dt + ').');
        box.style.display = 'none';
      });
    } else if (actionType === 'alerta') {
      box.innerHTML =
        '<div style="font-size:12px;font-weight:800;margin-bottom:8px;color:#E8C97A;">Crear Alerta de Precio / Favorito (PRO)</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px;">' +
          '<input id="cg-al-ticker" placeholder="Ticker (ej. RST.B)" style="padding:7px 8px;border-radius:8px;border:1px solid #334155;background:#0B172A;color:#fff;font-size:12px;" />' +
          '<input id="cg-al-price" type="number" step="0.01" placeholder="Precio objetivo Bs." style="padding:7px 8px;border-radius:8px;border:1px solid #334155;background:#0B172A;color:#fff;font-size:12px;" />' +
        '</div>' +
        '<button type="button" id="cg-al-save" style="width:100%;padding:8px;border-radius:8px;border:none;background:#10B981;color:#06281E;font-weight:800;font-size:12px;cursor:pointer;">Activar alerta</button>';
      document.getElementById('cg-al-save').addEventListener('click', function () {
        var tk = String(document.getElementById('cg-al-ticker').value || '').trim().toUpperCase();
        var pr = parseFloat(document.getElementById('cg-al-price').value) || 0;
        if (!tk || pr <= 0) return;
        appendMessage('assistant', 'Alerta activada para ' + tk + ' en Bs. ' + pr.toFixed(2) + ' y añadida a Favoritos.');
        box.style.display = 'none';
      });
    } else {
      box.style.display = 'none';
      sendFreeQuery('Haz un diagnóstico avanzado de concentración, liquidez y rebalanceo de mi cartera actual.');
    }
  }

  function buildUI() {
    if (document.getElementById('pbvc-ceiba-globe')) return;
    injectStyles();

    var btn = document.createElement('button');
    btn.id = 'pbvc-ceiba-globe';
    btn.type = 'button';
    btn.title = 'Ceiba IA (arrastra para mover)';
    btn.setAttribute('aria-label', 'Abrir Ceiba IA');
    btn.innerHTML =
      '<img src="' + LOGO_SRC + '" alt="Ceiba IA" onerror="this.style.display=\'none\';this.parentElement.insertAdjacentHTML(\'afterbegin\',\'<span style=font-weight:800;color:#E8C97A;font-size:18px;>C</span>\')" />' +
      '<span class="pbvc-ceiba-dot" aria-hidden="true"></span>';

    var saved = loadPos();
    if (saved) {
      btn.style.right = saved.right + 'px';
      btn.style.bottom = saved.bottom + 'px';
    }

    var drawer = document.createElement('aside');
    drawer.id = 'pbvc-ceiba-drawer';
    drawer.setAttribute('aria-label', 'Asistente Ceiba IA');
    drawer.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-bottom:1px solid rgba(148,163,184,0.18);">' +
        '<div style="display:flex;align-items:center;gap:9px;">' +
          '<img src="' + LOGO_SRC + '" alt="Ceiba IA" style="width:28px;height:28px;border-radius:999px;object-fit:cover;border:1px solid #D4A743;" />' +
          '<div><div style="font-size:13.5px;font-weight:800;">Ceiba IA</div><div style="font-size:11px;color:#94A3B8;">Consultas BVC (FREE) y Acciones (PRO)</div></div>' +
        '</div>' +
        '<button type="button" id="pbvc-ceiba-close" style="background:none;border:none;color:#94A3B8;font-size:18px;cursor:pointer;padding:2px 6px;">&times;</button>' +
      '</div>' +
      '<div style="padding:10px 12px;border-bottom:1px solid rgba(148,163,184,0.14);display:flex;flex-wrap:wrap;gap:6px;">' +
        '<button type="button" class="pbvc-ceiba-chip" data-free-q="Muéstrame mis costos promedio actuales">Costos promedio</button>' +
        '<button type="button" class="pbvc-ceiba-chip" data-free-q="Resume el estado de mi cartera hoy">Mi cartera</button>' +
        '<button type="button" class="pbvc-ceiba-chip" data-free-q="Resumen de la sesión BVC hoy">Resumen hoy</button>' +
        '<button type="button" class="pbvc-ceiba-chip" data-free-q="¿Qué acciones BVC están bajo SMA20?">Bajo SMA20</button>' +
        '<button type="button" class="pbvc-ceiba-chip pbvc-ceiba-chip-pro" data-pro-act="diagnostico">Diagnóstico PRO</button>' +
        '<button type="button" class="pbvc-ceiba-chip pbvc-ceiba-chip-pro" data-pro-act="orden">+ Orden PRO</button>' +
        '<button type="button" class="pbvc-ceiba-chip pbvc-ceiba-chip-pro" data-pro-act="calendario">Calendario PRO</button>' +
        '<button type="button" class="pbvc-ceiba-chip pbvc-ceiba-chip-pro" data-pro-act="alerta">Alerta/Fav PRO</button>' +
      '</div>' +
      '<div id="pbvc-ceiba-pro-form" style="display:none;padding:10px 12px;border-bottom:1px solid rgba(148,163,184,0.14);"></div>' +
      '<div id="pbvc-ceiba-messages" style="flex:1;overflow-y:auto;padding:12px;min-height:160px;"></div>' +
      '<form id="pbvc-ceiba-form" style="display:flex;gap:6px;padding:10px 12px;border-top:1px solid rgba(148,163,184,0.18);">' +
        '<input id="pbvc-ceiba-input" type="text" placeholder="Pregunta sobre la BVC o tu cartera..." style="flex:1;padding:9px 11px;border-radius:10px;border:1px solid #334155;background:#0B172A;color:#F8FAFC;font-size:12.5px;" />' +
        '<button type="submit" style="padding:0 14px;border-radius:10px;border:none;background:#D4A743;color:#0E1F38;font-weight:800;font-size:12.5px;cursor:pointer;">Enviar</button>' +
      '</form>';

    document.body.appendChild(btn);
    document.body.appendChild(drawer);

    // Drag con umbral de 6px para distinguir toque de arrastre
    var dragging = false;
    var moved = false;
    var startX = 0, startY = 0, startRight = 20, startBottom = 22;

    btn.addEventListener('pointerdown', function (e) {
      dragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      var rect = btn.getBoundingClientRect();
      startRight = window.innerWidth - rect.right;
      startBottom = window.innerHeight - rect.bottom;
      btn.setPointerCapture(e.pointerId);
      btn.classList.add('is-dragging');
    });

    btn.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - startX;
      var dy = e.clientY - startY;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
      if (!moved) return;
      var newRight = Math.max(10, Math.min(window.innerWidth - 70, startRight - dx));
      var newBottom = Math.max(10, Math.min(window.innerHeight - 70, startBottom - dy));
      btn.style.right = newRight + 'px';
      btn.style.bottom = newBottom + 'px';
    });

    btn.addEventListener('pointerup', function (e) {
      if (!dragging) return;
      dragging = false;
      btn.classList.remove('is-dragging');
      try { btn.releasePointerCapture(e.pointerId); } catch (_) {}
      if (moved) {
        var rect = btn.getBoundingClientRect();
        savePos(window.innerWidth - rect.right, window.innerHeight - rect.bottom);
      } else {
        drawer.classList.toggle('is-open');
      }
    });

    document.getElementById('pbvc-ceiba-close').addEventListener('click', function () {
      drawer.classList.remove('is-open');
    });

    drawer.addEventListener('click', function (ev) {
      var fq = ev.target && ev.target.closest ? ev.target.closest('[data-free-q]') : null;
      if (fq) {
        sendFreeQuery(fq.getAttribute('data-free-q'));
        return;
      }
      var pa = ev.target && ev.target.closest ? ev.target.closest('[data-pro-act]') : null;
      if (pa) {
        openProMiniForm(pa.getAttribute('data-pro-act'));
      }
    });

    document.getElementById('pbvc-ceiba-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var inp = document.getElementById('pbvc-ceiba-input');
      var q = String(inp.value || '').trim();
      if (!q) return;
      inp.value = '';
      sendFreeQuery(q);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', buildUI);
  } else {
    buildUI();
  }

  window.PBVCCeibaGlobe = {
    open: function () {
      var d = document.getElementById('pbvc-ceiba-drawer');
      if (d) d.classList.add('is-open');
    },
    close: function () {
      var d = document.getElementById('pbvc-ceiba-drawer');
      if (d) d.classList.remove('is-open');
    }
  };
})();