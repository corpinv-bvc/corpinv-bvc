// ==========================================
// 3. AUTENTICACIÓN, REFERIDOS, MI PERFIL Y PRO (USDT BEP20)
// ==========================================
      function switchAuthTab(tab) {
        const isSignup = tab === 'signup';
        const tabIn = document.getElementById('btn-auth-tab-signin');
        const tabUp = document.getElementById('btn-auth-tab-signup');
        const boxIn = document.getElementById('auth-logged-out-box');
        const boxUp = document.getElementById('auth-signup-box');
        if (!sbUser) {
          boxIn?.classList.toggle('hidden', isSignup);
          boxUp?.classList.toggle('hidden', !isSignup);
        }
        if (tabIn && tabUp) {
          tabIn.className = isSignup
            ? 'rounded-lg py-2 text-xs font-bold text-slate-300 hover:text-white transition'
            : 'rounded-lg bg-[#10B981] py-2 text-xs font-extrabold text-emerald-950 transition';
          tabUp.className = isSignup
            ? 'rounded-lg bg-[#10B981] py-2 text-xs font-extrabold text-emerald-950 transition'
            : 'rounded-lg py-2 text-xs font-bold text-slate-300 hover:text-white transition';
        }
      }

      var openAuthModal = (defaultTab = 'signin') => {
        const m = document.getElementById('auth-modal');
        updateAuthUI();
        const closeBtn = document.getElementById('btn-close-auth');
        const tabsEl = document.getElementById('auth-mode-tabs');
        const boxUp = document.getElementById('auth-signup-box');
        closeBtn?.classList.remove('hidden');
        if (sbUser) {
          tabsEl?.classList.add('hidden');
          boxUp?.classList.add('hidden');
        } else {
          tabsEl?.classList.remove('hidden');
          switchAuthTab(defaultTab);
        }
        if (typeof loadSavedLoginFields === 'function') loadSavedLoginFields();
        m.classList.remove('hidden');
        m.classList.add('flex');
        if (window.lucide) lucide.createIcons();
      };
      var closeAuthModal = () => {
        const m = document.getElementById('auth-modal');
        m.classList.add('hidden');
        m.classList.remove('flex');
      };
      window.openAuthModal = openAuthModal;
      window.closeAuthModal = closeAuthModal;

      var PENDING_REF_KEY = 'bvc_pending_ref_v1';
      var DEVICE_FP_KEY = 'bvc_device_fp_v1';
      var referralState = null;

      function getDeviceFingerprintId() {
        try {
          let id = localStorage.getItem(DEVICE_FP_KEY);
          if (!id) {
            id = (crypto && crypto.randomUUID) ? crypto.randomUUID() : ('dev-' + Math.random().toString(36).slice(2) + Date.now().toString(36));
            localStorage.setItem(DEVICE_FP_KEY, id);
          }
          return id;
        } catch (e) {
          return 'dev-fallback';
        }
      }

      function captureUrlRefCode() {
        try {
          const params = new URLSearchParams(window.location.search);
          const ref = (params.get('ref') || '').trim().toUpperCase();
          if (ref && /^BVC-[A-Z0-9]{4,12}$/i.test(ref)) {
            localStorage.setItem(PENDING_REF_KEY, ref);
          }
          const saved = localStorage.getItem(PENDING_REF_KEY) || '';
          const inp = document.getElementById('auth-signup-ref');
          if (inp && saved && !inp.value) inp.value = saved;
        } catch (e) {}
      }
      captureUrlRefCode();

      function computeInvestorProfile() {
        const portfolio = computePortfolio();
        const rows = (portfolio && Array.isArray(portfolio.rows)) ? portfolio.rows : [];
        const trades = Array.isArray(state.trades) ? state.trades : [];
        const totalTrades = trades.length;
        const sells = trades.filter(t => String(t.type || '').toUpperCase() === 'SELL').length;
        const tickers = rows.length;
        const maxWeight = rows.reduce((m, r) => Math.max(m, Number(r.weightPct || 0)), 0);

        if (totalTrades === 0) {
          return {
            label: 'Nuevo Inversionista',
            badgeCls: 'rounded-full bg-slate-700/60 px-3 py-1 text-xs font-extrabold text-slate-200',
            desc: 'Aún no has registrado operaciones. Carga tu primera compra o venta en Inversión & Órdenes para clasificar tu estilo.'
          };
        }
        if (sells >= 4 || (totalTrades >= 12 && sells / totalTrades >= 0.3) || (maxWeight >= 70 && totalTrades >= 5)) {
          return {
            label: 'Agresivo',
            badgeCls: 'rounded-full bg-rose-500/20 px-3 py-1 text-xs font-extrabold text-rose-300 ring-1 ring-rose-500/30',
            desc: `Alta rotación o concentración fuerte (${fmtNum(maxWeight, 1)}% en tu mayor posición, ${sells} venta(s) registrada(s)). Buscas aprovechar movimientos de corto/mediano plazo.`
          };
        }
        if (tickers >= 4 && maxWeight < 45) {
          return {
            label: 'Balanceado',
            badgeCls: 'rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-extrabold text-[#10B981] ring-1 ring-emerald-500/30',
            desc: `Cartera bien diversificada en ${tickers} empresas con peso máximo controlado (${fmtNum(maxWeight, 1)}%). Equilibras crecimiento y control de riesgo.`
          };
        }
        if (tickers >= 2) {
          return {
            label: 'Moderado',
            badgeCls: 'rounded-full bg-sky-500/20 px-3 py-1 text-xs font-extrabold text-sky-300 ring-1 ring-sky-500/30',
            desc: `Mantienes ${tickers} emisores en cartera con ${sells} venta(s) y acumulación gradual. Combinas estabilidad con crecimiento selectivo.`
          };
        }
        return {
          label: 'Pasivo',
          badgeCls: 'rounded-full bg-amber-500/20 px-3 py-1 text-xs font-extrabold text-amber-300 ring-1 ring-amber-500/30',
          desc: 'Enfoque de tenencia de largo plazo (buy & hold) con baja o nula rotación de ventas.'
        };
      }

      function renderPerfilTab() {
        const username = (sbUser && sbUser.user_metadata && (sbUser.user_metadata.username || sbUser.user_metadata.full_name)) || (sbUser?.email || 'Usuario').split('@')[0];
        const email = sbUser?.email || '—';
        const elUser = document.getElementById('prof-username');
        const elEmail = document.getElementById('prof-email');
        if (elUser) elUser.textContent = username;
        if (elEmail) elEmail.textContent = email;

        const joinedRaw = referralState?.account_created_at || sbUser?.created_at || '';
        const elJoined = document.getElementById('prof-joined-at');
        if (elJoined) {
          elJoined.textContent = joinedRaw
            ? new Date(joinedRaw).toLocaleDateString('es-VE', { year: 'numeric', month: 'short', day: '2-digit' })
            : '—';
        }

        const tradeDates = (state.trades || []).map(t => String(t.date || '').slice(0, 10)).filter(Boolean).sort();
        const elFirst = document.getElementById('prof-first-trade-at');
        if (elFirst) {
          elFirst.textContent = tradeDates.length > 0
            ? tradeDates[0].split('-').reverse().join('/')
            : 'Sin operaciones aún';
        }

        const portfolio = computePortfolio();
        const rows = (portfolio && Array.isArray(portfolio.rows)) ? portfolio.rows : [];
        const totalShares = rows.reduce((s, r) => s + Number(r.shares || 0), 0);
        const elShares = document.getElementById('prof-total-shares');
        const elTickers = document.getElementById('prof-tickers-count');
        if (elShares) elShares.textContent = `${totalShares.toLocaleString('es-VE')} títulos`;
        if (elTickers) elTickers.textContent = `${rows.length} emisor${rows.length === 1 ? '' : 'es'}`;

        const inv = computeInvestorProfile();
        const badgeEl = document.getElementById('prof-investor-badge');
        const typeLineEl = document.getElementById('prof-investor-type-line');
        const descEl = document.getElementById('prof-investor-desc');
        if (badgeEl) { badgeEl.textContent = `Perfil ${inv.label}`; badgeEl.className = inv.badgeCls; }
        if (typeLineEl) typeLineEl.textContent = `Tipo de inversionista: ${inv.label}`;
        if (descEl) descEl.textContent = inv.desc;

        const refCode = referralState?.profile?.ref_code || 'Generando...';
        const codeEl = document.getElementById('prof-ref-code');
        const linkEl = document.getElementById('prof-ref-link');
        if (codeEl) codeEl.textContent = refCode;
        if (linkEl) linkEl.value = refCode.startsWith('BVC-') ? `https://portafoliobvc.com/?ref=${refCode}` : 'https://portafoliobvc.com/';

        const stats = referralState?.stats || { verified: 0, pending: 0, rejected: 0 };
        const elVer = document.getElementById('prof-ref-verified');
        const elPen = document.getElementById('prof-ref-pending');
        const elRej = document.getElementById('prof-ref-rejected');
        if (elVer) elVer.textContent = String(stats.verified || 0);
        if (elPen) elPen.textContent = String(stats.pending || 0);
        if (elRej) elRej.textContent = String(stats.rejected || 0);

        const v = Number(stats.verified || 0);
        const nextMsgEl = document.getElementById('prof-ref-next-msg');
        const barEl = document.getElementById('prof-ref-progress-bar');
        let nextTarget = 50;
        let nextLabel = '1 año PRO';
        if (v < 10) { nextTarget = 10; nextLabel = '1 trimestre PRO (90 días)'; }
        else if (v < 25) { nextTarget = 25; nextLabel = '6 meses PRO (180 días)'; }
        else if (v < 50) { nextTarget = 50; nextLabel = '1 año PRO (365 días)'; }

        if (nextMsgEl) {
          nextMsgEl.textContent = v >= 50
            ? '¡Alcanzaste todos los niveles de referidos! Gracias por impulsar PORTAFOLIO.BVC.'
            : `Te faltan ${nextTarget - v} referido(s) válido(s) para desbloquear ${nextLabel}.`;
        }
        if (barEl) {
          const pct = Math.min(100, Math.round((v / 50) * 100));
          barEl.style.width = `${pct}%`;
        }

        const rewards = Array.isArray(referralState?.rewards) ? referralState.rewards : [];
        const tierDefs = [
          { tier: 10, title: 'Nivel 10 · 1 Trimestre PRO', desc: '+90 días de acceso completo' },
          { tier: 25, title: 'Nivel 25 · 6 Meses PRO', desc: '+180 días de acceso completo' },
          { tier: 50, title: 'Nivel 50 · 1 Año PRO', desc: '+365 días de acceso completo' },
        ];
        const grid = document.getElementById('prof-tiers-grid');
        if (grid) {
          grid.innerHTML = tierDefs.map(td => {
            const rw = rewards.find(x => Number(x.tier) === td.tier);
            let statusHtml = `<span class="rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold text-slate-400">Faltan ${Math.max(0, td.tier - v)}</span>`;
            let actionHtml = '';
            if (rw && rw.status === 'redeemed') {
              statusHtml = `<span class="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-[#10B981]">Canjeado ✓</span>`;
              actionHtml = `<div class="mt-2 font-mono text-[11px] text-slate-400">Ticket: ${rw.ticket_code}</div>`;
            } else if (rw && rw.status === 'issued') {
              statusHtml = `<span class="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-300">¡Disponible!</span>`;
              actionHtml = `
                <div class="mt-2 flex items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5">
                  <span class="font-mono text-xs font-extrabold text-amber-200">${rw.ticket_code}</span>
                  <button type="button" onclick="redeemReferralTicket('${rw.ticket_code}')" class="rounded-md bg-[#10B981] px-2.5 py-1 text-[10px] font-extrabold text-emerald-950 hover:bg-emerald-400">Canjear</button>
                </div>`;
            }
            return `
              <div class="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-extrabold text-white">${td.title}</span>
                  ${statusHtml}
                </div>
                <div class="text-[11px] text-slate-400">${td.desc}</div>
                ${actionHtml}
              </div>`;
          }).join('');
        }
      }

      async function syncReferralProfile(explicitRef = '') {
        const cfg = getSbConfig();
        if (!cfg.url || !cfg.key || !sbUser || !sbToken) return null;
        try {
          const pendingRef = explicitRef || (localStorage.getItem(PENDING_REF_KEY) || '');
          const res = await fetch(`${cfg.url}/functions/v1/referral-engine`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'apikey': cfg.key,
              'Authorization': `Bearer ${sbToken}`
            },
            body: JSON.stringify({
              action: 'sync_profile',
              ref_code: pendingRef,
              device_id: getDeviceFingerprintId()
            })
          });
          const data = await res.json().catch(() => null);
          if (res.ok && data?.ok) {
            referralState = data;
            if (pendingRef) {
              try { localStorage.removeItem(PENDING_REF_KEY); } catch (e) {}
            }
            renderPerfilTab();
          }
          return data;
        } catch (e) {
          return null;
        }
      }

      async function redeemReferralTicket(code) {
        const cfg = getSbConfig();
        if (!cfg.url || !cfg.key || !sbUser || !sbToken) return;
        const cleanCode = String(code || '').trim().toUpperCase();
        if (!cleanCode) {
          showToast('Ingresa un código de ticket válido.', 'error');
          return;
        }
        try {
          const res = await fetch(`${cfg.url}/functions/v1/referral-engine`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'apikey': cfg.key,
              'Authorization': `Bearer ${sbToken}`
            },
            body: JSON.stringify({
              action: 'redeem_ticket',
              ticket_code: cleanCode
            })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data?.ok) {
            showToast(data?.error || 'No se pudo canjear el ticket.', 'error');
            return;
          }
          const inp = document.getElementById('prof-ticket-input');
          if (inp) inp.value = '';
          if (typeof loadUserSubscription === 'function') await loadUserSubscription();
          if (typeof syncReferralProfile === 'function') syncReferralProfile();
          await syncReferralProfile();
          showToast(`¡Ticket canjeado! Se sumaron ${data.days_granted} días PRO a tu cuenta.`);
        } catch (e) {
          showToast('Error de conexión al canjear el ticket.', 'error');
        }
      }
      window.redeemReferralTicket = redeemReferralTicket;

      document.getElementById('btn-refresh-ref')?.addEventListener('click', () => {
        syncReferralProfile();
        showToast('Estado de referidos actualizado.');
      });
      document.getElementById('btn-copy-ref-code')?.addEventListener('click', async () => {
        const code = document.getElementById('prof-ref-code')?.textContent?.trim() || '';
        if (!code || !code.startsWith('BVC-')) return;
        try { await navigator.clipboard.writeText(code); showToast('ID de referido copiado.'); } catch (e) {}
      });
      document.getElementById('btn-copy-ref-link')?.addEventListener('click', async () => {
        const link = document.getElementById('prof-ref-link')?.value || '';
        if (!link) return;
        try { await navigator.clipboard.writeText(link); showToast('Enlace de invitación copiado.'); } catch (e) {}
      });
      document.getElementById('btn-share-ref-link')?.addEventListener('click', async () => {
        const link = document.getElementById('prof-ref-link')?.value || 'https://portafoliobvc.com/';
        const text = `Lleva el control real de tus acciones de la Bolsa de Valores de Caracas en dólares (BCV y Paralelo) con PORTAFOLIO.BVC. Regístrate aquí con 30 días PRO gratis: ${link}`;
        if (navigator.share) {
          try { await navigator.share({ title: 'PORTAFOLIO.BVC', text, url: link }); return; } catch (e) {}
        }
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
      });
      document.getElementById('btn-redeem-ticket')?.addEventListener('click', () => {
        const val = document.getElementById('prof-ticket-input')?.value || '';
        redeemReferralTicket(val);
      });

      document.getElementById('btn-auth-open').addEventListener('click', () => openAuthModal('signin'));
      document.getElementById('btn-auth-mobile').addEventListener('click', () => openAuthModal('signin'));
      document.getElementById('btn-close-auth').addEventListener('click', closeAuthModal);
      document.getElementById('btn-auth-tab-signin')?.addEventListener('click', () => switchAuthTab('signin'));
      document.getElementById('btn-auth-tab-signup')?.addEventListener('click', () => switchAuthTab('signup'));
      document.getElementById('btn-go-signup-link')?.addEventListener('click', () => switchAuthTab('signup'));
      document.getElementById('btn-go-signin-link')?.addEventListener('click', () => switchAuthTab('signin'));

      document.getElementById('btn-save-sb-cfg')?.addEventListener('click', () => {
        const url = document.getElementById('sb-url').value.trim();
        const key = document.getElementById('sb-key').value.trim();
        if (!url || !key) {
          showToast('Ingresa el Project URL y la Anon Key de Supabase.', 'error');
          return;
        }
        try { localStorage.setItem(SB_CFG_KEY, JSON.stringify({ url, key })); } catch (e) {}
        initSupabase();
        showToast('Proyecto Supabase conectado.');
      });

      var BVC_SAVED_LOGIN_KEY = 'bvc_saved_login_v1';
      function loadSavedLoginFields() {
        try {
          const saved = JSON.parse(localStorage.getItem(BVC_SAVED_LOGIN_KEY) || 'null');
          const emEl = document.getElementById('auth-email');
          const pwEl = document.getElementById('auth-password');
          const remEl = document.getElementById('auth-remember');
          if (saved && saved.email) {
            if (emEl && !emEl.value) emEl.value = saved.email;
            if (pwEl && !pwEl.value && saved.password) pwEl.value = saved.password;
            if (remEl) remEl.checked = true;
          }
        } catch (e) {}
      }
      function persistSavedLoginFields(email, password) {
        const rem = document.getElementById('auth-remember')?.checked;
        try {
          if (rem) localStorage.setItem(BVC_SAVED_LOGIN_KEY, JSON.stringify({ email, password }));
          else localStorage.removeItem(BVC_SAVED_LOGIN_KEY);
        } catch (e) {}
      }
      function formatAuthErrorMsg(raw) {
        const msg = String(raw || '');
        if (/email not confirmed/i.test(msg)) return 'Correo pendiente de confirmar. Confírmalo en Supabase → Authentication → Users.';
        if (/invalid login credentials/i.test(msg)) return 'Correo o contraseña incorrectos.';
        if (/invalid.*email/i.test(msg)) return 'Formato de correo inválido (revisa que no tenga espacios).';
        return msg || 'Correo o contraseña incorrectos.';
      }
      loadSavedLoginFields();
      document.getElementById('btn-toggle-auth-pass')?.addEventListener('click', () => {
        const pw = document.getElementById('auth-password');
        const ic = document.getElementById('icon-auth-eye');
        if (!pw) return;
        const show = pw.type === 'password';
        pw.type = show ? 'text' : 'password';
        if (ic) {
          ic.setAttribute('data-lucide', show ? 'eye-off' : 'eye');
          if (window.lucide) lucide.createIcons();
        }
      });

      function openRecoveryModeUI() {
        const loggedOut = document.getElementById('auth-logged-out-box');
        const loggedIn = document.getElementById('auth-logged-in-box');
        const recBox = document.getElementById('auth-recovery-box');
        if (loggedOut) loggedOut.classList.add('hidden');
        if (loggedIn) loggedIn.classList.add('hidden');
        if (recBox) recBox.classList.remove('hidden');
        openAuthModal();
      }

      document.getElementById('btn-toggle-new-pass')?.addEventListener('click', () => {
        const pw = document.getElementById('auth-new-password');
        const ic = document.getElementById('icon-new-eye');
        if (!pw) return;
        const show = pw.type === 'password';
        pw.type = show ? 'text' : 'password';
        if (ic) {
          ic.setAttribute('data-lucide', show ? 'eye-off' : 'eye');
          if (window.lucide) lucide.createIcons();
        }
      });

      document.getElementById('btn-auth-cancel-recovery')?.addEventListener('click', () => {
        window._sbRecoveryToken = null;
        document.getElementById('auth-recovery-box')?.classList.add('hidden');
        updateAuthUI();
      });

      document.getElementById('btn-auth-forgot')?.addEventListener('click', async () => {
        const cfg = getSbConfig();
        if (!cfg.url || !cfg.key) {
          setAuthInlineMsg('Primero configura tu Project URL y Anon Key de Supabase.', 'error');
          return;
        }
        const email = (document.getElementById('auth-email')?.value || '').trim().toLowerCase();
        if (!email || !email.includes('@')) {
          setAuthInlineMsg('Escribe tu correo electrónico arriba y luego pulsa "¿Olvidaste tu contraseña?".', 'error');
          return;
        }
        setAuthInlineMsg('Enviando correo de recuperación...', 'info');
        try {
          const redirectTo = window.location.origin + window.location.pathname;
          const res = await fetch(`${cfg.url}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
            method: 'POST',
            headers: { 'apikey': cfg.key, 'Content-Type': 'application/json' },
            body: JSON.stringify({ email })
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            setAuthInlineMsg(formatAuthErrorMsg(err.msg || err.message || err.error_description || 'No se pudo enviar el correo (revisa el límite por hora).'), 'error');
            return;
          }
          setAuthInlineMsg(`Te enviamos un enlace de recuperación a ${email}. Revisa tu bandeja (o Spam) y ábrelo para crear una contraseña nueva.`, 'ok');
        } catch (e) {
          setAuthInlineMsg('Error de conexión al solicitar recuperación.', 'error');
        }
      });

      document.getElementById('btn-auth-save-new-pass')?.addEventListener('click', async () => {
        const cfg = getSbConfig();
        const token = window._sbRecoveryToken;
        const newPassword = document.getElementById('auth-new-password')?.value || '';
        const msgEl = document.getElementById('auth-recovery-msg');
        const setRecMsg = (txt, ok) => {
          if (!msgEl) return;
          msgEl.textContent = txt;
          msgEl.className = `rounded-lg border px-3 py-2 text-xs font-medium ${ok ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' : 'border-rose-500/40 bg-rose-500/15 text-rose-300'}`;
          msgEl.classList.remove('hidden');
        };
        if (!token) {
          setRecMsg('El enlace expiró. Solicita otro correo de recuperación.', false);
          return;
        }
        if (newPassword.length < 6) {
          setRecMsg('La nueva contraseña debe tener al menos 6 caracteres.', false);
          return;
        }
        setRecMsg('Guardando nueva contraseña...', true);
        try {
          const res = await fetch(`${cfg.url}/auth/v1/user`, {
            method: 'PUT',
            headers: {
              'apikey': cfg.key,
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ password: newPassword })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            setRecMsg(data.msg || data.message || 'No se pudo actualizar la contraseña.', false);
            return;
          }
          sbUser = data.id ? data : (data.user || { email: data.email });
          sbToken = token;
          sbRefreshToken = window._sbRecoveryRefresh || null;
          window._sbRecoveryToken = null;
          try { localStorage.setItem(SB_SESSION_KEY, JSON.stringify({ user: sbUser, access_token: sbToken, refresh_token: sbRefreshToken })); } catch (e) {}
          document.getElementById('auth-recovery-box')?.classList.add('hidden');
          updateAuthUI();
          await pullFromCloud(true);
          if (typeof loadUserSubscription === 'function') await loadUserSubscription();
          if (typeof syncReferralProfile === 'function') syncReferralProfile();
          closeAuthModal();
          showToast('¡Contraseña actualizada! Ya estás conectado.');
        } catch (e) {
          setRecMsg('Error de red al guardar la nueva contraseña.', false);
        }
      });

      document.getElementById('btn-auth-signin').addEventListener('click', async () => {
        const cfg = getSbConfig();
        if (!cfg.url || !cfg.key) {
          setAuthInlineMsg('Primero configura tu Project URL y Anon Key de Supabase.', 'error');
          return;
        }
        const email = document.getElementById('auth-email').value.trim().toLowerCase();
        const password = document.getElementById('auth-password').value;
        if (!email || password.length < 6) {
          setAuthInlineMsg('Ingresa correo válido y contraseña de al menos 6 caracteres.', 'error');
          return;
        }
        setAuthInlineMsg('Iniciando sesión...', 'info');
        try {
          const res = await fetch(`${cfg.url}/auth/v1/token?grant_type=password`, {
            method: 'POST',
            headers: { 'apikey': cfg.key, 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
          });
          const data = await res.json();
          if (!res.ok) {
            setAuthInlineMsg(formatAuthErrorMsg(data.error_description || data.msg || data.message), 'error');
            return;
          }
          persistSavedLoginFields(email, password);
          sbUser = data.user;
          sbToken = data.access_token;
          sbRefreshToken = data.refresh_token || null;
          try { localStorage.setItem(SB_SESSION_KEY, JSON.stringify({ user: sbUser, access_token: sbToken, refresh_token: sbRefreshToken })); } catch (e) {}
          setAuthInlineMsg('', '');
          updateAuthUI();
          await pullFromCloud();
          if (typeof loadUserSubscription === 'function') await loadUserSubscription();
          if (typeof syncReferralProfile === 'function') syncReferralProfile();
          closeAuthModal();
          if (!state.mode) openModeModal(false);
          showToast('¡Sesión iniciada!');
        } catch (e) {
          setAuthInlineMsg('No se pudo conectar con Supabase. Revisa tu conexión o VPN.', 'error');
        }
      });

      function bindEyeToggle(btnId, inputId, iconId) {
        document.getElementById(btnId)?.addEventListener('click', () => {
          const inp = document.getElementById(inputId);
          const ic = document.getElementById(iconId);
          if (!inp) return;
          const show = inp.type === 'password';
          inp.type = show ? 'text' : 'password';
          if (ic) {
            ic.setAttribute('data-lucide', show ? 'eye-off' : 'eye');
            if (window.lucide) lucide.createIcons();
          }
        });
      }
      bindEyeToggle('btn-toggle-signup-pass', 'auth-signup-password', 'icon-signup-eye');
      bindEyeToggle('btn-toggle-signup-pass2', 'auth-signup-password2', 'icon-signup-eye2');

      function setSignupInlineMsg(msg, type) {
        const box = document.getElementById('auth-signup-msg');
        if (!box) return;
        if (!msg) {
          box.classList.add('hidden');
          box.textContent = '';
          return;
        }
        box.textContent = msg;
        box.className = 'rounded-lg border px-3 py-2 text-xs font-medium ' + (
          type === 'error'
            ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
            : type === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
              : 'border-sky-500/40 bg-sky-500/15 text-sky-200'
        );
        box.classList.remove('hidden');
      }

      document.getElementById('btn-auth-signup').addEventListener('click', async () => {
        const cfg = getSbConfig();
        if (!cfg.url || !cfg.key) {
          setSignupInlineMsg('Primero configura tu Project URL y Anon Key de Supabase.', 'error');
          return;
        }
        const username = (document.getElementById('auth-signup-username')?.value || '').trim();
        const refInputVal = (document.getElementById('auth-signup-ref')?.value || '').trim().toUpperCase();
        if (refInputVal) { try { localStorage.setItem(PENDING_REF_KEY, refInputVal); } catch (e) {} }
        const email = (document.getElementById('auth-signup-email')?.value || '').trim().toLowerCase();
        const password = document.getElementById('auth-signup-password')?.value || '';
        const password2 = document.getElementById('auth-signup-password2')?.value || '';
        if (username.length < 2) {
          setSignupInlineMsg('Escribe tu nombre de usuario (mínimo 2 caracteres).', 'error');
          return;
        }
        if (!email || !email.includes('@')) {
          setSignupInlineMsg('Ingresa un correo electrónico válido.', 'error');
          return;
        }
        if (password.length < 6) {
          setSignupInlineMsg('La contraseña debe tener al menos 6 caracteres.', 'error');
          return;
        }
        if (password !== password2) {
          setSignupInlineMsg('Las contraseñas no coinciden. Verifica e intenta de nuevo.', 'error');
          return;
        }
        setSignupInlineMsg('Creando cuenta...', 'info');
        try {
          const res = await fetch(`${cfg.url}/auth/v1/signup`, {
            method: 'POST',
            headers: { 'apikey': cfg.key, 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password, data: { username, full_name: username } })
          });
          const data = await res.json();
          if (!res.ok) {
            setSignupInlineMsg(formatAuthErrorMsg(data.error_description || data.msg || data.message || 'No se pudo crear la cuenta.'), 'error');
            return;
          }
          fetch(`${cfg.url}/functions/v1/telegram`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'apikey': cfg.key,
              'Authorization': `Bearer ${data.access_token || cfg.key}`
            },
            body: JSON.stringify({ type: 'new_user', email: `${username} <${email}>` })
          }).catch(() => {});
          if (data.access_token && data.user) {
            persistSavedLoginFields(email, password);
            sbUser = data.user;
            sbToken = data.access_token;
            sbRefreshToken = data.refresh_token || null;
            try { localStorage.setItem(SB_SESSION_KEY, JSON.stringify({ user: sbUser, access_token: sbToken, refresh_token: sbRefreshToken })); } catch (e) {}
            setSignupInlineMsg('', '');
            updateAuthUI();
            await pushToCloud();
            if (typeof loadUserSubscription === 'function') await loadUserSubscription();
          if (typeof syncReferralProfile === 'function') syncReferralProfile();
            closeAuthModal();
            if (!state.mode) openModeModal(false);
            showToast(`¡Bienvenido, ${username}! Tienes 30 días PRO gratis.`);
          } else {
            setSignupInlineMsg('Cuenta creada. Revisa tu correo para confirmarla y luego inicia sesión.', 'ok');
          }
        } catch (e) {
          setSignupInlineMsg('No se pudo conectar con Supabase. Revisa tu conexión o VPN.', 'error');
        }
      });

      document.getElementById('btn-auth-sync-now').addEventListener('click', async () => {
        await pushToCloud();
        showToast('Cartera respaldada en Supabase.');
      });

      document.getElementById('btn-auth-signout').addEventListener('click', () => {
        sbUser = null;
        sbToken = null;
        referralState = null;
        state = JSON.parse(JSON.stringify(DEFAULT_STATE));
        try {
          localStorage.removeItem(SB_SESSION_KEY);
          localStorage.removeItem(STORAGE_KEY);
        } catch (e) {}
        updateAuthUI();
        renderAll();
        showToast('Sesión cerrada y pantalla limpiada.');
      });

      document.getElementById('btn-pro-open')?.addEventListener('click', () => { closeMobileSidebar(); openProModal(); });
      document.getElementById('btn-unlock-vs2')?.addEventListener('click', () => openProModal());
      document.getElementById('btn-unlock-heatmap')?.addEventListener('click', () => openProModal('El Mapa de Calor del Mercado BVC es exclusivo de PRO.'));
      document.getElementById('btn-close-pro')?.addEventListener('click', closeProModal);
      document.getElementById('pro-modal')?.addEventListener('click', e => { if (e.target.id === 'pro-modal') closeProModal(); });

      document.querySelectorAll('.pro-plan-card').forEach(btn => {
        btn.addEventListener('click', () => {
          selectedProPlan = btn.dataset.proPlan || 'annual';
          document.querySelectorAll('.pro-plan-card').forEach(c => {
            const active = c.dataset.proPlan === selectedProPlan;
            c.classList.toggle('border-2', active);
            c.classList.toggle('border-[#10B981]', active);
            c.classList.toggle('bg-emerald-500/10', active);
            c.classList.toggle('border', !active);
            c.classList.toggle('border-slate-700', !active);
            c.classList.toggle('bg-slate-900/80', !active);
          });
          const p = PRO_PLANS[selectedProPlan];
          const lbl = document.getElementById('lbl-pay-web3-btn');
          if (lbl && p) lbl.textContent = `Pagar ${p.usdt.replace('.', ',')} USDT con MetaMask / TokenPocket`;
        });
      });

      document.getElementById('btn-copy-merchant-wallet')?.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(MERCHANT_WALLET_BEP20);
          showToast('Dirección BEP20 copiada.');
        } catch (e) {
          showToast('Copia manualmente: ' + MERCHANT_WALLET_BEP20);
        }
      });

      async function verifyUsdtBep20Tx(txHash, planCode) {
        const cfg = getSbConfig();
        if (!sbUser || !sbToken) {
          showToast('Inicia sesión primero para acreditar el plan en tu cuenta.', 'error');
          openAuthModal();
          return;
        }
        showToast('Verificando transacción en BNB Smart Chain...');
        try {
          const res = await fetch(`${cfg.url}/functions/v1/verify-usdt-bep20`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'apikey': cfg.key,
              'Authorization': `Bearer ${sbToken}`
            },
            body: JSON.stringify({ tx_hash: txHash.trim(), plan_code: planCode })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || data.error) {
            showToast(data.error || 'No se pudo verificar el pago todavía. Espera unos segundos y reintenta.', 'error');
            return;
          }
          await loadUserSubscription();
          closeProModal();
          showToast(`¡Plan PRO activado (${PRO_PLANS[planCode]?.label || 'PRO'})!`);
        } catch (e) {
          showToast('Error de red al verificar el pago.', 'error');
        }
      }

      document.getElementById('btn-verify-pro-tx')?.addEventListener('click', () => {
        const tx = document.getElementById('pro-tx-hash')?.value.trim();
        if (!tx || !/^0x[a-fA-F0-9]{64}$/.test(tx)) {
          showToast('Pega un TxHash válido (empieza por 0x y tiene 66 caracteres).', 'error');
          return;
        }
        verifyUsdtBep20Tx(tx, selectedProPlan);
      });

      document.getElementById('btn-pay-web3-usdt')?.addEventListener('click', async () => {
        if (!sbUser || !sbToken) {
          showToast('Inicia sesión primero en "Iniciar Sesión" para asociar el pago a tu cuenta.', 'error');
          closeProModal();
          openAuthModal();
          return;
        }
        const eth = window.ethereum;
        if (!eth) {
          showToast('Abre esta web desde el navegador de TokenPocket/MetaMask, o paga enviando a la dirección y pega tu TxHash abajo.', 'error');
          return;
        }
        const plan = PRO_PLANS[selectedProPlan] || PRO_PLANS.annual;
        try {
          const accounts = await eth.request({ method: 'eth_requestAccounts' });
          const from = accounts && accounts[0];
          if (!from) return;
          try {
            await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x38' }] });
          } catch (swErr) {
            if (swErr && swErr.code === 4902) {
              await eth.request({
                method: 'wallet_addEthereumChain',
                params: [{
                  chainId: '0x38',
                  chainName: 'BNB Smart Chain',
                  nativeCurrency: { name: 'BNB', symbol: 'BNB', decimals: 18 },
                  rpcUrls: ['https://bsc-dataseed.binance.org/'],
                  blockExplorerUrls: ['https://bscscan.com/']
                }]
              });
            }
          }
          const toPad = MERCHANT_WALLET_BEP20.toLowerCase().replace(/^0x/, '').padStart(64, '0');
          const amtPad = plan.weiHex.padStart(64, '0');
          const data = '0xa9059cbb' + toPad + amtPad;
          const txHash = await eth.request({
            method: 'eth_sendTransaction',
            params: [{ from, to: USDT_BEP20_CONTRACT, data }]
          });
          if (txHash) {
            const inp = document.getElementById('pro-tx-hash');
            if (inp) inp.value = txHash;
            showToast('Transferencia enviada. Esperando confirmación (~4s)...');
            setTimeout(() => verifyUsdtBep20Tx(txHash, plan.code), 4500);
          }
        } catch (err) {
          showToast((err && err.message) ? err.message : 'Pago cancelado en la wallet.', 'error');
        }
      });
