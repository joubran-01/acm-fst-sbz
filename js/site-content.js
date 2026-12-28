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

  function formatEventDate(d) {
    if (!d) return "Date à préciser";
    const dt = new Date(d + "T00:00:00");
    if (isNaN(dt.getTime())) return String(d);
    return dt.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  }

  function buildEventCard(ev) {
    const li = document.createElement("li");
    li.className = "reveal visible";
    const finished = ev.status === "finished";
    const isComp = ev.kind === "competition";
    const dateInfo = formatEventDate(ev.event_date) + (ev.location ? " · " + ev.location : "");
    const html =
      '<div class="card-interactive' + (finished ? " finished-card" : "") + '">' +
        '<div class="badges">' +
          (finished
            ? '<span class="badge finished">Terminé</span>'
            : '<span class="badge soon">À venir</span>') +
          '<span class="badge ' + (isComp ? "amber" : "blue") + '">' + (isComp ? "Compétition" : "Événement") + '</span>' +
          '<span class="badge outline">' + esc(dateInfo) + '</span>' +
        '</div>' +
        '<h4 class="card-title">' + esc(ev.title) + '</h4>' +
        (ev.description ? '<p class="card-body">' + esc(ev.description) + '</p>' : '') +
        (ev.poster_url
          ? '<div style="margin-top:1rem"><a href="' + esc(ev.poster_url) + '" target="_blank" rel="noopener" title="Cliquer pour agrandir l’affiche">' +
            '<img src="' + esc(ev.poster_url) + '" alt="Affiche — ' + esc(ev.title) + '" loading="lazy" ' +
            'style="max-height:320px;width:auto;max-width:100%;border-radius:.6rem;display:block;object-fit:contain;background:#041b2d;cursor:zoom-in"></a></div>'
          : '') +
        (ev.link
          ? '<div style="margin-top:1.25rem"><a class="btn-amber" href="' + esc(ev.link) + '" target="_blank" rel="noopener"><span>Détails / S’inscrire</span></a></div>'
          : '') +
      '</div>';
    li.innerHTML = html;
    return li;
  }

  async function loadPublishedEvents() {
    try {
      const { data, error } = await A.db()
        .from("events")
        .select("*")
        .order("event_date", { ascending: false, nullsFirst: false });
      if (error || !data) return; // table pas encore créée : site statique intact

      const buckets = {
        "events-past": [], "events-upcoming": [],
        "competitions-past": [], "competitions-upcoming": []
      };
      data.forEach(ev => {
        const base = ev.kind === "competition" ? "competitions" : "events";
        const key = base + (ev.status === "finished" ? "-past" : "-upcoming");
        buckets[key].push(ev);
      });

      Object.keys(buckets).forEach(key => {
        const ol = document.querySelector('[data-db-list="' + key + '"]');
        if (!ol) return;
        // Retire uniquement les cartes précédemment insérées (pas le contenu statique d'origine)
        ol.querySelectorAll("[data-db-item]").forEach(n => n.remove());
        const items = buckets[key];
        const placeholders = ol.querySelectorAll("[data-db-placeholder]");
        placeholders.forEach(p => { p.style.display = items.length ? "none" : ""; });
        items.slice().reverse().forEach(ev => {
          const li = buildEventCard(ev);
          li.setAttribute("data-db-item", "true");
          ol.prepend(li);
        });
      });
    } catch (e) { /* silencieux : le site public reste lisible */ }
  }

  async function load() {
    if (!A.configured()) return;
    try {
      const { data, error } = await A.db().from("site_content").select("value").eq("key", "home").maybeSingle();
      if (!error && data && data.value) applyContent(data.value);
    } catch (e) { /* site statique intact en cas d'indisponibilité */ }
    loadPublishedEvents();
  }

  // Exécution dès que possible ; ré-applique si le DOM n'est pas encore prêt
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", load, { once: true });
  } else {
    load();
  }
})();
