/**
 * Shared marketing template definitions + HTML renderers.
 *
 * Loaded as a plain <script src=…> in both the CRM (crm/velocity_crm.html)
 * and the visitor sites (website/affinity_listings.html). Attaches a single
 * global `window.MarketingTemplates` so callers don't pollute their scope.
 *
 * Template keys mirror crm/js/listings.jsx so a CRM follow-up can lift its
 * inline React renderers onto these exact functions without renaming.
 *
 *   EMAIL_TEMPLATES → ["detail","single","showcase","gallery"]
 *   PRINT_TEMPLATES → ["detail","cards","showcase"]
 *
 * `renderEmailHtml({listings, template, title, message, accentColor})` and
 * `renderPrintHtml(opts)` return self-contained HTML strings safe to drop
 * into a preview pane (`innerHTML = …`) or POST to the email endpoint as
 * the email body. The HTML is inline-styled so it survives email clients
 * that strip <style> blocks.
 */
(function(){
  "use strict";

  // ── Public template + theme metadata ────────────────────────────────
  var EMAIL_TEMPLATES = [
    { key: "detail",   label: "Property Detail",  desc: "One Column Detail & Description" },
    { key: "single",   label: "Property Gallery", desc: "Large Photo with Description" },
    { key: "showcase", label: "Listing Cards",    desc: "Detailed Double Column" },
    { key: "gallery",  label: "Gallery Showcase", desc: "Photo Centric Double Column" }
  ];

  var PRINT_TEMPLATES = [
    { key: "detail",   label: "Property Detail",  desc: "One Column Detail & Description" },
    { key: "cards",    label: "Listing Cards",    desc: "Detailed Double Column" },
    { key: "showcase", label: "Gallery Showcase", desc: "Photo Centric Double Column" }
  ];

  // 12 swatches + 3 named themes — matches crm/js/listings.jsx:431-435.
  var COLOR_THEMES = {
    Navy:    { shell: "#1e3a5f", accent: "#0d315d", banner: "#1a2e4a", footer: "#05080f" },
    Slate:   { shell: "#32415e", accent: "#3d4f6e", banner: "#2e3b52", footer: "#111827" },
    Emerald: { shell: "#114b43", accent: "#0f766e", banner: "#0e3f39", footer: "#0b1210" }
  };
  var COLOR_SWATCHES = [
    "#0d2845","#1e3a5f","#5a52e0","#0f766e","#b45309","#9f1239",
    "#1f2937","#7c3aed","#0369a1","#15803d","#c2410c","#be123c"
  ];

  // ── HTML escape (small dependency-free helper) ──────────────────────
  function esc(s){
    return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  }

  // Pull a usable photo for the listing — visitor sites send back richer
  // listing rows than the CRM mock data, so fall back gracefully.
  function photoOf(l){
    if (Array.isArray(l && l.photos) && l.photos[0]) return l.photos[0];
    if (l && l.photo) return l.photo;
    return "";
  }
  function priceText(l){
    var v = l && l.price;
    if (v == null || isNaN(Number(v))) return "$—";
    return "$" + Number(v).toLocaleString();
  }
  function sqftText(l){
    var v = l && l.sqft;
    return v ? Number(v).toLocaleString() + " SF" : "—";
  }
  function neighborhoodOf(l){
    return ((l && l.city) || "").split(",")[0].trim().toUpperCase();
  }
  function bedsBaths(l){
    var b = (l && l.beds) || 0, ba = (l && l.baths) || 0;
    return b + " BD | " + ba + " BA";
  }
  function descOf(l){
    return (l && l.description) || "Take a closer look — full description and details available on request.";
  }

  // ── Header + footer chrome (shared across all email templates) ─────
  function headerHtml(opts){
    var accent = opts.accentColor || "#0d315d";
    var title  = esc(opts.title || "Property Showcase").toUpperCase();
    return ''
      + '<div style="background:#fff;display:flex;align-items:stretch;border-bottom:1px solid #e5e7eb;">'
      +   '<div style="width:96px;height:120px;background:#e2e8f0;flex-shrink:0;overflow:hidden;">'
      +     '<img alt="" style="width:100%;height:100%;object-fit:cover;display:block;" src="https://images.pexels.com/photos/3760263/pexels-photo-3760263.jpeg?auto=compress&amp;cs=tinysrgb&amp;w=240&amp;h=300&amp;fit=crop"/>'
      +   '</div>'
      +   '<div style="flex:1;padding:14px 18px;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">'
      +     '<div style="min-width:0;">'
      +       '<div style="font-size:18px;font-weight:700;color:#1f2937;line-height:1.15;margin-bottom:3px;">' + esc(opts.senderName || "Your Agent") + '</div>'
      +       '<div style="font-size:12px;color:#6b7280;">' + esc(opts.senderOrg || "") + '</div>'
      +     '</div>'
      +   '</div>'
      + '</div>'
      + '<div style="background:' + accent + ';color:#fff;padding:22px 24px;text-align:center;font-size:22px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;">' + title + '</div>'
      + '<div style="background:#eff1f4;padding:24px 28px;">'
      +   '<div style="font-size:13px;color:#374151;line-height:1.6;max-width:560px;margin:0 auto;">' + esc(opts.message || "") + '</div>'
      + '</div>';
  }
  function footerHtml(opts){
    var theme = COLOR_THEMES[opts.themeName] || COLOR_THEMES.Navy;
    return '<div style="background:' + theme.footer + ';color:#fff;padding:16px 24px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;font-size:11px;">'
      + '<span style="opacity:.8;">Sent from Velocity</span>'
      + '<span style="opacity:.92;">' + esc(opts.senderOrg || "") + '</span>'
      + '<span style="opacity:.8;">Unsubscribe</span>'
      + '</div>';
  }

  // ── Per-template card renderers ─────────────────────────────────────
  function showcaseCard(l, accent){
    return ''
      + '<div style="background:#fff;overflow:hidden;break-inside:avoid;margin-bottom:15px;box-shadow:0 1px 0 rgba(0,0,0,.04);">'
      +   '<div style="height:220px;background:#dbe3f2;overflow:hidden;">'
      +     '<img alt="" style="width:100%;height:100%;object-fit:cover;display:block;" src="' + esc(photoOf(l)) + '"/>'
      +   '</div>'
      +   '<div style="border:1px solid #ccc;border-top:none;">'
      +     '<div style="background:#fff;padding:14px 18px;">'
      +       '<div style="font-size:11px;font-weight:700;color:#9aa6c0;letter-spacing:.12em;margin-bottom:8px;">' + esc(neighborhoodOf(l)) + '</div>'
      +       '<div style="font-size:16px;font-weight:600;color:#1f2937;margin-bottom:1px;line-height:1.25;">' + esc(l.addr || "") + '</div>'
      +       '<div style="font-size:12px;color:#4b5563;line-height:1.25;">' + esc(l.city || "") + '</div>'
      +     '</div>'
      +     '<div style="background:#f0f2f5;padding:12px 18px;display:flex;justify-content:space-between;gap:14px;">'
      +       '<div><div style="font-size:11px;color:#4b5563;margin-bottom:4px;">' + esc(bedsBaths(l)) + ' | ' + esc(sqftText(l)) + '</div>'
      +         '<div style="font-size:16px;font-weight:600;color:' + accent + ';">' + priceText(l) + '</div></div>'
      +       '<div style="text-align:right;"><div style="font-size:11px;color:#4b5563;margin-bottom:4px;">' + esc(l.type || "") + '</div></div>'
      +     '</div>'
      +   '</div>'
      + '</div>';
  }
  function detailCard(l, accent){
    return ''
      + '<div style="display:flex;background:#fff;border-bottom:1px solid #eef1f6;margin-bottom:0;">'
      +   '<div style="width:34%;min-height:180px;background:#dbe3f2;flex-shrink:0;overflow:hidden;">'
      +     '<img alt="" style="width:100%;height:100%;object-fit:cover;display:block;" src="' + esc(photoOf(l)) + '"/>'
      +   '</div>'
      +   '<div style="flex:1;padding:16px 22px;min-width:0;">'
      +     '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px;gap:14px;">'
      +       '<div style="min-width:0;"><div style="font-size:14px;font-weight:700;color:#334155;line-height:1.3;">' + esc(l.addr || "") + '</div>'
      +         '<div style="font-size:12px;color:#6b7280;margin-top:2px;">' + esc(l.city || "") + '</div></div>'
      +       '<div style="text-align:right;flex-shrink:0;"><div style="font-size:15px;font-weight:800;color:' + accent + ';">' + priceText(l) + '</div>'
      +         '<div style="font-size:11px;color:#6b7280;margin-top:2px;">' + esc(l.type || "") + '</div></div>'
      +     '</div>'
      +     '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">'
      +       ['<span style="padding:5px 12px;border:1px solid #d1d5db;font-size:11px;color:#475569;">' + ((l.beds||0) + ' Bedrooms') + '</span>',
      +        '<span style="padding:5px 12px;border:1px solid #d1d5db;font-size:11px;color:#475569;">' + ((l.baths||0) + ' Full Baths') + '</span>',
      +        '<span style="padding:5px 12px;border:1px solid #d1d5db;font-size:11px;color:#475569;">' + esc(sqftText(l)) + '</span>'].join('')
      +     '</div>'
      +     '<div style="font-size:11.5px;color:#6b7280;line-height:1.55;">' + esc(descOf(l)) + '</div>'
      +   '</div>'
      + '</div>';
  }
  function galleryCard(l){
    return ''
      + '<div style="position:relative;height:230px;background:#222;overflow:hidden;break-inside:avoid;margin-bottom:15px;border-radius:8px;">'
      +   '<img alt="" style="width:100%;height:100%;object-fit:cover;display:block;" src="' + esc(photoOf(l)) + '"/>'
      +   '<div style="position:absolute;top:0;left:0;right:0;background:rgba(20,28,40,.55);color:#fff;display:flex;justify-content:space-between;align-items:center;padding:8px 14px;font-size:11px;font-weight:600;">'
      +     '<span>' + esc(bedsBaths(l)) + '</span>'
      +     '<span style="opacity:.92;">' + esc(sqftText(l)) + '</span>'
      +     '<span style="font-weight:700;">' + priceText(l) + '</span>'
      +   '</div>'
      +   '<div style="position:absolute;bottom:0;left:0;right:0;background:rgba(20,28,40,.55);color:#fff;padding:10px 14px;text-align:center;">'
      +     '<div style="font-size:13px;font-weight:700;">' + esc(l.addr || "") + '</div>'
      +     '<div style="font-size:11px;color:#dbe3f2;margin-top:1px;">' + esc(l.city || "") + '</div>'
      +   '</div>'
      + '</div>';
  }
  function singleCard(l, accent){
    return ''
      + '<div style="background:#fff;margin-bottom:18px;">'
      +   '<div style="position:relative;height:380px;background:#222;overflow:hidden;">'
      +     '<img alt="" style="width:100%;height:100%;object-fit:cover;display:block;" src="' + esc(photoOf(l)) + '"/>'
      +     '<div style="position:absolute;left:0;right:0;bottom:0;background:rgba(0,0,0,.55);padding:18px 24px;color:#fff;display:flex;align-items:center;justify-content:space-between;gap:18px;flex-wrap:wrap;">'
      +       '<div style="min-width:0;"><div style="font-size:24px;font-weight:600;line-height:1.1;">' + esc(l.addr || "") + '</div>'
      +         '<div style="font-size:13px;color:#dbe3f2;margin-top:6px;">' + esc(l.city || "") + '</div></div>'
      +       '<div style="text-align:right;flex-shrink:0;"><div style="font-size:24px;font-weight:600;">' + priceText(l) + '</div>'
      +         '<div style="font-size:13px;color:#fff;margin-top:6px;">' + esc(bedsBaths(l)) + ' · ' + esc(sqftText(l)) + '</div></div>'
      +     '</div>'
      +   '</div>'
      +   '<div style="padding:18px 22px;background:#f8f8f8;border:1px solid #ccc;">'
      +     '<div style="font-size:13px;color:#6b7280;line-height:1.6;">' + esc(descOf(l)) + '</div>'
      +   '</div>'
      + '</div>';
  }

  // ── Email render (returns full inline-styled HTML string) ──────────
  function renderEmailHtml(opts){
    opts = opts || {};
    var listings = Array.isArray(opts.listings) ? opts.listings : [];
    var template = opts.template || "showcase";
    var accent   = opts.accentColor || "#0d315d";
    var isDouble = (template === "showcase" || template === "gallery");
    var isSingle = (template === "single");
    var visible  = isSingle ? listings.slice(0, 1) : listings;

    var cards = visible.map(function(l){
      if (template === "showcase") return showcaseCard(l, accent);
      if (template === "detail")   return detailCard(l, accent);
      if (template === "gallery")  return galleryCard(l);
      return singleCard(l, accent);
    }).join("");

    var grid;
    if (!visible.length) {
      grid = '<div style="padding:48px 24px;text-align:center;font-size:13px;color:#94a3b8;">No listings selected.</div>';
    } else if (isDouble) {
      grid = '<div style="padding:15px;display:grid;grid-template-columns:1fr 1fr;gap:15px;">' + cards + '</div>';
    } else {
      grid = '<div style="padding:15px;display:flex;flex-direction:column;gap:15px;">' + cards + '</div>';
    }

    return ''
      + '<div style="width:680px;max-width:100%;margin:0 auto;background:#fff;font-family:Montserrat,sans-serif;color:#1f2937;">'
      +   headerHtml(opts)
      +   grid
      +   footerHtml(opts)
      + '</div>';
  }

  // ── Print render (per-page HTML for jsPDF / window.print) ──────────
  function printCard(l, template){
    if (template === "cards")    return showcaseCard(l, "#00004b");
    if (template === "showcase") return galleryCard(l);
    return detailCard(l, "#0d315d");
  }
  function chunk(arr, n){
    var out = [];
    for (var i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
    return out;
  }
  var PRINT_CARDS_PER_PAGE = { detail: 3, cards: 4, showcase: 6 };

  function renderPrintHtml(opts){
    opts = opts || {};
    var listings = Array.isArray(opts.listings) ? opts.listings : [];
    var template = opts.template || "detail";
    var accent   = opts.accentColor || "#0d315d";
    var perPage  = PRINT_CARDS_PER_PAGE[template] || 2;
    var isDouble = (template === "cards" || template === "showcase");
    var pageHeader = ''
      + '<div style="height:60px;background:' + accent + ';color:#fff;display:flex;align-items:center;padding:0 20px;font-family:Open Sans,sans-serif;font-weight:700;font-size:14px;letter-spacing:.04em;">'
      +   esc(opts.title || "Property Showcase").toUpperCase()
      + '</div>';

    if (!listings.length) {
      return '<div style="padding:48px 24px;text-align:center;font-size:13px;color:#94a3b8;">No listings selected.</div>';
    }

    var pages = chunk(listings, perPage).map(function(group){
      var grid = isDouble
        ? '<div style="padding:18px;display:grid;grid-template-columns:1fr 1fr;gap:15px;flex:1;">' + group.map(function(l){ return printCard(l, template); }).join("") + '</div>'
        : '<div style="padding:18px;display:flex;flex-direction:column;gap:18px;flex:1;">' + group.map(function(l){ return printCard(l, template); }).join("") + '</div>';
      return ''
        + '<div class="pm-print-page" style="width:612px;height:792px;background:#fff;border:1px solid #c8c8c8;display:flex;flex-direction:column;break-inside:avoid;page-break-after:always;overflow:hidden;">'
        +   pageHeader
        +   grid
        + '</div>';
    }).join('<div style="height:18px;"></div>');

    return '<div class="pm-print-area" style="display:flex;flex-direction:column;align-items:center;gap:18px;padding:18px;background:#ededed;font-family:Open Sans,sans-serif;color:#1f2937;">' + pages + '</div>';
  }

  // ── Exports ─────────────────────────────────────────────────────────
  window.MarketingTemplates = {
    EMAIL_TEMPLATES: EMAIL_TEMPLATES,
    PRINT_TEMPLATES: PRINT_TEMPLATES,
    COLOR_THEMES:    COLOR_THEMES,
    COLOR_SWATCHES:  COLOR_SWATCHES,
    renderEmailHtml: renderEmailHtml,
    renderPrintHtml: renderPrintHtml,
    // Expose helpers so modals can build their own preview rows without
    // duplicating escape/photo lookup logic.
    _helpers: { esc: esc, photoOf: photoOf, priceText: priceText, sqftText: sqftText }
  };
})();
