// ── Google server-side OAuth (authorization-code + offline) ──────────────────
// Durable provider reconnect. Exposes window.googleServerFlow, consumed by
// gmail.js when the flag VELOCITY_CONFIG.google.serverFlow is ON.
//
// Why this exists: the legacy GIS *token* flow (initTokenClient) returns ~1-hour
// access tokens with NO refresh token, so the connection dies after ~1 hr or a
// logout and needs a fresh user click. This module uses the GIS *code* client
// (initCodeClient) to obtain an auth CODE, which the backend exchanges (with the
// client secret) for a refresh token stored AES-GCM-encrypted server-side. The
// browser thereafter fetches short-lived access tokens from the backend, which
// refreshes them silently. The refresh token NEVER reaches the browser.
//
// Load order: after config.js (needs VELOCITY_CONFIG) and after the GIS client
// script (accounts.google.com/gsi/client). Talks to the CRM backend only via
// window.__velocityGoogleOAuth — the authenticated bridge installed by the Next
// app in store/provider.tsx (which carries the dev-header / JWT auth + base URL
// that a plain public script can't reproduce on its own).

(function () {
  function googleCfg() { return ((window.VELOCITY_CONFIG || {}).google) || {}; }

  // The flag gate. When false the whole module is inert and gmail.js keeps
  // using the legacy GIS token flow byte-for-byte.
  function enabled() { return !!googleCfg().serverFlow; }

  function bridge() { return window.__velocityGoogleOAuth || null; }

  function scopeString() {
    var c = googleCfg();
    return c.scopeString || (c.scopes || []).join(" ");
  }

  // Connect: GIS popup code client → auth code → backend exchange.
  // Resolves { email } on success; rejects on cancel / error / misconfig.
  function connect() {
    return new Promise(function (resolve, reject) {
      if (!enabled()) return reject(new Error("Google server flow is disabled"));
      var b = bridge();
      if (!b || !b.exchange) {
        return reject(new Error("Google OAuth bridge not ready (CRM app not mounted yet)"));
      }
      if (typeof google === "undefined" || !(google.accounts && google.accounts.oauth2)) {
        return reject(new Error("Google Identity Services not loaded"));
      }
      var clientId = googleCfg().clientId;
      if (!clientId) return reject(new Error("Google clientId not configured"));

      var codeClient;
      try {
        codeClient = google.accounts.oauth2.initCodeClient({
          client_id: clientId,
          scope: scopeString(),
          ux_mode: "popup",
          // access_type=offline + prompt=consent are what make Google issue a
          // durable refresh token on the code exchange (and re-issue it on
          // reconsent). The popup flow uses the special "postmessage" redirect
          // URI; the backend exchange sends the same value.
          access_type: "offline",
          prompt: "consent",
          callback: function (resp) {
            if (resp && resp.error) {
              return reject(new Error(resp.error_description || resp.error));
            }
            if (!resp || !resp.code) {
              return reject(new Error("Google returned no authorization code"));
            }
            b.exchange(resp.code, "postmessage").then(function (out) {
              resolve({ email: (out && out.email) || null });
            }).catch(reject);
          },
          error_callback: function (err) {
            reject(new Error((err && (err.message || err.type)) || "Google code client error"));
          },
        });
      } catch (e) {
        return reject(e);
      }
      try { codeClient.requestCode(); } catch (e) { reject(e); }
    });
  }

  // Fetch a valid access token from the backend (refreshed server-side near
  // expiry). Resolves { accessToken, expiresAt } or null when not connected.
  function getToken() {
    var b = bridge();
    if (!b || !b.getToken) return Promise.reject(new Error("Google OAuth bridge not ready"));
    return b.getToken();
  }

  // Disconnect: revoke at Google + delete the server-side row. Best-effort.
  function disconnect() {
    var b = bridge();
    if (!b || !b.disconnect) return Promise.resolve();
    return b.disconnect();
  }

  window.googleServerFlow = {
    enabled: enabled,
    connect: connect,
    getToken: getToken,
    disconnect: disconnect,
  };
})();
