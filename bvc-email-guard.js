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

  // Modo mantenimiento retirado tras despliegue oficial de v2.0 (acceso público abierto)
  function cleanupLegacyMaintenanceDom() {
    var gate = document.getElementById('pbvc-maintenance-gate');
    if (gate) gate.remove();
    var badge = document.getElementById('pbvc-admin-maint-badge');
    if (badge) badge.remove();
    document.documentElement.style.overflow = '';
    if (document.body) document.body.style.overflow = '';
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', cleanupLegacyMaintenanceDom);
  } else {
    cleanupLegacyMaintenanceDom();
  }

  window.validateSignupEmail = validateSignupEmail;
  window.resendSignupConfirmation = resendSignupConfirmation;
})();
