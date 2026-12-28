/* ==========================================================================
   ACM FST-SBZ — Contenu de l'accueil modifiable par le technicien
   Charge site_content ('home') depuis Supabase et applique les remplacements.
   - texts : remplace les éléments [data-c="..."]
   - custom.sections : remplace totalement le HTML d'un sélecteur (ex. "#events")
   - custom.media : remplace window.ACM_MEDIA (galeries photos/posters/vidéos)
   - custom.html : clé -> innerHTML de l'élément [data-custom="clé"]
   ========================================================================== */
(function () {
  "use strict";

  const A = window.ACM;
  const esc = A.escapeHtml;

  function applyText(key, value) {
    const el = document.querySelector('[data-c="' + key.replace(/"/g, '\\"') + '"]');
    if (!el || value == null) return;
    if (el.querySelector(".brand-gradient-text")) {
      const words = String(value).trim().split(/\s+/);
      const last = words.pop() || "";
      const first = words.join(" ");
      const dot = el.querySelector(".dot");
      el.innerHTML = (dot ? dot.outerHTML + " " : "") + esc(first) +
        (first ? " " : "") + '<span class="brand-gradient-text">' + esc(last) + "</span>";
    } else if (el.classList.contains("eyebrow") && el.querySelector(".dot")) {
      el.innerHTML = '<span class="dot"></span>' + esc(value);
    } else {
      el.textContent = String(value);
    }
  }

  function applyContent(data) {
    if (!data || typeof data !== "object") return;
    const texts = data.texts || {};
    Object.keys(texts).forEach(k => applyText(k, texts[k]));

    const custom = data.custom || {};
    if (custom.media && typeof custom.media === "object") {
      window.ACM_MEDIA = Object.assign({}, window.ACM_MEDIA || {}, custom.media);
    }
    if (custom.sections && typeof custom.sections === "object") {
      Object.keys(custom.sections).forEach(sel => {
        try {
          const el = document.querySelector(sel);
          if (el) el.innerHTML = String(custom.sections[sel]);
        } catch (e) { /* sélecteur invalide ignoré */ }
      });
    }
    if (custom.html && typeof custom.html === "object") {
      Object.keys(custom.html).forEach(k => {
        const el = document.querySelector('[data-custom="' + k + '"]');
        if (el) el.innerHTML = String(custom.html[k]);
      });
    }
    window.dispatchEvent(new CustomEvent("acm:content-updated", { detail: data }));
  }

  async function load() {
    if (!A.configured()) return;
    try {
      const { data, error } = await A.db().from("site_content").select("value").eq("key", "home").maybeSingle();
      if (!error && data && data.value) applyContent(data.value);
    } catch (e) { /* site statique intact en cas d'indisponibilité */ }
  }

  // Exécution dès que possible ; ré-applique si le DOM n'est pas encore prêt
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", load, { once: true });
  } else {
    load();
  }
})();
