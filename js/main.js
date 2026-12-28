/* ==========================================================================
   ACM FST-SBZ — Interactions, animations & media galleries
   ========================================================================== */
(function () {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Boot screen ---------- */
  const boot = document.getElementById("boot-screen");
  if (boot && !reduceMotion) {
    const bar = boot.querySelector(".boot-bar > span");
    const pct = boot.querySelector(".boot-meta .pct");
    let progress = 0;
    let finished = false;

    function finishBoot() {
      if (finished) return;
      finished = true;
      if (bar) bar.style.width = "100%";
      if (pct) pct.textContent = "100%";
      window.setTimeout(() => boot.classList.add("hidden-boot"), 180);
    }

    const timer = window.setInterval(() => {
      progress = Math.min(100, progress + Math.max(4, (100 - progress) * 0.18));
      if (bar) bar.style.width = progress.toFixed(0) + "%";
      if (pct) pct.textContent = Math.round(progress) + "%";
      if (progress >= 98) { window.clearInterval(timer); finishBoot(); }
    }, 42);

    window.addEventListener("keydown", () => { window.clearInterval(timer); finishBoot(); }, { once: true });
    window.addEventListener("pointerdown", () => { window.clearInterval(timer); finishBoot(); }, { once: true });
    window.setTimeout(() => { window.clearInterval(timer); finishBoot(); }, 1400);
  } else if (boot) {
    boot.remove();
  }

  /* ---------- Header ---------- */
  const header = document.getElementById("site-header");
  const menuBtn = document.getElementById("menu-toggle");
  const mobileNav = document.getElementById("mobile-nav");
  const navLinks = Array.from(document.querySelectorAll(".nav-main a[href^='#'], .mobile-nav a[href^='#']"));
  const sections = navLinks.map(a => document.querySelector(a.getAttribute("href"))).filter(Boolean);

  function onScroll() {
    if (header) header.classList.toggle("scrolled", window.scrollY > 12);
    let current = "";
    for (const sec of sections) {
      if (sec.getBoundingClientRect().top <= 140) current = "#" + sec.id;
    }
    navLinks.forEach(a => a.classList.toggle("active", a.getAttribute("href") === current && current !== ""));
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  if (menuBtn && mobileNav) {
    menuBtn.addEventListener("click", () => {
      const open = mobileNav.classList.toggle("open");
      menuBtn.setAttribute("aria-expanded", String(open));
      menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    });
    mobileNav.querySelectorAll("a").forEach(a => a.addEventListener("click", () => {
      mobileNav.classList.remove("open");
      menuBtn.setAttribute("aria-expanded", "false");
    }));
  }

  /* ---------- Reveal on scroll (crisp, staggered) ---------- */
  const reveals = document.querySelectorAll(".reveal");
  if (!reduceMotion && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -40px 0px" });
    reveals.forEach((el) => observer.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("visible"));
  }

  /* ---------- Floating squares ---------- */
  document.querySelectorAll(".float-squares").forEach((layer, li) => {
    const count = Number(layer.dataset.count || 10);
    for (let i = 0; i < count; i++) {
      const sq = document.createElement("span");
      sq.className = "square" + (i % 5 === 0 ? " amber" : "") + (i % 4 === 0 ? " solid" : "") + (i % 3 === 0 ? " lg" : i % 3 === 1 ? " sm" : "");
      sq.style.left = (4 + ((i * 31 + li * 13) % 88)) + "%";
      sq.style.top = (6 + ((i * 23 + li * 17) % 82)) + "%";
      sq.style.setProperty("--dur", (11 + (i % 7) * 2.3) + "s");
      sq.style.setProperty("--delay", "-" + ((i * 1.7) % 12) + "s");
      sq.style.setProperty("--rot", ((i * 29) % 70 - 35) + "deg");
      sq.style.setProperty("--dx", (((i % 5) - 2) * 18) + "px");
      sq.style.setProperty("--dy", (-18 - (i % 4) * 12) + "px");
      layer.appendChild(sq);
    }
  });

  /* ---------- Media galleries ---------- */
  const media = window.ACM_MEDIA || { events: {}, competitions: {}, team: {} };
  const ICONS = {
    photo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>',
    poster: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 4h18v14H3z"/><path d="M7 9h10M7 13h6M8 21h8"/></svg>',
    video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m10 9 5 3-5 3z"/></svg>'
  };
  const SLOT_LABELS = {
    photo: ["Photo slot", "Awaiting event photos"],
    poster: ["Poster slot", "Awaiting event posters"],
    video: ["Video slot", "Awaiting event videos"]
  };

  function buildMediaItem(item, type, group) {
    const figure = document.createElement("figure");
    figure.className = "media-item";
    const isVideo = type === "videos";
    const caption = item.caption || (type === "photos" ? "Event photo" : type === "posters" ? "Event poster" : "Event video");

    if (isVideo && item.youtube) {
      const iframe = document.createElement("iframe");
      iframe.src = item.youtube + (item.youtube.includes("?") ? "&" : "?") + "rel=0";
      iframe.title = caption;
      iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
      iframe.allowFullscreen = true;
      iframe.style.cssText = "width:100%;aspect-ratio:9/16;border:0;display:block;background:#041b2d;";
      figure.appendChild(iframe);
    } else {
      const el = document.createElement(isVideo ? "video" : "img");
      el.src = item.src;
      el.alt = caption;
      if (isVideo) {
        el.preload = "metadata";
        if (item.poster) el.poster = item.poster;
        el.controls = true;
        el.playsInline = true;
      } else {
        el.loading = "lazy";
        el.style.cursor = "zoom-in";
        el.addEventListener("click", () => openLightbox({ kind: "img", src: el.src, alt: el.alt }));
      }
      figure.appendChild(el);
      if (isVideo) {
        const expand = document.createElement("button");
        expand.type = "button";
        expand.className = "media-expand";
        expand.setAttribute("aria-label", "Agrandir la vidéo");
        expand.title = "Agrandir";
        expand.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
        expand.addEventListener("click", () => openLightbox({ kind: "video", src: item.src, poster: item.poster || "", caption: caption }));
        figure.appendChild(expand);
      }
    }
    const figcaption = document.createElement("figcaption");
    figcaption.textContent = caption;
    figure.appendChild(figcaption);
    return figure;
  }

  function renderGallery(group, type, grid) {
    if (!grid) return;
    const data = window.ACM_MEDIA || media;
    const items = (data[group] && data[group][type]) || [];
    grid.innerHTML = "";
    if (items.length === 0) {
      return; // no placeholder cards when empty
    }
    items.forEach(item => grid.appendChild(buildMediaItem(item, type, group)));
  }

  function renderAllGalleries() {
    document.querySelectorAll(".media-gallery").forEach(grid => {
      renderGallery(grid.dataset.group, grid.dataset.type, grid);
    });
  }
  renderAllGalleries();
  window.addEventListener("acm:content-updated", renderAllGalleries);

  document.querySelectorAll(".media-tabs").forEach(tabs => {
    tabs.addEventListener("click", (e) => {
      const btn = e.target.closest(".media-tab");
      if (!btn) return;
      const panel = tabs.closest(".media-panel");
      tabs.querySelectorAll(".media-tab").forEach(b => {
        b.classList.toggle("active", b === btn);
        b.setAttribute("aria-selected", String(b === btn));
      });
      panel.querySelectorAll(".media-gallery").forEach(g => {
        g.hidden = g.dataset.type !== btn.dataset.type;
      });
    });
  });

  /* Lightbox */
  const lightbox = document.getElementById("media-lightbox");
  function openLightbox(item) {
    if (!lightbox) return;
    const box = lightbox.querySelector(".lightbox-content");
    box.innerHTML = "";
    if (item.kind === "video") {
      const v = document.createElement("video");
      v.src = item.src;
      if (item.poster) v.poster = item.poster;
      v.controls = true;
      v.autoplay = true;
      v.playsInline = true;
      v.style.maxHeight = "85vh";
      v.style.maxWidth = "min(100%, 56vh)";
      box.appendChild(v);
    } else {
      const clone = document.createElement("img");
      clone.src = item.src;
      clone.alt = item.alt || "";
      box.appendChild(clone);
    }
    lightbox.classList.add("open");
    document.body.style.overflow = "hidden";
  }
  function closeLightbox() {
    if (!lightbox) return;
    const v = lightbox.querySelector("video");
    if (v) v.pause();
    lightbox.classList.remove("open");
    lightbox.querySelector(".lightbox-content").innerHTML = "";
    document.body.style.overflow = "";
  }
  if (lightbox) {
    lightbox.querySelector(".close-lightbox").addEventListener("click", closeLightbox);
    lightbox.addEventListener("click", (e) => { if (e.target === lightbox) closeLightbox(); });
    window.addEventListener("keydown", (e) => { if (e.key === "Escape") closeLightbox(); });
  }

  /* ---------- Team photos ---------- */
  document.querySelectorAll(".team-card[data-member]").forEach(card => {
    const src = media.team && media.team[card.dataset.member];
    if (!src) return;
    const avatar = card.querySelector(".team-avatar");
    if (!avatar) return;
    const img = document.createElement("img");
    img.src = src;
    img.alt = card.querySelector("h3")?.textContent || "Team member";
    img.loading = "lazy";
    avatar.appendChild(img);
    const initials = avatar.querySelector(".initials");
    if (initials) initials.remove();
  });

  /* ---------- Join form validation ---------- */
  const form = document.getElementById("join-form");
  if (form) {
    // Option B: Google Apps Script Web App URL (ends with /exec).
    // Leave empty to keep demo mode (no data stored).
    const JOIN_ENDPOINT = "https://script.google.com/macros/s/AKfycbzLlbQKd8NKMT53fFkZqizWfLU4b8tefrsxm6GQNZWCla-QcQ4hy85WAQMnIR3QQ4fR/exec";

    const success = document.getElementById("form-success");
    const submitBtn = form.querySelector('button[type="submit"]');
    const motivation = document.getElementById("motivation");
    const count = document.getElementById("motivation-count");
    if (motivation && count) {
      motivation.addEventListener("input", () => { count.textContent = motivation.value.length + " / 2000"; });
    }

    const isGmail = (v) => /^[^\s@]+@gmail\.com$/i.test(String(v || "").trim());
    const defaultEmailError = "Please enter a Gmail address ending with @gmail.com.";
    const normalizePhone = (v) => String(v || "").replace(/[\s.\-()]/g, "");
    const isValidPhone216 = (v) => /^\+216\d{8}$/.test(normalizePhone(v));

    // Live feedback on the email and phone fields
    form.email.addEventListener("input", () => {
      const wrap = form.email.closest(".form-field");
      const msgEl = wrap ? wrap.querySelector(".error-msg") : null;
      if (msgEl) msgEl.textContent = defaultEmailError;
      if (isGmail(form.email.value)) {
        if (wrap) wrap.classList.remove("invalid");
        form.email.setAttribute("aria-invalid", "false");
      }
    });
    form.phone.addEventListener("input", () => {
      const wrap = form.phone.closest(".form-field");
      if (isValidPhone216(form.phone.value)) {
        if (wrap) wrap.classList.remove("invalid");
        form.phone.setAttribute("aria-invalid", "false");
      }
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      let valid = true;
      form.querySelectorAll("[required]").forEach(field => {
        const wrap = field.closest(".form-field");
        let ok = field.value.trim() !== "" && field.checkValidity();
        if (field.name === "email" && !isGmail(field.value)) {
          ok = false;
          const msgEl = wrap ? wrap.querySelector(".error-msg") : null;
          if (msgEl) msgEl.textContent = field.value.trim() === ""
            ? "Please enter your Gmail address (@gmail.com)."
            : "Only Gmail addresses ending with @gmail.com are accepted (no @outlook, @yahoo, etc.).";
        }
        if (field.name === "phone" && !isValidPhone216(field.value)) {
          ok = false;
          const msgEl = wrap ? wrap.querySelector(".error-msg") : null;
          if (msgEl) msgEl.textContent = field.value.trim() === ""
            ? "Please enter your phone number (+216 followed by 8 digits)."
            : "Phone must start with +216 followed by exactly 8 digits (e.g. +216 20 123 456).";
        }
        if (wrap) wrap.classList.toggle("invalid", !ok);
        field.setAttribute("aria-invalid", String(!ok));
        if (!ok) valid = false;
      });
      if (!valid) {
        const firstInvalid = form.querySelector("[aria-invalid='true']");
        if (firstInvalid) firstInvalid.focus();
        return;
      }

      const payload = {
        fullName: form.fullName.value.trim(),
        email: form.email.value.trim(),
        phone: normalizePhone(form.phone.value),
        fieldOfStudy: form.fieldOfStudy.value.trim(),
        experience: form.experience.value.trim(),
        motivation: form.motivation.value.trim(),
        submittedAt: new Date().toISOString()
      };

      if (submitBtn) { submitBtn.disabled = true; submitBtn.style.opacity = "0.7"; }
      if (success) { success.className = "form-success"; success.textContent = ""; }

      try {
        // 1) Google Sheets (Apps Script) — sauvegarde / suivi existant
        if (JOIN_ENDPOINT) {
          // mode: 'no-cors' lets the browser send the data to Google Apps Script
          // from a local/file or static-hosted page without CORS blocking.
          await fetch(JOIN_ENDPOINT, {
            method: "POST",
            mode: "no-cors",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload)
          });
        }
        // 2) Base Supabase — visible uniquement par le technicien, puis transmise à la RH
        if (window.ACM && window.ACM.configured()) {
          const { error } = await window.ACM.db().rpc("submit_application", {
            p_full_name: payload.fullName,
            p_email: payload.email,
            p_phone: payload.phone,
            p_field_of_study: payload.fieldOfStudy,
            p_experience: payload.experience,
            p_motivation: payload.motivation
          });
          if (error) throw error;
        }
        if (!JOIN_ENDPOINT && !(window.ACM && window.ACM.configured())) {
          // Demo mode (no endpoint configured): simulate success locally.
          await new Promise(r => setTimeout(r, 250));
        }

        if (success) {
          success.className = "form-success show";
          success.innerHTML = "<strong>Application received — thank you!</strong> We'll review it and get back to you by email.";
          success.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        form.reset();
        if (count) count.textContent = "0 / 2000";
        form.querySelectorAll(".form-field").forEach(w => w.classList.remove("invalid"));
        form.querySelectorAll("[aria-invalid]").forEach(f => f.setAttribute("aria-invalid", "false"));
      } catch (err) {
        const errText = String((err && err.message) || err || "");
        if (errText.toLowerCase().indexOf("gmail") !== -1) {
          const wrap = form.email.closest(".form-field");
          const msgEl = wrap ? wrap.querySelector(".error-msg") : null;
          if (msgEl) msgEl.textContent = "Only Gmail addresses ending with @gmail.com are accepted.";
          if (wrap) wrap.classList.add("invalid");
          form.email.setAttribute("aria-invalid", "true");
          form.email.focus();
          return;
        }
        if (success) {
          success.className = "form-success show";
          success.style.borderColor = "#c0281f66";
          success.style.background = "#c0281f14";
          success.style.color = "#a91f18";
          success.innerHTML = "<strong>Submission failed.</strong> Please check your connection and try again, or contact us at <a href='mailto:acm.fst.sbz@gmail.com'>acm.fst.sbz@gmail.com</a>.";
        }
      } finally {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.style.opacity = ""; }
      }
    });
  }

  /* ---------- Year ---------- */
  document.querySelectorAll("[data-year]").forEach(el => { el.textContent = String(new Date().getFullYear()); });
})();
