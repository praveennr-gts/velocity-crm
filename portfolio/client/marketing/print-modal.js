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

  function open(opts){
    opts = opts || {};
    var T = window.MarketingTemplates;
    if (!T) { window.alert("Marketing templates not loaded"); return null; }
    var listings = Array.isArray(opts.listings) ? opts.listings.slice() : [];
    var template = "detail";
    var title    = opts.defaultTitle || "Property Showcase";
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
      +       '<div class="mk-card"><div class="mk-card__hdr">Listings (' + listings.length + ')</div>'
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
    listingHost.innerHTML = listings.length
      ? listings.map(function(l){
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
        }).join("")
      : '<div style="padding:18px;font-size:12px;color:#94a3b8;text-align:center;">No listings selected.</div>';

    var titleEl = wrap.querySelector("[data-title]");
    var dlBtn   = wrap.querySelector("[data-download]");
    titleEl.addEventListener("input", function(){ title = titleEl.value; renderPreview(); });

    var previewEl = wrap.querySelector("[data-preview]");
    function renderPreview(){
      previewEl.innerHTML = T.renderPrintHtml({
        listings: listings, template: template, accentColor: accent, title: title
      });
    }

    dlBtn.addEventListener("click", async function(){
      if (!listings.length) { window.alert("Select at least one listing."); return; }
      if (listings.length > PDF_MAX) { window.alert("Max " + PDF_MAX + " listings per export."); return; }
      var hasPdf = !!(window.jspdf && window.jspdf.jsPDF && window.html2canvas);
      if (!hasPdf) {
        // Fallback: native print dialog scoped to the preview area.
        printFallback(previewEl);
        return;
      }
      var prev = dlBtn.textContent;
      dlBtn.disabled = true; dlBtn.textContent = "Generating…";
      try {
        var pages = Array.prototype.slice.call(previewEl.querySelectorAll(".pm-print-page"));
        if (!pages.length) throw new Error("Nothing to export");
        var jsPDF = window.jspdf.jsPDF;
        var doc = new jsPDF({ unit: "pt", format: "letter", orientation: "portrait" });
        var W = doc.internal.pageSize.getWidth();
        var H = doc.internal.pageSize.getHeight();
        for (var i = 0; i < pages.length; i++) {
          var canvas = await window.html2canvas(pages[i], { scale: 2, useCORS: true, backgroundColor: "#ffffff", logging: false });
          var img = canvas.toDataURL("image/jpeg", 0.92);
          if (i > 0) doc.addPage();
          doc.addImage(img, "JPEG", 0, 0, W, H, undefined, "FAST");
        }
        var stamp = dateStamp();
        doc.save("listings-" + template + "-" + stamp + ".pdf");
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
