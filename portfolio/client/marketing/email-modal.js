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
    // Pool the search-add box draws from: visitor's other saved listings
    // (or anything else the caller passes), minus the ones already in
    // `listings`. Filtered live by `searchQuery`.
    var availableListings = Array.isArray(opts.availableListings) ? opts.availableListings.slice() : [];
    var searchQuery = "";
    var template = "showcase";
    var title    = opts.defaultTitle   || "Listings I'm Considering";
    var message  = opts.defaultMessage || ("I'd like to share these properties — selected based on your preferences.");
    var accent   = "#0d315d";
    var themeName = "Navy";
    var recipient = opts.recipient || "";

    // ── Build the modal shell ───────────────────────────────────────
    var wrap = document.createElement("div");
    wrap.className = "mk-modal-wrap";
    wrap.innerHTML = ''
      + '<div class="mk-modal" role="dialog" aria-label="Share">'
      +   '<div class="mk-modal__left">'
      +     '<div class="mk-modal__hdr"><span class="mk-modal__hdr-ttl">'
      +       '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><polyline points="3 7 12 13 21 7"/></svg>'
      +       'Share'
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
      +       '<div class="mk-card"><div class="mk-card__hdr" data-listings-hdr>Listings (' + listings.length + ')</div>'
      +         '<div class="mk-listing-search" style="position:relative;">'
      +           '<div class="mk-listing-search__row">'
      +             '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="mk-listing-search__icon"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>'
      +             '<input type="text" class="mk-listing-search__input" data-listing-search placeholder="Add Listing By Address"/>'
      +           '</div>'
      +           '<div class="mk-listing-search__suggest" data-suggest hidden></div>'
      +         '</div>'
      +         '<div data-listings></div>'
      +       '</div>'
      +     '</div>'
      +   '</div>'
      +   '<div class="mk-modal__right">'
      +     '<div class="mk-controls-row">'
      +       '<button type="button" class="mk-dd-btn" data-title-btn>'
      +         '<span>Title</span>'
      +         '<span class="mk-dd-chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg></span>'
      +       '</button>'
      +       '<button type="button" class="mk-dd-btn" data-message-btn>'
      +         '<span>Message</span>'
      +         '<span class="mk-dd-chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg></span>'
      +       '</button>'
      +       '<div data-color-wrap style="position:relative;">'
      +         '<button type="button" class="mk-dd-btn" data-color-btn>'
      +           '<span style="display:inline-flex;align-items:center;gap:8px;"><span data-color-sw style="width:16px;height:16px;border-radius:3px;background:' + accent + ';border:1px solid #d5d9e2;"></span><span>Color</span></span>'
      +           '<span class="mk-dd-chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg></span>'
      +         '</button>'
      +       '</div>'
      +       '<div style="flex:0 0 auto;margin-left:auto;">'
      +         '<button type="button" class="mk-send-btn" data-send>Send</button>'
      +       '</div>'
      +     '</div>'
      +     '<div class="mk-drawer" data-title-drawer hidden>'
      +       '<input type="text" class="mk-input mk-drawer-input" data-title placeholder="Email title" value="' + escAttr(title) + '"/>'
      +       '<button type="button" class="mk-drawer-x" data-title-close aria-label="Close">&times;</button>'
      +     '</div>'
      +     '<div class="mk-drawer" data-message-drawer hidden>'
      +       '<textarea class="mk-input mk-drawer-input mk-drawer-textarea" data-message placeholder="Intro message">' + escHtml(message) + '</textarea>'
      +       '<button type="button" class="mk-drawer-x" data-message-close aria-label="Close">&times;</button>'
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

    // ── Listing search-add ──────────────────────────────────────────
    // Mirrors the velocity EmailMarketingPane "Add Listing By Address"
    // search: filter availableListings by query, show suggestions panel
    // below the input, click to append into `listings`.
    var listingsHdr   = wrap.querySelector("[data-listings-hdr]");
    var searchInput   = wrap.querySelector("[data-listing-search]");
    var suggestHost   = wrap.querySelector("[data-suggest]");
    function refreshListingsHdr(){
      listingsHdr.textContent = "Listings (" + listings.length + ")";
    }
    function filterSuggestions(){
      var nq = searchQuery.trim().toLowerCase();
      if (!nq) return [];
      return availableListings.filter(function(l){
        if (listings.some(function(x){ return x.id === l.id; })) return false;
        var hay = ((l.addr || "") + " " + (l.city || "")).toLowerCase();
        return hay.indexOf(nq) !== -1;
      }).slice(0, 6);
    }
    function positionSuggest(){
      // Suggest panel is position:fixed so it escapes the .mk-card overflow
      // clip (which otherwise breaks the card's rounded corners). Anchor it
      // to the search row's screen rect each time it renders.
      var rowEl = wrap.querySelector(".mk-listing-search__row");
      if (!rowEl) return;
      var r = rowEl.getBoundingClientRect();
      suggestHost.style.left  = r.left + "px";
      suggestHost.style.top   = (r.bottom + 4) + "px";
      suggestHost.style.width = r.width + "px";
    }
    function renderSuggestions(){
      var matches = filterSuggestions();
      if (!matches.length) { suggestHost.hidden = true; suggestHost.innerHTML = ""; return; }
      suggestHost.hidden = false;
      positionSuggest();
      suggestHost.innerHTML = matches.map(function(l){
        return ''
          + '<div class="mk-suggest-row" data-add-id="' + escAttr(l.id || "") + '">'
          +   '<div class="mk-suggest-row__addr">' + escHtml(l.addr || "") + '</div>'
          +   '<div class="mk-suggest-row__city">' + escHtml(l.city || "") + '</div>'
          + '</div>';
      }).join("");
      suggestHost.querySelectorAll("[data-add-id]").forEach(function(row){
        row.addEventListener("click", function(){
          var id = row.getAttribute("data-add-id");
          var listing = availableListings.find(function(l){ return l.id === id; });
          if (!listing) return;
          listings.push(listing);
          searchQuery = "";
          searchInput.value = "";
          renderListingRows();
          renderSuggestions();
          refreshListingsHdr();
          renderPreview();
        });
      });
    }
    if (searchInput) {
      searchInput.addEventListener("input", function(){
        searchQuery = searchInput.value;
        renderSuggestions();
      });
      // Hide suggestions on outside click; the search input itself doesn't
      // trigger this because input clicks don't bubble out before the
      // input handler.
      document.addEventListener("mousedown", function(e){
        if (!wrap.querySelector(".mk-listing-search").contains(e.target) &&
            !suggestHost.contains(e.target)) {
          suggestHost.hidden = true;
        }
      });
      // Suggest panel is position:fixed; re-anchor on scroll/resize so it
      // tracks the search row as the modal's left pane scrolls.
      var reposition = function(){ if (!suggestHost.hidden) positionSuggest(); };
      var scrollHost = wrap.querySelector(".mk-modal__left-body");
      if (scrollHost) scrollHost.addEventListener("scroll", reposition, { passive: true });
      window.addEventListener("scroll", reposition, true);
      window.addEventListener("resize", reposition);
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
      // Close the title / message drawers when opening the color popover
      // so only one of the three controls is open at a time.
      var td = wrap.querySelector("[data-title-drawer]");
      var md = wrap.querySelector("[data-message-drawer]");
      if (td) td.hidden = true;
      if (md) md.hidden = true;
      var tb = wrap.querySelector("[data-title-btn]");
      var mb = wrap.querySelector("[data-message-btn]");
      if (tb) tb.classList.remove("on");
      if (mb) mb.classList.remove("on");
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
    var titleEl   = wrap.querySelector("[data-title]");
    var msgEl     = wrap.querySelector("[data-message]");
    var recipEl   = wrap.querySelector("[data-recipient]");
    var sendBtn   = wrap.querySelector("[data-send]");
    var titleBtn  = wrap.querySelector("[data-title-btn]");
    var msgBtn    = wrap.querySelector("[data-message-btn]");
    var titleDrw  = wrap.querySelector("[data-title-drawer]");
    var msgDrw    = wrap.querySelector("[data-message-drawer]");
    titleEl.addEventListener("input", function(){ title = titleEl.value; renderPreview(); });
    msgEl.addEventListener("input",   function(){ message = msgEl.value;  renderPreview(); });

    // ── Title / Message drawer toggles ─────────────────────────────
    // Mirrors the velocity EmailMarketingPane: clicking the dropdown
    // button slides a drawer in between the toolbar and the preview;
    // only one drawer (title / message / color) is open at a time.
    function setDrawer(which){
      var openTitle   = which === "title";
      var openMessage = which === "message";
      titleDrw.hidden = !openTitle;
      msgDrw.hidden   = !openMessage;
      titleBtn.classList.toggle("on", openTitle);
      msgBtn.classList.toggle("on", openMessage);
      if (openTitle || openMessage) closeColor();
      if (openTitle) titleEl.focus();
      if (openMessage) msgEl.focus();
    }
    titleBtn.addEventListener("click", function(){ setDrawer(titleDrw.hidden ? "title" : null); });
    msgBtn.addEventListener("click",   function(){ setDrawer(msgDrw.hidden   ? "message" : null); });
    wrap.querySelector("[data-title-close]").addEventListener("click",   function(){ setDrawer(null); });
    wrap.querySelector("[data-message-close]").addEventListener("click", function(){ setDrawer(null); });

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
