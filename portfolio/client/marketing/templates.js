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
    { key: "detail",   label: "Property Detail",   desc: "One Column Detail & Description" },
    { key: "cards",    label: "Listing Cards",     desc: "Detailed Double Column" },
    { key: "showcase", label: "Gallery Showcase",  desc: "Photo Centric Double Column" },
    { key: "complete", label: "Complete Listing",  desc: "Single Listing All Details" }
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
  // Logo-led header: brokerage wordmark left, "Shared by <name>" right.
  // Frames the email as a visitor-to-recipient share, not an agent broadcast.
  function headerHtml(opts){
    var accent = opts.accentColor || "#0d315d";
    var title  = esc(opts.title || "Listings I'm Considering").toUpperCase();
    var brand  = esc(opts.senderOrg || "");
    var sender = esc(opts.senderName || "");
    return ''
      + '<div style="background:#fff;padding:18px 24px;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;border-bottom:1px solid #e5e7eb;">'
      +   '<div style="font-size:18px;font-weight:800;color:#1f2937;letter-spacing:.08em;text-transform:uppercase;">' + brand + '</div>'
      +   (sender ? '<div style="font-size:12px;color:#6b7280;">Shared by <span style="color:#1f2937;font-weight:600;">' + sender + '</span></div>' : '')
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
  // ── Print-specific card renderers ───────────────────────────────────
  // These mirror the layouts in velocity's PrintMarketingPane (listings.jsx
  // renderPrintCard), distinct from the email card renderers above. The
  // visitor side has thinner listing metadata (no badge, no days-posted,
  // no monthly fees/taxes) so optional rows fall back to em-dashes.
  function printDetailCard(l){
    var price = (l && l.price != null) ? Number(l.price) : null;
    var sqft  = (l && l.sqft  != null) ? Number(l.sqft)  : null;
    var ppsf  = (price && sqft) ? Math.round(price / sqft) : null;
    var tiles = [
      (l.beds  != null ? l.beds  : "—") + " Bedrooms",
      (l.baths != null ? l.baths : "—") + " Full Baths",
      "— Partial Baths",
      (sqft != null ? sqft.toLocaleString() + " SF" : "— SF"),
      (ppsf != null ? "$" + ppsf.toLocaleString() + "/SF" : "$—/SF"),
      "— Fees",
      "— Taxes",
      "— Acres"
    ];
    var tilesHtml = tiles.map(function(t){
      return '<div style="background:#eef2f8;display:flex;align-items:center;justify-content:center;font-size:9px;color:#666;text-align:center;height:18px;">' + esc(t) + '</div>';
    }).join("");
    var thumbsHtml = [1,2,3,4].map(function(n){
      return '<div style="overflow:hidden;background:#bbb;height:57px;"><img src="' + escAttr(photoAt(l, n)) + '" alt="" style="width:100%;height:100%;object-fit:cover;display:block;"/></div>';
    }).join("");
    return ''
      + '<div style="position:relative;width:100%;background:#fff;display:flex;flex-direction:column;break-inside:avoid;">'
      +   '<div style="display:grid;grid-template-columns:216px 1fr;gap:0;height:150px;position:relative;">'
      +     '<div style="width:216px;height:150px;background:#ccc;overflow:hidden;">'
      +       '<img src="' + escAttr(photoAt(l, 0)) + '" alt="" style="width:100%;height:100%;object-fit:cover;display:block;"/>'
      +     '</div>'
      +     '<div style="display:flex;flex-direction:column;padding-left:8px;height:150px;justify-content:space-between;">'
      +       '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">'
      +         '<div style="display:flex;flex-direction:column;gap:2px;min-width:0;">'
      +           '<div style="font-weight:600;font-size:12px;color:#58585a;line-height:1.2;">' + esc(l.addr || "") + '</div>'
      +           '<div style="font-weight:400;font-size:10px;color:#666;line-height:1.3;">' + esc(l.city || "") + '</div>'
      +         '</div>'
      +         '<div style="display:flex;flex-direction:column;gap:2px;text-align:right;flex-shrink:0;">'
      +           '<div style="font-weight:600;font-size:12px;color:#000c5b;line-height:1.2;">' + priceText(l) + '</div>'
      +           '<div style="font-weight:400;font-size:10px;color:#666;line-height:1.3;">' + esc(l.type || "") + '</div>'
      +         '</div>'
      +       '</div>'
      +       '<div style="display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(2,18px);gap:1px;margin-top:6px;">' + tilesHtml + '</div>'
      +       '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:1px;margin-top:6px;height:57px;">' + thumbsHtml + '</div>'
      +     '</div>'
      +   '</div>'
      +   '<div style="height:58px;background:#f7f7f7;padding:6px 9px;font-weight:400;font-size:8px;line-height:11px;color:#666;text-align:justify;overflow:hidden;margin-top:8px;">'
      +     esc(descOf(l)) + ' <span style="color:#000c5b;">More…</span>'
      +   '</div>'
      + '</div>';
  }
  function printCardsCard(l){
    var cityShort = ((l && l.city) || "").split(",")[0].trim().toUpperCase();
    return ''
      + '<div style="background:#fff;border:1px solid #e8e8e8;overflow:hidden;break-inside:avoid;display:flex;flex-direction:column;width:100%;align-self:start;color:#58585a;">'
      +   '<div style="position:relative;aspect-ratio:340/220;background:#0d1628;overflow:hidden;">'
      +     '<img src="' + escAttr(photoAt(l, 0)) + '" alt="" style="width:100%;height:100%;object-fit:cover;display:block;"/>'
      +   '</div>'
      +   '<div style="padding:12px 16px;display:flex;flex-direction:column;gap:6px;background:#fff;">'
      +     '<div style="font-size:11px;font-weight:600;color:#8080a5;text-transform:uppercase;letter-spacing:.02em;line-height:1.2;">' + esc(cityShort) + '</div>'
      +     '<div style="font-size:13px;font-weight:600;color:#54565a;line-height:1.3;">' + esc(l.addr || "") + '</div>'
      +     '<div style="font-size:11px;color:#666;font-weight:400;line-height:1.3;">' + esc(l.city || "") + '</div>'
      +   '</div>'
      +   '<div style="background:#f8f8f8;display:flex;justify-content:space-between;align-items:flex-start;padding:12px 16px;gap:10px;">'
      +     '<div style="display:flex;flex-direction:column;gap:6px;">'
      +       '<span style="font-size:11px;color:#666;line-height:1;">' + esc(bedsBaths(l)) + '</span>'
      +       '<span style="font-size:13px;font-weight:600;color:#00004b;line-height:1.3;">' + priceText(l) + '</span>'
      +     '</div>'
      +     '<div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end;text-align:right;">'
      +       '<span style="font-size:11px;color:#666;line-height:1;">' + esc(l.type || "") + '</span>'
      +       '<span style="font-size:13px;font-weight:600;color:#58585a;line-height:1.3;">' + esc(sqftText(l)) + '</span>'
      +     '</div>'
      +   '</div>'
      + '</div>';
  }
  function printShowcaseCard(l){
    return ''
      + '<div style="position:relative;border-radius:6px;overflow:hidden;break-inside:avoid;aspect-ratio:233/173;background:#0d1628;">'
      +   '<img src="' + escAttr(photoAt(l, 0)) + '" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;"/>'
      +   '<div style="position:absolute;left:0;right:0;top:0;height:27px;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:space-between;padding:0 9.5px;font-weight:700;font-size:10px;color:#fff;letter-spacing:.01em;">'
      +     '<span>' + esc(bedsBaths(l)) + '</span>'
      +     '<span style="text-align:center;">' + esc(sqftText(l)) + '</span>'
      +     '<span style="text-align:right;">' + priceText(l) + '</span>'
      +   '</div>'
      +   '<div style="position:absolute;left:0;right:0;bottom:0;height:39px;background:rgba(0,0,0,.5);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:6px 8px;color:#fff;text-align:center;">'
      +     '<div style="font-weight:700;font-size:10px;line-height:1.2;">' + esc(l.addr || "") + '</div>'
      +     '<div style="font-weight:400;font-size:10px;line-height:1.2;margin-top:2px;">' + esc(l.city || "") + '</div>'
      +   '</div>'
      + '</div>';
  }
  function printCard(l, template){
    if (template === "cards")    return printCardsCard(l);
    if (template === "showcase") return printShowcaseCard(l);
    return printDetailCard(l);
  }
  function chunk(arr, n){
    var out = [];
    for (var i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
    return out;
  }
  var PRINT_CARDS_PER_PAGE = { detail: 3, cards: 4, showcase: 6 };

  // Photo helpers for the Complete Listing template — rotate through the
  // listing's photos array when available so the gallery isn't 15 copies of
  // the same image; fall back to the primary photo for everything if only
  // one is provided.
  function photoAt(l, i){
    var arr = (l && Array.isArray(l.photos)) ? l.photos : [];
    if (arr.length) return arr[i % arr.length];
    return photoOf(l) || "";
  }
  function sectionHdrHtml(label){
    return '<div style="height:28px;background:#f0f0f4;border-bottom:1px solid #e0e0e8;display:flex;align-items:center;padding:0 12px;font-size:9px;font-weight:600;color:#666;letter-spacing:.08em;text-transform:uppercase;">' + esc(label) + '</div>';
  }
  function rowTableHtml(rows){
    return rows.map(function(pair, ri){
      var bg = ri % 2 === 0 ? "#fff" : "#f5f5fa";
      return '<div style="display:flex;justify-content:space-between;padding:6px 12px;font-size:9px;color:#58585a;background:' + bg + ';">'
        + '<span>' + esc(pair[0]) + '</span><span>' + esc(pair[1]) + '</span></div>';
    }).join("");
  }
  function agentFooterHtml(accent, opts){
    var name  = esc(opts.senderName || "Your Agent");
    var brand = esc(opts.senderOrg  || "");
    return '<div style="height:80px;background:' + accent + ';display:flex;align-items:center;justify-content:space-between;padding:0 20px;color:#fff;flex-shrink:0;">'
      + '<div><div style="font-weight:700;font-size:14px;letter-spacing:.04em;text-transform:uppercase;line-height:1.2;">' + name + '</div>'
      + (brand ? '<div style="font-weight:400;font-size:11px;color:rgba(255,255,255,.85);margin-top:4px;">' + brand + '</div>' : '')
      + '</div>'
      + (brand ? '<div style="text-align:right;font-size:11px;font-weight:600;letter-spacing:.18em;text-transform:uppercase;">' + brand + '</div>' : '')
      + '</div>';
  }
  function completeListingPages(l, accent, opts){
    var price    = (l && l.price != null) ? Number(l.price) : null;
    var sqft     = (l && l.sqft  != null) ? Number(l.sqft)  : null;
    var ppsf     = (price && sqft) ? Math.round(price / sqft) : null;
    var sizeRows = [
      ["Bedrooms",     l.beds != null ? l.beds : "—"],
      ["Full Baths",   l.baths != null ? l.baths : "—"],
      ["Partial Baths", "—"],
      ["Square Feet",  sqft != null ? sqft.toLocaleString() : "—"],
      ["Acres",        "—"]
    ];
    var finRows = [
      ["Price",         price != null ? "$" + price.toLocaleString() : "$—"],
      ["Price / Sq Ft", ppsf  != null ? "$" + ppsf.toLocaleString()  : "$—"],
      ["Monthly Fees",  "—"],
      ["Monthly Taxes", "—"],
      ["Annual Taxes",  "—"]
    ];
    var detRows = [
      ["Type",       l.type || "—"],
      ["Schools",    "—"],
      ["Year Built", l.yearBuilt || "—"],
      ["Listing ID", l.id || "—"],
      ["Days Posted", l.daysPosted || "—"]
    ];
    var description = (l && l.description) || "Take a closer look — full description and details available on request.";
    var amenities   = (Array.isArray(l && l.amenities) && l.amenities.length)
      ? l.amenities
      : ["Doorman","Elevator","Laundry","Gym","Roof Deck","Storage","Pets Allowed","Bike Room"];
    var pageStyle = 'width:612px;height:792px;background:#fff;border:1px solid #c8c8c8;display:flex;flex-direction:column;break-inside:avoid;page-break-after:always;overflow:hidden;';

    // PAGE 1 — HERO
    var page1 = '<div class="pm-print-page" style="' + pageStyle + '">'
      + '<div style="height:80px;background:' + accent + ';display:flex;align-items:center;justify-content:space-between;padding:0 20px;color:#fff;flex-shrink:0;">'
      +   '<div style="min-width:0;flex:1;">'
      +     '<div style="font-weight:700;font-size:16px;letter-spacing:.04em;text-transform:uppercase;line-height:1.2;">' + esc(l.addr || "") + '</div>'
      +     '<div style="font-weight:400;font-size:12px;color:rgba(255,255,255,.85);margin-top:6px;">' + esc(l.city || "") + '</div>'
      +   '</div>'
      +   '<div style="text-align:right;flex-shrink:0;">'
      +     '<div style="font-weight:700;font-size:16px;line-height:1.2;">' + priceText(l) + '</div>'
      +     '<div style="margin-top:6px;font-size:12px;color:rgba(255,255,255,.9);">' + esc((l.beds != null ? l.beds : "—") + " BD · " + (l.baths != null ? l.baths : "—") + " BA") + '</div>'
      +   '</div>'
      + '</div>'
      + '<div style="flex:1 1 0;background:#ccc;overflow:hidden;min-height:0;border-bottom:1px solid #fff;">'
      +   '<img src="' + escAttr(photoAt(l, 0)) + '" alt="" style="width:100%;height:100%;object-fit:cover;display:block;"/>'
      + '</div>'
      + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:1px;height:240px;flex-shrink:0;background:#fff;">'
      +   '<div style="background:#ccc;overflow:hidden;"><img src="' + escAttr(photoAt(l, 1)) + '" alt="" style="width:100%;height:100%;object-fit:cover;display:block;"/></div>'
      +   '<div style="background:#ccc;overflow:hidden;"><img src="' + escAttr(photoAt(l, 2)) + '" alt="" style="width:100%;height:100%;object-fit:cover;display:block;"/></div>'
      + '</div>'
      + agentFooterHtml(accent, opts)
      + '</div>';

    // PAGE 2 — DETAILS
    var amenitiesHtml = amenities.map(function(a){
      return '<div style="display:flex;align-items:center;gap:5px;"><span style="width:4px;height:4px;border-radius:50%;background:#8ca3c7;flex-shrink:0;"></span><span>' + esc(a) + '</span></div>';
    }).join("");
    var page2 = '<div class="pm-print-page" style="' + pageStyle + '">'
      + '<div style="padding:10px 12px;display:grid;grid-template-columns:repeat(3,1fr);column-gap:10px;">'
      +   '<div style="border:1px solid #e8e8ec;">' + sectionHdrHtml("Size")      + rowTableHtml(sizeRows) + '</div>'
      +   '<div style="border:1px solid #e8e8ec;">' + sectionHdrHtml("Financial") + rowTableHtml(finRows)  + '</div>'
      +   '<div style="border:1px solid #e8e8ec;">' + sectionHdrHtml("Details")   + rowTableHtml(detRows)  + '</div>'
      + '</div>'
      + '<div style="padding:0 12px 10px;"><div style="border:1px solid #e8e8ec;">' + sectionHdrHtml("Description")
      +   '<div style="padding:8px 12px;font-size:9px;color:#58585a;line-height:1.5;text-align:justify;">'
      +     '<div style="margin-bottom:6px;font-weight:600;">' + esc((l.addr || "") + (l.city ? ", " + l.city : "")) + '</div>'
      +     '<div>' + esc(description) + '</div>'
      +   '</div></div></div>'
      + '<div style="padding:0 12px 10px;"><div style="border:1px solid #e8e8ec;">' + sectionHdrHtml("Amenities")
      +   '<div style="display:grid;grid-template-columns:repeat(4,1fr);row-gap:6px;column-gap:8px;padding:8px 12px;font-size:9px;color:#58585a;">' + amenitiesHtml + '</div>'
      + '</div></div>'
      + '<div style="padding:0 12px 10px;flex:1;min-height:0;display:flex;flex-direction:column;">'
      +   '<div style="border:1px solid #e8e8ec;flex:1;display:flex;flex-direction:column;min-height:0;">' + sectionHdrHtml("Location")
      +     '<div style="flex:1;min-height:0;background:#e8eced;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:8px;color:#666;font-size:11px;">'
      +       '<div>📍</div><div>' + esc((l.addr || "") + (l.city ? ", " + l.city : "")) + '</div>'
      +     '</div>'
      +   '</div>'
      + '</div>'
      + agentFooterHtml(accent, opts)
      + '</div>';

    // PAGE 3 — PHOTO GALLERY (15 thumbnails)
    var gallery = "";
    for (var gi = 0; gi < 15; gi++) {
      gallery += '<div style="overflow:hidden;background:#ccc;min-height:0;"><img src="' + escAttr(photoAt(l, gi)) + '" alt="" style="width:100%;height:100%;object-fit:cover;display:block;"/></div>';
    }
    var page3 = '<div class="pm-print-page" style="' + pageStyle + 'page-break-after:auto;">'
      + '<div style="padding:10px 12px;flex:1;min-height:0;display:flex;flex-direction:column;">'
      +   '<div style="border:1px solid #e8e8ec;flex:1;display:flex;flex-direction:column;min-height:0;">' + sectionHdrHtml("Photo Gallery")
      +     '<div style="flex:1;min-height:0;display:grid;grid-template-columns:repeat(3,1fr);grid-auto-rows:1fr;gap:6px;padding:8px;">' + gallery + '</div>'
      +   '</div>'
      + '</div>'
      + agentFooterHtml(accent, opts)
      + '</div>';

    return '<div class="pm-listing-pages" data-listing-id="' + escAttr(l.id || "") + '" style="display:flex;flex-direction:column;gap:18px;width:100%;align-items:center;">'
      + page1 + page2 + page3 + '</div>';
  }
  function escAttr(s){
    return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  }

  function renderPrintHtml(opts){
    opts = opts || {};
    var listings = Array.isArray(opts.listings) ? opts.listings : [];
    var template = opts.template || "detail";
    var accent   = opts.accentColor || "#0d315d";

    if (!listings.length) {
      return '<div style="padding:48px 24px;text-align:center;font-size:13px;color:#94a3b8;">No listings selected.</div>';
    }

    // Complete Listing — one multi-page section per listing, no shared
    // running page header. Mirrors velocity's PrintMarketingPane "complete"
    // template; each listing gets a 3-page block wrapped in
    // `.pm-listing-pages[data-listing-id]` so the PDF exporter can emit
    // one file per listing.
    if (template === "complete") {
      var blocks = listings.map(function(l){ return completeListingPages(l, accent, opts); }).join('<div style="height:18px;"></div>');
      return '<div class="pm-print-area" style="display:flex;flex-direction:column;align-items:center;gap:18px;padding:18px;background:#ededed;font-family:Open Sans,sans-serif;color:#1f2937;">' + blocks + '</div>';
    }

    var perPage  = PRINT_CARDS_PER_PAGE[template] || 2;
    var isDouble = (template === "cards" || template === "showcase");
    var pageHeader = ''
      + '<div style="height:60px;background:' + accent + ';color:#fff;display:flex;align-items:center;padding:0 20px;font-family:Open Sans,sans-serif;font-weight:700;font-size:14px;letter-spacing:.04em;">'
      +   esc(opts.title || "Listings I'm Considering").toUpperCase()
      + '</div>';

    var pages = chunk(listings, perPage).map(function(group){
      var grid = isDouble
        ? '<div style="padding:18px;display:grid;grid-template-columns:1fr 1fr;gap:15px;flex:1;align-content:start;">' + group.map(function(l){ return printCard(l, template); }).join("") + '</div>'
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
