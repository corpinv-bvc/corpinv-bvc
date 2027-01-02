/*
- Archivo: bvc-email-guard.js
- Version: 2026-12-31 (v1.1.3)
- Descripcion:
  1) Validacion previa de correos reales en el registro de PORTAFOLIO.BVC (typos, desechables, DNS MX).
  2) Reenvio de correo de confirmacion (window.resendSignupConfirmation).
  3) Aviso movil de mantenimiento programado detras del mensaje de Santa Claus (sin tocar index.html).
  4) Puerta de mantenimiento automatica (30/12/2026 19:00 a 02/01/2027 07:00 Hora Venezuela) con acceso exclusivo para correo administrador.
 */
(function () {
  // === CONFIGURACION DE MANTENIMIENTO PROGRAMADO ===
  // Correo exclusivo habilitado para entrar durante la ventana de mantenimiento.
  var MAINTENANCE_ENABLED = false;
  var MAINTENANCE_ADMIN_EMAILS = ['dallarpedro@gmail.com'];
  var MAINTENANCE_START_ISO = '2026-12-30T19:00:00-04:00';
  var MAINTENANCE_END_ISO = '2027-01-02T07:00:00-04:00';
  var MAINTENANCE_END_LABEL = 'sábado 02/01/2027 a las 07:00 a.m.';

  var TYPO_DOMAINS = {
    'gmial.com': 'gmail.com',
    'gmal.com': 'gmail.com',
    'gamil.com': 'gmail.com',
    'gmai.com': 'gmail.com',
    'gmail.co': 'gmail.com',
    'gmail.con': 'gmail.com',
    'gmail.cm': 'gmail.com',
    'hotmial.com': 'hotmail.com',
    'hotmal.com': 'hotmail.com',
    'hotmai.com': 'hotmail.com',
    'hotmail.con': 'hotmail.com',
    'outlok.com': 'outlook.com',
    'outllok.com': 'outlook.com',
    'outlook.con': 'outlook.com',
    'yaho.com': 'yahoo.com',
    'yahoo.con': 'yahoo.com',
    'icloud.co': 'icloud.com',
    'icloud.con': 'icloud.com',
    'live.con': 'live.com'
  };

  var DISPOSABLE_DOMAINS = new Set([
    'yopmail.com', 'yopmail.fr', 'yopmail.net', 'cool.fr.nf', 'jetable.fr.nf',
    'mailinator.com', 'mailinator.net', 'mailinator2.com', 'mailtothis.com',
    'guerrillamail.com', 'guerrillamail.net', 'guerrillamail.org', 'guerrillamail.biz',
    'guerrillamailblock.com', 'sharklasers.com', 'grr.la', 'pokemail.net', 'spam4.me',
    '10minutemail.com', '10minutemail.net', '10minutemail.org', '10minemail.com',
    'tempmail.com', 'temp-mail.org', 'temp-mail.io', 'tempmail.net', 'tempmailo.com',
    'tmpmail.org', 'tmpmail.net', 'tempail.com', 'mytemp.email', 'tmail.ws',
    'trashmail.com', 'trashmail.net', 'trashmail.me', 'trashmail.io',
    'getnada.com', 'nada.email', 'mohmal.com', 'dispostable.com', 'maildrop.cc',
    'fakeinbox.com', 'throwawaymail.com', 'throwaway.email', 'mintemail.com',
    'burnermail.io', 'mailnesia.com', 'emailondeck.com', 'moakt.com', 'moakt.ws',
    'inboxkitten.com', 'crazymailing.com', 'dropmail.me', 'harakirimail.com',
    'mailcatch.com', 'mailnull.com', 'spamgourmet.com', 'getairmail.com',
    'anonbox.net', 'binkmail.com', 'bobmail.info', 'chammy.info', 'devnullmail.com',
    'dodgit.com', 'e4ward.com', 'emailias.com', 'filzmail.com', 'gishpuppy.com',
    'jetable.org', 'kasmail.com', 'kurzepost.de', 'mailbidon.com', 'mailblocks.com',
    'mailexpire.com', 'mailmoat.com', 'meltmail.com', 'mt2015.com', 'mytrashmail.com',
    'neverbox.com', 'noclickemail.com', 'nospamfor.us', 'nowmymail.com', 'objectmail.com',
    'proxymail.eu', 'rcpt.at', 'recode.me', 'safetymail.info', 'sendspamhere.com',
    'sogetthis.com', 'soodonims.com', 'spambog.com', 'spambox.us', 'spamex.com',
    'spamfree24.org', 'spamhole.com', 'spaml.com', 'spamspot.com', 'superrito.com',
    'teleworm.us', 'thisisnotmyrealemail.com', 'tradermail.info', 'wegwerfmail.de',
    'example.com', 'example.org', 'example.net', 'test.com', 'testing.com',
    'fake.com', 'asdf.com', 'qwerty.com', 'none.com', 'noemail.com', 'invalid.com'
  ]);

  var TRUSTED_DOMAINS = new Set([
    'gmail.com', 'googlemail.com', 'hotmail.com', 'outlook.com', 'live.com',
    'msn.com', 'yahoo.com', 'yahoo.es', 'icloud.com', 'me.com', 'mac.com',
    'proton.me', 'protonmail.com', 'zoho.com', 'aol.com', 'gmx.com', 'gmx.es',
    'cantv.net', 'movistar.com.ve', 'digitel.com.ve', 'portafoliobvc.com'
  ]);

  var mxCache = {};
  var resendCooldownUntil = 0;

  async function checkDomainHasMx(domain) {
    if (TRUSTED_DOMAINS.has(domain)) return { valid: true, source: 'trusted' };
    if (mxCache[domain] !== undefined) return mxCache[domain];

    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () {
      if (controller) controller.abort();
    }, 2600);

    try {
      var res = await fetch(
        'https://dns.google/resolve?name=' + encodeURIComponent(domain) + '&type=MX',
        { method: 'GET', headers: { Accept: 'application/dns-json' }, signal: controller ? controller.signal : undefined }
      );
      clearTimeout(timer);
      if (!res.ok) return { valid: true, source: 'fail-open' };
      var data = await res.json();
      if (data && data.Status === 3) {
        var rNx = { valid: false, reason: 'El dominio @' + domain + ' no existe. Usa un correo real.' };
        mxCache[domain] = rNx;
        return rNx;
      }
      var hasMx = Boolean(data && Array.isArray(data.Answer) && data.Answer.some(function (a) { return a && a.type === 15; }));
      if (hasMx) {
        var rOk = { valid: true, source: 'mx' };
        mxCache[domain] = rOk;
        return rOk;
      }
      var resA = await fetch(
        'https://dns.google/resolve?name=' + encodeURIComponent(domain) + '&type=A',
        { method: 'GET', headers: { Accept: 'application/dns-json' } }
      );
      var dataA = resA.ok ? await resA.json().catch(function () { return null; }) : null;
      var hasA = Boolean(dataA && Array.isArray(dataA.Answer) && dataA.Answer.some(function (a) { return a && a.type === 1; }));
      if (!hasA) {
        var rNoMx = { valid: false, reason: 'El dominio @' + domain + ' no puede recibir correos. Verifica tu dirección.' };
        mxCache[domain] = rNoMx;
        return rNoMx;
      }
      var rFallback = { valid: true, source: 'a-record' };
      mxCache[domain] = rFallback;
      return rFallback;
    } catch (_) {
      clearTimeout(timer);
      return { valid: true, source: 'fail-open' };
    }
  }

  async function validateSignupEmail(rawEmail) {
    var email = String(rawEmail || '').trim().toLowerCase();
    if (!email) {
      return { ok: false, reason: 'Ingresa tu correo electrónico.' };
    }
    var basicRe = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
    if (!basicRe.test(email) || email.length > 254) {
      return { ok: false, reason: 'El formato del correo no es válido.' };
    }
    var parts = email.split('@');
    var local = parts[0] || '';
    var domain = parts[1] || '';

    if (local.length < 2 || local.indexOf('..') !== -1) {
      return { ok: false, reason: 'Revisa el nombre de usuario de tu correo.' };
    }

    if (TYPO_DOMAINS[domain]) {
      return {
        ok: false,
        reason: '¿Quisiste escribir ' + local + '@' + TYPO_DOMAINS[domain] + '? Corrige el dominio antes de continuar.'
      };
    }

    if (DISPOSABLE_DOMAINS.has(domain)) {
      return {
        ok: false,
        reason: 'No se permiten correos temporales o desechables (@' + domain + '). Usa tu correo personal.'
      };
    }

    var mx = await checkDomainHasMx(domain);
    if (!mx.valid) {
      return { ok: false, reason: mx.reason };
    }

    return { ok: true, email: email };
  }

  async function resendSignupConfirmation(rawEmail, btnEl) {
    var email = String(rawEmail || '').trim().toLowerCase();
    if (!email) {
      if (typeof window.showToast === 'function') window.showToast('Escribe tu correo primero.', 'error');
      return;
    }
    var now = Date.now();
    if (now < resendCooldownUntil) {
      var waitSec = Math.ceil((resendCooldownUntil - now) / 1000);
      if (typeof window.showToast === 'function') window.showToast('Espera ' + waitSec + 's antes de reenviar otro correo.', 'error');
      return;
    }

    var cfg = typeof window.getSbConfig === 'function'
      ? window.getSbConfig()
      : { url: window.DEFAULT_SUPABASE_URL || '', key: window.DEFAULT_SUPABASE_ANON_KEY || '' };
    if (!cfg.url || !cfg.key) return;

    var origTxt = btnEl ? btnEl.textContent : '';
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = 'Reenviando...';
    }
    try {
      var res = await fetch(cfg.url + '/auth/v1/resend', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.key,
          Authorization: 'Bearer ' + cfg.key
        },
        body: JSON.stringify({
          type: 'signup',
          email: email,
          options: { email_redirect_to: 'https://portafoliobvc.com/' }
        })
      });
      if (!res.ok) {
        var err = await res.json().catch(function () { return {}; });
        var msg = err.msg || err.message || 'No se pudo reenviar el correo. Intenta en un minuto.';
        if (typeof window.showToast === 'function') window.showToast(msg, 'error');
        return;
      }
      resendCooldownUntil = Date.now() + 60000;
      if (typeof window.showToast === 'function') {
        window.showToast('Correo de confirmación reenviado. Revisa tu bandeja o spam.');
      }
    } catch (_) {
      if (typeof window.showToast === 'function') window.showToast('Error de red al reenviar el correo.', 'error');
    } finally {
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.textContent = origTxt || 'Reenviar confirmación';
      }
    }
  }

  // === AVISO MOVIL DE MANTENIMIENTO DETRAS DEL MENSAJE DE SANTA CLAUS ===
  function injectMaintenanceSantaPill() {
    if (!MAINTENANCE_ENABLED) return;
    var now = Date.now();
    var endTs = Date.parse(MAINTENANCE_END_ISO);
    if (isNaN(endTs) || now >= endTs) return;

    if (!document.getElementById('pbvc-maint-santa-style')) {
      var st = document.createElement('style');
      st.id = 'pbvc-maint-santa-style';
      st.textContent =
        '.xmas-santa-runner{animation-duration:34s !important;}' +
        '.pbvc-maint-pill{background:linear-gradient(90deg,#0E1F38,#162B4D) !important;border:1px solid rgba(212,167,67,0.85) !important;color:#F8FAFC !important;box-shadow:0 2px 10px rgba(14,31,56,0.55) !important;}' +
        '.pbvc-maint-pill strong{color:#E8C97A !important;}' +
        'body.theme-light .pbvc-maint-pill{background:linear-gradient(90deg,#0E1F38,#1D3557) !important;color:#FFFFFF !important;border-color:#D4A743 !important;}';
      document.head.appendChild(st);
    }

    var runners = document.querySelectorAll('.xmas-santa-runner');
    for (var i = 0; i < runners.length; i++) {
      var r = runners[i];
      if (r.querySelector('.pbvc-maint-pill')) continue;
      var rope = document.createElement('span');
      rope.className = 'xmas-rope';
      rope.setAttribute('aria-hidden', 'true');
      var pill = document.createElement('span');
      pill.className = 'xmas-banner-pill pbvc-maint-pill';
      pill.innerHTML = '🔧 <strong>Mantenimiento programado:</strong> desde el <strong>30/12/2026 a las 19:00</strong> hasta el <strong>02/01/2027 a las 07:00</strong> · Llega <strong>PORTAFOLIO.BVC v2.0</strong>';
      r.appendChild(rope);
      r.appendChild(pill);
    }
  }

  // === PUERTA DE MANTENIMIENTO AUTOMATICA (SOLO ACTIVA EN LA VENTANA PROGRAMADA) ===
  function isMaintenanceWindowActive() {
    if (!MAINTENANCE_ENABLED) return false;
    var now = Date.now();
    var startTs = Date.parse(MAINTENANCE_START_ISO);
    var endTs = Date.parse(MAINTENANCE_END_ISO);
    return !isNaN(startTs) && !isNaN(endTs) && now >= startTs && now < endTs;
  }

  function isAdminEmail(email) {
    var norm = String(email || '').trim().toLowerCase();
    if (!norm) return false;
    for (var i = 0; i < MAINTENANCE_ADMIN_EMAILS.length; i++) {
      if (String(MAINTENANCE_ADMIN_EMAILS[i] || '').trim().toLowerCase() === norm) {
        return true;
      }
    }
    return false;
  }

  function getActiveUserEmailSync() {
    try {
      if (window.authUser && window.authUser.email) return String(window.authUser.email);
      if (window.currentUser && window.currentUser.email) return String(window.currentUser.email);
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('sb-') === 0 && k.indexOf('-auth-token') !== -1) {
          var raw = localStorage.getItem(k);
          if (!raw) continue;
          var parsed = JSON.parse(raw);
          var email = (parsed && parsed.user && parsed.user.email) || (parsed && parsed.currentSession && parsed.currentSession.user && parsed.currentSession.user.email);
          if (email) return String(email);
        }
      }
    } catch (_) {}
    return '';
  }

  async function resolveActiveUserEmail() {
    var syncEmail = getActiveUserEmailSync();
    if (syncEmail) return syncEmail;
    try {
      var client = window.supabaseClient || window._supabase || window.sbClient;
      if (client && client.auth && typeof client.auth.getSession === 'function') {
        var res = await client.auth.getSession();
        if (res && res.data && res.data.session && res.data.session.user && res.data.session.user.email) {
          return String(res.data.session.user.email);
        }
      }
    } catch (_) {}
    return '';
  }

  function showAdminMaintenanceBadge() {
    if (document.getElementById('pbvc-admin-maint-badge')) return;
    var b = document.createElement('div');
    b.id = 'pbvc-admin-maint-badge';
    b.style.cssText = 'position:fixed;bottom:14px;left:14px;z-index:2147483640;padding:7px 12px;border-radius:999px;background:#0E1F38;border:1px solid #D4A743;color:#E8C97A;font:700 12px/1.2 system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,0.35);';
    b.textContent = '🔧 Modo mantenimiento activo (Acceso solo Admin)';
    document.body.appendChild(b);
  }

  function renderMaintenanceOverlay() {
    if (document.getElementById('pbvc-maintenance-gate')) return;
    var overlay = document.createElement('div');
    overlay.id = 'pbvc-maintenance-gate';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:20px;background:radial-gradient(circle at top,#162B4D 0%,#0B172A 70%);color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;';

    overlay.innerHTML =
      '<div style="width:100%;max-width:460px;background:#0E1F38;border:1px solid #26416B;border-radius:20px;padding:30px 26px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,0.55);">' +
        '<div style="display:inline-block;padding:6px 14px;border-radius:999px;background:rgba(212,167,67,0.14);border:1px solid rgba(212,167,67,0.45);color:#E8C97A;font-size:11px;font-weight:800;letter-spacing:0.6px;text-transform:uppercase;margin-bottom:14px;">Mantenimiento Programado</div>' +
        '<h1 style="margin:0 0 10px;font-size:24px;font-weight:800;letter-spacing:0.4px;">PORTAFOLIO<span style="color:#D4A743;">.BVC</span></h1>' +
        '<p style="margin:0 0 16px;font-size:14.5px;line-height:1.6;color:#CBD5E1;">La plataforma se encuentra en mantenimiento programado mientras instalamos la nueva versi&oacute;n <strong style="color:#E8C97A;">v2.0</strong>.</p>' +
        '<div style="background:#162B4D;border:1px solid #2A4570;border-left:4px solid #10B981;border-radius:12px;padding:14px 16px;margin-bottom:18px;text-align:left;">' +
          '<div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#34D399;margin-bottom:4px;">Reapertura programada</div>' +
          '<div style="font-size:14.5px;font-weight:800;color:#F8FAFC;">Vuelve a intentarlo el ' + MAINTENANCE_END_LABEL + ' (Hora Venezuela).</div>' +
        '</div>' +
        '<p style="margin:0 0 20px;font-size:12.5px;line-height:1.5;color:#94A3B8;">Tu cartera, &oacute;rdenes y datos permanecen 100% seguros en la nube.</p>' +
        '<a href="https://t.me/portafolio_bvc" target="_blank" rel="noopener" style="display:inline-block;padding:11px 22px;border-radius:10px;background:#D4A743;color:#0E1F38;font-size:13.5px;font-weight:800;text-decoration:none;margin-bottom:16px;">Avisos en Telegram (@portafolio_bvc)</a>' +
        '<div style="border-top:1px solid #1E3557;padding-top:14px;margin-top:4px;">' +
          '<button id="pbvc-maint-admin-toggle" type="button" style="background:none;border:none;color:#64748B;font-size:12px;cursor:pointer;text-decoration:underline;">Acceso exclusivo administrador</button>' +
          '<form id="pbvc-maint-admin-form" style="display:none;margin-top:12px;text-align:left;">' +
            '<input id="pbvc-maint-email" type="email" required placeholder="Correo administrador" style="width:100%;box-sizing:border-box;padding:10px 12px;margin-bottom:8px;border-radius:8px;border:1px solid #2A4570;background:#0B172A;color:#F8FAFC;font-size:13px;" />' +
            '<input id="pbvc-maint-pass" type="password" required placeholder="Contraseña" style="width:100%;box-sizing:border-box;padding:10px 12px;margin-bottom:10px;border-radius:8px;border:1px solid #2A4570;background:#0B172A;color:#F8FAFC;font-size:13px;" />' +
            '<button id="pbvc-maint-submit" type="submit" style="width:100%;padding:10px;border-radius:8px;border:none;background:#10B981;color:#06281E;font-weight:800;font-size:13px;cursor:pointer;">Entrar como administrador</button>' +
            '<div id="pbvc-maint-err" style="margin-top:8px;font-size:12px;color:#FCA5A5;min-height:16px;"></div>' +
          '</form>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    document.documentElement.style.overflow = 'hidden';

    var toggleBtn = document.getElementById('pbvc-maint-admin-toggle');
    var form = document.getElementById('pbvc-maint-admin-form');
    var errBox = document.getElementById('pbvc-maint-err');
    var submitBtn = document.getElementById('pbvc-maint-submit');

    toggleBtn.addEventListener('click', function () {
      form.style.display = form.style.display === 'none' ? 'block' : 'none';
    });

    form.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      errBox.textContent = '';
      var em = String(document.getElementById('pbvc-maint-email').value || '').trim().toLowerCase();
      var pw = String(document.getElementById('pbvc-maint-pass').value || '');
      if (!isAdminEmail(em)) {
        errBox.textContent = 'La página está en mantenimiento. Vuelve a intentarlo el ' + MAINTENANCE_END_LABEL + '.';
        return;
      }
      var cfg = typeof window.getSbConfig === 'function'
        ? window.getSbConfig()
        : { url: window.DEFAULT_SUPABASE_URL || '', key: window.DEFAULT_SUPABASE_ANON_KEY || '' };
      if (!cfg.url || !cfg.key) {
        errBox.textContent = 'No se encontró configuración de sesión.';
        return;
      }
      submitBtn.disabled = true;
      submitBtn.textContent = 'Verificando...';
      try {
        var res = await fetch(cfg.url + '/auth/v1/token?grant_type=password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: cfg.key },
          body: JSON.stringify({ email: em, password: pw })
        });
        var data = await res.json().catch(function () { return {}; });
        if (!res.ok || !data.access_token) {
          errBox.textContent = data.error_description || data.msg || 'Credenciales incorrectas.';
          return;
        }
        var refMatch = cfg.url.match(/https?:\/\/([a-z0-9-]+)\.supabase\.co/i);
        if (refMatch && refMatch[1]) {
          localStorage.setItem('sb-' + refMatch[1] + '-auth-token', JSON.stringify(data));
        }
        // Sincroniza tambien la clave exacta que lee bvc-cloud-sync.js para cargar la cartera real de inmediato
        try {
          localStorage.setItem('corpinv_bvc_sb_session', JSON.stringify({
            user: data.user || { email: em },
            access_token: data.access_token,
            refresh_token: data.refresh_token || ''
          }));
        } catch (_) {}
        overlay.remove();
        document.documentElement.style.overflow = '';
        window.location.reload();
      } catch (_) {
        errBox.textContent = 'Error de conexión al iniciar sesión.';
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Entrar como administrador';
      }
    });
  }

  async function enforceMaintenanceGateIfActive() {
    if (!isMaintenanceWindowActive()) return;
    var activeEmail = await resolveActiveUserEmail();
    if (isAdminEmail(activeEmail)) {
      try {
        if (!localStorage.getItem('corpinv_bvc_sb_session')) {
          for (var si = 0; si < localStorage.length; si++) {
            var sk = localStorage.key(si);
            if (sk && /^sb-[a-z0-9-]+-auth-token$/i.test(sk)) {
              var parsedTok = JSON.parse(localStorage.getItem(sk) || 'null');
              if (parsedTok && parsedTok.access_token && parsedTok.user) {
                localStorage.setItem('corpinv_bvc_sb_session', JSON.stringify({
                  user: parsedTok.user,
                  access_token: parsedTok.access_token,
                  refresh_token: parsedTok.refresh_token || ''
                }));
                break;
              }
            }
          }
        }
      } catch (_) {}
      var existingGate = document.getElementById('pbvc-maintenance-gate');
      if (existingGate) existingGate.remove();
      document.documentElement.style.overflow = '';
      if (document.body) document.body.style.overflow = '';
      // Blindaje: evita pantalla azul vacia si landing y app-shell quedaron ambos ocultos tras recargar
      var appShell = document.getElementById('app-shell');
      var landing = document.getElementById('landing-page') || document.getElementById('landing-view') || document.getElementById('pbvc-landing');
      if (appShell) {
        var landingHidden = !landing || landing.classList.contains('hidden') || getComputedStyle(landing).display === 'none';
        if (appShell.classList.contains('hidden') && landingHidden) {
          appShell.classList.remove('hidden');
          appShell.style.display = '';
        }
        // Asegura layout horizontal (aside + main lado a lado) y vista activa visible
        if (!appShell.classList.contains('hidden') && !appShell.classList.contains('flex')) {
          appShell.classList.add('flex');
        }
        var mainEl = appShell.querySelector('main');
        if (mainEl) {
          mainEl.classList.remove('hidden');
          mainEl.style.display = '';
        }
        if (typeof window.switchTab === 'function' && !document.querySelector('[data-tab-panel]:not(.hidden), .tab-panel:not(.hidden)')) {
          try { window.switchTab('resumen'); } catch (_) {}
        }
      }
      showAdminMaintenanceBadge();
      return;
    }
    renderMaintenanceOverlay();
  }

  function initMaintenanceFeatures() {
    injectMaintenanceSantaPill();
    enforceMaintenanceGateIfActive();
    // Revisa cada 30 segundos por si cruza exactamente las 19:00 del 30/12 mientras alguien está conectado
    setInterval(enforceMaintenanceGateIfActive, 30000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMaintenanceFeatures);
  } else {
    initMaintenanceFeatures();
  }

  window.validateSignupEmail = validateSignupEmail;
  window.resendSignupConfirmation = resendSignupConfirmation;
})();