/*
 * Archivo: bvc-ai-agent.js
 * Version: 2026-12-26 (v1.0.2)
 * Cambio clave: Widget flotante del Agente IA Ceiba para PORTAFOLIO.BVC.
 * - Boton flotante y drawer responsive compatible con modo oscuro y theme-light.
 * - Conectado a Supabase Edge Function ceiba-chat con cuota diaria (3/dia Free, 10/dia PRO).
 * - Envia resumen sanitizado de cartera local (sin datos personales) y renderiza respuestas seguras contra XSS.
 * - Incluye aviso de cumplimiento SUNAVAL (analisis general informativo).
 */

(function () {
  if (window.__pbvcCeibaLoaded) return;
  window.__pbvcCeibaLoaded = true;

  var FN_PATH = '/functions/v1/ceiba-chat';
  var DEFAULT_URL = typeof DEFAULT_SUPABASE_URL !== 'undefined'
    ? DEFAULT_SUPABASE_URL
    : 'https://cnhpnpbzfnjrhetbjrxr.supabase.co';
  var DEFAULT_KEY = typeof DEFAULT_SUPABASE_ANON_KEY !== 'undefined'
    ? DEFAULT_SUPABASE_ANON_KEY
    : 'sb_publishable_V9l6kdvxy1OmJEHkxIWZCQ_-krvuR0t';

  var chatHistory = [];
  var isOpen = false;
  var isSending = false;
  var quotaState = { used: 0, limit: 3, remaining: 3, plan: 'Free', loaded: false };

  function getCfg() {
    if (typeof getSbConfig === 'function') {
      try {
        var c = getSbConfig();
        if (c && c.url && c.key) return c;
      } catch (_) {}
    }
    return { url: DEFAULT_URL, key: DEFAULT_KEY };
  }

  function getAuthToken() {
    try {
      if (typeof sbToken === 'string' && sbToken) return sbToken;
    } catch (_) {}
    try {
      var raw = localStorage.getItem('bvc_sb_session') || localStorage.getItem('sb_session');
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.access_token) return parsed.access_token;
      }
    } catch (_) {}
    return '';
  }

  function isLoggedIn() {
    try {
      if (typeof sbUser !== 'undefined' && sbUser && sbUser.id) return true;
    } catch (_) {}
    return Boolean(getAuthToken());
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderSafeMarkdown(text) {
    var html = escapeHtml(text);
    // Bold **texto**
    html = html.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    // Inline code `TICKER`
    html = html.replace(/`([^`\n]+)`/g, '<code class="ceiba-code">$1</code>');
    // Bullets y saltos de linea
    var lines = html.split('\n');
    var out = [];
    var inList = false;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (/^[-*•]\s+/.test(line)) {
        if (!inList) { out.push('<ul class="ceiba-list">'); inList = true; }
        out.push('<li>' + line.replace(/^[-*•]\s+/, '') + '</li>');
      } else {
        if (inList) { out.push('</ul>'); inList = false; }
        if (line) out.push('<p>' + line + '</p>');
      }
    }
    if (inList) out.push('</ul>');
    return out.join('');
  }

  function getSanitizedPortfolio() {
    try {
      if (typeof state === 'undefined' || !state) return null;
      var holdings = Array.isArray(state.holdings) ? state.holdings : [];
      var macro = state.macro || {};
      return {
        bcv: Number(macro.bcv || 0) || null,
        parallel: Number(macro.parallel || 0) || null,
        ibc: Number(macro.ibc || 0) || null,
        holdingsCount: holdings.length,
        holdings: holdings.slice(0, 20).map(function (h) {
          return {
            ticker: String(h.ticker || '').toUpperCase(),
            shares: Number(h.shares || h.qty || 0),
            avgCostBs: Number(h.avgCostBs || h.avgCost || 0) || null,
            targetWeightPct: Number(h.targetWeight || h.weightTarget || 0) || null
          };
        })
      };
    } catch (_) {
      return null;
    }
  }

  function injectStyles() {
    if (document.getElementById('pbvc-ceiba-styles')) return;
    var css = [
      '#pbvc-ceiba-fab {',
      '  position: fixed; right: 18px; bottom: 18px; z-index: 60;',
      '  display: inline-flex; align-items: center; gap: 8px;',
      '  padding: 11px 16px; border-radius: 9999px; border: 1px solid rgba(16,185,129,0.5);',
      '  background: linear-gradient(135deg, #065f46 0%, #059669 100%);',
      '  color: #ecfdf5; font-weight: 800; font-size: 13px; letter-spacing: .01em;',
      '  box-shadow: 0 10px 28px rgba(0,0,0,0.35); cursor: pointer;',
      '  transition: transform .16s ease, box-shadow .16s ease;',
      '}',
      '#pbvc-ceiba-fab:hover { transform: translateY(-2px); box-shadow: 0 14px 32px rgba(16,185,129,0.32); }',
      '#pbvc-ceiba-fab .ceiba-dot { width: 8px; height: 8px; border-radius: 9999px; background: #6ee7b7; box-shadow: 0 0 0 3px rgba(110,231,183,0.28); }',
      '#pbvc-ceiba-drawer {',
      '  position: fixed; right: 18px; bottom: 72px; z-index: 61;',
      '  width: min(390px, calc(100vw - 24px)); height: min(560px, calc(100vh - 104px));',
      '  display: flex; flex-direction: column; overflow: hidden;',
      '  border-radius: 18px; border: 1px solid rgba(51,65,85,0.9);',
      '  background: #0b1220; color: #e2e8f0;',
      '  box-shadow: 0 24px 60px rgba(0,0,0,0.55);',
      '}',
      '#pbvc-ceiba-drawer.hidden { display: none !important; }',
      'body.theme-light #pbvc-ceiba-drawer { background: #ffffff; color: #0f172a; border-color: #cbd5e1; box-shadow: 0 20px 50px rgba(15,23,42,0.18); }',
      '.ceiba-hdr { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:12px 14px; border-bottom:1px solid rgba(51,65,85,0.7); background:rgba(15,23,42,0.95); }',
      'body.theme-light .ceiba-hdr { background:#f8fafc; border-bottom-color:#e2e8f0; }',
      '.ceiba-title-row { display:flex; align-items:center; gap:8px; }',
      '.ceiba-badge-name { font-weight:800; font-size:14px; color:#f8fafc; }',
      'body.theme-light .ceiba-badge-name { color:#0f172a; }',
      '.ceiba-quota { font-size:10px; font-weight:800; padding:3px 8px; border-radius:9999px; background:rgba(16,185,129,0.16); color:#6ee7b7; border:1px solid rgba(16,185,129,0.35); white-space:nowrap; }',
      'body.theme-light .ceiba-quota { background:#d1fae5; color:#065f46; border-color:#6ee7b7; }',
      '.ceiba-sub { font-size:10.5px; color:#94a3b8; }',
      'body.theme-light .ceiba-sub { color:#475569; }',
      '.ceiba-close { border:1px solid rgba(71,85,105,0.7); background:transparent; color:#cbd5e1; border-radius:8px; width:28px; height:28px; font-size:15px; cursor:pointer; }',
      'body.theme-light .ceiba-close { color:#334155; border-color:#cbd5e1; }',
      '.ceiba-msgs { flex:1; overflow-y:auto; padding:12px; display:flex; flex-direction:column; gap:10px; }',
      '.ceiba-bubble { max-width:90%; padding:10px 12px; border-radius:14px; font-size:12.5px; line-height:1.45; }',
      '.ceiba-bubble p { margin:0 0 6px; } .ceiba-bubble p:last-child { margin-bottom:0; }',
      '.ceiba-list { margin:4px 0 6px 16px; padding:0; list-style:disc; } .ceiba-list li { margin-bottom:3px; }',
      '.ceiba-code { font-family:ui-monospace,monospace; font-size:11px; padding:1px 4px; border-radius:4px; background:rgba(148,163,184,0.2); }',
      '.ceiba-user { align-self:flex-end; background:#059669; color:#ecfdf5; border-bottom-right-radius:4px; }',
      '.ceiba-bot { align-self:flex-start; background:#1e293b; color:#e2e8f0; border:1px solid rgba(51,65,85,0.8); border-bottom-left-radius:4px; }',
      'body.theme-light .ceiba-bot { background:#f1f5f9; color:#0f172a; border-color:#e2e8f0; }',
      '.ceiba-err { align-self:flex-start; background:rgba(159,18,57,0.25); color:#fecdd3; border:1px solid rgba(244,63,94,0.4); }',
      'body.theme-light .ceiba-err { background:#ffe4e6; color:#9f1239; border-color:#fda4af; }',
      '.ceiba-chips { display:flex; flex-wrap:wrap; gap:6px; padding:0 12px 10px; }',
      '.ceiba-chip { font-size:11px; font-weight:600; padding:5px 9px; border-radius:9999px; border:1px solid rgba(51,65,85,0.9); background:#111827; color:#cbd5e1; cursor:pointer; }',
      '.ceiba-chip:hover { border-color:#10b981; color:#6ee7b7; }',
      'body.theme-light .ceiba-chip { background:#f8fafc; color:#334155; border-color:#cbd5e1; }',
      'body.theme-light .ceiba-chip:hover { border-color:#059669; color:#047857; }',
      '.ceiba-form { display:flex; gap:8px; padding:10px 12px; border-top:1px solid rgba(51,65,85,0.7); background:#0f172a; }',
      'body.theme-light .ceiba-form { background:#f8fafc; border-top-color:#e2e8f0; }',
      '.ceiba-input { flex:1; border-radius:10px; border:1px solid #334155; background:#020617; color:#f8fafc; padding:8px 10px; font-size:12.5px; outline:none; }',
      '.ceiba-input:focus { border-color:#10b981; }',
      'body.theme-light .ceiba-input { background:#ffffff; color:#0f172a; border-color:#cbd5e1; }',
      '.ceiba-send { border:none; border-radius:10px; padding:0 13px; background:#059669; color:#fff; font-weight:800; font-size:12px; cursor:pointer; }',
      '.ceiba-send:disabled { opacity:0.5; cursor:not-allowed; }',
      '.ceiba-foot { padding:5px 12px 8px; font-size:9.5px; text-align:center; color:#64748b; background:#0f172a; }',
      'body.theme-light .ceiba-foot { background:#f8fafc; color:#64748b; }',
      '.ceiba-cta-box { margin:6px 0; padding:12px; border-radius:12px; border:1px dashed rgba(16,185,129,0.5); background:rgba(16,185,129,0.08); text-align:center; }',
      '.ceiba-cta-btn { margin-top:8px; border:none; border-radius:8px; padding:7px 14px; background:#059669; color:#fff; font-weight:800; font-size:12px; cursor:pointer; }',
      '@media (max-width: 480px) { #pbvc-ceiba-fab { right: 12px; bottom: 12px; padding: 10px 14px; } #pbvc-ceiba-drawer { right: 10px; bottom: 64px; width: calc(100vw - 20px); height: min(74vh, 540px); } }'
    ].join('\n');
    var style = document.createElement('style');
    style.id = 'pbvc-ceiba-styles';
    style.textContent = css;
    document.head.appendChild(style);
  }

  function updateQuotaUI() {
    var el = document.getElementById('ceiba-quota-pill');
    if (!el) return;
    if (!isLoggedIn()) {
      el.textContent = '3/día gratis';
      return;
    }
    el.textContent = quotaState.used + '/' + quotaState.limit + (quotaState.plan !== 'Free' ? ' · ' + quotaState.plan : ' hoy');
  }

  function appendMessage(role, htmlOrText, isRawHtml) {
    var box = document.getElementById('ceiba-messages');
    if (!box) return null;
    var div = document.createElement('div');
    div.className = 'ceiba-bubble ' + (role === 'user' ? 'ceiba-user' : role === 'error' ? 'ceiba-err' : 'ceiba-bot');
    if (isRawHtml) div.innerHTML = htmlOrText;
    else if (role === 'user') div.textContent = htmlOrText;
    else div.innerHTML = renderSafeMarkdown(htmlOrText);
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
    return div;
  }

  async function refreshQuota() {
    var token = getAuthToken();
    if (!token) { updateQuotaUI(); return; }
    var cfg = getCfg();
    try {
      var res = await fetch(cfg.url + FN_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.key,
          Authorization: 'Bearer ' + token
        },
        body: JSON.stringify({ action: 'quota' })
      });
      if (res.ok) {
        var d = await res.json();
        quotaState = {
          used: Number(d.used || 0),
          limit: Number(d.limit || 3),
          remaining: Number(d.remaining || 0),
          plan: String(d.plan || 'Free'),
          loaded: true
        };
      }
    } catch (_) {}
    updateQuotaUI();
  }

  async function sendMessage(text) {
    var msg = String(text || '').trim();
    if (!msg || isSending) return;

    if (!isLoggedIn()) {
      appendMessage('bot',
        '<div class="ceiba-cta-box"><strong>Inicia sesión para consultar a Ceiba</strong><br>' +
        '<span>Tienes <strong>3 consultas gratis al día</strong> (10/día con PRO) usando datos reales de la BVC.</span><br>' +
        '<button type="button" class="ceiba-cta-btn" id="ceiba-open-auth-btn">Crear cuenta / Entrar</button></div>',
        true
      );
      var btn = document.getElementById('ceiba-open-auth-btn');
      if (btn) btn.addEventListener('click', function () {
        toggleDrawer(false);
        if (typeof window.openAuthModal === 'function') window.openAuthModal('signup');
      });
      return;
    }

    var input = document.getElementById('ceiba-input');
    var sendBtn = document.getElementById('ceiba-send');
    if (input) input.value = '';
    appendMessage('user', msg);

    isSending = true;
    if (sendBtn) sendBtn.disabled = true;
    var typing = appendMessage('bot', 'Analizando datos reales de la BVC...', false);

    var cfg = getCfg();
    var token = getAuthToken();

    try {
      var res = await fetch(cfg.url + FN_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.key,
          Authorization: 'Bearer ' + token
        },
        body: JSON.stringify({
          message: msg,
          history: chatHistory.slice(-4),
          portfolio: getSanitizedPortfolio()
        })
      });

      var data = await res.json().catch(function () { return {}; });
      if (typing && typing.parentNode) typing.parentNode.removeChild(typing);

      if (!res.ok) {
        if (data.used !== undefined && data.limit !== undefined) {
          quotaState.used = Number(data.used);
          quotaState.limit = Number(data.limit);
          quotaState.plan = String(data.plan || quotaState.plan);
          updateQuotaUI();
        }
        appendMessage('error', data.error || 'No pude completar la consulta. Intenta nuevamente.');
      } else {
        var reply = String(data.reply || '').trim();
        appendMessage('bot', reply || 'Sin respuesta disponible.');
        chatHistory.push({ role: 'user', text: msg });
        chatHistory.push({ role: 'model', text: reply });
        if (chatHistory.length > 8) chatHistory = chatHistory.slice(-8);

        if (data.used !== undefined && data.limit !== undefined) {
          quotaState.used = Number(data.used);
          quotaState.limit = Number(data.limit);
          quotaState.remaining = Number(data.remaining || 0);
          quotaState.plan = String(data.plan || quotaState.plan);
          updateQuotaUI();
        }
      }
    } catch (_) {
      if (typing && typing.parentNode) typing.parentNode.removeChild(typing);
      appendMessage('error', 'Error de conexión con Ceiba. Verifica tu internet e intenta otra vez.');
    } finally {
      isSending = false;
      if (sendBtn) sendBtn.disabled = false;
    }
  }

  function toggleDrawer(force) {
    var drawer = document.getElementById('pbvc-ceiba-drawer');
    if (!drawer) return;
    isOpen = typeof force === 'boolean' ? force : drawer.classList.contains('hidden');
    drawer.classList.toggle('hidden', !isOpen);
    if (isOpen) {
      refreshQuota();
      var inp = document.getElementById('ceiba-input');
      if (inp) setTimeout(function () { inp.focus(); }, 60);
    }
  }

  function mount() {
    if (document.getElementById('pbvc-ceiba-fab')) return;
    injectStyles();

    var fab = document.createElement('button');
    fab.id = 'pbvc-ceiba-fab';
    fab.type = 'button';
    fab.setAttribute('aria-label', 'Abrir asistente IA Ceiba');
    fab.innerHTML = '<span class="ceiba-dot"></span><span>🌿 Ceiba IA</span>';
    fab.addEventListener('click', function () { toggleDrawer(); });

    var drawer = document.createElement('aside');
    drawer.id = 'pbvc-ceiba-drawer';
    drawer.className = 'hidden';
    drawer.setAttribute('aria-label', 'Asistente IA Ceiba');
    drawer.innerHTML = [
      '<div class="ceiba-hdr">',
      '  <div>',
      '    <div class="ceiba-title-row">',
      '      <span class="ceiba-badge-name">🌿 Ceiba</span>',
      '      <span class="ceiba-quota" id="ceiba-quota-pill">3/día gratis</span>',
      '    </div>',
      '    <div class="ceiba-sub">Análisis en vivo de la BVC</div>',
      '  </div>',
      '  <button type="button" class="ceiba-close" id="ceiba-close-btn" aria-label="Cerrar Ceiba">×</button>',
      '</div>',
      '<div class="ceiba-msgs" id="ceiba-messages">',
      '  <div class="ceiba-bubble ceiba-bot">',
      '    <p>Hola, soy <strong>Ceiba</strong>. Consulto precios, puntas, SMA20, volumen y noticias reales de la BVC para ayudarte a analizar el mercado.</p>',
      '    <p>¿Qué emisora o dato quieres revisar hoy?</p>',
      '  </div>',
      '</div>',
      '<div class="ceiba-chips" id="ceiba-chips">',
      '  <button type="button" class="ceiba-chip" data-q="Dame un resumen del cierre y movimiento de hoy en la BVC">Resumen hoy</button>',
      '  <button type="button" class="ceiba-chip" data-q="¿Qué emisoras están cotizando por debajo de su SMA20?">Bajo SMA20</button>',
      '  <button type="button" class="ceiba-chip" data-q="Analiza la diversificación y exposición de mi cartera actual">Mi cartera</button>',
      '  <button type="button" class="ceiba-chip" data-q="¿Cuáles son las últimas noticias relevantes de la BVC?">Noticias BVC</button>',
      '</div>',
      '<form class="ceiba-form" id="ceiba-form">',
      '  <input type="text" id="ceiba-input" class="ceiba-input" maxlength="800" placeholder="Pregunta sobre BPV, BVCC, SMA20..." autocomplete="off" />',
      '  <button type="submit" id="ceiba-send" class="ceiba-send">Enviar</button>',
      '</form>',
      '<div class="ceiba-foot">Análisis general informativo · No constituye asesoría individualizada (SUNAVAL).</div>'
    ].join('\n');

    document.body.appendChild(fab);
    document.body.appendChild(drawer);

    document.getElementById('ceiba-close-btn').addEventListener('click', function () { toggleDrawer(false); });
    document.getElementById('ceiba-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var inp = document.getElementById('ceiba-input');
      if (inp && inp.value.trim()) sendMessage(inp.value);
    });
    document.getElementById('ceiba-chips').addEventListener('click', function (e) {
      var chip = e.target.closest('.ceiba-chip');
      if (chip && chip.getAttribute('data-q')) sendMessage(chip.getAttribute('data-q'));
    });

    updateQuotaUI();
    window.openCeibaAgent = function (presetPrompt) {
      toggleDrawer(true);
      if (presetPrompt) sendMessage(presetPrompt);
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();