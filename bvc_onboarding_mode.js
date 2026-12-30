/*
 * Archivo: bvc-onboarding-mode.js
 * Version: 2026-12-29 (v2.0.0)
 * Descripcion:
 *   Selector de Modalidad de Inversion (Libre vs DCA) que se muestra UNICAMENTE
 *   despues de que el usuario se registra e inicia sesion (nunca antes del registro).
 *   - Guarda la preferencia en localStorage y en window.state.investmentMode.
 *   - Soporta modo oscuro y body.theme-light.
 *   - Expone window.PBVCOnboardingMode = { open, selectMode, checkAfterLogin }.
 */
(function () {
  var STORAGE_KEY_PREFIX = 'pbvc_mode_chosen_v2_';

  function getUserKey(userId) {
    return STORAGE_KEY_PREFIX + String(userId || 'anon');
  }

  function hasChosenMode(userId) {
    try {
      if (window.state && (window.state.investmentMode === 'free' || window.state.investmentMode === 'dca') && localStorage.getItem(getUserKey(userId)) === '1') {
        return true;
      }
      return localStorage.getItem(getUserKey(userId)) === '1';
    } catch (_) {
      return false;
    }
  }

  function selectMode(mode, userId) {
    var cleanMode = mode === 'dca' ? 'dca' : 'free';
    if (window.state) {
      window.state.investmentMode = cleanMode;
    }
    try {
      localStorage.setItem(getUserKey(userId || (window.authUser && window.authUser.id) || 'anon'), '1');
      localStorage.setItem('pbvc_investment_mode', cleanMode);
    } catch (_) {}

    if (typeof window.setInvestmentMode === 'function') {
      try { window.setInvestmentMode(cleanMode); } catch (_) {}
    } else if (typeof window.saveState === 'function') {
      try { window.saveState(); } catch (_) {}
    }

    var badge = document.getElementById('btn-mode-badge');
    if (badge) {
      badge.setAttribute('data-current-mode', cleanMode);
    }

    var modal = document.getElementById('pbvc-onboarding-mode-modal');
    if (modal) modal.remove();
    document.body.classList.remove('pbvc-modal-open');

    if (typeof window.showToast === 'function') {
      window.showToast('Modalidad configurada: ' + (cleanMode === 'dca' ? 'DCA (Aportes periódicos)' : 'Libre (Control total)'));
    }
  }

  function open(userId) {
    if (document.getElementById('pbvc-onboarding-mode-modal')) return;
    var isLight = document.body.classList.contains('theme-light');
    var cardBg = isLight ? '#FFFFFF' : '#0E1F38';
    var cardBorder = isLight ? '#CBD5E1' : '#26416B';
    var titleCol = isLight ? '#0F172A' : '#F8FAFC';
    var subCol = isLight ? '#475569' : '#94A3B8';
    var optBg = isLight ? '#F8FAFC' : '#162B4D';
    var optBorder = isLight ? '#CBD5E1' : '#2A4570';

    var wrap = document.createElement('div');
    wrap.id = 'pbvc-onboarding-mode-modal';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(11,23,42,0.76);backdrop-filter:blur(6px);';
    wrap.innerHTML =
      '<div class="pbvc-modal-card" style="width:100%;max-width:540px;background:' + cardBg + ';border:1px solid ' + cardBorder + ';border-radius:20px;padding:26px 24px;box-shadow:0 24px 60px rgba(0,0,0,0.45);font-family:Inter,system-ui,sans-serif;">' +
        '<div style="display:inline-block;padding:5px 12px;border-radius:999px;background:rgba(212,167,67,0.16);border:1px solid rgba(212,167,67,0.45);color:#D4A743;font-size:11px;font-weight:800;letter-spacing:0.5px;text-transform:uppercase;margin-bottom:10px;">Bienvenido a PORTAFOLIO.BVC</div>' +
        '<h2 style="margin:0 0 6px;font-size:20px;font-weight:800;color:' + titleCol + ';">Elige tu modalidad de inversi&oacute;n</h2>' +
        '<p style="margin:0 0 18px;font-size:13px;line-height:1.5;color:' + subCol + ';">Puedes cambiar entre modalidad Libre y DCA cuando quieras desde Cuenta y Ajustes.</p>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;">' +
          '<button type="button" data-pick-mode="free" style="text-align:left;padding:16px;border-radius:14px;border:1.5px solid ' + optBorder + ';background:' + optBg + ';cursor:pointer;transition:transform 160ms ease,border-color 160ms ease;">' +
            '<div style="font-size:15px;font-weight:800;color:' + titleCol + ';margin-bottom:6px;">Modo Libre (Free)</div>' +
            '<div style="font-size:12.5px;line-height:1.5;color:' + subCol + ';">Registra compras y ventas a tu ritmo, define pesos objetivo y sigue tu precio de salida sin perder.</div>' +
          '</button>' +
          '<button type="button" data-pick-mode="dca" style="text-align:left;padding:16px;border-radius:14px;border:1.5px solid ' + optBorder + ';background:' + optBg + ';cursor:pointer;transition:transform 160ms ease,border-color 160ms ease;">' +
            '<div style="font-size:15px;font-weight:800;color:' + titleCol + ';margin-bottom:6px;">Modo DCA (Aportes)</div>' +
            '<div style="font-size:12.5px;line-height:1.5;color:' + subCol + ';">Enfocado en compras peri&oacute;dicas disciplinadas para promediar costos y acumular t&iacute;tulos a largo plazo.</div>' +
          '</button>' +
        '</div>' +
      '</div>';

    document.body.appendChild(wrap);
    document.body.classList.add('pbvc-modal-open');

    var buttons = wrap.querySelectorAll('[data-pick-mode]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].addEventListener('mouseenter', function () {
        this.style.borderColor = '#D4A743';
        this.style.transform = 'translateY(-2px)';
      });
      buttons[i].addEventListener('mouseleave', function () {
        this.style.borderColor = optBorder;
        this.style.transform = 'none';
      });
      buttons[i].addEventListener('click', function () {
        selectMode(this.getAttribute('data-pick-mode'), userId);
      });
    }
  }

  function checkAfterLogin(user) {
    if (!user || !user.id) return;
    if (hasChosenMode(user.id)) return;
    // Oculta cualquier modal heredado anterior si existia
    var legacy = document.getElementById('mode-modal');
    if (legacy) {
      legacy.classList.add('hidden');
      legacy.classList.remove('flex');
    }
    setTimeout(function () {
      open(user.id);
    }, 350);
  }

  window.PBVCOnboardingMode = {
    open: open,
    selectMode: selectMode,
    checkAfterLogin: checkAfterLogin,
    hasChosenMode: hasChosenMode
  };
})();