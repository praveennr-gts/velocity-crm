/**
 * Email Marketing modal — mirrors the CRM's EmailMarketingPane in plain JS.
 *
 *   MarketingEmail.open({
 *     listings:     [...],         // listing rows (addr, city, price, beds, baths, sqft, type, photos)
 *     recipient:    "buyer@email", // optional pre-fill
 *     senderName:   "Stephan Huggins",
 *     senderOrg:    "Goldcoast Sotheby's",
 *     defaultTitle: "Property Showcase",
 *     defaultMessage: "I'd like to share these properties…",
 *     send: async ({recipient, subject, html, listingIds, accentColor, template, title, message}) => {
 *       // POST to the marketing email endpoint and return server's response.
 *     },
 *     onSent: ({result, recipient, listingIds}) => { ... toast/refresh ... },
 *     onClose: () => { ... optional cleanup ... }
 *   });
 *
 * The modal owns its own DOM; closing removes the wrap from <body>. The
 * caller's `send` callback is responsible for the actual HTTP call so this
 * module stays transport-agnostic.
 */
(function(){
  "use strict";

  function open(opts){
    opts = opts || {};
    var T = window.MarketingTemplates;
    if (!T) { window.alert("Marketing templates not loaded"); return null; }
    var listings = Array.isArray(opts.listings) ? opts.listings.slice() : [];
    var template = "showcase";
    var title    = opts.defaultTitle   || "Property Showcase";
    var message  = opts.defaultMessage || ("I'd like to share these properties — selected based on your preferences.");
    var accent   = "#0d315d";
    var themeName = "Navy";
    var recipient = opts.recipient || "";

    // ── Build the modal shell ───────────────────────────────────────
    var wrap = document.createElement("div");
    wrap.className = "mk-modal-wrap";
    wrap.innerHTML = ''
      + '<div class="mk-modal" role="dialog" aria-label="Email Marketing">'
      +   '<div class="mk-modal__left">'
      +     '<div class="mk-modal__hdr"><span class="mk-modal__hdr-ttl">'
      +       '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><polyline points="3 7 12 13 21 7"/></svg>'
      +       'Email Marketing'
      +     '</span><button class="mk-modal__x" aria-label="Close">&times;</button></div>'
      +     '<div class="mk-modal__left-body">'
      +       '<div class="mk-card"><div class="mk-card__hdr">Recipient</div>'
      +         '<div class="mk-card__body">'
      +           '<input type="email" class="mk-input" data-recipient placeholder="buyer@example.com" value="' + escAttr(recipient) + '" style="width:100%;"/>'
      +         '</div>'
      +       '</div>'
      +       '<div class="mk-card"><div class="mk-card__hdr">Template</div>'
      +         '<div class="mk-card__body" data-templates></div>'
      +       '</div>'
      +       '<div class="mk-card"><div class="mk-card__hdr">Listings (' + listings.length + ')</div>'
      +         '<div data-listings></div>'
      +       '</div>'
      +     '</div>'
      +   '</div>'
      +   '<div class="mk-modal__right">'
      +     '<div class="mk-controls-row">'
      +       '<input type="text" class="mk-input" data-title placeholder="Email title" value="' + escAttr(title) + '"/>'
      +       '<input type="text" class="mk-input" data-message placeholder="Intro message" value="' + escAttr(message) + '" style="flex:2;"/>'
      +       '<div data-color-wrap style="position:relative;">'
      +         '<button type="button" class="mk-input" data-color-btn style="display:inline-flex;align-items:center;gap:8px;min-width:120px;justify-content:flex-start;">'
      +           '<span data-color-sw style="width:16px;height:16px;border-radius:3px;background:' + accent + ';border:1px solid #d5d9e2;"></span>'
      +           '<span>Color</span>'
      +         '</button>'
      +       '</div>'
      +       '<div style="flex:0 0 auto;margin-left:auto;">'
      +         '<button type="button" class="mk-send-btn" data-send>Send</button>'
      +       '</div>'
      +     '</div>'
      +     '<div class="mk-preview-area" data-preview></div>'
      +   '</div>'
      + '</div>';
    document.body.appendChild(wrap);

    // Animate in
    requestAnimationFrame(function(){ requestAnimationFrame(function(){ wrap.classList.add("open"); }); });

    function close(){
      wrap.classList.remove("open");
      setTimeout(function(){ if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }, 200);
      document.removeEventListener("keydown", onKey);
      if (typeof opts.onClose === "function") opts.onClose();
    }
    function onKey(e){ if (e.key === "Escape") close(); }
    document.addEventListener("keydown", onKey);
    wrap.querySelector(".mk-modal__x").addEventListener("click", close);
    wrap.addEventListener("mousedown", function(e){ if (e.target === wrap) close(); });

    // ── Template picker ─────────────────────────────────────────────
    var tplHost = wrap.querySelector("[data-templates]");
    function renderTemplates(){
      tplHost.innerHTML = T.EMAIL_TEMPLATES.map(function(t){
        var on = t.key === template;
        return ''
          + '<div class="mk-template' + (on ? ' on' : '') + '" data-tpl="' + t.key + '">'
          +   '<div class="mk-template__radio"><span></span></div>'
          +   '<div class="mk-template__meta"><div class="mk-template__label">' + escHtml(t.label) + '</div>'
          +     '<div class="mk-template__desc">' + escHtml(t.desc) + '</div></div>'
          + '</div>';
      }).join("");
      tplHost.querySelectorAll(".mk-template").forEach(function(row){
        row.addEventListener("click", function(){
          template = row.getAttribute("data-tpl");
          renderTemplates();
          renderPreview();
        });
      });
    }

    // ── Listings sidebar ────────────────────────────────────────────
    var listingHost = wrap.querySelector("[data-listings]");
    function renderListingRows(){
      if (!listings.length) {
        listingHost.innerHTML = '<div style="padding:18px;font-size:12px;color:#94a3b8;text-align:center;">No listings selected.</div>';
        return;
      }
      listingHost.innerHTML = listings.map(function(l){
        var photo = T._helpers.photoOf(l) || "";
        return ''
          + '<div class="mk-listing-row" data-id="' + escAttr(l.id || "") + '">'
          +   '<div class="mk-listing-row__photo">' + (photo ? '<img alt="" src="' + escAttr(photo) + '"/>' : '') + '</div>'
          +   '<div class="mk-listing-row__meta">'
          +     '<div class="mk-listing-row__addr">' + escHtml(l.addr || "") + '</div>'
          +     '<div class="mk-listing-row__city">' + escHtml(l.city || "") + '</div>'
          +   '</div>'
          +   '<div class="mk-listing-row__price">' + T._helpers.priceText(l) + '</div>'
          + '</div>';
      }).join("");
    }

    // ── Color picker popover ────────────────────────────────────────
    var colorWrap = wrap.querySelector("[data-color-wrap]");
    var colorBtn  = wrap.querySelector("[data-color-btn]");
    var colorSw   = wrap.querySelector("[data-color-sw]");
    var colorPop  = null;
    function closeColor(){ if (colorPop) { colorPop.remove(); colorPop = null; } document.removeEventListener("mousedown", outsideColor); }
    function outsideColor(e){ if (colorPop && !colorWrap.contains(e.target)) closeColor(); }
    colorBtn.addEventListener("click", function(e){
      e.stopPropagation();
      if (colorPop) { closeColor(); return; }
      colorPop = document.createElement("div");
      colorPop.className = "mk-color-popover";
      colorPop.innerHTML = ''
        + '<div class="mk-color-grid">' + T.COLOR_SWATCHES.map(function(c){
            return '<button type="button" class="mk-color-swatch' + (c === accent ? ' on' : '') + '" data-c="' + c + '" style="background:' + c + ';"></button>';
          }).join("") + '</div>'
        + '<label style="display:flex;align-items:center;gap:8px;font-size:12px;color:#475569;">'
        +   '<span>Custom</span>'
        +   '<input type="color" data-color-input value="' + accent + '" style="width:36px;height:28px;border:1px solid #d5d9e2;border-radius:4px;padding:0;background:#fff;cursor:pointer;"/>'
        + '</label>';
      colorWrap.appendChild(colorPop);
      colorPop.querySelectorAll(".mk-color-swatch").forEach(function(sw){
        sw.addEventListener("click", function(){
          accent = sw.getAttribute("data-c");
          colorSw.style.background = accent;
          closeColor();
          renderPreview();
        });
      });
      colorPop.querySelector("[data-color-input]").addEventListener("input", function(e){
        accent = e.target.value;
        colorSw.style.background = accent;
        renderPreview();
      });
      setTimeout(function(){ document.addEventListener("mousedown", outsideColor); }, 0);
    });

    // ── Inputs ──────────────────────────────────────────────────────
    var titleEl = wrap.querySelector("[data-title]");
    var msgEl   = wrap.querySelector("[data-message]");
    var recipEl = wrap.querySelector("[data-recipient]");
    var sendBtn = wrap.querySelector("[data-send]");
    titleEl.addEventListener("input", function(){ title = titleEl.value; renderPreview(); });
    msgEl.addEventListener("input",   function(){ message = msgEl.value;  renderPreview(); });

    // ── Preview ─────────────────────────────────────────────────────
    var previewEl = wrap.querySelector("[data-preview]");
    function buildHtml(){
      return T.renderEmailHtml({
        listings: listings, template: template, accentColor: accent,
        title: title, message: message,
        senderName: opts.senderName || "Your Agent",
        senderOrg:  opts.senderOrg  || "",
        themeName:  themeName
      });
    }
    function renderPreview(){ previewEl.innerHTML = buildHtml(); }

    // ── Send ────────────────────────────────────────────────────────
    sendBtn.addEventListener("click", async function(){
      var rcpt = (recipEl.value || "").trim();
      if (!rcpt) { recipEl.focus(); return; }
      if (typeof opts.send !== "function") { window.alert("Send is not configured."); return; }
      var prev = sendBtn.textContent;
      sendBtn.disabled = true; sendBtn.textContent = "Sending…";
      try{
        var html = buildHtml();
        var result = await opts.send({
          recipient: rcpt,
          subject:   title,
          html:      html,
          listingIds: listings.map(function(l){ return l.id; }).filter(Boolean),
          accentColor: accent,
          template:  template,
          title:     title,
          message:   message
        });
        close();
        if (typeof opts.onSent === "function") opts.onSent({ result: result, recipient: rcpt, listingIds: listings.map(function(l){ return l.id; }) });
      } catch (err) {
        sendBtn.disabled = false; sendBtn.textContent = prev;
        window.alert("Send failed: " + (err && err.message ? err.message : err));
      }
    });

    // Initial paint
    renderTemplates();
    renderListingRows();
    renderPreview();

    return { close: close };
  }

  // ── helpers ─────────────────────────────────────────────────────
  function escHtml(s){ return String(s == null ? "" : s).replace(/[&<>]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;"}[c]; }); }
  function escAttr(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }

  window.MarketingEmail = { open: open };
})();
