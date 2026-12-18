/* Archivo: pbvc-landing-guard.js | Versión: 2026-12-18 | Cambio: Incluye 'metodologia' en SECTION_IDS para ocultar/mostrar y cerrar también esa sección */
(function () {
  const SECTION_IDS = ['funciones', 'como-funciona', 'planes', 'faq', 'metodologia'];

  function hasActiveSession() {
    try {
      if (typeof sbUser !== 'undefined' && sbUser) return true;
      if (window.state && (window.state.loggedInUser || window.state.activeAccount || window.state.sessionUser)) {
        return true;
      }
      const customSession = localStorage.getItem('corpinv_bvc_sb_session');
      if (customSession && customSession !== 'null' && customSession !== '{}') {
        const parsed = JSON.parse(customSession);
        if (parsed && (parsed.user || parsed.access_token)) return true;
      }
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i) || '';
        if ((key.startsWith('sb-') && key.endsWith('-auth-token')) || key.includes('supabase.auth.token')) {
          const raw = localStorage.getItem(key);
          if (raw && raw !== 'null' && raw !== '{}') return true;
        }
      }
    } catch (_) {}
    return false;
  }

  function hideAllLandingSections() {
    SECTION_IDS.forEach((id) => {
      const sec = document.getElementById(id);
      if (sec) sec.hidden = true;
    });
  }

  function openLandingSection(targetId) {
    if (!SECTION_IDS.includes(targetId)) return;
    SECTION_IDS.forEach((id) => {
      const sec = document.getElementById(id);
      if (sec) sec.hidden = id !== targetId;
    });
    const activeSec = document.getElementById(targetId);
    if (activeSec) {
      activeSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function syncLandingVisibility() {
    const loggedIn = hasActiveSession();
    document.body.classList.toggle('is-authenticated', loggedIn);
    document.querySelectorAll('.pbvc-landing').forEach((el) => {
      if (loggedIn) {
        el.hidden = true;
      } else if (!el.classList.contains('pbvc-section')) {
        el.hidden = false;
      }
    });
    if (loggedIn) {
      hideAllLandingSections();
    }
  }

  document.querySelectorAll('.pbvc-nav-links a[href^="#"]').forEach((link) => {
    link.addEventListener('click', function (event) {
      const href = link.getAttribute('href') || '';
      const targetId = href.replace(/^#/, '');
      if (!SECTION_IDS.includes(targetId)) return;
      event.preventDefault();
      const alreadyOpen = !document.getElementById(targetId)?.hidden;
      if (alreadyOpen) {
        hideAllLandingSections();
      } else {
        openLandingSection(targetId);
      }
    });
  });

  document.querySelectorAll('[data-close-section]').forEach((btn) => {
    btn.addEventListener('click', function () {
      const id = btn.getAttribute('data-close-section');
      const sec = id ? document.getElementById(id) : null;
      if (sec) sec.hidden = true;
    });
  });

  const toggleBtn = document.getElementById('landing-theme-toggle');
  if (toggleBtn) {
    toggleBtn.addEventListener('click', function () {
      if (typeof window.toggleTheme === 'function') {
        window.toggleTheme();
      } else {
        document.documentElement.classList.toggle('theme-light');
        document.body.classList.toggle('theme-light');
      }
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    hideAllLandingSections();
    syncLandingVisibility();
  });
  window.addEventListener('storage', syncLandingVisibility);
  window.addEventListener('hashchange', syncLandingVisibility);
  window.addEventListener('pbvc:auth-changed', syncLandingVisibility);
  setInterval(syncLandingVisibility, 400);
  setTimeout(syncLandingVisibility, 100);
})();
