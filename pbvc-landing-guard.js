/* Archivo: pbvc-landing-guard.js | Versión: 2026-12-17 | Cambio: Detecta sbUser / corpinv_bvc_sb_session y sincroniza con toggleTheme() */
(function () {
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

  function syncLandingVisibility() {
    const loggedIn = hasActiveSession();
    document.body.classList.toggle('is-authenticated', loggedIn);
    document.querySelectorAll('.pbvc-landing').forEach((el) => {
      el.hidden = loggedIn;
    });
  }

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

  document.addEventListener('DOMContentLoaded', syncLandingVisibility);
  window.addEventListener('storage', syncLandingVisibility);
  window.addEventListener('hashchange', syncLandingVisibility);
  window.addEventListener('pbvc:auth-changed', syncLandingVisibility);
  setInterval(syncLandingVisibility, 400);
  setTimeout(syncLandingVisibility, 100);
})();
