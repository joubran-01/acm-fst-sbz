/* ==========================================================================
   ACM FST-SBZ — Espace membre complet (Dashboard, Profil, Missions, Équipe,
   Forums, Annuaire, Inscriptions technicien, Recrutement RH, Éditeur accueil)
   Sécurité : RLS Supabase côté serveur ; l'UI n'est qu'une couche d'affichage.
   ========================================================================== */
(function () {
  "use strict";

  const A = window.ACM;
  const esc = A.escapeHtml;
  const root = document.getElementById("portal-root");
  const toastEl = document.getElementById("portal-toast");
  const modal = document.getElementById("portal-modal");
  const modalContent = document.getElementById("portal-modal-content");

  const S = {
    db: null, user: null, profile: null,
    posts: [], profiles: [], teamLinks: [], missions: [], comments: [], events: [],
    forums: [], messages: [], applications: [], siteContent: {}, activity: [],
    view: "dashboard", forumId: null, appFilter: "new", forumChannel: null
  };

  const ROLE_LABELS = {
    technicien: "Technicien du club",
    admin_bureau: "Bureau (direction)",
    bureau: "Membre du bureau",
    assistant: "Assistant",
    membre_actif: "Membre actif"
  };
  const STATUS_LABELS = {
    todo: "À faire", in_progress: "En cours", done: "Terminée",
    new: "Nouvelle", forwarded_to_rh: "Transmise à RH", in_review: "En examen",
    accepted: "Acceptée", rejected: "Refusée"
  };
  const PRIORITY_LABELS = { low: "Basse", medium: "Moyenne", high: "Haute" };
  const ICONS = {
    dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>',
    profile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/></svg>',
    missions: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
    team: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="7" r="3"/><path d="M3 21v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2"/><path d="M16 3.13a3 3 0 0 1 0 5.75M21 21v-2a5 5 0 0 0-4-4.9"/></svg>',
    directory: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/></svg>',
    forum: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
    inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    key: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/></svg>',
    activity: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12h4l3-9 4 18 3-9h4"/></svg>'
  };

  /* ---------- Helpers ---------- */
  function toast(msg, isError) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.className = "portal-toast show" + (isError ? " error" : "");
    setTimeout(() => toastEl.classList.remove("show"), 3500);
  }
  async function action(fn, okMsg) {
    try {
      const res = await fn();
      if (okMsg) toast(okMsg);
      return res;
    } catch (err) {
      toast(err.message || "Une erreur est survenue", true);
      throw err;
    }
  }
  function openModal(html) {
    if (!modal) return;
    modalContent.innerHTML = html;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
  }
  function closeModal() {
    if (!modal) return;
    modal.hidden = true;
    modalContent.innerHTML = "";
    document.body.style.overflow = "";
  }
  if (modal) modal.addEventListener("click", e => { if (e.target.hasAttribute("data-close-modal")) closeModal(); });
  window.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });

  function isTech() { return S.profile && S.profile.role === "technicien"; }
  function isAdminBureau() { return S.profile && S.profile.role === "admin_bureau"; }
  function isBureau() { return S.profile && (S.profile.role === "bureau" || isAdminBureau() || isTech()); }
  function isRH() { return S.profile && S.profile.post_id === "responsable_rh"; }
  function isAssistant() { return S.profile && S.profile.role === "assistant"; }
  function canManageEvents() {
    return isTech() || (S.profile && (S.profile.post_id === "president" || S.profile.post_id === "vice_president"));
  }
  function normalizePhone(v) { return String(v || "").replace(/[\s.\-()]/g, ""); }
  function isValidPhone216(v) { return /^\+216\d{8}$/.test(normalizePhone(v)); }
  function postLabel(id) { const p = S.posts.find(x => x.id === id); return p ? p.label : id || "—"; }
  function profileById(id) { return S.profiles.find(p => p.id === id); }
  function avatarHTML(p, cls) {
    const initials = ((p.first_name || "A")[0] + (p.last_name || "C")[0]).toUpperCase();
    return '<span class="portal-avatar ' + (cls || "") + '">' +
      (p.avatar_url ? '<img src="' + esc(p.avatar_url) + '" alt="">' : esc(initials)) + '</span>';
  }
  function badge(text, tone) { return '<span class="p-badge ' + (tone || "") + '">' + esc(text) + '</span>'; }
  function emptyState(title, sub, btn) {
    return '<div class="p-empty"><strong>' + esc(title) + '</strong><span>' + esc(sub || "") + '</span>' +
      (btn ? '<div style="margin-top:.9rem">' + btn + '</div>' : "") + '</div>';
  }

  /* ---------- Load data ---------- */
  async function loadAll() {
    const db = S.db;
    const requests = [
      db.from("posts").select("*").order("sort_order"),
      db.from("profiles").select("*").eq("status", "active").order("first_name"),
      db.from("team_links").select("*"),
      db.from("missions").select("*").order("created_at", { ascending: false }),
      db.from("forums").select("*").order("created_at"),
      db.from("forum_messages").select("*").order("created_at", { ascending: false }).limit(300),
      db.from("activity_log").select("*").order("created_at", { ascending: false }).limit(100),
      db.from("site_content").select("*"),
      db.from("events").select("*").order("event_date", { ascending: false, nullsFirst: false })
    ];
    const res = await Promise.all(requests);
    S.posts = res[0].data || [];
    S.profiles = res[1].data || [];
    S.teamLinks = res[2].data || [];
    S.missions = res[3].data || [];
    S.forums = res[4].data || [];
    S.messages = res[5].data || [];
    S.activity = res[6].data || [];
    const sc = (res[7].data || []).find(x => x.key === "home");
    S.siteContent = sc ? sc.value : {};
    S.events = res[8] && res[8].data ? res[8].data : [];

    if (isTech() || isRH()) {
      const { data } = await db.from("applications").select("*").order("created_at", { ascending: false }).limit(500);
      S.applications = data || [];
    } else {
      S.applications = [];
    }
    // Profil frais (après mise à jour éventuelle)
    const { data: prof } = await db.from("profiles").select("*").eq("id", S.user.id).single();
    if (prof) S.profile = prof;
  }

  function accessibleForums() {
    return S.forums.filter(f => {
      if (f.kind === "general") return true;
      if (isTech()) return true;
      if (f.owner_id === S.user.id) return true;
      const managerLinks = S.teamLinks.filter(l => l.assistant_id === S.user.id).map(l => l.manager_id);
      return managerLinks.includes(f.owner_id);
    });
  }

  function accessibleMissions() {
    return S.missions.filter(m => {
      if (isTech() || isAdminBureau() || m.scope_manager_id === null) return true;
      if (m.scope_manager_id === S.user.id || m.created_by === S.user.id || m.assigned_to === S.user.id) return true;
      const linkedManagers = S.teamLinks.filter(l => l.assistant_id === S.user.id).map(l => l.manager_id);
      return linkedManagers.includes(m.scope_manager_id);
    });
  }

  /* ---------- Navigation ---------- */
  function navItems() {
    const items = [
      { id: "dashboard", label: "Tableau de bord", icon: ICONS.dashboard },
      { id: "profile", label: "Mon profil", icon: ICONS.profile },
      { id: "my-missions", label: "Mes missions", icon: ICONS.missions },
      { id: "missions", label: isBureau() ? "Gérer les missions" : "Missions du club", icon: ICONS.missions }
    ];
    if (canManageEvents()) items.push({ id: "events-admin", label: "Événements & Compétitions", icon: ICONS.edit });
    if (isBureau() || isAssistant()) items.push({ id: "team", label: isAssistant() ? "Mon responsable" : "Mon équipe", icon: ICONS.team });
    items.push({ id: "directory", label: "Annuaire", icon: ICONS.directory });
    items.push({ id: "forum", label: "Forums", icon: ICONS.forum });
    items.push({ id: "activity", label: "Activité", icon: ICONS.activity });
    if (isTech()) {
      const newApps = S.applications.filter(a => a.status === "new").length;
      items.push({ id: "applications", label: "Inscriptions", icon: ICONS.inbox, badge: newApps || null });
      items.push({ id: "site-editor", label: "Éditeur de l'accueil", icon: ICONS.edit });
      items.push({ id: "posts", label: "Postes & membres", icon: ICONS.key });
    }
    if (isRH()) items.push({ id: "recruitment", label: "Recrutement RH", icon: ICONS.inbox, badge: S.applications.filter(a => a.status === "forwarded_to_rh").length || null });
    return items;
  }

  function renderShell() {
    const nav = navItems();
    const p = S.profile;
    root.innerHTML =
      '<div class="portal-shell">' +
        '<aside class="portal-side" id="portal-side">' +
          '<a href="../index.html" class="portal-brand" style="text-decoration:none;color:inherit">' +
            '<img src="../assets/logo.png" alt="Logo ACM FST-SBZ">' +
            '<div><strong>ACM FST-SBZ</strong><small>Espace membre</small></div>' +
          '</a>' +
          '<div class="portal-user">' + avatarHTML(p) +
            '<div class="portal-user-meta"><strong>' + esc(p.full_name) + '</strong><span>' + esc(postLabel(p.post_id)) + '</span></div>' +
          '</div>' +
          '<nav class="portal-nav" aria-label="Menu espace membre">' +
            '<div class="portal-nav-label">Mon espace</div>' +
            nav.map(n => '<button type="button" data-view="' + n.id + '" class="' + (S.view === n.id ? "active" : "") + '">' + n.icon + '<span>' + esc(n.label) + '</span>' + (n.badge ? '<span class="nav-badge">' + n.badge + '</span>' : "") + '</button>').join("") +
          '</nav>' +
          '<div class="portal-side-foot">' +
            '<a href="../index.html">← Retour au site public</a>' +
            '<button type="button" id="portal-logout">Se déconnecter</button>' +
          '</div>' +
        '</aside>' +
        '<div class="portal-main">' +
          '<div class="portal-top">' +
            '<div class="p-row"><button type="button" id="portal-menu-btn" class="portal-menu-btn" aria-label="Menu">☰</button>' +
              '<div><h1 id="portal-title"></h1><p id="portal-subtitle"></p></div>' +
            '</div>' +
            '<div class="p-row">' + badge(postLabel(p.post_id), "amber") + avatarHTML(p) + '</div>' +
          '</div>' +
          '<div class="portal-content" id="portal-content"></div>' +
        '</div>' +
      '</div>';

    root.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click", () => {
      S.view = b.dataset.view;
      renderShell();
      renderView();
      document.getElementById("portal-side")?.classList.remove("open");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }));
    document.getElementById("portal-logout").addEventListener("click", async () => {
      await S.db.auth.signOut();
      window.location.href = "../login.html";
    });
    document.getElementById("portal-menu-btn").addEventListener("click", () => {
      document.getElementById("portal-side").classList.toggle("open");
    });
  }

  function setHeader(title, subtitle) {
    document.getElementById("portal-title").textContent = title;
    document.getElementById("portal-subtitle").textContent = subtitle || "";
  }

  function renderView() {
    const content = document.getElementById("portal-content");
    const v = S.view;
    const titles = {
      dashboard: ["Tableau de bord", "Votre espace personnel — contenu à personnaliser selon vos missions"],
      profile: ["Mon profil", "Photo de profil, informations personnelles et mot de passe"],
      "my-missions": ["Mes missions", "Les tâches qui vous sont assignées"],
      missions: [isBureau() ? "Gérer les missions" : "Missions du club", (isAdminBureau() || isTech()) ? "Assignez des missions à chaque membre du bureau et suivez leur avancement" : isBureau() ? "Créez et suivez les missions de votre équipe" : "Missions communes du club"],
      team: [isAssistant() ? "Mon responsable" : "Mon équipe", isAssistant() ? "Le membre du bureau auquel vous êtes rattaché" : "Vos assistants rattachés"],
      directory: ["Annuaire des membres", "Bureau, assistants et membres actifs"],
      forum: ["Forums", "Échanges entre tous les membres et discussions privées de chaque pôle"],
      activity: ["Activité", "Journal des actions récentes"],
      applications: ["Inscriptions du site", "Seul le technicien peut les voir et les transmettre à la Responsable RH"],
      recruitment: ["Recrutement RH", "Inscriptions transmises par le technicien"],
      "site-editor": ["Éditeur de l'accueil", "Modifiez tout le contenu de index.html (technicien uniquement)"],
      "events-admin": ["Événements & Compétitions", "Publier sur le site, suivre les publications et aperçu des événements anciens"],
      posts: ["Postes & membres", "Libérer un poste unique lors d'un changement ou à l'année suivante"]
    };
    setHeader((titles[v] || ["Espace membre", ""])[0], (titles[v] || ["Espace membre", ""])[1]);

    switch (v) {
      case "dashboard": renderDashboard(content); break;
      case "profile": renderProfile(content); break;
      case "my-missions": renderMyMissions(content); break;
      case "missions": renderMissions(content); break;
      case "team": renderTeam(content); break;
      case "directory": renderDirectory(content); break;
      case "forum": renderForums(content); break;
      case "activity": renderActivity(content); break;
      case "applications": renderApplications(content); break;
      case "recruitment": renderRecruitment(content); break;
      case "site-editor": renderSiteEditor(content); break;
      case "events-admin": renderEventsAdmin(content); break;
      case "posts": renderPosts(content); break;
      default: content.innerHTML = emptyState("Vue introuvable", "");
    }
  }

  /* ---------- DASHBOARD ---------- */
  function renderDashboard(el) {
    const myMissions = S.missions.filter(m => m.assigned_to === S.user.id);
    const inProgress = myMissions.filter(m => m.status !== "done").length;
    const done = myMissions.filter(m => m.status === "done").length;
    const myTeam = S.teamLinks.filter(l => l.manager_id === S.user.id).length;
    const forums = accessibleForums();
    const recentMessages = S.messages.filter(m => forums.some(f => f.id === m.forum_id)).slice(0, 5);
    const newApps = isTech() ? S.applications.filter(a => a.status === "new").length : 0;

    el.innerHTML =
      '<div class="p-stack">' +
        '<div class="p-card" style="background:linear-gradient(120deg,#05233a,#0269a3);color:#fff;border:0">' +
          '<div class="p-row"><div style="flex:1">' +
            '<p class="eyebrow" style="color:#ffb703;justify-content:flex-start;margin:0 0 .35rem">Bienvenue</p>' +
            '<h2 style="font-size:1.45rem;margin:0 0 .3rem">' + esc(S.profile.first_name) + ' ' + esc(S.profile.last_name) + '</h2>' +
            '<p style="color:#cfe0ec;font-size:.86rem;margin:0">' + esc(postLabel(S.profile.post_id)) + ' · ' + esc(ROLE_LABELS[S.profile.role] || "") + '</p>' +
          '</div>' + avatarHTML(S.profile, 'style="width:64px;height:64px;border:2px solid #ffffff55"') + '</div>' +
          '<p style="color:#9db6c9;font-size:.82rem;margin:1rem 0 0">Votre espace est vide au départ : c’est vous qui le mettez en valeur (profil, photo, missions, messages).</p>' +
        '</div>' +
        '<div class="p-grid p-grid-4">' +
          '<div class="p-card p-stat"><span class="num">' + myMissions.length + '</span><span class="lbl">Mes missions</span></div>' +
          '<div class="p-card p-stat"><span class="num">' + inProgress + '</span><span class="lbl">En cours</span></div>' +
          '<div class="p-card p-stat"><span class="num">' + done + '</span><span class="lbl">Terminées</span></div>' +
          (isTech() ? '<div class="p-card p-stat" style="cursor:pointer" data-go="applications"><span class="num">' + newApps + '</span><span class="lbl">Nouvelles inscriptions</span></div>'
                    : '<div class="p-card p-stat"><span class="num">' + myTeam + '</span><span class="lbl">' + (isBureau() ? "Assistants" : "Missions visibles") + '</span></div>') +
        '</div>' +
        '<div class="p-grid p-grid-2">' +
          '<div class="p-card">' +
            '<div class="p-card-head"><h3>Mes missions récentes</h3><button type="button" class="p-btn sm" data-go="my-missions">Tout voir</button></div>' +
            (myMissions.length ? '<div class="p-list">' + myMissions.slice(0, 5).map(m => missionRow(m, true)).join("") + '</div>'
              : emptyState("Aucune mission assignée", "Vos missions apparaîtront ici dès qu'elles vous seront confiées.")) +
          '</div>' +
          '<div class="p-card">' +
            '<div class="p-card-head"><h3>Activité récente des forums</h3><button type="button" class="p-btn sm" data-go="forum">Ouvrir les forums</button></div>' +
            (recentMessages.length ? '<div class="p-list">' + recentMessages.map(m => {
              const f = forums.find(x => x.id === m.forum_id);
              const author = profileById(m.author_id);
              return '<div class="p-item"><div class="p-item-main"><strong>' + esc(author ? author.full_name : "Membre") + '</strong>' +
                '<p>' + esc(m.body.slice(0, 140)) + (m.body.length > 140 ? "…" : "") + '</p>' +
                '<div class="p-item-meta">' + badge(f ? f.name : "Forum", "gray") + '<span>' + A.formatTime(m.created_at) + '</span></div></div></div>';
            }).join("") + '</div>' : emptyState("Aucun message", "Les discussions du forum général et de votre forum privé apparaîtront ici.")) +
          '</div>' +
        '</div>' +
      '</div>';

    el.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => {
      S.view = b.dataset.go; renderShell(); renderView();
    }));
    bindMissionToggles(el);
  }

  /* ---------- PROFILE ---------- */
  function renderProfile(el) {
    const p = S.profile;
    el.innerHTML =
      '<div class="p-grid p-grid-2">' +
        '<div class="p-card">' +
          '<div class="p-card-head"><h3>Photo de profil</h3></div>' +
          '<div style="display:grid;justify-items:center;gap:1rem;padding:1rem 0">' +
            avatarHTML(p, 'style="width:110px;height:110px;font-size:2rem"') +
            '<label class="p-btn amber" style="cursor:pointer">Changer la photo' +
              '<input type="file" id="avatar-file" accept="image/*" hidden>' +
            '</label>' +
            '<button type="button" class="p-btn sm danger" id="remove-avatar">Retirer la photo</button>' +
          '</div>' +
          '<p class="p-muted" style="text-align:center">Image JPG/PNG enregistrée dans votre espace privé Supabase Storage.</p>' +
        '</div>' +
        '<div class="p-card">' +
          '<div class="p-card-head"><h3>Informations</h3>' + badge(postLabel(p.post_id), "amber") + '</div>' +
          '<form id="profile-form" class="p-form">' +
            '<div class="auth-row"><div class="field"><label>Prénom</label><input class="p-input" name="first_name" value="' + esc(p.first_name) + '" required></div>' +
            '<div class="field"><label>Nom</label><input class="p-input" name="last_name" value="' + esc(p.last_name) + '" required></div></div>' +
            '<div class="field"><label>Gmail</label><input class="p-input" value="' + esc(p.email) + '" disabled></div>' +
            '<div class="field"><label>Téléphone</label><input class="p-input" name="phone" value="' + esc(p.phone || "") + '"></div>' +
            '<div class="field"><label>Bio / présentation personnelle</label><textarea class="p-textarea" name="bio" placeholder="Votre rôle, vos centres d’intérêt, ce que vous apportez au club…">' + esc(p.bio || "") + '</textarea></div>' +
            '<button type="submit" class="p-btn primary">Enregistrer les modifications</button>' +
          '</form>' +
        '</div>' +
        '<div class="p-card" style="grid-column:1/-1">' +
          '<div class="p-card-head"><h3>Sécurité du compte</h3></div>' +
          '<form id="password-form" class="p-form" style="max-width:440px">' +
            '<div class="field"><label>Nouveau mot de passe (8 caractères minimum)</label><input class="p-input" name="password" type="password" minlength="8" required placeholder="••••••••"></div>' +
            '<div class="field"><label>Confirmer le mot de passe</label><input class="p-input" name="confirm" type="password" minlength="8" required placeholder="••••••••"></div>' +
            '<button type="submit" class="p-btn">Changer mon mot de passe</button>' +
          '</form>' +
        '</div>' +
      '</div>';

    document.getElementById("profile-form").addEventListener("submit", async e => {
      e.preventDefault();
      const f = e.target;
      if (!isValidPhone216(f.phone.value)) { toast("Numéro invalide : +216 suivi de 8 chiffres.", true); return; }
      await action(async () => {
        const { error } = await S.db.from("profiles").update({
          first_name: f.first_name.value.trim(),
          last_name: f.last_name.value.trim(),
          phone: normalizePhone(f.phone.value),
          bio: f.bio.value.trim() || null
        }).eq("id", S.user.id);
        if (error) throw error;
        await loadAll(); renderShell(); renderView();
      }, "Profil mis à jour");
    });

    document.getElementById("avatar-file").addEventListener("change", async e => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      await action(async () => {
        const ext = (file.name.split(".").pop() || "png").toLowerCase();
        const path = S.user.id + "/avatar-" + Date.now() + "." + ext;
        const { error: upErr } = await S.db.storage.from("avatars").upload(path, file, { upsert: true, contentType: file.type });
        if (upErr) throw new Error("Upload impossible (bucket 'avatars' à créer) : " + upErr.message);
        const { data: pub } = S.db.storage.from("avatars").getPublicUrl(path);
        const { error: dbErr } = await S.db.from("profiles").update({ avatar_url: pub.publicUrl }).eq("id", S.user.id);
        if (dbErr) throw dbErr;
        await loadAll(); renderShell(); renderView();
      }, "Photo de profil enregistrée");
    });

    document.getElementById("remove-avatar").addEventListener("click", async () => {
      await action(async () => {
        const { error } = await S.db.from("profiles").update({ avatar_url: null }).eq("id", S.user.id);
        if (error) throw error;
        await loadAll(); renderShell(); renderView();
      }, "Photo retirée");
    });

    document.getElementById("password-form").addEventListener("submit", async e => {
      e.preventDefault();
      const f = e.target;
      if (f.password.value !== f.confirm.value) { toast("Les mots de passe ne correspondent pas", true); return; }
      await action(async () => {
        const { error } = await S.db.auth.updateUser({ password: f.password.value });
        if (error) throw error;
        f.reset();
      }, "Mot de passe modifié");
    });
  }

  /* ---------- MISSIONS ---------- */
  function missionRow(m, compact) {
    const assignee = profileById(m.assigned_to);
    const creator = profileById(m.created_by);
    const statusClass = m.status === "done" ? "green" : m.status === "in_progress" ? "amber" : "gray";
    return '<div class="p-item">' +
      '<input type="checkbox" class="p-checkbox" data-mission-toggle="' + esc(m.id) + '" ' + (m.status === "done" ? "checked" : "") + ' title="Marquer terminée / à faire">' +
      '<div class="p-item-main">' +
        '<div class="p-row">' + '<strong>' + esc(m.title) + '</strong>' + badge(STATUS_LABELS[m.status] || m.status, statusClass) +
          (m.priority === "high" ? badge("Priorité haute", "red") : "") + '</div>' +
        (m.description && !compact ? '<p>' + esc(m.description) + '</p>' : "") +
        '<div class="p-item-meta">' +
          (m.scope_manager_id ? '<span>Pôle : ' + esc(postLabel(profileById(m.scope_manager_id)?.post_id)) + '</span>' : '<span>Portée club</span>') +
          '<span>Pour : ' + esc(assignee ? assignee.full_name : "Tous / non assignée") + '</span>' +
          '<span>Par : ' + esc(creator ? creator.full_name : "—") + '</span>' +
          (m.due_date ? '<span>Échéance : ' + esc(m.due_date) + '</span>' : "") +
          '<span>' + A.formatDate(m.created_at) + '</span>' +
        '</div>' +
      '</div>' +
      (S.profile.role !== "membre_actif" && (m.created_by === S.user.id || isTech())
        ? '<button type="button" class="p-btn sm danger" data-mission-delete="' + esc(m.id) + '">Supprimer</button>' : "") +
    '</div>';
  }

  function bindMissionToggles(el) {
    el.querySelectorAll("[data-mission-toggle]").forEach(cb => cb.addEventListener("change", async () => {
      const id = cb.dataset.missionToggle;
      const status = cb.checked ? "done" : "todo";
      await action(async () => {
        const { error } = await S.db.from("missions").update({ status }).eq("id", id);
        if (error) throw error;
        await loadAll(); renderView();
      }, cb.checked ? "Mission terminée" : "Mission réouverte");
    }));
    el.querySelectorAll("[data-mission-delete]").forEach(btn => btn.addEventListener("click", async () => {
      if (!confirm("Supprimer cette mission ?")) return;
      await action(async () => {
        const { error } = await S.db.from("missions").delete().eq("id", btn.dataset.missionDelete);
        if (error) throw error;
        await loadAll(); renderView();
      }, "Mission supprimée");
    }));
  }

  function renderMyMissions(el) {
    const list = S.missions.filter(m => m.assigned_to === S.user.id);
    el.innerHTML = '<div class="p-card">' +
      '<div class="p-card-head"><h3>Mes missions (' + list.length + ')</h3>' +
      '<button type="button" class="p-btn sm primary" id="add-self-mission">+ Ajouter une mission personnelle</button></div>' +
      (list.length ? '<div class="p-list">' + list.map(m => missionRow(m)).join("") + '</div>'
        : emptyState("Espace vide", "Aucune mission ne vous a encore été assignée. Vous pouvez créer vos propres tâches personnelles.", '<button class="p-btn primary" id="add-self-mission-2">+ Ajouter une mission</button>')) +
      '</div>';
    const open = () => missionModal({ scope_manager_id: null, assigned_to: S.user.id });
    el.querySelector("#add-self-mission")?.addEventListener("click", open);
    el.querySelector("#add-self-mission-2")?.addEventListener("click", open);
    bindMissionToggles(el);
  }

  function missionModal(prefill) {
    const sortOf = p => { const ps = S.posts.find(x => x.id === p.post_id); return ps ? ps.sort_order : 999; };
    const bureauMembers = S.profiles
      .filter(p => p.role === "bureau" || p.role === "admin_bureau")
      .slice().sort((a, b) => sortOf(a) - sortOf(b));
    const orderedProfiles = bureauMembers.concat(S.profiles.filter(p => p.role !== "bureau" && p.role !== "admin_bureau"));
    const choices = orderedProfiles.map(p => '<option value="' + esc(p.id) + '">' + esc(p.full_name) + ' — ' + esc(postLabel(p.post_id)) + '</option>').join("");

    let scopeChoices;
    if (isAdminBureau() || isTech()) {
      // Président / Vice-président (et technicien) : toutes les équipes du bureau au choix
      scopeChoices = '<option value="">Club (tous les membres)</option>' +
        bureauMembers.map(bm => '<option value="' + esc(bm.id) + '">Bureau — ' + esc(bm.full_name) + ' (' + esc(postLabel(bm.post_id)) + ')</option>').join("");
    } else if (isBureau()) {
      scopeChoices = '<option value="' + esc(S.user.id) + '">Mon équipe (' + esc(postLabel(S.profile.post_id)) + ')</option><option value="">Club (tous les membres)</option>';
    } else {
      scopeChoices = '<option value="">Club (tous les membres)</option>';
    }

    openModal(
      '<h2>Nouvelle mission</h2>' +
      '<form id="mission-form" class="p-form">' +
        '<div class="field"><label>Titre</label><input class="p-input" name="title" required placeholder="Ex. Préparer l’affiche de l’événement"></div>' +
        '<div class="field"><label>Description</label><textarea class="p-textarea" name="description" placeholder="Objectifs, livrables, liens utiles…"></textarea></div>' +
        '<div class="auth-row">' +
          '<div class="field"><label>Équipe concernée (portée)</label><select class="p-select" name="scope">' + scopeChoices + '</select></div>' +
          '<div class="field"><label>Assigner à</label><select class="p-select" name="assigned_to"><option value="">Personne / toute l’équipe</option>' + choices + '</select></div>' +
        '</div>' +
        '<div class="auth-row">' +
          '<div class="field"><label>Priorité</label><select class="p-select" name="priority"><option value="medium">Moyenne</option><option value="high">Haute</option><option value="low">Basse</option></select></div>' +
          '<div class="field"><label>Échéance</label><input class="p-input" name="due_date" type="date"></div>' +
        '</div>' +
        '<div class="p-row"><button type="submit" class="p-btn primary">Créer la mission</button><button type="button" class="p-btn" data-close-modal>Annuler</button></div>' +
      '</form>'
    );
    const f = document.getElementById("mission-form");
    if (prefill && prefill.assigned_to) f.assigned_to.value = prefill.assigned_to;
    if (prefill && prefill.scope_manager_id !== undefined) f.scope.value = prefill.scope_manager_id || "";

    // Quand on choisit une personne à qui assigner la mission, sélectionne automatiquement son équipe de rattachement
    f.assigned_to.addEventListener("change", () => {
      const uid = f.assigned_to.value;
      if (!uid || !f.scope.options) return;
      const person = profileById(uid);
      if (!person) return;
      let teamId = null;
      if (person.role === "bureau" || person.role === "admin_bureau") teamId = person.id;
      else {
        const link = S.teamLinks.find(l => l.assistant_id === person.id);
        if (link) teamId = link.manager_id;
      }
      if (teamId && Array.from(f.scope.options).some(o => o.value === teamId)) f.scope.value = teamId;
    });

    f.addEventListener("submit", async e => {
      e.preventDefault();
      const scope = isBureau() ? (f.scope.value || null) : null;
      await action(async () => {
        const { error } = await S.db.from("missions").insert({
          title: f.title.value.trim(),
          description: f.description.value.trim() || null,
          scope_manager_id: scope,
          assigned_to: f.assigned_to.value || null,
          priority: f.priority.value,
          due_date: f.due_date.value || null,
          created_by: S.user.id
        });
        if (error) throw error;
        closeModal(); await loadAll(); renderShell(); renderView();
      }, "Mission créée");
    });
  }

  function renderMissions(el) {
    const list = accessibleMissions();
    const canCreate = isBureau() || isAssistant();
    el.innerHTML = '<div class="p-card">' +
      '<div class="p-card-head"><h3>Missions (' + list.length + ')</h3>' +
      (canCreate ? '<button type="button" class="p-btn primary" id="create-mission">+ Nouvelle mission</button>' : '') + '</div>' +
      (list.length ? '<div class="p-list">' + list.map(m => missionRow(m)).join("") + '</div>'
        : emptyState("Aucune mission", "Les missions du club et de votre équipe s'afficheront ici.", canCreate ? '<button class="p-btn primary" id="create-mission-2">+ Nouvelle mission</button>' : "")) +
      '</div>';
    el.querySelector("#create-mission")?.addEventListener("click", () => missionModal({}));
    el.querySelector("#create-mission-2")?.addEventListener("click", () => missionModal({}));
    bindMissionToggles(el);
  }

  /* ---------- TEAM / ASSISTANTS ---------- */
  function renderTeam(el) {
    if (isAssistant()) {
      const links = S.teamLinks.filter(l => l.assistant_id === S.user.id);
      const managers = links.map(l => profileById(l.manager_id)).filter(Boolean);
      const forums = accessibleForums().filter(f => f.kind === "bureau");
      el.innerHTML = '<div class="p-stack">' +
        '<div class="p-card"><div class="p-card-head"><h3>Mon responsable</h3></div>' +
          (managers.length ? '<div class="p-list">' + managers.map(m =>
            '<div class="p-item">' + avatarHTML(m) + '<div class="p-item-main"><strong>' + esc(m.full_name) + '</strong>' +
            '<p>' + esc(postLabel(m.post_id)) + (m.phone ? ' · ' + esc(m.phone) : '') + '</p></div></div>').join("") + '</div>'
            : emptyState("Aucun responsable rattaché", "Le membre du bureau de votre pôle peut vous rattacher à son équipe depuis son espace.")) +
        '</div>' +
        '<div class="p-card"><div class="p-card-head"><h3>Mon forum privé</h3></div>' +
          (forums.length ? forums.map(f => '<button type="button" class="p-btn primary" data-open-forum="' + esc(f.id) + '">Ouvrir : ' + esc(f.name) + '</button>').join(" ")
            : emptyState("Pas encore de forum", "Votre forum privé apparaîtra dès votre rattachement à un responsable.")) +
        '</div></div>';
      el.querySelectorAll("[data-open-forum]").forEach(b => b.addEventListener("click", () => {
        S.forumId = b.dataset.openForum; S.view = "forum"; renderShell(); renderView();
      }));
      return;
    }
    if (!isBureau()) {
      el.innerHTML = emptyState("Espace réservé aux responsables", "En tant que membre actif, consultez l'annuaire et le forum général.");
      return;
    }
    const myAssistants = S.teamLinks.filter(l => l.manager_id === S.user.id).map(l => profileById(l.assistant_id)).filter(Boolean);
    const available = S.profiles.filter(p => p.role === "assistant" && !S.teamLinks.some(l => l.assistant_id === p.id));
    el.innerHTML = '<div class="p-grid p-grid-2">' +
      '<div class="p-card">' +
        '<div class="p-card-head"><h3>Mes assistants (' + myAssistants.length + ')</h3></div>' +
        (myAssistants.length ? '<div class="p-list">' + myAssistants.map(p =>
          '<div class="p-item">' + avatarHTML(p) + '<div class="p-item-main"><strong>' + esc(p.full_name) + '</strong>' +
          '<p>' + esc(postLabel(p.post_id)) + (p.phone ? ' · ' + esc(p.phone) : '') + '</p></div>' +
          '<button type="button" class="p-btn sm danger" data-unlink="' + esc(p.id) + '">Retirer</button></div>').join("") + '</div>'
          : emptyState("Aucun assistant rattaché", "Ajoutez un assistant depuis la liste à droite pour travailler avec lui et lui confier des missions.")) +
      '</div>' +
      '<div class="p-card">' +
        '<div class="p-card-head"><h3>Ajouter un assistant</h3></div>' +
        (available.length ? '<form id="link-form" class="p-form"><div class="field"><label>Assistant disponible</label>' +
          '<select class="p-select" name="assistant_id">' + available.map(p => '<option value="' + esc(p.id) + '">' + esc(p.full_name) + ' — ' + esc(postLabel(p.post_id)) + '</option>').join("") + '</select></div>' +
          '<button type="submit" class="p-btn primary">Rattacher à mon équipe</button></form>'
          : emptyState("Aucun assistant disponible", "Les assistants déjà rattachés à un autre responsable ne sont pas proposés. Le technicien peut gérer les changements.")) +
      '</div></div>';

    document.getElementById("link-form")?.addEventListener("submit", async e => {
      e.preventDefault();
      await action(async () => {
        const { error } = await S.db.from("team_links").insert({ manager_id: S.user.id, assistant_id: e.target.assistant_id.value });
        if (error) throw error;
        await loadAll(); renderView();
      }, "Assistant rattaché à votre équipe");
    });
    el.querySelectorAll("[data-unlink]").forEach(b => b.addEventListener("click", async () => {
      if (!confirm("Retirer cet assistant de votre équipe ?")) return;
      await action(async () => {
        const { error } = await S.db.from("team_links").delete().eq("manager_id", S.user.id).eq("assistant_id", b.dataset.unlink);
        if (error) throw error;
        await loadAll(); renderView();
      }, "Assistant retiré");
    }));
  }

  /* ---------- DIRECTORY ---------- */
  function renderDirectory(el) {
    const groups = [
      { label: "Bureau (9)", fn: p => ["bureau", "admin_bureau"].includes(p.role) },
      { label: "Assistants", fn: p => p.role === "assistant" },
      { label: "Technicien", fn: p => p.role === "technicien" },
      { label: "Membres actifs", fn: p => p.role === "membre_actif" }
    ];
    el.innerHTML = '<div class="p-stack">' + groups.map(g => {
      const list = S.profiles.filter(g.fn);
      return '<div class="p-card"><div class="p-card-head"><h3>' + g.label + ' (' + list.length + ')</h3></div>' +
        (list.length ? '<div class="p-grid p-grid-3">' + list.map(p =>
          '<div class="p-item">' + avatarHTML(p) + '<div class="p-item-main"><strong>' + esc(p.full_name) + '</strong>' +
          '<p>' + esc(postLabel(p.post_id)) + (p.bio ? '<br>' + esc(p.bio.slice(0, 100)) : '') + '</p>' +
          '<div class="p-item-meta"><span>' + esc(p.phone || "") + '</span></div></div></div>').join("") + '</div>'
          : '<p class="p-muted">Aucun membre inscrit pour ce groupe.</p>') + '</div>';
    }).join("") + '</div>';
  }

  /* ---------- FORUMS ---------- */
  function renderForums(el) {
    const forums = accessibleForums();
    if (!forums.length) { el.innerHTML = emptyState("Aucun forum accessible", ""); return; }
    if (!S.forumId || !forums.some(f => f.id === S.forumId)) S.forumId = forums[0].id;
    const active = forums.find(f => f.id === S.forumId);
    const msgs = S.messages.filter(m => m.forum_id === active.id).reverse();

    el.innerHTML = '<div class="forum-wrap">' +
      '<div class="forum-channels">' +
        forums.map(f => '<button type="button" class="forum-channel ' + (f.id === active.id ? "active" : "") + '" data-forum="' + esc(f.id) + '">' +
          '<span>' + (f.kind === "general" ? "🌐" : "🔒") + ' ' + esc(f.name) + '</span></button>').join("") +
        '<p class="p-muted" style="font-size:.74rem;padding:.5rem">🔒 = forum privé réunissant un membre du bureau et ses assistants.</p>' +
      '</div>' +
      '<div class="forum-box">' +
        '<div class="forum-head"><strong>' + esc(active.name) + '</strong>' + badge(active.kind === "general" ? "Tous les membres" : "Privé", active.kind === "general" ? "" : "amber") + '</div>' +
        '<div class="forum-messages" id="forum-messages">' +
          (msgs.length ? msgs.map(m => {
            const author = profileById(m.author_id);
            const mine = m.author_id === S.user.id;
            return '<div class="forum-msg ' + (mine ? "mine" : "") + '">' +
              '<div class="forum-msg-bubble">' + esc(m.body) + '</div>' +
              '<div class="forum-msg-meta">' + esc(author ? author.full_name : "Membre") + ' · ' + A.formatTime(m.created_at) + '</div>' +
            '</div>';
          }).join("") : emptyState("Aucun message", "Soyez le premier à écrire dans ce forum.")) +
        '</div>' +
        '<form class="forum-compose" id="forum-form">' +
          '<textarea class="p-textarea" name="body" placeholder="Écrire un message… (Entrée pour envoyer)" required></textarea>' +
          '<button type="submit" class="p-btn primary">Envoyer</button>' +
        '</form>' +
      '</div></div>';

    el.querySelectorAll("[data-forum]").forEach(b => b.addEventListener("click", () => {
      S.forumId = b.dataset.forum; renderView();
    }));
    const box = document.getElementById("forum-messages");
    if (box) box.scrollTop = box.scrollHeight;
    const f = document.getElementById("forum-form");
    f.body.addEventListener("keydown", e => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); f.requestSubmit(); }
    });
    f.addEventListener("submit", async e => {
      e.preventDefault();
      const body = f.body.value.trim();
      if (!body) return;
      f.body.value = "";
      await action(async () => {
        const { error } = await S.db.from("forum_messages").insert({ forum_id: S.forumId, author_id: S.user.id, body });
        if (error) throw error;
        await loadAll(); renderView();
      });
    });
  }

  /* ---------- ACTIVITY ---------- */
  function renderActivity(el) {
    const list = S.activity.filter(a => isTech() || isAdminBureau() || a.actor_id === S.user.id).slice(0, 50);
    el.innerHTML = '<div class="p-card"><div class="p-card-head"><h3>Journal d’activité</h3></div>' +
      (list.length ? '<div class="p-list">' + list.map(a => {
        const actor = profileById(a.actor_id);
        return '<div class="p-item"><div class="p-item-main"><strong>' + esc(a.action) + '</strong>' +
          '<div class="p-item-meta"><span>' + esc(actor ? actor.full_name : "Système") + '</span>' +
          '<span>' + A.formatTime(a.created_at) + '</span>' + (a.entity ? '<span>' + esc(a.entity) + '</span>' : '') + '</div></div></div>';
      }).join("") + '</div>' : emptyState("Aucune activité", "")) + '</div>';
  }

  /* ---------- APPLICATIONS (TECHNICIEN) ---------- */
  function renderApplications(el) {
    const statuses = ["new", "forwarded_to_rh", "in_review", "accepted", "rejected"];
    const list = S.applications.filter(a => S.appFilter === "all" || a.status === S.appFilter);
    el.innerHTML = '<div class="p-card">' +
      '<div class="p-card-head"><h3>Inscriptions (' + S.applications.length + ')</h3>' +
        '<div class="p-row">' + statuses.map(s => '<button type="button" class="p-btn sm ' + (S.appFilter === s ? "primary" : "") + '" data-filter="' + s + '">' + esc(STATUS_LABELS[s]) + ' (' + S.applications.filter(a => a.status === s).length + ')</button>').join("") +
        '<button type="button" class="p-btn sm ' + (S.appFilter === "all" ? "primary" : "") + '" data-filter="all">Toutes</button></div>' +
      '</div>' +
      (list.length ? '<div class="p-table-wrap"><table class="p-table"><thead><tr><th>Date</th><th>Nom</th><th>Gmail / Téléphone</th><th>Étude & expérience</th><th>Motivation</th><th>Statut</th><th>Action</th></tr></thead><tbody>' +
        list.map(a => '<tr>' +
          '<td>' + A.formatDate(a.created_at) + '</td>' +
          '<td><strong>' + esc(a.full_name) + '</strong></td>' +
          '<td>' + esc(a.email) + '<br><span class="p-muted">' + esc(a.phone || "—") + '</span></td>' +
          '<td>' + esc(a.field_of_study || "—") + (a.experience ? '<br><span class="p-muted">' + esc(a.experience.slice(0, 120)) + '</span>' : '') + '</td>' +
          '<td>' + esc((a.motivation || "—").slice(0, 180)) + '</td>' +
          '<td>' + badge(STATUS_LABELS[a.status] || a.status, a.status === "new" ? "red" : a.status === "accepted" ? "green" : "gray") + '</td>' +
          '<td>' + (a.status === "new" ? '<button type="button" class="p-btn sm amber" data-forward="' + esc(a.id) + '">Transmettre à RH</button>' : '<button type="button" class="p-btn sm danger" data-del-app="' + esc(a.id) + '">Supprimer</button>') + '</td>' +
        '</tr>').join("") + '</tbody></table></div>'
        : emptyState("Aucune inscription dans ce filtre", "Les candidatures du formulaire Join us arrivent ici en premier, uniquement visibles par le technicien.")) +
      '</div>';

    el.querySelectorAll("[data-filter]").forEach(b => b.addEventListener("click", () => {
      S.appFilter = b.dataset.filter; renderView();
    }));
    el.querySelectorAll("[data-forward]").forEach(b => b.addEventListener("click", async () => {
      if (!confirm("Transmettre cette inscription à la Responsable RH ?")) return;
      await action(async () => {
        const { error } = await S.db.rpc("forward_application", { app_id: b.dataset.forward });
        if (error) throw error;
        await loadAll(); renderShell(); renderView();
      }, "Inscription transmise à la Responsable RH");
    }));
    el.querySelectorAll("[data-del-app]").forEach(b => b.addEventListener("click", async () => {
      if (!confirm("Supprimer définitivement cette inscription ?")) return;
      await action(async () => {
        const { error } = await S.db.from("applications").delete().eq("id", b.dataset.delApp);
        if (error) throw error;
        await loadAll(); renderShell(); renderView();
      }, "Inscription supprimée");
    }));
  }

  /* ---------- RECRUTEMENT RH ---------- */
  function renderRecruitment(el) {
    const list = S.applications.filter(a => a.status !== "new");
    el.innerHTML = '<div class="p-card"><div class="p-card-head"><h3>Candidatures transmises (' + list.length + ')</h3></div>' +
      (list.length ? '<div class="p-list">' + list.map(a =>
        '<div class="p-item"><div class="p-item-main">' +
          '<div class="p-row"><strong>' + esc(a.full_name) + '</strong>' + badge(STATUS_LABELS[a.status] || a.status, a.status === "accepted" ? "green" : a.status === "rejected" ? "red" : "amber") + '</div>' +
          '<p>' + esc(a.email) + ' · ' + esc(a.phone || "—") + ' · ' + esc(a.field_of_study || "—") + '</p>' +
          (a.experience ? '<p><strong>Expérience :</strong> ' + esc(a.experience) + '</p>' : '') +
          (a.motivation ? '<p><strong>Motivation :</strong> ' + esc(a.motivation) + '</p>' : '') +
          '<div class="p-item-meta"><span>Reçue le ' + A.formatDate(a.created_at) + '</span>' +
          (a.forwarded_to_rh_at ? '<span>Transmise le ' + A.formatDate(a.forwarded_to_rh_at) + '</span>' : '') + '</div>' +
          '<div class="p-row" style="margin-top:.65rem">' +
            '<select class="p-select" style="max-width:180px" data-app-status="' + esc(a.id) + '">' +
              ["in_review", "accepted", "rejected"].map(s => '<option value="' + s + '" ' + (a.status === s ? "selected" : "") + '>' + STATUS_LABELS[s] + '</option>').join("") +
            '</select>' +
            '<input class="p-input" style="max-width:320px" data-app-notes="' + esc(a.id) + '" value="' + esc(a.internal_notes || "") + '" placeholder="Notes de recrutement">' +
            '<button type="button" class="p-btn sm primary" data-save-app="' + esc(a.id) + '">Enregistrer</button>' +
          '</div></div></div>').join("") + '</div>'
        : emptyState("Aucune candidature transmise", "Le technicien vous enverra les inscriptions depuis son espace pour le recrutement.")) + '</div>';

    el.querySelectorAll("[data-save-app]").forEach(b => b.addEventListener("click", async () => {
      const id = b.dataset.saveApp;
      const status = el.querySelector('[data-app-status="' + id + '"]').value;
      const notes = el.querySelector('[data-app-notes="' + id + '"]').value;
      await action(async () => {
        const { error } = await S.db.from("applications").update({ status, internal_notes: notes, reviewed_by: S.user.id, reviewed_at: new Date().toISOString() }).eq("id", id);
        if (error) throw error;
        await loadAll(); renderView();
      }, "Candidature mise à jour");
    }));
  }

  /* ---------- SITE EDITOR (TECHNICIEN) ---------- */
  const DEFAULT_CONTENT = {
    texts: {
      "hero.eyebrow": "Student Chapter — FST Sidi Bouzid",
      "hero.title": "Advance Create Master",
      "hero.lead": "ACM FST-SBZ est le club étudiant de l'Association for Computing Machinery à la FST Sidi Bouzid. Fondé en avril 2026, nous organisons des formations et ateliers en programmation, IA et développement.",
      "about.heading": "What ACM is, and what we do with it at FST-SBZ",
      "about.mission": "A place to build real technical skill outside the curriculum — formations and weekly workshops on both tracks, projects to apply them, and hackathons to measure yourself. Open to everyone.",
      "about.founder": "Adem Ammar",
      "contact.email": "acm.fst.sbz@gmail.com",
      "footer.desc": "ACM FST-SBZ — a student club of the Association for Computing Machinery at the Faculty of Sciences and Techniques of Sidi Bouzid, Tunis. Founded April 2026."
    },
    custom: {}
  };

  function renderSiteEditor(el) {
    const data = Object.assign({}, DEFAULT_CONTENT, S.siteContent || {});
    const textKeys = Object.keys(DEFAULT_CONTENT.texts);
    el.innerHTML = '<div class="p-stack">' +
      '<div class="p-card">' +
        '<div class="p-card-head"><h3>Textes principaux de index.html</h3>' +
          '<a class="p-btn sm" href="../index.html" target="_blank" rel="noopener">Voir l’accueil ↗</a></div>' +
        '<p class="p-muted" style="margin-top:-.4rem">Modifiez les textes ci-dessous : ils remplacent automatiquement ceux de la page d’accueil.</p>' +
        '<form id="site-text-form" class="p-form">' +
          textKeys.map(k => '<div class="field"><label>' + esc(k) + '</label>' +
            (k.includes("lead") || k.includes("desc") || k.includes("mission")
              ? '<textarea class="p-textarea" data-key="' + esc(k) + '">' + esc((data.texts || {})[k] || "") + '</textarea>'
              : '<input class="p-input" data-key="' + esc(k) + '" value="' + esc((data.texts || {})[k] || "") + '">') +
            '</div>').join("") +
          '<div><button type="submit" class="p-btn primary">Enregistrer les textes</button></div>' +
        '</form>' +
      '</div>' +
      '<div class="p-card">' +
        '<div class="p-card-head"><h3>Contenu avancé (JSON)</h3>' + badge("Technicien uniquement", "amber") + '</div>' +
        '<p class="p-muted" style="margin-top:-.4rem">Permet de modifier/ajouter tout le reste de l’accueil : événements, compétitions, équipe, contact, réseaux, médias et blocs personnalisés. Format : <code>{"custom": {...}, "contact": [...], "team": [...], "events": [...], "competitions": [...], "media": {...}}</code></p>' +
        '<form id="site-json-form" class="p-form">' +
          '<textarea class="p-textarea" id="site-json" style="min-height:220px;font-family:monospace;font-size:.8rem" spellcheck="false">' + esc(JSON.stringify(data.custom || {}, null, 2)) + '</textarea>' +
          '<div class="p-row"><button type="submit" class="p-btn primary">Enregistrer le contenu avancé</button>' +
          '<button type="button" class="p-btn danger" id="site-reset">Réinitialiser tout l’accueil</button></div>' +
        '</form>' +
      '</div></div>';

    document.getElementById("site-text-form").addEventListener("submit", async e => {
      e.preventDefault();
      const texts = {};
      e.target.querySelectorAll("[data-key]").forEach(i => { texts[i.dataset.key] = i.value; });
      await action(async () => {
        const { error } = await S.db.from("site_content").upsert({
          key: "home", value: Object.assign({}, S.siteContent, { texts }),
          updated_by: S.user.id, updated_at: new Date().toISOString()
        });
        if (error) throw error;
        await loadAll();
      }, "Textes de l'accueil enregistrés");
    });
    document.getElementById("site-json-form").addEventListener("submit", async e => {
      e.preventDefault();
      let custom;
      try { custom = JSON.parse(document.getElementById("site-json").value); }
      catch (err) { toast("JSON invalide : " + err.message, true); return; }
      await action(async () => {
        const { error } = await S.db.from("site_content").upsert({
          key: "home", value: Object.assign({}, S.siteContent, { custom }),
          updated_by: S.user.id, updated_at: new Date().toISOString()
        });
        if (error) throw error;
        await loadAll();
      }, "Contenu enregistré");
    });
    document.getElementById("site-reset").addEventListener("click", async () => {
      if (!confirm("Réinitialiser tout le contenu personnalisé de l'accueil ?")) return;
      await action(async () => {
        const { error } = await S.db.from("site_content").delete().eq("key", "home");
        if (error) throw error;
        await loadAll(); renderView();
      }, "Accueil réinitialisé");
    });
  }

  /* ---------- ÉVÉNEMENTS & COMPÉTITIONS (PRÉSIDENT / VICE-PRÉSIDENT / TECHNICIEN) ---------- */
  const HISTORIC_EVENTS = [
    { title: "HackSprint FSTSBZ", date: "2026-04-25", kind: "Compétition" },
    { title: "Journée d'intégration", date: "2026-10-14", kind: "Événement" },
    { title: "Journée ouverte — collaboration avec le Club Air-FST", date: "2026-11-01", kind: "Événement" },
    { title: "Tech Day — ACM FST-SBZ × IZ Academy", date: "2026-12-02", kind: "Événement" }
  ];

  function fmtDay(d) {
    if (!d) return "Date à préciser";
    return A.formatDate(String(d).slice(0, 10) + "T00:00:00");
  }

  async function saveEventForm(formDataObj, file, existing) {
    let posterUrl = formDataObj.poster_url || (existing ? existing.poster_url : null);
    if (file) {
      const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
      const path = "posters/" + Date.now() + "-" + Math.floor(Math.random() * 100000) + "." + ext;
      const { error: upErr } = await S.db.storage.from("events").upload(path, file, { contentType: file.type || "image/jpeg" });
      if (upErr) throw new Error("Upload de l'affiche impossible : " + upErr.message);
      const { data: pub } = S.db.storage.from("events").getPublicUrl(path);
      posterUrl = pub.publicUrl;
    }
    const link = formDataObj.link ? (/^https?:\/\//i.test(formDataObj.link) ? formDataObj.link : "https://" + formDataObj.link) : null;
    const payload = {
      kind: formDataObj.kind,
      title: formDataObj.title.trim(),
      description: formDataObj.description.trim() || null,
      location: formDataObj.location.trim() || null,
      event_date: formDataObj.event_date || null,
      status: formDataObj.status,
      link: link,
      poster_url: posterUrl,
      updated_at: new Date().toISOString()
    };
    if (existing) {
      const { error } = await S.db.from("events").update(payload).eq("id", existing.id);
      if (error) throw error;
    } else {
      const { error } = await S.db.from("events").insert(Object.assign(payload, { created_by: S.user.id }));
      if (error) throw error;
    }
  }

  function eventEditModal(ev) {
    openModal(
      '<h2>Modifier : ' + esc(ev.title) + '</h2>' +
      '<form id="event-edit-form" class="p-form">' +
        '<div class="auth-row">' +
          '<div class="field"><label>Type</label><select class="p-select" name="kind">' +
            '<option value="event"' + (ev.kind === "event" ? " selected" : "") + '>Événement</option>' +
            '<option value="competition"' + (ev.kind === "competition" ? " selected" : "") + '>Compétition</option></select></div>' +
          '<div class="field"><label>Statut</label><select class="p-select" name="status">' +
            '<option value="upcoming"' + (ev.status === "upcoming" ? " selected" : "") + '>À venir</option>' +
            '<option value="finished"' + (ev.status === "finished" ? " selected" : "") + '>Terminé (badge rouge)</option></select></div>' +
        '</div>' +
        '<div class="field"><label>Titre</label><input class="p-input" name="title" required value="' + esc(ev.title) + '"></div>' +
        '<div class="auth-row">' +
          '<div class="field"><label>Date</label><input class="p-input" type="date" name="event_date" value="' + esc(ev.event_date || "") + '"></div>' +
          '<div class="field"><label>Lieu</label><input class="p-input" name="location" value="' + esc(ev.location || "") + '"></div>' +
        '</div>' +
        '<div class="field"><label>Description</label><textarea class="p-textarea" name="description">' + esc(ev.description || "") + '</textarea></div>' +
        '<div class="field"><label>Lien (inscription / infos)</label><input class="p-input" name="link" value="' + esc(ev.link || "") + '"></div>' +
        '<div class="field"><label>Remplacer l’affiche (optionnel)</label><input class="p-input" type="file" name="poster_file" accept="image/*">' +
          (ev.poster_url ? '<small class="field-hint">Une affiche est déjà associée. Choisir un fichier la remplacera.</small>' : '') + '</div>' +
        '<div class="p-row"><button type="submit" class="p-btn primary">Enregistrer</button><button type="button" class="p-btn" data-close-modal>Annuler</button></div>' +
      '</form>'
    );
    const f = document.getElementById("event-edit-form");
    f.addEventListener("submit", async e => {
      e.preventDefault();
      await action(async () => {
        await saveEventForm({
          kind: f.kind.value, status: f.status.value, title: f.title.value,
          event_date: f.event_date.value, location: f.location.value,
          description: f.description.value, link: f.link.value.trim(), poster_url: ev.poster_url
        }, f.poster_file.files[0] || null, ev);
        closeModal(); await loadAll(); renderView();
      }, "Publication modifiée").catch(() => {});
    });
  }

  function renderEventsAdmin(el) {
    if (!canManageEvents()) {
      el.innerHTML = emptyState("Accès réservé", "La publication d'événements et de compétitions est réservée au Président et au Vice-président (et au technicien).");
      return;
    }

    const items = S.events.slice().sort((a, b) => String(b.event_date || "").localeCompare(String(a.event_date || "")));
    const publishedPast = items.filter(e => e.status === "finished");
    const pastRows = [
      ...publishedPast.map(e => ({ title: e.title, date: e.event_date, kind: e.kind === "competition" ? "Compétition" : "Événement", origin: "Publication du site" })),
      ...HISTORIC_EVENTS.map(h => ({ title: h.title, date: h.date, kind: h.kind, origin: "Historique du club" }))
    ].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));

    el.innerHTML = '<div class="p-stack">' +
      // FORMULAIRE DE PUBLICATION
      '<div class="p-card">' +
        '<div class="p-card-head"><h3>Publier un nouvel événement ou une compétition</h3>' +
          '<a class="p-btn sm" href="../index.html#events" target="_blank" rel="noopener">Voir le site public ↗</a></div>' +
        '<p class="p-muted" style="margin-top:-.4rem">Dès publication, le contenu apparaît automatiquement sur la page d’accueil (section Events ou Competitions), visible par tout le public.</p>' +
        '<form id="event-create-form" class="p-form">' +
          '<div class="auth-row">' +
            '<div class="field"><label>Type</label><select class="p-select" name="kind"><option value="event">Événement</option><option value="competition">Compétition</option></select></div>' +
            '<div class="field"><label>Statut</label><select class="p-select" name="status"><option value="upcoming">À venir (Upcoming)</option><option value="finished">Terminé (affiche « Terminé » en rouge)</option></select></div>' +
          '</div>' +
          '<div class="field"><label>Titre *</label><input class="p-input" name="title" required placeholder="Ex. Workshop Intelligence Artificielle"></div>' +
          '<div class="auth-row">' +
            '<div class="field"><label>Date *</label><input class="p-input" type="date" name="event_date" required></div>' +
            '<div class="field"><label>Lieu</label><input class="p-input" name="location" placeholder="Ex. Sidi Bouzid / FST / En ligne"></div>' +
          '</div>' +
          '<div class="field"><label>Description</label><textarea class="p-textarea" name="description" placeholder="Objectifs, programme, intervenants, détails pour les participants…"></textarea></div>' +
          '<div class="auth-row">' +
            '<div class="field"><label>Affiche (image JPG/PNG, optionnel)</label><input class="p-input" type="file" name="poster_file" accept="image/*"></div>' +
            '<div class="field"><label>Ou URL de l’affiche (optionnel)</label><input class="p-input" name="poster_url" placeholder="https://..."></div>' +
          '</div>' +
          '<div class="field"><label>Lien d’inscription ou d’information (optionnel)</label><input class="p-input" name="link" placeholder="https://forms.gle/..."></div>' +
          '<div><button type="submit" class="p-btn primary">Publier sur le site</button></div>' +
        '</form>' +
      '</div>' +

      // LISTE DES PUBLICATIONS
      '<div class="p-card">' +
        '<div class="p-card-head"><h3>Publications sur le site (' + items.length + ')</h3>' +
          badge(items.filter(x => x.status !== "finished").length + " à venir", "green") + '</div>' +
        (items.length
          ? '<div class="p-list">' + items.map(ev => {
              const creator = profileById(ev.created_by);
              return '<div class="p-item" style="align-items:flex-start">' +
                (ev.poster_url ? '<img src="' + esc(ev.poster_url) + '" alt="" style="width:56px;height:72px;object-fit:cover;border-radius:.4rem;flex-shrink:0">' : avatarHTML(ev.created_by ? (creator || S.profile) : S.profile)) +
                '<div class="p-item-main">' +
                  '<div class="p-row">' + '<strong>' + esc(ev.title) + '</strong>' +
                    badge(ev.kind === "competition" ? "Compétition" : "Événement", ev.kind === "competition" ? "amber" : "") +
                    (ev.status === "finished" ? badge("Terminé", "red") : badge("À venir", "green")) +
                  '</div>' +
                  (ev.description ? '<p>' + esc(ev.description) + '</p>' : '') +
                  '<div class="p-item-meta"><span>Date : ' + esc(fmtDay(ev.event_date)) + '</span>' +
                    (ev.location ? '<span>Lieu : ' + esc(ev.location) + '</span>' : '') +
                    (creator ? '<span>Publié par : ' + esc(creator.full_name) + '</span>' : '') + '</div>' +
                '</div>' +
                '<div class="p-row" style="flex-direction:column;align-items:stretch;gap:.35rem">' +
                  '<button type="button" class="p-btn sm" data-ev-toggle="' + esc(ev.id) + '">' + (ev.status === "finished" ? "Remettre à venir" : "Marquer Terminé") + '</button>' +
                  '<button type="button" class="p-btn sm" data-ev-edit="' + esc(ev.id) + '">Modifier</button>' +
                  '<button type="button" class="p-btn sm danger" data-ev-del="' + esc(ev.id) + '">Supprimer</button>' +
                '</div>' +
              '</div>';
            }).join("") + '</div>'
          : emptyState("Aucune publication pour l'instant", "Utilisez le formulaire ci-dessus pour publier votre premier événement ou compétition sur le site public.")) +
      '</div>' +

      // APERÇU DES ÉVÉNEMENTS ANCIENS
      '<div class="p-card">' +
        '<div class="p-card-head"><h3>Aperçu des événements anciens (' + pastRows.length + ')</h3>' +
          badge("Événements & compétitions passés", "green") + '</div>' +
        '<div class="p-table-wrap"><table class="p-table"><thead><tr><th>Date</th><th>Type</th><th>Événement / Compétition</th><th>Source</th><th>Statut</th></tr></thead><tbody>' +
          pastRows.map(r => '<tr><td>' + esc(fmtDay(r.date)) + '</td><td>' + esc(r.kind) + '</td>' +
            '<td><strong>' + esc(r.title) + '</strong></td><td>' + esc(r.origin) + '</td>' +
            '<td>' + badge("Terminé", "red") + '</td></tr>').join("") +
        '</tbody></table></div>' +
      '</div>' +
    '</div>';

    document.getElementById("event-create-form").addEventListener("submit", async e => {
      e.preventDefault();
      const f = e.target;
      if (!f.title.value.trim()) { toast("Le titre est obligatoire.", true); return; }
      await action(async () => {
        await saveEventForm({
          kind: f.kind.value, status: f.status.value, title: f.title.value,
          event_date: f.event_date.value, location: f.location.value,
          description: f.description.value, link: f.link.value.trim(), poster_url: f.poster_url.value.trim()
        }, f.poster_file.files[0] || null, null);
        await loadAll(); renderView();
      }, "Publié sur le site public !").catch(() => {});
    });

    el.querySelectorAll("[data-ev-toggle]").forEach(btn => btn.addEventListener("click", async () => {
      const ev = items.find(x => x.id === btn.dataset.evToggle);
      if (!ev) return;
      await action(async () => {
        const { error } = await S.db.from("events").update({ status: ev.status === "finished" ? "upcoming" : "finished" }).eq("id", ev.id);
        if (error) throw error;
        await loadAll(); renderView();
      }, ev.status === "finished" ? "Marqué à venir" : "Marqué Terminé").catch(() => {});
    }));

    el.querySelectorAll("[data-ev-edit]").forEach(btn => btn.addEventListener("click", () => {
      const ev = items.find(x => x.id === btn.dataset.evEdit);
      if (ev) eventEditModal(ev);
    }));

    el.querySelectorAll("[data-ev-del]").forEach(btn => btn.addEventListener("click", async () => {
      if (!confirm("Supprimer cette publication du site public ?")) return;
      await action(async () => {
        const { error } = await S.db.from("events").delete().eq("id", btn.dataset.evDel);
        if (error) throw error;
        await loadAll(); renderView();
      }, "Publication supprimée").catch(() => {});
    }));
  }

  /* ---------- POSTS & MEMBERS (TECHNICIEN) ---------- */
  function renderPosts(el) {
    const occupied = S.profiles.filter(p => ["bureau", "admin_bureau", "technicien"].includes(p.role));
    const available = S.posts.filter(p => p.is_unique && !occupied.some(o => o.post_id === p.id));
    el.innerHTML = '<div class="p-stack">' +
      '<div class="p-card"><div class="p-card-head"><h3>Postes uniques occupés</h3>' +
        badge(available.length + " poste(s) libre(s)", "green") + '</div>' +
        '<p class="p-muted" style="margin-top:-.4rem">Seul le technicien peut libérer un poste (changement de membre ou année suivante). Le compte archivé n’est plus connectable et le poste réapparaît dans la liste du Sign Up.</p>' +
        '<div class="p-table-wrap"><table class="p-table"><thead><tr><th>Membre</th><th>Poste</th><th>Gmail</th><th>Inscrit le</th><th>Action</th></tr></thead><tbody>' +
          occupied.map(p => '<tr><td><strong>' + esc(p.full_name) + '</strong></td><td>' + esc(postLabel(p.post_id)) + '</td>' +
            '<td>' + esc(p.email) + '</td><td>' + A.formatDate(p.created_at) + '</td>' +
            '<td><button type="button" class="p-btn sm danger" data-release="' + esc(p.id) + '">Libérer le poste</button></td></tr>').join("") +
        '</tbody></table></div></div>' +
      '<div class="p-card"><div class="p-card-head"><h3>Postes disponibles au Sign Up (' + available.length + ')</h3></div>' +
        (available.length ? '<div class="p-row">' + available.map(p => badge(p.label)).join(" ") + '</div>' : '<p class="p-muted">Tous les postes uniques sont occupés.</p>') +
      '</div></div>';

    el.querySelectorAll("[data-release]").forEach(b => b.addEventListener("click", async () => {
      const p = profileById(b.dataset.release);
      if (!confirm("Libérer le poste de " + (p ? p.full_name : "ce membre") + " ? Son compte sera archivé.")) return;
      await action(async () => {
        const { error } = await S.db.rpc("release_post", { target_profile_id: b.dataset.release });
        if (error) throw error;
        await loadAll(); renderShell(); renderView();
      }, "Poste libéré — il réapparaît dans le Sign Up");
    }));
  }

  /* ---------- REALTIME (léger, non bloquant) ---------- */
  function setupRealtime() {
    try {
      S.db.channel("acm-portal")
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "forum_messages" }, async () => {
          const { data } = await S.db.from("forum_messages").select("*").order("created_at", { ascending: false }).limit(300);
          S.messages = data || [];
          if (S.view === "forum" || S.view === "dashboard") renderView();
        })
        .on("postgres_changes", { event: "*", schema: "public", table: "missions" }, async () => {
          const { data } = await S.db.from("missions").select("*").order("created_at", { ascending: false });
          S.missions = data || [];
          if (["missions", "my-missions", "dashboard"].includes(S.view)) renderView();
        })
        .on("postgres_changes", { event: "*", schema: "public", table: "applications" }, async () => {
          if (!isTech() && !isRH()) return;
          const { data } = await S.db.from("applications").select("*").order("created_at", { ascending: false }).limit(500);
          S.applications = data || [];
          if (["applications", "recruitment", "dashboard"].includes(S.view)) { renderShell(); renderView(); }
        })
        .subscribe();
    } catch (e) { /* realtime optionnel */ }
  }

  /* ---------- BOOT ---------- */
  async function boot() {
    if (!A.configured()) {
      root.innerHTML = '<div style="max-width:600px;margin:4rem auto;padding:2rem;background:#fff;border:1px solid #dde7ef;border-radius:1rem">' +
        '<h1 style="font-size:1.3rem">Configuration requise</h1>' +
        '<p>Ouvrez <code>js/config.js</code> et renseignez l’URL et la clé publique de votre projet Supabase, puis exécutez <code>supabase/schema.sql</code>.</p>' +
        '<a class="p-btn primary" href="../login.html">Retour à la connexion</a></div>';
      return;
    }
    S.db = A.db();
    const { data: { session }, error } = await S.db.auth.getSession();
    if (error || !session) { window.location.href = "../login.html"; return; }
    S.user = session.user;
    const { data: profile, error: pErr } = await S.db.from("profiles").select("*").eq("id", S.user.id).single();
    if (pErr || !profile) {
      root.innerHTML = '<div style="max-width:600px;margin:4rem auto;padding:2rem;background:#fff;border:1px solid #dde7ef;border-radius:1rem">' +
        '<h1>Profil introuvable</h1><p>Assurez-vous d’avoir exécuté <code>supabase/schema.sql</code> puis <code>supabase/repair_profiles.sql</code> dans l’éditeur SQL de Supabase.</p>' +
        (pErr ? '<p class="p-muted">Détail : ' + esc(pErr.message) + '</p>' : '') +
        '<button class="p-btn danger" id="logout-err">Se déconnecter</button></div>';
      document.getElementById("logout-err").addEventListener("click", async () => {
        await S.db.auth.signOut(); window.location.href = "../login.html";
      });
      return;
    }
    S.profile = profile;
    await loadAll();
    renderShell();
    renderView();
    setupRealtime();
  }

  boot();
})();
