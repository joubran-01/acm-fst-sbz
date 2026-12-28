/* ==========================================================================
   ACM FST-SBZ — Client Supabase partagé (Auth + DB + Storage)
   ========================================================================== */
(function () {
  "use strict";

  const config = window.ACM_CONFIG || {};
  let client = null;

  function configured() {
    return Boolean(config.supabaseUrl && config.supabaseAnonKey && window.supabase);
  }

  function getClient() {
    if (client) return client;
    if (!configured()) return null;
    client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
    return client;
  }

  function showSetupWarning(container) {
    if (!container) return;
    container.innerHTML =
      '<div class="setup-warning">' +
      '<strong>Configuration requise</strong>' +
      '<p>Le projet Supabase n’est pas encore branché. Ouvrez <code>js/config.js</code> et renseignez <code>supabaseUrl</code> et <code>supabaseAnonKey</code>, puis exécutez <code>supabase/schema.sql</code> dans l’éditeur SQL de Supabase.</p>' +
      '</div>';
  }

  window.ACM = {
    config: config,
    configured: configured,
    db: getClient,
    showSetupWarning: showSetupWarning,
    escapeHtml: function (s) {
      return String(s == null ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    },
    formatDate: function (d) {
      if (!d) return "—";
      try {
        return new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
      } catch (e) { return String(d); }
    },
    formatTime: function (d) {
      if (!d) return "";
      try {
        return new Date(d).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
      } catch (e) { return ""; }
    }
  };
})();
