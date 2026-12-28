/* ==========================================================================
   ACM FST-SBZ — Connexion / Inscription (Supabase Auth)
   ========================================================================== */
(function () {
  "use strict";

  const db = () => window.ACM.db();
  const alertBox = document.getElementById("auth-alert");
  const infoBox = document.getElementById("auth-info");
  const setupBox = document.getElementById("auth-setup");
  const signinForm = document.getElementById("signin-form");
  const signupForm = document.getElementById("signup-form");
  const postSelect = document.getElementById("signup-post");

  function alertMsg(text, isError) {
    if (!alertBox) return;
    alertBox.hidden = false;
    alertBox.className = "auth-alert " + (isError ? "error" : "success");
    alertBox.textContent = text;
  }
  function clearAlert() {
    if (alertBox) { alertBox.hidden = true; alertBox.textContent = ""; }
  }
  function infoMsg(html) {
    if (!infoBox) return;
    infoBox.hidden = false;
    infoBox.innerHTML = html;
  }
  function showTab(name) {
    document.querySelectorAll(".auth-tab").forEach(b => {
      const active = b.dataset.tab === name;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", String(active));
    });
    if (signinForm) signinForm.hidden = name !== "signin";
    if (signupForm) signupForm.hidden = name !== "signup";
    clearAlert();
  }

  document.querySelectorAll(".auth-tab").forEach(b => b.addEventListener("click", () => showTab(b.dataset.tab)));
  document.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => showTab(b.dataset.go)));
  document.querySelectorAll(".toggle-pass").forEach(b => b.addEventListener("click", () => {
    const input = document.getElementById(b.dataset.target);
    if (!input) return;
    input.type = input.type === "password" ? "text" : "password";
    b.textContent = input.type === "password" ? "👁" : "🙈";
  }));

  // Seules les adresses se terminant par @gmail.com sont acceptées à l'inscription.
  function isGmail(value) {
    return /^[^\s@]+@gmail\.com$/i.test(String(value || "").trim());
  }

  // Téléphone tunisien : +216 suivi exactement de 8 chiffres (espaces acceptés à la saisie).
  function normalizePhone(value) {
    return String(value || "").replace(/[\s.\-()]/g, "");
  }
  function isValidPhone216(value) {
    return /^\+216\d{8}$/.test(normalizePhone(value));
  }

  const CATEGORY_LABELS = {
    bureau: "Membres du bureau (9)",
    assistant_bureau: "Assistants des membres du bureau",
    tech: "Technicien du club",
    membre_actif: "Membres actifs"
  };

  async function loadPosts() {
    if (!window.ACM.configured() || !postSelect) return;
    const { data, error } = await db().rpc("available_posts");
    if (error) {
      alertMsg("Impossible de charger les postes : " + error.message, true);
      return;
    }
    postSelect.innerHTML = '<option value="">— Choisissez votre poste —</option>';
    const groups = {};
    (data || []).forEach(p => { (groups[p.category] = groups[p.category] || []).push(p); });
    Object.keys(groups).forEach(cat => {
      const og = document.createElement("optgroup");
      og.label = CATEGORY_LABELS[cat] || cat;
      groups[cat].forEach(p => {
        const opt = document.createElement("option");
        opt.value = p.id;
        opt.textContent = p.label;
        og.appendChild(opt);
      });
      postSelect.appendChild(og);
    });
  }

  async function init() {
    if (!window.ACM.configured()) {
      window.ACM.showSetupWarning(setupBox);
      if (signinForm) signinForm.hidden = true;
      if (signupForm) signupForm.hidden = true;
      return;
    }
    const supa = db();
    const { data: { session } } = await supa.auth.getSession();
    if (session) { window.location.href = "member/index.html"; return; }
    await loadPosts();
  }

  if (signinForm) signinForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearAlert();
    const email = signinForm.email.value.trim();
    const password = signinForm.password.value;
    if (!email || !password) { alertMsg("Renseignez votre Gmail et votre mot de passe.", true); return; }
    const btn = signinForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    const { data, error } = await db().auth.signInWithPassword({ email, password });
    btn.disabled = false;
    if (error) { alertMsg("Connexion impossible : " + error.message, true); return; }
    if (data && data.session) {
      window.location.href = "member/index.html";
    } else {
      alertMsg("Vérifiez votre boîte Gmail pour confirmer votre adresse.", false);
    }
  });

  if (signupForm) signupForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearAlert();
    const first_name = signupForm.first_name.value.trim();
    const last_name = signupForm.last_name.value.trim();
    const email = signupForm.email.value.trim();
    const phone = normalizePhone(signupForm.phone.value);
    const post_id = signupForm.post_id.value;
    const password = signupForm.password.value;
    const confirm = signupForm.confirm.value;

    if (!first_name || !last_name || !email || !phone || !post_id) {
      alertMsg("Merci de remplir tous les champs et de choisir votre poste.", true); return;
    }
    if (!isGmail(email)) {
      alertMsg("Adresse non acceptée : vous devez vous inscrire avec une adresse qui se termine par @gmail.com.", true);
      signupForm.email.focus();
      return;
    }
    if (!isValidPhone216(phone)) {
      alertMsg("Numéro de téléphone invalide : il doit commencer par +216 suivi de 8 chiffres (ex. +216 20 123 456).", true);
      signupForm.phone.focus();
      return;
    }
    if (password.length < 8) { alertMsg("Le mot de passe doit contenir au moins 8 caractères.", true); return; }
    if (password !== confirm) { alertMsg("Les deux mots de passe ne correspondent pas.", true); return; }

    const btn = signupForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    const { data, error } = await db().auth.signUp({
      email,
      password,
      options: { data: { first_name, last_name, phone, post_id } }
    });
    btn.disabled = false;

    if (error) {
      const msg = (error.message.includes("déjà occupé") || error.message.includes("claimed_posts_pkey"))
        ? "Ce poste vient d'être pris. Choisissez un autre poste dans la liste."
        : "Inscription impossible : " + error.message;
      alertMsg(msg, true);
      await loadPosts();
      return;
    }
    if (data && data.session) {
      window.location.href = "member/index.html";
    } else {
      showTab("signin");
      infoMsg("<strong>Compte créé !</strong> Si la confirmation d'e-mail est activée, ouvrez votre Gmail et cliquez sur le lien de confirmation, puis connectez-vous ci-dessus.");
      alertMsg("Inscription enregistrée. Votre espace est prêt — connectez-vous pour le personnaliser.", false);
      signinForm.email.value = email;
    }
  });

  init();
})();
