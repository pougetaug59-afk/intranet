/* =========================================================================
   PIRATES PARADISE OS — Command Palette (Cmd+K / Ctrl+K)
   Fichier autonome, à inclure après app.js
   Aucune dépendance externe.
   ========================================================================= */

(function () {
  'use strict';

  /* ------------------------------------------------------------------
     1. Index searchable — pages, outils, raccourcis
     ------------------------------------------------------------------ */
  const INDEX = [
    // === Pages OS ===
    { type: 'page', title: 'Dashboard',     desc: 'Page d\'accueil, vue d\'ensemble',           href: './index.html',          icon: '🏠', keywords: 'home accueil dashboard' },
    { type: 'page', title: 'CA',            desc: 'Chiffre d\'affaires multi-période',          href: './ca.html',             icon: '💰', keywords: 'chiffre affaires revenue ventes' },
    { type: 'page', title: 'Fréquentation', desc: 'Couverts, fill rate, no-show',               href: './frequentation.html',  icon: '👥', keywords: 'couverts clients fill no-show ticket' },
    { type: 'page', title: 'Alertes',       desc: 'Détection automatique d\'anomalies',         href: './alerts.html',         icon: '🚨', keywords: 'alertes alarmes anomalies notifications' },
    { type: 'page', title: 'Ops du jour',   desc: 'Briefing, checklists, incidents',            href: './ops.html',            icon: '⚓', keywords: 'ops operations service briefing checklist incident' },
    { type: 'page', title: 'Docs',          desc: 'Procédures et fiches de poste',              href: './docs.html',           icon: '📚', keywords: 'docs documents procedures fiches HACCP' },
    { type: 'page', title: 'Outils',        desc: 'Boîte à outils et raccourcis',               href: './tools.html',          icon: '🧰', keywords: 'outils tools liens calculatrice' },
    { type: 'page', title: 'CRM',           desc: 'Fidélité Hey Pongo, segmentation',           href: './crm.html',            icon: '🧭', keywords: 'crm clients fidelite hey pongo loyalty rfm' },
    { type: 'page', title: 'B2B',           desc: 'Pipeline commercial, comptes-clés',          href: './b2b.html',            icon: '🤝', keywords: 'b2b entreprises corporate prospection devis cse' },
    { type: 'page', title: 'RH',            desc: 'Planning, équipe, recognition',              href: './rh.html',             icon: '👤', keywords: 'rh ressources humaines planning equipe paie staff' },
    { type: 'page', title: 'Compta',        desc: 'Exports, factures, P&L',                     href: './finance.html',        icon: '📊', keywords: 'compta comptable finance pnl factures virginie' },
    { type: 'page', title: 'Com',           desc: 'Calendrier éditorial Insta, LinkedIn',       href: './com.html',            icon: '📣', keywords: 'com communication marketing instagram linkedin newsletter' },
    { type: 'page', title: 'Bons cadeaux',  desc: 'Émission, suivi, expiration',                href: './gifts.html',          icon: '🎁', keywords: 'bons cadeaux gift cards' },
    { type: 'page', title: 'Réglages',      desc: 'Utilisateurs, intégrations, seuils',         href: './settings.html',       icon: '⚙️', keywords: 'reglages settings configuration utilisateurs roles' },
    { type: 'page', title: 'Roadmap & To-do', desc: 'État d\'avancement des modules OS',        href: './admin_todo.html',     icon: '📋', keywords: 'roadmap todo modules backlog avancement' },

    // === Outils tiers (raccourcis externes) ===
    { type: 'external', title: 'Zelty (POS)',     desc: 'Caisse et ventes',                     href: 'https://app.zelty.fr/',                              icon: '🛒', keywords: 'zelty pos caisse ventes' },
    { type: 'external', title: 'Zenchef (Résas)', desc: 'Réservations et CRM resto',            href: 'https://manager.zenchef.com/',                       icon: '📅', keywords: 'zenchef reservation booking' },
    { type: 'external', title: 'Sunday',          desc: 'Paiement à table',                     href: 'https://app.sundayapp.com/',                         icon: '☀️', keywords: 'sunday paiement avis' },
    { type: 'external', title: 'Hey Pongo',       desc: 'Programme de fidélité',                href: 'https://app.heypongo.com/',                          icon: '⭐', keywords: 'hey pongo loyalty fidelite' },
    { type: 'external', title: 'Canva',           desc: 'Design assets et decks',               href: 'https://www.canva.com/',                             icon: '🎨', keywords: 'canva design visuels deck' },
    { type: 'external', title: 'n8n',             desc: 'Workflows et automatisations',         href: 'https://n8n.io/',                                    icon: '⚡', keywords: 'n8n workflow automation' },
    { type: 'external', title: 'Google Drive',    desc: 'Documents partagés',                   href: 'https://drive.google.com/',                          icon: '☁️', keywords: 'drive google docs sheets' },
    { type: 'external', title: 'Rtable',          desc: 'Base de données / Airtable-like',      href: 'https://www.rtable.io/',                             icon: '🗃️', keywords: 'rtable airtable database' },

    // === Actions rapides ===
    { type: 'action', title: 'Imprimer cette page',     desc: 'Ctrl+P / Cmd+P',                  action: 'print',          icon: '🖨️', keywords: 'imprimer print pdf export' },
    { type: 'action', title: 'Copier l\'URL actuelle',  desc: 'Dans le presse-papier',           action: 'copy-url',       icon: '🔗', keywords: 'copier url lien partage' },
    { type: 'action', title: 'Recharger la page',       desc: 'Forcer un rafraîchissement',      action: 'reload',         icon: '🔄', keywords: 'reload refresh recharger' }
  ];

  /* ------------------------------------------------------------------
     2. Fuzzy match léger (sans dépendance)
     ------------------------------------------------------------------ */
  function score(query, item) {
    if (!query) return 1; // tout match si vide
    const q = query.toLowerCase().trim();
    const haystack = (item.title + ' ' + (item.desc || '') + ' ' + (item.keywords || '')).toLowerCase();

    // Match exact prefix → score max
    if (item.title.toLowerCase().startsWith(q)) return 100;
    // Mot complet présent dans le titre
    if (item.title.toLowerCase().split(/\s+/).some(w => w.startsWith(q))) return 80;
    // Substring dans titre
    if (item.title.toLowerCase().includes(q)) return 60;
    // Substring dans desc + keywords
    if (haystack.includes(q)) return 40;

    // Fuzzy : toutes les lettres de la query dans l'ordre
    let i = 0;
    for (const ch of haystack) {
      if (ch === q[i]) i++;
      if (i === q.length) return 20;
    }
    return 0;
  }

  /* ------------------------------------------------------------------
     3. Construction de la modale
     ------------------------------------------------------------------ */
  let modal, input, listEl, items = [], activeIdx = 0;
  let isOpen = false;

  function buildModal() {
    if (modal) return;

    modal = document.createElement('div');
    modal.id = 'cmdk-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-label', 'Recherche globale');
    modal.innerHTML = `
      <div class="cmdk-overlay"></div>
      <div class="cmdk-panel">
        <div class="cmdk-input-wrap">
          <span class="cmdk-search-icon">🔎</span>
          <input class="cmdk-input" type="text" placeholder="Rechercher une page, un outil, une action..." autocomplete="off" />
          <span class="cmdk-kbd-hint">Esc pour fermer</span>
        </div>
        <div class="cmdk-list" role="listbox"></div>
        <div class="cmdk-footer">
          <span><span class="cmdk-kbd">↑</span><span class="cmdk-kbd">↓</span> naviguer</span>
          <span><span class="cmdk-kbd">↵</span> ouvrir</span>
          <span><span class="cmdk-kbd">Esc</span> fermer</span>
          <span class="cmdk-spacer"></span>
          <span class="cmdk-brand">Pirates Paradise OS</span>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    input = modal.querySelector('.cmdk-input');
    listEl = modal.querySelector('.cmdk-list');

    input.addEventListener('input', () => {
      activeIdx = 0;
      render(input.value);
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeIdx = Math.min(activeIdx + 1, items.length - 1);
        renderActive();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeIdx = Math.max(activeIdx - 1, 0);
        renderActive();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (items[activeIdx]) trigger(items[activeIdx]);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
    });

    modal.querySelector('.cmdk-overlay').addEventListener('click', close);

    injectStyles();
  }

  function injectStyles() {
    if (document.getElementById('cmdk-styles')) return;
    const style = document.createElement('style');
    style.id = 'cmdk-styles';
    style.textContent = `
      #cmdk-modal {
        position: fixed; inset: 0;
        z-index: 9999;
        display: none;
        align-items: flex-start;
        justify-content: center;
        padding-top: 12vh;
      }
      #cmdk-modal.open { display: flex; }
      .cmdk-overlay {
        position: fixed; inset: 0;
        background: rgba(18, 21, 37, 0.45);
        backdrop-filter: blur(6px);
        -webkit-backdrop-filter: blur(6px);
      }
      .cmdk-panel {
        position: relative;
        z-index: 1;
        width: min(640px, 90vw);
        background: #FFFCF3;
        border: 1px solid rgba(18, 21, 37, 0.10);
        border-radius: 16px;
        box-shadow: 0 20px 60px rgba(18, 21, 37, 0.30);
        overflow: hidden;
        animation: cmdk-pop .14s ease-out;
        font-family: 'Inter', -apple-system, system-ui, sans-serif;
      }
      @keyframes cmdk-pop {
        from { transform: translateY(-6px) scale(0.985); opacity: 0; }
        to   { transform: none; opacity: 1; }
      }
      .cmdk-input-wrap {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 14px 18px;
        border-bottom: 1px solid rgba(18, 21, 37, 0.06);
      }
      .cmdk-search-icon { font-size: 16px; color: #6B7494; }
      .cmdk-input {
        flex: 1;
        border: none;
        background: transparent;
        outline: none;
        font-size: 15px;
        color: #121525;
        font-family: inherit;
      }
      .cmdk-input::placeholder { color: #9098B4; }
      .cmdk-kbd-hint { font-size: 11px; color: #9098B4; }
      .cmdk-list {
        max-height: 50vh;
        overflow-y: auto;
        padding: 6px;
      }
      .cmdk-section {
        font-size: 10px;
        text-transform: uppercase;
        letter-spacing: 0.16em;
        color: #9098B4;
        font-weight: 600;
        padding: 10px 12px 6px;
      }
      .cmdk-item {
        display: grid;
        grid-template-columns: 32px 1fr auto;
        gap: 12px;
        align-items: center;
        padding: 10px 12px;
        border-radius: 8px;
        cursor: pointer;
      }
      .cmdk-item:hover, .cmdk-item.active {
        background: rgba(246, 150, 20, 0.10);
      }
      .cmdk-item.active .cmdk-item-title { color: #D87A0A; font-weight: 600; }
      .cmdk-item-icon {
        width: 32px; height: 32px;
        display: grid; place-items: center;
        background: rgba(18, 21, 37, 0.04);
        border-radius: 8px;
        font-size: 16px;
      }
      .cmdk-item-title { font-size: 14px; color: #121525; font-weight: 500; }
      .cmdk-item-desc { font-size: 12px; color: #6B7494; margin-top: 2px; }
      .cmdk-item-type {
        font-size: 10px;
        text-transform: uppercase;
        letter-spacing: 0.12em;
        color: #9098B4;
        padding: 3px 8px;
        background: rgba(18, 21, 37, 0.04);
        border-radius: 999px;
      }
      .cmdk-empty {
        padding: 30px 18px;
        text-align: center;
        color: #6B7494;
        font-size: 13px;
      }
      .cmdk-footer {
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 10px 18px;
        border-top: 1px solid rgba(18, 21, 37, 0.06);
        font-size: 11px;
        color: #6B7494;
      }
      .cmdk-spacer { flex: 1; }
      .cmdk-kbd {
        font-family: 'JetBrains Mono', ui-monospace, monospace;
        font-size: 10px;
        padding: 2px 6px;
        background: rgba(18, 21, 37, 0.06);
        border: 1px solid rgba(18, 21, 37, 0.08);
        border-radius: 4px;
        color: #2D3554;
        margin-right: 4px;
      }
      .cmdk-brand {
        font-size: 10px;
        text-transform: uppercase;
        letter-spacing: 0.14em;
        color: #D87A0A;
        font-weight: 600;
      }
      @media (max-width: 720px) {
        #cmdk-modal { padding-top: 8vh; }
        .cmdk-panel { width: 94vw; }
        .cmdk-footer { flex-wrap: wrap; gap: 10px; font-size: 10px; }
      }
    `;
    document.head.appendChild(style);
  }

  /* ------------------------------------------------------------------
     4. Rendu de la liste
     ------------------------------------------------------------------ */
  function render(query) {
    const scored = INDEX
      .map(item => ({ item, s: score(query, item) }))
      .filter(x => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .map(x => x.item);

    items = scored;

    if (items.length === 0) {
      listEl.innerHTML = '<div class="cmdk-empty">Aucun résultat pour « ' + escapeHtml(query) + ' »</div>';
      return;
    }

    // Grouper par type
    const groups = {};
    items.forEach((it, idx) => {
      const k = it.type;
      if (!groups[k]) groups[k] = [];
      groups[k].push({ ...it, _globalIdx: idx });
    });

    const ORDER = ['page', 'external', 'action'];
    const LABELS = { page: 'Pages OS', external: 'Outils tiers', action: 'Actions rapides' };

    let html = '';
    ORDER.forEach(type => {
      if (!groups[type]) return;
      html += `<div class="cmdk-section">${LABELS[type]}</div>`;
      groups[type].forEach(it => {
        html += `
          <div class="cmdk-item" data-idx="${it._globalIdx}" role="option">
            <div class="cmdk-item-icon">${it.icon || '·'}</div>
            <div class="cmdk-item-info">
              <div class="cmdk-item-title">${escapeHtml(it.title)}</div>
              <div class="cmdk-item-desc">${escapeHtml(it.desc || '')}</div>
            </div>
            <span class="cmdk-item-type">${it.type === 'external' ? 'Externe' : (it.type === 'action' ? 'Action' : 'Page')}</span>
          </div>
        `;
      });
    });

    listEl.innerHTML = html;

    // Click handlers
    listEl.querySelectorAll('.cmdk-item').forEach(el => {
      el.addEventListener('click', () => {
        const idx = parseInt(el.dataset.idx, 10);
        if (items[idx]) trigger(items[idx]);
      });
      el.addEventListener('mouseenter', () => {
        activeIdx = parseInt(el.dataset.idx, 10);
        renderActive();
      });
    });

    renderActive();
  }

  function renderActive() {
    listEl.querySelectorAll('.cmdk-item').forEach(el => {
      const idx = parseInt(el.dataset.idx, 10);
      el.classList.toggle('active', idx === activeIdx);
      if (idx === activeIdx) {
        // Scroll dans la vue
        const r = el.getBoundingClientRect();
        const lr = listEl.getBoundingClientRect();
        if (r.bottom > lr.bottom) el.scrollIntoView({ block: 'nearest' });
        if (r.top < lr.top) el.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  /* ------------------------------------------------------------------
     5. Trigger d'un item
     ------------------------------------------------------------------ */
  function trigger(item) {
    if (item.type === 'page') {
      window.location.href = item.href;
    } else if (item.type === 'external') {
      window.open(item.href, '_blank', 'noopener,noreferrer');
      close();
    } else if (item.type === 'action') {
      if (item.action === 'print')    window.print();
      if (item.action === 'reload')   window.location.reload();
      if (item.action === 'copy-url') {
        navigator.clipboard?.writeText(window.location.href).catch(() => {});
        flashOK('URL copiée');
      }
      close();
    }
  }

  function flashOK(msg) {
    const t = document.createElement('div');
    t.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#052644;color:#FBF5E5;padding:10px 18px;border-radius:8px;font-size:13px;z-index:10000;box-shadow:0 10px 30px rgba(0,0,0,0.30);font-family:Inter,sans-serif;';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 1800);
  }

  /* ------------------------------------------------------------------
     6. Open / Close
     ------------------------------------------------------------------ */
  function open() {
    buildModal();
    modal.classList.add('open');
    isOpen = true;
    input.value = '';
    activeIdx = 0;
    render('');
    setTimeout(() => input.focus(), 30);
    document.body.style.overflow = 'hidden';
  }

  function close() {
    if (!modal) return;
    modal.classList.remove('open');
    isOpen = false;
    document.body.style.overflow = '';
  }

  /* ------------------------------------------------------------------
     7. Bindings clavier + clic sur la searchbox
     ------------------------------------------------------------------ */
  document.addEventListener('keydown', (e) => {
    // Cmd+K (Mac) ou Ctrl+K (Win/Linux)
    if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      isOpen ? close() : open();
    }
  });

  // Clic sur n'importe quelle searchbox de la topbar ouvre la palette
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('#cmdkTrigger, .searchbox').forEach(el => {
      el.style.cursor = 'pointer';
      el.addEventListener('click', (e) => {
        e.preventDefault();
        open();
      });
    });
  });

  // Helper public si besoin
  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  }

  // Exposer pour debug
  window.PP_CMDK = { open, close };
})();
