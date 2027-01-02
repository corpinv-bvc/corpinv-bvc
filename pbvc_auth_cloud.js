/* PORTAFOLIO.BVC v2.0 — Autenticación Supabase, Sync Multi-Cartera, Referidos, Ceiba IA y Push */
/* ============================================================================
 * PORTAFOLIO.BVC v2.3.1 — MOTOR REAL SUPABASE + ADMIN + CARTERA + HISTORIAL
 * ============================================================================ */
(function initPbvcProductionV231() {
  var STORAGE_KEY = window.STORAGE_KEY || 'poli_bvc_shareable_v2';
  var SB_CFG_KEY = window.SB_CFG_KEY || 'corpinv_bvc_sb_cfg';
  var SB_SESSION_KEY = window.SB_SESSION_KEY || 'corpinv_bvc_sb_session';
  var DEFAULT_SB_URL = window.DEFAULT_SUPABASE_URL || 'https://cnhpnpbzfnjrhetbjrxr.supabase.co';
  var DEFAULT_SB_KEY = window.DEFAULT_SUPABASE_ANON_KEY || 'sb_publishable_V9l6kdvxy1OmJEHkxIWZCQ_-krvuR0t';
  var MERCOSUR_ENTRY_FEE = 0.0474;

  var sbClient = null;
  var currentUser = null;
  var currentToken = null;
  var currentState = null;
  var authMode = 'login';
  var livePricesByTk = {};
  var liveNewsArchive = [];

  function getSbCfg() {
    if (typeof window.getSbConfig === 'function') return window.getSbConfig();
    return { url: DEFAULT_SB_URL, key: DEFAULT_SB_KEY };
  }

  function ensureSbClient() {
    if (sbClient) return sbClient;
    var cfg = getSbCfg();
    if (window.supabase && typeof window.supabase.createClient === 'function') {
      try {
        sbClient = window.supabase.createClient(cfg.url, cfg.key, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
        });
      } catch (_) {}
    }
    return sbClient;
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function setAuthMsg(msg, isErr) {
    var el = document.getElementById('auth-inline-msg');
    if (!el) return;
    if (!msg) { el.classList.add('hidden'); el.textContent = ''; return; }
    el.classList.remove('hidden');
    el.textContent = msg;
    el.className = 'rounded-lg p-2 text-[11px] font-bold ' + (
      isErr
        ? 'bg-rose-500/15 border border-rose-500/40 text-rose-300'
        : 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
    );
  }

  var LIVE_FX_CACHE = { bcv: 0, parallel: 0 };
  window.pbvcGetLiveFxRate = function (kind) {
    var s = currentState || window.state || {};
    var m = (s && s.macro && typeof s.macro === 'object') ? s.macro : {};
    var bcv = Number(LIVE_FX_CACHE.bcv || m.bcv || s.bcvRate || s.tasaBcv || s.rateBcv || 0);
    var par = Number(LIVE_FX_CACHE.parallel || m.parallel || s.parallelRate || s.tasaParalelo || s.rateParallel || s.usdRate || 0);
    if (kind === 'bcv') return bcv > 0 ? bcv : (par > 0 ? par : 1);
    return par > 0 ? par : (bcv > 0 ? bcv : 1);
  };

  var FICHA_RANGE = '20D';
  window.pbvcSetFichaRange = async function (rng) {
    FICHA_RANGE = String(rng || '20D').toUpperCase();
    document.querySelectorAll('#ficha-range-btns button[data-ficha-range]').forEach(function (b) {
      var active = b.getAttribute('data-ficha-range') === FICHA_RANGE;
      b.className = active
        ? 'rounded-lg px-2 py-0.5 bg-amber-500/20 text-amber-400 border border-amber-500/40'
        : 'card-2 rounded-lg px-2 py-0.5';
    });
    var tkSel = document.getElementById('ficha-select') || document.getElementById('stock-analysis-select');
    var tk = (tkSel && tkSel.value ? tkSel.value : 'BVCC').toUpperCase().trim();
    var noteEl = document.getElementById('ficha-range-note');
    var daysMap = { '20D': 20, '1M': 22, '3M': 66, '6M': 132, '1A': 252 };
    var limit = daysMap[FICHA_RANGE] || 20;

    // Intenta consultar serie histórica real en Supabase (price_history) si existe, sino usa market_prices.history_20
    var cfg = getSbCfg();
    var pts = [];
    try {
      var hRes = await fetch(
        cfg.url + '/rest/v1/price_history?ticker=eq.' + encodeURIComponent(tk) + '&select=trade_date,close_bs&order=trade_date.desc&limit=' + limit,
        { headers: window.pbvcSbReadHeaders(cfg.key) }
      );
      if (hRes.ok) {
        var hRows = await hRes.json();
        if (Array.isArray(hRows) && hRows.length >= 2) {
          pts = hRows.slice().reverse().map(function (r) {
            return { label: String(r.trade_date || '').slice(5), px: Number(r.close_bs || 0) };
          }).filter(function (p) { return p.px > 0; });
        }
      }
    } catch (_) {}

    if (!pts.length) {
      var liveRow = livePricesByTk[tk] || (window.PBVC_LIVE_BY_TK && window.PBVC_LIVE_BY_TK[tk]);
      var h20 = (liveRow && Array.isArray(liveRow.history_20)) ? liveRow.history_20 : [];
      if (h20.length) {
        pts = h20.map(function (item, idx) {
          if (typeof item === 'number') return { label: 'S' + (idx + 1), px: item };
          return { label: String(item.date || item.d || ('S' + (idx + 1))).slice(5), px: Number(item.close || item.price_bs || item.p || 0) };
        }).filter(function (p) { return p.px > 0; });
      }
      if (noteEl) noteEl.textContent = (FICHA_RANGE === '20D')
        ? '(últimas ' + (pts.length || 20) + ' sesiones)'
        : '(histórico disponible en Supabase: últimas ' + (pts.length || 20) + ' sesiones)';
    } else if (noteEl) {
      noteEl.textContent = '(' + pts.length + ' sesiones reales · ' + FICHA_RANGE + ')';
    }

    if (pts.length && window.Chart && document.getElementById('chart-ficha')) {
      var labels = pts.map(function (p) { return p.label; });
      var values = pts.map(function (p) { return p.px; });
      var sma = values.map(function (_, i) {
        var start = Math.max(0, i - 19);
        var slice = values.slice(start, i + 1);
        return Number((slice.reduce(function (a, b) { return a + b; }, 0) / slice.length).toFixed(2));
      });
      var bbUp = values.map(function (_, i) {
        var start = Math.max(0, i - 19);
        var slice = values.slice(start, i + 1);
        var mean = slice.reduce(function (a, b) { return a + b; }, 0) / slice.length;
        var std = Math.sqrt(slice.reduce(function (a, b) { return a + Math.pow(b - mean, 2); }, 0) / slice.length);
        return Number((mean + 2 * std).toFixed(2));
      });
      if (typeof charts !== 'undefined' && charts.ficha) { try { charts.ficha.destroy(); } catch (_) {} }
      var tc = document.body.classList.contains('theme-light') ? '#52637A' : '#94A3B8';
      var gc = document.body.classList.contains('theme-light') ? 'rgba(16,35,63,0.1)' : 'rgba(148,163,184,0.14)';
      charts.ficha = new Chart(document.getElementById('chart-ficha'), {
        type: 'line',
        data: {
          labels: labels,
          datasets: [
            { label: tk + ' (Bs.)', data: values, borderColor: '#10B981', tension: 0.15, pointRadius: values.length > 40 ? 0 : 2.5 },
            { label: 'SMA20', data: sma, borderColor: '#38BDF8', borderDash: [5, 4], tension: 0.15, pointRadius: 0 },
            { label: 'BB Sup (2σ)', data: bbUp, borderColor: '#C89B4F', borderDash: [2, 3], tension: 0.15, pointRadius: 0 }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { labels: { color: tc, boxWidth: 10, font: { size: 10 } } } },
          scales: { x: { ticks: { color: tc, font: { size: 9 } }, grid: { color: gc } }, y: { ticks: { color: tc, font: { size: 9 } }, grid: { color: gc } } }
        }
      });
    }
  };

  var PBVC_TOP5_TAB = 'alzas';
  window.pbvcSetTop5Tab = function (tab) {
    PBVC_TOP5_TAB = tab || 'alzas';
    document.querySelectorAll('#pbvc-top5-tabs button[data-top5]').forEach(function (b) {
      var active = b.getAttribute('data-top5') === PBVC_TOP5_TAB;
      b.className = active
        ? 'rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-400'
        : 'card-2 rounded px-1.5 py-0.5 hover:border-amber-400/50';
    });
    window.pbvcRenderTop5Market();
  };

  window.pbvcRenderTop5Market = function () {
    var box = document.getElementById('pbvc-top5-list');
    if (!box) return;
    var map = window.PBVC_LIVE_BY_TK || livePricesByTk || {};
    var rows = Object.keys(map).map(function (tk) {
      var r = map[tk] || {};
      return {
        tk: tk,
        px: Number(r.price_bs || 0),
        chg: Number(r.change_pct || 0),
        volBs: Number(r.volume_bs || 0),
        volSh: Number(r.volume_shares || 0)
      };
    }).filter(function (r) { return r.px > 0; });

    if (!rows.length) {
      box.innerHTML = '<div class="card-2 rounded-lg px-2.5 py-2 muted text-center">Sin datos de cierre en Supabase.</div>';
      return;
    }

    var filtered = [];
    if (PBVC_TOP5_TAB === 'alzas') {
      filtered = rows.filter(function (r) { return r.chg > 0.005; }).sort(function (a, b) { return b.chg - a.chg; }).slice(0, 5);
    } else if (PBVC_TOP5_TAB === 'bajas') {
      filtered = rows.filter(function (r) { return r.chg < -0.005; }).sort(function (a, b) { return a.chg - b.chg; }).slice(0, 5);
    } else if (PBVC_TOP5_TAB === 'inmoviles') {
      filtered = rows.filter(function (r) { return Math.abs(r.chg) <= 0.005; }).sort(function (a, b) { return b.volBs - a.volBs; }).slice(0, 5);
    } else {
      filtered = rows.slice().sort(function (a, b) { return b.volBs - a.volBs; }).slice(0, 5);
    }

    if (!filtered.length) {
      box.innerHTML = '<div class="card-2 rounded-lg px-2.5 py-2 muted text-center">No hubo emisoras en esta categoría en el último cierre.</div>';
      return;
    }

    box.innerHTML = filtered.map(function (r, idx) {
      var chgCls = r.chg > 0.005 ? 'text-emerald-400' : r.chg < -0.005 ? 'text-rose-400' : 'muted';
      var rightTxt = PBVC_TOP5_TAB === 'volumen'
        ? 'Bs. ' + Math.round(r.volBs).toLocaleString('es-VE')
        : (r.chg >= 0 ? '+' : '') + r.chg.toFixed(2) + '%';
      return '<div onclick="if(typeof openStockAnalysis===\'function\') openStockAnalysis(\'' + r.tk + '\')" class="bf-row cursor-pointer flex justify-between card-2 rounded-lg px-2.5 py-1.5">' +
        '<strong>' + (idx + 1) + '. ' + r.tk + '</strong>' +
        '<span>Bs. ' + r.px.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</span>' +
        '<span class="' + chgCls + ' font-bold">' + rightTxt + '</span>' +
      '</div>';
    }).join('');
  };

  async function pbvcCallReferralEngine(payload, tokenOverride) {
    var cfg = getSbCfg();
    var sess = getStoredSession();
    var tok = tokenOverride || currentToken || (sess && sess.access_token) || '';
    if (!cfg || !cfg.url || !cfg.key || !tok) return { ok: false, status: 0, data: null };
    async function doPost(t) {
      var res = await fetch(cfg.url + '/functions/v1/referral-engine', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': cfg.key,
          'Authorization': 'Bearer ' + t
        },
        body: JSON.stringify(payload)
      });
      var data = await res.json().catch(function () { return null; });
      return { ok: res.ok, status: res.status, data: data };
    }
    var out = await doPost(tok);
    if (out.status === 401 && sess && sess.refresh_token && typeof pbvcRefreshAccessToken === 'function') {
      var renewed = await pbvcRefreshAccessToken(cfg, sess);
      if (renewed && renewed.access_token) {
        currentToken = renewed.access_token;
        if (renewed.user) currentUser = renewed.user;
        out = await doPost(renewed.access_token);
      }
    }
    return out;
  }

  async function loadUserReferrals(user, token) {
    var codeEl = document.getElementById('perfil-ref-code');
    var linkEl = document.getElementById('perfil-ref-link');
    var cntEl = document.getElementById('perfil-ref-count');
    var goalEl = document.getElementById('perfil-ref-goal');
    var tktEl = document.getElementById('perfil-ref-tickets');
    var barEl = document.getElementById('perfil-ref-bar');
    var tok = token || currentToken || (getStoredSession() && getStoredSession().access_token) || '';
    if (!tok) return null;

    var PENDING_REF_KEY = 'bvc_pending_ref_v1';
    var DEVICE_FP_KEY = 'bvc_device_fp_v1';
    var deviceId = 'dev-fallback';
    try {
      deviceId = localStorage.getItem(DEVICE_FP_KEY) || '';
      if (!deviceId) {
        deviceId = (crypto && crypto.randomUUID) ? crypto.randomUUID() : ('dev-' + Math.random().toString(36).slice(2) + Date.now().toString(36));
        localStorage.setItem(DEVICE_FP_KEY, deviceId);
      }
    } catch (_) {}

    var pendingRef = '';
    try { pendingRef = (localStorage.getItem(PENDING_REF_KEY) || '').trim().toUpperCase(); } catch (_) {}
    if (!pendingRef && user && user.user_metadata && user.user_metadata.referred_by) {
      pendingRef = String(user.user_metadata.referred_by).trim().toUpperCase();
    }
    if (!pendingRef) {
      var claims = decodeJwtPayload(tok);
      if (claims && claims.user_metadata && claims.user_metadata.referred_by) {
        pendingRef = String(claims.user_metadata.referred_by).trim().toUpperCase();
      }
    }

    try {
      var out = await pbvcCallReferralEngine({
        action: 'sync_profile',
        ref_code: pendingRef,
        device_id: deviceId
      }, tok);
      if (!out.ok || !out.data || !out.data.ok) return null;
      var data = out.data;
      if (pendingRef) {
        try { localStorage.removeItem(PENDING_REF_KEY); } catch (_) {}
      }
      var refCode = (data.profile && data.profile.ref_code) ? String(data.profile.ref_code) : '';
      if (refCode && codeEl) codeEl.textContent = refCode;
      if (refCode && linkEl) linkEl.textContent = 'https://portafoliobvc.com/?ref=' + refCode;
      var verified = Number(data.stats && data.stats.verified || 0);
      var pending = Number(data.stats && data.stats.pending || 0);
      var rejected = Number(data.stats && data.stats.rejected || 0);
      var totalInv = verified + pending + rejected;
      var goal = verified < 10 ? 10 : verified < 25 ? 25 : 50;
      var rewards = Array.isArray(data.rewards) ? data.rewards : [];
      var availTickets = rewards.filter(function (rw) { return rw.status !== 'redeemed'; }).length;
      if (cntEl) cntEl.textContent = String(verified);
      if (goalEl) goalEl.textContent = String(goal);
      var vEl = document.getElementById('perfil-ref-verified');
      var pEl = document.getElementById('perfil-ref-pending');
      var rEl = document.getElementById('perfil-ref-rejected');
      var totEl = document.getElementById('perfil-ref-total');
      if (vEl) vEl.textContent = String(verified);
      if (pEl) pEl.textContent = String(pending);
      if (rEl) rEl.textContent = String(rejected);
      if (totEl) totEl.textContent = String(totalInv);
      if (tktEl) tktEl.textContent = availTickets + (availTickets === 1 ? ' ticket' : ' tickets');
      if (barEl) barEl.style.width = Math.min(100, (verified / goal) * 100).toFixed(0) + '%';
      var rwBox = document.getElementById('perfil-ref-rewards-list');
      if (rwBox) {
        if (!rewards.length) {
          rwBox.innerHTML = '<div class="muted text-[10.5px]">Aún no tienes tickets emitidos. Al llegar a 10 referidos verificados se genera tu primer ticket PRO automáticamente.</div>';
        } else {
          rwBox.innerHTML = '<div class="text-[10px] font-bold uppercase muted">Tus Tickets de Recompensa</div>' + rewards.map(function (rw) {
            var redeemed = rw.status === 'redeemed';
            var safeCode = String(rw.ticket_code || 'TICKET').replace(/[^A-Z0-9_-]/gi, '');
            var actionHtml = redeemed
              ? '<span class="rounded px-1.5 py-0.5 text-[10px] font-bold bg-slate-700 text-slate-300">Canjeado</span>'
              : '<button type="button" onclick="window.pbvcRedeemReferralTicket(\'' + safeCode + '\')" class="rounded px-2 py-0.5 text-[10px] font-extrabold bg-emerald-500 text-emerald-950 hover:bg-emerald-400">Canjear ahora</button>';
            return '<div class="card rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2">' +
              '<div><code class="font-black text-emerald-400">' + safeCode + '</code> <span class="muted">· Nivel ' + (rw.tier || '') + ' (' + (rw.days_granted || 30) + ' días PRO)</span></div>' +
              actionHtml +
            '</div>';
          }).join('');
        }
      }
      return data;
    } catch (e) {
      console.warn('[PBVC] loadUserReferrals error:', e);
      return null;
    }
  }

  // ==================== WEB PUSH EN SEGUNDO PLANO (AUTO-REGISTRO EN SUPABASE push_subscriptions) ====================
  var PBVC_PUSH_FLAG_KEY = 'pbvc_calendar_push_enabled';
  var PBVC_PUSH_SYNC_PREFIX = 'pbvc_push_synced_v2_';

  function pbvcUrlBase64ToUint8Array(base64String) {
    var padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    var base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    var rawData = atob(base64);
    var out = new Uint8Array(rawData.length);
    for (var i = 0; i < rawData.length; i++) out[i] = rawData.charCodeAt(i);
    return out;
  }

  function pbvcPaintPushBtn(enabled) {
    var b = document.getElementById('btn-push-cal');
    if (!b) return;
    var on = Boolean(enabled);
    b.dataset.pushEnabled = on ? '1' : '0';
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.textContent = on ? '🔔 ON' : '🔕 OFF';
    b.className = on
      ? 'rounded-full bg-emerald-500 px-2 py-0.5 text-[9.5px] font-extrabold text-emerald-950'
      : 'rounded-full bg-slate-600 px-2 py-0.5 text-[9.5px] font-extrabold text-white';
  }

  function pbvcWithTimeout(promise, ms) {
    return Promise.race([
      promise,
      new Promise(function (_, reject) {
        setTimeout(function () { reject(new Error('timeout')); }, ms);
      })
    ]);
  }

  async function pbvcEnsureSwReg() {
    if (!('serviceWorker' in navigator)) return null;
    try {
      var reg = await navigator.serviceWorker.getRegistration('./') || await navigator.serviceWorker.getRegistration();
      if (!reg) {
        reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      }
      var readyReg = await pbvcWithTimeout(navigator.serviceWorker.ready, 6000).catch(function () { return reg; });
      return readyReg || reg;
    } catch (e) {
      console.warn('[PBVC Push] SW register error:', e);
      return null;
    }
  }

  function pbvcGetPushAuthContext() {
    var cfg = getSbCfg();
    var sess = getStoredSession();
    var tok = currentToken || (sess && sess.access_token) || '';
    var uid = (currentUser && currentUser.id) || (sess && sess.user && sess.user.id) || '';
    if (!uid && tok) {
      var claims = decodeJwtPayload(tok);
      if (claims && claims.sub) uid = claims.sub;
    }
    return { cfg: cfg, sess: sess, token: tok, userId: uid };
  }

  async function pbvcUpsertPushSub(sub, force) {
    if (!sub || typeof sub.toJSON !== 'function') return false;
    var j = sub.toJSON();
    if (!j || !j.endpoint || !j.keys || !j.keys.p256dh || !j.keys.auth) return false;
    var ctx = pbvcGetPushAuthContext();
    if (!ctx.cfg || !ctx.cfg.url || !ctx.cfg.key || !ctx.token || !ctx.userId) return false;

    var cacheKey = PBVC_PUSH_SYNC_PREFIX + ctx.userId + '_' + String(j.endpoint).slice(-28);
    if (!force) {
      try { if (sessionStorage.getItem(cacheKey) === '1') return true; } catch (_) {}
    }

    var row = {
      user_id: ctx.userId,
      endpoint: String(j.endpoint),
      p256dh: String(j.keys.p256dh),
      auth: String(j.keys.auth),
      updated_at: new Date().toISOString()
    };

    async function doUpsert(tok) {
      var headers = {
        'Content-Type': 'application/json',
        'apikey': ctx.cfg.key,
        'Authorization': 'Bearer ' + tok,
        'Prefer': 'resolution=merge-duplicates,return=minimal'
      };
      var r = await pbvcWithTimeout(
        fetch(ctx.cfg.url + '/rest/v1/push_subscriptions?on_conflict=endpoint', {
          method: 'POST',
          headers: headers,
          body: JSON.stringify(row)
        }),
        7000
      );
      if (r.ok) return { ok: true, status: r.status };
      if (r.status === 401) return { ok: false, status: 401 };
      var pr = await fetch(ctx.cfg.url + '/rest/v1/push_subscriptions?endpoint=eq.' + encodeURIComponent(row.endpoint), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'apikey': ctx.cfg.key,
          'Authorization': 'Bearer ' + tok,
          'Prefer': 'return=representation'
        },
        body: JSON.stringify({ user_id: row.user_id, p256dh: row.p256dh, auth: row.auth, updated_at: row.updated_at })
      });
      if (pr.ok) {
        var patched = await pr.json().catch(function () { return []; });
        if (Array.isArray(patched) && patched.length > 0) return { ok: true, status: 200 };
      }
      var r2 = await fetch(ctx.cfg.url + '/rest/v1/push_subscriptions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': ctx.cfg.key,
          'Authorization': 'Bearer ' + tok,
          'Prefer': 'return=minimal'
        },
        body: JSON.stringify(row)
      });
      return { ok: r2.ok, status: r2.status };
    }

    try {
      var res = await doUpsert(ctx.token);
      if (res.status === 401 && ctx.sess && ctx.sess.refresh_token && typeof pbvcRefreshAccessToken === 'function') {
        var renewed = await pbvcRefreshAccessToken(ctx.cfg, ctx.sess);
        if (renewed && renewed.access_token) {
          currentToken = renewed.access_token;
          res = await doUpsert(renewed.access_token);
        }
      }
      if (res.ok) {
        try { sessionStorage.setItem(cacheKey, '1'); } catch (_) {}
        return true;
      }
    } catch (e) {
      console.warn('[PBVC Push] upsert error:', e);
    }
    return false;
  }

  async function pbvcDeletePushSubFromCloud(endpoint) {
    if (!endpoint) return;
    var ctx = pbvcGetPushAuthContext();
    if (!ctx.cfg || !ctx.cfg.url || !ctx.cfg.key || !ctx.token || !ctx.userId) return;
    try {
      await fetch(
        ctx.cfg.url + '/rest/v1/push_subscriptions?user_id=eq.' + encodeURIComponent(ctx.userId) + '&endpoint=eq.' + encodeURIComponent(endpoint),
        {
          method: 'DELETE',
          headers: {
            'apikey': ctx.cfg.key,
            'Authorization': 'Bearer ' + ctx.token
          }
        }
      );
      try { sessionStorage.removeItem(PBVC_PUSH_SYNC_PREFIX + ctx.userId + '_' + String(endpoint).slice(-28)); } catch (_) {}
    } catch (_) {}
  }

  window.pbvcSyncDevicePush = async function (interactive) {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || typeof Notification === 'undefined') {
      pbvcPaintPushBtn(false);
      if (interactive && typeof window.showToast === 'function') {
        window.showToast('Este navegador no soporta notificaciones Push en segundo plano (en iPhone instala la app en pantalla de inicio).');
      }
      return false;
    }
    var vapidKey = String(window.PBVC_VAPID_PUBLIC_KEY || window.VAPID_PUBLIC_KEY || '').trim();
    if (!vapidKey) { pbvcPaintPushBtn(false); return false; }

    var userDisabled = false;
    try { userDisabled = localStorage.getItem(PBVC_PUSH_FLAG_KEY) === '0'; } catch (_) {}
    if (!interactive && userDisabled) {
      pbvcPaintPushBtn(false);
      return false;
    }

    var perm = Notification.permission;
    if (interactive && perm === 'default') {
      try { perm = await Notification.requestPermission(); } catch (_) {}
    }
    if (perm !== 'granted') {
      pbvcPaintPushBtn(false);
      if (interactive && typeof window.showToast === 'function') {
        window.showToast('Permiso de notificaciones bloqueado. Actívalo en los ajustes del navegador para recibir alertas con la app cerrada.');
      }
      return false;
    }

    var reg = await pbvcEnsureSwReg();
    if (!reg || !reg.pushManager) {
      pbvcPaintPushBtn(false);
      if (interactive && typeof window.showToast === 'function') window.showToast('No se pudo registrar el Service Worker en este dispositivo.');
      return false;
    }

    var sub = await reg.pushManager.getSubscription().catch(function () { return null; });
    if (!sub) {
      try {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: pbvcUrlBase64ToUint8Array(vapidKey)
        });
      } catch (e) {
        console.warn('[PBVC Push] subscribe error:', e);
        pbvcPaintPushBtn(false);
        if (interactive && typeof window.showToast === 'function') window.showToast('No se pudo suscribir este dispositivo a Web Push.');
        return false;
      }
    }

    var synced = await pbvcUpsertPushSub(sub, Boolean(interactive));
    try { localStorage.setItem(PBVC_PUSH_FLAG_KEY, '1'); } catch (_) {}
    pbvcPaintPushBtn(true);
    if (interactive && typeof window.showToast === 'function') {
      window.showToast(synced
        ? '🔔 Push en segundo plano activado y registrado automáticamente en este dispositivo'
        : '🔔 Push local activado (se sincronizará con la nube al iniciar sesión)');
    }
    return true;
  };

  window.pbvcTogglePushCal = async function () {
    var b = document.getElementById('btn-push-cal');
    var isCurrentlyOn = b && b.dataset.pushEnabled === '1';
    if (isCurrentlyOn) {
      try { localStorage.setItem(PBVC_PUSH_FLAG_KEY, '0'); } catch (_) {}
      var reg = await pbvcEnsureSwReg();
      var sub = reg && reg.pushManager ? await reg.pushManager.getSubscription().catch(function () { return null; }) : null;
      if (sub) {
        await pbvcDeletePushSubFromCloud(sub.endpoint);
        try { await sub.unsubscribe(); } catch (_) {}
      }
      pbvcPaintPushBtn(false);
      if (typeof window.showToast === 'function') window.showToast('🔕 Notificaciones Push desactivadas en este dispositivo');
      return false;
    }
    return await window.pbvcSyncDevicePush(true);
  };

  window.pbvcRefreshReferrals = async function (showMsg) {
    var d = await loadUserReferrals(currentUser, currentToken);
    if (showMsg && typeof window.showToast === 'function') {
      window.showToast(d ? 'Estado de referidos actualizado' : 'No se pudo actualizar referidos en este momento');
    }
    return d;
  };

  window.pbvcRedeemReferralTicket = async function (explicitCode) {
    var inp = document.getElementById('perfil-ticket-input');
    var code = String(explicitCode || (inp && inp.value) || '').trim().toUpperCase();
    if (!code) {
      if (typeof window.showToast === 'function') window.showToast('Ingresa un código de ticket válido');
      return;
    }
    var out = await pbvcCallReferralEngine({
      action: 'redeem_ticket',
      ticket_code: code
    });
    if (!out.ok || !out.data || !out.data.ok) {
      var errMsg = (out.data && out.data.error) || 'No se pudo canjear el ticket';
      if (typeof window.showToast === 'function') window.showToast(errMsg);
      return;
    }
    if (inp) inp.value = '';
    await loadUserReferrals(currentUser, currentToken);
    if (typeof window.showToast === 'function') {
      window.showToast('¡Ticket canjeado! Se sumaron ' + (out.data.days_granted || 30) + ' días PRO a tu cuenta.');
    }
  };

  async function fetchLiveDollarRates() {
    // 1) Pre-cargar última tasa válida cacheada en el dispositivo para respuesta instantánea
    try {
      var cachedFx = JSON.parse(localStorage.getItem('pbvc_last_fx_v2') || 'null');
      if (cachedFx) {
        if (Number(cachedFx.bcv) > 5 && !(LIVE_FX_CACHE.bcv > 5)) LIVE_FX_CACHE.bcv = Number(cachedFx.bcv);
        if (Number(cachedFx.parallel) > 5 && !(LIVE_FX_CACHE.parallel > 5)) LIVE_FX_CACHE.parallel = Number(cachedFx.parallel);
        if (typeof window.pbvcUpdateHeaderFxStrip === 'function') window.pbvcUpdateHeaderFxStrip();
      }
    } catch (_) {}

    // 2) Fuente principal: DolarAPI VE
    var gotLive = false;
    try {
      var res = await fetch('https://ve.dolarapi.com/v1/dolares', { cache: 'no-store' });
      if (res.ok) {
        var arr = await res.json();
        if (Array.isArray(arr)) {
          arr.forEach(function (item) {
            var fuente = String(item.fuente || '').toLowerCase();
            var prom = Number(item.promedio || 0);
            if (prom <= 5) return;
            if (fuente === 'oficial') { LIVE_FX_CACHE.bcv = prom; gotLive = true; }
            if (fuente === 'paralelo') { LIVE_FX_CACHE.parallel = prom; gotLive = true; }
          });
        }
      }
    } catch (_) {}

    // 3) Respaldo automático si DolarAPI falla en datos móviles: PyDolarVE
    if (!gotLive || !(LIVE_FX_CACHE.bcv > 5) || !(LIVE_FX_CACHE.parallel > 5)) {
      try {
        var r2 = await fetch('https://pydolarve.org/api/v2/dollar?monitor=bcv', { cache: 'no-store' });
        if (r2.ok) {
          var d2 = await r2.json();
          var p2 = Number((d2 && d2.price) || (d2 && d2.monitors && d2.monitors.usd && d2.monitors.usd.price) || 0);
          if (p2 > 5 && !(LIVE_FX_CACHE.bcv > 5)) { LIVE_FX_CACHE.bcv = p2; gotLive = true; }
        }
      } catch (_) {}
      try {
        var r3 = await fetch('https://pydolarve.org/api/v2/dollar?monitor=enparalelovzla', { cache: 'no-store' });
        if (r3.ok) {
          var d3 = await r3.json();
          var p3 = Number((d3 && d3.price) || (d3 && d3.monitors && d3.monitors.enparalelovzla && d3.monitors.enparalelovzla.price) || 0);
          if (p3 > 5 && !(LIVE_FX_CACHE.parallel > 5)) { LIVE_FX_CACHE.parallel = p3; gotLive = true; }
        }
      } catch (_) {}
    }

    if (LIVE_FX_CACHE.bcv > 5 || LIVE_FX_CACHE.parallel > 5) {
      try {
        localStorage.setItem('pbvc_last_fx_v2', JSON.stringify({
          bcv: LIVE_FX_CACHE.bcv || 0,
          parallel: LIVE_FX_CACHE.parallel || 0,
          ts: Date.now()
        }));
      } catch (_) {}
      if (typeof window.pbvcUpdateHeaderFxStrip === 'function') window.pbvcUpdateHeaderFxStrip();
      if (typeof window.pbvcHydratePublicLanding === 'function') window.pbvcHydratePublicLanding();
      if (currentState) hydrateWalletsFromState(currentState);
    }
  }

  window.pbvcRebuildResumenCharts = function () {
    if (!window.Chart || typeof WALLETS === 'undefined' || typeof activeWallet === 'undefined') return;
    var w = WALLETS[activeWallet] || { positions: [], usd: 0, costBs: 0 };
    var pList = Array.isArray(w.positions) ? w.positions : [];
    var fx = (window.pbvcGetLiveFxRate ? window.pbvcGetLiveFxRate('parallel') : 1) || 1;
    var tc = document.body.classList.contains('theme-light') ? '#52637A' : '#94A3B8';
    var gc = document.body.classList.contains('theme-light') ? 'rgba(16,35,63,0.1)' : 'rgba(148,163,184,0.14)';

    // 1. Contraste: Invertido ($) vs. Valor Actual ($) — SIEMPRE en USD reales con la misma tasa
    var cCanvas = document.getElementById('chart-contrast');
    if (cCanvas) {
      if (typeof charts !== 'undefined' && charts.contrast) {
        try { charts.contrast.destroy(); } catch (_) {}
        charts.contrast = null;
      }
      try { var prevC = window.Chart && Chart.getChart ? Chart.getChart(cCanvas) : null; if (prevC) prevC.destroy(); } catch (_) {}
      var totInvUsd = Number((w.invUsdHist || 0).toFixed(2));
      if (!totInvUsd && w.costBs > 0 && fx > 0) totInvUsd = Number((w.costBs / fx).toFixed(2));
      var totValUsd = Number((w.usd || 0).toFixed(2));
      var totGainUsd = Number((totValUsd - totInvUsd).toFixed(2));
      if (pList.length === 0 && typeof charts !== 'undefined') {
        charts.contrast = new Chart(cCanvas, {
          type: 'bar',
          data: { labels: [], datasets: [] },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { ticks: { color: tc }, grid: { color: gc } },
              y: { beginAtZero: true, ticks: { color: tc, callback: function (v) { return '$' + v; } }, grid: { color: gc } }
            }
          }
        });
      } else if ((pList.length > 0 || totInvUsd > 0 || totValUsd > 0) && typeof charts !== 'undefined') {
        // Calcular capital invertido histórico en USD reales usando el motor unificado (idéntico al KPI y Distribución)
        var cmAll = (typeof window.pbvcComputeHistoricalCostMap === 'function')
          ? window.pbvcComputeHistoricalCostMap(w.trades || [], fx)
          : {};
        var invUsdByTk = {};
        Object.keys(cmAll).forEach(function (tk) { invUsdByTk[tk] = cmAll[tk].usd || 0; });

        var stockRows = pList.map(function (p) {
          var tk = String(p.ticker || '').toUpperCase();
          var valU = Number((p.usd || 0).toFixed(2));
          var invU = Number((p.invUsdHist || invUsdByTk[tk] || (fx > 0 && p.costBs > 0 ? (p.costBs / fx) : valU)).toFixed(2));
          var diffU = Number((valU - invU).toFixed(2));
          var isG = diffU >= 0;
          return {
            tk: tk,
            invU: invU,
            valU: valU,
            diffU: diffU,
            pct: invU > 0 ? ((diffU / invU) * 100) : 0,
            baseU: isG ? invU : valU,
            gainU: isG ? diffU : 0,
            lossU: isG ? 0 : Math.abs(diffU)
          };
        });

        charts.contrast = new Chart(cCanvas, {
          type: 'bar',
          data: {
            labels: stockRows.map(function (r) { return r.tk; }),
            datasets: [
              {
                label: 'Invertido ($)',
                data: stockRows.map(function (r) { return r.baseU; }),
                backgroundColor: '#3B82F6',
                borderRadius: { topLeft: 0, topRight: 0, bottomLeft: 5, bottomRight: 5 },
                barPercentage: 0.62
              },
              {
                label: 'Ganancia ($)',
                data: stockRows.map(function (r) { return r.gainU; }),
                backgroundColor: '#10B981',
                borderRadius: { topLeft: 6, topRight: 6, bottomLeft: 0, bottomRight: 0 },
                barPercentage: 0.62
              },
              {
                label: 'Pérdida ($)',
                data: stockRows.map(function (r) { return r.lossU; }),
                backgroundColor: '#F43F5E',
                borderRadius: { topLeft: 6, topRight: 6, bottomLeft: 0, bottomRight: 0 },
                barPercentage: 0.62
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { labels: { color: tc, boxWidth: 10, font: { size: 10 } } },
              tooltip: {
                callbacks: {
                  title: function (items) {
                    var idx = items && items[0] ? items[0].dataIndex : 0;
                    var r = stockRows[idx];
                    return r ? (r.tk + ' (' + (r.pct >= 0 ? '+' : '') + r.pct.toFixed(2) + '% USD real)') : '';
                  },
                  label: function (ctx) {
                    var r = stockRows[ctx.dataIndex];
                    if (!r) return null;
                    if (ctx.datasetIndex === 0) return 'Invertido: $' + r.invU.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' · Hoy: $' + r.valU.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                    if (ctx.datasetIndex === 1 && r.gainU > 0) return 'Ganancia: +$' + r.gainU.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                    if (ctx.datasetIndex === 2 && r.lossU > 0) return 'Pérdida: -$' + r.lossU.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                    return null;
                  }
                }
              }
            },
            scales: {
              x: { stacked: true, ticks: { color: tc, font: { size: 10, weight: 'bold' } }, grid: { color: gc } },
              y: { stacked: true, ticks: { color: tc, font: { size: 10 }, callback: function (v) { return '$' + v; } }, grid: { color: gc } }
            }
          }
        });
      }
    }

    // 2. Mi Inversión vs. IBC e Inflación (3 Líneas) — recalcula con valores reales en USD
    var l3Canvas = document.getElementById('chart-3lines');
    if (l3Canvas && typeof charts !== 'undefined') {
      if (!charts.lines3) {
        charts.lines3 = new Chart(l3Canvas, {
          type: 'line',
          data: {
            labels: ['Inicio', 'Hoy'],
            datasets: [
              { label: 'Mi Cartera (USD)', data: [100, 100], borderColor: '#10B981', tension: 0.25 },
              { label: 'IBC Ref.', data: [100, 100], borderColor: '#C89B4F', tension: 0.25 },
              { label: 'Inflación USD Est.', data: [100, 100], borderColor: '#F43F5E', borderDash: [4, 4], tension: 0.25 }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { labels: { color: tc, boxWidth: 10, font: { size: 10 } } } },
            scales: {
              x: { ticks: { color: tc, font: { size: 10 } }, grid: { color: gc } },
              y: { ticks: { color: tc, font: { size: 10 } }, grid: { color: gc } }
            }
          }
        });
      }
      if (typeof window.setLines3Range === 'function') window.setLines3Range('1A');
    }
  };

  window.pbvcSaveManualPrices = function () {
    var inputs = document.querySelectorAll('input[data-pos-price-tk]');
    var changed = 0;
    inputs.forEach(function (inp) {
      var tk = inp.getAttribute('data-pos-price-tk');
      var px = parseFloat(inp.value);
      if (!tk || !isFinite(px) || px <= 0) return;
      livePricesByTk[tk] = Object.assign({}, livePricesByTk[tk] || {}, { ticker: tk, price_bs: px });
      if (window.PBVC_LIVE_BY_TK) window.PBVC_LIVE_BY_TK[tk] = livePricesByTk[tk];
      changed++;
    });
    if (currentState) { currentState.manualPrices = Object.assign({}, currentState.manualPrices || {}); Object.keys(livePricesByTk).forEach(function (k) { if (livePricesByTk[k] && livePricesByTk[k].price_bs > 0) currentState.manualPrices[k] = livePricesByTk[k].price_bs; }); hydrateWalletsFromState(currentState); pbvcTriggerCloudSave(currentState); }
    if (typeof window.showToast === 'function') window.showToast('Precios guardados (' + changed + ' emisoras)');
  };

  var _pbvcSaveInFlight = false;
  var _pbvcSavePending = false;

  async function pbvcRefreshAccessToken(cfg, sess) {
    var rt = sess && sess.refresh_token;
    if (!cfg || !cfg.url || !cfg.key || !rt) return null;
    try {
      var r = await fetch(cfg.url + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        headers: { 'apikey': cfg.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: rt })
      });
      if (!r.ok) return null;
      var d = await r.json();
      if (d && d.access_token) {
        var newSess = {
          user: d.user || (sess && sess.user) || null,
          access_token: d.access_token,
          refresh_token: d.refresh_token || rt
        };
        currentToken = newSess.access_token;
        if (newSess.user) currentUser = newSess.user;
        try { localStorage.setItem(SB_SESSION_KEY, JSON.stringify(newSess)); } catch (_) {}
        return newSess;
      }
    } catch (_) {}
    return null;
  }

  async function pbvcTriggerCloudSave(st) {
    if (!st) return;
    st._pbvcUpdatedAt = Date.now();
    currentState = st;
    window.state = st;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(st)); if (currentUser && currentUser.id) localStorage.setItem(STATE_OWNER_KEY, String(currentUser.id)); } catch (_) {}

    if (_pbvcSaveInFlight) {
      _pbvcSavePending = true;
      return;
    }
    _pbvcSaveInFlight = true;
    try {
      var cfg = getSbCfg();
      var sess = getStoredSession();
      if ((!sess || !sess.access_token) && currentToken) {
        sess = { user: currentUser || null, access_token: currentToken, refresh_token: '' };
      }
      var token = sess && sess.access_token;
      var uid = (sess && sess.user && sess.user.id) || (currentUser && currentUser.id) || null;
      if (!uid && token) {
        var claims = decodeJwtPayload(token);
        if (claims && claims.sub) uid = claims.sub;
      }
      if (!cfg || !cfg.url || !cfg.key || !token || !uid) {
        console.warn('[PORTAFOLIO.BVC] Guardado en nube omitido: sin sesión activa.', { hasToken: !!token, hasUid: !!uid });
        return;
      }

      var doUpsert = function (tok) {
        return fetch(cfg.url + '/rest/v1/portfolios?on_conflict=user_id', {
          method: 'POST',
          headers: {
            'apikey': cfg.key,
            'Authorization': 'Bearer ' + tok,
            'Content-Type': 'application/json',
            'Prefer': 'resolution=merge-duplicates,return=minimal'
          },
          body: JSON.stringify({
            user_id: uid,
            data: currentState,
            updated_at: new Date().toISOString()
          })
        });
      };

      var res = await doUpsert(token);
      if (res.status === 401) {
        var renewed = await pbvcRefreshAccessToken(cfg, sess);
        if (renewed && renewed.access_token) {
          token = renewed.access_token;
          if (!uid) {
            var c2 = decodeJwtPayload(token);
            if (c2 && c2.sub) uid = c2.sub;
          }
          res = await doUpsert(token);
        }
      }
      if (res.ok) {
        if (typeof window.showToast === 'function') {
          window.showToast('☁️ Cambios guardados en la nube');
        }
      } else {
        var errTxt = '';
        try { errTxt = await res.text(); } catch (_) {}
        console.error('[PORTAFOLIO.BVC] Error al guardar en Supabase:', res.status, errTxt);
        if (typeof window.showToast === 'function') {
          if (res.status === 401) {
            window.showToast('⚠️ Sesión expirada. Cierra sesión y vuelve a entrar para guardar en la nube.');
          } else {
            window.showToast('⚠️ No se pudo guardar en la nube (HTTP ' + res.status + ')');
          }
        }
      }
    } catch (err) {
      console.error('[PORTAFOLIO.BVC] Excepción guardando en nube:', err);
      if (typeof window.showToast === 'function') {
        window.showToast('⚠️ Error de conexión al guardar en la nube');
      }
    } finally {
      _pbvcSaveInFlight = false;
      if (_pbvcSavePending) {
        _pbvcSavePending = false;
        pbvcTriggerCloudSave(currentState);
      }
    }
  }
  window.pbvcSaveAllNow = function (patchFn) {
    if (!currentState) {
      try {
        var curUid = (currentUser && currentUser.id) ? String(currentUser.id) : '';
        var ownerUid = String(localStorage.getItem(STATE_OWNER_KEY) || '');
        if (curUid && ownerUid === curUid) {
          currentState = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
        }
      } catch (_) {}
    }
    if (!currentState || typeof currentState !== 'object') currentState = { portfolios: [{ id: 'principal', name: 'PRINCIPAL', trades: [], holdings: null }], macro: {} };
    if (typeof patchFn === 'function') patchFn(currentState);
    return pbvcTriggerCloudSave(currentState);
  };

  function pbvcGetActivePortfolioRef(st) {
    if (!st) return null;
    var aw = String(typeof activeWallet !== 'undefined' ? activeWallet : '').toUpperCase().trim();
    if (Array.isArray(st.portfolios) && st.portfolios.length) {
      var found = st.portfolios.find(function (p) {
        return p && String(p.name || p.id || '').toUpperCase().trim() === aw;
      });
      return found || st.portfolios[0];
    }
    if (st.portfolios && typeof st.portfolios === 'object') {
      var keys = Object.keys(st.portfolios);
      if (keys.length) {
        var kFound = keys.find(function (k) {
          var p = st.portfolios[k];
          return p && String(p.name || p.id || k).toUpperCase().trim() === aw;
        });
        return st.portfolios[kFound || keys[0]];
      }
    }
    return st;
  }

  function pbvcIsPrimaryPortfolioRef(st, target) {
    if (!st || !target) return false;
    if (target === st) return true;
    if (Array.isArray(st.portfolios) && st.portfolios[0] === target) return true;
    if (st.portfolios && typeof st.portfolios === 'object') {
      var keys = Object.keys(st.portfolios);
      if (keys.length && st.portfolios[keys[0]] === target) return true;
    }
    return false;
  }

  function pbvcSyncLegacyRootFromPrimary(st, target) {
    if (!st || !target || !pbvcIsPrimaryPortfolioRef(st, target)) return;
    if (target !== st) {
      st.trades = Array.isArray(target.trades) ? target.trades.slice() : [];
    }
    // Limpiar siempre holdings obsoletos en raíz para que al limpiar caché/recargar se recalcule desde trades
    st.holdings = null;
  }

  window.pbvcAddRealTrade = function (tradeObj) {
    if (!currentState) {
      currentState = { portfolios: [{ id: 'principal', name: 'PRINCIPAL', trades: [], holdings: null }], macro: {} };
    }
    var target = pbvcGetActivePortfolioRef(currentState);
    if (!target) return;
    // Si la cartera principal heredaba trades desde raíz (formato v1.9.10), copiarlos antes de añadir la nueva operación
    if ((!Array.isArray(target.trades) || !target.trades.length) && pbvcIsPrimaryPortfolioRef(currentState, target) && target !== currentState && Array.isArray(currentState.trades) && currentState.trades.length) {
      target.trades = currentState.trades.slice();
    }
    if (!Array.isArray(target.trades)) target.trades = [];
    target.trades.push(tradeObj);
    // Ordenar siempre cronológicamente por fecha efectiva (liquidación / operación) para splits y dividendos
    target.trades.sort(function (a, b) {
      var da = String(a.settleDate || a.date || a.Fecha || '');
      var db = String(b.settleDate || b.date || b.Fecha || '');
      return da.localeCompare(db);
    });
    // Limpiar caché de holdings en cartera y raíz para recalcular Mis Empresas con exactitud desde el historial ordenado
    target.holdings = null;
    pbvcSyncLegacyRootFromPrimary(currentState, target);
    pbvcTriggerCloudSave(currentState);
    try { hydrateWalletsFromState(currentState); } catch (e) { console.warn('[PBVC] hydrate after addTrade:', e); }
  };

  window.pbvcImportRealTradesBatch = async function (tradesList, replaceAll) {
    if (!Array.isArray(tradesList) || !tradesList.length) return;
    if (!currentState) {
      currentState = { portfolios: [{ id: 'principal', name: 'PRINCIPAL', trades: [], holdings: null }], macro: {} };
    }
    var target = pbvcGetActivePortfolioRef(currentState);
    if (!target) return;
    if (!replaceAll && (!Array.isArray(target.trades) || !target.trades.length) && pbvcIsPrimaryPortfolioRef(currentState, target) && target !== currentState && Array.isArray(currentState.trades) && currentState.trades.length) {
      target.trades = currentState.trades.slice();
    }
    if (replaceAll || !Array.isArray(target.trades)) {
      target.trades = [];
    }
    tradesList.forEach(function (tr) {
      if (!tr || !tr.ticker) return;
      var dup = !replaceAll && target.trades.some(function (ex) {
        return String(ex.date || '') === String(tr.date || '')
          && String(ex.ticker || '').toUpperCase() === String(tr.ticker || '').toUpperCase()
          && String(ex.type || '').toUpperCase() === String(tr.type || '').toUpperCase()
          && Number(ex.shares || ex.qty || 0) === Number(tr.shares || tr.qty || 0)
          && Math.abs(Number(ex.price || ex.priceBs || 0) - Number(tr.price || tr.priceBs || 0)) < 0.01;
      });
      if (!dup) target.trades.push(tr);
    });
    target.trades.sort(function (a, b) {
      var da = String(a.settleDate || a.date || a.Fecha || '');
      var db = String(b.settleDate || b.date || b.Fecha || '');
      return da.localeCompare(db);
    });
    target.holdings = null;
    pbvcSyncLegacyRootFromPrimary(currentState, target);
    await pbvcTriggerCloudSave(currentState);
    try { hydrateWalletsFromState(currentState); } catch (e) { console.warn('[PBVC] hydrate after excel import:', e); }
  };

  window.pbvcDeletePositionByIdx = async function (idx) {
    if (!currentState) return;
    var w = (typeof WALLETS !== 'undefined' && typeof activeWallet !== 'undefined') ? WALLETS[activeWallet] : null;
    if (!w || !Array.isArray(w.positions) || !w.positions[idx]) return;
    var tk = String(w.positions[idx].ticker || '').toUpperCase();
    if (!tk) return;
    var ok = await window.pbvcConfirmModal({
      title: 'Eliminar posición ' + tk,
      message: '¿Eliminar todas las operaciones de ' + tk + ' en esta cartera? Esta acción actualizará tu cartera en la nube.',
      confirmText: 'Eliminar posición',
      danger: true
    });
    if (!ok) return;
    var target = pbvcGetActivePortfolioRef(currentState);
    if (!target) return;
    if ((!Array.isArray(target.trades) || !target.trades.length) && pbvcIsPrimaryPortfolioRef(currentState, target) && target !== currentState && Array.isArray(currentState.trades) && currentState.trades.length) {
      target.trades = currentState.trades.slice();
    }
    if (!Array.isArray(target.trades)) return;
    target.trades = target.trades.filter(function (t) {
      return String(t.ticker || t.Ticker || '').toUpperCase() !== tk;
    });
    target.holdings = null;
    pbvcSyncLegacyRootFromPrimary(currentState, target);
    pbvcTriggerCloudSave(currentState);
    try { hydrateWalletsFromState(currentState); } catch (e) { console.warn('[PBVC] hydrate after delPos:', e); }
    if (typeof window.showToast === 'function') window.showToast('Posición ' + tk + ' eliminada y cartera recalculada');
  };

  window.pbvcDeleteTradeRow = async function (idx) {
    if (!currentState) return;
    var w = (typeof WALLETS !== 'undefined' && typeof activeWallet !== 'undefined') ? WALLETS[activeWallet] : null;
    if (!w || !Array.isArray(w.trades)) return;
    var sorted = w.trades.slice().sort(function (a, b) {
      return String(b.date || b.Fecha || '').localeCompare(String(a.date || a.Fecha || ''));
    });
    var target = sorted[idx];
    if (!target) return;
    var tkLbl = target.ticker || target.Ticker || '';
    var dtLbl = target.date || target.Fecha || '';
    var ok = await window.pbvcConfirmModal({
      title: 'Eliminar operación de ' + tkLbl,
      message: '¿Deseas eliminar esta operación de ' + tkLbl + ' (' + dtLbl + ')? Tu cartera se recalculará y se guardará en la nube.',
      confirmText: 'Eliminar operación',
      danger: true
    });
    if (!ok) return;
    var realIdx = w.trades.indexOf(target);
    if (realIdx !== -1) w.trades.splice(realIdx, 1);
    var activeRef = pbvcGetActivePortfolioRef(currentState);
    if (activeRef) {
      activeRef.trades = w.trades;
      activeRef.holdings = null;
      pbvcSyncLegacyRootFromPrimary(currentState, activeRef);
    }
    pbvcTriggerCloudSave(currentState);
    try { hydrateWalletsFromState(currentState); } catch (e) { console.warn('[PBVC] hydrate after delTrade:', e); }
    if (typeof window.showToast === 'function') window.showToast('Operación eliminada y cartera recalculada');
  };

  window.pbvcShareRefLink = function () {
    var link = (document.getElementById('perfil-ref-link')?.textContent || 'https://portafoliobvc.com/').trim();
    var msg = 'Gestiona tu portafolio de la Bolsa de Valores de Caracas en dólares reales con PORTAFOLIO.BVC: ' + link;
    if (navigator.share) {
      navigator.share({ title: 'PORTAFOLIO.BVC', text: msg, url: link }).catch(function () {});
    } else {
      window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank', 'noopener');
    }
  };

  window.pbvcCopyRefCode = function () {
    var code = (document.getElementById('perfil-ref-code')?.textContent || '').trim();
    if (!code || code === '—') return;
    try { navigator.clipboard.writeText(code); } catch (_) {}
    if (typeof window.showToast === 'function') window.showToast('ID copiado: ' + code);
  };

  function getStoredSession() {
    try {
      var raw = localStorage.getItem(SB_SESSION_KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && s.access_token) {
          return { user: s.user || null, access_token: s.access_token, refresh_token: s.refresh_token || '' };
        }
      }
    } catch (_) {}
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && /^sb-[a-z0-9-]+-auth-token$/i.test(k)) {
          var v = JSON.parse(localStorage.getItem(k) || 'null');
          if (v && v.access_token) {
            return { user: v.user || null, access_token: v.access_token, refresh_token: v.refresh_token || '' };
          }
          if (v && v.currentSession && v.currentSession.access_token) {
            return { user: v.currentSession.user || null, access_token: v.currentSession.access_token, refresh_token: v.currentSession.refresh_token || '' };
          }
        }
      }
    } catch (_) {}
    return null;
  }

  function decodeJwtPayload(token) {
    try {
      var parts = String(token || '').split('.');
      if (parts.length < 2) return null;
      var b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(atob(b64));
    } catch (_) { return null; }
  }

  var STATE_OWNER_KEY = 'pbvc_state_owner_uid_v2';
  var SAVED_ACCOUNTS_KEY = 'pbvc_saved_accounts_v2';

  function pbvcGetSavedAccounts() {
    try {
      var arr = JSON.parse(localStorage.getItem(SAVED_ACCOUNTS_KEY) || '[]');
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (x) { return x && typeof x.email === 'string' && x.email.trim(); }).slice(0, 2);
    } catch (_) { return []; }
  }

  function pbvcDecodeCred(p) {
    try { return decodeURIComponent(escape(atob(String(p || '')))); } catch (_) { return ''; }
  }

  function pbvcEncodeCred(p) {
    try { return btoa(unescape(encodeURIComponent(String(p || '')))); } catch (_) { return ''; }
  }

  function pbvcRememberAccount(email, password) {
    var cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || !password) return;
    var list = pbvcGetSavedAccounts().filter(function (x) { return String(x.email || '').toLowerCase() !== cleanEmail; });
    list.unshift({ email: cleanEmail, p: pbvcEncodeCred(password), updatedAt: Date.now() });
    list = list.slice(0, 2);
    try { localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(list)); } catch (_) {}
  }

  function pbvcRenderSavedAccountsUI() {
    var wrap = document.getElementById('auth-saved-accounts-wrap');
    var listEl = document.getElementById('auth-saved-accounts-list');
    if (!wrap || !listEl) return;
    var list = pbvcGetSavedAccounts();
    if (!list.length || authMode !== 'login') {
      wrap.classList.add('hidden');
      listEl.innerHTML = '';
      return;
    }
    wrap.classList.remove('hidden');
    listEl.innerHTML = list.map(function (acc, idx) {
      var shortLabel = acc.email.split('@')[0];
      return '<div class="flex items-center justify-between gap-2 card-2 rounded-xl px-2.5 py-2 border border-amber-500/25 hover:border-amber-400/60 transition">' +
        '<button type="button" onclick="window.pbvcSelectSavedAccount(' + idx + ')" class="flex-1 min-w-0 text-left flex items-center gap-2">' +
          '<span class="w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-black shrink-0" style="background: var(--gold-soft); color: var(--gold);">' + escapeHtml(shortLabel.charAt(0).toUpperCase()) + '</span>' +
          '<span class="min-w-0"><span class="block text-[11px] font-extrabold truncate">' + escapeHtml(acc.email) + '</span><span class="block text-[9.5px] muted">Toca para rellenar acceso guardado</span></span>' +
        '</button>' +
        '<button type="button" onclick="window.pbvcRemoveSavedAccount(' + idx + ', event)" title="Olvidar esta cuenta" class="muted hover:text-rose-400 text-xs px-1.5 py-1 rounded-lg shrink-0" aria-label="Olvidar cuenta">✕</button>' +
      '</div>';
    }).join('');
  }

  window.pbvcSelectSavedAccount = function (idx) {
    var list = pbvcGetSavedAccounts();
    var acc = list[idx];
    if (!acc) return;
    var emailEl = document.getElementById('auth-email-input');
    var passEl = document.getElementById('auth-pass-input');
    if (emailEl) emailEl.value = acc.email;
    if (passEl) passEl.value = pbvcDecodeCred(acc.p);
    var chk = document.getElementById('auth-remember-chk');
    if (chk) chk.checked = true;
    var btn = document.getElementById('auth-submit-btn');
    if (btn) btn.focus();
  };

  window.pbvcRemoveSavedAccount = function (idx, ev) {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    var list = pbvcGetSavedAccounts();
    list.splice(idx, 1);
    try { localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(list)); } catch (_) {}
    pbvcRenderSavedAccountsUI();
  };

  function clearAllUserPortfolioState() {
    var userKeys = [
      STORAGE_KEY,
      STATE_OWNER_KEY,
      'pbvc_active_wallet_v2',
      'pbvc_beta_cal_events_v2',
      'pbvc_fav_tickers_v2',
      'pbvc_beta_be_alerts_v2',
      'pbvc_duel_slots_v2',
      'pbvc_duel_mode_v2',
      'pbvc_duel_tickers_v2',
      'pbvc_ceiba_usage_v2'
    ];
    userKeys.forEach(function (k) { try { localStorage.removeItem(k); } catch (_) {} });
    currentState = null;
    currentSub = null;
    window.pbvcUserSub = null;
    window.state = null;
    if (typeof WALLETS !== 'undefined') {
      Object.keys(WALLETS).forEach(function (k) { delete WALLETS[k]; });
      WALLETS.PRINCIPAL = { isPrimary: true, usd: 0, bs: 0, costBs: 0, varPct: '0.00%', varUsd: '$0.00', positions: [], trades: [] };
    }
    if (typeof activeWallet !== 'undefined') activeWallet = 'PRINCIPAL';
    if (typeof REAL_HISTORY_TRADES !== 'undefined') REAL_HISTORY_TRADES.length = 0;
  }

  function clearAllAuthStorage() {
    try { localStorage.removeItem(SB_SESSION_KEY); } catch (_) {}
    try { sessionStorage.removeItem(SB_SESSION_KEY); } catch (_) {}
    clearAllUserPortfolioState();
    var toRm = [];
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && /^sb-.*-auth-token/i.test(k)) toRm.push(k);
    }
    toRm.forEach(function (k) { try { localStorage.removeItem(k); } catch (_) {} });
    var toRmS = [];
    for (var j = 0; j < sessionStorage.length; j++) {
      var sk = sessionStorage.key(j);
      if (sk && /^sb-.*-auth-token/i.test(sk)) toRmS.push(sk);
    }
    toRmS.forEach(function (k) { try { sessionStorage.removeItem(k); } catch (_) {} });
  }

  var currentSub = null;
  var PBVC_PRO_PLANS = {
    quarterly: { code: 'quarterly', label: 'Trimestral · 90 días', usdt: '1.50 USDT', days: 90 },
    semiannual: { code: 'semiannual', label: 'Semestral · 180 días', usdt: '2.70 USDT', days: 180 },
    annual: { code: 'annual', label: 'Anual · 365 días', usdt: '4.50 USDT', days: 365 }
  };
  var pbvcSelectedProPlan = 'quarterly';
  var PBVC_MERCHANT_WALLET = '0x9de518896327a7f98756731e8113768175148f6d';

  function pbvcIsSubActive(sub) {
    if (!sub || String(sub.plan || '').toLowerCase() !== 'pro') return false;
    if (!sub.pro_ends_at) return true;
    var ts = new Date(sub.pro_ends_at).getTime();
    return isFinite(ts) && ts > Date.now();
  }

  async function loadUserSubscription(user, token) {
    var cfg = getSbCfg();
    var uid = (user && user.id) ? user.id : null;
    if (!uid && token) {
      var c = decodeJwtPayload(token);
      if (c && c.sub) uid = c.sub;
    }
    if (!uid || !token) { currentSub = null; return null; }
    try {
      var res = await fetch(
        cfg.url + '/rest/v1/user_subscriptions?user_id=eq.' + encodeURIComponent(uid) + '&select=plan,pro_ends_at',
        { headers: { 'apikey': cfg.key, 'Authorization': 'Bearer ' + token } }
      );
      if (res.ok) {
        var rows = await res.json();
        currentSub = (Array.isArray(rows) && rows[0]) ? rows[0] : null;
        window.pbvcUserSub = currentSub;
        updateUserUi(currentUser, currentState);
        return currentSub;
      }
    } catch (_) {}
    return currentSub;
  }

  window.pbvcSelectProPlan = function (code) {
    var plan = PBVC_PRO_PLANS[code] || PBVC_PRO_PLANS.quarterly;
    pbvcSelectedProPlan = plan.code;
    ['quarterly', 'semiannual', 'annual'].forEach(function (k) {
      var el = document.getElementById('pro-plan-' + k);
      if (!el) return;
      el.style.borderColor = (k === plan.code) ? 'var(--gold)' : 'transparent';
    });
    var amtEl = document.getElementById('pro-selected-amount');
    if (amtEl) amtEl.textContent = plan.usdt;
    var lblEl = document.getElementById('pro-selected-label');
    if (lblEl) lblEl.textContent = plan.label;
  };

  window.pbvcCopyMerchantWallet = function () {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(PBVC_MERCHANT_WALLET);
      }
      if (typeof window.showToast === 'function') window.showToast('Wallet USDT (BEP-20) copiada al portapapeles');
    } catch (_) {
      if (typeof window.showToast === 'function') window.showToast('Copia manualmente: ' + PBVC_MERCHANT_WALLET);
    }
  };

  window.pbvcVerifyUsdtPayment = async function () {
    var input = document.getElementById('pro-txhash-input');
    var stBox = document.getElementById('pro-verify-status');
    var btn = document.getElementById('pro-verify-btn');
    var txHash = String(input && input.value || '').trim();

    var showSt = function (msg, isErr) {
      if (!stBox) return;
      stBox.classList.remove('hidden');
      stBox.className = 'rounded-lg p-2.5 text-[11px] font-bold ' + (isErr
        ? 'bg-rose-500/15 text-rose-400 border border-rose-500/35'
        : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/35');
      stBox.textContent = msg;
    };

    if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
      showSt('El TxHash debe comenzar por 0x y tener exactamente 66 caracteres (cópialo desde Binance o BSCScan).', true);
      return;
    }

    var sess = getStoredSession();
    var token = (sess && sess.access_token) || currentToken;
    if (!token) {
      showSt('Inicia sesión primero para vincular el pago a tu cuenta.', true);
      return;
    }

    var cfg = getSbCfg();
    if (btn) { btn.disabled = true; btn.textContent = 'Verificando en BSC...'; }
    showSt('Consultando transacción en BNB Smart Chain (BEP-20)...', false);

    try {
      var callVerify = function (tok) {
        return fetch(cfg.url + '/functions/v1/verify-usdt-bep20', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': cfg.key,
            'Authorization': 'Bearer ' + tok
          },
          body: JSON.stringify({ tx_hash: txHash, plan_code: pbvcSelectedProPlan })
        });
      };

      var res = await callVerify(token);
      if (res.status === 401) {
        var renewed = await pbvcRefreshAccessToken(cfg, sess);
        if (renewed && renewed.access_token) {
          token = renewed.access_token;
          res = await callVerify(token);
        }
      }
      var data = {};
      try { data = await res.json(); } catch (_) {}

      if (!res.ok || !data.ok) {
        showSt(data.error || ('No se pudo verificar el pago (HTTP ' + res.status + '). Verifica el plan y el TxHash.'), true);
        return;
      }

      currentSub = { plan: 'pro', pro_ends_at: data.pro_ends_at || null };
      window.pbvcUserSub = currentSub;
      updateUserUi(currentUser, currentState);
      if (input) input.value = '';
      var expTxt = data.pro_ends_at ? new Date(data.pro_ends_at).toLocaleDateString('es-VE') : '';
      showSt('✅ ¡Pago confirmado! Tu Plan PRO ha sido activado automáticamente' + (expTxt ? ' hasta el ' + expTxt + '.' : '.'), false);
      if (typeof window.showToast === 'function') window.showToast('👑 ¡Plan PRO activado con éxito!');
    } catch (_) {
      showSt('Error de red al verificar la transacción. Intenta de nuevo en unos segundos.', true);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '✅ Verificar Pago y Activar PRO'; }
    }
  };

  function updateUserUi(user, stateObj) {
    var email = (user && user.email) ? String(user.email) : '';
    var shortName = email ? email.split('@')[0] : 'Invitado';
    var isAdmin = email.toLowerCase() === 'dallarpedro@gmail.com';
    var isPro = isAdmin || pbvcIsSubActive(currentSub) || Boolean(
      (stateObj && (stateObj.isPro || stateObj.plan === 'pro' || stateObj.plan === 'vita' || stateObj.tier === 'pro')) ||
      (user && user.user_metadata && (user.user_metadata.is_pro || user.user_metadata.plan === 'pro'))
    );
    var proExpStr = (currentSub && currentSub.pro_ends_at && pbvcIsSubActive(currentSub))
      ? (' · hasta ' + new Date(currentSub.pro_ends_at).toLocaleDateString('es-VE'))
      : '';
    var planLabel = isPro ? 'PRO' : 'FREE';
    var acctUser = document.getElementById('acct-user-name');
    if (acctUser) acctUser.innerHTML = '<i data-lucide="cloud" class="w-3.5 h-3.5 shrink-0"></i> ' + escapeHtml(shortName);
    var sbUserEl = document.getElementById('sb-user-name');
    if (sbUserEl) sbUserEl.innerHTML = '<i data-lucide="cloud" class="w-3.5 h-3.5 shrink-0"></i> ' + escapeHtml(shortName);
    var acctPlan = document.getElementById('acct-plan-badge');
    if (acctPlan) {
      acctPlan.textContent = planLabel;
      acctPlan.className = isPro ? 'badge-pro' : 'badge-free';
    }
    var perfilUser = document.getElementById('perfil-user-name');
    if (perfilUser) perfilUser.textContent = email || shortName;
    var perfilPlan = document.getElementById('perfil-plan-badge');
    if (perfilPlan) perfilPlan.textContent = isPro ? ('PRO ACTIVO' + proExpStr) : 'FREE';
    var perfilStatus = document.getElementById('perfil-email-status');
    if (perfilStatus) {
      perfilStatus.textContent = email ? '✓ Activo' : 'Pendiente';
      perfilStatus.className = 'text-emerald-400';
    }
    var refCodeEl = document.getElementById('perfil-ref-code');
    var refLinkEl = document.getElementById('perfil-ref-link');
    if (refCodeEl && user && user.id) {
      var code = 'BVC-' + String(user.id).replace(/-/g, '').slice(0, 6).toUpperCase();
      refCodeEl.textContent = code;
      if (refLinkEl) refLinkEl.textContent = 'https://portafoliobvc.com/?ref=' + code;
    }
    if (window.lucide) lucide.createIcons();
  }

  function recomputeHoldingsSafe(trades) {
    var sorted = (Array.isArray(trades) ? trades.slice() : []).sort(function (a, b) {
      return String(a.date || a.Fecha || '').localeCompare(String(b.date || b.Fecha || ''));
    });
    var map = {};
    sorted.forEach(function (t) {
      var tk = String(t.ticker || t.Ticker || '').toUpperCase().trim();
      if (!tk) return;
      if (!map[tk]) map[tk] = { qty: 0, costBs: 0, avgBs: 0 };
      var type = String(t.type || t.Tipo || 'BUY').toUpperCase().trim();
      var qty = Number(t.shares || t.qty || t.Titulos || 0);
      var px = Number(t.price || t.priceBs || t.Precio_Bs || 0);
      var fee = Number(t.fee || 0);
      if (!fee) fee = Number(t.feeComision || 0) + Number(t.feeIva || 0) + Number(t.feeReg || 0);
      var total = Number(t.totalBs || t.Total_Bs || 0);

      if (type === 'BUY' || type === 'COMPRA') {
        var cost = total > 0 ? total : (qty * px + (fee > 0 ? fee : qty * px * MERCOSUR_ENTRY_FEE));
        map[tk].qty += qty;
        map[tk].costBs += cost;
      } else if (type === 'SELL' || type === 'VENTA') {
        if (map[tk].qty > 0 && qty > 0) {
          var sellQty = Math.min(qty, map[tk].qty);
          var avg = map[tk].costBs / map[tk].qty;
          map[tk].qty -= sellQty;
          map[tk].costBs = Math.max(0, map[tk].costBs - sellQty * avg);
        }
      } else if (type === 'STOCK_DIV' || type === 'DIV_ACCIONES' || type === 'BONUS') {
        map[tk].qty += qty;
      } else if (type === 'REVERSE_SPLIT' || type === 'CONTRASPLIT' || type === 'SPLIT_INVERSO') {
        var ratio = Number(t.ratio || px || qty || 0);
        if (ratio > 1 && map[tk].qty > 0) {
          map[tk].qty = map[tk].qty / ratio;
        } else if (qty > 0 && map[tk].qty > 0 && qty < map[tk].qty) {
          map[tk].qty = qty;
        }
      } else if (type === 'SPLIT') {
        var sRatio = Number(t.ratio || px || qty || 2);
        if (sRatio > 0 && map[tk].qty > 0) map[tk].qty *= sRatio;
      }
      map[tk].avgBs = map[tk].qty > 0 ? map[tk].costBs / map[tk].qty : 0;
    });
    return map;
  }

  function normalizeHoldingsContainer(hRaw) {
    var map = {};
    if (!hRaw) return map;
    if (Array.isArray(hRaw)) {
      hRaw.forEach(function (h) {
        if (!h) return;
        var tk = String(h.ticker || h.symbol || '').toUpperCase().trim();
        if (!tk) return;
        var qty = Number(h.shares || h.qty || 0);
        var avg = Number(h.avgCostBs || h.avgCost || h.avgBs || h.buyPrice || 0);
        var costBs = Number(h.totalCostBs || h.costBs || (qty * avg) || 0);
        map[tk] = { qty: qty, costBs: costBs, avgBs: qty > 0 ? costBs / qty : avg, currentPriceBs: Number(h.currentPriceBs || h.priceBs || h.price || 0) };
      });
    } else if (typeof hRaw === 'object') {
      Object.keys(hRaw).forEach(function (tk) {
        var h = hRaw[tk];
        if (!h || typeof h !== 'object') return;
        var qty = Number(h.shares || h.qty || 0);
        var avg = Number(h.avgCostBs || h.avgCost || h.avgBs || h.buyPrice || 0);
        var costBs = Number(h.totalCostBs || h.costBs || (qty * avg) || 0);
        map[String(tk).toUpperCase()] = { qty: qty, costBs: costBs, avgBs: qty > 0 ? costBs / qty : avg, currentPriceBs: Number(h.currentPriceBs || h.priceBs || h.price || 0) };
      });
    }
    return map;
  }

  function renderHistoryOrders(trades, fxRate) {
    var tbody = document.getElementById('history-orders-body');
    var commBadge = document.getElementById('history-commissions-badge');
    if (!tbody) return;
    var list = Array.isArray(trades) ? trades.slice() : [];
    list.sort(function (a, b) {
      return String(b.date || b.Fecha || '').localeCompare(String(a.date || a.Fecha || ''));
    });

    var totalFeeBs = 0;
    list.forEach(function (t) {
      var f = Number(t.fee || 0);
      if (!f) f = Number(t.feeComision || 0) + Number(t.feeIva || 0) + Number(t.feeReg || 0);
      if (isFinite(f) && f > 0) totalFeeBs += f;
    });
    if (commBadge) {
      var feeUsd = fxRate > 0 ? totalFeeBs / fxRate : 0;
      commBadge.textContent = 'Bs. ' + totalFeeBs.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
        ' (~$' + feeUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ')';
    }

    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="px-2 py-3 text-center muted">Sin operaciones registradas en esta cartera.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(function (t, idx) {
      var dtPacto = String(t.tradeDate || t.date || t.Fecha || '—').slice(0, 10);
      var dtLiq = String(t.settleDate || '').slice(0, 10);
      var dt = escapeHtml(dtPacto) + (dtLiq && dtLiq !== dtPacto ? '<div class="text-[9px] muted">Liq. ' + escapeHtml(dtLiq) + '</div>' : '');
      var rawType = String(t.type || t.Tipo || 'BUY').toUpperCase();
      var badgeCls = 'badge-free';
      var typeLabel = rawType;
      if (rawType === 'BUY' || rawType === 'COMPRA') { typeLabel = 'COMPRA'; badgeCls = 'badge-free'; }
      else if (rawType === 'SELL' || rawType === 'VENTA') { typeLabel = 'VENTA'; badgeCls = 'rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-black text-rose-400'; }
      else if (rawType === 'STOCK_DIV' || rawType === 'DIV_ACCIONES') { typeLabel = 'DIV. ACC'; badgeCls = 'rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-black text-emerald-400'; }
      else if (rawType === 'REVERSE_SPLIT' || rawType === 'SPLIT') { typeLabel = rawType === 'SPLIT' ? 'SPLIT' : 'REV. SPLIT'; badgeCls = 'badge-pro'; }
      var tk = escapeHtml(String(t.ticker || t.Ticker || '').toUpperCase());
      var isSplitHist = (rawType === 'REVERSE_SPLIT' || rawType === 'SPLIT' || rawType === 'CONTRASPLIT' || rawType === 'SPLIT_INVERSO');
      var qty = Number(t.shares || t.qty || t.Titulos || 0);
      var px = Number(t.price || t.priceBs || t.Precio_Bs || 0);
      var splitF = isSplitHist ? Number(t.ratio || px || qty || 1) : 0;
      if (isSplitHist) { qty = splitF; px = 0; }
      var totBs = isSplitHist ? 0 : Number(t.totalBs || t.Total_Bs || (qty * px) || 0);
      var totUsd = isSplitHist ? 0 : Number(t.totalUsd || 0);
      if (!isSplitHist && !totUsd && totBs > 0 && fxRate > 0) totUsd = totBs / fxRate;
      return '<tr>' +
        '<td class="px-2 py-1.5 whitespace-nowrap">' + dt + '</td>' +
        '<td class="px-2 py-1.5"><span class="' + badgeCls + '">' + typeLabel + '</span></td>' +
        '<td class="px-2 py-1.5 font-bold">' + tk + '</td>' +
        '<td class="px-2 py-1.5 text-right sensitive">' + qty.toLocaleString('es-VE', { maximumFractionDigits: 4 }) + '</td>' +
        '<td class="px-2 py-1.5 text-right sensitive">' + px.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</td>' +
        '<td class="px-2 py-1.5 text-right sensitive font-bold">$' + totUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</td>' +
        '<td class="px-2 py-1.5 text-right"><button type="button" onclick="window.pbvcDeleteTradeRow(' + idx + ')" class="text-rose-400 font-bold hover:underline">Borrar</button></td>' +
        '</tr>';
    }).join('');
  }

  function extractPortfoliosFromState(stateObj) {
    if (!stateObj || typeof stateObj !== 'object') return [];
    var list = [];
    if (Array.isArray(stateObj.portfolios) && stateObj.portfolios.length) {
      stateObj.portfolios.forEach(function (p, idx) {
        if (!p || typeof p !== 'object') return;
        var pTrades = Array.isArray(p.trades) ? p.trades : [];
        var pHold = p.holdings || null;
        if (!pTrades.length && idx === 0 && Array.isArray(stateObj.trades) && stateObj.trades.length) pTrades = stateObj.trades;
        if (!pHold && p.holdings !== null && !pTrades.length && idx === 0 && stateObj.holdings) pHold = stateObj.holdings;
        list.push({ id: p.id || ('p-' + idx), name: p.name || ('CARTERA ' + (idx + 1)), trades: pTrades, holdings: pHold });
      });
    } else if (stateObj.portfolios && typeof stateObj.portfolios === 'object') {
      Object.keys(stateObj.portfolios).forEach(function (k, idx) {
        var p = stateObj.portfolios[k];
        if (!p || typeof p !== 'object') return;
        list.push({ id: p.id || k, name: p.name || k, trades: Array.isArray(p.trades) ? p.trades : [], holdings: p.holdings || null });
      });
    }
    if (!list.length && (Array.isArray(stateObj.trades) || stateObj.holdings)) {
      list.push({ id: 'default', name: stateObj.activePortfolioName || 'PRINCIPAL', trades: Array.isArray(stateObj.trades) ? stateObj.trades : [], holdings: stateObj.holdings || null });
    }
    return list;
  }

  function hydrateWalletsFromState(stateObj) {
    if (!stateObj || typeof WALLETS === 'undefined') return;
    currentState = stateObj;
    window.state = stateObj;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(stateObj)); if (currentUser && currentUser.id) localStorage.setItem(STATE_OWNER_KEY, String(currentUser.id)); } catch (_) {}
    if (typeof window.pbvcApplyCloudDuels === 'function') {
      window.pbvcApplyCloudDuels(stateObj);
    }
    if (Array.isArray(stateObj.calendarEventsV2)) {
      try { localStorage.setItem('pbvc_beta_cal_events_v2', JSON.stringify(stateObj.calendarEventsV2)); } catch (_) {}
      if (typeof window.renderInteractiveCalendar === 'function') {
        try { window.renderInteractiveCalendar(); } catch (_) {}
      }
    }
    if (Array.isArray(stateObj.favTickersV2)) {
      try { localStorage.setItem('pbvc_fav_tickers_v2', JSON.stringify(stateObj.favTickersV2)); } catch (_) {}
      var favCnt = document.getElementById('mkt-fav-count');
      if (favCnt) favCnt.textContent = stateObj.favTickersV2.length;
    }
    if (stateObj.beAlertsV2 && typeof stateObj.beAlertsV2 === 'object') {
      try { localStorage.setItem('pbvc_beta_be_alerts_v2', JSON.stringify(stateObj.beAlertsV2)); } catch (_) {}
    }

    Object.keys(WALLETS).forEach(function (k) { delete WALLETS[k]; });
    var portfolios = extractPortfoliosFromState(stateObj);
    var fxRate = window.pbvcGetLiveFxRate('parallel');
    var firstWalletName = null;
    var activeTrades = [];

    if (!portfolios.length) {
      WALLETS.PRINCIPAL = { isPrimary: true, usd: 0, bs: 0, costBs: 0, varPct: '0.00%', varUsd: '$0.00', positions: [], trades: [] };
      firstWalletName = 'PRINCIPAL';
    } else {
      portfolios.forEach(function (p, idx) {
        var wName = String(p.name || p.id || ('CARTERA ' + (idx + 1))).toUpperCase().trim();
        if (!firstWalletName) { firstWalletName = wName; activeTrades = Array.isArray(p.trades) ? p.trades : []; }
        var trades = Array.isArray(p.trades) ? p.trades : [];
        var holdingsMap = normalizeHoldingsContainer(p.holdings);
        if (!Object.keys(holdingsMap).length && trades.length) {
          holdingsMap = recomputeHoldingsSafe(trades);
        } else if (trades.length && Object.keys(holdingsMap).length) {
          var fallbackMap = recomputeHoldingsSafe(trades);
          Object.keys(holdingsMap).forEach(function (tk) {
            if ((!holdingsMap[tk].costBs || holdingsMap[tk].costBs <= 0) && fallbackMap[tk]) {
              holdingsMap[tk].costBs = fallbackMap[tk].costBs;
              holdingsMap[tk].avgBs = fallbackMap[tk].avgBs;
            }
          });
        }

        var positions = [];
        var totalBs = 0;
        var totalCostBs = 0;
        Object.keys(holdingsMap).forEach(function (tk) {
          var h = holdingsMap[tk];
          var qty = Number(h.qty || 0);
          if (qty <= 0.0001) return;
          var costBs = Number(h.costBs || 0);
          var avgBs = qty > 0 && costBs > 0 ? (costBs / qty) : Number(h.avgBs || 0);
          var liveRow = livePricesByTk[tk.toUpperCase()];
          var liveBs = (liveRow && Number(liveRow.price_bs) > 0)
            ? Number(liveRow.price_bs)
            : (h.currentPriceBs > 0 ? h.currentPriceBs : avgBs);
          var valBs = qty * liveBs;
          var chgPct = avgBs > 0 ? ((liveBs - avgBs) / avgBs) * 100 : 0;
          positions.push({
            ticker: tk.toUpperCase(),
            qty: Number(qty.toFixed(4)),
            avgBs: Number(avgBs.toFixed(2)),
            costBs: Number(costBs.toFixed(2)),
            liveBs: Number(liveBs.toFixed(2)),
            usd: fxRate > 0 ? Number((valBs / fxRate).toFixed(2)) : 0,
            chg: (chgPct >= 0 ? '+' : '') + chgPct.toFixed(1) + '%'
          });
          totalBs += valBs;
          totalCostBs += costBs;
        });

        var varPct = totalCostBs > 0 ? ((totalBs - totalCostBs) / totalCostBs) * 100 : 0;
        var varUsd = fxRate > 0 ? (totalBs - totalCostBs) / fxRate : 0;
        WALLETS[wName] = {
          id: p.id || wName,
          isPrimary: idx === 0,
          proOnly: idx > 0,
          usd: fxRate > 0 ? Number((totalBs / fxRate).toFixed(2)) : 0,
          bs: Number(totalBs.toFixed(2)),
          costBs: Number(totalCostBs.toFixed(2)),
          varPct: (varPct >= 0 ? '+' : '') + varPct.toFixed(2) + '%',
          varUsd: (varUsd >= 0 ? '+$' : '-$') + Math.abs(varUsd).toFixed(2),
          positions: positions,
          trades: trades
        };
      });
    }

    var savedActiveW = '';
    try { savedActiveW = String(localStorage.getItem('pbvc_active_wallet_v2') || '').toUpperCase().trim(); } catch (_) {}
    var chosenWallet = (savedActiveW && WALLETS[savedActiveW]) ? savedActiveW : (firstWalletName || 'PRINCIPAL');
    if (typeof activeWallet !== 'undefined') activeWallet = chosenWallet;
    activeTrades = (WALLETS[chosenWallet] && Array.isArray(WALLETS[chosenWallet].trades)) ? WALLETS[chosenWallet].trades : [];
    if (typeof REAL_HISTORY_TRADES !== 'undefined') {
      REAL_HISTORY_TRADES.length = 0;
      activeTrades.forEach(function (t) { REAL_HISTORY_TRADES.push(t); });
    }

    var countEl = document.getElementById('perfil-wallet-count');
    if (countEl) {
      var n = Object.keys(WALLETS).length;
      countEl.textContent = n + (n === 1 ? ' cartera' : ' carteras');
    }

    window.pbvcActiveVsSessions = {
      vs1: stateObj.vsSession || null,
      vs2: stateObj.vs2Session || null,
      multi: Array.isArray(stateObj.vsMultiItems) ? stateObj.vsMultiItems : []
    };

    try { renderHistoryOrders(activeTrades, fxRate); } catch (e) { console.warn('[PBVC] renderHistoryOrders:', e); }
    if (typeof charts !== 'undefined') { ['dist','contrast','lines3'].forEach(function(k){ if(charts[k]){ try{charts[k].destroy();}catch(_){} charts[k]=null; } }); }
    if (typeof window.renderWallets === 'function') { try { window.renderWallets(); } catch (e) { console.warn('[PBVC] renderWallets:', e); } }
    if (typeof initChartsFor === 'function') { try { initChartsFor('resumen'); } catch (e) { console.warn('[PBVC] initChartsFor:', e); } }
    if (typeof window.pbvcRebuildResumenCharts === 'function') { try { window.pbvcRebuildResumenCharts(); } catch (e) { console.warn('[PBVC] pbvcRebuildResumenCharts:', e); } }
    if (typeof window.renderBreakevenCard === 'function') { try { window.renderBreakevenCard(); } catch (e) { console.warn('[PBVC] renderBreakevenCard:', e); } }
    if (typeof window.updateGoalSim === 'function') { try { window.updateGoalSim(); } catch (e) { console.warn('[PBVC] updateGoalSim:', e); } }
    try { updateUserUi(currentUser, stateObj); } catch (e) { console.warn('[PBVC] updateUserUi:', e); }
  }

  var _origSelectWallet = window.selectWallet;
  if (typeof _origSelectWallet === 'function') {
    window.selectWallet = function (n) {
      _origSelectWallet(n);
      var w = (typeof WALLETS !== 'undefined') ? WALLETS[n] : null;
      renderHistoryOrders((w && Array.isArray(w.trades)) ? w.trades : [], window.pbvcGetLiveFxRate('parallel'));
      if (typeof window.pbvcRebuildResumenCharts === 'function') { try { window.pbvcRebuildResumenCharts(); } catch (_) {} }
      if (typeof window.renderBreakevenCard === 'function') { try { window.renderBreakevenCard(); } catch (_) {} }
      if (typeof window.updateGoalSim === 'function') { try { window.updateGoalSim(); } catch (_) {} }
      if (typeof window.renderInteractiveCalendar === 'function') { try { window.renderInteractiveCalendar(); } catch (_) {} }
    };
  }

  async function loadUserPortfolioFromCloud(user, token) {
    var cfg = getSbCfg();
    var userId = (user && user.id) ? user.id : null;
    if (!userId && token) {
      var claims = decodeJwtPayload(token);
      if (claims && claims.sub) userId = claims.sub;
    }
    if (userId && token) {
      try {
        var doGet = function (tok) {
          return fetch(
            cfg.url + '/rest/v1/portfolios?user_id=eq.' + encodeURIComponent(userId) + '&select=data',
            { headers: { 'apikey': cfg.key, 'Authorization': 'Bearer ' + tok } }
          );
        };
        var res = await doGet(token);
        if (res.status === 401) {
          var sess0 = getStoredSession();
          var renewed0 = await pbvcRefreshAccessToken(cfg, sess0);
          if (renewed0 && renewed0.access_token) {
            token = renewed0.access_token;
            res = await doGet(token);
          }
        }
        if (res.ok) {
          var rows = await res.json();
          if (Array.isArray(rows) && rows[0] && rows[0].data) {
            try { localStorage.setItem(STATE_OWNER_KEY, String(userId)); } catch (_) {}
            hydrateWalletsFromState(rows[0].data);
            return true;
          }
          // Usuario nuevo o sin cartera guardada en la nube: SIEMPRE iniciar con cartera vacía
          clearAllUserPortfolioState();
          try { localStorage.setItem(STATE_OWNER_KEY, String(userId)); } catch (_) {}
          hydrateWalletsFromState({
            portfolios: [{ id: 'principal', name: 'PRINCIPAL', trades: [], holdings: null }],
            macro: {},
            calendarEventsV2: [],
            favTickersV2: [],
            beAlertsV2: {}
          });
          return true;
        }
      } catch (_) {}
    }
    // Solo usar caché local si hubo fallo de red Y pertenece exactamente a este mismo userId
    try {
      var ownerUid = String(localStorage.getItem(STATE_OWNER_KEY) || '');
      var localRaw = (userId && ownerUid === String(userId)) ? localStorage.getItem(STORAGE_KEY) : null;
      if (localRaw) {
        hydrateWalletsFromState(JSON.parse(localRaw));
        return true;
      }
    } catch (_) {}
    clearAllUserPortfolioState();
    if (userId) { try { localStorage.setItem(STATE_OWNER_KEY, String(userId)); } catch (_) {} }
    hydrateWalletsFromState({
      portfolios: [{ id: 'principal', name: 'PRINCIPAL', trades: [], holdings: null }],
      macro: {},
      calendarEventsV2: [],
      favTickersV2: [],
      beAlertsV2: {}
    });
    return false;
  }

  async function fetchLiveMarketAndNews() {
    var cfg = getSbCfg();
    var headers = { 'apikey': cfg.key, 'Authorization': 'Bearer ' + cfg.key };
    try {
      var results = await Promise.all([
        fetch(cfg.url + '/rest/v1/market_prices?select=ticker,price_bs,ibc,change_pct,volume_bs,volume_shares,bid_price,bid_vol,ask_price,ask_vol,sma20,history_20', { headers: headers }),
        fetch(cfg.url + '/rest/v1/bvc_news?select=title,summary,url,published_at&order=published_at.desc&limit=500', { headers: headers })
      ]);
      if (results[0] && results[0].ok) {
        var rows = await results[0].json();
        if (Array.isArray(rows) && rows.length) {
          livePricesByTk = {};
          rows.forEach(function (r) {
            var tk = String(r.ticker || '').toUpperCase();
            if (tk) livePricesByTk[tk] = r;
          });
          if (typeof MARKET_STOCKS !== 'undefined') {
            MARKET_STOCKS.length = 0;
            rows.forEach(function (r) {
              var px = Number(r.price_bs || 0);
              if (!isFinite(px) || px <= 0) return;
              var chgNum = Number(r.change_pct || 0);
              MARKET_STOCKS.push({
                tk: String(r.ticker || '').toUpperCase(),
                name: r.name || r.ticker || '',
                sector: r.sector || 'BVC',
                px: px,
                chg: (chgNum >= 0 ? '+' : '') + chgNum.toFixed(2) + '%',
                vol: 'Bs. ' + Math.round(Number(r.volume_bs || 0)).toLocaleString('es-VE'),
                sma: Number(r.sma20 || px)
              });
            });
          }
          if (window.PBVC_LIVE_BY_TK) {
            Object.keys(livePricesByTk).forEach(function (tk) { window.PBVC_LIVE_BY_TK[tk] = livePricesByTk[tk]; });
          }
          if (currentState) hydrateWalletsFromState(currentState);
          if (typeof window.renderPublicMarket === 'function') window.renderPublicMarket();
          if (typeof window.renderFullSectorTreemap === 'function') window.renderFullSectorTreemap();
          if (typeof window.renderFullMarketCards === 'function') window.renderFullMarketCards();
          if (typeof window.pbvcSyncOrderLivePrice === 'function') window.pbvcSyncOrderLivePrice(false);
          if (typeof window.pbvcRenderTop5Market === 'function') window.pbvcRenderTop5Market();
        }
      }
      if (results[1] && results[1].ok) {
        var nrows = await results[1].json();
        if (Array.isArray(nrows) && nrows.length) { window.PBVC_REAL_NEWS = nrows; if (typeof window.pbvcSyncNewsMonthSelect === 'function') window.pbvcSyncNewsMonthSelect(); if (typeof window.renderNews === 'function') window.renderNews(); }
        if (Array.isArray(nrows) && nrows.length) {
          liveNewsArchive = nrows;
          if (typeof NEWS !== 'undefined') {
            NEWS.length = 0;
            nrows.slice(0, 15).forEach(function (n) {
              var dt = n.published_at ? new Date(n.published_at).toLocaleDateString('es-VE', { day: '2-digit', month: 'short' }) : 'Reciente';
              NEWS.push({ ticker: 'BVC', date: dt, title: n.title || '', url: n.url || '' });
            });
            if (typeof window.renderNews === 'function') window.renderNews();
          }
        }
      }
    } catch (_) {}
  }

  function pbvcCaptureUrlRefCode() {
    var PENDING_REF_KEY = 'bvc_pending_ref_v1';
    try {
      var params = new URLSearchParams(window.location.search);
      var ref = (params.get('ref') || '').trim().toUpperCase();
      if (ref && /^[A-Z0-9_-]{4,18}$/i.test(ref)) {
        localStorage.setItem(PENDING_REF_KEY, ref);
      }
      var saved = (localStorage.getItem(PENDING_REF_KEY) || '').trim().toUpperCase();
      var inp = document.getElementById('auth-signup-ref');
      if (inp && saved && !inp.value) inp.value = saved;
    } catch (_) {}
  }
  pbvcCaptureUrlRefCode();

  window.openAuthPreviewModal = function (mode) {
    authMode = (mode === 'signup') ? 'signup' : 'login';
    var m = document.getElementById('auth-preview-modal');
    var t = document.getElementById('auth-modal-title');
    var n = document.getElementById('auth-verify-note');
    var refWrap = document.getElementById('auth-ref-wrap');
    var btn = document.getElementById('auth-submit-btn');
    var tLogin = document.getElementById('auth-tab-login');
    var tSign = document.getElementById('auth-tab-signup');
    setAuthMsg('', false);
    if (authMode === 'signup') {
      if (t) t.textContent = 'Crear Cuenta Gratis en PORTAFOLIO.BVC';
      if (n) n.classList.remove('hidden');
      if (refWrap) refWrap.classList.remove('hidden');
      pbvcCaptureUrlRefCode();
      if (btn) btn.textContent = 'Registrarme Gratis';
      if (tSign) { tSign.style.background = 'var(--gold)'; tSign.style.color = '#0E1F38'; tSign.classList.remove('muted'); }
      if (tLogin) { tLogin.style.background = 'transparent'; tLogin.style.color = ''; tLogin.classList.add('muted'); }
    } else {
      if (t) t.textContent = 'Iniciar Sesión en PORTAFOLIO.BVC';
      if (n) n.classList.add('hidden');
      if (refWrap) refWrap.classList.add('hidden');
      if (btn) btn.textContent = 'Entrar a mi Portafolio';
      if (tLogin) { tLogin.style.background = 'var(--gold)'; tLogin.style.color = '#0E1F38'; tLogin.classList.remove('muted'); }
      if (tSign) { tSign.style.background = 'transparent'; tSign.style.color = ''; tSign.classList.add('muted'); }
    }
    var remWrap = document.getElementById('auth-remember-wrap');
    if (remWrap) remWrap.classList.toggle('hidden', authMode !== 'login');
    pbvcRenderSavedAccountsUI();
    if (authMode === 'login') {
      var savedList = pbvcGetSavedAccounts();
      var emIn = document.getElementById('auth-email-input');
      var pwIn = document.getElementById('auth-pass-input');
      if (savedList.length && emIn && !emIn.value.trim()) {
        emIn.value = savedList[0].email;
        if (pwIn) pwIn.value = pbvcDecodeCred(savedList[0].p);
      }
    }
    if (m) m.classList.remove('hidden');
  };

  function pbvcTranslateAuthError(rawMsg) {
    var m = String(rawMsg || '').trim();
    var low = m.toLowerCase();
    if (low.indexOf('email not confirmed') !== -1) {
      return { code: 'not_confirmed', text: 'Tu correo aún no aparece confirmado. Revisa tu bandeja (o Spam) buscando hola@portafoliobvc.com.' };
    }
    if (low.indexOf('invalid login credentials') !== -1) {
      return { code: 'invalid_creds', text: 'Correo o contraseña incorrectos.' };
    }
    if (low.indexOf('user already registered') !== -1 || low.indexOf('already been registered') !== -1) {
      return { code: 'exists', text: 'Este correo ya tiene una cuenta registrada. Cambia a "Iniciar Sesión" o recupera tu clave.' };
    }
    if (low.indexOf('password should be at least') !== -1) {
      return { code: 'weak_pass', text: 'La contraseña debe tener al menos 6 caracteres.' };
    }
    if (low.indexOf('rate limit') !== -1 || low.indexOf('too many requests') !== -1) {
      return { code: 'rate_limit', text: 'Demasiados intentos seguidos. Espera un minuto y vuelve a intentarlo.' };
    }
    return { code: 'other', text: m || 'No se pudo completar la operación.' };
  }

  window.pbvcResendConfirmEmail = async function (emailArg) {
    var email = String(emailArg || document.getElementById('auth-email-input')?.value || '').trim();
    if (!email) { setAuthMsg('Escribe tu correo arriba para reenviar la confirmación.', true); return; }
    var sb = ensureSbClient();
    if (!sb || !sb.auth || typeof sb.auth.resend !== 'function') {
      setAuthMsg('No se pudo conectar con el servicio de confirmación.', true);
      return;
    }
    setAuthMsg('Reenviando enlace de confirmación a ' + email + '...', false);
    try {
      var r = await sb.auth.resend({
        type: 'signup',
        email: email,
        options: { emailRedirectTo: window.location.origin }
      });
      if (r.error) {
        var tr = pbvcTranslateAuthError(r.error.message);
        setAuthMsg(tr.text, true);
      } else {
        setAuthMsg('✅ Enlace reenviado a ' + email + ' desde hola@portafoliobvc.com. Ábrelo para activar tu cuenta.', false);
      }
    } catch (_) {
      setAuthMsg('Error de red al reenviar el correo de confirmación.', true);
    }
  };

  window.finishAuthPreview = async function () {
    var email = (document.getElementById('auth-email-input')?.value || '').trim();
    var password = (document.getElementById('auth-pass-input')?.value || '');
    var btn = document.getElementById('auth-submit-btn');
    if (!email || !password) { setAuthMsg('Ingresa tu correo y contraseña.', true); return; }
    var sb = ensureSbClient();
    if (!sb) { setAuthMsg('No se pudo conectar al servidor de autenticación.', true); return; }
    if (btn) { btn.disabled = true; btn.textContent = 'Conectando...'; }
    setAuthMsg('', false);
    try {
      if (authMode === 'signup') {
        if (window.validateSignupEmail) {
          var vRes = window.validateSignupEmail(email);
          if (vRes && vRes.ok === false) { setAuthMsg(vRes.reason || 'Usa un correo electrónico válido.', true); return; }
        }
        var refCode = (document.getElementById('auth-signup-ref')?.value || '').trim().toUpperCase();
        if (refCode) {
          try { localStorage.setItem('bvc_pending_ref_v1', refCode); } catch (_) {}
        }
        var su = await sb.auth.signUp({
          email: email,
          password: password,
          options: refCode ? { data: { referred_by: refCode } } : undefined
        });
        if (su.error) {
          var suTr = pbvcTranslateAuthError(su.error.message);
          setAuthMsg(suTr.text, true);
          return;
        }
        // Supabase Auth devuelve identities: [] cuando el correo YA existe (anti-enumeración)
        if (su.data && su.data.user && Array.isArray(su.data.user.identities) && su.data.user.identities.length === 0) {
          setAuthMsg('Este correo ya está registrado en PORTAFOLIO.BVC. Cambia a "Iniciar Sesión" o usa "¿Olvidaste tu contraseña?".', true);
          return;
        }
        if (su.data && su.data.session && su.data.session.access_token) {
          clearAllUserPortfolioState();
          currentUser = su.data.user || null;
          currentToken = su.data.session.access_token;
          try {
            localStorage.setItem(SB_SESSION_KEY, JSON.stringify({
              user: su.data.user,
              access_token: su.data.session.access_token,
              refresh_token: su.data.session.refresh_token || ''
            }));
          } catch (_) {}
          await Promise.all([loadUserReferrals(currentUser, currentToken), loadUserSubscription(currentUser, currentToken)]);
        }
        setAuthMsg('¡Cuenta creada! Revisa tu correo desde hola@portafoliobvc.com para confirmar tu acceso.', false);
      } else {
        var si = await sb.auth.signInWithPassword({ email: email, password: password });
        if (si.error || !si.data || !si.data.session) {
          var siTr = pbvcTranslateAuthError(si.error && si.error.message);
          setAuthMsg(siTr.text, true);
          if (siTr.code === 'not_confirmed') {
            var msgBox = document.getElementById('auth-inline-msg');
            if (msgBox) {
              msgBox.innerHTML = '<div>' + escapeHtml(siTr.text) + '</div>' +
                '<button type="button" onclick="window.pbvcResendConfirmEmail()" class="mt-2 w-full rounded-lg py-1.5 px-2.5 text-[11px] font-black border border-amber-400/60 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 transition">Reenviar correo de confirmación</button>';
            }
          }
          return;
        }
        var prevOwnerUid = '';
        try { prevOwnerUid = String(localStorage.getItem(STATE_OWNER_KEY) || ''); } catch (_) {}
        var nextUid = (si.data.user && si.data.user.id) ? String(si.data.user.id) : '';
        if (!prevOwnerUid || (nextUid && prevOwnerUid !== nextUid)) {
          clearAllUserPortfolioState();
        }
        var remChk = document.getElementById('auth-remember-chk');
        if (remChk && remChk.checked) {
          pbvcRememberAccount(email, password);
        }
        currentUser = si.data.user;
        currentToken = si.data.session.access_token;
        try {
          localStorage.setItem(SB_SESSION_KEY, JSON.stringify({
            user: si.data.user,
            access_token: si.data.session.access_token,
            refresh_token: si.data.session.refresh_token
          }));
        } catch (_) {}
        document.getElementById('auth-preview-modal')?.classList.add('hidden');
        document.getElementById('public-landing-shell')?.classList.add('hidden');
        document.getElementById('app-logged-shell')?.classList.remove('hidden');
        document.getElementById('ceiba-fab-wrap')?.classList.remove('hidden');
        updateUserUi(currentUser, null);
        await Promise.all([fetchLiveDollarRates(), fetchLiveMarketAndNews()]);
    setInterval(fetchLiveMarketAndNews, 15 * 60 * 1000);
        await loadUserPortfolioFromCloud(currentUser, currentToken);
      await Promise.all([loadUserReferrals(currentUser, currentToken), loadUserSubscription(currentUser, currentToken)]);
        if (typeof window.pbvcSyncDevicePush === 'function') window.pbvcSyncDevicePush(false);
        if (typeof window.showToast === 'function') window.showToast('Sesión iniciada: ' + (currentUser.email || ''));
      }
    } catch (_) {
      setAuthMsg('Error de red. Intenta de nuevo en unos segundos.', true);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = authMode === 'signup' ? 'Registrarme Gratis' : 'Entrar a mi Portafolio'; }
    }
  };

  window.pbvcResetPassword = async function () {
    var email = (document.getElementById('auth-email-input')?.value || '').trim();
    if (!email) { setAuthMsg('Escribe tu correo arriba para enviar el enlace de recuperación.', true); return; }
    var sb = ensureSbClient();
    if (!sb) return;
    try {
      var r = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
      if (r.error) setAuthMsg(r.error.message || 'No se pudo enviar el enlace.', true);
      else setAuthMsg('Te enviamos un enlace para restablecer tu contraseña.', false);
    } catch (_) { setAuthMsg('Error de red al solicitar recuperación.', true); }
  };

  window.pbvcSignOut = async function () {
    try {
      var sb = ensureSbClient();
      if (sb && sb.auth && sb.auth.signOut) await sb.auth.signOut();
    } catch (_) {}
    clearAllAuthStorage();
    currentUser = null;
    currentToken = null;
    currentState = null;
    document.getElementById('acct-menu')?.classList.add('hidden');
    document.getElementById('wallet-menu')?.classList.add('hidden');
    if (typeof window.toggleCeibaGlobe === 'function') { try { window.toggleCeibaGlobe(false); } catch (_) {} }
    if (typeof window.pbvcResetCeibaChat === 'function') { try { window.pbvcResetCeibaChat(); } catch (_) {} }
    document.getElementById('ceiba-panel')?.classList.add('hidden');
    document.getElementById('ceiba-fab-wrap')?.classList.add('hidden');
    document.getElementById('pbvc-ceiba-drawer')?.classList.remove('is-open');
    document.getElementById('public-landing-shell')?.classList.remove('hidden');
    document.getElementById('app-logged-shell')?.classList.add('hidden');
    // Limpiar también el DOM oculto y gráficas para que no quede rastro visual de la cartera anterior
    if (typeof charts !== 'undefined') {
      ['dist', 'contrast', 'lines3'].forEach(function (k) {
        if (charts[k]) { try { charts[k].destroy(); } catch (_) {} charts[k] = null; }
      });
    }
    try { renderHistoryOrders([], 1); } catch (_) {}
    if (typeof window.renderWallets === 'function') { try { window.renderWallets(); } catch (_) {} }
    if (typeof window.renderBreakevenCard === 'function') { try { window.renderBreakevenCard(); } catch (_) {} }
    updateUserUi(null, null);
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (typeof window.showToast === 'function') window.showToast('Sesión cerrada');
  };

  window.pbvcConfirmClearLocal = async function () {
    var ok = await window.pbvcConfirmModal({
      title: 'Borrar caché local',
      message: '¿Borrar caché local en este dispositivo? Tu cartera en la nube (Supabase) NO se verá afectada.',
      confirmText: 'Borrar caché',
      danger: false
    });
    if (!ok) return;
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
    if (typeof window.showToast === 'function') window.showToast('Caché local limpiada');
  };

  async function bootAuthAndData() {
    var pub = document.getElementById('public-landing-shell');
    var app = document.getElementById('app-logged-shell');
    await Promise.all([fetchLiveDollarRates(), fetchLiveMarketAndNews()]);
    var sb = ensureSbClient();
    var sess = null;
    // Priorizar sesión fresca de Supabase Auth (captura enlaces de confirmación de correo #access_token / ?code)
    if (sb && sb.auth && typeof sb.auth.getSession === 'function') {
      try {
        var gs = await sb.auth.getSession();
        if (gs && gs.data && gs.data.session && gs.data.session.access_token) {
          sess = {
            user: gs.data.session.user || null,
            access_token: gs.data.session.access_token,
            refresh_token: gs.data.session.refresh_token || ''
          };
          try { localStorage.setItem(SB_SESSION_KEY, JSON.stringify(sess)); } catch (_) {}
        }
      } catch (_) {}
      try {
        sb.auth.onAuthStateChange(function (evt, sObj) {
          if ((evt === 'SIGNED_IN' || evt === 'TOKEN_REFRESHED') && sObj && sObj.access_token) {
            currentToken = sObj.access_token;
            if (sObj.user) currentUser = sObj.user;
            try {
              localStorage.setItem(SB_SESSION_KEY, JSON.stringify({
                user: sObj.user || currentUser,
                access_token: sObj.access_token,
                refresh_token: sObj.refresh_token || ''
              }));
            } catch (_) {}
            loadUserReferrals(currentUser, currentToken);
          }
        });
      } catch (_) {}
    }
    if (!sess) sess = getStoredSession();
    if (sess && sess.access_token) {
      currentToken = sess.access_token;
      currentUser = sess.user;
      if (!currentUser) {
        var claims = decodeJwtPayload(currentToken);
        if (claims) currentUser = { id: claims.sub, email: claims.email || '', user_metadata: claims.user_metadata || {} };
      }
      if (pub) pub.classList.add('hidden');
      if (app) app.classList.remove('hidden');
      document.getElementById('ceiba-fab-wrap')?.classList.remove('hidden');
      updateUserUi(currentUser, null);
      await Promise.all([
        loadUserPortfolioFromCloud(currentUser, currentToken),
        loadUserReferrals(currentUser, currentToken),
        loadUserSubscription(currentUser, currentToken)
      ]);
      if (typeof window.pbvcSyncDevicePush === 'function') window.pbvcSyncDevicePush(false);
    } else {
      if (pub) pub.classList.remove('hidden');
      if (app) app.classList.add('hidden');
      document.getElementById('ceiba-fab-wrap')?.classList.add('hidden');
      document.getElementById('ceiba-panel')?.classList.add('hidden');
      if (typeof window.renderPublicMarket === 'function') window.renderPublicMarket();
    }
    setTimeout(function () { if (typeof window.pbvcRebuildResumenCharts === 'function') window.pbvcRebuildResumenCharts(); }, 180);
    if (window.lucide) lucide.createIcons();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootAuthAndData);
  else bootAuthAndData();
})();