/* Archivo: pbvc-landing-guard.js | Versión: 2026-12-18-fix2 | Cambio: Intercepta clics en header y footer para secciones desplegables y respeta hash activo */
(function () {
  const SECTION_IDS = ['funciones', 'como-funciona', 'planes', 'faq', 'metodologia'];
  let activeSectionId = null;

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
    activeSectionId = null;
    SECTION_IDS.forEach((id) => {
      const sec = document.getElementById(id);
      if (sec) sec.hidden = true;
    });
  }

  function openLandingSection(targetId) {
    if (!SECTION_IDS.includes(targetId)) return;
    activeSectionId = targetId;
    SECTION_IDS.forEach((id) => {
      const sec = document.getElementById(id);
      if (sec) sec.hidden = id !== targetId;
    });
    try {
      history.replaceState(null, '', '#' + targetId);
    } catch (_) {
      window.location.hash = targetId;
    }
    const activeSec = document.getElementById(targetId);
    if (activeSec) {
      activeSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function syncLandingVisibility() {
    const loggedIn = hasActiveSession();
    document.body.classList.toggle('is-authenticated', loggedIn);

    if (loggedIn) {
      document.querySelectorAll('.pbvc-landing').forEach((el) => {
        el.hidden = true;
      });
      hideAllLandingSections();
      return;
    }

    document.querySelectorAll('.pbvc-landing').forEach((el) => {
      if (!el.classList.contains('pbvc-section')) {
        el.hidden = false;
      }
    });

    const hashId = (window.location.hash || '').replace(/^#/, '');
    if (SECTION_IDS.includes(hashId) && !activeSectionId) {
      activeSectionId = hashId;
    }

    SECTION_IDS.forEach((id) => {
      const sec = document.getElementById(id);
      if (sec) sec.hidden = id !== activeSectionId;
    });
  }

  document.addEventListener('click', function (event) {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    if (!link.closest('.pbvc-nav-links, .pbvc-footer-3col, #public-landing-header')) return;

    const targetId = (link.getAttribute('href') || '').replace(/^#/, '');
    if (targetId === 'herramienta-rapida') {
      event.preventDefault();
      const toolSec = document.getElementById('herramienta-rapida');
      if (toolSec) {
        toolSec.hidden = false;
        toolSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }

    if (!SECTION_IDS.includes(targetId)) return;
    event.preventDefault();
    event.stopImmediatePropagation();

    const targetEl = document.getElementById(targetId);
    const isOpen = targetEl && !targetEl.hidden && activeSectionId === targetId;
    if (isOpen) {
      hideAllLandingSections();
    } else {
      openLandingSection(targetId);
    }
  }, true);

  document.querySelectorAll('[data-close-section]').forEach((btn) => {
    btn.addEventListener('click', function () {
      const id = btn.getAttribute('data-close-section');
      if (id === activeSectionId) activeSectionId = null;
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
    const hashId = (window.location.hash || '').replace(/^#/, '');
    activeSectionId = SECTION_IDS.includes(hashId) ? hashId : null;
    syncLandingVisibility();
  });
  window.addEventListener('storage', syncLandingVisibility);
  window.addEventListener('hashchange', function () {
    const hashId = (window.location.hash || '').replace(/^#/, '');
    activeSectionId = SECTION_IDS.includes(hashId) ? hashId : null;
    syncLandingVisibility();
  });
  window.addEventListener('pbvc:auth-changed', syncLandingVisibility);
  setInterval(syncLandingVisibility, 400);
  setTimeout(syncLandingVisibility, 100);
})();
