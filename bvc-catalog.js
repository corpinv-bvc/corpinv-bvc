// ==========================================
// 1. CATÁLOGO BVC, LOGOS, SECTORES Y ESTADO BASE
// ==========================================
      var KNOWN_NAMES = {
        'BVCC': 'Bolsa de Valores de Caracas',
        'MVZ.B': 'Mercantil Serv. Financieros B',
        'MVZ.A': 'Mercantil Serv. Financieros A',
        'RST.B': 'Ron Santa Teresa Clase B',
        'RST': 'Ron Santa Teresa',
        'BPV': 'Banco Provincial',
        'BNC': 'Banco Nacional de Crédito',
        'BVL': 'Banco de Venezuela',
        'ABC.A': 'Bancaribe Clase A',
        'ABC.B': 'Bancaribe Clase B',
        'ARC.A': 'Arca Inmuebles y Valores A',
        'ARC.B': 'Arca Inmuebles y Valores B',
        'CCP.B': 'Clabe Capital Clase B',
        'CCR': 'Cerámica Carabobo',
        'CCR.O': 'Cerámica Carabobo Serie O',
        'CGQ': 'Corporación Grupo Químico',
        'CRM.A': 'Corimon Clase A',
        'DOM': 'Domínguez & Cía.',
        'EFE': 'Productos EFE',
        'ENV': 'Envases Venezolanos',
        'FNC': 'Fábrica Nacional de Cementos',
        'FNV': 'Fábrica Nacional de Vidrios',
        'GMC.B': 'Grupo Mantra Clase B',
        'GZL': 'Grupo Zuliano',
        'ICP.B': 'Inversiones Crecepymes Clase B',
        'IVC.A': 'Invaca Clase A',
        'IVC.B': 'Invaca Clase B',
        'MPA': 'Manpa',
        'MTC.B': 'Montesco Clase B',
        'MVZ.A': 'Mercantil Serv. Financieros A',
        'MVZ.B': 'Mercantil Serv. Financieros B',
        'PCP.B': 'Fondo Petrolia Clase B',
        'PGR': 'Proagro',
        'PIV.A': 'Pivca Clase A',
        'PIV.B': 'Pivca Clase B',
        'PTN': 'Protinal',
        'RST': 'Ron Santa Teresa',
        'RST.B': 'Ron Santa Teresa Clase B',
        'SVS': 'Sivensa',
        'TDV.D': 'CANTV Clase D',
        'TPG': 'Telares de Palo Grande',
        'VNA.B': 'Venealterna Clase B',
        'VMV.B': 'Venezuela Mobility Ventures Clase B',
        'ALZ.B': 'Alalza Inversiones Clase B',
        'FFV.A': 'Fivenca Fondo Cap. Privado A',
        'FFV.B': 'Fivenca Fondo Cap. Privado B',
        'IMP.A': 'Impulsa Venture Capital A',
        'IMP.B': 'Impulsa Venture Capital B',
        '1PGR': 'Proagro (Serie 1)'
      };

      function getDynamicBvcEntries() {
        const merged = new Map(Object.entries(KNOWN_NAMES));
        try {
          const marketRows = (typeof state !== 'undefined' && state && Array.isArray(state.marketPricesList))
            ? state.marketPricesList
            : [];
          marketRows.forEach(row => {
            const tk = String(row && row.ticker || '').toUpperCase().trim();
            if (!tk) return;
            const label = String((row && (row.name || row.title || row.empresa)) || merged.get(tk) || tk).trim();
            merged.set(tk, label);
          });
        } catch (e) {}
        return Array.from(merged.entries());
      }

      function populateBvcSelects() {
        const entries = getDynamicBvcEntries();
        const validSet = new Set(entries.map(([t]) => t));
        document.querySelectorAll('.bvc-ticker-select').forEach(sel => {
          const prev = sel.value;
          sel.innerHTML = entries.map(([t, n]) => `<option value="${t}">${t} — ${n}</option>`).join('');
          if (prev && validSet.has(prev)) sel.value = prev;
        });
      }

      var DEFAULT_STATE = {
        mode: null, // 'DCA' | 'FREE'
        dcaAmount: null,
        macro: {
          bcv: 924.3534,
          parallel: 1106.98,
          ibc: 9667.93
        },
        holdings: [],
        trades: [],
        snapshots: [
          { date: '2026-06-09', ibc: 5562.90, portfolioBs: 0 },
          { date: '2026-06-19', ibc: 5601.96, portfolioBs: 0 },
          { date: '2026-06-23', ibc: 5727.00, portfolioBs: 0 },
          { date: '2026-06-30', ibc: 5478.02, portfolioBs: 0 },
          { date: '2026-07-31', ibc: 5134.46, portfolioBs: 0 },
          { date: '2026-08-31', ibc: 5588.28, portfolioBs: 0 },
          { date: '2026-09-22', ibc: 7247.61, portfolioBs: 0 },
          { date: '2026-09-30', ibc: 7257.00, portfolioBs: 0 },
          { date: '2026-10-13', ibc: 9385.56, portfolioBs: 0 },
          { date: '2026-10-16', ibc: 9907.90, portfolioBs: 0 },
          { date: '2026-10-30', ibc: 8483.27, portfolioBs: 0 },
          { date: '2026-11-06', ibc: 8351.09, portfolioBs: 0 },
          { date: '2026-11-13', ibc: 8745.52, portfolioBs: 0 },
          { date: '2026-11-17', ibc: 9009.34, portfolioBs: 0 },
          { date: '2026-11-20', ibc: 9157.61, portfolioBs: 0 },
          { date: '2026-11-25', ibc: 9584.94, portfolioBs: 0 },
          { date: '2026-11-26', ibc: 9667.93, portfolioBs: 0 }
        ],
        dividends: []
      };

      var COMPANY_LOGOS = {"ABC.A": "data:image/png;base64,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"};

      function getCompanyLogoHtml(ticker, size = 'md') {
        const t = (ticker || '').toUpperCase();
        const isSm = size === 'sm';
        const dim = isSm ? 'h-4 w-4' : 'h-9 w-9';
        if (COMPANY_LOGOS[t]) {
          return `<img src="${COMPANY_LOGOS[t]}" alt="${t}" class="${dim} shrink-0 rounded-full bg-white object-contain ${isSm ? 'p-0' : 'p-0.5'} ring-1 ring-slate-700" />`;
        }
        const initials = t.replace(/\.[A-Z]$/, '').slice(0, 3);
        return `<div class="flex ${dim} shrink-0 items-center justify-center rounded-full bg-slate-800 ${isSm ? 'text-[7px]' : 'text-[10px]'} font-extrabold text-white ring-1 ring-slate-700">${initials}</div>`;
      }


      var TICKER_SECTORS = {
        BPV: 'Banca y Finanzas', BNC: 'Banca y Finanzas', BVL: 'Banca y Finanzas',
        'ABC.A': 'Banca y Finanzas', 'ABC.B': 'Banca y Finanzas',
        'MVZ.A': 'Banca y Finanzas', 'MVZ.B': 'Banca y Finanzas',
        BVCC: 'Mercado de Valores', 'CCP.B': 'Mercado de Valores', 'ICP.B': 'Mercado de Valores',
        'IVC.A': 'Inmobiliario y Valores', 'IVC.B': 'Inmobiliario y Valores',
        'ARC.A': 'Inmobiliario y Valores', 'ARC.B': 'Inmobiliario y Valores',
        'GMC.B': 'Inmobiliario y Valores', 'MTC.B': 'Inmobiliario y Valores',
        'PIV.A': 'Inmobiliario y Valores', 'PIV.B': 'Inmobiliario y Valores',
        'VNA.B': 'Inmobiliario y Valores',
        'VMV.B': 'Telecom y Energía',
        RST: 'Alimentos y Bebidas', 'RST.B': 'Alimentos y Bebidas', EFE: 'Alimentos y Bebidas',
        PGR: 'Alimentos y Bebidas', '1PGR': 'Alimentos y Bebidas', PTN: 'Alimentos y Bebidas',
        CCR: 'Industria y Manufactura', 'CCR.O': 'Industria y Manufactura',
        CGQ: 'Industria y Manufactura', 'CRM.A': 'Industria y Manufactura',
        DOM: 'Industria y Manufactura', ENV: 'Industria y Manufactura', FNC: 'Industria y Manufactura',
        FNV: 'Industria y Manufactura', MPA: 'Industria y Manufactura', SVS: 'Industria y Manufactura',
        TPG: 'Industria y Manufactura',
        'TDV.D': 'Telecom y Energía', 'PCP.B': 'Telecom y Energía', GZL: 'Industria y Manufactura',
        'ALZ.B': 'Inmobiliario y Valores', 'FFV.A': 'Mercado de Valores', 'FFV.B': 'Mercado de Valores',
        'IMP.A': 'Mercado de Valores', 'IMP.B': 'Mercado de Valores'
      };

      var SECTOR_COLORS = {
        'Banca y Finanzas': '#2563EB',
        'Alimentos y Bebidas': '#10B981',
        'Mercado de Valores': '#D97706',
        'Industria y Manufactura': '#0EA5E9',
        'Telecom y Energía': '#6366F1',
        'Inmobiliario y Valores': '#8B5CF6',
        'Otros': '#94A3B8'
      };

      var FALLBACK_BVC_PRICES = {
        'ABC.A': 2750.00, 'ABC.B': 2750.00, 'ARC.A': 1305.00, 'ARC.B': 1305.00,
        'BNC': 232.10, 'BPV': 3050.00, 'BVCC': 915.01,
        'BVL': 2000.00, 'CCP.B': 660.00, 'CCR': 8957.66, 'CCR.O': 8957.66,
        'CGQ': 2521.00, 'CRM.A': 720.00,
        'DOM': 1194.98, 'EFE': 118.50, 'ENV': 1148.99, 'FNC': 2125.00, 'FNV': 81.00,
        'GMC.B': 8000.00, 'GZL': 1300.01, 'ICP.B': 115.30, 'IVC.A': 1599.99, 'IVC.B': 870.00,
        'MPA': 170.00, 'MTC.B': 395.00, 'MVZ.A': 14299.00, 'MVZ.B': 9120.00, 'PCP.B': 200.02,
        'PGR': 184.00, '1PGR': 184.00, 'PIV.A': 51899.00, 'PIV.B': 51899.00,
        'PTN': 1400.00, 'RST': 715.00, 'RST.B': 550.00,
        'SVS': 1355.00, 'TDV.D': 1095.00, 'TPG': 11.90, 'VNA.B': 48.50, 'VMV.B': 219.87
      };

      function getLivePriceBs(ticker) {
        const tk = (ticker || '').toUpperCase().trim();
        if (typeof state !== 'undefined' && state && Array.isArray(state.marketPricesList)) {
          const found = state.marketPricesList.find(x => String(x.ticker || '').toUpperCase().trim() === tk && Number(x.price_bs) > 0);
          if (found) return Number(found.price_bs);
        }
        const h = (typeof state !== 'undefined' && state && Array.isArray(state.holdings))
          ? state.holdings.find(x => String(x.ticker || '').toUpperCase().trim() === tk && Number(x.currentPrice) > 0)
          : null;
        if (h) return Number(h.currentPrice);
        return FALLBACK_BVC_PRICES[tk] || 0;
      }