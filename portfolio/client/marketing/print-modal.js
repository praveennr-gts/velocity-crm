/**
 * Print Marketing modal — preview + PDF download.
 *
 *   MarketingPrint.open({
 *     listings: [...],
 *     defaultTitle: "Property Showcase",
 *     onClose: () => {}
 *   });
 *
 * Uses jsPDF + html2canvas (loaded by the host page from CDN) to rasterize
 * each `.pm-print-page` element in the preview and save as a single PDF.
 * If neither library is loaded, falls back to `window.print()` so the user
 * still gets something usable.
 */
(function(){
  "use strict";

  var PDF_MAX = 30;
  var PDF_MAX_COMPLETE = 10;

  function open(opts){
    opts = opts || {};
    var T = window.MarketingTemplates;
    if (!T) { window.alert("Marketing templates not loaded"); return null; }
    var listings = Array.isArray(opts.listings) ? opts.listings.slice() : [];
    // Pool the search-add box draws from — typically the visitor's other
    // saved listings. Filtered live by `searchQuery`. Mirrors the same
    // shape the Share/Email modal uses.
    var availableListings = Array.isArray(opts.availableListings) ? opts.availableListings.slice() : [];
    var searchQuery = "";
    var template = "detail";
    var title    = opts.defaultTitle || "Listings I'm Considering";
    var accent   = "#0d315d";

    var wrap = document.createElement("div");
    wrap.className = "mk-modal-wrap";
    wrap.innerHTML = ''
      + '<div class="mk-modal" role="dialog" aria-label="Print Marketing">'
      +   '<div class="mk-modal__left">'
      +     '<div class="mk-modal__hdr"><span class="mk-modal__hdr-ttl">'
      +       '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 2h6v4H9zM6 18v4h12v-4M6 14H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/></svg>'
      +       'Print Marketing'
      +     '</span><button class="mk-modal__x" aria-label="Close">&times;</button></div>'
      +     '<div class="mk-modal__left-body">'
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
      +       '<input type="text" class="mk-input" data-title placeholder="Title" value="' + escAttr(title) + '" style="flex:1;"/>'
      +       '<div style="flex:0 0 auto;">'
      +         '<button type="button" class="mk-send-btn" data-download>Download PDF</button>'
      +       '</div>'
      +     '</div>'
      +     '<div class="mk-preview-area" data-preview></div>'
      +   '</div>'
      + '</div>';
    document.body.appendChild(wrap);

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

    // Template picker
    var tplHost = wrap.querySelector("[data-templates]");
    function renderTemplates(){
      tplHost.innerHTML = T.PRINT_TEMPLATES.map(function(t){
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

    var listingHost = wrap.querySelector("[data-listings]");
    function renderListingRows(){
      if (!listings.length) {
        listingHost.innerHTML = '<div style="padding:18px;font-size:12px;color:#94a3b8;text-align:center;">No listings selected.</div>';
        return;
      }
      listingHost.innerHTML = listings.map(function(l){
        var photo = T._helpers.photoOf(l) || "";
        return ''
          + '<div class="mk-listing-row">'
          +   '<div class="mk-listing-row__photo">' + (photo ? '<img alt="" src="' + escAttr(photo) + '"/>' : '') + '</div>'
          +   '<div class="mk-listing-row__meta">'
          +     '<div class="mk-listing-row__addr">' + escHtml(l.addr || "") + '</div>'
          +     '<div class="mk-listing-row__city">' + escHtml(l.city || "") + '</div>'
          +   '</div>'
          +   '<div class="mk-listing-row__price">' + T._helpers.priceText(l) + '</div>'
          + '</div>';
      }).join("");
    }
    renderListingRows();

    // ── Listing search-add ──────────────────────────────────────────
    // Same UI as the Share/Email modal: "Add Listing By Address" search
    // with a position:fixed suggestions panel anchored to the input's
    // screen rect. Click a row to append it to `listings`.
    var listingsHdr = wrap.querySelector("[data-listings-hdr]");
    var searchInput = wrap.querySelector("[data-listing-search]");
    var suggestHost = wrap.querySelector("[data-suggest]");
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
      document.addEventListener("mousedown", function(e){
        if (!wrap.querySelector(".mk-listing-search").contains(e.target) &&
            !suggestHost.contains(e.target)) {
          suggestHost.hidden = true;
        }
      });
      var reposition = function(){ if (!suggestHost.hidden) positionSuggest(); };
      var scrollHost = wrap.querySelector(".mk-modal__left-body");
      if (scrollHost) scrollHost.addEventListener("scroll", reposition, { passive: true });
      window.addEventListener("scroll", reposition, true);
      window.addEventListener("resize", reposition);
    }

    var titleEl = wrap.querySelector("[data-title]");
    var dlBtn   = wrap.querySelector("[data-download]");
    titleEl.addEventListener("input", function(){ title = titleEl.value; renderPreview(); });

    var previewEl = wrap.querySelector("[data-preview]");
    function renderPreview(){
      previewEl.innerHTML = T.renderPrintHtml({
        listings: listings, template: template, accentColor: accent, title: title,
        senderName: opts.senderName || "", senderOrg: opts.senderOrg || ""
      });
    }

    dlBtn.addEventListener("click", async function(){
      if (!listings.length) { window.alert("Select at least one listing."); return; }
      var isComplete = template === "complete";
      var cap = isComplete ? PDF_MAX_COMPLETE : PDF_MAX;
      if (listings.length > cap) {
        window.alert("Max " + cap + " listings per export for " + (isComplete ? "Complete Listing" : "this template") + ".");
        return;
      }
      var hasPdf = !!(window.jspdf && window.jspdf.jsPDF && window.html2canvas);
      if (!hasPdf) {
        // Fallback: native print dialog scoped to the preview area.
        printFallback(previewEl);
        return;
      }
      var prev = dlBtn.textContent;
      dlBtn.disabled = true; dlBtn.textContent = "Generating…";
      try {
        var jsPDF = window.jspdf.jsPDF;
        if (isComplete) {
          // Complete Listing — one multi-page PDF per listing, named after
          // the address. Mirrors velocity's per-listing export semantics.
          var wrappers = Array.prototype.slice.call(previewEl.querySelectorAll(".pm-listing-pages[data-listing-id]"));
          if (!wrappers.length) throw new Error("Nothing to export");
          for (var w = 0; w < wrappers.length; w++) {
            var wrapEl = wrappers[w];
            var id = wrapEl.getAttribute("data-listing-id");
            var l  = listings.find(function(x){ return String(x.id) === String(id); }) || {addr: "listing-" + (w + 1)};
            var pgs = Array.prototype.slice.call(wrapEl.querySelectorAll(".pm-print-page"));
            if (!pgs.length) continue;
            var doc = new jsPDF({ unit: "pt", format: "letter", orientation: "portrait" });
            var W = doc.internal.pageSize.getWidth();
            var H = doc.internal.pageSize.getHeight();
            for (var p = 0; p < pgs.length; p++) {
              var c1 = await window.html2canvas(pgs[p], { scale: 2, useCORS: true, backgroundColor: "#ffffff", logging: false });
              var img1 = c1.toDataURL("image/jpeg", 0.92);
              if (p > 0) doc.addPage();
              doc.addImage(img1, "JPEG", 0, 0, W, H, undefined, "FAST");
            }
            doc.save(pdfSlug(l.addr) + "-complete.pdf");
            if (w < wrappers.length - 1) await new Promise(function(r){ setTimeout(r, 250); });
          }
        } else {
          var pages = Array.prototype.slice.call(previewEl.querySelectorAll(".pm-print-page"));
          if (!pages.length) throw new Error("Nothing to export");
          var doc2 = new jsPDF({ unit: "pt", format: "letter", orientation: "portrait" });
          var W2 = doc2.internal.pageSize.getWidth();
          var H2 = doc2.internal.pageSize.getHeight();
          for (var i = 0; i < pages.length; i++) {
            var canvas = await window.html2canvas(pages[i], { scale: 2, useCORS: true, backgroundColor: "#ffffff", logging: false });
            var img = canvas.toDataURL("image/jpeg", 0.92);
            if (i > 0) doc2.addPage();
            doc2.addImage(img, "JPEG", 0, 0, W2, H2, undefined, "FAST");
          }
          var stamp = dateStamp();
          doc2.save("listings-" + template + "-" + stamp + ".pdf");
        }
        close();
      } catch (err) {
        dlBtn.disabled = false; dlBtn.textContent = prev;
        window.alert("PDF export failed: " + (err && err.message ? err.message : err));
      }
    });

    renderTemplates();
    renderPreview();
    return { close: close };
  }

  function dateStamp(){
    var d = new Date(), p = function(n){ return String(n).padStart(2, "0"); };
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
  }
  function escHtml(s){ return String(s == null ? "" : s).replace(/[&<>]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;"}[c]; }); }
  function escAttr(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function pdfSlug(s){
    return String(s || "listing").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "listing";
  }

  function printFallback(host){
    // Open a new window with just the preview HTML and trigger print.
    var win = window.open("", "_blank", "width=900,height=1100");
    if (!win) { window.alert("Pop-up blocked. Allow pop-ups for printing."); return; }
    win.document.write('<!doctype html><html><head><title>Print listings</title><style>body{margin:0;font-family:Open Sans,sans-serif;}@page{size:letter;margin:0;}.pm-print-page{page-break-after:always;}</style></head><body>' + host.innerHTML + '</body></html>');
    win.document.close();
    win.focus();
    setTimeout(function(){ win.print(); }, 250);
  }

  window.MarketingPrint = { open: open };
})();
